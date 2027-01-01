// Icona dell'app (home del telefono, tab del browser): quattro vernici ancora
// bagnate, in diagonale, che si toccano.
//
// Un colore per squadra: in alto a sinistra il campione del Super Bowl della
// stagione scorsa, poi le altre per classifica di regular season.
// Legge solo data/fantasy/, nessuna rete. Va rilanciato a fine stagione:
//   npm run build-app-icon [anno]
// Scrive in icons/ e il sito le legge da <head> (index.html) e dal manifest:
// quando cambiano, alzare la loro ?v= in tutti e due.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { TEAM_PALETTE } from '../js/data/team-config.js';
import { dipingi, tinteIcona } from '../js/ui/icon-paint.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'icons');

// Chiave Firebase -> squadra in TEAM_PALETTE.
const SQUADRE = { 'Capi dei Pianeti': 'capi', lasers: 'lasers', riccardo97com: 'oscurus', FedCom: 'sommo' };

// Come getSeasonConfig() in js/data.js (che non si puo' importare da node:
// tira dentro Firebase da CDN).
const cfg = (y) => (y === 2021
    ? { reg: 16, po: 17, sb: 18 }
    : { reg: 15, po: 16, sb: 17 });

const load = (y) => JSON.parse(readFileSync(join(ROOT, `data/fantasy/fantasy_data_${y}.json`), 'utf8'));
const score = (t) => parseFloat(t.score) || 0;
const winner = (m) => (score(m.team1) > score(m.team2) ? m.team1.name : m.team2.name);
const played = (m) => score(m.team1) > 0 || score(m.team2) > 0;

/** { champion, order } oppure null se la stagione non e' chiusa. */
function season(y) {
    const c = cfg(y);
    const data = load(y);
    const wk = (n) => (data.weeks[String(n)]?.matchups || []);
    const po = wk(c.po);
    const sb = wk(c.sb);
    if (po.length < 2 || !po.every(played) || !sb.some(played)) return null;
    const finalists = new Set(po.map(winner));
    const final = sb.find((m) => finalists.has(m.team1.name) && finalists.has(m.team2.name));
    if (!final || !played(final)) return null;
    const champion = winner(final);

    const t = {};
    for (let w = 1; w <= c.reg; w++) {
        for (const m of wk(w)) {
            if (!played(m)) continue;
            for (const [a, b] of [[m.team1, m.team2], [m.team2, m.team1]]) {
                const r = (t[a.name] ||= { name: a.name, w: 0, pf: 0 });
                r.pf += score(a);
                if (score(a) > score(b)) r.w++;
            }
        }
    }
    const order = Object.values(t)
        .filter((r) => r.name !== champion)
        .sort((a, b) => b.w - a.w || b.pf - a.pf)
        .map((r) => r.name);
    return { champion, order };
}

const years = readdirSync(join(ROOT, 'data/fantasy'))
    .map((f) => +f.match(/fantasy_data_(\d+)\.json/)?.[1]).filter(Boolean).sort((a, b) => b - a);
const wanted = process.argv[2] ? [+process.argv[2]] : years;
let year, res;
for (const y of wanted) { res = season(y); if (res) { year = y; break; } }
if (!res) throw new Error('Nessuna stagione chiusa trovata');
const stack = [res.champion, ...res.order];
if (stack.some((n) => !SQUADRE[n]) || stack.length !== 4) throw new Error(`Squadre inattese: ${stack}`);
console.log(`Stagione ${year}: campione ${res.champion}, poi ${res.order.join(' > ')}`);

// ---- disegno -------------------------------------------------------------
// La pittura e' in js/ui/icon-paint.js, la stessa del banco preview.html#icon.
// Si dipinge piu' grande e si fa la media dei punti: cosi' le setole restano
// pulite anche a 32. L'icona riempie tutto il quadrato: iOS e Android la
// ritagliano a modo loro; solo la linguetta del browser ha gli angoli tondi.
const MANO = 'fusa';
const tinte = tinteIcona(TEAM_PALETTE, stack.map((n) => SQUADRE[n]));

function punti(lato, tonda) {
    const k = Math.ceil(1024 / lato), P = lato * k, q = dipingi(MANO, tinte, P), R = P * 0.22;
    const out = Buffer.alloc(lato * lato * 4);
    for (let y = 0; y < lato; y++) for (let x = 0; x < lato; x++) {
        let r = 0, g = 0, b = 0, n = 0;
        for (let j = y * k; j < (y + 1) * k; j++) for (let i = x * k; i < (x + 1) * k; i++) {
            const dx = Math.max(R - i - 0.5, i + 0.5 - P + R, 0), dy = Math.max(R - j - 0.5, j + 0.5 - P + R, 0);
            if (tonda && dx * dx + dy * dy > R * R) continue;
            const o = (j * P + i) * 4; r += q[o]; g += q[o + 1]; b += q[o + 2]; n++;
        }
        if (n) out.set([r / n, g / n, b / n, 255 * n / (k * k)].map(Math.round), (y * lato + x) * 4);
    }
    return out;
}

/** PNG a 8 bit: senza trasparenza se l'icona e' piena (iOS la vuole cosi'). */
function png(lato, tonda = false) {
    const p = punti(lato, tonda), c = tonda ? 4 : 3, righe = Buffer.alloc(lato * (lato * c + 1));
    for (let y = 0; y < lato; y++) {
        const o = y * (lato * c + 1); righe[o] = 1; // filtro Sub: differenza col punto a sinistra
        for (let x = 0; x < lato; x++) for (let z = 0; z < c; z++) righe[o + 1 + x * c + z] = p[(y * lato + x) * 4 + z] - (x ? p[(y * lato + x - 1) * 4 + z] : 0);
    }
    const pezzo = (tipo, dati) => {
        const corpo = Buffer.concat([Buffer.from(tipo), dati]), lungo = Buffer.alloc(4), crc = Buffer.alloc(4);
        lungo.writeUInt32BE(dati.length); crc.writeUInt32BE(crc32(corpo)); return Buffer.concat([lungo, corpo, crc]);
    };
    const testa = Buffer.alloc(13); testa.writeUInt32BE(lato, 0); testa.writeUInt32BE(lato, 4); testa[8] = 8; testa[9] = tonda ? 6 : 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo('IHDR', testa), pezzo('IDAT', deflateSync(righe, { level: 9 })), pezzo('IEND', Buffer.alloc(0))]);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'apple-touch-icon.png'), png(180)); // iOS arrotonda da solo
writeFileSync(join(OUT, 'icon-192.png'), png(192));
writeFileSync(join(OUT, 'icon-512.png'), png(512));
writeFileSync(join(OUT, 'favicon-32.png'), png(32, true));
writeFileSync(join(OUT, 'favicon-64.png'), png(64, true));
writeFileSync(join(OUT, 'preview.png'), png(512, true));
console.log('Scritte le icone in icons/');
