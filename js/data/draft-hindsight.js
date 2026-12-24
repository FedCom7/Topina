/**
 * Draft · col senno di poi — i conti.
 *
 * Il Draft Grade giudica il draft COL BOARD DEL GIORNO. Questo file fa
 * l'esame opposto, a stagione chiusa: cosa è successo davvero ai giocatori
 * scelti, quanto sono pesati gli infortuni, quali reparti hanno retto, e dove
 * il waiver ha rimesso a posto i buchi. Niente DOM e niente rete oltre ai file
 * (la pagina è `sections/draft-review.js`).
 *
 * ── Cosa si misura, e con quale metro ───────────────────────────────
 *  · TUTTO sulla regular season della lega (15 giornate, 16 nel 2021), con i
 *    punti veri dai tabellini di Firebase (`buildSeasonModel`).
 *  · Il confronto con la proiezione è PER PARTITA GIOCATA: proiezione di
 *    stagione / 17 contro media sulle partite davvero giocate. Un infortunio
 *    non deve far sembrare "scarso" uno che quando c'era rendeva — gli
 *    infortuni si contano a parte, in partite e in punti.
 *  · Una partita è "saltata per infortunio" se il referto NFL la dà Out, se
 *    l'ESPN la dà inattivo, o se il giocatore è in IR. Bye e panchine NFL
 *    (zero punti senza nessun segnale) non sono infortuni: restano "dnp".
 *  · Il costo di un infortunio è LORDO: partite saltate × quanto quel
 *    giocatore rendeva quando c'era. Prima di sapere chi l'ha sostituito.
 *    Quanto il waiver ha recuperato si legge accanto, non si sottrae.
 *  · L'ORIGINE di ogni punto da titolare è draft / waiver / trade, ricostruita
 *    dalle rose settimanali (le transazioni vere esistono solo dal 2026): chi
 *    è arrivato dopo una settimana in cui stava in un'altra rosa è una
 *    trade; chi non stava in nessuna rosa è waiver. La pagina lo dichiara.
 *
 * Non tocca il voto: il Draft Grade resta quello di `draft-grade.js`.
 */

import { buildSeasonModel } from '../sections/analysis.js?v=1008';
import { flattenDraft, getSeasonConfig, displayName } from '../data.js?v=600';
import { TEAM_KEYS } from './team-config.js?v=539';
import { getSeasonProjections, matchProjection } from './projections.js?v=639';
import { getHistoryIndex } from './player-history.js?v=598';
import {
    getPlayerInjuries, getPlayerInactive, getPlayerStatus, getUnrosteredScores, getBestAvailable,
} from './nfl-team-extras.js?v=1008';
import { getByeWeeks, replacementLevels, pickStarters } from './team-eval.js?v=599';
import { canonAbbr } from './nfl-schedule.js?v=560';
import { getLeagueSeason } from './league-data.js?v=591';
import { makeEvaluator, seasonDraftGrade } from '../sections/draftgrades.js?v=942';

export const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
export const ORIGINS = ['draft', 'waiver', 'trade'];
export const OUTCOMES = ['beat', 'met', 'below', 'bust', 'injured', 'noshow'];

/** Nome → chiave di confronto: senza suffisso e senza punteggiatura (Jr., III…). */
export const nk = (n) => (n || '').toLowerCase()
    .replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '').replace(/[^a-z]/g, '');

/** Cognome per le etichette: "Marvin Harrison Jr." → "Harrison", non "Jr.". */
export function surname(name) {
    const parts = String(name || '').trim().split(/\s+/);
    while (parts.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(parts[parts.length - 1])) parts.pop();
    return parts[parts.length - 1] || '';
}

const _cache = {};
export function getDraftHindsight(year) {
    const y = String(year);
    return (_cache[y] ||= build(y).catch((e) => { delete _cache[y]; throw e; }));
}

const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const median = (a) => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const rankMap = (obj, desc = true) => {
    const keys = Object.keys(obj).sort((a, b) => desc ? obj[b] - obj[a] : obj[a] - obj[b]);
    return Object.fromEntries(keys.map((k, i) => [k, i + 1]));
};

async function build(year) {
    const model = await buildSeasonModel(year);
    if (!model) return null;
    const cfg = getSeasonConfig(year);
    const regPlayed = [...model.playedWeeks].filter(w => w <= cfg.regularSeasonWeeks).sort((a, b) => a - b);
    const status = {
        complete: !!model.seasonOver && regPlayed.length >= cfg.regularSeasonWeeks,
        regWeeks: cfg.regularSeasonWeeks, played: regPlayed.length, lastWeek: model.lastWeek,
    };
    const picks0 = flattenDraft(model.draft)
        .map(p => ({ ...p, teamKey: TEAM_KEYS[displayName(p.team)] })).filter(p => p.teamKey);
    if (!status.complete || picks0.length < 4) return { year, status, picks: picks0.length };

    const weeks = regPlayed;
    const keys = [...new Set(picks0.map(p => p.teamKey))];

    // ── preseason: valore atteso di ogni pick e voto del giorno del draft ──
    const [proj, histIndex, dg, byes, league, bestAvail] = await Promise.all([
        getSeasonProjections(year),
        getHistoryIndex(year).catch(() => null),
        seasonDraftGrade(year).catch(() => null),
        getByeWeeks(year).catch(() => null),
        getLeagueSeason(year).catch(() => null),
        getBestAvailable(year).catch(() => null),
    ]);
    const evaluator = makeEvaluator(proj, histIndex, year);
    const draftedBy = new Map(picks0.map(p => [nk(p.player), p.teamKey]));
    const recByNk = new Map();
    for (const name of model.players.keys()) recByNk.set(nk(name), model.players.get(name));

    // ── origine di ogni stint in una rosa ──
    // stint = giorni consecutivi di un giocatore nella stessa rosa
    const stintsOf = (rec, teamKey) => {
        const out = []; let cur = null;
        for (const w of weeks) {
            const rw = rec.weeks[w];
            if (rw && rw.teamKey === teamKey) {
                if (!cur) {
                    const prev = rec.weeks[w - 1];
                    const origin = draftedBy.get(nk(rec.name)) === teamKey ? 'draft'
                        : (prev && prev.teamKey && prev.teamKey !== teamKey) ? 'trade' : 'waiver';
                    cur = { from: w, to: w, origin, fromTeam: origin === 'trade' ? prev.teamKey : null, weeks: [w] };
                    out.push(cur);
                } else { cur.to = w; cur.weeks.push(w); }
            } else cur = null;
        }
        return out;
    };
    const originAt = new Map(); // `${name}|${team}|${w}` → origin
    const stintsByTeam = Object.fromEntries(keys.map(k => [k, []]));
    for (const rec of model.players.values()) {
        for (const k of keys) {
            for (const st of stintsOf(rec, k)) {
                for (const w of st.weeks) originAt.set(`${rec.name}|${k}|${w}`, st.origin);
                stintsByTeam[k].push({ rec, ...st });
            }
        }
    }

    // ── ogni pick, vissuta ──
    const picks = await Promise.all(picks0.map(async (p) => {
        const rec = recByNk.get(nk(p.player)) || null;
        const value = evaluator.valueOf(p);
        const hit = matchProjection(proj, p.player, p.pos);
        const projPPG = value / 17;
        const skill = p.pos !== 'DEF' && p.pos !== 'K';
        const abbr = canonAbbr(rec?.nflTeam || p.nfl);
        const bye = byes?.[abbr] ?? null;

        let outSet = new Set(), outNote = new Map();
        let unros = new Map();
        if (rec) {
            const [inj, inact, st, un] = await Promise.all([
                skill ? getPlayerInjuries(null, p.player, p.pos, [year]).catch(() => []) : [],
                skill ? getPlayerInactive(p.player, year).catch(() => new Map()) : new Map(),
                skill ? getPlayerStatus(p.player, year).catch(() => new Map()) : new Map(),
                getUnrosteredScores(p.player, year).catch(() => new Map()),
            ]);
            unros = un;
            for (const w of inj[0]?.weeks || []) {
                if (w.status === 'Out' || w.status === 'Doubtful') {
                    // "Doubtful" conta solo se l'ESPN conferma che non ha giocato
                    if (w.status === 'Out' || inact.get(w.week) === true) {
                        outSet.add(w.week); outNote.set(w.week, w.primaryInjury || w.status);
                    }
                }
            }
            for (const [w, dnp] of inact) if (dnp === true) outSet.add(w);
            for (const [w, label] of st) { outSet.add(w); if (!outNote.has(w)) outNote.set(w, label === 'IR' ? 'Injured reserve' : label); }
        }

        const log = []; // una riga per giornata
        for (const w of weeks) {
            const rw = rec?.weeks[w];
            const free = !rw ? unros.get(w) : null;
            const pts = rw ? rw.pts : free ? free.pts : null;
            let st;
            if (bye === w) st = 'bye';
            else if (outSet.has(w) && !(pts > 0)) st = 'out';
            else if (pts == null) st = 'unknown';
            else if (pts === 0 && skill) st = 'dnp';
            else st = 'played';
            log.push({ w, pts, st, team: rw?.teamKey || null, started: !!(rw?.started && rw.teamKey === p.teamKey), free: !rw, note: outNote.get(w) || null });
        }
        const played = log.filter(l => l.st === 'played');
        const gp = played.length;
        const ptsAll = sum(log, l => l.pts);
        const ppg = gp ? sum(played, l => l.pts) / gp : 0;
        const onMine = log.filter(l => l.team === p.teamKey);
        const startedPts = sum(onMine.filter(l => l.started), l => l.pts);
        const startedWeeks = onMine.filter(l => l.started).length;
        const benchPts = sum(onMine.filter(l => !l.started), l => l.pts);
        const outW = log.filter(l => l.st === 'out' && (!l.team || l.team === p.teamKey));
        const ptsForOthers = sum(log.filter(l => l.team && l.team !== p.teamKey), l => l.pts);
        const ptsWhileFree = sum(log.filter(l => l.free), l => l.pts);
        const ratio = projPPG > 0 && gp ? ppg / projPPG : 0;
        return {
            ...p, value, projPPG, adp: hit?.adp ?? null, gp, ppg, ratio,
            ptsAll, startedPts, startedWeeks, benchPts, ptsForOthers, ptsWhileFree,
            outWeeks: outW.map(l => ({ w: l.w, note: l.note })), outGames: outW.length,
            dnpWeeks: log.filter(l => l.st === 'dnp').length,
            weeksOnTeam: onMine.length, log,
        };
    }));

    // ── esito di ogni scelta ──
    // Le proiezioni di un anno sbagliano quasi sempre nello stesso verso (nel
    // 2019 correvano basse su tutto il board): se non si toglie quel
    // trascinamento, "ha battuto la proiezione" diventa "è stato un anno in cui
    // le proiezioni erano timide" e i confronti fra stagioni non valgono. Si
    // divide per la mediana del rapporto reale/atteso di chi ha giocato
    // almeno sei partite: dopo, 1.00 vuol dire "ha reso come il suo anno".
    const base = picks.filter(p => p.gp >= 6 && p.projPPG > 0).map(p => p.ratio);
    const bias = base.length >= 8 ? median(base) : 1;
    picks.forEach(p => {
        const r = bias ? p.ratio / bias : p.ratio;
        p.adjRatio = r;
        if (!p.gp) p.outcome = p.outGames >= 2 ? 'injured' : 'noshow';
        else if (p.outGames >= 3 && p.outGames / (p.gp + p.outGames) >= 0.25) p.outcome = 'injured';
        else p.outcome = r >= 1.15 ? 'beat' : r >= 0.85 ? 'met' : r >= 0.7 ? 'below' : 'bust';
        // costo lordo degli infortuni: quanto rendeva quando c'era
        const baseline = p.gp >= 4 ? p.ppg : p.projPPG * bias * 0.85;
        p.injLost = p.outGames * baseline;
    });

    // ── VOR vero e scarto dal prezzo del pick ──
    const repl = replacementLevels(picks.map(p => ({ pos: p.pos, __v: p.ptsAll })), '__v');
    picks.forEach(p => { p.vor = p.ptsAll - (repl[p.pos] || 0); });
    const bySlot = [...picks].sort((a, b) => a.pick - b.pick);
    bySlot.forEach((p, i) => {
        const near = bySlot.slice(Math.max(0, i - 5), i + 6).filter(q => q !== p).map(q => q.vor);
        p.curve = median(near);
        p.resid = p.vor - p.curve;
    });

    // ── per squadra ──
    const teams = {};
    for (const k of keys) {
        const mine = picks.filter(p => p.teamKey === k).sort((a, b) => a.pick - b.pick);
        const byWeek = weeks.map(w => {
            const tw = model.teamWeeks[k]?.[w];
            const row = { wk: w, draft: 0, waiver: 0, trade: 0, score: tw?.score || 0 };
            for (const name of tw?.starters || []) {
                const rw = model.players.get(name)?.weeks[w];
                row[originAt.get(`${name}|${k}|${w}`) || 'waiver'] += rw?.pts || 0;
            }
            return row;
        });
        const byPos = Object.fromEntries(POS.map(pos => [pos, { draft: 0, waiver: 0, trade: 0 }]));
        for (const w of weeks) {
            for (const name of model.teamWeeks[k]?.[w]?.starters || []) {
                const rec = model.players.get(name), rw = rec?.weeks[w];
                if (!rw || !byPos[rec.position]) continue;
                byPos[rec.position][originAt.get(`${name}|${k}|${w}`) || 'waiver'] += rw.pts;
            }
        }
        const preVal = Object.fromEntries(POS.map(pos => [pos, sum(mine.filter(p => p.pos === pos), p => p.value)]));

        // arrivi: chi è entrato in rosa e non l'ha scelto questa squadra
        const adds = stintsByTeam[k].filter(s => s.origin !== 'draft').map(s => {
            const st = s.weeks.map(w => s.rec.weeks[w]);
            const startedPts = sum(st.filter(x => x.started), x => x.pts);
            return {
                name: s.rec.name, pos: s.rec.position, nfl: s.rec.nflTeam, origin: s.origin, fromTeam: s.fromTeam,
                from: s.from, to: s.to, weeks: s.weeks.length,
                startedWeeks: st.filter(x => x.started).length, startedPts,
                benchPts: sum(st.filter(x => !x.started), x => x.pts), totalPts: sum(st, x => x.pts),
                kept: s.to === weeks[weeks.length - 1],
            };
        }).sort((a, b) => b.startedPts - a.startedPts);

        // chi tra i titolari previsti è finito fuori: griglia settimanale
        const projStarters = pickStarters(mine.map(p => ({ ...p })), 'value').starters;
        const projSet = new Set(projStarters.map(p => p.pick));
        const outByWeek = weeks.map(w => ({
            wk: w,
            out: projStarters.filter(p => p.log.find(l => l.w === w)?.st === 'out').map(p => ({ name: p.player, pos: p.pos })),
        }));

        // costo lordo degli infortuni: titolari previsti, o chi ha davvero giocato da titolare
        const injured = mine.filter(p => p.outGames > 0 && (projSet.has(p.pick) || p.startedWeeks > 0))
            .map(p => ({ name: p.player, pos: p.pos, pick: p.pick, round: p.round, games: p.outGames, lost: p.injLost,
                notes: [...new Set(p.outWeeks.map(o => o.note).filter(Boolean))].slice(0, 2), weeks: p.outWeeks.map(o => o.w) }))
            .sort((a, b) => b.lost - a.lost);

        const lg = league?.perTeam?.[k];
        const dgT = dg?.byKey?.[k] || null;
        teams[k] = {
            key: k, picks: mine, byWeek, byPos, preVal, adds, outByWeek, injured,
            injLost: sum(injured, x => x.lost), injGames: sum(injured, x => x.games),
            startedDraft: sum(byWeek, r => r.draft), startedWaiver: sum(byWeek, r => r.waiver), startedTrade: sum(byWeek, r => r.trade),
            pf: lg?.pf ?? sum(byWeek, r => r.score), w: lg?.w ?? 0, l: lg?.l ?? 0, finalRank: lg?.rank ?? null,
            champion: !!lg?.sbWin, finalist: !!lg?.sbAppearance,
            grade: dgT, preRank: dgT?.rank ?? null,
            lastStarters: (model.teamWeeks[k]?.[weeks[weeks.length - 1]]?.starters || [])
                .map(n => originAt.get(`${n}|${k}|${weeks[weeks.length - 1]}`) || 'waiver'),
        };
        teams[k].draftShare = teams[k].startedDraft / ((teams[k].startedDraft + teams[k].startedWaiver + teams[k].startedTrade) || 1);
    }
    const hsRank = rankMap(Object.fromEntries(keys.map(k => [k, teams[k].startedDraft])));
    keys.forEach(k => { teams[k].hindRank = hsRank[k]; });

    // ── reparti: rango al draft e rango a fine anno ──
    const posRanks = {};
    for (const pos of POS) {
        const pre = rankMap(Object.fromEntries(keys.map(k => [k, teams[k].preVal[pos]])));
        const post = rankMap(Object.fromEntries(keys.map(k => [k, sum(ORIGINS, o => teams[k].byPos[pos][o])])));
        const avg = sum(keys, k => sum(ORIGINS, o => teams[k].byPos[pos][o])) / keys.length;
        posRanks[pos] = { pre, post, avg };
    }

    // ── il mercato libero: chi ha segnato mentre non lo aveva nessuno ──
    const free = [];
    for (const [pos, list] of Object.entries(bestAvail || {})) {
        for (const pl of list) {
            const rec = recByNk.get(nk(pl.name));
            const ws = (pl.weeks || []).filter(x => weeks.includes(x.week) && !rec?.weeks[x.week]);
            if (!ws.length) continue;
            free.push({ name: pl.name, pos, nfl: pl.team, pts: sum(ws, x => x.pts), weeks: ws.map(x => x.week), ever: !!rec });
        }
    }
    free.sort((a, b) => b.pts - a.pts);

    // ── per ruolo e per giro ──
    const byPosOutcome = Object.fromEntries(POS.map(pos => [pos, Object.fromEntries(OUTCOMES.map(o => [o, 0]))]));
    picks.forEach(p => { byPosOutcome[p.pos][p.outcome]++; });
    const maxRound = Math.max(...picks.map(p => p.round));
    const byRound = Array.from({ length: maxRound }, (_, i) => {
        const rp = picks.filter(p => p.round === i + 1);
        return { round: i + 1, picks: rp, avgVor: rp.length ? sum(rp, p => p.vor) / rp.length : 0,
            hit: rp.filter(p => p.outcome === 'beat' || p.outcome === 'met').length };
    });

    const sorted = [...picks].sort((a, b) => b.resid - a.resid);
    return {
        year, status, weeks, keys, teams, picks, repl, posRanks, bias, free, byPosOutcome, byRound,
        steals: sorted.filter(p => p.resid > 0).slice(0, 5),
        busts: [...sorted].reverse().filter(p => p.pick <= 80 && p.resid < 0).slice(0, 5),
        sbWinner: league?.sbWinnerKey || null,
        hasGrade: !!dg,
        // per le analisi di mercato (season-moves.js): stessa ricostruzione,
        // non una seconda che diverga
        model, stintsByTeam, draftedBy, byes: byes || {},
        // 2026 in poi la lega ha le transazioni vere su ESPN: qui restano rose
        reconstructed: true,
    };
}
