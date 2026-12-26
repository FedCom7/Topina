/**
 * La corsa ai playoff NFL, partita per partita: quanto vale ogni risultato per ognuna delle 32 squadre
 * (capitolo "Rooting guide" dell'NFL Hub e pagina #nfl-playoffs).
 *
 * Le partite che restano si giocano GIRI volte con la forza ESPN e gli spareggi di finali-stagione.js, poi il
 * tabellone fino al Super Bowl. In ogni giro si segna chi ha vinto ogni partita e come e' finita ogni squadra:
 * la probabilita' "se vince X" e' la quota fra i soli giri in cui X ha vinto. Le partite sono indipendenti, quindi
 * la differenza fra i due casi e' proprio l'effetto di quella partita.
 *
 * I numeri a caso di un giro sono sempre gli stessi, anche quando chi guarda sceglie un vincitore: cosi' si muove
 * solo cio' che la scelta cambia davvero, e riaprendo la pagina i numeri non ballano.
 */
import { canonAbbr, getWeekGames } from './nfl-schedule.js?v=561';
import { getLeaguePowerIndex, getLeagueStandings } from './nfl-team-live.js?v=652';
import { currentNflSeason } from './nfl-team-extras.js?v=1009';
import { probabilita } from './nfl-analysis.js?v=2';
import { lega, SIGLE } from './finali-stagione.js?v=3';

const GIRI = 20000, CASA = 1.5, ULTIMA = 18;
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
        const aperte = partite.filter(g => g.esito == null);
        return aperte.length ? { year, partite, aperte, fpi, voci, week: Math.min(...aperte.map(g => g.week)) } : null;
    })().catch(e => { console.warn('[corsa playoff]', e.message); presa = null; return null; });
    return presa;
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
export async function giocaCorsa(D, scelte = new Map(), vivo = () => true) {
    let sorte = Math.random;
    const L = lega(D.partite, D.fpi, () => sorte()), M = L.aperte.length, fisse = D.aperte.map(g => scelte.get(g.id) || null);
    const n = SIGLE.map(() => ({ playoff: 0, division: 0, primo: 0, titolo: 0, prima: 0, semi: new Array(7).fill(0) }));
    const casa = new Float64Array(M), segna = METE.map(() => new Float64Array(M * 64));
    let t0 = performance.now();
    for (let k = 0; k < GIRI; k++) {
        const caso = generatore(k * 7919 + 17), partite = generatore(k * 104729 + 5);
        sorte = caso;
        for (let j = 0; j < M; j++) { const u = partite(); L.aperte[j].e = fisse[j] ? (fisse[j] === 'h' ? 1 : 0) : u < L.aperte[j].p ? 1 : 0; }
        const posti = L.finale(), dentro = [...posti.AFC, ...posti.NFC];
        const oro = campione(posti, L.F, partite), esiti = [dentro, posti.vincenti, [posti.AFC[0], posti.NFC[0]], [oro]];
        for (const c of [posti.AFC, posti.NFC]) c.forEach((i, s) => n[i].semi[s]++);
        esiti.forEach((v, m) => { for (const i of v) n[i][METE[m]]++; });
        n[L.primaScelta(new Set(dentro))].prima++;
        for (let j = 0; j < M; j++) {
            if (fisse[j]) continue;
            const e = L.aperte[j].e; casa[j] += e;
            for (let m = 0; m < 4; m++) for (const i of esiti[m]) segna[m][(j * 32 + i) * 2 + e]++;
        }
        if (performance.now() - t0 > 12) { await respiro(); if (!vivo()) return null; t0 = performance.now(); }
    }
    const q = (v) => v / GIRI * 100, posto = new Map(D.aperte.map((g, j) => [g.id, j]));
    return {
        sq: Object.fromEntries(SIGLE.map((a, i) => { const x = n[i]; return [a, { playoff: q(x.playoff), division: q(x.division), primo: q(x.primo), titolo: q(x.titolo), prima: q(x.prima), fuori: 100 - q(x.playoff), semi: x.semi.map(q) }]; })),
        leva(id, sigla, meta) {
            const j = posto.get(id), m = METE.indexOf(meta), p = (j * 32 + IDX[sigla]) * 2;
            if (j == null || fisse[j] || !casa[j] || casa[j] === GIRI) return null;
            const si = casa[j], no = GIRI - si, h = segna[m][p + 1] / si, a = segna[m][p] / no, t = (segna[m][p] + segna[m][p + 1]) / GIRI;
            return { h: h * 100, a: a * 100, vera: Math.abs(h - a) * 100 >= CONTA && Math.abs(h - a) > ERRORI * Math.sqrt(t * (1 - t) * (1 / si + 1 / no)) };
        },
        vince(id) { const j = posto.get(id); return casa[j] / GIRI * 100; },
    };
}
