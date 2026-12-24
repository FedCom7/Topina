/**
 * Una squadra NFL vista dalla Topina League: i conti della linguetta Analysis
 * della pagina squadra (disegni in ui/fantasy-squadra.js).
 *
 * Tutto nasce dai tabellini di giornata (`getWeekStats`, punteggio di lega),
 * quindi punti fatti, punti concessi e posti fra i 32 hanno la stessa base. I
 * punti di un giocatore ceduto restano alla squadra per cui li ha fatti.
 * Niente proprietari: qui si parla di squadre NFL, non delle nostre rose.
 */
import { getWeekStats, getSeasonProjections } from './projections.js?v=729';
import { getLeagueTeamFantasy } from './context-score.js?v=688';
import { getTeamStats } from './nfl-team-stats.js?v=859';
import { canonAbbr } from './nfl-schedule.js?v=560';
import { SCORING, PLAYOFF_WEEKS } from './league-rules.js?v=528';
import { finestraStagione } from '../sections/player-trends.js?v=108';

export const RUOLI = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
export const ATTACCO = ['QB', 'RB', 'WR', 'TE'];
/** Titolari in tutta la Topina League: 4 squadre, col FLEX diviso fra RB e WR. */
export const TITOLARI = { QB: 4, RB: 10, WR: 10, TE: 4, K: 4, DEF: 4 };
/** Fin dove arriva una rosa: titolari piu' le 24 panchine, soprattutto RB e WR. */
export const ROSA = { QB: 6, RB: 20, WR: 20, TE: 6, K: 4, DEF: 4 };
export const PLAYOFF = PLAYOFF_WEEKS;

const PRIMO_ANNO = 2019;
export const somma = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
export const media = (a) => (a.length ? somma(a) / a.length : 0);

/** Da dove vengono i punti di una partita, con le regole della lega. */
function fonti(r = {}) {
    const g = (k) => +r[k] || 0;
    return {
        prese: g('rec') * SCORING.rec,
        yard: g('pass_yd') * SCORING.pass_yd + g('rush_yd') * SCORING.rush_yd + g('rec_yd') * SCORING.rec_yd,
        td: g('pass_td') * SCORING.pass_td + g('rush_td') * SCORING.rush_td + g('rec_td') * SCORING.rec_td,
        calci: 0,
    };
}

export async function fantasySquadra(sigla, anno) {
    const abbr = canonAbbr(sigla), { fino, prossima } = await finestraStagione(anno);
    const sett = Array.from({ length: fino }, (_, i) => i + 1);
    const passati = Array.from({ length: Math.max(0, anno - PRIMO_ANNO) }, (_, i) => PRIMO_ANNO + i);
    const [mappe, proiezioni, stat, ...storia] = await Promise.all([
        Promise.all(sett.map(w => getWeekStats(anno, w))),
        getSeasonProjections(anno).catch(() => new Map()),
        getTeamStats(anno).catch(() => null),
        ...passati.map(y => getLeagueTeamFantasy(y).catch(() => ({}))),
    ]);

    const giocatori = new Map(), squadre = new Map();
    const sq = (a) => squadre.get(a) || squadre.set(a, { abbr: a, w: new Set(), fatti: {}, subiti: {} }).get(a);
    mappe.forEach((m, i) => {
        const w = sett[i], classifica = Object.fromEntries(RUOLI.map(r => [r, []]));
        for (const [k, v] of m) {
            if (!RUOLI.includes(v.pos) || !v.team) continue;
            const team = canonAbbr(v.team), opp = v.opp ? canonAbbr(v.opp) : null, pts = +v.ptsLeague || 0, r = v.raw || {};
            const g = { w, team, opp, pts, tgt: v.tgt || 0, car: v.rushAtt || 0, lanci: v.passAtt || 0, area: (r.rec_rz_tgt || 0) + (r.rush_rz_att || 0),
                snap: r.off_snp && r.tm_off_snp ? r.off_snp / r.tm_off_snp : null, fonti: fonti(r) };
            const p = giocatori.get(k) || giocatori.set(k, { key: k, name: v.name, pos: v.pos, id: v.playerId, gare: [] }).get(k);
            p.gare.push(g); p.team = team; classifica[v.pos].push(g);
            const s = sq(team); s.w.add(w); s.fatti[v.pos] = (s.fatti[v.pos] || 0) + pts;
            if (opp) { const o = sq(opp); o.subiti[v.pos] = (o.subiti[v.pos] || 0) + pts; }
        }
        // il posto di giornata: dice se quella settimana era da titolare
        for (const r of RUOLI) classifica[r].sort((a, b) => b.pts - a.pts).forEach((g, j) => { g.posto = j + 1; });
    });
    if (!squadre.has(abbr)) return null;

    const lista = [...squadre.values()];
    for (const s of lista) {
        const n = s.w.size || 1; s.g = s.w.size;
        for (const r of RUOLI) { s.fatti[r] = (s.fatti[r] || 0) / n; s.subiti[r] = (s.subiti[r] || 0) / n; }
        s.tot = somma(ATTACCO, r => s.fatti[r]);
    }
    const posto = (f, a) => lista.filter(s => f(s) > f(sq(a)) + 1e-9).length + 1;
    const noi = sq(abbr);
    const ruoli = RUOLI.map(r => ({ r, pg: noi.fatti[r], posto: posto(s => s.fatti[r], abbr), media: media(lista.map(s => s.fatti[r])),
        tutti: lista.map(s => ({ abbr: s.abbr, v: s.fatti[r] })).sort((a, b) => b.v - a.v),
        sub: noi.subiti[r], subPosto: posto(s => s.subiti[r], abbr), subMedia: media(lista.map(s => s.subiti[r])) }));

    // i giocatori di tutta la NFL, col posto di ruolo per punti a partita
    const giornate = sett.filter((_, i) => mappe[i].size), minimo = Math.max(2, Math.floor(giornate.length * .4));
    const tutti = [...giocatori.values()];
    for (const p of tutti) {
        p.g = p.gare.length; p.tot = somma(p.gare, g => g.pts); p.pg = p.tot / p.g;
        p.scarto = Math.sqrt(media(p.gare.map(g => (g.pts - p.pg) ** 2)));
        p.occ = somma(p.gare, g => g.tgt + g.car) / p.g;
        p.daTitolare = p.gare.filter(g => g.posto <= TITOLARI[p.pos]).length;
        const sn = p.gare.map(g => g.snap).filter(v => v != null); p.snap = sn.length ? media(sn) : null;
    }
    for (const r of RUOLI) tutti.filter(p => p.pos === r && p.g >= minimo).sort((a, b) => b.pg - a.pg).forEach((p, i) => { p.posto = i + 1; });
    const nostri = tutti.map(p => ({ ...p, qui: p.gare.filter(g => g.team === abbr) })).filter(p => p.qui.length)
        .map(p => ({ ...p, puntiQui: somma(p.qui, g => g.pts), via: p.team !== abbr }))
        .sort((a, b) => b.puntiQui - a.puntiQui);
    for (const p of nostri) {
        p.livello = !p.posto ? 'pochi' : p.posto <= TITOLARI[p.pos] ? 'titolare' : p.posto <= ROSA[p.pos] ? 'panchina' : 'fuori';
        const pr = proiezioni.get(p.key); p.attesa = pr?.projPts != null && pr.projPts >= 25 ? pr.projPts / 17 : null;
    }
    const tdLega = (() => { let td = 0, tot = 0; for (const p of tutti) if (ATTACCO.includes(p.pos)) for (const g of p.gare) { td += g.fonti.td; tot += g.fonti.td + g.fonti.yard + g.fonti.prese; } return td / (tot || 1); })();

    // le partite che restano, con quanto concede ogni avversario
    const cal = stat?.teams?.[abbr]?.schedule || [];
    const difesa = (o) => Object.fromEntries(RUOLI.map(r => [r, { posto: posto(s => s.subiti[r], o), pg: sq(o).subiti[r] }]));
    const restano = prossima ? cal.filter(g => g.week >= prossima && g.opp).map(g => { const o = canonAbbr(g.opp); return { week: g.week, opp: o, casa: g.home, dif: squadre.has(o) ? difesa(o) : null }; }).filter(g => g.dif) : [];

    const anni = passati.map((y, i) => {
        const d = storia[i]; if (!d?.[abbr]) return null;
        return { y, posti: Object.fromEntries(ATTACCO.map(r => [r, Object.values(d).filter(t => t[r] > d[abbr][r] + 1e-9).length + 1])) };
    }).filter(Boolean);
    anni.push({ y: anno, posti: Object.fromEntries(ruoli.filter(x => ATTACCO.includes(x.r)).map(x => [x.r, x.posto])) });

    return { abbr, anno, giornate: [...noi.w].sort((a, b) => a - b), ultima: giornate.at(-1), inCorso: !!prossima, g: noi.g,
        tot: noi.tot, posto: posto(s => s.tot, abbr), quante: lista.length, ruoli, nostri, tutti, minimo, tdLega, restano, anni };
}
