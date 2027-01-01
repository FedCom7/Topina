/**
 * Topina League — SPA Router & Init
 */
// la home: home.js costruisce il mosaico, home-v2.js lo rimaneggia
import { initHomeV2, homeAperta, tieniScheletro } from './sections/home-v2.js?v=148';
import { initGameCenter } from './sections/game-center.js?v=1004';

import { initStandings, initPlayoffs } from './sections/standings.js?v=902';
import { initSchedule } from './sections/schedule.js?v=31';
import { initDraft } from './sections/draft.js?v=936';
import { initDraftGrades } from './sections/draftgrades.js?v=956';
import { initDraftReview } from './sections/draft-review.js?v=49';
import { initDraftAnalysis } from './sections/draft-analysis.js?v=5';
import { initProjections } from './sections/projections.js?v=751';
import { initManagerDna } from './sections/managerdna.js?v=180';
import { initManagerDnaTeam } from './sections/managerdna-team.js?v=947';
import { initDraftGradeTeam } from './sections/draftgrade-team.js?v=951';
import { initPlayerPage } from './sections/player-page.js?v=1196';
import { initNflTeamPage } from './sections/nfl-team-page.js?v=1288';
import { initNflGames } from './sections/nfl-games.js?v=77';
import { initNflTactics } from './sections/nfl-tactics.js?v=69';
import { initNflHonors } from './sections/nfl-honors.js?v=21';
import { initNflAnalysis } from './sections/nfl-analysis.js?v=8';
import { initNflPlayoffs } from './sections/nfl-playoffs.js?v=5';
import { initNflRivalries } from './sections/nfl-rivalries.js?v=3';
import { initNflCollege } from './sections/nfl-college.js?v=1';
import { initNflRosters } from './sections/nfl-rosters.js?v=1';
import { initNflDraft } from './sections/nfl-draft.js?v=1';
import { initPlayersSearch } from './sections/players-search.js?v=1035';
import { initStats } from './sections/stats.js?v=1064';
import { initHistory } from './sections/history.js?v=885';
import { initHonors } from './sections/honors.js?v=876';
import { initAllPro } from './sections/allpro.js?v=880';
import { initLockerRoom } from './sections/locker-room.js?v=20';
import { initHallOfFame } from './sections/halloffame.js?v=894';
import { initTeam } from './sections/team.js?v=974';
import { initTeams } from './sections/teams.js?v=865';
import { initGame } from './sections/game.js?v=968';
import { initAnalysis } from './sections/analysis.js?v=1022';
import { initWaivers } from './sections/waivers.js?v=253';
// Players, Trends e NFL Teams: ognuna raccoglie piu' viste (ui/viste.js)
import { initPlayers, initTrends, initNflTeams } from './sections/players-hub.js?v=73';

import { initMagazine } from './sections/magazine.js?v=919';
import { initLive } from './sections/live.js?v=1319';
import { avviaNightRecap } from './sections/night-recap.js?v=117';
import { avviaEsitoSettimana } from './sections/week-result.js?v=69';
import { avviaCerimonia } from './ui/honors-avvio.js?v=55';
import { temaPerPagina, salaBuia } from './ui/tema-pagina.js?v=8';
import { initSettings } from './sections/settings.js?v=15';
import { initNavbar } from './ui/navbar.js?v=798';
import { startAutoAbbr } from './utils/team-abbr.js?v=502';
import { startLoadingArt } from './ui/spinner.js?v=16';
import { startPracticeLoaders } from './ui/loading-practice.js?v=4';
import { marcaCaricamenti, caricaPagina } from './ui/carica-pagina.js?v=13';
import { tieni as tieniSipario, rilasciaQuandoPronta } from './ui/sipario.js?v=4';
import { controllaApertura, siGiocaOra, siGiocaTardi } from './utils/apertura-live.js?v=9';
import { sectionIdFor, activateSection } from './utils/route.js?v=4';

const SECTIONS = {
    'home': initHomeV2,
    'game-center': initGameCenter,
    'schedule': initSchedule,
    'standings': initStandings,
    'playoffs': initPlayoffs,
    'teams': initTeams,
    'analysis': initAnalysis,
    'leaders': initPlayers,
    'waivers': initWaivers,
    'trends': initTrends,
    'depth': initNflTeams,
    // i vecchi indirizzi: la pagina unita apre la vista giusta da sola
    'playerstats': initPlayers,
    'offenses': initNflTeams,
    'draft': initDraft,
    'draftgrades': initDraftGrades,
    'draftreview': initDraftReview,
    'draftanalysis': initDraftAnalysis,
    'projections': initProjections,
    'managerdna': initManagerDna,
    'stats': initStats,
    'history': initHistory,
    'honors': initHonors,
    'allpro': initAllPro,
    'halloffame': initHallOfFame,
    'locker-room': initLockerRoom,
    'magazine': initMagazine,
    'players': initPlayersSearch,
    'live': initLive,
    'settings': initSettings,
};

// Sezioni raggiungibili solo dai dropdown: nel nav si evidenzia la voce madre
const NAV_PARENT = {
    'honors': 'history',
    'allpro': 'history',
    'halloffame': 'history',
    'locker-room': 'teams',
    'draftgrades': 'draft',
    'draftreview': 'draft',
    'draftanalysis': 'draft',
    'projections': 'draft',
    'managerdna': 'draft',
    'playoffs': 'standings',
    'magazine': 'game-center',
    'schedule': 'game-center',
    'waivers': 'leaders',
    'playerstats': 'leaders',
    'trends': 'leaders',
    'depth': 'leaders',
    'offenses': 'leaders',
    'stats': 'history',
};

// Le pagine con piu' viste: #depth/offenses e' la pagina `depth`, e la vista la
// legge lei dall'indirizzo.
const CON_VISTE = new Set(['leaders', 'trends', 'depth', 'locker-room', 'game-center', 'schedule']);

const TEAM_KEYS_NAV = new Set(['team-capi', 'team-lasers', 'team-oscurus', 'team-sommo']);

function getSection() {
    const hash = location.hash.slice(1) || 'home';
    if (TEAM_KEYS_NAV.has(hash)) return hash;
    if (hash.startsWith('game/')) return hash; // #game/{year}/{week}/{idx}
    if (hash.startsWith('draftgrades/')) return hash; // #draftgrades/{year}/{teamKey}
    if (hash.startsWith('managerdna/')) return hash; // #managerdna/{teamKey}
    if (hash.startsWith('player/')) return hash; // #player/{year}/{pos}/{nome}
    if (hash.startsWith('nfl-team/')) return hash; // #nfl-team/{abbr}/{anno?}
    if (hash === 'nfl-games' || hash.startsWith('nfl-games/')) return hash; // #nfl-games/{anno}/{tipo}/{week}/{ev?}
    if (hash === 'nfl-tactics' || hash.startsWith('nfl-tactics/')) return hash; // #nfl-tactics/{sigla}/{anno}
    if (hash === 'nfl-playoffs' || hash.startsWith('nfl-playoffs/')) return hash; // #nfl-playoffs/{sigla?}
    if (hash === 'nfl-rivalries' || hash.startsWith('nfl-rivalries/')) return hash; // #nfl-rivalries/{CHI-GB?}
    if (hash === 'nfl-college' || hash === 'nfl-rosters') return hash;
    if (hash === 'nfl-draft' || hash.startsWith('nfl-draft/')) return hash; // #nfl-draft/{anno?}
    if (hash === 'nfl-analysis' || hash.startsWith('nfl-analysis/')) return hash; // #nfl-analysis/{anno?}
    if (hash === 'nfl-honors' || hash.startsWith('nfl-honors/')) return hash; // #nfl-honors/{sigla?}
    const radice = hash.split('/')[0];
    if (CON_VISTE.has(radice)) return radice; // #leaders/stats, #trends/signals, #depth/offenses, #locker-room/sommo, #game-center/2023/17, #schedule/2025/14
    return SECTIONS[hash] ? hash : 'home';
}

/*
 * Zoom spento su tutto il sito da telefono.
 *
 * Le pagine sono gia' disegnate per lo schermo stretto: il pizzico non serviva
 * a leggere niente e partiva per sbaglio in mezzo a uno swipe o a un tocco, sul
 * Live come altrove. Su desktop non cambia niente — lo zoom del browser (ctrl
 * e rotella) non passa di qui.
 *
 * Quattro pezzi, perche' nessun browser li guarda tutti:
 *
 *  - il `meta viewport` in `index.html` — ferma il pizzico su Android e su
 *    qualunque cosa non sia WebKit;
 *  - `touch-action` in CSS (su `body`) — si prende il doppio tocco;
 *  - `gesturestart` — l'appiglio di Safari, che il meta lo ignora dal 2016;
 *  - il secondo dito su `touchstart` — rete di sicurezza per i casi in cui
 *    `gesturestart` non arriva affatto: WebView, "richiedi sito desktop", e
 *    ogni browser non-Safari su iPhone. E' un evento proprietario di WebKit,
 *    dove non c'e' non lo sostituisce nessuno.
 *
 * Il guardiano su `touchstart` lascia passare tutto quello che ha UN dito solo,
 * cioe' ogni scorrimento e ogni swipe del Live: interviene solo quando le dita
 * diventano due, che a quel punto e' un pizzico e nient'altro.
 */
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev =>
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));

document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault();
}, { passive: false });

function navigate() {
    const active = getSection();
    const isTeam = TEAM_KEYS_NAV.has(active);
    const isGame = active.startsWith('game/');
    const isDGTeam = active.startsWith('draftgrades/');
    const isDnaTeam = active.startsWith('managerdna/');
    const isPlayer = active.startsWith('player/');
    const isNflTeam = active.startsWith('nfl-team/');
    const isNflGames = active.startsWith('nfl-games');
    const isNflTactics = active.startsWith('nfl-tactics');
    const isNflHonors = active.startsWith('nfl-honors');
    const isNflAnalysis = active.startsWith('nfl-analysis');
    const isNflPlayoffs = active.startsWith('nfl-playoffs');
    const isNflRivalries = active.startsWith('nfl-rivalries');
    const isNflCollege = active === 'nfl-college', isNflRosters = active === 'nfl-rosters', isNflDraft = active.startsWith('nfl-draft');
    // La mappa hash -> sezione sta in js/utils/route.js, non qui: la usa anche
    // il caricamento a pagina piena in index.html, che gira prima di app.js.
    const sezId = sectionIdFor(active);
    activateSection(sezId);
    // sulla home e sul Live il sipario non si vede: li' fa da sipario lo scheletro
    document.documentElement.classList.toggle('sipario-home', sezId === 'home' || sezId === 'live');
    // Game Day ha una barra sua: titolo della giornata al posto di impostazioni
    // e ricerca (vedi `.pg-gameday` in main.css). Fuori di li' si toglie.
    // Sull'html e non sul body: al caricamento la mette gia' l'head.
    document.documentElement.classList.toggle('pg-gameday', isNflGames);
    temaPerPagina(isNflGames);
    salaBuia(sezId === 'halloffame' || sezId === 'locker-room');

    // Update nav — team pages mantengono "Teams" evidenziato,
    // le voci da dropdown evidenziano la voce madre
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    const navTarget = isTeam ? 'teams' : isGame ? 'game-center' : (isDGTeam || isDnaTeam) ? 'draft' : (isPlayer || isNflTeam || isNflGames || isNflTactics || isNflHonors || isNflAnalysis || isNflPlayoffs || isNflRivalries || isNflCollege || isNflRosters || isNflDraft) ? 'players' : (NAV_PARENT[active] || active);
    document.querySelector(`.nav-link[data-section="${navTarget}"]`)?.classList.add('active');

    // Close mobile menu
    document.querySelector('.nav-links')?.classList.remove('open');

    // Init section
    if (isTeam) {
        initTeam();
    } else if (isGame) {
        initGame();
    } else if (isDGTeam) {
        initDraftGradeTeam();
    } else if (isDnaTeam) {
        initManagerDnaTeam();
    } else if (isPlayer) {
        initPlayerPage();
    } else if (isNflTeam) {
        initNflTeamPage();
    } else if (isNflGames) {
        initNflGames();
    } else if (isNflTactics) {
        initNflTactics();
    } else if (isNflHonors) {
        initNflHonors();
    } else if (isNflAnalysis) {
        initNflAnalysis();
    } else if (isNflPlayoffs) {
        initNflPlayoffs();
    } else if (isNflRivalries) {
        initNflRivalries();
    } else if (isNflCollege) {
        initNflCollege();
    } else if (isNflRosters) {
        initNflRosters();
    } else if (isNflDraft) {
        initNflDraft();
    } else {
        SECTIONS[active]?.();
    }

    // la pagina intera che carica: l'allenamento al posto dello spinner (non sulla home)
    caricaPagina(document.getElementById(sezId));

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'instant' });
}

// Hamburger
document.getElementById('nav-hamburger')?.addEventListener('click', () => {
    document.querySelector('.nav-links')?.classList.toggle('open');
});

// Route on hash change and initial load
window.addEventListener('hashchange', () => {
    if (!recapInAttesa || suGameDay()) return navigate();
    // si passa da Game Day al resto del sito: e' come aprirlo adesso
    recapInAttesa = false;
    avviaRecap();
    navigate();
    rilasciaQuandoPronta('pagina');
});

/** Game Day e' una pagina a parte: li' Night Recap, Final Whistle e Honors non
 *  partono, aspettano che si passi al resto del sito (chiesto dall'utente, 2026-12-30). */
const suGameDay = () => getSection().startsWith('nfl-games');
let recapInAttesa = false;

/** Le scene che partono da sole aprendo il sito, in quest'ordine. */
function avviaRecap() {
    /*
     * Il Night Recap PRIMA di tutto il resto.
     *
     * Alza un sipario opaco sopra la pagina, e dev'essere la prima cosa che
     * accade: sotto, `navigate()` disegna la home, e la home mostra il
     * punteggio nel banner. Tutta la suspense del replay sta nel non averlo
     * ancora visto, quindi un solo `await` prima di questa riga la brucerebbe.
     * `avviaNightRecap()` e' sincrona fino al sipario e non fa nessuna
     * richiesta di rete: i dati arrivano dietro, e se non c'e' nulla da
     * rivedere il sipario si abbassa da solo. Chi non ha scelto una squadra
     * del cuore, o ha gia' guardato oggi, non se ne accorge nemmeno.
     */
    avviaNightRecap();
    /*
     * Subito dopo, e per la stessa ragione, Final Whistle: "hai vinto / hai
     * perso" la prima volta che si entra dopo che una giornata e' stata
     * chiusa. Anche lei alza il suo sipario in modo sincrono, ma SOTTO quello
     * del Night Recap: se partono tutti e due, prima la notte, poi l'esito.
     */
    avviaEsitoSettimana();
    // Ultima delle tre: la cerimonia degli Honors, il martedi' dopo i playoff.
    avviaCerimonia();
    /*
     * Il sipario d'apertura e' UNO (ui/sipario.js, scritto in index.html) e lo
     * tiene anche la pagina, finche' la sezione aperta non ha finito di
     * caricare: abbassandosi prima si vedeva sotto il "Loading..." della home,
     * cioe' un secondo caricamento dopo il primo. Solo se e' gia' su: chi non
     * ha una squadra del cuore non ha sipario e vede il caricamento della
     * pagina e basta.
     */
    tieniSipario('pagina');
}

/**
 * Avvio. Non basta ascoltare DOMContentLoaded: data.js risolve le stagioni da
 * Firebase con un top-level await, quindi questo modulo può essere eseguito
 * quando l'evento è GIÀ scattato — in quel caso il listener non partirebbe mai
 * e la pagina iniziale resterebbe in "Loading...".
 */
function boot() {
    if (suGameDay()) recapInAttesa = true;
    else avviaRecap();
    initNavbar();
    startAutoAbbr();
    startLoadingArt();
    startPracticeLoaders();
    marcaCaricamenti();
    /*
     * Mentre si gioca, aprendo l'app si va sul Live (utils/apertura-live.js).
     * La domanda e' partita da index.html, che ha gia' stampato lo scheletro
     * giusto. Si decide prima di disegnare, o la home lampeggerebbe e
     * partirebbero i suoi caricamenti per niente. `replaceState` e non `location.hash`: il
     * tasto indietro non deve riportare a una home mai vista. I due sipari
     * sopra sono gia' alzati e non dipendono da questa risposta.
     */
    if (!controllaApertura()) {
        navigate();
        rilasciaQuandoPronta('pagina');
        return;
    }
    const hash = location.hash;
    siGiocaOra().catch(() => false).then((live) => {
        // nel frattempo ha toccato una voce del menu: ha gia' scelto lui
        // (e `hashchange` ha gia' disegnato la sua sezione)
        if (location.hash !== hash) return rilasciaQuandoPronta('pagina');
        if (live) history.replaceState(null, '', '#live');
        navigate();
        rilasciaQuandoPronta('pagina');
        // ESPN puo' dire tardi che si gioca: al Live si entra dalla scritta
        // dello scheletro o, a home gia' aperta, dalla card del Game Center
        if (!live) import('./ui/tuffo-card.js?v=1').then(m => m.portaAlLive(homeAperta, siGiocaTardi(), tieniScheletro))
            .catch(e => console.warn('[apertura]', e.message));
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}

// Il tema di Natale si scarica solo nel suo periodo: la classe la mette il
// <head> di index.html guardando la data.
if (document.documentElement.classList.contains('natale') && !document.documentElement.dataset.temaTolto) {
    import('./ui/natale.js?v=20').then(m => m.avviaNatale())
        .catch(e => console.warn('[natale]', e.message));
}
