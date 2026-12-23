/**
 * Loghi Rivalry: gli stessi disegni di `Team Logo/team_<squadra>.svg` in cui
 * cambia UNA parte sola, il resto resta identico.
 *
 *     node scripts/logos/build-rivalry.mjs
 *
 * Scrive `Team Logo/team_<squadra>_rivalry.svg`. Va rilanciato dopo
 * trace-logos.py e quando cambia TEAM_PALETTE: le tinte di squadra vengono da
 * lì.
 */
import fs from 'node:fs';
import { TEAM_PALETTE } from '../../js/data/team-config.js';

const DIR = new URL('../../Team%20Logo/', import.meta.url);
// il rosso dei laser: non è un colore dei Lasers e vive solo in questo logo,
// per questo non sta in TEAM_PALETTE
const ROSSO = '#E8121C';
const W = '#FFFFFF', K = '#000000';

/** mix(a, b, .3): a con il 30% di b */
function mix(a, b, t) {
    const v = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [v(a), v(b)];
    return '#' + x.map((n, i) => Math.round(n + (y[i] - n) * t).toString(16).padStart(2, '0')).join('');
}

// solo i livelli che cambiano
const STILI = {
    // casco
    capi: (p) => ({ helmet: p.secondary }),
    // scritta, raggi e lente
    lasers: () => ({
        laser: ROSSO, 'laser-amber': mix(ROSSO, K, .25),
        lens: mix(ROSSO, W, .3), 'lens-mid': ROSSO, 'lens-dark': mix(ROSSO, K, .35),
    }),
    // tuta
    oscurus: (p) => ({
        hood: p.secondary, 'hood-light': mix(p.secondary, W, .4),
        'hood-dark': mix(p.secondary, K, .4), 'hood-deep': mix(p.secondary, K, .65),
    }),
    // divisa: il kelly green della maglia storica
    sommo: (p) => ({ green: p.throwback }),
};

for (const [k, stile] of Object.entries(STILI)) {
    let svg = fs.readFileSync(new URL(`team_${k}.svg`, DIR), 'utf8');
    for (const [id, colore] of Object.entries(stile(TEAM_PALETTE[k]))) {
        const prima = svg;
        svg = svg.replace(new RegExp(`<g id="${id}" fill="[^"]+"`), `<g id="${id}" fill="${colore}"`);
        if (svg === prima) throw new Error(`${k}: il livello ${id} non c'è`);
    }
    fs.writeFileSync(new URL(`team_${k}_rivalry.svg`, DIR), svg);
    console.log(k, Math.round(svg.length / 1024), 'KB');
}
