/**
 * I temi speciali — Home card lab, interruttore "Theme".
 *
 * STRUMENTO DI SVILUPPO. Pensati per tutto il sito, e lì vanno portati quando
 * sono approvati; per ora vivono qui e in css/home-themes.css.
 *
 * Il modello è il Natale (html.natale in main.css + js/ui/natale.js), e
 * niente di più: barra in alto nel colore del tema, un filo decorativo sotto
 * la barra, la copertina scura col bordo inferiore sagomato, un segno
 * nell'angolo delle card. Niente toppe, fasce che scorrono, fari o
 * coriandoli: provati e scartati dall'utente (2026-12-15), "pacchiani".
 * L'unico effetto d'ambiente è quello che fa la parte della neve: le foglie
 * di Thanksgiving.
 *
 * Come il cappello di Babbo Natale sulla A, ogni tema posa qualcosa su una
 * lettera di TOPINA (`ornamento`): il tacchino sulla T, il berretto militare
 * sulla A, il nastro rosa sulla A. Playoffs e Super Bowl invece hanno il loro
 * logo in filigrana nella copertina. Salute to Service ha in più il passaggio
 * di un caccia (`caccia`), la sola animazione chiesta.
 *
 * Playoffs e Super Bowl sono diversi dagli altri: non decorano, CAMBIANO IL
 * COLORE DEL SITO — argento e oro su tutto l'accento — perché in quei due
 * weekend si deve capire da ogni pagina che non è una giornata qualunque.
 *
 * Quando: le date delle campagne NFL (`temaAuto`). Playoffs e Super Bowl
 * guardano la FASE della lega e vincono su tutto il resto, Natale compreso
 * (i playoff della Topina cadono a fine dicembre).
 */

import { T } from '../sections/home-cards.js?v=44';
import { TEAM_KEY_LIST } from '../data/league-data.js?v=589';
import { superBowlLogoSVG } from '../ui/sb-logo-svg.js?v=14';

export const TEMI = {
    none:         { label: 'None' },
    christmas:    { label: 'Christmas' },
    thanksgiving: { label: 'Thanksgiving' },
    salute:       { label: 'Salute to Service' },
    crucial:      { label: 'Crucial Catch' },
    playoffs:     { label: 'Playoffs' },
    superbowl:    { label: 'Super Bowl' },
};

/*
 * Crucial Catch: dal 2017 la NFL lascia scegliere a ogni squadra il tumore da
 * sostenere, col suo nastro. Qui ogni franchigia ha il nastro il cui colore è
 * già il suo: l'arancio di Capi è quello della leucemia, l'oro di Lasers
 * quello dei tumori infantili, il bordeaux di Oscurus il mieloma, il verde
 * acqua di Sommo il tumore ovarico. Il rosa resta il colore della campagna.
 */
export const NASTRI = {
    capi:    { color: '#ff7a1a', cause: 'Leukemia' },
    lasers:  { color: '#f5b800', cause: 'Childhood cancer' },
    oscurus: { color: '#c42a5c', cause: 'Multiple myeloma' },
    sommo:   { color: '#1fb5a8', cause: 'Ovarian cancer' },
};

// ─── Quando ──────────────────────────────────────────────────────

/** Il quarto giovedì di novembre. */
function giornoDelRingraziamento(anno) {
    const d = new Date(anno, 10, 1);
    const primoGiovedi = 1 + ((4 - d.getDay() + 7) % 7);
    return new Date(anno, 10, primoGiovedi + 21);
}

/**
 * Il tema del giorno. Le date sono quelle delle campagne NFL:
 *   - Crucial Catch: tutto ottobre;
 *   - Salute to Service: novembre fino al mercoledì prima di Thanksgiving;
 *   - Thanksgiving: dal giovedì al lunedì di quel weekend;
 *   - Natale: dal 1 dicembre al 1 gennaio (come index.html).
 * Playoffs e Super Bowl seguono la fase e vincono su tutti.
 */
export function temaAuto(data = new Date(), fase = '') {
    if (fase === 'SB_WEEK') return 'superbowl';
    if (fase === 'PLAYOFFS') return 'playoffs';
    const m = data.getMonth(), g = data.getDate();
    if (m === 11 || (m === 0 && g === 1)) return 'christmas';
    if (m === 9) return 'crucial';
    if (m === 10) {
        const tg = giornoDelRingraziamento(data.getFullYear());
        const giorno = new Date(data.getFullYear(), m, g);
        const fine = new Date(tg); fine.setDate(tg.getDate() + 4);
        if (giorno >= tg && giorno <= fine) return 'thanksgiving';
        if (giorno < tg) return 'salute';
    }
    return 'none';
}

// ─── Sagome ──────────────────────────────────────────────────────

/* In un riquadro 24×24, per gli SVG e per il canvas (Path2D legge la stessa
   sintassi). */
const FOGLIA = 'M12 1L13.9 6.2L17.8 4.1L17 9.1L22 8.8L19.1 12.2L21.6 15.3L15.4 14.4L13 18.8L12.9 23H11.1L11 18.8L8.6 14.4L2.4 15.3L4.9 12.2L2 8.8L7 9.1L6.2 4.1L10.1 6.2Z';
const NASTRO = 'M12 1.6C8.6 1.6 7.3 4.9 8.6 8.6L10.4 12.6L4.6 22.2L7.6 23.4L12 15.6L16.4 23.4L19.4 22.2L13.6 12.6L15.4 8.6C16.7 4.9 15.4 1.6 12 1.6ZM12 4.3C13.4 4.3 13.6 6 12.9 7.8L12 10L11.1 7.8C10.4 6 10.6 4.3 12 4.3Z';

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor" fill-rule="evenodd"/></svg>`;

// ─── Foglie che cadono (la "neve" di Thanksgiving) ───────────────

const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const telefono = () => innerWidth <= 760;

/**
 * Lo stesso passo della neve di natale.js: poche, lente, che ondeggiano.
 * Si ferma a scheda nascosta; con le animazioni ridotte non parte.
 */
function foglie(canvas, quanti) {
    const c = canvas.getContext('2d');
    const forma = new Path2D(FOGLIA);
    const colori = ['#e8792b', '#c7401f', '#f0a83a', '#9b5a24'];
    const dpr = Math.min(2, devicePixelRatio || 1);
    const rnd = (a, b) => a + Math.random() * (b - a);
    let w = 0, h = 0, raf = 0, prima = 0, ps = [];
    const nuova = (ovunque) => ({
        x: rnd(0, w), y: ovunque ? rnd(0, h) : -20, s: rnd(9, 15),
        r: rnd(0, 6.28), vr: rnd(-0.012, 0.012), vy: rnd(0.25, 0.6),
        ph: rnd(0, 6.28), sw: rnd(0.3, 0.9), col: colori[Math.floor(Math.random() * colori.length)], a: rnd(0.55, 0.9),
    });
    const misura = () => {
        const r = canvas.getBoundingClientRect();
        w = r.width; h = r.height;
        canvas.width = w * dpr; canvas.height = h * dpr;
        const n = quanti();
        while (ps.length < n) ps.push(nuova(true));
        ps.length = n;
    };
    const passo = (t) => {
        raf = requestAnimationFrame(passo);
        const dt = Math.min(3, prima ? (t - prima) / 16.7 : 1); prima = t;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, w, h);
        ps.forEach((p, i) => {
            p.ph += 0.015 * dt; p.y += p.vy * dt; p.x += Math.sin(p.ph) * p.sw * 0.5 * dt; p.r += p.vr * dt;
            if (p.y > h + 24) ps[i] = nuova(false);
            c.save();
            c.globalAlpha = p.a;
            c.translate(p.x, p.y); c.rotate(p.r);
            const k = p.s / 24; c.scale(k, k); c.translate(-12, -12);
            c.fillStyle = p.col;
            c.fill(forma);
            c.restore();
        });
    };
    misura();
    new ResizeObserver(misura).observe(canvas);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { cancelAnimationFrame(raf); raf = 0; prima = 0; }
        else if (!raf) raf = requestAnimationFrame(passo);
    });
    raf = requestAnimationFrame(passo);
}

function ambiente(tema, hero) {
    if (tema !== 'thanksgiving' || ridotto()) return;
    if (hero) {
        const cv = document.createElement('canvas');
        cv.className = 'th-hero-fx';
        cv.setAttribute('aria-hidden', 'true');
        hero.prepend(cv);
        foglie(cv, () => (telefono() ? 10 : 22));
    }
    const cv = document.createElement('canvas');
    cv.className = 'th-fx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    foglie(cv, () => (telefono() ? 6 : 14));
}

// ─── Segni sulle card ────────────────────────────────────────────

/* Le card che ricevono il segno: le stesse del cumulo di neve (natale.js,
   CARD), ristrette alla home finché i temi vivono nel lab. */
const CARD = '.mosaic > .mosaic-card:not(.mc-hero):not(.hv2-gc)';

function segni(tema, root) {
    if (tema === 'crucial') {
        // il nastro di ogni squadra accanto al suo nome, nei blocchi partita
        root.querySelectorAll('.hv2-gc').forEach(gc => {
            ['a', 'b'].forEach(s => {
                const k = gc.dataset[s], id = gc.querySelector(`.hv2-gc-team--${s} .hv2-gc-id > span`);
                if (!k || !NASTRI[k] || !id || id.querySelector('.th-pin')) return;
                id.insertAdjacentHTML('beforeend',
                    `<em class="th-pin" style="--rc:${NASTRI[k].color}">${svg(NASTRO)}${NASTRI[k].cause}</em>`);
            });
        });
    }
    // Thanksgiving, Salute e Crucial: un segno in due card su tre, come il
    // cumulo del Natale (su tutte sembrerebbe un bordo, non una decorazione)
    if (!['thanksgiving', 'salute', 'crucial'].includes(tema)) return;
    root.querySelectorAll(CARD).forEach((card, i) => {
        if (i % 3 === 2 || card.querySelector(':scope > .th-mark')) return;
        if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        card.insertAdjacentHTML('beforeend', `<i class="th-mark${i % 3 ? ' th-mark--dx' : ''}" aria-hidden="true"></i>`);
    });
}


// ─── Sulle lettere: tacchino, copricapi, spilla, nastro ──────────

/*
 * Disegnati qui, come il cappello del Natale (natale.js, CAPPELLO). Ogni tema
 * ha una LISTA di pezzi, e ogni pezzo dice dove va:
 *   parola   0 = TOPINA, 1 = LEAGUE
 *   lettera  indice nella parola, o 'ultima'
 *   largo    larghezza in frazioni del corpo del font
 *   piede    (copricapi) la frazione dell'altezza del disegno in cui sta la
 *            base, che va messa sulla cima della lettera
 *   alto     (spille) dove sta il centro del disegno dentro la lettera:
 *            0 = cima, 1 = fondo
 */

// il tacchino ARROSTO sul suo vassoio, posato sulla barra della T
const TACCHINO = `<svg class="th-orn" viewBox="0 0 120 84" aria-hidden="true">
    <defs><radialGradient id="th-arrosto" cx="0.45" cy="0.35" r="0.75">
        <stop offset="0" stop-color="#f0ad55"/><stop offset="0.5" stop-color="#c06a24"/><stop offset="1" stop-color="#7a3810"/>
    </radialGradient></defs>
    <ellipse cx="60" cy="74" rx="58" ry="8.5" fill="#b9b0a0"/>
    <ellipse cx="60" cy="72.5" rx="56" ry="7.5" fill="#efe9de"/>
    <ellipse cx="60" cy="72" rx="44" ry="4.6" fill="#f8f4ec"/>
    <ellipse cx="14" cy="70" rx="7" ry="3" fill="#4f7d32" transform="rotate(-12 14 70)"/>
    <ellipse cx="21" cy="72.5" rx="6" ry="2.6" fill="#6f9a3e" transform="rotate(10 21 72)"/>
    <ellipse cx="104" cy="70.5" rx="7" ry="3" fill="#4f7d32" transform="rotate(14 104 70)"/>
    <circle cx="97" cy="72.6" r="2.4" fill="#c8352b"/><circle cx="25" cy="69.6" r="2.2" fill="#c8352b"/>
    <path d="M20 66 C12 50 24 30 50 26 C76 22 100 32 103 50 C105 62 96 69 60 69 C40 69 24 69 20 66Z" fill="url(#th-arrosto)"/>
    <path d="M36 46 C44 39 58 41 63 49 C55 54 42 54 36 46Z" fill="#8a4214" opacity="0.75"/>
    <ellipse cx="52" cy="37" rx="21" ry="6.5" fill="#f7c985" opacity="0.5" transform="rotate(-10 52 37)"/>
    <path d="M30 58 C40 61 52 62 66 61 M28 52 C34 55 40 56 46 56" stroke="#6e320f" stroke-width="1.2" fill="none" opacity="0.5" stroke-linecap="round"/>
    <g transform="rotate(-38 84 38)"><ellipse cx="84" cy="38" rx="14" ry="9" fill="#a3561e"/><ellipse cx="81" cy="35.5" rx="7" ry="3" fill="#e9a35a" opacity="0.6"/></g>
    <path d="M91 31 L101 18" stroke="#f3ead6" stroke-width="4.4" stroke-linecap="round"/>
    <g transform="rotate(-52 76 33)"><ellipse cx="76" cy="33" rx="12" ry="8" fill="#93491a"/></g>
    <path d="M80 26 L87 12" stroke="#e8dec8" stroke-width="4" stroke-linecap="round"/>
    <path d="M98.5 17.5 l1.5 -5 l1.6 3 l2.6 -2.2 l-0.4 3.4 l3.3 0.4 l-2.6 2.2 l2.2 2.4 l-3.4 0.2 Z" fill="#fff" stroke="#cfc6b4" stroke-width="0.6"/>
    <path d="M85 11.5 l1.4 -4.6 l1.5 2.8 l2.4 -2 l-0.4 3.2 l3 0.4 l-2.4 2 l2 2.2 l-3.2 0.2 Z" fill="#fff" stroke="#cfc6b4" stroke-width="0.6"/>
</svg>`;

// il basco rosso, calcato di sbieco, con il distintivo sul davanti
const BASCO = `<svg class="th-orn" viewBox="0 0 100 62" aria-hidden="true">
    <path d="M14 50 C4 42 10 24 32 17 C54 9 88 11 97 24 C101 33 92 42 82 48 Q50 55 14 50Z" fill="#a8172c"/>
    <path d="M28 22 C46 13 76 13 90 22 C72 18 48 20 28 28Z" fill="#cf3348" opacity="0.7"/>
    <path d="M60 44 C72 40 84 36 92 30" stroke="#7d0f20" stroke-width="1.6" fill="none" opacity="0.7"/>
    <path d="M16 48 Q50 54 82 47 L82 53 Q50 61 16 55Z" fill="#3a0a12"/>
    <path d="M22 30 H36 V40 C36 46 29 49 29 49 C29 49 22 46 22 40Z" fill="#1d2b55" stroke="#e4c25a" stroke-width="1.4"/>
    <circle cx="29" cy="38" r="3.4" fill="#e4c25a"/>
</svg>`;

// il berretto bianco della Marina (il "dixie cup"), con la tesa girata in su
const MARINA = `<svg class="th-orn" viewBox="0 0 100 60" aria-hidden="true">
    <path d="M8 22 Q50 10 92 22 Q50 34 8 22Z" fill="#cdd5de"/>
    <path d="M24 26 C24 6 76 6 76 26Z" fill="#f4f6f9"/>
    <path d="M36 12 C44 8 58 8 66 12" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M8 22 Q50 34 92 22 L85 50 Q50 58 15 50Z" fill="#ffffff"/>
    <path d="M10.5 30 Q50 41 89.5 30 M12.6 38 Q50 48 87.4 38 M14 45 Q50 54 86 45" stroke="#c7cfd8" stroke-width="1" fill="none"/>
    <path d="M8 22 Q50 34 92 22" stroke="#aab4c0" stroke-width="1.2" fill="none"/>
</svg>`;

// il berretto da campo dell'esercito, mimetico
const MIMETICO = `<svg class="th-orn" viewBox="0 0 100 70" aria-hidden="true">
    <defs><clipPath id="th-cap"><path d="M14 20 Q14 14 20 14 L76 12 Q82 12 82 18 L80 54 L18 58 Z"/></clipPath></defs>
    <path d="M14 20 Q14 14 20 14 L76 12 Q82 12 82 18 L80 54 L18 58 Z" fill="#5d6a3b"/>
    <g clip-path="url(#th-cap)">
        <path d="M10 24 C22 16 34 22 30 32 C26 40 12 38 10 24Z" fill="#7a7046"/>
        <path d="M40 10 C54 12 58 24 48 28 C38 30 34 16 40 10Z" fill="#2f3820"/>
        <path d="M56 32 C70 28 84 36 78 46 C70 52 56 46 56 32Z" fill="#7a7046"/>
        <path d="M22 44 C32 40 44 46 40 56 C30 60 20 54 22 44Z" fill="#2f3820"/>
        <path d="M62 10 C70 10 78 16 74 22 C68 24 60 18 62 10Z" fill="#8d8458"/>
    </g>
    <path d="M18 52 L80 49 L80 56 L18 60 Z" fill="#46512b"/>
    <path d="M58 52 Q86 46 99 55 Q90 63 60 60 Z" fill="#2c341c"/>
    <path d="M47 27 L49.2 33.2 L55.8 33.2 L50.5 37 L52.5 43.3 L47 39.4 L41.5 43.3 L43.5 37 L38.2 33.2 L44.8 33.2Z" fill="#e4d39f"/>
</svg>`;

// le Wings of Gold dell'aviazione di Marina: il PNG vero (250×100),
// incorniciato in un svg così si posa come gli altri pezzi
const ALI = `<svg class="th-orn" viewBox="0 0 250 100" aria-hidden="true">
    <image href="Logos/wings-pilot.png" width="250" height="100"/>
</svg>`;

const ORNAMENTI = {
    thanksgiving: [
        { parola: 0, lettera: 0, largo: 0.78, piede: 0.93, ruota: -3, svg: TACCHINO },
    ],
    salute: [
        { parola: 0, lettera: 0, largo: 0.6, piede: 0.7, ruota: -10, svg: BASCO },
        { parola: 0, lettera: 1, largo: 0.86, alto: 0.5, ruota: -5, svg: ALI },
        { parola: 0, lettera: 3, largo: 0.5, piede: 0.78, ruota: 7, svg: MARINA },
        { parola: 0, lettera: 'ultima', largo: 0.5, piede: 0.74, ruota: 9, svg: MIMETICO },
    ],
    crucial: [
        { parola: 0, lettera: 'ultima', largo: 0.3, piede: 0.42, ruota: 12,
          svg: `<svg class="th-orn" viewBox="0 0 24 24" aria-hidden="true"><path d="${NASTRO}" fill="#ff4f9a" fill-rule="evenodd" stroke="#fff" stroke-width=".6"/></svg>` },
    ],
};

/**
 * Una lettera della scritta, in coordinate di `host`: il centro, il primo e
 * l'ultimo pixel pieno, ridisegnandola di nascosto (come natale.js, che però
 * guarda tutta la riga).
 */
function misuraLettera(h1, host, parola, quale) {
    const testo = [...h1.querySelectorAll('.mc-word')][parola]?.firstChild;
    if (!testo?.data) return null;
    const i = quale === 'ultima' ? testo.data.trimEnd().length - 1 : quale;
    const r = document.createRange();
    r.setStart(testo, i); r.setEnd(testo, i + 1);
    const b = r.getBoundingClientRect(), o = host.getBoundingClientRect();
    if (!b.width) return null;
    const s = o.width / host.offsetWidth || 1;   // la card entra scalata
    const st = getComputedStyle(testo.parentElement);
    const corpo = parseFloat(st.fontSize);
    const cv = document.createElement('canvas');
    const w = Math.ceil(b.width / s) + 4, h = Math.ceil(b.height / s);
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    // il riquadro del Range è quello del font (ascendente + discendente): la
    // lettera si ridisegna sulla stessa linea di base, così le y combaciano
    const asc = c.measureText('H').fontBoundingBoxAscent;
    c.fillText(st.textTransform === 'uppercase' ? testo.data[i].toUpperCase() : testo.data[i], 2, asc);
    const px = c.getImageData(0, 0, w, h).data;
    const piena = (y) => { for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) return x; return -1; };
    let top = 0; while (top < h && piena(top) < 0) top++;
    let fondo = h - 1; while (fondo > top && piena(fondo) < 0) fondo--;
    const xs = [];
    for (let x = 0; x < w; x++) if (px[(top * w + x) * 4 + 3] > 128) xs.push(x);
    const cx = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 - 2 : w / 2;
    const ox = (b.left - o.left) / s, oy = (b.top - o.top) / s;
    return { x: ox + cx, centro: ox + w / 2 - 2, y: oy + top, fondo: oy + fondo, corpo };
}

function ornamento(tema, hero) {
    const pezzi = ORNAMENTI[tema];
    const h1 = hero?.querySelector('.mc-wordmark');
    if (!pezzi || !h1) return;
    const host = h1.parentElement;
    const els = [];
    let larga = 0, attesa = 0;
    const posa = async () => {
        await document.fonts?.ready;
        pezzi.forEach((o, n) => {
            const p = misuraLettera(h1, host, o.parola, o.lettera);
            if (!p) return;
            if (!els[n]) { host.insertAdjacentHTML('beforeend', o.svg); els[n] = host.lastElementChild; }
            const el = els[n];
            const w = p.corpo * o.largo;
            const vb = el.viewBox.baseVal, h = w * vb.height / vb.width;
            // copricapo: la base sulla cima; spilla: centrata dentro la lettera
            const top = o.alto != null ? p.y + (p.fondo - p.y) * o.alto - h / 2 : p.y - h * o.piede;
            const x = o.alto != null ? p.centro : p.x;
            el.style.cssText = `width:${w}px;left:${x - w / 2}px;top:${top}px;rotate:${o.ruota}deg`;
        });
    };
    // si rimette a posto quando la scritta cambia misura, come il cappello
    new ResizeObserver(() => {
        if (h1.offsetWidth === larga) return;
        larga = h1.offsetWidth;
        clearTimeout(attesa);
        if (larga) attesa = setTimeout(posa, 200);
    }).observe(h1);
}

// ─── Filigrane: il logo dei playoff e del Topina Bowl ────────────

/*
 * Il logo dei playoff. Il Game Center cerca Logos/nfl-playoffs.png, che nel
 * repo non c'è (là ripiega sul Topina Bowl): questo è uno nostro, nello
 * stesso linguaggio dello scudetto della lega (leagueShieldSVG) — scudo,
 * quattro stelle, la fascia PLAYOFFS — a un colore solo, perché è una
 * filigrana.
 */
function playoffMarkSVG(year) {
    const stella = (x, y, r) => `<polygon points="${Array.from({ length: 10 }, (_, i) => {
        const rr = i % 2 ? r * 0.44 : r, a = (-90 + i * 36) * Math.PI / 180;
        return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
    }).join(' ')}"/>`;
    return `<svg class="th-wm" viewBox="0 0 240 260" aria-hidden="true" fill="currentColor">
        <path d="M30 20 H210 V120 C210 186 164 224 120 242 C76 224 30 186 30 120 Z" fill="none" stroke="currentColor" stroke-width="10" stroke-linejoin="round"/>
        <g>${stella(72, 52, 14)}${stella(104, 52, 14)}${stella(136, 52, 14)}${stella(168, 52, 14)}</g>
        <defs><mask id="th-po-band"><rect width="240" height="260" fill="#fff"/>
            <text x="120" y="126.5" text-anchor="middle" font-family="'Inter Tight',system-ui,sans-serif" font-size="30" font-weight="900" letter-spacing="4" fill="#000">PLAYOFFS</text></mask></defs>
        <path d="M6 96 H234 L222 116 L234 136 H6 L18 116 Z" mask="url(#th-po-band)"/>
        <text x="120" y="188" text-anchor="middle" font-family="'Inter Tight',system-ui,sans-serif" font-size="38" font-weight="900" letter-spacing="2">${year || ''}</text>
    </svg>`;
}

function filigrana(tema, hero, year) {
    if (!hero || hero.querySelector('.th-wm-box')) return;
    let art = '';
    // il file vero, se c'è (lo stesso percorso che cerca il Game Center:
    // PLAYOFF_MARK in sb-logo-svg.js); se manca, si scopre quello disegnato
    if (tema === 'playoffs') art = `<img class="th-wm th-wm--img" src="Logos/nfl-playoffs.png" alt=""
        onerror="this.nextElementSibling.style.display='';this.remove()">${playoffMarkSVG(year).replace('<svg ', '<svg style="display:none" ')}`;
    else if (tema === 'superbowl' && year) art = superBowlLogoSVG({ year, crop: true, className: 'th-wm', idPrefix: 'thwm' });
    if (!art) return;
    hero.insertAdjacentHTML('afterbegin', `<div class="th-wm-box th-wm-box--${tema}" aria-hidden="true">${art}</div>`);
}

// ─── Salute to Service: il sorvolo ───────────────────────────────

/*
 * I due caccia sono SVG ricalcati dalle tavole di profilo di FighterStudios
 * (scripts/salute/trace-jets.py → images/salute/): il CF-188M Hornet del 439
 * Sqn e l'F-35B di VX-23, in volo — tettuccio chiuso, niente scaletta,
 * carrello retratto. Le tavole hanno il muso a SINISTRA, e così restano: a
 * specchiarle si rovescerebbero le scritte (CANADA, STRIKE TEST, MARINES).
 * Si specchia invece il mondo: la tela si disegna rovesciata, quindi tutta la
 * fisica della scia ragiona ancora "verso destra", e la formazione passa da
 * destra a sinistra. `coda` è il punto da cui esce il fumo (gli ugelli), in
 * pixel del file e col muso a sinistra (lo script lo stampa: va allineato).
 * `metri` è la lunghezza vera: i due aerei stanno in scala fra loro.
 */
const JETS = {
    f35: { src: 'images/salute/f35.svg?v=2', w: 890, h: 205, coda: [856, 172], metri: 15.7 },
    f18: { src: 'images/salute/f18.svg?v=2', w: 816, h: 171, coda: [767, 143], metri: 17.1 },
};
const caricaJet = (j) => { if (!j.img) { j.img = new Image(); j.img.src = j.src; } return j.img; };

/** Lo sbuffo di fumo, disegnato una volta: poi si copia scalato. */
function sbuffo() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(240,238,233,1)');
    g.addColorStop(0.4, 'rgba(234,232,226,0.6)');
    g.addColorStop(1, 'rgba(228,226,220,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    return cv;
}

/* Rumore liscio a una dimensione (0..1), per le chiazze della scia. */
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rumore = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

/*
 * La fisica della scia, semplificata ma con i pezzi veri:
 *  - il fumo nasce poco DIETRO all'ugello (il vapore deve condensare) e
 *    parte con la spinta dello scarico, che l'attrito dell'aria smorza in
 *    fretta: poi resta dove è stato lasciato;
 *  - si allarga per diffusione, come la radice del tempo: in fretta all'inizio,
 *    poi sempre più piano;
 *  - la turbolenza è un campo che cambia nello spazio e nel tempo, quindi
 *    sbuffi vicini si muovono insieme e la scia si sfrangia invece di tremare;
 *  - i due vortici di estremità d'ala la fanno ondulare (instabilità di
 *    Crow): l'onda cresce con l'età, e dove si stringe la scia si rompe per
 *    prima, lasciando nuvolette staccate;
 *  - la vita di ogni tratto dipende dal punto, non dall'ordine in cui è
 *    nato: la scia si scioglie a chiazze, non da sinistra a destra.
 */
const SCIA = {
    vita: 8500,          // ms, vita media di uno sbuffo
    chiazze: 0.006,      // frequenza (1/px) delle zone che durano di più o di meno
    attrito: 2.2,        // 1/s
    turbolenza: 11,      // px/s², a pieno sviluppo
    salita: -4,          // px/s, il fumo caldo sale appena
    crowOnda: 0.018,     // 1/px, la lunghezza d'onda dell'ondulazione
    crowAmpiezza: 7,     // px, a fine vita
};

function caccia(hero) {
    if (!hero || ridotto() || hero.querySelector('.th-jet')) return;
    const cv = document.createElement('canvas');
    cv.className = 'th-jet';
    cv.setAttribute('aria-hidden', 'true');
    hero.prepend(cv);
    const c = cv.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    Object.values(JETS).forEach(caricaJet);
    const nuvola = sbuffo();
    let w = 0, h = 0, raf = 0, volo = null, fumo = [], visibile = false, prima = 0;
    const misura = () => {
        const r = cv.getBoundingClientRect();
        w = r.width; h = r.height;
        cv.width = w * dpr; cv.height = h * dpr;
    };
    const DURATA = 2300;
    // la formazione: l'F-35 capofila, l'F-18 gregario (dietro di 1,3 aerei, più in basso)
    const FORMAZIONE = [{ jet: JETS.f35, dx: 0, dy: -0.075 }, { jet: JETS.f18, dx: -1.3, dy: 0.085 }];
    const parti = () => {
        if (volo || !visibile || document.hidden) return;
        volo = { t0: performance.now(), ultime: [], seme: Math.random() * 100 };
        if (!raf) { prima = 0; raf = requestAnimationFrame(passo); }
    };
    /**
     * Un caccia che occupa [x, x + lung] nel mondo (rovesciato): il muso sta
     * a x + lung. L'immagine si ri-rovescia, così a schermo resta dritta.
     */
    const disegnaJet = (jet, x, y, lung) => {
        if (!jet.img?.complete || !jet.img.naturalWidth) return;
        c.save();
        c.translate(x + lung, y); c.rotate(-0.025); c.scale(-1, 1);
        c.drawImage(jet.img, 0, 0, lung, lung * jet.h / jet.w);
        c.restore();
    };
    const passo = (t) => {
        raf = 0;
        const dt = Math.min(0.05, prima ? (t - prima) / 1000 : 0.016);
        prima = t;
        // il mondo è rovesciato (vedi JETS): a schermo si vola verso sinistra
        c.setTransform(-dpr, 0, 0, dpr, w * dpr, 0);
        c.clearRect(0, 0, w, h);
        // l'F-35 è lungo L sulla tela, fra 150 e 300 px secondo la copertina
        const scala = Math.max(0.5, Math.min(1, w / 1250));
        const L = Math.max(150, Math.min(300, w / 4.6));
        const lungOf = (jet) => L * jet.metri / JETS.f35.metri;

        // ── il fumo: muove, allarga, scioglie
        const smorza = Math.exp(-SCIA.attrito * dt);
        fumo = fumo.filter(p => t - p.t0 < p.vita);
        for (const p of fumo) {
            const eta = (t - p.t0) / 1000, e = (t - p.t0) / p.vita;
            // turbolenza: un campo liscio nello spazio e nel tempo, che cresce
            // con l'età (i vortici piccoli si fanno grandi)
            const k = SCIA.turbolenza * scala * Math.min(1, eta / 2.5);
            // due scale di vortici: una sola, regolare, faceva onde a serpente
            const ax = Math.sin(p.y * 0.031 + t * 0.00041 + p.s) * Math.cos(p.x * 0.017 - t * 0.00027)
                + 0.6 * Math.sin(p.y * 0.083 - t * 0.0009 + p.s * 2.1) * Math.cos(p.x * 0.047 + t * 0.0007);
            const ay = Math.cos(p.x * 0.023 + t * 0.00033 + p.s * 1.7) * Math.sin(p.y * 0.019 + t * 0.00052)
                + 0.6 * Math.cos(p.x * 0.061 - t * 0.0008 + p.s * 0.7) * Math.sin(p.y * 0.071 + t * 0.0011);
            p.vx = p.vx * smorza + ax * k * dt;
            p.vy = p.vy * smorza + (ay * k + SCIA.salita * scala) * dt;
            p.x += p.vx * dt; p.y += p.vy * dt;
            // Crow: l'onda cresce con l'età; dove si stringe la scia si rompe
            const fase = p.x0 * SCIA.crowOnda / scala + p.s;
            const onda = Math.sin(fase) * SCIA.crowAmpiezza * scala * e * e;
            const rottura = Math.max(0, (e - 0.35) / 0.65) * (0.5 + 0.5 * Math.cos(fase * 2));
            const r = p.r0 + p.cresce * Math.sqrt(e);
            const nasce = Math.min(1, eta / 0.12);   // condensa poco dietro l'ugello
            const a = p.a0 * nasce * (1 - e) ** 1.2 * (1 - 0.9 * rottura);
            if (a < 0.004) continue;
            c.globalAlpha = a;
            c.drawImage(nuvola, p.x - r, p.y + onda - r, r * 2, r * 2);
        }
        c.globalAlpha = 1;

        // ── gli aerei
        if (volo) {
            const k = (t - volo.t0) / DURATA;
            const fine = -FORMAZIONE[1].dx * L + L;   // il gregario deve uscire anche lui
            const vel = (w + fine + L) / (DURATA / 1000);   // px/s
            FORMAZIONE.forEach((f, n) => {
                const lung = lungOf(f.jet), s = lung / f.jet.w;
                const alt = f.jet.h * s;
                const x = -L + k * (w + fine + L) + f.dx * L;
                const y = h * (0.5 + f.dy) - alt / 2 - k * h * 0.02;
                if (x > w + 10 || x + lung < -10 - L) { volo.ultime[n] = null; return; }
                // il fumo lungo TUTTO il tratto dall'ultimo fotogramma, o la
                // scia diventa una fila di puntini
                const coda = { x: x + lung - f.jet.coda[0] * s, y: y + f.jet.coda[1] * s };
                const da = volo.ultime[n] || coda;
                const passi = Math.max(1, Math.ceil(Math.hypot(coda.x - da.x, coda.y - da.y) / (2.5 * scala)));
                for (let j = 1; j <= passi; j++) {
                    const q = j / passi;
                    const px = da.x + (coda.x - da.x) * q;
                    // la durata dipende dal PUNTO: chiazze che restano e chiazze che vanno
                    const zona = rumore(px * SCIA.chiazze / scala + volo.seme + n * 17);
                    fumo.push({
                        x: px + (Math.random() - 0.5) * 2 * scala,
                        y: da.y + (coda.y - da.y) * q + (Math.random() - 0.5) * 2 * scala,
                        x0: px,
                        t0: t - (1 - q) * dt * 1000,
                        vita: SCIA.vita * (0.45 + 0.9 * zona) * (0.85 + Math.random() * 0.3),
                        r0: (3 + Math.random() * 1.5) * scala,
                        cresce: (30 + Math.random() * 18) * scala,
                        a0: 0.17 + Math.random() * 0.07,
                        // la spinta dello scarico, all'indietro rispetto al volo
                        vx: -vel * 0.06 * (0.6 + Math.random() * 0.8),
                        vy: (Math.random() - 0.5) * 8 * scala,
                        s: volo.seme + n * 2.3,
                    });
                }
                volo.ultime[n] = coda;
                disegnaJet(f.jet, x, y, lung);
            });
            if (k > 1) volo = null;
        }
        if (volo || fumo.length) raf = requestAnimationFrame(passo);
    };
    misura();
    new ResizeObserver(misura).observe(cv);
    new IntersectionObserver(([e]) => { visibile = e.isIntersecting; if (visibile) setTimeout(parti, 900); }, { threshold: 0.5 }).observe(hero);
    setInterval(parti, 40000);
}

// ─── Avvio ───────────────────────────────────────────────────────

/**
 * Accende un tema sulla pagina già disegnata. `ctx.year` è la stagione (per
 * la filigrana dei playoff e del Topina Bowl). Il Natale passa da natale.js.
 */
export async function avviaTema(tema, ctx = {}) {
    const html = document.documentElement;
    Object.keys(TEMI).forEach(t => html.classList.remove(`tema-${t}`));
    if (!tema || tema === 'none') return;
    if (tema === 'christmas') {
        html.classList.add('natale');
        const m = await import('../ui/natale.js?v=3');
        m.avviaNatale();
        return;
    }
    html.classList.remove('natale');
    html.classList.add(`tema-${tema}`);
    const root = document.querySelector('#home-showcase') || document;
    const hero = root.querySelector('.mc-hero');
    if (hero && tema === 'crucial' && !hero.querySelector('.th-legend')) {
        // chi gioca per cosa: la legenda dei nastri sotto il motto
        hero.querySelector('.mc-hero-content')?.insertAdjacentHTML('beforeend',
            `<ul class="th-legend">${TEAM_KEY_LIST.map(k =>
                `<li style="--rc:${NASTRI[k].color}">${svg(NASTRO)}<b>${T[k].abbr}</b> ${NASTRI[k].cause}</li>`).join('')}</ul>`);
    }
    segni(tema, root);
    ambiente(tema, hero);
    ornamento(tema, hero);
    filigrana(tema, hero, ctx.year);
    if (tema === 'salute') caccia(hero);
}
