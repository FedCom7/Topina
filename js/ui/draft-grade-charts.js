/**
 * Draft Grades · la pagina di lega a grafici (2026-12-19).
 *
 * Due voti per squadra, e la pagina li tiene separati di proposito (deciso con
 * l'utente): DECISIONS = quanto erano giuste le scelte dal posto in cui si
 * pescava, ROSTER = quanto è forte sulla carta la rosa che ne è uscita. Si può
 * decidere tutto giusto dalla 4ª posizione di uno snake a 4 e avere comunque la
 * rosa più corta: il primo grafico è costruito per far vedere esattamente quello.
 *
 * Tutto quello che c'è qui usa SOLO ciò che si sapeva la sera del draft:
 * proiezioni preseason, ADP, lo storico dei giocatori. I punti veri della
 * stagione stanno in Draft Review, non qui.
 *
 * Ogni blocco è domanda (h2) → risposta calcolata (.ls-a) → grafico → nota,
 * la stessa forma di Draft Review e Analysis. I grafici SVG si disegnano sulla
 * larghezza VERA del contenitore (`C.W`) e la pagina li ridisegna al
 * ridimensionamento: a viewBox fisso sul telefono le scritte venivano da
 * cinque pixel (stessa lezione di Analysis).
 *
 * Il contesto `C` arriva da draftgrades.js: { year, dg, grades, pred, meta,
 * calib, T (key → name/logo/color), W, letterHTML }. I nomi delle squadre
 * arrivano da lì e non da team.js: questo modulo non entra nel giro di import
 * circolari di team.js.
 */

import { ttAttr } from './tooltip-ricco.js?v=3';
import { pickStarters } from '../data/team-eval.js?v=598';
import { letterForScore, gradeBand } from '../data/draft-grade.js?v=71';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const f0 = (n) => Math.round(n).toLocaleString('en-US');
const ord = (n) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
const surname = (name) => {
    const w = String(name || '').split(/\s+/).filter(x => !SUFFIX.test(x));
    return w.length > 1 ? w[w.length - 1] : (w[0] || '');
};
const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const OFF = ['QB', 'RB', 'WR', 'TE'];

/** Fascia di colore di una pick: verde sopra la media del board, rosso sotto. */
const tono = (score) => score >= 70 ? 'g2' : score >= 55 ? 'g1' : score >= 36 ? 'n' : score >= 23 ? 'r1' : 'r2';

function blk(q, a, body, how, extra = '') {
    return `<section class="ls-blk dg2-blk"${extra}><h2>${q}</h2><p class="ls-a">${a}</p>${body}${how ? `<p class="ls-how">${how}</p>` : ''}</section>`;
}

/** Nome della squadra nel suo colore, per le frasi-risposta. */
const nm = (C, k) => `<b style="color:${C.T[k].color}">${esc(C.T[k].name)}</b>`;

/** Tutte le pick dell'anno, con la squadra accanto e in ordine di chiamata. */
function allPicks(C) {
    return C.dg.ranking.flatMap(k => C.dg.byKey[k].picks.map(r => ({ ...r, k })))
        .sort((a, b) => a.pick - b.pick);
}

/** La card al passaggio di una singola pick: tutto quello che serve a giudicarla. */
function pickTT(C, r) {
    const righe = [
        ['Pick', `#${r.pick} · round ${r.round}`],
        ['Grade', `${r.letter} · ${r.grade}/100`, r.score >= 55 ? 'good' : r.score < 36 ? 'bad' : null],
        ['Projected', `${f0(r.value)} pt`],
    ];
    if (r.adp != null && !['K', 'DEF'].includes(r.pos)) righe.push(['Market ADP', `${(+r.adp).toFixed(1)} (${r.adp - r.pick >= 0 ? '+' : ''}${Math.round(r.adp - r.pick)})`]);
    if (r.survivalPct != null) righe.push(['Would have lasted', `${r.survivalPct}%`]);
    const linee = [];
    if (r.bestAlt) linee.push(`Best option on the board: ${r.bestAlt.name} (${r.bestAlt.pos})`);
    if (r.waitAlt) linee.push(`Waiting for you next turn: ${r.waitAlt.name} (${r.waitAlt.pos})`);
    return ttAttr({ occhiello: C.T[r.k].name, colore: C.T[r.k].color, titolo: `${r.player} · ${r.pos}`, righe, linee });
}

/* ─── 2 · processo contro risultato ──────────────────────────── */

export function processVsResult(C) {
    const { dg, W } = C;
    const hist = (C.calib?.history || []).filter(h => String(h.y) !== String(C.year));
    const now = dg.ranking.map(k => ({ k, d: dg.byKey[k].score, r: dg.byKey[k].roster.score }));
    const all = [...hist, ...now];
    const dMin = Math.min(...all.map(p => p.d)) - 4, dMax = Math.max(...all.map(p => p.d)) + 4;
    const rMin = Math.min(...all.map(p => p.r)) - 6, rMax = Math.max(...all.map(p => p.r)) + 6;
    const H = Math.round(Math.min(460, Math.max(320, W * 0.6)));
    const L = 44, R = 16, T = 26, B = 40, iw = W - L - R, ih = H - T - B;
    const sx = (v) => L + (v - dMin) / (dMax - dMin) * iw;
    const sy = (v) => T + ih - (v - rMin) / (rMax - rMin) * ih;
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const md = med(hist.length ? hist.map(h => h.d) : now.map(p => p.d));
    const mr = 50; // la media di lega è 50 per costruzione

    const thrD = dg.thresholds.team, thrR = dg.thresholds.roster;
    const histDots = hist.map(h => `<circle class="dg2-hdot" cx="${sx(h.d).toFixed(1)}" cy="${sy(h.r).toFixed(1)}" r="4.5"
        ${ttAttr({ occhiello: `${h.y} draft`, colore: C.T[h.k]?.color, titolo: C.T[h.k]?.name || h.k, righe: [['Decisions', letterForScore(h.d, thrD)], ['Roster on paper', letterForScore(h.r, thrR)]] })}/>`).join('');

    // etichette dell'anno: a destra del punto, spinte giù se si toccano
    const lab = now.map(p => ({ ...p, x: sx(p.d), y: sy(p.r) })).sort((a, b) => a.y - b.y);
    lab.forEach((p, i) => { p.ly = i ? Math.max(p.y, lab[i - 1].ly + 30) : p.y; });
    const nowDots = lab.map(p => {
        const t = dg.byKey[p.k];
        const right = p.x < L + iw - 130;
        const tx = right ? p.x + 14 : p.x - 14, anc = right ? 'start' : 'end';
        return `<g ${ttAttr({ occhiello: `${C.year} draft · #${t.slot} slot`, colore: C.T[p.k].color, titolo: C.T[p.k].name, righe: [['Decisions', `${t.letter} · ${ord(t.rank)}`], ['Roster on paper', `${t.roster.letter} · ${ord(t.roster.rank)}`], ['Starter value vs league', `${t.roster.rel >= 1 ? '+' : ''}${Math.round((t.roster.rel - 1) * 100)}%`]] })}>
            ${Math.abs(p.ly - p.y) > 4 ? `<line class="dg2-lead" x1="${p.x}" y1="${p.y}" x2="${tx}" y2="${p.ly - 4}"/>` : ''}
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="${C.T[p.k].color}" class="dg2-dot"/>
            <text x="${tx.toFixed(1)}" y="${(p.ly - 2).toFixed(1)}" text-anchor="${anc}" class="dg2-dname" fill="${C.T[p.k].color}">${esc(C.T[p.k].name)}</text>
            <text x="${tx.toFixed(1)}" y="${(p.ly + 12).toFixed(1)}" text-anchor="${anc}" class="dg2-dsub">${t.letter} calls · ${t.roster.letter} roster</text></g>`;
    }).join('');

    const q = (x, y, a, t1) => `<text class="dg2-quad" x="${x}" y="${y}" text-anchor="${a}">${t1}</text>`;
    const svg = `<svg class="dg2-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Decisions against roster on paper, one dot per team draft since 2019">
        <line class="dg2-guide" x1="${sx(md).toFixed(1)}" y1="${T}" x2="${sx(md).toFixed(1)}" y2="${T + ih}"/>
        <line class="dg2-guide" x1="${L}" y1="${sy(mr).toFixed(1)}" x2="${L + iw}" y2="${sy(mr).toFixed(1)}"/>
        <text class="dg2-gl" x="${L + 4}" y="${(sy(mr) - 5).toFixed(1)}">league-average roster</text>
        <text class="dg2-gl" x="${(sx(md) + 4).toFixed(1)}" y="${T + ih - 6}">typical decisions</text>
        ${q(L + iw - 4, T - 10, 'end', W < 560 ? 'GOOD CALLS · STRONG' : 'RIGHT CALLS · STRONG ROSTER')}
        ${q(L + 4, T - 10, 'start', W < 560 ? 'LOOSE CALLS · STRONG' : 'STRONG ROSTER · LOOSE CALLS')}
        ${q(L + iw - 4, T + ih + 16, 'end', W < 560 ? 'GOOD CALLS · SHORT' : 'RIGHT CALLS · SHORT ROSTER')}
        ${q(L + 4, T + ih + 16, 'start', 'MISSED ON BOTH')}
        ${histDots}${nowDots}
        <text class="dg2-axis" x="${L + iw / 2}" y="${H - 4}" text-anchor="middle">Decisions →</text>
        <text class="dg2-axis" x="${-(T + ih / 2)}" y="14" text-anchor="middle" transform="rotate(-90)">Roster on paper →</text>
    </svg>`;

    // la risposta: chi ha deciso meglio, chi ha la rosa migliore, e lo scarto più grande fra le due cose
    const by = dg.byKey;
    const bestD = dg.ranking[0];
    const bestR = dg.ranking.find(k => by[k].roster.rank === 1);
    const gap = [...dg.ranking].sort((a, b) => Math.abs(by[b].rank - by[b].roster.rank) - Math.abs(by[a].rank - by[a].roster.rank))[0];
    let a = bestD === bestR
        ? `${nm(C, bestD)} won both: the best calls and the strongest roster on paper.`
        : `${nm(C, bestD)} made the best calls; ${nm(C, bestR)} came out with the strongest roster.`;
    if (Math.abs(by[gap].rank - by[gap].roster.rank) >= 2) {
        a += ` ${nm(C, gap)}: ${ord(by[gap].rank)} in decisions, ${ord(by[gap].roster.rank)} on paper${by[gap].roster.rank > by[gap].rank ? ` — the #${by[gap].slot} slot did not give much to work with` : ''}.`;
    }
    return blk('Good decisions, strong roster — or just one of the two?', a,
        `<div class="dg2-scroll">${svg}</div>
        <div class="dr-legend"><span><i class="dg2-leg-h"></i>every team draft since 2019</span><span><i class="dg2-leg-n"></i>${C.year}</span></div>`,
        `Across the right: the calls were good given where each team was picking. Up top: the starting lineup that came out is stronger than the league's that year. The two grades are measured apart on purpose — since 2019 the roster on paper has tracked real points better (ρ +0.46) than the decisions (+0.34), but only the decisions are fully in a manager's hands.`);
}

/* ─── 3 · cosa permetteva il posto ───────────────────────────── */

export function slotChart(C) {
    const { dg } = C;
    const keys = [...dg.ranking].sort((a, b) => (dg.byKey[a].slot || 9) - (dg.byKey[b].slot || 9));
    const max = Math.max(...keys.map(k => dg.byKey[k].components.ceilingVOR), 1);
    const mean = keys.reduce((s, k) => s + dg.byKey[k].components.starterVOR, 0) / keys.length;
    const rows = keys.map(k => {
        const c = dg.byKey[k].components;
        const pct = Math.round(c.capture * 100);
        return `<div class="dg2-bul" style="--tm:${C.T[k].color}" ${ttAttr({ occhiello: `#${dg.byKey[k].slot} slot`, colore: C.T[k].color, titolo: C.T[k].name, righe: [['Best lineup these turns allowed', `${f0(c.ceilingVOR)} pt`], ['Lineup actually drafted', `${f0(c.starterVOR)} pt`], ['Captured', `${pct}%`, pct >= 75 ? 'good' : pct < 55 ? 'bad' : null]] })}>
            <span class="dg2-bul-n"><em>#${dg.byKey[k].slot}</em>${esc(C.T[k].name)}</span>
            <span class="dg2-bul-tr"><i class="dg2-bul-cap" style="width:${(c.ceilingVOR / max * 100).toFixed(1)}%"></i><i class="dg2-bul-got" style="width:${(c.starterVOR / max * 100).toFixed(1)}%"></i><i class="dg2-bul-mean" style="left:${(mean / max * 100).toFixed(1)}%"></i></span>
            <span class="dg2-bul-v"><b>${pct}%</b> of ${f0(c.ceilingVOR)}</span></div>`;
    }).join('');
    const hi = keys.reduce((a, k) => dg.byKey[k].components.ceilingVOR > dg.byKey[a].components.ceilingVOR ? k : a, keys[0]);
    const lo = keys.reduce((a, k) => dg.byKey[k].components.ceilingVOR < dg.byKey[a].components.ceilingVOR ? k : a, keys[0]);
    const cap = keys.reduce((a, k) => dg.byKey[k].components.capture > dg.byKey[a].components.capture ? k : a, keys[0]);
    const C1 = dg.byKey[hi].components, C2 = dg.byKey[lo].components;
    const a = `The #${dg.byKey[hi].slot} slot could reach ${f0(C1.ceilingVOR)} points of starter value, the #${dg.byKey[lo].slot} only ${f0(C2.ceilingVOR)} — ${Math.round((1 - C2.ceilingVOR / C1.ceilingVOR) * 100)}% less before a single decision. ${nm(C, cap)} got closest to what its turns allowed (${Math.round(dg.byKey[cap].components.capture * 100)}%).`;
    return blk('How much did the draft slot allow?', a,
        `<div class="dg2-buls">${rows}</div>
        <div class="dr-legend"><span><i class="dg2-leg-cap"></i>best lineup reachable from these turns</span><span><i class="dg2-leg-got"></i>lineup drafted</span><span><i class="dg2-leg-mean"></i>league average</span></div>`,
        `Points of projected value above a replacement starter, best lineup only. The ceiling keeps the real board fixed — every player counts as available at a team's turn if he was actually taken at that turn or later — so it is a fair upper bound, not a fantasy draft against nobody.`);
}

/* ─── 4 · il board ───────────────────────────────────────────── */

export function boardGrid(C) {
    const { dg } = C;
    const keys = [...dg.ranking].sort((a, b) => (dg.byKey[a].slot || 9) - (dg.byKey[b].slot || 9));
    const rounds = Math.max(...keys.map(k => dg.byKey[k].picks.length));
    const head = `<div class="dg2-bh"></div>${keys.map(k => `<div class="dg2-bh" style="--tm:${C.T[k].color}"><img src="${C.T[k].logo}" alt="" onerror="this.style.display='none'"><span>${esc(C.T[k].name)}</span></div>`).join('')}`;
    let body = '';
    for (let i = 0; i < rounds; i++) {
        body += `<div class="dg2-br">R${i + 1}<small>${i % 2 ? '←' : '→'}</small></div>`;
        for (const k of keys) {
            const r = dg.byKey[k].picks[i];
            if (!r) { body += '<div></div>'; continue; }
            body += `<button type="button" class="dg2-cell t-${tono(r.score)}" style="--pc:var(--pc-${r.pos})" data-player-modal
                data-player-name="${esc(r.player)}" data-pos="${r.pos}" data-nfl="${esc(r.nfl || '')}" data-year="${C.year}" ${pickTT(C, { ...r, k })}>
                <span class="dg2-cell-top"><i>${r.pos}</i><em>#${r.pick}</em></span>
                <b>${esc(surname(r.player))}</b><span class="dg2-cell-g">${r.letter}</span></button>`;
        }
    }
    const P = allPicks(C);
    const best = [...P].sort((a, b) => b.score - a.score)[0];
    const worst = [...P].filter(r => r.bestAlt).sort((a, b) => a.score - b.score)[0];
    const aCount = keys.map(k => ({ k, n: dg.byKey[k].picks.filter(r => r.score >= 66.7).length })).sort((a, b) => b.n - a.n);
    let a = `${nm(C, aCount[0].k)} made ${aCount[0].n} A-range picks, ${nm(C, aCount[aCount.length - 1].k)} ${aCount[aCount.length - 1].n}.`;
    if (best) a += ` Best call of the night: ${esc(best.player)} at #${best.pick} (${nm(C, best.k)}).`;
    if (worst && worst.score < 36) a += ` Costliest: ${esc(worst.player)} at #${worst.pick}, with ${esc(worst.bestAlt.name)} still on the board.`;
    return blk('The board, graded pick by pick', a,
        `<div class="dg2-scroll"><div class="dg2-board" style="--n:${keys.length}">${head}${body}</div></div>
        <div class="dr-legend dg2-tones"><span><i class="t-g2"></i>beat the board</span><span><i class="t-g1"></i>good</span><span><i class="t-n"></i>par</span><span><i class="t-r1"></i>below</span><span><i class="t-r2"></i>gave value away</span>
        ${OFF.concat(['K', 'DEF']).map(p => `<span><i class="dg2-pos" style="background:var(--pc-${p})"></i>${p}</span>`).join('')}</div>`,
        `Each cell is graded against the players realistically in play at that pick and against the best one who would still have been there at the team's next turn — taking someone who would have waited earns nothing, letting go of someone about to disappear costs. Tap a pick for the player card.`);
}

/* ─── 5 · il valore lasciato sul tavolo ──────────────────────── */

export function leakChart(C) {
    const { dg, W } = C;
    const P = allPicks(C);
    const N = P.length ? P[P.length - 1].pick : 1;
    const series = dg.ranking.map(k => {
        let cum = 0;
        const pts = [{ pick: 0, v: 0 }];
        for (const r of dg.byKey[k].picks) {
            const leak = Math.max(0, (r.parts?.ceiling ?? 0) - (r.parts?.pickedTotal ?? 0));
            cum += leak;
            pts.push({ pick: r.pick, v: cum, leak, r });
        }
        return { k, pts, total: cum };
    });
    const maxV = Math.max(10, ...series.map(s => s.total)) * 1.08;
    const H = Math.round(Math.min(380, Math.max(260, W * 0.45)));
    const L = 34, R = W < 560 ? 96 : 120, T = 14, B = 30, iw = W - L - R, ih = H - T - B;
    const sx = (p) => L + p / N * iw, sy = (v) => T + ih - v / maxV * ih;
    const size = Math.round(N / Math.max(1, Math.max(...dg.ranking.map(k => dg.byKey[k].picks.length))));
    const rounds = Math.ceil(N / size);
    const every = W < 560 ? 3 : 2;
    let grid = '';
    for (let i = 0; i < rounds; i++) {
        const x = sx(i * size);
        grid += `<line class="dg2-grid" x1="${x.toFixed(1)}" y1="${T}" x2="${x.toFixed(1)}" y2="${T + ih}"/>`;
        if (i % every === 0) grid += `<text class="dg2-tick" x="${(x + 3).toFixed(1)}" y="${H - 10}">R${i + 1}</text>`;
    }
    const step = maxV > 200 ? 100 : maxV > 80 ? 50 : 20;
    for (let v = step; v < maxV; v += step) grid += `<line class="dg2-grid dg2-grid--h" x1="${L}" y1="${sy(v).toFixed(1)}" x2="${L + iw}" y2="${sy(v).toFixed(1)}"/><text class="dg2-tick" x="${L - 6}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`;
    // etichette in fondo alle linee, scostate se si toccano
    const ends = series.map(s => ({ k: s.k, y: sy(s.total), total: s.total })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    const lines = series.map(s => {
        let d = `M${sx(0)},${sy(0)}`;
        for (let i = 1; i < s.pts.length; i++) d += ` H${sx(s.pts[i].pick).toFixed(1)} V${sy(s.pts[i].v).toFixed(1)}`;
        d += ` H${sx(N).toFixed(1)}`;
        const marks = s.pts.slice(1).filter(p => p.leak >= 3).map(p => `<circle class="dg2-lk" cx="${sx(p.pick).toFixed(1)}" cy="${sy(p.v).toFixed(1)}" r="${Math.min(9, 3 + p.leak / 8).toFixed(1)}" fill="${C.T[s.k].color}" ${pickTT(C, { ...p.r, k: s.k })}/>`).join('');
        return `<path d="${d}" class="dg2-line" stroke="${C.T[s.k].color}"/>${marks}`;
    }).join('');
    const labels = ends.map(e => `<text x="${sx(N) + 8}" y="${(e.y + 4).toFixed(1)}" class="dg2-end" fill="${C.T[e.k].color}">${esc(W < 560 ? C.T[e.k].abbr : C.T[e.k].name)} <tspan class="dg2-end-v">${f0(e.total)}</tspan></text>`).join('');
    const svg = `<svg class="dg2-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative value left on the board, pick by pick">${grid}${lines}${labels}</svg>`;

    const sorted = [...series].sort((a, b) => b.total - a.total);
    const top = sorted[0], low = sorted[sorted.length - 1];
    // la finestra di tre giri in cui la squadra che ha perso di più ha perso di più
    let win = null;
    for (let r0 = 1; r0 <= rounds - 2; r0++) {
        const v = top.pts.filter(p => p.r && p.r.round >= r0 && p.r.round <= r0 + 2).reduce((s, p) => s + p.leak, 0);
        if (!win || v > win.v) win = { r0, v };
    }
    let a = `${nm(C, top.k)} left the most value behind: ${f0(top.total)} points over the night`;
    a += win && top.total > 0 && win.v / top.total >= 0.4 ? `, ${Math.round(win.v / top.total * 100)}% of it in rounds ${win.r0}–${win.r0 + 2}.` : '.';
    a += ` ${nm(C, low.k)} the least: ${f0(low.total)}.`;
    return blk('Where was value left on the board?', a,
        `<div class="dg2-scroll">${svg}</div>`,
        `At every pick: the best plan the board offered (that player now plus the best one who would still be there next turn) minus the plan actually chosen, in projected points weighted by roster need. A flat line is a stretch of picks that took the best the board allowed; every step is a choice that cost something, and the bigger the dot the bigger the cost.`);
}

/* ─── 6 · il tempismo ────────────────────────────────────────── */

export function urgencyChart(C) {
    const { dg } = C;
    const rows = dg.ranking.map(k => {
        const ps = dg.byKey[k].picks.filter(r => r.survivalPct != null);
        const dots = ps.map(r => `<i class="dg2-u t-${tono(r.score)}" style="left:${r.survivalPct}%;--s:${(8 + Math.min(10, (r.parts?.stakes || 0) / 6)).toFixed(0)}px" ${pickTT(C, { ...r, k })}></i>`).join('');
        const waited = ps.filter(r => r.survivalBand === 'lasted');
        const cost = waited.reduce((s, r) => s + Math.max(0, (r.parts?.ceiling ?? 0) - (r.parts?.pickedTotal ?? 0)), 0);
        return { k, waited, cost, inTime: ps.filter(r => r.survivalBand === 'gone' && r.score >= 55).length,
            html: `<div class="dg2-urow" style="--tm:${C.T[k].color}"><span class="dg2-un">${esc(C.T[k].name)}</span>
                <span class="dg2-utr"><b class="z1"></b><b class="z2"></b><b class="z3"></b>${dots}</span>
                <span class="dg2-uv">${waited.length} could wait</span></div>` };
    });
    const most = [...rows].sort((a, b) => b.cost - a.cost)[0];
    const sharp = [...rows].sort((a, b) => b.inTime - a.inTime)[0];
    let a = most.waited.length
        ? `${nm(C, most.k)} took ${most.waited.length} player${most.waited.length > 1 ? 's' : ''} who would most likely still have been there a turn later${most.cost >= 5 ? `, and those picks cost ${f0(most.cost)} points of value` : ''}.`
        : 'Nobody took a player who would surely have waited.';
    if (sharp.inTime) a += ` ${nm(C, sharp.k)} timed it best: ${sharp.inTime} good players taken right before they would have been gone.`;
    return blk('Did they take players before they vanished?', a,
        `<div class="dg2-urg">
            <div class="dg2-uaxis"><span></span><span><em>gone before your next turn</em><em>coin flip</em><em>would have waited for you</em></span><span></span></div>
            ${rows.map(r => r.html).join('')}</div>
        <div class="dr-legend dg2-tones"><span><i class="t-g2"></i>beat the board</span><span><i class="t-g1"></i>good</span><span><i class="t-n"></i>par</span><span><i class="t-r1"></i>below</span><span><i class="t-r2"></i>gave value away</span><span>bigger dot = more at stake</span></div>`,
        `Each dot is a pick, placed at the chance that player would still have been on the board at the team's next turn — estimated from his market ADP and its spread, bent by what the teams picking in between still needed. Dots on the right are players nobody else was about to take: fine if nothing better was about to go, a waste if it was (the colour says which).`);
}

/* ─── 7 · reach e steal ──────────────────────────────────────── */

export function marketChart(C) {
    const { dg, W } = C;
    const P = allPicks(C).filter(r => r.adp != null && !['K', 'DEF'].includes(r.pos));
    if (P.length < 8) return '';
    const N = Math.max(...allPicks(C).map(r => r.pick));
    const CL = 30;
    const rowH = 54, L = W < 560 ? 46 : 110, R = 10, iw = W - L - R;
    const H = dg.ranking.length * rowH + 22;
    const sx = (p) => L + (p - 0.5) / N * iw;
    const barW = Math.max(2, Math.min(7, iw / N - 2));
    const rowsSvg = dg.ranking.map((k, i) => {
        const y0 = i * rowH + rowH / 2;
        const bars = P.filter(r => r.k === k).map(r => {
            const d = Math.max(-CL, Math.min(CL, r.adp - r.pick));
            const h = Math.abs(d) / CL * (rowH / 2 - 4);
            const y = d >= 0 ? y0 - h : y0;
            return `<rect class="dg2-mk ${d >= 0 ? 'is-steal' : 'is-reach'}" x="${(sx(r.pick) - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1.5, h).toFixed(1)}" rx="1.5" ${pickTT(C, r)}/>`;
        }).join('');
        return `<text x="${L - 10}" y="${y0 + 4}" text-anchor="end" class="dg2-rn" fill="${C.T[k].color}">${esc(W < 560 ? C.T[k].abbr : C.T[k].name)}</text>
            <line class="dg2-zero" x1="${L}" y1="${y0}" x2="${L + iw}" y2="${y0}"/>${bars}`;
    }).join('');
    let ticks = '';
    for (let p = 1; p <= N; p += (W < 560 ? 12 : 8)) ticks += `<text class="dg2-tick" x="${sx(p).toFixed(1)}" y="${H - 4}" text-anchor="middle">#${p}</text>`;
    const svg = `<svg class="dg2-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Picks against market ADP">${rowsSvg}${ticks}</svg>`;

    const steal = [...P].sort((a, b) => (b.adp - b.pick) - (a.adp - a.pick))[0];
    const reach = [...P].sort((a, b) => (a.adp - a.pick) - (b.adp - b.pick))[0];
    const net = dg.ranking.map(k => ({ k, n: P.filter(r => r.k === k).reduce((s, r) => s + Math.max(-CL, Math.min(CL, r.adp - r.pick)), 0) })).sort((a, b) => b.n - a.n);
    let a = `Biggest steal: ${esc(steal.player)} went ${Math.round(steal.adp - steal.pick)} picks after his ADP, to ${nm(C, steal.k)}. Biggest reach: ${esc(reach.player)}, ${Math.round(reach.pick - reach.adp)} picks early (${nm(C, reach.k)}).`;
    if (net[0].n > 0) a += ` Over the whole night ${nm(C, net[0].k)} got the most out of the market.`;
    return blk('Who beat the market, who paid over it?', a,
        `<div class="dg2-scroll">${svg}</div>
        <div class="dr-legend"><span><i class="dg2-leg-steal"></i>taken after his ADP (steal)</span><span><i class="dg2-leg-reach"></i>taken before it (reach)</span></div>`,
        `Market ADP is the average draft position across public full-PPR drafts before the season, read as an overall order. Bars are capped at 30 picks either way. Kickers and defenses are left out: their ADP comes from 12-team leagues and says nothing about a 4-team board. A reach is not a mistake by itself — the Board above says whether it was worth it.`);
}

/* ─── 8 · le corse ai ruoli ──────────────────────────────────── */

export function runsChart(C) {
    const { W } = C;
    const P = allPicks(C);
    if (!P.length) return '';
    const N = P[P.length - 1].pick;
    const rowH = 30, L = 46, R = 12, iw = W - L - R, H = POS.length * rowH + 24;
    const sx = (p) => L + (p - 0.5) / N * iw;
    // la corsa più fitta: il massimo di un ruolo dentro sei pick consecutive
    let run = null;
    for (const pos of OFF) {
        for (let s = 1; s <= N - 5; s++) {
            const inWin = P.filter(r => r.pick >= s && r.pick < s + 6 && r.pos === pos);
            if (inWin.length >= 3 && (!run || inWin.length > run.list.length)) run = { pos, list: inWin };
        }
    }
    const runSet = new Set(run ? run.list.map(r => r.pick) : []);
    const rows = POS.map((pos, i) => {
        const y = i * rowH + rowH / 2 + 4;
        const dots = P.filter(r => r.pos === pos).map(r => `<circle cx="${sx(r.pick).toFixed(1)}" cy="${y}" r="${runSet.has(r.pick) ? 7 : 5.5}" fill="${C.T[r.k].color}" class="dg2-rd${runSet.has(r.pick) ? ' is-run' : ''}" ${pickTT(C, r)}/>`).join('');
        return `<text x="${L - 10}" y="${y + 4}" text-anchor="end" class="dg2-rn">${pos}</text><line class="dg2-zero" x1="${L}" y1="${y}" x2="${L + iw}" y2="${y}"/>${dots}`;
    }).join('');
    const band = run ? `<rect class="dg2-runband" x="${(sx(run.list[0].pick) - 10).toFixed(1)}" y="2" width="${(sx(run.list[run.list.length - 1].pick) - sx(run.list[0].pick) + 20).toFixed(1)}" height="${H - 24}" rx="8"/>` : '';
    let ticks = '';
    for (let p = 1; p <= N; p += (W < 560 ? 12 : 8)) ticks += `<text class="dg2-tick" x="${sx(p).toFixed(1)}" y="${H - 4}" text-anchor="middle">#${p}</text>`;
    const svg = `<svg class="dg2-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Every pick by position and team">${band}${rows}${ticks}</svg>`;
    let a = 'No real position runs: the board was taken evenly.';
    if (run) {
        const first = run.list[0].pick, last = run.list[run.list.length - 1].pick;
        const who = {};
        run.list.forEach(r => { who[r.k] = (who[r.k] || 0) + 1; });
        const out = C.dg.ranking.filter(k => !who[k]);
        a = `The run of the night: ${run.list.length} ${run.pos}s between picks #${first} and #${last}`;
        a += out.length ? ` — ${out.map(k => nm(C, k)).join(' and ')} sat it out.` : '.';
        const firsts = {};
        OFF.forEach(pos => { const f = P.find(r => r.pos === pos); if (f) firsts[pos] = f; });
        const te = firsts.TE, qb = firsts.QB;
        if (qb && te) a += ` First QB at #${qb.pick} (${nm(C, qb.k)}), first TE at #${te.pick} (${nm(C, te.k)}).`;
    }
    return blk('When did each position come off the board?', a,
        `<div class="dg2-scroll">${svg}</div>
        <div class="dr-legend">${C.dg.ranking.map(k => `<span><i style="background:${C.T[k].color}"></i>${esc(C.T[k].name)}</span>`).join('')}</div>`,
        `One dot per pick, in the order they were called. A run is when a position goes in a cluster and the teams picking after it find the shelf empty.`);
}

/* ─── 9 · la rosa per ruolo e il rischio ─────────────────────── */

export function rosterShape(C) {
    const { dg, grades, meta } = C;
    // titolari di ogni squadra per ruolo (il FLEX conta per il suo ruolo vero)
    const by = {};
    for (const g of grades) {
        const list = g.list.filter(p => p.value != null);
        const { starters } = pickStarters(list, 'value');
        by[g.key] = {};
        POS.forEach(pos => { by[g.key][pos] = { pts: 0, who: [] }; });
        starters.forEach(p => { if (by[g.key][p.pos]) { by[g.key][p.pos].pts += p.value || 0; by[g.key][p.pos].who.push(p.player); } });
    }
    const keys = dg.ranking.filter(k => by[k]);
    const rowsHTML = POS.map(pos => {
        const mean = keys.reduce((s, k) => s + by[k][pos].pts, 0) / (keys.length || 1);
        const dots = keys.map(k => {
            const d = mean ? (by[k][pos].pts - mean) / mean : 0;
            const x = 50 + Math.max(-45, Math.min(45, d * 100));
            return `<i class="dg2-pd" style="left:${x.toFixed(1)}%;background:${C.T[k].color}" ${ttAttr({ occhiello: pos, colore: C.T[k].color, titolo: C.T[k].name, righe: [['Starters', `${f0(by[k][pos].pts)} pt`], ['vs league', `${d >= 0 ? '+' : ''}${Math.round(d * 100)}%`, d >= 0.1 ? 'good' : d <= -0.1 ? 'bad' : null]], linee: by[k][pos].who })}></i>`;
        }).join('');
        return `<div class="dg2-prow"><span class="dg2-pn"><i class="dg2-pos" style="background:var(--pc-${pos})"></i>${pos}</span><span class="dg2-ptr"><b></b>${dots}</span></div>`;
    }).join('');
    // punti forti e buchi: lo scarto più grande per squadra
    const edges = keys.map(k => {
        const ds = POS.map(pos => {
            const mean = keys.reduce((s, kk) => s + by[kk][pos].pts, 0) / keys.length;
            return { pos, d: mean ? (by[k][pos].pts - mean) / mean : 0 };
        }).sort((a, b) => b.d - a.d);
        return { k, best: ds[0], worst: ds[ds.length - 1] };
    });
    const bigEdge = [...edges].sort((a, b) => b.best.d - a.best.d)[0];
    const bigHole = [...edges].sort((a, b) => a.worst.d - b.worst.d)[0];
    const a = `Biggest edge: ${nm(C, bigEdge.k)} at ${bigEdge.best.pos}, ${Math.round(bigEdge.best.d * 100)}% above the league's starters. Biggest hole: ${nm(C, bigHole.k)} at ${bigHole.worst.pos}, ${Math.round(-bigHole.worst.d * 100)}% below.`;
    const shape = blk('Where is each roster strong, where is it short?', a,
        `<div class="dg2-pos-chart"><div class="dg2-paxis"><span><em>−45%</em><em>league starters</em><em>+45%</em></span></div>${rowsHTML}</div>
        <div class="dr-legend">${keys.map(k => `<span><i style="background:${C.T[k].color}"></i>${esc(C.T[k].name)}</span>`).join('')}</div>`,
        `Projected points of each team's best starting lineup, position by position (the flex counts for its real position), against the league average at that position.`);

    // il rischio dallo storico: quanto valore poggia su giocatori in calo
    const CAT = [
        ['up', 'Trending up', 'dg2-r-up'],
        ['flat', 'Steady', 'dg2-r-flat'],
        ['new', 'No track record', 'dg2-r-new'],
        ['medio', 'Declining', 'dg2-r-med'],
        ['alto', 'Declining veteran', 'dg2-r-high'],
    ];
    const risk = keys.map(k => {
        const g = grades.find(x => x.key === k);
        const tot = {}; CAT.forEach(([c]) => { tot[c] = { v: 0, who: [] }; });
        let all = 0;
        for (const p of g.list) {
            const det = meta.detailOf?.(p);
            const c = det?.risk?.level || (det?.hist?.trend === 'up' ? 'up' : det?.hist?.trend ? 'flat' : 'new');
            tot[c].v += p.value || 0; tot[c].who.push(p.player); all += p.value || 0;
        }
        return { k, tot, all };
    });
    const riskRows = risk.map(r => `<div class="dg2-rrow"><span class="dg2-un" style="color:${C.T[r.k].color}">${esc(C.T[r.k].name)}</span><span class="dg2-rbar">${CAT.map(([c, label, cls]) => {
        const w = r.all ? r.tot[c].v / r.all * 100 : 0;
        return w > 0 ? `<i class="${cls}" style="width:${w.toFixed(1)}%" ${ttAttr({ occhiello: C.T[r.k].name, titolo: label, righe: [['Share of projected value', `${Math.round(w)}%`]], linee: r.tot[c].who })}></i>` : '';
    }).join('')}</span><span class="dg2-uv">${Math.round((r.tot.medio.v + r.tot.alto.v) / (r.all || 1) * 100)}% declining</span></div>`).join('');
    const worstRisk = [...risk].sort((a, b) => (b.tot.medio.v + b.tot.alto.v) / (b.all || 1) - (a.tot.medio.v + a.tot.alto.v) / (a.all || 1))[0];
    const share = Math.round((worstRisk.tot.medio.v + worstRisk.tot.alto.v) / (worstRisk.all || 1) * 100);
    const ra = share >= 10
        ? `${nm(C, worstRisk.k)} leaned hardest on players coming off a decline: ${share}% of its projected value${worstRisk.tot.alto.who.length ? `, including ${worstRisk.tot.alto.who.slice(0, 2).map(esc).join(' and ')} — declining veterans, who have flopped 36% of the time in this league` : ''}.`
        : `Nobody leaned on declining players: at most ${share}% of a roster's projected value.`;
    const riskBlk = blk('How much risk came with the picks?', ra,
        `<div class="dg2-risk">${riskRows}</div>
        <div class="dr-legend">${CAT.map(([, label, cls]) => `<span><i class="${cls}"></i>${label}</span>`).join('')}</div>`,
        `Share of each roster's projected value by the players' recent history: last season's per-game output against the seasons before. Since 2019, declining players have flopped 17% of the time and declining veterans (6+ years) 36%, against a league average of 10%. It is a warning light, not part of either grade.`);
    return shape + riskBlk;
}
