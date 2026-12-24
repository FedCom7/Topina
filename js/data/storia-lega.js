/**
 * I conti di League History: una stagione conclusa in un oggetto solo (Super
 * Bowl, premi, posto a fine regular season e dopo i playoff) e il filo che la lega
 * a quella prima. Niente DOM e niente rete.
 */
import { processStandings, processPlayoffStandings, getSuperBowlMatchup, getSeasonConfig, displayName } from '../data.js?v=600';
import { giocatore } from './playoff-recap.js?v=12';

const num = (v) => parseFloat(v) || 0;
const ORD = ['', '1st', '2nd', '3rd', '4th'];

/** null se il Super Bowl non e' stato giocato davvero: una stagione appena
 *  caricata esiste gia' a calendario, con tutti i punteggi a zero. */
export function stagioneChiusa(data, year, honors) {
    const sb = data && getSuperBowlMatchup(data, year);
    if (!sb?.team1 || !sb?.team2 || sb.winner === 'UNDECIDED' || !(num(sb.team1.score) > 0 && num(sb.team2.score) > 0)) return null;
    const cfg = getSeasonConfig(year), reg = processStandings(data, year), fine = processPlayoffStandings(data, year);
    if (reg.length !== 4 || fine.length !== 4) return null;
    const [v, p] = num(sb.team1.score) >= num(sb.team2.score) ? [sb.team1, sb.team2] : [sb.team2, sb.team1];
    const di = (n) => reg.find(t => t.name === n);

    const seme = reg.map(t => t.name);

    // la miglior prova di un titolare in tutta la stagione, e di chi era l'MVP
    let prova = null;
    const visto = new Map();
    for (const [w, wk] of Object.entries(data.weeks)) for (const m of wk.matchups || []) for (const t of [m.team1, m.team2]) {
        for (const x of [...(t?.starters || []), ...(t?.bench || [])]) if (x?.name) visto.set(x.name, { nfl: x.nfl_team || '', di: displayName(t.name) });
        for (const x of t?.starters || []) {
            const g = giocatore(x);
            if (g?.name && !/DEF|D\/ST/.test(g.pos) && (!prova || g.pts > prova.pts)) prova = { ...g, di: displayName(t.name), w: +w };
        }
    }
    const mv = honors?.awards?.find(a => a.id === 'mvp')?.winner;
    const mvp = mv ? { name: mv.name, pos: mv.pos, pts: mv.total, ...(visto.get(mv.name) || { nfl: '', di: displayName(v.name) }) } : null;
    const sbMvp = [v, p].flatMap(t => (t.starters || []).map(x => ({ ...giocatore(x), di: displayName(t.name) }))).filter(x => x.name).sort((a, b) => b.pts - a.pts)[0] || null;

    const idx = (data.weeks[String(cfg.superBowlWeek)]?.matchups || []).indexOf(sb);
    const s = {
        year: String(year), mvp, prova, sbMvp,
        righe: fine.map((t, i) => { const r = di(t.name); return { name: t.name, nome: displayName(t.name), posto: i + 1, seme: seme.indexOf(t.name) + 1, reg: { w: r.w, l: r.l, pf: r.pf, pa: r.pa }, post: { w: t.w, l: t.l, pf: t.pf, pa: t.pa } }; }),
        punti: [num(v.score), num(p.score)],
        link: idx >= 0 ? `#game-center/${year}/${cfg.superBowlWeek}` : null,
    };
    s.campione = s.righe[0]; s.finalista = s.righe[1];
    return s;
}

/** Chi era primo a fine regular season e da dove e' partito il campione. */
export function arrivo(s) {
    const c = s.campione, primo = s.righe.find(r => r.seme === 1);
    return c.seme === 1 ? `${c.nome} finished first, then won it all.` : `${primo.nome} finished first. ${c.nome} won it all from ${ORD[c.seme]}.`;
}

/** Due frasi: la regular season e il Super Bowl. Coi numeri, non con gli aggettivi. */
export function racconto(s) {
    const primo = s.righe.find(r => r.seme === 1), secondo = s.righe.find(r => r.seme === 2), c = s.campione, f = s.finalista;
    const gap = primo.reg.w - secondo.reg.w, margine = s.punti[0] - s.punti[1];
    const uno = gap === 0 ? `${primo.nome} and ${secondo.nome} finished level at ${primo.reg.w}–${primo.reg.l}, and points gave ${primo.nome} the top seed.`
        : gap === 1 ? `${primo.nome} took the top seed by a single win over ${secondo.nome}.`
            : `${primo.nome} took the top seed at ${primo.reg.w}–${primo.reg.l}, ${gap} wins clear.`;
    const m = margine.toFixed(margine < 10 ? 2 : 1);
    const due = margine < 7 ? `The Super Bowl came down to ${m} points, and ${c.nome} had them.`
        : margine > 35 ? `The Super Bowl was over early: ${c.nome} beat ${f.nome} by ${m}.`
            : `${c.nome} beat ${f.nome} by ${m} in the Super Bowl.`;
    return `${uno} ${due}`;
}

/** Il filo con le stagioni prima (`prima`: dalla piu' vecchia). Solo fatti. */
export function filo(s, prima) {
    const ieri = prima[prima.length - 1], c = s.campione;
    if (!ieri) return 'Where it all began: the first Super Bowl of the league.';
    const titoli = prima.filter(x => x.campione.name === c.name), era = ieri.righe.find(r => r.name === c.name).posto;
    let fila = 1;
    for (let i = prima.length - 1; i >= 0 && prima[i].campione.name === c.name; i--) fila++;
    const out = [];
    if (fila === 2) out.push(`Back to back for ${c.nome}.`);
    else if (fila > 2) out.push(`${fila} in a row for ${c.nome}.`);
    else if (era === 4) out.push(`From last to champion: ${c.nome}.`);
    else if (era === 2) out.push(`${c.nome} lost the Super Bowl the year before and came back to win it.`);
    if (fila === 1 && !titoli.length) out.push(`First title for ${c.nome}.`);
    else if (fila === 1) { const anni = +s.year - +titoli[titoli.length - 1].year; out.push(`Their ${titoli.length + 1 === 2 ? 'second' : `${titoli.length + 1}${titoli.length + 1 === 3 ? 'rd' : 'th'}`} title, ${anni} years after the last one.`); }
    const ex = s.righe.find(r => r.name === ieri.campione.name);
    if (ex.name !== c.name && ex.posto === 4) out.push(`${ex.nome} went from champion to last.`);
    return out.join(' ');
}
