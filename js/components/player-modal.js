/**
 * Scheda giocatore — modal riusabile aperto dal click su un giocatore in
 * Draft Recap, Draft Grades e nella pagina team dei Draft Grades.
 *
 * Contenuto: foto, statistiche NFL stagionali reali (Sleeper, convertite
 * nello scoring della lega, con la proiezione preseason a confronto dove
 * disponibile — dal 2018), carriera Topina (punti, stagioni, chi lo ha
 * draftato) e bacheca premi di lega (MVP, OPOY, premi di posizione, Steal,
 * All-Pro, anelli SB).
 *
 * Attivazione: qualsiasi elemento con `data-player-modal` e i dataset
 * data-player-name / data-pos / data-nfl / data-year. Un solo listener
 * delegato su document; DOM del modal creato pigramente una volta sola.
 */

import { getCareer, getPlayerAwards } from '../data/careers.js?v=648';
import { getSeasonStats, getSeasonProjections, matchProjection, normName } from '../data/projections.js?v=638';
import { TEAMS } from '../sections/team.js?v=931';
import { playerImageService } from '../services/player-image-service.js?v=536';
import { getPlayerInfo, getPlayerWeekly } from '../data/player-full.js?v=677';
import { getTeamStats } from '../data/nfl-team-stats.js?v=858';
import { getHallOfFameYear } from '../data/hall-of-fame.js?v=637';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { calendarioSleeper, giornateDopo, etichettaGiornata, dataBreve } from '../data/giornate-future.js?v=1';

const MAX_NFL_YEARS = 5;
const FIRST_PROJ_YEAR = 2018; // Sleeper non ha proiezioni prima
const FIRST_STATS_YEAR = 2015;

let _wired = false;
let _overlay = null;
let _openToken = 0;
const _cache = new Map(); // `${normName}|${pos}` → { html, color } della scheda

const fmt0 = (n) => Math.round(n).toLocaleString('it-IT');

// ─── Wiring ──────────────────────────────────────────────────────

export function initPlayerModal() {
    if (_wired) return;
    _wired = true;

    // Flag sul document, non solo sul modulo: se una copia stale del modulo
    // resta viva in cache, il suo listener non registra un secondo handler.
    if (document.documentElement.dataset.pmWired) return;
    document.documentElement.dataset.pmWired = '1';

    document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-player-modal]');
        if (!el) return;
        const { playerName, pos, nfl, year, game } = el.dataset;
        if (!playerName) return;

        // Contesto partita opzionale (Game Center): stats della singola gara
        let gameCtx = null;
        if (game) {
            try { gameCtx = JSON.parse(decodeURIComponent(game)); }
            catch { /* payload malformato: si apre la scheda senza il blocco partita */ }
        }
        openPlayerModal({ name: playerName, pos: pos || '', nfl: nfl || '', year: year || '', game: gameCtx });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && _overlay && !_overlay.hidden) closePlayerModal();
    });
}

function ensureDom() {
    if (_overlay?.isConnected) return _overlay;

    // Se un overlay esiste già nel DOM lo riusiamo: così anche con due istanze
    // del modulo vive insieme (copia stale in cache del browser) resta una sola
    // scheda a schermo, invece di due sovrapposte.
    const existing = document.querySelector('.pm-overlay');
    if (existing) {
        _overlay = existing;
        return _overlay;
    }

    _overlay = document.createElement('div');
    _overlay.className = 'pm-overlay';
    _overlay.hidden = true;
    _overlay.innerHTML = `
        <div class="pm-dialog" role="dialog" aria-modal="true" aria-label="Player card">
            <button class="pm-close" aria-label="Close">✕</button>
            <div class="pm-content"></div>
        </div>`;
    _overlay.addEventListener('click', (e) => {
        if (e.target === _overlay) closePlayerModal();
        if (e.target.closest('.pm-fullstats')) closePlayerModal(); // il link cambia l'hash, qui si chiude solo il modal
    });
    _overlay.querySelector('.pm-close').addEventListener('click', closePlayerModal);
    document.body.appendChild(_overlay);
    return _overlay;
}

export function closePlayerModal() {
    _openToken++;
    if (_overlay) _overlay.hidden = true;
    document.body.classList.remove('pm-open');
}

// ─── Apertura e caricamento ──────────────────────────────────────

export async function openPlayerModal({ name, pos, nfl, year, game = null }) {
    const overlay = ensureDom();
    const dialog = overlay.querySelector('.pm-dialog');
    const content = overlay.querySelector('.pm-content');
    const token = ++_openToken;

    overlay.hidden = false;
    document.body.classList.add('pm-open');
    dialog.scrollTop = 0;

    if (game) { apriPartita(content, dialog, token, { name, pos, nfl, year, game }); return; }

    const cacheKey = `${normName(name)}|${pos}`;
    if (_cache.has(cacheKey)) {
        const { html, color, career, awards } = _cache.get(cacheKey);
        dialog.style.setProperty('--team-color', color || '');
        content.innerHTML = html;
        appendAwards(content, career, awards);
        appendFullStatsLink(content, { name, pos, year });
        hydrateHeadshot(content, name, nfl, pos, year);
        hydrateJersey(content, name, nfl, year);
        return;
    }

    dialog.style.removeProperty('--team-color');
    content.innerHTML = `
        <div class="pm-layout">
            <div class="pm-left">${paniniCard({ name, pos, nfl })}</div>
            <div class="pm-right">
                <div class="loading-state"><div class="spinner"></div><p>Opening card...</p></div>
            </div>
        </div>`;
    hydrateHeadshot(content, name, nfl, pos, year);
    hydrateJersey(content, name, nfl, year);

    try {
        const built = await buildCard({ name, pos, nfl, year });
        if (token !== _openToken) return; // nel frattempo è stata aperta un'altra scheda
        _cache.set(cacheKey, built);
        dialog.style.setProperty('--team-color', built.color || '');
        content.innerHTML = built.html;
        appendAwards(content, built.career, built.awards);
        appendFullStatsLink(content, { name, pos, year });
        hydrateHeadshot(content, name, nfl, pos, year);
        hydrateJersey(content, name, nfl, year);
    } catch (e) {
        console.error('[player-modal]', e);
        if (token !== _openToken) return;
        content.querySelector('.loading-state')?.replaceWith(
            Object.assign(document.createElement('p'), {
                className: 'pm-error', textContent: 'Error loading the card.',
            }));
    }
}

/**
 * Aperta da Game Center / Live: conta la partita, non la carriera. I numeri
 * della gara arrivano gia' col clic, quindi la scheda si disegna subito alla
 * misura finale; dalla carriera arrivano dopo solo i badge sulla figurina, il
 * bordo d'oro e il colore. Prima si aspettava la carriera con uno spinner e
 * la finestra si allargava due volte (scheda pronta, poi stagione).
 */
async function apriPartita(content, dialog, token, { name, pos, nfl, year, game }) {
    dialog.style.removeProperty('--team-color');
    content.innerHTML = `
        <div class="pm-layout">
            <div class="pm-left">${paniniCard({ name, pos, nfl, compact: true })}</div>
            <div class="pm-right">${gameBlockHtml(game, pos, nfl)}</div>
        </div>`;
    bindPager(content, { name, pos, year, game });
    appendFullStatsLink(content, { name, pos, year });
    hydrateHeadshot(content, name, nfl, pos, year);
    hydrateJersey(content, name, nfl, year);

    const career = await getCareer(name).catch(() => null);
    if (!career || token !== _openToken) return;
    dialog.style.setProperty('--team-color', TEAMS[prevalentTeam(career)]?.color || '');
    const badge = content.querySelector('.pm-panini-badges');
    if (badge) badge.innerHTML = paniniBadgesHTML(career);
    const hof = await getHallOfFameYear(career.name).catch(() => null);
    if (hof && token === _openToken) content.querySelector('.pm-panini')?.classList.add('pm-panini--gold');
}

/** La bacheca premi, fuori da buildCard perche' il suo HTML e' in cache. */
function appendAwards(content, career, awards) {
    const html = awards ? awardsBlock(career, awards) : '';
    if (html) content.insertAdjacentHTML('beforeend', html);
}

/** Etichetta leggibile per ogni statistica di gara conosciuta. */
const GAME_STAT_LABELS = {
    pass_comp: 'Completions', pass_att: 'Attempts', pass_yds: 'Pass yd',
    pass_td: 'Pass TD', pass_int: 'INT',
    rush_att: 'Carries', rush_yds: 'Rush yd', rush_td: 'Rush TD',
    targets: 'Targets', rec: 'Receptions', rec_yds: 'Rec yd', rec_td: 'Rec TD',
    ret_td: 'Return TD', fum_td: 'Fumble TD', fum_lost: 'Fumbles lost', two_pt: '2-PT',
    pat_made: 'Extra points', fg_made: 'Field goals', fg_att: 'FG attempts',
    fg_0_19: 'FG 0-19', fg_20_29: 'FG 20-29', fg_30_39: 'FG 30-39',
    fg_0_39: 'FG 0-39', fg_40_49: 'FG 40-49', fg_50_plus: 'FG 50+',
    sack: 'Sacks', def_int: 'Interceptions', fum_rec: 'Fumble rec.',
    def_td: 'Def. TDs', safety: 'Safeties', def_2pt_ret: '2-PT return',
    def_ret_td: 'Return TD', pts_allowed: 'Points allowed', pts_allow: 'Points allowed',
    yds_allowed: 'Yards allowed',
};

/** Ordine di presentazione preferito per ruolo; il resto segue come si trova. */
const GAME_STAT_ORDER = {
    QB: ['pass_comp', 'pass_att', 'pass_yds', 'pass_td', 'pass_int', 'rush_att', 'rush_yds', 'rush_td'],
    RB: ['rush_att', 'rush_yds', 'rush_td', 'targets', 'rec', 'rec_yds', 'rec_td'],
    WR: ['targets', 'rec', 'rec_yds', 'rec_td', 'rush_att', 'rush_yds', 'rush_td'],
    K: ['fg_made', 'fg_att', 'pat_made', 'fg_0_39', 'fg_0_19', 'fg_20_29', 'fg_30_39', 'fg_40_49', 'fg_50_plus'],
    DEF: ['sack', 'def_int', 'fum_rec', 'def_td', 'safety', 'pts_allowed', 'yds_allowed'],
};

/**
 * TUTTE le statistiche registrate per la gara, non una selezione: si mostra
 * quello che i dati contengono davvero, ordinato per ruolo e con le voci ignote
 * in coda (così una chiave nuova non sparisce silenziosamente).
 */
function gameStatCells(pos, s = {}, proj = null) {
    let role = (pos || '').toUpperCase();
    if (role === 'W/R' || role === 'RB/WR' || role === 'FLEX' || role === 'TE') role = role === 'TE' ? 'WR' : 'WR';
    if (role === 'D/ST') role = 'DEF';

    // Le voci da mostrare sono quelle con un dato reale OPPURE una previsione:
    // a partita appena cominciata i numeri veri sono tutti a zero, e senza
    // questo la scheda direbbe "nessuna statistica" proprio quando serve.
    const present = [...new Set([
        ...Object.keys(s).filter(k => s[k] != null),
        ...Object.keys(proj || {}).filter(k => proj[k] != null),
    ])];
    const preferred = (GAME_STAT_ORDER[role] || []).filter(k => present.includes(k));
    const rest = present.filter(k => !preferred.includes(k));

    const round = (v) => {
        const n = Number(v) || 0;
        return Number.isInteger(n) ? n : Math.round(n * 10) / 10;
    };
    return [...preferred, ...rest].map(k => ({
        label: GAME_STAT_LABELS[k] || k.replace(/_/g, ' '),
        value: round(s[k] ?? 0),
        // la stessa voce nelle proiezioni, per il confronto a colpo d'occhio
        proj: proj && proj[k] != null ? round(proj[k]) : null,
    }));
}

function gameBlockHtml(game, pos, nfl) {
    const { pts = 0, opponent = '', status = '', kickoff = '', week, year, started, stats,
        projPts = null, projStats = null, gameState = '', score = null, oppScore = null,
        injury = null } = game;
    // accanto a ogni numero reale, in piccolo, quello che era previsto
    const cells = gameStatCells(pos, stats, projStats); // include già fum_lost se presente

    // Tre righe: chi contro chi (col risultato), quando, con che ruolo.
    // Prima era una riga sola di cinque pezzi, e l'orario stava a parte nello
    // stato ESPN ("9/14 - 8:15 PM EDT": costa est, mese prima del giorno).
    //
    // Il risultato arriva dal tabellone NFL insieme al giocatore; per le
    // giornate d'archivio, dove quel dato non c'e', lo si legge dallo stato
    // che ESPN scriveva a partita finita ("Win, 42-10").
    let mio = Number.isFinite(score) ? score : null;
    let loro = Number.isFinite(oppScore) ? oppScore : null;
    const daStato = /(\d+)\s*-\s*(\d+)\s*$/.exec(status || '');
    if (mio == null && daStato && /^(Win|Loss|Tie)\b/.test(status)) { mio = +daStato[1]; loro = +daStato[2]; }
    const inCorso = gameState === 'in';
    const finita = gameState === 'post' || (!gameState && daStato && /^(Win|Loss|Tie)\b/.test(status));
    const risultato = (inCorso || finita) && mio != null && loro != null
        ? ` <span class="pm-game-score${inCorso ? ' pm-game-score--live' : ''}">${mio}–${loro}</span>`
        : '';
    const avversario = String(opponent).replace(/^@/, '');   // ESPN scrive la trasferta "@DEN"
    const chi = [nfl, avversario].filter(Boolean).join(' vs ') + risultato;
    const quando = [
        week ? `Week ${week}` : '',
        year || '',
        oraItaliana(kickoff),
    ].filter(Boolean).join(' · ');
    const ruolo = started ? 'Starter' : 'Bench';
    // Lo stato ESPN resta solo quando dice qualcosa che le tre righe non dicono:
    // il momento della partita in corso ("Q3 5:21"). Prima del kickoff e'
    // l'orario americano, a partita finita "Loss, 14-26" ripete il risultato.
    const statoUtile = inCorso ? status : '';

    const grid = cells.length
        // Le voci rimaste a zero si spengono, così quelle che hanno prodotto
        // qualcosa risaltano: in una griglia di otto numeri con cinque zeri,
        // tutti dello stesso peso, i tre che contano non si trovavano. Stessa
        // idea di `.live-stat--zero` e `.live-uso-stat.is-zero` nel Live.
        ? `<div class="pm-game-grid">${cells.map(c => `
            <div class="pm-game-cell${Number(c.value) ? '' : ' pm-game-cell--zero'}">
                <span class="pm-game-cell-val">${c.value}${c.proj != null
                    ? `<small class="pm-proj" title="projected">${c.proj}</small>` : ''}</span>
                <span class="pm-game-cell-lbl">${c.label}</span>
            </div>`).join('')}</div>`
        : '<p class="pm-game-empty">No stats recorded for this game.</p>';

    return `
    <section class="pm-block pm-game">
        <div class="pm-pager-tabs" role="tablist">
            <button type="button" class="pm-pager-tab is-on" data-pm-pg="0" role="tab" aria-selected="true">This game</button>
            <button type="button" class="pm-pager-tab" data-pm-pg="1" role="tab" aria-selected="false">Season</button>
            <i class="pm-pager-bar" aria-hidden="true"></i>
        </div>
        <div class="pm-pager">
        <div class="pm-page">
        <div class="pm-game-head">
            <span class="pm-game-pts">${pts.toFixed(2)}<small> pt</small>${projPts != null
                ? `<small class="pm-proj" title="projected">${Number(projPts).toFixed(1)}</small>` : ''}</span>
            <span class="pm-game-meta">${chi}${quando ? `<br>${quando}` : ''}<br>${ruolo}${injury
                ? ` · <span class="pm-game-inj">${String(injury).replace(/[<>&]/g, '')}</span>` : ''}</span>
        </div>
        ${statoUtile ? `<p class="pm-game-status">${statoUtile}</p>` : ''}
        ${grid}
        </div>
        <div class="pm-page pm-season" data-pm-season>
            <div class="loading-state"><div class="spinner"></div></div>
        </div>
        </div>
    </section>`;
}

/* ─── La seconda pagina: i punti fantasy di tutta la stagione ──────────────
 *
 * Nella stessa scheda, non in un'altra: si scorre di lato DENTRO il blocco
 * della partita (scroll-snap) e cambia solo cosa c'e' sotto le due linguette.
 * La figurina, il titolo e tutto il resto restano fermi. Le linguette fanno
 * la stessa cosa col clic, per chi non sa che si puo' scorrere.
 */
function bindPager(content, { name, pos, year, game }) {
    const blocco = content.querySelector('.pm-game');
    const pager = blocco?.querySelector('.pm-pager');
    if (!pager) return;
    const tabs = [...blocco.querySelectorAll('[data-pm-pg]')];
    const segna = () => {
        const i = Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth));
        tabs.forEach((t, k) => {
            t.classList.toggle('is-on', k === i);
            t.setAttribute('aria-selected', String(k === i));
        });
        blocco.style.setProperty('--pm-pg', String(i));
    };
    pager.addEventListener('scroll', segna, { passive: true });
    tabs.forEach(t => t.addEventListener('click', () =>
        pager.scrollTo({ left: Number(t.dataset.pmPg) * pager.clientWidth, behavior: 'smooth' })));
    caricaStagione(blocco.querySelector('[data-pm-season]'), { name, pos, year, game });
}

/**
 * Il giocatore nella mappa di Sleeper. I nomi non coincidono sempre: la lega
 * scrive "Kenneth Walker III", Sleeper "Kenneth Walker" — e la pagina Season
 * restava tutta a "Bye" tranne la giornata in corso. Si prova il nome com'e',
 * poi senza suffisso (Jr, Sr, II, III, IV, V), su tutti e due i lati.
 */
const senzaSuffisso = (n) => n.replace(/\s+(jr|sr|ii|iii|iv|v)$/, '');
function voceSleeper(stats, name, ruolo) {
    const n = normName(name);
    const diretto = stats.get(`${n}|${ruolo}`) || stats.get(`${senzaSuffisso(n)}|${ruolo}`);
    if (diretto) return diretto;
    const cercato = senzaSuffisso(n);
    for (const [k, e] of stats) {
        const [nome, r] = k.split('|');
        if (r === ruolo && senzaSuffisso(nome) === cercato) return e;
    }
    return null;
}

async function caricaStagione(box, { name, pos, year, game }) {
    if (!box) return;
    const anno = String(year || game?.year || '');
    let partite = null, squadra = '';
    // Il calendario NFL serve a dire PERCHE' una giornata e' vuota: bye solo se
    // la sua squadra quella settimana non giocava. Prima ogni giornata senza
    // partita su Sleeper era "Bye", e un giocatore fermo per infortunio ne
    // collezionava due o tre (DeVonta Smith 2026).
    const calendarioP = getTeamStats(anno).catch(() => null);
    const futuroP = calendarioSleeper(anno);
    try {
        const stats = await getSeasonStats(anno);
        const ruolo = String(pos || '').toUpperCase().replace('D/ST', 'DEF');
        const voce = voceSleeper(stats, name, ruolo);
        squadra = voce?.team || '';
        if (voce?.playerId) partite = await getPlayerWeekly(voce.playerId, anno, ruolo);
    } catch { partite = null; }
    const [calendario, futuro] = await Promise.all([calendarioP, futuroP]);
    if (!box.isConnected) return;
    const html = stagioneHTML(partite || [], game, anno, pos, { calendario, squadra, futuro });
    if (!html) {
        box.innerHTML = '<p class="pm-game-empty">No games this season yet.</p>';
        return;
    }
    box.innerHTML = html;
    // La lista scorre dentro la sua altezza: si apre sulla giornata guardata.
    const lista = box.querySelector('.pm-ssn-list');
    const ora = lista?.querySelector('.is-now');
    if (ora) lista.scrollTop = ora.offsetTop - (lista.clientHeight - ora.offsetHeight) / 2;
}

/** Le sigle che il calendario e Sleeper scrivono diverse per la stessa squadra. */
const SIGLA = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR', OAK: 'LV', SD: 'LAC' };
const sigla = (a) => { const s = String(a || '').toUpperCase(); return SIGLA[s] || s; };

/**
 * Che cosa e' stata una giornata senza partita del giocatore: la sua squadra
 * quella settimana era ferma (bye) o giocava senza di lui (DNP). La squadra e'
 * quella della partita piu' vicina PRIMA di quella giornata (o la prima dopo):
 * chi e' stato scambiato ha avuto due calendari. Senza calendario non si dice
 * niente — meglio nessuna etichetta che una sbagliata.
 */
function giornataVuota(w, partite, calendario, squadra) {
    const prima = [...partite].filter(g => g.week < w && g.team).sort((a, b) => b.week - a.week)[0];
    const dopo = [...partite].filter(g => g.week > w && g.team).sort((a, b) => a.week - b.week)[0];
    const sq = sigla(prima?.team || dopo?.team || squadra);
    const sched = calendario?.teams?.[sq]?.schedule;
    if (!sq || !Array.isArray(sched) || !sched.length) return { tipo: 'ignoto' };
    const g = sched.find(x => Number(x.week) === w);
    if (!g) return { tipo: 'bye' };
    return { tipo: 'dnp', avv: g.opp || '', fuori: g.home === false, giocata: g.result != null };
}

/* Le statistiche di Sleeper hanno nomi loro (pass_yd, rec_tgt…): qui si
   portano ai nomi della lega, gli stessi del blocco "This game", cosi' la
   riga di una giornata passata e quella della giornata in corso si scrivono
   allo stesso modo. */
const SLEEPER_A_LEGA = {
    pass_cmp: 'pass_comp', pass_att: 'pass_att', pass_yd: 'pass_yds', pass_td: 'pass_td', pass_int: 'pass_int',
    rush_att: 'rush_att', rush_yd: 'rush_yds', rush_td: 'rush_td',
    rec_tgt: 'targets', rec: 'rec', rec_yd: 'rec_yds', rec_td: 'rec_td',
    fgm: 'fg_made', fga: 'fg_att', xpm: 'pat_made',
    sack: 'sack', int: 'def_int', fum_rec: 'fum_rec', def_td: 'def_td', pts_allow: 'pts_allowed',
};
const statsLega = (s = {}) => Object.fromEntries(Object.entries(SLEEPER_A_LEGA)
    .filter(([k]) => s[k] != null).map(([k, v]) => [v, s[k]]));

/** La riga di statistiche di una partita, compatta, per ruolo. */
function rigaStats(pos, s = {}) {
    const n = (k) => Number(s[k]) || 0;
    const parti = [];
    const corsa = () => { if (n('rush_att') || n('rush_yds')) parti.push(`${n('rush_att')} car ${n('rush_yds')} yd${n('rush_td') ? ` ${n('rush_td')} TD` : ''}`); };
    const presa = () => { if (n('targets') || n('rec')) parti.push(`${n('rec')}/${n('targets')} rec ${n('rec_yds')} yd${n('rec_td') ? ` ${n('rec_td')} TD` : ''}`); };
    if (pos === 'QB') {
        parti.push(`${n('pass_comp')}/${n('pass_att')} ${n('pass_yds')} yd ${n('pass_td')} TD${n('pass_int') ? ` ${n('pass_int')} INT` : ''}`);
        corsa();
    } else if (pos === 'RB') { corsa(); presa(); }
    else if (pos === 'K') {
        parti.push(`FG ${n('fg_made')}/${n('fg_att')}`, `XP ${n('pat_made')}`);
    } else if (pos === 'DEF' || pos === 'D/ST') {
        parti.push(`${n('sack')} sck`, `${n('def_int')} INT`, `${n('fum_rec')} FR`);
        if (s.pts_allowed != null) parti.push(`${n('pts_allowed')} PA`);
    } else { presa(); corsa(); }
    return parti.join(' · ') || '—';
}

/**
 * Tutte le partite della stagione, una riga ciascuna: giornata, avversario,
 * statistiche e punti, dalla 1 a quella in corso. La giornata che si sta
 * guardando prende punti e statistiche della scheda (dal vivo) invece di
 * quelli di Sleeper, che arrivano dopo; le giornate senza partita sono "Bye".
 */
function stagioneHTML(partite, game, anno, pos, { calendario = null, squadra = '', futuro = [] } = {}) {
    const ruolo = String(pos || '').toUpperCase();
    const perWeek = new Map(partite.map(g => [g.week, g]));
    const ultima = Math.max(game?.week || 0, ...partite.map(g => g.week));
    const righe = [];
    for (let w = 1; w <= ultima; w++) {
        const g = perWeek.get(w);
        const ora = game?.week === w;
        const pts = ora ? Number(game.pts) || 0 : g ? Number(g.pts) || 0 : null;
        const avv = ora ? String(game.opponent || '').replace(/^@/, '') : (g?.opponent || '');
        const fuori = ora ? String(game.opponent || '').startsWith('@') : !!g?.isAway;
        const st = ora ? (game.stats || {}) : statsLega(g?.stats);
        const vuota = pts == null ? giornataVuota(w, partite, calendario, squadra) : null;
        // prima del kickoff i punti della giornata in corso sono la PROIEZIONE
        // (il Live la passa come punteggio, con `projected`): si mostra in blu
        // come ovunque, e non entra in totale, media e migliore
        const prevista = ora && !!game?.projected;
        // le statistiche previste hanno i decimali ("FG 2.05/2.29"): una cifra basta
        const stRiga = prevista
            ? Object.fromEntries(Object.entries(st).map(([k, v]) => [k, Number.isFinite(+v) ? Math.round(v * 10) / 10 : v]))
            : st;
        righe.push({ w, pts, avv, fuori, ora, prevista, live: ora && game?.gameState === 'in', st: stRiga, vuota });
    }
    // Le giornate DOPO l'ultima, fino al Super Bowl della lega: dal calendario
    // di Sleeper, spente. La squadra e' quella dell'ultima partita (chi e'
    // stato scambiato gioca il resto con la nuova). Una partita gia' completa
    // li' e' una giornata in cui lui non c'era (stagioni passate).
    const sq = [...partite].filter(g => g.team).sort((a, b) => b.week - a.week)[0]?.team || squadra;
    for (const f of giornateDopo(futuro, sq, ultima, anno)) {
        if (f.bye) righe.push({ w: f.w, pts: null, vuota: { tipo: 'bye' }, futura: true });
        else if (f.giocata) righe.push({ w: f.w, pts: null, vuota: { tipo: 'dnp', avv: f.avv, fuori: f.fuori, giocata: true } });
        else righe.push({ w: f.w, pts: null, vuota: { tipo: 'futura', avv: f.avv, fuori: f.fuori, data: f.data }, futura: true });
    }
    if (!righe.length) return '';
    const wl = (w) => etichettaGiornata(w, anno);
    const giocate = righe.filter(r => r.pts != null && !r.prevista);
    const tot = giocate.reduce((a, r) => a + r.pts, 0);
    const media = giocate.length ? tot / giocate.length : 0;
    const migliore = giocate.reduce((a, r) => (!a || r.pts > a.pts ? r : a), null);
    const vuota = (r) => {
        const v = r.vuota || { tipo: 'ignoto' };
        const fut = r.futura ? ' is-future' : '';
        if (v.tipo === 'futura') {
            // solo la data: Sleeper non da' l'ora del kickoff
            return `
        <li class="pm-ssn-row is-future">
            <span class="pm-ssn-w">${wl(r.w)}</span>
            <span class="pm-ssn-opp">${v.fuori ? '@' : 'vs'} ${v.avv}</span>
            <span class="pm-ssn-st">${dataBreve(v.data)}</span>
            <b class="pm-ssn-pts">–</b>
        </li>`;
        }
        if (v.tipo === 'bye') return `
        <li class="pm-ssn-row is-bye${fut}">
            <span class="pm-ssn-w">${wl(r.w)}</span>
            <span class="pm-ssn-opp">Bye</span>
            <span class="pm-ssn-st"></span>
            <b class="pm-ssn-pts">–</b>
        </li>`;
        // la squadra ha giocato (o deve ancora giocare) e lui non c'e'
        const contro = v.avv ? `${v.fuori ? '@' : 'vs'} ${v.avv}` : '';
        return `
        <li class="pm-ssn-row is-dnp">
            <span class="pm-ssn-w">${wl(r.w)}</span>
            <span class="pm-ssn-opp">${contro}</span>
            <span class="pm-ssn-st">${v.tipo === 'dnp' && v.giocata ? '<i class="pm-ssn-dnp" title="Did not play">DNP</i>' : ''}</span>
            <b class="pm-ssn-pts">–</b>
        </li>`;
    };
    const lista = righe.map(r => r.pts == null ? vuota(r) : `
        <li class="pm-ssn-row${r.ora ? ' is-now' : ''}${r.prevista ? ' is-proj' : ''}${r.live ? ' is-live' : ''}${migliore === r ? ' is-best' : ''}">
            <span class="pm-ssn-w">${wl(r.w)}</span>
            <span class="pm-ssn-opp">${r.avv ? `${r.fuori ? '@' : 'vs'} ${r.avv}` : ''}</span>
            <span class="pm-ssn-st">${rigaStats(ruolo, r.st)}</span>
            <b class="pm-ssn-pts"${r.prevista ? ' title="Projected"' : ''}>${r.pts.toFixed(1)}</b>
        </li>`).join('');
    return `
        <div class="pm-ssn-head">
            <div><b>${tot.toFixed(1)}</b><span>${anno} total</span></div>
            <div><b>${media.toFixed(1)}</b><span>per game</span></div>
            <div><b>${migliore ? migliore.pts.toFixed(1) : '–'}</b><span>best${migliore ? ` · ${wl(migliore.w)}` : ''}</span></div>
        </div>
        <ol class="pm-ssn-list" tabindex="0" aria-label="Games this season">${lista}</ol>
        <p class="pm-ssn-note">Fantasy points with the league's scoring${game?.week
            ? ` · ${wl(game.week)} ${game.projected ? 'projected, not in the totals' : `${game.gameState === 'in' ? 'live ' : ''}from this game`}` : ''}.</p>`;
}

/**
 * Link alla pagina completa. Aggiunto fuori da buildCard perché l'HTML
 * della scheda è cachato per giocatore e congelerebbe l'anno del primo open.
 */
function appendFullStatsLink(content, { name, pos, year }) {
    const y = year || new Date().getFullYear();
    // Un ruolo con la barra e' lo slot della formazione ("W/R", "RB/WR"), non
    // il ruolo del giocatore: nel link spezzerebbe la rotta #player/anno/ruolo/nome
    // e il nome diventerebbe "R/Omarion Hampton". Meglio nessun ruolo.
    const ruolo = /\//.test(pos || '') ? '' : encodeURIComponent(pos || '');
    content.insertAdjacentHTML('beforeend',
        `<a class="pm-fullstats" href="#player/${y}/${ruolo}/${encodeURIComponent(name)}">Open full stats →</a>`);
}

/**
 * Il numero di maglia sulla figurina, accanto al ruolo. Come la foto, arriva
 * dalla rosa ESPN della stagione in corso: se non c'e' (stagione vecchia,
 * difese, giocatore svincolato) la casella resta nascosta invece di mostrare
 * un cancelletto vuoto.
 */
function hydrateJersey(content, name, nfl, year) {
    const el = content.querySelector('.pm-panini-num');
    if (!el || !name || !nfl) return;
    playerImageService.getPlayerJersey(name, nfl, year)
        .then(n => {
            if (n == null || n === '') return;
            el.textContent = `#${n}`;
            el.hidden = false;
        })
        .catch(() => { });
}

function hydrateHeadshot(content, name, nfl, pos, year) {
    const img = content.querySelector('.pm-headshot');
    if (!img) return;
    img.onerror = () => {
        if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg';
    };
    playerImageService.getPlayerImageUrl(name, nfl, pos, year)
        .then(url => { if (url) img.src = url; })
        .catch(() => { /* resta il fallback */ });
}

// ─── Costruzione della scheda ────────────────────────────────────

async function buildCard({ name, pos, nfl, year }) {
    const [careerRes, awardsRes] = await Promise.allSettled([
        getCareer(name), getPlayerAwards(name),
    ]);
    const career = careerRes.status === 'fulfilled' ? careerRes.value : null;
    const awards = awardsRes.status === 'fulfilled' ? awardsRes.value
        : { awards: [], allProFirst: [], allProSecond: [] };

    // Hall of Fame: DOPO getCareer (non in parallelo) così riusa la cache di
    // buildCareers() invece di rifare da capo l'aggregazione di tutte le stagioni.
    const hofYear = career ? await getHallOfFameYear(career.name).catch(() => null) : null;

    // anni per la tabella: stagioni Topina ∪ anno cliccato, le più recenti
    let years = career ? Object.keys(career.bySeason).map(Number) : [];
    if (year) years.push(+year);
    if (!years.length) years = [new Date().getFullYear() - 1];
    years = [...new Set(years)].filter(y => y >= FIRST_STATS_YEAR)
        .sort((a, b) => b - a).slice(0, MAX_NFL_YEARS);

    const settled = await Promise.allSettled(years.flatMap(y => [
        getSeasonStats(y).then(m => ({ y, kind: 'stats', map: m })),
        y >= FIRST_PROJ_YEAR
            ? getSeasonProjections(y).then(m => ({ y, kind: 'proj', map: m }))
            : Promise.reject(new Error('no proj')),
    ]));
    const byYear = {};
    for (const r of settled) {
        if (r.status !== 'fulfilled') continue;
        (byYear[r.value.y] = byYear[r.value.y] || {})[r.value.kind] = r.value.map;
    }

    // anagrafica Panini (data di nascita, altezza, peso): riusa il playerId
    // già presente nelle stat stagionali appena caricate (niente fetch duplicati)
    const playerId = years
        .map(y => byYear[y]?.stats ? matchProjection(byYear[y].stats, name, pos)?.playerId : null)
        .find(Boolean) || null;
    const info = playerId ? await getPlayerInfo(playerId).catch(() => null) : null;

    // colore/squadra: la squadra Topina prevalente in carriera
    const teamKey = prevalentTeam(career);
    const color = teamKey ? TEAMS[teamKey]?.color : null;

    // La bacheca premi NON entra qui: è composta per-apertura in openPlayerModal,
    // perché dal Game Center va nascosta (lì conta la singola partita).
    const html = `
        <div class="pm-layout">
            <div class="pm-left">${paniniCard({ name, pos, nfl, info, career, hofYear, compact: true })}</div>
            <div class="pm-right">
                ${bigStatsBlock(career)}
                ${careerTableBlock(name, pos, years, byYear, career)}
            </div>
        </div>`;

    return { html, color, career, awards };
}

const fmtDate = (iso) => {
    const d = new Date(iso);
    if (isNaN(d)) return null;
    return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** Data di nascita · altezza (m) · peso (kg), stile didascalia Panini. */
function bioLine(info) {
    if (!info) return '';
    const parts = [];
    const date = info.birth_date ? fmtDate(info.birth_date) : null;
    if (date) parts.push(date);
    const hIn = parseFloat(info.height);
    if (hIn) parts.push(`${(hIn * 0.0254).toFixed(2).replace('.', ',')} m`);
    const wLb = parseFloat(info.weight);
    if (wLb) parts.push(`${Math.round(wLb * 0.453592)} kg`);
    return parts.join(' · ');
}

/**
 * Figurina Panini (proporzioni fisse 464×631, stesso stile delle card della
 * Hall of Fame): dorata solo per chi è REALMENTE eletto, bianca per tutti
 * gli altri. In alto a sx il ruolo, a dx anelli SB e selezioni All-Pro; busto
 * al centro; nome scritto in verticale sul bordo sinistro; in basso data di
 * nascita/altezza/peso e squadra Topina prevalente + stagioni.
 * `info`/`career`/`hofYear`/`teamKey` sono opzionali (assenti nello
 * scheletro di caricamento, popolati a scheda pronta).
 */
/**
 * Badge di carriera (MVP di stagione, anelli SB, All-Pro 1°/2° Team).
 * Estratto per poterlo iniettare a posteriori nelle card sparse per il sito
 * (All-Pro, Franchise Players, Draft) senza passare `career` al render.
 */
export function paniniBadgesHTML(career) {
    if (!career) return '';
    const stars = career.sbWins ? '★'.repeat(Math.min(career.sbWins, 5)) : '';
    return `
        ${career.mvp ? `<span class="pm-panini-mvp">${career.mvp}× MVP</span>` : ''}
        ${stars ? `<span class="pm-panini-stars">${stars}</span>` : ''}
        ${career.firstTeam ? `<span class="pm-panini-allpro pm-panini-allpro--1">${career.firstTeam}× AP1</span>` : ''}
        ${career.secondTeam ? `<span class="pm-panini-allpro pm-panini-allpro--2">${career.secondTeam}× AP2</span>` : ''}`;
}

/** Riempie i badge di carriera nelle card già renderizzate (foto a parte). */
export async function hydratePaniniBadges(container) {
    const cards = container.querySelectorAll('.pm-panini');
    for (const card of cards) {
        const badges = card.querySelector('.pm-panini-badges');
        const name = card.querySelector('.pm-headshot')?.dataset.playerName;
        if (!badges || !name) continue;
        const career = await getCareer(name).catch(() => null);
        if (career) badges.innerHTML = paniniBadgesHTML(career);
    }
}

/** Stemma NFL vero della squadra (non quello Topina): stesso URL usato da
 * player-page.js::teamLogo e player-search-core.js::teamLogoUrl, duplicato
 * qui apposta (una riga) invece di importare quei moduli — player-page.js
 * importa già player-modal.js, un import inverso creerebbe un ciclo. */
const posLogoUrl = (abbr) => `https://a.espncdn.com/i/teamlogos/nfl/500/${(abbr || '').toLowerCase()}.png`;

export function paniniCard({ name, pos, nfl, info, career, hofYear, compact = false }) {
    const gold = !!hofYear;
    const stars = career?.sbWins ? '★'.repeat(Math.min(career.sbWins, 5)) : '';
    const bio = bioLine(info);
    const seasons = career ? `${career.seasons.size} Topina season${career.seasons.size === 1 ? '' : 's'}` : '';
    const showBubble = !compact && (bio || seasons);
    // Il nome verticale in basso è a max-height:90%: con un nome lunghissimo
    // può salire abbastanza da toccare il ruolo in alto. Non c'è modo di
    // misurare la sovrapposizione vera in puro CSS, quindi si stima dalla
    // lunghezza: sopra soglia, logo accanto al ruolo (riga) invece che sotto
    // (colonna), che occupa meno altezza. Nessun nome reale di lega la supera
    // oggi — scatta solo nei casi estremi.
    const posInline = name.length > 22;
    // Sotto i 130px di carta (vedi @container "panini" in main.css, mosaico
    // Home su telefono) il nome intero non ci sta più: si passa al solo
    // cognome, l'ultima parola del nome — unico pezzo che serve a
    // riconoscere il giocatore quando tutto il resto (ruolo, logo, traguardi)
    // è già sparito.
    // L'ultima parola non sempre e' il cognome: "James Cook III" finiva sulla
    // figurina come "III". I suffissi si saltano e si prende la parola prima.
    const parole = name.trim().split(/\s+/);
    const suffisso = /^(jr|sr|ii|iii|iv|v)\.?$/i;
    while (parole.length > 1 && suffisso.test(parole[parole.length - 1])) parole.pop();
    const surname = parole[parole.length - 1];

    return `
    <div class="pm-panini${gold ? ' pm-panini--gold' : ''}">
        <div class="pm-panini-inner">
            <span class="pm-panini-side-name pm-panini-side-name--full">${name}</span>
            <span class="pm-panini-side-name pm-panini-side-name--short">${surname}</span>
            ${pos ? `<span class="pm-panini-pos${posInline ? ' pm-panini-pos--inline' : ''}">
                <span>${pos}</span>
                <span class="pm-panini-num" data-jersey hidden></span>
                ${nfl ? `<img class="pm-panini-pos-logo" src="${posLogoUrl(nfl)}" alt="" onerror="this.style.display='none'">` : ''}
            </span>` : ''}
            <div class="pm-panini-top">
                <div class="pm-panini-badges">${paniniBadgesHTML(career)}</div>
            </div>
            <div class="pm-panini-photo-wrap">
                <img class="pm-headshot pm-panini-photo" src="images/fallback-player.svg" alt="${name}"
                     data-player-name="${name}" data-team="${nfl || ''}" data-pos="${pos || ''}">
            </div>
            ${showBubble ? `
            <div class="pm-panini-info">
                <div class="pm-panini-bubble">
                    ${bio ? `<span class="pm-panini-bio">${bio}</span>` : ''}
                    ${seasons ? `<span class="pm-panini-seasons">${seasons}</span>` : ''}
                </div>
            </div>` : ''}
        </div>
    </div>`;
}

/** Statistiche grandi in cima alla colonna destra: i totali di carriera Topina. */
function bigStatsBlock(career) {
    if (!career) return '';
    const items = [
        [fmt0(career.totPts), 'Fantasy points'],
        [career.seasons.size, 'Seasons'],
        [fmt0(career.gamesStarted), 'Starts'],
    ];
    if (career.sbWins) items.push([`×${career.sbWins}`, 'SB rings']);
    return `
    <div class="pm-big-stats">
        ${items.map(([v, l]) => `<div class="pm-big-stat"><span class="pm-big-stat-value">${v}</span><span class="pm-big-stat-label">${l}</span></div>`).join('')}
    </div>`;
}

function prevalentTeam(career) {
    if (!career) return null;
    const weeks = {};
    for (const bs of Object.values(career.bySeason)) {
        for (const [k, n] of Object.entries(bs.teamKeys)) weeks[k] = (weeks[k] || 0) + n;
    }
    return Object.entries(weeks).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

// ─── Blocco: statistiche per stagione (NFL + Topina, colonne unite) ──

/**
 * Una riga per anno con le stat NFL (Sleeper) E quelle Topina insieme:
 * niente due colonne "punti" separate — i punti reali sono quelli
 * registrati in Topina quando il giocatore era in lega quell'anno,
 * altrimenti il ricalcolo Sleeper (proiezione/anno non ancora draftato).
 */
function careerTableBlock(name, pos, years, byYear, career) {
    const rows = years.map(y => {
        const stats = byYear[y]?.stats ? matchProjection(byYear[y].stats, name, pos) : null;
        const proj = byYear[y]?.proj ? matchProjection(byYear[y].proj, name, pos) : null;
        const bs = career?.bySeason?.[y];
        if (!stats && !proj && !bs) return '';

        const nflReal = stats ? (stats.ptsLeague ?? stats.ptsStd) : null;
        const pts = bs ? bs.pts : nflReal;
        const projPts = proj ? (proj.projPts ?? proj.ptsStd) : null;
        let diff = '';
        if (pts != null && projPts != null && projPts >= 30) {
            const pct = (pts - projPts) / projPts * 100;
            if (pct >= 15) diff = `<span class="dg-row-delta up">▲ ${Math.round(pct)}%</span>`;
            else if (pct <= -15) diff = `<span class="dg-row-delta down">▼ ${Math.round(Math.abs(pct))}%</span>`;
        }

        const logos = bs ? Object.keys(bs.teamKeys)
            .sort((a, b) => bs.teamKeys[b] - bs.teamKeys[a])
            .map(k => TEAMS[k] ? `<img class="pm-team-logo" src="${TEAMS[k].logo}" alt="${TEAMS[k].name}" title="${TEAMS[k].name}" onerror="this.style.display='none'">` : '')
            .join('') : '';

        return `
        <tr>
            <td>${y}</td>
            <td>${stats?.team || proj?.team || '—'}</td>
            <td>${stats?.gp != null ? fmt0(stats.gp) : '—'}</td>
            <td>${projPts != null ? fmt0(projPts) : '—'}</td>
            <td class="pm-td-strong">${pts != null ? fmt0(pts) : '—'} ${diff}</td>
            <td>${stats?.posRank ? `${pos}${stats.posRank}` : '—'}</td>
            <td class="pm-season-logos">${logos || '—'}</td>
            <td>${bs ? fmt0(bs.gamesStarted) : '—'}</td>
        </tr>`;
    }).filter(Boolean).join('');

    if (!rows) return '';
    return `
    <section class="pm-block">
        <span class="mc-kicker">Stats by season</span>
        <div class="pm-table-wrap">
            <table class="pm-table">
                <thead><tr><th>Year</th><th>NFL</th><th>GP</th><th>Proj</th><th>Points</th><th>Rank</th><th>Topina</th><th>Starts</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
        <p class="pm-note">Points in the league's scoring: real Topina points where available, otherwise recalculated from Sleeper. "Proj" is the preseason projection (from 2018).</p>
    </section>`;
}

// ─── Blocco: carriera Topina ─────────────────────────────────────

export function topinaBlock(career) {
    if (!career) {
        return `
        <section class="pm-block">
            <span class="mc-kicker">Topina Career</span>
            <p class="pm-empty">Never fielded in Topina League.</p>
        </section>`;
    }

    const seasons = Object.keys(career.bySeason).sort((a, b) => b - a);
    const seasonRows = seasons.map(y => {
        const bs = career.bySeason[y];
        const logos = Object.keys(bs.teamKeys)
            .sort((a, b) => bs.teamKeys[b] - bs.teamKeys[a])
            .map(k => TEAMS[k] ? `<img class="pm-team-logo" src="${TEAMS[k].logo}" alt="${TEAMS[k].name}" title="${TEAMS[k].name}" onerror="this.style.display='none'">` : '')
            .join('');
        const dr = career.draftedBy.find(d => d.year === y);
        const drLabel = dr && TEAMS[dr.teamKey]
            ? `drafted #${dr.pick} (R${dr.round}) by ${TEAMS[dr.teamKey].name}` : 'undrafted (waiver/market)';
        return `
        <div class="pm-season-row">
            <span class="pm-season-year">${y}</span>
            <span class="pm-season-logos">${logos}</span>
            <span class="pm-season-pts">${fmt0(bs.pts)} pt</span>
            <span class="pm-season-note">${bs.gamesStarted} starts · ${drLabel}</span>
        </div>`;
    }).join('');

    // draft già fatto per una stagione non ancora nei dati (es. anno prossimo)
    const upcoming = career.draftedBy.filter(d => !career.bySeason[d.year] && TEAMS[d.teamKey])
        .map(d => `
        <div class="pm-season-row pm-season-row--future">
            <span class="pm-season-year">${d.year}</span>
            <span class="pm-season-logos"><img class="pm-team-logo" src="${TEAMS[d.teamKey].logo}" alt="" onerror="this.style.display='none'"></span>
            <span class="pm-season-pts">—</span>
            <span class="pm-season-note">drafted #${d.pick} (R${d.round}) by ${TEAMS[d.teamKey].name}</span>
        </div>`).join('');

    return `
    <section class="pm-block">
        <span class="mc-kicker">Topina Career</span>
        <div class="pm-ministats">
            <div class="ministat"><span class="ministat-value">${fmt0(career.totPts)}</span><span class="ministat-label">Fantasy points</span></div>
            <div class="ministat"><span class="ministat-value">${career.seasons.size}</span><span class="ministat-label">Seasons</span></div>
            <div class="ministat"><span class="ministat-value">${fmt0(career.gamesStarted)}</span><span class="ministat-label">Starts</span></div>
        </div>
        <div class="pm-seasons">${seasonRows}${upcoming}</div>
    </section>`;
}

// ─── Blocco: bacheca premi ───────────────────────────────────────

export function awardsBlock(career, awards) {
    const chips = [];
    for (const a of awards.awards) {
        chips.push(`<span class="pm-award">${a.name} <b>${a.year}</b></span>`);
    }
    if (awards.allProFirst.length) {
        chips.push(`<span class="pm-award pm-award--gold">All-Pro 1st Team <b>${awards.allProFirst.join(', ')}</b></span>`);
    }
    if (awards.allProSecond.length) {
        chips.push(`<span class="pm-award">All-Pro 2nd Team <b>${awards.allProSecond.join(', ')}</b></span>`);
    }
    if (career?.sbWins) {
        chips.push(`<span class="pm-award pm-award--gold">Super Bowl ring${career.sbWins === 1 ? '' : 's'} ×${career.sbWins}</span>`);
    }
    if (career?.top1Count) {
        chips.push(`<span class="pm-award">Position top 1 ×${career.top1Count}</span>`);
    }

    return `
    <section class="pm-block">
        <span class="mc-kicker">Trophy case</span>
        ${chips.length ? `<div class="pm-awards">${chips.join('')}</div>`
            : `<p class="pm-empty">No awards in the trophy case (yet).</p>`}
    </section>`;
}
