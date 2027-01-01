/**
 * College football dal vivo, da ESPN: graduatorie, tabellone dei playoff, classifiche delle conference, partite
 * della settimana. Solo memoria: cinque minuti (trenta secondi il tabellone, per le partite in corso).
 */
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football';
const memo = new Map();
function chiedi(url, ms = 3e5) {
    const c = memo.get(url);
    if (c && Date.now() - c.t < ms) return c.p;
    const p = fetch(url, { signal: AbortSignal.timeout(12000) }).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
        .catch(e => { memo.delete(url); console.warn('[college]', e.message); return null; });
    memo.set(url, { t: Date.now(), p });
    return p;
}

/** La stagione di college: comincia ad agosto, finisce a gennaio. */
export const stagioneCollege = (d = new Date()) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);
export const logoCollege = (id) => `https://a.espncdn.com/i/teamlogos/ncaa/500-dark/${id}.png`;
export const logoCollegeChiaro = (id) => `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`;
/** Le quattro conference che contano, poi le altre; gli id sono i `group` di ESPN. */
export const GRANDI = [['8', 'SEC'], ['5', 'Big Ten'], ['4', 'Big 12'], ['1', 'ACC']];

/** La graduatoria del comitato dei playoff; prima di novembre quella dei giornalisti (AP). */
export async function graduatoria() {
    const d = await chiedi(`${SITE}/rankings`), tutte = d?.rankings || [];
    const g = tutte.find(r => r.type === 'cfp' && r.ranks?.length) || tutte.find(r => r.type === 'ap') || tutte[0];
    if (!g?.ranks?.length) return null;
    return { cfp: g.type === 'cfp', anno: g.season?.year, righe: g.ranks.map(r => ({ rank: r.current, prima: r.previous, seed: r.seed || null, id: String(r.team.id), abbr: r.team.abbreviation, nome: r.team.nickname || r.team.location, color: r.team.color, rec: r.recordSummary, conf: r.conference || r.team.groups?.shortName || '' })) };
}

const squadra = (c) => (c?.team && c.team.abbreviation !== 'TBD' && +c.team.id > 0
    ? { id: String(c.team.id), abbr: c.team.abbreviation, nome: c.team.location || c.team.displayName, color: c.team.color || null, rank: c.curatedRank?.current <= 25 ? c.curatedRank.current : null, punti: c.score != null ? +c.score : null, vince: !!c.winner } : null);
const partita = (e) => {
    const c = e.competitions[0], t = c.status.type;
    return { id: e.id, data: e.date, stato: t.state, finita: !!t.completed, dettaglio: t.shortDetail, nota: c.notes?.map(n => n.headline).join(' ') || '', tv: c.broadcasts?.[0]?.names?.[0] || '', squadre: c.competitors.map(squadra) };
};

/* Il tabellone a dodici: chi puo' stare in ogni quarto, per testa di serie, dall'alto in basso. */
const QUARTI = [[1, 8, 9], [4, 5, 12], [3, 6, 11], [2, 7, 10]];

/** { primo: [4], quarti: [4], semi: [2], finale } oppure null se i playoff non hanno ancora un calendario. */
export async function tabellone(anno, G) {
    const d = await chiedi(`${SITE}/scoreboard?seasontype=3&week=999&dates=${anno}&limit=40`, 3e4);
    const P = (d?.events || []).filter(e => e.season?.year === anno).map(partita), cerca = (re) => P.filter(p => re.test(p.nota));
    const fr = cerca(/First Round/i), qf = cerca(/Quarterfinal/i), sf = cerca(/Semifinal/i), fin = cerca(/National Championship/i)[0] || null;
    if (!fr.length && !qf.length) return null;
    const semeDi = new Map((G?.cfp && G.anno === anno ? G.righe : []).filter(r => r.seed).map(r => [r.id, r.seed]));
    for (const p of P) for (const s of p.squadre) if (s) s.seme = semeDi.get(s.id) ?? s.rank;
    const gruppo = (p) => QUARTI.findIndex(q => p.squadre.some(s => s && q.includes(s.seme)));
    const metti = (v, n, dove) => {   // ognuna al suo posto; chi non ha ancora squadre riempie i buchi
        const posti = Array(n).fill(null), senza = [];
        for (const p of v) { const i = dove(p); if (i >= 0 && !posti[i]) posti[i] = p; else senza.push(p); }
        return posti.map(p => p || senza.shift() || null);
    };
    return { primo: metti(fr, 4, gruppo), quarti: metti(qf, 4, gruppo), semi: metti(sf, 2, p => { const g = gruppo(p); return g < 0 ? -1 : g >> 1; }), finale: fin };
}

/** Il tabellone come sarebbe oggi, dalle teste di serie del comitato. */
export function tabelloneDaSemi(G) {
    const s = (n) => { const r = G.righe.find(x => x.seed === n); return r ? { ...r, seme: n, punti: null } : null; };
    if (!G.cfp || !s(1) || !s(12)) return null;
    const p = (a, b) => ({ squadre: [s(a), b ? s(b) : null], stato: 'ipotesi' });
    return { ipotesi: true, primo: [p(8, 9), p(5, 12), p(6, 11), p(7, 10)], quarti: [p(1), p(4), p(3), p(2)], semi: [null, null], finale: null };
}

/** Le conference: [{ id, nome, righe: [{ id, abbr, nome, rec, conf }] }] */
export async function conference(anno) {
    const d = await chiedi(`https://site.web.api.espn.com/apis/v2/sports/football/college-football/standings?season=${anno}&level=3`);
    const voci = (c) => [...(c.standings?.entries || []), ...(c.children || []).flatMap(voci)];
    return (d?.children || []).map(c => ({
        id: String(c.id), nome: c.name.replace(/ Conference$/, ''),
        righe: voci(c).map(e => {
            const st = (n) => e.stats.find(s => s.type === n || s.name === n), conf = st('vsconf')?.displayValue || e.stats.find(s => /conf/i.test(s.name) && /^\d+-\d+/.test(s.displayValue))?.displayValue || '', rec = e.stats.find(s => s.name === 'overall')?.displayValue || '';
            return { id: String(e.team.id), abbr: e.team.abbreviation, nome: e.team.location, rec, conf };
        }).sort((a, b) => quota(b.conf) - quota(a.conf) || quota(b.rec) - quota(a.rec) || a.nome.localeCompare(b.nome)),
    })).filter(c => c.righe.length > 3);
}
const quota = (r) => { const [w, l] = r.split('-').map(Number); return w + l ? w / (w + l) + w / 1e4 : 0; };

/** Le partite della settimana con almeno una squadra in graduatoria, prima gli scontri diretti. */
export async function settimana() {
    const d = await chiedi(`${SITE}/scoreboard?groups=80&limit=100`, 6e4);
    if (d?.season?.type !== 2 && d?.leagues?.[0]?.season?.type?.type !== 2) return [];
    const peso = (p) => p.squadre.reduce((s, t) => s + (t.rank || 60), 0);
    return d.events.map(partita).filter(p => p.squadre.every(Boolean) && p.squadre.some(s => s.rank)).sort((a, b) => peso(a) - peso(b)).slice(0, 8);
}

export const notizieCollege = async () => ((await chiedi(`${SITE}/news?limit=12`))?.articles || []).map(a => ({ headline: a.headline, published: a.published, link: a.links?.web?.href })).filter(a => a.headline).slice(0, 8);
