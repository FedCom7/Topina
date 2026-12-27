/**
 * Dalla home al Live, quando ESPN dice tardi che si gioca (utils/apertura-live.js).
 *
 * La home e' gia' partita, e cambiarla col Live a meta' caricamento sembrava un
 * blocco. Se c'e' ancora lo scheletro lo si lascia finire di disegnarsi, poi si
 * entra nella scritta LEAGUE come per il replay (`dallaScritta`). Se la home e'
 * gia' aperta ci si entra dalla prima card del Game Center: la card della sfida viene avanti,
 * numeri e scritte schizzano via, i due colori riempiono lo schermo e si
 * spaccano lungo il taglio, col Live montato sotto.
 *
 * Come nel tuffo del Night Recap (ui/tuffo-lettera.js) si muove una COPIA, in
 * un livello `fixed` sopra tutto (`.tuffo` in main.css), e solo con WAAPI su
 * transform/opacity. Qui bastano le classi della home, senza copiare gli stili
 * calcolati: le regole `.hv2-gc-*` non dipendono da dove sta la card.
 *
 * Se intanto si tocca, si scorre o si cambia pagina non parte niente: chi sta
 * gia' usando la home non va portato via.
 */

import { heroDaTuffo, tuffo } from './tuffo-lettera.js?v=6';

const SCENE = '.nr-overlay, .wr-overlay, .hc-overlay';
const attesa = (ms) => new Promise(ok => setTimeout(ok, ms));
const fine = (a) => a.finished.catch(() => { });

const CSS = `
.tuffo--card { pointer-events: auto; touch-action: none; }
.tuffo--card .hv2-gc { position: absolute; margin: 0; opacity: 1; translate: none; transition: none; animation: none; will-change: transform; }
.tuffo--card .hv2-gc::before, .tuffo--card .hv2-gc::after { display: none; }
.tuffo--card.is-aperta .hv2-gc { background: none; border-color: transparent; box-shadow: none; overflow: visible; }
.tuffo--card.is-aperta .hv2-gc-stage { background: none; }
.tuffo--card.is-aperta .hv2-gc-body { visibility: hidden; }
.tuffo--card .hv2-gc-field--b { clip-path: polygon(calc(var(--seam) + var(--gc-cut) - .5px) 0, 100% 0, 100% 100%, calc(var(--seam) - var(--gc-cut) - .5px) 100%); }
`;

/** Tocchi, rotella e tasti sulla pagina (non sopra un replay) da adesso in poi. */
function guardaTocchi() {
    let toccato = false;
    const eventi = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
    const segna = (e) => { if (!e.target.closest?.(SCENE)) toccato = true; };
    eventi.forEach(n => addEventListener(n, segna, { passive: true, capture: true }));
    return { si: () => toccato, basta: () => eventi.forEach(n => removeEventListener(n, segna, { capture: true })) };
}

/** Lo scheletro finisce, e si entra nella sua scritta. True se si e' sul Live. */
async function dallaScritta(tieniScheletro, libero) {
    const lascia = await tieniScheletro();
    if (!lascia) return false;
    try {
        const hero = !document.querySelector(SCENE) && libero() && heroDaTuffo();
        if (!hero || hero.classList.contains('sk-riempi')) return false;     // ci e' gia' entrato il replay
        const t = await tuffo(hero, { kicker: 'Happening now', titolo: 'Live' }, () => { location.hash = 'live'; });
        t.esci();
        return location.hash === '#live';
    } finally {
        lascia();
    }
}

/**
 * `aperta`: la home e' a schermo. `siGioca`: la risposta di ESPN, anche tardi.
 * `tieniScheletro`: vedi sections/home-v2.js.
 */
export async function portaAlLive(aperta, siGioca, tieniScheletro) {
    const hash = location.hash;
    if (hash && hash !== '#home') return;
    const tocchi = guardaTocchi();
    try {
        if (!await siGioca) return;
        if (await dallaScritta(tieniScheletro, () => !tocchi.si() && location.hash === hash && !document.querySelector('.nav-links.open'))) return;
        await aperta;
        await attesa(1300);                                   // la home si vede, finita
        // il replay della notte sta sopra: la home si rivede quando si chiude
        while (document.querySelector(SCENE)) await attesa(400);
        if (tocchi.si() || location.hash !== hash || document.querySelector('.nav-links.open')) return;
        const card = document.querySelector('#home.active .hv2-gc');
        if (!card || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { location.hash = 'live'; return; }
        // sul telefono la card puo' stare sotto il bordo: prima la si porta a schermo
        const palco = card.querySelector('.hv2-gc-stage'), r = palco.getBoundingClientRect();
        if (r.top < 60 || r.bottom > innerHeight - 20) {
            scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'smooth' });
            await attesa(900);
            if (tocchi.si() || location.hash !== hash) return;
        }
        await esplodi(card);
    } finally {
        tocchi.basta();
    }
}

async function esplodi(card) {
    if (!document.getElementById('tuffo-card')) document.head.insertAdjacentHTML('beforeend', `<style id="tuffo-card">${CSS}</style>`);
    const r = card.getBoundingClientRect(), p = card.querySelector('.hv2-gc-stage').getBoundingClientRect();
    const livello = document.createElement('div');
    livello.className = 'tuffo tuffo--card hv2';
    livello.setAttribute('aria-hidden', 'true');
    const copia = card.cloneNode(true);
    copia.removeAttribute('id');
    copia.style.setProperty('--in', 1);
    const $ = (s) => copia.querySelector(s);

    // il punto in cui si entra: il taglio fra i due colori, a meta' altezza
    const seam = (parseFloat(card.style.getPropertyValue('--p')) || 50) / 100;
    const cx = p.left + p.width * seam, cy = p.top + p.height / 2;
    Object.assign(copia.style, {
        left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
        transform: 'none', transformOrigin: `${cx - r.left}px ${cy - r.top}px`,
    });
    livello.append(copia);
    document.body.append(livello);
    card.style.visibility = 'hidden';

    try {
        // 1. si ritira appena e viene addosso, finche' i colori coprono tutto
        const S = 1.12 * Math.max(innerWidth / 2 / (p.width * Math.min(seam, 1 - seam)), innerHeight / p.height);
        const dx = innerWidth / 2 - cx, dy = innerHeight / 2 - cy, N = 14;
        const quadri = [{ transform: 'none', offset: 0, easing: 'ease-out' }];
        for (let k = 0; k <= N; k++) {
            const s = 0.95 * Math.pow(S / 0.95, k / N), g = Math.max(0, Math.min(1, (s - 0.95) / (S - 0.95) * 2.5));
            quadri.push({ transform: `translate(${(dx * g).toFixed(1)}px, ${(dy * g).toFixed(1)}px) scale(${s.toFixed(3)})`, offset: 0.24 + 0.76 * k / N, easing: 'linear' });
        }
        const DURATA = 1150, ritardo = DURATA * 0.26;
        const corsa = copia.animate(quadri, { duration: DURATA, fill: 'forwards' });
        $('.hv2-gc-body')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: ritardo, fill: 'forwards' });
        // i pezzi schizzano via dal centro, ognuno dalla sua parte
        copia.querySelectorAll('.hv2-gc-top > *, .hv2-gc-chip, .hv2-gc-id, .hv2-gc-num, .hv2-gc-proj, .hv2-gc-pips').forEach((el) => {
            const b = el.getBoundingClientRect();
            const vx = b.left + b.width / 2 - cx, vy = b.top + b.height / 2 - cy;
            el.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: `translate(${(vx * 0.9).toFixed(0)}px, ${(vy * 0.9).toFixed(0)}px) rotate(${(Math.sign(vx) * 9)}deg) scale(1.25)` }],
                { duration: 560, delay: ritardo, easing: 'cubic-bezier(.4,0,.7,.5)', fill: 'forwards' });
        });
        await fine(corsa);

        // 2. sotto si cambia pagina, come toccando Live nel menu; lo schermo
        //    resta pieno il tempo che arrivi il Live vero, ma non oltre
        location.hash = 'live';
        const scade = performance.now() + 900;
        do await attesa(60); while (performance.now() < scade && !document.querySelector('#live-root .lv:not(.lv-skel)'));

        // 3. i due colori si spaccano lungo il taglio
        livello.classList.add('is-aperta');
        const via = { duration: 720, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' };
        $('.hv2-gc-seam')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
        await Promise.all([
            fine($('.hv2-gc-field--a').animate([{ transform: 'none' }, { transform: 'translateX(-105%)' }], via)),
            fine($('.hv2-gc-field--b').animate([{ transform: 'none' }, { transform: 'translateX(105%)' }], via)),
        ]);
    } finally {
        livello.remove();
        card.style.visibility = '';
    }
}
