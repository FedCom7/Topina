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
 * Quando la sezione mette il contenuto al suo posto, l'omino diventa
 * l'inchiostro che scrive la pagina (js/ui/inchiostro.js). Tolto dal DOM non
 * ha piu' ne' posto ne' posa: il posto si tiene a mente mentre carica, la posa
 * si ritrova rimettendo l'orologio delle sue animazioni dov'era.
 */
import { practiceStation, practiceStations, startPracticeLoaders } from './loading-practice.js?v=4';
import { startLoadingArt } from './spinner.js?v=16';
import { inchiostro } from './inchiostro.js?v=2';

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
    segui(ls);
}

const BREVE = 250;          // ms: un caricamento che non si e' visto non si scioglie
const seguiti = new Map();  // .ls-pagina -> { sez, nato, r }

/** Tiene a mente dov'e' la figura: quando la sezione la toglie e' tardi per misurarla. */
function segui(ls) {
    const s = { sez: ls.closest('.page-section'), nato: performance.now(), r: null };
    seguiti.set(ls, s);
    const guardaPosto = () => {
        if (!ls.isConnected) return;
        const r = ls.querySelector('.ls-azione > svg')?.getBoundingClientRect();
        if (r?.width) s.r = { x: r.left, y: r.top, w: r.width, h: r.height, alto: ls.getBoundingClientRect().top };
        setTimeout(guardaPosto, 100);
    };
    requestAnimationFrame(guardaPosto);
}

const scenaSopra = () => document.querySelector('.nr-overlay, .wr-overlay, .hc-overlay');

/** La sezione ha tolto `ls`: se al suo posto c'e' la pagina, l'omino la scrive. */
function sciogli(ls, s, blocchi) {
    if (!s.r || performance.now() - s.nato < BREVE || !s.sez.classList.contains('active')) return;
    // sotto il sipario non si vede: lo fa lui quando si abbassa (`sipario-giu`)
    if (document.documentElement.classList.contains('sipario-su') || scenaSopra()) return;
    if (s.sez.querySelector('.loading-state.ls-pagina')) return;
    const svg = ls.querySelector('.ls-azione > svg');
    if (!svg) return;
    const posto = document.createElement('div');
    posto.className = 'inchiostro-posa';
    posto.style.cssText = `left:${s.r.x}px;top:${s.r.y}px;width:${s.r.w}px;height:${s.r.h}px`;
    const spin = document.createElement('div');
    spin.className = 'spinner';
    spin.dataset.tlArt = '1';
    spin.style.cssText = 'width:100%;height:100%';
    spin.append(svg);
    posto.append(spin);
    document.body.append(posto);
    const eta = performance.now() - s.nato;
    svg.getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = eta; });
    try { inchiostro(svg, { radice: s.sez, sotto: s.r.alto - 4, blocchi }); } catch (e) { console.warn('[inchiostro]', e.message); }
    posto.remove();
}

/** Il sipario d'apertura si abbassa su una pagina pronta: scioglie il suo omino. */
function dalSipario(ev) {
    const sez = document.querySelector('.page-section.active'), svg = ev.detail.querySelector('.ls-azione > svg');
    if (!sez || sez.id === 'home' || !svg || scenaSopra() || sez.querySelector('.loading-state.ls-pagina')) return;
    try { if (inchiostro(svg, { radice: sez, blocchi: [...sez.children] })) ev.preventDefault(); } catch (e) { console.warn('[inchiostro]', e.message); }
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
        for (const [ls, s] of seguiti) {
            if (ls.isConnected) continue;
            seguiti.delete(ls);
            // quello che e' arrivato insieme: solo i blocchi di primo livello
            const nuovi = muts.flatMap(m => [...m.addedNodes]).filter(n => n.nodeType === 1 && n.isConnected && s.sez.contains(n) && n.getBoundingClientRect().bottom > (s.r?.alto ?? 0));
            sciogli(ls, s, nuovi.filter(n => !nuovi.some(p => p !== n && p.contains(n))));
        }
    }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('sipario-giu', dalSipario);
    addEventListener('resize', () => document.querySelectorAll('.loading-state.ls-pagina').forEach(misura));
}

/** Dopo ogni cambio di pagina (app.js `navigate`): gli spinner gia' scritti in index.html. */
export function caricaPagina(sez) {
    if (sez && sez.id !== 'home') guarda(sez);
}
