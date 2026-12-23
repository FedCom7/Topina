/**
 * Il carattere degli adesivi, DISEGNATO e non scaricato.
 *
 * Sugli helmet sticker di Michigan lettere e numeri sono a blocco, con gli
 * angoli smussati, strette e alte: nessun font del sito ci somiglia. Ogni segno
 * è una linea di spessore costante su un riquadro W×H, quindi:
 *  - stringendo una parola si stringe la lettera, non lo spessore;
 *  - la larghezza si sa in anticipo, senza misurare a schermo né aspettare un font.
 */

/* Quanto scende il labbro di una lettera aperta (C, S, G). `z` = altezza dove sta
   il filo di fronte: la bocca resta aperta anche quando il carattere e' pesantissimo,
   e allora si accorcia lo smusso (`q`) invece di chiuderla. */
const bocca = (z, H, s, k) => Math.max(.01, Math.min(H * k, z - s * 1.4));

/* `W`, `H` = riquadro della linea di mezzo, `c` = smusso. La larghezza è in
   proporzione al segno normale. */
const GLIFI = {
    0: (W, H, c) => `M${c} 0H${W - c}L${W} ${c}V${H - c}L${W - c} ${H}H${c}L0 ${H - c}V${c}Z`,
    1: [.62, (W, H) => `M0 ${H * .16}H${W * .1}L${W * .55} 0V${H}M0 ${H}H${W * 1.1}`],
    2: (W, H, c) => `M0 ${H * .24}V${c}L${c} 0H${W - c}L${W} ${c}V${H * .4}L0 ${H * .84}V${H}H${W}`,
    3: (W, H, c) => `M0 ${H * .2}V${c}L${c} 0H${W - c}L${W} ${c}V${H / 2 - c}L${W - c} ${H / 2}H${W * .35}M${W - c} ${H / 2}L${W} ${H / 2 + c}V${H - c}L${W - c} ${H}H${c}L0 ${H - c}V${H * .8}`,
    4: [1.08, (W, H) => `M${W * .76} ${H}V0H${W * .6}L0 ${H * .7}H${W}`],
    5: (W, H, c) => `M${W} 0H0V${H * .43}H${W - c}L${W} ${H * .43 + c}V${H - c}L${W - c} ${H}H${c}L0 ${H - c}V${H * .8}`,
    6: (W, H, c) => `M${W} ${H * .2}V${c}L${W - c} 0H${c}L0 ${c}V${H - c}L${c} ${H}H${W - c}L${W} ${H - c}V${H * .45 + c}L${W - c} ${H * .45}H0`,
    7: (W, H) => `M0 ${H * .16}V0H${W}V${H * .16}L${W * .36} ${H}`,
    8: (W, H, c) => `M${c} 0H${W - c}L${W} ${c}V${H / 2 - c}L${W - c} ${H / 2}H${c}L0 ${H / 2 - c}V${c}ZM${c} ${H / 2}H${W - c}L${W} ${H / 2 + c}V${H - c}L${W - c} ${H}H${c}L0 ${H - c}V${H / 2 + c}Z`,
    9: (W, H, c) => `M0 ${H * .8}V${H - c}L${c} ${H}H${W - c}L${W} ${H - c}V${c}L${W - c} 0H${c}L0 ${c}V${H * .55 - c}L${c} ${H * .55}H${W}`,
    A: (W, H, c) => `M0 ${H}V${c * 1.3}L${c * 1.3} 0H${W - c * 1.3}L${W} ${c * 1.3}V${H}M0 ${H * .6}H${W}`,
    B: (W, H, c) => `M0 0V${H}M0 0H${W - c}L${W} ${c}V${H / 2 - c}L${W - c} ${H / 2}H0M${W - c} ${H / 2}L${W} ${H / 2 + c}V${H - c}L${W - c} ${H}H0Z`,
    C: (W, H, c, s) => { const b = Math.max(.01, Math.min(H * .27, H / 2 - s * .72)), q = Math.min(c, b); return `M${W} ${b}V${q}L${W - q} 0H${c}L0 ${c}V${H - c}L${c} ${H}H${W - q}L${W} ${H - q}V${H - b}`; },
    D: (W, H, c) => `M0 0H${W - c}L${W} ${c}V${H - c}L${W - c} ${H}H0Z`,
    E: [.88, (W, H) => `M${W} 0H0V${H}H${W}M0 ${H / 2}H${W * .8}`],
    F: [.86, (W, H) => `M${W} 0H0V${H}M0 ${H / 2}H${W * .8}`],
    G: (W, H, c, s) => { const b = bocca(H * .55, H, s, .25), q = Math.min(c, b); return `M${W} ${b}V${q}L${W - q} 0H${c}L0 ${c}V${H - c}L${c} ${H}H${W}V${H * .55}H${W * .55}`; },
    H: (W, H) => `M0 0V${H}M${W} 0V${H}M0 ${H / 2}H${W}`,
    I: [0, (W, H) => `M0 0V${H}`],
    J: (W, H, c) => `M${W} 0V${H - c}L${W - c} ${H}H${c}L0 ${H - c}V${H * .7}`,
    K: (W, H) => `M0 0V${H}M${W} 0V${H * .22}L${W * .3} ${H / 2}H0M${W * .3} ${H / 2}L${W} ${H * .78}V${H}`,
    L: [.86, (W, H) => `M0 0V${H}H${W}`],
    M: [1.45, (W, H) => `M0 ${H}V0L${W / 2} ${H * .6}L${W} 0V${H}`],
    N: [1.06, (W, H) => `M0 ${H}V0L${W} ${H}V0`],
    O: (W, H, c) => GLIFI[0](W, H, c),
    P: (W, H, c) => `M0 ${H}V0H${W - c}L${W} ${c}V${H * .55 - c}L${W - c} ${H * .55}H0`,
    R: (W, H, c) => `M0 ${H}V0H${W - c}L${W} ${c}V${H * .52 - c}L${W - c} ${H * .52}H0M${W * .5} ${H * .52}L${W} ${H * .8}V${H}`,
    S: (W, H, c, s) => { const b = bocca(H / 2, H, s, .22), q = Math.min(c, b); return `M${W} ${b}V${q}L${W - q} 0H${c}L0 ${c}V${H / 2 - c}L${c} ${H / 2}H${W - c}L${W} ${H / 2 + c}V${H - c}L${W - c} ${H}H${q}L0 ${H - q}V${H - b}`; },
    T: (W, H) => `M0 0H${W}M${W / 2} 0V${H}`,
    U: (W, H, c) => `M0 0V${H - c}L${c} ${H}H${W - c}L${W} ${H - c}V0`,
    V: [1.35, (W, H) => `M0 0V${H * .3}L${W / 2} ${H}L${W} ${H * .3}V0`],
    W: [1.6, (W, H, c) => `M0 0V${H - c}L${c} ${H}H${W / 2 - c}L${W / 2} ${H - c}V${H * .3}M${W / 2} ${H - c}L${W / 2 + c} ${H}H${W - c}L${W} ${H - c}V0`],
    X: [1.05, (W, H) => `M0 0V${H * .14}L${W} ${H * .86}V${H}M${W} 0V${H * .14}L0 ${H * .86}V${H}`],
    Y: [1.05, (W, H) => `M0 0V${H * .26}L${W / 2} ${H * .55}V${H}M${W} 0V${H * .26}L${W / 2} ${H * .55}`],
    Z: (W, H) => `M0 0H${W}V${H * .1}L0 ${H * .9}V${H}H${W}`,
    '(': [.42, (W, H) => `M${W} 0L0 ${H * .24}V${H * .76}L${W} ${H}`],
    ')': [.42, (W, H) => `M0 0L${W} ${H * .24}V${H * .76}L0 ${H}`],
    '+': [.8, (W, H) => `M0 ${H / 2}H${W}M${W / 2} ${H / 2 - W / 2}V${H / 2 + W / 2}`],
    '-': [.45, (W, H) => `M0 ${H / 2}H${W}`],
    '#': [1.1, (W, H) => `M${W * .3} 0V${H}M${W * .72} 0V${H}M0 ${H * .3}H${W}M0 ${H * .7}H${W}`],
    "'": [0, (W, H) => `M0 0V${H * .2}`],
};
/* Le grazie: i piedi (e le teste) dove il carattere «THE GAME» ha la mensola. */
const GRAZIE = {
    A: [[0, 1], [1, 1]], F: [[0, 1]], H: [[0, 0], [0, 1], [1, 0], [1, 1]], I: [[0, 0], [0, 1]], K: [[0, 0], [0, 1], [1, 0], [1, 1]],
    L: [[0, 0]], M: [[0, 1], [1, 1]], N: [[0, 0], [0, 1], [1, 0]], P: [[0, 1]], R: [[0, 1], [1, 1]],
    T: [[.5, 1]], U: [[0, 0], [1, 0]], X: [[0, 0], [1, 0], [0, 1], [1, 1]], Y: [[0, 0], [1, 0], [.5, 1]],
};
const n = (v) => +v.toFixed(2);

/**
 * Una parola come tracciato.
 * @param {string} s
 * @param {Object} o
 * @param {number} o.x,o.y  centro della parola e sua BASE
 * @param {number} o.h      altezza
 * @param {number} o.maxw   larghezza che non si supera (la parola si stringe)
 * @param {number} [o.w]    larghezza del segno / altezza (.5 = stretto)
 * @param {number} [o.sw]   spessore / altezza
 * @param {number} [o.gap]  aria fra i segni / altezza
 * @param {boolean} [o.slab] con le grazie
 * @param {number} [o.skew] inclinazione in gradi (MVP, RECORD)
 * @param {string} [o.anchor] 'middle' | 'start' | 'end'
 * @param {string} [o.cls]  'stk-type' (inchiostro) o 'stk-type stk-type--cut' (vuoto)
 * @param {boolean} [o.outline] solo contorno
 */
export function word(s, o) {
    const { x, y, h, maxw = 999, slab = false, skew = 0, anchor = 'middle', cls = 'stk-type', outline = false } = o;
    const testo = String(s).toUpperCase();
    let sw = h * (o.sw ?? .2);
    const gap = h * (o.gap ?? .1);
    const g = slab ? sw * .42 : 0;   // quanto sporge la grazia
    const lettere = [...testo].map(ch => {
        if (ch === ' ') return { ch, k: null };
        const v = GLIFI[ch];
        if (!v) return { ch, k: null };
        const [k, f] = Array.isArray(v) ? v : [1, v];
        return { ch, k, f, m: slab && GRAZIE[ch] ? g : 0 };
    });
    // larghezza del segno: quella chiesta, o quella che ci sta
    const spazio = h * .32;
    const kSum = lettere.reduce((a, l) => a + (l.k ?? 0), 0);
    const pezzi = lettere.filter(l => l.k != null).length;
    const largo = Math.abs(Math.tan(skew * Math.PI / 180)) * h;
    let base = h * (o.w ?? .5) - sw;
    const fisso = () => pezzi * sw + lettere.reduce((a, l) => a + (l.k == null ? spazio : 2 * l.m), 0) + gap * (lettere.length - 1);
    if (fisso() + kSum * base + largo > maxw) {
        base = (maxw - largo - fisso()) / Math.max(.01, kSum);
        // troppo stretta: si abbassa tutta la parola invece di chiudere le lettere
        if (base < sw * .75 && h > 4) return word(s, { ...o, h: h * .94 });
    }
    const tot = fisso() + kSum * base;
    let cx = anchor === 'start' ? x : anchor === 'end' ? x - tot : x - tot / 2;
    const H = h - sw, top = y - h + sw / 2;
    let d = '';
    for (const l of lettere) {
        if (l.k == null) { cx += spazio + gap; continue; }
        const W = l.k * base;
        const c = Math.min(sw * .62, W * .42, H * .2);
        const px = cx + l.m + sw / 2;
        let q = l.f(W, H, c, sw);
        if (l.m) for (const [a, b] of GRAZIE[l.ch]) q += `M${a * W - g} ${b * H}H${a * W + g}`;
        // da relativo al segno a posizione sull'adesivo
        q = q.replace(/([MLHV])([^MLHVZ]*)/g, (_, k, a) => {
            const v = a.trim().split(/[\s,]+/).map(Number);
            if (k === 'H') return `H${n(v[0] + px)}`;
            if (k === 'V') return `V${n(v[0] + top)}`;
            return `${k}${n(v[0] + px)} ${n(v[1] + top)}`;
        });
        d += q;
        cx += W + sw + 2 * l.m + gap;
    }
    const t = skew ? ` transform="translate(${n(x)} ${n(y - h / 2)}) skewX(${-skew}) translate(${n(-x)} ${n(-(y - h / 2))})"` : '';
    if (outline) return `<g${t}><path class="${cls}" stroke-width="${n(sw)}" d="${d}"/><path class="stk-type stk-type--cut" stroke-width="${n(sw * .42)}" d="${d}"/></g>`;
    return `<path class="${cls}" stroke-width="${n(sw)}"${t} d="${d}"/>`;
}
