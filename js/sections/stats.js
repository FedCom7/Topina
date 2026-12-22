import { fetchFantasyData, displayName, SEASONS, getSuperBowlMatchup, getSeasonConfig } from '../data.js?v=599';
import { TEAM_LOGOS, TEAM_KEYS, TEAM_PALETTE } from '../data/team-config.js?v=538';
import { TEAMS } from './team.js?v=928';
import { buildSeasonModel, pointsComparison, marketView,
    sottoTitolo, apriInfo, registraInfo, BASE_RUOLI, curvaMonotona } from './analysis.js?v=979';
import { getHonorsBundle, honorsSeasons } from '../data/honors.js?v=726';
import { recordGiocatori, fieldGoal, VALORI } from '../data/record-giocatori.js?v=1';
import { chiaveNome } from '../data/depth-usage.js?v=2';

let loaded = false;

// Player-record granularity toggle state (League Records section)
let recordMode = 'season'; // 'game' | 'season' | 'career'
// Milestones: quale gruppo di classifiche si guarda
let traguardo = 'gare';
let statsCache = null;
let recordsListenerBound = false;

// Andamento Giocatori: titolari-only vs tutti i giocatori
let playerViewMode = 'all'; // 'all' | 'starters'
let chartsListenerBound = false;
let chartMarkersCache = null;
// La stagione ancora in corso (meno giornate delle altre): nei grafici per
// stagione il suo tratto e' tratteggiato e il punto vuoto, o tutte le linee
// sembravano crollare nell'ultimo anno. Null a stagione chiusa.
let stagioneAperta = null;
// Le giornate che ha giocato e quelle che avra' alla fine: il rapporto porta i
// totali di oggi a fine stagione ("di questo passo"). Sulle stagioni chiuse,
// alla giornata 14 i punti di squadra cosi' previsti sbagliano in media del 2%;
// alla quarta del 7%.
let passoAperta = null;         // { fatte, totali }
// Weekly scores by position / by team. Il selettore e' SUO e non segue quello
// di "Player Trends" qui sopra: li' la domanda e' quanti punti produce la lega,
// qui com'e' fatta una settimana — e la panchina da sola ha senso solo nella
// seconda. Le tre basi si calcolano tutte in una passata e si tengono pronte:
// cambiare pillola non deve rileggere sette stagioni.
let roleDistMode = 'starters';  // 'all' | 'starters' | 'bench'
let byRoleCache = null;         // { base: { role: [pts, ...] } }
let byTeamCache = null;         // { base: { teamKey: [pts, ...] } }
// Punti dei titolari di un ruolo, anno per anno: un ruolo alla volta.
let ruoloAnni = 'QB';
let titolariAnniCache = null;   // { role: { stagione: [pts, ...] } }
const NOMI_RUOLO = { QB: 'quarterbacks', RB: 'running backs', WR: 'wide receivers', TE: 'tight ends', K: 'kickers', DEF: 'defenses' };

// Categorie di statistiche giocatore unificate su tre granularità (game/season/career)
const STAT_CATS = [
    { key: 'pts', label: 'Fantasy Points', extract: p => Number(p.fantasy_points) || 0, decimals: 1 },
    { key: 'passYds', label: 'Pass Yards', extract: p => Number(p.stats.pass_yds) || 0 },
    { key: 'passTd', label: 'Pass TDs', extract: p => Number(p.stats.pass_td) || 0 },
    { key: 'rushYds', label: 'Rush Yards', extract: p => Number(p.stats.rush_yds) || 0 },
    { key: 'rushTd', label: 'Rush TDs', extract: p => Number(p.stats.rush_td) || 0 },
    { key: 'recYds', label: 'Receiving Yards', extract: p => Number(p.stats.rec_yds) || 0 },
    { key: 'recTd', label: 'Receiving TDs', extract: p => Number(p.stats.rec_td) || 0 },
    { key: 'rec', label: 'Receptions', extract: VALORI.rec },
    { key: 'scrim', label: 'Scrimmage Yards', extract: VALORI.scrim },
    { key: 'td', label: 'Rushing + Receiving TDs', extract: VALORI.td },
    { key: 'totYds', label: 'Total Yards', extract: VALORI.totYds },
    { key: 'totTd', label: 'Total TDs', extract: VALORI.totTd },
    { key: 'qbRush', label: 'Rushing Yards by a QB', extract: VALORI.qbRush },
    { key: 'sacks', label: 'Sacks', extract: p => Number(p.stats.sack) || 0 },
    { key: 'defTo', label: 'Turnovers Forced', extract: p => (Number(p.stats.def_int) || 0) + (Number(p.stats.fum_rec) || 0) },
    { key: 'defTd', label: 'Defensive TDs', extract: p => Number(p.stats.def_td) || 0 },
    { key: 'patMade', label: 'Extra Points Made', extract: p => Number(p.stats.pat_made) || 0 },
    { key: 'fgMade', label: 'Field Goals Made', extract: fieldGoal },
    { key: 'fg50', label: '50+ Yard Field Goals', extract: p => Number(p.stats.fg_50_plus) || 0 },
    { key: 'passInt', label: 'Interceptions Thrown', extract: p => Number(p.stats.pass_int) || 0 },
];

/* ============================================================
   Le spiegazioni dei grafici — la "i" in alto a destra
   ============================================================

   Stesso riquadro di Analysis, e lo stesso codice: da li' arrivano
   `sottoTitolo` e `apriInfo`, qui ci sono solo i testi. Tre righe per grafico,
   sempre nello stesso ordine — cosa si guarda, su quali giocatori e' calcolato,
   con che regola. La terza e' quella che serve: "punti lasciati in panchina"
   non e' la somma dei panchinari, e senza dirlo il numero si legge come
   un'altra cosa. */
registraInfo({
    'st-punti-squadra': {
        cosa: 'What each team put on the board, season by season.',
        base: 'The scores that decided the games — starters only. Playoffs and Super Bowl included.',
        regola: 'The dashed vertical lines mark seasons where the number of weeks changed: a jump there is the calendar, not the team.',
    },
    'st-ppg': {
        cosa: 'What a single game was worth in each season — and how often each score actually came up.',
        base: 'Every game played by any team: the scores that decided them, so starters only. Playoffs included, unplayed weeks excluded.',
        regola: 'Scores are grouped in 10-point bands and the height of a stick is how many games landed in that band, on a scale shared by every row so a short season looks short. The red line is that season’s average. Unlike the totals above, nothing here grows just because a season had more weeks.',
    },
    'st-costanza': {
        cosa: 'How far a team swings from week to week.',
        base: 'Team scores — starters only, by definition. Every week of every season, playoffs included.',
        regola: 'Each dot is one week. The vertical line is the average, the band is ±1 standard deviation: a narrow band is a team you can count on, a wide one swings. Same reading as the two charts at the bottom of the page, which split the very same points by player instead.',
    },
    'st-draftata': {
        cosa: 'How much the draft alone was worth, year by year.',
        base: 'Draft picks only, starters and bench.',
        regola: 'The best lineup those picks could have fielded each week, counting their points wherever they played in the league: a pick who was dropped and scored for someone else is still draft value. Playoffs included.',
    },
    'st-innesti': {
        cosa: 'How much was rebuilt after the draft.',
        base: 'Players added during the season, not drafted.',
        regola: 'Only the points scored while they were on THIS roster: what a pickup did before arriving, or after being dropped, is not in the line.',
    },
    'st-panchina': {
        cosa: 'What the lineup calls cost, added up over a season.',
        base: 'Whole roster, but the number is about decisions.',
        regola: 'NOT the sum of what the bench scored. Each week we build the best lineup the roster could have fielded and subtract the one actually fielded. A bench player who scored less than the starter in his slot adds nothing. Playoffs included.',
    },
    'st-margine': {
        cosa: 'Whether a team wins narrowly or comfortably — and how it loses.',
        base: 'Every game played, playoffs included. Ties are left out.',
        regola: 'Each dot is one game: right of zero a win, left a loss, distance from zero the margin. The vertical mark is the average, the band is ±1 standard deviation.',
    },
    'st-produzione': {
        cosa: 'How many fantasy points the league produced in total, year by year.',
        base: 'Follows the All / Starters Only switch above.',
        regola: 'Every player on every roster, summed. A season with more weeks produces more points, so the dashed marks matter here too.',
    },
    'st-ruolo-anno': {
        cosa: 'How that production splits across QB, RB, WR, TE, K and DEF.',
        base: 'Follows the All / Starters Only switch above.',
        regola: 'The lines move with the scoring rules and with how many players of each position sit on rosters, not only with how good those players were.',
    },
    'st-per-ruolo': {
        cosa: 'What a single week looks like at each position: how much a QB usually scores, and how wildly it swings.',
        base: 'Follows the Show switch: every performance, starters only, or bench only.',
        regola: 'Each dot is one player in one week, all seasons together. The vertical line is the average, the band is ±1 standard deviation: a wide band is a boom-or-bust position, a tight one is reliable.',
    },
    'st-per-squadra': {
        cosa: 'The same weekly performances, split by the team the player was on that week instead of by position.',
        base: 'Follows the Show switch: every performance, starters only, or bench only.',
        regola: 'It measures what a roster produced per player-week, not who won: on "All" a deep bench lifts the average, on "Starters Only" it cannot. Comparing the two views is the point.',
    },
    'st-draft-pick': {
        cosa: 'What each pick number has actually been worth.',
        base: 'Every draft pick of every season, points scored for the team that made the pick.',
        regola: 'Above the gold line the pick beat what that slot usually returns, below it fell short. The line is the average across all years at that pick number.',
    },
});

export async function initStats() {
    if (loaded) return;
    loaded = true;

    const summary = document.getElementById('stats-summary');

    // Il cerchio deve restare LO STESSO nodo dall'inizio alla fine: ogni volta
    // che lo si ricrea l'animazione CSS riparte da zero e si vede scattare
    // all'indietro — prima capitava a ognuna delle otto stagioni. Si riusa
    // quello già in index.html e si cambia solo la scritta sotto.
    let etichetta = summary?.querySelector('.loading-state p') || null;
    if (summary && !etichetta) {
        summary.innerHTML = `<div class="loading-state"><div class="spinner"></div><p></p></div>`;
        etichetta = summary.querySelector('.loading-state p');
    }

    try {
        const allSeasons = {};
        for (const season of SEASONS) {
            if (etichetta) etichetta.textContent = `Loading ${season} data...`;
            try {
                const data = await fetchFantasyData(season);
                if (data) {
                    allSeasons[season] = data;
                } else {
                    console.warn(`No data for ${season}`);
                }
            } catch (err) {
                console.error(`Error fetching ${season}:`, err);
            }
        }

        const stats = calculateStats(allSeasons, await leggiRookie());
        statsCache = stats;
        renderStats(stats);
    } catch (e) {
        console.error("Stats Init Error:", e);
        if (summary) summary.innerHTML = `<div class="error-state" style="color:red; padding:20px;">Error loading stats: ${e.message}</div>`;
    }
}

/* Chi era rookie NFL e quando (scripts/build-rookies.mjs). Se il file manca
   resta fuori solo il gruppo Rookies. */
async function leggiRookie() {
    try {
        const r = await fetch('data/model/rookies.json');
        if (!r.ok) return null;
        const { players } = await r.json();
        return (nome, ruolo, anno) => !!players[`${chiaveNome(nome)}|${ruolo}`]?.includes(anno);
    } catch { return null; }
}

function calculateStats(allSeasons, rookie) {
    let totalGames = 0;
    let totalPoints = 0;

    /**
     * La stagione e' arrivata in fondo? Lo dice il Super Bowl: se quella
     * settimana ha una sfida con dei punti, si e' giocato tutto. Guardare
     * l'anno (`season === CURRENT_SEASON`) non basterebbe — a febbraio la
     * stagione in corso E' finita, e i suoi primati valgono.
     */
    const stagioneFinita = (data, season, config) => {
        const sb = data?.weeks?.[String(config.superBowlWeek)]?.matchups || [];
        return sb.some(m => (parseFloat(m?.team1?.score) || 0) > 0 || (parseFloat(m?.team2?.score) || 0) > 0);
    };

    // Global Records
    let highestScore = { value: 0, team: '', week: '', season: '' };
    let lowestScore = { value: 1000, team: '', week: '', season: '' };
    let largestMargin = { value: 0, winner: '', loser: '', week: '', season: '' };
    let mostPointsSeason = { value: 0, team: '', season: '' };
    let fewestPointsSeason = { value: 10000, team: '', season: '' };
    let smallestMargin = { value: 1000, winner: '', loser: '', week: '', season: '' };

    // Streaks
    let maxWinStreak = { value: 0, team: '', start: '', end: '' };
    let maxLossStreak = { value: 0, team: '', start: '', end: '' };

    // Ogni giocatore di ogni rosa, giornata per giornata: record-giocatori.js ne
    // ricava griglia, Top 5 e Milestones.
    const righeGiocatori = [];

    // Team aggregated stats
    const teamRecords = {}; // { name: { w, l, t, pf, pa, games } }
    const headToHead = {};  // { teamA: { teamB: { w, l, t } } }

    // Tracking current streaks during iteration
    const currentStreaks = {}; // { teamName: { type: 'W'|'L'|'T', count: 0 } }

    // Chart data (per-season trends, playoffs included)
    const chartTeamPoints = {};   // season -> { rawTeamName: pts }
    const chartPlayerTotals = {}; // season -> total fantasy points by all players (starters+bench)
    const chartPlayerTotalsStarters = {}; // season -> total fantasy points, solo titolari
    const chartRolePoints = {};   // season -> { role: pts }
    const chartRolePointsStarters = {}; // season -> { role: pts }, solo titolari
    const chartGiornate = {};     // season -> giornate effettivamente giocate (matchup presenti)

    const initTeam = (name) => {
        if (!teamRecords[name]) teamRecords[name] = { w: 0, l: 0, t: 0, pf: 0, pa: 0, games: 0, sbWins: 0, sbApps: 0, playoffWins: 0, playoffGames: 0, apW: 0, apL: 0 };
        if (!headToHead[name]) headToHead[name] = {};
        if (!currentStreaks[name]) currentStreaks[name] = { type: '', count: 0 };
    };

    const initH2H = (t1, t2) => {
        if (!headToHead[t1][t2]) headToHead[t1][t2] = { w: 0, l: 0, t: 0 };
        if (!headToHead[t2][t1]) headToHead[t2][t1] = { w: 0, l: 0, t: 0 };
    };

    // Helper to update highest/lowest score
    const checkHighLowScore = (team, score, week, season, highest, lowest) => {
        if (score > highest.value) highest.value = score, highest.team = team, highest.week = week, highest.season = season;
        if (score > 0 && score < lowest.value) lowest.value = score, lowest.team = team, lowest.week = week, lowest.season = season;
    };

    // Helper to update largest/smallest margin
    const checkMaxMargin = (winner, loser, scoreW, scoreL, week, season, largest, smallest) => {
        const margin = Math.abs(scoreW - scoreL);
        if (margin > largest.value) {
            largest.value = margin.toFixed(2);
            largest.winner = winner;
            largest.loser = loser;
            largest.week = week;
            largest.season = season;
        }
        if (margin < smallest.value && margin >= 0) {
            smallest.value = margin.toFixed(2);
            smallest.winner = winner;
            smallest.loser = loser;
            smallest.week = week;
            smallest.season = season;
        }
    };

    // Iterate seasons chronologically
    SEASONS.forEach(season => {
        const data = allSeasons[season];
        if (!data?.weeks) return;

        // Get config for this season (Playoff/SB weeks)
        const config = getSeasonConfig ? getSeasonConfig(season) : (season === '2021' ? { regularSeasonWeeks: 16, playoffWeek: 17, superBowlWeek: 18 } : { regularSeasonWeeks: 15, playoffWeek: 16, superBowlWeek: 17 });

        const seasonPoints = {}; // Track points for this season
        const chartSeasonTeamPts = {}; // team -> pts (tutte le settimane, playoff inclusi)
        const seasonRolePoints = {}; // role -> fantasy points (all players, playoff inclusi)
        const seasonRolePointsStarters = {}; // role -> fantasy points (solo titolari, playoff inclusi)
        let seasonPlayerTotal = 0;
        let seasonPlayerTotalStarters = 0;
        let playedWeeks = 0;

        // Identify the actual Super Bowl matchup for this season
        const sbMatchup = getSuperBowlMatchup(data, season);
        const sbTeams = new Set();
        if (sbMatchup && sbMatchup.team1 && sbMatchup.team2) {
            sbTeams.add(sbMatchup.team1.name);
            sbTeams.add(sbMatchup.team2.name);
        }

        // Sort weeks numerically
        const weeks = Object.keys(data.weeks).sort((a, b) => Number(a) - Number(b));

        weeks.forEach(weekNum => {
            const wNum = parseInt(weekNum);
            const weekData = data.weeks[weekNum];
            if (!weekData.matchups) return;
            // Solo giornate giocate: dopo ogni martedi' su Firebase c'e' gia' il
            // segnaposto della successiva, con i punteggi a zero.
            if (weekData.matchups.some(m => parseFloat(m.team1?.score) > 0 || parseFloat(m.team2?.score) > 0)) playedWeeks++;

            // Track who played this week
            const teamsPlayed = new Set();

            // All-play della giornata: il punteggio di ognuno contro quello di
            // TUTTI gli altri, non solo contro l'avversario di calendario. In
            // una lega a 4 il record vero è poca roba; così ogni giornata ne
            // vale tre. Solo regular season, come il record.
            if (wNum <= config.regularSeasonWeeks) {
                const puntiSettimana = [];
                weekData.matchups.forEach(m => {
                    if (!m.team1 || !m.team2) return;
                    const a = parseFloat(m.team1.score) || 0;
                    const c = parseFloat(m.team2.score) || 0;
                    /*
                     * Giornata non giocata: fuori anche da qui. Questo blocco
                     * gira PRIMA del ciclo dei risultati, quindi la guardia
                     * messa la' non lo copriva — ed era la fonte dei mezzi
                     * punti nel record all-play. Con tutti a zero ogni
                     * confronto e' un pari, e ognuno si prendeva +1,5 vinte e
                     * +1,5 perse contro i tre avversari.
                     */
                    if (a <= 0 && c <= 0) return;
                    puntiSettimana.push([m.team1.name, a]);
                    puntiSettimana.push([m.team2.name, c]);
                });
                for (const [nome, punti] of puntiSettimana) {
                    initTeam(nome);
                    let battuti = 0;
                    for (const [altro, suoi] of puntiSettimana) {
                        if (altro === nome) continue;
                        if (punti > suoi) battuti += 1;
                        else if (punti === suoi) battuti += 0.5;
                    }
                    teamRecords[nome].apW += battuti;
                    teamRecords[nome].apL += (puntiSettimana.length - 1) - battuti;
                }
            }

            weekData.matchups.forEach(m => {
                if (!m.team1 || !m.team2) return;

                const t1 = m.team1.name;
                const t2 = m.team2.name;
                const s1 = parseFloat(m.team1.score || 0);
                const s2 = parseFloat(m.team2.score || 0);

                // Initialize if new
                initTeam(t1);
                initTeam(t2);
                initH2H(t1, t2);

                /*
                 * Partita SENZA DATI: non e' successa, e non deve entrare in
                 * niente. Su Firebase il calendario c'e' per intero dal primo
                 * giorno, coi punteggi a zero, e uno 0-0 finiva nel ramo del
                 * pareggio: nel record all-time compariva un pareggio mai
                 * giocato, e la partita veniva contata fra quelle disputate
                 * falsando le medie a partita.
                 *
                 * Zero contro zero non e' un risultato possibile nel fantasy:
                 * e' il segnale che la giornata non c'e' ancora.
                 */
                if (s1 <= 0 && s2 <= 0) return;

                // Chart accumulation — tutte le settimane, playoff e SB inclusi
                chartSeasonTeamPts[t1] = (chartSeasonTeamPts[t1] || 0) + s1;
                chartSeasonTeamPts[t2] = (chartSeasonTeamPts[t2] || 0) + s2;
                for (const side of [m.team1, m.team2]) {
                    for (const [list, isStarter] of [[side.starters, true], [side.bench, false]]) {
                        for (const p of list || []) {
                            if (!p?.name) continue;
                            if (p.stats) righeGiocatori.push({ p, team: side.name, season: Number(season), week: wNum, titolare: isStarter, nostri: side === m.team1 ? s1 : s2, loro: side === m.team1 ? s2 : s1 });
                            const pPts = parseFloat(p.fantasy_points || 0);
                            seasonPlayerTotal += pPts;
                            if (isStarter) seasonPlayerTotalStarters += pPts;
                            const role = p.position_in_team || p.position;
                            if (role) {
                                seasonRolePoints[role] = (seasonRolePoints[role] || 0) + pPts;
                                if (isStarter) seasonRolePointsStarters[role] = (seasonRolePointsStarters[role] || 0) + pPts;
                            }
                        }
                    }
                }
                // === REGULAR SEASON Stats ===
                if (wNum <= config.regularSeasonWeeks) {
                    // Global totals
                    totalGames++;
                    totalPoints += (s1 + s2);

                    // Team Stats
                    teamRecords[t1].games++;
                    teamRecords[t2].games++;
                    teamRecords[t1].pf += s1;
                    teamRecords[t1].pa += s2;
                    teamRecords[t2].pf += s2;
                    teamRecords[t2].pa += s1;

                    // W/L/T & H2H & Streaks
                    if (s1 > s2) {
                        teamRecords[t1].w++;
                        teamRecords[t2].l++;
                        headToHead[t1][t2].w++;
                        headToHead[t2][t1].l++;

                        updateStreak(t1, 'W', currentStreaks, season, wNum);
                        updateStreak(t2, 'L', currentStreaks, season, wNum);

                        checkMaxMargin(t1, t2, s1, s2, wNum, season, largestMargin, smallestMargin);
                    } else if (s2 > s1) {
                        teamRecords[t2].w++;
                        teamRecords[t1].l++;
                        headToHead[t2][t1].w++;
                        headToHead[t1][t2].l++;

                        updateStreak(t2, 'W', currentStreaks, season, wNum);
                        updateStreak(t1, 'L', currentStreaks, season, wNum);

                        checkMaxMargin(t2, t1, s2, s1, wNum, season, largestMargin, smallestMargin);
                    } else {
                        teamRecords[t1].t++;
                        teamRecords[t2].t++;
                        headToHead[t1][t2].t++;
                        headToHead[t2][t1].t++;

                        updateStreak(t1, 'T', currentStreaks, season, wNum);
                        updateStreak(t2, 'T', currentStreaks, season, wNum);
                    }

                    // Season Points Tracking
                    if (!seasonPoints[t1]) seasonPoints[t1] = 0;
                    if (!seasonPoints[t2]) seasonPoints[t2] = 0;
                    seasonPoints[t1] += s1;
                    seasonPoints[t2] += s2;

                    // High/Low Score Checks
                    checkHighLowScore(t1, s1, wNum, season, highestScore, lowestScore);
                    checkHighLowScore(t2, s2, wNum, season, highestScore, lowestScore);

                    // Produzione di squadra, giocatore per giocatore — both rosters
                    [[t1, m.team1], [t2, m.team2]].forEach(([teamName, side]) => {
                        const allPlayers = [...(side.starters || []), ...(side.bench || [])];
                        allPlayers.forEach(p => {
                            if (!p?.name || !p.stats) return;
                            // All-time team TD + yardage totals (regular season only, matches PF/PA scope).
                            // Due conti in parallelo: tutta la rosa (i campi diretti, come
                            // sempre) e i soli titolari (`starters`), che sono quelli che
                            // hanno fatto punti per la squadra. La tendina di All-Time Teams
                            // sceglie quale mostrare.
                            const rec = teamRecords[teamName];
                            if (!rec.starters) rec.starters = {};
                            const titolare = (side.starters || []).includes(p);
                            const fg = fieldGoal(p);
                            const voce = {
                                rushTD: Number(p.stats.rush_td) || 0,
                                passTD: Number(p.stats.pass_td) || 0,
                                recTD: Number(p.stats.rec_td) || 0,
                                defTD: Number(p.stats.def_td) || 0,
                                rushYds: Number(p.stats.rush_yds) || 0,
                                passYds: Number(p.stats.pass_yds) || 0,
                                recYds: Number(p.stats.rec_yds) || 0,
                                // Calci: field goal piu' trasformazioni. `fg_made` arriva
                                // gia' pronto nei dati recenti; nello schema vecchio
                                // esistono solo le fasce, e vanno sommate.
                                fgXp: fg + (Number(p.stats.pat_made) || 0),
                            };
                            const posKey = p.position_in_team || p.position;
                            for (const dest of titolare ? [rec, rec.starters] : [rec]) {
                                for (const [k, v] of Object.entries(voce)) dest[k] = (dest[k] || 0) + v;
                                // Receiving-TD breakdown by position
                                if (!dest.recTDByPos) dest.recTDByPos = { WR: 0, RB: 0, TE: 0 };
                                if (posKey === 'WR' || posKey === 'RB' || posKey === 'TE') {
                                    dest.recTDByPos[posKey] += voce.recTD;
                                }
                            }

                        });
                    });
                }

                // === PLAYOFFS (Semi-Finals) ===
                if (wNum === config.playoffWeek) {
                    teamRecords[t1].playoffGames++;
                    teamRecords[t2].playoffGames++;
                    if (s1 > s2) teamRecords[t1].playoffWins++;
                    else if (s2 > s1) teamRecords[t2].playoffWins++;
                }

                // === SUPER BOWL ===
                if (wNum === config.superBowlWeek) {
                    // Only count if this is the confirmed SB matchup (Playoff Winners)
                    if (sbTeams.has(t1) && sbTeams.has(t2)) {
                        // Start SB Appearance (both played)
                        teamRecords[t1].sbApps++;
                        teamRecords[t2].sbApps++;
                        teamRecords[t1].playoffGames++;
                        teamRecords[t2].playoffGames++;

                        // Count Win
                        if (s1 > s2) {
                            teamRecords[t1].sbWins++;
                            teamRecords[t1].playoffWins++; // SB win is also a playoff win
                        } else if (s2 > s1) {
                            teamRecords[t2].sbWins++;
                            teamRecords[t2].playoffWins++; // SB win is also a playoff win
                        }
                    }
                }

                // Check Max Streaks (streaks can span across regular season/playoffs, so check after each game)
                checkMaxStreak(t1, currentStreaks[t1], maxWinStreak, maxLossStreak);
                checkMaxStreak(t2, currentStreaks[t2], maxWinStreak, maxLossStreak);
                if (s2 > highestScore.value) highestScore = { value: s2, team: t2, week: weekNum, season };

                if (s1 > 0 && s1 < lowestScore.value) lowestScore = { value: s1, team: t1, week: weekNum, season };
                if (s2 > 0 && s2 < lowestScore.value) lowestScore = { value: s2, team: t2, week: weekNum, season };

                // Margin
                const margin = Math.abs(s1 - s2);
                if (margin > largestMargin.value) {
                    largestMargin = {
                        value: margin.toFixed(2),
                        winner: s1 > s2 ? t1 : t2,
                        loser: s1 > s2 ? t2 : t1,
                        week: weekNum,
                        season
                    };
                }

                // Smallest Margin
                if (margin < smallestMargin.value && margin >= 0) {
                    smallestMargin = {
                        value: margin.toFixed(2),
                        winner: s1 > s2 ? t1 : t2,
                        loser: s1 > s2 ? t2 : t1,
                        week: weekNum,
                        season
                    };
                }
            });
        });

        // End of Season: Check Most/Fewest Points
        //
        // Solo stagioni FINITE. Una stagione in corso ha giocato due giornate
        // su diciassette: il suo totale e' per forza il piu' basso di sempre, e
        // "fewest points in a season" diventerebbe un primato automatico che
        // cambia squadra ogni settimana fino a dicembre. Vale anche per il
        // massimo, che per lo stesso motivo non puo' dire niente finche' la
        // stagione non e' completa.
        if (stagioneFinita(data, season, config)) {
            Object.entries(seasonPoints).forEach(([team, points]) => {
                if (points > mostPointsSeason.value) {
                    mostPointsSeason = { value: points.toFixed(2), team, season };
                }
                if (points < fewestPointsSeason.value && points > 0) {
                    fewestPointsSeason = { value: points.toFixed(2), team, season };
                }
            });
        }

        // End of Season: store chart trends (playoff inclusi)
        chartTeamPoints[season] = { ...chartSeasonTeamPts };
        chartPlayerTotals[season] = seasonPlayerTotal;
        chartPlayerTotalsStarters[season] = seasonPlayerTotalStarters;
        chartRolePoints[season] = seasonRolePoints;
        chartRolePointsStarters[season] = seasonRolePointsStarters;
        chartGiornate[season] = playedWeeks;
    });

    // La stagione in corso serve alle strisce, per dire quali sono ancora vive.
    const ultima = righeGiocatori.reduce((m, r) => (!m || r.season > m.season || (r.season === m.season && r.week > m.week) ? r : m), null);
    const aperta = ultima && ultima.week < getSeasonConfig(ultima.season).superBowlWeek
        ? { season: ultima.season, week: ultima.week } : null;
    const giocatori = recordGiocatori(righeGiocatori, STAT_CATS, aperta, rookie);
    const top5By = giocatori.top5;

    const allTd = (c) => c.rushTd + c.passTd + c.recTd + c.defTd;

    const top5 = {
        passYds: top5By({ key: 'passYds' }),
        rushYds: top5By({ key: 'rushYds' }),
        recYds: top5By({ key: 'recYds' }),
        passTd: top5By({ key: 'passTd' }),
        rushTd: top5By({ key: 'rushTd' }),
        recTd: top5By({ key: 'recTd' }),
        defTd: top5By({ key: 'defTd' }),
        totalTd: top5By({ valueFn: allTd }),

        // Tight end e kicker
        teRecYds: top5By({ key: 'recYds', pos: 'TE' }),
        teRecTd: top5By({ key: 'recTd', pos: 'TE' }),
        kFg: top5By({ key: 'fgMade', pos: 'K' }),
        kPat: top5By({ key: 'patMade', pos: 'K' }),

        // Punti fantasy di carriera, per ruolo
        ptsQB: top5By({ key: 'pts', pos: 'QB' }),
        ptsRB: top5By({ key: 'pts', pos: 'RB' }),
        ptsWR: top5By({ key: 'pts', pos: 'WR' }),
        ptsTE: top5By({ key: 'pts', pos: 'TE' }),
        ptsK: top5By({ key: 'pts', pos: 'K' }),
        ptsDEF: top5By({ key: 'pts', pos: 'DEF' }),
    };

    return {
        seasonsCount: Object.keys(allSeasons).length,
        totalGames,
        totalPoints: totalPoints.toFixed(2),
        recordLeaders: giocatori.leaders,
        traguardi: giocatori.traguardi,
        statCats: STAT_CATS,
        top5,
        highestScore,
        lowestScore,
        largestMargin,
        smallestMargin,
        mostPointsSeason,
        fewestPointsSeason,
        maxWinStreak,
        maxLossStreak,
        chartData: {
            teamPoints: chartTeamPoints,
            playerTotals: chartPlayerTotals,
            playerTotalsStarters: chartPlayerTotalsStarters,
            rolePoints: chartRolePoints,
            rolePointsStarters: chartRolePointsStarters,
            giornate: chartGiornate,
        },
        teamRecords,
        headToHead
    };
}

function updateStreak(team, result, currentStreaks, season, week) {
    if (currentStreaks[team].type === result) {
        currentStreaks[team].count++;
        currentStreaks[team].end = `W${week}, ${season}`;
    } else {
        currentStreaks[team].type = result;
        currentStreaks[team].count = 1;
        currentStreaks[team].start = `W${week}, ${season}`;
        currentStreaks[team].end = `W${week}, ${season}`;
    }
}

function checkMaxStreak(team, current, maxWin, maxLoss) {
    if (current.type === 'W' && current.count > maxWin.value) {
        maxWin.value = current.count;
        maxWin.team = team;
        maxWin.start = current.start;
        maxWin.end = current.end;
    }
    if (current.type === 'L' && current.count > maxLoss.value) {
        maxLoss.value = current.count;
        maxLoss.team = team;
        maxLoss.start = current.start;
        maxLoss.end = current.end;
    }
}

// Finds which team(s) hold the max and min of a stat key; ties are joined with " / "
function extremesBy(teamRecords, key) {
    const entries = Object.entries(teamRecords);
    if (!entries.length) return null;
    const values = entries.map(([, r]) => r[key] || 0);
    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);
    const holders = (v) => entries.filter(([, r]) => (r[key] || 0) === v).map(([name]) => displayName(name)).join(' / ');
    return {
        max: { value: maxVal, teams: holders(maxVal) },
        min: { value: minVal, teams: holders(minVal) }
    };
}

function renderStats(stats) {
    renderSummary(stats);
    renderRecords(stats);
    renderTeamPanels(stats);
    renderCharts(stats);
}

function renderSummary(stats) {
    const el = document.getElementById('stats-summary');
    if (!el) return;

    const avgPerTeam = (stats.totalPoints / (stats.totalGames * 2)).toFixed(1);
    const compactPoints = (stats.totalPoints / 1000).toFixed(1) + 'k';

    el.innerHTML = `
        ${summaryStat(stats.seasonsCount, 'Seasons', false, 0)}
        ${summaryStat(stats.totalGames, 'Total Games', false, 80)}
        ${summaryStat(compactPoints, 'Total Points', true, 160)}
        ${summaryStat(avgPerTeam, 'Avg Points / Team / Game', false, 240)}
    `;
}

function summaryStat(value, label, accent, delay) {
    return `
    <div class="summary-stat${accent ? ' summary-stat--accent' : ''}" style="animation-delay:${delay}ms">
        <div class="summary-stat-value">${value}</div>
        <div class="summary-stat-label">${label}</div>
    </div>`;
}

function renderRecords(stats) {
    const el = document.getElementById('records-block');
    if (!el) return;

    const h = stats.highestScore;
    const l = stats.lowestScore;
    const m = stats.largestMargin;
    const sm = stats.smallestMargin;
    const mp = stats.mostPointsSeason;
    const fp = stats.fewestPointsSeason;
    const ws = stats.maxWinStreak;
    const ls = stats.maxLossStreak;
    const titles = extremesBy(stats.teamRecords, 'sbWins');
    const wins = extremesBy(stats.teamRecords, 'w');

    const teamTiles = [
        recordTile(h.value, 'Highest Score', `${displayName(h.team)} — W${h.week}, ${h.season}`),
        recordTile(l.value, 'Lowest Score', `${displayName(l.team)} — W${l.week}, ${l.season}`),
        recordTile(m.value, 'Largest Margin', `${displayName(m.winner)} def. ${displayName(m.loser)} — W${m.week}, ${m.season}`),
        recordTile(sm.value, 'Smallest Margin', `${displayName(sm.winner)} def. ${displayName(sm.loser)} — W${sm.week}, ${sm.season}`),
        recordTile(parseFloat(mp.value).toLocaleString('en-US'), 'Most Points (Season)', `${displayName(mp.team)} — ${mp.season}`),
        recordTile(parseFloat(fp.value).toLocaleString('en-US'), 'Fewest Points (Season)', `${displayName(fp.team)} — ${fp.season}`),
        recordTile(ws.value, 'Longest Win Streak', `${displayName(ws.team)} — ${ws.start} → ${ws.end}`),
        recordTile(ls.value, 'Longest Loss Streak', `${displayName(ls.team)} — ${ls.start} → ${ls.end}`),
        titles ? recordTile(titles.max.value, 'Most Championships', titles.max.teams) : '',
        titles ? recordTile(titles.min.value, 'Fewest Championships', titles.min.teams) : '',
        wins ? recordTile(wins.max.value, 'Most Wins All-Time', wins.max.teams) : '',
        wins ? recordTile(wins.min.value, 'Fewest Wins All-Time', wins.min.teams) : ''
    ];

    const leaders = stats.recordLeaders[recordMode];
    const playerTiles = stats.statCats.map(cat => {
        const r = leaders[cat.key];
        if (!r.value) return '';
        const value = cat.decimals
            ? r.value.toLocaleString('en-US', { maximumFractionDigits: cat.decimals })
            : r.value.toLocaleString('en-US');
        const holder = recordMode === 'game'
            ? `${r.player} — ${displayName(r.team)}, W${r.week} ${r.season}`
            : recordMode === 'season'
                ? `${r.player} — ${displayName(r.team)}, ${r.season}`
                : `${r.player} — ${displayName(r.team)}`;
        return recordTile(value, `Most ${cat.label}`, holder + (r.altri ? ` <span class="record-tile-pari">+${r.altri} tied</span>` : ''));
    });

    el.innerHTML = `
        <h2 class="records-title">League Records</h2>
        <div class="record-tiles">${teamTiles.join('')}</div>

        <div class="st-records-divider"></div>

        <div class="an-avg-toggle st-record-mode-toggle">
            <button class="an-avg-pill st-record-mode-pill${recordMode === 'game' ? ' active' : ''}" data-record-mode="game">Per Game</button>
            <button class="an-avg-pill st-record-mode-pill${recordMode === 'season' ? ' active' : ''}" data-record-mode="season">Per Season</button>
            <button class="an-avg-pill st-record-mode-pill${recordMode === 'career' ? ' active' : ''}" data-record-mode="career">Per Career</button>
        </div>
        <div class="record-tiles">${playerTiles.join('')}</div>
        <p class="an-footnote st-base-nota">Player numbers count every week on a league roster, starters and bench, league playoffs and Super Bowl included.</p>

        <div id="st-tr">${traguardiHTML(stats.traguardi)}</div>

        <h2 class="records-title st-leader-title">Top 5 All-Time</h2>
        <h3 class="an-sub-title st-leader-sub">Career Fantasy Stats by Position</h3>
        <div class="st-leader-grid">
            ${leaderPanel('Passing Yards — QB', stats.top5.passYds)}
            ${leaderPanel('Rushing Yards — RB', stats.top5.rushYds)}
            ${leaderPanel('Receiving Yards — WR', stats.top5.recYds)}
            ${leaderPanel('Receiving Yards — TE', stats.top5.teRecYds)}
        </div>
        <div class="st-leader-grid">
            ${leaderPanel('Passing TDs', stats.top5.passTd)}
            ${leaderPanel('Rushing TDs', stats.top5.rushTd)}
            ${leaderPanel('Receiving TDs', stats.top5.recTd)}
            ${leaderPanel('Receiving TDs — TE', stats.top5.teRecTd)}
        </div>
        <div class="st-leader-grid">
            ${leaderPanel('Total TDs', stats.top5.totalTd)}
            ${leaderPanel('Defensive TDs', stats.top5.defTd)}
            ${leaderPanel('Field Goals — K', stats.top5.kFg)}
            ${leaderPanel('Extra Points — K', stats.top5.kPat)}
        </div>

        <h3 class="an-sub-title st-leader-sub">Career Fantasy Points by Position</h3>
        <div class="st-leader-grid st-leader-grid--3">
            ${leaderPanel('QB', stats.top5.ptsQB, 1)}
            ${leaderPanel('RB', stats.top5.ptsRB, 1)}
            ${leaderPanel('WR', stats.top5.ptsWR, 1)}
            ${leaderPanel('TE', stats.top5.ptsTE, 1)}
            ${leaderPanel('K', stats.top5.ptsK, 1)}
            ${leaderPanel('DEF', stats.top5.ptsDEF, 1)}
        </div>

        <h3 class="an-sub-title st-leader-sub">Most Decorated</h3>
        <div class="st-leader-grid st-leader-grid--3" id="st-albo">
            <div class="st-leader-panel"><div class="st-leader-panel-title">Loading…</div></div>
        </div>
    `;

    bindRecordModeToggle();
    // I riconoscimenti arrivano dopo: leggono tutte le stagioni una per una e
    // farebbero aspettare il resto della pagina, che e' gia' pronto.
    riempiAlbo();
}

/* I bundle degli honors si leggono UNA volta sola: li usano sia i pannelli dei
   premi sia il distintivo del Coach of the Year sulle card di squadra. */
let _albo = null;
const albo = () => (_albo ||= alboDoro());

/** Riempie i pannelli dei riconoscimenti quando i conti sono finiti. */
async function riempiAlbo() {
    const box = document.getElementById('st-albo');
    if (!box) return;
    let dati;
    try {
        dati = await albo();
    } catch (e) {
        console.warn('[stats] riconoscimenti non calcolabili:', e.message);
        return;
    }
    if (!document.body.contains(box)) return;   // la pagina e' cambiata nel frattempo
    box.innerHTML =
        leaderPanel('Rings', dati.anelli)
        + dati.premi.map(p => leaderPanel(p.titolo, p.righe)).join('')
        + leaderPanel('All-Pro — First Team', dati.primo)
        + leaderPanel('All-Pro selections', dati.allpro);
}

/* Milestones: i numeri che si leggono nelle grafiche americane (partite da
   100 yard, stagioni da 1.000, strisce di TD). Un gruppo alla volta: tutti
   insieme sarebbero trentasei classifiche in fila. */
const GRUPPI = [
    ['gare', 'Milestone Games'],
    ['stagioni', 'Milestone Seasons'],
    ['partita', 'Single Game'],
    ['stagione', 'Single Season'],
    ['strisce', 'Streaks'],
    ['veloci', 'Fastest To'],
    ['rookies', 'Rookies'],
    ['ruoli', 'By Position'],
    ['primi', 'League Firsts'],
    ['imprese', 'Rare Feats'],
    ['punti', 'Fantasy Points'],
];
const NOTE_GRUPPI = {
    punti: 'League scoring. Averages need 8 starts in a season, 30 in a career. Averages, 20/30/40-point games, streaks, share and wins count starts only; the points by game and season include the bench.',
    gare: 'How many times each player did it since 2019.',
    stagioni: 'How many seasons each player got there, and which ones. Only weeks on a league roster count, so NFL totals can be higher.',
    partita: 'The best single games since 2019.',
    stagione: 'The best single seasons since 2019, NFL weeks 1–17. Only weeks on a league roster count.',
    strisce: 'In a row: games on top, seasons below. Game streaks stay within one season; byes and missed games do not break them.',
    veloci: 'Fewest games to get there, counted from a player’s first game on a league roster since 2019.',
    rookies: 'First NFL season only.',
    ruoli: 'Tight ends, running backs as receivers, quarterbacks as runners.',
    primi: 'The first player to get there since the league began in 2019.',
    imprese: 'Every time it happened since 2019.',
};

function traguardiHTML(t) {
    const nomi = (l) => l.map(displayName).join(' / ');
    const sotto = (r) => {
        if (r.sotto) return r.sotto;
        if (r.da) return `${nomi(r.squadre)} · W${r.da}–W${r.a} ${r.season}${r.viva ? ' · active' : ''}`;
        if (r.week) return `${displayName(r.team)} · W${r.week} ${r.season}${r.panchina ? ' · bench' : ''}`;
        if (r.squadre) return `${nomi(r.squadre)} · ${r.season}`;
        return displayName(r.team);
    };
    const pannelli = (t[traguardo] || []).filter(g => g.righe.length);
    return `
        <h2 class="records-title st-leader-title">Milestones</h2>
        <div class="an-avg-toggle st-tr-toggle">
            ${GRUPPI.filter(([k]) => t[k]?.length).map(([k, nome]) => `<button class="an-avg-pill st-tr-pill${k === traguardo ? ' active' : ''}" data-traguardo="${k}">${nome}</button>`).join('')}
        </div>
        <div class="st-leader-grid st-tr-grid${pannelli.length === 3 ? ' st-leader-grid--3' : ''}">
            ${pannelli.map(g => leaderPanel(g.titolo, g.righe.map(r => ({ ...r, sotto: sotto(r) })), 0, g.elenco)).join('')}
        </div>
        <p class="an-footnote st-base-nota">${NOTE_GRUPPI[traguardo]}</p>`;
}

function recordTile(value, label, holder) {
    return `
    <div class="record-tile">
        <div class="record-tile-value">${value}</div>
        <div class="record-tile-label">${label}</div>
        ${holder ? `<div class="record-tile-holder">${holder}</div>` : ''}
    </div>`;
}

/**
 * Chi ha vinto piu' volte OGNI riconoscimento, premio per premio.
 *
 * Si contano SOLO le stagioni gia' assegnate, e le due famiglie hanno due
 * soglie diverse perche' nascono in momenti diversi: gli Honors si aprono la
 * vigilia del Super Bowl (`revealed`), l'All-Pro Team si sceglie alla fine
 * della regular season (`rsComplete`). Contare la stagione in corso vorrebbe
 * dire dare l'MVP a chi conduce dopo una giornata.
 *
 * L'elenco dei premi non e' scritto qui: si prende da quello che i bundle
 * contengono davvero, nell'ordine in cui `computeAwards` li mette. Cosi'
 * aggiungendo un premio la pagina lo mostra da sola, e non ne resta mai uno
 * indietro.
 */
async function alboDoro() {
    const anni = honorsSeasons();
    const bundle = await Promise.all(anni.map(y => getHonorsBundle(y).catch(() => null)));

    // premio -> chiave del vincitore -> { etichetta, squadra, volte }
    const perPremio = new Map();
    const ordine = [];
    const allpro = new Map();
    const coty = new Map();          // squadra -> quanti Coach of the Year
    const anelli = new Map();        // giocatore -> quanti Super Bowl vinti

    /*
     * Premi che in cinque posizioni non dicono niente e restano fuori:
     *  - OROY e Steal of the Draft si vincono UNA volta sola per definizione
     *    (rookie ci si e' una stagione, e una scelta di draft e' quella), quindi
     *    la classifica sarebbe una fila di "1" in ordine alfabetico;
     *  - COTY va in All-Time Teams accanto ai titoli, perche' e' di squadra.
     */
    const FUORI = new Set(['oroy', 'steal', 'coach']);

    const nomeSquadra = (k) => (k ? (TEAMS[k]?.name || k) : '');

    for (const b of bundle) {
        if (!b) continue;

        if (b.revealed) {
            for (const a of b.awards || []) {
                if (!a.winner) continue;
                if (!perPremio.has(a.id)) {
                    perPremio.set(a.id, new Map());
                    // `abbr` quando c'e' (MVP, DPOY...), altrimenti il nome
                    // esteso: i premi di ruolo non hanno una sigla.
                    ordine.push({ id: a.id, titolo: a.abbr || a.name });
                }
                // Il Coach of the Year si conta a parte: e' di una squadra, e
                // il suo posto e' fra i titoli, in All-Time Teams.
                if (a.kind === 'coach') {
                    const sq = nomeSquadra(a.winner.teamKey);
                    if (sq) coty.set(sq, (coty.get(sq) || 0) + 1);
                }
                /*
                 * Il Coach of the Year lo vince un MANAGER, non un giocatore:
                 * il suo vincitore porta `teamKey` e non `name`. Nella riga va
                 * quindi il nome della squadra, che qui e' il premiato.
                 */
                const nome = a.kind === 'coach'
                    ? nomeSquadra(a.winner.teamKey)
                    : a.winner.name;
                if (!nome) continue;
                const chiave = chiaveNome(nome);
                const tab = perPremio.get(a.id);
                if (!tab.has(chiave)) {
                    tab.set(chiave, {
                        player: nome,
                        team: a.kind === 'coach' ? '' : nomeSquadra(a.winner.teamKey),
                        value: 0,
                    });
                }
                tab.get(chiave).value += 1;
            }
        }

        if (b.rsComplete) {
            for (const [squadra, primo] of [[b.allPro?.first, true], [b.allPro?.second, false]]) {
                for (const voce of squadra || []) {
                    const g = voce.player;
                    if (!g?.name) continue;
                    if (!allpro.has(chiaveNome(g.name))) {
                        allpro.set(chiaveNome(g.name), {
                            player: g.name, team: nomeSquadra(g.teamKey), primo: 0, tutte: 0,
                        });
                    }
                    const v = allpro.get(chiaveNome(g.name));
                    if (!v.team) v.team = nomeSquadra(g.teamKey);
                    v.tutte += 1;
                    if (primo) v.primo += 1;
                }
            }
        }
    }

    /*
     * Gli anelli: chi era nella rosa che ha vinto il Super Bowl, stagione per
     * stagione. Si contano titolari E panchina, perche' l'anello lo prende
     * tutta la squadra, non solo chi e' sceso in campo quella domenica.
     *
     * La finale dev'essere stata giocata davvero: uno 0-0 e' il calendario che
     * esiste gia' su Firebase, non una partita.
     */
    const stagioni = await Promise.all(anni.map(y => fetchFantasyData(y).catch(() => null)));
    anni.forEach((y, k) => {
        const data = stagioni[k];
        if (!data) return;
        const sb = getSuperBowlMatchup(data, y);
        if (!sb?.team1 || !sb?.team2) return;
        const s1 = parseFloat(sb.team1.score) || 0;
        const s2 = parseFloat(sb.team2.score) || 0;
        if (s1 <= 0 && s2 <= 0) return;
        const vincitrice = s1 >= s2 ? sb.team1 : sb.team2;
        const squadra = displayName(vincitrice.name);
        for (const g of [...(vincitrice.starters || []), ...(vincitrice.bench || [])]) {
            if (!g?.name) continue;
            const k = chiaveNome(g.name);
            if (!anelli.has(k)) anelli.set(k, { player: g.name, team: squadra, value: 0 });
            anelli.get(k).value += 1;
        }
    });

    // A parita' di vittorie decide il nome: senza un criterio stabile l'ordine
    // cambiava a ogni caricamento.
    const cinque = (righe, campo = 'value') => righe
        .filter(r => r[campo] > 0)
        .sort((a, b) => b[campo] - a[campo] || a.player.localeCompare(b.player))
        .slice(0, 5)
        .map(r => ({ player: r.player, team: r.team, value: r[campo] }));

    return {
        anelli: cinque([...anelli.values()]),
        premi: ordine
            .filter(({ id }) => !FUORI.has(id))
            .map(({ id, titolo }) => ({ titolo, righe: cinque([...perPremio.get(id).values()]) })),
        coty,
        primo: cinque([...allpro.values()], 'primo'),
        allpro: cinque([...allpro.values()], 'tutte'),
    };
}

function leaderPanel(title, rows, decimals = 0, elenco = false) {   // elenco: righe alla pari, senza posizioni
    if (!rows.length) return `<div class="st-leader-panel"><div class="st-leader-panel-title">${title}</div></div>`;
    const fmtVal = (v) => v.toLocaleString('en-US', {
        minimumFractionDigits: decimals, maximumFractionDigits: decimals,
    });
    return `
    <div class="st-leader-panel">
        <div class="st-leader-panel-title">${title}</div>
        ${rows.map((r, i) => `
        <div class="st-leader-row${i === 0 && !elenco ? ' st-leader-row--top' : ''}">
            ${elenco ? '' : `<span class="st-leader-rank">${i + 1}</span>`}
            <span class="st-leader-name">${r.player}<span class="st-leader-team">${r.sotto || displayName(r.team)}</span></span>
            <span class="st-leader-value">${r.testo || fmtVal(r.value)}</span>
        </div>`).join('')}
    </div>`;
}

function bindRecordModeToggle() {
    if (recordsListenerBound) return;
    recordsListenerBound = true;
    const el = document.getElementById('records-block');
    if (!el) return;
    el.addEventListener('click', (e) => {
        const tr = e.target.closest('.st-tr-pill');
        if (tr && statsCache) {
            // Si rifa' solo questo blocco: la griglia sopra non si rianima.
            traguardo = tr.dataset.traguardo;
            const box = document.getElementById('st-tr');
            if (box) box.innerHTML = traguardiHTML(statsCache.traguardi);
            return;
        }
        const btn = e.target.closest('.st-record-mode-pill');
        if (!btn) return;
        recordMode = btn.dataset.recordMode;
        if (statsCache) renderRecords(statsCache);
    });
}

// Produzione di squadra in All-Time Teams: tutta la rosa o i soli titolari.
let teamProdMode = 'all';   // 'all' | 'starters'
let _statsPerPannelli = null;

function renderTeamPanels(stats) {
    const el = document.getElementById('teams-alltime-block');
    if (!el) return;
    _statsPerPannelli = stats;
    // TD, yard, FG+XP e ricezioni per ruolo: dalla rosa intera o dai soli
    // titolari. Record, punti, playoff e titoli sono di squadra e non cambiano.
    const prod = (r) => (teamProdMode === 'starters' ? (r.starters || {}) : r);

    const entries = Object.entries(stats.teamRecords)
        .sort(([, a], [, b]) => b.sbWins - a.sbWins || b.w - a.w);

    const maxTitles = entries.length ? entries[0][1].sbWins : 0;

    // Best-in-league value per ministat (used to gold-highlight the top team)
    const best = {
        pf: Math.max(...entries.map(([, r]) => r.pf)),
        pa: Math.min(...entries.map(([, r]) => r.pa)),
        playoffWins: Math.max(...entries.map(([, r]) => r.playoffWins || 0)),
        sbApps: Math.max(...entries.map(([, r]) => r.sbApps || 0)),
        sbWins: Math.max(...entries.map(([, r]) => r.sbWins || 0)),
        pct: Math.max(...entries.map(([, r]) => r.w / (r.w + r.l || 1))),
        apW: Math.max(...entries.map(([, r]) => r.apW || 0)),
        rushTD: Math.max(...entries.map(([, r]) => prod(r).rushTD || 0)),
        passTD: Math.max(...entries.map(([, r]) => prod(r).passTD || 0)),
        recTD: Math.max(...entries.map(([, r]) => prod(r).recTD || 0)),
        defTD: Math.max(...entries.map(([, r]) => prod(r).defTD || 0)),
        fgXp: Math.max(...entries.map(([, r]) => prod(r).fgXp || 0)),
        rushYds: Math.max(...entries.map(([, r]) => prod(r).rushYds || 0)),
        passYds: Math.max(...entries.map(([, r]) => prod(r).passYds || 0)),
        recYds: Math.max(...entries.map(([, r]) => prod(r).recYds || 0))
    };

    const panels = entries.map(([name, r], i) => {
        const disp = displayName(name);
        const logo = TEAM_LOGOS[disp] || 'images/nfl_logo.png';
        const winFrac = r.w / (r.w + r.l || 1);
        const pct = (winFrac * 100).toFixed(1);
        const isChamp = maxTitles > 0 && r.sbWins === maxTitles;

        const pills = Object.entries(stats.headToHead[name] || {})
            .filter(([, rec]) => rec.w + rec.l + rec.t > 0)
            .map(([opp, rec]) => {
                const mod = rec.w > rec.l ? ' h2h-pill--win' : rec.l > rec.w ? ' h2h-pill--loss' : '';
                const tie = rec.t > 0 ? `–${rec.t}` : '';
                return `<span class="h2h-pill${mod}">vs ${displayName(opp)} <b class="h2h-pill-w">${rec.w}</b>–<b class="h2h-pill-l">${rec.l}</b>${tie}</span>`;
            }).join('');

        return `
        <div class="team-alltime-panel${isChamp ? ' team-alltime-panel--champ' : ''}"
             data-squadra="${disp}" style="animation-delay:${i * 100}ms">
            <div class="team-alltime-header">
                <img class="team-alltime-logo" src="${logo}" alt="${disp}">
                <span class="team-alltime-name">${disp}</span>
                ${r.sbWins > 0 ? `<span class="team-alltime-titles">${r.sbWins}× Champion</span>` : ''}
            </div>
            <div class="team-alltime-hero">
                <span class="team-alltime-record${winFrac === best.pct ? ' stat-best' : ''}">${r.w}–${r.l}${r.t > 0 ? `–${r.t}` : ''}</span>
                <span class="team-alltime-pct">${pct}%</span>
                <span class="team-alltime-ap" title="Record giocando ogni giornata contro tutte le altre">
                    ${apRecord(r)}<small>all-play</small>
                </span>
            </div>
            <div class="team-alltime-hero-label">Regular Season Record</div>
            <div class="team-alltime-ministats">
                ${ministat(r.pf.toFixed(0), 'Points For', r.pf === best.pf)}
                ${ministat(r.pa.toFixed(0), 'Points Against', r.pa === best.pa)}
                ${ministat(`${r.playoffWins || 0}<small class="ministat-of">/${r.playoffGames || 0}</small>`,
        'Playoff Wins', (r.playoffWins || 0) === best.playoffWins && best.playoffWins > 0)}
                ${ministat(r.sbApps || 0, 'SB Apps', (r.sbApps || 0) === best.sbApps && best.sbApps > 0)}
                ${ministat(r.sbWins || 0, 'Titles', (r.sbWins || 0) === best.sbWins && best.sbWins > 0)}
            </div>
            <div class="team-alltime-ministats team-alltime-ministats--td">
                ${ministat(prod(r).rushTD || 0, 'Rush TDs', (prod(r).rushTD || 0) === best.rushTD && best.rushTD > 0)}
                ${ministat(prod(r).passTD || 0, 'Pass TDs', (prod(r).passTD || 0) === best.passTD && best.passTD > 0)}
                ${ministat(prod(r).recTD || 0, 'Rec TDs', (prod(r).recTD || 0) === best.recTD && best.recTD > 0)}
                ${ministat(prod(r).defTD || 0, 'Def TDs', (prod(r).defTD || 0) === best.defTD && best.defTD > 0)}
            </div>
            <div class="team-alltime-ministats team-alltime-ministats--td">
                ${ministat((prod(r).rushYds || 0).toLocaleString('en-US'), 'Rush Yds', (prod(r).rushYds || 0) === best.rushYds && best.rushYds > 0)}
                ${ministat((prod(r).passYds || 0).toLocaleString('en-US'), 'Pass Yds', (prod(r).passYds || 0) === best.passYds && best.passYds > 0)}
                ${ministat((prod(r).recYds || 0).toLocaleString('en-US'), 'Rec Yds', (prod(r).recYds || 0) === best.recYds && best.recYds > 0)}
                ${ministat((prod(r).fgXp || 0).toLocaleString('en-US'), 'FG + XP', (prod(r).fgXp || 0) === best.fgXp && best.fgXp > 0)}
            </div>
            ${recTdSplit(prod(r).recTDByPos)}
            <div class="team-h2h-row">${pills}</div>
        </div>`;
    }).join('');

    // Stesse pastiglie a sinistra di "Player Trends" piu' sotto, nella stessa
    // pagina: due scelte sole, e una tendina qui era l'unica diversa.
    el.innerHTML = `
        <h2 class="records-title">All-Time Teams</h2>
        <div class="an-avg-toggle st-player-mode-toggle">
            <button class="an-avg-pill${teamProdMode === 'all' ? ' active' : ''}" data-teams-prod="all">All</button>
            <button class="an-avg-pill${teamProdMode === 'starters' ? ' active' : ''}" data-teams-prod="starters">Starters Only</button>
        </div>
        <div class="team-alltime-grid">${panels}</div>
    `;
    el.querySelectorAll('[data-teams-prod]').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.teamsProd === teamProdMode) return;
        teamProdMode = b.dataset.teamsProd;
        renderTeamPanels(_statsPerPannelli);
    }));
    // Il distintivo del Coach of the Year arriva dopo: va letto dagli honors
    // di tutte le stagioni, e non deve far aspettare le card.
    riempiCoty(el);
}

/**
 * Il distintivo "N× Coach of the Year" accanto ai titoli, in giallo.
 *
 * Sta qui e non fra i premi dei giocatori perche' lo vince una SQUADRA: nella
 * classifica dei piu' premiati sarebbe stata una riga di un'altra gara, e
 * accanto ai titoli invece si legge insieme a quello che dice — quanto e'
 * stata brava la squadra, non un suo giocatore.
 */
async function riempiCoty(root) {
    let dati;
    try {
        dati = await albo();
    } catch (e) {
        console.warn('[stats] Coach of the Year non calcolabile:', e.message);
        return;
    }
    if (!dati?.coty?.size || !document.body.contains(root)) return;
    root.querySelectorAll('.team-alltime-panel').forEach(card => {
        const n = dati.coty.get(card.dataset.squadra);
        if (!n) return;
        const testa = card.querySelector('.team-alltime-header');
        if (!testa || testa.querySelector('.team-alltime-coty')) return;
        const span = document.createElement('span');
        span.className = 'team-alltime-coty';
        span.textContent = `${n}× COTY`;
        testa.appendChild(span);
    });
}

/**
 * Record all-play: quanto avrebbe fatto giocando ogni giornata contro tutti.
 * Sono conteggi, quindi niente decimali — a meno che un pareggio non abbia
 * lasciato un mezzo punto.
 */
function apRecord(r) {
    const n = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));
    return `${n(r.apW || 0)}–${n(r.apL || 0)}`;
}

function ministat(value, label, isBest) {
    return `
    <div class="ministat">
        <div class="ministat-value${isBest ? ' stat-best' : ''}">${value}</div>
        <div class="ministat-label">${label}</div>
    </div>`;
}

function recTdSplit(byPos) {
    const wr = byPos?.WR || 0;
    const rb = byPos?.RB || 0;
    const te = byPos?.TE || 0;
    const total = wr + rb + te;
    if (total === 0) return '';

    const wrPct = (wr / total) * 100;
    const rbPct = (rb / total) * 100;
    const tePct = (te / total) * 100;

    return `
    <div class="team-tdsplit">
        <div class="team-tdsplit-label">Receiving TDs by Position</div>
        <div class="team-tdsplit-bar">
            <span class="team-tdsplit-wr" style="width:${wrPct.toFixed(1)}%"></span>
            <span class="team-tdsplit-rb" style="width:${rbPct.toFixed(1)}%"></span>
            <span class="team-tdsplit-te" style="width:${tePct.toFixed(1)}%"></span>
        </div>
        <div class="team-tdsplit-legend">
            <span><i class="team-tdsplit-dot team-tdsplit-dot--wr"></i>WR ${wrPct.toFixed(0)}%</span>
            <span><i class="team-tdsplit-dot team-tdsplit-dot--rb"></i>RB ${rbPct.toFixed(0)}%</span>
            <span><i class="team-tdsplit-dot team-tdsplit-dot--te"></i>TE ${tePct.toFixed(0)}%</span>
        </div>
    </div>`;
}

/* ============================================================
   TRENDS — grafici per stagione (riusa le classi chart an-*)
   ============================================================ */

// Colori serie: identità team schiarite per il fondo nero (come in Analysis)
/* Stessa cosa di analysis.js: il colore leggibile su nero lo dà la palette
   (ruolo `bright`), non una copia locale. */
const CHART_COLORS_BY_KEY = Object.fromEntries(
    Object.entries(TEAM_PALETTE).map(([k, p]) => [k, p.bright]));
// Colori ruolo (6 serie: direct labels + legenda obbligatorie)
const ROLE_COLORS = { QB: '#f87171', RB: '#4f8cff', WR: '#22c55e', TE: '#f59e0b', K: '#a855f7', DEF: '#9ca3af' };

function teamChartColor(rawName) {
    const key = TEAM_KEYS[displayName(rawName)];
    return CHART_COLORS_BY_KEY[key] || '#888';
}

/** Colore e nome di una squadra dentro una risposta. */
const tmSt = (key) => `<span class="an-lead-tm" style="--tm:${CHART_COLORS_BY_KEY[key] || 'inherit'}">${TEAMS[key]?.name || key}</span>`;
const tmNome = (nome) => { const k = TEAM_KEYS[nome] || Object.keys(TEAMS).find(x => TEAMS[x].name === nome); return k ? tmSt(k) : nome; };
const poss = (nome) => `${tmNome(nome)}${String(nome).endsWith('s') ? '\u2019' : '\u2019s'}`;

/**
 * Titolo del blocco con sotto, in grande, quello che il grafico dice: la
 * stessa voce di Analysis (classe `.an-tv` sul contenitore). Senza risposta
 * resta il titolo di sempre.
 */
function titoloRisposta(id, testo, risposta) {
    if (!risposta) return sottoTitolo(id, testo);
    return sottoTitolo(id, testo, 'an-sub-title--q') + `<p class="an-lead">${risposta}</p>`;
}

/** Il punto piu' alto di un gruppo di serie, solo sulle stagioni chiuse. */
function piccoSerie(series, chiuse = true) {
    let best = null;
    for (const s of series) for (const v of s.values) {
        if (chiuse && v.x === stagioneAperta) continue;
        if (!best || v.y > best.y) best = { name: s.name, x: v.x, y: v.y };
    }
    return best;
}

/** Come si legge il tratto della stagione in corso, per la nota del primo grafico. */
function notaPasso() {
    if (!stagioneAperta) return '';
    const oggi = ` ${stagioneAperta} is still being played, so it has two ends: the dashed line stops at the points so far`;
    if (!passoAperta) return ` ${stagioneAperta} is still being played: its stretch is dashed and its dot hollow.`;
    const { fatte, totali } = passoAperta;
    return `${oggi} (${fatte} of ${totali} weeks), the dotted one at the total each would reach at the same average per week.`;
}

function legendOf(series) {
    return `
    <div class="an-chart-legend">
        ${series.map(s => `<span class="an-legend-item"><span class="an-legend-key" style="background:${s.color}"></span>${s.name}</span>`).join('')}
    </div>`;
}

// Grafici "Total Player Production" + "Player Production by Role" — reattivi al toggle Tutti/Solo Titolari
function renderPlayerProdCharts() {
    const el = document.getElementById('player-trend-charts');
    if (!el || !statsCache?.chartData || !chartMarkersCache) return;

    const { rolePoints, rolePointsStarters, playerTotals, playerTotalsStarters } = statsCache.chartData;
    const totals = playerViewMode === 'starters' ? playerTotalsStarters : playerTotals;
    const roleTotals = playerViewMode === 'starters' ? rolePointsStarters : rolePoints;
    const seasons = Object.keys(playerTotals).sort();

    const prodSeries = [{
        name: 'All Players',
        color: '#d4665e',
        values: seasons.map(s => ({ x: s, y: totals[s] || 0 })),
    }];

    const roles = Object.keys(ROLE_COLORS).filter(r => seasons.some(s => (roleTotals[s] || {})[r] > 0));
    const roleSeries = roles.map(role => ({
        name: role,
        color: ROLE_COLORS[role],
        values: seasons.map(s => ({ x: s, y: (roleTotals[s] || {})[role] || 0 })),
    }));

    const picco = piccoSerie(prodSeries);
    // in quante stagioni ogni ruolo e' stato il primo
    const primi = {};
    for (const s of seasons) {
        const top = roles.reduce((a, r) => (((roleTotals[s] || {})[r] || 0) > ((roleTotals[s] || {})[a] || 0) ? r : a), roles[0]);
        if (top) primi[top] = (primi[top] || 0) + 1;
    }
    const capo = Object.keys(primi).sort((a, b) => primi[b] - primi[a])[0];
    el.innerHTML = `
        ${titoloRisposta('st-produzione', 'Total Player Production by Season',
            picco ? `The league's players peaked in ${picco.x}: ${fmtN(picco.y)} points${playerViewMode === 'starters' ? ' as starters' : ''}.` : '')}
        <div class="an-chart st-trend-chart">${buildSeasonLineChart(prodSeries, chartMarkersCache)}<div class="an-chart-tooltip" hidden></div></div>
        <p class="an-footnote">Sum of every player's fantasy points across the whole league, season by season.</p>

        ${titoloRisposta('st-ruolo-anno', 'Player Production by Role',
            capo ? `${capo}s have outscored every other position in ${primi[capo]} of ${seasons.length} seasons.` : '')}
        ${legendOf(roleSeries)}
        <div class="an-chart st-trend-chart">${buildSeasonLineChart(roleSeries, chartMarkersCache)}<div class="an-chart-tooltip" hidden></div></div>
        <p class="an-footnote">${playerViewMode === 'starters' ? 'Starters only.' : 'Player production includes bench points.'}</p>
    `;
    el.querySelectorAll('.st-trend-chart').forEach(bindSeasonChart);
}

function bindPlayerViewToggle() {
    if (chartsListenerBound) return;
    chartsListenerBound = true;
    const el = document.getElementById('charts-block');
    if (!el) return;
    el.addEventListener('click', (e) => {
        // La "i" dei grafici: stesso riquadro di Analysis, da cui arriva.
        const info = e.target.closest('.an-info');
        if (info) { apriInfo(info); return; }

        // Base di "Weekly scores by position" e del suo gemello per squadra.
        const roleBtn = e.target.closest('.st-roledist-pill');
        if (roleBtn) {
            roleDistMode = roleBtn.dataset.stMode;
            renderRoleDistChart();
            return;
        }

        // Il ruolo del grafico dei titolari anno per anno.
        const ruoloBtn = e.target.closest('.st-ruolo-pill');
        if (ruoloBtn) {
            ruoloAnni = ruoloBtn.dataset.stRuolo;
            renderRuoloAnni();
            document.querySelector('.st-ruolo-pill.active')?.focus({ preventScroll: true });
            return;
        }

        const btn = e.target.closest('.st-player-mode-pill');
        if (!btn) return;
        playerViewMode = btn.dataset.playerMode;
        btn.parentElement.querySelectorAll('.st-player-mode-pill').forEach(b => b.classList.toggle('active', b === btn));
        renderPlayerProdCharts();
    });
}

/**
 * Come si e' giocata una settimana, guardata due volte: per ruolo e per
 * squadra.
 *
 * Gli stessi punti, divisi in due modi diversi — un QB contro un RB, e poi la
 * rosa di uno contro quella dell'altro. Il secondo taglio e' quello che il
 * grafico per ruolo non puo' dare: dice quanto produce ogni rosa per
 * giocatore-settimana, e confrontando "All" con "Starters Only" si vede chi ha
 * la panchina piena e chi no.
 *
 * Il selettore e' uno solo per tutt'e due: sono lo stesso dato e cambiarlo su
 * uno solo darebbe due grafici che raccontano settimane diverse.
 */
function renderRoleDistChart() {
    const roleDist = document.getElementById('charts-role-dist');
    if (!roleDist || !byRoleCache || !byTeamCache) return;
    const base = BASE_RUOLI[roleDistMode];
    const pillola = (modo, testo) =>
        `<button class="an-avg-pill st-roledist-pill${roleDistMode === modo ? ' active' : ''}" data-st-mode="${modo}">${testo}</button>`;

    const media = (a) => (a?.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const r1 = Object.keys(byRoleCache[roleDistMode]).sort((a, b) => media(byRoleCache[roleDistMode][b]) - media(byRoleCache[roleDistMode][a]))[0];
    const t1 = Object.keys(byTeamCache[roleDistMode]).sort((a, b) => media(byTeamCache[roleDistMode][b]) - media(byTeamCache[roleDistMode][a]))[0];
    roleDist.innerHTML = `
        ${titoloRisposta('st-per-ruolo', 'Weekly scores by position',
            r1 ? `${r1 === 'DEF' ? 'Defenses' : r1 + 's'} average the most, ${media(byRoleCache[roleDistMode][r1]).toFixed(1)} a week.` : '')}
        <div class="an-avg-toggle">
            <span class="an-avg-label">Show:</span>
            ${pillola('all', 'All')}${pillola('starters', 'Starters Only')}${pillola('bench', 'Bench Only')}
        </div>
        <div class="an-chart">${buildRoleDistribution(byRoleCache[roleDistMode])}</div>
        <p class="an-footnote">Each dot is a weekly performance (${base}, all seasons). The band is ±1 standard deviation around the average (vertical line).</p>

        ${titoloRisposta('st-per-squadra', 'Weekly scores by team',
            t1 ? `${poss(TEAMS[t1].name)} players average the most, ${media(byTeamCache[roleDistMode][t1]).toFixed(1)} a week.` : '')}
        <div class="an-chart">${buildTeamDistribution(byTeamCache[roleDistMode])}</div>
        <p class="an-footnote">The same weekly performances (${base}, all seasons), split by the team the player was on that week. It shows what a roster produced per player-week — not who won.</p>
    `;
}

/**
 * I titolari di un ruolo, una riga per stagione: lo stesso grafico di "Points
 * per Game by Season", con i punti di un giocatore al posto di quelli di una
 * squadra. Un ruolo alla volta, e la scala e' la sua: un kicker sulla scala di
 * un running back starebbe tutto nel primo quarto.
 */
function renderRuoloAnni() {
    const el = document.getElementById('charts-ruolo-anni');
    if (!el || !titolariAnniCache) return;
    const perAnno = titolariAnniCache[ruoloAnni] || {};
    const anni = Object.keys(perAnno).sort();
    if (!anni.length) { el.innerHTML = ''; return; }
    const media = (a) => perAnno[a].reduce((x, y) => x + y, 0) / perAnno[a].length;
    const top = anni.reduce((a, b) => (media(b) > media(a) ? b : a));
    const ora = anni[anni.length - 1];
    const nomi = NOMI_RUOLO[ruoloAnni];
    const risposta = top === stagioneAperta
        ? `${top} is the best year yet for starting ${nomi}: ${media(top).toFixed(1)} points a game so far.`
        : `${top} was the best year for starting ${nomi}: ${media(top).toFixed(1)} points a game${
        top === ora ? '' : `, against ${media(ora).toFixed(1)} in ${ora}${ora === stagioneAperta ? ' so far' : ''}`}.`;
    el.innerHTML = `
        ${titoloRisposta('st-ruolo-anni', 'Starter points by position, year by year', risposta)}
        <div class="an-avg-toggle">
            <span class="an-avg-label">Position:</span>
            ${Object.keys(NOMI_RUOLO).filter(r => titolariAnniCache[r]).map(r =>
                `<button class="an-avg-pill st-ruolo-pill${r === ruoloAnni ? ' active' : ''}" style="--ruolo:${ROLE_COLORS[r]}" data-st-ruolo="${r}" aria-pressed="${r === ruoloAnni}">${r}</button>`).join('')}
        </div>
        ${buildPpgRidge(anni, perAnno, {
            bin: ruoloAnni === 'K' ? 1 : 2,
            unita: ['start', 'starts'],
            // la media in chiaro: rossa, sulle barre dei QB non si vedeva
            colore: ROLE_COLORS[ruoloAnni],
            coloreMedia: 'var(--text-primary)',
            nota: (bin) => `One row per season, points along the bottom. Each stick is a ${bin}-point band and its height is how many
                times one of the league's starting ${nomi} finished in it: all four teams, playoffs included. The vertical line is
                that season's average.${ruoloAnni === 'RB' || ruoloAnni === 'WR' ? ' Players started in the flex spot count too.' : ''}`,
        })}`;
}

function renderCharts(stats) {
    const el = document.getElementById('charts-block');
    if (!el || !stats.chartData) return;
    el.classList.add('an-tv');   // la voce di Analysis: titoli in chiaro, risposte, note dritte

    const { teamPoints, giornate } = stats.chartData;
    const seasons = Object.keys(teamPoints).sort();
    if (seasons.length < 2) { el.innerHTML = ''; return; }

    const ultima = seasons[seasons.length - 1];
    const fine = getSeasonConfig(ultima).superBowlWeek;
    stagioneAperta = (giornate[ultima] || 0) < fine ? ultima : null;
    passoAperta = stagioneAperta && giornate[ultima] ? { fatte: giornate[ultima], totali: fine } : null;

    // Marker verticali dove cambia il numero di giornate giocate (playoff
    // inclusi). Quella in corso conta per le giornate che avra', o il grafico
    // annunciava "-3 weeks" solo perche' non e' finita.
    const markers = [];
    for (let i = 1; i < seasons.length; i++) {
        const prev = giornate[seasons[i - 1]] || 0;
        const cur = seasons[i] === stagioneAperta ? fine : giornate[seasons[i]] || 0;
        const diff = cur - prev;
        if (diff !== 0) {
            markers.push({
                x: seasons[i],
                label: `${diff > 0 ? '+' : '−'}${Math.abs(diff)} ${STRETTO ? 'wk' : `week${Math.abs(diff) === 1 ? '' : 's'}`}`,
            });
        }
    }
    chartMarkersCache = markers;

    // 1) Punti totali per team nelle stagioni
    const teamNames = [...new Set(seasons.flatMap(s => Object.keys(teamPoints[s])))];
    const teamSeries = teamNames.map(raw => ({
        name: displayName(raw),
        color: teamChartColor(raw),
        values: seasons.filter(s => teamPoints[s][raw] !== undefined)
            .map(s => ({ x: s, y: teamPoints[s][raw] })),
    })).filter(s => s.values.length > 0);

    el.innerHTML = `
        <h2 class="records-title">Trends</h2>

        <h2 class="st-part st-part--prima">Team Trends</h2>
        <p class="st-block-desc">The 4 teams' scores season by season: how they perform on the field, how consistent their scoring is, and how their management choices (draft, market, bench) hold up over time.</p>

        ${titoloRisposta('st-punti-squadra', 'Team Points by Season', (() => {
            const p = piccoSerie(teamSeries);
            return p ? `The record season: ${poss(p.name)} ${p.x}, ${fmtN(p.y)} points.` : '';
        })())}
        ${legendOf(teamSeries)}
        <div class="an-chart st-trend-chart">${buildSeasonLineChart(teamSeries, markers)}<div class="an-chart-tooltip" hidden></div></div>
        <p class="an-footnote">Playoffs and Super Bowl included. Dashed lines mark seasons where the number of weeks changed.${notaPasso()}</p>

        <div id="charts-team-rest">
            <div class="loading-state"><div class="spinner"></div><p>Loading...</p></div>
        </div>

        <h2 class="st-part">Player Trends</h2>
        <p class="st-block-desc">How many points the league's players produce overall each year, and how they split across positions (QB, RB, WR, TE, K, DEF).</p>

        <div class="an-avg-toggle st-player-mode-toggle">
            <button class="an-avg-pill st-player-mode-pill${playerViewMode === 'all' ? ' active' : ''}" data-player-mode="all">All</button>
            <button class="an-avg-pill st-player-mode-pill${playerViewMode === 'starters' ? ' active' : ''}" data-player-mode="starters">Starters Only</button>
        </div>
        <div id="player-trend-charts"></div>

        <div id="charts-role-dist">
            <div class="loading-state"><div class="spinner"></div><p>Caricamento...</p></div>
        </div>

        <div id="charts-ruolo-anni"></div>

        <div id="charts-draft-section">
            <div class="loading-state"><div class="spinner"></div><p>Caricamento...</p></div>
        </div>
    `;

    el.querySelectorAll('.st-trend-chart').forEach(bindSeasonChart);
    renderPlayerProdCharts();
    bindPlayerViewToggle();

    // Grafici che richiedono il modello di Analysis (draft + roster per settimana)
    renderAdvancedCharts(markers).catch(e => {
        console.error('Advanced charts error:', e);
        const teamRest = document.getElementById('charts-team-rest');
        if (teamRest) teamRest.innerHTML = '';
        const roleDist = document.getElementById('charts-role-dist');
        if (roleDist) roleDist.innerHTML = '';
        const draftSection = document.getElementById('charts-draft-section');
        if (draftSection) draftSection.innerHTML = '';
    });
}

/* ---------- Grafici avanzati (draftata / innesti / panchina / costanza) ---------- */

async function renderAdvancedCharts(markers) {
    const teamRest = document.getElementById('charts-team-rest');
    const roleDist = document.getElementById('charts-role-dist');
    const draftSection = document.getElementById('charts-draft-section');
    if (!teamRest && !roleDist && !draftSection) return;

    // Costruisce (o recupera dalla cache) il modello Analysis per ogni stagione
    const models = {};
    for (const year of SEASONS) {
        try {
            const m = await buildSeasonModel(year);
            if (m) models[year] = m;
        } catch (e) { /* stagione senza dati: skip */ }
    }
    const seasons = Object.keys(models).sort();
    if (seasons.length < 2) {
        if (teamRest) teamRest.innerHTML = '';
        if (roleDist) roleDist.innerHTML = '';
        if (draftSection) draftSection.innerHTML = '';
        return;
    }

    const teamKeys = Object.keys(TEAMS); // capi, lasers, oscurus, sommo

    // Serie multi-team su una metrica (fn(model, teamKey) -> valore o null)
    const buildTeamMetric = (metricFn) => teamKeys.map(key => ({
        name: TEAMS[key].name,
        color: CHART_COLORS_BY_KEY[key] || '#888',
        values: seasons
            .map(s => ({ x: s, y: metricFn(models[s], key) }))
            .filter(v => v.y !== null && v.y !== undefined),
    })).filter(s => s.values.length > 0);

    // 1) Punti squadra draftata
    // Playoff compresi, come le classifiche di Analysis da cui vengono.
    const draftedSeries = buildTeamMetric((m, k) => {
        const c = pointsComparison(m, k);
        return c.drafted === null ? null : c.drafted + (c.po?.drafted || 0);
    });

    // 2) Punti dagli innesti (somma punti "qui" degli acquisti in-season)
    const pickupSeries = buildTeamMetric((m, k) => {
        const { additions } = marketView(m, k);
        return additions.reduce((s, a) => s + a.agg.pts, 0);
    });

    // 3) Punti lasciati in panchina (ottimale − reale)
    const benchSeries = buildTeamMetric((m, k) => {
        const c = pointsComparison(m, k);
        return c.benchLost + (c.po?.benchLost || 0);
    });

    // 4) Costanza: ogni punteggio di squadra di ogni settimana, cosi' com'e'.
    //    La media, la banda e la nuvola le disegna il dot plot condiviso — la
    //    stessa lettura dei due grafici in fondo alla pagina, che sono la
    //    stessa cosa vista per giocatore invece che per squadra.
    const punteggiSquadra = {};   // { squadra: [punteggi] } — tutte le stagioni
    const perStagione = {};       // { stagione: [punteggi] } — tutte le squadre
    for (const s of seasons) {
        for (const key of teamKeys) {
            for (const tw of Object.values(models[s].teamWeeks[key] || {})) {
                if (!(tw.score > 0)) continue;   // le settimane non giocate non sono partite
                (punteggiSquadra[key] ||= []).push(tw.score);
                (perStagione[s] ||= []).push(tw.score);
            }
        }
    }

    // 5) Draft: Value per Pick su tutte le stagioni insieme, con la media per numero di pick
    const draftPoints = [];
    for (const year of seasons) {
        const m = models[year];
        for (const key of teamKeys) {
            const raw = Object.keys(m.draft?.teams || {}).find(r => rawKeyMatches(m, r, key));
            if (!raw) continue;
            for (const pick of m.draft.teams[raw] || []) {
                const rec = m.players.get(pick.name);
                let pts = 0;
                if (rec) for (const w of Object.values(rec.weeks)) if (w.teamKey === key) pts += w.pts;
                draftPoints.push({ year, pick: pick.pick, name: pick.name, position: pick.position, teamName: TEAMS[key].name, color: CHART_COLORS_BY_KEY[key] || '#888', pts });
            }
        }
    }

    // 6) Come si e' giocata una settimana, tutte le stagioni insieme: gli stessi
    //    punti divisi per ruolo e per squadra, nelle tre basi del selettore.
    //    Una passata sola su sette stagioni: cambiare pillola ridisegna e basta.
    const vuoto = () => ({ all: {}, starters: {}, bench: {} });
    const byRole = vuoto();
    const byTeam = vuoto();
    const titolariAnni = {};
    for (const s of seasons) {
        for (const rec of models[s].players.values()) {
            const role = rec.position;
            if (!ROLE_COLORS[role]) continue;
            for (const w of Object.values(rec.weeks)) {
                const base = w.started ? 'starters' : 'bench';
                if (w.started) ((titolariAnni[role] ||= {})[s] ||= []).push(w.pts);
                (byRole.all[role] ||= []).push(w.pts);
                (byRole[base][role] ||= []).push(w.pts);
                // La squadra e' quella che lo aveva QUELLA settimana: un
                // giocatore passato di mano conta di qua e poi di la'.
                if (!TEAMS[w.teamKey]) continue;
                (byTeam.all[w.teamKey] ||= []).push(w.pts);
                (byTeam[base][w.teamKey] ||= []).push(w.pts);
            }
        }
    }
    byRoleCache = byRole;
    byTeamCache = byTeam;
    titolariAnniCache = titolariAnni;

    // 7) Margine di vittoria/sconfitta per team (media + varianza), da tutti i matchup
    const teamMarginStats = {}; // key -> { wins: [margini], losses: [margini] }
    for (const year of seasons) {
        let data;
        try { data = await fetchFantasyData(year); } catch (e) { continue; }
        if (!data?.weeks) continue;
        for (const wkData of Object.values(data.weeks)) {
            for (const m of wkData.matchups || []) {
                if (!m.team1 || !m.team2) continue;
                const s1 = parseFloat(m.team1.score || 0);
                const s2 = parseFloat(m.team2.score || 0);
                if (s1 === 0 && s2 === 0) continue;
                if (s1 === s2) continue; // pareggio: nessun vincitore/perdente
                const margin = Math.abs(s1 - s2);
                const winnerRaw = s1 > s2 ? m.team1.name : m.team2.name;
                const loserRaw = s1 > s2 ? m.team2.name : m.team1.name;
                const wKey = TEAM_KEYS[displayName(winnerRaw)];
                const lKey = TEAM_KEYS[displayName(loserRaw)];
                if (wKey) (teamMarginStats[wKey] ||= { wins: [], losses: [] }).wins.push(margin);
                if (lKey) (teamMarginStats[lKey] ||= { wins: [], losses: [] }).losses.push(margin);
            }
        }
    }

    const mediaDi = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const sdDi = (a) => { const m = mediaDi(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
    const anniPpg = seasons.filter(s => (perStagione[s] || []).length);
    const ppgHi = anniPpg.reduce((a, s) => (mediaDi(perStagione[s]) > mediaDi(perStagione[a]) ? s : a), anniPpg[0]);
    const ppgLo = anniPpg.reduce((a, s) => (mediaDi(perStagione[s]) < mediaDi(perStagione[a]) ? s : a), anniPpg[0]);
    const kCost = Object.keys(punteggiSquadra);
    const cTop = kCost.reduce((a, k) => (mediaDi(punteggiSquadra[k]) > mediaDi(punteggiSquadra[a]) ? k : a), kCost[0]);
    const cFermo = kCost.reduce((a, k) => (sdDi(punteggiSquadra[k]) < sdDi(punteggiSquadra[a]) ? k : a), kCost[0]);
    const pDraft = piccoSerie(draftedSeries), pPick = piccoSerie(pickupSeries), pBench = piccoSerie(benchSeries, false);
    const kMarg = Object.keys(teamMarginStats).filter(k => teamMarginStats[k].wins.length);
    const mBig = kMarg.reduce((a, k) => (meanStd(teamMarginStats[k].wins).mean > meanStd(teamMarginStats[a].wins).mean ? k : a), kMarg[0]);
    if (teamRest) {
        teamRest.innerHTML = `
            ${titoloRisposta('st-ppg', 'Points per Game by Season',
                ppgHi ? `${ppgHi} was the highest-scoring season, ${mediaDi(perStagione[ppgHi]).toFixed(1)} a game; ${ppgLo} the lowest, ${mediaDi(perStagione[ppgLo]).toFixed(1)}.` : '')}
            ${buildPpgRidge(seasons, perStagione)}

            ${titoloRisposta('st-costanza', 'Scoring Consistency (all seasons)',
                cTop ? (cTop === cFermo ? `${tmSt(cTop)} score the most and swing the least: ${mediaDi(punteggiSquadra[cTop]).toFixed(1)} a week.`
                    : `${tmSt(cTop)} score the most, ${mediaDi(punteggiSquadra[cTop]).toFixed(1)} a week; ${tmSt(cFermo)} are the steadiest.`) : '')}
            <div class="an-chart">${buildTeamDistribution(punteggiSquadra)}</div>
            <p class="an-footnote">Each dot is one week's score, all seasons and playoffs included. The vertical line is the average, the band is ±1 standard deviation: a narrow band is a team you can count on, a wide one swings.</p>

            ${titoloRisposta('st-draftata', 'Drafted Team Points by Season',
                pDraft ? `The best draft class ever: ${poss(pDraft.name)} ${pDraft.x}, ${fmtN(pDraft.y)} points.` : '')}
            ${legendOf(draftedSeries)}
            <div class="an-chart st-trend-chart">${buildSeasonLineChart(draftedSeries, markers)}<div class="an-chart-tooltip" hidden></div></div>
            <p class="an-footnote">The best lineup each team could have fielded every week with its draft picks alone, counting their points wherever they played in the league. Playoffs included.</p>

            ${titoloRisposta('st-innesti', 'In-Season Pickup Points by Season',
                pPick ? `The best market season: ${tmNome(pPick.name)} in ${pPick.x}, ${fmtN(pPick.y)} points from pickups.` : '')}
            ${legendOf(pickupSeries)}
            <div class="an-chart st-trend-chart">${buildSeasonLineChart(pickupSeries, markers)}<div class="an-chart-tooltip" hidden></div></div>
            <p class="an-footnote">Points scored on this roster by players added off the waiver wire during the season, not from the draft.</p>

            ${titoloRisposta('st-panchina', 'Points Left on the Bench by Season',
                pBench ? `${tmNome(pBench.name)} left the most on the bench: ${fmtN(pBench.y)} in ${pBench.x}${pBench.x === stagioneAperta ? ', with the season still going' : ''}.` : '')}
            ${legendOf(benchSeries)}
            <div class="an-chart st-trend-chart">${buildSeasonLineChart(benchSeries, markers)}<div class="an-chart-tooltip" hidden></div></div>
            <p class="an-footnote">Optimal lineup points minus what was actually started, added up across the season, playoffs included.</p>

            ${titoloRisposta('st-margine', 'Margin: Wins vs Losses',
                mBig ? `When ${tmSt(mBig)} win, they win big: by ${fmtN(meanStd(teamMarginStats[mBig].wins).mean, 1)} on average.` : '')}
            <div class="an-chart">${buildMarginDotPlot(teamMarginStats)}</div>
            <p class="an-footnote">Each dot is a game: to the right (+) wins, to the left (−) losses, distance from 0 = margin. The vertical mark is the average, the band is ±1 standard deviation.</p>
        `;
        teamRest.querySelectorAll('.st-trend-chart').forEach(bindSeasonChart);
    }

    if (roleDist) renderRoleDistChart();
    renderRuoloAnni();

    if (draftSection) {
        draftSection.innerHTML = `
            <h2 class="st-part">Draft Trends</h2>
            <p class="st-block-desc">The value of every draft pick across all seasons: where the steals and busts land relative to the league average for that pick number.</p>

            ${titoloRisposta('st-draft-pick', 'Draft: Value per Pick (All Years)', (() => {
                const b = draftPoints.reduce((a, p) => (!a || p.pts > a.pts ? p : a), null);
                return b ? `The best pick ever: ${b.name}, #${b.pick} in ${b.year}, ${fmtN(b.pts)} points for ${tmNome(b.teamName)}.` : '';
            })())}
            <div class="an-chart-legend">
                <span class="an-legend-item"><span class="an-legend-key" style="background:#f5d576"></span>Average per pick</span>
            </div>
            <div class="an-chart" id="draft-scatter-all">${buildDraftScatterAll(draftPoints)}<div class="an-chart-tooltip" hidden></div></div>
            <p class="an-footnote">Each dot is a player drafted in a season, positioned by pick number and points scored for the team. The gold line is the average points for each pick number across all years.</p>
        `;
        const scatterAll = draftSection.querySelector('#draft-scatter-all');
        if (scatterAll) bindDraftScatterAll(scatterAll);
    }
}

// Confronta la chiave raw del draft con la chiave team (stessa logica di teamKeyFromRaw in analysis.js)
function rawKeyMatches(model, raw, teamKey) {
    return TEAM_KEYS[displayName(raw)] === teamKey;
}

/* ---------- Istogrammi per stagione: la distribuzione dei punti a partita ---------- */

/**
 * Quante volte e' uscito ciascun punteggio, stagione per stagione.
 *
 * Una corsia per anno, i punti sull'orizzontale e l'altezza dell'asta uguale a
 * quante partite sono finite in quella fascia. Non dice chi ha segnato: dice
 * com'e' fatta una giornata in quell'anno — se i punteggi si stringono attorno
 * alla media o si sparpagliano, e dove sta il grosso.
 *
 * Sta accanto a "Team Points by Season" perche' quello e' un TOTALE, e un
 * totale dipende da quante giornate ha avuto la stagione: il grafico sopra ha
 * le righe tratteggiate apposta per avvisare che un gradino puo' essere il
 * calendario. Qui l'unita' e' la partita, e il calendario sparisce.
 *
 * La scala verticale e' UNA per tutte le corsie: con una scala per riga, una
 * stagione con poche partite avrebbe aste alte quanto quelle di un anno intero
 * e sembrerebbe altrettanto fitta.
 */
// Sul telefono i grafici si disegnano su una tela piu' stretta: a 800 di
// larghezza e scalati a 360px le scritte venivano da cinque pixel. Si decide
// al caricamento del modulo, come per i grafici di Analysis.
const STRETTO = typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches;
const nomeCorto = (n) => (STRETTO && n.length > 9 ? n.split(' ')[0] : n);
const PPG = { w: STRETTO ? 460 : 800, l: 46, r: 14, t: 16, b: 30, lane: 58, bin: 10 };

/** `opts`: colore delle aste e coloreMedia, bin = larghezza delle fasce, unita = [singolare, plurale] di cio' che si conta, nota(bin) = testo sotto. */
function buildPpgRidge(seasons, perStagione, opts = {}) {
    const bin = opts.bin || PPG.bin;
    const [una, tante] = opts.unita || ['game', 'games'];
    const colMedia = opts.coloreMedia || 'var(--accent-red, #e05a4f)';
    const anni = seasons.filter(s => (perStagione[s] || []).length);
    if (!anni.length) return '';

    const tutti = anni.flatMap(s => perStagione[s]);
    // Sotto zero ci vanno solo le difese (e qualche QB): l'asse scende di una
    // fascia intera, cosi' lo zero resta il bordo fra due aste.
    const xTicks = chartNiceTicks(0, Math.max(...tutti));
    const xMax = xTicks[xTicks.length - 1];
    const xMin = Math.min(0, Math.floor(Math.min(...tutti) / bin) * bin);

    // Fasce da 10 punti: e' la grana con cui un punteggio si legge davvero
    // ("sui 130"). Punto per punto le aste sarebbero alte 1 e senza forma.
    const nBin = Math.ceil((xMax - xMin) / bin);
    const conteggi = {};
    for (const a of anni) {
        const c = new Array(nBin).fill(0);
        for (const v of perStagione[a]) c[Math.min(Math.floor((v - xMin) / bin), nBin - 1)]++;
        conteggi[a] = c;
    }
    const maxConta = Math.max(...anni.flatMap(a => conteggi[a]), 1);

    const plotW = PPG.w - PPG.l - PPG.r;
    const h = PPG.t + PPG.b + anni.length * PPG.lane;
    const x = v => PPG.l + ((v - xMin) / (xMax - xMin)) * plotW;
    const largaBin = (bin / (xMax - xMin)) * plotW;

    const griglia = xTicks.map(v => `
        <line x1="${x(v).toFixed(1)}" y1="${PPG.t}" x2="${x(v).toFixed(1)}" y2="${PPG.t + anni.length * PPG.lane}" class="an-gridline"/>
        <text x="${x(v).toFixed(1)}" y="${h - 8}" class="an-tick" text-anchor="middle">${Math.round(v)}</text>`).join('');

    const corsie = anni.map((anno, ri) => {
        const base = PPG.t + (ri + 1) * PPG.lane - 8;
        // Le aste si fermano al 60% della corsia: sopra ci va il numero della
        // media, e piu' alte di cosi' quel numero finiva dentro la riga
        // dell'anno precedente.
        const altMax = PPG.lane * 0.6;
        const punti = perStagione[anno];
        const media = punti.reduce((a, b) => a + b, 0) / punti.length;

        const aste = conteggi[anno].map((n, bi) => {
            if (!n) return '';
            const alt = (n / maxConta) * altMax;
            return `<rect x="${(x(xMin + bi * bin) + 0.8).toFixed(1)}" y="${(base - alt).toFixed(1)}"
                width="${Math.max(largaBin - 1.6, 1).toFixed(1)}" height="${alt.toFixed(1)}" rx="1.5"
                fill="${opts.colore || 'var(--text-secondary)'}" opacity="${opts.colore ? 0.75 : 0.5}"><title>${anno}: ${n} ${n === 1 ? una : tante} between ${xMin + bi * bin} and ${xMin + (bi + 1) * bin} pt</title></rect>`;
        }).join('');

        // La media e' l'unica cosa rossa: passa DAVANTI alle aste e sborda sotto
        // la linea di base, cosi' si trova anche dove l'istogramma e' fitto.
        const linea = `<line x1="${x(media).toFixed(1)}" y1="${(base - altMax - 3).toFixed(1)}"
            x2="${x(media).toFixed(1)}" y2="${(base + 4).toFixed(1)}"
            stroke="${colMedia}" stroke-width="2.2"/>`;
        const valore = `<text x="${x(media).toFixed(1)}" y="${(base - altMax - 7).toFixed(1)}" class="an-tick"
            text-anchor="middle" style="fill:${colMedia};font-weight:700">${media.toFixed(1)}</text>`;
        const riga = `<line x1="${PPG.l}" y1="${base.toFixed(1)}" x2="${(PPG.w - PPG.r).toFixed(1)}" y2="${base.toFixed(1)}" class="an-gridline"/>`;
        const etichetta = `<text x="${PPG.l - 10}" y="${(base - 2).toFixed(1)}" class="st-role-label" text-anchor="end">${anno}</text>`
            + (anno === stagioneAperta ? `<text x="${PPG.l - 10}" y="${(base + 11).toFixed(1)}" class="an-tick-sub" text-anchor="end">so far</text>` : '');
        return `${riga}${aste}${linea}${valore}${etichetta}`;
    }).join('');

    return `
    <div class="an-chart"><svg viewBox="0 0 ${PPG.w} ${h}" class="an-svg">${griglia}${corsie}</svg></div>
    <p class="an-footnote">${opts.nota ? opts.nota(bin) : `One row per season, points along the bottom. Each stick is a 10-point band and its height
       is how many games ended in that band — all four teams together, playoffs included, weeks actually played only.
       The red line is that season's average. The height scale is shared across rows, so a short season looks short.`}</p>`;
}

/* ---------- Line chart per stagioni (SVG, x categorico = anni) ---------- */

const SLC = { w: STRETTO ? 460 : 800, h: 300, l: STRETTO ? 46 : 56, r: STRETTO ? 70 : 96, t: 16, b: 30 };
let idGrad = 0;

function chartNiceTicks(min, max, count = 4) {
    const span = max - min || 1;
    const step = Math.pow(10, Math.floor(Math.log10(span / count)));
    const err = span / count / step;
    const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    const s = mult * step;
    const lo = Math.floor(min / s) * s;
    const hi = Math.ceil(max / s) * s;
    const ticks = [];
    for (let v = lo; v <= hi + 1e-9; v += s) ticks.push(v);
    return ticks;
}

function buildSeasonLineChart(series, markers = []) {
    const xs = [...new Set(series.flatMap(s => s.values.map(v => v.x)))].sort();
    const aperta = stagioneAperta && xs[xs.length - 1] === stagioneAperta ? stagioneAperta : null;
    // `fine`: dove arriva il totale di oggi a fine stagione, di questo passo.
    const proietta = !!(aperta && passoAperta && xs.length > 1);
    if (proietta) {
        const k = passoAperta.totali / passoAperta.fatte;
        series = series.map(s => {
            const oggi = s.values.find(v => v.x === aperta);
            return oggi ? { ...s, fine: oggi.y * k } : s;
        });
    }
    const ys = series.flatMap(s => [...s.values.map(v => v.y), ...(s.fine === undefined ? [] : [s.fine])]);
    const ticks = chartNiceTicks(Math.min(...ys), Math.max(...ys));
    const yMin = ticks[0], yMax = ticks[ticks.length - 1];

    const plotW = SLC.w - SLC.l - SLC.r;
    const plotH = SLC.h - SLC.t - SLC.b;
    const x = (xv) => SLC.l + (xs.length > 1 ? (xs.indexOf(xv) / (xs.length - 1)) * plotW : plotW / 2);
    const y = (v) => SLC.t + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

    const grid = ticks.map(v => `
        <line x1="${SLC.l}" y1="${y(v)}" x2="${SLC.l + plotW}" y2="${y(v)}" class="an-gridline"/>
        <text x="${SLC.l - 8}" y="${y(v) + 3}" class="an-tick" text-anchor="end">${parseInt(v).toLocaleString('en-US')}</text>`).join('');

    const xTicks = xs.map(xv =>
        `<text x="${x(xv)}" y="${SLC.h - 8}" class="an-tick" text-anchor="middle">${xv}${xv === aperta ? '*' : ''}</text>`).join('');

    // Linee verticali tratteggiate dove cambia il numero di giornate
    const vRules = markers.filter(mk => xs.includes(mk.x)).map(mk => `
        <line x1="${x(mk.x)}" y1="${SLC.t}" x2="${x(mk.x)}" y2="${SLC.t + plotH}" class="an-vrule"/>
        <text x="${x(mk.x) + 5}" y="${SLC.t + 10}" class="an-vrule-label">${mk.label}</text>`).join('');

    // Etichette di fine linea con anti-collisione verticale
    const ends = series.map(s => {
        const last = s.values[s.values.length - 1];
        const ly = y(s.fine ?? last.y);
        return { s, lx: x(last.x), ly, labelY: ly };
    }).sort((a, b) => a.ly - b.ly);
    const MIN_GAP = 14;
    for (let i = 1; i < ends.length; i++) {
        if (ends[i].labelY - ends[i - 1].labelY < MIN_GAP) ends[i].labelY = ends[i - 1].labelY + MIN_GAP;
    }

    // La stagione in corso ha due rami, e tutti e due partono dall'ultima
    // chiusa: quello a puntini arriva al totale previsto ed e' la linea come
    // sara' a fine anno, quello tratteggiato ai punti di oggi. La curva si
    // calcola col totale previsto; il ramo di oggi ne prende la stessa
    // tangente in partenza, o alla biforcazione farebbe uno spigolo.
    const velo = series.length <= 2;
    const gid = `stg${++idGrad}`;
    const p1 = (n) => n.toFixed(1);
    const lines = series.map((s, si) => {
        const vOggi = aperta ? s.values.find(v => v.x === aperta) : null;
        const chiusi = s.values.filter(v => v !== vOggi).map(v => [x(v.x), y(v.y)]);
        const linea = (d, extra) => `<path d="${d}" fill="none" stroke="${s.color}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
        let piena, ramoOggi = '', ramoFine = '';
        if (vOggi && chiusi.length) {
            const [x0, y0] = chiusi[chiusi.length - 1];
            const x1 = x(aperta), yOggi = y(vOggi.y), h = (x1 - x0) / 3;
            const pezzi = curvaMonotona([...chiusi, [x1, y(s.fine ?? vOggi.y)]]).split(' C');
            const ultimo = pezzi.pop();
            piena = pezzi.join(' C');
            const c1 = ultimo.split(' ')[0];
            ramoOggi = ` C${c1} ${p1(x1 - h)},${p1(yOggi)} ${p1(x1)},${p1(yOggi)}`;
            if (s.fine !== undefined) ramoFine = linea(`M${p1(x0)},${p1(y0)} C${ultimo}`, 'stroke-width="2.4" stroke-dasharray="0.1 5" opacity=".5"');
            ramoFine += linea(`M${p1(x0)},${p1(y0)}${ramoOggi}`, 'stroke-width="2" stroke-dasharray="5 5" opacity=".9"');
        } else {
            piena = curvaMonotona(chiusi);
        }
        const fin = ramoOggi ? x(aperta) : chiusi[chiusi.length - 1]?.[0];
        const area = velo && chiusi.length > 1
            ? `<path d="${piena}${ramoOggi} L${p1(fin)},${p1(SLC.t + plotH)} L${p1(chiusi[0][0])},${p1(SLC.t + plotH)} Z" fill="url(#${gid}-${si})"/>` : '';
        return `${area}${piena ? linea(piena, 'stroke-width="2.4"') : ''}${ramoFine}`;
    }).join('');
    const sfumature = velo ? `<defs>${series.map((s, si) => `<linearGradient id="${gid}-${si}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${s.color}" stop-opacity=".22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`).join('')}</defs>` : '';

    // Un punto per stagione, con l'anello del colore del fondo per gli incroci
    const pointDots = series.map(s =>
        s.values.map(v => v.x === aperta
            ? `<circle cx="${x(v.x).toFixed(1)}" cy="${y(v.y).toFixed(1)}" r="3.5" fill="var(--bg-primary)" stroke="${s.color}" stroke-width="2"/>`
            : `<circle cx="${x(v.x).toFixed(1)}" cy="${y(v.y).toFixed(1)}" r="3.2" fill="${s.color}" stroke="var(--bg-primary)" stroke-width="1.5"/>`
        ).join('')
    ).join('');

    // Il nome per intero non sta nel margine destro: "Capi dei Pianeti" diventa "Capi"
    const corto = (n) => (n.length > 12 ? n.split(' ')[0] : n);
    const endDots = ends.map(({ s, lx, ly, labelY }) => `
        ${Math.abs(labelY - ly) > 2 ? `<line x1="${lx + 5}" y1="${ly}" x2="${lx + 12}" y2="${labelY}" class="an-leader"/>` : ''}
        <circle cx="${lx}" cy="${ly}" r="7" fill="${s.color}" opacity="${proietta ? '.1' : '.18'}"/>
        ${aperta && !proietta ? `<circle cx="${lx}" cy="${ly}" r="4.5" fill="var(--bg-primary)" stroke="${s.color}" stroke-width="2.2"/>`
            : proietta ? `<circle cx="${lx}" cy="${ly}" r="3.6" fill="var(--bg-primary)"/><circle cx="${lx}" cy="${ly}" r="3.6" fill="${s.color}" fill-opacity=".2" stroke="${s.color}" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="2 1.8"/>`
            : `<circle cx="${lx}" cy="${ly}" r="4.5" fill="${s.color}" stroke="var(--bg-primary)" stroke-width="2"/>`}
        ${series.length > 1 ? `<text x="${lx + 14}" y="${labelY + 3.5}" class="an-endlabel" style="fill:${s.color}">${corto(s.name)}</text>` : ''}`).join('');

    const data = { xs, aperta, series: series.map(s => ({ name: s.name, color: s.color, values: s.values, fine: s.fine })) };
    const dataAttr = JSON.stringify(data).replace(/'/g, '&#39;');

    return `
    <svg viewBox="0 0 ${SLC.w} ${SLC.h}" class="an-svg" data-series='${dataAttr}'>
        ${sfumature}${grid}${xTicks}${vRules}${lines}${pointDots}${endDots}
        <line class="an-crosshair" x1="0" y1="${SLC.t}" x2="0" y2="${SLC.t + plotH}" visibility="hidden"/>
        <rect class="an-hit" x="${SLC.l}" y="${SLC.t}" width="${plotW}" height="${plotH}" fill="transparent"/>
    </svg>
    ${proietta ? `<div class="st-passo">
        <span><svg viewBox="0 0 26 6" aria-hidden="true"><path d="M1 3H25" stroke-dasharray="5 5"/></svg>${aperta} so far, ${passoAperta.fatte} weeks</span>
        <span><svg viewBox="0 0 26 6" aria-hidden="true"><path d="M2 3H25" stroke-dasharray="0.1 5" opacity=".6"/></svg>at this pace, week ${passoAperta.totali}</span>
    </div>` : ''}`;
}

function bindSeasonChart(container) {
    const svg = container.querySelector('svg');
    const tooltip = container.querySelector('.an-chart-tooltip');
    const crosshair = svg.querySelector('.an-crosshair');
    const hit = svg.querySelector('.an-hit');
    const data = JSON.parse(svg.dataset.series);
    const plotW = SLC.w - SLC.l - SLC.r;

    const xFor = (xv) => SLC.l + (data.xs.length > 1 ? (data.xs.indexOf(xv) / (data.xs.length - 1)) * plotW : plotW / 2);

    hit.addEventListener('pointermove', (e) => {
        const rect = svg.getBoundingClientRect();
        const scale = SLC.w / rect.width;
        const px = (e.clientX - rect.left) * scale;
        let nearest = data.xs[0], best = Infinity;
        for (const xv of data.xs) {
            const d = Math.abs(xFor(xv) - px);
            if (d < best) { best = d; nearest = xv; }
        }
        const cx = xFor(nearest);
        crosshair.setAttribute('x1', cx);
        crosshair.setAttribute('x2', cx);
        crosshair.setAttribute('visibility', 'visible');

        tooltip.replaceChildren();
        const title = document.createElement('div');
        title.className = 'an-tt-title';
        const inCorso = nearest === data.aperta && passoAperta;
        title.textContent = inCorso ? `${nearest}: so far → at this pace` : `Season ${nearest}`;
        tooltip.appendChild(title);
        const rows = data.series
            .map(s => ({ s, v: s.values.find(v => v.x === nearest) }))
            .filter(r => r.v)
            .sort((a, b) => b.v.y - a.v.y);
        for (const { s, v } of rows) {
            const row = document.createElement('div');
            row.className = 'an-tt-row';
            const key = document.createElement('span');
            key.className = 'an-tt-key';
            key.style.background = s.color;
            const val = document.createElement('b');
            val.textContent = fmtN(Math.round(v.y)) + (inCorso && s.fine !== undefined ? ` → ${fmtN(Math.round(s.fine))}` : '');
            const name = document.createElement('span');
            name.className = 'an-tt-name';
            name.textContent = s.name;
            row.append(key, val, name);
            tooltip.appendChild(row);
        }
        tooltip.hidden = false;

        const crect = container.getBoundingClientRect();
        let tx = e.clientX - crect.left + 14;
        const tw = tooltip.offsetWidth || 140;
        if (tx + tw > crect.width - 4) tx = e.clientX - crect.left - tw - 14;
        tooltip.style.left = `${tx}px`;
        tooltip.style.top = `${e.clientY - crect.top - 10}px`;
    });

    hit.addEventListener('pointerleave', () => {
        crosshair.setAttribute('visibility', 'hidden');
        tooltip.hidden = true;
    });
}

/* ---------- Draft: Value per Pick — tutte le stagioni + media per pick ---------- */

const DSC = { w: STRETTO ? 460 : 800, h: 340, l: 44, r: 12, t: 16, b: 34 };
const fmtN = (n, dec = 0) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

function buildDraftScatterAll(points) {
    if (!points.length) return '<div class="empty-state"><p class="empty-state-text">No draft data available</p></div>';

    const maxPick = Math.max(...points.map(p => p.pick), 1);
    const maxPts = Math.max(...points.map(p => p.pts), 1);
    const yTicks = chartNiceTicks(0, maxPts);
    const yMax = yTicks[yTicks.length - 1];

    const plotW = DSC.w - DSC.l - DSC.r;
    const plotH = DSC.h - DSC.t - DSC.b;
    const x = pick => DSC.l + ((pick - 1) / Math.max(maxPick - 1, 1)) * plotW;
    const y = pts => DSC.t + (1 - pts / yMax) * plotH;

    const grid = yTicks.map(v => `
        <line x1="${DSC.l}" y1="${y(v)}" x2="${DSC.l + plotW}" y2="${y(v)}" class="an-gridline"/>
        <text x="${DSC.l - 8}" y="${y(v) + 3}" class="an-tick" text-anchor="end">${fmtN(v)}</text>`).join('');

    const xTickStep = maxPick > 20 ? (STRETTO ? 8 : 4) : 2;
    const xTicks = [];
    for (let p = 1; p <= maxPick; p += xTickStep) {
        xTicks.push(`<text x="${x(p)}" y="${DSC.h - 10}" class="an-tick" text-anchor="middle">${p}</text>`);
    }

    // Media punti per numero di pick, su tutte le stagioni
    const byPick = {};
    for (const p of points) { (byPick[p.pick] ||= []).push(p.pts); }
    const avgPoints = Object.keys(byPick).map(Number).sort((a, b) => a - b)
        .map(pick => ({ pick, avg: byPick[pick].reduce((s, v) => s + v, 0) / byPick[pick].length }));
    const avgLine = avgPoints.map(a => `${x(a.pick).toFixed(1)},${y(a.avg).toFixed(1)}`).join(' ');

    const dots = points.map(p => {
        const cx = x(p.pick), cy = y(p.pts);
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="${p.color}" stroke="var(--bg-primary)" stroke-width="1.5" opacity="0.85"
            class="an-dot" data-name="${p.name}" data-pick="${p.pick}" data-year="${p.year}" data-team="${p.teamName}" data-pos="${p.position || ''}" data-pts="${p.pts.toFixed(1)}"/>`;
    }).join('');

    return `
    <svg viewBox="0 0 ${DSC.w} ${DSC.h}" class="an-svg">
        ${grid}${xTicks.join('')}${dots}
        <polyline points="${avgLine}" fill="none" stroke="var(--bg-primary)" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>
        <polyline points="${avgLine}" fill="none" stroke="#f5d576" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
}

function bindDraftScatterAll(container) {
    const svg = container.querySelector('svg');
    const tooltip = container.querySelector('.an-chart-tooltip');

    svg.addEventListener('pointermove', (e) => {
        const dot = e.target.closest('.an-dot');
        if (!dot) { tooltip.hidden = true; return; }
        tooltip.replaceChildren();
        const title = document.createElement('div');
        title.className = 'an-tt-title';
        title.textContent = `Pick #${dot.dataset.pick} — ${dot.dataset.year}`;
        const row = document.createElement('div');
        row.className = 'an-tt-row';
        const key = document.createElement('span');
        key.className = 'an-tt-key';
        key.style.background = dot.getAttribute('fill');
        const val = document.createElement('b');
        val.textContent = fmtN(Number(dot.dataset.pts), 1);
        const name = document.createElement('span');
        name.className = 'an-tt-name';
        name.textContent = `${dot.dataset.name} (${dot.dataset.pos}) — ${dot.dataset.team}`;
        row.append(key, val, name);
        tooltip.append(title, row);
        tooltip.hidden = false;

        const crect = container.getBoundingClientRect();
        let tx = e.clientX - crect.left + 14;
        const tw = tooltip.offsetWidth || 140;
        if (tx + tw > crect.width - 4) tx = e.clientX - crect.left - tw - 14;
        tooltip.style.left = `${tx}px`;
        tooltip.style.top = `${e.clientY - crect.top - 10}px`;
    });

    svg.addEventListener('pointerleave', () => { tooltip.hidden = true; });
}

/* ---------- Dot plot: distribuzione punteggi per ruolo (media + ±σ) ---------- */

const RDP_BASE = { w: STRETTO ? 460 : 800, l: 52, r: 16, t: 14, b: 28, lane: 46 };

/** Per ruolo: corsie QB..DEF, colori dei ruoli, etichetta corta. */
function buildRoleDistribution(byRole) {
    return buildDotDistribution(byRole, Object.keys(ROLE_COLORS), ROLE_COLORS, r => r, RDP_BASE.l);
}

/**
 * Per squadra: stesse corsie, ma i nomi per esteso non stanno in 52px — il
 * margine sinistro raddoppia, come nel dot plot dei margini che ha lo stesso
 * problema. I colori sono quelli della squadra, gia' resi leggibili su fondo
 * nero dalla palette.
 */
function buildTeamDistribution(byTeam) {
    const chiavi = Object.keys(TEAMS);
    const colori = Object.fromEntries(chiavi.map(k => [k, CHART_COLORS_BY_KEY[k] || '#888']));
    return buildDotDistribution(byTeam, chiavi, colori, k => nomeCorto(TEAMS[k].name), STRETTO ? 76 : 132);
}

/**
 * Un punto per prestazione, una corsia per categoria: media, ±1 deviazione
 * standard e la nuvola vera sotto.
 *
 * Le corsie arrivano da fuori (ruoli o squadre) perche' il disegno e' lo
 * stesso: due copie di questo codice divergerebbero al primo ritocco, e i due
 * grafici stanno uno sotto l'altro — una differenza si vedrebbe subito.
 */
function buildDotDistribution(dati, ordine, colori, etichetta, margineSx) {
    const roles = ordine.filter(r => (dati[r] || []).length);
    if (!roles.length) return '<div class="empty-state"><p class="empty-state-text">No data available</p></div>';
    const byRole = dati;
    const RDP = { ...RDP_BASE, l: margineSx };

    const allPts = roles.flatMap(r => byRole[r]);
    const maxPts = Math.max(...allPts, 1);
    const xTicks = chartNiceTicks(0, maxPts);
    const xMax = xTicks[xTicks.length - 1];

    const plotW = RDP.w - RDP.l - RDP.r;
    const h = RDP.t + RDP.b + roles.length * RDP.lane;
    const x = v => RDP.l + (v / xMax) * plotW;

    // Jitter deterministico
    let seed = 1;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

    const gridX = xTicks.map(v => `
        <line x1="${x(v)}" y1="${RDP.t}" x2="${x(v)}" y2="${RDP.t + roles.length * RDP.lane}" class="an-gridline"/>
        <text x="${x(v)}" y="${h - 8}" class="an-tick" text-anchor="middle">${Math.round(v)}</text>`).join('');

    const lanes = roles.map((role, ri) => {
        const pts = byRole[role];
        const n = pts.length;
        const mean = pts.reduce((a, b) => a + b, 0) / n;
        const variance = pts.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
        const std = Math.sqrt(variance);
        const color = colori[role];
        const cy = RDP.t + ri * RDP.lane + RDP.lane / 2;
        const jitH = RDP.lane * 0.62;

        const band = `<rect x="${x(Math.max(mean - std, 0)).toFixed(1)}" y="${(cy - jitH / 2).toFixed(1)}"
            width="${(x(mean + std) - x(Math.max(mean - std, 0))).toFixed(1)}" height="${jitH.toFixed(1)}"
            fill="${color}" opacity="0.13" rx="${(jitH / 2).toFixed(1)}"/>`;

        const dots = pts.map(p => {
            const dy = cy + (rnd() - 0.5) * jitH;
            return `<circle cx="${x(p).toFixed(1)}" cy="${dy.toFixed(1)}" r="2.2" fill="${color}" opacity="0.42"/>`;
        }).join('');

        const meanLine = `<line x1="${x(mean).toFixed(1)}" y1="${(cy - jitH / 2 - 3).toFixed(1)}" x2="${x(mean).toFixed(1)}" y2="${(cy + jitH / 2 + 3).toFixed(1)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
        const meanLabel = `<text x="${x(mean).toFixed(1)}" y="${(cy - jitH / 2 - 6).toFixed(1)}" class="an-tick" text-anchor="middle" style="fill:${color};font-weight:700">${mean.toFixed(1)}</text>`;
        const roleLabel = `<text x="${RDP.l - 10}" y="${(cy + 4).toFixed(1)}" class="st-role-label" text-anchor="end">${etichetta(role)}</text>`;

        return `${band}${dots}${meanLine}${meanLabel}${roleLabel}`;
    }).join('');

    return `
    <svg viewBox="0 0 ${RDP.w} ${h}" class="an-svg">
        ${gridX}${lanes}
    </svg>`;
}

/* ---------- Dot plot divergente: margine Vittorie (+) / Sconfitte (−), centrato su 0 ---------- */

function meanStd(arr) {
    if (!arr.length) return { mean: 0, std: 0, n: 0 };
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) * (b - mean), 0) / arr.length;
    return { mean, std: Math.sqrt(variance), n: arr.length };
}

// nomi per intero, come nella costanza qui sopra: "CDP" non lo legge nessuno
const MDP = { w: STRETTO ? 460 : 800, l: STRETTO ? 76 : 132, r: 16, t: 14, b: 28, lane: 56 };

function buildMarginDotPlot(teamMarginStats) {
    const teamKeys = Object.keys(TEAMS);
    const rows = teamKeys.map(key => {
        const stat = teamMarginStats[key] || { wins: [], losses: [] };
        return { key, name: nomeCorto(TEAMS[key].name), wins: stat.wins, losses: stat.losses, win: meanStd(stat.wins), loss: meanStd(stat.losses) };
    });
    const allMargins = rows.flatMap(r => [...r.wins, ...r.losses]);
    if (!allMargins.length) return '<div class="empty-state"><p class="empty-state-text">No data available</p></div>';

    const maxAbs = Math.max(...allMargins, 1);
    const magTicks = chartNiceTicks(0, maxAbs).filter(v => v > 0);
    const maxTick = magTicks.length ? magTicks[magTicks.length - 1] : maxAbs;

    const plotW = MDP.w - MDP.l - MDP.r;
    const halfW = plotW / 2;
    const centerX = MDP.l + halfW;
    const h = MDP.t + MDP.b + rows.length * MDP.lane;
    const x = v => centerX + (v / maxTick) * halfW; // v positivo = vittoria (destra), negativo = sconfitta (sinistra)

    // Griglia: 0 al centro + tick speculari con segno (+ a destra, − a sinistra)
    const tickValues = [0, ...magTicks, ...magTicks.map(v => -v)];
    const grid = tickValues.map(v => `
        <line x1="${x(v).toFixed(1)}" y1="${MDP.t}" x2="${x(v).toFixed(1)}" y2="${MDP.t + rows.length * MDP.lane}" class="${v === 0 ? 'an-vrule' : 'an-gridline'}"/>
        <text x="${x(v).toFixed(1)}" y="${h - 8}" class="an-tick" text-anchor="middle">${v === 0 ? '0' : (v > 0 ? '+' + Math.round(v) : Math.round(v))}</text>`).join('');

    // Jitter deterministico
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

    const lanes = rows.map((r, ri) => {
        const cy = MDP.t + ri * MDP.lane + MDP.lane / 2;
        const jitH = MDP.lane * 0.6;

        const dotsFor = (values, sign, color) => values.map(m => {
            const dy = cy + (rnd() - 0.5) * jitH;
            return `<circle cx="${x(sign * m).toFixed(1)}" cy="${dy.toFixed(1)}" r="2.2" fill="${color}" opacity="0.45"/>`;
        }).join('');

        const bandFor = (stat, sign, color) => {
            if (!stat.n) return '';
            const lo = sign > 0 ? Math.max(stat.mean - stat.std, 0) : -(stat.mean + stat.std);
            const hi = sign > 0 ? (stat.mean + stat.std) : -Math.max(stat.mean - stat.std, 0);
            return `<rect x="${x(lo).toFixed(1)}" y="${(cy - jitH / 2).toFixed(1)}" width="${(x(hi) - x(lo)).toFixed(1)}" height="${jitH.toFixed(1)}" fill="${color}" opacity="0.13" rx="${(jitH / 2).toFixed(1)}"/>`;
        };

        const meanMarkFor = (stat, sign, color) => {
            if (!stat.n) return '';
            const mx = x(sign * stat.mean);
            return `
            <line x1="${mx.toFixed(1)}" y1="${(cy - jitH / 2 - 3).toFixed(1)}" x2="${mx.toFixed(1)}" y2="${(cy + jitH / 2 + 3).toFixed(1)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
            <text x="${mx.toFixed(1)}" y="${(cy - jitH / 2 - 6).toFixed(1)}" class="an-tick" text-anchor="middle" style="fill:${color};font-weight:700">${fmtN(stat.mean, 1)}</text>`;
        };

        const winColor = '#22c55e';
        const lossColor = '#B8433A';
        const label = `<text x="${MDP.l - 10}" y="${(cy + 4).toFixed(1)}" class="st-role-label" text-anchor="end">${r.name}</text>`;

        return `
            ${bandFor(r.loss, -1, lossColor)}${bandFor(r.win, 1, winColor)}
            ${dotsFor(r.losses, -1, lossColor)}${dotsFor(r.wins, 1, winColor)}
            ${meanMarkFor(r.loss, -1, lossColor)}${meanMarkFor(r.win, 1, winColor)}
            ${label}`;
    }).join('');

    return `
    <svg viewBox="0 0 ${MDP.w} ${h}" class="an-svg">
        ${grid}${lanes}
    </svg>`;
}
