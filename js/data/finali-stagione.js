/**
 * Come puo' finire la stagione regolare: le partite che restano si giocano migliaia
 * di volte con la forza ESPN (power index) e si contano primo posto della conference
 * e prima scelta al draft. ESPN pubblica playoff e division ma non queste due cose;
 * chi chiama tiene i totali ESPN e prende da qui solo come si dividono.
 *
 * Spareggi NFL: scontri diretti, division, avversari comuni, conference, vittorie
 * delle battute, vittorie degli avversari. Oltre (differenza punti) si tira a sorte.
 */
import { canonAbbr, getWeekGames } from './nfl-schedule.js?v=561';
import { NFL_TEAMS } from './nfl-teams.js?v=513';
import { probabilita } from './nfl-analysis.js?v=2';

const CASA = 1.5, GIRI = 3000, SIGLE = Object.keys(NFL_TEAMS), IDX = Object.fromEntries(SIGLE.map((a, i) => [a, i]));
const DIV = SIGLE.map(a => NFL_TEAMS[a].division), CONF = SIGLE.map(a => NFL_TEAMS[a].conf);

/** { restano, KC: { division, primo, fuori, prima } } in numero di simulazioni, o null se manca il calendario. */
export function simula(partite, fpi, giri = GIRI) {
    const F = SIGLE.map(a => fpi[a]?.fpi ?? 0), gare = partite.map(g => ({ h: IDX[g.home], a: IDX[g.away], e: g.esito, p: g.esito == null ? probabilita(F[IDX[g.home]] - F[IDX[g.away]] + CASA) : null }));
    const aperte = gare.filter(g => g.p != null), sue = SIGLE.map((_, i) => gare.filter(g => g.h === i || g.a === i).map(g => ({ g, casa: g.h === i, o: g.h === i ? g.a : g.h })));
    const n = SIGLE.map(() => ({ division: 0, primo: 0, playoff: 0, fuori: 0, prima: 0 })), W = new Float64Array(32);
    const quota = (i, vale) => { let v = 0, t = 0; for (const s of sue[i]) if (vale(s.o)) { v += s.casa ? s.g.e : 1 - s.g.e; t++; } return t ? v / t : null; };
    const sov = (i) => { let v = 0, t = 0; for (const s of sue[i]) if ((s.casa ? s.g.e : 1 - s.g.e) === 1) { v += W[s.o]; t++; } return t ? v / t : 0; };
    const sos = (i) => sue[i].reduce((v, s) => v + W[s.o], 0) / (sue[i].length || 1);
    const comuni = (T, minimo) => { const c = T.map(i => new Set(sue[i].map(s => s.o))).reduce((x, y) => new Set([...x].filter(o => y.has(o)))); const q = T.map(i => (sue[i].filter(s => c.has(s.o)).length >= minimo ? quota(i, o => c.has(o)) : null)); return q.includes(null) ? null : q; };

    /** La squadra che passa davanti fra quelle a pari vittorie. */
    function davanti(T, stessaDiv) {
        if (T.length === 1) return T[0];
        if (!stessaDiv) {   // fra division diverse passa prima solo la migliore di ognuna
            const per = new Map(); for (const i of T) per.set(DIV[i], [...(per.get(DIV[i]) || []), i]);
            if (per.size === 1) return davanti(T, true);
            if (per.size < T.length) return davanti([...per.values()].map(v => davanti(v, true)), false);
        }
        const diretti = () => {
            const q = T.map(i => quota(i, o => o !== i && T.includes(o)));
            if (stessaDiv || T.length === 2) return q.includes(null) ? null : q;
            // in tre o piu' di division diverse conta solo chi le ha battute tutte, o perso con tutte
            const tutte = T.map((i, k) => T.every(o => o === i || sue[i].some(s => s.o === o)) && (q[k] === 1 || q[k] === 0) ? q[k] : .5);
            return tutte;
        };
        const passi = stessaDiv ? [diretti, () => T.map(i => quota(i, o => DIV[o] === DIV[i])), () => comuni(T, 1), () => T.map(i => quota(i, o => CONF[o] === CONF[i])), () => T.map(sov), () => T.map(sos)]
            : [diretti, () => T.map(i => quota(i, o => CONF[o] === CONF[i])), () => comuni(T, 4), () => T.map(sov), () => T.map(sos)];
        for (const passo of passi) {
            const q = passo(); if (!q) continue;
            const m = Math.max(...q), su = T.filter((_, k) => q[k] > m - 1e-9);
            if (su.length < T.length) return davanti(su, stessaDiv);
        }
        return T[Math.floor(Math.random() * T.length)];
    }
    const migliore = (T, stessaDiv) => { const m = Math.max(...T.map(i => W[i])); return davanti(T.filter(i => W[i] > m - 1e-9), stessaDiv); };
    const perDiv = [...new Set(DIV)].map(d => SIGLE.map((_, i) => i).filter(i => DIV[i] === d));

    for (let k = 0; k < giri; k++) {
        for (const g of aperte) g.e = Math.random() < g.p ? 1 : 0;
        for (let i = 0; i < 32; i++) W[i] = quota(i, () => true) || 0;
        const vincenti = perDiv.map(T => migliore(T, true)), dentro = new Set(vincenti);
        vincenti.forEach(i => n[i].division++);
        for (const c of ['AFC', 'NFC']) {
            n[migliore(vincenti.filter(i => CONF[i] === c), false)].primo++;
            let resto = SIGLE.map((_, i) => i).filter(i => CONF[i] === c && !dentro.has(i));
            for (let q = 0; q < 3; q++) { const i = migliore(resto, false); dentro.add(i); resto = resto.filter(x => x !== i); }
        }
        // prima scelta: record peggiore, e a pari record il calendario piu' facile
        let peggio = [], m = 2;
        for (let i = 0; i < 32; i++) { if (dentro.has(i)) { n[i].playoff++; continue; } n[i].fuori++; if (W[i] < m - 1e-9) { m = W[i]; peggio = [i]; } else if (W[i] < m + 1e-9) peggio.push(i); }
        const c = peggio.map(sos), basso = Math.min(...c), ult = peggio.filter((_, x) => c[x] < basso + 1e-9);
        n[ult[Math.floor(Math.random() * ult.length)]].prima++;
    }
    return { restano: aperte.length, giri, ...Object.fromEntries(SIGLE.map((a, i) => [a, n[i]])) };
}

const fatte = new Map();
export function finaliStagione(year, fpi) {
    if (!fatte.has(year)) fatte.set(year, (async () => {
        const S = await Promise.all(Array.from({ length: +year >= 2021 ? 18 : 17 }, (_, i) => getWeekGames(+year, i + 1)));
        if (S.some(s => !s)) throw new Error('calendario incompleto');
        const partite = S.flatMap(s => s.games).filter(g => IDX[g.home.abbr] != null && IDX[g.away.abbr] != null && !/postponed|canceled/i.test(g.status))
            .map(g => ({ home: canonAbbr(g.home.abbr), away: canonAbbr(g.away.abbr), esito: g.completed ? (g.home.score > g.away.score ? 1 : g.home.score < g.away.score ? 0 : .5) : null }));
        return partite.some(g => g.esito == null) ? simula(partite, fpi) : { restano: 0 };
    })().catch(e => { fatte.delete(year); throw e; }));
    return fatte.get(year);
}
