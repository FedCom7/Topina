/**
 * Genera data/model/draft_forecast_{Y}.json (una stagione da prevedere) e
 * data/model/draft_forecast_meta.json (storia, taratura, backtest).
 *
 * È il motore della pagina Draft › Analysis (#draftanalysis): una previsione
 * della stagione TOP-DOWN, alla maniera della guida squadra per squadra di
 * Mike Clay (ESPN) — volume di squadra → quota del giocatore → punti per
 * occasione → partite — ma coi NOSTRI numeri e tarata sulla NOSTRA lega
 * (4 squadre, full PPR). La guida ESPN è servita solo come modello del
 * metodo: nessun suo numero entra qui.
 *
 * ── I quattro piani, nell'ordine in cui si calcolano ──────────────────
 *  1. VOLUME DI SQUADRA. Bersagli e portate a partita dell'anno prima,
 *     riportati verso la media (regressione lineare fra stagioni).
 *  2. QUOTA. La quota di bersagli / portate / lanci (per i QB) dell'anno
 *     prima, e di due anni prima, regredita per ruolo; i rookie partono dalla
 *     media storica dei rookie della loro fascia di draft. Poi le quote di
 *     ogni squadra si RINORMALIZZANO: sommate non possono fare il 130%, e se
 *     fanno il 70% vuol dire che qualcuno se n'è andato e i suoi bersagli
 *     sono da prendere. L'esponente γ della rinormalizzazione è tarato: dice
 *     quanto dei bersagli "liberati" va davvero a chi resta.
 *  3. PUNTI PER PARTITA = volume proiettato × valore per ruolo + la parte di
 *     efficienza dell'anno prima che di solito si ripete (δ, tarato: è il
 *     modo in cui il modello "regredisce i touchdown").
 *  4. PARTITE. Frazione di partite giocate, regredita; per i QB è la quota di
 *     lanci (dentro ci sono già infortuni e panchine).
 *
 * L'incertezza è misurata, non scelta: scarto tipo dei residui per ruolo in
 * funzione della proiezione (sd = a + b·proiezione, come la win probability),
 * e le partite si ricampionano dai residui veri. Con 4000 stagioni simulate
 * si ottengono le probabilità che contano in QUESTA lega:
 *   starter  = finire entro la linea dei titolari (QB4, RB10, WR10, TE4:
 *              4 squadre × slot, il flex diviso fra RB e WR)
 *   elite    = finire fra i primi della lega nel ruolo (QB/TE 1-2, RB/WR 1-4)
 *   bust     = finire dove c'era già il waiver (oltre il doppio della linea)
 *
 * ── Onestà del backtest ───────────────────────────────────────────────
 * Le stagioni 2019-2025 si prevedono LEAVE-ONE-SEASON-OUT: i parametri usati
 * per prevedere il 2022 sono tarati su tutte le altre stagioni, mai sul 2022.
 * La rosa di partenza dal 2019 viene da roster_{Y}.json (chi era in squadra,
 * infortunati compresi): prendere solo chi ha giocato direbbe al modello chi
 * si è fatto male. Prima del 2019 quel file non c'è e il pool è chi ha
 * giocato: quelle stagioni servono solo a tarare.
 * La 2026 è in corso: si prevede coi parametri di 2016-2025, il risultato è
 * parziale e resta fuori dal backtest. La 2027 si prevede dai dati 2026 a
 * metà, con le rose di OGGI: free agency, draft NFL e allenatori nuovi non ci
 * sono ancora, e la pagina lo dichiara.
 *
 * Nessuna rete, seed fisso: due esecuzioni danno lo stesso file a meno di
 * generatedAt.
 *
 *   node scripts/build-draft-forecast.mjs
 */

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NFL = path.join(ROOT, 'data', 'nfl');
const OUT = path.join(ROOT, 'data', 'model');

const OFF = ['QB', 'RB', 'WR', 'TE'];
const FIRST = 2015;              // primo anno di adv_players
const TRAIN_FIRST = 2016;        // primo anno che si può prevedere (serve l'anno prima)
const LAST_DONE = 2025;          // ultima stagione chiusa
const LIVE = 2026;               // stagione in corso
const NEXT = 2027;               // il prossimo draft
const BACKTEST = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const SIMS = 4000;
let FIT_ID = 0;
const G = 17;                    // partite di riferimento della proiezione (come Clay)
const GAMES_KEEP = 0.33;         // quanto della previsione personale delle partite si tiene

/** La linea dei titolari della lega: 4 squadre × (slot + metà flex). */
const LINE = { QB: 4, RB: 10, WR: 10, TE: 4 };
const ELITE = { QB: 2, RB: 4, WR: 4, TE: 2 };
const BUST = { QB: 8, RB: 20, WR: 20, TE: 8 };
/** Quanti giocatori per ruolo finiscono nel file della stagione. */
const KEEP = { QB: 36, RB: 72, WR: 96, TE: 36 };

/* ─────────────────────────── utilità numeriche ─────────────────────────── */

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const r3 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 1000) / 1000);

function rng(seed) {                         // mulberry32
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function gauss(rand) {
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Minimi quadrati con un filo di ridge (stabilità, non regolarizzazione). */
function ols(X, y, lambda = 1e-6) {
    const k = X[0].length;
    const A = Array.from({ length: k }, () => new Array(k).fill(0));
    const b = new Array(k).fill(0);
    for (let i = 0; i < X.length; i++) {
        const x = X[i];
        for (let p = 0; p < k; p++) {
            b[p] += x[p] * y[i];
            for (let q = 0; q < k; q++) A[p][q] += x[p] * x[q];
        }
    }
    for (let p = 1; p < k; p++) A[p][p] += lambda * X.length;
    // Gauss-Jordan
    const M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < k; c++) {
        let piv = c;
        for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
        [M[c], M[piv]] = [M[piv], M[c]];
        const d = M[c][c] || 1e-12;
        for (let q = c; q <= k; q++) M[c][q] /= d;
        for (let r = 0; r < k; r++) {
            if (r === c) continue;
            const f = M[r][c];
            if (!f) continue;
            for (let q = c; q <= k; q++) M[r][q] -= f * M[c][q];
        }
    }
    return M.map(row => row[k]);
}
const dot = (w, x) => w.reduce((s, v, i) => s + v * x[i], 0);

function spearman(a, b) {
    const rank = (v) => {
        const idx = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]);
        const r = new Array(v.length);
        idx.forEach(([, i], j) => { r[i] = j; });
        return r;
    };
    const ra = rank(a), rb = rank(b);
    return pearson(ra, rb);
}
function pearson(a, b) {
    const ma = mean(a), mb = mean(b);
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) {
        num += (a[i] - ma) * (b[i] - mb);
        da += (a[i] - ma) ** 2;
        db += (b[i] - mb) ** 2;
    }
    return da && db ? num / Math.sqrt(da * db) : 0;
}

/* ─────────────────────────────── i dati ─────────────────────────────── */

async function json(f) {
    if (!existsSync(f)) return null;
    return JSON.parse(await readFile(f, 'utf8'));
}

const ADV = {};      // anno → Map(gsis → riga)
const TEAM = {};     // anno → { TEAM: adv_team }
const ROSTER = {};   // anno → Map(gsis → {team, pos, name, draftNumber, rookieYear, yearsExp, list})
const ADP = {};      // anno → Map(nome|POS → adp)

const normName = (s) => String(s || '').toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z]/g, '');

async function load() {
    for (let y = FIRST; y <= LIVE; y++) {
        const a = await json(path.join(NFL, `adv_players_${y}.json`));
        const list = a ? (Array.isArray(a.players) ? a.players : Object.values(a.players)) : [];
        ADV[y] = new Map(list.filter(p => OFF.includes(p.pos) && p.gsis).map(p => [p.gsis, p]));
        TEAM[y] = (await json(path.join(NFL, `adv_team_${y}.json`)))?.teams || {};
        const r = await json(path.join(NFL, `roster_${y}.json`));
        if (r?.teams) {
            const m = new Map();
            for (const [team, ps] of Object.entries(r.teams)) {
                for (const p of ps) {
                    if (!OFF.includes(p.pos) || !p.gsis) continue;
                    if (['CUT', 'PS', 'RET'].includes(p.list)) continue;   // IR, PUP, sospesi restano: sono della squadra
                    m.set(p.gsis, { team, pos: p.pos, name: p.name, draftNumber: p.draftNumber ?? null,
                        rookieYear: p.rookieYear ?? null, yearsExp: p.yearsExp ?? null, list: p.list });
                }
            }
            ROSTER[y] = m;
        }
        const d = await json(path.join(NFL, `adp_ffc_${y}.json`));
        if (d?.players) {
            const ent = Array.isArray(d.players) ? d.players.map(p => [`${normName(p.name)}|${p.pos}`, p]) : Object.values(d.players).map(p => [`${normName(p.name)}|${p.pos}`, p]);
            ADP[y] = new Map(ent.map(([k, p]) => [k, { adp: p.adp, stdev: p.stdev }]));
        }
    }
}

/** Partite di squadra in una stagione (2026: quelle giocate finora). */
function teamGames(y, team) {
    return TEAM[y]?.[team]?.games || (y <= 2020 ? 16 : 17);
}

/** Totali di squadra di una stagione, sommati dai giocatori. */
const TOT = {};
function teamTotals(y) {
    if (TOT[y]) return TOT[y];
    const t = {};
    for (const p of ADV[y].values()) {
        const k = p.team;
        if (!k) continue;
        t[k] ||= { tgt: 0, car: 0, att: 0 };
        t[k].tgt += (p.tgtPerGame || 0) * (p.gp || 0);
        t[k].car += (p.carriesPerGame || 0) * (p.gp || 0);
        t[k].att += p.pos === 'QB' ? (p.passAtt || 0) : 0;
    }
    for (const [k, v] of Object.entries(t)) {
        const g = teamGames(y, k);
        v.tgtPg = v.tgt / g; v.carPg = v.car / g; v.attPg = v.att / g;
    }
    return (TOT[y] = t);
}

/** Le misure di un giocatore in una stagione, per partita e in quota. */
function meas(y, gsis) {
    const p = ADV[y]?.get(gsis);
    if (!p || !p.gp) return null;
    const tt = teamTotals(y)[p.team];
    const g = teamGames(y, p.team);
    const tgtPg = p.tgtPerGame || 0, carPg = p.carriesPerGame || 0;
    return {
        team: p.team, gp: p.gp, gpFrac: clamp(p.gp / g, 0, 1),
        fpg: p.fpgLeague ?? (p.fpLeague / p.gp), pts: p.fpLeague,
        tgtPg, carPg,
        // quote sui totali di squadra delle stesse partite: tgtPg è "quando gioca",
        // quindi la quota è su quante ne fa la squadra a partita
        tShare: tt?.tgtPg ? tgtPg / tt.tgtPg : 0,
        rShare: tt?.carPg ? carPg / tt.carPg : 0,
        qShare: p.pos === 'QB' && tt?.att ? (p.passAtt || 0) / tt.att : 0,
        snap: p.snapPct ?? null,
        exp: p.yearsExp, rookieYear: p.rookieYear, name: p.name, pos: p.pos,
        sleeper: p.sleeper || null, weekly: p.weekly || [],
    };
}

/* ─────────────── il pool di una stagione: chi c'è e dove gioca ─────────────── */

const POOL = {};
function pool(y) {
    if (POOL[y]) return POOL[y];
    const out = new Map();
    const src = y === NEXT ? ROSTER[LIVE] : ROSTER[y];
    if (src) {
        for (const [g, r] of src) out.set(g, { gsis: g, name: r.name, pos: r.pos, team: r.team,
            draftNumber: r.draftNumber, rookieYear: r.rookieYear, yearsExp: r.yearsExp });
    }
    if (y <= LIVE) {
        // la squadra di riferimento è quella per cui ha giocato (adv_players dà
        // quella principale); chi ha giocato ma non è nel roster si aggiunge
        for (const [g, p] of ADV[y]) {
            const cur = out.get(g);
            if (cur) cur.team = p.team || cur.team;
            else if (!src) out.set(g, { gsis: g, name: p.name, pos: p.pos, team: p.team,
                draftNumber: null, rookieYear: p.rookieYear, yearsExp: p.yearsExp });
            else if (p.gp >= 4) out.set(g, { gsis: g, name: p.name, pos: p.pos, team: p.team,
                draftNumber: null, rookieYear: p.rookieYear, yearsExp: p.yearsExp });
        }
    }
    for (const p of out.values()) {
        // anni di esperienza NELLA stagione prevista
        if (p.rookieYear) p.exp = y - p.rookieYear;
        else if (p.yearsExp != null) p.exp = y === NEXT ? p.yearsExp + 1 : p.yearsExp;
        else p.exp = 3;
        if (!p.draftNumber && p.rookieYear) {
            // il numero di draft dai roster degli anni successivi, se c'è
            for (let yy = p.rookieYear; yy <= LIVE && !p.draftNumber; yy++) p.draftNumber = ROSTER[yy]?.get(p.gsis)?.draftNumber || null;
        }
    }
    return (POOL[y] = [...out.values()].filter(p => OFF.includes(p.pos) && p.team));
}

const draftBucket = (n) => (n == null ? 'udfa' : n <= 12 ? 'r1a' : n <= 32 ? 'r1b' : n <= 64 ? 'r2' : n <= 100 ? 'r3' : n <= 180 ? 'r46' : 'r7');
const BUCKET_LABEL = { r1a: 'top-12 pick', r1b: 'late 1st round', r2: '2nd round', r3: '3rd round', r46: 'rounds 4-6', r7: '7th round', udfa: 'undrafted' };

/** Le righe-feature di un giocatore che entra nella stagione y. */
const FEAT = new Map();
function features(y, p) {
    const fk = `${y}|${p.gsis}`;
    if (FEAT.has(fk)) return FEAT.get(fk);
    const prev = y - 1 >= FIRST ? meas(y - 1, p.gsis) : null;
    const prev2 = y - 2 >= FIRST ? meas(y - 2, p.gsis) : null;
    const rookie = p.rookieYear === y || (!prev && !prev2 && p.exp <= 0);
    const moved = prev ? (prev.team !== p.team ? 1 : 0) : 0;
    const young = p.exp <= 2 ? 1 : 0;
    const f = { prev, prev2, rookie, moved, young };
    FEAT.set(fk, f);
    return f;
}

/* ─────────────────────────────── il modello ─────────────────────────────── */

const SHARES = { QB: ['qShare', 'rShare'], RB: ['tShare', 'rShare'], WR: ['tShare', 'rShare'], TE: ['tShare'] };

/** Riga per la regressione della quota. */
function shareX(f, k) {
    const s1 = f.prev ? f.prev[k] : 0;
    const s2 = f.prev2 ? f.prev2[k] : s1;
    const has1 = f.prev && f.prev.gp >= 4 ? 1 : 0;
    return [1, s1 * has1, s2, f.moved, f.young * s1, f.prev ? 1 - f.prev.gpFrac : 1];
}

/** Il valore "dal volume" dello stesso anno: fpg = a + bt·tgt + bc·car (+ QB). */
function volX(pos, m) {
    return pos === 'QB' ? [1, m.carPg, m.qShare] : [1, m.tgtPg, m.carPg];
}

function fit(years) {
    const P = { _id: ++FIT_ID, share: {}, rookie: {}, gamma: {}, vol: {}, pts: {}, games: {}, gamesRole: {}, team: {}, sd: {}, gResid: {}, rookieGames: {} };

    // 1 · volume di squadra
    for (const k of ['tgtPg', 'carPg', 'attPg']) {
        const X = [], yv = [];
        for (const y of years) {
            const a = teamTotals(y - 1), b = teamTotals(y);
            for (const t of Object.keys(b)) if (a[t] && b[t][k] > 0) { X.push([1, a[t][k]]); yv.push(b[t][k]); }
        }
        P.team[k] = ols(X, yv);
    }

    // 2 · quote (veterani) e prior dei rookie
    for (const pos of OFF) {
        P.share[pos] = {}; P.rookie[pos] = {};
        for (const k of SHARES[pos]) {
            const X = [], yv = [];
            const rk = {};
            for (const y of years) {
                for (const p of pool(y)) {
                    if (p.pos !== pos) continue;
                    const now = meas(y, p.gsis);
                    const f = features(y, p);
                    const obs = now && now.gp >= 4 ? now[k] : (ROSTER[y] ? 0 : null);
                    if (obs == null) continue;
                    if (f.rookie) {
                        if (!ROSTER[y]) continue;          // prima del 2019 manca il numero di draft
                        const bk = draftBucket(p.draftNumber);
                        (rk[bk] ||= []).push(obs);
                        continue;
                    }
                    if (!now || now.gp < 4) continue;      // la quota si misura su chi gioca
                    X.push(shareX(f, k)); yv.push(obs);
                }
            }
            P.share[pos][k] = ols(X, yv);
            P.rookie[pos][k] = Object.fromEntries(Object.entries(rk).map(([b, v]) => [b, mean(v)]));
        }
    }

    // la somma TIPICA delle quote grezze di una squadra: ogni comparsa porta la
    // sua intercetta, quindi sta sopra 1. La rinormalizzazione si fa contro
    // questa, non contro 1, così γ misura solo quanto il reparto è affollato
    // o svuotato rispetto al solito.
    P.Sbar = {};
    for (const k of ['tShare', 'rShare', 'qShare']) {
        const Ss = [];
        for (const y of years) {
            const tot = {};
            for (const p of pool(y)) { if (!SHARES[p.pos].includes(k)) continue; tot[p.team] = (tot[p.team] || 0) + rawShare(y, p, features(y, p), p.pos, k, P); }
            Ss.push(...Object.values(tot));
        }
        P.Sbar[k] = mean(Ss);
    }
    // 2-bis · γ: quanto della rinormalizzazione è vera
    for (const pos of OFF) {
        P.gamma[pos] = {};
        for (const k of SHARES[pos]) {
            let best = null;
            for (let g = 0; g <= 1.0001; g += 0.05) {
                let sse = 0, n = 0;
                for (const y of years) {
                    const byTeam = groupRaw(y, pos, k, P);
                    for (const rows of Object.values(byTeam)) {
                        const S = rows.reduce((s, r) => s + r.raw, 0) + otherPos(pos, k, rows[0]?.team, y, P);
                        const f = S > 0 ? Math.pow(P.Sbar[k] / S, g) : 1;
                        for (const r of rows) if (r.obs != null) { sse += (r.raw * f - r.obs) ** 2; n++; }
                    }
                }
                if (!best || sse < best.sse) best = { g, sse };
            }
            P.gamma[pos][k] = Math.round(best.g * 100) / 100;
        }
    }

    // 3 · valore del volume (stesso anno) e punti a partita
    for (const pos of OFF) {
        const Xv = [], yv = [];
        for (const y of years) for (const p of ADV[y].values()) {
            if (p.pos !== pos || p.gp < 4) continue;
            const m = meas(y, p.gsis);
            Xv.push(volX(pos, m)); yv.push(m.fpg);
        }
        P.vol[pos] = ols(Xv, yv);
    }
    // i punti a partita: volume PROIETTATO + efficienza dell'anno prima + contesto
    for (const pos of OFF) {
        const X = [], yv = [], rows = [];
        for (const y of years) {
            const proj = projectSeason(y, P, { stopAt: 'shares' });
            for (const r of proj) {
                if (r.pos !== pos) continue;
                const now = meas(y, r.gsis);
                if (!now || now.gp < 4) continue;
                X.push(ptsX(r)); yv.push(now.fpg); rows.push(r);
            }
        }
        P.pts[pos] = ols(X, yv);
        // incertezza: |residuo|·√(π/2) ~ a + b·proiezione
        const Xs = [], ys = [];
        let rk = [], vt = [];
        X.forEach((x, i) => {
            const pr = dot(P.pts[pos], x);
            const e = Math.abs(yv[i] - pr) * Math.sqrt(Math.PI / 2);
            Xs.push([1, Math.max(0, pr)]); ys.push(e);
            (rows[i].rookie ? rk : vt).push(e);
        });
        P.sd[pos] = ols(Xs, ys);
        P.sd[pos].push(rk.length > 10 ? clamp(mean(rk) / mean(vt), 1, 2) : 1.2);
    }

    // 3-bis · il tetto dei QB: la quota di lanci media di chi partiva titolare
    {
        const v = [];
        for (const y of years) for (const p of ADV[y].values()) {
            if (p.pos !== 'QB') continue;
            const m0 = meas(y - 1, p.gsis), m1 = meas(y, p.gsis);
            if (m0 && m0.qShare >= 0.7) v.push(m1 ? m1.qShare : 0);
        }
        P.qbCap = mean(v);
    }
    // 4 · partite giocate (frazione), regredite; i residui veri per il campione
    for (const pos of OFF) {
        if (pos === 'QB') continue;          // per i QB la quota di lanci fa già da partite
        const X = [], yv = [], rkG = {};
        for (const y of years) for (const p of pool(y)) {
            if (p.pos !== pos) continue;
            const f = features(y, p);
            const now = meas(y, p.gsis);
            const obs = now ? now.gpFrac : (ROSTER[y] ? 0 : null);
            if (obs == null) continue;
            if (f.rookie) { if (ROSTER[y]) (rkG[draftBucket(p.draftNumber)] ||= []).push(obs); continue; }
            if (!f.prev) continue;
            X.push(gamesX(f, p)); yv.push(obs);
        }
        P.games[pos] = ols(X, yv);
        const roleRows = X.map((x, i) => [x, yv[i]]).filter(([x]) => x[4] >= 0.08);
        P.gamesRole[pos] = mean(roleRows.map(([, v]) => v));
        P.gResid[pos] = X.map((x, i) => r3(yv[i] - dot(P.games[pos], x)));
        P.rookieGames[pos] = Object.fromEntries(Object.entries(rkG).map(([b, v]) => [b, mean(v)]));
    }
    return P;
}

const gamesX = (f, p) => [1, f.prev ? f.prev.gpFrac : 0, f.prev2 ? f.prev2.gpFrac : (f.prev ? f.prev.gpFrac : 0), p.exp >= 7 ? 1 : 0, f.prev ? (f.prev.tShare + f.prev.rShare) : 0];
/** Punti a partita: [1, valore del volume proiettato, fpg anno prima (pesato
 *  sulle partite), il suo peso, fpg di due anni prima, peso, EPA della squadra,
 *  giovane, nuova squadra]. Il volume entra come VALORE (vol·[1,tgt,car]), così
 *  la pagina può rifare il conto quando si muovono le quote: la derivata dei
 *  punti rispetto a un bersaglio è pts[1]·vol[1]. */
const ptsX = (r) => [1, r.volP, r.fpgW1, r.w1, r.fpgW2, r.w2, r.epaPrev, r.young, r.f.moved, r.lateW];

/** Le quote grezze di un ruolo su una squadra, con l'osservato se c'è. */
function rawShare(y, p, f, pos, k, P) {
    if (f.rookie) {
        const tab = P.rookie[pos][k];
        return tab[draftBucket(p.draftNumber)] ?? tab.udfa ?? 0;
    }
    return Math.max(0, dot(P.share[pos][k], shareX(f, k)));
}
function groupRaw(y, pos, k, P) {
    const out = {};
    for (const p of pool(y)) {
        if (p.pos !== pos) continue;
        const f = features(y, p);
        const now = y <= LAST_DONE ? meas(y, p.gsis) : null;
        (out[p.team] ||= []).push({ team: p.team, raw: rawShare(y, p, f, pos, k, P), obs: now && now.gp >= 4 ? now[k] : (now ? null : (ROSTER[y] ? 0 : null)) });
    }
    return out;
}
/** Le quote che sulla stessa squadra prendono gli ALTRI ruoli (stessa risorsa). */
const OTHER_CACHE = new Map();
function otherPos(pos, k, team, y, P) {
    if (k === 'qShare') return 0;
    const key = `${y}|${k}|${team}|${pos}|${P._id}`;
    if (OTHER_CACHE.has(key)) return OTHER_CACHE.get(key);
    let s = 0;
    for (const p of pool(y)) {
        if (p.team !== team || p.pos === pos || !SHARES[p.pos].includes(k)) continue;
        s += rawShare(y, p, features(y, p), p.pos, k, P);
    }
    OTHER_CACHE.set(key, s);
    return s;
}

/** La stagione prevista, giocatore per giocatore. */
function projectSeason(y, P, { stopAt } = {}) {
    const ps = pool(y);
    const prevTot = teamTotals(y - 1);
    const rows = ps.map(p => ({ ...p, f: features(y, p) }));
    // quote grezze
    for (const r of rows) {
        r.raw = {};
        for (const k of SHARES[r.pos]) r.raw[k] = rawShare(y, r, r.f, r.pos, k, P);
    }
    // rinormalizzazione per squadra e risorsa (bersagli e portate sono di tutti i ruoli)
    const sums = {};
    for (const r of rows) for (const k of SHARES[r.pos]) {
        const key = `${r.team}|${k}`;
        sums[key] = (sums[key] || 0) + r.raw[k];
    }
    for (const r of rows) {
        r.share = {};
        for (const k of SHARES[r.pos]) {
            const S = sums[`${r.team}|${k}`];
            const gma = P.gamma[r.pos][k];
            r.share[k] = S > 0 ? r.raw[k] * Math.pow(P.Sbar[k] / S, gma) : r.raw[k];
        }
    }
    // volume di squadra
    const teamProj = {};
    for (const t of new Set(rows.map(r => r.team))) {
        const a = prevTot[t] || {};
        teamProj[t] = {
            tgtPg: dot(P.team.tgtPg, [1, a.tgtPg ?? 33]),
            carPg: dot(P.team.carPg, [1, a.carPg ?? 26]),
            attPg: dot(P.team.attPg, [1, a.attPg ?? 33]),
        };
    }
    for (const r of rows) {
        const tp = teamProj[r.team];
        r.tgtPgP = (r.share.tShare || 0) * tp.tgtPg;
        r.carPgP = (r.share.rShare || 0) * tp.carPg;
        r.attPgTeam = tp.attPg;
        r.rookie = r.f.rookie;
        r.young = r.f.young;
        const pv = r.f.prev;
        // efficienza dell'anno prima: quanto ha fatto oltre il suo volume,
        // pesata sulle partite (4 partite di prior a zero)
        if (pv && pv.gp >= 1) {
            const e = pv.fpg - dot(P.vol[r.pos], volX(r.pos, pv));
            r.effPrev = e * pv.gp / (pv.gp + 4);
        } else r.effPrev = 0;
        r.epaPrev = TEAM[y - 1]?.[r.team]?.offEpaPerPlay ?? 0;
        r.volP = r.pos === 'QB'
            ? dot(P.vol.QB, [1, r.carPgP, r.share.qShare || 0])
            : dot(P.vol[r.pos], [1, r.tgtPgP, r.carPgP]);
        const p2 = r.f.prev2;
        r.w1 = pv ? pv.gp / (pv.gp + 4) : 0;
        r.fpgW1 = pv ? pv.fpg * r.w1 : 0;
        r.w2 = p2 ? p2.gp / (p2.gp + 4) : 0;
        r.fpgW2 = p2 ? p2.fpg * r.w2 : 0;
        // forma di fine stagione: le ultime 8 partite giocate contro la media
        // (un ruolo cambiato a novembre si vede lì prima che nel totale)
        const wk = (pv?.weekly || []).filter(v => v != null);
        const late = wk.slice(-8);
        r.lateW = late.length >= 4 ? (mean(late) - pv.fpg) * r.w1 : 0;
    }
    if (stopAt === 'shares') return rows;

    for (const r of rows) {
        r.fpg = Math.max(0, dot(P.pts[r.pos], ptsX(r)));
        // la quota di lanci rinormalizzata spinge il titolare verso il 100%:
        // il tetto è quanto hanno lanciato davvero, in media, i titolari
        if (r.pos === 'QB') r.gpFrac = clamp(r.share.qShare || 0, 0, P.qbCap);
        else if (r.rookie) r.gpFrac = P.rookieGames[r.pos][draftBucket(r.draftNumber)] ?? 0.3;
        else {
            // fra chi ha un ruolo le partite giocate quasi non si prevedono
            // (correlazione ~0 nel backtest): si parte dalla media del ruolo e
            // il modello sposta solo di un terzo
            const pred = clamp(dot(P.games[r.pos], gamesX(r.f, r)), 0, 1);
            const role = r.f.prev ? (r.f.prev.tShare + r.f.prev.rShare) : 0;
            const m = P.gamesRole[r.pos];
            r.gpFrac = role >= 0.08 ? m + GAMES_KEEP * (pred - m) : pred * (r.f.prev ? 1 : 0.6);
        }
        r.pts = r.fpg * r.gpFrac * G;
        const s = P.sd[r.pos];
        r.sd = Math.max(1, s[0] + s[1] * r.fpg) * (r.rookie ? s[2] : 1);
    }
    return { rows, teamProj };
}

/** 4000 stagioni: posto nel ruolo, quantili, probabilità. */
function simulate(rows, P, seed) {
    const rand = rng(seed);
    const by = {};
    for (const r of rows) (by[r.pos] ||= []).push(r);
    for (const r of rows) { r._s = new Float32Array(SIMS); r._c = { starter: 0, elite: 0, bust: 0 }; }
    for (let s = 0; s < SIMS; s++) {
        for (const [pos, list] of Object.entries(by)) {
            const gr = P.gResid[pos];
            for (const r of list) {
                const fpg = Math.max(0, r.fpg + gauss(rand) * r.sd);
                let gf;
                if (pos === 'QB') {
                    // la quota di lanci si muove a blocchi: titolare, infortunato, in panchina
                    const u = rand();
                    gf = clamp(r.gpFrac + (u < 0.18 ? -(0.2 + rand() * 0.6) * r.gpFrac : (rand() - 0.5) * 0.1), 0, 1);
                    if (r.gpFrac < 0.4 && u > 0.9) gf = clamp(gf + rand() * 0.5, 0, 1);
                } else gf = clamp(r.gpFrac + gr[(rand() * gr.length) | 0], 0, 1);
                r._s[s] = fpg * gf * G;
            }
            const order = list.map((r, i) => [r._s[s], i]).sort((a, b) => b[0] - a[0]);
            order.forEach(([, i], j) => {
                const c = list[i]._c;
                if (j < LINE[pos]) c.starter++;
                if (j < ELITE[pos]) c.elite++;
                if (j >= BUST[pos]) c.bust++;
            });
        }
    }
    for (const r of rows) {
        const v = Array.from(r._s).sort((a, b) => a - b);
        const q = (p) => v[Math.floor(p * (v.length - 1))];
        r.p10 = q(0.1); r.p50 = q(0.5); r.p90 = q(0.9);
        r.pStarter = r._c.starter / SIMS; r.pElite = r._c.elite / SIMS; r.pBust = r._c.bust / SIMS;
        delete r._s; delete r._c;
    }
}

/* ──────────────────────── i perché di ogni giocatore ──────────────────────── */

function reasons(r, teamInfo, P) {
    const out = [];
    const pv = r.f.prev;
    const tk = r.pos === 'RB' ? 'rShare' : r.pos === 'QB' ? 'qShare' : 'tShare';
    const lbl = { tShare: 'target share', rShare: 'carry share', qShare: 'share of pass attempts' }[tk];
    if (r.rookie) out.push({ k: 'rookie', s: 0, t: `Rookie (${BUCKET_LABEL[draftBucket(r.draftNumber)]}): starts from what rookies of that draft range usually get` });
    if (r.f.moved && pv) out.push({ k: 'moved', s: 0, t: `New team: from ${pv.team} to ${r.team}` });
    if (pv && !r.rookie) {
        const d = (r.share[tk] || 0) - (pv[tk] || 0);
        if (Math.abs(d) >= 0.03) out.push({ k: 'share', s: Math.sign(d), t: `Projected ${lbl} ${Math.round((r.share[tk] || 0) * 100)}%, ${d > 0 ? 'up' : 'down'} from ${Math.round((pv[tk] || 0) * 100)}%` });
    }
    const vac = teamInfo?.vacated?.[tk === 'qShare' ? 'tShare' : tk];
    if (vac >= 0.15 && r.pos !== 'QB') out.push({ k: 'vacated', s: 1, t: `${r.team} lost ${Math.round(vac * 100)}% of last season's ${tk === 'rShare' ? 'carries' : 'targets'}` });
    if (r.effPrev >= 2) out.push({ k: 'eff', s: -1, t: `${r.effPrev.toFixed(1)} pts/game more than his volume explains — the least repeatable part of scoring` });
    if (r.effPrev <= -2) out.push({ k: 'eff', s: 1, t: `${(-r.effPrev).toFixed(1)} pts/game less than his volume explains — some of it comes back` });
    if (pv && pv.gpFrac < 0.6 && !r.rookie) out.push({ k: 'games', s: 0, t: `Played ${pv.gp} games last season` });
    if (r.exp === 2 || r.exp === 3) { if (r.pos === 'WR' || r.pos === 'TE') out.push({ k: 'young', s: 1, t: `Year ${r.exp + 1}: the seasons in which receivers usually take the step` }); }
    if (r.pos === 'RB' && r.exp >= 7) out.push({ k: 'age', s: -1, t: `${r.exp + 1}th season at running back` });
    const tv = teamInfo?.dTgt;
    if (tv != null && Math.abs(tv) >= 2 && (r.pos === 'WR' || r.pos === 'TE')) out.push({ k: 'volume', s: Math.sign(tv), t: `${r.team} pass volume ${tv > 0 ? 'up' : 'down'}: ${tv > 0 ? '+' : ''}${tv.toFixed(1)} targets/game projected` });
    return out.slice(0, 5);
}

/** Di quanto salgono i punti a partita per un bersaglio, una portata, un punto
 *  di quota lanci in più: la derivata del modello, che la pagina usa per il
 *  what-if. La parte che non dipende dal volume resta in `base`. */
function slopes(P, pos) {
    const w1 = P.pts[pos][1];
    return pos === 'QB'
        ? { kT: 0, kC: w1 * P.vol.QB[1], kQ: w1 * P.vol.QB[2] }
        : { kT: w1 * P.vol[pos][1], kC: w1 * P.vol[pos][2], kQ: 0 };
}

/* ───────────────────────── un anno, dal pool al file ───────────────────────── */

function teamInfoFor(y, rows, teamProj) {
    const info = {};
    const prevTot = teamTotals(y - 1);
    for (const [t, tp] of Object.entries(teamProj)) {
        const a = prevTot[t] || {};
        // bersagli/portate dell'anno prima di chi NON è più in squadra
        const here = new Set(rows.filter(r => r.team === t).map(r => r.gsis));
        let goneT = 0, goneC = 0;
        const gone = [];
        for (const p of ADV[y - 1]?.values() || []) {
            if (p.team !== t || here.has(p.gsis)) continue;
            const m = meas(y - 1, p.gsis);
            goneT += m.tShare * m.gpFrac; goneC += m.rShare * m.gpFrac;
            if (m.tShare * m.gpFrac >= 0.05 || m.rShare * m.gpFrac >= 0.1) gone.push({ name: p.name, pos: p.pos, t: r3(m.tShare * m.gpFrac), c: r3(m.rShare * m.gpFrac) });
        }
        const arrived = rows.filter(r => r.team === t && r.f.moved && r.f.prev && (r.f.prev.tShare >= 0.08 || r.f.prev.rShare >= 0.2))
            .map(r => ({ name: r.name, pos: r.pos, from: r.f.prev.team }));
        const rookies = rows.filter(r => r.team === t && r.rookie && r.draftNumber && r.draftNumber <= 100)
            .map(r => ({ name: r.name, pos: r.pos, pick: r.draftNumber }));
        const tm = TEAM[y - 1]?.[t] || {};
        info[t] = {
            tgtPg: r1(tp.tgtPg), carPg: r1(tp.carPg), attPg: r1(tp.attPg),
            prevTgtPg: r1(a.tgtPg), prevCarPg: r1(a.carPg),
            dTgt: a.tgtPg != null ? tp.tgtPg - a.tgtPg : null,
            vacated: { tShare: r3(goneT), rShare: r3(goneC) },
            gone: gone.sort((p, q) => (q.t + q.c) - (p.t + p.c)).slice(0, 4), arrived, rookies,
            offEpa: r3(tm.offEpaPerPlay), passRate: r3(tm.passRate), proe: r1(tm.proe), playsPg: r1(tm.playsPg),
        };
    }
    return info;
}

function actualRanks(y) {
    const done = y <= LAST_DONE || y === LIVE;
    if (!done) return null;
    const out = new Map();
    for (const pos of OFF) {
        const list = [...ADV[y].values()].filter(p => p.pos === pos).sort((a, b) => b.fpLeague - a.fpLeague);
        list.forEach((p, i) => out.set(p.gsis, { rank: i + 1, pts: p.fpLeague, gp: p.gp, fpg: p.fpgLeague }));
    }
    return out;
}

function buildYear(y, P) {
    const { rows, teamProj } = projectSeason(y, P);
    simulate(rows, P, 1000 + y);
    const tinfo = teamInfoFor(y, rows, teamProj);
    const act = actualRanks(y);
    const adp = ADP[y];
    const out = [];
    for (const pos of OFF) {
        const list = rows.filter(r => r.pos === pos).sort((a, b) => b.pts - a.pts);
        list.forEach((r, i) => { r.rank = i + 1; });
        for (const r of list.slice(0, KEEP[pos])) out.push(r);
    }
    // l'ordine di mercato, dove c'è
    const players = out.map(r => {
        const pv = r.f.prev;
        const a = act?.get(r.gsis) || null;
        const m = adp?.get(`${normName(r.name)}|${r.pos}`) || null;
        // la parte dei punti a partita che NON viene dal volume: serve alla
        // pagina per rifare i conti quando si muovono le quote (what-if)
        const k = slopes(P, r.pos);
        const vol = k.kT * r.tgtPgP + k.kC * r.carPgP + k.kQ * (r.share.qShare || 0);
        return {
            id: r.gsis, sl: ADV[y - 1]?.get(r.gsis)?.sleeper || ADV[y - 2]?.get(r.gsis)?.sleeper || null,
            name: r.name, pos: r.pos, team: r.team, exp: r.exp, rookie: r.rookie ? 1 : 0,
            dn: r.draftNumber || null, moved: r.f.moved,
            prev: pv ? { team: pv.team, gp: pv.gp, fpg: r1(pv.fpg), pts: r1(pv.pts), tS: r3(pv.tShare), rS: r3(pv.rShare), qS: r3(pv.qShare),
                tgt: r1(pv.tgtPg), car: r1(pv.carPg), snap: r3(pv.snap), eff: r1(r.effPrev), w: pv.weekly.map(r1) } : null,
            tS: r3(r.share.tShare ?? 0), rS: r3(r.share.rShare ?? 0), qS: r3(r.share.qShare ?? 0),
            raw: { tS: r3(r.raw.tShare ?? 0), rS: r3(r.raw.rShare ?? 0), qS: r3(r.raw.qShare ?? 0) },
            tgt: r1(r.tgtPgP), car: r1(r.carPgP),
            // fpg = base + kT·tgt + kC·car + kQ·qS
            base: r3(r.fpg - vol), fpg: r1(r.fpg), gf: r3(r.gpFrac), pts: r1(r.pts), sd: r3(r.sd),
            p10: r1(r.p10), p50: r1(r.p50), p90: r1(r.p90), rank: r.rank,
            pS: r3(r.pStarter), pE: r3(r.pElite), pB: r3(r.pBust),
            adp: m?.adp ?? null, adpSd: m?.stdev ?? null,
            act: a ? { rank: a.rank, pts: r1(a.pts), gp: a.gp, fpg: r1(a.fpg) } : null,
            why: reasons(r, tinfo[r.team], P),
        };
    });
    // rank del giocatore l'anno prima (per "chi sale")
    const prevAct = actualRanks(y - 1);
    for (const p of players) if (p.prev) p.prevRank = prevAct?.get(p.id)?.rank ?? null;
    return { players, teams: tinfo };
}

/* ─────────────────────── backtest e storia (meta) ─────────────────────── */

function backtestYear(y, data) {
    const res = { year: y, pos: {} };
    const all = [];
    for (const pos of OFF) {
        const list = data.players.filter(p => p.pos === pos && p.act);
        // l'insieme su cui si confrontano i tre metodi lo sceglie il MERCATO
        // (i primi 3×linea per ADP nel ruolo): sceglierlo col modello lo
        // penalizzerebbe, perché ci finiscono dentro proprio i suoi errori
        const byAdp = list.filter(p => p.adp != null).sort((a, b) => a.adp - b.adp).slice(0, LINE[pos] * 3);
        const top = byAdp.length >= LINE[pos] * 2 ? byAdp : list.filter(p => p.rank <= LINE[pos] * 3);
        const rhoModel = spearman(top.map(p => p.pts), top.map(p => p.act.pts));
        const naive = top.filter(p => p.prev);
        const rhoNaive = spearman(naive.map(p => p.prev.fpg * 1), naive.map(p => p.act.pts));
        const withAdp = top.filter(p => p.adp != null);
        const rhoAdp = withAdp.length > 8 ? spearman(withAdp.map(p => -p.adp), withAdp.map(p => p.act.pts)) : null;
        res.pos[pos] = { n: top.length, model: r3(rhoModel), naive: r3(rhoNaive), adp: r3(rhoAdp), nAdp: withAdp.length };
        if (process.env.DIAG) {
            const g = top.filter(p => p.act.gp >= 6 && p.prev);
            const rf = spearman(g.map(p => p.fpg), g.map(p => p.act.fpg));
            const rn = spearman(g.map(p => p.prev.fpg), g.map(p => p.act.fpg));
            const rg = spearman(top.map(p => p.gf), top.map(p => p.act.gp));
            const ga = top.filter(p => p.adp != null && p.act.gp >= 6);
            const ra = ga.length > 8 ? spearman(ga.map(p => -p.adp), ga.map(p => p.act.fpg)) : null;
            res.pos[pos].diag = { fpg: r3(rf), naiveFpg: r3(rn), adpFpg: r3(ra), games: r3(rg) };
        }
        for (const p of data.players.filter(q => q.pos === pos)) {
            const rank = p.act?.rank ?? 999;
            all.push({ pS: p.pS, hit: rank <= LINE[pos] ? 1 : 0, pB: p.pB, bust: rank > BUST[pos] ? 1 : 0, pE: p.pE, el: rank <= ELITE[pos] ? 1 : 0 });
        }
    }
    return { res, cal: all };
}

function reliability(cal, kp, ko) {
    const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, o: 0 }));
    let brier = 0, base = 0, rate = mean(cal.map(c => c[ko]));
    for (const c of cal) {
        const b = Math.min(9, Math.floor(c[kp] * 10));
        bins[b].n++; bins[b].p += c[kp]; bins[b].o += c[ko];
        brier += (c[kp] - c[ko]) ** 2;
        base += (rate - c[ko]) ** 2;
    }
    return {
        bins: bins.filter(b => b.n >= 5).map(b => ({ p: r3(b.p / b.n), o: r3(b.o / b.n), n: b.n })),
        brier: r3(brier / cal.length), brierBase: r3(base / cal.length), n: cal.length,
    };
}

function story(P) {
    const years = [];
    for (let y = TRAIN_FIRST; y <= LAST_DONE; y++) years.push(y);
    // 1 · la linea dei titolari: 4 squadre contro 12
    const line = {};
    for (const pos of OFF) {
        const v4 = [], v12 = [], top = [];
        for (const y of years) {
            const s = [...ADV[y].values()].filter(p => p.pos === pos).map(p => p.fpLeague / (y <= 2020 ? 16 : 17)).sort((a, b) => b - a);
            v4.push(s[LINE[pos] - 1]); v12.push(s[LINE[pos] * 3 - 1]); top.push(s[0]);
        }
        line[pos] = { l4: r1(mean(v4)), l12: r1(mean(v12)), top: r1(mean(top)), n4: LINE[pos], n12: LINE[pos] * 3 };
    }
    // 2 · volume → punti (2025, RB/WR/TE con almeno 8 partite)
    const vol = [];
    for (const p of ADV[LAST_DONE].values()) {
        if (p.pos === 'QB' || p.gp < 8) continue;
        const m = meas(LAST_DONE, p.gsis);
        const opp = m.tgtPg + m.carPg;
        if (opp < 2) continue;
        vol.push({ n: p.name, pos: p.pos, o: r1(opp), f: r1(m.fpg), t: r1(m.tgtPg) });
    }
    const volR2 = {};
    for (const pos of ['RB', 'WR', 'TE']) {
        const s = vol.filter(v => v.pos === pos);
        // per un RB un bersaglio vale più di una portata: il valore del volume
        // si misura col modello dello stesso anno, non con la somma
        volR2[pos] = r3(pearson(s.map(v => v.o), s.map(v => v.f)) ** 2);
    }
    // 3 · cosa si ripete da un anno all'altro (giocatori con 8+ partite in tutti e due)
    const sticky = {};
    const metrics = [
        ['tShare', 'Target share', ['WR', 'TE', 'RB']],
        ['rShare', 'Carry share', ['RB']],
        ['fpg', 'Points per game', ['RB', 'WR', 'TE', 'QB']],
        ['eff', 'Points beyond volume (efficiency, TDs)', ['RB', 'WR', 'TE']],
        ['gpFrac', 'Games played', ['RB', 'WR', 'TE', 'QB']],
    ];
    for (const [k, label, poss] of metrics) {
        const a = [], b = [];
        for (const y of years) for (const p of ADV[y].values()) {
            if (!poss.includes(p.pos)) continue;
            const m0 = meas(y - 1, p.gsis), m1 = meas(y, p.gsis);
            if (!m0 || !m1) continue;
            if (k !== 'gpFrac' && (m0.gp < 8 || m1.gp < 8)) continue;
            if (k === 'gpFrac' && m0.gp < 8) continue;
            if (k === 'tShare' && m0.tShare < 0.08) continue;
            if (k === 'rShare' && m0.rShare < 0.15) continue;
            if (k === 'fpg' && m0.fpg < 8) continue;
            const ev = (m) => m.fpg - dot(P.vol[p.pos], volX(p.pos, m));
            if (k === 'eff') { if (m0.tgtPg + m0.carPg < 5) continue; a.push(ev(m0)); b.push(ev(m1)); continue; }
            a.push(m0[k]); b.push(m1[k]);
        }
        sticky[k] = { label, r: r3(pearson(a, b)), n: a.length };
    }
    // 4 · anatomia dei flop: chi il mercato prendeva nei primi 8 giri (64
    //     pick = 4 squadre × 16 giri: metà draft) e ha finito oltre il waiver
    const anat = { games: 0, volume: 0, efficiency: 0, n: 0, picks: 0, list: [] };
    const byRound = {};
    for (const y of BACKTEST) {
        const adp = ADP[y];
        if (!adp) continue;
        const act = actualRanks(y);
        for (const p of ADV[y].values()) {
            const m = adp.get(`${normName(p.name)}|${p.pos}`);
            if (!m || m.adp > 64) continue;
            const a = act.get(p.gsis);
            const round = Math.ceil(m.adp / 4);
            const rk = (byRound[p.pos] ||= {});
            const bucket = round <= 2 ? '1-2' : round <= 4 ? '3-4' : round <= 6 ? '5-6' : round <= 8 ? '7-8' : round <= 11 ? '9-11' : '12-16';
            const bb = (rk[bucket] ||= { n: 0, starter: 0, elite: 0, bust: 0 });
            bb.n++;
            if (a.rank <= LINE[p.pos]) bb.starter++;
            if (a.rank <= ELITE[p.pos]) bb.elite++;
            if (a.rank > BUST[p.pos]) bb.bust++;
            if (m.adp > 32) continue;
            anat.picks++;
            if (a.rank <= BUST[p.pos]) continue;
            anat.n++;
            const m0 = meas(y - 1, p.gsis), m1 = meas(y, p.gsis);
            let why = 'efficiency';
            if (m1.gpFrac < 0.65) why = 'games';
            else if (m0 && (m1.tShare + m1.rShare) < 0.75 * (m0.tShare + m0.rShare)) why = 'volume';
            anat[why]++;
            anat.list.push({ y, n: p.name, pos: p.pos, adp: r1(m.adp), rank: a.rank, why, gp: m1.gp });
        }
    }
    // in ADP non ci sono giocatori assenti da adv_players (zero partite): li conto a parte
    for (const y of BACKTEST) {
        const adp = ADP[y]; if (!adp) continue;
        const names = new Set([...ADV[y].values()].map(p => `${normName(p.name)}|${p.pos}`));
        for (const [k, v] of adp) {
            if (v.adp > 32 || !OFF.includes(k.split('|')[1]) || names.has(k)) continue;
            anat.picks++; anat.n++; anat.games++;
        }
    }
    anat.list = anat.list.sort((a, b) => a.adp - b.adp).slice(0, 40);
    // 5 · You draw it: la curva dell'età (metodo dei delta) per RB e WR
    const curve = {};
    for (const pos of ['RB', 'WR', 'TE', 'QB']) {
        const d = {};
        for (const y of years) for (const p of ADV[y].values()) {
            if (p.pos !== pos) continue;
            const m0 = meas(y - 1, p.gsis), m1 = meas(y, p.gsis);
            // selezione SIMMETRICA, sulla media delle due stagioni: scegliendo
            // su quella di partenza (fpg ≥ 6) ogni anello della catena eredita la
            // regressione verso la media, e la curva dei WR finiva sotto zero
            if (!m0 || !m1 || m0.gp < 6 || m1.gp < 6 || (m0.fpg + m1.fpg) / 2 < 6) continue;
            const e = y - 1 - (p.rookieYear || (y - 1 - (p.yearsExp ?? 0) + 1)) + 1;   // anno di carriera della stagione di partenza
            if (e < 1 || e > 12) continue;
            (d[e] ||= []).push(m1.fpg - m0.fpg);
        }
        let idx = 100;
        const pts = [{ x: 1, y: 100 }];
        // il delta medio da anno e ad anno e+1, in % dei punti di partenza tipici
        const base = mean([...ADV[LAST_DONE].values()].filter(p => p.pos === pos && p.fpgLeague >= 8).map(p => p.fpgLeague));
        for (let e = 1; e <= 11; e++) {
            const v = d[e];
            if (!v || v.length < 25) break;
            idx += mean(v) / base * 100;
            pts.push({ x: e + 1, y: r1(idx), n: v.length });
        }
        curve[pos] = pts;
    }
    return { line, vol: vol.sort((a, b) => b.f - a.f).slice(0, 260), volR2, sticky, anat, byRound, curve };
}

/* ─────────────────────────────── main ─────────────────────────────── */

function fitTagged(years) { return fit(years); }

async function main() {
    await load();
    const allTrain = []; for (let y = TRAIN_FIRST; y <= LAST_DONE; y++) allTrain.push(y);
    const Pall = fitTagged(allTrain);

    const bt = [], cal = [];
    const written = [];
    for (const y of [...BACKTEST, LIVE, NEXT]) {
        const P = BACKTEST.includes(y) ? fitTagged(allTrain.filter(v => v !== y)) : Pall;
        const data = buildYear(y, P);
        if (BACKTEST.includes(y)) {
            const b = backtestYear(y, data);
            bt.push(b.res); cal.push(...b.cal);
        }
        const file = {
            season: y, generatedAt: new Date().toISOString(),
            status: y <= LAST_DONE ? 'backtest' : y === LIVE ? 'in-progress' : 'next',
            basedOn: y - 1, partialBase: y - 1 === LIVE,
            gamesBase: y - 1 === LIVE ? Math.max(...Object.values(TEAM[LIVE]).map(t => t.games || 0)) : null,
            line: LINE, elite: ELITE, bust: BUST,
            // per il what-if: punti a partita = base + kT·bersagli + kC·portate (+ kQ·quota lanci per i QB)
            model: Object.fromEntries(OFF.map(p => { const k = slopes(P, p); return [p, { kT: r3(k.kT), kC: r3(k.kC), kQ: r3(k.kQ), sd: P.sd[p].map(r3), ...(p === 'QB' ? { cap: r3(P.qbCap) } : {}) }]; })),
            G,
            teams: data.teams, players: data.players,
        };
        const f = path.join(OUT, `draft_forecast_${y}.json`);
        await writeFile(f, JSON.stringify(file));
        written.push(`${y}: ${data.players.length} giocatori`);
    }

    const pooled = {};
    for (const pos of OFF) {
        const v = bt.map(b => b.pos[pos]);
        pooled[pos] = { model: r3(mean(v.map(x => x.model))), naive: r3(mean(v.map(x => x.naive))), adp: r3(mean(v.filter(x => x.adp != null).map(x => x.adp))) };
    }
    const meta = {
        generatedAt: new Date().toISOString(),
        years: [...BACKTEST, LIVE, NEXT], next: NEXT, live: LIVE,
        line: LINE, elite: ELITE, bust: BUST,
        params: {
            team: Object.fromEntries(Object.entries(Pall.team).map(([k, v]) => [k, v.map(r3)])),
            gamma: Pall.gamma, Sbar: Object.fromEntries(Object.entries(Pall.Sbar).map(([k, v]) => [k, r3(v)])),
            share: Object.fromEntries(OFF.map(p => [p, Object.fromEntries(Object.entries(Pall.share[p]).map(([k, v]) => [k, v.map(r3)]))])),
            pts: Object.fromEntries(OFF.map(p => [p, Pall.pts[p].map(r3)])),
            rookie: Pall.rookie,
        },
        backtest: { byYear: bt, pooled, starter: reliability(cal, 'pS', 'hit'), bust: reliability(cal, 'pB', 'bust'), elite: reliability(cal, 'pE', 'el') },
        story: story(Pall),
    };
    await writeFile(path.join(OUT, 'draft_forecast_meta.json'), JSON.stringify(meta));

    console.log('Scritti:', written.join(' · '));
    console.log('γ (rinormalizzazione):', JSON.stringify(Pall.gamma), '· tetto QB', Pall.qbCap.toFixed(3));
    console.log('Volume di squadra:', JSON.stringify(meta.params.team));
    console.log('Punti a partita [1, tgt|car, car|att, eff, epa, young]:', JSON.stringify(meta.params.pts));
    console.log('Backtest (Spearman sui primi 3×linea, media 2019-2025): modello / anno prima / ADP');
    for (const pos of OFF) console.log(`  ${pos}: ${pooled[pos].model} / ${pooled[pos].naive} / ${pooled[pos].adp}`);
    if (process.env.DIAG) for (const pos of OFF) {
        const d = bt.map(b => b.pos[pos].diag);
        console.log(`  diag ${pos}: fpg model ${r3(mean(d.map(x => x.fpg)))} naive ${r3(mean(d.map(x => x.naiveFpg)))} adp ${r3(mean(d.filter(x => x.adpFpg != null).map(x => x.adpFpg)))} · games ${r3(mean(d.map(x => x.games)))}`);
    }
    const s = meta.backtest.starter, b = meta.backtest.bust;
    console.log(`P(starter): Brier ${s.brier} contro ${s.brierBase} del tasso base · bins ${JSON.stringify(s.bins)}`);
    console.log(`P(bust):    Brier ${b.brier} contro ${b.brierBase} · bins ${JSON.stringify(b.bins)}`);
    console.log('Ripetibilità:', JSON.stringify(meta.story.sticky));
    console.log('Flop nei primi 8 giri (ADP ≤ 32):', JSON.stringify({ n: meta.story.anat.n, picks: meta.story.anat.picks, games: meta.story.anat.games, volume: meta.story.anat.volume, eff: meta.story.anat.efficiency }));
}

main().catch(e => { console.error(e); process.exit(1); });
