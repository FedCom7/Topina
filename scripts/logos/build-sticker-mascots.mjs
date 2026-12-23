/**
 * Le mascotte a due tinte per gli adesivi, dai loghi SVG a livelli.
 *
 *   node scripts/logos/build-sticker-mascots.mjs   →  js/ui/sticker-mascots.js
 *
 * Sul casco di Michigan il ghiottone è UNA tinta sul fondo dell'adesivo, coi
 * dettagli lasciati vuoti. Qui ogni livello del logo diventa inchiostro (`i`) o
 * fondo (`p`), nell'ordine in cui sta nel logo.
 *
 * Capi e Lasers hanno l'inchiostro più scuro del fondo: chiaro resta chiaro.
 * Oscurus e Sommo hanno l'inchiostro più CHIARO del fondo: lì i ruoli si
 * scambiano, o il viso nel cappuccio verrebbe acceso e la felpa vuota.
 *
 * I pezzetti sotto MINIMO si buttano: a 30px non si vedono e pesano.
 * Va rilanciato dopo trace-logos.py.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const RADICE = new URL('../../', import.meta.url);
const MINIMO = 0.016;   // della larghezza del disegno
const LATO = 640;       // unità del disegno finale

const RUOLI = {
    capi: { ink: 'i', helmet: 'i', skin: 'p', trim: 'p', 'ring-blue': 'i', 'ring-red': 'i' },
    lasers: {
        ink: 'i', 'shell-deep': 'i', 'shell-dark': 'i', shell: 'i', 'shell-light': 'p', steel: 'p', 'steel-light': 'p',
        white: 'p', 'laser-amber': 'p', laser: 'p', 'lens-dark': 'i', 'lens-mid': 'p', lens: 'p',
    },
    oscurus: {
        ink: 'p', rim: 'i', 'hood-deep': 'p', 'hood-dark': 'i', hood: 'i', 'hood-light': 'i',
        'ball-dark': 'p', ball: 'i', 'ball-light': 'i', steel: 'i', white: 'i',
    },
    sommo: { ink: 'p', green: 'i', leather: 'i', skin: 'i', beard: 'i', white: 'i' },
};

/** I sottotracciati, coi punti assoluti: nel logo sono M assoluto + c/l/z relativi. */
function leggi(d) {
    const pezzi = [];
    let p = null, x = 0, y = 0;
    for (const [, cmd, args] of d.matchAll(/([Mclz])([^Mclz]*)/g)) {
        const n = (args.match(/-?(?:\d*\.\d+|\d+)/g) || []).map(Number);
        if (cmd === 'M') { [x, y] = n; p = { da: [x, y], segs: [] }; pezzi.push(p); }
        const passo = cmd === 'c' ? 6 : 2;
        if (cmd === 'c' || cmd === 'l') for (let i = 0; i < n.length; i += passo) {
            const s = [];
            for (let j = 0; j < passo; j += 2) s.push([x + n[i + j], y + n[i + j + 1]]);
            [x, y] = s.at(-1);
            p.segs.push(s);
        }
    }
    return pezzi;
}
const punti = (p) => [p.da, ...p.segs.map(s => s.at(-1))];
const box = (pp) => {
    const xs = pp.map(q => q[0]), ys = pp.map(q => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const esce = {};
for (const [key, ruoli] of Object.entries(RUOLI)) {
    const svg = readFileSync(new URL(`Team Logo/team_${key}.svg`, RADICE), 'utf8');
    const livelli = [...svg.matchAll(/<g id="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)]
        .filter(([, id]) => id !== 'edge')
        .map(([, id, dentro]) => {
            if (!ruoli[id]) throw new Error(`${key}: livello "${id}" senza ruolo`);
            return { r: ruoli[id], pezzi: [...dentro.matchAll(/ d="([^"]+)"/g)].flatMap(m => leggi(m[1])) };
        });
    // la misura è quella del disegno intero, non della tela quadrata
    const [x0, y0, x1, y1] = box(livelli.flatMap(l => l.pezzi.flatMap(punti)));
    const k = LATO / Math.max(x1 - x0, y1 - y0);
    const f = ([x, y]) => [Math.round((x - x0) * k), Math.round((y - y0) * k)];
    const scrivi = (p) => {
        let [cx, cy] = f(p.da), d = `M${cx} ${cy}`;
        for (const s of p.segs) {
            const q = s.map(f);
            const rel = q.flatMap(([x, y]) => [x - cx, y - cy]);
            [cx, cy] = q.at(-1);
            if (rel.every(v => v === 0)) continue;
            d += (s.length === 3 ? 'c' : 'l') + rel.join(' ').replace(/ -/g, '-');
        }
        return d + 'z';
    };
    const fuori = [];
    for (const l of livelli) {
        const d = l.pezzi.filter(p => {
            const [a, b, c, e] = box(punti(p));
            return Math.max(c - a, e - b) * k > LATO * MINIMO * 2 && Math.min(c - a, e - b) * k > LATO * MINIMO * .5;
        }).map(scrivi).join('');
        if (!d) continue;
        // i livelli vicini con lo stesso ruolo restano tracciati separati: evenodd
        // li bucherebbe a vicenda dove si toccano
        fuori.push([l.r, d]);
    }
    esce[key] = { w: Math.round((x1 - x0) * k), h: Math.round((y1 - y0) * k), d: fuori };
}

writeFileSync(new URL('js/ui/sticker-mascots.js', RADICE),
    `/* GENERATO da scripts/logos/build-sticker-mascots.mjs: non si corregge a mano.
   Le mascotte delle quattro squadre a due tinte: 'i' inchiostro, 'p' fondo. */
export const MASCOTS = ${JSON.stringify(esce)};
`);
for (const [k, v] of Object.entries(esce)) console.log(k, v.w, v.h, JSON.stringify(v).length);
