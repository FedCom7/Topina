/**
 * Il calendario "fittizio" della lega: chi gioca in casa, con che divisa, e
 * qual e' la Rivalry Week.
 *
 * Gli accoppiamenti sono quelli veri; casa e trasferta le decide questo file,
 * perche' nel fantasy non esistono. Conti puri: niente rete e niente DOM, e lo
 * stesso anno da' sempre lo stesso calendario.
 *
 * Le regole (il perche' e' in docs/claude/stile-e-squadre.md):
 *  - in regular season le stesse tre giornate si ripetono: a ogni giro il
 *    campo si inverte, e si inverte anche da un anno all'altro;
 *  - in casa si gioca con la Home, fuori con la Away bianca; una partita in
 *    casa ogni tre (la 2a, la 5a, l'8a) si gioca con la terza divisa;
 *  - una giornata l'anno e' la Rivalry Week: tutte e quattro le squadre con la
 *    quarta divisa. I tre accoppiamenti possibili ruotano, uno per anno, e si
 *    gioca nell'ultimo incrocio di regular season fra quelle squadre;
 *  - ai playoff gioca in casa la meglio classificata; il Super Bowl e' in
 *    campo neutro e la meglio classificata fa da squadra di casa.
 */
import { TEAM_KEYS } from './team-config.js?v=539';

/* Chi affronta Capi nella Rivalry Week: l'altra partita viene da se'. */
const GIRO_RIVALRY = ['lasers', 'oscurus', 'sommo'];
const PRIMO_ANNO = 2019;
const GIRO = 3;

/** L'avversaria di una squadra nella Rivalry Week di quell'anno. */
export function rivaleDi(k, anno) {
    const r = GIRO_RIVALRY[(((anno - PRIMO_ANNO) % GIRO) + GIRO) % GIRO];
    if (k === 'capi') return r;
    return k === r ? 'capi' : GIRO_RIVALRY.find(x => x !== r && x !== k);
}

const punti = (t) => parseFloat(t?.score) || 0;

/** Gli incontri di una giornata: [{ a, b, pa, pb }], con le chiavi in ordine alfabetico. */
function incontri(wk, nome) {
    return (wk?.matchups || []).filter(m => m.team1 && m.team2).map(m => {
        const v = [m.team1, m.team2].map(t => ({ k: TEAM_KEYS[nome(t.name)], p: punti(t) }))
            .sort((x, y) => (x.k < y.k ? -1 : 1));
        return { a: v[0].k, b: v[1].k, pa: v[0].p, pb: v[1].p };
    }).filter(m => m.a && m.b).sort((x, y) => (x.a < y.a ? -1 : 1));
}

/** La serie piu' lunga di valori uguali di fila. */
function serie(v) {
    let max = 0, n = 0;
    v.forEach((x, i) => { n = i && x === v[i - 1] ? n + 1 : 1; max = Math.max(max, n); });
    return max;
}

/**
 * Per le partite del primo giro, chi comincia in casa: si provano tutte le 64
 * combinazioni e si tiene quella piu' equilibrata (partite in casa pari, poi
 * serie corte). `true` = gioca in casa la prima in ordine alfabetico.
 */
function primoGiro(giro, settimane) {
    let migliore = null;
    for (let n = 0; n < 64; n++) {
        const casa = giro.map((g, i) => g.map((_, j) => !!(n >> (i * 2 + j) & 1)));
        const righe = {};
        for (let w = 1; w <= settimane; w++) {
            const i = (w - 1) % GIRO, inverte = Math.floor((w - 1) / GIRO) % 2 === 1;
            giro[i].forEach((m, j) => {
                const inCasa = casa[i][j] !== inverte;
                (righe[m.a] ??= []).push(inCasa);
                (righe[m.b] ??= []).push(!inCasa);
            });
        }
        const v = Object.values(righe), tot = v.map(r => r.filter(Boolean).length);
        const costo = (Math.max(...tot) - Math.min(...tot)) * 100
            + Math.max(...v.map(serie)) * 10 + v.reduce((s, r) => s + serie(r), 0);
        if (!migliore || costo < migliore.costo) migliore = { costo, casa };
    }
    return migliore.casa;
}

/**
 * @param settimane le giornate di Firebase, segnaposto compresi (`weeksWithPending`)
 * @param cfg       `getSeasonConfig(anno)`
 * @param nome      `displayName`
 * @param classifica le chiavi delle squadre, dalla prima all'ultima
 * @returns null se il calendario non c'e' ancora, altrimenti
 *   [{ w, tipo: 'regular'|'rivalry'|'playoff'|'superbowl', partite: [{
 *      tipo ('third' per la finalina), casa, ospite, neutro,
 *      divisaCasa, divisaOspite ('home'|'away'|'alt'|'rush'), puntiCasa, puntiOspite, giocata }] }]
 */
export function calendarioCasa({ settimane, anno, cfg, nome, classifica = [] }) {
    const giro = [1, 2, 3].map(w => incontri(settimane?.[String(w)], nome));
    if (giro.some(g => g.length !== 2)) return null;

    const fine = cfg.regularSeasonWeeks;
    const annoDispari = Math.abs(anno - PRIMO_ANNO) % 2 === 1;
    const inizio = primoGiro(giro, fine);
    const rivale = rivaleDi('capi', anno);

    const out = [];
    for (let w = 1; w <= fine; w++) {
        const i = (w - 1) % GIRO, inverte = (Math.floor((w - 1) / GIRO) % 2 === 1) !== annoDispari;
        // le giornate non ancora pubblicate ripetono il giro: gli accoppiamenti si sanno gia'
        const veri = incontri(settimane[String(w)], nome);
        const partite = giro[i].map((base, j) => {
            const m = veri.find(x => x.a === base.a && x.b === base.b) || { ...base, pa: 0, pb: 0 };
            return partita(m, inizio[i][j] !== inverte);
        });
        out.push({ w, tipo: 'regular', partite });
    }

    const rivalry = out.findLast(g => g.partite.some(p => [p.casa, p.ospite].includes('capi') && [p.casa, p.ospite].includes(rivale)));
    rivalry.tipo = 'rivalry';

    const inCasa = {};
    for (const g of out) for (const p of g.partite) {
        p.tipo = g.tipo;
        if (g.tipo === 'rivalry') { p.divisaCasa = p.divisaOspite = 'rush'; continue; }
        const n = inCasa[p.casa] = (inCasa[p.casa] || 0) + 1;
        if (n % 3 === 2) p.divisaCasa = 'alt';
    }

    // playoff e finali: solo quando gli accoppiamenti esistono davvero
    const posto = (k) => { const i = classifica.indexOf(k); return i < 0 ? 9 : i; };
    const vincenti = new Set();
    for (const [w, tipo] of [[cfg.playoffWeek, 'playoff'], [cfg.superBowlWeek, 'superbowl']]) {
        const veri = incontri(settimane[String(w)], nome);
        if (!veri.length) continue;
        const partite = veri.map(m => partita(m, posto(m.a) < posto(m.b)));
        if (tipo === 'playoff') {
            // semifinali non ancora giocate: la finale in proiezione e' fra le prime due
            const giocate = veri.every(m => m.pa > 0 || m.pb > 0);
            (giocate ? veri.map(m => (m.pa >= m.pb ? m.a : m.b)) : classifica.slice(0, 2)).forEach(k => vincenti.add(k));
            partite.forEach(p => { p.tipo = 'playoff'; });
        } else {
            partite.forEach(p => {
                p.tipo = vincenti.has(p.casa) && vincenti.has(p.ospite) ? 'superbowl' : 'third';
                p.neutro = p.tipo === 'superbowl';
            });
            partite.sort((x, y) => y.neutro - x.neutro);
        }
        out.push({ w, tipo, partite });
    }
    return out;
}

function partita(m, primaInCasa) {
    const [casa, ospite, puntiCasa, puntiOspite] = primaInCasa ? [m.a, m.b, m.pa, m.pb] : [m.b, m.a, m.pb, m.pa];
    return {
        casa, ospite, puntiCasa, puntiOspite, neutro: false,
        divisaCasa: 'home', divisaOspite: 'away', giocata: puntiCasa > 0 || puntiOspite > 0,
    };
}
