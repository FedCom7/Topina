/**
 * Topina League — LEAGUE che si riempie.
 *
 * E' il caricamento della home. La card Topina a schermo e' gia' quella vera
 * (js/ui/skeleton.js), e l'unica cosa che le manca e' il pieno della scritta
 * LEAGUE, che avanza da sinistra. Finche' si aspetta rallenta senza arrivare
 * mai in fondo; quando i dati ci sono (`finisciCorsa`) chiude la E. A quel
 * punto la card e' identica a quella della home, e si scambiano.
 *
 * La scritta e' in due copie sovrapposte: il pieno, tagliato a destra del
 * bordo che avanza, e il contorno (`.sk-gemella`), tagliato a sinistra.
 * (Un omino che ci correva sopra e' stato provato e tolto dall'utente.)
 */
const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const attesa = (ms) => new Promise(r => setTimeout(r, ms));

const CORSA = 6500, ARRIVA = 0.86;   // ms, quota della scritta senza dati

let corsa = null;

/** Comincia a riempire la scritta dell'hero dello scheletro, `ritardo` ms dopo. */
export function avviaCorsa(hero, ritardo = 0) {
    const pieno = hero?.querySelector('.mc-wordmark .mc-word--fill');
    if (!pieno || ridotto()) return;
    const vuoto = document.createElement('span');
    vuoto.className = 'mc-word mc-word--outline sk-gemella';
    vuoto.textContent = pieno.textContent;
    pieno.before(vuoto);
    pieno.style.clipPath = 'inset(0 100% 0 0)';
    const c = corsa = { pieno, vuoto, anim: [], da: 0, verso: 0, finita: null };
    // le misure vogliono il carattere vero, e la scritta gia' comparsa
    Promise.all([Promise.race([document.fonts?.ready, attesa(ritardo + 700)]), attesa(ritardo)]).then(() => {
        if (corsa === c && !c.finita && hero.isConnected) verso(c, ARRIVA, CORSA, 'cubic-bezier(.12,.5,.35,1)');
    });
}

/** Dove e' arrivato adesso il pieno, 0..1 della scritta. */
function adesso(c) {
    return c.da + (c.verso - c.da) * (c.anim[0]?.effect?.getComputedTiming?.().progress ?? 1);
}

/** Porta il pieno fino alla quota `p` della scritta. */
function verso(c, p, ms, easing) {
    const da = adesso(c);
    c.anim.forEach(a => a.cancel());
    // si rimisura a ogni tratto: un tema che si accende a meta' rimpicciolisce la scritta
    const g = document.createRange();
    g.selectNodeContents(c.pieno);
    const rp = c.pieno.getBoundingClientRect(), rt = g.getBoundingClientRect();
    Object.assign(c, { da, verso: p });
    const taglio = (q) => rt.left - rp.left + rt.width * q, o = { duration: ms, easing, fill: 'both' };
    c.anim = [
        c.pieno.animate([da, p].map(q => ({ clipPath: `inset(-20% ${q >= 1 ? -20 : rp.width - taglio(q)}px -20% -20px)` })), o),
        c.vuoto.animate([da, p].map(q => ({ clipPath: `inset(-20% -20px -20% ${taglio(q)}px)` })), o),
    ];
    return c.anim[0].finished.catch(() => { });
}

/**
 * I dati ci sono: il pieno chiude la scritta. La promessa si risolve li' (e' il
 * momento dello scambio). Chiamata due volte vale una.
 */
export function finisciCorsa() {
    const c = corsa;
    if (!c) return Promise.resolve();
    return c.finita ||= (async () => {
        await Promise.race([verso(c, 1, 260 + 420 * (1 - adesso(c)), 'cubic-bezier(.4,0,.3,1)'), attesa(900)]);
        c.anim.forEach(a => a.cancel());
        c.pieno.style.clipPath = '';
        c.vuoto.remove();
        if (corsa === c) corsa = null;
    })();
}
