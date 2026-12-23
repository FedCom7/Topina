/**
 * Analysis — analisi per team/anno dei giocatori.
 * Per il team selezionato: rendimento stagionale di ogni giocatore passato
 * dal roster (con drill-down settimanale), squadra draftata, mercato
 * (innesti in-season), miglior formazione e confronto punti
 * (reali / draftati / ottimali / persi in panchina).
 */

import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { fetchFantasyData, fetchDraftData, displayName, getSeasonConfig, SEASONS, SEASONS_DESC, CURRENT_SEASON } from '../data.js?v=599';
import { calendarioSleeper, giornateDopo, etichettaGiornata, dataBreve } from '../data/giornate-future.js?v=1';
import { TEAMS } from './team.js?v=951';
import { playerImageService } from '../services/player-image-service.js?v=536';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=2';
import { montaGhiera } from '../ui/ghiera.js?v=1';
import { dotPlot, dumbbell, donutSeg, waterfall, scatter, legend, inkFor } from '../ui/charts.js?v=15';
import { getPlayerInjuries, getPlayerInactive, getUnrosteredScores, getBestAvailable, getPlayerStatus, getSeasonAverages, seasonAverageOf } from '../data/nfl-team-extras.js?v=1007';
import { getSeasonProjections, matchProjection, getSeasonStats, normName } from '../data/projections.js?v=638';
import { getPlayerWeekly, resolveSleeperId, resolveDefAbbrSync, statsSleeperALega } from '../data/player-full.js?v=677';
import { analisiProiezioni, haProiezioni } from '../data/proiezioni-lega.js?v=3';
import { fetchLeagueWeek } from '../data/espn-fantasy.js?v=181';
import { getWinProbCalib } from '../data/win-prob.js?v=1';
import { ttAttr, bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { datiMercato, rispostaMercato, lineaMercatoHTML, legaMercato } from '../ui/market-timeline.js?v=1';
import {
    giornateDi, scalaStrisce, strisciaHTML, testaStriscia, legendaStrisce, sceltePronteHTML, rispostaScelte,
    repartiHTML, favoritiHTML,
} from '../ui/squadra-schede.js?v=1';
import { montaDraftValue, getDraftExpected, contiDraft, motivo } from '../ui/draft-value.js?v=22';
import { montaStoria, montaStoriaSquadra } from '../ui/analysis-story.js?v=73';

let initialized = false;
let currentYear = CURRENT_SEASON;
let currentTeam = 'all';
let currentTab = 'trend';
let avgMode = 'total'; // 'total' | 'starter' | 'nfl' — base di partite, punti e media
let leaderMode = 'total'; // 'total' | 'perGame' — base dei Top Performers by Position
let roleDistMode = 'starters'; // 'all' | 'starters' | 'bench' — base di Weekly scores by position.
// Parte dai titolari come "Points by position (starters)" accanto.
// Quale squadra guardare nel grafico "Weekly scores by position" della vista
// Totale: 'all' le mette tutte insieme, altrimenti solo quella scelta.
let roleDistTeam = 'all';
// Punti totali vs punti a partita nelle tabelle di confronto — toggle indipendente per sezione
let rosterPtsMode = { drafted: 'total', best: 'total', pickups: 'total' };
const modelCache = {};
let calibWP = null;   // calibrazione della probabilita' di vittoria (data/win-prob.js)

/*
 * "+ Unrostered": nella vista squadra i numeri di ogni giocatore contano solo
 * le settimane in cui era IN QUESTA SQUADRA. Accesa, ci si aggiungono le
 * settimane in cui non l'aveva NESSUNA delle quattro — i punti che ha fatto
 * da svincolato, presi da Sleeper e calcolati col punteggio della lega. Le
 * settimane in un'altra squadra della lega restano fuori: sono sue, non di
 * questa squadra e non "di nessuno".
 */
let conLiberi = false;
let rosaFiltro = 'oggi'; // 'oggi' | 'via' | 'tutti' — chi mostra la scheda Roster
let ordineConfronto = 'punti'; // 'punti' | 'cambio' — ordine delle righe di Comparison
// anno → Map(nome → Map(week → { pts, stats, opponent })), null = non arrivate
const giornateLibere = {};
// Le tab dove la scelta conta: quelle con le righe dei giocatori.
const TAB_LIBERI = ['season', 'draft', 'market', 'lineup', 'compare'];

const TABS = [
    { id: 'trend', label: 'Trends' },
    // 'Roster' e non 'Season': dal nav la sezione intera ora si chiama Season,
    // e la stessa parola a due livelli diversi non diceva piu' niente.
    { id: 'season', label: 'Roster' },
    // Dentro ha tre viste (chi c'e', chi e' andato via, tutti): erano tre
    // schede uguali fra loro, ora e' un filtro (`rosaFiltro`).
    { id: 'draft', label: 'Draft' },
    { id: 'market', label: 'Market' },
    { id: 'lineup', label: 'Lineup' },
    { id: 'compare', label: 'Comparison' },
    // Le proiezioni ESPN contro la realta': esiste solo dal 2026, e nelle
    // stagioni prima la tab non si mostra (vedi `tabsDi`).
    { id: 'proj', label: 'Projections' },
];

/** Le tab di questa stagione: "Projections" solo se ci sono le proiezioni. */
function tabsDi(model) {
    return proiezioniDi(model) ? TABS : TABS.filter(t => t.id !== 'proj');
}

// Slot reali dei lineup nei matchup
const LINEUP_SLOTS = [
    { slot: 'QB', eligible: ['QB'] },
    { slot: 'RB', eligible: ['RB'] },
    { slot: 'RB', eligible: ['RB'] },
    { slot: 'WR', eligible: ['WR'] },
    { slot: 'WR', eligible: ['WR'] },
    { slot: 'TE', eligible: ['TE'] },
    { slot: 'W/R', eligible: ['RB', 'WR', 'TE'] },
    { slot: 'K', eligible: ['K'] },
    { slot: 'DEF', eligible: ['DEF'] },
];

export function initAnalysis() {
    if (initialized) return;
    initialized = true;
    renderPickRow();
    bindContentEvents();
    load();
}

/** Riga con le due capsule a scomparsa: squadra/totale a sinistra, anno a destra. */
function renderPickRow() {
    const container = document.getElementById('an-pick-row');
    if (!container) return;

    const teamItems = [
        { value: 'all', label: 'League' },
        ...Object.values(TEAMS).map(t => ({
            value: t.key, label: `<img src="${t.logo}" alt="" class="an-team-pill-logo">${t.name}`,
        })),
    ];
    const teamIdx = teamItems.findIndex(it => it.value === currentTeam);
    // Dalla piu' recente: voci e indice dalla STESSA lista, o la capsula
    // mostrerebbe un anno diverso da quello caricato.
    const yearItems = SEASONS_DESC.map(y => ({ value: y, label: y }));
    const yearIdx = SEASONS_DESC.indexOf(String(currentYear));

    const liberi = currentTeam === 'all' ? '' : `
        <button type="button" class="year-pill an-liberi${conLiberi ? ' is-on' : ''}" aria-pressed="${conLiberi}"
            title="Also count the weeks no team in the league had the player (real NFL stats, our scoring)">
            <span class="an-liberi-dot" aria-hidden="true"></span>Unrostered<span class="an-liberi-pts"> pts</span>
        </button>`;
    container.innerHTML = liberi + pickDropdownHTML('team', teamItems, teamIdx) + pickDropdownHTML('year', yearItems, yearIdx);
    container.querySelector('.an-liberi')?.addEventListener('click', () => {
        conLiberi = !conLiberi;
        renderPickRow();
        const m = modelCache[currentYear];
        if (m) render(m);
    });
    bindPickDropdown(container, (id, value) => {
        if (id === 'year') currentYear = value;
        else if (id === 'team') currentTeam = value;
        renderPickRow();
        load();
    });
}

function teamKeyFromRaw(raw) {
    const dn = displayName(raw);
    const team = Object.values(TEAMS).find(t => t.name === dn);
    return team ? team.key : raw;
}

function rawFromTeamKey(draftTeams, teamKey) {
    return Object.keys(draftTeams || {}).find(raw => teamKeyFromRaw(raw) === teamKey) || null;
}

/* ============================================================
   MODEL
   ============================================================ */

export async function buildSeasonModel(year) {
    if (modelCache[year]) return modelCache[year];

    const [fantasy, draft] = await Promise.all([fetchFantasyData(year), fetchDraftData(year)]);
    if (!fantasy?.weeks) return null;

    const players = new Map(); // name -> { name, position, nflTeam, weeks: {wk: {...}} }
    const teamWeeks = {};      // teamKey -> { wk: { starters: [names], bench: [names], score } }
    let lastWeek = 0;
    // Le giornate con almeno un punto: cioe' quelle che Firebase ha davvero
    // archiviato.
    const playedWeeks = new Set();

    // La settimana a venire (segnaposto, punti a zero) NON entra in `weeks`:
    // contata li' dimezzava la media per partita. fetchFantasyData la tiene in
    // `pendingWeeks`; qui le sue rose finiscono in `rec.pending`, che serve al
    // dettaglio di Players per il punteggio live di chi e' in rosa.
    for (const [wkStr, wkData] of Object.entries(fantasy.pendingWeeks || {})) {
        const wk = Number(wkStr);
        for (const m of wkData.matchups || []) {
            for (const side of [m.team1, m.team2]) {
                if (!side?.name) continue;
                const teamKey = teamKeyFromRaw(side.name);
                for (const [list, started] of [[side.starters, true], [side.bench, false]]) {
                    for (const p of list || []) {
                        if (!p?.name) continue;
                        let rec = players.get(p.name);
                        if (!rec) players.set(p.name, rec = { name: p.name, position: p.position_in_team || p.position, nflTeam: p.nfl_team, weeks: {} });
                        (rec.pending ||= {})[wk] = { pts: 0, stats: {}, started, teamKey, opponent: p.opponent || '' };
                    }
                }
            }
        }
    }

    for (const [wkStr, wkData] of Object.entries(fantasy.weeks)) {
        const wk = Number(wkStr);
        for (const m of wkData.matchups || []) {
            for (const side of [m.team1, m.team2]) {
                if (!side?.name) continue;
                const teamKey = teamKeyFromRaw(side.name);
                if (!teamWeeks[teamKey]) teamWeeks[teamKey] = {};
                // L'avversario di giornata: senza, qui dentro il fantacalcio
                // sembra una gara a chi accumula punti invece che un testa a
                // testa, e non si può dire se un record sia meritato.
                const altro = side === m.team1 ? m.team2 : m.team1;
                const tw = teamWeeks[teamKey][wk] = {
                    starters: [], bench: [],
                    score: parseFloat(side.score || 0),
                    opp: altro?.name ? teamKeyFromRaw(altro.name) : null,
                };

                for (const [list, started] of [[side.starters, true], [side.bench, false]]) {
                    for (const p of list || []) {
                        if (!p?.name) continue;
                        let rec = players.get(p.name);
                        if (!rec) players.set(p.name, rec = { name: p.name, position: p.position_in_team || p.position, nflTeam: p.nfl_team, weeks: {} });
                        if (p.position_in_team) rec.position = p.position_in_team;
                        if (p.nfl_team) rec.nflTeam = p.nfl_team;
                        if (parseFloat(p.fantasy_points || 0) !== 0) playedWeeks.add(wk);
                        rec.weeks[wk] = {
                            pts: parseFloat(p.fantasy_points || 0),
                            // La proiezione ESPN di quella giornata: c'e' solo
                            // dal 2026 (vedi data/proiezioni-lega.js), prima e' null.
                            proj: p.projected_points == null || p.projected_points === ''
                                ? null : parseFloat(p.projected_points),
                            stats: p.stats || {},
                            started,
                            teamKey,
                            opponent: p.opponent || '',
                        };
                        (started ? tw.starters : tw.bench).push(p.name);
                    }
                }
                if (wk > lastWeek) lastWeek = wk;
            }
        }
    }

    const config = getSeasonConfig(year);
    const model = {
        year, players, teamWeeks, draft, lastWeek, playedWeeks,
        lastPlayedWeek: playedWeeks.size ? Math.max(...playedWeeks) : 0,
        seasonOver: lastWeek >= config.superBowlWeek,
    };
    modelCache[year] = model;
    return model;
}

/* ============================================================
   AGGREGAZIONI
   ============================================================ */

function sumStats(target, stats) {
    for (const [k, v] of Object.entries(stats || {})) {
        target[k] = (target[k] || 0) + (Number(v) || 0);
    }
}

/**
 * In campo davvero, quella settimana? In bye o infortunato l'archivio ha la
 * riga lo stesso, a zero e senza statistiche. Contarla come partita abbassava
 * la media: Drake Maye 2026, dieci partite e quattro settimane fermo, risultava
 * a 13 punti a partita invece di 18.
 */
const haGiocato = (w) => w.pts !== 0 || Object.values(w.stats || {}).some(v => Number(v));

const partiteGiocate = (rec) => (rec ? Object.values(rec.weeks).filter(haGiocato).length : 0);

// Aggrega un giocatore sulle settimane in cui era su questo roster. `games`
// sono le settimane in rosa, `played` quelle in cui e' sceso in campo.
function aggregateOnTeam(rec, teamKey) {
    const agg = {
        games: 0, played: 0, pts: 0, gamesStarted: 0, playedStarted: 0, ptsStarted: 0,
        stats: {}, firstWeek: null, lastWeekOn: null, weeks: [],
    };
    for (const [wkStr, w] of Object.entries(rec.weeks)) {
        if (w.teamKey !== teamKey) continue;
        const wk = Number(wkStr);
        agg.games++;
        agg.pts += w.pts;
        const incampo = haGiocato(w);
        if (incampo) agg.played++;
        if (w.started) { agg.gamesStarted++; agg.ptsStarted += w.pts; if (incampo) agg.playedStarted++; }
        sumStats(agg.stats, w.stats);
        if (agg.firstWeek === null || wk < agg.firstWeek) agg.firstWeek = wk;
        if (agg.lastWeekOn === null || wk > agg.lastWeekOn) agg.lastWeekOn = wk;
        agg.weeks.push(wk);
    }
    return agg;
}

/**
 * L'aggregato di un giocatore per la vista squadra: le settimane in squadra e,
 * con "+ Unrostered" acceso, quelle in cui non l'aveva nessuno (`liberi`
 * dice quante e quanti punti, per la targhetta). Una settimana "libera" e'
 * una giornata archiviata in cui il giocatore non sta in nessuna rosa della
 * lega e Sleeper ha la sua partita: in bye o infortunato non c'e' partita, e
 * non conta.
 */
function aggVista(rec, teamKey, model, liberi = false) {
    const agg = aggregateOnTeam(rec, teamKey);
    const log = liberi ? giornateLibere[model.year]?.get(rec.name) : null;
    if (!log?.size) return agg;
    const extra = { games: 0, pts: 0 };
    // L'archivio 2019-2025 non ha bersagli, portate e tentativi: nelle
    // settimane in rosa quelle voci si prendono dalla stessa partita, o la
    // riga ne contava solo una parte ("3 tgt · 36 rec").
    const stats = {};
    for (const wk of agg.weeks) sumStats(stats, { ...log.get(wk)?.stats, ...rec.weeks[wk].stats });
    for (const wk of model.playedWeeks) {
        if (rec.weeks[wk]) continue;          // l'aveva una squadra della lega
        const g = log.get(wk);
        if (!g) continue;
        extra.games++;
        extra.pts += g.pts;
        sumStats(stats, g.stats);
    }
    if (!extra.games) return agg;
    return {
        ...agg, stats, liberi: extra,
        games: agg.games + extra.games, played: agg.played + extra.games, pts: agg.pts + extra.pts,
    };
}

const senzaSuffisso = (n) => normName(n).replace(/\s+(jr|sr|ii|iii|iv|v)$/, '');
/** La sigla NFL: l'archivio la lascia vuota per le difese, che restavano senza calendario. */
const squadraNfl = (rec) => rec.nflTeam || (ruoloDi(rec.position) === 'DEF' ? resolveDefAbbrSync(rec.name) : '') || '';
const ruoloDi = (pos) => String(pos || '').toUpperCase().replace('D/ST', 'DEF');

/** L'id Sleeper di un giocatore dal listone di una stagione: nome e ruolo, con
 *  o senza suffisso (Sleeper scrive "Kenneth Walker", la lega "Kenneth Walker III"). */
function idDalListone(listone, nome, ruolo) {
    const n = normName(nome);
    const diretto = listone.get(`${n}|${ruolo}`) || listone.get(`${senzaSuffisso(n)}|${ruolo}`);
    if (diretto) return diretto.playerId || null;
    for (const [k, e] of listone) {
        const [nn, r] = k.split('|');
        if (r === ruolo && senzaSuffisso(nn) === senzaSuffisso(n)) return e.playerId || null;
    }
    return null;
}

/**
 * Le partite una per una, da Sleeper, di questi giocatori in quella stagione:
 * una richiesta per giocatore la prima volta, poi la cache di
 * `getPlayerWeekly`. L'id si cerca nel listone di quell'anno e, se li' non
 * c'e', in quello della stagione a schermo. Chi non risponde resta `null` (la
 * pagina dice che non si sa, e al prossimo giro si riprova); chi risponde
 * senza partite resta una mappa vuota: quell'anno non ha giocato.
 */
async function caricaPartite(anno, giocatori) {
    const mappa = (giornateLibere[anno] ||= new Map());
    const mancano = giocatori.filter(g => !mappa.get(g.name));
    if (!mancano.length) return;
    const anni = [...new Set([String(anno), String(currentYear)])];
    const listoni = await Promise.all(anni.map(y => getSeasonStats(y).catch(() => null)));
    await Promise.all(mancano.map(async ({ name, position }) => {
        const ruolo = ruoloDi(position);
        let id = null;
        for (const l of listoni) if (l && !id) id = idDalListone(l, name, ruolo);
        if (!id) { mappa.set(name, listoni.every(Boolean) ? new Map() : null); return; }
        try {
            const partite = await getPlayerWeekly(id, anno, ruolo);
            mappa.set(name, new Map(partite.filter(g => g.pts != null || g.stats?.gp).map(g => [g.week, {
                pts: Number(g.pts) || 0,
                stats: statsSleeperALega(g.stats),
                opponent: g.opponent ? `${g.isAway ? '@' : ''}${g.opponent}` : '',
            }])));
        } catch { mappa.set(name, null); }
    }));
}

/** Chi compare nella vista di una squadra: passati dalla rosa, rosa di oggi, draft. */
function giocatoriDellaVista(model, teamKey) {
    const nomi = new Set(seasonView(model, teamKey).map(r => r.rec.name));
    for (const n of rosaAttuale(model, teamKey).nomi) nomi.add(n);
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    for (const p of (raw && model.draft.teams[raw]) || []) if (model.players.has(p.name)) nomi.add(p.name);
    return [...nomi].map(n => ({ name: n, position: model.players.get(n)?.position }));
}

/**
 * Lo stesso giocatore nel modello di un'altra stagione. Il nome da solo non
 * basta: "James Cook" e "Travis Etienne" nel 2026 si chiamano "James Cook III"
 * e "Travis Etienne Jr.", e nel confronto risultavano senza un anno prima.
 */
function trovaNelModello(model, name, position) {
    const diretto = model.players.get(name);
    if (diretto) return diretto;
    const nome = senzaSuffisso(name), ruolo = ruoloDi(position);
    for (const rec of model.players.values()) {
        if (senzaSuffisso(rec.name) === nome && ruoloDi(rec.position) === ruolo) return rec;
    }
    return null;
}

/**
 * Le rose di ADESSO, da ESPN, al posto del segnaposto della settimana in corso
 * (`pending`): quello lo scrive l'Action il martedi', prima delle prese del
 * mercoledi', e a meta' settimana mostrava ancora chi era stato tagliato.
 * Stagione chiusa, ESPN muto o draft non fatto: resta Firebase.
 */
async function aggiornaRose(model) {
    if (String(model.year) !== String(CURRENT_SEASON) || model.seasonOver || model.roseVive) return;
    let viva = null;
    try {
        viva = await Promise.race([
            fetchLeagueWeek(model.year),
            new Promise(ok => { setTimeout(ok, 3000, null); }),
        ]);
    } catch { return; }
    if (!viva?.drafted || !viva.matchups?.length || model.playedWeeks.has(viva.week)) return;
    const wk = viva.week;
    const righe = [];
    for (const m of viva.matchups) {
        for (const side of [m.team1, m.team2]) {
            for (const [lista, started] of [[side?.starters, true], [side?.bench, false]]) {
                for (const p of lista || []) {
                    if (p?.name && !p.placeholder) righe.push({ p, started, teamKey: teamKeyFromRaw(side.name) });
                }
            }
        }
    }
    if (!righe.length) return;
    model.roseVive = true;
    for (const rec of model.players.values()) if (rec.pending) delete rec.pending[wk];
    for (const { p, started, teamKey } of righe) {
        let rec = trovaNelModello(model, p.name, p.position_in_team);
        if (!rec) {
            rec = { name: p.name, position: p.position_in_team, nflTeam: p.nfl_team, weeks: {} };
            model.players.set(p.name, rec);
        }
        (rec.pending ||= {})[wk] = { pts: 0, stats: {}, started, teamKey, opponent: p.opponent || '' };
    }
}

/*
 * Il selettore in cima alla vista squadra sceglie la BASE di tutta la riga, non
 * solo della media: partite, punti e media vengono dalla stessa base. Prima
 * cambiava la sola media, e una riga poteva dire "12 G · 180 pt · 22.4 avg" —
 * tre numeri che insieme non tornavano, perché i primi due contavano anche le
 * settimane in panchina e il terzo no.
 */
function avgOf(agg) {
    const g = gamesOf(agg);
    return g ? ptsOf(agg) / g : 0;
}

function ptsOf(agg) {
    return avgMode === 'starter' ? agg.ptsStarted : agg.pts;
}

function gamesOf(agg) {
    return avgMode === 'starter' ? agg.playedStarted : agg.played;
}

/** In ordine dei punti A SCHERMO: con "As starter" la lista restava ordinata
 *  sui punti totali, e i numeri scendevano e risalivano. */
const perPunti = (a, b) => ptsOf(b.agg) - ptsOf(a.agg);

function ptsElsewhere(rec, teamKey) {
    let pts = 0;
    for (const w of Object.values(rec.weeks)) {
        if (w.teamKey !== teamKey) pts += w.pts;
    }
    return pts;
}

function seasonView(model, teamKey, liberi = false) {
    const rows = [];
    for (const rec of model.players.values()) {
        // passato dalla squadra: si guarda sulle sole settimane in squadra
        if (!aggregateOnTeam(rec, teamKey).games) continue;
        rows.push({ rec, agg: aggVista(rec, teamKey, model, liberi) });
    }
    rows.sort((a, b) => b.agg.pts - a.agg.pts);
    return rows;
}

/**
 * La rosa di OGGI. La settimana a venire (il segnaposto che Firebase tiene in
 * `pending`) e' la piu' aggiornata: c'e' dentro anche chi e' stato preso
 * dopo l'ultima giornata giocata, e manca chi e' stato tagliato. Se non c'e'
 * — stagione chiusa, o giornata appena archiviata — vale l'ultima giornata.
 * Nella stagione in corso le rose sono quelle di ESPN (vedi `aggiornaRose`).
 * Ritorna i nomi e la settimana da cui sono presi.
 */
function rosaAttuale(model, teamKey) {
    let settimana = 0;
    for (const rec of model.players.values()) {
        for (const [wk, w] of Object.entries(rec.pending || {})) {
            if (w.teamKey === teamKey && Number(wk) > settimana) settimana = Number(wk);
        }
    }
    const nomi = new Set();
    for (const rec of model.players.values()) {
        const w = settimana ? rec.pending?.[settimana] : rec.weeks[model.lastWeek];
        if (w?.teamKey === teamKey) nomi.add(rec.name);
    }
    return { nomi, settimana: settimana || model.lastWeek, futura: !!settimana };
}

function draftView(model, teamKey, liberi = false) {
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    if (!raw) return null;
    return (model.draft.teams[raw] || []).map(pick => {
        const rec = model.players.get(pick.name);
        const agg = rec ? aggVista(rec, teamKey, model, liberi) : null;
        return { pick, rec, agg };
    });
}

export function marketView(model, teamKey, liberi = false) {
    const draftedNames = new Set();
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    if (raw) for (const p of model.draft.teams[raw] || []) draftedNames.add(p.name);

    const additions = [];
    for (const rec of model.players.values()) {
        if (!aggregateOnTeam(rec, teamKey).games) continue;
        const agg = aggVista(rec, teamKey, model, liberi);
        if (!draftedNames.has(rec.name)) additions.push({ rec, agg });
    }
    additions.sort((a, b) => b.agg.pts - a.agg.pts);
    return { additions, hasDraft: !!raw };
}

/**
 * La miglior formazione con chi e' in rosa ADESSO (a stagione chiusa: la rosa
 * finale), e in panchina tutti gli altri della rosa. Prima pescava fra
 * chiunque fosse passato di qui, e metteva titolare gente tagliata da un pezzo.
 */
function lineupView(model, teamKey, liberi = false) {
    const { nomi, settimana, futura } = rosaAttuale(model, teamKey);
    const pool = [...nomi].map(n => model.players.get(n)).filter(Boolean)
        .map(rec => ({ rec, agg: aggVista(rec, teamKey, model, liberi) }))
        .sort(perPunti);
    const used = new Set();
    const slots = LINEUP_SLOTS.map(({ slot, eligible }) => {
        const best = pool.find(r => !used.has(r.rec.name) && eligible.includes(r.rec.position));
        if (best) used.add(best.rec.name);
        return { slot, row: best || null };
    });
    return { slots, bench: pool.filter(r => !used.has(r.rec.name)), settimana, futura };
}

// Lineup ottimale di una singola settimana dal roster di quella settimana
function optimalWeekPoints(model, teamKey, wk) {
    const tw = model.teamWeeks[teamKey]?.[wk];
    if (!tw) return null;
    return bestLineupPoints(model, [...tw.starters, ...tw.bench], wk);
}

/**
 * I punti della miglior formazione possibile, in una giornata, scegliendo fra
 * i giocatori indicati: il migliore disponibile per ogni slot, in ordine.
 * Conta i punti di quella giornata OVUNQUE il giocatore fosse in rosa nella
 * lega; nelle settimane da svincolato il modello non ha punti, e vale zero.
 */
function bestLineupPoints(model, names, wk) {
    const roster = names
        .map(name => {
            const rec = model.players.get(name);
            const w = rec?.weeks[wk];
            return w ? { name, position: rec.position, pts: w.pts } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.pts - a.pts);

    const used = new Set();
    let total = 0;
    for (const { eligible } of LINEUP_SLOTS) {
        const best = roster.find(p => !used.has(p.name) && eligible.includes(p.position));
        if (best) { used.add(best.name); total += best.pts; }
    }
    return total;
}

/**
 * I quattro numeri in cima alla vista squadra.
 *
 * Contano la SOLA REGULAR SEASON, come la classifica e come il record qui
 * sotto: prima i punti includevano playoff e Super Bowl, e la stessa pagina
 * mostrava 2282 punti sopra un record 6-9 che quelle giornate non le contava.
 * I punti di post-season non spariscono — escono a parte in `po`, e a schermo
 * stanno accanto al numero col colore dei playoff.
 */
export function pointsComparison(model, teamKey) {
    const cfg = getSeasonConfig(model.year);
    const vuoto = () => ({ real: 0, optimal: 0, drafted: 0 });
    const reg = vuoto(), po = vuoto();
    let worstMiss = null; // miglior prestazione lasciata in panchina

    for (const wkStr of Object.keys(model.teamWeeks[teamKey] || {})) {
        const wk = Number(wkStr);
        const dove = wk > cfg.regularSeasonWeeks ? po : reg;
        const tw = model.teamWeeks[teamKey][wk];
        let realWk = 0;
        for (const name of tw.starters) realWk += model.players.get(name)?.weeks[wk]?.pts || 0;
        dove.real += realWk;

        const opt = optimalWeekPoints(model, teamKey, wk);
        dove.optimal += opt !== null ? opt : realWk;

        // Il "worst miss" sta sotto ai quattro numeri e deve parlare della
        // stessa stagione: una panchina sbagliata al Super Bowl non appartiene
        // a un conto che i playoff non li conta.
        if (dove === reg) {
            for (const name of tw.bench) {
                const rec = model.players.get(name);
                const w = rec?.weeks[wk];
                if (w && (!worstMiss || w.pts > worstMiss.pts)) {
                    // il ruolo serve ad abbreviare il nome: senza, una difesa
                    // diventerebbe "S. Seahawks" invece di "Seahawks"
                    worstMiss = { name, wk, pts: w.pts, position: rec.position };
                }
            }
        }
    }

    /*
     * "Drafted team": quanti punti avrebbe fatto la squadra schierando, ogni
     * giornata che ha giocato, la MIGLIOR formazione possibile coi soli
     * giocatori che aveva draftato — e con i loro punti di quella giornata
     * ovunque fossero, anche in un'altra squadra della lega dopo un taglio o
     * uno scambio. E' la stessa misura di "Optimal", costruita sul draft
     * invece che sulla rosa vera, quindi i due numeri si confrontano.
     *
     * Prima era la somma di tutti i punti dei draftati — titolari, panchina e
     * settimane altrove — e si confrontava con "Real points", che contano i
     * soli titolari: due basi diverse accanto.
     */
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    if (raw) {
        const draftati = (model.draft.teams[raw] || []).map(p => p.name);
        for (const wkStr of Object.keys(model.teamWeeks[teamKey] || {})) {
            const wk = Number(wkStr);
            (wk > cfg.regularSeasonWeeks ? po : reg).drafted += bestLineupPoints(model, draftati, wk);
        }
    }

    return {
        real: reg.real,
        drafted: raw ? reg.drafted : null,
        optimal: reg.optimal,
        benchLost: reg.optimal - reg.real,
        worstMiss,
        po: {
            real: po.real,
            drafted: raw ? po.drafted : null,
            optimal: po.optimal,
            benchLost: po.optimal - po.real,
        },
    };
}

/* ============================================================
   FORMAT HELPERS
   ============================================================ */

export const fmt = (n, dec = 0) => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });

export function keyStatLine(position, s) {
    if (!s) return '';
    // Il volume (completi/tentati, portate, bersagli) solo quando il dato c'e':
    // lo scraper ESPN lo scrive dal 2026, lo storico 2019-2025 non l'ha, e
    // "0/0 comp" su una partita vecchia sarebbe un numero inventato.
    const c = (v) => v != null;
    switch (position) {
        case 'QB': {
            const parts = [`${fmt(s.pass_yds)} pass yds`, `${fmt(s.pass_td)} TD`, `${fmt(s.pass_int)} INT`];
            if (c(s.pass_att)) parts.unshift(`${fmt(s.pass_comp || 0)}/${fmt(s.pass_att)} comp`);
            if (s.rush_yds) parts.push(c(s.rush_att) ? `${fmt(s.rush_att)} att, ${fmt(s.rush_yds)} rush yds` : `${fmt(s.rush_yds)} rush yds`);
            return parts.join(' · ');
        }
        case 'RB': {
            const parts = [`${fmt(s.rush_yds)} rush yds`, `${fmt(s.rush_td)} TD`];
            if (c(s.rush_att)) parts.unshift(`${fmt(s.rush_att)} att`);
            if (s.rec || s.targets) {
                parts.push(c(s.targets)
                    ? `${fmt(s.targets)} tgt, ${fmt(s.rec || 0)} rec, ${fmt(s.rec_yds || 0)} yds`
                    : `${fmt(s.rec)} rec, ${fmt(s.rec_yds)} yds`);
            }
            return parts.join(' · ');
        }
        case 'WR':
        case 'TE': {
            const parts = [`${fmt(s.rec)} rec`, `${fmt(s.rec_yds)} yds`, `${fmt(s.rec_td)} TD`];
            if (c(s.targets)) parts.unshift(`${fmt(s.targets)} tgt`);
            if (s.rush_yds) parts.push(c(s.rush_att) ? `${fmt(s.rush_att)} att, ${fmt(s.rush_yds)} rush yds` : `${fmt(s.rush_yds)} rush yds`);
            return parts.join(' · ');
        }
        case 'K': {
            const fg = (s.fg_0_19 || 0) + (s.fg_20_29 || 0) + (s.fg_30_39 || 0) + (s.fg_40_49 || 0) + (s.fg_50_plus || 0);
            const parts = [`${fmt(fg)} FG`, `${fmt(s.pat_made)} PAT`];
            if (s.fg_50_plus) parts.push(`${fmt(s.fg_50_plus)} from 50+`);
            return parts.join(' · ');
        }
        case 'DEF': {
            return [`${fmt(s.sack)} sack`, `${fmt((s.def_int || 0) + (s.fum_rec || 0))} TO`, `${fmt(s.def_td)} TD`].join(' · ');
        }
        default:
            return '';
    }
}

export function headshotImg(rec, cls = 'an-headshot', extra = '') {
    // `extra`: attributi che dipendono dal posto in cui la foto finisce e non
    // dal giocatore — in Waivers la riga della griglia, che cambia a ogni
    // mossa. Senza, quella pagina dovrebbe rifarsi l'img per conto suo, e due
    // copie dello stesso markup prima o poi divergono.
    return `<img src="images/fallback-player.svg" class="${cls} an-img" loading="lazy" ${extra}
        data-player-name="${rec.name}" data-team="${rec.nflTeam || ''}" data-pos="${rec.position || ''}" alt="${rec.name}">`;
}

/**
 * Il nome di un giocatore in due versioni, e il CSS sceglie: intero su schermo
 * largo, sul telefono l'iniziale puntata e il cognome completo ("J.
 * Smith-Njigba"). Intero andava a capo o finiva tagliato coi puntini, e il
 * cognome e' la parte che si riconosce. Le difese restano come sono: il loro
 * "nome" e' la citta'.
 */
export function nomeGiocatore(name, pos = '') {
    const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const intero = String(name || '').trim();
    const parti = intero.split(/\s+/);
    const ruolo = String(pos || '').toUpperCase();
    if (parti.length < 2 || ruolo === 'DEF' || ruolo === 'D/ST') return esc(intero);
    const corto = `${parti[0][0]}. ${parti.slice(1).join(' ')}`;
    return `<span class="an-nm-l">${esc(intero)}</span><span class="an-nm-c">${esc(corto)}</span>`;
}

export function posBadge(position) {
    const posClass = `pos-${(position || '').toLowerCase().replace('/', '')}`;
    return `<span class="player-pos ${posClass}">${position || '—'}</span>`;
}

// Rank (1-3) di ogni giocatore all'interno del proprio ruolo, per punti totali stagionali
// in TUTTA la lega (non per singolo team): il Top1 di un ruolo è unico per anno,
// indipendentemente da quale team lo abbia in roster.
function leaguePositionRanks(model) {
    const totals = new Map(); // name -> { position, pts }
    for (const rec of model.players.values()) {
        let pts = 0;
        for (const w of Object.values(rec.weeks)) pts += w.pts;
        if (pts > 0) totals.set(rec.name, { position: rec.position, pts });
    }
    const byPos = {};
    for (const [name, t] of totals) {
        if (!byPos[t.position]) byPos[t.position] = [];
        byPos[t.position].push({ name, pts: t.pts });
    }
    const ranks = new Map();
    for (const pos in byPos) {
        const sorted = byPos[pos].sort((a, b) => b.pts - a.pts);
        sorted.slice(0, 3).forEach((r, i) => ranks.set(r.name, i + 1));
    }
    return ranks;
}

function topBadge(name, ranks) {
    const rank = ranks.get(name);
    if (!rank) return '';
    return `<span class="an-badge an-badge-top an-badge-top${rank}">Top ${rank}</span>`;
}

// Round di draft (snake) per ogni pick del team
function draftRoundLookup(model, teamKey) {
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    const map = new Map();
    if (!raw) return map;
    const numTeams = Object.keys(model.draft.teams).length || 1;
    for (const p of model.draft.teams[raw] || []) {
        map.set(p.name, Math.ceil(p.pick / numTeams));
    }
    return map;
}

function roundBadge(round) {
    if (!round) return '';
    return `<span class="an-badge an-badge-round">R${round}</span>`;
}

/**
 * Verdetto di draft di una squadra: chi era destinato a partire titolare
 * (`attesi`), chi ci è arrivato davvero (`titolari`, la formazione migliore
 * ricavabile dalle sole pick) e chi è stato draftato (`draftati`).
 *
 * Sta qui e non dentro la tabella perché le targhette flop/steal compaiono in
 * più punti della pagina — tabelle di confronto e liste della vista squadra —
 * e devono dire tutte la stessa cosa.
 */
function draftIntent(model, teamKey) {
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    if (!raw) return null;
    const picks = (model.draft.teams[raw] || []).map(pick => {
        const rec = model.players.get(pick.name);
        return {
            name: pick.name, pick: pick.pick,
            pos: rec?.position || pick.position,
            pts: rec ? seasonTotalPts(rec) : 0,
            games: partiteGiocate(rec),
        };
    });
    return {
        attesi: intendedStarters(picks),
        titolari: new Set(assignLineup(picks, 'drafted').starters.filter(Boolean).map(p => p.name)),
        draftati: new Set(picks.map(p => p.name)),
    };
}

/** 'flop' | 'steal' | null. Kicker e difese non hanno né l'uno né l'altro. */
function draftVerdict(intent, name, pos) {
    if (!intent || !RUOLI_DRAFTABILI.has((pos || '').toUpperCase())) return null;
    if (!intent.draftati.has(name)) return null;   // preso in corsa: non c'era un'intenzione
    const atteso = intent.attesi.has(name);
    const titolare = intent.titolari.has(name);
    if (atteso && !titolare) return 'flop';
    if (!atteso && titolare) return 'steal';
    return null;
}

function verdictBadge(intent, name, pos) {
    const v = draftVerdict(intent, name, pos);
    if (!v) return '';
    return v === 'flop'
        ? '<span class="an-badge an-badge-flop" title="Drafted to start, ended up on the bench">Flop</span>'
        : '<span class="an-badge an-badge-steal" title="Drafted as a backup, ended up starting">Steal</span>';
}

/* ============================================================
   RENDER
   ============================================================ */

async function load() {
    const wrap = document.getElementById('analysis-content');
    if (!wrap) return;
    wrap.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading ${currentYear}…</p></div>`;

    let model;
    try {
        // La calibrazione della probabilita' di vittoria serve al blocco
        // delle proiezioni; e' un file piccolo e non fallisce mai (al
        // massimo da' il ripiego incorporato).
        [model, calibWP] = await Promise.all([buildSeasonModel(currentYear), getWinProbCalib()]);
    } catch (e) {
        console.error('Analysis load error:', e);
        wrap.innerHTML = `<div class="empty-state"><p class="empty-state-text">Could not load the season: ${e.message}</p></div>`;
        return;
    }
    if (!model) {
        wrap.innerHTML = `<div class="empty-state"><p class="empty-state-text">No data for the ${currentYear} season</p></div>`;
        return;
    }

    if (currentTeam !== 'all') await aggiornaRose(model);
    if (modelCache[currentYear] !== model) return;   // nel frattempo si e' cambiato anno
    render(model);
}

// Ogni disegno ha un gettone: cambiando tab mentre il precedente sta ancora
// scaricando, quello vecchio si ferma invece di scrivere sopra al nuovo.
let giroDisegno = 0;

async function render(model) {
    const giro = ++giroDisegno;
    const wrap = document.getElementById('analysis-content');

    if (currentTeam === 'all') {
        wrap.innerHTML = renderLeagueView(model);
        montaStoria(wrap.querySelector('#an-story'), model);
        montaValoreDraft(wrap.querySelector('#an-draft-value'), model);
        aggiungiRisposte(wrap.querySelector('.an-league'), model);
        bindCharts(wrap);
        bindLeaderControls(wrap, model);
        bindRoleDistControls(wrap, model);
        hydrateImages();
        // L'Injury Report sta solo nella vista squadra: qui erano quattro
        // tabelloni uno dietro l'altro, e per leggerne uno andavano scorsi
        // tutti. Vedi `loadTeamInjuryReport`.
        // Il Best Available e' emigrato in #leaders (sezione Players): la
        // stessa lista stava in fondo a una pagina che parla d'altro.
        return;
    }

    const kpi = pointsComparison(model, currentTeam);

    // La sezione si tinge del colore della squadra scelta: sottotitoli,
    // pastiglie accese e accenti smettono di essere tutti rossi e diventano
    // "di chi si sta guardando". Con "League" la variabile non c'e' e vale il
    // rosso di sempre.
    tintaSquadra(currentTeam);

    // Passando a una stagione senza proiezioni la tab sparisce: si torna
    // all'andamento invece di restare su una tab che non c'e'.
    const tabs = tabsDi(model);
    if (!tabs.some(t => t.id === currentTab)) currentTab = 'trend';

    const tabsHtml = `
        <div class="ghiera an-ghiera">
            <div class="an-tabs ghiera-riga">
                ${tabs.map(t => `<button class="year-pill an-tab${t.id === currentTab ? ' active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}
            </div>
        </div>`;

    // Media e legenda dei badge riguardano le tabelle giocatori: nella tab
    // dell'andamento non c'è né una tabella né un badge, quindi non si mostrano.
    const controlsHtml = currentTab === 'trend' || currentTab === 'proj' ? '' : `
        <div class="an-controls">
            <div class="an-avg-toggle">
                <span class="an-avg-label">Based on:</span>
                <button class="an-avg-pill${avgMode === 'total' ? ' active' : ''}" data-avg="total">Total</button>
                <button class="an-avg-pill${avgMode === 'starter' ? ' active' : ''}" data-avg="starter">As starter</button>${
        currentTab === 'compare' ? `
                <button class="an-avg-pill${avgMode === 'nfl' ? ' active' : ''}" data-avg="nfl">Full NFL season</button>` : ''}
            </div>
            <details class="an-legend-box">
                <summary>What do the labels mean?</summary>
                <ul class="an-legend-list">
                    <li><span class="an-badge an-badge-round">R1</span> Draft round in which they were picked (R1 = first round).</li>
                    <li><span class="an-badge an-badge-top an-badge-top1">Top 1</span> Best 1st/2nd/3rd of their position across the whole league that year.</li>
                    ${currentTab === 'compare' ? `<li><span class="an-badge an-badge-in">Added W5</span> In-season pickup: week they joined the roster.</li>
                    <li><span class="an-badge an-badge-drop">Dropped W9</span> Left the roster after that week (<b>Traded</b> if another team had him the week after).</li>
                    ` : ''}<li><span class="an-badge an-badge-steal">Steal</span> Drafted as a backup, ended up starting. <span class="an-badge an-badge-flop">Flop</span> is the opposite.</li>
                    <li><span class="an-badge an-badge-injury an-badge-injury--questionable">Questionable · DNP</span> Injury report status for that week (open a row to see it). "DNP" means we confirmed from the official game roster that the player did NOT play that week, despite the report tag — the report itself only shows the pre-game (Friday) designation, never the real outcome.</li>
                    <li><span class="an-badge an-badge-injury an-badge-injury--ir">IR 13W</span> Weeks spent on injured reserve. This comes from the weekly NFL roster, not the injury report: a season-ending injury stops appearing on the report altogether, so these were the absences nothing else could see. <span class="an-badge an-badge-injury an-badge-injury--reserve">RES</span> is a reserve list whose reason the source doesn't record.</li>
                    <li><span class="an-badge an-badge-bench" style="opacity:.55">Unrostered</span> <b>12,34<sup>*</sup></b> No fantasy team had this player that week. Where we could, the number is filled in and marked with an asterisk: real NFL stats for that week, scored with our league's rules — never an official league number, since nobody rostered it.</li>
                    <li><b>G</b> = games he played while on this roster: byes and weeks out injured don't count · <b>Avg</b> = points per game played (see selector above).</li>
                </ul>
            </details>
        </div>`;

    // `.an-tv`: la vista squadra parla con la voce della storia di League
    // (titoli in chiaro, note non in corsivo, numeri in Archivo Black).
    wrap.innerHTML = `<div class="an-tv">${renderKpi(kpi) + tabsHtml + controlsHtml}<div class="an-view" id="an-view"><div class="loading-state"><div class="spinner"></div><p>Loading...</p></div></div></div>`;
    // sul telefono le tab stanno su una ghiera (js/ui/ghiera.js)
    montaGhiera(wrap.querySelector('.an-tabs'), { voce: '.an-tab' });

    // Il confronto le vuole per due stagioni, e "Full NFL season" le usa
    // anche a interruttore spento.
    const confronto = currentTab === 'compare';
    if ((conLiberi && TAB_LIBERI.includes(currentTab)) || (confronto && avgMode === 'nfl')) {
        const chi = giocatoriDellaVista(model, currentTeam);
        const prima = String(Number(currentYear) - 1);
        const anni = confronto && SEASONS.includes(prima) ? [model.year, prima] : [model.year];
        await Promise.all(anni.map(y => caricaPartite(y, chi)));
        if (giro !== giroDisegno) return;
    }

    let viewHtml = '';
    switch (currentTab) {
        case 'trend': viewHtml = renderTrendTab(model); break;
        case 'season': viewHtml = renderSeasonTab(model); break;
        case 'draft': viewHtml = renderDraftTab(model); break;
        case 'market': viewHtml = renderMarketTab(model); break;
        case 'lineup': viewHtml = renderLineupTab(model); break;
        case 'proj': viewHtml = renderProjTab(model); break;
        case 'compare': {
            const prevModel = await getPreviousModel(currentYear);
            if (giro !== giroDisegno) return;
            viewHtml = renderCompareTab(model, prevModel);
            break;
        }
    }

    const viewEl = document.getElementById('an-view');
    if (viewEl) {
        viewEl.innerHTML = viewHtml;
        bindCharts(viewEl); // crosshair e tooltip anche sulle curve della squadra
        bindRoleDistControls(viewEl, model, currentTeam);
        legaMercato(viewEl);
        if (currentTab === 'trend') {
            montaStoriaSquadra(viewEl.querySelector('#an-tstory'), model, currentTeam);
            aggiungiRisposte(viewEl, model, risposteSquadra(model, currentTeam));
            loadTeamInjuryReport(viewEl, model, currentTeam); // async
            loadUpgrades(viewEl, model, currentTeam);         // async
        }
        if (currentTab === 'draft') montaScelte(viewEl.querySelector('#an-scelte'), model); // async
        if (['season', 'draft', 'market', 'lineup'].includes(currentTab)) loadPlayerInjuryBadges(viewEl, model); // async
    }
    hydrateImages();
}

async function getPreviousModel(year) {
    const prevYear = String(Number(year) - 1);
    if (!SEASONS.includes(prevYear)) return null;
    try {
        return await buildSeasonModel(prevYear);
    } catch (e) {
        console.error('Errore caricamento anno precedente:', e);
        return null;
    }
}

/**
 * I quattro numeri di stagione. Sopra a destra di ognuno, in oro come la
 * graffa dei playoff qui sotto, quanto ci aggiunge la post-season: il numero
 * grande resta quello confrontabile con la classifica, e chi vuole il totale
 * lo somma con l'occhio.
 */
function renderKpi(kpi) {
    const missHtml = kpi.worstMiss
        ? `<div class="an-kpi-note">Worst miss: <b>${kpi.worstMiss.name}</b> — ${fmt(kpi.worstMiss.pts, 2)} pt left on the bench (W${kpi.worstMiss.wk})</div>`
        : '';
    // Zero non si scrive: una squadra fuori dai playoff avrebbe portato
    // quattro "+0" che non dicono niente.
    const extra = (v) => (v ? `<span class="an-kpi-po" title="Playoffs and Super Bowl, not counted in the number">+${fmt(Math.abs(v))}</span>` : '');
    const stat = (valore, etichetta, piu, cls = '') => `
        <div class="summary-stat${cls}">
            ${extra(piu)}
            <div class="summary-stat-value">${valore}</div>
            <div class="summary-stat-label">${etichetta}</div>
        </div>`;
    return `
    <div class="stats-summary an-kpi">
        ${stat(fmt(kpi.real), 'Real Points', kpi.po?.real)}
        ${stat(kpi.drafted !== null ? fmt(kpi.drafted) : '—', 'Drafted Team Points', kpi.po?.drafted)}
        ${stat(fmt(kpi.optimal), 'Optimal Lineup Points', kpi.po?.optimal)}
        ${stat(`−${fmt(kpi.benchLost)}`, 'Points Left on the Bench', kpi.po?.benchLost, ' summary-stat--accent')}
    </div>
    ${missHtml}`;
}

/** Come sta andando la stagione di QUESTA squadra: tutto in una tab sua. */
function renderTrendTab(model) {
    // Il wrapper va aggiunto solo se c'è davvero un grafico dentro: altrimenti
    // un <div> vuoto ma non-empty-string manda in tilt il controllo qui sotto,
    // che si aspetta la stringa vuota quando non c'è niente da mostrare.
    const roleDist = blockRoleDist(model, currentTeam);
    const edge = teamEdgeHTML(model, currentTeam);
    const blocchi = teamLuckHTML(model, currentTeam)
        + teamFormHTML(model, currentTeam)
        + edge
        // I rinforzi rispondono alla domanda che il grafico qui sopra pone, e
        // stanno subito sotto. Vuoti se la squadra non è sotto media da
        // nessuna parte, quindi il div resta e si riempie (o no) in async.
        + (edge ? '<div id="an-upgrade-wrap"></div>' : '')
        + (roleDist ? `<div id="an-roledist-wrap">${roleDist}</div>` : '')
        + teamEfficiencyHTML(model, currentTeam);
    if (!blocchi) return emptyState('The season has not started yet');
    // L'infortunio non dipende dalle giornate giocate, solo dal draft: si carica
    // a parte (async) solo se c'è già una rosa da controllare.
    const conDraft = !!rawFromTeamKey(model.draft?.teams, currentTeam);
    // In cima la stagione della squadra raccontata (js/ui/analysis-story.js,
    // montaStoriaSquadra); sotto, dal titolo "The details", i blocchi di sempre.
    return `<div id="an-tstory" class="ls"></div><h2 class="an-league-part">The details</h2>`
        + blocchi + (conDraft ? `<div id="an-injury-team-wrap" class="an-rule"></div>` : '');
}

function renderSeasonTab(model) {
    const { nomi, settimana, futura } = rosaAttuale(model, currentTeam);
    // Anche chi non ha ancora giocato una giornata qui (preso questa
    // settimana): e' in rosa, e deve esserci.
    const tutti = tuttiDellaStagione(model, currentTeam, conLiberi);
    if (!tutti.length) return emptyState('No player found for this team');
    const gruppi = {
        oggi: tutti.filter(r => nomi.has(r.rec.name)),
        via: tutti.filter(r => !nomi.has(r.rec.name)),
        tutti,
    };
    const rows = gruppi[rosaFiltro];
    const t = targhettiere(model);
    const n = rows.length;
    const top = rows[0];
    const capo = top && ptsOf(top.agg) > 0 ? `${top.rec.name} ${rosaFiltro === 'via' ? 'brought the most' : 'leads'} with ${fmt(ptsOf(top.agg), 0)} points` : '';
    const presi = rows.filter(r => !t.draftati.has(r.rec.name)).length;
    const partiti = rows.filter(r => r.agg.gamesStarted).length;
    const frase = {
        oggi: `${capo ? `${capo}. ` : ''}${t.draftati.size ? `${presi || 'None'} of the ${n} came after the draft` : `${n} players on the roster`}.`,
        via: n ? `${n} player${n > 1 ? 's' : ''} left during the season${capo ? `: ${capo}` : ''}.` : 'Nobody has left the roster this season.',
        tutti: `${n} players used${model.seasonOver ? '' : ' so far'}, ${partiti} of them as a starter at least once.`,
    }[rosaFiltro];
    const titolo = {
        oggi: model.seasonOver ? 'Final roster' : `Current roster${futura ? ` · Week ${settimana}` : ''}`,
        via: 'No longer here',
        tutti: 'Every player this season',
    }[rosaFiltro];
    const pillola = (id, testo) => `<button class="an-avg-pill${rosaFiltro === id ? ' active' : ''}" data-rosa="${id}" aria-pressed="${rosaFiltro === id}">${testo}<small>${gruppi[id].length}</small></button>`;
    return `
    ${sottoTitolo({ oggi: 'roster-attuale', via: 'roster-passati', tutti: 'roster-tutti' }[rosaFiltro], titolo, 'an-sub-title--q')}
    <p class="an-lead">${frase}</p>
    <div class="an-avg-toggle sq-filtro">${pillola('oggi', model.seasonOver ? 'Final roster' : 'On the roster')}${pillola('via', 'Gone')}${pillola('tutti', 'Everyone')}</div>
    ${n ? listaGiocatori(model, rows, (rec) => `${t.giro(rec)} ${t.valore(rec)}`, { via: rosaFiltro === 'tutti' ? (rec) => !nomi.has(rec.name) : null }) : ''}`;
}

/** Tutti quelli passati dalla rosa quest'anno: chi c'e' oggi e chi se n'e' andato. */
function tuttiDellaStagione(model, teamKey, liberi) {
    const rows = seasonView(model, teamKey, liberi);
    // chi e' arrivato questa settimana non ha ancora una giornata qui, ma c'e'
    for (const n of rosaAttuale(model, teamKey).nomi) {
        const rec = model.players.get(n);
        if (rec && !rows.some(r => r.rec.name === n)) rows.push({ rec, agg: aggVista(rec, teamKey, model, liberi) });
    }
    return rows.sort(perPunti);
}

/**
 * Le targhette di una riga, le stesse in tutte le tab: giro di draft, arrivo in
 * corsa, uscita, Top di ruolo e verdetto sulla scelta. Prima ogni tab aveva la
 * sua versione, e la stessa persona era "Traded" in una e "Dropped" in un'altra.
 *
 * Scambio = la settimana dopo l'aveva gia' un'altra squadra della lega. Chi
 * viene tagliato e ripreso piu' avanti da un'altra e' stato tagliato.
 */
function targhettiere(model) {
    const raw = rawFromTeamKey(model.draft?.teams, currentTeam);
    const draftati = new Set(((raw && model.draft.teams[raw]) || []).map(p => p.name));
    const rounds = draftRoundLookup(model, currentTeam);
    const ranks = leaguePositionRanks(model);
    const intent = draftIntent(model, currentTeam);
    const { nomi, settimana } = rosaAttuale(model, currentTeam);
    return {
        draftati, nomi, settimana,
        giro: (rec) => roundBadge(rounds.get(rec.name)),
        arrivo: (rec, agg) => {
            const da = agg.firstWeek ?? settimana;
            if (raw && !draftati.has(rec.name)) return `<span class="an-badge an-badge-in">Added W${da}</span>`;
            return da > 1 ? `<span class="an-badge an-badge-in">Since W${da}</span>` : '';
        },
        uscita: (rec, agg) => {
            if (nomi.has(rec.name) || agg.lastWeekOn == null) return '';
            const dopo = rec.weeks[agg.lastWeekOn + 1] || rec.pending?.[agg.lastWeekOn + 1];
            const altra = dopo?.teamKey && dopo.teamKey !== currentTeam ? TEAMS[dopo.teamKey]?.name || 'another team' : '';
            return `<span class="an-badge an-badge-drop"${altra ? ` title="To ${altra}"` : ''}>${altra ? 'Traded' : 'Dropped'} after W${agg.lastWeekOn}</span>`;
        },
        valore: (rec) => `${topBadge(rec.name, ranks)} ${verdictBadge(intent, rec.name, rec.position)}`,
    };
}

/**
 * Le righe dei giocatori: chi e', la sua stagione giornata per giornata, partite
 * e punti. La striscia dice da sola quando e' arrivato, quando e' andato via,
 * se partiva titolare e quanto ha fatto: prima erano quattro targhette.
 */
function listaGiocatori(model, rows, badge, { titolo = 'Player', via = null } = {}) {
    const col = colonneStagione(model.year);
    const log = conLiberi ? giornateLibere[model.year] : null;
    const strisce = rows.map(({ rec }) => giornateDi(rec, currentTeam, col, log?.get(rec.name)));
    const max = scalaStrisce(strisce);
    const opz = { ultima: model.lastWeek, colore: TEAM_PALETTE[currentTeam]?.bright, teams: TEAMS, fmt };
    return `
    ${legendaStrisce(strisce)}
    <div class="an-list-head an-list-head-striscia">
        <span></span><span>${titolo}</span>${testaStriscia(col)}<span>G</span><span>Points</span><span>Avg</span><span></span>
    </div>
    ${rows.map(({ rec, agg }, i) => playerRow(rec, agg, badge(rec, agg), strisciaHTML(rec.name, strisce[i], max, opz), via?.(rec))).join('')}`;
}

function playerRow(rec, agg, extraBadge, striscia, via = false) {
    // Con "+ Unrostered" la riga dichiara quanto del totale viene da li'.
    if (agg.liberi && avgMode !== 'starter') {
        extraBadge += ` <span class="an-badge an-badge-liberi" title="${agg.liberi.games} week${agg.liberi.games === 1 ? '' : 's'} no team in the league had him: real NFL stats, our scoring">+${fmt(agg.liberi.pts, 1)} unrostered · ${agg.liberi.games} G</span>`;
    }
    return `
    <div class="an-player-row an-row-striscia${via ? ' is-via' : ''}" data-player="${encodeURIComponent(rec.name)}">
        ${headshotImg(rec)}
        <span class="sq-chi">
            <span class="an-player-name">${nomeGiocatore(rec.name, rec.position)} ${posBadge(rec.position)} ${extraBadge}</span>
            <span class="an-keystats">${keyStatLine(rec.position, agg.stats)}</span>
        </span>
        ${striscia}
        <span class="an-cell">${gamesOf(agg)}</span>
        <span class="an-cell an-pts">${fmt(ptsOf(agg), 2)}<small class="an-sotto">${gamesOf(agg)} G · ${fmt(avgOf(agg), 1)}</small></span>
        <span class="an-cell">${gamesOf(agg) ? fmt(avgOf(agg), 1) : '—'}</span>
        <span class="an-chevron">›</span>
    </div>
    <div class="an-week-drill" data-drill="${encodeURIComponent(rec.name)}" hidden></div>`;
}

function renderDraftTab(model) {
    const picks = draftView(model, currentTeam, conLiberi);
    if (!picks) return emptyState(`Draft data not available for ${currentYear}`);

    const t = targhettiere(model);
    const numero = new Map(picks.map(p => [p.pick.name, p.pick.pick]));
    const righe = picks.filter(p => p.rec && p.agg?.games);
    const mai = picks.filter(p => !righe.includes(p)).map(p => `#${p.pick.pick} ${p.pick.name}`);
    return `
    ${sottoTitolo('scelte-squadra', 'What each pick has returned', 'an-sub-title--q')}
    <div id="an-scelte"><p class="an-footnote">Loading…</p></div>
    ${sottoTitolo('scelte-giornate', 'Their season, week by week')}
    ${listaGiocatori(model, righe, (rec) => `<span class="an-pick-num">#${numero.get(rec.name)}</span> ${t.valore(rec)}`, { titolo: 'Pick · Player' })}
    ${mai.length ? `<p class="an-footnote">Never on this roster on a game day: ${mai.join(', ')}.</p>` : ''}`;
}

/**
 * Le scelte di questa squadra contro quello che la stessa scelta rende di
 * solito: gli stessi conti di "Draft: Value per Pick" della vista League.
 */
async function montaScelte(el, model) {
    if (!el) return;
    const key = currentTeam;
    const scelte = scelteDraft(model).filter(p => p.teamKey === key);
    const giornate = model.playedWeeks.size;
    if (!scelte.length || !giornate) { el.innerHTML = '<p class="an-footnote">The season has not started yet.</p>'; return; }
    try {
        const [curva, mancano] = await Promise.all([getDraftExpected(), puntiDaSvincolato(model, scelte)]);
        if (!el.isConnected) return;
        if (!curva) throw new Error('draft_expected.json');
        const c = contiDraft(scelte, curva, giornate, Object.values(TEAMS).map(t => ({ key: t.key, name: t.name })));
        const motivi = new Map(c.delusioni.map(p => [p.name, motivo(p, giornate)]));
        el.innerHTML = `
            <p class="an-lead">${rispostaScelte(c.righe, fmt)}</p>
            ${sceltePronteHTML(c.righe, motivi, { fmt, nome: nomeInRiga, colore: TEAM_PALETTE[key]?.bright })}
            <p class="an-footnote">The bar counts what the player scored on any of our four rosters, plus the last ${ATTESA_SVINCOLATO} weeks before
                someone picked him up again. The mark is the median return of that pick and the ones around it after ${giornate} weeks,
                in the ${curva.from}–${curva.to} drafts, whatever the position: quarterbacks usually end up above it, tight ends and
                defenses below.${mancano.length ? ` The weeks without a team could not be loaded for ${escAttr(mancano.join(', '))}.` : ''}</p>`;
    } catch (e) {
        console.error('Draft picks error:', e);
        if (el.isConnected) el.innerHTML = '<p class="an-footnote">Could not load what each pick usually returns. Reload the page to try again.</p>';
    }
}

/** Il nome in una riga stretta: sul telefono di una difesa resta il soprannome. */
function nomeInRiga(n, pos) {
    return pos === 'DEF'
        ? `<span class="an-nm-l">${escAttr(n)}</span><span class="an-nm-c">${escAttr(nomeCorto({ name: n, pos }))}</span>`
        : nomeGiocatore(n, pos);
}

function renderMarketTab(model) {
    const { additions, hasDraft } = marketView(model, currentTeam, conLiberi);
    const t = targhettiere(model);
    const rosa = [...t.nomi].map(n => model.players.get(n)).filter(Boolean)
        .map(rec => ({ rec, agg: aggVista(rec, currentTeam, model, conLiberi) })).sort(perPunti);
    // chi e' arrivato questa settimana non ha ancora una giornata, ma e' un innesto
    for (const { rec, agg } of rosa) {
        if (t.draftati.has(rec.name) || additions.some(a => a.rec === rec)) continue;
        additions.push({ rec, agg });
    }
    additions.sort(perPunti);

    const additionsHtml = additions.length ? `
        ${sottoTitolo('pickups', `In-season pickups${hasDraft ? '' : ' (draft not available)'}`)}
        ${listaGiocatori(model, additions, (rec) => `${t.giro(rec)} ${t.valore(rec)}`)}
        ${conLiberi ? '' : '<p class="an-footnote">The weeks nobody had him are left out: turn on <b>Unrostered</b> to add them.</p>'}
    ` : `<h3 class="an-sub-title">In-season pickups</h3>${emptyState('No pickups: roster unchanged from the draft')}`;

    const finalHtml = rosa.length ? `
        ${sottoTitolo('roster-finale', model.seasonOver ? 'Final roster' : `Current roster · Week ${t.settimana}`)}
        <div class="an-final-roster">
            ${rosa.map(({ rec, agg }) => `
            <span class="an-roster-chip${t.draftati.has(rec.name) ? '' : ' an-roster-chip--add'}" title="${fmt(ptsOf(agg), 2)} pt">
                ${nomeGiocatore(rec.name, rec.position)} <b>${fmt(ptsOf(agg), 0)}</b>
            </span>`).join('')}
        </div>
        <p class="an-footnote">In <span class="an-split-here">red</span> the pickups added during the season, the number is the points for the team${avgMode === 'starter' ? ' <b>as a starter</b>' : ''}.</p>
    ` : '';

    const d = datiMercato(model, currentTeam, t.draftati, hasDraft);
    const linea = lineaMercatoHTML(d, {
        col: colonneStagione(model.year), teams: TEAMS, colore: TEAM_PALETTE[currentTeam]?.bright, fmt,
        nome: nomeInRiga,
    });
    const lineaHtml = linea ? `
        ${sottoTitolo('mercato-linea', 'Who came, who went, what they brought', 'an-sub-title--q')}
        <p class="an-lead">${rispostaMercato(d, fmt)}</p>
        ${linea}
        <p class="an-footnote">Points scored in the weeks on this roster: the number counts only the weeks started, the pale bar
           adds what stayed on the bench. The roster is the one of each game week, so a player added and dropped between
           two games does not appear.</p>` : '';

    return lineaHtml + additionsHtml + finalHtml;
}

function renderLineupTab(model) {
    const { slots, bench, settimana, futura } = lineupView(model, currentTeam, conLiberi);
    if (!slots.some(s => s.row)) return emptyState('No player found for this team');
    const ranks = leaguePositionRanks(model);
    const reparti = repartiLega(model);
    const t = targhettiere(model);
    const card = ({ slot, row }) => {
        if (!row) {
            return `<div class="an-lineup-card an-lineup-card--empty"><div class="an-lineup-slot">${slot}</div><div class="an-lineup-name">—</div></div>`;
        }
        const { rec, agg } = row;
        return `
        <div class="an-lineup-card">
            <div class="an-lineup-slot">${slot}</div>
            <div class="an-lineup-img-wrap">
                ${headshotImg(rec, 'an-lineup-headshot')}
            </div>
            <div class="an-lineup-name">${nomeGiocatore(rec.name, rec.position)}</div>
            <div class="an-lineup-meta">${posBadge(rec.position)} ${topBadge(rec.name, ranks)} <span class="an-lineup-nfl">${rec.nflTeam || ''}</span></div>
            <div class="an-lineup-pts">${fmt(ptsOf(agg), 2)} <span>pt</span></div>
            <div class="an-lineup-avg">${gamesOf(agg) ? `${fmt(avgOf(agg), 1)} avg · ${gamesOf(agg)} G` : 'No games here yet'}</div>
            ${agg.liberi && avgMode !== 'starter' ? `<div class="an-lineup-avg an-lib">+${fmt(agg.liberi.pts, 1)} unrostered · ${agg.liberi.games} G</div>` : ''}
        </div>`;
    };
    return `
    ${sottoTitolo('best-lineup', model.seasonOver ? `Best lineup from the ${currentYear} final roster` : `Best lineup from today's roster${futura ? ` · Week ${settimana}` : ''}`)}
    <div class="an-lineup-grid">${slots.map(card).join('')}</div>
    ${sottoTitolo('lineup-reparti', 'Spot by spot against the other three', 'an-sub-title--q')}
    <p class="an-lead">${rispostaReparti(reparti)}</p>
    ${repartiHTML(reparti, currentTeam, { fmt })}
    <p class="an-footnote">Points per game of each team's best lineup, from ${model.seasonOver ? 'the final rosters' : 'today\'s rosters'}; for running backs and receivers,
        the average of the two.${conLiberi ? ' The unrostered weeks are left out here, for all four teams.' : ''}</p>
    ${bench.length ? `
    ${sottoTitolo('best-bench', 'Bench')}
    ${listaGiocatori(model, bench, (rec) => `${t.giro(rec)} ${t.valore(rec)}`)}` : ''}`;
}

/** La formazione migliore delle quattro squadre, posto per posto: media a partita. */
function repartiLega(model) {
    const NOMI = { QB: 'Quarterback', RB: 'Running backs', WR: 'Receivers', TE: 'Tight end', 'W/R': 'Flex', K: 'Kicker', DEF: 'Defense' };
    const formazioni = Object.values(TEAMS).map(t => ({ t, slots: lineupView(model, t.key, false).slots }));
    return Object.entries(NOMI).map(([slot, etichetta]) => ({
        slot, etichetta,
        squadre: formazioni.map(({ t, slots }) => {
            const chi = slots.filter(s => s.slot === slot && s.row && gamesOf(s.row.agg)).map(s => s.row);
            return {
                key: t.key, nome: t.name, colore: TEAM_PALETTE[t.key]?.bright || '#888',
                media: chi.length ? chi.reduce((a, r) => a + avgOf(r.agg), 0) / chi.length : null,
                chi: chi.map(r => nomeCorto({ name: r.rec.name, pos: r.rec.position })).join(', '),
            };
        }),
    }));
}

/** Dove la squadra e' la migliore delle quattro e dove l'ultima. */
function rispostaReparti(reparti) {
    const nomi = (l) => l.map(r => r.etichetta.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
    const posto = (r) => {
        const io = r.squadre.find(s => s.key === currentTeam);
        if (io.media === null) return null;
        const con = r.squadre.filter(s => s.media !== null);
        return { meglio: con.filter(s => s.media > io.media).length, tot: con.length };
    };
    const prime = reparti.filter(r => posto(r)?.meglio === 0);
    const ultime = reparti.filter(r => { const p = posto(r); return p && p.tot === 4 && p.meglio === 3; });
    const testa = prime.length ? `Best of the four at ${nomi(prime)}` : 'Not the best of the four at any spot';
    return `${testa}${ultime.length ? `, last at ${nomi(ultime)}` : prime.length ? ' and never last' : ''}.`;
}

/*
 * Il confronto con la stagione prima. Tre basi:
 *   total   — quest'anno i punti fatti PER QUESTA SQUADRA; l'anno prima la
 *             stagione del giocatore su qualunque rosa della lega
 *   starter — come sopra, solo le settimane da titolare
 *   nfl     — ogni partita giocata in NFL, di chiunque fosse (Sleeper, col
 *             punteggio della lega)
 * Con "+ Unrostered" si aggiungono, in tutti e due gli anni, le settimane in
 * cui non l'aveva nessuno; quante e quanti punti sta scritto sotto il numero.
 *
 * La differenza e' A PARTITA: sul totale una stagione a meta' perdeva sempre
 * contro una intera, e chi e' qui da tre settimane contro chiunque.
 */
const POCHE_PARTITE = 4;

function renderCompareTab(model, prevModel) {
    const prevYear = Number(currentYear) - 1;
    if (!prevModel) {
        return emptyState(`No data available for ${prevYear} (probably the league's first season)`);
    }
    const nfl = avgMode === 'nfl';
    const starter = avgMode === 'starter';
    const t = targhettiere(model);
    const righe = tuttiDellaStagione(model, currentTeam, conLiberi).map(({ rec, agg }) => ({
        rec, agg,
        ora: nfl ? stagioneNfl(model, rec.name) : stagioneQui(agg),
        prima: nfl ? stagioneNfl(prevModel, rec.name) : stagionePrima(prevModel, rec),
    })).map(r => ({ ...r, ...cambio(r) })).sort((a, b) => (b.ora.pts || 0) - (a.ora.pts || 0));
    if (!righe.length) return emptyState('No player found for this team');
    if (ordineConfronto === 'cambio') {
        // prima i confronti solidi, poi quelli su poche partite, poi chi non ne ha
        const fila = (r) => (r.delta === null ? 2 : r.poche ? 1 : 0);
        righe.sort((a, b) => fila(a) - fila(b) || (b.delta ?? 0) - (a.delta ?? 0));
    }
    const medie = righe.flatMap(r => [r.ora, r.prima]).filter(s => s.games).map(s => s.pts / s.games);
    const scala = Math.max(10, Math.ceil(Math.max(0, ...medie) / 5) * 5);

    let nota = 'Every game played in the NFL in both years, whoever had him: real NFL stats, our scoring.';
    if (!nfl) {
        nota = `${currentYear} counts the points scored <b>for this team</b>${starter ? ' in the weeks he started' : ''}; ${prevYear}
            is the player's whole season, on whichever roster of the league he was${starter ? ', again as a starter' : ''}.`;
        if (!starter) {
            nota += conLiberi
                ? ` <b class="an-lib">In violet</b> the games played while nobody in the league had him, already in the total: real NFL stats, our scoring.`
                : ` Turn on <b>Unrostered</b> to add the games played while nobody in the league had him.`;
        }
    }

    const pillola = (id, testo) => `<button class="an-avg-pill${ordineConfronto === id ? ' active' : ''}" data-ordine="${id}">${testo}</button>`;
    return `
    ${sottoTitolo('confronto', `Points per game, ${currentYear} against ${prevYear}`, 'an-sub-title--q')}
    <p class="an-lead">${rispostaConfronto(righe, prevYear)}</p>
    <div class="an-cmp-barra">
        <p class="an-cmp-legenda"><span><i class="an-cmp-k"></i>${currentYear}</span><span><i class="an-cmp-k an-cmp-k--prima"></i>${prevYear}</span></p>
        <div class="an-avg-toggle"><span class="an-avg-label">Sort by</span>${pillola('punti', 'Points')}${pillola('cambio', 'Change')}</div>
    </div>
    <div class="an-list-head an-list-head-compare">
        <span></span><span>Player</span><span class="an-cmp-scala">${tacche(scala).map(v => `<i style="left:${v / scala * 100}%">${v}</i>`).join('')}</span><span>${currentYear}${nfl ? ' NFL' : ''}</span><span>${prevYear}${nfl ? ' NFL' : ''}</span><span>Per game</span><span></span>
    </div>
    ${righe.map(r => compareRow(r, prevYear, scala, [
        t.giro(r.rec), t.arrivo(r.rec, r.agg), t.uscita(r.rec, r.agg), t.valore(r.rec),
    ].filter(Boolean).join(' '))).join('')}
    <p class="an-footnote">${nota} The last column is the change in points <b>per game played</b>; it is dimmed
       when one of the two seasons has fewer than ${POCHE_PARTITE} games.</p>`;
}

/** Quest'anno, dalle righe della squadra. */
function stagioneQui(agg) {
    if (gamesOf(agg)) return { pts: ptsOf(agg), games: gamesOf(agg), liberi: avgMode === 'starter' ? null : agg.liberi };
    if (!agg.games) return { vuoto: 'No games here yet' };
    return { vuoto: avgMode === 'starter' && !agg.gamesStarted ? 'Never started' : 'Didn\'t play' };
}

/** L'anno prima, su qualunque rosa della lega; con "+ Unrostered" anche da libero. */
function stagionePrima(prevModel, rec) {
    const p = trovaNelModello(prevModel, rec.name, rec.position);
    const starter = avgMode === 'starter';
    const out = { pts: 0, games: 0, liberi: null };
    for (const w of Object.values(p?.weeks || {})) {
        if (starter && !w.started) continue;
        out.pts += w.pts;
        if (haGiocato(w)) out.games++;
    }
    const cercate = conLiberi && !starter;
    const log = cercate ? giornateLibere[prevModel.year]?.get(rec.name) : null;
    if (log?.size) {
        const extra = { games: 0, pts: 0 };
        for (const wk of prevModel.playedWeeks) {
            if (p?.weeks[wk] || !log.has(wk)) continue;
            extra.games++;
            extra.pts += log.get(wk).pts;
        }
        if (extra.games) {
            out.liberi = extra;
            out.games += extra.games;
            out.pts += extra.pts;
        }
    }
    if (out.games) return out;
    if (cercate && !log) return { vuoto: 'Not available' };
    if (p) return { vuoto: starter ? 'Never started' : 'Didn\'t play' };
    return { vuoto: cercate ? 'Didn\'t play' : 'Not rostered' };
}

/** Una stagione NFL intera; quella in corso fino all'ultima giornata archiviata. */
function stagioneNfl(model, nome) {
    const log = giornateLibere[model.year]?.get(nome);
    if (!log) return { vuoto: 'Not available' };
    const partite = [...log].filter(([wk]) => model.seasonOver || wk <= model.lastPlayedWeek);
    if (!partite.length) return { vuoto: 'Didn\'t play' };
    return { pts: partite.reduce((s, [, g]) => s + g.pts, 0), games: partite.length };
}

/** Differenza a partita fra le due stagioni; `poche` se una e' troppo corta. */
function cambio({ ora, prima }) {
    const delta = ora.games && prima.games ? ora.pts / ora.games - prima.pts / prima.games : null;
    return { delta, poche: delta !== null && Math.min(ora.games, prima.games) < POCHE_PARTITE };
}

const tacche = (scala) => Array.from({ length: Math.floor(scala / 10) + 1 }, (_, i) => i * 10);

/** Chi e' salito e chi e' sceso di piu', fra i confronti con abbastanza partite. */
function rispostaConfronto(righe, prevYear) {
    const buone = righe.filter(r => r.delta !== null && !r.poche).sort((a, b) => b.delta - a.delta);
    if (!buone.length) return `Nobody has enough games in both seasons to be compared with ${prevYear} yet.`;
    const su = buone.filter(r => r.delta > 0).length;
    const primo = buone[0], ultimo = buone[buone.length - 1];
    const chi = (r) => `${r.rec.name} (${r.delta >= 0 ? '+' : '−'}${fmt(Math.abs(r.delta), 1)})`;
    const estremi = [
        primo.delta > 0 ? `${chi(primo)} has climbed the most` : '',
        ultimo.delta < 0 && ultimo !== primo ? `${chi(ultimo)} has dropped the most` : '',
    ].filter(Boolean).join(', ');
    return `${su} of ${buone.length} score more per game than in ${prevYear}${estremi ? `: ${estremi}` : ''}.`;
}

/** Le due medie sulla scala comune: grigio l'anno prima, il colore della squadra questo. */
function pistaConfronto({ rec, ora, prima, delta, poche }, prevYear, scala) {
    const x = (v) => Math.min(100, Math.max(0, v / scala * 100));
    const m = (s) => (s.games ? s.pts / s.games : null);
    const a = m(prima), b = m(ora);
    const griglia = tacche(scala).map(v => `<i class="an-cmp-g" style="left:${x(v)}%"></i>`).join('');
    if (a === null && b === null) return `<span class="an-cell an-cmp-pista">${griglia}</span>`;
    const tono = delta === null ? '' : delta >= 0 ? 'good' : 'bad';
    const riga = (anno, s) => [String(anno), s.games ? `${fmt(s.pts / s.games, 1)} · ${s.games} G` : s.vuoto];
    const tt = ttAttr({
        occhiello: 'Points per game', titolo: rec.name,
        grande: delta === null ? null : { valore: `${delta >= 0 ? '+' : '−'}${fmt(Math.abs(delta), 1)}`, etichetta: ' per game', tono },
        righe: [riga(currentYear, ora), riga(prevYear, prima)],
        piede: poche ? `Fewer than ${POCHE_PARTITE} games in one season: read it lightly` : '',
    });
    return `<span class="an-cell an-cmp-pista${poche ? ' is-poche' : ''}"${tt}>${griglia}${delta === null ? ''
        : `<i class="an-cmp-l an-cmp-l--${tono}" style="left:${x(Math.min(a, b))}%;width:${x(Math.max(a, b)) - x(Math.min(a, b))}%"></i>`}${
        a === null ? '' : `<i class="an-cmp-p an-cmp-p--prima" style="left:${x(a)}%"></i>`}${
        b === null ? '' : `<i class="an-cmp-p" style="left:${x(b)}%"></i>`}</span>`;
}

function compareRow(r, prevYear, scala, badges = '') {
    const { rec, ora, prima, delta, poche } = r;
    const cella = (s, anno, cls) => {
        let dentro = `<small class="an-cmp-no">${s.vuoto}</small>`;
        if (!s.vuoto) {
            const lib = !s.liberi ? '' : s.liberi.games === s.games
                ? 'all unrostered' : `<span>+${fmt(s.liberi.pts, 1)}</span> <span>unrostered · ${s.liberi.games} G</span>`;
            dentro = `<b>${fmt(s.pts, 2)}</b><small>${s.games} G · ${fmt(s.pts / s.games, 1)} avg</small>${
                lib ? `<small class="an-lib">${lib}</small>` : ''}`;
        }
        return `<span class="an-cell an-cmp-y${cls}"><i class="an-cmp-anno">${anno}</i>${dentro}</span>`;
    };
    return `
    <div class="an-player-row an-cmp-row" data-player="${encodeURIComponent(rec.name)}">
        ${headshotImg(rec)}
        <span class="an-player-name">${nomeGiocatore(rec.name, rec.position)} ${posBadge(rec.position)} ${badges}</span>
        ${pistaConfronto(r, prevYear, scala)}
        ${cella(ora, currentYear, ' an-cmp-ora')}
        ${cella(prima, prevYear, '')}
        <span class="an-cell an-cmp-d${poche ? ' is-poche' : ''}"><i class="an-cmp-anno">Per game</i>${delta === null ? '—'
        : `<b class="${delta >= 0 ? 'an-delta-up' : 'an-delta-down'}">${delta >= 0 ? '+' : '−'}${fmt(Math.abs(delta), 1)}</b>`}</span>
        <span class="an-chevron">›</span>
    </div>
    <div class="an-week-drill" data-drill="${encodeURIComponent(rec.name)}" hidden></div>`;
}

function emptyState(text) {
    return `<div class="empty-state"><p class="empty-state-text">${text}</p></div>`;
}

/* ============================================================
   DRILL-DOWN + IMAGES
   ============================================================ */

function bindContentEvents() {
    const wrap = document.getElementById('analysis-content');
    if (!wrap) return;
    // la card al passaggio sui grafici, al posto del riquadro del browser
    bindTooltipRicco(wrap, {
        immagine: (p) => headshotImg({ name: p.name, position: p.pos, nflTeam: p.team }, 'tt-img'),
        idrata: (el) => hydrateImages(el),
    });

    wrap.addEventListener('click', (e) => {
        const infoBtn = e.target.closest('.an-info');
        if (infoBtn) { apriInfo(infoBtn); return; }

        const tab = e.target.closest('.an-tab');
        if (tab) {
            currentTab = tab.dataset.tab;
            // La base "stagione NFL intera" esiste solo nel confronto: uscendo
            // da lì la pillola sparisce, e restarci sopra lascerebbe il selettore
            // senza nessuna voce accesa.
            if (currentTab !== 'compare' && avgMode === 'nfl') avgMode = 'total';
            const model = modelCache[currentYear];
            if (model) render(model);
            return;
        }

        const avgBtn = e.target.closest('.an-avg-pill[data-avg]');
        if (avgBtn) {
            avgMode = avgBtn.dataset.avg;
            const model = modelCache[currentYear];
            if (model) render(model);
            return;
        }

        const rosaBtn = e.target.closest('.an-avg-pill[data-rosa]');
        if (rosaBtn) {
            rosaFiltro = rosaBtn.dataset.rosa;
            const model = modelCache[currentYear];
            if (model) render(model);
            return;
        }

        const ordBtn = e.target.closest('.an-avg-pill[data-ordine]');
        if (ordBtn) {
            ordineConfronto = ordBtn.dataset.ordine;
            const model = modelCache[currentYear];
            if (model) render(model);
            return;
        }

        const ptsBtn = e.target.closest('.an-ptbl-mode-pill');
        if (ptsBtn) {
            rosterPtsMode[ptsBtn.dataset.ptsSection] = ptsBtn.dataset.ptsMode;
            const model = modelCache[currentYear];
            if (model) render(model);
            return;
        }

        const moreBtn = e.target.closest('.an-ptbl-more-btn');
        if (moreBtn) {
            const moreRow = moreBtn.closest('.an-ptbl-more-row');
            const tableWrap = moreBtn.closest('.an-ptbl-wrap');
            const extraRows = tableWrap ? [...tableWrap.querySelectorAll('.an-ptbl-extra-row')] : [];
            const collapsing = moreBtn.dataset.expanded === '1';
            extraRows.forEach(r => r.hidden = collapsing);
            moreBtn.dataset.expanded = collapsing ? '0' : '1';
            moreBtn.textContent = collapsing ? moreBtn.dataset.showLabel : 'Hide';
            return;
        }

        const row = e.target.closest('.an-player-row');
        if (!row || row.classList.contains('an-row-static')) return;
        const name = row.dataset.player;
        if (!name) return;
        const drill = wrap.querySelector(`.an-week-drill[data-drill="${name}"]`);
        if (!drill) return;

        const expanded = row.classList.toggle('expanded');
        drill.hidden = !expanded;
        if (expanded && !drill.dataset.loaded) {
            drill.dataset.loaded = '1';
            drill.innerHTML = `<p class="an-footnote">Loading…</p>`;
            const build = currentTab === 'compare'
                ? compareWeekDrillHtml(decodeURIComponent(name))
                : weekDrillHtml(decodeURIComponent(name));
            build.then(html => { if (!drill.hidden) drill.innerHTML = html; });
        }
    });
}

/**
 * Stato infortunio settimana per settimana di UN giocatore in UNA stagione,
 * come Map(week → status). Niente DEF (nessun referto individuale). La
 * fonte è nflverse, in cache per anno dentro nfl-team-extras.js: dopo la
 * prima richiesta di una stagione, le successive sono immediate.
 */
async function playerWeekInjuries(name, position, year, maxWeek = Infinity) {
    if ((position || '').toUpperCase() === 'DEF') return new Map();
    try {
        const [storie, inattivo, statoRosa] = await Promise.all([
            getPlayerInjuries(null, name, null, [year]),
            getPlayerInactive(name, year),
            getPlayerStatus(name, year),
        ]);
        const annoDati = storie.find(s => String(s.year) === String(year));
        const map = new Map();
        for (const w of annoDati?.weeks || []) {
            // Il referto nflverse continua oltre la nostra stagione (playoff
            // NFL veri, numerati 19+): una settimana mai giocata dalla lega
            // non è nostra da contare né da mostrare nel drill-down.
            if (w.week > maxWeek) continue;
            if (w.status && w.status !== 'Probable') {
                // dnp = esito reale ESPN (ha giocato o no), se lo conosciamo:
                // il referto si ferma al venerdì, questo dice cosa è successo davvero.
                map.set(w.week, { status: w.status, dnp: inattivo.has(w.week) ? inattivo.get(w.week) : null });
            }
        }
        // La lista riserve ha la parola definitiva e sovrascrive: chi ci sta
        // quella giornata NON ha giocato, punto. Il referto al massimo porta
        // una designazione del venerdì ormai superata — e per gli infortuni
        // che chiudono la stagione non porta proprio nulla, perché smette di
        // nominarli.
        for (const [wk, etichetta] of statoRosa) {
            if (wk <= maxWeek) map.set(wk, { status: etichetta, dnp: true });
        }
        return map;
    } catch { return new Map(); }
}

/**
 * Badge "OUT nW" sulle righe giocatore di Season/Draft/Market: quante
 * giornate quel giocatore è comparso "Out" a referto quest'anno. Arriva
 * dopo il resto della riga (async), quindi si inietta nel DOM invece di
 * essere parte dell'HTML sincrono di playerRow().
 */
async function loadPlayerInjuryBadges(container, model) {
    const rows = [...container.querySelectorAll('.an-player-row[data-player]')];
    if (!rows.length) return;

    const giocatori = new Map(); // nome → posizione
    rows.forEach(row => {
        const name = decodeURIComponent(row.dataset.player);
        if (!giocatori.has(name)) giocatori.set(name, model.players.get(name)?.position || '');
    });
    const entries = [...giocatori.entries()];
    const mappe = await Promise.all(entries.map(([name, pos]) => playerWeekInjuries(name, pos, model.year, model.lastWeek)));
    if (!container.isConnected) return; // pagina cambiata mentre si aspettava

    // Due conteggi distinti e non sommabili: "Out" è la designazione del
    // referto, "IR" è la riserva infortunati. Un infortunio che chiude la
    // stagione produce zero settimane Out e molte settimane IR — sommarli
    // nasconderebbe proprio la differenza fra un problema di una giornata e
    // un anno finito.
    const conteggi = new Map();
    entries.forEach(([name], i) => {
        const stati = [...mappe[i].values()];
        const conta = (s) => stati.filter(v => v.status === s).length;
        const c = { out: conta('Out'), ir: conta('IR'), res: conta('Reserve') };
        if (c.out || c.ir || c.res) conteggi.set(name, c);
    });

    rows.forEach(row => {
        const c = conteggi.get(decodeURIComponent(row.dataset.player));
        if (!c) return;
        const badges = [
            c.ir ? `<span class="an-badge an-badge-injury an-badge-injury--ir">IR ${c.ir}W</span>` : '',
            c.res ? `<span class="an-badge an-badge-injury an-badge-injury--reserve">RES ${c.res}W</span>` : '',
            c.out ? `<span class="an-badge an-badge-injury an-badge-injury--out">OUT ${c.out}W</span>` : '',
        ].filter(Boolean).join(' ');
        row.querySelector('.an-player-name')?.insertAdjacentHTML('beforeend', ' ' + badges);
    });
}

/**
 * Riga drill-down per UNA giornata. `w` può mancare del tutto (nessuna rosa
 * fantasy lo aveva quella settimana): senza questo, un infortunio preso
 * mentre il giocatore era altrove — un'altra squadra, o nessuna — spariva in
 * silenzio dal conteggio, e "2 Out" nel badge diventava "1 Out" qui sotto
 * senza nessuna spiegazione del perché.
 *
 * `teamKey` = con quale squadra confrontare: se la giornata è di un'ALTRA
 * squadra lo dice (`On {team}`), altrimenti Starter/Bench come sempre.
 * `showTeamCol` (tab Confronto, anno precedente) mostra sempre la squadra in
 * una colonna a sé, perché lì non c'è "questa squadra" con cui confrontare.
 */
export function drillRow(rec, wk, w, { teamKey = null, showTeamCol = false, injuryInfo = null, teamOnBadge = false, anno = null } = {}) {
    const teamCell = showTeamCol ? `<span class="an-drill-team">${w ? (TEAMS[w.teamKey]?.name || '') : ''}</span>` : '';
    // dnp === true: sappiamo per certo che non ha giocato, anche se il referto
    // (fermo al venerdì) diceva solo "Questionable" — vale la pena dirlo.
    // dnp === false vuol dire che era regolarmente in campo nonostante il
    // referto: qui non si aggiunge nulla, lo dicono già i punti e le stats.
    // "IR · DNP" sarebbe una ripetizione: chi è in lista riserve non ha
    // giocato per definizione, il DNP non aggiunge niente.
    const inRiserva = injuryInfo && (injuryInfo.status === 'IR' || injuryInfo.status === 'Reserve');
    const injuryBadge = injuryInfo
        ? `<span class="an-badge an-badge-injury an-badge-injury--${injuryInfo.status.toLowerCase()}">${injuryInfo.status}${injuryInfo.dnp === true && !inRiserva ? ' · DNP' : ''}</span>`
        : '<span></span>';

    const statusBadge = (!w || w.teamKey == null)
        ? `<span class="an-badge an-badge-bench">Unrostered</span>`
        : !showTeamCol && teamKey && w.teamKey !== teamKey
            ? `<span class="an-badge an-badge-drop">On ${TEAMS[w.teamKey]?.name || '?'}</span>`
            // `teamOnBadge`: in Players il giocatore non e' "di" nessuno in
            // partenza, e puo' cambiare rosa durante l'anno. Senza il nome
            // accanto, "Starter" non dice di CHI: la squadra si legge qui,
            // settimana per settimana, invece che in una targhetta sola in
            // cima che varrebbe per tutta la stagione.
            : `<span class="an-badge ${w.started ? 'an-badge-start' : 'an-badge-bench'}">${w.started ? 'Starter' : 'Bench'}${
            teamOnBadge && TEAMS[w.teamKey] ? ` · ${TEAMS[w.teamKey].name}` : ''}</span>`;

    // Righe "calcolate" (nessuna squadra fantasy le ha mai registrate: punti
    // ricostruiti da statistiche NFL vere, non un dato di lega) restano
    // spente e portano un asterisco — mai spacciate per un numero ufficiale.
    return `
        <div class="an-drill-row${showTeamCol ? ' an-drill-row--team' : ''}${w?.calculated ? ' an-drill-row--calc' : ''}${w?.live ? ' an-drill-row--live' : ''}">
            <span class="an-drill-week">${anno ? etichettaGiornata(wk, anno) : `W${wk}`}</span>
            <span class="an-drill-opp">${w?.opponent || '—'}</span>
            ${teamCell}
            <span class="an-drill-pts">${w ? fmt(w.pts, 2) : '—'}${w?.calculated ? '<sup>*</sup>' : ''}${w?.live ? '<sup class="an-live-mark" title="Live — not final yet">●</sup>' : ''}</span>
            <span class="an-drill-stats">${w ? keyStatLine(rec.position, w.stats) : ''}</span>
            ${injuryBadge}
            ${statusBadge}
        </div>`;
}

/**
 * Tutte le giornate 1..lastWeek, non solo quelle passate su `teamKey`. Dove
 * nessuna delle 4 squadre lo aveva, `calcScores` (da nflverse, vedi
 * getUnrosteredScores) riempie il buco con il punteggio reale — spento e
 * segnato con un asterisco, mai un dato di lega.
 */
function fullSeasonDrillRows(model, rec, teamKey, infortuni, calcScores = new Map(), showTeamCol = false, teamOnBadge = false, futuro = null) {
    const righe = [];
    for (let wk = 1; wk <= model.lastWeek; wk++) {
        // la settimana a venire sta in `pending`: niente punti d'archivio, ma
        // squadra e titolare/panchina per il punteggio live
        let w = rec.weeks[wk] || rec.pending?.[wk];
        // Avversario mancante nei dati della lega (nel 2026 lo scraper l'ha
        // pubblicato vuoto): si prende dalla partita per partita scaricata
        // per quel giocatore, se c'e'.
        if (w && !w.opponent && calcScores.get(wk)?.opponent) w = { ...w, opponent: calcScores.get(wk).opponent };
        // Stessa cosa per le statistiche: l'archivio della lega non ha
        // tentativi, completi e portate sulle stagioni passate (Lamar Jackson
        // 2025 in rosa: "209 pass yds" e niente "comp"). Si riempiono le sole
        // voci che mancano, dalla stessa partita; punti e numeri della lega
        // restano quelli.
        if (w?.stats && calcScores.get(wk)?.stats) w = { ...w, stats: { ...calcScores.get(wk).stats, ...w.stats } };
        if (!w && calcScores.has(wk)) {
            const c = calcScores.get(wk);
            w = { pts: c.pts, stats: c.stats, opponent: c.opponent, teamKey: null, started: null, calculated: true };
        } else if (w && model.playedWeeks && !model.playedWeeks.has(wk) && calcScores.has(wk)) {
            // In rosa, ma la giornata su Firebase non c'e' ancora: il nodo
            // esiste con i punti a zero finche' non arriva l'archivio del
            // martedi'. Nel frattempo il punteggio e' quello calcolato dalle
            // statistiche vere, con l'asterisco come per chi e' libero; squadra
            // e titolare/panchina restano quelli della lega. Appena Firebase
            // scrive la giornata, `playedWeeks` la contiene e questo ramo non
            // scatta piu': comanda il numero ufficiale.
            // `live`, non `calculated`: l'asterisco resta a chi non era di
            // nessuno. Questo e' un giocatore della lega con un punteggio che
            // si muove ancora, e ha il suo segno.
            const c = calcScores.get(wk);
            w = { ...w, pts: c.pts, stats: c.stats, opponent: w.opponent || c.opponent, live: true };
        }
        righe.push(drillRow(rec, wk, w, { teamKey, showTeamCol, teamOnBadge, injuryInfo: infortuni.get(wk), anno: model.year }));
    }
    // Le giornate ancora da giocare, fino al Super Bowl della lega: spente,
    // avversario e data dal calendario di Sleeper (squadra NFL di oggi).
    if (futuro && model.year) {
        for (const f of giornateDopo(futuro, squadraNfl(rec), model.lastWeek, model.year)) {
            if (f.giocata) continue;
            righe.push(`
        <div class="an-drill-row an-drill-row--future${showTeamCol ? ' an-drill-row--team' : ''}">
            <span class="an-drill-week">${etichettaGiornata(f.w, model.year)}</span>
            <span class="an-drill-opp">${f.bye ? 'Bye' : `${f.fuori ? '@' : ''}${f.avv}`}</span>
            ${showTeamCol ? '<span class="an-drill-team"></span>' : ''}
            <span class="an-drill-pts">—</span>
            <span class="an-drill-stats">${f.bye ? '' : dataBreve(f.data)}</span>
            <span></span>
            <span></span>
        </div>`);
        }
    }
    return righe.join('');
}

/**
 * Il drill di stagione di UN giocatore qualunque, per chi sta fuori da questa
 * pagina (la lista di Players lo apre in un popup).
 *
 * Differenza con `weekDrillHtml`: li' il giocatore e' per forza uno dei nostri,
 * qui puo' non essere mai passato da nessuna rosa. In quel caso il record non
 * esiste nel modello e si costruisce vuoto: tutte le giornate vengono da
 * `getUnrosteredScores`, spente e con l'asterisco, che e' esattamente cosa
 * sono — punti ricostruiti da statistiche NFL vere, mai un dato di lega.
 */
export async function playerSeasonDrill(year, { name, position, nflTeam }, { model = null, teamKey = null, extraScores = null, lastWeek = null, teamOnBadge = false, liveWeeks = [] } = {}) {
    const m = model || modelCache[year] || null;
    let rec = m?.players.get(name) || { name, position, nflTeam, weeks: {} };
    // Le giornate giocate che Firebase non ha ancora archiviato: chi ce l'ha e
    // se e' titolare li dicono le formazioni ESPN di QUELLA giornata
    // (`liveWeeks` da chi chiama), non il segnaposto scritto il martedi' prima
    // del mercato. Si lavora su una copia: il modello e' condiviso.
    const vive = (liveWeeks || []).filter(l => l?.week && !m?.playedWeeks?.has(l.week));
    if (vive.length) {
        const weeks = { ...rec.weeks };
        const pending = { ...(rec.pending || {}) };
        for (const l of vive) {
            const wk = l.week;
            const prima = rec.weeks[wk] || rec.pending?.[wk];
            delete pending[wk];
            if (l.teamKey) weeks[wk] = { ...(prima || { pts: 0, stats: {}, opponent: '' }), teamKey: l.teamKey, started: l.started };
            else delete weeks[wk];      // in quella giornata non era di nessuno
        }
        rec = { ...rec, weeks, pending };
    }
    const [infortuni, unros, futuro] = await Promise.all([
        playerWeekInjuries(rec.name, rec.position, year, m?.lastWeek ?? Infinity).catch(() => new Map()),
        getUnrosteredScores(rec.name, year).catch(() => new Map()),
        calendarioSleeper(year),
    ]);
    // `unrostered_scores_<anno>.json` copre una manciata di giocatori (quelli
    // che servono al Best Available), non tutta la lega: chi chiama puo'
    // passare le giornate prese altrove, e quelle riempiono i buchi rimasti.
    // Il file di lega ha comunque la precedenza — e' calcolato con le nostre
    // regole a partire da nflverse.
    const calcScores = new Map(extraScores || []);
    for (const [w, v] of unros) {
        // Il file comanda sui punti e sulle statistiche che ha, ma non le ha
        // tutte: niente tentativi e completi per i QB, niente target e
        // portate. Quelle mancanti si prendono dalla stessa partita vista da
        // Sleeper, o la riga di un QB libero diceva "219 pass yds" senza il
        // "18/27 comp" che hanno tutte le altre.
        const altra = calcScores.get(w);
        calcScores.set(w, altra?.stats ? { ...v, stats: { ...altra.stats, ...(v.stats || {}) } } : v);
    }

    // Senza modello (stagione non ancora su Firebase) l'ultima giornata la
    // dicono i punteggi calcolati: e' l'unica cosa che sappiamo.
    //
    // Chi chiama puo' dire fin dove arrivare (`lastWeek`): il modello da solo
    // arriva alla settimana che ESPN ha gia' scritto in anticipo, e durante la
    // week 1 il drill mostrava una W2 vuota.
    const ultima = lastWeek || m?.lastWeek || (calcScores.size ? Math.max(...calcScores.keys()) : 0);
    if (!ultima) return '';
    return fullSeasonDrillRows({ lastWeek: ultima, playedWeeks: m?.playedWeeks, year }, rec, teamKey, infortuni, calcScores, false, teamOnBadge, futuro);
}

/**
 * Le partite di un giocatore fuori dalle rose, per il dettaglio. Il file di
 * lega (`unrostered_scores`) copre pochi giocatori: gli altri vengono da
 * Sleeper, la stessa fonte di "+ Unrostered" — se no la riga diceva "+88
 * unrostered" e il dettaglio sotto aveva solo trattini.
 */
async function partiteFuoriRosa(rec, anno) {
    const [file] = await Promise.all([
        getUnrosteredScores(rec.name, anno).catch(() => new Map()),
        caricaPartite(anno, [rec]).catch(() => null),
    ]);
    const out = new Map(giornateLibere[anno]?.get(rec.name) || []);
    for (const [w, v] of file) {
        const altra = out.get(w);
        out.set(w, altra ? { ...v, opponent: altra.opponent || v.opponent, stats: { ...altra.stats, ...(v.stats || {}) } } : v);
    }
    return out;
}

async function weekDrillHtml(playerName) {
    const model = modelCache[currentYear];
    const rec = model?.players.get(playerName);
    if (!rec) return '';

    const [infortuni, calcScores, futuro] = await Promise.all([
        playerWeekInjuries(rec.name, rec.position, currentYear, model.lastWeek),
        partiteFuoriRosa(rec, currentYear),
        calendarioSleeper(currentYear),
    ]);
    // La giornata in corso, se la sua partita e' gia' cominciata: non e'
    // archiviata e non e' piu' futura, e nel dettaglio spariva.
    let ultima = model.lastWeek;
    for (const f of futuro ? giornateDopo(futuro, squadraNfl(rec), model.lastWeek, model.year) : []) {
        if (f.giocata && f.w === ultima + 1) ultima = f.w;
    }
    return fullSeasonDrillRows({ ...model, lastWeek: ultima }, rec, currentTeam, infortuni, calcScores, false, false, futuro);
}

// Drill-down della tab Confronto: settimane dell'anno corrente affiancate a quelle dell'anno precedente
async function compareWeekDrillHtml(playerName) {
    const prevYear = String(Number(currentYear) - 1);
    const prevModel = modelCache[prevYear];
    const rec = modelCache[currentYear]?.players.get(playerName);
    if (!rec) return '';

    const curBlock = await weekDrillHtml(playerName);
    let prevBlock = `<p class="an-footnote">Data not available.</p>`;
    if (prevModel) {
        // Chi l'anno prima non era di nessuno ha comunque giocato: le sue
        // partite si vedono lo stesso, spente e con l'asterisco.
        const prevRec = trovaNelModello(prevModel, rec.name, rec.position)
            || { name: rec.name, position: rec.position, nflTeam: '', weeks: {} };
        const [infortuniPrev, partite] = await Promise.all([
            playerWeekInjuries(prevRec.name, prevRec.position, prevYear, prevModel.lastWeek),
            partiteFuoriRosa(prevRec, prevYear),
        ]);
        prevBlock = Object.keys(prevRec.weeks).length || partite.size
            ? fullSeasonDrillRows(prevModel, prevRec, null, infortuniPrev, partite, true)
            : `<p class="an-footnote">No games in ${prevYear}.</p>`;
    }

    return `
    <div class="an-drill-compare">
        <div class="an-drill-season"><div class="an-drill-season-label">${currentYear}</div>${curBlock}</div>
        <div class="an-drill-season"><div class="an-drill-season-label">${prevYear}</div>${prevBlock}</div>
    </div>`;
}

/**
 * Carica le foto vere al posto della sagoma. `root` serve ai blocchi che
 * arrivano DOPO (Best Available, Injury Report): girano in async e a quel
 * punto la passata iniziale è già finita da un pezzo, quindi le loro
 * immagini non verrebbero mai idratate.
 */
export function hydrateImages(root = null) {
    const scope = root || document.getElementById('analysis-content');
    if (!scope) return;
    const images = scope.querySelectorAll('.an-img');
    images.forEach(async (img) => {
        const name = img.dataset.playerName;
        if (!name) return;
        // Quelle dentro a un blocco chiuso ("Show N more") si idratano quando
        // il blocco si apre: la classifica di Players ha centinaia di righe, e
        // risolvere subito la foto di tutte voleva dire centinaia di richieste
        // per una manciata di facce a schermo.
        if (img.closest('[hidden]')) return;

        img.onerror = () => {
            if (!img.src.endsWith('images/fallback-player.svg')) {
                img.src = 'images/fallback-player.svg';
            }
        };

        try {
            const url = await playerImageService.getPlayerImageUrl(name, img.dataset.team, img.dataset.pos, currentYear);
            if (url) img.src = url;
        } catch (e) {
            /* fallback già impostato */
        }
    });
}

/* ============================================================
   VISTA TOTALE (LEGA)
   ============================================================ */

// Colori serie per i grafici: stessa identità dei team ma step schiariti
// per restare leggibili sulla superficie nera (oscurus/sommo sono troppo scuri).
/* I colori dei grafici NON sono più scritti qui: sono il ruolo `bright` della
   palette in js/data/team-config.js, cioè la versione leggibile su fondo nero
   (per Oscurus e Sommo diversa dal colore d'identità). Erano copiati identici
   anche in stats.js. */
export const CHART_COLORS = Object.fromEntries(
    Object.entries(TEAM_PALETTE).map(([k, p]) => [k, p.bright]));
const ROLES = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

/* ============================================================
   ANDAMENTO DI STAGIONE
   Il fantacalcio è un testa a testa: qui si guarda il record, non
   l'accumulo. Tutto sulla sola regular season e sulle sole giornate
   davvero giocate.
   ============================================================ */

/**
 * Le giornate di regular season con almeno un punto a referto. La stagione in
 * corso ha settimane future già presenti nei dati, tutte a zero: contarle
 * significherebbe assegnare sconfitte a partite mai giocate.
 */
function playedWeeks(model) {
    const ultima = getSeasonConfig(model.year).regularSeasonWeeks;
    const out = [];
    for (let w = 1; w <= ultima; w++) {
        const punteggi = Object.values(TEAMS)
            .map(t => model.teamWeeks[t.key]?.[w])
            .filter(Boolean);
        if (punteggi.length && punteggi.some(tw => tw.score > 0)) out.push(w);
    }
    return out;
}

/**
 * Esito atteso di una giornata guardando TUTTA la lega: se hai battuto più
 * della metà degli avversari dovevi vincere, altrimenti dovevi perdere.
 */
const attesoDi = (battuti, avversari) => (battuti * 2 > avversari ? 'W' : 'L');

/**
 * La fortuna è DISCRETA: esiste solo quando l'esito contraddice l'atteso.
 *
 *   battuti 2 su 3 e perso  → −1 (sfortuna)
 *   battuti 1 su 3 e vinto  → +1 (fortuna)
 *   tutto il resto          →  0 (meritato)
 *
 * La prima versione usava le "vittorie attese" continue (battuti/3), e per una
 * giornata da 1 su 3 persa segnava −0,33 di sfortuna: ma battere uno su tre e
 * perdere è l'esito NORMALE, non una beffa. Sui Lasers 2025 quel modello faceva
 * sembrare sfortunate anche W1 e W2, che erano semplicemente giornate scarse.
 * Il totale di stagione coincide (−1), ma il percorso raccontava una bugia.
 */
function esitoControAtteso(battuti, avversari, esito) {
    if (!esito || esito === 'T') return 0;
    const atteso = attesoDi(battuti, avversari);
    if (esito === atteso) return 0;
    return esito === 'W' ? 1 : -1;
}

/**
 * All-play: ogni giornata il punteggio si confronta con TUTTI gli avversari,
 * non solo con quello capitato in calendario. In una lega a 4 squadre il record
 * vero sono ~15 partite, troppo poche per dire qualcosa; così diventano ~45.
 *
 * La FORTUNA è quella discreta definita qui sopra.
 */
function allPlayRecords(model) {
    const weeks = playedWeeks(model);
    const squadre = Object.values(TEAMS).map(t => t.key);

    const out = {};
    for (const key of squadre) {
        out[key] = {
            key, name: TEAMS[key].name, color: CHART_COLORS[key] || '#888',
            w: 0, l: 0, t: 0, apW: 0, apL: 0, weeks: [],
        };
    }

    for (const wk of weeks) {
        const punteggi = squadre
            .map(key => ({ key, tw: model.teamWeeks[key]?.[wk] }))
            .filter(x => x.tw);

        for (const { key, tw } of punteggi) {
            const r = out[key];
            // battuti sugli altri tre (pareggio mezzo punto)
            let battuti = 0;
            for (const altro of punteggi) {
                if (altro.key === key) continue;
                if (tw.score > altro.tw.score) battuti += 1;
                else if (tw.score === altro.tw.score) battuti += 0.5;
            }
            const avversari = punteggi.length - 1;
            r.apW += battuti;
            r.apL += avversari - battuti;

            // esito vero contro l'avversario di calendario
            const opp = tw.opp ? model.teamWeeks[tw.opp]?.[wk] : null;
            let esito = null;
            if (opp) {
                esito = tw.score > opp.score ? 'W' : tw.score < opp.score ? 'L' : 'T';
                if (esito === 'W') r.w++; else if (esito === 'L') r.l++; else r.t++;
            }
            r.weeks.push({ wk, pts: tw.score, battuti, avversari, esito, opp: tw.opp });
        }
    }

    for (const key of squadre) {
        const r = out[key];
        // fortuna cumulata giornata per giornata: dice QUANDO è successo
        let corsa = 0, vinte = 0, perse = 0;
        r.luckByWeek = [];
        r.recordByWeek = [];
        for (const g of r.weeks) {
            g.verdetto = esitoControAtteso(g.battuti, g.avversari, g.esito);
            corsa += g.verdetto;
            if (g.esito === 'W') vinte++; else if (g.esito === 'L') perse++;
            r.luckByWeek.push({
                wk: g.wk, score: corsa,
                label: segno(corsa),
                note: g.verdetto > 0 ? '(stolen)' : g.verdetto < 0 ? '(robbed)' : '(earned)',
            });
            r.recordByWeek.push({ wk: g.wk, score: vinte, label: `${vinte}–${perse}` });
        }
        r.luck = corsa;
        r.fortunate = r.weeks.filter(g => g.verdetto > 0).length;
        r.sfortunate = r.weeks.filter(g => g.verdetto < 0).length;
    }
    return { weeks, teams: squadre.map(k => out[k]) };
}

/**
 * Tutte le giornate giocate di una squadra, playoff compresi, per la striscia
 * settimana per settimana. I playoff restano FUORI dai conti di record e
 * fortuna (accoppiamenti diversi, non tutti giocano), ma vanno mostrati: sono
 * le partite che contano di più.
 */
function teamWeekLog(model, teamKey) {
    const cfg = getSeasonConfig(model.year);
    const squadre = Object.values(TEAMS).map(t => t.key);
    const out = [];
    for (let w = 1; w <= cfg.superBowlWeek; w++) {
        const tw = model.teamWeeks[teamKey]?.[w];
        if (!tw || !(tw.score > 0)) continue;
        const altri = squadre
            .filter(k => k !== teamKey)
            .map(k => model.teamWeeks[k]?.[w])
            .filter(x => x && x.score > 0);
        let battuti = 0;
        for (const a of altri) {
            if (tw.score > a.score) battuti += 1;
            else if (tw.score === a.score) battuti += 0.5;
        }
        const opp = tw.opp ? model.teamWeeks[tw.opp]?.[w] : null;
        const esito = opp ? (tw.score > opp.score ? 'W' : tw.score < opp.score ? 'L' : 'T') : null;
        out.push({
            wk: w, pts: tw.score, battuti, avversari: altri.length, esito, opp: tw.opp,
            playoff: w > cfg.regularSeasonWeeks,
            sb: w === cfg.superBowlWeek,
            verdetto: esitoControAtteso(battuti, altri.length, esito),
        });
    }
    return out;
}

/** Media delle ultime `n` giornate giocate contro la media di stagione. */
/**
 * Quante giornate fanno "adesso". Sotto questa soglia la forma non esiste:
 * le ultime N sono la stagione intera, e ogni squadra sta per forza sulla
 * propria media.
 */
const FORM_N = 3;

function teamForm(model, n = FORM_N) {
    const weeks = playedWeeks(model);
    return Object.values(TEAMS).map(t => {
        const punti = weeks.map(w => model.teamWeeks[t.key]?.[w]?.score).filter(v => v != null);
        if (!punti.length) return null;
        const media = punti.reduce((a, b) => a + b, 0) / punti.length;
        const ultimi = punti.slice(-n);
        const recente = ultimi.reduce((a, b) => a + b, 0) / ultimi.length;
        return {
            key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888',
            media, recente, giornate: ultimi.length,
            punti: weeks.map((w, i) => ({ wk: w, score: punti[i] })),
        };
    }).filter(Boolean);
}

/**
 * Punti per giornata dei TITOLARI in ogni ruolo, per squadra, e la media di
 * lega nello stesso ruolo. La differenza è dove si vince il confronto.
 * Stessa logica di `roleBreakdown` (un flex RB conta sotto RB), ma per giornata
 * invece che in totale: i totali assoluti non dicono chi è più forte dove.
 */
function positionEdge(model) {
    const weeks = playedWeeks(model);
    const perTeam = {};
    for (const t of Object.values(TEAMS)) {
        const somme = {};
        for (const wk of weeks) {
            const tw = model.teamWeeks[t.key]?.[wk];
            if (!tw) continue;
            for (const name of tw.starters) {
                const rec = model.players.get(name);
                const w = rec?.weeks[wk];
                if (!w || !ROLES.includes(rec.position)) continue;
                somme[rec.position] = (somme[rec.position] || 0) + w.pts;
            }
        }
        const medie = {};
        for (const pos of ROLES) medie[pos] = weeks.length ? (somme[pos] || 0) / weeks.length : 0;
        perTeam[t.key] = { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', medie };
    }
    const lega = {};
    for (const pos of ROLES) {
        const v = Object.values(perTeam).map(t => t.medie[pos]);
        lega[pos] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
    }
    return { weeks, perTeam, lega };
}

/**
 * Punti schierati contro formazione ottimale, giornata per giornata. La
 * distanza fra le due curve È quello lasciato in panchina; il rapporto dice se
 * il manager sta imparando a schierare. `optimalWeekPoints` esisteva già e
 * finiva solo dentro un totale di stagione.
 */
function lineupEfficiency(model) {
    const weeks = playedWeeks(model);
    return Object.values(TEAMS).map(t => {
        const giornate = [], giornatePo = [];
        for (const { wk, playoff } of colonneStagione(model.year)) {
            const tw = model.teamWeeks[t.key]?.[wk];
            if (!tw || (playoff ? !(tw.score > 0) : !weeks.includes(wk))) continue;
            const schierati = tw.starters.reduce((s, n) => s + (model.players.get(n)?.weeks[wk]?.pts || 0), 0);
            const ottimale = optimalWeekPoints(model, t.key, wk);
            if (ottimale == null) continue;
            // i playoff si disegnano ma non entrano in medie e totali
            (playoff ? giornatePo : giornate).push({
                wk, schierati, ottimale,
                eff: ottimale > 0 ? (schierati / ottimale) * 100 : 100,
            });
        }
        if (!giornate.length) return null;
        const persi = giornate.reduce((s, g) => s + (g.ottimale - g.schierati), 0);
        const effMedia = giornate.reduce((s, g) => s + g.eff, 0) / giornate.length;
        return {
            key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888',
            giornate, giornatePo, persi, effMedia,
        };
    }).filter(Boolean);
}

function weeklyScores(model) {
    const teams = Object.values(TEAMS).map(t => {
        const values = [];
        let cumulative = 0;
        for (let wk = 1; wk <= model.lastWeek; wk++) {
            const tw = model.teamWeeks[t.key]?.[wk];
            if (tw) {
                cumulative += tw.score;
                values.push({ wk, cum: cumulative, weekScore: tw.score, score: cumulative });
            }
        }
        return { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', values };
    }).filter(s => s.values.length > 0);

    // score = distacco cumulativo dalla media di lega a quella settimana
    // (linee attorno a 0 → differenze molto più leggibili di quelle cumulative pure)
    for (let wk = 1; wk <= model.lastWeek; wk++) {
        const cums = [];
        for (const s of teams) {
            const v = s.values.find(x => x.wk === wk);
            if (v) cums.push(v.cum);
        }
        if (!cums.length) continue;
        const mean = cums.reduce((a, b) => a + b, 0) / cums.length;
        for (const s of teams) {
            const v = s.values.find(x => x.wk === wk);
            if (v) v.score = v.cum - mean;
        }
    }
    return teams;
}

function roleBreakdown(model) {
    return Object.values(TEAMS).map(t => {
        const byRole = {};
        for (const [wkStr, tw] of Object.entries(model.teamWeeks[t.key] || {})) {
            const wk = Number(wkStr);
            for (const name of tw.starters) {
                const rec = model.players.get(name);
                const w = rec?.weeks[wk];
                if (!w) continue;
                if (!ROLES.includes(rec.position)) continue;
                byRole[rec.position] = (byRole[rec.position] || 0) + w.pts;
            }
        }
        return { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', byRole };
    });
}

/**
 * Scrive (o toglie) `--an-tinta` sulla sezione Analysis. Una variabile sola:
 * il CSS la usa dove prima c'era `--accent-red`, e non serve toccare un
 * elemento per volta a ogni ridisegno.
 */
function tintaSquadra(teamKey) {
    const sez = document.getElementById('analysis');
    if (!sez) return;
    // Il ruolo `bright` della palette, non l'identita': il bordeaux di Oscurus
    // (#800020) e il petrolio di Sommo su fondo nero spariscono, ed e'
    // esattamente il motivo per cui quel secondo colore esiste.
    const colore = teamKey && teamKey !== 'all' ? TEAM_PALETTE[teamKey]?.bright : null;
    if (colore) sez.style.setProperty('--an-tinta', colore);
    else sez.style.removeProperty('--an-tinta');
}


/* ============================================================
   Le spiegazioni dei grafici — la "i" in alto a destra
   ============================================================

   Ogni grafico di questa sezione porta una "i": cliccandola si apre un
   riquadro che dice tre cose, sempre nello stesso ordine — cosa si sta
   guardando, su quali giocatori è calcolato (titolari, rosa intera, scelte al
   draft) e con che regola. La terza è quella che serve davvero: "punti lasciati
   in panchina" non è la somma dei panchinari, è quanto si sarebbe guadagnato
   schierando ogni settimana la formazione migliore possibile, e senza dirlo il
   numero si legge come un'altra cosa.

   Il testo sta qui e non accanto al grafico di proposito: le note a piè di
   pagina erano diventate lunghe e si leggevano prima del grafico che dovevano
   spiegare. */
const INFO_GRAFICI = {
    'roster-attuale': {
        cosa: 'The players on this roster right now, with the points they scored while they were here.',
        base: 'Whole roster — starters and bench.',
        regola: 'The roster is the one of the week being played; with the season over, the last one. Whoever left is under Gone.',
    },
    'roster-passati': {
        cosa: 'Everyone who spent at least one week on this roster this season and is no longer on it — dropped or traded.',
        base: 'Whole roster — starters and bench.',
        regola: 'Points are only the ones scored for THIS team; the grey columns are the weeks with another team.',
    },
    'best-bench': {
        cosa: 'Everyone else on the roster today, best first.',
        base: 'Current roster, whoever is not already in the lineup.',
        regola: 'Same rule as the lineup: total points scored for this team.',
    },
    'roster-tutti': {
        cosa: 'Everyone who spent at least one week on this roster this season — still here or gone (dimmed) — with the points they scored while they were here.',
        base: 'Whole roster — starters and bench.',
        regola: 'Points scored for another team in the league, before or after, are not in the total: they are the grey columns.',
    },
    'scelte-squadra': {
        cosa: 'Every pick of this team against what the same pick has usually returned in the past drafts.',
        base: 'Points on any roster of the league, starting or on the bench, up to the last week played.',
        regola: 'Same count as "Draft: Value per Pick" in the League view. A word on the right appears only for the first five rounds, when the pick has let the team down.',
    },
    'scelte-giornate': {
        cosa: 'One column per week: the taller, the more points. The colour says whether he started, sat on the bench or was with another team.',
        base: 'All weeks, playoffs and Super Bowl included.',
        regola: 'The totals on the right count only the weeks on this roster.',
    },
    'lineup-reparti': {
        cosa: 'The best lineup of each of the four teams, compared one spot at a time.',
        base: 'Players on the rosters today (with the season over, the final ones).',
        regola: 'Points per game actually played for that team: a player just added has none yet.',
    },
    'mercato-linea': {
        cosa: 'When the roster changed: one row per player added during the season, and one per draft pick who is no longer here.',
        base: 'Whole roster, week by week. Players on it since the draft and still here are left out.',
        regola: 'A logo beside the bar is the league team he came from, or went to, in the very next week. A cross means nobody in the league had him.',
    },
    'confronto': {
        cosa: 'Each player\'s average per game this season against last season, on the same scale.',
        base: 'Everyone who has been on this roster this season, over the games the player actually played.',
        regola: 'One dot only means the other season has no games to compare. Rows with fewer than four games on one side are dimmed.',
    },
    'pickups': {
        cosa: 'Who arrived during the season: they were not among this team\'s draft picks.',
        base: 'Whole roster — starters and bench.',
        regola: 'The week shown is when they appeared on the roster; if they were dropped, the week after the last one they were here.',
    },
    'roster-finale': {
        cosa: 'The roster of the week being played; with the season over, the last one.',
        base: 'Whole roster — starters and bench.',
        regola: 'Points are the ones scored for THIS team, not the player\'s whole season.',
    },
    'best-lineup': {
        cosa: 'The best season-long performer for each lineup slot, among the players on the roster today.',
        base: 'Current roster only (with the season over, the final one): a bench player can take the slot, one who left cannot.',
        regola: 'Picked on total points scored for this team, slot by slot, never repeating a player.',
    },
    'standings': {
        cosa: 'Record, points for and points against of the four teams.',
        base: 'Starters only, regular season.',
        regola: 'Playoffs stay out: two games would skew the averages.',
    },
    'corsa': {
        cosa: 'Wins piling up week after week.',
        base: 'Real results, regular season.',
        regola: 'One line per team: where they cross, the lead changed hands.',
    },
    'fortuna': {
        cosa: 'How many of the other teams that week\'s score would have beaten.',
        base: 'Starters only.',
        regola: 'Green = actually won, red = lost. A week counts as luck only when the two disagree: you lost while beating most of the league, or the other way round. Playoffs are shown but never counted — the pairings work differently.',
    },
    'caldo': {
        cosa: 'Who is scoring above their own pace right now.',
        base: 'Starters only.',
        regola: 'The last three weeks against the team\u2019s own season average: it measures form, not how good the team is — a weak team playing above itself shows up here. It needs more than three weeks played, otherwise the two figures are the same weeks and every team lands on its own average.',
    },
    'scontro': {
        cosa: 'Where each team gains ground on the others, position by position.',
        base: 'Starters at that position.',
        regola: 'The per-position average against the league\'s: the bar is the edge (or the gap) on an average week.',
    },
    'panchina-cumulata': {
        cosa: 'What was left on the bench, adding up week after week.',
        base: 'Whole roster, but the number is about lineup decisions.',
        regola: 'NOT the sum of the bench\'s points. Each week we build the best lineup the roster could have fielded and subtract the one actually fielded: what remains is the regret. A bench player who scored less than the starter at his position adds nothing.',
    },
    'record-vero': {
        cosa: 'The real record next to the one you would have with an all-play schedule.',
        base: 'Starters only, regular season.',
        regola: 'The luck figure is the difference between the two: positive if the schedule helped, negative if it hurt.',
    },
    'forma': {
        cosa: 'Week-by-week points against the season average.',
        base: 'Starters only.',
        regola: 'The flat line is the season average: above it the team is beating its own pace.',
    },
    'upgrade': {
        cosa: 'Where to intervene: the weakest starter and who could replace him.',
        base: 'Starters for the comparison, unrostered players for the alternatives.',
        regola: 'It reads points per game, not totals: someone who arrived mid-season has few points but can be worth more than a player who has been here all along.',
    },
    'schierata-vs-ottima': {
        cosa: 'Two lines: what was actually fielded and the best lineup available, week by week.',
        base: 'Whole roster for the optimal line, starters for the real one.',
        regola: 'The gap between the lines IS what was left on the bench. Where they touch, that week the lineup was perfect.',
    },
    'margine': {
        cosa: 'By how much this team wins, and by how much it loses.',
        base: 'Real results, regular season.',
        regola: 'Narrow wins with heavy losses describe a different team from wide wins and close losses, at the same record.',
    },
    'per-ruolo-settimana': {
        cosa: 'Points from each position, week by week.',
        base: 'Starters at that position.',
        regola: 'The bench is not in here: this is what the fielded lineup produced.',
    },
    'distacco': {
        cosa: 'The gap from the league average, building up over time.',
        base: 'Starters only.',
        regola: 'Each week adds the difference between the team\'s points and the four-team average: the rising line is the one gaining ground.',
    },
    'per-ruolo': {
        cosa: 'How many points each position produced over the season.',
        base: 'Starters at that position.',
        regola: 'A position can be low because the player scores little or because he was rarely started: the week-by-week chart above tells the two apart.',
    },
    'costanza': {
        cosa: 'How much the weekly scores swing, this season.',
        base: 'Team scores — starters only, by definition. Regular-season weeks actually played.',
        regola: 'Each tick is one week, the curve is where those scores pile up. The dashed line is the average, ± is one standard deviation: the narrower the peak, the more predictable the team. Two teams with the same average can be opposites here. All-Time Stats does the same over every season.',
    },
    'valore-pick': {
        cosa: 'What each draft pick returned against what that pick usually returns, and which ones won games.',
        base: 'All the points scored on the roster of the team that drafted him, starting or on the bench, playoffs included.',
        regola: 'The line is the average of our past drafts, scaled to the weeks played. Early picks have to hold it; late picks above it are extra. The highlighted ones made the difference: most points as a starter in the weeks their team won. An early pick who plays badly and ends up on the bench shows up as a miss, with the reason next to his name; one who scores from the bench was a good pick left out of the lineup.',
    },
    'confronto-rose': {
        cosa: 'Rosters side by side, player against player in the same slot.',
        base: 'Each team\'s best season lineup.',
        regola: 'It compares slots, not totals: it says where a team is stronger, not by how much it won.',
    },
    'confronto-draftate': {
        cosa: 'The drafted teams side by side, slot by slot.',
        base: 'Draft picks only — whoever came later is out.',
        regola: 'It answers "who drafted better", ignoring what the market fixed afterwards.',
    },
    'top-ruolo': {
        cosa: 'The best at each position across the league this season.',
        base: 'Points scored as a starter.',
        regola: 'One name per position: it says who owns that slot in the league, not who has the deepest roster.',
    },
    'confronto-pickup': {
        cosa: 'What in-season pickups returned, team by team.',
        base: 'Only players who were not draft picks.',
        regola: 'The big number is points scored AS A STARTER; the small one beside it is everything they produced, bench weeks included.',
    },
    'infortuni': {
        cosa: 'Who ended up on the injury report, week by week.',
        base: 'Whole roster.',
        regola: 'The designation is the Friday one: it says whether he was in doubt, not whether he then played. "DNP" is the only confirmation, taken from the official game roster.',
    },
    'draft-vs-mercato': {
        cosa: 'How much of what the team actually fielded came from the draft, and how much from the market.',
        base: 'Points scored as starters only.',
        regola: 'Draft = players this team picked that year; market = anyone who arrived later, however they arrived. Bench weeks are out, so the two slices add up to the team\'s real score. A player drafted by someone else and picked up later counts as market.',
    },

    'classifiche': {
        cosa: 'Three rankings side by side: draft, market and bench.',
        base: 'Each has its own basis — which is exactly why this "i" is here.',
        regola: '<b>Best Draft</b>: the best lineup that could be fielded each week with the draft picks alone (the small number is everything those picks produced, bench included). <b>Best Pickups</b>: points scored as starters by players who arrived after the draft (small number: the total with bench weeks). <b>Points Left on the Bench</b>: NOT the sum of the bench, but the difference between the best possible lineup and the one actually fielded, week by week. All three include the playoffs.',
    },

    // Contro le proiezioni (dal 2026): i conti in data/proiezioni-lega.js
    'pj-startsit': {
        cosa: 'Whether going against ESPN\'s projections paid off when setting the lineup.',
        base: 'Whole roster of each week: starters and bench. Regular season.',
        regola: 'ESPN\'s lineup is the best one the roster allowed ranked by PROJECTION, with the same slots and the same rule as the best possible lineup elsewhere on this page. Where the lineup started was different, the gap in REAL points between the two is what the call was worth. A starter projected at zero (out, or on bye) is not a call but an empty slot, and is counted apart.',
    },
    'pj-vs': {
        cosa: 'How far the starters scored above or below what ESPN projected for them.',
        base: 'Starters only. Regular season.',
        regola: 'Week by week, real points of the starters minus the sum of their projections, added up. The projection is the last one ESPN published before kickoff.',
    },
    'pj-favoriti': {
        cosa: 'Who was the favourite before kickoff, and how many wins that was worth.',
        base: 'The two lineups as they were started. Regular season.',
        regola: 'The same win-probability model as the scoreboard banner, calibrated on every starter since 2019: each starter is centred on his projection with the spread measured for his position. Expected wins = the probabilities added up. Before kickoff that model is barely better than a coin flip over 2019–2025, so a gap of one or two wins is normal noise.',
    },
};


/**
 * Il riquadro con la spiegazione. Uno solo, riusato: appare accanto alla "i"
 * che si e' premuta e si chiude al clic fuori, con Escape o ripremendo la
 * stessa "i". Sta in fondo al `body` e non dentro al grafico perche' le card
 * ritagliano quello che esce dai loro bordi.
 */
let infoBox = null;
let infoAperta = null;

/**
 * Altre sezioni aggiungono le loro schede al catalogo.
 *
 * Il testo di un grafico sta accanto al grafico, non qui: All-Time Stats
 * registra le sue e usa lo stesso `sottoTitolo`, cosi' il riquadro si apre e si
 * chiude allo stesso modo in tutte e due le pagine senza una seconda copia del
 * meccanismo.
 */
export function registraInfo(schede) {
    Object.assign(INFO_GRAFICI, schede);
}

export function apriInfo(btn) {
    const dati = INFO_GRAFICI[btn.dataset.info];
    if (!dati) return;
    if (infoAperta === btn) { chiudiInfo(); return; }

    if (!infoBox) {
        infoBox = document.createElement('div');
        infoBox.className = 'an-info-box';
        document.body.appendChild(infoBox);
        document.addEventListener('click', (e) => {
            if (!infoBox.contains(e.target) && !e.target.closest('.an-info')) chiudiInfo();
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') chiudiInfo(); });
        window.addEventListener('scroll', () => chiudiInfo(), { passive: true });
    }

    infoBox.innerHTML = `
        <p class="an-info-cosa">${dati.cosa}</p>
        <p class="an-info-riga"><span>Counts</span> ${dati.base}</p>
        <p class="an-info-riga"><span>How</span> ${dati.regola}</p>`;
    infoBox.hidden = false;
    infoAperta = btn;
    btn.classList.add('is-on');

    // sotto alla "i", allineato a destra, e rientrato se sborderebbe
    const r = btn.getBoundingClientRect();
    const largo = Math.min(340, window.innerWidth - 24);
    infoBox.style.width = `${largo}px`;
    const destra = Math.min(window.scrollX + r.right, window.scrollX + window.innerWidth - 12);
    infoBox.style.left = `${Math.max(window.scrollX + 12, destra - largo)}px`;
    infoBox.style.top = `${window.scrollY + r.bottom + 8}px`;
}

function chiudiInfo() {
    if (!infoBox) return;
    infoBox.hidden = true;
    infoAperta?.classList.remove('is-on');
    infoAperta = null;
}

/** Titolo di un grafico con la sua "i": il testo sta in INFO_GRAFICI. */
export function sottoTitolo(id, testo, extra = '') {
    const info = INFO_GRAFICI[id]
        ? `<button class="an-info" type="button" data-info="${id}" aria-label="What am I looking at?">i</button>`
        : '';
    return `<h3 class="an-sub-title an-sub-title--info ${extra}" data-blocco="${id}">${testo}${info}</h3>`;
}


/**
 * Draft o mercato: da dove arrivano i punti che la squadra ha davvero
 * SCHIERATO.
 *
 * Una ciambella per squadra. La fetta grande sono i punti fatti da titolare
 * dai giocatori scelti al draft, l'altra quelli di chi e' arrivato dopo. Due
 * squadre con lo stesso totale possono averlo costruito in modi opposti — una
 * col draft, l'altra rifacendosi in stagione — e questa e' la domanda a cui
 * gli altri grafici non rispondono.
 *
 * Solo i punti da TITOLARE: la panchina non e' finita nel punteggio, e qui si
 * guarda cosa ha prodotto la formazione. Le due fette insieme fanno quindi il
 * totale della squadra, non la somma di tutto quello che la rosa ha segnato.
 */
function blockDraftVsMercato(model) {
    const dati = Object.values(TEAMS).map(t => {
        const { additions } = marketView(model, t.key);
        const presi = additions.reduce((acc, a) => acc + a.agg.ptsStarted, 0);
        const picks = (draftView(model, t.key) || []).filter(x => x.rec && x.agg);
        const draftati = picks.reduce((acc, x) => acc + x.agg.ptsStarted, 0);
        return { key: t.key, name: t.name, colore: CHART_COLORS[t.key] || '#888', draftati, presi };
    }).filter(d => d.draftati + d.presi > 0);

    if (!dati.length) return '';

    // Anello sottile, non una fetta di torta: due archi con le punte tonde,
    // staccati da un pelo di spazio. Il raggio e' uno solo — la larghezza la
    // fa lo `stroke`, non la differenza fra due raggi.
    const C = 62, R = 46;
    const giro = 2 * Math.PI * R;
    const STACCO = 7;                 // il buco fra i due archi, in unita' d'arco
    const ciambella = (d) => {
        const tot = d.draftati + d.presi;
        const quota = tot ? d.draftati / tot : 0;
        // con una quota piena (o vuota) niente stacco: un anello intero non ha
        // due capi da separare
        const stacco = quota > 0.02 && quota < 0.98 ? STACCO : 0;
        const arcoDraft = Math.max(0, quota * giro - stacco);
        const arcoMercato = Math.max(0, (1 - quota) * giro - stacco);
        return `
        <figure class="an-torta">
            <svg viewBox="0 0 ${C * 2} ${C * 2}" class="an-torta-svg" role="img"
                 aria-label="${escAttr(d.name)}: ${fmt(d.draftati, 0)} points from draft picks, ${fmt(d.presi, 0)} from pickups">
                <g transform="rotate(-90 ${C} ${C})">
                    ${arcoDraft > 0 ? `<circle class="an-torta-arco an-torta-draft" cx="${C}" cy="${C}" r="${R}"
                        stroke-dasharray="${arcoDraft.toFixed(2)} ${(giro - arcoDraft).toFixed(2)}"
                        stroke-dashoffset="${(-stacco / 2).toFixed(2)}"><title>Draft · ${fmt(d.draftati, 0)} pt</title></circle>` : ''}
                    ${arcoMercato > 0 ? `<circle class="an-torta-arco an-torta-mercato" cx="${C}" cy="${C}" r="${R}"
                        stroke-dasharray="${arcoMercato.toFixed(2)} ${(giro - arcoMercato).toFixed(2)}"
                        stroke-dashoffset="${(-(quota * giro + stacco / 2)).toFixed(2)}"><title>Market · ${fmt(d.presi, 0)} pt</title></circle>` : ''}
                </g>
                <text x="${C}" y="${C - 2}" class="an-torta-num" text-anchor="middle">${Math.round(quota * 100)}%</text>
                <text x="${C}" y="${C + 12}" class="an-torta-lbl" text-anchor="middle">draft</text>
            </svg>
            <figcaption>
                <span class="an-torta-team">${escAttr(d.name)}</span>
                <span class="an-torta-cifre">${fmt(d.draftati, 0)} <i>draft</i> · ${fmt(d.presi, 0)} <i>market</i></span>
            </figcaption>
        </figure>`;
    };

    return `
    ${sottoTitolo('draft-vs-mercato', 'Starter points: draft or market?')}
    <div class="an-torte" style="${dati.map(d => `--tc-${d.key}:${d.colore}`).join(';')}">
        ${dati.map(d => `<div class="an-torta-wrap" style="--tc-sel:${d.colore}">${ciambella(d)}</div>`).join('')}
    </div>
    <p class="an-footnote">Only points scored <b>as starters</b>: the two slices add up to the team's real score,
       not to everything the roster produced. The draft slice is in the team's colour.</p>`;
}

function leagueRankings(model) {
    const rows = Object.values(TEAMS).map(t => {
        const kpi = pointsComparison(model, t.key);
        const { additions } = marketView(model, t.key);
        // Due numeri diversi, e la differenza conta: da titolare sono i punti
        // che hanno messo nel tabellino della squadra, in totale ci sono anche
        // le settimane passate in panchina — presi e mai schierati.
        const pickupStarted = additions.reduce((s, a) => s + a.agg.ptsStarted, 0);
        const pickupPts = additions.reduce((s, a) => s + a.agg.pts, 0);
        const topPickup = additions[0] || null;
        const draftPicks = (draftView(model, t.key) || []).filter(p => p.rec && p.agg);
        // Tutti i punti delle scelte al draft, panchina compresa: il numero
        // grande e' la miglior formazione possibile con loro, questo e' quanto
        // hanno prodotto in tutto mentre erano in rosa.
        const draftedAll = draftPicks.reduce((s, p) => s + p.agg.pts, 0);
        const topDraft = draftPicks.length
            ? draftPicks.reduce((best, p) => p.agg.pts > best.agg.pts ? p : best)
            : null;
        // Playoff compresi, come Pickups e il grafico del draft: prima Draft e
        // Bench contavano la sola regular season e le tre classifiche
        // affiancate misuravano periodi diversi.
        return {
            key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888',
            drafted: kpi.drafted === null ? null : kpi.drafted + (kpi.po?.drafted || 0),
            draftedAll, pickupStarted, pickupPts, topPickup, topDraft,
            benchLost: kpi.benchLost + (kpi.po?.benchLost || 0),
            worstMiss: kpi.worstMiss,
        };
    });
    return {
        draft: [...rows].sort((a, b) => (b.drafted || 0) - (a.drafted || 0)),
        pickups: [...rows].sort((a, b) => b.pickupStarted - a.pickupStarted),
        bench: [...rows].sort((a, b) => b.benchLost - a.benchLost),
    };
}

/**
 * I punteggi settimanali di ogni squadra, uno per uno.
 *
 * Solo le giornate DAVVERO giocate: la stagione in corso si porta dietro le
 * settimane future a zero, e contarle schiacciava la nuvola contro lo zero
 * (col vecchio disegno il minimo era 0,0 per tutte e quattro). E solo regular
 * season, come la curva che questi numeri commentano (ridgeline).
 */
function scoreDistribution(model) {
    const out = {};
    const fine = getSeasonConfig(model.year).regularSeasonWeeks;
    for (const t of Object.values(TEAMS)) {
        for (const [wk, tw] of Object.entries(model.teamWeeks[t.key] || {})) {
            if (+wk <= fine && tw.score > 0) (out[t.key] ||= []).push(tw.score);
        }
    }
    return out;
}

/**
 * Ogni scelta del draft con quello che ha reso a chi l'ha presa: i punti da
 * titolare a parte da quelli rimasti in panchina, e quanto c'e' rimasta.
 */
function scelteDraft(model) {
    const out = [];
    for (const t of Object.values(TEAMS)) {
        const raw = rawFromTeamKey(model.draft?.teams, t.key);
        if (!raw) continue;
        for (const pick of model.draft.teams[raw] || []) {
            const rec = model.players.get(pick.name);
            const agg = rec ? aggregateOnTeam(rec, t.key) : null;
            // Quanto ha inciso: i punti da titolare nelle giornate vinte, e
            // quante di quelle si sono chiuse con meno punti di quelli che ha fatto.
            let vinte = 0, puntiVinte = 0, strette = 0;
            for (const w of agg?.weeks || []) {
                const g = rec.weeks[w], tw = model.teamWeeks[t.key]?.[w];
                const loro = tw && model.teamWeeks[tw.opp]?.[w]?.score;
                if (!g.started || loro === undefined || !(tw.score > loro)) continue;
                vinte++;
                puntiVinte += g.pts;
                if (g.pts > tw.score - loro) strette++;
            }
            out.push({
                vinte, puntiVinte, strette,
                pick: Number(pick.pick), name: pick.name, position: pick.position, nflTeam: rec?.nflTeam || '',
                teamKey: t.key, teamName: t.name, color: CHART_COLORS[t.key] || '#888',
                schierati: agg?.ptsStarted || 0,
                panchina: agg ? agg.pts - agg.ptsStarted : 0,
                altrove: rec ? ptsElsewhere(rec, t.key) : 0,
                liberi: 0, esclusi: 0,          // li mette puntiDaSvincolato
                titolare: agg?.gamesStarted || 0,
                settimane: agg?.games || 0,
                vuote: agg ? agg.weeks.filter(w => !rec.weeks[w].pts).length : 0,
                ultima: agg?.lastWeekOn || 0,
            });
        }
    }
    return out.sort((a, b) => a.pick - b.pick);
}

/** Vittorie e sconfitte di regular season, dai punteggi delle giornate giocate. */
function recordStagione(model, key) {
    let v = 0, p = 0;
    for (const [wk, tw] of Object.entries(model.teamWeeks[key] || {})) {
        const loro = model.teamWeeks[tw.opp]?.[wk]?.score;
        if (Number(wk) > getSeasonConfig(model.year).regularSeasonWeeks || loro === undefined || !(tw.score + loro > 0)) continue;
        if (tw.score > loro) v++; else if (tw.score < loro) p++;
    }
    return { v, p };
}

const ATTESA_SVINCOLATO = 4;
/**
 * I punti fatti nelle settimane in cui il giocatore non era in nessuna rosa.
 * Contano (`liberi`) solo le ultime 4 prima che qualcuno lo riprenda: e'
 * l'attesa tipica di chi torna, e sono le partite che l'hanno fatto riprendere.
 * Quelle piu' vecchie e quelle dopo il taglio definitivo restano fuori
 * (`esclusi`, deciso con l'utente, 2026-12-17).
 * QB/RB/WR/TE da unrostered_scores; kicker, difese e chi non e' mai stato in
 * una rosa da Sleeper (le stesse due fonti di scripts/build-draft-expected.py,
 * che fa la linea). Ritorna chi non si e' riusciti a leggere.
 */
async function puntiDaSvincolato(model, scelte) {
    const mancano = [];
    await Promise.all(scelte.map(async (p) => {
        const sue = model.players.get(p.name)?.weeks || {};
        const vuote = [...model.playedWeeks].filter(w => !sue[w]);
        if (!vuote.length) return;
        try {
            let partite;
            if (['K', 'DEF'].includes(p.position) || !Object.keys(sue).length) {
                const id = await resolveSleeperId(p.name, p.position, [model.year]);
                if (!id) throw new Error('Sleeper id');
                partite = new Map((await getPlayerWeekly(id, model.year, p.position)).map(g => [g.week, g]));
            } else partite = await getUnrosteredScores(p.name, model.year);
            const inRosa = [...model.playedWeeks].filter(w => sue[w]);
            for (const w of vuote) {
                const pts = Number(partite.get(w)?.pts) || 0;
                p[inRosa.some(r => r > w && r <= w + ATTESA_SVINCOLATO) ? 'liberi' : 'esclusi'] += pts;
            }
        } catch { mancano.push(p.name); }
    }));
    return mancano;
}

async function montaValoreDraft(el, model) {
    const scelte = scelteDraft(model);
    const giornate = model.playedWeeks.size;
    if (!el) return;
    if (!scelte.length || !giornate) {
        el.innerHTML = emptyState(scelte.length ? 'The season has not started yet' : `Draft data not available for ${model.year}`);
        return;
    }
    const squadre = Object.values(TEAMS)
        .map(t => ({ key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', ...recordStagione(model, t.key) }))
        .sort((a, b) => b.v - a.v || a.p - b.p)
        .map(t => ({ ...t, record: `${t.v}–${t.p}` }));
    const mancano = await puntiDaSvincolato(model, scelte);
    if (!el.isConnected) return;
    montaDraftValue(el, { scelte, giornate, squadre, anno: model.year, mancano }, {
        foto: (p) => headshotImg(p, 'dv-foto'),
        ruoli: ROLE_COLORS,
        squadraDi: (raw) => {
            const key = teamKeyFromRaw(raw);
            return { name: TEAMS[key]?.name || raw, color: CHART_COLORS[key] || '#888' };
        },
        idrata: hydrateImages,
    }).catch(e => console.error('Draft value error:', e));
}

function topFlopPerformances(model, limit = 10) {
    const rows = [];
    for (const rec of model.players.values()) {
        for (const [wkStr, w] of Object.entries(rec.weeks)) {
            if (!w.started) continue; // solo prestazioni da titolare
            // `nflTeam` serve alla foto: il servizio immagini cerca prima per
            // squadra NFL e solo in mancanza tira a indovinare dal nome.
            rows.push({
                name: rec.name, position: rec.position, nflTeam: rec.nflTeam || '',
                teamKey: w.teamKey, wk: Number(wkStr), pts: w.pts, stats: w.stats,
            });
        }
    }
    rows.sort((a, b) => b.pts - a.pts);
    return {
        top: rows.slice(0, limit),
        flop: rows.slice(-limit).reverse(), // peggiore in cima
    };
}

// Classifica individuale per ruolo su TUTTA la lega: punti su ogni settimana
// giocata, anche in panchina — "quanto ha prodotto", non "quanto ha reso a chi
// lo schierava". Il team mostrato è quello che lo aveva nell'ultima settimana
// in cui ha giocato, solo per contesto.
function leaguePositionLeaders(model) {
    const byPos = {};
    for (const rec of model.players.values()) {
        if (!ROLES.includes(rec.position)) continue;
        let pts = 0, games = 0;
        const stats = {};
        let lastWk = -1, teamKey = null;
        for (const [wkStr, w] of Object.entries(rec.weeks)) {
            pts += w.pts;
            if (haGiocato(w)) games++;
            sumStats(stats, w.stats);
            const wk = Number(wkStr);
            if (wk >= lastWk) { lastWk = wk; teamKey = w.teamKey; }
        }
        if (pts <= 0) continue;
        (byPos[rec.position] ||= []).push({ rec, pts, games, perGame: games ? pts / games : 0, stats, teamKey });
    }
    return byPos;
}

function leaderRowHtml(row, i, mode) {
    const { rec, pts, perGame, games, stats, teamKey } = row;
    const val = mode === 'perGame' ? perGame : pts;
    const team = TEAMS[teamKey];
    // `keyStatLine` restituisce gia' i suoi separatori: va spezzata, altrimenti
    // il nowrap dei pezzi rende l'intera riga di statistiche un blocco unico
    // piu' largo della colonna.
    const noteBits = [team ? team.name : null, `${fmt(games)} G`,
        ...String(keyStatLine(rec.position, stats) || '').split(' · ')].filter(Boolean);
    return `
    <div class="st-leader-row${i >= 5 ? ' an-leader-row--extra' : ''}${i === 0 ? ' st-leader-row--top' : ''}">
        <span class="st-leader-rank">${i + 1}</span>
        ${headshotImg(rec, 'st-leader-img')}
        <span class="st-leader-name st-leader-name--wrap">
            <span class="st-leader-nm">${nomeGiocatore(rec.name, rec.position)}</span>
            <span class="st-leader-team">${notaPezzi(noteBits)}</span>
        </span>
        <span class="st-leader-value">${fmt(val, mode === 'perGame' ? 1 : 0)}</span>
    </div>`;
}

function positionLeaderCard(pos, rows, mode) {
    if (!rows.length) return '';
    const sorted = [...rows].sort((a, b) => (mode === 'perGame' ? b.perGame - a.perGame : b.pts - a.pts)).slice(0, 15);
    const hasExtra = sorted.length > 5;
    // `an-leader-card` non porta piu' grafica: resta perche' e' l'aggancio del
    // pulsante "show more", che cerca il proprio contenitore con closest().
    return `
    <div class="st-leader-panel an-leader-card">
        <div class="st-leader-panel-title">${pos}</div>
        ${sorted.map((r, i) => leaderRowHtml(r, i, mode)).join('')}
        ${hasExtra ? `<button class="an-leader-toggle" type="button" data-leader-toggle>Show ${sorted.length - 5} more</button>` : ''}
    </div>`;
}

function renderPositionLeaders(model) {
    const byPos = leaguePositionLeaders(model);
    const cards = ROLES.map(pos => positionLeaderCard(pos, byPos[pos] || [], leaderMode)).filter(Boolean).join('');
    if (!cards) return '';
    return `
    ${sottoTitolo('top-ruolo', `Top Performers by Position`, 'an-rule')}
    <div class="an-controls">
        <div class="an-avg-toggle">
            <span class="an-avg-label">Points:</span>
            <button class="an-avg-pill${leaderMode === 'total' ? ' active' : ''}" data-leader-mode="total">Total</button>
            <button class="an-avg-pill${leaderMode === 'perGame' ? ' active' : ''}" data-leader-mode="perGame">Per Game</button>
        </div>
    </div>
    <div class="an-leader-grid">${cards}</div>
    <p class="an-footnote">Every week a player was on a roster, starter or not; G counts the games he played, so byes and injuries don't drag the average down. Tap a card to see more than the top 5.</p>`;
}

/* ---------- Andamento di stagione: blocchi a schermo ---------- */

const fmt1n = (n) => fmt(n, 1);
const segno = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt1n(Math.abs(n))}`;
// Record all-play: sono conteggi, non misure. I decimali servono solo se un
// pareggio ha prodotto un mezzo punto.
const fmtAp = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

function seasonEmpty(testo) {
    return `<p class="an-footnote an-season-empty">${testo}</p>`;
}

/**
 * Classifica in due misure: il record e i punti, fatti contro subiti.
 * Punti fatti e subiti hanno la STESSA unità, quindi stanno sullo stesso asse:
 * la distanza fra i due punti è il saldo, e si vede a colpo d'occhio chi vince
 * segnando e chi vince perché ha incontrato avversari in giornata storta.
 */
function blockStandings(model) {
    const { weeks, teams } = allPlayRecords(model);
    if (!weeks.length) return seasonEmpty('The season has not started yet.');

    const righe = [...teams]
        .map(t => {
            let pf = 0, pa = 0;
            for (const g of t.weeks) {
                pf += g.pts;
                const opp = g.opp ? model.teamWeeks[g.opp]?.[g.wk] : null;
                pa += opp ? opp.score : 0;
            }
            return { t, pf, pa };
        })
        .sort((a, b) => (b.t.w - a.t.w) || (b.pf - a.pf))
        .map(({ t, pf, pa }) => ({
            label: `${t.name}  ${t.w}–${t.l}${t.t ? `–${t.t}` : ''}`,
            a: pf,
            b: pa,
            // i numeri per esteso: la posizione dice il rapporto, la scritta il valore
            meta: `${fmt(pf, 0)} for · ${fmt(pa, 0)} against`,
            tip: `${t.name} — ${t.w}–${t.l}, ${fmt(pf, 1)} for, ${fmt(pa, 1)} against`,
        }));

    // asse ristretto ai dati: i valori stanno tutti sui 2000 e lo scarto vale
    // una settantina di punti — da zero non si distinguerebbe nulla
    const tutti = righe.flatMap(r => [r.a, r.b]);
    const base = Math.floor(Math.min(...tutti) / 100) * 100 - 100;

    return `
    ${sottoTitolo('standings', `Record, points for and against`)}
    <p class="an-footnote">Regular season. The gap between the two dots is the balance:
       to the right of the grey one means scoring more than conceding.</p>
    ${dumbbell(righe, {
        a: { name: 'Points for', color: 'var(--accent-red)' },
        b: { name: 'Points against', color: 'var(--text-muted)' },
        fmt: (v) => fmt(v, 0), labelW: 190, width: 1000, rightW: 210,
        min: Math.max(0, base),
    })}`;
}

/** 1. La corsa: vittorie cumulate settimana per settimana. */
function blockRecordRace(model) {
    const { weeks, teams } = allPlayRecords(model);
    if (!weeks.length) return seasonEmpty('The season has not started yet.');

    const stagione = colonneStagione(model.year);
    // I playoff proseguono la linea tratteggiati (`po`): si vede come e'
    // andata a finire, il record resta quello di regular season.
    const postseason = (t) => teamWeekLog(model, t.key).filter(g => g.playoff);
    const serie = teams.map(t => {
        let vinte = t.w, perse = t.l;
        return {
            name: t.name, color: CHART_COLORS[t.key] || '#888',
            values: t.recordByWeek.concat(postseason(t).map(g => {
                if (g.esito === 'W') vinte++; else if (g.esito === 'L') perse++;
                return { wk: g.wk, score: vinte, label: `${vinte}–${perse}`, note: '(playoffs included)', po: true };
            })),
        };
    });
    const capolista = [...teams].sort((a, b) => b.w - a.w)[0];

    // La stessa corsa senza il calendario: ogni giornata contro tutti e tre.
    const serieAp = teams.map(t => {
        let vinte = 0, perse = 0;
        return {
            name: t.name, color: CHART_COLORS[t.key] || '#888',
            values: t.weeks.map(g => {
                vinte += g.battuti;
                perse += g.avversari - g.battuti;
                return { wk: g.wk, score: vinte, label: `${fmtAp(vinte)}–${fmtAp(perse)}` };
            }).concat(postseason(t).map(g => {
                vinte += g.battuti;
                perse += g.avversari - g.battuti;
                return { wk: g.wk, score: vinte, label: `${fmtAp(vinte)}–${fmtAp(perse)}`, note: '(playoffs included)', po: true };
            })),
        };
    });
    const apCapolista = [...teams].sort((a, b) => b.apW - a.apW)[0];

    return `
    ${sottoTitolo('corsa', `The race: wins week by week`)}
    <p class="an-footnote">Cumulative wins; hover any week to read every team's record
       at that point. ${capolista.name} leads on ${capolista.w}–${capolista.l}.</p>
    ${lineChartHTML(serie, { stagione })}
    <h4 class="an-season-sub">And if every week everyone played everyone</h4>
    <p class="an-footnote">The same race with the schedule taken out: three head-to-heads a week
       for everybody. ${apCapolista.name} leads on ${fmtAp(apCapolista.apW)}–${fmtAp(apCapolista.apL)}.
       Where the two charts disagree, the calendar did the talking.</p>
    ${lineChartHTML(serieAp, { stagione })}`;
}

/** 2. Fortuna: solo le giornate in cui l'esito ha smentito il campo. */
function blockLuck(model) {
    const { weeks, teams } = allPlayRecords(model);
    if (!weeks.length) return '';

    // Una curva sola: la regular season si accumula, poi dopo l'ultima giornata
    // il conto si AZZERA e i playoff ripartono da zero — lì una stagione di
    // sfortuna non vale niente, si riparte pari.
    const cfg = getSeasonConfig(model.year);
    const serie = teams.map(t => {
        const log = teamWeekLog(model, t.key);
        let corsa = 0, azzerato = false;
        const values = [];
        for (const g of log) {
            if (g.playoff && !azzerato) {
                azzerato = true;
                corsa = 0;
                // Una colonna vuota fra regular season e playoff, dove il conto
                // torna a zero: così l'azzeramento si vede come uno stacco e la
                // prima giornata di playoff mostra il SUO valore, non lo zero.
                values.push({ wk: cfg.regularSeasonWeeks + 0.5, score: 0, label: '0', note: '(reset)' });
            }
            corsa += g.verdetto;
            values.push({
                wk: g.wk, score: corsa, label: segno(corsa),
                note: `${g.playoff ? 'playoff · ' : ''}${g.verdetto > 0 ? 'stolen' : g.verdetto < 0 ? 'robbed' : 'earned'}`,
            });
        }
        return { name: t.name, color: CHART_COLORS[t.key] || '#888', values };
    });
    const derubata = [...teams].sort((a, b) => a.luck - b.luck)[0];
    const baciata = [...teams].sort((a, b) => b.luck - a.luck)[0];

    return `
    ${sottoTitolo('fortuna', `Luck, week by week`)}
    <p class="an-footnote">A week counts only when the result contradicts the field:
       <b>beat two of three and lose</b> is −1, <b>beat one of three and win</b> is +1.
       Everything else is earned — losing after beating nobody is a bad week, not bad luck.
       ${derubata.luck < 0 ? `${derubata.name} was robbed ${derubata.sfortunate} times.` : ''}
       ${baciata.luck > 0 ? `${baciata.name} stole ${baciata.fortunate}.` : ''}
       After the last regular week the count <b>resets to zero</b>: in the playoffs a season
       of bad luck buys nothing.</p>
    ${lineChartHTML(serie, { stagione: colonneStagione(model.year), yFmt: (v) => (Number.isInteger(v) ? segno(v) : '') })}`;
}

/** 2. Chi è caldo adesso: ultime tre giornate contro la propria media. */
function blockForm(model) {
    const forma = teamForm(model);
    if (!forma.length) return seasonEmpty('The season has not started yet.');

    // A inizio stagione le ultime N giornate SONO tutta la stagione, e ogni
    // squadra sta per forza sulla propria media: quattro pallini al centro e
    // "0,0%" per tutti. Non c'e' niente da leggere, quindi il blocco non esce
    // affatto — ne' grafico ne' spiegazione.
    if (playedWeeks(model).length <= FORM_N) return '';
    const righe = [...forma]
        .sort((a, b) => (b.recente - b.media) - (a.recente - a.media))
        .map(t => ({
            label: t.name,
            value: t.recente,
            ref: t.media,
            meta: `${t.media > 0 ? segno(((t.recente - t.media) / t.media) * 100) + '%' : '—'}`,
            tip: `${t.name} — last ${t.giornate}: ${fmt1n(t.recente)} pt, season ${fmt1n(t.media)} pt`,
        }));
    return `
    ${sottoTitolo('caldo', `Who is hot right now`)}
    <p class="an-footnote">Average of the last three weeks against the team's own season average.
       The cumulative chart further down is dominated by the early weeks and hides current form.</p>
    ${dotPlot(righe, { axisLabel: 'season average', fmt: fmt1n })}`;
}

/** 3. Vantaggio per ruolo: dove si vince il confronto. */
function blockPositionEdge(model) {
    const { weeks, perTeam, lega } = positionEdge(model);
    if (!weeks.length) return seasonEmpty('The season has not started yet.');

    const gruppi = ROLES.map(pos => {
        const righe = Object.values(perTeam)
            .map(t => ({
                label: t.name,
                value: t.medie[pos],
                ref: lega[pos],
                meta: segno(t.medie[pos] - lega[pos]),
                tip: `${t.name} — ${pos} ${fmt1n(t.medie[pos])} pt/week, league ${fmt1n(lega[pos])}`,
            }))
            .sort((a, b) => b.value - a.value);
        return `
        <div class="an-edge-group">
            <span class="an-edge-pos">${pos}</span>
            ${dotPlot(righe, { axisLabel: `league ${fmt1n(lega[pos])}`, fmt: fmt1n })}
        </div>`;
    }).join('');

    return `
    ${sottoTitolo('scontro', `Where each team wins the matchup`)}
    <p class="an-footnote">Points per week from starters in each position, against the league
       average in the same position. Right of the line is an edge, left is a hole.</p>
    <div class="an-edge-grid">${gruppi}</div>`;
}

/** 4. Efficienza di formazione giornata per giornata. */
function blockEfficiency(model) {
    const eff = lineupEfficiency(model);
    if (!eff.length) return seasonEmpty('The season has not started yet.');
    // Le percentuali settimana per settimana erano quattro linee che si
    // incrociavano di continuo e non si leggeva niente. La panchina CUMULATA
    // invece sale e basta: le linee non si aggrovigliano, e la pendenza dice
    // esattamente in quali settimane si è sbagliato di più.
    const curve = eff.map(t => {
        let persi = 0;
        return {
            name: t.name, color: CHART_COLORS[t.key] || '#888',
            values: [...t.giornate, ...t.giornatePo].map(g => {
                persi += g.ottimale - g.schierati;
                return {
                    wk: g.wk, score: persi, label: fmt(persi, 1), po: t.giornatePo.includes(g),
                    note: `(W${g.wk}: −${fmt(g.ottimale - g.schierati, 1)})`,
                };
            }),
        };
    });
    const migliore = [...eff].sort((a, b) => b.effMedia - a.effMedia)[0];
    return `
    ${sottoTitolo('panchina-cumulata', `Points left on the bench, adding up`)}
    <p class="an-footnote">Every week the gap between what was started and the best lineup
       available, piling up. A flat stretch is a manager getting it right; a steep one is a
       week thrown away. Best of the season: <b>${migliore.name}</b>,
       ${fmt1n(migliore.effMedia)}% of the maximum.</p>
    ${lineChartHTML(curve, { stagione: colonneStagione(model.year) })}`;
}

/* ---------- Andamento: le versioni riferite alla singola squadra ---------- */

/** Record, all-play e fortuna della squadra scelta, giornata per giornata. */
function teamLuckHTML(model, teamKey) {
    const { weeks, teams } = allPlayRecords(model);
    const t = teams.find(x => x.key === teamKey);
    const log = teamWeekLog(model, teamKey);
    if (!weeks.length || !t || !log.length) return '';

    const girate = t.weeks.filter(g => g.verdetto !== 0);
    const cfg = getSeasonConfig(model.year);

    const colonna = (g) => {
        if (g.vuota) {
            const etichetta = g.sb ? 'SB' : g.playoff ? 'PO' : g.wk;
            return `
        <div class="an-luck-week an-luck-week--empty${g.playoff ? ' an-luck-week--po' : ''}" title="W${g.wk}${g.playoff ? ' · playoff' : ''}: not played">
            <span class="an-luck-bar"><span style="height:0"></span></span>
            <span class="an-luck-wk">${etichetta}</span>
        </div>`;
        }
        const cls = g.esito === 'W' ? 'win' : g.esito === 'L' ? 'loss' : 'tie';
        const verdetto = g.playoff ? 'playoff'
            : g.verdetto > 0 ? 'stolen' : g.verdetto < 0 ? 'robbed' : 'earned';
        const etichetta = g.sb ? 'SB' : g.playoff ? 'PO' : g.wk;
        return `
        <div class="an-luck-week an-luck-week--${cls}${g.playoff ? ' an-luck-week--po' : ''}"
             title="W${g.wk}${g.playoff ? ' · playoff' : ''}: ${fmt(g.pts, 2)} pt, beats ${fmtAp(g.battuti)} of ${g.avversari} — ${g.esito || '—'} (${verdetto})">
            <span class="an-luck-bar"><span style="height:${(g.battuti / (g.avversari || 1)) * 100}%"></span></span>
            <span class="an-luck-wk">${etichetta}</span>
        </div>`;
    };

    const playoff = log.filter(g => g.playoff);
    // La striscia mostra SEMPRE tutta la stagione, playoff e Super Bowl
    // compresi: le giornate non ancora giocate (o i playoff di chi e' fuori)
    // restano colonne grigie e si colorano man mano. Prima c'erano solo le
    // giornate giocate, e nella week 1 la striscia era una colonna sola.
    const perSettimana = new Map(log.map(g => [g.wk, g]));
    const stagione = Array.from({ length: cfg.superBowlWeek }, (_, i) => {
        const wk = i + 1;
        return perSettimana.get(wk) || {
            wk, vuota: true, playoff: wk > cfg.regularSeasonWeeks, sb: wk === cfg.superBowlWeek,
        };
    });
    const daPo = cfg.regularSeasonWeeks;

    // I due record di post-season, che quelli veri non contano: stanno accanto
    // ai loro, in oro come la graffa, cosi' si leggono senza confondersi.
    // L'all-play si somma allo stesso modo della regular season — quante delle
    // altre squadre quel punteggio avrebbe battuto, giornata per giornata.
    const poRec = playoff.reduce((a, g) => {
        if (g.esito === 'W') a.w++; else if (g.esito === 'L') a.l++; else if (g.esito === 'T') a.t++;
        a.apW += g.battuti;
        a.apL += g.avversari - g.battuti;
        return a;
    }, { w: 0, l: 0, t: 0, apW: 0, apL: 0 });
    const poTag = (testo) => `<i class="an-luck-po-rec" title="Playoffs and Super Bowl, not counted in the number">${testo} PO</i>`;
    const poHtml = playoff.length
        ? poTag(`${poRec.w}–${poRec.l}${poRec.t ? `–${poRec.t}` : ''}`) : '';
    const poApHtml = playoff.length
        ? poTag(`${fmtAp(poRec.apW)}–${fmtAp(poRec.apL)}`) : '';

    // Graffa oro sopra le sole giornate di playoff: la griglia le allinea in
    // colonna, quindi basta dire da quale colonna parte.
    const graffa = `
        <svg class="an-luck-brace" viewBox="0 0 100 12" preserveAspectRatio="none"
             style="grid-column:${daPo + 1} / -1" aria-hidden="true">
            <path d="M0,12 Q0,7 5,7 L45,7 Q50,7 50,0 Q50,7 55,7 L95,7 Q100,7 100,12"
                  fill="none" stroke="var(--accent-amber)" stroke-width="1.6"
                  vector-effect="non-scaling-stroke"/>
        </svg>
        <span class="an-luck-po-label" style="grid-column:${daPo + 1} / -1">Playoffs</span>`;

    return `
    ${sottoTitolo('record-vero', `Record: earned or scheduled?`)}
    <div class="an-luck-kpi">
        <div><b>${t.w}–${t.l}${t.t ? `–${t.t}` : ''}${poHtml}</b><span>Real record</span></div>
        <div><b>${fmtAp(t.apW)}–${fmtAp(t.apL)}${poApHtml}</b><span>All-play record</span></div>
        <div class="${t.luck > 0 ? 'an-luck-good' : t.luck < 0 ? 'an-luck-bad' : ''}">
            <b>${segno(t.luck)}</b><span>Luck</span>
        </div>
    </div>
    <p class="an-footnote">The bar is how many of the other teams that score would have beaten.
       Green = won for real, red = lost. A week counts as luck only when the two disagree:
       <b>${t.sfortunate}</b> robbed, <b>${t.fortunate}</b> stolen${girate.length
            ? ` (${girate.map(g => `W${g.wk}`).join(', ')})` : ''}.
       Playoffs are shown but never counted: the pairings are different.</p>
    <div class="an-luck-strip" style="--cols:${stagione.length}">
        ${graffa}
        ${stagione.map(colonna).join('')}
    </div>`;
}

/** Punti giornata per giornata della squadra, con la sua media come metro. */
function teamFormHTML(model, teamKey) {
    const t = teamForm(model).find(x => x.key === teamKey);
    if (!t || !t.punti.length) return '';
    // I playoff proseguono la curva in oro: sono le partite che contano di più,
    // e vanno viste. Il primo punto è l'ultima di regular season, così le due
    // linee si toccano invece di apparire staccate.
    const log = teamWeekLog(model, teamKey);
    const po = log.filter(g => g.playoff);
    const ultimaRs = t.punti[t.punti.length - 1];
    const serie = [
        {
            name: t.name, color: CHART_COLORS[t.key] || '#888',
            values: t.punti.map(p => ({ wk: p.wk, score: p.score })),
        },
        {
            name: 'Season avg', color: 'var(--text-muted)',
            values: log.map(g => ({ wk: g.wk, score: t.media, label: fmt1n(t.media) })),
        },
    ];
    if (po.length) {
        serie.push({
            name: 'Playoffs', color: 'var(--accent-amber)',
            values: [{ wk: ultimaRs.wk, score: ultimaRs.score }].concat(po.map(g => ({
                wk: g.wk, score: g.pts,
                note: `(${g.esito === 'W' ? 'won' : 'lost'})`,
            }))),
        });
    }
    const scarto = t.media > 0 ? ((t.recente - t.media) / t.media) * 100 : 0;
    return `
    ${sottoTitolo('forma', `Form`)}
    <p class="an-footnote">Last ${t.giornate} weeks at <b>${fmt1n(t.recente)}</b> pt per week
       against a season average of <b>${fmt1n(t.media)}</b>: ${segno(scarto)}%.</p>
    ${lineChartHTML(serie, { stagione: colonneStagione(model.year) })}`;
}

/** Vantaggio per ruolo della squadra contro la media di lega. */
function teamEdgeHTML(model, teamKey) {
    const { weeks, perTeam, lega } = positionEdge(model);
    const t = perTeam[teamKey];
    if (!weeks.length || !t) return '';
    const righe = ROLES
        .map(pos => ({
            label: pos,
            value: t.medie[pos],
            ref: lega[pos],
            meta: segno(t.medie[pos] - lega[pos]),
            tip: `${pos} — ${fmt1n(t.medie[pos])} pt/week, league ${fmt1n(lega[pos])}`,
        }))
        .sort((a, b) => (b.value - b.ref) - (a.value - a.ref));
    return `
    ${sottoTitolo('scontro', `Where this team wins the matchup`)}
    <p class="an-footnote">Points per week from starters in each position, against the league
       average in the same position.</p>
    ${dotPlot(righe, { axisLabel: 'league average', fmt: fmt1n })}`;
}

/* ============================================================
   DOVE CERCARE UN RINFORZO — sotto "Where this team wins the matchup":
   nei ruoli in cui la squadra sta sotto la media di lega, chi c'era di libero
   che avrebbe fatto meglio del suo titolare più debole.
   ============================================================ */

// Un titolare vero, non un tappabuchi di un paio di giornate.
const UPGRADE_MIN_START = 3;

// Quanto sotto la propria previsione deve stare un titolare perché il divario
// si spieghi con lui e non col rinforzo. Vedi la nota in `upgradeVerdict`.
const UPGRADE_SOTTO_PREVISIONE = 0.80;

/**
 * Proiezione PER PARTITA dalle stesse previsioni di preseason che alimentano le
 * pagelle del draft e la pagina Projections. Sono un totale di stagione, quindi
 * si divide per le gare previste (Sleeper ne dichiara 18; se non le dichiara si
 * usano le 17 della regular season).
 *
 * Non è un secondo metro migliore del primo: è quello che ci si aspettava PRIMA
 * che si giocasse. Serve a distinguere due cose che i punti fatti confondono —
 * un libero forte da uno in stato di grazia, un titolare debole da uno sfortunato.
 */
function projPerGame(projMap, name, pos) {
    if (!projMap) return null;
    const e = matchProjection(projMap, name, pos);
    if (!e || e.projPts == null) return null;
    const gare = e.gp && e.gp > 0 ? e.gp : 17;
    return e.projPts / gare;
}

/**
 * Confronto PER PARTITA, non sul totale del ruolo: a WR ci sono due titolari,
 * e mettere un singolo free agent contro la somma dei due sarebbe un paragone
 * falso. Si prende quindi il titolare più debole del ruolo e lo si mette
 * accanto ai liberi, media contro media.
 */
function upgradeSuggestions(model, teamKey, byPosition, medieStagione, projMap) {
    const { weeks, perTeam, lega } = positionEdge(model);
    const t = perTeam[teamKey];
    if (!weeks.length || !t || !byPosition) return [];

    const minPartite = Math.max(3, Math.ceil(weeks.length / 2));
    // solo chi c'e' ancora: il "titolare piu' debole" era spesso uno gia' tagliato
    const { nomi } = rosaAttuale(model, teamKey);
    const rosa = seasonView(model, teamKey).filter(r => nomi.has(r.rec.name));

    const out = [];
    for (const pos of ROLES) {
        const deficit = lega[pos] - t.medie[pos];
        if (deficit <= 0) continue;               // qui la squadra è già sopra la media
        const liberi = byPosition[pos];
        if (!liberi?.length) continue;            // K e DEF non sono coperti dalla fonte

        // Il titolare più debole del ruolo, misurato sulla stagione NFL intera
        // come i liberi. Le presenze da titolare servono solo a dire "questo è
        // uno che gioca", non a fare la media: su 3-4 presenze il minimo
        // pescava il più sfortunato invece del più debole.
        const suoi = rosa
            .filter(r => r.rec.position === pos && r.agg.gamesStarted >= UPGRADE_MIN_START)
            .map(r => {
                const st = seasonAverageOf(medieStagione, r.rec.name);
                return st ? {
                    name: r.rec.name, media: st.avg, gare: st.games, start: r.agg.gamesStarted,
                    proj: projPerGame(projMap, r.rec.name, pos),
                } : null;
            })
            .filter(Boolean)
            .sort((a, b) => a.media - b.media);
        if (!suoi.length) continue;
        const debole = suoi[0];

        // fra i liberi solo chi ha giocato abbastanza: un exploit di due
        // giornate non è un rinforzo, è rumore
        const candidati = liberi
            .filter(p => p.weeks.length >= minPartite)
            .map(p => ({
                name: p.name, team: p.team,
                media: p.totPts / p.weeks.length, gare: p.weeks.length,
                proj: projPerGame(projMap, p.name, pos),
            }))
            .filter(p => p.media > debole.media)
            .sort((a, b) => b.media - a.media)
            .slice(0, 3)
            .map(c => ({
                ...c,
                // guadagno atteso: la stessa differenza, ma sui numeri di
                // preseason. Se è negativa il sorpasso è tutto dentro l'anno.
                gainAtteso: c.proj != null && debole.proj != null ? c.proj - debole.proj : null,
            }));
        if (!candidati.length) continue;

        out.push({ pos, deficit, debole, candidati });
    }
    return out.sort((a, b) => b.deficit - a.deficit);
}

/**
 * Verdetto dal confronto fra i due metri. Il guadagno vero dice cos'è successo,
 * quello atteso dice se ci si poteva contare: insieme separano un giocatore
 * sottovalutato da uno in stato di grazia.
 */
function upgradeVerdict(c, debole) {
    if (c.gainAtteso == null) return null;
    if (c.gainAtteso > 0) return { cls: 'ok', txt: 'Expected too' };
    // batte il titolare pur essendo previsto sotto: o è esploso lui, o è
    // andato male il titolare. Il caso più comune è il primo.
    //
    // La soglia è misurata, non a occhio: su 36 titolari-più-deboli fra il 2021
    // e il 2025, sotto l'80% della propria previsione ne stanno 3 — Barkley 2021
    // (infortunio), A.J. Brown 2021, Ekeler 2023 — e sono esattamente i casi per
    // cui l'etichetta esiste. Al 75% ne restava uno solo, al 90% ne entravano sei
    // e cominciava a comprendere la normale varianza.
    const sotto = debole.proj != null && debole.media < debole.proj * UPGRADE_SOTTO_PREVISIONE;
    return sotto
        ? { cls: 'warn', txt: 'Starter underperforming' }
        : { cls: 'warn', txt: 'Beating his board' };
}

/** "11.4" oppure "—" quando la previsione non c'è (coda senza proiezione). */
const projCell = (v) => (v == null ? '—' : fmt1n(v));

function upgradesHTML(sugg, model) {
    if (!sugg.length) return '';
    const blocchi = sugg.map(s => {
        const d = s.debole;
        const scartoTit = d.proj != null ? d.media - d.proj : null;
        return `
        <div class="an-upg-group">
            <span class="an-upg-head">
                <span class="an-upg-pos">${s.pos}</span>
                <span class="an-upg-deficit">−${fmt1n(s.deficit)} pt/week vs league</span>
                <span class="an-upg-weak">weakest starter: ${nomeGiocatore(d.name, s.pos)} · ${fmt1n(d.media)}<sup>*</sup> pt/game over ${d.gare} games${
                    d.proj == null ? ' · no preseason projection'
                        : ` · projected <b>${fmt1n(d.proj)}</b> (${segno(scartoTit)})`}</span>
            </span>
            <div class="an-upg-row an-upg-row--head">
                <span></span><span></span>
                <span class="an-upg-avg">actual</span>
                <span class="an-upg-avg">projected</span>
                <span class="an-upg-gain">gain</span>
            </div>
            ${s.candidati.map(c => {
                const v = upgradeVerdict(c, d);
                return `
            <div class="an-upg-row">
                ${headshotImg({ name: c.name, position: s.pos, nflTeam: c.team }, 'an-upg-photo')}
                <span class="an-upg-name">${nomeGiocatore(c.name, s.pos)} <small>${escAttr(c.team || '')}</small>${
                    v ? `<span class="an-upg-verdict an-upg-verdict--${v.cls}">${v.txt}</span>` : ''}</span>
                <span class="an-upg-avg">${fmt1n(c.media)}<sup>*</sup></span>
                <span class="an-upg-avg an-upg-avg--proj">${projCell(c.proj)}</span>
                <span class="an-upg-gain">+${fmt1n(c.media - d.media)}${
                    c.gainAtteso == null ? ''
                        : `<small class="an-upg-gain-proj">${segno(c.gainAtteso)}</small>`}</span>
            </div>`;
            }).join('')}
        </div>`;
    }).join('');

    return `
    ${sottoTitolo('upgrade', `Where to look for an upgrade`)}
    <p class="an-footnote">Only the positions where this team is <b>below</b> the league average above: its
       weakest regular starter (at least ${UPGRADE_MIN_START} starts) against the free agents who averaged
       more — per game, over the whole NFL season, recalculated from real stats with the league's scoring.
       Kickers and defenses aren't covered by this source.</p>
    <details class="an-legend-box">
        <summary>How the gain is measured</summary>
        <div class="an-legend-list">
            <p>Nobody had these free agents in week ${model.lastWeek}, and those with fewer than half a season
               played are left out: a two-week hot streak is noise, not an upgrade. Per game and not per week,
               because one free agent replaces one starter, not the whole position.</p>
            <p>Both sides<sup>*</sup> are the same measure. The starter is <b>not</b> judged on his average in
               the weeks this team started him: on three or four starts, picking the lowest of those averages
               finds the unluckiest small sample rather than the weakest player, and it overstated the gain.</p>
            <p><b>Projected</b> is the second measure — the same preseason projection that feeds the draft
               grades and the Projections page, divided by the games it expects. It answers a different
               question: not what happened, but what was expected before a snap was played. The small number
               under each gain is the same gap on projections.</p>
            <p><b>Expected too</b> means the board saw it coming and the edge is not a hot streak;
               <b>beating his board</b> means the whole gap was built this season, so it can give it back;
               <b>starter underperforming</b> means the starter is running more than 20% below his own
               projection, so a bounce-back may be cheaper than a pickup. Players with no preseason projection
               show —: the ranking never depends on it, it only annotates.</p>
        </div>
    </details>
    <div class="an-upg-grid">${blocchi}</div>`;
}

/** Carica i suggerimenti: async, quindi dopo il resto della tab. */
async function loadUpgrades(wrap, model, teamKey) {
    const box = wrap.querySelector('#an-upgrade-wrap');
    if (!box) return;
    // Le proiezioni sono un di più: se Sleeper non risponde il blocco esce
    // comunque, con la sola colonna dei punti fatti.
    const [byPosition, medieStagione, projMap] = await Promise.all([
        getBestAvailable(model.year),
        getSeasonAverages(model.year),
        getSeasonProjections(model.year).catch(() => null),
    ]);
    if (!wrap.isConnected || wrap.querySelector('#an-upgrade-wrap') !== box) return;
    box.innerHTML = upgradesHTML(upgradeSuggestions(model, teamKey, byPosition, medieStagione, projMap), model);
    hydrateImages(box);
}

/** Schierati contro ottimale, giornata per giornata, per la squadra scelta. */
function teamEfficiencyHTML(model, teamKey) {
    const t = lineupEfficiency(model).find(x => x.key === teamKey);
    if (!t) return '';
    const tutte = [...t.giornate, ...t.giornatePo];
    const serie = [
        {
            name: 'Best possible', color: 'var(--text-muted)',
            values: tutte.map(g => ({ wk: g.wk, score: g.ottimale, po: t.giornatePo.includes(g) })),
        },
        {
            name: 'Started', color: CHART_COLORS[t.key] || '#888',
            values: tutte.map(g => ({
                wk: g.wk, score: g.schierati, po: t.giornatePo.includes(g),
                note: `(${fmt1n(g.eff)}% of best)`,
            })),
        },
    ];
    const peggiore = [...t.giornate].sort((a, b) => (a.ottimale - a.schierati) - (b.ottimale - b.schierati)).pop();
    return `
    ${sottoTitolo('schierata-vs-ottima', `Started vs best possible, week by week`)}
    <p class="an-footnote">The gap between the two lines <b>is</b> what was left on the bench:
       ${fmt(t.persi, 1)} pt over the regular season, ${fmt1n(t.effMedia)}% efficiency.
       Worst call in W${peggiore.wk} (−${fmt(peggiore.ottimale - peggiore.schierati, 1)} pt).</p>
    ${lineChartHTML(serie, { stagione: colonneStagione(model.year) })}`;
}

/* ---------- Margine vittorie/sconfitte e distribuzione per ruolo (solo l'anno selezionato) ---------- */
/* Stessa lettura dei grafici gemelli in Stats ("Margin: Wins vs Losses" e
   "Weekly scores by position"), qui filtrata a una stagione sola: lì sommano
   tutti gli anni, qui basta `model`, già in memoria — nessuna richiesta in più. */

const ROLE_COLORS = { QB: '#f87171', RB: '#4f8cff', WR: '#22c55e', TE: '#f59e0b', K: '#a855f7', DEF: '#9ca3af' };

function meanStd(arr) {
    if (!arr.length) return { mean: 0, std: 0, n: 0 };
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) * (b - mean), 0) / arr.length;
    return { mean, std: Math.sqrt(variance), n: arr.length };
}

/** Margine di ogni vittoria/sconfitta per squadra, dalle coppie già in `model.teamWeeks` (`opp`). */
function teamMarginStatsForYear(model) {
    const out = {};
    for (const key of Object.values(TEAMS).map(t => t.key)) {
        const stat = out[key] = { wins: [], losses: [] };
        for (const [wk, tw] of Object.entries(model.teamWeeks[key] || {})) {
            if (!(tw.score > 0) || !tw.opp) continue;
            const opp = model.teamWeeks[tw.opp]?.[wk];
            if (!opp || !(opp.score > 0) || tw.score === opp.score) continue;
            const margin = Math.abs(tw.score - opp.score);
            (tw.score > opp.score ? stat.wins : stat.losses).push(margin);
        }
    }
    return out;
}

function buildMarginDotPlot(teamMarginStats) {
    const rows = Object.values(TEAMS).map(t => {
        const stat = teamMarginStats[t.key] || { wins: [], losses: [] };
        return { key: t.key, name: t.name, wins: stat.wins, losses: stat.losses, win: meanStd(stat.wins), loss: meanStd(stat.losses) };
    });
    const allMargins = rows.flatMap(r => [...r.wins, ...r.losses]);
    if (!allMargins.length) return emptyState('No data available');

    // l più largo che in Stats: lì le etichette sono sigle ("CDP"), qui i nomi
    // per esteso ("Capi dei Pianeti") come nel resto della pagina — altrimenti
    // il nome più lungo esce dal margine e si taglia.
    const MDP = { w: 800, l: 140, r: 16, t: 14, b: 28, lane: 56 };
    const maxAbs = Math.max(...allMargins, 1);
    const magTicks = niceTicks(0, maxAbs).filter(v => v > 0);
    const maxTick = magTicks.length ? magTicks[magTicks.length - 1] : maxAbs;

    const plotW = MDP.w - MDP.l - MDP.r;
    const halfW = plotW / 2;
    const centerX = MDP.l + halfW;
    const h = MDP.t + MDP.b + rows.length * MDP.lane;
    const x = v => centerX + (v / maxTick) * halfW; // positivo = vittoria (destra), negativo = sconfitta (sinistra)

    const tickValues = [0, ...magTicks, ...magTicks.map(v => -v)];
    const grid = tickValues.map(v => `
        <line x1="${x(v).toFixed(1)}" y1="${MDP.t}" x2="${x(v).toFixed(1)}" y2="${MDP.t + rows.length * MDP.lane}" class="${v === 0 ? 'an-vrule' : 'an-gridline'}"/>
        <text x="${x(v).toFixed(1)}" y="${h - 8}" class="an-tick" text-anchor="middle">${v === 0 ? '0' : (v > 0 ? '+' + Math.round(v) : Math.round(v))}</text>`).join('');

    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

    const lanes = rows.map((r, ri) => {
        const cy = MDP.t + ri * MDP.lane + MDP.lane / 2;
        const jitH = MDP.lane * 0.6;
        const dotsFor = (values, sign, color) => values.map(m => {
            const dy = cy + (rnd() - 0.5) * jitH;
            return `<circle cx="${x(sign * m).toFixed(1)}" cy="${dy.toFixed(1)}" r="2.6" fill="${color}" opacity="0.6"/>`;
        }).join('');
        const bandFor = (stat, sign, color) => {
            if (!stat.n) return '';
            const lo = sign > 0 ? Math.max(stat.mean - stat.std, 0) : -(stat.mean + stat.std);
            const hi = sign > 0 ? (stat.mean + stat.std) : -Math.max(stat.mean - stat.std, 0);
            return `<rect x="${x(lo).toFixed(1)}" y="${(cy - jitH / 2).toFixed(1)}" width="${(x(hi) - x(lo)).toFixed(1)}" height="${jitH.toFixed(1)}" fill="${color}" opacity="0.16" rx="${(jitH / 2).toFixed(1)}"/>`;
        };
        const meanMarkFor = (stat, sign, color) => {
            if (!stat.n) return '';
            const mx = x(sign * stat.mean);
            return `
            <line x1="${mx.toFixed(1)}" y1="${(cy - jitH / 2 - 3).toFixed(1)}" x2="${mx.toFixed(1)}" y2="${(cy + jitH / 2 + 3).toFixed(1)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
            <text x="${mx.toFixed(1)}" y="${(cy - jitH / 2 - 6).toFixed(1)}" class="an-tick" text-anchor="middle" style="fill:${color};font-weight:700">${fmt1n(stat.mean)}</text>`;
        };
        const winColor = '#22c55e', lossColor = '#B8433A';
        const label = `<text x="${MDP.l - 10}" y="${(cy + 4).toFixed(1)}" class="st-role-label" text-anchor="end">${r.name}</text>`;
        return `
            ${bandFor(r.loss, -1, lossColor)}${bandFor(r.win, 1, winColor)}
            ${dotsFor(r.losses, -1, lossColor)}${dotsFor(r.wins, 1, winColor)}
            ${meanMarkFor(r.loss, -1, lossColor)}${meanMarkFor(r.win, 1, winColor)}
            ${label}`;
    }).join('');

    return `<svg viewBox="0 0 ${MDP.w} ${h}" class="an-svg">${grid}${lanes}</svg>`;
}

function blockMargin(model) {
    const stats = teamMarginStatsForYear(model);
    if (!Object.values(stats).some(s => s.wins.length || s.losses.length)) return '';
    return `
    ${sottoTitolo('margine', `Margin: Wins vs Losses`)}
    <div class="an-chart">${buildMarginDotPlot(stats)}</div>
    <p class="an-footnote">Each dot is a game this season: to the right (+) wins, to the left (−) losses, distance from 0 = margin. The vertical mark is the average, the band is ±1 standard deviation.</p>`;
}

/**
 * Ogni performance settimanale per ruolo, un anno solo: tutte o solo da
 * titolare. Con `teamKey`, solo le giornate giocate su quella rosa — un
 * giocatore preso a metà stagione porta con sé solo le settimane vissute lì,
 * non quelle altrove.
 */
function roleWeeklyScores(model, mode, teamKey) {
    const byRole = {};
    for (const rec of model.players.values()) {
        if (!ROLE_COLORS[rec.position]) continue;
        for (const w of Object.values(rec.weeks)) {
            if (teamKey && w.teamKey !== teamKey) continue;
            if (mode === 'starters' && !w.started) continue;
            // La panchina da sola risponde a una domanda diversa dalle altre
            // due: non "quanto vale questo ruolo" ma "quanto stava fermo".
            if (mode === 'bench' && w.started) continue;
            (byRole[rec.position] ||= []).push(w.pts);
        }
    }
    return byRole;
}

/** Per ruolo: corsie QB..DEF, colori dei ruoli, etichetta corta. */
function buildRoleDistribution(byRole) {
    return buildDotDistribution(byRole, Object.keys(ROLE_COLORS), ROLE_COLORS, r => r, 44);
}

/**
 * Un punto per prestazione, una corsia per categoria: media, ±1 deviazione
 * standard e la nuvola vera sotto.
 *
 * Le corsie arrivano da fuori (ruoli o squadre) perche' il disegno e' lo
 * stesso. Il gemello in All-Time Stats fa lo stesso conto su tutte le
 * stagioni: se cambia uno dei due, l'altro va allineato.
 */
function buildDotDistribution(dati, ordine, colori, etichetta, margineSx) {
    const byRole = dati;
    const roles = ordine.filter(r => (byRole[r] || []).length);
    if (!roles.length) return emptyState('No data available');

    const RDP = { w: 800, l: margineSx, r: 16, t: 14, b: 28, lane: 56 };
    const allPts = roles.flatMap(r => byRole[r]);
    const maxPts = Math.max(...allPts, 1);
    const xTicks = niceTicks(0, maxPts);
    const xMax = xTicks[xTicks.length - 1];

    const plotW = RDP.w - RDP.l - RDP.r;
    const h = RDP.t + RDP.b + roles.length * RDP.lane;
    const x = v => RDP.l + (v / xMax) * plotW;

    let seed = 1;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

    const gridX = xTicks.map(v => `
        <line x1="${x(v)}" y1="${RDP.t}" x2="${x(v)}" y2="${RDP.t + roles.length * RDP.lane}" class="an-gridline"/>
        <text x="${x(v)}" y="${h - 8}" class="an-tick" text-anchor="middle">${Math.round(v)}</text>`).join('');

    const lanes = roles.map((role, ri) => {
        const pts = byRole[role];
        const { mean, std } = meanStd(pts);
        const color = colori[role];
        const cy = RDP.t + ri * RDP.lane + RDP.lane / 2;
        const jitH = RDP.lane * 0.62;
        const band = `<rect x="${x(Math.max(mean - std, 0)).toFixed(1)}" y="${(cy - jitH / 2).toFixed(1)}"
            width="${(x(mean + std) - x(Math.max(mean - std, 0))).toFixed(1)}" height="${jitH.toFixed(1)}"
            fill="${color}" opacity="0.16" rx="${(jitH / 2).toFixed(1)}"/>`;
        const dots = pts.map(p => {
            const dy = cy + (rnd() - 0.5) * jitH;
            return `<circle cx="${x(p).toFixed(1)}" cy="${dy.toFixed(1)}" r="2.6" fill="${color}" opacity="0.55"/>`;
        }).join('');
        const meanLine = `<line x1="${x(mean).toFixed(1)}" y1="${(cy - jitH / 2 - 3).toFixed(1)}" x2="${x(mean).toFixed(1)}" y2="${(cy + jitH / 2 + 3).toFixed(1)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
        const meanLabel = `<text x="${x(mean).toFixed(1)}" y="${(cy - jitH / 2 - 6).toFixed(1)}" class="an-tick" text-anchor="middle" style="fill:${color};font-weight:700">${fmt1n(mean)}</text>`;
        const roleLabel = `<text x="${RDP.l - 10}" y="${(cy + 4).toFixed(1)}" class="st-role-label" text-anchor="end">${etichetta(role)}</text>`;
        return `${band}${dots}${meanLine}${meanLabel}${roleLabel}`;
    }).join('');

    return `<svg viewBox="0 0 ${RDP.w} ${h}" class="an-svg">${gridX}${lanes}</svg>`;
}

/** Come si chiama a parole la base scelta: la usano il piede del grafico e la "i". */
export const BASE_RUOLI = {
    all: 'starters and bench',
    starters: 'starters only',
    bench: 'bench only',
};

function blockRoleDist(model, teamKey) {
    // Nella vista Totale (teamKey non passato) il pill sceglie UNA squadra alla
    // volta, "All" le mette tutte insieme. Sulla pagina di una squadra sola
    // quel filtro è già `teamKey` e il selettore non serve: sarebbe ridondante.
    const scelta = teamKey || (roleDistTeam !== 'all' ? roleDistTeam : null);
    const byRole = roleWeeklyScores(model, roleDistMode, scelta);
    if (!Object.keys(byRole).length) return '';

    const teamToggle = teamKey ? '' : `
        <div class="an-avg-toggle">
            <span class="an-avg-label">Team:</span>
            <button class="an-avg-pill${roleDistTeam === 'all' ? ' active' : ''}" data-roledist-team="all">All</button>
            ${Object.values(TEAMS).map(t => `
            <button class="an-avg-pill${roleDistTeam === t.key ? ' active' : ''}" data-roledist-team="${t.key}"
                    style="${roleDistTeam === t.key ? `background:${CHART_COLORS[t.key]};border-color:transparent;color:#000` : ''}">${t.name}</button>`).join('')}
        </div>`;

    const chi = teamKey ? "this team's players" : scelta ? TEAMS[scelta].name : 'this season';

    return `
    ${sottoTitolo('per-ruolo-settimana', `Weekly scores by position`)}
    <div class="an-controls">
        <div class="an-avg-toggle">
            <span class="an-avg-label">Show:</span>
            <button class="an-avg-pill${roleDistMode === 'all' ? ' active' : ''}" data-roledist-mode="all">All</button>
            <button class="an-avg-pill${roleDistMode === 'starters' ? ' active' : ''}" data-roledist-mode="starters">Starters Only</button>
            <button class="an-avg-pill${roleDistMode === 'bench' ? ' active' : ''}" data-roledist-mode="bench">Bench Only</button>
        </div>
        ${teamToggle}
    </div>
    <div class="an-chart">${buildRoleDistribution(byRole)}</div>
    <p class="an-footnote">Each dot is a weekly performance by ${chi} (${BASE_RUOLI[roleDistMode]}). The band is ±1 standard deviation around the average (vertical line)${(teamKey || scelta) ? ' — a wide band is a boom-or-bust position, a tight one is reliable' : ''}.</p>`;
}

/** Cambiare modalità o squadra ridisegna solo questo blocco, come per Top Performers by Position. */
function bindRoleDistControls(wrap, model, teamKey) {
    const box = wrap.querySelector('#an-roledist-wrap');
    if (!box) return;
    // I bottoni portano `.an-avg-pill` per l'aspetto, ed e' anche la classe del
    // selettore "Based on": senza fermare il clic qui, l'ascoltatore generale
    // della sezione lo prendeva per un cambio di base e ridisegnava la pagina
    // intera — che tornava in cima. Si ridisegna solo questo blocco, e il
    // grafico si riaggancia (tooltip) perche' e' un nodo nuovo.
    box.addEventListener('click', (e) => {
        const modeBtn = e.target.closest('[data-roledist-mode]');
        const teamBtn = e.target.closest('[data-roledist-team]');
        if (!modeBtn && !teamBtn) return;
        e.stopPropagation();
        if (modeBtn) roleDistMode = modeBtn.dataset.roledistMode;
        else roleDistTeam = teamBtn.dataset.roledistTeam;
        box.innerHTML = blockRoleDist(model, teamKey);
        // la risposta segue il ridisegno
        if (teamKey) aggiungiRisposte(box.closest('.an-tv'), model, risposteSquadra(model, teamKey));
        else aggiungiRisposte(box.closest('.an-league'), model);
        bindCharts(box);
    });
}

/** Il blocco intero, in cima alla vista Totale. */
function seasonTrendHTML(model) {
    return `
    <div class="an-season-block an-rule">
        <h2 class="an-season-title">How the season is going</h2>
        <p class="an-footnote an-season-note">Every record here is regular season only: the
           playoffs pair teams differently and would distort it. They still get their place on the
           charts, inside the amber band, as a dotted line. Dashed verticals are weeks still to play.</p>
        ${blockRecordRace(model)}
        ${blockLuck(model)}
        ${blockForm(model)}
        ${blockPositionEdge(model)}
        ${blockEfficiency(model)}
    </div>`;
}

/* ============================================================
   CONTRO LE PROIEZIONI — solo dal 2026
   I conti stanno in data/proiezioni-lega.js; qui solo il disegno.
   ============================================================ */

/** L'analisi delle proiezioni di una stagione, una volta per modello; null
 *  se la stagione non ne ha (prima del 2026) o non e' cominciata. */
function proiezioniDi(model) {
    if (model._proiezioni !== undefined) return model._proiezioni;
    const settimane = playedWeeks(model);
    const cfg = getSeasonConfig(model.year);
    // playoff e Super Bowl entrano nei grafici (marcati), non nei totali: il
    // modulo li tiene fuori da solo partendo da `playoffDa`
    const conPlayoff = [...settimane];
    for (let w = cfg.regularSeasonWeeks + 1; w <= cfg.superBowlWeek; w++) conPlayoff.push(w);
    model._proiezioni = settimane.length && haProiezioni(model, settimane)
        ? analisiProiezioni(model, {
            squadre: Object.values(TEAMS).map(t => ({ key: t.key, name: t.name })),
            settimane: conPlayoff, playoffDa: cfg.regularSeasonWeeks + 1,
            slots: LINEUP_SLOTS, calib: calibWP || undefined,
        })
        : null;
    return model._proiezioni;
}

/**
 * Tutta la stagione come colonne: regular season, poi playoff e Super Bowl.
 * Le giornate senza dati (future, o playoff di chi e' fuori) restano al loro
 * posto, vuote: l'asse e' sempre lo stesso e si riempie man mano.
 */
function colonneStagione(year) {
    const cfg = getSeasonConfig(year);
    return Array.from({ length: cfg.superBowlWeek }, (_, i) => {
        const wk = i + 1;
        const sb = wk === cfg.superBowlWeek;
        const playoff = wk > cfg.regularSeasonWeeks;
        return { wk, playoff, sb, corta: sb ? 'SB' : playoff ? 'PO' : `W${wk}`, lunga: sb ? 'Super Bowl' : playoff ? 'Playoffs' : `Week ${wk}` };
    });
}

/** La graffa oro dei playoff, la stessa della striscia del record. */
const GRAFFA_PO = `
    <span class="an-pj-graffa-lbl">Playoffs</span>
    <svg class="an-pj-graffa" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,12 Q0,7 5,7 L45,7 Q50,7 50,0 Q50,7 55,7 L95,7 Q100,7 100,12"
              fill="none" stroke="var(--accent-amber)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
    </svg>`;

const NOTA_PROIEZIONI = `ESPN's projection for every player on every roster, week by week, next to
    what he really scored. It exists only from 2026, when the league moved to ESPN. Regular season
    only. The projection kept is the last one before kickoff: a lineup set days earlier may have
    looked at a different number.`;

/** Asse con segno e senza decimali: "+40", "−20". */
const assePiuMeno = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`;
/** Un record con il mezzo punto del pareggio: 9, 8½. */
const vittorie = (v) => (Number.isInteger(v) ? String(v) : `${Math.floor(v)}½`);

/** Una scelta contro ESPN come riga di pannello: chi e' entrato, su chi. */
function rigaScelta(c, conSquadra) {
    const d = c.dentro, f = c.fuori;
    const pezzi = [
        conSquadra ? TEAMS[c.teamKey]?.name : null,
        `W${c.wk}`,
        f ? `over ${f.name}` : null,
        f ? `proj ${fmt1n(d.proj || 0)} vs ${fmt1n(f.proj || 0)}` : `proj ${fmt1n(d.proj || 0)}`,
        f ? `scored ${fmt1n(d.pts)} vs ${fmt1n(f.pts)}` : `scored ${fmt1n(d.pts)}`,
    ].filter(Boolean);
    return {
        img: headshotImg({ name: d.name, position: d.pos, nflTeam: d.nflTeam }, 'st-leader-img'),
        nome: `${nomeGiocatore(d.name, d.pos)} ${posBadge(d.pos)}`,
        sotto: pezzi,
        valore: segno(c.delta),
    };
}

/** Un giocatore contro le sue proiezioni, come riga di pannello. */
function rigaGiocatoreProj(g, conSquadra) {
    return {
        img: headshotImg({ name: g.name, position: g.pos, nflTeam: g.nflTeam }, 'st-leader-img'),
        nome: `${nomeGiocatore(g.name, g.pos)} ${posBadge(g.pos)}`,
        sotto: [
            conSquadra ? TEAMS[g.teamKey]?.name : null,
            `${g.partite} starts`,
            `beat it ${g.sopra} of ${g.partite}`,
            `${fmt1n(g.pts / g.partite)} vs ${fmt1n(g.proj / g.partite)} proj a game`,
        ].filter(Boolean),
        valore: segno(g.pts - g.proj),
    };
}

/** Il blocco intero della vista League, sotto "How the season is going". */
function projectionsLeagueHTML(model) {
    const an = proiezioniDi(model);
    const squadre = (an?.squadre || []).filter(t => t.giornate.length);
    if (!squadre.length) return '';
    return `
    <div class="an-season-block an-rule">
        <h2 class="an-season-title">Against the projections</h2>
        <p class="an-footnote an-season-note">${NOTA_PROIEZIONI}</p>
        ${blockStartSit(an, squadre)}
        ${blockVsProiezioni(an, squadre)}
        ${blockFavoriti(an, squadre)}
    </div>`;
}

/**
 * Le scelte contro ESPN, una riga per allenatore: ogni scelta e' un pallino
 * sui punti che ha fatto guadagnare o perdere (verde ha pagato, rosso no,
 * vuoto = posto lasciato vuoto), a destra il saldo. Si vede ogni decisione e
 * non solo la somma: lo stesso saldo puo' venire da una scelta disastrosa o
 * da dieci piccole.
 */
function stripScelte(ordinate) {
    // Sul telefono nome e saldo salgono SOPRA la riga e i pallini prendono
    // tutta la larghezza: con le colonne ai lati restavano 180px per l'asse,
    // e il saldo finiva fuori schermo.
    const stretto = window.matchMedia?.('(max-width: 640px)').matches;
    const W = stretto ? 360 : 1000, L = stretto ? 10 : 178, R = stretto ? 10 : 150;
    const rowH = stretto ? 86 : 62, T = 24, r = stretto ? 6 : 7;
    const plotW = W - L - R;
    const tutte = ordinate.flatMap(t => [...t.scelte, ...t.vuoti].map(c => c.delta));
    const lim = Math.max(10, Math.ceil(Math.max(...tutte.map(Math.abs), 1) / 10) * 10);
    const x = (v) => L + (v + lim) / (2 * lim) * plotW;
    const H = T + ordinate.length * rowH + 30;
    const passo = stretto ? (lim >= 40 ? 20 : 10) : (lim >= 40 ? 10 : 5);
    const ticks = [];
    for (let v = -lim; v <= lim + 1e-9; v += passo) ticks.push(v);

    const griglia = ticks.map(v => `
        <line x1="${x(v).toFixed(1)}" y1="${T - 6}" x2="${x(v).toFixed(1)}" y2="${H - 26}" class="an-gridline"${v === 0 ? ' style="stroke:var(--text-muted);stroke-dasharray:3 3;opacity:.7"' : ''}/>
        <text x="${x(v).toFixed(1)}" y="${H - 10}" class="an-tick" text-anchor="middle">${assePiuMeno(v)}</text>`).join('');
    const versi = `
        <text x="${x(0) - 8}" y="${T - 10}" class="an-tick" text-anchor="end">← cost points</text>
        <text x="${x(0) + 8}" y="${T - 10}" class="an-tick" text-anchor="start">gained points →</text>`;

    const righe = ordinate.map((t, i) => {
        const cy = T + i * rowH + rowH / 2 + (stretto ? 14 : 0);
        // pallini vicini si impilano in verticale, alternando sopra e sotto
        const voci = [...t.scelte.map(c => ({ c, vuoto: false })), ...t.vuoti.map(c => ({ c, vuoto: true }))]
            .sort((a, b) => a.c.delta - b.c.delta);
        const occupati = [];
        const pallini = voci.map(({ c, vuoto }) => {
            const px = x(c.delta);
            let k = 0;
            while (occupati.some(o => o.k === k && Math.abs(o.px - px) < r * 2 + 1)) k++;
            occupati.push({ px, k });
            const dy = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (r * 2 - 2);
            const cls = vuoto ? 'an-pj-sc an-pj-sc--empty' : c.delta >= 0 ? 'an-pj-sc an-pj-sc--good' : 'an-pj-sc an-pj-sc--bad';
            const pl = (g, etichetta, tono) => g && ({
                name: g.name, pos: g.pos, team: g.nflTeam, etichetta,
                nota: `proj ${fmt1n(g.proj || 0)}`, valore: `${fmt1n(g.pts)} pts`, tono,
            });
            const buono = c.delta >= 0;
            const tt = ttAttr({
                occhiello: `Week ${c.wk} · ${t.name}`, colore: CHART_COLORS[t.key],
                titolo: vuoto ? 'Empty slot — started a player projected at 0' : buono ? 'Call that paid off' : 'Call that backfired',
                giocatori: [pl(c.dentro, 'Started', buono ? 'good' : 'bad'), pl(c.fuori, 'Over', null)].filter(Boolean),
                grande: { valore: segno(c.delta), etichetta: 'points vs ESPN\'s pick', tono: buono ? 'good' : 'bad' },
            });
            return `<circle cx="${px.toFixed(1)}" cy="${(cy + dy).toFixed(1)}" r="${r}" class="${cls}"${tt}></circle>`;
        }).join('');
        const netto = t.reale - t.espnReale;
        const tinta = netto > 0 ? 'var(--accent-green)' : netto < 0 ? 'var(--accent-red)' : 'var(--text-secondary)';
        const dettaglio = [`${t.scelte.length} ${t.scelte.length === 1 ? 'call' : 'calls'}`, t.vuoti.length ? `${t.vuoti.length} empty` : null]
            .filter(Boolean).join(' · ');
        return `
        ${i ? `<line x1="0" y1="${T + i * rowH}" x2="${W}" y2="${T + i * rowH}" class="an-gridline" opacity=".5"/>` : ''}
        ${stretto ? `
        <text x="0" y="${cy - 34}" class="an-pj-sc-team">${escAttr(t.name)} <tspan class="an-tick">${dettaglio}</tspan></text>
        <text x="${W}" y="${cy - 33}" class="an-pj-sc-net" text-anchor="end" fill="${tinta}">${segno(netto)}</text>` : `
        <text x="0" y="${cy - 3}" class="an-pj-sc-team">${escAttr(t.name)}</text>
        <text x="0" y="${cy + 13}" class="an-tick">${dettaglio}</text>
        <text x="${W}" y="${cy + 2}" class="an-pj-sc-net" text-anchor="end" fill="${tinta}">${segno(netto)}</text>
        <text x="${W}" y="${cy + 17}" class="an-tick" text-anchor="end">calls ${segno(t.nettoScelte)}${t.vuoti.length ? ` · empty ${segno(t.nettoVuoti)}` : ''}</text>`}
        ${pallini}`;
    }).join('');

    return `
    <div class="an-chart-legend">
        <span class="an-legend-item"><i class="an-legend-key an-pj-sck an-pj-sck--good"></i>Call that paid off</span>
        <span class="an-legend-item"><i class="an-legend-key an-pj-sck an-pj-sck--bad"></i>Call that backfired</span>
        <span class="an-legend-item"><i class="an-legend-key an-pj-sck an-pj-sck--empty"></i>Empty slot (projected 0)</span>
    </div>
    <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg${stretto ? '' : ' an-svg--wide'}">${griglia}${versi}${righe}</svg></div>`;
}

/**
 * 1. Start/sit: di quanto la formazione schierata ha battuto (o no) quella di
 * ESPN, scelta per scelta, separando le scelte vere dai posti lasciati vuoti.
 */
function blockStartSit(an, squadre) {
    const ordinate = [...squadre].sort((a, b) => (b.reale - b.espnReale) - (a.reale - a.espnReale));

    const scelte = squadre.flatMap(t => t.scelte.map(c => ({ ...c, teamKey: t.key })))
        .filter(c => c.fuori);
    const migliori = [...scelte].filter(c => c.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 5);
    const peggiori = [...scelte].filter(c => c.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 5);

    return `
    ${sottoTitolo('pj-startsit', `Start/sit: managers vs ESPN`)}
    <p class="an-footnote">Real points of the lineup each manager started, against the lineup ESPN's
       projections would have started from the same roster. <b>Calls</b>: a player started
       over one the projections liked more. <b>Empty slots</b>: a starter projected at zero (out, or on
       bye) — not a call, and counted apart. Every dot is one decision, placed at the points it
       gained or cost; the big number is the season's balance.</p>
    ${stripScelte(ordinate)}
    <div class="an-rankings">
        ${pannelloClassifica('Best calls against ESPN', migliori.map(c => rigaScelta(c, true)),
            { vuoto: 'No call against the projections has paid off yet' })}
        ${pannelloClassifica('Worst calls against ESPN', peggiori.map(c => rigaScelta(c, true)),
            { evidenza: 'male', vuoto: 'No call against the projections has backfired yet' })}
    </div>`;
}

/**
 * Cella di una heatmap divergente: verde sopra lo zero, rosso sotto, grigio
 * neutro in mezzo; l'intensita' satura a `pieno` punti. Il numero resta
 * sempre scritto: il colore aiuta a trovarlo, non lo sostituisce.
 */
function cellaDivergente(v, pieno = 40) {
    if (v == null) return '';
    const q = Math.round(Math.min(1, Math.abs(v) / pieno) * 52);
    const tinta = v >= 0 ? 'var(--accent-green)' : 'var(--accent-red)';
    return `background:color-mix(in srgb, ${tinta} ${q}%, transparent)`;
}

/**
 * 2. Proiezione contro realta'. Le squadre in una heatmap squadra × giornata
 * (dove e quando sono finite sopra o sotto), i giocatori in uno scatter
 * proiettato/reale a partita con la diagonale della proiezione esatta.
 */
function blockVsProiezioni(an, squadre) {
    const ordinate = [...squadre].sort((a, b) => (b.reale - b.proiettato) - (a.reale - a.proiettato));
    const sopra = ordinate[0], sotto = ordinate[ordinate.length - 1];
    const scarto = (t) => `<b>${t.name}</b> (${segno(t.reale - t.proiettato)})`;
    // Se stanno tutte sotto, "la piu' sopra" non e' sopra niente: ESPN e'
    // ottimista per tutti (lo e' di due terzi di punto su ogni RB e WR, vedi
    // data/win-prob.js), e va detto cosi'.
    const lettura = sopra.reale - sopra.proiettato < 0
        ? `Every lineup is below zero: ESPN's projections run optimistic for everyone. Closest to them:
           ${scarto(sopra)}; furthest below: ${scarto(sotto)}.`
        : `Furthest above: ${scarto(sopra)}; furthest below: ${scarto(sotto)}.`;

    const colonne = colonneStagione(an.anno);
    const regular = colonne.filter(c => !c.playoff);
    const po = colonne.filter(c => c.playoff);
    const heat = `
    <div class="an-scroll"><table class="an-pj-heat">
        <thead>
            ${po.length ? `<tr class="an-pj-heat-po"><th colspan="${regular.length + 1}"></th><th colspan="${po.length}">${GRAFFA_PO}</th><th></th></tr>` : ''}
            <tr><th></th>${colonne.map(c => `<th${c.playoff ? ' class="is-po"' : ''}>${c.corta}</th>`).join('')}<th class="an-pj-heat-tot">Season</th></tr>
        </thead>
        <tbody>${ordinate.map(t => {
            const perW = new Map(t.giornate.map(g => [g.wk, g]));
            return `<tr><th scope="row">${t.name}</th>${colonne.map(({ wk: w, lunga, playoff }) => {
                const g = perW.get(w);
                if (!g) return `<td class="is-none${playoff ? ' is-po' : ''}"></td>`;
                const d = g.reale - g.proiettato;
                const tt = ttAttr({
                    occhiello: `${t.name} · ${lunga}`, colore: CHART_COLORS[t.key],
                    grande: { valore: segno(d), etichetta: 'vs projections', tono: d >= 0 ? 'good' : 'bad' },
                    righe: [['Starters scored', fmt(g.reale, 1)], ['ESPN projected', fmt(g.proiettato, 1)],
                        ...(g.esito ? [['Result', `${g.esito === 'W' ? 'Won' : g.esito === 'L' ? 'Lost' : 'Tied'} ${fmt(g.score, 1)}–${fmt(g.oppScore, 1)} vs ${TEAMS[g.opp]?.name || g.opp}`, g.esito === 'W' ? 'good' : g.esito === 'L' ? 'bad' : null]] : [])],
                });
                return `<td style="${cellaDivergente(d)}"${tt}>${assePiuMeno(d)}</td>`;
            }).join('')}<td class="an-pj-heat-tot" style="${cellaDivergente(t.reale - t.proiettato, 120)}"${ttAttr({
                occhiello: `${t.name} · Season`, colore: CHART_COLORS[t.key],
                grande: { valore: segno(t.reale - t.proiettato), etichetta: 'vs projections', tono: t.reale >= t.proiettato ? 'good' : 'bad' },
                righe: [['Starters scored', fmt(t.reale, 1)], ['ESPN projected', fmt(t.proiettato, 1)], ['Weeks', String(t.regular.length)]],
                piede: 'Regular season: the playoffs are shown, not counted.',
            })}>${assePiuMeno(t.reale - t.proiettato)}</td></tr>`;
        }).join('')}</tbody>
    </table></div>`;

    // lo scatter: un punto per giocatore, a partita; etichettati solo i piu'
    // lontani dalla diagonale, tre per parte
    const MIN_PARTITE = 4;
    const giocatori = an.giocatori.filter(g => g.partite >= MIN_PARTITE).map(g => ({
        ...g, pg: g.pts / g.partite, ppg: g.proj / g.partite, d: (g.pts - g.proj) / g.partite,
    }));
    const perScarto = [...giocatori].sort((a, b) => b.d - a.d);
    const daNominare = new Set([...perScarto.slice(0, 3), ...perScarto.slice(-3)].filter(g => Math.abs(g.d) >= 2).map(g => g.name));
    // le classifiche: totale di stagione, tutte le partite da titolare
    const CLASSIFICA = 10;
    const perTotale = [...an.giocatori].sort((a, b) => (b.pts - b.proj) - (a.pts - a.proj));
    const oltre = perTotale.filter(g => g.pts > g.proj).slice(0, CLASSIFICA);
    const sotto10 = perTotale.filter(g => g.pts < g.proj).reverse().slice(0, CLASSIFICA);
    const tutti = giocatori.flatMap(g => [g.pg, g.ppg]);
    const lo = Math.floor(Math.min(...tutti)), hi = Math.ceil(Math.max(...tutti));
    const punti = giocatori.map(g => ({
        x: g.ppg, y: g.pg, color: inkFor(CHART_COLORS[g.teamKey]),
        label: daNominare.has(g.name) ? g.name.split(' ').slice(-1)[0] : null,
        attrs: ttAttr({
            occhiello: TEAMS[g.teamKey]?.name || '', colore: CHART_COLORS[g.teamKey],
            giocatori: [{ name: g.name, pos: g.pos, team: g.nflTeam, nota: `${g.partite} starts · beat it ${g.sopra} times` }],
            grande: { valore: `${g.d >= 0 ? '+' : '−'}${fmt1n(Math.abs(g.d))}`, etichetta: 'points a game vs projection', tono: g.d >= 0 ? 'good' : 'bad' },
            righe: [['Real a game', fmt1n(g.pg)], ['Projected a game', fmt1n(g.ppg)],
                ...(g.migliore ? [['Best week vs projection', `${segno(g.migliore.scarto)} · W${g.migliore.wk}`, g.migliore.scarto >= 0 ? 'good' : 'bad']] : []),
                ...(g.peggiore ? [['Worst week vs projection', `${segno(g.peggiore.scarto)} · W${g.peggiore.wk}`, g.peggiore.scarto >= 0 ? 'good' : 'bad']] : [])],
        }),
    }));

    return `
    ${sottoTitolo('pj-vs', `Scoring above or below the projections`)}
    <p class="an-footnote">Real points of the starters minus what ESPN projected for them, every week.
       Green above, red below; the last column is the regular season — playoffs and Super Bowl are shown,
       not counted. Empty: not played yet. ${lettura}</p>
    ${heat}
    <h4 class="an-season-sub">Player by player</h4>
    <p class="an-footnote">Every starter with at least ${MIN_PARTITE} starts on the same team: projected points
       a game across, real points a game up. Above the dashed line he beat his projections.</p>
    ${legend(squadre.map(t => ({ name: t.name, color: inkFor(CHART_COLORS[t.key]) })))}
    ${scatter(punti, {
        height: 400, xLabel: 'Projected points a game', yLabel: 'Real points a game',
        xFmt: (v) => fmt(v, 0), yFmt: (v) => fmt(v, 0),
        curve: [{ x: lo, y: lo }, { x: hi, y: hi }], curveLabel: 'As projected',
    })}
    <div class="an-rankings">
        ${pannelloClassifica('Most points over the projections', oltre.map(g => rigaGiocatoreProj(g, true)),
            { vuoto: 'Nobody yet' })}
        ${pannelloClassifica('Furthest below the projections', sotto10.map(g => rigaGiocatoreProj(g, true)),
            { evidenza: 'male', vuoto: 'Nobody yet' })}
    </div>
    <p class="an-footnote">Season total, every start counted (regular season): real points minus ESPN's
       projections for the weeks each player was in the lineup.</p>`;
}

/**
 * Le partite sull'asse della probabilita' del favorito prima del via: grigie
 * quelle andate come previsto, ambra le sorprese. La fascia 50-55% e' il
 * testa o croce, dove nessun esito sorprende.
 */
function stripFavoriti(partite) {
    const W = 1000, L = 24, R = 24, rr = 8, passo = 0.02;
    const x = (p) => L + (p - 0.5) / 0.5 * (W - L - R);
    // pile: un pallino sopra l'altro nella stessa fascia del 2%
    const pile = new Map();
    const dots = partite.map(p => {
        const k = Math.round(p.prob / passo);
        const i = pile.get(k) || 0; pile.set(k, i + 1);
        return { p, i, cx: x(Math.min(1, k * passo)) };
    });
    const alt = Math.max(...dots.map(d => d.i)) + 1;
    const base = 26 + alt * (rr * 2 + 3);
    const H = base + 34;
    const ticks = [0.5, 0.6, 0.7, 0.8, 0.9, 1].map(v => `
        <line x1="${x(v)}" y1="18" x2="${x(v)}" y2="${base}" class="an-gridline"/>
        <text x="${x(v)}" y="${base + 16}" class="an-tick" text-anchor="middle">${Math.round(v * 100)}%</text>`).join('');
    const fascia = `<rect x="${x(0.5)}" y="18" width="${x(0.55) - x(0.5)}" height="${base - 18}" class="an-pj-coin"/>
        <text x="${x(0.5) + 4}" y="13" class="an-tick" text-anchor="start">coin flip</text>`;
    const pallini = dots.map(({ p, i, cx }) => {
        const cy = base - rr - 2 - i * (rr * 2 + 3);
        const cls = p.vinceFavorito ? 'an-pj-dot' : 'an-pj-dot an-pj-dot--upset';
        const chi = p.vinceFavorito ? TEAMS[p.favorito]?.name : TEAMS[p.sfavorito]?.name;
        const su = p.vinceFavorito ? TEAMS[p.sfavorito]?.name : TEAMS[p.favorito]?.name;
        const lato = (k, punti, ruolo) => ({
            name: TEAMS[k]?.name || k, logo: TEAMS[k]?.logo, etichetta: ruolo,
            valore: fmt(punti, 1), tono: (k === p.favorito) === p.vinceFavorito ? 'good' : null,
        });
        const tt = ttAttr({
            occhiello: `Week ${p.wk}`,
            // sotto il 55% non c'e' un favorito vero: niente "sorpresa"
            titolo: p.prob < 0.55 ? `Coin flip — ${chi} beat ${su}`
                : p.vinceFavorito ? `${chi} won, as expected` : `Upset — ${chi} beat ${su}`,
            giocatori: [
                lato(p.favorito, p.punti[0], `Favourite · ${Math.round(p.prob * 100)}%`),
                lato(p.sfavorito, p.punti[1], `Underdog · ${Math.round((1 - p.prob) * 100)}%`),
            ],
        });
        return `<circle cx="${cx.toFixed(1)}" cy="${cy}" r="${rr}" class="${cls}"${tt}></circle>
            ${!p.vinceFavorito && p.prob >= 0.55 ? `<text x="${cx.toFixed(1)}" y="${cy + 3}" class="an-pj-dot-lbl" text-anchor="middle">${p.wk}</text>` : ''}`;
    }).join('');
    return `
    <div class="an-chart-legend">
        <span class="an-legend-item"><i class="an-legend-key an-pj-key"></i>Favourite won</span>
        <span class="an-legend-item"><i class="an-legend-key an-pj-key an-pj-key--upset"></i>Upset (week number inside)</span>
    </div>
    <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg an-svg--wide">
        ${fascia}${ticks}${pallini}
        <text x="${W / 2}" y="${H - 2}" class="an-tick" text-anchor="middle">Favourite's win probability before kickoff</text>
    </svg></div>`;
}

/** 3. Favoriti e sorprese: le partite sull'asse della probabilita', poi le squadre. */
function blockFavoriti(an, squadre) {
    const decise = an.partite.filter(p => p.vinceFavorito != null);
    const favoriteVinte = decise.filter(p => p.vinceFavorito).length;
    // Una sorpresa e' una vittoria di chi partiva al 45% o meno: sotto quella
    // soglia la partita era un testa o croce, e chiamarla sorpresa sarebbe
    // vendere rumore. La piu' grossa per prima.
    const SOGLIA_SORPRESA = 0.55;
    const sorprese = decise.filter(p => !p.vinceFavorito && p.prob >= SOGLIA_SORPRESA)
        .sort((a, b) => b.prob - a.prob);
    const righe = [...squadre]
        .sort((a, b) => (b.vinte - b.attese) - (a.vinte - a.attese))
        .map(t => ({
            label: t.name, value: t.vinte, ref: t.attese,
            meta: `vs ${fmt(t.attese, 1)} expected`,
            tip: `${t.name} — ${vittorie(t.vinte)} wins, ${fmt(t.attese, 1)} expected before kickoff`,
        }));

    return `
    ${sottoTitolo('pj-favoriti', `Favourites and upsets`)}
    <p class="an-footnote">Every game, placed at the favourite's win probability before kickoff — the same
       model as the scoreboard banner. Favourites won <b>${favoriteVinte} of ${decise.length}</b>. The model
       barely beats a coin flip before kickoff, so an upset at 55–60% is ordinary; one far to the right is
       a game the projections did not see coming.</p>
    ${stripFavoriti(decise)}
    ${sorprese.length ? `
    <h4 class="an-season-sub">The upsets</h4>
    ${partiteProiezioniHTML(sorprese.map(p => ({
        wk: p.wk, vince: p.sfavorito, perde: p.favorito,
        prob: 1 - p.prob, punti: [p.punti[1], p.punti[0]],
    })))}
    <p class="an-footnote">Won by the side given 45% or less before kickoff, biggest first. The bar is the winner's chance.</p>` : ''}
    <h4 class="an-season-sub">Wins against expected</h4>
    <p class="an-footnote">The expected wins add up every game's pre-kickoff probability. The dashed line is
       the expectation; one or two wins of gap is noise.</p>
    ${dotPlot(righe, { axisLabel: 'expected', fmt: (v) => vittorie(v) })}`;
}

/** Una lista di partite: chi ha vinto, su chi, con che probabilita' prima. */
function partiteProiezioniHTML(righe) {
    return `
    <div class="an-pj-games">
        ${righe.map(r => `
        <div class="an-pj-game">
            <span class="an-pj-wk">W${r.wk}</span>
            <span class="an-pj-match"><b>${TEAMS[r.vince]?.name || r.vince}</b> beat ${TEAMS[r.perde]?.name || r.perde}</span>
            <span class="an-pj-prob" title="Win probability before kickoff">
                <span class="an-pj-meter" aria-hidden="true"><i style="width:${Math.round(r.prob * 100)}%"></i></span>
                ${Math.round(r.prob * 100)}%
            </span>
            <span class="an-pj-score">${fmt(r.punti[0], 1)}–${fmt(r.punti[1], 1)}</span>
        </div>`).join('')}
    </div>`;
}

/** Tutti i titolari di una squadra contro le loro proiezioni, in tabella. */
function tabellaGiocatoriProj(lista) {
    if (!lista.length) return '<p class="an-footnote">No starter with a projection yet.</p>';
    const max = Math.max(...lista.map(g => Math.abs(g.pts - g.proj)), 1);
    const righe = lista.map(g => {
        const d = g.pts - g.proj;
        const w = Math.abs(d) / max * 50;
        const tono = d > 0 ? 'good' : d < 0 ? 'bad' : '';
        return `
        <tr>
            <th scope="row"><span class="an-pj-tbl-who">${headshotImg({ name: g.name, position: g.pos, nflTeam: g.nflTeam }, 'an-pj-tbl-img')}
                ${nomeGiocatore(g.name, g.pos)} ${posBadge(g.pos)}</span></th>
            <td>${g.partite}</td>
            <td>${fmt(g.proj, 1)}</td>
            <td><b>${fmt(g.pts, 1)}</b></td>
            <td class="an-pj-tbl-bar"><span class="an-pj-tbl-track"><i class="is-${tono || 'zero'}"
                style="${d >= 0 ? 'left:50%' : `left:${50 - w}%`};width:${w}%"></i></span></td>
            <td class="an-pj-tbl-d${tono ? ` is-${tono}` : ''}">${segno(d)}</td>
            <td>${segno(d / g.partite)}</td>
            <td>${g.sopra}/${g.partite}</td>
        </tr>`;
    }).join('');
    return `
    <div class="an-scroll"><table class="an-pj-tbl">
        <thead><tr><th>Player</th><th title="Starts">GS</th><th>Proj</th><th>Real</th><th></th>
            <th>+/−</th><th title="Per start">Per GS</th><th title="Starts above the projection">Beat it</th></tr></thead>
        <tbody>${righe}</tbody>
    </table></div>`;
}

/** La tab "Projections" della vista squadra. */
function renderProjTab(model) {
    const an = proiezioniDi(model);
    if (!an) return emptyState('Projections exist from 2026, when the league moved to ESPN');
    const t = an.squadre.find(x => x.key === currentTeam);
    if (!t || !t.giornate.length) return emptyState('No week played yet');

    const vsProj = t.reale - t.proiettato;
    const classe = (v) => (v > 0 ? 'an-luck-good' : v < 0 ? 'an-luck-bad' : '');
    const kpi = `
    <div class="an-luck-kpi">
        <div class="${classe(vsProj)}"><b>${segno(vsProj)}</b><span>Starters vs projections</span></div>
        <div class="${classe(t.nettoScelte)}"><b>${t.scelte.length ? segno(t.nettoScelte) : '—'}</b><span>Calls against ESPN · ${t.scelte.length}</span></div>
        ${t.vuoti.length ? `<div class="an-luck-bad"><b>${segno(t.nettoVuoti)}</b><span>Empty slots · ${t.vuoti.length}</span></div>` : ''}
        <div class="${classe(t.vinte - t.attese)}"><b>${vittorie(t.vinte)} <small>/ ${fmt(t.attese, 1)}</small></b><span>Wins / expected</span></div>
    </div>`;

    // 1. le scelte: prima il waterfall giornata per giornata (come si e'
    // formato il saldo), poi l'elenco, dalla piu' recente
    // Tutta la stagione: una colonna per giornata, quelle non giocate vuote,
    // e playoff/Super Bowl dopo il totale, sotto la graffa oro e fuori dal
    // conto — si vedono, ma "Season" resta la regular season.
    const giocate = new Map(t.giornate.map(g => [g.wk, g]));
    const colonna = ({ wk, corta, lunga }) => {
        const g = giocate.get(wk);
        if (!g) return { label: corta, vuoto: true };
        const d = g.scambi.reduce((a, c) => a + c.delta, 0);
        return { label: corta, d, tip: g.scambi.length ? `${lunga}: calls and empty slots` : `${lunga}: the lineup was ESPN's` };
    };
    const colonne = colonneStagione(an.anno);
    const passi = t.giornate.some(g => g.scambi.length) ? colonne.filter(c => !c.playoff).map(colonna) : [];
    const extraPo = colonne.filter(c => c.playoff).map(colonna);
    // largo quanto la pagina, cosi' non viene ingrandito (a 860 di base lo
    // stiravano a tutta larghezza e barre e scritte crescevano di un quarto);
    // sul telefono una misura sua, che scorre invece di rimpicciolire
    const stretto = window.matchMedia?.('(max-width: 640px)').matches;
    const cascata = passi.length ? waterfall(passi, {
        totalLabel: 'Season', fmt: (v) => fmt(v, 0), barW: 24,
        extra: extraPo, extraLabel: 'Playoffs',
        width: stretto ? Math.max(560, 60 + (passi.length + extraPo.length + 1) * 42) : 1100,
    }) : '';
    // l'elenco comprende anche le scelte dei playoff, marcate
    const nomeW = new Map(colonne.map(c => [c.wk, c]));
    const tutte = t.giornate.flatMap(g => g.scambi.map(c => ({ ...c, wk: g.wk })))
        .sort((a, b) => (b.wk - a.wk) || (b.delta - a.delta));
    const chi = (p, proj = true) => p
        ? `${nomeGiocatore(p.name, p.pos)} ${posBadge(p.pos)}<small>${proj ? `proj ${fmt1n(p.proj || 0)} → ` : ''}${fmt1n(p.pts)} pts</small>`
        : '<small>—</small>';
    const scelte = tutte.length ? `
    <div class="an-pj-calls">
        ${tutte.map(c => `
        <div class="an-pj-call ${c.vuoto ? 'is-empty' : c.delta > 0 ? 'is-good' : c.delta < 0 ? 'is-bad' : ''}">
            <span class="an-pj-wk${nomeW.get(c.wk)?.playoff ? ' is-po' : ''}">${nomeW.get(c.wk)?.corta || `W${c.wk}`}</span>
            <span class="an-pj-who"><em>${c.vuoto ? 'Started, projected 0' : 'Started'}</em>${chi(c.dentro)}</span>
            <span class="an-pj-who"><em>${c.fuori ? 'over' : ''}</em>${chi(c.fuori)}</span>
            <span class="an-pj-delta">${segno(c.delta)}</span>
        </div>`).join('')}
    </div>` : `<p class="an-footnote">The lineup started was ESPN's every single week.</p>`;

    // 2. settimana per settimana: reale contro proiettato, una riga a giornata
    const giornate = colonne.map(({ wk, corta, playoff }) => {
        const g = giocate.get(wk);
        return g ? { label: corta, oro: playoff, a: g.reale, b: g.proiettato } : { label: corta, oro: playoff, vuoto: true };
    });
    const minG = Math.min(...t.giornate.flatMap(g => [g.reale, g.proiettato]));
    const suoi = an.giocatori.filter(g => g.teamKey === t.key)
        .sort((a, b) => (b.pts - b.proj) - (a.pts - a.proj));

    // 3. le partite: favorita o no, e com'e' andata
    const partite = new Map(t.giornate.filter(g => g.prob != null && g.esito).map(g => [g.wk, g]));
    const reg = [...partite.values()].filter(g => !g.playoff);
    const fav = reg.filter(g => g.prob > 0.5), sfav = reg.filter(g => g.prob <= 0.5);
    const vinteDi = (l) => l.filter(g => g.esito === 'W').length;

    // le risposte, sulla sola regular season come i totali qui sopra
    const regolari = t.giornate.filter(g => !g.playoff);
    const sopra = regolari.filter(g => g.reale > g.proiettato).length;
    const quanti = (v) => `${fmt(Math.abs(v), 1)} points`;
    // solo le scelte vere: i posti vuoti hanno il loro conto
    const peggio = regolari.map(g => ({ wk: g.wk, d: g.scambi.filter(c => !c.vuoto).reduce((a, c) => a + c.delta, 0) })).sort((a, b) => a.d - b.d)[0];
    const R = {
        scelte: !t.scelte.length ? 'No start/sit call has gone against ESPN.'
            : `Going against ESPN has ${t.nettoScelte < 0 ? 'cost' : 'won'} ${quanti(t.nettoScelte)} over ${t.scelte.length} call${t.scelte.length > 1 ? 's' : ''}${peggio?.d < 0 ? `; the worst was in Week ${peggio.wk} (${segno(peggio.d)})` : ''}.`,
        vs: `The starters beat their projections in ${sopra} of ${regolari.length} weeks and are ${quanti(vsProj)} ${vsProj < 0 ? 'short' : 'ahead'} overall.`,
        favoriti: `${fav.length ? `Favoured in ${fav.length} of ${reg.length} games, and won ${vinteDi(fav)} of them` : 'Never favoured'}${sfav.length ? `; ${vinteDi(sfav)} of ${sfav.length} won as the underdog` : ''}.`,
    };

    return `
    ${kpi}
    ${sottoTitolo('pj-startsit', `Start/sit calls against ESPN`, 'an-sub-title--q')}
    <p class="an-lead">${R.scelte}</p>
    ${cascata}
    ${scelte}
    <p class="an-footnote">Every week where the lineup started was not the one ESPN's projections
       would have picked from the same roster, and what each swap was worth in real points.
       A starter projected at zero (out, or on bye) is an empty slot, not a call. ${NOTA_PROIEZIONI}</p>
    ${sottoTitolo('pj-vs', `Points vs projections, week by week`, 'an-sub-title--q')}
    <p class="an-lead">${R.vs}</p>
    ${dumbbell(giornate, {
        a: { name: 'Real', color: CHART_COLORS[t.key] || 'var(--accent-red)' },
        b: { name: 'Projected', color: 'var(--text-muted)' },
        fmt: (v) => fmt(v, Number.isInteger(v) ? 0 : 1), labelW: 60, width: 900, rightW: 90,
        min: Math.max(0, Math.floor(minG / 20) * 20 - 20),
    })}
    <h4 class="an-season-sub">Every starter against his projections</h4>
    ${tabellaGiocatoriProj(suoi)}
    <p class="an-footnote">Every player started at least once this regular season, from furthest above his
       projections to furthest below. The bar is the season total; "Beat it" counts the starts where he
       scored more than projected.</p>
    ${sottoTitolo('pj-favoriti', `Favourite or underdog?`, 'an-sub-title--q')}
    <p class="an-lead">${R.favoriti}</p>
    ${favoritiHTML(partite, colonne, { teams: TEAMS, fmt })}
    <p class="an-footnote">Win probability before kickoff, from the two lineups as they were started.
       ${vittorie(t.vinte)} ${t.vinte === 1 ? 'win' : 'wins'} against ${fmt(t.attese, 1)} expected. Before kickoff the model barely
       beats a coin flip: read it as who was favoured, not as a forecast.</p>`;
}

function renderLeagueView(model) {
    const series = weeklyScores(model);
    if (!series.length) return emptyState(`No data for the ${currentYear} season`);

    // Solo le giornate davvero giocate: la stagione in corso porta con sé le
    // settimane future a zero, e contarle dava "∞" e "Flop Week — undefined".
    const allScores = series.flatMap(s => s.values.map(v => v.weekScore)).filter(v => v > 0);
    const giocato = allScores.length > 0;
    const totalPts = allScores.reduce((a, b) => a + b, 0);
    const avgPts = giocato ? totalPts / allScores.length : 0;
    let bestWeek = null;
    let worstWeek = null;
    for (const s of series) {
        for (const v of s.values) {
            if (!(v.weekScore > 0)) continue;
            if (!bestWeek || v.weekScore > bestWeek.weekScore) bestWeek = { ...v, name: s.name };
            if (!worstWeek || v.weekScore < worstWeek.weekScore) worstWeek = { ...v, name: s.name };
        }
    }
    const kpiWeek = (g, etichetta) => g
        ? `<div class="summary-stat-value">${fmt(g.weekScore, 1)}</div>
           <div class="summary-stat-label">${etichetta} — ${g.name} (W${g.wk})</div>`
        : `<div class="summary-stat-value">—</div>
           <div class="summary-stat-label">${etichetta}</div>`;

    const legend = `
    <div class="an-chart-legend">
        ${series.map(s => `<span class="an-legend-item"><span class="an-legend-key" style="background:${s.color}"></span>${s.name}</span>`).join('')}
    </div>`;

    const rk = leagueRankings(model);
    const topFlop = topFlopPerformances(model, 5);

    // In cima la stagione raccontata (js/ui/analysis-story.js), poi i grafici
    // di sempre. La storia la monta render() appena il contenitore e' nel
    // documento: i suoi grafici si misurano sulla larghezza vera.
    // I numeri di stagione e i grafici di sempre fino al margine stanno IN
    // CIMA, prima della storia (chiesto dall'utente); il resto resta sotto
    // "The details".
    return `<div class="an-league">
    <div class="stats-summary an-kpi">
        <div class="summary-stat">
            <div class="summary-stat-value">${fmt(totalPts)}</div>
            <div class="summary-stat-label">Total League Points</div>
        </div>
        <div class="summary-stat">
            <div class="summary-stat-value">${fmt(avgPts, 1)}</div>
            <div class="summary-stat-label">Average per Game</div>
        </div>
        <div class="summary-stat summary-stat--accent">
            ${kpiWeek(bestWeek, 'Top Week')}
        </div>
        <div class="summary-stat">
            ${kpiWeek(worstWeek, 'Flop Week')}
        </div>
    </div>

    ${sottoTitolo('distacco', `Cumulative gap from league average`)}
    ${legend}
    <div class="an-chart" id="an-line-chart">${buildLineChart(series, { stagione: colonneStagione(model.year) })}<div class="an-chart-tooltip" hidden></div></div>
    <p class="an-footnote">Each line is the team's cumulative score minus the league average at the same week: above 0 = above average, below = below. The tooltip shows the real cumulative total.</p>

    ${sottoTitolo('per-ruolo', `Points by position (starters)`)}
    ${legend}
    <div class="an-chart" id="an-role-chart">${buildRoleChart(roleBreakdown(model))}<div class="an-chart-tooltip" hidden></div></div>
    <p class="an-footnote">Total season points scored by each team's starters at that position.</p>

    ${blockStandings(model)}

    ${sottoTitolo('classifiche', 'Draft, market and bench')}
    <div class="an-rankings">
        ${rankingBlock('Best Draft', rk.draft, r => r.drafted, r => r.topDraft ? `Top: ${nomeCorto({ name: r.topDraft.rec.name, pos: r.topDraft.rec.position })} · ${fmt(r.topDraft.agg.pts, 0)} pt` : null, 'win',
            r => r.draftedAll, 'All points scored by that draft class, bench weeks included')}
        ${rankingBlock('Best Pickups', rk.pickups, r => r.pickupStarted, r => r.topPickup ? `Top: ${nomeCorto({ name: r.topPickup.rec.name, pos: r.topPickup.rec.position })} · ${fmt(r.topPickup.agg.ptsStarted, 0)} pt` : null, 'win',
            r => r.pickupPts, 'All their points on the roster, bench weeks included')}
        ${rankingBlock('Points Left on the Bench', rk.bench, r => r.benchLost, r => r.worstMiss ? `Worst: ${nomeCorto({ name: r.worstMiss.name, pos: r.worstMiss.position })} · ${fmt(r.worstMiss.pts, 1)} pt (W${r.worstMiss.wk})` : null, 'loss')}
    </div>
    <p class="an-footnote">Points from that year's draft picks, from in-season waiver pickups, and left unplayed
       on the bench — each ranked highest first, <b>playoffs included</b>. Draft is the best lineup that could
       be fielded each week with that year's picks alone, counting their points wherever they played in the league.
       Pickups is what they scored <b>as starters</b>. The smaller number beside each total is everything those
       players scored while on the roster, <b>bench weeks included</b>: the gap between the two is what was
       bought and never played.</p>

    ${blockDraftVsMercato(model)}

    ${sottoTitolo('costanza', `Scoring Consistency`)}
    <div id="an-ridge"></div>
    <p class="an-footnote">The shape of every team's weekly scores. A tall narrow peak is a team you can count on,
       a wide flat one swings week to week. Each tick is one week, the dashed line is the average.</p>

    ${blockMargin(model)}

    <div id="an-story" class="ls an-story-sotto"></div>

    <h2 class="an-league-part">The details</h2>
    ${seasonTrendHTML(model)}

    ${sottoTitolo('valore-pick', `Draft: Value per Pick`, 'an-sub-title--q')}
    <div id="an-draft-value"></div>

    <div id="an-leaders-wrap">${renderPositionLeaders(model)}</div>

    <div id="an-roledist-wrap">${blockRoleDist(model)}</div>

    <div class="an-rankings">
        ${rankingBlockPerf('Top 5 Performance', topFlop.top, 'top')}
        ${rankingBlockPerf('Flop 5 Performance', topFlop.flop, 'flop')}
    </div>
    <p class="an-footnote">Best and worst single-week scores by a starter this season.</p>

    ${sottoTitolo('confronto-draftate', `Roster Comparison — Drafted Team`, 'an-rule')}
    ${buildRosterCompareTable(model, 'drafted')}

    ${sottoTitolo('confronto-rose', `Roster Comparison — Best Team`)}
    ${buildRosterCompareTable(model, 'best')}
    <p class="an-footnote">Starting slots filled with the best available player at the position (W/R = flex RB/WR/TE) among everyone who passed through the roster that season; below the line, the bench players. "Starters" = sum of starting slots only, "Total" = every player on the roster.</p>

    ${sottoTitolo('confronto-pickup', `Pickups Comparison`)}
    ${buildPickupsCompareTable(model)}
    <p class="an-footnote">In-season pickups sorted by points scored (best first), not by position.</p>

    ${projectionsLeagueHTML(model)}
    </div>`;
}

/* ============================================================
   INJURY REPORT — solo infortuni: quali giocatori draftati si sono fatti
   male quell'anno, quando, e quanto sono stati coinvolti.
   Fonte: data/nfl/injuries_<year>.json (nflverse), lo stesso report infortuni
   settimanale già usato nella pagina giocatore — non Firebase, perché Firebase
   non porta infortuni. Si cerca per nome (getPlayerInjuries già gestisce le
   squadre NFL cambiate a stagione in corso).
   ============================================================ */

/**
 * Storico infortuni di ogni giocatore draftato da `teamKey`, quell'anno.
 * Le difese (DEF) non hanno un referto individuale e si saltano.
 */
async function playerInjuryRows(model, giocatori) {
    const [storie, statiRosa] = await Promise.all([
        Promise.all(giocatori.map(g => getPlayerInjuries(null, g.name, null, [model.year]).catch(() => []))),
        Promise.all(giocatori.map(g => getPlayerStatus(g.name, model.year).catch(() => new Map()))),
    ]);
    const righe = [];
    giocatori.forEach((g, i) => {
        const annoDati = storie[i].find(s => String(s.year) === String(model.year));
        // Il referto nflverse continua oltre la nostra stagione (playoff NFL
        // veri, numerati 19+): una settimana che la lega non ha mai giocato
        // non è nostra da contare.
        const daReferto = (annoDati?.weeks || []).filter(w => w.week <= model.lastWeek);

        // Le settimane in riserva infortunati vanno unite al referto, non
        // lasciate fuori: sono proprio quelle che il referto non nomina.
        // Se una settimana sta in entrambi vince l'IR, che è definitivo.
        const perSettimana = new Map(daReferto.map(w => [w.week, w]));
        for (const [wk, etichetta] of statiRosa[i]) {
            if (wk > model.lastWeek) continue;
            perSettimana.set(wk, { ...(perSettimana.get(wk) || {}), week: wk, status: etichetta });
        }
        const settimane = [...perSettimana.values()].sort((a, b) => a.week - b.week);
        if (!settimane.length) return;

        const conta = (s) => settimane.filter(w => w.status === s);
        const out = conta('Out');
        const doubtful = conta('Doubtful');
        const ir = conta('IR');
        const reserve = conta('Reserve');
        const tipi = [...new Set(settimane.map(w => w.primaryInjury).filter(Boolean))];
        righe.push({
            name: g.name, pos: g.position, nfl: g.nflTeam, pick: g.pick,
            settimane, out, doubtful, ir, reserve, tipi,
        });
    });
    return righe;
}

/**
 * Infortuni di TUTTI i giocatori passati da una squadra — draftati e presi dal
 * mercato insieme, non più in due elenchi separati: quello che conta è quanto
 * hai perso, non da dove arrivava.
 *
 * Divisi in due gruppi, draftati e presi dal mercato: un infortunio a chi hai
 * speso una scelta pesa diversamente da uno a chi hai raccolto in corsa.
 * Dentro ogni gruppo, prima chi ha saltato di più.
 */
async function teamInjuryReport(model, teamKey) {
    const rounds = draftRoundLookup(model, teamKey);
    const visti = new Set();
    const candidati = [];

    // draftati (anche mai schierati) + chiunque sia passato dalla rosa
    const raw = rawFromTeamKey(model.draft?.teams, teamKey);
    for (const p of (raw ? model.draft.teams[raw] || [] : [])) {
        if (p.position === 'DEF' || visti.has(p.name)) continue;
        visti.add(p.name);
        candidati.push({ name: p.name, position: p.position, nflTeam: p.nfl_team, pick: p.pick });
    }
    for (const { rec } of seasonView(model, teamKey)) {
        if (rec.position === 'DEF' || visti.has(rec.name)) continue;
        visti.add(rec.name);
        candidati.push({ name: rec.name, position: rec.position, nflTeam: rec.nflTeam });
    }

    const righe = await playerInjuryRows(model, candidati);

    // quante giornate ha davvero saltato
    for (const r of righe) {
        r.persi = r.ir.length + r.reserve.length + r.out.length;
        r.round = rounds.get(r.name) || null;
    }
    // prima chi ha saltato di più; a parità, chi è comparso più volte a referto
    righe.sort((a, b) => b.persi - a.persi || b.settimane.length - a.settimane.length);
    return righe;
}

function escAttr(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

const INJURY_COLOR = {
    IR: '#b91c1c', Reserve: '#8b5cf6', Out: 'var(--accent-red)',
    Doubtful: '#e08a3c', Questionable: 'var(--accent-amber)',
};

// Settimana a referto senza designazione ufficiale di gara: il giocatore
// compare solo per la partecipazione agli allenamenti. Non è "Probable" —
// quella designazione la NFL l'ha abolita nel 2016, e qui è il caso più
// frequente di tutti (3285 righe su ~6000 nel 2025).
const SENZA_DESIGNAZIONE = 'Practice only';

function injuryRowHTML(r) {
    const strip = r.settimane.map(w => {
        const colore = INJURY_COLOR[w.status] || 'var(--text-muted)';
        const etichetta = w.status || SENZA_DESIGNAZIONE;
        return `
        <span class="an-inj-wk" style="--c:${colore}" title="W${w.week} — ${escAttr(etichetta)}${w.primaryInjury ? `: ${escAttr(w.primaryInjury)}` : ''}">
            <span class="an-inj-dot"></span>${w.week}
        </span>`;
    }).join('');
    const riepilogo = [
        r.ir.length ? `${r.ir.length} on IR` : null,
        r.reserve.length ? `${r.reserve.length} on reserve` : null,
        r.out.length ? `${r.out.length} Out` : null,
        r.doubtful.length ? `${r.doubtful.length} Doubtful` : null,
    ].filter(Boolean).join(' · ') || 'Questionable only';
    // Il giro di draft solo per chi è stato draftato: sui presi dal mercato
    // non esiste, e un "#R—" finto direbbe una cosa che non è.
    const round = r.round ? `<i class="an-inj-round">#R${r.round}</i>` : '';
    const tipi = r.tipi.length ? ` (${r.tipi.map(escAttr).join(', ')})` : '';
    return `
    <div class="an-inj-row">
        ${headshotImg({ name: r.name, position: r.pos, nflTeam: r.nfl }, 'an-inj-photo')}
        <span class="an-inj-name">${nomeGiocatore(r.name, r.pos)} ${posBadge(r.pos)} ${round}</span>
        <span class="an-inj-missed">${r.persi || '—'}</span>
        <span class="an-inj-meta">${escAttr(r.nfl || '')} · ${riepilogo}${tipi}</span>
        <span class="an-inj-strip">${strip}</span>
    </div>`;
}

// Ordine di gravità, così la legenda si legge dal peggio al meglio.
const LEGENDA_ORDINE = ['IR', 'Reserve', 'Out', 'Doubtful', 'Questionable', SENZA_DESIGNAZIONE];

/**
 * Legenda dei pallini colorati. Su telefono il `title` non si apre — non c'è
 * un puntatore da fermare sopra — quindi senza questa i colori del referto
 * restano senza spiegazione. Si mostrano solo gli stati davvero presenti in
 * quello che si sta guardando: spiegare un colore che non compare confonde e
 * basta.
 */
function injuryLegendHTML(gruppiDiRighe) {
    const presenti = new Set();
    for (const righe of gruppiDiRighe) {
        for (const r of righe) {
            for (const w of r.settimane) presenti.add(w.status || SENZA_DESIGNAZIONE);
        }
    }
    const voci = LEGENDA_ORDINE.filter(s => presenti.has(s));
    if (!voci.length) return '';
    return `
    <div class="an-inj-legend">${voci.map(s => `
        <span class="an-inj-wk" style="--c:${INJURY_COLOR[s] || 'var(--text-muted)'}">
            <span class="an-inj-dot"></span>${s}
        </span>`).join('')}</div>`;
}

const INJURY_HEAD = `
    <div class="an-inj-head">
        <span></span><span>Player</span><span>Missed</span><span>Status</span><span>Weeks on the report</span>
    </div>`;

/**
 * Una squadra = un blocco, impaginato come il Best Available qui sotto (stesse
 * righe, stessa intestazione): le quattro squadre stanno una sotto l'altra e
 * il referto delle giornate sta tutto sulla riga, senza drill-down.
 */
function injuryTeamCardHTML(t, righe) {
    const persiTot = righe.reduce((s, r) => s + r.persi, 0);
    const gruppo = (titolo, lista) => lista.length ? `
        <span class="an-inj-sub">${titolo}</span>
        ${INJURY_HEAD}
        ${limitedRows(lista.map(injuryRowHTML), INJURY_VISIBLE, 'injury')}` : '';

    const corpo = righe.length
        ? gruppo('Drafted', righe.filter(r => r.pick != null))
        + gruppo('Pickups', righe.filter(r => r.pick == null))
        : `<p class="an-inj-clean">Nobody on this roster showed up on the injury report.</p>`;

    return `
    <div class="an-inj-team-block" style="--tc:${CHART_COLORS[t.key] || t.color}">
        <span class="an-inj-team">${t.name}</span>
        <span class="an-inj-summary">${righe.length} player${righe.length === 1 ? '' : 's'} on the report — ${persiTot} week${persiTot === 1 ? '' : 's'} missed (Out, IR or reserve)</span>
        ${corpo}
    </div>`;
}

/** I pulsanti "Show N more" delle card infortuni. */
function bindInjuryReport(box) {
    box.addEventListener('click', (e) => {
        const more = e.target.closest('[data-injury-more]');
        if (more) toggleExtraRows(more);
    });
}

/* ============================================================
   BEST AVAILABLE — i migliori QB/RB/WR/TE mai passati su nessuna delle 4
   rose quell'anno: il meglio del mercato che nessuno ha mai reclamato.
   Fonte: data/nfl/best_available_<year>.json (nflverse, vedi
   scripts/build-nfl-player-scores.mjs) — TUTTO calcolato, mai un dato di
   lega, perché nessuno ha mai schierato questi giocatori.
   ============================================================ */

const INJURY_VISIBLE = 4;

/**
 * Lista lunga resa corta: le prime `limite` righe restano, il resto finisce in
 * un contenitore chiuso con il suo pulsante. `righe` è un array di stringhe
 * HTML già intere — nel Best Available ogni voce contiene sia la riga sia il
 * suo drill-down, quindi tagliare qui non spezza mai una coppia.
 */
export function limitedRows(righe, limite, tipo) {
    if (righe.length <= limite) return righe.join('');
    const n = righe.length - limite;
    return `
        ${righe.slice(0, limite).join('')}
        <div class="an-more-box" hidden>${righe.slice(limite).join('')}</div>
        <button type="button" class="an-more-btn" data-${tipo}-more="1"
                data-open="0" data-show-label="Show ${n} more">Show ${n} more</button>`;
}

export function toggleExtraRows(btn) {
    const box = btn.previousElementSibling;
    if (!box?.classList.contains('an-more-box')) return;
    const aperto = btn.dataset.open === '1';
    box.hidden = aperto;
    btn.dataset.open = aperto ? '0' : '1';
    btn.textContent = aperto ? btn.dataset.showLabel : 'Show less';
}

export function sumWeeklyStats(weeks) {
    const out = {};
    for (const w of weeks) for (const [k, v] of Object.entries(w.stats || {})) out[k] = (out[k] || 0) + (Number(v) || 0);
    return out;
}





/** Infortuni della squadra scelta, nella tab Trends della vista squadra. */
async function loadTeamInjuryReport(wrap, model, teamKey) {
    const box = wrap.querySelector('#an-injury-team-wrap');
    if (!box) return;
    box.innerHTML = `${sottoTitolo('infortuni', `Injury Report`)}<p class="an-footnote">Loading…</p>`;

    const righe = await teamInjuryReport(model, teamKey);
    if (!wrap.isConnected || wrap.querySelector('#an-injury-team-wrap') !== box) return;

    const t = TEAMS[teamKey];
    box.innerHTML = `
    ${sottoTitolo('infortuni', `Injury Report`)}
    ${injuryLegendHTML([righe])}
    <p class="an-footnote">Everyone who passed through the roster this season: first the players the team
       drafted, then the ones picked up in-season, each sorted by weeks missed. <i>#R3</i> is the draft round, shown only for drafted
       players. Two sources, neither from Firebase: the weekly NFL injury report (Out / Doubtful / Questionable
       — a pre-game designation, not proof of a game missed), and the weekly NFL roster status, which is what
       catches <b>IR</b> — a season-ending injury drops off the weekly report entirely, so without it the worst
       injuries were the invisible ones. <b>Reserve</b> means the player was on a reserve list but the source
       doesn't say why. <b>${SENZA_DESIGNAZIONE}</b> is a week the player showed up on the practice report
       without any game designation at all.</p>
    ${injuryTeamCardHTML(t, righe)}`;
    bindInjuryReport(box);
    hydrateImages(box);
}

function seasonTotalPts(rec) {
    let p = 0;
    for (const w of Object.values(rec.weeks)) p += w.pts;
    return p;
}

// Assegna i migliori giocatori agli slot del lineup titolare; il resto va in panchina.
// L'ordinamento segue la metrica attualmente selezionata per la sezione (totale o punti/partita).
/**
 * Chi la squadra aveva in testa come titolare mentre draftava: il primo QB, i
 * primi due RB, i primi due WR, il primo TE, e il flex — il terzo RB o il terzo
 * WR, quello chiamato per primo. Kicker e difese restano fuori: si prendono in
 * fondo, e non è lì che un draft si vince.
 *
 * Serve a dare un significato preciso a "flop". Non basta che uno abbia fatto
 * pochi punti: una scelta alta che finisce in panchina è una scelta sbagliata
 * due volte, perché quel posto da titolare l'ha poi riempito qualcun altro.
 */
const QUOTA_TITOLARI = { QB: 1, RB: 2, WR: 2, TE: 1 };
const RUOLI_DRAFTABILI = new Set(Object.keys(QUOTA_TITOLARI));

/**
 * "Saquon Barkley" → "S. Barkley". Le difese restano intere: il loro nome è
 * già quello della squadra NFL e "S. Seahawks" non vorrebbe dire niente.
 * Serve a fare posto alle partite giocate senza allargare la tabella, che ha
 * quattro colonne di squadra e su telefono non ne ha da spendere.
 */
function nomeCorto(p) {
    const pos = (p.pos || '').toUpperCase();
    // Le difese non si abbreviano con l'iniziale ("S. Seahawks" non vuol dire
    // niente): si tiene il solo soprannome, che nella NFL è unico e da solo
    // basta a riconoscere la squadra. "New England Patriots" occupava vent'otto
    // caratteri in una colonna che ne ha da spendere una decina.
    if (pos === 'DEF' || pos === 'D/ST') {
        const parti = String(p.name || '').trim().split(/\s+/);
        return parti[parti.length - 1] || p.name;
    }
    const parti = String(p.name || '').trim().split(/\s+/);
    return parti.length < 2 ? p.name : `${parti[0][0]}. ${parti.slice(1).join(' ')}`;
}

function intendedStarters(picks) {
    // sull'ordine di chiamata, non sull'ordine dell'array: il numero di pick
    // c'è, e affidarsi a com'è salvato il file sarebbe una supposizione
    const ordine = [...picks].sort((a, b) => (a.pick ?? 0) - (b.pick ?? 0));
    const visti = { QB: 0, RB: 0, WR: 0, TE: 0 };
    const attesi = new Set();
    let flex = null;
    for (const p of ordine) {
        const pos = (p.pos || '').toUpperCase();
        if (!(pos in visti)) continue;
        visti[pos]++;
        if (visti[pos] <= QUOTA_TITOLARI[pos]) { attesi.add(p.name); continue; }
        if (!flex && visti[pos] === 3 && (pos === 'RB' || pos === 'WR')) flex = p.name;
    }
    if (flex) attesi.add(flex);
    return attesi;
}

function assignLineup(players, section) {
    const pool = [...players].sort((a, b) => ptblValue(b.pts, b.games, section) - ptblValue(a.pts, a.games, section));
    const used = new Set();
    const starters = LINEUP_SLOTS.map(({ eligible }) => {
        const idx = pool.findIndex((p, i) => !used.has(i) && eligible.includes(p.pos));
        if (idx === -1) return null;
        used.add(idx);
        return pool[idx];
    });
    const bench = pool.filter((_, i) => !used.has(i));
    const startersPts = starters.reduce((s, p) => s + (p ? p.pts : 0), 0);
    const startersGames = starters.reduce((s, p) => s + (p ? p.games : 0), 0);
    const totalPts = pool.reduce((s, p) => s + p.pts, 0);
    const totalGames = pool.reduce((s, p) => s + p.games, 0);
    return { starters, bench, startersPts, startersGames, totalPts, totalGames };
}

// Valore da mostrare secondo rosterPtsMode[section]: punti totali o punti a partita
function ptblValue(pts, games, section) {
    if (pts === null || pts === undefined) return null;
    if (rosterPtsMode[section] === 'pg') return games ? pts / games : 0;
    return pts;
}

function ptblModeToggleHtml(section) {
    const mode = rosterPtsMode[section];
    return `
    <div class="an-avg-toggle an-ptbl-mode-toggle">
        <button class="an-ptbl-mode-pill${mode === 'total' ? ' active' : ''}" data-pts-section="${section}" data-pts-mode="total">Total Points</button>
        <button class="an-ptbl-mode-pill${mode === 'pg' ? ' active' : ''}" data-pts-section="${section}" data-pts-mode="pg">Points per Game</button>
    </div>`;
}

// Righe oltre questa soglia vengono nascoste dietro un pulsante "Mostra altri"
const PTBL_COLLAPSE_AFTER = 10;

function collapseRowsHtml(rows, colspan, label) {
    if (rows.length <= PTBL_COLLAPSE_AFTER) return rows.join('');
    const visible = rows.slice(0, PTBL_COLLAPSE_AFTER).join('');
    const hidden = rows.slice(PTBL_COLLAPSE_AFTER)
        .map(r => r.replace('<tr>', '<tr class="an-ptbl-extra-row" hidden>'))
        .join('');
    const hiddenCount = rows.length - PTBL_COLLAPSE_AFTER;
    const showLabel = `Show ${hiddenCount} more ${label}`;
    const moreRow = `
        <tr class="an-ptbl-more-row">
            <td colspan="${colspan}"><button class="an-ptbl-more-btn" data-expanded="0" data-show-label="${showLabel}">${showLabel}</button></td>
        </tr>`;
    return visible + hidden + moreRow;
}

// Tabella confronto rose: colonne = team, righe = slot titolari + panchinari + somme
function buildRosterCompareTable(model, mode) {
    const teams = Object.values(TEAMS).map(t => {
        let players;
        if (mode === 'drafted') {
            const raw = rawFromTeamKey(model.draft?.teams, t.key);
            if (!raw) return { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', missing: true };
            players = (model.draft.teams[raw] || []).map(pick => {
                const rec = model.players.get(pick.name);
                return {
                    name: pick.name, pick: pick.pick,
                    pos: rec?.position || pick.position,
                    pts: rec ? seasonTotalPts(rec) : 0,
                    games: partiteGiocate(rec),
                };
            });
            const attesi = intendedStarters(players);
            players.forEach(p => { p.atteso = attesi.has(p.name); p.draftato = true; });
        } else {
            // 'best': tutti i giocatori passati dalla rosa in stagione (non solo quelli finali)
            const intent = draftIntent(model, t.key);
            players = seasonView(model, t.key).map(({ rec, agg }) => ({
                name: rec.name, pos: rec.position, pts: agg.pts, games: agg.played,
                // preso in corsa: non era fra le scelte del draft. Senza draft
                // non si può dire, e allora non si dice.
                preso: intent ? !intent.draftati.has(rec.name) : false,
                draftato: intent ? intent.draftati.has(rec.name) : false,
                atteso: intent ? intent.attesi.has(rec.name) : false,
            }));
        }
        return { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', ...assignLineup(players, mode) };
    });

    if (mode === 'drafted' && teams.every(t => t.missing)) {
        return emptyState(`Draft data not available for ${currentYear}`);
    }

    const maxBench = Math.max(0, ...teams.map(t => (t.bench || []).length));
    const decimals = rosterPtsMode[mode] === 'pg' ? 1 : 0;

    // Delta rispetto al migliore della stessa riga (0 = leader di riga, in oro)
    const rowMaxOf = (arr) => { const n = arr.filter(v => v !== null && v !== undefined); return n.length ? Math.max(...n) : null; };
    const delta = (val, rowMax) => {
        if (val === null || val === undefined || rowMax === null) return '';
        const gap = rowMax - val;
        return gap <= 0.05
            ? '<span class="an-ptbl-delta an-ptbl-delta--best">0</span>'
            : `<span class="an-ptbl-delta">−${fmt(gap, decimals)}</span>`;
    };
    const isLeader = (val, rowMax) => val !== null && val !== undefined && rowMax !== null && (rowMax - val) <= 0.05;
    const playerCell = (p, rowMax, inPanchina = false) => {
        if (!p) return '<span class="an-ptbl-empty">—</span>';
        const val = ptblValue(p.pts, p.games, mode);
        const leader = isLeader(val, rowMax);
        // Le due facce dello stesso conto, e valgono solo dove il draft aveva
        // un'intenzione: kicker e difese si prendono in fondo, non c'è né flop
        // né colpo di fortuna.
        //   flop  = doveva partire titolare, ha finito in panchina
        //   steal = preso come riserva, ha finito nel quintetto titolare
        // Vale solo per chi è stato draftato: su un innesto preso in corsa non
        // c'era nessuna intenzione da tradire, e senza questo controllo ogni suo
        // titolare nella "Best Team" risultava un colpo di fortuna.
        const inGioco = p.draftato && RUOLI_DRAFTABILI.has((p.pos || '').toUpperCase());
        const flop = inGioco && p.atteso && inPanchina;
        const steal = inGioco && !p.atteso && !inPanchina;
        return `<div class="an-ptbl-in"><span class="an-ptbl-name${leader ? ' an-ptbl-name--best' : ''}">${nomeCorto(p)}</span>${
            flop ? '<span class="an-ptbl-flop" title="Drafted to start, ended up on the bench">flop</span>' : ''
        }${
            steal ? '<span class="an-ptbl-steal" title="Drafted as a backup, ended up starting">steal</span>' : ''
        }${
            p.preso ? '<span class="an-ptbl-in-season" title="Picked up in-season, not drafted">in</span>' : ''
        }<span class="an-ptbl-pos">${p.pos}</span><span class="an-ptbl-gp">${p.games} GP</span><span class="an-ptbl-val"><b class="an-ptbl-pts${leader ? ' an-ptbl-pts--best' : ''}">${fmt(val, decimals)}</b>${delta(val, rowMax)}</span></div>`;
    };
    const emptyTd = '<td class="an-ptbl-cell"><span class="an-ptbl-empty">—</span></td>';

    // Righe slot titolari
    let body = LINEUP_SLOTS.map((slot, si) => {
        const arr = teams.map(t => t.missing ? null : (t.starters?.[si] ? ptblValue(t.starters[si].pts, t.starters[si].games, mode) : null));
        const rowMax = rowMaxOf(arr);
        return `
        <tr>
            <td class="an-ptbl-slot">${slot.slot}</td>
            ${teams.map(t => t.missing ? emptyTd : `<td class="an-ptbl-cell">${playerCell(t.starters?.[si], rowMax)}</td>`).join('')}
        </tr>`;
    }).join('');

    body += `<tr class="an-ptbl-seprow"><td colspan="${teams.length + 1}"></td></tr>`;

    // Righe panchina (collassate oltre PTBL_COLLAPSE_AFTER)
    const benchRows = [];
    for (let i = 0; i < maxBench; i++) {
        const arr = teams.map(t => t.missing ? null : (t.bench?.[i] ? ptblValue(t.bench[i].pts, t.bench[i].games, mode) : null));
        const rowMax = rowMaxOf(arr);
        benchRows.push(`
        <tr>
            <td class="an-ptbl-slot an-ptbl-slot--bn">BN</td>
            ${teams.map(t => t.missing ? emptyTd : `<td class="an-ptbl-cell">${playerCell(t.bench?.[i], rowMax, true)}</td>`).join('')}
        </tr>`);
    }
    body += collapseRowsHtml(benchRows, teams.length + 1, 'bench players');

    // Righe somma (delta anche qui)
    const sumRow = (label, ptsFn, gamesFn, extraClass = '') => {
        const arr = teams.map(t => t.missing ? null : ptblValue(ptsFn(t), gamesFn(t), mode));
        const rowMax = rowMaxOf(arr);
        return `
        <tr class="an-ptbl-sumrow${extraClass}">
            <td class="an-ptbl-slot">${label}</td>
            ${teams.map((t, ti) => {
            if (t.missing) return `<td class="an-ptbl-cell"><span class="an-ptbl-empty">—</span></td>`;
            const leader = isLeader(arr[ti], rowMax);
            return `<td class="an-ptbl-cell"><div class="an-ptbl-in"><span class="an-ptbl-val"><b class="an-ptbl-pts${leader ? ' an-ptbl-pts--best' : ''}">${fmt(arr[ti], decimals)}</b>${delta(arr[ti], rowMax)}</span></div></td>`;
        }).join('')}
        </tr>`;
    };
    body += sumRow('Starters', t => t.startersPts, t => t.startersGames);
    body += sumRow('Total', t => t.totalPts, t => t.totalGames, ' an-ptbl-sumrow--total');

    return `
    ${ptblModeToggleHtml(mode)}
    <div class="an-ptbl-wrap">
        <table class="an-ptbl">
            <thead><tr>
                <th></th>
                ${teams.map(t => `<th style="color:${t.color}">${t.name}</th>`).join('')}
            </tr></thead>
            <tbody>${body}</tbody>
        </table>
    </div>`;
}

// Tabella confronto innesti: righe in ordine di punti (non di ruolo/rosa)
function buildPickupsCompareTable(model) {
    const section = 'pickups';
    const teams = Object.values(TEAMS).map(t => {
        const additions = marketView(model, t.key).additions
            .map(({ rec, agg }) => ({ name: rec.name, pos: rec.position, pts: agg.pts, games: agg.played }))
            .sort((a, b) => ptblValue(b.pts, b.games, section) - ptblValue(a.pts, a.games, section));
        const totalPts = additions.reduce((s, p) => s + p.pts, 0);
        const totalGames = additions.reduce((s, p) => s + p.games, 0);
        return { key: t.key, name: t.name, color: CHART_COLORS[t.key] || '#888', additions, totalPts, totalGames };
    });

    const maxRows = Math.max(0, ...teams.map(t => t.additions.length));
    if (!maxRows) return emptyState('No pickups this season for any team');

    const decimals = rosterPtsMode[section] === 'pg' ? 1 : 0;
    const rowMaxOf = (arr) => { const n = arr.filter(v => v !== null && v !== undefined); return n.length ? Math.max(...n) : null; };
    const delta = (val, rowMax) => {
        if (val === null || val === undefined || rowMax === null) return '';
        const gap = rowMax - val;
        return gap <= 0.05
            ? '<span class="an-ptbl-delta an-ptbl-delta--best">0</span>'
            : `<span class="an-ptbl-delta">−${fmt(gap, decimals)}</span>`;
    };
    const isLeader = (val, rowMax) => val !== null && val !== undefined && rowMax !== null && (rowMax - val) <= 0.05;
    const playerCell = (p, rowMax) => {
        if (!p) return '<span class="an-ptbl-empty">—</span>';
        const val = ptblValue(p.pts, p.games, section);
        const leader = isLeader(val, rowMax);
        return `<div class="an-ptbl-in"><span class="an-ptbl-name${leader ? ' an-ptbl-name--best' : ''}">${nomeGiocatore(p.name, p.pos)}</span><span class="an-ptbl-pos">${p.pos}</span><span class="an-ptbl-val"><b class="an-ptbl-pts${leader ? ' an-ptbl-pts--best' : ''}">${fmt(val, decimals)}</b>${delta(val, rowMax)}</span></div>`;
    };

    const rows = [];
    for (let i = 0; i < maxRows; i++) {
        const arr = teams.map(t => t.additions[i] ? ptblValue(t.additions[i].pts, t.additions[i].games, section) : null);
        const rowMax = rowMaxOf(arr);
        rows.push(`
        <tr>
            <td class="an-ptbl-slot">#${i + 1}</td>
            ${teams.map(t => `<td class="an-ptbl-cell">${playerCell(t.additions[i], rowMax)}</td>`).join('')}
        </tr>`);
    }
    let body = collapseRowsHtml(rows, teams.length + 1, 'pickups');

    const totalArr = teams.map(t => ptblValue(t.totalPts, t.totalGames, section));
    const totalRowMax = rowMaxOf(totalArr);
    body += `
        <tr class="an-ptbl-sumrow an-ptbl-sumrow--total">
            <td class="an-ptbl-slot">Total</td>
            ${teams.map((t, ti) => {
        const leader = isLeader(totalArr[ti], totalRowMax);
        return `<td class="an-ptbl-cell"><div class="an-ptbl-in"><span class="an-ptbl-val"><b class="an-ptbl-pts${leader ? ' an-ptbl-pts--best' : ''}">${fmt(totalArr[ti], decimals)}</b>${delta(totalArr[ti], totalRowMax)}</span></div></td>`;
    }).join('')}
        </tr>`;

    return `
    ${ptblModeToggleHtml(section)}
    <div class="an-ptbl-wrap">
        <table class="an-ptbl">
            <thead><tr>
                <th></th>
                ${teams.map(t => `<th style="color:${t.color}">${t.name}</th>`).join('')}
            </tr></thead>
            <tbody>${body}</tbody>
        </table>
    </div>`;
}

/**
 * Classifica a pannello, nello stesso stile dei "Career Fantasy Stats by
 * Position" di Stats: niente barra colorata, solo posizione, immagine, nome e
 * numero, dentro un riquadro con il titolo in rosso.
 *
 * Si riusano le classi `st-leader-*` di Stats invece di clonarle: due copie
 * dello stesso stile finirebbero per divergere alla prima modifica, e il senso
 * di questo blocco e' proprio che i due si somiglino. L'unica aggiunta e'
 * `.st-leader-img`, che qui serve e li' no.
 *
 * `righe`: { img, nome, sotto, valore }
 */
/**
 * Sotto-riga di un pannello. Ogni pezzo resta intero andando a capo, e il
 * separatore sta dentro a quello che precede: cosi' una riga non comincia mai
 * con un puntino orfano ne' spezza "3587 pass yds" a meta'.
 */
function notaPezzi(pezzi) {
    return pezzi.map((b, k) =>
        `<span class="st-leader-bit">${b}${k < pezzi.length - 1 ? ' ·' : ''}</span>`).join(' ');
}

function pannelloClassifica(titolo, righe, { evidenza = 'bene', vuoto = 'No data' } = {}) {
    if (!righe.length) {
        return `<div class="st-leader-panel"><div class="st-leader-panel-title">${titolo}</div>
            <p class="an-footnote">${vuoto}</p></div>`;
    }
    // In cima non c'e' sempre il migliore: in "Points Left on the Bench" e nei
    // flop il primo e' il PEGGIORE, e accenderlo d'oro direbbe il contrario.
    const cima = evidenza === 'male' ? ' st-leader-row--bad' : ' st-leader-row--top';
    return `
    <div class="st-leader-panel">
        <div class="st-leader-panel-title">${titolo}</div>
        ${righe.map((r, i) => `
        <div class="st-leader-row${i === 0 ? cima : ''}">
            <span class="st-leader-rank">${i + 1}</span>
            ${r.img || ''}
            <span class="st-leader-name${Array.isArray(r.sotto) ? ' st-leader-name--wrap' : ''}">${
            Array.isArray(r.sotto)
                ? `<span class="st-leader-nm">${r.nome}</span>
                   <span class="st-leader-team">${notaPezzi(r.sotto)}</span>`
                : `${r.nome}${r.sotto ? `<span class="st-leader-team">${r.sotto}</span>` : ''}`}</span>
            <span class="st-leader-value">${r.extra
            ? `<small class="st-leader-extra" title="${escAttr(r.extraTitolo || '')}">${r.extra}</small>` : ''}${r.valore}</span>
        </div>`).join('')}
    </div>`;
}

/** Classifica fra le quattro squadre: l'immagine e' lo stemma. */
function rankingBlock(title, rows, valueFn, noteFn, evidenzaMode = 'win', extraFn = null, extraTitolo = '') {
    return pannelloClassifica(title, rows.map(r => {
        const val = valueFn(r);
        const extra = extraFn ? extraFn(r) : null;
        return {
            img: `<img src="${TEAMS[r.key].logo}" alt="" class="st-leader-img st-leader-img--team">`,
            nome: r.name,
            sotto: noteFn(r) || '',
            valore: val !== null && val !== undefined ? fmt(val, 0) : '—',
            extra: extra !== null && extra !== undefined ? fmt(extra, 0) : null,
            extraTitolo,
        };
    }), { evidenza: evidenzaMode === 'loss' ? 'male' : 'bene' });
}

/** Classifica fra prestazioni singole: l'immagine e' la foto del giocatore. */
function rankingBlockPerf(title, rows, variante = 'top') {
    return pannelloClassifica(title, rows.map(r => {
        const team = TEAMS[r.teamKey];
        // Oltre a chi e quando, come sono nati quei punti: `keyStatLine` porta
        // gia' i suoi separatori, quindi si spezza per tenere interi i pezzi.
        const pezzi = [team ? team.name : null, `W${r.wk}`,
            ...String(keyStatLine(r.position, r.stats || {}) || '').split(' · ')].filter(Boolean);
        return {
            img: headshotImg({ name: r.name, position: r.position, nflTeam: r.nflTeam },
                'st-leader-img'),
            nome: `${nomeGiocatore(r.name, r.position)} ${posBadge(r.position)}`,
            sotto: pezzi,
            valore: fmt(r.pts, 1),
        };
    }), { evidenza: variante === 'flop' ? 'male' : 'bene',
          vuoto: 'No performance available' });
}

/* ---------- Line chart (SVG) ---------- */

// Sul telefono la tela e' piu' stretta, come in All-Time Stats: scalate da 800
// a 360px le scritte venivano da cinque pixel.
const LC_STRETTO = window.matchMedia?.('(max-width: 640px)').matches;
const LC = { w: LC_STRETTO ? 460 : 800, h: 300, l: 44, r: LC_STRETTO ? 78 : 120, t: 16, b: 30 };

/**
 * Curva monotona (Fritsch-Carlson) per i punti dati: passa per ogni punto e
 * non sbanda mai oltre i valori veri, quindi una linea che resta piatta resta
 * piatta. Una spezzata con gli angoli si legge peggio a colpo d'occhio, una
 * curva qualsiasi inventerebbe picchi che non ci sono.
 */
/** Curva monotona (Fritsch–Carlson): la usano anche i grafici di All-Time Stats. */
export function curvaMonotona(pts) {
    const n = pts.length;
    if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : '';
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) {
        dx[i] = pts[i + 1][0] - pts[i][0];
        m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0;
    }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
        if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
        const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
        if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
        d += ` C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    }
    return d;
}
let idSfumatura = 0;

function niceTicks(min, max, count = 4) {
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

function buildLineChart(series, opts = {}) {
    // `yFmt`: l'asse di una percentuale senza il segno % si legge male ("105")
    const yFmt = opts.yFmt || ((v) => fmt(v));
    // `stagione` (colonneStagione): l'asse e' tutta la stagione, e le giornate
    // senza dati restano al loro posto, tratteggiate.
    const nomi = new Map((opts.stagione || []).map(c => [c.wk, c]));
    const vive = [...new Set(series.flatMap(s => s.values.map(v => v.wk)))].sort((a, b) => a - b);
    const weeks = [...new Set([...vive, ...nomi.keys()])].sort((a, b) => a - b);
    const scores = series.flatMap(s => s.values.map(v => v.score));
    const ticks = niceTicks(Math.min(...scores), Math.max(...scores));
    const yMin = ticks[0], yMax = ticks[ticks.length - 1];

    // Il margine destro serve ai nomi in fondo alle linee: se le linee si
    // fermano prima della fine, i nomi stanno gia' sulle giornate vuote e il
    // margine si stringe di altrettanto.
    const passi = weeks.length - 1, coda = passi - weeks.indexOf(vive[vive.length - 1]);
    const r = !coda ? LC.r : coda >= passi ? 24
        : Math.min(LC.r, Math.max(24, (LC.r - coda * (LC.w - LC.l) / passi) / (1 - coda / passi)));
    const plotW = LC.w - LC.l - r;
    const plotH = LC.h - LC.t - LC.b;
    const x = wk => LC.l + (weeks.length > 1 ? (weeks.indexOf(wk) / (weeks.length - 1)) * plotW : plotW / 2);
    const y = v => LC.t + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

    // Lo zero, quando c'e', e' la riga che conta (sopra/sotto media, in
    // vantaggio/in svantaggio): piu' marcata delle altre.
    const grid = ticks.map(v => `
        <line x1="${LC.l}" y1="${y(v)}" x2="${LC.l + plotW}" y2="${y(v)}" class="${v === 0 && yMin < 0 ? 'an-zeroline' : 'an-gridline'}"/>
        <text x="${LC.l - 8}" y="${y(v) + 3}" class="an-tick" text-anchor="end">${yFmt(v)}</text>`).join('');

    // Tutte le settimane sull'asse, sempre: saltarne una su due costringeva a
    // contare per capire dov'era una giornata. Se lo spazio per etichetta non
    // basta si accorcia la scritta (via la "W"), non si buttano via i tick.
    const passo = weeks.length > 1 ? plotW / (weeks.length - 1) : plotW;
    const etichetta = (wk) => (nomi.get(wk)?.playoff ? nomi.get(wk).corta : passo < 30 ? String(wk) : `W${wk}`);
    const xTicks = weeks.filter(Number.isInteger).map(wk =>
        `<text x="${x(wk)}" y="${LC.h - 8}" class="an-tick${nomi.get(wk)?.playoff ? ' an-tick--po' : ''}" text-anchor="middle">${etichetta(wk)}</text>`).join('');
    const primaPo = (opts.stagione || []).find(c => c.playoff);
    const xPo = primaPo ? x(primaPo.wk) - passo / 2 : 0;
    const attesa = (primaPo
        ? `<rect x="${xPo.toFixed(1)}" y="${LC.t}" width="${(LC.l + plotW + Math.min(passo / 2, r) - xPo).toFixed(1)}" height="${plotH}" rx="6" class="an-banda-po"/>` : '')
        + weeks.filter(wk => !vive.includes(wk)).map(wk =>
            `<line x1="${x(wk).toFixed(1)}" x2="${x(wk).toFixed(1)}" y1="${LC.t}" y2="${LC.t + plotH}" class="an-vuota"/>`).join('');

    // Etichette di fine linea con anti-collisione verticale semplice
    const ends = series.map(s => {
        const last = s.values[s.values.length - 1];
        return { s, lx: x(last.wk), ly: y(last.score), labelY: y(last.score) };
    }).sort((a, b) => a.ly - b.ly);
    const MIN_GAP = 15;
    for (let i = 1; i < ends.length; i++) {
        if (ends[i].labelY - ends[i - 1].labelY < MIN_GAP) ends[i].labelY = ends[i - 1].labelY + MIN_GAP;
    }
    // quelle finite sotto il grafico risalgono, o coprirebbero l'asse
    for (let i = ends.length - 1, fondo = LC.t + plotH; i >= 0; i--, fondo -= MIN_GAP) {
        if (ends[i].labelY > fondo) ends[i].labelY = fondo;
    }

    // Sotto ogni linea una velatura del suo colore che sfuma verso la base
    // (lo zero se c'e', se no il fondo del grafico): da' corpo alla linea
    // senza coprire le altre.
    const base = y(yMin < 0 && yMax > 0 ? 0 : yMin);
    const pref = `an-lc${++idSfumatura}`;
    const defs = series.map((s, i) => `
        <linearGradient id="${pref}-${i}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${s.color}" stop-opacity="${series.length > 2 ? 0.07 : 0.18}"/>
            <stop offset="1" stop-color="${s.color}" stop-opacity="0"/>
        </linearGradient>`).join('');
    const lines = series.map((s, i) => {
        // i punti `po` (playoff, fuori dai conti) proseguono a puntini
        const punto = v => [x(v.wk), y(v.score)];
        const reg = s.values.filter(v => !v.po), po = s.values.filter(v => v.po);
        const pts = reg.map(punto);
        const d = curvaMonotona(pts);
        const dPo = po.length ? curvaMonotona([...pts.slice(-1), ...po.map(punto)]) : '';
        const area = pts.length > 1
            ? `<path d="${d} L${pts[pts.length - 1][0].toFixed(1)},${base.toFixed(1)} L${pts[0][0].toFixed(1)},${base.toFixed(1)} Z" fill="url(#${pref}-${i})" class="an-area"/>`
            : '';
        return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" class="an-line"/>`
            + (dPo ? `<path d="${dPo}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.1 6" class="an-line"/>` : '');
    }).join('');

    const endDots = ends.map(({ s, lx, ly, labelY }) => `
        ${Math.abs(labelY - ly) > 2 ? `<line x1="${lx + 5}" y1="${ly}" x2="${lx + 12}" y2="${labelY}" class="an-leader"/>` : ''}
        <circle cx="${lx}" cy="${ly}" r="9" fill="${s.color}" opacity="0.18"/>
        <circle cx="${lx}" cy="${ly}" r="4.5" fill="${s.color}" stroke="var(--bg-primary)" stroke-width="2"/>
        <text x="${lx + 14}" y="${labelY + 3.5}" class="an-endlabel" style="fill:${s.color}">${LC_STRETTO ? s.name.replace(/ dei .*/, '') : s.name}</text>`).join('');

    // Dati per il crosshair, serializzati sull'svg
    const data = { weeks, vive, plotW, nomi: Object.fromEntries([...nomi].map(([wk, c]) => [wk, c.lunga])), series: series.map(s => ({ name: s.name, color: s.color, values: s.values })) };
    const dataAttr = JSON.stringify(data).replace(/'/g, '&#39;');

    return `
    <svg viewBox="0 0 ${LC.w} ${LC.h}" class="an-svg" data-chart="line" data-series='${dataAttr}'>
        <defs>${defs}</defs>
        ${attesa}${grid}${xTicks}${lines}${endDots}
        <line class="an-crosshair" x1="0" y1="${LC.t}" x2="0" y2="${LC.t + plotH}" visibility="hidden"/>
        <rect class="an-hit" x="${LC.l}" y="${LC.t}" width="${plotW}" height="${plotH}" fill="transparent"/>
    </svg>`;
}

/* ---------- Risposte dei blocchi di League ----------
 * Come nella storia in cima (js/ui/analysis-story.js): sotto il titolo di
 * ogni blocco, in grande, quello che il grafico dice. Il titolo resta quello
 * di sempre e scende a etichetta. Si aggancia dopo il disegno, per id del
 * blocco (`data-blocco` di sottoTitolo), cosi' i blocchi non cambiano firma.
 */
const squadraTinta = (key, nome) => `<span class="an-lead-tm" style="--tm:${CHART_COLORS[key] || 'inherit'}">${escAttr(nome)}</span>`;
const nomeTm = (name) => {
    const t = Object.values(TEAMS).find(x => x.name === name);
    return t ? squadraTinta(t.key, t.name) : escAttr(name || '');
};

function risposteDettagli(model) {
    const R = {};
    const prova = (id, fn) => { try { const v = fn(); if (v) R[id] = v; } catch (e) { /* un blocco senza dati non ha risposta */ } };
    const tm = (k) => squadraTinta(k, TEAMS[k]?.name || k);
    const maxBy = (arr, f) => arr.reduce((a, b) => (f(b) > f(a) ? b : a));
    const minBy = (arr, f) => arr.reduce((a, b) => (f(b) < f(a) ? b : a));

    prova('distacco', () => {
        const ss = weeklyScores(model).filter(x => x.values.length);
        const ult = (x) => x.values[x.values.length - 1].score;
        const a = maxBy(ss, ult), b = minBy(ss, ult);
        return `${tm(a.key)} are ${fmt(ult(a))} points above the league average; ${tm(b.key)} are ${fmt(Math.abs(ult(b)))} below.`;
    });
    prova('per-ruolo', () => {
        const rb = roleBreakdown(model);
        let best = null;
        for (const r of ['QB', 'RB', 'WR', 'TE']) {
            const ord = [...rb].sort((a, b) => (b.byRole[r] || 0) - (a.byRole[r] || 0));
            const gap = (ord[0].byRole[r] || 0) - (ord[1].byRole[r] || 0);
            if (!best || gap > best.gap) best = { r, t: ord[0], gap };
        }
        return `The widest lead at any position: ${tm(best.t.key)} at ${best.r}, ${fmt(best.gap)} points clear of the next team.`;
    });
    prova('standings', () => {
        const ap = allPlayRecords(model).teams;
        const pf = (t) => t.weeks.reduce((s, g) => s + g.pts, 0);
        const pa = (t) => t.weeks.reduce((s, g) => s + (g.opp ? (model.teamWeeks[g.opp]?.[g.wk]?.score || 0) : 0), 0);
        const a = maxBy(ap, t => pf(t) - pa(t));
        return `${tm(a.key)} have the best balance: ${fmt(pf(a))} scored, ${fmt(pa(a))} conceded.`;
    });
    prova('classifiche', () => {
        const rk = leagueRankings(model);
        const d = rk.draft[0], m = rk.pickups[0], b = rk.bench[0];
        return `${tm(d.key)} drafted best, ${tm(m.key)} worked the market best, ${tm(b.key)} left the most on the bench.`;
    });
    prova('draft-vs-mercato', () => {
        const dati = Object.values(TEAMS).map(t => {
            const presi = marketView(model, t.key).additions.reduce((a, x) => a + x.agg.ptsStarted, 0);
            const draftati = (draftView(model, t.key) || []).filter(x => x.rec && x.agg).reduce((a, x) => a + x.agg.ptsStarted, 0);
            return { key: t.key, q: draftati / ((draftati + presi) || 1) };
        });
        const a = maxBy(dati, d => d.q), b = minBy(dati, d => d.q);
        return `${tm(a.key)} live off the draft (${Math.round(a.q * 100)}%); ${tm(b.key)} get the most from the market (${Math.round((1 - b.q) * 100)}%).`;
    });
    prova('costanza', () => {
        const dist = scoreDistribution(model);
        const sd = (k) => meanStd(dist[k] || []).std;
        const ks = Object.keys(dist).filter(k => (dist[k] || []).length > 1);
        const a = minBy(ks, sd), b = maxBy(ks, sd);
        return `${tm(a)} are the steadiest (±${fmt1n(sd(a))}); ${tm(b)} swing the most (±${fmt1n(sd(b))}).`;
    });
    prova('margine', () => {
        const st = teamMarginStatsForYear(model);
        const ks = Object.keys(st).filter(k => st[k].wins.length);
        const a = maxBy(ks, k => meanStd(st[k].wins).mean);
        return `When ${tm(a)} win, they win big: by ${fmt1n(meanStd(st[a].wins).mean)} on average.`;
    });
    prova('corsa', () => {
        const ap = allPlayRecords(model).teams;
        const a = maxBy(ap, t => t.w + t.apW / 100);
        return `${tm(a.key)} lead the race at ${a.w}–${a.l}.`;
    });
    prova('fortuna', () => {
        const ap = allPlayRecords(model).teams;
        const a = maxBy(ap, t => t.luck), b = minBy(ap, t => t.luck);
        if (a.luck <= 0 && b.luck >= 0) return 'Every result so far has been earned.';
        const pz = [];
        if (a.luck > 0) pz.push(`${tm(a.key)} stole ${a.luck === 1 ? 'one game' : a.luck + ' games'}`);
        if (b.luck < 0) pz.push(`${tm(b.key)} were robbed of ${b.luck === -1 ? 'one' : -b.luck}`);
        return pz.join('; ') + '.';
    });
    prova('caldo', () => {
        const f = teamForm(model).filter(t => t.media > 0);
        const a = maxBy(f, t => t.recente / t.media), b = minBy(f, t => t.recente / t.media);
        return `${tm(a.key)} are the hottest (${fmt1n(a.recente)} a week lately); ${tm(b.key)} the coldest (${fmt1n(b.recente)}).`;
    });
    prova('scontro', () => {
        const pe = positionEdge(model);
        let best = null;
        for (const t of Object.values(pe.perTeam)) for (const r of ROLES) {
            const d = t.medie[r] - pe.lega[r];
            if (!best || d > best.d) best = { t, r, d };
        }
        return `The biggest edge in the league: ${tm(best.t.key)} at ${best.r}, +${fmt1n(best.d)} a week over the average.`;
    });
    prova('panchina-cumulata', () => {
        const le = lineupEfficiency(model);
        const a = maxBy(le, t => t.persi), b = minBy(le, t => t.persi);
        return `${tm(a.key)} have left ${fmt(a.persi)} points on the bench; ${tm(b.key)} only ${fmt(b.persi)}.`;
    });
    prova('top-ruolo', () => {
        const byPos = leaguePositionLeaders(model);
        const tutti = Object.values(byPos).flat();
        const a = maxBy(tutti, r => r.pts);
        return `${escAttr(a.rec.name)} is the league's top scorer with ${fmt(a.pts)} points.`;
    });
    prova('per-ruolo-settimana', () => {
        const tf = topFlopPerformances(model, 1).top[0];
        return tf ? `The best single week: ${escAttr(tf.name)}, ${fmt1n(tf.pts)} in week ${tf.wk}.` : '';
    });
    prova('confronto-draftate', () => {
        const d = leagueRankings(model).draft;
        return `${tm(d[0].key)}'s draft class has scored the most: ${fmt(d[0].draftedAll)} points; ${tm(d[d.length - 1].key)}'s the least.`;
    });
    prova('confronto-pickup', () => {
        const m = leagueRankings(model).pickups;
        return `${tm(m[0].key)}'s pickups have started for ${fmt(m[0].pickupStarted)} points, the most in the league.`;
    });
    return R;
}

/** Le risposte dei blocchi di sempre della vista squadra (tab Trends). */
function risposteSquadra(model, key) {
    const R = {};
    const prova = (id, fn) => { try { const v = fn(); if (v) R[id] = v; } catch (e) { /* blocco senza dati */ } };
    const tm = squadraTinta(key, TEAMS[key]?.name || key);
    const PAR = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
    const parola = (n) => (n >= 0 && n <= 10 ? PAR[n] : String(n));

    prova('record-vero', () => {
        const t = allPlayRecords(model).teams.find(x => x.key === key);
        if (!t || !t.weeks.length) return '';
        if (!t.fortunate && !t.sfortunate) return `Every result has been earned: no win stolen, none robbed.`;
        const pz = `${parola(t.fortunate)} ${t.fortunate === 1 ? 'win' : 'wins'} stolen, ${parola(t.sfortunate).toLowerCase()} robbed`;
        return t.luck === 0 ? `${pz}: luck has evened out.`
            : `${pz}: luck is worth ${t.luck > 0 ? '+' : '−'}${Math.abs(t.luck)} to the record.`;
    });
    prova('forma', () => {
        const t = teamForm(model).find(x => x.key === key);
        if (!t || t.punti.length < 4) return '';
        const d = (t.recente - t.media) / t.media * 100;
        if (d > 3) return `${tm} are running hot: ${fmt1n(t.recente)} a week lately, ${fmt1n(d)}% over their season.`;
        if (d < -3) return `${tm} have cooled off: ${fmt1n(t.recente)} a week lately, ${fmt1n(-d)}% under their season.`;
        return `${tm} are right on their level: ${fmt1n(t.recente)} a week lately against ${fmt1n(t.media)}.`;
    });
    prova('scontro', () => {
        const { perTeam, lega } = positionEdge(model);
        const t = perTeam[key];
        const ord = ROLES.map(r => ({ r, d: t.medie[r] - lega[r] })).sort((a, b) => b.d - a.d);
        const a = ord[0], b = ord[ord.length - 1];
        return `Strongest at ${a.r}, ${a.d >= 0 ? '+' : '−'}${fmt1n(Math.abs(a.d))} a week over the league; weakest at ${b.r}, ${b.d >= 0 ? '+' : '−'}${fmt1n(Math.abs(b.d))}.`;
    });
    prova('per-ruolo-settimana', () => {
        let best = null;
        for (const rec of model.players.values()) for (const [wk, w] of Object.entries(rec.weeks)) {
            if (w.teamKey === key && w.started && (!best || w.pts > best.pts)) best = { name: rec.name, pts: w.pts, wk };
        }
        return best ? `The best single week: ${escAttr(best.name)}, ${fmt1n(best.pts)} in week ${best.wk}.` : '';
    });
    prova('schierata-vs-ottima', () => {
        const t = lineupEfficiency(model).find(x => x.key === key);
        if (!t || !t.giornate.length) return '';
        const p = [...t.giornate].sort((a, b) => (b.ottimale - b.schierati) - (a.ottimale - a.schierati))[0];
        return `${tm} have started ${fmt1n(t.effMedia)}% of their best lineup; the worst call cost ${fmt1n(p.ottimale - p.schierati)} in week ${p.wk}.`;
    });
    return R;
}

function aggiungiRisposte(root, model, R = null) {
    if (!root) return;
    R ||= risposteDettagli(model);
    for (const h of root.querySelectorAll('.an-sub-title[data-blocco]')) {
        const testo = R[h.dataset.blocco];
        if (!testo || h.nextElementSibling?.classList.contains('an-lead')) continue;
        h.classList.add('an-sub-title--q');
        h.insertAdjacentHTML('afterend', `<p class="an-lead">${testo}</p>`);
    }
}

/* ---------- Grouped bar chart (SVG) ---------- */

const BC = { w: 800, h: 280, l: 48, r: 12, t: 16, b: 30 };

function barPath(x, y, w, h, r) {
    if (h <= 0) return '';
    const rr = Math.min(r, w / 2, h);
    return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

function buildRoleChart(teams) {
    const maxVal = Math.max(...teams.flatMap(t => ROLES.map(r => t.byRole[r] || 0)), 1);
    const ticks = niceTicks(0, maxVal);
    const yMax = ticks[ticks.length - 1];

    const plotW = BC.w - BC.l - BC.r;
    const plotH = BC.h - BC.t - BC.b;
    const groupW = plotW / ROLES.length;
    const barW = Math.min(30, (groupW - 20) / teams.length - 3);
    const y = v => BC.t + (1 - v / yMax) * plotH;

    const grid = ticks.map(v => `
        <line x1="${BC.l}" y1="${y(v)}" x2="${BC.l + plotW}" y2="${y(v)}" class="an-gridline"/>
        <text x="${BC.l - 8}" y="${y(v) + 3}" class="an-tick" text-anchor="end">${fmt(v)}</text>`).join('');

    const bars = ROLES.map((role, ri) => {
        const groupX = BC.l + ri * groupW;
        const totalBars = teams.length * barW + (teams.length - 1) * 3;
        const start = groupX + (groupW - totalBars) / 2;
        // una fascia ogni due ruoli: il gruppo si legge come un blocco solo
        const fascia = ri % 2 ? '' : `<rect x="${groupX + 4}" y="${BC.t}" width="${groupW - 8}" height="${plotH}" rx="10" class="an-band"/>`;
        const top = Math.max(...teams.map(t => t.byRole[role] || 0));
        return fascia + teams.map((t, ti) => {
            const val = t.byRole[role] || 0;
            const bx = start + ti * (barW + 3);
            const by = y(val);
            // il valore sopra la barra solo per la migliore del ruolo: tutti e
            // ventiquattro farebbero un muro di numeri
            const etich = val === top && val > 0
                ? `<text x="${bx + barW / 2}" y="${by - 6}" class="an-tick an-bar-val" text-anchor="middle" style="fill:${t.color}">${fmt(val)}</text>` : '';
            return `<path d="${barPath(bx, by, barW, BC.t + plotH - by, 5)}" fill="${t.color}" class="an-bar"
                data-team="${t.name}" data-role="${role}" data-val="${val.toFixed(1)}"/>${etich}`;
        }).join('');
    }).join('');

    const xLabels = ROLES.map((role, ri) =>
        `<text x="${BC.l + ri * groupW + groupW / 2}" y="${BC.h - 8}" class="an-tick an-tick--cat" text-anchor="middle">${role}</text>`).join('');

    return `
    <svg viewBox="0 0 ${BC.w} ${BC.h}" class="an-svg" data-chart="bars">
        ${grid}${xLabels}${bars}
    </svg>`;
}

/* ---------- Hover layer ---------- */

// Cambiare modalità o aprire "show more" ridisegna solo questo blocco: il
// modello è già in memoria, non serve toccare il resto della pagina lega.
function bindLeaderControls(wrap, model) {
    const box = wrap.querySelector('#an-leaders-wrap');
    if (!box) return;
    box.addEventListener('click', (e) => {
        const modeBtn = e.target.closest('[data-leader-mode]');
        if (modeBtn) {
            leaderMode = modeBtn.dataset.leaderMode;
            box.innerHTML = renderPositionLeaders(model);
            aggiungiRisposte(box.closest('.an-league'), model);   // la risposta segue il ridisegno
            hydrateImages();
            return;
        }
        const toggleBtn = e.target.closest('[data-leader-toggle]');
        if (toggleBtn) {
            const card = toggleBtn.closest('.an-leader-card');
            const expanded = card.classList.toggle('an-leader-card--expanded');
            const extra = card.querySelectorAll('.an-leader-row--extra').length;
            toggleBtn.textContent = expanded ? 'Show less' : `Show ${extra} more`;
        }
    });
}

function bindCharts(wrap) {
    // Tutti i grafici a linea, non solo quello storico: ognuno porta il suo
    // crosshair e il suo tooltip, e si riconoscono da data-chart="line".
    wrap.querySelectorAll('svg[data-chart="line"]').forEach(svg => {
        const box = svg.closest('.an-chart');
        if (box) bindLineChart(box);
    });
    const roleChart = wrap.querySelector('#an-role-chart');
    if (roleChart) bindBarChart(roleChart);
}

/** Grafico a linea col linguaggio del sito: colori squadra e dettaglio al passaggio. */
function lineChartHTML(series, opts) {
    return `<div class="an-chart">${buildLineChart(series, opts)}<div class="an-chart-tooltip" hidden></div></div>`;
}

function bindLineChart(container) {
    const svg = container.querySelector('svg');
    const tooltip = container.querySelector('.an-chart-tooltip');
    const crosshair = svg.querySelector('.an-crosshair');
    const hit = svg.querySelector('.an-hit');
    const data = JSON.parse(svg.dataset.series);
    const plotW = data.plotW;

    const xFor = wk => LC.l + (data.weeks.length > 1 ? (data.weeks.indexOf(wk) / (data.weeks.length - 1)) * plotW : plotW / 2);

    hit.addEventListener('pointermove', (e) => {
        const rect = svg.getBoundingClientRect();
        const scale = LC.w / rect.width;
        const px = (e.clientX - rect.left) * scale;
        // Snap alla week GIOCATA più vicina: sulle vuote non c'è niente da dire
        let nearest = data.vive[0], best = Infinity;
        for (const wk of data.vive) {
            const d = Math.abs(xFor(wk) - px);
            if (d < best) { best = d; nearest = wk; }
        }
        const cx = xFor(nearest);
        crosshair.setAttribute('x1', cx);
        crosshair.setAttribute('x2', cx);
        crosshair.setAttribute('visibility', 'visible');

        // Tooltip: tutte le serie a quella week, valore in evidenza
        tooltip.replaceChildren();
        const title = document.createElement('div');
        title.className = 'an-tt-title';
        title.textContent = data.nomi[nearest] || (Number.isInteger(nearest) ? `Week ${nearest}` : 'Before the playoffs');
        tooltip.appendChild(title);
        const rows = data.series
            .map(s => ({ s, v: s.values.find(v => v.wk === nearest) }))
            .filter(r => r.v)
            .sort((a, b) => b.v.score - a.v.score);
        for (const { s, v } of rows) {
            const row = document.createElement('div');
            row.className = 'an-tt-row';
            const key = document.createElement('span');
            key.className = 'an-tt-key';
            key.style.background = s.color;
            const val = document.createElement('b');
            // `label`/`note` pronti dal chiamante: servono ai grafici dove il
            // valore non è un numero da formattare (un record "6–3") o dove la
            // riga vuole una chiosa sua ("robbed", "earned").
            val.textContent = v.label !== undefined
                ? v.label
                : fmt(v.cum !== undefined ? v.cum : v.score, 1);
            const name = document.createElement('span');
            name.className = 'an-tt-name';
            name.textContent = v.note !== undefined ? `${s.name} ${v.note}`
                : v.weekScore !== undefined ? `${s.name} (+${fmt(v.weekScore, 1)})`
                    : s.name;
            row.append(key, val, name);
            tooltip.appendChild(row);
        }
        tooltip.hidden = false;
        positionTooltip(container, tooltip, e);
    });

    hit.addEventListener('pointerleave', () => {
        crosshair.setAttribute('visibility', 'hidden');
        tooltip.hidden = true;
    });
}

function bindBarChart(container) {
    const svg = container.querySelector('svg');
    const tooltip = container.querySelector('.an-chart-tooltip');

    svg.addEventListener('pointermove', (e) => {
        const bar = e.target.closest('.an-bar');
        if (!bar) { tooltip.hidden = true; return; }
        tooltip.replaceChildren();
        const title = document.createElement('div');
        title.className = 'an-tt-title';
        title.textContent = bar.dataset.role;
        const row = document.createElement('div');
        row.className = 'an-tt-row';
        const key = document.createElement('span');
        key.className = 'an-tt-key';
        key.style.background = bar.getAttribute('fill');
        const val = document.createElement('b');
        val.textContent = fmt(Number(bar.dataset.val), 1);
        const name = document.createElement('span');
        name.className = 'an-tt-name';
        name.textContent = bar.dataset.team;
        row.append(key, val, name);
        tooltip.append(title, row);
        tooltip.hidden = false;
        positionTooltip(container, tooltip, e);
    });

    svg.addEventListener('pointerleave', () => { tooltip.hidden = true; });
}

function positionTooltip(container, tooltip, e) {
    const rect = container.getBoundingClientRect();
    let tx = e.clientX - rect.left + 14;
    const ty = e.clientY - rect.top - 10;
    const tw = tooltip.offsetWidth || 140;
    if (tx + tw > rect.width - 4) tx = e.clientX - rect.left - tw - 14;
    tooltip.style.left = `${tx}px`;
    tooltip.style.top = `${ty}px`;
}
