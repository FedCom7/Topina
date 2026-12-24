/**
 * Le fonti in piu' della linguetta Stats, caricate solo quando la si apre:
 *  - ESPN `statistics/byteam`: numeri propri e concessi delle 32 squadre, una chiamata;
 *  - ESPN `teams/{id}/statistics`: il foglio degli avversari, coi posti;
 *  - ESPN `teams/{id}/athletes/statistics`: ogni giocatore (linguetta Players);
 *  - i file di Tactics: drive, giocate esplosive, falli, Next Gen Stats, PFR, snap.
 * Gli indirizzi `site.web` rispondono al browser (CORS aperto, provato il 2026-12-24).
 */
import { ESPN_TEAM_IDS } from './player-map.js?v=513';
import { canonAbbr } from './nfl-schedule.js?v=560';

const WEB = 'https://site.web.api.espn.com/apis', CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl';
const cache = {};
/** Un errore non resta in cache: alla prossima apertura si riprova. */
const una = (chiave, fai) => (cache[chiave] ??= fai().catch(() => { delete cache[chiave]; return null; }));
const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

/** { KC: { own: {'passing.sacks': 18, …}, opp: {…} } } */
export const statLega = (anno) => una(`lega-${anno}`, async () => {
    const d = await json(`${WEB}/common/v3/sports/football/nfl/statistics/byteam?region=us&lang=en&limit=32&season=${anno}&seasontype=2`);
    if (+d.requestedSeason?.year !== +anno) return null;
    const nomi = Object.fromEntries((d.categories || []).map(c => [c.name, c.names]));
    return Object.fromEntries((d.teams || []).map(({ team, categories }) => {
        const t = { own: {}, opp: {} };
        for (const c of categories || []) { const q = /^opponent/i.test(c.displayName) ? t.opp : t.own; (nomi[c.name] || []).forEach((n, i) => { if (c.values?.[i] != null) q[`${c.name}.${n}`] = +c.values[i]; }); }
        return [canonAbbr(team.abbreviation), t];
    }));
});

const ETICHETTE = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', defensive: 'Defense', defensiveInterceptions: 'Interceptions', kicking: 'Kicking', returning: 'Returns', punting: 'Punting', scoring: 'Scoring', miscellaneous: 'Miscellaneous', general: 'General' };
const foglioAvversari = (id, anno) => una(`avv-${id}-${anno}`, async () => {
    const d = await json(`${WEB}/site/v2/sports/football/nfl/teams/${id}/statistics?season=${anno}`);
    return (d.results?.opponent || []).map(c => ({ key: c.name, label: ETICHETTE[c.name] || c.displayName, stats: (c.stats || []).filter(s => s.displayValue != null).map(s => ({ label: s.displayName, value: s.displayValue, rank: s.rankDisplayValue || null })) })).filter(c => c.stats.length);
});

const bilanci = (id, anno) => una(`rec-${id}-${anno}`, async () => {
    const d = await json(`${CORE}/seasons/${anno}/types/2/teams/${id}/record`), di = Object.fromEntries((d.items || []).map(i => [i.name, { t: i.displayValue || i.summary, s: Object.fromEntries((i.stats || []).map(s => [s.name, s.displayValue])) }]));
    const o = di.overall?.s || {};
    return { casa: di.Home?.t, fuori: di.Road?.t, division: di['vs. Div.']?.t, conference: di['vs. Conf.']?.t, striscia: o.streak, fatti: o.pointsFor, subiti: o.pointsAgainst, seme: o.playoffSeed, ot: `${o.OTWins || 0}-${o.OTLosses || 0}` };
});

const tattiche = (anno) => una(`tat-${anno}`, async () => (await json(`data/nfl/tactics/${anno}/teams.json`)).teams);

export async function getStatPiu(abbr, anno) {
    const id = ESPN_TEAM_IDS[canonAbbr(abbr)], [esp, avversari, rec, tat] = await Promise.all([statLega(anno), foglioAvversari(id, anno), bilanci(id, anno), tattiche(anno)]);
    return { esp, avversari, rec, tat };
}
/** Drive e giocate esplosive delle 32 squadre, stagione per stagione. */
export const getTatticheAnni = async (anni) => Object.fromEntries(await Promise.all(anni.map(async a => [a, await tattiche(a)])));

export const getGiocatoriStat = async (abbr, anno) => {
    const A = canonAbbr(abbr), id = ESPN_TEAM_IDS[A];
    const [espn, tat] = await Promise.all([
        una(`gioc-${id}-${anno}`, async () => { const d = await json(`${WEB}/site/v2/sports/football/nfl/teams/${id}/athletes/statistics?region=us&lang=en&season=${anno}&seasontype=2`); return +d.requestedSeason?.year === +anno ? d.results || [] : []; }),
        una(`tatg-${A}-${anno}`, async () => (await json(`data/nfl/tactics/${anno}/${A}.json`)).players),
    ]);
    return { espn, tat };
};
