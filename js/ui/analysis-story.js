/**
 * La vista League di Analysis raccontata come una stagione: ogni blocco e'
 * una domanda, la risposta e' una frase calcolata dai dati e sotto c'e' il
 * grafico che la dimostra. Nato nel banco preview-analysis.html (locale).
 *
 * Tabellone squadre x giornate, classifica settimana per settimana (bump),
 * punti fatti/subiti a quadranti, vittorie attese contro vere, distribuzione
 * dei punteggi (ridgeline), quote per ruolo (mekko), forma recente (slope),
 * panchina giornata per giornata, tabellone del draft col senno di poi.
 *
 * Solo regular season e solo giornate giocate, come il resto di Analysis.
 * Le misure si calcolano sulla larghezza vera del contenitore e si rifanno al
 * ridimensionamento: un SVG scalato a viewBox fisso sul telefono avrebbe
 * scritte da cinque pixel.
 */

import { TEAMS } from '../sections/team.js?v=883';
import { TEAM_PALETTE } from '../data/team-config.js?v=538';
import { getSeasonConfig, displayName } from '../data.js?v=597';

const ROLES = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const ROLE_COL = { QB: '#f87171', RB: '#93bbff', WR: '#4ade80', TE: '#fbbf24', K: '#c084fc', DEF: '#94a3b8' };
const SLOTS = [['QB'], ['RB'], ['RB'], ['WR'], ['WR'], ['TE'], ['RB', 'WR', 'TE'], ['K'], ['DEF']];
// Dalla palette e non da TEAMS: team.js arriva in un giro di import circolare
// (team.js -> ... -> analysis.js -> qui) e a quest'ora non e' ancora pronto.
const KEYS = Object.keys(TEAM_PALETTE);
const col = k => TEAM_PALETTE[k]?.bright || '#888';
const nome = k => TEAMS[k]?.name || k;
const logo = k => TEAMS[k]?.logo || '';
const f0 = n => Math.round(n).toLocaleString('en-US');
const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + f1(Math.abs(n));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tt = html => `data-tt="${esc(html)}"`;

/* ============================== conti ============================== */

function conti(model) {
    const cfg = getSeasonConfig(model.year);
    const reg = [];
    for (let w = 1; w <= cfg.regularSeasonWeeks; w++) {
        if (KEYS.some(k => model.teamWeeks[k]?.[w]?.score > 0)) reg.push(w);
    }
    const T = {};
    for (const k of KEYS) T[k] = { key: k, w: 0, l: 0, pf: 0, pa: 0, xw: 0, giornate: {}, ruoli: {}, persi: 0, ottimale: 0 };

    const ptsOf = (n, wk) => model.players.get(n)?.weeks[wk]?.pts || 0;
    const migliore = (names, wk) => {
        const pool = names.map(n => ({ n, pos: model.players.get(n)?.position, p: ptsOf(n, wk) }))
            .sort((a, b) => b.p - a.p);
        const usati = new Set(); let s = 0;
        for (const el of SLOTS) {
            const b = pool.find(x => !usati.has(x.n) && el.includes(x.pos));
            if (b) { usati.add(b.n); s += b.p; }
        }
        return s;
    };

    for (const wk of reg) {
        const sq = KEYS.map(k => ({ k, tw: model.teamWeeks[k]?.[wk] })).filter(x => x.tw);
        for (const { k, tw } of sq) {
            const t = T[k];
            let battuti = 0;
            for (const a of sq) if (a.k !== k) battuti += tw.score > a.tw.score ? 1 : tw.score === a.tw.score ? 0.5 : 0;
            const opp = tw.opp ? model.teamWeeks[tw.opp]?.[wk] : null;
            const esito = opp ? (tw.score > opp.score ? 'W' : tw.score < opp.score ? 'L' : 'T') : null;
            if (esito === 'W') t.w++; else if (esito === 'L') t.l++;
            t.pf += tw.score; t.pa += opp?.score || 0;
            t.xw += battuti / (sq.length - 1);
            const ott = migliore([...tw.starters, ...tw.bench], wk);
            t.giornate[wk] = { score: tw.score, opp: tw.opp, oppScore: opp?.score, esito, battuti, ott, persi: Math.max(0, ott - tw.score) };
            t.persi += Math.max(0, ott - tw.score); t.ottimale += ott;
            for (const n of tw.starters) {
                const pos = model.players.get(n)?.position;
                if (ROLES.includes(pos)) t.ruoli[pos] = (t.ruoli[pos] || 0) + ptsOf(n, wk);
            }
        }
    }
    // playoff e Super Bowl: solo per la griglia
    const extra = [];
    for (let w = cfg.regularSeasonWeeks + 1; w <= cfg.superBowlWeek; w++) extra.push(w);
    for (const w of extra) for (const k of KEYS) {
        const tw = model.teamWeeks[k]?.[w];
        if (!tw || !(tw.score > 0)) continue;
        const opp = tw.opp ? model.teamWeeks[tw.opp]?.[w] : null;
        T[k].giornate[w] = { score: tw.score, opp: tw.opp, oppScore: opp?.score, esito: opp ? (tw.score > opp.score ? 'W' : 'L') : null, battuti: null, po: true };
    }
    const ordine = [...KEYS].sort((a, b) => T[b].w - T[a].w || T[b].pf - T[a].pf);

    // classifica settimana per settimana (bump)
    const bump = [];
    const acc = Object.fromEntries(KEYS.map(k => [k, { w: 0, pf: 0 }]));
    for (const wk of reg) {
        for (const k of KEYS) {
            const g = T[k].giornate[wk];
            if (!g) continue;
            if (g.esito === 'W') acc[k].w++;
            acc[k].pf += g.score;
        }
        const r = [...KEYS].sort((a, b) => acc[b].w - acc[a].w || acc[b].pf - acc[a].pf);
        bump.push({ wk, rank: Object.fromEntries(r.map((k, i) => [k, i + 1])), rec: Object.fromEntries(KEYS.map(k => [k, { ...acc[k] }])) });
    }
    return { cfg, reg, extra, T, ordine, bump };
}

/* ============================== 1. season grid ============================== */

function seasonGrid(c) {
    const cols = [...c.reg, ...c.extra];
    const tpl = `auto repeat(${cols.length}, minmax(38px, 1fr)) auto`;
    let h = `<div class="sg" style="grid-template-columns:${tpl}"><div></div>`;
    for (const w of cols) {
        const po = w > c.cfg.regularSeasonWeeks;
        const lab = w === c.cfg.superBowlWeek ? 'SB' : po ? 'PO' : 'W' + w;
        h += `<div class="ls-sg-h ${po ? 'ls-sg-h--po' : ''}">${lab}</div>`;
    }
    h += '<div></div>';
    for (const k of c.ordine) {
        const t = c.T[k];
        h += `<div class="ls-sg-team"><img src="${logo(k)}" alt=""><div><b>${nome(k)}</b><small>${f1(t.pf / (c.reg.length || 1))} a week</small></div></div>`;
        for (const w of cols) {
            const g = t.giornate[w];
            if (!g) { h += `<div class="ls-sg-c ls-sg-c--empty"></div>`; continue; }
            const a = g.po ? 55 : 14 + (g.battuti / 3) * 76;
            const ink = a > 60 && ['lasers'].includes(k) ? '#111' : '';
            const vs = g.opp ? `vs ${nome(g.opp)} ${f1(g.oppScore)}` : '';
            const tip = `<b>${nome(k)} · ${w === c.cfg.superBowlWeek ? 'Super Bowl' : g.po ? 'Playoffs' : 'Week ' + w}</b><br>${f1(g.score)} ${vs}<br>` +
                (g.battuti != null ? `Beat ${g.battuti} of 3 teams this week` : '') +
                (g.persi ? `<br>${f1(g.persi)} left on the bench` : '');
            h += `<div class="ls-sg-c ${g.po ? 'ls-sg-c--po' : ''}" style="--c:${col(k)};--a:${a}%;${ink ? `--ink:${ink}` : ''}" ${tt(tip)}>${Math.round(g.score)}<i class="${g.esito === 'W' ? 'w' : 'l'}"></i></div>`;
        }
        h += `<div class="ls-sg-rec">${t.w}–${t.l}<small>all-play ${f1(t.xw)}–${f1(c.reg.length - t.xw)}</small></div>`;
    }
    h += '</div>';
    return `<div class="ls-sg-wrap">${h}</div>
        <div class="ls-sg-key">
            <span><span class="ls-sg-ramp">${[14, 39, 65, 90].map(a => `<em style="--a:${a}%"></em>`).join('')}</span> beat 0 → 3 teams</span>
            <span><em style="width:14px;height:3px;border-radius:2px;background:var(--accent-green)"></em> win</span>
            <span><em style="width:14px;height:12px;border-radius:3px;box-shadow:inset 0 0 0 1.5px var(--accent-amber)"></em> playoffs</span>
        </div>
        <p class="ls-how">The brighter the tile, the more teams that score would have beaten that week. The green tick is a win in the real schedule, so a bright tile without it is a loss that should have been a win.</p>
`;
}

/* ============================== 2. bump chart ============================== */

function bumpChart(c, W) {
    const n = c.bump.length;
    if (n < 2) return '';
    const L = 8, R = W < 600 ? 120 : 190, T0 = 26, H = 250, B = 26;
    const x = i => L + (i * (W - L - R)) / (n - 1);
    const y = r => T0 + ((r - 1) * (H - T0 - B)) / 3;
    let s = '';
    for (let r = 1; r <= 4; r++) s += `<text x="${L - 2}" y="${y(r) + 4}" text-anchor="end" font-size="11" class="t-muted"></text>`;
    c.bump.forEach((b, i) => {
        if (W >= 600 || i % 3 === 0 || (i === n - 1 && i % 3 >= 2)) s += `<text x="${x(i)}" y="${H}" text-anchor="middle" font-size="11" class="t-muted">W${b.wk}</text>`;
    });
    for (const k of c.ordine) {
        const pts = c.bump.map((b, i) => [x(i), y(b.rank[k])]);
        let d = `M${pts[0][0]},${pts[0][1]}`;
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2;
            d += ` C${m},${y0} ${m},${y1} ${x1},${y1}`;
        }
        s += `<path d="${d}" fill="none" stroke="${col(k)}" stroke-width="${W < 600 ? 5 : 8}" stroke-linecap="round" opacity=".92"/>`;
        c.bump.forEach((b, i) => {
            const r = b.rec[k];
            s += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${W < 600 ? 7 : 10}" fill="${col(k)}" stroke="var(--bg-primary)" stroke-width="2.5" class="ls-hit"
                ${tt(`<b>${nome(k)} · Week ${b.wk}</b><br>${b.rank[k]}${['st', 'nd', 'rd', 'th'][b.rank[k] - 1]} · ${r.w}–${i + 1 - r.w} ·${f0(r.pf)} pts`)}/>`;
            if (W >= 600) s += `<text x="${pts[i][0]}" y="${pts[i][1] + 3.5}" text-anchor="middle" font-size="10" font-weight="800" style="fill:${k === 'lasers' ? '#111' : '#fff'};pointer-events:none">${r.w}</text>`;
        });
        const [xe, ye] = pts[pts.length - 1];
        const last = c.bump[n - 1].rec[k];
        s += `<image href="${logo(k)}" x="${xe + 16}" y="${ye - 13}" width="26" height="26"/>
              <text x="${xe + 48}" y="${ye - 1}" font-size="13" class="t-strong">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>
              <text x="${xe + 48}" y="${ye + 13}" font-size="11" class="t-muted">${last.w}–${c.bump.length - last.w}</text>`;
    }
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H + 6}" width="${W}" height="${H + 6}">${s}</svg>`;
}

/* ============================== 3. PF / PA quadrant ============================== */

function quadrant(c, W) {
    const H = Math.min(420, Math.max(300, W * 0.72));
    const P = { l: 46, r: 20, t: 20, b: 40 };
    const pf = KEYS.map(k => c.T[k].pf), pa = KEYS.map(k => c.T[k].pa);
    const lo = Math.min(...pf, ...pa), hi = Math.max(...pf, ...pa);
    const pad = (hi - lo) * 0.18 + 20;
    const a = lo - pad, b = hi + pad;
    const x = v => P.l + ((v - a) / (b - a)) * (W - P.l - P.r);
    const y = v => P.t + ((v - a) / (b - a)) * (H - P.t - P.b);   // PA: in alto = POCO subito
    const mx = pf.reduce((s, v) => s + v, 0) / pf.length;
    let s = '';
    const quad = [
        [x(mx), P.t, W - P.r - x(mx), y(mx) - P.t, 'Dominant', 'end', W - P.r - 8, P.t + 16],
        [P.l, P.t, x(mx) - P.l, y(mx) - P.t, 'Lucky', 'start', P.l + 8, P.t + 16],
        [x(mx), y(mx), W - P.r - x(mx), H - P.b - y(mx), 'Unlucky', 'end', W - P.r - 8, H - P.b - 8],
        [P.l, y(mx), x(mx) - P.l, H - P.b - y(mx), 'Struggling', 'start', P.l + 8, H - P.b - 8],
    ];
    for (const [qx, qy, qw, qh, lab, an, tx, ty] of quad) {
        s += `<rect x="${qx}" y="${qy}" width="${qw}" height="${qh}" fill="color-mix(in srgb, var(--text-primary) ${lab === 'Dominant' ? 5 : lab === 'Struggling' ? 1.5 : 3}%, transparent)"/>`;
        s += `<text x="${tx}" y="${ty}" text-anchor="${an}" font-size="12" font-weight="700" class="t-muted" letter-spacing=".02em">${lab}</text>`;
    }
    // diagonale: punti fatti = punti subiti
    s += `<line x1="${x(a)}" y1="${y(a)}" x2="${x(b)}" y2="${y(b)}" class="ls-axis-l" stroke-dasharray="3 5"/>`;
    s += `<text x="${W - P.r}" y="${H - 10}" text-anchor="end" font-size="11" class="t-muted">Points for →</text>`;
    s += `<text x="${P.l}" y="${H - 10}" font-size="11" class="t-muted">↑ Fewer points against</text>`;
    for (const k of KEYS) {
        const t = c.T[k], cx = x(t.pf), cy = y(t.pa), r = W < 600 ? 17 : 22;
        s += `<circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="color-mix(in srgb, ${col(k)} 22%, transparent)" stroke="${col(k)}" stroke-width="2" class="ls-hit"
              ${tt(`<b>${nome(k)}</b> · ${t.w}–${t.l}<br>${f0(t.pf)} for · ${f0(t.pa)} against<br>Balance ${t.pf - t.pa >= 0 ? '+' : '−'}${f0(Math.abs(t.pf - t.pa))}`)}/>
              <image href="${logo(k)}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" style="pointer-events:none"/>
              <text x="${cx}" y="${cy + r + 20}" text-anchor="middle" font-size="12" class="t-strong">${t.w}–${t.l}</text>`;
    }
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 4. ridgeline ============================== */

function ridgeline(c, W) {
    const tutti = KEYS.flatMap(k => c.reg.map(w => c.T[k].giornate[w]?.score).filter(v => v != null));
    if (tutti.length < 4) return '';
    const lo = Math.floor((Math.min(...tutti) - 15) / 20) * 20, hi = Math.ceil((Math.max(...tutti) + 15) / 20) * 20;
    const P = { l: W < 600 ? 90 : 140, r: 14 }, row = 58, H = c.ordine.length * row + 70;
    const x = v => P.l + ((v - lo) / (hi - lo)) * (W - P.l - P.r);
    let s = '';
    for (let v = lo; v <= hi; v += 20) {
        s += `<line x1="${x(v)}" x2="${x(v)}" y1="10" y2="${H - 26}" class="ls-grid-l"/>
              <text x="${x(v)}" y="${H - 8}" text-anchor="middle" font-size="11" class="t-muted">${v}</text>`;
    }
    const dens = (v, t, bw) => { let d = 0; for (const z of v) d += Math.exp(-0.5 * ((t - z) / bw) ** 2); return d / (v.length * bw * Math.sqrt(2 * Math.PI)); };
    let maxD = 0;
    for (const k of c.ordine) {
        const v = c.reg.map(w => c.T[k].giornate[w]?.score).filter(z => z != null);
        const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 10;
        const bw = Math.max(6, 1.06 * sd * v.length ** -0.2);
        for (let t = lo; t <= hi; t += 1) maxD = Math.max(maxD, dens(v, t, bw));
    }
    c.ordine.forEach((k, i) => {
        const v = c.reg.map(w => c.T[k].giornate[w]?.score).filter(z => z != null);
        const n = v.length, m = v.reduce((a, b) => a + b, 0) / n;
        const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / n) || 10;
        const bw = Math.max(6, 1.06 * sd * n ** -0.2);
        const base = 28 + (i + 1) * row;
        const kde = [];
        for (let t = lo; t <= hi; t += (hi - lo) / 160) kde.push([t, dens(v, t, bw)]);
        const py = d => base - (d / maxD) * (row * 1.25);
        const line = kde.map(([t, d], j) => `${j ? 'L' : 'M'}${x(t).toFixed(1)},${py(d).toFixed(1)}`).join(' ');
        s += `<path d="${line} L${x(hi)},${base} L${x(lo)},${base} Z" fill="color-mix(in srgb, ${col(k)} 30%, var(--bg-primary))" stroke="${col(k)}" stroke-width="2" stroke-linejoin="round"/>`;
        for (const z of v) s += `<line x1="${x(z)}" x2="${x(z)}" y1="${base}" y2="${base + 7}" stroke="${col(k)}" stroke-width="2" stroke-linecap="round"/>`;
        const pm = py(dens(v, m, bw));
        s += `<line x1="${x(m)}" x2="${x(m)}" y1="${pm}" y2="${base}" stroke="var(--text-primary)" stroke-width="1.5" stroke-dasharray="2 3"/>
              <text x="${x(m) + 6}" y="${base - 6}" font-size="11" class="t-strong">${f1(m)}</text>`;
        s += `<image href="${logo(k)}" x="4" y="${base - 30}" width="24" height="24"/>
              <text x="34" y="${base - 18}" font-size="13" class="t-strong">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>
              <text x="34" y="${base - 3}" font-size="11" class="t-muted">± ${f1(sd)}</text>`;
        s += `<rect x="${P.l}" y="${base - row}" width="${W - P.l - P.r}" height="${row + 8}" fill="transparent" class="ls-hit"
              ${tt(`<b>${nome(k)}</b><br>Average ${f1(m)} · spread ±${f1(sd)}<br>Best ${f1(Math.max(...v))} · worst ${f1(Math.min(...v))}`)}/>`;
    });
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 5. luck arrows ============================== */

function luckArrows(c, W) {
    const g = c.reg.length;
    const P = { l: W < 600 ? 96 : 150, r: 90 }, row = 50, H = KEYS.length * row + 40;
    const x = v => P.l + (v / g) * (W - P.l - P.r);
    let s = `<defs>${KEYS.map(k => `<marker id="ah-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col(k)}"/></marker>`).join('')}</defs>`;
    for (let v = 0; v <= g; v += g > 10 ? 2 : 1) {
        s += `<line x1="${x(v)}" x2="${x(v)}" y1="6" y2="${H - 24}" class="ls-grid-l"/>
              <text x="${x(v)}" y="${H - 6}" text-anchor="middle" font-size="11" class="t-muted">${v}</text>`;
    }
    const ord = [...KEYS].sort((a, b) => (c.T[b].w - c.T[b].xw) - (c.T[a].w - c.T[a].xw));
    ord.forEach((k, i) => {
        const t = c.T[k], cy = 22 + i * row, d = t.w - t.xw;
        const x1 = x(t.xw), x2 = x(t.w);
        s += `<image href="${logo(k)}" x="4" y="${cy - 12}" width="24" height="24"/>
              <text x="34" y="${cy + 4}" font-size="13" class="t-strong">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>`;
        s += `<circle cx="${x1}" cy="${cy}" r="6" fill="var(--bg-primary)" stroke="${col(k)}" stroke-width="2"/>`;
        if (Math.abs(x2 - x1) > 10) s += `<line x1="${x1 + (x2 > x1 ? 7 : -7)}" y1="${cy}" x2="${x2 + (x2 > x1 ? -4 : 4)}" y2="${cy}" stroke="${col(k)}" stroke-width="3" marker-end="url(#ah-${k})"/>`;
        s += `<circle cx="${x2}" cy="${cy}" r="${Math.abs(x2 - x1) > 10 ? 0 : 6}" fill="${col(k)}"/>`;
        s += `<text x="${W - P.r + 12}" y="${cy + 4}" font-size="13" font-weight="700" style="fill:${Math.abs(d) < 0.75 ? 'var(--text-muted)' : 'var(--text-primary)'}">${sgn(d)}</text>
              <text x="${W - P.r + 52}" y="${cy + 4}" font-size="11" class="t-muted">${Math.abs(d) < 0.75 ? 'fair' : d > 0 ? 'lucky' : 'unlucky'}</text>`;
        s += `<rect x="${P.l}" y="${cy - row / 2}" width="${W - P.l - P.r}" height="${row}" fill="transparent" class="ls-hit"
              ${tt(`<b>${nome(k)}</b><br>Expected ${f1(t.xw)} wins from the scores<br>Actual ${t.w} wins<br>${d >= 0 ? 'The schedule gave' : 'The schedule took'} ${f1(Math.abs(d))}`)}/>`;
    });
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 6. mekko ============================== */

function mekko(c, W) {
    const H = 300, P = { t: 8, b: 54 }, gap = 6;
    const tot = Object.fromEntries(KEYS.map(k => [k, ROLES.reduce((s, r) => s + (c.T[k].ruoli[r] || 0), 0)]));
    const somma = KEYS.reduce((s, k) => s + tot[k], 0);
    const lega = Object.fromEntries(ROLES.map(r => [r, KEYS.reduce((s, k) => s + (c.T[k].ruoli[r] || 0), 0) / (somma || 1)]));
    let s = '', x0 = 0;
    const usable = W - gap * (KEYS.length - 1);
    for (const k of c.ordine) {
        const w = (tot[k] / somma) * usable;
        let y0 = P.t;
        for (const r of ROLES) {
            const v = c.T[k].ruoli[r] || 0, q = v / (tot[k] || 1), h = q * (H - P.t - P.b);
            const d = (q - lega[r]) * 100;
            s += `<rect x="${x0}" y="${y0}" width="${w}" height="${Math.max(0, h - 2)}" rx="4" fill="${ROLE_COL[r]}" fill-opacity=".9" class="ls-hit"
                  ${tt(`<b>${nome(k)} · ${r}</b><br>${f0(v)} pts · ${f1(q * 100)}% of the team<br>League share ${f1(lega[r] * 100)}% (${d >= 0 ? '+' : '−'}${f1(Math.abs(d))} pts)`)}/>`;
            if (h > 20 && w > 60) s += `<text x="${x0 + 8}" y="${y0 + 15}" font-size="11" font-weight="700" style="fill:#0b0b0b;pointer-events:none">${r} ${Math.round(q * 100)}%<tspan font-weight="500" dx="5" opacity=".75">${w > 100 && Math.abs(d) >= 1 ? (d > 0 ? '+' : '−') + Math.round(Math.abs(d)) : ''}</tspan></text>`;
            y0 += h;
        }
        s += `<image href="${logo(k)}" x="${x0}" y="${H - P.b + 10}" width="22" height="22"/>
              <text x="${x0 + 28}" y="${H - P.b + 20}" font-size="12.5" class="t-strong">${w < 120 ? nome(k).split(' ')[0] : nome(k)}</text>
              <text x="${x0 + 28}" y="${H - P.b + 34}" font-size="11" class="t-muted">${f0(tot[k])} pts</text>`;
        x0 += w + gap;
    }
    const key = ROLES.map(r => `<span><em style="background:${ROLE_COL[r]}"></em>${r}</span>`).join('');
    return `<div class="ls-mk-key">${key}</div><svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 7. bench waste ============================== */

function benchStrips(c, W) {
    const stretto = W < 600;
    const row = stretto ? 84 : 58, H = KEYS.length * row + 26;
    const P = { l: stretto ? 4 : 170, r: stretto ? 70 : 110 };
    const n = c.reg.length, bw = (W - P.l - P.r) / n;
    const maxP = Math.max(10, ...KEYS.flatMap(k => c.reg.map(w => c.T[k].giornate[w]?.persi || 0)));
    const ord = [...KEYS].sort((a, b) => c.T[a].persi - c.T[b].persi);
    let s = '';
    c.reg.forEach((w, j) => {
        if (n <= 10 || j % 2 === 0) s += `<text x="${P.l + j * bw + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="10.5" class="t-muted">W${w}</text>`;
    });
    ord.forEach((k, i) => {
        const t = c.T[k], base = 10 + (i + 1) * row - 14, eff = t.ottimale ? (1 - t.persi / t.ottimale) * 100 : 100;
        const ly = stretto ? base - row + 22 : base - 22;
        s += `<image href="${logo(k)}" x="4" y="${ly - 10}" width="${stretto ? 18 : 24}" height="${stretto ? 18 : 24}"/>
              <text x="${stretto ? 28 : 34}" y="${ly + 3}" font-size="13" class="t-strong">${stretto ? nome(k).split(' ')[0] : nome(k)}${stretto ? `<tspan font-weight="400" dx="8" class="t-muted" style="fill:var(--text-muted)">${f1(eff)}% efficient</tspan>` : ''}</text>
              ${stretto ? '' : `<text x="34" y="${base - 7}" font-size="11" class="t-muted">${f1(eff)}% efficient</text>`}`;
        s += `<line x1="${P.l}" x2="${W - P.r}" y1="${base}" y2="${base}" class="ls-axis-l"/>`;
        c.reg.forEach((w, j) => {
            const g = t.giornate[w]; if (!g) return;
            const h = (g.persi / maxP) * (row - 18);
            s += `<rect x="${P.l + j * bw + bw * 0.18}" y="${base - Math.max(2, h)}" width="${bw * 0.64}" height="${Math.max(2, h)}" rx="${Math.min(4, bw * 0.3)}"
                  fill="${col(k)}" fill-opacity="${g.persi < 5 ? 0.35 : 0.95}" class="ls-hit"
                  ${tt(`<b>${nome(k)} · Week ${w}</b><br>Started ${f1(g.score)} · best possible ${f1(g.ott)}<br>${f1(g.persi)} left on the bench${g.esito === 'L' && g.ott > g.oppScore ? '<br><b>The best lineup would have won</b>' : ''}`)}/>`;
            if (g.esito === 'L' && g.ott > g.oppScore) s += `<circle cx="${P.l + j * bw + bw / 2}" cy="${base - Math.max(2, h) - 7}" r="3" fill="var(--accent-red)"/>`;
        });
        s += `<text x="${W - P.r + 14}" y="${base - 8}" font-size="${stretto ? 16 : 18}" font-weight="800" class="t-strong">${f0(t.persi)}</text>
              <text x="${W - P.r + 14}" y="${base + 6}" font-size="10.5" class="t-muted">pts on bench</text>`;
    });
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 8. hot now (slope) ============================== */

function slope(c, W) {
    const N = 3;
    if (c.reg.length <= N) return '';
    const H = 300, P = { t: 30, b: 30, l: W < 600 ? 60 : 110, r: W < 600 ? 60 : 110 };
    const dati = KEYS.map(k => {
        const v = c.reg.map(w => c.T[k].giornate[w]?.score).filter(z => z != null);
        const m = v.reduce((a, b) => a + b, 0) / v.length, u = v.slice(-N), r = u.reduce((a, b) => a + b, 0) / u.length;
        return { k, m, r };
    });
    const all = dati.flatMap(d => [d.m, d.r]);
    const lo = Math.min(...all) - 8, hi = Math.max(...all) + 8;
    const y = v => P.t + ((hi - v) / (hi - lo)) * (H - P.t - P.b);
    const xa = P.l, xb = W - P.r;
    let s = `<text x="${xa}" y="14" text-anchor="middle" font-size="11" class="t-muted">Season average</text>
             <text x="${xb}" y="14" text-anchor="middle" font-size="11" class="t-muted">Last ${N} weeks</text>
             <line x1="${xa}" x2="${xa}" y1="${P.t - 8}" y2="${H - P.b + 8}" class="ls-axis-l"/>
             <line x1="${xb}" x2="${xb}" y1="${P.t - 8}" y2="${H - P.b + 8}" class="ls-axis-l"/>`;
    const spazia = (vals, min) => {
        const o = vals.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v), out = [];
        o.forEach((e, j) => { out[e.i] = j && e.v - out[o[j - 1].i] < min ? out[o[j - 1].i] + min : e.v; });
        return out;
    };
    const la = spazia(dati.map(d => y(d.m)), 17), lb = spazia(dati.map(d => y(d.r)), 34);
    dati.forEach((d, i) => { d.la = la[i]; d.lb = lb[i]; });
    for (const d of dati) {
        const up = d.r >= d.m;
        s += `<line x1="${xa}" y1="${y(d.m)}" x2="${xb}" y2="${y(d.r)}" stroke="${col(d.k)}" stroke-width="3.5" stroke-linecap="round"/>
              <circle cx="${xa}" cy="${y(d.m)}" r="6" fill="${col(d.k)}"/>
              <circle cx="${xb}" cy="${y(d.r)}" r="6" fill="${col(d.k)}"/>
              <text x="${xa - 12}" y="${d.la + 4}" text-anchor="end" font-size="12.5" class="t-strong">${f1(d.m)}</text>
              <image href="${logo(d.k)}" x="${xb + 10}" y="${d.lb - 11}" width="22" height="22"/>
              <text x="${xb + 38}" y="${d.lb + 4}" font-size="12.5" class="t-strong">${f1(d.r)}</text>
              <text x="${xb + 38}" y="${d.lb + 18}" font-size="10.5" style="fill:${up ? 'var(--accent-green)' : 'var(--text-muted)'}">${up ? '▲' : '▼'} ${f1(Math.abs((d.r / d.m - 1) * 100))}%</text>
              <line x1="${xa}" y1="${y(d.m)}" x2="${xb}" y2="${y(d.r)}" stroke="transparent" stroke-width="18" class="ls-hit"
                ${tt(`<b>${nome(d.k)}</b><br>Season ${f1(d.m)} · last ${N} ${f1(d.r)}`)}/>`;
    }
    return `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/* ============================== 9. draft board ============================== */

function draftBoard(model, c) {
    const teams = model.draft?.teams || {};
    const perK = {};
    for (const [raw, picks] of Object.entries(teams)) {
        const k = KEYS.find(k => nome(k) === displayName(raw)) || null;
        if (k) perK[k] = [...picks].sort((a, b) => a.pick - b.pick);
    }
    const ks = Object.keys(perK).sort((a, b) => perK[a][0].pick - perK[b][0].pick);
    if (!ks.length) return null;
    const giri = Math.max(...ks.map(k => perK[k].length));
    // punti del giocatore SULLA squadra che l'ha scelto, regular season
    const valore = (k, name) => {
        const rec = model.players.get(name); if (!rec) return 0;
        return c.reg.reduce((s, w) => s + (rec.weeks[w]?.teamKey === k ? rec.weeks[w].pts : 0), 0);
    };
    const celle = ks.map(k => perK[k].map(p => ({ ...p, v: valore(k, p.name) })));
    const medianaGiro = [];
    for (let g = 0; g < giri; g++) {
        const v = celle.map(cs => cs[g]?.v).filter(z => z != null).sort((a, b) => a - b);
        medianaGiro[g] = v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : 0;
    }
    const scala = Math.max(40, ...celle.flat().map(p => Math.abs(p.v - medianaGiro[celle.find(cs => cs.includes(p)).indexOf(p)])));
    let h = `<div class="db" style="grid-template-columns:28px repeat(${ks.length}, minmax(0,1fr))"><div></div>`;
    for (const k of ks) h += `<div class="ls-db-h"><img src="${logo(k)}" alt="">${nome(k)}</div>`;
    for (let g = 0; g < giri; g++) {
        h += `<div class="ls-db-r">${g + 1}</div>`;
        for (let i = 0; i < ks.length; i++) {
            const p = celle[i][g];
            if (!p) { h += '<div></div>'; continue; }
            const d = p.v - medianaGiro[g], q = Math.min(1, Math.abs(d) / scala);
            const bg = d >= 0 ? `color-mix(in srgb, #22c55e ${Math.round(q * 55)}%, transparent)` : `color-mix(in srgb, #ef4444 ${Math.round(q * 45)}%, transparent)`;
            const last = p.position === 'DEF' ? p.name.split(' ').pop() : (p.name.split(' ').slice(1).join(' ') || p.name);
            h += `<div class="ls-db-c" style="--bg:${bg}" ${tt(`<b>${esc(p.name)}</b> · ${p.position} · pick ${p.pick}<br>${f0(p.v)} pts for ${nome(ks[i])}<br>Round ${g + 1} median ${f0(medianaGiro[g])} (${d >= 0 ? '+' : '−'}${f0(Math.abs(d))})`)}>
                <b>${esc(last)}</b><small><span class="pos" style="color:${ROLE_COL[p.position] || 'inherit'}">${p.position}</span>#${p.pick}<span class="v">${f0(p.v)}</span></small></div>`;
        }
    }
    h += '</div>';
    let top = null;
    celle.forEach((cs, i) => cs.forEach((p, g) => {
        const d = p.v - medianaGiro[g];
        if (!top || d > top.d) top = { d, p, k: ks[i], g };
    }));
    return { html: `<div class="ls-db-wrap">${h}</div>`, top };
}

const tm = k => `<span class="tm" style="--tm:${col(k)}">${nome(k)}</span>`;
const PAROLE = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const parola = n => (Number.isInteger(n) && n >= 0 && n <= 10 ? PAROLE[n] : String(n));
const plur = (n, a, b) => `${parola(n)} ${n === 1 ? a : b}`;
// "1.0" a schermo si legge male: vicino a un intero si scrive l'intero
const vittorie = v => Math.abs(v - Math.round(v)) < 0.15 ? plur(Math.round(v), 'win', 'wins') : `${f1(v)} wins`;

function blocco({ q, a, body, how, was }) {
    return `<section class="ls-blk"><h2>${q}</h2><p class="ls-a">${a}</p>${body}
        ${how ? `<p class="ls-how">${how}</p>` : ''}</section>`;
}

function risposte(c) {
    const R = {}, T = c.T, o = c.ordine, n = c.reg.length;
    // copertina
    const [p1, p2] = o, gap = T[p1].w - T[p2].w;
    const resto = c.cfg.regularSeasonWeeks - n;
    R.hero = gap > 0
        ? `${tm(p1)} lead at ${T[p1].w}–${T[p1].l}, ${plur(gap, 'game', 'games')} clear of ${tm(p2)}.`
        : `${tm(p1)} and ${tm(p2)} are level at ${T[p1].w}–${T[p1].l}.`;
    const ultimo = o[o.length - 1];
    R.heroSub = `${n} of ${c.cfg.regularSeasonWeeks} regular-season weeks played` + (resto > 0 ? `, ${plur(resto, 'week', 'weeks')} to go. ` : '. ') +
        `${nome(ultimo)} sit last at ${T[ultimo].w}–${T[ultimo].l}.`;
    // bump: da quando il primo e' primo
    let da = c.bump[c.bump.length - 1]?.wk;
    for (let i = c.bump.length - 1; i >= 0 && c.bump[i].rank[p1] === 1; i--) da = c.bump[i].wk;
    const cambi = c.bump.reduce((s, b, i) => s + (i && KEYS.some(k => b.rank[k] !== c.bump[i - 1].rank[k]) ? 1 : 0), 0);
    R.bump = da === c.bump[0]?.wk ? `${tm(p1)} have been first since week one.` : `${tm(p1)} took first in week ${da} and have not let go.`;
    R.bumpHow = `Rank after every week, by wins and then points; the number in each dot is the wins so far. The order changed in ${plur(cambi, 'week', 'weeks')}.`;
    // bilancio
    const bil = [...KEYS].sort((a, b) => (T[b].pf - T[b].pa) - (T[a].pf - T[a].pa));
    const b0 = bil[0], bN = bil[bil.length - 1];
    R.quad = `${tm(b0)} outscore opponents by ${f0(T[b0].pf - T[b0].pa)}; ${tm(bN)} are ${f0(Math.abs(T[bN].pf - T[bN].pa))} under.`;
    // fortuna
    const lk = [...KEYS].sort((a, b) => (T[b].w - T[b].xw) - (T[a].w - T[a].xw));
    const dl = k => T[k].w - T[k].xw;
    R.luck = Math.abs(dl(lk[0])) < 0.75 && Math.abs(dl(lk[lk.length - 1])) < 0.75
        ? `No record is a fluke this year: every team is within a win of its scores.`
        : dl(lk[0]) >= 0.75 ? `${tm(lk[0])} have ${vittorie(dl(lk[0])).replace(/ wins?$/, m => ' more' + m)} than their scores earned.`
        : `${tm(lk[lk.length - 1])} have ${vittorie(-dl(lk[lk.length - 1])).replace(/ wins?$/, m => ' fewer' + m)} than their scores earned.`;
    // forma della distribuzione
    const sd = k => { const v = c.reg.map(w => T[k].giornate[w]?.score).filter(z => z != null); const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
    const sds = [...KEYS].sort((a, b) => sd(a) - sd(b));
    R.ridge = `${tm(sds[0])} are the steadiest, ${tm(sds[sds.length - 1])} swing the most.`;
    // ruoli
    const tot = k => ROLES.reduce((s, r) => s + (T[k].ruoli[r] || 0), 0);
    const somma = KEYS.reduce((s, k) => s + tot(k), 0);
    let best = null;
    for (const k of KEYS) for (const r of ['QB', 'RB', 'WR', 'TE']) {
        const q = (T[k].ruoli[r] || 0) / tot(k), lq = KEYS.reduce((s, kk) => s + (T[kk].ruoli[r] || 0), 0) / somma;
        if (!best || q - lq > best.d) best = { k, r, q, d: q - lq };
    }
    R.mekko = `${tm(best.k)} lean on their ${best.r}s more than anyone: ${Math.round(best.q * 100)}% of their points.`;
    // forma recente
    const rec = k => { const v = c.reg.map(w => T[k].giornate[w]?.score).filter(z => z != null); const m = v.reduce((a, b) => a + b, 0) / v.length; const u = v.slice(-3); return u.reduce((a, b) => a + b, 0) / u.length / m - 1; };
    const hot = [...KEYS].sort((a, b) => rec(b) - rec(a));
    R.slope = rec(hot[0]) > 0.03 ? `${tm(hot[0])} are the hottest team; ${tm(hot[hot.length - 1])} have gone cold.` : `${tm(hot[hot.length - 1])} have gone cold; nobody is running hot.`;
    // panchina
    const pz = [...KEYS].sort((a, b) => T[b].persi - T[a].persi), w0 = pz[0];
    const vinc = c.reg.filter(w => { const g = T[w0].giornate[w]; return g && g.esito === 'L' && g.ott > g.oppScore; }).length;
    R.bench = `${tm(w0)} have left ${f0(T[w0].persi)} points on the bench` + (vinc ? `, and ${plur(vinc, 'loss was', 'losses were')} winnable.` : '.');
    return R;
}

/* ============================== tooltip ============================== */

let ttEl = null;
function tooltip() {
    if (ttEl) return;
    ttEl = document.createElement('div');
    ttEl.className = 'ls-tt';
    document.body.appendChild(ttEl);
    document.addEventListener('pointermove', e => {
        const el = e.target.closest?.('.ls [data-tt]');
        if (!el) { ttEl.classList.remove('on'); return; }
        ttEl.innerHTML = el.getAttribute('data-tt');
        const r = ttEl.getBoundingClientRect();
        let x = e.clientX + 14, y = e.clientY + 14;
        if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
        if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
        ttEl.style.left = x + 'px'; ttEl.style.top = y + 'px';
        ttEl.classList.add('on');
    });
}

/* ============================== montaggio ============================== */

function disegna(el, model, cc) {
    const W = Math.min(el.clientWidth || 1000, 1140);
    const W2 = W > 860 ? (W - 40) / 2 : W;
    const R = risposte(cc);
    const draft = draftBoard(model, cc);
    el.innerHTML = `
        <header class="ls-hero">
            <h2 class="ls-hero-t">${R.hero}</h2>
            <p>${R.heroSub}</p>
        </header>
        <section class="ls-blk">${seasonGrid(cc)}</section>
        ${blocco({ q: 'How did the standings move?', a: R.bump, body: bumpChart(cc, W), how: R.bumpHow })}
        <div class="ls-two">
            ${blocco({ q: 'Who is actually good?', a: R.quad, body: quadrant(cc, W2), how: 'Right is more points scored, up is fewer conceded. Above the dashed line a team scores more than it concedes.' })}
            ${blocco({ q: 'Did the schedule help?', a: R.luck, body: luckArrows(cc, W2), how: 'The ring is the wins a team\'s scores were worth against the whole league; the arrow ends on the wins it actually has.' })}
        </div>
        ${blocco({ q: 'Who can you count on?', a: R.ridge, body: ridgeline(cc, W), how: 'The shape of every team\'s weekly scores. A tall narrow peak is a team you can count on, a wide flat one swings week to week. Each tick is one week.' })}
        <div class="ls-two">
            ${blocco({ q: 'Where do the points come from?', a: R.mekko, body: mekko(cc, W2), how: 'Column width is the team\'s starter points, the slices are each position\'s share. The small number is the gap from the league\'s share.' })}
            ${blocco({ q: 'Who is hot right now?', a: R.slope, body: slope(cc, W2), how: 'Season average on the left, the last three weeks on the right.' })}
        </div>
        ${blocco({ q: 'Who is starting the wrong players?', a: R.bench, body: benchStrips(cc, W), how: 'One bar per week: the gap between the lineup that was started and the best one available. A red dot marks a loss the best lineup would have won.' })}
        ${draft ? blocco({ q: 'Which picks paid off?', a: `Best pick: <span class="tm" style="--tm:${col(draft.top.k)}">${esc(draft.top.p.name)}</span>, round ${draft.top.g + 1}, ${f0(draft.top.d)} points over the middle pick of his round.`, body: draft.html, how: 'Each pick in its real slot. Green means the player scored more for his team than the middle pick of that round, red means less. Points count only while he was on the team that drafted him.' }) : ''}
    `;
}

let corrente = null;
let rt = null;
if (typeof window !== 'undefined') addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
        if (corrente?.el.isConnected) disegna(corrente.el, corrente.model, corrente.cc);
    }, 150);
});

/**
 * Disegna la storia della stagione dentro `el`. Null se non c'e' ancora una
 * giornata giocata: il chiamante mostra il suo stato vuoto.
 */
export function montaStoria(el, model) {
    if (!el || !model) return false;
    const cc = conti(model);
    if (!cc.reg.length) { el.innerHTML = ''; return false; }
    tooltip();
    corrente = { el, model, cc };
    disegna(el, model, cc);
    return true;
}
