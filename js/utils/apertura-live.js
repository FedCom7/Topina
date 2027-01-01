/**
 * Aprendo l'app mentre si gioca, si finisce sul Live.
 *
 * Vale solo per l'APERTURA: indirizzo vuoto o `#home`, caricamento vero. Un
 * link diretto (`#stats`, una partita, un giocatore) porta dove dice; ricaricare
 * la pagina resta dov'e'; tornare su Home durante la partita, dal menu, e' una
 * scelta e non si tocca — quello e' un cambio di hash, qui non passa nemmeno.
 *
 * La domanda parte gia' da index.html (utils/partite-ora.js), che con la
 * risposta sceglie lo scheletro: home o Live. `boot()` legge la stessa risposta
 * PRIMA di disegnare (`apreSulLive`: una decisione sola, o si vedrebbero due
 * caricamenti). Se ESPN non risponde entro 0,7 s si apre la home, e ci
 * resta: se poi si gioca davvero (`siGiocaTardi`), al Live ci si entra dalla
 * card del Game Center (ui/tuffo-card.js). A meno che il kickoff sia appena
 * passato (`sembraVivo`): li' si apre il Live.
 *
 * Fuori partita quell'attesa sarebbe un costo per niente, quindi si ricorda
 * quando vale la pena riguardare: il prossimo kickoff, ma mai oltre 12 ore —
 * una partita puo' essere spostata, e dopo il Monday Night ESPN non ha ancora
 * in tabellone la settimana nuova. Fino ad allora nessuna richiesta e nessuna
 * attesa: `controllaApertura` si decide senza rete.
 */

import { annota, apreSulLive, partiteConCalma } from './partite-ora.js?v=2';
import { CURRENT_SEASON, getSeasonConfig } from '../data.js?v=601';

export { controllaApertura } from './partite-ora.js?v=2';

const RIVEDI_ENTRO_MS = 12 * 60 * 60 * 1000;

/**
 * Si sta giocando una partita della NOSTRA stagione? Conta qualunque partita
 * NFL in corso, non solo quelle dei nostri: e' il Live a dire chi gioca. Le
 * settimane oltre il Super Bowl della lega e i playoff NFL restano fuori: li'
 * il Live non ha sfide da mostrare.
 */
export async function siGiocaOra() {
    const live = await apreSulLive();
    // la risposta, appena c'e', vale per l'apertura dopo
    if (live) siGiocaTardi();
    return live;
}

/** La stessa domanda con la risposta aspettata fino in fondo, a home gia' partita. */
export const siGiocaTardi = async () => valuta(await partiteConCalma());

function valuta(ora) {
    if (!ora) return false;
    if (!ora.inCorso) {
        const adesso = Date.now();
        annota({ rivedi: Math.min(ora.prossimoKickoff ?? Infinity, adesso + RIVEDI_ENTRO_MS), kickoff: ora.prossimoKickoff, vivo: 0 });
        return false;
    }
    const nostra = ora.type === 2 && String(ora.year) === String(CURRENT_SEASON)
        && ora.week <= getSeasonConfig(ora.year).superBowlWeek;
    // le partite che non sono nostre non devono far sembrare vivo il Live
    annota(nostra ? { vivo: Date.now() } : { kickoff: 0, vivo: 0 });
    return nostra;
}
