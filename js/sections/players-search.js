/**
 * Sezione "NFL Hub" (nav; hash e id restano #players/players-search.js) —
 * ricerca di un giocatore Topina (storico completo di chi ha mai giocato in
 * lega, da careers.js::buildCareers) o di una delle 32 squadre NFL, con link
 * diretto alla scheda completa del giocatore (#player/{year}/{pos}/{nome}) o
 * alla pagina squadra NFL (#nfl-team/{abbr}); sotto, tabellone/classifiche/
 * confronto squadre della NFL reale (vedi loadLeaguePanel).
 */

import { getLeagueStandings, getLeaguePowerRankings, getNews, getLeagueLeaders } from '../data/nfl-team-live.js?v=652';
import { CURRENT_SEASON } from '../data.js?v=601';
import { esc, teamLogoUrl, buildPlayerIndex, teamResults, playerResults, resultRow } from '../data/player-search-core.js?v=635';
import { getTeamStats } from '../data/nfl-team-stats.js?v=860';
import { getLeagueTeamsAdvanced } from '../data/context-score.js?v=689';
import { canonAbbr, getWeekGames, getCurrentNflWeek } from '../data/nfl-schedule.js?v=561';
import { getTeamIdentity, NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { getSeasonStats, getSeasonProjections } from '../data/projections.js?v=730';
import { logoNfl, testa, partitaClou, partiteHTML, PORTE, frasePlayoff, classificaHTML, legendaClassifica, idrataVolti, podioHTML, nick, fotoHTML, idrataFoto, fraseLeader, leaderHTML, notizieHTML } from '../ui/hub-nfl.js?v=6';
import { montaGuida } from './nfl-playoffs.js?v=5';
import { rivalitaSettimana } from './nfl-rivalries.js?v=3';
import { currentNflSeason, squadreDellAnno } from '../data/nfl-team-extras.js?v=1009';

/*
 * Game Day si apre come DOCUMENTO a se', non come cambio di hash: la query
 * fa ricaricare la pagina, e cosi' il suo <head> nasce col manifesto di Game
 * Day (vedi lo script in index.html). E' l'unico modo perche' "Aggiungi alla
 * schermata Home" riapra Game Day e non la home di Topina.
 */
const GAME_DAY = './?app=gameday';

// ─── Selettore stagione · governa tutta la pagina (tabellone, classifiche,
// confronto squadre, dashboard giocatori). Stessa logica di TEAM_HISTORY_YEARS
// (player-page.js): da 2019 alla stagione NFL corrente, così l'anno nuovo
// compare da solo in preseason senza toccare il codice. */
const PS_FIRST_YEAR = 2019;
const psYears = () => Array.from(
    { length: Math.max(1, currentNflSeason() - PS_FIRST_YEAR + 1) },
    (_, i) => PS_FIRST_YEAR + i,
);

// ─── Confronto lega · tutte le 32 squadre (nflverse team_stats + advanced) ───
// Modulo interattivo in testa al pannello NFL: un grande scatter Attacco×Difesa
// (hero) + un unico scatter CONFIGURABILE (assi X/Y liberi + terza metrica sul
// colore dei punti) con evidenziazione/isolamento squadra e tooltip ricchi, più
// la tabella completa sotto "Statistiche estese". Riusa team_stats, advanced
// nflverse e FPI ESPN già scaricati.
const _lcF0 = v => v == null ? '—' : Math.round(v).toString();
const _lcF1 = v => v == null ? '—' : v.toFixed(1);
const _lcF2 = v => v == null ? '—' : v.toFixed(2);
const _lcPct = v => v == null ? '—' : Math.round(v * 100) + '%';
const _lcSigned = v => v == null ? '—' : (v >= 0 ? '+' : '') + _lcF1(v);
const _lcTierT = r => r == null ? '' : r <= 10 ? 'ts-good-t' : r >= 23 ? 'ts-bad-t' : 'ts-mid-t';
// Ordinale all'inglese. Gemello di `ord` in player-page.js, ricopiato invece
// che importato: tirare dentro quel modulo (grosso, e caricato solo quando si
// apre la scheda di un giocatore) per una riga sola non vale il peso.
const _ord = (n) => n == null ? '' : `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** Metriche selezionabili sugli assi/colore dello scatter configurabile.
 *  low:true = valore più basso è migliore → assi e colore orientati così che
 *  "in alto / a destra / verde = meglio". */
const LC_METRICS = [
    { key: 'epa', label: 'Offensive EPA/play', fmt: _lcF2, low: false },
    { key: 'defEpa', label: 'Defensive EPA allowed', fmt: _lcF2, low: true },
    { key: 'net', label: 'Point differential', fmt: _lcSigned, low: false },
    { key: 'succ', label: 'Offensive success rate', fmt: _lcPct, low: false },
    { key: 'defSucc', label: 'Success rate allowed', fmt: _lcPct, low: true },
    { key: 'ppg', label: 'Points scored/game', fmt: _lcF1, low: false },
    { key: 'papg', label: 'Points allowed/game', fmt: _lcF1, low: true },
    { key: 'ydsPerPlay', label: 'Yards per play', fmt: _lcF1, low: false },
    { key: 'totYdsPg', label: 'Total yards/game', fmt: _lcF0, low: false },
    { key: 'passYdsPg', label: 'Passing yards/game', fmt: _lcF0, low: false },
    { key: 'rushYdsPg', label: 'Rushing yards/game', fmt: _lcF0, low: false },
    { key: 'ydsAllowedPg', label: 'Yards allowed/game', fmt: _lcF0, low: true },
    { key: 'take', label: 'Takeaways', fmt: _lcF0, low: false },
    { key: 'giveaway', label: 'Giveaways', fmt: _lcF0, low: true },
    { key: 'sacks', label: 'Sacks (defense)', fmt: _lcF0, low: false },
    { key: 'sacksAllowed', label: 'Sacks allowed', fmt: _lcF0, low: true },
    { key: 'proe', label: 'PROE (pass aggressiveness)', fmt: _lcSigned, low: false },
    { key: 'playsPg', label: 'Pace · plays/game', fmt: _lcF1, low: false },
    { key: 'fpi', label: 'FPI (ESPN rating)', fmt: _lcSigned, low: false },
];
const _lcMetric = k => LC_METRICS.find(m => m.key === k) || { key: k, label: k, fmt: _lcF1, low: false };

/** Confronti "consigliati": coppie X↔Y con un legame analitico (+ colore utile).
 *  Impostano i tre selettori con un click; l'utente resta libero di personalizzare. */
const LC_PRESETS = [
    { label: 'Points scored × allowed', x: 'ppg', y: 'papg', c: 'net' },
    { label: 'Offense · explosiveness (EPA) × consistency (success)', x: 'epa', y: 'succ', c: 'net' },
    { label: 'Offense × Defense (EPA)', x: 'epa', y: 'defEpa', c: 'net' },
    { label: 'Turnovers · takeaways × giveaways', x: 'take', y: 'giveaway', c: 'net' },
    { label: 'Defense · EPA allowed × success allowed', x: 'defEpa', y: 'defSucc', c: 'papg' },
    { label: 'Offense · volume (total yds) × efficiency (yds/play)', x: 'totYdsPg', y: 'ydsPerPlay', c: 'net' },
    { label: 'Air × ground (passing × rushing yds)', x: 'passYdsPg', y: 'rushYdsPg', c: 'net' },
    { label: 'Pace (plays/game) × offensive efficiency (EPA)', x: 'playsPg', y: 'epa', c: 'net' },
    { label: 'Disruptive defense · pass rush (sacks) × takeaways', x: 'sacks', y: 'take', c: 'papg' },
    { label: 'QB protection (sacks allowed) × offensive efficiency', x: 'sacksAllowed', y: 'epa', c: 'net' },
    { label: 'Differential × FPI (actual vs expected)', x: 'net', y: 'fpi', c: 'succ' },
];

// Frazione 0..1 dei valori <= v (per la scala colore a percentile).
const _lcPctile = (v, sorted) => {
    if (v == null || !sorted.length) return null;
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const md = (lo + hi) >> 1; if (sorted[md] <= v) lo = md + 1; else hi = md; }
    return lo / sorted.length;
};

let _lcState = { rows: [] }; // dati dell'ultima costruzione (una sola istanza per pagina)

// ─── Team stats "live" da Sleeper — ripiego quando data/nfl/team_stats_{anno}.json
// non esiste ancora (stagione in corso: nessuno ha ancora rigenerato lo storico
// con `npm run build-nfl-team-stats`). Stessa fonte e stessa logica di
// scripts/build-nfl-team-stats.mjs (weekly Sleeper, punti fatti = punti subiti
// dalla difesa avversaria), ma solo il sottoinsieme di campi che serve al
// confronto squadre. EPA/success rate/PROE restano fuori: vengono dal
// play-by-play nflverse grezzo (decine di MB a stagione), non fattibile da
// browser — tornano da soli non appena qualcuno rigenera lo storico con
// `npm run build-nflverse`.
const SLEEPER_TEAM_POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const round1 = (v) => (v == null || Number.isNaN(v) ? null : +v.toFixed(1));
const round2 = (v) => (v == null || Number.isNaN(v) ? null : +v.toFixed(2));

function sleeperTeamWeekUrl(season, week) {
    const pos = SLEEPER_TEAM_POS.map(p => `position[]=${p}`).join('&');
    return `https://api.sleeper.com/stats/nfl/${season}/${week}?season_type=regular&${pos}`;
}

/** Aggrega le 18 settimane Sleeper della stagione in team stats di base, o null se nessuna settimana ha dati. */
async function fetchLiveTeamStats(year) {
    const weeks = await Promise.all(Array.from({ length: 18 }, (_, i) =>
        fetch(sleeperTeamWeekUrl(year, i + 1)).then(r => r.ok ? r.json() : null).catch(() => null)));

    const blank = () => ({
        games: 0, pf: 0, pa: 0,
        off: { passYd: 0, rushYd: 0, passAtt: 0, rushAtt: 0, sacked: 0, passInt: 0, fumLost: 0 },
        def: { sack: 0, int: 0, fumRec: 0, ydsAllow: 0 },
    });
    const teams = {};
    const team = (abbr) => (teams[canonAbbr(abbr)] ??= blank());
    let any = false;

    for (const list of weeks) {
        if (!Array.isArray(list) || !list.length) continue;
        any = true;
        for (const e of list) {
            const s = e.stats || {};
            const pos = (e.player?.position || '').toUpperCase();
            const T = canonAbbr(e.team), O = canonAbbr(e.opponent);
            if (!T || !SLEEPER_TEAM_POS.includes(pos)) continue;
            if (pos === 'DEF') {
                const t = team(T);
                t.games++;
                t.def.sack += s.sack || 0; t.def.int += s.int || 0; t.def.fumRec += s.fum_rec || 0;
                t.def.ydsAllow += s.yds_allow || 0;
                t.pa += s.pts_allow || 0;
                // punti FATTI dall'avversario O = punti SUBITI dalla difesa di T
                if (O) team(O).pf += s.pts_allow || 0;
            } else {
                const o = team(T).off;
                o.passYd += s.pass_yd || 0; o.rushYd += s.rush_yd || 0;
                o.passAtt += s.pass_att || 0; o.rushAtt += s.rush_att || 0; o.sacked += s.pass_sack || 0;
                o.passInt += s.pass_int || 0; o.fumLost += s.fum_lost || 0;
            }
        }
    }
    if (!any) return null;

    const out = {};
    for (const [abbr, t] of Object.entries(teams)) {
        const g = t.games || 1;
        const o = t.off, d = t.def;
        const plays = o.passAtt + o.rushAtt + o.sacked;
        out[abbr] = {
            offense: {
                ppg: round1(t.pf / g),
                totYdsPg: round1((o.passYd + o.rushYd) / g),
                passYdsPg: round1(o.passYd / g), rushYdsPg: round1(o.rushYd / g),
                ydsPerPlay: plays ? round2((o.passYd + o.rushYd) / plays) : null,
                playsPg: round1(plays / g),
                turnovers: o.passInt + o.fumLost,
                sacksAllowed: o.sacked,
            },
            defense: {
                papg: round1(t.pa / g),
                totYdsAllowedPg: round1(d.ydsAllow / g),
                sacks: d.sack, takeaways: d.int + d.fumRec,
            },
            ranks: null, // buildLeagueRows li calcola da sé quando mancano (vedi rankOf)
        };
    }
    return { teams: out };
}

/** Dati team stats + advanced della stagione scelta, o null se non c'è proprio nulla.
 *  Se lo storico precalcolato (nflverse) manca ancora, ripiega sulle metriche
 *  di base live da Sleeper — `adv` resta vuoto in quel caso. */
async function getLeagueStatsForYear(year) {
    let [stats, adv] = await Promise.all([
        getTeamStats(year).catch(() => null),
        getLeagueTeamsAdvanced(year).catch(() => ({})),
    ]);
    let live = false;
    if (!Object.values(stats?.teams || {}).some(t => t.offense?.ppg != null)) {
        stats = await fetchLiveTeamStats(year).catch(() => null);
        adv = {};
        live = true;
    }
    if (!Object.values(stats?.teams || {}).some(t => t.offense?.ppg != null)) return null;
    return { year, stats, adv, live };
}

/** Una riga per squadra con metriche chiave e rank NFL (differenziale calcolato qui). */
function buildLeagueRows(stats, adv, fpiByAbbr) {
    const teams = stats?.teams || {};
    const advByAbbr = {};
    for (const [k, v] of Object.entries(adv || {})) advByAbbr[canonAbbr(k)] = v;
    const advVals = Object.values(advByAbbr);
    const rankOf = (val, arr, hi = true) => val == null || !arr.length ? null
        : arr.filter(v => v != null && (hi ? v > val : v < val)).length + 1;
    const epaArr = advVals.map(t => t.offEpaPerPlay), succArr = advVals.map(t => t.successRate);
    const defEpaArr = advVals.map(t => t.defEpaPerPlay);
    // Rank ppg/papg/takeaway di riserva: il file statico li porta già precalcolati
    // (`ranks`), il ripiego live (Sleeper) no — si calcolano qui con lo stesso rankOf.
    const teamVals = Object.values(teams);
    const ppgArr = teamVals.map(t => t.offense?.ppg), papgArr = teamVals.map(t => t.defense?.papg);
    const takeArr = teamVals.map(t => t.defense?.takeaways);
    const rows = [];
    for (const [ab, t] of Object.entries(teams)) {
        const cab = canonAbbr(ab);
        const o = t.offense || {}, d = t.defense || {}, ro = t.ranks?.offense || {}, rd = t.ranks?.defense || {};
        const a = advByAbbr[cab] || {};
        rows.push({
            abbr: cab, name: getTeamIdentity(cab)?.name || cab,
            net: (o.ppg != null && d.papg != null) ? o.ppg - d.papg : null, netRank: null,
            epa: a.offEpaPerPlay ?? null, epaRank: rankOf(a.offEpaPerPlay, epaArr),
            defEpa: a.defEpaPerPlay ?? null, defEpaRank: rankOf(a.defEpaPerPlay, defEpaArr, false),
            succ: a.successRate ?? null, succRank: rankOf(a.successRate, succArr),
            defSucc: a.defSuccessRate ?? null,
            ppg: o.ppg ?? null, ppgRank: ro.ppg ?? rankOf(o.ppg, ppgArr),
            papg: d.papg ?? null, papgRank: rd.papg ?? rankOf(d.papg, papgArr, false),
            ydsPerPlay: o.ydsPerPlay ?? null, totYdsPg: o.totYdsPg ?? null,
            passYdsPg: o.passYdsPg ?? null, rushYdsPg: o.rushYdsPg ?? null,
            ydsAllowedPg: d.totYdsAllowedPg ?? null,
            take: d.takeaways ?? null, takeRank: rd.takeaways ?? rankOf(d.takeaways, takeArr),
            giveaway: o.turnovers ?? null,
            sacks: d.sacks ?? null, sacksAllowed: o.sacksAllowed ?? null,
            proe: a.proe ?? null, playsPg: a.playsPg ?? o.playsPg ?? null,
            fpi: fpiByAbbr[cab] ?? null,
        });
    }
    const netVals = rows.map(r => r.net).filter(v => v != null);
    rows.forEach(r => { r.netRank = r.net == null ? null : netVals.filter(v => v > r.net).length + 1; });
    return rows;
}

// Sul telefono i grafici si disegnano stretti e alti: il viewBox da 900 di
// larghezza schiacciato in 330px faceva le scritte di 5px.
const _MQ_STRETTO = '(max-width: 600px)';
const _stretto = () => typeof matchMedia === 'function' && matchMedia(_MQ_STRETTO).matches;

/** Ridisegna `draw` quando si passa da largo a stretto e viceversa, finche'
 *  `host` resta nel documento (cambiando stagione il pannello si rifa'). */
function _ridisegnaAlCambio(host, draw) {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(_MQ_STRETTO);
    const f = () => { if (!host.isConnected) { mq.removeEventListener('change', f); return; } draw(); };
    mq.addEventListener('change', f);
}

/**
 * Etichette che non si accavallano. Per ognuna si prova a destra, a sinistra,
 * sopra e sotto il suo segno: vince il primo posto che non tocca altre
 * etichette ne' altri segni, poi il primo che tocca al massimo un puntino.
 * Se non c'e' posto l'etichetta salta (il logo o il tooltip dicono chi e'),
 * tranne quella evidenziata (`forza`), che va comunque a destra.
 * items: [{cx, cy, r, text, fs, weight, fill, forza}] in ordine di priorita';
 * segni: [{cx, cy, r}] tutti i segni disegnati.
 */
function _etichette(items, segni, area) {
    const ov = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const boxSegni = segni.map(g => ({ x0: g.cx - g.r, y0: g.cy - g.r, x1: g.cx + g.r, y1: g.cy + g.r, g }));
    const prese = [];
    const out = [];
    const ordine = [...items].sort((a, b) => (b.forza ? 1 : 0) - (a.forza ? 1 : 0));
    for (const it of ordine) {
        const w = it.text.length * it.fs * 0.62, h = it.fs, gap = 3;
        const posti = [
            { x: it.cx + it.r + gap, y: it.cy + h * 0.35, a: 'start', b: { x0: it.cx + it.r + gap, x1: it.cx + it.r + gap + w, y0: it.cy - h / 2, y1: it.cy + h / 2 } },
            { x: it.cx - it.r - gap, y: it.cy + h * 0.35, a: 'end', b: { x0: it.cx - it.r - gap - w, x1: it.cx - it.r - gap, y0: it.cy - h / 2, y1: it.cy + h / 2 } },
            { x: it.cx, y: it.cy - it.r - gap, a: 'middle', b: { x0: it.cx - w / 2, x1: it.cx + w / 2, y0: it.cy - it.r - gap - h * 0.8, y1: it.cy - it.r - gap + h * 0.2 } },
            { x: it.cx, y: it.cy + it.r + gap + h * 0.8, a: 'middle', b: { x0: it.cx - w / 2, x1: it.cx + w / 2, y0: it.cy + it.r + gap, y1: it.cy + it.r + gap + h } },
        ].filter(p => p.b.x0 >= area.x0 && p.b.x1 <= area.x1 && p.b.y0 >= area.y0 && p.b.y1 <= area.y1);
        const liberoDaEtichette = p => !prese.some(q => ov(p.b, q));
        const liberoDaSegni = p => !boxSegni.some(q => !(q.g.cx === it.cx && q.g.cy === it.cy) && ov(p.b, q));
        const p = posti.find(q => liberoDaEtichette(q) && liberoDaSegni(q))
            // un puntino sotto il nome si tollera, un volto o un logo no
            || posti.find(q => liberoDaEtichette(q) && !boxSegni.some(b => b.g.r >= 14 && !(b.g.cx === it.cx && b.g.cy === it.cy) && ov(q.b, b)))
            || (it.forza ? { x: it.cx + it.r + gap, y: it.cy + h * 0.35, a: 'start', b: { x0: 0, x1: 0, y0: 0, y1: 0 } } : null);
        if (!p) continue;
        prese.push(p.b);
        out.push(`<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="${p.a}" font-size="${it.fs}" font-weight="${it.weight}" fill="${it.fill}" pointer-events="none">${esc(it.text)}</text>`);
    }
    return out.join('');
}

/** Cognome per le etichette: "Kenneth Walker III" e' Walker, non III. */
function _cognome(nome) {
    const t = String(nome || '').trim().split(/\s+/);
    while (t.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(t[t.length - 1])) t.pop();
    return t[t.length - 1] || '';
}

// Tick "tondi" per gli assi dello scatter.
function _lcTicks(min, max, n = 4) {
    const span = (max - min) || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(span / n)));
    const norm = span / n / mag;
    const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
}

/** Il logo in un grafico: versione per fondi scuri e normale, il CSS mostra quella del tema. */
const _logoSvg = (abbr, x, y, s) => ['500-dark', '500'].map(k => `<image class="lc-logo-${k === '500' ? 'chiaro' : 'scuro'}" href="${teamLogoUrl(abbr).replace('/500/', `/${k}/`)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s}" height="${s}"/>`).join('');

/**
 * Scatter grande e interattivo (lo usano sia l'hero che il configurabile).
 * cfg: { xKey, yKey, cKey?, hi?, iso? }. Assi orientati per metrica (low-good →
 * invertito) così che "in alto a destra = meglio". Terza metrica opzionale sul
 * colore (rosso = peggio → verde = meglio, per percentile). Ogni punto è un link
 * alla scheda squadra con tooltip ricco (data-tip letto in hover).
 */
function _lcBigScatter(rows, cfg) {
    const mx = _lcMetric(cfg.xKey), my = _lcMetric(cfg.yKey), mc = cfg.cKey ? _lcMetric(cfg.cKey) : null;
    const P = rows.map(r => ({ abbr: r.abbr, name: r.name, x: r[cfg.xKey], y: r[cfg.yKey], c: mc ? r[cfg.cKey] : null }))
        .filter(p => p.x != null && p.y != null);
    if (P.length < 6) return '<p class="pm-note">Not enough data for this metric combination.</p>';
    const N = _stretto();
    const W = N ? 400 : 900, H = N ? 540 : 500, m = N ? { l: 46, r: 14, t: 30, b: 52 } : { l: 66, r: 26, t: 30, b: 60 };
    const LS = N ? 26 : 34;   // lato dei loghi
    const fs = N ? 13 : 12;   // sul telefono il viewBox si rimpicciolisce meno, ma comunque un po'
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const xs = P.map(p => p.x), ys = P.map(p => p.y);
    let xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
    const padx = (xmax - xmin) * 0.09 || 1, pady = (ymax - ymin) * 0.09 || 1;
    xmin -= padx; xmax += padx; ymin -= pady; ymax += pady;
    const xr = (xmax - xmin) || 1, yr = (ymax - ymin) || 1;
    const X = v => m.l + (mx.low ? (xmax - v) : (v - xmin)) / xr * pw; // low-good → migliore a destra
    const Y = v => m.t + (my.low ? (v - ymin) : (ymax - v)) / yr * ph; // low-good → migliore in alto
    const med = arr => { const a = [...arr].sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
    const yTicks = _lcTicks(ymin, ymax).map(v => `<text x="${m.l - 10}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" font-size="${fs}" fill="var(--text-muted)">${my.fmt(v)}</text>`).join('');
    const xTicks = _lcTicks(xmin, xmax, N ? 3 : 4).map(v => `<text x="${X(v).toFixed(1)}" y="${(m.t + ph + 20).toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="var(--text-muted)">${mx.fmt(v)}</text>`).join('');
    // le mediane dividono il campo in quattro; in alto a destra i migliori in tutt'e due
    const gx = X(med(xs)), gy = Y(med(ys)), r2 = (x, y, w, h, c) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="${c}"/>`;
    const nomi = cfg.angoli || [], angolo = (t, x, y, a) => t ? `<text x="${x}" y="${y}" text-anchor="${a}" class="lc-angolo">${esc(t)}</text>` : '';
    const guides = `${r2(m.l, m.t, pw, ph, 'lc-zona')}${r2(gx, m.t, m.l + pw - gx, gy - m.t, 'lc-zona lc-zona--su')}${r2(m.l, gy, gx - m.l, m.t + ph - gy, 'lc-zona lc-zona--giu')}
        <path d="M${gx.toFixed(1)} ${m.t}V${m.t + ph}M${m.l} ${gy.toFixed(1)}H${m.l + pw}" class="lc-mediana"/>
        ${angolo(nomi[0], m.l + 12, m.t + 22, 'start')}${angolo(nomi[1], m.l + pw - 12, m.t + 22, 'end')}${angolo(nomi[2], m.l + 12, m.t + ph - 12, 'start')}${angolo(nomi[3], m.l + pw - 12, m.t + ph - 12, 'end')}`;
    let colOf = () => 'var(--text-muted)';
    if (mc) {
        const sorted = P.map(p => p.c).filter(v => v != null).sort((a, b) => a - b);
        colOf = (v) => { if (v == null) return 'var(--text-muted)'; let p = _lcPctile(v, sorted); if (mc.low) p = 1 - p; return `hsl(${Math.round(p * 125)}, 60%, 47%)`; };
    }
    // Logo (trasparente) della squadra al posto del punto; la 3ª metrica, se attiva,
    // resta leggibile come alone colorato dietro il logo (verde=meglio, rosso=peggio).
    const draw = cfg.hi ? [...P].sort((a, b) => (a.abbr === cfg.hi ? 1 : 0) - (b.abbr === cfg.hi ? 1 : 0)) : P; // evidenziata sopra
    const segni = [], etich = [];
    const dots = draw.map(p => {
        const isHi = cfg.hi && p.abbr === cfg.hi;
        const dim = cfg.iso && cfg.hi && !isHi;
        const s = isHi ? LS + 10 : LS, cx = X(p.x), cy = Y(p.y);
        if (!dim) {
            segni.push({ cx, cy, r: s / 2 });
            if (isHi) etich.push({ cx, cy, r: s / 2, text: nick(p.abbr), fs: 15, weight: 800, fill: 'var(--text-primary)', forza: true });
        }
        const auraCol = isHi ? 'var(--accent-red)' : (mc ? colOf(p.c) : null);
        const aura = auraCol
            ? (isHi
                ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(s / 2 + 3).toFixed(1)}" fill="none" stroke="var(--accent-red)" stroke-width="2.5"/>`
                : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(s / 2 + 2).toFixed(1)}" fill="${auraCol}" fill-opacity="0.9"/>`)
            : '';
        const tip = `${p.name}\n${mx.label}: ${mx.fmt(p.x)}\n${my.label}: ${my.fmt(p.y)}${mc ? `\n${mc.label}: ${mc.fmt(p.c)}` : ''}`;
        return `<a href="#nfl-team/${p.abbr}" data-tip="${esc(tip)}"><g class="lc-squadra" opacity="${dim ? 0.18 : 1}">${aura}${_logoSvg(p.abbr, cx - s / 2, cy - s / 2, s)}</g></a>`;
    }).join('');
    const lbls = _etichette(etich, segni, { x0: m.l - 4, x1: W - 2, y0: m.t - 6, y1: m.t + ph + 4 });
    const axl = `<text x="${m.l}" y="18" text-anchor="start" font-size="13" font-weight="700" fill="var(--text-secondary)">↑ ${esc(my.label)} · better</text><text x="${m.l + pw}" y="${H - 6}" text-anchor="end" font-size="13" font-weight="700" fill="var(--text-secondary)">${esc(mx.label)} · better →</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lc-svg" role="img" aria-label="${esc(mx.label)} vs ${esc(my.label)}">${xTicks}${yTicks}${guides}${dots}${lbls}${axl}</svg>`;
}

/** Legenda della scala colore (rosso peggio → verde meglio) per la terza metrica. */
function _lcColorLegend(mc) {
    if (!mc) return '';
    const stops = [0, 25, 50, 75, 100].map(p => `hsl(${Math.round(p / 100 * 125)}, 60%, 47%) ${p}%`).join(', ');
    return `<div class="lc-legend"><span class="lc-legend-lbl">${esc(mc.label)}</span><i>worse</i><span class="lc-legend-bar" style="background:linear-gradient(90deg, ${stops})"></span><i>better</i></div>`;
}

// Colonne della tabella confronto (con rank per il colore fascia).
const LC_COLS = [
    { key: 'net', fmt: v => v == null ? '—' : (v >= 0 ? '+' : '') + _lcF1(v), rank: 'netRank', label: 'Diff' },
    { key: 'epa', fmt: _lcF2, rank: 'epaRank', label: 'EPA off' },
    { key: 'defEpa', fmt: _lcF2, rank: 'defEpaRank', label: 'EPA def' },
    { key: 'succ', fmt: v => v == null ? '—' : Math.round(v * 100) + '%', rank: 'succRank', label: 'Succ%' },
    { key: 'ppg', fmt: _lcF1, rank: 'ppgRank', label: 'PF/g' },
    { key: 'papg', fmt: _lcF1, rank: 'papgRank', label: 'PA/g' },
    { key: 'take', fmt: _lcF0, rank: 'takeRank', label: 'Takeaway' },
    { key: 'fpi', fmt: v => v == null ? '—' : (v > 0 ? '+' : '') + _lcF1(v), rank: null, label: 'FPI' },
];

/** Tabella ordinabile: una riga per squadra, celle colorate per fascia di rank. */
function leagueTable(rows) {
    const sorted = [...rows].sort((a, b) => (b.net ?? -99) - (a.net ?? -99));
    const head = `<th>Team</th>` + LC_COLS.map((c, i) =>
        `<th data-sortable data-col="${i + 1}" style="cursor:pointer;text-align:center" title="Sort by ${esc(c.label)}">${esc(c.label)}</th>`).join('');
    const body = sorted.map(r => {
        const cells = LC_COLS.map(c => {
            const v = r[c.key], rk = c.rank ? r[c.rank] : null;
            return `<td data-v="${v == null ? -1e9 : v}" style="text-align:center" class="${_lcTierT(rk)}">${c.fmt(v)}${rk != null ? ` <small>${_ord(rk)}</small>` : ''}</td>`;
        }).join('');
        return `<tr><td><a class="ps-inline-team" href="#nfl-team/${r.abbr}">${logoNfl(r.abbr)} ${esc(r.abbr)}</a></td>${cells}</tr>`;
    }).join('');
    return `<div class="pm-table-wrap pp-scroll" style="margin-top:14px"><table class="pm-table pp-table lc-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** Indice power ranking 0-100: media pesata dei percentili di 6 componenti già
 *  disponibili (differenziale, EPA off/dif, success off/dif, FPI). Difesa (EPA/
 *  success concessi) con percentile invertito. Ritorna righe ordinate + scomposizione. */
function _powerRanking(rows) {
    const COMP = [
        { key: 'net', w: 0.30, hi: true }, { key: 'epa', w: 0.20, hi: true },
        { key: 'defEpa', w: 0.20, hi: false }, { key: 'succ', w: 0.10, hi: true },
        { key: 'defSucc', w: 0.10, hi: false }, { key: 'fpi', w: 0.10, hi: true },
    ];
    const arrs = {};
    for (const c of COMP) arrs[c.key] = rows.map(r => r[c.key]).filter(v => v != null).sort((a, b) => a - b);
    const pct = (arr, x, hi) => {
        if (!arr.length || x == null) return null;
        const pr = arr.filter(v => v <= x).length / arr.length * 100;
        return hi ? pr : 100 - pr;
    };
    return rows.map(r => {
        let sum = 0, wsum = 0; const parts = {};
        for (const c of COMP) {
            const p = pct(arrs[c.key], r[c.key], c.hi);
            if (p != null) { sum += p * c.w; wsum += c.w; parts[c.key] = Math.round(p); }
        }
        return { abbr: r.abbr, name: r.name, power: wsum ? Math.round(sum / wsum) : null, parts };
    }).filter(r => r.power != null).sort((a, b) => b.power - a.power);
}

/** Il power ranking: le prime tre sul podio, le altre in righe con la barra
 *  nel colore della squadra. */
function _powerLollipop(scored, opt = {}) {
    if (scored.length < 6) return '';
    const largh = opt.largh || (r => r.power);
    const valore = opt.valore || (r => r.power);
    const pezzo = (r, k, t) => r.parts[k] == null ? '' : `, ${t} ${r.parts[k]}`;
    const titolo = opt.titolo || (r => `${r.name}: ${r.power} of 100. Percentiles${pezzo(r, 'net', 'point difference')}${pezzo(r, 'epa', 'offense')}${pezzo(r, 'defEpa', 'defense')}${pezzo(r, 'fpi', 'FPI')}`.replace('Percentiles,', 'Percentiles:'));
    return `${podioHTML(scored, valore, titolo)}<div class="lc-pr">${scored.slice(3).map((r, i) => `<a class="lc-pr-row" href="#nfl-team/${r.abbr}" title="${esc(titolo(r))}">
            <span class="lc-pr-rank">${i + 4}</span>
            <span class="lc-pr-team">${logoNfl(r.abbr)}<b>${esc(nick(r.abbr))}</b></span>
            <span class="lc-pr-track"><span class="lc-pr-fill" style="width:${Math.max(3, Math.min(100, largh(r)))}%;background:${sbGlow(r.abbr) || 'var(--text-muted)'}"></span></span>
            <span class="lc-pr-val">${esc(String(valore(r)))}</span>
        </a>`).join('')}</div>`;
}

/** Classifica FPI di ESPN nella stessa forma del composito: barra = posizione
 *  fra il peggiore e il migliore FPI della lega, numero = FPI. */
function _fpiLollipop(fpiByAbbr) {
    const righe = Object.entries(fpiByAbbr || {}).filter(([, v]) => v != null)
        .map(([abbr, fpi]) => ({ abbr, name: getTeamIdentity(abbr)?.name || abbr, fpi: +fpi }))
        .sort((a, b) => b.fpi - a.fpi);
    if (righe.length < 6) return '';
    const lo = righe[righe.length - 1].fpi, hi = righe[0].fpi, span = (hi - lo) || 1;
    const segno = v => (v > 0 ? '+' : '') + v.toFixed(1);
    return _powerLollipop(righe, {
        largh: r => 6 + (r.fpi - lo) / span * 94,
        valore: r => segno(r.fpi),
        titolo: r => `${r.name} · FPI ${segno(r.fpi)}: expected point margin vs an average opponent`,
    });
}

/** Il "mostra tutte" del power ranking: sul telefono se ne vedono dieci. */
const _prAltre = n => n > 10 ? `<button type="button" class="lc-pr-more" aria-expanded="false" data-n="${n}">Show all ${n}</button>` : '';

/**
 * Power ranking da solo, prima del kickoff: quando non è stata giocata
 * nessuna gara di regular season non c'è nulla da far calcolare a
 * `getLeagueStatsForYear` (né file statico né ripiego live — vedi lì), ma
 * l'FPI di ESPN esiste già dal giorno 1 di preseason. Costruisce righe minime
 * (solo fpi, il resto null) e riusa lo stesso composito/lollipop di
 * `leagueCompareModule`: la classifica gira di fatto solo sull'FPI (gli altri
 * pesi si azzerano da soli in `_powerRanking`, che ignora i componenti null),
 * e sparisce da sola non appena `compare` torna popolato — a quel punto la
 * versione "vera" (con Diff, EPA...) prende il suo posto dentro il modulo
 * "Compare all 32 teams".
 */
function preseasonPowerRankingBlock(fpiByAbbr, year) {
    const abbrs = Object.keys(fpiByAbbr || {});
    if (abbrs.length < 6) return '';
    const rows = abbrs.map(abbr => ({
        abbr, name: getTeamIdentity(abbr)?.name || abbr,
        net: null, epa: null, defEpa: null, succ: null, defSucc: null,
        fpi: fpiByAbbr[abbr] ?? null,
    }));
    const scored = _powerRanking(rows);
    if (scored.length < 6) return '';
    return `
    <section class="nh-cap">
        ${testa('Team rankings', `The ${nick(scored[0].abbr)} start ${year} as the favorites.`)}
        <div class="lc-prwrap"><div class="lc-pr-panel">${_powerLollipop(scored)}${_prAltre(scored.length)}</div></div>
        <p class="pm-note">No regular-season game has been played yet: this ranking uses ESPN's Football Power Index alone.</p>
    </section>`;
}

/** Una statistica, tutte e 32 le squadre su un campo: piu' il logo e' vicino alla end zone
 *  di destra, meglio fa. Le iarde sono i valori, la linea gialla la mediana; chi ha
 *  quasi lo stesso valore si impila. */
function _lcCampo(rows, metricKey, hiKey) {
    const m = _lcMetric(metricKey), N = _stretto();
    const v = rows.map(r => ({ abbr: r.abbr, name: r.name, v: r[metricKey] })).filter(p => p.v != null);
    if (v.length < 6) return '<p class="pm-note">Not enough data for this metric.</p>';
    const ord = v.map(p => p.v).sort((a, b) => a - b), med = (ord[Math.floor((ord.length - 1) / 2)] + ord[Math.ceil((ord.length - 1) / 2)]) / 2;
    const min = ord[0], max = ord[ord.length - 1], W = N ? 400 : 960, L = N ? 28 : 40, EZ = N ? 26 : 50, passo = L * 1.04;
    const x0 = EZ + L * .7, x1 = W - EZ - L * .7, X = (n) => { const t = (n - min) / ((max - min) || 1); return x0 + (m.low ? 1 - t : t) * (x1 - x0); };
    const messi = [];
    for (const p of v.map(q => ({ ...q, x: X(q.v) })).sort((a, b) => a.x - b.x)) {
        // il primo posto libero partendo dal centro, un po' sopra e un po' sotto
        for (let k = 0; ; k++) {
            const y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (passo / 4);
            if (!messi.some(q => Math.hypot(q.x - p.x, q.y - y) < passo)) { messi.push({ ...p, y }); break; }
        }
    }
    const mezza = Math.max(N ? 120 : 130, ...messi.map(p => Math.abs(p.y) + L * .5 + 30)), H = mezza * 2;
    const iarde = _lcTicks(min, max, N ? 3 : 6).map(n => { const x = X(n).toFixed(1); return `<path d="M${x} 0V${H}" class="lc-iarda"/>${Math.abs(X(n) - X(med)) < 20 ? '' : `<text x="${x}" y="${H - 9}" text-anchor="middle" class="lc-iarda-n">${esc(m.fmt(n))}</text>`}`; }).join('');
    const tacche = Array.from({ length: Math.floor((W - EZ * 2) / 12) }, (_, i) => `M${EZ + 6 + i * 12} 0v6`).join('');
    const loghi = [...messi].sort((a, b) => (a.abbr === hiKey) - (b.abbr === hiKey)).map(p => {
        const hi = p.abbr === hiKey, l = hi ? L * 1.3 : L, cy = mezza + p.y;
        return `<a href="#nfl-team/${p.abbr}" data-tip="${esc(`${p.name}\n${m.label}: ${m.fmt(p.v)}`)}" aria-label="${esc(`${p.name}, ${m.fmt(p.v)}`)}"><g class="lc-squadra" opacity="${hiKey && !hi ? .3 : 1}">${hi ? `<circle cx="${p.x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(l * .62).toFixed(1)}" fill="none" stroke="#fff" stroke-width="2.5"/>` : ''}<image href="${teamLogoUrl(p.abbr).replace('/500/', '/500-dark/')}" x="${(p.x - l / 2).toFixed(1)}" y="${(cy - l / 2).toFixed(1)}" width="${l}" height="${l}"/></g></a>`;
    }).join('');
    const meta = (x, t, g) => `<text transform="translate(${x} ${mezza}) rotate(${g})" text-anchor="middle" dominant-baseline="central" class="lc-meta">${t}</text>`;
    const xm = X(med).toFixed(1);
    return `<svg viewBox="0 0 ${W} ${H.toFixed(0)}" class="lc-svg lc-campo" role="group" aria-label="${esc(m.label)}, all 32 teams from worst to best">
        <rect width="${EZ}" height="${H}" class="lc-ez lc-ez--giu"/><rect x="${W - EZ}" width="${EZ}" height="${H}" class="lc-ez lc-ez--su"/>${meta(EZ / 2, 'WORST', -90)}${meta(W - EZ / 2, 'BEST', 90)}
        ${iarde}<path d="${tacche}${tacche.replace(/ 0v6/g, ` ${H}v-6`)}" class="lc-iarda"/><path d="M${xm} 0V${H}" class="lc-iarda-med"/>${loghi}</svg>
        <p class="pm-note">The yellow line is the league median, ${esc(m.fmt(med))}.</p>`;
}

/** Quante squadre stanno sopra la mediana sia in attacco sia in difesa. */
function _fraseQuadranti(rows, live) {
    const [a, d] = live ? ['ppg', 'papg'] : ['epa', 'defEpa'], v = rows.filter(r => r[a] != null && r[d] != null);
    const med = (k) => v.map(r => r[k]).sort((x, y) => x - y)[Math.floor(v.length / 2)], ma = med(a), md = med(d);
    const n = v.filter(r => r[a] > ma && r[d] < md).length;
    return n ? `${n} team${n === 1 ? ' is' : 's are'} better than the median on both offense and defense.` : 'No team is better than the median on both sides.';
}

const _opzioni = (sel) => LC_METRICS.map(m => `<option value="${m.key}"${m.key === sel ? ' selected' : ''}>${esc(m.label)}</option>`).join('');

function leagueCompareModule({ year, stats, adv, live }, fpiByAbbr) {
    const rows = buildLeagueRows(stats, adv, fpiByAbbr);
    if (rows.length < 6) return '';
    _lcState = { rows, live };
    const scored = _powerRanking(rows);
    const teamOpts = ['<option value="">— no team —</option>'].concat(
        [...rows].sort((a, b) => a.name.localeCompare(b.name))
            .map(r => `<option value="${r.abbr}">${esc(r.name)} (${esc(r.abbr)})</option>`)).join('');
    const fpi = _fpiLollipop(fpiByAbbr);
    const due = scored.length >= 6 && !!fpi;
    return `
    <section class="nh-cap lc-module">
        ${testa('Team rankings', scored.length >= 6 ? `${nick(scored[0].abbr)} first, ${nick(scored[1].abbr)} second, ${nick(scored[2].abbr)} third.` : 'All 32 teams, side by side.', {
        comandi: due ? `<div class="an-avg-toggle" role="group" aria-label="Ranking">
            <button type="button" class="an-avg-pill lc-pr-tab active" data-pr-tab="comp" aria-pressed="true">Our ranking</button>
            <button type="button" class="an-avg-pill lc-pr-tab" data-pr-tab="fpi" aria-pressed="false">ESPN FPI</button>
        </div>` : '' })}
        ${scored.length >= 6 ? `<div class="lc-prwrap">
            <div class="lc-pr-panel" data-pr-panel="comp">
                ${_powerLollipop(scored)}
                ${_prAltre(scored.length)}
                <p class="pm-note">Score from 0 to 100: point difference 30%, ${live ? 'ESPN FPI 10%. Offense and defense efficiency join in once the play-by-play is published.' : 'offense and defense EPA 20% each, success rates 10% each, ESPN FPI 10%.'}</p>
            </div>
            ${fpi ? `<div class="lc-pr-panel" data-pr-panel="fpi" hidden>
                ${fpi}
                ${_prAltre(Object.values(fpiByAbbr).filter(v => v != null).length)}
                <p class="pm-note">ESPN Football Power Index: expected point margin against an average team on a neutral field.</p>
            </div>` : ''}
        </div>` : ''}

        <div class="nh-grafico">
            <header><div><h3>${esc(_fraseQuadranti(rows, live))}</h3><p>${live ? 'Points scored and allowed per game' : 'Offense and defense, expected points added per play'}</p></div>
                <label class="lc-field"><span>Highlight</span><select id="lc-team">${teamOpts}</select></label></header>
            <div id="lc-hero" class="lc-chart-host"></div>
        </div>
        <div class="nh-grafico">
            <header><div><h3 id="lc-col-frase"></h3><p>One stat, all 32 teams. The further right, the better.</p></div>
                <label class="lc-field"><span>Stat</span><select id="lc-strip-metric">${_opzioni(live ? 'ppg' : 'epa')}</select></label></header>
            <div id="lc-strip" class="lc-chart-host"></div>
        </div>

    </section>`;
}

/** Lo spazio di un grafico: uno slot per l'SVG, che si ridisegna, e il riquadro che
 *  segue il puntatore, fratello dello slot così i ridisegni non lo portano via. */
function _grafico(host) {
    host.innerHTML = '<div class="lc-slot"></div>';
    const slot = host.querySelector('.lc-slot');
    const tip = document.createElement('div');
    tip.className = 'lc-tip';
    tip.hidden = true;
    host.appendChild(tip);
    host.addEventListener('mousemove', (e) => {
        const a = e.target.closest('a[data-tip]');
        if (!a) { tip.hidden = true; return; }
        const lines = a.dataset.tip.split('\n');
        tip.innerHTML = `<b>${esc(lines[0])}</b>` + lines.slice(1).map(l => `<span>${esc(l)}</span>`).join('');
        tip.hidden = false;
        const rect = host.getBoundingClientRect();
        let x = e.clientX - rect.left + 14, y = e.clientY - rect.top + 14;
        if (x + tip.offsetWidth > rect.width) x = e.clientX - rect.left - tip.offsetWidth - 10;
        if (y + tip.offsetHeight > rect.height) y = e.clientY - rect.top - tip.offsetHeight - 10;
        tip.style.left = Math.max(0, x) + 'px';
        tip.style.top = Math.max(0, y) + 'px';
    });
    host.addEventListener('mouseleave', () => { tip.hidden = true; });
    return slot;
}

/** I due grafici delle squadre: quella scelta spegne le altre. */
function bindLeagueCompare(container) {
    const rows = _lcState.rows || [];
    const live = _lcState.live;
    const heroHost = container.querySelector('#lc-hero');
    const teamSel = container.querySelector('#lc-team');
    if (!rows.length || !heroHost) return;

    const heroSlot = _grafico(heroHost);

    const stripSel = container.querySelector('#lc-strip-metric');
    const stripHost = container.querySelector('#lc-strip');

    const common = () => ({ hi: teamSel.value || null, iso: !!teamSel.value });
    const drawHero = () => { heroSlot.innerHTML = _lcBigScatter(rows, { xKey: live ? 'ppg' : 'epa', yKey: live ? 'papg' : 'defEpa', angoli: _stretto() ? ['Defense first', 'Good on both', 'Struggling', 'Offense first'] : ['Defense carries them', 'Good on both sides', 'Struggling on both sides', 'Offense carries them'], ...common() }); };
    const stripSlot = stripHost ? _grafico(stripHost) : null;
    const drawStrip = () => { if (stripHost && stripSel) {
        stripSlot.innerHTML = _lcCampo(rows, stripSel.value, teamSel.value || null);
        const m = _lcMetric(stripSel.value), v = rows.filter(r => r[m.key] != null).sort((a, b) => m.low ? a[m.key] - b[m.key] : b[m.key] - a[m.key]);
        container.querySelector('#lc-col-frase').textContent = v.length ? `The ${nick(v[0].abbr)} are first with ${m.fmt(v[0][m.key])}, the ${nick(v[v.length - 1].abbr)} last with ${m.fmt(v[v.length - 1][m.key])}.` : 'No data for this stat.';
    } };

    stripSel?.addEventListener('change', drawStrip);
    teamSel.addEventListener('change', () => { drawHero(); drawStrip(); });
    drawHero();
    drawStrip();
    _ridisegnaAlCambio(heroHost, () => { drawHero(); drawStrip(); });
}

/**
 * Il confronto libero fra due statistiche e la tabella completa: stanno nella pagina
 * Analysis (sections/nfl-analysis.js), sempre aperti. Qui perche' usano le stesse
 * metriche e lo stesso disegno dei grafici dell'Hub.
 */
export async function confrontoLibero(year) {
    const [dati, fpi] = await Promise.all([getLeagueStatsForYear(year).catch(() => null), getLeaguePowerRankings(year).catch(() => null)]);
    const rows = dati ? buildLeagueRows(dati.stats, dati.adv, Object.fromEntries((fpi || []).map(r => [canonAbbr(r.abbr), r.fpi ?? null]))) : [];
    if (rows.length < 6) return null;
    const p0 = LC_PRESETS[0];
    const preset = LC_PRESETS.map((p, i) => `<option value="${i}">${esc(p.label)}</option>`).join('') + '<option value="custom">Custom…</option>';
    const squadre = [...rows].sort((a, b) => a.name.localeCompare(b.name)).map(r => `<option value="${r.abbr}">${esc(r.name)}</option>`).join('');
    const campo = (id, nome, voci) => `<label class="lc-field"><span>${nome}</span><select id="${id}">${voci}</select></label>`;
    return {
        grafico: `<div class="lc-toolbar">${campo('lc-preset', 'Suggested comparison', preset)}${campo('lc-x', 'X axis', _opzioni(p0.x))}${campo('lc-y', 'Y axis', _opzioni(p0.y))}${campo('lc-c', 'Dot color', `<option value="">None</option>${_opzioni(p0.c)}`)}${campo('lc-hi', 'Highlight', `<option value="">No team</option>${squadre}`)}</div>
            <div id="lc-cfg-legend"></div><div id="lc-cfg" class="lc-chart-host"></div>`,
        tabella: leagueTable(rows),
        monta(box) {
            const q = (id) => box.querySelector(id), [pre, x, y, c, hi] = ['#lc-preset', '#lc-x', '#lc-y', '#lc-c', '#lc-hi'].map(q);
            const slot = _grafico(q('#lc-cfg'));
            const disegna = () => {
                q('#lc-cfg-legend').innerHTML = _lcColorLegend(c.value ? _lcMetric(c.value) : null);
                slot.innerHTML = _lcBigScatter(rows, { xKey: x.value, yKey: y.value, cKey: c.value || null, hi: hi.value || null, iso: !!hi.value });
            };
            pre.addEventListener('change', () => { const p = LC_PRESETS[+pre.value]; if (!p) return; x.value = p.x; y.value = p.y; c.value = p.c || ''; disegna(); });
            [x, y, c].forEach(e => e.addEventListener('change', () => { pre.value = 'custom'; disegna(); }));
            hi.addEventListener('change', disegna);
            const corpo = q('.lc-table tbody');
            box.querySelectorAll('.lc-table th[data-sortable]').forEach(th => th.addEventListener('click', () => {
                const i = +th.dataset.col, su = th.dataset.dir !== 'asc';
                box.querySelectorAll('.lc-table th').forEach(h => { if (h !== th) h.removeAttribute('data-dir'); });
                th.dataset.dir = su ? 'asc' : 'desc';
                [...corpo.children].sort((a, b) => (su ? 1 : -1) * (a.children[i].dataset.v - b.children[i].dataset.v)).forEach(r => corpo.appendChild(r));
            }));
            disegna();
            _ridisegnaAlCambio(q('#lc-cfg'), disegna);
        },
    };
}

/** Power ranking: Composite / ESPN FPI, e "Show all" sul telefono. Delegato
 *  sul pannello, che vale anche per il ranking di preseason. */
function bindPowerRanking(container) {
    container.addEventListener('click', (e) => {
        const tab = e.target.closest('.lc-pr-tab');
        if (tab) {
            const wrap = tab.closest('.nh-cap');
            wrap.querySelectorAll('.lc-pr-tab').forEach(t => { const on = t === tab; t.classList.toggle('active', on); t.setAttribute('aria-pressed', on); });
            wrap.querySelectorAll('.lc-pr-panel').forEach(p => { p.hidden = p.dataset.prPanel !== tab.dataset.prTab; });
            return;
        }
        const piu = e.target.closest('.lc-pr-more');
        if (piu) {
            const panel = piu.closest('.lc-pr-panel');
            const tutte = !panel.classList.contains('is-all');
            panel.classList.toggle('is-all', tutte);
            piu.setAttribute('aria-expanded', tutte);
            piu.textContent = tutte ? 'Show top 10' : `Show all ${piu.dataset.n}`;
        }
    });
}

// ─── Dashboard giocatori · lega NFL (gemello del confronto squadre) ──────────
// Reale vs Proiettato (breakout/bust), scatter configurabile con preset, e
// classifiche-insight, tutto filtrato per ruolo. Riusa i totali di stagione già
// scaricati (getSeasonStats + getSeasonProjections, una fetch ciascuno) e gli
// stessi helper/estetica dello scatter squadre (.lc-*). "Insight first."
const LP_POS = ['RB', 'WR', 'QB', 'TE'];

/** Metriche selezionabili per assi/colore dello scatter giocatori. */
const LP_METRICS = [
    { key: 'ptsLeague', label: 'League points', fmt: _lcF0 },
    { key: 'ppg', label: 'Points per game', fmt: _lcF1 },
    { key: 'projPts', label: 'Projected points', fmt: _lcF0 },
    { key: 'projPpg', label: 'Projected points per game', fmt: _lcF1 },
    { key: 'vsProj', label: 'Gap from projection', fmt: _lcSigned },
    { key: 'vsPpg', label: 'Gap per game', fmt: _lcSigned },
];
const _lpMetric = k => LP_METRICS.find(m => m.key === k);
/** Totale o media a partita: la media toglie di mezzo chi ha solo saltato partite. */
const LP_MODI = {
    tot: { nome: 'Season total', x: 'projPts', y: 'ptsLeague', c: 'vsProj', scala: 30, nota: 'Season points against the preseason projection.' },
    gara: { nome: 'Per game', x: 'projPpg', y: 'ppg', c: 'vsPpg', scala: 2, nota: 'Points per game played against the projected average, so missed games do not count.' },
};
let _lpModo = 'tot';   // resta quello scelto anche cambiando stagione

const LP_MIN_GP = 4; // sotto le 4 gare i totali sono rumore

let _lpState = { rows: [], year: null };

/** Una riga per giocatore skill: totali reali + proiezione + metriche derivate (target share per squadra). */
function buildPlayerRows(stats, proj, { gareDi, intera }) {
    const rows = [];
    for (const [key, p] of stats.entries()) {
        const gp = p.gp || 0, pts = p.ptsLeague;
        if (!LP_POS.includes(p.pos) || pts == null || gp < 1) continue;
        const pr = proj?.get(key) || null, team = canonAbbr(p.team || '');
        // A stagione in corso la proiezione si riporta alle partite che la squadra ha
        // gia' giocato, come nella pagina giocatore (proiezioneAOggi in player-page.js).
        const fatte = Math.min(gareDi(team) ?? intera, intera), previste = Math.min(pr?.gp || intera, intera);
        const projPts = pr?.projPts == null ? null : pr.projPts * Math.min(1, fatte / previste), projPpg = pr?.projPts == null ? null : pr.projPts / previste;
        rows.push({
            key, name: p.name, pos: p.pos, team, gp, fatte, ptsLeague: pts, ppg: pts / gp, projPts, projPpg,
            vsProj: projPts == null ? null : pts - projPts, vsPpg: projPpg == null ? null : pts / gp - projPpg,
        });
    }
    return rows;
}

/** "BUF · 9 of 14 games": la squadra NFL, e le partite se ne ha saltate. */
const _lpChi = (r) => `${esc(r.team || '—')}${r.gp < r.fatte ? ` · ${r.gp} of ${r.fatte} games` : ''}`;

let _nVolto = 0;
const LP_MIN_ATTESA = 40;   // punti previsti (a oggi) per entrare nel conto
const LP_RUOLO = { RB: 'running backs', WR: 'wide receivers', QB: 'quarterbacks', TE: 'tight ends' };
/** Chi ha una proiezione vera; per la media servono anche abbastanza partite. */
const lpInGioco = (rows) => rows.filter(r => r.vsProj != null && r.projPts >= LP_MIN_ATTESA && (_lpModo === 'tot' || r.gp >= LP_MIN_GP));
/** "41 of 88 running backs are ahead of their projection." */
function lpFraseAttese(rows) {
    const k = LP_MODI[_lpModo].c, v = lpInGioco(rows), n = v.filter(r => r[k] > 0).length;
    return v.length ? `${n} of ${v.length} ${LP_RUOLO[v[0].pos]} ${_lpState.year < currentNflSeason() ? 'finished' : 'are'} ahead of their projection.` : 'No projections for this position.';
}

/** Scatter giocatori: assi orientati "in alto a destra = meglio", colore = 3ª metrica
 *  a percentile (rosso→verde), diagonale y=x opzionale (breakout/bust). Punto = link scheda. */
function _lpScatter(rows, cfg) {
    const mx = _lpMetric(cfg.xKey), my = _lpMetric(cfg.yKey), mc = cfg.cKey ? _lpMetric(cfg.cKey) : null;
    const P = rows.map(r => ({ key: r.key, name: r.name, pos: r.pos, team: r.team, ppg: r.ppg, chi: _lpChi(r), vsProj: r[cfg.cKey], x: r[cfg.xKey], y: r[cfg.yKey], c: mc ? r[cfg.cKey] : null }))
        .filter(p => p.x != null && p.y != null);
    if (P.length < 5) return '<p class="pm-note">Not enough data for this combination (at least 5 players needed).</p>';
    const N = _stretto();
    const W = N ? 400 : 900, H = N ? 540 : 540, m = N ? { l: 42, r: 12, t: 34, b: 50 } : { l: 60, r: 24, t: 34, b: 56 };
    const fs = N ? 13 : 12;
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const xs = P.map(p => p.x), ys = P.map(p => p.y);
    let xmin, xmax, ymin, ymax;
    if (cfg.diag) { // dominio condiviso: la diagonale y=x ha senso solo così
        const lo = Math.min(...xs, ...ys), hi = Math.max(...xs, ...ys);
        xmin = ymin = lo; xmax = ymax = hi;
    } else {
        xmin = Math.min(...xs); xmax = Math.max(...xs); ymin = Math.min(...ys); ymax = Math.max(...ys);
    }
    const padx = (xmax - xmin) * 0.08 || 1, pady = (ymax - ymin) * 0.08 || 1;
    xmin -= padx; xmax += padx; ymin -= pady; ymax += pady;
    const xr = (xmax - xmin) || 1, yr = (ymax - ymin) || 1;
    const X = v => m.l + (mx.low ? (xmax - v) : (v - xmin)) / xr * pw;
    const Y = v => m.t + (my.low ? (v - ymin) : (ymax - v)) / yr * ph;
    const yTicks = _lcTicks(ymin, ymax).map(v => `<text x="${m.l - 10}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" font-size="${fs}" fill="var(--text-muted)">${my.fmt(v)}</text>`).join('');
    const xTicks = _lcTicks(xmin, xmax, N ? 3 : 4).map(v => `<text x="${X(v).toFixed(1)}" y="${(m.t + ph + 20).toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="var(--text-muted)">${mx.fmt(v)}</text>`).join('');
    // La diagonale e' "ha reso quanto previsto": sopra il campo verde, sotto il rosso.
    const x0 = m.l, x1 = m.l + pw, y0 = m.t, y1 = m.t + ph;
    const diag = cfg.diag ? `<path d="M${x0} ${y1}V${y0}H${x1}Z" class="lc-zona--su"/><path d="M${x0} ${y1}H${x1}V${y0}Z" class="lc-zona--giu"/><path d="M${x0} ${y1}L${x1} ${y0}" class="lc-mediana"/>
        <text x="${x0 + 12}" y="${y0 + 22}" class="lc-angolo">Ahead of projection</text><text x="${x1 - 12}" y="${y1 - 12}" text-anchor="end" class="lc-angolo">Behind projection</text>` : `<rect x="${x0}" y="${y0}" width="${pw}" height="${ph}" class="lc-zona"/>`;
    let colOf = () => 'var(--text-muted)';
    if (mc) {
        const sorted = P.map(p => p.c).filter(v => v != null).sort((a, b) => a - b);
        colOf = (v) => { if (v == null) return 'var(--text-muted)'; let q = _lcPctile(v, sorted); if (mc.low) q = 1 - q; return `hsl(${Math.round(q * 125)}, 62%, 47%)`; };
    }
    // Etichette selettive: il giocatore evidenziato + i più "estremi" sull'asse Y
    // (e, in modalità diagonale, i top/flop per scarto), mai un nome su ogni punto.
    const labelKeys = new Set();
    if (cfg.hiKey) labelKeys.add(cfg.hiKey);
    [...P].sort((a, b) => b.y - a.y).slice(0, 6).forEach(p => labelKeys.add(p.key));
    if (cfg.diag) {
        const byV = P.filter(p => p.vsProj != null).sort((a, b) => b.vsProj - a.vsProj);
        byV.slice(0, 4).forEach(p => labelKeys.add(p.key));
        byV.slice(-4).forEach(p => labelKeys.add(p.key));
    }
    // I casi piu' lontani dalla diagonale (o quello scelto) portano il volto e un filo fino alla previsione.
    const volti = new Set(cfg.diag ? (cfg.hiKey ? [cfg.hiKey] : [...labelKeys].filter(k => { const p = P.find(q => q.key === k), v = P.map(q => q.vsProj ?? 0).sort((a, b) => b - a), n = N ? 2 : 4; return p?.vsProj != null && (p.vsProj >= v[n - 1] || p.vsProj <= v[v.length - n]); })) : []);
    const FR = N ? 17 : 19;
    // due volti uno sull'altro non si leggono: resta quello con lo scarto maggiore
    const presi = [];
    for (const p of P.filter(q => volti.has(q.key)).sort((a, b) => Math.abs(b.vsProj) - Math.abs(a.vsProj))) {
        if (presi.some(q => Math.hypot(X(q.x) - X(p.x), Y(q.y) - Y(p.y)) < FR * 2 + 4)) volti.delete(p.key); else presi.push(p);
    }
    const segni = [], etich = [];
    const dots = [...P].sort((a, b) => volti.has(a.key) - volti.has(b.key)).map(p => {
        const isHi = cfg.hiKey && p.key === cfg.hiKey;
        const dim = cfg.iso && cfg.hiKey && !isHi;
        const su = (p.vsProj ?? 0) >= 0, volto = volti.has(p.key);
        const fill = cfg.diag ? (su ? 'var(--accent-green)' : 'var(--accent-red)') : isHi ? 'var(--accent-red)' : colOf(p.c);
        const r = volto ? FR : cfg.diag ? 4 + Math.min(4, Math.abs(p.vsProj ?? 0) / cfg.scala) : isHi ? 9 : 6;
        const op = dim ? 0.1 : (mc ? 0.92 : 0.82);
        const cx = X(p.x), cy = Y(p.y);
        if (!dim) {
            segni.push({ cx, cy, r });
            if (isHi || volto || labelKeys.has(p.key)) etich.push({ key: p.key, cx, cy, r, text: volto ? `${_cognome(p.name)} ${_lcSigned(p.vsProj)}` : _cognome(p.name), fs: volto || isHi ? 14 : 12, weight: volto || isHi ? 800 : 600, fill: volto || isHi ? 'var(--text-primary)' : 'var(--text-secondary)', forza: isHi });
        }
        const tip = `${p.name}\n${p.chi}\n${mx.label}: ${mx.fmt(p.x)}\n${my.label}: ${my.fmt(p.y)}${mc ? `\n${mc.label}: ${mc.fmt(p.c)}` : ''}`;
        if (volto) {
            const id = `lp-v${_nVolto++}`;
            return `<a href="#player/${_lpState.year}/${p.pos}/${encodeURIComponent(p.name)}" data-tip="${esc(tip)}"><line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${Y(p.x).toFixed(1)}" stroke="${fill}" stroke-width="2.5"/>
                <clipPath id="${id}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${FR}"/></clipPath><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${FR}" fill="var(--bg-tertiary)" stroke="${fill}" stroke-width="5"/>
                <image clip-path="url(#${id})" href="images/fallback-player.svg" data-nome="${esc(p.name)}" data-nfl="${esc(p.team || '')}" data-pos="${esc(p.pos)}" x="${(cx - FR * 1.45).toFixed(1)}" y="${(cy - FR * .95).toFixed(1)}" width="${(FR * 2.9).toFixed(1)}" height="${FR * 2}" preserveAspectRatio="xMidYMax meet"/></a>`;
        }
        return `<a href="#player/${_lpState.year}/${p.pos}/${encodeURIComponent(p.name)}" data-tip="${esc(tip)}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}" fill-opacity="${op}" stroke="#000" stroke-width="${isHi ? 2.5 : 0.7}"/></a>`;
    }).join('');
    // a priorita' gli estremi gia' scelti: l'ordine di labelKeys
    const ordineK = [...labelKeys];
    etich.sort((a, b) => ordineK.indexOf(a.key) - ordineK.indexOf(b.key));
    // le due scritte d'angolo occupano posto: i nomi non ci vanno sopra
    if (cfg.diag) for (let i = 0; i < 10; i++) segni.push({ cx: x0 + 18 + i * 14, cy: y0 + 17, r: 9 }, { cx: x1 - 18 - i * 14, cy: y1 - 17, r: 9 });
    const lbls = _etichette(etich, segni, { x0: m.l - 4, x1: W - 2, y0: m.t - 6, y1: m.t + ph + 4 });
    const axl = `<text x="${m.l}" y="18" text-anchor="start" font-size="13" font-weight="700" fill="var(--text-secondary)">↑ ${esc(my.label)}${my.low ? ' · better' : ''}</text><text x="${m.l + pw}" y="${H - 6}" text-anchor="end" font-size="13" font-weight="700" fill="var(--text-secondary)">${esc(mx.label)} ${mx.low ? '· better ' : ''}→</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lc-svg" role="img" aria-label="${esc(mx.label)} vs ${esc(my.label)}">${xTicks}${yTicks}${diag}${dots}${lbls}${axl}</svg>`;
}

/** Una classifica: il primo in foto col disegno della classifica, gli altri in riga. */
function _lpLeader(titolo, items, valFmt, soggetto) {
    if (!items.length) return '';
    const href = (it) => `#player/${_lpState.year}/${it.pos}/${encodeURIComponent(it.name)}`;
    const [primo, ...altri] = items;
    return `<div class="lp-lead">${fotoHTML(primo, titolo, valFmt(primo.v), href(primo), soggetto, _lpChi(primo))}${altri.map((it, i) => `
        <a class="lp-lead-row" href="${href(it)}">
            <span class="lp-lead-rank">${i + 2}</span>
            <span class="lp-lead-name"><b>${esc(it.name)}</b><small>${_lpChi(it)}</small></span>
            <span class="lp-lead-val">${valFmt(it.v)}</span>
        </a>`).join('')}</div>`;
}

/** Le tre classifiche di un ruolo: sopra le attese, sotto le attese, punti a partita. */
function lpClassifiche(rows) {
    const drafted = lpInGioco(rows), k = LP_MODI[_lpModo].c;
    const top = (v, k, n = 6) => v.slice(0, n).map(r => ({ ...r, v: r[k] }));
    return {
        breakout: top([...drafted].sort((a, b) => b[k] - a[k]), k),
        bust: top([...drafted].sort((a, b) => a[k] - b[k]), k),
        scorers: top(rows.filter(r => r.gp >= LP_MIN_GP && r.ppg != null).sort((a, b) => b.ppg - a.ppg), 'ppg'),
    };
}

function lpLeaderboards(rows) {
    const c = lpClassifiche(rows);
    return `<div class="lp-leads-grid">
        ${_lpLeader('Points per game', c.scorers, _lcF1, 'media')}
        ${_lpLeader('Furthest above projection', c.breakout, _lcSigned, 'sopra')}
        ${_lpLeader('Furthest below projection', c.bust, _lcSigned, 'sotto')}
    </div>`;
}

/** La frase del capitolo giocatori, per il ruolo scelto. */
function lpFrase(rows) {
    const chiusa = _lpState.year < currentNflSeason();
    const { breakout: [su], bust: [giu], scorers: [top] } = lpClassifiche(rows);
    if (su?.v > 0 && giu?.v < 0) { const f = _lpModo === 'tot' ? Math.round : _lcF1; return `${su.name} ${chiusa ? 'finished' : 'is'} ${f(su.v)} points${_lpModo === 'tot' ? '' : ' a game'} above projection, ${giu.name} ${f(-giu.v)} below.`; }
    return top ? `${top.name} ${chiusa ? 'led' : 'leads'} the way with ${_lcF1(top.v)} points a game.` : 'Not enough games played yet.';
}

/** Modulo completo dashboard giocatori. */
function leaguePlayersModule({ year, rows, inCorso }) {
    if (!rows.length) return '';
    _lpState = { rows, year, inCorso };
    const posBtns = LP_POS.map((p, i) => `<button type="button" class="an-avg-pill lp-pos-btn${i === 0 ? ' active' : ''}" data-pos="${p}" aria-pressed="${i === 0}">${p}</button>`).join('');
    const modoBtns = Object.entries(LP_MODI).map(([k, m]) => `<button type="button" class="an-avg-pill lp-modo-btn${k === _lpModo ? ' active' : ''}" data-modo="${k}" aria-pressed="${k === _lpModo}">${m.nome}</button>`).join('');
    const primi = rows.filter(r => r.pos === LP_POS[0]);
    return `
    <section class="nh-cap lc-module lp-module">
        ${testa('Players', lpFrase(primi), { id: 'lp', comandi: `<div class="lp-comandi"><div class="an-avg-toggle" role="group" aria-label="Position">${posBtns}</div><div class="an-avg-toggle" role="group" aria-label="Totals or averages">${modoBtns}</div></div>` })}
        <div id="lp-leads">${lpLeaderboards(primi)}</div>

        <div class="nh-grafico">
            <header><div><h3 id="lp-attese">${esc(lpFraseAttese(primi))}</h3><p id="lp-nota"></p></div>
                <label class="lc-field"><span>Highlight</span><select id="lp-player"></select></label></header>
            <div id="lp-hero" class="lc-chart-host"></div>
        </div>

    </section>`;
}

/** Ruolo, totale o media, giocatore evidenziato. */
function bindLeaguePlayers(container) {
    const rows = _lpState.rows || [];
    if (!rows.length) return;
    const heroHost = container.querySelector('#lp-hero'), leadsHost = container.querySelector('#lp-leads');
    const playerSel = container.querySelector('#lp-player');
    if (!heroHost) return;
    let pos = LP_POS[0];
    const heroSlot = _grafico(heroHost);
    const posRows = () => rows.filter(r => r.pos === pos);

    const fillPlayers = () => {
        const opts = ['<option value="">— none —</option>'].concat(
            posRows().sort((a, b) => (b.ppg ?? 0) - (a.ppg ?? 0)).map(r => `<option value="${esc(r.key)}">${esc(r.name)}</option>`));
        playerSel.innerHTML = opts.join('');
    };
    const drawHero = () => {
        const m = LP_MODI[_lpModo], scelto = playerSel.value || null;
        // nel totale entrano anche le sorprese che nessuno aveva previsto; nella media
        // sarebbero solo riserve viste in campo due volte
        const v = posRows().filter(r => r.key === scelto || lpInGioco([r]).length || (_lpModo === 'tot' && r.projPts != null && r.ptsLeague >= LP_MIN_ATTESA));
        heroSlot.innerHTML = _lpScatter(v, { xKey: m.x, yKey: m.y, cKey: m.c, scala: m.scala, diag: true, hiKey: scelto, iso: !!scelto });
        idrataVolti(heroSlot, _lpState.year);
        container.querySelector('#lp-attese').textContent = lpFraseAttese(posRows());
        container.querySelector('#lp-nota').textContent = `${m.nota}${_lpState.inCorso && _lpModo === 'tot' ? ' The projection counts only the weeks already played.' : ''} The bigger the dot, the wider the gap.`;
    };
    const frase = container.querySelector('#lp-frase');
    const drawLeads = () => { leadsHost.innerHTML = lpLeaderboards(posRows()); if (frase) frase.textContent = lpFrase(posRows()); idrataFoto(leadsHost, _lpState.year); };
    container.querySelectorAll('.lp-pos-btn').forEach(btn => btn.addEventListener('click', () => {
        pos = btn.dataset.pos;
        container.querySelectorAll('.lp-pos-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
        fillPlayers(); drawHero(); drawLeads();
    }));
    container.querySelectorAll('.lp-modo-btn').forEach(btn => btn.addEventListener('click', () => {
        _lpModo = btn.dataset.modo;
        container.querySelectorAll('.lp-modo-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
        drawHero(); drawLeads();
    }));
    playerSel.addEventListener('change', drawHero);

    fillPlayers(); drawHero(); idrataFoto(leadsHost, _lpState.year);
    _ridisegnaAlCambio(heroHost, drawHero);
}

/** Statistiche reali dei giocatori (join stats+proiezioni) della stagione scelta, o null. */
async function getPlayerSeasonForYear(year) {
    const inCorso = year === currentNflSeason();
    const [stats, proj, squadre] = await Promise.all([
        getSeasonStats(year).catch(() => null),
        getSeasonProjections(year).catch(() => null),
        inCorso ? getTeamStats(year).catch(() => null) : null,
    ]);
    if (!stats || ![...stats.values()].some(p => p.gp)) return null;
    const intera = year >= 2021 ? 17 : 16, gare = Object.fromEntries(Object.entries(squadre?.teams || {}).map(([k, t]) => [canonAbbr(k), t.games]));
    const rows = buildPlayerRows(stats, proj, { gareDi: (t) => gare[t], intera });
    return rows.length ? { year, rows, inCorso: inCorso && Object.values(gare).some(g => g < intera) } : null;
}

function render(section, year) {
    section.innerHTML = `
    <div class="section-inner">
        <div class="section-header">
            <h1 class="section-title">NFL Hub</h1>
            <p class="section-subtitle">Players since 2019, all 32 NFL teams</p>
        </div>
        <div class="nfl-year-menu" id="ps-year-menu" role="listbox" aria-label="Season" hidden></div>
        <!-- L'anno sta DENTRO la riga di ricerca: su mobile è la capsula a
             destra del campo, su desktop torna verticale nel margine sinistro
             (è position:fixed, quindi la posizione nel DOM non lo vincola). -->
        <div class="ps-search-wrap">
            <input type="search" id="ps-input" class="ps-search-input" placeholder="Search player or team..." autocomplete="off">
            <div class="section-header nfl-year-header ps-year-header">
                <button type="button" class="section-title nfl-year-title" id="ps-year-btn" aria-haspopup="listbox" aria-expanded="false" title="Change season"><span class="ps-year-val">${year}</span><span class="ps-year-caret" aria-hidden="true">▾</span></button>
            </div>
        </div>
        <div id="ps-results" class="ps-results"></div>
        <!-- Tutto cio' che lascia il posto ai risultati mentre si cerca. Tactics e
             Honors: si entra da qui (Tactics anche dalla pagina squadra NFL), il
             menu delle 32 squadre per division resta com'e'. -->
        <div id="ps-corpo">
            <div id="ps-scoreboard"></div>
            <div id="ps-rivalita"></div>
            ${PORTE}
            <div id="ps-corsa"></div>
            <div id="ps-divisions"></div>
            <div id="ps-league"><div class="loading-state"><div class="spinner"></div></div></div>
        </div>
    </div>`;
}

/**
 * Bottone anno grande + menu a tendina, stesso stile/meccanica della pagina
 * squadra NFL (`.nfl-year-header`/`.nfl-year-title`/`.nfl-year-menu`, classi
 * generiche non legate a quella pagina): verticale e fisso sul bordo sinistro
 * sotto la filigrana "PLAYERS" su desktop, pill in alto a destra su mobile.
 * Un click apre l'elenco delle stagioni, sceglierne una richiama `onChange(year)`.
 */
function bindYearPicker(section, initialYear, onChange) {
    const btn = section.querySelector('#ps-year-btn');
    const menu = section.querySelector('#ps-year-menu');
    if (!btn || !menu) return;
    const years = psYears();
    let current = initialYear;

    const buildMenu = () => {
        menu.innerHTML = [...years].reverse().map(y =>
            `<button type="button" role="option" data-year="${y}" aria-selected="${y === current}">${y}</button>`).join('');
    };
    const position = () => {
        const r = btn.getBoundingClientRect();
        menu.style.visibility = 'hidden';
        menu.hidden = false;
        const mw = menu.offsetWidth, mh = menu.offsetHeight;
        let left = r.left, top = r.bottom + 8;
        left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
        top = Math.max(8, Math.min(top, window.innerHeight - mh - 8));
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
        menu.style.visibility = '';
    };
    const open = () => {
        buildMenu();
        position();
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        btn.classList.add('is-open');   // freccetta girata, come la capsula del pick-row
        menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    };
    const close = () => {
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        btn.classList.remove('is-open');
    };
    const toggle = () => (menu.hidden ? open() : close());

    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    menu.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-year]');
        if (!opt) return;
        close();
        const y = +opt.dataset.year;
        if (y === current) return;
        current = y;
        (btn.querySelector('.ps-year-val') || btn).textContent = String(y);
        onChange(y);
    });
    document.addEventListener('click', (e) => {
        if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.hidden) close();
    });
    window.addEventListener('resize', () => { if (!menu.hidden) close(); });
}

// ─── Tabellone NFL della settimana (subito sotto la ricerca) ─────────────
// Le partite della giornata su due file, come lo scoreboard in cima a nfl.com:
// selettore settimana (regular season 1-18 + i 4 turni di playoff), punteggio/
// orario, record, rete TV e squadre in bye. Una gara già cominciata porta alla
// pagina della squadra di CASA, tab Schedule, con quella partita già aperta sul
// box score e sul play-by-play (route #nfl-team/{abbr}/{anno}/game/{eventId}).

const NFL_WEEKS = 18;

// Turni di post-season nell'endpoint ESPN (seasontype=3): la week 4 è il Pro
// Bowl, non un turno vero, e resta fuori. Verificato stabile su più stagioni
// (2019 e 2024): week 1 Wild Card, 2 Divisional, 3 Conference, 5 Super Bowl.
const POST_ROUNDS = [
    { week: 1, label: 'WC', full: 'Wild Card' },
    { week: 2, label: 'DIV', full: 'Divisional' },
    { week: 3, label: 'CONF', full: 'Conference' },
    { week: 5, label: 'SB', full: 'Super Bowl' },
];
// Sequenza piatta regular season + playoff, per i tasti ‹ › e i confini min/max.
const SB_STEPS = [
    ...Array.from({ length: NFL_WEEKS }, (_, i) => ({ seasonType: 2, week: i + 1 })),
    ...POST_ROUNDS.map(r => ({ seasonType: 3, week: r.week })),
];
const sbStepIdx = (sel) => SB_STEPS.findIndex(s => s.seasonType === sel.seasonType && s.week === sel.week);
const sbStepLabel = (sel) => sel.seasonType === 3
    ? (POST_ROUNDS.find(r => r.week === sel.week)?.full || 'Playoffs')
    : `Week ${sel.week}`;

/**
 * Colore di squadra leggibile sul fondo scuro, per il contorno al passaggio.
 * Navy e viola (BAL, CHI, DAL, NE…) su nero spariscono: se il primo colore è
 * troppo cupo si prova il secondo, e se anche quello lo è si schiarisce.
 */
function sbGlow(abbr) {
    const t = NFL_TEAMS[canonAbbr(abbr || '')];
    if (!t) return null;
    const lum = (hex) => {
        const n = parseInt(String(hex).replace('#', ''), 16);
        if (Number.isNaN(n)) return 0;
        const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ok = (hex) => hex && lum(hex) >= 0.08;
    if (ok(t.color)) return t.color;
    // il secondo colore solo se ha una tinta vera (non bianco/grigio chiarissimo)
    if (ok(t.color2) && lum(t.color2) < 0.7) return t.color2;
    return `color-mix(in srgb, ${t.color} 55%, #ffffff)`;
}
/* La strip si costruisce UNA volta sola e poi non si ritocca più l'HTML:
   rigenerarla a ogni cambio settimana azzerava `scrollLeft`, e la centratura
   partiva sempre dal bordo sinistro invece che dalla giornata precedente —
   era quello a far sembrare l'animazione sbagliata. Chi è la giornata scelta
   lo dice `sbSetWeek`, spostando la sola classe `.active`. */
function sbWeeksHtml() {
    const regPills = Array.from({ length: NFL_WEEKS }, (_, i) => i + 1).map(w =>
        `<button type="button" class="week-pill" data-sb-week="${w}" data-sb-stype="2">${w}</button>`).join('');
    // Stesso trattamento visivo (ambra/viola) dei pill "Playoffs"/"Super Bowl"
    // già usati per le settimane di playoff FANTASY (magazine.js) — qui però
    // sono i 4 turni veri della post-season NFL, non le settimane di lega.
    const postPills = POST_ROUNDS.map(r => {
        const cls = r.label === 'SB' ? 'sb-pill' : 'playoff-pill';
        return `<button type="button" class="week-pill ${cls}" data-sb-week="${r.week}" data-sb-stype="3" title="${esc(r.full)}">${r.label}</button>`;
    }).join('');
    return `
        <button type="button" class="ps-sb-arrow" data-sb-step="-1" aria-label="Previous">‹</button>
        <div class="ps-sb-pills">${regPills}<span class="ps-sb-sep" aria-hidden="true"></span>${postPills}</div>
        <button type="button" class="ps-sb-arrow" data-sb-step="1" aria-label="Next">›</button>`;
}

/**
 * Sfumature ai bordi: si accendono solo dal lato in cui si può ancora
 * scorrere. Si aggancia una volta sola, alla nascita della strip.
 */
function sbBindStrip(weeks) {
    const strip = weeks.querySelector('.ps-sb-pills');
    if (!strip) return;
    const edges = () => {
        const max = strip.scrollWidth - strip.clientWidth;
        strip.classList.toggle('at-start', strip.scrollLeft <= 1);
        strip.classList.toggle('at-end', strip.scrollLeft >= max - 1);
    };
    strip.addEventListener('scroll', edges, { passive: true });
    // ResizeObserver e non un listener su `window`: il tabellone si ricrea a
    // ogni cambio stagione, e un listener globale resterebbe appeso a una
    // strip ormai staccata dal documento. Così muore con lei.
    new ResizeObserver(edges).observe(strip);
    edges();
}

/**
 * Sposta la giornata scelta e porta la strip su di lei.
 * Su mobile la riga scorre (vedi css): la pill attiva va al CENTRO, ma senza
 * forzare oltre i capi — verso l'inizio e la fine la strip resta appoggiata al
 * bordo e a muoversi dentro la finestra è la giornata, non la lista. Con la
 * strip che sopravvive al cambio, lo scroll morbido parte da dov'era e
 * attraversa le giornate in mezzo: premere la freccia si vede.
 * Su desktop le pill vanno a capo, non c'è niente da scorrere e non succede nulla.
 */
function sbSetWeek(weeks, sel, smooth) {
    const strip = weeks.querySelector('.ps-sb-pills');
    if (!strip) return;
    const idx = sbStepIdx(sel);
    const prev = weeks.querySelector('[data-sb-step="-1"]');
    const next = weeks.querySelector('[data-sb-step="1"]');
    if (prev) prev.disabled = idx <= 0;
    if (next) next.disabled = idx >= SB_STEPS.length - 1;

    let active = null;
    strip.querySelectorAll('[data-sb-week]').forEach(pill => {
        const on = +pill.dataset.sbStype === sel.seasonType && +pill.dataset.sbWeek === sel.week;
        pill.classList.toggle('active', on);
        if (on) { pill.setAttribute('aria-current', 'true'); active = pill; }
        else pill.removeAttribute('aria-current');
    });
    if (!active) return;
    // Distanza pill→strip misurata sui rettangoli, non con `offsetLeft`: quello
    // è relativo al primo antenato POSIZIONATO, che qui non è la strip, e ci
    // infilava dentro la freccia ‹ e il padding del blocco (56px di sbilancio
    // verso sinistra). Con `scrollLeft` + delta il conto regge anche a
    // scorrimento in corso, quando i rettangoli sono a metà volo.
    const delta = active.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    const max = Math.max(strip.scrollWidth - strip.clientWidth, 0);
    const want = strip.scrollLeft + delta - (strip.clientWidth - active.offsetWidth) / 2;
    const left = Math.min(Math.max(want, 0), max);
    strip.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
}

function sbBodyHtml(data, year, giornata, playoff) {
    if (!data?.games?.length) return '';
    // nei playoff chi non gioca e' fuori, non a riposo
    const byeHtml = data.bye?.length && !playoff ? `
        <div class="ps-sb-bye"><span class="ps-sb-bye-label">Bye</span>${data.bye.map(a => `
            <a class="ps-sb-bye-team" href="#nfl-team/${esc(a)}">${logoNfl(a)}${esc(a)}</a>`).join('')}</div>` : '';
    // una partita da giocare si apre in Game Day, una cominciata sulla pagina squadra
    const apri = (g) => (g.state !== 'pre' && g.eventId ? `#nfl-team/${g.home.abbr}/${year}/game/${g.eventId}` : giornata);
    return `${partiteHTML(data.games, apri)}${byeHtml}`;
}

/** Monta il tabellone e lo tiene aggiornato al cambio settimana. */
async function initWeekScoreboard(container, year, isCurrent = () => true) {
    // Turno di default: la settimana live di regular season SOLO se la
    // stagione scelta è quella in corso davvero (ESPN); su una stagione
    // passata/futura si riparte dalla week 1. `getCurrentNflWeek()` è sempre
    // una settimana di regular season anche a playoff in corso (vedi lì).
    const now = await getCurrentNflWeek();
    if (!isCurrent()) return;
    let sel = (now && now.year === year) ? { seasonType: 2, week: now.week || 1 } : { seasonType: 2, week: 1 };

    container.innerHTML = `
    <section class="nh-cap ps-sb">
        ${testa(sbStepLabel(sel), '', { id: 'ps-sb', comandi: `<a class="nh-vai" id="ps-sb-full" href="${GAME_DAY}#nfl-games/${year}/${sel.seasonType}/${sel.week}">Every game ›</a>` })}
        <div class="ps-sb-weeks" id="ps-sb-weeks">${sbWeeksHtml()}</div>
        <div class="ps-sb-body" id="ps-sb-body"><div class="loading-state"><div class="spinner"></div></div></div>
    </section>`;

    const title = container.querySelector('#ps-sb-titolo');
    const frase = container.querySelector('#ps-sb-frase');
    // Il tasto porta alla pagina delle partite sulla giornata che si guarda.
    const full = container.querySelector('#ps-sb-full');
    const weeks = container.querySelector('#ps-sb-weeks');
    const body = container.querySelector('#ps-sb-body');
    sbBindStrip(weeks);
    let token = 0, painted = false;

    const paint = async (nextSel) => {
        const idx = Math.min(Math.max(sbStepIdx(nextSel), 0), SB_STEPS.length - 1);
        sel = SB_STEPS[idx];
        const mine = ++token;
        title.textContent = sbStepLabel(sel);
        // sulla giornata in corso il link e' quello "sempre attuale", senza settimana
        if (full) full.href = (now && now.year === year && sel.seasonType === 2 && sel.week === now.week)
            ? `${GAME_DAY}#nfl-games` : `${GAME_DAY}#nfl-games/${year}/${sel.seasonType}/${sel.week}`;
        sbSetWeek(weeks, sel, painted);   // al primo giro senza animazione: la strip nasce già centrata
        painted = true;
        body.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
        const data = await getWeekGames(year, sel.week, sel.seasonType).catch(() => null);
        if (mine !== token || !isCurrent()) return;  // l'utente ha già cambiato settimana/stagione
        // un nome solo per tutte: la partita in evidenza e la frase che la annuncia
        const clou = data?.games?.length ? partitaClou(data.games) : { g: null, frase: 'No scoreboard for this week.' };
        frase.textContent = clou.frase;
        body.innerHTML = sbBodyHtml(data, year, full?.getAttribute('href') || '', sel.seasonType === 3);
        rivalitaSettimana(document.getElementById('ps-rivalita'), data?.games, () => mine === token && isCurrent());
    };

    weeks.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-sb-week]');
        if (pill) return paint({ seasonType: +pill.dataset.sbStype, week: +pill.dataset.sbWeek });
        const arrow = e.target.closest('[data-sb-step]');
        if (arrow) paint(SB_STEPS[sbStepIdx(sel) + Number(arrow.dataset.sbStep)] || sel);
    });

    paint(sel);
}

// ─── Division standings e quadro playoff ─────────────────────────────────
// Le 8 division in blocchetti 2×2 (AFC a sinistra, NFC a destra, ognuna del
// colore della propria conference). Chi passerebbe ai playoff oggi lo dice il
// playoffSeed ESPN, che applica già i tiebreaker ufficiali: seed 1-4 sono le
// quattro vincitrici di division (qualificazione diretta), 5-7 le wild card,
// il seed 1 salta il primo turno. I codici x/y/z/* sono quelli di NFL.com e
// arrivano dallo stesso endpoint (campo `clincher`).

// Rosso AFC e blu NFC: il blu ufficiale (#013369) su fondo scuro non si legge,
// quindi si usa la variante chiara della stessa tinta.
const CONF_COLOR = { AFC: '#D50A0A', NFC: '#3D7DCA' };
let vistaClassifica = 'division'; // resta quella scelta anche cambiando stagione

function divisionsBlock({ year, value }, odds = null) {
    const semi = value.map(conf => ({ key: /american/i.test(conf.name || '') || conf.abbr === 'AFC' ? 'AFC' : 'NFC', entries: conf.entries }))
        .sort((a, b) => a.key.localeCompare(b.key));
    if (!semi.length) return '';
    const viste = [['division', 'Division'], ['conference', 'Conference']];
    const comandi = `<div class="an-avg-toggle" role="group" aria-label="Standings view">${viste.map(([k, l]) =>
        `<button type="button" class="an-avg-pill${k === vistaClassifica ? ' active' : ''}" data-vista="${k}" aria-pressed="${k === vistaClassifica}">${l}</button>`).join('')}</div>`;
    const quadro = (vista) => `<div class="ps-div-wrap" data-vista-di="${vista}" data-conf-on="${semi[0].key}"${vista === vistaClassifica ? '' : ' hidden'}>${semi.map(({ key, entries }) => `
        <div class="ps-div-conf" data-conf="${key}" style="--conf:${CONF_COLOR[key]}"><h4 class="ps-div-conf-title">${key}</h4>${classificaHTML(entries, key, year, odds, vista)}</div>`).join('')}</div>`;

    return `
    <section class="nh-cap">
        ${testa('Playoff picture', frasePlayoff(value, year, odds), { comandi })}
        ${semi.length > 1 ? `<div class="ps-div-switch" role="group" aria-label="Conference">${semi.map((c, i) => `
            <button type="button" class="ps-div-sw${i ? '' : ' is-on'}" data-conf-sw="${c.key}" aria-pressed="${!i}" style="--conf:${CONF_COLOR[c.key]}">${c.key}</button>`).join('')}
        </div>` : ''}
        ${viste.map(([k]) => quadro(k)).join('')}
        ${legendaClassifica(year)}
        <p class="pm-note">Seeds by ESPN, official tiebreakers. <b>x</b> clinched playoff, <b>y</b> clinched wild card, <b>z</b> clinched division, <b>*</b> clinched division and homefield advantage, <b>e</b> eliminated.${odds ? " Odds are the chance of making the playoffs, from ESPN's simulations of the remaining games." : ''}</p>
    </section>`;
}

/** Classifica NFL reale + power ranking FPI, sotto la ricerca. Fonte ESPN dal vivo.
 *  Le division vivono in un contenitore a parte (`divisions`): stanno subito
 *  sotto il tabellone, sopra i risultati di ricerca. */
async function loadLeaguePanel(container, divisions, year, isCurrent = () => true) {
    // La stagione è quella scelta nel selettore: niente più ripiego automatico
    // sull'anno precedente — se non c'è nulla (es. preseason 0-0) si mostra lo
    // stato vuoto della sezione, così il numero a schermo è sempre quello scelto.
    const isEmptyStandings = (v) => !v.length || v.every(c => c.entries.every(e => !e.wins && !e.losses));
    // I leader chiedono a ESPN un nome alla volta, una trentina di richieste: basta che
    // una resti appesa e tutto l'Hub aspettava 10 secondi. Si aggiungono quando arrivano.
    // ESPN ci mette la squadra di OGGI (Henry ai Ravens fra i leader 2019): per le
    // stagioni passate la si prende dalle rose di quell'anno.
    const leaderP = getLeagueLeaders(year).then(async cats => {
        if (year >= currentNflSeason()) return cats;
        const squadra = await squadreDellAnno(year);
        return cats.map(c => ({ ...c, rows: c.rows.map(r => ({ ...r, team: squadra(r.name, r.team) })) }));
    }).catch(() => null);
    const [standingsRaw, rankingsRaw, news, compare, players] = await Promise.all([
        getLeagueStandings(year).catch(() => null),
        getLeaguePowerRankings(year).catch(() => null),
        getNews(null, 10).catch(() => []),
        getLeagueStatsForYear(year).catch(() => null),
        getPlayerSeasonForYear(year).catch(() => null),
    ]);
    if (!isCurrent()) return; // l'utente ha già scelto un'altra stagione

    const standings = standingsRaw && !isEmptyStandings(standingsRaw) ? { year, value: standingsRaw } : null;
    const rankings = rankingsRaw?.length ? { year, value: rankingsRaw } : null;

    if (!standings && !rankings && !news?.length && !compare && !players) { container.innerHTML = ''; if (divisions) divisions.innerHTML = ''; return; }

    // FPI ESPN (dal power ranking già caricato) per la colonna FPI del confronto.
    const fpiByAbbr = {};
    for (const r of rankings?.value || []) if (r.abbr != null) fpiByAbbr[canonAbbr(r.abbr)] = r.fpi ?? null;
    const compareHtml = compare ? leagueCompareModule(compare, fpiByAbbr) : preseasonPowerRankingBlock(fpiByAbbr, year);
    const playersHtml = players ? leaguePlayersModule(players) : '';

    // Probabilità playoff FPI, solo finché la corsa è aperta: a stagione chiusa
    // sarebbero tutte 0 o 100 e la colonna ripeterebbe i codici di clinch.
    const odds = {};
    for (const r of rankings?.value || []) if (r.abbr != null && r.probPlayoffs != null) odds[canonAbbr(r.abbr)] = r.probPlayoffs;
    const raceOpen = Object.values(odds).some(p => p > 0.5 && p < 99.5);
    if (divisions) divisions.innerHTML = standings ? divisionsBlock(standings, raceOpen ? odds : null) : '';


    const newsHtml = news?.length ? `
        <section class="nh-cap">
            ${testa('News', 'Around the league, from ESPN.')}
            ${notizieHTML(news.slice(0, 10))}
        </section>` : '';

    container.innerHTML = `${playersHtml}${compareHtml}<div data-leader></div>${newsHtml}`;
    leaderP.then(tutti => {
        // se il nome del primo non e' arrivato la categoria salta: il secondo non e' il leader
        const primati = (tutti || []).filter(c => c.rows[0]?.rank === 1), posto = container.querySelector('[data-leader]');
        if (!isCurrent() || !posto || !primati.length) return;
        posto.outerHTML = `<section class="nh-cap">
            ${testa('League leaders', fraseLeader(primati, year < currentNflSeason()))}
            ${leaderHTML(primati)}
        </section>`;
    });
    bindLeaguePlayers(container);
    bindLeagueCompare(container);
    if (!container.dataset.prBound) { container.dataset.prBound = '1'; bindPowerRanking(container); }
}

export async function initPlayersSearch() {
    const section = document.getElementById('players');
    if (!section) return;
    const year = +CURRENT_SEASON;
    render(section, year);

    const input = section.querySelector('#ps-input');
    const results = section.querySelector('#ps-results');
    const corpo = section.querySelector('#ps-corpo');
    const league = section.querySelector('#ps-league');
    const scoreboard = section.querySelector('#ps-scoreboard');
    const divisions = section.querySelector('#ps-divisions');
    const corsa = section.querySelector('#ps-corsa');

    // Ridipinge tabellone + pannello lega per la stagione scelta. Un token
    // scarta le risposte di una richiesta superata da uno switch più recente
    // (stesso pattern del selettore anno sulla pagina squadra NFL).
    let paintToken = 0;
    const spinner = '<div class="loading-state"><div class="spinner"></div></div>';
    const paintYear = (y) => {
        const mine = ++paintToken;
        const isCurrent = () => mine === paintToken;
        if (scoreboard) initWeekScoreboard(scoreboard, y, isCurrent); // non blocca la ricerca
        // solo la stagione in corso, dal giorno dopo il Ringraziamento
        if (corsa) { corsa.innerHTML = ''; if (y === currentNflSeason()) montaGuida(corsa, isCurrent); }
        if (league) {
            league.innerHTML = spinner;
            if (divisions) divisions.innerHTML = '';
            loadLeaguePanel(league, divisions, y, isCurrent); // non blocca la ricerca
        }
    };
    paintYear(year);
    bindYearPicker(section, year, paintYear);
    divisions?.addEventListener('click', (e) => {
        const v = e.target.closest('[data-vista]');
        if (v) {
            vistaClassifica = v.dataset.vista;
            divisions.querySelectorAll('[data-vista]').forEach(x => { x.classList.toggle('active', x === v); x.setAttribute('aria-pressed', x === v); });
            divisions.querySelectorAll('[data-vista-di]').forEach(x => { x.hidden = x.dataset.vistaDi !== vistaClassifica; });
            return;
        }
        const b = e.target.closest('[data-conf-sw]');
        if (!b) return;
        divisions.querySelectorAll('.ps-div-wrap').forEach(w => { w.dataset.confOn = b.dataset.confSw; });
        divisions.querySelectorAll('[data-conf-sw]').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
    });

    const teamsGroup = (teams) => teams.length ? `<div class="ps-group"><h3 class="pp-cat-title">NFL Teams</h3>${teams.map(resultRow).join('')}</div>` : '';
    const playersGroup = (players) => players.length ? `<div class="ps-group"><h3 class="pp-cat-title">Players</h3>${players.map(resultRow).join('')}</div>` : '';

    input.addEventListener('input', async () => {
        const q = input.value.trim();
        // tutta la home lascia spazio ai risultati durante la ricerca
        corpo.hidden = q.length >= 2;
        if (q.length < 2) { results.innerHTML = q.length ? '<p class="pm-empty">Type at least 2 characters.</p>' : ''; return; }

        // Le squadre sono un lookup statico: si mostrano subito, senza aspettare
        // il fetch dell'indice giocatori (buildCareers legge tutte le stagioni da Firebase).
        const teams = teamResults(q);
        results.innerHTML = teamsGroup(teams) || '<p class="pm-empty">Searching players...</p>';

        const index = await buildPlayerIndex();
        if (input.value.trim() !== q) return; // l'utente ha già scritto altro
        const players = playerResults(q, index);

        if (!teams.length && !players.length) { results.innerHTML = '<p class="pm-empty">No results.</p>'; return; }
        results.innerHTML = `${teamsGroup(teams)}${playersGroup(players)}`;
    });
}
