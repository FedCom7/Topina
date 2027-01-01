/**
 * I titolari delle 32 squadre → data/nfl/starters.json (pagina #nfl-rosters).
 *
 * Depth chart di oggi da ESPN core, nomi, maglie e infortuni dalla rosa ESPN. Dal browser sarebbero 64 richieste.
 *   squadre.KC = { fronte: '4-3', posti: { QB: [id, riserva, ...], LWR: [...], ... } }   (fino a 4 per posto)
 *   giocatori[id] = [nome, maglia, ruolo, anni in lega, stato ('' se sta bene)]
 *
 * Uso:  npm run build-nfl-starters
 */
import { readFile, writeFile } from 'node:fs/promises';
import { espn, aGruppi, NFL_ID } from './lib/espn.mjs';

const FILE = new URL('../data/nfl/starters.json', import.meta.url);
const oggi = new Date(), stagione = oggi.getMonth() + 1 >= 3 ? oggi.getFullYear() : oggi.getFullYear() - 1;
const vecchio = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => null);
const giocatori = {}, squadre = {}, saltate = [];

await aGruppi(Object.entries(NFL_ID), 6, async ([t, id]) => {
    const [dc, rosa] = await Promise.all([
        espn(`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/${stagione}/teams/${id}/depthcharts`),
        espn(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${id}/roster`),
    ]);
    const nomi = Object.fromEntries((rosa?.athletes || []).flatMap(g => g.items || []).map(a => [a.id, a]));
    const posti = {}; let fronte = '';
    for (const it of dc?.items || []) {
        const f = it.name.match(/(\d-\d) D/); if (f) fronte = f[1];
        for (const [k, p] of Object.entries(it.positions || {})) {
            // ESPN lascia in lista chi e' stato tagliato: vale solo chi e' ancora in rosa
            const file = [...p.athletes].sort((a, b) => a.rank - b.rank).map(a => ({ slot: a.slot, id: a.athlete.$ref.match(/athletes\/(\d+)/)?.[1] })).filter(a => nomi[a.id]);
            if (k === 'wr') {   // tre posti diversi, ognuno con la sua fila
                [...new Set(file.map(a => a.slot))].slice(0, 3).forEach((s, i) => { posti[`WR${i + 1}`] = file.filter(a => a.slot === s).slice(0, 4).map(a => a.id); });
            } else if (file.length) posti[k.toUpperCase()] = file.slice(0, 4).map(a => a.id);
        }
    }
    if (!posti.QB || Object.keys(posti).length < 18) { saltate.push(t); return; }
    for (const a of new Set(Object.values(posti).flat())) {
        const g = nomi[a], st = g.injuries?.[0]?.status || (g.status?.type !== 'active' ? g.status?.name : '') || '';
        giocatori[a] = [g.displayName, g.jersey || '', g.position?.abbreviation || '', g.experience?.years ?? null, st === 'Active' ? '' : st];
    }
    squadre[t] = { fronte, posti };
});

// una squadra che oggi non risponde resta com'era ieri
for (const t of saltate) if (vecchio?.stagione === stagione && vecchio.squadre[t]) { squadre[t] = vecchio.squadre[t]; for (const a of Object.values(squadre[t].posti).flat()) giocatori[a] ??= vecchio.giocatori[a]; }
if (Object.keys(squadre).length < 28) throw new Error(`solo ${Object.keys(squadre).length} squadre: file non riscritto`);
const inFila = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(FILE, JSON.stringify({ generatedAt: oggi.toISOString(), stagione, squadre: inFila(squadre), giocatori: inFila(giocatori) }));
console.log(`${Object.keys(squadre).length} squadre, ${Object.keys(giocatori).length} giocatori${saltate.length ? `, non rispondono: ${saltate.join(' ')}` : ''}`);
