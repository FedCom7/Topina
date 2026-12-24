/**
 * Season Story — i dati in più che servono alle card interattive della home.
 *
 * Nessuna richiesta di rete: tutto esce da quello che la home ha già in mano
 * (`getLeagueData()`). Funzioni pure, un input un output.
 *
 * Regola di questo file: **niente numeri inventati**. Quando un dato non c'è
 * la voce sparisce dalla lista, e la card si richiude da sola. Meglio una riga
 * in meno che una cifra finta.
 */

import { displayName } from '../data.js?v=601';
import { TEAM_KEYS } from './team-config.js?v=539';
import { TEAM_KEY_LIST } from './league-data.js?v=593';

const toKey = (rawName) => TEAM_KEYS[displayName(rawName)] || null;

/**
 * Le stagioni davvero giocate. `league.seasons` contiene anche quella che deve
 * ancora cominciare: prima del via ESPN pubblica la week 1 con rose vuote e
 * 0.00–0.00, che in `allTime` diventano partite e stagioni vere. Contarle
 * significherebbe scrivere "8 seasons" a una lega che ne ha giocate 7.
 */
export function playedSeasons(league) {
    return league.seasons.filter(seasonStarted);
}

export function seasonStarted(season) {
    return Object.values(season.perTeam)
        .some(t => t.games.some(g => g.pts > 0 || g.oppPts > 0));
}

/** Le settimane davvero giocate della stagione, in ordine. */
function weeksOf(season) {
    const set = new Set();
    TEAM_KEY_LIST.forEach(k => (season.perTeam[k]?.games || [])
        .forEach(g => { if (g.pts > 0 || g.oppPts > 0) set.add(g.week); }));
    return [...set].sort((a, b) => a - b);
}

// ─── Serie per settimana (base dei grafici) ──────────────────────

/**
 * La classifica settimana per settimana: la base del bump chart.
 *
 * Non esiste da nessuna parte perché `processStandings` fotografa solo la fine
 * della regular season. Qui si applica la SUA STESSA regola al cumulato fino a
 * ogni giornata — vittorie, poi punti fatti (`js/data.js:249`). Usare un
 * criterio diverso darebbe una classifica che non combacia con `#standings`,
 * ed è il primo posto dove un lettore andrebbe a controllare.
 *
 * → [{ week, ranks: { [key]: 1..4 } }]
 */
export function weeklyStandings(season) {
    const cum = {};
    TEAM_KEY_LIST.forEach(k => { cum[k] = { w: 0, pf: 0 }; });

    return weeksOf(season).map(week => {
        TEAM_KEY_LIST.forEach(k => {
            const g = (season.perTeam[k]?.games || []).find(x => x.week === week);
            if (!g) return;
            cum[k].pf += g.pts;
            if (g.pts > g.oppPts) cum[k].w++;
        });
        const ordered = TEAM_KEY_LIST
            .filter(k => season.perTeam[k])
            .map(k => ({ k, ...cum[k] }))
            .sort((a, b) => (b.w !== a.w ? b.w - a.w : b.pf - a.pf));
        const ranks = {};
        ordered.forEach((t, i) => { ranks[t.k] = i + 1; });
        return { week, ranks };
    });
}

/**
 * Punti cumulati di ogni squadra MENO la media di lega di quella giornata.
 *
 * Sopra lo zero stai scappando, sotto stai crollando. Dice la cosa che la
 * classifica nasconde: chi vince di misura e chi domina perdendo.
 *
 * → [{ key, values: [{ x: week, y: scarto, tip }] }]
 */
export function cumulativeVsAverage(season) {
    const weeks = weeksOf(season);
    if (weeks.length < 2) return [];

    const cum = {};
    TEAM_KEY_LIST.forEach(k => { cum[k] = 0; });
    const out = {};
    TEAM_KEY_LIST.forEach(k => { out[k] = []; });

    weeks.forEach(week => {
        const played = [];
        TEAM_KEY_LIST.forEach(k => {
            const g = (season.perTeam[k]?.games || []).find(x => x.week === week);
            if (!g) return;
            cum[k] += g.pts;
            played.push(k);
        });
        if (!played.length) return;
        const media = played.reduce((s, k) => s + cum[k], 0) / played.length;
        played.forEach(k => {
            const y = +(cum[k] - media).toFixed(2);
            out[k].push({ x: week, y, tip: `Week ${week} · ${y >= 0 ? '+' : ''}${y.toFixed(1)}` });
        });
    });

    return TEAM_KEY_LIST
        .filter(k => out[k].length)
        .map(k => ({ key: k, values: out[k] }));
}

/**
 * Posizione finale in classifica, stagione per stagione: l'arco pluriennale.
 * Salta le stagioni non ancora giocate (`playedSeasons`).
 *
 * → [{ key, values: [{ x: anno, y: rank, tip }] }]
 */
export function seasonRankHistory(league) {
    const played = playedSeasons(league);
    if (played.length < 2) return [];

    return TEAM_KEY_LIST.map(key => ({
        key,
        values: played
            .map(s => {
                const t = s.perTeam[key];
                if (!t?.rank) return null;
                return {
                    x: +s.year,
                    y: t.rank,
                    tip: `${s.year} · #${t.rank} · ${t.w}–${t.l}${t.sbWin ? ' · Champion' : ''}`,
                };
            })
            .filter(Boolean),
    })).filter(s => s.values.length);
}

/**
 * Dettaglio di una squadra nella stagione: è quello che si apre cliccando una
 * riga della card classifica. `form` sono le ultime cinque, dalla più vecchia.
 */
export function teamSeasonDetail(ctx) {
    const { league, season } = ctx;
    const detail = {};
    TEAM_KEY_LIST.forEach(key => {
        const t = season.perTeam[key];
        if (!t) return;
        const row = season.standings.find(s => toKey(s.name) === key);
        const at = league.allTime[key];
        detail[key] = {
            pf: t.pf,
            pa: t.pa,
            diff: +(t.pf - t.pa).toFixed(2),
            streak: row?.streak && row.streak !== '-' ? row.streak : null,
            form: t.games.slice(-5).map(g => (g.won ? 'W' : g.pts < g.oppPts ? 'L' : 'T')),
            highGame: t.highGame,
            benchPts: +t.benchPts.toFixed(1),
            bestStreak: t.bestStreak?.len || 0,
            titles: at?.sbWins.length || 0,
            // Rivalità: record all-time contro le altre tre
            h2h: TEAM_KEY_LIST.filter(k => k !== key)
                .map(k => ({ key: k, ...(at?.vs?.[k] || { w: 0, l: 0, t: 0 }) }))
                .filter(v => v.w + v.l + v.t > 0),
        };
    });
    return detail;
}

/**
 * I due insiemi di numeri fra cui si commuta nella card "by the numbers":
 * questa stagione e tutta la storia della lega. `null` quando l'insieme non ha
 * senso — a stagione non ancora cominciata "Season" non ha niente da dire.
 */
export function numberSets(ctx) {
    const { league, season } = ctx;

    const seasonGames = TEAM_KEY_LIST
        .flatMap(k => (season.perTeam[k]?.games || []).map(g => ({ ...g, k })))
        .filter(g => g.pts > 0 || g.oppPts > 0);
    const nome = (k) => Object.keys(TEAM_KEYS).find(n => TEAM_KEYS[n] === k && displayName(n) === n) || '';
    const max = (gg, f) => gg.reduce((a, g) => (f(g) > f(a) ? g : a));
    const media = (gg) => gg.reduce((s, g) => s + g.pts, 0) / gg.length;

    // Nove numeri per lettura: la card li mette in griglia tre per tre
    const seasonSet = seasonGames.length ? (() => {
        const top = max(seasonGames, g => g.pts), low = max(seasonGames, g => -g.pts), rout = max(seasonGames, g => g.margin);
        const uomo = TEAM_KEY_LIST.map(k => season.perTeam[k]?.topPlayer).filter(Boolean).sort((a, b) => b.pts - a.pts)[0];
        return [
            // Giornate, non partite: con quattro squadre ogni giornata sono DUE
            // sfide, e dopo la week 1 la card diceva "2 games", che si leggeva
            // come due giornate giocate. Nella storia resta "Games", dove il
            // numero e' grande e non si confonde.
            { value: new Set(seasonGames.map(g => g.week)).size, label: 'Weeks played' },
            { value: seasonGames.reduce((s, g) => s + g.pts, 0), label: 'Points scored' },
            { value: media(seasonGames), label: 'Average score', decimals: 1, note: 'per team, per week' },
            { value: top.pts, label: 'Best week', decimals: 1, note: `${nome(top.k)} · W${top.week}` },
            uomo && { value: uomo.pts, label: 'Best player game', decimals: 1, note: `${uomo.name} · W${uomo.week}` },
            { value: low.pts, label: 'Worst week', decimals: 1, note: `${nome(low.k)} · W${low.week}` },
            { value: rout.margin, label: 'Biggest win', decimals: 1, note: `${nome(rout.k)} · W${rout.week}` },
            { value: seasonGames.filter(g => g.pts >= 150).length, label: '150-point weeks', note: `out of ${seasonGames.length}` },
            { value: seasonGames.filter(g => g.margin > 0 && g.margin < 5).length, label: 'Close games', note: 'under 5 points' },
        ].filter(Boolean);
    })() : null;

    const played = playedSeasons(league);
    const allGames = played.flatMap(s =>
        TEAM_KEY_LIST.flatMap(k => (s.perTeam[k]?.games || []).map(g => ({ ...g, k, season: s.year }))));

    const allSet = allGames.length ? (() => {
        // punteggi e scarti contano anche playoff e finali, e la striscia passa da
        // una stagione all'altra: gli stessi conti dei record nella pagina Stats
        const conPlayoff = allGames.concat(played.flatMap(s =>
            TEAM_KEY_LIST.flatMap(k => (s.perTeam[k]?.playoffGames || []).map(g => ({ ...g, k, season: s.year })))));
        const top = max(conPlayoff, g => g.pts), rout = max(conPlayoff, g => g.margin);
        const serie = TEAM_KEY_LIST.flatMap(k => {
            let da = null, n = 0;
            return allGames.filter(g => g.k === k).sort((a, b) => a.season - b.season || a.week - b.week)
                .map(g => { if (!g.won) { n = 0; return { k, len: 0 }; } if (!n++) da = g.season; return { k, len: n, da, a: g.season }; });
        }).reduce((a, x) => (x.len > a.len ? x : a), { len: 0 });
        const titoli = Math.max(...TEAM_KEY_LIST.map(k => league.allTime[k].sbWins.length));
        const uomo = played.flatMap(s => TEAM_KEY_LIST.flatMap(k => [s.perTeam[k]?.topPlayer, s.perTeam[k]?.topPlayerPlayoff])
            .filter(Boolean).map(p => ({ ...p, season: s.year }))).sort((a, b) => b.pts - a.pts)[0];
        return [
            { value: allGames.length / 2, label: 'Games' },
            { value: allGames.reduce((s, g) => s + g.pts, 0), label: 'Points scored' },
            { value: media(allGames), label: 'Average score', decimals: 1, note: 'per team, per week' },
            { value: top.pts, label: 'Best week ever', decimals: 1, note: `${nome(top.k)} · ${top.season}` },
            uomo && { value: uomo.pts, label: 'Best player game', decimals: 1, note: `${uomo.name} · ${uomo.season}` },
            { value: rout.margin, label: 'Biggest win', decimals: 1, note: `${nome(rout.k)} · ${rout.season}` },
            { value: allGames.filter(g => g.pts >= 150).length, label: '150-point weeks', note: `out of ${allGames.length}` },
            { value: serie.len, label: 'Longest win streak', note: `${nome(serie.k)} · ${serie.da === serie.a ? serie.a : `${serie.da}–${String(serie.a).slice(2)}`}` },
            { value: titoli, label: 'Most titles', note: TEAM_KEY_LIST.filter(k => league.allTime[k].sbWins.length === titoli).map(nome).join(', ') },
        ].filter(Boolean);
    })() : null;

    return { season: seasonSet, allTime: allSet };
}
