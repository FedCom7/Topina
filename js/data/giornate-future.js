/**
 * Le giornate che restano da giocare, per le liste "partita per partita"
 * (scheda giocatore, drill di Analysis): il calendario NFL di Sleeper e
 * l'etichetta di ogni giornata della lega (W1…, PO, SB).
 *
 * Il calendario viene da Sleeper (`/schedule/nfl/regular/{anno}`) e non da
 * team_stats, che porta solo le partite GIOCATE. Resta in memoria per anno,
 * niente localStorage: una richiesta da ~30 KB per sessione.
 */
import { getSeasonConfig } from '../data.js?v=601';

const cache = new Map();

/** Le partite della regular season NFL: [{ week, home, away, status, date }]. */
export function calendarioSleeper(anno) {
    const a = String(anno || '');
    if (!a) return Promise.resolve([]);
    if (!cache.has(a)) {
        cache.set(a, fetch(`https://api.sleeper.com/schedule/nfl/regular/${a}`)
            .then(r => (r.ok ? r.json() : []))
            .then(x => (Array.isArray(x) ? x : []))
            .catch(() => { cache.delete(a); return []; }));
    }
    return cache.get(a);
}

/** Le sigle che ESPN, nflverse e Sleeper scrivono diverse per la stessa squadra. */
const SIGLA = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR', OAK: 'LV', SD: 'LAC' };
export const sigla = (a) => { const s = String(a || '').toUpperCase(); return SIGLA[s] || s; };

/** L'ultima giornata della lega (il Super Bowl): oltre, i punti non contano. */
export const fineLega = (anno) => getSeasonConfig(anno).superBowlWeek;

/** "W12", e per le due giornate finali della lega "PO" e "SB". */
export function etichettaGiornata(w, anno) {
    const c = getSeasonConfig(anno);
    if (Number(w) === c.superBowlWeek) return 'SB';
    if (Number(w) === c.playoffWeek) return 'PO';
    return `W${w}`;
}

/**
 * Le giornate dopo `dopo` fino al Super Bowl della lega, per la squadra NFL
 * `squadra`: [{ w, bye: true }] o [{ w, avv, fuori, data, giocata }].
 * Vuoto se il calendario non conosce la squadra (niente righe inventate).
 */
export function giornateDopo(cal, squadra, dopo, anno) {
    const sq = sigla(squadra);
    const lista = Array.isArray(cal) ? cal : [];
    if (!sq || !lista.some(g => sigla(g.home) === sq || sigla(g.away) === sq)) return [];
    const out = [];
    for (let w = (Number(dopo) || 0) + 1; w <= fineLega(anno); w++) {
        const g = lista.find(x => Number(x.week) === w && (sigla(x.home) === sq || sigla(x.away) === sq));
        if (!g) { out.push({ w, bye: true }); continue; }
        const fuori = sigla(g.away) === sq;
        out.push({ w, avv: fuori ? sigla(g.home) : sigla(g.away), fuori, data: g.date || '', giocata: g.status === 'complete' });
    }
    return out;
}

/** "Sun, Dec 27" da "2026-12-27" (Sleeper da' il giorno, non l'ora). */
export function dataBreve(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return '';
    return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US',
        { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
