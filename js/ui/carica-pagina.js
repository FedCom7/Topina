/**
 * Topina League — il caricamento a pagina intera fra una sezione e l'altra.
 *
 * Ogni sezione di index.html nasce con il suo `.loading-state` (spinner e
 * "Loading..."), che la sezione cancella scrivendo il contenuto vero. Su una
 * pagina intera quello spinner e' un francobollo in mezzo al nero: al suo
 * posto, a tutto schermo sotto il menu, l'allenamento pregame
 * (js/ui/loading-practice.js).
 *
 * Tre regole:
 *
 *  - CONTANO SOLO I CARICAMENTI DI index.html, marcati `ls-pagina` all'avvio
 *    (`marcaCaricamenti`): sono quelli della pagina intera. Gli spinner che le
 *    sezioni scrivono dopo, dentro una card o una scheda, restano spinner —
 *    tenendo coperta la pagina per quelli si nasconderebbe proprio la parte
 *    gia' pronta.
 *  - NIENTE LAMPI: compare solo se dopo 300 ms la pagina sta ancora
 *    caricando. Una sezione gia' visitata, o in cache, non lo mostra mai.
 *  - LA HOME NO: ha il suo scheletro (js/ui/skeleton.js), che e' meglio di
 *    qualunque animazione perche' sa gia' com'e' fatta la pagina.
 *
 * Un tetto di 10 s: una sezione rimasta a meta' non deve restare coperta.
 */
import { practiceLoader } from './loading-practice.js?v=1';

const RITARDO_MS = 300;
const TETTO_MS = 10000;
let turno = null;

/** Marca i caricamenti a pagina intera scritti in index.html. Una volta, all'avvio. */
export function marcaCaricamenti() {
    document.querySelectorAll('.page-section:not(#home) .loading-state').forEach(e => e.classList.add('ls-pagina'));
}

const staCaricando = (sez) => sez.classList.contains('active') && !!sez.querySelector('.ls-pagina');

/** Il nome della pagina, per la scritta sotto gli omini. */
function nomeDi(sez) {
    const t = sez.querySelector('.section-title')?.textContent?.trim();
    return t ? `Loading ${t}` : 'Loading';
}

function togli(el) {
    if (!el?.isConnected) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return el.remove();
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = () => el.remove();
}

/** Copre la sezione appena aperta finche' non ha scritto il suo contenuto. */
export function caricaPagina(sez) {
    const mio = {};
    turno = mio;
    document.querySelectorAll('.carica-pagina').forEach(togli);
    if (!sez || sez.id === 'home' || !staCaricando(sez)) return;
    const t0 = Date.now();
    let el = null;
    const guarda = () => {
        if (turno !== mio) return togli(el);
        if (!staCaricando(sez) || Date.now() - t0 > TETTO_MS) { turno = null; return togli(el); }
        if (!el && Date.now() - t0 >= RITARDO_MS) {
            el = document.createElement('div');
            el.className = 'carica-pagina';
            el.innerHTML = practiceLoader(nomeDi(sez));
            document.body.appendChild(el);
        }
        setTimeout(guarda, 120);
    };
    setTimeout(guarda, 120);
}
