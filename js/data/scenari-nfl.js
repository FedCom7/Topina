/**
 * La corsa ai playoff NFL, partita per partita: quanto vale ogni risultato per ognuna delle 32 squadre
 * (capitolo "Rooting guide" dell'NFL Hub e pagina #nfl-playoffs).
 *
 * Le partite che restano si giocano TANTI volte con la forza ESPN e gli spareggi di finali-stagione.js, poi il
 * tabellone fino al Super Bowl. In ogni giro si segna chi ha vinto ogni partita e come e' finita ogni squadra:
 * la probabilita' "se vince X" e' la quota fra i soli giri in cui X ha vinto. Le partite sono indipendenti, quindi
 * la differenza fra i due casi e' proprio l'effetto di quella partita.
 *
 * Le partite in corso valgono la probabilita' dal vivo di ESPN (`g.vivo`), non quella di prima del calcio d'inizio. Per vedere
 * bene anche il risultato ormai raro si giocano fra il 10% e il 90% e ogni giro pesa quanto e' davvero probabile.
 *
 * I numeri a caso di un giro sono sempre gli stessi, anche quando chi guarda sceglie un vincitore: cosi' si muove
 * solo cio' che la scelta cambia davvero, e riaprendo la pagina i numeri non ballano.
 */
import { canonAbbr, getWeekGames } from './nfl-schedule.js?v=561';
import { getLeaguePowerIndex, getLeagueStandings } from './nfl-team-live.js?v=652';
import { currentNflSeason } from './nfl-team-extras.js?v=1009';
import { probabilita } from './nfl-analysis.js?v=2';
import { lega, SIGLE } from './finali-stagione.js?v=3';

const TANTI = 20000, CASA = 1.5, ULTIMA = 18;
export const METE = ['playoff', 'division', 'primo', 'titolo'];
/** Una partita conta se sposta almeno CONTA punti, e piu' di tre errori standard: il resto puo' essere solo caso. */
const CONTA = 1.5, ERRORI = 3;
const IDX = Object.fromEntries(SIGLE.map((a, i) => [a, i]));

/** Il venerdi' dopo il Ringraziamento (quarto giovedi' di novembre), a mezzanotte di qui. */
export function dopoRingraziamento(year) {
    const uno = new Date(year, 10, 1).getDay();   // 4 = giovedi'
    return new Date(year, 10, 1 + (4 - uno + 7) % 7 + 21 + 1).getTime();
}
/** `?corsa=1` la apre anche prima, per provarla. */
export const eStagione = () => Date.now() >= dopoRingraziamento(currentNflSeason()) || /[?&]corsa=1\b/.test(location.search);

let presa = null, quando = 0;
/** Calendario, forza e classifica; null fuori periodo o se una fonte manca. Tenuta per cinque minuti. */
export function caricaCorsa() {
    if (!eStagione()) return Promise.resolve(null);
    if (presa && Date.now() - quando < 5 * 60e3) return presa;
    quando = Date.now();
    presa = (async () => {
        const year = currentNflSeason();
        const [fpi, classifica, ...S] = await Promise.all([getLeaguePowerIndex(year), getLeagueStandings(year), ...Array.from({ length: ULTIMA }, (_, i) => getWeekGames(year, i + 1))]);
        if (S.some(s => !s) || SIGLE.filter(a => fpi?.[a]?.fpi != null).length < 32) throw new Error('dati incompleti');
        const partite = S.flatMap(s => s.games.map(g => ({ ...g, week: s.week }))).filter(g => IDX[canonAbbr(g.home.abbr)] != null && IDX[canonAbbr(g.away.abbr)] != null && !/postponed|canceled/i.test(g.status))
            .map(g => ({ id: String(g.eventId), week: g.week, date: g.date, state: g.state, home: canonAbbr(g.home.abbr), away: canonAbbr(g.away.abbr),
                esito: g.completed ? (g.home.score > g.away.score ? 1 : g.home.score < g.away.score ? 0 : .5) : null }));
        const voci = {}; for (const e of (classifica || []).flatMap(c => c.entries || [])) voci[canonAbbr(e.abbr)] = e;
        const D = componi({ year, partite, fpi, voci });
        return D && D.aperte.some(g => g.state === 'in') ? conVive(D, await tabellone(D).catch(() => null)) : D;
    })().catch(e => { console.warn('[corsa playoff]', e.message); presa = null; return null; });
    return presa;
}

/** Aperte e settimana in corso, da ricalcolare quando cambia una partita. */
const componi = (D) => { const aperte = D.partite.filter(g => g.esito == null); return aperte.length ? { ...D, aperte, week: Math.min(...aperte.map(g => g.week)) } : null; };
const adesso = (ev) => {
    const c = ev.competitions[0], s = c.status || ev.status, t = (w) => +(c.competitors.find(x => x.homeAway === w)?.score ?? 0), casa = t('home'), via = t('away'), q = s.period || 1;
    const [m, sec] = String(s.displayClock || '0:00').split(':').map(Number), resta = q > 4 ? .04 : Math.max(.004, ((4 - q) * 15 + (m || 0) + (sec || 0) / 60) / 60);
    const tempo = /half/i.test(s.type.shortDetail) ? 'halftime' : s.type.shortDetail.split(' - ').reverse().join(' ');
    return { state: s.type.state, finita: !!s.type.completed, casa, via, resta, wp: c.situation?.lastPlay?.probability?.homeWinPercentage ?? null, tempo, nota: `${via}–${casa}, ${tempo}` };
};
/** Il tabellone ESPN della settimana in corso: { id: adesso }. */
async function tabellone(D) {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=${D.week}&dates=${D.year}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`ESPN ${r.status}`);
    return Object.fromEntries(((await r.json()).events || []).filter(e => e.competitions?.[0]?.competitors).map(e => [String(e.id), adesso(e)]));
}
/** I dati con le partite in corso al loro punteggio. Senza la probabilita' ESPN (intervallo, revisioni) si stima da punteggio e tempo. */
function conVive(D, T) {
    if (!T) return D;
    return componi({ ...D, partite: D.partite.map(g => {
        const x = T[g.id]; if (!x || g.esito != null || x.state !== 'in') return g;
        const forza = D.fpi[g.home].fpi - D.fpi[g.away].fpi + CASA, p = x.wp ?? probabilita((x.casa - x.via + forza * x.resta) / Math.sqrt(x.resta));
        return { ...g, state: 'in', nota: x.nota, punti: { h: x.casa, a: x.via }, tempo: x.tempo, vivo: Math.min(.999, Math.max(.001, p)) };
    }) });
}
/** Da richiamare mentre si gioca: gli stessi dati se non e' cambiato niente, altrimenti quelli nuovi (che valgono per tutti). */
export async function aggiornaCorsa(D) {
    const ora = Date.now();
    if (!D.aperte.some(g => g.week === D.week && (g.state === 'in' || new Date(g.date) <= ora))) return D;
    const T = await tabellone(D).catch(() => null); if (!T) return D;
    if (D.aperte.some(g => T[g.id]?.finita)) { presa = null; return await caricaCorsa() || D; }   // una e' finita: cambia anche la classifica
    if (!D.aperte.some(g => T[g.id]?.state === 'in' && T[g.id].nota !== g.nota)) return D;
    const nuovi = conVive(D, T); presa = Promise.resolve(nuovi); return nuovi;
}

const generatore = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const respiro = () => new Promise(r => setTimeout(r));

/** Il tabellone: primo turno 2-7, 3-6, 4-5, poi il migliore contro il peggiore rimasto; Super Bowl in campo neutro. */
function campione(posti, F, caso) {
    const vince = (x, y, casa) => (caso() < probabilita(F[x] - F[y] + casa) ? x : y);
    const conf = (p) => {
        const seme = (i) => p.indexOf(i), gioca = (x, y) => (seme(x) < seme(y) ? vince(x, y, CASA) : vince(y, x, CASA));
        const r = [p[0], gioca(p[1], p[6]), gioca(p[2], p[5]), gioca(p[3], p[4])].sort((x, y) => seme(x) - seme(y));
        return gioca(gioca(r[0], r[3]), gioca(r[1], r[2]));
    };
    return vince(conf(posti.AFC), conf(posti.NFC), 0);
}

/**
 * Gioca il resto della stagione. `scelte`: Map id partita → 'h' | 'a', i vincitori decisi da chi guarda.
 * Lavora a pezzi di pochi millisecondi, cosi' la pagina resta viva; se `vivo()` diventa falso smette e torna null.
 * @returns { sq: { KC: { playoff, division, primo, titolo, fuori, prima, semi: [7] } } in percentuale,
 *            leva(id, sigla, meta) → { h, a, vera } in percentuale (`vera`: conta davvero), o null se la partita e' gia' scelta }
 */
export async function giocaCorsa(D, scelte = new Map(), vivo = () => true, GIRI = TANTI) {
    let sorte = Math.random;
    const L = lega(D.partite, D.fpi, () => sorte()), M = L.aperte.length, fisse = D.aperte.map(g => scelte.get(g.id) || null);
    const n = SIGLE.map(() => ({ playoff: 0, division: 0, primo: 0, titolo: 0, prima: 0, semi: new Array(7).fill(0) }));
    const p = D.aperte.map((g, j) => g.vivo ?? L.aperte[j].p), ps = D.aperte.map((g, j) => (g.vivo == null ? p[j] : Math.min(.9, Math.max(.1, p[j]))));
    let tot = 0, tot2 = 0; const viste = new Float64Array(M);   // i giri veri in cui ha vinto la squadra di casa, senza pesi
    const casa = new Float64Array(M), segna = METE.map(() => new Float64Array(M * 64));
    let t0 = performance.now();
    for (let k = 0; k < GIRI; k++) {
        const caso = generatore(k * 7919 + 17), partite = generatore(k * 104729 + 5);
        sorte = caso;
        let peso = 1;
        for (let j = 0; j < M; j++) {
            const u = partite(), e = L.aperte[j].e = fisse[j] ? (fisse[j] === 'h' ? 1 : 0) : u < ps[j] ? 1 : 0;
            if (!fisse[j] && ps[j] !== p[j]) peso *= e ? p[j] / ps[j] : (1 - p[j]) / (1 - ps[j]);
        }
        tot += peso; tot2 += peso * peso;
        const posti = L.finale(), dentro = [...posti.AFC, ...posti.NFC];
        const oro = campione(posti, L.F, partite), esiti = [dentro, posti.vincenti, [posti.AFC[0], posti.NFC[0]], [oro]];
        for (const c of [posti.AFC, posti.NFC]) c.forEach((i, s) => n[i].semi[s] += peso);
        esiti.forEach((v, m) => { for (const i of v) n[i][METE[m]] += peso; });
        n[L.primaScelta(new Set(dentro))].prima += peso;
        for (let j = 0; j < M; j++) {
            if (fisse[j]) continue;
            const e = L.aperte[j].e; casa[j] += e * peso; viste[j] += e;
            for (let m = 0; m < 4; m++) for (const i of esiti[m]) segna[m][(j * 32 + i) * 2 + e] += peso;
        }
        if (performance.now() - t0 > 12) { await respiro(); if (!vivo()) return null; t0 = performance.now(); }
    }
    const q = (v) => v / tot * 100, posto = new Map(D.aperte.map((g, j) => [g.id, j]));
    return {
        sq: Object.fromEntries(SIGLE.map((a, i) => { const x = n[i]; return [a, { playoff: q(x.playoff), division: q(x.division), primo: q(x.primo), titolo: q(x.titolo), prima: q(x.prima), fuori: 100 - q(x.playoff), semi: x.semi.map(q) }]; })),
        leva(id, sigla, meta) {
            const j = posto.get(id), m = METE.indexOf(meta), k = (j * 32 + IDX[sigla]) * 2;
            if (j == null || fisse[j] || !viste[j] || viste[j] === GIRI) return null;
            const si = viste[j], no = GIRI - si, h = segna[m][k + 1] / casa[j], a = segna[m][k] / (tot - casa[j]), t = (h + a) / 2;
            return { h: h * 100, a: a * 100, vera: Math.abs(h - a) * 100 >= CONTA && Math.abs(h - a) > ERRORI * Math.sqrt(t * (1 - t) * (1 / si + 1 / no) * GIRI * tot2 / (tot * tot)) };   // coi pesi i giri utili sono meno
        },
        vince(id) { return p[posto.get(id)] * 100; },
    };
}

/**
 * Quanto vale `meta` per `sigla` in ogni scenario: `scenari` = [Map id → 1 (vince la casa) | 0], le altre partite si giocano.
 * `riaperte`: partite gia' finite da rimettere in gioco. Tutti gli scenari usano gli stessi numeri a caso, cosi' la differenza
 * fra due viene solo dai risultati fissati. Torna le percentuali, o null se `vivo()` diventa falso.
 */
export async function scenariCorsa(D, scelte, sigla, meta, scenari, { giri = 600, riaperte = new Set(), vivo = () => true } = {}) {
    let sorte = Math.random, t0 = performance.now();
    const P = D.partite.map(g => (riaperte.has(g.id) ? { ...g, esito: null } : g)), L = lega(P, D.fpi, () => sorte()), G = P.filter(g => g.esito == null), io = IDX[sigla], out = [];
    const c = (f) => (f.AFC.includes(io) ? 'AFC' : f.NFC.includes(io) ? 'NFC' : null);
    for (const S of scenari) {
        const fisse = G.map(g => S.get(g.id) ?? (scelte.has(g.id) ? +(scelte.get(g.id) === 'h') : null)); let n = 0;
        for (let k = 0; k < giri; k++) {
            sorte = generatore(k * 7919 + 17); const partite = generatore(k * 104729 + 5);
            for (let j = 0; j < G.length; j++) { const u = partite(); L.aperte[j].e = fisse[j] ?? (u < (G[j].vivo ?? L.aperte[j].p) ? 1 : 0); }
            const f = L.finale();
            if (meta === 'division' ? f.vincenti.includes(io) : meta === 'primo' ? f.AFC[0] === io || f.NFC[0] === io : c(f)) n++;
            if (performance.now() - t0 > 12) { await respiro(); if (!vivo()) return null; t0 = performance.now(); }
        }
        out.push(n / giri * 100);
    }
    return out;
}
/** Probabilita' che vinca la squadra di casa: dal vivo se si gioca, altrimenti quella di prima. */
export const quotaCasa = (D, g) => g.vivo ?? probabilita(D.fpi[g.home].fpi - D.fpi[g.away].fpi + CASA);
/** La settimana con le partite finite rimesse in gioco: serve a trovare quelle che hanno contato. Null se non ce ne sono. */
export function primaDellaSettimana(D) {
    const sue = new Set(D.partite.filter(g => g.week === D.week && (g.esito === 0 || g.esito === 1)).map(g => g.id));
    return sue.size ? componi({ ...D, partite: D.partite.map(g => (sue.has(g.id) ? { ...g, esito: null, finita: g.esito } : g.vivo != null ? { ...g, vivo: undefined } : g)) }) : null;
}
