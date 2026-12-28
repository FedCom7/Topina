/**
 * Team Page Section — Franchise page
 * Attivata via hash #team-capi | #team-lasers | #team-oscurus | #team-sommo
 *
 * Sopra l'hero (badge, nome, Topina Bowl, quickstats). Sotto, otto capitoli
 * con una barra che li segue scorrendo: la stagione in corso, le notizie, la bacheca, anno
 * per anno, la rosa, draft e allenatore, le rivalità, l'identità (colori e
 * divise). L'ordine è quello delle domande di chi apre la pagina: come va
 * adesso, cosa ha vinto, com'è andata negli anni, chi c'è in campo.
 *
 * La barra dei capitoli NON usa link `#tp-…`: il router è a hash, e un
 * `href="#tp-season"` porterebbe via dalla pagina squadra. Sono bottoni che
 * scorrono.
 */

import { getLeagueData, getLeagueSeason, TEAM_KEY_LIST } from '../data/league-data.js?v=593';
import { computeTeamBadges } from '../data/badges.js?v=568';
import { sbEdition } from '../ui/sb-logo-svg.js?v=15';
import { modernLogoSVG } from '../ui/sb-logo-moderno.js?v=5';
import { tecaHTML, marchioHTML } from '../ui/teca.js?v=6';
import { MODELLATI } from '../ui/girevole.js?v=10';
import { cascoSVG } from '../ui/casco-svg.js?v=19';
import { paniniCard, initPlayerModal, hydratePaniniBadges } from '../components/player-modal.js?v=903';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { sbLineup } from '../ui/field-allpro.js?v=25';
import { lastName } from '../ui/field-formation.js?v=3';
import { CURRENT_SEASON, fetchFantasyData, SEASONS, SEASONS_DESC, displayName, getSeasonConfig, weeksWithPending } from '../data.js?v=601';
import { notizieDi, infortunio } from '../data/notizie-giocatori.js?v=3';
import { ruoloVero } from '../data/scheda-giocatore.js?v=5';
import { notizieRosa } from '../ui/notizie-giocatore.js?v=1';
import { getWaiverMoves } from '../data/waiver-moves.js?v=126';
import { TEAM_PALETTE, TEAM_KEYS, TEAM_LOGO_SCALE, teamPaletteVars } from '../data/team-config.js?v=539';
import { teamLoader } from '../ui/loading-page.js?v=6';
import { niceTicks } from '../ui/charts.js?v=15';
import { uniformSVG, uniformsFor } from '../ui/uniform-svg.js?v=6';
import { montaFascia } from './locker-room.js?v=14';
import { getManagerDNA, CONFIDENCE_LABEL, CONFIDENCE_NOTE } from '../data/manager-dna.js?v=3';
import { fetchSeasonSchedule } from '../data/espn-fantasy.js?v=183';

// Il motore del Draft Grade si carica solo quando il capitolo Draft entra a
// schermo: sono proiezioni di sette stagioni, e chi guarda la classifica in
// cima non deve pagarle. La versione è la stessa degli altri import di
// draftgrades.js, o il modulo verrebbe caricato due volte con due cache.
const loadDraftGrades = () => import('./draftgrades.js?v=950');

// Converte numero in romano per gli sticker Super Bowl (stagione 2019 = I, 2020 = II, …)
function _toRoman(n) {
    const vals = [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    let r = '';
    for (const [v, s] of vals) { while (n >= v) { r += s; n -= v; } }
    return r;
}

export function _sbRoman(year) {
    return _toRoman(parseInt(year) - 2018);
}

/* `color` è il ruolo `identity` della palette in js/data/team-config.js, non
   un valore scritto qui: le tinte di una squadra stanno in un posto solo,
   e cambiarle là le cambia ovunque. Le divise non sono più un JPG per squadra:
   le disegna js/ui/uniform-svg.js con le stesse tinte. */
export const TEAMS = {
    capi: {
        key: 'capi',
        name: 'Capi dei Pianeti',
        color: TEAM_PALETTE.capi.identity,
        logo: 'Team%20Logo/team_capi.svg',
        bio: `Founded in 2019 with the vision of those who look far ahead, Capi dei Pianeti have always operated on a different scale. Their orange burns like the sun of a distant solar system: impossible to ignore, impossible not to recognize. Every draft has been a planned invasion, every season a conquest. They don't play in a league — they rule a universe.`,
    },
    lasers: {
        key: 'lasers',
        name: 'Lasers',
        color: TEAM_PALETTE.lasers.identity,
        logo: 'Team%20Logo/team_lasers.svg',
        bio: `The Lasers don't shout. They cut. Since 2019, this franchise has built its identity on absolute precision: every draft pick a calculated move, every lineup a perfect formula. The gold in their emblem isn't decoration — it's the signature of those who don't make mistakes. When the Lasers fire the beam, the game is already decided.`,
    },
    oscurus: {
        key: 'oscurus',
        name: 'Oscurus',
        color: TEAM_PALETTE.oscurus.identity,
        logo: 'Team%20Logo/team_oscurus.svg',
        bio: `From darkness rise the dominators. Oscurus has existed since 2019 as a silent force that grows in the shadows until it's too late to stop it. Their dark maroon crest speaks of blood spilled every week, of broken defenses and victories built with iron. They don't seek the crowd's love — they seek the ring. And when they find it, no one is surprised.`,
    },
    sommo: {
        key: 'sommo',
        name: 'Sommo',
        color: TEAM_PALETTE.sommo.identity,
        logo: 'Team%20Logo/team_sommo.svg',
        bio: `The name doesn't lie. Sommo has been, since 2019, the franchise that chose the path of strategy where others chose instinct. Their midnight green is that of deep water at night, of long-term plans, of decisions that only make sense in hindsight. There's no need to shout when you're already the strongest in the room.`,
    },
};

let _badgesByTile = null; // badge correnti indicizzati per il popover

const CHAPTERS = [
    ['season', 'This Season'],
    ['news', 'News'],
    ['trophies', 'Trophy Room'],
    ['years', 'Year by Year'],
    ['roster', 'Roster'],
    ['draft', 'Draft & Manager'],
    ['rivals', 'Rivalries'],
    ['identity', 'Franchise'],
];

/* Gli stadi di casa: la foto viene dai modelli 3D (stessa inquadratura e stessa
   ora per tutti). Sommo non c'è ancora: senza voce il blocco non esce. */
export const STADI = { capi: 'Planet Dome', lasers: 'The Laser Dome', oscurus: 'Oscurus Arena' };
const stadioHTML = (key) => !STADI[key] ? '' : `
            <figure class="fr-stadio">
                <img src="images/stadi/${key}.webp" srcset="images/stadi/${key}-s.webp 1200w, images/stadi/${key}.webp 2400w" sizes="(max-width: 767px) 100vw, 1300px" width="2400" height="1500" alt="${STADI[key]} at dusk" loading="lazy" decoding="async">
                <figcaption>${STADI[key]}</figcaption>
            </figure>`;

const ordinal = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const recordStr = (w, l, t) => `${w}–${l}${t ? `–${t}` : ''}`;
const resultOf = (g) => g.pts > g.oppPts ? 'W' : g.pts < g.oppPts ? 'L' : 'T';

/* Nome del capitolo in piccolo, poi una frase che dice già com'è andata, come in
   Standings e League History. La frase arriva coi dati (`rispondi`). */
function chapterHead(id, title, sub = '', risposta = '') {
    return `
    <header class="tp-ch-head">
        <h2 class="tp-ch-title">${title}</h2>
        <span class="tp-ch-sub" id="tp-${id}-sub">${sub}</span>
        <p class="cl-risposta tp-ch-ans" id="tp-${id}-ans">${risposta}</p>
    </header>`;
}
const rispondi = (id, testo) => { const el = document.getElementById(`tp-${id}-ans`); if (el) el.textContent = testo; };
const NUMERI = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const aParole = (n) => NUMERI[n] || String(n);
const elenco = (nomi) => nomi.length < 2 ? nomi.join('') : `${nomi.slice(0, -1).join(', ')} and ${nomi[nomi.length - 1]}`;

/* Il corpo della pagina. Non si stampa al primo render: finche' i dati non ci
   sono al suo posto c'e' UN caricamento grosso, non venti spinnerini dentro
   venti riquadri vuoti. L'hero sopra invece si stampa subito: nome, colori e
   logo non aspettano nessuna fetch.
   I `${spinner}` qui dentro restano: valgono per i riquadri che DOPO si
   riempiono per conto loro (rosa, waiver, draft fanno le loro richieste). */
function pageHTML(team, spinner) {
    return `
    <div class="section-inner team-bento" id="team-bento">
        <nav class="tp-nav" id="tp-nav" aria-label="${team.name} chapters">
            <div class="tp-nav-track">${CHAPTERS.map(([id, label]) => `
                <button type="button" class="tp-nav-btn" data-ch="${id}">${label}</button>`).join('')}
            </div>
        </nav>

        <section class="tp-chapter" id="tp-season" data-ch="season">
            ${chapterHead('season', 'This Season')}
            <div class="tp-grid">
                <div class="cell-season"><div id="team-season">${spinner}</div></div>
            </div>
        </section>

        <section class="tp-chapter" id="tp-news" data-ch="news">
            ${chapterHead('news', 'Team News', 'Rotowire')}
            <div class="tp-grid tn-griglia" id="team-news">${spinner}</div>
        </section>

        <section class="tp-chapter" id="tp-trophies" data-ch="trophies">
            ${chapterHead('trophies', 'Trophy Room', '')}
            <div class="tp-grid">
                <div class="bento-cell cell-shelf" style="--cell-i:1"><div id="team-shelf"></div></div>
                <div class="bento-cell cell-records" style="--cell-i:2">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">Franchise Records</h3>
                        <span class="bento-cell-sub">Regular season · <span class="tr-lr-key">League record</span> = best of all four</span>
                    </div>
                    <div id="team-records"></div>
                </div>
            </div>
        </section>

        <section class="tp-chapter" id="tp-years" data-ch="years">
            ${chapterHead('years', 'Year by Year', 'Pick a season')}
            <div class="tp-grid">
                <div class="cell-history" id="team-history"></div>
                <div class="bento-cell cell-years" style="--cell-i:4"><div id="team-years"></div></div>
            </div>
        </section>

        <section class="tp-chapter" id="tp-roster" data-ch="roster">
            ${chapterHead('roster', 'Roster')}
            <a class="lk-fascia" id="team-locker" href="#locker-room/${team.key}" aria-label="Enter the ${team.name} locker room"><span class="lk-fascia-scena"></span><span class="lk-fascia-voce">Enter the locker room ›</span></a>
            <div class="tp-grid">
                <div class="bento-cell cell-roster" style="--cell-i:5">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">The Lineup</h3>
                        <span class="bento-cell-sub" id="team-roster-sub">Last completed week</span>
                    </div>
                    <div id="team-roster">${spinner}</div>
                </div>
                <div class="bento-cell cell-bench" style="--cell-i:6">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">Bench</h3>
                        <span class="bento-cell-sub" id="team-bench-sub">Reserves</span>
                    </div>
                    <div id="team-bench">${spinner}</div>
                </div>
                <div class="bento-cell cell-waivers" style="--cell-i:7">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">Waiver Wire</h3>
                        <span class="bento-cell-sub" id="team-waivers-sub">In and out</span>
                    </div>
                    <div id="team-waivers">${spinner}</div>
                </div>
            </div>
        </section>

        <section class="tp-chapter" id="tp-draft" data-ch="draft">
            ${chapterHead('draft', 'Draft & Manager', '', 'Every draft, graded.')}
            <div class="tp-grid">
                <div class="bento-cell cell-dna tp-pieno" style="--cell-i:8">${marchioHTML(team.key)}<div id="team-dna">${spinner}</div></div>
                <div class="bento-cell cell-drafts" style="--cell-i:9">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">Draft Grades</h3>
                        <span class="bento-cell-sub">Judged on draft-day projections</span>
                    </div>
                    <div id="team-drafts"></div>
                </div>
                <div class="bento-cell cell-players" style="--cell-i:10">
                    <div class="bento-cell-head">
                        <h3 class="bento-cell-title">Franchise Players</h3>
                        <span class="bento-cell-sub">Drafted in 3+ seasons</span>
                    </div>
                    <div class="team-flags" id="team-flags">${spinner}</div>
                </div>
            </div>
        </section>

        <section class="tp-chapter" id="tp-rivals" data-ch="rivals">
            ${chapterHead('rivals', 'Rivalries', 'Regular-season head to head')}
            <div class="tp-grid" id="team-rivals"></div>
        </section>

        <section class="tp-chapter" id="tp-identity" data-ch="identity">
            ${chapterHead('identity', 'Franchise', 'Since 2019', `${STADI[team.key] ? 'The stadium, the' : 'The'} colors and the four uniforms.`)}${stadioHTML(team.key)}
            <div class="tp-grid">
                <div class="bento-cell cell-identity" id="team-franchise" style="--cell-i:11"></div>
            </div>
        </section>
    </div>`;
}

export function initTeam() {
    const hash = location.hash.slice(1); // es. 'team-capi'
    const teamKey = hash.replace('team-', '');
    const team = TEAMS[teamKey];
    if (!team) return;

    const section = document.getElementById('team');
    section.setAttribute('style', teamPaletteVars(team.key));

    const spinner = '<div class="loading-state"><div class="spinner"></div></div>';
    section.innerHTML = `
        <header class="team-hero">
            <div class="th-bg">
                <div class="th-glow th-glow-a"></div>
                <div class="th-glow th-glow-b"></div>
                <div class="th-grid"></div>
            </div>
            <img class="th-watermark" src="${team.logo}" alt="" aria-hidden="true"
                 onerror="this.style.display='none'">
            <div class="th-sb-stickers" id="team-sb-stickers"></div>
            <div class="sticker-field" id="team-stickers"></div>
            <div class="th-content section-inner">
                <span class="th-kicker">Topina League · Est. 2019</span>
                <h1 class="th-name">${team.name}</h1>
                <dl class="th-quickstats" id="team-quickstats"></dl>
                <div class="badge-pop" id="badge-pop" hidden></div>
            </div>
            <div class="th-fade"></div>
        </header>
        <div class="section-inner team-bento" id="team-body">${teamLoader(team.logo, team.color, `Opening the ${team.name} vault`)}</div>
    `;

    getLeagueData().then(league => {
        // Se nel frattempo l'utente ha cambiato pagina, non renderizzare
        if (!location.hash.includes(team.key)) return;
        // il corpo nasce adesso, al posto del caricamento
        document.getElementById('team-body').outerHTML = pageHTML(team, spinner);
        const at = league.allTime[team.key];
        const lastComplete = [...league.seasons].reverse().find(s => s.complete);
        const isReigningChamp = lastComplete?.sbWinnerKey === team.key;
        renderSBStickers(at.sbWins);
        renderQuickStats(at);
        renderStickers(team.key, computeTeamBadges(league, team.key), isReigningChamp, lastComplete?.year);
        bindChapterNav(section);
        renderSeason(league, team);
        renderNews(team);
        renderShelf(at, team.key);
        renderRecords(league, team.key);
        renderYears(league, team);
        renderRoster(team, league);
        montaFascia(document.getElementById('team-locker'), team.key);
        renderWaivers(team);
        renderDNA(team);
        renderDrafts(league, team);
        renderFlags(league.franchisePlayers[team.key] || [], team);
        renderRivals(league, team.key);
        renderFranchise(team);
        bindTips(section);
        bindStickerPop(section);
    }).catch(e => {
        console.error('Team page load error:', e);
    });
}

/* ─── Hero: i Topina Bowl vinti (in alto a destra, uno per titolo) ───
   È il LOGO dell'edizione — lo stesso che il Game Center dipinge sul
   campo della finale — così il titolo del 2025 si riconosce dal suo logo e non
   da una scritta.

   `crop` toglie l'aria sopra e sotto il marchio: dentro un riquadro di 104px
   la tela quadrata sprecherebbe un terzo dell'altezza. Il rapporto del
   riquadro nel CSS (104×84) è quello del marchio, se no il logo entra
   rimpicciolito. */
function renderSBStickers(years) {
    const el = document.getElementById('team-sb-stickers');
    if (!el) return;
    if (!years.length) { el.innerHTML = ''; return; }
    el.innerHTML = years.map((year, i) => {
        const ed = sbEdition(year);
        return `
        <div class="sb-sticker" style="--stk-i:${i}" title="Topina Bowl ${_sbRoman(year)} — ${year}">
            ${modernLogoSVG({ edition: ed, crop: true, className: 'sb-logo-badge', idPrefix: `hero-${year}` })}
        </div>`;
    }).join('');
}

function renderQuickStats(at) {
    const el = document.getElementById('team-quickstats');
    if (!el) return;
    const winPct = at.games ? (at.w / at.games * 100) : 0;
    const chips = [
        { label: 'Record', value: `${at.w}–${at.l}${at.t ? `–${at.t}` : ''}` },
        { label: 'Win %', value: `${winPct.toFixed(1)}%`, count: winPct, decimals: 1, suffix: '%' },
        { label: 'Titles', value: String(at.sbWins.length), count: at.sbWins.length, decimals: 0 },
        { label: 'Points scored', value: fmtPts(at.pf), count: at.pf, decimals: 0 },
    ];
    el.innerHTML = chips.map((c, i) => `
        <div style="--chip-i:${i}">
            <dt>${c.label}</dt>
            <dd ${c.count != null ? `data-count="${c.count}" data-decimals="${c.decimals}" data-suffix="${c.suffix || ''}"` : ''}>${c.value}</dd>
        </div>
    `).join('');
    el.querySelectorAll('[data-count]').forEach(_countUp);
}

function _countUp(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals) || 0;
    const suffix = el.dataset.suffix || '';
    const dur = 900;
    const fmt = (v) => decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString('en-US');
    const start = performance.now();
    const tick = (now) => {
        const p = Math.min((now - start) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}

function fmtPts(n) {
    return Math.round(n).toLocaleString('en-US');
}

// ─── Hero: sticker wall (solo badge sbloccati) ───────────────────

let _lastStickerArgs = null; // per ricalcolare il layout al resize

/* I disegni (mascotte comprese, 170 KB) si scaricano solo qui: team.js lo
   importa app.js, e le altre pagine non ne hanno bisogno. */
const _stickerModules = () => Promise.all([import('../ui/badge-svg.js?v=523'), import('../ui/sticker-wall.js?v=3')]);

// Le misure del titolo sono affidabili solo a layout stabile: rimanda di
// due frame il primo calcolo (font e reflow del contenuto appena iniettato)
function renderStickers(...args) {
    _lastStickerArgs = args;
    _stickerModules().then(mods => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (_lastStickerArgs === args) _renderStickers(mods, ...args);   // nel frattempo si può cambiare squadra
    }))).catch(e => console.error('Stickers load error:', e));
}

function _renderStickers([{ stickerSVG, champStickerSVG }, { mountWall, wallItems }], teamKey, badges, isReigningChamp, champYear) {
    const field = document.getElementById('team-stickers');
    const name = document.querySelector('#team .th-name');
    if (!field || !name) return;

    const items = wallItems(badges, teamKey, stickerSVG);
    if (isReigningChamp) {
        items.push({
            id: 'reigning-champ', name: 'Reigning Champion', champ: true, svg: champStickerSVG(),
            badge: { name: 'Reigning Champion', description: `Holder of the ${champYear} Topina League title.` },
            instance: { season: champYear, detail: 'Reigns until someone dethrones them' },
        });
    }
    _badgesByTile = Object.fromEntries(items.map(it => [it.id, it]));
    mountWall({
        field, name, items,
        content: document.querySelector('#team .th-content'),
        kicker: document.querySelector('#team .th-kicker'),
        stats: document.getElementById('team-quickstats'),
        blocked: document.getElementById('team-sb-stickers'),
    });

    if (!_resizeBound) {
        _resizeBound = true;
        let t = null;
        window.addEventListener('resize', () => {
            clearTimeout(t);
            t = setTimeout(() => {
                if (_lastStickerArgs && document.getElementById('team-stickers')) {
                    renderStickers(..._lastStickerArgs);
                }
            }, 150);
        });
    }
    // Il primo render può avvenire prima che il font display sia caricato: le misure
    // del nome cambiano col font → ricalcola il layout quando i font sono pronti
    if (!_fontsBound && document.fonts?.ready) {
        _fontsBound = true;
        document.fonts.ready.then(() => {
            if (_lastStickerArgs && document.getElementById('team-stickers')) {
                renderStickers(..._lastStickerArgs);
            }
        });
    }
}
let _resizeBound = false;
let _fontsBound = false;

function bindStickerPop(section) {
    const wall = section.querySelector('.team-hero');
    const pop = document.getElementById('badge-pop');
    if (!wall || !pop) return;

    const show = (tile) => {
        const data = _badgesByTile?.[tile.dataset.tile];
        if (!data) return;
        const { badge, instance } = data;
        const instances = instance ? [instance] : badge.instances;
        const list = instances.length
            ? `<ul class="badge-pop-list">${instances.map(i =>
                `<li>${i.season ? `<strong>${i.season}</strong> · ` : ''}${i.detail || ''}</li>`).join('')}</ul>`
            : '<p class="badge-pop-locked">Not unlocked yet</p>';
        pop.innerHTML = `
            <div class="badge-pop-name">${badge.name}</div>
            <div class="badge-pop-desc">${badge.description}</div>
            ${list}`;
        pop.hidden = false;
        // Posiziona vicino al tile, dentro la cella
        const cell = pop.parentElement;
        const cellRect = cell.getBoundingClientRect();
        const tileRect = tile.getBoundingClientRect();
        const popW = Math.min(280, cellRect.width - 24);
        pop.style.width = popW + 'px';
        let left = tileRect.left - cellRect.left + tileRect.width / 2 - popW / 2;
        left = Math.max(12, Math.min(left, cellRect.width - popW - 12));
        pop.style.left = left + 'px';
        pop.style.top = (tileRect.bottom - cellRect.top + 8) + 'px';
    };
    const hide = () => { pop.hidden = true; };

    wall.addEventListener('click', (e) => {
        const tile = e.target.closest('.sticker');
        if (!tile) return;
        pop.dataset.tile = tile.dataset.tile;
        show(tile);
    });
    wall.addEventListener('mouseover', (e) => {
        const tile = e.target.closest('.sticker');
        if (tile) { pop.dataset.tile = tile.dataset.tile; show(tile); }
    });
    wall.addEventListener('mouseleave', hide);
    section.addEventListener('click', (e) => {
        if (!e.target.closest('.sticker') && !e.target.closest('.badge-pop')) hide();
    });
    if (!_escBound) {
        _escBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const p = document.getElementById('badge-pop');
                if (p) p.hidden = true;
            }
        });
    }
}
let _escBound = false;

// ─── La barra dei capitoli ──────────────────────────────────────

/* Bottoni, non link: vedi l'intestazione del file. Il capitolo acceso è
   quello che occupa la fascia alta dello schermo (rootMargin), non il primo
   che spunta dal basso: con capitoli alti il secondo criterio accendeva quello
   sotto mentre si stava ancora leggendo quello sopra. */
let _chapterObs = null;
function bindChapterNav(section) {
    const nav = section.querySelector('#tp-nav');
    if (!nav) return;
    const btns = [...nav.querySelectorAll('.tp-nav-btn')];
    const setActive = (id) => btns.forEach(b => {
        const on = b.dataset.ch === id;
        b.classList.toggle('is-active', on);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        // la barra su telefono scorre in orizzontale: il bottone acceso resta in vista
        if (on && nav.scrollWidth > nav.clientWidth) {
            nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
        }
    });
    nav.addEventListener('click', (e) => {
        const b = e.target.closest('.tp-nav-btn');
        if (!b) return;
        section.querySelector(`#tp-${b.dataset.ch}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    _chapterObs?.disconnect();
    _chapterObs = new IntersectionObserver((entries) => {
        entries.forEach(en => { if (en.isIntersecting) setActive(en.target.dataset.ch); });
        // tornati sull'hero non c'è nessun capitolo nella fascia: vale il primo
        if (section.querySelector('#tp-season')?.getBoundingClientRect().top > innerHeight * 0.4) setActive('season');
    }, { rootMargin: '-30% 0px -60% 0px' });
    section.querySelectorAll('.tp-chapter').forEach(ch => _chapterObs.observe(ch));
    setActive('season');
}

// ─── Tooltip condiviso ──────────────────────────────────────────

/* Un solo fumetto per tutta la pagina: ogni segno con `data-tip` lo chiama.
   Il testo è già HTML pronto (lo scrive chi disegna il segno). Il fumetto sta
   in `position: fixed`, quindi non serve un contenitore posizionato attorno a
   ogni grafico, e non viene tagliato dall'overflow delle card. */
function bindTips(section) {
    let tip = document.getElementById('tp-tip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'tp-tip';
        tip.className = 'tp-tip';
        tip.setAttribute('role', 'tooltip');
        document.body.appendChild(tip);
    }
    const place = (e) => {
        const pad = 14;
        const r = tip.getBoundingClientRect();
        let x = e.clientX + pad;
        let y = e.clientY - r.height - pad;
        if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
        if (y < 8) y = e.clientY + pad;
        tip.style.transform = `translate(${Math.max(8, x)}px, ${y}px)`;
    };
    section.addEventListener('pointerover', (e) => {
        const t = e.target.closest('[data-tip]');
        if (!t) return;
        tip.innerHTML = t.dataset.tip;
        tip.classList.add('is-on');
        place(e);
    });
    section.addEventListener('pointermove', (e) => {
        if (tip.classList.contains('is-on') && e.target.closest('[data-tip]')) place(e);
    });
    section.addEventListener('pointerout', (e) => {
        const t = e.target.closest('[data-tip]');
        if (t && !t.contains(e.relatedTarget)) tip.classList.remove('is-on');
    });
}

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// ─── 01 · La stagione in corso ──────────────────────────────────

function currentStreak(games) {
    if (!games.length) return '—';
    const kind = resultOf(games[games.length - 1]);
    let n = 0;
    for (let i = games.length - 1; i >= 0 && resultOf(games[i]) === kind; i--) n++;
    return `${kind}${n}`;
}

function weekLabel(w, cfg) {
    if (w === cfg.superBowlWeek) return 'Topina Bowl';
    if (w > cfg.regularSeasonWeeks) return 'Playoffs';
    return `Week ${w}`;
}

/** Il prossimo avversario: la prima giornata dopo l'ultima giocata in cui la
 *  squadra compare. Il calendario su Firebase c'è per intero dal primo giorno,
 *  coi punteggi a zero. */
function nextMatchup(data, teamKey, afterWeek) {
    if (!data?.weeks) return null;
    const weeks = Object.keys(data.weeks).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    for (const w of weeks) {
        if (w <= afterWeek) continue;
        for (const m of (data.weeks[String(w)]?.matchups || [])) {
            const k1 = TEAM_KEYS[displayName(m.team1?.name)];
            const k2 = TEAM_KEYS[displayName(m.team2?.name)];
            if (k1 === teamKey && k2) return { week: w, opp: k2 };
            if (k2 === teamKey && k1) return { week: w, opp: k1 };
        }
    }
    return null;
}

async function renderSeason(league, team) {
    const box = document.getElementById('team-season');
    const sub = document.getElementById('tp-season-sub');
    if (!box) return;
    const key = team.key;
    let s = league.seasons.find(x => x.year === CURRENT_SEASON && x.perTeam[key]?.games.length);
    const live = !!s && !s.complete;
    // prima del primo kickoff la stagione "in corso" non ha partite: si
    // racconta l'ultima giocata, e lo si dice nel sottotitolo
    if (!s) s = [...league.seasons].reverse().find(x => x.perTeam[key]?.games.length);
    if (!s) { box.innerHTML = '<p class="team-empty">No games played yet.</p>'; return; }
    if (sub) {
        const games = s.perTeam[key].games;
        const last = games[games.length - 1];
        sub.textContent = s.year === CURRENT_SEASON
            ? `${s.year} · through week ${last.week}${s.complete ? ' · final' : ''}`
            : `${s.year} · last season played`;
    }
    rispondi('season', fraseStagione(s, key));
    await disegnaStagione(box, s, team, live);
}

/** "Third of four. Won the last two." (il record è il numero grande sotto) oppure com'è finita, a stagione chiusa. */
function fraseStagione(s, key) {
    const t = s.perTeam[key];
    const posto = ['', 'First', 'Second', 'Third', 'Last'][t.rank] || '';
    if (s.complete) return t.sbWin ? 'League champions.' : t.sbAppearance ? 'Beaten in the final.' : `${posto} of four.`;
    const st = currentStreak(t.games);
    const n = parseInt(st.slice(1));
    return `${posto} of four.${n > 1 && st[0] !== 'T' ? ` ${st[0] === 'W' ? 'Won' : 'Lost'} the last ${aParole(n).toLowerCase()}.` : ''}`;
}

/**
 * Lo stesso riquadro "This Season", ma di una stagione qualunque, dentro
 * Analysis (tab Trends della squadra). Porta con se' i colori della squadra e
 * il suo fumetto, perche' fuori dalla pagina squadra non ci sono.
 */
export async function montaStagione(box, key, year) {
    const team = TEAMS[key];
    const s = await getLeagueSeason(year).catch(() => null);
    if (!team || !box.isConnected) return;
    if (!s?.perTeam[key]?.games.length) { box.innerHTML = '<p class="team-empty">No games played yet.</p>'; return; }
    box.setAttribute('style', teamPaletteVars(key));
    box.innerHTML = '<div class="cell-season"><div></div></div>';
    bindTips(box);
    await disegnaStagione(box.querySelector('.cell-season > div'), s, team, !s.complete);
}

/** Il riquadro di una stagione. Tutto si cerca DENTRO `box` e non per id: la
 *  pagina squadra e Analysis possono essere nel documento insieme. */
async function disegnaStagione(box, s, team, live) {
    const key = team.key;
    const t = s.perTeam[key];
    const cfg = getSeasonConfig(s.year);
    const games = t.games;
    const last = games[games.length - 1];

    // rank nei punti fatti fra le quattro
    const pfRank = 1 + TEAM_KEY_LIST.filter(k => k !== key && (s.perTeam[k]?.pf || 0) > t.pf).length;
    const paRank = 1 + TEAM_KEY_LIST.filter(k => k !== key && (s.perTeam[k]?.pa || 0) < t.pa).length;
    const avg = t.pf / games.length;

    let outcome = '';
    if (s.complete) {
        outcome = t.sbWin ? 'Champion' : t.sbAppearance ? 'Runner-up' : `Finished ${ordinal(t.rank)}`;
    }

    // media di lega di ogni giornata: il metro della colonna
    const leagueAvg = {};
    for (let w = 1; w <= cfg.superBowlWeek; w++) {
        const pts = TEAM_KEY_LIST.flatMap(k => [...(s.perTeam[k]?.games || []), ...(s.perTeam[k]?.playoffGames || [])].filter(g => g.week === w).map(g => g.pts));
        if (pts.length) leagueAvg[w] = pts.reduce((a, b) => a + b, 0) / pts.length;
    }

    const kpi = (v, label, extra = '') => `
        <div><dt>${label}</dt><dd>${v}</dd>${extra ? `<dd class="ts-kpi-nota">${extra}</dd>` : ''}</div>`;

    box.innerHTML = `
    <div class="ts-wrap">
        <div class="ts-left tp-pieno">${marchioHTML(key)}
            <div class="ts-record">
                <span class="ts-record-n">${recordStr(t.w, t.l, t.t)}</span>
                <span class="ts-record-lab">${s.year} record${outcome ? ` · <b>${outcome}</b>` : ''}</span>
            </div>
            <dl class="ts-kpis">
                ${kpi(ordinal(t.rank || 0), 'Standing', 'of 4')}
                ${kpi(currentStreak(games), 'Streak')}
                ${kpi(fmtScore(avg), 'Pts / game')}
                ${kpi(fmtPts(t.pf), 'Points for', `${ordinal(pfRank)} in league`)}
                ${kpi(fmtPts(t.pa), 'Points against', `${ordinal(paRank)} fewest`)}
                ${kpi(t.highGame ? fmtScore(t.highGame.pts) : '—', 'Season high', t.highGame ? `week ${t.highGame.week}` : '')}
            </dl>
            <div class="ts-games">${gameCard('Last game', last, cfg)}</div>
        </div>
        <div class="ts-chart bento-cell">
            <div class="ts-chart-head">
                <span class="ts-chart-title">Points by week</span>
                <span class="tl-legend">
                    <span class="tl-leg"><i class="tl-sw tl-sw--w"></i>Win</span>
                    <span class="tl-leg"><i class="tl-sw tl-sw--l"></i>Loss</span>
                    <span class="tl-leg"><i class="tl-sw tl-sw--avg"></i>League average</span>
                </span>
            </div>
            ${weeklyChart([...games, ...(t.playoffGames || [])], leagueAvg, cfg, team)}
        </div>
    </div>
    <div class="ts-h2h-head">
        <span class="ts-chart-title">Head to head · ${s.year}</span>
        <span class="ts-h2h-note">Regular season only</span>
    </div>
    <div class="ts-h2h"></div>`;

    // il calendario intero viene da ESPN: su Firebase le giornate future non ci sono
    const [data, espnSched] = await Promise.all([
        fetchFantasyData(s.year).catch(() => null),
        s.complete ? null : fetchSeasonSchedule(s.year).catch(() => null),
    ]);
    renderSeasonH2H(box.querySelector('.ts-h2h'), s, key, data, cfg, espnSched);
    if (!live) return;
    // prima Firebase (c'è solo la giornata dopo, e non sempre), poi ESPN
    let next = nextMatchup(data, key, last.week);
    if (!next && espnSched) {
        const keyOf = (n) => TEAM_KEYS[displayName(n)];
        const m = espnSched.filter(x => x.week > last.week).sort((a, b) => a.week - b.week)
            .find(x => keyOf(x.home) === key || keyOf(x.away) === key);
        const opp = m && keyOf(keyOf(m.home) === key ? m.away : m.home);
        if (opp) next = { week: m.week, opp };
    }
    const slot = box.querySelector('.ts-games');
    if (next && slot) {
        const opp = TEAMS[next.opp];
        const o = s.perTeam[next.opp];
        const h2h = games.filter(g => g.opp === next.opp);
        slot.insertAdjacentHTML('beforeend', `
        <div class="ts-game ts-game--next" style="${teamPaletteVars(opp.key)}">
            <span class="ts-game-k">Up next · ${weekLabel(next.week, cfg)}</span>
            <div class="ts-game-row">
                <img src="${opp.logo}" alt="" class="ts-game-logo">
                <div class="ts-game-who">
                    <a href="#team-${next.opp}" class="ts-game-opp">${opp.name}</a>
                    <span class="ts-game-meta">${o ? `${recordStr(o.w, o.l, o.t)} · ${ordinal(o.rank)}` : ''}${h2h.length ? ` · ${h2h.filter(g => g.won).length}–${h2h.filter(g => resultOf(g) === 'L').length} this year` : ''}</span>
                </div>
            </div>
        </div>`);
    }
}

/* Gli scontri diretti di QUESTA stagione, uno per avversario. In una lega a
   quattro ci si incontra cinque volte in regular season: le sfide giocate
   hanno il risultato, quelle ancora in calendario restano come caselle vuote
   con la giornata — così si vede anche quanto manca, non solo com'è andata.
   Le partite giocate vengono dal registro della stagione (`games`), il
   calendario da Firebase, dove le giornate future ci sono già coi punteggi a
   zero. */
function renderSeasonH2H(box, s, key, data, cfg, espnSched = null) {
    if (!box) return;
    const games = s.perTeam[key]?.games || [];
    const played = new Map(games.map(g => [g.week, g]));
    // il calendario di regular season: giornata → avversario
    const sched = [];
    for (let w = 1; w <= cfg.regularSeasonWeeks; w++) {
        const g = played.get(w);
        if (g) { sched.push({ week: w, opp: g.opp, g }); continue; }
        const pairs = [
            ...(espnSched || []).filter(m => m.week === w).map(m => [m.home, m.away]),
            ...(data?.weeks?.[String(w)]?.matchups || []).map(m => [m.team1?.name, m.team2?.name]),
        ];
        for (const [a, b] of pairs) {
            const k1 = TEAM_KEYS[displayName(a)];
            const k2 = TEAM_KEYS[displayName(b)];
            if (k1 === key && k2) { sched.push({ week: w, opp: k2, g: null }); break; }
            if (k2 === key && k1) { sched.push({ week: w, opp: k1, g: null }); break; }
        }
    }
    /* Senza il calendario intero (ESPN non risponde) non si sa quante sfide
       restano: allora una serie non si dichiara mai chiusa — "Swept them"
       dopo due partite su cinque sarebbe falso. */
    const known = s.complete || sched.length === cfg.regularSeasonWeeks;
    const nextWeek = sched.find(x => !x.g)?.week ?? null;

    box.innerHTML = TEAM_KEY_LIST.filter(k => k !== key).map(opp => {
        const o = TEAMS[opp];
        const mine = sched.filter(x => x.opp === opp);
        const done = mine.filter(x => x.g).map(x => x.g);
        const w = done.filter(g => resultOf(g) === 'W').length;
        const l = done.filter(g => resultOf(g) === 'L').length;
        const t = done.length - w - l;
        const left = known ? mine.length - done.length : 1;
        let status;
        if (!done.length) status = 'Not played yet';
        else if (w > l) status = `${left ? 'Leads' : 'Won'} the series ${recordStr(w, l, t)}`;
        else if (l > w) status = `${left ? 'Trails' : 'Lost'} the series ${recordStr(w, l, t)}`;
        else status = `Series ${left ? 'tied' : 'split'} ${recordStr(w, l, t)}`;
        if (done.length && !left && (w === done.length)) status = `Swept them ${recordStr(w, l, t)}`;
        if (done.length && !left && (l === done.length)) status = `Swept by them ${recordStr(w, l, t)}`;
        const avgFor = done.length ? done.reduce((a, g) => a + g.pts, 0) / done.length : null;
        const avgAg = done.length ? done.reduce((a, g) => a + g.oppPts, 0) / done.length : null;
        const net = done.reduce((a, g) => a + g.margin, 0);
        const rec = s.perTeam[opp];
        const chips = mine.map(x => {
            if (x.g) {
                const r = resultOf(x.g);
                return `<span class="h2s-chip h2s-chip--${r}" data-tip="${esc(`<b>Week ${x.week}</b><br>${fmtScore(x.g.pts)} – ${fmtScore(x.g.oppPts)} <span class='tip-${r}'>${r}</span>`)}">
                    <b>${r}</b><small>W${x.week}</small></span>`;
            }
            const isNext = x.week === nextWeek;
            return `<span class="h2s-chip h2s-chip--todo${isNext ? ' is-next' : ''}" data-tip="${esc(`<b>Week ${x.week}</b><br>${isNext ? 'Next game' : 'Scheduled'}`)}">
                <b>${isNext ? 'Next' : '·'}</b><small>W${x.week}</small></span>`;
        }).join('');
        const lean = !done.length ? '' : w > l ? 'is-up' : l > w ? 'is-down' : '';
        return `
        <div class="h2s-card tp-pieno ${lean}" style="${teamPaletteVars(opp)}">${marchioHTML(opp)}
            <div class="h2s-head">
                <img src="${o.logo}" alt="" class="h2s-logo">
                <div class="h2s-who">
                    <a href="#team-${opp}" class="h2s-name">vs ${o.name}</a>
                    <span class="h2s-opp">${rec ? `${recordStr(rec.w, rec.l, rec.t)} · ${ordinal(rec.rank || 0)} in league` : ''}</span>
                </div>
                <b class="h2s-rec">${done.length ? recordStr(w, l, t) : '—'}</b>
            </div>
            <span class="h2s-status">${status}</span>
            <div class="h2s-chips">${chips || '<span class="h2s-none">No meetings scheduled</span>'}</div>
            <div class="h2s-stats">
                <div><b>${avgFor != null ? fmtScore(avgFor) : '—'}</b><span>Avg scored</span></div>
                <div><b>${avgAg != null ? fmtScore(avgAg) : '—'}</b><span>Avg allowed</span></div>
                <div><b class="${net > 0 ? 'is-pos' : net < 0 ? 'is-neg' : ''}">${done.length ? `${net > 0 ? '+' : ''}${fmtScore(net)}` : '—'}</b><span>Point diff.</span></div>
            </div>
        </div>`;
    }).join('');
}

function gameCard(kicker, g, cfg) {
    const opp = TEAMS[g.opp];
    if (!opp) return '';
    const r = resultOf(g);
    return `
    <div class="ts-game ts-game--${r}" style="${teamPaletteVars(opp.key)}">
        <span class="ts-game-k">${kicker} · ${weekLabel(g.week, cfg)}</span>
        <div class="ts-game-row">
            <img src="${opp.logo}" alt="" class="ts-game-logo">
            <div class="ts-game-who">
                <a href="#team-${g.opp}" class="ts-game-opp">vs ${opp.name}</a>
                <span class="ts-game-meta">${fmtScore(g.pts)} – ${fmtScore(g.oppPts)}</span>
            </div>
            <span class="ts-res ts-res--${r}">${r}</span>
        </div>
    </div>`;
}

/* Una colonna per giornata di regular season. Le giornate ancora da giocare
   restano come segnaposto tratteggiati: la colonna dice anche a che punto
   della stagione si è. La media di lega è un tratto neutro, non una seconda
   serie colorata: è il metro, non un avversario. */
function weeklyChart(games, leagueAvg, cfg, team) {
    const W = 640, H = 330, L = 36, R = 8, T = 14, B = 40;
    // tutta la stagione, playoff e Super Bowl compresi: le giornate non ancora
    // giocate restano al loro posto, vuote
    const n = cfg.superBowlWeek;
    const asse = (w) => (w > cfg.regularSeasonWeeks
        ? { cls: 'tc-axis tc-axis--po', lab: w === cfg.superBowlWeek ? 'SB' : 'PO' } : { cls: 'tc-axis', lab: w });
    const band = (W - L - R) / n;
    const bw = Math.min(30, band * 0.62);
    const maxV = Math.max(...games.map(g => g.pts), ...Object.values(leagueAvg), 1);
    const ticks = niceTicks(0, maxV, 4);
    const top = ticks[ticks.length - 1];
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const x = (w) => L + band * (w - 1) + band / 2;
    const byWeek = new Map(games.map(g => [g.week, g]));

    const grid = ticks.map(v => `
        <line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tc-grid"/>
        <text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tc-axis">${v}</text>`).join('');

    const bars = [];
    for (let w = 1; w <= n; w++) {
        const g = byWeek.get(w);
        const cx = x(w);
        if (!g) {
            bars.push(`<rect x="${cx - bw / 2}" y="${y(0) - 24}" width="${bw}" height="23" rx="4" class="tc-slot"/>
                <text x="${cx}" y="${H - B + 16}" text-anchor="middle" class="${asse(w).cls}">${asse(w).lab}</text>`);
            continue;
        }
        const r = resultOf(g);
        const opp = TEAMS[g.opp];
        const h = Math.max(2, y(0) - y(g.pts));
        // nella settimana del Super Bowl si gioca anche la finale per il 3° posto
        const terzo = w === cfg.superBowlWeek && !byWeek.get(cfg.playoffWeek)?.won;
        const tip = `<b>${terzo ? '3rd-place game' : weekLabel(w, cfg)}</b> · vs ${esc(opp?.name)}<br>${fmtScore(g.pts)} – ${fmtScore(g.oppPts)} <span class="tip-${r}">${r}</span>`
            + (leagueAvg[w] != null ? `<br><span class="tip-muted">League avg ${fmtScore(leagueAvg[w])}</span>` : '');
        bars.push(`
            <g class="tc-col" data-tip="${esc(tip)}">
                <rect x="${cx - band / 2}" y="${T}" width="${band}" height="${H - T - B + 30}" class="tc-hit"/>
                <path d="M${cx - bw / 2} ${y(0)} V${y(0) - h + 4} q0 -4 4 -4 h${bw - 8} q4 0 4 4 V${y(0)} Z" class="tc-bar tc-bar--${r}"/>
                <text x="${cx}" y="${H - B + 16}" text-anchor="middle" class="${asse(w).cls}">${asse(w).lab}</text>
                <text x="${cx}" y="${H - B + 31}" text-anchor="middle" class="tc-res tc-res--${r}">${r}</text>
            </g>`);
    }
    const avgPts = Object.entries(leagueAvg).map(([w, v]) => `${x(+w)},${y(v)}`).join(' ');
    const avgDots = Object.entries(leagueAvg).map(([w, v]) => `<circle cx="${x(+w)}" cy="${y(v)}" r="2.5" class="tc-avg-dot"/>`).join('');
    return `
    <svg class="ts-svg" viewBox="0 0 ${W} ${H}" role="img"
         aria-label="${esc(team.name)} points by week, with the league average">
        ${grid}
        <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="tc-base"/>
        ${bars.join('')}
        ${avgPts ? `<polyline points="${avgPts}" class="tc-avg"/>${avgDots}` : ''}
    </svg>`;
}

// ─── 02 · La bacheca ────────────────────────────────────────────

function renderShelf(at, key) {
    const box = document.getElementById('team-shelf');
    if (!box) return;
    const finalsLost = at.sbApps.filter(y => !at.sbWins.includes(y));
    const n = at.sbWins.length, f = at.sbApps.length;
    rispondi('trophies', !f ? 'Still waiting for a first final.'
        : !n ? `${aParole(f)} final${f > 1 ? 's' : ''}, still no title.`
            : `${aParole(n)} title${n > 1 ? 's' : ''} in ${aParole(f).toLowerCase()} final${f > 1 ? 's' : ''}.`);
    const chips = (list, cls) => list.length
        ? list.map(y => `<span class="tr-year ${cls}">${y}</span>`).join('')
        : '<span class="tr-year tr-year--none">None yet</span>';
    const anni = [...at.sbWins].sort((a, b) => a - b), nome = TEAMS[key]?.name;
    const fatti = anni.filter(y => y <= MODELLATI);          // l'anello si disegna dopo la finale
    const teca = (cosa, anni) => `<div class="tr-teca" style="--n:${anni.length || 1};--c:${TEAM_PALETTE[key]?.bright}"><div>
        ${tecaHTML({ chiave: key, nome, anni, cosa, tip: (y) => `<b>Topina Bowl ${_sbRoman(y)}</b><br>Champions ${y}` })}
    </div></div>`;
    box.innerHTML = `
    ${teca('trofei', anni)}
    ${fatti.length ? `${teca('anelli', fatti)}
    <div class="tr-vicino"><button type="button" class="btn btn-outline" id="tr-vicino">See them up close</button></div>` : ''}
    <div class="tr-counts">
        <div class="tr-count">
            <b>${at.sbWins.length}</b><span>Topina Bowls</span>
            <div class="tr-years">${chips(at.sbWins, 'tr-year--gold')}</div>
        </div>
        <div class="tr-count">
            <b>${at.sbApps.length}</b><span>Finals played</span>
            <div class="tr-years">${chips(finalsLost, '')}</div>
            <small>${at.sbApps.length ? `${at.sbWins.length}–${finalsLost.length} in finals` : ''}</small>
        </div>
        <div class="tr-count">
            <b>${at.rsTitles.length}</b><span>Regular-season titles</span>
            <div class="tr-years">${chips(at.rsTitles, '')}</div>
        </div>
    </div>`;
    box.querySelector('#tr-vicino')?.addEventListener('click', (ev) => daVicino(ev.currentTarget, key, nome, fatti));
}

/** Lo spazio nero dove girare anelli e trofei (js/ui/vetrina.js): si carica solo aprendolo. */
async function daVicino(b, key, nome, anni) {
    if (b.disabled) return;
    b.disabled = true;
    try {
        const [{ apriVetrina }, { stagioneChiusa }, ...dati] = await Promise.all([
            import('../ui/vetrina.js?v=9'), import('../data/storia-lega.js?v=5'),
            ...anni.map(y => fetchFantasyData(y).catch(() => null)),
        ]);
        if (!b.isConnected || !b.getClientRects().length) return;        // nel frattempo si e' andati altrove
        const titoli = anni.map((y, i) => {
            const f = stagioneChiusa(dati[i], y, null);
            return { year: String(y), nome, contro: f?.finalista.nome, punti: f?.punti, link: f?.link };
        });
        b.disabled = false;
        apriVetrina({ cosa: 'anelli', anno: anni[anni.length - 1], colore: TEAM_PALETTE[key].bright, titoli });
    } catch (e) { console.error('Vetrina:', e); } finally { b.disabled = false; }
}

/* I record di franchigia. Ognuno si calcola per TUTTE e quattro le squadre,
   così si può dire quando il record della squadra è anche quello della lega.
   I record di stagione guardano solo le stagioni chiuse: un 3-0 a settembre
   non è la miglior stagione di sempre. */
function franchiseRecords(league, key) {
    const allGames = [];
    const seasons = [];
    league.seasons.forEach(s => {
        const t = s.perTeam[key];
        if (!t?.games.length) return;
        t.games.forEach(g => allGames.push({ ...g, year: s.year }));
        if (s.complete) seasons.push({ year: s.year, t });
    });
    const best = (list, f) => list.reduce((a, b) => (a == null || f(b) > f(a) ? b : a), null);
    const hi = best(allGames, g => g.pts);
    const lo = best(allGames, g => -g.pts);
    const blow = best(allGames.filter(g => g.won), g => g.margin);
    const close = best(allGames.filter(g => g.won), g => -g.margin);
    const pct = (t) => (t.w + t.t / 2) / Math.max(1, t.games.length);
    const bs = best(seasons, x => pct(x.t));
    const bp = best(seasons, x => x.t.pf / x.t.games.length);
    let streak = { len: 0, year: null };
    seasons.concat(league.seasons.filter(s => !s.complete).map(s => ({ year: s.year, t: s.perTeam[key] })).filter(x => x.t))
        .forEach(x => { if (x.t.bestStreak.len > streak.len) streak = { len: x.t.bestStreak.len, year: x.year }; });
    const opp = (g) => TEAMS[g.opp]?.name || '—';
    return [
        { id: 'hi', label: 'Highest score', v: hi?.pts, show: hi && fmtScore(hi.pts), ctx: hi && `vs ${opp(hi)} · W${hi.week} ${hi.year}`, dir: 1 },
        { id: 'blow', label: 'Biggest win', v: blow?.margin, show: blow && `+${fmtScore(blow.margin)}`, ctx: blow && `${fmtScore(blow.pts)}–${fmtScore(blow.oppPts)} vs ${opp(blow)} · ${blow.year}`, dir: 1 },
        { id: 'bs', label: 'Best season', v: bs && pct(bs.t), show: bs && recordStr(bs.t.w, bs.t.l, bs.t.t), ctx: bs && `${bs.year} · ${(pct(bs.t) * 100).toFixed(0)}% wins`, dir: 1 },
        { id: 'bp', label: 'Most points per game', v: bp && bp.t.pf / bp.t.games.length, show: bp && fmtScore(bp.t.pf / bp.t.games.length), ctx: bp && `${bp.year} season`, dir: 1 },
        { id: 'streak', label: 'Longest win streak', v: streak.len, show: streak.len ? `${streak.len} W` : null, ctx: streak.year && `${streak.year}`, dir: 1 },
        { id: 'close', label: 'Narrowest win', v: close?.margin, show: close && `+${fmtScore(close.margin)}`, ctx: close && `vs ${opp(close)} · W${close.week} ${close.year}`, dir: -1 },
        { id: 'lo', label: 'Lowest score', v: lo?.pts, show: lo && fmtScore(lo.pts), ctx: lo && `vs ${opp(lo)} · W${lo.week} ${lo.year}`, dir: -1 },
    ];
}

function renderRecords(league, key) {
    const box = document.getElementById('team-records');
    if (!box) return;
    const all = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, franchiseRecords(league, k)]));
    const mine = all[key];
    box.innerHTML = `<div class="tr-records">${mine.map((r, i) => {
        if (!r.show) return '';
        // record di lega: nessun'altra squadra fa meglio (pari conta come record condiviso)
        const others = TEAM_KEY_LIST.filter(k => k !== key).map(k => all[k][i].v).filter(v => v != null);
        const isLeague = others.every(v => r.dir > 0 ? r.v >= v : r.v <= v);
        return `
        <div class="tr-rec${isLeague ? ' is-league' : ''}${r.dir < 0 ? ' tr-rec--low' : ''}">
            <span class="tr-rec-label">${r.label}</span>
            <span class="tr-rec-ctx">${r.ctx || ''}${isLeague ? ' <em>League record</em>' : ''}</span>
            <b class="tr-rec-v">${r.show}</b>
        </div>`;
    }).join('')}</div>`;
}

// ─── 03 · Anno per anno ─────────────────────────────────────────

const YEAR_METRICS = [
    ['pct', 'Win %'],
    ['ppg', 'Points / game'],
    ['finish', 'Finish'],
];
let _yearsState = null;

function seasonRows(league, key) {
    return league.seasons.map(s => {
        const t = s.perTeam[key];
        if (!t?.games.length) return null;
        const lgPpg = TEAM_KEY_LIST.reduce((a, k) => a + (s.perTeam[k]?.pf || 0), 0)
            / Math.max(1, TEAM_KEY_LIST.reduce((a, k) => a + (s.perTeam[k]?.games.length || 0), 0));
        const outcome = !s.complete ? 'live' : t.sbWin ? 'champ' : t.sbAppearance ? 'runnerup' : t.rsTitle ? 'rs' : 'rank';
        return {
            year: s.year, t, complete: s.complete, outcome, lgPpg,
            pct: (t.w + t.t / 2) / t.games.length * 100,
            ppg: t.pf / t.games.length,
            finish: t.rank,
        };
    }).filter(Boolean);
}

function outcomeChip(r) {
    switch (r.outcome) {
        case 'live': return '<span class="hist-chip hist-chip--live">In progress</span>';
        case 'champ': return '<span class="hist-chip hist-chip--champ">Champion</span>';
        case 'runnerup': return '<span class="hist-chip hist-chip--runnerup">Runner-up</span>';
        case 'rs': return '<span class="hist-chip hist-chip--rs">RS Champ</span>';
        default: return `<span class="hist-chip">#${r.t.rank || '—'}</span>`;
    }
}

function renderYears(league, team) {
    const list = document.getElementById('team-history');
    const box = document.getElementById('team-years');
    if (!list || !box) return;
    const rows = seasonRows(league, team.key);
    if (!rows.length) { list.innerHTML = '<p class="empty-state-text">No seasons played.</p>'; return; }
    _yearsState = { rows, team, metric: 'pct', year: rows[rows.length - 1].year, grades: {} };

    const chiuse = rows.filter(r => r.complete);
    const top = [...chiuse].sort((a, b) => b.pct - a.pct || b.ppg - a.ppg)[0];
    if (top) rispondi('years', `Best season: ${top.year}, ${recordStr(top.t.w, top.t.l, top.t.t)}${top.t.sbWin ? ' and champions' : ''}.`);

    /* La lista è anche la vista-tabella del grafico: gli stessi numeri, in
       righe, e cliccabili come le colonne. */
    list.innerHTML = [...rows].reverse().map(r => `
        <button type="button" class="hist-row hist-row--btn is-${r.outcome}" data-year="${r.year}">${r.outcome === 'champ' ? marchioHTML(team.key) : ''}
            <span class="hist-year">${r.year}</span>
            <span class="hist-record">${recordStr(r.t.w, r.t.l, r.t.t)}</span>
            <span class="hist-pf">${fmtPts(r.t.pf)} pts</span>
            ${outcomeChip(r)}
        </button>`).join('');
    list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-year]');
        if (b) { _yearsState.year = b.dataset.year; drawYears(); }
    });

    box.innerHTML = `
        <div class="ty-head">
            <div class="ty-seg" role="tablist" aria-label="Metric">${YEAR_METRICS.map(([id, label]) => `
                <button type="button" role="tab" class="ty-seg-btn" data-metric="${id}">${label}</button>`).join('')}
            </div>
            <span class="tl-legend" id="ty-legend"></span>
        </div>
        <div id="ty-chart"></div>
        <div class="ty-detail" id="ty-detail"></div>`;
    box.addEventListener('click', (e) => {
        const m = e.target.closest('[data-metric]');
        if (m) { _yearsState.metric = m.dataset.metric; drawYears(); return; }
        const c = e.target.closest('[data-year]');
        if (c) { _yearsState.year = c.dataset.year; drawYears(); }
    });
    drawYears();
}

function drawYears() {
    const st = _yearsState;
    if (!st) return;
    const { rows, metric, year } = st;
    document.querySelectorAll('#team-years .ty-seg-btn').forEach(b => {
        const on = b.dataset.metric === metric;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('#team-history .hist-row--btn').forEach(b =>
        b.classList.toggle('is-selected', b.dataset.year === year));

    const W = 640, H = 230, L = 40, R = 8, T = 22, B = 30;
    const band = (W - L - R) / rows.length;
    const bw = Math.min(46, band * 0.56);
    const x = (i) => L + band * i + band / 2;
    let top, y, ticks, fmt, ref = null;
    if (metric === 'finish') {
        // 1° = colonna piena. Quattro squadre: quattro gradini.
        ticks = [1, 2, 3, 4];
        y = (rank) => T + (H - T - B) * ((rank - 1) / 4);
        fmt = (v) => ordinal(v);
    } else {
        const vals = rows.map(r => r[metric]).concat(metric === 'ppg' ? rows.map(r => r.lgPpg) : [100]);
        ticks = metric === 'pct' ? [0, 25, 50, 75, 100] : niceTicks(0, Math.max(...vals), 4);
        top = ticks[ticks.length - 1];
        y = (v) => T + (H - T - B) * (1 - v / top);
        fmt = metric === 'pct' ? (v) => `${v.toFixed(0)}%` : (v) => fmtScore(v);
        if (metric === 'pct') ref = 50;
    }
    const base = metric === 'finish' ? H - B : y(0);
    const grid = metric === 'finish'
        ? ticks.map(v => `<text x="${L - 8}" y="${y(v) + 12}" text-anchor="end" class="tc-axis">${ordinal(v)}</text>
                          <line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tc-grid"/>`).join('')
        : ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tc-grid"/>
                          <text x="${L - 8}" y="${y(v) + 3.5}" text-anchor="end" class="tc-axis">${metric === 'pct' ? `${v}%` : v}</text>`).join('');

    const cols = rows.map((r, i) => {
        const cx = x(i);
        const v = r[metric];
        const yTop = metric === 'finish' ? y(v) : y(v);
        const h = Math.max(2, base - yTop);
        const sel = r.year === year;
        const tip = `<b>${r.year}</b> · ${recordStr(r.t.w, r.t.l, r.t.t)}<br>${fmtScore(r.ppg)} pts/game · ${ordinal(r.t.rank)}`
            + (metric === 'ppg' ? `<br><span class="tip-muted">League ${fmtScore(r.lgPpg)}</span>` : '');
        const crown = r.outcome === 'champ'
            ? `<polygon points="${cx - 7},${yTop - 6} ${cx - 7},${yTop - 15} ${cx - 3.5},${yTop - 10} ${cx},${yTop - 17} ${cx + 3.5},${yTop - 10} ${cx + 7},${yTop - 15} ${cx + 7},${yTop - 6}" class="ty-crown"/>`
            : '';
        const lg = metric === 'ppg'
            ? `<line x1="${cx - bw / 2 - 5}" x2="${cx + bw / 2 + 5}" y1="${y(r.lgPpg)}" y2="${y(r.lgPpg)}" class="ty-lg"/>` : '';
        return `
        <g class="tc-col ty-col${sel ? ' is-selected' : ''}${r.complete ? '' : ' is-live'}" data-year="${r.year}" data-tip="${esc(tip)}">
            <rect x="${cx - band / 2}" y="0" width="${band}" height="${H}" class="tc-hit"/>
            <path d="M${cx - bw / 2} ${base} V${base - h + 4} q0 -4 4 -4 h${bw - 8} q4 0 4 4 V${base} Z" class="ty-bar"/>
            ${lg}
            <text x="${cx}" y="${yTop - (crown ? 21 : 6)}" text-anchor="middle" class="ty-val">${fmt(v)}</text>
            ${crown}
            <text x="${cx}" y="${H - B + 18}" text-anchor="middle" class="tc-axis ty-year">${r.year}</text>
        </g>`;
    }).join('');

    const legend = document.getElementById('ty-legend');
    if (legend) {
        legend.innerHTML = metric === 'ppg'
            ? '<span class="tl-leg"><i class="tl-sw tl-sw--avg"></i>League average</span>'
            : metric === 'pct' ? '<span class="tl-leg"><i class="tl-sw tl-sw--avg"></i>.500</span>'
                : '<span class="tl-leg"><i class="ty-crown-sw"></i>Champion</span>';
    }
    document.getElementById('ty-chart').innerHTML = `
    <svg class="ts-svg ty-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(st.team.name)} ${YEAR_METRICS.find(m => m[0] === metric)[1]} by season">
        ${grid}
        ${ref != null ? `<line x1="${L}" x2="${W - R}" y1="${y(ref)}" y2="${y(ref)}" class="tc-avg"/>` : ''}
        ${cols}
    </svg>`;
    drawYearDetail();
}

function drawYearDetail() {
    const st = _yearsState;
    const box = document.getElementById('ty-detail');
    if (!st || !box) return;
    const r = st.rows.find(x => x.year === st.year);
    if (!r) return;
    const t = r.t;
    const g = st.grades[r.year];
    const grade = g === undefined
        ? '<span class="ty-d-muted">Loading…</span>'
        : g ? `<span class="dg-letter dg-letter--${g.letter[0]}">${g.letter}</span> <small>${g.grade}/100 · ${ordinal(g.rank)}</small>`
            : '<span class="ty-d-muted">n/a</span>';
    const item = (label, v) => `<div class="ty-d-item"><span>${label}</span><b>${v}</b></div>`;
    box.innerHTML = `
        <div class="ty-d-title"><b>${r.year}</b> ${outcomeChip(r)}</div>
        <div class="ty-d-grid">
            ${item('Record', recordStr(t.w, t.l, t.t))}
            ${item('Finish', t.rank ? ordinal(t.rank) : '—')}
            ${item('Points for', fmtPts(t.pf))}
            ${item('Points against', fmtPts(t.pa))}
            ${item('Pts / game', fmtScore(r.ppg))}
            ${item('Best game', t.highGame ? `${fmtScore(t.highGame.pts)} <small>W${t.highGame.week}</small>` : '—')}
            ${item('Win streak', t.bestStreak.len || '—')}
            ${item('Draft grade', `<a class="ty-d-link" href="#draftgrades/${r.year}/${st.team.key}">${grade}</a>`)}
        </div>`;
}

// ─── 05 · Draft e allenatore ────────────────────────────────────

async function renderDNA(team) {
    const box = document.getElementById('team-dna');
    if (!box) return;
    const dna = await getManagerDNA();
    const a = dna?.managers?.[team.key]?.archetype;
    if (!a) { box.innerHTML = '<p class="team-empty">Manager DNA isn\'t built yet.</p>'; return; }
    box.innerHTML = `
    <div class="td-dna">
        <span class="td-kicker">Manager DNA · ${dna.seasons?.length || ''} seasons</span>
        <h3 class="td-arch">${esc(a.label)}</h3>
        <span class="dna-conf dna-conf--${a.confidence}" title="${esc(CONFIDENCE_NOTE[a.confidence])}">${esc(CONFIDENCE_LABEL[a.confidence])}</span>
        <p class="td-blurb">${esc(a.blurb)}</p>
        <a class="tw-more" href="#managerdna/${team.key}">The full Manager DNA &rarr;</a>
    </div>`;
}

/* Una tessera per stagione. I voti si calcolano solo quando il capitolo entra
   a schermo, uno dopo l'altro dal più recente: ogni stagione sono le sue
   proiezioni, e farle partire tutte insieme all'apertura della pagina
   rallentava proprio la parte alta, che è quella che si guarda per prima. */
function renderDrafts(league, team) {
    const box = document.getElementById('team-drafts');
    if (!box) return;
    const years = [...SEASONS].reverse().filter(y => league.seasons.find(s => s.year === y)?.draftPicks?.[team.key]?.length);
    if (!years.length) { box.innerHTML = '<p class="team-empty">No drafts on record.</p>'; return; }
    box.innerHTML = `<div class="td-tiles">${years.map(y => {
        const picks = league.seasons.find(s => s.year === y).draftPicks[team.key];
        const first = [...picks].sort((a, b) => a.pick - b.pick)[0];
        return `
        <a class="td-tile" href="#draftgrades/${y}/${team.key}" data-dg-year="${y}">
            <span class="td-year">${y}</span>
            <span class="td-letter" data-dg-letter><span class="td-wait"></span></span>
            <span class="td-score" data-dg-score>&nbsp;</span>
            <span class="td-first">${first ? `1st pick · ${esc(first.player)}` : ''}</span>
        </a>`;
    }).join('')}</div>`;

    const fill = (y, dg) => {
        const tile = box.querySelector(`[data-dg-year="${y}"]`);
        const g = dg?.byKey?.[team.key] || null;
        if (_yearsState) { _yearsState.grades[y] = g; if (_yearsState.year === y) drawYearDetail(); }
        if (!tile) return;
        tile.querySelector('[data-dg-letter]').innerHTML = g
            ? `<span class="dg-letter dg-letter--${g.letter[0]}">${g.letter}</span>` : '<span class="td-na">—</span>';
        tile.querySelector('[data-dg-score]').textContent = g ? `${g.grade}/100 · ${ordinal(g.rank)} of 4` : 'Not graded';
    };
    const run = async () => {
        let mod, migliore = null;
        try { mod = await loadDraftGrades(); } catch (e) { years.forEach(y => fill(y, null)); return; }
        for (const y of years) {
            if (!location.hash.includes(team.key)) return;
            const dg = await mod.seasonDraftGrade(y);
            fill(y, dg);
            const g = dg?.byKey?.[team.key];
            if (g && (!migliore || g.grade > migliore.grade)) migliore = { ...g, y };
        }
        if (migliore && location.hash.includes(team.key)) rispondi('draft', `Best draft: ${migliore.y}, graded ${migliore.letter}.`);
    };
    const io = new IntersectionObserver((entries) => {
        if (entries.some(e => e.isIntersecting)) { io.disconnect(); run(); }
    }, { rootMargin: '200px 0px' });
    // anche il dettaglio di "Year by Year" mostra il voto: basta che uno dei due sia in vista
    io.observe(box);
    const yd = document.getElementById('team-years');
    if (yd) io.observe(yd);
}

// ─── 06 · Le rivalità ───────────────────────────────────────────

function renderRivals(league, key) {
    const box = document.getElementById('team-rivals');
    if (!box) return;
    const avanti = [], dietro = [], pari = [];
    box.innerHTML = TEAM_KEY_LIST.filter(k => k !== key).map((opp, i) => {
        const games = [];
        league.seasons.forEach(s => (s.perTeam[key]?.games || [])
            .filter(g => g.opp === opp).forEach(g => games.push({ ...g, year: s.year })));
        const o = TEAMS[opp];
        if (!games.length) return '';
        const w = games.filter(g => resultOf(g) === 'W').length;
        const l = games.filter(g => resultOf(g) === 'L').length;
        const t = games.length - w - l;
        const pct = (w + t / 2) / games.length * 100;
        const avgFor = games.reduce((a, g) => a + g.pts, 0) / games.length;
        const avgAg = games.reduce((a, g) => a + g.oppPts, 0) / games.length;
        const bigW = games.filter(g => g.won).sort((a, b) => b.margin - a.margin)[0];
        const bigL = games.filter(g => resultOf(g) === 'L').sort((a, b) => a.margin - b.margin)[0];
        const streak = currentStreak(games);
        const recent = games.slice(-10);
        (w > l ? avanti : l > w ? dietro : pari).push(o.name);
        const verdict = w === l ? 'All square' : `${w > l ? 'Ahead' : 'Behind'} by ${Math.abs(w - l)}`;
        return `
        <div class="bento-cell cell-rival" style="--cell-i:${14 + i};--opp:${o.color}">
            <div class="rv-head">
                <img src="${o.logo}" alt="" class="rv-logo">
                <div class="rv-who">
                    <a href="#team-${opp}" class="rv-name">vs ${o.name}</a>
                    <span class="rv-verdict">${verdict}</span>
                </div>
                <b class="rv-rec">${recordStr(w, l, t)}</b>
            </div>
            <div class="rv-bar" data-tip="${esc(`${w} wins · ${l} losses${t ? ` · ${t} ties` : ''}<br>${pct.toFixed(0)}% of ${games.length} games`)}">
                <span class="rv-bar-me" style="width:${pct.toFixed(1)}%"></span>
                <span class="rv-bar-opp"></span>
            </div>
            <div class="rv-stats">
                <div><b>${fmtScore(avgFor)}</b><span>Avg scored</span></div>
                <div><b>${fmtScore(avgAg)}</b><span>Avg allowed</span></div>
                <div><b>${streak}</b><span>Streak</span></div>
            </div>
            <div class="rv-last">
                <span class="rv-last-k">Last ${recent.length}</span>
                <span class="rv-dots">${recent.map(g => {
                    const r = resultOf(g);
                    return `<i class="rv-dot rv-dot--${r}" data-tip="${esc(`<b>${g.year} · W${g.week}</b><br>${fmtScore(g.pts)} – ${fmtScore(g.oppPts)} <span class='tip-${r}'>${r}</span>`)}"></i>`;
                }).join('')}</span>
            </div>
            <div class="rv-ext">
                ${bigW ? `<span>Biggest win <b>+${fmtScore(bigW.margin)}</b> <small>${bigW.year}</small></span>` : ''}
                ${bigL ? `<span>Worst loss <b>${fmtScore(bigL.margin)}</b> <small>${bigL.year}</small></span>` : ''}
            </div>
        </div>`;
    }).join('');
    const pezzi = [avanti.length && `ahead of ${elenco(avanti)}`, pari.length && `level with ${elenco(pari)}`, dietro.length && `behind ${elenco(dietro)}`].filter(Boolean).join(', ');
    if (pezzi) rispondi('rivals', `${pezzi[0].toUpperCase()}${pezzi.slice(1)}.`);
}

// ─── 07 · La franchigia: casco, colori e divise ─────────────────

/* Una card sola, da capire a colpo d'occhio. Per mescolare i pezzi delle divise
   e vedere tutte le tinte della palette c'è il banco: preview.html#uniforms.
   I codici arrivano da TEAM_PALETTE e si copiano con un clic. */
const COLOR_ROLES = [['identity', 'Primary'], ['secondary', 'Secondary'], ['tertiary', 'Tertiary']];

function renderFranchise(team) {
    const box = document.getElementById('team-franchise');
    const pal = TEAM_PALETTE[team.key];
    if (!box || !pal) return;
    box.innerHTML = `
    <div class="fr-casco">${cascoSVG(team.key, 'fr', 'destra')}</div>
    <div class="fr-testo">
        <p class="team-bio">${team.bio}</p>
        <div class="fr-colori">${COLOR_ROLES.map(([role, label]) => `
            <button type="button" data-hex="${pal[role].toUpperCase()}" title="Copy ${pal[role].toUpperCase()}">
                <i style="background:${pal[role]}"></i><span>${label}<code>${pal[role].toUpperCase()}</code></span>
            </button>`).join('')}
        </div>
    </div>
    <div class="fr-divise">${uniformsFor(team.key).map((u, i) => `
        <figure>${uniformSVG({ team: team.key, ...u, idPrefix: `fr-${team.key}-${i}`, label: `${u.label}: ${u.note}` })}<figcaption>${u.label}</figcaption></figure>`).join('')}
    </div>`;
    box.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-hex]');
        if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.hex); } catch { return; }
        const hex = b.querySelector('code');
        hex.textContent = 'Copied';
        setTimeout(() => { hex.textContent = b.dataset.hex; }, 1100);
    });
}

function fmtScore(n) {
    return (+n).toFixed(1);
}

/* ─── La rosa ─────────────────────────────────────────────────────
   I nove titolari in figurine e, accanto, la panchina.

   La giornata è l’ULTIMA CHIUSA: la settimana in corso ha punteggi a zero fino
   alla domenica, e una rosa con nove zeri non dice niente. */
function lastClosedWeek(data) {
    if (!data?.weeks) return null;
    const weeks = Object.keys(data.weeks).map(Number).filter(Number.isFinite).sort((a, b) => b - a);
    for (const w of weeks) {
        const ms = data.weeks[String(w)]?.matchups || [];
        // "chiusa" = qualcuno ha segnato: prima del kickoff sono tutti a 0.00
        if (ms.some(m => parseFloat(m.team1?.score) > 0 || parseFloat(m.team2?.score) > 0)) return w;
    }
    return null;
}

/** La squadra dentro una giornata, qualunque lato del matchup occupi. */
function sideInWeek(week, teamKey) {
    for (const m of (week?.matchups || [])) {
        for (const side of [m.team1, m.team2]) {
            if (TEAM_KEYS[displayName(side?.name)] === teamKey) return side;
        }
    }
    return null;
}

/* ─── Le notizie della rosa ───────────────────────────────────────
   L'ultima di ognuno: prima chi non gioca, poi chi e' in dubbio. La rosa e' quella
   della giornata in corso, non dell'ultima chiusa: un acquisto di oggi c'e'
   gia'. Senza notizie fresche (d'estate) il capitolo sparisce. */
const NEWS_GIORNI = 8, NEWS_MAX = 7;

async function renderNews(team) {
    const box = document.getElementById('team-news');
    if (!box) return;
    let voci = [];
    try {
        const settimane = weeksWithPending(await fetchFantasyData(CURRENT_SEASON));
        const w = Object.keys(settimane).map(Number).sort((a, b) => b - a).find(x => sideInWeek(settimane[x], team.key));
        const side = w != null ? sideInWeek(settimane[w], team.key) : null;
        // `position` e' lo slot, `position_in_team` il ruolo: vedi renderRoster
        const rosa = [...(side?.starters || []), ...(side?.bench || [])].filter(p => p?.name)
            .map(p => ({ name: p.name, nfl: p.nfl_team || '', pos: ruoloVero(p.position_in_team) || ruoloVero(p.position) }));
        const m = await notizieDi(rosa);
        voci = rosa.map(g => ({ g, n: m.get(g.name)?.[0] })).filter(({ n }) => n && Date.now() - n.t < NEWS_GIORNI * 864e5)
            .map(v => ({ ...v, male: infortunio(v.n) }))
            .sort((a, b) => b.male - a.male || b.n.t - a.n.t);
    } catch (e) { console.error('Team news error:', e); }
    if (!box.isConnected) return;
    if (!voci.length) {
        box.closest('.tp-chapter').hidden = true;
        const b = document.querySelector('#tp-nav [data-ch="news"]');
        if (b) b.hidden = true;
        return;
    }
    const fermi = voci.filter(v => v.male).map(v => lastName(v.g.name));
    rispondi('news', !fermi.length ? 'No fresh injuries on the roster.'
        : fermi.length <= 3 ? `Injury watch: ${elenco(fermi)}.` : `${aParole(fermi.length)} players on injury watch.`);
    box.innerHTML = notizieRosa(voci.slice(0, NEWS_MAX), marchioHTML(team.key));
    hydrateFlagImages(box);
    initPlayerModal();
}

async function renderRoster(team, league) {
    const box = document.getElementById('team-roster');
    const sub = document.getElementById('team-roster-sub');
    if (!box) return;
    try {
        // Si parte dalla stagione in corso e si scende: a inizio anno, prima
        // del primo kickoff, la rosa più recente è quella dell’anno prima.
        let data = null, week = null, year = null;
        for (const y of SEASONS_DESC) {
            data = await fetchFantasyData(y).catch(() => null);
            week = lastClosedWeek(data);
            if (week != null) { year = y; break; }
        }
        const side = week != null ? sideInWeek(data.weeks[String(week)], team.key) : null;
        if (!side) { box.innerHTML = '<p class="team-empty">No roster on record yet.</p>'; return; }

        const pts = (p) => { const v = parseFloat(p.fantasy_points); return Number.isFinite(v) ? v : null; };
        /* Nella panchina di Firebase i due campi sono "al contrario": `position`
           è lo SLOT (BN, o RES per la riserva infortunati) e `position_in_team`
           il ruolo del giocatore. Il ruolo era letto da `position`, e alla
           ricerca della foto arrivava "BN". */
        const reserve = (side.bench || []).map(p => ({
            slot: (p.position || 'BN').toUpperCase(),
            player: {
                name: p.name, nfl: p.nfl_team, pts: pts(p),
                pos: (p.position_in_team || '').toUpperCase(),
            },
        }));
        const bench = reserve.filter(b => b.slot !== 'RES');
        const ir = reserve.find(b => b.slot === 'RES') || null;
        const total = parseFloat(side.score);
        if (sub) sub.textContent = `Season ${year} · Week ${week}${Number.isFinite(total) ? ` · ${fmtScore(total)} pts` : ''}`;
        const primo = (side.starters || []).filter(p => pts(p) != null).sort((a, b) => pts(b) - pts(a))[0];
        if (primo) rispondi('roster', `${Number.isFinite(total) ? `${fmtScore(total)} points` : 'Last lineup'} in week ${week}, led by ${primo.name}.`);
        renderLineup(box, side, team, year);
        renderBench(bench, ir, year);
    } catch (e) {
        console.error('Team roster error:', e);
        box.innerHTML = '<p class="team-empty">Roster unavailable.</p>';
    }
}

/* I nove titolari su mezzo campo visto dall'alto, in formazione vera: ricevitori
   larghi, FLEX e TE ai capi della linea, quarterback sotto centro, due running back
   dietro, kicker e difesa in fondo. I quattro cerchi vuoti sono la linea offensiva,
   che nel fantasy non c'e'. Ognuno apre la scheda. */
const POSTI_CAMPO = [ // x%, y del centro in cqi, y sul telefono — nell'ordine di sbLineup
    [50, 47, 70], [32.5, 63.5, 92], [67.5, 63.5, 92], [10.5, 28.5, 32], [89.5, 28.5, 32],
    [74, 33.5, 51], [26, 33.5, 51], [89.5, 77, 113], [10.5, 77, 113],
];
const LINEA = [36, 45.3, 54.7, 64];
function renderLineup(box, side, team, year) {
    const punti = new Map((side.starters || []).map(p => [p.name, parseFloat(p.fantasy_points)]));
    const nove = sbLineup(side).map((x, i) => ({ ...x, posto: POSTI_CAMPO[i], v: x.player ? punti.get(x.player.name) : NaN }));
    const top = nove.reduce((a, b) => (b.v > (a?.v ?? 0) ? b : a), null);
    // una riga ogni 5 yard; fra una e l'altra le tacche delle singole yard
    const yd = Array.from({ length: 17 }, (_, i) => 170 + i * 72);
    const tacche = yd.flatMap(y => [1, 2, 3, 4].map(n => y + n * 14.4)).map(y => `M34 ${y}h16M950 ${y}h16M402 ${y}h14M584 ${y}h14`).join('');
    box.innerHTML = `
    <div class="tl-campo">
        <div class="tl-erba" aria-hidden="true">
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
                ${yd.filter((_, i) => i % 2).map(y => `<rect class="tl-banda" x="0" y="${y}" width="1000" height="72"/>`).join('')}
                <rect class="tl-meta" x="0" y="0" width="1000" height="170"/>
                <g class="tl-linee"><path d="${yd.slice(1).map(y => `M28 ${y}H972`).join('')}" stroke-width="3"/><path d="${tacche}" stroke-width="2.4"/><path d="M28 170H972" stroke-width="8"/><path d="M22 0V1400M978 0V1400" stroke-width="12"/></g>
                <g class="tl-pali"><path d="M22 163h12v14h-12zM966 163h12v14h-12z"/></g>
                <g class="tl-numeri">${[20, 30, 40].map((n, i) => { const y = 458 + i * 144; return `<text transform="translate(162 ${y}) rotate(90)">${n}</text><text transform="translate(838 ${y}) rotate(-90)">${n}</text>`; }).join('')}</g>
            </svg>
        </div>
        <img class="tl-stemma" src="${team.logo}" alt="">
        <div class="tl-scritta${team.name.length > 9 ? ' is-lunga' : ''}" aria-hidden="true">${esc(team.name)}</div>
        <div class="tl-luci" aria-hidden="true"></div>
        ${LINEA.map(x => `<i class="tl-ol" style="--x:${x}%" aria-hidden="true"></i>`).join('')}
        ${nove.map((x, i) => {
            const [px, py, my] = x.posto, stile = `--x:${px}%;--y:${py}cqi;--my:${my}cqi;--d:${i * 50}ms`;
            if (!x.player) return `<div class="tl-uomo is-vuoto" style="${stile}"><span class="tl-disco"></span><span class="tl-targa"><strong>Empty</strong><small>${x.slot}</small></span></div>`;
            const pos = x.slot === 'FLEX' ? x.player.pos : x.slot, v = Number.isFinite(x.v) ? fmtScore(x.v) : '—';
            return `
        <button type="button" class="tl-uomo${x === top ? ' is-top' : ''}" style="${stile}" data-player-modal data-player-name="${esc(x.player.name)}"
                data-pos="${esc(pos)}" data-nfl="${esc(x.player.nfl || '')}" data-year="${year}" aria-label="${esc(x.player.name)}, ${x.slot}, ${v} points">
            <span class="tl-disco"><span><img class="pm-headshot tl-foto" src="images/fallback-player.svg" alt=""
                 data-player-name="${esc(x.player.name)}" data-team="${esc(x.player.nfl || '')}" data-pos="${esc(pos)}"></span></span>
            <span class="tl-targa"><b>${v}</b><strong>${esc(lastName(x.player.name))}</strong><small>${x.slot}${x.player.nfl ? ` · ${esc(x.player.nfl)}` : ''}</small></span>
        </button>`;
        }).join('')}
    </div>`;
    hydrateFlagImages(box);
    initPlayerModal();
}

/* ─── La panchina ────────────────────────────────────────────────
   La colonna accanto al campo: righe con nome, ruolo e punti della giornata. */
function renderBench(list, ir, year) {
    const box = document.getElementById('team-bench');
    const sub = document.getElementById('team-bench-sub');
    if (!box) return;
    if (sub) sub.textContent = `${list.length} reserve${list.length === 1 ? '' : 's'}${ir ? ' · 1 on IR' : ''}`;
    const row = ({ slot, player }, cls = '') => `
        <button type="button" class="tb-row ${cls}" data-player-modal data-player-name="${esc(player.name)}"
                data-pos="${esc(player.pos || '')}" data-nfl="${esc(player.nfl || '')}" data-year="${year}">
            <img class="pm-headshot tb-photo" src="images/fallback-player.svg" alt=""
                 data-player-name="${esc(player.name)}" data-team="${esc(player.nfl || '')}" data-pos="${esc(player.pos || '')}">
            <span class="tb-name">${esc(player.name)}</span>
            <span class="tb-pos">${player.pos || slot}${player.nfl ? ` · ${player.nfl}` : ''}</span>
            <span class="tb-pts">${player.pts != null ? fmtScore(player.pts) : '—'}</span>
        </button>`;
    /* Lo slot IR c'è sempre, anche vuoto: è un posto della rosa, e la sua
       assenza non si noterebbe. Pieno solo se qualcuno ci è stato messo. */
    const irBox = ir
        ? `<div class="tb-ir is-full"><span class="tb-ir-tag">IR</span>${row(ir, 'tb-row--ir')}</div>`
        : `<div class="tb-ir"><span class="tb-ir-tag">IR</span><span class="tb-ir-empty">Injured reserve slot open</span></div>`;
    box.innerHTML = `<div class="tb-list">${list.map(b => row(b)).join('')}${irBox}</div>`;
    hydrateFlagImages(box);
    initPlayerModal();
}

/* ─── Il mercato della squadra ────────────────────────────────────
   Le stesse mosse della sezione Waivers (`data/waiver-moves.js`), filtrate su
   questa squadra e ridotte alle più recenti: qui è un assaggio, la lista
   intera sta là. */
const WV_PREVIEW = 18;   // a tutta larghezza stanno su tre colonne

async function renderWaivers(team) {
    const box = document.getElementById('team-waivers');
    const sub = document.getElementById('team-waivers-sub');
    if (!box) return;
    try {
        /* Solo la stagione in corso: il mercato è una cosa di ADESSO, e
           ripescare l'ultimo anno con delle mosse faceva comparire il 2025
           sotto il titolo di una pagina che parla del 2026. A inizio stagione
           il blocco è vuoto, ed è giusto così. */
        const year = CURRENT_SEASON;
        const { mosse: tutte, fonte } = await getWaiverMoves(year)
            .catch(() => ({ mosse: [], fonte: 'rose' }));
        const mosse = tutte.filter(m => m.squadra === team.key);
        if (!mosse.length) {
            if (sub) sub.textContent = `Season ${year}`;
            box.innerHTML = '<p class="team-empty">No moves yet this season.</p>';
            return;
        }
        const dentro = mosse.filter(m => m.verso === 'in').length;
        if (sub) {
            sub.textContent = `Season ${year} · ${dentro} in, ${mosse.length - dentro} out`
                + (fonte === 'rose' ? ' · reconstructed' : '');
        }
        box.innerHTML = `<div class="tw-list">${mosse.slice(0, WV_PREVIEW).map(m => `
            <div class="tw-row">
                <span class="tw-week">${m.settimana != null ? `W${m.settimana}` : '—'}</span>
                <span class="tw-dir ${m.verso === 'in' ? 'tw-in' : 'tw-out'}">${m.verso === 'in' ? 'IN' : 'OUT'}</span>
                <span class="tw-name">${m.nome}</span>
                <span class="tw-pos">${m.pos || ''}${m.nfl ? ` · ${m.nfl}` : ''}</span>
            </div>`).join('')}</div>
        <a class="tw-more" href="#waivers">All moves in the Waiver Wire &rarr;</a>`;
    } catch (e) {
        console.error('Team waivers error:', e);
        box.innerHTML = '<p class="team-empty">Moves unavailable.</p>';
    }
}

function renderFlags(players, team) {
    const container = document.getElementById('team-flags');
    if (!container) return;
    if (!players.length) {
        container.innerHTML = `<p class="empty-state-text">No player drafted in multiple seasons.</p>`;
        return;
    }

    const figs = players.map(p => franchiseFig(p, team)).join('');
    container.innerHTML = `
        <div class="allpro-car-nav tf-nav">
            <button class="allpro-car-btn" data-dir="-1" aria-label="Previous">‹</button>
            <button class="allpro-car-btn" data-dir="1" aria-label="Next">›</button>
        </div>
        <div class="allpro-track tf-track">${figs}</div>`;

    hydrateFlagImages(container);
    hydratePaniniBadges(container);
    initPlayerModal(); // click su figurina → scheda completa
    const track = container.querySelector('.tf-track');
    container.querySelectorAll('.allpro-car-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const step = Math.round(track.clientWidth * 0.7);
            track.scrollBy({ left: step * Number(btn.dataset.dir), behavior: 'smooth' });
        });
    });
}

/* 1.5: i nostri loghi hanno margine attorno al disegno, quelli NFL no. Così in
   filigrana sono grandi uguale. */
function franchiseFig(p, team) {
    return `
    <div class="allpro-fig" data-player-modal data-player-name="${p.name}" data-pos="${p.pos || ''}" data-nfl="">
        ${paniniCard({ name: p.name, pos: p.pos, nfl: '', stemma: team.logo, scalaStemma: TEAM_LOGO_SCALE[team.key] * 1.5, compact: true })}
        <div class="allpro-fig-cap tf-cap">
            <span class="allpro-fig-pts">${p.seasons.length}<small>× draft</small></span>
            <span class="tf-seasons">${p.seasons.join(' · ')}</span>
        </div>
    </div>`;
}

function hydrateFlagImages(container) {
    container.querySelectorAll('.pm-headshot').forEach(async (img) => {
        const name = img.dataset.playerName;
        if (!name) return;
        img.onerror = () => {
            if (!img.src.endsWith('images/fallback-player.svg')) img.src = 'images/fallback-player.svg';
        };
        try {
            const url = await playerImageService.getPlayerImageUrl(name, img.dataset.team, img.dataset.pos, CURRENT_SEASON);
            if (url) img.src = url;
        } catch (e) { /* fallback già impostato */ }
    });
}
