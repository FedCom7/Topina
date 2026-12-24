/**
 * Il motore di Analysis (#nfl-analysis): quanto e' forte ogni squadra NFL, dove
 * lo e', se sta salendo, quanto e' stata fortunata e cosa le resta da giocare.
 *
 * FORZA. Punti di scarto attesi contro una squadra media in campo neutro. Si
 * parte dai punti di ogni partita e si corregge per l'avversario, tutti insieme
 * (sistema a ripetizione): attacco e difesa hanno un voto l'uno e la forza e' la
 * loro somma. Una partita di 12 settimane fa pesa la meta' (META), RIDGE partite
 * finte in parita' tengono a bada chi ha giocato poco. Costanti scelte
 * confrontando 36 combinazioni sulle stagioni 2019-2025, settimane 6-17: il
 * pronostico da' il vincitore giusto nel 64% dei casi e sbaglia lo scarto di 10
 * punti; DS e' la dispersione di quell'errore, e da li' viene la probabilita'.
 */
import { getTeamStats } from './nfl-team-stats.js?v=859';
import { canonAbbr, getWeekGames } from './nfl-schedule.js?v=560';
import { NFL_TEAMS } from './nfl-teams.js?v=513';

const META = 12, RIDGE = 4, CASA = 1.5, DS = 13.2;
/** Sotto questo numero di partite a testa la forza e' solo rumore. */
export const MIN_GARE = 4;
const FORMA = 5;
const ULTIMA = (year) => (year >= 2021 ? 18 : 17);

const media = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

/** Probabilita' di vincere con `scarto` punti di vantaggio attesi. */
export function probabilita(scarto) {
    const z = Math.abs(scarto) / DS, t = 1 / (1 + .2316419 * z);
    const coda = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return scarto >= 0 ? 1 - coda : coda;
}

/** Voti di attacco e difesa in punti a partita sopra la media, corretti per l'avversario. */
export function forza(gare) {
    const sigle = Object.keys(NFL_TEAMS), off = {}, dif = {};
    sigle.forEach(t => { off[t] = 0; dif[t] = 0; });
    const ora = Math.max(...gare.map(g => g.week)), punti = media(gare.flatMap(g => [g.ph, g.pa]));
    const pesate = gare.map(g => ({ ...g, k: .5 ** ((ora - g.week) / META) }));
    for (let giro = 0; giro < 80; giro++) {
        const so = {}, sd = {}, n = {};
        const somma = (o, t, v) => { o[t] = (o[t] || 0) + v; };
        for (const g of pesate) {
            const h = g.ph - punti - CASA / 2, a = g.pa - punti + CASA / 2;   // punti ripuliti dal fattore campo
            somma(so, g.home, g.k * (h + dif[g.away])); somma(so, g.away, g.k * (a + dif[g.home]));
            somma(sd, g.home, g.k * (off[g.away] - a)); somma(sd, g.away, g.k * (off[g.home] - h));
            somma(n, g.home, g.k); somma(n, g.away, g.k);
        }
        for (const t of sigle) { off[t] = (so[t] || 0) / ((n[t] || 0) + RIDGE); dif[t] = (sd[t] || 0) / ((n[t] || 0) + RIDGE); }
        const mo = media(sigle.map(t => off[t])), md = media(sigle.map(t => dif[t]));
        for (const t of sigle) { off[t] -= mo; dif[t] -= md; }
    }
    return Object.fromEntries(sigle.map(t => [t, { off: off[t], dif: dif[t], tot: off[t] + dif[t] }]));
}

/**
 * La forza di oggi dai file della stagione. Finche' una squadra ha giocato meno di PIENE partite pesa
 * anche quella dell'anno prima, sempre meno: alla prima giornata conta solo lei, a META perche' le
 * squadre cambiano. Dopo PIENE e' la stessa di Analysis. Torna { sigla: { tot, posto } } o null.
 */
const PIENE = 8;
export const servePrima = (teams) => Object.values(teams || {}).some(t => (t.schedule || []).filter(g => g.pf != null).length < PIENE);
export function forzaOra(teams, prima) {
    const leggi = (T) => Object.entries(T || {}).flatMap(([a, t]) => (t.schedule || []).filter(g => g.home && g.pf != null && g.pa != null).map(g => ({ week: g.week, home: canonAbbr(a), away: canonAbbr(g.opp), ph: g.pf, pa: g.pa })));
    const G = leggi(teams), G0 = leggi(prima); if (!G.length && !G0.length) return null;
    const ora = G.length ? forza(G) : null, ieri = G0.length ? forza(G0) : null, voti = {};
    for (const t of Object.keys(NFL_TEAMS)) { const n = G.filter(g => g.home === t || g.away === t).length; voti[t] = { tot: (ora?.[t].tot || 0) + (ieri?.[t].tot || 0) * .5 * Math.max(0, 1 - n / PIENE) }; }
    const v = Object.values(voti); v.forEach(s => { s.posto = v.filter(o => o.tot > s.tot).length + 1; });
    return voti;
}

/**
 * I reparti: da dove viene il numero, se basso e' buono, e come si dice in una
 * frase. `lato` sceglie la meta' di teams.json; `adv` legge adv_team.
 */
const pct = (v) => `${Math.round(v * 100)}%`, pct1 = (v) => `${(v * 100).toFixed(1)}%`, epa = (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
export const REPARTI = [
    { key: 'po', lato: 'off', label: 'Passing', nome: 'throwing the ball', adv: 'passEpaPerPlay', fmt: epa, che: 'Expected points added per pass play' },
    { key: 'ro', lato: 'off', label: 'Rushing', nome: 'running the ball', adv: 'rushEpaPerPlay', fmt: epa, che: 'Expected points added per run' },
    { key: 'pr', lato: 'off', label: 'Protection', nome: 'protecting the quarterback', met: 'sackRate', basso: true, fmt: pct1, che: 'Sacks allowed per dropback' },
    { key: 'bs', lato: 'off', label: 'Ball security', nome: 'keeping the ball', met: 'turnoverRate', basso: true, fmt: pct1, che: 'Turnovers per play' },
    { key: 'zo', lato: 'off', label: 'Red zone', nome: 'finishing in the red zone', met: 'redZoneTd', fmt: pct, che: 'Red zone trips that end in a touchdown' },
    { key: 'pd', lato: 'def', label: 'Pass defense', nome: 'defending the pass', adv: 'defPassEpaPerPlay', basso: true, fmt: epa, che: 'Expected points allowed per pass play' },
    { key: 'rd', lato: 'def', label: 'Run defense', nome: 'stopping the run', adv: 'defRushEpaPerPlay', basso: true, fmt: epa, che: 'Expected points allowed per run' },
    { key: 'ru', lato: 'def', label: 'Pass rush', nome: 'rushing the passer', met: 'sackRate', fmt: pct1, che: 'Sacks per opponent dropback' },
    { key: 'ta', lato: 'def', label: 'Takeaways', nome: 'taking the ball away', met: 'turnoverRate', fmt: pct1, che: 'Takeaways per opponent play' },
    { key: 'zd', lato: 'def', label: 'Red zone stops', nome: 'red zone defense', met: 'redZoneTd', basso: true, fmt: pct, che: 'Opponent red zone trips that end in a touchdown' },
];

const correlazione = (x, y) => {
    const mx = media(x), my = media(y);
    const c = media(x.map((v, i) => (v - mx) * (y[i] - my)));
    return c / Math.sqrt(media(x.map(v => (v - mx) ** 2)) * media(y.map(v => (v - my) ** 2)) || 1);
};

const leggi = async (url) => { try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch { return null; } };

/**
 * Il posto fra le 32 di ogni reparto, { sigla: { reparto: posto } }: gli stessi di Analysis, senza
 * scaricare il calendario. Con meno di MIN_GARE partite a testa usa la stagione prima (`prima`).
 */
const fattiPosti = new Map();
export function postiReparti(year) {
    if (!fattiPosti.has(year)) fattiPosti.set(year, (async () => {
        const uno = async (y) => {
            const [adv, met] = await Promise.all([leggi(`data/nfl/adv_team_${y}.json`), leggi(`data/nfl/tactics/${y}/teams.json`)]), A = {};
            for (const [k, v] of Object.entries(adv?.teams || {})) A[canonAbbr(k)] = v;
            const gare = Object.values(A).map(t => t.games || 0); if (!gare.length || media(gare) < MIN_GARE) return null;
            const posti = Object.fromEntries(Object.keys(NFL_TEAMS).map(t => [t, {}]));
            for (const r of REPARTI) { const v = Object.keys(posti).map(t => [t, (r.adv ? A[t]?.[r.adv] : met?.teams?.[t]?.[r.lato]?.[r.met]) ?? null]).filter(x => x[1] != null); v.forEach(([t, x]) => { posti[t][r.key] = v.filter(o => (r.basso ? o[1] < x : o[1] > x)).length + 1; }); }
            return posti;
        };
        const ora = await uno(year); if (ora) return { posti: ora, prima: false }; const ieri = await uno(year - 1); return { posti: ieri, prima: !!ieri };
    })());
    return fattiPosti.get(year);
}

/** Le partite della stagione: quelle gia' nel file, piu' le settimane dopo prese da ESPN
 *  (giocate o ancora da giocare). Una partita in corso non conta e non si pronostica. */
async function partite(year, stats, inCorso) {
    const giocate = [], viste = new Set();
    const chiave = (w, h, a) => `${w}-${h}-${a}`;
    for (const [abbr, t] of Object.entries(stats.teams || {})) {
        for (const g of t.schedule || []) {
            if (!g.home || g.pf == null || g.pa == null) continue;
            const home = canonAbbr(abbr), away = canonAbbr(g.opp);
            giocate.push({ week: g.week, home, away, ph: g.pf, pa: g.pa }); viste.add(chiave(g.week, home, away));
        }
    }
    const future = [];
    if (inCorso) {
        // si riparte dall'ultima settimana del file: poteva essere a meta'
        const da = Math.max(1, ...giocate.map(g => g.week));
        const sett = await Promise.all(Array.from({ length: ULTIMA(year) - da + 1 }, (_, i) => getWeekGames(year, da + i).catch(() => null)));
        sett.forEach((s, i) => (s?.games || []).forEach(g => {
            const week = da + i, home = g.home.abbr, away = g.away.abbr;
            if (!NFL_TEAMS[home] || !NFL_TEAMS[away] || viste.has(chiave(week, home, away))) return;
            if (g.completed && g.home.score != null) giocate.push({ week, home, away, ph: g.home.score, pa: g.away.score });
            else if (g.state === 'pre') future.push({ week, home, away, date: g.date, eventId: g.eventId });
        }));
    }
    return { giocate, future };
}

/**
 * Tutta l'analisi di una stagione, o null se mancano i dati o si e' giocato
 * troppo poco. `inCorso` = la stagione non e' finita.
 */
export async function analizza(year, inCorso) {
    const [stats, adv, met] = await Promise.all([
        getTeamStats(year).catch(() => null), leggi(`data/nfl/adv_team_${year}.json`), leggi(`data/nfl/tactics/${year}/teams.json`),
    ]);
    if (!stats) return null;
    const { giocate, future } = await partite(year, stats, inCorso);
    if (giocate.length < MIN_GARE * 16) return null;
    const voti = forza(giocate), advDi = {};
    for (const [k, v] of Object.entries(adv?.teams || {})) advDi[canonAbbr(k)] = v;

    const squadre = Object.keys(NFL_TEAMS).map(abbr => {
        const v = voti[abbr];
        const gare = giocate.filter(g => g.home === abbr || g.away === abbr).sort((a, b) => a.week - b.week).map(g => {
            const casa = g.home === abbr, opp = casa ? g.away : g.home, pf = casa ? g.ph : g.pa, pa = casa ? g.pa : g.ph;
            // la prestazione: lo scarto ripulito dal campo e dalla forza dell'avversario
            return { week: g.week, opp, casa, pf, pa, scarto: pf - pa, resa: pf - pa - (casa ? CASA : -CASA) + voti[opp].tot };
        });
        const conta = (f) => gare.filter(f).length;
        const w = conta(g => g.scarto > 0), l = conta(g => g.scarto < 0), t = conta(g => !g.scarto);
        const PF = gare.reduce((a, g) => a + g.pf, 0), PA = gare.reduce((a, g) => a + g.pa, 0), e = 2.6;
        const attese = gare.length * PF ** e / (PF ** e + PA ** e || 1);
        const vicine = gare.filter(g => Math.abs(g.scarto) <= 8);
        const ult = gare.slice(-FORMA), prima = gare.slice(0, -FORMA);
        const resto = future.filter(g => g.home === abbr || g.away === abbr).map(g => {
            const casa = g.home === abbr, opp = casa ? g.away : g.home, atteso = v.tot - voti[opp].tot + (casa ? CASA : -CASA);
            return { week: g.week, opp, casa, atteso, p: probabilita(atteso), date: g.date };
        });
        const rep = {};
        for (const r of REPARTI) rep[r.key] = { v: (r.adv ? advDi[abbr]?.[r.adv] : met?.teams?.[abbr]?.[r.lato]?.[r.met]) ?? null, rank: null };
        return {
            abbr, name: NFL_TEAMS[abbr].name, ...v, w, l, t, gare, rep, resto,
            record: `${w}–${l}${t ? `–${t}` : ''}`,
            yarde: stats.teams?.[abbr]?.offense?.totYdsPg ?? null,
            attese, fortuna: w + t / 2 - attese,
            vicine: { n: vicine.length, w: vicine.filter(g => g.scarto > 0).length, l: vicine.filter(g => g.scarto < 0).length, t: vicine.filter(g => !g.scarto).length },
            forma: ult.length ? media(ult.map(g => g.resa)) : null,
            cambio: prima.length >= 3 ? media(ult.map(g => g.resa)) - media(prima.map(g => g.resa)) : null,
            passato: media(gare.map(g => voti[g.opp].tot)),
            futuro: resto.length ? media(resto.map(g => voti[g.opp].tot)) : null,
            vittorieFinali: w + t / 2 + resto.reduce((a, g) => a + g.p, 0),
        };
    });

    // i posti fra le 32, sempre con 1 = il migliore; a pari valore, pari posto
    const posti = (leggi, scrivi, basso) => {
        const v = squadre.map(leggi).filter(x => x != null);
        squadre.forEach(s => { const x = leggi(s); if (x != null) scrivi(s, v.filter(y => (basso ? y < x : y > x)).length + 1); });
    };
    posti(s => s.tot, (s, r) => { s.rank = r; });
    posti(s => s.off, (s, r) => { s.offRank = r; });
    posti(s => s.dif, (s, r) => { s.difRank = r; });
    posti(s => s.forma, (s, r) => { s.formaRank = r; });
    posti(s => s.passato, (s, r) => { s.passatoRank = r; });
    posti(s => s.futuro, (s, r) => { s.futuroRank = r; });
    for (const r of REPARTI) posti(s => s.rep[r.key].v, (s, k) => { s.rep[r.key].rank = k; }, r.basso);
    squadre.sort((a, b) => a.rank - b.rank);

    // quanto ogni reparto va di pari passo con la forza, da 0 a 1
    const pesi = REPARTI.map(r => {
        const v = squadre.filter(s => s.rep[r.key].v != null);
        return { ...r, r: v.length < 20 ? null : Math.max(0, correlazione(v.map(s => s.rep[r.key].v * (r.basso ? -1 : 1)), v.map(s => s.tot))) };
    }).filter(r => r.r != null).sort((a, b) => b.r - a.r);

    const prossima = future.length ? Math.min(...future.map(g => g.week)) : null;
    const giornata = future.filter(g => g.week === prossima).map(g => {
        const atteso = voti[g.home].tot - voti[g.away].tot + CASA;
        return { ...g, atteso, p: probabilita(atteso) };
    }).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return { year, inCorso, squadre, di: Object.fromEntries(squadre.map(s => [s.abbr, s])), pesi, prossima, giornata, ultima: Math.max(...giocate.map(g => g.week)), resta: future.length > 0 };
}

/** I gruppi di forza, in punti contro una squadra media. */
export const FASCE = [
    { key: 'top', nome: 'Contenders', da: 5, che: 'They beat an average team by 5 points or more.' },
    { key: 'su', nome: 'Strong', da: 2, che: 'Above average most weeks.' },
    { key: 'mezzo', nome: 'Average', da: -2, che: 'Any result is possible.' },
    { key: 'giu', nome: 'Weak', da: -5, che: 'They need the other team to have a bad day.' },
    { key: 'fondo', nome: 'Struggling', da: -Infinity, che: 'They lose to an average team by 5 points or more.' },
];
export const fasciaDi = (s) => FASCE.find(f => s.tot >= f.da);

/** I reparti migliori e peggiori di una squadra (primi 8 e ultimi 8 posti). */
export const pregi = (s) => REPARTI.filter(r => s.rep[r.key].rank && s.rep[r.key].rank <= 8).sort((a, b) => s.rep[a.key].rank - s.rep[b.key].rank);
export const difetti = (s) => REPARTI.filter(r => s.rep[r.key].rank >= 25).sort((a, b) => s.rep[b.key].rank - s.rep[a.key].rank);
