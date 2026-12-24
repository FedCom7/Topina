/**
 * Hall of Fame (#halloffame): carica e basta. Chi viene eletto lo decide
 * js/data/hall-of-fame.js, la galleria la disegna js/ui/hall.js.
 */
import { datiHall } from '../data/hall-of-fame.js?v=643';
import { montaHall } from '../ui/hall.js?v=11';
import { initPlayerModal } from '../components/player-modal.js?v=899';

let initialized = false;

export function initHallOfFame() {
    if (initialized) return;
    initialized = true;
    initPlayerModal(); // "Full player card" e i nomi della scheda aprono il giocatore
    load();
}

async function load() {
    const wrap = document.getElementById('hof-content');
    if (!wrap) return;
    try {
        montaHall(wrap, await datiHall());
    } catch (e) {
        console.error('Hall of Fame error:', e);
        initialized = false; // tornando sulla pagina si riprova
        wrap.innerHTML = '<div class="empty-state"><p class="empty-state-text">The Hall of Fame did not load. Reload the page to try again.</p></div>';
    }
}
