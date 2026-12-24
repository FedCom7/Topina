/**
 * League History: carica le stagioni chiuse e passa la mano a js/ui/storia.js, che le
 * disegna. I conti stanno in js/data/storia-lega.js.
 */
import { caricaStoria, montaStoria } from '../ui/storia.js?v=30';

let loaded = false;

export async function initHistory() {
    if (loaded) return;
    loaded = true;
    const box = document.getElementById('history-timeline');
    try {
        montaStoria(box, await caricaStoria());
    } catch (e) {
        // una stagione che non arriva racconterebbe una storia falsa: meglio dirlo, e
        // riprovare alla prossima visita
        console.error(e);
        loaded = false;
        box.innerHTML = '<div class="empty-state"><p class="empty-state-text">The history did not load completely. Reload the page to try again.</p></div>';
    }
}
