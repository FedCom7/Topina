/**
 * Linguetta Stats, parte Players: ogni giocatore con ogni numero che le fonti
 * pubblicano. ESPN da' il tabellino di stagione, Next Gen Stats e PFR le colonne
 * avanzate, nflverse gli snap. Una tabella per reparto, ordinabile. Niente foto.
 */
import { testa } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { getGiocatoriStat } from '../data/statistiche-piu.js?v=1';

const nome = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const n = (d) => (v) => (+v).toFixed(d).replace('-', '−'), p = (v) => `${(v * 100).toFixed(1)}%`, pc = (v) => `${(+v).toFixed(1)}%`;

// colonne avanzate: [campo, etichetta, formato]
const NGS = 'Next Gen Stats', PFR = 'Pro Football Reference';
const PIU = {
    passing: [['ngs_passing', NGS, [['avg_time_to_throw', 'Seconds to throw', n(2)], ['avg_intended_air_yards', 'Air yards per throw', n(1)], ['avg_completed_air_yards', 'Air yards per completion', n(1)], ['avg_air_yards_to_sticks', 'Air yards past the marker', n(1)], ['aggressiveness', 'Throws into tight windows', pc], ['expected_completion_percentage', 'Expected completion rate', pc], ['completion_percentage_above_expectation', 'Completions over expected', n(1)], ['max_completed_air_distance', 'Longest completion in the air', n(1)]]],
        ['pfr_pass', PFR, [['pocket_time', 'Pocket time', n(1)], ['times_blitzed', 'Blitzed', n(0)], ['times_hurried', 'Hurried', n(0)], ['times_hit', 'Hit', n(0)], ['times_pressured', 'Pressured', n(0)], ['pressure_pct', 'Pressure rate', pc], ['on_tgt_pct', 'On target', pc], ['bad_throws', 'Bad throws', n(0)], ['bad_throw_pct', 'Bad throw rate', pc], ['drops', 'Dropped by receivers', n(0)], ['throwaways', 'Throwaways', n(0)], ['batted_balls', 'Batted passes', n(0)], ['pass_yards_after_catch', 'Yards after the catch', n(0)], ['scrambles', 'Scrambles', n(0)], ['rpo_plays', 'RPO plays', n(0)], ['rpo_yards', 'RPO yards', n(0)]]]],
    rushing: [['ngs_rushing', NGS, [['expected_rush_yards', 'Expected yards', n(0)], ['rush_yards_over_expected', 'Yards over expected', n(0)], ['rush_yards_over_expected_per_att', 'Over expected per carry', n(2)], ['rush_pct_over_expected', 'Carries over expected', p], ['percent_attempts_gte_eight_defenders', 'Carries against 8 or more', pc], ['avg_time_to_los', 'Seconds to the line', n(2)], ['efficiency', 'Yards run per yard gained', n(2)]]],
        ['pfr_rush', PFR, [['ybc', 'Yards before contact', n(0)], ['ybc_att', 'Before contact per carry', n(1)], ['yac', 'Yards after contact', n(0)], ['yac_att', 'After contact per carry', n(1)], ['brk_tkl', 'Broken tackles', n(0)], ['att_br', 'Carries per broken tackle', n(1)]]]],
    receiving: [['ngs_receiving', NGS, [['avg_separation', 'Separation', n(1)], ['avg_cushion', 'Cushion', n(1)], ['avg_intended_air_yards', 'Air yards per target', n(1)], ['percent_share_of_intended_air_yards', 'Share of air yards', pc], ['catch_percentage', 'Catch rate', pc], ['avg_expected_yac', 'Expected after the catch', n(1)], ['avg_yac_above_expectation', 'After the catch over expected', n(1)]]],
        ['pfr_rec', PFR, [['adot', 'Depth of target', n(1)], ['ybc_r', 'Before the catch per catch', n(1)], ['yac_r', 'After the catch per catch', n(1)], ['brk_tkl', 'Broken tackles', n(0)], ['drop', 'Drops', n(0)], ['drop_percent', 'Drop rate', p], ['int', 'Interceptions when targeted', n(0)], ['rat', 'Rating when targeted', n(1)]]]],
    defensive: [['pfr_def', PFR, [['tgt', 'Targets in coverage', n(0)], ['cmp', 'Catches allowed', n(0)], ['cmp_percent', 'Catch rate allowed', p], ['yds', 'Yards allowed', n(0)], ['yds_cmp', 'Yards per catch allowed', n(1)], ['yds_tgt', 'Yards per target allowed', n(1)], ['td', 'TDs allowed', n(0)], ['rat', 'Rating allowed', n(1)], ['dadot', 'Depth of target', n(1)], ['air', 'Air yards allowed', n(0)], ['yac', 'After the catch allowed', n(0)], ['bltz', 'Blitzes', n(0)], ['hrry', 'Hurries', n(0)], ['qbkd', 'Quarterback knockdowns', n(0)], ['prss', 'Pressures', n(0)], ['m_tkl', 'Missed tackles', n(0)], ['m_tkl_percent', 'Missed tackle rate', p], ['bats', 'Batted passes', n(0)]]]],
};
const SNAP = [['games', 'Games', n(0)], ['offense_snaps', 'Offense', n(0)], ['offense_pct', 'Share of offense', p], ['defense_snaps', 'Defense', n(0)], ['defense_pct', 'Share of defense', p], ['st_snaps', 'Special teams', n(0)], ['st_pct', 'Share of special teams', p]];
const REPARTI = [['passing', 'Passing', 'passingYards', 'passing yards'], ['rushing', 'Rushing', 'rushingYards', 'rushing yards'], ['receiving', 'Receiving', 'receivingYards', 'receiving yards'], ['defensive', 'Defense', 'totalTackles', 'tackles'], ['scoring', 'Scoring', 'totalPoints', 'points'], ['returning', 'Returns', 'kickReturnYards', 'kick return yards'], ['kicking', 'Kicking', 'totalKickingPoints', 'points'], ['punting', 'Punting', 'punts', 'punts'], ['snap', 'Playing time', 'offense_snaps', 'offensive snaps']];
const VIA = new Set(['teamGamesPlayed', 'gamesPlayed', 'totalYards', 'totalOffensivePlays', 'yardsPerGame', 'netPassingYards', 'netPassingYardsPerGame']);
const BELLO = { QBRating: 'Passer rating', adjQBR: 'QBR', longPassing: 'Longest', longRushing: 'Longest', longReception: 'Longest', rushingBigPlays: 'Runs of 20 or more', receivingBigPlays: 'Catches of 20 or more', sacks: 'Sacks', stuffs: 'Stuffs', kickExtraPoints: 'Extra points', totalTwoPointConvs: 'Two-point conversions', passingFumblesLost: 'Fumbles lost', receivingYardsAfterCatch: 'After the catch', miscTouchdowns: 'Other TDs', longInterception: 'Longest interception return', interceptionYards: 'Interception return yards', interceptionTouchdowns: 'Interception return TDs', avgInterceptionYards: 'Yards per interception', kickoffReturns: 'Returns allowed', kickoffReturnYards: 'Return yards allowed', avgKickoffReturnYards: 'Yards per return allowed', puntReturns: 'Punt returns', totalKickingPoints: 'Points' };
/** "Rushing Yards Per Game" nella tabella delle corse diventa "Yards per game". */
function etichetta(s, rep) {
    if (BELLO[s.name]) return BELLO[s.name];
    let t = s.displayName;
    if (['passing', 'rushing', 'receiving'].includes(rep)) t = t.replace(/^(passing|rushing|receiving) /i, '').replace(/ (passing|receiving) /i, ' ');
    t = t.replace(/^Total /, '').replace(/Touchdowns?/gi, 'TDs').replace(/Percentage/i, 'rate').replace(/Per Rush Attempt/i, 'per carry').replace(/Per Pass Attempt/i, 'per attempt').replace(/Per Reception/i, 'per catch').replace(/Rush Attempts/i, 'Carries');
    if (rep === 'rushing' && /^Attempts$/i.test(t)) t = 'Carries';
    return (t[0].toUpperCase() + t.slice(1).toLowerCase()).replace(/\btds %/i, 'TD rate').replace(/\btds\b/gi, 'TDs');
}

let sceltoReparto = 'passing', ordine = null;   // ordine = { k, giu }

function dati(tutto, rep) {
    const T = tutto.tat || {}, righe = (k) => (T[k]?.rows || []).map(r => Object.fromEntries(T[k].cols.map((c, i) => [c, r[i]])));
    if (rep === 'snap') return { gruppi: [['', SNAP.map(([k, l, f]) => ({ k, l, f }))]], v: righe('snaps').map(r => ({ nome: r.player, pos: r.position, c: Object.fromEntries(SNAP.map(([k]) => [k, +r[k]])) })) };
    const c = (tutto.espn || []).find(x => x.name === rep), col = new Map(), v = new Map();
    for (const a of c?.leaders || []) {
        const g = { nome: a.athlete?.displayName, pos: a.athlete?.position?.abbreviation, c: {}, t: {} };
        for (const s of a.statistics || []) for (const x of s.stats || []) {
            if (x.name === 'gamesPlayed') { g.gp = x.displayValue; continue; }
            if (VIA.has(x.name) || (rep === 'scoring' && s.name === 'kicking') || (s.name === 'general' && rep !== 'defensive' && rep !== 'returning' && rep !== 'passing') || (rep !== 'scoring' && /^total(Points|Touchdowns)/.test(x.name))) continue;
            if (!col.has(x.name)) col.set(x.name, { k: x.name, l: etichetta(x, rep) });
            g.c[x.name] = +x.value; g.t[x.name] = x.displayValue;
        }
        g.c.gp = +g.gp || null; g.t.gp = g.gp; v.set(nome(g.nome), g);
    }
    const primaCol = REPARTI.find(r => r[0] === rep)[2];   // la misura del titolo sta subito dopo le partite
    const gruppi = [['Season', [{ k: 'gp', l: 'Games' }, ...[...col.values()].sort((a, b) => (b.k === primaCol) - (a.k === primaCol))]]];
    for (const [k, fonte, campi] of PIU[rep] || []) {
        const R = righe(k);
        if (!R.length) continue;
        for (const r of R) { const g = v.get(nome(r.player || r.player_display_name)); if (g) for (const [q, , f] of campi) if (r[q] !== '' && r[q] != null && Number.isFinite(+r[q])) { g.c[`${k}.${q}`] = +r[q]; g.t[`${k}.${q}`] = f(+r[q]); } }
        gruppi.push([fonte, campi.map(([q, l]) => ({ k: `${k}.${q}`, l }))]);
    }
    return { gruppi, v: [...v.values()] };
}

/** Le statistiche di un giocatore solo, per la sua finestra: un blocco per reparto in cui ha fatto qualcosa. */
export function statDi(tutto, chi) {
    return REPARTI.map(([rep, titolo]) => {
        const D = dati(tutto, rep), g = D.v.find(x => nome(x.nome) === chi); if (!g) return null;
        const prendi = (G) => G.flatMap(([, c]) => c).filter(c => g.c[c.k]).map(c => [c.l, String(g.t?.[c.k] ?? (c.f ? c.f(g.c[c.k]) : g.c[c.k])).replace('-', '−')]);
        const base = prendi(D.gruppi.slice(0, 1)), piu = prendi(D.gruppi.slice(1));
        return base.length + piu.length > 1 ? { titolo, base, piu } : null;
    }).filter(Boolean);
}

function tabella(tutto) {
    const rep = REPARTI.find(r => r[0] === sceltoReparto), D = dati(tutto, rep[0]);
    // una colonna tutta a zero o vuota non dice niente
    const gruppi = D.gruppi.map(([t, c]) => [t, c.filter(x => D.v.some(g => g.c[x.k]))]).filter(g => g[1].length), colonne = gruppi.flatMap(g => g[1]);
    if (!D.v.length || !colonne.length) return { frase: 'No numbers for this season yet.', html: '' };
    const k = ordine && colonne.some(c => c.k === ordine.k) ? ordine.k : colonne.some(c => c.k === rep[2]) ? rep[2] : colonne[0].k, giu = ordine?.k === k ? ordine.giu : true;
    const val = (g) => (Number.isFinite(g.c[k]) ? g.c[k] : null), v = [...D.v].sort((a, b) => (val(a) == null) - (val(b) == null) || (giu ? val(b) - val(a) : val(a) - val(b)));
    const primo = [...D.v].sort((a, b) => (b.c[rep[2]] || 0) - (a.c[rep[2]] || 0))[0], max = Object.fromEntries(colonne.map(c => [c.k, Math.max(...D.v.map(g => g.c[c.k] || 0))]));
    const primi = colonne.map((c, i) => gruppi.reduce((s, g) => (s.n += g[1].length, s.v.add(s.n - g[1].length), s), { n: 0, v: new Set() }).v.has(i) && i);
    return { frase: `${primo.nome} leads the team with ${(primo.c[rep[2]] || 0).toLocaleString('en-US')} ${rep[3]}.`, html: `
        <div class="st-tutti" tabindex="0" role="region" aria-label="${rep[1]}, scrollable table"><table><thead>
            ${gruppi.length > 1 ? `<tr class="st-fonti"><th></th>${gruppi.map(([t, c]) => `<th colspan="${c.length}"><span>${t}</span></th>`).join('')}</tr>` : ''}
            <tr><th>Player</th>${colonne.map((c, i) => `<th${primi[i] ? ' class="st-inizio"' : ''} aria-sort="${c.k === k ? (giu ? 'descending' : 'ascending') : 'none'}"><button type="button" data-ordina="${c.k}">${esc(c.l)}</button></th>`).join('')}</tr></thead>
            <tbody>${v.map(g => `<tr><th>${esc(g.nome)}<small>${esc(g.pos || '')}</small></th>${colonne.map((c, i) => { const t = g.t?.[c.k] ?? (g.c[c.k] == null || !Number.isFinite(g.c[c.k]) ? null : c.f ? c.f(g.c[c.k]) : g.c[c.k]); return `<td class="${primi[i] ? 'st-inizio ' : ''}${c.k === k ? 'is-on ' : ''}${D.v.length > 1 && g.c[c.k] && g.c[c.k] === max[c.k] ? 'is-max' : ''}">${t == null ? '–' : esc(String(t).replace('-', '−'))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` };
}

const attesa = '<div class="loading-state"><div class="spinner"></div></div>';
export function giocatoriHTML(ctx) {
    const t = ctx.giocatori && tabella(ctx.giocatori);
    return `<section class="pm-block pp-block nh-cap st-cap" id="st-giocatori">${testa('Every player', t ? t.frase : 'Every number the sources keep on each player.')}
        <div class="an-avg-toggle st-reparti" role="group" aria-label="Position group">${REPARTI.map(([k, l]) => `<button type="button" class="an-avg-pill${k === sceltoReparto ? ' active' : ''}" data-reparto="${k}" aria-pressed="${k === sceltoReparto}">${l}</button>`).join('')}</div>
        ${t ? t.html : attesa}
        <p class="pm-note">Tap a column to sort by it. The highest number in each column is in bold. Columns with nothing in them are left out, and a dash means the source does not track that player, usually because he played too little.</p></section>`;
}

/** Carica i dati la prima volta e ridisegna solo questo capitolo a ogni scelta. */
export function legaGiocatori(box, ctx, vivo) {
    const ridisegna = () => {
        const c = box.querySelector('#st-giocatori'); if (!c || !vivo()) return;
        const x = c.querySelector('.st-tutti')?.scrollLeft || 0, q = document.activeElement?.closest?.('#st-giocatori button'), attr = q?.dataset.ordina ? `[data-ordina="${q.dataset.ordina}"]` : q?.dataset.reparto ? `[data-reparto="${q.dataset.reparto}"]` : null;
        c.outerHTML = giocatoriHTML(ctx); aggancia();
        const w = box.querySelector('.st-tutti'); if (w && q?.dataset.ordina) w.scrollLeft = x;
        if (attr) box.querySelector(attr)?.focus({ preventScroll: true });
    };
    const aggancia = () => box.querySelector('#st-giocatori')?.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.reparto) { sceltoReparto = b.dataset.reparto; ordine = null; ridisegna(); }
        if (b.dataset.ordina) { const k = b.dataset.ordina, su = b.closest('th').getAttribute('aria-sort'); ordine = { k, giu: su !== 'descending' }; ridisegna(); }
    });
    aggancia();
    if (!ctx.giocatori && !ctx.giocatoriChiesti) { ctx.giocatoriChiesti = 1; getGiocatoriStat(ctx.abbr, ctx.year).then(d => { ctx.giocatori = d; ridisegna(); }).catch(() => { ctx.giocatoriChiesti = 0; }); }
}
