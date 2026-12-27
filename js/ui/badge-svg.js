/**
 * Gli adesivi da casco della pagina squadra.
 *
 * Rifatti il 2026-12-23 sulle FOTO del catalogo di Michigan (mvictors.com,
 * 2021-2025), non sulle descrizioni. Quello che si vede là, e qui:
 *  - la sagoma è un PALLONE di profilo, con le punte, non un ovale;
 *  - una tinta sola d'inchiostro, i dettagli lasciati vuoti (color fondo);
 *  - il bordo di pellicola trasparente che avanza attorno alla stampa;
 *  - lettere e numeri a blocco (sticker-type.js);
 *  - l'impaginato dice di che tipo di conquista si tratta.
 * I marchi sono NOSTRI: la mascotte al posto del ghiottone, l'iniziale della
 * squadra al posto della M. I loro sono registrati.
 *
 * Banco: preview.html#stickers, che importa questo file.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { MASCOTS } from './sticker-mascots.js?v=1';
import { word } from './sticker-type.js?v=1';

/* Il fondo è sempre il colore della squadra; l'inchiostro è il colore della sua
   divisa che ci stacca sopra. Bianco no: sul fondo scuro dell'hero sembra un buco. */
const INCHIOSTRO = { capi: 'secondary', lasers: 'tertiary', oscurus: 'secondary', sommo: 'secondary' };
const INIZIALE = { capi: 'C', lasers: 'L', oscurus: 'O', sommo: 'S' };

export const stickerColors = (team) => {
    const p = TEAM_PALETTE[team] || TEAM_PALETTE.capi;
    const ink = p[INCHIOSTRO[team] || 'secondary'];
    // l'argento di Sommo sul petrolio è spento: si schiarisce
    return `--stk-paint:${p.identity};--stk-ink:${team === 'sommo' ? `color-mix(in srgb, ${ink} 60%, #fff)` : ink}`;
};

const LENTE = 'M3 22C14 8.8 29.5 1.5 48 1.5S82 8.8 93 22Q97 28 93 34C82 47.2 66.5 54.5 48 54.5S14 47.2 3 34Q-1 28 3 22Z';

/** Mezza larghezza utile dell'adesivo a una data altezza (per far stare le parole). */
const largo = (y0, y1) => {
    const t = Math.max(Math.abs(y0 - 28), Math.abs(y1 - 28)) / 26.5;
    return Math.max(12, 90 * Math.pow(Math.max(0, 1 - t), .52) - 5);
};
const riga = (s, o) => word(s, { x: 48, maxw: largo(o.y - o.h, o.y), ...o });

const lettera = (team, x, y, h, cut = false, extra = {}) =>
    word(INIZIALE[team] || 'T', { x, y, h, w: .86, sw: .27, slab: true, maxw: h * 1.05, cls: cut ? 'stk-type stk-type--cut' : 'stk-type', ...extra });

const mascotte = (team, x, y, lato) => {
    const m = MASCOTS[team] || MASCOTS.capi, k = lato / Math.max(m.w, m.h);
    return `<g transform="translate(${(x - m.w * k / 2).toFixed(2)} ${(y - m.h * k / 2).toFixed(2)}) scale(${k.toFixed(4)})">`
        + m.d.map(([r, d]) => `<path class="${r === 'i' ? 'stk-fill' : 'stk-cut'}" fill-rule="evenodd" d="${d}"/>`).join('') + '</g>';
};

/* La cucitura lungo il bordo alto: ce l'hanno solo gli adesivi delle vittorie. */
const CUCITURA = (() => {
    let d = 'M31 10.6Q48 4.6 65 10.6';
    for (let i = 0; i <= 11; i++) {
        const t = i / 11, x = 31 + 34 * t, y = 10.6 - 12 * t * (1 - t);
        d += `M${(x - .7).toFixed(1)} ${(y - 1.7).toFixed(1)}l1.4 3.4`;
    }
    return `<path class="stk-line" stroke-width=".9" d="${d}"/>`;
})();

/* ── I marchi ─────────────────────────────────────────────────────
   Disegnati attorno a 0,0 in un quadrato di 40. `t` è la squadra: maglione,
   giubbotto, brocca e casco portano la sua iniziale, come là portano la M. */
export const MARKS = {
    trophy: () => '<path class="stk-line" stroke-width="2" d="M-5.4-2.5L-8.2 19.5M5.4-2.5L8.2 19.5"/>'
        + '<path class="stk-fill" d="M-3.4 1.5L-4.6 19.5H4.6L3.4 1.5Q0 3.4-3.4 1.5ZM-10 18.6H10V21H-10Z"/>'
        + '<path class="stk-cut" d="M-.7 3.4h1.4V18.6h-1.4Z"/>'
        + '<path class="stk-line" stroke-width="1.9" d="M0-20C6.8-15 6.8-4.5 0 .5C-6.8-4.5-6.8-15 0-20Z"/>'
        + '<path class="stk-line" stroke-width="1.3" d="M0-14.5V-5M-2-13h4M-2-10.7h4M-2-8.4h4M-2-6.1h4"/>',
    sweater: (t) => '<path class="stk-fill" d="M-6-18.5Q0-15.5 6-18.5L11.5-16.5Q15.5-14 17-7L21 12.5L15.2 14L11-3V19.5H-11V-3L-15.2 14L-21 12.5L-17-7Q-15.5-14-11.5-16.5Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1" d="M-6.6-17Q0-13.2 6.6-17M-11 16.8H11M-20.3 10.3L-14.7 11.7M20.3 10.3L14.7 11.7M-11-3.5L-12-8M11-3.5L12-8"/>'
        + lettera(t, 0, 5, 14, true),
    jacket: (t) => '<path class="stk-fill" d="M-5.5-18.5H5.5L11.5-16V19.5H-11.5V-16Z"/>'
        + '<path class="stk-line" stroke-width="1.7" d="M-11.5-15.5Q-16-13.5-17.2-7L-20.2 13.5L-14 14.5L-11.5-1M11.5-15.5Q16-13.5 17.2-7L20.2 13.5L14 14.5L11.5-1"/>'
        + '<path class="stk-fill" d="M-20.6 10.5L-13.7 11.6L-14.3 15.5L-21.2 14.4ZM20.6 10.5L13.7 11.6L14.3 15.5L21.2 14.4Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1" d="M0-18V19.5M-5.5-18Q-3-14 0-13.5Q3-14 5.5-18M-11.5 17H11.5"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1.3" d="M-8.5 7.5L-4 10.5M8.5 7.5L4 10.5"/>'
        + lettera(t, 6, -1, 8.5, true),
    jug: (t) => '<path class="stk-fill" d="M-3.5-20H3.5V-14.5Q11.5-12.5 12.5-5V17Q12.5 20 9.5 20H-9.5Q-12.5 20-12.5 17V-5Q-11.5-12.5-3.5-14.5Z"/>'
        + '<path class="stk-line" stroke-width="2.2" d="M3.5-18Q9.5-19 9.3-11.5"/>'
        + lettera(t, 0, 11.5, 16, true),
    /* spada e badile dietro il casco: il lavoro di trincea */
    crossed: (t) => '<g transform="rotate(-45)"><path class="stk-line" stroke-width="1.9" d="M0-12V23M-3 23H3"/><path class="stk-fill" d="M-4.8-11V-19Q-4 -23.5 0-26Q4-23.5 4.8-19V-11Q0-8.8-4.8-11Z"/></g>'
        + '<g transform="rotate(45)"><path class="stk-line" stroke-width="1.7" d="M0-25V-14M-4.5-14.5H4.5"/><circle class="stk-fill" cy="-25" r="1.9"/><path class="stk-fill" d="M-2.2-14H2.2V18L0 25L-2.2 18Z"/></g>'
        + '<circle class="stk-cut" r="12.3"/>'
        + '<g transform="scale(.94)"><path class="stk-fill" d="M-10.5 1C-10.5-6.5-5-11 1-11C7.5-11 11-6 11 0C11 5 9 8.5 5.5 8.5C2.5 8.5 1 6.5.5 3.5H-9Q-10.5 3-10.5 1Z"/>'
        + '<path class="stk-line" stroke-width="1.5" d="M-9.5 3.5L-10.5 9.5Q-6 11.5 1.5 9.5M-10 6.5H.5M-5.5 3.5V10.5"/></g>'
        + lettera(t, 1.5, 0, 7, true),
    bench: () => '<path class="stk-line" stroke-width="2.2" d="M-19-10.5H19V-5H-19ZM-19-1.5H19V4H-19ZM-20.5 8H20.5V12H-20.5ZM-15 12V19.5M15 12V19.5M-15 4V8M15 4V8"/>'
        + '<path class="stk-fill" d="M-6.5-10.5V-14.5Q0-19 6.5-14.5V-10.5Z"/>',
    hammer: () => '<g transform="rotate(38)"><path class="stk-fill" d="M-2.4-9H2.4L3 21H-3ZM-14-19.5H-9.5L-8.5-18.5H8.5L9.5-19.5H14V-7.5H9.5L8.5-8.5H-8.5L-9.5-7.5H-14Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1.1" d="M-9.2-18.5V-8.5M9.2-18.5V-8.5M-3 11.5H3M-3 14.5H3"/></g>',
    hardhat: () => '<g transform="rotate(-8)"><path class="stk-line" stroke-width="2.6" d="M-16 7C-17-6-9-14.5 1-14.5C11-14.5 17-7 17 5"/>'
        + '<path class="stk-line" stroke-width="2.6" d="M-16.5 7Q-3 3.5 17 5L21.5 10Q22 13 18 13Q2 11-12 14.5Q-18 15.5-18.5 11Z"/>'
        + '<path class="stk-line" stroke-width="2" d="M-6.5 4.5C-8-5-5-11.5-1-14.5M4.5 4C4.5-5 3.5-11 1-14.5"/></g>',
    spoon: () => '<g transform="rotate(38)"><path class="stk-fill" d="M0-21C6-21 8.5-15.5 7.5-10C6.8-6 4-3.5 2.2-2.5L3 20Q0 22.5-3 20L-2.2-2.5C-4-3.5-6.8-6-7.5-10C-8.5-15.5-6-21 0-21Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1.2" d="M-4-15.5Q-4.7-9.5-1.5-6.5"/></g>',
    ball: () => '<path class="stk-fill" d="M0-21C9.5-13.5 9.5 13.5 0 21C-9.5 13.5-9.5-13.5 0-21Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1.6" d="M-5.8-11.5Q0-8.5 5.8-11.5M-5.8 11.5Q0 8.5 5.8 11.5M0-6V6M-2.5-4h5M-2.5-1.3h5M-2.5 1.3h5M-2.5 4h5"/>',
};
const marchio = (nome, t, x, y, s = 1) =>
    `<g transform="translate(${x} ${y}) scale(${s})">${(MARKS[nome] || MARKS.trophy)(t)}</g>`;

const numero = (s, o = {}) => word(s, { x: String(s).length < 3 ? 65 : 69, y: 36, h: 15.5, w: .53, sw: .2, gap: .1, maxw: 33, ...o });

/* Accanto a un numero i marchi larghi si stringono, o lo toccano. */
const SCALA = { crossed: .9, bench: .84, sweater: .9, hardhat: .86 };

/**
 * Gli impaginati. Accanto a ognuno, l'adesivo di Michigan da cui viene.
 * Ricevono `{ team, mark, text, word, top, sub }`.
 */
export const COMPOSITIONS = {
    /** ghiottone + 996: la vittoria. Mascotte, cucitura, numero in basso a destra. */
    win: (d) => CUCITURA + mascotte(d.team, 30, 31, 37) + numero(d.text, { y: 42 }),
    /** trofeo + 1004, brocca + 995, bus + 1015: un marchio e il suo numero. */
    markNum: (d) => marchio(d.mark, d.team, 30, 28, SCALA[d.mark] || .98)
        + numero(d.text),
    /** la brocca delle rivalità: accanto, la rivale battuta e l'anno. */
    rivalry: (d) => marchio('jug', d.team, 28, 28, .98)
        + numero(d.word, { x: 65, y: 27.5, h: 12.5, maxw: 34 }) + numero(d.text, { x: 65, y: 43, h: 11.5, maxw: 34 }),
    /** maglione, giubbotto: il marchio da solo. */
    mark: (d) => marchio(d.mark, d.team, 48, 28, 1.08),
    /** B1G / 1002: il pallone sui pali, sigla sopra e numero sotto la cintura. */
    band: (d) => '<path class="stk-line" stroke-width="2" d="M36 3.7V6.4M60 3.7V6.4M35 47.5V53M61 47.5V53" stroke-linecap="butt"/>'
        + '<path class="stk-line" stroke-width="2" d="M12 28C20 14.5 33 7.3 48 7.3S76 14.5 84 28C76 41.5 63 48.7 48 48.7S20 41.5 12 28ZM12 28H84"/>'
        + '<path class="stk-fill" d="M23 15.8L28.5 12V27H23ZM73 15.8L67.5 12V27H73Z"/>'
        + riga(d.top, { y: 25.3, h: 13, w: .62, sw: .21, slab: true, maxw: 34 })
        + riga(d.text, { y: 43.5, h: 12.5, w: .5, sw: .2, maxw: 36 }),
    /** CFP: il pallone in piedi, a contorno, e la sigla. */
    upright: (d) => '<path class="stk-line" stroke-width="1.9" d="M46 5C38.5 12 38.5 27 46 34M50 5C57.5 12 57.5 27 50 34"/>'
        + '<path class="stk-line" stroke-width="1.1" d="M46.5 6.5C42.5 13 42.5 26 46.5 32.5M49.5 6.5C53.5 13 53.5 26 49.5 32.5"/>'
        + '<path class="stk-line" stroke-width="1.5" d="M46.3 14.5h3.4M46.3 17.8h3.4M46.3 21.1h3.4M46.3 24.4h3.4"/>'
        + riga(d.word, { y: 47.5, h: 10, w: .6, sw: .2 }),
    /** THE GAME / 1001: parola piccola, parola grande con le grazie, numero. */
    game: (d) => riga(d.top, { y: 14.5, h: 7.5, w: .8, sw: .26, gap: .14 })
        + riga(d.word, { y: 32.5, h: 16, w: .9, sw: .24, slab: true, gap: .06, maxw: 70 })
        + riga(d.text, { y: 48.5, h: 13.5, w: .5, sw: .2 }),
    /** RAMPAGE / 2023: parola e annata, strette e alte. */
    wordYear: (d) => riga(d.word, { y: 30, h: 19, w: .5, sw: .17, gap: .13, maxw: 68 })
        + riga(d.text, { y: 46, h: 12.5, w: .5, sw: .18, gap: .13 }),
    /** GUARDIANS OF / VICTORY: riga piccola sopra, riga grande sotto. */
    stacked: (d) => riga(d.top, { y: 20, h: 9.5, w: .52, sw: .19, gap: .12, maxw: 56 })
        + riga(d.word, { y: 43, h: 20, w: .58, sw: .18, gap: .12, maxw: 72 }),
    /** (248): il prefisso di casa. Parentesi alte quanto l'adesivo. */
    parens: (d) => word('(', { x: 17, y: 41, h: 26, w: .72, sw: .19 }) + word(')', { x: 79, y: 41, h: 26, w: .72, sw: .19 })
        + riga(d.text, { y: 41, h: 26, w: .56, sw: .2, gap: .1, maxw: 50 }),
    /** MVP: maiuscole larghe e inclinate. */
    italic: (d) => riga(d.word, { y: 38, h: 20, w: .86, sw: .27, gap: .07, skew: 12, maxw: 74 }),
    /** RECORD: larghe, pesantissime, quasi chiuse. */
    record: (d) => riga(d.word, { y: 37.5, h: 20, w: .78, sw: .265, gap: .06, skew: 6, maxw: 80 }),
    /** ALL B1G: la parola in piedi di lato, prima lettera a contorno. */
    side: (d) => {
        const s = String(d.word);
        return `<g transform="rotate(-90 16.5 28)">${word(d.top, { x: 16.5, y: 31.5, h: 7, w: .8, sw: .25, gap: .14 })}</g>`
            + word(s[0], { x: 23, y: 39.5, h: 23, w: .6, sw: .27, anchor: 'start', outline: true })
            + word(s.slice(1), { x: 38, y: 39.5, h: 23, w: .62, sw: .22, gap: .09, anchor: 'start', maxw: 46 });
    },
    /** C: il capitano. Una lettera e basta. */
    letter: (d) => word(d.word || INIZIALE[d.team], { x: 48, y: 41, h: 26, w: 1.2, sw: .28, slab: true }),
    /** M ATTACK: lo stemma, con la fascia che lo taglia. */
    crest: (d) => '<path class="stk-fill" d="M48 2.8L54 6.5H67.5V28C67.5 40 59 48 48 53.5C37 48 28.5 40 28.5 28V6.5H42Z"/>'
        + '<path class="stk-line stk-line--cut" stroke-width="1.1" d="M48 5.7L53.2 8.9H65V28C65 38.5 57.5 45.7 48 50.7C38.5 45.7 31 38.5 31 28V8.9H42.8Z"/>'
        + lettera(d.team, 48, 21.5, 11.5, true)
        + '<path class="stk-cut" d="M19 23H77L73.5 30L77 37H19L22.5 30Z"/><path class="stk-fill" d="M20.8 24H75.2L72.3 30L75.2 36H20.8L23.7 30Z"/>'
        + word(d.word, { x: 48, y: 34.3, h: 8.6, w: .7, sw: .22, gap: .1, maxw: 44, cls: 'stk-type stk-type--cut' })
        + word(d.sub, { x: 48, y: 45, h: 6, w: .6, sw: .2, gap: .14, maxw: 18, cls: 'stk-type stk-type--cut' }),
    /** OUTLAND: la figura coi filetti di velocità sopra il nome. */
    flying: (d) => '<path class="stk-line" stroke-width="1.3" d="M20 13.5H34M16 18H33M14 22.5H33M18 27H36"/>'
        + `<g transform="translate(50 19) rotate(68) scale(.74)">${MARKS.ball()}</g>`
        + riga(d.word, { y: 42, h: 9.5, w: .74, sw: .23, gap: .1, maxw: 60 })
        + (d.sub ? riga(d.sub, { y: 49.5, h: 5, w: .8, sw: .22, gap: .2 }) : ''),
    /** #1, 3-0: solo un segno grande. */
    big: (d) => riga(d.word, { y: 41, h: 26, w: .7, sw: .19, gap: .1, maxw: 62 }),
};

/**
 * @param {Object} o
 * @param {string} o.team  - chiave squadra: dà tinte, mascotte e iniziale
 * @param {string} o.comp  - impaginato (COMPOSITIONS)
 * @param {string} [o.mark] [o.text] [o.word] [o.top] [o.sub]
 */
export function stickerSVG(o = {}) {
    const f = COMPOSITIONS[o.comp] || COMPOSITIONS.mark;
    return `<svg class="stk-svg" viewBox="0 0 96 56" style="${stickerColors(o.team)}" aria-hidden="true">`
        + `<path class="stk-film" d="${LENTE}"/><path class="stk-base" d="${LENTE}"/>`
        + '<path class="stk-shine" d="M6 23.5C17 11.2 31.5 4.2 48 4.2S79 11.2 90 23.5C78 13.5 64 8 48 8S18 13.5 6 23.5Z"/>' + f(o) + '</svg>';
}

/**
 * Il campione in carica: il die-cut del pallone CFP, l'unico pezzo che rompe la
 * forma, in mezzo alla parete come sul casco (Logos/SB-Champ-sticker.png).
 */
export function champStickerSVG() {
    return `<img class="stk-svg stk-champ-img" src="Logos/SB-Champ-sticker.png" alt="" aria-hidden="true"
                 onerror="this.style.display='none'">`;
}
