/**
 * Play-by-play NFL da ESPN, con i protagonisti identificati.
 *
 * Endpoint (host con `Access-Control-Allow-Origin: *`, quindi chiamabile
 * direttamente dal browser come gli altri di nfl-team-live.js):
 *
 *   sports.core.api.espn.com/v2/.../events/{id}/competitions/{id}/plays
 *
 * A differenza del `summary` del sito, qui ogni giocata porta `participants[]`
 * con l'ID atleta ESPN e il ruolo avuto nell'azione (passer, receiver, rusher,
 * kicker, returner, sackedBy...). È quello che permette di dire "questo
 * passaggio è di Love per Golden" invece di leggerlo dal testo.
 *
 * Costi misurati su una partita conclusa (189 giocate): tutte insieme 39 KB
 * gzip, l'ultima pagina da 20 giocate 2 KB. Il polling usa la seconda forma
 * (il Live con `fetchPlays`, Game Day con `fetchPlaysTail`).
 */

import { cacheGet, cacheSet } from '../utils/storage.js?v=22';

const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl';

/** Ruoli che ci interessano; gli altri (tackler, assistedBy, penalized...) si scartano. */
const KEEP_ROLES = new Set([
    'passer', 'receiver', 'rusher', 'kicker', 'punter', 'returner',
    'sackedBy', 'passDefender', 'scorer', 'patScorer',
]);
const FUMBLE_ROLES = new Set(['fumbler', 'forcedBy', 'recoverer']);

/** Fetch con scadenza: senza, una risposta che non arriva mai terrebbe il
 *  polling appeso e la pagina sullo spinner. */
async function getJson(url, ms = 8000, { fresco = url.includes('/events/') } = {}) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
        // `fresco`: si salta la cache del browser e si chiede al server. Per le
        // partite e' SEMPRE cosi': ESPN risponde `stale-while-revalidate=7200`,
        // cioe' il browser puo' ridare la copia di due ore prima. Riaprendo il
        // sito a fine terzo quarto il campo diceva ancora HALFTIME (25/12/2026).
        const res = await fetch(url, { signal: stop.signal, ...(fresco ? { cache: 'no-cache' } : {}) });
        if (!res.ok) throw new Error(`ESPN ${res.status}`);
        return await res.json();
    } finally { clearTimeout(timer); }
}

const athleteId = (ref) => (String(ref || '').match(/\/athletes\/(\d+)/) || [])[1] || null;
const teamId = (ref) => (String(ref || '').match(/\/teams\/(\d+)/) || [])[1] || null;

/**
 * Yard da accreditare al giocatore.
 *
 * Di norma `statYardage`. Ma quando la giocata ha una penalità accettata quel
 * campo diventa il risultato NETTO dell'azione (guadagno meno l'arretramento),
 * mentre al giocatore le statistiche contano le yard davvero fatte — quelle
 * scritte nel testo. Verificato su una partita intera contro il box score
 * ufficiale: senza questa distinzione una ricezione da 3 yard con penalità
 * veniva contata −17, e sballava sia il ricevitore sia il quarterback.
 */
function playYards(p, text) {
    const raw = Number(p.statYardage) || 0;
    if (!p.isPenalty) return raw;
    const m = text.match(/for (-?\d+) yards?/i);
    if (m) return Number(m[1]);
    return /for no gain/i.test(text) ? 0 : raw;
}

/**
 * Giocata normalizzata:
 *   { id, seq, type, text, yards, scoring, period, clock, ts,
 *     actors: { passer: '11252', receiver: '3123076', ... },
 *     fumble: { fumbler, forcedBy, recoverer } | null,
 *     offenseTeamId, defenseTeamId,
 *     down, distance, toEZ, toEZEnd, cambiaPalla, turnover, scoreValue, awayScore, homeScore }
 *
 * La posizione sul campo si legge da `yardsToEndzone`, non da `yardLine`:
 * il secondo a volte e' relativo alla squadra e a volte no, il primo e'
 * sempre "quanto manca alla end zone avversaria" per chi ha la palla — 0 =
 * touchdown, 100 = propria linea di meta. E' l'unica delle due su cui si puo'
 * disegnare senza indovinare l'orientamento.
 */
function normalizePlay(p) {
    const actors = {};
    // A parte e non negli attori: il Live accende i protagonisti leggendo
    // TUTTI gli `actors`, e chi raccoglie un fumble non e' uno di quelli.
    let fumble = null;
    for (const part of p.participants || []) {
        if (FUMBLE_ROLES.has(part.type)) {
            const id = athleteId(part.athlete?.$ref);
            fumble = fumble || {};
            if (id && !fumble[part.type]) fumble[part.type] = id;
        }
        if (!KEEP_ROLES.has(part.type)) continue;
        const id = athleteId(part.athlete?.$ref);
        // primo attore per ruolo: su una giocata sola non ce ne sono due
        if (id && !actors[part.type]) actors[part.type] = id;
    }
    const tp = p.teamParticipants || [];
    const text = p.text || '';
    return {
        id: String(p.id),
        seq: Number(p.sequenceNumber) || 0,
        type: p.type?.text || '',
        text,
        yards: playYards(p, text),
        scoring: !!p.scoringPlay,
        period: p.period?.number ?? null,
        clock: p.clock?.displayValue || null,
        ts: p.wallclock ? Date.parse(p.wallclock) : Date.now(),
        actors,
        fumble,
        offenseTeamId: teamId(tp.find(t => t.type === 'offense')?.team?.$ref) || tp.find(t => t.type === 'offense')?.id || null,
        defenseTeamId: teamId(tp.find(t => t.type === 'defense')?.team?.$ref) || tp.find(t => t.type === 'defense')?.id || null,
        down: p.start?.down ?? null,
        distance: p.start?.distance ?? null,
        toEZ: p.start?.yardsToEndzone ?? null,
        toEZEnd: p.end?.yardsToEndzone ?? null,
        // La palla ha cambiato squadra: allora `toEZEnd` e' misurata da chi l'ha presa.
        cambiaPalla: !!(teamId(p.start?.team?.$ref) && teamId(p.end?.team?.$ref)
            && teamId(p.start.team.$ref) !== teamId(p.end.team.$ref)),
        // L'id del drive sta solo dentro l'URL di riferimento: serve a
        // raggruppare le giocate in azioni, come fa la striscia di NFL Hub.
        driveId: String(p.drive?.$ref || '').match(/\/drives\/(\d+)/)?.[1] || null,
        turnover: !!p.isTurnover,
        penalita: !!p.isPenalty,
        scoreValue: Number(p.scoreValue) || 0,
        awayScore: Number(p.awayScore) || 0,
        homeScore: Number(p.homeScore) || 0,
    };
}

/**
 * Ultime giocate di una partita. Senza `all` scarica solo l'ultima pagina
 * (~2 KB): abbastanza per un polling ogni 10s, dove tra un giro e l'altro
 * nascono al massimo un paio di azioni.
 *
 * Ritorna [] su qualsiasi errore: il widget non deve rompersi se una singola
 * partita non risponde.
 */
export async function fetchPlays(eventId, { all = false, pageSize = 25 } = {}) {
    if (!eventId) return [];
    const base = `${CORE}/events/${eventId}/competitions/${eventId}/plays`;
    // La giocata si porta dietro la partita da cui viene: chi le raccoglie da
    // piu' partite in un giro solo non ha altro modo di distinguerle.
    const con = (arr) => (arr || []).map(p => ({ ...normalizePlay(p), eventId: String(eventId) }));
    try {
        if (all) {
            return con((await getJson(`${base}?limit=400`)).items);
        }
        // Una prima richiesta minima serve solo a sapere quante pagine ci sono;
        // la risposta utile è la seconda, sull'ultima pagina.
        const meta = await getJson(`${base}?limit=${pageSize}`);
        const last = Math.max(1, Number(meta.pageCount) || 1);
        if (last === 1) return con(meta.items);
        const page = await getJson(`${base}?limit=${pageSize}&page=${last}`);
        return con(page.items);
    } catch (e) {
        console.warn(`[nfl-plays] giocate non disponibili per ${eventId}:`, e.message);
        return [];
    }
}

/**
 * Le giocate di una partita IN CORSO, aggiornate dalla coda.
 *
 * Game Day riscaricava tutte le giocate a ogni giro: 820 KB di JSON (41 KB
 * compressi) a partita intera, ogni 30 secondi, per scoprire una o due azioni
 * nuove. Le pagine di ESPN hanno passo fisso (verificato: con `limit=25` la
 * pagina 7 comincia esattamente dalla giocata 150 della lista intera), quindi
 * da quante giocate si hanno gia' si sa in che pagina finisce la lista: si
 * chiede solo quella, partendo qualche giocata PRIMA della fine (`ripasso`),
 * perche' ESPN ritocca le ultime azioni — penalita' accettate, challenge,
 * testo corretto. Tutto quello che sta prima resta com'era; a partita finita
 * il chiamante rilegge comunque tutto una volta.
 *
 * Se la coda non torna (giocate sparite prima della pagina, troppe nuove,
 * errore) si rilegge tutto. Ritorna { plays, cambiate }: `cambiate` falso
 * vuol dire che dal giro prima non e' successo niente, e il chiamante puo'
 * risparmiarsi il tabellino.
 */
export async function fetchPlaysTail(eventId, prima = [], { pageSize = 10, ripasso = 5, maxPagine = 4 } = {}) {
    if (!eventId) return { plays: [], cambiate: false };
    const tutte = async () => {
        const plays = await fetchPlays(eventId, { all: true });
        // [] e' anche "ESPN non risponde": meglio le giocate di prima
        return plays.length ? { plays, cambiate: true } : { plays: prima, cambiate: false };
    };
    if (!prima.length) return tutte();
    const base = `${CORE}/events/${eventId}/competitions/${eventId}/plays`;
    const n = prima.length;
    const pagina = Math.floor(Math.max(0, n - ripasso) / pageSize) + 1;
    const inizio = (pagina - 1) * pageSize;
    try {
        const coda = [];
        let totale = NaN;
        for (let p = pagina; p < pagina + maxPagine; p++) {
            const r = await getJson(`${base}?limit=${pageSize}&page=${p}`);
            totale = Number(r.count);
            coda.push(...(r.items || []));
            if (!(r.items || []).length || inizio + coda.length >= totale) break;
        }
        if (!Number.isFinite(totale) || inizio + coda.length !== totale) return tutte();
        const nuove = coda.map(p => ({ ...normalizePlay(p), eventId: String(eventId) }));
        const plays = prima.slice(0, inizio).concat(nuove);
        const cambiate = plays.length !== n || nuove.some((p, i) => {
            const v = prima[inizio + i];
            return !v || v.id !== p.id || v.text !== p.text
                || v.homeScore !== p.homeScore || v.awayScore !== p.awayScore;
        });
        return { plays, cambiate };
    } catch {
        return tutte();
    }
}

/**
 * Se il possesso in corso è dentro la red zone — il campo che l'app Fantasy
 * ESPN usa per accendere di rosso i giocatori della squadra che sta
 * attaccando lì dentro. Chi ha la palla lo dice già il tabellone
 * (`getWeekSchedule` → `possesso`), qui serve solo questo booleano in più.
 * ~400 byte, stesso host CORS-aperto di `fetchPlays`. Null su qualsiasi
 * errore, o a partita finita/non ancora cominciata: il chiamante non accende
 * nessuno se non lo sa per certo.
 */
export async function fetchSituation(eventId) {
    if (!eventId) return null;
    try {
        const s = await getJson(`${CORE}/events/${eventId}/competitions/${eventId}/situation`, 5000);
        return { redZone: !!s.isRedZone };
    } catch {
        return null;
    }
}

// ─── Anagrafica atleti ───────────────────────────────────────────

const ATHLETE_CACHE_KEY = 'topina-espn-athletes';
let _athletes = null;

function athleteCache() {
    if (_athletes) return _athletes;
    _athletes = cacheGet(ATHLETE_CACHE_KEY, Infinity) || {};
    return _athletes;
}

/** Foto ufficiale ESPN: URL deterministico dall'ID, nessuna chiamata. */
export const headshotUrl = (espnId) =>
    espnId ? `https://a.espncdn.com/i/headshots/nfl/players/full/${espnId}.png` : '';

/**
 * Nome e ruolo di un atleta dal suo ID ESPN, per i protagonisti che non
 * stanno in PLAYER_ID_MAP (rookie: quella mappa è generata da dati Sleeper
 * più vecchi). Una chiamata per atleta, poi localStorage — i giocatori che
 * ricorrono in una partita sono poche decine.
 */
export async function resolveAthlete(espnId) {
    if (!espnId) return null;
    const cache = athleteCache();
    if (cache[espnId]) return cache[espnId];
    try {
        const a = (await getJson(
            `https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${espnId}`)).athlete || {};
        const info = {
            name: a.displayName || a.fullName || '',
            pos: a.position?.abbreviation || '',
            team: a.team?.abbreviation || '',
        };
        if (!info.name) return null;
        cache[espnId] = info;
        cacheSet(ATHLETE_CACHE_KEY, cache);
        return info;
    } catch {
        return null;
    }
}
