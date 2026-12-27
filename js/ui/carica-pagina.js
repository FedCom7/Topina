/**
 * Topina League — il caricamento delle pagine intere: UNA azione, in mezzo.
 *
 * Una sezione che carica mostra un `.loading-state` (spinner e "Loading...").
 * Su una pagina intera al posto dello spinner va UNA scena sola, nel mezzo
 * dello spazio che resta sotto titolo e selettori (alto fino al fondo dello
 * schermo): una delle due storiche degli spinner (js/ui/spinner.js), `run`
 * e `pass`, mai la stessa due volte di fila.
 *
 * Le postazioni dell'allenamento (js/ui/loading-practice.js) una alla volta
 * sono state nel sorteggio un giorno solo: l'utente le ha tolte (2026-12-20)
 * e le tiene nel banco dei caricamenti, ci si lavora piu' avanti. Il ramo
 * che le monta resta qui sotto (`ALLENAMENTO`), spento.
 *
 * Storia, perche' non si rifaccia: l'allenamento a tutto schermo come velo
 * sopra la pagina e' stato scartato, poi quello stesso allenamento NELLA
 * pagina (tutte le postazioni insieme) — l'utente ha chiesto di tornare
 * all'azione singola in centro, alternando (2026-12-20).
 *
 * Quale `.loading-state` e' "della pagina" si decide dalla MISURA, non da chi
 * lo scrive: quasi tutte le sezioni scrivono il loro con innerHTML appena
 * aperte. Conta se e' largo quanto la pagina (almeno il 60% della sezione) e
 * sopra di lui ci sono al massimo titolo e selettori (320 px); quelli dentro
 * una card, una scheda o sotto un contenuto gia' pronto restano spinner. Un
 * MutationObserver lo trasforma prima che il browser lo disegni.
 *
 * Quando la sezione mette il contenuto al suo posto, la scena sparisce e basta:
 * il finale con l'omino che diventava inchiostro (js/ui/inchiostro.js) e' stato
 * tolto dal sito il 26-12-2026 e vive solo in preview-loaders.html.
 */
import { practiceStation, practiceStations, startPracticeLoaders } from './loading-practice.js?v=4';
import { startLoadingArt } from './spinner.js?v=16';

const STORICHE = ['run', 'pass'];
// le postazioni dell'allenamento nel sorteggio: spente, vedi in testa
const ALLENAMENTO = false;
// px per unita' del disegno: gli omini alti quanto quelli degli spinner
const SCALA = 1.15;

let ultima = '';
/** Una scena a caso, mai quella di prima. */
function sorteggia() {
    const tutte = ALLENAMENTO ? [...STORICHE, ...practiceStations()] : STORICHE;
    const scelte = tutte.filter(n => n !== ultima);
    ultima = scelte[Math.floor(Math.random() * scelte.length)];
    return ultima;
}

/** Il markup della scena: lo spinner storico o una postazione sola. */
function scena(nome) {
    return STORICHE.includes(nome)
        ? `<div class="spinner ls-azione" data-art="${nome}"></div>`
        : practiceStation(nome).replace('class="tl-practice tl-practice--one"', 'class="tl-practice tl-practice--one ls-azione"');
}

/** Monta la scena dentro `box` al posto del suo spinner (o in testa). */
export function mettiAzione(box, nome = sorteggia()) {
    const vecchia = box.querySelector(':scope > .spinner, :scope > .ls-azione, :scope > .tl-practice');
    const t = document.createElement('template');
    t.innerHTML = scena(nome).trim();
    const nuova = t.content.firstElementChild;
    if (vecchia) vecchia.replaceWith(nuova); else box.prepend(nuova);
    // le due scene si disegnano da se': qui solo subito, prima del prossimo fotogramma
    if (STORICHE.includes(nome)) startLoadingArt();
    else {
        startPracticeLoaders();
        // la postazione si misura dal suo viewBox: omini della stessa misura
        // degli spinner, mai piu' larga dello schermo
        const vb = nuova.querySelector('svg')?.viewBox?.baseVal;
        if (vb?.width) nuova.style.width = `min(${Math.round(vb.width * SCALA)}px, 92vw)`;
    }
    return nuova;
}

/** Lo spinner `ls` e' quello della pagina? (solo nella sezione aperta, non sulla home) */
function diPagina(ls) {
    const sez = ls.closest('.page-section');
    if (!sez || sez.id === 'home' || !sez.classList.contains('active')) return false;
    if (ls.closest('.sipario, .tl-practice')) return false;
    const r = ls.getBoundingClientRect(), rs = sez.getBoundingClientRect();
    if (!r.width || !rs.width) return false;
    return r.width >= rs.width * 0.6 && r.top - Math.max(rs.top, 0) < 320;
}

/** Alto fino al fondo della prima schermata: la scena sta nel mezzo di quello spazio. */
function misura(ls) {
    const r = ls.getBoundingClientRect();
    ls.style.minHeight = `${Math.max(320, innerHeight - (r.top + scrollY))}px`;
}

function trasforma(ls) {
    ls.classList.add('ls-pagina');
    // sotto il sipario d'apertura la stessa scena: quando si abbassa non cambia niente
    const sip = document.querySelector('.sipario-su #sipario .ls-azione');
    mettiAzione(ls, sip ? (sip.dataset.art || sip.dataset.only) : undefined);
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
