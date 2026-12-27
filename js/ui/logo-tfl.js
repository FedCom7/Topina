/**
 * Lo scudo della Topina Football League. Parte da quello NFL, col significato di ogni parte portato da noi, ma sagoma, lettere e
 * colori sono nostri (niente marchi: l'utente non ha i diritti, e ha scartato la copia dello scudo NFL con le lettere cambiate).
 *   le strisce   NFL: rosse e bianche, fino agli anni '60   qui: le quattro barre della lega, nel loro ordine
 *   le lettere   NFL                                  qui: TFL, da maglia universitaria
 * Stelle e pallone c'erano: l'utente li ha fatti togliere, e la scritta e' cresciuta al loro posto.
 * Le lettere sono disegnate dritte su una griglia e poi curvate fra l'arco in alto e la punta in basso: niente webfont.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';

const ORDINE = ['oscurus', 'capi', 'lasers', 'sommo'];
const NERO = '#12141A', ROSSO = '#C4161C', C = 192;
const n1 = (v) => Math.round(v * 10) / 10;
/* La sagoma, e la stessa piu' stretta di `r` per i bordi: arco in alto, fianchi dritti, punta. */
const sagoma = (r = 0) => {
    const s = 38 + r, d = 346 - r, a = 52 + r * .9, p = 366 - r * 1.15;
    return `M${s} ${a}Q${C} ${4 + r} ${d} ${a}V${236 - r * .3}C${d} ${308 - r * .5} ${276 - r * .4} ${330 - r} ${C} ${p}C${108 + r * .4} ${330 - r} ${s} ${308 - r * .5} ${s} ${236 - r * .3}Z`;
};
const arco = (x, y) => y + .00125 * (x - C) ** 2;                                       // parallela al bordo in alto
const punta = (x) => { const d = Math.abs(x - C); return 329 - .26 * d - .0019 * d * d; };   // parallela alla punta

/* Griglia: x in unita', y da 0 (cima) a 1 (base). Aste 33, grazie squadrate. */
const LETTERE = [
    [94, [[0, 0], [94, 0], [94, .36], [79, .36], [73, .205], [63.5, .205], [63.5, .845], [77, .845], [77, 1], [17, 1], [17, .845], [30.5, .845], [30.5, .205], [21, .205], [15, .36], [0, .36]]],
    [88, [[0, 0], [88, 0], [88, .35], [73, .35], [67, .195], [46, .195], [46, .425], [54, .425], [54, .345], [68, .345], [68, .665], [54, .665], [54, .585], [46, .585], [46, .85], [60, .85], [60, 1], [0, 1], [0, .85], [13, .85], [13, .15], [0, .15]]],
    [88, [[0, 0], [60, 0], [60, .155], [46, .155], [46, .795], [67, .795], [73, .60], [88, .60], [88, 1], [0, 1], [0, .845], [13, .845], [13, .155], [0, .155]]],
];
function scritta(cima, da, a) {
    const ARIA = 8, largo = LETTERE.reduce((s, l) => s + l[0], ARIA * 2), z = (a - da) / largo; let x0 = da, out = '';
    for (const [w, p] of LETTERE) {
        const q = [];
        p.forEach(([x, y], i) => {      // i lati si spezzano, cosi' curvano davvero
            const [x1, y1] = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.abs(x1 - x) / 6));
            for (let k = 0; k < n; k++) { const X = x0 + (x + (x1 - x) * k / n) * z, Y = y + (y1 - y) * k / n, su = arco(X, cima); q.push(`${n1(X)} ${n1(su + (punta(X) - su) * Y)}`); }
        });
        out += `M${q.join('L')}Z`; x0 += (w + ARIA) * z;
    }
    return out;
}
/**
 * `chiaro` = lettere rosse su bianco; `oro` = la versione dei campioni in carica, con la fascia di un oro solo. Tela 384x384.
 */
export function logoTFL({ chiaro = false, oro = false, id = 'tfl' } = {}) {
    const barre = oro ? Array(4).fill('#F6C64C') : ORDINE.map(k => TEAM_PALETTE[k].identity);
    const campo = oro ? '#2B1C05' : chiaro ? '#fff' : NERO, testo = oro ? '#F6C64C' : chiaro ? ROSSO : '#fff', bordo = oro ? '#F6C64C' : '#fff', nero = oro ? '#2B1C05' : NERO;
    const L = 77, FASCIA = 104, via = scritta(FASCIA + 17, 70, 314), giu = `M0 0H384V${n1(arco(384, FASCIA))}Q${C} ${n1(2 * FASCIA - arco(384, FASCIA))} 0 ${n1(arco(0, FASCIA))}Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 384 384" role="img" aria-label="Topina Football League">
        <defs><clipPath id="${id}-s"><path d="${sagoma(17)}"/></clipPath><clipPath id="${id}-c"><path d="${giu}"/></clipPath></defs>
        <path d="${sagoma(-13)}" fill="${nero}"/><path d="${sagoma(-4)}" fill="${bordo}"/><path d="${sagoma(9)}" fill="${nero}"/>
        <g clip-path="url(#${id}-s)"><path d="M0 0H384V384H0Z" fill="${campo}"/>
            <g clip-path="url(#${id}-c)">${barre.map((c, i) => `<path d="M${38 + i * L} 0h${L + .5}V200h-${L + .5}Z" fill="${c}"/>`).join('')}</g>
            <path d="M0 ${n1(arco(0, FASCIA))}Q${C} ${n1(2 * FASCIA - arco(0, FASCIA))} 384 ${n1(arco(384, FASCIA))}" fill="none" stroke="${bordo}" stroke-width="7"/></g>
        <path d="${via}" fill="${testo}"/></svg>`;
}
