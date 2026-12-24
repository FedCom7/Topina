/**
 * I conti della pagina Standings: la classifica a ogni giornata, chi sale e chi
 * scende, le probabilita'.
 * Niente DOM e niente rete.
 */
import { processStandings, processPlayoffStandings, getSeasonConfig, displayName } from '../data.js?v=600';
import { giocatore } from './playoff-recap.js?v=12';

const num = (v) => parseFloat(v) || 0;
const giocata = (m) => m?.team1 && m?.team2 && (num(m.team1.score) > 0 || num(m.team2.score) > 0);

/* Forza di una squadra = i suoi punti a partita, tirati verso la media di lega;
   SCARTO = quanto balla un punteggio. Misurati sulle stagioni 2019-2025 (dalla
   giornata 3 in poi, ogni partita che restava): Brier 0,2456 contro 0,2500 di un
   testa o croce, 0,2539 senza tirare verso la media. Una partita fra queste
   quattro squadre e' quasi una moneta, e la pagina lo dice. */
const SMORZO = 6, SCARTO = 28, PROVE = 4000;

/** Le giornate di regular season: { w, partite: [{a, b, pa, pb}] | null }. */
function giornate(data, year) {
    const out = [];
    for (let w = 1; w <= getSeasonConfig(year).regularSeasonWeeks; w++) {
        const mm = (data.weeks?.[String(w)]?.matchups || []).filter(m => m.team1 && m.team2);
        out.push({
            w, giocata: mm.length > 0 && mm.every(giocata),
            partite: mm.map(m => ({ a: m.team1.name, b: m.team2.name, pa: num(m.team1.score), pb: num(m.team2.score) })),
        });
    }
    // il calendario gira ogni tre giornate (vero in tutte le stagioni): quello
    // che ESPN non ha ancora mandato si ricava da tre giornate prima
    out.forEach((g, i) => { if (!g.partite.length && i >= 3) g.partite = out[i - 3].partite.map(p => ({ a: p.a, b: p.b, pa: 0, pb: 0 })); });
    return out;
}

export function preparaStagione(data, year) {
    const cfg = getSeasonConfig(year), gg = giornate(data, year);
    const giocate = gg.filter(g => g.giocata).length;
    const turno = (w) => (data.weeks?.[String(w)]?.matchups || []).filter(giocata).map(m => {
        const v = num(m.team1.score) >= num(m.team2.score);
        return { vince: v ? m.team1.name : m.team2.name, perde: v ? m.team2.name : m.team1.name, punti: { [m.team1.name]: num(m.team1.score), [m.team2.name]: num(m.team2.score) } };
    });
    // le semifinali vere, anche prima che si giochino: nel 2021 non erano 1-4 e 2-3
    const coppie = (data.weeks?.[String(cfg.playoffWeek)]?.matchups || []).filter(m => m.team1 && m.team2).map(m => [m.team1.name, m.team2.name]);
    const semi = turno(cfg.playoffWeek), sb = turno(cfg.superBowlWeek);
    const finale = processPlayoffStandings(data, year);
    const conclusa = sb.length > 0 && finale.length === 4;
    return { data, year, cfg, gg, tot: cfg.regularSeasonWeeks, giocate, coppie: coppie.length === 2 ? coppie : null, semi: semi.length === 2 ? semi : null, finale: conclusa ? finale.map(t => t.name) : null, memo: new Map() };
}

const ordineAl = (st, w) => processStandings({ weeks: Object.fromEntries(Object.entries(st.data.weeks).filter(([k]) => +k <= Math.max(w, 1))) }, st.year);

/** La classifica dopo la giornata `w`. */
export function classificaAl(st, w) {
    if (st.memo.has(w)) return st.memo.get(w);
    const ora = ordineAl(st, w), prima = w > 1 ? ordineAl(st, w - 1).map(t => t.name) : null;
    const primo = ora[0];
    const righe = ora.map((t, i) => {
        const g = t.w + t.l || 1;
        return {
            ...t, posto: i + 1, nome: displayName(t.name),
            mossa: prima ? prima.indexOf(t.name) - i : 0,
            dietro: ((primo.w - primo.l) - (t.w - t.l)) / 2,
            pfg: t.pf / g, pag: t.pa / g,
            fine: w === st.tot && st.finale ? st.finale.indexOf(t.name) + 1 : 0,
            striscia: st.gg.map(gi => {
                const p = gi.partite.find(x => x.a === t.name || x.b === t.name);
                if (!p) return { w: gi.w, stato: 'vuota' };
                const mio = p.a === t.name ? p.pa : p.pb, suo = p.a === t.name ? p.pb : p.pa;
                const contro = displayName(p.a === t.name ? p.b : p.a);
                return { w: gi.w, contro, mio, suo, stato: !gi.giocata || gi.w > w ? 'vuota' : mio > suo ? 'v' : mio < suo ? 'p' : 'x', futura: !gi.giocata };
            }),
        };
    });
    const r = { w, righe, prob: probabilita(st, w, righe) };
    st.memo.set(w, r);
    return r;
}

// sempre gli stessi numeri a caso: ricaricando la pagina le percentuali non ballano
function caso(seme) {
    let a = seme >>> 0;
    const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}

/** Posto finale, Super Bowl e titolo: la stagione rigiocata PROVE volte da qui. */
function probabilita(st, w, righe) {
    const n = righe.length;
    if (n !== 4 || !st.giocate) return null;
    const media = righe.reduce((s, t) => s + t.pf, 0) / Math.max(1, righe.reduce((s, t) => s + t.w + t.l, 0));
    const forza = righe.map(t => { const g = t.w + t.l; return media + (t.pf / Math.max(1, g) - media) * g / (g + SMORZO); });
    const idx = Object.fromEntries(righe.map((t, i) => [t.name, i]));
    const resta = st.gg.slice(w).flatMap(g => g.partite.map(p => [idx[p.a], idx[p.b]]));
    const vere = w === st.tot && st.coppie ? st.coppie.map(c => c.map(n => idx[n])) : null;
    const gauss = caso(Number(st.year) * 100 + w);
    const out = righe.map(() => ({ posti: [0, 0, 0, 0], sb: 0, titolo: 0 }));
    for (let k = 0; k < PROVE; k++) {
        const v = righe.map(t => t.w), pf = righe.map(t => t.pf);
        for (const [a, b] of resta) {
            const x = forza[a] + SCARTO * gauss(), y = forza[b] + SCARTO * gauss();
            v[x > y ? a : b]++; pf[a] += x; pf[b] += y;
        }
        const o = [0, 1, 2, 3].sort((a, b) => v[b] - v[a] || pf[b] - pf[a]);
        o.forEach((i, p) => out[i].posti[p]++);
        const gioca = (a, b) => (forza[a] - forza[b] + SCARTO * Math.SQRT2 * gauss() > 0 ? a : b);
        const [s1, s2] = vere || [[o[0], o[3]], [o[1], o[2]]], f1 = gioca(...s1), f2 = gioca(...s2);
        out[f1].sb++; out[f2].sb++; out[gioca(f1, f2)].titolo++;
    }
    return Object.fromEntries(righe.map((t, i) => [t.name, { posti: out[i].posti.map(x => x / PROVE), sb: out[i].sb / PROVE, titolo: out[i].titolo / PROVE, forza: forza[i] }]));
}

// la probabilita' che una normale stia sotto z
const phi = (z) => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2) * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - d : d; };

/**
 * I playoff di una stagione: le due semifinali (la prima e' quella della testa di
 * serie numero 1), il Super Bowl e la finale per il 3° posto. A regular season
 * aperta gli abbinamenti sono quelli della classifica di oggi (`proiezione`).
 */
export function stradaPlayoff(st) {
    const c = classificaAl(st, st.giocate), r = c.righe, di = (n) => r.find(t => t.name === n);
    const cerca = (w, a, b) => {
        const m = (st.data.weeks?.[String(w)]?.matchups || []).find(x => giocata(x) && [x.team1.name, x.team2.name].sort().join() === [a.name, b.name].sort().join());
        if (!m) return null;
        const di2 = (t) => (m.team1.name === t.name ? m.team1 : m.team2);
        return [di2(a), di2(b)];
    };
    const partita = (w, a, b) => {
        const m = cerca(w, a, b), punti = m?.map(t => num(t.score));
        const p = c.prob ? phi((c.prob[a.name].forza - c.prob[b.name].forza) / (SCARTO * Math.SQRT2)) : .5;
        const i = punti ? (punti[0] >= punti[1] ? 0 : 1) : -1;
        const mvp = m && m.flatMap((t, k) => (t.starters || []).map(g => ({ ...giocatore(g), di: k ? b : a }))).sort((x, y) => y.pts - x.pts)[0];
        return { squadre: [a, b], punti, p, vince: i < 0 ? null : i ? b : a, perde: i < 0 ? null : i ? a : b, mvp: mvp || null };
    };
    const chiusa = st.giocate === st.tot;
    const coppie = (chiusa && st.coppie ? st.coppie.map(x => x.map(di)) : [[r[0], r[3]], [r[1], r[2]]])
        .map(x => x.sort((a, b) => a.posto - b.posto)).sort((a, b) => a[0].posto - b[0].posto);
    const semi = coppie.map(([a, b]) => partita(st.cfg.playoffWeek, a, b)), fatte = semi.every(s => s.vince);
    return {
        semi, prob: c.prob, righe: r, proiezione: !chiusa,
        finale: fatte ? partita(st.cfg.superBowlWeek, semi[0].vince, semi[1].vince) : null,
        terzo: fatte ? partita(st.cfg.superBowlWeek, semi[0].perde, semi[1].perde) : null,
    };
}
