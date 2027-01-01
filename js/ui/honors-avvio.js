/**
 * Quando va in onda la cerimonia dei Topina Honors.
 *
 * La scena e' in `sections/honors-ceremony.js` e si scarica solo quando serve:
 * qui c'e' il cancello, che gira a ogni apertura e deve costare niente.
 *
 * Va in onda da sola UNA volta per stagione e per dispositivo, la prima volta
 * che si entra dal mercoledi' prima della finale (`serataHonors`, il giorno dopo
 * la chiusura delle semifinali; prima i vincitori restano nascosti in tutto il
 * sito). Viene dopo Night Recap e Final Whistle, se
 * partono anche loro: prima la notte, poi la mia partita, poi i premi. Dal 16 gennaio non parte piu' da sola: su un telefono nuovo, a marzo,
 * sarebbe una sorpresa fuori tempo. Si rivede quando si vuole da #honors.
 *
 * `?ceremony=2025` la forza (senza segnarla vista).
 */

import { CURRENT_SEASON, fetchFantasyData, getSeasonConfig } from '../data.js?v=601';
import { serataHonors } from '../data/honors.js?v=731';
import { tieni, rilascia, rilasciato } from './sipario.js?v=4';

const CHIAVE = 'topina-honors-v1';      // segnalibro: l'ultima stagione vista

const vista = () => { try { return localStorage.getItem(CHIAVE) || ''; } catch { return ''; } };
const segna = (anno) => { try { localStorage.setItem(CHIAVE, String(anno)); } catch { /* si rivedra' */ } };

function neiGiorniGiusti(anno, ora = new Date()) {
    return ora >= serataHonors(anno) && ora < new Date(+anno + 1, 0, 16);
}

const playoffChiusi = (data, anno) =>
    (data?.weeks?.[String(getSeasonConfig(anno).playoffWeek)]?.matchups || [])
        .some(m => parseFloat(m.team1?.score) > 0 || parseFloat(m.team2?.score) > 0);

/** Manda in onda la cerimonia di un anno. Torna false se non e' il momento. */
export async function mostraCerimonia(anno, opz) {
    const m = await import('../sections/honors-ceremony.js?v=54');
    return m.cerimonia(anno, opz);
}

/** Aspetta che Night Recap e Final Whistle abbiano finito (sipario e scena). */
async function finitiGliAltri() {
    await Promise.all([rilasciato('nr'), rilasciato('wr')]);
    const occupato = () => document.querySelector('.nr-overlay, .wr-overlay, .pf-overlay');
    if (!occupato()) return;
    await new Promise(ok => {
        const oss = new MutationObserver(() => { if (!occupato()) { oss.disconnect(); ok(); } });
        oss.observe(document.body, { childList: true });
    });
}

let inCorso = false, ultimo = 0;
async function controlla(forzata) {
    const anno = forzata || CURRENT_SEASON;
    if (inCorso) return;
    inCorso = true;
    ultimo = Date.now();
    // Con la rete lenta non si tiene nessuno davanti al sipario: dopo il tetto si
    // apre il sito, e la cerimonia resta per la prossima apertura.
    let tetto = 0, scaduta = false;
    const parti = () => { tetto = setTimeout(() => { scaduta = true; rilascia('hn'); }, 12000); };
    try {
        if (!forzata && !playoffChiusi(await fetchFantasyData(anno), anno)) return;
        await finitiGliAltri();
        parti();
        await mostraCerimonia(anno, {
            valida: () => !scaduta,
            onMontata: () => { clearTimeout(tetto); rilascia('hn'); },
            onChiudi: () => { if (!forzata) segna(anno); },
        });
    } catch (e) {
        console.warn('[honors] cerimonia saltata:', e?.message || e);
    } finally {
        clearTimeout(tetto);
        inCorso = false;
        rilascia('hn');
    }
}

/** Chiamata da `boot()` dopo Night Recap e Final Whistle; sincrona fino al
 *  sipario, che copre la home (mostra i vincitori in una card). */
export function avviaCerimonia() {
    const forzata = /^\d{4}$/.exec(new URLSearchParams(location.search).get('ceremony') || '')?.[0];
    // Pagina rimasta aperta da prima della serata: ha ancora la busta e il drappo
    // sulla home. Si ricarica, e la cerimonia parte da se' sul sito aggiornato.
    const daPrima = !neiGiorniGiusti(CURRENT_SEASON);
    const tocca = () => vista() !== String(CURRENT_SEASON) && neiGiorniGiusti(CURRENT_SEASON);
    document.addEventListener('visibilitychange', () => {
        // su Game Day i recap non partono (js/app.js)
        if (document.visibilityState !== 'visible' || document.documentElement.classList.contains('pg-gameday') || !tocca()) return;
        if (daPrima) { location.reload(); return; }
        if (Date.now() - ultimo > 10 * 60 * 1000) controlla();
    });
    if (!forzata && !tocca()) return;
    tieni('hn', { crea: true });
    controlla(forzata);
}
