/**
 * Una pagina con piu' viste sotto lo stesso titolo: una fila di schede, un anno
 * solo per tutte, e un riquadro per vista. La usano le tre pagine unite del
 * menu Players (`sections/players-hub.js`).
 *
 * Ogni vista ha il suo indirizzo (#depth/offenses), cosi' tornando indietro da
 * una scheda giocatore si ritrova quella che si guardava. Cambiare scheda usa
 * `replaceState`: il tasto indietro riporta alla pagina di prima, non a ogni
 * scheda aperta, e non scatta `hashchange` (che riporterebbe in cima).
 *
 * Markup, in index.html: `<div data-viste></div>` per la barra e un
 * `<div id="…">` per ogni riquadro dichiarato in `box`. Piu' viste possono
 * condividere lo stesso riquadro.
 */
import { pickDropdownHTML, bindPickDropdown } from './dropdown-pick.js?v=2';
import { montaGhiera } from './ghiera.js?v=1';

/** La stessa soglia del CSS di `.vs-barra`. */
const TELEFONO = window.matchMedia('(max-width: 700px)');

/**
 * Sul telefono le tendine di una vista stanno accanto all'anno, nella barra
 * della pagina, invece che sotto il testo. Ogni modulo la chiama DOPO aver
 * agganciato le sue tendine: si spostano i nodi, e gli ascoltatori con loro.
 * Un riquadro nascosto non sposta niente — e' una vista che ha finito di
 * caricare quando se ne guardava gia' un'altra.
 */
export function sistemaTendine(wrap) {
    const posto = wrap.closest('.page-section')?.querySelector('[data-tendine]');
    if (!posto || wrap.hidden) return;
    posto.replaceChildren();
    const tendine = wrap.querySelector('.an-controls');
    if (tendine && TELEFONO.matches) posto.append(...tendine.children);
}

/**
 * @param {object} cfg
 *  - `base`     hash della pagina e id della section ('depth')
 *  - `alias`    vecchi indirizzi → id vista ({ offenses: 'offenses' })
 *  - `anni`, `anno`
 *  - `viste`    [{ id, label, box, mostra(anno, barra), extra?(), onExtra?() }]
 *               la prima e' quella che si apre con l'hash nudo
 * @returns la init da dare al router: va chiamata a OGNI navigazione.
 */
export function creaPagina({ base, alias = {}, anni, anno, viste }) {
    let scelta = viste[0];
    let montata = false;
    const sezione = () => document.getElementById(base);

    function barra() {
        const box = sezione()?.querySelector('[data-viste]');
        if (!box) return;
        box.innerHTML = `
        <div class="ghiera vs-schede"><div class="an-avg-toggle ghiera-riga" role="tablist">${viste.map(v =>
            `<button class="an-avg-pill${v === scelta ? ' active' : ''}" type="button" role="tab" aria-selected="${v === scelta}" data-vista="${v.id}">${v.label}</button>`).join('')}</div></div>
        <div class="vs-anno"><div class="vs-tendine" data-tendine></div>${scelta.extra?.() || ''}${pickDropdownHTML('year', anni.map(y => ({ value: y, label: y })), anni.map(String).indexOf(String(anno)))}</div>`;
        montaGhiera(box.querySelector('.ghiera-riga'));
        bindPickDropdown(box, (id, value) => {
            if (id !== 'year') return;
            anno = value;
            monta();
        });
        box.querySelector('[data-vista-extra]')?.addEventListener('click', () => scelta.onExtra?.());
        box.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => {
            const v = viste.find(x => x.id === b.dataset.vista);
            if (!v || v === scelta) return;
            scelta = v;
            indirizzo();
            monta();
        }));
    }

    /** L'hash canonico della vista: anche i vecchi indirizzi diventano questo. */
    function indirizzo() {
        const h = scelta === viste[0] ? `#${base}` : `#${base}/${scelta.id}`;
        if (location.hash !== h) history.replaceState(history.state, '', h);
    }

    function monta() {
        barra();
        for (const id of new Set(viste.map(v => v.box))) {
            const el = document.getElementById(id);
            if (!el) continue;
            el.hidden = id !== scelta.box;
            // Il "Loading..." scritto in index.html sta nel primo riquadro: se
            // si apre un'altra vista non lo toglierebbe nessuno, e il sipario
            // d'apertura (rilasciaQuandoPronta) lo aspetterebbe fino al tetto.
            if (!montata && el.hidden) el.replaceChildren();
        }
        montata = true;
        scelta.mostra(String(anno), barra);
    }

    // girando il telefono le tendine cambiano posto: si ridisegna la vista
    TELEFONO.addEventListener?.('change', () => {
        if (montata && sezione()?.classList.contains('active')) monta();
    });

    return () => {
        const [radice, sotto] = location.hash.slice(1).split('/');
        const id = alias[radice] || sotto;
        scelta = viste.find(v => v.id === id) || viste[0];
        indirizzo();
        monta();
    };
}
