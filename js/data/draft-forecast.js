/**
 * Draft Analysis — i conti della pagina (#draftanalysis). Zero DOM.
 *
 * La previsione vera la fa OFFLINE `scripts/build-draft-forecast.mjs`
 * (volume di squadra → quota → punti per occasione → partite, tarato su
 * 2016-2025, backtest leave-one-season-out): qui si legge e basta. In più ci
 * sono le due cose che devono girare nel browser perché dipendono da chi
 * guarda:
 *
 *  1. WHAT-IF. Si muovono il volume di una squadra o la quota di un
 *     giocatore, e si rifanno i conti con le stesse derivate del modello
 *     (`model[pos].kT/kC/kQ`, scritte dal builder): punti a partita =
 *     base + kT·bersagli + kC·portate (+ kQ·quota lanci per i QB). Le quote
 *     di una squadra sono una torta: alzandone una, le altre scendono in
 *     proporzione e il totale resta quello del modello. Le probabilità si
 *     rileggono dalla curva punti → probabilità del suo ruolo nello stesso
 *     file (interpolazione), non si risimulano: è la stessa simulazione, letta
 *     a un altro punto.
 *
 *  2. SIMULATORE DEL DRAFT. Lo snake a 4 squadre giocato N volte dal mio
 *     posto. Gli avversari scelgono con `opponentPickProbs` di draft-grade.js
 *     — ordine di mercato (ADP) piegato dal fabbisogno, il modello tarato sui
 *     420 pick veri della lega — così "chi arriva al mio turno" è lo stesso
 *     metro in tutto il sito. Quando l'ADP non c'è ancora (la stagione dopo,
 *     fino all'estate) il mercato è sostituito dalla nostra proiezione in
 *     ordine di valore sopra il waiver, e la pagina lo dichiara.
 *     Si simulano i 14 giri dei ruoli d'attacco: K e DEF agli ultimi due, come
 *     dice ogni guida e come la lega fa davvero.
 */

import { opponentPickProbs } from './draft-grade.js?v=72';

export const OFF = ['QB', 'RB', 'WR', 'TE'];
export const NUM_TEAMS = 4;
export const SIM_ROUNDS = 14;

const cache = new Map();
function getJSON(url) {
    if (!cache.has(url)) {
        cache.set(url, fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null));
    }
    return cache.get(url);
}

export const getForecastMeta = () => getJSON('data/model/draft_forecast_meta.json');
export const getForecast = (year) => getJSON(`data/model/draft_forecast_${year}.json`);

/* ─────────────────────────────── what-if ─────────────────────────────── */

const SHARE_KEYS = { tS: 'tgt', rS: 'car', qS: null };

/**
 * @param F      il file della stagione
 * @param team   sigla NFL
 * @param adj    { tgtPg?, carPg?, shares: { [id]: { tS?, rS?, qS? } } }
 * @returns righe della squadra con pts/fpg/pS/pE/pB/rank ricalcolati, e il
 *          volume usato. Le righe di partenza non si toccano.
 */
export function whatIf(F, team, adj = {}) {
    const T = F.teams[team];
    const rows = F.players.filter(p => p.team === team).map(p => ({ ...p }));
    const tgtPg = adj.tgtPg ?? T.tgtPg;
    const carPg = adj.carPg ?? T.carPg;
    const locked = adj.shares || {};

    for (const k of ['tS', 'rS', 'qS']) {
        const total = rows.reduce((s, r) => s + (r[k] || 0), 0);
        if (!total) continue;
        const fixed = rows.filter(r => locked[r.id]?.[k] != null);
        const fixedSum = fixed.reduce((s, r) => s + locked[r.id][k], 0);
        const freeBase = rows.filter(r => locked[r.id]?.[k] == null).reduce((s, r) => s + (r[k] || 0), 0);
        // quello che resta della torta va agli altri, in proporzione a quanto
        // il modello dava loro; se la quota bloccata sfora il totale, gli
        // altri vanno a zero e la torta si allarga (lo dice la pagina)
        const left = Math.max(0, total - fixedSum);
        const f = freeBase > 0 ? left / freeBase : 0;
        for (const r of rows) r[k] = locked[r.id]?.[k] != null ? locked[r.id][k] : (r[k] || 0) * f;
    }
    for (const r of rows) {
        const m = F.model[r.pos];
        r.tgt = r.tS * tgtPg;
        r.car = r.rS * carPg;
        r.fpg = Math.max(0, r.base + m.kT * r.tgt + m.kC * r.car + m.kQ * (r.qS || 0));
        const gf = r.pos === 'QB' ? Math.min(m.cap ?? 0.76, r.qS || 0) : r.gf;
        r.pts = r.fpg * gf * F.G;
        // la curva del ruolo dice di quanto CAMBIA la probabilità: si parte da
        // quella simulata del giocatore, così chi non si tocca resta identico
        const c = curveFor(F, r.pos);
        const o = F.players.find(p => p.id === r.id);
        for (const k of ['pS', 'pE', 'pB']) {
            r[k] = Math.abs(r.pts - o.pts) < 0.05 ? o[k]
                : Math.max(0, Math.min(1, o[k] + interp(c, r.pts, k) - interp(c, o.pts, k)));
        }
        r.rank = 1 + F.players.filter(p => p.pos === r.pos && p.team !== team && p.pts > r.pts).length
            + rows.filter(o => o.pos === r.pos && o !== r && o.pts > r.pts).length;
    }
    return { rows, tgtPg, carPg };
}

const curves = new WeakMap();
function curveFor(F, pos) {
    let byPos = curves.get(F);
    if (!byPos) { byPos = {}; curves.set(F, byPos); }
    if (!byPos[pos]) byPos[pos] = F.players.filter(p => p.pos === pos).sort((a, b) => a.pts - b.pts);
    return byPos[pos];
}
function interp(list, x, k) {
    if (!list.length) return 0;
    if (x <= list[0].pts) return list[0][k];
    if (x >= list[list.length - 1].pts) return list[list.length - 1][k];
    let lo = 0, hi = list.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid].pts <= x) lo = mid; else hi = mid; }
    const a = list[lo], b = list[hi];
    const t = b.pts === a.pts ? 0 : (x - a.pts) / (b.pts - a.pts);
    // la curva per giocatore è rumorosa (simulazioni finite): si prende la
    // media mobile dei vicini invece del punto secco
    const s = (i) => mean(list.slice(Math.max(0, i - 2), i + 3).map(p => p[k]));
    return s(lo) + t * (s(hi) - s(lo));
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/* ───────────────────────────── valore e mercato ───────────────────────────── */

/** Il livello del waiver per ruolo: il primo che in una lega a 4 resta fuori dalle rose. */
export function replacement(F, key = 'pts') {
    const out = {};
    // 4 squadre × 16 giri: ~64 giocatori in rosa, di cui ~56 d'attacco.
    // Il waiver è il primo oltre la linea più la panchina tipica del ruolo.
    const DEPTH = { QB: 6, RB: 18, WR: 20, TE: 6 };
    for (const pos of OFF) {
        const s = F.players.filter(p => p.pos === pos).map(p => p[key] ?? p.pts).sort((a, b) => b - a);
        out[pos] = s[DEPTH[pos]] ?? 0;
    }
    return out;
}

/** L'ordine di mercato: ADP vero se c'è, se no la proiezione per valore sopra il waiver. */
export function marketOrder(F) {
    const withAdp = F.players.filter(p => p.adp != null).length;
    const hasAdp = withAdp >= 60;
    const repl = replacement(F);
    const list = F.players.map(p => ({ ...p, vor: p.pts - repl[p.pos] }));
    if (hasAdp) {
        for (const p of list) p.mkt = p.adp ?? 300;
    } else {
        [...list].sort((a, b) => b.vor - a.vor).forEach((p, i) => { p.mkt = i + 1; });
    }
    return { list, hasAdp, repl };
}

/* ───────────────────────────── simulatore ───────────────────────────── */

/** Chi sceglie al pick n (1-based) di uno snake a 4. */
export function teamAtPick(n) {
    const r = Math.ceil(n / NUM_TEAMS);
    const i = (n - 1) % NUM_TEAMS;
    return r % 2 === 1 ? i : NUM_TEAMS - 1 - i;
}
export function myPicks(slot, rounds = SIM_ROUNDS) {
    const out = [];
    for (let n = 1; n <= rounds * NUM_TEAMS; n++) if (teamAtPick(n) === slot - 1) out.push(n);
    return out;
}

const STARTERS = { QB: 1, RB: 2, WR: 2, TE: 1 };
export const STRATEGIES = {
    balanced: { label: 'Best value', hint: 'projected points over the waiver line', key: 'pts' },
    upside: { label: 'Chase ceilings', hint: 'the 90th-percentile season over the waiver line', key: 'p90' },
    floor: { label: 'Protect the floor', hint: 'the 10th-percentile season over the waiver line', key: 'p10' },
};

/** Quanto vale per ME il prossimo giocatore di quel ruolo, a rosa data. */
function myValue(p, roster, strat, repl, pickNo) {
    const have = roster.filter(r => r.pos === p.pos).length;
    const need = STARTERS[p.pos];
    const flexHave = Math.max(0, roster.filter(r => r.pos === 'RB').length - 2) + Math.max(0, roster.filter(r => r.pos === 'WR').length - 2);
    // il waiver si misura nella stessa moneta della strategia: il p10 del
    // giocatore contro il p10 di chi sta sul waiver, non contro la sua media
    const v = (p[strat.key] ?? p.pts) - repl[strat.key][p.pos];
    let mult;
    if (have < need) mult = 1;
    else if ((p.pos === 'RB' || p.pos === 'WR') && flexHave < 1) mult = 0.85;   // il flex
    else if (p.pos === 'QB' || p.pos === 'TE') mult = have >= 2 ? 0 : (pickNo > 36 ? 0.25 : 0.08);
    else mult = 0.35 / (1 + 0.5 * (have - need));                               // panchina
    // un valore negativo (sotto il waiver) non deve diventare "migliore"
    // moltiplicandolo per un peso piccolo
    return v >= 0 ? v * mult : v * (2 - mult) - 1000 * (mult === 0 ? 1 : 0);
}

/**
 * @returns { picks: [n…], at: [{ pick, round, avail: Map(id→p), chosen: Map(id→count) }],
 *            lineup: punti medi dei titolari, hasAdp }
 */
export function simulateDraft(F, { slot = 1, sims = 300, strategy = 'balanced', seed = 7 } = {}) {
    const { list, hasAdp } = marketOrder(F);
    const repl = { pts: replacement(F, 'pts'), p90: replacement(F, 'p90'), p10: replacement(F, 'p10') };
    const strat = STRATEGIES[strategy] || STRATEGIES.balanced;
    const picks = myPicks(slot);
    const at = picks.map(n => ({ pick: n, round: Math.ceil(n / NUM_TEAMS), avail: new Map(), chosen: new Map() }));
    const rand = rng(seed + slot * 101 + Object.keys(STRATEGIES).indexOf(strategy) * 7);
    const adpDisp = new Map(list.map(p => [p.id, { adp: p.mkt, stdev: p.adpSd ?? Math.max(3, p.mkt * 0.18) }]));
    const entries = list.map(p => ({ key: p.id, pos: p.pos, adp: p.mkt, p }));
    let lineupSum = 0;
    const total = SIM_ROUNDS * NUM_TEAMS;

    for (let s = 0; s < sims; s++) {
        const taken = new Set();
        const rosters = Array.from({ length: NUM_TEAMS }, () => []);
        let mi = 0;
        for (let n = 1; n <= total; n++) {
            const t = teamAtPick(n);
            const available = entries.filter(e => !taken.has(e.key));
            let pick;
            if (t === slot - 1) {
                const slotStat = at[mi++];
                for (const e of available) slotStat.avail.set(e.key, (slotStat.avail.get(e.key) || 0) + 1);
                let best = null, bv = -Infinity;
                for (const e of available) {
                    const v = myValue(e.p, rosters[t], strat, repl, n);
                    if (v > bv) { bv = v; best = e; }
                }
                pick = best;
                slotStat.chosen.set(pick.key, (slotStat.chosen.get(pick.key) || 0) + 1);
            } else {
                // l'avversario: ventaglio di draft-grade, campionato
                const probs = opponentPickProbs(available, rosters[t].map(r => ({ pos: r.pos })), n, adpDisp, new Map());
                let u = rand(), chosen = null;
                for (const [k, pr] of probs) { u -= pr; if (u <= 0) { chosen = k; break; } }
                pick = available.find(e => e.key === (chosen ?? [...probs.keys()][0])) || available[0];
            }
            taken.add(pick.key);
            rosters[t].push(pick.p);
        }
        lineupSum += lineupPoints(rosters[slot - 1]);
    }
    for (const a of at) {
        for (const [k, c] of a.avail) a.avail.set(k, c / sims);
        for (const [k, c] of a.chosen) a.chosen.set(k, c / sims);
    }
    return { picks, at, lineup: lineupSum / sims, hasAdp, byId: new Map(list.map(p => [p.id, p])) };
}

/** I punti della formazione titolare migliore di una rosa (QB, 2 RB, 2 WR, TE, FLEX). */
export function lineupPoints(roster) {
    const by = (pos) => roster.filter(p => p.pos === pos).map(p => p.pts).sort((a, b) => b - a);
    const qb = by('QB'), rb = by('RB'), wr = by('WR'), te = by('TE');
    const flex = [...rb.slice(2), ...wr.slice(2)].sort((a, b) => b - a)[0] || 0;
    const s = (a, n) => a.slice(0, n).reduce((x, y) => x + y, 0);
    return s(qb, 1) + s(rb, 2) + s(wr, 2) + s(te, 1) + flex;
}

function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
