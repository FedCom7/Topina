/** Le quattro rose di oggi per lo spogliatoio (js/ui/spogliatoio.js): numero di maglia dai roster NFL, punti di lega della stagione. In ordine di punti. */
import { buildSeasonModel } from '../sections/analysis.js?v=1012';
import { SEASONS_DESC } from '../data.js?v=601';
import { chiaveNome } from './depth-usage.js?v=2';

const NOMI = { capi: 'Capi dei Pianeti', lasers: 'Lasers', oscurus: 'Oscurus', sommo: 'Sommo' };
const giocata = (w) => w.pts !== 0 || Object.values(w.stats || {}).some(v => Number(v));

/** { anno, squadre }: la stagione piu' recente con le rose; `prima` = la squadra da mettere in testa. Il conto si rifa' ogni cinque minuti. */
let fatto = null, quando = 0;
export async function datiSpogliatoio(prima = '') {
    if (!fatto || Date.now() - quando > 3e5) { quando = Date.now(); fatto = ultimeRose(); fatto.catch(() => { fatto = null; }); }
    const { anno, squadre } = await fatto;
    return { anno, squadre: [...squadre].sort((a, b) => (b.key === prima) - (a.key === prima)) };
}
async function ultimeRose() {
    let errore;
    for (const anno of SEASONS_DESC.slice(0, 2)) {
        try { const squadre = await rose(anno); if (squadre.every(s => s.giocatori.length)) return { anno, squadre }; } catch (e) { errore = e; }
    }
    throw errore || new Error('nessuna rosa');
}
async function rose(anno) {
    const [model, roster] = await Promise.all([buildSeasonModel(anno), fetch(`data/nfl/roster_${anno}.json`).then(r => r.json())]);
    if (!model) throw new Error('season');
    const diSquadra = new Map(), ovunque = new Map();
    for (const [abbr, l] of Object.entries(roster.teams)) for (const r of l) { if (r.jersey == null) continue; const k = chiaveNome(r.name); diSquadra.set(`${abbr}|${k}`, r.jersey); if (['QB', 'RB', 'FB', 'WR', 'TE', 'K'].includes(r.pos)) ovunque.set(k, r.jersey); }
    let ultima = 0; for (const p of model.players.values()) for (const w of [...Object.keys(p.weeks), ...Object.keys(p.pending || {})]) ultima = Math.max(ultima, +w);
    const squadre = Object.keys(NOMI).map(key => ({ key, nome: NOMI[key], giocatori: [] }));
    for (const p of model.players.values()) {
        const oggi = p.pending?.[ultima] || p.weeks[ultima], s = squadre.find(q => q.key === oggi?.teamKey); if (!s) continue;
        const def = p.position === 'DEF', fatte = Object.values(p.weeks).filter(giocata), k = chiaveNome(p.name), punti = fatte.reduce((a, w) => a + w.pts, 0), pezzi = p.name.split(' ');
        s.giocatori.push({
            nome: p.name, pos: p.position, nfl: p.nflTeam || '', titolare: !!oggi.started, partite: fatte.length,
            cognome: def ? pezzi.at(-1) : pezzi.slice(1).join(' ') || p.name, numero: def ? 'D' : diSquadra.get(`${p.nflTeam}|${k}`) ?? ovunque.get(k) ?? null,
            punti, media: fatte.length ? punti / fatte.length : null,
        });
    }
    for (const s of squadre) s.giocatori.sort((a, b) => b.punti - a.punti);
    return squadre;
}
