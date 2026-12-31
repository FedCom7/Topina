/**
 * I conti della scheda giocatore (js/components/player-modal.js): da dove
 * vengono i punti di una partita, com'e' andata ogni giornata della stagione e
 * di chi era il giocatore in quel momento. Niente DOM.
 *
 * Le voci di una partita sommano al punteggio ufficiale: verificato sulle
 * 7.115 partite giocate in archivio (2019-2026), con dieci differenze. Quelle
 * finiscono in una riga "other", cosi' il conto torna sempre.
 */
import { CURRENT_SEASON, displayName, fetchFantasyData, weeksWithPending } from '../data.js?v=601';
import { TEAM_KEYS } from './team-config.js?v=539';
import { LEAGUE_SCORING as S } from './scoring.js?v=594';
import { getSeasonStats, normName } from './projections.js?v=730';
import { getPlayerWeekly, resolveDefAbbrSync } from './player-full.js?v=679';
import { calendarioSleeper, etichettaGiornata, fineLega, giornateDopo, sigla } from './giornate-future.js?v=3';
import { chiaveNome } from './depth-usage.js?v=2';

const n = (s, k) => Number(s?.[k]) || 0;
export const chiaveSquadra = (nome) => TEAM_KEYS[displayName(nome)] || null;

/** Lo slot della formazione ("W/R", "D/ST") non e' sempre un ruolo. */
export function ruoloVero(pos) {
    const r = String(pos || '').toUpperCase();
    if (r === 'D/ST' || r === 'DST') return 'DEF';
    return /\/|FLEX|^BN$|^BE$|^IR$/.test(r) ? '' : r;
}

/* ── da dove vengono i punti ── */

const VOCI = {
    pass_yds: ['pass yd', S.pass_yd], pass_td: ['pass TD', S.pass_td], pass_int: ['INT', S.pass_int],
    rush_yds: ['rush yd', S.rush_yd], rush_td: ['rush TD', S.rush_td],
    rec: ['catches', S.rec], rec_yds: ['rec yd', S.rec_yd], rec_td: ['rec TD', S.rec_td],
    ret_td: ['return TD', S.ret_td], fum_td: ['fumble TD', S.fum_td], two_pt: ['2-pt', S.two_pt], fum_lost: ['fumbles lost', S.fum_lost],
    fg_0_19: ['FG 0–19', S.fg_0_19], fg_20_29: ['FG 20–29', S.fg_20_29], fg_30_39: ['FG 30–39', S.fg_30_39],
    fg_0_39: ['FG under 40', S.fg_30_39], fg_40_49: ['FG 40–49', S.fg_40_49], fg_50_plus: ['FG 50+', S.fg_50_plus],
    pat_made: ['extra points', S.pat_made],
};
const VOCI_DIFESA = {
    sack: ['sacks', S.sack], def_int: ['interceptions', S.def_int], fum_rec: ['fumbles rec.', S.fum_rec],
    def_td: ['TD', S.def_td], def_ret_td: ['return TD', S.def_ret_td], safety: ['safeties', S.safety], def_2pt_ret: ['2-pt return', S.def_two_pt_ret],
};

/** Al singolare: "1 catch", "1 sack". */
const UNO = { catches: 'catch', sacks: 'sack', interceptions: 'interception', safeties: 'safety', 'extra points': 'extra point', 'fumbles lost': 'fumble lost', 'fumbles rec.': 'fumble rec.' };

/** Una difesa si riconosce dalle sue statistiche: lo slot puo' mancare. */
const eDifesa = (s) => s?.pts_allowed != null;

function punti(s) {
    const out = new Map(), dif = eDifesa(s);
    for (const [k, [l, w]] of Object.entries(dif ? VOCI_DIFESA : VOCI)) {
        // dal 2026 `def_td` e' il totale di ESPN, ritorni compresi
        if (k === 'def_ret_td' && s.yds_allowed != null) continue;
        out.set(k, { v: n(s, k), l, p: n(s, k) * w });
    }
    if (dif) out.set('pts_allowed', { v: n(s, 'pts_allowed'), l: 'pts allowed', sempre: true,
        p: S.def_pts_allowed_tiers.find(([max]) => n(s, 'pts_allowed') <= max)[1] });
    return out;
}

/** [{ v, l, p, pp }]: quanto, che cosa, punti, punti previsti (o null). */
export function vociPunti(stats, totale, previste = null) {
    const vere = punti(stats || {}), prev = previste ? punti(previste) : null;
    const out = [...vere].filter(([, x]) => x.v || x.sempre)
        .map(([k, x]) => ({ ...x, l: (x.v === 1 && UNO[x.l]) || x.l, pp: prev?.get(k)?.p ?? null }));
    const resto = (Number(totale) || 0) - out.reduce((a, x) => a + x.p, 0);
    if (out.length && Math.abs(resto) > .11) out.push({ v: '', l: 'other', p: resto, pp: null });
    return out;
}

/** Le statistiche che non danno punti, in una riga. */
export function statisticheMute(s) {
    const o = [], uno = (k, a, b) => { if (n(s, k)) o.push(`${tondo(n(s, k))} ${n(s, k) === 1 ? a : b}`); };
    if (n(s, 'pass_att')) o.push(`${tondo(n(s, 'pass_comp'))} of ${tondo(n(s, 'pass_att'))} passing`);
    uno('rush_att', 'carry', 'carries');
    uno('targets', 'target', 'targets');
    if (n(s, 'fg_att')) o.push(`${tondo(n(s, 'fg_made'))} of ${tondo(n(s, 'fg_att'))} field goals`);
    if (n(s, 'yds_allowed')) o.push(`${tondo(n(s, 'yds_allowed'))} yards allowed`);
    return o.join(', ');
}
/** Le previsioni hanno i decimali ("18.82 carries"): una cifra basta. */
export const tondo = (v) => (Number.isInteger(v) ? v : Math.round(v * 10) / 10);

/** La riga di statistiche di una giornata. */
export function rigaStats(s) {
    const o = [], q = (k) => tondo(n(s, k)), td = (k) => (n(s, k) ? `, ${q(k)} TD` : '');
    if (eDifesa(s)) return [`${q('pts_allowed')} allowed`, `${q('sack')} sacks`, `${q('def_int')} INT`].join(', ');
    if (n(s, 'pass_att') || n(s, 'pass_yds')) o.push(`${q('pass_yds')} pass yd${td('pass_td')}${n(s, 'pass_int') ? `, ${q('pass_int')} INT` : ''}`);
    if (n(s, 'rush_att') || n(s, 'rush_yds')) o.push(`${q('rush_yds')} rush yd${td('rush_td')}`);
    if (n(s, 'targets') || n(s, 'rec')) o.push(`${q('rec')} for ${q('rec_yds')} yd${td('rec_td')}`);
    if (n(s, 'fg_att') || n(s, 'pat_made')) o.push(`FG ${q('fg_made')}/${q('fg_att')}, XP ${q('pat_made')}`);
    return o.slice(0, 2).join(' · ');
}

/* ── le rose della lega ── */

/** Map(giornata → { sq, tit, p }) di un giocatore, e l'ultima giornata che ha una rosa. */
export async function roseDi(name, anno) {
    const d = await fetchFantasyData(anno).catch(() => null), chi = chiaveNome(name), out = new Map();
    let ultima = 0;
    for (const [w, x] of Object.entries(weeksWithPending(d))) {
        ultima = Math.max(ultima, Number(w));
        for (const m of x?.matchups || []) for (const t of [m.team1, m.team2])
            for (const [lista, tit] of [[t?.starters, true], [t?.bench, false]])
                for (const p of lista || []) if (p?.name && chiaveNome(p.name) === chi) out.set(Number(w), { sq: chiaveSquadra(t.name), tit, p });
    }
    return { rose: out, ultima };
}

/** Da quale giornata e' con la squadra che lo ha alla giornata `w`, senza interruzioni. */
export function daQuando(rose, w) {
    const sq = rose.get(w)?.sq;
    if (!sq) return null;
    let da = w;
    while (rose.get(da - 1)?.sq === sq) da--;
    return da;
}

/* ── la stagione, giornata per giornata ── */

const DA_SLEEPER = {
    pass_cmp: 'pass_comp', pass_att: 'pass_att', pass_yd: 'pass_yds', pass_td: 'pass_td', pass_int: 'pass_int',
    rush_att: 'rush_att', rush_yd: 'rush_yds', rush_td: 'rush_td',
    rec_tgt: 'targets', rec: 'rec', rec_yd: 'rec_yds', rec_td: 'rec_td',
    fgm: 'fg_made', fga: 'fg_att', xpm: 'pat_made',
    sack: 'sack', int: 'def_int', fum_rec: 'fum_rec', def_td: 'def_td', pts_allow: 'pts_allowed',
};
const statsLega = (s = {}) => Object.fromEntries(Object.entries(DA_SLEEPER)
    .filter(([k]) => s[k] != null).map(([k, v]) => [v, s[k]]));

/** La voce di Sleeper: i nomi non coincidono sempre (suffissi), e il ruolo puo' mancare. */
function voceSleeper(stats, name, ruolo) {
    const chi = chiaveNome(name), esatta = ruolo && stats.get(`${normName(name)}|${ruolo}`);
    if (esatta) return esatta;
    let trovata = null;
    for (const e of stats.values()) {
        if (chiaveNome(e.name) !== chi || (ruolo ? e.pos !== ruolo : !['QB', 'RB', 'WR', 'TE', 'K'].includes(e.pos))) continue;
        if (!trovata || (e.gp || 0) > (trovata.gp || 0)) trovata = e;
    }
    return trovata;
}

/** Il posto nel ruolo a fine stagione, o null. */
export async function postoNelRuolo(name, pos, anno) {
    const v = voceSleeper(await getSeasonStats(anno), name, ruoloVero(pos));
    return v?.posRank ? `${v.pos}${v.posRank}` : null;
}

/** Tentativi e bersagli: in archivio ci sono solo dal 2026, per gli anni prima li mette Sleeper. Non danno punti. */
const TENTATIVI = ['pass_att', 'pass_comp', 'rush_att', 'targets', 'fg_att', 'fg_made'];
function conTentativi(stats, g) {
    const s = statsLega(g?.stats), out = { ...stats };
    for (const k of TENTATIVI) if (out[k] == null && s[k] != null) out[k] = s[k];
    return out;
}

/**
 * I totali dell'anno, una riga per mestiere: [{ l, voci: [[quanto, che cosa] | null, ...] }].
 * Con due mestieri o piu' (corse e ricezioni) in fondo c'e' la somma.
 */
export function totaliStagione(giocate, pos) {
    const t = {};
    for (const r of giocate) for (const k in r.st) t[k] = (t[k] || 0) + n(r.st, k);
    const q = (k) => tondo(n(t, k)), su = (a, b) => (n(t, b) ? `${q(a)}/${q(b)}` : q(a));
    if (ruoloVero(pos) === 'DEF' || t.pts_allowed != null) return [
        { l: 'Defense', voci: [[q('sack'), 'sacks'], [q('pts_allowed'), 'pts allowed'],
            // dal 2026 `def_td` comprende gia' i ritorni
            [tondo(giocate.reduce((a, r) => a + n(r.st, 'def_td') + (r.st.yds_allowed != null ? 0 : n(r.st, 'def_ret_td')), 0)), 'TD']] },
        { l: 'Takeaways', voci: [[q('def_int'), 'INT'], [q('fum_rec'), 'fumbles'], null] }];
    if (ruoloVero(pos) === 'K') return [{ l: 'Kicking', voci: [[su('fg_made', 'fg_att'), 'field goals'], [q('pat_made'), 'extra points'], null] }];
    const righe = [], somma = { yds: 0, td: 0 }, qb = ruoloVero(pos) === 'QB';
    const riga = (l, k, volume, td = null) => {
        if (!volume[2] && !n(t, `${k}_yds`)) return;
        somma.yds += n(t, `${k}_yds`); somma.td += n(t, `${k}_td`);
        righe.push({ l, voci: [volume.slice(0, 2), [q(`${k}_yds`), 'yards'], td || [q(`${k}_td`), 'TD']] });
    };
    // il lancio a vuoto di un RB non merita una riga
    if (qb || n(t, 'pass_yds')) riga('Passing', 'pass', [su('pass_comp', 'pass_att'), 'comp/att', n(t, 'pass_att')], [`${q('pass_td')}/${q('pass_int')}`, 'TD/INT']);
    riga('Rushing', 'rush', [q('rush_att'), n(t, 'rush_att') === 1 ? 'carry' : 'carries', n(t, 'rush_att')]);
    riga('Receiving', 'rec', [su('rec', 'targets'), n(t, 'targets') ? 'rec/targets' : 'rec', n(t, 'targets') + n(t, 'rec')]);
    if (righe.length > 1) righe.push({ l: 'Total', somma: true, voci: [qb ? null : [tondo(n(t, 'rush_att') + n(t, 'rec')), 'touches'], [tondo(somma.yds), 'yards'], [tondo(somma.td), 'TD']] });
    return righe;
}

const vuoto = (s) => !Object.values(s || {}).some(Number);

/**
 * Tutte le giornate, dalla prima al Super Bowl della lega. In ordine contano:
 * la partita che si sta guardando (dal vivo), l'archivio della lega, Sleeper
 * (che ha anche le settimane in cui non era di nessuno).
 * `tipo`: giocata, prevista, bye, dnp, futura, ignoto.
 * `squadre`, sull'elenco: con chi ha giocato quell'anno in NFL, in ordine (due se e' stato scambiato).
 */
export async function stagione({ name, pos, nfl, year, game = null, rose }) {
    const anno = Number(year), ruolo = ruoloVero(pos), calP = calendarioSleeper(anno);
    let partite = [], squadra = sigla(nfl);
    try {
        const def = ruolo === 'DEF' ? resolveDefAbbrSync(name) || sigla(nfl) : null;
        const voce = def ? { playerId: def, pos: 'DEF', team: def } : voceSleeper(await getSeasonStats(anno), name, ruolo);
        if (voce?.team) squadra = voce.team;
        if (voce?.playerId) partite = await getPlayerWeekly(voce.playerId, anno, voce.pos);
    } catch { /* senza Sleeper restano le settimane in rosa */ }
    const cal = await calP, perW = new Map(partite.map(g => [g.week, g])), out = [];
    for (let w = 1; w <= fineLega(anno); w++) {
        const r = rose.get(w), g = perW.get(w), ora = Number(game?.week) === w && Number(game?.year || anno) === anno;
        const base = { w, et: etichettaGiornata(w, anno), sq: (ora && game.sq) || r?.sq || null, tit: ora ? !!game.started : !!r?.tit, ora };
        const daLega = r && ((Number(r.p.fantasy_points) || 0) !== 0 || !vuoto(r.p.stats));
        const riga = (tipo, pts, st, opp) => ({ ...base, tipo, pts: Number(pts) || 0, st: st || {},
            avv: String(opp || '').replace(/^@/, ''), fuori: String(opp || '').startsWith('@') });
        // la partita guardata: prima del kickoff e' una previsione; a zero e senza statistiche non ha giocato
        if (ora && (game.projected || game.gameState === 'in' || Number(game.pts) || !vuoto(game.stats))) {
            out.push({ ...riga(game.projected ? 'prevista' : 'giocata', game.pts, game.stats, game.opponent), live: game.gameState === 'in' });
        } else if (daLega) out.push(riga('giocata', r.p.fantasy_points, conTentativi(r.p.stats, g), r.p.opponent));
        else if (g) {
            const st = statsLega(g.stats);
            // Sleeper non manda le voci a zero: una difesa senza punti subiti e' un cappotto
            if (ruolo === 'DEF') st.pts_allowed ??= 0;
            out.push(riga('giocata', g.pts, st, `${g.isAway ? '@' : ''}${g.opponent || ''}`));
        }
        else {
            // chi e' stato scambiato ha due calendari: vale la squadra della partita piu' vicina
            const vicina = partite.filter(x => x.week < w).at(-1) || partite.find(x => x.week > w);
            const f = giornateDopo(cal, vicina?.team || squadra, w - 1, anno)[0];
            out.push({ ...base, pts: 0, st: {}, avv: f?.avv || '', fuori: !!f?.fuori, data: f?.data || '',
                tipo: !f ? 'ignoto' : f.bye ? 'bye' : f.giocata ? 'dnp' : 'futura' });
        }
    }
    const squadre = [...new Set(partite.map(g => sigla(g.team)).filter(Boolean))];
    out.squadre = squadre.length ? squadre : [sigla(squadra)].filter(Boolean);
    return out;
}

/** Il bilancio in NFL di queste squadre in quella stagione: [{ sq, v, p, n }]. Vuoto se ESPN non risponde. */
export async function bilancioNfl(squadre, anno) {
    const { getLeagueStandings } = await import('./nfl-team-live.js?v=652');
    const righe = (await getLeagueStandings(anno)).flatMap(c => c.entries);
    return squadre.map(sq => ({ sq, r: righe.find(e => sigla(e.abbr) === sq) })).filter(x => x.r && x.r.wins + x.r.losses + x.r.ties > 0)
        .map(({ sq, r }) => ({ sq, v: r.wins, p: r.losses, n: r.ties }));
}

/** Di chi e' OGGI: { sq, dal } o null. */
export async function squadraDiOggi(name) {
    const { rose, ultima } = await roseDi(name, CURRENT_SEASON);
    return rose.has(ultima) ? { sq: rose.get(ultima).sq, dal: daQuando(rose, ultima) } : null;
}
