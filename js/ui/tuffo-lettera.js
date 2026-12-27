/**
 * Topina League — il tuffo nella lettera: dalla home che carica al Night Recap.
 *
 * Aprendo il sito la home si mostra subito come scheletro, con l'hero gia'
 * disegnato a contorno (js/ui/skeleton.js). Se c'e' un replay della notte da
 * vedere, invece di riempirsi e diventare la home, la scritta LEAGUE si
 * riempie, viene verso chi guarda e lo schermo ci entra dentro: tutto diventa
 * del colore della scritta, e su quel colore compaiono i titoli del replay.
 * Poi il colore si apre sul replay.
 *
 * Tre scelte, e il perche':
 *
 *  - SI INGRANDISCE UNA COPIA, non la scritta vera. Quella sta dentro la card
 *    e dentro la sezione, sotto la barra del menu: per passarci sopra serve un
 *    livello `fixed` in cima a tutto. La copia porta TUTTI gli stili calcolati
 *    dell'originale (`copiaStili`), cosi' segue da sola il tema — Natale, i
 *    temi speciali del banco — senza conoscerli.
 *  - IL PUNTO in cui si entra e' il piu' interno della G di LEAGUE (scelta
 *    dall'utente; prima era la L),
 *    cercato pixel per pixel su un canvas col font vero (`cuoreLettera`):
 *    entrando sul bordo si vedrebbe a meta' corsa il nero accanto alla lettera.
 *    Il punto scivola anche verso il centro dello schermo mentre si avvicina.
 *  - IL COLORE PIENO e' un riquadro DENTRO la copia della parola, con lo
 *    stesso sfondo (sfumatura, misura e posizione) ma senza il ritaglio sul
 *    testo: ingrandito con lei, a schermo ha esattamente il colore della
 *    lettera in quel punto. Un colore scelto a parte non combacerebbe.
 *
 * Tutto il movimento e' WAAPI su transform/opacity (vedi il pregame del Super
 * Bowl, CLAUDE.md, per il perche' su WebKit).
 */

import { finisciCorsa } from './corsa-scritta.js?v=3';

const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const attesa = (ms) => new Promise(ok => setTimeout(ok, ms));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** L'hero dello scheletro della home, se e' a schermo e ci si puo' tuffare. */
export function heroDaTuffo() {
    if (ridotto()) return null;
    const card = document.querySelector('.page-section.active .sk-hero-card, #lab-root .sk-hero-card');
    if (!card || !card.isConnected) return null;
    const r = card.getBoundingClientRect();
    if (!r.width || r.bottom < 80 || r.top > innerHeight - 80) return null;
    return card;
}

/** Copia gli stili calcolati di `da` (e dei figli) su `a`: la copia e' identica ovunque stia. */
function copiaStili(da, a) {
    const cs = getComputedStyle(da);
    for (let i = 0; i < cs.length; i++) {
        const p = cs[i];
        a.style.setProperty(p, cs.getPropertyValue(p), cs.getPropertyPriority(p));
    }
    for (let i = 0; i < da.children.length; i++) copiaStili(da.children[i], a.children[i]);
}

/**
 * Il punto piu' interno della lettera `quale` di `parola` (la prima se non
 * c'e'), in coordinate di schermo, con la sua distanza dal bordo (px).
 */
function cuoreLettera(parola, quale = '') {
    const nodo = [...parola.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    const r0 = parola.getBoundingClientRect();
    if (!nodo) return { x: r0.left + r0.width * 0.06, y: r0.top + r0.height * 0.5, d: Math.max(4, r0.height * 0.08) };
    const testo = nodo.textContent;
    const cercata = quale ? testo.toUpperCase().indexOf(quale.toUpperCase()) : -1;
    const inizio = cercata >= 0 ? cercata : testo.search(/\S/);
    // ripiego: a meta' altezza, all'inizio della lettera scelta
    const quota = testo.trim().length ? (inizio - testo.search(/\S/) + 0.25) / testo.trim().length : 0.06;
    const ripiego = { x: r0.left + r0.width * quota, y: r0.top + r0.height * 0.5, d: Math.max(4, r0.height * 0.08) };
    const rg = document.createRange();
    rg.setStart(nodo, inizio);
    rg.setEnd(nodo, inizio + 1);
    const rL = rg.getBoundingClientRect();
    const cs = getComputedStyle(parola);
    let lettera = nodo.textContent[inizio];
    if (cs.textTransform === 'uppercase') lettera = lettera.toUpperCase();

    const c = document.createElement('canvas');
    const W = Math.ceil(rL.width + 8), H = Math.ceil(rL.height + 8);
    if (W < 4 || H < 4) return ripiego;
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(lettera);
    // il rettangolo di un pezzo di testo e' l'area del font: la linea di base
    // sta all'altezza dell'ascendente dal suo bordo alto
    const base = m.fontBoundingBoxAscent ?? rL.height * 0.8;
    ctx.fillStyle = '#000';
    ctx.fillText(lettera, 4, 4 + base);
    const px = ctx.getImageData(0, 0, W, H).data;
    const pieno = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 127;

    // distanza dal bordo: due passate (sinistra-alto, destra-basso), metrica a scacchiera
    const D = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        D[i] = pieno(x, y) ? Math.min(x ? D[i - 1] : 0, y ? D[i - W] : 0) + 1 : 0;
    }
    let best = -1, bx = 0, by = 0;
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        if (!D[i]) continue;
        D[i] = Math.min(D[i], (x < W - 1 ? D[i + 1] : 0) + 1, (y < H - 1 ? D[i + W] : 0) + 1);
        if (D[i] > best) { best = D[i]; bx = x; by = y; }
    }
    if (best < 2) return ripiego;
    return { x: rL.left + bx - 4, y: rL.top + by - 4, d: best };
}

/**
 * La parte visiva del tuffo. Ritorna una promessa che si risolve quando lo
 * schermo e' pieno del colore e i titoli si leggono: a quel punto chi chiama
 * monta il replay sotto e chiama `esci()`.
 *
 * @param {Element} hero   la card dello scheletro (`heroDaTuffo()`)
 * @param {Object}  testi  { kicker, titolo, righe: [html], piede }
 * @param {Function} coperto chiamata appena il colore copre tutto, prima dei titoli
 */
export async function tuffo(hero, testi = {}, coperto = null) {
    hero.classList.remove('hr-attesa');          // si entra dalla scritta: serve
    const wm = hero.querySelector('.mc-wordmark');
    const parole = wm ? [...wm.querySelectorAll('.mc-word')] : [];
    const league = parole[parole.length - 1];
    if (!wm || !league) return { esci() { } };

    // 1. LEAGUE si riempie, come fa la home vera quando arriva
    hero.classList.add('sk-riempi');
    await finisciCorsa();
    league.classList.remove('mc-word--outline');
    league.classList.add('mc-word--fill');
    await attesa(420);

    // 2. la copia, sopra tutto, esattamente dov'e' l'originale
    const rW = wm.getBoundingClientRect();
    const cuore = cuoreLettera(league, 'G');
    const livello = document.createElement('div');
    livello.className = 'tuffo';
    livello.setAttribute('aria-hidden', 'true');
    const copia = wm.cloneNode(true);
    copiaStili(wm, copia);
    Object.assign(copia.style, {
        position: 'absolute', left: `${rW.left}px`, top: `${rW.top}px`,
        width: `${rW.width}px`, height: `${rW.height}px`, margin: '0',
        animation: 'none', transition: 'none',
        transformOrigin: `${cuore.x - rW.left}px ${cuore.y - rW.top}px`,
        willChange: 'transform',
    });
    copia.querySelectorAll('*').forEach(e => { e.style.animation = 'none'; e.style.transition = 'none'; });
    // il pieno: lo sfondo della parola senza il ritaglio sul testo
    const copiaLeague = copia.children[copia.children.length - 1];
    const pieno = document.createElement('i');
    pieno.className = 'tuffo-pieno';
    const csL = getComputedStyle(league);
    Object.assign(pieno.style, {
        backgroundImage: csL.backgroundImage, backgroundSize: csL.backgroundSize,
        backgroundPosition: csL.backgroundPosition, backgroundRepeat: csL.backgroundRepeat,
        backgroundColor: csL.backgroundImage === 'none' ? (csL.webkitTextFillColor || csL.color) : 'transparent',
    });
    copiaLeague.style.position = 'relative';
    copiaLeague.appendChild(pieno);
    livello.appendChild(copia);
    document.body.appendChild(livello);
    wm.style.visibility = 'hidden';

    // 3. la scritta viene avanti: crescita esponenziale (a passo costante
    //    sembrerebbe frenare), il punto scivola verso il centro
    const lontano = Math.hypot(innerWidth, innerHeight) / 2;
    const S = Math.max(40, (lontano / Math.max(2, cuore.d)) * 1.35);
    const dx = innerWidth / 2 - cuore.x, dy = innerHeight / 2 - cuore.y;
    const N = 14, quadri = [];
    for (let k = 0; k <= N; k++) {
        const t = k / N;
        const s = Math.pow(S, t);
        const g = (s - 1) / (S - 1);                  // lo spostamento segue la scala
        quadri.push({ transform: `translate(${(dx * Math.min(1, g * 6)).toFixed(1)}px, ${(dy * Math.min(1, g * 6)).toFixed(1)}px) scale(${s.toFixed(3)})` });
    }
    const DURATA = 1250;
    const corsa = copia.animate(quadri, { duration: DURATA, easing: 'cubic-bezier(.45,0,.75,.4)', fill: 'forwards' });
    pieno.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], { duration: DURATA, fill: 'forwards' });
    await corsa.finished.catch(() => { });
    coperto?.();

    // 4. dentro la lettera: i titoli del replay
    const titoli = document.createElement('div');
    titoli.className = 'tuffo-titoli';
    titoli.innerHTML = `
        ${testi.kicker ? `<span class="tuffo-kicker">${esc(testi.kicker)}</span>` : ''}
        ${testi.titolo ? `<h2 class="tuffo-titolo">${esc(testi.titolo)}</h2>` : ''}
        ${(testi.righe || []).map(r => `<p class="tuffo-riga">${r}</p>`).join('')}
        ${testi.piede ? `<span class="tuffo-piede">${esc(testi.piede)}</span>` : ''}`;
    livello.appendChild(titoli);
    [...titoli.children].forEach((el, i) => el.animate(
        [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
        { duration: 520, delay: 120 + i * 140, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
    await attesa(120 + titoli.children.length * 140 + 1500);

    return {
        livello,
        /** Il colore si apre sul replay, montato sotto nel frattempo. */
        esci() {
            const via = () => { livello.remove(); wm.style.visibility = ''; };
            livello.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-in', fill: 'forwards' }).onfinish = via;
        },
        /** Senza replay (banco di prova): si torna indietro e basta. */
        annulla() {
            livello.remove();
            wm.style.visibility = '';
            hero.classList.remove('sk-riempi');
            league.classList.add('mc-word--outline');
            league.classList.remove('mc-word--fill');
        },
    };
}
