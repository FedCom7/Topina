/**
 * Draft Analysis (#draftanalysis) — l'analisi PRIMA del draft.
 *
 * Draft Grades giudica il draft fatto, Draft Review lo riguarda a stagione
 * chiusa, il tab Pre-Draft di Projections è il board operativo (tier, valore
 * contro ADP, piano per giro). Questa pagina risponde a un'altra domanda: cosa
 * succederà nella stagione, squadra per squadra, e quindi su chi conviene
 * scommettere in una lega a 4 squadre full PPR.
 *
 * Dati: `data/model/draft_forecast_{Y}.json` + `_meta.json`, scritti da
 * `scripts/build-draft-forecast.mjs` (modello top-down alla Mike Clay, tarato
 * su 2016-2025). I conti che dipendono da chi guarda (what-if, simulatore)
 * stanno in `js/data/draft-forecast.js`.
 *
 * La voce è quella di Analysis e Draft Review (`.ls-blk`): una domanda in
 * piccolo, la risposta CALCOLATA in grande, il grafico che la dimostra, la
 * nota. In più, alla maniera del New York Times:
 *   - una storia a scorrimento in testa (`#da-story`): il grafico resta fermo
 *     e cambia a ogni passo del testo;
 *   - "You draw it": prima disegni tu la curva di carriera di un ruolo, poi la
 *     pagina ti mostra quella vera;
 *   - il what-if sulle squadre e il simulatore del draft.
 *
 * Tre regole da non disfare:
 *  1. Le stagioni passate sono un BACKTEST onesto (parametri tarati senza
 *     quella stagione): la pagina ci mette sopra il risultato vero, e il
 *     blocco "Track record" dice quanto vale il modello contro l'ADP. Non si
 *     nasconde dove perde.
 *  2. La stagione dopo si prevede con le rose di OGGI: free agency, draft NFL
 *     e allenatori nuovi non ci sono. Lo dice la striscia in testa.
 *  3. Le probabilità sono di QUESTA lega (titolare = QB4/RB10/WR10/TE4):
 *     cambiano le soglie in un posto solo, il builder.
 */

import { getForecast, getForecastMeta, whatIf, simulateDraft, marketOrder, STRATEGIES, OFF, myPicks } from '../data/draft-forecast.js?v=3';
import { POSITION_COLORS } from '../data/draft-strategy.js?v=54';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { ttAttr, bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';

let initialized = false;
let year = null;
let F = null;
let META = null;
const ui = { pos: 'ALL', limit: 40, team: null, adj: {}, slot: 1, strategy: 'balanced', drawPos: 'RB', drawn: {}, revealed: {} };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n0 = (v) => (v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('en-US'));
const n1 = (v) => (v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1));
const pc = (v) => (v == null || !isFinite(v) ? '—' : `${Math.round(v * 100)}%`);
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const posCol = (p) => POSITION_COLORS[p] || 'var(--text-muted)';
const logo = (t, cls = 'da-logo') => (t ? `<img class="${cls}" src="https://a.espncdn.com/i/teamlogos/nfl/500/${t.toLowerCase()}.png" alt="${esc(t)}" loading="lazy">` : '');
const photo = (p) => (p.sl ? `https://sleepercdn.com/content/nfl/players/thumb/${p.sl}.jpg` : null);
const shortName = (n) => { const a = String(n).split(' '); return a.length > 1 ? `${a[0][0]}. ${a.slice(1).join(' ')}` : n; };
const posTag = (p) => `<span class="da-pos" style="--pc:${posCol(p)}">${p}</span>`;

function blk(id, q, a, body, how) {
    return `<section class="ls-blk da-blk" id="${id}"><h2>${q}</h2><p class="ls-a">${a}</p>${body}${how ? `<p class="ls-how">${how}</p>` : ''}</section>`;
}
const empty = (msg) => `<div class="empty-state"><p>${msg}</p></div>`;

/* ═════════════════════════════════ init ═════════════════════════════════ */

export async function initDraftAnalysis() {
    if (initialized) return;
    initialized = true;
    const content = document.getElementById('draftanalysis-content');
    const sel = document.getElementById('da-year-selector');
    if (!content || !sel) return;
    META = await getForecastMeta();
    if (!META) { content.innerHTML = empty('The forecast has not been built yet.'); return; }
    const years = [...META.years].sort((a, b) => b - a);
    year = META.next;
    const label = (y) => (y === META.next ? `${y} · next draft` : y === META.live ? `${y} · in progress` : `${y} · backtest`);
    const draw = () => {
        sel.innerHTML = pickDropdownHTML('year', years.map(y => ({ value: String(y), label: label(y) })), years.indexOf(year));
        bindPickDropdown(sel, (id, value) => {
            if (id !== 'year' || Number(value) === year) return;
            year = Number(value); draw(); load();
        });
    };
    draw();
    bindTooltipRicco(content);
    load();
}

async function load() {
    const content = document.getElementById('draftanalysis-content');
    const y = year;
    content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Projecting the ${y} season...</p></div>`;
    const data = await getForecast(y);
    if (y !== year) return;
    if (!data) { content.innerHTML = empty(`No forecast for ${y}.`); return; }
    F = data;
    ui.team = ui.team && F.teams[ui.team] ? ui.team : bestTeam();
    ui.adj = {};
    content.innerHTML = render();
    bind(content);
}

/** La squadra che si apre per prima: quella col giocatore più proiettato. */
function bestTeam() {
    return [...F.players].sort((a, b) => b.pts - a.pts)[0]?.team || 'KC';
}

/* ═════════════════════════════════ pagina ═════════════════════════════════ */

const CHAPTERS = [
    ['da-story', 'How this league is won'], ['da-draw', 'Draw it'], ['da-board', 'The forecast'],
    ['da-hot', 'Rising & falling'], ['da-teams', 'Team by team'], ['da-risk', 'Risk'],
    ['da-sim', 'Simulator'], ['da-record', 'Track record'],
];

function render() {
    return `<div class="da-page an-tv">
        ${statusStrip()}
        <nav class="da-chapters" aria-label="Chapters">${CHAPTERS.map(([id, l]) => `<button type="button" data-goto="${id}">${l}</button>`).join('')}</nav>
        ${storyBlock()}
        ${drawBlock()}
        ${boardBlock()}
        ${hotBlock()}
        ${teamsBlock()}
        ${riskBlock()}
        ${simBlock()}
        ${recordBlock()}
        <p class="an-footnote da-method">${methodNote()}</p>
    </div>`;
}

function statusStrip() {
    if (F.status === 'next') {
        return `<div class="da-status">
            <b>${F.season} forecast, built from the ${F.basedOn} season${F.partialBase ? ` through week ${F.gamesBase}` : ''}.</b>
            Rosters are today's: free agency, the NFL draft and coaching changes are not in yet, so nobody has "vacated" targets for now and the rookie class arrives in April.
            Market prices (ADP) come in the summer; until then the simulator uses this forecast as the market.
        </div>`;
    }
    if (F.status === 'in-progress') {
        return `<div class="da-status">
            <b>The ${F.season} forecast as it stood before the season</b> (parameters fitted on 2016-${F.season - 1}), next to what has happened so far. The season is not over: ranks are partial.
        </div>`;
    }
    return `<div class="da-status da-status--bt">
        <b>Backtest: the ${F.season} forecast the model would have made in August ${F.season}</b>,
        with parameters fitted on every other season, never on ${F.season}. Next to it, what really happened.
    </div>`;
}

/* ────────────────────── 1 · la storia a scorrimento ────────────────────── */

function storyBlock() {
    const s = META.story;
    const L = META.line;
    const qb = s.line.QB, rb = s.line.RB, wr = s.line.WR, te = s.line.TE;
    const an = s.anat;
    const gamesPct = an.n ? Math.round(an.games / an.n * 100) : 0;
    const effPct = an.n ? Math.round(an.efficiency / an.n * 100) : 0;
    const st = s.sticky;
    const steps = [
        `<h3>The waiver wire here is a starter elsewhere</h3>
         <p>With four teams the starting line sits at the <b>${ord(L.QB)} QB</b>, the <b>${ord(L.RB)} RB and WR</b> and the <b>${ord(L.TE)} TE</b>.
         The ${ord(L.QB)} quarterback averaged <b>${n1(qb.l4)} points a game</b> since 2016, against ${n1(qb.l12)} for the ${ord(qb.n12)} that starts in a 12-team league.
         Everyone can field a good lineup: what separates teams is the few players far above the line.</p>`,
        `<h3>Points follow the ball</h3>
         <p>Targets and carries explain most of a season: for wide receivers, opportunities alone account for <b>${pc(s.volR2.WR)}</b> of the spread in points per game, for running backs <b>${pc(s.volR2.RB)}</b>.
         In full PPR every target is worth something even when it falls incomplete on the stat sheet of a lesser format.</p>`,
        `<h3>Volume repeats. Touchdowns don't.</h3>
         <p>From one season to the next, target share holds with a correlation of <b>${st.tShare.r.toFixed(2)}</b> and carry share with <b>${(st.rShare.r).toFixed(2)}</b>.
         What a player scores <i>beyond</i> his volume — long touchdowns, red-zone luck — repeats at only <b>${(st.eff.r).toFixed(2)}</b>. Games played: <b>${(st.gpFrac.r).toFixed(2)}</b>, close to a coin.</p>`,
        `<h3>Most early busts are injuries</h3>
         <p>Of the ${an.picks} players the market took in the first eight rounds of a 4-team draft (2019-2025), <b>${an.n}</b> finished where the waiver wire already was.
         <b>${gamesPct}%</b> of them because they missed a third of the season or more; ${effPct}% because the points per touch fell away; only ${100 - gamesPct - effPct}% because the role vanished.</p>`,
        `<h3>So: chase ceilings, early and late</h3>
         <p>A player from rounds 1-2 finishes as a starter most of the time; from round 7 on the odds collapse for every position — but in a league this shallow a miss costs almost nothing,
         the waiver refills the bench. The pick that matters is the one that can finish <b>top of his position</b>.</p>`,
    ];
    return `<section class="ls-blk da-blk" id="da-story">
        <h2>How this league is won</h2>
        <p class="ls-a">A four-team, full-PPR league rewards the opposite of what most draft guides preach</p>
        <div class="da-scrolly">
            <figure class="da-scrolly-fig" aria-live="polite"><div class="da-fig" data-fig></div><figcaption data-figcap></figcaption></figure>
            <div class="da-steps">${steps.map((t, i) => `<div class="da-step" data-step="${i}">${t}</div>`).join('')}</div>
        </div>
        <p class="ls-how">Every number in this story is computed on the league's own scoring, 2016-${META.years.find(y => y === META.live) - 1}, from nflverse play data. Opportunities = targets + carries per game.</p>
    </section>`;
}

/** Il grafico fermo della storia, passo per passo. */
function storyFigure(step, el, cap) {
    const W = Math.max(300, el.clientWidth || 560);
    const s = META.story;
    if (step === 0) {
        const rows = OFF.map(p => ({ pos: p, ...s.line[p] }));
        const max = Math.max(...rows.map(r => r.top)) * 1.05;
        const H = 300, M = { l: 44, r: 20, t: 26, b: 34 };
        const x = (v) => M.l + v / max * (W - M.l - M.r);
        const band = (H - M.t - M.b) / rows.length;
        let g = '';
        for (const t of [0, 10, 20, 30]) if (t < max) g += `<line class="da-grid" x1="${x(t)}" x2="${x(t)}" y1="${M.t - 8}" y2="${H - M.b}"/><text class="da-tick" x="${x(t)}" y="${H - M.b + 16}" text-anchor="middle">${t}</text>`;
        rows.forEach((r, i) => {
            const cy = M.t + band * i + band / 2;
            g += `<text class="da-tick da-tick--cat" x="${M.l - 10}" y="${cy + 4}" text-anchor="end">${r.pos}</text>
            <line class="da-seg" x1="${x(r.l12)}" x2="${x(r.top)}" y1="${cy}" y2="${cy}"/>
            <circle cx="${x(r.l12)}" cy="${cy}" r="6" class="da-dot-ghost"><title>${r.pos}${r.n12} — the last starter in a 12-team league: ${n1(r.l12)} pts/game</title></circle>
            <circle cx="${x(r.l4)}" cy="${cy}" r="7" fill="${posCol(r.pos)}" class="da-dot"><title>${r.pos}${r.n4} — the last starter here: ${n1(r.l4)} pts/game</title></circle>
            <circle cx="${x(r.top)}" cy="${cy}" r="5" class="da-dot-top"><title>${r.pos}1 — the best of the season: ${n1(r.top)} pts/game</title></circle>`;
            if (i === 0) g += `<text class="da-lab" x="${x(r.l12)}" y="${cy - 13}" text-anchor="middle">12-team line</text><text class="da-lab da-lab--b" x="${x(r.l4)}" y="${cy - 13}" text-anchor="middle">here</text><text class="da-lab" x="${x(r.top)}" y="${cy - 13}" text-anchor="middle">#1</text>`;
        });
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg">${g}<text class="da-axis" x="${W - M.r}" y="${H - 4}" text-anchor="end">points per game, average 2016-2025</text></svg>`;
        cap.textContent = 'Points per game of the last starter in a 12-team league, of the last starter here, and of the best player at the position.';
    } else if (step === 1) {
        const pts = s.vol;
        const H = 320, M = { l: 40, r: 16, t: 12, b: 36 };
        const mx = Math.max(...pts.map(p => p.o)) * 1.04, my = Math.max(...pts.map(p => p.f)) * 1.06;
        const x = (v) => M.l + v / mx * (W - M.l - M.r), y = (v) => H - M.b - v / my * (H - M.t - M.b);
        let g = '';
        for (const t of [0, 10, 20, 30]) if (t < my) g += `<line class="da-grid" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="da-tick" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
        for (const t of [0, 10, 20, 30]) if (t < mx) g += `<text class="da-tick" x="${x(t)}" y="${H - M.b + 16}" text-anchor="middle">${t}</text>`;
        const top = new Set([...pts].sort((a, b) => b.f - a.f).slice(0, 5).map(p => p.n));
        for (const p of pts) g += `<circle cx="${x(p.o)}" cy="${y(p.f)}" r="4" fill="${posCol(p.pos)}" class="da-pt"><title>${esc(p.n)} — ${p.pos} · ${n1(p.o)} opportunities and ${n1(p.f)} pts per game</title></circle>`;
        for (const p of pts) if (top.has(p.n)) g += `<text class="da-lab" x="${x(p.o) - 7}" y="${y(p.f) + 4}" text-anchor="end">${esc(shortName(p.n))}</text>`;
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg">${g}
            <text class="da-axis" x="${W - M.r}" y="${H - 4}" text-anchor="end">targets + carries per game, 2025</text>
            <text class="da-axis" x="${M.l}" y="${M.t - 2}">pts/game</text></svg>${legendPos(['RB', 'WR', 'TE'])}`;
        cap.textContent = 'Every RB, WR and TE with 8+ games in 2025.';
    } else if (step === 2) {
        const rows = Object.values(s.sticky).sort((a, b) => b.r - a.r);
        const H = 46 * rows.length + 30, M = { l: Math.min(250, W * 0.45), r: 40, t: 8 };
        const x = (v) => M.l + Math.max(0, v) * (W - M.l - M.r);
        let g = '';
        for (const t of [0, 0.5, 1]) g += `<line class="da-grid" x1="${x(t)}" x2="${x(t)}" y1="${M.t}" y2="${H - 22}"/><text class="da-tick" x="${x(t)}" y="${H - 6}" text-anchor="middle">${t}</text>`;
        rows.forEach((r, i) => {
            const cy = M.t + 46 * i + 20;
            const weak = r.r < 0.4;
            g += `<text class="da-tick da-tick--cat" x="${M.l - 10}" y="${cy + 4}" text-anchor="end">${esc(r.label)}</text>
                <rect x="${M.l}" y="${cy - 9}" width="${x(r.r) - M.l}" height="18" rx="4" class="${weak ? 'da-bar-weak' : 'da-bar'}"><title>${esc(r.label)} — year-to-year correlation ${r.r.toFixed(2)} on ${r.n} player-seasons</title></rect>
                <text class="da-val" x="${x(r.r) + 6}" y="${cy + 4}">${r.r.toFixed(2)}</text>`;
        });
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg">${g}</svg>`;
        cap.textContent = 'Correlation between one season and the next, same player (1 = repeats exactly, 0 = no memory).';
    } else if (step === 3) {
        const an = s.anat;
        const parts = [['games', 'Missed games', 'var(--accent-purple)'], ['efficiency', 'Fewer points per touch', 'var(--accent-amber)'], ['volume', 'Lost the role', 'var(--accent-red)']];
        const H = 150;
        let xx = 0, g = '';
        const ww = W - 2;
        for (const [k, l, c] of parts) {
            const w = an[k] / an.n * ww;
            g += `<rect x="${xx + 1}" y="20" width="${Math.max(0, w - 2)}" height="44" rx="4" fill="${c}"><title>${l} — ${an[k]} of ${an.n} busts</title></rect>`;
            if (w > 70) g += `<text class="da-seg-lab" x="${xx + 10}" y="47">${Math.round(an[k] / an.n * 100)}%</text>`;
            g += `<text class="da-lab" x="${xx + 4}" y="84">${w > 90 ? l : ''}</text>`;
            xx += w;
        }
        const ex = an.list.slice(0, 6).map(e => `<li><b>${esc(e.n)}</b> ${e.pos} ${e.y} · ADP ${n1(e.adp)} → ${ord(e.rank)}${e.why === 'games' ? `, ${e.gp} games` : ''}</li>`).join('');
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="100" class="da-svg">${g}</svg>
            <div class="da-legend-row">${parts.map(([, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>
            <ul class="da-examples">${ex}</ul>`;
        cap.textContent = `The ${an.n} players with an ADP inside the first eight rounds of a 4-team draft who finished past the waiver line (QB${META.bust.QB}+, RB/WR${META.bust.RB}+, TE${META.bust.TE}+).`;
    } else {
        const buckets = ['1-2', '3-4', '5-6', '7-8', '9-11', '12-16'];
        const H = 300, M = { l: 40, r: 60, t: 14, b: 40 };
        const x = (i) => M.l + i / (buckets.length - 1) * (W - M.l - M.r), y = (v) => H - M.b - v * (H - M.t - M.b);
        let g = '';
        for (const t of [0, 0.25, 0.5, 0.75, 1]) g += `<line class="da-grid" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="da-tick" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t * 100}%</text>`;
        buckets.forEach((b, i) => { g += `<text class="da-tick" x="${x(i)}" y="${H - M.b + 18}" text-anchor="middle">${b}</text>`; });
        for (const pos of OFF) {
            const pts = buckets.map((b, i) => ({ i, b, v: s.byRound[pos]?.[b] })).filter(p => p.v && p.v.n >= 3);
            if (pts.length < 2) continue;
            const d = pts.map((p, j) => `${j ? 'L' : 'M'}${x(p.i)},${y(p.v.starter / p.v.n)}`).join('');
            g += `<path d="${d}" fill="none" stroke="${posCol(pos)}" stroke-width="2"/>`;
            for (const p of pts) g += `<circle cx="${x(p.i)}" cy="${y(p.v.starter / p.v.n)}" r="4.5" fill="${posCol(pos)}" class="da-pt"><title>${pos}, rounds ${p.b} — ${p.v.starter} of ${p.v.n} finished as starters (${pc(p.v.starter / p.v.n)}), ${p.v.elite} at the top</title></circle>`;
            const last = pts[pts.length - 1];
            g += `<text class="da-lab" x="${x(last.i) + 8}" y="${y(last.v.starter / last.v.n) + 4}" fill="${posCol(pos)}">${pos}</text>`;
        }
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg">${g}
            <text class="da-axis" x="${W - M.r}" y="${H - 4}" text-anchor="end">round of the 4-team draft (ADP ÷ 4)</text></svg>`;
        cap.textContent = 'Share of players finishing inside the starting line, by the round the market took them. 2019-2025.';
    }
}

const legendPos = (list) => `<div class="da-legend-row">${list.map(p => `<span><i style="background:${posCol(p)}"></i>${p}</span>`).join('')}</div>`;

/* ─────────────────────────── 2 · You draw it ─────────────────────────── */

function drawBlock() {
    return blk('da-draw', 'You draw it',
        'How does a player\'s scoring change as his career goes on?',
        `<div class="da-draw-bar">${['RB', 'WR', 'TE', 'QB'].map(p => `<button type="button" class="year-pill${p === ui.drawPos ? ' active' : ''}" data-draw-pos="${p}">${p}</button>`).join('')}</div>
        <div class="da-draw" data-draw></div>
        <div class="da-draw-foot"><button type="button" class="da-btn" data-reveal disabled>Show me</button><p class="da-draw-msg" data-draw-msg>Draw the line from year 2 to the end: the rookie season is 100.</p></div>`,
        'Points per game of the same players from one season to the next, chained year after year (delta method, players with 6+ games in both seasons and 6+ points per game), 2016-2025. A rising index means the typical player scores more than the season before.');
}

function drawChart() {
    const host = document.querySelector('[data-draw]');
    if (!host) return;
    const pos = ui.drawPos;
    const curve = META.story.curve[pos] || [];
    const N = curve.length;
    const W = Math.max(300, host.clientWidth || 640), H = 300, M = { l: 44, r: 20, t: 16, b: 36 };
    const ys = curve.map(c => c.y);
    const lo = Math.min(60, Math.floor((Math.min(...ys) - 10) / 10) * 10), hi = Math.max(140, Math.ceil((Math.max(...ys) + 10) / 10) * 10);
    const x = (e) => M.l + (e - 1) / (N - 1) * (W - M.l - M.r);
    const y = (v) => H - M.b - (v - lo) / (hi - lo) * (H - M.t - M.b);
    const mine = ui.drawn[pos] || {};
    const shown = ui.revealed[pos];
    let g = '';
    for (let t = lo; t <= hi; t += 20) g += `<line class="da-grid${t === 100 ? ' da-grid--base' : ''}" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="da-tick" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
    for (const c of curve) g += `<text class="da-tick" x="${x(c.x)}" y="${H - M.b + 18}" text-anchor="middle">${c.x}</text>`;
    // la parte da disegnare: velatura finché non è completa
    const done = curve.slice(1).every(c => mine[c.x] != null);
    if (!shown) g += `<rect x="${x(1)}" y="${M.t}" width="${x(N) - x(1)}" height="${H - M.t - M.b}" class="da-draw-zone"/>${Object.keys(mine).length ? '' : `<text class="da-draw-hint" x="${(x(1) + x(N)) / 2}" y="${y(100) - 30}" text-anchor="middle">Draw the rest of the line here</text>`}`;
    const pts = [{ x: 1, y: 100 }, ...curve.slice(1).filter(c => mine[c.x] != null).map(c => ({ x: c.x, y: mine[c.x] }))];
    if (pts.length > 1) g += `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x)},${y(p.y)}`).join('')}" class="da-mine" stroke="${posCol(pos)}"/>`;
    for (const p of pts.slice(1)) g += `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="4" fill="${posCol(pos)}" class="da-mine-dot"/>`;
    if (shown) {
        g += `<path d="${curve.map((c, i) => `${i ? 'L' : 'M'}${x(c.x)},${y(c.y)}`).join('')}" class="da-truth"/>`;
        for (const c of curve) g += `<circle cx="${x(c.x)}" cy="${y(c.y)}" r="4.5" class="da-truth-dot"><title>Year ${c.x} — index ${c.y}${c.n ? ` (${c.n} player-seasons)` : ''}</title></circle>`;
        // l'etichetta sul picco della curva vera, lontana dalla fine dove c'è la tua
        const peak = curve.reduce((a, c) => (c.y > a.y ? c : a), curve[0]);
        g += `<text class="da-lab da-lab--b" x="${x(peak.x)}" y="${y(peak.y) - 12}" text-anchor="middle">What really happens</text>`;
        if (pts.length > 1) { const lp = pts[pts.length - 1]; g += `<text class="da-lab" x="${x(lp.x) - 6}" y="${y(lp.y) + 18}" text-anchor="end" fill="${posCol(pos)}">Your guess</text>`; }
    }
    g += `<circle cx="${x(1)}" cy="${y(100)}" r="5" class="da-truth-dot"/>`;
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg da-draw-svg" data-draw-svg>${g}
        <text class="da-axis" x="${W - M.r}" y="${H - 4}" text-anchor="end">season of his career</text>
        <text class="da-axis" x="${M.l}" y="${M.t - 4}">scoring index (rookie year = 100)</text></svg>`;
    const btn = document.querySelector('[data-reveal]');
    if (btn) btn.disabled = !done || shown;
    const msg = document.querySelector('[data-draw-msg]');
    if (msg && shown) msg.innerHTML = drawVerdict(pos, curve, mine);
    drawGeo = shown ? null : { W, H, M, N, lo, hi, pos };
}

/** La geometria del disegno in corso: i gestori del puntatore stanno sul
 *  contenitore (che resta), perché lo SVG si ridisegna a ogni movimento e con
 *  i gestori sopra si perderebbe il trascinamento a metà. */
let drawGeo = null;
function bindDraw(host) {
    let down = false;
    const set = (ev) => {
        const G = drawGeo;
        const svg = host.querySelector('svg');
        if (!G || !svg) return;
        const { W, H, M, N, lo, hi, pos } = G;
        const r = svg.getBoundingClientRect();
        const px = (ev.clientX - r.left) * (W / r.width), py = (ev.clientY - r.top) * (H / r.height);
        const e = Math.round(1 + (px - M.l) / (W - M.l - M.r) * (N - 1));
        if (e < 2 || e > N) return;
        const v = Math.max(lo, Math.min(hi, lo + (H - M.b - py) / (H - M.t - M.b) * (hi - lo)));
        const m = (ui.drawn[pos] ||= {});
        m[e] = Math.round(v);
        // riempie i buchi a sinistra, come nel NYT: si disegna da sinistra a destra
        for (let k = 2; k < e; k++) if (m[k] == null) { const prev = m[k - 1] ?? 100; m[k] = Math.round(prev + (m[e] - prev) / (e - k + 1)); }
        drawChart();
    };
    host.addEventListener('pointerdown', (ev) => { if (!drawGeo) return; down = true; host.setPointerCapture?.(ev.pointerId); set(ev); ev.preventDefault(); });
    host.addEventListener('pointermove', (ev) => { if (down) set(ev); });
    const up = () => { down = false; };
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', up);
}

function drawVerdict(pos, curve, mine) {
    const diffs = curve.slice(1).map(c => (mine[c.x] ?? 100) - c.y);
    const avg = diffs.reduce((s, d) => s + Math.abs(d), 0) / diffs.length;
    const peak = [...curve].sort((a, b) => b.y - a.y)[0];
    const last = curve[curve.length - 1];
    const bias = diffs.reduce((s, d) => s + d, 0) / diffs.length;
    return `You were off by <b>${Math.round(avg)} points</b> of index on average${Math.abs(bias) > 5 ? `, ${bias > 0 ? 'too optimistic' : 'too pessimistic'}` : ''}.
        The typical ${pos} peaks in <b>year ${peak.x}</b> (${peak.y}) and by year ${last.x} is at <b>${last.y}</b>.
        ${pos === 'RB' ? 'Running backs pay the bill early: the drop starts while their name still sells.' : pos === 'WR' ? 'Receivers keep improving for years: the second and third seasons are where they take the step.' : pos === 'TE' ? 'Tight ends are slow: the best seasons come later than for any other position.' : 'Quarterbacks jump in year two and then fade slowly — and with only four starting spots, there are always good ones left late.'}`;
}

/* ──────────────────────── 3 · il board come previsione ──────────────────────── */

/** Tutti insieme si ordinano per valore sopra il waiver, come al tavolo del
 *  draft: per punti grezzi i primi dieci sarebbero quarterback. */
function boardRows() {
    if (ui.pos !== 'ALL') return F.players.filter(p => p.pos === ui.pos).sort((a, b) => b.pts - a.pts);
    const { list } = marketOrder(F);
    return list.sort((a, b) => b.vor - a.vor);
}

function boardBlock() {
    // fra RB e WR, dove la linea è più lontana: un QB4 su quattro squadre lo
    // trovano tutti, e la frase direbbe sempre il nome dello stesso QB
    const flex = F.players.filter(p => p.pos === 'RB' || p.pos === 'WR');
    const top = [...flex].sort((a, b) => b.pS - a.pS)[0];
    const second = [...flex].filter(p => p.id !== top.id).sort((a, b) => b.pS - a.pS)[0];
    const n50 = flex.filter(p => p.pS >= 0.5).length;
    const a = `Only ${n50 === 0 ? 'no' : n50} running back${n50 === 1 ? '' : 's'} or receiver${n50 === 1 ? '' : 's'} ${n50 === 1 ? 'is' : 'are'} better than a coin flip to finish as a starter: <b>${esc(top.name)}</b> (${pc(top.pS)})${second ? ` and ${esc(second.name)} (${pc(second.pS)}) lead the way` : ''}`;
    return blk('da-board', `The ${F.season} season, as a range`, a,
        `<div class="da-bar-row">${['ALL', ...OFF].map(p => `<button type="button" class="year-pill${p === ui.pos ? ' active' : ''}" data-board-pos="${p}">${p === 'ALL' ? 'All · by value' : p}</button>`).join('')}</div>
        <div class="da-board" data-board>${boardBody()}</div>`,
        `Bars run from a bad season (10th percentile) to a great one (90th) out of 4,000 simulated seasons; the tick is the middle, the dot the projection. "All" is sorted by projected points over the waiver line of each position, the way a draft board is; a position alone by points. <b>Starter</b> = finishes inside this league's starting line (QB${META.line.QB}, RB${META.line.RB}, WR${META.line.WR}, TE${META.line.TE});
        <b>Top</b> = finishes 1st-${META.elite.QB} at QB/TE or 1st-${META.elite.RB} at RB/WR; <b>Bust</b> = finishes where the waiver already was. 17-game seasons with missed games sampled from history.${F.status !== 'next' ? ' The cross is what really happened.' : ''}`);
}

function boardBody() {
    const rows = boardRows();
    const show = rows.slice(0, ui.limit);
    const max = Math.max(...show.map(r => Math.max(r.p90, r.act?.pts || 0))) * 1.02;
    const lineByPos = {};
    for (const pos of OFF) lineByPos[pos] = F.players.filter(p => p.pos === pos).sort((a, b) => b.pts - a.pts)[META.line[pos] - 1]?.pts;
    const scale = (v) => `${Math.max(0, Math.min(100, v / max * 100))}%`;
    const hasAdp = rows.some(r => r.adp != null);
    const head = `<div class="da-brow da-brow--h"><span>Player</span><span class="da-track-h">Season points · <i>10th — 90th percentile</i></span><span>Starter</span><span>Top</span><span>Bust</span>${hasAdp ? '<span>ADP</span>' : '<span>Last</span>'}</div>`;
    const line = ui.pos !== 'ALL' && lineByPos[ui.pos] ? `<i class="da-line" style="left:${scale(lineByPos[ui.pos])}" title="Starter line — the ${ord(META.line[ui.pos])} ${ui.pos} projects ${n0(lineByPos[ui.pos])} points"></i>` : '';
    const body = show.map((r, i) => {
        const tt = ttAttr({
            occhiello: `${r.pos}${r.rank} · ${r.team}`, colore: posCol(r.pos), titolo: r.name,
            grande: { valore: n0(r.pts), etichetta: ' projected pts' },
            righe: [
                ['Range (10th-90th)', `${n0(r.p10)} – ${n0(r.p90)}`],
                ['Per game', n1(r.fpg)],
                r.pos === 'QB' ? ['Share of pass attempts', pc(r.qS)] : ['Targets / carries per game', `${n1(r.tgt)} / ${n1(r.car)}`],
                ['Starter · Top · Bust', `${pc(r.pS)} · ${pc(r.pE)} · ${pc(r.pB)}`],
                ...(r.prev ? [['Last season', `${n1(r.prev.fpg)} pts/game in ${r.prev.gp} games${r.prevRank ? `, ${r.pos}${r.prevRank}` : ''}`]] : []),
                ...(r.act ? [['What happened', `${r.pos}${r.act.rank} · ${n0(r.act.pts)} pts in ${r.act.gp} games`, r.act.rank <= META.line[r.pos] ? 'good' : r.act.rank > META.bust[r.pos] ? 'bad' : null]] : []),
            ],
            linee: r.why.map(w => w.t),
        });
        const act = r.act ? `<i class="da-act" style="left:${scale(r.act.pts)}"></i>` : '';
        return `<div class="da-brow"${tt}>
            <span class="da-who">${logo(r.team)}<b>${esc(r.name)}</b>${posTag(r.pos)}<small>${r.pos}${r.rank}</small></span>
            <span class="da-track">${i === 0 ? line : line}<i class="da-range" style="left:${scale(r.p10)};width:calc(${scale(r.p90)} - ${scale(r.p10)});--pc:${posCol(r.pos)}"></i><i class="da-med" style="left:${scale(r.p50)}"></i><i class="da-mean" style="left:${scale(r.pts)};--pc:${posCol(r.pos)}"></i>${act}</span>
            ${probCell(r.pS, 'good')}${probCell(r.pE, 'good')}${probCell(r.pB, 'bad')}
            <span class="da-num">${hasAdp ? (r.adp != null ? n1(r.adp) : '—') : (r.prevRank ? `${r.pos}${r.prevRank}` : r.rookie ? 'rookie' : '—')}</span>
        </div>`;
    }).join('');
    const more = rows.length > ui.limit ? `<button type="button" class="da-btn da-more" data-board-more>Show ${Math.min(40, rows.length - ui.limit)} more</button>` : '';
    return head + body + more;
}

const probCell = (v, tone) => `<span class="da-prob da-prob--${tone}" style="--v:${Math.round((v || 0) * 100)}%"><b>${pc(v)}</b></span>`;

/* ─────────────────────────── 4 · chi sale, chi cala ─────────────────────────── */

/** Chi sale e chi scende, PER PARTITA contro per partita: con i totali chi
 *  aveva saltato metà stagione sembrava in ascesa solo perché torna a giocare. */
function movers() {
    const ok = F.players.filter(p => p.prev && p.prev.gp >= 4);
    for (const pos of OFF) {
        const g = ok.filter(p => p.pos === pos);
        [...g].sort((a, b) => b.prev.fpg - a.prev.fpg).forEach((p, i) => { p._pr = i + 1; });
        [...g].sort((a, b) => b.fpg - a.fpg).forEach((p, i) => { p._nr = i + 1; });
    }
    const near = (p, r) => r <= META.line[p.pos] * 2;
    const up = ok.filter(p => near(p, p._nr) && p._pr > p._nr + 1)
        .sort((a, b) => (b._pr / b._nr) - (a._pr / a._nr)).slice(0, 8);
    const down = ok.filter(p => near(p, p._pr) && p._nr > p._pr + 1)
        .sort((a, b) => (b._nr / b._pr) - (a._nr / a._pr)).slice(0, 8);
    return { up, down };
}

function hotBlock() {
    const { up, down } = movers();
    if (!up.length && !down.length) return '';
    const u = up[0], d = down[0];
    const a = `Per game, ${u ? `<b>${esc(u.name)}</b> climbs from ${u.pos}${u._pr} to ${u.pos}${u._nr}` : ''}${u && d ? '; ' : ''}${d ? `<b>${esc(d.name)}</b> slides from ${d.pos}${d._pr} to ${d.pos}${d._nr}` : ''}`;
    const col = (list, cls, title) => `<div class="da-mv ${cls}"><h3>${title}</h3>${list.map(p => `
        <div class="da-mv-r"${ttAttr({ occhiello: `${p.pos} · ${p.team}`, colore: posCol(p.pos), titolo: p.name, linee: p.why.map(w => w.t) })}>
            <div class="da-mv-h">${logo(p.team)}<b>${esc(p.name)}</b>${posTag(p.pos)}<span class="da-mv-rk">${p.pos}${p._pr} → <b>${p.pos}${p._nr}</b> <small>per game</small></span></div>
            <ul>${p.why.slice(0, 3).map(w => `<li class="${w.s > 0 ? 'up' : w.s < 0 ? 'down' : ''}">${esc(w.t)}</li>`).join('')}</ul>
        </div>`).join('')}</div>`;
    return blk('da-hot', 'Who is rising, who is falling', a,
        `${slopeChart([...up.slice(0, 5), ...down.slice(0, 5)])}<div class="da-mv-grid">${col(up, 'is-up', 'Rising')}${col(down, 'is-down', 'Falling')}</div>`,
        'Last season\'s rank in points per game at the position (4+ games) against the projected one, among players who start or nearly start in this league. Points per game on the slope chart; the reasons are the model\'s own inputs: share of the team\'s targets or carries, volume, efficiency that does not usually repeat, games, career stage.');
}

function slopeChart(list) {
    if (!list.length) return '';
    const W = Math.min(720, Math.max(320, (document.getElementById('draftanalysis-content')?.clientWidth || 700))), H = 360;
    const narrow = W < 520;
    const M = narrow ? { l: 96, r: 96, t: 28, b: 16 } : { l: 150, r: 150, t: 28, b: 16 };
    const nm = (n) => (narrow ? String(n).split(' ').slice(1).join(' ') || n : shortName(n));
    const vals = list.flatMap(p => [p.prev.fpg, p.fpg]);
    const lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
    const y = (v) => M.t + (hi - v) / (hi - lo) * (H - M.t - M.b);
    const xa = M.l, xb = W - M.r;
    let g = `<text class="da-axis" x="${xa}" y="14" text-anchor="middle">last season</text><text class="da-axis" x="${xb}" y="14" text-anchor="middle">projected</text>
        <line class="da-grid" x1="${xa}" x2="${xa}" y1="${M.t}" y2="${H - M.b}"/><line class="da-grid" x1="${xb}" x2="${xb}" y1="${M.t}" y2="${H - M.b}"/>`;
    // etichette senza sovrapporsi: si spingono giù se troppo vicine
    const place = (arr) => { const s = [...arr].sort((a, b) => a.y - b.y); for (let i = 1; i < s.length; i++) if (s[i].y - s[i - 1].y < 14) s[i].y = s[i - 1].y + 14; return arr; };
    const L = place(list.map(p => ({ p, y: y(p.prev.fpg) }))), R = place(list.map(p => ({ p, y: y(p.fpg) })));
    list.forEach((p, i) => {
        const upp = p.fpg >= p.prev.fpg;
        g += `<path d="M${xa},${y(p.prev.fpg)}L${xb},${y(p.fpg)}" class="da-slope ${upp ? 'is-up' : 'is-down'}"/>
            <circle cx="${xa}" cy="${y(p.prev.fpg)}" r="4" fill="${posCol(p.pos)}"/><circle cx="${xb}" cy="${y(p.fpg)}" r="4" fill="${posCol(p.pos)}"><title>${esc(p.name)} — ${n1(p.prev.fpg)} → ${n1(p.fpg)} pts/game</title></circle>
            <text class="da-lab" x="${xa - 8}" y="${L[i].y + 4}" text-anchor="end">${esc(nm(p.name))} ${n1(p.prev.fpg)}</text>
            <text class="da-lab" x="${xb + 8}" y="${R[i].y + 4}">${n1(p.fpg)} ${esc(nm(p.name))}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="da-svg da-slope-svg" preserveAspectRatio="xMidYMid meet">${g}</svg>`;
}

/* ─────────────────────────── 5 · squadra per squadra ─────────────────────────── */

const DIVS = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];

function teamsBlock() {
    const T = F.teams;
    const vac = Object.entries(T).sort((a, b) => (b[1].vacated?.tShare || 0) - (a[1].vacated?.tShare || 0))[0];
    const vol = Object.entries(T).sort((a, b) => b[1].tgtPg - a[1].tgtPg)[0];
    const a = vac && vac[1].vacated.tShare >= 0.15
        ? `<b>${esc(NFL_TEAMS[vac[0]]?.name || vac[0])}</b> have the most targets up for grabs: ${pc(vac[1].vacated.tShare)} of last season's left with players who are gone`
        : `<b>${esc(NFL_TEAMS[vol[0]]?.name || vol[0])}</b> project the most targets a game (${n1(vol[1].tgtPg)}); departures arrive with free agency`;
    const picker = DIVS.map(d => `<div class="da-div"><small>${d}</small><div>${Object.entries(NFL_TEAMS).filter(([, t]) => t.division === d).map(([k]) =>
        `<button type="button" class="da-tm${k === ui.team ? ' active' : ''}" data-team="${k}" title="${esc(NFL_TEAMS[k].name)}">${logo(k, 'da-tm-logo')}<span>${k}</span></button>`).join('')}</div></div>`).join('');
    return blk('da-teams', 'Team by team', a,
        `<div class="da-picker">${picker}</div><div class="da-team" data-team-card>${teamCard()}</div>`,
        `Built the way Mike Clay builds his team-by-team guide for ESPN, top-down: the team's targets and carries a game (last season's, pulled toward the league average), then each player's share of them (last two seasons, pulled toward the mean, with rookies starting from what rookies of their draft range get), then points per opportunity. Shares on a team add up: if one goes up, the others go down. <b>Move the sliders</b> to try your own version: every number recomputes with the model's own slopes.`);
}

/** La risorsa su cui si muove il cursore di un giocatore. */
const sliderKey = (p) => (p.pos === 'QB' ? 'qS' : p.pos === 'RB' ? 'rS' : 'tS');

function teamCard() {
    const t = ui.team;
    const T = F.teams[t];
    if (!T) return '';
    const W = whatIf(F, t, ui.adj);
    const rows = W.rows.filter(r => r.pts >= 10 || r[sliderKey(r)] >= 0.03).sort((a, b) => OFF.indexOf(a.pos) - OFF.indexOf(b.pos) || b.pts - a.pts);
    const id = NFL_TEAMS[t] || {};
    const kpi = (l, v, sub) => `<div class="da-kpi"><small>${l}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    const delta = (a, b) => (a == null || b == null ? '' : `${a >= b ? '+' : ''}${n1(a - b)} vs last season`);
    const people = (list, f) => (list?.length ? list.map(f).join(', ') : '—');
    return `<header class="da-team-h" style="--tc:${id.color || '#666'}">${logo(t, 'da-team-logo')}<div><h3>${esc(id.name || t)}</h3><small>${esc(id.division || '')}</small></div>
            <button type="button" class="da-btn" data-reset${hasAdj() ? '' : ' hidden'}>Reset to the model</button></header>
        <div class="da-kpis">
            ${kpi('Targets / game', `<span data-k="tgt">${n1(W.tgtPg)}</span>`, delta(T.tgtPg, T.prevTgtPg))}
            ${kpi('Carries / game', `<span data-k="car">${n1(W.carPg)}</span>`, delta(T.carPg, T.prevCarPg))}
            ${kpi('Pass rate', pc(T.passRate), T.proe != null ? `${T.proe > 0 ? '+' : ''}${n1(T.proe)} pts over expected` : '')}
            ${kpi('Offense EPA / play', T.offEpa != null ? T.offEpa.toFixed(3) : '—', 'last season')}
            ${kpi('Vacated targets', pc(T.vacated?.tShare), `carries ${pc(T.vacated?.rShare)}`)}
        </div>
        <div class="da-team-moves">
            <p><b>Gone</b> ${people(T.gone, g => `${esc(g.name)} <small>${g.pos} · ${pc(g.t || g.c)}</small>`)}</p>
            <p><b>Arrived</b> ${people(T.arrived, g => `${esc(g.name)} <small>${g.pos} from ${g.from}</small>`)}</p>
            <p><b>Rookies</b> ${people(T.rookies, g => `${esc(g.name)} <small>${g.pos} · pick ${g.pick}</small>`)}</p>
        </div>
        <div class="da-pies">${pieBar(W.rows, 'tS', 'Target share')}${pieBar(W.rows, 'rS', 'Carry share')}</div>
        <div class="da-vol">
            ${volBar('tgtPg', 'Team targets a game', W.tgtPg, T.tgtPg, 24, 44)}
            ${volBar('carPg', 'Team carries a game', W.carPg, T.carPg, 18, 36)}
        </div>
        <p class="da-eb-help">Click or drag any bar to change it — the thin mark is the model's value. Double-click a bar (or press Delete) to put it back. On the stacked bars above, drag the line between two players to move volume from one to the other.</p>
        <div class="da-ttable" role="table">
            <div class="da-trow da-trow--h"><span>Player</span><span>Share of the team</span><span>Tgt/g</span><span>Car/g</span><span>Pts/g</span><span>Pts</span><span>Rank</span><span>Starter</span></div>
            ${rows.map(r => teamRow(r)).join('')}
        </div>`;
}

/** Fondo scala della barra di una quota: uguale per tutti quelli della stessa
 *  risorsa, così due barre di bersagli si confrontano a occhio. */
const SHARE_MAX = { tS: 0.45, rS: 0.8, qS: 1 };
const SHARE_LABEL = { tS: 'of the targets', rS: 'of the carries', qS: 'of the pass attempts' };

const hasAdj = () => ui.adj.tgtPg != null || ui.adj.carPg != null
    || Object.values(ui.adj.shares || {}).some(o => Object.keys(o).length);

function teamRow(r) {
    const k = sliderKey(r);
    const base = F.players.find(p => p.id === r.id);
    const moved = ui.adj.shares?.[r.id]?.[k] != null;
    return `<div class="da-trow${moved ? ' is-moved' : ''}" data-row="${r.id}"${ttAttr({ occhiello: `${r.pos} · ${r.team}`, colore: posCol(r.pos), titolo: r.name, linee: (base?.why || []).map(w => w.t) })}>
        <span class="da-who">${posTag(r.pos)}<b>${esc(r.name)}</b></span>
        ${editBar({ kind: 'share', id: r.id, k, value: r[k] || 0, model: base?.[k] || 0, min: 0, max: SHARE_MAX[k], step: 0.005,
            color: posCol(r.pos), fmt: pc, label: SHARE_LABEL[k], aria: `${r.name}, share ${SHARE_LABEL[k]}` })}
        <span class="da-num" data-c="tgt">${n1(r.tgt)}</span>
        <span class="da-num" data-c="car">${n1(r.car)}</span>
        <span class="da-num" data-c="fpg">${n1(r.fpg)}</span>
        <span class="da-num da-num--b"><span data-c="pts">${n0(r.pts)}</span>${deltaTag(r.pts - (base?.pts ?? r.pts))}</span>
        <span class="da-num" data-c="rank">${r.pos}${r.rank}</span>
        <span class="da-num" data-c="pS">${pc(r.pS)}</span>
    </div>`;
}

const deltaTag = (d) => `<small class="da-delta${d >= 0.5 ? ' up' : d <= -0.5 ? ' down' : ''}" data-c="d">${Math.abs(d) >= 0.5 ? `${d > 0 ? '+' : '−'}${n0(Math.abs(d))}` : ''}</small>`;

/**
 * La barra "normale" che si modifica: il riempimento è il valore, la tacca
 * sottile è quello del modello. Clic o trascinamento per cambiarla, frecce da
 * tastiera, doppio clic o Canc per tornare al modello. È un `role="slider"`,
 * non un `<input type="range">`: il cursore nativo non si vedeva sul fondo
 * scuro e non mostrava né il valore del modello né quanto ci si è spostati.
 */
function editBar({ kind, id = '', k, value, model, min, max, step, color, fmt, label, aria }) {
    const pct = (v) => `${Math.max(0, Math.min(100, (v - min) / (max - min) * 100))}%`;
    return `<span class="da-eb${Math.abs(value - model) > step / 2 ? ' is-moved' : ''}" role="slider" tabindex="0"
        data-eb="${kind}" data-id="${id}" data-k="${k}" data-min="${min}" data-max="${max}" data-step="${step}" data-model="${model}"
        aria-label="${esc(aria)}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" aria-valuetext="${esc(fmt(value))}" style="--pc:${color}">
        <span class="da-eb-track"><i class="da-eb-fill" style="width:${pct(value)}"></i><i class="da-eb-model" style="left:${pct(model)}" title="Model: ${esc(fmt(model))}"></i></span>
        <b class="da-eb-v">${fmt(value)}</b>${label ? `<small>${esc(label)}</small>` : ''}
    </span>`;
}

const volBar = (k, label, v, model, lo, hi) => `<div class="da-vs"><span>${label}</span>
    ${editBar({ kind: 'vol', k, value: v, model, min: lo, max: hi, step: 0.5, color: 'var(--text-primary)', fmt: n1, aria: label })}</div>`;

/** Aggiorna riempimento, numero e stato di una barra senza ridisegnarla. */
function paintBar(el, value) {
    const min = +el.dataset.min, max = +el.dataset.max, step = +el.dataset.step, model = +el.dataset.model;
    const fmt = el.dataset.eb === 'vol' ? n1 : pc;
    el.querySelector('.da-eb-fill').style.width = `${Math.max(0, Math.min(100, (value - min) / (max - min) * 100))}%`;
    el.querySelector('.da-eb-v').textContent = fmt(value);
    el.setAttribute('aria-valuenow', value);
    el.setAttribute('aria-valuetext', fmt(value));
    el.classList.toggle('is-moved', Math.abs(value - model) > step / 2);
}

function pieBar(rows, k, title) {
    const list = rows.filter(r => (r[k] || 0) > 0.005).sort((a, b) => b[k] - a[k]);
    const total = list.reduce((s, r) => s + r[k], 0);
    if (!total) return '';
    // l'ordine resta quello del MODELLO, non dei valori modificati: se no
    // trascinando una maniglia i segmenti si scambierebbero sotto il dito
    const order = (r) => F.players.find(p => p.id === r.id)?.[k] ?? 0;
    const big = [...list].sort((a, b) => order(b) - order(a)).slice(0, 6);
    const bigIds = new Set(big.map(r => r.id));
    const rest = list.filter(r => !bigIds.has(r.id)).reduce((s, r) => s + r[k], 0);
    const what = k === 'tS' ? 'targets' : 'carries';
    const seg = (w, c, lbl, tip, id = '') => `<i style="flex:${w};--pc:${c}" title="${esc(tip)}"${id ? ` data-seg="${id}"` : ''}>${w / total > 0.09 ? `<span>${esc(lbl)}</span>` : ''}</i>`;
    let html = '';
    big.forEach((r, i) => {
        if (i) html += `<b class="da-pie-h" data-l="${big[i - 1].id}" data-r="${r.id}" data-k="${k}" title="Drag to move ${what} between ${esc(big[i - 1].name)} and ${esc(r.name)}"></b>`;
        html += seg(r[k], posCol(r.pos), shortName(r.name), `${r.name} — ${pc(r[k])} of the team's ${what}`, r.id);
    });
    if (rest > 0) html += seg(rest, 'var(--text-muted)', 'Others', `Everyone else — ${pc(rest)}`);
    return `<div class="da-pie" data-pie="${k}"><small>${title}</small><div class="da-pie-bar" data-total="${total}">${html}</div></div>`;
}

function refreshTeam(host) {
    const W = whatIf(F, ui.team, ui.adj);
    const by = new Map(W.rows.map(r => [r.id, r]));
    host.querySelectorAll('[data-row]').forEach(el => {
        const r = by.get(el.dataset.row);
        if (!r) return;
        const k = sliderKey(r);
        const set = (c, v) => { const e = el.querySelector(`[data-c="${c}"]`); if (e) e.textContent = v; };
        set('tgt', n1(r.tgt)); set('car', n1(r.car)); set('fpg', n1(r.fpg)); set('pts', n0(r.pts)); set('rank', `${r.pos}${r.rank}`); set('pS', pc(r.pS));
        const base = F.players.find(p => p.id === r.id);
        el.querySelector('[data-c="d"]').outerHTML = deltaTag(r.pts - (base?.pts ?? r.pts));
        paintBar(el.querySelector('.da-eb'), r[k] || 0);
        el.classList.toggle('is-moved', ui.adj.shares?.[r.id]?.[k] != null);
    });
    for (const k of ['tS', 'rS']) {
        const el = host.querySelector(`[data-pie="${k}"]`);
        if (el) el.outerHTML = pieBar(W.rows, k, k === 'tS' ? 'Target share' : 'Carry share');
    }
    for (const k of ['tgtPg', 'carPg']) {
        const el = host.querySelector(`.da-eb[data-eb="vol"][data-k="${k}"]`);
        if (el) paintBar(el, W[k]);
    }
    host.querySelector('[data-k="tgt"]').textContent = n1(W.tgtPg);
    host.querySelector('[data-k="car"]').textContent = n1(W.carPg);
    const rb = host.querySelector('[data-reset]');
    if (rb) rb.hidden = !hasAdj();
}

/** Scrive una modifica (o la toglie, con `value == null`) e ridisegna i numeri. */
function setAdj(card, kind, k, value, id) {
    if (kind === 'vol') {
        if (value == null) delete ui.adj[k]; else ui.adj[k] = value;
    } else {
        const a = (ui.adj.shares ||= {});
        if (value == null) { if (a[id]) delete a[id][k]; } else (a[id] ||= {})[k] = value;
    }
    refreshTeam(card);
}

/** Barre modificabili e maniglie: puntatore e tastiera, delegati sulla card
 *  (che resta: si ridisegna solo dentro). */
function bindTeamEdit(host) {
    let drag = null;
    let lastDown = { el: null, t: 0 };
    const card = () => host.querySelector('[data-team-card]');
    const snap = (v, el) => {
        const min = +el.dataset.min, max = +el.dataset.max, step = +el.dataset.step;
        return Math.max(min, Math.min(max, Math.round(v / step) * step));
    };
    const fromX = (x) => {
        const t = drag.rect;
        return snap(drag.min + (x - t.left) / t.width * (drag.max - drag.min), drag.el);
    };
    host.addEventListener('pointerdown', (ev) => {
        const eb = ev.target.closest('.da-eb');
        const h = ev.target.closest('.da-pie-h');
        if (!eb && !h) return;
        ev.preventDefault();
        const c = card();
        c.setPointerCapture?.(ev.pointerId);
        c.classList.add('is-dragging');
        if (eb) {
            eb.focus({ preventScroll: true });
            // doppio clic / doppio tocco = torna al modello. Si riconosce qui e
            // non con 'dblclick': con la cattura del puntatore sulla card quel
            // evento arriva alla card e non sa più su quale barra si era
            const t = performance.now();
            const twice = lastDown.el === eb && t - lastDown.t < 350;
            lastDown = twice ? { el: null, t: 0 } : { el: eb, t };
            if (twice) {
                c.classList.remove('is-dragging');
                setAdj(c, eb.dataset.eb, eb.dataset.k, null, eb.dataset.id);
                return;
            }
            drag = { type: 'bar', el: eb, rect: eb.querySelector('.da-eb-track').getBoundingClientRect(), min: +eb.dataset.min, max: +eb.dataset.max };
            setAdj(c, eb.dataset.eb, eb.dataset.k, fromX(ev.clientX), eb.dataset.id);
        } else {
            const bar = h.closest('.da-pie-bar');
            const W = whatIf(F, ui.team, ui.adj);
            const get = (id) => W.rows.find(r => r.id === id)?.[h.dataset.k] || 0;
            drag = { type: 'pie', k: h.dataset.k, l: h.dataset.l, r: h.dataset.r, l0: get(h.dataset.l), r0: get(h.dataset.r),
                x0: ev.clientX, width: bar.getBoundingClientRect().width, total: +bar.dataset.total };
        }
    });
    host.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        const c = card();
        if (drag.type === 'bar') {
            const el = c.querySelector(`.da-eb[data-eb="${drag.el.dataset.eb}"][data-k="${drag.el.dataset.k}"][data-id="${drag.el.dataset.id}"]`) || drag.el;
            drag.el = el;
            setAdj(c, el.dataset.eb, el.dataset.k, fromX(ev.clientX), el.dataset.id);
        } else {
            // la maniglia sposta volume fra i due vicini: la loro somma resta,
            // quindi gli altri giocatori della squadra non si muovono
            const d = (ev.clientX - drag.x0) / drag.width * drag.total;
            const sum = drag.l0 + drag.r0;
            const l = Math.max(0, Math.min(sum, Math.round((drag.l0 + d) / 0.005) * 0.005));
            const a = (ui.adj.shares ||= {});
            (a[drag.l] ||= {})[drag.k] = l;
            (a[drag.r] ||= {})[drag.k] = sum - l;
            refreshTeam(c);
        }
    });
    const end = () => { if (drag) { drag = null; card()?.classList.remove('is-dragging'); } };
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
    host.addEventListener('keydown', (ev) => {
        const eb = ev.target.closest?.('.da-eb');
        if (!eb) return;
        const step = +eb.dataset.step, now = +eb.getAttribute('aria-valuenow');
        const big = ev.shiftKey ? 10 : 1;
        let v = null;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') v = now + step * big;
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') v = now - step * big;
        else if (ev.key === 'PageUp') v = now + step * 10;
        else if (ev.key === 'PageDown') v = now - step * 10;
        else if (ev.key === 'Home') v = +eb.dataset.min;
        else if (ev.key === 'End') v = +eb.dataset.max;
        else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); setAdj(card(), eb.dataset.eb, eb.dataset.k, null, eb.dataset.id); return; }
        else return;
        ev.preventDefault();
        setAdj(card(), eb.dataset.eb, eb.dataset.k, snap(v, eb), eb.dataset.id);
    });
}

/* ─────────────────────────────── 6 · rischio ─────────────────────────────── */

function riskBlock() {
    const pool = F.players.filter(p => p.rank <= META.line[p.pos] * 3).sort((a, b) => b.pts - a.pts);
    const safe = pool.filter(p => p.rank <= META.line[p.pos]).sort((a, b) => a.pB - b.pB)[0];
    const lotto = pool.filter(p => p.rank > META.line[p.pos]).sort((a, b) => b.pE - a.pE)[0];
    const a = `${safe ? `<b>${esc(safe.name)}</b> has the lowest chance of busting among projected starters (${pc(safe.pB)})` : ''}${lotto ? `; the best lottery ticket outside the starting line is <b>${esc(lotto.name)}</b>, ${pc(lotto.pE)} to finish top of his position` : ''}`;
    return blk('da-risk', 'Where is the risk, and where is the upside?', a,
        `<div class="da-risk" data-risk></div>${legendPos(OFF)}`,
        'Each dot is a player projected inside three times the starting line. Right = more likely to bust, up = more likely to finish top of the position. In a four-team league the bench is replaceable from the waiver, so the late picks belong in the upper half of this chart, wherever they sit left to right.');
}

function riskChart() {
    const host = document.querySelector('[data-risk]');
    if (!host) return;
    const pts = F.players.filter(p => p.rank <= META.line[p.pos] * 3);
    const W = Math.max(320, host.clientWidth || 700), H = Math.min(520, Math.max(340, W * 0.62)), M = { l: 46, r: 20, t: 18, b: 40 };
    const my = Math.min(1, Math.max(...pts.map(p => p.pE)) * 1.1);
    const x = (v) => M.l + v * (W - M.l - M.r), y = (v) => H - M.b - v / my * (H - M.t - M.b);
    let g = '';
    for (const t of [0, 0.25, 0.5, 0.75, 1]) g += `<line class="da-grid" x1="${x(t)}" x2="${x(t)}" y1="${M.t}" y2="${H - M.b}"/><text class="da-tick" x="${x(t)}" y="${H - M.b + 16}" text-anchor="middle">${t * 100}%</text>`;
    for (let t = 0; t <= my + 1e-9; t += 0.1) g += `<line class="da-grid" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="da-tick" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`;
    g += `<text class="da-quad" x="${x(0.02)}" y="${y(my) + 16}">Safe stars</text><text class="da-quad" x="${x(0.98)}" y="${y(my) + 16}" text-anchor="end">Boom or bust</text>
        <text class="da-quad" x="${x(0.02)}" y="${H - M.b - 8}">Floor plays</text><text class="da-quad" x="${x(0.98)}" y="${H - M.b - 8}" text-anchor="end">Avoid at cost</text>`;
    const label = new Set([...pts].sort((a, b) => b.pE - a.pE).slice(0, 6).map(p => p.id));
    [...pts].sort((a, b) => b.pts - a.pts).slice(0, 4).forEach(p => label.add(p.id));
    for (const p of pts) {
        const r = 3 + Math.sqrt(Math.max(0, p.pts)) / 4;
        g += `<circle cx="${x(p.pB)}" cy="${y(p.pE)}" r="${r.toFixed(1)}" fill="${posCol(p.pos)}" class="da-pt da-pt--ring"${ttAttr({ occhiello: `${p.pos}${p.rank} · ${p.team}`, colore: posCol(p.pos), titolo: p.name, righe: [['Projected', `${n0(p.pts)} pts`], ['Top / Bust', `${pc(p.pE)} / ${pc(p.pB)}`]], linee: p.why.map(w => w.t) })}/>`;
    }
    // etichette senza scontri: se una cade troppo vicina a una già messa, salta
    const placed = [];
    for (const p of [...pts].filter(q => label.has(q.id)).sort((a, b) => b.pE - a.pE)) {
        const lx = x(p.pB) + 9, ly = y(p.pE) + 4;
        if (placed.some(([a, b]) => Math.abs(a - lx) < 110 && Math.abs(b - ly) < 13)) continue;
        placed.push([lx, ly]);
        g += `<text class="da-lab" x="${lx}" y="${ly}">${esc(shortName(p.name))}</text>`;
    }
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="da-svg">${g}
        <text class="da-axis" x="${W - M.r}" y="${H - 4}" text-anchor="end">chance of a bust →</text>
        <text class="da-axis" x="${M.l}" y="${M.t - 4}">chance of finishing top of the position ↑ · dot size = projected points</text></svg>`;
}

/* ─────────────────────────────── 7 · simulatore ─────────────────────────────── */

function simBlock() {
    const { hasAdp } = marketOrder(F);
    return blk('da-sim', 'Who will still be there at my pick?',
        'Play the draft three hundred times from your slot and see who reaches you',
        `<div class="da-sim-ctl">
            <div><small>Your slot</small><div class="da-bar-row">${[1, 2, 3, 4].map(s => `<button type="button" class="year-pill${s === ui.slot ? ' active' : ''}" data-slot="${s}">${s}</button>`).join('')}</div></div>
            <div><small>Your approach</small><div class="da-bar-row">${Object.entries(STRATEGIES).map(([k, s]) => `<button type="button" class="year-pill${k === ui.strategy ? ' active' : ''}" data-strat="${k}" title="${esc(s.hint)}">${s.label}</button>`).join('')}</div></div>
            <button type="button" class="da-btn da-btn--go" data-run>Run 300 drafts</button>
        </div>
        <div data-sim-out><p class="da-sim-wait">Your picks: ${myPicks(ui.slot).join(', ')}.</p></div>`,
        `The three other teams pick the way this league's drafters really do — the market order (${hasAdp ? 'consensus ADP of that summer' : 'until the summer ADP exists, this forecast sorted by value over the waiver'}) bent by what each roster still needs, the same opponent model calibrated on the league's 420 real picks that Draft Grades uses. You pick the best value for your roster under the approach you choose. Fourteen rounds of QB/RB/WR/TE: kicker and defense go in the last two, as they should.`);
}

function runSim(host) {
    const out = host.querySelector('[data-sim-out]');
    out.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Drafting 300 times...</p></div>';
    setTimeout(() => {
        const S = simulateDraft(F, { slot: ui.slot, strategy: ui.strategy, sims: 300 });
        // i giocatori che contano: i più scelti da me, più i primi del mercato
        const ids = new Set();
        for (const a of S.at.slice(0, 8)) [...a.chosen].sort((x, y) => y[1] - x[1]).slice(0, 3).forEach(([k]) => ids.add(k));
        const ordered = [...ids].map(k => S.byId.get(k)).sort((a, b) => a.mkt - b.mkt).slice(0, 22);
        const cols = S.at.slice(0, 8);
        const heat = `<div class="da-heat" style="--n:${cols.length}">
            <div class="da-heat-r da-heat-r--h"><span></span>${cols.map(a => `<span>R${a.round}<small>#${a.pick}</small></span>`).join('')}</div>
            ${ordered.map(p => `<div class="da-heat-r"><span class="da-who">${posTag(p.pos)}<b>${esc(shortName(p.name))}</b></span>${cols.map(a => {
                const v = a.avail.get(p.id) || 0, c = a.chosen.get(p.id) || 0;
                return `<span class="da-hc" style="--v:${v.toFixed(2)}" title="${esc(p.name)} at pick ${a.pick} — available ${pc(v)} of the time${c ? `, you took him ${pc(c)}` : ''}">${v >= 0.05 ? pc(v) : ''}${c >= 0.15 ? '<i></i>' : ''}</span>`;
            }).join('')}</div>`).join('')}
        </div>`;
        const plan = S.at.map(a => {
            const top = [...a.chosen].sort((x, y) => y[1] - x[1]).slice(0, 3);
            return `<div class="da-plan-r"><span class="da-plan-rd">R${a.round}<small>#${a.pick}</small></span>${top.map(([k, c]) => {
                const p = S.byId.get(k);
                return `<span class="da-plan-p">${posTag(p.pos)}<b>${esc(shortName(p.name))}</b><small>${pc(c)}</small></span>`;
            }).join('')}</div>`;
        }).join('');
        const first = [...S.at[0].chosen].sort((x, y) => y[1] - x[1])[0];
        const fp = first ? S.byId.get(first[0]) : null;
        out.innerHTML = `<p class="da-sim-a">From slot ${ui.slot}, your first pick is <b>${esc(fp?.name || '—')}</b> ${fp ? pc(first[1]) : ''} of the time, and the lineup you end up with projects <b>${n0(S.lineup)} points</b>.</p>
            <h3 class="da-sub">How likely each target is to reach you</h3>${heat}
            <p class="ls-how">Cell = share of the 300 drafts in which the player was still on the board at that pick; the dot marks the picks where you took him.</p>
            <h3 class="da-sub">What you end up taking, round by round</h3><div class="da-plan">${plan}</div>`;
    }, 30);
}

/* ─────────────────────────────── 8 · track record ─────────────────────────────── */

function recordBlock() {
    const B = META.backtest;
    const pooled = B.pooled;
    const wins = OFF.filter(p => pooled[p].model > pooled[p].adp);
    const beatsNaive = OFF.filter(p => pooled[p].model > pooled[p].naive);
    const a = `The model beats last season's numbers at ${beatsNaive.length === 4 ? 'every position' : beatsNaive.join(', ')}${wins.length ? `, and the market at ${wins.join(', ')}` : ''}; ${wins.length < 4 ? `the summer market still knows more at ${OFF.filter(p => !wins.includes(p)).join(', ')}` : 'it reads the season better than the market everywhere'}`;
    const W = 640, H = 230, M = { l: 40, r: 10, t: 14, b: 34 };
    const series = [['model', 'This model', 'var(--text-primary)'], ['naive', 'Last season', 'color-mix(in srgb, var(--text-primary) 35%, transparent)'], ['adp', 'Market (ADP)', 'var(--accent-amber)']];
    const gw = (W - M.l - M.r) / OFF.length, bw = (gw - 30) / 3;
    const y = (v) => H - M.b - Math.max(0, v) / 0.6 * (H - M.t - M.b);
    let g = '';
    for (const t of [0, 0.2, 0.4, 0.6]) g += `<line class="da-grid" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="da-tick" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t.toFixed(1)}</text>`;
    OFF.forEach((pos, i) => {
        const x0 = M.l + gw * i + 15;
        series.forEach(([k, l, c], j) => {
            const v = pooled[pos][k];
            if (v == null) return;
            g += `<rect x="${x0 + j * bw}" y="${y(v)}" width="${bw - 2}" height="${y(0) - y(v)}" rx="3" fill="${c}"><title>${pos} · ${l} — rank correlation with the real season ${v.toFixed(2)}</title></rect>`;
        });
        g += `<text class="da-tick da-tick--cat" x="${x0 + bw * 1.5}" y="${H - M.b + 18}" text-anchor="middle">${pos}</text>`;
    });
    const bars = `<svg viewBox="0 0 ${W} ${H}" width="100%" class="da-svg da-svg--max" preserveAspectRatio="xMidYMid meet">${g}</svg>
        <div class="da-legend-row">${series.map(([, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;
    const cal = (R, title) => {
        const S = 220, m = 30;
        const z = (v) => m + v * (S - 2 * m);
        let c = `<line class="da-grid da-grid--base" x1="${z(0)}" y1="${S - z(0)}" x2="${z(1)}" y2="${S - z(1)}"/>`;
        for (const t of [0, 0.5, 1]) c += `<text class="da-tick" x="${z(t)}" y="${S - 8}" text-anchor="middle">${t * 100}%</text><text class="da-tick" x="${m - 6}" y="${S - z(t) + 4}" text-anchor="end">${t * 100}%</text>`;
        for (const b of R.bins) c += `<circle cx="${z(b.p)}" cy="${S - z(b.o)}" r="${3 + Math.sqrt(b.n) / 5}" class="da-cal"><title>Said ${pc(b.p)}, happened ${pc(b.o)} — ${b.n} players</title></circle>`;
        return `<div class="da-cal-box"><small>${title}</small><svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" class="da-svg">${c}</svg><em>Brier ${R.brier} vs ${R.brierBase} guessing the base rate</em></div>`;
    };
    return blk('da-record', 'Should you trust it?', a,
        `${bars}<div class="da-cals">${cal(B.starter, 'Chance of finishing as a starter: said vs happened')}${cal(B.bust, 'Chance of a bust: said vs happened')}</div>`,
        `Each season 2019-2025 forecast with parameters fitted on the other seasons only. Bars = Spearman rank correlation between the forecast and the real season points, on the players the summer market ranked inside three times the starting line (the same players for all three methods). "Last season" ranks by last year's points per game. The market is consensus ADP from Fantasy Football Calculator, PPR: it knows camp battles, injuries and news this model never sees. Dots on the diagonal = the percentages mean what they say.`);
}

/* ─────────────────────────────── nota metodo ─────────────────────────────── */

function methodNote() {
    const p = META.params;
    return `<b>How the forecast is built.</b> Top-down, four layers, every parameter fitted on 2016-2025 nflverse data with the league's scoring (full PPR, 4 pts passing TD).
    1) Team volume: targets and carries a game regress about ${Math.round((1 - p.team.tgtPg[1]) * 100)}% and ${Math.round((1 - p.team.carPg[1]) * 100)}% toward the league average.
    2) Shares: last two seasons' share of targets, carries or pass attempts, pulled toward the mean (new team, second-year players and missed games have their own terms); rookies start from the average of rookies drafted in the same range. Shares on a team are then renormalized against the usual total — about half of the volume a departure frees goes to whoever is left (γ ${p.gamma.WR.tShare} for receivers, ${p.gamma.RB.rShare} for carries).
    3) Points per game = value of the projected volume + last two seasons' points per game weighted by games, team offense and career stage: that is how touchdown luck regresses.
    4) Games: barely predictable among players with a role (correlation ≈ 0 in the backtest), so everyone starts from the position average; a quarterback's games are his share of the team's pass attempts.
    Uncertainty is measured on the residuals (spread grows with the projection, rookies wider) and missed games are resampled from history, 4,000 seasons per forecast. The model never sees free agency, depth charts, camp news, coaching changes or the NFL draft before they show up in the rosters; kickers and defenses are not modeled — stream them.`;
}

/* ═════════════════════════════════ eventi ═════════════════════════════════ */

function bind(host) {
    host.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => {
        document.getElementById(b.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));

    // la storia: il grafico cambia quando un passo arriva a metà schermo
    const fig = host.querySelector('[data-fig]'), cap = host.querySelector('[data-figcap]');
    let current = -1;
    const show = (i) => {
        if (i === current) return;
        current = i;
        host.querySelectorAll('.da-step').forEach(s => s.classList.toggle('is-on', Number(s.dataset.step) === i));
        storyFigure(i, fig, cap);
    };
    show(0);
    const io = new IntersectionObserver((ents) => {
        for (const e of ents) if (e.isIntersecting) show(Number(e.target.dataset.step));
    }, { rootMargin: '-45% 0px -45% 0px' });
    host.querySelectorAll('.da-step').forEach(s => io.observe(s));

    drawChart();
    bindDraw(host.querySelector('[data-draw]'));
    riskChart();

    host.addEventListener('click', (ev) => {
        const t = ev.target.closest('button');
        if (!t) return;
        if (t.dataset.drawPos) {
            ui.drawPos = t.dataset.drawPos;
            host.querySelectorAll('[data-draw-pos]').forEach(b => b.classList.toggle('active', b === t));
            const msg = host.querySelector('[data-draw-msg]');
            if (msg && !ui.revealed[ui.drawPos]) msg.textContent = 'Draw the line from year 2 to the end: the rookie season is 100.';
            drawChart();
        } else if (t.hasAttribute('data-reveal')) {
            ui.revealed[ui.drawPos] = true; drawChart();
        } else if (t.dataset.boardPos) {
            ui.pos = t.dataset.boardPos; ui.limit = 40;
            host.querySelectorAll('[data-board-pos]').forEach(b => b.classList.toggle('active', b === t));
            host.querySelector('[data-board]').innerHTML = boardBody();
        } else if (t.hasAttribute('data-board-more')) {
            ui.limit += 40; host.querySelector('[data-board]').innerHTML = boardBody();
        } else if (t.dataset.team) {
            ui.team = t.dataset.team; ui.adj = {};
            host.querySelectorAll('[data-team]').forEach(b => b.classList.toggle('active', b === t));
            host.querySelector('[data-team-card]').innerHTML = teamCard();
        } else if (t.hasAttribute('data-reset')) {
            ui.adj = {}; host.querySelector('[data-team-card]').innerHTML = teamCard();
        } else if (t.dataset.slot) {
            ui.slot = Number(t.dataset.slot);
            host.querySelectorAll('[data-slot]').forEach(b => b.classList.toggle('active', b === t));
            host.querySelector('[data-sim-out]').innerHTML = `<p class="da-sim-wait">Your picks: ${myPicks(ui.slot).join(', ')}.</p>`;
        } else if (t.dataset.strat) {
            ui.strategy = t.dataset.strat;
            host.querySelectorAll('[data-strat]').forEach(b => b.classList.toggle('active', b === t));
        } else if (t.hasAttribute('data-run')) {
            runSim(host);
        }
    });

    bindTeamEdit(host);

    let rt = null;
    const ro = new ResizeObserver(() => {
        clearTimeout(rt);
        rt = setTimeout(() => { if (current >= 0) storyFigure(current, fig, cap); drawChart(); riskChart(); }, 150);
    });
    ro.observe(host.querySelector('.da-page'));
}
