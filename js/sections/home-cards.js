/**
 * Le card della home nuova (js/sections/home-v2.js) e la galleria del Home
 * card lab (preview-home-lab.html, vista "All cards").
 *
 * Card nuove e rifatte con lo stesso stile del mosaico (`.mosaic`,
 * `.mosaic-card` di main.css), sui dati VERI: Firebase per l'archivio,
 * l'API della lega ESPN per la giornata in corso. Quando ESPN non risponde (o
 * la lega non gioca) le card "live" ripiegano sull'ultima giornata archiviata.
 *
 * Nella galleria ci sono anche card che il sito non usa e le simulazioni
 * (hero "Live", probabilità dei seed): servono a vedere le animazioni, e sono
 * dichiarate come tali. Il CSS sta in main.css col prefisso `hl-`.
 */

import { displayName, teamNameHTML, fetchFantasyData, getSeasonConfig, CURRENT_SEASON } from '../data.js?v=601';
import { currentScoreBugHTML } from '../ui/score-bug-current.js?v=3';
import { refitTeamNames } from '../utils/team-abbr.js?v=502';
import { getHonorsBundle } from '../data/honors.js?v=731';
import { getManagerDNA, archetypeFor } from '../data/manager-dna.js?v=3';
import { getWaiverMoves } from '../data/waiver-moves.js?v=132';
import { getLeagueData, TEAM_KEY_LIST } from '../data/league-data.js?v=593';
import { TEAM_KEYS, TEAM_PALETTE, TEAM_LOGO_SCALE } from '../data/team-config.js?v=539';
import { seasonStarted, weeklyStandings } from '../data/season-story.js?v=51';
import { fetchLeagueWeek, fetchSeasonSchedule } from '../data/espn-fantasy.js?v=184';
import { getWeekSchedule } from '../data/nfl-schedule.js?v=561';
import { getWinProbCalib, matchupWinProb } from '../data/win-prob.js?v=3';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { revealOnScroll } from '../utils/motion.js?v=3';

// ─── Squadre ─────────────────────────────────────────────────────

const NAMES = { capi: 'Capi dei Pianeti', lasers: 'Lasers', oscurus: 'Oscurus', sommo: 'Sommo' };
const ABBR = { capi: 'CDP', lasers: 'LAS', oscurus: 'OSC', sommo: 'SOM' };
const WALL = { capi: 'C.D.P', lasers: 'LASERS', oscurus: 'OSCURUS', sommo: 'SOMMO' };
export const T = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, {
    key: k, name: NAMES[k], abbr: ABBR[k],
    logo: `Team%20Logo/team_${k}.svg`,
    color: TEAM_PALETTE[k].identity, bright: TEAM_PALETTE[k].bright, ink: TEAM_PALETTE[k].ink,
    scale: TEAM_LOGO_SCALE[k] || 1,
}]));
export const keyOf = (raw) => TEAM_KEYS[displayName(raw)] || null;
const wallpaper = (a, b) => `Wallpapers/GameCenterHorizontal_${WALL[a]}_${WALL[b]}.png`;

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const P = (v) => parseFloat(v) || 0;
export const f1 = (n) => (+n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const f0 = (n) => Math.round(n).toLocaleString('en-US');
export const logoImg = (k, cls = '') => `<img class="${cls}" src="${T[k].logo}" alt="" style="scale:${T[k].scale}" onerror="this.style.visibility='hidden'">`;
export const teamVars = (k) => `--tc:${T[k].color};--tb:${T[k].bright};--ti:${T[k].ink}`;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Funzione di ripartizione della normale standard (Abramowitz-Stegun). */
function phi(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
}
/** Normale casuale (Box-Muller). */
function randn() {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ─── Dati ────────────────────────────────────────────────────────

function weeksOf(season) {
    const s = new Set();
    TEAM_KEY_LIST.forEach(k => (season.perTeam[k]?.games || []).forEach(g => { if (g.pts > 0 || g.oppPts > 0) s.add(g.week); }));
    return [...s].sort((a, b) => a - b);
}

/** Le sfide di una giornata dall'archivio, una per coppia. */
export function pairsOfWeek(season, week) {
    const seen = new Set(), out = [];
    TEAM_KEY_LIST.forEach(k => {
        if (seen.has(k)) return;
        const g = season.perTeam[k]?.games.find(x => x.week === week);
        if (!g?.opp) return;
        seen.add(k); seen.add(g.opp);
        out.push({ a: k, b: g.opp, sa: g.pts, sb: g.oppPts });
    });
    return out;
}

function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/** Starter normalizzati per lo X-ray e i top performer. */
export function startersOf(team) {
    return (team?.starters || []).map(p => ({
        name: p.name, slot: String(p.position || p.position_in_team || '').toUpperCase(),
        pos: String(p.position_in_team || p.position || '').toUpperCase(),
        nfl: p.nfl_team || '', pts: P(p.fantasy_points),
        proj: p.projected_points != null ? P(p.projected_points) : null,
        started: !!p.started, state: p.game_state || '', kickoff: p.kickoff || '',
    }));
}

/**
 * Il tabellone NFL della giornata per `fetchLeagueWeek`: senza, nessun
 * giocatore risulta "in campo" (lo stato della partita viene da qui) e la
 * probabilità di vittoria non si può calcolare. Ha un tetto suo: se ESPN non
 * risponde in fretta si va avanti senza, invece di perdere la lega intera.
 */
export async function tabelloneNfl(week) {
    try { return (await withTimeout(getWeekSchedule(CURRENT_SEASON, week), 3000)) || new Map(); }
    catch { return new Map(); }
}

export async function loadAll() {
    const league = await getLeagueData();
    const season = [...league.seasons].reverse().find(seasonStarted) || league.seasons.at(-1);
    const year = String(season.year);
    const played = weeksOf(season);
    const lastWeek = played.at(-1) || 1;
    const cfg = getSeasonConfig(year);

    // Tutto quello che serve dopo la lega parte INSIEME: prima andavano in
    // fila (ESPN, poi la calibrazione, poi Firebase, poi premi e DNA, poi il
    // calendario) e la home aspettava la somma dei tempi invece del piu' lungo.
    // La giornata ESPN in corso (solo stagione corrente). Se non arriva, null.
    const liveP = (String(CURRENT_SEASON) === year || !season.complete)
        ? withTimeout(fetchLeagueWeek(CURRENT_SEASON, null, tabelloneNfl, { vetrina: true }), 7000)
            .then(r => (r?.drafted && r.matchups?.length) ? r : null)
            .catch(e => { console.warn('[lab] ESPN non raggiungibile:', e.message); return null; })
        : Promise.resolve(null);
    const calibP = liveP.then(l => l ? getWinProbCalib().catch(() => null) : null);
    const fantasyP = fetchFantasyData(year).catch(() => null);

    // Il mercato NON si aspetta: sono una ventina di richieste ESPN per una
    // card che sta sotto la prima schermata. Parte subito, e home-v2 la mette
    // al suo posto quando arriva (`D.waiversP`); `D.waivers` resta null fino
    // ad allora.
    const waiversP = withTimeout(getWaiverMoves(year), 15000).catch(() => null);
    const base = { league, season, year, played, lastWeek, cfg };
    const schedP = season.complete ? Promise.resolve({ weeks: [], source: 'complete' }) : remainingSchedule(base);

    const [live, calib, fantasy, bundle, dna, sched] = await Promise.all([
        liveP, calibP, fantasyP,
        getHonorsBundle(year).catch(() => null),
        getManagerDNA().catch(() => null),
        schedP,
    ]);
    const archiveWeek = fantasy?.weeks?.[String(lastWeek)]?.matchups || [];

    const D = { ...base, live, calib, fantasy, archiveWeek, bundle, dna, sched, waivers: null, waiversP };
    waiversP.then(w => { D.waivers = w; });
    return D;
}

/**
 * Le due sfide dell'hero in un modello unico, che sia la giornata ESPN o
 * l'archivio: { a, b, sa, sb, pa, pb, leftA, leftB, state, raw }.
 */
export function heroDuels(D) {
    if (D.live) {
        return D.live.matchups.map(m => {
            const a = keyOf(m.team1.name), b = keyOf(m.team2.name);
            const st1 = startersOf(m.team1), st2 = startersOf(m.team2);
            const started = [...st1, ...st2].some(p => p.started);
            const closed = m.winner && m.winner !== 'UNDECIDED';
            const left = (st) => st.filter(p => p.state !== 'post' && !(p.started && p.state === '')).filter(p => p.state !== 'in').length;
            return {
                a, b, sa: P(m.team1.score), sb: P(m.team2.score),
                pa: P(m.team1.projected_score), pb: P(m.team2.projected_score),
                leftA: left(st1), leftB: left(st2),
                state: closed ? 'final' : started ? 'live' : 'pre',
                raw: m, week: D.live.week, source: 'ESPN',
            };
        }).filter(d => d.a && d.b);
    }
    return pairsOfWeek(D.season, D.lastWeek).map(p => ({
        ...p, pa: p.sa * (0.88 + Math.random() * 0.2), pb: p.sb * (0.88 + Math.random() * 0.2),
        leftA: 0, leftB: 0, state: 'final', raw: null, week: D.lastWeek, source: 'archive',
    }));
}

/** Prossimo kickoff: dai titolari ESPN se ci sono, se no giovedì 20:15 ET. */
function nextKickoff(D) {
    const now = Date.now();
    const fromEspn = (D.live?.matchups || [])
        .flatMap(m => [...startersOf(m.team1), ...startersOf(m.team2)])
        .map(p => Date.parse(p.kickoff)).filter(t => t > now).sort((a, b) => a - b)[0];
    if (fromEspn) return { at: fromEspn, real: true };
    // Stima: il prossimo giovedì alle 20:15 di New York.
    const tz = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' });
    const off = /EDT/.test(tz) ? 4 : 5;
    const d = new Date();
    for (let i = 0; i < 8; i++) {
        const c = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + i, 20 + off, 15));
        // il giorno della settimana va letto a New York: giovedì = 4
        const dowNY = new Date(c.getTime() - off * 3600e3).getUTCDay();
        if (dowNY === 4 && c.getTime() > now) return { at: c.getTime(), real: false };
    }
    return { at: now + 3 * 864e5, real: false };
}

// ─── Scaffolding ─────────────────────────────────────────────────

/**
 * Card del lab: la stessa `.mosaic-card` del sito più un'etichetta che dice
 * cos'è (NEW / REDESIGN), da dove arrivano i dati e cosa si può toccare.
 */
function labCard({ id, n, tag = 'NEW', name, note, span = 'half', cls = '', glow, kicker, title, body, cta, href = '#', style = '' }) {
    return `
    <article class="mosaic-card mc-${span} hl-card ${cls}" id="${id}" data-lab="${id}"
             style="${glow ? `--card-glow:${glow};` : ''}${style}">
        <div class="hl-tag"><b>${String(n).padStart(2, '0')}</b><span class="hl-tag-kind hl-tag-kind--${tag.toLowerCase()}">${tag}</span>${esc(name)}</div>
        ${kicker ? `<span class="mc-kicker">${kicker}</span>` : ''}
        ${title ? `<h2 class="mc-title">${title}</h2>` : ''}
        <div class="mc-body">${body}</div>
        ${cta ? `<a class="mc-cta" href="${href}">${cta} <span aria-hidden="true">→</span></a>` : ''}
        ${note ? `<p class="hl-note">${note}</p>` : ''}
    </article>`;
}

// ═══ 01 · HERO v2 ════════════════════════════════════════════════

/*
 * Seconda versione. Il marchio resta al centro come nell'hero di oggi; sotto
 * entrano i due tabelloni VERI del Live (`currentScoreBugHTML`, lo stesso
 * modulo di #live e della home: nessuna grafica nuova da imparare) e la linea
 * della giornata NFL — giovedì, domenica 13, domenica 16, SNF, MNF — che dice
 * quanta settimana resta: ogni tratto è largo quanto i titolari che giocano
 * in quella fascia, e si riempie man mano che finiscono.
 */
let hero = { mode: 'auto', duels: [], timer: null, prog: 0 };

const SLOTS = [
    { id: 'thu', label: 'Thursday' }, { id: 'sat', label: 'Saturday' },
    { id: 'early', label: 'Sun 1 PM' }, { id: 'late', label: 'Sun 4 PM' },
    { id: 'snf', label: 'Sunday night' }, { id: 'mon', label: 'Monday night' },
];
// distribuzione tipica dei 36 titolari, per le simulazioni e l'archivio
const SLOT_TYPICAL = { thu: 3, sat: 0, early: 20, late: 7, snf: 3, mon: 3 };

/** Fascia della giornata NFL di un kickoff, letta all'ora di New York. */
function slotOf(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
        .formatToParts(d).map(x => [x.type, x.value]));
    const h = +p.hour;
    if (p.weekday === 'Sun') return h < 15 ? 'early' : h < 19 ? 'late' : 'snf';
    return { Wed: 'thu', Thu: 'thu', Fri: 'sat', Sat: 'sat', Mon: 'mon', Tue: 'mon' }[p.weekday] || null;
}

/** I tratti della linea: [{ id, label, n, done, live }] */
export function weekSlots(D, mode, prog) {
    const out = Object.fromEntries(SLOTS.map(s => [s.id, { ...s, n: 0, done: 0, live: 0 }]));
    if (mode === 'auto' && D.live) {
        D.live.matchups.flatMap(m => [...startersOf(m.team1), ...startersOf(m.team2)]).forEach(p => {
            const s = out[slotOf(p.kickoff)];
            if (!s) return;
            s.n++;
            if (p.state === 'post') s.done++;
            else if (p.state === 'in') s.live++;
        });
    } else {
        // simulazione / archivio: la distribuzione tipica, riempita fino a `prog`
        const total = Object.values(SLOT_TYPICAL).reduce((a, b) => a + b, 0);
        let left = Math.round(total * prog);
        SLOTS.forEach(({ id }) => {
            const s = out[id];
            s.n = SLOT_TYPICAL[id];
            s.done = Math.min(s.n, left);
            left -= s.done;
        });
        if (mode === 'live') {
            const open = SLOTS.map(x => out[x.id]).find(s => s.n && s.done < s.n);
            if (open) open.live = 1;
        }
    }
    return SLOTS.map(s => out[s.id]).filter(s => s.n > 0);
}

export function weekLineHTML(slots) {
    const n = slots.reduce((a, s) => a + s.n, 0);
    const done = slots.reduce((a, s) => a + s.done, 0);
    return `
    <div class="hl2-wk">
        <div class="hl2-wk-bar">${slots.map(s => `
            <div class="hl2-wk-seg${s.live ? ' is-live' : ''}${s.done === s.n ? ' is-done' : ''}" style="--n:${s.n};--f:${(s.done / s.n) * 100}%">
                <i></i><span>${s.label}</span>
            </div>`).join('')}
        </div>
        <p class="hl2-wk-sum"><b>${done}</b> of ${n} starters have played${slots.some(s => s.live) ? ' · <em>games in progress</em>' : ''}</p>
    </div>`;
}

export function heroBugHTML(d) {
    const pre = d.state === 'pre';
    const side = (k, score, proj, win, lato) => {
        const val = `<span class="pts-val${pre ? ' proj-pts' : ''}" data-v="${(pre ? proj : score).toFixed(2)}">${f1(pre ? proj : score)}</span>`;
        const small = d.state === 'live' ? `<small class="pts-proj" title="projected">${f1(proj)}</small>` : '';
        return {
            nameHTML: teamNameHTML(T[k].name), logo: T[k].logo, color: T[k].color, winner: win,
            scoreHTML: lato === 'l' ? `${small}${val}` : `${val}${small}`,
        };
    };
    const p = duelProb(d);
    const sa = pre ? d.pa : d.sa, sb = pre ? d.pb : d.sb;
    return currentScoreBugHTML({
        left: side(d.a, d.sa, d.pa, sa >= sb, 'l'),
        right: side(d.b, d.sb, d.pb, sb >= sa, 'r'),
        mid: d.state === 'final' ? 'final' : d.state === 'live' ? 'live' : 'vs',
        probPct: d.state === 'final' ? (d.sa + d.sb ? (d.sa / (d.sa + d.sb)) * 100 : 50) : p * 100,
    });
}

/** Probabilità che vinca A: la calibrazione vera se c'è, se no una normale. */
export function duelProb(d) {
    if (d.state === 'final') return d.sa === d.sb ? 0.5 : (d.sa > d.sb ? 1 : 0);
    if (d.raw && hero.calib && hero.mode === 'auto') {
        const wp = matchupWinProb(d.raw.team1, d.raw.team2, hero.calib);
        if (wp.ready && !wp.settled) return wp.p1;
    }
    // Approssimazione del lab: quel che resta vale la quota di proiezione
    // ancora aperta; la dispersione scala con la sua radice (27,5 è l'errore
    // misurato sui totali di squadra, vedi win-prob.js).
    const left = d.state === 'pre' ? 1 : (d.left01 ?? 1);
    const mean = d.state === 'pre' ? d.pa - d.pb : (d.sa + d.pa * left) - (d.sb + d.pb * left);
    return phi(mean / (27.5 * Math.sqrt(Math.max(0.02, left))));
}

function heroHTML(D) {
    return `
    <article class="mosaic-card mc-hero hl-hero hl2-hero" id="lab-hero" data-lab="lab-hero">
        <div class="hl-tag"><b>01</b><span class="hl-tag-kind hl-tag-kind--redesign">REDESIGN v2</span>Hero · matchday</div>
        <div class="mc-hero-grid"></div>
        <div class="hl2-hero-in">
            <span class="mc-pill hl2-pill" id="hl-hero-pill">Season ${D.year}</span>
            <h1 class="mc-wordmark hl2-word">
                <span class="mc-word mc-word--outline">Topina</span>
                <span class="mc-word mc-word--fill">League</span>
            </h1>
            <div class="hl2-bugs" id="hl-hero-bugs"></div>
            <div id="hl-hero-week"></div>
        </div>
        <p class="hl-note" id="hl-hero-note"></p>
    </article>`;
}

function paintHero(D, animate = false) {
    const wrap = document.getElementById('hl-hero-bugs');
    const old = [...wrap.querySelectorAll('.pts-val')].map(e => P(e.dataset.v));
    wrap.innerHTML = hero.duels.map(heroBugHTML).join('');
    if (animate) {
        [...wrap.querySelectorAll('.pts-val')].forEach((el, i) => {
            const to = P(el.dataset.v);
            if (old[i] == null || Math.abs(to - old[i]) < 0.05) return;
            el.dataset.v = old[i];
            el.textContent = f1(old[i]);
            rollNum(el, to);
            el.closest('.gc-banner-score')?.classList.add('hl2-bump');
        });
    }
    refitTeamNames(wrap);
    const st = hero.duels.some(d => d.state === 'live') ? 'live' : hero.duels.every(d => d.state === 'final') ? 'final' : 'pre';
    const week = hero.duels[0]?.week;
    document.getElementById('hl-hero-pill').innerHTML = {
        live: `<i class="hl-live-dot"></i>Week ${week} · Live`, final: `Week ${week} · Final`, pre: `Week ${week} · Kickoff soon`,
    }[st];
    const prog = hero.mode === 'auto' ? (st === 'final' ? 1 : st === 'pre' ? 0 : 0.5)
        : hero.mode === 'pre' ? 0 : hero.mode === 'final' ? 1 : hero.prog;
    document.getElementById('hl-hero-week').innerHTML = weekLineHTML(weekSlots(D, D.live && hero.mode === 'auto' ? 'auto' : hero.mode, prog));
}

/** Porta un numero al valore nuovo contando (scrive in `el`). */
function rollNum(el, to, ms = 900) {
    const from = P(el.dataset.v);
    el.dataset.v = to;
    if (reduced() || Math.abs(to - from) < 0.05) { el.textContent = f1(to); return; }
    const t0 = performance.now();
    const tick = (t) => {
        if (+el.dataset.v !== +to) return;
        const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        el.textContent = f1(from + (to - from) * e);
        if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}

function setHeroMode(mode, D) {
    hero.mode = mode;
    clearInterval(hero.timer);
    const base = heroDuels(D);
    const note = document.getElementById('hl-hero-note');
    const week = base[0]?.week;
    if (mode === 'auto') {
        hero.duels = base;
        note.textContent = D.live
            ? `Real data · ESPN week ${week}. Win % from the site's calibrated model; the line under the scores is built from every starter's kickoff.`
            : `ESPN not reachable here: last archived week (${week}). Use the buttons in the bar to see the other states.`;
    } else {
        hero.duels = base.map(d => {
            const ta = d.sa || d.pa || 110, tb = d.sb || d.pb || 110;
            const pa = d.pa || ta, pb = d.pb || tb;
            if (mode === 'pre') return { ...d, raw: null, state: 'pre', sa: 0, sb: 0, pa, pb };
            if (mode === 'final') return { ...d, raw: null, state: 'final', sa: ta, sb: tb };
            return { ...d, raw: null, state: 'live', ta, tb, pa, pb, sa: ta * 0.3, sb: tb * 0.3, left01: 0.7 };
        });
        hero.prog = 0.3;
        note.textContent = `Simulation of the "${mode}" state on the real week ${week} matchups: the numbers are invented to show the animation.`;
    }
    paintHero(D);
    if (mode === 'live') {
        hero.timer = setInterval(() => {
            const d = hero.duels[Math.floor(Math.random() * hero.duels.length)];
            if (d.state !== 'live') return;
            const delta = Math.random() < 0.25 ? 6 + Math.random() * 3 : 0.4 + Math.random() * 3.5;
            if (Math.random() < 0.5) d.sa = Math.min(d.ta, d.sa + delta); else d.sb = Math.min(d.tb, d.sb + delta);
            d.left01 = Math.max(0, 1 - ((d.sa / d.ta) + (d.sb / d.tb)) / 2);
            if (d.left01 < 0.01) d.state = 'final';
            hero.prog = 1 - hero.duels.reduce((s, x) => s + (x.state === 'final' ? 0 : x.left01), 0) / hero.duels.length;
            paintHero(D, true);
            if (hero.duels.every(x => x.state === 'final')) setTimeout(() => hero.mode === 'live' && setHeroMode('live', D), 3000);
        }, 1400);
    }
}

function mountHero(D) {
    hero.calib = D.calib;
    setHeroMode('auto', D);
    document.querySelectorAll('[data-hero-mode]').forEach(b => b.addEventListener('click', () => {
        document.querySelectorAll('[data-hero-mode]').forEach(x => x.classList.toggle('is-on', x === b));
        setHeroMode(b.dataset.heroMode, D);
    }));
}

// ═══ 02 · VIDEO BOARD (maxischermo v2) ═══════════════════════════

/*
 * Il maxischermo rifatto: non più LED a puntini ma il pannello di uno stadio
 * moderno — slide grandi in carattere da trasmissione, una barra a segmenti
 * che avanza come le storie (e si tocca per saltare), un nastro sotto con
 * le notizie separate dal colore della squadra.
 */
function vbSlides(D) {
    const duels = heroDuels(D);
    const st = D.season.standings.slice(0, 4).map(s => ({ k: keyOf(s.name), w: s.w, l: s.l, pf: P(s.pf) }));
    const potw = topPerformers(D)[0];
    const sg = TEAM_KEY_LIST.flatMap(k => (D.season.perTeam[k]?.games || []).map(g => ({ ...g, k })));
    const all = allGames(D);
    const sHigh = sg.reduce((a, g) => (g.pts > (a?.pts || 0) ? g : a), null);
    const aHigh = all.reduce((a, g) => (g.pts > (a?.pts || 0) ? g : a), null);
    const sRout = sg.reduce((a, g) => (g.margin > (a?.margin || 0) ? g : a), null);
    const aRout = all.reduce((a, g) => (g.margin > (a?.margin || 0) ? g : a), null);
    const status = (d) => ({ live: 'Live', final: 'Final', pre: 'Projected' }[d.state]);
    const slides = [
        {
            name: 'Scores', acc: T[duels[0]?.a]?.color, html: `
            <div class="hl-vb-label">Week ${duels[0]?.week} · Scores</div>
            <div class="hl-vb-games">${duels.map(d => {
                const sa = d.state === 'pre' ? d.pa : d.sa, sb = d.state === 'pre' ? d.pb : d.sb;
                return `<div class="hl-vb-game">
                    <span class="hl-vb-team" style="${teamVars(d.a)}">${logoImg(d.a)}<b>${T[d.a].abbr}</b></span>
                    <span class="hl-vb-pts${sa >= sb ? ' is-win' : ''}">${f1(sa)}</span>
                    <span class="hl-vb-st hl-vb-st--${d.state}">${status(d)}</span>
                    <span class="hl-vb-pts${sb >= sa ? ' is-win' : ''}">${f1(sb)}</span>
                    <span class="hl-vb-team hl-vb-team--r" style="${teamVars(d.b)}"><b>${T[d.b].abbr}</b>${logoImg(d.b)}</span>
                </div>`;
            }).join('')}</div>`,
        },
        {
            name: 'Standings', acc: T[st[0]?.k]?.color, html: `
            <div class="hl-vb-label">Season ${D.year} · Standings</div>
            <div class="hl-vb-tiles">${st.map((r, i) => `
                <div class="hl-vb-tile${i === 0 ? ' is-lead' : ''}" style="${teamVars(r.k)}">
                    <em>${i + 1}</em>${logoImg(r.k)}<b>${r.w}–${r.l}</b><small>${f0(r.pf)} PF</small>
                </div>`).join('')}</div>`,
        },
        potw && {
            name: 'Player of the week', acc: T[potw.key]?.color, html: `
            <div class="hl-vb-potw" style="${potw.key ? teamVars(potw.key) : ''}">
                <img class="hl-vb-photo" src="images/fallback-player.svg" alt="" data-hs data-n="${esc(potw.name)}" data-t="${esc(potw.nfl)}" data-p="${esc(potw.pos)}">
                <div>
                    <div class="hl-vb-label">Player of the week · W${D.lastWeek}</div>
                    <b class="hl-vb-big">${esc(potw.name)}</b>
                    <span class="hl-vb-potw-pts">${f1(potw.pts)}<small> pts</small></span>
                    <em>${esc(potw.pos)} · ${potw.key ? esc(T[potw.key].name) : ''}</em>
                </div>
            </div>`,
        },
        sHigh && aHigh && {
            name: 'Record watch', acc: '#d4af37', html: `
            <div class="hl-vb-label">Record watch</div>
            <div class="hl-vb-recs">
                ${[[sHigh, aHigh, 'Season high', 'pts'], [sRout, aRout, 'Biggest win', 'margin']].filter(r => r[0] && r[1]).map(([s, a, l, f]) => `
                <div class="hl-vb-rec">
                    <span class="hl-vb-rec-l">${l} ${D.year}</span>
                    <b class="hl-vb-big">${f === 'margin' ? '+' : ''}${f1(s[f])}</b>
                    <span class="hl-vb-rec-who" style="${teamVars(s.k)}">${logoImg(s.k)}${esc(T[s.k].name)} · W${s.week}</span>
                    <span class="hl-vb-rec-bar"><i style="--w:${(s[f] / a[f]) * 100}%"></i></span>
                    <small>League record ${f === 'margin' ? '+' : ''}${f1(a[f])} · ${T[a.k].abbr} ${a.y}</small>
                </div>`).join('')}
            </div>`,
        },
    ];
    return slides.filter(Boolean);
}

/** Tutte le partite di regular season di sempre: { k, y, week, pts, oppPts, opp, margin } */
export function allGames(D) {
    return D.league.seasons.filter(seasonStarted).flatMap(s => TEAM_KEY_LIST.flatMap(k =>
        (s.perTeam[k]?.games || []).map(g => ({ ...g, k, y: s.year }))));
}

function vbTicker(D) {
    const items = [];
    pairsOfWeek(D.season, D.lastWeek).forEach(p => {
        const [w, l] = p.sa >= p.sb ? [p.a, p.b] : [p.b, p.a];
        items.push({ k: w, t: `W${D.lastWeek} final · <b>${esc(T[w].name)}</b> beat ${esc(T[l].name)} ${f1(Math.max(p.sa, p.sb))}–${f1(Math.min(p.sa, p.sb))}` });
    });
    const lead = D.season.standings[0];
    if (lead) items.push({ k: keyOf(lead.name), t: `<b>${esc(displayName(lead.name))}</b> lead the league at ${lead.w}–${lead.l}` });
    topPerformers(D).slice(0, 3).forEach(p => items.push({ k: p.key, t: `<b>${esc(p.name)}</b> ${f1(p.pts)} pts (${esc(p.pos)})` }));
    TEAM_KEY_LIST.forEach(k => {
        const t = D.season.perTeam[k];
        if (t?.highGame) items.push({ k, t: `${esc(T[k].name)} season high <b>${f1(t.highGame.pts)}</b> in W${t.highGame.week}` });
    });
    return items;
}

function jumboHTML(D) {
    const slides = vbSlides(D);
    const ticker = vbTicker(D).map(x => `<span class="hl-vb-item"><i style="--c:${T[x.k]?.color || '#888'}"></i>${x.t}</span>`).join('');
    return labCard({
        id: 'lab-jumbo', n: 2, tag: 'REDESIGN', name: 'Video board v2', span: 'wide', cls: 'hl-vb-card',
        kicker: 'On the big screen', title: 'Around the league',
        body: `
        <div class="hl-vb">
            <div class="hl-vb-screen">
                ${slides.map((s, i) => `<div class="hl-vb-slide${i === 0 ? ' is-on' : ''}" data-vs="${i}" style="--acc:${s.acc || '#B8433A'}">${s.html}</div>`).join('')}
            </div>
            <div class="hl-vb-prog">${slides.map((s, i) => `<button type="button" data-vb="${i}" class="${i === 0 ? 'is-on' : ''}"><i></i><span>${s.name}</span></button>`).join('')}</div>
            <div class="hl-vb-ribbon"><div class="hl-vb-track">${ticker}${ticker}</div></div>
        </div>`,
        note: 'Slides advance every 7 s (the segment fills up); tap a segment to jump. Hovering pauses the ticker.',
        cta: 'Game Center', href: '#game-center',
    });
}

function mountJumbo(D) {
    const root = document.querySelector('.hl-vb');
    if (!root) return;
    const slides = [...root.querySelectorAll('[data-vs]')];
    const btns = [...root.querySelectorAll('[data-vb]')];
    let cur = 0, timer;
    const go = (i) => {
        slides.forEach((s, j) => s.classList.toggle('is-on', j === i));
        btns.forEach((b, j) => {
            b.classList.toggle('is-on', j === i);
            b.classList.toggle('is-past', j < i);
            const bar = b.querySelector('i');
            bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
        });
        cur = i;
        clearTimeout(timer);
        timer = setTimeout(() => go((cur + 1) % slides.length), 7000);
    };
    btns.forEach((b, i) => b.addEventListener('click', () => go(i)));
    go(0);
    hydrateHeadshots(root, D.year);
}

/** Foto ESPN sugli <img data-hs>, senza mai bloccare il disegno. */
export function hydrateHeadshots(root, year) {
    root.querySelectorAll('img[data-hs]').forEach(img => {
        playerImageService.getPlayerImageUrl(img.dataset.n, img.dataset.t, img.dataset.p, year)
            .then(u => { if (u) img.src = u; }).catch(() => { });
    });
}

export const lastName = (n) => { const p = String(n).split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };

// ═══ 03 · MATCHUP X-RAY ══════════════════════════════════════════

/*
 * Una sfida aperta ruolo contro ruolo: QB contro QB, RB contro RB… barre a
 * specchio dal centro, chi vince lo slot si accende. Le linguette cambiano
 * sfida. Dal vivo con ESPN, altrimenti l'ultima giornata archiviata.
 */
const SLOT_ORDER = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'RB/WR/TE', 'OP', 'K', 'D/ST', 'DEF', 'DST'];
const slotRank = (s) => { const i = SLOT_ORDER.indexOf(s); return i < 0 ? 50 : i; };

export function xrayData(D) {
    let src = [], week, live = false;
    if (D.live) {
        week = D.live.week; live = true;
        src = D.live.matchups.map(m => ({ a: keyOf(m.team1.name), b: keyOf(m.team2.name), sa: startersOf(m.team1), sb: startersOf(m.team2) }));
    } else {
        week = D.lastWeek;
        src = D.archiveWeek.map(m => ({ a: keyOf(m.team1?.name), b: keyOf(m.team2?.name), sa: startersOf(m.team1), sb: startersOf(m.team2) }));
    }
    return {
        week, live, list: src.filter(x => x.a && x.b && x.sa.length).map(x => {
            const sort = (arr) => [...arr].sort((p, q) => slotRank(p.slot) - slotRank(q.slot) || q.pts - p.pts);
            const A = sort(x.sa), B = sort(x.sb);
            const n = Math.max(A.length, B.length);
            const rows = Array.from({ length: n }, (_, i) => ({ slot: (A[i] || B[i]).slot, pa: A[i], pb: B[i] }));
            return { ...x, rows, live };
        }),
    };
}

export function xrayRowsHTML(m) {
    // Chi non è ancora sceso in campo mostra la PROIEZIONE (come nel Live:
    // fino al kickoff è quella il punteggio), in corsivo e più tenue; da
    // quando la sua partita comincia, i punti veri.
    // Solo dal vivo: nell'archivio lo stato della partita non c'è, e tutti
    // sembrerebbero ancora da giocare.
    const daGiocare = (p) => m.live && p && !p.started && p.state !== 'in' && p.state !== 'post' && p.proj != null;
    const val = (p) => (daGiocare(p) ? p.proj : p?.pts) || 0;
    const max = Math.max(10, ...m.rows.flatMap(r => [r.pa?.pts || 0, r.pb?.pts || 0, r.pa?.proj || 0, r.pb?.proj || 0]));
    const side = (p, cls) => p ? `
        <span class="hl-xr-p ${cls}${daGiocare(p) ? ' is-proj' : ''}"${daGiocare(p) ? ' title="Projected: not played yet"' : ''}>
            <span class="hl-xr-name">${p.state === 'in' ? '<i class="hl-xr-live" title="Playing now"></i>' : ''}${esc(lastName(p.name))}</span>
            <span class="hl-xr-pts">${f1(val(p))}</span>
            <span class="hl-xr-bar"><i style="--w:${(val(p) / max) * 100}%"></i>${p.proj != null && !daGiocare(p) ? `<u style="--w:${(p.proj / max) * 100}%"></u>` : ''}</span>
        </span>` : `<span class="hl-xr-p ${cls}"></span>`;
    let ta = 0, tb = 0;
    const rows = m.rows.map((r, i) => {
        const a = r.pa?.pts || 0, b = r.pb?.pts || 0; ta += a; tb += b;
        const prima = (!r.pa || daGiocare(r.pa)) && (!r.pb || daGiocare(r.pb));
        const va = prima ? val(r.pa) : a, vb = prima ? val(r.pb) : b;
        const win = va > vb ? 'a' : vb > va ? 'b' : '';
        return `<div class="hl-xr-row" data-win="${win}" style="--d:${i * 45}ms">
            ${side(r.pa, 'hl-xr-p--a')}<span class="hl-xr-slot">${esc(r.slot.replace('RB/WR/TE', 'FLX'))}</span>${side(r.pb, 'hl-xr-p--b')}</div>`;
    }).join('');
    const wonA = m.rows.filter(r => (r.pa?.pts || 0) > (r.pb?.pts || 0)).length;
    const wonB = m.rows.filter(r => (r.pb?.pts || 0) > (r.pa?.pts || 0)).length;
    return `
    <div class="hl-xr-head">
        <span class="hl-xr-team" style="${teamVars(m.a)}">${logoImg(m.a)}<b>${f1(ta)}</b><small>${wonA} slots won</small></span>
        <span class="hl-xr-vs">vs</span>
        <span class="hl-xr-team hl-xr-team--b" style="${teamVars(m.b)}"><small>${wonB} slots won</small><b>${f1(tb)}</b>${logoImg(m.b)}</span>
    </div>
    <div class="hl-xr-rows" style="--ca:${T[m.a].bright};--cb:${T[m.b].bright}">${rows}</div>`;
}

function xrayHTML(D) {
    const X = xrayData(D);
    if (!X.list.length) return '';
    const tabs = X.list.map((m, i) => `<button type="button" class="mc-seg-btn${i === 0 ? ' is-active' : ''}" data-xr="${i}">${T[m.a].abbr} – ${T[m.b].abbr}</button>`).join('');
    return labCard({
        id: 'lab-xray', n: 3, name: 'Matchup X-ray', span: 'half', cls: 'hl-xray-card',
        kicker: `Week ${X.week}${X.live ? ' · live' : ''}`, title: 'Slot by slot',
        body: `<div class="mc-seg">${tabs}</div><div class="hl-xr" data-xr-slot>${xrayRowsHTML(X.list[0])}</div>`,
        note: X.live ? 'Live ESPN lineups. The thin line is the projection.' : 'Last archived week (ESPN not reachable or no week in progress).',
        cta: 'Open in Game Center', href: '#game-center',
    });
}

function mountXray(D) {
    const card = document.getElementById('lab-xray');
    if (!card) return;
    const X = xrayData(D);
    card.querySelectorAll('[data-xr]').forEach(b => b.addEventListener('click', () => {
        card.querySelectorAll('[data-xr]').forEach(x => x.classList.toggle('is-active', x === b));
        const slot = card.querySelector('[data-xr-slot]');
        slot.classList.remove('is-swap'); void slot.offsetWidth; slot.classList.add('is-swap');
        slot.innerHTML = xrayRowsHTML(X.list[+b.dataset.xr]);
    }));
}

// ═══ 04 · SEASON REPLAY (bar chart race) ═════════════════════════

/*
 * La classifica che si gioca da sola: play, e le quattro barre corrono
 * giornata per giornata, si sorpassano (vittorie, poi punti fatti: la stessa
 * regola di #standings, via `weeklyStandings`). Il cursore permette di
 * fermarsi su una giornata qualunque.
 */
function raceFrames(season) {
    const ranks = weeklyStandings(season);
    const cum = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, { w: 0, l: 0, pf: 0 }]));
    return ranks.map(({ week, ranks: r }) => {
        TEAM_KEY_LIST.forEach(k => {
            const g = season.perTeam[k]?.games.find(x => x.week === week);
            if (!g) return;
            cum[k].pf += g.pts;
            if (g.pts > g.oppPts) cum[k].w++; else if (g.pts < g.oppPts) cum[k].l++;
        });
        return { week, rows: TEAM_KEY_LIST.map(k => ({ k, rank: r[k], ...cum[k] })) };
    });
}

function raceHTML(D) {
    const frames = raceFrames(D.season);
    if (frames.length < 2) return '';
    const last = frames.at(-1);
    return labCard({
        id: 'lab-race', n: 4, tag: 'REDESIGN', name: 'Season replay', span: 'wide', cls: 'hl-race-card',
        kicker: `Season ${D.year}`, title: 'The race, week by week',
        body: `
        <div class="hl-race">
            <div class="hl-race-board">
                ${TEAM_KEY_LIST.map(k => `
                <div class="hl-race-row" data-k="${k}" style="${teamVars(k)}">
                    <span class="hl-race-seed" data-seed>–</span>
                    ${logoImg(k, 'hl-race-logo')}
                    <span class="hl-race-track"><i class="hl-race-bar"><span class="hl-race-name">${esc(T[k].name)}</span></i></span>
                    <span class="hl-race-rec" data-rec>0-0</span>
                    <span class="hl-race-pf" data-pf>0</span>
                </div>`).join('')}
                <span class="hl-race-week" data-week>W${last.week}</span>
            </div>
            <div class="hl-race-ctl">
                <button type="button" class="hl-btn" data-race-play aria-label="Play">▶ Replay</button>
                <input type="range" min="0" max="${frames.length - 1}" value="${frames.length - 1}" step="1" data-race-range aria-label="Week">
            </div>
        </div>`,
        note: 'Ordering uses the same rule as #standings (wins, then points for). Starts by itself the first time it comes into view.',
        cta: 'Full standings', href: '#standings',
    });
}

function mountRace(D) {
    const card = document.getElementById('lab-race');
    if (!card) return;
    const frames = raceFrames(D.season);
    const rows = Object.fromEntries([...card.querySelectorAll('.hl-race-row')].map(r => [r.dataset.k, r]));
    const range = card.querySelector('[data-race-range]');
    const btn = card.querySelector('[data-race-play]');
    const maxPf = Math.max(...frames.at(-1).rows.map(r => r.pf));
    const show = (i) => {
        const f = frames[i];
        const top = Math.max(...f.rows.map(r => r.pf)) || 1;
        f.rows.forEach(r => {
            const el = rows[r.k];
            el.style.setProperty('--rank', r.rank - 1);
            el.style.setProperty('--w', `${Math.max(6, (r.pf / Math.max(top, maxPf * (i + 1) / frames.length)) * 100)}%`);
            el.querySelector('[data-seed]').textContent = r.rank;
            el.querySelector('[data-rec]').textContent = `${r.w}-${r.l}`;
            el.querySelector('[data-pf]').textContent = f0(r.pf);
            el.classList.toggle('is-top', r.rank === 1);
        });
        card.querySelector('[data-week]').textContent = `W${f.week}`;
        range.value = i;
    };
    let timer = null;
    const stop = () => { clearInterval(timer); timer = null; btn.textContent = '▶ Replay'; };
    const play = () => {
        if (timer) return stop();
        let i = 0; show(0); btn.textContent = '❚❚ Pause';
        timer = setInterval(() => { i++; if (i >= frames.length) return stop(); show(i); }, 850);
    };
    btn.addEventListener('click', play);
    range.addEventListener('input', () => { stop(); show(+range.value); });
    show(frames.length - 1);
    card._onReveal = () => { if (!reduced()) play(); };
}

// ═══ 05 · SEASON HEATMAP ═════════════════════════════════════════

export function heatHTML(D) {
    const weeks = Array.from({ length: D.cfg.regularSeasonWeeks }, (_, i) => i + 1);
    const all = TEAM_KEY_LIST.flatMap(k => (D.season.perTeam[k]?.games || []).map(g => g.pts));
    if (!all.length) return '';
    const lo = Math.min(...all), hi = Math.max(...all);
    const rows = TEAM_KEY_LIST.map((k, ri) => {
        const cells = weeks.map((w, ci) => {
            const g = D.season.perTeam[k]?.games.find(x => x.week === w);
            if (!g) return `<span class="hl-hm-cell is-empty" style="--d:${(ri + ci) * 22}ms"></span>`;
            const t = (g.pts - lo) / ((hi - lo) || 1);
            const res = g.pts > g.oppPts ? 'W' : g.pts < g.oppPts ? 'L' : 'T';
            return `<span class="hl-hm-cell${g.pts === hi ? ' is-max' : ''}" data-res="${res}" style="--t:${t.toFixed(3)};--d:${(ri + ci) * 22}ms"
                data-tip="${esc(`${T[k].name} · W${w} · ${f1(g.pts)}–${f1(g.oppPts)} vs ${T[g.opp]?.abbr || ''} · ${res}`)}">${res === 'W' ? '<i></i>' : ''}</span>`;
        }).join('');
        return `<div class="hl-hm-row" style="${teamVars(k)}">${logoImg(k, 'hl-hm-logo')}${cells}</div>`;
    }).join('');
    return labCard({
        id: 'lab-heat', n: 5, name: 'Season heatmap', span: 'half', cls: 'hl-heat-card',
        kicker: `Season ${D.year}`, title: 'Every week, at a glance',
        body: `<div class="hl-hm" style="--cols:${weeks.length}">
            <div class="hl-hm-row hl-hm-head"><span></span>${weeks.map(w => `<span>${w}</span>`).join('')}</div>
            ${rows}
            <div class="hl-hm-tip" data-hm-tip>Hover a week</div>
            <div class="hl-hm-legend"><span>${f0(lo)}</span><i></i><span>${f0(hi)}</span><span class="hl-hm-wkey"><i></i> win</span></div>
        </div>`,
        note: 'Brighter = more points. The dot marks a win, the white ring the best week of the whole season.',
        cta: 'Season stats', href: '#stats',
    });
}

export function mountHeat() {
    const card = document.getElementById('lab-heat');
    if (!card) return;
    const tip = card.querySelector('[data-hm-tip]');
    card.querySelectorAll('[data-tip]').forEach(c => {
        const on = () => { tip.textContent = c.dataset.tip; tip.classList.add('is-on'); };
        c.addEventListener('mouseenter', on);
        c.addEventListener('click', on);
    });
}

// ═══ 06 · RIVALRY ════════════════════════════════════════════════

function rivalryStats(D, a, b) {
    const games = D.league.seasons.flatMap(s => (s.perTeam[a]?.games || []).filter(g => g.opp === b).map(g => ({ ...g, y: s.year })));
    const w = games.filter(g => g.pts > g.oppPts).length, l = games.filter(g => g.pts < g.oppPts).length;
    const big = (arr, sgn) => arr.reduce((m, g) => (sgn * g.margin > (m ? sgn * m.margin : 0) ? g : m), null);
    const avg = (arr, f) => arr.length ? arr.reduce((s, g) => s + f(g), 0) / arr.length : 0;
    return {
        games, w, l, t: games.length - w - l,
        bigA: big(games, 1), bigB: big(games, -1),
        avgA: avg(games, g => g.pts), avgB: avg(games, g => g.oppPts),
        last: games.slice(-6),
    };
}

export function rivalryBodyHTML(D, a, b) {
    const r = rivalryStats(D, a, b);
    const n = r.w + r.l + r.t || 1;
    const big = (g, k, sgn) => g ? `<b>+${f1(sgn * g.margin)}</b><small>${g.y} · W${g.week}</small>` : '<small>—</small>';
    return `
    <div class="hl-rv-face" style="--ca:${T[a].bright};--cb:${T[b].bright}">
        <span class="hl-rv-side">${logoImg(a, 'hl-rv-logo')}<b class="hl-rv-w" data-count="${r.w}">${r.w}</b></span>
        <span class="hl-rv-mid">${r.games.length} meetings${r.t ? ` · ${r.t} tie` : ''}</span>
        <span class="hl-rv-side hl-rv-side--b"><b class="hl-rv-w">${r.l}</b>${logoImg(b, 'hl-rv-logo')}</span>
    </div>
    <div class="hl-rv-bar" style="--ca:${T[a].bright};--cb:${T[b].bright};--p:${(r.w / n) * 100}%"><i></i></div>
    <div class="hl-rv-stats">
        <div><span>${f1(r.avgA)}</span><small>avg points</small><span>${f1(r.avgB)}</span></div>
        <div><span>${big(r.bigA, a, 1)}</span><small>biggest win</small><span>${big(r.bigB, b, -1)}</span></div>
    </div>
    <div class="hl-rv-last"><small>Last meetings</small>
        ${r.last.map(g => `<i class="hl-rv-dot" style="--c:${g.pts > g.oppPts ? T[a].bright : T[b].bright}" title="${g.y} W${g.week} · ${f1(g.pts)}–${f1(g.oppPts)}">${g.pts > g.oppPts ? T[a].abbr[0] : T[b].abbr[0]}</i>`).join('')}
    </div>`;
}

function rivalryHTML(D) {
    const pick = (side, sel) => TEAM_KEY_LIST.map(k => `<button type="button" class="hl-rv-pick${k === sel ? ' is-on' : ''}" data-rv="${side}" data-k="${k}" style="${teamVars(k)}" title="${esc(T[k].name)}">${logoImg(k)}</button>`).join('');
    return labCard({
        id: 'lab-rival', n: 6, name: 'Rivalry', span: 'half', cls: 'hl-rival-card',
        kicker: 'Head to head', title: 'Pick a rivalry',
        body: `
        <div class="hl-rv-pickers"><div>${pick('a', 'capi')}</div><button type="button" class="hl-rv-swap" data-rv-swap aria-label="Swap">⇄</button><div>${pick('b', 'sommo')}</div></div>
        <div class="hl-rv-body" data-rv-body>${rivalryBodyHTML(D, 'capi', 'sommo')}</div>`,
        note: 'Every regular-season meeting since 2019. Tap the logos to change the pair.',
        cta: 'All rivalries', href: '#stats',
    });
}

function mountRivalry(D) {
    const card = document.getElementById('lab-rival');
    if (!card) return;
    const sel = { a: 'capi', b: 'sommo' };
    const render = () => {
        card.querySelectorAll('[data-rv]').forEach(btn => {
            btn.classList.toggle('is-on', sel[btn.dataset.rv] === btn.dataset.k);
            btn.disabled = sel[btn.dataset.rv === 'a' ? 'b' : 'a'] === btn.dataset.k;
        });
        const body = card.querySelector('[data-rv-body]');
        body.classList.remove('is-swap'); void body.offsetWidth; body.classList.add('is-swap');
        body.innerHTML = rivalryBodyHTML(D, sel.a, sel.b);
    };
    card.querySelectorAll('[data-rv]').forEach(btn => btn.addEventListener('click', () => { sel[btn.dataset.rv] = btn.dataset.k; render(); }));
    card.querySelector('[data-rv-swap]').addEventListener('click', () => { [sel.a, sel.b] = [sel.b, sel.a]; render(); });
    render();
}

// ═══ 07 · SEED ODDS (Monte Carlo) ════════════════════════════════

async function remainingSchedule(D) {
    const done = new Set(D.played);
    const todo = [];
    for (let w = 1; w <= D.cfg.regularSeasonWeeks; w++) if (!done.has(w)) todo.push(w);
    if (!todo.length) return { weeks: [], source: 'complete' };
    try {
        const sched = await withTimeout(fetchSeasonSchedule(D.year), 6000);
        const list = todo.map(w => sched.filter(m => m.week === w).map(m => [keyOf(m.home), keyOf(m.away)]).filter(p => p[0] && p[1]));
        if (list.every(x => x.length)) return { weeks: list, source: 'ESPN schedule' };
    } catch { /* ripiego */ }
    // Ripiego: con quattro squadre il calendario ruota ogni tre giornate.
    const list = todo.map(w => {
        let src = w - 3;
        while (src > 0 && !done.has(src)) src -= 3;
        return src > 0 ? pairsOfWeek(D.season, src).map(p => [p.a, p.b]) : [];
    });
    return { weeks: list, source: 'rotation estimate' };
}

function seedHTML(D) {
    return labCard({
        id: 'lab-seed', n: 7, name: 'Seed odds', span: 'half', cls: 'hl-seed-card',
        kicker: `Season ${D.year}`, title: 'Who gets the #1 seed?',
        body: `
        <div class="hl-seed" data-seed-body>
            ${TEAM_KEY_LIST.map(k => `
            <div class="hl-seed-row" data-k="${k}" style="${teamVars(k)}">
                ${logoImg(k, 'hl-seed-logo')}
                <span class="hl-seed-bar">${[1, 2, 3, 4].map(s => `<i data-s="${s}" style="--o:${[1, .62, .38, .2][s - 1]}"></i>`).join('')}</span>
                <b class="hl-seed-top" data-top>–</b>
            </div>`).join('')}
            <div class="hl-seed-legend"><span><i style="--o:1"></i>#1</span><span><i style="--o:.62"></i>#2</span><span><i style="--o:.38"></i>#3</span><span><i style="--o:.2"></i>#4</span></div>
        </div>
        <div class="hl-seed-ctl"><button type="button" class="hl-btn" data-seed-run>Simulate 10,000 seasons</button><span class="hl-seed-count" data-seed-count></span></div>`,
        note: 'Each team scores like it has this season (mean and spread of its games). Simulated, not a forecast.',
        cta: 'Full standings', href: '#standings',
    });
}

function mountSeed(D) {
    const card = document.getElementById('lab-seed');
    if (!card) return;
    const btn = card.querySelector('[data-seed-run]');
    const count = card.querySelector('[data-seed-count]');
    const model = Object.fromEntries(TEAM_KEY_LIST.map(k => {
        const g = D.season.perTeam[k]?.games || [];
        const m = g.reduce((s, x) => s + x.pts, 0) / (g.length || 1);
        const sd = Math.max(15, Math.sqrt(g.reduce((s, x) => s + (x.pts - m) ** 2, 0) / (g.length || 1)));
        return [k, { m: m || 100, sd, w: D.season.perTeam[k]?.w || 0, pf: D.season.perTeam[k]?.pf || 0 }];
    }));
    let sched = null;

    const paint = (tally, n) => {
        TEAM_KEY_LIST.forEach(k => {
            const row = card.querySelector(`.hl-seed-row[data-k="${k}"]`);
            [1, 2, 3, 4].forEach(s => row.querySelector(`[data-s="${s}"]`).style.flexGrow = n ? tally[k][s - 1] / n : 0.25);
            row.querySelector('[data-top]').textContent = n ? `${Math.round((tally[k][0] / n) * 100)}%` : '–';
        });
        count.textContent = n ? `${f0(n)} seasons · ${sched.source}` : '';
    };

    const run = async () => {
        btn.disabled = true;
        sched = sched || await remainingSchedule(D);
        const tally = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, [0, 0, 0, 0]]));
        const N = 10000, CH = 400;
        let n = 0;
        await new Promise(done => {
            const step = () => {
                for (let i = 0; i < CH && n < N; i++, n++) {
                    const s = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, { w: model[k].w, pf: model[k].pf }]));
                    sched.weeks.forEach(pairs => pairs.forEach(([a, b]) => {
                        const pa = model[a].m + model[a].sd * randn(), pb = model[b].m + model[b].sd * randn();
                        s[a].pf += pa; s[b].pf += pb;
                        if (pa > pb) s[a].w++; else s[b].w++;
                    }));
                    TEAM_KEY_LIST.slice().sort((x, y) => s[y].w - s[x].w || s[y].pf - s[x].pf)
                        .forEach((k, idx) => tally[k][idx]++);
                }
                paint(tally, n);
                if (n < N) requestAnimationFrame(step); else done();
            };
            requestAnimationFrame(step);
        });
        btn.disabled = false;
        btn.textContent = 'Run again';
    };
    btn.addEventListener('click', run);
    card._onReveal = () => run();
}

// ═══ 08 · FLIP CLOCK v2 ══════════════════════════════════════════

/*
 * Rifatto col meccanismo classico, una cifra per paletta e quattro mezze
 * facce: in alto ferma la cifra NUOVA, in basso ferma la VECCHIA; sopra di
 * loro la metà alta della vecchia cade (0 → -90°) e poi la metà bassa della
 * nuova scende (90° → 0). A fine giro tutte e quattro diventano la nuova.
 * La versione di prima ruotava un pezzo solo con il testo tagliato a metà
 * per altezza di riga, e si rompeva.
 */
function flipDigitHTML(ch) {
    return `<span class="hl-fd" data-cur="${ch}">
        <span class="hl-fd-h hl-fd-top"><b>${ch}</b></span>
        <span class="hl-fd-h hl-fd-bot"><b>${ch}</b></span>
        <span class="hl-fd-h hl-fd-top hl-fd-ft"><b>${ch}</b></span>
        <span class="hl-fd-h hl-fd-bot hl-fd-fb"><b>${ch}</b></span>
    </span>`;
}

function flipHTML(D) {
    const k = nextKickoff(D);
    const when = new Date(k.at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const unit = (u, l) => `<div class="hl-fc-unit"><div class="hl-fc-digits" data-u="${u}">${flipDigitHTML('0')}${flipDigitHTML('0')}</div><small>${l}</small></div>`;
    return labCard({
        id: 'lab-flip', n: 8, tag: 'REDESIGN', name: 'Kickoff clock v2', span: 'half', cls: 'hl-flip-card', glow: '#4f8cff',
        kicker: 'Next kickoff', title: 'The clock is running',
        body: `<div class="hl-fc">${unit('d', 'days')}<span class="hl-fc-colon">:</span>${unit('h', 'hours')}<span class="hl-fc-colon">:</span>${unit('m', 'min')}<span class="hl-fc-colon">:</span>${unit('s', 'sec')}</div>
            <p class="hl-fc-when">${esc(when)}<span>${k.real ? 'from the starters’ ESPN schedule' : 'estimate · Thursday 8:15 PM ET'}</span></p>`,
        note: 'One flap per digit, four half-faces each: only the digits that change flip.',
        cta: 'Live', href: '#live',
    });
}

function flipTo(el, next) {
    const cur = el.dataset.cur;
    if (cur === next) return;
    el.dataset.cur = next;
    const [top, bot, ft, fb] = el.querySelectorAll('b');
    if (reduced()) { [top, bot, ft, fb].forEach(b => { b.textContent = next; }); return; }
    top.textContent = next; bot.textContent = cur; ft.textContent = cur; fb.textContent = next;
    el.classList.remove('is-flip'); void el.offsetWidth; el.classList.add('is-flip');
    clearTimeout(el._t);
    el._t = setTimeout(() => {
        [top, bot, ft, fb].forEach(b => { b.textContent = next; });
        el.classList.remove('is-flip');
    }, 620);
}

function mountFlip(D) {
    const card = document.getElementById('lab-flip');
    if (!card) return;
    const target = nextKickoff(D).at;
    const set = (u, v) => {
        const s = String(Math.min(99, v)).padStart(2, '0');
        card.querySelectorAll(`[data-u="${u}"] .hl-fd`).forEach((el, i) => flipTo(el, s[i]));
    };
    const tick = () => {
        const ms = Math.max(0, target - Date.now());
        set('d', Math.floor(ms / 864e5)); set('h', Math.floor(ms / 36e5) % 24);
        set('m', Math.floor(ms / 6e4) % 60); set('s', Math.floor(ms / 1e3) % 60);
    };
    tick();
    setInterval(tick, 1000);
}

// ═══ 09 · THIS WEEK IN HISTORY ═══════════════════════════════════

function historyList(D) {
    // "Questa settimana" è la giornata che si sta per giocare (o che si gioca),
    // e si guarda solo nelle stagioni passate: quella in corso è già sopra.
    const week = D.live?.week || Math.min(D.lastWeek + 1, D.cfg.regularSeasonWeeks);
    return {
        week, list: D.league.seasons.filter(seasonStarted).filter(s => String(s.year) !== D.year)
            .map(s => ({ y: s.year, pairs: pairsOfWeek(s, week), champ: s.sbWinnerKey }))
            .filter(x => x.pairs.length).reverse(),
    };
}

function historySlide(x) {
    return `
    <div class="hl-hist-year">${x.y}</div>
    ${x.pairs.map(p => {
        const wa = p.sa >= p.sb;
        return `<div class="hl-hist-game">
            <span class="${wa ? 'is-w' : ''}" style="${teamVars(p.a)}">${logoImg(p.a)}${T[p.a].abbr}<b>${f1(p.sa)}</b></span>
            <span class="${!wa ? 'is-w' : ''}" style="${teamVars(p.b)}"><b>${f1(p.sb)}</b>${T[p.b].abbr}${logoImg(p.b)}</span>
        </div>`;
    }).join('')}
    ${x.champ ? `<div class="hl-hist-champ">That year's champion: <b style="color:${T[x.champ].bright}">${esc(T[x.champ].name)}</b></div>` : ''}`;
}

function historyHTML(D) {
    const H = historyList(D);
    if (!H.list.length) return '';
    return labCard({
        id: 'lab-hist', n: 9, name: 'This week in history', span: 'half', cls: 'hl-hist-card', glow: '#a855f7',
        kicker: `Week ${H.week} through the years`, title: 'Time machine',
        body: `
        <div class="hl-hist">
            <button type="button" class="hl-hist-nav" data-hist="-1" aria-label="Newer">‹</button>
            <div class="hl-hist-stage"><div class="hl-hist-card3d" data-hist-card>${historySlide(H.list[0])}</div></div>
            <button type="button" class="hl-hist-nav" data-hist="1" aria-label="Older">›</button>
        </div>
        <div class="hl-hist-years">${H.list.map((x, i) => `<button type="button" data-hist-go="${i}" class="${i === 0 ? 'is-on' : ''}">${String(x.y).slice(2)}</button>`).join('')}</div>`,
        note: 'Same week number, every season. The card flips like a page.',
        cta: 'History', href: '#history',
    });
}

function mountHistory(D) {
    const card = document.getElementById('lab-hist');
    if (!card) return;
    const H = historyList(D);
    let i = 0;
    const el = card.querySelector('[data-hist-card]');
    const go = (j, dir) => {
        if (j < 0 || j >= H.list.length || j === i) return;
        el.style.setProperty('--dir', dir);
        el.classList.remove('is-flip'); void el.offsetWidth; el.classList.add('is-flip');
        setTimeout(() => { el.innerHTML = historySlide(H.list[j]); }, 260);
        i = j;
        card.querySelectorAll('[data-hist-go]').forEach((b, k) => b.classList.toggle('is-on', k === i));
    };
    card.querySelectorAll('[data-hist]').forEach(b => b.addEventListener('click', () => go(i + +b.dataset.hist, +b.dataset.hist)));
    card.querySelectorAll('[data-hist-go]').forEach(b => b.addEventListener('click', () => go(+b.dataset.histGo, +b.dataset.histGo > i ? 1 : -1)));
}

// ═══ 10 · CHAMPIONSHIP BANNERS (al posto del campione 3D) ════════

/*
 * Gli stendardi appesi al soffitto dell'arena, uno per titolo: colore della
 * squadra, logo, anno, e contro chi è stata vinta la finale. Entrano dall'alto
 * uno dopo l'altro; al passaggio del mouse oscillano appena.
 */
function bannersHTML(D) {
    const champs = D.league.seasons.filter(s => s.sbWinnerKey);
    if (!champs.length) return '';
    const tally = TEAM_KEY_LIST.map(k => ({ k, n: champs.filter(s => s.sbWinnerKey === k).length }))
        .sort((a, b) => b.n - a.n);
    return labCard({
        id: 'lab-trophy', n: 10, tag: 'REDESIGN', name: 'Championship banners', span: 'wide', cls: 'hl-bnr-card', glow: '#d4af37',
        kicker: 'Hall of champions', title: 'Raised to the rafters',
        body: `
        <div class="hl-bnr-rafters">
            <i class="hl-bnr-rod" aria-hidden="true"></i>
            ${champs.map((s, i) => `
            <div class="hl-bnr" style="${teamVars(s.sbWinnerKey)};--i:${i}">
                <span class="hl-bnr-cloth">
                    <small>Topina League</small>
                    ${logoImg(s.sbWinnerKey, 'hl-bnr-logo')}
                    <b>Champions</b>
                    <em>${s.year}</em>
                    ${s.sbLoserKey ? `<span class="hl-bnr-def">def. ${esc(T[s.sbLoserKey].name)}</span>` : ''}
                </span>
            </div>`).join('')}
        </div>
        <div class="hl-bnr-tally">${tally.map(t => `
            <span style="${teamVars(t.k)}" class="${t.n ? '' : 'is-zero'}">${logoImg(t.k)}<b>${t.n}</b><small>${t.n === 1 ? 'title' : 'titles'}</small></span>`).join('')}
        </div>`,
        note: 'Banners drop in one by one when the card comes into view; on a phone the row scrolls sideways.',
        cta: 'The full history', href: '#history',
    });
}

// ═══ 11 · FORM GUIDE ═════════════════════════════════════════════

export function formHTML(D) {
    const all = TEAM_KEY_LIST.flatMap(k => (D.season.perTeam[k]?.games || []).map(g => g.pts));
    if (all.length < 4) return '';
    const lo = Math.min(...all) - 5, hi = Math.max(...all) + 5;
    const W = 220, H = 46, nW = D.cfg.regularSeasonWeeks;
    const rows = TEAM_KEY_LIST.map(k => {
        const g = D.season.perTeam[k]?.games || [];
        const pts = g.map(x => [((x.week - 1) / (nW - 1)) * W, H - ((x.pts - lo) / (hi - lo)) * H]);
        const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
        const avg = g.reduce((s, x) => s + x.pts, 0) / (g.length || 1);
        const l3 = g.slice(-3).reduce((s, x) => s + x.pts, 0) / (Math.min(3, g.length) || 1);
        const trend = l3 - avg;
        const ya = H - ((avg - lo) / (hi - lo)) * H;
        const last = pts.at(-1);
        return `
        <div class="hl-fg-row" style="${teamVars(k)}">
            ${logoImg(k, 'hl-fg-logo')}
            <svg class="hl-fg-svg" viewBox="-4 -4 ${W + 8} ${H + 8}" preserveAspectRatio="none" aria-hidden="true">
                <line x1="0" x2="${W}" y1="${ya}" y2="${ya}" class="hl-fg-avg"/>
                <path d="${path}" pathLength="1" class="hl-fg-line"/>
                ${last ? `<circle cx="${last[0]}" cy="${last[1]}" r="3.5" class="hl-fg-end"/>` : ''}
            </svg>
            <span class="hl-fg-dots">${g.slice(-5).map(x => `<i class="mc-dot mc-dot--${x.pts > x.oppPts ? 'w' : 'l'}"></i>`).join('')}</span>
            <span class="hl-fg-trend ${trend >= 0 ? 'is-up' : 'is-down'}">${trend >= 0 ? '▲' : '▼'} ${f1(Math.abs(trend))}</span>
        </div>`;
    }).join('');
    return labCard({
        id: 'lab-form', n: 11, name: 'Form guide', span: 'half', cls: 'hl-form-card',
        kicker: `Season ${D.year}`, title: "Who's hot, who's not",
        body: `<div class="hl-fg">${rows}</div>`,
        note: 'Line = points per week, dashed = season average. The arrow compares the last 3 weeks with the average.',
        cta: 'Teams', href: '#teams',
    });
}

export function topPerformers(D) {
    const src = D.archiveWeek;
    const out = [];
    src.forEach(m => [m.team1, m.team2].forEach(t => {
        const k = keyOf(t?.name);
        (t?.starters || []).forEach(p => out.push({
            name: p.name, pos: String(p.position_in_team || p.position || '').toUpperCase(),
            pts: P(p.fantasy_points), nfl: p.nfl_team || '', key: k,
        }));
    }));
    return out.filter(p => p.pts > 0).sort((a, b) => b.pts - a.pts);
}

// ═══ 12 · PODIUM (al posto del coverflow) ════════════════════════

export function seasonLeaders(D) {
    return Object.values(D.bundle?.players || {})
        .filter(p => p.total > 0)
        .sort((a, b) => b.total - a.total)
        .map(p => ({ name: p.name, pos: p.pos, nfl: p.nfl, pts: p.total, key: p.teamKey }));
}

function podiumBodyHTML(list, year) {
    if (!list.length) return '<p class="mc-text">No points yet.</p>';
    const photo = (p, cls) => `<img class="${cls}" src="images/fallback-player.svg" alt="" data-hs data-n="${esc(p.name)}" data-t="${esc(p.nfl)}" data-p="${esc(p.pos)}">`;
    const col = (p, place) => p ? `
        <a class="hl-pd-col hl-pd-col--${place}" href="#player/${year}/${esc(p.pos)}/${encodeURIComponent(p.name)}" style="${p.key ? teamVars(p.key) : ''}">
            ${photo(p, 'hl-pd-photo')}
            <b class="hl-pd-pts">${f1(p.pts)}</b>
            <span class="hl-pd-name">${esc(p.name)}</span>
            <small>${esc(p.pos)}${p.key ? ` · ${esc(T[p.key].name)}` : ''}</small>
            <span class="hl-pd-step"><em>${place}</em></span>
        </a>` : '';
    return `
    <div class="hl-pd-stage">${col(list[1], 2)}${col(list[0], 1)}${col(list[2], 3)}</div>
    <ol class="hl-pd-rest">${list.slice(3, 8).map((p, i) => `
        <li style="${p.key ? teamVars(p.key) : ''};--d:${i * 60}ms">
            <span class="hl-pd-rk">${i + 4}</span>${photo(p, 'hl-pd-mini')}
            <span class="hl-pd-rn">${esc(p.name)} <i class="mc-rail-pos pos-${esc(p.pos).toLowerCase()}">${esc(p.pos)}</i></span>
            <span class="hl-pd-rt">${p.key ? esc(T[p.key].abbr) : ''}</span>
            <b>${f1(p.pts)}</b>
        </li>`).join('')}
    </ol>`;
}

function spotHTML(D) {
    const week = topPerformers(D);
    if (!week.length) return '';
    return labCard({
        id: 'lab-spot', n: 12, tag: 'REDESIGN', name: 'Podium', span: 'half', cls: 'hl-pd-card',
        kicker: 'Top performances', title: 'On the podium',
        body: `
        <div class="mc-seg"><button type="button" class="mc-seg-btn is-active" data-pd="week">Week ${D.lastWeek}</button><button type="button" class="mc-seg-btn" data-pd="season">Season ${D.year}</button></div>
        <div class="hl-pd" data-pd-body>${podiumBodyHTML(week, D.year)}</div>`,
        note: 'Steps rise when the card comes into view. "Season" is the same leaderboard as the MVP race.',
        cta: 'Game Center', href: '#game-center',
    });
}

function mountSpot(D) {
    const card = document.getElementById('lab-spot');
    if (!card) return;
    const body = card.querySelector('[data-pd-body]');
    const lists = { week: topPerformers(D), season: seasonLeaders(D) };
    card.querySelectorAll('[data-pd]').forEach(b => b.addEventListener('click', () => {
        card.querySelectorAll('[data-pd]').forEach(x => x.classList.toggle('is-active', x === b));
        body.innerHTML = podiumBodyHTML(lists[b.dataset.pd], D.year);
        body.classList.remove('is-up'); void body.offsetWidth; body.classList.add('is-up');
        hydrateHeadshots(body, D.year);
    }));
    hydrateHeadshots(body, D.year);
    card._onReveal = () => body.classList.add('is-up');
}

// ═══ 13 · ODOMETER NUMBERS ═══════════════════════════════════════

function odoSets(D) {
    const seasons = D.league.seasons.filter(seasonStarted);
    const games = seasons.flatMap(s => TEAM_KEY_LIST.flatMap(k => s.perTeam[k]?.games || []));
    const sg = TEAM_KEY_LIST.flatMap(k => D.season.perTeam[k]?.games || []);
    const sum = (a) => a.reduce((s, g) => s + g.pts, 0);
    const max = (a) => a.reduce((m, g) => Math.max(m, g.pts), 0);
    return {
        season: [
            { v: Math.round(sum(sg)), l: 'Points scored' },
            { v: D.played.length, l: 'Weeks played' },
            { v: Math.round(max(sg) * 10), l: 'Best week', dec: 1 },
            { v: Math.round(TEAM_KEY_LIST.reduce((s, k) => s + (D.season.perTeam[k]?.benchPts || 0), 0)), l: 'Left on the bench' },
        ],
        all: [
            { v: Math.round(sum(games)), l: 'Points since 2019' },
            { v: games.length / 2, l: 'Games played' },
            { v: Math.round(max(games) * 10), l: 'Highest score', dec: 1 },
            { v: seasons.length, l: 'Seasons' },
        ],
    };
}

function odoDigits(v, dec) {
    const s = dec ? (v / 10).toFixed(1) : String(v);
    return [...s].map(ch => /\d/.test(ch)
        ? `<span class="hl-odo-d" style="--n:${ch}"><span>${'0123456789'.split('').map(x => `<i>${x}</i>`).join('')}</span></span>`
        : `<span class="hl-odo-sep">${ch}</span>`).join('');
}

function odoTiles(set) {
    return set.map((t, i) => `<div class="hl-odo-tile" style="--d:${i * 120}ms"><div class="hl-odo">${odoDigits(t.v, t.dec)}</div><small>${t.l}</small></div>`).join('');
}

function odoHTML(D) {
    const S = odoSets(D);
    return labCard({
        id: 'lab-odo', n: 13, tag: 'REDESIGN', name: 'Odometer numbers', span: 'half', cls: 'hl-odo-card',
        kicker: 'Since 2019', title: 'The league by the numbers',
        body: `<div class="mc-seg"><button type="button" class="mc-seg-btn is-active" data-odo="season">Season ${D.year}</button><button type="button" class="mc-seg-btn" data-odo="all">All-time</button></div>
            <div class="hl-odo-grid is-rest" data-odo-grid>${odoTiles(S.season)}</div>`,
        note: 'Every digit is a reel that rolls into place, like a car odometer.',
        cta: 'Records & stats', href: '#stats',
    });
}

function mountOdo(D) {
    const card = document.getElementById('lab-odo');
    if (!card) return;
    const S = odoSets(D);
    const grid = card.querySelector('[data-odo-grid]');
    const roll = (set) => {
        grid.innerHTML = odoTiles(set);
        grid.classList.add('is-rest');
        requestAnimationFrame(() => requestAnimationFrame(() => grid.classList.remove('is-rest')));
    };
    card.querySelectorAll('[data-odo]').forEach(b => b.addEventListener('click', () => {
        card.querySelectorAll('[data-odo]').forEach(x => x.classList.toggle('is-active', x === b));
        roll(S[b.dataset.odo]);
    }));
    card._onReveal = () => roll(S.season);
}

// ═══ 14 · BENCH REGRET ═══════════════════════════════════════════

function benchHTML(D) {
    const weeks = D.fantasy?.weeks || {};
    let worst = null;
    const per = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, 0]));
    Object.entries(weeks).forEach(([w, wk]) => {
        if (+w > D.cfg.regularSeasonWeeks) return;
        (wk.matchups || []).forEach(m => [m.team1, m.team2].forEach(t => {
            const k = keyOf(t?.name);
            if (!k) return;
            const starters = t.starters || [];
            (t.bench || []).forEach(p => {
                const pts = P(p.fantasy_points);
                per[k] += pts;
                const pos = String(p.position_in_team || p.position || '').toUpperCase();
                // il titolare dello stesso ruolo che ha fatto meno: il "rimpianto"
                const st = starters.filter(s => String(s.position_in_team || s.position || '').toUpperCase() === pos)
                    .sort((a, b) => P(a.fantasy_points) - P(b.fantasy_points))[0];
                const gap = st ? pts - P(st.fantasy_points) : 0;
                if (gap > (worst?.gap || 0)) worst = { k, w: +w, name: p.name, pts, gap, over: st.name, overPts: P(st.fantasy_points), pos };
            });
        }));
    });
    const max = Math.max(...Object.values(per)) || 1;
    return labCard({
        id: 'lab-bench', n: 14, name: 'Bench regret', span: 'half', cls: 'hl-bench-card', glow: '#B8433A',
        kicker: `Season ${D.year}`, title: 'Points left on the bench',
        body: `
        <div class="hl-bn">${TEAM_KEY_LIST.slice().sort((a, b) => per[b] - per[a]).map((k, i) => `
            <div class="hl-bn-row" style="${teamVars(k)};--w:${(per[k] / max) * 100}%;--d:${i * 90}ms">
                ${logoImg(k, 'hl-bn-logo')}<span class="hl-bn-bar"><i></i></span><b>${f0(per[k])}</b></div>`).join('')}
        </div>
        ${worst ? `<div class="hl-bn-worst" style="${teamVars(worst.k)}">
            <small>Biggest regret · W${worst.w}</small>
            <p><b>${esc(worst.name)}</b> scored <b>${f1(worst.pts)}</b> on the ${esc(T[worst.k].name)} bench, while ${esc(worst.over)} started at ${esc(worst.pos)} for ${f1(worst.overPts)}.</p>
            <span class="hl-bn-gap">−${f1(worst.gap)}</span>
        </div>` : ''}`,
        note: 'Biggest regret = bench player who outscored the worst starter in the same role, that week.',
        cta: 'Analysis', href: '#analysis',
    });
}

// ═══ 15 · LUCK INDEX (all-play) ══════════════════════════════════

/*
 * Il record "all-play": ogni giornata ogni squadra gioca contro TUTTE le
 * altre tre. Le vittorie attese sono quelle (diviso tre); la fortuna è quanto
 * il record vero se ne discosta — chi ha vinto incontrando l'avversario
 * giusto nella settimana giusta.
 */
function luckOf(seasons) {
    const acc = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, { w: 0, exp: 0, apw: 0, apl: 0 }]));
    seasons.forEach(s => {
        weeksOf(s).forEach(week => {
            const sc = {};
            TEAM_KEY_LIST.forEach(k => { const g = s.perTeam[k]?.games.find(x => x.week === week); if (g) sc[k] = g; });
            const ks = Object.keys(sc);
            ks.forEach(k => {
                const others = ks.filter(o => o !== k);
                const beat = others.reduce((n, o) => n + (sc[k].pts > sc[o].pts ? 1 : sc[k].pts === sc[o].pts ? 0.5 : 0), 0);
                acc[k].apw += beat; acc[k].apl += others.length - beat;
                acc[k].exp += others.length ? beat / others.length : 0;
                if (sc[k].pts > sc[k].oppPts) acc[k].w++;
            });
        });
    });
    return TEAM_KEY_LIST.map(k => ({ k, ...acc[k], luck: acc[k].w - acc[k].exp })).sort((a, b) => b.luck - a.luck);
}

function luckRowsHTML(rows) {
    const max = Math.max(1, ...rows.map(r => Math.abs(r.luck)));
    return rows.map((r, i) => `
    <div class="hl-lk-row" style="${teamVars(r.k)};--w:${(Math.abs(r.luck) / max) * 50}%;--d:${i * 80}ms" data-sign="${r.luck >= 0 ? 'p' : 'n'}">
        ${logoImg(r.k, 'hl-lk-logo')}
        <span class="hl-lk-track"><i></i><em>${r.luck >= 0 ? '+' : '−'}${f1(Math.abs(r.luck))}</em></span>
        <span class="hl-lk-meta"><b>${r.w}</b> wins · <span>${f1(r.exp)} expected</span><small>all-play ${f0(r.apw)}–${f0(r.apl)}</small></span>
    </div>`).join('');
}

function luckHTML(D) {
    return labCard({
        id: 'lab-luck', n: 15, name: 'Luck index', span: 'half', cls: 'hl-luck-card', glow: '#22c55e',
        kicker: 'All-play record', title: 'Who has been lucky?',
        body: `<div class="mc-seg"><button type="button" class="mc-seg-btn is-active" data-lk="season">Season ${D.year}</button><button type="button" class="mc-seg-btn" data-lk="all">Since 2019</button></div>
            <div class="hl-lk" data-lk-body>${luckRowsHTML(luckOf([D.season]))}</div>
            <div class="hl-lk-axis"><span>unlucky</span><span>lucky</span></div>`,
        note: 'Expected wins = how often you would have won playing all three opponents every week. Right of center: more wins than your scores deserved.',
        cta: 'Analysis', href: '#analysis',
    });
}

function mountLuck(D) {
    const card = document.getElementById('lab-luck');
    if (!card) return;
    const sets = { season: luckOf([D.season]), all: luckOf(D.league.seasons.filter(seasonStarted)) };
    const body = card.querySelector('[data-lk-body]');
    card.querySelectorAll('[data-lk]').forEach(b => b.addEventListener('click', () => {
        card.querySelectorAll('[data-lk]').forEach(x => x.classList.toggle('is-active', x === b));
        body.innerHTML = luckRowsHTML(sets[b.dataset.lk]);
    }));
}

// ═══ 16 · POSITION MIX ═══════════════════════════════════════════

const POS_ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const POS_COLOR = { QB: '#f87171', RB: '#93bbff', WR: '#4ade80', TE: '#fbbf24', K: '#c4b5fd', DEF: '#a1a1aa' };
const normPos = (p) => { p = String(p || '').toUpperCase(); return p === 'D/ST' || p === 'DST' ? 'DEF' : p; };

function posMix(D) {
    const out = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, Object.fromEntries(POS_ORDER.map(p => [p, 0]))]));
    Object.entries(D.fantasy?.weeks || {}).forEach(([w, wk]) => {
        if (+w > D.cfg.regularSeasonWeeks) return;
        (wk.matchups || []).forEach(m => [m.team1, m.team2].forEach(t => {
            const k = keyOf(t?.name);
            if (!k) return;
            (t.starters || []).forEach(p => {
                const pos = normPos(p.position_in_team || p.position);
                if (out[k][pos] != null) out[k][pos] += P(p.fantasy_points);
            });
        }));
    });
    return out;
}

export function posHTML(D) {
    const mix = posMix(D);
    const rows = TEAM_KEY_LIST.map((k, i) => {
        const tot = POS_ORDER.reduce((s, p) => s + mix[k][p], 0) || 1;
        const top = POS_ORDER.slice().sort((a, b) => mix[k][b] - mix[k][a])[0];
        return `
        <div class="hl-pm-row" style="${teamVars(k)};--d:${i * 90}ms">
            ${logoImg(k, 'hl-pm-logo')}
            <span class="hl-pm-bar">${POS_ORDER.map(p => `<i style="--g:${mix[k][p] / tot};--c:${POS_COLOR[p]}" data-tip="${esc(`${T[k].name} · ${p} ${f0(mix[k][p])} pts (${Math.round((mix[k][p] / tot) * 100)}%)`)}">${mix[k][p] / tot > 0.09 ? Math.round((mix[k][p] / tot) * 100) : ''}</i>`).join('')}</span>
            <small class="hl-pm-top">${top}</small>
        </div>`;
    }).join('');
    return labCard({
        id: 'lab-pos', n: 16, name: 'Position mix', span: 'half', cls: 'hl-pos-card',
        kicker: `Season ${D.year}`, title: 'Where the points come from',
        body: `<div class="hl-pm">${rows}</div>
            <div class="hl-pm-legend">${POS_ORDER.map(p => `<span><i style="--c:${POS_COLOR[p]}"></i>${p}</span>`).join('')}</div>
            <p class="hl-pm-tip" data-pm-tip>Hover a segment</p>`,
        note: 'Share of starters’ points by position, regular season. On the right, each team’s biggest source.',
        cta: 'Player stats', href: '#player-stats',
    });
}

export function mountPos() {
    const card = document.getElementById('lab-pos');
    if (!card) return;
    const tip = card.querySelector('[data-pm-tip]');
    card.querySelectorAll('[data-tip]').forEach(s => {
        const on = () => { tip.textContent = s.dataset.tip; tip.classList.add('is-on'); };
        s.addEventListener('mouseenter', on); s.addEventListener('click', on);
    });
}

// ═══ 17 · CLOSE CALLS ════════════════════════════════════════════

export function closeHTML(D) {
    const CLOSE = 10;
    const sg = TEAM_KEY_LIST.flatMap(k => (D.season.perTeam[k]?.games || []).map(g => ({ ...g, k })));
    if (!sg.length) return '';
    const rows = TEAM_KEY_LIST.map(k => {
        const g = sg.filter(x => x.k === k && Math.abs(x.margin) < CLOSE);
        return { k, g, w: g.filter(x => x.margin > 0).length, l: g.filter(x => x.margin < 0).length };
    }).sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.w - a.w);
    const wins = sg.filter(g => g.margin > 0);
    const closest = wins.reduce((a, g) => (g.margin < (a?.margin ?? 1e9) ? g : a), null);
    const rout = wins.reduce((a, g) => (g.margin > (a?.margin ?? -1) ? g : a), null);
    const game = (g, label) => g ? `
        <div class="hl-cc-game">
            <small>${label}</small>
            <span style="${teamVars(g.k)}">${logoImg(g.k)}<b>${f1(g.pts)}</b></span>
            <em>W${g.week}</em>
            <span style="${teamVars(g.opp)}"><b>${f1(g.oppPts)}</b>${logoImg(g.opp)}</span>
            <strong>${label === 'Closest finish' ? '' : '+'}${f1(g.margin)}</strong>
        </div>` : '';
    return labCard({
        id: 'lab-close', n: 17, name: 'Close calls', span: 'half', cls: 'hl-close-card', glow: '#f59e0b',
        kicker: `Season ${D.year} · decided by less than ${CLOSE}`, title: 'Ice in the veins',
        body: `
        <div class="hl-cc">${rows.map(r => `
            <div class="hl-cc-row" style="${teamVars(r.k)}">
                ${logoImg(r.k, 'hl-cc-logo')}
                <span class="hl-cc-chips">${r.g.sort((a, b) => a.week - b.week).map(x => `<i class="${x.margin > 0 ? 'is-w' : 'is-l'}" title="W${x.week} · ${x.margin > 0 ? '+' : ''}${f1(x.margin)} vs ${T[x.opp]?.abbr}">${x.margin > 0 ? 'W' : 'L'}</i>`).join('') || '<em>none</em>'}</span>
                <b class="hl-cc-rec">${r.w}–${r.l}</b>
            </div>`).join('')}
        </div>
        <div class="hl-cc-games">${game(closest, 'Closest finish')}${game(rout, 'Biggest rout')}</div>`,
        note: 'Every chip is a game decided by under 10 points (hover for the margin). Sorted by record in those games.',
        cta: 'Game Center', href: '#game-center',
    });
}

// ═══ 18 · DRAFT HITS & MISSES ════════════════════════════════════

function draftValue(D) {
    const pts = (n) => D.bundle?.players?.[n]?.total ?? 0;
    const picks = Object.entries(D.season.draftPicks || {}).flatMap(([k, arr]) => arr.map(p => ({ ...p, k, pts: pts(p.player) })))
        .filter(p => !['K', 'DEF', 'D/ST'].includes(String(p.pos).toUpperCase()));
    const byPts = picks.slice().sort((a, b) => b.pts - a.pts);
    byPts.forEach((p, i) => { p.rank = i + 1; });
    const byPick = picks.slice().sort((a, b) => a.pick - b.pick);
    byPick.forEach((p, i) => { p.slot = i + 1; p.value = p.slot - p.rank; });
    return {
        steals: byPick.filter(p => p.round > 3 && p.pts > 0).sort((a, b) => b.value - a.value).slice(0, 3),
        busts: byPick.filter(p => p.round <= 3).sort((a, b) => a.value - b.value).slice(0, 3),
    };
}

function draftHTML(D) {
    if (!D.bundle || !Object.keys(D.season.draftPicks || {}).length) return '';
    const { steals, busts } = draftValue(D);
    if (!steals.length) return '';
    const fig = (p, kind) => `
        <a class="hl-dh-fig hl-dh-fig--${kind}" href="#player/${D.year}/${esc(p.pos)}/${encodeURIComponent(p.player)}" style="${teamVars(p.k)}">
            <img class="hl-dh-photo" src="images/fallback-player.svg" alt="" data-hs data-n="${esc(p.player)}" data-t="${esc(p.nfl || '')}" data-p="${esc(p.pos)}">
            <span class="hl-dh-name">${esc(p.player)}</span>
            <span class="hl-dh-arrow"><s>Pick ${p.pick}</s><b>#${p.rank}</b></span>
            <small>${esc(p.pos)} · ${esc(T[p.k].name)} · ${f0(p.pts)} pts</small>
        </a>`;
    return labCard({
        id: 'lab-draft', n: 18, name: 'Draft hits & misses', span: 'wide', cls: 'hl-draft-card', glow: '#4f8cff',
        kicker: `Draft ${D.year} · so far`, title: 'Steals and busts',
        body: `
        <div class="hl-dh">
            <div><h3 class="hl-dh-h hl-dh-h--hit">Steals</h3><div class="hl-dh-row">${steals.map(p => fig(p, 'hit')).join('')}</div></div>
            <div><h3 class="hl-dh-h hl-dh-h--miss">Busts</h3><div class="hl-dh-row">${busts.map(p => fig(p, 'miss')).join('')}</div></div>
        </div>`,
        note: 'Pick number versus where the player ranks in season points among all drafted players (kickers and defenses excluded). Steals: after round 3. Busts: rounds 1–3.',
        cta: 'Draft grades', href: '#draftgrades',
    });
}

// ═══ 19 · FRANCHISE PLAYERS ══════════════════════════════════════

export function franchiseHTML(D) {
    const fp = D.league.franchisePlayers || {};
    const years = D.league.seasons.map(s => String(s.year));
    if (!TEAM_KEY_LIST.some(k => fp[k]?.length)) return '';
    return labCard({
        id: 'lab-franchise', n: 19, name: 'Franchise players', span: 'half', cls: 'hl-fr-card',
        kicker: 'Drafted again and again', title: 'Faces of the franchise',
        body: `<div class="hl-fr">${TEAM_KEY_LIST.map(k => `
            <div class="hl-fr-team" style="${teamVars(k)}">
                <header>${logoImg(k)}<b>${esc(T[k].name)}</b></header>
                ${(fp[k] || []).slice(0, 3).map(p => `
                <div class="hl-fr-p">
                    <span class="hl-fr-n">${esc(p.name)} <i class="mc-rail-pos pos-${esc(p.pos).toLowerCase()}">${esc(p.pos)}</i></span>
                    <span class="hl-fr-yrs">${years.map(y => `<i class="${p.seasons.map(String).includes(y) ? 'is-on' : ''}" title="${y}"></i>`).join('')}</span>
                </div>`).join('') || '<small class="hl-fr-none">No repeat picks</small>'}
            </div>`).join('')}
        </div>`,
        note: 'Players the same manager drafted in at least three seasons. Each dot is a season since 2019.',
        cta: 'Manager DNA', href: '#managerdna',
    });
}

// ═══ 20 · MANAGER DNA ════════════════════════════════════════════

function dnaHTML(D) {
    if (!D.dna?.managers) return '';
    const conf = { netta: 'strong', sfumata: 'moderate', debole: 'weak' };
    return labCard({
        id: 'lab-dna', n: 20, name: 'Manager DNA', span: 'half', cls: 'hl-dna-card', glow: '#a855f7',
        kicker: 'How they play the game', title: 'Four managers, four styles',
        body: `<div class="hl-dna">${TEAM_KEY_LIST.map(k => {
            // lo stesso archetipo della sezione Manager DNA: quello scritto dal
            // builder nel JSON; la funzione solo se manca (riceve i TRATTI)
            const m = D.dna.managers[k] || {};
            const a = m.archetype || (m.traits ? archetypeFor(m.traits) : null);
            return `
            <div class="hl-dna-m" style="${teamVars(k)}">
                ${logoImg(k, 'hl-dna-logo')}
                <span class="hl-dna-team">${esc(T[k].name)}</span>
                <b class="hl-dna-arch">${a ? esc(a.label) : '—'}</b>
                ${a ? `<span class="hl-dna-conf hl-dna-conf--${a.confidence}">${conf[a.confidence] || a.confidence} signal</span>` : ''}
                ${a?.blurb ? `<p>${esc(a.blurb)}</p>` : ''}
            </div>`;
        }).join('')}</div>`,
        note: 'Archetypes from Manager DNA, on closed seasons only. The badge is how solid the evidence is.',
        cta: 'Manager DNA', href: '#managerdna',
    });
}

// ═══ 21 · MARKET PULSE ═══════════════════════════════════════════

function marketHTML(D) {
    const adds = (D.waivers?.mosse || []).filter(m => m.verso === 'in' && TEAM_KEY_LIST.includes(m.squadra));
    if (!adds.length) return '';
    const per = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, adds.filter(m => m.squadra === k).length]));
    const weeks = [...new Set(adds.map(m => m.settimana).filter(w => w != null))].sort((a, b) => a - b);
    const maxW = Math.max(1, ...weeks.map(w => adds.filter(m => m.settimana === w).length));
    const max = Math.max(1, ...Object.values(per));
    const recent = adds.slice().sort((a, b) => (Number(b.data) || b.settimana || 0) - (Number(a.data) || a.settimana || 0)).slice(0, 4);
    return labCard({
        id: 'lab-market', n: 21, name: 'Market pulse', span: 'half', cls: 'hl-mk-card',
        kicker: `Season ${D.year} · waiver wire`, title: 'Who works the phones',
        body: `
        <div class="hl-mk-teams">${TEAM_KEY_LIST.slice().sort((a, b) => per[b] - per[a]).map(k => `
            <div style="${teamVars(k)};--h:${(per[k] / max) * 100}%">${logoImg(k)}<span class="hl-mk-col"><i></i></span><b>${per[k]}</b></div>`).join('')}
        </div>
        <div class="hl-mk-weeks" title="Pickups per week">${weeks.map(w => {
            const list = adds.filter(m => m.settimana === w);
            return `<span style="--h:${(list.length / maxW) * 100}%" title="W${w} · ${list.length} pickups">${TEAM_KEY_LIST.map(k => {
                const n = list.filter(m => m.squadra === k).length;
                return n ? `<i style="--c:${T[k].color};--g:${n}"></i>` : '';
            }).join('')}</span>`;
        }).join('')}</div>
        <div class="hl-mk-axis"><span>W${weeks[0] ?? ''}</span><span>pickups per week</span><span>W${weeks.at(-1) ?? ''}</span></div>
        <ul class="hl-mk-recent">${recent.map(m => `
            <li style="${teamVars(m.squadra)}">${logoImg(m.squadra)}<b>+ ${esc(m.nome)}</b><i class="mc-rail-pos pos-${esc(m.pos || '').toLowerCase()}">${esc(m.pos || '')}</i><small>W${m.settimana ?? '?'}</small></li>`).join('')}
        </ul>`,
        note: `Players added this season (source: ${D.waivers?.fonte === 'espn' ? 'ESPN transactions' : 'week-to-week roster changes'}).`,
        cta: 'All moves', href: '#waivers',
    });
}

// ═══ 22 · ROAD AHEAD ═════════════════════════════════════════════

function roadHTML(D) {
    const weeks = D.sched?.weeks || [];
    if (!weeks.length) return '';
    const first = D.cfg.regularSeasonWeeks - weeks.length + 1;
    const avg = Object.fromEntries(TEAM_KEY_LIST.map(k => {
        const g = D.season.perTeam[k]?.games || [];
        return [k, g.reduce((s, x) => s + x.pts, 0) / (g.length || 1)];
    }));
    const lo = Math.min(...Object.values(avg)), hi = Math.max(...Object.values(avg));
    const rows = TEAM_KEY_LIST.map(k => {
        const opps = weeks.map((pairs, i) => {
            const p = pairs.find(x => x.includes(k));
            return p ? { w: first + i, o: p[0] === k ? p[1] : p[0] } : null;
        }).filter(Boolean);
        const sos = opps.reduce((s, x) => s + avg[x.o], 0) / (opps.length || 1);
        return { k, opps, sos };
    }).sort((a, b) => b.sos - a.sos);
    return labCard({
        id: 'lab-road', n: 22, name: 'Road ahead', span: 'half', cls: 'hl-road-card',
        kicker: `Weeks ${first}–${D.cfg.regularSeasonWeeks} · ${D.sched.source}`, title: 'The road to the playoffs',
        body: `<div class="hl-rd">${rows.map((r, i) => `
            <div class="hl-rd-row" style="${teamVars(r.k)}">
                ${logoImg(r.k, 'hl-rd-logo')}
                <span class="hl-rd-opps">${r.opps.map(x => `<span class="hl-rd-opp" style="--t:${((avg[x.o] - lo) / ((hi - lo) || 1)).toFixed(2)};--oc:${T[x.o].bright}" title="W${x.w} vs ${esc(T[x.o].name)} (${f1(avg[x.o])} avg)">${logoImg(x.o)}<small>W${x.w}</small></span>`).join('')}</span>
                <span class="hl-rd-sos"><b>${f1(r.sos)}</b><small>${i === 0 ? 'hardest' : i === rows.length - 1 ? 'easiest' : 'opp. avg'}</small></span>
            </div>`).join('')}
        </div>`,
        note: 'Remaining regular-season opponents. The red underline gets stronger the more points that opponent averages; on the right, the average of your remaining opponents.',
        cta: 'Full standings', href: '#standings',
    });
}

// ═══ 23 · RECORD BOOK ════════════════════════════════════════════

function recordLists(D) {
    const g = allGames(D);
    return {
        high: { label: 'Highest scores', list: g.slice().sort((a, b) => b.pts - a.pts).slice(0, 6), v: x => f1(x.pts) },
        rout: { label: 'Biggest wins', list: g.filter(x => x.margin > 0).sort((a, b) => b.margin - a.margin).slice(0, 6), v: x => `+${f1(x.margin)}` },
        low: { label: 'Lowest scores', list: g.filter(x => x.pts > 0).sort((a, b) => a.pts - b.pts).slice(0, 6), v: x => f1(x.pts) },
    };
}

function recordRowsHTML(D, key) {
    const r = recordLists(D)[key];
    return r.list.map((x, i) => `
    <div class="hl-rb-row${String(x.y) === D.year ? ' is-new' : ''}" style="${teamVars(x.k)};--d:${i * 60}ms">
        <span class="hl-rb-rk">${i + 1}</span>${logoImg(x.k, 'hl-rb-logo')}
        <span class="hl-rb-who">${esc(T[x.k].name)}<small>vs ${esc(T[x.opp]?.name || '')} · ${x.y} W${x.week}</small></span>
        ${String(x.y) === D.year ? '<i class="hl-rb-new">THIS SEASON</i>' : ''}
        <b>${r.v(x)}</b>
    </div>`).join('');
}

function recordsHTML(D) {
    return labCard({
        id: 'lab-records', n: 23, name: 'Record book', span: 'half', cls: 'hl-rb-card', glow: '#d4af37',
        kicker: 'Since 2019', title: 'The record book',
        body: `<div class="mc-seg">${Object.entries(recordLists(D)).map(([k, r], i) => `<button type="button" class="mc-seg-btn${i ? '' : ' is-active'}" data-rb="${k}">${r.label}</button>`).join('')}</div>
            <div class="hl-rb" data-rb-body>${recordRowsHTML(D, 'high')}</div>`,
        note: 'Single regular-season games. Entries from the current season are flagged.',
        cta: 'Records & stats', href: '#stats',
    });
}

function mountRecords(D) {
    const card = document.getElementById('lab-records');
    if (!card) return;
    const body = card.querySelector('[data-rb-body]');
    card.querySelectorAll('[data-rb]').forEach(b => b.addEventListener('click', () => {
        card.querySelectorAll('[data-rb]').forEach(x => x.classList.toggle('is-active', x === b));
        body.innerHTML = recordRowsHTML(D, b.dataset.rb);
    }));
}

// ═══ 24 · DYNASTY TABLE ══════════════════════════════════════════

export function dynastyHTML(D) {
    const seasons = D.league.seasons.filter(seasonStarted);
    const rows = TEAM_KEY_LIST.map(k => {
        let w = 0, l = 0;
        seasons.forEach(s => { w += s.perTeam[k]?.w || 0; l += s.perTeam[k]?.l || 0; });
        return {
            k, w, l, pct: w / ((w + l) || 1),
            rings: seasons.filter(s => s.sbWinnerKey === k).length,
            finals: seasons.filter(s => s.sbWinnerKey === k || s.sbLoserKey === k).length,
            ranks: seasons.map(s => ({ y: s.year, r: s.perTeam[k]?.rank, champ: s.sbWinnerKey === k, live: !s.complete })),
        };
    }).sort((a, b) => b.rings - a.rings || b.pct - a.pct);
    return labCard({
        id: 'lab-dynasty', n: 24, name: 'Dynasty table', span: 'wide', cls: 'hl-dy-card',
        kicker: 'All-time', title: 'The dynasty table',
        body: `
        <div class="hl-dy">
            <div class="hl-dy-head"><span></span><span>Team</span><span>W–L</span><span>Win %</span><span>Titles</span><span>Finals</span><span class="hl-dy-yrs">${seasons.map(s => `<i>${String(s.year).slice(2)}</i>`).join('')}</span></div>
            ${rows.map((r, i) => `
            <div class="hl-dy-row" style="${teamVars(r.k)};--d:${i * 90}ms">
                <span class="hl-dy-pos">${i + 1}</span>
                <span class="hl-dy-team">${logoImg(r.k)}${esc(T[r.k].name)}</span>
                <span>${r.w}–${r.l}</span>
                <span class="hl-dy-pct"><i style="--w:${(r.pct * 100).toFixed(1)}%"></i>${(r.pct * 100).toFixed(1)}</span>
                <span class="hl-dy-rings">${'<b></b>'.repeat(r.rings) || '–'}</span>
                <span>${r.finals}</span>
                <span class="hl-dy-yrs">${r.ranks.map(x => `<i class="hl-dy-r hl-dy-r--${x.r || 0}${x.champ ? ' is-champ' : ''}${x.live ? ' is-live' : ''}" title="${x.y} · regular season #${x.r || '–'}${x.champ ? ' · champion' : ''}${x.live ? ' · in progress' : ''}">${x.r || ''}</i>`).join('')}</span>
            </div>`).join('')}
        </div>`,
        note: 'Regular-season record. The squares are the regular-season finish each year; the gold ring marks the champion; the dashed one is the season in progress.',
        cta: 'History', href: '#history',
    });
}

// ═══ 25 · LINEUP IQ ══════════════════════════════════════════════

function lineupHTML(D) {
    const m = D.bundle?.managers;
    if (!m || !TEAM_KEY_LIST.some(k => m[k]?.optimal)) return '';
    const rows = TEAM_KEY_LIST.map(k => ({ k, a: m[k]?.actual || 0, o: m[k]?.optimal || 0 }))
        .map(r => ({ ...r, eff: r.o ? r.a / r.o : 0 })).sort((a, b) => b.eff - a.eff);
    const C = 2 * Math.PI * 34;
    return labCard({
        id: 'lab-lineup', n: 25, name: 'Lineup IQ', span: 'half', cls: 'hl-iq-card', glow: '#22c55e',
        kicker: `Season ${D.year}`, title: 'Did they start the right guys?',
        body: `<div class="hl-iq">${rows.map((r, i) => `
            <div class="hl-iq-m" style="${teamVars(r.k)};--off:${(C * (1 - r.eff)).toFixed(1)};--c:${C.toFixed(1)};--d:${i * 120}ms">
                <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" class="hl-iq-bg"/><circle cx="40" cy="40" r="34" class="hl-iq-fg"/></svg>
                ${logoImg(r.k, 'hl-iq-logo')}
                <b>${(r.eff * 100).toFixed(1)}%</b>
                <small>${f0(r.o - r.a)} pts left out</small>
            </div>`).join('')}
        </div>`,
        note: 'Points scored by the lineup that was set, divided by the best lineup possible from the same roster each week (the Coach of the Year metric).',
        cta: 'Honors', href: '#honors',
    });
}

// ═══ Montaggio ═══════════════════════════════════════════════════

export async function initHomeLab() {
    const root = document.getElementById('lab-root');
    const status = document.getElementById('lab-status');
    try {
        status.textContent = 'Loading league data…';
        const D = await loadAll();
        status.textContent = `Season ${D.year} · last closed week ${D.lastWeek} · live: ${D.live ? `ESPN week ${D.live.week}` : 'not available'}`;
        // Ordine pensato per appaiare le mezze card: due "half" di fila
        // stanno sulla stessa riga, le "wide" prendono la riga intera.
        const cards = [
            heroHTML(D),
            jumboHTML(D),
            xrayHTML(D), spotHTML(D),
            raceHTML(D),
            seedHTML(D), roadHTML(D),
            heatHTML(D), luckHTML(D),
            draftHTML(D),
            posHTML(D), closeHTML(D),
            rivalryHTML(D), formHTML(D),
            dynastyHTML(D),
            recordsHTML(D), historyHTML(D),
            marketHTML(D), lineupHTML(D),
            dnaHTML(D), franchiseHTML(D),
            flipHTML(D), odoHTML(D),
            benchHTML(D),
            bannersHTML(D),
        ].filter(Boolean);
        root.innerHTML = `<div class="mosaic hl-mosaic">${cards.join('')}</div>`;

        mountHero(D); mountJumbo(D); mountXray(D); mountFlip(D); mountSpot(D); mountRace(D);
        mountSeed(D); mountHeat(); mountRivalry(D); mountHistory(D); mountOdo(D);
        mountLuck(D); mountPos(); mountRecords(D);
        hydrateHeadshots(root.querySelector('#lab-draft') || document.createElement('div'), D.year);

        revealOnScroll(root, { onReveal: (el) => { el.classList.add('hl-in'); el._onReveal?.(); } });

        // indice in testa: salta alla card
        const idx = document.getElementById('lab-index');
        idx.innerHTML = [...root.querySelectorAll('[data-lab]')].map(c => {
            const tag = c.querySelector('.hl-tag');
            return `<a href="#${c.id}" data-jump="${c.id}">${tag ? tag.textContent.replace(/(NEW|REDESIGN)/, ' ').trim() : c.id}</a>`;
        }).join('');
        idx.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
            e.preventDefault();
            document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
    } catch (e) {
        console.error(e);
        status.textContent = `Error: ${e.message}`;
    }
}
