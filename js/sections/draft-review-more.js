/**
 * Draft Review — le schede Players, Moves e Teams (#draftreview).
 *
 * La scheda Overview (sections/draft-review.js) racconta il draft a posteriori;
 * queste tre scendono nei dettagli: come hanno giocato i giocatori (rischio e
 * rendimento, ruolo e produzione, proiezione contro realtà), come si è mosso
 * il mercato (timeline, sankey delle rose, alluvial, rete degli spostamenti,
 * butterfly effect, capitale speso contro punti avuti) e la stagione di ogni
 * squadra (streamgraph, calendario dei titolari, timeline circolare).
 *
 * Stessa voce di Analysis: domanda, risposta calcolata, grafico, nota.
 * I conti stanno in `js/data/season-moves.js` e `draft-hindsight.js`.
 *
 * Colori: squadre = TEAM_PALETTE.bright; ruoli = la palette validata di Depth
 * Charts (--pc-*); origine = colore della squadra (draft), ambra (waiver),
 * viola (scambio). Verde e rosso solo per esplosioni e infortuni, sempre con
 * forma e legenda accanto.
 */

import { TEAMS } from './team.js?v=952';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { niceTicks } from '../ui/charts.js?v=15';
import { ttAttr } from '../ui/tooltip-ricco.js?v=3';
import { surname } from '../data/draft-hindsight.js?v=29';
import { OFFENSE } from '../data/season-moves.js?v=25';

const col = (k) => TEAM_PALETTE[k]?.bright || '#888';
const nome = (k) => TEAMS[k]?.name || k;
const logo = (k) => TEAMS[k]?.logo || '';
const f0 = (n) => Math.round(n).toLocaleString('en-US');
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const sg = (n, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tm = (k) => `<span class="tm" style="--tm:${col(k)}">${esc(nome(k))}</span>`;
// genitivo inglese: "Lasers'" e non "Lasers's" (anche dentro lo <span> della squadra)
const poss = (n) => /s(<\/span>)?$/.test(n) ? n.replace(/s(<\/span>)?$/, "s'$1") : n.replace(/(<\/span>)?$/, "'s$1");
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const median = (a) => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pc = (pos) => `var(--pc-${pos})`;
// waiver in BLU, non ambra: l'arancio di Capi e l'oro di Lasers sono già
// ambra, e in un grafico colorato per origine si leggevano come waiver
const ORIG = { draft: null, waiver: 'var(--dr-waiver)', trade: 'var(--accent-purple)' };
const origCol = (o, k) => ORIG[o] || col(k);
const ORIG_LABEL = { draft: 'Own pick', waiver: 'Waiver', trade: 'Trade' };

function blk(q, a, body, how) {
    return `<section class="ls-blk"><h2>${q}</h2><p class="ls-a">${a}</p>${body}${how ? `<p class="ls-how">${how}</p>` : ''}</section>`;
}
const svg = (W, H, inner, label, min = 620) =>
    `<div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg" style="min-width:${min}px" role="img" aria-label="${esc(label)}">${inner}</svg></div>`;

/** Legenda dei ruoli che è anche un filtro: un clic spegne il ruolo nel grafico. */
const posFilter = (list) => `<div class="dr-legend dr-filter">${list.map(p =>
    `<button type="button" data-dr-pos="${p}"><i style="background:${pc(p)}"></i>${p}</button>`).join('')}<small>tap to hide</small></div>`;
const teamLegend = (keys) => `<div class="dr-legend">${keys.map(k => `<span><i style="background:${col(k)}"></i>${esc(nome(k))}</span>`).join('')}</div>`;

/** Assi e griglia di un piano x/y. */
function axes({ W, H, L, R, T, B, xt, yt, x, y, xl, yl, xf = f0, yf = f0 }) {
    return `
        ${yt.map(v => `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - R}" y2="${y(v).toFixed(1)}" class="ls-grid-l"/>
            <text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="t-muted dr-s">${yf(v)}</text>`).join('')}
        ${xt.map(v => `<line x1="${x(v).toFixed(1)}" y1="${T}" x2="${x(v).toFixed(1)}" y2="${H - B}" class="ls-grid-l"/>
            <text x="${x(v).toFixed(1)}" y="${H - B + 16}" text-anchor="middle" class="t-muted dr-s">${xf(v)}</text>`).join('')}
        <text x="${L + (W - L - R) / 2}" y="${H - 6}" text-anchor="middle" class="t-muted dr-s">${xl}</text>
        <text transform="rotate(-90)" x="${-(T + (H - T - B) / 2)}" y="13" text-anchor="middle" class="t-muted dr-s">${yl}</text>`;
}

/** Etichette che non si pestano: scarta quelle che cadrebbero su un'altra. */
function placeLabels(cands, W) {
    const out = [];
    for (const c of cands) {
        const w = c.text.length * 6.2 + 6;
        const left = c.x + 9 + w > W - 6;
        const x0 = left ? c.x - 9 - w : c.x + 9;
        const box = { x0, x1: x0 + w, y0: c.y - 9, y1: c.y + 5 };
        if (out.some(o => !(box.x1 < o.box.x0 || box.x0 > o.box.x1 || box.y1 < o.box.y0 || box.y0 > o.box.y1))) continue;
        out.push({ ...c, box, anchor: left ? 'end' : 'start', tx: left ? c.x - 9 : c.x + 9 });
    }
    return out.map(c => `<text x="${c.tx.toFixed(1)}" y="${(c.y + 4).toFixed(1)}" text-anchor="${c.anchor}" class="t-strong dr-v dr-lab">${esc(c.text)}</text>`).join('');
}

/* ═════════════════════════════ PLAYERS ═════════════════════════════ */

export function playersTab(S) {
    return [riskReturn(S), usageBubbles(S), projHexbin(S), ratioSwarm(S), slopeTop(S), packLineups(S)].filter(Boolean).join('');
}

/** Risk / return: σ settimanale contro media, bolla = partite giocate. */
function riskReturn(S) {
    const P = S.players.filter(p => OFFENSE.includes(p.pos) && p.gp >= 5 && p.onRosterWeeks >= 3);
    if (P.length < 8) return '';
    const W = 780, H = 440, L = 52, R = 20, T = 18, B = 42;
    const xt = niceTicks(0, Math.max(...P.map(p => p.sd)) * 1.04, 5), yt = niceTicks(0, Math.max(...P.map(p => p.mean)) * 1.04, 5);
    const x = (v) => L + v / xt[xt.length - 1] * (W - L - R);
    const y = (v) => H - B - v / yt[yt.length - 1] * (H - T - B);
    // i raggi del coefficiente di variazione: sotto 0.5 si gioca tranquilli
    const ray = (cv, lab) => {
        const yMax = yt[yt.length - 1], xMax = xt[xt.length - 1];
        const ex = Math.min(xMax, yMax * cv), ey = ex / cv;
        return `<line x1="${x(0)}" y1="${y(0)}" x2="${x(ex).toFixed(1)}" y2="${y(ey).toFixed(1)}" class="dr-ray"/>
            <text x="${(x(ex) - 4).toFixed(1)}" y="${(y(ey) + 14).toFixed(1)}" text-anchor="end" class="t-muted dr-s">${lab}</text>`;
    };
    const r = (p) => 3 + Math.sqrt(p.gp) * 1.5;
    const dots = [...P].sort((a, b) => r(b) - r(a)).map(p => `
        <circle cx="${x(p.sd).toFixed(1)}" cy="${y(p.mean).toFixed(1)}" r="${r(p).toFixed(1)}" fill="${pc(p.pos)}" fill-opacity="0.78" stroke="var(--bg-primary)" stroke-width="1.5" data-pos="${p.pos}"
            ${ttAttr({ occhiello: `${p.pos} · ${p.nfl} · ${nome(p.owner)}`, titolo: p.name, righe: [
                ['Average', `${f1(p.mean)} pt`], ['Week-to-week swing (σ)', `±${f1(p.sd)}`], ['Swing / average', p.cv != null ? p.cv.toFixed(2) : '—'],
                ['Games', p.gp], ['Boom weeks', p.booms], ['Under 5 pt', p.duds], ['Season', `${f0(p.total)} pt`]] })}/>`).join('');
    const good = P.filter(p => p.mean >= 12);
    const steady = [...good].sort((a, b) => a.cv - b.cv)[0];
    const wild = [...good].sort((a, b) => b.cv - a.cv)[0];
    const top = [...P].sort((a, b) => b.mean - a.mean).slice(0, 7);
    const labels = placeLabels([...top, steady, wild].filter(Boolean)
        .filter((p, i, a) => a.indexOf(p) === i).map(p => ({ x: x(p.sd), y: y(p.mean), text: surname(p.name) })), W);
    const a = steady && wild
        ? `${esc(steady.name)} was the safest bet: ${f1(steady.mean)} a week, swinging only ±${f1(steady.sd)}. ${esc(wild.name)} was the coin flip — ${f1(wild.mean)} on average, ±${f1(wild.sd)}.`
        : 'Every rostered player, by how much he scored and how much he swung.';
    return blk('Who could you count on — and who was a coin flip?', a, `
        ${posFilter(OFFENSE)}
        ${svg(W, H, `${axes({ W, H, L, R, T, B, xt, yt, x, y, xl: 'Week-to-week swing (standard deviation, pt) →', yl: 'Average points per game ↑' })}
            ${ray(0.5, 'swing = ½ of average')}${ray(1, 'swing = average')}
            <g class="dr-dots">${dots}</g>${labels}`, 'Average against weekly swing for every rostered player')}`,
        `Every QB, RB, WR and TE who spent at least three weeks on a roster and played five games. Up = more points, right = bigger swings from week to week; bubble size = games played. Below the "½ of average" ray a player rarely let you down; near the "= average" ray a zero and a 30 were equally likely. Points are the league's, counted for every game he played, rostered or not.`);
}

/** Usage vs production: opportunità contro punti, bolla = quota di snap. */
function usageBubbles(S) {
    const P = S.players.filter(p => ['RB', 'WR', 'TE'].includes(p.pos) && p.gp >= 5 && p.onRosterWeeks >= 3 && p.opp != null);
    if (P.length < 8) return '';
    const W = 780, H = 440, L = 52, R = 20, T = 18, B = 42;
    const xt = niceTicks(0, Math.max(...P.map(p => p.opp)) * 1.04, 5), yt = niceTicks(0, Math.max(...P.map(p => p.mean)) * 1.04, 5);
    const x = (v) => L + v / xt[xt.length - 1] * (W - L - R);
    const y = (v) => H - B - v / yt[yt.length - 1] * (H - T - B);
    const r = (p) => 3 + (p.snapShare ?? 0.3) * 13;
    const dots = [...P].sort((a, b) => r(b) - r(a)).map(p => `
        <circle cx="${x(p.opp).toFixed(1)}" cy="${y(p.mean).toFixed(1)}" r="${r(p).toFixed(1)}" fill="${pc(p.pos)}" fill-opacity="0.72" stroke="var(--bg-primary)" stroke-width="1.5" data-pos="${p.pos}"
            ${ttAttr({ occhiello: `${p.pos} · ${p.nfl} · ${nome(p.owner)}`, titolo: p.name, righe: [
                ['Targets + carries / game', f1(p.opp)], ['Targets', f0(p.tgt)], ['Carries', f0(p.car)],
                ['Snap share', p.snapShare != null ? `${Math.round(p.snapShare * 100)}%` : '—'],
                ['Points / game', f1(p.mean)], ['Expected from that volume', f1(p.xPts)],
                ['Difference', sg(p.overX), p.overX >= 0 ? 'good' : 'bad']] })}/>`).join('');
    const eff = [...P].sort((a, b) => b.overX - a.overX);
    const vol = [...P].sort((a, b) => b.opp - a.opp);
    const labels = placeLabels([...eff.slice(0, 3), ...eff.slice(-3), ...vol.slice(0, 3)]
        .filter((p, i, a) => a.indexOf(p) === i).map(p => ({ x: x(p.opp), y: y(p.mean), text: surname(p.name) })), W);
    const a = `${esc(eff[0].name)} did the most with his touches: ${sg(eff[0].overX)} points a game over what that volume usually gives. ${esc(eff[eff.length - 1].name)} had the role but not the points (${sg(eff[eff.length - 1].overX)}).`;
    return blk('Was it the role or the player?', a, `
        ${posFilter(['RB', 'WR', 'TE'])}
        ${svg(W, H, `${axes({ W, H, L, R, T, B, xt, yt, x, y, xl: 'Opportunities per game (targets + carries) →', yl: 'Points per game ↑' })}
            <g class="dr-dots">${dots}</g>${labels}`, 'Opportunities against points per game, bubble size is snap share')}`,
        `Volume is the most stable thing in fantasy football; what a player does with it swings more and repeats less. Right = more targets and carries, up = more points, bubble = share of his team's offensive snaps. "Expected" is the points that volume returns on average for his position this season (a straight fit on targets and carries): well above it usually means touchdowns or big plays, which tend not to last.`);
}

/** Hexbin: ogni settimana di ogni giocatore draftato, proiezione contro realtà. */
function projHexbin(S) {
    const pts = [];
    for (const p of S.D.picks) {
        if (!OFFENSE.includes(p.pos) || !(p.projPPG > 0)) continue;
        for (const l of p.log) if (l.st === 'played') pts.push({ x: p.projPPG * (S.D.bias || 1), y: l.pts });
    }
    if (pts.length < 50) return '';
    const W = 780, H = 420, L = 52, R = 20, T = 18, B = 42;
    const xt = niceTicks(0, Math.max(...pts.map(p => p.x)) * 1.03, 5), yt = niceTicks(Math.min(0, ...pts.map(p => p.y)), Math.max(...pts.map(p => p.y)) * 1.02, 6);
    const x = (v) => L + v / xt[xt.length - 1] * (W - L - R);
    const y = (v) => H - B - (v - yt[0]) / (yt[yt.length - 1] - yt[0]) * (H - T - B);
    const rad = 11, dx = rad * Math.sqrt(3), dy = rad * 1.5;
    const bins = new Map();
    for (const p of pts) {
        const px = x(p.x), py = y(p.y);
        const row = Math.round((py - T) / dy);
        const colI = Math.round((px - L - (row % 2 ? dx / 2 : 0)) / dx);
        const key = `${row},${colI}`;
        const b = bins.get(key) || { row, colI, n: 0, ys: [] };
        b.n++; b.ys.push(p.y); bins.set(key, b);
    }
    const maxN = Math.max(...[...bins.values()].map(b => b.n));
    const hex = (cx, cy) => Array.from({ length: 6 }, (_, i) => {
        const a = Math.PI / 180 * (60 * i - 30);
        return `${(cx + (rad - 0.8) * Math.cos(a)).toFixed(1)},${(cy + (rad - 0.8) * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
    const cells = [...bins.values()].map(b => {
        const cx = L + b.colI * dx + (b.row % 2 ? dx / 2 : 0), cy = T + b.row * dy;
        const t = Math.sqrt(b.n / maxN);
        return `<polygon points="${hex(cx, cy)}" fill="var(--accent-blue)" fill-opacity="${(0.12 + 0.85 * t).toFixed(2)}"
            ${ttAttr({ titolo: `${b.n} player-week${b.n > 1 ? 's' : ''}`, righe: [['Scored', `${f1(Math.min(...b.ys))}–${f1(Math.max(...b.ys))} pt`]] })}/>`;
    }).join('');
    // mediana di quello che è uscito, a fasce di proiezione
    const step = 2, med = [];
    for (let v = 0; v <= xt[xt.length - 1]; v += step) {
        const ys = pts.filter(p => p.x >= v && p.x < v + step).map(p => p.y);
        if (ys.length >= 12) med.push({ x: v + step / 2, y: median(ys) });
    }
    const medPath = med.map((m, i) => `${i ? 'L' : 'M'}${x(m.x).toFixed(1)},${y(m.y).toFixed(1)}`).join(' ');
    const xm = xt[xt.length - 1];
    const dev = median(pts.map(p => Math.abs(p.y - p.x)));
    const within = pts.filter(p => Math.abs(p.y - p.x) <= 5).length / pts.length;
    const a = `Half of all weeks landed more than ${f1(dev)} points away from the projection; only ${Math.round(within * 100)}% fell within five points of it. A projection is the middle of a very wide range.`;
    return blk('How close did a week ever get to the projection?', a, `
        ${svg(W, H, `${axes({ W, H, L, R, T, B, xt, yt, x, y, xl: 'Projected points per game (draft day, net of the season\'s drift) →', yl: 'Points actually scored that week ↑' })}
            ${cells}
            <line x1="${x(0)}" y1="${y(0)}" x2="${x(xm)}" y2="${y(xm)}" class="dr-diag"/>
            <text x="${(x(xm) - 6).toFixed(1)}" y="${(y(xm) - 6).toFixed(1)}" text-anchor="end" class="t-muted dr-s">as projected</text>
            ${medPath ? `<path d="${medPath}" class="dr-medline"/>` : ''}`, 'Density of weekly scores against draft-day projection')}
        <div class="dr-legend"><span><i class="dr-leg-hex"></i>more player-weeks = darker</span><span><i class="dr-leg-line"></i>as projected</span><span><i class="dr-leg-med"></i>what actually came out (median)</span></div>`,
        `One hexagon gathers every week, among all drafted QBs, RBs, WRs and TEs, that landed in the same spot: the draft-day projection per game on the horizontal axis, what he scored that week on the vertical. Only games actually played count. Where the solid line runs above the dashed one, projections in that range were too timid.`);
}

/** Beeswarm orizzontale: reso contro proiezione, per ruolo. */
function ratioSwarm(S) {
    const P = S.D.picks.filter(p => p.gp >= 3 && p.adjRatio > 0);
    if (P.length < 10) return '';
    const rows = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].filter(pos => P.some(p => p.pos === pos));
    const W = 780, L = 64, R = 24, T = 26, rowH = 64;
    const H = T + rows.length * rowH + 30;
    const lo = Math.log2(0.25), hi = Math.log2(3);
    const x = (v) => L + (Math.log2(Math.min(3, Math.max(0.25, v))) - lo) / (hi - lo) * (W - L - R);
    const ticks = [0.25, 0.5, 0.7, 1, 1.5, 2, 3];
    const grid = ticks.map(v => `<line x1="${x(v).toFixed(1)}" y1="${T - 6}" x2="${x(v).toFixed(1)}" y2="${H - 26}" class="${v === 1 ? 'ls-axis-l' : 'ls-grid-l'}"/>
        <text x="${x(v).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="t-muted dr-s">${v === 1 ? 'as projected' : `${Math.round(v * 100)}%`}</text>`).join('');
    const band = `<rect x="${x(0.85).toFixed(1)}" y="${T - 6}" width="${(x(1.15) - x(0.85)).toFixed(1)}" height="${H - 26 - T + 6}" class="dr-band"/>`;
    const body = rows.map((pos, ri) => {
        const cy = T + ri * rowH + rowH / 2;
        const list = P.filter(p => p.pos === pos).sort((a, b) => a.adjRatio - b.adjRatio);
        const placed = [];
        const dots = list.map(p => {
            const cx = x(p.adjRatio);
            let off = 0;
            for (let k = 0; k < 20; k++) {
                const o = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9;
                if (!placed.some(q => Math.abs(q.x - cx) < 9 && Math.abs(q.y - o) < 9)) { off = o; break; }
            }
            placed.push({ x: cx, y: off });
            return `<circle cx="${cx.toFixed(1)}" cy="${(cy + off).toFixed(1)}" r="4.5" fill="${col(p.teamKey)}" stroke="var(--bg-primary)" stroke-width="1.2"
                ${ttAttr({ occhiello: `${pos} · pick #${p.pick} · ${nome(p.teamKey)}`, titolo: p.player, righe: [
                    ['Per game, vs projection', `${Math.round(p.adjRatio * 100)}%`], ['Points per game', f1(p.ppg)], ['Games', p.gp]] })}/>`;
        }).join('');
        const md = median(list.map(p => p.adjRatio));
        return `<text x="${L - 12}" y="${cy + 4}" text-anchor="end" class="t-strong dr-v">${pos}</text>
            <line x1="${x(md).toFixed(1)}" y1="${cy - rowH / 2 + 8}" x2="${x(md).toFixed(1)}" y2="${cy + rowH / 2 - 8}" class="dr-med" ${ttAttr({ titolo: `${pos} median`, righe: [['vs projection', `${Math.round(md * 100)}%`]] })}/>
            ${dots}`;
    }).join('');
    // la risposta guarda solo l'attacco: K e DEF sono quattro scelte l'anno, e
    // una mediana di quattro vinceva quasi sempre
    const meds = rows.filter(pos => OFFENSE.includes(pos)).map(pos => ({ pos, m: median(P.filter(p => p.pos === pos).map(p => p.adjRatio)) })).sort((a, b) => b.m - a.m);
    const a = `${meds[0].pos}s gave the most for their price this year (median ${Math.round(meds[0].m * 100)}% of projection per game); ${meds[meds.length - 1].pos}s the least (${Math.round(meds[meds.length - 1].m * 100)}%).`;
    return blk('Which positions delivered what the draft paid for?', a, `
        ${teamLegend(S.keys)}
        ${svg(W, H, `${band}${grid}${body}`, 'Points per game against projection, one dot per pick, by position')}`,
        `One dot per pick, coloured by the team that made it: points per game played against the draft-day projection, after removing how far that season's projections drifted as a whole. The shaded band is "met projection" (within 15%), the tick in each row is the position's median. Injured players count only for the games they played — the Overview tab counts what injuries cost.`);
}

/** Slopegraph: ordine di scelta contro ordine di arrivo, i primi sei giri. */
function slopeTop(S) {
    const P = S.D.picks.filter(p => p.round <= 6).sort((a, b) => a.pick - b.pick);
    if (P.length < 8) return '';
    const fin = [...P].sort((a, b) => b.ptsAll - a.ptsAll);
    const finRank = new Map(fin.map((p, i) => [p, i + 1]));
    const W = 780, X0 = 240, X1 = 540, T = 40, step = 22;
    const H = T + P.length * step + 10;
    const y = (r) => T + (r - 1) * step;
    const lines = P.map((p, i) => {
        const r0 = i + 1, r1 = finRank.get(p), move = r0 - r1;
        const big = Math.abs(move) >= 6;
        return `<g class="dr-sl${big ? ' is-big' : ''}" ${ttAttr({ occhiello: `${p.pos} · ${nome(p.teamKey)}`, titolo: p.player, righe: [
            ['Taken', `#${p.pick} (${r0} of ${P.length})`], ['Finished', `${r1} of ${P.length} · ${f0(p.ptsAll)} pt`], ['Moved', move > 0 ? `up ${move}` : move < 0 ? `down ${-move}` : 'held']] })}>
            <path d="M${X0},${y(r0)} C${(X0 + X1) / 2},${y(r0)} ${(X0 + X1) / 2},${y(r1)} ${X1},${y(r1)}" stroke="${col(p.teamKey)}" class="dr-sl-l"/>
            <circle cx="${X0}" cy="${y(r0)}" r="4" fill="${col(p.teamKey)}"/><circle cx="${X1}" cy="${y(r1)}" r="4" fill="${col(p.teamKey)}"/>
            <text x="${X0 - 10}" y="${y(r0) + 4}" text-anchor="end" class="dr-v ${big ? 't-strong' : 't-muted'}">${esc(surname(p.player))} <tspan class="dr-s">#${p.pick}</tspan></text>
            <text x="${X1 + 10}" y="${y(r1) + 4}" class="dr-v ${big ? 't-strong' : 't-muted'}">${esc(surname(p.player))} <tspan class="dr-s">${f0(p.ptsAll)}</tspan></text>
        </g>`;
    }).join('');
    const moves = P.map((p, i) => ({ p, d: i + 1 - finRank.get(p) })).sort((a, b) => b.d - a.d);
    const up = moves[0], dn = moves[moves.length - 1];
    const a = `${esc(up.p.player)} climbed ${up.d} places from where he was taken; ${esc(dn.p.player)} dropped ${-dn.d}.`;
    return blk('Did the early rounds finish in the order they were taken?', a, `
        ${teamLegend(S.keys)}
        ${svg(W, H, `<text x="${X0}" y="18" text-anchor="middle" class="t-strong dr-h">Draft order</text>
            <text x="${X1}" y="18" text-anchor="middle" class="t-strong dr-h">Season finish</text>${lines}`, 'Draft order against season finish for the first six rounds')}`,
        `The first six rounds, ${P.length} picks. Left: the order they were taken. Right: the order they finished by regular-season points (on any roster, or free). Bold lines moved six places or more.`);
}

/* ── circle packing ── */

/** Impacchetta cerchi { r } attorno all'origine: ritorna { x, y } e il raggio che li contiene. */
function pack(items, gap = 1.5) {
    const out = [];
    const sorted = [...items].sort((a, b) => b.r - a.r);
    for (const it of sorted) {
        if (!out.length) { out.push({ ...it, x: 0, y: 0 }); continue; }
        let best = null;
        for (let a = 0; a < 48; a++) {
            const ang = a / 48 * Math.PI * 2;
            for (let d = 0; d < 2000; d += 1.5) {
                const cx = Math.cos(ang) * d, cy = Math.sin(ang) * d;
                if (out.every(o => Math.hypot(o.x - cx, o.y - cy) >= o.r + it.r + gap)) {
                    if (!best || d < best.d) best = { x: cx, y: cy, d };
                    break;
                }
            }
        }
        out.push({ ...it, x: best.x, y: best.y });
    }
    // ricentra sul centro del cerchio contenitore approssimato
    const minX = Math.min(...out.map(o => o.x - o.r)), maxX = Math.max(...out.map(o => o.x + o.r));
    const minY = Math.min(...out.map(o => o.y - o.r)), maxY = Math.max(...out.map(o => o.y + o.r));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    out.forEach(o => { o.x -= cx; o.y -= cy; });
    return { items: out, r: Math.max(...out.map(o => Math.hypot(o.x, o.y) + o.r)) };
}

function packLineups(S) {
    const POSL = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
    const per = S.keys.map(k => {
        const rows = S.sankey[k].filter(r => r.startedPts > 0);
        const groups = POSL.map(pos => {
            const pl = rows.filter(r => r.pos === pos).map(r => ({ ...r, r: Math.sqrt(r.startedPts) * 1.15 }));
            if (!pl.length) return null;
            const inner = pack(pl, 1.2);
            return { pos, r: inner.r + 4, inner, tot: sum(pl, q => q.startedPts) };
        }).filter(Boolean);
        const outer = pack(groups, 3);
        return { k, outer, tot: sum(rows, r => r.startedPts), own: sum(rows.filter(r => r.origin === 'draft'), r => r.startedPts) };
    });
    const maxR = Math.max(...per.map(p => p.outer.r));
    const cellW = 380, scale = (cellW / 2 - 22) / maxR;
    const W = cellW * 2, H = cellW * 2 + 30;
    const draw = per.map((t, i) => {
        const cx = (i % 2) * cellW + cellW / 2, cy = Math.floor(i / 2) * (cellW + 10) + cellW / 2 + 14;
        const groups = t.outer.items.map(g => {
            const gx = cx + g.x * scale, gy = cy + g.y * scale;
            const kids = g.inner.items.map(c => `<circle cx="${(gx + c.x * scale).toFixed(1)}" cy="${(gy + c.y * scale).toFixed(1)}" r="${Math.max(1.5, c.r * scale).toFixed(1)}"
                fill="${origCol(c.origin, t.k)}" fill-opacity="0.85" stroke="var(--bg-primary)" stroke-width="1"
                ${ttAttr({ occhiello: `${c.pos} · ${nome(t.k)} · ${ORIG_LABEL[c.origin]}`, titolo: c.name, righe: [['Starter points', f0(c.startedPts)]] })}/>
                ${c.r * scale > surname(c.name).length * 3.1 + 4 ? `<text x="${(gx + c.x * scale).toFixed(1)}" y="${(gy + c.y * scale + 3.5).toFixed(1)}" text-anchor="middle" class="dr-pk-t">${esc(surname(c.name))}</text>` : ''}`).join('');
            return `<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${(g.r * scale).toFixed(1)}" class="dr-pk-g"/>
                <text x="${gx.toFixed(1)}" y="${(gy - g.r * scale + 11).toFixed(1)}" text-anchor="middle" class="dr-pk-p">${g.pos}</text>${kids}`;
        }).join('');
        return `<text x="${cx}" y="${cy - cellW / 2 + 2}" text-anchor="middle" class="t-strong dr-h" fill="${col(t.k)}">${esc(nome(t.k))} · ${Math.round(t.own / (t.tot || 1) * 100)}% own picks</text>${groups}`;
    }).join('');
    const most = [...per].sort((a, b) => b.own / b.tot - a.own / a.tot);
    const a = `${poss(tm(most[0].k))} lineup was built on its own draft (${Math.round(most[0].own / most[0].tot * 100)}% of starter points); ${tm(most[most.length - 1].k)} leaned most on the market (${Math.round(100 - most[most.length - 1].own / most[most.length - 1].tot * 100)}% from waivers and trades).`;
    return blk('What was each lineup actually made of?', a, `
        <div class="dr-legend"><span><i style="background:var(--text-muted)"></i>own pick (team colour)</span><span><i style="background:var(--dr-waiver)"></i>waiver</span><span><i style="background:var(--accent-purple)"></i>trade</span></div>
        ${svg(W, H, draw, 'Starter points by team, position and player', 560)}`,
        `One circle per player, sized by the points he scored in that team's starting lineup, grouped by position inside each team. Colour is how he arrived: the team's own colour for its draft picks, amber for waiver pickups, purple for trades. Bench points are left out — they never counted.`);
}

/* ═════════════════════════════ MOVES ═════════════════════════════ */

export function movesTab(S) {
    return [moveTimeline(S), rosterSankey(S), draftAlluvial(S), moveNetwork(S), butterflyEffect(S), capitalWaffle(S)].filter(Boolean).join('');
}

const EV = {
    add:       { label: 'Waiver add', shape: 'circle', color: 'var(--dr-waiver)' },
    trade:     { label: 'Trade in', shape: 'diamond', color: 'var(--accent-purple)' },
    drop:      { label: 'Drop', shape: 'cross', color: 'var(--text-muted)' },
    tradeaway: { label: 'Traded away', shape: 'cross', color: 'var(--accent-purple)' },
    starter:   { label: 'Became a starter', shape: 'square', color: null },
    injury:    { label: 'Starter hurt', shape: 'plus', color: 'var(--accent-red)' },
    boom:      { label: 'Boom week, started', shape: 'tri', color: 'var(--accent-green)' },
    benchboom: { label: 'Boom week, on the bench', shape: 'trio', color: 'var(--accent-green)' },
};
function mark(type, cx, cy, k, s = 5) {
    const c = EV[type].color || col(k);
    switch (EV[type].shape) {
        case 'circle': return `<circle cx="${cx}" cy="${cy}" r="${s}" fill="${c}"/>`;
        case 'diamond': return `<path d="M${cx},${cy - s - 1}L${cx + s + 1},${cy}L${cx},${cy + s + 1}L${cx - s - 1},${cy}Z" fill="${c}"/>`;
        case 'square': return `<rect x="${cx - s}" y="${cy - s}" width="${2 * s}" height="${2 * s}" rx="1.5" fill="${c}"/>`;
        case 'cross': return `<path d="M${cx - s},${cy - s}L${cx + s},${cy + s}M${cx + s},${cy - s}L${cx - s},${cy + s}" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
        case 'plus': return `<path d="M${cx - s},${cy}H${cx + s}M${cx},${cy - s}V${cy + s}" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
        case 'tri': return `<path d="M${cx},${cy - s - 1}L${cx + s + 1},${cy + s}L${cx - s - 1},${cy + s}Z" fill="${c}"/>`;
        case 'trio': return `<path d="M${cx},${cy - s}L${cx + s},${cy + s - 1}L${cx - s},${cy + s - 1}Z" fill="none" stroke="${c}" stroke-width="1.8"/>`;
        default: return '';
    }
}
const evLegend = (types) => `<div class="dr-legend">${types.map(t => `<span><svg width="14" height="14" viewBox="0 0 14 14">${mark(t, 7, 7, null, 4.5).replace('fill="#888"', 'fill="var(--text-primary)"')}</svg>${EV[t].label}</span>`).join('')}</div>`;
const evLine = (e) => {
    switch (e.type) {
        case 'add': return `Added ${e.name} (${e.pos}) — ${f0(e.pts)} starter pts with the team`;
        case 'trade': return `Traded for ${e.name} (${e.pos}) from ${nome(e.from)} — ${f0(e.pts)} starter pts`;
        case 'drop': return `Dropped ${e.name} (${e.pos})`;
        case 'tradeaway': return `Traded ${e.name} (${e.pos}) to ${nome(e.to)}`;
        case 'starter': return `${e.name} (${e.pos}) into the lineup${e.origin !== 'draft' ? ` · ${ORIG_LABEL[e.origin].toLowerCase()}` : ''}: ${f1(e.pts)} pt`;
        case 'injury': return `${e.name} (${e.pos}) out${e.games > 1 ? ` for ${e.games} games` : ''}`;
        case 'boom': return `${e.name} (${e.pos}) ${f1(e.pts)} pt in the lineup`;
        case 'benchboom': return `${e.name} (${e.pos}) ${f1(e.pts)} pt — on the bench`;
        default: return e.name;
    }
};

/** Swimlane: una corsia per squadra, gli eventi della stagione settimana per settimana. */
function moveTimeline(S) {
    const W = 780, L = 130, R = 16, T = 26;
    const wks = S.weeks, dxW = (W - L - R) / wks.length;
    const x = (w) => L + (wks.indexOf(w) + 0.5) * dxW;
    const ORDER = ['add', 'trade', 'drop', 'tradeaway', 'starter', 'injury', 'boom', 'benchboom'];
    let yCur = T;
    const lanes = S.keys.map(k => {
        // gli eventi dello stesso tipo nella stessa settimana diventano UN segno
        // col numero accanto: dieci croci in colonna non dicono più di "×10"
        const byW = {};
        for (const e of S.events[k]) {
            const l = (byW[e.w] ||= []);
            const same = l.find(g => g.type === e.type);
            if (same) same.list.push(e); else l.push({ type: e.type, list: [e] });
        }
        Object.values(byW).forEach(l => l.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type)));
        const depth = Math.max(2, ...Object.values(byW).map(l => l.length));
        const h = depth * 14 + 16;
        const y0 = yCur; yCur += h;
        const marks = Object.entries(byW).map(([w, l]) => l.map((g, i) => {
            const cx = x(+w), cy = y0 + 12 + i * 14;
            const n = g.list.length;
            return `<g ${ttAttr({ occhiello: `${nome(k)} · week ${w}`, titolo: n > 1 ? `${EV[g.type].label} ×${n}` : EV[g.type].label, linee: g.list.map(evLine), colore: col(k) })}>
                <rect x="${(cx - 9).toFixed(1)}" y="${cy - 7}" width="${n > 1 ? 30 : 18}" height="14" fill="transparent"/>${mark(g.type, +(n > 1 ? cx - 5 : cx).toFixed(1), cy, k, 4.2)}
                ${n > 1 ? `<text x="${(cx + 1).toFixed(1)}" y="${cy + 3.5}" class="dr-s2 t-muted">${n}</text>` : ''}</g>`;
        }).join('')).join('');
        return `<rect x="${L}" y="${y0 + 2}" width="${W - L - R}" height="${h - 6}" rx="6" class="dr-lane"/>
            <image href="${logo(k)}" x="6" y="${y0 + h / 2 - 12}" width="22" height="22"/>
            <text x="34" y="${y0 + h / 2 + 4}" class="t-strong dr-v" fill="${col(k)}">${esc(nome(k))}</text>${marks}`;
    }).join('');
    const H = yCur + 26;
    const xt = wks.map(w => `<text x="${x(w).toFixed(1)}" y="${T - 10}" text-anchor="middle" class="t-muted dr-s">W${w}</text>`).join('');
    const adds = S.keys.map(k => ({ k, n: S.events[k].filter(e => e.type === 'add' || e.type === 'trade').length }))
        .sort((a, b) => b.n - a.n);
    const bestAdd = S.keys.flatMap(k => S.events[k].filter(e => e.type === 'add' || e.type === 'trade').map(e => ({ ...e, k })))
        .sort((a, b) => b.pts - a.pts)[0];
    const benchBooms = S.keys.map(k => ({ k, n: S.events[k].filter(e => e.type === 'benchboom').length })).sort((a, b) => b.n - a.n);
    let a = `${tm(adds[0].k)} worked the market hardest (${adds[0].n} pickups${adds[adds.length - 1].n < adds[0].n ? `, against ${adds[adds.length - 1].n} for ${tm(adds[adds.length - 1].k)}` : ''}).`;
    if (bestAdd) a += ` The move that paid most: ${esc(bestAdd.name)} to ${tm(bestAdd.k)}, ${f0(bestAdd.pts)} points in the lineup.`;
    if (benchBooms[0].n >= 2) a += ` ${tm(benchBooms[0].k)} left ${benchBooms[0].n} boom weeks on the bench.`;
    return blk('What happened to each roster, week by week?', a, `
        ${evLegend(ORDER)}
        ${svg(W, H, `${xt}${lanes}`, 'Timeline of roster moves, injuries and big weeks for every team')}`,
        `Every roster move rebuilt from the weekly rosters (the week it showed up, not the day), every week a starter went missing (no box score, not a bye), the first week each pickup — or a late-blooming draft pick — went into the lineup, and every boom week (${'QB 28+, RB/WR 25+, TE 20+, K 16+, DEF 18+'} points). Hover a mark for the details.`);
}

/** Sankey: da dove arrivano i giocatori e dove finiscono. */
function rosterSankey(S) {
    const SRC = ['draft', 'waiver', 'trade'], DST = ['kept', 'cut', 'traded'];
    const SRC_L = { draft: 'Drafted', waiver: 'Waiver pickups', trade: 'Trades in' };
    const DST_L = { kept: 'Kept for the playoffs', cut: 'Cut', traded: 'Traded away' };
    const DST_C = { kept: 'var(--accent-green)', cut: 'var(--text-muted)', traded: 'var(--accent-purple)' };
    const variant = (rows, k) => {
        const W = 780, H = 340, X0 = 160, X1 = 570, NW = 14, T = 14, gap = 14;
        const n = rows.length || 1;
        const scale = (H - 2 * T - gap * 2) / n;
        const sCount = Object.fromEntries(SRC.map(s => [s, rows.filter(r => r.origin === s).length]));
        const dCount = Object.fromEntries(DST.map(d => [d, rows.filter(r => r.end === d).length]));
        let y = T; const sY = {}, dY = {};
        for (const s of SRC) { sY[s] = y; y += sCount[s] * scale + (sCount[s] ? gap : 0); }
        y = T; for (const d of DST) { dY[d] = y; y += dCount[d] * scale + (dCount[d] ? gap : 0); }
        const sOff = { ...sY }, dOff = { ...dY };
        const links = [];
        for (const s of SRC) for (const d of DST) {
            const L = rows.filter(r => r.origin === s && r.end === d);
            if (!L.length) continue;
            const h = L.length * scale;
            const y0 = sOff[s], y1 = dOff[d];
            sOff[s] += h; dOff[d] += h;
            const c = k ? origCol(s, k) : (ORIG[s] || 'var(--text-secondary)');
            const mx = (X0 + NW + X1) / 2;
            links.push(`<path d="M${X0 + NW},${y0}C${mx},${y0} ${mx},${y1} ${X1},${y1}L${X1},${y1 + h}C${mx},${y1 + h} ${mx},${y0 + h} ${X0 + NW},${y0 + h}Z"
                fill="${c}" class="dr-sk-l" ${ttAttr({ titolo: `${SRC_L[s]} → ${DST_L[d]}`, righe: [['Players', L.length], ['Starter points', f0(sum(L, r => r.startedPts))]],
                    linee: [L.sort((a, b) => b.startedPts - a.startedPts).slice(0, 8).map(r => r.name).join(', ') + (L.length > 8 ? '…' : '')] })}/>`);
        }
        const nodes = SRC.filter(s => sCount[s]).map(s => `<rect x="${X0}" y="${sY[s]}" width="${NW}" height="${(sCount[s] * scale).toFixed(1)}" rx="3" fill="${k ? origCol(s, k) : (ORIG[s] || 'var(--text-secondary)')}"/>
                <text x="${X0 - 10}" y="${sY[s] + sCount[s] * scale / 2 + 4}" text-anchor="end" class="t-strong dr-v">${SRC_L[s]} <tspan class="t-muted">${sCount[s]}</tspan></text>`).join('')
            + DST.filter(d => dCount[d]).map(d => `<rect x="${X1}" y="${dY[d]}" width="${NW}" height="${(dCount[d] * scale).toFixed(1)}" rx="3" fill="${DST_C[d]}"/>
                <text x="${X1 + NW + 10}" y="${dY[d] + dCount[d] * scale / 2 + 4}" class="t-strong dr-v">${DST_L[d]} <tspan class="t-muted">${dCount[d]}</tspan></text>`).join('');
        return svg(W, H, `${links.join('')}${nodes}`, 'Where players came from and where they ended up', 600);
    };
    const all = S.keys.flatMap(k => S.sankey[k].map(r => ({ ...r, k })));
    const drafted = all.filter(r => r.origin === 'draft');
    const keptD = drafted.filter(r => r.end === 'kept').length;
    const perTeam = S.keys.map(k => {
        const d = S.sankey[k].filter(r => r.origin === 'draft');
        return { k, share: d.filter(r => r.end === 'kept').length / (d.length || 1), adds: S.sankey[k].filter(r => r.origin !== 'draft').length };
    }).sort((a, b) => b.share - a.share);
    const a = `Only ${keptD} of ${drafted.length} drafted players were still on the roster that picked them at the end of the regular season. ${tm(perTeam[0].k)} kept the most of its draft (${Math.round(perTeam[0].share * 100)}%), ${tm(perTeam[perTeam.length - 1].k)} the least (${Math.round(perTeam[perTeam.length - 1].share * 100)}%).`;
    const tabs = [['all', 'League'], ...S.keys.map(k => [k, nome(k)])];
    return blk('How much of the draft survived to the playoffs?', a, `
        <div class="dr-pills" data-dr-group="sk">${tabs.map(([v, l], i) => `<button type="button" data-dr-show="${v}"${i ? '' : ' aria-pressed="true"'}>${esc(l)}</button>`).join('')}</div>
        ${tabs.map(([v], i) => `<div class="dr-variant" data-dr-group="sk" data-dr-v="${v}"${i ? ' hidden' : ''}>${variant(v === 'all' ? all : S.sankey[v], v === 'all' ? null : v)}</div>`).join('')}`,
        `Every player who spent at least one regular-season week on a roster, counted once per team. Left: how he arrived. Right: where he was after the last regular-season week — still on the roster for the playoffs, cut to the waiver wire, or traded. Band thickness = number of players; hover a band for the names and their starter points.`);
}

/** Alluvial: i giocatori draftati, a quattro tappe della stagione. */
function draftAlluvial(S) {
    const ST = ['starter', 'bench', 'other', 'free'];
    const ST_L = { starter: 'Starting', bench: 'Bench', other: 'On another roster', free: 'Waiver wire' };
    const A = S.alluvial;
    const W = 780, H = 380, L = 40, R = 150, T = 30, NW = 12, gap = 12;
    const cols = S.cps.length;
    const xs = S.cps.map((_, i) => L + i * (W - L - R) / (cols - 1));
    const scale = (H - T - 20 - gap * 3) / A.length;
    const nodeY = S.cps.map((_, i) => {
        let y = T; const o = {};
        for (const s of ST) { o[s] = y; y += A.filter(p => p.states[i] === s).length * scale + gap; }
        return o;
    });
    const out = [];
    for (let i = 0; i < cols - 1; i++) {
        const offA = { ...nodeY[i] }, offB = { ...nodeY[i + 1] };
        // l'ordine dentro un nodo segue lo stato di arrivo e poi la squadra, così i fili non si incrociano a caso
        for (const s of ST) for (const s2 of ST) for (const k of S.keys) {
            const grp = A.filter(p => p.states[i] === s && p.states[i + 1] === s2 && p.team === k);
            if (!grp.length) continue;
            const h = grp.length * scale;
            const y0 = offA[s], y1 = offB[s2]; offA[s] += h; offB[s2] += h;
            const x0 = xs[i] + NW, x1 = xs[i + 1], mx = (x0 + x1) / 2;
            out.push(`<path d="M${x0},${y0}C${mx},${y0} ${mx},${y1} ${x1},${y1}L${x1},${y1 + h}C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h}Z" fill="${col(k)}" class="dr-al-l"
                ${ttAttr({ occhiello: `${nome(k)} · W${S.cps[i]} → W${S.cps[i + 1]}`, titolo: `${ST_L[s]} → ${ST_L[s2]}`, linee: [grp.map(p => p.name).join(', ')] })}/>`);
        }
    }
    const nodes = S.cps.map((w, i) => ST.map(s => {
        const n = A.filter(p => p.states[i] === s).length;
        if (!n) return '';
        return `<rect x="${xs[i]}" y="${nodeY[i][s].toFixed(1)}" width="${NW}" height="${(n * scale).toFixed(1)}" rx="2" class="dr-al-n dr-al-${s}"/>
            ${i === cols - 1 ? `<text x="${xs[i] + NW + 8}" y="${(nodeY[i][s] + n * scale / 2 + 4).toFixed(1)}" class="t-strong dr-v">${ST_L[s]} <tspan class="t-muted">${n}</tspan></text>` : ''}`;
    }).join('') + `<text x="${xs[i] + NW / 2}" y="${T - 12}" text-anchor="middle" class="t-strong dr-h">Week ${w}</text>`).join('');
    const startEnd = A.filter(p => p.states[cols - 1] === 'starter').length;
    const start0 = A.filter(p => p.states[0] === 'starter').length;
    const gone = A.filter(p => p.states[cols - 1] === 'free' || p.states[cols - 1] === 'other').length;
    const a = `${start0} drafted players started in week ${S.cps[0]}; by week ${S.cps[cols - 1]} only ${startEnd} were still starting for the team that drafted them, and ${gone} had left the roster altogether.`;
    return blk('Where did the drafted players end up?', a, `
        ${teamLegend(S.keys)}
        ${svg(W, H, `${out.join('')}${nodes}`, 'Status of every drafted player at four points of the season', 620)}`,
        `Every pick of the draft, followed at four checkpoints: in the starting lineup of the team that drafted him, on its bench, on another team's roster, or on the waiver wire (cut, or never claimed again). Threads are coloured by the drafting team. Hover a thread for the names.`);
}

/** Rete: le quattro squadre e il waiver wire, gli spostamenti come archi. */
function moveNetwork(S) {
    const W = 780, H = 460, cx = W / 2, cy = H / 2 + 6, Rr = 170;
    const pos = { wire: { x: cx, y: cy } };
    S.keys.forEach((k, i) => {
        const a = -Math.PI / 2 + Math.PI / 4 + i * Math.PI / 2;
        pos[k] = { x: cx + Math.cos(a) * Rr * 1.45, y: cy + Math.sin(a) * Rr };
    });
    const groups = new Map();
    for (const f of S.flows) {
        const key = `${f.from}>${f.to}`;
        const g = groups.get(key) || { from: f.from, to: f.to, list: [] };
        g.list.push(f); groups.set(key, g);
    }
    const maxN = Math.max(1, ...[...groups.values()].map(g => g.list.length));
    const edges = [...groups.values()].map(g => {
        const a = pos[g.from], b = pos[g.to];
        if (!a || !b) return '';
        // archi curvi: andata e ritorno non si sovrappongono
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const bend = 34;
        const qx = mx - dy / len * bend, qy = my + dx / len * bend;
        const w = 1.5 + 9 * g.list.length / maxN;
        const c = g.from === 'wire' ? 'var(--dr-waiver)' : g.to === 'wire' ? 'var(--text-muted)' : 'var(--accent-purple)';
        const lab = { x: 0.25 * a.x + 0.5 * qx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * qy + 0.25 * b.y };
        const titolo = g.from === 'wire' ? `${nome(g.to)} picked up ${g.list.length}` : g.to === 'wire' ? `${nome(g.from)} dropped ${g.list.length}` : `${nome(g.from)} → ${nome(g.to)}: ${g.list.length} by trade`;
        return `<g ${ttAttr({ titolo, linee: [g.list.sort((p, q) => p.w - q.w).map(f => `W${f.w} ${f.name}`).join(' · ')] })}>
            <path d="M${a.x},${a.y}Q${qx.toFixed(1)},${qy.toFixed(1)} ${b.x},${b.y}" stroke="${c}" stroke-width="${w.toFixed(1)}" class="dr-net-e" marker-end="url(#dr-arrow)"/>
            <path d="M${a.x},${a.y}Q${qx.toFixed(1)},${qy.toFixed(1)} ${b.x},${b.y}" stroke="transparent" stroke-width="16" fill="none"/>
            <circle cx="${lab.x.toFixed(1)}" cy="${lab.y.toFixed(1)}" r="10" class="dr-net-b"/><text x="${lab.x.toFixed(1)}" y="${(lab.y + 4).toFixed(1)}" text-anchor="middle" class="t-strong dr-s">${g.list.length}</text></g>`;
    }).join('');
    const nodes = S.keys.map(k => {
        const p = pos[k];
        const inN = S.flows.filter(f => f.to === k).length, outN = S.flows.filter(f => f.from === k).length;
        return `<g ${ttAttr({ titolo: nome(k), righe: [['Came in', inN], ['Went out', outN]], colore: col(k) })}>
            <circle cx="${p.x}" cy="${p.y}" r="38" fill="var(--bg-primary)" stroke="${col(k)}" stroke-width="3"/>
            <image href="${logo(k)}" x="${p.x - 22}" y="${p.y - 26}" width="44" height="44"/>
            <text x="${p.x}" y="${p.y + 56}" text-anchor="middle" class="t-strong dr-v" fill="${col(k)}">${esc(nome(k))}</text></g>`;
    }).join('');
    const wireN = S.flows.filter(f => f.to === 'wire' || f.from === 'wire').length;
    const wire = `<circle cx="${cx}" cy="${cy}" r="44" class="dr-net-wire"/><text x="${cx}" y="${cy - 2}" text-anchor="middle" class="t-strong dr-v">Waiver</text><text x="${cx}" y="${cy + 13}" text-anchor="middle" class="t-muted dr-s">${wireN} moves</text>`;
    const act = S.keys.map(k => ({ k, n: S.flows.filter(f => f.to === k || f.from === k).length })).sort((a, b) => b.n - a.n);
    const trades = S.flows.filter(f => f.kind === 'trade').length;
    const a = `${S.flows.length} players changed hands. ${tm(act[0].k)} was at the centre of it with ${act[0].n} moves; ${tm(act[act.length - 1].k)} made ${act[act.length - 1].n}.${trades ? ` ${trades} came by trade.` : ' Not a single trade.'}`;
    return blk('Who traded with whom — and with the waiver wire?', a, `
        <div class="dr-legend"><span><i style="background:var(--dr-waiver)"></i>picked up from the wire</span><span><i style="background:var(--text-muted)"></i>dropped to the wire</span><span><i style="background:var(--accent-purple)"></i>trade</span></div>
        ${svg(W, H, `<defs><marker id="dr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="context-stroke"/></marker></defs>
            ${edges}${wire}${nodes}`, 'Network of player movements between teams and the waiver wire', 600)}`,
        `The four teams around the waiver wire. An arrow is a group of moves in one direction, as thick as the number of players; the badge is the count. A player dropped by one team and claimed by another passes through the wire. Hover an arrow for the names and weeks.`);
}

/** Butterfly effect: tagliato da uno, preso da un altro, e le partite che ha girato. */
function butterflyEffect(S) {
    const B = S.butterflies.filter(b => b.startedPts >= 20).slice(0, 4);
    if (!B.length) return '';
    const wks = S.weeks;
    const chain = (b) => {
        const p = S.players.find(q => q.name === b.name);
        const strip = wks.map(w => {
            const l = p?.log.find(x => x.w === w);
            const who = l?.team;
            const sw = b.swing.find(s => s.w === w);
            const bg = who ? col(who) : 'transparent';
            return `<span class="dr-bf-c${who ? '' : ' is-free'}${l?.started && who === b.to ? ' is-st' : ''}" style="--c:${bg}"
                ${ttAttr({ titolo: `Week ${w}`, linee: [who ? `${nome(who)}${l.started ? ' · started' : ' · bench'}` : 'On the waiver wire', l?.played ? `${f1(l.pts)} pt` : 'did not play', ...(sw ? [`Swung the game vs ${nome(sw.opp)}: won by ${f1(sw.margin)}, he beat the best bench option by ${f1(sw.delta)}`] : [])] })}>${sw ? '★' : ''}</span>`;
        }).join('');
        const steps = [
            b.drafted ? `<span>Drafted by ${tm(b.drafted)}</span>` : `<span>Undrafted</span>`,
            b.dropBy ? `<span>Dropped by ${tm(b.dropBy)} <small>W${b.dropW}</small></span>` : '',
            b.freeWeeks ? `<span>On the wire ${b.freeWeeks} wk${b.freeWeeks > 1 ? 's' : ''}<small>${f0(b.freePts)} pt nobody used</small></span>` : '',
            `<span>Claimed by ${tm(b.to)} <small>W${b.addW}</small></span>`,
            `<span>${f0(b.startedPts)} starter pt</span>`,
            b.swing.length ? `<span class="is-swing">${b.swing.length} win${b.swing.length > 1 ? 's' : ''} swung<small>${b.swing.map(s => `W${s.w} vs ${esc(nome(s.opp))} by ${f1(s.margin)}`).join(' · ')}</small></span>` : '',
        ].filter(Boolean);
        return `<div class="dr-bf">
            <h3>${esc(b.name)} <small>${b.pos}</small></h3>
            <div class="dr-bf-steps">${steps.join('<i aria-hidden="true">→</i>')}</div>
            <div class="dr-bf-strip" aria-label="Who had him each week">${strip}</div>
        </div>`;
    };
    const top = B[0];
    const champ = S.D.keys.find(k => S.D.teams[k].champion);
    let a = top.dropBy
        ? `${esc(top.name)}: dropped by ${tm(top.dropBy)} in week ${top.dropW}, claimed by ${tm(top.to)}, ${f0(top.startedPts)} points in its lineup${top.swing.length ? ` and ${top.swing.length} win${top.swing.length > 1 ? 's' : ''} that would have been losses without him` : ''}.`
        : `${esc(top.name)} went undrafted, and ${tm(top.to)} turned him into ${f0(top.startedPts)} starter points${top.swing.length ? ` and ${top.swing.length} swung win${top.swing.length > 1 ? 's' : ''}` : ''}.`;
    if (champ && top.to === champ) a += ` ${tm(champ)} went on to win the Super Bowl.`;
    return blk('Which small move changed the season?', a, `
        <div class="dr-bfs">${B.map(chain).join('')}</div>
        ${teamLegend(S.keys)}`,
        `The waiver pickups who mattered most, followed from the team that let them go to the team that used them. The strip below each name is the regular season, one cell per week, in the colour of whoever had him (empty = nobody), outlined when he started; ★ marks a win he swung — the team won by less than what he scored over the best bench player at his position that week, so without him it would have been a loss.`);
}

/** Waffle: capitale speso al draft per ruolo contro punti titolari avuti per ruolo. */
function capitalWaffle(S) {
    const POSL = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
    const waffle = (shares, label) => {
        // cento quadrati: si arrotonda col metodo del resto più grande, così fanno sempre 100
        const raw = POSL.map(p => ({ p, v: (shares[p] || 0) * 100 }));
        const base = raw.map(r => ({ ...r, n: Math.floor(r.v), rem: r.v - Math.floor(r.v) }));
        let left = 100 - sum(base, r => r.n);
        [...base].sort((a, b) => b.rem - a.rem).forEach(r => { if (left > 0) { r.n++; left--; } });
        const cells = base.flatMap(r => Array(r.n).fill(r.p));
        return `<div class="dr-waf-w"><small>${label}</small><div class="dr-waf">${cells.map((p) => `<i style="background:${pc(p)}"
            ${ttAttr({ titolo: `${p} · ${label.toLowerCase()}`, righe: [['Share', `${Math.round((shares[p] || 0) * 100)}%`]] })}></i>`).join('')}</div></div>`;
    };
    let best = null;
    const rows = S.keys.map(k => {
        const cap = S.capital[k] || {};
        const capTot = sum(Object.values(cap)) || 1;
        const capS = Object.fromEntries(POSL.map(p => [p, (cap[p] || 0) / capTot]));
        const got = S.D.teams[k].byPos;
        const gotTot = sum(POSL, p => sum(['draft', 'waiver', 'trade'], o => got[p]?.[o] || 0)) || 1;
        const gotS = Object.fromEntries(POSL.map(p => [p, sum(['draft', 'waiver', 'trade'], o => got[p]?.[o] || 0) / gotTot]));
        for (const p of OFFENSE) {
            const d = gotS[p] - capS[p];
            if (!best || Math.abs(d) > Math.abs(best.d)) best = { k, p, d, spent: capS[p], got: gotS[p] };
        }
        return `<div class="dr-waf-t" style="--tm:${col(k)}"><h3><img src="${logo(k)}" alt="">${esc(nome(k))}</h3>${waffle(capS, 'Draft capital spent')}${waffle(gotS, 'Starter points received')}</div>`;
    }).join('');
    const a = best
        ? `The biggest mismatch: ${tm(best.k)} spent ${Math.round(best.spent * 100)}% of its draft capital on ${best.p}s and got ${Math.round(best.got * 100)}% of its starter points from them.`
        : 'Draft capital against points, position by position.';
    return blk('Where the draft spent, where the points came from', a, `
        <div class="dr-legend">${POSL.map(p => `<span><i style="background:${pc(p)}"></i>${p}</span>`).join('')}</div>
        <div class="dr-wafs">${rows}</div>`,
        `Each grid is 100 squares. On the left, the draft capital a team spent by position — each pick weighted by what that slot is usually worth (the median projection of the picks around it), not by the player, so an early pick costs more however it turned out. On the right, where the team's starter points came from by position, from its draft, waivers and trades together. A position that fills more squares on the right than on the left gave back more than it cost.`);
}

/* ═════════════════════════════ TEAMS ═════════════════════════════ */

export function teamsTab(S) {
    const pills = `<div class="dr-pills dr-pills--team" data-dr-group="tm">${S.keys.map((k, i) =>
        `<button type="button" data-dr-show="${k}" style="--tm:${col(k)}"${i ? '' : ' aria-pressed="true"'}><img src="${logo(k)}" alt="">${esc(nome(k))}</button>`).join('')}</div>`;
    const per = S.keys.map((k, i) => `<div class="dr-variant" data-dr-group="tm" data-dr-v="${k}"${i ? ' hidden' : ''}>${teamStream(S, k)}${teamCalendar(S, k)}</div>`).join('');
    return `${circleTimelines(S)}<div class="dr-teamsel">${pills}${per}</div>`;
}

/** Streamgraph: i punti titolari della squadra, giocatore per giocatore. */
function teamStream(S, k) {
    const wks = S.weeks;
    const rows = S.players.map(p => ({
        p, by: wks.map(w => { const l = p.log.find(x => x.w === w); return l?.team === k && l.started ? Math.max(0, l.pts || 0) : 0; }),
    })).filter(r => sum(r.by) > 0);
    rows.forEach(r => { r.tot = sum(r.by); });
    rows.sort((a, b) => b.tot - a.tot);
    const TOP = 9;
    const main = rows.slice(0, TOP), rest = rows.slice(TOP);
    const series = main.map(r => {
        const st = S.sankey[k].find(x => x.name === r.p.name);
        return { name: r.p.name, pos: r.p.pos, origin: st?.origin || 'draft', by: r.by, tot: r.tot };
    });
    if (rest.length) series.push({ name: `${rest.length} others`, pos: '', origin: 'other', by: wks.map((_, i) => sum(rest, r => r.by[i])), tot: sum(rest, r => r.tot) });
    // la squadra in ordine di arrivo: i draftati sotto, il mercato sopra
    const ordO = { draft: 0, trade: 1, waiver: 2, other: 3 };
    series.sort((a, b) => ordO[a.origin] - ordO[b.origin] || b.tot - a.tot);
    const W = 780, H = 320, L = 18, R = 18, T = 16, B = 30;
    const totals = wks.map((_, i) => sum(series, s => s.by[i]));
    const maxT = Math.max(...totals, 1);
    const x = (i) => L + i / (wks.length - 1) * (W - L - R);
    const sc = (H - T - B) / maxT;
    const mid = T + (H - T - B) / 2;
    // silhouette: ogni settimana centrata sul suo totale
    let base = wks.map((_, i) => mid - totals[i] * sc / 2);
    const smooth = (pts) => pts.map((p, i) => {
        if (!i) return `M${p[0].toFixed(1)},${p[1].toFixed(1)}`;
        const q = pts[i - 1], mx = (q[0] + p[0]) / 2;
        return `C${mx.toFixed(1)},${q[1].toFixed(1)} ${mx.toFixed(1)},${p[1].toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    }).join('');
    const shades = { draft: 0, trade: 0, waiver: 0 };
    const layers = series.map(s => {
        const top = wks.map((_, i) => [x(i), base[i]]);
        const bot = wks.map((_, i) => [x(i), base[i] + s.by[i] * sc]);
        base = bot.map(p => p[1]);
        const n = s.origin === 'other' ? 0 : shades[s.origin]++;
        const fill = s.origin === 'other' ? 'var(--text-muted)' : origCol(s.origin, k);
        const op = s.origin === 'other' ? 0.35 : Math.max(0.35, 0.95 - n * 0.12);
        const d = `${smooth(top)}L${bot[bot.length - 1][0].toFixed(1)},${bot[bot.length - 1][1].toFixed(1)}${smooth([...bot].reverse()).replace(/^M/, 'L')}Z`;
        // etichetta dove lo strato è più spesso
        const iMax = s.by.indexOf(Math.max(...s.by));
        const th = s.by[iMax] * sc;
        const lab = th >= 15 && iMax > 0 && iMax < wks.length - 1
            ? `<text x="${x(iMax).toFixed(1)}" y="${((top[iMax][1] + bot[iMax][1]) / 2 + 4).toFixed(1)}" text-anchor="middle" class="dr-st-t">${esc(s.origin === 'other' ? s.name : surname(s.name))}</text>` : '';
        return `<path d="${d}" fill="${fill}" fill-opacity="${op.toFixed(2)}" stroke="var(--bg-primary)" stroke-width="0.8"
            ${ttAttr({ occhiello: `${nome(k)} · ${s.origin === 'other' ? 'the rest' : `${s.pos} · ${ORIG_LABEL[s.origin]}`}`, titolo: s.name, righe: [['Starter points', f0(s.tot)], ['Weeks in the lineup', s.by.filter(v => v > 0).length]] })}/>${lab}`;
    }).join('');
    const xt = wks.map((w, i) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="t-muted dr-s">W${w}</text>`).join('');
    // su TUTTI i giocatori, non solo sui nove con lo strato loro: il gruppo
    // "others" è fatto soprattutto di pickup, e contarlo neutro azzerava il mercato
    const originOf = (r) => S.sankey[k].find(x => x.name === r.p.name)?.origin || 'draft';
    const mkt = (from, to) => sum(rows.filter(r => originOf(r) !== 'draft'), r => sum(r.by.slice(from, to)))
        / (sum(totals.slice(from, to)) || 1);
    const own = sum(rows.filter(r => originOf(r) === 'draft'), r => r.tot), all = sum(rows, r => r.tot) || 1;
    const lead = series.filter(s => s.origin !== 'other').sort((a, b) => b.tot - a.tot)[0];
    const half = Math.floor(wks.length / 2);
    const a = `${esc(lead.name)} carried the most (${f0(lead.tot)} points). Pickups and trades went from ${Math.round(mkt(0, half) * 100)}% of the lineup in the first half to ${Math.round(mkt(half, wks.length) * 100)}% in the second; ${Math.round(own / all * 100)}% of the season came from ${poss(nome(k))} own picks.`;
    return blk(`How did ${esc(poss(nome(k)))} lineup ebb and flow?`, a, `
        <div class="dr-legend"><span><i style="background:${col(k)}"></i>own picks</span><span><i style="background:var(--dr-waiver)"></i>waiver</span><span><i style="background:var(--accent-purple)"></i>trades</span><span><i style="background:var(--text-muted)"></i>everyone else</span></div>
        ${svg(W, H, `${layers}${xt}`, `Starter points by player, week by week, for ${nome(k)}`)}`,
        `Each stream is a player and its thickness the points he scored in the starting lineup that week; the whole shape is the team's weekly total, centred so that each player's share is easy to follow. The nine biggest contributors have their own stream, the rest are grouped. Own picks sit at the bottom in the team's colour, the market on top.`);
}

/** Calendario: ogni giocatore passato dalla rosa, settimana per settimana. */
function teamCalendar(S, k) {
    const wks = S.weeks;
    const rows = S.players.filter(p => p.log.some(l => l.team === k)).map(p => {
        const st = S.sankey[k].find(x => x.name === p.name);
        const first = p.log.find(l => l.team === k).w;
        return { p, origin: st?.origin || 'draft', first, started: sum(p.log.filter(l => l.team === k && l.started), l => l.pts || 0) };
    }).sort((a, b) => (a.origin === 'draft' ? 0 : 1) - (b.origin === 'draft' ? 0 : 1) || a.first - b.first || b.started - a.started);
    const W = 780, L = 150, R = 10, T = 22, rowH = 19;
    const H = T + rows.length * rowH + 8;
    const cw = (W - L - R) / wks.length;
    const head = wks.map((w, i) => `<text x="${L + (i + 0.5) * cw}" y="${T - 8}" text-anchor="middle" class="t-muted dr-s">W${w}</text>`).join('');
    const body = rows.map((r, ri) => {
        const y = T + ri * rowH;
        const cells = r.p.log.map((l, i) => {
            if (l.team !== k) return '';
            const cx = L + i * cw;
            let cls, txt = '', fillOp = 0;
            if (!l.played && l.bye) { cls = 'is-bye'; txt = 'bye'; }
            else if (!l.played) { cls = 'is-out'; txt = '×'; }
            else if (l.started) { cls = 'is-st'; txt = f0(l.pts); fillOp = Math.min(1, 0.18 + (l.pts || 0) / 30); }
            else { cls = 'is-bn'; txt = f0(l.pts); }
            return `<g class="dr-cal-c ${cls}" ${ttAttr({ occhiello: `${nome(k)} · week ${l.w}`, titolo: r.p.name, linee: [l.started ? 'Started' : l.played ? 'Bench' : l.bye ? 'Bye week' : 'Did not play', l.played ? `${f1(l.pts)} pt` : ''] })}>
                <rect x="${(cx + 1).toFixed(1)}" y="${y + 1}" width="${(cw - 2).toFixed(1)}" height="${rowH - 2}" rx="3"${l.started ? ` style="fill:${col(k)};fill-opacity:${fillOp.toFixed(2)}"` : ''}/>
                <text x="${(cx + cw / 2).toFixed(1)}" y="${y + rowH / 2 + 4}" text-anchor="middle">${txt}</text></g>`;
        }).join('');
        return `<text x="${L - 8}" y="${y + rowH / 2 + 4}" text-anchor="end" class="dr-v ${r.started ? 't-strong' : 't-muted'}">${esc(surname(r.p.name))} <tspan class="dr-s" fill="${pc(r.p.pos)}">${r.p.pos}</tspan></text>
            ${r.origin !== 'draft' ? `<circle cx="8" cy="${y + rowH / 2}" r="3.5" fill="${origCol(r.origin, k)}"/>` : ''}${cells}`;
    }).join('');
    const used = rows.length, starters = rows.filter(r => r.started > 0).length;
    const wasted = sum(rows, r => sum(r.p.log.filter(l => l.team === k && l.played && !l.started && (l.pts || 0) >= 15), () => 1));
    const a = `${used} players passed through ${poss(tm(k))} roster and ${starters} of them started at least once.${wasted ? ` ${wasted} times a bench player scored 15 or more.` : ''}`;
    return blk(`Who held a roster spot, and when?`, a, `
        <div class="dr-legend"><span><i style="background:${col(k)}"></i>started (darker = more points)</span><span><i class="dr-leg-bn"></i>bench</span><span><i class="dr-leg-out"></i>× did not play</span><span><i style="background:var(--dr-waiver)"></i>dot = waiver pickup</span><span><i style="background:var(--accent-purple)"></i>dot = trade</span></div>
        ${svg(W, H, `${head}${body}`, `Roster calendar for ${nome(k)}`, 640)}`,
        `One row per player who spent at least a week on the roster, own picks first, then everyone else in the order they arrived. Filled cells are weeks in the starting lineup, shaded by points; outlined cells are the bench, with what he scored there.`);
}

/** Timeline circolare: la stagione di ogni squadra su un quadrante. */
function circleTimelines(S) {
    const wks = S.weeks;
    const ring = { add: 0, trade: 0, drop: 0, tradeaway: 0, starter: 1, injury: 1, boom: 2, benchboom: 2 };
    const size = 360;
    const cells = S.keys.map(k => {
        const cx = size / 2, cy = size / 2 + 6, R0 = 74, step = 34;
        const ang = (w) => -Math.PI / 2 + (wks.indexOf(w) + 0.5) / wks.length * Math.PI * 2;
        const rings = [0, 1, 2].map(i => `<circle cx="${cx}" cy="${cy}" r="${R0 + i * step}" class="dr-ct-r"/>`).join('');
        const ticks = wks.map(w => {
            const a = ang(w), r = R0 + 2 * step + 20;
            return `<text x="${(cx + Math.cos(a) * r).toFixed(1)}" y="${(cy + Math.sin(a) * r + 3).toFixed(1)}" text-anchor="middle" class="t-muted dr-s">${w}</text>`;
        }).join('');
        const byKey = {};
        const marks = S.events[k].map(e => {
            const ri = ring[e.type];
            const key = `${e.w}|${ri}`;
            const n = byKey[key] = (byKey[key] || 0) + 1;
            const a = ang(e.w) + (n - 1) * 0.07 * (n % 2 ? 1 : -1);
            const r = R0 + ri * step + (n - 1) * 3;
            const sz = Math.max(3, Math.min(11, Math.sqrt(Math.max(1, e.pts || 4)) * 1.2));
            const c = EV[e.type].color || col(k);
            const hollow = e.type === 'drop' || e.type === 'tradeaway' || e.type === 'benchboom';
            return `<circle cx="${(cx + Math.cos(a) * r).toFixed(1)}" cy="${(cy + Math.sin(a) * r).toFixed(1)}" r="${sz.toFixed(1)}"
                ${hollow ? `fill="none" stroke="${c}" stroke-width="1.8"` : `fill="${c}" fill-opacity="0.85" stroke="var(--bg-primary)" stroke-width="1"`}
                ${ttAttr({ occhiello: `${nome(k)} · week ${e.w}`, titolo: EV[e.type].label, linee: [evLine(e)], colore: col(k) })}/>`;
        }).join('');
        const t = S.D.teams[k];
        return `<svg viewBox="0 0 ${size} ${size + 12}" class="ls-svg dr-svg dr-ct" role="img" aria-label="Season of ${esc(nome(k))} on a circular timeline">
            ${rings}${ticks}
            <image href="${logo(k)}" x="${cx - 26}" y="${cy - 38}" width="52" height="52"/>
            <text x="${cx}" y="${cy + 30}" text-anchor="middle" class="t-strong dr-v" fill="${col(k)}">${esc(nome(k))}</text>
            <text x="${cx}" y="${cy + 45}" text-anchor="middle" class="t-muted dr-s">${t.w}–${t.l}${t.champion ? ' · champions' : t.finalist ? ' · finalist' : ''}</text>
            ${marks}</svg>`;
    }).join('');
    const counts = S.keys.map(k => ({ k, n: S.events[k].filter(e => e.type !== 'boom').length })).sort((a, b) => b.n - a.n);
    const a = `${tm(counts[0].k)} had the busiest season (${counts[0].n} moves, injuries and lineup changes); ${tm(counts[counts.length - 1].k)} the quietest (${counts[counts.length - 1].n}).`;
    return blk('Each season on one dial', a, `
        <div class="dr-legend"><span>inner ring: roster moves</span><span>middle: new starters and injuries</span><span>outer: boom weeks</span></div>
        ${evLegend(['add', 'trade', 'drop', 'starter', 'injury', 'boom', 'benchboom'])}
        <div class="dr-cts">${cells}</div>`,
        `The regular season runs clockwise from the top, one sector per week. Bubbles are the same events as the Moves timeline, sized by the points involved; hollow ones are things that went away — a drop, a trade, a big week left on the bench.`);
}
