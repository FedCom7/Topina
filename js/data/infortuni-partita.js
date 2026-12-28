/**
 * Chi si fa male durante la partita, e se torna: gli episodi fisici di una
 * partita NFL, giocata per giocata. Lo usano il Night Recap e il Live.
 *
 * Nasce il 2026-12-21: St. Brown fuori da metà partita di DET-MIN, e dal
 * replay non si capiva — la sua card restava lì, senza più un punto.
 *
 * ── Le due fonti, e perché servono tutte e due ──────────────────────────
 *
 * 1. Il PLAY-BY-PLAY: "DET-A.St. Brown was injured during the play" e
 *    "** Injury Update: DET-A.St. Brown has returned to the game". Preciso
 *    alla giocata (223 partite del 2026, 1215 frasi, nessuna fuori da questi
 *    due schemi), ma non dice mai questionable né out, e tace su chi resta
 *    negli spogliatoi all'intervallo.
 * 2. Le NOTIZIE Rotowire del fantasy ESPN (CORS aperto, ~12 KB a giocatore):
 *    "questionable to return", "ruled out", con l'ora di pubblicazione. Si
 *    agganciano alle giocate col `wallclock`, quindi il momento è quello in cui
 *    la notizia è USCITA: qualche minuto dopo il fatto.
 *
 * Una terza prova viene dalle giocate stesse: chi tocca palla è in campo,
 * qualunque cosa dicesse l'ultima notizia.
 */

import { scorePlay } from './scoring.js?v=594';
import { canonAbbr } from './nfl-schedule.js?v=561';

const NEWS = 'https://site.api.espn.com/apis/fantasy/v2/games/ffl/news/players';

/**
 * Le notizie di un giocatore, dalla più vecchia: [{ t, titolo, testo }].
 * [] su qualsiasi errore, e con una scadenza corta: dietro c'è un sipario
 * chiuso, e senza notizie restano comunque le frasi del play-by-play.
 */
export async function fetchNotizie(espnId, ms = 5000) {
    if (!(Number(espnId) > 0)) return [];   // le difese hanno un id negativo
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
        const res = await fetch(`${NEWS}?playerId=${espnId}&limit=20`, { signal: stop.signal });
        if (!res.ok) return [];
        return ((await res.json()).feed || [])
            .filter(n => n.type === 'Rotowire' && n.published)
            .map(n => ({ t: Date.parse(n.published), titolo: n.headline || '', testo: n.story || '' }))
            .filter(n => Number.isFinite(n.t))
            .sort((a, b) => a.t - b.t);
    } catch {
        return [];
    } finally { clearTimeout(timer); }
}

/* ── Leggere una notizia ─────────────────────────────────────────────── */

const FUORI = /\bruled\b[^.]*\bout\b|\bout for the (?:remainder|rest)\b|\bdowngraded to out\b|\b(?:won't|will not|did not|didn't) return\b/i;
// "returned to the sideline" NON è un rientro (Gibbs, week 13: non rigiocò),
// e nemmeno "returned an interception".
const RIENTRO = /\breturned (?:to (?!the (?:sideline|locker)|practice)|after|from|versus|against)|\bcleared to return\b|\bre-entered\b/i;
const MALE = /\btent\b|locker room|evaluat|\bexited\b|\bcarted\b|worked on|walked off|helped off|limp|concussion|not on the field|shaken|\binjur/i;

/**
 * Cosa dice una notizia: { stato, parola } o null se non parla di questo.
 * Decide il TITOLO; il testo riassume anche quello che è successo prima
 * ("was initially deemed questionable…"), quindi si guarda solo quando il
 * titolo dice "si è fatto male" e basta.
 */
export function leggiNotizia({ titolo, testo = '' }) {
    if (FUORI.test(titolo)) return { stato: 'out' };
    if (RIENTRO.test(titolo)) return { stato: 'back' };
    if (/\bdoubtful\b/i.test(titolo)) return { stato: 'quest', parola: 'doubtful' };
    if (/\bquestionable\b/i.test(titolo)) return { stato: 'quest' };
    if (/returned to the sideline/i.test(titolo) || !MALE.test(titolo)) return null;
    if (/\bhe (?:was|has been|is) (?:\w+ )?ruled out\b/i.test(testo)) return { stato: 'out' };
    if (/\bquestionable\b/i.test(testo)) return { stato: 'quest' };
    return { stato: 'hurt' };
}

/** "St. Brown (ribs) has…" → "ribs"; "" se ESPN non lo sa. */
export function parteDelCorpo(titolo) {
    const t = String(titolo || '');
    const m = t.match(/^[^()]{0,60}\(([^)]+)\)/)
        || t.match(/\b(?:an?|his) ([a-z][a-z -]{2,20}?) (?:injury|issue|strain|sprain)\b/i)
        || t.match(/\b(concussion)\b/i);
    const p = (m?.[1] || '').toLowerCase().trim();
    return /undisclosed|unspecified|unknown|apparent|potential|possible/.test(p) ? '' : p;
}

/* ── Agganciare "DET-A.St. Brown" a un titolare ──────────────────────── */

/** Quattro sigle che solo il referto NFL scrive così. */
const SIGLA_REFERTO = { ARZ: 'ARI', BLT: 'BAL', CLV: 'CLE', HST: 'HOU' };
const liscio = (s) => String(s || '').normalize('NFKD').toLowerCase()
    .replace(/\b(jr|sr|iii|ii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');

const REFERTO = /\b([A-Z]{2,3})-(.{2,30}?) (was injured during the play|has returned to the game)/g;

function titolareDaReferto(sigla, corto, titolari) {
    const ab = canonAbbr(SIGLA_REFERTO[sigla] || sigla);
    const punto = corto.indexOf('.');
    if (punto < 1) return null;
    // "Ja.Williams": prima del punto quanto basta a distinguere due compagni.
    const iniziale = liscio(corto.slice(0, punto));
    const cognome = liscio(corto.slice(punto + 1));
    const chi = titolari.filter(p => {
        if (canonAbbr(p.nfl_team || '') !== ab) return false;
        const [nome, ...resto] = String(p.name || '').split(' ');
        return liscio(nome).startsWith(iniziale) && liscio(resto.join(' ')) === cognome;
    });
    return chi.length === 1 ? chi[0] : null;
}

/* ── Gli episodi ─────────────────────────────────────────────────────── */

const GRADO = { ok: 0, hurt: 1, quest: 2, out: 3 };

/** Le notizie arrivano in ritardo: entro questo tempo da un rientro a referto,
 *  un "questionable" parla ancora di PRIMA (Lamb, week 5: rientrato e
 *  "questionable" cinque minuti dopo). */
const RITARDO_NOTIZIE_MS = 10 * 60 * 1000;
/** Per lo stato FINALE valgono anche le notizie uscite dopo l'ultima giocata, ma
 *  non oltre queste ore: poi si parla gia' della settimana dopo. */
const CODA_FINALE_MS = 6 * 3600 * 1000;

/**
 * Gli episodi dei titolari, agganciati alle giocate.
 *
 * @param {Array}    giocate   da `fetchPlays(…, { all: true })`
 * @param {Array}    titolari  quelli in scena (le difese non hanno episodi)
 * @param {Function} chiE      contributo di `scorePlay` → titolare | null
 * @param {Map}      notizie   nome del titolare → notizie (`fetchNotizie`)
 * @returns {{ perGiocata: Map, lista: Array, stati: Map }} `perGiocata`: id giocata →
 *   { prima: [episodio], dopo: [episodio] }; `lista`: gli stessi, in ordine.
 *   Episodio: { nome, stato: hurt|quest|out|back, parola, parte, periodo, clock }
 *   `stati`: nome → com'e' ADESSO, { stato: ok|hurt|quest|out, parola, parte,
 *   mai: nessun episodio, inCampo: ora dell'ultima prova che era in campo }.
 */
export function episodiFisici({ giocate, titolari, chiE, notizie = new Map() }) {
    const ordinate = [...(giocate || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0));
    const perGiocata = new Map();
    const lista = [];
    if (!ordinate.length) return { perGiocata, lista, stati: new Map() };

    /* Il Coin Toss e qualche altra riga non hanno il `wallclock`, e
       `nfl-plays.js` ci mette l'ora di ADESSO: presa per buona, la partita
       comincerebbe dopo tutte le sue notizie. L'ora di una giocata è quindi la
       più bassa da lì in avanti, che rimette in fila anche le poche fuori
       ordine. */
    const ore = ordinate.map(g => g.ts);
    for (let i = ore.length - 2; i >= 0; i--) ore[i] = Math.min(ore[i], ore[i + 1]);
    const inizio = ore[0];
    const chi = new Map((titolari || []).map(p => [p.name, {
        stato: 'ok', parola: '', parte: '', mai: true, rientro: -Infinity, inCampo: -Infinity,
        // Solo quelle uscite a partita in corso: prima c'è il bollettino della
        // settimana, dopo il riassunto della serata.
        coda: (notizie.get(p.name) || []).filter(n => n.t >= inizio),
    }]));

    const segna = (g, quando, nome, stato, { parola = '', parte = '' } = {}) => {
        const s = chi.get(nome);
        if (parte) s.parte = parte;
        if (stato === 'back') {
            // Un rientro dopo un rientro non dice niente; il primo in assoluto
            // sì, anche senza sapere quando era uscito.
            if (s.stato === 'ok' && !s.mai) return;
            s.stato = 'ok';
        } else {
            if (GRADO[stato] <= GRADO[s.stato]) return;
            s.stato = stato;
        }
        s.mai = false;
        s.parola = parola;
        if (!g) return;   // notizia dopo l'ultima giocata: cambia lo stato, non e' un passo del replay
        const ep = { nome, stato, parola, parte: s.parte, periodo: g.period, clock: g.clock };
        const slot = perGiocata.get(g.id) || { prima: [], dopo: [] };
        slot[quando].push(ep);
        perGiocata.set(g.id, slot);
        lista.push(ep);
    };

    /** Le notizie uscite prima di `fino`, agganciate alla giocata `g` (null = dopo l'ultima). */
    const leggiFinoA = (fino, g) => {
        for (const [nome, s] of chi) {
            while (s.coda.length && s.coda[0].t < fino) {
                const n = s.coda.shift();
                const letta = leggiNotizia(n);
                if (!letta) continue;
                const vecchia = (letta.stato === 'hurt' || letta.stato === 'quest')
                    && n.t - s.rientro < RITARDO_NOTIZIE_MS;
                if (vecchia) continue;
                if (letta.stato === 'back') s.rientro = s.inCampo = n.t;
                segna(g, 'prima', nome, letta.stato, { parola: letta.parola, parte: parteDelCorpo(n.titolo) });
            }
        }
    };

    for (const [i, g] of ordinate.entries()) {
        // 1. Le notizie uscite prima di questa giocata.
        leggiFinoA(ore[i], g);
        // 2. Il referto: il rientro vale da questa giocata, l'infortunio dopo.
        const aTerra = [];
        for (const [, sigla, corto, frase] of String(g.text || '').matchAll(REFERTO)) {
            const p = titolareDaReferto(sigla, corto, titolari);
            if (!p || !chi.has(p.name)) continue;
            if (frase.startsWith('has returned')) {
                chi.get(p.name).rientro = chi.get(p.name).inCampo = ore[i];
                segna(g, 'prima', p.name, 'back');
            } else aTerra.push(p.name);
        }
        // 3. Chi tocca palla è in campo.
        for (const c of scorePlay(g)) {
            const p = chiE(c);
            const s = p && chi.get(p.name);
            if (s) s.inCampo = ore[i];
            if (s && s.stato !== 'ok') segna(g, 'prima', p.name, 'back');
        }
        for (const nome of aTerra) {
            chi.get(nome).rientro = -Infinity;
            segna(g, 'dopo', nome, 'hurt');
        }
    }
    leggiFinoA(ore[ore.length - 1] + CODA_FINALE_MS, null);
    return { perGiocata, lista, stati: chi };
}
