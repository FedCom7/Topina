/**
 * Topina League — lo scheletro delle pagine che sanno gia' come saranno.
 *
 * Una pagina come Standings ha SEMPRE quattro card, una sotto l'altra, col
 * seed gigante alternato a sinistra e a destra. Prima che arrivino i dati non
 * si sa chi sia primo, ma si sa gia' com'e' fatta la pagina: farla vedere
 * subito, in vetro smerigliato, e' meglio di qualunque animazione, perche'
 * quando arriva il contenuto non si muove niente — le card si mettono a fuoco
 * dove sono gia'.
 *
 * Due pezzi:
 *   `skeleton(tipo)`        — il markup dello scheletro. Usa le STESSE classi
 *                             delle card vere (st-rank-wrap, matchup-card,
 *                             gc-banner…): misure, margini e media query sono
 *                             quelli della pagina, non una copia che diverge.
 *                             Dentro, al posto di nomi e numeri, le barre `.sk`.
 *   `startSkeletons()`      — un MutationObserver: quando una sezione scrive il
 *                             contenuto vero sopra uno scheletro (innerHTML, nel
 *                             solito modo), le card nuove entrano con
 *                             `.tl-focus` — da sfocate a nitide, in fila. Le
 *                             sezioni non devono fare niente oltre a stampare
 *                             lo scheletro al posto dello spinner.
 *
 * Se i dati arrivano prima che lo scheletro si sia visto (cache), niente messa
 * a fuoco: un'animazione su una pagina che e' gia' pronta e' solo un ritardo.
 */

import { cacheGet, cacheSet } from '../utils/storage.js?v=22';
import { rilievo, strizza, sagomeHTML } from './metamorfosi.js?v=1';
import { avviaCorsa } from './corsa-scritta.js?v=3';
import { revealPrevisto } from './hero-attesa.js?v=1';

const MIN_VISTO_MS = 160;   // sotto, lo scheletro non e' quasi arrivato a schermo
const PASSO_MS = 70;        // fra una card e la successiva, mettendosi a fuoco

/** Una barra al posto di un testo. `w` in em, cosi' segue il corpo del testo che sostituisce. */
const bar = (w, cls = '') => `<span class="sk${cls ? ' ' + cls : ''}" style="width:${w}em"></span>`;

/* Le card della home si COSTRUISCONO dal fondo (CSS "La home si costruisce"):
   il filo del bordo che si traccia, il velo del colore della pagina che se ne
   va scoprendo il riempimento, poi testi e pillole. */
const COSTRUZIONE = '<i class="sk-velo" aria-hidden="true"></i><i class="sk-filo" aria-hidden="true"></i>';

const TIPI = {
    /* Standings: quattro card, seed a sinistra e a destra. I numeri 1-4 si
       sanno gia' e si mostrano (spenti): sono la struttura, non il dato. */
    standings() {
        const card = (i) => {
            const lato = i % 2 === 1 ? 'left' : 'right';
            return `<div class="st-rank-wrap st-rank-wrap--${lato} sk-card" style="--team-color:var(--text-muted);--card-i:${i - 1}">
                <span class="st-rank-number sk-num" aria-hidden="true">${i}</span>
                <div class="st-rank-card"><div class="st-rank-body"><div class="st-rank-info">
                    <span class="st-rank-kicker">${bar(5.5)}</span>
                    <h2 class="st-rank-name">${bar(i % 2 ? 9 : 7.5)}</h2>
                    <div class="st-rank-stats">
                        <span class="st-rank-stat">${bar(5.5)}</span>
                        <span class="st-rank-stat">${bar(5)}</span>
                        <span class="st-rank-stat">${bar(5)}</span>
                        ${bar(2.6, 'sk-pill')}
                    </div>
                </div></div></div>
            </div>`;
        };
        return `<div class="st-ranking" data-skel>${[1, 2, 3, 4].map(card).join('')}</div>`;
    },

    /* Game Center: due partite. Banner coi nomi, il campo nella proporzione
       vera dei wallpaper, i nove posti per parte e la panchina sotto. */
    'game-center'({ n = 2 } = {}) {
        // i nove titolari di una formazione, in % del campo: QB, RB, WR x3, TE, FLEX…
        const posti = [[38, 50], [31, 38], [31, 62], [44, 18], [44, 82], [44, 36], [44, 64], [24, 50], [36, 28]];
        const formazione = (lato) => posti.map(([x, y]) =>
            `<span class="sk sk-dot" style="left:${lato === 'l' ? x : 100 - x}%;top:${y}%"></span>`).join('');
        const panchina = Array.from({ length: 6 }, () => `<span class="sk sk-dot sk-dot--bench"></span>`).join('');
        const una = (i) => `<div class="matchup-card sk-card" style="--card-i:${i}">
            <div class="gc-banner gc-banner--muto" style="--tc1:var(--text-muted);--tc2:var(--text-muted)">
                <div class="gc-banner-inner">
                    <div class="gc-banner-side"><span class="gc-banner-name">${bar(8)}</span></div>
                    <span class="gc-banner-score">${bar(2.4)}</span>
                    <div class="gc-banner-mid"><span class="gc-banner-vs">vs</span></div>
                    <span class="gc-banner-score">${bar(2.4)}</span>
                    <div class="gc-banner-side gc-banner-side-r"><span class="gc-banner-name">${bar(8)}</span></div>
                </div>
            </div>
            <div class="matchup-field-horizontal sk-field">${formazione('l')}${formazione('r')}<span class="sk-midline"></span></div>
            <div class="field-bottom-row">
                <div class="bench-half bench-left">${panchina}</div>
                <div class="bench-half bench-right">${panchina}</div>
            </div>
        </div>`;
        return `<div data-skel class="sk-list">${Array.from({ length: n }, (_, i) => una(i)).join('')}</div>`;
    },

    /* Home: il mosaico vero (`.mosaic`, `.mosaic-card mc-hero|mc-half|mc-wide`)
       con l'altezza di ogni card. La forma viene dal calco dell'ultima visita
       (`calcoHome`), o da quella tipica della fase (`FORME_HOME`). Le card
       portano `mc-in`, se no il mosaico le tiene trasparenti fino allo scroll. */
    home({ forma = formaHome() } = {}) {
        const righe = (n, base) => Array.from({ length: n }, (_, k) =>
            `<p class="sk-riga">${bar(base - (k % 3) * 3.5)}</p>`).join('');
        const card = ({ k, h, c, st, html, b }, i) => {
            // l'hero e' quello vero, com'era l'ultima volta (logo, settimana,
            // ornamenti): prima e dopo il caricamento e' la stessa card. Gli
            // manca solo il pieno di LEAGUE (js/ui/corsa-scritta.js)
            if (k === 'hero') return `<article class="mosaic-card mc-in ${c || heroTipico().c} sk-hero-card${revealPrevisto() ? ' hr-attesa' : ''}" style="--card-i:${i};height:${h}px" aria-hidden="true">${COSTRUZIONE}${html || heroTipico().html}</article>`;
            // col calco: la pelle della card vera e le sagome dei suoi pezzi
            if (b) return `<article class="mosaic-card mc-in ${c} sk-card" style="${st || ''};--card-i:${i};height:${h}px">${COSTRUZIONE}${sagomeHTML(b)}</article>`;
            // il corpo: tante righe quante ne stanno, lasciando posto a titolo e bottone
            // le card altissime sono quelle del Game Center: in cima il campo
            const campo = h > 800 ? Math.round(h / 3) : 0;
            const n = Math.max(1, Math.min(14, Math.floor((h - campo - 150) / 34)));
            return `<article class="mosaic-card mc-in mc-${k} sk-card" style="--card-i:${i};height:${h}px">${COSTRUZIONE}
                ${campo ? `<span class="sk sk-stage" style="height:${campo}px"></span>` : ''}
                <h2 class="mc-title">${bar(k === 'wide' ? 14 : 10, 'sk-title')}</h2>
                <div class="mc-body sk-body">${righe(n, k === 'wide' ? 30 : 18)}</div>
                <span class="sk-cta">${bar(6.5, 'sk-pill')}</span>
            </article>`;
        };
        return `<div class="mosaic sk-home" data-skel>${forma.map(card).join('')}</div>`;
    },

    /* Il caso generico: una griglia di card di altezza nota. */
    cards({ n = 4, h = 180, min = 260 } = {}) {
        const una = (i) => `<div class="sk-box sk-card" style="--card-i:${i};height:${h}px">
            ${bar(5, 'sk-kicker')}${bar(11, 'sk-title')}${bar(16)}${bar(13)}</div>`;
        return `<div data-skel class="sk-grid" style="--sk-min:${min}px">${Array.from({ length: n }, (_, i) => una(i)).join('')}</div>`;
    },
};

/* La forma tipica della home per fase, su desktop e su telefono (altezze in
   px delle card, nell'ordine di home-v2). Misurate sul banco
   (preview-home-lab.html) con `calcoHome`: servono solo alla prima visita,
   dopo vale il calco di quella precedente. */
const FORME_HOME = {
    'PRESEASON': [["hero",404],["half",381],["half",381],["wide",582],["half",423],["half",423],["half",437],["half",437],["wide",370],["wide",424],["wide",269]],
    'REGULAR_SEASON': [["hero",404],["half",945],["half",945],["half",598],["half",598],["wide",466],["half",423],["half",423],["half",410],["half",410],["half",402],["half",402],["half",437],["half",437],["wide",370],["wide",424],["wide",269]],
    'PLAYOFFS': [["hero",404],["half",945],["half",945],["wide",283],["half",598],["half",598],["half",467],["half",467],["half",437],["half",437],["half",410],["half",410],["wide",424],["wide",269]],
    'SB_WEEK': [["hero",404],["wide",782],["half",945],["half",945],["wide",618],["half",598],["half",598],["half",437],["half",437],["wide",424],["wide",269]],
    'OFFSEASON': [["hero",404],["half",389],["half",389],["half",598],["half",598],["half",398],["half",398],["wide",424],["half",437],["half",437],["wide",370],["wide",269]],
    'phone:PRESEASON': [["hero",242],["half",359],["half",351],["wide",684],["half",433],["half",357],["half",309],["half",401],["wide",556],["wide",417],["wide",480]],
    'phone:REGULAR_SEASON': [["hero",242],["half",1008],["half",1027],["half",453],["half",584],["wide",764],["half",433],["half",357],["half",394],["half",309],["half",340],["half",385],["half",401],["half",324],["wide",556],["wide",417],["wide",480]],
    'phone:PLAYOFFS': [["hero",242],["half",1008],["half",1027],["wide",261],["half",584],["half",232],["half",453],["half",433],["half",401],["half",324],["half",340],["half",394],["wide",417],["wide",480]],
    'phone:SB_WEEK': [["hero",242],["wide",540],["half",1008],["half",1027],["wide",754],["half",584],["half",357],["half",309],["half",401],["wide",417],["wide",480]],
    'phone:OFFSEASON': [["hero",242],["half",367],["half",328],["half",584],["half",385],["half",340],["half",357],["wide",417],["half",309],["half",401],["wide",556],["wide",480]],
};

/* L'hero prima di averne mai visto uno: quello di home.js, col logo della
   fase finale se il <head> ha gia' acceso il suo tema. La settimana non si sa
   ancora, il suo posto resta vuoto. */
function heroTipico() {
    const playoff = document.documentElement.classList.contains('tema-playoffs');
    return {
        c: `mc-hero${playoff ? ' hr-badge' : ''}`,
        html: `<div class="mc-hero-grid"></div><div class="mc-hero-content">
            ${playoff ? '<span class="hr-logo hr-logo--playoffs"><img src="Logos/nfl-playoffs.png" alt=""></span>' : '<span class="mc-pill sk-vuoto">Season 2026 · Week 14</span>'}
            <div class="mc-wordmark"><span class="mc-word mc-word--outline">Topina</span><span class="mc-word mc-word--fill">League</span></div>
            <p class="mc-tagline">Four franchises. One crown. Since 2019.</p></div>`,
    };
}

/* Le classi che valgono solo per adesso (entrata, puntatore, animazioni). */
const PASSEGGERE = /^(mc-in|mc-lit|mf-ferma|tl-focus|hr-volo|hr-attesa|sk-.*)$/;
const pelle = (el) => [...el.classList].filter(x => !PASSEGGERE.test(x)).join(' ');

/** L'hero com'e' a schermo, da ristampare identico; null se in questo momento e' altro. */
function calcoHero(hero) {
    if (hero.classList.contains('sbj-host') || hero.classList.contains('hr-volo')) return null;
    const c = hero.cloneNode(true);
    // le tele e le scene non si ristampano: ripartono da sole
    c.querySelectorAll('canvas, .hr-scena, .th-jet, .mc-hero-stamp, .mf-sagome, script').forEach(e => e.remove());
    const html = c.innerHTML.trim();
    return html.length < 30000 ? { c: pelle(hero), html } : null;
}

/** La forma della home a schermo: ogni card col suo taglio e la sua altezza,
 *  e per quelle in cima (le sole che si vedono caricare) il calco dei pezzi. */
export function calcoHome(mosaic) {
    if (!mosaic) return null;
    const inizio = mosaic.getBoundingClientRect().top;
    return [...mosaic.children].filter(c => c.classList.contains('mosaic-card') && c.offsetHeight > 0).map(c => {
        const hero = c.classList.contains('mc-hero');
        const v = { k: hero ? 'hero' : c.classList.contains('mc-wide') ? 'wide' : 'half', h: c.offsetHeight };
        if (hero) return { ...v, ...calcoHero(c) };
        if (c.getBoundingClientRect().top - inizio > innerHeight * 1.1) return v;
        const pezzi = rilievo(c).filter(p => p.y < innerHeight * 1.2);
        return { ...v, c: pelle(c), st: (c.getAttribute('style') || '').replace(/["<>]/g, "'").replace(/(^|;)\s*(height|--(i|mx|my|card-i))\s*:[^;]*/g, ''), b: strizza(pezzi, c.offsetWidth) };
    });
}

/** La forma tipica di una fase per questo schermo. */
export function formaHome(fase = 'REGULAR_SEASON', telefono = matchMedia('(max-width: 768px)').matches) {
    const f = FORME_HOME[(telefono ? 'phone:' : '') + fase] || FORME_HOME[fase] || FORME_HOME.REGULAR_SEASON;
    return f.map(([k, h]) => ({ k, h }));
}

/* Il calco della home si tiene per schermo (telefono o no) e per fase: la
   fase la sa solo il banco di prova, sul sito e' sempre REAL. */
const chiaveHome = (fase) => `topina_homeforma_v1:${matchMedia('(max-width: 768px)').matches ? 'phone:' : ''}${fase || 'REAL'}`;

/**
 * Stampa lo scheletro della home in testa a `section` (o riprende quello gia'
 * stampato da index.html) e nasconde il mosaico vero (`hv2-wait`).
 * Ritorna { wrap, fase, t0 }: `t0` e' quando lo scheletro e' comparso.
 */
export function scheletroHome(section, fase) {
    section.classList.add('hv2', 'hv2-wait');
    let wrap = section.querySelector(':scope > .hv2-skel');
    if (!wrap) {
        const salvata = cacheGet(chiaveHome(fase), Infinity);
        wrap = document.createElement('div');
        wrap.className = 'hv2-loading hv2-skel';
        wrap.dataset.t0 = String(performance.now());
        wrap.innerHTML = skeleton('home', { forma: salvata?.length ? salvata : formaHome(fase || 'REGULAR_SEASON') });
        section.prepend(wrap);
        const hero = wrap.querySelector('.sk-hero-card');
        deriva(hero);
        // se oggi cadono le lame la card carica senza scritte: niente da riempire
        if (!hero?.classList.contains('hr-attesa')) avviaCorsa(hero, 900);
    }
    apriDaNero();
    return { wrap, fase, t0: Number(wrap.dataset.t0) || performance.now() };
}

/* Il parallasse della scritta (`parallax` di utils/motion.js), gia' fermo dove
   lo mettera' la home: senza, allo scambio la scritta si sposterebbe di 3 px. */
export function deriva(hero) {
    const el = hero?.querySelector('[data-depth]');
    if (!el) return;
    const r = hero.getBoundingClientRect();
    el.style.transform = matchMedia('(min-width: 769px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && r.height
        ? `translate3d(0, ${(-(r.top + r.height / 2 - innerHeight / 2) / innerHeight * parseFloat(el.dataset.depth) * 120).toFixed(1)}px, 0)` : '';
}

/* L'apertura (index.html, `apertura-nero`) parte quando lo scheletro e' a
   schermo: il velo si dirada e la barra si costruisce. Al fotogramma dopo,
   cosi' sotto c'e' gia'. Le classi si tolgono a barra finita. */
export function apriDaNero() {
    const c = document.documentElement.classList;
    if (!c.contains('apertura-nero') || c.contains('apertura-luce')) return;
    requestAnimationFrame(() => {
        c.add('apertura-luce');
        setTimeout(() => c.remove('apertura-nero', 'apertura-luce'), 3200);
    });
}

/** Salva la forma della home vera (a schermo) per lo scheletro della prossima volta. */
export function salvaFormaHome(mosaic, fase) {
    const calco = calcoHome(mosaic);
    if (calco?.length) cacheSet(chiaveHome(fase), calco);
}

/** Il markup dello scheletro di una pagina: 'standings' | 'game-center' | 'home' | 'cards'. */
export function skeleton(tipo, opzioni) {
    const f = TIPI[tipo] || TIPI.cards;
    if (tipo === 'home' && opzioni?.forma && !opzioni.forma[0]?.k) opzioni = { forma: opzioni.forma.map(([k, h]) => ({ k, h })) };
    return f(opzioni);
}

export function skeletonKinds() { return Object.keys(TIPI); }

/* Chi mettere a fuoco fra i nodi arrivati. Una sezione scrive o le card una
   accanto all'altra (Game Center: le matchup-card direttamente nella griglia)
   o un contenitore unico con le card dentro (Standings: .st-ranking). Nel
   secondo caso a fuoco vanno i figli, se no si perde la fila. */
function bersagli(arrivati) {
    const el = arrivati.filter(n => n.nodeType === 1);
    if (el.length === 1 && el[0].children.length > 1) return [...el[0].children];
    return el;
}

function aFuoco(nodi) {
    nodi.forEach((n, i) => {
        n.style.animationDelay = `${i * PASSO_MS}ms`;
        n.classList.add('tl-focus');
        // tolta a fine corsa: hover e transizioni della card tornano le sue
        n.addEventListener('animationend', function via(e) {
            if (e.target !== n) return;
            n.classList.remove('tl-focus');
            n.style.animationDelay = '';
            n.removeEventListener('animationend', via);
        });
    });
}

let avviato = false;

/** Segna l'arrivo degli scheletri e mette a fuoco quello che li sostituisce. */
export function startSkeletons() {
    if (avviato) return;
    avviato = true;
    const segna = (n) => {
        if (n.nodeType !== 1) return;
        const sk = n.matches('[data-skel]') ? [n] : n.querySelectorAll('[data-skel]');
        sk.forEach(s => { if (!s.dataset.skelT) s.dataset.skelT = String(performance.now()); });
    };
    document.querySelectorAll('[data-skel]').forEach(segna);
    new MutationObserver((muts) => {
        for (const m of muts) {
            let vecchio = null;
            for (const n of m.removedNodes) {
                if (n.nodeType !== 1) continue;
                const s = n.matches('[data-skel]') ? n : n.querySelector('[data-skel]');
                if (s) { vecchio = s; break; }
            }
            if (vecchio && m.addedNodes.length) {
                const visto = performance.now() - Number(vecchio.dataset.skelT || 0);
                const nuovi = [...m.addedNodes].filter(n => n.nodeType === 1 && !n.matches('[data-skel]'));
                if (nuovi.length && visto >= MIN_VISTO_MS && !matchMedia('(prefers-reduced-motion: reduce)').matches) aFuoco(bersagli(nuovi));
            }
            m.addedNodes.forEach(segna);
        }
    }).observe(document.body, { childList: true, subtree: true });
}
