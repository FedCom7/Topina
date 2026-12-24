/**
 * Pagina giocatore NFL (#player): la testata nel colore della squadra col numero
 * di maglia dietro alla foto, la riga di scheda e le frasi che aprono i capitoli.
 * Solo HTML: dati, linguette e ascoltatori stanno in sections/player-page.js.
 * CSS `.gi-*` in main.css; testate e grafici sono quelli dell'NFL Hub.
 */
import { testa, nick, vesti, marchio } from './hub-nfl.js?v=2';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { esc } from '../data/player-search-core.js?v=633';

export { testa, nick, notizieHTML } from './hub-nfl.js?v=2';
export { vivo } from './squadra-nfl.js?v=2';
export const RUOLI = { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', K: 'Kicker', DEF: 'Defense' };
const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const uno = (n) => (+n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plurale = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;

/** Un capitolo senza riquadro: `pp-block` resta per gli ascoltatori che lo cercano. */
export const capitolo = (titolo, frase, corpo, { cls = '', comandi = '' } = {}) => `
    <section class="pm-block pp-block nh-cap${cls ? ` ${cls}` : ''}">${testa(titolo, frase, { comandi })}${corpo}</section>`;
/** La card di un grafico: la risposta in testa, sotto cosa si guarda. */
export const grafico = (titolo, sotto, corpo) => `
    <div class="nh-grafico"><header><div><h3>${esc(titolo)}</h3>${sotto ? `<p>${esc(sotto)}</p>` : ''}</div></header>${corpo}</div>`;

/* ─── La testata ───────────────────────────────────────────────────────── */

const numero = (n) => `<svg class="gi-numero" viewBox="0 0 300 240" aria-hidden="true"><mask id="gi-n" maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="240"><text x="150" y="212" text-anchor="middle" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round">${n}</text><text x="150" y="212" text-anchor="middle" fill="#000">${n}</text></mask><rect width="300" height="240" fill="currentColor" mask="url(#gi-n)"/></svg>`;
/** "Marvin Harrison Jr." → ["Marvin", "Harrison Jr."] */
function spezza(nome) {
    const p = String(nome || '').split(' '), k = p.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(p[p.length - 1]) ? 2 : 1;
    return [p.slice(0, -k).join(' '), p.slice(-k).join(' ')];
}
const voci = (v) => v.filter(([, x]) => x != null && x !== '').map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${x}</dd></div>`).join('');

/** `d`: {name, pos, abbr, maglia, stagione:{year, pts, gp, rank}, persona:[[voce, valore]], albo:[[voce, valore]], stato, anelli} */
export function heroGiocatore(d) {
    const [primo, cognome] = spezza(d.name), s = d.stagione, sq = d.abbr && getTeamIdentity(d.abbr);
    return `<header class="gi-hero tp-pieno" style="${vesti(d.abbr)}">${marchio(d.abbr)}
        <div class="gi-hero-in">
            <a class="gb-back" href="#" data-pp-back><span aria-hidden="true">←</span> Back</a>
            <div class="gi-chi">
                <p>${esc(RUOLI[d.pos] || d.pos || '')}${sq ? `, <a href="#nfl-team/${d.abbr}">${esc(sq.name)} ›</a>` : ''}</p>
                <h1><small>${esc(primo)}</small>${esc(cognome)}</h1>
                ${d.stato ? `<p class="gi-stato">${esc(d.stato)}</p>` : ''}
                <div class="sn-numeri">${s ? `<p class="sn-record"><b>${s.rank ? `${d.pos}${s.rank}` : uno(s.pts)}</b><span>${s.rank ? `${s.year}, by league points` : `league points, ${s.year}`}</span></p>
                    <dl>${voci([['Points', s.rank ? uno(s.pts) : null], ['Per game', s.gp ? uno(s.pts / s.gp) : null], ['Games', s.gp]])}</dl>` : ''}</div>
            </div>
            <div class="gi-foto">${d.maglia != null ? numero(d.maglia) : ''}<img class="pp-recap-photo" src="images/fallback-player.svg" alt="${esc(d.name)}"></div>
        </div>
    </header>
    <dl class="gi-scheda">${voci(d.persona)}</dl>
    ${d.albo.length ? `<p class="gi-albo">${d.albo.map(([t, x]) => `<span><b>${esc(t)}</b>${x ? ` ${esc(x)}` : ''}</span>`).join('')}</p>` : ''}`;
}

/* ─── Le frasi ─────────────────────────────────────────────────────────── */

const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
export const fraseCarriera = (m) => `${uno(m.media)} points a game over ${plurale(m.gp, 'game')}, with a high of ${uno(m.ceiling)}.`;
export function fraseAnnata(seasons) {
    const v = seasons.filter(s => s.totals?.pts != null), t = [...v].sort((a, b) => b.totals.pts - a.totals.pts)[0];
    return t ? `${t.year} was the best year: ${Math.round(t.totals.pts)} points.` : 'Points, season by season.';
}
export function fraseForma(seasons) {
    const s = [...seasons].filter(x => (x.weekly || []).filter(g => g.pts != null).length >= 4).sort((a, b) => b.year - a.year)[0];
    if (!s) return 'Game by game.';
    const p = [...s.weekly].filter(g => g.pts != null).sort((a, b) => a.week - b.week).map(g => g.pts), ult = media(p.slice(-4)), prima = p.length > 6 ? media(p.slice(0, -4)) : null;
    if (prima == null) return `${uno(media(p))} points a game in ${s.year}.`;
    return Math.abs(ult - prima) < 1.5 ? `Steady: ${uno(ult)} points a game in the last four, ${uno(prima)} before.` : `${ult > prima ? 'Heating up' : 'Cooling off'}: ${uno(ult)} points a game in the last four, ${uno(prima)} before.`;
}
export function fraseRanghi(seasons, pos) {
    const v = seasons.filter(s => s.totals?.posRank); if (!v.length) return 'Every season, every column.';
    const min = Math.min(...v.map(s => s.totals.posRank)), anni = v.filter(s => s.totals.posRank === min).map(s => s.year);
    return anni.length > 1 ? `${pos}${min} in ${anni.length} of ${plurale(v.length, 'season')}.` : `Career best: ${pos}${min}, in ${anni[0]}.`;
}
/** Il punto forte e il punto debole di una lista {label, pct}. */
export function frasePercentili(items) {
    const v = items.filter(i => i.pct != null).sort((a, b) => b.pct - a.pct), su = v[0], giu = v[v.length - 1];
    return su && giu && su !== giu ? `Strongest in ${su.label} (${ord(su.pct)} percentile), weakest in ${giu.label} (${ord(giu.pct)}).` : 'Against everyone at the position.';
}
export function frasePick(d, pos, quanti) {
    const n = d.pick ? `Pick ${d.pick}` : 'Drafted';
    return d.posRank && d.posCount ? `${n}, the ${d.posRank === 1 ? 'best' : `${ord(d.posRank)} best`} career among the ${d.posCount} ${pos}s of that draft.` : `${n}, one of ${plurale(quanti, pos)} taken that year.`;
}
export function fraseProiezione(rows) {
    const b = rows.filter(r => r.actual >= r.projected).length, d = media(rows.map(r => r.actual - r.projected));
    return `Beat the projection in ${b} of ${plurale(rows.length, 'season')}, ${uno(Math.abs(d))} points ${d >= 0 ? 'above' : 'below'} it on average.`;
}
export function frasePartitaMigliore(seasons) {
    const g = seasons.flatMap(s => (s.weekly || []).map(w => ({ ...w, year: s.year }))).filter(x => x.pts != null).sort((a, b) => b.pts - a.pts)[0];
    return g ? `Best game: ${uno(g.pts)} points${g.opponent ? ` ${g.isAway ? 'at' : 'against'} the ${nick(g.opponent)}` : ''}, week ${g.week} of ${g.year}.` : 'Every game, every season.';
}
