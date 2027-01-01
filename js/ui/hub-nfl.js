/**
 * NFL Hub (#players): i pezzi disegnati della home — testata di capitolo con la
 * frase che risponde, partita in evidenza, classifica playoff per seme, podio del
 * power ranking, foto dei giocatori e leader. Solo HTML e frasi: i dati e gli
 * ascoltatori stanno in sections/players-search.js. CSS `.nh-*` in main.css.
 */
import { coloriPartita, cascoNfl } from './gameday-scena.js?v=43';
import { NFL_TEAMS, getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { headshotUrl } from '../data/nfl-plays.js?v=580';
import { esc, teamLogoUrl } from '../data/player-search-core.js?v=635';
import { rivalita } from '../data/rivalita-nfl.js?v=1';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { playerImageService } from '../services/player-image-service.js?v=538';

/** Il nome corto: "San Francisco 49ers" → "49ers". */
export const nick = (abbr) => (getTeamIdentity(abbr)?.name || abbr).split(' ').pop();
const colore = (abbr) => NFL_TEAMS[abbr]?.color || '#3a3f47';
/** Le variabili di un pannello pieno (`.tp-pieno`) nel colore di una squadra NFL. */
export const vesti = (abbr) => `--team-color:${colore(abbr)}`;
const maschera = (abbr) => { const u = `url('images/filigrana/nfl/${abbr.toLowerCase()}.webp')`; return `-webkit-mask-image:${u};mask-image:${u}`; };
export const marchio = (abbr) => NFL_TEAMS[abbr] ? `<span class="pf-marchi"><i style="${maschera(abbr)}"></i></span>` : '';
const elenco = (v) => v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`;

/** Un numero a solo contorno: la maschera evita i tratti interni del carattere. */
let nPosto = 0;
export function posto(n) {
    const id = `nh-n${nPosto++}`, t = `x="22" y="43" text-anchor="middle"`;
    return `<svg class="sl-posto" viewBox="0 0 44 50" aria-hidden="true"><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="44" height="50"><text ${t} fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round">${n}</text><text ${t} fill="#000">${n}</text></mask><rect width="44" height="50" fill="currentColor" mask="url(#${id})"/></svg>`;
}

/** Testata di capitolo: titolo piccolo, frase grande, comandi a destra. */
export const testa = (titolo, frase, { id = '', comandi = '' } = {}) => `
    <header class="nh-testa">
        <div><h2${id ? ` id="${id}-titolo"` : ''}>${esc(titolo)}</h2><p class="cl-risposta"${id ? ` id="${id}-frase"` : ''}>${esc(frase)}</p></div>
        ${comandi}
    </header>`;

/* ─── La settimana ─────────────────────────────────────────────────────── */

const pct = (rec) => {
    const [w, l, t = 0] = String(rec || '').split('-').map(Number);
    const g = w + l + t;
    return g ? (w + t / 2) / g : 0;
};
const forza = (g) => pct(g.home.record) + pct(g.away.record);
const vere = (g) => NFL_TEAMS[g.home.abbr] && NFL_TEAMS[g.away.abbr];
const scarto = (g) => Math.abs((g.home.score ?? 0) - (g.away.score ?? 0));

/**
 * La partita in evidenza e la frase del capitolo. In diretta: la piu' in
 * equilibrio. Prima del kickoff: quella coi due record migliori. A giornata
 * finita: quella finita piu' vicina.
 */
export function partitaClou(games) {
    const tutte = (games || []).filter(vere);
    if (!tutte.length) return { g: null, frase: 'The matchups are not set yet.' };
    const vive = tutte.filter(g => g.state === 'in'), dopo = tutte.filter(g => g.state === 'pre');
    const vicine = (v) => [...v].sort((a, b) => scarto(a) - scarto(b) || forza(b) - forza(a))[0];
    if (vive.length) return { g: vicine(vive), frase: vive.length === 1 ? `The ${nick(vive[0].away.abbr)} and the ${nick(vive[0].home.abbr)} are playing right now.` : `${vive.length} games are on right now.` };
    if (dopo.length) {
        const g = [...dopo].sort((a, b) => forza(b) - forza(a) || String(a.date).localeCompare(String(b.date)))[0];
        return { g, frase: `${nick(g.away.abbr)} at ${nick(g.home.abbr)} is the one to watch.` };
    }
    const g = vicine(tutte), d = scarto(g);
    const [v, p] = (g.home.score ?? 0) >= (g.away.score ?? 0) ? [g.home, g.away] : [g.away, g.home];
    return { g, frase: !d ? `The ${nick(v.abbr)} and the ${nick(p.abbr)} could not be separated.`
        : `The ${nick(v.abbr)} beat the ${nick(p.abbr)} by ${d}${tutte.length > 1 ? ', the closest finish' : ''}.` };
}

/** Il logo che si legge su tutt'e due i temi: `500-dark` sul nero, `500` sul bianco.
 *  I Panthers hanno un file solo, con la testa nera: sul nero prendono un filo chiaro. */
export const logoNfl = (abbr) => NFL_TEAMS[abbr] ? `<img class="nfl-logo${abbr === 'CAR' ? ' nfl-logo--filo' : ''}" src="${logoScuro(abbr)}" style="--chiaro:url('${teamLogoUrl(abbr)}')" alt="">` : '';
/** Lo stesso dentro un disegno SVG: il tema accende uno dei due. */
export const logoSvg = (abbr, x, y, l) => [['scuro', logoScuro(abbr)], ['chiaro', teamLogoUrl(abbr)]].map(([k, u]) => `<image class="lc-logo-${k}" href="${u}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${l.toFixed(1)}" height="${l.toFixed(1)}"/>`).join('');
const logoScuro = (abbr) => teamLogoUrl(abbr).replace('/500/', '/500-dark/');

/** Il fondo di chi ha vinto. Una tinta quasi nera non si staccherebbe dalla meta' spenta: passa la
 *  seconda; se e' un argento, Dallas schiarisce il suo blu e i Raiders restano argento. */
function tintaVinta({ color, color2 }) {
    const rgb = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (c, q, con) => `color-mix(in srgb, ${c} ${q}%, ${con})`;
    if (rgb(color).reduce((s, n) => s + n) >= 105) return mix(color, 82, '#000');
    const due = rgb(color2);
    if (Math.max(...due) - Math.min(...due) > 30) return mix(color2, 72, '#000');
    return color === '#000000' ? mix(color2, 62, '#000') : mix(color, 76, '#fff');
}

/** Le partite della settimana, tutte uguali e in ordine d'orario: due meta' nei colori
 *  delle squadre, logo e record ai lati, ora o punteggio in mezzo. A partita finita resta
 *  acceso solo il colore di chi ha vinto; il bollino dice che e' una rivalita' storica. */
export const partiteHTML = (games, apri) => `<div class="nh-gare">${games.map(g => {
    const via = g.state !== 'pre' && g.home.score != null, d = via && g.completed ? g.away.score - g.home.score : 0;
    const [giorno, ora] = String(oraItaliana(g.date) || '').split(' · ');
    const lato = (t, l) => `<span class="nh-gara-sq nh-gara-sq--${l}">${NFL_TEAMS[t.abbr] ? `<img src="${logoScuro(t.abbr)}" alt="">` : ''}<b>${esc(t.abbr)}</b><small>${esc(t.record || '')}</small></span>`;
    const riv = rivalita(g.away.abbr, g.home.abbr), v = d ? NFL_TEAMS[(d > 0 ? g.away : g.home).abbr] : null;
    const acceso = v ? `;--v:${tintaVinta(v)}` : '';
    return `<a class="nh-gara${g.state === 'in' ? ' is-viva' : ''}${via && g.completed ? ' is-finita' : ''}${d ? ` vince-${d > 0 ? 'a' : 'h'}` : ''}" href="${esc(apri(g))}" style="${coloriPartita(g)}${acceso}" aria-label="${esc(`${g.away.name} at ${g.home.name}, ${via ? `${g.away.score}-${g.home.score}, ${g.status || ''}` : oraItaliana(g.date) || 'time to be announced'}${g.tv ? `, on ${g.tv}` : ''}`)}">
        ${riv ? '<em class="nh-gara-riv">Rivalry</em>' : ''}${lato(g.away, 'a')}<span class="nh-gara-ora">${via ? `<b><i>${g.away.score}</i><i>${g.home.score}</i></b><small>${esc(g.status || (g.completed ? 'Final' : 'Live'))}</small>`
        : `<b>${esc(ora || 'TBD')}</b><small>${esc(giorno || '')}</small><small>${esc(g.tv || '')}</small>`}</span>${lato(g.home, 'h')}</a>`;
}).join('')}</div>`;

/* ─── I disegni delle card: ogni soggetto il suo, come Tactics e Champions ── */

/** Una scritta a solo contorno, allineata a destra (l'MVP di Champions & awards). */
let nScritta = 0;
const scritta = (t, corpo, x = 412, y = 150) => {
    const id = `nh-s${nScritta++}`, a = `x="${x}" y="${y}" text-anchor="end" style="font-size:${corpo}px"`;
    return `<svg class="nh-dis nh-dis--scritta" viewBox="0 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><mask id="${id}" maskUnits="userSpaceOnUse" x="-80" y="-40" width="560" height="280"><text ${a} fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round">${t}</text><text ${a} fill="#000">${t}</text></mask><rect x="-80" y="-40" width="560" height="280" fill="currentColor" mask="url(#${id})"/></svg>`;
};
const gesso = (dentro) => `<svg class="nh-dis" viewBox="0 0 420 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="nh-schema">${dentro}</g></svg>`;
const X = (x, y, r = 7) => `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`;
/** Categoria → fondo e disegno: erba per le yard, zona di meta per i touchdown, lavagna blu per la difesa. */
const DISEGNI = {
    passingYards: ['erba', () => gesso(`<path stroke-dasharray="11 9" d="M150 176Q250 -40 398 78"/><path d="M382 72L399 79L395 61"/><circle cx="150" cy="176" r="8"/>`)],
    rushingYards: ['erba', () => gesso(`<path d="M120 160H190L216 104L252 142L292 66H402"/><path d="M392 57L403 66L392 75"/><path d="${X(212, 150)}${X(250, 96)}${X(300, 110)}${X(340, 36)}"/>`)],
    receivingYards: ['erba', () => gesso(`<path d="M190 184V92L262 36H402"/><path d="M392 27L403 36L392 45"/><circle cx="190" cy="184" r="8"/><path d="${X(226, 92)}${X(330, 66)}"/>`)],
    receptions: ['erba', () => gesso(`<circle cx="170" cy="60" r="8"/><path d="M179 60H300Q330 60 330 84T300 108H262"/><path d="M272 99L261 108L272 117"/><circle cx="170" cy="150" r="8"/><path d="M179 150H374V112"/><path d="M365 122L374 111L383 122"/><path d="${X(356, 60)}"/>`)],
    passingTouchdowns: ['meta', () => scritta('TD', 150, 285, 170)],
    rushingTouchdowns: ['meta', () => scritta('TD', 150, 285, 170)],
    sacks: ['lavagna', () => gesso(`<rect x="258" y="92" width="16" height="16"/><path d="${X(160, 40)}${X(150, 100)}${X(160, 160)}M174 48L244 86M166 100H244M174 152L244 114"/><path d="M234 74L245 87L228 88M234 91L245 100L234 109M228 112L245 113L234 126"/>`)],
    interceptions: ['lavagna', () => gesso(`<path stroke-dasharray="11 9" d="M130 168Q200 30 290 74"/><path d="${X(300, 80, 9)}M312 88Q380 120 330 176"/><path d="M328 160L329 178L346 170"/>`)],
    totalTackles: ['lavagna', () => gesso(`<circle cx="250" cy="100" r="9"/><circle cx="250" cy="100" r="30" stroke-dasharray="9 8"/><circle cx="250" cy="100" r="56" stroke-dasharray="9 8"/><path d="${X(196, 60)}${X(304, 52)}${X(196, 148)}${X(312, 140)}"/>`)],
    media: ['lavagna', () => gesso(`<path d="M90 172H410M130 172V120H168V172M190 172V84H228V172M250 172V104H288V172M310 172V40H348V172"/>`)],
    sopra: ['erba', () => gesso(`<path stroke-dasharray="11 9" d="M80 150H410"/><path d="M80 150L160 128L220 136L300 70L396 26"/><path d="M379 23L397 26L389 43"/>`)],
    sotto: ['argilla', () => gesso(`<path stroke-dasharray="11 9" d="M230 40H410"/><path d="M230 40L262 58L290 50L336 124L396 172"/><path d="M389 154L397 172L378 173"/>`)],
};
const fondo = (k) => { const [f, d] = DISEGNI[k] || DISEGNI.media; return { classe: `nh-carta nh-carta--${f}`, svg: d() }; };

/* ─── Le porte: Tactics, Honors, Analysis e, sotto, College, titolari e Draft ───────────────────────────────────── */

export const PORTE = `
    <div class="nh-porte">
        <a class="nh-porta nh-porta--campo" href="#nfl-tactics">
            <svg viewBox="-10 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
                <g class="nh-schema"><circle cx="240" cy="64" r="8"/><circle cx="240" cy="86" r="8"/><rect x="232" y="100" width="16" height="16"/><circle cx="240" cy="130" r="8"/><circle cx="240" cy="152" r="8"/><circle cx="206" cy="108" r="8"/><circle cx="240" cy="22" r="8"/><circle cx="228" cy="182" r="8"/>
                    <path d="M250 22H330L372 58M250 152H296L330 112H392M238 182H352"/><path d="M364 58H374V48M384 105L393 112L384 119M344 175L353 182L344 189"/>
                    <path d="M278 58L290 70M290 58L278 70M278 102L290 114M290 102L278 114M278 140L290 152M290 140L278 152M336 16L348 28M348 16L336 28"/></g>
            </svg>
            <b>Tactics</b>
            <span>How all 32 teams play, every snap since 2023, and two depth charts face to face.</span>
        </a>
        <a class="nh-porta nh-porta--oro" href="#nfl-honors">
            <svg viewBox="0 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><mask id="nh-mvp" maskUnits="userSpaceOnUse" x="0" y="0" width="420" height="200"><text x="412" y="150" text-anchor="end" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round">MVP</text><text x="412" y="150" text-anchor="end" fill="#000">MVP</text></mask><rect width="420" height="200" fill="currentColor" mask="url(#nh-mvp)"/></svg>
            <b>Champions &amp; awards</b>
            <span>Every Super Bowl champion and every end-of-season award, year by year.</span>
        </a>
        <a class="nh-porta nh-porta--analisi" href="#nfl-analysis">
            <svg viewBox="0 0 860 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><g class="nh-schema">
                <path d="M300 172H838" stroke-dasharray="11 9"/><path d="M330 172V120H364V172M402 172V92H436V172M474 172V134H508V172M546 172V70H580V172M618 172V98H652V172M690 172V48H724V172M762 172V28H796V172"/>
                <path d="M347 96L419 66L491 104L563 42L635 68L707 22L779 6"/><circle cx="347" cy="96" r="6"/><circle cx="419" cy="66" r="6"/><circle cx="491" cy="104" r="6"/><circle cx="563" cy="42" r="6"/><circle cx="635" cy="68" r="6"/><circle cx="707" cy="22" r="6"/></g></svg>
            <b>Analysis</b>
            <span>Who is strong, who is weak and why: ratings, strengths, form, luck and the road ahead for all 32 teams.</span>
        </a>
        <a class="nh-porta nh-porta--college" href="#nfl-college">
            <svg viewBox="0 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><g class="nh-schema"><path d="M214 18V182"/><path d="M214 24L396 52L214 80Z"/><path d="M214 106L396 134L214 162Z"/><path d="M232 27V77M232 109V159"/></g></svg>
            <b>College football</b>
            <span>The playoff, the big conferences and the players the NFL is watching.</span>
        </a>
        <a class="nh-porta nh-porta--rose" href="#nfl-rosters">
            <svg viewBox="0 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><g class="nh-schema"><path stroke-dasharray="11 9" d="M186 30H420"/><circle cx="310" cy="52" r="11"/><circle cx="242" cy="66" r="11"/><circle cx="276" cy="62" r="11"/><circle cx="344" cy="62" r="11"/><circle cx="378" cy="66" r="11"/><circle cx="204" cy="52" r="11"/><circle cx="408" cy="52" r="11"/><circle cx="226" cy="98" r="11"/><circle cx="310" cy="108" r="11"/><circle cx="310" cy="164" r="11"/><circle cx="392" cy="98" r="11"/></g></svg>
            <b>Starting lineups</b>
            <span>Every starter of all 32 teams, lined up on the field, injuries included.</span>
        </a>
        <a class="nh-porta nh-porta--draft" href="#nfl-draft">
            <svg viewBox="0 0 420 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><g class="nh-schema"><path d="M276 22Q310 42 344 22L376 34Q396 62 402 104L366 116L361 92V186H259V92L254 116L218 104Q224 62 244 34Z"/><text x="310" y="150" text-anchor="middle">1</text></g></svg>
            <b>NFL Draft</b>
            <span>The next draft order and prospects, live picks, and every class since 1980.</span>
        </a>
    </div>`;

/* ─── La corsa ai playoff, per seme ────────────────────────────────────── */

const DENTRO = new Set(['x', 'y', 'z', '*']);
const cod = (e) => (e.clincher || '').trim();
const rec = (e) => `${e.wins ?? 0}–${e.losses ?? 0}${e.ties ? `–${e.ties}` : ''}`;
/** Fino al 2019 i posti erano sei per conference, col riposo ai primi due. */
const posti = (year) => (year >= 2020 ? 7 : 6);
const riposi = (year) => (year >= 2020 ? 1 : 2);

/** "IN" / "OUT" quando e' deciso, altrimenti la stima FPI; mai 0% o 100% da stima. */
function chance(e, odds) {
    if (DENTRO.has(cod(e))) return 'In';
    const p = odds?.[e.abbr];
    return p == null ? '' : p >= 99.5 ? '>99%' : p < 0.5 ? '<1%' : `${Math.round(p)}%`;
}

export function frasePlayoff(confs, year, odds) {
    const tutte = confs.flatMap(c => c.entries), prime = tutte.filter(e => e.seed && e.seed <= riposi(year));
    const chi = elenco(prime.map(e => nick(e.abbr)));
    if (!prime.length) return 'The playoff picture is still forming.';
    if (!odds) return `The ${chi} earned the first-round byes.`;
    const aperti = posti(year) * 2 - tutte.filter(e => DENTRO.has(cod(e))).length;
    return `The ${chi} hold the byes. ${aperti > 0 ? `${aperti === 1 ? 'One spot is' : `${aperti} spots are`} still open.` : 'All the spots are taken.'}`;
}

const CODICI = { x: 'Clinched playoff', y: 'Clinched wild card', z: 'Clinched division', '*': 'Clinched division and homefield advantage', e: 'Eliminated from playoff contention' };

const vinte = (e) => { const g = (e.wins || 0) + (e.losses || 0) + (e.ties || 0); return g ? ((e.wins || 0) + (e.ties || 0) / 2) / g : 0; };
// il seed ESPN incorpora gia' i tiebreaker: dove c'e', comanda lui
const perSeme = (a, b) => (a.seed ?? 99) - (b.seed ?? 99) || vinte(b) - vinte(a);

function rigaClassifica(e, year, odds, ultima) {
    const c = cod(e), out = c === 'e', dentro = !out && e.seed && e.seed <= posti(year), p = odds?.[e.abbr];
    const tinta = DENTRO.has(c) ? 'is-in' : out ? 'is-out' : p >= 75 ? 'is-hi' : p >= 25 ? 'is-mid' : 'is-lo';
    const cls = ['ps-div-row', out ? 'ps-div-row--out' : dentro ? (e.seed <= 4 ? 'ps-div-row--winner' : 'ps-div-row--wc') : '', ultima ? 'ps-div-row--taglio' : ''].filter(Boolean).join(' ');
    return `<tr class="${cls}">
        <td class="ps-div-seed">${dentro ? e.seed : ''}</td>
        <td class="ps-div-team"><a href="#nfl-team/${esc(e.abbr)}" title="${esc(getTeamIdentity(e.abbr)?.name || e.abbr)}">${logoNfl(e.abbr)}<b>${esc(e.abbr)}</b></a>${CODICI[c] ? `<span class="ps-div-clinch${out ? ' ps-div-clinch--out' : ''}" title="${CODICI[c]}">${c}</span>` : ''}${dentro && e.seed <= riposi(year) ? '<span class="ps-div-bye" title="First-round bye">BYE</span>' : ''}</td>
        ${odds ? `<td class="ps-div-odds ${tinta}"${p != null ? ` title="${p.toFixed(1)}% to make the playoffs (ESPN FPI)"` : ''}>${out ? 'OUT' : esc((chance(e, odds) || '—').replace('In', 'IN'))}</td>` : ''}
        <td class="ps-div-rec">${rec(e)}</td><td class="ps-div-pct">${vinte(e).toFixed(3).replace(/^0/, '')}</td>
        <td class="ps-div-num ps-div-punti">${e.pf ?? '—'}</td><td class="ps-div-num ps-div-punti">${e.pa ?? '—'}</td>
        <td class="ps-div-num">${esc(e.diff ?? '—')}</td><td class="ps-div-num">${esc(e.streak === '-' && e.ties ? 'T' : e.streak ?? '—')}</td></tr>`;
}

/** Una conference: quattro riquadri di division (`vista` 'division') o una sola
 *  classifica per seme, con la riga dove finiscono i posti ('conference'). */
export function classificaHTML(entries, key, year, odds, vista) {
    const riquadro = (nome, v) => v.length ? `<div class="ps-div"><table class="ps-div-table">
        <thead><tr><th colspan="2" class="ps-div-name">${nome}</th>${odds ? '<th title="Chance of making the playoffs">Odds</th>' : ''}<th>W-L</th><th>Pct</th><th class="ps-div-punti" title="Points for">PF</th><th class="ps-div-punti" title="Points against">PA</th><th title="Point differential">Diff</th><th title="Current streak">Strk</th></tr></thead>
        <tbody>${v.map(e => rigaClassifica(e, year, odds, vista === 'conference' && e.seed === posti(year))).join('')}</tbody></table></div>` : '';
    const ordinate = [...entries].sort(perSeme);
    if (vista === 'conference') return riquadro(`${key} seeds`, ordinate);
    return `<div class="ps-div-grid">${['East', 'North', 'South', 'West'].map(d =>
        riquadro(`${key} ${d}`, ordinate.filter(e => NFL_TEAMS[e.abbr]?.division === `${key} ${d}`))).join('')}</div>`;
}

/** La legenda: a sei posti fino al 2019, a sette dopo. */
export const legendaClassifica = (year) => `<div class="ps-div-legend">
    <span><i class="ps-div-key ps-div-key--winner"></i>Division leader, seeds 1–4</span>
    <span><i class="ps-div-key ps-div-key--wc"></i>Wild card, seeds 5–${posti(year)}</span>
    <span><i class="ps-div-bye">BYE</i>First-round bye</span></div>`;

/* ─── Power ranking: le prime tre ──────────────────────────────────────── */

let nPodio = 0;
const METALLI = ['oro', 'argento', 'bronzo'];
export const podioHTML = (righe, valore, titolo) => {
    const k = nPodio++;
    return `<div class="nh-podio">${righe.slice(0, 3).map((r, i) => `
        <a class="nh-carta nh-carta--${METALLI[i]}" href="#nfl-team/${esc(r.abbr)}" title="${esc(titolo(r))}">${scritta(i + 1, 250, 250, 186)}
            <span class="nh-casco">${cascoNfl(r.abbr, `nh${k}${i}`, 'sinistra')}</span><b>${esc(nick(r.abbr))}</b><span>${esc(String(valore(r)))}</span></a>`).join('')}</div>`;
};

/* ─── I giocatori ──────────────────────────────────────────────────────── */

/** Il primo di una classifica. `soggetto` = chiave di DISEGNI, `chi` = la riga sotto il nome (HTML). */
export const fotoHTML = (p, che, valore, href, soggetto, chi = '') => { const c = fondo(soggetto); return `
    <a class="${c.classe} nh-foto" href="${href}">${c.svg}
        <img data-nh-foto data-nome="${esc(p.name)}" data-nfl="${esc(p.team || '')}" data-pos="${esc(p.pos || '')}" src="images/fallback-player.svg" alt="">
        <small>${esc(che)}</small><b>${esc(valore)}</b><strong>${esc(p.name)}${chi ? `<span class="lp-chi">${chi}</span>` : ''}</strong>
    </a>`; };

export function idrataFoto(box, year) {
    box.querySelectorAll('img[data-nh-foto]').forEach(async (i) => {
        const url = await playerImageService.getPlayerImageUrl(i.dataset.nome, i.dataset.nfl, i.dataset.pos, year).catch(() => null);
        if (url) { i.onerror = () => { i.onerror = null; i.src = 'images/fallback-player.svg'; }; i.src = url; }
    });
}

/** I volti dentro un grafico SVG. */
export function idrataVolti(box, year) {
    box.querySelectorAll('image[data-nome]').forEach(async (i) => {
        const url = await playerImageService.getPlayerImageUrl(i.dataset.nome, i.dataset.nfl, i.dataset.pos, year).catch(() => null);
        if (url) i.setAttribute('href', url);
    });
}

/* ─── I leader ─────────────────────────────────────────────────────────── */

export function fraseLeader(cats, chiusa = false) {
    const primati = {};
    for (const c of cats) (primati[c.rows[0].name] ??= []).push(c.label.replace(/TDs/, 'touchdowns').toLowerCase());
    const [chi, quali] = Object.entries(primati).sort((a, b) => b[1].length - a[1].length)[0];
    return `${chi} ${chiusa ? 'led' : 'leads'} the league in ${elenco(quali)}.`;
}

/** 4016 → "4,016"; i decimali restano come arrivano. */
const migliaia = (v) => /^\d{4,}$/.test(String(v ?? '')) ? (+v).toLocaleString('en-US') : String(v ?? '—');

export const leaderHTML = (cats) => `<div class="nh-leader">${cats.map(c => {
    const [p, ...altri] = c.rows, f = fondo(c.key);
    return `<article>
        <div class="${f.classe} nh-foto">${f.svg}
            ${p.id ? `<img src="${headshotUrl(p.id)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
            <small>${esc(c.label)}</small><b>${esc(migliaia(p.value))}</b><strong>${esc(p.name)}</strong></div>
        <ol start="2">${altri.map(r => `<li><span>${r.rank}</span><strong>${esc(r.name)}</strong>${r.team ? `<a href="#nfl-team/${esc(r.team)}">${esc(r.team)}</a>` : '<i></i>'}<b>${esc(migliaia(r.value))}</b></li>`).join('')}</ol>
    </article>`;
}).join('')}</div>`;

/* ─── Le notizie ───────────────────────────────────────────────────────── */

const fa = (iso) => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (!Number.isFinite(m)) return '';
    return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
export const notizieHTML = (news) => `<ul class="nh-notizie">${news.map(n => {
    const t = `<strong>${esc(n.headline)}</strong><span>${fa(n.published)}</span>`;
    return `<li>${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">${t}</a>` : t}</li>`;
}).join('')}</ul>`;
