/**
 * Pagina squadra NFL standalone — route #nfl-team/{abbr}/{year?}.
 *
 * Stessa identità concettuale della pagina DEF in player-page.js (una pick
 * DEF *è* la difesa di una squadra NFL) ma qui senza l'ancoraggio a una pick
 * di draft Topina: si arriva dalla ricerca in "NFL Hub" o direttamente via
 * URL. Riusa i blocchi/helper già costruiti in player-page.js (esportati
 * apposta) invece di duplicarli — stesso pattern dati, stesso selettore
 * stagione, stessi grafici — e in più monta i blocchi ESPN live esclusivi
 * della squadra (profilo/stadio/coach, Football Power Index, statistiche
 * ufficiali, calendario live, depth chart completo, transactions, odds SB).
 */

import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { getTeamTrades, getTeamATS, getFranchiseHistory } from '../data/nfl-team-profile-extra.js?v=538';
import { getTeamDraftHistory, getTeamUsage, getLeagueReceivers, getLeagueTeamsAdvanced } from '../data/context-score.js?v=689';
import { getTeamDepthChart, currentNflSeason } from '../data/nfl-team-extras.js?v=1009';
import { getTeamStats } from '../data/nfl-team-stats.js?v=860';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { bindTabSwipe, centerActiveTab, nextTab } from '../ui/tab-swipe.js?v=1';
import { donutPoint, donutSeg, donutLabel } from '../ui/charts.js?v=15';
import { getSeasonStats, normName } from '../data/projections.js?v=730';
import {
    getTeamProfile, getTeamPowerIndex, getLeaguePowerIndex, getTeamScheduleLive, getTeamScheduleFull,
    getTeamTransactions, getTeamSeasonStats, getTeamFutures, getLeagueStandings,
    getGameSummary, getTeamGameBoxscore, getTeamLeaders, getNews,
} from '../data/nfl-team-live.js?v=652';
import {
    esc, teamLogo, factChip, fmt0, fmt1, fmt2, ord, TEAM_HISTORY_YEARS,
    sistemaListe,
    rosterTableDetails, groupInjuryWeeks, rankBadge,
    teamYearPicker, fetchTeamSeasonData, fetchTeamHistory, hydrateCharts,
    } from './player-page.js?v=1195';
import { preseasonWeek, formationFieldBlock, titolariFermi, hydrateFormationPhotos } from './nfl-team-home.js?v=1216';
import { avviaHero } from '../ui/gameday-scena.js?v=43';
import { testa } from '../ui/hub-nfl.js?v=5';
import {
    testataHTML, numeriHTML, fraseStagione, prossimaHTML, divisionHTML,
    leaderSquadraHTML, frasePallone, fraseNumeri, postiLegaHTML, clubHTML,
    vivo,
} from '../ui/squadra-nfl.js?v=5';
import { disegnaRosa } from '../ui/rosa-nfl.js?v=5';
import { partitaHTML, legaPartita } from '../ui/partita-nfl.js?v=5';
import { disegnaCalendario, disegnaCalendarioHome } from '../ui/calendario-squadra.js?v=5';
import { disegnaMosse } from '../ui/mosse-squadra.js?v=5';
import { notizieSquadra, ultimeNotizie } from '../ui/notizie-squadra.js?v=5';
import { disegnaLinea } from '../ui/linea-infortuni.js?v=5';
import { disegnaListe } from '../ui/liste-infortuni.js?v=5';
import { disegnaDepth } from '../ui/depth-nfl.js?v=5';
import { stradaHTML, legaStrada } from '../ui/strada-nfl.js?v=6';
import { bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { disegnaStatistiche } from '../ui/statistiche-squadra.js?v=5';
import { teamLoader } from '../ui/loading-page.js?v=6';

export async function initNflTeamPage() {
    const section = document.getElementById('nfl-team-page');
    if (!section) return;

    const myHash = location.hash;
    const parts = myHash.slice(1).split('/'); // nfl-team/{abbr}/{year?}/game/{eventId?}
    const abbr = canonAbbr(parts[1] || '');
    const requestedYear = /^\d{4}$/.test(parts[2] || '') ? +parts[2] : null;
    // Deep link da una partita (tabellone della pagina NFL Hub): apre la tab
    // Schedule con quella gara già espansa su box score e play-by-play.
    const openEventId = parts[3] === 'game' && /^\d+$/.test(parts[4] || '') ? parts[4] : null;
    const identity = abbr ? getTeamIdentity(abbr) : null;

    if (!abbr || !identity) {
        section.innerHTML = `<div class="section-inner"><div class="empty-state"><div class="empty-state-icon">🏈</div><p class="empty-state-text">Team not found</p></div></div>`;
        return;
    }

    // Il logo della squadra che si riempie, come nelle pagine squadra della
    // lega: qui un'identita' precisa c'e' gia' (marchio e colore), e una
    // lavagna generica sprecherebbe l'unica cosa che questa pagina sa.
    section.innerHTML = `<div class="section-inner">${teamLoader(teamLogo(abbr), identity.color || 'var(--accent-red)', `Loading ${identity.name}`)}</div>`;

    try {
        const year = requestedYear || TEAM_HISTORY_YEARS[TEAM_HISTORY_YEARS.length - 1];
        const [seasonData, teamHistory] = await Promise.all([
            fetchTeamSeasonData(abbr, year),
            fetchTeamHistory(abbr),
        ]);
        if (location.hash !== myHash) return;
        const season = seasonData.ctx?.season || year;

        const [trades, ats, history, draftHistory, live, usage, seasonStats] = await Promise.all([
            getTeamTrades(abbr).catch(() => []),
            getTeamATS(abbr, season).catch(() => null),
            getFranchiseHistory(abbr).catch(() => null),
            getTeamDraftHistory(abbr).catch(() => []),
            fetchTeamLive(abbr, season),
            getTeamUsage(abbr, season).catch(() => []), // uso avanzato per l'analisi target share (cache condivisa con la rosa)
            // TD, red zone e primi down per i tooltip dell'anello: nflverse non
            // li ha. Cache condivisa con Projections/Draft Grades, e se la
            // richiesta cade l'anello resta (solo con meno dettaglio).
            getSeasonStats(season).catch(() => null),
        ]);
        // Dati di lega per i confronti (cache adv/team_stats già calde): percentili
        // ricevitori, advanced offensivo 32 squadre, stat reali 32 squadre, fantasy per squadra/ruolo.
        const [leaguePool, leagueAdv, leagueStats] = await Promise.all([
            getLeagueReceivers(season).catch(() => []),
            getLeagueTeamsAdvanced(season).catch(() => ({})),
            getTeamStats(season).catch(() => null),
        ]);
        seasonData.teamRoster = sistemaListe(seasonData.teamRoster, live.transactions);
        fillResultsFromLive(seasonData.ctx, live);   // risultati veri sul calendario statico
        const statTrend = await fetchStatTrend(abbr, teamHistory).catch(() => []); // stat per stagione (dati storici, cache)
        if (location.hash !== myHash) return;

        render(section, {
            abbr, identity, year: season, openEventId,
            ...seasonData, teamHistory, statTrend, live, usage, seasonStats,
            leaguePool, leagueAdv, leagueStats,
            teamExtras: { trades, ats, history, draftHistory },
        });
    } catch (e) {
        console.error('[nfl-team-page]', e);
        if (location.hash !== myHash) return;
        section.innerHTML = `<div class="section-inner"><div class="empty-state"><div class="empty-state-icon">📡</div><p class="empty-state-text">Error loading team</p></div></div>`;
    }
}

/** Bundle ESPN live (dipende dalla stagione): profilo, FPI, calendario, txn, stat, odds, depth chart, classifica lega. */
async function fetchTeamLive(abbr, season) {
    const [profile, fpi, fpiLega, schedule, fullSchedule, transactions, seasonStats, futures, depthChart, leaders, news, standings] = await Promise.all([
        getTeamProfile(abbr, season).catch(() => null),
        getTeamPowerIndex(abbr, season).catch(() => null),
        getLeaguePowerIndex(season).catch(() => null),
        getTeamScheduleLive(abbr, season).catch(() => []),
        getTeamScheduleFull(abbr, season).catch(() => []),
        getTeamTransactions(abbr, season).catch(() => []),
        getTeamSeasonStats(abbr, season).catch(() => []),
        getTeamFutures(abbr, season).catch(() => null),
        getTeamDepthChart(abbr, season).catch(() => null),
        getTeamLeaders(abbr, season).catch(() => []),
        getNews(abbr, 50).catch(() => []),
        getLeagueStandings(season).catch(() => []),
    ]);
    // Il dettaglio di ogni partita si carica a richiesta cliccando la riga nel calendario.
    return { profile, fpi, fpiLega, schedule, fullSchedule, transactions, seasonStats, futures, depthChart, leaders, news, standings };
}

// Percentile 0-1 di v nell'array (frazione di valori <= v).
function _pct01(v, arr) {
    if (v == null || !arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] <= v) lo = m + 1; else hi = m; }
    return lo / s.length;
}

/**
 * Andamento statistico per stagione: per ogni anno le stat reali di attacco e
 * difesa (team_stats) con i loro rank NFL, l'advanced offensivo (EPA/success/
 * PROE, con rank calcolato tra le 32 squadre) e due indici 0-100 (forza attacco
 * = percentile EPA, forza difesa = percentile inverso punti subiti) per lo
 * scatter del "viaggio" O×D. Tutto per heatmap, sparkline e scatter storici.
 */
/** Partite minime perché una stagione valga un punto nei grafici storici. */
const MIN_TREND_GAMES = 4;

async function fetchStatTrend(abbr, teamHistory) {
    const A = canonAbbr(abbr);
    const rankOf = (val, arr, hi = true) => {
        if (val == null) return null;
        return arr.filter(v => v != null && (hi ? v > val : v < val)).length + 1; // 1 = migliore
    };
    const out = await Promise.all((teamHistory || []).map(async (h) => {
        const y = h.year;
        const [stats, adv, usage] = await Promise.all([
            getTeamStats(y).catch(() => null),
            getLeagueTeamsAdvanced(y).catch(() => ({})),
            getTeamUsage(abbr, y).catch(() => []),
        ]);
        const teams = stats?.teams || {};
        const me = teams[A];
        if (!me?.offense || !me?.defense) return null;
        const advByAbbr = {};
        for (const [k, v] of Object.entries(adv)) advByAbbr[canonAbbr(k)] = v;
        const mine = advByAbbr[A] || {};
        const epaArr = Object.values(advByAbbr).map(t => t.offEpaPerPlay);
        const succArr = Object.values(advByAbbr).map(t => t.successRate);
        const ppgArr = Object.values(teams).map(t => t.offense?.ppg).filter(v => v != null);
        const papgArr = Object.values(teams).map(t => t.defense?.papg).filter(v => v != null);
        const defEpaArr = Object.values(advByAbbr).map(t => t.defEpaPerPlay).filter(v => v != null);
        const offR = Math.round(100 * (mine.offEpaPerPlay != null ? _pct01(mine.offEpaPerPlay, epaArr.filter(v => v != null)) : _pct01(me.offense.ppg, ppgArr)));
        const defR = (mine.defEpaPerPlay != null && defEpaArr.length >= 24)
            ? Math.round(100 * (1 - _pct01(mine.defEpaPerPlay, defEpaArr)))
            : Math.round(100 * (1 - _pct01(me.defense.papg, papgArr)));
        const qb = (usage || []).filter(p => p.pos === 'QB')
            .sort((a, b) => (b.passAtt || 0) - (a.passAtt || 0) || (b.gp || 0) - (a.gp || 0))[0]?.name || h.qbName || null;
        // Stagione in corso fuori dai grafici storici sotto le 4 partite.
        if (me.games != null && me.games < MIN_TREND_GAMES) return null;
        return {
            year: y, record: h.record, qb, offR, defR,
            offense: me.offense, defense: me.defense, ranks: me.ranks || { offense: {}, defense: {} },
            adv: { offEpaPerPlay: mine.offEpaPerPlay ?? null, successRate: mine.successRate ?? null, proe: mine.proe ?? null, passRate: mine.passRate ?? null },
            advRank: { epa: rankOf(mine.offEpaPerPlay, epaArr, true), succ: rankOf(mine.successRate, succArr, true) },
        };
    }));
    return out.filter(Boolean);
}

// Calendario ESPN della stagione corrente: fa da ponte tra le righe del
// calendario primario ("Schedule and matchups", sorgente nflverse, senza
// eventId) e il dettaglio partita ESPN (che richiede l'eventId). Aggiornato
// a ogni render e a ogni cambio anno.
let _teamSchedule = [];
const _weekNum = (str) => { const m = String(str ?? '').match(/\d+/); return m ? +m[0] : null; };
const _eventForWeek = (wk) => wk == null ? null
    : (_teamSchedule.find(g => g.completed && g.eventId && _weekNum(g.week) === wk) || null);

/**
 * Risultati veri dentro al calendario statico.
 * `data/nfl/team_stats_{Y}.json` per la stagione in corso nasce PRIMA che si
 * giochi (`scheduleOnly`): ha le partite ma pf/pa/result a null finché nflverse
 * non pubblica i dati, e il ribbon mostrava un trattino anche su gare già
 * finite. I punteggi ci sono già nel calendario ESPN caricato per la tabella
 * sotto, quindi si riversano qui: nessuna richiesta in più. Il dato storico
 * vince sempre — si riempiono solo le settimane ancora vuote.
 */
function fillResultsFromLive(ctx, live) {
    if (!ctx?.opponents?.length) return;
    const byWeek = new Map();
    for (const g of (live?.fullSchedule || [])) {
        if (g.seasonType !== 2 || g.weekNum == null) continue;
        if (g.score == null || g.oppScore == null) continue;
        if (!g.completed && g.state !== 'in') continue;   // gara futura: niente punteggio
        byWeek.set(g.weekNum, g);
    }
    if (!byWeek.size) return;
    for (const o of ctx.opponents) {
        if (o.result != null || o.pf != null) continue;
        const g = byWeek.get(o.week);
        if (!g) continue;
        const pf = +g.score, pa = +g.oppScore;
        if (!Number.isFinite(pf) || !Number.isFinite(pa)) continue;
        o.pf = pf; o.pa = pa;
        // Partita in corso: punteggio sì, esito no (non c'è ancora).
        o.result = g.completed ? (pf > pa ? 'W' : pf < pa ? 'L' : 'T') : null;
        o.inProgress = !g.completed;
    }
}

/** Linguetta Schedule: il disegno sta in js/ui/calendario-squadra.js. */
const calendario = (section, live, { ctx, abbr }, teams, year) => disegnaCalendario(section.querySelector('#nfl-calendar'), { live, ctx, abbr, teams, year, corrente: +year >= currentNflSeason(), preseason: preseasonWeek });

/**
 * Franchise e Analysis si disegnano alla prima apertura: chiedono file e
 * tabellini che al resto della pagina non servono. Analysis segue l'anno scelto,
 * Franchise no (racconta la storia intera).
 */
function bindTabPigre(section, ctx) {
    const box = (id) => section.querySelector(id), aperta = (id) => section.querySelector(`.nfl-sec[data-secid="${id}"]`)?.hidden === false;
    const anno = section.querySelector('#pp-team-year');
    const errore = (b) => (e) => { console.warn('[team page]', e); delete b.dataset.fatto; b.innerHTML = '<p class="nfl-news-empty">This tab could not be loaded. Reload the page to try again.</p>'; };
    const disegna = () => {
        if (aperta('stats')) box('#nfl-stats')?._apri?.();
        if (aperta('transactions')) box('#nfl-transactions')?._apri?.();
        const f = box('#nfl-franchise'), a = box('#nfl-fantasy');
        if (f && aperta('franchigia')) import('../ui/franchigia-nfl.js?v=5').then(m => m.disegnaFranchigia(f, ctx.abbr, ctx)).catch(errore(f));
        if (a && aperta('analysis')) import('../ui/fantasy-squadra.js?v=16').then(m => m.disegnaFantasy(a, ctx.abbr, +(anno?.value || ctx.year))).catch(errore(a));
    };
    // la sezione resta la stessa da una squadra all'altra: un ascoltatore solo
    section._tabPigre = disegna;
    if (!section.dataset.tabPigre) { section.dataset.tabPigre = '1'; section.addEventListener('nfl-sec', () => section._tabPigre()); }
    anno?.addEventListener('change', disegna);
}

/** Nav di sezione sticky a tab: mostra solo la sezione scelta (le altre nascoste),
 *  con l'hero identità sempre in cima. */
function bindSectionNav(section, initial = 'home') {
    const nav = section.querySelector('.nfl-secnav');
    if (!nav) return;
    const panels = {};
    section.querySelectorAll('.nfl-sec[data-secid]').forEach(p => { panels[p.dataset.secid] = p; });
    const btns = [...nav.querySelectorAll('button[data-sec]')];
    const navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 64;

    const show = (id) => {
        if (!panels[id]) return;
        btns.forEach(b => {
            const on = b.dataset.sec === id;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-current', on ? 'true' : 'false');
        });
        Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== id; });
        // I pannelli che si caricano solo quando li si apre (flip card) si
        // agganciano qui invece di sondare la visibilità.
        section.dispatchEvent(new CustomEvent('nfl-sec', { detail: id }));
    };

    // Sulla barra a una riga (telefono) la pill scelta può stare fuori dallo
    // sguardo: si porta al centro, così si vede sempre dove si è e quali sono
    // le sezioni accanto.
    const risali = () => {
        const navTop = nav.getBoundingClientRect().top + window.scrollY - navH;
        if (window.scrollY > navTop) window.scrollTo({ top: navTop, behavior: 'smooth' });
    };

    nav.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-sec]');
        if (!btn) return;
        show(btn.dataset.sec);
        centerActiveTab(nav, btn);
        // Se la nav è già scrollata via, riportala in cima così la sezione parte dall'alto.
        risali();
    });

    // Scorrendo di lato si passa alla sezione accanto: sul telefono le voci
    // sono nove, e senza questo per cambiarne una bisogna risalire alla barra.
    bindTabSwipe(section, (dir) => {
        const attivo = btns.find(b => b.classList.contains('is-active'));
        const prossimo = nextTab(btns, attivo, dir);
        if (!prossimo) return;
        show(prossimo.dataset.sec);
        centerActiveTab(nav, prossimo);
        risali();
    });

    show(panels[initial] ? initial : 'home');
}

function render(section, ctx) {
    const { abbr, identity, year, live } = ctx;
    const rec = ctx.ctx?.team?.record;
    const wrap = { ...ctx, pos: 'TEAM' }; // per i blocchi condivisi (leggono ctx/advTeam/teamRoster/... da qui)
    _teamSchedule = live?.schedule || [];

    section.innerHTML = `
    <div class="section-inner gb-page pp-page nfl-team-inner" style="--team-color:${identity.color};${vivo(abbr).css}">
        ${testataHTML(abbr, identity, numeriHTML(live.profile, year, rec, live.standings))}

        <div class="section-header nfl-year-header">
            <button type="button" class="section-title nfl-year-title" id="nfl-year-side"
                    aria-haspopup="listbox" aria-expanded="false" title="Change season">${year}</button>
        </div>
        <div class="nfl-year-menu" id="nfl-year-menu" role="listbox" aria-label="Season" hidden></div>
        ${teamYearPicker(year)}

        <nav class="nfl-secnav" aria-label="Team sections">
            <button type="button" data-sec="home" class="is-active" aria-current="true">Home</button>
            <button type="button" data-sec="stats">Stats</button>
            <button type="button" data-sec="schedule">Schedule</button>
            <button type="button" data-sec="roster">Roster</button>
            <button type="button" data-sec="depth">Depth Chart</button>
            <button type="button" data-sec="flip">Flip Card</button>
            <button type="button" data-sec="injuries">Injuries</button>
            <button type="button" data-sec="transactions">Transactions</button>
            <button type="button" data-sec="news">News</button>
            <button type="button" data-sec="franchigia">Franchise</button>
            <button type="button" data-sec="analysis">Analysis</button>
            <!-- Non è una tab: porta alla sezione Tactics sulla stessa squadra e
                 stagione (l'anno lo riallinea bindYearRepaint). -->
            <a class="nfl-secnav-out" id="nfl-tactics-link" href="#nfl-tactics/${abbr}/${year}">Tactics ›</a>
        </nav>

        <div class="nfl-sec" data-secid="home">
            <div id="nfl-home">${homeHTML(ctx)}</div>
        </div>

        <div class="nfl-sec" data-secid="stats" hidden>
            <div id="nfl-stats"></div>
        </div>

        <div class="nfl-sec" data-secid="schedule" hidden>
            <div id="nfl-calendar"></div>
        </div>

        <div class="nfl-sec" data-secid="roster" hidden>
            <div id="nfl-roster"></div>
        </div>

        <div class="nfl-sec" data-secid="depth" hidden>
            <div id="nfl-depth"></div>
        </div>

        <div class="nfl-sec" data-secid="flip" hidden>
            <div id="nfl-flip">${flipCardTab(ctx)}</div>
        </div>

        <div class="nfl-sec" data-secid="injuries" hidden>
            <div id="nfl-injuries"><div id="nfl-liste"></div><div id="nfl-linea"></div></div>
        </div>

        <div class="nfl-sec" data-secid="transactions" hidden>
            <div id="nfl-transactions"></div>
        </div>

        <div class="nfl-sec" data-secid="news" hidden>
            <div id="nfl-news">${notizieSquadra(live.news, abbr)}</div>
        </div>

        <div class="nfl-sec" data-secid="franchigia" hidden>
            <div id="nfl-franchise"></div>
        </div>

        <div class="nfl-sec" data-secid="analysis" hidden>
            <div id="nfl-fantasy"></div>
        </div>

        <p class="dg-footnote">Data from nflverse and ESPN.</p>
    </div>`;

    bindBack(section);
    bindYearRepaint(section, ctx);
    bindYearMenu(section);
    bindCalendarGameDetail(section, abbr);
    calendario(section, live, wrap, ctx.leagueStats?.teams, year);
    bindSectionNav(section, ctx.openEventId ? 'schedule' : 'home');
    hydrateCharts(section);
    hydrateFormationPhotos(section);
    alignYearToContent(section);
    bindPartite(section, abbr);
    avviaHero(section.querySelector('.gd-hero'));
    disegnaStatistiche(section.querySelector('#nfl-stats'), { ...ctx, tocchi: tocchiHTML(ctx) });
    bindHomeShare(section, ctx);
    bindTooltipRicco(section.querySelector('#nfl-home'));
    rosa(section, ctx);
    disegnaCalendarioHome(section.querySelector('#nfl-home-calendario'), { live, ctx: ctx.ctx, abbr, teams: ctx.leagueStats?.teams, year, corrente: +year >= currentNflSeason() });
    legaStrada(section.querySelector('#nfl-home'), ctx.live, abbr, ctx.year);
    bindFlipCard(section, ctx);
    bindTabPigre(section, ctx);
    hydrateHomeLeaders(section);
    if (ctx.openEventId) openLinkedGame(section, abbr, ctx.openEventId);
}

/* ─── La preview del target share: cambio visuale e scheda al centro ───
 *
 * Due comportamenti, un listener per tipo di evento sul blocco intero: le
 * visuali sono tre stringhe già nel documento (si accende quella scelta, non
 * si ridisegna niente) e la scheda legge i `data-*` che ogni fetta si porta
 * dietro. Nessun ricalcolo al passaggio del mouse: è un grafico, non un'app. */
function bindHomeShare(section, ctx) {
    const blocco = section.querySelector('.nfl-home-ts');
    if (!blocco) return;

    blocco.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-tsview]');
        if (tab) {
            const id = tab.dataset.tsview;
            blocco.querySelectorAll('[data-tsview]').forEach(b => {
                const on = b === tab;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            blocco.querySelectorAll('[data-tspanel]').forEach(p => { p.hidden = p.dataset.tspanel !== id; });
            return;
        }
    });

    bindRingCard(blocco, ctx);
}

/**
 * La scheda al centro dell'anello.
 *
 * La fetta sotto il dito si stacca (CSS, col versore che le ha messo il
 * disegno) e qui si riempie la scheda: le percentuali aria/terra al centro si
 * spengono e al loro posto compare il giocatore. Tutto quello che serve sta
 * nei `data-*` della fetta — questa funzione non conosce né usage né stats.
 *
 * `pointerover` e non `mouseover` perché sul telefono il tocco fa la stessa
 * cosa: la scheda resta finché non si tocca un'altra fetta o fuori dall'anello.
 */
function bindRingCard(blocco, ctx) {
    const wrap = blocco.querySelector('.ts-ring--live');
    const card = wrap?.querySelector('.ts-ring-card');
    if (!wrap || !card) return;
    const q = (sel) => card.querySelector(sel);
    const foto = q('.ts-ring-card-photo');

    const mostra = (g) => {
        const d = g.dataset;
        const altri = d.pos === '' && /^Others/.test(d.name || '');
        q('.ts-ring-card-name').textContent = altri ? d.name : _tsLast(d.name);
        const plur = (n, uno, molti) => `${n} ${+n === 1 ? uno : molti}`;
        q('.ts-ring-card-sub').textContent = [d.pos, d.gp > 0 ? plur(d.gp, 'game', 'games') : '', d.side === 'air' ? 'receiving' : 'rushing']
            .filter(Boolean).join(' · ');
        q('.ts-ring-card-share').textContent = `${d.share}%`;
        q('.ts-ring-card-unit').textContent = `of the team's ${d.unit}`;
        card.style.setProperty('--card-accent', d.color || 'var(--accent-blue)');

        const celle = [
            [d.vol, d.unit],
            d.cr !== '' ? [`${d.cr}%`, 'caught'] : null,
            +d.yd > 0 ? [fmt0(+d.yd), 'yards'] : null,
            +d.td > 0 ? [d.td, +d.td === 1 ? 'touchdown' : 'touchdowns'] : null,
            +d.fd > 0 ? [fmt0(+d.fd), +d.fd === 1 ? 'first down' : 'first downs'] : null,
            +d.rz > 0 ? [d.rz + (d.rzshare !== '' ? ` · ${d.rzshare}%` : ''), 'red zone'] : null,
        ].filter(Boolean);
        q('.ts-ring-card-grid').innerHTML = celle
            .map(([v, l]) => `<span class="ts-ring-card-cell"><b>${esc(String(v))}</b>${esc(l)}</span>`).join('');

        foto.hidden = altri;
        foto.src = 'images/fallback-player.svg';
        if (!altri) {
            playerImageService.getPlayerImageUrl(d.name, ctx.abbr, d.pos, ctx.year)
                // il puntatore può essersi già spostato: si scrive solo se la
                // scheda mostra ancora quel giocatore
                .then(url => { if (url && q('.ts-ring-card-name').textContent === _tsLast(d.name)) foto.src = url; })
                .catch(() => { /* resta il segnaposto */ });
        }
        card.hidden = false;
        wrap.classList.add('is-open');
    };
    const nascondi = () => { card.hidden = true; wrap.classList.remove('is-open'); wrap.querySelectorAll('.is-scelta').forEach(x => x.classList.remove('is-scelta')); };

    wrap.addEventListener('pointerover', (e) => {
        const riga = e.target.closest('[data-fetta]');
        const g = riga ? [...wrap.querySelectorAll('.ts-ring-slice[data-name]')].find(x => `${x.dataset.side}|${x.dataset.name}` === riga.dataset.fetta) : e.target.closest('.ts-ring-slice[data-name]');
        wrap.querySelectorAll('.ts-ring-slice.is-scelta').forEach(x => x.classList.toggle('is-scelta', x === g));
        if (g) { g.classList.add('is-scelta'); mostra(g); }
        else if (e.target.closest('.ts-ring-tabelle, .ts-ring-key')) nascondi();
    });
    wrap.addEventListener('pointerleave', nascondi);
    wrap.addEventListener('focusin', (e) => {
        const g = e.target.closest('.ts-ring-slice[data-name]');
        if (g) mostra(g);
    });
    wrap.addEventListener('focusout', (e) => { if (!wrap.contains(e.relatedTarget)) nascondi(); });
}

/** Le facce dei leader di squadra: segnaposto subito, foto vera quando arriva. */
function hydrateHomeLeaders(section) {
    section.querySelectorAll('img[data-lead-photo]').forEach(img => {
        img.onerror = () => { if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg'; };
        playerImageService.getPlayerImageUrl(img.dataset.playerName, img.dataset.team, null, img.dataset.year)
            .then(url => { if (url) img.src = url; })
            .catch(() => { /* resta il segnaposto */ });
    });
}

/** Una casella o l'ultima partita: apre il tabellino nella linguetta Schedule. */
function bindPartite(section, abbr) {
    section.querySelector('.nfl-team-inner').addEventListener('click', (e) => {
        // Il rimando a una linguetta passa dal bottone della barra: cosi' fa
        // anche la risalita.
        const vai = e.target.closest('[data-goto-sec]');
        if (vai) { section.querySelector(`.nfl-secnav button[data-sec="${vai.dataset.gotoSec}"]`)?.click(); return; }
        const g = e.target.closest('[data-sn-gara]');
        if (!g) return;
        e.preventDefault();
        const nav = section.querySelector('.nfl-secnav button[data-sec="schedule"]');
        if (!nav.classList.contains('is-active')) nav.click();
        openLinkedGame(section, abbr, g.dataset.snGara);
    });
}

/**
 * Deep link #nfl-team/{abbr}/{anno}/game/{eventId}: seleziona nel calendario la
 * riga di quella partita e ne apre subito il dettaglio (box score +
 * play-by-play), come se l'utente ci avesse cliccato sopra. La tab Schedule è
 * già stata mostrata da bindSectionNav: serve, altrimenti il dettaglio si
 * misurerebbe su una tabella di larghezza zero.
 */
function openLinkedGame(section, abbr, eventId) {
    const row = section.querySelector(`#nfl-calendar tr.pp-game-row[data-event-id="${eventId}"]`);
    if (!row) return;   // gara non ancora giocata o di un'altra stagione
    openGameDetail(section, abbr, eventId, row);
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ─── Preview del target share, nella tab Home ─────────────────────────
 * Le stesse visuali della tab Stats, tre invece di sei, in un blocco che ne
 * mostra una per volta. Non è una copia: chiama gli STESSI costruttori
 * (`_tsShareRing`, `_tsTouchSplit`, `_tsUsoBlocks`), così una correzione a un
 * grafico arriva in tutt'e due i posti. In Stats resta tutto com'era, heatmap
 * e note comprese: qui si guarda, là si studia — e il rimando in fondo porta
 * esattamente lì.
 *
 * Le tre scelte sono quelle che rispondono alla stessa domanda, "a chi va il
 * pallone": l'anello (quanto), il tornado (corse contro target) e la vista del
 * Live (chi lo prende davvero). Le altre tre di Stats — efficienza, percentili,
 * tocchi per snap — rispondono a "quanto rende", che è la domanda dopo.
 */
const TS_VIEWS = [
    { id: 'ring', label: 'Share of the ball' },
    { id: 'touch', label: 'Who gets the ball' },
    { id: 'uso', label: 'Inside the offense' },
];

function targetSharePreviewBlock(ctx) {
    const { usage, abbr, year, seasonStats } = ctx;
    if (!usage?.length) return '';
    const viste = {
        ring: _tsShareRing(usage, abbr, seasonStats, { live: true }),
        touch: _tsTouchSplit(_tsTouchRows(usage)),
        uso: _tsUsoBlocks(usage),
    };
    const disponibili = TS_VIEWS.filter(v => viste[v.id]);
    if (!disponibili.length) return '';
    const attiva = disponibili.some(v => v.id === 'ring') ? 'ring' : disponibili[0].id;

    const tabs = disponibili.map(v => `
        <button type="button" class="ts-seg-btn${v.id === attiva ? ' is-active' : ''}"
                data-tsview="${v.id}" aria-pressed="${v.id === attiva}">${v.label}</button>`).join('');
    const pannelli = disponibili.map(v => `
        <div class="ts-view" data-tspanel="${v.id}"${v.id === attiva ? '' : ' hidden'}>
            ${v.id === 'uso' ? `<div class="ts-uso">${viste[v.id]}</div>` : viste[v.id]}
            <p class="pm-note">${TS_VIEW_NOTE[v.id]}</p>
        </div>`).join('');

    return `
    <section class="pm-block pp-block nfl-home-ts">
        <div class="ts-seg" role="tablist" aria-label="Target share views">${tabs}</div>
        ${pannelli}
        <button type="button" class="ts-seg-more" data-goto-sec="stats">
            Full breakdown in Stats <span aria-hidden="true">→</span>
        </button>
    </section>`;
}

/* Una riga a testa, non il paragrafo della tab Stats: qui la nota deve dire
   come si legge il grafico, non raccontarlo. */
const TS_VIEW_NOTE = {
    ring: 'Inner ring: air vs ground. Outer: one slice per player, size = his share. Point at a slice or a name for the rest.',
    touch: 'One row per player, sorted by touches per game. Left = carries, right = targets, same scale on both sides. The bar under the name is his share of the offensive snaps.',
    uso: 'Same layout as the in-game view in Live, with season totals. On the targets rows the brighter part is what he actually caught; the number on the right is league points per game.',
};

/** I tre grafici dei tocchi per la linguetta Stats, senza i punti della lega. */
const tocchiHTML = ({ usage, abbr, seasonStats }) => (usage?.length ? {
    ring: _tsShareRing(usage, abbr, seasonStats),
    touch: _tsTouchSplit(_tsTouchRows(usage)),
    uso: _tsUsoBlocks(usage),
} : null);

/** La linguetta Home, un capitolo sotto l'altro: stagione, division, formazione,
 *  chi prende il pallone, numeri, club. Mostra sempre la stagione in corso. */
function homeHTML(ctx) {
    const { abbr, identity, year, live, teamExtras } = ctx;
    // quote sul totale della squadra, come le fette dell'anello: `targetShare` conta solo le gare giocate da lui
    const peso = (k) => (ctx.usage || []).reduce((t, p) => t + (p[k] || 0) * (p.gp || 0), 0) || 1, T = peso('tgtPerGame'), C = peso('carriesPerGame');
    const quote = (ctx.usage || []).map(p => ({ name: p.name, tgtShare: (p.tgtPerGame || 0) * (p.gp || 0) / T, rushShare: (p.carriesPerGame || 0) * (p.gp || 0) / C }));
    const share = targetSharePreviewBlock(ctx), numeri = homeSummaryChartsBlock(ctx);
    const campo = formationFieldBlock(live?.depthChart, abbr, year), leader = leaderSquadraHTML(live?.leaders, abbr, year);
    const oggi = new Date(), passata = +year < oggi.getFullYear() - (oggi.getMonth() < 2 ? 1 : 0);
    const coach = passata ? null : live?.profile?.coach?.name; // ESPN da' sempre quello di oggi
    return `
        <section class="nh-cap">${testa(`${year} season`, fraseStagione(live, year))}
            ${prossimaHTML(live, abbr, year)}
            <div id="nfl-home-calendario"></div>
        </section>
        ${divisionHTML(live?.standings, identity, abbr)}
        ${stradaHTML(live, abbr)}
        <section class="nh-cap">${testa('Starting lineup', passata ? `The starting 22 of ${year}.` : fraseFormazione(titolariFermi(live?.depthChart), coach))}
            <div class="sn-formazione">${campo}${leader}</div>
        </section>
        ${passata ? '' : ultimeNotizie(live?.news, abbr)}
        ${share ? `<section class="nh-cap">${testa('Who gets the ball', frasePallone(quote))}${share}</section>` : ''}
        ${numeri ? `<section class="nh-cap">${testa('The numbers', fraseNumeri(ctx.ctx?.team?.ranks))}${numeri}</section>` : ''}
        ${clubHTML(live?.profile, teamExtras?.draftHistory, abbr, passata ? year : null)}`;
}


/** Quanti dei 22 non ci sono: la frase del capitolo, prima ancora del campo. */
function fraseFormazione({ fuori, dubbi }, coach) {
    const n = fuori.length, di = coach ? `${coach}'s ` : 'the ';
    return n ? `${n} of ${di}22 starters ${n === 1 ? 'is' : 'are'} ruled out.` : dubbi.length ? `${dubbi.length} of ${di}22 starters ${dubbi.length === 1 ? 'is' : 'are'} in doubt.` : coach ? `${coach}'s starting 22, all healthy.` : 'The starting 22, all healthy.';
}

/** I numeri in Home: dove sta la squadra fra le 32 e da dove viene (posto dell'anno prima),
 *  piu' attacco e difesa negli anni. Le barre e le scintille di prima dicevano lo stesso in tre grafici. */
function homeSummaryChartsBlock(ctx) {
    const seasons = ctx.statTrend || [], team = ctx.ctx?.team, anno = (y) => seasons.find(s => +(s.season ?? s.year) === y), ora = anno(+ctx.year), prima = anno(+ctx.year - 1);
    const bump = seasons.length >= 3 ? _bumpChart(seasons, { h: 270 }) : '';
    let posti = '';
    if (team?.offense && team?.defense) {
        const r = (nome, side, k, fmt) => ({ nome, v: fmt(team[side][k]), posto: team.ranks?.[side]?.[k], prima: prima?.ranks?.[side]?.[k] });
        posti = postiLegaHTML([r('Points scored', 'offense', 'ppg', fmt1), r('Yards gained', 'offense', 'totYdsPg', fmt1),
            ora?.adv?.offEpaPerPlay != null && { nome: 'EPA per play', v: fmt2(ora.adv.offEpaPerPlay), posto: ora.advRank?.epa, prima: prima?.advRank?.epa },
            r('Points allowed', 'defense', 'papg', fmt1), r('Yards allowed', 'defense', 'totYdsAllowedPg', fmt1),
            r('Sacks', 'defense', 'sacks', fmt0), r('Takeaways', 'defense', 'takeaways', fmt0)].filter(Boolean), +ctx.year);
    }
    if (!bump && !posti) return '';
    return `<div class="sn-numeri-griglia">
        ${posti ? `<div class="ts-card">${posti}</div>` : ''}
        ${bump ? `<div class="ts-card"><h4 class="ts-sub">Offense and defense rank over the years</h4>${bump}</div>` : ''}
    </div>
    <button type="button" class="ts-seg-more" data-goto-sec="stats">Every stat <span aria-hidden="true">→</span></button>`;
}

/**
 * L'anno verticale (fixed) parte allineato al top del primo riquadro della tab
 * (es. "Carta d'Identità" in Stats), non più in alto vicino alla barra. Il top
 * del primo blocco dipende dall'altezza della barra (che varia coi nomi lunghi),
 * quindi lo si misura e si passa al CSS via `--nfl-year-top` (usato solo su
 * desktop; su mobile l'anno è la pill in alto a destra). Tutti i pannelli tab
 * iniziano alla stessa Y, quindi una misura vale per tutte le tab.
 */
function alignYearToContent(section) {
    const inner = section.querySelector('.nfl-team-inner');
    // il pannello stesso: il primo .pm-block puo' stare molto piu' in basso,
    // e l'anno (fisso) finiva fuori dallo schermo
    const block = section.querySelector('.nfl-sec:not([hidden])');
    if (!inner || !block) return;
    const rect = block.getBoundingClientRect();
    if (!rect.height) return; // blocco non ancora visibile: mantieni il fallback CSS
    const top = Math.min(rect.top + window.scrollY + 40, window.innerHeight - 170);
    inner.style.setProperty('--nfl-year-top', `${Math.round(Math.max(90, top))}px`);
}

/**
 * Il grande anno rosso (fisso durante lo scroll) diventa il selettore stagione:
 * un click apre un menu con tutte le stagioni. Il dropdown `#pp-team-year`
 * resta nel DOM (nascosto via CSS) come "motore": scegliere un anno nel menu
 * ne imposta il valore e ne emette il `change`, così i listener già montati
 * (contesto Topina + blocchi ESPN live, che aggiorna anche il numero) fanno
 * il resto senza duplicare la logica.
 */
function bindYearMenu(section) {
    const btn = section.querySelector('#nfl-year-side');
    const menu = section.querySelector('#nfl-year-menu');
    const select = section.querySelector('#pp-team-year');
    if (!btn || !menu || !select) return;

    const years = [...select.options].map(o => o.value);
    const current = () => select.value;

    const buildMenu = () => {
        const cur = current();
        menu.innerHTML = years.map(y =>
            `<button type="button" role="option" data-year="${y}" aria-selected="${y === cur}">${y}</button>`
        ).join('');
    };

    const position = () => {
        const r = btn.getBoundingClientRect();
        const isDesktop = window.innerWidth >= 768;
        menu.style.visibility = 'hidden';
        menu.hidden = false;
        const mw = menu.offsetWidth, mh = menu.offsetHeight;
        let left, top;
        if (isDesktop) {
            // anno verticale a sinistra: menu alla sua destra, allineato in alto
            left = r.right + 10;
            top = r.top;
        } else {
            // pill in alto a destra: menu sotto, allineato a destra
            left = r.right - mw;
            top = r.bottom + 8;
        }
        left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
        top = Math.max(8, Math.min(top, window.innerHeight - mh - 8));
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
        menu.style.visibility = '';
    };

    const open = () => {
        buildMenu();
        position();
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    };
    const close = () => {
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
    };
    const toggle = () => (menu.hidden ? open() : close());

    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    menu.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-year]');
        if (!opt) return;
        close();
        if (opt.dataset.year === current()) return;
        // la Home racconta solo la stagione corrente: un altro anno si apre in Stats
        section.querySelector('.nfl-secnav button[data-sec="home"].is-active')?.parentElement.querySelector('[data-sec="stats"]').click();
        select.value = opt.dataset.year;
        select.dispatchEvent(new Event('change'));
    });
    document.addEventListener('click', (e) => {
        if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.hidden) close();
    });
    window.addEventListener('resize', () => { if (!menu.hidden) close(); });
}

/**
 * Repaint unificato al cambio anno. L'ordine dei blocchi alterna sorgenti
 * (ESPN live + nflverse), quindi ogni blocco ha il suo slot e qui li ridipingo
 * tutti da una sola fetch combinata (live + season data). Storia squadra e
 * Franchigia non sono ridipinti: sono dati a livello di franchigia caricati una
 * volta, indipendenti dall'anno selezionato.
 */
function bindYearRepaint(section, ctx0) {
    const { abbr } = ctx0;
    const select = section.querySelector('#pp-team-year');
    if (!select) return;
    const set = (id, html) => { const el = section.querySelector(id); if (el) el.innerHTML = html; };
    const spinner = '<div class="loading-state"><div class="spinner"></div></div>';
    // La tab Home (#nfl-home) NON è nel repaint: mostra
    // sempre la stagione corrente caricata all'apertura: scegliere un anno da lì
    // porta in Stats (bindYearMenu).
    const YEAR_SLOTS = ['#nfl-stats', '#nfl-calendar', '#nfl-roster', '#nfl-depth', '#nfl-flip',
        '#nfl-injuries', '#nfl-transactions', '#nfl-news'];

    select.addEventListener('change', async () => {
        const year = +select.value;
        const myHash = location.hash;
        YEAR_SLOTS.forEach(id => set(id, spinner));
        const [live, seasonData, usage, leaguePool, leagueAdv, leagueStats] = await Promise.all([
            fetchTeamLive(abbr, year),
            fetchTeamSeasonData(abbr, year), // include teamRoster (cache in memoria)
            getTeamUsage(abbr, year).catch(() => []),
            getLeagueReceivers(year).catch(() => []),
            getLeagueTeamsAdvanced(year).catch(() => ({})),
            getTeamStats(year).catch(() => null),
        ]);
        const seasonStats = await getSeasonStats(year).catch(() => null);
        if (location.hash !== myHash) return;
        _teamSchedule = live.schedule || [];
        seasonData.teamRoster = sistemaListe(seasonData.teamRoster, live.transactions);
        fillResultsFromLive(seasonData.ctx, live);
        const wrap = { ...seasonData, abbr, pos: 'TEAM' };
        const bctx = { ...seasonData, live, usage, leaguePool, leagueAdv, leagueStats, seasonStats, statTrend: ctx0.statTrend, abbr, year };
        const yearSide = section.querySelector('#nfl-year-side');
        if (yearSide) yearSide.textContent = year; // anno grande a sinistra

        set('#nfl-hero-chips', numeriHTML(live.profile, year, seasonData.ctx?.team?.record, live.standings));
        disegnaStatistiche(section.querySelector('#nfl-stats'), { ...bctx, tocchi: tocchiHTML(bctx) });
        calendario(section, live, wrap, leagueStats?.teams, year);
        set('#nfl-injuries', '<div id="nfl-liste"></div><div id="nfl-linea"></div>');
        rosa(section, bctx);
        set('#nfl-flip', flipCardTab({ live }));
        bindFlipCard(section, { abbr, live, year });
        const tx = section.querySelector('#nfl-tactics-link');
        if (tx) tx.href = `#nfl-tactics/${abbr}/${year}`;
        set('#nfl-news', notizieSquadra(live.news, abbr));
        annotateCalendar(section); // schedule ESPN aggiornato → ri-aggancia le righe del calendario
        alignYearToContent(section); // le chip della barra possono variare l'altezza → riallinea l'anno
    });
}

// ─── Blocchi ESPN live ───────────────────────────────────────────────────

// Formattatori per metrica
const _tsPct = (v) => v == null ? '—' : (v * 100).toFixed(1) + '%';
const TS_POS_COLOR = { WR: '#4f8cff', TE: '#f0b429', RB: '#3fb950', QB: '#e5679b' };

// Tick "tondi" per gli assi
function _tsTicks(min, max, n = 4) {
    const span = (max - min) || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(span / n)));
    const norm = span / n / mag;
    const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
}

/* ── Chi tocca il pallone: corse a sinistra, target a destra ──────────
 *
 * Le due quote stanno sulla STESSA scala e su un asse specchiato, non su due
 * grafici affiancati: "chi corre" e "chi riceve" sono due direzioni dello
 * stesso attacco, e un RB che prende 6 palloni per aria si vede subito che ne
 * porta anche 17 per terra. Con due classifiche separate quel legame sparisce.
 *
 * PER GARA, non in totale: chi ha saltato mezza stagione avrebbe la barra
 * corta per assenza, non perché la squadra lo cerchi di meno. Le quote in %
 * (tooltip) restano quelle nflverse, calcolate sulle sue sole gare.
 *
 * Sotto ogni nome la quota di snap: distingue il titolare servito poco dalla
 * riserva che tocca il pallone quasi a ogni presenza in campo.
 */
const TS_TOUCH_ROWS = 12;   // oltre, la coda è rumore: chi resta fuori lo dice la nota

/** Righe pronte per i due grafici dei tocchi: chi ha almeno mezzo pallone a gara. */
function _tsTouchRows(usage) {
    return (usage || [])
        .filter(p => (p.gp || 0) >= 1)
        .map(p => ({
            name: p.name || '', pos: p.pos || '', gp: p.gp || 0,
            tgt: +(p.tgtPerGame || 0), car: +(p.carriesPerGame || 0),
            tgtShare: p.targetShare, rushShare: p.rushShare,
            snap: p.snapPct, fpg: p.fpgLeague,
        }))
        .map(r => ({ ...r, tot: r.tgt + r.car }))
        .filter(r => r.tot >= 0.5)
        .sort((a, b) => b.tot - a.tot);
}

const _TS_SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;
const _tsLast = (n) => {
    const w = (n || '').trim().split(/\s+/);
    let i = w.length - 1;
    while (i > 0 && _TS_SUFFIX.test(w[i])) i--;   // "Michael Penix Jr." → Penix, non Jr.
    return w[i] || '';
};
const _tsN1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

/** Tornado: corse (sinistra) e target (destra) per gara, una riga per giocatore. */
function _tsTouchSplit(rows) {
    if (rows.length < 3) return '';
    const list = rows.slice(0, TS_TOUCH_ROWS);

    const W = 680, COL = 152, PAD = 16, HEAD = 34, ROW = 33, FOOT = 26;
    const midL = (W - COL) / 2, midR = midL + COL;
    const plotW = midL - PAD;
    const H = HEAD + list.length * ROW + FOOT;
    const max = Math.max(...list.map(r => Math.max(r.tgt, r.car)), 1);
    const ticks = _tsTicks(0, max);
    // la scala è il MASSIMO VERO, non l'ultimo tick: _tsTicks si ferma sotto il
    // massimo quando questo non cade tondo, e la barra più lunga usciva dal
    // riquadro (KC 2026). I tick restano dove sono, come griglia.
    const xMax = Math.max(max, ticks[ticks.length - 1] || 0) || 1;
    const lenOf = (v) => (v / xMax) * plotW;

    // griglia specchiata: stesso passo a destra e a sinistra, così le due metà
    // si misurano a occhio l'una contro l'altra
    const grid = ticks.filter(v => v > 0).map(v => {
        const d = lenOf(v);
        return `<line x1="${(midL - d).toFixed(1)}" y1="${HEAD - 8}" x2="${(midL - d).toFixed(1)}" y2="${H - FOOT}" class="ts-tsp-grid"/>
            <line x1="${(midR + d).toFixed(1)}" y1="${HEAD - 8}" x2="${(midR + d).toFixed(1)}" y2="${H - FOOT}" class="ts-tsp-grid"/>
            <text x="${(midL - d).toFixed(1)}" y="${H - 8}" class="ts-tick" text-anchor="middle">${_tsN1(v)}</text>
            <text x="${(midR + d).toFixed(1)}" y="${H - 8}" class="ts-tick" text-anchor="middle">${_tsN1(v)}</text>`;
    }).join('');

    const body = list.map((r, i) => {
        const yc = HEAD + i * ROW + ROW / 2;
        const yb = yc - 13;                       // barra alta 11, un filo sopra il nome
        const carLen = lenOf(r.car), tgtLen = lenOf(r.tgt);
        const pos = TS_POS_COLOR[r.pos] || 'var(--text-muted)';
        const tipCar = `${esc(r.name)} — ${_tsN1(r.car)} carries/game${r.rushShare != null ? ` · ${_tsPct(r.rushShare)} of the team's carries` : ''} · ${Math.round(r.car * r.gp)} in ${r.gp} games`;
        const tipTgt = `${esc(r.name)} — ${_tsN1(r.tgt)} targets/game${r.tgtShare != null ? ` · ${_tsPct(r.tgtShare)} of the team's targets` : ''} · ${Math.round(r.tgt * r.gp)} in ${r.gp} games`;
        const snap = r.snap != null ? `
            <rect x="${(midL + COL / 2 - 26).toFixed(1)}" y="${(yc + 6).toFixed(1)}" width="52" height="4" rx="2" class="ts-tsp-snap-bg"/>
            <rect x="${(midL + COL / 2 - 26).toFixed(1)}" y="${(yc + 6).toFixed(1)}" width="${(52 * Math.min(1, r.snap)).toFixed(1)}" height="4" rx="2" class="ts-tsp-snap"/>
            <text x="${(midL + COL / 2 + 30).toFixed(1)}" y="${(yc + 10).toFixed(1)}" class="ts-tsp-snaplbl">${Math.round(r.snap * 100)}%</text>` : '';
        return `<g>
            ${r.car > 0 ? `<rect x="${(midL - carLen).toFixed(1)}" y="${yb}" width="${carLen.toFixed(1)}" height="11" rx="2" class="ts-tsp-bar ts-tsp-bar--car"><title>${tipCar}</title></rect>
                <text x="${(midL - carLen - 5).toFixed(1)}" y="${(yb + 9).toFixed(1)}" class="ts-tsp-val" text-anchor="end">${_tsN1(r.car)}</text>` : ''}
            ${r.tgt > 0 ? `<rect x="${midR}" y="${yb}" width="${tgtLen.toFixed(1)}" height="11" rx="2" class="ts-tsp-bar ts-tsp-bar--tgt"><title>${tipTgt}</title></rect>
                <text x="${(midR + tgtLen + 5).toFixed(1)}" y="${(yb + 9).toFixed(1)}" class="ts-tsp-val" text-anchor="start">${_tsN1(r.tgt)}</text>` : ''}
            <text x="${(midL + COL / 2).toFixed(1)}" y="${(yc + 1).toFixed(1)}" class="ts-tsp-name" text-anchor="middle" dy="-3"><tspan class="ts-tsp-pos" fill="${pos}">${esc(r.pos)}</tspan> ${esc(_tsLast(r.name))}<title>${esc(r.name)} (${esc(r.pos)}) — ${_tsN1(r.tot)} touches/game${r.snap != null ? ` · ${Math.round(r.snap * 100)}% of snaps` : ''}</title></text>
            ${snap}
        </g>`;
    }).join('');

    return `<div class="ts-chart ts-wide-wrap"><svg viewBox="0 0 ${W} ${H}" class="ts-svg" role="img" aria-label="Carries and targets per game by player">
        ${grid}
        <text x="${(midL - 4).toFixed(1)}" y="16" class="ts-tsp-head" text-anchor="end">← CARRIES / GAME</text>
        <text x="${(midR + 4).toFixed(1)}" y="16" class="ts-tsp-head" text-anchor="start">TARGETS / GAME →</text>
        <text x="${(midL + COL / 2).toFixed(1)}" y="16" class="ts-tsp-head ts-tsp-head--mid" text-anchor="middle">SNAPS</text>
        <line x1="${midL}" y1="${HEAD - 8}" x2="${midL}" y2="${H - FOOT}" class="ts-tsp-axis"/>
        <line x1="${midR}" y1="${HEAD - 8}" x2="${midR}" y2="${H - FOOT}" class="ts-tsp-axis"/>
        ${body}
    </svg></div>`;
}

/* ── La vista del Live, sulla stagione ───────────────────────────────
 *
 * Copia dichiarata del "dentro la partita" di live.js (`usoRow`/`usoBloccoHTML`):
 * stesse classi `live-uso-*`, stesso impaginato — barra proporzionale al
 * migliore della squadra, porzione chiara = quanto ha concretizzato, voci
 * numeriche incolonnate a destra. Là i numeri sono quelli di UNA partita in
 * corso, qui i totali di una stagione: la forma è la stessa apposta, così chi
 * la conosce dal Live non deve reimpararla.
 *
 * È una copia, non uno spostamento: il Live resta dov'è e non importa nulla da
 * qui. Se un giorno le due viste devono restare identite per forza, il posto
 * dove unificarle è js/ui/, non l'una dentro l'altra (le fonti dati sono
 * diverse: tabellino ESPN là, adv_players nflverse qui).
 */
const _tsShort = (n) => {
    const w = (n || '').trim().split(/\s+/);
    return w.length > 1 ? `${w[0][0]}. ${_tsLast(n)}` : (n || '');
};
const _usoStat = (v, etichetta) => `<span class="live-uso-stat${v ? '' : ' is-zero'}"><b>${v || 0}</b> <i>${etichetta}</i></span>`;

/** Una riga: barra proporzionale al massimo di squadra, come nel Live. */
function _tsUsoRow(nome, valore, massimo, voci, punti, pieno = 0) {
    const pct = massimo > 0 ? Math.round((valore / massimo) * 100) : 0;
    const dentro = valore > 0 ? Math.round((pieno / valore) * 100) : 0;
    return `
    <div class="live-uso-row">
        <span class="live-uso-nome">${esc(_tsShort(nome))}</span>
        <span class="live-uso-bar" style="--w:${pct}%">
            <span class="live-uso-fill" style="width:${pct}%">
                ${pieno ? `<i class="live-uso-done" style="width:${dentro}%"></i>` : ''}
            </span>
        </span>
        <span class="live-uso-val">${voci.map(([v, l]) => _usoStat(v, l)).join('')}</span>
        <span class="live-uso-pts">${punti == null ? '–' : punti}</span>
    </div>`;
}

// sul telefono le etichette accanto ai numeri spariscono e parla questa riga, come nel Live
const _tsUsoTesta = (colonne) => `<div class="live-uso-row live-uso-head" aria-hidden="true"><span class="live-uso-nome"></span><span class="live-uso-bar"></span>
    <span class="live-uso-val">${colonne.map(c => `<span class="live-uso-stat">${c}</span>`).join('')}</span><span class="live-uso-pts">pts</span></div>`;
const _tsUsoBlocco = (titolo, righe, colonne) => righe ? `<div class="live-uso-blocco"><span class="live-uso-titolo">${titolo}</span>${_tsUsoTesta(colonne)}${righe}</div>` : '';

/** Blocchi uso stagionali: bersagli e prese, portate, passaggi. */
function _tsUsoBlocks(usage) {
    const tot = (p, k) => Math.round(+(p[k] || 0) * (p.gp || 0));
    const pti = (p) => p.fpgLeague != null ? (+p.fpgLeague).toFixed(1) : null;
    const all = (usage || []).filter(p => (p.gp || 0) >= 1);

    const ric = all.filter(p => tot(p, 'tgtPerGame') >= 3)
        .sort((a, b) => tot(b, 'tgtPerGame') - tot(a, 'tgtPerGame')).slice(0, 8);
    const maxT = ric.length ? tot(ric[0], 'tgtPerGame') : 0;
    const righeRic = ric.map(p => {
        const t = tot(p, 'tgtPerGame');
        const rec = p.catchRate != null ? Math.round(t * p.catchRate) : 0;
        const yd = p.ydsPerTgt != null ? Math.round(t * p.ydsPerTgt) : 0;
        return _tsUsoRow(p.name, t, maxT, [[t, 'tgt'], [rec, 'rec'], [yd, 'yd']], pti(p), rec);
    }).join('');

    const cor = all.filter(p => tot(p, 'carriesPerGame') >= 3)
        .sort((a, b) => tot(b, 'carriesPerGame') - tot(a, 'carriesPerGame')).slice(0, 6);
    const maxC = cor.length ? tot(cor[0], 'carriesPerGame') : 0;
    const righeCor = cor.map(p => {
        const c = tot(p, 'carriesPerGame');
        const yd = p.ydsPerCarry != null ? Math.round(c * p.ydsPerCarry) : 0;
        return _tsUsoRow(p.name, c, maxC, [[c, 'car'], [yd, 'yd']], pti(p));
    }).join('');

    const qb = all.filter(p => (p.passYd || 0) > 0).sort((a, b) => (b.passYd || 0) - (a.passYd || 0)).slice(0, 2);
    const maxY = qb.length ? (qb[0].passYd || 0) : 0;
    const righeQb = qb.map(p => _tsUsoRow(p.name, p.passYd || 0, maxY,
        [[Math.round(p.passYd || 0), 'yd'], [p.passTd || 0, 'TD']], pti(p))).join('');

    if (!righeRic && !righeCor) return '';
    return `${_tsUsoBlocco('Targets and catches', righeRic, ['tgt', 'rec', 'yd'])}${_tsUsoBlocco('Carries', righeCor, ['car', 'yd'])}${_tsUsoBlocco('Passing', righeQb, ['yd', 'TD'])}`;
}

/* ── L'anello delle quote: la stessa forma del "Why" in Projections ───
 *
 * Là dentro l'anello confronta UN giocatore col resto dell'attacco; qui la
 * corona esterna è divisa fra TUTTI, che è la domanda di questa pagina: chi
 * prende i palloni, in che ordine e con quanto stacco. Anello interno = aria
 * contro terra, esterno = una fetta a testa dentro il suo reparto.
 *
 * LE FETTE SONO TOTALI DI STAGIONE (target/gara × gare), non le quote nflverse.
 * `targetShare` è calcolata sulle sole gare del giocatore: quattro quote così
 * non stanno dentro al 100% e l'anello non chiuderebbe. Col totale la torta
 * torna per costruzione e risponde a "di tutti i palloni dell'anno, quanti ne
 * ha visti lui" — che è come si legge un anello. La differenza si vede solo su
 * chi ha saltato partite, ed è quella giusta: chi c'era di meno ha una fetta
 * più piccola.
 */
/** "1 targets" no: singolare quando il numero è uno. */
const _TS_SING = { targets: 'target', carries: 'carry', 'first downs': 'first down', drops: 'drop' };
const _tsU = (n, unit) => `${fmt0(n)} ${n === 1 ? (_TS_SING[unit] || unit) : unit}`;

/** Tooltip di una fetta: quota, resa e red zone su righe separate — in una
 *  riga sola erano quindici numeri di fila e non si leggeva niente. */
function _tsSliceTip(sl, b, share) {
    const x = sl.x;
    const chi = sl.rest ? esc(sl.name) : `${esc(sl.name)}${sl.pos ? ` (${esc(sl.pos)})` : ''}${sl.gp ? ` · ${sl.gp} game${sl.gp === 1 ? '' : 's'}` : ''}`;
    const righe = [chi, `${_tsU(sl.v, b.unit)} — ${(share * 100).toFixed(1)}% of the team's ${b.unit}`];
    if (sl.cr != null) righe.push(`Caught ${Math.round(sl.cr * 100)}% of them — the filled part of the slice`);
    if (x) {
        if (b.key === 'tgt') {
            righe.push([`${fmt0(x.rec)} caught`, `${fmt0(x.recYd)} yd`, `${fmt0(x.recTd)} TD`,
                x.recFd ? _tsU(x.recFd, 'first downs') : '', x.drops ? _tsU(x.drops, 'drops') : ''].filter(Boolean).join(' · '));
            if (x.rzTgt) righe.push(`Red zone: ${_tsU(x.rzTgt, 'targets')}${b.teamX?.rzTgt ? ` (${Math.round(x.rzTgt / b.teamX.rzTgt * 100)}% of the team's)` : ''}`);
        } else {
            righe.push([`${fmt0(x.rushYd)} yd`, `${fmt0(x.rushTd)} TD`,
                sl.v ? `${(x.rushYd / sl.v).toFixed(1)} yd/carry` : '', x.rushFd ? _tsU(x.rushFd, 'first downs') : ''].filter(Boolean).join(' · '));
            if (x.rzAtt) righe.push(`Red zone: ${_tsU(x.rzAtt, 'carries')}${b.teamX?.rzAtt ? ` (${Math.round(x.rzAtt / b.teamX.rzAtt * 100)}% of the team's)` : ''}`);
        }
    }
    return righe.join('\n');
}

/* Catch rate di un gruppo di righe: ricezioni su bersagli, dove la base sono i
 * soli giocatori per cui nflverse dà il tasso — dividere per il totale del
 * gruppo conterebbe come "non presi" i bersagli di chi non ha il dato. */
const _tsCr = (rows) => {
    const con = rows.filter(r => r.rec != null);
    const base = con.reduce((t, r) => t + r.v, 0);
    return base > 0 ? Math.min(1, con.reduce((t, r) => t + r.rec, 0) / base) : null;
};

const TS_RING_SLICES = 7;   // per reparto; il resto finisce in "Others"

/**
 * `live` (solo la preview in Home): ogni fetta esce dentro un `<g>` che porta i
 * suoi numeri in `data-*`, e il wrapper prende la classe `ts-ring--live`. Senza
 * quella classe il CSS non fa niente di diverso — la stessa funzione disegna
 * l'anello fermo della tab Stats, che resta com'era: un anello solo, non due
 * copie che divergono al primo ritocco.
 */
/**
 * Una fetta dell'anello, coi suoi pezzi dentro un gruppo solo.
 *
 * Il gruppo porta due cose: la direzione in cui staccarsi (`--sx`/`--sy`, il
 * versore della bisettrice della fetta — il CSS non può calcolarselo, l'angolo
 * lo sa solo chi disegna) e i numeri del giocatore in `data-*`, che la scheda
 * al centro legge senza rifare nessun conto. Fuori dalla modalità `live` è un
 * gruppo inerte attorno agli stessi path di prima.
 */
function _tsSliceGroup(pezzi, { sl, b, share, rz, td, cx, cy, a, sw, live }) {
    const dentro = pezzi.join('');
    if (!live) return `<g class="ts-ring-slice">${dentro}</g>`;
    const mid = a + sw / 2;
    const dir = donutPoint(0, 0, 1, mid);   // versore: 0° = ore 12, orario
    const x = sl.x || {};
    const aria = b.key === 'tgt';
    const rzTeam = aria ? (b.teamX?.rzTgt || 0) : (b.teamX?.rzAtt || 0);
    const d = {
        name: sl.rest ? sl.name : sl.name,
        pos: sl.pos || '',
        side: aria ? 'air' : 'ground',
        unit: aria ? 'targets' : 'carries',
        share: Math.round(share * 100),
        vol: Math.round(sl.v),
        gp: sl.gp || 0,
        cr: sl.cr != null ? Math.round(sl.cr * 100) : '',
        yd: aria ? (x.recYd || 0) : (x.rushYd || 0),
        td: td || 0,
        fd: aria ? (x.recFd || 0) : (x.rushFd || 0),
        rz,
        rzshare: rzTeam > 0 ? Math.round(rz / rzTeam * 100) : '',
        color: b.base,
    };
    const attrs = Object.entries(d).map(([k, v]) => `data-${k}="${esc(String(v))}"`).join(' ');
    return `<g class="ts-ring-slice" tabindex="0" ${attrs}
        style="--sx:${dir.x.toFixed(3)};--sy:${dir.y.toFixed(3)}">${dentro}</g>`;
}

/** La scheda che compare al centro dell'anello. Vuota finché non si passa sopra a una fetta. */
function _tsRingCard() {
    return `
    <div class="ts-ring-card" hidden aria-live="polite">
        <div class="ts-ring-card-top">
            <img class="ts-ring-card-photo" src="images/fallback-player.svg" alt="">
            <div class="ts-ring-card-id">
                <b class="ts-ring-card-name"></b>
                <span class="ts-ring-card-sub"></span>
            </div>
        </div>
        <div class="ts-ring-card-big"><b class="ts-ring-card-share"></b><span class="ts-ring-card-unit"></span></div>
        <div class="ts-ring-card-grid"></div>
    </div>`;
}

function _tsShareRing(usage, abbr, stats, { live = false } = {}) {
    const tot = (p, k) => +(p[k] || 0) * (p.gp || 0);
    const all = (usage || []).filter(p => (p.gp || 0) >= 1);
    // Il dettaglio del tooltip viene da Sleeper (TD, red zone, primi down):
    // nflverse dà uso ed efficienza ma non i TD né la red zone. Se il nome non
    // aggancia, la fetta resta e il tooltip dice solo quota e volume.
    const extraOf = (p) => {
        const pos = (p.pos || '').toUpperCase();
        const n = normName(p.name || '');
        const senzaSuffisso = n.replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '');
        const st = stats?.get?.(`${n}|${pos}`) || (senzaSuffisso !== n ? stats?.get?.(`${senzaSuffisso}|${pos}`) : null);
        if (!st) return null;
        return {
            rec: st.rec ?? 0, recYd: st.recYd ?? 0, recTd: st.recTd ?? 0, rzTgt: st.rzTgt ?? 0,
            recFd: st.raw?.rec_fd ?? 0, drops: st.drops ?? 0,
            rushYd: st.rushYd ?? 0, rushTd: st.rushTd ?? 0, rzAtt: st.raw?.rush_rz_att ?? 0,
            rushFd: st.raw?.rush_fd ?? 0,
        };
    };
    // `rec` esiste solo per l'aria: sono i bersagli presi, valorizzati col
    // catch rate nflverse — la stessa fonte di `v`. Con le ricezioni di Sleeper
    // (che stanno in `x`) il riempimento potrebbe superare il 100%: sono due
    // conteggi diversi degli stessi bersagli.
    const riga = (p, k) => ({
        name: p.name, pos: p.pos, gp: p.gp || 0, v: tot(p, k), x: extraOf(p),
        rec: k === 'tgtPerGame' && p.catchRate != null ? tot(p, k) * p.catchRate : null,
    });
    const branches = [
        { key: 'tgt', label: 'Through the air', unit: 'targets', base: '#4f8cff',
          list: all.filter(p => tot(p, 'tgtPerGame') >= 1).map(p => riga(p, 'tgtPerGame')) },
        { key: 'car', label: 'On the ground', unit: 'carries', base: '#f5a524',
          list: all.filter(p => tot(p, 'carriesPerGame') >= 1).map(p => riga(p, 'carriesPerGame')) },
    ].map(b => {
        const list = b.list.sort((x, y) => y.v - x.v);
        const team = list.reduce((t, x) => t + x.v, 0);
        const head = list.slice(0, TS_RING_SLICES).filter(x => x.v >= 3);
        const restV = list.slice(head.length).reduce((t, x) => t + x.v, 0);
        const somma = (rows) => rows.reduce((a, r) => {
            if (!r.x) return a;
            for (const k of ['rec', 'recYd', 'recTd', 'rzTgt', 'recFd', 'drops', 'rushYd', 'rushTd', 'rzAtt', 'rushFd']) a[k] += r.x[k] || 0;
            return a;
        }, { rec: 0, recYd: 0, recTd: 0, rzTgt: 0, recFd: 0, drops: 0, rushYd: 0, rushTd: 0, rzAtt: 0, rushFd: 0 });
        const teamX = somma(list);
        const coda = list.slice(head.length);
        const conCr = (rows) => rows.map(r => ({ ...r, cr: _tsCr([r]) }));
        const slices = (restV / (team || 1)) >= 0.01
            ? [...conCr(head), { name: `Others (${coda.length})`, pos: '', v: restV, rest: true, x: somma(coda), cr: _tsCr(coda) }]
            : conCr(head);
        return { ...b, list, team, teamX, slices };
    }).filter(b => b.team > 0);
    if (branches.length < 1) return '';

    const grand = branches.reduce((t, b) => t + b.team, 0);
    const W = 700, H = 440, cx = 350, cy = 218;
    const rings = branches.length > 1 ? { in: [54, 80], out: [84, 116] } : { in: null, out: [58, 116] };

    /* ── Terza corona: il lavoro vicino alla linea di meta ──────────────
     * L'angolo è già preso dal volume, quindi il dato nuovo va sul RAGGIO:
     * sopra ogni fetta cresce una barra radiale alta quanto i palloni presi in
     * red zone, e sulla punta il numero di TD. Così il confronto è dentro lo
     * stesso spicchio — chi ha una fetta grande e una barra corta muove palloni
     * lontano dalla end zone, chi ha il contrario è l'uomo da goal line.
     *
     * La scala della barra è UNA SOLA per tutto l'anello (il massimo fra aria e
     * terra): i palloni in red zone sono palloni, e due scale separate avrebbero
     * fatto sembrare il terzo ricevitore pari al portatore titolare.
     */
    const RZ_BASE = 121, RZ_MAX = 34;
    const rzOf = (sl, key) => sl.x ? (key === 'tgt' ? sl.x.rzTgt : sl.x.rzAtt) || 0 : 0;
    const tdOf = (sl, key) => sl.x ? (key === 'tgt' ? sl.x.recTd : sl.x.rushTd) || 0 : 0;
    const rzMax = Math.max(...branches.flatMap(b => b.slices.map(sl => rzOf(sl, b.key))), 0);

    const parts = [], labels = [];
    let angle = 0;
    for (const b of branches) {
        const sweep = b.team / grand * 360;
        if (rings.in) {
            const tx = b.teamX;
            const bandTip = [`${b.label}: ${fmt0(b.team)} ${b.unit} (${Math.round(b.team / grand * 100)}% of the touches)`,
                b.key === 'tgt'
                    ? `${fmt0(tx.rec)} catches · ${fmt0(tx.recYd)} yd · ${fmt0(tx.recTd)} TD${tx.rzTgt ? ` · ${fmt0(tx.rzTgt)} red zone targets` : ''}`
                    : `${fmt0(tx.rushYd)} yd · ${fmt0(tx.rushTd)} TD${tx.rzAtt ? ` · ${fmt0(tx.rzAtt)} red zone carries` : ''}`,
            ].join('\n');
            parts.push(donutSeg(cx, cy, rings.in[0], rings.in[1], angle, angle + sweep, `ts-ring-band ts-ring-band--${b.key}`, bandTip));
            // etichetta dentro la fascia, come nell'anello di Projections
            const pIn = donutPoint(cx, cy, (rings.in[0] + rings.in[1]) / 2, angle + sweep / 2);
            labels.push(`<text x="${pIn.x.toFixed(1)}" y="${(pIn.y - 2).toFixed(1)}" class="ts-ring-band-lbl" text-anchor="middle">${b.key === 'tgt' ? 'AIR' : 'GROUND'}</text>
                <text x="${pIn.x.toFixed(1)}" y="${(pIn.y + 11).toFixed(1)}" class="ts-ring-band-val" text-anchor="middle">${fmt0(b.team)}</text>`);
        }
        let a = angle;
        b.slices.forEach((sl, i) => {
            const sw = sl.v / grand * 360;
            const share = sl.v / b.team;
            // la fetta più grossa è la più piena: l'ordine si legge dal colore
            // anche quando due spicchi sono quasi uguali
            const op = sl.rest ? 0.22 : (0.95 - i * 0.09);
            const tip = _tsSliceTip(sl, b, share);
            // I pezzi di UNA fetta (fondo, riempimento del catch rate, barra
            // red zone) vanno raccolti e chiusi insieme: quando si stacca al
            // passaggio del mouse si deve muovere tutta, non a strati.
            const pezzi = [];
            const fetta = (rIn, rOut, o) => pezzi.push(
                donutSeg(cx, cy, rIn, rOut, a, a + sw, 'ts-ring-sl', tip)
                    .replace('<path ', `<path fill="${b.base}" fill-opacity="${o.toFixed(2)}" `));
            /* Il catch rate è un RIEMPIMENTO, non un numero: la corona intera
             * sono i bersagli, la parte piena — dal bordo interno verso fuori —
             * è quanto ne ha preso. È il gesto della barra del Live
             * (live-uso-fill / live-uso-done) piegato sul raggio, ed è l'unico
             * posto rimasto: l'angolo lo tiene già il volume. Il gradino fra
             * due spicchi vicini È il confronto fra due paia di mani.
             * Le portate non hanno riempimento parziale e non è una mancanza:
             * un pallone consegnato arriva sempre, quindi la metà a terra è
             * piena per costruzione e le due metà si leggono con la stessa
             * regola. */
            const rFill = sl.cr != null ? rings.out[0] + sl.cr * (rings.out[1] - rings.out[0]) : null;
            if (rFill != null) {
                fetta(rings.out[0], rings.out[1], op * 0.3);
                if (rFill - rings.out[0] > 0.6) fetta(rings.out[0], rFill, op);
            } else {
                fetta(rings.out[0], rings.out[1], op);
            }
            const rz = rzOf(sl, b.key), td = tdOf(sl, b.key);
            if (rzMax > 0 && rz > 0) {
                const h = Math.max(3, (rz / rzMax) * RZ_MAX);
                // un filo di margine fra una barra e l'altra, così due spicchi
                // contigui non si leggono come un blocco unico
                const gap = Math.min(0.6, sw * 0.08);
                pezzi.push(donutSeg(cx, cy, RZ_BASE, RZ_BASE + h, a + gap, a + sw - gap, 'ts-ring-rz',
                    `${esc(sl.rest ? sl.name : _tsLast(sl.name))} — ${_tsU(rz, b.key === 'tgt' ? 'targets' : 'carries')} in the red zone${b.teamX ? ` (${Math.round(rz / ((b.key === 'tgt' ? b.teamX.rzTgt : b.teamX.rzAtt) || rz) * 100)}% of the team's)` : ''}${td ? ` · ${td} TD` : ''}`)
                    .replace('<path ', `<path fill="${b.base}" fill-opacity="0.95" `));
            }
            parts.push(_tsSliceGroup(pezzi, { sl, b, share, rz, td, cx, cy, a, sw, live }));
            if (td > 0 && sw >= 9) {
                const pTd = donutPoint(cx, cy, RZ_BASE + (rzMax > 0 && rz > 0 ? Math.max(3, (rz / rzMax) * RZ_MAX) : 0) + 9, a + sw / 2);
                labels.push(`<text x="${pTd.x.toFixed(1)}" y="${(pTd.y + 3.5).toFixed(1)}" class="ts-ring-td" text-anchor="middle">${td}<title>${esc(sl.rest ? sl.name : _tsLast(sl.name))} — ${td} ${b.key === 'tgt' ? 'receiving' : 'rushing'} TD</title></text>`);
            }
            if (sw >= 15) {
                labels.push(donutLabel(cx, cy, RZ_BASE + RZ_MAX + (live ? 17 : 28), a + sw / 2,
                    esc(sl.rest ? 'Others' : _tsLast(sl.name)), `${Math.round(share * 100)}%`, 'ts-ring-lbl', 'ts-ring-lbl-val'));
            }
            a += sw;
        });
        angle += sweep;
    }

    // al centro la divisione aria/terra: è la stessa domanda dell'anello
    // interno, scritta in chiaro per chi non vuole stimare un angolo
    const ROW = 38;
    const top = cy - ((branches.length - 1) * ROW) / 2;
    const centre = branches.map((b, i) => {
        const y = top + i * ROW;
        return `<text x="${cx}" y="${y.toFixed(1)}" class="ts-ring-num" text-anchor="middle">${Math.round(b.team / grand * 100)}%<title>${fmt0(b.team)} ${b.unit} out of ${fmt0(grand)} touches</title></text>
            <text x="${cx}" y="${(y + 13).toFixed(1)}" class="ts-ring-lbl2" text-anchor="middle"><tspan class="ts-ring-dot" fill="${b.base}">●</tspan> ${b.unit}</text>`;
    }).join('');

    const legend = branches.map(b => b.slices.map((sl, i) => {
        const op = sl.rest ? 0.22 : (0.95 - i * 0.09);
        return `<span class="ts-leg"><i style="background:${b.base};opacity:${op.toFixed(2)}"></i>${esc(sl.rest ? sl.name : _tsLast(sl.name))} <b>${Math.round(sl.v / b.team * 100)}%</b></span>`;
    }).join('')).join('<span class="ts-leg-sep"></span>');

    // In Home l'anello e' piu' grande (bordi vuoti tagliati) e al posto della legenda c'e' la tabella:
    // stessi colori, coi numeri che prima si vedevano solo passando sulla fetta.
    const tabella = () => branches.map(b => {
        const aria = b.key === 'tgt', n = (sl, k) => sl.x ? fmt0(sl.x[k] || 0) : '–';
        return `<table class="ts-ring-tab"><thead><tr><th>${b.label}<small>${fmt0(b.team)} ${b.unit}</small></th><th>Share</th><th>${aria ? 'Tgt' : 'Car'}</th>${aria ? '<th>Caught</th>' : ''}<th>Yds</th><th>TD</th></tr></thead><tbody>${b.slices.map((sl, i) => `<tr data-fetta="${aria ? 'air' : 'ground'}|${esc(sl.name)}"><th scope="row"><i style="background:${b.base};opacity:${(sl.rest ? 0.22 : 0.95 - i * 0.09).toFixed(2)}"></i>${esc(sl.name)}</th><td><b>${Math.round(sl.v / b.team * 100)}%</b></td><td>${fmt0(sl.v)}</td>${aria ? `<td>${sl.cr != null ? `${Math.round(sl.cr * 100)}%` : '–'}</td>` : ''}<td>${n(sl, aria ? 'recYd' : 'rushYd')}</td><td>${n(sl, aria ? 'recTd' : 'rushTd')}</td></tr>`).join('')}</tbody></table>`;
    }).join('');

    return `<div class="ts-chart ts-ring-wrap${live ? ' ts-ring--live' : ''}">
        ${live ? '<div class="ts-ring-disegno">' : ''}<svg viewBox="${live ? `110 22 472 392` : `0 0 ${W} ${H}`}" class="ts-svg" role="img" aria-label="Share of the team's targets and carries by player">
            ${parts.join('')}${labels.join('')}${centre}
        </svg>
        ${live ? `${_tsRingCard()}</div><div class="ts-ring-tabelle">${tabella()}</div>` : ''}
        <div class="ts-ring-key">
            <span class="ts-ring-key-item"><i class="ts-ring-key-rz"></i>outer bar = touches in the red zone${rzMax > 0 ? ` (tallest = ${fmt0(rzMax)})` : ''}</span>
            <span class="ts-ring-key-item"><i class="ts-ring-key-td">7</i>number on the tip = touchdowns</span>
            <span class="ts-ring-key-item"><i class="ts-ring-key-catch"></i>how full an air slice is = share of his targets he caught</span>
        </div>
        ${live ? '' : `<div class="ts-legend ts-ring-legend">${legend}</div>`}
    </div>`;
}

// Valore + rank di una metrica per una stagione (team_stats o advanced).
function _statCell(season, m, side) {
    if (m.adv) return { v: season.adv?.[m.adv], rank: season.advRank?.[m.advRank] };
    return { v: season[side]?.[m.k], rank: season.ranks?.[side]?.[m.k] };
}
const _rankClass = (r) => r == null ? '' : r <= 10 ? 'ts-good-t' : r >= 23 ? 'ts-bad-t' : 'ts-mid-t';

/**
 * ANALISI · Andamento negli anni. Heatmap storiche (attacco/difesa, colore =
 * rank NFL per stagione), sparkline delle metriche chiave e due scatter: il
 * "viaggio" Attacco×Difesa e stile×efficienza (pass rate × EPA), collegati in
 * ordine cronologico. Sostituisce Traiettoria e Fattori.
 */
/**
 * Bump chart: posizione NFL (1ª in alto = migliore) di attacco (rank punti
 * fatti) e difesa (rank punti subiti) stagione per stagione. Due linee che si
 * incrociano quando la squadra cambia pelle. Dati già in statTrend (ranks).
 */
/**
 * Rango offesa/difesa stagione per stagione.
 *
 * `h` esiste per il riassunto della tab Home: là il grafico è UNA delle cose
 * in pagina, non la pagina, e a 300 unità di viewBox — che il CSS scala sulla
 * larghezza della card — si mangiava 390px dei 718 del riquadro. Si abbassa il
 * viewBox e non l'altezza in CSS: le scritte sono in unità SVG e scalano col
 * fattore della larghezza, che non cambia — quindi restano della stessa misura
 * di prima invece di schiacciarsi. La scala verticale resta 1-32 piena, così un
 * grafico compatto e uno intero si leggono con lo stesso righello.
 */
function _bumpChart(seasons, { h = 300 } = {}) {
    const rows = seasons.map(s => ({ year: s.year, off: s.ranks?.offense?.ppg ?? null, def: s.ranks?.defense?.papg ?? null }))
        .filter(r => r.off != null || r.def != null);
    if (rows.length < 3) return '';
    const W = 440, H = h, m = { l: 34, r: 64, t: 20, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b, n = rows.length;
    const xAt = i => m.l + (n > 1 ? i / (n - 1) : 0.5) * pw;
    const yAt = rank => m.t + (rank - 1) / 31 * ph; // 1ª → alto, 32ª → basso
    const grid = [1, 8, 16, 24, 32].map(r => `
        <line x1="${m.l}" y1="${yAt(r).toFixed(1)}" x2="${(m.l + pw).toFixed(1)}" y2="${yAt(r).toFixed(1)}" class="an-gridline"/>
        <text x="${(m.l - 6).toFixed(1)}" y="${(yAt(r) + 3).toFixed(1)}" class="an-tick" text-anchor="end">${r}</text>`).join('');
    const xticks = rows.map((r, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" class="an-tick" text-anchor="middle">${String(r.year).slice(2)}</text>`).join('');
    const lineFor = (key, color, label) => {
        const pts = rows.map((r, i) => r[key] != null ? { i, rank: r[key], year: r.year } : null).filter(Boolean);
        if (pts.length < 2) return '';
        const poly = pts.map(p => `${xAt(p.i).toFixed(1)},${yAt(p.rank).toFixed(1)}`).join(' ');
        const dots = pts.map(p => `<circle cx="${xAt(p.i).toFixed(1)}" cy="${yAt(p.rank).toFixed(1)}" r="3.4" fill="${color}" stroke="#000" stroke-width="1"><title>${p.year} · ${label} ${ord(p.rank)}</title></circle>`).join('');
        const last = pts[pts.length - 1];
        const endLbl = `<text x="${(xAt(last.i) + 7).toFixed(1)}" y="${(yAt(last.rank) + 3).toFixed(1)}" class="ts-bump-endlbl" fill="${color}">${label}</text>`;
        return `<polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>${dots}${endLbl}`;
    };
    // callout NYT: lo scarto di rango più grande tra due stagioni (offense o defense)
    let swing = null;
    [['off', '#4f8cff'], ['def', '#f0b429']].forEach(([key, col]) => {
        const pts = rows.map((r, i) => r[key] != null ? { i, rank: r[key] } : null).filter(Boolean);
        for (let k = 1; k < pts.length; k++) {
            const d = pts[k - 1].rank - pts[k].rank; // >0 = migliorato (rango sceso)
            if (!swing || Math.abs(d) > Math.abs(swing.d)) swing = { col, i0: pts[k - 1].i, i1: pts[k].i, r0: pts[k - 1].rank, r1: pts[k].rank, d };
        }
    });
    const swingSvg = (swing && Math.abs(swing.d) >= 6) ? (() => {
        const x0 = xAt(swing.i0), y0 = yAt(swing.r0), x1 = xAt(swing.i1), y1 = yAt(swing.r1);
        return `<polyline points="${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="${swing.col}" stroke-width="5" opacity="0.28" stroke-linecap="round"/>
        <text x="${((x0 + x1) / 2).toFixed(1)}" y="${(Math.min(y0, y1) - 7).toFixed(1)}" class="ts-bump-swing" text-anchor="middle" fill="${swing.col}">${swing.d > 0 ? '+' : ''}${swing.d} spots</text>`;
    })() : '';
    return `<div class="ts-chart"><svg viewBox="0 0 ${W} ${H}" class="ts-svg ts-bump-svg" role="img" aria-label="Offense vs defense rank over the years">
        ${grid}${xticks}
        <text x="${m.l}" y="12" class="an-tick" text-anchor="start">1st = best ↑</text>
        ${swingSvg}${lineFor('off', '#4f8cff', 'Offense')}${lineFor('def', '#f0b429', 'Defense')}
    </svg></div>`;
}

/* ─── Flip card di giornata ──────────────────────────────────────────────
 *
 * La scheda che le squadre stampano il giorno della partita: i due
 * schieramenti riga per riga, gli specialisti, la rosa numerica con la
 * practice squad, gli arbitri. Una per giornata, e si sceglie dalla barra
 * delle settimane in testa al blocco. La giornata aperta per prima è la
 * prossima da giocare, quindi la sezione avanza da sola ogni settimana.
 *
 * Due modi, gestiti dal modulo dati (vedi nfl-flip-card.js): la partita in
 * arrivo mostra il depth chart ufficiale ESPN, quella già giocata mostra chi
 * ha davvero giocato quel giorno — ESPN non conserva i depth chart storici, e
 * ristampare quello di oggi sopra una partita di ottobre sarebbe falso. La
 * nota sotto la card dichiara sempre quale dei due si sta guardando.
 */

const FLIP_PANELS = [
    { key: 'offense', label: 'Offense' },
    { key: 'defense', label: 'Defense' },
    { key: 'special', label: 'Specialists' },
];

let _flipState = null; // { abbr, season, games, sel, caricato, gettone }

/** Filetto della fascia: il colore primario, o il secondario quando il primario
 *  è quasi nero (Pittsburgh #000000, Las Vegas #000000) — su una fascia scura
 *  quel filetto non si vedrebbe, ed è l'unico segno di squadra della riga. */
function flipTeamColor(identity) {
    const hex = identity?.color || '';
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return identity?.color2 || '#888';
    const n = parseInt(m[1], 16);
    const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    return lum < 0.12 ? (identity.color2 || '#888') : hex;
}

/** Voci di calendario buone per una card: una partita vera, con id evento. */
function flipGames(live) {
    return (live?.fullSchedule || [])
        .filter(g => g.eventId && g.opp && g.homeAway)
        .sort((a, b) => (a.seasonType - b.seasonType) || ((a.weekNum ?? 0) - (b.weekNum ?? 0)));
}

/** La giornata da aprire per prima: la prossima da giocare, o l'ultima giocata.
 *  È questo che fa avanzare la sezione ogni settimana, senza interventi. */
function flipDefaultIndex(games) {
    const i = games.findIndex(g => !g.completed);
    return i === -1 ? Math.max(0, games.length - 1) : i;
}

/** Etichetta corta della giornata sulla pillola (P1 preseason, 12 regular, WC/DIV/CC/SB playoff). */
function flipWeekLabel(g) {
    if (g.seasonType === 1) return `P${g.weekNum ?? ''}`;
    if (g.seasonType === 3) return ({ 1: 'WC', 2: 'DIV', 3: 'CC', 5: 'SB' })[g.weekNum] || `PO${g.weekNum ?? ''}`;
    return String(g.weekNum ?? '');
}

/** Sigla dell'infortunio per il pallino accanto al nome (O/Q/D/IR). */
const flipInjTag = (s) => {
    const t = String(s || '');
    if (/injur|^ir$|reserve/i.test(t)) return 'IR';
    if (/^out/i.test(t)) return 'O';
    if (/doubt/i.test(t)) return 'D';
    if (/question/i.test(t)) return 'Q';
    if (/pup|non.?football/i.test(t)) return 'P';
    return '!';
};

/** Barra delle giornate + contenitore della card (che si riempie a richiesta). */
function flipCardTab(ctx) {
    const games = flipGames(ctx.live);
    if (!games.length) {
        return `
    <section class="pm-block pp-block nh-cap">
        ${testa('Flip card', 'No schedule, no card.')}
        <p class="pm-note">No ESPN schedule for this season: the game-day flip card needs the event list to know which games exist.</p>
    </section>`;
    }
    const sel = flipDefaultIndex(games);
    const pills = games.map((g, i) => `
        <button type="button" class="fc-week${i === sel ? ' is-active' : ''}" data-i="${i}" role="tab"
                aria-selected="${i === sel ? 'true' : 'false'}"
                title="${esc(g.weekText || '')}${g.date ? ` · ${new Date(g.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}">
            <b>${esc(flipWeekLabel(g))}</b>
            <span>${g.homeAway === 'away' ? '@' : 'vs'} ${esc(g.opp)}</span>
        </button>`).join('');
    return `
    <section class="pm-block pp-block fc-block nh-cap">
        ${testa('Flip card', 'Both sides on one sheet, week by week.')}
        <div class="fc-weeks" role="tablist" aria-label="Game week">${pills}</div>
        <div id="nfl-flip-body"><div class="loading-state"><div class="spinner"></div></div></div>
    </section>`;
}

/** Una riga del pannello: lo slot a sinistra, titolare e riserve in fila. */
function flipRow(row, mode) {
    const players = row.players.map((p, i) => {
        const titolare = mode === 'played' ? !!p.starter : i === 0;
        const cls = ['fc-p', titolare ? 'fc-p--s' : '', p.rookie ? 'fc-p--rk' : '', p.practice ? 'fc-p--ps' : '', p.inactive ? 'fc-p--out' : ''].filter(Boolean).join(' ');
        const inj = p.injury ? `<i class="fc-inj" title="${esc(p.injury)}">${esc(flipInjTag(p.injury))}</i>` : '';
        const tit = p.inactive ? ' title="Did not dress for this game"' : '';
        return `<span class="${cls}"${tit}>${p.jersey != null ? `<b>${p.jersey}</b> ` : ''}${esc(p.name)}${inj}</span>`;
    }).join('');
    return `<div class="fc-row"><span class="fc-pos">${esc(row.pos || '')}</span><span class="fc-names">${players}</span></div>`;
}

/** I tre pannelli di una squadra (attacco, difesa, specialisti). */
function flipTeamPanels(lato, mode) {
    const id = getTeamIdentity(lato.abbr);
    return FLIP_PANELS.map(({ key, label }) => {
        const rows = (lato.units?.[key] || []);
        if (!rows.length) return '';
        return `
        <div class="fc-panel">
            <h3 class="fc-panel-title" style="--fc-team:${flipTeamColor(id)}">
                <img src="${teamLogo(lato.abbr)}" alt=""><span>${esc(id?.name || lato.abbr)} ${label}</span>
            </h3>
            <div class="fc-rows">${rows.map(r => flipRow(r, mode)).join('')}</div>
        </div>`;
    }).join('');
}

/** Tabella numerica: la faccia posteriore della card stampata. */
function flipRosterTable(list, mode) {
    if (!list?.length) return '';
    const yr = (p) => (p.exp == null ? '—' : p.exp === 0 ? 'R' : String(p.exp));
    const rows = list.map(p => {
        const cls = ['', p.rookie ? 'fc-p--rk' : '', p.practice ? 'fc-p--ps' : ''].filter(Boolean).join(' ');
        const mark = mode === 'played' && p.starter ? '<i class="fc-star" title="Started this game">●</i>' : '';
        return `<tr>
            <td class="pm-td-strong">${p.jersey ?? '—'}</td>
            <td><span class="${cls}">${esc(p.name || '—')}</span>${mark}</td>
            <td>${esc(p.pos || '—')}</td>
            <td>${esc(p.ht || '—')}</td>
            <td>${p.wt ?? '—'}</td>
            <td>${p.age ?? '—'}</td>
            <td>${yr(p)}</td>
            <td>${esc(p.college || '—')}</td>
        </tr>`;
    }).join('');
    return `
        <div class="pm-table-wrap pp-scroll">
            <table class="pm-table pp-table pp-table--compact">
                <thead><tr><th>#</th><th>Name</th><th>Pos</th><th>Ht</th><th>Wt</th><th>Age</th><th>Yr</th><th>College</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
}

/** Rose numeriche di una squadra: la prima lista aperta, le altre chiuse. */
function flipRosterLists(lato, mode) {
    const id = getTeamIdentity(lato.abbr);
    const gruppi = mode === 'played'
        ? [{ list: lato.roster, label: 'Active for this game' }, { list: lato.inactives, label: 'Inactives' }]
        : [{ list: lato.roster, label: 'Active roster' }, { list: lato.practice, label: 'Practice squad' }, { list: lato.reserve, label: 'Reserve / out' }];
    const blocchi = gruppi.filter(g => g.list?.length).map((g, i) => `
        <details class="fc-rlist"${i === 0 ? ' open' : ''}>
            <summary>${esc(g.label)} (${g.list.length})</summary>
            ${flipRosterTable(g.list, mode)}
        </details>`).join('');
    if (!blocchi) return '';
    return `<div class="fc-panel">
        <h3 class="fc-panel-title" style="--fc-team:${flipTeamColor(id)}">
            <img src="${teamLogo(lato.abbr)}" alt=""><span>${esc(id?.name || lato.abbr)} roster</span>
        </h3>
        ${blocchi}
    </div>`;
}

/** Intestazione: le due squadre, l'orario, lo stadio, e il punteggio se c'è. */
function flipHeader(card, mia, sua) {
    const squadra = (lato) => {
        const id = getTeamIdentity(lato.abbr);
        return `<div class="fc-ht">
            <img src="${teamLogo(lato.abbr)}" alt="">
            <div>
                <b>${esc(id?.name || lato.abbr)}</b>
                <small>${[lato.record, lato.coach].filter(Boolean).map(esc).join(' · ')}</small>
            </div>
            ${lato.score != null ? `<span class="fc-score">${esc(String(lato.score))}</span>` : ''}
        </div>`;
    };
    const d = card.date ? new Date(card.date) : null;
    const quando = d
        ? `${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
        : '';
    const dove = [card.venue, card.city].filter(Boolean).join(' · ');
    return `
    <button type="button" class="fc-head" data-fc-open aria-label="Open the printed flip card, full screen">
        ${squadra(mia)}
        <div class="fc-head-mid">
            <span class="fc-at">${mia === card.home ? 'vs' : '@'}</span>
            <b>${esc(card.week || '')}</b>
            ${quando ? `<span>${esc(quando)}</span>` : ''}
            ${dove ? `<span>${esc(dove)}</span>` : ''}
            <span>${[card.status, card.broadcast, card.attendance ? `${card.attendance.toLocaleString('en-US')} att.` : ''].filter(Boolean).map(esc).join(' · ')}</span>
        </div>
        ${squadra(sua)}
        <span class="fc-head-hint">⛶ Full screen</span>
    </button>`;
}

/** Arbitri della gara: ESPN li pubblica dal giorno della partita, non prima. */
function flipOfficials(card) {
    if (!card.officials?.length) return '';
    return `
    <div class="fc-officials">
        <h3 class="sn-sotto">Today's officials</h3>
        <ul>${card.officials.map(o => `<li><span>${esc(o.role || '')}</span><b>${esc(o.name)}</b></li>`).join('')}</ul>
    </div>`;
}

/** La card intera. `abbr` è la squadra della pagina: va nella colonna sinistra. */
function flipCardHtml(card, abbr) {
    if (!card) {
        return `<p class="pm-note">ESPN has no depth chart or game roster for this game yet. The flip card appears as soon as one of the two exists.</p>`;
    }
    const giocata = card.mode === 'played';
    const mia = card.home.abbr === abbr ? card.home : card.away;
    const sua = mia === card.home ? card.away : card.home;
    const nota = giocata && card.depthDay
        ? `Already played: the three panels are the <b>official ESPN depth chart as it stood on game day</b> (snapshot of ${esc(new Date(card.depthDay).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}, archived by nflverse) — slot by slot, backups in depth order. On top of it, the game roster: <b>bold</b> is who actually started, <s>struck through</s> who did not dress. A starter the morning chart did not list is added at the end of his position's row. Officials, venue and attendance are the real ones from that game.`
        : giocata
        ? `Already played: ESPN does not keep historical depth charts, so this card is rebuilt from <b>who actually dressed and started that day</b> — the actives grouped by position with the 22 starters in bold, and the inactives in their own list. Officials, venue and attendance are the real ones from that game. Names and measurements come from today's ESPN roster where the player is still on it, otherwise from the nflverse roster of that season matched by jersey number — age is only in the first source, so on older cards that column is often empty.`
        : `Upcoming game: the three panels are the <b>official ESPN depth chart</b> of the two teams — starter in bold, then the backups in order, which is what the printed flip card carries. It is a live snapshot and it moves during the week. Officials appear only on game day: before that the league has not published them.`;
    return `
    <div class="fc-card fc-card--${card.mode}">
        ${flipHeader(card, mia, sua)}
        <div class="fc-legend">
            <span class="fc-p fc-p--s"><b>#</b> ${giocata ? 'started this game' : 'starter'}</span>
            <span class="fc-p fc-p--rk">rookie</span>
            ${giocata ? (card.depthDay ? '<span class="fc-p fc-p--out">did not dress</span>' : '') : '<span class="fc-p fc-p--ps">practice squad</span><span class="fc-p"><i class="fc-inj">O</i> injury status</span>'}
        </div>
        <div class="fc-grid">
            <div class="fc-col">${flipTeamPanels(mia, card.mode)}</div>
            <div class="fc-col">${flipTeamPanels(sua, card.mode)}</div>
        </div>
        <div class="fc-grid">
            <div class="fc-col">${flipRosterLists(mia, card.mode)}</div>
            <div class="fc-col">${flipRosterLists(sua, card.mode)}</div>
        </div>
        ${flipOfficials(card)}
        <p class="pm-note">${nota}</p>
    </div>`;
}

/**
 * Carica la card della giornata `i` dentro la tab.
 *
 * Risolve `#nfl-flip` dal `section` a ogni chiamata invece di tenerselo in una
 * chiusura: il contenitore viene ricreato a ogni render (cambio squadra) e il
 * suo contenuto a ogni cambio stagione, e un riferimento vecchio scriverebbe
 * dentro un nodo staccato dal documento — cioè la card non comparirebbe più.
 */
async function flipLoad(section, i) {
    const st = _flipState;
    const blocco = section.querySelector('#nfl-flip');
    if (!st?.games?.length || !blocco) return;
    st.sel = i;
    st.caricato = true;
    blocco.querySelectorAll('.fc-week').forEach(b => {
        const on = +b.dataset.i === i;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    // la striscia parte dalla preseason: la giornata scelta si porta in vista
    const striscia = blocco.querySelector('.fc-weeks'), scelta = striscia?.querySelector('.is-active');
    if (scelta) striscia.scrollLeft += scelta.getBoundingClientRect().left - striscia.getBoundingClientRect().left - (striscia.clientWidth - scelta.offsetWidth) / 2;
    const corpo = blocco.querySelector('#nfl-flip-body');
    if (!corpo) return;
    corpo.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
    const g = st.games[i];
    const mio = st.abbr;
    const gettone = ++st.gettone;
    // Import DINAMICO, non in testa al file: il 2026-09-27 il modulo e'
    // arrivato importato ma non committato, e un import statico mancante fa
    // cadere l'intero grafo dei moduli — app.js non partiva e tutto il sito
    // restava su "Loading...". Cosi' al massimo si spegne questa tab.
    let modulo = null;
    try { modulo = await import('../data/nfl-flip-card.js?v=18'); } catch { modulo = null; }
    const card = modulo ? await modulo.getFlipCard({
        eventId: g.eventId,
        homeAbbr: g.homeAway === 'home' ? mio : g.opp,
        awayAbbr: g.homeAway === 'home' ? g.opp : mio,
        completed: g.completed,
        season: st.season,
        weekText: g.weekText, weekNum: g.weekNum, seasonType: g.seasonType, date: g.date,
    }).catch(() => null) : null;
    // Stato sostituito (altra squadra, altra stagione) o pillola più nuova: si scarta.
    if (_flipState !== st || gettone !== st.gettone) return;
    st.card = card;
    const dopo = section.querySelector('#nfl-flip #nfl-flip-body');
    if (!dopo) return;
    dopo.innerHTML = modulo
        ? flipCardHtml(card, mio)
        : '<p class="pm-note">The flip card is not available right now.</p>';
}

/**
 * Barra delle giornate: stato e ascoltatori.
 *
 * Lo stato vive nel modulo e non in una chiusura perché il cambio stagione
 * ridisegna `#nfl-flip` e ri-chiama questa funzione. I due ascoltatori hanno
 * guardie DIVERSE: il click sta sul contenitore, che sopravvive al cambio
 * stagione (`set('#nfl-flip', …)` ne sostituisce solo il contenuto), mentre
 * quello sul cambio tab sta su `#nfl-team-page`, che sopravvive anche al
 * passaggio da una squadra all'altra — senza la sua guardia se ne
 * accumulerebbe uno per visita, tutti agganciati a contenitori ormai
 * staccati, e la card smetterebbe di comparire dalla seconda squadra in poi.
 */
function bindFlipCard(section, ctx) {
    const blocco = section.querySelector('#nfl-flip');
    if (!blocco) return;
    const games = flipGames(ctx.live);
    _flipState = { abbr: ctx.abbr, season: ctx.year, games, sel: flipDefaultIndex(games), caricato: false, gettone: 0 };
    if (!games.length) return;

    if (!blocco.dataset.flipBound) {
        blocco.dataset.flipBound = '1';
        blocco.addEventListener('click', (e) => {
            const b = e.target.closest('.fc-week');
            if (b) { flipLoad(section, +b.dataset.i); return; }
            const openBtn = e.target.closest('[data-fc-open]');
            if (openBtn && _flipState?.card) {
                // Import dinamico, stessa ragione del modulo dati (vedi sopra):
                // la vista stampa non deve poter spegnere il resto della pagina.
                import('../ui/flip-card-print.js?v=119').then(m => m.openFlipPrint(_flipState.card, _flipState.abbr)).catch(() => {});
            }
        });
    }
    if (!section.dataset.flipNavBound) {
        section.dataset.flipNavBound = '1';
        // Caricamento PIGRO: una card costa cinque-sette chiamate ESPN e non
        // deve pesare sull'apertura della pagina, che ne fa già una ventina.
        section.addEventListener('nfl-sec', (e) => {
            if (e.detail === 'flip' && _flipState && !_flipState.caricato) flipLoad(section, _flipState.sel);
        });
    }
    // Cambio stagione con la tab già aperta: si ricarica subito.
    if (!section.querySelector('.nfl-sec[data-secid="flip"]')?.hidden) flipLoad(section, _flipState.sel);
}

/** Rosa completa (tutti i giocatori con statistiche) da nflverse (teamRoster).
 *  Nel tab dedicato Roster la tabella è aperta di default. */
/**
 * Rosa divisa per lista, invece della tabella unica di prima: elencava tutti e
 * 88 i tesserati di fila — attivi, practice squad e tagliati insieme — e per
 * sapere chi gioca davvero domenica bisognava leggere la colonna Status riga
 * per riga. I gruppi sono quelli del campo `list` (vedi ROSTER_LIST_LABELS);
 * gli indisponibili restano in coda, chiusi, perché il loro posto è la tab
 * Injuries, ma toglierli di qui vorrebbe dire che la rosa non è più la rosa.
 */
const ROSTER_GROUPS = [
    { codes: ['ACT'], label: 'Active roster', open: true },
    { codes: ['PS'], label: 'Practice squad', open: false },
    { codes: ['CUT'], label: 'Released', open: false },
    { codes: ['IR', 'PUP', 'NFI', 'SUSP', 'COV', 'DNR', 'RES', 'EXE', 'INA', 'RET'], label: 'Unavailable (IR, PUP, …)', open: false },
];

/** Roster, Depth Chart e liste di Injuries: stessi dati, e la stessa finestra del giocatore. */
function rosa(section, c) {
    const dati = { abbr: c.abbr, year: +c.year, teamRoster: c.teamRoster, depth: c.live?.depthChart, corrente: +c.year >= currentNflSeason(), gruppiInfortuni: groupInjuryWeeks };
    disegnaRosa(section.querySelector('#nfl-roster'), { ...dati, lista: rosterBlock(c.teamRoster) });
    disegnaDepth(section.querySelector('#nfl-depth'), dati);
    disegnaListe(section.querySelector('#nfl-liste'), { ...dati, mosse: c.live?.transactions, infortuni: c.teamInjuries?.players });
    disegnaLinea(section.querySelector('#nfl-linea'), dati);
    disegnaMosse(section.querySelector('#nfl-transactions'), { ...dati, recenti: c.live?.transactions });
}

function rosterBlock(teamRoster) {
    if (!teamRoster?.players?.length) return '';
    const players = teamRoster.players;
    // Nessun `list` (stagioni vecchie, o roster ESPN di ripiego): si torna alla
    // tabella unica, che senza le liste e' l'unica cosa che ha senso.
    if (!players.some(p => p.list)) {
        return `
    <section class="pm-block pp-block nh-cap">
        ${testa('Roster', `${players.length} players.`)}
        ${rosterTableDetails(teamRoster, `All players (${players.length}) with stats`).replace('<details ', '<details open ')}
    </section>`;
    }

    const blocchi = ROSTER_GROUPS.map(g => {
        const sub = players.filter(p => g.codes.includes(p.list));
        if (!sub.length) return '';
        const html = rosterTableDetails({ ...teamRoster, players: sub }, `${g.label} (${sub.length})`);
        return g.open ? html.replace('<details ', '<details open ') : html;
    }).filter(Boolean).join('');

    const senzaLista = players.filter(p => !p.list).length;
    return `
    <section class="pm-block pp-block nh-cap">
        ${testa('Roster', `${players.length} players, ${players.filter(p => ROSTER_GROUPS[0].codes.includes(p.list)).length} on the active roster.`)}
        <div class="nh-altro">${blocchi}</div>
        <p class="pm-note">${senzaLista ? ` ${senzaLista} player(s) with no list are not shown in any group.` : ''} Reserve lists (IR, PUP, suspensions) are in the Injuries tab.</p>
    </section>`;
}

/** Dettaglio partita (game summary): punteggio, confronto squadre, segnature, info gara, win prob. */
/** Header stile ESPN: logo · nome+record · punteggio ai lati, linescore al centro. */
function gameHeaderHtml(s) {
    const away = s.competitors.find(c => !c.home), home = s.competitors.find(c => c.home);
    if (!away || !home) return '';
    const nQ = Math.max(away.line?.length || 0, home.line?.length || 0);
    const cols = [];
    for (let i = 0; i < nQ; i++) cols.push(i < 4 ? String(i + 1) : (nQ - 4 > 1 ? 'OT' + (i - 3) : 'OT'));
    const teamSide = (t, side) => `
        <div class="pp-gh-team pp-gh-${side}${t.winner ? ' pp-gh-win' : ''}">
            <img class="pp-gh-logo" src="${teamLogo(t.abbr)}" alt="" onerror="this.style.display='none'">
            <div class="pp-gh-meta">
                <b class="pp-gh-name">${esc(t.name || t.abbr)}</b>
                ${t.record ? `<span class="pp-gh-rec">${esc(t.record)}</span>` : ''}
            </div>
            <div class="pp-gh-score">${esc(String(t.score ?? ''))}</div>
        </div>`;
    const lineRow = (t) => `<tr>
        <td class="pp-gh-lt">${esc(t.abbr)}</td>
        ${cols.map((_, i) => `<td>${esc(String(t.line?.[i] ?? ''))}</td>`).join('')}
        <td class="pp-gh-lt-tot">${esc(String(t.score ?? ''))}</td>
    </tr>`;
    const lineTable = nQ ? `
        <table class="pp-gh-line">
            <thead><tr><th></th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}<th>T</th></tr></thead>
            <tbody>${lineRow(away)}${lineRow(home)}</tbody>
        </table>` : '';
    // Info gara (stadio · spettatori · arbitri) sotto il punteggio finale.
    const gi = s.gameInfo || {};
    const info = [
        gi.venue ? `${esc(gi.venue)}${gi.city ? `, ${esc(gi.city)}` : ''}` : '',
        gi.attendance ? `${(+gi.attendance).toLocaleString('en-US')} attendance` : '',
        gi.officials?.length ? `${gi.officials.length} officials` : '',
    ].filter(Boolean).join(' · ');
    return `<div class="pp-gh">
        ${teamSide(away, 'away')}
        <div class="pp-gh-center">${lineTable}${s.status ? `<span class="pp-gh-status">${esc(s.status)}</span>` : ''}</div>
        ${teamSide(home, 'home')}
    </div>${info ? `<p class="pp-gh-info">${info}</p>` : ''}`;
}

/** Game leaders (stile ESPN, tab dedicato): intestazione con le due squadre e,
 *  per ogni categoria (lancio/corsa/ricezione/sack/tackle), foto+ruolo, numero
 *  grande e linea di dettaglio; away a sinistra, categoria al centro, home a destra. */
function gameLeadersHtml(s) {
    if (!s.leaders?.length) return '';
    const away = s.leaders.find(t => !t.home), home = s.leaders.find(t => t.home);
    const aC = s.competitors.find(c => !c.home), hC = s.competitors.find(c => c.home);
    const CATS = ['passingYards', 'rushingYards', 'receivingYards', 'sacks', 'totalTackles'];
    const LBL = {
        passingYards: ['Passing', 'Yards'],
        rushingYards: ['Rushing', 'Yards'],
        receivingYards: ['Receiving', 'Yards'],
        sacks: ['Sacks', ''],
        totalTackles: ['Tackles', ''],
    };
    const map = (t) => Object.fromEntries((t?.cats || []).map(c => [c.key, c]));
    const a = map(away), h = map(home);
    const side = (c, isHome) => {
        if (!c) return `<div class="pp-gl2-side pp-gl2-empty">—</div>`;
        const ph = c.headshot
            ? `<img class="pp-gl2-ph" src="${esc(c.headshot)}" alt="" loading="lazy" onerror="this.classList.add('is-off');this.removeAttribute('src')">`
            : `<span class="pp-gl2-ph is-off"></span>`;
        return `<div class="pp-gl2-side pp-gl2-${isHome ? 'h' : 'a'}">
            <div class="pp-gl2-top">${ph}<b class="pp-gl2-val">${esc(c.value)}</b></div>
            <div class="pp-gl2-name">${esc(c.athlete)}${c.pos ? ` <span class="pp-gl2-pos">${esc(c.pos)}</span>` : ''}</div>
            ${c.detail ? `<div class="pp-gl2-detail">${esc(c.detail)}</div>` : ''}
        </div>`;
    };
    const rows = CATS.filter(k => a[k] || h[k]).map(k => {
        const [l1, l2] = LBL[k];
        return `<div class="pp-gl2-row">
            ${side(a[k], false)}
            <div class="pp-gl2-cat">${esc(l1)}${l2 ? `<br>${esc(l2)}` : ''}</div>
            ${side(h[k], true)}
        </div>`;
    }).join('');
    if (!rows) return '';
    const teamHead = (abbr, isHome) => {
        if (!abbr) return `<div class="pp-gl2-team"></div>`;
        const lg = `<img class="pp-gl2-hlogo" src="${teamLogo(abbr)}" alt="" onerror="this.style.display='none'">`;
        const ab = `<span class="pp-gl2-habbr">${esc(abbr)}</span>`;
        return `<div class="pp-gl2-team pp-gl2-team-${isHome ? 'h' : 'a'}">${isHome ? ab + lg : lg + ab}</div>`;
    };
    const aAbbr = aC?.abbr || away?.abbr || '', hAbbr = hC?.abbr || home?.abbr || '';
    return `
    <section class="pm-block pp-block">
        <span class="mc-kicker">Game leaders</span>
        <div class="pp-gl2-head">
            ${teamHead(aAbbr, false)}
            <div class="pp-gl2-cat"></div>
            ${teamHead(hAbbr, true)}
        </div>
        <div class="pp-gl2">${rows}</div>
    </section>`;
}

/** Box score giocatori stile ESPN: per squadra e categoria, tabella con le stat. */
function boxScoreHtml(s) {
    if (!s.boxPlayers?.length) return '';
    const teamBlock = (t) => {
        const name = s.competitors.find(c => c.abbr === t.abbr)?.name || t.abbr;
        const groups = t.groups.map(g => {
            const head = ['Player', ...g.labels].map(l => `<th>${esc(l)}</th>`).join('');
            const rows = g.athletes.map(a => `<tr>
                <td class="pp-bs-name">${esc(a.name)}${a.jersey ? ` <span class="pp-bs-num">#${esc(a.jersey)}</span>` : ''}${a.pos ? ` <span class="pp-bs-pos">${esc(a.pos)}</span>` : ''}</td>
                ${a.stats.map(v => `<td>${esc(String(v ?? ''))}</td>`).join('')}
            </tr>`).join('');
            const totals = g.totals?.length ? `<tr class="pp-bs-tot"><td>Total</td>${g.totals.map(v => `<td>${esc(String(v ?? ''))}</td>`).join('')}</tr>` : '';
            return `<div class="pp-bs-group">
                <h4 class="pp-bs-gtitle">${esc(g.label)}</h4>
                <div class="pm-table-wrap pp-scroll"><table class="pm-table pp-table pp-bs-table"><thead><tr>${head}</tr></thead><tbody>${rows}${totals}</tbody></table></div>
            </div>`;
        }).join('');
        return `<div class="pp-bs-team"><h3 class="pp-cat-title pp-bs-teamtitle"><img class="pp-bs-teamlogo" src="${teamLogo(t.abbr)}" alt="" onerror="this.style.display='none'">${esc(name)}</h3>${groups}</div>`;
    };
    const away = s.boxPlayers.find(t => !t.home), home = s.boxPlayers.find(t => t.home);
    return `<div class="pp-bs">${[away, home].filter(Boolean).map(teamBlock).join('')}</div>`;
}

/** Valore numerico per la barra proporzionale: primo numero della stringa, con
 *  gestione del tempo di possesso (mm:ss → secondi). "4-25", "4/16", "1/4" → 4. */
function parseStatNum(v) {
    const str = String(v ?? '').trim();
    const t = /^(\d+):(\d{2})$/.exec(str);
    if (t) return +t[1] * 60 + +t[2];
    const m = /-?\d+(?:\.\d+)?/.exec(str);
    return m ? parseFloat(m[0]) : 0;
}

/** Team Stats stile ESPN: header loghi + legenda (ospite tratteggiata / casa
 *  piena col suo colore) e, per ogni voce, valori away|etichetta|home con barra
 *  proporzionale sotto. Sotto restano chip proiezioni/quote e dettaglio squadra. */
function teamStatsPanelHtml(s, boxCats) {
    const away = s.competitors.find(c => !c.home), home = s.competitors.find(c => c.home);
    const awayStats = s.teamStats.find(t => !t.home), homeStats = s.teamStats.find(t => t.home);
    let cmp = '';
    if (awayStats && homeStats) {
        const awayAbbr = awayStats.abbr, homeAbbr = homeStats.abbr;
        const homeCol = getTeamIdentity(homeAbbr)?.color || '#334155';
        const homeByLabel = Object.fromEntries(homeStats.stats.map(x => [x.label, x.value]));
        const legend = `
            <div class="pp-ts-head">
                <div class="pp-ts-lg pp-ts-lg-a">
                    <img class="pp-ts-lglogo" src="${teamLogo(awayAbbr)}" alt="" onerror="this.style.display='none'">
                    <span class="pp-ts-sw pp-ts-sw-hatch"></span>
                    <span class="pp-ts-lgab">${esc(awayAbbr)}</span>
                </div>
                <div class="pp-ts-lg pp-ts-lg-h">
                    <span class="pp-ts-lgab">${esc(homeAbbr)}</span>
                    <span class="pp-ts-sw pp-ts-sw-solid" style="background:${homeCol}"></span>
                    <img class="pp-ts-lglogo" src="${teamLogo(homeAbbr)}" alt="" onerror="this.style.display='none'">
                </div>
            </div>`;
        const rows = awayStats.stats.map(a => {
            const hv = homeByLabel[a.label];
            const an = parseStatNum(a.value), hn = parseStatNum(hv);
            const tot = an + hn;
            const ap = tot > 0 ? (an / tot) * 100 : 50;
            return `
            <div class="pp-ts-row">
                <div class="pp-ts-vals">
                    <b class="pp-ts-a">${esc(a.value)}</b>
                    <span class="pp-ts-lbl">${esc(a.label)}</span>
                    <b class="pp-ts-h">${esc(hv ?? '—')}</b>
                </div>
                <div class="pp-ts-bar">
                    <span class="pp-ts-bar-a" style="width:${ap.toFixed(1)}%"></span>
                    <span class="pp-ts-bar-h" style="width:${(100 - ap).toFixed(1)}%;background:${homeCol}"></span>
                </div>
            </div>`;
        }).join('');
        cmp = `<div class="pp-ts">${legend}${rows}</div>`;
    }
    // Quote/proiezioni ESPN.
    let chipsHtml = '';
    const chips = [];
    if (s.prediction?.homePct != null && away && home) {
        chips.push(factChip(`${Math.round(s.prediction.awayPct)}%`, `proj. ${away.abbr}`));
        chips.push(factChip(`${Math.round(s.prediction.homePct)}%`, `proj. ${home.abbr}`));
    }
    if (s.odds?.details) chips.push(factChip(esc(s.odds.details), s.odds.provider ? esc(s.odds.provider) : 'line'));
    if (s.odds?.overUnder != null) chips.push(factChip(`O/U ${esc(String(s.odds.overUnder))}`, ''));
    const c = chips.filter(Boolean).join('');
    if (c) chipsHtml = `<div class="pp-fact-chips" style="margin:2px 0 16px">${c}</div>`;

    return `${chipsHtml}${cmp}${detailedBoxHtml(boxCats)}`;
}

/** Statistiche dettagliate per-gara della squadra della pagina (per categoria). */
function detailedBoxHtml(cats) {
    if (!cats?.length) return '';
    const nVoci = cats.reduce((n, c) => n + c.stats.length, 0);
    return `
    <details class="pp-recap-ids" style="margin-top:12px">
        <summary>Detailed team game stats (${nVoci} items)</summary>
        <div style="margin-top:8px">${cats.map(c => `
            <div class="pp-statcat">
                <h3 class="pp-cat-title">${esc(c.label)}</h3>
                <div class="pm-table-wrap pp-scroll">
                    <table class="pm-table pp-table"><tbody>${c.stats.map(st => `<tr><td>${esc(st.label)}</td><td class="pm-td-strong">${esc(st.value)}</td></tr>`).join('')}</tbody></table>
                </div>
            </div>`).join('')}</div>
    </details>`;
}

/** Corpo del dettaglio partita: header + menu (Game Center / Box Score / Team Stats). */
function gameBodyHtml(summary, boxCats) {
    if (!summary) return '<p class="pm-note">Detail not available for this game.</p>';
    const gl = gameLeadersHtml(summary);
    const gc = partitaHTML(summary);
    const box = boxScoreHtml(summary);
    const team = teamStatsPanelHtml(summary, boxCats);
    const tab = (id, label, on) => `<button type="button" class="pp-gd-tab${on ? ' is-active' : ''}" data-gd="${id}">${label}</button>`;
    return `${gameHeaderHtml(summary)}
        <nav class="pp-gd-tabs" role="tablist">
            ${tab('gc', 'Game Center', true)}${gl ? tab('gl', 'Game Leaders', false) : ''}${box ? tab('box', 'Box Score', false) : ''}${team.trim() ? tab('team', 'Team Stats', false) : ''}
        </nav>
        <div class="pp-gd-panel" data-gdp="gc">${gc || '<p class="pm-note">No Game Center data.</p>'}</div>
        ${gl ? `<div class="pp-gd-panel" data-gdp="gl" hidden>${gl}</div>` : ''}
        ${box ? `<div class="pp-gd-panel" data-gdp="box" hidden>${box}</div>` : ''}
        ${team.trim() ? `<div class="pp-gd-panel" data-gdp="team" hidden>${team}</div>` : ''}`;
}

/** Le linguette del dettaglio; il Game Center si lega da solo (js/ui/partita-nfl.js). */
function bindGameDetail(root, summary) {
    if (!root) return;
    // Tab menu
    const tabs = [...root.querySelectorAll('.pp-gd-tab')];
    const panels = [...root.querySelectorAll('.pp-gd-panel')];
    tabs.forEach(t => t.addEventListener('click', () => {
        tabs.forEach(x => x.classList.toggle('is-active', x === t));
        panels.forEach(p => { p.hidden = p.dataset.gdp !== t.dataset.gd; });
    }));
    if (summary) legaPartita(root, summary);
}

/**
 * Aggancia le righe del calendario primario ("Schedule and matchups") al
 * dettaglio partita ESPN: ogni riga con un evento ESPN corrispondente (match
 * per numero di settimana) diventa cliccabile e apre il dettaglio sotto.
 * Il calendario è rigenerato a ogni cambio anno, quindi (1) la delega di click
 * sta sul contenitore stabile #nfl-calendar e (2) un MutationObserver ri-annota
 * le righe a ogni ricostruzione.
 */
function bindCalendarGameDetail(section, abbr) {
    const cal = section.querySelector('#nfl-calendar');
    if (!cal) return;

    annotateCalendar(section);
    new MutationObserver(() => annotateCalendar(section)).observe(cal, { childList: true });

    cal.addEventListener('click', (e) => {
        const tr = e.target.closest('tr.pp-game-row');
        if (!tr?.dataset.eventId) return;
        openGameDetail(section, abbr, tr.dataset.eventId, tr);
    });
}

/** Marca le righe del calendario che hanno un evento ESPN, rendendole cliccabili. */
function annotateCalendar(section) {
    const cal = section?.querySelector('#nfl-calendar');
    if (!cal) return;
    const block = [...cal.querySelectorAll('.pm-block')].find(b =>
        b.dataset.calendario || b.querySelector('.nh-testa h2')?.textContent.startsWith('Schedule and matchups'));
    // Il nuovo calendario ESPN ha l'eventId già nell'HTML (tabelle .nfl-cal-baked):
    // niente da annotare per settimana, si ignora.
    const table = block?.querySelector('.pp-table:not(.nfl-cal-baked)');
    if (!table) return;
    table.classList.add('nfl-cal-clickable');
    table.querySelectorAll('tbody tr').forEach(tr => {
        const g = _eventForWeek(_weekNum(tr.querySelector('td')?.textContent));
        if (g) { tr.dataset.eventId = g.eventId; tr.classList.add('pp-game-row'); }
        else { delete tr.dataset.eventId; tr.classList.remove('pp-game-row'); }
    });
}

/**
 * Apre il dettaglio della partita cliccata INLINE nel calendario: inserisce una
 * riga espandibile subito sotto quella cliccata (accordion). Ri-cliccare la
 * stessa riga chiude; cliccarne un'altra sposta il dettaglio. Fetch a richiesta.
 */
async function openGameDetail(section, abbr, eventId, rowEl) {
    const table = rowEl.closest('table');
    if (!table) return;
    if (matchMedia(SHEET_MQ).matches) return openGameSheet(abbr, eventId, rowEl);
    const wasOpenHere = rowEl.nextElementSibling?.classList.contains('pp-game-detail-row');

    // Chiudi qualsiasi dettaglio aperto e deseleziona (un solo dettaglio per volta).
    table.querySelectorAll('tr.pp-game-detail-row').forEach(r => r.remove());
    table.querySelectorAll('tr.pp-game-row--active').forEach(r => r.classList.remove('pp-game-row--active'));
    if (wasOpenHere) return; // toggle: era già aperto qui → lascia chiuso

    rowEl.classList.add('pp-game-row--active');
    const detailTr = document.createElement('tr');
    detailTr.className = 'pp-game-detail-row';
    detailTr.innerHTML = `<td colspan="${rowEl.children.length}"><div class="pp-game-detail-inner"><div class="loading-state"><div class="spinner"></div></div></div></td>`;
    rowEl.after(detailTr);

    const myHash = location.hash;
    const [summary, boxCats] = await Promise.all([
        getGameSummary(eventId).catch(() => null),
        getTeamGameBoxscore(abbr, eventId).catch(() => []),
    ]);
    // La riga può essere stata rimossa nel frattempo (cambio anno, altro click).
    if (location.hash !== myHash || !detailTr.isConnected) return;
    const inner = detailTr.querySelector('.pp-game-detail-inner');
    inner.innerHTML = gameBodyHtml(summary, boxCats);
    // Vincola la larghezza del dettaglio all'area visibile (il <td> è largo
    // quanto la tabella calendario, che scrolla orizzontalmente).
    const wrap = rowEl.closest('.pm-table-wrap');
    if (wrap) inner.style.width = `${wrap.clientWidth}px`;
    bindGameDetail(inner, summary);
}

/* ─── Dettaglio partita a schermo intero, sul telefono ─────────────────
 *
 * Aperto dentro la tabella il dettaglio finiva in una card dentro una card
 * dentro una riga di tabella: tre cornici, tre margini, e su 390px restava
 * mezza larghezza per il campo e il play-by-play. Sul telefono quindi si apre
 * un foglio a tutto schermo, e la RIGA cliccata si allarga fino a diventarlo
 * (clip-path dal suo rettangolo a tutto lo schermo): si vede da dove arriva e,
 * chiudendo, ci si richiude sopra. Il contenuto è lo stesso di sempre
 * (gameBodyHtml + bindGameDetail).
 *
 * Il tasto indietro del telefono chiude il foglio invece di lasciare la
 * pagina: all'apertura si aggiunge una voce di cronologia con lo STESSO
 * indirizzo (niente hashchange, quindi il router non si accorge di nulla) e
 * popstate la consuma. */
const SHEET_MQ = '(max-width: 760px)';
let _sheet = null;

function sheetClip(rect) {
    if (!rect) return 'inset(0 0 0 0 round 0px)';
    const W = innerWidth, H = innerHeight;
    const top = Math.max(0, rect.top), bot = Math.max(0, H - rect.bottom);
    return `inset(${top}px ${Math.max(0, W - rect.right)}px ${bot}px ${Math.max(0, rect.left)}px round 10px)`;
}

async function openGameSheet(abbr, eventId, rowEl) {
    closeGameSheet(true);
    const wrap = rowEl.closest('.pm-table-wrap');
    const gruppo = wrap?.previousElementSibling?.classList.contains('nfl-sched-group')
        ? wrap.previousElementSibling.textContent.trim() : '';
    const cells = rowEl.querySelectorAll('td');
    const wk = cells[0]?.textContent.trim() || '';
    // Pezzo per pezzo: "vs", logo e sigla sono nodi attaccati, col textContent
    // intero usciva "vsLAC".
    const opp = [...(rowEl.querySelector('.cl2-chi > span')?.childNodes || [])]
        .map(n => n.textContent.trim()).filter(Boolean).join(' ');
    const titolo = [/^\d+$/.test(wk) ? `Week ${wk}` : wk, opp].filter(Boolean).join(' · ');

    const el = document.createElement('div');
    el.className = 'gsheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', titolo || 'Game detail');
    el.innerHTML = `
        <header class="gsheet-bar">
            <button type="button" class="gsheet-back" aria-label="Back to the schedule"><span aria-hidden="true">‹</span> Schedule</button>
            <div class="gsheet-title"><b>${esc(titolo)}</b>${gruppo ? `<span>${esc(gruppo)}</span>` : ''}</div>
        </header>
        <div class="gsheet-body"><div class="loading-state"><div class="spinner"></div></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add('gsheet-lock');
    rowEl.classList.add('pp-game-row--active');

    const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = ridotto ? null : el.animate(
        [{ clipPath: sheetClip(rowEl.getBoundingClientRect()), opacity: .6 }, { clipPath: sheetClip(null), opacity: 1 }],
        { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });

    const stato = { el, rowEl, anim, chiuso: false };
    _sheet = stato;
    history.pushState({ gsheet: true }, '', location.href);
    stato.onPop = () => closeGameSheet(false);
    addEventListener('popstate', stato.onPop);
    stato.onKey = (e) => { if (e.key === 'Escape') closeGameSheet(true); };
    document.addEventListener('keydown', stato.onKey);
    el.querySelector('.gsheet-back').addEventListener('click', () => closeGameSheet(true));
    el.querySelector('.gsheet-back').focus({ preventScroll: true });

    const [summary, boxCats] = await Promise.all([
        getGameSummary(eventId).catch(() => null),
        getTeamGameBoxscore(abbr, eventId).catch(() => []),
    ]);
    if (stato.chiuso) return;
    const body = el.querySelector('.gsheet-body');
    body.innerHTML = `<div class="gsheet-game">${gameBodyHtml(summary, boxCats)}</div>`;
    bindGameDetail(body.firstElementChild, summary);
}

/** Chiude il foglio. `dallaPagina` = chiuso da un nostro tasto: la voce di
 *  cronologia aggiunta all'apertura va tolta a mano (con popstate è già andata). */
function closeGameSheet(dallaPagina) {
    const s = _sheet;
    if (!s || s.chiuso) return;
    s.chiuso = true;
    _sheet = null;
    removeEventListener('popstate', s.onPop);
    document.removeEventListener('keydown', s.onKey);
    if (dallaPagina && history.state?.gsheet) history.back();
    document.body.classList.remove('gsheet-lock');
    const fine = () => { s.el.remove(); s.rowEl.classList.remove('pp-game-row--active'); };
    const r = s.rowEl.isConnected ? s.rowEl.getBoundingClientRect() : null;
    const visibile = r && r.bottom > 0 && r.top < innerHeight;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fine();
    s.anim?.cancel();
    const a = s.el.animate(
        visibile
            ? [{ clipPath: sheetClip(null), opacity: 1 }, { clipPath: sheetClip(r), opacity: .4 }]
            : [{ opacity: 1 }, { opacity: 0 }],
        { duration: visibile ? 280 : 180, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
    a.onfinish = fine;
}

// Cambio di sezione con il foglio aperto (link dentro il dettaglio, menu):
// il foglio è nel body, fuori dalla sezione, e resterebbe sopra la pagina nuova.
addEventListener('hashchange', () => closeGameSheet(false));

function bindBack(section) {
    section.querySelector('[data-pp-back]')?.addEventListener('click', (e) => {
        e.preventDefault();
        if (history.length > 1) history.back();
        else location.hash = 'players';
    });
}
