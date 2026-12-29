import { fetchFantasyData, fetchDraftData, getWeekCount, weeksWithPending, displayName, teamNameHTML, SEASONS, SEASONS_DESC, CURRENT_SEASON, getSeasonConfig, getSuperBowlMatchup, processStandings } from '../data.js?v=601';
import { fetchLeagueWeek, fillMissingProjections, fetchSeasonSchedule } from '../data/espn-fantasy.js?v=184';
import { applyDraftLineups } from '../data/draft-lineups.js?v=52';
import { getWeekSchedule, getWeekGames } from '../data/nfl-schedule.js?v=561';
import { TEAM_LOGOS, TEAM_LOGO_SCALE, TEAM_KEYS } from '../data/team-config.js?v=539';
import { registroLega, notizieDi, notizieVive, squadreRecord } from '../data/record-battuti.js?v=4';
import { notiziaHTML, targaHTML, idrataNotizie } from '../ui/breaking.js?v=4';
import { TEAMS, STADI } from './team.js?v=971';
import { modernTheme } from '../ui/sb-logo-moderno.js?v=5';
import { calendarioCasa } from '../data/calendario-casa.js?v=1';
import { uniformSVG, uniformsFor } from '../ui/uniform-svg.js?v=6';
import { tabelloneHTML, confine, quota } from '../ui/tabellone.js?v=2';
import { squadraPreferita } from '../utils/preferenze.js?v=2';
import { prenotaEsitoPartita } from './week-result.js?v=65';
import { initPlayerModal } from '../components/player-modal.js?v=906';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { gameCenterFieldSVG } from '../ui/field-gc-svg.js?v=16';
import { markSVG, leagueShieldSVG, LEAGUE_MARK, PLAYOFF_MARK, SB_LOGO_INK, sbEdition } from '../ui/sb-logo-svg.js?v=15';
import { preparaVolo, voloDaSolo } from '../ui/volo-stadio.js?v=4';
import { modernLogoSVG } from '../ui/sb-logo-moderno.js?v=5';

let currentData = null;
let currentYear = CURRENT_SEASON;
let currentWeek = 1;
let settimanePendenti = new Set();
// La giornata aperta della stagione in corso: quelle dopo sono FUTURE (vedi
// preparaFutura). Sulle stagioni chiuse resta a Infinity e non ce n'e' nessuna.
let apertaFino = Infinity;
const futura = (w) => String(currentYear) === String(CURRENT_SEASON) && Number(w) > apertaFino;
let loaded = false;
// Lo stadio 3D (js/ui/gc-stadio.js): parte all'apertura del Game Center e si
// aspetta prima di mettere in pagina la prima giornata (con un tetto), cosi'
// le card non compaiono piatte per poi diventare 3D.
let stadio = null;
const STADIO_TIMEOUT_MS = 3000;
const VOLO_TIMEOUT_MS = 4000;      // oltre, si entra direttamente
// Prima del draft ESPN riempie le squadre di rose segnaposto: giocatori che non
// sono di nessuno. Con questo a falso non se ne mostra nessuno.
let leagueDrafted = true;

/* ── Il campo ────────────────────────────────────────────────────────
   Disegnato, non fotografato: `js/ui/field-gc-svg.js`. Fino al 2026-09-08 qui
   c'era un PNG per accoppiamento — dodici file da ~3,5 MB, 44 MB nel repo — e
   con loro tutta l'impalcatura per reggerli: `cachedAsset()` sulla Cache API,
   una versione da bumpare a mano, e un'attesa di decodifica prima di mostrare
   la card. L'SVG pesa 45 KB, arriva insieme al modulo e non ha niente da
   scaricare: la cache non serve più, e infatti è stata tolta.

   La classe `field-bg` resta: è quella che porta proporzione (2432/1760),
   filtro di scurimento e la rotazione a 90° su mobile. Il disegno ha la stessa
   viewBox del wallpaper, quindi tutte quelle regole valgono uguali.

   ── La verniciatura, tre casi ────────────────────────────────────────
   A metà campo c'è sempre il logo della squadra di casa (`team2`: suoi
   sono anche il pubblico e la striscia LED di gc-stadio.js), tranne al
   Super Bowl, che è in campo neutro e ha lo scudetto NFL (chiesto dall'utente,
   2026-12-24). Le partite che contano hanno in più, sulle 25:

       playoff      il logo playoff NFL sulle due linee delle 25
       Topina Bowl  il logo dell'edizione sulle 25

   L'edizione la dà l'anno (2019 = I), non la settimana: il logo dipinto sul
   campo del 2023 deve restare quello del 2023 anche riguardandolo oggi. */
function campoSVG(m, fase) {
    const t1 = displayName(m.team1.name), t2 = displayName(m.team2.name);
    const c1 = TEAMS[TEAM_KEYS[t1]]?.color, c2 = TEAMS[TEAM_KEYS[t2]]?.color;
    const ed = sbEdition(currentYear);

    /* Il logo dei playoff è un file e ha le proporzioni sue: `logoRatio`
       resta quello del logo Super Bowl solo quando è quello a essere
       dipinto. Con `preserveAspectRatio` l'immagine entra centrata nel
       riquadro comunque, quindi un rapporto diverso non la deforma. */
    const dipinge = fase === 'sb' || fase === 'playoff';
    return gameCenterFieldSVG({
        className: 'field-bg',
        left: { name: t1, color: c1 },
        right: { name: t2, color: c2 },
        endzone: 'team',
        show: { logo: dipinge },
        logo: (rect, i) => (fase === 'sb'
            ? modernLogoSVG({ edition: ed, embed: rect, crop: true, idPrefix: `sb${currentYear}-${i}` })
            : markSVG({ href: PLAYOFF_MARK, embed: rect, idPrefix: `po${currentYear}-${i}`,
                // finche' il file non c'e': il logo dell'edizione, che c'e' gia'
                fallback: modernLogoSVG({ edition: ed, embed: rect, crop: true, idPrefix: `pofb${currentYear}-${i}` }) })),
        // 760/540: le proporzioni di Logos/nfl-playoffs.png (larghezza/altezza)
        logoYards: 16, logoRatio: fase === 'sb' ? SB_LOGO_INK.ratio : 760 / 540,
        // il contorno bianco stacca dall'erba i loghi scuri, come la vernice vera
        midYards: fase === 'sb' ? 14 : 15 / (TEAM_LOGO_SCALE[TEAM_KEYS[t2]] || 1),
        mid: (rect) => fase !== 'sb'
            ? `<g class="gc-mid"><filter id="gcm${TEAM_KEYS[t2]}" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="5"/><feComposite in2="SourceAlpha" operator="out" result="o"/><feFlood flood-color="#f4f2ea"/><feComposite in2="o" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter><g filter="url(#gcm${TEAM_KEYS[t2]})">${markSVG({ href: TEAM_LOGOS[t2], embed: rect })}</g></g>`
            : `<g class="gc-mid">${markSVG({ href: LEAGUE_MARK, embed: rect, idPrefix: `lg${currentYear}`,
            // finche' il file non c'e': lo scudetto disegnato
            fallback: leagueShieldSVG({ embed: rect, idPrefix: `lgfb${currentYear}` }) })}</g>`,
    });
}

/** È LA finale? Non basta la settimana: in quella del Super Bowl si giocano
 *  DUE partite — la finale e la finalina fra chi ha perso le semifinali — e la
 *  verniciatura va solo sulla prima. `getSuperBowlMatchup` la riconosce
 *  risalendo ai vincitori dei playoff, che è l'unico modo: nei dati le due
 *  partite sono identiche in tutto il resto. */
function isSuperBowl(m) {
    if (Number(currentWeek) !== getSeasonConfig(currentYear).superBowlWeek) return false;
    const sb = getSuperBowlMatchup(currentData, currentYear);
    // le due squadre possono essere girate (chi gioca in casa sta a destra): conta la coppia
    return !!sb && [sb.team1?.name, sb.team2?.name].sort().join() === [m.team1?.name, m.team2?.name].sort().join();
}

/** In che fase siamo: 'sb' | 'playoff' | ''. La settimana dei playoff dipinge
 *  TUTTE le sue partite — là si giocano solo le semifinali, non c'è una
 *  finalina da distinguere come nella settimana del Super Bowl. */
function faseDi(m) {
    if (m.futura) return m.fase || '';
    if (isSuperBowl(m)) return 'sb';
    if (Number(currentWeek) === getSeasonConfig(currentYear).playoffWeek) return 'playoff';
    return '';
}

// --- Solo dati REALI ---------------------------------------------------
// Dal 2026 i dati portano anche `projected_points`/`projected_score`, ma qui
// non si usano mai: il Game Center è il resoconto di quello che è successo
// davvero, quindi prima del kickoff mostra zero. Le proiezioni stanno nella
// pagina Live.
function pEffPts(p) {
    return parseFloat(p?.fantasy_points) || 0;
}
function pPtsHTML(p) {
    return p.fantasy_points;
}
/** Matchup concluso: i dati vecchi non hanno `winner`, quindi sono sempre finali. */
function mIsFinal(m) {
    return !('winner' in m) || m.winner !== 'UNDECIDED';
}
function teamEffScore(t) {
    return parseFloat(t?.score) || 0;
}
/** Una squadra come la vuole il tabellone. */
function lato(t, perde = false) {
    const nome = displayName(t.name);
    return { key: TEAM_KEYS[nome], nome, punti: t.score, perde };
}

/* #game-center/{anno}/{week}: ci arriva "See the game" di League History. Tornando poi al Game Center dal menu si riparte
   dalla stagione in corso (`daLink`); se invece chi guarda ha scelto da se' anno o giornata, resta la sua scelta finche' non ripreme Game Center. */
let daLink = false;
function daIndirizzo() {
    const m = /^#game-center\/(\d{4})\/(\d+)$/.exec(location.hash);
    return m && SEASONS_DESC.includes(m[1]) ? { anno: m[1], week: Number(m[2]) } : null;
}

/* Premere "Game Center" (menu, card della home) riporta sempre all'ultima giornata, sulla partita della propria squadra, e
   ci si entra col volo sullo stadio (chiesto dall'utente, 2026-12-28). Cambiando settimana o partita si e' gia' dentro: il
   volo si rivede dal tasto. Tornando dall'analisi di una partita resta tutto com'era. */
let premuto = false, daVolare = false;
document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href="#game-center"]');
    if (!a || a.classList.contains('gb-back') || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    premuto = true;
    // ci si e' gia': l'indirizzo non cambia, il router non chiama nessuno
    if (location.hash === '#game-center') initGameCenter();
});

export async function initGameCenter() {
    const voluta = daIndirizzo();
    const daMenu = premuto;
    premuto = false;
    if (loaded) {
        if (daMenu && !voluta) {
            daLink = false;
            daVolare = true;
            (await stadio)?.daCapo?.();
            await loadYear(CURRENT_SEASON);
        } else if (voluta && (voluta.anno !== String(currentYear) || voluta.week !== Number(currentWeek))) {
            daLink = true;
            await loadYear(voluta.anno, voluta.week);
        } else if (!voluta && daLink) {
            daLink = false;
            await loadYear(CURRENT_SEASON);
        }
        return;
    }
    loaded = true;
    stadio = import('../ui/gc-stadio.js?v=22')
        .then(m => { m.montaStadio(); return m; })
        .catch(e => console.warn('Game Center 3D', e));
    initPlayerModal();
    renderPickRow();
    // "Analysis" su una sfida: prima dell'analisi va in onda l'esito (Final
    // Whistle) di quella sfida. Qui si prenota; la pagina della partita lo
    // manda in onda appena ha i dati (vedi mostraEsitoPartita).
    document.getElementById('gc-matchup-grid')?.addEventListener('click', (e) => {
        const a = e.target.closest('a.tbl[href^="#game/"]');
        if (!a) return;
        const [, anno, week, idx] = a.getAttribute('href').slice(1).split('/');
        prenotaEsitoPartita(anno, Number(week), Number(idx));
    });
    daLink = !!voluta;
    daVolare = !voluta;
    await loadYear(voluta?.anno || CURRENT_SEASON, voluta?.week);
}

async function loadYear(year, week = null) {
    const giro = ++giroAnno;
    currentYear = year;
    const grid = document.getElementById('gc-matchup-grid');
    grid.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading ${year}...</p></div>`;

    // Copia con le settimane segnaposto rimesse dentro: Game Center e' l'unico
    // che deve mostrare la giornata a venire (e riempirla dal vivo). Una copia,
    // cosi' quello che si scrive qui sotto non finisce nei dati condivisi
    // letti dal resto del sito.
    const letti = await fetchFantasyData(year);
    if (giro !== giroAnno) return;      // nel frattempo si e' scelto un altro anno
    currentData = letti?.weeks ? { ...letti, weeks: weeksWithPending(letti) } : letti;
    // Le settimane SEGNAPOSTO: ci sono le rose ma non i punti, che arrivano
    // dall'archivio del martedi'. Game Center le mostra lo stesso, riempite
    // dall'API della lega — ma la pagina di dettaglio legge `weeks` senza
    // segnaposto, quindi per quelle non esiste e il link sarebbe un vicolo
    // cieco ("Matchup not found").
    settimanePendenti = new Set(Object.keys(letti?.pendingWeeks || {}));
    if (!currentData?.weeks) {
        grid.innerHTML = `<div class="empty-state"><p class="empty-state-text">No data for the ${year} season</p></div>`;
        apertaFino = Infinity;
        renderPickRow();
        return;
    }

    // Non tutte le settimane che stanno su Firebase sono da mostrare: lo
    // scraper carica anche la PROSSIMA, con le sole proiezioni, e a giornata in
    // corso quella e' una partita che non e' ancora stata giocata da nessuno.
    const maxWeek = ultimaSettimanaVisibile(getWeekCount(currentData));
    apertaFino = String(year) === String(CURRENT_SEASON) ? maxWeek : Infinity;
    // Sulla stagione in corso si apre sulla giornata APERTA, non sull'ultima
    // archiviata: il giovedi' e la domenica i punti di quella settimana su
    // Firebase sono ancora zeri (li scrive l'Action il martedi'), e cercare
    // "l'ultima con punti" riportava indietro alla settimana gia' finita —
    // Game Center mostrava la week 2 mentre si giocava la 3. I numeri veri di
    // quella giornata li prende `refreshOpenWeek` dall'API della lega.
    currentWeek = String(year) === String(CURRENT_SEASON) ? maxWeek : lastPlayedWeek(maxWeek);
    // ...ma solo se in quella giornata si e' gia' giocato qualcosa. Il martedi'
    // e il mercoledi' la giornata aperta e' la NUOVA, ancora tutta a zero (dal
    // vivo di ESPN, non solo su Firebase): li' si apre sull'ultima giornata con
    // dei punti, quella appena finita. Dal primo punto della nuova si torna a
    // lei da soli.
    let giaLetta = false;
    if (week && currentData.weeks[String(week)]) currentWeek = week;
    else if (String(year) === String(CURRENT_SEASON) && currentWeek > 1) {
        await refreshOpenWeek();
        if (giro !== giroAnno) return;
        giaLetta = true;
        if (tuttaAZero(currentWeek)) {
            const prima = lastPlayedWeek(currentWeek - 1);
            if (!tuttaAZero(prima)) { currentWeek = prima; giaLetta = false; }
        }
    }
    renderPickRow(maxWeek);
    await showMatchups({ refresh: !giaLetta });
}

/** Nessun punto per nessuno: giornata non ancora cominciata. */
function tuttaAZero(w) {
    const ms = currentData?.weeks?.[String(w)]?.matchups || [];
    return !ms.some(m => (parseFloat(m.team1?.score) || 0) > 0 || (parseFloat(m.team2?.score) || 0) > 0);
}

/**
 * Settimana ancora aperta della stagione in corso: i dati su Firebase li
 * scrive l'Action una volta a settimana, quindi finché la giornata non è
 * chiusa lì ci sono zeri. Gli stessi numeri si leggono in diretta dall'API
 * della lega, che dal browser è raggiungibile senza cookie.
 *
 * Si aggiorna all'apertura e a ogni cambio settimana, senza polling: qui non
 * ci sono animazioni per giocata, e il Live esiste apposta per il minuto per
 * minuto. Sulle stagioni passate e sulle giornate chiuse non parte nessuna
 * chiamata.
 */
let draftSuFirebase;
async function draftOnFirebase() {
    if (draftSuFirebase === undefined) {
        try { draftSuFirebase = (await fetchDraftData(CURRENT_SEASON)) || null; }
        catch { draftSuFirebase = null; }
    }
    return draftSuFirebase;
}

async function refreshOpenWeek() {
    if (String(currentYear) !== String(CURRENT_SEASON)) return;
    const wk = currentData?.weeks?.[String(currentWeek)];
    if (wk?.matchups?.some(m => m.winner && m.winner !== 'UNDECIDED')) return;

    const week = currentWeek;
    try {
        const games = (await getWeekSchedule(currentYear, week)) || new Map();
        const { matchups, drafted } = await fetchLeagueWeek(currentYear, week, games);
        // Come nel Live: le rose segnaposto di ESPN non si mostrano mai. Se il
        // draft non è stato fatto si usano le scelte caricate su Firebase.
        leagueDrafted = drafted;
        if (!drafted) {
            const draft = await draftOnFirebase();
            leagueDrafted = !!draft && applyDraftLineups(matchups, draft);
        }
        if (!matchups.length) return;
        await fillMissingProjections(matchups, currentYear, week);
        // La settimana può essere cambiata mentre si aspettava la risposta
        if (week !== currentWeek || String(currentYear) !== String(CURRENT_SEASON)) return;
        currentData.weeks[String(week)] = { ...(wk || {}), matchups };
    } catch (e) {
        console.warn('[game-center] API ESPN non raggiungibile, resta Firebase:', e.message);
    }
}

/**
 * Una giornata e' finita?
 *
 * Due ere, due segnali. I dati che arrivano da ESPN (2026 in poi) portano
 * `winner`, che resta `UNDECIDED` finche' la giornata e' aperta. Quelli
 * storici (2019-2025) quel campo non ce l'hanno affatto: li' a dirlo sono i
 * punti, che a giornata chiusa ci sono per tutte e due le squadre.
 *
 * Serve il punteggio di ENTRAMBE: a meta' settimana una squadra puo' avere gia'
 * giocato e l'altra no, e bastarne una avrebbe chiuso la giornata al giovedi'.
 */
function settimanaChiusa(w) {
    const ms = currentData?.weeks?.[String(w)]?.matchups || [];
    if (!ms.length) return false;
    return ms.every(m => (m.winner && m.winner !== 'UNDECIDED')
        || ((parseFloat(m.team1?.score) || 0) > 0 && (parseFloat(m.team2?.score) || 0) > 0));
}

/**
 * Fin dove arriva il selettore: la prima giornata NON chiusa e' quella in
 * corso, e oltre quella non si mostra niente. Sulle stagioni finite sono
 * chiuse tutte e si arriva in fondo, quindi lo storico non cambia.
 */
function ultimaSettimanaVisibile(maxDati) {
    for (let w = 1; w <= maxDati; w++) {
        if (!settimanaChiusa(w)) return w;
    }
    return maxDati;
}

/** Ultima week con punti giocati (default all'apertura); 1 se la stagione non è iniziata. */
function lastPlayedWeek(maxWeek) {
    for (let w = maxWeek; w >= 1; w--) {
        const wk = currentData.weeks[String(w)];
        if (wk?.matchups?.some(m =>
            (parseFloat(m.team1?.score) || 0) > 0 || (parseFloat(m.team2?.score) || 0) > 0)) {
            return w;
        }
    }
    return 1;
}

/** Riga con le due capsule a scomparsa: week a sinistra, anno a destra. */
function renderPickRow(maxWeek) {
    const container = document.getElementById('gc-pick-row');
    if (!container) return;

    let weekHtml = '';
    if (maxWeek) {
        // Dalla piu' recente in giu', come gli anni: si apre sulla giornata
        // in corso e da li' si guarda indietro.
        // Sulla stagione in corso il selettore arriva fino al Super Bowl: le
        // giornate ancora da giocare ci sono, con lo stadio spento (si apre
        // comunque su quella in corso)
        const fine = String(currentYear) === String(CURRENT_SEASON)
            ? Math.max(maxWeek, getSeasonConfig(currentYear).superBowlWeek) : maxWeek;
        const weekItems = [];
        for (let w = fine; w >= 1; w--) weekItems.push({ value: String(w), label: weekLabel(w) + (futura(w) ? ' · upcoming' : '') });
        const weekIdx = weekItems.findIndex(it => it.value === String(currentWeek));
        weekHtml = pickDropdownHTML('week', weekItems, weekIdx);
    }
    // Dalla piu' recente: voci e indice dalla STESSA lista, o la capsula
    // mostrerebbe un anno diverso da quello caricato.
    const yearItems = SEASONS_DESC.map(y => ({ value: y, label: y }));
    const yearIdx = SEASONS_DESC.indexOf(String(currentYear));

    container.innerHTML = weekHtml + pickDropdownHTML('year', yearItems, yearIdx);
    bindPickDropdown(container, (id, value) => {
        // da qui decide chi guarda: l'indirizzo con anno e giornata non vale piu'
        daLink = false;
        if (daIndirizzo()) history.replaceState(history.state, '', '#game-center');
        if (id === 'year') {
            loadYear(value);
        } else if (id === 'week') {
            currentWeek = parseInt(value, 10);
            renderPickRow(maxWeek);
            showMatchups();
        }
    });
}

function weekLabel(w) {
    const config = getSeasonConfig(currentYear);
    if (w === config.playoffWeek) return 'Playoffs';
    if (w === config.superBowlWeek) return 'Super Bowl';
    return `Week ${w}`;
}

// Oltre questo non si aspetta più: una foto che non arriva non deve tenere
// ferma tutta la giornata. Quelle in ritardo compaiono dopo, come prima.
const READY_TIMEOUT_MS = 2500;

const attendi = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Disegna la giornata e la mostra COMPLETA: sfondo, foto e punteggi insieme.
 *
 * Prima erano quattro stadi visibili — intestazione, poi card con i punti di
 * Firebase, poi lo sfondo, poi le foto una a una — e sulla settimana aperta la
 * griglia veniva addirittura ricostruita due volte, perché i punti veri
 * arrivano dall'API della lega dopo quelli di Firebase. Qui si prepara tutto
 * fuori pagina, mentre resta lo spinner, e si mette in pagina una volta sola.
 */
let giroAnno = 0, giroGiornata = 0;      // chi e' stato superato da una scelta piu' nuova si ferma
async function showMatchups({ refresh = true } = {}) {
    const grid = document.getElementById('gc-matchup-grid');
    if (!grid) return;
    const giro = ++giroGiornata;
    const conVolo = daVolare;
    daVolare = false;
    // subito, al clic: la giornata di prima si spegne finche' arriva la nuova
    if (grid.querySelector('.matchup-card')) grid.classList.add('gc-cambia');

    // I punti veri PRIMA di disegnare: così non si vede la giornata a zero e
    // poi di colpo con i punteggi. Sulle settimane chiuse non parte nulla.
    // Una giornata futura non ha punti: solo le due squadre di ogni sfida.
    if (futura(currentWeek)) await preparaFutura(currentWeek);
    else if (refresh) await refreshOpenWeek();

    // l'ora del primo kickoff della giornata: lo stadio (gc-stadio.js) ci
    // prepara il campo nei giorni prima e lo apre piano piano nelle ultime ore
    const kickoff = await primoKickoff(currentWeek);

    recordGiornata = await leggiRecord();

    if (giro !== giroGiornata) return;
    const holder = document.createElement('div');
    if (!renderMatchups(holder)) {           // stato vuoto: niente da attendere
        grid.dataset.kickoff = kickoff || '';
        grid.replaceChildren(...holder.childNodes);
        grid.classList.remove('gc-cambia');
        return;
    }

    idrataNotizie(holder);

    // il volo sullo stadio di chi gioca in casa nella prima partita: si scarica
    // mentre si prepara il resto. Al Super Bowl no, il campo e' neutro
    const prima = holder.querySelector('.matchup-card');
    const casa = prima && !prima.querySelector('[data-neutro]') && TEAM_KEYS[prima.querySelectorAll('.tbl-t')[1]?.dataset.nome];
    const volo = conVolo && casa && voloDaSolo() ? preparaVolo(casa) : null;
    const pronto = volo?.pronto(VOLO_TIMEOUT_MS);

    // Le immagini partono anche fuori dal documento: si aspetta che siano
    // davvero dipinte, ma non oltre il tetto.
    await Promise.race([
        hydrateSlotPhotos(holder),
        attendi(READY_TIMEOUT_MS),
    ]);
    const mod = stadio && await Promise.race([stadio, attendi(STADIO_TIMEOUT_MS)]);
    const siVola = !!(volo && await pronto && mod?.apriColVolo && grid.getClientRects().length);
    if (giro !== giroGiornata) { volo?.via(); return; }
    if (siVola) {
        // prima il video a schermo, poi lo stadio: costruirlo ferma la pagina per un attimo.
        // La griglia si svuota subito, o il sipario aspetterebbe la fine del caricamento
        volo.copri();
        grid.replaceChildren();
        volo.vola();
        await volo.visto;
        if (giro !== giroGiornata) { volo.via(); return; }
        mod.apriColVolo(volo);
    } else volo?.via();
    grid.dataset.kickoff = kickoff || '';
    grid.replaceChildren(...holder.childNodes);
    grid.classList.remove('gc-cambia');
}

/**
 * I record della lega caduti nella giornata a schermo (js/data/record-battuti.js):
 * ognuno va sotto il banner della partita in cui e' successo. Si leggono PRIMA di
 * disegnare, perche' la riga sposta il campo e lo stadio si misura una volta
 * sola: se l'archivio tarda oltre il tetto la riga manca, e c'e' al cambio di
 * giornata dopo. Il 2019 no: i record nascevano, cadevano tutti ogni domenica.
 */
let recordGiornata = [];
const RECORD_TIMEOUT_MS = 2500;
async function leggiRecord() {
    const anno = Number(currentYear), w = Number(currentWeek);
    if (anno === Number(SEASONS[0]) || futura(currentWeek)) return [];
    try {
        const reg = await Promise.race([registroLega({ leggero: true }), attendi(RECORD_TIMEOUT_MS)]);
        if (!reg) return [];
        const u = reg.ultima;
        return anno > u.season || (anno === u.season && w > u.week)
            ? notizieVive(reg, anno, w, currentData?.weeks?.[String(w)]?.matchups || [])
            : notizieDi(reg, { season: anno, week: w });
    } catch (e) {
        console.warn('[game-center] record della lega:', e.message);
        return [];
    }
}

const MAX_RECORD = 2;
function recordHTML(m, c1, c2) {
    const chiavi = [m.team1, m.team2].map(t => TEAM_KEYS[displayName(t?.name)]);
    const N = recordGiornata.filter(e => chiavi.includes(squadreRecord(e)[0]));
    if (!N.length) return '';
    const altri = N.length - MAX_RECORD;
    return `
            <section class="gc-record" style="--tc1:${c1};--tc2:${c2}">
                ${targaHTML(altri > 0 ? `${altri} more this week` : '')}
                <div class="bk-list">${N.slice(0, MAX_RECORD).map(e => notiziaHTML(e)).join('')}</div>
            </section>`;
}

/**
 * Il kickoff della prima partita NFL della giornata (di solito il Thursday
 * Night), solo per quella in corso e le future della stagione corrente: sulle
 * giornate chiuse la partita c'e' gia' stata. Una richiesta per giornata nella
 * sessione, e non si aspetta ESPN oltre due secondi: senza orario lo stadio
 * resta quello di sempre.
 */
const kickoffMemo = new Map();
async function primoKickoff(w) {
    if (String(currentYear) !== String(CURRENT_SEASON) || Number(w) < apertaFino) return null;
    const k = `${currentYear}-${w}`;
    if (!kickoffMemo.has(k)) {
        kickoffMemo.set(k, getWeekGames(Number(currentYear), Number(w))
            .then(s => s?.games?.[0]?.date || null).catch(() => null));
    }
    return Promise.race([kickoffMemo.get(k), attendi(2000).then(() => null)]);
}

/**
 * Una giornata ancora da giocare. Su Firebase non c'e' (l'Action pubblica solo
 * la prossima, a giornata chiusa): le sfide vengono dal calendario della lega
 * su ESPN. Quelle dei playoff ESPN le crea solo a regular season finita, quindi
 * fino ad allora si mostrano come se la stagione finisse OGGI, sulla classifica
 * delle giornate chiuse: ai playoff 1a-4a e 2a-3a (verificato 2022-2025), al
 * Super Bowl 1a-2a la finale e 3a-4a la finalina. Il banner lo dichiara.
 * Niente giocatori: in campo ci sono i giardinieri (gc-stadio.js).
 */
async function preparaFutura(w) {
    const k = String(w);
    if (currentData.weeks[k]?.futura) return;
    const cfg = getSeasonConfig(currentYear);
    const vuota = (name) => ({ name, score: '–', starters: [], bench: [] });
    let sfide = [];
    try {
        sfide = (await fetchSeasonSchedule(currentYear)).filter(m => m.week === Number(w))
            .map(m => ({ team1: vuota(m.home), team2: vuota(m.away), winner: 'UNDECIDED', futura: true,
                fase: w === cfg.playoffWeek ? 'playoff' : '' }));
    } catch (e) {
        console.warn('[game-center] calendario ESPN non raggiungibile:', e.message);
    }
    if (!sfide.length && (w === cfg.playoffWeek || w === cfg.superBowlWeek)) {
        const chiuse = Object.fromEntries(Object.entries(currentData.weeks).filter(([n]) => Number(n) < apertaFino));
        const ord = processStandings({ weeks: chiuse }, currentYear).map(t => t.name);
        if (ord.length >= 4) {
            const coppie = w === cfg.playoffWeek
                ? [[ord[0], ord[3], 'playoff'], [ord[1], ord[2], 'playoff']]
                : [[ord[0], ord[1], 'sb'], [ord[2], ord[3], '']];
            sfide = coppie.map(([a, b, fase]) => ({ team1: vuota(a), team2: vuota(b), winner: 'UNDECIDED', futura: true, proiezione: true, fase }));
        }
    }
    // la settimana puo' essere cambiata mentre si aspettava
    if (String(w) !== String(currentWeek)) return;
    currentData.weeks[k] = { matchups: sfide, futura: true };
}

/**
 * Casa, trasferta e divise della giornata a schermo (js/data/calendario-casa.js).
 * La squadra di casa va SEMPRE a destra (`team2`): suoi sono pubblico, logo a meta'
 * campo e striscia LED. Si gira una copia: l'indice della sfida e i dati restano quelli.
 */
function incasa() {
    const cal = calendarioCasa({
        settimane: currentData.weeks, anno: Number(currentYear), cfg: getSeasonConfig(currentYear), nome: displayName,
        classifica: processStandings(currentData, currentYear).map(t => TEAM_KEYS[displayName(t.name)]),
    });
    const partite = cal?.find(g => g.w === Number(currentWeek))?.partite || [];
    const k = (t) => TEAM_KEYS[displayName(t?.name)];
    return (m) => {
        const p = partite.find(x => [x.casa, x.ospite].includes(k(m.team1)) && [x.casa, x.ospite].includes(k(m.team2)));
        if (!p) return m;
        return k(m.team2) === p.casa ? { ...m, gara: p } : { ...m, team1: m.team2, team2: m.team1, gara: p };
    };
}

const divisaDi = (k, id) => uniformsFor(k).find(u => u.id === id);
/** I colori addosso a chi sta a bordo campo (maglia, numero, casco): li legge gc-stadio.js. */
function coloriGara(m) {
    if (!m.gara) return '';
    return [[m.gara.ospite, m.gara.divisaOspite], [m.gara.casa, m.gara.divisaCasa]].map(([k, id], i) => {
        const u = divisaDi(k, id);
        return ` data-gara${i}="${[u.jersey.body, u.jersey.num, u.helmet.shell].join(' ')}"`;
    }).join('');
}
/** La riga sotto il banner: le due maglie, lo stadio e la Rivalry Week. */
function diviseHTML(m, i) {
    const p = m.gara;
    if (!p) return '';
    const maglia = (k, id, lato) => uniformSVG({ team: k, ...divisaDi(k, id), number: String(currentYear).slice(-2), idPrefix: `gcd${i}${lato}` })
        .replace('viewBox="70 0 840 2460"', 'viewBox="50 470 880 880"').replace('role="img"', 'aria-hidden="true"');
    const rivalry = p.tipo === 'rivalry', neutro = faseDi(m) === 'sb';
    const dove = neutro ? modernTheme(sbEdition(currentYear)).city || 'Neutral site' : STADI[p.casa] ? `At ${STADI[p.casa]}` : `At the home of ${displayName(m.team2.name)}`;
    const nome = (k, id) => divisaDi(k, id).label;
    return `<a class="gc-divise" href="#schedule/${currentYear}/${currentWeek}">
                <span>${maglia(p.ospite, p.divisaOspite, 'o')}${nome(p.ospite, p.divisaOspite)}</span>
                <b>${rivalry ? 'Rivalry Week' : dove}${rivalry ? `<small>${dove}</small>` : ''}</b>
                <span>${nome(p.casa, p.divisaCasa)}${maglia(p.casa, p.divisaCasa, 'c')}</span>
            </a>`;
}

/** Scrive le card in `grid`. Torna false se ha scritto uno stato vuoto. */
function renderMatchups(grid) {
    const weekData = currentData?.weeks?.[String(currentWeek)];
    if (!weekData?.matchups?.length) {
        grid.innerHTML = `<div class="empty-state"><p class="empty-state-text">No matchups for ${weekLabel(currentWeek)}</p></div>`;
        return false;
    }
    if (weekData.futura) return renderFutura(grid, weekData.matchups);

    // Le rose che ESPN mostra prima del draft sono segnaposto: nessuno le ha
    // scelte, e verranno sostituite di sana pianta. Meglio dirlo che mostrarle.
    if (!leagueDrafted && String(currentYear) === String(CURRENT_SEASON)) {
        grid.innerHTML = `
        <div class="live-nodraft">
            <p class="live-nodraft-title">The draft has not happened yet</p>
            <p class="live-nodraft-text">Lineups will show up as soon as it is done.
               What ESPN shows now are placeholders: nobody picked them.</p>
            <a class="mc-cta" href="#draft">Go to the draft <span aria-hidden="true">→</span></a>
        </div>`;
        return false;
    }

    // Sort Super Bowl week: Final (highest score?) first — conservando
    // l'indice originale, usato dalla route #game/{year}/{week}/{idx}
    const gira = incasa();
    let matchups = weekData.matchups.map((m, idx) => ({ m: gira(m), idx }));

    if (currentWeek === getSeasonConfig(currentYear).superBowlWeek) {
        matchups.sort((a, b) => {
            const totalA = parseFloat(a.m.team1.score) + parseFloat(a.m.team2.score);
            const totalB = parseFloat(b.m.team1.score) + parseFloat(b.m.team2.score);
            // la finale prima di quella per il 3° posto, che puo' avere piu' punti
            return (isSuperBowl(b.m) ? 1 : 0) - (isSuperBowl(a.m) ? 1 : 0) || totalB - totalA;
        });
    }

    // La partita della squadra del cuore va in cima: e' quella che si apre il
    // Game Center per guardare, e finiva seconda solo per l'ordine in cui
    // Firebase scrive le sfide. L'INDICE originale se lo porta dietro
    // (`idx`), perche' e' quello della rotta #game/{anno}/{week}/{idx}: se si
    // usasse la posizione a schermo, cliccando si aprirebbe un'altra partita.
    const mia = squadraPreferita();
    if (mia && !(daLink && Number(currentWeek) === getSeasonConfig(currentYear).superBowlWeek)) {     // "See the game" apre la finale
        const diMia = ({ m }) => TEAM_KEYS[displayName(m.team1?.name)] === mia
            || TEAM_KEYS[displayName(m.team2?.name)] === mia;
        matchups.sort((a, b) => (diMia(b) ? 1 : 0) - (diMia(a) ? 1 : 0));
    }

    grid.innerHTML = matchups.map(({ m, idx }, i) => {
        const s1 = teamEffScore(m.team1);
        const s2 = teamEffScore(m.team2);
        const w1 = mIsFinal(m) && s1 >= s2;
        const w2 = mIsFinal(m) && s2 > s1;

        const c1 = TEAMS[TEAM_KEYS[displayName(m.team1.name)]]?.color || 'var(--accent-red)';
        const c2 = TEAMS[TEAM_KEYS[displayName(m.team2.name)]]?.color || 'var(--accent-blue)';
        const campo = campoSVG(m, faseDi(m));

        // Giornata senza archivio: niente link e niente "Analysis", perche' la
        // pagina di dettaglio non avrebbe nulla da mostrare. Il banner resta
        // identico a vedersi, solo non si clicca.
        const apribile = !settimanePendenti.has(String(currentWeek));
        return `
        <div class="matchup-card" style="animation-delay:${i * 80}ms" data-idx="${idx}"${coloriGara(m)}>
            ${tabelloneHTML({
                lati: [lato(m.team1, w2), lato(m.team2, w1 && s1 !== s2)], x: confine(quota(s1, s2), mIsFinal(m)),
                centro: apribile ? 'Analysis' : 'vs', href: apribile ? `#game/${currentYear}/${currentWeek}/${idx}` : '', titolo: 'Open the game analysis',
            })}
            ${diviseHTML(m, i)}
            ${recordHTML(m, c1, c2)}
            <div class="matchup-field-horizontal"${faseDi(m) === 'sb' ? ' data-neutro' : ''}>
                <span class="field-team-label field-team-label-top">${teamNameHTML(m.team1.name)}</span>
                ${campo}
                <div class="field-overlay">
                    <div class="formations-area">
                        <div class="team-formation left">
                            ${renderRoster(m.team1, 'left')}
                        </div>
                        <div class="scrimmage-center"></div>
                        <div class="team-formation right">
                            ${renderRoster(m.team2, 'right')}
                        </div>
                    </div>
                    
                    <!-- DEF/K positioned by CSS -->
                    ${renderDefK(m.team1, 'left')}
                    ${renderDefK(m.team2, 'right')}
                </div>
                <span class="field-team-label field-team-label-bottom">${teamNameHTML(m.team2.name)}</span>
            </div>
            <div class="field-bottom-row">
                <div class="bench-half bench-left">
                    <span class="bench-label">${teamNameHTML(m.team1.name)}</span>
                    ${renderBench(m.team1)}
                </div>
                <div class="bench-half bench-right">
                    <span class="bench-label">${teamNameHTML(m.team2.name)}</span>
                    ${renderBench(m.team2)}
                </div>
            </div>
        </div>`;
    }).join('');

    return true;
}

/**
 * Il campo della finale coi titolari, per il pregame 3D della home
 * (js/ui/sb-pregame-3d.js). I pezzi qui sotto leggono la giornata dallo stato del
 * modulo: glielo si presta il tempo di disegnare. I nomi (nascosti dal CSS) li
 * legge lo stadio per i colori delle squadre.
 */
export function campoFinaleHTML(dati, year, m) {
    const prima = [currentData, currentYear, currentWeek];
    [currentData, currentYear, currentWeek] = [dati, year, getSeasonConfig(year).superBowlWeek];
    try {
        return `
        <div class="matchup-card">
            <div class="sb3-nomi" hidden><span class="gc-banner-name">${teamNameHTML(m.team1.name)}</span><span class="gc-banner-name">${teamNameHTML(m.team2.name)}</span></div>
            <div class="matchup-field-horizontal" data-neutro>
                ${campoSVG(m, 'sb')}
                <div class="field-overlay">
                    <div class="formations-area">
                        <div class="team-formation left">${renderRoster(m.team1, 'left')}</div>
                        <div class="scrimmage-center"></div>
                        <div class="team-formation right">${renderRoster(m.team2, 'right')}</div>
                    </div>
                    ${renderDefK(m.team1, 'left')}${renderDefK(m.team2, 'right')}
                </div>
            </div>
        </div>`;
    } finally { [currentData, currentYear, currentWeek] = prima; }
}

/**
 * Le card di una giornata futura: banner senza punteggi e senza link (non c'e'
 * niente da analizzare), con quello che e' ("Upcoming" o, per playoff e Super
 * Bowl ancora da decidere, "If the season ended today"), e il campo vuoto. La
 * classe `gc-futura` dice allo stadio 3D di spegnere le luci.
 */
function renderFutura(grid, sfide) {
    const mia = squadraPreferita();
    const diMia = (m) => TEAM_KEYS[displayName(m.team1?.name)] === mia || TEAM_KEYS[displayName(m.team2?.name)] === mia;
    const gira = incasa();
    const lista = (mia ? [...sfide].sort((a, b) => (diMia(b) ? 1 : 0) - (diMia(a) ? 1 : 0)) : sfide).map(gira);
    grid.innerHTML = lista.map((m, i) => {
        const nota = m.proiezione ? (m.fase === 'sb' ? 'Final, if the season ended today'
            : m.fase === 'playoff' ? 'If the season ended today' : 'Third place, if the season ended today') : 'Upcoming';
        return `
        <div class="matchup-card gc-futura" style="animation-delay:${i * 80}ms"${coloriGara(m)}>
            ${tabelloneHTML({ lati: [lato({ ...m.team1, score: '–' }), lato({ ...m.team2, score: '–' })], centro: `<small>${nota}</small>` })}
            ${diviseHTML(m, i)}
            <div class="matchup-field-horizontal"${m.fase === 'sb' ? ' data-neutro' : ''}>
                <span class="field-team-label field-team-label-top">${teamNameHTML(m.team1.name)}</span>
                ${campoSVG(m, m.fase || '')}
                <div class="field-overlay"><div class="formations-area"></div></div>
                <span class="field-team-label field-team-label-bottom">${teamNameHTML(m.team2.name)}</span>
            </div>
        </div>`;
    }).join('');
    return true;
}

/** Attende che l'immagine sia davvero decodificata; un errore non blocca. */
function dipinta(img) {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return img.decode().catch(() => { /* rotta o sostituita: si va avanti */ });
}

/** DEF + K positioned absolutely on field */
function renderDefK(team, side) {
    const starters = team.starters || [];
    const getP = (pos) => starters.find(p => (p.position || '').toUpperCase() === pos);

    const def = getP('DEF');
    const k = getP('K');

    // Return HTML with specific classes for positioning
    // We'll use specific classes: .special-slot.left-def, .special-slot.left-k, etc.
    let html = '';
    if (def) html += specialSlot(def, side, 'DEF');
    if (k) html += specialSlot(k, side, 'K');
    return html;
}

function specialSlot(p, side, type) {
    // type is 'DEF' or 'K'
    // side is 'left' or 'right'
    return `<div class="formation-slot special-slot ${side}-${type.toLowerCase()}" ${modalAttrs(p)}>
        ${slotContent(p)}
    </div>`;
}

/** Di chi e' il giocatore nella giornata a schermo: la scheda ne prende il colore. */
function squadraDi(p) {
    for (const m of currentData?.weeks?.[String(currentWeek)]?.matchups || []) for (const t of [m.team1, m.team2]) {
        if ([...(t?.starters || []), ...(t?.bench || [])].some(x => x?.name === p.name)) return TEAM_KEYS[displayName(t.name)] || null;
    }
    return null;
}

/**
 * Attributi per aprire la scheda giocatore sul click, col contesto della
 * partita mostrata (punti, avversario, esito, stats): il modal ci costruisce
 * il blocco "Questa partita".
 */
function modalAttrs(p, isBench = false) {
    const game = {
        pts: pEffPts(p),
        opponent: p.opponent || '',
        status: p.status || '',
        kickoff: p.kickoff || '',
        gameState: p.game_state || '',
        score: p.game_score ?? null,
        oppScore: p.game_opp_score ?? null,
        week: currentWeek,
        year: currentYear,
        started: !isBench,
        sq: squadraDi(p),
        stats: p.stats || {},
        // la proiezione c'e' solo dal 2026, da quando la lega e' su ESPN
        projPts: Number(p.projected_points) || null,
        projStats: p.projected_stats || null,
    };
    const payload = encodeURIComponent(JSON.stringify(game));
    return `data-player-modal
             data-player-name="${escAttr(p.name)}"
             data-pos="${escAttr((p.position_in_team || p.position || '').toUpperCase())}"
             data-nfl="${escAttr(p.nfl_team || '')}"
             data-year="${currentYear}"
             data-game="${payload}"`;
}

function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** "Marvin Guiu" → "Guiu": sul campo c'e' spazio per una parola sola, e
 *  l'iniziale puntata se ne prendeva tre caratteri togliendoli al cognome, che
 *  e' l'unica parte che serve a riconoscerlo. Le DEF restano col nome squadra
 *  intero. */
function shortName(p) {
    const role = (p.position_in_team || p.position || '').toUpperCase();
    if (role === 'DEF') return p.name;
    const parts = String(p.name).trim().split(/\s+/);
    if (parts.length < 2) return p.name;
    return parts.slice(1).join(' ');
}

/**
 * Il nome sul campo in due versioni, e il CSS sceglie: su schermo largo come
 * sempre, su telefono la forma corta — il cognome per i giocatori, il solo
 * nome della squadra per le difese ("Seahawks", non "Seattle Seahawks"). Sul
 * telefono lo slot e' stretto e il resto finiva tagliato coi puntini.
 */
function nomeCampoHTML(p, lungo) {
    const role = (p.position_in_team || p.position || '').toUpperCase();
    const parti = String(p.name).trim().split(/\s+/);
    const corto = role === 'DEF' || role === 'D/ST'
        // ultima parola, tranne il vecchio "Washington Football Team"
        ? (/football team$/i.test(p.name) ? 'Football Team' : parti[parti.length - 1])
        : (parti.length < 2 ? p.name : parti.slice(1).join(' '));
    // Il nome sta in una scatola sua: e' quella a doversi centrare sotto la
    // foto, e numero e stato fisico le stanno accanto FUORI dal flusso.
    return `<span class="slot-nm"><span class="slot-nm-full">${lungo}</span><span class="slot-nm-m">${corto}</span></span>`;
}

function slotContent(p) {
    const role = (p.position_in_team || p.position || '').toUpperCase();
    return `<span class="slot-photo"><img src="images/fallback-player.svg" alt="" loading="lazy"
                data-headshot data-player-name="${p.name}" data-team="${p.nfl_team || ''}"
                data-pos="${role}" data-year="${currentYear}"></span>
            <span class="slot-name">${nomeCampoHTML(p, shortName(p))}</span>
            <span class="slot-pts">${pPtsHTML(p)}</span>`;
}

/**
 * Riempie le foto degli slot. Torna una promessa che si chiude quando sono
 * dipinte: chi disegna la giornata la aspetta (con un tetto) per mostrare le
 * card già complete, invece di vederle spuntare una a una.
 */
export function hydrateSlotPhotos(grid) {
    const imgs = [...grid.querySelectorAll('img[data-headshot]')];
    return Promise.all(imgs.map(async (img) => {
        // `lazy` fuori dal documento non parte mai: la giornata aspettava sempre
        // il tetto intero (2,5 s) prima di cambiare
        img.loading = 'eager';
        img.onerror = () => {
            if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg';
        };
        try {
            const url = await playerImageService.getPlayerImageUrl(
                img.dataset.playerName, img.dataset.team, img.dataset.pos, img.dataset.year);
            if (url) img.src = url;
        } catch { /* resta il fallback */ }
        await dipinta(img);
    }));
}

function renderRoster(team, side) {
    const starters = team.starters || [];

    const byPos = (pos, nth = 0) => {
        let count = 0;
        for (const p of starters) {
            const pPos = (p.position || '').toUpperCase();
            if (pPos === pos.toUpperCase() || (pos === 'FLEX' && pPos === 'W/R')) {
                if (count === nth) return p;
                count++;
            }
        }
        return null;
    };

    // Column: QB
    const qbCol =
        `<div class="formation-col col-qb">` +
        slotCard(byPos('QB', 0)) +
        `</div>`;

    // Column: RBs (behind QB, further from scrimmage)
    const rbCol =
        `<div class="formation-col col-rb">` +
        slotCard(byPos('RB', 0)) +
        slotCard(byPos('RB', 1)) +
        `</div>`;

    // Column: Line of scrimmage
    const lineCol =
        `<div class="formation-col col-line">` +
        slotCard(byPos('WR', 0)) +
        slotCard(byPos('TE', 0)) +
        olineSlot() + olineSlot() + olineSlot() + olineSlot() + olineSlot() +
        slotCard(byPos('FLEX', 0)) +
        slotCard(byPos('WR', 1)) +
        `</div>`;

    // Left team: RBs → QB → Line (faces right →)
    // Right team: Line → QB → RBs (faces left ←)
    if (side === 'left') {
        return rbCol + qbCol + lineCol;
    } else {
        return lineCol + qbCol + rbCol;
    }
}

function renderBench(team) {
    const bench = team.bench || [];
    if (!bench.length) return '';
    return bench.map(p => slotCard(p, true)).join('');
}

/** OL marker — small, transparent with dark border and X */
function olineSlot() {
    return `<div class="formation-slot oline-x">✕</div>`;
}

function slotCard(p, isBench = false) {
    if (!p) return '';
    return `<div class="formation-slot${isBench ? ' bench-slot' : ''}" ${modalAttrs(p, isBench)}>
        ${slotContent(p)}
    </div>`;
}

