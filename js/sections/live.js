/**
 * Live Matchup Center — route #live.
 *
 * Le fonti, in ordine:
 *   1. API della lega ESPN letta dal browser (js/data/espn-fantasy.js), ogni
 *      30 secondi. Da quando la lega è pubblica non servono cookie né Worker.
 *      Dà formazioni sempre aggiornate, proiezioni prima del kickoff e punti
 *      ufficiali durante le partite.
 *   2. Firebase, se l'API non risponde: è l'archivio delle settimane chiuse,
 *      scritto una volta a settimana dall'Action.
 *   3. Tabellino ufficiale ESPN (js/data/espn-boxscore.js), se una partita è
 *      cominciata ma nessuno ha ancora punti — vuol dire che chi doveva darceli
 *      non sta rispondendo.
 *
 * Come si vede lo decide la pagina Settings (`vistaLive()`): il campo sta qui, la formazione a tutto schermo e il campo
 * dipinto in ui/live-lame.js e ui/live-sezioni.js, e si scarica solo quella scelta. Tutte leggono lo stesso stato
 * (`statoLive`, descritto in ui/live-scena.js) e tutte rispondono agli stessi quattro comandi: aggiorna, mostra,
 * bersaglio, palco. Tabellone, confronto, race, giocate e "Inside the game" sono gli stessi per tutte.
 *
 * Non si inventano mai dati: se non c'è niente da mostrare si dice.
 */

import { fetchFantasyData, fetchDraftData, displayName, CURRENT_SEASON, getSeasonConfig } from '../data.js?v=601';
import { TEAM_KEYS, TEAM_PALETTE } from '../data/team-config.js?v=539';
import { TEAMS } from './team.js?v=972';
import { getWeekSchedule, canonAbbr } from '../data/nfl-schedule.js?v=561';
import { fetchPlays, fetchPlaysTail, resolveAthlete, fetchSituation } from '../data/nfl-plays.js?v=580';
import { fieldStripHTML, yardCalcio } from '../ui/field-strip.js?v=196';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { scorePlay, scoreWeeklyStats } from '../data/scoring.js?v=594';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { fetchBoxscoreTotals, normName } from '../data/espn-boxscore.js?v=584';
import { fetchLeagueWeek, teamAbbrFromName, teamNameFromAbbr, fillMissingProjections } from '../data/espn-fantasy.js?v=184';
import { applyDraftLineups } from '../data/draft-lineups.js?v=52';
import { PLAYER_ID_MAP, ESPN_TEAM_IDS } from '../data/player-map.js?v=513';
import { statoPartita, drivesDi } from '../data/campo-partita.js?v=57';
import { initPlayerModal } from '../components/player-modal.js?v=907';
import { registroLega, notizieVive, ultimeNotizie } from '../data/record-battuti.js?v=4';
import { notiziaHTML, targaHTML, idrataNotizie, mandaInOnda, fermaOnda } from '../ui/breaking.js?v=4';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { cacheGet, cacheSet } from '../utils/storage.js?v=22';
import { episodiFisici, fetchNotizie } from '../data/infortuni-partita.js?v=4';
import { getWinProbCalib, matchupWinProb, puntiAttesi } from '../data/win-prob.js?v=3';
import { scheletroLive, svanisci, ricordaSfida } from '../ui/live-scheletro.js?v=3';
import { rilasciato } from '../ui/sipario.js?v=4';
import { inVetrina } from '../utils/vetrina.js?v=1';
import { squadraPreferita, vistaLive } from '../utils/preferenze.js?v=2';
import { creaFx } from '../ui/live-feste.js?v=3';
import { aggiornaPartita } from '../ui/live-partita.js?v=5';
import { duoHTML, aggiornaDuo, confrontoHTML, aggiornaConfronto, aggiornaUltima, pancaHTML, aggiornaPanca, aggiornaFeed, raceSVG, menuHTML, legaMenu, segnaMenu, colori, filigrana, logoNfl, stretto, inPiedi, fermo } from '../ui/live-scena.js?v=3';
import { costruisciRace, asseVivo, curvaPrevista } from '../data/live-race.js?v=5';
import { prossimiDi } from '../data/next-up.js?v=3';
import { aggiornaPannello } from '../ui/next-up-panel.js?v=3';
import { statRingHTML as anelloHTML, statValue } from '../ui/stat-ring.js?v=1';


const POLL_MS = 30000;

// Settimana di lega in corso: la dice l'API (status.currentMatchupPeriod) alla
// prima lettura, poi si riusa per non richiederla a ogni giro.
let espnWeek = null;
let settimanaTrattenuta = false;   // la giornata chiusa resta in vetrina fino a martedi' alle 14

/** Gli eventi che contano anche quando non portano punti (`detectEvents`). */
const BIG_EVENTS = new Set(['pass_td', 'rush_td', 'rec_td', 'ret_td', 'fum_td', 'def_td', 'def_ret_td',
    'pass_int', 'fum_lost', 'safety', 'fg_50_plus']);

let prevSnapshot = null;   // { playerName: { pts, stats } }
let daRivedere = null;     // giocate perse fra due visite, in attesa del disegno
let recDemoFatta = false;  // ?recdemo= parte una volta per caricamento
let fxDemoFatta = false;   // ?fxdemo=, come sopra
let simDemo = false;       // simulatore da console acceso: i numeri sono finti

let loaded = false;
let pollTimer = null;
let matchups = [];
let teamIdx = 0; // indice nell'elenco "piatto" delle 4 squadre (teamEntries())
// La squadra del cuore vale come punto di partenza, non come gabbia: si applica
// alla prima apertura (e quando la si cambia dalla barra), poi comanda chi
// guarda — cambiare campo non deve riportarlo indietro al giro dopo.
let preferitaApplicata = false;
let isLiveSource = false;
let weekLabelText = '';
/* Solo la giornata — "Week 1", "Playoffs", "Super Bowl" — senza l'anno.
   Sta sul campo, non nell'intestazione: chi guarda il Live sa in che anno
   siamo, e quella riga rubava spazio a quello che cambia davvero. */
let etichettaRound = '';
let currentWeekNum = 1;  // settimana mostrata, passata alla scheda giocatore
let liveSchedule = null; // Map abbr → {start,end} per la settimana corrente (liveNow)
// Finché il draft non è fatto ESPN riempie le squadre di rose segnaposto:
// giocatori che non sono di nessuno. Con questo a falso non se ne mostra
// nessuno, invece di far credere che quelle formazioni esistano.
let leagueDrafted = true;
// formazioni prese dal draft: i punti non arriveranno mai dalla lega, vanno
// sempre ricomposti dal tabellino
let lineupsFromDraft = false;

/**
 * Le 4 squadre della settimana, ciascuna con il proprio avversario — una entry
 * per squadra, non per matchup. `m` conserva l'ordine originale del matchup:
 * il banner resta sempre disposto allo stesso modo, cambia solo quale nome
 * viene evidenziato.
 */
function teamEntries() {
    const entries = [];
    for (const m of matchups) {
        entries.push({ team: m.team1, opp: m.team2, m });
        entries.push({ team: m.team2, opp: m.team1, m });
    }
    return entries;
}

/**
 * Stato infortunio del giocatore, o null se sta bene. I dati usano
 * `injury_status` (snake_case); il vecchio schema NFL.com usava `injuryStatus`,
 * quindi si accettano entrambi. NORMAL/ACTIVE significano "nessun problema".
 */
function injuryOf(p) {
    const v = p?.injury_status ?? p?.injuryStatus;
    return v && !['ACTIVE', 'NORMAL'].includes(v) ? v : null;
}

/**
 * Targhetta infortunio, la stessa del Game Center: pillola colorata per stato.
 * ESPN scrive in maiuscolo e con l'underscore ("INJURY_RESERVE"), qui si porta
 * alla forma leggibile e alla classe di colore. `corto` serve sul campo, dove
 * lo slot è largo un centinaio di pixel e la parola intera non ci sta.
 */
const INJ_LABEL = {
    // Accorciate: la parola intera era piu' larga del nome che accompagna, e
    // sta in una targhetta, non in una frase. Il testo per esteso resta nel
    // `title`, per chi ci passa sopra.
    questionable: ['Quest', 'Q'],
    doubtful: ['Doub', 'D'],
    out: ['Out', 'OUT'],
    'injury-reserve': ['IR', 'IR'],
    suspension: ['Susp', 'SUS'],
    'day-to-day': ['Day to day', 'DTD'],
    probable: ['Probable', 'P'],
    // a terra in questa partita, e ancora nessun verdetto ufficiale
    hurt: ['Hurt', 'HURT'],
};

function injuryTagHTML(p, corto = false) {
    // Uno dato per uscito dalla partita e' "Out" adesso, anche se venerdi' era
    // soltanto in dubbio: lo stato di giornata, quando c'e', viene prima.
    const inGara = infortunioDiGiornata(p);
    const raw = inGara ? inGara.status : injuryOf(p);
    if (!raw) return '';
    const k = String(raw).toLowerCase().replace(/[^a-z]+/g, '-');
    const [lungo, breve] = INJ_LABEL[k] || [String(raw), String(raw).slice(0, 3)];
    return `<span class="gb-out-inj gb-out-inj--${k}" data-short="${breve}" title="${String(raw)}">${corto ? breve : lungo}</span>`;
}

function teamOf(rawName) {
    return TEAMS[TEAM_KEYS[displayName(rawName)]] || null;
}

/**
 * Contesto partita per la scheda giocatore: nel Live conta la gara in corso,
 * non la carriera, quindi si passano punti e statistiche mostrati (proiezione
 * prima del kickoff, reali da lì in poi). La squadra NFL vera è già nel
 * `data-nfl` con cui si apre la scheda — qui non si ripete.
 */
/** Di chi e' il giocatore in questa giornata: la scheda ne prende il colore. */
const squadraDi = (p) => {
    const t = matchups.flatMap(m => [m.team1, m.team2])
        .find(x => [...(x?.starters || []), ...(x?.bench || [])].some(y => y?.name === p?.name));
    return TEAM_KEYS[displayName(t?.name)] || null;
};

/** In panchina in una delle sfide della giornata? Per nome: i nodi si ridisegnano. */
const inPanchina = (p) => matchups.some(m => ['team1', 'team2']
    .some(lato => (m[lato]?.bench || []).some(x => x?.name === p?.name)));

/**
 * L'infortunio di giornata di QUESTO giocatore: { status, detail }, con
 * `status` vuoto per chi si e' fatto male ed e' rientrato; null se in questa
 * partita non gli e' successo niente (vale la designazione della settimana).
 *
 * Due fonti: gli episodi (`fisici`: giocate e notizie, immediati) e il
 * bollettino ESPN dentro il tabellino, che arriva tardi — Lamb, 28/12/2026: a
 * terra a 3:10 dalla fine, "Questionable" 39 minuti dopo, a partita finita. Del
 * bollettino contano solo le voci uscite dopo il kickoff e dopo l'ultima volta
 * che il giocatore era in campo. Fra le due vince la piu' grave.
 *
 * Si cerca per squadra + nome: i nomi si ripetono (due Justin
 * Jefferson nella stessa giornata, uno in campo e uno fuori) e col solo nome
 * lo stato finiva addosso all'omonimo.
 */
const GRAVITA = (s) => ({ ok: 0, hurt: 1, quest: 2, questionable: 2, doubtful: 2 })[String(s).toLowerCase()] ?? 3;

function infortunioDiGiornata(p) {
    const sigla = canonAbbr(p?.nfl_team || '') || teamAbbrFromName(p?.name || '');
    if (!sigla || !p?.name) return null;
    const chiave = `${sigla}|${normName(p.name)}`;
    const ep = fisici.get(chiave), g = partitaDi(p);
    let voce = boxData?.injuries?.get(chiave) || null;
    if (voce?.t && voce.t <= Math.max(+g?.start || 0, ep?.inCampo ?? 0)) voce = null;
    if (!ep || ep.mai) return voce;
    const parte = ep.parte ? ep.parte.charAt(0).toUpperCase() + ep.parte.slice(1) : '';
    if (voce && GRAVITA(voce.status) > GRAVITA(ep.stato)) return { ...voce, detail: voce.detail || parte };
    const status = { hurt: 'Hurt', out: 'Out', quest: ep.parola === 'doubtful' ? 'Doubtful' : 'Questionable' }[ep.stato] || '';
    return { status, detail: parte || (status && voce?.detail) || '' };
}

/**
 * Lo stato fisico da mostrare per esteso: prima quello di giornata (dal
 * tabellino, con dentro il motivo), poi la designazione della settimana.
 * Torna null per chi sta bene, che e' la stragrande maggioranza.
 */
function statoFisico(p) {
    const inGara = infortunioDiGiornata(p);
    if (inGara) {
        if (!inGara.status) return null;   // rientrato
        // "to return" solo finche' si gioca, e solo per chi puo' ancora rientrare
        const attesa = partitaDi(p)?.state === 'in' && /^(questionable|doubtful)$/i.test(inGara.status) ? ' to return' : '';
        return `${inGara.status}${attesa}${inGara.detail ? ` · ${inGara.detail}` : ''}`;
    }
    const settimana = injuryOf(p);
    if (!settimana) return null;
    // "INJURY_RESERVE" → "Injury reserve"
    const t = String(settimana).replace(/_/g, ' ').toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
}

function gameAttr(p) {
    const payload = {
        pts: effPts(p),
        projected: pIsProjected(p),
        opponent: p.opponent || '',
        status: p.status || '',
        kickoff: p.kickoff || '',
        gameState: p.game_state || '',
        score: p.game_score ?? null,
        oppScore: p.game_opp_score ?? null,
        week: currentWeekNum,
        year: CURRENT_SEASON,
        // era sempre `true`: la scheda di un panchinaro diceva "Starter"
        started: !inPanchina(p),
        sq: squadraDi(p),
        // Lo stato fisico: sul campo e' una lettera sulla targhetta, qui c'e'
        // spazio per dirlo per esteso, col motivo quando la partita e' in corso
        // ("Questionable to return · Stinger"). Aprendo la scheda di uno in
        // dubbio, il primo pensiero e' proprio quello.
        injury: statoFisico(p),
        stats: (pIsProjected(p) ? p.projected_stats : p.stats) || p.stats || {},
        // sempre anche la previsione, che la scheda mostra in piccolo accanto
        // a ogni numero reale — a giornata iniziata è l'unico modo per capire
        // se uno sta andando meglio o peggio di quanto ci si aspettava
        projPts: pIsProjected(p) || p.projected_points == null ? null : P(p.projected_points),
        projStats: pIsProjected(p) ? null : (p.projected_stats || null),
    };
    return `data-game="${encodeURIComponent(JSON.stringify(payload))}"`;
}

const P = (m) => parseFloat(m) || 0;
const fmt = (n) => (+n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// L'orario in ora italiana vive in utils/ora-italiana.js (serve anche alla scheda giocatore).

// Projections: before kickoff (started === false) show the projected value.
// Older/real data without `started`/`projected_*` falls back to real points.
// Appena la giornata comincia le proiezioni spariscono da TUTTA la pagina, non
// solo dai giocatori già scesi in campo: da quel momento il tabellone racconta
// quello che sta succedendo, e chi non ha ancora giocato sta a zero.
let giornataCominciata = false;
/** Calibrazione della probabilità di vittoria (data/model/winprob_calib.json).
 *  Null finché non è arrivata: senza, il banner ripiega sulla quota di punti. */
let winCalib = null;
const pIsProjected = (p) => !giornataCominciata && p && p.started === false && p.projected_points != null;
const effPts = (p) => P(pIsProjected(p) ? p.projected_points : p.fantasy_points);

/* Squadra del cuore cambiata dalla barra: se il Live e' gia' a schermo si
   sposta subito, senza aspettare un ricaricamento. */
window.addEventListener('topina:squadra', () => {
    preferitaApplicata = false;
    applicaPreferita();
    if (scena) render();
});

/* Visione cambiata dalla pagina Settings: si scarica quella nuova e la si monta. */
window.addEventListener('topina:vista', () => { if (loaded) preparaVista().then(() => { if (scena) render(); }); });

export async function initLive() {
    if (loaded) return;
    loaded = true;
    initPlayerModal();
    preparaVista();
    // La calibrazione della probabilita' di vittoria: un file da due chili di
    // byte, letto una volta. Non si aspetta — se arriva dopo il primo disegno,
    // il tabellone si ritocca da solo; nel frattempo mostra la quota di punti.
    getWinProbCalib().then(c => { winCalib = c; if (scena && !scena.vuota) dipingi(statoLive()); }).catch(() => { });

    const root = document.getElementById('live-root');
    if (!root) return;

    // Uscendo dal Live il polling si ferma; RIENTRANDO deve ripartire. Prima
    // ripartiva solo tornando sulla scheda del browser: `initLive` gira una
    // volta sola, quindi chi passava da un'altra sezione e tornava trovava i
    // punti fermi a quando era uscito.
    window.addEventListener('hashchange', () => {
        if (!location.hash.startsWith('#live')) { stopPolling(); stopPlayPolling(); fermaOnda(); scena?.fx.ferma(); return; }
        // a sezione nascosta non si misura niente: si rifa' appena si vede
        requestAnimationFrame(misura);
        riprendi();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { stopPolling(); stopPlayPolling(); return; }
        if (location.hash.startsWith('#live')) riprendi();
    });

    let largo = innerWidth, dopo = 0;
    addEventListener('resize', () => {
        // sul telefono la barra del browser che va e viene cambia solo l'altezza: li' non si tocca niente
        if (innerWidth === largo && stretto.matches) return;
        largo = innerWidth;
        clearTimeout(dopo);
        dopo = setTimeout(misura, 120);
    });

    await loadData();
}


function stopPolling() {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
}

/* Il passo della lega si sceglie a ogni giro. 30 s se una partita NFL e' in
   corso o comincia entro dieci minuti; altrimenti un giro ogni tre minuti
   (le formazioni si cambiano anche a partite ferme, ma nessuno le aspetta al
   secondo), mai oltre i dieci minuti prima del prossimo kickoff. Prima
   erano 30 s sempre: dal martedi' al sabato ~290 KB ogni mezzo minuto per
   non scoprire niente. */
const POLL_CALMO_MS = 3 * 60000;
const PRE_KICKOFF_MS = 10 * 60000;
const RINVIO_MS = 4 * 3600e3;   // "pre" con kickoff passato da ore: rinviata
let ultimoGiroLega = 0;

function prossimoGiroLega() {
    if (!liveSchedule) return POLL_MS;
    const ora = Date.now();
    let prossimo = Infinity;
    for (const g of liveSchedule.values()) {
        if (g.state === 'in') return POLL_MS;
        const t = g.state === 'pre' ? g.start?.getTime?.() : NaN;
        if (Number.isFinite(t) && t > ora - RINVIO_MS) prossimo = Math.min(prossimo, t);
    }
    if (prossimo - ora <= PRE_KICKOFF_MS) return POLL_MS;
    return Math.max(POLL_MS, Math.min(POLL_CALMO_MS, prossimo - ora - PRE_KICKOFF_MS));
}

/* setTimeout e non setInterval: `loadData` rimette il giro dopo quando ha
   finito, quindi un giro lento non si accavalla col successivo. */
function startPolling() {
    stopPolling();
    pollTimer = setTimeout(() => { pollTimer = null; loadData({ silent: true }); }, prossimoGiroLega());
}

/** Rientro (sezione o scheda): se l'ultimo giro e' vecchio si aggiorna
 *  SUBITO, invece di aspettare il prossimo. */
function riprendi() {
    if (isLiveSource) {
        if (Date.now() - ultimoGiroLega > POLL_MS) { stopPolling(); loadData({ silent: true }); }
        else if (!pollTimer) startPolling();
    }
    startPlayPolling();
}

/** Il play-by-play non dipende dal feed fantasy: gli bastano il calendario NFL
 *  e le partite in corso, quindi vive di vita propria. */
function stopPlayPolling() {
    if (pbpTimer) { clearInterval(pbpTimer); pbpTimer = null; }
}

function startPlayPolling() {
    stopPlayPolling();
    // Lo storico della giornata si legge anche a partite finite; il timer
    // invece serve solo finché c'è qualcosa in corso.
    if (!gamesToWatch({ finite: true }).length) return;
    pollPlays();
    if (gamesToWatch().length) pbpTimer = setInterval(pollPlays, PBP_POLL_MS);
}

// ─── Play-by-play: una card per ogni azione dei nostri giocatori ──
//
// Il feed a delta (scontrini) sa solo che un totale è cambiato. Qui invece si
// legge il play-by-play vero di ESPN, dove ogni azione porta con sé i suoi
// protagonisti (chi ha lanciato, chi ha ricevuto) e le yard: da lì si ricava
// il tipo di giocata e — ricalcolandoli con lo scoring della lega — i punti
// che quella singola azione ha fruttato.
//
// I punti sulla card sono un NOSTRO ricalcolo: il totale del giocatore resta
// quello ufficiale del feed fantasy, che non viene mai toccato da qui.

const PBP_POLL_MS = 30000;
// Tetto alto perché qui non c'è solo il minuto per minuto: entrando si vede
// la giornata intera, comprese le partite già finite.
const PBP_MAX_CARDS = 150;

let pbpTimer = null;
let pbpSeen = new Set();   // id giocate già trasformate in card
let pbpCards = [];         // card pronte, più recenti in testa
/* Le giocate di ogni partita nell'ordine di ESPN, quello delle pagine: serve
   a `fetchPlaysTail` per sapere da dove riprendere. `giocateDi` (piu' sotto)
   e' la stessa lista ordinata per sequenza, per tutto il resto. */
const codaDi = new Map();
const finaleLetta = new Set();
let pbpFull = new Set();   // partite già scaricate per intero (non si rileggono da capo)
let pbpFirstRun = true;    // al primo giro si riempie senza animare
let pbpBusy = false;
/**
 * eventId → TUTTE le giocate viste, in ordine, filtro rosa escluso. Le card
 * del feed mostrano solo le azioni dei nostri giocatori; il campo invece deve
 * seguire la partita per intero, altrimenti resta fermo per interi drive — e
 * a partita finita servono tutte per poterle riguardare.
 * Stanno in memoria e basta: 180 giocate per partita sono niente in RAM, ma
 * in `localStorage` mangerebbero la riserva che tiene in piedi il websocket.
 */
let giocateDi = new Map();

/** Giocata scelta dalla timeline: null = si segue il vivo. */
let giocataScelta = null;

/**
 * Le giocate della giornata restano in localStorage: una partita conclusa pesa
 * ~39 KB di play-by-play e in una domenica i nostri sono sparsi su una decina
 * di partite. Rileggerle a ogni ingresso sarebbe mezzo mega e una decina di
 * richieste in parallelo alla stessa API che ci ha già limitati in passato.
 * Le card invece sono poche e piccole: solo le azioni dei nostri.
 */
const pbpCacheKey = () =>
    `topina_pbp_v1_${CURRENT_SEASON}_reg${currentWeekNum}`;

let pbpLoadedKey = null;

/**
 * Carica le card di questa giornata salvate in una visita precedente. Gira una
 * volta per giornata: cambiando settimana la pila riparte da quella nuova,
 * altrimenti si mescolerebbero due calendari diversi.
 */
function loadPlayCache() {
    const key = pbpCacheKey();
    if (pbpLoadedKey === key) return;
    pbpLoadedKey = key;

    const c = cacheGet(key, Infinity);
    pbpCards = (c?.cards || []).slice(0, PBP_MAX_CARDS);
    pbpSeen = new Set(pbpCards.map(x => String(x.id)));
    pbpFull = new Set((c?.done || []).map(String));
}

/**
 * Si ricordano come "già lette" solo le partite CONCLUSE: quelle non cambiano
 * più. Una partita ancora in corso va riletta per intero alla visita dopo,
 * altrimenti si perderebbero le azioni successive all'ultima pagina vista.
 */
function savePlayCache() {
    const finite = new Set();
    for (const g of liveSchedule?.values() || []) {
        if (g.eventId && g.state === 'post') finite.add(String(g.eventId));
    }
    cacheSet(pbpCacheKey(), {
        cards: pbpCards,
        done: [...pbpFull].filter(id => finite.has(String(id))),
    });
}

/** ESPN athlete id → giocatore di una nostra rosa (con la squadra fantasy,
 *  che serve a mostrare solo le giocate di chi stai guardando). */
function rosterIndex() {
    const byAthlete = new Map();
    const byDefTeam = new Map();
    const byName = new Map();
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            const t = m[side];
            if (!t) continue;
            for (const p of [...(t.starters || []), ...(t.bench || [])]) {
                const pos = (p.position_in_team || p.position || '').toUpperCase();
                // le difese non hanno `nfl_team` nei dati: la squadra sta nel nome
                const nfl = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name) || '';
                const entry = { name: p.name, team: t.name, pos, nfl };
                if (pos === 'DEF' || pos === 'D/ST') {
                    const id = ESPN_TEAM_IDS[nfl];
                    if (id) byDefTeam.set(String(id), entry);
                } else {
                    // PLAYER_ID_MAP è generata da dati vecchi: riserve e rookie
                    // non ci sono. Il nome normalizzato è la rete di sicurezza,
                    // e con le rose prese dal draft è la via principale.
                    const id = PLAYER_ID_MAP[p.name];
                    if (id) byAthlete.set(String(id), entry);
                    byName.set(normName(p.name), entry);
                }
            }
        }
    }
    return { byAthlete, byDefTeam, byName };
}

/**
 * Modalità dimostrativa: `window.TOPINA_PBP_DEMO = '401772842'` (un id partita
 * ESPN) fa scorrere il play-by-play di una gara già giocata come se fosse in
 * corso, senza filtrare per rosa. Serve a vedere il widget fuori stagione —
 * fuori da qui non cambia niente del comportamento reale.
 */
/**
 * Solo in demo: i protagonisti della partita riprodotta vengono assegnati ai
 * giocatori delle nostre rose con lo stesso ruolo, e i numeri della giocata
 * finiscono davvero nei loro totali. Da lì in poi si accende TUTTO il resto
 * della pagina — punteggi che salgono, cerchi che lampeggiano, scontrini nello
 * scoring feed, infortuni — perché legge gli stessi dati di sempre.
 *
 * I numeri che compaiono a schermo in questo stato NON sono della lega: è per
 * questo che l'intestazione mostra un bollino DEMO ben visibile.
 */
const DEMO_ROLE_POS = {
    passer: ['QB'], rusher: ['RB'], receiver: ['WR', 'TE', 'W/R', 'RB/WR', 'FLEX'],
    kicker: ['K'], returner: ['WR', 'RB'],
};
let demoActorMap = new Map(); // espnId → giocatore di una nostra rosa
let demoNextTeam = 0;

/** Un giocatore nostro con quel ruolo, sempre lo stesso per lo stesso atleta. */
function demoPlayerFor(espnId, role) {
    if (demoActorMap.has(espnId)) return demoActorMap.get(espnId);
    const wanted = DEMO_ROLE_POS[role] || [];
    const entries = teamEntries();
    // alterna le squadre, così il punteggio si muove da entrambe le parti
    for (let k = 0; k < entries.length; k++) {
        const t = entries[(demoNextTeam + k) % entries.length].team;
        const cand = (t.starters || []).filter(p =>
            wanted.includes((p.position_in_team || p.position || '').toUpperCase()) &&
            ![...demoActorMap.values()].includes(p));
        if (cand.length) {
            demoNextTeam = (demoNextTeam + k + 1) % entries.length;
            demoActorMap.set(espnId, cand[0]);
            return cand[0];
        }
    }
    demoActorMap.set(espnId, null);
    return null;
}

/**
 * Azzera il tabellone all'inizio della demo: tutti i titolari "in campo" e a
 * zero punti, come al kickoff. Senza questo il banner sommerebbe punti reali
 * mentre le card dei giocatori mostrano ancora le proiezioni, e i due numeri
 * non tornerebbero mai.
 */
let demoBoardReady = false;
function resetDemoBoard() {
    if (demoBoardReady) return;
    demoBoardReady = true;
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            for (const p of [...(m[side]?.starters || []), ...(m[side]?.bench || [])]) {
                p.started = true;
                p.fantasy_points = 0;
                p.stats = {};
                delete p.injury_status;
            }
        }
    }
}

/** Riversa i numeri di una giocata sui giocatori mappati (solo demo). */
function applyDemoPlay(play, contribs) {
    resetDemoBoard();
    const touched = [];
    for (const c of contribs) {
        if (!c.espnId) continue;
        const p = demoPlayerFor(c.espnId, c.role);
        if (!p) continue;
        touched.push(p);
        p.stats = p.stats || {};
        for (const [k, v] of Object.entries(c.stats || {})) {
            if (v) p.stats[k] = (parseFloat(p.stats[k]) || 0) + v;
        }
        p.fantasy_points = +((parseFloat(p.fantasy_points) || 0) + c.pts).toFixed(2);
    }

    // Il referto medico si riempie da solo: il testo delle giocate segnala
    // davvero chi resta a terra ("... was injured during the play"). Si segna
    // uno dei protagonisti di QUESTA giocata, non uno a caso dello storico.
    if (touched.length && /was injured during the play/i.test(play.text || '')) {
        // Il referto mostra solo il matchup a schermo: si preferisce un
        // giocatore di quello, altrimenti la voce non si vedrebbe mai.
        const shown = teamEntries()[teamIdx];
        const inView = touched.find(p =>
            [...(shown.team.starters || []), ...(shown.opp.starters || [])].includes(p));
        (inView || touched[touched.length - 1]).injury_status = 'QUESTIONABLE';
    }

    // il punteggio di squadra è la somma dei titolari
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            const t = m[side];
            if (!t) continue;
            t.score = (t.starters || []).reduce((s, p) => s + (parseFloat(p.fantasy_points) || 0), 0).toFixed(2);
        }
    }
}

const pbpDemo = () => {
    if (typeof window === 'undefined') return '';
    // ?pbpdemo=401772842 così basta un link, senza toccare index.html
    const fromUrl = new URLSearchParams(location.search).get('pbpdemo');
    return fromUrl || window.TOPINA_PBP_DEMO || '';
};
let pbpDemoQueue = null;

/**
 * Partite NFL in cui gioca almeno un nostro tesserato.
 *
 * `finite: true` prende anche quelle già concluse: entrando a giornata in corso
 * — o finita — si vuole comunque lo storico delle azioni, non solo quelle che
 * capitano da adesso in poi. Senza, chi apriva il Live di lunedì non vedeva
 * nulla, e quello che aveva visto la domenica era già sparito.
 */
function gamesToWatch({ finite = false, future = false } = {}) {
    if (pbpDemo()) return [pbpDemo()];
    if (!liveSchedule || !leagueDrafted) return [];
    const ids = new Map();
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            for (const p of [...(m[side]?.starters || []), ...(m[side]?.bench || [])]) {
                const g = liveSchedule.get(canonAbbr(p.nfl_team || ''));
                if (!g?.eventId) continue;
                if (g.state === 'in' || (finite && g.state === 'post') || (future && g.state === 'pre')) ids.set(g.eventId, true);
            }
        }
    }
    return [...ids.keys()];
}

/**
 * Da giocata ESPN a card, se coinvolge qualcuno delle nostre rose.
 * Ritorna null se la giocata non ci riguarda.
 */
function playToCard(play, idx, nomiAtleti = new Map()) {
    const contribs = scorePlay(play);
    const actors = [];
    let mine = false;

    // I due protagonisti dell'azione, nell'ordine in cui è avvenuta
    const order = ['passer', 'rusher', 'receiver', 'kicker', 'returner'];
    for (const role of order) {
        const espnId = play.actors[role];
        if (!espnId) continue;
        const nome = nomiAtleti.get(String(espnId)) || '';
        const own = idx.byAthlete.get(String(espnId))
            || (nome ? idx.byName.get(normName(nome)) : null) || null;
        const c = contribs.find(x => x.espnId === espnId) || null;
        if (own) mine = true;
        actors.push({
            espnId, role, own,
            mine: !!own, // vera appartenenza alla rosa: la demo finge `own`, non questo
            pts: c ? c.pts : null,
            line: c ? c.line : '',
        });
    }

    // Difesa: il merito è dell'unità, non del singolo (sack, intercetto)
    for (const c of contribs.filter(x => x.defTeamId)) {
        const own = idx.byDefTeam.get(c.defTeamId);
        if (!own) continue;
        mine = true;
        actors.push({ espnId: null, defTeamId: c.defTeamId, role: c.role, own, mine: true, pts: c.pts, line: c.line });
    }

    // In demo non c'è una rosa da filtrare: si mostra tutto, con i protagonisti
    // accesi come se fossero nostri.
    if (pbpDemo()) {
        if (!actors.length) return null;
        actors.forEach(a => { a.own = a.own || { name: a.name || '', team: '', pos: '', nfl: '' }; });
    } else if (!mine) {
        return null;
    }
    return {
        id: play.id,
        // Squadre fantasy che hanno un protagonista in questa giocata. Le card
        // restano tutte in memoria e si filtrano qui: cambiando squadra dal
        // selettore non si perde lo storico e non si rifà il polling.
        teams: [...new Set(actors.map(a => a.own?.team).filter(Boolean))],
        type: play.type,
        text: play.text,
        yards: play.yards,
        scoring: play.scoring,
        period: play.period,
        clock: play.clock,
        ts: play.ts,
        actors,
    };
}

/** Un giro di polling: legge le nuove giocate e infila le card in cima. */
async function pollPlays() {
    if (pbpBusy) return;
    // Una partita conclusa si legge una volta sola e per intero; una in corso
    // si rilegge a ogni giro, ma solo l'ultima pagina (~2 KB).
    const inCorso = new Set(gamesToWatch().map(String));
    // `pbpFull` sopravvive fra una visita e l'altra (sta in localStorage) e
    // serve a non ricostruire card gia' fatte. Ma le giocate per il campo
    // vivono in memoria e alla ricarica non ci sono piu': marcata "gia' letta",
    // una partita conclusa non veniva piu' scaricata e timeline e recap
    // restavano vuoti per sempre. Se le giocate mancano, si rilegge.
    // `finaleLetta`: una partita finita fra due giri va riletta UNA volta per
    // intero, o le sue ultime giocate (magari il touchdown della vittoria) non
    // arrivavano mai — era gia' marcata "letta" mentre era in corso.
    const games = gamesToWatch({ finite: true })
        .filter(id => inCorso.has(String(id))
            || !pbpFull.has(String(id))
            || !giocateDi.has(String(id))
            || !finaleLetta.has(String(id)));
    if (!games.length) { aggiornaFisici(); return; }
    pbpBusy = true;
    try {
        const idx = rosterIndex();
        let lists;
        if (pbpDemo()) {
            // La partita è già finita: si scarica una volta e si rilasciano
            // poche giocate per giro, per riprodurre il ritmo del vivo.
            if (!pbpDemoQueue) pbpDemoQueue = await fetchPlays(games[0], { all: true });
            lists = [pbpDemoQueue.splice(0, 3)];
        } else {
            // `all` va deciso con lo stesso criterio del filtro qui sopra:
            // marcata "gia' letta" ma senza giocate in memoria, la partita
            // scaricava solo l'ultima pagina — venticinque azioni invece di
            // centottanta, e il recap ne mostrava una manciata.
            // In corso: dalla coda (`fetchPlaysTail`, una richiesta da ~30 KB).
            // Prima erano due: la prima pagina da 25 giocate INTERE (118 KB)
            // solo per sapere quante pagine c'erano, poi l'ultima.
            // Finita: una lettura completa, l'ultima.
            lists = await Promise.all(games.map(async id => {
                const k = String(id);
                const prima = codaDi.get(k) || [];
                let plays;
                if (inCorso.has(k) && prima.length) {
                    plays = (await fetchPlaysTail(k, prima)).plays;
                } else {
                    plays = await fetchPlays(k, { all: true });
                    if (!plays.length) plays = prima;
                    else if (!inCorso.has(k)) finaleLetta.add(k);
                }
                if (plays.length) {
                    codaDi.set(k, plays);
                    // ESPN mette la segnatura DOPO il time-out che la segue
                    // (9 giocate su 186 in BUF-GB): per il campo e la race si
                    // ordina per sequenza, la coda resta nell'ordine di ESPN.
                    giocateDi.set(k, [...plays].sort((a, b) => (a.seq || 0) - (b.seq || 0)));
                }
                return plays;
            }));
            games.forEach(id => pbpFull.add(String(id)));
        }
        const nuove = [];
        for (const plays of lists) {
            for (const play of plays) {
                // Fuori dal filtro delle giocate NUOVE: dov'e' la palla e' un
                // fatto della partita, non un evento. Dentro, con la cache del
                // play-by-play gia' piena tutte risultano viste e il campo
                // restava vuoto per sempre alla riapertura della pagina.
                if (pbpDemo()) segnaUltimaGiocata(play);
                if (pbpSeen.has(play.id)) continue;
                pbpSeen.add(play.id);
                if (pbpDemo()) applyDemoPlay(play, scorePlay(play));
                nuove.push(play);
            }
        }
        // Chi sono i protagonisti: serve PRIMA di decidere se la giocata ci
        // riguarda, perché la mappa statica dei nomi non copre riserve e
        // rookie — cioè quasi tutti quando le rose vengono dal draft.
        const nomiAtleti = await risolviNomiAttori(nuove, idx);
        const fresh = [];
        for (const play of nuove) {
            const card = playToCard(play, idx, nomiAtleti);
            if (card) fresh.push(card);
        }
        if (!fresh.length) {
            // Nessuna azione nostra, ma può essersi chiusa una partita: va
            // segnata come letta, o alla visita dopo si riscarica per niente.
            if (!pbpDemo()) savePlayCache();
            return;
        }

        // nomi mancanti dalla mappa locale (rookie): risolti una volta sola
        await hydrateActorNames(fresh);

        // Un ordine solo su tutta la pila: recuperando lo storico le card nuove
        // non sono per forza le più recenti (una partita finita prima può
        // essere letta dopo una ancora in corso).
        pbpCards = [...fresh, ...pbpCards]
            .sort((a, b) => b.ts - a.ts)
            .slice(0, PBP_MAX_CARDS);
        if (!pbpDemo()) savePlayCache();

        // In demo i totali li muovono le giocate: si passa dalla strada di sempre, quella dei dati veri.
        if (pbpDemo()) avanza();
    } finally {
        pbpFirstRun = false;
        pbpBusy = false;
        aggiornaFisici();
        // Race, ultime giocate e "Inside the game" seguono il play-by-play, non il giro della lega. Stanno nel
        // `finally` perche' vanno avanti anche quando non succede niente ai nostri.
        aggiornaGiocate();
    }
}

// ─── Chi si fa male durante la partita ───────────────────────────
//
// Lo stesso motore del Night Recap (data/infortuni-partita.js), riletto a ogni
// giro di giocate. Il referto nel testo delle giocate e' gia' scaricato; le
// notizie costano ~12 KB a giocatore, quindi si chiedono spesso solo per chi ha
// un problema aperto e di rado per gli altri titolari in campo, che servono per
// chi resta negli spogliatoi senza una giocata che lo dica.

let fisici = new Map();         // "SIGLA|nome normalizzato" → stato (vedi `stati` di episodiFisici)
const notizieDi = new Map();    // stessa chiave → { t: ultima richiesta, lista }
const NOTIZIE_APERTO_MS = 55000;
const NOTIZIE_ALTRI_MS = 4 * 60000;
let notizieInCorso = false;

const chiaveFisica = (p) => `${siglaDi(p)}|${normName(p.name)}`;
const idEspn = (p) => String(p.espn_id || PLAYER_ID_MAP[p.name] || '');

/** Ricalcola lo stato di tutti e ridisegna se e' cambiato qualcosa. */
function calcolaFisici() {
    const perPartita = new Map();
    for (const { team } of teamEntries()) {
        for (const p of [...(team?.starters || []), ...(team?.bench || [])]) {
            const g = p?.name && ruoloDi(p) !== 'DEF' ? partitaDi(p) : null;
            if (!g?.eventId || !giocateDi.has(String(g.eventId))) continue;
            const id = String(g.eventId);
            perPartita.set(id, [...(perPartita.get(id) || []), p]);
        }
    }
    const nuovi = new Map();
    for (const [id, giocatori] of perPartita) {
        const perId = new Map(giocatori.map(p => [idEspn(p), p]).filter(([k]) => k));
        const { stati } = episodiFisici({
            giocate: giocateDi.get(id), titolari: giocatori,
            chiE: (c) => (c.espnId ? perId.get(String(c.espnId)) : null) || null,
            notizie: new Map(giocatori.map(p => [p.name, notizieDi.get(chiaveFisica(p))?.lista || []])),
        });
        for (const p of giocatori) if (stati.has(p.name)) nuovi.set(chiaveFisica(p), stati.get(p.name));
    }
    const firma = (m) => [...m].filter(([, s]) => !s.mai).map(([k, s]) => `${k}|${s.stato}|${s.parola}|${s.parte}`).sort().join();
    const cambiato = firma(nuovi) !== firma(fisici);
    fisici = nuovi;
    if (cambiato && scena && !scena.vuota) dipingi(statoLive());
}

async function aggiornaFisici() {
    if (pbpDemo() || simDemo) return;
    calcolaFisici();
    if (notizieInCorso) return;
    const ora = Date.now(), daChiedere = new Map();
    for (const { team } of teamEntries()) {
        const titolari = new Set(team?.starters || []);
        for (const p of [...titolari, ...(team?.bench || [])]) {
            const g = p?.name && ruoloDi(p) !== 'DEF' ? partitaDi(p) : null;
            const inGioco = g?.state === 'in';
            if (!inGioco && g?.state !== 'post') continue;
            const k = chiaveFisica(p), s = fisici.get(k), aperto = s && !s.mai && s.stato !== 'ok';
            // A partita finita solo chi ha un problema aperto.
            if (!aperto && !(inGioco && titolari.has(p))) continue;
            const passo = inGioco && aperto && s.stato !== 'out' ? NOTIZIE_APERTO_MS : NOTIZIE_ALTRI_MS;
            if (idEspn(p) && ora - (notizieDi.get(k)?.t || 0) >= passo) daChiedere.set(k, p);
        }
    }
    if (!daChiedere.size) return;
    notizieInCorso = true;
    try {
        await Promise.all([...daChiedere].map(async ([k, p]) => {
            const lista = await fetchNotizie(idEspn(p));
            // vuoto = errore o niente di nuovo: si tengono quelle di prima
            notizieDi.set(k, { t: ora, lista: lista.length ? lista : notizieDi.get(k)?.lista || [] });
        }));
    } finally { notizieInCorso = false; }
    calcolaFisici();
}

/** Una giocata scelta dalla timeline o dall'elenco: il campo la disegna. */
function scegliGiocata(i, drive) {
    if (drive != null) {
        // Pastiglia di un drive: si salta alla sua PRIMA azione, cosi' il
        // campo riparte da capo invece di mostrarlo gia' finito.
        const tutte = giocateDellaPartita(ing.id);
        const primo = drivesDi(tutte)[drive]?.plays?.find(x => x.toEZ != null);
        giocataScelta = primo ? tutte.indexOf(primo) : giocataScelta;
    } else {
        giocataScelta = i;
    }
    if (scena && !scena.vuota) dipingiPartita(statoLive());
}

/**
 * Nome di ogni atleta che compare nelle giocate nuove, per gli id che la mappa
 * locale non conosce. Una chiamata per atleta, poi cache in localStorage: in
 * una partita i protagonisti sono poche decine.
 */
async function risolviNomiAttori(plays, idx) {
    const fuori = new Set();
    for (const play of plays) {
        for (const id of Object.values(play.actors || {})) {
            const s = String(id);
            if (!idx.byAthlete.has(s)) fuori.add(s);
        }
    }
    const nomi = new Map();
    if (!fuori.size) return nomi;
    await Promise.all([...fuori].map(async id => {
        const noto = ESPN_ID_TO_NAME.get(id);
        if (noto) { nomi.set(id, noto); return; }
        const info = await resolveAthlete(id);
        if (info?.name) nomi.set(id, info.name);
    }));
    return nomi;
}

async function hydrateActorNames(cards) {
    const missing = new Set();
    for (const c of cards) {
        for (const a of c.actors) {
            if (a.own?.name || !a.espnId) continue;
            a.name = ESPN_ID_TO_NAME.get(String(a.espnId)) || null;
            if (!a.name) missing.add(String(a.espnId));
        }
    }
    if (!missing.size) return;
    const found = new Map();
    await Promise.all([...missing].map(async id => {
        const info = await resolveAthlete(id);
        if (info?.name) found.set(id, info.name);
    }));
    for (const c of cards) {
        for (const a of c.actors) {
            if (!a.name && a.espnId) a.name = found.get(String(a.espnId)) || '';
        }
    }
}

/** Mappa inversa nome→id, costruita una volta sola alla prima richiesta. */
const ESPN_ID_TO_NAME = new Map(
    Object.entries(PLAYER_ID_MAP).map(([name, id]) => [String(id), name]));

/**
 * Il draft dell'anno esiste su Firebase?
 *
 * ESPN dichiara `drafted` solo dopo il draft vero, ma il draft caricato
 * sull'archivio è altrettanto buono come prova che la lega ha le sue rose —
 * ed è ciò che tiene in piedi le pagine durante il collaudo di preseason.
 * Una lettura sola per sessione: il nodo non cambia mentre si guarda.
 */
let draftSuFirebase;
async function draftOnFirebase() {
    if (draftSuFirebase === undefined) {
        try { draftSuFirebase = (await fetchDraftData(CURRENT_SEASON)) || null; }
        catch { draftSuFirebase = null; }
    }
    return draftSuFirebase;
}

async function loadData({ silent = false } = {}) {
    const root = document.getElementById('live-root');
    if (!silent) smonta();
    if (!silent) scheletroLive(root);   // c'e' gia' se l'ha stampato index.html

    // Fonte primaria: la lega ESPN letta direttamente dal browser. Da quando è
    // pubblica non servono cookie, quindi niente Worker di mezzo. A ogni giro si
    // rilegge tutto — non solo i punti — perché è così che titolari e panchina
    // restano allineati se un GM cambia formazione a partite in corso.
    try {
        // Il tabellone si carica quando la settimana è nota, non prima: al
        // primo giro `espnWeek` è null e chiedere quello della week 1 faceva
        // risultare ogni partita già finita.
        // Il tabellone che serve alla lega e' lo stesso che serve dopo: si
        // tiene e si passa, invece di riscaricarlo (261 KB) nello stesso giro.
        let tabellone = null;
        const games = async (w) => (tabellone = await getWeekSchedule(CURRENT_SEASON, w));
        // Pagina rimasta aperta oltre le 14 di martedi': si richiede la settimana.
        if (settimanaTrattenuta && !inVetrina()) espnWeek = null;
        const chiesta = espnWeek;
        const { week, matchups: live, drafted, trattenuta } = await fetchLeagueWeek(CURRENT_SEASON, espnWeek, games, { vetrina: true });
        if (live.length) {
            espnWeek = week;
            if (!chiesta) settimanaTrattenuta = trattenuta;
            // Se la lega non ha ancora draftato, le rose che ESPN espone sono
            // segnaposto suoi: si buttano e si usano le scelte del draft, se
            // ci sono. Senza nemmeno quelle il campo resta vuoto.
            leagueDrafted = drafted;
            lineupsFromDraft = false;
            if (!drafted) {
                const draft = await draftOnFirebase();
                leagueDrafted = !!draft && applyDraftLineups(live, draft);
                lineupsFromDraft = leagueDrafted;
            }
            matchups = live;
            scaldaFotoAvversari(true);   // subito: non aspettare il primo render
            // chi non ha una proiezione la riceve dal listone; se ce l'hanno
            // già tutti (rose ESPN) non parte nessuna chiamata
            await fillMissingProjections(matchups, CURRENT_SEASON, week);
            currentWeekNum = week;
            isLiveSource = true;
            const config = getSeasonConfig(CURRENT_SEASON);
            const round = week === config.superBowlWeek ? 'Super Bowl'
                : week === config.playoffWeek ? 'Playoffs' : `Week ${week}`;
            etichettaRound = round;
            weekLabelText = `${CURRENT_SEASON} · ${round}`;
            await hydrateScheduleAndRender(CURRENT_SEASON, week, tabellone);
            ultimoGiroLega = Date.now();
            startPolling();
            return;
        }
    } catch (e) {
        console.warn('[live] API ESPN non raggiungibile, si ripiega su Firebase:', e.message);
    }

    // Ripiego: ultima settimana reale disponibile su Firebase (non live).
    isLiveSource = false;
    stopPolling();
    const data = await fetchFantasyData(CURRENT_SEASON);
    if (!data?.weeks) {
        matchups = [];
        await pronti();
        render();   // campo a posti vuoti: nessuna fonte ha risposto
        return;
    }
    // Anche qui vale la regola: senza draft non si mostra nessuna rosa. Il
    // draft caricato è ciò che certifica che le rose sono di qualcuno.
    const draftArchivio = await draftOnFirebase();
    leagueDrafted = !!draftArchivio;
    const weeks = Object.keys(data.weeks).map(Number).sort((a, b) => a - b);
    let pickedWeek = weeks[0];
    for (const w of weeks) {
        const wk = data.weeks[String(w)];
        if (wk?.matchups?.some(m => P(m.team1?.score) > 0 || P(m.team2?.score) > 0)) pickedWeek = w;
    }
    matchups = data.weeks[String(pickedWeek)]?.matchups || [];
    // Prima del draft l'archivio porta le sfide ma non le formazioni: le
    // compongono le scelte, come sul percorso principale.
    if (draftArchivio && matchups.every(m =>
        !(m.team1?.starters || []).length && !(m.team2?.starters || []).length)) {
        applyDraftLineups(matchups, draftArchivio);
        lineupsFromDraft = true;
    }
    scaldaFotoAvversari(true);   // subito: non aspettare il primo render
    await fillMissingProjections(matchups, CURRENT_SEASON, pickedWeek);
    currentWeekNum = pickedWeek;
    const config = getSeasonConfig(CURRENT_SEASON);
    const roundLabel = pickedWeek === config.superBowlWeek ? 'Super Bowl'
        : pickedWeek === config.playoffWeek ? 'Playoffs' : `Week ${pickedWeek}`;
    etichettaRound = roundLabel;
    weekLabelText = `${CURRENT_SEASON} · ${roundLabel}`;
    await hydrateScheduleAndRender(CURRENT_SEASON, pickedWeek);
}

// ─── Ripiego sugli endpoint pubblici ESPN ────────────────────────
//
// I punti arrivano da Firebase, dove li carica lo script esterno. Se quello
// non è ancora passato, la settimana è tutta a zero anche se le partite sono
// cominciate: invece di mostrare una pagina di zeri si compongono gli stessi
// totali dal tabellino ufficiale ESPN, che è pubblico e si aggiorna in diretta.
//
// Fedeltà verificata sull'intera stagione 2025 (605 titolari, 605 esatti):
// il banco di prova è scripts/espn/validate_boxscore.py.

let usingEspnFallback = false;

/** Tutti a zero: nessun punto reale in tutta la settimana. */
function boardIsEmpty() {
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            for (const p of [...(m[side]?.starters || []), ...(m[side]?.bench || [])]) {
                if (P(p.fantasy_points) !== 0) return false;
            }
        }
    }
    return true;
}

/** Partite della settimana già cominciate in cui gioca un nostro tesserato. */
function startedGames() {
    if (!liveSchedule) return [];
    const ids = new Set();
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            for (const p of [...(m[side]?.starters || []), ...(m[side]?.bench || [])]) {
                const g = liveSchedule.get(canonAbbr(p.nfl_team || ''));
                if (g?.eventId && g.state !== 'pre') ids.add(g.eventId);
            }
        }
    }
    return [...ids];
}

/**
 * Riempie punti e statistiche dal tabellino ESPN. Tocca solo i giocatori che
 * hanno davvero giocato: chi non compare nel tabellino resta a zero, che è il
 * suo punteggio corretto.
 */
/**
 * Tabellini delle partite già cominciate, letti una volta sola per giro.
 * Servono a due cose diverse: ricomporre i punti dei nostri (`fillFromEspn`) e
 * disegnare il "dentro la partita", che vive anche quando i punti arrivano
 * regolarmente dalla lega.
 */
let boxData = null;

/** Chi ha la palla in red zone adesso, una per PARTITA (eventId → { redZone }):
 *  due nostri titolari nella stessa partita non raddoppiano la richiesta. */
let situationByEvent = new Map();

/** Letta solo per le partite IN CORSO: a partita finita o non ancora
 *  cominciata il campo non serve, ed è inutile pagarne la richiesta. */
async function loadSituations() {
    if (!liveSchedule) { situationByEvent = new Map(); return; }
    const ids = new Set();
    for (const g of liveSchedule.values()) {
        if (g.state === 'in' && g.eventId) ids.add(String(g.eventId));
    }
    if (!ids.size) { situationByEvent = new Map(); return; }
    const entries = await Promise.all([...ids].map(async id => [id, await fetchSituation(id)]));
    situationByEvent = new Map(entries.filter(([, s]) => s));
}

/* Per partita in corso: com'erano le sue giocate all'ultima lettura del
   tabellino, e quando. Se non sono cambiate il tabellino non puo' essere
   cambiato (ogni statistica nasce da una giocata), e si riusa quello di
   prima: ~600 KB a partita risparmiati a ogni giro di pausa, time-out e
   intervallo. Un tetto di due minuti lo rilegge comunque (infortuni). */
const BOX_MAX_MS = 120000;
const firmaBox = new Map();

function firmaGiocate(id) {
    const l = codaDi.get(String(id));
    if (!l?.length) return null;
    const u = l[l.length - 1];
    return `${l.length}|${u.id}|${(u.text || '').length}`;
}

async function loadBoxscores() {
    const games = startedGames();
    if (!games.length) { boxData = null; return; }
    // Le partite finite si leggono una volta sola: il loro tabellino non cambia
    // più, e con sedici partite di preseason aperte rileggerle tutte ogni dieci
    // secondi significa farsi strozzare le richieste da ESPN. Lo stesso
    // insieme porta le partite in corso ferme dall'ultima lettura.
    const riusa = new Set();
    const ora = Date.now();
    // Il tabellone ha una voce per SQUADRA: ogni partita passa due volte, e
    // la seconda trovava la firma appena scritta dalla prima e la dava ferma.
    const viste = new Set();
    if (liveSchedule) {
        for (const g of liveSchedule.values()) {
            if (!g.eventId) continue;
            const id = String(g.eventId);
            if (viste.has(id)) continue;
            viste.add(id);
            if (g.state === 'post') { riusa.add(id); continue; }
            if (g.state !== 'in') continue;
            const f = firmaGiocate(id);
            const prima = firmaBox.get(id);
            if (f && prima && prima.f === f && ora - prima.t < BOX_MAX_MS) riusa.add(id);
            else firmaBox.set(id, { f, t: ora });
        }
    }
    boxData = await fetchBoxscoreTotals(games, riusa);
}

async function fillFromEspn() {
    if (!boxData) return false;
    const { players, defenses, teamByName } = boxData;
    if (!players.size && !defenses.size) return false;

    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            const t = m[side];
            if (!t) continue;
            for (const p of [...(t.starters || []), ...(t.bench || [])]) {
                const pos = (p.position_in_team || p.position || '').toUpperCase();
                const difesa = pos === 'DEF' || pos === 'D/ST';
                // le difese non hanno nfl_team nei dati: la squadra sta nel nome
                const ab = difesa
                    ? (canonAbbr(p.nfl_team || '') || teamByName.get(normName(p.name)) || teamAbbrFromName(p.name))
                    : canonAbbr(p.nfl_team || '');
                const stats = difesa ? (defenses.get(ab) || null) : (players.get(normName(p.name)) || null);

                // Appena la sua partita comincia si passa ai punti veri, anche
                // se non ha ancora fatto nulla: zero è il suo punteggio, non un
                // dato mancante, e mostrare la proiezione a partita in corso
                // racconterebbe una cosa non vera.
                const g = ab ? liveSchedule?.get(ab) : null;
                if (g && (g.state === 'in' || g.state === 'post')) {
                    p.started = true;
                    if (!stats) p.fantasy_points = '0.00';
                }
                if (!stats) continue;
                p.stats = { ...stats };
                p.started = true;
                p.fantasy_points = +(scoreWeeklyStats(stats, pos === 'D/ST' ? 'DEF' : pos) || 0).toFixed(2);
            }
            // Somma di quello che le card mostrano davvero: punti reali per chi
            // ha giocato, proiezione per gli altri. Sommando solo i punti reali
            // il banner direbbe un numero che nessuna card conferma.
            t.score = (t.starters || []).reduce((s, p) => s + effPts(p), 0).toFixed(2);
        }
    }
    usingEspnFallback = true;
    return true;
}

/**
 * Avversario di giornata a chi ne è privo. Terzo riempitivo generico accanto a
 * `fillFromEspn` (punti) e `fillMissingProjections` (proiezioni): le rose
 * composte dalle scelte del draft portano nome e squadra NFL ma non la partita,
 * e senza questo campo e confronto mostrano "QB · LV" e basta. Non costa una
 * richiesta: il tabellone della settimana è già in `liveSchedule`. Chi ha il
 * bye non compare nella mappa e resta senza, che è la cosa giusta da mostrare.
 */
function fillMissingOpponents() {
    if (!liveSchedule) return 0;
    let n = 0;
    for (const m of matchups) {
        for (const lato of ['team1', 'team2']) {
            for (const p of [...(m[lato]?.starters || []), ...(m[lato]?.bench || [])]) {
                if (p.opponent) continue;
                // Le difese non portano la sigla: il loro nome è già quello
                // della squadra NFL ("Arizona Cardinals"), quindi si ricava da lì.
                const sigla = p.nfl_team || teamAbbrFromName(p.name);
                if (!sigla) continue;
                const g = liveSchedule.get(canonAbbr(sigla));
                if (g?.opponent) { p.opponent = g.opponent; n++; }
            }
        }
    }
    return n;
}

/** La visione scaricata, e all'apertura il sipario lasciato: sul Live non si vede (fa da sipario lo scheletro), e i
 *  punteggi non devono comparire prima che Night Recap e Final Whistle abbiano deciso. */
const pronti = () => Promise.all([visionePronta, rilasciato('nr'), rilasciato('wr'), rilasciato('hn')]);

async function hydrateScheduleAndRender(year, week, tabellone = null) {
    try {
        liveSchedule = tabellone || await getWeekSchedule(year, week);
    } catch {
        liveSchedule = null;
    }
    fillMissingOpponents();
    // Rete di sicurezza: se una partita è cominciata ma nessuno ha ancora un
    // punto, chi doveva darceli non sta rispondendo — l'API fantasy o lo script
    // che riempie Firebase. Si compongono allora i totali dal tabellino
    // ufficiale, validato sull'intera stagione 2025.
    // Una sola verità per il badge e per i punti: se una partita dei nostri è
    // cominciata, la giornata è cominciata.
    giornataCominciata = startedGames().length > 0;
    try { await loadBoxscores(); }
    catch (e) { console.warn('[live] tabellino ESPN non disponibile:', e.message); boxData = null; }
    try { await loadSituations(); }
    catch (e) { console.warn('[live] situazione partita non disponibile:', e.message); situationByEvent = new Map(); }
    if (boardIsEmpty() || lineupsFromDraft) {
        try { await fillFromEspn(); }
        catch (e) { console.warn('[live] punti dal tabellino non ricomposti:', e.message); }
    }
    if (teamIdx >= teamEntries().length) teamIdx = 0;
    applicaPreferita();
    // Prima di disegnare: così le giocate già viste in una visita precedente
    // sono nel feed fin dal primo fotogramma, senza aspettare il polling.
    if (!pbpDemo()) loadPlayCache();
    await pronti();
    avanza();
    if (isLiveSource && scena && !scena.vuota) ricordaSfida(statoPrima);
    if (!pbpTimer) startPlayPolling();
    aggiornaRecord(year, week);   // non si aspetta: la pagina e' gia' a posto
}

// ─── Breaking: i record che stanno cadendo ───────────────────────

let recordVivi = [];        // le notizie della giornata, com'e' adesso
let recordVisti = null;     // gia' annunciate; null = primo controllo della visita

const chiaveNotizia = (e) => `${e.ambito}|${e.key}|${e.nuovo.id}`;

/**
 * Un record della lega e' caduto mentre si gioca? La striscia sotto il campo li
 * tiene tutti e segue i numeri (una correzione puo' anche toglierne uno); il
 * sottopancia entra solo per quelli caduti a pagina aperta. L'archivio si legge
 * una volta sola, e solo a giornata cominciata.
 */
async function aggiornaRecord(year, week) {
    if (!isLiveSource || !leagueDrafted || simDemo) return;
    if (!giornataCominciata) { recordVivi = []; disegnaRecord(); return; }
    try {
        const reg = await registroLega({ leggero: true });
        // ora che l'archivio c'e', i numeri sono quelli dell'ultimo giro
        if (week !== currentWeekNum) return;
        recordVivi = notizieVive(reg, Number(year), Number(week), matchups);
    } catch (e) {
        console.warn('[live] record della lega non controllati:', e.message);
        return;
    }
    const nuove = recordVisti ? recordVivi.filter(e => !recordVisti.has(chiaveNotizia(e))) : [];
    recordVisti = new Set([...(recordVisti || []), ...recordVivi.map(chiaveNotizia)]);
    disegnaRecord();
    if (location.hash.startsWith('#live')) nuove.forEach(mandaInOnda);
}

const recordHTML = () => (recordVivi.length ? `
    ${targaHTML('live')}
    <div class="bk-list">${recordVivi.map(e => notiziaHTML(e)).join('')}</div>
    <p class="bk-nota">Games are still going: stats can be corrected until the week closes.</p>` : '');

function disegnaRecord() {
    const el = document.getElementById('live-records');
    if (!el) return;
    const html = recordHTML();
    if (el._html === html) return;
    el._html = html;
    el.innerHTML = html;
    idrataNotizie(el);
}

// ─── Motore eventi (delta tra due poll) ──────────────────────────

/** Fotografia dei giocatori correnti: nome → punti + stat, per il confronto al poll successivo. */
function takeSnapshot() {
    const snap = {};
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            const t = m[side];
            if (!t) continue;
            for (const p of [...(t.starters || []), ...(t.bench || [])]) {
                snap[p.name] = {
                    pts: P(p.fantasy_points),
                    stats: { ...(p.stats || {}) },
                    team: t.name,
                    pos: (p.position_in_team || p.position || '').toUpperCase(),
                    nfl: p.nfl_team || '',
                };
            }
        }
    }
    return snap;
}

/**
 * Confronta due fotografie: un evento per ogni giocatore che ha mosso qualcosa,
 * con le statistiche cambiate e i punti arrivati.
 */
function detectEvents(prev, curr) {
    if (!prev) return [];
    const out = [];
    for (const [name, now] of Object.entries(curr)) {
        const before = prev[name];
        if (!before) continue;

        const changes = [];
        const keys = new Set([...Object.keys(before.stats), ...Object.keys(now.stats)]);
        for (const k of keys) {
            const d = (now.stats[k] || 0) - (before.stats[k] || 0);
            if (d !== 0) changes.push({ key: k, delta: d, big: BIG_EVENTS.has(k) });
        }

        const ptsDelta = +(now.pts - before.pts).toFixed(2);
        if (!changes.length && ptsDelta === 0) continue;

        // i TD e gli eventi negativi in cima allo scontrino
        changes.sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0));
        out.push({
            id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name, team: now.team, pos: now.pos, nfl: now.nfl,
            changes, ptsDelta, ts: Date.now(),
        });
    }
    return out;
}

/**
 * Punteggio di un giocatore come va mostrato: prima del kickoff la proiezione
 * nel suo colore, a giornata iniziata il punteggio vero con accanto, in
 * piccolo, quello che era previsto.
 */
function ptsHTML(p) {
    // In bye non c'e' niente da contare: ne' punti ne' proiezione. Uno zero
    // direbbe "ha giocato e non ha fatto niente" — a dire perche' c'e' il
    // timbro BYE sulla foto.
    if (inBye(p)) return `<span class="pts-val pts-bye" title="Bye week">–</span>`;
    const val = fmt(effPts(p));
    if (pIsProjected(p)) return `<span class="pts-val proj-pts">${val}</span>`;
    /*
     * La sua partita non è ancora cominciata — gioca domenica, e intanto ne
     * sono partite altre. Resta la PROIEZIONE, in blu.
     *
     * Uno zero direbbe "ha giocato e non ha fatto niente", che è un'altra cosa.
     * Prima qui c'era un trattino, che almeno non mentiva ma buttava via
     * l'unica informazione disponibile: quanto ci si aspetta da lui. Il blu la
     * qualifica — nel sito vuol dire "previsto, non ancora successo" — e il
     * trattino resta per il caso limite in cui nemmeno la previsione c'è.
     *
     * NOTA: questo cambia solo cosa si LEGGE. Il totale di squadra continua a
     * sommare i punti veri (vedi `effPts`), quindi i numeri blu a schermo non
     * entrano in quel totale: la previsione della squadra sta nel numero
     * piccolo accanto al punteggio.
     */
    if (!daGiocare(p)) {
        const prev = p?.projected_points;
        return prev == null
            ? `<span class="pts-val proj-pts">–</span>`
            : `<span class="pts-val proj-pts">${fmt(P(prev))}</span>`;
    }
    const previsto = p?.projected_points == null ? ''
        : `<small class="pts-proj" title="projected">${fmt(P(p.projected_points))}</small>`;
    return `<span class="pts-val">${val}</span>${previsto}`;
}

/**
 * Questa settimana la sua squadra NFL non gioca. Lo si dice solo se il
 * calendario c'e' davvero (una giornata ha almeno 13 partite, quindi 26
 * squadre): senza, ognuno risulterebbe in bye. Chi non ha una squadra NFL
 * riconosciuta (svincolato, sigla vuota) non e' in bye — e' un'altra cosa.
 */
function inBye(p) {
    if (!p || p.placeholder || simDemo || !liveSchedule || liveSchedule.size < 20) return false;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    if (!ab || !(ESPN_TEAM_IDS[ab] || ESPN_TEAM_IDS[String(p.nfl_team || '').toUpperCase()])) return false;
    return !liveSchedule.has(ab);
}

/** Classe e timbro della foto di chi e' in bye. Il timbro e' un ::after sul
 *  contenitore della foto (vedi `.is-bye` in main.css). */
const byeFoto = (p) => (inBye(p) ? ' is-bye' : '');

/** La sua partita è cominciata? (se non si sa nulla, si suppone di sì) */
function daGiocare(p) {
    if (!p || p.placeholder) return false;
    // Col simulatore le partite si giocano per finta: senza questa riga il
    // calendario vero (partite ancora `pre`) rimetteva il trattino al posto dei
    // punti a ogni ridisegno, e i totali sembravano azzerarsi.
    if (simDemo) return true;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    const g = ab ? liveSchedule?.get(ab) : null;
    return g ? g.state !== 'pre' : true;
}

/**
 * «Mentre non c'eri»: la fotografia dell'ultimo giro non muore con la pagina.
 *
 * Dal telefono il Live non si tiene aperto: si guarda, si blocca lo schermo, si
 * riapre mezz'ora dopo. Fino a ieri quel ritorno era muto — `detectEvents`
 * senza una fotografia precedente restituisce zero, di proposito, per non
 * sparare coriandoli su cose successe chissa' quando. Ora la fotografia si
 * salva a ogni giro e al rientro si confronta con quella nuova: le giocate
 * perse si rivedono una per una, a tempo, invece di comparire gia' successe
 * dentro ai totali.
 *
 * La chiave porta stagione e giornata: la settimana dopo la fotografia vecchia
 * non c'entra piu' niente. La scadenza e' di sei ore — oltre, non e' piu' «il
 * mio ritorno alla partita», e' un'altra giornata.
 */
const SNAP_TTL_MS = 6 * 60 * 60 * 1000;
const snapKey = () => `topina_livesnap_v1_${CURRENT_SEASON}_${currentWeekNum}`;

function salvaSnapshot(snap) {
    // Solo a giornata cominciata: prima del kickoff sono tutti a zero e la
    // fotografia direbbe soltanto che nessuno ha ancora giocato. E mai una
    // fotografia VUOTA: il primo giro puo' arrivare qui prima delle rose, e
    // scriverla cancellerebbe quella della visita precedente — cioe' proprio
    // le giocate da rivedere.
    if (!giornataCominciata || !Object.keys(snap || {}).length) return;
    cacheSet(snapKey(), snap);
}

/** La fotografia dell'ultima visita, se e' di questa giornata e non e' vecchia. */
function snapshotSalvato() {
    try { return cacheGet(snapKey(), SNAP_TTL_MS) || null; } catch { return null; }
}

/** Cosa e' cambiato dall'ultimo giro. Al primo dopo l'apertura il confronto si fa con l'ultima visita (`daRivedere`). */
function eventiNuovi() {
    const curr = takeSnapshot(), piena = (s) => !!s && Object.keys(s).length > 0;
    // Una fotografia senza giocatori non conta come "giro precedente": capita
    // al primo passaggio, quando le rose non sono ancora arrivate.
    if (!piena(prevSnapshot) && piena(curr)) daRivedere = detectEvents(simDemo || pbpDemo() ? null : snapshotSalvato(), curr);
    const eventi = detectEvents(piena(prevSnapshot) ? prevSnapshot : null, curr);
    prevSnapshot = curr;
    if (!simDemo && !pbpDemo()) salvaSnapshot(curr);
    return eventi;
}

/**
 * Un giro: numeri nuovi a schermo, e la festa se se la merita. E' la strada di tutti: la lega, la demo del
 * play-by-play, il simulatore. La pagina si ricostruisce solo se sono cambiate le rose, se no si ritocca.
 */
function avanza() {
    const eventi = eventiNuovi(), prima = statoPrima;
    if (!leagueDrafted || !matchups.length || !scena || scena.vuota) render();
    else {
        const s = statoLive();
        dipingi(s, prima);
        festeggia(eventi, s, prima);
    }
    if (daRivedere?.length) { const persi = daRivedere; daRivedere = null; riproduciPersi(persi); }
}

/**
 * Rivede quello che si e' perso, in due tempi: prima i punti di tutti insieme, col tabellone che sale, poi le feste dei
 * titolari della squadra che si guarda, una alla volta. Un giocatore che mentre eri via ha fatto due touchdown ne
 * festeggia due: un confronto fra due fotografie non dice in che ordine sono successe le cose, ma dice quante.
 */
const MAX_REPLICHE = 8;
function riproduciPersi(eventi) {
    const conPunti = eventi.filter(e => Math.abs(e.ptsDelta) > 0 || e.changes.some(c => c.big));
    if (!conPunti.length || !scena || scena.vuota) return;
    // Mentre il cartello e' aperto la pagina mostra com'era PRIMA: con i totali nuovi gia' sotto, alla partenza della
    // replica i numeri tornavano indietro per risalire.
    dipingi(statoLive(new Map(conPunti.map(e => [e.name, e.ptsDelta]))));
    const era = scena;
    mostraRitorno(riassuntoRitorno(conPunti), () => { if (scena === era) dipingi(statoLive()); }, async () => {
        if (scena !== era) return;
        const s = statoLive(), sel = s.sel;
        dipingi(s, statoPrima);
        if (fermo()) return;
        const feste = conPunti.flatMap(e => festeDi(e, s, true)).filter(f => f.dati.l === sel).sort((a, b) => b.rango - a.rango).slice(0, MAX_REPLICHE);
        await new Promise(ok => setTimeout(ok, 1700));
        for (const f of feste) {
            // cambiata squadra o pagina, il resto non si recupera
            if (scena !== era || !siGuarda() || statoPrima.sel !== sel) return;
            await scena.fx.spara(f.tipo, { ...f.dati, breve: true });
        }
    });
}

/**
 * Quanti field goal ha segnato un giocatore fra due fotografie, UNA volta
 * ciascuno. `fg_made` e' il totale; le fasce lo ripetono divise per distanza,
 * quindi sommarle tutte contava ogni calcio due volte. Se il totale manca (una
 * fonte che porta solo le fasce) si ricompone dalle fasce.
 */
function calciDi(ev) {
    const d = (k) => Math.max(0, (ev.changes || []).find(c => c.key === k)?.delta || 0);
    const fasce = d('fg_0_39') + d('fg_40_49') + d('fg_50_plus');
    const tot = Math.max(d('fg_made'), fasce);
    const lunghi = Math.min(d('fg_50_plus'), tot);
    return { tot, lunghi, altri: tot - lunghi };
}

/**
 * I touchdown veri, non la somma delle statistiche: un passaggio da TD sta
 * due volte nei dati — `pass_td` al quarterback e `rec_td` al ricevitore — e
 * se li abbiamo tutti e due (anche in due squadre diverse) e' UN touchdown.
 * Squadra NFL per squadra NFL: i TD ricevuti contano sempre, quelli lanciati
 * solo per la parte che nessuno dei nostri ha preso.
 */
function touchdownDi(eventi) {
    const d = (e, k) => Math.max(0, (e.changes || []).find(c => c.key === k)?.delta || 0);
    const perSquadra = new Map();
    let altri = 0;
    for (const e of eventi) {
        const nfl = canonAbbr(e.nfl || '') || teamAbbrFromName(e.name) || e.name;
        const s = perSquadra.get(nfl) || { lanciati: 0, presi: 0 };
        s.lanciati += d(e, 'pass_td');
        s.presi += d(e, 'rec_td');
        perSquadra.set(nfl, s);
        altri += d(e, 'rush_td') + d(e, 'ret_td') + d(e, 'fum_td') + d(e, 'def_td') + d(e, 'def_ret_td');
    }
    let tot = altri;
    for (const s of perSquadra.values()) tot += s.presi + Math.max(0, s.lanciati - s.presi);
    return tot;
}

/** Cosa dire nel cartello: quanto ha fatto ognuna delle due squadre, e cosa e' successo. */
function riassuntoRitorno(eventi) {
    const entry = teamEntries()[teamIdx];
    // Solo la squadra selezionata: e' la tua giornata che si riassume, non la
    // sfida. L'avversario si vede comunque nel tabellone sotto.
    const squadre = [entry?.team].filter(Boolean).map(t => {
        const titolari = new Set((t.starters || []).map(p => p.name));
        const punti = eventi.filter(e => e.team === t.name && titolari.has(e.name))
            .reduce((a, e) => a + e.ptsDelta, 0);
        return { nome: displayName(t.name), punti };
    });
    // I fatti sono quelli della squadra selezionata: solo i suoi titolari,
    // quelli i cui punti stanno nel cartello. Prima si contava tutta la lega —
    // panchine e l'altra sfida comprese — e i touchdown uscivano il doppio.
    const inCampo = new Set([entry?.team].filter(Boolean)
        .flatMap(t => (t.starters || []).map(p => `${t.name}|${p.name}`)));
    const nostri = eventi.filter(e => inCampo.has(`${e.team}|${e.name}`));
    const conta = (chiavi) => nostri.reduce((a, e) => a + (e.changes || [])
        .filter(c => chiavi.includes(c.key) && c.delta > 0).reduce((x, c) => x + c.delta, 0), 0);
    const fatti = [
        [touchdownDi(nostri), 'touchdown', 'touchdowns'],
        [nostri.reduce((a, e) => a + calciDi(e).tot, 0), 'field goal', 'field goals'],
        [conta(['sack']), 'sack', 'sacks'],
        [conta(['def_int']), 'interception', 'interceptions'],
        [conta(['pass_int', 'fum_lost']), 'turnover', 'turnovers'],
    ].filter(([n]) => n > 0).map(([n, uno, piu]) => `${n} ${n === 1 ? uno : piu}`);
    return { squadre, fatti };
}

/**
 * Il cartello: al centro dello schermo, sopra la pagina, senza spostarla.
 * Resta un paio di secondi — il tempo di leggere quanto e' cambiato — e poi
 * parte la replica; un tocco lo chiude subito. Sta su `body` e non dentro il
 * Live: il primo polling ridisegna la pagina, e un cartello dentro sparirebbe
 * con lei.
 */
function mostraRitorno(r, annulla, poi) {
    document.querySelector('.live-ritorno')?.remove();
    const segno = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`;
    const el = document.createElement('div');
    el.className = 'live-ritorno';
    el.setAttribute('role', 'status');
    el.innerHTML = `
        <div class="live-ritorno-box">
            <span class="live-ritorno-kicker">While you were away</span>
            ${r.squadre.length ? `<div class="live-ritorno-score">${r.squadre.map(q => `
                <span><em>${escAttr(q.nome)}</em><b class="${q.punti > 0 ? 'is-up' : q.punti < 0 ? 'is-down' : ''}">${segno(q.punti)}</b></span>`).join('')}
            </div>` : ''}
            ${r.fatti.length ? `<p class="live-ritorno-fatti">${r.fatti.join(' · ')}</p>` : ''}
            <small>Replaying it now · tap to skip</small>
        </div>`;
    document.body.appendChild(el);

    let chiuso = false;
    const chiudi = (parti = true) => {
        if (chiuso) return;
        chiuso = true;
        window.removeEventListener('hashchange', via);
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' })
            .onfinish = () => el.remove();
        if (parti) poi();
        else annulla();
    };
    // cambiando pagina il cartello se ne va, e la replica non parte
    const via = () => chiudi(false);
    window.addEventListener('hashchange', via);
    el.addEventListener('click', () => chiudi());
    setTimeout(() => chiudi(), 2800);
}

function liveNow(p) {
    if (!p || p.placeholder) return false;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    const w = ab ? liveSchedule?.get(ab) : null;
    if (!w) return false;
    // Il tabellone è la fonte vera: dice "in corso" o "finita". La finestra
    // oraria resta solo come ripiego, per quando lo stato non c'è — una
    // partita che va ai supplementari sfora le tre ore e un quarto stimate.
    if (w.state === 'in') return true;
    if (w.state === 'post') return false;
    const now = Date.now();
    return now >= w.start.getTime() && now <= w.end.getTime();
}

/**
 * La sua partita è finita: il punteggio non si muoverà più.
 * Vale anche per le difese, che il team lo tengono nel nome.
 */
function gameOver(p) {
    if (!p || p.placeholder) return false;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    return ab ? liveSchedule?.get(ab)?.state === 'post' : false;
}

/**
 * Il suo lato è quello che sta giocando ORA — come nell'app Fantasy ESPN, che
 * non sa quali 11 sono davvero in campo e quindi accende tutta la squadra che
 * ha la palla. Per un D/ST è al contrario: scende in campo quando è LUI a
 * difendere, cioè quando ce l'ha l'avversario.
 */
function inCampoOra(p) {
    if (!liveNow(p)) return false;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    const g = ab ? liveSchedule?.get(ab) : null;
    if (!g?.possesso) return false;
    const role = (p.position_in_team || p.position || '').toUpperCase();
    const miaPalla = g.possesso === 'mia';
    return (role === 'DEF' || role === 'D/ST') ? !miaPalla : miaPalla;
}

/** In più, quel possesso è dentro la red zone. */
function inRedZoneOra(p) {
    if (!inCampoOra(p)) return false;
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name);
    const eventId = liveSchedule?.get(ab)?.eventId;
    return !!(eventId && situationByEvent.get(String(eventId))?.redZone);
}


/* ============================================================
   SCORE RACE — i punti delle due squadre, giocata per giocata
   ============================================================ */

/** Nomi degli atleti ESPN risolti per la race ('' = cercato e non trovato). */
const nomiAtletiRace = new Map();
let raceInCorso = false;

/** Di chi e' un contributo di scorePlay: un nostro giocatore, una nostra difesa, o nessuno. */
function chiEDellaRace(idx) {
    return (c) => {
        if (c.defTeamId) return idx.byDefTeam.get(String(c.defTeamId)) || null;
        const id = String(c.espnId);
        const nome = ESPN_ID_TO_NAME.get(id) || nomiAtletiRace.get(id);
        return idx.byAthlete.get(id) || (nome ? idx.byName.get(normName(nome)) : null) || null;
    };
}

/** Le ore delle giocate. Una riga di servizio senza orario prende quella di adesso: a partita passata si scarta. */
function oreVere(g, lista) {
    const tetto = +g.start + 6 * 3600e3, ore = lista.map(x => x.ts).filter(t => t <= tetto);
    return ore.length ? ore : [+g.start];
}

/** La partita NFL di un titolare (le difese hanno la squadra solo nel nome). */
const partitaDi = (p) => liveSchedule?.get(canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name) || '') || null;

/* ============================================================
   NEXT UP — chi deve ancora giocare, e cosa sistemare prima
   ============================================================ */

const QUANDO_NU = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const quandoNU = (ms) => QUANDO_NU.format(new Date(ms)).replace(',', '');

/** "in 2h 05m" fino al kickoff: e' la scadenza, e va letta a colpo d'occhio. */
function traQuanto(ms) {
    const min = Math.round((ms - Date.now()) / 60000);
    if (min <= 0) return 'kicking off now';
    if (min < 60) return `in ${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    if (h < 24) return `in ${h}h ${String(m).padStart(2, '0')}m`;
    return `in ${Math.floor(h / 24)}d ${h % 24}h`;
}

const statoCortoNU = (stato) => {
    const k = String(stato).toLowerCase().replace(/[^a-z]+/g, '-');
    return INJ_LABEL[k]?.[0] || '';
};

function prossimiHTML(dati, squadra) {
    // chi compare in un avviso si riconosce anche nella lista, col suo colore
    const segnati = new Map();
    for (const a of dati.avvisi) {
        for (const n of a.chi) if (!segnati.has(n) || a.livello === 'fix') segnati.set(n, a.livello);
    }
    const riga = (v) => {
        const p = v.p;
        // chi ha gia' giocato porta i punti veri, non piu' la proiezione
        const fatto = v.gioca === 'post' || v.gioca === 'in';
        const avv = String(p.opponent || '');
        const vs = avv ? `${avv.startsWith('@') ? '@' : 'vs'} ${escAttr(avv.replace('@', ''))}` : '';
        const inj = statoCortoNU(v.stato);
        const segno = segnati.get(p.name);
        return `
        <li class="nu-row${v.titolare ? '' : ' is-bench'}${segno ? ` is-${segno}` : ''}${v.gioca === 'post' ? ' is-done' : ''}${v.gioca === 'in' ? ' is-live' : ''}" data-player-modal
            data-player-name="${escAttr(p.name)}" data-pos="${escAttr(v.pos)}" data-nfl="${escAttr(p.nfl_team || '')}" data-year="${CURRENT_SEASON}">
            <img class="nu-photo" src="${cachedHeadshot(p.name)}" alt="" loading="lazy"
                data-headshot data-player-name="${escAttr(p.name)}" data-team="${escAttr(p.nfl_team || '')}" data-pos="${escAttr(v.pos)}">
            <span class="nu-who">
                <b>${escAttr(p.name)}</b>
                <small><em class="${v.titolare ? 'nu-slot' : 'nu-slot nu-slot--bench'}">${v.titolare ? escAttr(v.slot) : 'Bench'}</em>${v.pos}${vs ? ` · ${vs}` : ''}</small>
            </span>
            ${inj ? `<span class="nu-inj" title="${escAttr(v.stato)}">${inj}</span>` : '<span></span>'}
            ${fatto
                ? `<span class="nu-proj nu-proj--real" title="Fantasy points">${fmt(P(p.fantasy_points))}</span>`
                : `<span class="nu-proj" title="Projected points">${v.proj != null ? v.proj.toFixed(1) : '—'}</span>`}
        </li>`;
    };

    const avvisi = dati.avvisi.length ? `
        <section class="nu-sec">
            <h3>Before kickoff</h3>
            <ol class="nu-alerts">${dati.avvisi.map(a => `
                <li class="nu-alert is-${a.livello}">
                    <span class="nu-alert-tag">${a.livello === 'fix' ? 'Fix' : 'Check'}</span>
                    <span class="nu-alert-txt">${escAttr(a.testo)}
                        <small>${a.scadenza ? `locks ${quandoNU(a.scadenza)} · ${traQuanto(a.scadenza)}` : 'this week'}</small></span>
                </li>`).join('')}
            </ol>
        </section>` : `
        <p class="nu-ok">Nothing to fix: every starter still to play is healthy, and no bench player projects
           clearly more than the starter he could replace.</p>`;

    const gruppi = dati.gruppi.map(g => `
        <section class="nu-sec">
            <h3>${quandoNU(g.kickoff)} <small>${traQuanto(g.kickoff)}</small></h3>
            <ul class="nu-list">${g.giocatori.map(riga).join('')}</ul>
        </section>`).join('');

    const inCorso = dati.inCorso.length ? `
        <section class="nu-sec nu-sec--live">
            <h3>Playing now <small>locked</small></h3>
            <ul class="nu-list">${dati.inCorso.map(riga).join('')}</ul>
        </section>` : '';

    // barrati, in fondo: servono a vedere la settimana intera, non a decidere
    const giocati = dati.giocati.map(g => `
        <section class="nu-sec nu-sec--done">
            <h3>${quandoNU(g.kickoff)} <small>Final</small></h3>
            <ul class="nu-list">${g.giocatori.map(riga).join('')}</ul>
        </section>`).join('');

    const bye = dati.bye.length ? `
        <section class="nu-sec">
            <h3>No game this week</h3>
            <ul class="nu-list">${dati.bye.map(riga).join('')}</ul>
        </section>` : '';

    return `
    <header class="nu-head">
        <h2>${escAttr(displayName(squadra.name))}</h2>
        <p>Lineups lock player by player, at the kickoff of his game. Italian time.</p>
    </header>
    ${avvisi}
    ${inCorso}
    ${gruppi}
    ${bye}
    ${giocati ? `<p class="nu-divider">Already played</p>${giocati}` : ''}`;
}

/**
 * Riscrive la linguetta e il pannello. Si vede solo sul Live, a draft fatto e
 * col calendario NFL in mano, e solo finche' qualcuno della squadra deve ancora
 * giocare: a giornata cominciata per tutti non resta niente da decidere.
 */
function aggiornaProssimi() {
    const suLive = (location.hash || '').replace('#', '') === 'live';
    const entry = teamEntries()[teamIdx];
    if (!suLive || !entry?.team || !leagueDrafted || !liveSchedule) {
        aggiornaPannello({ visibile: false });
        return;
    }
    const dati = prossimiDi(entry.team, (p) => {
        const g = partitaDi(p);
        return g ? { start: g.start, state: g.state } : null;
    });
    const visibile = dati.gruppi.length > 0 || dati.inCorso.length > 0 || dati.avvisi.length > 0;
    const fix = dati.avvisi.filter(a => a.livello === 'fix').length;
    aggiornaPannello({
        visibile,
        html: prossimiHTML(dati, entry.team),
        badge: fix ? { n: fix, livello: 'fix' } : dati.avvisi.length ? { n: dati.avvisi.length, livello: 'check' } : null,
        dopo: (corpo) => hydrateHeadshots(corpo),
    });
}

// cambiando pagina la linguetta va via, tornando sul Live ricompare
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => aggiornaProssimi());

/**
 * Dove va lo scarto di un titolare: all'ultima giocata della sua partita, che
 * a gara finita e' la fine e a gara in corso e' "adesso". Prima del kickoff
 * nessuno scarto: non ha ancora giocato.
 */
function fineDellaPartita(p) {
    const g = partitaDi(p);
    if (!g?.eventId || g.state === 'pre') return null;
    const lista = giocateDi.get(String(g.eventId)) || [];
    if (lista.length) return { ts: Math.max(...oreVere(g, lista)), eventId: String(g.eventId) };
    return { ts: Math.min(Date.now(), g.end.getTime()), eventId: String(g.eventId) };
}

/** Le giocate delle sole partite in cui gioca un titolare di una delle due squadre. */
function giocateDellaRace(entry) {
    const partite = new Set();
    for (const t of [entry.team, entry.opp]) {
        for (const p of t?.starters || []) {
            const g = partitaDi(p);
            if (g?.eventId) partite.add(String(g.eventId));
        }
    }
    return [...partite].flatMap(id => giocateDi.get(id) || []);
}

/* ============================================================
   LO STATO — quello che tutte le visioni disegnano
   ============================================================ */

const ruoloDi = (p) => { const r = (p?.position_in_team || p?.position || '').toUpperCase(); return r === 'D/ST' ? 'DEF' : r; };
const siglaDi = (p) => canonAbbr(p?.nfl_team || '') || teamAbbrFromName(p?.name || '') || '';
/** "8:42 - 3rd" → "Q3 8:42"; quello che non e' un cronometro ("Halftime") resta com'e'. */
const orologio = (d) => String(d || '').replace(/^(\d+:\d+) - (\d)\w+$/, 'Q$2 $1').replace(/^(\d+:\d+) - OT$/, 'OT $1');
const NESSUNO = { nome: '–', corto: '–', breve: '–', pos: '', nfl: '', f: 'vuoto', pts: 0, proj: null, testo: '', dove: '', avv: '', inj: '', foto: 'images/fallback-player.svg', attr: '', dati: {} };

/** La riga di statistiche di un giocatore, le due o tre voci che contano per il suo ruolo. */
function rigaStat(pos, s = {}) {
    const n = (k) => Math.round(+s[k] || 0), td = n('rush_td') + n('rec_td') + n('ret_td') + n('fum_td'), r = [];
    if (pos === 'QB') r.push(`${n('pass_yds')} yd`, n('pass_td') && `${n('pass_td')} TD`, n('pass_int') && `${n('pass_int')} INT`, n('rush_yds') > 9 && `${n('rush_yds')} rush`);
    else if (pos === 'K') r.push(`${statValue(s, 'fg_made')} FG`, `${n('pat_made')} XP`);
    else if (pos === 'DEF') r.push(`${n('sack')} ${n('sack') === 1 ? 'sack' : 'sacks'}`, `${n('def_int')} INT`, n('def_td') + n('def_ret_td') > 0 && `${n('def_td') + n('def_ret_td')} TD`);
    else r.push(n('rush_att') && `${n('rush_yds')} rush yd`, (n('rec') || !n('rush_att')) && `${n('rec')} rec`, (n('rec') || !n('rush_att')) && `${n('rec_yds')} yd`, td > 0 && `${td} TD`);
    return r.filter(Boolean).join(', ');
}

/** Un giocatore come lo leggono le visioni. `meno`: punti da togliere, per la replica di "While you were away". */
function xDi(p, meno) {
    if (!p) return NESSUNO;
    const pos = ruoloDi(p), nfl = siglaDi(p), g = partitaDi(p), finta = simDemo || !!pbpDemo();
    const f = inBye(p) ? 'bye' : finta ? 'in' : g ? (g.state === 'in' || g.state === 'post' ? g.state : 'pre') : p.started || P(p.fantasy_points) ? 'post' : 'pre';
    const raw = String(p.opponent || '').trim(), sfida = raw.replace('@', ''), casa = !raw.startsWith('@');
    return {
        p, nome: p.name, corto: nomeCorto(p), breve: shortName(p), pos, nfl, f,
        pts: P(p.fantasy_points) - (meno?.get(p.name) || 0),
        proj: p.projected_points == null ? null : P(p.projected_points),
        testo: prima(f) ? '' : rigaStat(pos, p.stats),
        dove: f === 'bye' ? 'Bye' : finta ? '' : f === 'pre' ? (g ? quandoNU(g.start) : '') : f === 'in' ? orologio(g.detail) : 'Final',
        sfida, casa, avv: sfida ? `${casa ? 'vs' : '@'} ${sfida}` : '',
        palla: inCampoOra(p), rz: inRedZoneOra(p), inj: injuryTagHTML(p, true),
        logo: pos === 'DEF', foto: pos === 'DEF' ? logoNfl(nfl) : cachedHeadshot(p.name),
        attr: `data-player-modal data-player-name="${escAttr(p.name)}" data-pos="${escAttr(pos)}" data-nfl="${escAttr(p.nfl_team || nfl)}" data-year="${CURRENT_SEASON}" ${gameAttr(p)}`,
        dati: { game: gameAttr(p).slice('data-game="'.length, -1) },
    };
}
const prima = (f) => f === 'pre' || f === 'bye' || f === 'vuoto';

/** Lo stato della sfida guardata (la forma sta in testa a ui/live-scena.js). Senza rose, solo i posti vuoti. */
function statoLive(meno) {
    const entry = teamEntries()[teamIdx], m = entry?.m, vuota = !m || !leagueDrafted;
    const lati = [m?.team1, m?.team2].map(t => {
        const c = vuota ? {} : titolariInCampo(t), nome = t ? displayName(t.name) : '';
        const tit = [c.QB, c.RB1, c.RB2, c.WR1, c.WR2, c.TE, c.FLEX, c.DEF, c.K].map(p => xDi(p, meno));
        const persi = meno ? (t.starters || []).reduce((a, p) => a + (meno.get(p.name) || 0), 0) : 0;
        const previsti = tit.filter(x => x.proj != null);
        return {
            key: TEAM_KEYS[nome] || null, nome, tit, pan: vuota ? [] : (t.bench || []).map(p => xDi(p, meno)),
            tot: vuota ? 0 : P(t.score) - persi,
            proj: vuota ? null : t.projected_score != null ? P(t.projected_score) : previsti.length ? previsti.reduce((a, x) => a + x.proj, 0) : null,
            mancano: tit.filter(x => x.f === 'pre').length, ora: tit.filter(x => x.f === 'in').length,
        };
    });
    const tutti = lati.flatMap(l => l.tit), via = !vuota && (giornataCominciata || lati.some(l => l.tot > 0 && !(l.proj != null && !tutti.some(x => !prima(x.f)))));
    const finita = via && !tutti.some(x => x.f === 'pre' || x.f === 'in');
    // Per la probabilita' e la race: chi e' fuori adesso non porta piu' tutti i suoi punti.
    for (const t of [m?.team1, m?.team2]) for (const p of t?.starters || []) {
        const inGara = infortunioDiGiornata(p);
        p.fisico_ora = inGara ? inGara.status || 'ok' : '';
    }
    let prob = null;
    if (!vuota && winCalib && !finita) {
        const wp = matchupWinProb(m.team1, m.team2, winCalib);
        if (wp.ready && !wp.settled) prob = { p1: wp.p1, exp1: wp.exp1, exp2: wp.exp2 };
    }
    const primo = Math.min(...tutti.filter(x => x.f === 'pre' && x.p).map(x => +(partitaDi(x.p)?.start || Infinity)));
    return { lati, prob, via, finita, quando: Number.isFinite(primo) ? quandoNU(primo) : '', sel: m && entry.team === m.team2 ? 1 : 0, round: etichettaRound };
}

/* ============================================================
   LA SCENA — si costruisce una volta, poi si ritocca
   ============================================================ */

/** Le visioni che stanno in un file loro: si scarica solo quella scelta. */
const VISIONI = { lame: () => import('../ui/live-lame.js?v=6'), zone: () => import('../ui/live-sezioni.js?v=4') };
const CLASSE = { campo: 'lv--campo', lame: 'lv--lame', zone: 'lv--sez' };
let visione = { nome: 'campo', monta: vistaCampo }, visionePronta = Promise.resolve();
function preparaVista() {
    const nome = vistaLive();
    visionePronta = (async () => {
        let v = { nome: 'campo', monta: vistaCampo };
        if (VISIONI[nome]) {
            try { v = { nome, monta: (await VISIONI[nome]()).monta }; }
            catch (e) { console.warn('[live] visione non caricata, resta il campo:', e.message); }
        }
        if (vistaLive() === nome) visione = v;
    })();
    return visionePronta;
}

/** Quello che c'e' a schermo: { el, nome, vista, fx, firma, vuota, confronta, tutte }, o null. */
let scena = null;
/** Lo stato disegnato per ultimo: e' da li' che i numeri salgono al giro dopo. */
let statoPrima = null;

const siGuarda = () => location.hash.startsWith('#live') && !document.hidden;
const q = (sel) => scena.el.querySelector(sel);
/** Chi c'e' in pagina: se cambia (un GM che schiera un altro a partite in corso) non basta ritoccare i numeri. */
const firmaDi = (s) => s.lati.map(l => `${l.nome}:${[...l.tit, ...l.pan].map(x => x.nome).join()}`).join('|');
const squadreMenu = () => teamEntries().map(e => ({ nome: displayName(e.team.name), key: TEAM_KEYS[displayName(e.team.name)] }));

function smonta() {
    if (!scena) return;
    scena.fx.ferma();
    scena.vista.smonta();
    scena = null;
}

function render() {
    const root = document.getElementById('live-root');
    if (!root) return;
    const confronta = !!scena?.confronta, scheletro = root.querySelector('.lv-skel');
    smonta();
    if (teamIdx >= teamEntries().length) teamIdx = 0;
    const s = statoLive(), vuota = !matchups.length || !leagueDrafted;
    // Senza rose resta il campo coi posti vuoti, qualunque visione sia scelta: si vede che manca il contenuto, non
    // che la pagina e' rotta.
    const v = vuota ? { nome: 'campo', monta: vistaCampo } : visione;
    root.innerHTML = `<div class="lv ${CLASSE[v.nome]}${giornataCominciata ? ' is-giornata' : ''}" data-vede="${s.sel}" style="${colori(s)}">
        <div class="live-header"><span class="live-header-kicker"></span>
            <div class="live-header-right"><span class="live-header-updated"></span><button class="live-refresh-btn" type="button" aria-label="Refresh">↻</button>${matchups.length ? menuHTML(squadreMenu(), teamIdx) : ''}</div></div>
        ${duoHTML(s)}
        <div class="palco">${vuota || v.nome === 'lame' ? '' : '<button type="button" class="live-compare-btn">Compare</button>'}<div class="vista"></div><div class="conf"${v.nome === 'campo' ? ' hidden' : ''}>${vuota || v.nome === 'campo' ? '' : pancaHTML(s)}</div></div>
        ${vuota ? `<p class="live-nodraft-note">${matchups.length ? 'The draft has not happened yet: rosters will appear as soon as it is done. <a href="#draft">Go to the draft ›</a>' : 'Lineups are not reachable right now. Try again in a moment.'}</p>` : `
        <section class="bk-live" id="live-records"></section>
        <section class="sotto"><div class="race"><h2>Score race</h2><div></div></div><div><h2>Latest plays</h2><div class="feed"></div></div></section>
        <section class="ing" hidden><h2>Inside the game</h2><div class="ir" role="group" aria-label="Games"></div><div class="ib"></div></section>
        <section class="infe" hidden><h2>Injury report</h2><div></div></section>`}
    </div>`;
    const el = root.firstElementChild, box = el.querySelector('.vista');
    el.style.setProperty('--vw', `${document.documentElement.clientWidth}px`);
    // chi cambia squadra dalla visione stessa (swipe, freccia) l'ha gia' fatta entrare
    const vai = (lato) => { const i = teamIdx - teamIdx % 2 + lato; if (i !== teamIdx) cambiaSquadra(i, null); };
    scena = { el, nome: v.nome, vuota, firma: firmaDi(s), confronta: false, tutte: false, vista: v.monta({ box, s, vai, idrata: hydrateHeadshots }) };
    scena.fx = creaFx({ bersaglio, testa: () => q('.tbl'), palco: () => (scena.confronta ? { el: q('.fac'), raggio: '22px' } : scena.vista.palco()) });
    ing.id = ing.scelta ? ing.id : null;

    const menu = el.querySelector('.sq');
    if (menu) legaMenu(menu, (i) => cambiaSquadra(i));
    el.querySelector('.live-refresh-btn').onclick = (e) => {
        e.currentTarget.classList.add('gira');
        loadData({ silent: true }).finally(() => el.querySelector('.live-refresh-btn')?.classList.remove('gira'));
    };
    el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.matches('.tbl-t') && matchups.length) cambiaSquadra(teamIdx - teamIdx % 2 + +b.dataset.lato);
        else if (b.matches('.live-compare-btn')) confronto(!scena.confronta);
        else if (b.dataset.feed != null) { scena.tutte = !scena.tutte; dipingiGiocate(statoPrima); }
        else if (b.dataset.ir) { const g = liveSchedule?.get(b.dataset.ir); Object.assign(ing, { id: String(g?.eventId || ''), scelta: true, attacco: null }); giocataScelta = null; dipingiPartita(statoPrima); }
        else if (b.dataset.chi) { ing.attacco = b.dataset.chi; dipingiPartita(statoPrima); }
    });
    hydrateHeadshots(el);
    dipingi(s);
    if (confronta && !vuota && v.nome !== 'lame') confronto(true, false);
    scena.vista.misura();
    // dallo scheletro i posti sono gia' al loro posto: sfuma e basta. Il campo dipinto si colora comunque
    if (scheletro) svanisci(root, scheletro);
    if (!vuota && (!scheletro || v.nome === 'zone')) scena.vista.entra?.();
    disegnaRecord();
    if (vuota) return;

    // ?fxdemo=rec_td — una volta sola per caricamento, non a ogni ridisegno
    const daUrl = new URLSearchParams(location.search).get('fxdemo');
    if (daUrl && !fxDemoFatta) { fxDemoFatta = true; setTimeout(() => provaEffetto(daUrl), 1500); }
    // ?recdemo=1: manda in onda gli ultimi record caduti davvero
    if (new URLSearchParams(location.search).get('recdemo') && !recDemoFatta) {
        recDemoFatta = true;
        registroLega({ leggero: true }).then(reg => ultimeNotizie(reg).slice(0, 2).forEach(mandaInOnda)).catch(() => {});
    }
}

/** Porta a schermo lo stato `s`. `da`: quello di prima, se i numeri devono salire. */
function dipingi(s, da = null) {
    if (!scena.vuota && firmaDi(s) !== scena.firma) { render(); return; }
    const { el } = scena;
    el.classList.toggle('is-giornata', giornataCominciata);
    el.dataset.vede = s.sel;
    aggiornaDuo(q('.tbl'), s, !!da);
    scena.vista.aggiorna(s, scena.confronta ? null : da);
    if (q('.fac')) aggiornaConfronto(q('.conf'), s, scena.confronta ? da : null);
    if (q('.pan')) aggiornaPanca(q('.conf'), s);
    statoPrima = s;
    const menu = q('.sq'), stato = q('.live-header-kicker'), h = `${pbpDemo() || simDemo ? '<span class="live-demo-badge">DEMO · not real numbers</span>' : ''}${usingEspnFallback ? '<span class="live-source-badge">from ESPN</span>' : ''}${statusBadgeHTML()}`.trim();
    if (menu) segnaMenu(menu, squadreMenu(), teamIdx);
    if (stato._html !== h) { stato._html = h; stato.innerHTML = h; stato.hidden = !h; }
    q('.live-header-updated').textContent = oraCorrente();
    if (scena.vuota) return;
    aggiornaGiocate();
    dipingiInfortuni(s);
    aggiornaProssimi();
}

/** Le misure che il CSS non sa: la larghezza vera della pagina, l'altezza delle lame, la race. */
function misura() {
    if (!scena || !scena.el.getClientRects().length) return;
    scena.el.style.setProperty('--vw', `${document.documentElement.clientWidth}px`);
    scena.vista.misura();
    if (!scena.vuota) dipingi(statoLive());
}

/**
 * Si passa a un'altra squadra. Se e' l'avversaria la pagina resta quella: gira solo la visione. `liscio`: la visione
 * fa entrare l'altra; false, la mette e basta; null, l'ha gia' girata lei.
 */
function cambiaSquadra(i, liscio = true) {
    const entries = teamEntries();
    if (!entries[i]) return;
    const stessa = scena && !scena.vuota && entries[i].m === entries[teamIdx]?.m;
    if (i === teamIdx && !scena?.confronta) return;
    teamIdx = i;
    if (!stessa) { if (scena) scena.confronta = false; ing.scelta = false; render(); return; }
    scena.fx.ferma();
    if (scena.confronta) confronto(false, false);
    Object.assign(ing, { id: null, scelta: false, attacco: null });
    giocataScelta = null;
    const s = statoLive();
    if (liscio !== null) scena.vista.mostra(s.sel, liscio);
    dipingi(s);
}

/** Il tasto Compare: i nove posti faccia a faccia al posto della visione, e ritorno. */
function confronto(si, anima = true) {
    const box = q('.conf'), vista = q('.vista'), b = q('.live-compare-btn'), s = statoPrima;
    scena.fx.ferma();
    scena.confronta = si;
    if (si && !q('.fac')) {
        box.innerHTML = confrontoHTML(s) + pancaHTML(s);
        hydrateHeadshots(box);
        aggiornaConfronto(box, s);
        aggiornaPanca(box, s);
    }
    vista.hidden = si;
    box.hidden = !si && scena.nome === 'campo';
    if (q('.fac')) q('.fac').hidden = !si;
    scena.el.classList.toggle('lv--conf', si);
    scena.el.classList.toggle(CLASSE.zone, scena.nome === 'zone' && !si);
    b.textContent = si ? 'Back' : 'Compare';
    b.setAttribute('aria-label', si ? `Back to ${s.lati[s.sel].nome}` : 'Compare the two teams');
    dipingiGiocate(s);
    if (!anima) return;
    if (!si) { scena.vista.entra?.(); return; }
    box.classList.add('entra');
    setTimeout(() => box.classList.remove('entra'), 1200);
}

/* ── Score race e ultime giocate ── */

/** Giocate nuove: race, ultime giocate, partita guardata. I nomi che la mappa statica non sa arrivano un attimo dopo. */
async function aggiornaGiocate() {
    if (!scena || scena.vuota || !statoPrima) return;
    dipingiGiocate(statoPrima);
    dipingiPartita(statoPrima);
    if (raceInCorso) return;
    const entry = teamEntries()[teamIdx], idx = rosterIndex(), mancanti = new Set();
    // Senza il nome le giocate di un rookie non sarebbero di nessuno, e tutti i suoi punti arriverebbero come scarto a
    // fine partita, in un gradino solo.
    for (const g of giocateDellaRace(entry)) {
        for (const id of Object.values(g.actors || {}).map(String)) {
            if (!idx.byAthlete.has(id) && !ESPN_ID_TO_NAME.has(id) && !nomiAtletiRace.has(id)) mancanti.add(id);
        }
    }
    if (!mancanti.size) return;
    raceInCorso = true;
    try {
        await Promise.all([...mancanti].map(async id => { nomiAtletiRace.set(id, (await resolveAthlete(id).catch(() => null))?.name || ''); }));
    } finally { raceInCorso = false; }
    if (scena && !scena.vuota) dipingiGiocate(statoPrima);
}

/** I dati della race: le finestre in cui si gioca, le giocate dei titolari, i due totali. Null senza calendario. */
function datiRace(entry) {
    const lati = [entry.m.team1, entry.m.team2].map(t => ({ nome: t.name, titolari: t.starters || [] })), finestre = new Map();
    for (const p of lati.flatMap(l => l.titolari)) {
        const g = partitaDi(p);
        if (!g?.eventId || finestre.has(g.eventId)) continue;
        const lista = giocateDi.get(String(g.eventId)) || [], ore = lista.length ? oreVere(g, lista) : null;
        finestre.set(g.eventId, { a: ore ? Math.min(...ore, +g.start) : +g.start, b: ore && g.state === 'post' ? Math.max(...ore) : Math.max(+g.end, g.state === 'in' ? Date.now() : 0) });
    }
    if (!finestre.size) return null;
    const { eventi, finali } = costruisciRace(giocateDellaRace(entry), lati, chiEDellaRace(rosterIndex()), fineDellaPartita);
    // chi e' in campo ha davanti il resto della sua partita, gli altri la loro intera
    const adesso = Date.now();
    const previsto = lati.map(l => curvaPrevista(l.titolari.map(p => {
        const g = partitaDi(p);
        return g ? { a: Math.max(+g.start, adesso), b: Math.max(+g.end, adesso + 10 * 60e3), punti: winCalib ? puntiAttesi(p, winCalib) : 0 } : { punti: 0 };
    }), adesso));
    return { ...asseVivo([...finestre.values()]), eventi, finali, previsto, adesso };
}

/** Le giocate dei titolari delle due squadre, dalla piu' recente. */
function giocateDei(s) {
    const chi = new Map(), out = [];
    s.lati.forEach((l, i) => l.tit.forEach(x => x.p && chi.set(x.nome, { l: i, x })));
    for (const c of pbpCards) {
        for (const a of c.actors) {
            const y = a.own && chi.get(a.own.name);
            if (!y || !(Math.abs(a.pts || 0) >= .1)) continue;
            const g = partitaDi(y.x.p), td = a.pts > 0 && a.role !== 'kicker' && /touchdown/i.test(c.type);
            out.push({ id: `${c.id}${a.own.name}`, ...y, pts: a.pts, testo: `${td ? 'Touchdown, ' : ''}${String(a.line || '').replace(/ · /g, ', ')}`, partita: g ? (y.x.casa ? `${y.x.sfida} @ ${y.x.nfl}` : `${y.x.nfl} @ ${y.x.sfida}`) : '' });
        }
    }
    return out;
}

function dipingiGiocate(s) {
    const race = q('.race'), dati = datiRace(teamEntries()[teamIdx]), box = race.lastElementChild, W = box.clientWidth;
    race.hidden = !dati;
    if (dati && W) {
        const h = raceSVG(dati, s, W, stretto.matches ? 250 : 300);
        if (box._html !== h) { box._html = h; box.innerHTML = h; }
    }
    const giocate = giocateDei(s);
    if (aggiornaFeed(q('.feed'), giocate, scena.tutte)) hydrateHeadshots(q('.feed'));
    const via = [...s.lati[0].tit, ...s.lati[1].tit].filter(x => x.f === 'pre' && x.p).map(x => +(partitaDi(x.p)?.start || Infinity));
    const primo = Math.min(...via), u = giocate.find(g => Math.abs(g.pts) >= 1), ult = q('.ult');
    aggiornaUltima(ult, u, Number.isFinite(primo) ? `First kickoff ${quandoNU(primo)}` : '');
    if (ult && u) hydrateHeadshots(ult);
}

/* ── Il referto medico della squadra guardata: titolari e panchina, solo se c'e' qualcosa da dire ── */
function dipingiInfortuni(s) {
    const l = s.lati[s.sel], box = q('.infe');
    const righe = [...l.tit, ...l.pan].filter(x => x.p).map(x => [x, statoFisico(x.p)]).filter(([, t]) => t);
    const h = righe.map(([x, t]) => `<div>${x.inj}<b>${escAttr(x.nome)}</b><span>${escAttr(t.replace(' · ', ', '))}</span></div>`).join('');
    box.hidden = !h;
    if (box._html !== h) { box._html = h; box.lastElementChild.innerHTML = h; }
}

/* ============================================================
   IL CAMPO — la visione di partenza: una squadra in formazione
   ============================================================ */

function vistaCampo({ box, s }) {
    box.classList.add('campo-n', 'live-stage', 'no-entrance');
    let vede = s.sel;
    const squadra = (i) => { const e = teamEntries()[teamIdx - teamIdx % 2 + i], t = e?.team || { name: '' }; return !leagueDrafted || !e ? emptyRoster(t) : t; };
    const cerca = (x) => (x.p ? box.querySelector(`.live-field-slider[data-swipe] [data-slot-player="${CSS.escape(x.nome)}"]`) : null);
    function disegna() {
        box.querySelectorAll('.live-field-slider').forEach(e => e.remove());
        box.insertAdjacentHTML('afterbegin', fieldHTML(squadra(vede)));
        const el = box.firstElementChild, freccia = el.querySelector('[data-swap]');
        if (!matchups.length) { freccia?.closest('.live-swap-edge').remove(); return; }
        hydrateHeadshots(el);
        idrataNumeri(el);
        senzaScatti(box);
        freccia?.addEventListener('click', () => cambiaSquadra(teamIdx ^ 1));
        bindSwipe(el);
    }
    disegna();

    return {
        aggiorna(n, da) {
            const l = n.lati[vede], o = da?.lati[vede];
            for (const k of ['tit', 'pan']) l[k].forEach((x, i) => { const e = cerca(x); if (e) aggiornaSlot(e, x, o?.[k][i]); });
        },
        /** Dissolvenza incrociata: la copia della squadra che esce scorre via mentre l'altra entra dal lato opposto. */
        mostra(i, liscio) {
            if (i === vede) return;
            const via = box.querySelector('[data-swipe]'), copia = liscio && !fermo() && via?.getClientRects().length ? via.cloneNode(true) : null, alto = box.offsetHeight;
            vede = i;
            disegna();
            if (!copia) return;
            copia.classList.add('live-ghost');
            copia.removeAttribute('data-swipe');
            box.style.minHeight = `${alto}px`;
            box.append(copia);
            const opz = { duration: 440, easing: 'cubic-bezier(.22,1,.36,1)' }, v = i ? 1 : -1;
            copia.animate([{ opacity: 1 }, { transform: `translateX(${-42 * v}%)`, opacity: 0 }], { ...opz, fill: 'forwards' }).onfinish = () => { copia.remove(); box.style.minHeight = ''; };
            box.firstElementChild.animate([{ transform: `translateX(${42 * v}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], opz);
        },
        entra() { box.classList.add('entra'); setTimeout(() => box.classList.remove('entra'), 1000); },
        misura() {},
        bersaglio(i, k) {
            const e = i === vede && cerca(statoPrima.lati[i].tit[k]);
            if (!e || !e.getClientRects().length) return null;
            const b = e.querySelector('.slot-photo').getBoundingClientRect(), m = Math.min(b.width, b.height), x = b.left + (b.width - m) / 2;
            return { el: e, tondo: true, poli: quadro({ left: x, right: x + m, top: b.top, bottom: b.top + m }) };
        },
        palco: () => ({ el: box.querySelector('.live-field-solo'), raggio: inPiedi.matches && stretto.matches ? '0px' : '22px' }),
        smonta() {},
    };
}

/** Un giocatore sul campo o in panchina: numeri, anello, targhetta, possesso. */
function aggiornaSlot(e, x, era) {
    const { p } = x, c = e.classList, v = e.querySelector('.slot-pts'), h = ptsHTML(p);
    if (v.innerHTML !== h) v.innerHTML = h;
    if (!prima(x.f) && x.pts !== P(p.fantasy_points)) v.querySelector('.pts-val').textContent = fmt(x.pts);   // la replica parte da prima
    e.querySelector('.live-slot-stats').innerHTML = statRingHTML(p);
    c.toggle('live-slot--done', x.f === 'post');
    c.toggle('live-slot--live', x.f === 'in');
    c.toggle('live-slot--soon', x.f === 'pre');
    c.toggle('live-slot--bye', x.f === 'bye');
    c.toggle('live-slot--redzone', x.rz);
    c.toggle('live-slot--onball', x.palla && !x.rz);
    e.querySelector('.slot-photo').classList.toggle('is-bye', x.f === 'bye');
    const inj = e.querySelector('.live-inj');
    if (inj.innerHTML !== x.inj) inj.innerHTML = x.inj;
    if (e.dataset.game !== x.dati.game) e.dataset.game = x.dati.game;
    const d = era && era.nome === x.nome && !prima(x.f) ? x.pts - (prima(era.f) ? 0 : era.pts) : 0;
    if (Math.abs(d) < .05 || fermo() || !e.getClientRects().length) return;
    const o = document.createElement('span');
    o.className = 'pop';
    o.textContent = `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}`;
    e.append(o);
    setTimeout(() => o.remove(), 1600);
}

/**
 * Apre il Live sulla squadra del cuore, se ne e' stata scelta una nelle
 * impostazioni della barra. Una volta sola per visita: dopo decide chi guarda.
 */
function applicaPreferita() {
    if (preferitaApplicata) return;
    const entries = teamEntries();
    if (!entries.length) return;      // dati non ancora pronti: si riprova al giro dopo
    preferitaApplicata = true;
    const voluta = squadraPreferita();
    if (!voluta) return;
    const i = entries.findIndex(e => TEAM_KEYS[displayName(e.team?.name)] === voluta);
    if (i >= 0) teamIdx = i;
}

/**
 * La squadra a schermo e' la SECONDA della sua sfida?
 *
 * `teamEntries()` mette in fila le quattro squadre a coppie: indice pari e' la
 * prima della sfida (quella a sinistra nel tabellone), dispari la seconda. Da
 * quella di destra il gesto valido e' verso destra, da quella di sinistra
 * verso sinistra.
 */
const versoIndietro = () => teamIdx % 2 === 1;

function bindSwipe(el) {
    if (!el) return;
    const stage = el.closest('.live-stage') || el;
    const sezione = el.closest('.page-section') || document.getElementById('live');
    const SOGLIA = () => Math.max(55, Math.min(130, window.innerWidth * 0.22));
    // Aria fra le due schede: appiccicate sembravano un unico foglio che
    // scorre, e appena partiva il gesto il campo nuovo era gia' addosso.
    const DIVARIO = 34;
    const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const E = 'cubic-bezier(0.22, 1, 0.36, 1)';

    let x0 = null, y0 = null, t0 = 0, asse = null, dx = 0;
    let entrante = null, prossimo = -1, finendo = false;

    /**
     * La scheda dell'avversario, pronta di fianco a quella a schermo.
     *
     * Si costruisce all'inizio del gesto con lo stesso `fieldHTML` del render
     * normale — non e' un'anteprima finta, e' proprio il campo che si vedra'
     * dopo — e si appoggia in posizione assoluta sul palco, spostata di una
     * larghezza a destra o a sinistra. Da lì cammina col dito insieme all'altra.
     *
     */
    const preparaEntrante = (verso) => {
        const entries = teamEntries();
        const corrente = entries[teamIdx];
        if (!corrente) return null;
        prossimo = entries.findIndex(e => e.team === corrente.opp);
        if (prossimo < 0) return null;

        const tmp = document.createElement('div');
        tmp.innerHTML = fieldHTML(entries[prossimo].team);
        const card = tmp.querySelector('.live-field-slider');
        if (!card) return null;
        card.removeAttribute('data-swipe');
        card.classList.add('live-incoming');
        hydrateHeadshots(card);   // le foto ci sono gia' in cache: niente sagome mentre entra
        idrataNumeri(card);
        card.style.transform = `translateX(calc(${verso < 0 ? '100%' : '-100%'} ${verso < 0 ? '+' : '-'} ${DIVARIO}px))`;
        stage.appendChild(card);
        return card;
    };

    const posa = (px) => {
        const largo = stage.getBoundingClientRect().width || 1;
        const q = Math.min(1, Math.abs(px) / largo);
        // resistenza: piu' ci si allontana, meno il campo segue
        const eff = px * (1 - q * 0.25);
        el.style.transform = `translateX(${eff}px)`;
        // La scheda che esce NON sbiadisce: si vede intera finche' non lascia
        // lo schermo. A prendersi la scena e' quella che entra.
        if (entrante) {
            const scarto = (eff < 0 ? DIVARIO : -DIVARIO) + eff;
            entrante.style.transform = `translateX(calc(${eff < 0 ? '100%' : '-100%'} + ${scarto}px))`;
        }
        return eff;
    };

    const pulisci = () => {
        el.style.transform = '';
        el.style.opacity = '';
        el.classList.remove('live-dragging');
        stage.classList.remove('is-dragging');
        sezione?.classList.remove('live-clip-x');
        entrante?.remove();
        entrante = null;
        prossimo = -1;
    };

    el.addEventListener('touchstart', (e) => {
        if (finendo || e.touches.length > 1) { x0 = null; return; }
        x0 = e.changedTouches[0].clientX;
        y0 = e.changedTouches[0].clientY;
        t0 = performance.now();
        asse = null;
        dx = 0;
    }, { passive: true });

    el.addEventListener('touchmove', (e) => {
        if (x0 == null || finendo || e.touches.length > 1) return;
        const t = e.changedTouches[0];
        dx = t.clientX - x0;
        const dy = t.clientY - y0;

        if (asse === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;    // ancora fermo
            asse = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            // Un verso solo, quello che ha senso: le due squadre della sfida
            // stanno una a sinistra e una a destra nel tabellone, e il gesto
            // le sfoglia in quell'ordine. Da quella di sinistra si trascina a
            // sinistra (esce lei, entra da destra l'altra); da quella di
            // destra si torna indietro trascinando a destra. Il verso
            // sbagliato non fa niente invece di far comparire la stessa
            // squadra dal lato opposto.
            if (asse === 'x' && dx > 0 !== versoIndietro()) asse = 'bloccato';
            if (asse === 'x' && !ridotto()) {
                el.classList.add('live-dragging');
                // Il palco smette di tagliare — se no la scheda si tronca di
                // netto sul bordo — e il taglio passa alla sezione, che cosi'
                // non guadagna una barra di scorrimento orizzontale.
                stage.classList.add('is-dragging');
                sezione?.classList.add('live-clip-x');
                entrante = preparaEntrante(dx);
            }
        }
        if (asse !== 'x' || ridotto()) return;

        e.preventDefault();      // da qui in poi il gesto e' nostro, non dello scroll
        posa(dx);
    }, { passive: false });

    const fine = () => {
        if (x0 == null || finendo) return;
        const corsa = dx;
        const dt = performance.now() - t0;
        x0 = null;
        if (asse !== 'x') { pulisci(); return; }

        // Oltre la soglia, oppure gesto corto ma veloce (flick): si cambia.
        const basta = Math.abs(corsa) >= SOGLIA() || (Math.abs(corsa) > 30 && dt < 260);
        const largo = stage.getBoundingClientRect().width || 1;
        const daX = parseFloat((el.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0;

        if (!basta) {
            if (!el.animate || ridotto()) { pulisci(); return; }
            // torna al suo posto, e quella di fianco si ritira dal bordo
            const rientro = { duration: 260, easing: E };
            el.animate([{ transform: `translateX(${daX}px)` }, { transform: 'translateX(0)' }], rientro);
            if (entrante) {
                const lato = daX < 0 ? '100%' : '-100%';
                const scarto = (daX < 0 ? DIVARIO : -DIVARIO);
                entrante.animate([
                    { transform: `translateX(calc(${lato} + ${scarto + daX}px))` },
                    { transform: `translateX(calc(${lato} + ${scarto}px))` },
                ], rientro);
            }
            setTimeout(pulisci, 260);
            return;
        }

        // Senza la scheda pronta (confronto, o animazioni spente) resta la
        // transizione di sempre, che ridisegna e fa entrare l'altra.
        if (!entrante || !el.animate || ridotto()) {
            pulisci();
            cambiaSquadra(teamIdx ^ 1);
            return;
        }

        // Si finisce il viaggio: quella che esce se ne va intera, quella che
        // entra si mette al centro. Il tempo che resta dipende da quanta
        // strada ha gia' fatto il dito.
        finendo = true;
        const resta = Math.max(0, 1 - Math.abs(daX) / largo);
        const D = Math.round(120 + 260 * resta);
        // fuori schermo per intero, divario compreso: se no l'ultimo pezzo di
        // scheda resterebbe visibile mentre l'altra e' gia' al centro
        const fuori = (daX < 0 ? -1 : 1) * (largo + DIVARIO);
        const lato = daX < 0 ? '100%' : '-100%';
        const scarto = (daX < 0 ? DIVARIO : -DIVARIO);

        el.animate([
            { transform: `translateX(${daX}px)` },
            { transform: `translateX(${fuori}px)` },
        ], { duration: D, easing: E, fill: 'forwards' });

        entrante.animate([
            { transform: `translateX(calc(${lato} + ${scarto + daX}px))` },
            { transform: 'translateX(0)' },
        ], { duration: D, easing: E, fill: 'forwards' }).onfinish = () => {
            // Il render vero rimette esattamente la scheda che si sta gia'
            // vedendo: lo scambio non si nota, e da lì i punti tornano ad
            // aggiornarsi da soli come sempre.
            const altra = prossimo;
            finendo = false;
            pulisci();
            cambiaSquadra(altra, false);
        };
    };

    el.addEventListener('touchend', fine, { passive: true });
    el.addEventListener('touchcancel', () => { x0 = null; if (!finendo) pulisci(); }, { passive: true });
}

/**
 * Stato in alto: pallino pulsante quando ci sono partite in corso, icona di
 * proiezione quando i numeri mostrati sono stime pre-kickoff.
 */
function statusBadgeHTML() {
    const entries = teamEntries();
    const shown = entries[teamIdx];
    const players = shown
        ? [...(shown.team.starters || []), ...(shown.opp.starters || [])]
        : [];
    // "in corso" lo dice il tabellone NFL, non il fatto che i punti siano
    // arrivati: un giocatore può essere in campo e non aver ancora fatto nulla.
    const anyLive = giornataCominciata || players.some(p => p && (p.started === true || liveNow(p)));
    const anyProjected = players.some(pIsProjected);

    if (scena && !scena.vuota && statoPrima?.finita) return 'FINAL';
    if (anyLive) return '<i class="gb-live-dot"></i> LIVE';
    if (anyProjected) return `
        <svg class="live-proj-icon" viewBox="0 0 24 24" width="13" height="13" fill="none"
             stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="3 17 9 11 13 15 21 7"></polyline>
            <polyline points="15 7 21 7 21 13"></polyline>
        </svg> <span class="live-proj-long">PROJECTED</span><span class="live-proj-short">PROJ</span>`;
    // niente etichetta: senza partite in corso e senza proiezioni non c'è
    // niente di vero da dichiarare, e "FINAL" su una settimana che deve ancora
    // cominciare diceva il falso
    return '';
}

/** Ora locale hh:mm dell'ultimo aggiornamento: si mostra da sola, senza
 *  etichetta — accanto al tasto di ricarica si capisce da se'. */
function oraCorrente() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function shortName(p) {
    const role = (p.position_in_team || p.position || '').toUpperCase();
    if (role === 'DEF' || role === 'D/ST') return p.name;
    const parts = String(p.name).trim().split(/\s+/);
    return parts.length < 2 ? p.name : `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

/** Il cognome senza suffissi ("James Cook III" → "Cook"); per le difese il solo nome della squadra. */
function nomeCorto(p) {
    const parti = String(p.name).trim().split(/\s+/);
    // ultima parola, tranne il vecchio "Washington Football Team"
    if (ruoloDi(p) === 'DEF') return /football team$/i.test(p.name) ? 'Football Team' : parti[parti.length - 1];
    while (parti.length > 2 && /^(II|III|IV|V|Jr\.?|Sr\.?)$/.test(parti[parti.length - 1])) parti.pop();
    return parti.length < 2 ? p.name : parti.slice(1).join(' ');
}

/**
 * Il nome sul campo in due versioni, e il CSS sceglie: su schermo largo come
 * sempre, su telefono la forma corta — il cognome per i giocatori, il solo
 * nome della squadra per le difese ("Seahawks", non "Seattle Seahawks"). Sul
 * telefono lo slot e' stretto e il resto finiva tagliato coi puntini.
 */
function nomeCampoHTML(p, lungo) {
    // Il nome sta in una scatola sua: e' quella a doversi centrare sotto la
    // foto, e numero e stato fisico le stanno accanto FUORI dal flusso.
    return `<span class="slot-nm"><span class="slot-nm-full">${lungo}</span><span class="slot-nm-m">${nomeCorto(p)}</span></span>`;
}

function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function byPos(starters, pos, nth = 0) {
    let count = 0;
    for (const p of starters) {
        const pp = (p.position || '').toUpperCase();
        if (pp === pos || (pos === 'FLEX' && (pp === 'RB/WR' || pp === 'W/R'))) {
            if (count === nth) return p;
            count++;
        }
    }
    return null;
}

/** L'anello, con la riga giusta (proiettata prima del kickoff). */
function statRingHTML(p) {
    const stats = (pIsProjected(p) ? p.projected_stats : p.stats) || p.stats || {};
    return anelloHTML(stats, p.position_in_team || p.position);
}

/** Slot giocatore sul campo — card con foto, nome, punti e statistiche. */
/**
 * Il numero di maglia accanto al nome.
 *
 * Nasce vuoto e si riempie dopo (`idrataNumeri`): il numero non sta nei dati
 * della lega, arriva dalla rosa ESPN che il servizio delle foto scarica
 * comunque — quindi costa zero richieste in piu', ma non e' li' al momento di
 * scrivere l'HTML. Restando vuoto non occupa spazio: chi non ce l'ha non
 * lascia un buco davanti al nome.
 */
function numeroHTML(p) {
    if (!p?.name) return '';
    const gia = numeriMaglia.get(p.name);
    return `<span class="slot-num" data-jersey="${escAttr(p.name)}" data-jersey-team="${escAttr(p.nfl_team || '')}">${gia ? `${gia}` : ''}</span>`;
}

/** Numeri gia' risolti in questa sessione: si riscrivono subito a ogni render. */
const numeriMaglia = new Map();

/** Riempie i numeri rimasti vuoti, uno per giocatore, senza bloccare il disegno. */
function idrataNumeri(root) {
    root.querySelectorAll('[data-jersey]').forEach(el => {
        const nome = el.dataset.jersey, sigla = el.dataset.jerseyTeam;
        if (!nome || el.textContent) return;
        const gia = numeriMaglia.get(nome);
        if (gia) { el.textContent = gia; return; }
        if (!sigla) return;
        playerImageService.getPlayerJersey(nome, canonAbbr(sigla) || sigla, CURRENT_SEASON)
            .then(n => {
                if (n == null || n === '') return;
                numeriMaglia.set(nome, String(n));
                el.textContent = String(n);
            })
            .catch(() => { });
    });
}

// Niente `loading="lazy"` sulla foto: questo slot nasce dentro `.live-field-
// slider`, che allo scambio squadra parte con un `transform: translateX`
// fuori schermo e scivola dentro. Il browser valuta l'intersezione col
// viewport DOPO il transform, quindi all'inserimento l'immagine risulta
// fuori vista e il caricamento lazy resta in coda finche' lo scorrimento non
// la porta davvero a schermo — cioe' quasi alla fine dell'animazione, dove si
// vedeva la foto comparire di scatto. Il campo e' sempre sopra la piega:
// lazy non aveva niente da guadagnare qui.
function fieldSlot(p, extraClass = '') {
    if (!p) return '';
    if (p.placeholder) return emptySlot(p, extraClass);
    const role = (p.position_in_team || p.position || '').toUpperCase();
    const live = liveNow(p);
    const zona = inRedZoneOra(p) ? ' live-slot--redzone' : (inCampoOra(p) ? ' live-slot--onball' : '');
    return `
    <div class="formation-slot live-slot${live ? ' live-slot--live' : ''}${gameOver(p) ? ' live-slot--done' : ''}${daGiocare(p) ? '' : ' live-slot--soon'}${inBye(p) ? ' live-slot--bye' : ''}${zona}${extraClass}" data-player-modal
         data-slot-player="${escAttr(p.name)}"
         data-player-name="${escAttr(p.name)}" data-pos="${escAttr(role)}" data-nfl="${escAttr(p.nfl_team || '')}" data-year="${CURRENT_SEASON}"
         ${gameAttr(p)}>
        <span class="slot-photo${byeFoto(p)}"><img src="${cachedHeadshot(p.name)}" alt=""
            data-headshot data-player-name="${p.name}" data-team="${p.nfl_team || ''}" data-pos="${role}"></span>
        <span class="live-inj">${injuryTagHTML(p, true)}</span>
        <span class="slot-name">${numeroHTML(p)}${nomeCampoHTML(p, shortName(p))}</span>
        <span class="slot-pts">${ptsHTML(p)}</span>
        <span class="live-slot-stats live-slot-stats--ring">${statRingHTML(p)}</span>
    </div>`;
}

function olineSlot() {
    return `<div class="formation-slot oline-x">✕</div>`;
}

/**
 * Posto vuoto: prima del draft il campo si vede lo stesso, con i suoi ruoli al
 * posto giusto, ma al posto del giocatore ci sono trattini e la sagoma grigia.
 * Niente `data-slot-player` né `data-player-modal`: non c'è nessuno da
 * aggiornare e nessuna scheda da aprire.
 */
function emptySlot(p, extraClass = '') {
    // Le statistiche in ANELLO attorno alla foto, come le card vere: il posto
    // vuoto deve avere la stessa forma di quello che prendera' il suo posto,
    // o al momento del draft la pagina cambia impaginazione sotto gli occhi.
    // Col riquadro a due colonne le maglie vuote erano piu' alte delle altre.
    const role = (p.position_in_team || p.position || '').toUpperCase();
    return `
    <div class="formation-slot live-slot live-slot--empty${extraClass}">
        <span class="slot-photo"><img src="images/fallback-player.svg" alt=""></span>
        <span class="slot-name">–</span>
        <span class="slot-pts">–</span>
        <span class="live-slot-stats live-slot-stats--ring">${statRingHTML({ position: role, stats: {} })}</span>
    </div>`;
}

/** Le nove maglie titolari e i sei posti in panchina, tutti vuoti. */
function emptyRoster(team) {
    const vuoto = (pos) => ({ name: '–', position: pos, position_in_team: pos,
        nfl_team: '', stats: {}, placeholder: true });
    return {
        ...team,
        starters: ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'RB/WR', 'K', 'DEF'].map(vuoto),
        bench: Array.from({ length: 6 }, () => vuoto('BE')),
    };
}

/**
 * Formazione vista dall'alto, con l'attacco rivolto verso la end zone in alto:
 * righe orizzontali (scrimmage → QB → RB → K/DEF), come le yard line del campo.
 */
/**
 * I titolari come li DISEGNA il campo, posto per posto.
 *
 * Il campo ha nove posti fissi: se una rosa porta fra i titolari un terzo RB o
 * un secondo TE, quello non viene disegnato. Vale la pena avere la selezione in
 * un posto solo, perché chiunque debba ragionare su "chi si vede" (il
 * simulatore, per esempio) deve guardare esattamente questa lista, altrimenti
 * assegna punti a un giocatore che a schermo non c'è e i totali non tornano.
 */
function titolariInCampo(team) {
    const s = team?.starters || [];
    return {
        K: byPos(s, 'K'), DEF: byPos(s, 'DEF') || byPos(s, 'D/ST'),
        WR1: byPos(s, 'WR', 0), TE: byPos(s, 'TE'),
        FLEX: byPos(s, 'FLEX'), WR2: byPos(s, 'WR', 1),
        RB1: byPos(s, 'RB', 0), QB: byPos(s, 'QB'), RB2: byPos(s, 'RB', 1),
    };
}

function fieldFormationHTML(team) {
    const t = titolariInCampo(team);
    return `
    <div class="live-row live-row--st">${fieldSlot(t.K)}${fieldSlot(t.DEF)}</div>
    <div class="live-formation-bottom">
        <div class="live-row live-row--line">
            ${fieldSlot(t.WR1)}${fieldSlot(t.TE)}
            ${olineSlot()}${olineSlot()}${olineSlot()}${olineSlot()}${olineSlot()}
            ${fieldSlot(t.FLEX)}${fieldSlot(t.WR2)}
        </div>
        <div class="live-row live-row--backfield">
            ${fieldSlot(t.RB1)}
            ${fieldSlot(t.QB)}
            ${fieldSlot(t.RB2)}
        </div>
    </div>`;
}

/**
 * Freccia per cambiare squadra: punta a destra quando si guarda la prima
 * squadra del matchup (si va all'avversario), a sinistra sull'avversario
 * (si torna indietro).
 *
 * Sta dentro una FASCIA sul bordo, non da sola: la fascia è uno sfumato che
 * compare col puntatore sopra il campo e sparisce appena esce (vedi
 * `.live-swap-edge`). Prima la freccia era sempre lì, un cerchio pieno fermo a
 * metà altezza, e sullo schermo del telefono cadeva esattamente sulla faccia
 * di un titolare. Su touch l'hover non esiste e la fascia non si disegna
 * affatto: la squadra si cambia scorrendo col dito (`bindSwipe`).
 */
function swapArrowHTML() {
    const back = teamIdx % 2 === 1;
    const points = back ? '15 6 9 12 15 18' : '9 6 15 12 9 18';
    const lato = back ? 'left' : 'right';
    return `
    <div class="live-swap-edge live-swap-edge--${lato}">
        <button class="live-swap-btn" type="button" data-swap
                aria-label="${back ? 'Back to the other team' : 'Show the opponent'}">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
                 stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="${points}"></polyline>
            </svg>
        </button>
    </div>`;
}

/** Il campo di una squadra con la sua panchina: la foto dell'erba, la end zone nel colore, i nove in formazione. */
function fieldHTML(team) {
    return `
    <div class="live-field-slider" data-swipe>
        <div class="matchup-field-horizontal live-field-solo" style="--tc-sel:${teamOf(team.name)?.color || '#cf3e38'}">
            <div class="numeri" aria-hidden="true">${[10, 20, 30].map(n => `<i style="--n:${32.5 + n * 1.7}">${n}</i><i class="d" style="--n:${32.5 + n * 1.7}">${n}</i>`).join('')}</div>
            ${etichettaRound ? `<span class="live-field-week">${escAttr(etichettaRound)}</span>` : ''}
            <div class="field-overlay">
                <div class="live-formation-stack">
                    ${fieldFormationHTML(team)}
                </div>
            </div>
            ${swapArrowHTML()}
        </div>
        ${benchHTML(team)}
    </div>`;
}

/** Panchina in riga sotto al campo: stesse card, in formato ridotto. */
function benchHTML(team) {
    const bench = team.bench || [];
    if (!bench.length) return '';
    return `
    <div class="live-bench">
        <span class="live-bench-label">Bench</span>
        <div class="live-bench-row">
            ${bench.map(p => fieldSlot(p, ' live-slot--bench')).join('')}
        </div>
    </div>`;
}

/* ============================================================
   LE FESTE — che cosa merita un'animazione, e da dove parte
   ============================================================ */

const quadro = (r) => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];

/** Da dove si apre l'animazione di un titolare. Chi non e' a schermo parte dalla sua meta' del tabellone. */
function bersaglio({ l, k }) {
    const riga = scena.confronta && q(`[data-f="${l}${k}"]`), b = riga ? { el: riga, poli: quadro(riga.getBoundingClientRect()) } : scena.vista.bersaglio(l, k);
    if (b) return b;
    const r = q('.tbl').getBoundingClientRect(), x = (n) => r.left + r.width * n;
    return { el: q(`.tbl-t.l${l + 1}`), poli: l ? [[x(.55), r.top], [r.right, r.top], [r.right, r.bottom], [x(.45), r.bottom]] : [[r.left, r.top], [x(.55), r.top], [x(.45), r.bottom], [r.left, r.bottom]] };
}

/** Quello che le animazioni sanno del protagonista (vedi ui/live-feste.js). */
function datiFesta(s, l, k, extra) {
    const x = s.lati[l].tit[k], { key, nome } = s.lati[l];
    return { l, k, nome: x.logo ? x.corto : x.nome, foto: x.foto.replace('w=350&h=254', 'w=700&h=508'), piccola: x.foto, logo: x.logo, squadra: nome, fil: filigrana(key), ...TEAM_PALETTE[key], ...extra };
}

/** Le yard di un field goal stanno nel play-by-play, non nei totali: l'ultimo calcio riuscito di quel kicker. */
function yardFieldGoal(nome) {
    const c = pbpCards.find(x => /field goal/i.test(x.type) && /good/i.test(`${x.type} ${x.text}`) && x.actors.some(a => a.own?.name === nome));
    return c ? yardCalcio(c) : null;
}

/** Le feste di un evento, dalla piu' importante (`rango`). `ognuna`: una per ogni touchdown, per la replica. */
function festeDi(ev, s, ognuna = false) {
    const l = s.lati.findIndex(z => z.tit.some(x => x.nome === ev.name));
    if (l < 0) return [];
    const k = s.lati[l].tit.findIndex(x => x.nome === ev.name), x = s.lati[l].tit[k], out = [];
    const d = Object.fromEntries((ev.changes || []).filter(c => c.delta > 0).map(c => [c.key, c.delta])), n = (c) => d[c] || 0;
    const vale = (stat) => scoreWeeklyStats(stat, x.pos === 'DEF' ? 'DEF' : x.pos) || 0;
    const metti = (rango, tipo, quante, extra) => { for (let i = 0; i < Math.min(ognuna ? quante : 1, quante, 4); i++) out.push({ rango, tipo, dati: datiFesta(s, l, k, extra) }); };
    // le yard dell'azione si sanno solo se in mezzo ce n'e' stata una sola
    const yd = n('rec') === 1 ? n('rec_yds') : n('rush_att') === 1 ? n('rush_yds') : n('pass_comp') === 1 ? n('pass_yds') : 0;
    const td = (chiave, nome, rango) => metti(rango, 'touchdown', n(chiave), { parola: 'Touchdown', righe: ['Touch', 'down'], punti: !ognuna && n(chiave) === 1 && ev.ptsDelta > 0 ? ev.ptsDelta : vale({ [chiave]: 1 }), riga: yd && n(chiave) === 1 && /run|catch|pass/.test(nome) ? `${yd}\u00a0yard ${nome}` : `Touchdown ${nome}` });

    const difesa = n('def_td') + n('def_ret_td');
    if (difesa) {
        const six = n('def_int') > 0;
        metti(6, 'touchdown', difesa, { parola: six ? 'Pick six' : 'Touchdown', righe: six ? ['Pick', 'six'] : ['Touch', 'down'], corta: six ? 'SIX' : 'TD', punti: ognuna || !(ev.ptsDelta > 0) ? vale({ def_td: 1 }) : ev.ptsDelta, riga: six ? 'Interception return' : 'Defensive touchdown' });
    }
    td('rec_td', 'catch', 5); td('rush_td', 'run', 5); td('ret_td', 'return', 5); td('fum_td', 'recovery', 5); td('pass_td', 'pass', 4);
    if (n('pass_int')) metti(3, 'persa', n('pass_int'), { parola: 'Intercepted', righe: ['Inter', 'cepted'], corta: 'INT', punti: vale({ pass_int: 1 }), riga: 'Picked off' });
    if (n('fum_lost')) metti(3, 'persa', n('fum_lost'), { parola: 'Fumble', righe: ['Fumble'], corta: 'Fumble', punti: vale({ fum_lost: 1 }), riga: 'Ball lost' });
    const { tot, lunghi, altri } = calciDi(ev);
    if (tot) {
        const calcio = (q50, quanti) => quanti && metti(2, 'calcio', quanti, { yd: tot === 1 ? yardFieldGoal(ev.name) : null, punti: vale(q50 ? { fg_made: 1, fg_50_plus: 1 } : { fg_made: 1, fg_0_39: 1 }) });
        calcio(true, lunghi); calcio(false, altri);
    }
    if (n('def_int') && !difesa) metti(1.5, 'zona', n('def_int'), { parola: 'INT', botta: true });
    if (n('safety')) metti(1.4, 'zona', n('safety'), { parola: 'Safety', botta: true });
    if (n('sack')) metti(1, 'zona', n('sack'), { parola: 'Sack', botta: true });
    if (!out.length && yd >= 25 && !['DEF', 'K'].includes(x.pos)) metti(.5, 'zona', 1, { parola: `${yd} yd` });
    return out;
}

/** Fra un giro e l'altro una festa sola, la piu' importante; e il sorpasso, se c'e' stato. */
async function festeggia(eventi, s, da) {
    if (!da || !siGuarda() || scena.vuota) return;
    const era = scena, feste = eventi.flatMap(e => festeDi(e, s));
    if (!feste.length) {
        // niente da festeggiare: chi entra in red zone o comincia adesso, nella squadra a schermo
        s.lati[s.sel].tit.forEach((x, k) => {
            const y = da.lati[s.sel].tit[k];
            if (y.nome !== x.nome || x.f !== 'in') return;
            if (y.f === 'pre') feste.push({ rango: .1, tipo: 'zona', dati: datiFesta(s, s.sel, k, { parola: 'Kickoff' }) });
            else if (x.rz && !y.rz) feste.push({ rango: .2, tipo: 'zona', dati: datiFesta(s, s.sel, k, { parola: 'Red zone', rosso: true }) });
        });
    }
    const f = feste.sort((a, b) => b.rango - a.rango)[0], av = (z) => Math.sign(+(z.lati[0].tot - z.lati[1].tot).toFixed(2));
    if (f) await scena.fx.spara(f.tipo, f.dati);
    if (scena === era && siGuarda() && av(s) && av(da) && av(s) !== av(da)) await scena.fx.spara('sorpasso', datiFesta(s, av(s) > 0 ? 0 : 1, 0, {}));
}

/**
 * Prova a mano delle feste, su un titolare della squadra a schermo. Non tocca i dati: disegna e basta.
 *     TOPINA_FX()                          l'elenco
 *     TOPINA_FX('rec_td')                  un touchdown sul primo titolare adatto
 *     TOPINA_FX('pass_int', 'Drake Maye')  su un giocatore preciso
 * Oppure con un link: index.html?fxdemo=rec_td#live
 */
const PROVE = { rec_td: 'WR', rush_td: 'RB', pass_td: 'QB', def_td: 'DEF', ret_td: 'WR', fum_td: 'TE', fg_made: 'K', fg_50_plus: 'K', pass_int: 'QB', fum_lost: 'RB', def_int: 'DEF', sack: 'DEF', safety: 'DEF', long: 'WR', redzone: 'TE', kickoff: 'RB', lead: 'QB' };
function provaEffetto(cosa, nome) {
    if (!scena || scena.vuota) { console.warn('[live] apri #live, a rose fatte'); return false; }
    if (!PROVE[cosa]) { console.warn(`[live] "${cosa}" non esiste. Quelle buone:`, Object.keys(PROVE).join(', ')); return false; }
    const s = statoPrima, tit = s.lati[s.sel].tit, k = nome ? tit.findIndex(x => x.nome === nome) : tit.findIndex(x => x.pos === PROVE[cosa]);
    if (k < 0) { console.warn(`[live] "${nome || PROVE[cosa]}" non e' fra i titolari a schermo`); return false; }
    scena.fx.ferma();
    if (cosa === 'lead') scena.fx.spara('sorpasso', datiFesta(s, s.sel, 0, {}));
    else if (cosa === 'redzone' || cosa === 'kickoff') scena.fx.spara('zona', datiFesta(s, s.sel, k, cosa === 'redzone' ? { parola: 'Red zone', rosso: true } : { parola: 'Kickoff' }));
    else {
        const d = cosa === 'long' ? { rec: 1, rec_yds: 41 } : { [cosa]: 1, ...({ rec_td: { rec: 1, rec_yds: 24 }, rush_td: { rush_att: 1, rush_yds: 9 }, pass_td: { pass_comp: 1, pass_yds: 31 }, def_td: { def_int: 1 }, fg_50_plus: { fg_made: 1 } }[cosa]) };
        const f = festeDi({ name: tit[k].nome, ptsDelta: 0, changes: Object.entries(d).map(([key, delta]) => ({ key, delta })) }, s)[0];
        scena.fx.spara(f.tipo, f.dati);
    }
    return true;
}
window.TOPINA_FX = (cosa, nome) => (cosa ? provaEffetto(cosa, nome) : Object.keys(PROVE));

/**
 * Inventa giocate a caso e le riversa sui giocatori a schermo, così da vedere
 * muoversi TUTTO senza aspettare la domenica: punti che salgono, race, feste.
 *
 * Da console:
 *     TOPINA_SIM()          parte, una giocata ogni 3 secondi
 *     TOPINA_SIM(800)       una ogni 0,8 secondi, per vedere tanta roba subito
 *     TOPINA_SIM.stop()     ferma
 *     TOPINA_SIM.td()       un touchdown adesso, su chi stai guardando
 *     TOPINA_SIM.reset()    riazzera il tabellone
 *
 * Passa dalla strada di sempre (`avanza`): è la catena vera, innescata da
 * numeri finti.
 *
 * I numeri NON sono della lega e restano in memoria: non si scrivono da nessuna
 * parte e un ricaricamento li spazza via. Finché gira, l'intestazione mostra il
 * bollino DEMO, perché non si mostrano mai numeri inventati senza dirlo.
 */
let simTimer = null;

const sInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));

/* Il pescaggio è sbilanciato: le giocate normali sono la maggioranza, i
   touchdown capitano, gli intercetti sono rari.

   I pesi degli eventi GROSSI sono tarati sulla durata della festa, non a
   sentimento: una celebrazione dura dieci secondi, quindi con un touchdown
   ogni sei giocate (16%, la prima versione) a tre secondi l'una si sarebbe
   festeggiato per metà del tempo. Ora i touchdown sono ~8% del pescaggio —
   uno ogni ~37 secondi al ritmo predefinito, che lascia respirare il campo
   fra una festa e l'altra. */
const SIM_GIOCATE = [
    { peso: 30, ruoli: ['WR', 'TE', 'W/R', 'RB/WR', 'FLEX'], stat: () => ({ targets: 1, rec: 1, rec_yds: sInt(3, 24) }) },
    { peso: 12, ruoli: ['WR', 'TE', 'W/R', 'RB/WR', 'FLEX'], stat: () => ({ targets: 1 }) },
    { peso: 26, ruoli: ['RB'], stat: () => ({ rush_att: 1, rush_yds: sInt(-2, 14) }) },
    { peso: 24, ruoli: ['QB'], stat: () => ({ pass_att: 1, pass_comp: 1, pass_yds: sInt(4, 28) }) },
    { peso: 10, ruoli: ['QB'], stat: () => ({ pass_att: 1 }) },
    { peso: 4, ruoli: ['WR', 'TE', 'W/R', 'RB/WR', 'FLEX'], stat: () => ({ targets: 1, rec: 1, rec_yds: sInt(8, 55), rec_td: 1 }) },
    { peso: 3, ruoli: ['RB'], stat: () => ({ rush_att: 1, rush_yds: sInt(1, 30), rush_td: 1 }) },
    { peso: 3, ruoli: ['QB'], stat: () => ({ pass_att: 1, pass_comp: 1, pass_yds: sInt(6, 48), pass_td: 1 }) },
    { peso: 3, ruoli: ['QB'], stat: () => ({ pass_att: 1, pass_int: 1 }) },
    { peso: 2, ruoli: ['RB', 'WR', 'TE'], stat: () => ({ fum_lost: 1 }) },
    // Il kicker fa tre cose diverse, e valgono tre punteggi diversi: extra
    // point 1, field goal 3, field goal da 50+ 5. Il calcio da lontano è il più
    // raro dei tre, come nella realtà.
    { peso: 6, ruoli: ['K'], stat: () => ({ pat_made: 1 }) },
    { peso: 5, ruoli: ['K'], stat: () => ({ fg_att: 1, fg_made: 1, fg_0_39: 1 }) },
    { peso: 2, ruoli: ['K'], stat: () => ({ fg_att: 1, fg_made: 1, fg_50_plus: 1 }) },
    { peso: 8, ruoli: ['DEF'], stat: () => (Math.random() < 0.6 ? { sack: 1 } : { def_int: 1 }) },
    { peso: 1, ruoli: ['DEF'], stat: () => ({ def_int: 1, def_td: 1 }) },
];

/**
 * I titolari della sfida guardata — solo quelli che il campo DISEGNA davvero.
 *
 * Prima si pescava da `t.starters`, che può contenere più giocatori dei nove
 * posti: chi restava fuori prendeva punti che finivano nel totale di squadra
 * ma non comparivano su nessuna card, e il banner non tornava con la somma dei
 * giocatori a schermo (2,5 punti di scarto, misurati).
 */
function simCandidati(soloGuardata) {
    const e = teamEntries()[teamIdx];
    if (!e) return [];
    const squadre = soloGuardata ? [e.team] : [e.team, e.opp];
    const out = [];
    for (const t of squadre) {
        for (const p of Object.values(titolariInCampo(t))) if (p?.name) out.push(p);
    }
    return out;
}

/**
 * Una giocata inventata. Sbilanciata sulla squadra guardata: è quella a
 * schermo, ed è lì che si vuole vedere se le cose si muovono.
 */
function simUnaGiocata(mirata) {
    const rosa = simCandidati(Math.random() < 0.7);
    if (!rosa.length) { console.warn('[sim] nessun titolare a schermo'); return false; }

    let scelta = mirata;
    if (!scelta) {
        const tot = SIM_GIOCATE.reduce((a, g) => a + g.peso, 0);
        let n = Math.random() * tot;
        scelta = SIM_GIOCATE[0];
        for (const g of SIM_GIOCATE) { n -= g.peso; if (n <= 0) { scelta = g; break; } }
    }

    const adatti = rosa.filter(p =>
        scelta.ruoli.includes((p.position_in_team || p.position || '').toUpperCase()));
    if (!adatti.length) return false;

    const p = adatti[Math.floor(Math.random() * adatti.length)];
    const ruolo = (p.position_in_team || p.position || '').toUpperCase();
    p.started = true;
    p.stats = p.stats || {};
    for (const [k, v] of Object.entries(scelta.stat())) {
        p.stats[k] = (parseFloat(p.stats[k]) || 0) + v;
    }
    // I punti si RICALCOLANO dal totale delle statistiche con il motore della
    // lega, non si sommano a mano: così il numero a schermo è sempre coerente
    // con la riga di statistiche che gli sta accanto.
    p.fantasy_points = +(scoreWeeklyStats(p.stats, ruolo) || 0).toFixed(2);
    return true;
}

/** Ricalcola i totali di squadra e fa girare la catena vera. */
function simApplica() {
    for (const m of matchups) {
        for (const side of ['team1', 'team2']) {
            const t = m[side];
            if (!t) continue;
            t.score = (t.starters || [])
                .reduce((a, p) => a + (parseFloat(p.fantasy_points) || 0), 0).toFixed(2);
        }
    }
    avanza();
}

if (typeof window !== 'undefined') {
    const sim = (ms = 3000) => {
        if (!matchups.length) { console.warn('[sim] apri #live prima'); return; }
        clearInterval(simTimer);
        if (!simDemo) {
            simDemo = true;
            // Il polling vero va FERMATO, altrimenti ogni 30 secondi
            // `loadData()` riscarica da ESPN, sostituisce `matchups` e cancella
            // tutto quello che il simulatore ha aggiunto: i punteggi si
            // azzeravano invece di sommarsi. Per tornare ai dati veri si
            // ricarica la pagina.
            stopPolling();
            // La giornata è "cominciata": altrimenti il banner mostrerebbe la
            // proiezione finché il punteggio è a zero, e i due numeri — totale
            // di squadra e somma dei giocatori — non tornerebbero mai.
            giornataCominciata = true;
            // Si parte da zero, come fa `resetDemoBoard` per la demo del
            // play-by-play e per lo stesso motivo: i punti di partenza vengono
            // da Firebase, le statistiche no, e ricalcolando i punti dalle sole
            // statistiche alcuni giocatori SCENDEREBBERO. Da zero salgono e
            // basta — tranne intercetti e fumble, che tolgono per davvero.
            sim.reset();
            render();                                // fa comparire il bollino DEMO
        }
        simTimer = setInterval(() => { if (simUnaGiocata()) simApplica(); }, ms);
        console.info('[sim] via, una giocata ogni ' + ms + 'ms. TOPINA_SIM.stop() per fermare.');
    };
    sim.stop = () => {
        clearInterval(simTimer);
        simTimer = null;
        console.info('[sim] fermo. Ricarica la pagina per tornare ai dati veri.');
    };
    sim.td = () => {
        const ok = simUnaGiocata(SIM_GIOCATE.find(g => g.ruoli.includes('WR') && g.peso === 4));
        if (ok) simApplica();
        return ok;
    };
    sim.reset = () => {
        for (const m of matchups) {
            for (const side of ['team1', 'team2']) {
                for (const p of [...(m[side]?.starters || []), ...(m[side]?.bench || [])]) {
                    p.fantasy_points = 0; p.stats = {}; p.started = true;
                }
            }
        }
        prevSnapshot = null;   // niente scontrini fasulli al giro dopo
        simApplica();
        console.info('[sim] tabellone azzerato.');
    };
    window.TOPINA_SIM = sim;
}

/**
 * Tiene la giocata piu' recente di ogni partita. Si confronta la sequenza, non
 * l'ordine di arrivo: recuperando lo storico le pagine tornano fuori ordine e
 * l'ultima letta non e' l'ultima giocata.
 */
function segnaUltimaGiocata(play) {
    if (!play?.eventId) return;
    const lista = giocateDi.get(play.eventId) || [];
    if (lista.some(x => x.id === play.id)) return;
    lista.push(play);
    // Si ordina per sequenza, non per ordine di arrivo: recuperando lo storico
    // le pagine tornano fuori ordine e l'ultima letta non e' l'ultima giocata.
    lista.sort((a, b) => (a.seq || 0) - (b.seq || 0));
    giocateDi.set(play.eventId, lista);
}

/** Le giocate di una partita, dalla prima all'ultima. */
const giocateDellaPartita = (ev) => (ev ? giocateDi.get(String(ev)) : null) || [];

const LOGO_NFL = (abbr) =>
    `https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr || '').toLowerCase()}.png`;


/**
 * Lo stato per la striscia del campo, messo insieme da due fonti che gia'
 * esistono: il tabellino (chi gioca, il punteggio, a che punto e') e l'ultima
 * giocata del play-by-play (dove sta la palla, il down, chi attacca).
 * Nessuna richiesta in piu'.
 */
function statoCampo(sigla, quadro) {
    const g = quadro?.info;
    if (!g) return null;
    const oppAbbr = canonAbbr(g.opponent || '') || g.opponent || '';
    if (!oppAbbr) return null;

    const sched = liveSchedule?.get(sigla);
    // In corso punteggio e cronometro sono quelli del tabellone, gli stessi della
    // targhetta sopra: il tabellino si rilegge piu' di rado e resterebbe indietro.
    const ora = sched?.state === 'in' ? { ...g, ...sched } : g;
    const io_ = {
        abbr: sigla, name: g.teamName || sigla,
        logo: g.logo || LOGO_NFL(sigla),
        color: getTeamIdentity(sigla)?.color || 'var(--accent-red)',
        color2: getTeamIdentity(sigla)?.color2 || '',
        score: ora.score ?? 0,
        timeouts: sched?.timeouts ?? null,
    };
    const loro = {
        abbr: oppAbbr, name: g.opponentName || oppAbbr,
        logo: LOGO_NFL(oppAbbr),
        color: getTeamIdentity(oppAbbr)?.color || 'var(--accent-blue)',
        color2: getTeamIdentity(oppAbbr)?.color2 || '',
        score: ora.oppScore ?? 0,
        timeouts: sched?.oppTimeouts ?? null,
    };
    // `g.home` dice se la squadra che sto guardando gioca in casa: l'ospite va
    // sempre a sinistra, come sugli scorebug in TV.
    const home = g.home ? io_ : loro;
    const away = g.home ? loro : io_;

    return statoPartita({
        sigla, home, away,
        stato: ora.state || 'pre', detail: ora.detail || '',
        tutte: giocateDellaPartita(sched?.eventId),
        scelta: giocataScelta,
    });
}

/**
 * Il quadro di una partita senza tabellino (non ancora cominciata, o di cui
 * il tabellino non e' arrivato): solo intestazione e stato, dal calendario.
 */
function quadroDaCalendario(sigla, g) {
    return {
        players: [],
        info: {
            team: sigla, teamName: teamNameFromAbbr(sigla), logo: '',
            opponent: (g.opponent || '').replace('@', ''),
            opponentName: (g.opponent || '').replace('@', ''),
            home: !String(g.opponent || '').startsWith('@'),
            score: g.score || 0, oppScore: g.oppScore || 0,
            // A partita non cominciata l'etichetta e' l'orario, e va
            // in ora italiana come nel tabellone qui sopra. In corso
            // e' invece quarto e cronometro, che non si toccano.
            detail: g.state === 'pre'
                ? (oraItaliana(g.start) || g.detail || g.status || '')
                : (g.detail || g.status || ''),
            state: g.state || 'pre',
        },
    };
}

/* ============================================================
   INSIDE THE GAME — una partita NFL per volta, dal tabellino
   ============================================================ */

/** La partita guardata: eventId, se l'ha scelta chi guarda, e l'attacco di cui si vedono i palloni. */
const ing = { id: null, scelta: false, attacco: null };
const PESO = { in: 0, post: 1, pre: 2 };

/** Le partite della settimana, una volta sola ciascuna: prima quelle coi miei titolari, poi le altre. */
function partiteNFL(s) {
    const miei = s.lati[s.sel].tit, out = [];
    for (const [casa, g] of liveSchedule || []) {
        // il calendario ha una voce per SQUADRA: si tiene quella di casa
        if (!g?.eventId || String(g.opponent || '').startsWith('@')) continue;
        const ospite = canonAbbr(g.opponent || '') || g.opponent || '', quanti = miei.filter(x => x.nfl === casa || x.nfl === ospite).length;
        out.push({
            id: String(g.eventId), sigla: casa, stato: g.state || 'pre', miei: quanti, altra: !quanti, lato: s.sel, g,
            quando: g.state === 'in' ? orologio(g.detail) : g.state === 'post' ? 'Final' : quandoNU(g.start),
            home: { abbr: casa, score: g.score || 0 }, away: { abbr: ospite, score: g.oppScore || 0 },
        });
    }
    return out.sort((a, b) => a.altra - b.altra || PESO[a.stato] - PESO[b.stato] || b.miei - a.miei || a.g.start - b.g.start);
}

function dipingiPartita(s) {
    const sez = q('.ing'), giochi = partiteNFL(s);
    sez.hidden = !giochi.length;
    if (!giochi.length) return;
    let x = giochi.find(y => y.id === ing.id);
    // si apre sulla prima in corso coi miei e li' resta, ma da una partita da cominciare si passa a quella che comincia
    if (!x || (!ing.scelta && x.stato === 'pre')) {
        const nuova = giochi[0];
        if (nuova.id !== x?.id) { ing.attacco = null; giocataScelta = null; }
        x = nuova;
        ing.id = x.id;
    }
    const { g, sigla } = x, box = boxData?.usage?.get(sigla), st = statoCampo(sigla, box?.info ? box : quadroDaCalendario(sigla, g));
    if (!st) return;
    const nome = (t) => (getTeamIdentity(t)?.name || teamNameFromAbbr(t)).split(' ').pop(), squadre = [x.away, x.home];
    const quantiMiei = (t) => s.lati[s.sel].tit.filter(y => y.nfl === t.abbr).length;
    const attacco = ing.attacco || squadre[quantiMiei(x.home) > quantiMiei(x.away) ? 1 : 0].abbr;
    aggiornaPartita(sez, {
        giochi, id: x.id, st,
        gara: { eventId: x.id, state: x.stato, status: g.detail || '', date: new Date(g.start).toISOString(), away: { ...st.away, abbr: x.away.abbr, name: nome(x.away.abbr) }, home: { ...st.home, abbr: sigla, name: nome(sigla) } },
        campo: x.stato === 'pre' ? '' : fieldStripHTML(st).trim(),
        attacchi: squadre.map((t, i) => ({ abbr: t.abbr, nome: nome(t.abbr), k: i ? '--ch' : '--ca' })), attacco,
        uso: usoDi(s, attacco, x.stato !== 'pre'), conf: [box?.oppStats, box?.teamStats],
    }, { giocata: scegliGiocata, idrata: hydrateHeadshots });
}

/** Chi ha preso i palloni di un attacco, e i giocatori delle due rose che li' ancora non compaiono. */
function usoDi(s, sigla, iniziata) {
    const nostri = new Map();
    s.lati.forEach((l, i) => [...l.tit, ...l.pan].forEach(x => { if (x.p && x.nfl === sigla) nostri.set(normName(x.nome), { ...x, lato: i }); }));
    const giocatori = (boxData?.usage?.get(sigla)?.players || []).map(p => {
        const stats = boxData.players.get(normName(p.name)) || {}, mio = nostri.get(normName(p.name));
        return {
            ...stats, targets: p.targets, rec: p.rec, rec_yds: p.rec_yds, rec_td: p.rec_td, rush_att: p.rush_att, rush_yds: p.rush_yds, rush_td: p.rush_td,
            chiave: normName(p.name), breve: shortName({ name: p.name }), lato: mio ? mio.lato : null, pts: mio ? mio.pts : scoreWeeklyStats(stats, p.pos || 'WR') || 0,
            foto: p.id ? `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${p.id}.png&w=200&h=146` : 'images/fallback-player.svg',
        };
    });
    const conta = { QB: 'pass_att', RB: 'rush_att', WR: 'targets', TE: 'targets' }, visto = (x) => giocatori.some(p => p.chiave === normName(x.nome) && p[conta[x.pos]]);
    return { giocatori, fermi: [...nostri.values()].filter(x => conta[x.pos] && !visto(x)), iniziata };
}

/**
 * Foto già risolte in questa sessione. Servono a scriverle direttamente
 * nell'HTML: se si ripartisse sempre dal segnaposto, ogni ridisegno farebbe
 * sparire e ricomparire tutte le facce.
 */
const headshotCache = new Map();
const cachedHeadshot = (name) => headshotCache.get(name) || 'images/fallback-player.svg';

/**
 * Le foto delle ALTRE squadre, scaricate mentre si guarda questa.
 *
 * Cambiando squadra il campo compariva con le sagome grigie al posto dei
 * giocatori: le foto partono da un servizio esterno e ci mettono il loro
 * tempo, e quella ricerca cominciava solo quando la scheda era gia' a schermo.
 * Qui si fa prima: appena disegnata una squadra si va a cercare le foto di
 * tutte le altre e si mettono nella cache dei nomi e in quella del browser
 * (bastano un `new Image()`), cosi' allo scambio sono gia' pronte.
 *
 * Di norma gira in coda — `requestIdleCallback` dove c'e' — perche' non deve
 * rubare niente al disegno di quello che si sta guardando adesso. Ma la
 * primissima chiamata, subito dopo che `matchups` arriva (`loadData`), va
 * fatta SUBITO (`immediate`): `headshotCache` nasce vuota a ogni caricamento
 * pagina, e chi scorre il campo nei primi istanti — un gesto naturale quanto
 * aprire la sezione — arrivava prima che la coda partisse, vedendo le sagome
 * anche per giocatori gia' noti da sessioni precedenti.
 *
 * Una volta sola per giocatore: chi e' gia' in `headshotCache` si salta.
 */
function scaldaFotoAvversari(immediate = false) {
    const via = () => {
        const visti = new Set();
        for (const e of teamEntries()) {
            for (const p of [...(e.team?.starters || []), ...(e.team?.bench || [])]) {
                if (!p?.name || p.placeholder || visti.has(p.name)) continue;
                visti.add(p.name);
                if (headshotCache.has(p.name)) continue;
                playerImageService
                    .getPlayerImageUrl(p.name, p.nfl_team || '', (p.position_in_team || p.position || '').toUpperCase(), CURRENT_SEASON)
                    .then(url => {
                        if (!url) return;
                        headshotCache.set(p.name, url);
                        new Image().src = url;   // nella cache del browser: allo scambio e' istantanea
                    })
                    .catch(() => {});
            }
        }
    };
    if (immediate) { via(); return; }
    const dopo = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
    dopo(via);
}

/**
 * Un frame senza transizioni dopo ogni ridisegno.
 *
 * Le card hanno una transizione su opacita' e filtro (serve quando una partita
 * finisce mentre si guarda). Su una scheda appena scritta pero' gli stati
 * arrivano tutti insieme, e quella transizione li faceva vedere ACCENDERSI: i
 * giocatori che devono ancora giocare comparivano pieni e si spegnevano un
 * istante dopo. Con la classe per un frame lo stato giusto e' quello di
 * partenza, e le transizioni tornano subito utili per i cambi veri.
 */
function senzaScatti(root) {
    const stage = root.closest('.live-stage') || root.querySelector('.live-stage');
    if (!stage) return;
    stage.classList.add('no-anim');
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('no-anim')));
}

function hydrateHeadshots(root) {
    root.querySelectorAll('img[data-headshot]').forEach(img => {
        img.onerror = () => { if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg'; };
        const known = headshotCache.get(img.dataset.playerName);
        if (known) { if (img.src !== known) img.src = known; return; }
        playerImageService.getPlayerImageUrl(img.dataset.playerName, img.dataset.team, img.dataset.pos, CURRENT_SEASON)
            .then(url => {
                if (!url) return;
                headshotCache.set(img.dataset.playerName, url);
                img.src = url;
            }).catch(() => {});
    });
}
