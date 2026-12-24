/**
 * Draft Review — il draft col senno di poi (#draftreview).
 *
 * Draft Grades risponde alla domanda "hanno scelto bene, coi dati del giorno?".
 * Questa pagina fa l'esame dopo: a stagione chiusa, con i punti veri, quanto
 * hanno reso le scelte, chi si è fatto male, quali reparti hanno tenuto, e dove
 * il waiver ha messo una toppa. Ogni blocco è una domanda, una risposta
 * calcolata dai dati (la frase grande) e il grafico che la dimostra — la stessa
 * voce di Analysis (`.ls-blk`, `.an-tv`).
 *
 * I conti stanno in `js/data/draft-hindsight.js`; qui c'è solo il disegno.
 * Una stagione appare solo a Super Bowl giocato: prima non c'è un "dopo".
 *
 * Il voto del giorno del draft non si tocca e non si ricalcola: compare come
 * dato (la lettera) accanto a quello che è successo davvero.
 */

import { SEASONS_DESC } from '../data.js?v=601';
import { TEAMS } from './team.js?v=961';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { multiLine } from '../ui/charts.js?v=15';
import { ttAttr, bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { gradeBand } from './draftgrades.js?v=944';
import { getDraftHindsight, POS, ORIGINS, OUTCOMES, surname } from '../data/draft-hindsight.js?v=37';
import { getSeasonMoves } from '../data/season-moves.js?v=33';
import { playersTab, movesTab, teamsTab } from './draft-review-more.js?v=33';

// Le schede: Overview è il draft col senno di poi (questo file), le altre tre
// scendono nei giocatori, nel mercato e nelle squadre (draft-review-more.js).
// Si disegnano al primo clic: Players e Moves leggono i tabellini di giornata
// di Sleeper (una richiesta per settimana), che l'Overview non usa.
const TABS = [
    ['overview', 'Overview', 'The draft after the season'],
    ['players', 'Players', 'Risk, role and projections'],
    ['moves', 'Moves', 'Waivers, drops and trades'],
    ['teams', 'Teams', 'Each season, week by week'],
];
let currentTab = 'overview';

let currentYear = null;
let initialized = false;

const col = (k) => TEAM_PALETTE[k]?.bright || '#888';
const nome = (k) => TEAMS[k]?.name || k;
const logo = (k) => TEAMS[k]?.logo || '';
const f0 = (n) => Math.round(n).toLocaleString('en-US');
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const sg = (n, d = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
const ord = (n) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tm = (k) => `<span class="tm" style="--tm:${col(k)}">${esc(nome(k))}</span>`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);

// i sei esiti di una scelta, nell'ordine in cui si leggono
const OUTCOME = {
    beat:    { label: 'Beat projection', color: 'var(--accent-green)', hint: '15%+ above projection, per game played, net of the season\'s drift' },
    met:     { label: 'Met projection', color: 'color-mix(in srgb, var(--accent-green) 45%, var(--text-muted))', hint: 'within 15% of projection' },
    below:   { label: 'Fell short', color: 'var(--accent-amber)', hint: '15–30% below projection' },
    bust:    { label: 'Bust', color: 'var(--accent-red)', hint: 'more than 30% below projection' },
    injured: { label: 'Lost to injury', color: 'var(--accent-purple)', hint: 'missed a quarter of his games or more' },
    noshow:  { label: 'Never played', color: 'color-mix(in srgb, var(--text-primary) 28%, transparent)', hint: 'no usable games in the regular season' },
};
const ORIGIN = {
    draft:  { label: 'Own draft picks', color: null },
    waiver: { label: 'Waiver / free agents', color: 'var(--dr-waiver)' },
    trade:  { label: 'Trades', color: 'var(--accent-purple)' },
};

/* ───────────────────────────── init ───────────────────────────── */

export async function initDraftReview() {
    if (initialized) return;
    initialized = true;
    const sel = document.getElementById('dr-year-selector');
    const content = document.getElementById('draftreview-content');
    if (!sel || !content) return;

    // La stagione che si apre da sola è l'ultima già chiusa: quella in corso
    // non ha ancora un "dopo", e aprire una pagina che dice solo "aspetta" è
    // il modo peggiore di entrare.
    const years = [...SEASONS_DESC];
    const results = await Promise.all(years.map(y => getDraftHindsight(y).catch(() => null)));
    const done = new Map(years.map((y, i) => [y, !!results[i]?.status?.complete]));
    currentYear = years.find(y => done.get(y)) || years[0];

    const draw = () => {
        sel.innerHTML = pickDropdownHTML('year',
            years.map(y => ({ value: y, label: done.get(y) ? y : `${y} · in progress` })), years.indexOf(currentYear));
        bindPickDropdown(sel, (id, value) => {
            if (id !== 'year' || value === currentYear) return;
            currentYear = value; draw(); load();
        });
    };
    draw();
    bindTooltipRicco(content);
    load();
}

async function load() {
    const year = currentYear;
    const content = document.getElementById('draftreview-content');
    content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Replaying the ${year} season...</p></div>`;
    try {
        const D = await getDraftHindsight(year);
        if (year !== currentYear) return;
        if (!D) { content.innerHTML = empty('No data for this season'); return; }
        if (!D.status.complete) { content.innerHTML = pending(D); return; }
        content.innerHTML = render(D);
        wire(content);
    } catch (e) {
        console.error('[draft-review]', e);
        if (year === currentYear) content.innerHTML = empty('Error replaying the season');
    }
}

const empty = (t) => `<div class="empty-state"><p class="empty-state-text">${t}</p></div>`;

function pending(D) {
    const { played, regWeeks } = D.status;
    return `
    <div class="dr-pending">
        <p class="mc-kicker">${currentYear} season</p>
        <p class="dr-pending-t">The verdict arrives after the Super Bowl</p>
        <div class="dr-pending-bar"><i style="width:${Math.round(played / regWeeks * 100)}%"></i></div>
        <p class="dr-pending-s">${played} of ${regWeeks} regular-season weeks played. Hindsight needs the whole season:
           half a year of injuries and waiver moves would flatter whoever has been lucky so far.</p>
    </div>`;
}

/* ───────────────────────────── pagina ───────────────────────────── */

function render(D) {
    const order = [...D.keys].sort((a, b) => D.teams[a].hindRank - D.teams[b].hindRank);
    const blocks = [
        hero(D, order),
        gradeVsReality(D, order),
        pickVerdicts(D),
        outcomeMix(D, order),
        roundPayoff(D),
        injuryBlock(D),
        weakSpots(D, order),
        originBlock(D, order),
        waiverBlock(D, order),
        wireBlock(D),
        teamReports(D, order),
    ].filter(Boolean);
    const bar = `<nav class="dr-tabs" role="tablist">${TABS.map(([id, label, sub]) =>
        `<button type="button" role="tab" data-dr-tab="${id}" aria-selected="${id === currentTab}"><b>${label}</b><small>${sub}</small></button>`).join('')}</nav>`;
    const panes = TABS.map(([id]) => `<div class="dr-pane" data-dr-pane="${id}"${id === currentTab ? '' : ' hidden'}>${id === 'overview' ? blocks.join('') : ''}</div>`).join('');
    return `
    <div class="an-tv ls dr-page">
        ${bar}
        ${panes}
        <p class="an-footnote dr-method">${methodNote(D)}</p>
    </div>`;
}

function blk(q, a, body, how, id) {
    return `<section class="ls-blk"${id ? ` id="${id}"` : ''}><h2>${q}</h2><p class="ls-a">${a}</p>${body}${how ? `<p class="ls-how">${how}</p>` : ''}</section>`;
}

function methodNote(D) {
    return `Everything here is the ${D.year} regular season (${D.weeks.length} weeks) with the league's real points; the Draft Grade is the one computed on draft day and is never recomputed.
    A pick is compared with his projection <b>per game played</b>, after taking out how far that year's projections drifted as a whole (${D.bias >= 1.03 ? `in ${D.year} players beat them by ${Math.round((D.bias - 1) * 100)}% on average` : D.bias <= 0.97 ? `in ${D.year} players fell ${Math.round((1 - D.bias) * 100)}% short on average` : `in ${D.year} they were about right`}), so an injury never makes a good player look bad — missed games are counted on their own, as the points he usually scored (a gross cost, before whoever replaced him). That differs on purpose from the "breakout/flop" badges on Draft Grades, which compare whole-season totals and so count an injured star as a flop.
    A game counts as missed through injury when the NFL report lists him Out, ESPN has him inactive, or he is on injured reserve; a bye or a zero with no signal is not an injury.
    Where a point came from — own draft pick, waiver, trade — is rebuilt from the weekly rosters, because before 2026 nobody recorded the transactions: a player who arrives straight from another roster is a trade, one who arrives from nobody's roster is a waiver pickup.`;
}

/* ───────────────────────────── 0 · copertina ───────────────────────────── */

function hero(D, order) {
    const best = order[0];
    const t = D.teams[best];
    const gradeFirst = D.keys.find(k => D.teams[k].preRank === 1);
    const champ = D.keys.find(k => D.teams[k].champion);
    let line;
    if (gradeFirst && gradeFirst !== best) {
        line = `${tm(gradeFirst)} graded first on draft day, but ${tm(best)}'s picks delivered the most: ${f0(t.startedDraft)} starter points.`;
    } else {
        line = `${tm(best)} drafted best and it showed: ${f0(t.startedDraft)} starter points from its own picks.`;
    }
    const champLine = champ && champ === best ? ' It then won the Super Bowl.' : champ ? ` ${tm(champ)} won the Super Bowl.` : '';
    const cards = order.map(k => {
        const x = D.teams[k];
        const tot = x.startedDraft + x.startedWaiver + x.startedTrade || 1;
        return `
        <article class="dr-team${x.champion ? ' is-champ' : ''}" style="--tm:${col(k)}">
            <header><img src="${logo(k)}" alt="" onerror="this.style.display='none'"><b>${esc(nome(k))}</b>
                ${x.champion ? '<span class="dr-champ">Champions</span>' : x.finalist ? '<span class="dr-champ dr-champ--2">Finalist</span>' : ''}</header>
            <div class="dr-team-row">
                <div><small>Grade</small>${x.grade ? `<span class="dg-letter dg-letter--${gradeBand(x.grade.letter)}">${x.grade.letter}</span>` : '<span class="dr-na">—</span>'}</div>
                <i aria-hidden="true">→</i>
                <div><small>Delivered</small><span class="dr-rank">${ord(x.hindRank)}</span></div>
                <i aria-hidden="true">→</i>
                <div><small>Finished</small><span class="dr-rank">${x.finalRank ? ord(x.finalRank) : '—'}</span><em>${x.w}–${x.l}</em></div>
            </div>
            <div class="dr-origin" ${ttAttr({ occhiello: nome(k), titolo: 'Where the starters\' points came from', righe: [
                ['Own draft picks', `${f0(x.startedDraft)} pt · ${Math.round(x.startedDraft / tot * 100)}%`],
                ['Waiver / free agents', `${f0(x.startedWaiver)} pt · ${Math.round(x.startedWaiver / tot * 100)}%`],
                ['Trades', `${f0(x.startedTrade)} pt · ${Math.round(x.startedTrade / tot * 100)}%`]] })}>
                <i class="o-d" style="width:${x.startedDraft / tot * 100}%"></i><i class="o-w" style="width:${x.startedWaiver / tot * 100}%"></i><i class="o-t" style="width:${x.startedTrade / tot * 100}%"></i>
            </div>
            <small class="dr-origin-l">${Math.round(x.startedDraft / tot * 100)}% of starter points from its own picks</small>
        </article>`;
    }).join('');
    return `
    <section class="ls-hero">
        <p class="mc-kicker">${D.year} · the draft, after the season</p>
        <p class="ls-hero-t">${line}${champLine}</p>
        <p>Draft Grades judged these drafts with what was known on draft day. Here is what the season did to them: who delivered, who got hurt, where the holes opened and who plugged them.</p>
    </section>
    <div class="dr-teams">${cards}</div>`;
}

/* ───────────────────────────── 1 · voto contro realtà ───────────────────────────── */

function gradeVsReality(D, order) {
    const keys = D.keys;
    const colsDef = [
        { t: 'Draft Grade', s: 'judged on draft day', rank: (k) => D.teams[k].preRank, lab: (k) => D.teams[k].grade ? `${D.teams[k].grade.letter}` : '' },
        { t: 'Draft production', s: 'starter points from own picks', rank: (k) => D.teams[k].hindRank, lab: (k) => `${f0(D.teams[k].startedDraft)}` },
        { t: 'Final standing', s: 'regular season', rank: (k) => D.teams[k].finalRank, lab: (k) => `${D.teams[k].w}–${D.teams[k].l}` },
    ];
    if (!D.hasGrade) colsDef.shift();
    const W = 780, H = 280, X0 = 150, X1 = W - 150, T = 62, STEP = 58;
    const xs = colsDef.map((_, i) => X0 + (X1 - X0) * (colsDef.length === 1 ? 0 : i / (colsDef.length - 1)));
    const y = (r) => T + (r - 1) * STEP;
    const heads = colsDef.map((c, i) => `
        <text x="${xs[i]}" y="20" text-anchor="middle" class="t-strong dr-h">${c.t}</text>
        <text x="${xs[i]}" y="35" text-anchor="middle" class="t-muted dr-s">${c.s}</text>`).join('');
    const guides = [1, 2, 3, 4].map(r => `<line x1="${X0 - 14}" y1="${y(r)}" x2="${X1 + 14}" y2="${y(r)}" class="ls-grid-l"/>
        <text x="${X0 - 60}" y="${y(r) + 4}" class="t-muted dr-s" text-anchor="end">${ord(r)}</text>`).join('');
    const lines = keys.map(k => {
        const pts = colsDef.map((c, i) => ({ x: xs[i], y: y(c.rank(k) || 4), r: c.rank(k), lab: c.lab(k) }));
        const move = Math.abs((pts[0].r || 0) - (pts[pts.length - 1].r || 0));
        const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
        return `
        <g class="dr-slope" style="--tm:${col(k)}">
            <path d="${path}" class="dr-slope-l${move >= 2 ? ' is-big' : ''}" stroke="${col(k)}"/>
            ${pts.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="6" fill="${col(k)}" stroke="var(--bg-primary)" stroke-width="2"/>
              ${p.lab ? `<text x="${p.x}" y="${p.y - 11}" text-anchor="middle" class="t-strong dr-v">${esc(p.lab)}</text>` : ''}`).join('')}
            <text x="${xs[xs.length - 1] + 22}" y="${pts[pts.length - 1].y + 4}" class="dr-tn" fill="${col(k)}">${esc(nome(k))}</text>
            <title>${esc(nome(k))} — ${colsDef.map((c, i) => `${c.t}: ${ord(pts[i].r || 0)}`).join(', ')}</title>
        </g>`;
    }).join('');

    // la risposta: il voto ha indovinato chi avrebbe reso?
    const gradeFirst = keys.find(k => D.teams[k].preRank === 1);
    const prodFirst = order[0];
    const gradeLast = keys.find(k => D.teams[k].preRank === keys.length);
    const prodLast = order[order.length - 1];
    const movers = keys.map(k => ({ k, d: D.teams[k].preRank - D.teams[k].hindRank })).sort((a, b) => b.d - a.d);
    let a;
    if (!D.hasGrade) a = `${tm(prodFirst)} got the most out of its own picks.`;
    else if (gradeFirst === prodFirst && gradeLast === prodLast) a = `The draft-day grade called both ends: ${tm(prodFirst)} on top, ${tm(prodLast)} at the bottom.`;
    else if (gradeFirst === prodFirst) a = `The grade picked the winner — ${tm(prodFirst)} — but not the order below it.`;
    else if (movers[0].d >= 2) a = `${tm(movers[0].k)} climbed ${movers[0].d} places from the grade to what its picks delivered; ${tm(gradeFirst)} slid from first.`;
    else a = `The grade put ${tm(gradeFirst)} first; the season put ${tm(prodFirst)} there.`;
    const champ = keys.find(k => D.teams[k].champion);
    if (champ) a += ` The title went to ${tm(champ)}, ${D.teams[champ].hindRank === 1 ? 'who also drafted the best' : `whose picks delivered ${ord(D.teams[champ].hindRank)}`}.`;

    return blk('Did the draft-day grade hold up?', a, `
        <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg" style="min-width:620px" role="img" aria-label="Rank of each team by draft grade, by draft production and by final standing">
            ${heads}${guides}${lines}
        </svg></div>`,
        `Each line is a team's rank in three different measures. Draft production is the points scored in the starting lineup by players the team drafted itself, so waiver pickups and trades don't count: it isolates what the draft alone gave the season. A line that bends hard means the preseason picture was wrong about that team.`);
}

/* ───────────────────────────── 2 · scelte: furti e buchi ───────────────────────────── */

function pickVerdicts(D) {
    const P = D.picks;
    const maxPick = Math.max(...P.map(p => p.pick));
    const vs = P.flatMap(p => [p.vor, p.curve]);
    const lo = Math.min(...vs, 0), hi = Math.max(...vs, 1);
    const W = 780, H = 360, L = 52, R = 24, T = 22, B = 44;
    const pw = W - L - R, ph = H - T - B;
    const x = (p) => L + ((p - 1) / Math.max(maxPick - 1, 1)) * pw;
    const ticks = niceTicks(lo, hi, 5);
    const yMin = ticks[0], yMax = ticks[ticks.length - 1];
    const y = (v) => T + (1 - (v - yMin) / ((yMax - yMin) || 1)) * ph;
    const grid = ticks.map(v => `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - R}" y2="${y(v).toFixed(1)}" class="${v === 0 ? 'ls-axis-l' : 'ls-grid-l'}"/>
        <text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="t-muted dr-s">${f0(v)}</text>`).join('');
    const xt = [];
    for (let p = 1; p <= maxPick; p += maxPick > 40 ? 8 : 4) xt.push(`<text x="${x(p).toFixed(1)}" y="${H - 22}" text-anchor="middle" class="t-muted dr-s">${p}</text>`);
    const sorted = [...P].sort((a, b) => a.pick - b.pick);
    const curve = sorted.map((p, i) => `${i ? 'L' : 'M'}${x(p.pick).toFixed(1)},${y(p.curve).toFixed(1)}`).join(' ');
    const lab = new Set([...D.steals.slice(0, 3), ...D.busts.slice(0, 3)].map(p => p.pick));
    const dots = [...P].sort((a, b) => Math.abs(a.resid) - Math.abs(b.resid)).map(p => {
        const cx = x(p.pick), cy = y(p.vor);
        const anchor = cx > W - 110 ? 'end' : 'start';
        return `<g><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${lab.has(p.pick) ? 6.5 : 5}" fill="${col(p.teamKey)}" fill-opacity="${lab.has(p.pick) ? 1 : 0.8}" stroke="var(--bg-primary)" stroke-width="1.5"/>
            ${lab.has(p.pick) ? `<text x="${(cx + (anchor === 'end' ? -9 : 9)).toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="${anchor}" class="t-strong dr-v">${esc(surname(p.player))}</text>` : ''}
            <title>${esc(p.player)} (${p.pos}) — pick #${p.pick} · ${esc(nome(p.teamKey))}: ${f0(p.ptsAll)} pt, ${sg(p.resid)} against what that spot usually gives</title></g>`;
    }).join('');

    const s = D.steals[0], b = D.busts[0];
    const a = s && b
        ? `${esc(s.player)} was the steal — pick ${s.pick}, ${f0(s.ptsAll)} points. ${esc(b.player)} (pick ${b.pick}) was the hole.`
        : 'No pick stood far from its slot.';
    const legendTeams = D.keys.map(k => `<span><i style="background:${col(k)}"></i>${esc(nome(k))}</span>`).join('');
    const list = (rows, cls, title) => `
        <div class="dr-lst ${cls}"><h3>${title}</h3>${rows.map(p => `
            <div class="dr-lst-r" style="--tm:${col(p.teamKey)}"><b>${esc(p.player)} <small>${p.pos} · #${p.pick}${p.outcome === 'injured' ? ' · injured' : ''}</small></b>
                <span>${tm(p.teamKey)}</span><em>${f0(p.ptsAll)} pt <i>${sg(p.resid)}</i></em></div>`).join('')}</div>`;
    return blk('Which picks beat their slot — and which were holes?', a, `
        <div class="dr-legend">${legendTeams}<span><i class="dr-leg-line"></i>what a typical pick near that slot gave</span></div>
        <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg" style="min-width:620px" role="img" aria-label="Value over replacement against pick number, one dot per pick">
            ${grid}${xt.join('')}
            <path d="${curve}" class="dr-curve"/>
            ${dots}
            <text x="${L + pw / 2}" y="${H - 4}" text-anchor="middle" class="t-muted dr-s">Overall pick →</text>
            <text transform="rotate(-90)" x="${-(T + ph / 2)}" y="13" text-anchor="middle" class="t-muted dr-s">Points above replacement ↑</text>
        </svg></div>
        <div class="ls-two dr-lsts">${list(D.steals, 'is-up', 'Biggest steals')}${list(D.busts, 'is-down', 'Biggest holes')}</div>`,
        `One dot per pick: the points he scored in the regular season (on any roster, or free) above what a replacement-level player at his position scores in this league. The line is the median of the ten picks around each slot, so a dot above it beat what that spot usually returns. The number beside each name is the gap to that line. Holes are limited to the first 80 picks — a wasted 14th-rounder costs nothing.`);
}

function niceTicks(min, max, count = 4) {
    const span = max - min || 1;
    const step = Math.pow(10, Math.floor(Math.log10(span / count)));
    const err = span / count / step;
    const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    const s = mult * step;
    const lo = Math.floor(min / s) * s, hi = Math.ceil(max / s) * s;
    const out = [];
    for (let v = lo; v <= hi + 1e-9; v += s) out.push(Math.round(v * 1e6) / 1e6);
    return out;
}

/* ───────────────────────────── 3 · esiti delle scelte ───────────────────────────── */

function outcomeMix(D, order) {
    const rowsPos = POS.map(pos => ({ label: pos, n: D.byPosOutcome[pos], key: pos })).filter(r => sum(OUTCOMES, o => r.n[o]) > 0);
    const rowsTeam = order.map(k => {
        const n = Object.fromEntries(OUTCOMES.map(o => [o, D.teams[k].picks.filter(p => p.outcome === o).length]));
        return { label: nome(k), n, key: k, team: true };
    });
    const W = 780, L = 120, R = 18, rowH = 30;
    const bars = (rows) => {
        const H = rows.length * rowH + 8;
        const body = rows.map((r, i) => {
            const tot = sum(OUTCOMES, o => r.n[o]) || 1;
            let cx = L;
            const segs = OUTCOMES.map(o => {
                const w = r.n[o] / tot * (W - L - R);
                const seg = r.n[o] ? `<rect x="${cx.toFixed(1)}" y="${i * rowH + 4}" width="${Math.max(0, w - 1.5).toFixed(1)}" height="${rowH - 9}" rx="3" fill="${OUTCOME[o].color}">
                    <title>${esc(r.label)} — ${OUTCOME[o].label}: ${r.n[o]} of ${tot} (${OUTCOME[o].hint})</title></rect>
                    ${w > 22 ? `<text x="${(cx + w / 2).toFixed(1)}" y="${i * rowH + rowH / 2 + 4}" text-anchor="middle" class="dr-seg">${r.n[o]}</text>` : ''}` : '';
                cx += w; return seg;
            }).join('');
            return `${segs}<text x="${L - 10}" y="${i * rowH + rowH / 2 + 4}" text-anchor="end" class="${r.team ? 't-strong' : 't-muted'} dr-v"${r.team ? ` fill="${col(r.key)}"` : ''}>${esc(r.label)}</text>`;
        }).join('');
        return `<div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg" style="min-width:560px">${body}</svg></div>`;
    };
    const total = D.picks.length;
    const hit = D.picks.filter(p => p.outcome === 'beat' || p.outcome === 'met').length;
    const inj = D.picks.filter(p => p.outcome === 'injured').length;
    const bust = D.picks.filter(p => p.outcome === 'bust').length;
    const worstPos = POS.map(pos => {
        const n = D.byPosOutcome[pos], t = sum(OUTCOMES, o => n[o]);
        return { pos, t, bad: (n.bust + n.injured + n.noshow) / (t || 1) };
    }).filter(x => x.t >= 6).sort((a, b) => b.bad - a.bad)[0];
    const a = `${Math.round(hit / total * 100)}% of the picks matched or beat their projection; ${inj} ${inj === 1 ? 'was' : 'were'} lost to injury${bust ? ` and ${bust} ${bust === 1 ? 'was a bust' : 'were busts'}` : ''}${worstPos ? `. ${worstPos.pos}s were the riskiest group` : ''}.`;
    const legend = OUTCOMES.map(o => `<span title="${OUTCOME[o].hint}"><i style="background:${OUTCOME[o].color}"></i>${OUTCOME[o].label}</span>`).join('');
    return blk('Did the picks do what the projections said?', a, `
        <div class="dr-legend">${legend}</div>
        <h3 class="dr-sub">By position</h3>${bars(rowsPos)}
        <h3 class="dr-sub">By team</h3>${bars(rowsTeam)}`,
        `Each pick is judged on points per game played against his preseason projection divided by 17. "Lost to injury" wins over the other labels when he missed a quarter of his games or more — so a player who was great when healthy isn't called a bust.`);
}

/* ───────────────────────────── 4 · giri ───────────────────────────── */

function roundPayoff(D) {
    const R = D.byRound;
    const vs = D.picks.map(p => p.vor);
    const lo = Math.min(...vs, 0), hi = Math.max(...vs, 1);
    const W = 780, H = 340, L = 52, Rr = 20, T = 18, B = 40;
    const pw = W - L - Rr, ph = H - T - B;
    const ticks = niceTicks(lo, hi, 5);
    const yMin = ticks[0], yMax = ticks[ticks.length - 1];
    const x = (r) => L + ((r - 0.5) / R.length) * pw;
    const y = (v) => T + (1 - (v - yMin) / ((yMax - yMin) || 1)) * ph;
    const grid = ticks.map(v => `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - Rr}" y2="${y(v).toFixed(1)}" class="${v === 0 ? 'ls-axis-l' : 'ls-grid-l'}"/>
        <text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="t-muted dr-s">${f0(v)}</text>`).join('');
    const mean = R.map((r, i) => `${i ? 'L' : 'M'}${x(r.round).toFixed(1)},${y(r.avgVor).toFixed(1)}`).join(' ');
    const dots = R.flatMap(r => r.picks.map((p, i) => {
        const off = (i - (r.picks.length - 1) / 2) * 9;
        return `<circle cx="${(x(r.round) + off).toFixed(1)}" cy="${y(p.vor).toFixed(1)}" r="4.6" fill="${col(p.teamKey)}" stroke="var(--bg-primary)" stroke-width="1.4">
            <title>${esc(p.player)} (${p.pos}) — round ${r.round}, pick #${p.pick} · ${esc(nome(p.teamKey))}: ${f0(p.vor)} pt above replacement</title></circle>`;
    })).join('');
    const xl = R.map(r => `<text x="${x(r.round).toFixed(1)}" y="${H - 20}" text-anchor="middle" class="t-muted dr-s">${r.round}</text>`).join('');

    const early = R.slice(0, 3), late = R.slice(-5);
    const avgEarly = sum(early, r => r.avgVor) / early.length;
    const goodLate = [...R].filter(r => r.round > 6).sort((a, b) => b.avgVor - a.avgVor)[0];
    const bestR = [...R].sort((a, b) => b.avgVor - a.avgVor)[0];
    const a = `The first three rounds returned ${f0(avgEarly)} points above replacement per pick${goodLate ? `; the best late value was round ${goodLate.round}, at ${f0(goodLate.avgVor)}` : ''}.`;
    return blk('Which rounds paid off?', a, `
        <div class="dr-legend">${D.keys.map(k => `<span><i style="background:${col(k)}"></i>${esc(nome(k))}</span>`).join('')}<span><i class="dr-leg-line"></i>league average for the round</span></div>
        <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg" style="min-width:620px" role="img" aria-label="Value over replacement by draft round">
            ${grid}${xl}<path d="${mean}" class="dr-curve"/>${dots}
            <text x="${L + pw / 2}" y="${H - 3}" text-anchor="middle" class="t-muted dr-s">Round →</text>
        </svg></div>`,
        `Four dots per round, one for each team's pick, in the team's colour; ${bestR ? `round ${bestR.round} was the best round on average. ` : ''}Below zero means the pick scored less than a player available on the waiver wire — the draft capital was wasted, not just underused.`);
}

/* ───────────────────────────── 5 · infortuni ───────────────────────────── */

function injuryBlock(D) {
    const teams = [...D.keys].sort((a, b) => D.teams[b].injLost - D.teams[a].injLost);
    const worst = teams[0], T0 = D.teams[worst];
    if (!T0 || T0.injLost < 5) {
        return blk('How much did injuries cost?', 'Barely anything: no drafted starter missed meaningful time.', '', '');
    }
    const maxLost = Math.max(...teams.map(k => D.teams[k].injLost), 1);
    const W = 780, L = 124, R = 70, rowH = 40;
    const rows = teams.map((k, i) => {
        const x = D.teams[k];
        const sc = (W - L - R) / maxLost;
        let cx = L;
        const segs = x.injured.map((p, j) => {
            const w = p.lost * sc;
            const s = `<rect x="${cx.toFixed(1)}" y="${i * rowH + 6}" width="${Math.max(0, w - 1.5).toFixed(1)}" height="${rowH - 14}" rx="3" fill="${col(k)}" fill-opacity="${j % 2 ? 0.55 : 0.85}">
                <title>${esc(p.name)} (${p.pos}) — ${plural(p.games, 'game', 'games')} missed${p.notes.length ? ` · ${esc(p.notes.join(', '))}` : ''}: about ${f0(p.lost)} pt</title></rect>
                ${w > 46 ? `<text x="${(cx + w / 2).toFixed(1)}" y="${i * rowH + rowH / 2 + 3}" text-anchor="middle" class="dr-seg">${esc(surname(p.name))}</text>` : ''}`;
            cx += w; return s;
        }).join('');
        return `<text x="${L - 10}" y="${i * rowH + rowH / 2 + 4}" text-anchor="end" class="t-strong dr-v" fill="${col(k)}">${esc(nome(k))}</text>
            ${segs}<text x="${(cx + 8).toFixed(1)}" y="${i * rowH + rowH / 2 + 4}" class="t-strong dr-v">−${f0(x.injLost)}</text>`;
    }).join('');

    // griglia: quanti titolari previsti fuori, settimana per settimana
    const wks = D.weeks;
    const maxOut = Math.max(1, ...D.keys.flatMap(k => D.teams[k].outByWeek.map(o => o.out.length)));
    const grid = teams.map(k => `
        <div class="dr-hm-t" style="--tm:${col(k)}"><img src="${logo(k)}" alt="" onerror="this.style.display='none'">${esc(nome(k))}</div>
        ${D.teams[k].outByWeek.map(o => o.out.length
            ? `<div class="dr-hm-c" style="--a:${(0.25 + 0.75 * o.out.length / maxOut).toFixed(2)}"${ttAttr({ occhiello: `${nome(k)} · week ${o.wk}`, titolo: `${plural(o.out.length, 'projected starter', 'projected starters')} out`, linee: o.out.map(p => `${p.name} (${p.pos})`) })}>${o.out.length}</div>`
            : '<div class="dr-hm-c is-0"></div>').join('')}`).join('');

    const hits = D.keys.flatMap(k => D.teams[k].injured.map(p => ({ ...p, k }))).sort((a, b) => b.lost - a.lost).slice(0, 6);
    const chips = hits.map(p => `<div class="dr-chip" style="--tm:${col(p.k)}"${ttAttr({ occhiello: nome(p.k), titolo: p.name, linee: [`${p.pos} · round ${p.round}`, `Out in weeks ${p.weeks.join(', ')}`, p.notes.join(', ')].filter(Boolean) })}>
        <b>${esc(p.name)}</b><span>${p.pos} · ${plural(p.games, 'game', 'games')}${p.notes[0] ? ` · ${esc(p.notes[0])}` : ''}</span><em>−${f0(p.lost)} pt</em></div>`).join('');

    const total = sum(D.keys, k => D.teams[k].injLost);
    const a = `${tm(worst)} lost the most: about ${f0(T0.injLost)} points to injuries, ${T0.injured[0] ? `led by ${esc(T0.injured[0].name)} (${plural(T0.injured[0].games, 'game', 'games')})` : ''}. League-wide, ${f0(total)}.`;
    return blk('How much did injuries cost?', a, `
        <div class="an-scroll"><svg viewBox="0 0 ${W} ${teams.length * rowH + 6}" class="ls-svg dr-svg" style="min-width:560px">${rows}</svg></div>
        <h3 class="dr-sub">The hardest hits</h3><div class="dr-chips">${chips}</div>
        <h3 class="dr-sub">When the injuries struck <small>projected starters out each week</small></h3>
        <div class="an-scroll"><div class="dr-hm" style="--n:${wks.length}">
            <div></div>${wks.map(w => `<div class="dr-hm-h">W${w}</div>`).join('')}${grid}
        </div></div>`,
        `Gross cost: games missed through injury times the points per game the player produced when he played (or 85% of his projection when he barely did). It counts only players who were projected starters or actually started, and it is before whoever filled in — the waiver section shows what filled in.`);
}

/* ───────────────────────────── 6 · reparti deboli e toppe ───────────────────────────── */

function weakSpots(D, order) {
    const keys = D.keys;
    const mini = (pos) => {
        const { pre, post } = D.posRanks[pos];
        const W = 250, H = 188, X0 = 66, X1 = 184, T = 34, STEP = 38;
        const y = (r) => T + (r - 1) * STEP;
        const g = [1, 2, 3, 4].map(r => `<line x1="${X0 - 8}" y1="${y(r)}" x2="${X1 + 8}" y2="${y(r)}" class="ls-grid-l"/>`).join('');
        const l = keys.map(k => `
            <g><path d="M${X0},${y(pre[k])} L${X1},${y(post[k])}" class="dr-slope-l${Math.abs(pre[k] - post[k]) >= 2 ? ' is-big' : ''}" stroke="${col(k)}"/>
            <circle cx="${X0}" cy="${y(pre[k])}" r="5" fill="${col(k)}" stroke="var(--bg-primary)" stroke-width="1.6"/>
            <circle cx="${X1}" cy="${y(post[k])}" r="5" fill="${col(k)}" stroke="var(--bg-primary)" stroke-width="1.6"/>
            <title>${esc(nome(k))} · ${pos}: ${ord(pre[k])} on draft day → ${ord(post[k])} on points scored</title></g>`).join('');
        const sw = keys.filter(k => pre[k] >= 3 && post[k] <= 2).map(k => nome(k));
        return `<figure class="dr-mini"><figcaption><b>${pos}</b>${sw.length ? `<span>${esc(sw.join(', '))} fixed it</span>` : ''}</figcaption>
            <svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg"><text x="${X0}" y="16" text-anchor="middle" class="t-muted dr-s">Draft day</text><text x="${X1}" y="16" text-anchor="middle" class="t-muted dr-s">Season</text>${g}${l}</svg></figure>`;
    };

    // matrice squadra × ruolo: da dove vengono i punti da titolare
    const maxPos = Object.fromEntries(POS.map(pos => [pos, Math.max(...keys.map(k => sum(ORIGINS, o => D.teams[k].byPos[pos][o])), 1)]));
    const head = `<div></div>${POS.map(p => `<div class="dr-mx-h">${p}</div>`).join('')}`;
    const rows = order.map(k => {
        const cells = POS.map(pos => {
            const b = D.teams[k].byPos[pos], tot = sum(ORIGINS, o => b[o]) || 0;
            const { pre, post, avg } = D.posRanks[pos];
            const wShare = tot ? (b.waiver + b.trade) / tot : 0;
            let flag = '';
            if (pre[k] >= 3 && post[k] >= 3) flag = '<em class="bad">still thin</em>';
            else if (pre[k] >= 3 && post[k] <= 2 && wShare >= 0.25) flag = '<em class="ok">patched</em>';
            else if (wShare >= 0.5) flag = '<em class="ok">mostly added</em>';
            const sc = tot / maxPos[pos] * 100;
            return `<div class="dr-mx-c" style="--tm:${col(k)}"${ttAttr({ occhiello: `${nome(k)} · ${pos}`, titolo: `${f0(tot)} starter points`, righe: [
                ['Own picks', `${f0(b.draft)} pt`], ['Waiver / free agents', `${f0(b.waiver)} pt`], ['Trades', `${f0(b.trade)} pt`],
                ['League average', `${f0(avg)} pt`], ['Draft day → season', `${ord(pre[k])} → ${ord(post[k])}`]] })}>
                <span class="dr-mx-bar" style="width:${sc.toFixed(1)}%"><i class="o-d" style="flex:${b.draft}"></i><i class="o-w" style="flex:${b.waiver}"></i><i class="o-t" style="flex:${b.trade}"></i></span>
                <span class="dr-mx-n">${f0(tot)}${flag}</span></div>`;
        }).join('');
        return `<div class="dr-mx-t" style="--tm:${col(k)}"><img src="${logo(k)}" alt="" onerror="this.style.display='none'">${esc(nome(k))}</div>${cells}`;
    }).join('');

    // la risposta: il reparto più rimediato
    const fixes = [];
    for (const k of keys) for (const pos of POS) {
        const { pre, post } = D.posRanks[pos];
        if (pre[k] >= 3 && post[k] <= 2) fixes.push({ k, pos, jump: pre[k] - post[k] });
    }
    fixes.sort((a, b) => b.jump - a.jump);
    const stuck = [];
    for (const k of keys) for (const pos of POS) {
        const { pre, post } = D.posRanks[pos];
        if (pre[k] >= 3 && post[k] >= 3) stuck.push({ k, pos, post: post[k] });
    }
    let a = fixes[0]
        ? `${tm(fixes[0].k)} went from ${ord(D.posRanks[fixes[0].pos].pre[fixes[0].k])} to ${ord(D.posRanks[fixes[0].pos].post[fixes[0].k])} at ${fixes[0].pos} after the draft.`
        : 'Nobody turned a draft-day weakness into a strength this year.';
    if (stuck.length) a += ` ${stuck.slice(0, 2).map(s => `${tm(s.k)}'s ${s.pos}`).join(' and ')} never recovered.`;
    return blk('Where were the weak spots — and who patched them?', a, `
        <div class="dr-minis">${POS.map(mini).join('')}</div>
        <h3 class="dr-sub">Where each group's points came from</h3>
        <div class="dr-legend"><span><i class="o-d"></i>Own picks</span><span><i class="o-w"></i>Waiver / free agents</span><span><i class="o-t"></i>Trades</span></div>
        <div class="an-scroll"><div class="dr-mx">${head}${rows}</div></div>`,
        `Top: for each position group, the rank among the four teams on draft day (points projected for the players drafted there) against the rank on points actually scored in the starting lineup. Bars below show those starter points by origin, all on the same scale within each position; "patched" means a draft-day bottom-two group that finished top-two with a quarter or more of its points coming from outside the draft.`);
}

/* ───────────────────────────── 7 · quanto è durato il draft ───────────────────────────── */

function originBlock(D, order) {
    const series = D.keys.map(k => ({
        name: nome(k), color: col(k),
        values: D.teams[k].byWeek.map(r => ({ x: r.wk, y: Math.round(r.draft / ((r.draft + r.waiver + r.trade) || 1) * 100) })),
    }));
    const line = multiLine(series, { width: 860, height: 300, marginRight: 120, yFmt: v => `${Math.round(v)}%`,
        xTicks: D.weeks.map(w => ({ x: w, label: `W${w}` })) });
    const first = D.keys.map(k => D.teams[k].byWeek[0] && D.teams[k].byWeek[0].draft / ((D.teams[k].byWeek[0].draft + D.teams[k].byWeek[0].waiver + D.teams[k].byWeek[0].trade) || 1));
    const lastW = D.weeks.length - 1;
    const end = D.keys.map(k => { const r = D.teams[k].byWeek[lastW]; return { k, v: r.draft / ((r.draft + r.waiver + r.trade) || 1) }; }).sort((a, b) => a.v - b.v);
    const a = `By the last week of the regular season, ${tm(end[0].k)}'s lineup was only ${Math.round(end[0].v * 100)}% its own draft; ${tm(end[end.length - 1].k)}'s was ${Math.round(end[end.length - 1].v * 100)}%.`;

    // pannelli a barre impilate per squadra
    const maxScore = Math.max(...D.keys.flatMap(k => D.teams[k].byWeek.map(r => r.draft + r.waiver + r.trade)), 1);
    const panels = order.map(k => {
        const W = 400, H = 170, L = 30, T = 12, B = 40;
        const n = D.weeks.length, bw = (W - L - 8) / n;
        const y = (v) => T + (1 - v / maxScore) * (H - T - B);
        const bars = D.teams[k].byWeek.map((r, i) => {
            const x = L + i * bw + 1.5; let acc = 0;
            const seg = (v, cls, label) => { const h = (v / maxScore) * (H - T - B); const yy = y(acc + v); acc += v;
                return h > 0.4 ? `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${h.toFixed(1)}" class="${cls}"><title>${esc(nome(k))} · week ${r.wk} · ${label}: ${f0(v)} pt</title></rect>` : ''; };
            const outs = D.teams[k].outByWeek[i].out.length;
            return `${seg(r.draft, 'o-d', 'own picks')}${seg(r.waiver, 'o-w', 'waiver / free agents')}${seg(r.trade, 'o-t', 'trades')}
                <text x="${(x + (bw - 3) / 2).toFixed(1)}" y="${H - 24}" text-anchor="middle" class="t-muted dr-s2">${r.wk}</text>
                ${outs ? `<g class="dr-inj"><title>${outs} projected ${outs === 1 ? 'starter' : 'starters'} out in week ${r.wk}</title>${Array.from({ length: Math.min(outs, 4) }, (_, j) => `<circle cx="${(x + (bw - 3) / 2).toFixed(1)}" cy="${H - 11 + j * 0}" r="${2.2 + 0}" class="dr-injdot" transform="translate(${(j - (Math.min(outs, 4) - 1) / 2) * 5.5} 0)"/>`).join('')}</g>` : ''}`;
        }).join('');
        const g = [0, 0.5, 1].map(f => `<line x1="${L}" y1="${y(maxScore * f).toFixed(1)}" x2="${W}" y2="${y(maxScore * f).toFixed(1)}" class="ls-grid-l"/><text x="${L - 5}" y="${(y(maxScore * f) + 3).toFixed(1)}" text-anchor="end" class="t-muted dr-s2">${f0(maxScore * f)}</text>`).join('');
        return `<figure class="dr-mini dr-mini--wk" style="--tm:${col(k)}"><figcaption><b style="color:${col(k)}">${esc(nome(k))}</b></figcaption>
            <svg viewBox="0 0 ${W} ${H}" class="ls-svg dr-svg">${g}${bars}</svg></figure>`;
    }).join('');

    return blk('Did the draft last the whole season?', a, `
        <h3 class="dr-sub">Share of each week's starter points scored by the team's own draft picks</h3>
        ${line}
        <h3 class="dr-sub">Where every week's points came from <small>dots under the bars: projected starters out that week</small></h3>
        <div class="dr-legend"><span><i class="o-d"></i>Own picks</span><span><i class="o-w"></i>Waiver / free agents</span><span><i class="o-t"></i>Trades</span><span><i class="dr-injdot-k"></i>Starter out</span></div>
        <div class="dr-minis dr-minis--wk">${panels}</div>`,
        `Every point scored in the starting lineup is traced back to how that player reached the roster. A falling line is a draft being eroded by injuries, cuts and better options on the wire; a flat one is a roster that stayed what it was on draft day.`);
}

/* ───────────────────────────── 8 · waiver ───────────────────────────── */

function waiverBlock(D, order) {
    const all = D.keys.flatMap(k => D.teams[k].adds.map(a => ({ ...a, k }))).filter(a => a.startedPts > 0).sort((a, b) => b.startedPts - a.startedPts);
    const top = all.slice(0, 10);
    if (!top.length) return blk('Which waiver moves mattered?', 'None did: nobody started a pickup.', '', '');
    const max = top[0].startedPts;
    const W = 780, L = 188, R = 150, rowH = 30;
    const rows = top.map((a, i) => {
        const w = a.startedPts / max * (W - L - R);
        return `<g><title>${esc(a.name)} (${a.pos}) — ${esc(nome(a.k))}: ${a.origin === 'trade' ? `traded in from ${esc(nome(a.fromTeam))}` : 'picked up'} for week ${a.from}; started ${a.startedWeeks} of ${a.weeks} weeks for ${f0(a.startedPts)} pt</title>
            <text x="${L - 10}" y="${i * rowH + 19}" text-anchor="end" class="t-strong dr-v">${esc(a.name)}</text>
            <rect x="${L}" y="${i * rowH + 6}" width="${w.toFixed(1)}" height="${rowH - 12}" rx="3" fill="${col(a.k)}" fill-opacity="${a.origin === 'trade' ? 0.5 : 0.9}"/>
            <text x="${(L + w + 8).toFixed(1)}" y="${i * rowH + 19}" class="t-strong dr-v">${f0(a.startedPts)}</text>
            <text x="${W - R + 40}" y="${i * rowH + 19}" class="t-muted dr-s">${a.origin === 'trade' ? `trade · W${a.from}` : `W${a.from}`} · ${a.pos}</text></g>`;
    }).join('');

    const roi = order.map(k => {
        const x = D.teams[k], adds = x.adds.filter(a => a.origin === 'waiver');
        const used = adds.filter(a => a.startedWeeks > 0);
        const pts = sum(adds, a => a.startedPts);
        return { k, n: adds.length, used: used.length, pts, per: adds.length ? pts / adds.length : 0, best: adds[0] };
    });
    const bestRoi = [...roi].sort((a, b) => b.pts - a.pts)[0];
    const table = roi.map(r => `
        <div class="dr-roi" style="--tm:${col(r.k)}"><b>${esc(nome(r.k))}</b>
            <span>${r.n} pickups</span><span>${r.used} started</span>
            <span class="dr-roi-bar"><i style="width:${(r.pts / Math.max(...roi.map(x => x.pts), 1) * 100).toFixed(1)}%"></i></span>
            <em>${f0(r.pts)} pt</em><small>${r.best && r.best.startedPts > 0 ? `best: ${esc(r.best.name)}` : 'no pickup ever started'}</small></div>`).join('');

    const a = `${esc(top[0].name)} was the best addition of the year — ${f0(top[0].startedPts)} points in ${nome(top[0].k)}'s starting lineup after ${top[0].origin === 'trade' ? 'a trade' : `a week-${top[0].from} pickup`}. ${tm(bestRoi.k)} got the most out of the wire: ${f0(bestRoi.pts)} points.`;
    return blk('Which waiver moves mattered?', a, `
        <div class="dr-legend">${D.keys.map(k => `<span><i style="background:${col(k)}"></i>${esc(nome(k))}</span>`).join('')}</div>
        <div class="an-scroll"><svg viewBox="0 0 ${W} ${top.length * rowH + 6}" class="ls-svg dr-svg" style="min-width:600px">${rows}</svg></div>
        <h3 class="dr-sub">Return on the wire, team by team <small>waiver and free-agent pickups only</small></h3>
        <div class="dr-rois">${table}</div>`,
        `Points are scored in the starting lineup after the player joined the roster, so a pickup who sat on the bench earns nothing. Faded bars are players who arrived by trade. The week is the first one he appears in the roster, since before 2026 the day of the move was never recorded.`);
}

/* ───────────────────────────── 9 · quelli che sono scappati ───────────────────────────── */

function wireBlock(D) {
    // scartati e poi decisivi altrove
    const away = [];
    for (const k of D.keys) for (const p of D.teams[k].picks) {
        if (p.weeksOnTeam === 0 && !p.ptsAll) continue;
        const lastOn = Math.max(0, ...p.log.filter(l => l.team === k).map(l => l.w));
        const after = p.log.filter(l => l.w > lastOn && l.team !== k && l.pts > 0);
        const pts = sum(after, l => l.pts);
        if (lastOn > 0 && lastOn < D.weeks[D.weeks.length - 1] && pts > 0) {
            const others = [...new Set(after.map(l => l.team).filter(Boolean))];
            away.push({ p, k, lastOn, pts, weeksAfter: after.length, others });
        }
    }
    away.sort((a, b) => b.pts - a.pts);
    // al massimo tre per ruolo: i QB segnano di più e riempirebbero da soli l'elenco
    const perPos = {};
    const freeTop = D.free.filter(f => (perPos[f.pos] = (perPos[f.pos] || 0) + 1) <= 3).slice(0, 8);
    if (!away.length && !freeTop.length) return '';

    const listAway = away.slice(0, 7).map(x => `
        <div class="dr-lst-r" style="--tm:${col(x.k)}"><b>${esc(x.p.player)} <small>${x.p.pos} · #${x.p.pick}</small></b>
            <span>cut by ${tm(x.k)} after W${x.lastOn}</span><em>${f0(x.pts)} pt <i>${x.others.length ? `for ${x.others.map(o => esc(nome(o))).join(', ')}` : 'unrostered'}</i></em></div>`).join('');
    const maxF = Math.max(...freeTop.map(f => f.pts), 1);
    const listFree = freeTop.map(f => `
        <div class="dr-free"${ttAttr({ titolo: f.name, occhiello: `${f.pos} · ${f.nfl || ''}`, linee: [`Unrostered in ${plural(f.weeks.length, 'week', 'weeks')}: ${f.weeks.map(w => `W${w}`).join(' ')}`] })}>
            <b>${esc(f.name)} <small>${f.pos}</small></b><span class="dr-free-bar"><i style="width:${(f.pts / maxF * 100).toFixed(1)}%"></i></span><em>${f0(f.pts)} pt</em></div>`).join('');

    const top = away[0];
    const a = top
        ? `${esc(top.p.player)} was the one that got away: cut by ${nome(top.k)}, he scored ${f0(top.pts)} points afterwards.${freeTop[0] ? ` And ${esc(freeTop[0].name)} put up ${f0(freeTop[0].pts)} while nobody had him.` : ''}`
        : `${esc(freeTop[0].name)} put up ${f0(freeTop[0].pts)} points while nobody had him.`;
    return blk('What did the wire leave behind?', a, `
        <div class="ls-two dr-lsts">
            <div class="dr-lst is-down"><h3>Cut, then scored elsewhere</h3>${listAway || '<p class="dr-none">No drafted player was cut and then scored.</p>'}</div>
            <div class="dr-lst"><h3>Scored while on nobody's roster</h3>${listFree || '<p class="dr-none">Nobody notable went unclaimed.</p>'}</div>
        </div>`,
        `Left: players a team drafted and later let go, with the points they scored after leaving (for rivals, or unclaimed). Right: the best scorers of the year in the weeks that no team in the league had them, from the league scoring applied to real NFL games — the top ten per position are tracked.`);
}

/* ───────────────────────────── 10 · le quattro pagelle a fine anno ───────────────────────────── */

function teamReports(D, order) {
    const cards = order.map(k => {
        const x = D.teams[k], P = x.picks;
        const early = P.filter(p => p.round <= 8);
        const best = [...P].sort((a, b) => b.resid - a.resid).slice(0, 2).filter(p => p.resid > 5);
        const worst = [...early].sort((a, b) => a.resid - b.resid).slice(0, 2).filter(p => p.resid < -5);
        const lines = [];
        lines.push(`${x.grade ? `Graded <b>${x.grade.letter}</b> on draft day (${ord(x.preRank)} of ${D.keys.length}). ` : ''}Its own picks delivered <b>${f0(x.startedDraft)}</b> starter points (${ord(x.hindRank)}) and the team finished ${x.finalRank ? ord(x.finalRank) : ''} at ${x.w}–${x.l}${x.champion ? ' — then won the Super Bowl' : x.finalist ? ' and reached the Super Bowl' : ''}.`);
        if (best.length) lines.push(`<b>Best calls:</b> ${best.map(p => `${esc(p.player)} (${p.pos}, #${p.pick}, ${f0(p.ptsAll)} pt)`).join(' and ')}.`);
        if (worst.length) lines.push(`<b>Holes:</b> ${worst.map(p => `${esc(p.player)} (${p.pos}, #${p.pick}, ${f0(p.ptsAll)} pt${p.outcome === 'injured' ? `, hurt — ${plural(p.outGames, 'game', 'games')} out` : ''})`).join(' and ')}.`);
        if (x.injured.length) {
            const h = x.injured[0];
            lines.push(`<b>Injuries</b> cost about ${f0(x.injLost)} points over ${plural(x.injGames, 'game', 'games')}; the biggest was ${esc(h.name)} (${plural(h.games, 'game', 'games')}${h.notes[0] ? `, ${esc(h.notes[0])}` : ''}).`);
        } else lines.push('<b>Injuries</b> never hit the core of the roster.');
        // reparto più debole a fine anno
        const weak = POS.filter(pos => pos !== 'K' && pos !== 'DEF').map(pos => ({ pos, post: D.posRanks[pos].post[k], pre: D.posRanks[pos].pre[k] }))
            .sort((a, b) => b.post - a.post || b.pre - a.pre)[0];
        if (weak && weak.post >= 3) {
            const b = x.byPos[weak.pos], tot = sum(ORIGINS, o => b[o]) || 1;
            lines.push(`<b>Weakest group:</b> ${weak.pos}, ${ord(weak.post)} of ${D.keys.length} on points (${f0(tot)} vs a league average of ${f0(D.posRanks[weak.pos].avg)}); ${Math.round((b.waiver + b.trade) / tot * 100)}% of those points came from outside the draft.`);
        }
        const add = x.adds.find(a => a.startedPts > 0);
        if (add) lines.push(`<b>Best addition:</b> ${esc(add.name)} (${add.pos}), ${add.origin === 'trade' ? 'by trade' : `picked up in week ${add.from}`}: ${f0(add.startedPts)} points as a starter.`);
        return `
        <details class="dr-report" style="--tm:${col(k)}"${k === order[0] ? ' open' : ''}>
            <summary><img src="${logo(k)}" alt="" onerror="this.style.display='none'"><b>${esc(nome(k))}</b>
                <span>${x.grade ? x.grade.letter : '—'} → ${ord(x.hindRank)} → ${x.finalRank ? ord(x.finalRank) : '—'}</span></summary>
            <ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>
            <a class="dr-link" href="#draftgrades/${D.year}/${k}">Draft-day analysis →</a>
        </details>`;
    }).join('');
    return blk('The season, team by team', 'One paragraph each, written from the numbers above.', `<div class="dr-reports">${cards}</div>`, '');
}

/* ───────────────────────────── interazioni ───────────────────────────── */

function wire(root) {
    const year = currentYear;
    const show = async (id) => {
        currentTab = id;
        root.querySelectorAll('[data-dr-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.drTab === id)));
        root.querySelectorAll('[data-dr-pane]').forEach(p => { p.hidden = p.dataset.drPane !== id; });
        const pane = root.querySelector(`[data-dr-pane="${id}"]`);
        if (!pane || pane.dataset.done || id === 'overview') return;
        pane.dataset.done = '1';
        pane.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Reading every box score of ${year}...</p></div>`;
        try {
            const S = await getSeasonMoves(year);
            if (year !== currentYear) return;
            if (!S) { pane.innerHTML = empty('No data for this season'); return; }
            pane.innerHTML = id === 'players' ? playersTab(S) : id === 'moves' ? movesTab(S) : teamsTab(S);
        } catch (e) {
            console.error('[draft-review]', e);
            delete pane.dataset.done;
            pane.innerHTML = empty('Error reading the season');
        }
    };
    root.querySelectorAll('[data-dr-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.drTab)));
    if (currentTab !== 'overview') show(currentTab);

    // delegati: i blocchi delle schede arrivano dopo. Il contenitore resta lo
    // stesso cambiando anno, quindi si aggancia una volta sola (due ascoltatori
    // farebbero scattare ogni filtro due volte, cioè nessuna)
    if (root.dataset.drWired) return;
    root.dataset.drWired = '1';
    root.addEventListener('click', (ev) => {
        // legenda dei ruoli = filtro
        const pb = ev.target.closest('[data-dr-pos]');
        if (pb) {
            const blkEl = pb.closest('.ls-blk');
            const off = pb.classList.toggle('is-off');
            blkEl.querySelectorAll(`.dr-dots [data-pos="${pb.dataset.drPos}"]`).forEach(c => c.classList.toggle('is-hidden', off));
            return;
        }
        // pillole che scambiano varianti dello stesso grafico (sankey, squadra)
        const sb = ev.target.closest('[data-dr-show]');
        if (sb) {
            const grp = sb.closest('[data-dr-group]');
            const scope = grp.parentElement;
            grp.querySelectorAll('[data-dr-show]').forEach(b => b.setAttribute('aria-pressed', String(b === sb)));
            scope.querySelectorAll(`.dr-variant[data-dr-group="${grp.dataset.drGroup}"]`).forEach(v => { v.hidden = v.dataset.drV !== sb.dataset.drShow; });
        }
    });
}
