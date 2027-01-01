/**
 * Il pregame del Super Bowl — l'intro della card "It all comes down to one
 * night" in home, nella settimana della finale.
 *
 * Tre tempi, come in TV:
 *   1. lo stadio visto dall'alto durante l'inno, con la bandiera stesa sul
 *      campo: è quella del Game Center (bandiera-telo.js);
 *   2. il flyover del B-2 con la sua ombra sulle tribune, e la bandiera che si
 *      raccoglie verso la laterale;
 *   3. la camera scende sul campo, e le tribune, su anelli a quote diverse, si
 *      allargano in parallasse; finché il campo coincide con
 *      quello della card, che sta sotto da sempre: lì si dissolve e i titolari
 *      entrano.
 *
 * Come è fatto, e perché:
 *
 * - LO STADIO è quello 3D della finale (`stadioFinale`, gli stessi piani della
 *   card su computer: tetto che si apre e fari). Di riserva, o con
 *   `?campo=foto`, resta UNA FOTO (Rose Bowl 2024, Mark Holtzman, data dall'utente e
 *   preparata da scripts/pregame-photos.py). IL CAMPO È DISEGNATO, nello stile
 *   di quello del Game Center (field-gc-svg.js); della foto del campo restano
 *   solo i bordi, che lo raccordano allo stadio.
 * - La foto ha le proporzioni vere, la card no (end zone da 125 su 1000, 560
 *   di altezza). Mentre la camera scende si stira in altezza TUTTO il mondo,
 *   stadio compreso: stirando il solo campo lo si vedeva crescere sopra le
 *   laterali della foto.
 * - Le unità del mondo sono quelle del campo della card: 7,5 per yard, il
 *   B-2 ≈ 470.
 * - Il sole della foto viene da nord-est: l'ombra del B-2 cade a sud-ovest.
 *
 * Si vede una volta al giorno (segnalibro `topina-sb-pregame-v1`, stato di
 * chi guarda e non una cache: non passa da storage.js), si salta con un
 * tocco e si rivede col tasto "Pregame" sulla card. `?pregame=1` lo forza
 * (banco di prova). Con le animazioni ridotte non parte da solo.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { inchiostro } from './field-gc-svg.js?v=16';
import { telo } from './bandiera-telo.js?v=1';

// ─── Il mondo ────────────────────────────────────────────────────

const W = 3400, H = 3000, CX = 1700, CY = 1500;
const F = { x: 1200, y: 1220, w: 1000, h: 560 };          // il campo, come nella card
// il campo VERO nel mondo: 120 yard a 7,5 unità (le goal line cadono su
// quelle della card, 125 e 875), 53 yard e un terzo alte 400. La card è
// più alta (560): alla fine si stira tutto in verticale (vedi `Q`).
const REAL = { x0: F.x + 50, x1: F.x + 950, y0: F.y + 80, y1: F.y + 480 };
// le tribune nella foto dello stadio (per i flash dei telefoni)
const BOWL = { a: 1110, b: 790 };                          // bordo alto
const WALL = { a: 600, b: 375, n: 3 };                     // il muro a bordo campo

const STORE = 'topina-sb-pregame-v1';
const DIM = 0.26;                 // quanto la card scurisce la foto del campo (vedi .sbp-card-dim)

// i tempi, in millisecondi dall'inizio
const B2S = 470 / 52.4;            // il B-2 in unità del mondo per metro di apertura
export const TEMPI = {
    b2: [1400, 5300],
    flash: [600, 6400],
    flagOut: [4300, 7100],          // la bandiera si raccoglie: 2,8 s, come nel Game Center
    flagVia: [7000, 7600],          // e il fascio sparisce
    zoom: [6200, 10400],
    sgombra: 9700,                  // sottopancia e Skip se ne vanno prima dell'atterraggio
    end: 10440,                     // camera ferma: la copertura si toglie di netto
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
/** La discesa: cubic-bezier(.46, 0, .16, 1), parte piano e atterra lunga. */
const ease = (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let a = 0, b = 1, u = x;
    for (let i = 0; i < 24; i++) {
        const v = 3 * u * (1 - u) * (1 - u) * 0.46 + 3 * u * u * (1 - u) * 0.16 + u * u * u;
        if (v < x) a = u; else b = u;
        u = (a + b) / 2;
    }
    return 3 * u * u * (1 - u) + u * u * u;
};
/** Raggio di una superellisse nella direzione th. */
const seR = (th, a, b, n) => Math.pow(Math.pow(Math.abs(Math.cos(th) / a), n) + Math.pow(Math.abs(Math.sin(th) / b), n), -1 / n);
/** Il numero romano del Super Bowl della lega: stagione 2019 = I. */
export function roman(n) {
    const t = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = '';
    for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
    return s;
}

// ─── La bandiera ─────────────────────────────────────────────────

// da goal line a goal line e l'80% della larghezza del campo, come nel Game
// Center (BAND in gc-stadio.js); attorno il margine del telo che si gonfia
const BAND = { w: 742, h: 742 * 0.432 };
const BAND_PAD = 0.06;
function bandieraLayer() {
    const { w, h } = BAND, alt = h * (1 + 2 * BAND_PAD);
    return `<canvas class="sbp-telo" style="left:${CX - w / 2}px;top:${(CY - alt / 2).toFixed(1)}px;width:${w}px;height:${alt.toFixed(1)}px"></canvas>`;
}

// ─── Le foto ─────────────────────────────────────────────────────
//
// Lo stadio e i bordi del campo sono le foto aeree del Rose Bowl 2024 (Mark
// Holtzman), preparate da scripts/pregame-photos.py: le fasce attorno al campo
// ridotte alla sola LUCE (grigio), così il colore lo mettono le finaliste; lo
// stadio ruotato di 180 gradi.
// Le misure sono in pixel delle immagini: le linee di fondo (`ex`), le goal
// line (`goal`) e le laterali (`sy`), misurate a mano. Rifacendo le foto si
// rimisurano.

const url = (p) => new URL(p, import.meta.url).href;
const FOTO = {
    campo: {
        src: '../../images/pregame/campo.jpg', zone: '../../images/pregame/campo-zone.png',
        w: 2250, h: 1280, ex: [181.5, 2066], sy: [227, 1054], goal: [338, 1911],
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
// (`Q`): in altezza lo riapre la camera, insieme allo stadio, le sole end
// zone si allargano da sé. Alla fine è la stessa immagine, pixel per pixel.
const Q = { sy: (REAL.y1 - REAL.y0) / F.h, sx: 75 / 125 };
const CK = 2;                                     // pixel per unità
// quanto bordo c'è attorno al campo, in unità intere: i pixel combaciano
const E = { x0: -140, x1: 1140, y0: -150, y1: 710 };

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
function stendi(ctx, src, C) {
    const u = cardU(C);
    const [g0, g1] = C.goal;
    const parti = [[0, g0], [g0, g1], [g1, C.w]];
    const k = src.width / C.w;                   // `src` può essere una copia ridotta
    const y0 = (u.y(0) - E.y0) * CK, y1 = (u.y(C.h) - E.y0) * CK;
    for (const [a, b] of parti) {
        ctx.drawImage(src, a * k, 0, (b - a) * k, src.height, (u.x(a) - E.x0) * CK, y0, (u.x(b) - u.x(a)) * CK, y1 - y0);
    }
}

let pronto = null;
/**
 * Prepara il campo, una volta sola: il canvas copre `E`, in unità della card
 * (oltre il campo c'è il bordo della foto, che serve all'intro).
 */
function preparaCampo(teams, year) {
    const key = `${teams.a.key}|${teams.b.key}|${year}`;
    if (pronto?.key !== key) pronto = { key, p: costruisciCampo(teams, year) };
    return pronto.p;
}

async function costruisciCampo(teams, year) {
    const C = FOTO.campo;
    const sb = roman(Math.max(1, +year - 2018));
    const [im, zm, nfl, sbLogo] = await Promise.all([
        caricaImg(url(C.src)), caricaImg(url(C.zone)), caricaImg(url(LOGO_NFL)), caricaImg(url(LOGO_SB(sb))),
    ]).then(([a, b, c, d]) => [a, b, c, ritaglia(d)]);
    if (!im || !zm) throw new Error('foto del campo non trovata');
    try { await document.fonts.load('40px "Archivo Black"'); } catch { /* ripiego */ }
    const pal = (k) => TEAM_PALETTE[k] || TEAM_PALETTE.capi;
    const tinte = [pal(teams.a.key).identity, pal(teams.b.key).identity];

    // 1. i bordi, dalla foto: le fasce attorno al campo nei colori delle
    //    finaliste. Si vedono solo da lontano: basta metà risoluzione, un
    //    quarto dei pixel da ricolorare
    const w = C.w / 2, h = C.h / 2;
    const tela = (ww, hh) => { const c = document.createElement('canvas'); c.width = ww; c.height = hh; return c; };
    const fc = tela(w, h), fx = fc.getContext('2d', { willReadFrequently: true });
    fx.drawImage(im, 0, 0, w, h);
    const zx = tela(w, h).getContext('2d', { willReadFrequently: true });
    zx.drawImage(zm, 0, 0, w, h);
    const col = tinte.map(hex);
    const RIGHE = 80;                            // a strisce, con un respiro: niente compiti lunghi
    for (let y0 = 0; y0 < h; y0 += RIGHE) {
        const hh = Math.min(RIGHE, h - y0);
        const foto = fx.getImageData(0, y0, w, hh), d = foto.data;
        const z = zx.getImageData(0, y0, w, hh).data;
        for (let i = 0; i < d.length; i += 4) {
            const c = z[i] > 128 ? col[0] : z[i + 1] > 128 ? col[1] : null;
            if (!c) continue;
            const l = (d[i] + d[i + 1] + d[i + 2]) / 600;
            d[i] = cl(c[0] * l); d[i + 1] = cl(c[1] * l); d[i + 2] = cl(c[2] * l);
        }
        fx.putImageData(foto, 0, y0);
        await respiro();
    }
    const out = tela((E.x1 - E.x0) * CK, (E.y1 - E.y0) * CK);
    const p = out.getContext('2d');
    stendi(p, fc, C);
    await respiro();

    // 2. il campo, disegnato in unità della card
    p.setTransform(CK, 0, 0, CK, -E.x0 * CK, -E.y0 * CK);
    dipingiCampo(p, teams, tinte, { nfl, sbLogo, sb });
    return out;
}

const YD = (y) => 125 + y * 7.5;                 // yard dalla goal line di sinistra → x della card
const VY = F.h / 53.3;                           // unità per yard, in larghezza del campo
const VERNICE = '#f2efe4';                       // la stessa di field-gc-svg.js
const FACCIA = '"Archivo Black", "Inter Tight", sans-serif';

/** Un ritaglio d'erba: fili chiari e scuri, ripetibile. */
function grana() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d'), rnd = mulberry(77);
    for (let i = 0; i < 9000; i++) {
        x.fillStyle = rnd() < 0.5 ? `rgba(255,255,210,${(rnd() * 0.1).toFixed(3)})` : `rgba(0,20,0,${(rnd() * 0.16).toFixed(3)})`;
        x.fillRect(Math.floor(rnd() * 256), Math.floor(rnd() * 256), 1, 1 + Math.floor(rnd() * 4));
    }
    return c;
}

/**
 * Il campo del Game Center (field-gc-svg.js) nella geometria della card:
 * strisce da 5 yard, vernice crema, numeri e nomi in Archivo Black, end zone
 * piene nel colore della squadra col SOLO nome (niente logo, chiesto
 * dall'utente). In più lo scudo NFL a metà campo e il logo del Super Bowl
 * centrato sulle 20 (chiesto dall'utente): `SB_SET` gli tiene libero il posto.
 */
function dipingiCampo(p, teams, tinte, { nfl, sbLogo, sb }) {
    const H0 = F.h, mid = H0 / 2;
    const riga = (x, y, w, h, a) => { p.globalAlpha = a; p.fillRect(x, y, w, h); p.globalAlpha = 1; };

    for (let i = 0; i < 20; i++) {
        p.fillStyle = i % 2 ? '#35694a' : '#7fa263';
        p.fillRect(YD(i * 5), 0, 37.6, H0);
    }
    tinte.forEach((c, i) => { p.fillStyle = c; p.fillRect(i ? 875 : -12, -4, 137, H0 + 8); });   // un filo oltre la linea: nella foto lì c'era una fessura

    // righe ogni 5 yard, tacche ogni yard sulle laterali e sulle due file di hash
    p.fillStyle = VERNICE;
    for (let y = 1; y < 100; y++) {
        const x = YD(y);
        if (y % 5 === 0) { riga(x - 0.9, 0, 1.8, H0, 0.6); continue; }
        for (const yy of [2, H0 - 12, 23.58 * VY - 5, 29.72 * VY - 5]) riga(x - 0.7, yy, 1.4, 10, 0.62);
    }
    for (const x of [125, 875]) riga(x - 1.75, 0, 3.5, H0, 0.95);
    // la linea che chiude il campo
    // (3 unità dentro e 3 fuori: sul bordo della card non spunta la fascia)
    riga(-3, -3, 1006, 6, 1); riga(-3, H0 - 3, 1006, 6, 1);
    riga(-3, 3, 6, H0 - 6, 1); riga(997, 3, 6, H0 - 6, 1);

    // i numeri: due yard di altezza, a cavallo della riga; in alto capovolti,
    // la freccia verso la end zone più vicina
    p.textBaseline = 'alphabetic';
    const fs = 2 * VY / 0.716;
    for (let yd = 10; yd <= 90; yd += 10) {
        const v = String(yd <= 50 ? yd : 100 - yd);
        for (const [yc, giu] of [[H0 * 0.22, true], [H0 * 0.78, false]]) {
            p.save();
            p.translate(YD(yd), yc);
            p.globalAlpha = 0.9;
            p.font = `${fs.toFixed(1)}px ${FACCIA}`;
            const wd = p.measureText('0').width;
            if (yd !== 50) {
                const d = yd < 50 ? -1 : 1, ax = d * (3.5 + wd + 5);
                p.beginPath();
                p.moveTo(ax, -2.6); p.lineTo(ax + d * 7.5, 0); p.lineTo(ax, 2.6);
                p.fill();
            }
            if (giu) p.rotate(Math.PI);
            p.textAlign = 'right'; p.fillText(v[0], -3.5, VY);
            p.textAlign = 'left'; p.fillText(v[1], 3.5, VY);
            p.restore();
        }
    }

    // i nomi nelle end zone: le quote di `endZone` in field-gc-svg.js. Lettera
    // per lettera, perché Safari non ha letterSpacing sul canvas
    [teams.a, teams.b].forEach((team, i) => {
        const nome = [...(team.name || '').toUpperCase()];
        p.save();
        p.translate(i ? 937.5 : 62.5, mid);
        p.rotate(i ? Math.PI / 2 : -Math.PI / 2);
        p.font = `100px ${FACCIA}`;
        const em = nome.map(c => p.measureText(c).width / 100 + 0.08);
        const tot = em.reduce((a, b) => a + b, 0) - 0.08;
        const corpo = Math.min(H0 * 0.86 / tot, 125 * 0.66 / 0.716);
        p.font = `${corpo.toFixed(2)}px ${FACCIA}`;
        p.fillStyle = inchiostro(tinte[i]);
        p.textAlign = 'left';
        let x = -tot * corpo / 2;
        nome.forEach((c, j) => { p.fillText(c, x, corpo * 0.358); x += em[j] * corpo; });
        p.restore();
    });

    for (const cx of [YD(20), YD(80)]) {
        if (!sbLogo) { discoSB(p, cx, mid, 32, sb); continue; }
        const k = Math.min(84 / sbLogo.width, 92 / sbLogo.height);
        p.drawImage(sbLogo, cx - sbLogo.width * k / 2, mid - sbLogo.height * k / 2, sbLogo.width * k, sbLogo.height * k);
    }
    if (nfl) {
        const h = 112, w = h * nfl.width / nfl.height;
        p.drawImage(nfl, 500 - w / 2, mid - h / 2, w, h);
    } else discoSB(p, 500, mid, 50, sb);

    // l'erba passa anche sopra la vernice: dipinta, non appoggiata
    p.save();
    p.beginPath(); p.rect(0, 0, 1000, H0); p.clip();
    p.scale(0.5, 0.5);
    p.fillStyle = p.createPattern(grana(), 'repeat');
    p.fillRect(0, 0, 2000, H0 * 2);
    p.restore();
    // la luce: più chiara da nord-est, dove nella foto c'è il sole
    const g = p.createLinearGradient(1000, 0, 0, H0);
    g.addColorStop(0, 'rgba(255,244,205,0.12)'); g.addColorStop(0.45, 'rgba(255,244,205,0)'); g.addColorStop(1, 'rgba(0,14,10,0.2)');
    p.fillStyle = g;
    p.fillRect(0, 0, 1000, H0);
}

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
}

/** Il disco del Super Bowl, se manca il logo vero della stagione. */
function discoSB(p, cx, cy, R, n) {
    p.save();
    p.translate(cx, cy);
    p.beginPath(); p.arc(0, 0, R, 0, Math.PI * 2);
    p.fillStyle = 'rgba(10,22,40,0.9)'; p.fill();
    p.lineWidth = R * 0.07; p.strokeStyle = '#f4f3ee'; p.stroke();
    p.fillStyle = '#d4af37';
    p.textAlign = 'center'; p.textBaseline = 'middle';
    p.font = `${(R * 0.68).toFixed(1)}px ${FACCIA}`;
    p.fillText(n, 0, R * 0.04);
    p.restore();
}

/**
 * Lo sfondo della card: il campo preparato, tagliato sul campo (0..1000 ×
 * 0..560), sotto i giocatori al posto del prato disegnato.
 *
 * È lo STESSO canvas dell'intro (non una copia JPEG), su un livello suo come
 * i pezzi dell'intro: il browser lo rimpicciolisce allo stesso modo, e quando
 * la copertura si toglie non cambia niente. Sta SOTTO lo SVG, non un <image> dentro: i titolari entrano con
 * un'animazione sugli elementi dello SVG, che si ridisegna a ogni
 * fotogramma — con dentro una foto da 2000 pixel era il secondo scatto
 * dell'intro. Il velo scuro invece resta nello SVG: è un rettangolo pieno.
 */
async function vestiCard(fd2, teams, year) {
    const canvas = await preparaCampo(teams, year);
    const svg = fd2.querySelector('.nfl-fd2-svg');
    const turf = svg?.querySelector('.nfl-fd2-turf');
    if (!turf || fd2.querySelector('.sbp-card-foto')) return;
    const cc = document.createElement('canvas');
    cc.className = 'sbp-card-foto';
    cc.width = 1000 * CK; cc.height = F.h * CK;
    cc.getContext('2d').drawImage(canvas, E.x0 * CK, E.y0 * CK);
    const NS = 'http://www.w3.org/2000/svg';
    const dim = document.createElementNS(NS, 'rect');
    dim.setAttribute('x', '0'); dim.setAttribute('y', '0');
    dim.setAttribute('width', '1000'); dim.setAttribute('height', String(F.h));
    dim.setAttribute('class', 'sbp-card-dim');
    turf.after(dim);
    // la foto va esattamente dove lo SVG disegna il prato
    // e ai pixel dello schermo: su mezzo pixel il browser l'arrotonda per conto
    // suo, e al cambio con l'intro il campo si spostava di quel tanto
    const allinea = () => {
        const a = fd2.getBoundingClientRect(), r = turf.getBoundingClientRect();
        if (!r.width) return;
        const z = a.width / fd2.offsetWidth || 1, fermo = Math.abs(z - 1) < 0.002, dpr = window.devicePixelRatio || 1;
        const px = (v) => fermo ? Math.round(v * dpr) / dpr : v;
        const l = px(r.left), t = px(r.top), w = px(r.right) - l, h = px(r.bottom) - t;
        const vis = cc.style.visibility;
        cc.style.cssText = `left:${((l - a.left) / z).toFixed(4)}px;top:${((t - a.top) / z).toFixed(4)}px;width:${(w / z).toFixed(4)}px;height:${(h / z).toFixed(4)}px`;
        cc.style.visibility = vis;
    };
    fd2._allinea = allinea;
    fd2.prepend(cc);
    fd2.classList.add('sbp-foto');
    allinea();
    new ResizeObserver(allinea).observe(fd2);
}

/**
 * Il campo dell'intro: tre pezzi (end zone, campo, end zone) dello stesso
 * canvas, così le end zone possono partire strette come nella foto e
 * allargarsi fino a quelle della card. I bordi sfumano nella foto dello stadio.
 */
function pezziCampo(canvas) {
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

    // [da, a] in unità della card; l'origine dello stiramento: la goal line.
    // Il pezzo di mezzo passa 2 unità sotto gli altri due: senza, mentre la
    // camera ruota fra un pezzo e l'altro si vedeva una fessura
    const tagli = [[123, 877, null], [E.x0, 125, 125], [875, E.x1, 875]];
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

/*
 * Le tribune, in pixel della foto: l'ellisse di fuori e il bordo del campo.
 * `ref` è la luce media della folla al sole: sopra, la maglia è piena.
 */
const FOLLA = { x: 1513, y: 867, a: 977, b: 743, ia: 505, ib: [358, 318], n: 2.8, ref: 112 };   // ib: sopra, sotto

/**
 * La folla nei colori delle finaliste, ognuna dietro la sua end zone: ogni
 * spettatore (3 pixel) tiene la luce della foto e prende la maglia della sua
 * squadra; uno su sette è in bianco, qualcuno resta com'era. Scale, cemento,
 * erba e tende non si toccano. A strisce di righe, senza compiti lunghi.
 */
async function coloraFolla(x, tinte) {
    const f = FOLLA, W3 = 3;
    const x0 = f.x - f.a, y0 = f.y - f.b, w = 2 * f.a, h = 2 * f.b;
    const RIGHE = 48;
    const caso = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    for (let r = 0; r < h; r += RIGHE) {
        const hh = Math.min(RIGHE, h - r);
        const im = x.getImageData(x0, y0 + r, w, hh), d = im.data;
        for (let j = 0; j < hh; j++) {
            const dy = r + j - f.b;
            const mezza = f.a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (f.b * f.b)));
            const v = Math.abs(dy) / f.ib[dy < 0 ? 0 : 1];
            const dentro = v < 1 ? f.ia * Math.pow(1 - Math.pow(v, f.n), 1 / f.n) : -1;
            const cy = ((r + j) / W3) | 0;
            for (let i = Math.ceil(f.a - mezza); i < f.a + mezza; i++) {
                const dx = i - f.a;
                if (Math.abs(dx) < dentro) { i = Math.floor(f.a + dentro); continue; }
                const k = (j * w + i) * 4, R = d[k], G = d[k + 1], B = d[k + 2];
                if (k >= d.length) break;
                if (G > R + 10 && G > B - 6) continue;                 // erba, alberi, tende
                const l = 0.3 * R + 0.59 * G + 0.11 * B;
                if (l > 165 && Math.max(R, G, B) - Math.min(R, G, B) < 45) continue;   // cemento e scale
                const cx = (i / W3) | 0, chi = caso(cx, cy);
                if (chi > 0.93) continue;
                let t = l / f.ref;
                if (chi > 0.8) { const g = Math.min(238, l * 1.35); d[k] = g; d[k + 1] = g; d[k + 2] = g; continue; }
                // a metà campo le due tifoserie si mescolano
                const c = tinte[dx + (caso(cy, cx) - 0.5) * 260 < 0 ? 0 : 1];
                t = Math.min(1.25, t * (0.85 + chi * 0.5));
                // un quarto resta la foto: tinta piena sembrava un tappeto
                d[k] = Math.min(255, 0.76 * c[0] * t + 0.24 * R); d[k + 1] = Math.min(255, 0.76 * c[1] * t + 0.24 * G); d[k + 2] = Math.min(255, 0.76 * c[2] * t + 0.24 * B);
            }
        }
        x.putImageData(im, x0, y0 + r);
        await respiro();
    }
}

async function stadioFoto(teams) {
    const im = await caricaImg(url(FOTO.stadio.src));
    if (!im) throw new Error('foto dello stadio non trovata');
    const cv = document.createElement('canvas');
    cv.className = 'sbp-world';
    cv.width = FOTO.stadio.w; cv.height = FOTO.stadio.h;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, cv.width, cv.height);
    // la tinta chiara della squadra: quella scura, in ombra, sarebbe nera
    await coloraFolla(x, [teams.a, teams.b].map(t => hex((TEAM_PALETTE[t.key] || TEAM_PALETTE.capi).bright)));
    await respiro();
    const anelli = ANELLI.map((a) => anello(cv, a));
    // sotto gli anelli, dove la parallasse scopre il terreno, c'è il muro in
    // ombra: senza, si vedrebbe la folla due volte
    x.fillStyle = '#14181a';
    x.fill(corona(0.01, 0.97, 1), 'evenodd');
    return { terra: posa(cv, piazza(FOTO.stadio)), anelli };
}

/*
 * Lo stadio della finale, lo stesso della card su computer: i piani gia' resi di
 * sb-stadio-alto.js, messi nel mondo di questa card. IARDA = le sue unita' per iarda
 * (il telo va da goal line a goal line), qui sono 7,5. Le tele si rimpiccioliscono:
 * a misura piena erano 130 MB di memoria video, troppi per un telefono.
 */
const IARDA = 16.32, QUOTA = 3000;
async function stadioFinale(teams, year) {
    const { VISTA, TETTI, bordo, anello, pianiLontani } = await import('./sb-stadio-alto.js?v=17');
    const pa = TEAM_PALETTE[teams.a.key], pb = TEAM_PALETTE[teams.b.key], k = 7.5 / IARDA;
    const [fuori, ...sopra] = await pianiLontani(pa, pb, 'cristallo', roman(Math.max(1, +year - 2018)));
    const piu = (p, q) => {
        if (q < 1 && p.el.tagName === 'CANVAS') {
            const cv = document.createElement('canvas');
            cv.className = p.el.className; cv.style.cssText = p.el.style.cssText;
            cv.width = Math.round(p.el.width * q); cv.height = Math.round(p.el.height * q);
            cv.getContext('2d').drawImage(p.el, 0, 0, cv.width, cv.height);
            p.el.width = 0; p.el = cv;
        }
        p.el._quota = p.z / QUOTA;
        return p.el;
    };
    const scatola = (els) => {
        const d = document.createElement('div'), w = VISTA.w * k, h = VISTA.h * k;
        d.append(...els);
        return posa(d, { x: CX - w / 2, y: CY - h / 2, w, h });
    };
    const alti = [piu(anello(0, pa, pb), 0.8), ...sopra.map(p => piu(p, 0.6))];
    return {
        terra: scatola([piu(fuori, 0.6), piu(bordo(pa, pb), 0.6)]), sopra: [scatola(alti)], anelli: alti,
        prologo: TETTI.cristallo.prologo, scorrono: sopra.flatMap(p => p.scorrono || []), girano: sopra.flatMap(p => p.girano || []),
        vista: { w: 13200 * k, h: 7800 * k },         // quanto copre la foto del fuori
    };
}

/*
 * Le tribune a gradoni: da dove comincia ogni anello (0 = bordo del campo,
 * 1 = bordo alto) e la sua quota. Una cosa più vicina alla camera cresce più
 * in fretta mentre si scende: `quota` dice di quanto (vedi `anelloK`).
 */
const ANELLI = [{ q: 0, quota: 0.12 }, { q: 0.3, quota: 0.28 }, { q: 0.55, quota: 0.44 }, { q: 0.78, quota: 0.6 }];
const ANELLO_PX = 0.8;                        // gli anelli escono presto: bastano meno pixel

/** La corona fra due altezze della tribuna (0..1), in pixel della foto × k. */
function corona(q0, q1, k) {
    const f = FOLLA, p = new Path2D();
    for (const q of [q0, q1]) {
        for (let i = 0; i < 180; i++) {
            const th = i / 90 * Math.PI;
            const r = seR(th, lerp(f.ia, f.a, q), lerp(f.ib[Math.sin(th) < 0 ? 0 : 1], f.b, q), lerp(f.n, 2, q));
            p[i ? 'lineTo' : 'moveTo']((f.x + r * Math.cos(th)) * k, (f.y + r * Math.sin(th)) * k);
        }
        p.closePath();
    }
    return p;
}

/** Un anello di tribuna su un canvas suo: da `q` fino al bordo alto (il resto lo copre l'anello sopra). */
function anello(foto, { q, quota }) {
    const f = FOLLA, m = 8, k = ANELLO_PX;
    const R = { x: f.x - f.a - m, y: f.y - f.b - m, w: 2 * (f.a + m), h: 2 * (f.b + m) };
    const cv = document.createElement('canvas');
    cv.className = 'sbp-anello';
    cv.width = Math.round(R.w * k); cv.height = Math.round(R.h * k);
    const x = cv.getContext('2d');
    x.translate(-R.x * k, -R.y * k);
    x.fill(corona(q, 1, k), 'evenodd');
    x.globalCompositeOperation = 'source-in';
    x.drawImage(foto, 0, 0, foto.width * k, foto.height * k);
    // il parapetto: un filo di luce sul bordo verso il campo, l'ombra dietro
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fill(corona(q, q + 0.035, k), 'evenodd');
    x.fillStyle = `rgba(235,232,222,${q ? 0.26 : 0.6})`; x.fill(corona(q, q + 0.008, k), 'evenodd');
    const st = piazza(FOTO.stadio), kx = st.w / FOTO.stadio.w, ky = st.h / FOTO.stadio.h;
    const p = { x: st.x + R.x * kx, y: st.y + R.y * ky, w: R.w * kx, h: R.h * ky };
    posa(cv, p);
    cv.style.transformOrigin = `${(CX - p.x).toFixed(1)}px ${(CY - p.y).toFixed(1)}px`;
    cv._quota = quota;
    return cv;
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
 * Flash dei telefoni (pochi e svelti: ognuno è un livello) e B-2 come elementi HTML a sé: ognuno si anima con
 * transform e opacity, che il browser compone senza ridisegnare. In un unico
 * SVG grande quanto il mondo ogni flash e ogni passo del B-2 costringevano a
 * ridisegnare tutto lo strato a ogni fotogramma (gli scatti dell'intro).
 */
function fxHtml() {
    const rnd = mulberry(4242);
    let flashes = '';
    for (let i = 0; i < 40; i++) {
        const th = rnd() * Math.PI * 2, t = 0.05 + rnd() * 0.9;
        const rin = seR(th, WALL.a, WALL.b, WALL.n), rout = seR(th, BOWL.a, BOWL.b, 2);
        const r = lerp(rin, rout, t);
        const d = (4.8 + rnd() * 3.2).toFixed(1);
        flashes += `<i class="sbp-flash" style="left:${(CX + r * Math.cos(th)).toFixed(0)}px;top:${(CY + r * Math.sin(th)).toFixed(0)}px;width:${d}px;height:${d}px;animation-delay:${(rnd() * 2).toFixed(2)}s;animation-duration:${(0.8 + rnd() * 1.2).toFixed(2)}s"></i>`;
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

/** Il B-2 e la sua ombra a misura 1 (54 x 22), per il pregame nello stadio 3D (sb-pregame-3d.js). */
export function b2Html() {
    const b2 = b2Svg(), box = (cls, dentro) => `<div class="${cls}"><svg viewBox="-27 -11 54 22" width="54" height="22" overflow="visible">${dentro}</svg></div>`;
    return box('sbp-b2-shadow', `<g fill="rgba(8,10,14,0.42)">${b2.shadow}</g>`) + box('sbp-b2', b2.body);
}

// ─── Lo spettacolo ───────────────────────────────────────────────

const oggi = () => new Date().toISOString().slice(0, 10);
export const giaVisto = () => { try { return localStorage.getItem(STORE) === oggi(); } catch { return false; } };
export const segnaVisto = () => { try { localStorage.setItem(STORE, oggi()); } catch { /* niente */ } };
// nel banco della home parte sempre, a ogni caricamento
export const forzato = () => /[?&]pregame=1\b/.test(location.search) || /preview-home-lab\.html$/.test(location.pathname);
export const ridotto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// `.hr-scena`: il reveal del logo nella copertina (hero-reveal.js) va prima
export const sipariAperti = () => document.documentElement.classList.contains('sipario-su') || document.querySelector('.nr-overlay, .wr-overlay, .pf-overlay, .hr-scena.is-vista');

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
    const portrait = SW / SHh < 1.15;

    // la camera: all'inizio tutto lo stadio, alla fine il campo della card
    const r0 = portrait ? 84 : -7;
    const largo = portrait ? Math.min(SW / 1720, SHh / 2420) * 1.05 : Math.min(SW / 2450, SHh / 1720) * 1.05;
    // mai così larga da scoprire i bordi della foto, inclinazione compresa
    const ra = Math.abs(r0) * Math.PI / 180;
    const copre = (st) => Math.max(1.06 * (SW * Math.cos(ra) + SHh * Math.sin(ra)) / st.w, 1.06 * (SW * Math.sin(ra) + SHh * Math.cos(ra)) / st.h);
    let s1 = fr.width / F.w;
    const off = { x: fr.left - stage.left, y: fr.top - stage.top };
    const c = { x: SW / 2, y: SHh / 2 };
    // alla fine il mondo è stirato in altezza di 1/Q.sy: il centro del campo
    // va sul centro di quello della card
    let P1 = { x: CX - (off.x + fr.width / 2 - c.x) / s1, y: CY - (off.y + fr.height / 2 - c.y) * Q.sy / s1 };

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
        // la foto resta di riserva (`?campo=foto` la forza)
        const suo = /[?&]campo=foto\b/.test(location.search) ? stadioFoto(teams)
            : stadioFinale(teams, year).catch(e => { console.error('Stadio della finale:', e); return stadioFoto(teams); });
        const [st, campo] = await Promise.all([suo, preparaCampo(teams, year)]);
        stadio = st;
        pezzi = pezziCampo(campo);
    } catch (e) { console.error('Pregame:', e); if (!cover) root.remove(); return null; }
    if (!root.isConnected) return null;
    const s0 = stadio.vista ? copre(stadio.vista) : Math.max(largo, copre(piazza(FOTO.stadio)));
    // col tetto chiuso si comincia dall'apertura: tutto il resto slitta di P
    const P = stadio.prologo || 0;
    const TL = Object.fromEntries(Object.entries(TEMPI).map(([k, v]) => [k, Array.isArray(v) ? v.map(t => t + P) : v + P]));
    cam.append(stadio.terra, ...pezzi);
    cam.insertAdjacentHTML('beforeend', bandieraLayer());
    cam.append(...(stadio.sopra || stadio.anelli));
    cam.insertAdjacentHTML('beforeend', fxHtml());
    const bandiera = cam.querySelector('.sbp-telo');
    telo(bandiera, { rapporto: BAND.h / BAND.w, larghezza: 1400, amp: 0.026, ombra: true, attesa: true });
    const b2 = cam.querySelector('.sbp-b2'), b2s = cam.querySelector('.sbp-b2-shadow');
    root.querySelector('.sbp-load').remove();

    // il percorso del B-2: da sud-ovest a nord-est, un po' sopra il centro
    const B0 = { x: CX - 1750, y: CY + 1300 }, B1 = { x: CX + 1550, y: CY - 1400 };
    const head = Math.atan2(B1.x - B0.x, -(B1.y - B0.y)) * 180 / Math.PI;

    const camTf = ({ s, r, P, k, jx, jy }) =>
        `translate(${(c.x + jx).toFixed(3)}px,${(c.y + jy).toFixed(3)}px) rotate(${r.toFixed(4)}deg) scale(${s.toFixed(6)},${(s * k).toFixed(6)}) translate(${(-P.x).toFixed(3)}px,${(-P.y).toFixed(3)}px)`;
    // lo scossone quando il B-2 è sopra: più frequenze insieme, sale e si spegne
    const scossa = (t) => {
        const p = (t - TL.b2[0]) / (TL.b2[1] - TL.b2[0]);
        if (p <= 0.28 || p >= 0.85) return [0, 0, 0];
        const u = (p - 0.28) / 0.57, f = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 2) * Math.min(1, SW / 700 + 0.3);
        const w = t * 0.0628;                     // 10 Hz
        return [
            f * (3.4 * Math.sin(w) + 1.8 * Math.sin(w * 1.63 + 1)),
            f * (3.0 * Math.sin(w * 1.21 + 2) + 1.7 * Math.sin(w * 0.71)),
            f * 0.14 * Math.sin(w * 0.83 + 0.5),
        ];
    };
    /*
     * La camera scivola sempre (`lento`) e la discesa le si somma da velocità
     * zero: prima la deriva finiva di colpo dove cominciava lo zoom, e si
     * vedeva un arresto. Scende dritta: inclinarla come un drone è stato
     * provato e scartato dall'utente.
     */
    const camAt = (t) => {
        const lento = t / TL.zoom[0];
        const e = ease((t - TL.zoom[0]) / (TL.zoom[1] - TL.zoom[0]));
        const [jx, jy, jr] = scossa(t);
        return {
            s: Math.exp(lerp(Math.log(s0) + 0.06 * lento, Math.log(s1), e)),
            r: lerp(r0 + (portrait ? -5 : 2.5) * lento, 0, e) + jr,
            P: { x: lerp(CX, P1.x, e), y: lerp(CY, P1.y, e) },
            k: lerp(1, 1 / Q.sy, e),
            jx, jy,
        };
    };
    // quanto è più grande del terreno un anello a quota h, con la camera a scala
    // s: la prospettiva vera, uguale a 1 alla partenza (dov'è la foto)
    // nello stadio della finale i piani hanno gia' la loro misura vera
    const anelloK = (h, s) => (stadio.vista ? 1 : 1 - h * s0 / s1) / (1 - h * s / s1);

    /*
     * Tutto il movimento è dichiarato PRIMA di partire, come animazioni WAAPI
     * di sole transform e opacity: le esegue il compositor (Core Animation
     * in WebKit), senza JavaScript e senza ridisegnare niente a ogni
     * fotogramma. Prima un requestAnimationFrame riscriveva gli stili a ogni
     * passo, e WebKit ridipingeva il B-2 e la bandiera a ogni nuova scala
     * della camera: il B-2 andava a scatti e la discesa non era fluida. Fa eccezione
     * la bandiera, un canvas WebGL che cambia solo i suoi pixel.
     * La curva della camera si campiona ogni 32 ms, ogni 8 durante lo scossone:
     * a 40 ms ne prendeva tre punti per giro, e si vedeva come uno scatto.
     */
    const fermo = { easing: 'linear', fill: 'forwards' };
    cam.style.transform = camTf(camAt(0));
    if (stadio.vista) for (const el of stadio.anelli) el.style.transform = `scale(${anelloK(el._quota, s0).toFixed(5)})`;

    // il campo parte nelle proporzioni vere della foto dello stadio; in altezza
    // lo riapre la camera (`k`), le end zone si allargano fino a quelle della card
    const stiraTf = (cv, e) => `scale(${cv._stira ? lerp(Q.sx, 1, e).toFixed(4) : 1},${Q.sy.toFixed(4)})`;
    for (const cv of pezzi) cv.style.transform = stiraTf(cv, 0);

    const bpos = (k, x, y, sc) => `translate(${(x - 27 * sc).toFixed(1)}px,${(y - 11 * sc).toFixed(1)}px) rotate(${head.toFixed(2)}deg)`;

    // i livelli si preparano a scena ferma (la prima posa costa: foto e
    // canvas grandi), poi si parte
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!root.isConnected) return null;
    root.classList.add('is-pronta');

    const avvia = async () => {
    // la card puo' essere ancora in entrata, un filo piu' piccola: misurata allora,
    // la copertura restava stretta e ai bordi spuntava il campo di sotto
    for (let i = 0; i < 90 && body.offsetWidth && Math.abs(body.getBoundingClientRect().width / body.offsetWidth - 1) > 0.0005; i++) {
        await new Promise(r => requestAnimationFrame(r));
    }
    const anims = [];
    // si atterra sul campo della card com'è ADESSO (al montaggio stava ancora
    // entrando), già allineato ai pixel dello schermo
    fd2._allinea?.();
    const foto = fd2.querySelector('.sbp-card-foto');
    if (foto) {
        // anche la copertura su un pixel intero: il browser la arrotonda, e il
        // campo dentro si sposterebbe con lei
        const r0 = body.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
        const su = (v) => (Math.round(v * dpr) / dpr - v).toFixed(4);
        root.style.left = `${su(r0.left)}px`; root.style.top = `${su(r0.top)}px`;
        root.style.right = 'auto'; root.style.bottom = 'auto';
        root.style.width = `${Math.round(r0.right * dpr) / dpr - Math.round(r0.left * dpr) / dpr}px`;
        root.style.height = `${Math.round(r0.bottom * dpr) / dpr - Math.round(r0.top * dpr) / dpr}px`;
        const a = root.getBoundingClientRect(), b = foto.getBoundingClientRect(), z = r0.width / SW || 1;
        s1 = b.width / z / F.w;
        P1 = { x: CX - ((b.left + b.width / 2 - a.left) / z - c.x) / s1, y: CY - ((b.top + b.height / 2 - a.top) / z - c.y) * Q.sy / s1 };
    }
    const camFrames = [], anelliFrames = stadio.anelli.map(() => []);
    for (let t = 0, i = 0; t < TL.zoom[1]; i++) {
        const cm = camAt(t), offset = t / TL.end;
        camFrames.push({ offset, transform: camTf(cm) });
        stadio.anelli.forEach((el, j) => anelliFrames[j].push({ offset, transform: `scale(${anelloK(el._quota, cm.s).toFixed(5)})` }));
        t += t >= TL.b2[0] && t < TL.b2[1] ? 8 : 32;
    }
    const arrivo = camTf(camAt(TL.zoom[1]));
    camFrames.push({ offset: TL.zoom[1] / TL.end, transform: arrivo }, { offset: 1, transform: arrivo });
    anims.push(cam.animate(camFrames, { duration: TL.end, ...fermo }));
    stadio.anelli.forEach((el, j) => {
        anelliFrames[j].push({ offset: 1, transform: `scale(${anelloK(el._quota, s1).toFixed(5)})` });
        anims.push(el.animate(anelliFrames[j], { duration: TL.end, ...fermo }));
    });
    // il tetto che si apre e i fari che girano, come su computer
    const apre = Array.from({ length: 41 }, (_, i) => { const x = i / 40; return x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2; });
    (stadio.scorrono || []).forEach(({ el, di }) => anims.push(el.animate(apre.map(v => ({ transform: `translateX(${(di * v).toFixed(3)}%)` })), { duration: P - 500, delay: 700, fill: 'both' })));
    (stadio.girano || []).forEach(({ el, da, a, ms }) => anims.push(el.animate([{ transform: `rotate(${da}deg)` }, { transform: `rotate(${a}deg)` }], { duration: ms, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' })));
    const NZ = 30, zoomOpt = { duration: TL.zoom[1] - TL.zoom[0], delay: TL.zoom[0], ...fermo };
    for (const cv of pezzi.filter(z => z._stira)) {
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
    anims.push(bandiera.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TL.flagVia[1] - TL.flagVia[0], delay: TL.flagVia[0], easing: 'ease', fill: 'forwards' }));
    // a fine zoom la luce cala fin dove la tiene la card (`.sbp-card-dim`,
    // stesso colore): l'ultimo fotogramma e la card sono la stessa immagine
    const cala = { duration: 2200, delay: TL.zoom[1] - 2300, ...fermo, easing: 'ease-in-out' };
    anims.push(dusk.animate([{ opacity: 0 }, { opacity: DIM }], cala));
    anims.push(vig.animate([{ opacity: 1 }, { opacity: 0 }], cala));
    try { await anims[0].ready; } catch { /* annullata */ }

    const captions = [...(P ? [[0, 'Roof opening']] : []), [P, 'National Anthem'], [TL.b2[0] + 600, 'B-2 Spirit flyover'], [TL.zoom[0] + 900, 'Starting lineups']];
    let finito = false;
    const timers = [];
    const dopo = (ms, f) => timers.push(setTimeout(() => { if (!finito && root.isConnected) f(); }, ms));

    /*
     * Atterrata la camera non si scambia niente: il campo che si è visto
     * scendere passa SOTTO i titolari, nello stesso punto e con le stesse
     * trasformazioni, e fa da fondo alla card al posto del canvas di
     * `vestiCard`. Con due elementi diversi, anche identici, il browser li
     * campiona su pixel diversi e il campo dava un colpetto. Al primo
     * ridimensionamento torna quello della card (`_allinea`).
     */
    const posaCampo = () => {
        if (!foto?.isConnected) return;
        const a = root.getBoundingClientRect(), b = fd2.getBoundingClientRect(), z = b.width / fd2.offsetWidth || 1;
        const fondo = document.createElement('div');
        fondo.className = 'sbp-fondo';
        fondo.style.cssText = `left:${((a.left - b.left) / z).toFixed(4)}px;top:${((a.top - b.top) / z).toFixed(4)}px;width:${root.style.width};height:${root.style.height}`;
        const cam2 = cam.cloneNode(false);
        cam2.style.transform = arrivo;
        for (const cv of pezzi) cv.style.transform = stiraTf(cv, 1);
        cam2.append(...pezzi);
        fondo.append(cam2);
        fd2._togliFondo?.();
        foto.after(fondo);
        foto.style.visibility = 'hidden';
        const larga = fd2.offsetWidth;
        const ro = new ResizeObserver(() => { if (fd2.offsetWidth !== larga) fd2._togliFondo?.(); });
        ro.observe(fd2);
        fd2._togliFondo = () => { ro.disconnect(); fondo.remove(); foto.style.visibility = ''; fd2._togliFondo = null; };
    };

    return new Promise((resolve) => {
        const chiudi = (subito) => {
            if (finito) return;
            finito = true;
            timers.forEach(clearTimeout);
            window.removeEventListener('resize', onResize);
            // il campo dell'intro resta e diventa il fondo della card
            if (!subito) posaCampo();
            const via = () => { anims.forEach(a => a.cancel()); root.remove(); resolve(); };
            pop(fd2);
            // atterrata, la scena è già il campo della card: si toglie di netto,
            // nello stesso fotogramma in cui partono i titolari. Una dissolvenza
            // fra due immagini uguali si vedrebbe. Solo lo Skip sfuma
            if (!subito) { root.remove(); via(); return; }
            root.classList.add('is-out', 'is-fast');
            setTimeout(via, 350);
        };
        root.querySelector('.sbp-skip').addEventListener('click', () => chiudi(true));
        const onResize = () => chiudi(true);
        window.addEventListener('resize', onResize);

        root.classList.add('is-in');
        if (!stadio.vista) root.classList.add('is-flash');       // sotto il tetto i flash non si vedono
        bandiera._parti?.();
        dopo(TL.flagOut[0], () => bandiera._raccogli?.(TL.flagOut[1] - TL.flagOut[0]));
        dopo(TL.flagVia[1] + 50, () => bandiera.remove());      // libera il contesto WebGL
        // sottopancia: si riavvia con WAAPI, senza forzare un layout
        captions.forEach(([at, txt]) => dopo(at, () => {
            capT.textContent = txt;
            capT.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease', fill: 'both' });
        }));
        dopo(TL.flash[1], () => root.classList.remove('is-flash'));
        dopo(TL.sgombra, () => root.classList.add('is-sgombra'));
        // la fine la dice la camera, non un timer: mai prima che sia ferma
        anims[0].finished.then(() => chiudi(false), () => {});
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
