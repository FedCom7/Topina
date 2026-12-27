/**
 * La redazione del Topina Weekly: legge i risultati, trova le notizie, sceglie
 * l'apertura e riempie le caselle della prima pagina. Conti puri, senza rete e
 * senza DOM; le frasi stanno in magazine-voices.js, l'impaginazione in
 * sections/magazine.js.
 *
 * Due regole:
 *  - un'edizione sa solo quello che si sapeva quel martedì: medie, primati,
 *    titoli e precedenti si fermano alla giornata raccontata;
 *  - ogni notizia ha un valore, e un taglio già usato nelle ultime settimane
 *    vale meno. Per questo l'edizione della week 9 ripercorre le otto prima:
 *    `scelta()` è ricorsiva e tenuta in memoria.
 */
import {
    pickSeeded as pick, poss, inWords, cap, ANGLES, SCORE_LINES, TOP_LINES, SECOND_LINES, LOSER_TOP_LINES, FLOP_LINES,
    BYE_LINES, SLOT_LINES, SERIES_LINES, TABLE_LINES, NEXT_LINES, LAST_LINES, QUOTES, QUOTE_HEADS,
    MOVE_BOTH, MOVE_ADD, MOVE_DROP, NO_MOVES, LETTERS, ADS, PICK_LINES, CORRECTIONS, VINDICATIONS, EARS, PRICES, BYLINES,
} from './magazine-voices.js?v=520';

const P = (v) => parseFloat(v) || 0;
const f2 = (n) => (+n).toFixed(2);
const f1 = (n) => (+n).toFixed(1);
const migliaia = (n) => Math.round(n).toLocaleString('en-US');
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);
const ruolo = (p) => (p.position_in_team || p.position || '').toUpperCase();
const pti = (p) => P(p?.fantasy_points);
const RUOLI = { QB: 'quarterback', RB: 'running back', WR: 'wide receiver', TE: 'tight end', K: 'kicker', DEF: 'defense' };
/** "a 11.22-point" → "an 11.22-point" */
export const articolo = (t) => t.replace(/\b([Aa]) (?=(?:8\d?|11|18)(?:\.\d+)?[-% ])/g, '$1n ');
/** Cognome per titoli e tabelle; le difese restano col nome della squadra ("Broncos") */
const cognome = (p) => {
    const v = String(p?.name || '').replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ');
    return ruolo(p) === 'DEF' ? v.at(-1) : v.slice(1).join(' ') || v[0];
};

/** Il tabellino di un giocatore a parole */
export function tabellino(p) {
    const s = p?.stats || {}, r = ruolo(p), out = [];
    const n = (x, uno, molti = `${uno}s`) => `${x} ${x === 1 ? uno : molti}`;
    const td = (x) => (x ? ` and ${n(x, 'touchdown')}` : '');
    if (r === 'K') {
        const fg = Object.entries(s).filter(([k]) => /^fg_\d/.test(k)).reduce((t, [, v]) => t + P(v), 0);
        if (fg) out.push(n(fg, 'field goal'));
        if (P(s.pat_made)) out.push(n(P(s.pat_made), 'extra point'));
        return elenco(out);
    }
    if (r === 'DEF') {
        const palle = P(s.def_int) + P(s.fum_rec), mete = P(s.def_td) + P(s.def_ret_td);
        if (P(s.sack)) out.push(n(P(s.sack), 'sack'));
        if (palle) out.push(n(palle, 'takeaway'));
        if (mete) out.push(n(mete, 'touchdown'));
        out.push(`${n(P(s.pts_allowed), 'point')} allowed`);
        return elenco(out);
    }
    if (P(s.pass_yds) > 0) out.push(`${P(s.pass_yds)} passing yards${td(P(s.pass_td))}`);
    if (P(s.rush_yds) >= (r === 'RB' ? 1 : 10) || P(s.rush_td)) out.push(`${n(P(s.rush_yds), 'rushing yard')}${td(P(s.rush_td))}`);
    if (P(s.rec) && r !== 'QB') out.push(`${n(P(s.rec), 'catch', 'catches')} for ${P(s.rec_yds)} yards${td(P(s.rec_td))}`);
    return out.join(', ');
}

/** Una settimana è chiusa quando nessun titolare ha ancora la partita da finire. */
export function weekChiusa(wk) {
    const m = (wk?.matchups || []).filter(x => x.team1 && x.team2);
    if (!m.length || !m.every(x => P(x.team1.score) > 0 || P(x.team2.score) > 0)) return false;
    return !m.some(x => [x.team1, x.team2].some(t => (t.starters || []).some(p =>
        p.opponent && !/bye/i.test(p.opponent) && p.status && !/^(win|loss|lost|tie|draw|final|[wlt]\b)/i.test(p.status))));
}

/** Il martedì in cui esce il giornale: il giovedì d'apertura è tre giorni dopo il Labor Day. */
export function dataUscita(anno, week) {
    const d = new Date(Date.UTC(+anno, 8, 1));
    d.setUTCDate(1 + ((8 - d.getUTCDay()) % 7) + 8 + 7 * (week - 1));
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Il miglior schieramento possibile con la rosa di quella settimana */
function ottimo(rosa) {
    const v = [...rosa].sort((a, b) => pti(b) - pti(a)), presi = new Set();
    const prendi = (ruoli, n) => v.filter(p => !presi.has(p) && ruoli.includes(ruolo(p))).slice(0, n)
        .reduce((t, p) => { presi.add(p); return t + pti(p); }, 0);
    return prendi(['QB'], 1) + prendi(['RB'], 2) + prendi(['WR'], 2) + prendi(['TE'], 1)
        + prendi(['RB', 'WR'], 1) + prendi(['K'], 1) + prendi(['DEF'], 1);
}

const SLOT = [['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR'], ['TE', 'TE'], ['W/R', 'Flex'], ['K', 'K'], ['DEF', 'Defense']];
/** Annunci buoni per ogni settimana: chiudono una colonna corta */
export const RIEMPITIVI = (i) => [1, 2].map(j => ({ titolo: '', testo: pick(ADS.filler, i + j) }));
const perSlot = (l, s) => l.starters.filter(p => (p.position || '').toUpperCase() === s);

/**
 * @param o { anno, dati, stagioni, cfg, nomi, corti, stadi, keyOf, citta, romano, calendario }
 * @returns { edizione(week) }
 */
export function redazione(o) {
    const { anno, dati, stagioni, cfg, nomi, corti, stadi, keyOf, calendario } = o;
    const Y = +anno;
    const memo = new Map();
    const stagione = stagioni.find(s => +s.year === Y);
    const indice = (w) => (Y - 2019) * 17 + w;

    // ── I dati, fermi alla settimana ──────────────────────────────

    /** Tutte le partite di una squadra in una stagione, fino a `w` compresa */
    const partiteDi = (s, k, w = 99, conPlayoff = true) => {
        const t = s?.perTeam?.[k];
        return t ? [...t.games, ...(conPlayoff ? t.playoffGames || [] : [])].filter(g => g.week <= w).sort((a, b) => a.week - b.week) : [];
    };
    /** Ogni punteggio di squadra della storia della lega fino all'edizione */
    const punteggi = (w) => stagioni.filter(s => +s.year <= Y).flatMap(s => Object.keys(s.perTeam)
        .flatMap(k => partiteDi(s, k, +s.year === Y ? w : 99).map(g => ({ y: +s.year, w: g.week, k, pts: g.pts, opp: g.opp, oppPts: g.oppPts }))));

    /** Classifica di regular season dopo la week `w` */
    const classifica = (w) => Object.keys(nomi).map(k => {
        const g = partiteDi(stagione, k, Math.min(w, cfg.regularSeasonWeeks), false);
        let n = 0;
        for (let i = g.length - 1; i >= 0 && g[i].won === g.at(-1).won; i--) n++;
        return { k, w: g.filter(x => x.won).length, l: g.filter(x => !x.won).length, pf: g.reduce((t, x) => t + x.pts, 0), serie: g.length ? `${g.at(-1).won ? 'W' : 'L'}${n}` : '–' };
    }).sort((a, b) => b.w - a.w || b.pf - a.pf);

    /** Serie aperta prima della week: { vinta, n } */
    const serieDi = (k, w) => {
        const g = partiteDi(stagione, k, w - 1);
        let n = 0;
        for (let i = g.length - 1; i >= 0 && g[i].won === g.at(-1).won; i--) n++;
        return { vinta: !!g.at(-1)?.won, n, giocate: g.length };
    };
    /** Precedenti di regular season fra due squadre, prima della week */
    const precedenti = (a, b, w) => stagioni.filter(s => +s.year <= Y)
        .flatMap(s => partiteDi(s, a, +s.year === Y ? w - 1 : 99, false).filter(g => g.opp === b).map(g => g.won));

    /** nome → [{ w, k, pts, giocata }], per medie e storia nelle rose */
    const diario = new Map();
    for (const [w, wk] of Object.entries(dati.weeks || {})) for (const m of wk?.matchups || []) for (const t of [m.team1, m.team2]) {
        if (!t) continue;
        for (const p of [...(t.starters || []), ...(t.bench || [])]) {
            if (!diario.has(p.name)) diario.set(p.name, []);
            diario.get(p.name).push({ w: +w, k: keyOf(t.name), pts: pti(p) });
        }
    }
    diario.forEach(v => v.sort((a, b) => a.w - b.w));
    const mediaDi = (p, w) => {
        const v = (diario.get(p.name) || []).filter(x => x.w < w && x.pts !== 0);
        return v.length >= 3 ? v.reduce((t, x) => t + x.pts, 0) / v.length : null;
    };

    const lato = (t) => {
        const starters = (t.starters || []).filter(Boolean), bench = (t.bench || []).filter(Boolean), k = keyOf(t.name);
        const punti = P(t.score), opt = Math.max(punti, ottimo([...starters, ...bench]));
        return { k, nome: nomi[k], corto: corti[k], punti, starters, bench, opt, persi: opt - punti, top: [...starters].sort((a, b) => pti(b) - pti(a)) };
    };
    const giornata = (w) => calendario?.find(g => g.w === w) || null;
    const partite = (w) => (dati.weeks?.[String(w)]?.matchups || []).filter(m => m.team1 && m.team2).map(m => {
        const [a, b] = [lato(m.team1), lato(m.team2)];
        const [v, p] = a.punti >= b.punti ? [a, b] : [b, a];
        const c = giornata(w)?.partite.find(x => [x.casa, x.ospite].includes(a.k) && [x.casa, x.ospite].includes(b.k));
        const tipo = c?.tipo || (w > cfg.regularSeasonWeeks ? 'playoff' : 'regular');
        return { v, p, margine: v.punti - p.punti, tipo, casa: c?.neutro ? null : c?.casa || null, ospite: c?.ospite };
    });

    // ── Le notizie di una partita ─────────────────────────────────

    /** Tutti i tagli possibili, ognuno col suo valore e i campi per le frasi */
    function tagli(g, altra, w) {
        const { v, p, margine: m } = g, out = [];
        const base = {
            w: v.nome, l: p.nome, W: v.corto, L: p.corto, sw: f2(v.punti), sl: f2(p.punti), m: f2(m), mi: Math.round(m),
            mt: m < 1 ? 'less than a point' : `${f2(m)}`, week: w, year: Y,
        };
        const aggiungi = (id, val, extra = {}) => out.push({ id, val, c: { ...base, ...extra } });
        const uomo = (x) => ({ p: x.name, last: cognome(x), pp: f2(pti(x)), pb: Math.round(pti(x)), stat: tabellino(x) || 'a full day of work', usa: x.name });
        const regular = w <= cfg.regularSeasonWeeks, storia = punteggi(w - 1), quest = storia.filter(x => x.y === Y);
        const vinti = SLOT.reduce((n, [s]) => { const a = perSlot(v, s), b = perSlot(p, s); return n + a.filter((x, i) => pti(x) > pti(b[i])).length; }, 0);

        if (g.tipo === 'superbowl') {
            const titoli = stagioni.filter(s => +s.year < Y && s.perTeam[v.k]?.sbWin).length + 1;
            aggiungi('title', 999, { titles: titoli, city: o.citta || 'the title game', roman: o.romano, weeks: w });
        } else if (g.tipo === 'playoff') aggiungi('playoff', 200);
        else if (g.tipo === 'third') aggiungi('third', 5);

        const max = [...storia].sort((a, b) => b.pts - a.pts)[0], min = [...storia].sort((a, b) => a.pts - b.pts)[0];
        const big = Math.round(v.punti), low = Math.round(p.punti);
        if (storia.length > 20 && v.punti > max.pts) aggiungi('recordHigh', 110, { big, old: f2(max.pts), oldW: max.w, oldY: max.y });
        else if (quest.length >= 12 && v.punti > Math.max(...quest.map(x => x.pts))) aggiungi('seasonHigh', 72, { big });
        if (storia.length > 20 && p.punti < min.pts) aggiungi('recordLow', 100, { low });
        else if (quest.length >= 12 && p.punti < Math.min(...quest.map(x => x.pts))) aggiungi('seasonLow', 66, { low });

        if (m < 8) aggiungi('photo', m < 3 ? 86 : 64);
        if (m >= 30) aggiungi('blowout', m >= 60 ? 76 : m >= 45 ? 62 : 50, { slotsW: vinti });

        const sv = serieDi(v.k, w), sp = serieDi(p.k, w);
        if (sp.vinta && sp.n >= 3) aggiungi(sp.n === sp.giocate ? 'unbeaten' : 'streakEnd', 58 + 5 * sp.n, { n: sp.n });
        if (sv.vinta && sv.n >= 2) aggiungi('streak', 40 + 5 * (sv.n + 1), { n: sv.n + 1 });
        if (!sp.vinta && sp.n >= 2) aggiungi('skid', 36 + 5 * (sp.n + 1), { n: sp.n + 1 });
        if (regular && !sv.vinta && sv.n >= 2 && sv.n === sv.giocate) aggiungi('firstWin', 64 + 3 * sv.n, { n: sv.n });

        const pre = precedenti(v.k, p.k, w);
        let n = 0;
        for (let i = pre.length - 1; i >= 0 && pre[i] === pre.at(-1); i--) n++;
        if (regular && n >= 3 && !pre.at(-1)) aggiungi('h2hEnd', 52 + 5 * n, { n });
        if (regular && n >= 3 && pre.at(-1)) aggiungi('h2hOwn', 40 + 4 * n, { n: n + 1 });

        const tv = v.top[0], tp = p.top[0];
        if (tv && pti(tv) >= 32) aggiungi('monster', pti(tv) >= 45 ? 84 : pti(tv) >= 38 ? 68 : 56, uomo(tv));
        if (tp && pti(tp) >= 34 && pti(tp) > pti(tv)) aggiungi('wasted', pti(tp) >= 42 ? 72 : 57, uomo(tp));
        if (p.opt > v.punti) aggiungi('bench', m < 12 ? 63 : 52, { left: f2(p.persi), opt: f2(p.opt) });
        if (altra) {
            if (p.punti > altra.v.punti) aggiungi('unlucky', 60);
            if (v.punti < altra.p.punti) aggiungi('lucky', 58);
        }
        for (const x of v.starters) {
            const prima = (diario.get(x.name) || []).filter(e => e.w < w).at(-1);
            if (!prima || prima.k === v.k) continue;
            if (prima.k === p.k && pti(x) >= 14) aggiungi('revenge', 60 + pti(x) / 2, { ...uomo(x), until: prima.w });
        }
        for (const x of v.starters) {
            const suo = (diario.get(x.name) || []).filter(e => e.w < w);
            if (w >= 2 && pti(x) >= 17 && !suo.some(e => e.k === v.k) && suo.at(-1)?.k !== p.k) aggiungi('pickup', 46 + pti(x) / 2, uomo(x));
        }
        const k = v.starters.find(x => ruolo(x) === 'K'), d = v.starters.find(x => ruolo(x) === 'DEF');
        if (k && d && pti(k) + pti(d) > m && pti(k) + pti(d) >= 22) aggiungi('kicking', 56, { k: k.name, d: d.name, kd: f2(pti(k) + pti(d)) });

        if (regular) {
            const ora = classifica(w), prima = classifica(w - 1), rec = (t, x) => { const r = t.find(y => y.k === x); return `${r.w}-${r.l}`; };
            const diff = (prima.find(x => x.k === p.k)?.w || 0) - (prima.find(x => x.k === v.k)?.w || 0);
            if (diff >= 3) aggiungi('upset', 52 + 4 * diff, { recW: rec(prima, v.k), recL: rec(prima, p.k) });
            const resta = cfg.regularSeasonWeeks - w;
            const deciso = (t, r) => t[0].w - t[1].w > r;
            if (ora[0].k === v.k) {
                if (w >= 3 && prima[0].k !== v.k) aggiungi('first', 62, { rec: rec(ora, v.k) });
                // all'ultima giornata, a pari vittorie, decidono i punti: anche lì è chiuso
                if ((deciso(ora, resta) || resta === 0) && !deciso(prima, resta + 1)) aggiungi('clinch', 88, { rec: rec(ora, v.k), left: resta });
            }
        }
        if (g.tipo === 'rivalry') aggiungi('rivalry', 70);
        aggiungi('plain', 20, tv ? uomo(tv) : {});
        return out;
    }

    // ── La scelta della prima pagina ──────────────────────────────

    const EROI = {
        title: ['field'], monster: ['portrait'], revenge: ['portrait'], pickup: ['portrait'], wasted: ['portrait'],
        first: ['race'], clinch: ['race'], blowout: ['tape', 'stadium'], photo: ['duel', 'tape'], bench: ['tape'], rivalry: ['duel', 'stadium'],
    };
    const GIRO_EROI = ['stadium', 'duel', 'tape', 'race', 'portrait', 'field'];

    /** { gare, apertura, spalla, eroe }: con le settimane già stampate alle spalle */
    function scelta(w) {
        if (memo.has(w)) return memo.get(w);
        const gare = partite(w);
        if (!gare.length) { memo.set(w, null); return null; }
        const passate = [1, 2, 3].map(i => (w - i >= 1 ? scelta(w - i) : null));
        const storico = [];
        for (let i = 1; i < w; i++) { const s = scelta(i); if (s) storico.push(s.apertura.id, s.spalla?.id); }
        const stanco = (id) => passate.reduce((t, s, i) => t + (s?.apertura.id === id ? [34, 20, 10][i] : 0) + (s?.spalla?.id === id ? [18, 9, 4][i] : 0), 0);
        const tutte = gare.flatMap((g, i) => tagli(g, gare[1 - i], w).map(t => ({ ...t, g, netto: t.val - stanco(t.id), volta: storico.filter(x => x === t.id).length + Y })));
        const migliore = (v) => [...v].sort((a, b) => b.netto - a.netto)[0] || null;
        const apertura = migliore(tutte);
        const spalla = migliore(tutte.filter(t => t.g !== apertura.g && t.id !== apertura.id));
        // la foto: prima quelle adatte alla notizia, poi a rotazione; mai due di fila uguali
        const g = apertura.g, si = (x) => x === 'stadium' ? !!stadi[g.casa] : x === 'race' ? w >= 4 && w <= cfg.regularSeasonWeeks : true;
        const giro = GIRO_EROI.map((_, i) => GIRO_EROI[(i + indice(w)) % GIRO_EROI.length]);
        const eroe = apertura.id === 'title' ? 'field' : [...(EROI[apertura.id] || []), ...giro].find(x => si(x) && x !== passate[0]?.eroe);
        const s = { gare, tutte, apertura, spalla, eroe };
        memo.set(w, s);
        return s;
    }

    // ── I pronostici, con il loro bilancio vero ───────────────────

    const mediaSq = (k, w, campo) => { const g = partiteDi(stagione, k, w); return g.length ? g.reduce((t, x) => t + x[campo], 0) / g.length : 0; };
    /** I pronostici stampati nell'edizione della week `w`, per la week dopo */
    function pronostici(w) {
        return (giornata(w + 1)?.partite || []).map(x => {
            const att = (a, b) => (mediaSq(a, w, 'pts') * 2 + mediaSq(b, w, 'oppPts')) / 3;
            const [a, b] = [x.casa, x.ospite].map((k, i, v) => ({ k, att: att(k, v[1 - i]) }));
            const [f, u] = a.att >= b.att ? [a, b] : [b, a];
            const pu = Math.round(u.att), pf = Math.max(pu + 1, Math.round(f.att));
            return { ...x, f: f.k, u: u.k, pf, pu };
        });
    }
    /** Com'è andata: gli esiti dei pronostici per la week `w` */
    const esiti = (w) => {
        const g = w >= 2 ? partite(w) : [];
        return (w >= 2 ? pronostici(w - 1) : []).map(x => {
            const r = g.find(y => [y.v.k, y.p.k].includes(x.f) && [y.v.k, y.p.k].includes(x.u));
            return r ? { ...x, preso: r.v.k === x.f, margine: r.margine } : null;
        }).filter(Boolean);
    };
    const bilancio = (w) => { const v = Array.from({ length: w }, (_, i) => esiti(i + 1)).flat(); return { si: v.filter(x => x.preso).length, no: v.filter(x => !x.preso).length }; };

    // ── Pezzi del giornale ────────────────────────────────────────

    const nota = (titolo, testo) => ({ titolo, testo });

    function tabellaClassifica(w) {
        return `<table class="mg-agate"><thead><tr><th>Team</th><th>W</th><th>L</th><th>Pts</th><th>Strk</th></tr></thead><tbody>${classifica(w).map(r =>
            `<tr><td>${nomi[r.k]}</td><td>${r.w}</td><td>${r.l}</td><td>${migliaia(r.pf)}</td><td>${r.serie}</td></tr>`).join('')}</tbody></table>`;
    }

    /** Il tabellino della settimana: le quattro squadre, ruolo per ruolo */
    function tabellaRisultati(gare) {
        const col = gare.flatMap((g, i) => (g.casa === g.v.k ? [g.p, g.v] : [g.v, g.p]).map((s, j) => ({ s, v: s === g.v, sep: i > 0 && j === 0 })));
        const cella = (c, t, tag = 'td') => `<${tag} class="${[c.v && 'vince', c.sep && 'sep'].filter(Boolean).join(' ')}">${t}</${tag}>`;
        return `<table class="mg-agate mg-box"><thead><tr><th></th>${col.map(c => cella(c, c.s.corto, 'th')).join('')}</tr></thead><tbody>${
            SLOT.map(([s, et]) => `<tr><td>${et}</td>${col.map(c => cella(c, f1(perSlot(c.s, s).reduce((t, p) => t + pti(p), 0)))).join('')}</tr>`).join('')
        }</tbody><tfoot><tr><td>Total</td>${col.map(c => cella(c, f2(c.s.punti))).join('')}</tr></tfoot></table>`;
    }

    function capilista(gare) {
        const tutti = gare.flatMap(g => [g.v, g.p]).flatMap(s => s.starters);
        const riga = (et, campo) => {
            const v = tutti.filter(p => P(p.stats?.[campo]) > 0).sort((a, b) => P(b.stats[campo]) - P(a.stats[campo])).slice(0, 3);
            return v.length ? `<b>${et}.</b> ${v.map(p => `${p.name} ${P(p.stats[campo])}`).join(', ')}.` : '';
        };
        return [`${riga('Passing yards', 'pass_yds')} ${riga('Rushing yards', 'rush_yds')}`, riga('Receiving yards', 'rec_yds')];
    }

    /** Il mercato: arrivi e partenze di ogni squadra rispetto alla settimana prima */
    function mercato(w) {
        const rosa = (x) => Object.fromEntries((dati.weeks[String(x)]?.matchups || []).flatMap(m => [m.team1, m.team2]).filter(Boolean)
            .map(t => [keyOf(t.name), new Set([...(t.starters || []), ...(t.bench || [])].map(p => p.name))]));
        if (w < 2) return [];
        const prima = rosa(w - 1), ora = rosa(w), i = indice(w);
        return Object.keys(ora).filter(k => prima[k]).map((k, j) => {
            const su = [...ora[k]].filter(n => !prima[k].has(n)), giu = [...prima[k]].filter(n => !ora[k].has(n));
            if (!su.length && !giu.length) return null;
            const arrivo = (n) => {
                const ex = (diario.get(n) || []).filter(e => e.w < w).at(-1);
                return !ex ? n : ex.k === k ? `${n} (back after leaving in Week ${ex.w})` : `${n} (${corti[ex.k]} until Week ${ex.w})`;
            };
            const partenza = (n) => {
                const pts = (diario.get(n) || []).filter(e => e.w < w && e.k === k).reduce((t, e) => t + e.pts, 0);
                return `${n} (${f1(pts)} points in their colors)`;
            };
            // chi cambia mezza rosa farebbe un paragrafo infinito: tre nomi e il conto
            const corta = (v, f) => (v.length > 3 ? elenco([...v.slice(0, 3).map(f), `${inWords(v.length - 3)} more`]) : elenco(v.map(f)));
            const c = { t: nomi[k], add: corta(su, arrivo), drop: corta(giu, partenza) };
            return { n: su.length + giu.length, testo: pick(su.length && giu.length ? MOVE_BOTH : su.length ? MOVE_ADD : MOVE_DROP, i + j)(c) };
        }).filter(Boolean).sort((a, b) => b.n - a.n).map(x => x.testo);
    }

    /** Un anno fa, due anni fa… la stessa settimana */
    function almanacco(w) {
        const v = punteggi(w - 1).filter(x => x.y < Y && x.w === w && x.pts > x.oppPts);
        const anni = [...new Set(v.map(x => x.y))];
        if (!anni.length) return null;
        const y = anni[indice(w) % anni.length], x = v.filter(e => e.y === y).sort((a, b) => b.pts - a.pts)[0];
        return `<b>${y}.</b> ${nomi[x.k]} beat ${nomi[x.opp]} ${f2(x.pts)} to ${f2(x.oppPts)}, the best score of Week ${w} that year.`;
    }

    /** I trafiletti: i migliori (e i peggiori) della settimana, uno per ruolo */
    function trafiletti(w, gare, usati) {
        const tutti = gare.flatMap(g => [g.v, g.p]).flatMap(s => s.starters.map(p => ({ p, s })));
        const primo = (r) => tutti.filter(x => ruolo(x.p) === r).sort((a, b) => pti(b.p) - pti(a.p))[0];
        const riga = (x) => `${x.p.name}, ${x.s.nome}: ${f2(pti(x.p))} points${tabellino(x.p) ? ` (${tabellino(x.p)})` : ''}.`;
        const scarto = tutti.map(x => ({ ...x, m: mediaDi(x.p, w) })).filter(x => x.m >= 7).map(x => ({ ...x, d: pti(x.p) - x.m }));
        const su = [...scarto].sort((a, b) => b.d - a.d)[0], giu = [...scarto].sort((a, b) => a.d - b.d)[0];
        const panca = gare.flatMap(g => [g.v, g.p]).flatMap(s => s.bench.map(p => ({ p, s }))).sort((a, b) => pti(b.p) - pti(a.p))[0];
        const v = [
            ['Arm of the week', primo('QB')], ['Hands of the week', primo('WR')], ['Boot of the week', primo('K')], ['Legs of the week', primo('RB')],
            ['Wall of the week', primo('DEF')], ['Tight end of the week', primo('TE')],
        ].filter(([, x]) => x && pti(x.p) > 0).map(([t, x]) => ({ t, p: x.p.name, testo: riga(x) }));
        const speciali = [
            su && su.d >= 10 && { t: 'Surprise of the week', p: su.p.name, testo: `${su.p.name}, ${su.s.nome}: ${f2(pti(su.p))} points, from a man averaging ${f1(su.m)}.` },
            giu && giu.d <= -8 && { t: 'Missing in action', p: giu.p.name, testo: `${giu.p.name}, ${giu.s.nome}: ${f2(pti(giu.p))} points against an average of ${f1(giu.m)}.` },
            panca && pti(panca.p) >= 15 && { t: 'Seen from the bench', p: panca.p.name, testo: `${panca.p.name} scored ${f2(pti(panca.p))} while ${panca.s.nome} kept him in a jacket.` },
        ].filter(Boolean);
        const i = indice(w), giro = v.map((_, j) => v[(j + i) % v.length]);
        const scelti = [], nomiPresi = new Set(usati);
        for (const x of [speciali[i % (speciali.length || 1)], ...giro, ...speciali, ...giro.map(y => ({ ...y, forza: true }))]) {
            if (!x || scelti.length === 4 || scelti.some(y => y.t === x.t) || (!x.forza && nomiPresi.has(x.p))) continue;
            scelti.push(x); nomiPresi.add(x.p);
        }
        // il trafiletto "speciale" non sempre in cima
        if (i % 2) scelti.push(scelti.shift());
        return scelti.map(x => `<b class="mg-run">${x.t}.</b> ${x.testo}`);
    }

    const flopDi = (lati, w, usati) => lati.flatMap(s => s.starters.map(p => ({ p, t: s, m: mediaDi(p, w) })))
        .filter(x => x.m >= 9 && !usati.has(x.p.name) && pti(x.p) < x.m * 0.55 && !/bye/i.test(x.p.opponent || ''))
        .sort((a, b) => (pti(a.p) - a.m) - (pti(b.p) - b.m))[0] || null;
    const inBye = (lati) => lati.flatMap(s => s.starters.map(p => ({ p, t: s }))).find(x => /bye/i.test(x.p.opponent || '')) || null;

    const frase = (id, campo, c, n) => { const x = pick(ANGLES[id][campo], n)(c); return typeof x === 'string' ? articolo(x) : x; };
    // il margine è già nel punteggio: queste non si ripetono come notizia di passaggio
    const SOLO_MARGINE = new Set(['photo', 'blowout', 'plain', 'title', 'playoff', 'third', 'rivalry']);
    // notizie che dicono la stessa cosa in due modi
    const COPPIE = [['recordHigh', 'seasonHigh'], ['h2hOwn', 'streak'], ['bench', 'unlucky'], ['first', 'clinch'], ['skid', 'firstWin']];

    /** Le altre notizie della stessa partita, dalla più importante, senza ripetere giocatori */
    function contorno(t, usati) {
        const visti = new Set([t.id]), out = [];
        COPPIE.forEach(v => { if (v.includes(t.id)) v.forEach(x => visti.add(x)); });
        for (const x of [...scelta(t.c.week).tutte].filter(y => y.g === t.g).sort((a, b) => b.val - a.val)) {
            if (visti.has(x.id) || SOLO_MARGINE.has(x.id) || (x.c.usa && usati.has(x.c.usa))) continue;
            visti.add(x.id);
            COPPIE.forEach(v => { if (v.includes(x.id)) v.forEach(y => visti.add(y)); });
            if (x.c.usa) usati.add(x.c.usa);
            out.push(cap(frase(x.id, 'body', x.c, x.volta)));
        }
        return out;
    }

    /** I capoversi di una partita. `lungo`: pezzo d'apertura, altrimenti la spalla */
    function pezzo(t, w, usati, lungo) {
        const { g } = t, i = indice(w) + (lungo ? 0 : 2), { v, p } = g, c = t.c;
        const luogo = g.tipo === 'superbowl' ? o.citta : stadi[g.casa];
        const uso = (x, banca, extra = {}) => { usati.add(x.name); return pick(banca, i)({ ...c, p: x.name, pp: f2(pti(x)), stat: tabellino(x), ...extra }); };
        if (c.usa) usati.add(c.usa);

        const p1 = [`${luogo ? `<span class="mg-dateline">${luogo.toUpperCase()}</span> ` : ''}${frase(t.id, 'lede', c, t.volta)}`, pick(SCORE_LINES, i)(c)];
        const top = v.top.find(x => !usati.has(x.name) && tabellino(x));
        const giaTop = t.c.usa === v.top[0]?.name;
        if (top) p1.push(giaTop ? uso(top, [SECOND_LINES[0]]) : uso(top, TOP_LINES));
        const secondo = v.top.find(x => !usati.has(x.name));
        if (lungo && !giaTop && secondo) p1.push(uso(secondo, SECOND_LINES));

        const extra = contorno(t, usati);
        const p2 = [];
        if (extra[0]) p2.push(extra[0]);
        const bye = inBye([p, v]), flop = flopDi([p, v], w, usati);
        const divari = SLOT.map(([s, et]) => {
            const [a, b] = [perSlot(v, s), perSlot(p, s)].map(x => [...x].sort((y, z) => pti(z) - pti(y)));
            return a[0] && b[0] && !usati.has(a[0].name) ? { et: et === 'Flex' ? 'the flex' : RUOLI[s], a: a[0], b: b[0], d: pti(a[0]) - pti(b[0]) } : null;
        }).filter(Boolean).sort((a, b) => b.d - a.d);
        if (flop) p2.push(uso(flop.p, FLOP_LINES, { avg: f1(flop.m), t: flop.t.nome }));
        if (lungo && bye) { usati.add(bye.p.name); p2.push(pick(BYE_LINES, i)({ p: bye.p.name, t: bye.t.nome })); }
        if (lungo && divari[0]?.d >= 6) { usati.add(divari[0].a.name); p2.push(pick(SLOT_LINES, i)({ slot: divari[0].et, a: divari[0].a.name, b: divari[0].b.name, d: f1(divari[0].d) })); }
        const cons = p.top[0] && !usati.has(p.top[0].name) ? p.top[0] : null;
        if (cons && (lungo || !flop)) p2.push(uso(cons, LOSER_TOP_LINES));
        if (extra[1]) p2.push(extra[1]);
        // la panchina che non avrebbe cambiato niente: se avesse cambiato, è già una notizia
        if (lungo && p.persi >= 8 && p.opt <= v.punti) p2.push(`${p.nome} had another ${f1(p.persi)} points sitting on the bench, though even those would not have been enough.`);
        const terzo = lungo && v.top.find(x => !usati.has(x.name) && pti(x) >= 9);
        if (terzo) { usati.add(terzo.name); p2.push(`${v.nome} also had ${f2(pti(terzo))} from ${terzo.name}.`); }

        const p3 = [];
        const regular = w <= cfg.regularSeasonWeeks;
        const pre = precedenti(v.k, p.k, w), a = pre.filter(Boolean).length + (regular ? 1 : 0), b = pre.length - pre.filter(Boolean).length;
        if (pre.length) p3.push(pick(SERIES_LINES, i)({ ...c, a: Math.max(a, b), b: Math.min(a, b), tied: a === b, lead: a > b ? v.nome : p.nome }));
        if (regular && lungo) {
            const cl = classifica(w), r = (k) => cl.find(x => x.k === k), pos = cl.findIndex(x => x.k === v.k) + 1;
            if (!['first', 'clinch'].includes(t.id)) p3.push(pick(TABLE_LINES, i)({ ...c, rec: `${r(v.k).w}-${r(v.k).l}`, recl: `${r(p.k).w}-${r(p.k).l}`, pos: pos === 1 ? 'in first place' : ['', '', 'second', 'third', 'last'][pos] }));
        }
        if (extra[2]) p3.push(extra[2]);
        if (lungo && extra[3]) p3.push(extra[3]);
        if (lungo) {
            const pros = giornata(w + 1)?.partite || [], avv = (k) => { const x = pros.find(y => [y.casa, y.ospite].includes(k)); return x ? nomi[x.casa === k ? x.ospite : x.casa] : null; };
            if (t.id === 'title') p3.push(pick(LAST_LINES, i));
            else if (avv(v.k) && avv(p.k) && avv(v.k) !== p.nome) p3.push(pick(NEXT_LINES, i)({ ...c, next: avv(v.k), lnext: avv(p.k) }));
        }
        return [p1.join(' '), p2.join(' '), p3.join(' ')];
    }

    // ── La colonna di destra: quattro rubriche a rotazione ────────

    function colonna(w, s) {
        const i = indice(w), lati = s.gare.flatMap(g => [g.v, g.p]);
        const moves = mercato(w), fine = w > cfg.regularSeasonWeeks;
        const flop = flopDi(lati, w, new Set()), spreco = [...lati].sort((a, b) => b.persi - a.persi)[0];
        const panca = lati.flatMap(x => x.bench.map(p => ({ p, t: x }))).sort((a, b) => pti(b.p) - pti(a.p))[0];
        const top = lati.flatMap(x => x.starters.map(p => ({ p, t: x }))).sort((a, b) => pti(b.p) - pti(a.p))[0];
        const k = lati.flatMap(x => x.starters.map(p => ({ p, t: x }))).filter(x => ruolo(x.p) === 'K').sort((a, b) => pti(b.p) - pti(a.p))[0];
        const per = (x) => ({ p: x.p.name, last: cognome(x.p), pp: f2(pti(x.p)), t: x.t.nome, avg: x.m && f1(x.m), pos: RUOLI[ruolo(x.p)] });
        const pr = esiti(w), errati = pr.filter(x => !x.preso);

        const pezzi = {
            classifica: nota(fine ? 'Final regular-season standings' : `Standings after Week ${w}`, tabellaClassifica(w)),
            mercato: moves.length ? nota('Transactions', moves.slice(0, 2).join(' ')) : w >= 2 && !fine ? nota('Transactions', pick(NO_MOVES, i)) : null,
            mercato2: moves.length > 2 ? nota('Also on the move', moves.slice(2).join(' ')) : null,
            storia: almanacco(w) && nota('This week in history', almanacco(w)),
            errata: errati.length ? nota('Correction', pick(CORRECTIONS, i)({ f: nomi[errati[0].f], u: nomi[errati[0].u], m: f2(errati[0].margine) }))
                : pr.length === 2 && i % 2 ? nota('No correction', pick(VINDICATIONS, i)()) : null,
        };
        const lettera = (v) => `<q>${v[0]}</q><span class="mg-firma">${v[1]}</span>`;
        const lettere = [
            panca && pti(panca.p) >= 18 && pick(LETTERS.bench, i)(per(panca)), flop && pick(LETTERS.flop, i)(per(flop)),
            pick(LETTERS.win, i)({ t: s.gare[i % s.gare.length].v.nome }), pick(LETTERS.loss, i)({ t: s.gare[(i + 1) % s.gare.length].p.nome }),
            errati.length && LETTERS.paper[0]({ t: nomi[errati[0].f] }),
        ].filter(Boolean);
        const skid = classifica(w).find(x => /^L[3-9]/.test(x.serie));
        const annunci = [
            flop && pick(ADS.flop, i)(per(flop)), spreco?.persi >= 15 && pick(ADS.left, i)({ left: f1(spreco.persi), t: spreco.nome }),
            !fine && skid && pick(ADS.skid, i)({ t: nomi[skid.k] }), top && ADS.top[0](per(top)), k && pti(k.p) >= 12 && ADS.kick[0](per(k)),
        ].filter(Boolean);
        const quali = (v, n) => v.map((_, j) => v[(j + i) % v.length]).slice(0, n);

        const temi = [
            { nome: 'The Notebook', sotto: 'signings, standings, leftovers', voci: [pezzi.mercato, pezzi.classifica, pezzi.mercato2, pezzi.storia, pezzi.errata] },
            { nome: 'Letters', sotto: 'the editor reads them all', voci: [...quali(lettere, 3).map((x, j) => nota(j ? '' : 'From our readers', lettera(x))), pezzi.classifica, pezzi.mercato] },
            { nome: 'The Wire', sotto: 'who came, who went', voci: [pezzi.mercato || pezzi.storia, pezzi.mercato2, pezzi.errata, pezzi.classifica, pezzi.mercato && pezzi.storia] },
            { nome: 'Classifieds', sotto: 'buy, sell, regret', voci: [...quali(annunci, 3), pick(ADS.filler, i)].map(x => nota('', x)).concat(pezzi.classifica, pezzi.errata || pezzi.storia) },
        ];
        // le tabelle in coda riempiono la colonna fino in fondo: marcatori della settimana e della stagione
        const tab = (righe, et) => `<table class="mg-agate"><thead><tr><th>Player</th><th></th><th>${et}</th></tr></thead><tbody>${righe.map(x => `<tr><td>${x.n}</td><td>${x.t}</td><td>${x.v}</td></tr>`).join('')}</tbody></table>`;
        const sett = lati.flatMap(x => x.starters.map(p => ({ p, t: x }))).sort((a, b) => pti(b.p) - pti(a.p)).slice(0, 8)
            .map(x => ({ n: cognome(x.p), t: x.t.corto, v: f2(pti(x.p)) }));
        const anno8 = [...diario].map(([n, v]) => ({ n, v: v.filter(e => e.w <= w && e.pts !== 0) })).filter(x => x.v.length >= Math.max(3, w / 2))
            .map(x => ({ n: x.n.split(' ').slice(1).join(' ').replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/, '') || x.n, t: corti[x.v.at(-1).k], m: x.v.reduce((t, e) => t + e.pts, 0) / x.v.length }))
            .sort((a, b) => b.m - a.m).slice(0, 6).map(x => ({ ...x, v: f1(x.m) }));
        const tema = temi[(i + Math.floor(i / 4)) % 4];
        return { ...tema, voci: [...tema.voci.filter(Boolean), { ...nota('Top scorers of the week', tab(sett, 'Pts')), riempi: true }, ...(anno8.length ? [{ ...nota('Season averages', tab(anno8, 'Avg')), riempi: true }] : []),
            // e se avanza ancora posto, le brevi che il tema di questa settimana non ha già usato
            ...(tema.nome === 'Letters' ? annunci.slice(0, 2).map(x => nota('', x)) : quali(lettere, 2).map((x, j) => nota(j ? '' : 'Letters', lettera(x)))),
            ...RIEMPITIVI(i)].map((x, j, v) => (j >= v.length - 4 ? { ...x, riempi: true } : x)) };
    }

    // ── La riga dei numeri: meteo, cifre, borsa ───────────────────

    function numeri(w, s) {
        const i = indice(w), lati = s.gare.flatMap(g => [g.v, g.p]), tit = lati.flatMap(x => x.starters);
        const alto = Math.max(...lati.map(x => x.punti)), basso = Math.min(...lati.map(x => x.punti));
        const mod = (x) => (x.punti === alto ? 'hot' : x.punti === basso ? 'cold' : '');
        const tema = i % 3;
        if (tema === 1 && w >= 3) {
            const v = lati.map(x => ({ x, d: x.punti - mediaSq(x.k, w - 1, 'pts') })).sort((a, b) => b.d - a.d);
            const uomini = tit.map(p => ({ p, m: mediaDi(p, w) })).filter(y => y.m >= 6).map(y => ({ ...y, d: pti(y.p) - y.m })).sort((a, b) => b.d - a.d);
            const voce = (et, d, m) => ({ value: Math.abs(Math.round(d)), unit: Math.abs(d) < .5 ? '=' : d > 0 ? '▲' : '▼', label: et, note: `average ${f1(m)}`, mod: Math.abs(d) < .5 ? '' : d > 0 ? 'hot' : 'cold' });
            return { titolo: 'The Market', voci: [...v.map(y => voce(y.x.corto, y.d, y.x.punti - y.d)), ...[uomini[0], uomini.at(-1)].filter(Boolean).map(y => voce(cognome(y.p), y.d, y.m))] };
        }
        if (tema === 2) {
            const som = (...campi) => tit.reduce((t, p) => t + campi.reduce((n, c) => n + P(p.stats?.[c]), 0), 0);
            const v = [
                { value: Math.round(som('pass_td', 'rush_td', 'rec_td', 'ret_td', 'def_td')), unit: '', label: 'Touchdowns', note: 'thrown, run and caught' },
                { value: Math.round(lati.reduce((t, x) => t + x.persi, 0)), unit: 'pts', label: 'Left on benches', note: 'against the best lineups' },
                { value: Math.round(lati.reduce((t, x) => t + x.punti, 0)), unit: 'pts', label: 'Total scoring', note: 'the whole league' },
                { value: tit.filter(p => pti(p) >= 20).length, unit: '', label: '20-point games', note: `out of ${tit.length} starters` },
                { value: Math.round(som('rush_yds')), unit: 'yds', label: 'On the ground', note: 'rushing, all starters' },
                { value: Math.round(som('pass_int', 'fum_lost')), unit: '', label: 'Turnovers', note: 'interceptions and fumbles' },
                { value: Math.round(som('rec')), unit: '', label: 'Catches', note: 'one point each' },
                { value: Math.round(Math.max(...s.gare.map(g => g.margine))), unit: 'pts', label: 'Widest margin', note: 'of the week' },
                { value: tit.filter(p => pti(p) <= 0).length, unit: '', label: 'Goose eggs', note: 'starters with nothing' },
            ];
            return { titolo: 'By the Numbers', voci: v.map((_, j) => v[(j + i) % v.length]).slice(0, 6) };
        }
        const cielo = (x) => { const m = w > 2 ? mediaSq(x.k, w - 1, 'pts') : 125, d = x.punti - m; return d > 35 ? 'Heat wave' : d > 12 ? 'Hot and sunny' : d > -8 ? 'Fair' : d > -25 ? 'Cloudy, cooler' : d > -40 ? 'Cold rain' : 'Deep freeze'; };
        const ord = [...tit].filter(p => pti(p) > 0).sort((a, b) => pti(b) - pti(a));
        return {
            titolo: 'Weather', voci: [...lati.map(x => ({ value: Math.round(x.punti), unit: '°', label: x.corto, note: cielo(x), mod: mod(x) })),
                { value: Math.round(pti(ord[0])), unit: '°', label: cognome(ord[0]), note: 'high of the week', mod: 'hot' },
                { value: Math.round(pti(ord.at(-1))), unit: '°', label: cognome(ord.at(-1)), note: 'low of the week', mod: 'cold' }],
        };
    }

    function striscia(w) {
        const p = pronostici(w), b = bilancio(w), i = indice(w), dopo = giornata(w + 1);
        const conto = b.si + b.no ? `Our picks this season: ${b.si} right, ${b.no} wrong` : 'Our first picks of the season';
        if (!p.length) {
            const top = classifica(w)[0], best = punteggi(w).filter(x => x.y === Y).sort((a, c) => c.pts - a.pts)[0];
            return {
                marker: 'Season over', t1: 'The year', t2: 'in two paragraphs',
                left: `${nomi[top.k]} finished the regular season on top at ${top.w}-${top.l}, with ${migliaia(top.pf)} points.`,
                right: `The best score of the season was ${f2(best.pts)}, by ${nomi[best.k]} in Week ${best.w}.`, link: conto, href: '#history',
            };
        }
        const dove = (x) => (x.neutro ? ` in ${o.citta || 'the final'}` : stadi[x.casa] ? ` at ${stadi[x.casa]}` : '');
        const v = p.map((x, j) => (x.tipo === 'third' ? 'Third place: ' : '') + cap(pick(PICK_LINES, i + j)({ f: nomi[x.f], u: nomi[x.u], a: x.pf, b: x.pu, at: dove(x) })));
        const [marker, t1, t2] = dopo.tipo === 'superbowl' ? ['Super Bowl', 'One game', 'for the trophy']
            : dopo.tipo === 'playoff' ? ['Playoffs', 'Win or', 'go home']
                : dopo.tipo === 'rivalry' ? ['Rivalry Week', 'Special uniforms,', 'old grudges']
                    : [`Week ${w + 1}`, ...pick([['Our picks', 'for next Sunday'], ['Looking', 'ahead'], ['Who wins', 'next week?'], ['The Weekly', 'sticks its neck out']], i)];
        return { marker, t1, t2, left: v[0] || '', right: v[1] || '', link: `${conto} · Full schedule`, href: '#schedule' };
    }

    function piede(w, s) {
        const i = indice(w), cl = classifica(w), lati = s.gare.flatMap(g => [g.v, g.p]);
        if (s.apertura.id === 'title') return { title: 'See you at the draft', line1: 'Offseason', line2: 'the arguing starts today' };
        if (w === cfg.playoffWeek) return { title: 'Two teams, one trophy', line1: 'The final', line2: s.gare.map(g => g.v.nome).join(' against ') };
        const resta = cfg.regularSeasonWeeks - w, gap = cl[0].w - cl[1].w, caldo = cl.find(x => /^W([4-9]|\d\d)/.test(x.serie)), freddo = cl.find(x => /^L([4-9]|\d\d)/.test(x.serie));
        const spreco = [...lati].sort((a, b) => b.persi - a.persi)[0];
        const v = [
            gap <= 1 && w >= 3 && { title: 'The race for No. 1', line1: gap ? 'One game apart' : 'Dead level', line2: `${nomi[cl[0].k]} and ${nomi[cl[1].k]} at the top` },
            caldo && { title: `Can anyone stop ${corti[caldo.k]}?`, line1: `${cap(inWords(+caldo.serie.slice(1)))} straight wins`, line2: 'and the list is getting longer' },
            freddo && { title: 'Looking for a win', line1: nomi[freddo.k], line2: `${inWords(+freddo.serie.slice(1))} defeats in a row` },
            spreco.persi >= 20 && { title: 'Points gone missing', line1: `${f1(spreco.persi)} left behind`, line2: `on the ${spreco.nome} bench` },
            resta > 0 && resta <= 5 && { title: 'The clock is ticking', line1: `${cap(inWords(resta))} week${resta === 1 ? '' : 's'} left`, line2: 'before the playoffs' },
            { title: 'Battle at the bottom', line1: nomi[cl[3].k], line2: `last at ${cl[3].w}-${cl[3].l}, ${cl[2].w === cl[3].w ? 'on points alone' : `${inWords(cl[2].w - cl[3].w)} behind ${nomi[cl[2].k]}`}` },
        ].filter(Boolean);
        if (resta === 0) return { title: 'The playoffs are set', line1: 'Four teams', line2: 'nobody goes home yet' };
        const ieri = w > 1 && scelta(w - 1) ? piede(w - 1, scelta(w - 1)).title : null, x = v[i % v.length];
        return x.title === ieri ? v[(i + 1) % v.length] : x;
    }

    function interviste(w, s) {
        const { apertura: t } = s, i = indice(w), m = t.g.margine;
        const perde = t.id === 'bench' || (i % 3 === 2 && !['title', 'playoff', 'recordHigh', 'monster'].includes(t.id));
        const gruppo = t.id === 'title' ? 'title' : t.id === 'playoff' ? 'playoff' : perde ? (t.g.p.opt > t.g.v.punti ? 'benched' : 'beaten')
            : m < 8 ? 'close' : ['streak', 'unbeaten'].includes(t.id) ? 'streak' : m >= 35 ? 'rout' : 'plain';
        const [io, altro] = perde ? [t.g.p, t.g.v] : [t.g.v, t.g.p];
        // quante volte si è già usato quel gruppo: due citazioni uguali non escono vicine
        let n = Y;
        for (let x = 1; x < w; x++) if (scelta(x) && scelta(x).gruppo === gruppo) n++;
        s.gruppo = gruppo;
        const [sup, main] = pick(QUOTE_HEADS[perde ? 'loss' : 'win'], i)(io.corto);
        return { title: { sup, main }, quote: pick(QUOTES[gruppo], n)({ me: io.nome, them: altro.nome, m: f2(m), p: io.top[0]?.name || 'that kid' }), firma: `${io.nome} head coach` };
    }

    function foto(w, s) {
        const { g } = s.apertura, c = s.apertura.c, tv = g.v.top[0], tp = g.p.top[0];
        const uomo = (p, l) => ({ nome: p.name, nfl: p.nfl_team || '', pos: ruolo(p), punti: f2(pti(p)), squadra: l.nome, k: l.k });
        const kind = s.eroe;
        if (kind === 'stadium') return { kind, k: g.casa, caption: `${stadi[g.casa]}, home of ${nomi[g.casa]}, where ${c.w} beat ${c.l}.` };
        if (kind === 'portrait') {
            const p = c.usa ? [...g.v.starters, ...g.p.starters].find(x => x.name === c.usa) : tv, l = g.v.starters.includes(p) ? g.v : g.p;
            return { kind, uomo: uomo(p, l), caption: `${p.name} (${l.nome}): ${tabellino(p) || 'a full day of work'}.` };
        }
        if (kind === 'duel') return { kind, a: uomo(tv, g.v), b: uomo(tp, g.p), caption: `The two best on the field: ${tv.name} for ${c.w}, ${tp.name} for ${c.l}.` };
        if (kind === 'race') {
            const sett = Array.from({ length: w }, (_, j) => classifica(j + 1).map(x => x.k));
            const capo = sett.at(-1)[0], volte = sett.filter(x => x[0] === capo).length;
            return { kind, sett, caption: `Position in the standings, week by week. ${nomi[capo]} ${volte === w ? 'have led from the start' : volte === 1 ? 'lead for the first time' : `have led after ${volte} of ${w} weeks`}.` };
        }
        if (kind === 'tape') {
            const righe = SLOT.flatMap(([sl, et]) => {
                const [a, b] = [perSlot(g.v, sl), perSlot(g.p, sl)].map(x => [...x].sort((y, z) => pti(z) - pti(y)));
                return a.map((x, j) => (b[j] ? { et, a: cognome(x), b: cognome(b[j]), pa: pti(x), pb: pti(b[j]) } : null)).filter(Boolean);
            });
            const n = righe.filter(r => r.pa > r.pb).length;
            return { kind, a: g.v.nome, b: g.p.nome, sa: c.sw, sb: c.sl, righe, caption: `Tale of the tape: ${c.w} won ${inWords(n)} of ${inWords(righe.length)} matchups.` };
        }
        return { kind: 'field', a: g.v.k, b: g.p.k, finale: g.tipo === 'superbowl', caption: g.tipo === 'superbowl' ? `The field in ${o.citta || 'the host city'}, painted for the occasion.` : `${c.w} against ${c.l}, drawn by our art department.` };
    }

    /** Tutte le caselle dell'edizione */
    function edizione(w) {
        for (let x = 1; x < w; x++) { const s = scelta(x); if (s && !s.gruppo) interviste(x, s); }
        const s = scelta(w);
        if (!s) return null;
        const { apertura: t, spalla: t2 } = s, i = indice(w), usati = new Set();
        const cq = interviste(w, s);
        const paras = pezzo(t, w, usati, true);
        const inPagina = new Set(usati);
        const storia2 = t2 ? pezzo(t2, w, inPagina, false) : null;
        const top2 = t2 ? (t2.c.usa ? [...t2.g.v.starters, ...t2.g.p.starters].find(p => p.name === t2.c.usa) : t2.g.v.top[0]) : null;
        const [l1, l2] = frase(t.id, 'heads', t.c, t.volta);
        const leader = capilista(s.gare), quale = i % 4;
        return {
            week: w, taglio: t.id, vincitore: t.g.v.k, finale: t.id === 'title',
            head: { vertical: w === cfg.superBowlWeek ? 'final' : w === cfg.playoffWeek ? 'playoffs' : `week ${w}`, l1, l2, deck: cap(frase(t.id, 'deck', t.c, t.volta)), firma: `By ${pick(BYLINES, i)}` },
            paras, cq, foto: foto(w, s), notesTexts: trafiletti(w, s.gare, new Set([t.c.usa, top2?.name].filter(Boolean))),
            colonna: colonna(w, s), strip: striscia(w), numeri: numeri(w, s), foot: piede(w, s),
            secondary: t2 && {
                title: cap(frase(t2.id, 'heads', t2.c, t2.volta).join(' ')), subtitle: cap(frase(t2.id, 'deck', t2.c, t2.volta)),
                uomo: { nome: top2.name, nfl: top2.nfl_team || '', pos: ruolo(top2) }, testo: storia2.filter(Boolean),
                small: w > cfg.regularSeasonWeeks ? 'the weekend' : `week ${w}`, big: ['Scores', 'Results', 'Finals', 'Scores'][quale],
                sub: ['Position by position', 'The full count', 'How they got there', 'Line by line'][quale], subText: 'Starters only. Winners in bold.',
                tabella: tabellaRisultati(s.gare), p1: leader[0], p2: leader[1],
            },
            mvp: t.id === 'title' ? { uomo: t.g.v.top[0], stat: tabellino(t.g.v.top[0]), squadra: t.g.v.nome } : null,
            testata: { ear1: pick(EARS, i), prezzo: pick(PRICES, i), volume: Y - 2018, numero: w, data: dataUscita(Y, w) },
            impaginazione: i,
        };
    }
    return { edizione, scelta };
}
