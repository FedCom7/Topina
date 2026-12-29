/**
 * Night Recap — il replay accelerato delle partite di notte.
 *
 * Le partite NFL del turno primetime finiscono alle cinque del mattino ora
 * italiana: chi apre il sito la mattina trova il risultato già fatto. Questo è
 * il pezzo che glielo racconta invece di comunicarglielo — i suoi titolari in
 * campo, il tabellone NFL che avanza, i punti che salgono giocata per giocata,
 * con gli stessi effetti del Live: l'anello arancione quando la sua squadra ha
 * la palla, rosso dentro la red zone, coriandoli sul touchdown.
 *
 * ── Il sipario ──────────────────────────────────────────────────────────
 *
 * Tutta la suspense dipende dal NON vedere il risultato prima. La home lo
 * mostra nel banner, quindi il sipario si alza SUBITO e in modo sincrono, al
 * primo tocco di `boot()`, prima che qualunque sezione disegni: `alzaSipario()`
 * non fa una sola richiesta di rete. I dati arrivano dietro al sipario, e se
 * non c'è niente da rivedere il sipario si abbassa da solo.
 *
 * Il sipario è quello CONDIVISO di `ui/sipario.js`, scritto in index.html:
 * questo modulo lo tiene finché non sa se c'è un replay, e lo lascia quando
 * la scena è montata sopra (o non c'è niente). Si abbassa davvero quando lo
 * hanno lasciato anche Final Whistle e la prima pagina.
 *
 * Quando non parte nemmeno il sipario lo decide `valeTentare()` in
 * `data/night-recap.js`, che guarda solo localStorage — vedi là il perché dei
 * tre cancelli.
 *
 * ── Chi si vede ─────────────────────────────────────────────────────────
 *
 * I titolari della SQUADRA DEL CUORE (`squadraPreferita()`) che giocavano in
 * quelle partite, e nessun altro: una maglia spenta accanto a chi ha giocato
 * non racconta niente. Senza squadra del cuore scelta non si sa di chi sia il
 * replay, e non si apre niente.
 *
 * Se stanotte non giocava nessuno dei miei la partita si vede lo stesso, ma al
 * posto dei cerchi c'è l'ELENCO di chi tocca palla nelle due squadre
 * (`ui/elenco-recap.js`, lato 'elenco'). Se invece ne avevo in una partita
 * sola, l'altra è un risultato in piccolo in testa (`altreHTML`).
 *
 * Più partite di notte nella stessa nottata (giovedì + domenica + lunedì, se
 * uno non apre il sito per tre giorni) diventano CAPITOLI in fila, uno per
 * partita, ognuno col suo tabellone e i suoi giocatori.
 */

import { CURRENT_SEASON, displayName } from '../data.js?v=601';
import { TEAM_KEYS, TEAM_PALETTE } from '../data/team-config.js?v=539';
import { squadraPreferita } from '../utils/preferenze.js?v=2';
import { getWeekSchedule, getCurrentNflWeek, canonAbbr } from '../data/nfl-schedule.js?v=561';
import { fetchLeagueWeek, teamAbbrFromName } from '../data/espn-fantasy.js?v=184';
import { fetchPlays } from '../data/nfl-plays.js?v=580';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { ESPN_TEAM_IDS } from '../data/player-map.js?v=513';
import { statRingHTML } from '../ui/stat-ring.js?v=1';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { montaLivello, effettoPer, sparaEffetto, fermaEffetti } from '../ui/live-fx.js?v=38';
import { logoImg, pallaPossesso, campoHTML, tracceRecapSVG, cartello } from '../ui/field-strip.js?v=196';
import { statoPartita, SIGLE_REFERTO } from '../data/campo-partita.js?v=57';
import { raceRecapSVG, secondiGiocati } from '../ui/race-recap.js?v=3';
import {
    partiteDiNotte, eDiNotte, eFresca, costruisciSequenza, intreccia, giocateDeiMiei, eDecisiva, tempoDiGioco,
    fattoreSupplementari, segnalibro, segnaViste, segnaTentativo, valeTentare, restante, punteggioA, giornoRomano,
    ultimaNotte,
} from '../data/night-recap.js?v=71';
import {
    nomiElenco, creaElenco, aggiungiUso, comeTocchi, squadraHTML, elencoHTML, tinteSquadra, segniPartita,
} from '../ui/elenco-recap.js?v=3';
import { episodiFisici, fetchNotizie } from '../data/infortuni-partita.js?v=4';
import { ngsChartHTML, ngsLegendaHTML, ngsFasceHTML, bindNgsChart } from '../ui/ngs-chart.js?v=3';
import { tieni as tieniSipario, rilascia } from '../ui/sipario.js?v=4';
import { heroDaTuffo, tuffo } from '../ui/tuffo-lettera.js?v=6';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (n) => (+n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Stesso logo del tabellone del Live (`LOGO_NFL` in sections/live.js): la
 *  sigla basta, niente bisogno di una mappa locale. */
const logoNFL = (abbr) => `https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr || '').toLowerCase()}.png`;

/**
 * Quanto dura il replay: due minuti per i sessanta minuti regolamentari.
 *
 * È il tempo di TUTTO il replay, non di una partita: le gare della notte
 * scorrono insieme sullo stesso cronometro, quindi due partite non lo
 * raddoppiano — si dividono questo spazio. I supplementari lo allungano in
 * proporzione (`fattoreSupplementari`).
 */
const BUDGET_TOTALE = 120000;

let attivo = null;        // lo stato della riproduzione in corso
let overlay = null;       // la scena (o il caricamento del banco di prova)
let sipario = false;      // si tiene il sipario d'apertura condiviso

/* ============================================================
   1. IL SIPARIO — sincrono, prima che disegni qualunque cosa
   ============================================================ */

/**
 * Alza il sipario se vale la pena andare a vedere. Ritorna `true` se il
 * sipario è su: solo in quel caso ha senso chiamare `risolviNightRecap()`.
 *
 * Deve restare SINCRONA e senza rete: viene chiamata da `boot()` prima di
 * `navigate()`, e un solo `await` qui dentro basterebbe a far disegnare la
 * home col punteggio sotto il naso.
 */
export function alzaSipario() {
    if (sipario || overlay) return true;
    if (!squadraPreferita()) return false;
    if (!valeTentare()) return false;
    /* Il sipario e' quello condiviso (ui/sipario.js), non un `.nr-overlay`:
       la scena si monta solo se c'e' un replay, sopra di lui, e soltanto
       dopo lo si lascia. */
    sipario = tieniSipario('nr', { crea: true });
    return sipario;
}

/** Lascia il sipario condiviso, se lo si teneva. */
function lasciaSipario() {
    if (!sipario) return;
    sipario = false;
    rilascia('nr');
}

/**
 * Monta l'overlay della scena, senza chiedersi se sia il caso.
 *
 * Nel sito non fa piu' da sipario: quello e' condiviso (`ui/sipario.js`) e
 * questo overlay nasce solo quando un replay c'e', in `riproduci()`. Il
 * caricamento qui dentro lo vede soltanto il banco di prova
 * (`anteprimaCaricamento`). Le note che seguono valgono per lui.
 *
 * Niente "Last night", niente Skip: finché non si sa se c'è un replay,
 * annunciarne uno (o dare un pulsante per saltarlo) prometteva qualcosa che
 * spesso non arrivava — se stanotte non c'era nessun titolare in campo, il
 * sipario si alzava, parlava, e rientrava in silenzio nel sito.
 *
 * Il markup è lo STESSO `.loading-state` che la home mostra già mentre
 * aspetta Firebase (vedi `#home-showcase` in index.html): a schermo questo
 * non è "il sipario del Night Recap", è il caricamento del sito, punto. Chi
 * apre il sito vede il solito spinner; poi o parte il replay, o il sipario
 * sparisce e sotto c'era la home — mai un indizio di cosa stesse per
 * succedere. `startLoadingArt()` lo dipinge da solo: osserva il DOM e
 * riempie ogni `.spinner` che compare, questo incluso.
 *
 * Staccato dai cancelli perché il banco di prova (`preview-night-recap.html`)
 * deve poter aprire la scena a comando: lì non c'è nessun risultato da
 * proteggere, e aspettare un martedì mattina per guardare un'animazione non è
 * un modo di lavorare.
 */
function montaOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'nr-overlay nr-overlay--sipario';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Loading');
    overlay.innerHTML = `
    <div class="loading-state">
        <div class="spinner"></div>
        <p>Loading...</p>
    </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('nr-open');
}

/** Abbassa il sipario e sgombra. `segna` = marca le partite come viste. */
function chiudi({ segna = [], prossimaFine = 0 } = {}) {
    removeEventListener('resize', adattaDensita);
    if (attivo) { attivo.spento = true; clearTimeout(attivo.timer); attivo = null; }
    fermaEffetti();
    if (segna.length) segnaViste(segna, prossimaFine);
    lasciaSipario();
    const el = overlay;
    overlay = null;
    document.body.classList.remove('nr-open');
    if (!el) return;
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' })
        .onfinish = () => el.remove();
}

/* ============================================================
   2. I DATI — cosa c'è da rivedere
   ============================================================ */

/**
 * Le partite di notte non ancora riviste, coi miei titolari che ci giocavano.
 *
 * Si guardano DUE settimane, quella corrente e la precedente: aprendo il
 * martedì mattina dopo il Monday Night, ESPN può essere già passato alla week
 * dopo, e cercando solo in quella la partita di stanotte non esisterebbe.
 *
 * Ritorna anche `prossimaFine`: il momento in cui finisce la prossima partita
 * di notte ancora da giocare. È quello che il giorno dopo evita il sipario a
 * vuoto (vedi `valeTentare`).
 */
async function raccogli() {
    const chiave = squadraPreferita();
    if (!chiave) return null;

    const cur = await getCurrentNflWeek();
    if (!cur) return null;
    /*
     * Tre settimane, e ognuna per un motivo suo:
     *
     *   w-1  aprendo il martedi' mattina dopo il Monday Night, ESPN puo' essere
     *        gia' passato alla week dopo: cercando solo in quella, la partita
     *        di stanotte non esisterebbe;
     *   w    il caso normale;
     *   w+1  non per il replay — una settimana futura non ha partite concluse —
     *        ma per sapere QUANDO finisce la prossima partita di notte. Il
     *        mercoledi' la prossima e' il giovedi' della settimana dopo, e
     *        senza guardare là il cancello 3 non saprebbe cosa aspettare.
     */
    const settimane = [cur.week - 1, cur.week, cur.week + 1].filter(w => w >= 1 && w <= 18);
    const visti = new Set(segnalibro().visti);

    let prossimaFine = 0;
    const capitoli = [];

    for (const w of settimane) {
        const schedule = await getWeekSchedule(CURRENT_SEASON, w);
        if (!schedule) continue;

        /*
         * La prossima partita DI NOTTE ancora da giocare.
         *
         * Solo di notte, ed e' il punto: prendendo la prossima partita
         * qualunque, il venerdi' mattina `prossimaFine` sarebbe la domenica
         * pomeriggio, il cancello 3 si chiuderebbe fino a lì, e il replay del
         * Thursday Night non lo si sarebbe visto mai.
         */
        for (const g of schedule.values()) {
            if (!g?.eventId || g.state === 'post' || !g.end || !eDiNotte(g.start)) continue;
            // Oltre la fine stimata ma ancora in campo: si riprova fra un quarto
            // d'ora, o il replay di stanotte resterebbe senza un appuntamento.
            const fine = g.state === 'in' ? Math.max(g.end.getTime(), Date.now() + 15 * 60e3) : g.end.getTime();
            if (fine > Date.now() && (!prossimaFine || fine < prossimaFine)) prossimaFine = fine;
        }

        /*
         * Le partite di notte mai viste, e ancora fresche.
         *
         * Le scadute (`stantie`) non si mostrano ma si segnano come viste: e'
         * il caso di un browser nuovo, dove il segnalibro e' vuoto e quindi
         * TUTTO risulta mai visto. Senza questo ramo si accumulerebbero e
         * ogni giorno il replay ripartirebbe da una partita di due settimane
         * fa; segnandole si chiude il conto una volta sola e in silenzio.
         */
        const mai = partiteDiNotte(schedule).filter(p => !visti.has(p.eventId));
        // Fra le fresche, solo l'ultima notte: le altre sono arretrato.
        const { ultime: notturne, vecchie } = ultimaNotte(mai.filter(p => eFresca(p.end)));
        const stantie = [...mai.filter(p => !eFresca(p.end)), ...vecchie];
        if (stantie.length) segnaViste(stantie.map(p => p.eventId));
        if (!notturne.length) continue;

        // Le formazioni di QUELLA settimana. Il tabellone già caricato le dice
        // anche se la partita è cominciata, quindi si passa quello.
        let lega;
        try {
            lega = await fetchLeagueWeek(CURRENT_SEASON, w, schedule);
        } catch (e) {
            console.warn('[night-recap] formazioni non disponibili:', e.message);
            continue;
        }
        if (!lega?.drafted) continue;   // rose segnaposto: non sono di nessuno

        // Senza sfida (settimana finita, bye) resta la partita con l'elenco.
        const mia = squadraMia(lega.matchups, chiave);

        /*
         * Di chi è il replay.
         *
         * Se stanotte giocava qualcuno dei miei, è il mio — come sempre. Se no,
         * e la sfida si decideva stanotte (`eDecisiva`: dopo, nessuno dei
         * nostri ha più da giocare), è il replay dell'AVVERSARIO: i suoi
         * titolari in campo, la scena nel suo colore, e in fondo il margine
         * fra i due totali. In tutti gli altri casi si vedono le partite della
         * notte con l'elenco delle due squadre, e i titolari dell'avversario,
         * se ce ne sono, segnati nel suo colore.
         *
         * Nella notte decisiva il margine compare anche nel replay normale.
         * I punti dell'avversario nelle partite di stanotte salgono comunque
         * insieme ai miei (`rivali`), senza card: servono alla race, che
         * mostra i due totali in ogni replay.
         */
        const decisiva = !!mia && eDecisiva(mia.team, mia.opp);
        const suoi = (partita) => (mia?.opp?.starters || []).filter(p => giocaIn(p, partita));
        const con = (chi) => notturne.map(partita => ({ partita, titolari: chi(partita) })).filter(c => c.titolari.length);
        const miei = con(partita => (mia?.team.starters || []).filter(p => giocaIn(p, partita)));
        const suoiCap = !miei.length && decisiva ? con(suoi) : [];
        const lato = miei.length ? 'mio' : suoiCap.length ? 'suo' : 'elenco';
        const scelti = lato === 'mio' ? miei : lato === 'suo' ? suoiCap
            : notturne.map(partita => ({ partita, titolari: [] }));
        // Le partite che non vanno in scena contano comunque come viste
        // (`saltate`), o domani tornerebbero con l'elenco. Di quelle della
        // STESSA notte si vede anche il risultato, in piccolo in testa.
        const saltate = notturne.filter(p => !scelti.some(c => c.partita === p));
        const altre = saltate.filter(p => scelti.some(c => giornoRomano(c.partita.start) === giornoRomano(p.start)));
        for (const c of scelti) {
            capitoli.push({
                ...c, week: w, mia, notturne, altre, saltate, lato, decisiva,
                rivali: lato === 'suo' ? [] : suoi(c.partita),
            });
        }
    }

    // Due settimane con due modi diversi nella stessa apertura non si
    // mescolano: vince il replay dei miei, poi quello dell'avversario, poi
    // l'elenco. Gli altri restano "visti".
    const vince = ['mio', 'suo', 'elenco'].find(l => capitoli.some(c => c.lato === l));
    const scartati = capitoli.filter(c => c.lato !== vince);
    for (const c of scartati) capitoli.splice(capitoli.indexOf(c), 1);

    if (!capitoli.length) return { capitoli: [], prossimaFine };

    // Le partite in ordine di gioco: la nottata si racconta come è andata.
    capitoli.sort((a, b) => a.partita.start - b.partita.start);

    // Le giocate prima di tutto: il budget dipende da quanto sono durate le
    // partite, e non si sa finché non si sono lette.
    // Insieme partono le notizie dei titolari in scena: dicono chi è stato dato
    // questionable o out durante la partita (vedi data/infortuni-partita.js).
    const inScena = [...new Map(capitoli.flatMap(c => c.titolari).map(p => [p.name, p])).values()];
    const [notizie] = await Promise.all([
        Promise.all(inScena.map(async p => [p.name, await fetchNotizie(p.espn_id)])).then(v => new Map(v)),
        ...capitoli.map(async cap => {
            cap.giocate = await fetchPlays(cap.partita.eventId, { all: true });
            if (cap.lato === 'elenco') cap.nomi = await nomiElenco(cap.giocate);
        }),
        ...[...new Set(capitoli.flatMap(c => c.altre))].map(async p => {
            p.giocate = await fetchPlays(p.eventId, { all: true });
        }),
    ]);

    /*
     * Il budget.
     *
     * I 120 secondi sono il tempo per coprire i 60 minuti di gioco, non il
     * tempo di una partita: le gare della notte scorrono INSIEME sullo stesso
     * cronometro (vedi `intreccia`), quindi due partite non raddoppiano la
     * durata — si dividono lo stesso spazio, e ogni passo dura la metà.
     *
     * I supplementari invece allungano: sono tempo di gioco in più, e
     * schiacciarli nello stesso spazio vorrebbe dire correre di più proprio
     * nel finale che uno vuole vedere. Dieci minuti di overtime valgono
     * 4200/3600, cioè venti secondi sui centoventi.
     */
    const fattore = fattoreSupplementari(capitoli.map(c => c.giocate));
    const budget = Math.floor((BUDGET_TOTALE * fattore) / capitoli.length);

    for (const cap of capitoli) {
        const chiE = agganciatore(cap.titolari);
        const { perGiocata, lista } = episodiFisici({
            giocate: cap.giocate, titolari: cap.titolari, chiE, notizie,
        });
        cap.episodi = lista;
        cap.sequenza = costruisciSequenza({
            giocate: cap.giocate,
            titolari: cap.titolari,
            chiE,
            siglaDi: siglaDaTeamId,
            budget,
            // Ogni azione della partita è un passo: si vede tutta la gara
            // scorrere, non solo i momenti dei miei.
            comprimiGiocate: false,
            rivali: cap.rivali?.length ? { titolari: cap.rivali, chiE: agganciatore(cap.rivali) } : null,
            fisici: perGiocata,
            elenco: cap.lato === 'elenco',
        });
        // Le stesse giocate, nella forma che serve al campo del riassunto.
        cap.giocateGrafico = giocateDeiMiei(cap.giocate, chiE);
    }

    // Un capitolo senza nemmeno un passo non ha niente da mostrare: capita se
    // ESPN non dà il play-by-play di quella partita. Resta comunque "visto",
    // altrimenti il sipario si rialzerebbe domani per la stessa gara.
    const buoni = capitoli.filter(c => c.sequenza?.passi?.length);
    return {
        capitoli: buoni,
        vuoti: [...capitoli.filter(c => !buoni.includes(c)), ...scartati],
        prossimaFine,
    };
}

/** La sfida in cui gioca la squadra del cuore, dal suo punto di vista. */
function squadraMia(matchups, chiave) {
    for (const m of matchups) {
        for (const [lato, altro] of [['team1', 'team2'], ['team2', 'team1']]) {
            const t = m[lato];
            if (t && TEAM_KEYS[displayName(t.name)] === chiave) {
                return { team: t, opp: m[altro] || null };
            }
        }
    }
    return null;
}

/** id squadra ESPN → sigla, per sapere chi ha la palla in una giocata. */
let _perId = null;
function siglaDaTeamId(id) {
    if (!id) return '';
    if (!_perId) _perId = new Map(Object.entries(ESPN_TEAM_IDS).map(([ab, i]) => [String(i), ab]));
    return _perId.get(String(id)) || '';
}

/**
 * Da un contributo di `scorePlay` al mio titolare, o null.
 *
 * L'id ESPN è l'UNICA strada, e basta: il feed della lega e il play-by-play
 * usano lo stesso id atleta (vedi `espn_id` in espn-fantasy.js), quindi
 * l'agganciamento è esatto e prende anche i rookie — cosa che `PLAYER_ID_MAP`,
 * generata da dati vecchi, non fa.
 *
 * Non c'è nessun ripiego sul nome, e non è una dimenticanza: un contributo di
 * `scorePlay` porta l'id, non il nome, quindi per confrontare i nomi bisognerebbe
 * prima risolvere ogni id con una richiesta a testa (`resolveAthlete`). Non
 * serve: si arriva qui solo con `drafted` vero, cioè con le rose vere di ESPN,
 * dove `espn_id` c'è sempre. Le rose composte dalle scelte del draft non hanno
 * l'id — ed è il motivo per cui `raccogli()` esce prima se la lega non ha
 * draftato, invece di mostrare un replay con dei totali a zero.
 *
 * Le difese non hanno un id atleta: si riconoscono dalla squadra NFL che stava
 * difendendo in quella giocata.
 */
function agganciatore(titolari) {
    const perId = new Map();
    const perDifesa = new Map();
    for (const p of titolari) {
        const pos = (p.position_in_team || p.position || '').toUpperCase();
        if (pos === 'DEF' || pos === 'D/ST') {
            const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name) || '';
            const id = ESPN_TEAM_IDS[ab];
            if (id) perDifesa.set(String(id), p);
            continue;
        }
        if (p.espn_id) perId.set(String(p.espn_id), p);
    }
    return (c) => {
        if (c.defTeamId) return perDifesa.get(String(c.defTeamId)) || null;
        return perId.get(String(c.espnId)) || null;
    };
}

/* ============================================================
   3. LA SCENA
   ============================================================ */

/** Risolve i dati dietro al sipario e, se c'è qualcosa, riproduce. */
export async function risolviNightRecap() {
    if (!sipario) return;
    let esito = null;
    try {
        esito = await raccogli();
    } catch (e) {
        console.warn('[night-recap] niente replay:', e.message);
    }
    /*
     * Il tentativo di oggi è speso comunque, anche se la risoluzione è andata
     * storta: senza questo, un'API che non risponde farebbe rialzare il
     * sipario a ogni ricarica della pagina per tutta la giornata.
     *
     * `prossimaFine` invece si registra SOLO se non c'è niente da rivedere. Se
     * un replay c'è, lo registrerà `segnaViste` quando il replay sarà finito:
     * scrivendolo adesso, chi chiude la pagina a metà troverebbe il cancello 3
     * chiuso fino alla prossima partita di notte, e quel replay se lo sarebbe
     * perso in silenzio.
     *
     * Se ESPN non ha risposto (`esito` nullo) non si sa se un replay c'era: si
     * riprova fra mezz'ora invece che domani.
     */
    const niente = !esito?.capitoli?.length;
    segnaTentativo(!esito ? Date.now() + 30 * 60e3 : niente ? (esito.prossimaFine || 0) : 0);

    if (!sipario) return;                        // già chiuso a mano nel frattempo
    if (niente) {
        chiudi({ segna: (esito?.vuoti || []).flatMap(c => [c.partita, ...(c.saltate || [])]).map(p => p.eventId) });
        return;
    }
    riproduci(esito.capitoli,
        [...new Set([...esito.capitoli, ...(esito.vuoti || [])]
            .flatMap(c => [c.partita, ...(c.saltate || [])]).map(p => p.eventId))],
        esito.prossimaFine || 0);
}

/**
 * I due totali della sfida durante il replay. Servono alla race in ogni
 * replay; il MARGINE nel piede invece si mostra solo se stanotte la sfida si
 * decideva (`margine`, da `decisiva`) — le altre notti il piede resta quello
 * di sempre.
 *
 * Ogni lato parte dal suo totale di giornata MENO i punti che il replay sta
 * per rimettere — cioè da quanto aveva prima di stanotte — e ci torna sopra
 * giocata per giocata. Alla fine, assestamento compreso, i due numeri sono i
 * totali ufficiali.
 */
function sfidaDi(capitoli) {
    const c0 = capitoli[0];
    if (!c0?.mia?.opp) return null;
    const { mia, lato } = c0;
    const somma = (lista) => lista.reduce((s, p) => s + (Number.parseFloat(p.fantasy_points) || 0), 0);
    const inScena = capitoli.flatMap(c => c.titolari);
    const contati = capitoli.flatMap(c => c.rivali || []);
    // Nell'elenco i titolari in scena non ci sono: i suoi si contano e basta.
    const [mieiStanotte, suoiStanotte] = lato === 'suo' ? [[], inScena] : [inScena, contati];
    const chiaveSua = TEAM_KEYS[displayName(mia.opp.name)];
    return {
        lato,
        margine: lato !== 'elenco' && capitoli.every(c => c.decisiva),
        rivaliCorr: 0,
        mio: {
            nome: displayName(mia.team.name),
            base: (Number.parseFloat(mia.team.score) || 0) - somma(mieiStanotte),
            gioca: mieiStanotte.length > 0,
            tinta: TEAM_PALETTE[squadraPreferita()]?.bright || '#fff',
        },
        suo: {
            nome: displayName(mia.opp.name),
            base: (Number.parseFloat(mia.opp.score) || 0) - somma(suoiStanotte),
            gioca: suoiStanotte.length > 0,
            tinta: TEAM_PALETTE[chiaveSua]?.bright || '#f5f0e8',
        },
    };
}

/**
 * I titoli che compaiono dentro la lettera (vedi `riproduci`): che notte era,
 * quali partite, quanti titolari ci giocavano. MAI il punteggio — tutta la
 * suspense del replay sta nel non saperlo ancora.
 */
export function titoliTuffo(capitoli) {
    const c0 = capitoli[0];
    const giorno = c0?.partita?.start
        ? new Date(c0.partita.start).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' })
        : '';
    const suo = c0?.lato === 'suo';
    const elenco = c0?.lato === 'elenco';
    return {
        kicker: `Night Recap${c0?.week ? ` · Week ${c0.week}` : ''}`,
        titolo: giorno ? `${giorno} Night` : 'Last night',
        righe: capitoli.map(c => {
            const n = c.titolari?.length || 0;
            const partita = `<span><b>${esc(c.partita.away)}</b> at <b>${esc(c.partita.home)}</b></span>`;
            return elenco ? partita : `${partita}<small>${n} ${suo ? 'opponent' : 'of your'} starter${n === 1 ? '' : 's'}</small>`;
        }),
        piede: suo ? 'Opponent watch' : elenco ? 'The whole game, play by play' : 'Every play of yours, again',
    };
}

/**
 * Il replay dall'inizio: un capitolo per partita.
 *
 * Se sotto c'e' la home che carica (lo scheletro, con l'hero a contorno), al
 * replay ci si arriva ENTRANDO nella scritta LEAGUE (js/ui/tuffo-lettera.js):
 * lo schermo diventa del suo colore, compaiono i titoli, e il colore si apre
 * sulla scena montata intanto sotto. Su ogni altra pagina, o con le
 * animazioni ridotte, il replay parte come sempre. Il sipario resta tenuto
 * per tutto il tuffo: sotto, la home non si scopre.
 */
function riproduci(capitoli, daSegnare, prossimaFine = 0, opz = {}) {
    const hero = opz.manuale || opz.senzaTuffo ? null : heroDaTuffo();
    if (!hero) return riproduciOra(capitoli, daSegnare, prossimaFine, opz);
    tuffo(hero, titoliTuffo(capitoli))
        .then((t) => { riproduciOra(capitoli, daSegnare, prossimaFine, opz); t.esci(); })
        .catch((e) => { console.warn('[night-recap] tuffo:', e?.message || e); riproduciOra(capitoli, daSegnare, prossimaFine, opz); });
}

function riproduciOra(capitoli, daSegnare, prossimaFine = 0, opz = {}) {
    /*
     * Le partite della notte si vedono INSIEME, non una dopo l'altra: un
     * pannello per gara, impilati, e una linea del tempo sola che le fa
     * camminare allo stesso passo (`intreccia` in data/night-recap.js).
     */
    const linea = intreccia(capitoli.map(c => c.sequenza));
    attivo = {
        capitoli, daSegnare, prossimaFine, linea,
        passo: 0, trascorso: 0, durata: linea.durata,
        spento: false, timer: null,
        manuale: !!opz.manuale, onPasso: opz.onPasso || null,
        sfida: sfidaDi(capitoli),
        // Il campo al posto della frase di ESPN. È il predefinito; il banco di
        // prova può spegnerlo (`anteprimaRecap(…, { campo: false })`) per
        // confrontarlo col vecchio testo.
        campo: opz.campo ?? true,
    };

    // La scena nasce qui, sopra il sipario condiviso; il banco di prova la
    // porta gia' montata.
    if (!overlay) montaOverlay();
    overlay.classList.remove('nr-overlay--sipario');
    /* Il replay dell'avversario si riconosce prima di leggere una parola: la
       scena prende il SUO colore. Il rosso resta al margine quando sono
       sotto, così non significa due cose. */
    const rivale = attivo.sfida?.lato === 'suo';
    overlay.classList.toggle('nr-overlay--rivale', rivale);
    if (rivale) overlay.style.setProperty('--nr-rivale', attivo.sfida.suo.tinta);
    overlay.innerHTML = scenaHTML(capitoli);
    overlay.querySelector('.nr-show')?.classList.toggle('nr-show--campo', attivo.campo);
    /* La race parte dai totali di prima di stanotte e la scala la fissano i
       totali ufficiali, che si sanno già: vedi `raceRecapSVG`. */
    const sf = attivo.sfida;
    attivo.race = sf && sf.lato !== 'elenco' ? {
        ora: 0,
        durata: Math.max(...capitoli.map(c => tempoDiGioco(c.giocate || []))),
        lati: [
            { nome: sf.mio.nome, tinta: sf.mio.tinta, base: sf.mio.base, punti: [],
                finale: Number.parseFloat(capitoli[0].mia.team.score) || sf.mio.base },
            { nome: sf.suo.nome, tinta: sf.suo.tinta, base: sf.suo.base, punti: [],
                finale: Number.parseFloat(capitoli[0].mia.opp.score) || sf.suo.base },
        ],
    } : null;
    if (attivo.race) overlay.querySelector('[data-nr-race]').innerHTML = raceRecapSVG(attivo.race);
    overlay.querySelector('.nr-skip')?.addEventListener('click', () => fine());
    overlay.querySelector('.nr-palco')?.addEventListener('click', () => pausa());
    document.addEventListener('keydown', tasti);

    /* L'ultimo passo di ciascuna partita nella linea intrecciata: serve a
       sapere quando quel pannello ha finito e va messo su FINAL mentre
       l'altro sta ancora giocando. */
    capitoli.forEach((c, i) => {
        c.ultimoPasso = linea.passi.reduce((u, p, k) => (p.gioco === i ? k : u), -1);
    });
    capitoli.forEach((c, i) => preparaPannello(c, i));
    /*
     * La densità si misura più volte, non una.
     *
     * Al montaggio i pannelli sono ancora vuoti: le foto non sono arrivate e
     * gli anelli non hanno testo, quindi il palco non sborda e la misura dice
     * "ci stanno". Poi il contenuto cresce e la terza partita finisce sotto il
     * bordo — visto: 34px di troppo con tre gare, e nessuna riga compatta
     * perché al momento del controllo non servivano ancora.
     */
    rimisuraDensita();
    addEventListener('resize', adattaDensita);
    // La scena copre gia' tutto: il sipario sotto si puo' lasciare (se Final
    // Whistle lo tiene ancora resta su, e quando questa si chiude c'e' lui).
    lasciaSipario();
    avanza();
}

function tasti(e) {
    if (!attivo) return;
    if (e.key === 'Escape') fine();
    if (e.key === ' ') { e.preventDefault(); pausa(); }
}

/** A replay finito (o saltato) si va alla home, col risultato ormai noto. */
function fine() {
    const segna = attivo?.daSegnare || [];
    const prossimaFine = attivo?.prossimaFine || 0;
    document.removeEventListener('keydown', tasti);
    chiudi({ segna, prossimaFine });
}

function pausa() {
    if (!attivo) return;
    attivo.inPausa = !attivo.inPausa;
    overlay?.classList.toggle('nr-pausa', attivo.inPausa);
    if (!attivo.inPausa) avanza();
    else clearTimeout(attivo.timer);
}

function scenaHTML(capitoli) {
    return `
    <div class="nr-show nr-show--${capitoli.length}">
        <header class="nr-head">
            <span class="nr-chapter" data-nr-chapter></span>
            ${altreHTML(capitoli[0]?.altre || [])}
            <button type="button" class="nr-skip">Skip</button>
        </header>
        <div class="nr-palco">
            ${capitoli.map((c, i) => `
            <section class="nr-game${c.lato === 'elenco' ? ' nr-game--elenco' : ''}" data-nr-game="${i}">
                <div class="nr-board" data-nr-board></div>
                <div class="nr-stage live-stage" data-nr-stage>
                    <div class="nr-players" data-nr-players></div>
                </div>
                <div class="nr-campo" data-nr-campo></div>
                <p class="nr-play" data-nr-play></p>
            </section>`).join('')}
        </div>
        <footer class="nr-foot">
            <div class="nr-race" data-nr-race></div>
            <div class="nr-total" data-nr-total></div>
            ${lineaHTML()}
        </footer>
    </div>`;
}

/**
 * Il risultato delle altre partite della notte, in piccolo accanto a Skip:
 * quelle in cui non ho nessuno mentre ne ho in un'altra. Cammina col replay.
 */
function altreHTML(altre) {
    if (!altre.length) return '';
    return `<div class="nr-altre">${altre.map((p, i) => `
        <span class="nr-altra" data-nr-altra="${i}">
            ${logoImg({ logo: logoNFL(p.away), abbr: p.away })}<b data-a>0</b>
            <b data-h>0</b>${logoImg({ logo: logoNFL(p.home), abbr: p.home })}
            <i data-f></i>
        </span>`).join('')}</div>`;
}

/** Porta quei risultati al momento di gioco del passo; `null` = a fine partita. */
function aggiornaAltre(passo) {
    const altre = attivo.capitoli[0]?.altre || [];
    altre.forEach((p, i) => {
        const el = overlay?.querySelector(`[data-nr-altra="${i}"]`);
        if (!el) return;
        p.ordinate ||= [...(p.giocate || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0));
        const t = passo && passo.kind !== 'assesta'
            ? restante({ period: passo.periodo, clock: passo.clock }) : -Infinity;
        if (t == null) return;
        // Senza play-by-play resta il risultato finale, e solo alla fine.
        const s = p.ordinate.length ? punteggioA(p.ordinate, t)
            : { away: t === -Infinity ? p.awayScore : 0, home: t === -Infinity ? p.homeScore : 0, finita: t === -Infinity };
        for (const [sel, v] of [['[data-a]', s.away], ['[data-h]', s.home]]) {
            const b = el.querySelector(sel);
            if (b.textContent === String(v)) continue;
            b.textContent = String(v);
            if (v && !ridotto()) b.animate([{ color: '#fbbf24', scale: 1.5 }, { scale: 1 }], { duration: 900, easing: 'ease-out' });
        }
        el.querySelector('[data-f]').textContent = s.finita ? 'F' : '';
    });
}

/**
 * La linea del TEMPO DI GARA, con le tacche dei quarti.
 *
 * Prima era una barra di avanzamento e basta: un rettangolo che si riempiva
 * sotto il nome della squadra, senza dire di cosa. Adesso dice a che punto
 * della partita si è — che è l'informazione che uno cerca guardando lì — e i
 * quattro quarti la rendono leggibile senza etichetta.
 */
function lineaHTML() {
    return `
    <div class="nr-linea" aria-hidden="true">
        ${[1, 2, 3, 4].map(q => `<span class="nr-q"><i>Q${q}</i></span>`).join('')}
        <span class="nr-linea-fatta" data-nr-linea></span>
        <span class="nr-linea-ora" data-nr-ora></span>
    </div>`;
}

/**
 * Prepara il pannello di UNA partita: intestazione, tabellone, giocatori.
 *
 * Non fa partire niente — con più partite in contemporanea il motore è uno
 * solo e vive fuori di qui (`avanza`). Questo disegna e basta.
 */
function preparaPannello(cap, i) {
    if (!overlay) return;
    const { partita, titolari, week } = cap;

    // Il pannello riparte da zero: i punti li rimette il replay, giocata per
    // giocata. Il totale ufficiale non si scrive mai a schermo prima del tempo.
    cap.correnti = new Map(titolari.map(p => [p.name, 0]));
    cap.statistiche = new Map(titolari.map(p => [p.name, {}]));
    cap.finita = false;
    cap.timeout = { away: 3, home: 3 };
    cap.fuori = new Set();   // chi in questo momento non è in campo per infortunio

    const pan = pannello(i);
    const via = getTeamIdentity(partita.away), casa = getTeamIdentity(partita.home);
    const q = (sel) => pan.querySelector(sel);
    const segni = segniPartita(via, casa);

    /*
     * Lo stesso scorebug di "Inside the game" nel Live (`fieldStripHTML` in
     * field-strip.js): loghi, pallone del possesso, down & distance. Preso
     * in prestito solo il VESTITO (classi `.fst-*`, `logoImg`,
     * `pallaPossesso`) — l'aggiornamento resta quello di sempre, cronometro
     * che scorre e punti che salgono, sugli stessi `data-nr-*` di prima.
     * Non si può chiamare `fieldStripHTML` così com'è: quella si ridisegna
     * di netto a ogni aggiornamento (va bene al Live, che aggiorna ogni
     * 30s), e qui perderebbe esattamente le due animazioni per cui questo
     * tabellone esiste.
     *
     * `.nr-bug-side`/`.nr-bug-side--r` raggruppano squadra e punteggio in UN
     * solo figlio per lato: la griglia del tabellone è 1fr/auto/1fr, e i due
     * lati prendono una frazione FISSA della larghezza, non quella del loro
     * contenuto. Senza questo, loghi e punteggi scorrevano a ogni giocata —
     * il centro (`.fst-dd`) cambia lunghezza ad ogni down & distance diverso
     * ("1st & 10" contro "2nd & 1 · ATL 5"), e un layout centrato sul
     * contenuto si ricentra da capo ogni volta che quel testo cambia.
     */
    q('[data-nr-board]').innerHTML = `
        <div class="fst-bug" style="--nr-fb-away:${via?.color || '#555'};--nr-fb-home:${casa?.color || '#555'};--nr-seg-away:${segni[0]};--nr-seg-home:${segni[1]}">
            <div class="nr-bug-side">
                <div class="fst-lato" data-nr-lato="${esc(partita.away)}">
                    ${logoImg({ logo: logoNFL(partita.away), abbr: partita.away })}
                    <span class="fst-abbr">${esc(partita.away)}</span>
                    ${pallaPossesso()}
                </div>
                <div class="fst-col"><span class="fst-score" data-nr-away>0</span>${timeoutHTML('away')}</div>
            </div>
            <div class="fst-mid">
                <span class="fst-dd" data-nr-dd></span>
                <span class="fst-quando nr-clock" data-nr-clock></span>
                <div class="nr-fieldbar" data-nr-fieldbar>
                    <span class="nr-fieldbar-label" data-nr-fieldbar-label></span>
                    <div class="nr-fieldbar-track">
                        <div class="nr-fieldbar-tick" data-nr-fieldbar-tick></div>
                    </div>
                </div>
            </div>
            <div class="nr-bug-side nr-bug-side--r">
                <div class="fst-col"><span class="fst-score" data-nr-home>0</span>${timeoutHTML('home')}</div>
                <div class="fst-lato fst-lato--r" data-nr-lato="${esc(partita.home)}">
                    ${logoImg({ logo: logoNFL(partita.home), abbr: partita.home })}
                    <span class="fst-abbr">${esc(partita.home)}</span>
                    ${pallaPossesso()}
                </div>
            </div>
        </div>`;

    if (cap.lato === 'elenco') {
        cap.elenco = creaElenco([partita.away, partita.home], cap.nomi || new Map(), (cap.rivali || []).map(p => p.espn_id));
        q('[data-nr-players]').innerHTML = elencoHTML(cap.elenco, segni);
        const opp = attivo.sfida?.suo;
        if (opp) overlay.style.setProperty('--nr-rivale', opp.tinta);
    } else {
        q('[data-nr-players]').innerHTML = titolari.map(cardHTML).join('');
    }

    /*
     * Il campo della giocata, se acceso: erba, end zone e loghi si disegnano
     * UNA volta qui, e a ogni passo cambiano solo le tracce dentro
     * `[data-nr-tracce]` — ridisegnare tutto più volte al secondo faceva
     * lampeggiare i loghi. Lo stato di ogni passo lo calcola `statoPartita`,
     * la stessa del Live: drive, giocate fin lì, possesso.
     */
    if (attivo.campo) {
        const squadra = (abbr, id) => ({
            abbr, logo: logoNFL(abbr), color: id?.color || '', color2: id?.color2 || '',
        });
        cap.campoSquadre = { away: squadra(partita.away, via), home: squadra(partita.home, casa) };
        cap.ordinate = [...(cap.giocate || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0));
        cap.indiceDi = new Map(cap.ordinate.map((g, k) => [String(g.id), k]));
        q('[data-nr-campo]').innerHTML = campoHTML(
            { ...cap.campoSquadre, statico: false }, '<g data-nr-tracce></g>');
        /* Il riquadro del Live tiene 80 unità di cielo sopra la parabola più
           alta, per lo scorebug che lì gli sta sopra. Qui sopra ci sono i
           giocatori: il cielo vuoto rimpiccioliva il campo e basta. Il
           disegno non si taglia comunque (`overflow: visible`). */
        q('[data-nr-campo] .fst-campo')?.setAttribute('viewBox', '0 80 1000 240');
    }

    // L'intestazione è una sola per tutto il replay: con più partite dice la
    // settimana, non i nomi delle squadre — quelli stanno già nei tabelloni.
    const testa = overlay.querySelector('[data-nr-chapter]');
    const sfida = attivo.sfida;
    if (testa && i === 0) {
        testa.textContent = sfida?.lato === 'suo'
            ? `Opponent watch · ${sfida.suo.nome} · Week ${week}`
            : attivo.capitoli.length > 1
                ? `Week ${week} · ${attivo.capitoli.length} night games`
                : `Week ${week} · ${via?.name || partita.away} at ${casa?.name || partita.home}`;
    }
    if (i === 0) {
        const tinta = TEAM_PALETTE[squadraPreferita()]?.bright || '#fff';
        const piede = overlay.querySelector('[data-nr-total]');
        const margine = sfida?.margine ? sfida : null;
        piede.classList.toggle('nr-total--sfida', !!margine);
        if (cap.lato === 'elenco') {
            // Si conta solo l'avversario, se stanotte ha qualcuno: il mio
            // totale non si muoverebbe.
            piede.innerHTML = sfida?.suo.gioca
                ? `<span class="nr-team">${esc(sfida.suo.nome)}<span class="nr-team-notte">opponent tonight</span></span>`
                + `<b class="nr-pts" style="color:${sfida.suo.tinta}"><span class="pts-val">0.0</span></b>` : '';
        } else piede.innerHTML = margine ? margineHTML(margine)
            : `<span class="nr-team">${esc(displayName(cap.mia.team.name))}<span class="nr-team-notte">tonight</span></span>`
            + `<b class="nr-pts" style="color:${tinta}"><span class="pts-val">0.0</span></b>`;
        if (margine) contaMargine(piede.querySelector('[data-nr-diff]'), sfida.mio.base - sfida.suo.base, 0);
        attivo.clockSec = null;
        attivo.clockPeriodo = null;
    }

    idrataFoto(pan);
}

/* ============================================================
   LA SCHERMATA FINALE
   ============================================================ */

/**
 * A partite finite: il punteggio della sfida, ogni giocata dei titolari su un
 * campo solo, e la porta per entrare nel sito.
 *
 * Il replay finora ha raccontato la serata; qui si tirano le somme. Non si
 * chiude da solo: da qui si esce col pulsante, perché è l'ultima cosa che si
 * guarda e nessuno vuole vedersela sparire sotto gli occhi.
 */
function mostraRiassunto() {
    if (!attivo || !overlay || attivo.riassuntoAperto) return;
    attivo.riassuntoAperto = true;
    fermaEffetti();
    removeEventListener('resize', adattaDensita);

    const capitoli = attivo.capitoli;
    const mia = capitoli[0]?.mia;
    const nomi = [];
    const punti = new Map();
    const giocate = [];
    for (const cap of capitoli) {
        giocate.push(...(cap.giocateGrafico || []));
        for (const p of cap.titolari) {
            if (!nomi.includes(p.name)) nomi.push(p.name);
            punti.set(p.name, (punti.get(p.name) || 0) + (cap.correnti?.get(p.name) || 0));
        }
    }
    // Nel replay dell'avversario i giocatori in scena sono i SUOI: i miei
    // stanotte non giocavano, per definizione.
    const rivale = attivo.sfida?.lato === 'suo';
    const mioTot = rivale ? 0 : [...punti.values()].reduce((s, v) => s + v, 0);

    const tinta = TEAM_PALETTE[squadraPreferita()]?.bright || '#fff';
    const elenco = capitoli[0].lato === 'elenco';
    const grafico = elenco ? '' : ngsChartHTML(giocate, nomi);

    overlay.querySelector('.nr-show')?.remove();
    const el = document.createElement('div');
    el.className = 'nr-fine';
    el.innerHTML = `
        <header class="nr-fine-testa">
            <span class="nr-fine-kick">${rivale
        ? `Last night · ${esc(genitivo(attivo.sfida.suo.nome))} starters`
        : elenco ? 'Last night · none of your starters' : 'Last night · your starters'}</span>
        </header>
        ${elenco ? capitoli.map(finaleElencoHTML).join('') : ''}
        ${elenco && !attivo.sfida?.suo.gioca ? '' : sfidaHTML(mia, mioTot, tinta, capitoli[0]?.notturne || capitoli.map(c => c.partita), attivo.sfida?.margine ? attivo.sfida.suo.tinta : '')}
        ${fisiciHTML(capitoli)}
        ${grafico ? `
        <div class="nr-fine-campo">
            ${grafico}
            <div class="nr-legenda">${ngsLegendaHTML(giocate, nomi, punti)}</div>
            ${ngsFasceHTML()}
            <p class="nr-fine-nota">
                Tap a player to see only his plays, coloured by yards gained.
                <b>Length and direction are real.</b> Route shapes are illustrative —
                ESPN publishes no tracking data.
            </p>
        </div>` : elenco ? '' : '<p class="nr-fine-nota">No plays to chart.</p>'}
        <button type="button" class="nr-home">Go to the site</button>`;
    overlay.appendChild(el);
    el.querySelector('.nr-home')?.addEventListener('click', vaiAlSito);
    bindNgsChart(el);
}

/** Il riassunto della partita seguita con l'elenco: risultato e numeri finali. */
function finaleElencoHTML(cap) {
    const { partita, linea = attivo.linea.passi.findLast(p => p.gioco === attivo.capitoli.indexOf(cap)) } = cap;
    const id = [partita.away, partita.home].map(getTeamIdentity);
    const lato = (ab, pts) => `${logoImg({ logo: logoNFL(ab), abbr: ab })}<span>${esc(ab)}</span><b>${pts ?? 0}</b>`;
    return `
    <section class="nr-fine-gara">
        <p class="nr-fine-ris"><span>${lato(partita.away, partita.awayScore ?? linea?.away)}</span>
            <i>Final</i><span>${lato(partita.home, partita.homeScore ?? linea?.home)}</span></p>
        ${elencoHTML(cap.elenco, segniPartita(...id), true)}
    </section>`;
}

/** "Lasers'" e "Sommo's": il genitivo inglese di un nome di squadra. */
const genitivo = (nome) => (/s$/i.test(nome) ? `${nome}'` : `${nome}'s`);

/** Il titolare gioca in quella partita NFL? */
function giocaIn(p, partita) {
    const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name) || '';
    return ab === partita.home || ab === partita.away;
}

/**
 * Il punteggio della sfida.
 *
 * In grande il totale VERO di giornata di tutte e due le squadre — è il
 * punteggio della sfida, quello che il sito mostra due secondi dopo — e sotto,
 * in piccolo, quanto ne è arrivato stanotte e quanti titolari devono ancora
 * scendere in campo. Prima a sinistra c'erano i soli punti della notte e a
 * destra il totale dell'avversario: due misure diverse una contro l'altra, e
 * da mercoledì in poi il confronto non voleva dire niente.
 *
 * Il "da giocare" resta per tutti e due: dopo il Thursday Night l'avversario è
 * quasi sempre a zero con nove da giocare, e quello zero senza avviso
 * sembrerebbe una vittoria schiacciante invece di una giornata appena
 * cominciata.
 *
 * @param {number} mioNotte  i punti della notte dei miei, gia' assestati sul
 *                           referto: servono anche da ripiego se la lega non
 *                           ha il totale.
 */
function sfidaHTML(mia, mioNotte, tinta, partite, tintaSua = '') {
    const opp = mia?.opp;
    const diNotte = (squadra) => (squadra?.starters || [])
        .filter(p => partite.some(g => giocaIn(p, g)))
        .reduce((s, p) => s + (Number(p.fantasy_points) || 0), 0);
    const daGiocare = (squadra) => (squadra?.starters || []).filter(p => p.game_state !== 'post').length;
    const sotto = (notte, squadra) => {
        const n = daGiocare(squadra);
        // "+0.0 tonight" sotto chi stanotte non aveva nessuno in campo (il
        // replay dell'avversario) sembrerebbe una serata andata male.
        const inCampo = (squadra?.starters || []).some(p => partite.some(g => giocaIn(p, g)));
        // Due righe e non una: su telefono "· 6 still to play" andava a capo
        // a metà frase.
        return `<span class="nr-sfida-sotto">${inCampo ? `+${notte.toFixed(1)} tonight` : 'No one tonight'}</span>
            <span class="nr-sfida-sotto">${n ? `${n} still to play` : 'week done'}</span>`;
    };
    const mioTot = Number.parseFloat(mia?.team?.score);
    const oppTot = Number.parseFloat(opp?.score) || 0;
    return `
    <div class="nr-sfida">
        <div class="nr-sfida-lato">
            <span class="nr-sfida-nome">${esc(displayName(mia?.team?.name || ''))}</span>
            <b class="nr-sfida-pts" style="color:${tinta}">${(Number.isFinite(mioTot) ? mioTot : mioNotte).toFixed(1)}</b>
            ${sotto(mioNotte, mia?.team)}
        </div>
        <span class="nr-sfida-vs">vs</span>
        <div class="nr-sfida-lato nr-sfida-lato--opp">
            <span class="nr-sfida-nome">${esc(opp ? displayName(opp.name) : '—')}</span>
            <b class="nr-sfida-pts"${tintaSua ? ` style="color:${tintaSua}"` : ''}>${opp ? oppTot.toFixed(1) : '—'}</b>
            ${opp ? sotto(diNotte(opp), opp) : ''}
        </div>
    </div>`;
}

/** Dal riassunto al sito, col replay segnato come visto. */
function vaiAlSito() {
    const segna = attivo?.daSegnare || [];
    const prossimaFine = attivo?.prossimaFine || 0;
    document.removeEventListener('keydown', tasti);
    chiudi({ segna, prossimaFine });
    if (typeof location !== 'undefined' && !location.hash) location.hash = '#home';
}

/** Il pannello di una partita. */
const pannello = (i) => overlay?.querySelector(`[data-nr-game="${i}"]`);

/**
 * Cerchi o righe?
 *
 * Non si conta il numero di partite ma quanto spazio resta a testa: tre gare
 * con un giocatore ciascuna stanno benissimo a cerchi, due gare da cinque
 * titolari no. Se la fetta che tocca a un giocatore scende sotto il minimo
 * leggibile — sotto cui l'anello delle statistiche diventa illeggibile — il
 * pannello passa alle righe, come il confronto del Live: foto piccola, nome,
 * statistiche in colonna, punti.
 *
 * Si misura a schermo e si rifà al ridimensionamento: dipende dalla larghezza
 * vera, non dal dispositivo.
 */
const LARG_MIN_CERCHIO = 104;

/** Rimisura la densità mentre il contenuto si assesta (foto, anelli, punti). */
function rimisuraDensita() {
    adattaDensita();
    for (const ms of [0, 250, 900, 2000]) setTimeout(() => { if (attivo) adattaDensita(); }, ms);
}

function adattaDensita() {
    if (!overlay || !attivo) return;
    const palco = overlay.querySelector('.nr-palco');
    if (!palco) return;
    const tutti = attivo.capitoli.map((_, i) => pannello(i)).filter(Boolean);

    // Si riparte sempre dai cerchi: la densità si decide sulla misura di
    // adesso, non su quella dell'ultima volta.
    for (const pan of tutti) pan.classList.remove('nr-game--righe');

    /*
     * Due vincoli, e il secondo è quello che morde davvero.
     *
     * In LARGHEZZA: la fetta che tocca a un giocatore non può scendere sotto
     * il minimo leggibile, o l'anello delle statistiche diventa illeggibile.
     *
     * In ALTEZZA: impilando i pannelli, tre partite da tre titolari non ci
     * stanno più nello schermo — visto, la terza finiva sotto il totale. Si
     * misura se il palco sborda e in quel caso si passa alle righe, che sono
     * il modo di tenere TUTTE le partite a schermo invece di perderne una.
     */
    const stretto = attivo.capitoli.some((cap, i) => {
        const zona = tutti[i]?.querySelector('[data-nr-players]');
        if (!zona) return false;
        return zona.clientWidth / Math.min(Math.max(1, cap.titolari.length), 3) < LARG_MIN_CERCHIO;
    });
    const sborda = () => palco.scrollHeight > palco.clientHeight + 4;

    const show = overlay.querySelector('.nr-show');
    show?.classList.remove('nr-show--fitto');
    // La race sta nello spazio che AVANZA: è la prima cosa che si toglie,
    // prima di ridurre i giocatori a righe.
    show?.classList.remove('nr-show--senza-race');
    if (sborda()) show?.classList.add('nr-show--senza-race');
    if (stretto || sborda()) for (const pan of tutti) pan.classList.add('nr-game--righe');

    /*
     * Secondo livello, se anche a righe non ci sta.
     *
     * Non si indovinano i pixel: si guarda se sborda ANCORA e in quel caso si
     * toglie il testo dell'azione dai pannelli. È la cosa più giusta da
     * sacrificare: con tre partite ci sono tre righe di cronaca sovrapposte,
     * mentre le statistiche accanto a ogni nome dicono già cosa è successo. La
     * priorità è tenere tutte le partite a schermo.
     */
    if (sborda()) show?.classList.add('nr-show--fitto');
}

/**
 * Un giocatore: il CERCHIO con le statistiche attorno, come sul campo del Live.
 *
 * Non è più un riquadro. L'anello (`ui/stat-ring.js`, lo stesso modulo che
 * disegna il campo) scrive le sei voci del ruolo lungo il bordo della foto, e
 * sotto restano nome e punti — che è quello che si guarda al volo. Le
 * statistiche però sono QUELLE DEL REPLAY: si riempiono giocata per giocata,
 * non arrivano dal feed della lega.
 *
 * Le classi `formation-slot live-slot` restano: da lì vengono l'anello
 * arancione del possesso, il rosso della red zone e il faro della festa, che
 * non vanno riscritti. Il numero dei punti sta nel suo `.pts-val` perché il
 * conteggio che sale scrive lì dentro.
 */
function cardHTML(p) {
    const role = (p.position_in_team || p.position || '').toUpperCase();
    return `
    <div class="formation-slot live-slot nr-card" data-nr-player="${esc(p.name)}">
        <span class="slot-photo"><img src="images/fallback-player.svg" alt=""
            data-nr-photo data-player-name="${esc(p.name)}" data-team="${esc(p.nfl_team || '')}" data-pos="${esc(role)}"></span>
        <span class="nr-inj" data-nr-inj></span>
        <span class="live-slot-stats live-slot-stats--ring" data-nr-stats>${statRingHTML({}, role)}</span>
        <span class="slot-name"><span class="nr-pos">${esc(role)}</span>${esc(shortName(p.name))}</span>
        <span class="slot-pts nr-slot-pts"><span class="pts-val">0.0</span></span>
    </div>`;
}

const shortName = (n) => {
    const parti = String(n || '').split(' ');
    return parti.length < 2 ? n : `${parti[0][0]}. ${parti.slice(1).join(' ')}`;
};

function idrataFoto(root) {
    root.querySelectorAll('img[data-nr-photo]').forEach(img => {
        img.onerror = () => { if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg'; };
        playerImageService
            .getPlayerImageUrl(img.dataset.playerName, img.dataset.team, img.dataset.pos, CURRENT_SEASON)
            .then(url => { if (url) img.src = url; })
            .catch(() => { });
    });
}

/* ============================================================
   4. IL MOTORE — un passo alla volta
   ============================================================ */

/**
 * Manda in scena il passo corrente e si riprogramma per il prossimo.
 *
 * Un `setTimeout` per passo invece di un ciclo su `requestAnimationFrame`: il
 * tempo di ogni passo lo decide la sequenza (`dwell`), non il disegno, e la
 * pausa deve poter fermare tutto senza tenere conto di dove fosse arrivato un
 * fotogramma. Finito l'ultimo passo del capitolo si passa al successivo, e
 * finiti i capitoli si chiude.
 */
function avanza() {
    if (!attivo || attivo.spento || attivo.inPausa || !overlay) return;
    const passo = attivo.linea.passi[attivo.passo];

    if (!passo) {
        // Finita la partita non si chiude: si apre il riassunto, e da lì si
        // entra nel sito col pulsante.
        aggiornaAltre(null);
        if (!attivo.riassuntoAperto) attivo.timer = setTimeout(mostraRiassunto, 1200);
        return;
    }

    // `gioco` è null solo per lo stacco di fine quarto, che vale per tutte.
    const cap = passo.gioco == null ? null : attivo.capitoli[passo.gioco];
    mostra(cap, passo);
    aggiornaRace(passo);
    aggiornaAltre(passo);
    orologiGlobali(passo);
    attivo.onPasso?.({
        cap: passo.gioco ?? 0, i: attivo.passo, tot: attivo.linea.passi.length, passo,
    });
    attivo.passo++;
    attivo.trascorso += passo.dwell;
    linea(passo);
    if (!attivo.manuale) attivo.timer = setTimeout(avanza, passo.dwell);
}

/**
 * La linea del tempo di gara: l'indicatore cammina sui quarti.
 *
 * Non è l'avanzamento del replay ma il TEMPO DI GIOCO, che è quello che uno
 * cerca guardando lì. Coi quarti segnati si legge senza etichetta.
 */
function linea(passo) {
    const fatta = overlay?.querySelector('[data-nr-linea]');
    const ora = overlay?.querySelector('[data-nr-ora]');
    if (!fatta) return;
    // Quota di partita giocata: quattro quarti da 900 secondi. I
    // supplementari stanno in fondo alla linea: col solo `min(4, …)` l'OT a
    // 9:55 si disegnava come il 4° quarto a 9:55, e il puntino tornava indietro.
    const q = Math.min(4, Math.max(1, passo.periodo || 1));
    const sec = secondiDa(passo.clock);
    const giocato = passo.kind === 'assesta' || passo.periodo >= 5
        ? 3600
        : (q - 1) * 900 + (sec == null ? 0 : 900 - sec);
    const pct = Math.min(100, Math.max(0, (giocato / 3600) * 100));
    fatta.style.width = `${pct.toFixed(1)}%`;
    if (ora) ora.style.left = `${pct.toFixed(1)}%`;
}

/**
 * Un passo a schermo: tabellone, bagliori, punti, statistiche, festa.
 *
 * Tutte le ricerche nel DOM sono ristrette al PANNELLO della sua partita: con
 * due gare in contemporanea ci sono due tabelloni e due campi, e un
 * `querySelector` sull'intero overlay aggiornerebbe sempre il primo.
 */
function mostra(cap, passo) {
    const pan = passo.gioco == null ? overlay : pannello(passo.gioco);
    const q = (s) => pan?.querySelector(s) || null;
    if (passo.kind === 'quarto') {
        // Vale per tutte, meno chi ha gia' finito (l'altra e' ai supplementari).
        attivo.capitoli.forEach((c, i) => { if (c.finita) return;
            scriviSulCampo(pannello(i), passo.testo);
            // Tre a testa per tempo, due nei supplementari.
            if (passo.periodo === 2 || passo.periodo >= 4) {
                const n = passo.periodo === 2 ? 3 : 2;
                c.timeout = { away: n, home: n };
                scriviTimeout(c, pannello(i));
            }
        });
        return;
    }
    if (!cap || !pan) return;

    // ── Il tabellone NFL vero, che sale col replay ──────────────────────
    // Il conteggio non dura mai piu' del passo: su una giocata veloce un
    // numero che sale per 700ms finirebbe dopo che la scena e' gia' cambiata.
    const salita = Math.min(700, Math.max(120, passo.dwell * 0.6));
    contaSu(q('[data-nr-away]'), passo.away, 0, salita);
    contaSu(q('[data-nr-home]'), passo.home, 0, salita);
    /*
     * La festa si decide per prima: serve a tre cose in questo stesso passo —
     * fermare il cronometro, scegliere chi NON riceve l'etichetta piccola, e
     * far partire gli effetti.
     */
    const festa = passo.cambi.length ? accorcia(effettoPer({ changes: passo.cambi })) : null;
    const protagonista = festa
        ? [...passo.tocchi].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts))[0]?.nome
        : null;

    dirigiTabellone(pan, passo);
    pan.querySelector('.nr-palla')?.remove();
    q('[data-nr-campo]')?.classList.remove('nr-campo--evento');
    // FINAL resta sul campo anche mentre i punti si assestano.
    if (passo.kind !== 'assesta') pulisciScritta(pan);
    if (passo.kind === 'possesso') fasciaPossesso(cap, pan, passo);
    if (cap.elenco) aggiornaElenco(cap, pan, passo);
    if (attivo.campo) campoGiocata(cap, pan, passo);
    if (passo.evento?.lato) battiPunteggio(pan, passo.evento.lato, Math.min(600, passo.dwell * 0.35));

    // ── Il testo dell'azione ────────────────────────────────────────────
    /*
     * ── Il testo dell'azione ────────────────────────────────────────────
     *
     * Si scrive SOLO quando c'e' dentro un mio giocatore. Il resto della
     * partita si legge dal tabellone — punteggio, down, posizione — e una
     * riga su un'azione che non mi riguarda toglie l'occhio proprio da li'.
     * I blocchi compressi continuano a dire quante giocate stanno passando:
     * e' un conteggio, non il racconto di un'azione.
     */
    const play = q('[data-nr-play]');
    const mia = passo.tocchi.length > 0;
    // Stretti (tre partite, o due con tante maglie) la cronaca si riassume:
    // il testo di ESPN sarebbe due o tre righe per pannello.
    const stretti = overlay.querySelector('.nr-show')?.classList.contains('nr-show--fitto');
    play.classList.toggle('nr-play--salto', passo.kind === 'salta');
    play.dataset.fisico = passo.fisico?.stato || '';
    if (passo.fisico) statoFisico(cap, pan, passo);
    play.textContent = passo.kind === 'salta'
        ? `${passo.saltate} play${passo.saltate > 1 ? 's' : ''}`
        : passo.kind === 'possesso' ? fraseFascia(cap, passo)
        : passo.fisico ? fraseFisica(passo.fisico)
        : cap.elenco ? riassunto(comeTocchi(cap.elenco, passo.uso))
        : (mia ? ((stretti || attivo.campo) ? riassunto(passo.tocchi) : passo.testo)
            : passo.evento?.tipo === 'td' ? fraseMeta(passo.testo)
            : passo.evento && (stretti || !attivo.campo) ? testoEvento(cap, passo.evento) : '');
    if (passo.kind === 'cartello') {
        scriviSulCampo(pan, passo.squadra ? testoTimeout(passo.squadra) : passo.testo, passo.squadra && siglaReferto(passo.squadra));
        cap.finita = passo.testo === 'FINAL';
        if (passo.squadra) spendiTimeout(cap, pan, siglaReferto(passo.squadra), passo);
    }
    if (passo.challenge) {
        // "Dallas", "NY Jets", "LA Rams": la città, col soprannome dove le squadre sono due.
        const { chi } = passo.challenge;
        const sua = ['away', 'home'].map(l => cap.partita[l]).find(s => {
            const nome = getTeamIdentity(s)?.name || '';
            return nome.startsWith(chi) || nome.split(' ').pop() === chi.split(' ').pop();
        });
        if (sua) spendiTimeout(cap, pan, sua, { periodo: passo.periodo, numero: passo.challenge.numero });
    }

    // ── Chi ha la palla: arancione, e rosso in red zone ─────────────────
    // Stessa lettura del Live (`inCampoOra`/`inRedZoneOra`): si accende tutta
    // la squadra che attacca, e una difesa al contrario — scende in campo
    // quando la palla ce l'hanno gli altri.
    for (const p of cap.titolari) {
        const card = q(`[data-nr-player="${CSS.escape(p.name)}"]`);
        if (!card) continue;
        const ab = canonAbbr(p.nfl_team || '') || teamAbbrFromName(p.name) || '';
        const role = (p.position_in_team || p.position || '').toUpperCase();
        const suaPalla = !!passo.attacco && passo.attacco === ab;
        const inCampo = passo.kind === 'assesta' ? false
            : (role === 'DEF' || role === 'D/ST') ? (!!passo.attacco && !suaPalla)
                // La sua squadra attacca, ma lui è negli spogliatoi.
                : suaPalla && !cap.fuori.has(p.name);
        card.classList.toggle('live-slot--redzone', inCampo && passo.redZone);
        card.classList.toggle('live-slot--onball', inCampo && !passo.redZone);
    }

    // ── I punti e le statistiche dei miei ───────────────────────────────
    for (const t of passo.tocchi) {
        const card = q(`[data-nr-player="${CSS.escape(t.nome)}"]`);
        if (!card) continue;

        const stat = cap.statistiche.get(t.nome) || {};
        for (const [k, v] of Object.entries(t.stats || {})) if (v) stat[k] = (stat[k] || 0) + v;
        cap.statistiche.set(t.nome, stat);
        const anello = card.querySelector('[data-nr-stats]');
        if (anello) anello.innerHTML = statRingHTML(stat, ruoloDi(cap, t.nome));

        const da = cap.correnti.get(t.nome) || 0;
        const a = +(da + t.pts).toFixed(2);
        cap.correnti.set(t.nome, a);
        if (t.pts) {
            // I punti escono prima accanto al giocatore, poi il totale li
            // assorbe salendo: è la coreografia del Live (`popPoints` →
            // `countUp`), stretta nel tempo di un passo invece dei dieci
            // secondi di là. Su un blocco compresso l'etichetta non c'è — sono
            // più giocate insieme, e non c'è una singola azione da annunciare.
            const breve = Math.min(900, passo.dwell * 0.55);
            // L'etichetta la prendono TUTTI, protagonista compreso: è lo
            // stesso numero grosso e luminoso del touchdown, sempre accanto
            // alla sua card. Prima il protagonista riceveva invece quello di
            // `live-fx`, che vive nel livello degli effetti e finiva a mezzo
            // schermo di distanza da chi l'aveva segnato.
            if (passo.kind !== 'salta') etichetta(card, t.pts, passo.dwell, t.nome === protagonista);
            contaSu(card.querySelector('.nr-slot-pts'), a, 1, breve);
        }
    }
    if (attivo.sfida && passo.rivali) {
        attivo.sfida.rivaliCorr = +(attivo.sfida.rivaliCorr + passo.rivali).toFixed(2);
    }
    if (cap.elenco) {
        if (passo.rivali) contaSu(overlay.querySelector('[data-nr-total] .nr-pts'), attivo.sfida.rivaliCorr, 1, Math.min(1100, passo.dwell * 0.7));
    } else if (passo.tocchi.length || (attivo.sfida && passo.rivali)) totale(cap, Math.min(1100, passo.dwell * 0.7));

    // ── La festa, con gli effetti del Live ──────────────────────────────
    if (festa && protagonista) festeggia(pan, festa, protagonista, passo.dwell);
}

/**
 * Il cronometro è UNO e vale per tutte le partite a schermo.
 *
 * Le gare camminano sullo stesso tempo di gioco (vedi `intreccia`), quindi il
 * cronometro va aggiornato su OGNI pannello a ogni passo — non solo su quello
 * che si è appena mosso. Tenendolo per pannello, la partita ferma restava
 * all'orario della sua ultima giocata: misurato, due cronometri a schermo con
 * quattro minuti di scarto fra loro, che è esattamente la cosa che guardarle
 * insieme dovrebbe evitare.
 *
 * Una partita che ha esaurito i suoi passi passa a FINAL mentre l'altra
 * continua: è quello che succede davvero quando una finisce prima.
 */
function orologiGlobali(passo) {
    if (!attivo || !overlay) return;
    // Col cambio di possesso il gioco è fermo davvero, e con lui l'orologio.
    const festa = (passo.cambi?.length && passo.kind !== 'salta') || ['fisico', 'possesso', 'cartello'].includes(passo.kind)
        || ['segueTd', 'segueColpo', 'segueFg'].includes(passo.tipo);
    for (const [i, cap] of attivo.capitoli.entries()) {
        const pan = pannello(i);
        if (!pan) continue;
        if (attivo.passo > cap.ultimoPasso) {
            const el = pan.querySelector('[data-nr-clock]');
            if (el) { el.textContent = 'FINAL'; el.classList.remove('is-fermo'); }
            continue;
        }
        // Si congela solo il pannello dove sta succedendo la festa: le altre
        // partite continuano a scorrere, perché lì il gioco non si è fermato.
        orologio(pan, passo, !!festa && passo.gioco === i);
    }
}

/**
 * Il cronometro che SCORRE, invece di saltare da una giocata all'altra.
 *
 * Il play-by-play dà l'ora d'inizio di ogni azione: mostrandola e basta, il
 * cronometro sta fermo per tutto il passo e poi fa un salto. Qui il numero di
 * partenza è quello dove eravamo rimasti e ci si arriva scendendo, dentro il
 * tempo del passo — che è come si comporta un cronometro vero.
 *
 * Tre casi in cui NON si scende e si scrive e basta: il primo passo (non c'è
 * un "prima"), il cambio di quarto (l'orologio risale a 15:00, e animarlo
 * all'indietro sarebbe assurdo) e l'assestamento, che è fuori dalla partita.
 */
function orologio(pan, passo, congela = false) {
    const el = pan?.querySelector('[data-nr-clock]');
    if (!el) return;
    el.classList.toggle('is-fermo', congela);
    if (passo.kind === 'assesta') { el.textContent = 'FINAL'; return; }

    const a = secondiDa(passo.clock);
    const q = passo.periodo;
    const scrivi = (sec) => {
        el.textContent = [nomePeriodo(q), sec == null ? passo.clock : mmss(sec)]
            .filter(Boolean).join(' · ');
    };

    /*
     * Un quarto nuovo comincia da 15:00 e SCENDE fino alla prima azione, non
     * compare gia' a 13:43 perche' li' capita la prima giocata non compressa.
     * L'orologio non si ferma all'intervallo: riparte da capo, e vederlo
     * ripartire da capo e' mezzo il senso del cartello che lo precede.
     * (I supplementari partono da 10:00.)
     */
    /* Lo stato dell'orologio sta sul PANNELLO, non sul replay: due partite in
       contemporanea hanno due cronometri, e tenendone uno solo il secondo
       ripartiva sempre da dove era arrivato il primo. */
    const nuovoQuarto = pan.dataset.clockQ !== String(q);
    const da = nuovoQuarto ? (q >= 5 ? 600 : 900) : Number(pan.dataset.clockSec);
    pan.dataset.clockQ = String(q);
    pan.dataset.clockSec = String(a);

    if (a == null || da == null || a > da || ridotto()) { scrivi(a); return; }

    /*
     * Col congelamento l'orologio corre solo per il tratto dell'AZIONE — un
     * quarto del passo — e poi resta fermo per tutta la festa, come in
     * diretta: dopo un touchdown, un fumble o un intercetto il cronometro è
     * spento. Riparte al passo dopo, che comincia da dove l'aveva lasciato.
     * Senza, il tempo scorreva sotto i coriandoli e la festa sembrava
     * succedere mentre si giocava.
     */
    const ms = congela
        ? Math.max(200, Math.min(600, passo.dwell * 0.25))
        : Math.max(200, passo.dwell * 0.9);
    const t0 = performance.now();
    /* Il gettone sta sul PANNELLO e non è globale: con due partite in
       contemporanea un gettone solo faceva fermare il cronometro della prima
       ogni volta che partiva quello della seconda. */
    const mio = String(++_genClock);
    pan.dataset.clockGen = mio;
    const step = (ora) => {
        if (!attivo || attivo.spento || pan.dataset.clockGen !== mio) return;
        const k = Math.min(1, (ora - t0) / ms);
        scrivi(Math.round(da + (a - da) * k));   // lineare: un orologio non decelera
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
let _genClock = 0;

/** Come la TV scrive il periodo: Q1-Q4, poi OT (e 2OT ai playoff), mai "Q5". */
const nomePeriodo = (q) => (!q ? '' : q <= 4 ? `Q${q}` : q === 5 ? 'OT' : `${q - 4}OT`);

const secondiDa = (c) => {
    const m = String(c || '').match(/^(\d+):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

/**
 * Down, distanza, pallone del possesso e la barra di posizione campo — la
 * riga che in TV sta sotto al punteggio. Vuoti quando non si sa di chi è la
 * palla (lo stacco di fine quarto, l'assestamento): meglio niente che un
 * "1st & 10" rimasto lì dal passo prima.
 */
function dirigiTabellone(pan, passo) {
    const dd = pan?.querySelector('[data-nr-dd]');
    if (dd) {
        const conta = passo.down != null && passo.distanza != null;
        const ord = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' }[passo.down] || '';
        const quanto = passo.goal ? 'Goal' : passo.distanza;
        // Solo down & distance: la posizione ("ATL 35") la dice ormai la
        // barra sotto, non serve più ripeterla qui in testo.
        dd.textContent = conta && ord ? `${ord} & ${quanto}` : '';
    }
    /* Away è sempre il primo `[data-nr-lato]` nel markup (vedi
       preparaPannello), home il secondo: lo stesso ordine dei due
       `[data-nr-away]`/`[data-nr-home]`, così il punteggio di chi attacca si
       accende insieme al suo lato — comportamento di `.fst-score.is-pos`,
       preso in prestito dal Live. La stessa posizione (0 = primo, 1 =
       secondo) serve anche alla barra qui sotto per sapere chi è l'ospite. */
    const lati = [...(pan?.querySelectorAll('[data-nr-lato]') || [])];
    lati.forEach((lato, idx) => {
        // Su una meta della difesa si accende chi ha segnato, non chi attaccava.
        const attacca = passo.evento?.tipo === 'td' ? passo.evento.lato === (idx === 0 ? 'away' : 'home')
            : !!passo.attacco && lato.dataset.nrLato === passo.attacco;
        lato.classList.toggle('ha-palla', attacca);
        pan?.querySelector(idx === 0 ? '[data-nr-away]' : '[data-nr-home]')
            ?.classList.toggle('is-pos', attacca);
    });

    /*
     * La barra di posizione campo: una tacca sulla yard ASSOLUTA DI GIOCO
     * (0 = LINEA DI PORTA dell'ospite, 100 = linea di porta di casa —
     * "l'ospite sta sempre a sinistra", la stessa convenzione di
     * `yardAssoluta` in field-strip.js), con sopra l'etichetta che il
     * tabellone scriveva finora in testo ("ATL 35" — `passo.campo`, già
     * pronta da `contesto()`).
     *
     * La tacca copre TUTTA la riga (0-100%, senza riservare spazio per le
     * end zone): un primo tentativo riduceva le sue 0-100 a una fascia
     * centrale per lasciar posto a un tratto colorato dentro la barra, ma
     * per yard vicine alla porta (5, 10 — cioè red zone, il momento in cui
     * si guarda di più) lo spazio fra la tacca e il bordo del colore era
     * di pochi pixel: a colpo d'occhio sembravano la stessa cosa, esattamente
     * il problema che quella versione voleva evitare. Il colore delle due
     * squadre ora è un accenno FUORI dalla barra (`.nr-fieldbar-track`,
     * `::before`/`::after`) — un segnalino, non una fascia che consuma
     * spazio della scala — quindi la tacca ha sempre tutta la risoluzione
     * del campo, anche a un passo dalla linea di porta. Sul touchdown fa
     * l'eccezione apposta: vedi `passo.td` più sotto.
     */
    const barra = pan?.querySelector('[data-nr-fieldbar]');
    if (barra) {
        const abbrOspite = lati[0]?.dataset.nrLato;
        const valido = passo.toEZ != null && !!passo.attacco && abbrOspite != null;
        barra.classList.toggle('is-vuota', !valido);
        if (valido) {
            const tick = barra.querySelector('[data-nr-fieldbar-tick]');
            if (tick) {
                if (passo.td) {
                    /*
                     * Touchdown: unica eccezione alla regola "la tacca non
                     * tocca mai il colore" — qui ci deve entrare apposta, o
                     * non si vedrebbe che quella giocata ha segnato. Va nel
                     * segnalino di chi DIFENDE quella end zone, non di chi
                     * attacca: se segna l'ospite finisce nel segnalino di
                     * casa (a destra) e viceversa. Il centro dei due
                     * segnalini è calc(100% + 6.5px) / -6.5px — stesso
                     * numero del commento sopra `.nr-fieldbar-track` in
                     * main.css, va cambiato in tutti e due i posti insieme.
                     */
                    // Un pick-six finisce nella end zone opposta: conta chi segna.
                    const versoCasa = passo.evento?.lato ? passo.evento.lato === 'away' : passo.attacco === abbrOspite;
                    tick.style.left = versoCasa ? 'calc(100% + 6.5px)' : '-6.5px';
                } else {
                    const assoluta = passo.attacco === abbrOspite ? (100 - passo.toEZ) : passo.toEZ;
                    tick.style.left = `${Math.max(0, Math.min(100, assoluta))}%`;
                }
            }
            const label = barra.querySelector('[data-nr-fieldbar-label]');
            // Sul touchdown l'etichetta dice "TD" invece della yard di inizio
            // giocata ("DAL 0"): la tacca è già dentro il colore, ma da sola
            // potrebbe leggersi come un errore di posizione invece che come
            // il segnale voluto.
            if (label) label.textContent = passo.td ? 'TD' : (passo.campo || '');
        }
    }
}

/* ── La palla cambia squadra ─────────────────────────────────────────── */

/** "Packers ball · after the punt": quando il campo non c'è, resta la riga. */
function fraseFascia(cap, passo) {
    if (attivo.campo && !overlay.querySelector('.nr-show--fitto')) return '';
    return `${getTeamIdentity(passo.attacco)?.name || passo.attacco} ball${passo.motivo ? ` · ${passo.motivo}` : ''}`;
}

/**
 * La fascia del cambio di possesso, sul campo: logo, squadra, com'è finito il
 * drive prima e da dove si riparte. Entra dal lato della squadra nel tabellone
 * (ospite da sinistra, casa da destra) e la freccia dice dove attacca.
 */
function fasciaPossesso(cap, pan, passo) {
    const campo = pan.querySelector('[data-nr-campo]');
    if (!campo || !attivo.campo) return;
    // Le tracce del drive finito se ne vanno con lui.
    const tracce = campo.querySelector('[data-nr-tracce]');
    if (tracce) tracce.innerHTML = '';
    const id = getTeamIdentity(passo.attacco);
    const t = tinteSquadra(id);
    const ospite = passo.attacco === cap.partita.away;
    const el = document.createElement('div');
    el.className = `nr-palla${ospite ? '' : ' nr-palla--casa'}${passo.persa ? ' is-persa' : ''}`;
    el.style.cssText = `--f:${t.fondo};--i:${t.inchiostro};--s:${t.segno}`;
    el.innerHTML = `
        <img src="${logoNFL(passo.attacco)}" alt="">
        <span class="nr-palla-testo"><b>${esc(id?.name || passo.attacco)} ball</b>
        <span>${[passo.motivo && `<em>${esc(passo.motivo)}</em>`, esc(passo.campo)].filter(Boolean).join(' · ')}</span></span>
        <i aria-hidden="true">${ospite ? '›››' : '‹‹‹'}</i>`;
    campo.appendChild(el);
    if (ridotto()) { setTimeout(() => el.remove(), passo.dwell); return; }
    const da = ospite ? '-100%' : '100%';
    el.animate([
        { transform: `translateX(${da})`, opacity: 0 },
        { transform: 'none', opacity: 1, offset: 0.2 },
        { transform: 'none', opacity: 1, offset: 0.88 },
        { transform: 'none', opacity: 0 },
    ], { duration: passo.dwell, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove();
}

/** L'elenco dopo una giocata: si riscrive la sola squadra che ha la palla. */
function aggiornaElenco(cap, pan, passo) {
    if (passo.uso?.length) {
        const toccati = aggiungiUso(cap.elenco, passo.uso);
        const sigla = passo.uso[0].squadra;
        const box = pan.querySelector(`[data-nr-el="${CSS.escape(sigla)}"]`);
        if (box) box.innerHTML = squadraHTML(cap.elenco, sigla, toccati);
    }
    if (passo.kind === 'possesso') pan.querySelectorAll('.nr-el-riga.is-ora').forEach(x => x.classList.remove('is-ora'));
    for (const box of pan.querySelectorAll('[data-nr-el]')) {
        box.parentElement.classList.toggle('is-spenta', !!passo.attacco && box.dataset.nrEl !== passo.attacco);
    }
}

/**
 * La parola in piedi sul campo, come nel Live: HALFTIME, END OF 1ST,
 * TWO-MINUTE WARNING, FINAL, i timeout. Prima il fine quarto era un velo a
 * tutto schermo. Dove il campo non c'e' (`nr-show--fitto`) la dice la riga.
 */
function scriviSulCampo(pan, testo, squadra = '') {
    const campo = pan.querySelector('[data-nr-campo]');
    const tracce = campo?.querySelector('[data-nr-tracce]');
    pan.querySelector('.nr-palla')?.remove();
    if (tracce) {
        tingiScritta(campo, squadra);
        tracce.innerHTML = cartello(testo);
        campo.classList.remove('nr-campo--altri', 'nr-campo--evento');
        campo.classList.add('nr-campo--scritta');
    }
    const senzaCampo = !attivo.campo || overlay.querySelector('.nr-show--fitto');
    const riga = pan.querySelector('[data-nr-play]');
    riga.textContent = senzaCampo ? testo : '';
    riga.dataset.fisico = '';
    riga.classList.toggle('nr-play--salto', !!senzaCampo);
}

/**
 * La parola prende il colore della sua squadra, col bordo chiaro (o scuro sui
 * colori chiari): il verde dei Packers sull'erba da solo non si leggerebbe.
 * Senza squadra (HALFTIME, NO GOOD) resta com'è.
 */
function tingiScritta(campo, sigla) {
    const t = sigla ? tinteSquadra(getTeamIdentity(sigla)) : null;
    campo.classList.toggle('nr-campo--tinta', !!t);
    if (!t) return;
    campo.style.setProperty('--nr-tinta', t.fondo);
    campo.style.setProperty('--nr-bordo', t.inchiostro);
}

/** Toglie la parola: la prossima giocata si disegna sul campo pulito. */
function pulisciScritta(pan) {
    const campo = pan.querySelector('.nr-campo--scritta');
    if (!campo) return;
    campo.classList.remove('nr-campo--scritta');
    campo.querySelector('[data-nr-tracce]').innerHTML = '';
}

/** "VIKINGS TIMEOUT", dalla sigla che usa il referto. */
function testoTimeout(sigla) {
    return `${soprannome(siglaReferto(sigla))} TIMEOUT`;
}

const siglaReferto = (s) => canonAbbr(SIGLE_REFERTO[s] || s);

/** "VIKINGS": l'ultima parola del nome, che sul campo ci sta sempre. */
const soprannome = (sigla) => (getTeamIdentity(sigla)?.name?.split(' ').pop() || sigla).toUpperCase();

/** I timeout rimasti sotto il punteggio: le tre lineette del Live. */
const timeoutHTML = (lato) => `<span class="fst-to" data-nr-to="${lato}"><i></i><i></i><i></i></span>`;

/** Il timeout numero N di una squadra: ne restano tre meno N, due ai supplementari. */
function spendiTimeout(cap, pan, sigla, { periodo, numero }) {
    cap.timeout[sigla === cap.partita.home ? 'home' : 'away'] = Math.max(0, (periodo >= 5 ? 2 : 3) - numero);
    scriviTimeout(cap, pan);
}

function scriviTimeout(cap, pan) {
    for (const lato of ['away', 'home']) {
        pan.querySelectorAll(`[data-nr-to="${lato}"] i`).forEach((el, i) => el.classList.toggle('is-off', i >= cap.timeout[lato]));
    }
}

/** Cosa scrivere sul campo per un evento: "VIKINGS TOUCHDOWN", "63-YARD PUNT". */
function testoEvento(cap, ev) {
    const chi = ev.lato ? soprannome(cap.partita[ev.lato]) : '';
    if (ev.tipo === 'td') return `${chi} TOUCHDOWN`;
    if (ev.tipo === 'safety') return `${chi} SAFETY`;
    if (ev.tipo === 'fg') return `${chi} FIELD GOAL`;
    if (ev.tipo === 'no') return ev.bloccato ? 'BLOCKED KICK' : 'NO GOOD';
    return ev.bloccato ? 'BLOCKED PUNT' : ev.yard ? `${ev.yard}-YARD PUNT` : 'PUNT';
}

/** Il punteggio di chi ha appena segnato batte un colpo, quando la palla arriva. */
function battiPunteggio(pan, lato, ritardo) {
    if (ridotto()) return;
    pan.querySelector(`[data-nr-${lato}]`)?.animate([
        { scale: 1 }, { scale: 1.45, color: '#fbbf24', offset: 0.25 }, { scale: 1.2, color: '#fbbf24', offset: 0.7 }, { scale: 1 },
    ], { duration: 1200, delay: ritardo, easing: 'ease-out' });
}

/** Il touchdown di chi non è dei miei, in una frase: quella di ESPN fino alla meta. */
const fraseMeta = (t) => String(t || '').replace(/^\s*(\([^)]*\)\s*)+/, '').split(/,? TOUCHDOWN/)[0];

/**
 * La giocata in due parole: chi, e cosa ha fatto.
 *
 * Serve quando lo spazio si stringe (tre partite, o due con tante maglie): là
 * il testo integrale di ESPN sono due o tre righe per pannello, e tre pannelli
 * di cronaca non si leggono comunque. Non si taglia la frase di ESPN — anche
 * tagliata resta lunga — si ricostruisce dalle STATISTICHE che il passo porta
 * già con sé, che è l'unico modo di stare in una riga sempre.
 *
 * Il protagonista è chi ha mosso più punti: su un passaggio da touchdown sono
 * in due, e quello che conta è chi l'ha segnato.
 */
function campoGiocata(cap, pan, passo) {
    const tracce = pan.querySelector('[data-nr-tracce]');
    const k = passo.gid != null ? cap.indiceDi?.get(String(passo.gid)) : null;
    if (!tracce || k == null) return;
    const st = statoPartita({
        sigla: '', ...cap.campoSquadre, stato: 'in', tutte: cap.ordinate, scelta: k,
    });
    // Timeout, two-minute warning, fine quarto: niente da disegnare. Resta
    // a schermo l'ultima giocata invece di un campo vuoto per un attimo.
    if (!st.giocate?.length) return;
    /*
     * Le facce solo sulle giocate dei miei: sono la cosa che più attira
     * l'occhio, e su una giocata che non mi riguarda lo porterebbero dove non
     * c'è niente di mio. Il tratto resta, spento (`nr-campo--altri`).
     */
    const mia = passo.tocchi.length > 0;
    // Nella partita con l'elenco le facce solo sui momenti: a mezzo secondo a
    // giocata cambierebbero più in fretta di quanto si leggano.
    const conFacce = cap.elenco ? passo.dwell >= 1000 : mia;
    if (!conFacce && st.giocate[st.giocataIdx]) {
        st.giocate = st.giocate.map((g, i) => (i === st.giocataIdx ? { ...g, fotoDa: '', fotoA: '' } : g));
    }
    const campo = pan.querySelector('[data-nr-campo]');
    campo.classList.toggle('nr-campo--altri', !mia && !cap.elenco && !passo.evento);
    /* L'animazione del Live dura un secondo e mezzo fisso; qui un passo può
       durarne 0,4. Il tratto si disegna in poco più di metà del passo, e
       l'esito compare prima che il passo finisca. */
    /* Touchdown, field goal e punt si scrivono in grande: prima la palla
       arriva, poi la parola si alza, nel colore della squadra. Anche quando
       a segnare è uno dei miei: la festa sta sulla card, e chi guarda il
       campo la parola la cerca lì. */
    const ev = passo.evento;
    if (ev) tingiScritta(campo, ev.tipo === 'no' ? '' : ev.lato ? cap.partita[ev.lato] : passo.attacco);
    const tratto = ev ? Math.min(650, passo.dwell * 0.4) : Math.min(1500, Math.max(220, passo.dwell * 0.55));
    campo.style.setProperty('--nr-trat', `${Math.round(tratto)}ms`);
    campo.classList.toggle('nr-campo--evento', !!ev);
    campo.dataset.evento = ev?.tipo || '';
    tracce.innerHTML = tracceRecapSVG(st, ev ? null : esitoGiocata(st.giocate[st.giocataIdx]))
        + (ev ? cartello(testoEvento(cap, ev)) : '');
}

/** "+17", "TD", "INT": l'esito di una giocata, da scrivere in fondo al tratto. */
function esitoGiocata(g) {
    if (!g) return null;
    if (g.segna) return { testo: g.tipo === 'fg' ? 'FG' : 'TD', cls: 'sc' };
    if (g.persa) return { testo: /intercept/i.test(g.testo) ? 'INT' : /fumble/i.test(g.testo) ? 'FUM' : 'TO', cls: 'to' };
    if (g.tipo === 'fg') return { testo: g.buono ? 'FG' : 'NO GOOD', cls: g.buono ? 'sc' : 'to' };
    if (g.tipo === 'incomplete') return { testo: 'INC', cls: 'none' };
    if (g.tipo === 'kick') return null;           // il volo si legge da sé, il punt ha la parola
    if (g.penalita) return { testo: 'FLAG', cls: 'pen' };
    const y = Math.round(Number(g.yards) || 0);
    return { testo: y > 0 ? `+${y}` : y < 0 ? `\u2212${-y}` : '0', cls: y > 0 ? 'gain' : y < 0 ? 'loss' : 'none' };
}

function riassunto(tocchi) {
    const t = [...tocchi].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts))[0];
    if (!t) return '';
    const s = t.stats || {};
    const n = (k) => Math.round(s[k] || 0);
    const cognome = String(t.nome).split(' ').slice(1).join(' ') || t.nome;
    const td = (k) => (s[k] || 0) > 0 ? 'TD ' : '';

    let cosa = '';
    if (s.rec) cosa = `${n('rec_yds')} yd ${td('rec_td')}catch`;
    else if (s.rush_att) cosa = `${n('rush_yds')} yd ${td('rush_td')}run`;
    else if (s.fg_made) cosa = `${n('fg_att') ? '' : ''}field goal`;
    else if (s.pat_made) cosa = 'extra point';
    else if (s.pass_int) cosa = 'intercepted';
    else if (s.fum_lost) cosa = 'fumble lost';
    else if (s.def_int) cosa = 'interception';
    else if (s.sack) cosa = 'sack';
    else if (s.ret_td || s.def_td) cosa = 'TD';
    else if (s.pass_att) cosa = `${n('pass_yds')} yd ${td('pass_td')}pass`;
    else if (s.targets) cosa = 'target';
    return cosa ? `${cognome} · ${cosa}` : cognome;
}

/* ── Chi si fa male, e se torna ──────────────────────────────────────── */

/** Targhetta, parole per esteso e parole brevi (riassunto) di ogni stato. */
const FISICO = {
    hurt: ['HURT', 'hurt', 'Hurt'],
    quest: ['Q', 'questionable to return', 'Questionable'],
    out: ['OUT', 'out for the rest of the game', 'Out'],
    back: ['BACK', 'back in the game', 'Back'],
};

const cognomeDi = (nome) => String(nome).replace(/ (?:Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').slice(1).join(' ') || nome;

/** "St. Brown · questionable to return (ribs)". */
function fraseFisica({ nome, stato, parola, parte }) {
    const cosa = parola ? `${parola} to return` : FISICO[stato][1];
    return `${cognomeDi(nome)} · ${cosa}${parte && stato !== 'back' ? ` (${parte})` : ''}`;
}

/**
 * L'episodio sulla card. La targhetta RESTA finché lo stato non cambia — è
 * quella che spiega perché uno non fa più punti — e chi è dato fuori si
 * spegne. Il "BACK" invece dura il suo passo: chi sta bene non ha targhetta.
 */
function statoFisico(cap, pan, passo) {
    const { nome, stato, parola } = passo.fisico;
    const card = pan.querySelector(`[data-nr-player="${CSS.escape(nome)}"]`);
    const tag = card?.querySelector('[data-nr-inj]');
    if (!tag) return;
    if (stato === 'back') cap.fuori.delete(nome); else cap.fuori.add(nome);
    card.dataset.fisico = stato;
    tag.textContent = parola === 'doubtful' ? 'D' : FISICO[stato][0];
    if (stato === 'back') {
        setTimeout(() => {
            if (card.dataset.fisico !== 'back') return;   // rifatto male nel frattempo
            delete card.dataset.fisico;
            tag.textContent = '';
        }, passo.dwell);
    }
    if (ridotto()) return;
    tag.animate([
        { scale: 0.4, opacity: 0 }, { scale: 1.5, opacity: 1, offset: 0.3 }, { scale: 1, opacity: 1 },
    ], { duration: 520, easing: 'ease-out' });
}

/**
 * Nel riassunto: una riga per chi ha avuto un problema, coi quarti in cui è
 * successo ("St. Brown (ribs) · Q2 Questionable · Q2 Back · Q3 Out"). Un
 * "Hurt" seguito subito dal questionable è la stessa cosa detta due volte.
 */
function fisiciHTML(capitoli) {
    const per = new Map();
    for (const ep of capitoli.flatMap(c => c.episodi || [])) {
        per.set(ep.nome, [...(per.get(ep.nome) || []), ep]);
    }
    if (!per.size) return '';
    return `
    <ul class="nr-fisici">${[...per].map(([nome, eps]) => {
        const parte = eps.findLast(e => e.parte)?.parte || '';
        const passi = eps.filter((e, i) => !(e.stato === 'hurt' && ['quest', 'out'].includes(eps[i + 1]?.stato)));
        return `<li><b>${esc(cognomeDi(nome))}</b>${parte ? ` (${esc(parte)})` : ''} ${passi.map(e =>
            `<span data-fisico="${e.stato}">${nomePeriodo(e.periodo)} ${e.parola ? 'Doubtful' : FISICO[e.stato][2]}</span>`).join('')}</li>`;
    }).join('')}</ul>`;
}

/** Il ruolo di un titolare, per sapere quali sei voci mettere sull'anello. */
function ruoloDi(cap, nome) {
    const p = cap.titolari.find(x => x.name === nome);
    return (p?.position_in_team || p?.position || '').toUpperCase();
}

/** Il totale di squadra: la somma dei titolari mostrati, non un numero a parte. */
function totale(cap, ms) {
    const el = overlay?.querySelector('[data-nr-total] .nr-pts');
    if (!el) return;
    /* La somma è su TUTTE le partite: il punteggio della squadra fantasy è uno
       solo, e con due gare in contemporanea i suoi titolari stanno di qua e di
       là. Sommando il solo pannello che si è appena mosso, il totale
       ballerebbe fra i due parziali. */
    const somma = attivo.capitoli.reduce(
        (s, c) => s + [...(c.correnti?.values() || [])].reduce((a, v) => a + v, 0), 0);
    const sfida = attivo.sfida;
    if (!sfida?.margine) { contaSu(el, somma, 1, ms); return; }

    // Col margine i totali sono due, e quello in scena è di chi ha i titolari
    // in campo: il mio, o il suo nel replay dell'avversario.
    const { mio, suo } = totaliCorrenti();
    contaSu(overlay.querySelector('[data-nr-tot-mio]'), mio, 1, ms);
    contaSu(overlay.querySelector('[data-nr-tot-suo]'), suo, 1, ms);
    contaMargine(overlay.querySelector('[data-nr-diff]'), mio - suo, ms);
}

/** I due totali di giornata a questo punto del replay. */
function totaliCorrenti() {
    const sfida = attivo.sfida;
    const somma = attivo.capitoli.reduce(
        (s, c) => s + [...(c.correnti?.values() || [])].reduce((a, v) => a + v, 0), 0);
    return {
        mio: sfida.mio.base + (sfida.lato === 'suo' ? 0 : somma),
        suo: sfida.suo.base + (sfida.lato === 'suo' ? somma : sfida.rivaliCorr),
    };
}

/**
 * La race: i due totali che salgono col replay, sotto il campo. Un gradino
 * nuovo solo quando un totale cambia; la linea intanto si allunga fino al
 * cronometro del passo. L'assestamento finale sta a fine partita.
 */
function aggiornaRace(passo) {
    const box = overlay?.querySelector('[data-nr-race]');
    const race = attivo.race;
    if (!box || !race) return;
    const t = passo.kind === 'assesta' ? race.durata : secondiGiocati(passo.periodo, passo.clock);
    if (t == null) return;
    race.ora = Math.max(race.ora, t);
    const { mio, suo } = totaliCorrenti();
    // Chi ha segnato un touchdown in questo passo: i titolari in scena li
    // dicono i tocchi, gli altri `rivaliTd` della sequenza.
    const tdTocchi = passo.tocchi.some(t => Object.entries(t.stats || {}).some(([k, v]) => /_td$/.test(k) && v > 0));
    const td = attivo.sfida.lato !== 'suo' ? [tdTocchi, !!passo.rivaliTd] : [false, tdTocchi];
    [mio, suo].forEach((v, i) => {
        const l = race.lati[i];
        const prima = l.punti.length ? l.punti[l.punti.length - 1].v : l.base;
        if (Math.abs(v - prima) > 0.004) l.punti.push({ t: race.ora, v, td: td[i] });
    });
    box.innerHTML = raceRecapSVG(race);
}

/**
 * Il piede quando conta la sfida: il mio totale, il margine, il suo.
 *
 * Il margine sta in mezzo ed è dal MIO punto di vista sempre, anche nel
 * replay dell'avversario: "+3.2" è quanto sono avanti io. La squadra che
 * stanotte non ha nessuno in campo è spenta — il suo numero non si muoverà.
 */
function margineHTML(sfida) {
    const lato = (t, attr, r = false) => `
        <div class="nr-m-lato${r ? ' nr-m-lato--r' : ''}${t.gioca ? '' : ' is-fermo'}">
            <span class="nr-team">${esc(t.nome)}</span>
            <b class="nr-pts" style="color:${t.tinta}" ${attr}><span class="pts-val">${fmt(t.base)}</span></b>
        </div>`;
    return `
        ${lato(sfida.mio, 'data-nr-tot-mio')}
        <div class="nr-m-centro">
            <b class="nr-m-diff" data-nr-diff></b>
            <span class="nr-m-et">Margin</span>
        </div>
        ${lato(sfida.suo, 'data-nr-tot-suo', true)}`;
}

/**
 * Il margine che scorre, col segno. Non passa da `contaSu` perché il segno
 * cambia a metà strada quando c'è un sorpasso, e il colore con lui: verde
 * avanti, rosso dietro, neutro in parità.
 */
function contaMargine(el, a, ms = 700) {
    if (!el) return;
    const da = Number(el.dataset.v ?? a);
    const scrivi = (v) => {
        const r = Math.round(v * 10) / 10;
        el.textContent = r > 0 ? `+${fmt(r)}` : r < 0 ? `\u2212${fmt(-r)}` : '0.0';
        el.classList.toggle('is-avanti', r > 0);
        el.classList.toggle('is-dietro', r < 0);
    };
    el.dataset.v = String(a);
    const mio = String(++_gen);
    el.dataset.gen = mio;
    if (da === a || ridotto() || !ms) { scrivi(a); return; }
    const t0 = performance.now();
    const step = (ora) => {
        if (!attivo || attivo.spento || el.dataset.gen !== mio) return;
        const k = Math.min(1, (ora - t0) / ms);
        scrivi(da + (a - da) * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

/**
 * Il numero sale invece di cambiare di colpo.
 *
 * Scrive sempre dentro `.pts-val` quando c'è, come nel Live: quel figlio esiste
 * proprio perché il conteggio non cancelli quello che gli sta accanto.
 */
let _gen = 0;
function contaSu(el, a, decimali = 1, ms = 700) {
    if (!el) return;
    const num = el.querySelector('.pts-val') || el;
    const scrivi = (v) => { num.textContent = decimali ? fmt(v) : String(Math.round(v)); };
    const da = parseFloat(num.textContent) || 0;
    /*
     * Ogni conteggio marca l'elemento con un gettone, e si ferma se nel
     * frattempo qualcun altro l'ha marcato.
     *
     * Senza, due conteggi sullo stesso numero vanno avanti INSIEME e se lo
     * scrivono a vicenda a ogni fotogramma: il numero balla fra due valori
     * invece di salire. Con i passi lunghi non si vedeva — 700ms di
     * animazione dentro 1,5s di passo — ma basta una giocata veloce
     * (`DWELL.passa`, e i blocchi compressi al pavimento) e i due si
     * accavallano.
     */
    const mio = ++_gen;
    num.dataset.gen = String(mio);
    if (da === a || ridotto() || !ms) { scrivi(a); return; }
    const t0 = performance.now();
    const step = (ora) => {
        if (!attivo || attivo.spento) return;
        if (num.dataset.gen !== String(mio)) return;   // superato da un conteggio piu' nuovo
        const k = Math.min(1, (ora - t0) / ms);
        scrivi(da + (a - da) * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step); else scrivi(a);
    };
    requestAnimationFrame(step);
}

/**
 * I punti guadagnati, accanto alla card di chi li ha fatti.
 *
 * Un solo stile per tutti — niente riquadro, cifre luminose — che è quello che
 * si vedeva solo sul touchdown. Prima ce n'erano due: la pillola scura sulla
 * card per i punti normali e il numero grande di `live-fx` per chi segnava,
 * e sullo stesso schermo si leggevano come due cose diverse. `grosso` cambia
 * solo la misura: un touchdown resta più grande di una ricezione da otto yard.
 */
function etichetta(card, delta, dwell, grosso = false) {
    if (ridotto()) return;
    const tag = document.createElement('span');
    tag.className = `nr-pop ${delta > 0 ? 'pos' : 'neg'}${grosso ? ' nr-pop--grosso' : ''}`;
    tag.textContent = `${delta > 0 ? '+' : ''}${delta.toFixed(2)}`;
    card.appendChild(tag);
    tag.animate([
        { transform: 'translateY(10px) scale(0.7)', opacity: 0 },
        { transform: 'translateY(-4px) scale(1.12)', opacity: 1, offset: 0.18 },
        { transform: 'translateY(-6px) scale(1)', opacity: 1, offset: 0.6 },
        { transform: 'translateY(-20px) scale(0.92)', opacity: 0 },
    ], { duration: Math.max(650, dwell * 0.8), easing: 'ease-out' })
        .onfinish = () => tag.remove();
}

/**
 * Quanto può durare la festa: il passo che l'ha chiesta.
 *
 * Timbro e fumetto li accorcia `sparaEffetto` stessa (`opzioni.durata`), che è
 * il meccanismo del Live — passandogli quanto tempo ha, si ridimensiona da
 * sola. Qui si aggiunge solo quello che non sa fare: una sola ondata di
 * coriandoli e un lampo solo.
 */

/**
 * Le misure della festa, tagliate per un replay che corre.
 *
 * `live-fx.js` è tarato sul Live, dove si guarda in diretta: dieci secondi di
 * fuochi e cinque di timbro non coprono niente perché sotto non scorre nulla.
 * Qui invece il passo dopo arriva in due secondi, e una festa lunga restava
 * addosso alle giocate seguenti — che passavano senza che si vedessero.
 *
 * Quindi: UNA sola ondata di coriandoli invece di quattro (la "flashata"), il
 * timbro che se ne va con il passo e nessun fumetto — la battuta non fa in
 * tempo a leggersi e ruba il posto al timbro. I campi che non si toccano
 * restano quelli del Live.
 */
const FESTA_CORTA = {
    dura: 1500, ondate: 1, razzi: 0, ogni: 0,
    // Una flashata sola. Il `forte` del Live sono tre colpi su 900ms: dentro
    // una festa da un secondo e mezzo lo schermo resta acceso più della metà
    // del tempo, e sotto la scena non si vede più niente.
    lampo: { picco: 0.5, dur: 300, colpi: 1 },
};

function accorcia(spec) {
    if (!spec) return null;
    return { ...spec, ...FESTA_CORTA, dice: null };
}

/**
 * Coriandoli, fuochi, timbro: gli stessi di `live-fx.js`, non una copia.
 *
 * La spec arriva già calcolata da `mostra` (`effettoPer` vuole un evento nella
 * forma degli scontrini del Live, `changes: [{key, delta}]`, che è esattamente
 * ciò che la sequenza prepara in `cambi`). Il protagonista è chi ha mosso più
 * punti nella giocata: su un touchdown su passaggio sono in due, e la festa va
 * a chi l'ha segnato.
 *
 * Il livello si monta sul palco e non sul campo, perché
 * `sparaEffetto` cerca `.live-stage` per abbassare tutto il resto attorno al
 * protagonista — ed è il motivo per cui la scena porta quella classe.
 */
function festeggia(pan, spec, protagonista, dwell) {
    const stage = pan?.querySelector('[data-nr-stage]');
    const layer = montaLivello(stage);
    if (!layer) return;
    const card = pan.querySelector(`[data-nr-player="${CSS.escape(protagonista)}"]`);
    if (!card) return;
    /*
     * Zero punti di proposito: il numero lo mette già `etichetta()` accanto
     * alla card, e `live-fx` ne disegnerebbe un secondo dentro il suo livello,
     * lontano da chi l'ha segnato.
     *
     * `durata` è quanto tempo ha la festa prima che il passo cambi: timbro e
     * fumetto si accorciano da soli per starci dentro. Senza, resterebbero
     * addosso alle giocate seguenti — che intanto scorrono senza vedersi.
     */
    sparaEffetto(layer, card, spec, colori(), 0, { durata: dwell });
}

/** I colori della festa: quelli della squadra del cuore più il giallo del Live. */
function colori() {
    const p = TEAM_PALETTE[squadraPreferita()];
    return [p?.bright || '#f5c518', '#f5c518', '#ffffff', '#ff7a45', '#7ee787'];
}

/* ============================================================
   5. L'ATTACCO ALL'AVVIO
   ============================================================ */

/**
 * Il punto d'ingresso: lo chiama `boot()` in app.js.
 *
 * Due tempi, e l'ordine conta: il sipario si alza subito e in modo sincrono,
 * la risoluzione va dietro. Chi non ha una squadra del cuore, o ha già
 * guardato oggi, non si accorge che questo modulo esista.
 */
export function avviaNightRecap() {
    if (!alzaSipario()) return;
    // Il `catch` c'è perché nessun errore qui dentro deve lasciare il sipario
    // alzato: sotto c'è tutto il sito.
    risolviNightRecap().catch(e => {
        console.warn('[night-recap] interrotto:', e?.message || e);
        chiudi();
    });
}

/* ============================================================
   6. GLI AGGANCI DEL BANCO DI PROVA

   Servono a `preview-night-recap.html`, che importa QUESTO modulo e non una
   sua copia: il replay che si guarda là è lo stesso che va in onda il martedì
   mattina, effetti compresi. Se questi agganci si rompono se ne accorge il
   banco, che è il punto.

   Non toccano MAI il segnalibro: provare la scena non deve consumare il
   replay vero, né marcare come viste partite che uno non ha visto.
   ============================================================ */

/**
 * Mostra solo il caricamento — lo stesso `.loading-state` che vede chi apre
 * il sito e un replay sta per deciderlo — senza risolvere niente. Resta a
 * schermo finché non arriva `anteprimaChiudi()`: serve a guardare con calma
 * cosa c'è PRIMA che `raccogli()` sappia se c'è un replay o no, cosa che nel
 * sito dura solo una manciata di secondi.
 */
export function anteprimaCaricamento() {
    if (overlay) chiudi();
    montaOverlay();
    return true;
}

/**
 * Manda in onda dei capitoli già pronti, a comando.
 *
 * @param {Array}    capitoli  [{ partita, titolari, week, mia, sequenza }]
 * @param {boolean}  manuale   true = un passo per volta (`anteprimaPasso`)
 * @param {Function} onPasso   richiamata a ogni passo mandato in scena
 */
export function anteprimaRecap(capitoli, { manuale = false, onPasso = null, campo = true } = {}) {
    if (!capitoli?.length) return false;
    if (overlay) chiudi();
    montaOverlay();
    overlay.classList.remove('nr-overlay--sipario');
    riproduci(capitoli, [], 0, { manuale, onPasso, campo });
    return true;
}

/** Un passo avanti, in modalità manuale. Torna false quando è finita. */
export function anteprimaPasso() {
    if (!attivo?.manuale) return false;
    const finita = attivo.passo >= attivo.linea.passi.length;
    avanza();
    return !finita;
}

/** Da manuale a corsa libera, e viceversa. */
export function anteprimaAuto(auto) {
    if (!attivo) return;
    attivo.manuale = !auto;
    clearTimeout(attivo.timer);
    if (auto) avanza();
}

/** Chiude la scena del banco di prova. */
export function anteprimaChiudi() {
    document.removeEventListener('keydown', tasti);
    chiudi();
}
