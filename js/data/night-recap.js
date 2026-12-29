/**
 * Night Recap — il replay accelerato delle partite di notte.
 *
 * Qui dentro non c'e' DOM e non ci sono richieste di rete: si ricevono il
 * calendario NFL, le formazioni e le giocate, e ne esce una SEQUENZA di passi
 * che la sezione riproduce uno dopo l'altro. Tenere i conti separati dal
 * disegno serve a poter cambiare il ritmo senza toccare l'animazione, e a
 * poter provare la sequenza senza un browser.
 *
 * ── Cos'e' "di notte" ───────────────────────────────────────────────────
 *
 * Il turno primetime, e lo si riconosce dall'ORA ITALIANA del kickoff: dopo la
 * mezzanotte. Non dal giorno della settimana, che non basta — di solito sono
 * giovedi', domenica e lunedi', ma a dicembre si gioca anche il sabato e il
 * giorno di Natale.
 *
 *   Thursday Night   20:15 ET → 02:15 italiane   ✓
 *   Sunday Night     20:20 ET → 02:20 italiane   ✓
 *   Monday Night     20:15 ET → 02:15 italiane   ✓
 *   tardo pomeriggio 16:25 ET → 22:25 italiane   ✗  (in diretta sul Live)
 *   Londra            9:30 ET → 15:30 italiane   ✗
 *
 * Il margine regge anche i cambi di ora legale, che sfasano ET e Roma di
 * un'ora per due settimane a fine ottobre: il primetime scivola all'01:15 e la
 * fascia del pomeriggio al 21:25, e restano dalle parti giuste della
 * mezzanotte. Nessuna partita NFL comincia mai fra le 03:00 e le 07:00
 * italiane, quindi la finestra si chiude la' senza tagliare niente.
 */

import { scorePlay } from './scoring.js?v=594';
import { direzioneGiocata, cartelloGiocata } from '../ui/field-strip.js?v=196';

/** Kickoff in questa fascia di ore italiane = turno di notte. */
const NOTTE_DA = 0;
const NOTTE_A = 7;

/**
 * Il pavimento del cancello 2 di `valeTentare`, SOLO per quando non si sa
 * ancora quando finisce la partita in esame. Non e' `NOTTE_A`: quella
 * delimita quali KICKOFF contano come "di notte" (vedi `eDiNotte`), questa
 * stima quando una notte tipica FINISCE — due domande diverse che il valore
 * 7 rispondeva entrambe per coincidenza. Un Monday Night delle 20:15 ET
 * finisce verso le 5:30 italiane (kickoff + le 3h15 di `GAME_DURATION_MS`
 * in nfl-schedule.js): 6 lascia mezz'ora di margine senza tenere il sipario
 * chiuso fino alle 7 quando la partita e' finita da un pezzo.
 */
const CANCELLO_ORA_FLOOR = 6;

/**
 * Quanto resta "rivedibile" una partita dopo che e' finita.
 *
 * Serve perche' il segnalibro nasce vuoto: senza questa finestra, la prima
 * apertura da un browser nuovo troverebbe "mai viste" TUTTE le partite di
 * notte delle settimane in esame e le metterebbe in fila — provato, e infatti
 * il primo replay partiva dalla week 2 mentre era in corso la 3.
 *
 * Quarantotto ore, non di piu' e non di meno: il Thursday Night finisce verso
 * le 5 del mattino di venerdi', e chi apre il sito sabato lo vede ancora; il
 * Monday Night copre martedi' e mercoledi'. Piu' in la' non e' piu' "stanotte",
 * e' archivio — e per l'archivio c'e' il Game Center. Le partite scadute non
 * si buttano: si segnano come viste, cosi' non tornano a galla domani.
 */
export const FRESCHEZZA_MS = 48 * 60 * 60 * 1000;

/** Se una partita finita e' ancora abbastanza fresca da valere un replay. */
export function eFresca(fine, ora = Date.now()) {
    const t = fine instanceof Date ? fine.getTime() : Number(fine);
    return Number.isFinite(t) && ora - t <= FRESCHEZZA_MS;
}

/** L'ora italiana (0-23) di un istante. */
function oraRomana(d) {
    const q = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(q.getTime())) return -1;
    return Number(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Rome', hour: '2-digit', hour12: false,
    }).format(q));
}

/** Il giorno italiano di un istante, come 'YYYY-MM-DD'. Serve al segnalibro. */
export function giornoRomano(d = new Date()) {
    const f = (o) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', ...o }).format(d);
    return f({ year: 'numeric', month: '2-digit', day: '2-digit' });
}

/**
 * Di piu' partite mai viste si tiene solo l'ULTIMA notte: { ultime, vecchie }.
 * Il martedi' chi non aveva aperto il lunedi' vedeva il Sunday Night mischiato
 * al Monday Night (o al suo posto): il replay e' "stanotte", non l'arretrato.
 */
export function ultimaNotte(partite) {
    const ultima = partite.map(p => giornoRomano(p.start)).sort().at(-1);
    return {
        ultime: partite.filter(p => giornoRomano(p.start) === ultima),
        vecchie: partite.filter(p => giornoRomano(p.start) !== ultima),
    };
}

/** Se il kickoff cade nella fascia notturna italiana. */
export function eDiNotte(start) {
    const h = oraRomana(start);
    return h >= NOTTE_DA && h < NOTTE_A;
}

/**
 * Le partite di notte GIA' CONCLUSE di una settimana.
 *
 * `schedule` e' la mappa di `getWeekSchedule`, che ha una riga per SQUADRA:
 * due righe per partita, ognuna col punto di vista suo. Qui si torna alla
 * partita, e casa/trasferta si leggono dalla forma dell'avversario — "BUF" in
 * casa, "@BUF" fuori (vedi `getWeekSchedule`).
 *
 * Solo `state === 'post'`: di una partita in corso c'e' il Live, e il replay
 * di mezza partita mostrerebbe un totale che non e' quello vero.
 */
export function partiteDiNotte(schedule) {
    if (!schedule) return [];
    const per = new Map();
    for (const [abbr, g] of schedule) {
        if (!g?.eventId || g.state !== 'post' || !eDiNotte(g.start)) continue;
        const casa = !String(g.opponent || '').startsWith('@');
        const chiave = String(g.eventId);
        const riga = per.get(chiave) || { eventId: chiave, start: g.start, end: g.end };
        if (casa) { riga.home = abbr; riga.homeScore = g.score; riga.awayScore = g.oppScore; }
        else { riga.away = abbr; riga.awayScore = g.score; riga.homeScore = g.oppScore; }
        per.set(chiave, riga);
    }
    return [...per.values()]
        .filter(p => p.home && p.away)
        .sort((a, b) => a.start - b.start);
}

/* ============================================================
   SEGNALIBRO — cosa e' gia' stato visto
   ============================================================ */

/**
 * NON passa da `utils/storage.js` di proposito, come `topina-live-preseason`
 * nel Live: non e' una cache, e' lo stato di chi guarda. Una cache si puo'
 * buttare via perche' si riscarica; questo se sparisce fa rivedere un replay
 * gia' visto, che e' esattamente la cosa che deve impedire. Sono un centinaio
 * di byte: `visti` tiene le ultime venti partite e basta.
 */
const CHIAVE = 'topina-recap-v1';
const MAX_VISTI = 20;

export function segnalibro() {
    try {
        const raw = localStorage.getItem(CHIAVE);
        const s = raw ? JSON.parse(raw) : null;
        return {
            visti: Array.isArray(s?.visti) ? s.visti.map(String) : [],
            tentato: s?.tentato || '',
            tentatoAl: Number(s?.tentatoAl) || 0,
            prossimaFine: Number(s?.prossimaFine) || 0,
        };
    } catch {
        return { visti: [], tentato: '', tentatoAl: 0, prossimaFine: 0 };
    }
}

function scriviSegnalibro(s) {
    try {
        localStorage.setItem(CHIAVE, JSON.stringify({
            visti: s.visti.slice(0, MAX_VISTI),
            tentato: s.tentato || '',
            tentatoAl: s.tentatoAl || 0,
            prossimaFine: s.prossimaFine || 0,
        }));
    } catch { /* storage pieno o bloccato: si rivedra' il replay, pazienza */ }
}

/**
 * Segna delle partite come riviste, e con loro il momento in cui finisce la
 * prossima partita di notte: e' proprio qui che si sa che tutto il noto e'
 * stato visto, e quindi che fino a quel momento non puo' nascere niente di
 * nuovo da rivedere.
 */
export function segnaViste(eventIds, prossimaFine = 0) {
    const s = segnalibro();
    s.visti = [...new Set([...eventIds.map(String), ...s.visti])];
    if (prossimaFine) s.prossimaFine = prossimaFine;
    scriviSegnalibro(s);
}

/**
 * Segna che oggi si e' gia' guardato (cancello 1).
 *
 * `prossimaFine` si scrive SOLO quando non c'era niente da rivedere. Se invece
 * un replay c'era, lo segnera' `segnaViste` a replay concluso: scrivendolo
 * anche qui, chi chiude la pagina a metà si ritroverebbe il cancello 3 chiuso
 * fino alla partita di notte successiva, e quel replay non l'avrebbe piu'
 * rivisto — perso in silenzio, che e' il modo peggiore di perdere qualcosa.
 */
export function segnaTentativo(prossimaFine = 0) {
    const s = segnalibro();
    s.tentato = giornoRomano();
    s.tentatoAl = Date.now();
    if (prossimaFine) s.prossimaFine = prossimaFine;
    scriviSegnalibro(s);
}

/**
 * Se vale la pena andare a vedere se c'e' un replay da fare — deciso SENZA
 * rete, perche' la risposta serve prima che la home disegni.
 *
 * Due cancelli, non tre: il vero controllo "e' ancora in corso?" non si puo'
 * fare qui (ci vorrebbe il tabellone, cioe' una richiesta di rete, e questa
 * funzione deve restare sincrona), ma se `prossimaFine` lo sa gia' — imparato
 * durante una visita precedente, guardando quando finisce la prossima
 * partita di notte ancora da giocare — ci si fida di quello ANCHE PRIMA
 * dell'ora fissa:
 *
 *  1. una volta al giorno. Chi apre il sito sei volte in una mattina vede il
 *     replay la prima e poi piu'. Fa eccezione una partita di notte finita DOPO
 *     l'ultimo tentativo: aprendo il sito a mezzanotte e mezza di martedi' il
 *     tentativo del giorno era speso, e il replay del Monday Night, finito alle
 *     5:30, non partiva piu' (29/12/2026);
 *  2. se `prossimaFine` e' noto, decide lui e basta: partita ancora da
 *     finire → non si apre nulla, qualunque ora sia; partita che per stima
 *     dovrebbe essere gia' finita → si apre, anche alle 6:05. E' il cancello
 *     che tiene il mercoledi' pulito (senza, ogni giorno ci sarebbe un lampo
 *     di sipario prima di scoprire che non c'era niente da rivedere) ed e'
 *     anche quello che smette di bloccare un Monday Night finito da un pezzo
 *     solo perche' non sono ancora le 7.
 *     Solo se `prossimaFine` non si sa ancora (prima volta, o segnalibro
 *     azzerato) si ripiega sull'ora fissa (`CANCELLO_ORA_FLOOR`): prima di
 *     quella, una partita puo' essere ancora in corso, e li' c'e' il Live.
 */
export function valeTentare(ora = new Date()) {
    const s = segnalibro();
    const t = ora.getTime();
    if (s.prossimaFine && t >= s.prossimaFine && s.tentatoAl < s.prossimaFine) return true;
    if (s.tentato === giornoRomano(ora)) return false;
    if (s.prossimaFine) return ora.getTime() >= s.prossimaFine;
    if (oraRomana(ora) < CANCELLO_ORA_FLOOR) return false;
    return true;
}

/* ============================================================
   LA SEQUENZA — le giocate diventano passi da riprodurre
   ============================================================ */

/**
 * Quanto sta a schermo ogni tipo di passo. Sono i numeri del RITMO, e stanno
 * qui tutti insieme apposta: cambiare la sensazione del replay dev'essere
 * cambiare una riga, non rincorrere dei `setTimeout` dentro l'animazione.
 *
 * Il passo di un touchdown e' il piu' lungo perche' il timbro di `live-fx.js`
 * resta cinque secondi: uscendo prima si leggerebbe "TOUCHDO" e via. I
 * coriandoli invece durano dieci secondi e possono sbordare sui passi dopo —
 * e' voluto, tiene la festa addosso mentre la giornata riprende a correre.
 */
const DWELL = {
    /*
     * Il touchdown dura meno di prima (era 4,2s).
     *
     * La festa di `live-fx.js` è tarata sul Live, che è in diretta: dieci
     * secondi di fuochi e cinque di timbro là non coprono niente, qui si
     * mangiavano le tre giocate successive — che intanto scorrevano sotto
     * senza che si vedessero. Il recap passa le sue misure corte
     * (`FESTA_CORTA` in sections/night-recap.js) e il passo si accorcia con
     * loro: la festa finisce dentro il suo passo, non addosso ai prossimi.
     */
    /*
     * I tre passi con la festa durano quanto la festa, non meno.
     *
     * Il cronometro si FERMA mentre l'animazione va (come in diretta, dove
     * dopo un touchdown l'orologio è spento) e riparte al passo dopo: se il
     * passo finisse prima dell'animazione, il tempo ripartirebbe con i
     * coriandoli ancora per aria. La festa più lunga è quella col timbro —
     * 350 ms di entrata + 1200 di tenuta + 700 di uscita = 2250 — e questi
     * numeri le stanno sopra. Cambiando `FESTA_CORTA` in sections/
     * night-recap.js vanno rifatti i conti qui.
     */
    td: 2600,
    calcio: 2350,
    colpo: 2350,
    normale: 1500,
    // Lo stacco di fine quarto: il campo si abbassa e resta il cartello.
    quarto: 2000,
    // Il blocco compresso NON ha una durata fissa: vedi `durataSalto`.
    salto: 700,
    assesta: 1700,
    // Solo senza compressione: una giocata in cui non c'e' nessuno dei miei.
    // Si vede scorrere il testo, il tabellone e il possesso, e via.
    passa: 420,
    // Uno dei titolari si fa male, è in dubbio, è fuori, rientra: la partita
    // si ferma il tempo di leggerlo (vedi data/infortuni-partita.js).
    fisico: 2200,
    // La palla cambia squadra: la fascia sul campo (vedi `cambioPossesso`).
    possesso: 950,
    // La partita senza nessuno dei miei, seguita con l'elenco delle due
    // squadre: ogni giocata si legge, quindi dura più di un `passa`.
    segue: 520,
    segueTd: 2000,
    segueColpo: 1300,
    // Il punt spiega il cambio di possesso che arriva subito dopo: la parabola
    // deve avere il tempo di arrivare.
    punt: 1600,
    // Il field goal di chi non è dei miei: palla, poi la scritta.
    segueFg: 1700,
    // Le parole in piedi sul campo: l'intervallo, gli altri fine quarto
    // (`quarto`, qui sopra), e le interruzioni dentro il quarto.
    fineQuarto: 1500,
    cartello: 1200,
    timeout: 850,
};

/**
 * Quanto tempo di partita passa in un secondo di schermo, dentro un blocco
 * compresso.
 *
 * Nasce da un difetto vero: il blocco durava 700 ms FISSI, che coprisse tre
 * giocate o trentasei. L'ultimo blocco prima dell'intervallo si mangiava
 * cinque minuti di partita in mezzo secondo, e il cronometro sembrava saltare
 * da 5:00 a HALFTIME invece di scorrere.
 *
 * Legandolo ai minuti coperti il tempo scorre anche quando non succede niente,
 * che è il punto. Il pavimento serve a un blocco da dieci secondi (se no non
 * si vedrebbe affatto), il tetto a una pausa lunghissima — senza, una
 * traversata di sei minuti si prenderebbe da sola un decimo del replay.
 */
const RITMO_SALTO = 110;
const SALTO_MIN = 520;
const SALTO_MAX = 4200;

/**
 * Secondi di partita ancora da giocare a quella giocata (per misurare le
 * distanze, e per ORDINARE le giocate in `intreccia`).
 *
 * Nei supplementari il numero va sotto zero, e deve: è "dopo la fine del
 * tempo regolamentare". Prima c'era un `Math.max(0, …)` che dava a una
 * giocata dell'OT a 9:17 la stessa chiave di una del 4° quarto a 9:17, e
 * `intreccia` le mescolava — successo il 2026-10-16 su SEA-DEN (17-14 in OT):
 * il tabellone saltava fra 3-14 e 14-14 a ogni passo, e il replay finiva a
 * Q4 0:00 perché l'overtime era già andato in onda dentro il quarto.
 * Ogni periodo supplementare vale 900 secondi qualunque sia la sua durata
 * (10 minuti in stagione, 15 ai playoff): basta per l'ordine, e un OT da
 * dieci minuti comincia a −300 invece che a 0.
 */
export function restante(g) {
    const m = String(g.clock || '').match(/^(\d+):(\d{2})$/);
    if (!m || g.period == null) return null;
    return (4 - g.period) * 900 + Number(m[1]) * 60 + Number(m[2]);
}

/** Quanto sta a schermo un blocco, dati i secondi di partita che copre. */
function durataSalto(coperto) {
    if (!Number.isFinite(coperto) || coperto <= 0) return SALTO_MIN;
    return Math.round(Math.min(SALTO_MAX, Math.max(SALTO_MIN, (coperto / RITMO_SALTO) * 1000)));
}

/** Il tetto di durata di tutto il replay. Oltre, si comprime. */
export const BUDGET_MS = 75000;

/** Secondi di gioco di una partita regolamentare: quattro quarti da quindici. */
const REGOLAMENTARE = 3600;

const secondiClock = (c) => {
    const m = String(c || '').match(/^(\d+):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Quanto è durata davvero una partita, in secondi di gioco.
 *
 * Serve al budget: il replay copre i 60 minuti regolamentari in un tempo
 * fisso, e un SUPPLEMENTARE è tempo in più che va raccontato in proporzione —
 * non schiacciato dentro lo stesso spazio, che vorrebbe dire correre di più
 * proprio nel finale che uno vuole vedere.
 *
 * La durata del periodo supplementare non si dà per scontata: si legge dal
 * cronometro più alto osservato lì dentro (10 minuti in stagione regolare,
 * 15 ai playoff), col minimo dei 600 secondi se le giocate iniziali mancano.
 */
export function tempoDiGioco(giocate) {
    const per = new Map();
    for (const g of giocate || []) {
        const s = secondiClock(g.clock);
        if (s == null || g.period == null) continue;
        const v = per.get(g.period) || { max: 0, min: Infinity };
        v.max = Math.max(v.max, s);
        v.min = Math.min(v.min, s);
        per.set(g.period, v);
    }
    let extra = 0;
    for (const [p, v] of per) {
        if (p < 5) continue;                       // 1-4 sono i quarti regolamentari
        const durata = Math.max(v.max, 600);
        extra += Math.max(0, durata - v.min);
    }
    return REGOLAMENTARE + extra;
}

/**
 * Di quanto allungare il budget per i supplementari.
 *
 * Proporzione secca sul tempo di gioco: una partita finita al 4° quarto vale
 * 1, una con dieci minuti di overtime vale 4200/3600 = 1,167 — cioè venti
 * secondi in più sui centoventi. Con più partite comanda la più lunga: le
 * gare scorrono INSIEME sullo stesso cronometro, e il replay finisce quando
 * finisce l'ultima.
 */
export function fattoreSupplementari(perPartita) {
    const q = (perPartita || []).map(g => tempoDiGioco(g) / REGOLAMENTARE);
    return q.length ? Math.max(1, ...q) : 1;
}

/**
 * La sfida si decide stanotte? Vero se, a partite di notte finite, nessun
 * titolare di nessuna delle due squadre ha ancora da giocare (o sta giocando).
 *
 * Non è "l'ultima partita della settimana NFL": se lunedì non gioca nessuno
 * dei nostri, la decisiva è il Sunday Night. Guarda lo stato del tabellone
 * NFL di ogni titolare (`game_state`); chi non ha partita (bye, slot vuoto)
 * ha lo stato vuoto e non tiene aperto niente.
 */
export function eDecisiva(...squadre) {
    return !squadre.some(t => (t?.starters || [])
        .some(p => p.game_state === 'pre' || p.game_state === 'in'));
}

/** Quanti momenti "pieni" al massimo, prima di comprimere. */
const MAX_MOMENTI = 16;

/** Sotto questo scarto l'assestamento e' arrotondamento, non una giocata mancante. */
const SOGLIA_SCARTO = 0.05;

/**
 * Di che tipo e' una giocata per i miei, e quanto vale la pena fermarsi.
 *
 * Il `peso` non e' i punti: un intercetto costa due punti e un touchdown ne
 * vale sei, ma sono entrambi momenti da vedere, mentre una ricezione da otto
 * yard vale piu' punti di un sack e conta molto meno. I momenti "obbligati"
 * (peso ≥ 100) non vengono MAI compressi, nemmeno se la giornata e' lunga:
 * sono esattamente le giocate per cui uno guarda un replay.
 */
function classifica(tocchi) {
    let peso = 0, tipo = 'normale';
    for (const t of tocchi) {
        const s = t.stats || {};
        const ha = (...k) => k.some(x => (s[x] || 0) > 0);
        if (ha('pass_td', 'rush_td', 'rec_td', 'def_td', 'ret_td', 'fum_td', 'def_ret_td')) {
            return { peso: 1000, tipo: 'td' };
        }
        if (ha('fg_made', 'fg_50_plus', 'safety')) { peso = Math.max(peso, 400); tipo = 'calcio'; }
        else if (ha('pass_int', 'fum_lost', 'def_int', 'sack')) { peso = Math.max(peso, 300); tipo = 'colpo'; }
        else peso = Math.max(peso, Math.abs(t.pts));
    }
    return { peso, tipo };
}

/**
 * Il contesto da tabellone NFL di una giocata: down, distanza e punto del
 * campo, come li scrive la grafica della diretta.
 *
 * La posizione si ricava da `toEZ` (quanto manca alla end zone avversaria),
 * che è l'unico campo su cui si può ragionare senza indovinare l'orientamento
 * — vedi la nota in `normalizePlay` di nfl-plays.js. Da lì al modo in cui la
 * si scrive in TV ("GB 34") servono due passaggi:
 *
 *   toEZ ≤ 50  →  la palla è nella METÀ avversaria, alla yard line `toEZ`,
 *                 e la metà porta il nome di chi difende;
 *   toEZ > 50  →  è nella propria metà, alla yard line `100 - toEZ`.
 *
 * A 50 esatti le due scritture coincidono e la TV scrive "50": il ramo ≤ 50
 * ci arriva da solo.
 */
function contesto(g, siglaDi) {
    const difesa = siglaDi(g.defenseTeamId) || '';
    const attacco = siglaDi(g.offenseTeamId) || '';
    let campo = '';
    if (g.toEZ != null) {
        const dentro = g.toEZ <= 50;
        const yard = dentro ? g.toEZ : 100 - g.toEZ;
        const lato = dentro ? difesa : attacco;
        campo = yard === 50 ? '50' : `${lato} ${yard}`.trim();
    }
    return {
        down: g.down ?? null,
        distanza: g.distance ?? null,
        // "1st & Goal" quando la distanza da fare supera quello che manca alla
        // meta: scriverlo "1st & 15" da dentro le 8 yard sarebbe sbagliato.
        goal: g.toEZ != null && g.distance != null && g.distance >= g.toEZ,
        campo,
        difesa,
        // Il dato grezzo, oltre al testo già pronto: serve alla barra di
        // posizione campo, che deve sapere la yard esatta e non solo la sua
        // scrittura ("ATL 35") per piazzare la tacca.
        toEZ: g.toEZ ?? null,
        challenge: challengePerso(g),
    };
}

/** I cambiamenti nella forma che `effettoPer` di live-fx sa leggere. */
function cambiamenti(tocchi) {
    const out = [];
    for (const t of tocchi) {
        for (const [k, v] of Object.entries(t.stats || {})) {
            if ((v || 0) > 0) out.push({ key: k, delta: v });
        }
    }
    return out;
}

/**
 * Le giocate di UNA partita diventano una sequenza di passi.
 *
 * Due tipi di passo, e la differenza e' tutto il ritmo:
 *
 *  - `gioca` — un momento. Si vede il testo dell'azione, i punti che escono
 *    dal giocatore, e la festa se la merita.
 *  - `salta` — un blocco di giocate compresso in un passo solo. I punti ci
 *    sono comunque (il totale del giocatore non deve MAI saltare un pezzo),
 *    ma arrivano tutti insieme e senza effetti, mentre il tabellone NFL
 *    avanza. E' il "tempo accelerato": si corre dove non succede niente di mio.
 *
 * In coda, `assesta`: lo scarto fra il totale UFFICIALE del giocatore e la
 * somma delle giocate ricostruite. Stessa scelta di `costruisciRace` in
 * live-race.js, per la stessa ragione — il ricalcolo per giocata non e' il
 * punteggio ufficiale (i punti concessi da una difesa si assegnano a fine
 * partita, qualche tipo di giocata raro manca, ESPN a volte rettifica). Senza
 * questo passo il replay finirebbe su un numero diverso da quello che il sito
 * mostra due secondi dopo, ed e' il genere di incoerenza che fa perdere
 * fiducia in tutto il resto.
 *
 * @param {Array}    giocate  le giocate della partita (da fetchPlays, all: true)
 * @param {Array}    titolari i MIEI titolari che giocavano in questa partita
 * @param {Function} chiE     (contributo di scorePlay) → titolare | null
 * @param {Function} siglaDi  (id squadra ESPN) → sigla, per sapere chi attacca
 * @param {number}   budget   millisecondi a disposizione
 * @param {Object}   [rivali] `{ titolari, chiE }` dell'ALTRA squadra della
 *                   sfida, quando a schermo c'è il margine: i loro punti si
 *                   contano giocata per giocata (`passo.rivali`, la quota di
 *                   quel passo) ma non diventano mai momenti né card — il
 *                   replay resta di chi è. Anche loro finiscono assestati sul
 *                   totale ufficiale, o il margine dell'ultimo passo non
 *                   sarebbe quello vero.
 * @param {boolean}  [possessi] uno stacco a ogni cambio di possesso (solo senza
 *                   compressione: dentro un blocco non c'è un "quando").
 * @param {boolean}  [elenco] partita senza nessuno dei miei: ogni passo porta
 *                   in `uso` chi ha toccato palla (`usoGiocata`), e touchdown,
 *                   calci e palle perse di chiunque diventano passi lunghi.
 * @param {Map}      [fisici] id giocata → { prima, dopo }, da `episodiFisici`:
 *                   ogni episodio è un passo suo, prima o dopo la giocata a cui
 *                   è agganciato. Non porta punti e non si comprime mai.
 */
export function costruisciSequenza({ giocate, titolari, chiE, siglaDi, budget = BUDGET_MS, comprimiGiocate = true, rivali = null, fisici = null, possessi = !comprimiGiocate, elenco = false }) {
    const ordinate = drizza([...(giocate || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0)));

    // Primo giro: ogni giocata con dentro i MIEI diventa un candidato.
    const grezzi = [];
    let away = 0, home = 0;
    for (const g of ordinate) {
        const tocchi = [];
        let suoi = 0, suoiTd = false;
        for (const c of scorePlay(g)) {
            if (rivali?.chiE(c)) {
                suoi += c.pts;
                // Il touchdown dell'avversario: la race lo segna col badge.
                if (Object.entries(c.stats || {}).some(([k, v]) => /_td$/.test(k) && v > 0)) suoiTd = true;
                continue;
            }
            const chi = chiE(c);
            if (!chi) continue;
            const gia = tocchi.find(t => t.nome === chi.name);
            if (gia) {
                gia.pts = +(gia.pts + c.pts).toFixed(2);
                for (const [k, v] of Object.entries(c.stats || {})) gia.stats[k] = (gia.stats[k] || 0) + v;
            } else {
                tocchi.push({ nome: chi.name, pts: c.pts, riga: c.line || '', stats: { ...(c.stats || {}) } });
            }
        }
        const [eraAway, eraHome] = [away, home];
        away = g.awayScore || away;
        home = g.homeScore || home;
        const evento = eventoSulCampo(g, away - eraAway, home - eraHome);
        const { peso, tipo } = classifica(tocchi);
        grezzi.push({
            g, tocchi, peso, tipo, away, home, evento, rivali: +suoi.toFixed(2), rivaliTd: suoiTd,
            // Una giocata senza i miei non e' mai un momento, per quanto bella
            // sia stata: questo replay racconta la MIA giornata, non la partita.
            candidato: tocchi.length > 0 && (peso >= 100 || tocchi.some(t => t.pts !== 0)),
        });
    }

    // Secondo giro: quanti momenti ci stanno nel budget. Gli obbligati
    // (touchdown, calci, palle perse) restano sempre; dei normali si tiene la
    // testa della classifica, e si stringe finche' non entra.
    const obbligati = grezzi.filter(r => r.candidato && r.peso >= 100);
    const normali = grezzi.filter(r => r.candidato && r.peso < 100)
        .sort((a, b) => b.peso - a.peso);
    const costoFisso = obbligati.reduce((s, r) => s + DWELL[r.tipo], 0) + DWELL.assesta
        + [...(fisici?.values() || [])].reduce((s, e) => s + e.prima.length + e.dopo.length, 0) * DWELL.fisico;

    let quanti = comprimiGiocate ? Math.min(MAX_MOMENTI - obbligati.length, normali.length) : 0;
    while (quanti > 0) {
        const scelti = new Set([...obbligati, ...normali.slice(0, quanti)]);
        if (costoFisso + quanti * DWELL.normale + stimaSalti(grezzi, scelti) <= budget) break;
        quanti--;
    }
    const momenti = new Set([...obbligati, ...normali.slice(0, Math.max(0, quanti))]);

    // Terzo giro: si scrive la sequenza in ordine di gioco, accumulando nei
    // blocchi saltati tutto quello che non e' diventato un momento.
    const passi = [];
    const ricostruiti = new Map();
    let rivaliRicostruiti = 0;
    let blocco = null;
    const conta = (tocchi) => {
        for (const t of tocchi) ricostruiti.set(t.nome, +((ricostruiti.get(t.nome) || 0) + t.pts).toFixed(2));
    };
    const chiudi = () => {
        if (!blocco) return;
        // La durata si sa solo adesso: dipende da quanta partita ha inghiottito.
        const a = blocco.restanteFine;
        blocco.dwell = durataSalto(blocco.daRestante != null && a != null ? blocco.daRestante - a : null);
        delete blocco.daRestante;
        delete blocco.restanteFine;
        passi.push(blocco);
        blocco = null;
    };

    /*
     * Lo stacco di fine quarto.
     *
     * Non è decorazione: senza, il cronometro arriva a 0:00 e riparte da 15:00
     * dentro lo stesso respiro, e il salto di quindici minuti passa
     * inosservato. Il cartello dà il tempo di registrarlo.
     *
     * Si inserisce quando il periodo CAMBIA, quindi racconta la fine di quello
     * appena concluso. La fine della partita non si segna (a dirlo c'è già
     * l'assestamento), ma la fine del 4° quarto sì quando si va ai
     * supplementari: "END OF REGULATION", e il cronometro riparte da 10:00.
     */
    let periodoPrima = null;
    const forseQuarto = (g) => {
        const p = g.period;
        if (p == null) return;
        if (periodoPrima != null && p !== periodoPrima) {
            // Il blocco aperto si chiude QUI: se no il cartello finiva in
            // mezzo alla sequenza prima del blocco che lo precede, e si
            // vedeva "HALFTIME" e poi ancora azioni del secondo quarto.
            chiudi();
            const ultimo = passi[passi.length - 1];
            passi.push({
                kind: 'quarto', tipo: 'quarto',
                testo: etichettaQuarto(periodoPrima),
                periodo: periodoPrima, clock: '0:00',
                away: ultimo?.away ?? 0, home: ultimo?.home ?? 0,
                attacco: '', redZone: false, down: null, distanza: null, goal: false,
                campo: '', difesa: '',
                tocchi: [], cambi: [], td: false, dwell: periodoPrima === 2 ? DWELL.quarto : DWELL.fineQuarto, rivali: 0,
            });
        }
        periodoPrima = p;
    };

    /*
     * Gli episodi fisici. Punteggio e tabellone restano quelli del passo prima:
     * la giocata a cui l'episodio è agganciato può non essere ancora andata in
     * scena, e se finisce in touchdown il punteggio la racconterebbe in
     * anticipo. Il cronometro invece arriva fin lì.
     */
    const forseFisico = (g, quando) => {
        for (const ep of fisici?.get(g.id)?.[quando] || []) {
            chiudi();
            const u = passi[passi.length - 1];
            passi.push({
                kind: 'fisico', tipo: 'fisico', testo: '', fisico: ep,
                periodo: g.period, clock: g.clock,
                away: u?.away ?? 0, home: u?.home ?? 0,
                attacco: u?.attacco || '', redZone: !!u?.redZone,
                down: u?.down ?? null, distanza: u?.distanza ?? null, goal: !!u?.goal,
                campo: u?.campo || '', difesa: u?.difesa || '', toEZ: u?.toEZ ?? null,
                tocchi: [], cambi: [], td: false, dwell: DWELL.fisico, rivali: 0,
            });
        }
    };

    const cambi = possessi && !comprimiGiocate ? cambiPossesso(ordinate) : null;
    /* La fascia del cambio di possesso. Il punteggio è quello del passo prima;
       possesso e posizione sono già quelli della squadra che entra. */
    const forsePossesso = (g) => {
        const c = cambi?.get(g.id);
        const attacco = c ? siglaDi(g.offenseTeamId) : '';
        if (!attacco) return;
        const u = passi[passi.length - 1];
        passi.push({
            kind: 'possesso', tipo: 'possesso', testo: '', motivo: c.motivo, persa: c.persa,
            periodo: g.period, clock: g.clock,
            away: u?.away ?? 0, home: u?.home ?? 0, attacco, redZone: false,
            ...contesto(c.da || {}, siglaDi), down: null, distanza: null, goal: false,
            tocchi: [], cambi: [], td: false, dwell: DWELL.possesso, rivali: 0,
        });
    };

    for (const r of grezzi) {
        const attacco = siglaDi(r.g.offenseTeamId) || '';
        const redZone = r.g.toEZ != null && r.g.toEZ <= 20;
        // Prima del passo, così il cartello cade FRA i due quarti e non dopo
        // che la prima azione del nuovo quarto è già andata in scena.
        if (momenti.has(r) || !comprimiGiocate) chiudi();
        forseQuarto(r.g);
        forsePossesso(r.g);
        forseFisico(r.g, 'prima');
        rivaliRicostruiti += r.rivali;

        const scritta = comprimiGiocate ? null : scrittaSulCampo(r.g);
        if (scritta) {
            passi.push({
                kind: 'cartello', tipo: scritta.squadra ? 'timeout' : 'cartello', testo: scritta.testo, squadra: scritta.squadra, numero: scritta.numero,
                periodo: r.g.period, clock: r.g.clock, away: r.away, home: r.home, attacco, redZone,
                ...contesto(r.g, siglaDi),
                tocchi: [], cambi: [], td: false, dwell: DWELL[scritta.squadra ? 'timeout' : 'cartello'], rivali: 0,
            });
            forseFisico(r.g, 'dopo');
            continue;
        }

        /*
         * Senza compressione non esistono blocchi: ogni giocata e' un passo.
         * Quelle senza nessuno dei miei diventano passi `passa` — si legge il
         * testo, il tabellone avanza, il possesso si accende — ma durano un
         * quarto di un momento, se no una partita da 185 giocate non finisce
         * piu'. I momenti restano momenti: un touchdown non diventa un lampo
         * solo perche' si e' scelto di vedere tutto.
         */
        if (!comprimiGiocate && !momenti.has(r)) {
            conta(r.tocchi);
            const suo = r.tocchi.length > 0;
            const uso = elenco ? usoGiocata(r.g, siglaDi) : null;
            // Touchdown, field goal e punt si fermano anche se non c'e' nessuno
            // dei miei: a mezzo secondo l'uno non si capivano.
            const tipoSegue = r.evento ? DURA_EVENTO[r.evento.tipo] : elenco ? tipoSeguita(r.g) : '';
            passi.push({
                kind: suo ? 'gioca' : 'passa', tipo: suo ? 'normale' : (tipoSegue || 'passa'), uso, evento: r.evento,
                testo: r.g.text || r.g.type || '', periodo: r.g.period, clock: r.g.clock, gid: r.g.id,
                away: r.away, home: r.home, attacco, redZone,
                ...contesto(r.g, siglaDi),
                tocchi: r.tocchi, cambi: suo ? cambiamenti(r.tocchi) : [],
                td: tipoSegue === 'segueTd',
                dwell: Math.max(suo ? DWELL.normale : 0, DWELL[tipoSegue || (suo ? 'normale' : 'passa')]), rivali: r.rivali, rivaliTd: r.rivaliTd,
            });
            forseFisico(r.g, 'dopo');
            continue;
        }

        if (momenti.has(r)) {
            conta(r.tocchi);
            passi.push({
                kind: 'gioca', tipo: r.tipo, evento: r.evento,
                testo: r.g.text || r.g.type || '', periodo: r.g.period, clock: r.g.clock, gid: r.g.id,
                away: r.away, home: r.home, attacco, redZone,
                ...contesto(r.g, siglaDi),
                tocchi: r.tocchi, cambi: cambiamenti(r.tocchi),
                td: r.tipo === 'td', dwell: DWELL[r.tipo], rivali: r.rivali, rivaliTd: r.rivaliTd,
            });
            forseFisico(r.g, 'dopo');
            continue;
        }
        // Non e' un momento: entra nel blocco compresso corrente.
        conta(r.tocchi);
        if (!blocco) {
            blocco = {
                kind: 'salta', tipo: 'salto', testo: '', periodo: r.g.period, clock: r.g.clock, gid: r.g.id,
                away: r.away, home: r.home, attacco, redZone,
                ...contesto(r.g, siglaDi),
                tocchi: [], cambi: [], td: false, dwell: DWELL.salto, saltate: 0, rivali: 0,
                // Da dove parte l'orologio: serve a misurare quanta partita
                // si sta per comprimere, e quindi quanto tenerla a schermo.
                daRestante: restanteDelPassoPrima(passi, r.g),
            };
        }
        blocco.saltate++;
        blocco.rivali = +(blocco.rivali + r.rivali).toFixed(2);
        blocco.rivaliTd = blocco.rivaliTd || r.rivaliTd;
        blocco.away = r.away; blocco.home = r.home;
        blocco.periodo = r.g.period; blocco.clock = r.g.clock; blocco.gid = r.g.id;
        blocco.attacco = attacco; blocco.redZone = redZone;
        blocco.restanteFine = restante(r.g);
        Object.assign(blocco, contesto(r.g, siglaDi));
        for (const t of r.tocchi) {
            const gia = blocco.tocchi.find(x => x.nome === t.nome);
            if (gia) gia.pts = +(gia.pts + t.pts).toFixed(2);
            else blocco.tocchi.push({ nome: t.nome, pts: t.pts, riga: '', stats: { ...t.stats } });
        }
        forseFisico(r.g, 'dopo');
    }
    chiudi();

    // La coda: ogni titolare arriva esattamente al suo totale ufficiale.
    const assesta = [];
    for (const p of titolari) {
        const ufficiale = parseFloat(p.fantasy_points) || 0;
        const scarto = +(ufficiale - (ricostruiti.get(p.name) || 0)).toFixed(2);
        if (Math.abs(scarto) < SOGLIA_SCARTO) continue;
        assesta.push({ nome: p.name, pts: scarto, riga: 'official total', stats: {} });
    }
    const rivaliUfficiali = (rivali?.titolari || [])
        .reduce((s, p) => s + (parseFloat(p.fantasy_points) || 0), 0);
    const scartoRivali = rivali ? +(rivaliUfficiali - rivaliRicostruiti).toFixed(2) : 0;
    if (assesta.length || Math.abs(scartoRivali) >= SOGLIA_SCARTO) {
        const ultimo = passi[passi.length - 1];
        passi.push({
            kind: 'assesta', tipo: 'assesta', testo: 'Settled with the official box score',
            periodo: ultimo?.periodo ?? null, clock: null,
            away: ultimo?.away ?? 0, home: ultimo?.home ?? 0, attacco: '', redZone: false,
            tocchi: assesta, cambi: [], td: false, dwell: DWELL.assesta, rivali: scartoRivali,
        });
    }

    return comprimi(passi, budget);
}

/**
 * L'ultima rete sulla durata.
 *
 * I momenti obbligati non si tagliano — sono il replay — quindi una partita in
 * cui i miei fanno nove touchdown li tiene tutti e puo' sfondare il budget da
 * sola. Invece di rinunciare a un touchdown si stringono i tempi: prima i
 * blocchi saltati (li' non si legge niente, si guarda solo il numero correre),
 * poi tutto il resto in proporzione, con un pavimento sotto cui un passo non
 * si leggerebbe piu'.
 *
 * Il passo del touchdown ha il pavimento piu' alto di tutti perche' il timbro
 * di `live-fx.js` resta cinque secondi: comprimendolo come gli altri si
 * leggerebbe mezza parola.
 */
/* I pavimenti della compressione. Quelli dei tre passi con la festa NON
   scendono sotto la durata dell'animazione: una festa tagliata a metà è
   peggio di un replay un po' più lungo, e col cronometro fermo sarebbe anche
   il tempo a ripartire troppo presto. */
const PAVIMENTO = { td: 2350, calcio: 2350, colpo: 2350, normale: 700, salto: 320, assesta: 900, passa: 150, quarto: 1200, fisico: 1700, segue: 220, segueTd: 1700, segueColpo: 1100, segueFg: 1450 };

function comprimi(passi, budget) {
    /* Gli stacchi di possesso (coi punt e i cartelli sul campo) stanno FUORI dal budget: allungano il replay di
       una ventina di secondi. Dentro, li avrebbero pagati le giocate, che
       sono già al limite del leggibile. */
    const fuori = (p) => ['possesso', 'cartello'].includes(p.kind) || p.tipo === 'punt';
    budget += passi.reduce((s, p) => s + (fuori(p) ? p.dwell : 0), 0);
    const somma = () => passi.reduce((s, p) => s + p.dwell, 0);
    if (somma() <= budget) return { passi, durata: somma() };

    // Primo taglio: i blocchi saltati al minimo. Spesso basta questo.
    for (const p of passi) if (p.kind === 'salta') p.dwell = PAVIMENTO.salto;
    if (somma() <= budget) return { passi, durata: somma() };

    // Secondo taglio: tutti in proporzione, nessuno sotto il suo pavimento.
    const k = budget / somma();
    for (const p of passi) if (!fuori(p)) p.dwell = Math.max(PAVIMENTO[p.tipo] || PAVIMENTO.normale, Math.round(p.dwell * k));
    return { passi, durata: somma() };
}

/**
 * Da dove parte l'orologio di un blocco: dall'ultimo passo gia' in scena, non
 * dalla prima giocata del blocco. La prima giocata compressa e' gia' DENTRO il
 * blocco, e partire da li' perderebbe il tratto fra il momento precedente e
 * lei — proprio quello in cui "non succede niente" e il tempo deve scorrere.
 */
function restanteDelPassoPrima(passi, primaDelBlocco) {
    const ultimo = passi[passi.length - 1];
    const da = ultimo ? restante({ period: ultimo.periodo, clock: ultimo.clock }) : null;
    return da != null ? da : restante(primaDelBlocco);
}

/* ============================================================
   DI CHI È LA PALLA — i cambi di possesso
   ============================================================ */

/**
 * La posizione, raddrizzata dove ESPN la scrive a modo suo.
 *
 * TIMEOUT e simili: `toEZ` e' zero, che voleva dire red zone accesa e palla
 * sulla linea di porta a ogni interruzione. Vale dov'era finita la giocata
 * prima; dopo una segnatura, niente.
 *
 * PUNT: sui punt della squadra di CASA ESPN
 * misura `toEZ` dalla propria end zone: dai propri 37 scrive 37 invece di 63,
 * e il tabellone diceva "DET 37" (e accendeva la red zone ai propri 12). Quale
 * delle due sia lo dice la giocata prima, che finisce dove si calcia: vero su
 * tutti i 68 punt di dieci partite.
 */
function drizza(ordinate) {
    let fine = null, chi = null;
    return ordinate.map(g => {
        let out = g;
        if (SERVIZIO.test(g.type || '')) {
            return { ...g, toEZ: chi === g.offenseTeamId && fine ? fine : null, down: null, distance: null };
        }
        if (/punt/i.test(g.type || '') && g.toEZ != null && fine != null && chi === g.offenseTeamId
            && Math.abs(100 - g.toEZ - fine) < Math.abs(g.toEZ - fine)) out = { ...g, toEZ: 100 - g.toEZ };
        fine = g.toEZEnd; chi = g.offenseTeamId;
        return out;
    });
}

/**
 * Le parole che il Live mette in piedi sul campo (`cartelloGiocata`), piu' i
 * timeout chiamati da una squadra. Il fine quarto non passa di qui: lo mette
 * `forseQuarto`, una volta sola per tutte le partite della notte. Gli
 * "Official Timeout" sono le pubblicita', una quindicina a gara: si saltano.
 */
function scrittaSulCampo(g) {
    const m = /^timeout$/i.test(g.type || '') && (g.text || '').match(/#(\d) by ([A-Z]{2,3})\b/);
    if (m) return { testo: '', squadra: m[2], numero: Number(m[1]) };
    const testo = cartelloGiocata(g);
    return testo && !/^(END OF|HALFTIME)/.test(testo) ? { testo } : null;
}

/**
 * Il timeout perso con un challenge non ha una riga sua: sta in coda alla
 * giocata, "Dallas challenged … was Upheld … (Timeout #3.)".
 */
function challengePerso(g) {
    const m = (g.text || '').match(/([A-Z][A-Za-z. ]*?) challenged .*\(Timeout #(\d)/);
    return m ? { chi: m[1].replace(/\./g, '').trim(), numero: Number(m[2]) } : null;
}

/** Righe del referto che non sono azioni: non dicono come è finito un drive. */
const SERVIZIO = /^$|timeout|two-minute|^end |coin toss/i;

/**
 * Le giocate che aprono un possesso nuovo: id → { motivo, persa, da }.
 *
 * Il possesso si legge da `offenseTeamId`, che ESPN sul kickoff assegna già a
 * chi RICEVE (e su un timeout dopo il punt alla squadra che sta entrando). Il
 * kickoff apre sempre un possesso anche se la squadra non cambia: dopo un
 * pick-six la palla torna a chi l'aveva. L'onside no — chi l'ha recuperato lo
 * dice solo la giocata dopo, e l'annuncio aspetta quella.
 *
 * `motivo` è come è finito il drive PRIMA, che chi guarda ha appena visto;
 * `da` la prima azione vera del possesso, per la posizione sul campo.
 */
export function cambiPossesso(ordinate) {
    const out = new Map();
    let prima = null, vera = null, annunciato = false;
    for (let i = 0; i < ordinate.length; i++) {
        const g = ordinate[i];
        const servizio = SERVIZIO.test(g.type || '');
        if (/^end |coin toss/i.test(g.type || '') || !g.offenseTeamId) continue;
        const kickoff = /^kickoff/i.test(g.type || '');
        const onside = kickoff && /onside/i.test(g.text || '');
        const muffa = !servizio && !kickoff && vera && ePunt(vera) && prima === g.offenseTeamId && !annunciato;
        const nuovo = g.offenseTeamId !== prima || kickoff || muffa
            || (vera && /onside/i.test(vera.text || '') && !servizio);
        if (nuovo && !onside && !(annunciato && g.offenseTeamId === prima)) {
            const { motivo, persa } = comeFinito(vera, g, muffa);
            const da = ordinate.slice(i, i + 6).find(x => x.offenseTeamId === g.offenseTeamId
                && !SERVIZIO.test(x.type || '') && !/^kickoff/i.test(x.type || '') && x.toEZ);
            out.set(g.id, { motivo, persa, da: da || null });
            annunciato = true;
        }
        if (!onside) prima = g.offenseTeamId;
        if (!servizio) { vera = g; annunciato = false; }
    }
    return out;
}

const ePunt = (g) => /punt/i.test(g.type || '') && !/no play/i.test(g.text || '');

/** Come è finito il possesso prima, in due parole (il sito è in inglese). */
function comeFinito(v, g, muffa) {
    const no = (motivo) => ({ motivo, persa: false });
    const si = (motivo) => ({ motivo, persa: true });
    if (!v) return no('opening kickoff');
    if (v.period <= 2 && g.period === 3) return no('second-half kickoff');
    if (v.period <= 4 && g.period >= 5) return no('overtime kickoff');
    const t = v.type || '';
    if (muffa) return si('muffed punt');
    if (/safety/i.test(t) || /\bSAFETY\b/.test(v.text || '')) return no('after a safety');
    if (/interception/i.test(t)) return si(/touchdown/i.test(t) ? 'after a pick six' : 'interception');
    if (/touchdown/i.test(t)) return no('after the touchdown');
    if (/field goal/i.test(t)) return no(/good/i.test(t) ? 'after the field goal' : /block/i.test(t) ? 'blocked field goal' : 'missed field goal');
    if (/onside/i.test(v.text || '')) return no('onside kick');
    if (/fumble/i.test(t)) return si('fumble recovered');
    if (/punt/i.test(t)) return no(/block/i.test(t) ? 'blocked punt' : 'after the punt');
    if (/^kickoff/i.test(t)) return si('fumble on the return');
    if (v.turnover && v.down !== 4) return si('turnover');
    if (v.down === 4) return si('turnover on downs');
    return no('');
}

/* ============================================================
   LA PARTITA SENZA I MIEI — chi tocca palla, per tutte e due
   ============================================================ */

/**
 * Chi ha toccato palla in una giocata: `{ id, squadra, pts, stats }`, coi
 * punti della lega. Solo attacco — passaggi, corse, ricezioni: è l'elenco che
 * si segue a schermo, e difese e kicker lì non hanno una riga.
 *
 * Su un intercetto ESPN non dà l'id del ricevitore cercato, ma il target conta
 * (nel tabellino ufficiale c'è): lo si passa col nome corto della frase
 * (`corto`, "J.Jefferson") e lo riconosce chi ha i nomi (`ui/elenco-recap.js`).
 */
export function usoGiocata(g, siglaDi) {
    const squadra = siglaDi(g.offenseTeamId) || '';
    if (!squadra) return [];
    const per = new Map();
    for (const c of scorePlay(g)) {
        if (!c.espnId || !['passer', 'receiver', 'rusher', 'fumble'].includes(c.role)) continue;
        const v = per.get(c.espnId) || { id: String(c.espnId), squadra, pts: 0, stats: {} };
        v.pts = +(v.pts + c.pts).toFixed(2);
        for (const [k, n] of Object.entries(c.stats || {})) v.stats[k] = (v.stats[k] || 0) + n;
        per.set(c.espnId, v);
    }
    const out = [...per.values()];
    const cercato = /interception/i.test(g.type || '') && !/no play/i.test(g.text || '')
        && (g.text || '').match(/intended for (.+?) INTERCEPTED/)?.[1];
    if (cercato) out.push({ id: null, corto: cercato, squadra, pts: 0, stats: { targets: 1 } });
    return out;
}

/** Quanto sta a schermo ogni evento, in chiavi di `DWELL`. */
const DURA_EVENTO = { td: 'segueTd', safety: 'segueFg', fg: 'segueFg', no: 'segueFg', punt: 'punt' };

/**
 * Le giocate che si scrivono in grande sul campo: touchdown, field goal,
 * safety, punt. Chi ha segnato lo dice il PUNTEGGIO che sale, non il possesso:
 * un pick-six e un punt riportato in meta li segna chi difendeva.
 */
function eventoSulCampo(g, daAway, daHome) {
    const t = g.type || '';
    if (/no play/i.test(g.text || '') || SERVIZIO.test(t)) return null;
    const lato = daAway > daHome ? 'away' : daHome > daAway ? 'home' : null;
    const yard = Number((g.text || '').match(/(?:punts )?(\d+) yards?/i)?.[1]) || null;
    if (/touchdown/i.test(t) && lato) return { tipo: 'td', lato };
    if (/safety/i.test(t) && lato) return { tipo: 'safety', lato };
    if (/field goal/i.test(t)) return /good/i.test(t) && lato ? { tipo: 'fg', lato, yard } : { tipo: 'no', lato: null, bloccato: /block/i.test(t) };
    if (ePunt(g)) return { tipo: 'punt', lato: null, yard: /block/i.test(t) ? null : yard, bloccato: /block/i.test(t) };
    return null;
}

/** Quanto fermarsi su una giocata della partita seguita con l'elenco. */
function tipoSeguita(g) {
    const t = g.type || '';
    if (/no play/i.test(g.text || '')) return 'segue';
    if (/touchdown/i.test(t)) return 'segueTd';
    if (/interception|fumble recovery \(opponent\)|sack opp fumble|field goal|safety/i.test(t)) return 'segueColpo';
    return SERVIZIO.test(t) ? 'passa' : 'segue';
}

/**
 * Il punteggio di una partita a un certo momento di gioco (`restante`): serve
 * al risultato in piccolo dell'altra partita della notte, che cammina sullo
 * stesso cronometro del replay.
 */
export function punteggioA(ordinate, t) {
    let ult = null;
    for (const g of ordinate || []) {
        const r = restante(g);
        if (r != null && r < t) break;
        if (r != null) ult = g;
    }
    return { away: ult?.awayScore || 0, home: ult?.homeScore || 0, finita: !!ult && ult === ordinate[ordinate.length - 1] };
}

/** Come la TV chiama la fine di un periodo. */
function etichettaQuarto(p) {
    if (p === 2) return 'HALFTIME';
    if (p === 4) return 'END OF REGULATION';
    if (p >= 5) return p === 5 ? 'END OF OT' : `END OF ${p - 4}OT`;
    return `END OF ${({ 1: '1ST', 3: '3RD', 4: '4TH' })[p] || `Q${p}`}`;
}

/* ============================================================
   IL GRAFICO DI FINE PARTITA — ogni giocata dei miei dalla LOS
   ============================================================ */

/**
 * Ogni azione dei miei titolari, pronta da disegnare: dove è andata e quanto
 * ha reso.
 *
 * ── Cosa è esatto e cosa no ─────────────────────────────────────────────
 *
 * La LUNGHEZZA è un dato vero: le yard della giocata, prese dal referto.
 * La CORSIA no. Il tracking dei giocatori — quello con cui NFL Next Gen Stats
 * disegna le sue mappe — non esiste in nessuna API pubblica di ESPN: l'unica
 * traccia della direzione è la frase del referto ("pass short left", "right
 * tackle", "up the middle"), e da lì si ricava su quale delle corsie è andata
 * l'azione (96% delle giocate; le restanti sono inginocchiamenti e righe di
 * riepilogo). Quindi il disegno dice il VERSO giusto e la lunghezza giusta, ma
 * la posizione esatta è stilizzata — e il grafico lo scrive sotto, perché
 * nessuno lo scambi per tracking vero.
 */
export function giocateDeiMiei(giocate, chiE) {
    const out = [];
    for (const g of [...(giocate || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0))) {
        for (const c of scorePlay(g)) {
            const chi = chiE(c);
            if (!chi) continue;
            const st = c.stats || {};
            let tipo = null, yards = 0;
            if (c.role === 'receiver') {
                tipo = st.rec ? 'rec' : 'inc';         // ricezione o bersaglio a vuoto
                yards = st.rec_yds || 0;
            } else if (c.role === 'rusher') {
                tipo = 'rush'; yards = st.rush_yds || 0;
            } else if (c.role === 'passer' && st.pass_comp) {
                tipo = 'pass'; yards = st.pass_yds || 0;
            } else if (c.role === 'kicker' && st.fg_made) {
                tipo = 'fg'; yards = g.yards || 0;
            }
            if (!tipo) continue;
            out.push({
                nome: chi.name,
                tipo,
                yards,
                corsia: direzioneGiocata(g).corsia,
                td: Object.entries(st).some(([k, v]) => /_td$/.test(k) && v > 0),
                periodo: g.period ?? null,
                clock: g.clock || '',
            });
        }
    }
    return out;
}

/* ============================================================
   PIU' PARTITE INSIEME — una linea del tempo sola
   ============================================================ */

/**
 * Intreccia le sequenze di più partite in UNA, ordinata sul cronometro di
 * gara.
 *
 * Quando la notte ha due partite si vogliono vedere INSIEME — una sopra e una
 * sotto — non una dopo l'altra. Perché abbia senso guardarle insieme devono
 * però camminare insieme: si percorre il tempo di gioco da Q1 15:00 a Q4 0:00
 * una volta sola, e a ogni passo tocca alla partita che in quel momento aveva
 * qualcosa da mostrare. Due cronometri diversi sullo stesso schermo — uno a
 * Q4 e uno a Q2 — non si leggono, e non si capisce perché.
 *
 * Ogni passo si porta dietro `gioco`, l'indice della sua partita: è l'unica
 * cosa che serve a chi disegna per sapere quale pannello aggiornare.
 *
 * Gli stacchi di fine quarto si fondono: ogni partita ne produce uno suo, ma
 * il quarto finisce per tutte nello stesso momento e il cartello è uno solo.
 * Gli assestamenti vanno in coda, dove stavano.
 */
export function intreccia(sequenze) {
    const tutti = [];
    sequenze.forEach((seq, gioco) => {
        for (const p of seq.passi || []) tutti.push({ ...p, gioco });
    });

    // Chiave d'ordine: quanto manca alla fine della partita. Più alto = prima.
    // L'assestamento non sta nel tempo di gioco: va in fondo a tutto.
    const chiave = (p) => (p.kind === 'assesta'
        ? -Infinity
        : (restante({ period: p.periodo, clock: p.clock }) ?? 0));
    // NB: nei supplementari `restante` è negativo, quindi l'assestamento sta
    // a −Infinity e non a −1, o finirebbe prima dell'overtime.

    tutti.sort((a, b) => {
        const d = chiave(b) - chiave(a);
        if (d) return d;
        // A parità di momento lo stacco di quarto sta FRA i due periodi: Q1
        // 0:00 e Q2 15:00 hanno la stessa chiave, e il cartello va dopo
        // l'ultima giocata del suo periodo e prima della prima del successivo.
        if ((a.kind === 'quarto') !== (b.kind === 'quarto')) {
            const [stacco, altro, segno] = a.kind === 'quarto' ? [a, b, -1] : [b, a, 1];
            return (altro.periodo > stacco.periodo ? 1 : -1) * segno;
        }
        return a.gioco - b.gioco;
    });

    const passi = [];
    const quartiVisti = new Set();
    for (const p of tutti) {
        if (p.kind === 'quarto') {
            if (quartiVisti.has(p.periodo)) continue;   // uno solo per periodo
            quartiVisti.add(p.periodo);
            p.gioco = null;                              // vale per tutte
        }
        passi.push(p);
    }
    return { passi, durata: passi.reduce((s, p) => s + p.dwell, 0) };
}

/** Quanti blocchi saltati verrebbero fuori con questi momenti, e quanto costano. */
function stimaSalti(grezzi, scelti) {
    let blocchi = 0, dentro = false;
    for (const r of grezzi) {
        if (scelti.has(r)) { dentro = false; continue; }
        if (!dentro) { blocchi++; dentro = true; }
    }
    return blocchi * DWELL.salto;
}
