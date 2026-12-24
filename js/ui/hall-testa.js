/**
 * Le teste di bronzo della Hall of Fame: dal ritratto ESPN a un busto, tutte uguali per
 * misura, taglio e tono (chiesto dall'utente).
 *
 * Le foto inquadrano ognuno a modo suo, e il contorno non aiuta: cambia con capelli e
 * collo. Si misura il VISO: `VISO` e' il viso medio (occhi, naso, bocca) ricavato da 118
 * ritratti di giocatori della lega, e lo si cerca nella foto per posizione e grandezza. Da
 * li' in poi tutto si conta in larghezze di viso: `v` = 0 sopra gli occhi, 1 sotto la bocca.
 */
const L = 600, A = 436;                                // la foto, in pixel
const LATO = 30, VISO = (() => {                       // mezzo modello, l'altra meta' e' specchiata
    const b = atob('8A0RDRUdJy83Pj04MCkm+wwJChIUHiYyOUdKSUdC/AkA+une1c3N2/kfOktL+v/s5efq3b6koLjkDzA59/br9BInLBPoxb3K8Rwv9Pr+DhUUEf/r2crC2g8z9QgL/M3BqoGY283U3QAu9hUR773NyZTCCOjx6vAb9BcaCvgEFgMMFwX24fIZ8BIjIxwZHBYQEQju4vYY7Q4lLzItJyQkIQrt4/AU5gojMTQ0MS0sJAft5vcc3gYgMTw7Ojg2KQTn7xM61gMdMkRJS0MyFfb9DzRjz/4XMUZQSC4UBPPx5g5DzPUOJzxALhoYDt6xpMTux+0DGiomGhwhEfPX0ePgwuf8EBoTERQH8tvEvczowOX6ChAJAPLf0srM1uXvvOP5Cg7/6dXM0Nvt/wwRtd7zBhII88eit97t/gT+s9jv+xcXFPnC0RlEXGlos9Ds8g0fKCcQ8v4fOlFWt7/e7P8YJDElCQMSJiopv7XO5vICEioqFgkQFxMQ0Ky91ujv/xgpIBIJ/e/m16+0xt7h7wseIx0UB/Xk47mwuszV3foUIicoIhUD6sq9u8HMzeUEFiQuMjUt8dXSx8HEws7mABUjLzU1');
    const m = new Float32Array(LATO * LATO);
    for (let y = 0; y < LATO; y++) for (let x = 0; x < 15; x++) m[y * LATO + x] = m[y * LATO + 29 - x] = b.charCodeAt(y * 15 + x) << 24 >> 24;
    let q = 0; for (const c of m) q += c * c;
    return m.map(c => c / Math.sqrt(q));
})();
const TIPICO = { x: 300, y: 130, f: 140 };             // se il viso non si trova: la foto ESPN di sempre
export const BASE_V = 1.68;                            // dove finisce il busto
const CIMA = -.98;                                     // fin dove arrivano i capelli in alto
const TINTE = [[.012, .009, .007], [.052, .034, .021], [.145, .092, .052], [.315, .205, .115], [.62, .45, .275], [.96, .83, .62]];   // bronzo scuro: la luce prende solo i rilievi

function sfoca(da, r, W = L, H = A) {
    let a = Float32Array.from(da), b = new Float32Array(a.length);
    const passa = (n, m, salto, riga) => {
        for (let j = 0; j < m; j++) {
            const o = j * riga, k = 1 / (2 * r + 1);
            let s = 0;
            for (let i = -r; i <= r; i++) s += a[o + Math.min(n - 1, Math.max(0, i)) * salto];
            for (let i = 0; i < n; i++) {
                b[o + i * salto] = s * k;
                s += a[o + Math.min(n - 1, i + r + 1) * salto] - a[o + Math.max(0, i - r) * salto];
            }
        }
        [a, b] = [b, a];
    };
    for (let g = 0; g < 3; g++) { passa(W, H, 1, W); passa(H, W, W, 1); }
    return a;
}


/** Dove sta il viso: centro x, bordo di sopra e larghezza, in pixel di foto. */
function trovaViso(luce, alfa) {
    // a meta' misura, col solo contrasto locale: cosi' pelle, barba e luce non contano
    const w = L / 2, h = A / 2, g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let t = 0;
        for (const o of [0, 1, L, L + 1]) { const i = y * 2 * L + x * 2 + o; t += luce[i] * alfa[i] + .5 * (1 - alfa[i]); }
        g[y * w + x] = t / 4;
    }
    const m = sfoca(g, 7, w, h), d = g.map((c, i) => c - m[i]), s = sfoca(d.map(c => c * c), 11, w, h);
    const n = sfoca(d.map((c, i) => c / (Math.sqrt(Math.max(0, s[i])) + .03)), 1, w, h), p = new Float32Array(LATO * LATO);
    const voto = (cx, y0, f) => {
        const passo = f / LATO; let k = 0, somma = 0;
        for (let j = 0; j < LATO; j++) {
            const y = Math.min(h - 1, Math.max(0, Math.round(y0 + (j + .5) * passo - .5))) * w;
            for (let i = 0; i < LATO; i++) somma += p[k++] = n[y + Math.min(w - 1, Math.max(0, Math.round(cx - f / 2 + (i + .5) * passo - .5)))];
        }
        somma /= k; let q = 1e-3, r = 0;
        for (let i = 0; i < k; i++) { const c = p[i] - somma; q += c * c; r += c * VISO[i]; }
        return r / Math.sqrt(q);
    };
    // chi e' lontano da dove ESPN mette i visi deve convincere di piu'
    const lontano = (y, f) => .9 * Math.max(0, Math.abs(y * 2 - TIPICO.y) / A - .06) + .5 * Math.max(0, Math.abs(Math.log(f * 2 / TIPICO.f)) - .16);
    let bene = [-1];
    const giro = (X, Y, F) => { for (const f of F) for (const y of Y) for (const x of X) { const r = voto(x, y, f) - lontano(y, f); if (r > bene[0]) bene = [r, x, y, f]; } };
    const fila = (a, b, q) => Array.from({ length: Math.floor((b - a) / q) + 1 }, (_, i) => a + i * q);
    giro(fila(w / 2 - 14, w / 2 + 14, 2), fila(20, 124, 2), Array.from({ length: 11 }, (_, i) => 50 * 1.06 ** i));
    const [, x, y, f] = bene;
    giro(fila(x - 2, x + 2, 1), fila(y - 3, y + 3, 1), [-.045, -.03, -.015, 0, .015, .03, .045].map(k => f * (1 + k)));
    return bene[0] < .22 ? { ...TIPICO, r: bene[0] } : { r: bene[0], x: bene[1] * 2, y: bene[2] * 2, f: bene[3] * 2 };
}

const morbido = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tinta = (v, k) => { const t = Math.min(4, v | 0), f = v - t; return 255 * (TINTE[t][k] * (1 - f) + TINTE[t + 1][k] * f); };

/** Il taglio del busto, mezza larghezza all'altezza v: collo e spalle sono quelli veri, il fondo si chiude tondo sullo zoccolo. */
function taglio(v) {
    if (v < 1.22) return 1.20 - .32 * morbido(.75, 1.22, v);
    const q = Math.min(1, (v - 1.22) / (BASE_V - 1.22)); return .36 + .52 * Math.sqrt(1 - q ** 2.4);
}

/** La foto in pixel: opacita' e luce di ogni punto. */
async function leggi(url, piccola = false) {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    // onload e non decode(): decode() puo' restare appeso
    await new Promise((ok, no) => {
        im.onload = ok; im.onerror = () => no(new Error('foto non caricata')); setTimeout(() => no(new Error('foto troppo lenta')), 10000);
        im.src = piccola ? url : url.replace(/w=\d+&h=\d+/, `w=${L}&h=${A}`);
    });
    const x = Object.assign(document.createElement('canvas'), { width: L, height: A }).getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, L, A);
    const foto = x.getImageData(0, 0, L, A).data, n = L * A, alfa = new Float32Array(n), luce = new Float32Array(n);
    for (let i = 0; i < n; i++) { alfa[i] = foto[i * 4 + 3] / 255; luce[i] = (foto[i * 4] * .3 + foto[i * 4 + 1] * .59 + foto[i * 4 + 2] * .11) / 255; }
    return { x, luce, alfa };
}

/** Solo dove sta il viso (centro `x`, bordo di sopra `y`, larghezza `f`), per chi mostra la foto vera. Basta la misura
    che la pagina ha gia' scaricato: la ricerca lavora comunque a meta' risoluzione. */
export async function misuraViso(url) {
    const { luce, alfa } = await leggi(url, true), { x, y, f } = trovaViso(luce, alfa);
    return { x, y, f };
}

/** Il busto in pixel, col viso misurato: centro `x`, bordo `y`, larghezza `f`. */
export async function figura(url) {
    const { x, luce, alfa } = await leggi(url), viso = trovaViso(luce, alfa), { f } = viso;
    // Una statua e' di un metallo solo: capelli, barba e pelle hanno lo stesso colore e si leggono dal rilievo. Quindi si
    // toglie il tono di ogni zona (la media intorno) e resta il dettaglio, a contrasto pareggiato.
    const largo = sfoca(alfa, 13), medio = sfoca(luce.map((c, i) => c * alfa[i]), 13).map((c, i) => c / Math.max(largo[i], 1e-3));
    const scarto = sfoca(luce.map((c, i) => alfa[i] * (c - medio[i]) ** 2), 20), giro = sfoca(alfa, 20);
    let q = 0, m = 0;
    for (let y = Math.max(0, viso.y | 0); y < Math.min(A, viso.y + f); y++) for (let c = viso.x - f / 2 | 0; c < viso.x + f / 2; c++) { q++; m += luce[y * L + c]; }
    m /= q;
    const dati = x.createImageData(L, A), p = dati.data;
    for (let y = 0; y < A; y++) {
        const v = (y - viso.y) / f, sopra = morbido(CIMA, CIMA + .10, v), w = taglio(v) * f;
        if (v > BASE_V) break;
        for (let c = 0; c < L; c++) {
            const i = y * L + c, k = i * 4, x = c + .5 - viso.x, bordo = alfa[i] * Math.min(1, Math.max(0, w - Math.abs(x))) * sopra;
            if (!bordo) continue;
            const s = Math.sqrt(scarto[i] / Math.max(giro[i], 1e-3)) + .035, giu = morbido(1.0, 1.25, v), u = x / (f * .80), e = (v - .35) / 1.15, r = x / w;
            // la testa e' tonda, il petto anche: piu' chiari al centro, scuri verso i fianchi e il fondo; sotto il mento c'e' ombra
            const testa = .33 * Math.sqrt(Math.max(0, 1 - Math.min(1, u * u * .8 + e * e * .8))) - .05 * u, petto = .27 * Math.sqrt(Math.max(0, 1 - r * r)) - .06 * r - .16 * morbido(1.42, BASE_V, v);
            const forma = testa * (1 - giu) + petto * giu - .07 * morbido(.98, 1.08, v) * morbido(1.30, 1.12, v) * morbido(.6, .3, Math.abs(x) / f);
            const n = Math.min(1, Math.max(0, .30 + forma + (luce[i] - medio[i]) / s * (.18 - .04 * giu) + (medio[i] - m) * .07 * (1 - giu)));
            const t = .25 + 4.5 * n;
            for (let j = 0; j < 3; j++) p[k + j] = tinta(t, j);
            p[k + 3] = 255 * bordo;
        }
    }
    return { dati, viso };
}
