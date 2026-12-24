/**
 * Le preferenze di chi guarda: poche, piccole, e di questo browser soltanto.
 *
 * NON sono una cache e non passano da `utils/storage.js`: quella tiene dati
 * che si possono sempre riscaricare e che lo sfratto puo' buttare via. Qui
 * dentro ci sono le scelte dell'utente — squadra del cuore, visione del Live,
 * tema — che se sparissero andrebbero rifatte a mano. In tutto una manciata di
 * byte. Si cambiano tutte dalla pagina Settings (sections/settings.js).
 *
 * Chi cambia una preferenza emette un evento sulla finestra, cosi' una pagina
 * gia' aperta si adegua senza ricaricare.
 */

const CHIAVE_SQUADRA = 'topina-team';

/** La squadra del cuore (chiave: capi | lasers | oscurus | sommo), o null. */
export function squadraPreferita() {
    try {
        const v = localStorage.getItem(CHIAVE_SQUADRA);
        return v || null;
    } catch {
        return null;   // storage bloccato: si vive senza preferenze
    }
}

/** La imposta (null per toglierla) e avvisa chi e' gia' a schermo. */
export function impostaSquadraPreferita(chiave) {
    try {
        if (chiave) localStorage.setItem(CHIAVE_SQUADRA, chiave);
        else localStorage.removeItem(CHIAVE_SQUADRA);
    } catch { /* storage bloccato: vale per questa visita */ }
    window.dispatchEvent(new CustomEvent('topina:squadra', { detail: { chiave: chiave || null } }));
}

const CHIAVE_VISTA = 'topina-live-vista';

/** Le tre visioni del Live. La prima e' quella di partenza. */
export const VISTE_LIVE = ['campo', 'lame', 'zone'];

/** Come si vede il Live: 'campo', 'lame' (la formazione a tutto schermo) o 'zone' (il campo dipinto). */
export function vistaLive() {
    let v = null;
    try { v = localStorage.getItem(CHIAVE_VISTA); } catch { /* storage bloccato */ }
    return VISTE_LIVE.includes(v) ? v : VISTE_LIVE[0];
}

/** La imposta: il Live gia' aperto si ridisegna con quella. */
export function impostaVistaLive(vista) {
    if (!VISTE_LIVE.includes(vista)) return;
    try { localStorage.setItem(CHIAVE_VISTA, vista); } catch { /* storage bloccato: vale per questa visita */ }
    window.dispatchEvent(new CustomEvent('topina:vista', { detail: { vista } }));
}

/** Tema chiaro o scuro: la radice, il salvataggio e l'avviso a chi disegna colori da JS. */
export function impostaTema(chiaro) {
    const root = document.documentElement;
    if (chiaro) root.dataset.theme = 'light'; else delete root.dataset.theme;
    try { localStorage.setItem('topina-theme', chiaro ? 'light' : 'dark'); } catch { /* storage bloccato: vale per la visita */ }
    window.dispatchEvent(new CustomEvent('topina:theme', { detail: { theme: chiaro ? 'light' : 'dark' } }));
}
