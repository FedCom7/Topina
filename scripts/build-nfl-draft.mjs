/**
 * I draft NFL della pagina #nfl-draft → data/nfl/draft/.
 *
 *   {Y}.json     una classe dal 1980 (nflverse draft_picks): [giro, scelta, squadra, nome, ruolo, college, Pro Bowl,
 *                All-Pro, Hall of Fame, partite, ultima stagione, gsis]
 *   next.json    il prossimo draft: prospetti ESPN con graduatoria, giudizio e statistiche di college, e l'ordine
 *                del primo giro se la stagione finisse oggi
 *
 * L'ordine: prima chi e' fuori dai playoff, dal record peggiore (a pari record il calendario piu' facile), poi chi
 * e' dentro. A playoff cominciati si va per turno di eliminazione. Quando ESPN pubblica le scelte vere la pagina usa
 * quelle e questo ordine non si vede piu'.
 *
 * Uso:  npm run build-nfl-draft
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, canonAbbr, loadCsv, num, parseCsv } from './lib/nflverse.mjs';
import { espn, aGruppi, NFL_ID } from './lib/espn.mjs';

const OUT = path.join(ROOT, 'data', 'nfl', 'draft'), DAL = 1980;
const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues';
const PFR = { GNB: 'GB', KAN: 'KC', NOR: 'NO', NWE: 'NE', SFO: 'SF', TAM: 'TB', PHO: 'ARI', CRD: 'ARI', RAI: 'LV', RAM: 'LAR', SDG: 'LAC', LVR: 'LV', OTI: 'TEN', CLT: 'IND', HTX: 'HOU', RAV: 'BAL' };
const sigla = (t) => canonAbbr(PFR[t] || t);

/* Prime scelte cedute, a mano: nflverse pubblica gli scambi con mesi di ritardo. Di chi era → di chi e'.
   Fonti (1 gennaio 2027): espn.com/nfl/story/_/id/49794361 e Wikipedia, "2027 NFL draft". */
const CEDUTE = {
    2027: {
        scelte: { CHI: 'TEN', JAX: 'PHI', IND: 'NYJ', LAR: 'CLE' },
        // i Jets prendono la prima delle due, Dallas tiene l'altra
        migliore: [{ fra: ['DAL', 'GB'], prima: 'NYJ', dopo: 'DAL' }],
    },
};

/* Le statistiche che raccontano un ruolo, coi nomi di ESPN. */
const ATTACCO = { QB: [['passingYards', 'pass yds'], ['passingTouchdowns', 'TD'], ['interceptions', 'INT'], ['completionPct', 'cmp %']], RB: [['rushingYards', 'rush yds'], ['rushingTouchdowns', 'TD'], ['yardsPerRushAttempt', 'per carry']], WR: [['receptions', 'catches'], ['receivingYards', 'yds'], ['receivingTouchdowns', 'TD']] };
ATTACCO.TE = ATTACCO.WR;
const DIFESA = [['totalTackles', 'tackles'], ['sacks', 'sacks'], ['interceptions', 'INT'], ['passesDefended', 'passes defended']];

async function statistiche(id, pos) {
    const d = id && await espn(`https://site.web.api.espn.com/apis/common/v3/sports/football/college-football/athletes/${id}/overview`);
    const s = d?.statistics, anno = s?.splits?.filter(x => /^\d{4}$/.test(x.displayName)).sort((a, b) => b.displayName - a.displayName)[0];
    if (!anno) return null;
    const voci = (ATTACCO[pos] || (/^(OT|OG|C|G|T|OL|IOL|K|P|LS)$/.test(pos) ? [] : DIFESA))
        .map(([n, e]) => [anno.stats[s.names.indexOf(n)], e]).filter(([v]) => v != null && v !== '0' && v !== '0.0' && v !== '-');
    return voci.length ? { anno: +anno.displayName, voci } : null;
}

async function prospetti(anno) {
    const pagine = [];
    for (let p = 1, n = 1; p <= n; p++) {
        const d = await espn(`${CORE}/nfl/seasons/${anno}/draft/athletes?limit=100&page=${p}`);
        if (!d) break;
        n = d.pageCount; pagine.push(...d.items.map(i => i.$ref.replace('http:', 'https:')));
    }
    const scuole = new Map();
    const scuola = (ref) => { const u = ref?.replace('http:', 'https:'); if (!u) return null; if (!scuole.has(u)) scuole.set(u, espn(u)); return scuole.get(u); };
    const tutti = await aGruppi(pagine, 8, async (u) => {
        const a = await espn(u); if (!a) return null;
        const att = Object.fromEntries((a.attributes || []).map(x => [x.name, x.value])), t = await scuola(a.team?.$ref);
        const cid = a.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1] || null, pos = a.position?.abbreviation || '';
        return {
            id: a.id, cid, nome: a.displayName, pos, rank: att.overall || null, posRank: att.rank || null, voto: att.grade || null,
            alt: a.displayHeight || null, peso: a.weight || null, team: t ? { id: t.id, abbr: t.abbreviation, nome: t.location, color: t.color || null } : null,
            nota: (a.analysis?.find(x => x.type === 'predraft')?.text || '').replace(/<[^>]+>/g, '').replace(/\s*--\s*[^-]{3,40}$/, '').trim() || null,
            stat: await statistiche(cid, pos),
        };
    });
    return tutti.filter(p => p?.nome && p.rank).sort((a, b) => a.rank - b.rank);
}

/** L'ordine del primo giro con i risultati di oggi. `anno` = draft, quindi stagione precedente. */
async function ordine(anno) {
    const r = await fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv'); if (!r.ok) throw new Error(`games.csv ${r.status}`);
    const S = anno - 1, gare = parseCsv(await r.text()).filter(g => +g.season === S).map(g => ({ tipo: g.game_type, h: canonAbbr(g.home_team), a: canonAbbr(g.away_team), ph: num(g.home_score), pa: num(g.away_score) }));
    const T = Object.fromEntries(Object.keys(NFL_ID).map(t => [t, { t, w: 0, l: 0, p: 0, avv: [] }])), reg = gare.filter(g => g.tipo === 'REG');
    if (reg.length < 200) return null;
    for (const g of reg) {
        T[g.h].avv.push(g.a); T[g.a].avv.push(g.h);
        if (g.ph == null || g.pa == null) continue;
        if (g.ph === g.pa) { T[g.h].p++; T[g.a].p++; } else { T[g.ph > g.pa ? g.h : g.a].w++; T[g.ph > g.pa ? g.a : g.h].l++; }
    }
    const somma = (v) => { const w = v.reduce((s, x) => s + x.w + x.p / 2, 0), n = v.reduce((s, x) => s + x.w + x.l + x.p, 0); return n ? w / n : 0; };
    for (const x of Object.values(T)) { x.pct = somma([x]); x.sos = somma(x.avv.map(o => T[o])); }
    if (!reg.some(g => g.ph != null)) return null;
    const cl = await espn(`https://site.api.espn.com/apis/v2/sports/football/nfl/standings?season=${S}`);
    const semi = new Set((cl?.children || []).flatMap(c => c.standings?.entries || []).filter(e => { const s = e.stats.find(x => x.name === 'playoffSeed')?.value; return s && s <= 7; }).map(e => canonAbbr(e.team.abbreviation)));
    if (semi.size !== 14) throw new Error(`${semi.size} squadre ai playoff invece di 14`);
    const TURNI = { WC: 1, DIV: 2, CON: 3, SB: 4 }, turno = (t) => {
        if (!semi.has(t)) return 0;
        const fuori = gare.find(g => TURNI[g.tipo] && g.ph != null && g.ph !== g.pa && (g.ph > g.pa ? g.a : g.h) === t);
        return fuori ? TURNI[fuori.tipo] : 5;   // 5 = ancora in corsa
    };
    const fila = Object.values(T).map(x => ({ ...x, turno: turno(x.t) })).sort((a, b) => a.turno - b.turno || a.pct - b.pct || a.sos - b.sos);
    const C = CEDUTE[anno] || { scelte: {} }, di = Object.fromEntries(fila.map(x => [x.t, C.scelte[x.t] || x.t]));
    for (const m of C.migliore || []) { const v = [...m.fra].sort((a, b) => fila.findIndex(x => x.t === a) - fila.findIndex(x => x.t === b)); di[v[0]] = m.prima; di[v[1]] = m.dopo; }
    return { stagione: S, chiusa: reg.every(g => g.ph != null), righe: fila.map(x => ({ di: di[x.t], da: x.t === di[x.t] ? null : x.t, rec: `${x.w}-${x.l}${x.p ? `-${x.p}` : ''}`, sos: +x.sos.toFixed(3), dentro: x.turno > 0 })) };
}

/** Scrive solo se cambia qualcosa oltre all'ora. */
async function scrivi(nome, dati) {
    const f = path.join(OUT, nome), vecchio = await readFile(f, 'utf8').then(JSON.parse).catch(() => null);
    if (vecchio && JSON.stringify({ ...vecchio, generatedAt: 0 }) === JSON.stringify({ ...dati, generatedAt: 0 })) return 0;
    await writeFile(f, JSON.stringify(dati)); return 1;
}

await mkdir(OUT, { recursive: true });
const righe = await loadCsv('draft_picks', ['draft_picks.csv'], { ttlHours: 20 });
if (!righe || righe.length < 12000) throw new Error('draft_picks.csv incompleto');
const classi = new Map(), vero = (v) => /^(true|1)$/i.test(v || '');
for (const r of righe) {
    const y = +r.season; if (y < DAL) continue;
    (classi.get(y) || classi.set(y, []).get(y)).push([+r.round, +r.pick, sigla(r.team), r.pfr_player_name, r.position, r.college || '', num(r.probowls) || 0, num(r.allpro) || 0, vero(r.hof) ? 1 : 0, num(r.games) || 0, num(r.to) || 0, r.gsis_id || '']);
}
const anni = [...classi.keys()].sort((a, b) => a - b), prossimo = anni.at(-1) + 1;
let nuovi = 0;
for (const y of anni) nuovi += await scrivi(`${y}.json`, { anno: y, picks: classi.get(y).sort((a, b) => a[1] - b[1]) });
console.log(`${anni.length} classi (${anni[0]}-${anni.at(-1)}), ${nuovi} riscritte`);

// una fonte giu' non deve cancellare quello che c'era: si tiene il pezzo di prima
const prima = await readFile(path.join(OUT, 'next.json'), 'utf8').then(JSON.parse).catch(() => null), era = prima?.anno === prossimo ? prima : null;
const P = await prospetti(prossimo).catch(e => (console.warn('prospetti:', e.message), []));
const O = await ordine(prossimo).catch(e => (console.warn('ordine:', e.message), null));
await scrivi('next.json', { generatedAt: new Date().toISOString(), anno: prossimo, dal: anni[0], ordine: O || era?.ordine || null, prospetti: P.length >= 20 ? P : era?.prospetti || P });
console.log(`${prossimo}: ${P.length} prospetti, ordine ${O ? O.righe.slice(0, 5).map(x => x.di).join(' ') : 'non pronto'}`);
