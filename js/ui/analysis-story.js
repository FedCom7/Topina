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

import { TEAMS, montaStagione } from '../sections/team.js?v=973';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { getSeasonConfig, displayName } from '../data.js?v=601';
import { ttAttr } from './tooltip-ricco.js?v=3';

const ROLES = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const ROLE_COL = { QB: '#f87171', RB: '#93bbff', WR: '#4ade80', TE: '#fbbf24', K: '#c084fc', DEF: '#94a3b8' };
const SLOTS = [['QB'], ['RB'], ['RB'], ['WR'], ['WR'], ['TE'], ['RB', 'WR', 'TE'], ['K'], ['DEF']];
// Dalla palette e non da TEAMS: team.js arriva in un giro di import circolare
// (team.js -> ... -> analysis.js -> qui) e a quest'ora non e' ancora pronto.
const KEYS = Object.keys(TEAM_PALETTE);

// Scorrendo, le caselle sfumano prima di passare sotto i nomi (--sf in
// main.css): a riposo la sfumatura non c'e', o coprirebbe la prima giornata.
// Lo scroll non risale: si ascolta in cattura, una volta per tutti i riquadri.
document.addEventListener('scroll', (e) => {
    const w = e.target;
    if (w.classList?.contains('ls-sg-wrap')) w.style.setProperty('--sf', Math.min(1, w.scrollLeft / 28).toFixed(2));
}, { capture: true, passive: true });
const col = k => TEAM_PALETTE[k]?.bright || '#888';
const nome = k => TEAMS[k]?.name || k;
const logo = k => TEAMS[k]?.logo || '';
// virgola per i decimali come nel resto del sito: con "en-US" una tessera
// diceva "1,996" (millenovecento) accanto a "142,4"
const f0 = n => Math.round(n).toLocaleString('it-IT');
const f1 = n => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + f1(Math.abs(n));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Il riquadro al passaggio e' quello di tutta Analysis (js/ui/tooltip-ricco.js),
// che legge `data-tt` come JSON. Qui i testi si scrivono comodi in mini-HTML
// ("<b>testa</b><br>riga<br>riga") e si traducono nella sua struttura: la
// testa "A · B" diventa occhiello + titolo, il pallino prende il colore della
// squadra nominata. Prima la storia aveva un riquadro suo, e il modulo di
// Analysis provava a leggere lo stesso attributo: sopra il testo compariva
// una card scura vuota.
const pulito = t => String(t).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
const tt = html => {
    const [testa, ...resto] = String(html).split('<br>');
    const m = testa.match(/^<b>(.*?)<\/b>\s*(.*)$/);
    const forte = pulito(m ? m[1] : testa), dopo = m ? pulito(m[2]).replace(/^·\s*/, '') : '';
    const d = {};
    const i = forte.indexOf(' · ');
    if (i > 0) { d.occhiello = forte.slice(0, i); d.titolo = forte.slice(i + 3); } else d.titolo = forte;
    if (dopo) d.occhiello = d.occhiello ? `${d.occhiello} · ${dopo}` : dopo;
    const k = KEYS.find(k => d.occhiello === nome(k) || forte.startsWith(nome(k))) || KEYS.find(k => forte.includes(nome(k)));
    if (k) d.colore = col(k);
    const linee = resto.map(pulito).filter(Boolean);
    if (linee.length) d.linee = linee;
    return ttAttr(d).trim();
};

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
    // playoff e Super Bowl: si vedono nei grafici, fuori da ogni totale
    const extra = [];
    for (let w = cfg.regularSeasonWeeks + 1; w <= cfg.superBowlWeek; w++) extra.push(w);
    for (const w of extra) for (const k of KEYS) {
        const tw = model.teamWeeks[k]?.[w];
        if (!tw || !(tw.score > 0)) continue;
        const opp = tw.opp ? model.teamWeeks[tw.opp]?.[w] : null;
        const ott = migliore([...tw.starters, ...tw.bench], w);
        T[k].giornate[w] = { score: tw.score, opp: tw.opp, oppScore: opp?.score, esito: opp ? (tw.score > opp.score ? 'W' : 'L') : null, battuti: null, ott, persi: Math.max(0, ott - tw.score), po: true };
    }
    // Nella settimana del Super Bowl si gioca anche la finale per il 3° posto:
    // al Super Bowl ci va chi ha vinto il turno prima, l'altra partita no.
    for (const k of KEYS) {
        const g = T[k].giornate[cfg.superBowlWeek];
        if (g) g.sb = T[k].giornate[cfg.superBowlWeek - 1]?.esito === 'W';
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
    // dopo i playoff la classifica e' il piazzamento: prima chi ha vinto la
    // semifinale, poi Super Bowl (1-2) e finale per il terzo posto (3-4)
    const bumpPo = [];
    for (const wk of extra) {
        const prima = (bumpPo[bumpPo.length - 1] || bump[bump.length - 1])?.rank;
        if (!prima || !KEYS.every(k => T[k].giornate[wk])) break;
        const sb = wk === cfg.superBowlWeek;
        const val = k => { const g = T[k].giornate[wk]; return (sb && !g.sb ? 2 : 0) + (g.esito === 'W' ? 0 : 1); };
        const r = [...KEYS].sort((a, b) => val(a) - val(b) || prima[a] - prima[b]);
        bumpPo.push({ wk, po: true, sb, rank: Object.fromEntries(r.map((k, i) => [k, i + 1])) });
    }
    // L'asse dei grafici per giornata e' SEMPRE tutta la stagione: quello che
    // non si e' ancora giocato resta al suo posto, tratteggiato.
    const cols = Array.from({ length: cfg.superBowlWeek }, (_, i) => {
        const w = i + 1, po = w > cfg.regularSeasonWeeks, sb = w === cfg.superBowlWeek;
        return { w, po, sb, lab: sb ? 'SB' : po ? 'PO' : 'W' + w, corta: sb ? 'SB' : po ? 'PO' : String(w) };
    });
    return { cfg, reg, extra, cols, T, ordine, bump, bumpPo };
}

/** Come si chiama una giornata nei riquadri; `g` e' quella della squadra. */
const nomeGiornata = (col, g) => col.sb ? (g?.sb === false ? '3rd-place game' : 'Super Bowl') : col.po ? 'Playoffs' : 'Week ' + col.w;
/** Il colore dell'etichetta sull'asse: oro per playoff e Super Bowl. */
const tinta = (col) => col.po ? 'style="fill:var(--accent-amber);font-weight:700"' : 'class="t-muted"';

/* ============================== 1. season grid ============================== */

function seasonGrid(c) {
    const cols = c.cols;
    const tpl = `auto repeat(${cols.length}, minmax(38px, 1fr)) auto`;
    let h = `<div class="sg" style="grid-template-columns:${tpl}"><div class="ls-sg-angolo"></div>`;
    for (const { po, lab } of cols) h += `<div class="ls-sg-h ${po ? 'ls-sg-h--po' : ''}">${lab}</div>`;
    h += '<div></div>';
    let daGiocare = false;
    for (const k of c.ordine) {
        const t = c.T[k];
        h += `<div class="ls-sg-team"><img src="${logo(k)}" alt=""><div><b>${nome(k)}</b><small>${f1(t.pf / (c.reg.length || 1))} a week</small></div></div>`;
        for (const x of cols) {
            const g = t.giornate[x.w];
            if (!g) { h += `<div class="ls-sg-c ls-sg-c--empty"></div>`; daGiocare = true; continue; }
            const a = g.po ? 55 : 14 + (g.battuti / 3) * 76;
            const ink = a > 60 && ['lasers'].includes(k) ? '#111' : '';
            const vs = g.opp ? `vs ${nome(g.opp)} ${f1(g.oppScore)}` : '';
            const tip = `<b>${nome(k)} · ${nomeGiornata(x, g)}</b><br>${f1(g.score)} ${vs}<br>` +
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
            ${daGiocare ? '<span><em class="ls-sg-c--empty" style="width:14px;height:12px;border-radius:3px"></em> still to play</span>' : ''}
        </div>
        <p class="ls-how">The brighter the tile, the more teams that score would have beaten that week. The green tick is a win in the real schedule, so a bright tile without it is a loss that should have been a win.</p>
`;
}

/* ============================== 2. bump chart ============================== */

const NOTA_BUMP = 'The dashed rings are still to play; after the playoffs and the Super Bowl the rank is where each team finished.';

function bumpChart(c, W, focus = null) {
    const tappe = [...c.bump, ...c.bumpPo], n = c.cols.length;
    if (c.bump.length < 2) return '';
    const L = 12, R = W < 600 ? 104 : 190, T0 = 26, H = 250, B = 26;
    const x = w => L + ((w - 1) * (W - L - R)) / (n - 1);
    const y = r => T0 + ((r - 1) * (H - T0 - B)) / 3;
    let s = '';
    for (let r = 1; r <= 4; r++) s += `<text x="${L - 2}" y="${y(r) + 4}" text-anchor="end" font-size="11" class="t-muted"></text>`;
    c.cols.forEach((col0, i) => {
        if (W >= 600 || col0.po || i % 3 === 0) s += `<text x="${x(col0.w)}" y="${H}" text-anchor="middle" font-size="${W < 600 ? 9.5 : 11}" ${tinta(col0)}>${col0.lab}</text>`;
    });
    // quello che resta da giocare: dalla posizione di oggi fino al nome, un
    // filo di punti e un cerchio tratteggiato per giornata
    const ultimaW = tappe[tappe.length - 1].wk, resto = c.cols.filter(z => z.w > ultimaW);
    const attesa = (k, ye, cerchi) => !resto.length ? '' :
        `<line x1="${x(ultimaW)}" x2="${x(n)}" y1="${ye}" y2="${ye}" stroke="${col(k)}" stroke-width="2" stroke-linecap="round" stroke-dasharray="0.1 6" opacity="${cerchi ? 0.55 : 0.3}"/>` +
        (cerchi ? resto.map(z => `<circle cx="${x(z.w)}" cy="${ye}" r="${W < 600 ? 4.5 : 9}" class="ls-vuota ls-vuota--piena"/>`).join('') : '');
    // con una squadra a fuoco le altre restano come traccia sottile, e lei si
    // disegna per ultima, sopra a tutte
    const giro = focus ? [...c.ordine.filter(k => k !== focus), focus] : c.ordine;
    for (const k of giro) {
        const pts = tappe.map(b => [x(b.wk), y(b.rank[k])]);
        if (focus && k !== focus) {
            let d0 = `M${pts[0][0]},${pts[0][1]}`;
            for (let i = 1; i < pts.length; i++) {
                const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2;
                d0 += ` C${m},${y0} ${m},${y1} ${x1},${y1}`;
            }
            const ye = pts[pts.length - 1][1], xe = x(n);
            s += attesa(k, ye, false);
            s += `<path d="${d0}" fill="none" stroke="${col(k)}" stroke-width="2.5" stroke-linecap="round" opacity=".28"/>
                  <image href="${logo(k)}" x="${xe + 16}" y="${ye - 10}" width="20" height="20" opacity=".55"/>
                  <text x="${xe + 44}" y="${ye + 4}" font-size="12" class="t-muted">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>`;
            continue;
        }
        let d = `M${pts[0][0]},${pts[0][1]}`;
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2;
            d += ` C${m},${y0} ${m},${y1} ${x1},${y1}`;
        }
        s += `<path d="${d}" fill="none" stroke="${col(k)}" stroke-width="${W < 600 ? 5 : 8}" stroke-linecap="round" opacity=".92"/>`;
        tappe.forEach((b, i) => {
            if (b.po) {
                const g = c.T[k].giornate[b.wk], v = g.esito === 'W';
                const com = b.sb ? (g.sb ? (v ? 'Super Bowl champions' : 'Lost the Super Bowl') : `Finished ${v ? '3rd' : '4th'}`) : v ? 'Through to the Super Bowl' : 'Out of the title race';
                s += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${W < 600 ? 6 : 10}" fill="${col(k)}" stroke="var(--accent-amber)" stroke-width="2" class="ls-hit"
                    ${tt(`<b>${nome(k)} · ${nomeGiornata(c.cols[b.wk - 1], g)}</b><br>${com}<br>${f1(g.score)} – ${f1(g.oppScore)} vs ${nome(g.opp)}`)}/>`;
                return;
            }
            const r = b.rec[k];
            s += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${W < 600 ? 6 : 10}" fill="${col(k)}" stroke="var(--bg-primary)" stroke-width="2.5" class="ls-hit"
                ${tt(`<b>${nome(k)} · Week ${b.wk}</b><br>${b.rank[k]}${['st', 'nd', 'rd', 'th'][b.rank[k] - 1]} · ${r.w}–${i + 1 - r.w} ·${f0(r.pf)} pts`)}/>`;
            if (W >= 600) s += `<text x="${pts[i][0]}" y="${pts[i][1] + 3.5}" text-anchor="middle" font-size="10" font-weight="800" style="fill:${k === 'lasers' ? '#111' : '#fff'};pointer-events:none">${r.w}</text>`;
        });
        const ye = pts[pts.length - 1][1], xe = x(n);
        s += attesa(k, ye, true);
        const last = c.bump[c.bump.length - 1].rec[k];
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
    // sotto ogni barra c'e' la lettera del risultato: 16 px in fondo alla riga sono suoi
    const row = stretto ? 98 : 72, alto = row - 34, H = KEYS.length * row + 26;
    const P = { l: stretto ? 4 : 170, r: stretto ? 70 : 110 };
    const n = c.cols.length, bw = (W - P.l - P.r) / n;
    const maxP = Math.max(10, ...KEYS.flatMap(k => c.cols.map(x => c.T[k].giornate[x.w]?.persi || 0)));
    const ord = [...KEYS].sort((a, b) => c.T[a].persi - c.T[b].persi);
    let s = '';
    c.cols.forEach((x, j) => {
        if (!stretto || x.po || j % 2 === 0) s += `<text x="${P.l + j * bw + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="10.5" ${tinta(x)}>${stretto ? x.corta : x.lab}</text>`;
    });
    ord.forEach((k, i) => {
        const t = c.T[k], base = 10 + (i + 1) * row - 24, eff = t.ottimale ? (1 - t.persi / t.ottimale) * 100 : 100;
        const ly = stretto ? base - row + 28 : base - 22;
        s += `<image href="${logo(k)}" x="4" y="${ly - 10}" width="${stretto ? 18 : 24}" height="${stretto ? 18 : 24}"/>
              <text x="${stretto ? 28 : 34}" y="${ly + 3}" font-size="13" class="t-strong">${stretto ? nome(k).split(' ')[0] : nome(k)}${stretto ? `<tspan font-weight="400" dx="8" class="t-muted" style="fill:var(--text-muted)">${f1(eff)}% efficient</tspan>` : ''}</text>
              ${stretto ? '' : `<text x="34" y="${base - 7}" font-size="11" class="t-muted">${f1(eff)}% efficient</text>`}`;
        s += `<line x1="${P.l}" x2="${W - P.r}" y1="${base}" y2="${base}" class="ls-axis-l"/>`;
        c.cols.forEach((x, j) => {
            const g = t.giornate[x.w];
            if (!g) {
                s += `<rect x="${P.l + j * bw + bw * 0.18}" y="${base - 16}" width="${bw * 0.64}" height="15" rx="${Math.min(4, bw * 0.3)}" class="ls-vuota"/>`;
                return;
            }
            const h = Math.max(3, (g.persi / maxP) * (stretto ? alto - 14 : alto)), xc = P.l + j * bw + bw / 2, persa = g.esito === 'L';
            s += `<rect x="${P.l + j * bw + bw * 0.18}" y="${base - h}" width="${bw * 0.64}" height="${h}" rx="${Math.min(4, bw * 0.3, h / 2)}"
                  fill="${col(k)}" fill-opacity="${persa ? 0.12 : 0.95}" stroke="${g.po ? 'var(--accent-amber)' : col(k)}" stroke-width="1.5" class="ls-hit"
                  ${tt(`<b>${nome(k)} · ${nomeGiornata(x, g)}</b>${g.opp ? `<br>${{ W: 'Won', L: 'Lost', T: 'Tied' }[g.esito] || ''} ${f1(g.score)}–${f1(g.oppScore)} vs ${nome(g.opp)}` : ''}<br>Started ${f1(g.score)} · best possible ${f1(g.ott)}<br>${f1(g.persi)} left on the bench${g.esito === 'L' && g.ott > g.oppScore ? '<br><b>The best lineup would have won</b>' : ''}`)}/>`;
            if (g.esito === 'L' && g.ott > g.oppScore) s += `<circle cx="${xc}" cy="${base - h - 7}" r="3" fill="var(--accent-red)"/>`;
            if (g.esito) s += `<text x="${xc}" y="${base + 14}" text-anchor="middle" font-size="${stretto ? 10 : 11.5}" ${persa ? 'class="t-muted"' : 'class="t-strong" style="font-weight:800"'}>${g.esito}</text>`;
        });
        s += `<text x="${W - P.r + 14}" y="${base - 8}" font-size="${stretto ? 16 : 18}" font-weight="800" class="t-strong">${f0(t.persi)}</text>
              <text x="${W - P.r + 14}" y="${base + 6}" font-size="10.5" class="t-muted">${stretto ? 'on bench' : 'pts on bench'}</text>`;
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

/* ============================== 10. scontri diretti ============================== */

function h2h(c) {
    const ord = c.ordine;
    const M = {};
    for (const a of ord) for (const b of ord) M[a + b] = { w: 0, l: 0, diff: 0 };
    for (const a of ord) for (const w of c.reg) {
        const g = c.T[a].giornate[w];
        if (!g?.opp || g.oppScore == null) continue;
        const m = M[a + g.opp]; if (!m) continue;
        if (g.esito === 'W') m.w++; else if (g.esito === 'L') m.l++;
        m.diff += g.score - g.oppScore;
    }
    let h = `<div class="ls-h2h" style="grid-template-columns:minmax(0,1.3fr) repeat(${ord.length}, minmax(0,1fr))"><div></div>`;
    for (const b of ord) h += `<div class="ls-h2h-col"><img src="${logo(b)}" alt="" title="${nome(b)}"></div>`;
    for (const a of ord) {
        h += `<div class="ls-h2h-row"><img src="${logo(a)}" alt="">${W_STRETTO ? '' : nome(a)}</div>`;
        for (const b of ord) {
            if (a === b) { h += '<div class="ls-h2h-c ls-h2h-c--self"></div>'; continue; }
            const m = M[a + b], n = m.w + m.l;
            if (!n) { h += '<div class="ls-h2h-c">–</div>'; continue; }
            const net = (m.w - m.l) / n;
            const bg = net > 0 ? `color-mix(in srgb, #22c55e ${Math.round(18 + net * 40)}%, transparent)`
                : net < 0 ? `color-mix(in srgb, #ef4444 ${Math.round(14 + -net * 36)}%, transparent)` : 'color-mix(in srgb, var(--text-primary) 6%, transparent)';
            h += `<div class="ls-h2h-c" style="background:${bg}" ${tt(`<b>${nome(a)} vs ${nome(b)}</b><br>${m.w}–${m.l}, ${m.diff >= 0 ? '+' : '−'}${f1(Math.abs(m.diff / n))} a game`)}>
                <b>${m.w}–${m.l}</b><small>${m.diff >= 0 ? '+' : '−'}${f0(Math.abs(m.diff / n))}</small></div>`;
        }
    }
    h += '</div>';
    // la serie piu' a senso unico
    let top = null;
    for (const a of ord) for (const b of ord) {
        const m = M[a + b];
        if (a !== b && m.w + m.l >= 2 && (!top || m.w - m.l > top.d || (m.w - m.l === top.d && m.diff > top.m.diff))) top = { a, b, m, d: m.w - m.l };
    }
    return { html: h, top };
}

/* ============================== 11. partite tirate ============================== */

const TIRATA = 10;   // sotto i dieci punti una partita e' un testa o croce

function closeGames(c, W) {
    const ord = c.ordine;
    const row = 46, P = { l: W < 600 ? 90 : 150, r: W < 600 ? 70 : 100 }, H = ord.length * row + 44;
    const tutti = ord.flatMap(k => c.reg.map(w => c.T[k].giornate[w]).filter(g => g?.oppScore != null).map(g => g.score - g.oppScore));
    const lim = Math.max(20, Math.ceil(Math.max(...tutti.map(Math.abs)) / 20) * 20);
    const x = v => P.l + ((v + lim) / (2 * lim)) * (W - P.l - P.r);
    let s = `<rect x="${x(-TIRATA)}" y="4" width="${x(TIRATA) - x(-TIRATA)}" height="${H - 30}" rx="8" class="ls-tirata"/>
             <text x="${x(0)}" y="${H - 4}" text-anchor="middle" font-size="11" class="t-muted">±${TIRATA}</text>`;
    for (let v = -lim; v <= lim; v += lim / 2) if (v) s += `<text x="${x(v)}" y="${H - 4}" text-anchor="middle" font-size="11" class="t-muted">${v > 0 ? '+' : ''}${v}</text>`;
    s += `<line x1="${x(0)}" x2="${x(0)}" y1="4" y2="${H - 26}" class="ls-axis-l"/>`;
    const rec = {};
    ord.forEach((k, i) => {
        const cy = 14 + i * row + row / 2;
        let w = 0, l = 0;
        s += `<image href="${logo(k)}" x="4" y="${cy - 11}" width="22" height="22"/>
              <text x="32" y="${cy + 4}" font-size="13" class="t-strong">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>`;
        for (const wk of c.reg) {
            const g = c.T[k].giornate[wk];
            if (g?.oppScore == null) continue;
            const d = g.score - g.oppScore, vicino = Math.abs(d) < TIRATA;
            if (vicino) { if (d > 0) w++; else if (d < 0) l++; }
            s += `<circle cx="${x(d)}" cy="${cy}" r="${vicino ? 7 : 5}" fill="${d > 0 ? col(k) : 'var(--bg-primary)'}" stroke="${col(k)}" stroke-width="2" opacity="${vicino ? 1 : 0.55}" class="ls-hit"
                  ${tt(`<b>${nome(k)} · Week ${wk}</b><br>${f1(g.score)} – ${f1(g.oppScore)} vs ${nome(g.opp)}<br>${d > 0 ? 'Won' : 'Lost'} by ${f1(Math.abs(d))}`)}/>`;
        }
        rec[k] = { w, l };
        s += `<text x="${W - P.r + 12}" y="${cy + 5}" font-size="15" font-weight="800" class="t-strong">${w}–${l}</text>`;
    });
    // l'intestazione della colonna sta in alto: in basso si toccava con "+100"
    s = s.replace('<rect x=', `<text x="${W - P.r + 12}" y="10" font-size="10.5" class="t-muted">close</text><rect x=`);
    return { svg: `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`, rec };
}

/* ============================== 12. chi porta la squadra (treemap) ============================== */

function squarify(items, x, y, w, h) {
    const out = [];
    const tot = items.reduce((a, b) => a + b.v, 0) || 1;
    let rest = items.map(it => ({ ...it, a: (it.v / tot) * w * h }));
    const peggiore = (r, lato) => {
        const sum = r.reduce((a, b) => a + b.a, 0), mx = Math.max(...r.map(z => z.a)), mn = Math.min(...r.map(z => z.a));
        return Math.max((lato * lato * mx) / (sum * sum), (sum * sum) / (lato * lato * mn));
    };
    const posa = (r) => {
        const sum = r.reduce((a, b) => a + b.a, 0);
        if (w >= h) {
            const rw = sum / h; let yy = y;
            for (const z of r) { const zh = z.a / rw; out.push({ ...z, x, y: yy, w: rw, h: zh }); yy += zh; }
            x += rw; w -= rw;
        } else {
            const rh = sum / w; let xx = x;
            for (const z of r) { const zw = z.a / rh; out.push({ ...z, x: xx, y, w: zw, h: rh }); xx += zw; }
            y += rh; h -= rh;
        }
    };
    let riga = [];
    while (rest.length) {
        const lato = Math.min(w, h), it = rest[0];
        if (!riga.length || peggiore([...riga, it], lato) <= peggiore(riga, lato)) { riga.push(it); rest.shift(); }
        else { posa(riga); riga = []; }
    }
    if (riga.length) posa(riga);
    return out;
}

/** Il treemap di una squadra: titolari per punti fatti da titolare. */
function treemapUno(model, c, k, tw, th, quanti = 11) {
    const per = new Map();
    for (const wk of c.reg) {
        const tw0 = model.teamWeeks[k]?.[wk];
        for (const n of tw0?.starters || []) {
            const p = model.players.get(n)?.weeks[wk]?.pts || 0;
            if (p > 0) per.set(n, (per.get(n) || 0) + p);
        }
    }
    const tot = [...per.values()].reduce((a, b) => a + b, 0);
    const ord = [...per.entries()].sort((a, b) => b[1] - a[1]);
    const testa = ord.slice(0, quanti).map(([n, v]) => ({ n, v, pos: model.players.get(n)?.position }));
    const resto = ord.slice(quanti).reduce((a, [, v]) => a + v, 0);
    if (resto > 0) testa.push({ n: `${ord.length - quanti} others`, v: resto, altri: true });
    const rects = squarify(testa, 0, 22, tw, th - 22);
    let s = `<image href="${logo(k)}" x="0" y="0" width="18" height="18"/>
             <text x="24" y="14" font-size="13" class="t-strong">${nome(k)}</text>
             <text x="${tw}" y="14" text-anchor="end" font-size="11" class="t-muted">${f0(tot)} starter pts</text>`;
    rects.forEach((r, i) => {
        const q = r.v / tot, op = r.altri ? 0.18 : Math.max(0.28, 1 - i * (0.75 / quanti));
        const cognome = r.altri ? r.n : (r.pos === 'DEF' ? r.n.split(' ').pop() : r.n.split(' ').slice(1).join(' ') || r.n);
        const ink = op > 0.6 && k === 'lasers' ? '#111' : '#fff';
        s += `<rect x="${r.x + 1.5}" y="${r.y + 1.5}" width="${Math.max(0, r.w - 3)}" height="${Math.max(0, r.h - 3)}" rx="6"
                fill="${r.altri ? 'var(--text-primary)' : col(k)}" fill-opacity="${op}" class="ls-hit"
                ${tt(`<b>${esc(r.n)}</b>${r.pos ? ' · ' + r.pos : ''}<br>${f0(r.v)} pts as a starter · ${f1(q * 100)}% of the team`)}/>`;
        if (r.w > 54 && r.h > 30) s += `<text x="${r.x + 9}" y="${r.y + 19}" font-size="${r.w > 110 && r.h > 50 ? 13 : 11}" font-weight="700" style="fill:${ink};pointer-events:none">${esc(cognome)}</text>
            <text x="${r.x + 9}" y="${r.y + 34}" font-size="11" style="fill:${ink};opacity:.8;pointer-events:none">${Math.round(q * 100)}%</text>`;
    });
    return { svg: `<svg class="ls-svg" viewBox="0 0 ${tw} ${th}" width="${tw}" height="${th}">${s}</svg>`, tot, ord };
}

function treemaps(model, c, W) {
    const cols = W >= 860 ? 2 : 1, gap = 24;
    const tw = (W - gap * (cols - 1)) / cols, th = W >= 860 ? 260 : 220;
    let best = null;
    const blocchi = c.ordine.map(k => {
        const u = treemapUno(model, c, k, tw, th);
        if (u.ord.length && (!best || u.ord[0][1] / u.tot > best.q)) best = { k, n: u.ord[0][0], q: u.ord[0][1] / u.tot };
        return u.svg;
    });
    return { html: `<div class="ls-tm" style="grid-template-columns:repeat(${cols}, 1fr)">${blocchi.join('')}</div>`, best };
}

/* ============================== 13. da dove arrivano i punti (sankey) ============================== */

function sankey(model, c, W) {
    const flussi = new Map(), perNfl = new Map();
    for (const k of KEYS) for (const wk of c.reg) {
        for (const n of model.teamWeeks[k]?.[wk]?.starters || []) {
            const rec = model.players.get(n), p = rec?.weeks[wk]?.pts || 0;
            if (!(p > 0) || !rec.nflTeam) continue;
            const nfl = rec.nflTeam;
            flussi.set(nfl + '|' + k, (flussi.get(nfl + '|' + k) || 0) + p);
            perNfl.set(nfl, (perNfl.get(nfl) || 0) + p);
        }
    }
    const N = W < 600 ? 8 : 12;
    const top = [...perNfl.entries()].sort((a, b) => b[1] - a[1]).slice(0, N).map(([t]) => t);
    const sx = [...top, 'Other'];
    const val = (nfl, k) => nfl === 'Other'
        ? [...flussi.entries()].filter(([key]) => !top.includes(key.split('|')[0]) && key.endsWith('|' + k)).reduce((a, [, v]) => a + v, 0)
        : flussi.get(nfl + '|' + k) || 0;
    const totS = Object.fromEntries(sx.map(t => [t, KEYS.reduce((a, k) => a + val(t, k), 0)]));
    const ordK = c.ordine;
    const totD = Object.fromEntries(ordK.map(k => [k, sx.reduce((a, t) => a + val(t, k), 0)]));
    const somma = Object.values(totS).reduce((a, b) => a + b, 0) || 1;
    const H = W < 600 ? 420 : 460, gapS = 6, gapD = 16, xl = W < 600 ? 44 : 70, xr = W - (W < 600 ? 104 : 170), nw = 10;
    const scalaS = (H - gapS * (sx.length - 1)) / somma, scalaD = (H - gapD * (ordK.length - 1)) / somma;
    const yS = {}, yD = {};
    let yy = 0; for (const t of sx) { yS[t] = yy; yy += totS[t] * scalaS + gapS; }
    yy = 0; for (const k of ordK) { yD[k] = yy; yy += totD[k] * scalaD + gapD; }
    const offS = Object.fromEntries(sx.map(t => [t, 0])), offD = Object.fromEntries(ordK.map(k => [k, 0]));
    let s = '';
    for (const t of sx) for (const k of ordK) {
        const v = val(t, k); if (!(v > 0)) continue;
        const a0 = yS[t] + offS[t], a1 = a0 + v * scalaS; offS[t] += v * scalaS;
        const b0 = yD[k] + offD[k], b1 = b0 + v * scalaD; offD[k] += v * scalaD;
        const x0 = xl + nw, x1 = xr, m = (x0 + x1) / 2;
        s += `<path d="M${x0},${a0} C${m},${a0} ${m},${b0} ${x1},${b0} L${x1},${b1} C${m},${b1} ${m},${a1} ${x0},${a1} Z" fill="${col(k)}" class="ls-flow ls-hit"
              ${tt(`<b>${t === 'Other' ? 'Other NFL teams' : t} → ${nome(k)}</b><br>${f0(v)} starter points`)}/>`;
    }
    for (const t of sx) {
        const h = totS[t] * scalaS;
        s += `<rect x="${xl}" y="${yS[t]}" width="${nw}" height="${Math.max(1, h)}" rx="3" fill="var(--text-secondary)"/>`;
        if (t !== 'Other') s += `<image href="https://a.espncdn.com/i/teamlogos/nfl/500/${t.toLowerCase()}.png" x="${xl - 26}" y="${yS[t] + h / 2 - 10}" width="20" height="20"/>`;
        s += `<text x="${xl - (t === 'Other' ? 6 : 30)}" y="${yS[t] + h / 2 + 4}" text-anchor="end" font-size="11" class="t-muted">${W < 600 && t !== 'Other' ? '' : t}</text>`;
    }
    for (const k of ordK) {
        const h = totD[k] * scalaD;
        s += `<rect x="${xr}" y="${yD[k]}" width="${nw}" height="${h}" rx="3" fill="${col(k)}"/>
              <image href="${logo(k)}" x="${xr + 18}" y="${yD[k] + h / 2 - 20}" width="22" height="22"/>
              <text x="${xr + 46}" y="${yD[k] + h / 2 - 4}" font-size="13" class="t-strong">${W < 600 ? nome(k).split(' ')[0] : nome(k)}</text>
              <text x="${xr + 46}" y="${yD[k] + h / 2 + 11}" font-size="11" class="t-muted">${f0(totD[k])} pts</text>`;
    }
    // la squadra NFL che ha dato di piu' a una sola squadra di lega
    let best = null;
    for (const t of top) for (const k of KEYS) { const v = val(t, k); if (!best || v > best.v) best = { t, k, v }; }
    return { svg: `<svg class="ls-svg" viewBox="0 -4 ${W} ${H + 8}" width="${W}" height="${H + 8}">${s}</svg>`, best, top: top[0], topV: perNfl.get(top[0]) };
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
    R.bump = da === c.bump[0]?.wk ? `${tm(p1)} have been first since week one.` : `${tm(p1)} took first in week ${da} and ${c.bumpPo.length ? 'ended the regular season there' : 'have not let go'}.`;
    const campioni = KEYS.find(k => T[k].giornate[c.cfg.superBowlWeek]?.sb && T[k].giornate[c.cfg.superBowlWeek].esito === 'W');
    if (campioni) R.bump += campioni === p1 ? ' Then they won the Super Bowl.' : ` Then ${tm(campioni)} won the Super Bowl.`;
    R.bumpHow = `Rank after every week, by wins and then points; the number in each dot is the wins so far. The order changed in ${plur(cambi, 'week', 'weeks')}. ${NOTA_BUMP}`;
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

/* ============================== VISTA SQUADRA ==============================
 * La stessa voce della storia di League, girata su una squadra sola: in cima
 * alla tab Trends della vista squadra. Stessi conti (`conti`), stessi colori.
 */

const ordinale = n => n + ((n % 100 > 10 && n % 100 < 14) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
const poss = k => `${tm(k)}${nome(k).endsWith('s') ? '\'' : '\'s'}`;
const Cap = t => t.charAt(0).toUpperCase() + t.slice(1);

/** Le scelte del draft di questa squadra: nome -> giro. */
function giriDraft(model, k) {
    const raw = Object.keys(model.draft?.teams || {}).find(r => displayName(r) === nome(k));
    const out = new Map();
    if (!raw) return out;
    [...model.draft.teams[raw]].sort((a, b) => a.pick - b.pick).forEach((p, i) => out.set(p.name, i + 1));
    return out;
}

/* ---------- 1. ogni giornata: lo scarto finale ---------- */

function scartiSettimana(c, k, W) {
    const gs = c.cols.map((x, i) => ({ ...x, i, g: c.T[k].giornate[x.w] })).filter(x => x.g?.oppScore != null);
    if (!gs.length) return null;
    const n = c.cols.length, stretto = W < 600;
    const P = { l: 34, r: 6, t: 24, b: 48 }, H = stretto ? 270 : 310;
    const max = Math.max(...gs.map(x => Math.abs(x.g.score - x.g.oppScore)));
    const lim = Math.max(20, Math.ceil(max / 20) * 20);
    const ih = H - P.t - P.b;
    const y = v => P.t + ((lim - v) / (2 * lim)) * ih;
    const step = (W - P.l - P.r) / n, bw = Math.min(36, step * 0.64), lg = Math.min(20, step - 4);
    let s = `<rect x="${P.l}" y="${y(TIRATA)}" width="${W - P.l - P.r}" height="${y(-TIRATA) - y(TIRATA)}" rx="4" class="ls-tirata"/>`;
    for (const v of [-lim, -lim / 2, lim / 2, lim]) {
        s += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="ls-grid-l" stroke-dasharray="2 4"/>
              <text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" class="t-muted">${v > 0 ? '+' : '−'}${Math.abs(v)}</text>`;
    }
    s += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" class="ls-axis-l"/>`;
    // le etichette dei valori: tutte se c'e' posto, se no solo i due estremi
    const dd = gs.map(x => x.g.score - x.g.oppScore);
    const iMax = dd.indexOf(Math.max(...dd)), iMin = dd.indexOf(Math.min(...dd));
    c.cols.forEach((x, i) => {
        const cx = P.l + step * (i + 0.5);
        if (!gs.some(z => z.w === x.w)) s += `<rect x="${cx - bw / 2}" y="${y(0) - 18}" width="${bw}" height="36" rx="${Math.min(5, bw / 3)}" class="ls-vuota"/>`;
        if (!stretto || i % 2 === 0 || x.po) s += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" ${tinta(x)}>${stretto ? x.corta : x.lab}</text>`;
    });
    gs.forEach(({ w, g, i: posto, ...x }, i) => {
        const d = g.score - g.oppScore, cx = P.l + step * (posto + 0.5), x0 = cx - bw / 2;
        const top = y(Math.max(d, 0)), h = Math.max(2, Math.abs(y(d) - y(0)));
        const vinta = d > 0;
        s += `<rect x="${x0}" y="${top}" width="${bw}" height="${h}" rx="${Math.min(5, bw / 3)}"
                fill="${vinta ? col(k) : 'var(--bg-primary)'}" stroke="${g.po ? 'var(--accent-amber)' : col(k)}" stroke-width="${vinta && !g.po ? 0 : 2}" class="ls-hit"
                ${tt(`<b>${nomeGiornata({ w, ...x }, g)} · vs ${nome(g.opp)}</b><br>${f1(g.score)} – ${f1(g.oppScore)}<br>${vinta ? 'Won' : 'Lost'} by ${f1(Math.abs(d))}`)}/>`;
        if (!stretto || i === iMax || i === iMin) {
            s += `<text x="${cx}" y="${vinta ? top - 6 : top + h + 14}" text-anchor="middle" font-size="11" font-weight="700" class="t-strong">${vinta ? '+' : '−'}${f0(Math.abs(d))}</text>`;
        }
        if (g.opp) s += `<image href="${logo(g.opp)}" x="${cx - lg / 2}" y="${H - P.b + 10}" width="${lg}" height="${lg}" opacity=".9"/>`;
    });
    const regs = gs.filter(x => !x.g.po).map(x => ({ ...x, d: x.g.score - x.g.oppScore }));
    const vit = regs.filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0];
    const sco = regs.filter(x => x.d < 0).sort((a, b) => a.d - b.d)[0];
    return { svg: `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`, vit, sco };
}

/* ---------- 2. chi ha tenuto la rosa ---------- */

function rosaNelTempo(model, c, k) {
    const giri = giriDraft(model, k);
    const righe = [];
    let soloPanchina = 0;
    for (const rec of model.players.values()) {
        // i playoff si vedono, ma punti e "started every week" restano di
        // regular season, come nel resto della pagina
        const sett = c.cols.map(x => x.w).filter(w => rec.weeks[w]?.teamKey === k && c.T[k].giornate[w]);
        if (!sett.length) continue;
        if (!sett.some(w => rec.weeks[w].started)) { soloPanchina++; continue; }
        const tit = sett.filter(w => rec.weeks[w].started && w <= c.cfg.regularSeasonWeeks);
        righe.push({ rec, sett: new Set(sett), tit: tit.length, pts: tit.reduce((a, w) => a + rec.weeks[w].pts, 0) });
    }
    righe.sort((a, b) => b.pts - a.pts);
    let h = `<div class="ls-rt" style="--n:${c.cols.length}"><div class="ls-sg-angolo"></div>`;
    for (const x of c.cols) h += `<div class="ls-sg-h${x.po ? ' ls-sg-h--po' : ''}">${x.corta}</div>`;
    h += '<div class="ls-sg-h ls-rt-tot">pts</div>';
    const VISIBILI = 16;
    righe.forEach((r, i) => {
        const { rec } = r, pos = rec.position;
        const g = giri.get(rec.name);
        h += `<div class="ls-rt-row${i >= VISIBILI ? ' ls-rt-x' : ''}"><div class="ls-rt-n"><b>${esc(rec.name)}</b><small><span style="color:${ROLE_COL[pos] || 'inherit'}">${pos || ''}</span>${g ? `round ${g}` : 'added'}</small></div>`;
        for (const cl of c.cols) {
            const w = cl.w, x = rec.weeks[w], quando = nomeGiornata(cl, c.T[k].giornate[w]);
            if (!c.T[k].giornate[w]) { h += '<div class="ls-rt-c ls-rt-c--x"></div>'; continue; }
            if (!r.sett.has(w)) { h += '<div class="ls-rt-c"></div>'; continue; }
            if (!x.started) { h += `<div class="ls-rt-c ls-rt-c--b" ${tt(`<b>${quando} · ${esc(rec.name)}</b><br>On the bench · ${f1(x.pts)} pts`)}><i></i></div>`; continue; }
            const a = Math.round(16 + Math.min(1, Math.max(0, x.pts) / 30) * 74);
            h += `<div class="ls-rt-c ls-rt-c--s${cl.po ? ' ls-sg-c--po' : ''}" style="--c:${col(k)};--a:${a}%;${a > 60 && k === 'lasers' ? '--ink:#111' : ''}" ${tt(`<b>${quando} · ${esc(rec.name)}</b><br>Started · ${f1(x.pts)} pts${x.opponent ? ' vs ' + esc(x.opponent) : ''}`)}>${Math.round(x.pts)}</div>`;
        }
        h += `<div class="ls-rt-v">${f0(r.pts)}</div></div>`;
    });
    h += '</div>';
    const altre = righe.length - VISIBILI;
    if (altre > 0) h += `<button type="button" class="ls-more" data-n="${altre}">Show ${altre} more</button>`;
    const sempre = righe.filter(r => r.tit === c.reg.length).map(r => r.rec.name);
    return { html: `<div class="ls-sg-wrap ls-rt-wrap">${h}</div>`, n: righe.length, sempre, soloPanchina };
}

/* ---------- 3. draft o mercato, giornata per giornata ---------- */

function draftOMercato(model, c, k, W) {
    const giri = giriDraft(model, k);
    const tutte = c.cols.map(x => {
        const w = x.w;
        let dr = 0, me = 0;
        if (c.T[k].giornate[w]) for (const n of model.teamWeeks[k]?.[w]?.starters || []) {
            const p = Math.max(0, model.players.get(n)?.weeks[w]?.pts || 0);
            if (giri.has(n)) dr += p; else me += p;
        }
        return { ...x, dr, me, vuota: !c.T[k].giornate[w] };
    });
    const sett = tutte.filter(x => !x.po);   // i totali sono di regular season
    const stretto = W < 600, P = { l: 34, r: 6, t: 18, b: 22 }, H = stretto ? 220 : 250, n = tutte.length;
    const max = Math.max(...tutte.map(x => x.dr + x.me), 1);
    const top = Math.ceil(max / 50) * 50;
    const y = v => P.t + (1 - v / top) * (H - P.t - P.b);
    const step = (W - P.l - P.r) / n, bw = Math.min(34, step * 0.64);
    let s = '';
    for (let v = 0; v <= top; v += top / 2) s += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'ls-grid-l' : 'ls-axis-l'}" ${v ? 'stroke-dasharray="2 4"' : ''}/>
        <text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" class="t-muted">${v}</text>`;
    tutte.forEach((x, i) => {
        const cx = P.l + step * (i + 0.5), x0 = cx - bw / 2;
        if (!stretto || i % 2 === 0 || x.po) s += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" ${tinta(x)}>${stretto ? x.corta : x.lab}</text>`;
        if (x.vuota) { s += `<rect x="${x0}" y="${y(0) - 34}" width="${bw}" height="33" rx="3" class="ls-vuota"/>`; return; }
        const hd = y(0) - y(x.dr), hm = y(0) - y(x.me);
        const tip = tt(`<b>${nomeGiornata(x, c.T[k].giornate[x.w])}</b><br>Drafted ${f1(x.dr)} · Added ${f1(x.me)}<br>${Math.round((x.me / ((x.dr + x.me) || 1)) * 100)}% from players added in season`);
        if (hd > 0) s += `<rect x="${x0}" y="${y(x.dr)}" width="${bw}" height="${hd}" rx="3" fill="${col(k)}" class="ls-hit" ${tip}/>`;
        if (hm > 2) s += `<rect x="${x0}" y="${y(x.dr + x.me)}" width="${bw}" height="${hm - 2}" rx="3" fill="${col(k)}" fill-opacity=".38" class="ls-hit" ${tip}/>`;
        if (x.po) s += `<rect x="${x0 - 2}" y="${y(x.dr + x.me) - 2}" width="${bw + 4}" height="${hd + hm + 2}" rx="5" fill="none" stroke="var(--accent-amber)" stroke-width="1.5" pointer-events="none"/>`;
    });
    const tDr = sett.reduce((a, x) => a + x.dr, 0), tMe = sett.reduce((a, x) => a + x.me, 0);
    // il migliore fra gli aggiunti
    const per = new Map();
    for (const w of c.reg) for (const n of model.teamWeeks[k]?.[w]?.starters || []) {
        if (giri.has(n)) continue;
        per.set(n, (per.get(n) || 0) + Math.max(0, model.players.get(n)?.weeks[w]?.pts || 0));
    }
    const best = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
    const chiave = `<div class="ls-mk-key"><span><em style="background:${col(k)}"></em>Drafted</span><span><em style="background:${col(k)};opacity:.38"></em>Added in season</span></div>`;
    return { svg: chiave + `<svg class="ls-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`, q: tMe / ((tDr + tMe) || 1), best, conDraft: giri.size > 0 };
}

function disegnaSquadra(el, model, cc, k) {
    const W = Math.min(el.clientWidth || 1000, 1140);
    W_STRETTO = W < 600;
    const T = cc.T[k], o = cc.ordine, n = cc.reg.length;
    const rank = o.indexOf(k) + 1, capo = o[0], sec = o[1];
    const media = T.pf / (n || 1);
    const rankPF = [...KEYS].sort((a, b) => cc.T[b].pf - cc.T[a].pf).indexOf(k) + 1;
    let hero;
    if (rank === 1) {
        const gap = T.w - cc.T[sec].w;
        hero = gap > 0 ? `${tm(k)} lead the league at ${T.w}–${T.l}, ${plur(gap, 'game', 'games')} clear.`
            : `${tm(k)} lead the league at ${T.w}–${T.l}, level on wins with ${tm(sec)}.`;
    } else {
        const dietro = cc.T[capo].w - T.w;
        hero = dietro > 0 ? `${tm(k)} are ${ordinale(rank)} at ${T.w}–${T.l}, ${plur(dietro, 'game', 'games')} behind ${tm(capo)}.`
            : `${tm(k)} are ${ordinale(rank)} at ${T.w}–${T.l}, level on wins with ${tm(capo)}.`;
    }
    const finale = cc.T[k].giornate[cc.cfg.superBowlWeek], sb = finale?.sb ? finale : null;
    const heroSub = `${f1(media)} points a week, the ${rankPF === 1 ? 'best' : ordinale(rankPF) + ' best'} in the league; ` +
        `${f0(T.persi)} left on the bench.` + (sb?.esito === 'W' ? ' Super Bowl champions.' : sb?.esito === 'L' ? ' Lost the Super Bowl.' : '');

    const SC = scartiSettimana(cc, k, W);
    const RT = rosaNelTempo(model, cc, k);
    const DM = draftOMercato(model, cc, k, W);
    const TMu = treemapUno(model, cc, k, W, W < 600 ? 320 : 380, W < 600 ? 10 : 14);

    // risposte
    let aSc = '';
    // con una vittoria sola (o una sconfitta sola) "la piu' larga" non ha senso
    const vinte = T.w, perse = T.l;
    if (SC?.vit && SC?.sco) aSc = `${vinte === 1 ? 'Their only win' : 'Biggest win'}: week ${SC.vit.w}, by ${f0(SC.vit.d)} over ${tm(SC.vit.g.opp)}. ` +
        `${perse === 1 ? 'Their only loss' : 'Worst loss'}: week ${SC.sco.w}, by ${f0(-SC.sco.d)} to ${tm(SC.sco.g.opp)}.`;
    else if (SC?.vit) aSc = `Unbeaten: the biggest win was week ${SC.vit.w}, by ${f0(SC.vit.d)} over ${tm(SC.vit.g.opp)}.`;
    else if (SC?.sco) aSc = `Still looking for a win; the closest was week ${SC.sco.w}.`;
    let da = cc.bump[cc.bump.length - 1]?.wk;
    for (let i = cc.bump.length - 1; i >= 0 && cc.bump[i].rank[k] === rank; i--) da = cc.bump[i].wk;
    const prime = cc.bump.filter(b => b.rank[k] === 1).length;
    const aBump = (da === cc.bump[0]?.wk ? `${tm(k)} have been ${ordinale(rank)} all season` : `${tm(k)} have been ${ordinale(rank)} since week ${da}`) +
        (rank !== 1 && prime ? `, after ${plur(prime, 'week', 'weeks')} on top.` : '.') +
        (cc.bumpPo.length && cc.bumpPo[cc.bumpPo.length - 1].sb ? ` Final place: ${ordinale(cc.bumpPo[cc.bumpPo.length - 1].rank[k])}.` : '');
    const q1 = TMu.ord.length ? TMu.ord[0][1] / TMu.tot : 0;
    const q3 = TMu.ord.slice(0, 3).reduce((a, [, v]) => a + v, 0) / (TMu.tot || 1);
    const aTm = TMu.ord.length ? `${esc(TMu.ord[0][0])} has scored ${Math.round(q1 * 100)}% of the starter points; the top three, ${Math.round(q3 * 100)}%.` : '';
    const aRt = `${Cap(plur(RT.n, 'player has', 'players have'))} started for ${tm(k)}` +
        (RT.sempre.length === 0 ? '; nobody has started every week.'
            : RT.sempre.length <= 3 ? `; only ${RT.sempre.map(esc).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${RT.sempre.length === 1 ? 'has' : 'have'} started every week.`
            : `; ${parola(RT.sempre.length)} have started every week.`);
    const aDm = DM.conDraft
        ? (DM.best ? `${Math.round(DM.q * 100)}% of the starter points come from players added in season; the best of them, ${esc(DM.best[0])}, ${f0(DM.best[1])}.`
            : `Every starter point has come from the draft.`)
        : '';

    // la stagione nel riquadro della pagina squadra (js/sections/team.js)
    const ultima = cc.reg[n - 1];
    const chiusa = KEYS.some(x => cc.T[x].giornate[cc.cfg.superBowlWeek]?.esito);
    const esiti = cc.reg.map(w => T.giornate[w]?.esito).filter(Boolean);
    const inFila = esiti.length - 1 - esiti.findLastIndex(e => e !== esiti[esiti.length - 1]);
    const cosa = { W: ['win', 'wins'], L: ['loss', 'losses'], T: ['tie', 'ties'] }[esiti[esiti.length - 1]];
    const aSt = !chiusa ? (inFila > 1 && cosa ? `${Cap(plur(inFila, ...cosa))} in a row, through week ${ultima}.` : `Through week ${ultima}.`)
        : sb?.esito === 'W' ? `${tm(k)} won the Super Bowl.`
        : sb?.esito === 'L' ? `${tm(k)} went to the Super Bowl and lost it.`
        : `${tm(k)} finished ${ordinale(rank)} in the regular season.`;
    // al ridimensionamento il riquadro resta quello: si adatta col CSS
    const id = `${k}-${model.year}`;
    const gia = el.querySelector(`.ls-stagione[data-id="${id}"]`);

    el.innerHTML = `
        <header class="ls-hero">
            <h2 class="ls-hero-t">${hero}</h2>
            <p>${heroSub}</p>
        </header>
        ${SC ? blocco({ q: 'How did each week go?', a: aSc, body: SC.svg, how: `One bar per game, the final margin: filled for a win, hollow for a loss, under it the opponent. Inside the amber band the game was decided by fewer than ${TIRATA} points. Playoff games have an amber outline, dashed bars are still to play.` }) : ''}
        ${cc.bump.length > 1 ? blocco({ q: 'Where have they stood?', a: aBump, body: bumpChart(cc, W, k), how: 'Rank after every week, by wins and then points. The number in each dot is the wins so far; the faint lines are the other three teams. ' + NOTA_BUMP }) : ''}
        ${blocco({ q: chiusa ? `The ${model.year} season` : 'This season', a: aSt, body: '<div class="ls-stagione"><div class="loading-state"><div class="spinner"></div></div></div>' })}
        ${blocco({ q: 'Who is carrying the team?', a: aTm, body: TMu.svg, how: 'Every player who started, sized by the points he scored as a starter for this team. A team built on one tile is one injury away from trouble.' })}
        ${blocco({ q: 'Who has held a spot?', a: aRt, body: RT.html, how: `A row for every player who started at least once: a filled square is a start, brighter the more he scored; a dot is a week on the bench; empty means he was not on the roster, dashed that the week is still to play. The points are regular season only.${RT.soloPanchina ? ` ${Cap(plur(RT.soloPanchina, 'more player', 'more players'))} sat on the bench without ever starting.` : ''}` })}
        ${DM.conDraft ? blocco({ q: 'Draft or market?', a: aDm, body: DM.svg, how: 'Starter points week by week, split between the players this team drafted and the ones it added during the season, trades included. Dashed bars are still to play; playoff weeks have an amber outline and are not in the percentage.' }) : ''}
    `;
    const posto = el.querySelector('.ls-stagione');
    if (gia) posto.replaceWith(gia);
    else { posto.dataset.id = id; montaStagione(posto, k, model.year); }
    el.querySelector('.ls-more')?.addEventListener('click', (e) => {
        const b = e.currentTarget, wrap = b.closest('.ls-rt-wrap');
        const aperta = wrap.classList.toggle('ls-rt--tutti');
        b.textContent = aperta ? 'Show fewer' : `Show ${b.dataset.n} more`;
    });
}

/* ============================== montaggio ============================== */

let W_STRETTO = false;

function disegna(el, model, cc) {
    // "Scoring Consistency" sta fra i grafici in cima, fuori dalla storia
    const cima = el.closest('.an-league')?.querySelector('#an-ridge');
    if (cima) {
        const w = Math.min(cima.clientWidth || 1000, 1140);
        cima.innerHTML = ridgeline(cc, w);
    }
    const W = Math.min(el.clientWidth || 1000, 1140);
    W_STRETTO = W < 600;
    const W2 = W > 860 ? (W - 40) / 2 : W;
    const R = risposte(cc);
    const draft = draftBoard(model, cc);
    const H2 = h2h(cc), CG = closeGames(cc, W2), TM = treemaps(model, cc, W), SK = sankey(model, cc, W);
    const frase = (rec) => {
        const ks = Object.keys(rec).filter(k => rec[k].w + rec[k].l);
        if (!ks.length) return 'No game has been decided by fewer than ten points.';
        const a = ks.reduce((p, k) => (rec[k].w - rec[k].l > rec[p].w - rec[p].l ? k : p));
        const b = ks.reduce((p, k) => (rec[k].w - rec[k].l < rec[p].w - rec[p].l ? k : p));
        return `${tm(a)} are ${rec[a].w}–${rec[a].l} in close games` + (a !== b ? `; ${tm(b)} are ${rec[b].w}–${rec[b].l}.` : '.');
    };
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
        <div class="ls-two">
            ${blocco({ q: 'Who owns whom?', a: H2.top ? `${tm(H2.top.a)} own ${tm(H2.top.b)}: ${H2.top.m.w}–${H2.top.m.l} this season.` : 'No series has a clear owner yet.', body: H2.html, how: 'Read across: each row is a team\'s record against the team in that column, with the average margin underneath.' })}
            ${blocco({ q: 'Who wins the close ones?', a: frase(CG.rec), body: CG.svg, how: `Every game is a dot at its final margin: filled for a win, hollow for a loss. Inside the band the game was decided by fewer than ${TIRATA} points, which is close to a coin flip.` })}
        </div>
        ${blocco({ q: 'Who is carrying each team?', a: TM.best ? `${esc(TM.best.n)} has scored ${Math.round(TM.best.q * 100)}% of ${tm(TM.best.k)}${nome(TM.best.k).endsWith('s') ? '\'' : '\'s'} starter points.` : '', body: TM.html, how: 'Every player who started, sized by the points he scored as a starter for that team. A team built on one tile is a team one injury away from trouble.' })}
        ${blocco({ q: 'Which NFL teams feed the league?', a: SK.best ? `${SK.top} has fed the league the most, ${f0(SK.topV)} points; the biggest single pipe is ${SK.best.t} to ${tm(SK.best.k)}, ${f0(SK.best.v)}.` : '', body: SK.svg, how: 'Starter points by the NFL team the player plays for today, flowing into the league team that started him.' })}
        <div class="ls-two">
            ${blocco({ q: 'Where do the points come from?', a: R.mekko, body: mekko(cc, W2), how: 'Column width is the team\'s starter points, the slices are each position\'s share. The small number is the gap from the league\'s share.' })}
            ${blocco({ q: 'Who is hot right now?', a: R.slope, body: slope(cc, W2), how: 'Season average on the left, the last three weeks on the right.' })}
        </div>
        ${blocco({ q: 'Who is starting the wrong players?', a: R.bench, body: benchStrips(cc, W), how: 'One bar per week: the gap between the lineup that was started and the best one available. Filled for a win, hollow for a loss. A red dot marks a loss the best lineup would have won. The dashed ones are still to play; playoff weeks have an amber outline and stay out of the total.' })}
        ${draft ? blocco({ q: 'Which picks paid off?', a: `Best pick: <span class="tm" style="--tm:${col(draft.top.k)}">${esc(draft.top.p.name)}</span>, round ${draft.top.g + 1}, ${f0(draft.top.d)} points over the middle pick of his round.`, body: draft.html, how: 'Each pick in its real slot. Green means the player scored more for his team than the middle pick of that round, red means less. Points count only while he was on the team that drafted him.' }) : ''}
    `;
}

let corrente = null;
let rt = null;
if (typeof window !== 'undefined') addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
        if (!corrente?.el.isConnected) return;
        if (corrente.key) disegnaSquadra(corrente.el, corrente.model, corrente.cc, corrente.key);
        else disegna(corrente.el, corrente.model, corrente.cc);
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
    corrente = { el, model, cc };
    disegna(el, model, cc);
    return true;
}

/**
 * La storia di una squadra sola, in cima alla tab Trends della vista squadra.
 * Falso se non c'e' ancora una giornata giocata.
 */
export function montaStoriaSquadra(el, model, key) {
    if (!el || !model || !KEYS.includes(key)) return false;
    const cc = conti(model);
    if (!cc.reg.length || !cc.T[key]) { el.innerHTML = ''; return false; }
    corrente = { el, model, cc, key };
    disegnaSquadra(el, model, cc, key);
    return true;
}
