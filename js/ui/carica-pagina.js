/**
 * Topina League — il caricamento delle pagine intere: l'allenamento NELLA pagina.
 *
 * Una sezione che carica mostra un `.loading-state` (spinner e "Loading...").
 * Su una pagina intera quello spinner e' un francobollo in mezzo al nero: al
 * suo posto, nello stesso punto della pagina — sotto titolo e selettori, che
 * restano dove sono — l'allenamento pregame (js/ui/loading-practice.js), alto
 * fino al fondo dello schermo: su desktop largo quanto il riquadro del
 * contenuto (a destra del titolo verticale), sul telefono da bordo a bordo.
 *
 * Provato prima come velo a tutto schermo sopra la pagina: scartato
 * dall'utente (2026-12-20), gli omini devono stare nella pagina come stava lo
 * spinner.
 *
 * Quale `.loading-state` e' "della pagina" si decide dalla MISURA, non da chi
 * lo scrive: quasi tutte le sezioni scrivono il loro con innerHTML appena
 * aperte (misurato su 18 pagine). Conta se e' largo quanto la pagina (almeno
 * il 60% della sezione) e sopra di lui ci sono al massimo titolo e selettori
 * (320 px); quelli dentro una card, una scheda o sotto un contenuto gia'
 * pronto restano spinner. Un MutationObserver lo trasforma prima che il
 * browser lo disegni, quindi lo spinner vecchio non si vede mai.
 */
import { practiceLoader } from './loading-practice.js?v=2';

/** Lo spinner `ls` e' quello della pagina? (solo nella sezione aperta, non sulla home) */
function diPagina(ls) {
    const sez = ls.closest('.page-section');
    if (!sez || sez.id === 'home' || !sez.classList.contains('active')) return false;
    if (ls.closest('.sipario, .tl-practice')) return false;
    const r = ls.getBoundingClientRect(), rs = sez.getBoundingClientRect();
    if (!r.width || !rs.width) return false;
    return r.width >= rs.width * 0.6 && r.top - Math.max(rs.top, 0) < 320;
}

/** Il campo largo quanto lo schermo e alto fino al fondo, da dove sta lo spinner. */
function misura(ls) {
    const campo = ls.querySelector(':scope > .tl-practice');
    if (!campo) return;
    const r = ls.getBoundingClientRect();
    // su desktop dentro il riquadro del contenuto (a destra del titolo
    // verticale delle pagine che lo hanno), sul telefono da bordo a bordo
    const telefono = matchMedia('(max-width: 768px)').matches;
    campo.style.width = telefono ? `${document.documentElement.clientWidth}px` : '100%';
    campo.style.marginLeft = telefono ? `${-r.left}px` : '0';
    // fino al fondo della prima schermata (la pagina si apre in cima)
    campo.style.height = `${Math.max(360, innerHeight - (r.top + scrollY))}px`;
}

function trasforma(ls) {
    const testo = ls.querySelector('p')?.textContent?.trim().replace(/\.{2,}$|…$/, '') || 'Loading';
    ls.classList.add('ls-pagina');
    ls.insertAdjacentHTML('beforeend', practiceLoader(testo));
    misura(ls);
}

function guarda(radice) {
    const lista = radice.matches?.('.loading-state') ? [radice] : radice.querySelectorAll?.('.loading-state') || [];
    for (const ls of lista) if (!ls.classList.contains('ls-pagina') && diPagina(ls)) trasforma(ls);
}

let avviato = false;

/** Una volta, all'avvio: sorveglia gli spinner che le sezioni scrivono. */
export function marcaCaricamenti() {
    if (avviato) return;
    avviato = true;
    new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) guarda(n);
    }).observe(document.body, { childList: true, subtree: true });
    addEventListener('resize', () => document.querySelectorAll('.loading-state.ls-pagina').forEach(misura));
}

/** Dopo ogni cambio di pagina (app.js `navigate`): gli spinner gia' scritti in index.html. */
export function caricaPagina(sez) {
    if (sez && sez.id !== 'home') guarda(sez);
}
