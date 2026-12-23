/**
 * Il pregame del Super Bowl — l'intro della card "It all comes down to one
 * night" in home, nella settimana della finale.
 *
 * Tre tempi, come in TV:
 *   1. lo stadio visto dall'alto durante l'inno, con la bandiera a stelle e
 *      strisce stesa su tutto il campo e tenuta ai bordi;
 *   2. il flyover del B-2, che attraversa l'inquadratura con la sua ombra che
 *      scorre sulle tribune; poi i fumi della pirotecnica e la bandiera che
 *      viene arrotolata verso la laterale;
 *   3. la camera scende sul campo finché il campo non coincide col campo della
 *      card, che sta sotto da sempre: lì si dissolve e i titolari entrano.
 *
 * Come è fatto, e perché:
 *
 * - STADIO E CAMPO SONO FOTO: le aeree del Rose Bowl 2024 di Mark Holtzman,
 *   date dall'utente e preparate da scripts/pregame-photos.py (vedi FOTO).
 *   Sul campo il sito rimette il colore delle end zone, i nomi, i loghi e il
 *   disco del Super Bowl, prendendo la luce della foto pixel per pixel.
 *   Bandiera, B-2, flash e fumi sono SVG sopra.
 * - La foto ha le proporzioni vere, la card no (end zone da 125 su 1000,
 *   560 di altezza): le goal line combaciano, e a fine zoom la foto si stira
 *   in altezza mentre la luce cala e la card prende il suo posto.
 * - Le unità del mondo sono quelle del campo della card: 7,5 per yard, il
 *   B-2 ≈ 470.
 * - Il sole della foto viene da nord-est: l'ombra del B-2 cade a sud-ovest.
 *
 * Si vede una volta al giorno (segnalibro `topina-sb-pregame-v1`, stato di
 * chi guarda e non una cache: non passa da storage.js), si salta con un
 * tocco e si rivede col tasto "Pregame" sulla card. `?pregame=1` lo forza
 * (banco di prova). Con le animazioni ridotte non parte da solo.
 */
import { TEAM_PALETTE, TEAM_LOGO_SCALE } from '../data/team-config.js?v=538';

// i loghi a parità di altezza disegnata (vedi TEAM_LOGO_SCALE)
const TEAM_LOGO_FIX = TEAM_LOGO_SCALE;

// ─── Il mondo ────────────────────────────────────────────────────

const W = 3400, H = 3000, CX = 1700, CY = 1500;
const F = { x: 1200, y: 1220, w: 1000, h: 560 };          // il campo, come nella card
// il campo VERO nel mondo: 120 yard a 7,5 unità (le goal line cadono su
// quelle della card, 125 e 875), 53 yard e un terzo alte 400. La card è
// più alta (560): alla fine lo si stira in verticale (vedi `STIRA`).
const REAL = { x0: F.x + 50, x1: F.x + 950, y0: F.y + 80, y1: F.y + 480 };
// le tribune nella foto dello stadio (per i flash dei telefoni)
const BOWL = { a: 1110, b: 790 };                          // bordo alto
const WALL = { a: 600, b: 375, n: 3 };                     // il muro a bordo campo

const STORE = 'topina-sb-pregame-v1';
const DIM = 0.42;                 // quanto la card scurisce la foto del campo (vedi .sbp-card-dim)

// i tempi, in millisecondi dall'inizio
const B2S = 470 / 52.4;            // il B-2 in unità del mondo per metro di apertura
const TL = {
    b2: [1500, 5400],
    flash: [700, 6200],
    flagOut: [5000, 6900],          // i volontari raccolgono la bandiera
    flagCarry: [6900, 7700],        // e la portano fuori dalla laterale di sotto
    zoom: [6500, 9900],
    pop: 9500,
    out: 9700,
    end: 10600,
};

// ─── Utilità ─────────────────────────────────────────────────────

function mulberry(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const hex = (c) => { const n = parseInt(String(c).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const cl = (v) => v < 0 ? 0 : v > 255 ? 255 : v | 0;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => t < 0 ? 0 : t > 1 ? 1 : t;
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Raggio di una superellisse nella direzione th. */
const seR = (th, a, b, n) => Math.pow(Math.pow(Math.abs(Math.cos(th) / a), n) + Math.pow(Math.abs(Math.sin(th) / b), n), -1 / n);
/** Il numero romano del Super Bowl della lega: stagione 2019 = I. */
function roman(n) {
    const t = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = '';
    for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
    return s;
}

// ─── Il campo dell'intro, la bandiera e il B-2 (SVG) ────────────

const EZ_INK = (key) => {
    const p = TEAM_PALETTE[key];
    if (!p) return '#ffffff';
    const id = hex(p.identity);
    const cands = [p.secondary, p.tertiary, '#ffffff'];
    const good = cands.find(c => contrast(hex(c), id) >= 3.2);
    return good || cands.sort((a, b) => contrast(hex(b), id) - contrast(hex(a), id))[0];
};

function stellaPath(cx, cy, R) {
    let d = '';
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R * 0.382 : R;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }
    return d + 'Z';
}

/*
 * La bandiera stesa sul campo, coi portatori lungo i bordi. È fatta di
 * livelli HTML che si muovono SOLO con transform e opacity, animati dal
 * compositor (WAAPI, vedi `animaBandiera`): niente si ridisegna mentre
 * gira. Prima era un unico SVG con le onde in `gradientTransform` e il
 * rotolo in `clip-path`, riscritti a ogni fotogramma: WebKit (Safari, il
 * Project Manager) lo ridipingeva ogni volta, a ogni scala della camera.
 *
 * Coordinate: quelle della card (1000×560), schiacciate in verticale da
 * FLAG_K sul campo vero. Il tessuto va da (X0, Y0) per FW×FH.
 *   - le onde: due bande sfumate ripetute che scorrono sul tessuto, in un
 *     giro che si chiude su sé stesso (si spostano di un periodo esatto);
 *   - la chiusura, com'è dal vero: i volontari della laterale di sopra
 *     camminano attraverso il campo raccogliendo il telo, ma sono tanti e
 *     non vanno al passo: il bordo che avanza ONDEGGIA. Il telo è diviso in
 *     STRISCE verticali, una per gruppo di volontari; ogni striscia è una
 *     finestra che scende mentre il suo contenuto risale della stessa misura
 *     (il bordo si mangia la bandiera senza schiacciarla), ognuna col suo
 *     passo (`bordo`: avanzamento comune + un'onda lenta lungo il campo +
 *     poco disordine per gruppo). Sul bordo di ogni striscia il suo pezzo di
 *     stoffa raccolta, che ingrossa e si inclina un poco, e i suoi
 *     volontari. Sul fondo la bandiera arrotolata esce dalla laterale.
 */
const FL = { X0: 128, Y0: 26, FW: 744, FH: 508 };
// la bandiera (disegnata alta 508 su 560) copre il campo vero quasi da laterale a laterale
const FLAG_K = (REAL.y1 - REAL.y0 - 16) / 508;
const STRISCE = 22;
const SW = FL.FW / STRISCE;
// i volontari: uno ogni 15 unità lungo i bordi
const MANI = Array.from({ length: Math.ceil((FL.FW - 6) / 15) }, (_, j) => 6 + j * 15);
// le onde: vettori (150,44) e (-60,190) nelle coordinate del tessuto
const ONDE = [
    { cls: 'sbp-wave1', v: [150, 44], ms: 1765 },
    { cls: 'sbp-wave2', v: [-60, 190], ms: 3800 },
];
const ONDA_M = { l: 200, t: 300 };            // margini delle onde attorno al tessuto

/** La bandiera intera, come immagine: la usano tutte le strisce. */
function bandieraImg() {
    const { FW, FH } = FL, sh = FH / 13;
    let s = '';
    for (let i = 0; i < 13; i++) s += `<rect x="0" y="${(i * sh).toFixed(2)}" width="${FW}" height="${(sh + 0.4).toFixed(2)}" fill="${i % 2 ? '#f6f4ef' : '#b31942'}"/>`;
    const cw = FW * 0.4, chh = sh * 7;
    s += `<rect x="0" y="0" width="${cw.toFixed(1)}" height="${chh.toFixed(1)}" fill="#0a3161"/>`;
    let stars = '';
    for (let r = 0; r < 9; r++) {
        const y = (r + 1) * chh / 10;
        const n = r % 2 ? 5 : 6;
        for (let j = 0; j < n; j++) stars += stellaPath((r % 2 ? (2 * j + 2) : (2 * j + 1)) * cw / 12, y, FH * 0.0308);
    }
    s += `<path d="${stars}" fill="#f6f4ef"/>`;
    s += `<rect x="0" y="0" width="${FW}" height="${FH}" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="2"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${FW * 2}" height="${FH * 2}" viewBox="0 0 ${FW} ${FH}">${s}</svg>`;
    return `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
}

/*
 * Il pezzo di stoffa raccolta di una striscia: alto 24 (da -12 a 12), un
 * po' più largo della striscia perché si sovrapponga ai vicini e non si
 * vedano gradini. Sagoma irregolare, pieghe ondulate nei colori della
 * bandiera, ombreggiatura che lo fa tondo. Nelle strisce del cantone c'è
 * anche la versione blu, che si spegne quando il bordo ha passato le stelle
 * (lo strato di fuori è sempre l'ultima stoffa raccolta).
 */
function fascio(i, rnd) {
    const w = SW + 14, L = -w / 2, R = w / 2;
    const bump = (seg) => {
        let d = '';
        const n = 3;
        for (let j = 1; j <= n; j++) {
            const x = L + (w * j) / n;
            d += ` Q${(x - w / n / 2).toFixed(1)},${((3 + rnd() * 2.5) * seg).toFixed(2)} ${x.toFixed(1)},${((5 + rnd() * 3) * seg).toFixed(2)}`;
        }
        return d;
    };
    let back = '';
    for (let j = 2; j >= 0; j--) {
        const x = L + (w * j) / 3;
        back += ` Q${(x + w / 6).toFixed(1)},${(3 + rnd() * 2.5).toFixed(2)} ${x.toFixed(1)},${(5 + rnd() * 3).toFixed(2)}`;
    }
    const sagoma = `M${L},-5${bump(-1)} L${R},5${back} Z`;
    const colori = ['#7d0f2a', '#f3efe6', '#b31942', '#d9d2c4', '#8f1532', '#f6f4ef', '#a0163a'];
    let pieghe = '';
    for (let j = 0; j < 8; j++) {
        const y0 = -6 + j * 1.7;
        pieghe += `<path d="M${L},${y0.toFixed(2)} q${(w / 2).toFixed(1)},${((rnd() - 0.5) * 3).toFixed(2)} ${w.toFixed(1)},${((rnd() - 0.5) * 1.6).toFixed(2)}" fill="none" stroke="${colori[(j + i) % colori.length]}" stroke-width="${(1.2 + rnd() * 1.4).toFixed(2)}" stroke-linecap="round"/>`;
    }
    const id = `sbp-fs${i}`;
    const cantone = (i + 0.5) * SW < FL.FW * 0.4;
    const blu = `<g class="sbp-fascio-blu"><rect x="${L}" y="-12" width="${w}" height="24" fill="#0a3161"/>${Array.from({ length: 3 }, () => `<rect x="${(L + rnd() * (w - 2)).toFixed(1)}" y="${((rnd() - 0.5) * 7).toFixed(1)}" width="1.6" height="1.2" fill="#f6f4ef" opacity="0.75"/>`).join('')}</g>`;
    const corpo = (extra) => `
        <svg width="${w.toFixed(1)}" height="24" viewBox="${L.toFixed(1)} -12 ${w.toFixed(1)} 24" overflow="visible">
            <defs><clipPath id="${id}${extra}"><path d="${sagoma}"/></clipPath></defs>
            <path d="${sagoma}" fill="rgba(0,0,0,0.35)" transform="translate(0 1.8)"/>
            <g clip-path="url(#${id}${extra})">
                <rect x="${L}" y="-12" width="${w}" height="24" fill="#b31942"/>
                ${extra ? blu : pieghe}
                <rect x="${L}" y="-12" width="${w}" height="24" fill="url(#sbp-fsv)"/>
            </g>
        </svg>`;
    return `<div class="sbp-fascio" style="left:${(FL.X0 + i * SW + SW / 2 - w / 2).toFixed(1)}px;width:${w.toFixed(1)}px">${corpo('')}${cantone ? `<div class="sbp-fascio-c">${corpo('b')}</div>` : ''}</div>`;
}

function bandieraLayer() {
    const { X0, Y0, FW, FH } = FL;
    const rnd = mulberry(611);
    let strisce = '', fasci = '', mani = '';
    const ondaSize = `${FW + 2 * ONDA_M.l}px ${FH + 2 * ONDA_M.t}px`;
    for (let i = 0; i < STRISCE; i++) {
        const x = i * SW;
        const w = SW + (i < STRISCE - 1 ? 1 : 0);     // un'unità di sovrapposizione: niente fessure
        const onde = ONDE.map(o => `<i class="sbp-wave ${o.cls}" style="left:${-ONDA_M.l}px;top:${-ONDA_M.t}px;width:${(w + 2 * ONDA_M.l).toFixed(1)}px;height:${FH + 2 * ONDA_M.t}px;background-size:${ondaSize};background-position:${(-x).toFixed(1)}px 0"></i>`).join('');
        strisce += `
        <div class="sbp-st" style="left:${(X0 + x).toFixed(2)}px;top:${Y0}px;width:${w.toFixed(2)}px;height:${FH}px">
            <div class="sbp-st-in" style="background-position:${(-x).toFixed(2)}px 0">${onde}</div>
            <i class="sbp-st-ombra"></i>
        </div>`;
        fasci += fascio(i, rnd);
        const dots = MANI.filter(m => m >= x && m < x + SW).map(m => `<circle cx="${(m - x).toFixed(1)}" cy="0" r="3.6"/>`).join('');
        mani += `<svg class="sbp-mani" width="${SW.toFixed(1)}" height="8" viewBox="0 -4 ${SW.toFixed(1)} 8" overflow="visible" style="left:${(X0 + x).toFixed(2)}px;top:${Y0 - 5}px"><g fill="#1a1b1f">${dots}</g></svg>`;
    }
    // i portatori dei lati corti e della laterale di sotto
    const dot = (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6"/>`;
    let bot = '', sides = '';
    for (const m of MANI) bot += dot(X0 + m, Y0 + FH + 5);
    for (let y = Y0 + 12; y < Y0 + FH - 6; y += 15) sides += dot(X0 - 5, y) + dot(X0 + FW + 5, y);
    const gente = (cls, dots) => `<svg class="sbp-holders ${cls}" width="1000" height="560" viewBox="0 0 1000 560" overflow="visible"><g fill="#1a1b1f">${dots}</g></svg>`;
    return `
    <div class="sbp-turf" style="left:${F.x}px;top:${(REAL.y0 + 8 - Y0 * FLAG_K).toFixed(1)}px;width:1000px;height:560px;transform:scale(1,${FLAG_K.toFixed(4)});--flag:${bandieraImg()};--fsz:${FW}px ${FH}px">
        <svg width="0" height="0" style="position:absolute"><defs>
            <linearGradient id="sbp-fsv" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity="0.3"/>
                <stop offset="0.38" stop-color="#fff" stop-opacity="0.04"/>
                <stop offset="0.7" stop-color="#000" stop-opacity="0.22"/>
                <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
            </linearGradient>
        </defs></svg>
        ${strisce}
        ${gente('sbp-holders--side', sides)}
        <div class="sbp-gather">
            ${gente('sbp-holders--bot', bot)}
            ${fasci}
            ${mani}
        </div>
    </div>`;
}

/*
 * Dove sta il bordo della striscia i (centro in xn, 0..1) al tempo u (0..1
 * della chiusura), in unità dal bordo di sopra del telo. Avanzamento comune,
 * più un'onda lenta che corre lungo il campo (i gruppi vicini sono quasi al
 * passo, quelli lontani no), più un po' di disordine per gruppo. L'onda vale
 * zero all'inizio e alla fine: si parte tutti insieme e si arriva tutti.
 */
function bordo(xn, u, j) {
    const base = ease(u) * FL.FH;
    const n = 0.55 * Math.sin(xn * 6.1 + u * 4.2 + 0.7)
        + 0.3 * Math.sin(xn * 15.3 - u * 6.5 + 2.1)
        + 0.2 * j * Math.sin(u * 9 + xn * 40);
    return Math.min(FL.FH, Math.max(0, base + 46 * Math.sin(Math.PI * u) * n));
}

/** Le animazioni della bandiera: onde, chiusura a strisce, uscita. */
function animaBandiera(turf) {
    const [r0, r1] = TL.flagOut, [c0, c1] = TL.flagCarry, dur = r1 - r0;
    const anims = [];
    const lin = { easing: 'linear', fill: 'forwards' };
    // le onde: un periodo esatto, all'infinito, finché c'è il telo
    for (const o of ONDE) {
        for (const el of turf.querySelectorAll('.' + o.cls)) {
            anims.push(el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${o.v[0]}px,${o.v[1]}px)` }], { duration: o.ms, iterations: Infinity, easing: 'linear' }));
        }
    }
    const strisce = turf.querySelectorAll('.sbp-st'), interni = turf.querySelectorAll('.sbp-st-in');
    const fasci = turf.querySelectorAll('.sbp-fascio'), mani = turf.querySelectorAll('.sbp-mani');
    const rnd = mulberry(907);
    const N = 26, opt = { duration: dur, delay: r0, ...lin };
    for (let i = 0; i < STRISCE; i++) {
        const xn = (i + 0.5) / STRISCE, j = rnd() * 2 - 1;
        const tilt = (rnd() - 0.5) * 7, fase = rnd() * 6.3;
        // il bordo non torna mai indietro: chi raccoglie non srotola
        let max = 0;
        const P = Array.from({ length: N + 1 }, (_, k) => {
            const u = k / N;
            max = Math.max(max, bordo(xn, u, j));
            const kk = max / FL.FH;
            return { u, d: max, th: 7 + 30 * Math.sqrt(kk), kk, sway: Math.sin(u * Math.PI * 5 + fase) * 1.4 * Math.sin(Math.PI * u) };
        });
        const kf = (fn) => P.map(p => ({ offset: p.u, ...fn(p) }));
        anims.push(strisce[i].animate(kf(p => ({ transform: `translateY(${p.d.toFixed(2)}px)` })), opt));
        anims.push(interni[i].animate(kf(p => ({ transform: `translateY(${(-p.d).toFixed(2)}px)` })), opt));
        anims.push(fasci[i].animate(kf(p => ({
            transform: `translate(${p.sway.toFixed(2)}px,${(FL.Y0 + p.d - 12).toFixed(2)}px) rotate(${(tilt * Math.min(1, p.kk * 4)).toFixed(2)}deg) scaleY(${(p.th / 24).toFixed(3)})`,
            opacity: 1,
        })), opt));
        anims.push(mani[i].animate(kf(p => ({ transform: `translate(${p.sway.toFixed(2)}px,${(p.d - p.th / 2 + 3).toFixed(2)}px)` })), opt));
        const blu = fasci[i].querySelector('.sbp-fascio-c');
        if (blu) {
            // passate le stelle (il cantone è alto 7 strisce su 13) lo strato di fuori torna rosso
            const fuori = P.find(p => p.kk > 7 / 13)?.u ?? 1;
            anims.push(blu.animate([{ opacity: 1 }, { opacity: 1, offset: Math.max(0, fuori - 0.04) }, { opacity: 0, offset: Math.min(1, fuori + 0.06) }, { opacity: 0 }], opt));
        }
    }
    // chi teneva i lati corti lascia subito
    anims.push(turf.querySelector('.sbp-holders--side').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: r0, easing: 'ease', fill: 'forwards' }));
    // la bandiera arrotolata esce dalla laterale di sotto, e sparisce
    anims.push(turf.querySelector('.sbp-gather').animate([{ transform: 'translateY(0)' }, { transform: 'translateY(70px)' }],
        { duration: c1 - c0, delay: c0, easing: 'cubic-bezier(.45,0,.7,1)', fill: 'forwards' }));
    anims.push(turf.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: c1 - 450, easing: 'ease', fill: 'forwards' }));
    return anims;
}

// ─── Le foto ─────────────────────────────────────────────────────
//
// Lo stadio e il campo sono le foto aeree del Rose Bowl 2024 (Mark
// Holtzman), preparate da scripts/pregame-photos.py: il campo senza i loghi
// del Rose Bowl e con le end zone ridotte alla sola LUCE (grigio), così il
// colore lo mettono le finaliste; lo stadio ruotato di 180 gradi.
// Le misure sono in pixel delle immagini: le linee di fondo (`ex`), le goal
// line (`goal`) e le laterali (`sy`), misurate a mano. Rifacendo le foto si
// rimisurano.

const url = (p) => new URL(p, import.meta.url).href;
const FOTO = {
    campo: {
        src: '../../images/pregame/campo.jpg', zone: '../../images/pregame/campo-zone.png',
        w: 2250, h: 1280, ex: [181.5, 2066], sy: [227, 1054], goal: [338, 1911],
        // il blocco pieno di ciascuna end zone (x0, y0, x1, y1)
        blocchi: [[194, 243, 325, 1039], [1926, 246, 2054, 1038]],
    },
    stadio: { src: '../../images/pregame/stadio.jpg', w: 3040, h: 1704, ex: [1119, 1906], sy: [681, 1025] },
};
// già ritagliato e rimpicciolito (dal file in Logos/): scansionare l'originale
// 1920×2639 per toglierne i margini era un compito lungo a ogni apertura
const LOGO_NFL = '../../images/pregame/nfl.png';
const LOGO_SB = (n) => `../../Superbowl-logo/superbowl_${n.toLowerCase()}_logo.png`;

/** Dove va la foto dello stadio nel mondo perché il suo campo cada su REAL. */
function piazza(f) {
    const kx = (REAL.x1 - REAL.x0) / (f.ex[1] - f.ex[0]);
    const ky = (REAL.y1 - REAL.y0) / (f.sy[1] - f.sy[0]);
    return { x: REAL.x0 - f.ex[0] * kx, y: REAL.y0 - f.sy[0] * ky, w: f.w * kx, h: f.h * ky };
}

function caricaImg(src) {
    return new Promise((ok) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
        im.onerror = () => ok(null);
        im.src = src;
    });
}

const posa = (el, R) => { el.style.cssText = `left:${R.x}px;top:${R.y}px;width:${R.w}px;height:${R.h}px`; return el; };
const respiro = () => new Promise(r => setTimeout(r, 0));

// ── Il campo nella geometria della CARD ──
//
// La card non è in scala: 125 unità di end zone contro 75 vere, 560 di
// altezza contro 400. Il campo si costruisce UNA volta nella geometria della
// card (le scritte e i loghi si dipingono lì, quindi sulla card sono dritti)
// e quello stesso campo fa da sfondo alla card e da campo dell'intro. Nell'
// intro parte schiacciato alle proporzioni vere della foto dello stadio
// (`Q`) e si allarga fino alla card mentre la camera scende: alla fine è la
// stessa immagine, pixel per pixel.
const Q = { sy: (REAL.y1 - REAL.y0) / F.h, sx: 75 / 125 };
const CK = 2;                                     // pixel per unità

/** Pixel della foto del campo → unità della card (0..1000 × 0..560). */
function cardU(C) {
    const [g0, g1] = C.goal, [e0, e1] = C.ex, [s0, s1] = C.sy;
    return {
        x: (px) => px < g0 ? 125 - (g0 - px) * 125 / (g0 - e0)
            : px <= g1 ? 125 + (px - g0) * 750 / (g1 - g0)
            : 875 + (px - g1) * 125 / (e1 - g1),
        y: (py) => (py - s0) * F.h / (s1 - s0),
    };
}

/** I tre pezzi della foto (end zone, campo, end zone) stirati nella geometria della card. */
function stendi(ctx, src, C, E) {
    const u = cardU(C);
    const [g0, g1] = C.goal;
    const parti = [[0, g0], [g0, g1], [g1, C.w]];
    const y0 = (u.y(0) - E.y0) * CK, y1 = (u.y(C.h) - E.y0) * CK;
    for (const [a, b] of parti) {
        ctx.drawImage(src, a, 0, b - a, C.h, (u.x(a) - E.x0) * CK, y0, (u.x(b) - u.x(a)) * CK, y1 - y0);
    }
}

let pronto = null;
/**
 * Prepara il campo (una volta sola, e a pezzi per non bloccare la pagina):
 * `{ canvas, E }`, con E l'estensione in unità della card (oltre il campo
 * c'è il bordo della foto, che serve all'intro).
 */
function preparaCampo(teams, year) {
    const key = `${teams.a.key}|${teams.b.key}|${year}`;
    if (pronto?.key !== key) pronto = { key, p: costruisciCampo(teams, year) };
    return pronto.p;
}

async function costruisciCampo(teams, year) {
    const C = FOTO.campo;
    const sb = roman(Math.max(1, +year - 2018));
    const [im, zm, logoA, logoB, nfl, sbLogo] = await Promise.all([
        caricaImg(url(C.src)), caricaImg(url(C.zone)), caricaImg(teams.a.logo), caricaImg(teams.b.logo),
        caricaImg(url(LOGO_NFL)), caricaImg(url(LOGO_SB(sb))),
    ]).then(([a, b, c, e, f, g]) => [a, b, c, e, f, ritaglia(g)]);
    if (!im || !zm) throw new Error('foto del campo non trovata');
    try { await Promise.all([document.fonts.load('40px Bevan'), document.fonts.load('800 40px "Inter Tight"')]); } catch { /* ripiego */ }

    // 1. nella foto: il colore delle finaliste nelle loro zone, e la luce
    //    di ogni pixel (quella che la vernice nuova prenderà)
    const fc = document.createElement('canvas');
    fc.width = C.w; fc.height = C.h;
    const fx = fc.getContext('2d', { willReadFrequently: true });
    // la maschera delle zone su un canvas a parte: si legge a strisce
    const zc = document.createElement('canvas');
    zc.width = C.w; zc.height = C.h;
    const zx = zc.getContext('2d', { willReadFrequently: true });
    zx.drawImage(zm, 0, 0);
    fx.drawImage(im, 0, 0);
    const lc = document.createElement('canvas');
    lc.width = C.w; lc.height = C.h;
    const lx = lc.getContext('2d', { willReadFrequently: true });
    const pal = (k) => TEAM_PALETTE[k] || TEAM_PALETTE.capi;
    const colA = hex(pal(teams.a.key).identity), colB = hex(pal(teams.b.key).identity);
    let erba = 0, n = 0;
    {
        const d = fx.getImageData(500, 400, 1200, 480).data;
        for (let y = 0; y < 480; y += 7) for (let x = 0; x < 1200; x += 7) {
            const i = (y * 1200 + x) * 4;
            erba += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++;
        }
    }
    erba /= n;
    // a strisce di righe, con un respiro fra l'una e l'altra: tutto insieme
    // erano compiti da oltre 100 ms, che si sentivano scorrendo la pagina
    const RIGHE = 64;
    for (let y0 = 0; y0 < C.h; y0 += RIGHE) {
        const hh = Math.min(RIGHE, C.h - y0);
        const foto = fx.getImageData(0, y0, C.w, hh), d = foto.data;
        const z = zx.getImageData(0, y0, C.w, hh).data;
        const luce = lx.createImageData(C.w, hh), L = luce.data;
        for (let i = 0; i < d.length; i += 4) {
            const zA = z[i] > 128, zB = z[i + 1] > 128;
            let s;
            if (zA || zB) {
                s = (d[i] + d[i + 1] + d[i + 2]) / 600;
                const c = zA ? colA : colB;
                d[i] = cl(c[0] * s); d[i + 1] = cl(c[1] * s); d[i + 2] = cl(c[2] * s);
            } else {
                s = Math.min(1.15, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / erba);
            }
            L[i] = L[i + 1] = L[i + 2] = cl(s * 200); L[i + 3] = 255;
        }
        fx.putImageData(foto, 0, y0);
        lx.putImageData(luce, 0, y0);
        await respiro();
    }

    // 2. foto e luce stese nella geometria della card
    const u = cardU(C);
    const E = { x0: u.x(0), x1: u.x(C.w), y0: u.y(0), y1: u.y(C.h) };
    const GW = Math.round((E.x1 - E.x0) * CK), GH = Math.round((E.y1 - E.y0) * CK);
    const out = document.createElement('canvas');
    out.width = GW; out.height = GH;
    const o = out.getContext('2d', { willReadFrequently: true });
    stendi(o, fc, C, E);
    const lg = document.createElement('canvas');
    lg.width = GW; lg.height = GH;
    const lgx = lg.getContext('2d', { willReadFrequently: true });
    stendi(lgx, lc, C, E);
    await respiro();

    // 3. la vernice nuova, in unità della card: dritta sulla card
    const pc = document.createElement('canvas');
    pc.width = GW; pc.height = GH;
    const p = pc.getContext('2d', { willReadFrequently: true });
    p.setTransform(CK, 0, 0, CK, -E.x0 * CK, -E.y0 * CK);

    [[teams.a, C.blocchi[0], logoA, 0], [teams.b, C.blocchi[1], logoB, 1]].forEach(([team, [bx0, by0, bx1, by1], lgo, side]) => {
        const P = pal(team.key);
        const ink = EZ_INK(team.key);
        const edge = [P.secondary, P.tertiary, '#ffffff'].find(c => c !== ink && contrast(hex(c), hex(P.identity)) >= 1.6) || '#ffffff';
        const x0 = u.x(bx0), x1 = u.x(bx1), y0 = u.y(by0), y1 = u.y(by1);
        const bw = x1 - x0, bh = y1 - y0;
        p.save();
        p.translate((x0 + x1) / 2, (y0 + y1) / 2);
        p.rotate(side ? Math.PI / 2 : -Math.PI / 2);
        const name = (team.name || '').toUpperCase();
        const LOGO = bw * 0.62, GAP = bw * 0.16, along = bh * 0.9;
        p.font = '100px Bevan, "Inter Tight", serif';
        const fs = Math.min(bw * 0.74, (along - LOGO - GAP) / (p.measureText(name).width / 100));
        p.font = `${fs.toFixed(1)}px Bevan, "Inter Tight", serif`;
        const tw = p.measureText(name).width;
        const x = -(LOGO + GAP + tw) / 2;
        p.textBaseline = 'middle';
        p.lineJoin = 'round';
        p.lineWidth = Math.max(1.5, fs * 0.08);
        p.strokeStyle = edge;
        p.strokeText(name, x + LOGO + GAP, fs * 0.04);
        p.fillStyle = ink;
        p.fillText(name, x + LOGO + GAP, fs * 0.04);
        if (lgo) {
            const S = LOGO * (TEAM_LOGO_FIX[team.key] || 1);
            p.drawImage(lgo, x + (LOGO - S) / 2, -S / 2, S, S);
        }
        p.restore();
    });

    // sulle 25: il logo del Super Bowl, largo 10 yard (75 unità)
    const mid = F.h / 2;
    [YD(25), YD(75)].forEach((cx) => {
        if (sbLogo) {
            const w = 75, h = w * sbLogo.height / sbLogo.width;
            p.drawImage(sbLogo, cx - w / 2, mid - h / 2, w, h);
        } else {
            discoSB(p, cx, mid, 30, sb);
        }
    });
    // a metà campo: lo scudo NFL
    if (nfl) {
        const h = 104, w = h * nfl.width / nfl.height;
        p.drawImage(nfl, 500 - w / 2, mid - h / 2, w, h);
    } else {
        discoSB(p, 500, mid, 50, sb);
    }

    // i numeri delle yard: nella foto c'erano le persone sopra e lo script
    // li ha coperti d'erba; si ridipingono nelle due bande dove stavano
    // (NUMERI, coordinate della foto), con la base verso la laterale vicina
    // e la freccia verso la end zone più vicina
    NUMERI.forEach(([r0, r1], riga) => {
        // la card non è in scala: 7.5 unità per yard in lunghezza, di più in
        // larghezza. I numeri si disegnano in yard vere e poi si stringono
        // in orizzontale (sx), o verrebbero larghi il doppio.
        const vy = (u.y(C.sy[1]) - u.y(C.sy[0])) / 53.3, sx = 7.5 / vy;
        const yc = (u.y(r0) + u.y(r1)) / 2, hh = 2 * vy;   // 6 piedi
        const fs = hh / 0.72;                        // altezza delle maiuscole di Bevan
        p.font = `${fs.toFixed(1)}px Bevan, "Inter Tight", serif`;
        p.fillStyle = '#f2f1ea';
        p.textBaseline = 'middle';
        for (let yd = 10; yd <= 90; yd += 10) {
            const v = String(yd <= 50 ? yd : 100 - yd);
            const cx = YD(yd);
            p.save();
            p.translate(cx, yc);
            if (riga === 0) p.rotate(Math.PI);       // quelli di sopra si leggono dalla laterale di sopra
            p.scale(sx, 1);
            const gap = vy * 0.25;
            p.textAlign = 'right'; p.fillText(v[0], -gap, fs * 0.04);
            p.textAlign = 'left'; p.fillText(v[1], gap, fs * 0.04);
            if (yd !== 50) {
                const w0 = p.measureText(v[0]).width;
                // verso la end zone più vicina, all'altezza della cima dei numeri
                const dir = (yd < 50) === (riga === 1) ? -1 : 1;
                const ax = dir * (w0 + gap + vy * 0.5), ay = -hh * 0.36, al = vy * 0.75, ah = vy * 0.32;
                p.beginPath();
                p.moveTo(ax + dir * al, ay);
                p.lineTo(ax, ay - ah);
                p.lineTo(ax, ay + ah);
                p.closePath();
                p.fill();
            }
            p.restore();
        }
    });
    p.textAlign = 'left';

    // la vernice prende la luce della foto: ombre, grana, il sole
    for (let y0 = 0; y0 < GH; y0 += RIGHE) {
        const hh = Math.min(RIGHE, GH - y0);
        const pd = p.getImageData(0, y0, GW, hh).data;
        const ld = lgx.getImageData(0, y0, GW, hh).data;
        const G = o.getImageData(0, y0, GW, hh), gd = G.data;
        for (let i = 0; i < gd.length; i += 4) {
            const a = pd[i + 3] / 255;
            if (!a) continue;
            const t = 0.25 + 0.75 * (ld[i] / 200);
            gd[i] = cl(gd[i] * (1 - a) + pd[i] * t * a);
            gd[i + 1] = cl(gd[i + 1] * (1 - a) + pd[i + 1] * t * a);
            gd[i + 2] = cl(gd[i + 2] * (1 - a) + pd[i + 2] * t * a);
        }
        o.putImageData(G, 0, y0);
        await respiro();
    }
    return { canvas: out, E };
}

const YD = (y) => 125 + y * 7.5;
// le due bande dei numeri nella foto (righe della foto ritagliata: lo script lavora sull’originale, 230 più in basso): sopra e sotto
const NUMERI = [[326, 376], [900, 952]];

/** Un logo ritagliato sul suo contorno (i PNG hanno margini trasparenti). */
function ritaglia(im) {
    if (!im) return null;
    const w = im.naturalWidth, h = im.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y += 2) for (let i = (y * w) * 4 + 3, xx = 0; xx < w; xx += 2, i += 8) {
        if (d[i] > 24) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 <= x0 || y1 <= y0) return null;
    const o = document.createElement('canvas');
    o.width = x1 - x0 + 2; o.height = y1 - y0 + 2;
    o.getContext('2d').drawImage(c, -x0, -y0);
    return o;
}          // yard dalla goal line di sinistra → x della card

/** Il disco del Super Bowl, se manca il logo vero della stagione. */
function discoSB(p, cx, cy, R, n) {
    p.save();
    p.translate(cx, cy);
    p.beginPath(); p.arc(0, 0, R, 0, Math.PI * 2);
    p.fillStyle = 'rgba(10,22,40,0.9)'; p.fill();
    p.lineWidth = R * 0.07; p.strokeStyle = '#f4f3ee'; p.stroke();
    p.fillStyle = '#d4af37';
    p.textAlign = 'center'; p.textBaseline = 'middle';
    p.font = `${(R * 0.68).toFixed(1)}px Bevan, serif`;
    p.fillText(n, 0, R * 0.04);
    p.restore();
}

/**
 * Lo sfondo della card: il campo preparato, tagliato sul campo (0..1000 ×
 * 0..560), sotto i giocatori al posto del prato disegnato.
 *
 * È un <img> SOTTO lo SVG, non un <image> dentro: i titolari entrano con
 * un'animazione sugli elementi dello SVG, che si ridisegna a ogni
 * fotogramma — con dentro una foto da 2000 pixel era il secondo scatto
 * dell'intro. Il velo scuro invece resta nello SVG: è un rettangolo pieno.
 */
async function vestiCard(fd2, teams, year) {
    const { canvas, E } = await preparaCampo(teams, year);
    const svg = fd2.querySelector('.nfl-fd2-svg');
    const turf = svg?.querySelector('.nfl-fd2-turf');
    if (!turf || fd2.querySelector('.sbp-card-foto')) return;
    const cc = document.createElement('canvas');
    cc.width = 1000 * CK; cc.height = F.h * CK;
    cc.getContext('2d').drawImage(canvas, E.x0 * CK, E.y0 * CK);
    const blob = await new Promise(r => cc.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return;
    const img = new Image();
    img.className = 'sbp-card-foto';
    img.alt = '';
    img.src = URL.createObjectURL(blob);
    try { await img.decode(); } catch { /* si mostra comunque */ }
    const NS = 'http://www.w3.org/2000/svg';
    const dim = document.createElementNS(NS, 'rect');
    dim.setAttribute('x', '0'); dim.setAttribute('y', '0');
    dim.setAttribute('width', '1000'); dim.setAttribute('height', String(F.h));
    dim.setAttribute('class', 'sbp-card-dim');
    turf.after(dim);
    // la foto va esattamente dove lo SVG disegna il prato
    const allinea = () => {
        const a = fd2.getBoundingClientRect(), r = turf.getBoundingClientRect();
        if (!r.width) return;
        img.style.cssText = `left:${(r.left - a.left).toFixed(2)}px;top:${(r.top - a.top).toFixed(2)}px;width:${r.width.toFixed(2)}px;height:${r.height.toFixed(2)}px`;
    };
    fd2.prepend(img);
    fd2.classList.add('sbp-foto');
    allinea();
    new ResizeObserver(allinea).observe(fd2);
}

/**
 * Il campo dell'intro: tre pezzi (end zone, campo, end zone) dello stesso
 * canvas, così le end zone possono partire strette come nella foto e
 * allargarsi fino a quelle della card. I bordi sfumano nella foto dello stadio.
 */
function pezziCampo({ canvas, E }) {
    const sf = 60;
    const fc = document.createElement('canvas');
    fc.width = canvas.width; fc.height = canvas.height;
    const f = fc.getContext('2d');
    f.drawImage(canvas, 0, 0);
    f.globalCompositeOperation = 'destination-in';
    const gx = f.createLinearGradient(0, 0, fc.width, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(sf / fc.width, '#000');
    gx.addColorStop(1 - sf / fc.width, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = gx; f.fillRect(0, 0, fc.width, fc.height);
    const gy = f.createLinearGradient(0, 0, 0, fc.height);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(sf / fc.height, '#000');
    gy.addColorStop(1 - sf / fc.height, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = gy; f.fillRect(0, 0, fc.width, fc.height);

    // [da, a] in unità della card; l'origine dello stiramento: la goal line
    const tagli = [[E.x0, 125, 125], [125, 875, null], [875, E.x1, 875]];
    return tagli.map(([a, b, ox]) => {
        const cv = document.createElement('canvas');
        cv.className = 'sbp-field';
        cv.width = Math.round((b - a) * CK); cv.height = fc.height;
        cv.getContext('2d').drawImage(fc, -(a - E.x0) * CK, 0);
        posa(cv, { x: F.x + a, y: F.y + E.y0, w: b - a, h: E.y1 - E.y0 });
        cv.style.transformOrigin = `${ox == null ? (b - a) / 2 : ox - a}px ${F.h / 2 - E.y0}px`;
        cv._stira = ox != null;
        return cv;
    });
}

async function stadioFoto() {
    const im = await caricaImg(url(FOTO.stadio.src));
    if (!im) throw new Error('foto dello stadio non trovata');
    im.className = 'sbp-world';
    im.alt = '';
    return posa(im, piazza(FOTO.stadio));
}

/** Il B-2 visto dall'alto, muso in su, in metri (apertura 52,4). */
function b2Svg() {
    const half = [[0, 0], [26.2, 17.0], [26.2, 18.4], [18.8, 13.6], [12.4, 17.7], [7.6, 14.6], [0, 19.6]];
    const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    const d = 'M' + pts.map(([x, y]) => `${x},${(y - 10).toFixed(2)}`).join('L') + 'Z';
    const m = (s) => s.replace(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g, (_, x, y) => `${x},${(+y - 10).toFixed(2)}`);
    const sp = m('M0,0.8 C2.6,3 3.5,7 3.3,11 L2.5,15.6 Q0,17.2 -2.5,15.6 L-3.3,11 C-3.5,7 -2.6,3 0,0.8 Z');
    const eng = (s) => m(s) + ' ' + m(s.replace(/(-?\d+\.?\d*),/g, (_, x) => `${-x},`));
    return {
        body: `
        <defs>
            <linearGradient id="sbp-b2g" x1="-26" y1="0" x2="26" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0" stop-color="#4c5259"/><stop offset="0.5" stop-color="#5d636b"/><stop offset="1" stop-color="#727980"/>
            </linearGradient>
            <linearGradient id="sbp-b2s" x1="0" y1="-10" x2="0" y2="8" gradientUnits="userSpaceOnUse">
                <stop offset="0" stop-color="#7c838b"/><stop offset="1" stop-color="#5a6067"/>
            </linearGradient>
        </defs>
        <path d="${d}" fill="url(#sbp-b2g)" stroke="rgba(0,0,0,0.35)" stroke-width="0.12"/>
        <path d="${m('M0,0 L26.2,17.0')} ${m('M0,0 L-26.2,17.0')}" stroke="rgba(255,255,255,0.22)" stroke-width="0.18"/>
        <path d="${m('M1.2,1.6 L24.4,16.6 M-1.2,1.6 L-24.4,16.6')}" stroke="rgba(0,0,0,0.12)" stroke-width="0.08"/>
        <path d="${m('M19.4,14.8 L25.4,18.0 M13.2,16.9 L17.8,14.0 M-19.4,14.8 L-25.4,18.0 M-13.2,16.9 L-17.8,14.0')}" stroke="rgba(0,0,0,0.2)" stroke-width="0.1"/>
        <path d="${eng('M3.6,6.2 C6,5.6 9.4,6.6 9.8,9.5 L9.2,13.4 L4.4,13.8 Z')}" fill="#666c74" opacity="0.8"/>
        <path d="${eng('M4.2,6.5 L9.3,7.0 L8.9,7.6 L4.4,7.3 Z')}" fill="#33383e"/>
        <path d="${eng('M4.7,13.6 L9.0,13.2 L10.6,16.2 L6.1,16.6 Z')}" fill="#50565d"/>
        <path d="${eng('M4.9,13.9 L8.9,13.5 L9.2,14.1 L5.2,14.5 Z')}" fill="#3a3f45"/>
        <path d="${sp}" fill="url(#sbp-b2s)"/>
        <path d="${m('M-1.6,3.2 L-0.2,2.7 L-0.2,4.1 L-1.8,4.5 Z M1.6,3.2 L0.2,2.7 L0.2,4.1 L1.8,4.5 Z M-2.6,4.3 L-1.95,3.6 L-2.0,4.9 L-2.7,5.4 Z M2.6,4.3 L1.95,3.6 L2.0,4.9 L2.7,5.4 Z')}" fill="#15191e"/>`,
        shadow: `<path d="${d}"/>`,
    };
}

/**
 * Flash dei telefoni e B-2 come elementi HTML a sé: ognuno si anima con
 * transform e opacity, che il browser compone senza ridisegnare. In un unico
 * SVG grande quanto il mondo ogni flash e ogni passo del B-2 costringevano a
 * ridisegnare tutto lo strato a ogni fotogramma (gli scatti dell'intro).
 */
function fxHtml() {
    const rnd = mulberry(4242);
    let flashes = '';
    for (let i = 0; i < 110; i++) {
        const th = rnd() * Math.PI * 2, t = 0.05 + rnd() * 0.9;
        const rin = seR(th, WALL.a, WALL.b, WALL.n), rout = seR(th, BOWL.a, BOWL.b, 2);
        const r = lerp(rin, rout, t);
        const d = (4.8 + rnd() * 3.2).toFixed(1);
        flashes += `<i class="sbp-flash" style="left:${(CX + r * Math.cos(th)).toFixed(0)}px;top:${(CY + r * Math.sin(th)).toFixed(0)}px;width:${d}px;height:${d}px;animation-delay:${(rnd() * 3).toFixed(2)}s;animation-duration:${(1.4 + rnd() * 2.2).toFixed(2)}s"></i>`;
    }
    const b2 = b2Svg();
    // il B-2 si disegna già alla sua misura nel mondo (B2S): scalato a ogni
    // passo, WebKit lo ridipingeva a ogni fotogramma. L'ombra è sfumata
    // dentro lo SVG (una volta sola), non con un filtro CSS sul livello.
    const box = (cls, k, inner) => `<div class="${cls}" style="width:${(54 * k).toFixed(1)}px;height:${(22 * k).toFixed(1)}px"><svg viewBox="-27 -11 54 22" width="${(54 * k).toFixed(1)}" height="${(22 * k).toFixed(1)}" overflow="visible">${inner}</svg></div>`;
    return `
    <div class="sbp-fx">
        <div class="sbp-flashes">${flashes}</div>
        ${box('sbp-b2-shadow', B2S * 0.94, `<defs><filter id="sbp-b2blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="0.9"/></filter></defs><g fill="rgba(8,10,14,0.42)" filter="url(#sbp-b2blur)">${b2.shadow}</g>`)}
        ${box('sbp-b2', B2S, b2.body)}
    </div>`;
}

// ─── Lo spettacolo ───────────────────────────────────────────────

const oggi = () => new Date().toISOString().slice(0, 10);
const giaVisto = () => { try { return localStorage.getItem(STORE) === oggi(); } catch { return false; } };
const segnaVisto = () => { try { localStorage.setItem(STORE, oggi()); } catch { /* niente */ } };
// nel banco della home parte sempre, a ogni caricamento
const forzato = () => /[?&]pregame=1\b/.test(location.search) || /preview-home-lab\.html$/.test(location.pathname);
const ridotto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// `.hr-scena`: il reveal del logo nella copertina (hero-reveal.js) va prima
const sipariAperti = () => document.documentElement.classList.contains('sipario-su') || document.querySelector('.nr-overlay, .wr-overlay, .pf-overlay, .hr-scena.is-vista');

/**
 * Monta l'intro sulla card del Super Bowl. `teams.a` è la squadra della end
 * zone di sinistra (`data-sb-a` della card), `teams.b` quella di destra:
 * `{ key, name, logo, color }`.
 */
export function montaPregame(card, { teams, year }) {
    const body = card?.querySelector('.mc-body');
    const fd2 = card?.querySelector('.nfl-fd2');
    if (!body || !fd2 || !teams?.a || !teams?.b) return;
    body.classList.add('sbp-host');
    // il campo della card è la foto (lo stesso campo dell'intro): si prepara
    // subito, a pezzi, così all'avvio dell'intro è già pronto
    const avvia = () => vestiCard(fd2, teams, year).catch(e => console.error('Pregame:', e));
    (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(avvia, { timeout: 1500 });

    const replay = document.createElement('button');
    replay.type = 'button';
    replay.className = 'sbp-replay';
    replay.innerHTML = '<span aria-hidden="true">▶</span> Pregame';
    replay.title = 'Watch the pregame again: anthem, flyover, starting lineups';
    body.appendChild(replay);

    let inScena = false;
    const finito = () => { inScena = false; replay.hidden = false; };
    const parti = () => {
        if (inScena) return;
        inScena = true;
        replay.hidden = true;
        spettacolo({ body, fd2, teams, year }).finally(finito);
    };
    replay.addEventListener('click', parti);

    if ((giaVisto() || ridotto()) && !forzato()) return;

    /*
     * La prima volta della giornata la card si apre GIÀ sulla vista
     * dall'alto: la copertura si mette adesso, prima che la home compaia,
     * così i titolari non si vedono mai prima dell'intro. Ferma sul primo
     * fotogramma finché la card non è a schermo, poi parte. Dopo, per il
     * resto della giornata, la card si apre direttamente sui titolari.
     */
    inScena = true;
    replay.hidden = true;
    const cover = document.createElement('div');
    cover.className = 'sbp is-attesa';
    cover.setAttribute('aria-hidden', 'true');
    cover.innerHTML = '<div class="sbp-load"></div>';
    body.appendChild(cover);
    let annullata = false;
    const togli = () => {
        if (annullata) return;
        annullata = true;
        window.removeEventListener('resize', togli);
        cover.classList.add('is-out', 'is-fast');
        setTimeout(() => cover.remove(), 350);
        finito();
    };
    // finché è ferma, un ridimensionamento sposterebbe il campo sotto la
    // camera: si scopre la card e basta
    window.addEventListener('resize', togli);
    const pronta = scena({ body, fd2, teams, year, root: cover })
        .then((sc) => { if (!sc) togli(); return sc; })
        .catch((e) => { console.error('Pregame:', e); togli(); return null; });

    // parte quando la card è a schermo e non c'è un sipario sopra
    let visibile = false;
    const io = new IntersectionObserver((es) => { visibile = es.some(e => e.isIntersecting); }, { threshold: 0.5 });
    io.observe(body);
    const t0 = Date.now();
    const prova = () => {
        if (annullata) { io.disconnect(); return; }
        if (!card.isConnected || Date.now() - t0 > 120000) { io.disconnect(); togli(); return; }
        if (visibile && !document.hidden && !sipariAperti()) {
            io.disconnect();
            pronta.then((sc) => {
                if (!sc || annullata) return;
                window.removeEventListener('resize', togli);
                segnaVisto();
                sc.avvia().finally(finito);
            });
            return;
        }
        setTimeout(prova, 350);
    };
    setTimeout(prova, 300);
}

async function spettacolo(o) {
    const sc = await scena(o);
    return sc ? sc.avvia() : undefined;
}

/**
 * Prepara la scena ferma sul primo fotogramma (lo stadio dall'alto) e
 * restituisce `{ root, avvia }`, o null se non si può. Con `root` riusa una
 * copertura già messa sulla card (la prima volta della giornata).
 */
async function scena({ body, fd2, teams, year, root: cover = null }) {
    // la home si monta nascosta: si aspetta che la card abbia una misura
    for (let i = 0; i < 600 && !body.getBoundingClientRect().width; i++) {
        await new Promise(r => requestAnimationFrame(r));
        if (cover && !cover.isConnected) return null;
    }
    const scroll = body.querySelector('.mc-apfield-scroll');
    // sul telefono il campo è più largo della card: si centra, così lo zoom
    // atterra sul cuore del campo
    if (scroll && scroll.scrollWidth > scroll.clientWidth) scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;

    // misure di LAYOUT, non a schermo: al montaggio la card sta ancora
    // entrando (un leggero ingrandimento), e misurandola allora la camera
    // atterrava qualche pixel fuori dal campo vero, che poi scattava al
    // cambio. Il rapporto fra misura a schermo e misura di layout toglie
    // qualunque trasformazione degli antenati.
    const sr = body.getBoundingClientRect(), frr = fd2.getBoundingClientRect();
    const kk = body.offsetWidth ? sr.width / body.offsetWidth : 1;
    const stage = { left: 0, top: 0, width: body.offsetWidth, height: body.offsetHeight };
    const fr = { left: (frr.left - sr.left) / kk, top: (frr.top - sr.top) / kk, width: frr.width / kk, height: frr.height / kk };
    const SW = stage.width, SHh = stage.height;
    if (!SW || !SHh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const portrait = SW / SHh < 1.15;

    // la camera: all'inizio tutto lo stadio, alla fine il campo della card
    const s0 = portrait ? Math.min(SW / 1720, SHh / 2420) * 1.05 : Math.min(SW / 2450, SHh / 1720) * 1.05;
    const r0 = portrait ? 84 : -7;
    const s1 = fr.width / F.w;
    const off = { x: fr.left - stage.left, y: fr.top - stage.top };
    const c = { x: SW / 2, y: SHh / 2 };
    const P1 = { x: F.x - (off.x - c.x) / s1, y: F.y - (off.y - c.y) / s1 };

    const root = cover || document.createElement('div');
    if (!cover) { root.className = 'sbp'; root.setAttribute('aria-hidden', 'true'); }
    root.innerHTML = `
        <div class="sbp-cam" style="width:${W}px;height:${H}px"></div>
        <div class="sbp-dusk"></div>
        <div class="sbp-vig"></div>
        <div class="sbp-l3"><span class="sbp-l3-k">Super Bowl ${roman(Math.max(1, +year - 2018))} · ${esc(teams.a.name)} vs ${esc(teams.b.name)}</span><b class="sbp-l3-t">Pregame</b></div>
        <button type="button" class="sbp-skip">Skip <span aria-hidden="true">›</span></button>
        <div class="sbp-load"></div>`;
    if (!cover) body.appendChild(root);
    const cam = root.querySelector('.sbp-cam');
    const capT = root.querySelector('.sbp-l3-t');
    const dusk = root.querySelector('.sbp-dusk');
    const vig = root.querySelector('.sbp-vig');

    // ── il mondo: la foto dello stadio, e sopra quella del campo ──
    let stadio, pezzi;
    try {
        const [st, campo] = await Promise.all([stadioFoto(), preparaCampo(teams, year)]);
        stadio = st;
        pezzi = pezziCampo(campo);
    } catch (e) { console.error('Pregame:', e); if (!cover) root.remove(); return null; }
    if (!root.isConnected) return null;
    cam.append(stadio, ...pezzi);
    cam.insertAdjacentHTML('beforeend', bandieraLayer() + fxHtml());
    const turf = cam.querySelector('.sbp-turf');
    const b2 = cam.querySelector('.sbp-b2'), b2s = cam.querySelector('.sbp-b2-shadow');
    root.querySelector('.sbp-load').remove();

    // il percorso del B-2: da sud-ovest a nord-est, un po' sopra il centro
    const B0 = { x: CX - 1750, y: CY + 1300 }, B1 = { x: CX + 1550, y: CY - 1400 };
    const head = Math.atan2(B1.x - B0.x, -(B1.y - B0.y)) * 180 / Math.PI;

    const camTf = (s, r, P, jx = 0, jy = 0) =>
        `translate(${(c.x + jx).toFixed(2)}px,${(c.y + jy).toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(5)}) translate(${(-P.x).toFixed(2)}px,${(-P.y).toFixed(2)}px)`;
    const sD = s0 * 1.06, rD = r0 + (portrait ? -5 : 2.5);
    const camAt = (t) => {
        if (t < TL.zoom[0]) {
            const k = t / TL.zoom[0];
            return { s: lerp(s0, sD, k), r: lerp(r0, rD, k), P: { x: CX, y: CY } };
        }
        const e = ease(clamp01((t - TL.zoom[0]) / (TL.zoom[1] - TL.zoom[0])));
        return {
            s: Math.exp(lerp(Math.log(sD), Math.log(s1), e)),
            r: lerp(rD, 0, e),
            P: { x: lerp(CX, P1.x, e), y: lerp(CY, P1.y, e) },
        };
    };

    /*
     * Tutto il movimento è dichiarato PRIMA di partire, come animazioni WAAPI
     * di sole transform e opacity: le esegue il compositor (Core Animation
     * in WebKit), senza JavaScript e senza ridisegnare niente a ogni
     * fotogramma. Prima un requestAnimationFrame riscriveva gli stili a ogni
     * passo, e WebKit ridipingeva il B-2 e la bandiera a ogni nuova scala
     * della camera: il B-2 andava a scatti e la discesa non era fluida.
     * Le curve si campionano (camera ogni 40 ms, tremito del B-2 compreso).
     */
    const fermo = { easing: 'linear', fill: 'forwards' };
    const camFrames = [];
    const STEP = 40;
    for (let t = 0; t <= TL.end + 0.5; t += STEP) {
        const { s, r, P } = camAt(t);
        const pb = (t - TL.b2[0]) / (TL.b2[1] - TL.b2[0]);
        const rumble = pb > 0.35 && pb < 0.7 ? Math.sin((pb - 0.35) / 0.35 * Math.PI) * 1.4 : 0;
        camFrames.push({ offset: Math.min(1, t / TL.end), transform: camTf(s, r, P, rumble * Math.sin(t * 0.09), rumble * Math.cos(t * 0.11)) });
    }
    camFrames.at(-1).offset = 1;
    cam.style.transform = camFrames[0].transform;

    // il campo parte nelle proporzioni vere della foto dello stadio (end
    // zone strette, campo basso) e mentre la camera scende si allarga fino
    // a quello della card, che è la stessa immagine
    const stiraTf = (cv, e) => `scale(${cv._stira ? lerp(Q.sx, 1, e).toFixed(4) : 1},${lerp(Q.sy, 1, e).toFixed(4)})`;
    for (const cv of pezzi) cv.style.transform = stiraTf(cv, 0);

    const bpos = (k, x, y, sc) => `translate(${(x - 27 * sc).toFixed(1)}px,${(y - 11 * sc).toFixed(1)}px) rotate(${head.toFixed(2)}deg)`;

    // i livelli si preparano a scena ferma (la prima posa costa: foto e
    // canvas grandi), poi si parte
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!root.isConnected) return null;
    root.classList.add('is-pronta');

    const avvia = async () => {
    const anims = [];
    anims.push(cam.animate(camFrames, { duration: TL.end, ...fermo }));
    const NZ = 30, zoomOpt = { duration: TL.zoom[1] - TL.zoom[0], delay: TL.zoom[0], ...fermo };
    for (const cv of pezzi) {
        anims.push(cv.animate(Array.from({ length: NZ + 1 }, (_, i) => ({ offset: i / NZ, transform: stiraTf(cv, ease(i / NZ)) })), zoomOpt));
    }
    const volo = { duration: TL.b2[1] - TL.b2[0], delay: TL.b2[0], easing: 'linear', fill: 'none' };
    anims.push(b2.animate([
        { transform: bpos(0, B0.x, B0.y, B2S), opacity: 1 },
        { transform: bpos(1, B1.x, B1.y, B2S), opacity: 1 },
    ], volo));
    const sc = B2S * 0.94;
    anims.push(b2s.animate([
        { transform: bpos(0, B0.x - 430, B0.y + 430, sc), opacity: 1 },
        { transform: bpos(1, B1.x - 430, B1.y + 430, sc), opacity: 1 },
    ], volo));
    anims.push(...animaBandiera(turf));
    // a fine zoom la luce cala fin dove la tiene la card (`.sbp-card-dim`,
    // stesso colore): l'ultimo fotogramma e la card sono la stessa immagine
    const cala = { duration: 1100, delay: TL.zoom[1] - 1100, ...fermo };
    anims.push(dusk.animate([{ opacity: 0 }, { opacity: DIM }], cala));
    anims.push(vig.animate([{ opacity: 1 }, { opacity: 0 }], cala));
    try { await anims[0].ready; } catch { /* annullata */ }

    const captions = [[0, 'National Anthem'], [TL.b2[0] + 600, 'B-2 Spirit flyover'], [TL.zoom[0] + 400, 'Starting lineups']];
    let finito = false, popped = false;
    const timers = [];
    const dopo = (ms, f) => timers.push(setTimeout(() => { if (!finito && root.isConnected) f(); }, ms));

    return new Promise((resolve) => {
        const chiudi = (subito) => {
            if (finito) return;
            finito = true;
            timers.forEach(clearTimeout);
            window.removeEventListener('resize', onResize);
            if (!popped) pop(fd2);
            root.classList.add('is-out');
            if (subito) root.classList.add('is-fast');
            setTimeout(() => { anims.forEach(a => a.cancel()); root.remove(); resolve(); }, subito ? 350 : 900);
        };
        root.querySelector('.sbp-skip').addEventListener('click', () => chiudi(true));
        const onResize = () => chiudi(true);
        window.addEventListener('resize', onResize);

        root.classList.add('is-in', 'is-flash');
        // sottopancia: si riavvia con WAAPI, senza forzare un layout
        captions.forEach(([at, txt]) => dopo(at, () => {
            capT.textContent = txt;
            capT.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease', fill: 'both' });
        }));
        dopo(TL.flash[1], () => root.classList.remove('is-flash'));
        dopo(TL.pop, () => { popped = true; pop(fd2); });
        dopo(TL.out, () => root.classList.add('is-out'));
        dopo(TL.end, () => chiudi(false));
        // se la scena viene tolta da fuori (cambio pagina), si chiude
        const guarda = setInterval(() => { if (finito || !root.isConnected) { clearInterval(guarda); if (!finito) { finito = true; timers.forEach(clearTimeout); resolve(); } } }, 500);
    });
    };
    return { root, avvia };
}

/** I titolari entrano in campo uno dopo l'altro, da sinistra a destra. */
function pop(fd2) {
    const slots = [...fd2.querySelectorAll('.nfl-fd-slot')];
    const x = (g) => +(g.getAttribute('transform') || '').match(/translate\(([-\d.]+)/)?.[1] || 0;
    [...slots].sort((a, b) => x(a) - x(b)).forEach((g, i) => g.style.setProperty('--i', i));
    fd2.classList.remove('sbp-pop');
    void fd2.offsetWidth;
    fd2.classList.add('sbp-pop');
    setTimeout(() => fd2.classList.remove('sbp-pop'), 3500);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
