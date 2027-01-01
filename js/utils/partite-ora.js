/**
 * Si gioca adesso? La domanda dell'apertura, senza dipendenze pesanti.
 *
 * Sta a parte da `apertura-live.js` perche' la fa gia' lo script in fondo a
 * index.html, prima di app.js: la risposta decide quale scheletro stampare
 * (home o Live), e aspettare app.js voleva dire mostrare quello della home e
 * poi saltare al Live. Una richiesta sola: `boot()` riusa la stessa promessa.
 */

import { cacheGet, cacheSet } from './storage.js?v=22';

/* { rivedi: prima di allora non serve chiedere, kickoff: il prossimo,
     vivo: l'ultima volta che si giocava, sfida: vedi ui/live-scheletro.js } */
const CHIAVE = 'topina_apertura_v1';
const PARTITA_MS = 3 * 60 * 60 * 1000;

export const nota = () => cacheGet(CHIAVE, Infinity) || {};
export const annota = (cose) => cacheSet(CHIAVE, { ...nota(), ...cose });

/** Sincrona e senza rete: vale la pena chiedere a ESPN? */
export function controllaApertura() {
    if (location.hash && location.hash !== '#home') return false;
    // 'reload' e 'back_forward' non sono un'apertura
    const tipo = performance.getEntriesByType?.('navigation')?.[0]?.type;
    if (tipo && tipo !== 'navigate') return false;
    return !(nota().rivedi > Date.now());
}

/** Senza rete: e' quasi certo che si giochi (il kickoff e' appena passato, o si giocava poco fa). */
export function sembraVivo() {
    const { kickoff, vivo } = nota(), da = (t) => t && Date.now() >= t && Date.now() - t < PARTITA_MS;
    return !!(da(kickoff) || da(vivo));
}

const entro = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms, null))]);

let tardi = null, prima = null;
/** Il tabellone di adesso, chiesto una volta per caricamento e aspettato con calma (null se ESPN non risponde). */
export function partiteConCalma() {
    tardi ??= import('../data/nfl-schedule.js?v=561').then(async m => await m.getPartiteOra(8000) || m.getPartiteOra(8000)).catch(() => null);
    return tardi;
}

/** La stessa, se arriva in tempo per scegliere lo scheletro (0,7 s). index.html e `boot()` leggono questa: cosi' scelgono uguale. */
export const primaRisposta = () => (prima ??= entro(partiteConCalma(), 700));

/* Le giornate NFL in cui la lega gioca: oltre, il Live non ha sfide. (`superBowlWeek`
   di data.js, che qui non si puo' importare: si porta dietro Firebase.) */
const ULTIMA_NOSTRA = 17;

let scelta = null;
/**
 * Home o Live? UNA decisione per caricamento: index.html ci sceglie lo
 * scheletro e `boot()` la pagina, quindi non possono mai dire due cose diverse.
 * Prima decidevano ognuno per conto suo: dopo una partita finita da poco
 * index.html stampava il Live senza aspettare, `boot()` scopriva che non si
 * giocava piu' e ripartiva con la home — due caricamenti in fila.
 * Se ESPN non risponde in 0,7 s si va a memoria (`sembraVivo`), e ci si resta.
 */
export const apreSulLive = () => (scelta ??= primaRisposta().then(ora => ora
    ? !!(ora.inCorso && ora.type === 2 && ora.week <= ULTIMA_NOSTRA)
    : sembraVivo()));
