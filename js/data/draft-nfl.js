/**
 * I draft NFL: le classi passate e il prossimo (data/nfl/draft/, scritti da scripts/build-nfl-draft.mjs) e, nei
 * giorni del draft, le scelte di ESPN mentre arrivano.
 */
import { canonAbbr } from './nfl-schedule.js?v=561';

const memo = new Map();
const json = (nome) => {
    if (!memo.has(nome)) memo.set(nome, fetch(`data/nfl/draft/${nome}.json`).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).catch(e => { memo.delete(nome); console.warn('[draft nfl]', nome, e.message); return null; }));
    return memo.get(nome);
};
export const prossimoDraft = () => json('next');

/** Dove e quando, a mano: ESPN non lo dice. Gli orari sono del primo giro, ora di New York. */
export const DOVE = { 2027: { da: '2027-04-29', a: '2027-05-01', quando: 'April 29 to May 1, 2027', citta: 'Washington, D.C.' } };

const CAMPI = ['giro', 'n', 'team', 'nome', 'pos', 'college', 'pb', 'ap', 'hof', 'partite', 'ultima', 'gsis'];
export async function classe(anno) {
    const d = await json(String(anno));
    return d ? d.picks.map(p => Object.fromEntries(CAMPI.map((k, i) => [k, p[i]]))) : null;
}

/** I ruoli di oggi e di ieri in otto famiglie. */
export const FAMIGLIE = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB'];
export function famiglia(pos) {
    const p = String(pos || '').toUpperCase();
    if (/^(QB|WR|TE)$/.test(p)) return p;
    if (/^(RB|HB|FB)$/.test(p)) return 'RB';
    if (/^(T|G|C|OT|OG|OL|IOL|LT|RT|LG|RG)$/.test(p)) return 'OL';
    if (/^(DE|DT|NT|DL|EDGE|IDL)$/.test(p)) return 'DL';
    if (/LB$/.test(p)) return 'LB';
    return /^(CB|S|DB|FS|SS|SAF)$/.test(p) ? 'DB' : 'ST';
}

/**
 * Il draft su ESPN: { stato: 'pre'|'in'|'post', scelte, sulTavolo }. Una scelta non ancora fatta ha `nome` vuoto.
 * Prima che l'ordine sia ufficiale le scelte sono un elenco vuoto.
 */
export async function draftEspn(anno) {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/draft?season=${anno}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`ESPN ${r.status}`);
    const d = await r.json(), T = new Map((d.teams || []).map(t => [String(t.id), canonAbbr(t.abbreviation)])), P = new Map((d.positions || []).map(p => [String(p.id), p.abbreviation]));
    const scelte = (d.picks || []).map(p => ({
        giro: p.round, n: p.overall, team: T.get(String(p.teamId)) || '', nome: p.athlete?.displayName || '', pos: P.get(String(p.athlete?.position?.id)) || '',
        college: p.athlete?.team?.shortDisplayName || p.athlete?.team?.location || '', foto: p.athlete?.headshot?.href || '', ceduta: !!p.traded, nota: p.tradeNote || '',
        rank: +(p.athlete?.attributes?.find(a => a.name === 'overall')?.displayValue || 0) || null,
    })).sort((a, b) => a.n - b.n);
    return { stato: d.status?.state || 'pre', giro: d.status?.round || 1, scelte, sulTavolo: scelte.find(s => !s.nome) || null };
}
