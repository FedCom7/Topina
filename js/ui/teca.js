/**
 * La teca dei trofei: una coppa per titolo, sul piedistallo il logo di quel Super
 * Bowl (CSS `.pf-teca`, `.pf-tr`). La usano il recap del Super Bowl, dove la coppa
 * nuova si posa e le ante si chiudono, e la Trophy Room della pagina squadra, dove
 * sta ferma e chiusa.
 */

import { superBowlLogoSVG, sbEdition, faceFor, ensureFaceFont } from './sb-logo-svg.js?v=14';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Il logo di un'edizione, disegnato (sb-logo-svg.js). */
export function logoSB(anno, id) {
    const edition = sbEdition(anno);
    ensureFaceFont(faceFor(edition));
    return superBowlLogoSVG({ edition, crop: true, idPrefix: `${id}-${anno}`, theme: { wordmark: 'SUPER BOWL' } });
}

/** Il logo al tratto in filigrana (scripts/loghi-tratto.py). Il file fa da
 *  maschera, il colore e' del CSS. */
export function marchioHTML(k) {
    const url = `url('images/filigrana/${k}.webp')`;
    return `<div class="pf-marchi" aria-hidden="true"><i style="-webkit-mask-image:${url};mask-image:${url}"></i></div>`;
}

/**
 * `anni`: i titoli in ordine. `nuova`: l'ultima coppa arriva adesso. `tip(anno)`:
 * il testo al passaggio. Senza titoli resta un piedistallo vuoto.
 * Chi la usa mette `--h` (altezza di una coppa), `--n` e `--c` su un contenitore.
 */
export function tecaHTML({ chiave, nome, anni, nuova = false, tip }) {
    const n = anni.length || 1;
    const posto = (a, i) => `
        <div class="pf-tr${nuova && i === n - 1 ? ' is-nuova' : ''}"${tip ? ` data-tip="${esc(tip(a))}"` : ''}>
            <div class="pf-tr-coppa"><img src="Superbowl-logo/lombardi.webp" alt="${tip ? `${a} championship trophy` : ''}"></div>
            <div class="pf-tr-base"><span class="pf-tr-targa">${logoSB(a, 'teca')}<small>${a}</small></span></div>
        </div>`;
    const vuoto = '<div class="pf-tr is-vuota"><div class="pf-tr-coppa"></div><div class="pf-tr-base"><span class="pf-tr-targa"><small>No title yet</small></span></div></div>';
    return `<div class="pf-teca${nuova ? '' : ' is-ferma'}">
        <div class="pf-teca-cima">${esc(nome)}</div>
        <div class="pf-teca-vano">${marchioHTML(chiave)}
            <div class="pf-teca-posti">${anni.length ? anni.map(posto).join('') : vuoto}</div>
            ${n % 2 ? '<i class="pf-anta pf-anta--a is-sola"></i>' : '<i class="pf-anta pf-anta--a"></i><i class="pf-anta pf-anta--b"></i>'}<i class="pf-riflesso"></i>
        </div>
        <div class="pf-teca-base"></div>
    </div>`;
}
