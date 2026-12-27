/**
 * Tutti i risultati delle rivalita' NFL → data/nfl/rivalries.json (pagina #nfl-rivalries).
 *
 *   node scripts/build-nfl-rivalries.mjs           riscrive dal 1999 a oggi, piu' le prossime partite
 *   node scripts/build-nfl-rivalries.mjs --check   controlla i punteggi citati nei testi
 *
 * Fino al 1998 le partite restano quelle gia' nel file: raccolte una volta dalle tabelle di Wikipedia
 * il 27/12/2026, coi totali uguali al bilancio ufficiale di ogni serie. Dal 1999 comanda nflverse.
 *
 * { "CHI-GB": { g: [[stagione, punti A, punti B, casa, playoff]], n: [[data, week, casa]] } }
 * casa: 0 = A, 1 = B, 2 = campo neutro o non noto. Dentro una stagione prima del 1999 l'ordine e' ignoto.
 */
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../data/nfl/rivalries.json', import.meta.url);
const CSV = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
const SIGLE = { LA: 'LAR', STL: 'LAR', OAK: 'LV', SD: 'LAC' };
const dati = JSON.parse(await readFile(FILE, 'utf8'));

if (process.argv.includes('--check')) {
    const { RIVALITA } = await import('data:text/javascript,' + encodeURIComponent(await readFile(new URL('../js/data/rivalita-nfl.js', import.meta.url), 'utf8')));
    let male = 0;
    const no = (...v) => { male++; console.log('NO', ...v); };
    for (const x of RIVALITA) {
        if (!dati[x.id]) { no(x.id, 'manca nel JSON'); continue; }
        for (const [y, chi, p, titolo] of x.momenti) {
            if (!p) continue;
            const [su, giu] = p.split('–').map(Number);
            if (!dati[x.id].g.some(([s, a, b]) => s === y && (chi === null ? a === su && b === giu : chi === x.a ? a === su && b === giu : b === su && a === giu)))
                no(x.id, y, chi, p, titolo, JSON.stringify(dati[x.id].g.filter(g => g[0] === y)));
        }
    }
    console.log(male ? `${male} da correggere` : `${RIVALITA.length} rivalita', punteggi a posto`);
    process.exit(male ? 1 : 0);
}

const res = await fetch(CSV);
if (!res.ok) throw new Error(`nflverse risponde ${res.status}`);
const [testa, ...righe] = (await res.text()).trim().split('\n').map(l => l.split(','));   // le prime colonne non hanno virgole
const c = Object.fromEntries(testa.map((k, i) => [k, i]));
const partite = righe.map(l => ({ y: +l[c.season], tipo: l[c.game_type], w: +l[c.week], d: l[c.gameday], h: SIGLE[l[c.home_team]] || l[c.home_team], v: SIGLE[l[c.away_team]] || l[c.away_team],
    ph: l[c.home_score], pv: l[c.away_score], neutro: l[c.location] === 'Neutral' }));
if (partite.length < 7000) throw new Error(`solo ${partite.length} partite: file incompleto`);

for (const [id, r] of Object.entries(dati)) {
    const [a, b] = id.split('-'), mie = partite.filter(p => (p.h === a && p.v === b) || (p.h === b && p.v === a)).sort((x, z) => x.d.localeCompare(z.d));
    const casa = (p) => (p.neutro ? 2 : p.h === a ? 0 : 1), giocata = (p) => p.ph !== '' && p.pv !== '' && p.ph !== 'NA';
    r.g = [...r.g.filter(g => g[0] < 1999), ...mie.filter(giocata).map(p => [p.y, +(p.h === a ? p.ph : p.pv), +(p.h === a ? p.pv : p.ph), casa(p), p.tipo === 'REG' ? 0 : 1])];
    r.n = mie.filter(p => !giocata(p)).map(p => [p.d, p.w, casa(p)]);
}
await writeFile(FILE, `{\n${Object.entries(dati).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`);
console.log(Object.keys(dati).length, "rivalita',", Object.values(dati).reduce((s, r) => s + r.g.length, 0), 'partite');
