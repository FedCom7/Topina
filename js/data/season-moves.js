/**
 * Draft Review · giocatori e mercato — i conti delle schede Players, Moves e
 * Teams di `sections/draft-review.js`. Niente DOM.
 *
 * Parte dalla stessa ricostruzione di `draft-hindsight.js` (modello di
 * stagione, stint in rosa, chi ha draftato chi): le due pagine non devono mai
 * contare due mercati diversi. In più legge i tabellini di giornata di Sleeper
 * (`getWeekStats`), che portano quello che Firebase non ha: se il giocatore
 * è sceso in campo (anche quando non era in nessuna rosa), target, portate,
 * snap suoi e della squadra.
 *
 * ── Scelte di metodo, dichiarate a schermo ──────────────────────────
 *  · "Ha giocato" = presente nel tabellino di Sleeper della giornata (gp > 0).
 *    K e DEF non hanno snap: per loro basta un punteggio in rosa diverso da 0.
 *  · I punti di una settimana sono quelli della lega quando il giocatore stava
 *    in una rosa (Firebase), altrimenti quelli ricalcolati da Sleeper col
 *    punteggio della lega. Le due fonti combaciano quasi sempre (vedi CLAUDE.md,
 *    "Draft: Value per Pick": 469 su 484 identiche).
 *  · Opportunità = target + portate. I punti attesi da quelle opportunità sono
 *    una retta per ruolo stimata sui giocatori della stessa stagione (minimi
 *    quadrati senza intercetta): misura il ruolo, non il talento.
 *  · Il "ribaltone" del butterfly effect è controfattuale e prudente: i punti
 *    del giocatore meno il miglior panchinaro dello stesso ruolo che la squadra
 *    aveva quella settimana. Se la vittoria è stata più stretta di così, senza
 *    quel giocatore sarebbe stata una sconfitta.
 */

import { getWeekStats, matchProjection } from './projections.js?v=638';
import { canonAbbr } from './nfl-schedule.js?v=559';
import { getDraftHindsight, nk } from './draft-hindsight.js?v=29';

export const OFFENSE = ['QB', 'RB', 'WR', 'TE'];
// soglie della settimana "esplosiva": all'incirca un top-5 settimanale di ruolo
// in una lega full PPR
export const BOOM = { QB: 28, RB: 25, WR: 25, TE: 20, K: 16, DEF: 18 };

const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const median = (a) => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const _cache = {};
export function getSeasonMoves(year) {
    const y = String(year);
    return (_cache[y] ||= build(y).catch((e) => { delete _cache[y]; throw e; }));
}

async function build(year) {
    const D = await getDraftHindsight(year);
    if (!D?.status?.complete) return null;
    const { model, weeks, keys, stintsByTeam, draftedBy, byes } = D;
    const last = weeks[weeks.length - 1];

    // ── tabellini di giornata, indicizzati per id Sleeper ──
    const weekMaps = await Promise.all(weeks.map(w => getWeekStats(year, w).catch(() => new Map())));
    const merged = new Map();
    weekMaps.forEach(m => m.forEach((v, k) => merged.set(k, v)));
    const byId = weekMaps.map(m => {
        const o = new Map();
        m.forEach(v => { if (v.playerId != null) o.set(String(v.playerId), v); });
        return o;
    });

    // ── ogni giocatore passato da una rosa ──
    const players = [];
    for (const rec of model.players.values()) {
        const wk = weeks.filter(w => rec.weeks[w]);
        if (!wk.length) continue;
        const pos = rec.position === 'D/ST' ? 'DEF' : rec.position;
        const idHit = pos === 'DEF' ? null : matchProjection(merged, rec.name, pos);
        const id = idHit?.playerId != null ? String(idHit.playerId) : null;
        const abbr = canonAbbr(rec.nflTeam || idHit?.team || '');
        const bye = byes[abbr] ?? null;

        const log = weeks.map((w, i) => {
            const rw = rec.weeks[w];
            const sl = id ? byId[i].get(id) : null;
            let played;
            if (pos === 'DEF' || pos === 'K' || !id) played = !!sl || !!(rw && rw.pts !== 0);
            else played = !!sl;
            const pts = rw ? rw.pts : sl ? (sl.ptsLeague ?? sl.ptsPpr ?? 0) : null;
            const raw = sl?.raw || {};
            return {
                w, team: rw?.teamKey || null, started: !!rw?.started, pts: played ? (pts ?? 0) : null,
                played, bye: bye === w,
                tgt: +(sl?.tgt || 0), car: +(sl?.rushAtt || 0),
                snaps: +(sl?.snaps || 0), tmSnaps: +(raw.tm_off_snp || 0),
            };
        });
        const pl = log.filter(l => l.played);
        const ptsArr = pl.map(l => l.pts);
        const mean = ptsArr.length ? sum(ptsArr) / ptsArr.length : 0;
        const sd = ptsArr.length > 1 ? Math.sqrt(sum(ptsArr, v => (v - mean) ** 2) / (ptsArr.length - 1)) : 0;
        const weeksBy = {};
        for (const w of wk) weeksBy[rec.weeks[w].teamKey] = (weeksBy[rec.weeks[w].teamKey] || 0) + 1;
        const owner = Object.keys(weeksBy).sort((a, b) => weeksBy[b] - weeksBy[a] || (rec.weeks[last]?.teamKey === b) - (rec.weeks[last]?.teamKey === a))[0];
        const drafter = draftedBy.get(nk(rec.name)) || null;
        const tmS = sum(pl, l => l.tmSnaps);
        players.push({
            name: rec.name, pos, nfl: abbr, owner, drafter, onRosterWeeks: wk.length,
            startedWeeks: log.filter(l => l.started).length,
            gp: pl.length, mean, sd, cv: mean > 0 ? sd / mean : null, total: sum(ptsArr),
            booms: pl.filter(l => l.pts >= (BOOM[pos] || 99)).length,
            duds: pl.filter(l => l.pts < 5).length,
            tgt: sum(pl, l => l.tgt), car: sum(pl, l => l.car),
            snapShare: tmS > 0 ? sum(pl, l => l.snaps) / tmS : null,
            log, rec,
        });
    }
    const byName = new Map(players.map(p => [p.name, p]));

    // ── punti attesi dalle opportunità, per ruolo ──
    // pts/g ≈ a·target/g + b·portate/g, minimi quadrati senza intercetta
    const fit = {};
    for (const pos of ['RB', 'WR', 'TE']) {
        const L = players.filter(p => p.pos === pos && p.gp >= 4);
        let sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0;
        for (const p of L) {
            const x = p.tgt / p.gp, y = p.car / p.gp, z = p.mean;
            sxx += x * x; sxy += x * y; syy += y * y; sxz += x * z; syz += y * z;
        }
        const det = sxx * syy - sxy * sxy;
        fit[pos] = det > 1e-6
            ? { a: (sxz * syy - syz * sxy) / det, b: (syz * sxx - sxz * sxy) / det }
            : { a: sxx ? sxz / sxx : 0, b: 0 };
    }
    for (const p of players) {
        const f = fit[p.pos];
        if (!f || !p.gp) continue;
        p.opp = (p.tgt + p.car) / p.gp;
        p.xPts = f.a * p.tgt / p.gp + f.b * p.car / p.gp;
        p.overX = p.mean - p.xPts;
    }

    // ── eventi di mercato e di campo, squadra per squadra ──
    const events = Object.fromEntries(keys.map(k => [k, []]));
    const flows = [];   // spostamenti per la rete: { from, to, name, pos, w, kind }
    const sankey = Object.fromEntries(keys.map(k => [k, []]));
    for (const k of keys) {
        const seen = new Map();
        for (const st of stintsByTeam[k]) {
            const p = byName.get(st.rec.name);
            if (!p) continue;
            const first = st.weeks.find(w => st.rec.weeks[w].started) ?? null;
            if (st.origin !== 'draft') {
                events[k].push({ w: st.from, type: st.origin === 'trade' ? 'trade' : 'add', name: p.name, pos: p.pos, from: st.fromTeam,
                    pts: sum(st.weeks.filter(w => st.rec.weeks[w].started), w => st.rec.weeks[w].pts) });
                flows.push({ from: st.origin === 'trade' ? st.fromTeam : 'wire', to: k, name: p.name, pos: p.pos, w: st.from, kind: st.origin });
            }
            if (first != null && (st.origin !== 'draft' || first > weeks[0] + 2)) {
                events[k].push({ w: first, type: 'starter', name: p.name, pos: p.pos, origin: st.origin,
                    pts: st.rec.weeks[first].pts });
            }
            if (st.to < last) {
                const next = st.rec.weeks[st.to + 1];
                const away = next?.teamKey && next.teamKey !== k;
                events[k].push({ w: st.to + 1, type: away ? 'tradeaway' : 'drop', name: p.name, pos: p.pos, to: away ? next.teamKey : null,
                    pts: sum(st.weeks, w => st.rec.weeks[w].pts) });
                if (!away) flows.push({ from: k, to: 'wire', name: p.name, pos: p.pos, w: st.to + 1, kind: 'drop' });
            }
            // sankey: da dove è arrivato, dove è finito (un giocatore per squadra)
            const prev = seen.get(p.name);
            const fine = st.to === last ? 'kept' : (st.rec.weeks[st.to + 1]?.teamKey ? 'traded' : 'cut');
            const startedPts = sum(st.weeks.filter(w => st.rec.weeks[w].started), w => st.rec.weeks[w].pts);
            if (prev) { prev.end = fine; prev.startedPts += startedPts; }
            else {
                const row = { name: p.name, pos: p.pos, origin: st.origin, end: fine, startedPts };
                seen.set(p.name, row); sankey[k].push(row);
            }
        }
        // infortuni dei titolari e settimane esplosive, dai log
        for (const p of players) {
            for (let i = 0; i < p.log.length; i++) {
                const l = p.log[i];
                if (l.team !== k) continue;
                const prev = p.log[i - 1];
                if (OFFENSE.includes(p.pos) && !l.played && !l.bye && prev?.team === k && prev.started && prev.played) {
                    let n = 0;
                    for (let j = i; j < p.log.length && p.log[j].team === k && !p.log[j].played; j++) if (!p.log[j].bye) n++;
                    events[k].push({ w: l.w, type: 'injury', name: p.name, pos: p.pos, games: n, pts: p.mean * n });
                }
                if (l.played && l.pts >= (BOOM[p.pos] || 99)) {
                    events[k].push({ w: l.w, type: l.started ? 'boom' : 'benchboom', name: p.name, pos: p.pos, pts: l.pts });
                }
            }
        }
        events[k].sort((a, b) => a.w - b.w || (b.pts || 0) - (a.pts || 0));
    }

    // ── butterfly effect: un taglio, la presa di un altro, le partite girate ──
    const tw = model.teamWeeks;
    const benchBest = (k, w, pos, except) => {
        const t = tw[k]?.[w];
        if (!t) return 0;
        const ok = (q) => q === pos || ((pos === 'RB' || pos === 'WR') && (q === 'RB' || q === 'WR'));
        return Math.max(0, ...t.bench.filter(n => n !== except).map(n => {
            const r = model.players.get(n);
            return r && ok(r.position) ? (r.weeks[w]?.pts || 0) : 0;
        }));
    };
    const butterflies = [];
    for (const k of keys) {
        for (const st of stintsByTeam[k]) {
            if (st.origin !== 'waiver') continue;
            const p = byName.get(st.rec.name);
            // solo l'attacco: per K e DEF il "miglior panchinaro" non esiste
            // quasi mai (nessuno tiene due difese) e ogni vittoria sembrerebbe girata
            if (!p || !OFFENSE.includes(p.pos)) continue;
            // chi l'aveva prima: l'ultima squadra che l'ha lasciato andare
            let dropBy = null, dropW = null;
            for (let w = st.from - 1; w >= weeks[0]; w--) {
                const r = st.rec.weeks[w];
                if (r?.teamKey) { dropBy = r.teamKey; dropW = w + 1; break; }
            }
            const drafted = draftedBy.get(nk(p.name)) || null;
            const swing = [];
            let startedPts = 0;
            for (const w of st.weeks) {
                const r = st.rec.weeks[w];
                if (!r.started) continue;
                startedPts += r.pts;
                const mine = tw[k]?.[w], opp = mine?.opp;
                const theirs = opp ? tw[opp]?.[w] : null;
                if (!mine || !theirs) continue;
                const margin = mine.score - theirs.score;
                const delta = r.pts - benchBest(k, w, p.pos, p.name);
                if (margin > 0 && delta > margin) swing.push({ w, opp, margin, delta, pts: r.pts });
            }
            if (!startedPts) continue;
            const freeWeeks = dropW != null ? st.from - dropW : null;
            const freePts = dropW != null ? sum(p.log.filter(l => l.w >= dropW && l.w < st.from && l.played), l => l.pts) : 0;
            butterflies.push({
                name: p.name, pos: p.pos, to: k, addW: st.from, dropBy, dropW, drafted, freeWeeks, freePts,
                startedPts, swing, kept: st.to === last,
                score: swing.length * 100 + startedPts,
            });
        }
    }
    butterflies.sort((a, b) => b.score - a.score);

    // ── alluvial: dove stavano i giocatori draftati, a quattro tappe ──
    const cps = [weeks[0], weeks[Math.round((weeks.length - 1) / 3)], weeks[Math.round(2 * (weeks.length - 1) / 3)], last];
    const alluvial = D.picks.map(pk => {
        const rec = byName.get(pk.player)?.rec || null;
        return {
            name: pk.player, pos: pk.pos, team: pk.teamKey, round: pk.round,
            states: cps.map(w => {
                const r = rec?.weeks[w];
                if (!r) return 'free';
                if (r.teamKey !== pk.teamKey) return 'other';
                return r.started ? 'starter' : 'bench';
            }),
        };
    });

    // ── capitale del draft per ruolo (il prezzo dello slot, non del giocatore) ──
    const bySlot = [...D.picks].sort((a, b) => a.pick - b.pick);
    const slotCap = bySlot.map((p, i) => median(bySlot.slice(Math.max(0, i - 4), i + 5).map(q => q.value)));
    const capital = Object.fromEntries(keys.map(k => [k, {}]));
    bySlot.forEach((p, i) => { capital[p.teamKey][p.pos] = (capital[p.teamKey][p.pos] || 0) + slotCap[i]; });

    return { year, weeks, keys, players, fit, events, flows, sankey, butterflies, alluvial, cps, capital, D };
}
