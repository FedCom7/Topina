/**
 * Logo del Super Bowl, famiglia "moderna" — l'idea dei loghi NFL dal LVI in poi
 * e del PNG fatto a mano della VII: stesso impianto ogni anno, cambia la città.
 *
 * È il logo che usa il sito: copertina della home, pagina squadra, teca, campo
 * del Game Center, magazine. Fa eccezione il campo del Pregame, che carica
 * `Superbowl-logo/superbowl_{n}_logo.png`: cambiando un disegno (o arrivando
 * un'edizione nuova) il PNG va riesportato, 640×640 con la tela intera. I, II
 * e VII sono fatti a mano e non si riesportano. Banco: preview-sb-logo.html.
 *
 * Com'è fatto, da dietro in avanti:
 *   1. il FIANCO delle lettere, che guarda verso il trofeo;
 *   2. la CORNICE d'acciaio smussata: un quadrilatero per lato, più chiaro o
 *      più scuro secondo dove guarda (la luce viene da in alto a sinistra);
 *   3. un FILETTO nel colore dell'anno;
 *   4. il PAESAGGIO, ritagliato dentro le lettere;
 *   5. il Lombardi (fotografia) e la targa incisa.
 *
 * Le lettere e la scritta della targa sono poligoni e tratti, non testo: niente
 * webfont da aspettare e niente larghezze da misurare. Le lettere sono alte
 * uguali in tutte le edizioni; con i numeri lunghi si stringono soltanto.
 *
 * Il paesaggio sa dove sono le lettere (`spots`, `arms`): le palme e i fari
 * si posano dove c'è una lettera a mostrarli, non a distanze fisse che
 * finivano nei vuoti. Tutto è deterministico: niente Math.random.
 */

import { toRoman, splitRoman, sbEdition, sbYear } from './sb-logo-svg.js?v=15';

const CX = 300, TOP = 210, BASE = 452, ALT = BASE - TOP;
const LOGO_TOP = 40, BAR_H = 72, HALF_MAX = 270;
const FOTO = 'Superbowl-logo/lombardi.webp';

const r1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mix(a, b, k) {
    const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const A = n(a), B = n(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

/* ── I colori ────────────────────────────────────────────────────────
   cielo (tre tinte dall'alto), tre piani del paesaggio dal lontano al vicino,
   luce (sole, finestre, neve), segno (il monumento), filo (il filetto) e
   fianco (lo spessore delle lettere, sempre scuro e di tinta opposta). */
export const COLOR_KEYS = ['alto', 'medio', 'basso', 'lontano', 'mezzo', 'vicino', 'luce', 'segno', 'filo', 'fianco'];
const pal = (...c) => Object.fromEntries(COLOR_KEYS.map((k, i) => [k, c[i]]));
export const PALETTES = {
    tramonto: pal('#b81d3f', '#f0592b', '#ffc24a', '#e8743a', '#a8253a', '#6d1535', '#ffe39a', '#7a1738', '#ffb13c', '#0d4a72'),
    ghiaccio: pal('#2d6a9f', '#8cc3e6', '#eaf6fd', '#9cc0da', '#4f83ad', '#1d466d', '#ffffff', '#1d466d', '#bfe4fa', '#123a5e'),
    notte: pal('#0b1140', '#3a3596', '#e5649a', '#5b4fb0', '#262a78', '#0c0f36', '#ffd36b', '#ffd36b', '#6fb4ff', '#3a1f6e'),
    brace: pal('#16305e', '#d2382f', '#ffb347', '#c24a3c', '#6b2140', '#2a1230', '#ffe1a0', '#2a1230', '#ff7a4a', '#123a66'),
    bosco: pal('#0f4a3a', '#3f9a57', '#f3cf4e', '#5aa65c', '#1f6a3f', '#0c3a2a', '#fff0a8', '#0c3a2a', '#f7c93e', '#0b3328'),
    pioggia: pal('#17364f', '#2f8292', '#b8e06a', '#4a9d9c', '#1f5a72', '#0e2f49', '#e8ffd0', '#0e2f49', '#8fe06a', '#10324a'),
    imbrunire: pal('#3b1d6b', '#d8456a', '#ffb65c', '#b24a7a', '#6a2a6e', '#2b1550', '#ffe2a6', '#ff5a36', '#ff9a5c', '#14497a'),
    fiume: pal('#1c4f9c', '#63a6de', '#ffe0b0', '#7fa9cf', '#3a6fa8', '#17396b', '#ffffff', '#f4f8fb', '#ffc873', '#17396b'),
    deserto: pal('#1f7f97', '#f3a64a', '#f9dc9a', '#e07b3a', '#b03f22', '#641d1c', '#fff0c2', '#1d5a50', '#35c0c0', '#0f4c5c'),
    mare: pal('#f0672f', '#ffb44a', '#ffe9a8', '#2bb5b5', '#14839c', '#0b3f6b', '#fff5d6', '#0b3f6b', '#ffcf5a', '#0b3f6b'),
    neon: pal('#2a0e5e', '#b0208f', '#ff6a5f', '#7a2aa0', '#4a1680', '#1a0838', '#ffe14a', '#3fe0e8', '#3fe0e8', '#3a0f6e'),
    texas: pal('#0c2a66', '#2f63b8', '#e8eef6', '#6d8fc8', '#b3263a', '#7a1526', '#ffffff', '#ffffff', '#e23b44', '#0b2148'),
    capitale: pal('#142d66', '#8f3563', '#ffc7a0', '#9a5a86', '#43407f', '#161f4c', '#ffe9c9', '#fdf3e4', '#e8485a', '#142d66'),
    autunno: pal('#7a1f2b', '#e2702a', '#ffd166', '#dd8f38', '#9a4a20', '#4f2016', '#fff0b0', '#4f2016', '#ffc24a', '#26493a'),
    carnevale: pal('#3a1470', '#8a35b0', '#f5c33b', '#5f2f95', '#1f7a55', '#1c0a40', '#ffe37a', '#ffd84d', '#3fc47c', '#1d5a41'),
    laguna: pal('#0b7ea6', '#4fcfc4', '#ffe59a', '#25a7a5', '#0f7a92', '#0a3f5e', '#ffffff', '#ff6f61', '#ff8a70', '#0a3f5e'),
    oro: pal('#8a5a12', '#e0ae3e', '#fff2c0', '#d9a43c', '#a8741e', '#6b440c', '#fffbe6', '#6b440c', '#ffe08a', '#4a2f0a'),
};
export const PALETTE_LIST = Object.keys(PALETTES);

/* ── Le edizioni: [città, colori, paesaggio] ─────────────────────────
   Una riga a testa. Per ritoccare una sola tinta si aggiunge in fondo un
   oggetto: 7: ['Miami', 'tramonto', 'palme', { filo: '#ffd000' }]. */
export const EDITIONS = {
    1: ['Los Angeles', 'mare', 'palme'], 2: ['Denver', 'ghiaccio', 'vette'],
    3: ['New York', 'notte', 'grattacieli'], 4: ['Chicago', 'brace', 'grattacieli'],
    5: ['Green Bay', 'bosco', 'pini'], 6: ['Seattle', 'pioggia', 'torre'],
    7: ['Miami', 'tramonto', 'palme'], 8: ['San Francisco', 'imbrunire', 'ponte'],
    9: ['St. Louis', 'fiume', 'arco'], 10: ['Phoenix', 'deserto', 'cactus'],
    11: ['San Diego', 'mare', 'onde'], 12: ['Boston', 'capitale', 'faro'],
    13: ['Dallas', 'texas', 'sfera'], 14: ['Las Vegas', 'neon', 'insegne'],
    15: ['Washington', 'capitale', 'cupola'], 16: ['Buffalo', 'ghiaccio', 'neve'],
    17: ['Kansas City', 'autunno', 'silos'], 18: ['Baltimore', 'brace', 'porto'],
    19: ['New Orleans', 'carnevale', 'insegne'], 20: ['Minneapolis', 'ghiaccio', 'pini'],
    21: ['Houston', 'texas', 'grattacieli'], 22: ['Atlanta', 'bosco', 'grattacieli'],
    23: ['Detroit', 'fiume', 'ponte'], 24: ['Pittsburgh', 'oro', 'ponte'],
    25: ['Philadelphia', 'capitale', 'cupola'], 26: ['Nashville', 'neon', 'grattacieli'],
    27: ['Salt Lake City', 'ghiaccio', 'vette'], 28: ['Portland', 'bosco', 'pini'],
    29: ['Honolulu', 'laguna', 'onde'], 30: ['Tampa', 'tramonto', 'palme'],
    31: ['Cleveland', 'brace', 'porto'], 32: ['Indianapolis', 'autunno', 'silos'],
    33: ['Charlotte', 'laguna', 'grattacieli'], 34: ['Jacksonville', 'mare', 'faro'],
    35: ['Cincinnati', 'autunno', 'ponte'], 36: ['Tucson', 'deserto', 'cactus'],
    37: ['Anchorage', 'ghiaccio', 'vette'], 38: ['Austin', 'tramonto', 'grattacieli'],
    39: ['Memphis', 'imbrunire', 'ponte'], 40: ['Milwaukee', 'fiume', 'porto'],
    41: ['Sacramento', 'bosco', 'silos'], 42: ['Albuquerque', 'deserto', 'mesa'],
    43: ['Charleston', 'laguna', 'faro'], 44: ['Boise', 'autunno', 'vette'],
    45: ['Louisville', 'brace', 'ponte'], 46: ['Providence', 'pioggia', 'faro'],
    47: ['Omaha', 'autunno', 'silos'], 48: ['Reno', 'neon', 'mesa'],
    49: ['Norfolk', 'mare', 'porto'], 50: ['Los Angeles', 'oro', 'palme'],
};

/** I dati di un'edizione, con gli scarti di chi chiama. */
export function modernTheme(edition, over = {}) {
    const [city, colori, scena, ritocchi] = EDITIONS[edition] || ['', 'tramonto', 'palme'];
    const c = over.colori || colori;
    return { city, scena, ...PALETTES[c], ...(over.colori ? {} : ritocchi), ...over, colori: c };
}

/* ── Le lettere ──────────────────────────────────────────────────────
   Poligoni in senso orario, y da 0 (alto) a 1 (base), x in frazioni
   dell'altezza. `solo` è la lettera da sola: più larga, col trofeo DAVANTI. */
const V = (w, s, b) => {
    const dx = (w - b) / 2, t = (w / 2 - s) / dx;
    return { w, p: [[0, 0], [s, 0], [w / 2, t], [w - s, 0], [w, 0], [(w + b) / 2, 1], [(w - b) / 2, 1]] };
};
const X = (w, s) => {
    const l = (w - s) / 2, t = (w / 2 - s) / (w - s);
    return { w, p: [[0, 0], [s, 0], [w / 2, t], [w - s, 0], [w, 0], [w - l, .5], [w, 1], [w - s, 1], [w / 2, 1 - t], [s, 1], [0, 1], [l, .5]] };
};
const L = (w, s, f) => ({ w, p: [[0, 0], [s, 0], [s, 1 - f], [w, 1 - f], [w, 1], [0, 1]] });
const I = (w) => ({ w, p: [[0, 0], [w, 0], [w, 1], [0, 1]] });
const GLYPH = { I: I(.35), V: V(1.08, .35, .38), X: X(1.08, .37), L: L(.64, .35, .24) };
const SOLO = {
    V: V(1.75, .5, .7), X: X(1.75, .56),
    // l'asta sale oltre le altre lettere: il trofeo sta in piedi sul piede
    L: { w: 1.03, p: [[0, -.13], [.41, -.13], [.41, .76], [1.03, .76], [1.03, 1], [0, 1]] },
};
/* Quanto sta lontana dal centro del trofeo la lettera che gli è accanto: le
   diagonali si infilano dietro al gambo, le aste dritte restano fuori. */
const VICINO = { I: 60, V: 26, X: 34, L: 52 };

/* Dove si vede qualcosa dentro una lettera, in frazioni della sua larghezza.
   spots: posti con la terra sotto [x, larghezza, altezza utile];
   arms: posti in alto [x, y, x del piede del tronco]. */
const POSTI = {
    I: { spots: [[.5, 1, 1]], arms: [[.5, .27, .5]] },
    V: { spots: [[.5, .36, .5]], arms: [[.23, .24, .44], [.77, .24, .56]] },
    X: { spots: [[.2, .34, .3], [.8, .34, .3]], arms: [[.27, .17, .8], [.73, .17, .2]] },
    L: { spots: [[.27, .54, 1], [.78, .42, .22]], arms: [[.27, .22, .27]] },
};
const POSTI_SOLO = {
    V: POSTI.V, X: POSTI.X, L: { spots: [[.2, .38, 1]], arms: [[.2, .16, .18]] },
};

function componi(roman) {
    const out = [];
    const posa = (c, x, k, dir, solo) => {
        const g = solo ? SOLO[c] : GLYPH[c], w = g.w * ALT * k;
        const P = (solo ? POSTI_SOLO : POSTI)[c];
        out.push({
            c, x, w, dir,
            p: g.p.map(([a, b]) => [x + a * ALT * k, TOP + b * ALT]),
            spots: P.spots.map(([a, b, h]) => ({ x: x + a * w, w: b * w, h: h * ALT })),
            arms: P.arms.map(([a, y, f]) => ({ x: x + a * w, y: TOP + y * ALT, f: x + f * w, w: Math.min(w, ALT * .36 * (solo ? 1.3 : k)) })),
        });
        return w;
    };

    // la I è il Lombardi da solo, come nel PNG del 2019
    if (roman === 'I') return { lettere: [], k: 1, half: 0, tx: CX };
    if (roman.length === 1) {
        const w = SOLO[roman].w * ALT;
        posa(roman, CX - w / 2, 1, 1, true);
        // la L tiene il trofeo in piedi sulla sua base, a destra dell'asta
        return { lettere: out, k: 1, half: w / 2, tx: roman === 'L' ? CX + w * .11 : CX };
    }

    const [a, b] = splitRoman(roman);
    const stretto = roman.length >= 5 ? .8 : 1;
    const gl = VICINO[a.at(-1)] * stretto, gr = VICINO[b[0]] * stretto;
    const largo = (s, k, sp) => [...s].reduce((t, c) => t + GLYPH[c].w * ALT * k, 0) + sp * (s.length - 1);
    let k = 1.12, sp, wl, wr;
    for (; k > .2; k -= .01) {
        sp = clamp(20 * k, 9, 20);
        wl = largo(a, k, sp); wr = largo(b, k, sp);
        if (wl + wr + gl + gr <= HALF_MAX * 2) break;
    }
    const half = (wl + wr + gl + gr) / 2, tx = CX - half + wl + gl;
    let x = CX - half;
    for (const c of a) x += posa(c, x, k, 1) + sp;
    x = tx + gr;
    for (const c of b) x += posa(c, x, k, -1) + sp;
    return { lettere: out, k, half, tx };
}

/** Rientra un poligono orario di `d`, con gli angoli a spigolo. */
function rientra(p, d) {
    const n = p.length;
    const lati = p.map((a, i) => {
        const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        return { o: [a[0] - u[1] * d, a[1] + u[0] * d], u };
    });
    return p.map((_, i) => {
        const A = lati[(i + n - 1) % n], B = lati[i];
        const det = A.u[0] * B.u[1] - A.u[1] * B.u[0];
        if (Math.abs(det) < 1e-6) return B.o;
        const t = ((B.o[0] - A.o[0]) * B.u[1] - (B.o[1] - A.o[1]) * B.u[0]) / det;
        return [A.o[0] + A.u[0] * t, A.o[1] + A.u[1] * t];
    });
}

/* La luce su un lato: 1 guarda la luce, -1 le dà le spalle. */
function luceDi(a, b) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return ((b[1] - a[1]) * -.55 + (b[0] - a[0]) * .83) / l;
}
const acciaio = (d) => d >= 0 ? mix('#b4c0ca', '#ffffff', d) : mix('#b4c0ca', '#5d6b78', -d);

function fianco(L, t, prof) {
    const v = [prof * L.dir, 3];
    const lontano = L.p.map(([x, y]) => [x + v[0], Math.min(BASE, y + v[1])]);
    const facce = L.p.map((a, i) => {
        const j = (i + 1) % L.p.length, b = L.p[j];
        const c = mix(t.fianco, '#ffffff', .12 + .16 * luceDi(a, b));
        return `<polygon points="${pt([a, b, lontano[j], lontano[i]])}" fill="${c}"/>`;
    }).join('');
    const bordo = `<polygon points="${pt(lontano)}" fill="${t.fianco}" stroke="#a9b6c1" stroke-width="2.6" stroke-linejoin="round"/>`;
    return bordo + `<polygon points="${pt(L.p)}" fill="none" stroke="#8c99a5" stroke-width="1.6" stroke-linejoin="round"/>` + facce;
}

function cornice(p, q) {
    return p.map((a, i) => {
        const j = (i + 1) % p.length, c = acciaio(luceDi(a, p[j]));
        return `<polygon points="${pt([a, p[j], q[j], q[i]])}" fill="${c}" stroke="${c}" stroke-width=".5"/>`;
    }).join('');
}

/* ── Il paesaggio: i pezzi ───────────────────────────────────────── */
const caso = (seme) => { let s = seme * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
const ell = (x, y, a, b, f, o = 1) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(a)}" ry="${r1(b)}" fill="${f}" opacity="${o}"/>`;
const box = (x, y, w, h, f, o = 1) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${f}" opacity="${o}"/>`;
const via = (d, f, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`;
const tratto = (d, c, w, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${r1(w)}" stroke-linecap="round" opacity="${o}"/>`;

function sole(x, y, r, t) {
    return ell(x, y, r * 2.1, r * 2.1, t.luce, .16) + ell(x, y, r * 1.5, r * 1.5, t.luce, .24) + ell(x, y, r, r, t.luce, .95);
}
/* I raggi dal piede del trofeo: tengono insieme lettere lontane fra loro. */
function raggi(c, colore, o) {
    let d = '';
    for (let i = 0; i < 12; i++) {
        const a = Math.PI * (1 + (i + .15) / 12), b = Math.PI * (1 + (i + .62) / 12);
        d += `M${r1(c.tx)} ${BASE} L${r1(c.tx + Math.cos(a) * 640)} ${r1(BASE + Math.sin(a) * 640)} L${r1(c.tx + Math.cos(b) * 640)} ${r1(BASE + Math.sin(b) * 640)} Z `;
    }
    return via(d, colore, o);
}
/* Un profilo d'onda pieno fino in fondo. */
function onda(y, amp, passo, fase, f, o = 1) {
    let d = `M-20 ${BASE + 4} V${r1(y)}`;
    for (let x = -20 - fase; x < 620; x += passo) d += ` Q${r1(x + passo * .3)} ${r1(y - amp * 1.8)} ${r1(x + passo * .62)} ${r1(y)} T${r1(x + passo)} ${r1(y)}`;
    return via(d + ` V${BASE + 4} Z`, f, o);
}
function colline(rnd, y, amp, f, o = 1) {
    let d = `M-20 ${BASE + 4} V${y}`;
    for (let x = -20; x < 640; x += 110) d += ` Q${x + 55} ${r1(y - amp * (.7 + rnd()))} ${x + 110} ${r1(y)}`;
    return via(d + ` V${BASE + 4} Z`, f, o);
}
/* Montagne a due facce, una in luce e una in ombra, con la neve in cima. */
function montagna(x, h, w, chiaro, scuro, neve) {
    const y = BASE - h, m = x + w * .1;
    const s = h * .36;
    return via(`M${r1(x - w)} ${BASE} L${r1(x - w * .42)} ${r1(BASE - h * .5)} L${r1(x)} ${r1(y)} L${m} ${BASE} Z`, chiaro)
        + via(`M${r1(x)} ${r1(y)} L${r1(x + w * .36)} ${r1(BASE - h * .58)} L${r1(x + w)} ${BASE} H${r1(m)} Z`, scuro)
        + (neve ? via(`M${r1(x)} ${r1(y)} L${r1(x - w * .3)} ${r1(y + s)} L${r1(x - w * .15)} ${r1(y + s * .78)} L${r1(x - w * .05)} ${r1(y + s * 1.25)} L${r1(x + w * .05)} ${r1(y + s * .8)} L${r1(x + w * .15)} ${r1(y + s * 1.1)} L${r1(x + w * .26)} ${r1(y + s)} Z`, neve)
            + via(`M${r1(x)} ${r1(y)} L${r1(x + w * .03)} ${r1(y + s * .9)} L${r1(x + w * .15)} ${r1(y + s * 1.1)} L${r1(x + w * .26)} ${r1(y + s)} Z`, scuro, .28) : '');
}
function palazzi(rnd, min, max, f, luci) {
    let out = '', fin = '';
    for (let x = -6; x < 606;) {
        const w = 17 + rnd() * 17, h = min + rnd() * (max - min), y = BASE - h, tipo = Math.floor(rnd() * 5);
        out += `M${r1(x)} ${BASE} V${r1(y)} `;
        if (tipo === 0) out += `L${r1(x + w / 2)} ${r1(y - 20)} L${r1(x + w)} ${r1(y)} `;
        else if (tipo === 1) out += `h${r1(w * .25)} v-10 h${r1(w * .2)} v-22 h2.5 v22 h${r1(w * .3 - 2.5)} v10 H${r1(x + w)} `;
        else if (tipo === 2) out += `L${r1(x + w)} ${r1(y - 13)} `;
        else out += `H${r1(x + w)} `;
        out += `V${BASE} Z `;
        if (luci) for (let r = y + 8; r < BASE - 8; r += 11) for (let q = x + 4.5; q < x + w - 5; q += 7) if (rnd() > .5) fin += `M${r1(q)} ${r1(r)}h3.4v5h-3.4z`;
        x += w + (luci ? 1.5 : 0);
    }
    return via(out, f) + (fin ? via(fin, luci, .85) : '');
}
/* La palma: fronde dentate, tronco curvo che scende dentro la lettera. */
function palma(x, y, r, piede, c) {
    const fr = [[-172, 1.12], [-146, 1.2], [-116, 1], [-80, .92], [-48, 1.08], [-20, 1.2], [4, 1.08], [40, .8], [140, .8]];
    let d = '';
    for (const [g, k] of fr) {
        const a = g * Math.PI / 180, l = r * k;
        const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l * .62 + l * .4;
        const mx = x + Math.cos(a) * l * .62, my = y + Math.sin(a) * l * .8 - l * .2;
        d += `M${r1(x)} ${r1(y)} Q${r1(mx)} ${r1(my)} ${r1(ex)} ${r1(ey)} `;
        for (let i = 7; i >= 1; i--) {          // il bordo sotto è a denti
            const u = i / 8, v = 1 - u, lungo = r * .3 * Math.sin(Math.PI * (.18 + u * .72));
            const px = v * v * x + 2 * u * v * mx + u * u * ex, py = v * v * y + 2 * u * v * my + u * u * ey;
            d += `L${r1(px + (ex - x) * .09)} ${r1(py + lungo)} L${r1(px)} ${r1(py + r * .06)} `;
        }
        d += 'Z ';
    }
    const w = r * .055, qy = (y + BASE) / 2;
    return via(d + `M${r1(x - w)} ${r1(y)} Q${r1(x + (piede - x) * .22 - w)} ${r1(qy)} ${r1(piede - w * 2)} ${BASE + 2} h${r1(w * 4)} Q${r1(x + (piede - x) * .22 + w * 1.6)} ${r1(qy)} ${r1(x + w)} ${r1(y)} Z`, c);
}
function pino(x, h, c, neve) {
    const w = h * .3, y = BASE - h;
    let d = '', n = '';
    for (let i = 0; i < 4; i++) {
        const a = y + h * (.02 + i * .2), b = a + h * .3, q = w * (.4 + i * .22);
        d += `M${r1(x)} ${r1(a)} L${r1(x + q)} ${r1(b)} L${r1(x)} ${r1(b - h * .05)} L${r1(x - q)} ${r1(b)} Z `;
        if (neve) n += `M${r1(x)} ${r1(a)} L${r1(x + q * .5)} ${r1(a + h * .13)} L${r1(x)} ${r1(a + h * .1)} L${r1(x - q * .6)} ${r1(a + h * .16)} Z `;
    }
    return via(d + `M${r1(x - w * .1)} ${r1(BASE - h * .16)} h${r1(w * .2)} V${BASE} h-${r1(w * .2)} Z`, c) + (neve ? via(n, neve, .9) : '');
}
function saguaro(x, h, c, luce) {
    const w = clamp(h * .13, 7, 19), y = BASE - h;
    const corpo = `M${r1(x)} ${BASE + 6} V${r1(y + w / 2)}`;
    const bracci = `M${r1(x)} ${r1(y + h * .62)} H${r1(x - w * 1.45)} V${r1(y + h * .3)} M${r1(x)} ${r1(y + h * .5)} H${r1(x + w * 1.45)} V${r1(y + h * .2)}`;
    return `<g stroke-linejoin="round">${tratto(corpo, c, w)}${tratto(bracci, c, w * .72)}</g>`
        + tratto(`M${r1(x - w * .22)} ${BASE} V${r1(y + w / 2)}`, luce, w * .14, .5);
}
const mesa = (x, w, h, c, ombra) => via(`M${r1(x - w)} ${BASE} L${r1(x - w * .72)} ${r1(BASE - h * .5)} L${r1(x - w * .6)} ${r1(BASE - h)} H${r1(x + w * .6)} L${r1(x + w * .72)} ${r1(BASE - h * .5)} L${r1(x + w)} ${BASE} Z`, c)
    + via(`M${r1(x + w * .2)} ${r1(BASE - h)} H${r1(x + w * .6)} L${r1(x + w * .72)} ${r1(BASE - h * .5)} L${r1(x + w)} ${BASE} H${r1(x + w * .3)} Z`, ombra, .55)
    + box(x - w * .64, BASE - h * .82, w * 1.28, h * .07, ombra, .5);
function acqua(t) {
    return onda(BASE - 40, 4, 62, 0, t.lontano) + onda(BASE - 27, 5, 54, 20, t.mezzo) + onda(BASE - 12, 4, 48, 8, t.vicino)
        + tratto(`M-10 ${BASE - 33} H610`, t.luce, 1.6, .45);
}

/* ── I paesaggi interi ───────────────────────────────────────────────
   `c` è la composizione: c.spots e c.arms sono i posti di tutte le lettere,
   da sinistra a destra. */
const alti = (c) => c.spots.filter((s) => s.h > ALT * .45);
const posti = (c) => alti(c).length ? alti(c) : c.spots;
/* Il posto migliore per un monumento unico: il più alto, e a parità quello
   più lontano dal trofeo. Fari, torri e cupole in fila uguali sembrano timbri. */
const unico = (c) => [...posti(c)].sort((a, b) => Math.min(b.h, 150) - Math.min(a.h, 150) || Math.abs(b.x - c.tx) - Math.abs(a.x - c.tx))[0];
const inAlto = (c, i) => c.arms[((i % c.arms.length) + c.arms.length) % c.arms.length];

/* Il posto in alto più lontano dal monumento: lì va il sole. */
const lontano = (c) => { const m = unico(c).x; return c.arms.reduce((a, b) => Math.abs(b.x - m) > Math.abs(a.x - m) ? b : a); };

const SCENE = {
    palme(t, c, rnd) {
        const bassi = c.spots.filter((s) => s.h > ALT * .4 || c.solo);
        return raggi(c, t.luce, .1) + sole(inAlto(c, -1).x, BASE - 78, 34, t)
            + colline(rnd, BASE - 26, 22, t.lontano, .8) + onda(BASE - 16, 4, 58, 10, t.mezzo, .75)
            + bassi.map((s, i) => palma(s.x + (i % 2 ? -1 : 1) * s.w * .2, BASE - Math.min(100, s.h * .45), clamp(s.w * .4, 12, 26), s.x + (i % 2 ? -1 : 1) * s.w * .3, t.mezzo)).join('')
            + c.arms.map((a) => palma(a.x, a.y, clamp(a.w * .56, 14, 48), a.f, t.vicino)).join('');
    },
    vette(t, c, rnd) {
        let out = raggi(c, '#ffffff', .12);
        for (let x = -20, i = 0; x < 640; x += 74, i++) out += montagna(x, 118 + rnd() * 52, 82, t.lontano, mix(t.lontano, t.mezzo, .5), mix(t.luce, t.lontano, .15));
        out += c.spots.map((s) => montagna(s.x - s.w * .06, Math.min(s.h * .66, 150), clamp(s.w * .95, 44, 92), mix(t.mezzo, t.luce, .18), t.vicino, t.luce)).join('');
        for (let x = -10; x < 620; x += 15) out += pino(x + rnd() * 6, 24 + rnd() * 22, t.vicino);
        return out;
    },
    grattacieli(t, c, rnd) {
        const l = inAlto(c, -1);
        return raggi(c, t.luce, .09) + sole(l.x, l.y + 26, clamp(l.w * .24, 9, 20), t)
            + palazzi(rnd, 90, 158, t.lontano) + palazzi(rnd, 58, 128, t.mezzo, t.luce) + palazzi(rnd, 22, 62, t.vicino, t.luce);
    },
    pini(t, c, rnd) {
        const neve = t.colori === 'ghiaccio' ? t.luce : '';
        let out = raggi(c, t.luce, .13) + sole(inAlto(c, 0).x, inAlto(c, 0).y + 40, clamp(inAlto(c, 0).w * .24, 9, 20), t) + colline(rnd, BASE - 90, 40, t.lontano);
        for (let x = -6; x < 620; x += 25) out += pino(x + rnd() * 8, 96 + rnd() * 52, mix(t.lontano, t.mezzo, .6), neve);
        for (let x = 4; x < 620; x += 34) out += pino(x + rnd() * 10, 58 + rnd() * 46, t.vicino, neve);
        return out + onda(BASE - 9, 3, 60, 0, neve || t.vicino);
    },
    torre(t, c, rnd) {
        const torre = (s) => {
            const h = Math.min(s.h * .84, 205), w = clamp(s.w * .4, 11, 34), x = s.x, y = BASE - h, d = y + h * .24;
            return via(`M${r1(x - w * .62)} ${BASE} Q${r1(x - w * .05)} ${r1(BASE - h * .45)} ${r1(x - w * .34)} ${r1(d)} H${r1(x + w * .34)} Q${r1(x + w * .05)} ${r1(BASE - h * .45)} ${r1(x + w * .62)} ${BASE} h-${r1(w * .3)} L${r1(x)} ${r1(BASE - h * .4)} L${r1(x - w * .32)} ${BASE} Z`, t.segno)
                + via(`M${r1(x - w)} ${r1(d - 3)} L${r1(x - w * .5)} ${r1(d - 13)} H${r1(x + w * .5)} L${r1(x + w)} ${r1(d - 3)} L${r1(x + w * .45)} ${r1(d + 8)} H${r1(x - w * .45)} Z`, t.segno)
                + box(x - w * .86, d - 5, w * 1.72, 2.6, t.luce) + via(`M${r1(x - w * .22)} ${r1(d - 12)} L${r1(x - 1)} ${r1(y)} h2 L${r1(x + w * .22)} ${r1(d - 12)} Z`, t.segno);
        };
        return raggi(c, t.luce, .12) + sole(lontano(c).x, lontano(c).y + 12, clamp(lontano(c).w * .24, 8, 20), t) + montagna(c.tx + 120, 150, 150, t.lontano, mix(t.lontano, t.mezzo, .4), t.luce) + montagna(c.tx - 170, 128, 140, t.lontano, mix(t.lontano, t.mezzo, .4), t.luce)
            + palazzi(rnd, 26, 74, t.mezzo, t.luce) + torre(unico(c)) + acqua(t);
    },
    ponte(t, c, rnd) {
        /* Un pilone solo, e il ponte finisce dietro al trofeo: dall'altra parte
           restano la città e il sole. */
        const m = unico(c), verso = m.x > c.tx ? 1 : -1;
        const p = [{ x: m.x, y: BASE - Math.min(m.h * .78, 185), w: clamp(m.w * .3, 10, 25) }];
        const deck = BASE - 54, nodi = [{ x: p[0].x - 170, y: deck - 8 }, ...p, { x: p.at(-1).x + 170, y: deck - 8 }];
        let cavi = '', tiranti = '';
        for (let i = 0; i < nodi.length - 1; i++) {
            const a = nodi[i], b = nodi[i + 1], q = deck * 2 - (a.y + b.y) / 2 - 12;
            cavi += `M${r1(a.x)} ${r1(a.y)} Q${r1((a.x + b.x) / 2)} ${r1(q)} ${r1(b.x)} ${r1(b.y)} `;
            const n = Math.round(Math.abs(b.x - a.x) / 9);
            for (let j = 1; j < n; j++) {
                const u = j / n, y = (1 - u) ** 2 * a.y + 2 * u * (1 - u) * q + u * u * b.y;
                if (y < deck) tiranti += `M${r1(a.x + (b.x - a.x) * u)} ${r1(y)} V${deck} `;
            }
        }
        const pilone = ({ x, y, w }) => box(x - w, y, w * .5, BASE - y, t.segno) + box(x + w * .5, y, w * .5, BASE - y, t.segno)
            + [0, .22, .46].map((k) => box(x - w, y + (deck - y) * k + 3, w * 2, 6.5, t.segno)).join('')
            + box(x - w, y, w * .16, BASE - y, '#ffffff', .3) + box(x + w * .5, y, w * .16, BASE - y, '#ffffff', .3);
        return raggi(c, t.luce, .1) + sole(lontano(c).x, lontano(c).y + 18, clamp(lontano(c).w * .26, 9, 22), t)
            + colline(rnd, BASE - 62, 40, t.lontano) + palazzi(rnd, 40, 80, t.mezzo, t.luce) + acqua(t)
            // una maschera e non un <svg> annidato: il CSS del sito mette overflow visibile agli svg
            + `<clipPath id="${c.id}-p"><rect x="${r1(verso > 0 ? c.tx : c.tx - 600)}" y="0" width="600" height="600"/></clipPath><g clip-path="url(#${c.id}-p)">`
            + tratto(tiranti, t.segno, 1.3, .85) + tratto(cavi, t.segno, 4) + box(-10, deck, 620, 8, t.segno) + box(-10, deck, 620, 2, '#ffffff', .35)
            + p.map(pilone).join('') + '</g>';
    },
    arco(t, c, rnd) {
        const arco = (s) => {
            const h = Math.min(s.h * .8, 190), w = s.w * .4, y = BASE - h;
            const o = `M${r1(s.x - w)} ${BASE - 12} C${r1(s.x - w * .8)} ${r1(y - h * .32)} ${r1(s.x + w * .8)} ${r1(y - h * .32)} ${r1(s.x + w)} ${BASE - 12}`;
            return tratto(o, t.fianco, clamp(s.w * .13, 6, 12)) + tratto(o, t.segno, clamp(s.w * .1, 4, 9)) + tratto(o, t.lontano, 1.4, .9);
        };
        return raggi(c, '#ffffff', .15) + sole(lontano(c).x, lontano(c).y + 12, clamp(lontano(c).w * .24, 8, 20), t) + palazzi(rnd, 40, 104, t.lontano) + palazzi(rnd, 26, 66, t.mezzo, t.luce) + acqua(t) + arco(unico(c));
    },
    cactus(t, c, rnd) {
        return raggi(c, t.luce, .26) + sole(inAlto(c, 0).x, inAlto(c, 0).y + 22, clamp(inAlto(c, 0).w * .24, 9, 24), t)
            + mesa(70, 90, 112, t.lontano, t.mezzo) + mesa(300, 110, 96, t.lontano, t.mezzo) + mesa(520, 96, 120, t.lontano, t.mezzo)
            + colline(rnd, BASE - 36, 34, t.mezzo) + colline(rnd, BASE - 12, 18, t.vicino)
            + c.spots.map((s) => saguaro(s.x, clamp(s.h * .6, 50, 142), t.segno, t.luce)).join('');
    },
    mesa(t, c, rnd) {
        return raggi(c, t.luce, .22) + sole(inAlto(c, -1).x, inAlto(c, -1).y + 14, clamp(inAlto(c, -1).w * .26, 9, 24), t)
            + mesa(180, 90, 104, t.lontano, t.mezzo) + mesa(410, 100, 118, t.lontano, t.mezzo)
            + c.spots.map((s) => mesa(s.x, clamp(s.w * .62, 26, 60), Math.min(s.h * .62, 148), mix(t.lontano, t.mezzo, .75), t.vicino)).join('')
            + colline(rnd, BASE - 20, 26, t.vicino);
    },
    onde(t, c) {
        /* Creste grandi che si rincorrono, col bordo di schiuma. */
        const l = inAlto(c, -1);
        let out = raggi(c, t.luce, .2) + sole(l.x, l.y + 22, clamp(l.w * .3, 11, 30), t);
        [[128, 26, 118, 30, t.lontano], [92, 22, 104, 74, mix(t.lontano, t.mezzo, .6)], [60, 18, 92, 16, t.mezzo], [30, 13, 80, 52, t.vicino]].forEach(([h, a, p, f, col]) => {
            out += onda(BASE - h - 5, a, p, f, t.luce) + onda(BASE - h, a, p, f, col) + onda(BASE - h + 13, a, p, f, t.luce, .22) + onda(BASE - h + 16, a, p, f, col);
        });
        return out;
    },
    faro(t, c, rnd) {
        const faro = (s) => {
            const h = Math.min(s.h * .8, 185), w = clamp(s.w * .25, 8, 21), x = s.x, y = BASE - h, g = y + h * .2, hh = BASE - g;
            const lato = (k) => w * (.62 + .38 * k);
            let fasce = '';
            for (let i = 0; i < 6; i += 2) {
                const a = i / 6, b = (i + 1) / 6;
                fasce += via(`M${r1(x - lato(a))} ${r1(g + hh * a)} H${r1(x + lato(a))} L${r1(x + lato(b))} ${r1(g + hh * b)} H${r1(x - lato(b))} Z`, t.filo);
            }
            return via(`M${r1(x)} ${r1(g - 11)} L-60 ${r1(g - 62)} V${r1(g + 12)} Z M${r1(x)} ${r1(g - 11)} L660 ${r1(g - 62)} V${r1(g + 12)} Z`, t.luce, .22)
                + via(`M${r1(x - lato(0))} ${r1(g)} H${r1(x + lato(0))} L${r1(x + w)} ${BASE} H${r1(x - w)} Z`, '#f7f4ec') + fasce
                + via(`M${r1(x + lato(0) * .25)} ${r1(g)} H${r1(x + lato(0))} L${r1(x + w)} ${BASE} H${r1(x + w * .25)} Z`, t.vicino, .28)
                + box(x - w * .86, g - 3, w * 1.72, 5, t.vicino) + box(x - w * .42, g - 19, w * .84, 16, t.luce) + via(`M${r1(x - w * .6)} ${r1(g - 18)} L${r1(x)} ${r1(g - 33)} L${r1(x + w * .6)} ${r1(g - 18)} Z`, t.vicino);
        };
        return raggi(c, t.luce, .1) + sole(lontano(c).x, lontano(c).y + 12, clamp(lontano(c).w * .24, 8, 20), t) + colline(rnd, BASE - 58, 36, t.lontano, .8) + faro(unico(c)) + colline(rnd, BASE - 26, 22, t.vicino) + onda(BASE - 16, 6, 56, 12, t.luce) + onda(BASE - 12, 6, 56, 12, t.mezzo);
    },
    sfera(t, c, rnd) {
        /* La torre con la sfera di Dallas, sopra i palazzi. */
        const m = unico(c), h = Math.min(m.h * .76, 178), y = BASE - h, r = clamp(m.w * .27, 9, 23), x = m.x;
        let luci = '';
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < 6) luci += ell(x + i * r * .36, y + j * r * .36, r * .07, r * .07, t.filo);
        return raggi(c, t.luce, .14) + sole(lontano(c).x, lontano(c).y + 14, clamp(lontano(c).w * .24, 8, 20), t)
            + palazzi(rnd, 70, 130, t.lontano) + box(x - r * .5, y, r * .24, h, t.segno) + box(x - r * .12, y, r * .24, h, t.segno) + box(x + r * .26, y, r * .24, h, t.segno)
            + ell(x, y, r, r, t.segno) + luci + palazzi(rnd, 40, 84, t.mezzo, t.luce) + palazzi(rnd, 16, 44, t.vicino, t.luce);
    },
    insegne(t, c, rnd) {
        /* Neon: archi concentrici davanti ai palazzi accesi. */
        const arco = (x, h, r) => [1, .74, .48].map((k, i) => { const y = BASE - h; return tratto(`M${r1(x - r * k)} ${BASE} V${r1(y + r)} A${r1(r * k)} ${r1(r * k)} 0 0 1 ${r1(x + r * k)} ${r1(y + r)} V${BASE}`, [t.segno, t.luce, t.basso][i], clamp(r * .15, 2, 4.4)); }).join('');
        const l = lontano(c);
        return raggi(c, t.luce, .15) + sole(l.x, l.y + 14, clamp(l.w * .24, 8, 20), t) + palazzi(rnd, 76, 142, t.lontano) + palazzi(rnd, 40, 104, t.mezzo, t.luce)
            + arco(unico(c).x, Math.min(unico(c).h * .56, 128), clamp(unico(c).w * .32, 9, 27));
    },
    cupola(t, c, rnd) {
        const cup = (s) => {
            const w = clamp(s.w * .4, 15, 34), x = s.x, h = Math.min(s.h * .66, 150), b = BASE - h * .3, r = w * .62;
            const o = mix(t.segno, t.mezzo, .45);
            let col = '';
            for (let i = 0; i < 6; i++) col += box(x - w + 3 + i * (w * 2 - 6) / 5.6, b + 7, w * .13, BASE - b, o);
            return box(x - w * 1.2, b, w * 2.4, BASE - b, t.segno) + col + box(x - w * 1.25, b - 3, w * 2.5, 6, t.segno)
                + box(x - r, b - h * .24, r * 2, h * .24, t.segno) + Array.from({ length: 4 }, (_, i) => box(x - r + 4 + i * (r * 2 - 5) / 4, b - h * .2, r * .2, h * .17, o)).join('')
                + via(`M${r1(x - r)} ${r1(b - h * .24)} C${r1(x - r)} ${r1(b - h * .58)} ${r1(x + r)} ${r1(b - h * .58)} ${r1(x + r)} ${r1(b - h * .24)} Z`, t.segno)
                + via(`M${r1(x + r * .15)} ${r1(b - h * .24)} C${r1(x + r * .3)} ${r1(b - h * .5)} ${r1(x + r * .2)} ${r1(b - h * .5)} ${r1(x)} ${r1(b - h * .496)} C${r1(x + r * .6)} ${r1(b - h * .5)} ${r1(x + r)} ${r1(b - h * .4)} ${r1(x + r)} ${r1(b - h * .24)} Z`, o, .7)
                + box(x - r * .16, b - h * .58, r * .32, h * .1, t.segno) + box(x - 1.2, b - h * .7, 2.4, h * .13, t.segno);
        };
        return raggi(c, t.luce, .14) + sole(lontano(c).x, lontano(c).y + 14, clamp(lontano(c).w * .24, 8, 20), t)
            + colline(rnd, BASE - 50, 34, t.lontano) + colline(rnd, BASE - 26, 30, t.mezzo) + cup(unico(c)) + colline(rnd, BASE - 6, 16, t.vicino);
    },
    neve(t, c, rnd) {
        let out = raggi(c, '#ffffff', .1) + sole(lontano(c).x, lontano(c).y + 14, clamp(lontano(c).w * .24, 8, 20), t) + palazzi(rnd, 48, 112, t.lontano) + palazzi(rnd, 30, 78, t.mezzo, '#ffe7a3');
        for (let i = 0; i < 70; i++) out += ell(rnd() * 600, TOP + rnd() * ALT, 1.4 + rnd() * 1.6, 1.4 + rnd() * 1.6, t.luce, .8);
        return out + colline(rnd, BASE - 14, 26, t.luce);
    },
    silos(t, c, rnd) {
        const silo = (x, w, h) => {
            const y = BASE - h;
            return box(x - w, y, w * 2, h, mix(t.mezzo, t.luce, .5)) + via(`M${r1(x - w)} ${r1(y)} A${r1(w)} ${r1(w)} 0 0 1 ${r1(x + w)} ${r1(y)} Z`, t.vicino)
                + box(x + w * .2, y, w * .8, h, t.vicino, .3) + Array.from({ length: Math.floor(h / 16) }, (_, i) => box(x - w, y + 10 + i * 16, w * 2, 1.6, t.vicino, .5)).join('');
        };
        let solchi = '';
        for (let i = -14; i <= 14; i++) solchi += `M${r1(c.tx + i * 9)} ${BASE - 40} L${r1(c.tx + i * 62)} ${BASE + 4} `;
        const l = inAlto(c, 0);
        return raggi(c, t.luce, .16) + sole(l.x, l.y + 16, clamp(l.w * .28, 10, 26), t) + colline(rnd, BASE - 52, 34, t.lontano)
            + c.spots.map((s) => { const h = Math.min(s.h * .52, 118), w = clamp(s.w * .17, 6, 14); return silo(s.x - w * 1.1, w, h) + silo(s.x + w * 1.1, w, h * .72); }).join('')
            + colline(rnd, BASE - 32, 14, t.mezzo) + tratto(solchi, t.luce, 2.6, .55);
    },
    porto(t, c, rnd) {
        const gru = (s) => {
            const k = clamp(s.w / 82, .5, 1), h = Math.min(s.h * .7, 165), x = s.x, y = BASE - h;
            const d = `M${r1(x - 15 * k)} ${BASE} V${r1(y)} M${r1(x + 13 * k)} ${BASE} V${r1(y)} M${r1(x - 15 * k)} ${r1(y + h * .45)} L${r1(x + 13 * k)} ${r1(y + h * .2)} M${r1(x - 15 * k)} ${r1(y + h * .7)} H${r1(x + 13 * k)}`
                + ` M${r1(x - 36 * k)} ${r1(y)} H${r1(x + 44 * k)} M${r1(x)} ${r1(y - 32 * k)} L${r1(x + 44 * k)} ${r1(y)} M${r1(x)} ${r1(y - 32 * k)} L${r1(x - 36 * k)} ${r1(y)} M${r1(x)} ${r1(y - 32 * k)} V${r1(y)}`;
            return tratto(d, t.segno, 5.4 * k) + tratto(`M${r1(x + 30 * k)} ${r1(y)} V${r1(y + h * .3)}`, t.segno, 1.8) + box(x + 20 * k, y + h * .3, 20 * k, 11 * k, t.filo);
        };
        let cassoni = '';
        const col = [t.filo, t.mezzo, t.luce, t.lontano];
        for (let x = -6; x < 610; x += 27) for (let r = 0, n = 1 + Math.floor(rnd() * 3); r < n; r++) cassoni += box(x, BASE - 34 - r * 13, 25, 12, col[Math.floor(rnd() * 4)]);
        const l = inAlto(c, 0);
        return raggi(c, t.luce, .12) + sole(l.x, l.y + 18, clamp(l.w * .26, 9, 22), t) + colline(rnd, BASE - 56, 34, t.lontano, .75) + posti(c).map(gru).join('') + cassoni + onda(BASE - 20, 5, 56, 0, t.luce) + onda(BASE - 16, 5, 56, 0, t.vicino);
    },
};
export const SCENE_LIST = Object.keys(SCENE);

/* ── La targa ────────────────────────────────────────────────────────
   Le lettere larghe e squadrate dei loghi veri, a tratti: tela 1×1, `r` è il
   raggio degli angoli. */
const TARGA = (() => {
    const r = .24;
    return {
        S: [1, `M1 0H${r}Q0 0 0 ${r}V.26Q0 .5 ${r} .5H${1 - r}Q1 .5 1 .74V${1 - r}Q1 1 ${1 - r} 1H0`],
        U: [1, `M0 -.117V${1 - r}Q0 1 ${r} 1H${1 - r}Q1 1 1 ${1 - r}V-.117`],
        P: [1, `M0 1.117V0H${1 - r}Q1 0 1 ${r}V.4Q1 .62 ${1 - r} .62H0`],
        E: [.92, 'M.92 0H0V1H.92M0 .5H.84'],
        R: [1, `M0 1.117V0H${1 - r}Q1 0 1 ${r}V.38Q1 .6 ${1 - r} .6H0M.56 .6L.98 1.117`],
        B: [1, 'M.72 .48Q1 .48 1 .74Q1 1 .76 1H0V0H.76Q.96 0 .96 .24Q.96 .48 .72 .48H0'],
        O: [1.04, `M${r} 0H${1.04 - r}Q1.04 0 1.04 ${r}V${1 - r}Q1.04 1 ${1.04 - r} 1H${r}Q0 1 0 ${1 - r}V${r}Q0 0 ${r} 0Z`],
        W: [1.6, 'M0 -.117L.4 .8L.8 .22L1.2 .8L1.6 -.117'],
        L: [.9, 'M0 -.117V1H.9'],
    };
})();

function targa(half, t, id) {
    const h = clamp(half + 16, 176, 290), x = CX - h, w = h * 2, y = BASE, b = 7;
    // i fianchi sono appena bombati, come nella targa del PNG
    const forma = (d) => `M${r1(x + d + 5)} ${y + d} H${r1(x + w - d - 5)} Q${r1(x + w - d)} ${y + d} ${r1(x + w - d + 1)} ${y + d + 6}`
        + ` Q${r1(x + w - d + b)} ${y + BAR_H / 2} ${r1(x + w - d + 1)} ${y + BAR_H - d - 6} Q${r1(x + w - d)} ${y + BAR_H - d} ${r1(x + w - d - 5)} ${y + BAR_H - d}`
        + ` H${r1(x + d + 5)} Q${r1(x + d)} ${y + BAR_H - d} ${r1(x + d - 1)} ${y + BAR_H - d - 6} Q${r1(x + d - b)} ${y + BAR_H / 2} ${r1(x + d - 1)} ${y + d + 6} Q${r1(x + d)} ${y + d} ${r1(x + d + 5)} ${y + d} Z`;
    const defs = `<linearGradient id="${id}-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfdfe"/><stop offset=".3" stop-color="#d3dbe1"/><stop offset=".72" stop-color="#a5b1bb"/><stop offset="1" stop-color="#c9d2d9"/></linearGradient>`
        + `<linearGradient id="${id}-tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#8794a0"/><stop offset="1" stop-color="#55626e"/></linearGradient>`;

    const parola = 'SUPER BOWL', spazio = .34, vuoto = .74;
    const em = [...parola].reduce((s, c) => s + (c === ' ' ? vuoto - spazio : TARGA[c][0] + spazio), -spazio);
    const sz = Math.min(35, (w - 58) / em), cw = sz * 1;
    let px = CX - em * cw / 2;
    const py = y + (BAR_H - sz) / 2;
    /* Il tratto non scala con la lettera: i punti si moltiplicano qui. Dopo V
       il numero è una y, dopo H una x, negli altri comandi si alternano. */
    const scala = (d) => d.replace(/([MLQHV])([^MLQHVZ]*)/g, (_, c, n) => c + (n.match(/-?\d*\.?\d+/g) || [])
        .map((v, i) => r1((c === 'V' || (c !== 'H' && i % 2)) ? py + v * sz : px + v * cw)).join(' '));
    let d = '';
    for (const c of parola) {
        if (c === ' ') { px += (vuoto - spazio) * cw; continue; }
        d += scala(TARGA[c][1]);
        px += (TARGA[c][0] + spazio) * cw;
    }
    const inciso = (colore, dy, o) => `<path d="${d}" transform="translate(0 ${dy})" fill="none" stroke="${colore}" stroke-width="${r1(sz * .235)}" stroke-linejoin="miter" stroke-miterlimit="8" opacity="${o}"/>`;
    return {
        defs,
        node: `<path d="${forma(0)}" fill="url(#${id}-tb)" stroke="#5d6b78" stroke-width="1.5"/>`
            + `<path d="${forma(4)}" fill="url(#${id}-t)"/>`
            + inciso('#ffffff', 2, .95) + inciso(mix(t.fianco, '#000000', .15), 0, 1),
    };
}

/**
 * Il logo di un'edizione. Stessi parametri di `superBowlLogoSVG`:
 * edition | year, theme, show {numeral, trophy, bar}, idPrefix, standalone,
 * crop, embed, className. In `theme`: `colori`, `scena` e le tinte COLOR_KEYS.
 */
let SEQ = 0;
export function modernLogoSVG(o = {}) {
    const edition = o.edition != null ? Number(o.edition) : sbEdition(o.year);
    const year = o.year != null ? Number(o.year) : sbYear(edition);
    const t = modernTheme(edition, o.theme || {});
    const show = { numeral: true, trophy: true, bar: true, ...(o.show || {}) };
    const id = o.idPrefix || `sbm${++SEQ}`;
    const roman = toRoman(edition);
    const c = componi(roman);
    c.id = id;
    c.solo = roman.length === 1;
    c.spots = c.lettere.flatMap((l) => l.spots);
    c.arms = c.lettere.flatMap((l) => l.arms);

    let defs = '', out = '';
    if (show.numeral && c.lettere.length) {
        const rim = clamp(3.8 * c.k, 2.4, 3.8), filo = clamp(2 * c.k, 1.2, 2);
        const dentro = c.lettere.map((l) => ({ l, q: rientra(l.p, rim), s: rientra(l.p, rim + filo) }));
        defs += `<linearGradient id="${id}-c" gradientUnits="userSpaceOnUse" x1="0" y1="${TOP}" x2="0" y2="${BASE - 30}"><stop offset="0" stop-color="${t.alto}"/><stop offset=".48" stop-color="${t.medio}"/><stop offset="1" stop-color="${t.basso}"/></linearGradient>`
            + `<linearGradient id="${id}-o"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>`
            + `<clipPath id="${id}-l">${dentro.map(({ s }) => `<polygon points="${pt(s)}"/>`).join('')}</clipPath>`;
        const prof = clamp(15 * c.k, 7, 15);
        out += c.lettere.map((l) => fianco(l, t, prof)).join('')
            + dentro.map(({ l, q }) => `<polygon points="${pt(q)}" fill="${t.filo}"/>` + cornice(l.p, q)).join('')
            + `<g clip-path="url(#${id}-l)"><rect y="${TOP - 40}" width="600" height="${ALT + 40}" fill="url(#${id}-c)"/>`
            + (SCENE[t.scena] || SCENE.palme)(t, c, caso(edition))
            // l'ombra del trofeo sulle lettere che gli passano dietro
            + (show.trophy ? `<rect x="${r1(c.tx - 74)}" y="${TOP - 40}" width="148" height="${ALT + 40}" fill="url(#${id}-o)"/>` : '') + `</g>`;
    }
    if (show.trophy) {
        const h = BASE + 2 - LOGO_TOP, w = h * 320 / 785;
        out += `<image href="${esc(o.photoHref || FOTO)}" x="${r1(c.tx - w / 2)}" y="${LOGO_TOP}" width="${r1(w)}" height="${h}" preserveAspectRatio="xMidYMax meet"/>`;
    }
    if (show.bar) { const b = targa(show.numeral ? c.half : 0, t, id); defs += b.defs; out += b.node; }

    const e = o.embed;
    return `<svg${o.standalone ? ' xmlns="http://www.w3.org/2000/svg"' : ''}${o.className ? ` class="${esc(o.className)}"` : ''}`
        + (e ? ` x="${r1(e.x)}" y="${r1(e.y)}" width="${r1(e.w)}" height="${r1(e.h)}"` : '')
        + ` viewBox="${o.crop ? '0 40 600 484' : '0 0 600 600'}" role="img" aria-label="Super Bowl ${roman} — ${year}${t.city ? ' · ' + esc(t.city) : ''}">`
        + `<defs>${defs}</defs>${out}</svg>`;
}
