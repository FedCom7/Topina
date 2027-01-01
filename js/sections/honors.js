/**
 * Topina Honors: i premi di fine stagione, calcolati dai dati Firebase (js/data/honors.js).
 * L'MVP a tutta larghezza, quanti premi a squadra, gli altri sei due per riga, i cinque ruoli in lame.
 * Sotto ogni vincitore i finalisti, solo coi loro numeri.
 * Fino alla serata i vincitori restano nascosti: si vedono solo i candidati.
 */

import { CURRENT_SEASON, getSeasonConfig, fetchFantasyData } from '../data.js?v=601';
import { getHonorsBundle, honorsSeasons } from '../data/honors.js?v=731';
import { TEAM_PALETTE, TEAM_LOGOS } from '../data/team-config.js?v=539';
import { initPlayerModal } from '../components/player-modal.js?v=909';
import { mostraCerimonia } from '../ui/honors-avvio.js?v=55';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { preparaFoto, squadra, esc } from '../ui/regia-scene.js?v=41';

let initialized = false, giro = 0;
const RUOLI = ['qb', 'rb', 'wr', 'te', 'k'], ALTRI = ['opoy', 'oroy', 'dpoy', 'coach', 'cpoy', 'steal'];
let anno = String(CURRENT_SEASON), foto = new Map(), partite = new Map();

const n1 = (v) => v.toFixed(1);
const nome = (a, v) => (a.kind === 'coach' ? squadra(v.teamKey) : v.name);
const tinta = (v) => `--c:${TEAM_PALETTE[v.teamKey]?.identity || '#3a383f'}`;
const img = (a, v, cls = 'ho-foto') => `<img class="${cls}${a.kind === 'coach' || v.pos === 'DEF' ? ' is-logo' : ''}" src="${esc(a.kind === 'coach' ? TEAM_LOGOS[squadra(v.teamKey)] : foto.get(v.name) || 'images/fallback-player.svg')}" alt="" onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;
// ESPN rimpicciolisce le foto a richiesta: nei riquadri grandi ne serve una doppia
const grande = (html) => html.replace(/w=350(&amp;|&)h=254/, 'w=700$1h=508');
const sq = (v) => (v.teamKey ? `<span class="ho-sq"><img src="${TEAM_LOGOS[squadra(v.teamKey)]}" alt="">${esc(squadra(v.teamKey))}</span>` : '');
// un giocatore apre la sua scheda; una squadra no
const apre = (a, v) => (a.kind === 'coach' ? 'div' : 'button');
const dati = (a, v) => (a.kind === 'coach' ? '' : ` type="button" data-player-modal data-player-name="${esc(v.name)}" data-pos="${esc(v.pos)}" data-nfl="${esc(v.nfl)}" data-year="${anno}"`);

const secondi = (a) => a.finalists.filter(f => f !== a.winner).slice(0, 2);

/** Partite giocate da ognuno, sulle stesse settimane dei premi: il riposo e le gare
 *  saltate stanno nei dati a zero punti e senza statistiche. */
async function contaPartite(y) {
    const m = new Map(), d = await fetchFantasyData(y);
    for (let w = 1; w <= getSeasonConfig(y).regularSeasonWeeks; w++) for (const g of d.weeks[w]?.matchups || []) for (const t of [g.team1, g.team2]) for (const p of [...(t?.starters || []), ...(t?.bench || [])]) {
        if (parseFloat(p.fantasy_points) || Object.values(p.stats || {}).some(x => +x)) m.set(p.name, (m.get(p.name) || 0) + 1);
    }
    return m;
}
const gare = (v) => partite.get(v.name) || 0;
const media = (v) => (gare(v) ? +n1(v.total / gare(v)) : 0);
const ritmo = (v) => `${gare(v)} game${gare(v) === 1 ? '' : 's'}, ${n1(media(v))} per game`;

/** Le colonne di secondo e terzo: titolo e valore. */
const colonne = (a) => ({
    coach: [['Lineups', c => `${n1(c.efficiency)}%`], ...(a.winner.draftPts ? [['Draft', c => Math.round(c.draftPts)], ['Pickups', c => Math.round(c.waiverPts)]] : [])],
    cpoy: [['Jump', c => `${c.delta >= 0 ? '+' : ''}${n1(c.delta)}`], [String(anno - 1), c => n1(c.total - c.delta)], [String(anno), c => n1(c.total)]],
    steal: [['Points', c => n1(c.total)], ['Pick', c => c.pick], ['Per game', c => n1(media(c))]],
}[a.id] || [['Points', c => n1(c.total)], ['Games', gare], ['Per game', c => n1(media(c))]]);
const nome2 = (a, x) => (a.kind === 'coach' ? esc(nome(a, x)) : `<button class="ho-nome2"${dati(a, x)}>${esc(x.name)}</button>`);
const etichetta = (altri) => (altri.length === 1 ? 'Finalist' : 'Finalists');
function confHTML(a) {
    const altri = secondi(a), col = colonne(a);
    if (!altri.length) return '';
    return `<div class="ho-conf"><table><thead><tr><th scope="col">${etichetta(altri)}</th>${col.map(([t]) => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${altri.map((x) =>
        `<tr><th scope="row"><span class="ho-chi">${img(a, x, '')}<span>${nome2(a, x)}</span></span></th>${col.map(([, f]) => `<td>${f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const dietroHTML = (a, i) => `<div style="--i:${i}">${secondi(a).length ? `<small>${etichetta(secondi(a))}</small>` : ''}${secondi(a).map((x) => `<p>${nome2(a, x)}<em>${n1(x.total)}</em></p>`).join('')}</div>`;

// la sigla dietro, e quanto e' larga in em
const ECO = { mvp: ['MVP'], opoy: ['OPOY', 3.3], oroy: ['OROY', 3.32], dpoy: ['DPOY', 3.28], coach: ['COTY', 3.18], cpoy: ['CPOY', 3.26], steal: ['STEAL', 3.62] };
/** Il numero che ha deciso il premio, e gli altri del vincitore. */
const numeri = (a, v) => ({
    coach: () => [`${n1(v.efficiency)}% lineup efficiency`, v.draftPts ? `${Math.round(v.draftPts)} points from the draft, ${Math.round(v.waiverPts)} from pickups` : ''],
    cpoy: () => [`${v.delta >= 0 ? '+' : ''}${n1(v.delta)} points`, `${n1(v.total - v.delta)} in ${anno - 1}, ${n1(v.total)} in ${anno}`],
    steal: () => [`${n1(v.total)} points`, `Pick ${v.pick}, ${n1(media(v))} per game`],
}[a.id] || (() => [`${n1(v.total)} points`, ritmo(v)]))();
function grandeHTML(a) {
    const v = a.winner, t = apre(a, v), [num, poi] = numeri(a, v), [sigla, k] = ECO[a.id];
    return `<article class="ho-cassa"><${t} class="ho-mvp${k ? ' ho-due' : ''}" style="${tinta(v)};--k:${k || 1}"${dati(a, v)}>
        <span class="ho-mvp-eco" aria-hidden="true">${sigla}</span>${grande(img(a, v))}
        <span class="ho-mvp-testo"><span class="ho-premio">${esc(a.name)}</span><span class="ho-mvp-nome">${esc(nome(a, v))}</span>
            <span class="ho-mvp-num">${num}</span>${poi ? `<span class="ho-mvp-poi">${esc(poi)}</span>` : ''}${a.kind === 'coach' ? '' : sq(v)}</span></${t}>${confHTML(a)}</article>`;
}

const capo = (titolo, riga) => `<header class="ho-capo"><h2 class="ho-h">${titolo}</h2><p>${esc(riga)}</p></header>`;
/** Chi ha vinto piu' premi, anche a pari merito. */
function primato(premi) {
    const n = (k) => premi.filter(a => a.winner.teamKey === k).length, chiavi = Object.keys(TEAM_PALETTE), max = Math.max(...chiavi.map(n));
    const primi = chiavi.filter(k => n(k) === max).map(squadra);
    return primi.length === 1 ? `${primi[0]} won the most: ${max} of ${premi.length}.` : `${primi.slice(0, -1).join(', ')} and ${primi.at(-1)} share the lead: ${max} each, of ${premi.length}.`;
}

function contoHTML(premi) {
    const righe = Object.keys(TEAM_PALETTE).map(k => ({ k, n: premi.filter(a => a.winner?.teamKey === k).length })).sort((a, b) => b.n - a.n);
    return `<ol class="ho-conto" aria-label="Awards by team">${righe.map(r => `<li class="${r.n ? '' : 'is-zero'}"><img src="${TEAM_LOGOS[squadra(r.k)]}" alt=""><b>${r.n}</b><span>${esc(squadra(r.k))}</span></li>`).join('')}</ol>`;
}

const lamaHTML = (a, i) => `<button class="ho-lama" style="${tinta(a.winner)};--i:${i}" aria-label="${esc(`${a.name}: ${a.winner.name}, ${n1(a.winner.total)} points, ${squadra(a.winner.teamKey)}`)}"${dati(a, a.winner)}>
    <span class="ho-ruolo">${a.id.toUpperCase()}</span>${img(a, a.winner)}
    <span class="ho-lama-testo"><b>${esc(a.winner.name)}</b><em>${n1(a.winner.total)}</em>${sq(a.winner)}</span></button>`;

const candidatiHTML = (a) => `<article><h3>${esc(a.name)}</h3>${[...a.finalists].sort((x, y) => nome(a, x).localeCompare(nome(a, y))).map(f => `<p>${img(a, f, '')}${esc(nome(a, f))}</p>`).join('')}</article>`;

export function initHonors() {
    if (initialized) return;
    initialized = true;
    initPlayerModal(); // i nomi e i riquadri aprono la scheda giocatore
    document.getElementById('hn-ceremony').addEventListener('click', () => mostraCerimonia(anno));
    renderYearSelector();
    loadYear();
}

function renderYearSelector() {
    const container = document.getElementById('hn-year-selector');
    const anni = honorsSeasons();
    // `bindPickDropdown` aggancia i listener agli elementi, non al contenitore:
    // riscrivendo l'HTML vanno riagganciati, come fanno Draft e Game Center.
    container.innerHTML = pickDropdownHTML('year', anni.map(y => ({ value: y, label: y })), anni.indexOf(anno));
    bindPickDropdown(container, (_id, value) => {
        // prima l'anno, poi il ridisegno, o la capsula si riscrive con quello vecchio
        anno = String(value);
        renderYearSelector();
        loadYear();
    });
}

async function loadYear() {
    const mio = ++giro, wrap = document.getElementById('honors-content'), tasto = document.getElementById('hn-ceremony');
    tasto.hidden = true;
    wrap.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading ${anno} Honors...</p></div>`;

    const bundle = await getHonorsBundle(anno).catch(() => null);
    if (mio !== giro) return; // nel frattempo e' stato scelto un altro anno
    if (!bundle) {
        wrap.innerHTML = `<div class="empty-state"><p class="empty-state-text">No data for the ${anno} season</p></div>`;
        return;
    }
    if (!bundle.rsComplete) {
        wrap.innerHTML = `
            <div class="honors-teaser">
                <h2 class="honors-teaser-title">The race for the awards is still open</h2>
                <p class="honors-teaser-text">Topina Honors are given out once the regular season ends, and are revealed on Honors night, the Wednesday before the Super Bowl.</p>
            </div>`;
        return;
    }

    const premi = bundle.awards.filter(a => a.winner), per = (id) => premi.find(a => a.id === id);
    const inPagina = premi.filter(a => a.kind !== 'coach').flatMap(a => (bundle.revealed ? [a.winner, ...secondi(a)] : a.finalists));
    const [f, pg] = await Promise.all([preparaFoto(inPagina, anno), contaPartite(anno)]);
    if (mio !== giro) return;
    foto = f; partite = pg;

    if (!bundle.revealed) {
        wrap.innerHTML = `<p class="ho-attesa">The winners are revealed on Honors night, the Wednesday before the Super Bowl. These are the candidates.</p><div class="ho-cand">${premi.map(candidatiHTML).join('')}</div>`;
        return;
    }

    const ruoli = RUOLI.map(per).filter(Boolean);
    tasto.hidden = false;
    wrap.innerHTML = `${grandeHTML(per('mvp'))}
        ${capo('Awards by team', primato(premi))}${contoHTML(premi)}
        ${capo('Season awards', `Weeks 1 to ${getSeasonConfig(anno).regularSeasonWeeks}. Only games played while on a Topina roster count.`)}<div class="ho-premi">${ALTRI.map(per).filter(Boolean).map(grandeHTML).join('')}</div>
        ${capo('Best at every position', 'The most points at each position in the regular season.')}<div class="ho-ruoli"><div class="ho-lame">${ruoli.map(lamaHTML).join('')}</div><div class="ho-dietro">${ruoli.map(dietroHTML).join('')}</div></div>`;
}
