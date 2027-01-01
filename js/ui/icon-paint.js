/* Pittura dell'icona dell'app, punto per punto: niente DOM e niente librerie, cosi' la usano sia il banco
   (preview-icon.html) sia scripts/build-app-icon.mjs, che scrive le icone vere con la mano `fusa`.

   Ogni pennellata ha un percorso e, per ogni punto, due misure: quanto si e' lontani dall'inizio (s) e dal centro (v, da -1 a 1).
   Da li' escono lo spessore della pittura (solchi delle setole, bordo rialzato) e dove il pennello e' scarico.
   Alla fine una luce sola, da in alto a sinistra, da' rilievo a tutto insieme. Le misure sono su una tela di 1024. */

const LATO = 1024;
const liscia = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dado = (x, y, seme) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seme, 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** Rumore morbido, da 0 a 1. */
const rumore = (x, y, seme) => {
    const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
    const p = dado(xi, yi, seme), q = dado(xi + 1, yi, seme), r = dado(xi, yi + 1, seme), t = dado(xi + 1, yi + 1, seme);
    return p + (q - p) * u + (r - p) * w + (p - q - r + t) * u * w;
};
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

/** Percorso dritto: centro, angolo in gradi, lunghezza, arco (freccia della curva, in punti). */
const dritta = (cx, cy, gradi, lungo, arco = 0) => {
    const r = gradi * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return (x, y) => { const a = (x - cx) * c + (y - cy) * s, b = -(x - cx) * s + (y - cy) * c, t = a / lungo * 2; return [a + lungo / 2, b + arco * (1 - t * t), lungo]; };
};
/** Percorso ad arco di cerchio, dall'angolo `da` all'angolo `a` (gradi, in senso orario sullo schermo). */
const arco = (cx, cy, raggio, da, a) => (x, y) => {
    const dx = x - cx, dy = y - cy; let g = Math.atan2(dy, dx) * 180 / Math.PI - da; g = ((g + 90) % 360 + 360) % 360 - 90;
    return [g * Math.PI / 180 * raggio, Math.hypot(dx, dy) - raggio, (a - da) * Math.PI / 180 * raggio];
};
/** Pennellata in diagonale: `q` = quanto e' spostata di traverso, `via` = quanto e' spostata lungo la corsa, `giro` = 180 per darla al contrario. */
const diagonale = (q, via, lungo, arco, giro = 0, storta = 0) => dritta(512 + q + via, 512 + q - via, -45 + giro + storta, lungo, arco);
const fila = [0, 1, 2, 3], posti = [-294, -98, 98, 294];

/** Le mani: stessa idea, gesti e vernici diversi. Di ogni tratto: `largo` = mezza larghezza, `secco` = quanta parte finale si consuma,
    `arido` = quanto il pennello e' scarico gia' dall'inizio, `fasce` = mezza larghezza occupata dai colori quando sono piu' d'uno: prima del centro, centro, dopo il centro.
    Della mano: `rilievo` = forza della luce, `gocce` = schizzi [x, y, raggio, colore]. */
export const MANI = {
    pennellate: c => ({ rilievo: 1, tratti: c.map((colore, i) => ({ colori: [colore], largo: [200, 160, 160, 210][i], secco: [.46, .52, .44, .40][i], strada: diagonale(posti[i], [-140, -70, -20, 40][i], [1180, 1560, 1640, 1300][i], [16, -20, 18, -14][i]) })) }),
    spessa: c => ({ rilievo: 1.45, tratti: c.map((colore, i) => ({ colori: [colore], largo: [330, 190, 190, 330][i], secco: 0, strada: diagonale([-368, -92, 92, 368][i], 0, 2100, [30, -26, 34, -20][i], 0, [3, -3, 2, -2][i]) })) }),
    campione: c => ({ rilievo: 1.1, tratti: fila.map(i => ({ colori: [c[i]], largo: [350, 92, 92, 92][i], secco: [.44, .50, .42, .46][i], strada: diagonale([-212, 128, 250, 372][i], [-50, -60, 20, 60][i], [1560, 1560, 1500, 1260][i], [14, -10, 9, -8][i]) })) }),
    andirivieni: c => ({ rilievo: 1.1, tratti: [0, 2, 1, 3].map(i => ({ colori: [c[i]], largo: [205, 162, 162, 210][i], secco: [.50, .48, .48, .50][i], strada: diagonale(posti[i], [-90, 120, -60, 90][i], [1260, 1560, 1560, 1260][i], [14, 18, -18, 14][i], i % 2 ? 180 : 0) })) }),
    asciutta: c => ({ rilievo: .8, tratti: c.map((colore, i) => ({ colori: [colore], largo: [190, 146, 146, 190][i], secco: .78, arido: .30, strada: diagonale(posti[i] * 1.02, [-60, 40, 90, 100][i], [1380, 1800, 1800, 1400][i], [16, -18, 16, -14][i]) })) }),
    fusa: c => ({ rilievo: 1.15, tratti: [{ colori: c, largo: 900, fasce: [640, 90, 740], secco: 0, strada: diagonale(0, 0, 2200, 46) }] }),
    schizzi: c => ({ rilievo: 1.1, tratti: c.map((colore, i) => ({ colori: [colore], largo: [200, 156, 156, 205][i], secco: [.40, .44, .38, .36][i], strada: diagonale(posti[i], [-230, -170, -130, -70][i], [1180, 1420, 1460, 1260][i], [16, -20, 18, -14][i]) })),
        gocce: [[470, 92, 30, c[0]], [548, 150, 13, c[0]], [560, 52, 15, c[0]], [690, 120, 36, c[1]], [770, 62, 17, c[1]], [640, 200, 12, c[1]], [800, 190, 14, c[1]], [884, 214, 32, c[2]], [946, 140, 15, c[2]], [838, 290, 13, c[2]], [960, 286, 12, c[2]], [972, 380, 20, c[3]], [626, 70, 9, c[1]], [860, 120, 10, c[2]]] }),
    lacci: c => ({ rilievo: 1.45, tratti: [...MANI.spessa(c).tratti, { colori: ['#f6f2e9'], largo: 20, secco: .12, strada: diagonale(0, 0, 900, 6) },
        ...[-234, -78, 78, 234].map((a, i) => ({ colori: ['#f6f2e9'], largo: 37, secco: .34, strada: dritta(512 + a * .7071, 512 - a * .7071, 45 + [3, -2, 2, -3][i], [350, 366, 356, 362][i], [5, -4, 5, -5][i]) }))] }),
    // non diagonali: tenute da parte fra le altre idee
    passata: c => ({ rilievo: 1.1, tratti: [{ colori: [...c].reverse(), largo: 372, secco: .62, strada: arco(1030, 1050, 624, 160, 292) }] }),
    barrette: c => ({ rilievo: 1.1, tratti: c.map((colore, i) => ({ colori: [colore], largo: 99, secco: [.44, .56, .38, .50][i], strada: dritta(512 + (i - 1.5) * 222 + [0, -15, 6, 0][i], [494, 486, 498, 490][i], -90 + [1.2, -1, .8, -1.4][i], [900, 880, 910, 890][i], [7, -8, 6, -6][i]) })) }),
};

const mischia = (a, b, f) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - f) + parseInt(b.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')}`;
/** I colori da dare a dipingi(): quello vero con un tocco di quello acceso, cosi' i due scuri non si confondono da piccoli. */
export const tinteIcona = (palette, squadre) => squadre.map(k => mischia(palette[k].identity, palette[k].bright, .24));

/** Dipinge e restituisce i byte RGBA di un quadrato di `px` punti. `colori`: quattro esadecimali, dal campione in giu'. */
export function dipingi(mano, colori, px = LATO, fondo = '#17181b') {
    const { tratti, rilievo, gocce = [] } = MANI[mano](colori), k = LATO / px, alto = new Float32Array(px * px), col = new Float32Array(px * px * 3), f = rgb(fondo);
    for (let i = 0; i < px * px; i++) { col[i * 3] = f[0]; col[i * 3 + 1] = f[1]; col[i * 3 + 2] = f[2]; }
    tratti.forEach((t, n) => {
        const seme = 11 + n * 17, tinte = t.colori.map(rgb), N = tinte.length, arido = t.arido || 0;
        for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
            const [s, d, L] = t.strada((i + .5) * k, (j + .5) * k); if (s < -40 || s > L + 40) continue;
            const mosso = (rumore(s * .006, 3, seme) - .5) * 14 + (rumore(s * .05, 7, seme) - .5) * 5, v = (d + mosso) / t.largo, av = Math.abs(v); if (av > 1.05) continue;
            const q = d / 1, setola = rumore(q * .17, s * .0022, seme + 1), fine = rumore(q * .42, s * .005, seme + 2), ciocca = rumore(q * .035, s * .0012, seme + 3);
            const solco = setola * .55 + fine * .25 + ciocca * .2;
            // quanto colore resta nel pennello: pieno, poi cala, prima ai bordi e fra le ciocche
            const e = s / L, carico = (t.secco ? 1 - liscia(1 - t.secco, 1, e) : 1) * (1 - arido), grana = solco * .8 + rumore(q * .3, s * .009, seme + 4) * .2, asciutto = Math.min(1, Math.max(0, (grana - .5) * 1.75 + .5));
            const testa = liscia(0, 9, s - 26 * ciocca - 12 * setola - 26 * av ** 4);
            let cop = t.secco ? liscia(-.05, .05, carico * 1.25 - .1 - asciutto - .15 * av ** 6 * (1 - carico)) : 1;
            cop *= testa * liscia(1, 1 - 3.2 / t.largo, av + (setola - .5) * .03); if (cop <= .003) continue;
            // piu' colori sullo stesso pennello: si toccano e si sporcano lungo le setole
            const posto = Math.min(N - .001, Math.max(0, ((t.fasce ? (d - t.fasce[1]) / t.fasce[d < t.fasce[1] ? 0 : 2] : v) + 1) / 2 * N + (N > 1 ? (ciocca - .5) * .62 + (setola - .5) * .42 + (fine - .5) * .24 : 0))), c1 = Math.min(N - 1, Math.floor(posto)), c2 = Math.min(N - 1, c1 + 1), m = N > 1 ? liscia(.62, 1, posto - c1) : 0;
            const tono = 1 + (ciocca - .5) * .16 + (setola - .5) * .10, o = j * px + i;
            for (let z = 0; z < 3; z++) { const c = (tinte[c1][z] * (1 - m) + tinte[c2][z] * m) * tono; col[o * 3 + z] += (c - col[o * 3 + z]) * cop; }
            const h = 5 + 9 * solco + 7 * Math.exp(-(((av - .955) / .03) ** 2)) * carico; alto[o] += (h + Math.min(alto[o], 10) * .35 - alto[o]) * cop;
        }
    });
    // schizzi: gocce un po' storte, allungate nel verso della corsa, piu' alte al centro
    gocce.forEach(([gx, gy, raggio, colore], n) => {
        const c = rgb(colore), m = raggio * 2, da = z => Math.max(0, Math.floor((z - m) / k)), a = z => Math.min(px, Math.ceil((z + m) / k));
        for (let j = da(gy); j < a(gy); j++) for (let i = da(gx); i < a(gx); i++) {
            const x = (i + .5) * k - gx, y = (j + .5) * k - gy, lungo = (x - y) * .7071 / 1.3, largo = (x + y) * .7071, g = Math.atan2(largo, lungo), d = Math.hypot(lungo, largo) / (raggio * (.86 + .3 * rumore(Math.cos(g) * 1.4 + 9, Math.sin(g) * 1.4 + 9, n + 50)));
            const cop = liscia(1, 1 - 2.4 / raggio, d); if (!cop) continue; const o = j * px + i;
            for (let z = 0; z < 3; z++) col[o * 3 + z] += (c[z] - col[o * 3 + z]) * cop; alto[o] += (6 + raggio * .5 * Math.sqrt(Math.max(0, 1 - d * d)) - alto[o]) * cop;
        }
    });
    const out = new Uint8ClampedArray(px * px * 4), passo = Math.max(1, Math.round(2 / k)), H = (i, j) => alto[Math.min(px - 1, Math.max(0, j)) * px + Math.min(px - 1, Math.max(0, i))];
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
        const o = j * px + i, gx = (H(i + passo, j) - H(i - passo, j)) / (2 * passo * k), gy = (H(i, j + passo) - H(i, j - passo)) / (2 * passo * k);
        const luce = (-gx * .6 - gy * .8) * rilievo * .30, ombra = Math.max(0, H(i - 4 * passo, j - 5 * passo) - alto[o] - 5) * .022 * rilievo, vivo = liscia(.18, .6, luce) * 46;
        const q = Math.max(.62, 1 + Math.max(-.34, Math.min(.3, luce)) - Math.min(.3, ombra)), dip = Math.min(1, alto[o] / 5);
        for (let z = 0; z < 3; z++) out[o * 4 + z] = col[o * 3 + z] * (1 + (q - 1) * (.35 + .65 * dip)) + vivo * dip;
        out[o * 4 + 3] = 255;
    }
    return out;
}
