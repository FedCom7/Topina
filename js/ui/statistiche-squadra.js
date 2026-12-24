/**
 * Pagina squadra NFL, linguetta Stats: sei parti (Overview, Offense, Defense,
 * Special teams, Players, History) e ogni numero in un posto solo. Niente punti fantasy: quelli
 * stanno nella linguetta Analysis; le previsioni ESPN nella Home (strada-nfl.js). I grafici dei tocchi (anello, corse e target,
 * totali) sono quelli della Home e arrivano gia' fatti in `ctx.tocchi`.
 * CSS `.st-*`, piu' le scritte `.fs-*` di fantasy-squadra.js.
 */
import { testa, nick, logoSvg, posto } from './hub-nfl.js?v=3';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { getStatPiu, getTatticheAnni } from '../data/statistiche-piu.js?v=2';
import { giocatoriHTML, legaGiocatori } from './statistiche-giocatori.js?v=2';

const PARTI = [['overview', 'Overview'], ['offense', 'Offense'], ['defense', 'Defense'], ['special', 'Special teams'], ['players', 'Players'], ['history', 'History']];
let parte = 'overview';   // resta quella scelta quando cambia l'anno

const stretto = () => matchMedia('(max-width: 600px)').matches;
const meno = (t) => String(t).replace('-', '−');
const f0 = (v) => meno(Math.round(v)), f1 = (v) => meno((+v).toFixed(1)), f2 = (v) => meno((+v).toFixed(2)), p1 = (v) => `${(v * 100).toFixed(1)}%`, p0 = (v) => `${Math.round(v * 100)}%`;
const piu = (v, f = f1) => `${v > 0 ? '+' : ''}${f(v)}`;
const n1 = (v) => (+v).toFixed(1);
const ord = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const nota = (t) => `<p class="pm-note">${t}</p>`;
const cap = (titolo, frase, corpo, comandi = '') => `<section class="pm-block pp-block nh-cap st-cap">${testa(titolo, frase, { comandi })}${corpo}</section>`;
const svg = (W, H, dentro, aria) => `<svg class="fs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${dentro}</svg>`;
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);
const fascia = (r, n = 32) => (r <= 10 ? 'su' : r > n - 10 ? 'giu' : 'mezzo');
// un posto diviso con mezza lega (0 ritorni in TD, 0 punt bloccati) non e' ne' un pregio ne' un difetto
const tono = (x) => (x.pari > 10 ? 'mezzo' : fascia(x.rank, x.tot));
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const SUFF = /^(jr|sr|i{2,3}|iv|v)\.?$/i;
const cognome = (n) => { const p = (n || '').split(' ').filter(x => !SUFF.test(x)); return p.length > 1 ? p.slice(1).join(' ') : p[0] || ''; };

function tacche(min, max, n = 5) {
    const g = (max - min) / n || 1, m = 10 ** Math.floor(Math.log10(g)), k = g / m, p = (k >= 5 ? 5 : k >= 2 ? 2 : 1) * m, v = [];
    for (let x = Math.ceil(min / p) * p; x <= max + 1e-9; x += p) v.push(+x.toFixed(6));
    return v;
}

/* ─── Le misure: [gruppo, etichetta, chiave, formato, meglio alto?, nome nella frase] ─── */

// T team_stats, A adv_team, E ESPN propri, O ESPN concessi agli avversari, M Tactics. `/g` in fondo = diviso le partite
const T = 't', A = 'a', E = 'e', O = 'o', M_ = 'm';
const mmss = (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`, pp = (v) => `${f1(v)}%`;
const ATT = [
    ['Scoring and moving the ball', [
        [T, 'ppg', 'Points a game', f1, 1, 'scoring'], [A, 'offEpaPerPlay', 'EPA per play', f2, 1, 'efficiency on offense'], [A, 'successRate', 'Success rate', p1, 1, 'staying on schedule'],
        [T, 'totYdsPg', 'Yards a game', f1, 1, 'yards gained'], [T, 'ydsPerPlay', 'Yards per play', f1, 1, 'yards per play'], [M_, 'explosive', 'Explosive plays', p1, 1, 'big plays'], [E, 'miscellaneous.firstDowns/g', 'First downs a game', f1, 1, null]]],
    ['Drives and key downs', [
        [M_, 'drivePoints', 'Points per drive', f2, 1, null], [M_, 'driveTdRate', 'Drives ending in a touchdown', p1, 1, null], [M_, 'driveScoreRate', 'Drives ending in points', p1, 1, 'finishing drives'], [E, 'miscellaneous.thirdDownConvPct', 'Third downs converted', pp, 1, 'third downs'], [E, 'miscellaneous.fourthDownConvPct', 'Fourth downs converted', pp, 1, null],
        [T, 'rzPlaysPg', 'Red zone plays a game', f1, 1, 'reaching the red zone'], [M_, 'redZoneTd', 'Red zone trips ending in a touchdown', p1, 1, 'finishing in the red zone'], [M_, 'driveStart', 'Average start, yards from own goal', f1, 1, null]]],
    ['Through the air', [
        [T, 'passYdsPg', 'Passing yards a game', f1, 1, 'the passing game'], [A, 'passEpaPerPlay', 'EPA per pass', f2, 1, 'passing efficiency'], [E, 'passing.QBRating', 'Passer rating', f1, 1, null], [E, 'passing.completionPct', 'Completion rate', pp, 1, null], [M_, 'cpoe', 'Completions over expected', (v) => `${piu(v)}%`, 1, 'accuracy'], [E, 'passing.yardsPerPassAttempt', 'Yards per attempt', f1, 1, null],
        [M_, 'yac', 'Yards after the catch', f1, 1, null], [M_, 'yacOE', 'Yards after the catch over expected', (v) => piu(v, f2), 1, 'yards after the catch'], [T, 'passTd', 'Passing TDs', f0, 1, 'passing touchdowns'], [E, 'passing.longPassing', 'Longest pass', f0, 1, null], [T, 'passInt', 'Interceptions thrown', f0, 0, 'avoiding interceptions'],
        [T, 'sacksAllowed', 'Sacks allowed', f0, 0, 'protecting the quarterback'], [M_, 'sackRate', 'Dropbacks ending in a sack', p1, 0, null], [M_, 'hitRate', 'Dropbacks with the quarterback hit', p1, 0, null], [M_, 'pressureRate', 'Dropbacks under pressure', p1, 0, null]]],
    ['On the ground', [
        [T, 'rushYdsPg', 'Rushing yards a game', f1, 1, 'the running game'], [A, 'rushEpaPerPlay', 'EPA per run', f2, 1, 'rushing efficiency'], [E, 'rushing.yardsPerRushAttempt', 'Yards per carry', f1, 1, null], [M_, 'stuffed', 'Runs stopped at or behind the line', p1, 0, 'avoiding lost yards'], [T, 'rushTd', 'Rushing TDs', f0, 1, 'rushing touchdowns'], [E, 'rushing.longRushing', 'Longest run', f0, 1, null]]],
    ['Mistakes', [
        [T, 'turnovers', 'Turnovers', f0, 0, 'ball security'], [E, 'general.fumblesLost', 'Fumbles lost', f0, 0, null], [M_, 'penaltiesPg', 'Penalties on offense a game', f1, 0, 'discipline on offense'], [M_, 'penaltyYdsPg', 'Penalty yards on offense a game', f1, 0, null], [E, 'miscellaneous.totalPenalties/g', 'Penalties a game, whole team', f1, 0, null], [E, 'miscellaneous.totalPenaltyYards/g', 'Penalty yards a game, whole team', f1, 0, null]]],
    ['Style, neither good nor bad', [
        [T, 'playsPg', 'Plays a game', f1, 1, null], [M_, 'secPerPlay', 'Seconds per play', f1, 1, null], [A, 'passRate', 'Share of passes', p1, 1, null], [M_, 'neutralPassRate', 'Share of passes in a close game', p1, 1, null], [M_, 'adot', 'Average depth of a throw', f1, 1, null], [M_, 'timeToThrow', 'Seconds to throw', f2, 1, null],
        [M_, 'drivePlays', 'Plays per drive', f1, 1, null], [M_, 'driveTop', 'Time per drive', mmss, 1, null], [M_, 'fourthGoRate', 'Going for it on fourth down', p1, 1, null]], 1],
];
const DIF = [
    ['What they give up', [
        [T, 'papg', 'Points allowed a game', f1, 0, 'points allowed'], [A, 'defEpaPerPlay', 'EPA allowed per play', f2, 0, 'efficiency on defense'], [A, 'defSuccessRate', 'Success rate allowed', p1, 0, 'getting stops'], [T, 'totYdsAllowedPg', 'Yards allowed a game', f1, 0, 'yards allowed'], [M_, 'explosive', 'Explosive plays allowed', p1, 0, 'preventing big plays'], [O, 'miscellaneous.firstDowns/g', 'First downs allowed a game', f1, 0, null]]],
    ['Drives and key downs', [
        [M_, 'drivePoints', 'Points allowed per drive', f2, 0, null], [M_, 'driveTdRate', 'Drives ending in a touchdown', p1, 0, null], [M_, 'driveScoreRate', 'Drives ending in points', p1, 0, 'stopping drives'], [O, 'miscellaneous.thirdDownConvPct', 'Third downs allowed', pp, 0, 'third down defense'], [O, 'miscellaneous.fourthDownConvPct', 'Fourth downs allowed', pp, 0, null], [M_, 'redZoneTd', 'Red zone trips ending in a touchdown', p1, 0, 'red zone defense'], [M_, 'driveStart', 'Opponents’ average start', f1, 0, null]]],
    ['Against the pass', [
        [T, 'passYdsAllowedPg', 'Passing yards allowed', f1, 0, 'pass defense'], [A, 'defPassEpaPerPlay', 'EPA allowed per pass', f2, 0, null], [O, 'passing.QBRating', 'Passer rating allowed', f1, 0, null], [O, 'passing.completionPct', 'Completion rate allowed', pp, 0, null], [M_, 'cpoe', 'Completions over expected allowed', (v) => `${piu(v)}%`, 0, 'coverage'], [O, 'passing.yardsPerPassAttempt', 'Yards per attempt allowed', f1, 0, null], [M_, 'yac', 'Yards after the catch allowed', f1, 0, null], [M_, 'yacOE', 'Yards after the catch over expected', (v) => piu(v, f2), 0, null], [O, 'passing.passingTouchdowns', 'Passing TDs allowed', f0, 0, null]]],
    ['Against the run', [
        [T, 'rushYdsAllowedPg', 'Rushing yards allowed', f1, 0, 'run defense'], [A, 'defRushEpaPerPlay', 'EPA allowed per run', f2, 0, null], [O, 'rushing.yardsPerRushAttempt', 'Yards per carry allowed', f1, 0, null], [M_, 'stuffed', 'Runs stopped at or behind the line', p1, 1, 'stopping runs early'], [O, 'rushing.rushingTouchdowns', 'Rushing TDs allowed', f0, 0, null]]],
    ['Pressure', [[T, 'sacks', 'Sacks', f0, 1, 'sacks'], [M_, 'sackRate', 'Dropbacks ending in a sack', p1, 1, null], [T, 'qbHits', 'Quarterback hits', f0, 1, 'hitting the quarterback'], [M_, 'hitRate', 'Dropbacks with the quarterback hit', p1, 1, null], [M_, 'pressureRate', 'Dropbacks under pressure', p1, 1, null], [T, 'tacklesForLoss', 'Tackles for loss', f0, 1, 'tackles for loss']]],
    ['Taking the ball away', [
        [T, 'takeaways', 'Takeaways', f0, 1, 'takeaways'], [T, 'interceptions', 'Interceptions', f0, 1, 'interceptions'], [T, 'passDefended', 'Passes defended', f0, 1, 'breaking up passes'], [T, 'fumblesForced', 'Forced fumbles', f0, 1, 'forcing fumbles'],
        [T, 'fumbleRecoveries', 'Fumbles recovered', f0, 1, null], [T, 'defTds', 'Defensive TDs', f0, 1, null], [T, 'safeties', 'Safeties', f0, 1, null], [T, 'blockedKicks', 'Blocked kicks', f0, 1, null]]],
    ['Penalties', [[M_, 'penaltiesPg', 'Penalties on defense a game', f1, 0, 'discipline on defense'], [M_, 'penaltyYdsPg', 'Penalty yards on defense a game', f1, 0, null]]],
    ['How teams attack them, neither good nor bad', [[A, 'avvPass', 'Share of passes faced', p1, 1, null], [M_, 'adot', 'Average depth of a throw faced', f1, 1, null], [M_, 'secPerPlay', 'Seconds per play', f1, 1, null], [M_, 'drivePlays', 'Plays per drive', f1, 1, null], [M_, 'driveTop', 'Time per drive', mmss, 1, null], [M_, 'fourthGoRate', 'Opponents going for it on fourth down', p1, 1, null]], 1],
];
const SPE = [
    ['Kicking', [[E, 'kicking.fieldGoalPct', 'Field goals made', pp, 1, 'field goals'], [E, 'kicking.longFieldGoalMade', 'Longest field goal', f0, 1, null], [E, 'kicking.fieldGoalsMade50', 'Field goals from 50 or more', f0, 1, null], [E, 'kicking.extraPointPct', 'Extra points made', pp, 1, null]]],
    ['Punting', [[E, 'punting.grossAvgPuntYards', 'Yards per punt', f1, 1, null], [E, 'punting.netAvgPuntYards', 'Net yards per punt', f1, 1, 'punting'], [E, 'punting.longPunt', 'Longest punt', f0, 1, null], [E, 'punting.puntsInside20/punting.punts', 'Punts inside the 20', p1, 1, null], [E, 'punting.touchbacks/punting.punts', 'Punts ending in a touchback', p1, 0, null], [E, 'punting.puntsBlocked', 'Punts blocked by opponents', f0, 0, null]]],
    ['Returning', [[E, 'returning.yardsPerKickReturn', 'Yards per kick return', f1, 1, 'kick returns'], [E, 'returning.longKickReturn', 'Longest kick return', f0, 1, null], [E, 'returning.kickReturnTouchdowns', 'Kick return TDs', f0, 1, null], [E, 'returning.yardsPerPuntReturn', 'Yards per punt return', f1, 1, 'punt returns'], [E, 'returning.longPuntReturn', 'Longest punt return', f0, 1, null], [E, 'returning.puntReturnTouchdowns', 'Punt return TDs', f0, 1, null]]],
    ['Covering kicks', [[O, 'returning.yardsPerKickReturn', 'Yards allowed per kick return', f1, 0, 'covering kickoffs'], [O, 'returning.longKickReturn', 'Longest kick return allowed', f0, 0, null], [O, 'returning.yardsPerPuntReturn', 'Yards allowed per punt return', f1, 0, 'covering punts'], [O, 'returning.longPuntReturn', 'Longest punt return allowed', f0, 0, null], [O, 'kicking.fieldGoalPct', 'Opponents’ field goals made', pp, 0, null]]],
];

/** Le 32 squadre su ogni misura, col posto della nostra. */
function misure(ctx) {
    const io = canonAbbr(ctx.abbr), adv = {}, ts = ctx.leagueStats?.teams || {};
    for (const [k, v] of Object.entries(ctx.leagueAdv || {})) adv[canonAbbr(k)] = v;
    const P = ctx.piu || {}, coppie = (o, f) => Object.entries(o || {}).map(([a, t]) => ({ a: canonAbbr(a), v: f(t) }));
    const espn = (q, k) => { if (!q) return null; const [x, y] = k.split('/'), g = q['general.gamesPlayed']; return y === undefined ? q[x] : y === 'g' ? (g ? q[x] / g : null) : q[y] ? q[x] / q[y] : null; };
    const LEGGI = {
        t: (k, l) => coppie(ts, (t) => t[l]?.[k]), a: (k) => coppie(adv, (t) => (k === 'avvPass' ? null : t[k])), m: (k, l) => coppie(P.tat, (t) => t[l === 'offense' ? 'off' : 'def']?.[k]),
        e: (k) => coppie(P.esp, (t) => espn(t.own, k)), o: (k) => coppie(P.esp, (t) => espn({ ...t.opp, 'general.gamesPlayed': t.own['general.gamesPlayed'] }, k)),
    };
    const fai = (gruppi, lato) => gruppi.map(([nome, righe, neutro]) => ({ nome, neutro, righe: righe.map(([da, k, label, f, alto, dire]) => {
        const tutti = LEGGI[k === 'avvPass' ? 'm' : da](k === 'avvPass' ? 'passRate' : k, lato).filter(x => x.v != null && Number.isFinite(x.v));
        const mio = tutti.find(x => x.a === io)?.v ?? (da === A ? ctx.advTeam?.[k] : da === T ? ctx.ctx?.team?.[lato]?.[k] : null);
        if (mio == null) return null;
        tutti.sort((a, b) => (alto ? b.v - a.v : a.v - b.v));
        const tot = Math.max(tutti.length, 1), delFile = da === T ? ctx.ctx?.team?.ranks?.[lato]?.[k] : null;
        // i posti del file vengono dai numeri interi, non arrotondati: sono gli stessi della Home
        const rank = delFile ?? tutti.filter(x => (alto ? x.v > mio : x.v < mio)).length + 1, pari = delFile ? 1 : tutti.filter(x => x.v === mio).length;
        return { k, label, f, alto, dire, v: mio, tutti, rank, pari, tot, media: tutti.reduce((s, x) => s + x.v, 0) / tot };
    }).filter(Boolean) })).filter(g => g.righe.length);
    return { io, adv, ts, att: fai(ATT, 'offense'), dif: fai(DIF, 'defense'), spe: fai(SPE) };
}
const trova = (gruppi, k) => gruppi.flatMap(g => g.righe).find(r => r.k === k);

/* ─── I righelli: una riga per misura, una tacca per squadra ─────────────── */

function righelli(gruppi, M, coda = 1) {
    const N = stretto(), W = N ? 380 : 1100, L = N ? 6 : 300, R = N ? 6 : 190, alt = N ? 58 : 44, dy = N ? 14 : 0, lato = N ? 22 : 26;
    return gruppi.map(g => {
        const H = alt * g.righe.length + 22, righe = g.righe.map((r, i) => {
            const y = 22 + alt * (i + .5) + dy, vv = r.tutti.map(t => t.v), lo = Math.min(...vv, r.v), hi = Math.max(...vv, r.v);
            const X = (v) => { const q = hi === lo ? .5 : (v - lo) / (hi - lo); return L + 16 + (r.alto ? q : 1 - q) * (W - L - R - 32); };
            const quale = `${ord(r.rank)}${r.pari > 1 ? ' tied' : ''}`, primo = r.tutti[0], ultimo = r.tutti.at(-1);
            return `<g class="st-riga" ${ttAttr({ occhiello: r.label, titolo: `${nick(M.io)} ${r.f(r.v)}`, righe: [['Rank', `${quale} of ${r.tot}`], ['NFL average', r.f(r.media)], ...(primo && hi !== lo ? [[g.neutro ? 'Highest' : 'Best', `${nick(primo.a)} ${r.f(primo.v)}`], [g.neutro ? 'Lowest' : 'Worst', `${nick(ultimo.a)} ${r.f(ultimo.v)}`]] : [])] })}>
                <rect x="0" y="${n1(22 + alt * i)}" width="${W}" height="${alt}" fill="transparent"/>
                <text x="${N ? 6 : 0}" y="${n1(N ? y - 19 : y + 5)}" class="${N ? 'fs-nome' : 'fs-testo st-forte'}">${esc(r.label)}</text>
                <path d="M${L + 8} ${n1(y)}H${W - R - 8}" class="fs-filo"/>
                ${r.tutti.map(t => `<path d="M${n1(X(t.v))} ${n1(y - 7)}v14" class="st-tacca"/>`).join('')}
                <path d="M${n1(X(r.media))} ${n1(y - 12)}v24" class="fs-media"/>
                <circle cx="${n1(X(r.v))}" cy="${n1(y)}" r="${lato / 2 + 3}" class="st-anello st-${g.neutro ? 'mezzo' : tono(r)}"/>${logoSvg(M.io, X(r.v) - lato / 2, y - lato / 2, lato)}
                ${N ? `<text x="${W - 6}" y="${n1(y - 19)}" text-anchor="end" class="fs-nome">${r.f(r.v)} <tspan class="fs-tenue">${quale}</tspan></text>`
                : `<text x="${W - 92}" y="${n1(y + 7)}" text-anchor="end" class="fs-num">${r.f(r.v)}</text><text x="${W}" y="${n1(y + 6)}" text-anchor="end" class="fs-testo${g.neutro ? '' : ` st-t-${tono(r)}`}">${quale}</text>`}</g>`;
        }).join('');
        return `<h3 class="sn-sotto">${g.nome}</h3>${svg(W, H, `<text x="${L + 8}" y="12" class="fs-asse">${g.neutro ? 'Lowest' : 'Worst'}</text><text x="${W - R - 8}" y="12" text-anchor="end" class="fs-asse">${g.neutro ? 'Highest' : 'Best'}</text>${righe}`, `${g.nome}: the ${nick(M.io)} against the other 31 teams`)}`;
    }).join('') + (!coda ? '' : `<div class="fs-legenda st-legenda"><span><i class="st-su"></i>Top 10</span><span><i class="st-mezzo"></i>Middle</span><span><i class="st-giu"></i>Bottom 10</span></div>${nota('Each thin mark is an NFL team and the dashed one is the league average. The right side is always the good side, also when fewer is better.')}`);
}

/* ─── La mappa a due assi: loghi delle 32, giocatori o stagioni ──────────── */

/** punti {x, y, nome, me, logo, cls, r, tt}; cfg {x, y, fx, fy, angoli, linea, contrarioX, guida, alto, retta} */
function mappa(punti, cfg) {
    const pt = punti.filter(p => p.x != null && p.y != null);
    if (pt.length < 3) return '';
    const N = stretto(), W = N ? 380 : cfg.largo || 570, H = N ? 340 : cfg.alto || 410, L = N ? 40 : 50, R = 10, S = cfg.angoli ? 42 : 30, B = 44, w = W - L - R, h = H - S - B;
    const est = (v, da0) => { let a = Math.min(...v), b = Math.max(...v); const m = (b - a) * .09 || 1; return [da0 ? 0 : a - m * (cfg.angoli ? 2 : 1), b + m]; };
    const [x0, x1] = cfg.pieno ? [-4, 104] : est(pt.map(p => p.x), cfg.zero), [y0, y1] = cfg.pieno ? [-11, 104] : est(pt.map(p => p.y), cfg.zeroY);
    const X = (v) => L + (cfg.contrarioX ? x1 - v : v - x0) / (x1 - x0) * w, Y = (v) => S + (1 - (v - y0) / (y1 - y0)) * h;
    const gx = cfg.guida?.x ?? mediana(pt.map(p => p.x)), gy = cfg.guida?.y ?? mediana(pt.map(p => p.y)), dentro = (v, a, b) => v >= a && v <= b;
    const griglia = tacche(y0, y1, 4).map(v => `<path d="M${L} ${n1(Y(v))}h${w}" class="fs-filo"/><text x="${L - 8}" y="${n1(Y(v) + 4)}" text-anchor="end" class="fs-asse">${cfg.fy(v)}</text>`).join('') + tacche(x0, x1, N ? 4 : 5).map(v => `<text x="${n1(X(v))}" y="${H - B + 19}" text-anchor="middle" class="fs-asse">${cfg.fx(v)}</text>`).join('');
    const guide = cfg.retta ? `<path d="M${n1(X(0))} ${n1(Y(0))}L${n1(X(Math.min(x1, y1 / cfg.retta)))} ${n1(Y(Math.min(y1, x1 * cfg.retta)))}" class="fs-media"/>`
        : `${dentro(gx, x0, x1) ? `<path d="M${n1(X(gx))} ${S}v${h}" class="fs-media"/>` : ''}${dentro(gy, y0, y1) ? `<path d="M${L} ${n1(Y(gy))}h${w}" class="fs-media"/>` : ''}`;
    const [as, ad, bs, bd] = cfg.angoli || [], ang = (t, x, y, a) => (t ? `<text x="${x}" y="${y}" text-anchor="${a}" class="fs-angolo">${esc(t)}</text>` : '');
    const linea = cfg.linea ? `<path d="M${pt.map(p => `${n1(X(p.x))} ${n1(Y(p.y))}`).join('L')}" class="st-viaggio"/>` : '';
    // i nomi si provano ai quattro lati: dove copre un altro pallino o un altro nome non si scrive
    const occupati = pt.map(p => { const r = p.r || 8; return [X(p.x) - r, Y(p.y) - r, X(p.x) + r, Y(p.y) + r]; });
    const segni = [...pt].sort((a, b) => !!a.me - !!b.me).map(p => {
        const x = X(p.x), y = Y(p.y), r = p.r || 8, l = p.logo ? (p.me ? (N ? 28 : 34) : (N ? 18 : 24)) : 0;
        return `<g ${ttAttr(p.tt)}>${p.logo ? `${p.me ? `<circle cx="${n1(x)}" cy="${n1(y)}" r="${l / 2 + 5}" class="st-anello st-mio"/>` : `<circle cx="${n1(x)}" cy="${n1(y)}" r="${l / 2}" fill="transparent"/>`}<g${p.me ? '' : ' class="st-altri"'}>${logoSvg(p.logo, x - l / 2, y - l / 2, l)}</g>` : `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" class="st-punto ${p.cls || ''}"/>`}</g>`;
    }).join('');
    const nomi = pt.filter(p => p.nome).map(p => {
        const x = X(p.x), y = Y(p.y), r = (p.r || 8) + 5, lw = p.nome.length * (N ? 6.7 : 7.8), prove = [[x + r, y + 5, 'start', x + r], [x - r, y + 5, 'end', x - r - lw], [x, y - r - 1, 'middle', x - lw / 2], [x, y + r + 11, 'middle', x - lw / 2]];
        for (const [tx, ty, anc, sx] of prove) {
            const q = [sx, ty - 11, sx + lw, ty + 2];
            if (q[0] < L || q[2] > W || q[1] < S - 6 || q[3] > H - B + 4 || occupati.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])) continue;
            occupati.push(q); return `<text x="${n1(tx)}" y="${n1(ty)}" text-anchor="${anc}" class="fs-nome">${esc(p.nome)}</text>`;
        }
        return '';
    }).join('');
    return svg(W, H, `${griglia}${guide}${linea}${ang(as, L + 6, S - 9, 'start')}${ang(ad, W - R - 4, S - 9, 'end')}${ang(bs, L + 6, H - B - 8, 'start')}${ang(bd, W - R - 4, H - B - 8, 'end')}${segni}${nomi}
        <text x="0" y="12" class="fs-asse st-forte">↑ ${esc(cfg.y)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end" class="fs-asse st-forte">${esc(cfg.x)} →</text>`, `${cfg.x} against ${cfg.y}`);
}
const figura = (titolo, dentro, spiega) => (dentro ? `<figure class="st-figura"><h3 class="sn-sotto">${titolo}</h3>${dentro}${spiega ? `<figcaption class="pm-note">${spiega}</figcaption>` : ''}</figure>` : '');
const coppia = (...v) => { const u = v.filter(Boolean); return u.length ? `<div class="st-coppia${u.length === 1 ? ' st-coppia--una' : ''}">${u.join('')}</div>` : ''; };
const numeri = (v) => { const u = v.filter(Boolean); return u.length ? `<dl class="st-numeri">${u.map(([n, t, s]) => `<div><dd>${esc(n)}</dd><dt>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</dt></div>`).join('')}</dl>` : ''; };

/* ─── Overview ─────────────────────────────────────────────────────────── */

function overview(ctx, M) {
    const { live = {}, year } = ctx, team = ctx.ctx?.team, off = team?.offense, def = team?.defense, n = nick(M.io), out = [];
    const tutte = [...M.att, ...M.dif, ...M.spe].flatMap(g => g.righe).filter(r => r.dire);
    const forti = tutte.filter(r => r.rank <= 10).sort((a, b) => a.rank - b.rank || a.pari - b.pari).slice(0, 5), deboli = tutte.filter(r => r.rank > r.tot - 10).sort((a, b) => b.rank - a.rank).slice(0, 5);

    // la mappa: percentili di EPA in attacco e in difesa
    const v = Object.entries(M.adv).filter(([, t]) => t.offEpaPerPlay != null && t.defEpaPerPlay != null).map(([a, t]) => ({ a, o: t.offEpaPerPlay, d: -t.defEpaPerPlay }));
    const perc = (k, x) => Math.round(100 * v.filter(t => t[k] <= x).length / v.length), qui = v.map(t => ({ a: t.a, o: perc('o', t.o), d: perc('d', t.d) })), io = qui.find(t => t.a === M.io);
    const liv = (x) => (x >= 60 ? 'good' : x < 40 ? 'weak' : 'average'), [lo, ld] = io ? [liv(io.o), liv(io.d)] : [];
    const chi = !io ? `The ${n} in ${year}.` : lo === ld ? { good: `The ${n} are good on both sides of the ball.`, weak: `The ${n} are below average on both sides of the ball.`, average: `The ${n} sit in the middle on both sides of the ball.` }[lo] : `The ${n} have ${lo === 'average' ? 'an average' : `a ${lo}`} offense and ${ld === 'average' ? 'an average' : `a ${ld}`} defense.`;
    const net = off?.ppg != null && def?.papg != null ? off.ppg - def.papg : null, palle = def?.takeaways != null && off?.turnovers != null ? def.takeaways - off.turnovers : null;
    const R = ctx.piu?.rec, t = (x) => (x ? x.replace(/-/g, '–') : null), serie = R?.striscia && /^([WLT])(\d+)/.exec(R.striscia);
    const fila = numeri([
        // record, casa, trasferta, division e conference stanno gia' nella testata della pagina
        R && R.ot !== '0-0' && [t(R.ot), 'In overtime'], serie && [serie[2], { W: 'Wins in a row', L: 'Losses in a row', T: 'Ties in a row' }[serie[1]]],
        net != null && [piu(net), 'Point difference a game', R?.fatti ? `${R.fatti}–${R.subiti} in all` : ''], palle != null && [piu(palle, f0), 'Turnover margin'],
    ]);
    const quadro = qui.length > 5 ? mappa(qui.map(t => ({ x: t.o, y: t.d, me: t.a === M.io, logo: t.a, tt: { occhiello: 'Better than … of the league', titolo: nick(t.a), righe: [['Offense', `${t.o}%`], ['Defense', `${t.d}%`]] } })), { x: 'Offense', y: 'Defense', fx: f0, fy: f0, pieno: 1, guida: { x: 50, y: 50 }, angoli: ['Defense first', 'Good at both', 'Struggling', 'Offense first'], alto: 470 }) : '';
    const lista = (t, r, vuoto) => `<h3 class="sn-sotto">${t}</h3>${r.length ? `<ol class="st-posti">${r.map(x => `<li class="st-t-${fascia(x.rank, x.tot)}${x.rank > 9 ? ' st-due' : ''}">${posto(x.rank)}<span><b>${esc(x.dire[0].toUpperCase() + x.dire.slice(1))}</b>${esc(x.f(x.v))} ${esc(x.label.toLowerCase().replace(/epa/, 'EPA').replace(/\btds\b/, 'TDs'))}</span></li>`).join('')}</ol>` : nota(vuoto)}`;
    if (quadro || fila) out.push(cap('Who they are', chi, `${fila}${quadro || forti.length || deboli.length ? `<div class="st-coppia${quadro ? '' : ' st-coppia--una'}">${quadro ? `<figure class="st-figura">${quadro}<figcaption class="pm-note">Each team by the share of the league it beats, in EPA per play on offense and allowed on defense.</figcaption></figure>` : ''}
        ${forti.length || deboli.length ? `<div class="st-pregi">${lista('What they do best', forti, 'Nothing in the top ten.')}${lista('Where they struggle', deboli, 'Nothing in the bottom ten.')}</div>` : ''}</div>` : ''}${team?.games < 4 ? nota(`Only ${team.games} game${team.games === 1 ? '' : 's'} played: ranks still move a lot.`) : ''}`));

    const L = live.leaders || [];
    if (L.length) out.push(cap('Team leaders', `${L[0].name} leads in ${L[0].label.toLowerCase()}.`, `<dl class="st-capi">${L.map(l => `<div><dd>${esc(l.value ?? '–')}</dd><dt>${esc(l.name)}<small>${esc(l.label)}</small></dt></div>`).join('')}</dl>`));
    out.push(foglio(live.seasonStats, ctx.piu?.avversari, n));
    return out.join('') || vuoto(year);
}
const vuoto = (year) => cap(`${year} stats`, 'The numbers come with the first games.', nota('Roster, depth chart, injuries and transactions are already up to date.'));

/* Il foglio ufficiale ESPN: le strisce delle categorie sono anche il selettore */
const numRank = (s) => +(String(s ?? '').match(/\d+/)?.[0] || 0) || null;
function foglio(categorie, avversari, n) {
    const pulisci = (v) => (v || []).map(c => { const visti = new Set(); return { ...c, stats: (c.stats || []).filter(s => { const k = `${s.label}|${s.value}|${s.rank}`; return !(/^ESPN Quarterback/.test(s.label) && parseFloat(s.value) > 100) && !/^(Team )?Games Played$/.test(s.label) && !visti.has(k) && visti.add(k); }).map(s => ({ ...s, r: numRank(s.rank) })) }; }).filter(c => c.stats.length);
    const lati = [['own', esc(n), pulisci(categorie)], ['opp', 'Opponents', pulisci(avversari)]].filter(l => l[2].length), quanti = lati.reduce((t, l) => t + l[2].reduce((k, c) => k + c.stats.length, 0), 0);
    if (!lati.length) return '';
    const pos = (r) => n1((Math.min(r, 32) - 1) / 31 * 100);
    const uno = ([k, , C], i) => { const su = Math.max(0, C.findIndex(c => c.key === 'passing')); return `
        <div class="st-foglio" data-lato-di="${k}"${i ? ' hidden' : ''}><div class="st-categorie" role="tablist" aria-label="Category"><p aria-hidden="true"><span>1st</span><span>32nd</span></p>${C.map((c, j) => `<button type="button" role="tab" data-foglio="${j}" aria-selected="${j === su}"><b>${esc(c.label)}</b><span>${c.stats.filter(s => s.r).map(s => `<i style="left:${pos(s.r)}%"></i>`).join('')}</span></button>`).join('')}</div>
        <div class="st-voci">${C.map((c, j) => `<ul data-foglio-di="${j}"${j === su ? '' : ' hidden'}>${c.stats.map(s => `<li><span>${esc(s.label)}</span><b>${esc(s.value)}</b><small>${esc(String(s.rank || '').replace(/^Tied-(\w+)$/, '$1 tied'))}</small></li>`).join('')}</ul>`).join('')}</div></div>`; };
    return cap('The full stat sheet', `All ${quanti} numbers ESPN keeps on the ${n}${lati.length > 1 ? ' and their opponents' : ''}. Pick a category.`, `${lati.map(uno).join('')}
        ${nota(`Each dot is one number at its place in the league. For the ${n} ESPN ranks from the most to the fewest, so for fumbles or penalties a low place is good news.${lati.length > 1 ? ' Opponents are what other teams did against them.' : ''}`)}`,
        lati.length > 1 ? pillole('lato', lati.map(l => [l[0], l[1]]), 'Team or opponents') : '');
}
const pillole = (attr, voci, aria) => `<div class="an-avg-toggle" role="group" aria-label="${aria}">${voci.map(([k, l], i) => `<button type="button" class="an-avg-pill${i ? '' : ' active'}" data-${attr}="${k}" aria-pressed="${!i}">${l}</button>`).join('')}</div>`;

/* ─── Offense ──────────────────────────────────────────────────────────── */

const RUOLO = { QB: 'st-qb', RB: 'st-rb', WR: 'st-wr', TE: 'st-te' };
const legendaRuoli = (r) => `<div class="fs-legenda">${r.map(x => `<span><i class="${RUOLO[x]}"></i>${x}</span>`).join('')}</div>`;

function offense(ctx, M) {
    if (!M.att.length) return vuoto(ctx.year);
    const r = (k) => trova(M.att, k), pt = r('ppg'), yd = r('ydsPerPlay'), n = nick(M.io), me = M.adv[M.io] || {}, out = [];
    out.push(cap('How good it is', pt && yd ? `${ord(pt.rank)} in points, ${ord(yd.rank)} in yards per play.` : `The ${n} offense against the other 31.`, righelli(M.att, M)));

    const loghi = (x, y, righe) => Object.entries(M.adv).map(([a, t]) => ({ x: t[x], y: t[y], me: a === M.io, logo: a, tt: { titolo: nick(a), righe: righe.map(([l, k, f]) => [l, t[k] == null ? '–' : f(t[k])]) } }));
    const passa = me.passRate ?? ctx.ctx?.team?.offense?.passRate;
    const stile = me.proe == null ? `How the ${n} choose to play.` : `The ${n} throw ${Math.abs(me.proe) < 1.5 ? 'about as much as expected' : me.proe > 0 ? 'more than expected' : 'less than expected'}${passa != null ? `: ${p0(passa)} of the plays are passes` : ''}.`;
    const due = coppia(
        figura('Big plays or steady gains', mappa(loghi('offEpaPerPlay', 'successRate', [['EPA per play', 'offEpaPerPlay', f2], ['Success rate', 'successRate', p1]]), { x: 'EPA per play', y: 'Success rate', fx: f2, fy: p0, angoli: ['Steady', 'Both', '', 'Big plays'] }), 'Success rate is how often a play gains what the down needs.'),
        figura('How they call the game', mappa(loghi('proe', 'playsPg', [['Passes over expected', 'proe', (v) => `${piu(v)}%`], ['Plays a game', 'playsPg', f1]]), { x: 'Passes over expected', y: 'Plays a game', fx: (v) => `${piu(v, f0)}%`, fy: f0, angoli: ['Fast, runs more', 'Fast, passes more', 'Slow, runs more', 'Slow, passes more'] }), 'Passes over expected takes score, down and distance into account.'));
    if (due) out.push(cap('How it plays', stile, due));
    out.push(palloni(ctx), minuti(ctx), ricevitori(ctx), altroInTactics(ctx, M));
    return out.join('');
}

const VISTE = [['ring', 'Share', 'Inner ring: passes against runs. Outer ring: one slice per player, by his share of the season’s targets or carries. A pass slice is filled up to his catch rate, and the bars outside are red zone touches with touchdowns on the tip.'],
    ['touch', 'Per game', 'Carries on the left, targets on the right, same scale. The bar under each name is his share of the offensive snaps.'],
    ['uso', 'Season totals', 'Bars are proportional to the team leader. On targets the brighter part is what he caught.']];
function palloni({ usage, tocchi }) {
    const viste = VISTE.filter(v => tocchi?.[v[0]]);
    if (!viste.length) return '';
    // quote sul totale della stagione, come le fette dell'anello: quelle nflverse contano solo le gare giocate e sommate superano il 100%
    const U = (usage || []).filter(p => (p.gp || 0) >= 1).map(p => ({ ...p, t: (p.tgtPerGame || 0) * p.gp, c: (p.carriesPerGame || 0) * p.gp })), T = U.reduce((s, p) => s + p.t, 0) || 1, C = U.reduce((s, p) => s + p.c, 0) || 1;
    for (const p of U) { p.targetShare = p.t / T; p.rushShare = p.c / C; }
    const ric = U.filter(p => ['WR', 'TE', 'RB'].includes(p.pos) && p.targetShare > .01).sort((a, b) => b.targetShare - a.targetShare);
    const primo = ric[0], tre = ric.slice(0, 3).reduce((s, p) => s + p.targetShare, 0), rb = ric.filter(p => p.pos === 'RB').reduce((s, p) => s + p.targetShare, 0), aria = [...ric].filter(p => p.targetShare >= .08 && p.airYardsShare != null).sort((a, b) => b.airYardsShare - a.airYardsShare)[0], corre = [...U].filter(p => p.rushShare).sort((a, b) => b.rushShare - a.rushShare)[0];
    return cap('Who gets the ball', `${primo ? `${primo.name} is the first target with ${p0(primo.targetShare)} of the passes` : ''}${primo && corre ? `; ${corre.name} takes ${p0(corre.rushShare)} of the carries` : ''}.`, `
        ${numeri([ric.length > 2 && [p0(tre), 'Targets to the top three', tre >= .58 ? 'concentrated' : 'spread out'], rb > .001 && [p0(rb), 'Targets to running backs'], aria && [p0(aria.airYardsShare), 'Of the team’s air yards', aria.name]])}
        ${viste.map(([k, , t], i) => `<div data-tocchi-di="${k}" class="st-tocchi${k === 'uso' ? ' ts-uso st-uso' : ''}"${i ? ' hidden' : ''}>${tocchi[k]}${nota(t)}</div>`).join('')}`,
        `<div class="an-avg-toggle" role="group" aria-label="View">${viste.map(([k, l], i) => `<button type="button" class="an-avg-pill${i ? '' : ' active'}" data-tocchi="${k}" aria-pressed="${!i}">${l}</button>`).join('')}</div>`);
}

/** Chi tocca piu' palloni di quanto stia in campo. */
function minuti({ usage }) {
    const v = (usage || []).filter(p => p.gp >= 1 && p.pos !== 'QB' && p.snapPct > .02).map(p => ({ ...p, tot: (p.tgtPerGame || 0) + (p.carriesPerGame || 0) })).filter(p => p.tot >= .5);
    if (v.length < 4) return '';
    const k = v.reduce((s, p) => s + p.tot, 0) / v.reduce((s, p) => s + p.snapPct, 0), gare = Math.max(...v.map(p => p.gp)), diff = v.filter(p => p.gp >= gare / 2).map(p => ({ p, d: p.tot - k * p.snapPct })).sort((a, b) => b.d - a.d), su = diff[0], giu = diff.at(-1);
    if (!su || su === giu) return '';
    const m = mappa(v.map(p => ({ x: p.snapPct, y: p.tot, nome: cognome(p.name), cls: RUOLO[p.pos], tt: { occhiello: p.pos, titolo: p.name, righe: [['Snaps', p0(p.snapPct)], ['Targets a game', f1(p.tgtPerGame || 0)], ['Carries a game', f1(p.carriesPerGame || 0)], ['Touches in a full game of snaps', f1(p.tot / p.snapPct)]] } })), { x: 'Share of snaps', y: 'Targets and carries a game', fx: p0, fy: f0, zero: 1, zeroY: 1, retta: k, alto: 440, largo: 900 });
    return cap('Playing time and touches', `When ${su.p.name} is on the field the ball finds him. ${giu.p.name} plays ${p0(giu.p.snapPct)} of the snaps and sees far less of it.`, `<div class="st-largo">${m}</div>${legendaRuoli([...new Set(v.map(p => p.pos))].filter(x => RUOLO[x]))}${nota('The dashed line is the team’s average pace. Above it, a player gets the ball more than his playing time suggests. Quarterbacks are left out.')}`);
}

const MR = [['targetShare', 'Target share', p1, 1], ['airYardsShare', 'Air yards share', p1, 1], ['tgtPerGame', 'Targets a game', f1, 1], ['wopr', 'WOPR', f2, 1], ['catchRate', 'Catch rate', p1, 1], ['ydsPerTgt', 'Yards per target', f1, 1], ['yacPerRec', 'Yards after catch', f1, 1], ['racr', 'RACR', f2, 1], ['recDropPct', 'Drops', p1, 0], ['epaPerGame', 'EPA a game', f2, 1]];
const caldo = (p) => (p == null ? '' : ` style="--q:${Math.round(p)}"`);
function ricevitori({ usage, leaguePool }) {
    const v = (usage || []).filter(p => ['WR', 'TE', 'RB'].includes(p.pos) && p.targetShare > .01 && p.gp >= 1).sort((a, b) => b.targetShare - a.targetShare);
    if (v.length < 2) return '';
    const pool = leaguePool?.length ? leaguePool : v, val = Object.fromEntries(MR.map(([k]) => [k, pool.map(p => p[k]).filter(x => x != null)]));
    const perc = (k, x, alto) => { const a = val[k]; if (x == null || !a.length) return null; const q = a.filter(y => y <= x).length / a.length * 100; return alto ? q : 100 - a.filter(y => y < x).length / a.length * 100; };
    const med = (k) => mediana(val[k]), gare = Math.max(...v.map(p => p.gp)), top = v.filter(p => p.epaPerGame != null && p.gp >= gare / 2).sort((a, b) => b.epaPerGame - a.epaPerGame)[0];
    const m = mappa(v.filter(p => p.wopr != null && p.epaPerGame != null).map(p => ({ x: p.wopr, y: p.epaPerGame, nome: cognome(p.name), cls: RUOLO[p.pos], r: 6 + Math.min(9, p.tgtPerGame || 0), tt: { occhiello: p.pos, titolo: p.name, righe: [['WOPR', f2(p.wopr)], ['EPA a game', f2(p.epaPerGame)], ['Targets a game', f1(p.tgtPerGame || 0)]] } })), { x: 'Role in the passing game (WOPR)', y: 'EPA a game', fx: f2, fy: f1, guida: { x: med('wopr'), y: med('epaPerGame') }, angoli: ['Small role, good value', 'Big role, good value', '', 'Big role, little value'], alto: 440, largo: 900 });
    return cap('How good the receivers are', top ? `${top.name} adds the most value: ${f1(top.epaPerGame)} EPA a game.` : 'Every receiver against the rest of the league.', `<div class="st-largo">${m}</div>${m ? legendaRuoli([...new Set(v.map(p => p.pos))]) : ''}
        <div class="fs-scorri"><table class="st-caldo"><thead><tr><th>Player</th>${MR.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${v.map(p => `<tr><th><small>${p.pos}</small>${esc(p.name)}</th>${MR.map(([k, l, f, alto]) => { const q = perc(k, p[k], alto); return `<td${caldo(q)}${q != null ? ttAttr({ occhiello: l, titolo: p.name, righe: [['Value', f(p[k])], ['Better than', `${Math.round(q)}% of receivers`]] }) : ''}>${p[k] == null ? '–' : f(p[k])}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        ${nota(`Dot size is targets a game; dashed lines are the NFL medians. In the table green beats most NFL receivers with at least four games, red trails them; shares there count only the games a player was in. WOPR blends target and air yards share (above 0.70 is a clear first option); RACR is yards gained per yard thrown in the air.`)}`);
}

const altroInTactics = (ctx, M) => `<p class="st-altrove">Formations, downs, field zones, how every drive ended and each type of penalty: <a href="#nfl-tactics/${M.io}/${ctx.year}">open Tactics ›</a></p>`;

/* ─── Defense ──────────────────────────────────────────────────────────── */

function defense(ctx, M) {
    if (!M.dif.length) return vuoto(ctx.year);
    const r = (k) => trova(M.dif, k), pa = r('papg'), tk = r('takeaways'), n = nick(M.io), pas = r('passYdsAllowedPg'), cor = r('rushYdsAllowedPg');
    const p = Object.entries(M.ts).map(([a, t]) => ({ a: canonAbbr(a), d: t.defense || {} }));
    const due = coppia(
        figura('Few points, many takeaways', mappa(p.map(({ a, d }) => ({ x: d.papg, y: d.takeaways, me: a === M.io, logo: a, tt: { titolo: nick(a), righe: [['Points allowed a game', d.papg == null ? '–' : f1(d.papg)], ['Takeaways', d.takeaways]] } })), { x: 'Fewer points allowed a game', y: 'Takeaways', fx: f0, fy: f0, contrarioX: 1, angoli: ['Lives on turnovers', 'Both', '', 'Solid, few turnovers'] })),
        figura('Against the pass and the run', mappa(Object.entries(M.adv).map(([a, t]) => ({ x: t.defPassEpaPerPlay == null ? null : -t.defPassEpaPerPlay, y: t.defRushEpaPerPlay == null ? null : -t.defRushEpaPerPlay, me: a === M.io, logo: a, tt: { titolo: nick(a), righe: [['EPA allowed per pass', t.defPassEpaPerPlay == null ? '–' : f2(t.defPassEpaPerPlay)], ['EPA allowed per run', t.defRushEpaPerPlay == null ? '–' : f2(t.defRushEpaPerPlay)]] } })), { x: 'Better against the pass', y: 'Better against the run', fx: (v) => f2(-v || 0), fy: (v) => f2(-v || 0), angoli: ['Stops the run', 'Stops both', '', 'Stops the pass'] }), 'Scales show EPA allowed per play: below zero is good for the defense.'));
    return cap('How good it is', pa && tk ? `${ord(pa.rank)} in points allowed, ${ord(tk.rank)} in takeaways.` : `The ${n} defense against the other 31.`, righelli(M.dif, M))
        + (due ? cap('How it stops people', pas && cor ? (Math.abs(pas.rank - cor.rank) < 5 ? `Much the same against the pass (${ord(pas.rank)} in yards) and the run (${ord(cor.rank)}).` : `Better against the ${pas.rank < cor.rank ? 'pass' : 'run'}: ${ord(Math.min(pas.rank, cor.rank))} in yards allowed, ${ord(Math.max(pas.rank, cor.rank))} against the ${pas.rank < cor.rank ? 'run' : 'pass'}.`) : 'Where they get their stops.', due) : '') + altroInTactics(ctx, M);
}

/* ─── Special teams ────────────────────────────────────────────────────── */

const DIST = [['1_19', 'Under 20'], ['20_29', '20–29'], ['30_39', '30–39'], ['40_49', '40–49'], ['50', '50 or more']];
function special(ctx, M) {
    if (!ctx.piu) return '<div class="loading-state"><div class="spinner"></div></div>';
    if (!M.spe.length) return cap('Special teams', 'These numbers are not available for this season.', '');
    const n = nick(M.io), fg = trova(M.spe, 'kicking.fieldGoalPct'), kr = trova(M.spe, 'returning.yardsPerKickReturn'), pt = trova(M.spe, 'punting.netAvgPuntYards'), v = [['field goals', fg], ['kick returns', kr], ['net punting', pt]].filter(x => x[1]).sort((a, b) => a[1].rank - b[1].rank);
    const q = ctx.piu.esp?.[M.io], calci = (t, l) => { const g = (k) => t?.[`kicking.${k}`] || 0, tot = g('fieldGoalAttempts'); return tot ? `<div><h3 class="sn-sotto">${l}: ${g('fieldGoalsMade')} of ${tot}</h3><ul class="st-calci">${DIST.map(([k, d]) => { const a = g(`fieldGoalAttempts${k}`), m = g(`fieldGoalsMade${k}`); return a ? `<li><span>${d}</span><i>${Array.from({ length: a }, (_, i) => `<b${i < m ? ' class="is-su"' : ''}></b>`).join('')}</i><strong>${m}/${a}</strong></li>` : ''; }).join('')}</ul></div>` : ''; };
    const mio = calci(q?.own, esc(n)), loro = calci(q?.opp, 'Opponents'), sb = (q?.own['kicking.fieldGoalAttempts'] || 0) - (q?.own['kicking.fieldGoalsMade'] || 0);
    const posti = v.map(([t, x]) => `${ord(x.rank)} in ${t}`), elenco = `${posti.slice(0, -1).join(', ')} and ${posti.at(-1)}.`;
    const frase = v.length < 2 ? '' : v.at(-1)[1].rank <= 10 ? `Good all round: ${elenco}` : v[0][1].rank > 22 ? `Weak all round: ${elenco}` : `Strongest in ${v[0][0]} (${ord(v[0][1].rank)}), weakest in ${v.at(-1)[0]} (${ord(v.at(-1)[1].rank)}).`;
    return cap('How good they are', v.length > 1 ? frase : `The ${n} special teams against the other 31.`, righelli(M.spe, M))
        + (mio || loro ? cap('Every field goal', sb ? `The ${n} have missed ${sb === 1 ? 'one' : sb}.` : `The ${n} have not missed one.`, `<div class="st-coppia">${mio}${loro}</div>${nota('One dot per attempt by distance in yards: full if it was good, empty if it was missed or blocked.')}`) : '');
}

/* ─── History ──────────────────────────────────────────────────────────── */

const SA = [['ppg', 'Points a game', f1], ['epa', 'EPA per play', f2, 'offEpaPerPlay'], ['succ', 'Success rate', p1, 'successRate'], ['totYdsPg', 'Yards a game', f0], ['ydsPerPlay', 'Yards per play', f1], ['passYdsPg', 'Passing yards', f0], ['rushYdsPg', 'Rushing yards', f0], ['rzPlaysPg', 'Red zone plays', f1], ['passTd', 'Passing TDs', f0], ['rushTd', 'Rushing TDs', f0], ['turnovers', 'Turnovers', f0], ['sacksAllowed', 'Sacks allowed', f0]];
const SD = [['papg', 'Points allowed', f1], ['totYdsAllowedPg', 'Yards allowed', f0], ['passYdsAllowedPg', 'Passing yards allowed', f0], ['rushYdsAllowedPg', 'Rushing yards allowed', f0], ['sacks', 'Sacks', f0], ['qbHits', 'Quarterback hits', f0], ['tacklesForLoss', 'Tackles for loss', f0], ['takeaways', 'Takeaways', f0], ['interceptions', 'Interceptions', f0], ['passDefended', 'Passes defended', f0]];

function scintilla(v) {
    const p = v.map((y, i) => [i, y]).filter(x => x[1] != null);
    if (p.length < 2) return '';
    const lo = Math.min(...p.map(x => x[1])), hi = Math.max(...p.map(x => x[1])), X = (i) => n1(4 + i / (v.length - 1) * 92), Y = (y) => n1(4 + (1 - (y - lo) / (hi - lo || 1)) * 20);
    return `<svg class="st-scintilla" viewBox="0 0 100 28" aria-hidden="true"><path d="M${p.map(x => `${X(x[0])} ${Y(x[1])}`).join('L')}"/><circle cx="${X(p.at(-1)[0])}" cy="${Y(p.at(-1)[1])}" r="3"/></svg>`;
}
function tabella(S, M, lato, year, piuRighe = []) {
    return `<div class="fs-scorri"><table class="st-caldo st-anni"><thead><tr><th>${lato === 'offense' ? 'Offense' : 'Defense'}</th>${S.map(s => `<th${s.year === +year ? ' class="is-on"' : ''}>${s.year}</th>`).join('')}<th>Trend</th></tr></thead><tbody>${[...M.map(([k, l, f, adv]) => ({ l, f, c: S.map(s => (adv ? { v: s.adv?.[adv], r: s.advRank?.[k] } : { v: s[lato]?.[k], r: s.ranks?.[lato]?.[k] })) })), ...piuRighe].map(({ l, f, c }) => {
        if (c.every(x => x.v == null)) return '';
        return `<tr><th>${l}</th>${c.map((x, i) => `<td${x.r != null ? caldo((32 - x.r) / 31 * 100) : ''}${x.v != null ? ttAttr({ occhiello: `${S[i].year} season`, titolo: `${l} ${f(x.v)}`, righe: x.r != null ? [['Rank', `${ord(x.r)} in the NFL`]] : [] }) : ''}>${x.v == null ? '–' : f(x.v)}</td>`).join('')}<td class="st-td-linea">${scintilla(c.map(x => x.v))}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}

function posti(S) {
    const N = stretto(), W = N ? 380 : 1100, H = N ? 330 : 400, L = N ? 42 : 44, R = N ? 58 : 90, T0 = 22, B = 30, X = (i) => L + i / (S.length - 1) * (W - L - R), Y = (r) => T0 + (r - 1) / 31 * (H - T0 - B);
    const serie = [['Offense', 'st-off', (s) => s.ranks?.offense?.ppg], ['Defense', 'st-def', (s) => s.ranks?.defense?.papg]];
    const fine = serie.map(([, , g]) => { for (let i = S.length - 1; i >= 0; i--) if (g(S[i]) != null) return Y(g(S[i])); return 0; });
    if (Math.abs(fine[0] - fine[1]) < 18) { const m = (fine[0] + fine[1]) / 2, d = fine[0] <= fine[1] ? -9 : 9; fine[0] = m + d; fine[1] = m - d; }
    return svg(W, H, `<rect x="${L}" y="${n1(Y(1))}" width="${W - L - R}" height="${n1(Y(10.5) - Y(1))}" class="st-zona"/>${[1, 10, 20, 32].map(r => `<path d="M${L} ${n1(Y(r))}H${W - R}" class="fs-filo"/><text x="${L - 8}" y="${n1(Y(r) + 4)}" text-anchor="end" class="fs-asse">${ord(r)}</text>`).join('')}
        ${S.map((s, i) => `<text x="${n1(X(i))}" y="${H - 6}" text-anchor="middle" class="fs-asse">${N ? `’${String(s.year).slice(2)}` : s.year}</text>`).join('')}
        ${serie.map(([, c, g]) => `<path d="M${S.map((s, i) => (g(s) == null ? null : `${n1(X(i))} ${n1(Y(g(s)))}`)).filter(Boolean).join('L')}" class="st-linea ${c}"/>`).join('')}
        ${serie.map(([l, c, g]) => S.map((s, i) => (g(s) == null ? '' : `<g ${ttAttr({ occhiello: `${s.year} season`, titolo: `${l} ${ord(g(s))}`, righe: [l === 'Offense' ? ['Points a game', f1(s.offense.ppg)] : ['Points allowed a game', f1(s.defense.papg)], ...(s.record ? [['Record', `${s.record.w}–${s.record.l}${s.record.t ? `–${s.record.t}` : ''}`]] : []), ...(s.qb ? [['Quarterback', s.qb]] : [])] })}><circle cx="${n1(X(i))}" cy="${n1(Y(g(s)))}" r="${N ? 11 : 14}" class="st-bollo ${c}"/><text x="${n1(X(i))}" y="${n1(Y(g(s)) + 4.5)}" text-anchor="middle" class="st-dentro">${g(s)}</text></g>`)).join('')).join('')}
        ${serie.map(([l, c], i) => `<text x="${W - R + (N ? 13 : 24)}" y="${n1(fine[i] + 5)}" class="fs-nome ${c}">${N ? l.slice(0, 3) + '.' : l}</text>`).join('')}`, 'League rank of offense and defense, season by season');
}

function history(ctx, M) {
    const S = ctx.statTrend || [], n = nick(M.io);
    if (S.length < 3) return cap('Over the years', 'Not enough seasons to compare yet.', '');
    const best = (k) => [...S].sort((a, b) => b[k] - a[k])[0], sigla = (s) => `’${String(s.year).slice(2)}`, ult = S.at(-1), sv = S.filter(s => s.adv?.passRate != null && s.adv?.offEpaPerPlay != null);
    const colpo = (p, i, v) => ({ ...p, cls: i === v.length - 1 ? 'st-ora' : 'st-ieri', r: i === v.length - 1 ? 9 : 6 });
    const rec = (s) => (s.record ? [['Record', `${s.record.w}–${s.record.l}${s.record.t ? `–${s.record.t}` : ''}`]] : []), qb = (s) => (s.qb ? [['Quarterback', s.qb]] : []);
    const due = coppia(
        figura('Offense and defense', mappa(S.map((s) => ({ x: s.offR, y: s.defR, nome: sigla(s), tt: { occhiello: `${s.year} season`, titolo: `Offense ${s.offR}, defense ${s.defR}`, righe: [...rec(s), ...qb(s)] } })).map(colpo), { x: 'Offense', y: 'Defense', fx: f0, fy: f0, pieno: 1, guida: { x: 50, y: 50 }, linea: 1, angoli: ['Defense first', 'Good at both', 'Struggling', 'Offense first'] }), 'The share of the league each season’s team was better than, in EPA per play.'),
        figura('Style and results', mappa(sv.map((s) => ({ x: s.adv.passRate, y: s.adv.offEpaPerPlay, nome: sigla(s), tt: { occhiello: `${s.year} season`, titolo: `${p0(s.adv.passRate)} passes`, righe: [['EPA per play', f2(s.adv.offEpaPerPlay)], ...(s.adv.proe != null ? [['Passes over expected', `${piu(s.adv.proe)}%`]] : []), ...qb(s)] } })).map(colpo), { x: 'Share of pass plays', y: 'EPA per play', fx: p0, fy: f2, linea: 1 }), 'Whether passing more has made the offense better.'));
    const mig = ult.offR - S.at(-2).offR, def = ult.defR - S.at(-2).defR, dir = (d) => (d > 8 ? 'better' : d < -8 ? 'worse' : 'about the same');
    return cap('Where they ranked', `Best offense in ${best('offR').year}, best defense in ${best('defR').year}.`, `${posti(S)}${nota('League rank in points scored and points allowed. The shaded band is the top ten.')}`)
        + (due ? cap('How the team changed', dir(mig) === dir(def) ? `Since ${S.at(-2).year} both sides are ${dir(mig)}.` : `Since ${S.at(-2).year} the offense is ${dir(mig)} and the defense is ${dir(def)}.`, `${due}${nota(`Seasons are joined in order; the filled dot is ${ult.year}.`)}`) : '')
        + cap('Season by season', `Every number since ${S[0].year}, colored by league rank.`, `${tabella(S, SA, 'offense', ctx.year, anniPiu(S, ctx.anni, M.io, 'off'))}${tabella(S, SD, 'defense', ctx.year, anniPiu(S, ctx.anni, M.io, 'def'))}${nota('Green is close to 1st in that season, red close to 32nd.')}`);
}

const MA = [['drivePoints', 'Points per drive', f2, 1], ['explosive', 'Explosive plays', p1, 1], ['redZoneTd', 'Red zone TD rate', p1, 1], ['sackRate', 'Sack rate', p1, 0], ['cpoe', 'Completions over expected', (v) => `${piu(v)}%`, 1], ['stuffed', 'Runs stuffed', p1, 0], ['penaltiesPg', 'Penalties a game', f1, 0]];
/** Le misure di Tactics accanto a quelle gia' in tabella: valore e posto fra le 32, anno per anno. */
function anniPiu(S, anni, io, lato) {
    return MA.map(([k, l, f, su]) => {
        const alto = lato === 'off' || k === 'penaltiesPg' ? su : !su, c = S.map(s => { const t = anni?.[s.year], v = t?.[io]?.[lato]?.[k]; return v == null ? {} : { v, r: Object.values(t).filter(x => x[lato]?.[k] != null && (alto ? x[lato][k] > v : x[lato][k] < v)).length + 1 }; });
        return { l: lato === 'def' && k !== 'penaltiesPg' && k !== 'sackRate' && k !== 'stuffed' ? `${l} allowed` : l, f, c };
    });
}

/* ─── Montaggio ────────────────────────────────────────────────────────── */

const DISEGNI = { overview, offense, defense, special, players: giocatoriHTML, history };

export function disegnaStatistiche(box, ctx) {
    if (!box) return;
    let M = misure(ctx);
    const mostra = () => {
        box.innerHTML = `<div class="st-pagina fs-pagina"><div class="st-parti" role="tablist" aria-label="Stats">${PARTI.map(([k, l]) => `<button type="button" role="tab" data-parte="${k}" aria-selected="${k === parte}">${l}</button>`).join('')}</div><div class="st-corpo">${DISEGNI[parte](ctx, M)}</div></div>`;
    };
    mostra();
    bindTooltipRicco(box);
    // le fonti in piu' si chiedono solo quando la linguetta e' aperta; `mio` scarta le risposte di un'altra squadra o di un altro anno
    const mio = box._ctx = ctx, vivo = () => box._ctx === mio;
    box._st = () => { mostra(); if (parte === 'players') legaGiocatori(box, ctx, vivo); if (parte === 'history' && !ctx.anni && ctx.statTrend?.length) { ctx.anni = {}; getTatticheAnni(ctx.statTrend.map(s => s.year)).then(a => { ctx.anni = a; if (vivo() && parte === 'history') mostra(); }); } };
    box._apri = () => {
        if (ctx.chiesto) return;
        ctx.chiesto = 1;
        if (parte === 'players' || parte === 'history') box._st();
        getStatPiu(ctx.abbr, ctx.year).catch(() => ({})).then(p => { ctx.piu = p; if (!vivo()) return; M = misure(ctx); if (parte !== 'players') mostra(); });
    };
    if (box.offsetParent) box._apri();
    if (box.dataset.stBound) return;
    box.dataset.stBound = '1';
    const accendi = (g, b, attr, cls) => g.forEach(x => { const on = x === b; x.setAttribute(attr, on); if (cls) x.classList.toggle(cls, on); });
    box.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.parte) { if (parte !== b.dataset.parte) { parte = b.dataset.parte; box._st(); box.querySelector(`[data-parte="${parte}"]`)?.focus({ preventScroll: true }); } return; }
        const { tocchi, foglio: fg, lato } = b.dataset;
        if (tocchi) { accendi(b.parentElement.querySelectorAll('button'), b, 'aria-pressed', 'active'); box.querySelectorAll('[data-tocchi-di]').forEach(p => { p.hidden = p.dataset.tocchiDi !== tocchi; }); }
        if (fg) { accendi(b.parentElement.querySelectorAll('button'), b, 'aria-selected'); b.closest('.st-foglio').querySelectorAll('[data-foglio-di]').forEach(p => { p.hidden = p.dataset.foglioDi !== fg; }); }
        if (lato) { accendi(b.parentElement.querySelectorAll('button'), b, 'aria-pressed', 'active'); box.querySelectorAll('[data-lato-di]').forEach(p => { p.hidden = p.dataset.latoDi !== lato; }); }
    });
    let largo = stretto();
    matchMedia('(max-width: 600px)').addEventListener?.('change', () => { if (stretto() !== largo) { largo = stretto(); box._st(); } });
}
