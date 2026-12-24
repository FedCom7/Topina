/**
 * Le partite NFL di una giornata, a pagina intera — #nfl-games/{anno}/{tipo}/{week}
 *
 * E' "Inside the game" del Live senza il filtro delle nostre rose: TUTTE le
 * partite della settimana, in corso e finite, ognuna col suo campo e le sue
 * giocate, l'uso dei palloni di ENTRAMBI gli attacchi e il confronto completo
 * delle statistiche di squadra. Ci si arriva dal tasto sul tabellone dell'NFL
 * Hub, che passa la giornata che si stava guardando.
 *
 * Il campo e le giocate vengono da `data/campo-partita.js`, lo stesso modulo
 * del Live: due copie dello stesso disegno divergerebbero alla prima
 * correzione. Le pillole delle partite si costruiscono UNA volta per giornata
 * e poi si ritoccano solo nei numeri: rifacendole a ogni aggiornamento la fila
 * tornava all'inizio, lontano dalla partita scelta (successo nel Live).
 */

import { getWeekGames, getCurrentNflWeek } from '../data/nfl-schedule.js?v=561';
import { fetchPlays, fetchPlaysTail, headshotUrl } from '../data/nfl-plays.js?v=579';
import { getStarters } from '../data/nfl-flip-card.js?v=18';
import { fetchBoxscoreTotals, normName } from '../data/espn-boxscore.js?v=583';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { fieldStripHTML, bindFieldStrip, sostituisciStriscia } from '../ui/field-strip.js?v=196';
import { statoPartita, drivesDi } from '../data/campo-partita.js?v=56';
import { heroHTML, avviaHero, aggiornaHero, coloriPartita, protagonistiHTML, undiciHTML, settimanaHTML, numeriTitolari, aggiornaUndici } from '../ui/gameday-scena.js?v=42';
import { bindTabSwipe } from '../ui/tab-swipe.js?v=1';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { CURRENT_SEASON } from '../data.js?v=601';

const POLL_MS = 30000;
const LOGO = (abbr) => `https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr || '').toLowerCase()}.png`;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* I turni di post-season dell'endpoint ESPN: gli stessi del tabellone dell'Hub. */
const POST_ROUNDS = { 1: 'Wild Card', 2: 'Divisional', 3: 'Conference', 5: 'Super Bowl' };
const etichettaGiornata = (t, w) => (t === 3 ? POST_ROUNDS[w] || 'Playoffs' : `Week ${w}`);

/** Le giornate in fila: diciotto di regular season, poi i turni di playoff. */
const GIORNATE = [...Array.from({ length: 18 }, (_, i) => [2, i + 1]), ...Object.keys(POST_ROUNDS).map(w => [3, +w])];

let stato = null;      // { anno, tipo, week, games, sel, box, plays, scelta, timer }
let gettone = 0;       // scarta le risposte di una giornata che non si guarda piu'

/** Da hash a { anno, tipo, week, ev }: ogni pezzo e' facoltativo. */
function leggiHash() {
    const p = (location.hash || '').replace(/^#nfl-games\/?/, '').split('/').filter(Boolean);
    return { anno: +p[0] || null, tipo: +p[1] || null, week: +p[2] || null, ev: p[3] || null };
}

/**
 * `#nfl-games` senza altro e' SEMPRE la giornata in corso: un link salvato
 * cosi' si aggiorna da solo ogni settimana. La giornata finisce nell'indirizzo
 * solo quando se ne sceglie un'altra (`corrente: false`).
 */
let corrente = null;    // { anno, week } della giornata NFL in corso

export async function initNflGames() {
    const sez = document.getElementById('nfl-games');
    if (!sez) return;
    const h = leggiHash();
    if (!corrente) {
        const ora = await getCurrentNflWeek().catch(() => null);
        corrente = { anno: ora?.year || Number(CURRENT_SEASON), week: ora?.week || 1 };
    }
    const anno = h.anno || corrente.anno;
    const tipo = h.tipo || 2;
    const week = h.week || corrente.week;
    // Il titolo sta nella barra in alto (solo su questa pagina, vedi
    // `pg-gameday`); nella pagina resta per lo schermo largo, dove la barra
    // e' occupata dalle voci del menu. "Game Day" e' gia' scritto in
    // index.html: qui si aggiunge la giornata.
    const titolo = document.getElementById('nav-page-title');
    if (titolo) titolo.textContent = `Game Day · ${etichettaGiornata(tipo, week)}`;
    // Stessa giornata gia' a schermo (si torna dalla scheda di una squadra):
    // non si rifa' niente, si riprende da dov'era.
    if (stato && stato.anno === anno && stato.tipo === tipo && stato.week === week && sez.querySelector('.ng-game, .gw')) {
        if (h.ev && h.ev !== stato.sel) scegliPartita(h.ev);
        else if (!h.ev && stato.sel && daGiocare()) mostraSettimana();   // indietro, alla parete
        // Tornando dopo un po' si aggiorna subito, non al prossimo giro.
        avviaPolling(Date.now() - stato.ultimoGiro > RIPRESA_MS);
        return;
    }
    caricaGiornata(sez, anno, tipo, week, h.ev);
}

/** Nessuna partita cominciata: la giornata si apre sulla parete delle sfide. */
const daGiocare = () => !!stato?.games.length && stato.games.every(g => g.state === 'pre');

async function caricaGiornata(sez, anno, tipo, week, ev = null) {
    fermaPolling();
    const aperto = !!sez.querySelector('.ng-side.is-open');
    const mio = ++gettone;
    stato = {
        anno, tipo, week, games: [], sel: null, box: null, plays: new Map(), scelta: null, titolari: new Map(),
        boxEv: null, boxT: 0, chiuse: new Set(), timer: null, inGiro: false, ultimoGiro: 0,
    };
    sez.innerHTML = `
    <div class="section-inner ng">
        <header class="ng-head">
            <div>
                <span class="mc-kicker">NFL Hub · <span class="ng-week-label">${esc(etichettaGiornata(tipo, week))} · ${anno}</span></span>
                <h1 class="ng-title">Game day</h1>
            </div>
        </header>
        <div class="ng-layout">
            <div class="ng-main">
                <div class="ng-games-bar">
                    <nav class="ng-games" aria-label="Games"></nav>
                </div>
                <div class="ng-body"><div class="loading-state"><div class="spinner"></div><p>Loading games…</p></div></div>
            </div>
            <aside class="ng-side" id="ng-side" aria-label="All games by kickoff">
                <div class="ng-side-h">
                    <div class="ng-side-w" role="group" aria-label="Week">
                        <button type="button" data-ng-passo="-1" aria-label="Previous week">‹</button>
                        <strong aria-live="polite">${esc(etichettaGiornata(tipo, week))}</strong>
                        <button type="button" data-ng-passo="1" aria-label="Next week">›</button>
                    </div>
                    <button type="button" class="ng-side-close" aria-label="Close scores">✕</button>
                </div>
                <div class="ng-side-list"></div>
            </aside>
        </div>
        <div class="ng-side-scrim" hidden></div>
        <button type="button" class="ng-side-tab" aria-controls="ng-side" aria-expanded="false">
            <span class="ng-side-tab-txt">Scores</span><span class="ng-side-tab-n" hidden></span>
        </button>
    </div>`;
    document.body.classList.remove('ng-side-lock'); // il pannello di prima non c'e' piu'
    bindSide(sez);
    const pagina = sez.querySelector('.ng-body');
    pagina.addEventListener('animationend', (e) => { if (e.animationName === 'ng-lato-entra') delete pagina.dataset.verso; });
    bindTabSwipe(pagina, (verso) => partitaAccanto(sez, verso));
    segnaPassi(sez, tipo, week);
    // Si cambia settimana dalle frecce del pannello, che resta aperto.
    if (aperto) apriLato(sez, true, true);

    const dati = await getWeekGames(anno, week, tipo).catch(() => null);
    if (mio !== gettone) return;
    const corpo = sez.querySelector('.ng-body');
    if (!dati?.games?.length) {
        corpo.innerHTML = '<p class="pm-empty">No games for this week.</p>';
        sez.querySelector('.ng-side-list').innerHTML = '<p class="pm-empty">No games yet.</p>';
        return;
    }
    stato.games = dati.games;
    sez.querySelector('.ng-games').innerHTML = dati.games.map(pilloraHTML).join('');
    sez.querySelector('.ng-games').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ng-ev]');
        if (b) scegliPartita(b.dataset.ngEv);
    });
    aggiornaLato();
    if (!ev && daGiocare()) {
        mostraSettimana();
        stato.ultimoGiro = Date.now();
        avviaPolling();
        return;
    }
    // All'apertura: quella chiesta, se no la prima in corso, se no l'ultima
    // finita, se no la prima da giocare.
    const scelta = (ev && dati.games.find(g => String(g.eventId) === String(ev)))
        || dati.games.find(g => g.state === 'in')
        || [...dati.games].reverse().find(g => g.state === 'post')
        || dati.games[0];
    scegliPartita(String(scelta.eventId));
    stato.ultimoGiro = Date.now();
    avviaPolling();
}

/** La settimana da giocare, tutte le sfide insieme (js/ui/gameday-scena.js). */
function mostraSettimana() {
    const sez = document.getElementById('nfl-games');
    stato.sel = null;
    sez.querySelector('.ng').classList.add('is-settimana');
    sez.querySelectorAll('.ng-pill.active, .ng-sb.active').forEach(b => b.classList.remove('active'));
    const corpo = sez.querySelector('.ng-body');
    corpo.innerHTML = settimanaHTML(stato.games);
    corpo.querySelector('.gw').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ng-ev]');
        // hash vero: il tasto indietro riporta alla parete
        if (b) location.hash = `#nfl-games/${stato.anno}/${stato.tipo}/${stato.week}/${b.dataset.ngEv}`;
    });
}

/** L'indirizzo di una giornata: quella in corso resta `#nfl-games`. */
const hashGiornata = (anno, tipo, week) => (tipo === 2 && week === corrente?.week && anno === corrente?.anno
    ? '#nfl-games' : `#nfl-games/${anno}/${tipo}/${week}`);

let passoT = null;
/**
 * Una giornata avanti o indietro. Il nome cambia subito, i dati si chiedono
 * quando ci si ferma: scorrendo cinque settimane se ne scarica una.
 */
function passaGiornata(sez, verso) {
    if (!stato) return;
    const da = sez._giornata || [stato.tipo, stato.week];
    const i = GIORNATE.findIndex(([t, w]) => t === da[0] && w === da[1]) + verso;
    if (!GIORNATE[i]) return;
    const [tipo, week] = sez._giornata = GIORNATE[i];
    sez.querySelector('.ng-side-w strong').textContent = etichettaGiornata(tipo, week);
    segnaPassi(sez, tipo, week);
    clearTimeout(passoT);
    passoT = setTimeout(() => {
        sez._giornata = null;
        if (!(location.hash || '').startsWith('#nfl-games')) return;
        history.replaceState(null, '', hashGiornata(stato.anno, tipo, week));
        initNflGames();
    }, 300);
}
function segnaPassi(sez, tipo, week) {
    const i = GIORNATE.findIndex(([t, w]) => t === tipo && w === week);
    sez.querySelector('[data-ng-passo="-1"]').disabled = i <= 0;
    sez.querySelector('[data-ng-passo="1"]').disabled = i === GIORNATE.length - 1;
}

/** La pillola di una partita: i due loghi con le sigle, il punteggio o l'ora. */
function pilloraHTML(g) {
    return `
    <button type="button" class="ng-pill ng-pill--${g.state}" data-ng-ev="${esc(g.eventId)}"
            title="${esc(g.away.name)} at ${esc(g.home.name)}">
        ${squadraPillola(g.away, g, 'away')}
        <span class="ng-pill-at">@</span>
        ${squadraPillola(g.home, g, 'home')}
        <span class="ng-pill-st">${esc(statoBreve(g))}</span>
    </button>`;
}
function squadraPillola(t, g, lato) {
    const perde = g.state === 'post' && g.home.score != null && g.home.score !== g.away.score
        && (lato === 'home' ? g.home.score < g.away.score : g.away.score < g.home.score);
    return `<span class="ng-pill-team${perde ? ' is-loser' : ''}">
        <img src="${LOGO(t.abbr)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <b>${esc(t.abbr)}</b>${g.state !== 'pre' && t.score != null ? `<i data-ng-score="${lato}">${t.score}</i>` : ''}
    </span>`;
}
const statoBreve = (g) => (g.state === 'pre' ? (oraItaliana(g.date) || '') : g.state === 'post' ? 'Final' : (g.status || 'Live'));

/** Accende una partita: scarica tabellino e giocate e la disegna. */
async function scegliPartita(ev) {
    if (!stato) return;
    stato.sel = String(ev);
    stato.scelta = null;
    const sez = document.getElementById('nfl-games');
    sez.querySelector('.ng').classList.remove('is-settimana');
    sez.querySelectorAll('.ng-pill, .ng-sb').forEach(b => b.classList.toggle('active', b.dataset.ngEv === stato.sel));
    tieniInVista(sez.querySelector('.ng-pill.active'));
    tieniInVistaLato(sez.querySelector('.ng-sb.active'));
    // Sulla giornata in corso l'indirizzo resta `#nfl-games`, senza partita:
    // e' il link che si salva, e deve portare sempre alla settimana di adesso.
    // Su un'altra giornata dice giornata e partita, cosi' un link porta li'.
    // replaceState: non fa partire un'altra navigazione.
    const eCorrente = stato.tipo === 2 && stato.week === corrente?.week && stato.anno === corrente?.anno;
    // Da una settimana tutta da giocare la partita resta scritta: `#nfl-games` e' la parete.
    history.replaceState(null, '', eCorrente && !daGiocare() ? '#nfl-games'
        : `#nfl-games/${stato.anno}/${stato.tipo}/${stato.week}/${stato.sel}`);
    const corpo = sez.querySelector('.ng-body');
    corpo.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
    await aggiornaPartita(true);
}

/**
 * Col dito verso destra la partita prima, verso sinistra quella dopo, nell'ordine
 * delle pillole. Ai capi si resta fermi; sulla parete non c'e' partita da cambiare.
 */
function partitaAccanto(sez, verso) {
    if (!stato?.sel) return;
    const g = stato.games[stato.games.findIndex(x => String(x.eventId) === stato.sel) + verso];
    if (!g) return;
    const corpo = sez.querySelector('.ng-body');
    corpo.dataset.verso = verso > 0 ? 'avanti' : 'indietro';   // da che lato entra
    window.scrollTo({ top: 0, behavior: 'instant' });
    scegliPartita(String(g.eventId));
}

/** La pillola scelta resta nella fila visibile, senza muovere la pagina. */
function tieniInVista(b) {
    const fila = b?.parentElement;
    if (!fila) return;
    const da = b.getBoundingClientRect().left - fila.getBoundingClientRect().left + fila.scrollLeft;
    if (da < fila.scrollLeft) fila.scrollLeft = Math.max(0, da - 16);
    else if (da + b.offsetWidth > fila.scrollLeft + fila.clientWidth) fila.scrollLeft = da + b.offsetWidth - fila.clientWidth + 16;
}

/**
 * Tabellino e giocate della partita scelta. Riscaricare tutto a ogni giro
 * costava ~1,4 MB di JSON ogni 30 secondi (tabellino 617 KB + giocate
 * 822 KB), anche a partita finita. Ora:
 *  - in corso: le giocate dalla coda (`fetchPlaysTail`, pochi KB) e il
 *    tabellino SOLO se e' successo qualcosa — durante pause, time-out e
 *    intervallo non si scarica niente. Un tetto di due minuti lo rilegge
 *    comunque, per gli infortuni annunciati senza una giocata;
 *  - finita: una lettura completa, l'ultima (corregge anche le giocate
 *    ritoccate fuori dalla coda), poi piu' niente.
 */
const BOX_MAX_MS = 120000;

/*
 * Banco di prova (preview-gameday.html): `?livedemo=60` rivive una partita finita come
 * se fosse in corso, dal 60% delle giocate in poi, due a ogni giro.
 */
const DEMO = Number(new URLSearchParams(location.search).get('livedemo')) || 0;
let demoN = 0;
function rivivi(g, tutte) {
    demoN = Math.min(tutte.length, demoN ? demoN + 2 : Math.round(tutte.length * DEMO / 100));
    const p = tutte.slice(0, demoN), con = (k) => Math.max(0, ...p.map(x => Number(x[k]) || 0));
    Object.assign(g, { state: 'in', status: '' });
    Object.assign(g.home, { score: con('homeScore'), timeouts: 2 }); Object.assign(g.away, { score: con('awayScore'), timeouts: 3 });
    return p;
}

async function aggiornaPartita(daCapo = false) {
    const st = stato;
    const ev = st?.sel;
    const g = st?.games.find(x => String(x.eventId) === ev);
    if (!g) return;
    const mio = gettone;
    if (g.state === 'pre') {
        st.box = null; st.boxEv = null;
        st.plays.set(ev, []);
        disegna(daCapo);
        return;
    }
    const prima = st.plays.get(ev) || [];
    const finita = g.state === 'post';
    let plays = prima, cambiate = false;
    if (finita) {
        if (!st.chiuse.has(ev) || !prima.length) {
            // `fresco`: la stessa lista intera si e' gia' chiesta all'apertura,
            // e ESPN la dichiara in cache per 15 minuti (visto sulle partite
            // finite). Senza, a fine partita il browser poteva ridare la copia
            // presa al kickoff invece delle giocate vere.
            plays = await fetchPlays(ev, { all: true, fresco: true }).catch(() => []);
            cambiate = true;
            if (plays.length) st.chiuse.add(ev); else plays = prima;
        }
    } else {
        ({ plays, cambiate } = await fetchPlaysTail(ev, prima).catch(() => ({ plays: prima, cambiate: false })));
    }
    if (mio !== gettone || st.sel !== ev) return;
    if (DEMO && plays.length) { st.demo ||= plays; plays = rivivi(g, st.demo); cambiate = true; }
    st.plays.set(ev, plays);

    // Il tabellino di una partita finita non si riscarica (lo tiene
    // fetchBoxscoreTotals), quindi chiederlo costa zero dopo la prima volta.
    const serveBox = daCapo || finita || cambiate || st.boxEv !== ev
        || Date.now() - (st.boxT || 0) > BOX_MAX_MS;
    if (serveBox) {
        const box = await fetchBoxscoreTotals([ev], new Set(finita ? [ev] : [])).catch(() => null);
        if (mio !== gettone || st.sel !== ev) return;
        if (box || st.boxEv !== ev) { st.box = box; st.boxEv = ev; st.boxT = Date.now(); }
    }
    disegna(daCapo, serveBox || cambiate);
}

/**
 * Le giocate in ordine: ESPN mette il timeout ufficiale prima della segnatura
 * che lo precede, e a volte lo mescola col drive dopo (pastiglie doppie). In
 * `plays` resta l'ordine di ESPN, su cui `fetchPlaysTail` conta le pagine.
 */
const giocateDi = (ev) => [...(stato.plays.get(String(ev)) || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0));

function squadre(g) {
    const lato = (t) => ({
        abbr: t.abbr, name: t.name || t.abbr, logo: LOGO(t.abbr),
        color: getTeamIdentity(t.abbr)?.color || 'var(--accent-red)',
        color2: getTeamIdentity(t.abbr)?.color2 || '',
        score: t.score ?? 0, timeouts: t.timeouts ?? null,
    });
    return { home: lato(g.home), away: lato(g.away) };
}

function statoCampo(g) {
    const { home, away } = squadre(g);
    return statoPartita({
        sigla: g.home.abbr, home, away,
        stato: g.state, detail: g.state === 'pre' ? (oraItaliana(g.date) || '') : (g.status || ''),
        tutte: giocateDi(g.eventId),
        scelta: stato.scelta,
    });
}

function disegna(daCapo, statsNuove = true) {
    const sez = document.getElementById('nfl-games');
    const corpo = sez?.querySelector('.ng-body');
    const g = stato.games.find(x => String(x.eventId) === stato.sel);
    if (!corpo || !g) return;
    const s = statoCampo(g), campo = fieldStripHTML(s).trim();

    if (!daCapo && corpo.querySelector('.ng-game')) {
        // Aggiornamento: il campo si ritocca solo se e' cambiato, e se la
        // scena e' la stessa si cambia il solo scorebug (rifare l'SVG fa
        // ripartire l'animazione della giocata); le statistiche si
        // riscrivono solo se tabellino o giocate sono cambiati.
        aggiornaCampo(corpo, campo);
        const art = corpo.querySelector('.ng-game');
        const appenaVia = art.classList.contains('is-pre') && g.state !== 'pre';
        art.className = `ng-game is-${g.state}`;
        // al kickoff la testata cambia forma (entrano i punteggi): si rifa'
        if (appenaVia) { corpo.querySelector('.gd-hero').outerHTML = heroHTML(g, s); stato.vista = 'players'; art.dataset.vista = 'players'; segnaScelte(art); }
        else aggiornaHero(corpo.querySelector('.gd-hero'), g, s);
        if (statsNuove) { corpo.querySelector('.gd-stelle').innerHTML = stelle(g); accorcia(corpo); }
        if (statsNuove) corpo.querySelector('.ng-stats').innerHTML = statsHTML(g);
        if (statsNuove) aggiornaUndici(corpo, numeriDi(g));
        return;
    }
    corpo.innerHTML = `
    <article class="ng-game is-${g.state}" data-vista="${g.state === 'pre' ? 'lineups' : stato.vista || 'players'}" data-lato="${stato.lato || 'a'}" style="${coloriPartita(g)}">
        ${heroHTML(g, s)}
        <div class="ng-field">${campo}</div>
        <div class="gd-stelle">${stelle(g)}</div>
        <div class="gd-scelte">
            <div class="an-avg-toggle gd-viste" role="group" aria-label="What to show">${[['players', 'Players'], ['team', 'Team stats'], ['lineups', 'Lineups']].map(([v, n]) => `<button type="button" class="an-avg-pill" data-gd-vista="${v}">${n}</button>`).join('')}</div>
            <div class="gd-lati" role="group" aria-label="Team">${[[g.away, 'a'], [g.home, 'h']].map(([t, l]) => `<button type="button" data-gd-lato="${l}"><img src="${LOGO(t.abbr)}" alt="">${esc(t.name || t.abbr)}</button>`).join('')}</div>
        </div>
        <div class="ng-stats">${statsHTML(g)}</div>
        <div class="ng-lineups"></div>
    </article>`;
    bindFieldStrip(corpo.querySelector('.fst'), scegliGiocata);
    avviaHero(corpo.querySelector('.gd-hero'));
    const art = corpo.querySelector('.ng-game');
    segnaScelte(art); accorcia(corpo);
    art.addEventListener('click', (e) => {
        const b = e.target.closest('[data-gd-vista], [data-gd-lato], [data-gd-tutte]');
        if (!b) return;
        // la scelta vale anche per la partita dopo, e resta agli aggiornamenti
        if (b.dataset.gdVista) stato.vista = art.dataset.vista = b.dataset.gdVista;
        if (b.dataset.gdLato) stato.lato = art.dataset.lato = b.dataset.gdLato;
        if (b.dataset.gdTutte) art.classList.toggle('is-tutte');
        segnaScelte(art);
    });
    caricaTitolari(g);
}

function segnaScelte(art) {
    art.querySelectorAll('[data-gd-vista], [data-gd-lato]').forEach(b => {
        const si = b.dataset.gdVista ? b.dataset.gdVista === art.dataset.vista : b.dataset.gdLato === art.dataset.lato;
        b.classList.toggle('active', si); b.setAttribute('aria-pressed', si);
    });
}

const stelle = (g) => (g.state === 'pre' || !stato.box ? '' : protagonistiHTML(g, stato.box, fumbleDaGiocate()));
/* Un nome che non sta su una riga perde il nome di battesimo, non il cognome. */
function accorcia(corpo) {
    corpo.querySelectorAll('.gd-star strong').forEach(e => {
        if (e.scrollWidth > e.clientWidth + 1) e.textContent = e.textContent.replace(/^(\S)\S*\s/, '$1. ');
    });
}

/* ─── I titolari in campo, con la foto ─────────────────────────────────── */

/**
 * Una volta per partita: i titolari non cambiano durante la gara, e la
 * richiesta e' a parte (roster di gara o depth chart), quindi non frena il
 * resto della pagina.
 */
async function caricaTitolari(g) {
    const ev = String(g.eventId);
    if (!stato.titolari.has(ev)) {
        stato.titolari.set(ev, Promise.all([
            getStarters(ev, g.away.abbr, stato.anno).catch(() => null),
            getStarters(ev, g.home.abbr, stato.anno).catch(() => null),
        ]));
    }
    const [away, home] = await stato.titolari.get(ev);
    const box = document.querySelector('#nfl-games .ng-lineups');
    if (!box || stato.sel !== ev) return;
    if (!away && !home) { box.innerHTML = ''; return; }
    stato.undici = { ev, away, home };
    disegnaUndici(g);
}

/** Le formazioni si disegnano una volta: dopo cambiano solo i numeri. */
function disegnaUndici(g) {
    const box = document.querySelector('#nfl-games .ng-lineups'), u = stato.undici;
    if (box && u?.ev === String(g.eventId)) box.innerHTML = undiciHTML(g, u.away, u.home, numeriDi(g));
}
const numeriDi = (g) => (g.state === 'pre' || !stato.box ? null : numeriTitolari(g, stato.box, fumbleDaGiocate()));

function aggiornaCampo(corpo, nuova) {
    const vecchia = corpo.querySelector('.fst');
    if (!vecchia || vecchia.outerHTML === nuova) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = nuova;
    const fresca = tmp.firstElementChild;
    if (vecchia.dataset.scena && vecchia.dataset.scena === fresca?.dataset.scena) {
        const bn = fresca.querySelector('.fst-bug'), bv = vecchia.querySelector('.fst-bug');
        if (bn && bv && bn.outerHTML !== bv.outerHTML) bv.replaceWith(bn);
        return;
    }
    const aperto = vecchia.querySelector('.fst-recap')?.open;
    // la linea del tempo resta al suo posto: il cursore resta sotto il dito
    const viva = sostituisciStriscia(vecchia, fresca);
    const det = viva.querySelector('.fst-recap');
    if (det && aperto) det.open = true;
    bindFieldStrip(viva, scegliGiocata);
}

/** Dalla timeline o da una pastiglia di drive: come nel Live. */
function scegliGiocata(i, drive) {
    const tutte = giocateDi(stato.sel);
    if (drive != null) {
        const primo = drivesDi(tutte)[drive]?.plays?.find(x => x.toEZ != null);
        if (primo) stato.scelta = tutte.indexOf(primo);
    } else {
        stato.scelta = i;
    }
    const corpo = document.querySelector('#nfl-games .ng-body');
    const g = stato.games.find(x => String(x.eventId) === stato.sel);
    if (!corpo || !g) return;
    const s = statoCampo(g);
    aggiornaCampo(corpo, fieldStripHTML(s).trim());
    // il tabellone in testa segue la giocata: punteggio, quarto e down di allora
    aggiornaHero(corpo.querySelector('.gd-hero'), g, s);
}

/* ─── Statistiche: attacchi, difese e confronto di squadra ─────────────── */

const voci = (arr) => arr.map(([v, e]) =>
    `<span class="live-uso-stat${v ? '' : ' is-zero'}"><b>${v || 0}</b> <i>${e}</i></span>`).join('');
const testata = (col, cls = 'live-uso-row') => `
    <div class="${cls} live-uso-head" aria-hidden="true">
        <span class="live-uso-nome"></span>
        ${cls === 'live-uso-row' ? '<span class="live-uso-bar"></span>' : ''}
        <span class="live-uso-val">${col.map(c => `<span class="live-uso-stat">${c}</span>`).join('')}</span>
    </div>`;
function riga(nome, valore, max, dettaglio, pieno = 0) {
    const pct = max > 0 ? Math.round((valore / max) * 100) : 0;
    const dentro = valore > 0 ? Math.round((pieno / valore) * 100) : 0;
    return `
    <div class="live-uso-row">
        <span class="live-uso-nome">${esc(nome)}</span>
        <span class="live-uso-bar" style="--w:${pct}%">
            <span class="live-uso-fill" style="width:${pct}%">${pieno ? `<i class="live-uso-done" style="width:${dentro}%"></i>` : ''}</span>
        </span>
        <span class="live-uso-val">${dettaglio}</span>
    </div>`;
}

/** L'attacco di una squadra: chi riceve, chi corre, chi lancia. */
function attaccoHTML(t) {
    const q = stato.box?.usage?.get(t.abbr);
    const giocatori = Array.isArray(q?.players) ? q.players : [...(q?.players?.values?.() || [])];
    if (!giocatori.length) return '<p class="pm-empty">No stats yet.</p>';

    const ric = giocatori.filter(p => p.targets > 0).sort((a, b) => b.targets - a.targets).slice(0, 8);
    const cor = giocatori.filter(p => p.rush_att > 0).sort((a, b) => b.rush_att - a.rush_att).slice(0, 5);
    const lan = giocatori.filter(p => p.pass_yds || p.pass_td).sort((a, b) => (b.pass_yds || 0) - (a.pass_yds || 0)).slice(0, 2);
    const maxT = Math.max(0, ...ric.map(p => p.targets));
    const maxC = Math.max(0, ...cor.map(p => p.rush_att));
    const blocco = (titolo, col, righe) => (righe ? `<div class="live-uso-blocco"><span class="live-uso-titolo">${titolo}</span>${testata(col)}${righe}</div>` : '');
    const lancio = (p) => {
        const s = stato.box?.players?.get(normName(p.name)) || {};
        return `
        <div class="live-uso-qb">
            <span class="live-uso-nome">${esc(p.name)}</span>
            <span class="live-uso-val">${voci([[`${s.pass_comp || 0}/${s.pass_att || 0}`, 'c/a'], [p.pass_yds, 'yd'], [p.pass_td, 'TD'], [s.pass_int, 'INT']])}</span>
        </div>`;
    };
    return `
        ${lan.length ? `<div class="live-uso-blocco"><span class="live-uso-titolo">Passing</span>${testata(['c/a', 'yd', 'TD', 'INT'], 'live-uso-qb')}${lan.map(lancio).join('')}</div>` : ''}
        ${blocco('Targets and catches', ['tgt', 'rec', 'yd', 'TD'], ric.map(p => riga(p.name, p.targets, maxT,
            voci([[p.targets, 'tgt'], [p.rec, 'rec'], [p.rec_yds, 'yd'], [p.rec_td, 'TD']]), p.rec || 0)).join(''))}
        ${blocco('Carries', ['car', 'yd', 'TD'], cor.map(p => riga(p.name, p.rush_att, maxC,
            voci([[p.rush_att, 'car'], [p.rush_yds, 'yd'], [p.rush_td, 'TD']]))).join(''))}`;
}

/**
 * Fumble forzati e recuperati, per id ESPN. Il tabellino non ha i forzati e
 * nei recuperi mescola quelli dei propri: si leggono dalle giocate, dove una
 * revisione al replay ha gia' tolto quelli annullati. Un recupero conta solo
 * se il pallone l'aveva perso l'altra squadra.
 */
function fumbleDaGiocate() {
    const conta = { ff: new Map(), fr: new Map() };
    const lati = [...(stato.box?.usage?.values?.() || [])].map(q => new Set((q.players || []).map(p => p.id)));
    const lato = (id) => lati.findIndex(l => l.has(id));
    const piu = (m, id) => m.set(id, (m.get(id) || 0) + 1);
    for (const p of giocateDi(stato.sel)) {
        const f = p.fumble;
        if (!f) continue;
        if (f.forcedBy) piu(conta.ff, f.forcedBy);
        if (f.recoverer && f.fumbler && lato(f.recoverer) >= 0 && lato(f.recoverer) !== lato(f.fumbler)) piu(conta.fr, f.recoverer);
    }
    return conta;
}

/** La difesa di una squadra: intercetti, sack, fumble e placcaggi. */
function difesaHTML(t, fum) {
    const giocatori = stato.box?.usage?.get(t.abbr)?.players || [];
    const d = giocatori.map(p => ({
        name: p.name, tk: 0, solo: 0, sk: 0, tfl: 0, pd: 0, hit: 0, td: 0, int: 0, intYd: 0, intTd: 0, ...p.def,
        ff: fum.ff.get(p.id) || 0, fr: fum.fr.get(p.id) || 0,
    })).filter(p => p.tk || p.sk || p.tfl || p.pd || p.hit || p.td || p.int || p.ff || p.fr);
    if (!d.length) return '<p class="pm-empty">No stats yet.</p>';

    // Chi ha fatto la giocata c'e' sempre; il limite taglia solo il contorno
    // (passaggi deviati e colpi al QB senza intercetto ne' sack).
    const prendi = (lista, conto, n) => lista.slice(0, Math.max(n, lista.filter(conto).length));
    const cop = prendi(d.filter(p => p.int || p.pd).sort((a, b) => b.int - a.int || b.pd - a.pd), p => p.int, 5);
    const sac = prendi(d.filter(p => p.sk || p.hit).sort((a, b) => b.sk - a.sk || b.hit - a.hit), p => p.sk, 5);
    const fmb = d.filter(p => p.ff || p.fr).sort((a, b) => (b.ff + b.fr) - (a.ff + a.fr));
    const tac = d.filter(p => p.tk).sort((a, b) => b.tk - a.tk || b.solo - a.solo).slice(0, 8);
    const maxS = Math.max(0, ...sac.map(p => p.sk));
    const maxK = Math.max(0, ...tac.map(p => p.tk));

    const blocco = (titolo, col, righe) => (righe ? `<div class="live-uso-blocco"><span class="live-uso-titolo">${titolo}</span>${testata(col, 'live-uso-qb')}${righe}</div>` : '');
    const nuda = (p, v) => `
        <div class="live-uso-qb"><span class="live-uso-nome">${esc(p.name)}</span><span class="live-uso-val">${voci(v)}</span></div>`;
    return `
        ${blocco('Interceptions and passes defended', ['INT', 'PD', 'yd', 'TD'], cop.map(p =>
            nuda(p, [[p.int, 'INT'], [p.pd, 'PD'], [p.intYd, 'yd'], [p.intTd, 'TD']])).join(''))}
        ${blocco('Sacks and QB hits', ['sack', 'hit', 'TFL'], sac.map(p => riga(p.name, p.sk, maxS,
            voci([[p.sk, 'sack'], [p.hit, 'hit'], [p.tfl, 'TFL']]), p.sk)).join(''))}
        ${blocco('Fumbles', ['FF', 'FR', 'TD'], fmb.map(p =>
            nuda(p, [[p.ff, 'FF'], [p.fr, 'FR'], [Math.max(0, p.td - p.intTd), 'TD']])).join(''))}
        ${blocco('Tackles', ['tot', 'solo', 'TFL'], tac.map(p => riga(p.name, p.tk, maxK,
            voci([[p.tk, 'tot'], [p.solo, 'solo'], [p.tfl, 'TFL']]), p.solo)).join(''))}`;
}

/** Il riquadro di una squadra: attacco sopra, difesa sotto, ognuno col suo colore. */
function squadraHTML(t, fum) {
    const lato = (nome, cls, dentro) => `
        <div class="ng-lato ng-lato--${cls}"><h4 class="ng-lato-h">${nome}</h4>${dentro}</div>`;
    const fil = `url('images/filigrana/nfl/${t.abbr.toLowerCase()}.webp')`;
    return `
    <section class="ng-team ng-team--lati">
        <i class="ng-team-fil" style="-webkit-mask-image:${fil};mask-image:${fil}"></i>
        <h3 class="ng-team-h"><img src="${LOGO(t.abbr)}" alt="">${esc(t.name || t.abbr)}</h3>
        ${lato('Offense', 'att', attaccoHTML(t))}
        ${lato('Defense', 'dif', difesaHTML(t, fum))}
    </section>`;
}

/* Le statistiche di squadra di ESPN, tutte, in un ordine che si legge:
   volume, poi passaggi, corse, efficienza e pulizia. `basso`: meglio meno. */
const STATS_SQUADRA = [
    ['totalYards', 'Total yards'], ['totalOffensivePlays', 'Total plays'], ['yardsPerPlay', 'Yards per play'],
    ['firstDowns', 'First downs'], ['firstDownsPassing', 'Passing first downs'], ['firstDownsRushing', 'Rushing first downs'],
    ['firstDownsPenalty', 'First downs by penalty'],
    ['netPassingYards', 'Passing yards'], ['completionAttempts', 'Comp / Att', 'testo'], ['yardsPerPass', 'Yards per pass'],
    ['interceptions', 'Interceptions thrown', 'basso'], ['sacksYardsLost', 'Sacks – yards lost', 'basso'],
    ['rushingYards', 'Rushing yards'], ['rushingAttempts', 'Rushing attempts'], ['yardsPerRushAttempt', 'Yards per rush'],
    ['thirdDownEff', '3rd down', 'testo'], ['fourthDownEff', '4th down', 'testo'], ['redZoneAttempts', 'Red zone (made – att)', 'testo'],
    ['totalDrives', 'Drives'], ['turnovers', 'Turnovers', 'basso'], ['fumblesLost', 'Fumbles lost', 'basso'],
    ['totalPenaltiesYards', 'Penalties – yards', 'basso'], ['defensiveTouchdowns', 'Defensive / ST touchdowns'],
    ['possessionTime', 'Possession', 'testo'],
];
/* Quelle che si leggono per prime, dall'ultima alla prima; le altre a richiesta. */
const PRIME = ['possessionTime', 'turnovers', 'thirdDownEff', 'rushingYards', 'netPassingYards', 'firstDowns', 'totalYards'];
const primo = (v) => { const m = String(v ?? '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : 0; };
/* "4-13" e "22/40" si confrontano sulla percentuale, il possesso sui minuti. */
function valore(k, v) {
    const s = String(v ?? '');
    if (k === 'possessionTime') { const [m, sec] = s.split(':').map(Number); return (m || 0) + (sec || 0) / 60; }
    const m = s.match(/^(\d+)[-/](\d+)$/);
    if (m && ['thirdDownEff', 'fourthDownEff', 'redZoneAttempts', 'completionAttempts'].includes(k)) return +m[2] ? +m[1] / +m[2] : 0;
    return primo(s);
}

function confrontoHTML(g) {
    const a = stato.box?.usage?.get(g.away.abbr)?.teamStats;
    const h = stato.box?.usage?.get(g.home.abbr)?.teamStats;
    if (!a || !h) return '';
    const righe = [...STATS_SQUADRA].sort((x, y) => PRIME.indexOf(y[0]) - PRIME.indexOf(x[0])).map(([k, label, tipo]) => {
        if (a[k] == null && h[k] == null) return '';
        const va = valore(k, a[k]), vh = valore(k, h[k]);
        const tot = va + vh;
        const pct = tot > 0 ? Math.round((va / tot) * 100) : 50;
        const basso = tipo === 'basso';
        const vinceA = va === vh ? null : basso ? va < vh : va > vh;
        return `
        <div class="live-cmpteam-row${PRIME.includes(k) ? '' : ' is-extra'}">
            <span class="live-cmpteam-val${vinceA === true ? ' is-top' : ''}">${esc(a[k] ?? '–')}</span>
            <span class="live-cmpteam-mid">
                <span class="live-cmpteam-label">${label}${basso ? '<i class="live-cmpteam-giu" title="lower is better">↓</i>' : ''}</span>
                <span class="live-cmpteam-bar"><i class="live-cmpteam-fill${basso ? ' is-inverse' : ''}" style="width:${pct}%"></i></span>
            </span>
            <span class="live-cmpteam-val live-cmpteam-val--r${vinceA === false ? ' is-top' : ''}">${esc(h[k] ?? '–')}</span>
        </div>`;
    }).join('');
    return `
    <section class="live-cmpteam ng-cmp">
        <div class="live-cmpteam-head">
            <span><img src="${LOGO(g.away.abbr)}" alt="">${esc(g.away.abbr)}</span>
            <span class="live-cmpteam-title">Team stats</span>
            <span>${esc(g.home.abbr)}<img src="${LOGO(g.home.abbr)}" alt=""></span>
        </div>
        ${righe}
        <button type="button" class="gd-tutte" data-gd-tutte="1"><span>All team stats</span><span>Show less</span></button>
    </section>`;
}

function statsHTML(g) {
    if (g.state === 'pre') {
        return '';
    }
    if (!stato.box) return '<p class="pm-empty">Box score not available right now.</p>';
    const fum = fumbleDaGiocate();
    return `
    <div class="ng-teams ng-teams--lati">${squadraHTML(g.away, fum)}${squadraHTML(g.home, fum)}</div>
    ${confrontoHTML(g)}`;
}

/* ─── Aggiornamento dal vivo ───────────────────────────────────────────── */

/*
 * Il passo si sceglie a ogni giro, su com'e' la giornata:
 *  - la partita scelta e' in corso → 20 s: il campo e' quello che si guarda,
 *    e un giro senza giocate nuove costa solo tabellone + coda (~25 KB);
 *  - in corso ce ne sono altre → 30 s, per pillole e tabellone di destra;
 *  - nessuna in corso ma ne restano da giocare → si dorme fino al kickoff
 *    della prima, poi un giro al minuto finche' ESPN non la da' cominciata.
 *    Prima qui il polling non partiva affatto: aperta la pagina alla vigilia
 *    del Monday Night, restava ferma su "pre" per tutta la partita;
 *  - tutte finite → ci si ferma.
 * A scheda nascosta non si gira; tornandoci, se l'ultimo giro e' vecchio
 * si aggiorna SUBITO invece di aspettare il prossimo. setTimeout e non
 * setInterval: un giro lento (tre richieste da 8 s di scadenza) non deve
 * accavallarsi col successivo.
 */
const GIRO_LIVE_MS = 20000;
const GIRO_MS = POLL_MS;
const ATTESA_KICKOFF_MS = 60000;
const RIPRESA_MS = 10000;
const SONNO_MAX_MS = 6 * 3600e3;
// Un kickoff piu' vecchio di cosi' e ancora "pre" e' una partita rinviata:
// non si resta a guardarla un giro al minuto per sempre.
const RINVIO_MS = 4 * 3600e3;

function prossimoGiro() {
    if (DEMO) return 8000;
    const gs = stato?.games || [];
    if (gs.find(g => String(g.eventId) === stato.sel)?.state === 'in') return GIRO_LIVE_MS;
    if (gs.some(g => g.state === 'in')) return GIRO_MS;
    const ora = Date.now();
    const kick = gs.filter(g => g.state === 'pre').map(g => Date.parse(g.date))
        .filter(t => Number.isFinite(t) && t > ora - RINVIO_MS);
    if (!kick.length) return null;
    const primo = Math.min(...kick);
    return primo > ora ? Math.min(primo - ora + 5000, SONNO_MAX_MS) : ATTESA_KICKOFF_MS;
}

function avviaPolling(subito = false) {
    fermaPolling();
    if (!stato) return;
    if (subito) giro(); else programma();
}
function programma() {
    if (!stato || stato.timer) return;
    const ms = prossimoGiro();
    if (ms != null) stato.timer = setTimeout(giro, ms);
}
function fermaPolling() {
    if (stato?.timer) clearTimeout(stato.timer);
    if (stato) stato.timer = null;
}

async function giro() {
    const st = stato;
    if (!st) return;
    st.timer = null;
    if (!(location.hash || '').startsWith('#nfl-games')) return;   // si riparte rientrando
    if (document.hidden || st.inGiro) return;                         // riparte da visibilitychange
    st.inGiro = true;
    const mio = gettone;
    try {
        const dati = await getWeekGames(st.anno, st.week, st.tipo).catch(() => null);
        if (mio !== gettone) return;
        if (dati?.games?.length) { st.games = dati.games; aggiornaPillole(); }
        // la prima partita e' cominciata mentre si guardava la parete: si va li'
        if (!st.sel && !daGiocare()) await scegliPartita((st.games.find(g => g.state !== 'pre') || st.games[0]).eventId);
        else await aggiornaPartita(false);
        st.ultimoGiro = Date.now();
    } finally {
        st.inGiro = false;
        if (mio === gettone && st === stato) programma();
    }
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden || !stato || stato.inGiro) return;
    if (!(location.hash || '').startsWith('#nfl-games')) return;
    avviaPolling(Date.now() - stato.ultimoGiro > RIPRESA_MS);
});

/** Solo numeri e stato nelle pillole: la fila non si rifa', resta dov'era. */
function aggiornaPillole() {
    aggiornaLato();
    const fila = document.querySelector('#nfl-games .ng-games');
    if (!fila) return;
    for (const g of stato.games) {
        const b = fila.querySelector(`[data-ng-ev="${CSS.escape(String(g.eventId))}"]`);
        if (!b) continue;
        const nuovo = document.createElement('div');
        nuovo.innerHTML = pilloraHTML(g).trim();
        const n = nuovo.firstElementChild;
        if (b.className.replace(' active', '') !== n.className || b.innerHTML !== n.innerHTML) {
            const attiva = b.classList.contains('active');
            b.className = n.className + (attiva ? ' active' : '');
            b.innerHTML = n.innerHTML;
        }
    }
}

/* ─── Il tabellone di destra: tutte le partite, per orario d'inizio ───────
 *
 * Le pillole in testa dicono "quali partite ci sono", ma per sapere come sta
 * andando la giornata bisognava scorrerle di lato una per una. Qui le partite
 * stanno tutte in colonna, compatte come i tabellini a lato di ESPN, divise
 * per FASCIA ORARIA d'inizio (ora italiana): in alto quelle cominciate prima,
 * sotto quelle dopo. Su ogni schermo è un pannello che esce da destra,
 * aperto dalla linguetta "Scores" sul bordo dello schermo — la stessa di
 * "Next up" nel Live (scelta dell'utente: la colonna fissa su desktop e il
 * tasto in fondo alle pillole non gli piacevano). Sulla linguetta, quante
 * partite sono in corso.
 *
 * Si aggiorna con lo stesso polling delle pillole, e solo se è cambiato
 * qualcosa: rifacendolo a ogni giro si perdeva il punto della lista. */

const fmtRoma = (d, opz) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', ...opz }).format(d);

/** Falso finche' ESPN non sa chi gioca (turni di playoff futuri). */
const haSquadre = (g) => !!(getTeamIdentity(g.away.abbr) || getTeamIdentity(g.home.abbr));

/** La fascia: giorno e ora di inizio, in ora italiana. */
function fascia(g) {
    const d = new Date(g.date);
    if (Number.isNaN(d.getTime())) return { key: 'tbd', label: 'Time TBD' };
    const giorno = fmtRoma(d, { weekday: 'short', day: 'numeric', month: 'short' });
    // playoff ancora senza squadre: l'ora di ESPN e' un segnaposto
    if (!haSquadre(g)) return { key: giorno, label: giorno };
    const ora = fmtRoma(d, { hour: '2-digit', minute: '2-digit', hour12: false });
    return { key: `${giorno} ${ora}`, label: `${giorno} · ${ora}` };
}

/** "13:16 - 3rd" di ESPN diventa "3rd 13:16": prima il quarto, come in TV. */
function statoLato(g) {
    if (g.state === 'pre') return { testo: g.tv || '', cls: 'pre' };
    if (g.state === 'post') return { testo: /^final/i.test(g.status) ? g.status : 'Final', cls: 'post' };
    const m = String(g.status || '').match(/^(\d{1,2}:\d{2})\s*-\s*(.+)$/);
    return { testo: m ? `${m[2]} ${m[1]}` : (g.status || 'Live'), cls: 'in' };
}

function rigaLato(t, g, lato) {
    const altro = lato === 'home' ? g.away : g.home;
    const perde = g.state === 'post' && t.score != null && altro.score != null && t.score < altro.score;
    const punti = g.state !== 'pre' && t.score != null;
    return `<span class="ng-sb-t${perde ? ' is-loser' : ''}">
        <img src="${LOGO(t.abbr)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <b>${esc(t.abbr)}</b>${t.record ? `<small>${esc(t.record)}</small>` : ''}
        <i>${punti ? t.score : ''}</i>
    </span>`;
}

function partitaLato(g) {
    const st = statoLato(g);
    const ev = String(g.eventId);
    return `
    <button type="button" class="ng-sb ng-sb--${g.state}${ev === stato?.sel ? ' active' : ''}" data-ng-ev="${esc(ev)}"${haSquadre(g) ? '' : ' disabled'}
            title="${esc(g.away.name)} at ${esc(g.home.name)}">
        ${rigaLato(g.away, g, 'away')}
        ${rigaLato(g.home, g, 'home')}
        <span class="ng-sb-st ng-sb-st--${st.cls}">${esc(st.testo)}</span>
    </button>`;
}

function latoHTML() {
    if (!stato?.games.length) return '';
    // L'ordine viene da getWeekGames (per data): le fasce escono già in fila.
    const fasce = [];
    for (const g of stato.games) {
        const f = fascia(g);
        const ultima = fasce[fasce.length - 1];
        if (ultima?.key === f.key) ultima.games.push(g);
        else fasce.push({ ...f, games: [g] });
    }
    return fasce.map(f => {
        const live = f.games.filter(g => g.state === 'in').length;
        const finite = f.games.every(g => g.state === 'post');
        const nota = live ? `<span class="ng-sb-live">${live} live</span>` : finite ? '<span>Final</span>' : '';
        return `
        <section class="ng-sb-slot">
            <h3 class="ng-sb-slot-h"><span>${esc(f.label)}</span>${nota}</h3>
            ${f.games.map(partitaLato).join('')}
        </section>`;
    }).join('');
}

function aggiornaLato() {
    const lista = document.querySelector('#nfl-games .ng-side-list');
    if (!lista) return;
    const tab = document.querySelector('#nfl-games .ng-side-tab');
    if (tab) {
        const live = stato?.games.filter(g => g.state === 'in').length || 0;
        const n = tab.querySelector('.ng-side-tab-n');
        n.hidden = !live;
        n.textContent = live ? String(live) : '';
        tab.setAttribute('aria-label', live ? `Scores, ${live} live` : 'Scores');
    }
    const nuovo = latoHTML();
    if (lista.dataset.firma === nuovo) return;
    const su = lista.scrollTop;
    lista.innerHTML = nuovo;
    lista.dataset.firma = nuovo;
    lista.scrollTop = su;
}

/** La partita scelta resta visibile nella colonna, senza muovere la pagina. */
function tieniInVistaLato(b) {
    const lista = b?.closest('.ng-side-list');
    if (!lista || !lista.clientHeight) return;
    const r = b.getBoundingClientRect(), l = lista.getBoundingClientRect();
    if (r.top < l.top) lista.scrollTop -= l.top - r.top + 40;
    else if (r.bottom > l.bottom) lista.scrollTop += r.bottom - l.bottom + 12;
}

function apriLato(sez, apri, frecce = false) {
    const lato = sez?.querySelector('.ng-side');
    if (!lato) return;
    const scrim = sez.querySelector('.ng-side-scrim');
    lato.classList.toggle('is-open', apri);
    lato.setAttribute('aria-hidden', String(!apri));
    sez.querySelector('.ng-side-tab')?.setAttribute('aria-expanded', String(apri));
    if (scrim) scrim.hidden = !apri;
    document.body.classList.toggle('ng-side-lock', apri);
    if (apri) {
        tieniInVistaLato(lato.querySelector('.ng-sb.active'));
        lato.querySelector(frecce ? '[data-ng-passo]:not(:disabled)' : '.ng-side-close')?.focus({ preventScroll: true });
    }
}

/**
 * Col dito il pannello segue il trascinamento verso destra, come quello del
 * Live: lasciato oltre un quarto della sua larghezza si chiude, se no torna
 * al suo posto. Solo in orizzontale: in verticale scorre la lista.
 */
function trascinaLato(sez, lato) {
    let x0 = null, y0 = null, dx = 0, orizzontale = null;
    lato.addEventListener('touchstart', (e) => {
        const t = e.touches[0];
        x0 = t.clientX; y0 = t.clientY; dx = 0; orizzontale = null;
    }, { passive: true });
    lato.addEventListener('touchmove', (e) => {
        if (x0 == null) return;
        const t = e.touches[0];
        const mx = t.clientX - x0, my = t.clientY - y0;
        if (orizzontale == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) orizzontale = Math.abs(mx) > Math.abs(my);
        if (!orizzontale) return;
        dx = Math.max(0, mx);
        lato.style.transition = 'none';
        lato.style.transform = `translateX(${dx}px)`;
    }, { passive: true });
    lato.addEventListener('touchend', () => {
        if (x0 == null) return;
        lato.style.transition = '';
        lato.style.transform = '';
        if (orizzontale && dx > lato.offsetWidth * 0.25) apriLato(sez, false);
        x0 = null;
    });
}

let latoGlobale = false;
function bindSide(sez) {
    const lato = sez.querySelector('.ng-side');
    lato?.setAttribute('aria-hidden', 'true');
    sez.querySelector('.ng-side-tab')?.addEventListener('click', () => apriLato(sez, true));
    sez.querySelector('.ng-side-close')?.addEventListener('click', () => apriLato(sez, false));
    sez.querySelector('.ng-side-scrim')?.addEventListener('click', () => apriLato(sez, false));
    sez.querySelector('.ng-side-w')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ng-passo]');
        if (b) passaGiornata(sez, +b.dataset.ngPasso);
    });
    sez.querySelector('.ng-side-list')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ng-ev]');
        if (!b) return;
        // Il pannello copre la partita: scelta fatta, si chiude.
        apriLato(sez, false);
        if (b.dataset.ngEv === stato?.sel) return;
        // dalla parete serve un passo di cronologia, o indietro uscirebbe dalla pagina
        if (!stato.sel) location.hash = `#nfl-games/${stato.anno}/${stato.tipo}/${stato.week}/${b.dataset.ngEv}`;
        else scegliPartita(b.dataset.ngEv);
    });
    if (lato) trascinaLato(sez, lato);
    if (latoGlobale) return;
    latoGlobale = true;
    const chiudi = () => apriLato(document.getElementById('nfl-games'), false);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') chiudi(); });
    addEventListener('hashchange', () => { if (!(location.hash || '').startsWith('#nfl-games')) chiudi(); });
}
