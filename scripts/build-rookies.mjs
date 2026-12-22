/**
 * Chi era rookie NFL e in che anno, per i record di All-Time Stats.
 *
 * roster_{Y}.json (nflverse) ha `rookieYear`, ma pesa ~800 KB a stagione: la
 * pagina ne dovrebbe scaricare otto. Qui si tiene solo "nome|ruolo" -> anni,
 * per i ruoli fantasy. Niente rete.
 *
 *   node scripts/build-rookies.mjs   ->  data/model/rookies.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chiaveNome } from '../js/data/depth-usage.js';

const RUOLI = new Set(['QB', 'RB', 'FB', 'WR', 'TE', 'K']);
const PRIMO = 2019;     // prima stagione della lega
const trovati = {};
for (const f of readdirSync('data/nfl').filter(x => /^roster_\d{4}\.json$/.test(x)).sort()) {
    const { teams } = JSON.parse(readFileSync(`data/nfl/${f}`, 'utf8'));
    for (const p of Object.values(teams).flat()) {
        if (!RUOLI.has(p.pos) || !(p.rookieYear >= PRIMO)) continue;
        const k = `${chiaveNome(p.name)}|${p.pos === 'FB' ? 'RB' : p.pos}`;
        (trovati[k] ||= new Set()).add(p.rookieYear);
    }
}
const players = Object.fromEntries(Object.keys(trovati).sort().map(k => [k, [...trovati[k]].sort()]));
writeFileSync('data/model/rookies.json', JSON.stringify({ generatedAt: new Date().toISOString(), players }));
console.log(`rookies.json: ${Object.keys(players).length} giocatori, ${Object.values(players).filter(a => a.length > 1).length} omonimi o anni doppi`);
