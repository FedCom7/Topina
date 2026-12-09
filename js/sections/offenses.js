/**
 * Offenses (#offenses, sotto Players) — quali attacchi NFL portano punti nella
 * nostra lega, da quali ruoli, e chi ne ha i giocatori in rosa.
 *
 * I conti stanno in `js/data/attacchi-nfl.js`; qui la pagina. Fonti:
 *  - tabellini Sleeper (`getWeekStats`), SOLO giornate chiuse come in Trends
 *    e Depth Charts: una giornata a meta' abbasserebbe il "a partita" di chi
 *    ha gia' giocato;
 *  - chi ha chi: `roseDellaLega()` di leaders.js, la stessa fonte delle
 *    targhette di Players. A stagione chiusa e' la rosa di fine anno.
 *
 * Le due misure stanno in due linguaggi diversi apposta: i RUOLI sono colori
 * (barra impilata, palette validata di Depth Charts), le SQUADRE DI LEGA sono
 * loghi. Arancio di Capi e oro di Lasers sono vicini a due colori dei ruoli:
 * con due barre colorate affiancate si sarebbero letti come la stessa cosa.
 */

import { SEASONS_DESC, CURRENT_SEASON } from '../data.js?v=597';
import { TEAMS } from './team.js?v=876';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=2';
import { getWeekStats } from '../data/projections.js?v=637';
import { fmt, posBadge } from './analysis.js?v=926';
import { roseDellaLega } from './leaders.js?v=165';
import { finestraStagione } from './player-trends.js?v=21';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { canonAbbr } from '../data/nfl-schedule.js?v=557';
import { teamLogoUrl, esc } from '../data/player-search-core.js?v=624';
import { attacchiNfl, RUOLI_ATTACCO } from '../data/attacchi-nfl.js?v=1';

let initialized = false;
let anno = String(CURRENT_SEASON);
let ruolo = 'all';         // 'all' | QB | RB | WR | TE | K
let ordine = 'ppg';        // 'ppg' | 'free' (punti liberi a partita)
let stato = null;          // { anno, dati, inCorso, chiuseFino }
const aperti = new Set();  // attacchi col dettaglio aperto

const NOMI_RUOLO = { QB: 'Quarterbacks', RB: 'Running backs', WR: 'Wide receivers', TE: 'Tight ends', K: 'Kickers' };
const ROSE_VISIBILI = 6;

export function initOffenses() {
    if (initialized) return;
    initialized = true;
    renderPickRow();
    bindContent();
    load();
}

function renderPickRow() {
    const box = document.getElementById('of-pick-row');
    if (!box) return;
    if (!SEASONS_DESC.includes(anno)) anno = SEASONS_DESC[0];
    box.innerHTML = pickDropdownHTML('year', SEASONS_DESC.map(y => ({ value: y, label: y })), SEASONS_DESC.indexOf(anno));
    bindPickDropdown(box, (id, value) => {
        if (id !== 'year') return;
        anno = String(value);
        aperti.clear();
        renderPickRow();
        load();
    });
}

/* ============================================================
   DATI
   ============================================================ */

async function load() {
    const wrap = document.getElementById('offenses-content');
    if (!wrap) return;
    wrap.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading box scores...</p></div>`;
    const y = anno;
    const { fino } = await finestraStagione(y);
    const sett = Array.from({ length: fino }, (_, i) => i + 1);
    const [mappe, rose] = await Promise.all([
        Promise.all(sett.map(w => getWeekStats(y, w))),
        roseDellaLega(y).catch(() => () => null),
    ]);
    if (anno !== y) return;   // l'utente ha gia' cambiato anno
    // stesse sigle di nfl-teams.js (LA/LAR, WSH/WAS), o una squadra si spezza in due
    const settimane = sett.map((w, i) => [w, mappe[i]]).filter(([, m]) => m.size)
        .map(([w, m]) => [w, new Map([...m].map(([k, v]) => [k, { ...v, team: v.team ? canonAbbr(v.team) : v.team }]))]);
    if (!settimane.length) {
        wrap.innerHTML = `<p class="an-footnote">No completed weeks yet for ${esc(y)}.</p>`;
        return;
    }
    stato = {
        anno: y, dati: attacchiNfl(settimane, rose),
        inCorso: y === String(CURRENT_SEASON), chiuseFino: settimane.at(-1)[0],
    };
    render();
}

/* ============================================================
   FORMATI
   ============================================================ */

const pct = (v) => `${fmt(v * 100, 0)}%`;
const nomeCorto = (t) => (NFL_TEAMS[t]?.name || t).split(' ').slice(-1)[0];
const linkGiocatore = (p) => `#player/${stato.anno}/${encodeURIComponent(p.pos)}/${encodeURIComponent(p.name)}`;
// il cognome senza suffisso: "Kenneth Walker III" e' Walker, non III
const cognome = (nome) => {
    const p = String(nome || '').trim().split(/\s+/).filter(x => !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(x));
    return p.length ? p.at(-1) : nome;
};
const quandoRose = () => (stato.inCorso ? 'today' : `at the end of ${stato.anno}`);

/** Il valore che ordina e allunga la barra, secondo i due filtri. */
function valore(s) {
    if (ordine === 'free') return s.liberiPpg;
    return ruolo === 'all' ? s.ppg : s.ruoli[ruolo];
}

function logoLega(key, cls = 'of-lg') {
    const t = TEAMS[key];
    return t ? `<img class="${cls}" src="${t.logo}" alt="${esc(t.name)}" loading="lazy">` : '';
}

/* ============================================================
   CLASSIFICA DEGLI ATTACCHI
   ============================================================ */

function barra(s, max) {
    const ruoli = ruolo === 'all' ? RUOLI_ATTACCO : [ruolo];
    if (ordine === 'free') {
        const w = max > 0 ? s.liberiPpg / max * 100 : 0;
        return `<span class="of-stack" style="width:${w}%"><i class="of-seg of-seg--free" style="flex-grow:1"
            title="${fmt(s.liberiPpg, 1)} points a game from players on no roster"></i></span>`;
    }
    const tot = ruoli.reduce((a, r) => a + s.ruoli[r], 0);
    const w = max > 0 ? tot / max * 100 : 0;
    const seg = ruoli.filter(r => s.ruoli[r] > 0).map(r => {
        const i = RUOLI_ATTACCO.indexOf(r) + 1;
        return `<i class="of-seg du-c${i}" style="flex-grow:${s.ruoli[r].toFixed(3)}"
            title="${NOMI_RUOLO[r]}: ${fmt(s.ruoli[r], 1)} points a game (${pct(s.tot > 0 ? s.ruoli[r] * s.partite / s.tot : 0)})"></i>`;
    }).join('');
    return `<span class="of-stack" style="width:${w}%">${seg}</span>`;
}

function chipsProprietari(s) {
    const chips = s.proprietari.filter(p => p.quota >= 0.02).map(p => {
        const t = TEAMS[p.key];
        return `<span class="of-chip" title="${esc(t?.name || p.key)}: ${fmt(p.pts, 1)} points (${pct(p.quota)})">${logoLega(p.key)}${pct(p.quota)}</span>`;
    }).join('');
    const free = s.tot > 0 ? s.liberi / s.tot : 0;
    return `${chips}<span class="of-chip of-chip--free" title="On no roster ${quandoRose()}: ${fmt(s.liberi, 1)} points">Free ${pct(free)}</span>`;
}

function dettaglio(s) {
    const righe = s.giocatori.filter(p => p.pts > 0).map(p => {
        const t = p.owner ? TEAMS[p.owner] : null;
        const badge = t ? ` <span class="an-badge ld-team-badge" style="--team-color:${t.color}">${esc(t.name)}</span>` : '';
        return `<tr>
            <th scope="row"><a href="${linkGiocatore(p)}">${esc(p.name)}</a> ${posBadge(p.pos)}${badge}</th>
            <td>${p.g}</td><td><b>${fmt(p.pts, 1)}</b></td><td>${fmt(p.ppg, 1)}</td>
            <td>${pct(p.quota)}<span class="du-mini"><i style="width:${Math.min(100, p.quota * 250)}%"></i></span></td>
        </tr>`;
    }).join('');
    return `
    <div class="du-tbl-wrap">
        <table class="du-tbl of-tbl">
            <thead><tr><th>Player</th><th title="Games with this team">G</th><th>Pts</th><th>Pts/G</th><th title="Share of the offense's points">Share</th></tr></thead>
            <tbody>${righe}</tbody>
        </table>
    </div>
    <p class="of-det-note">${s.partite} games · ${fmt(s.tot, 1)} points in all · <a href="#nfl-team/${s.team}/${stato.anno}">${esc(NFL_TEAMS[s.team]?.name || s.team)} team page ›</a></p>`;
}

function rigaAttacco(s, i, max) {
    const t = NFL_TEAMS[s.team];
    const open = aperti.has(s.team);
    const v = valore(s);
    const unita = ordine === 'free' ? 'free /g' : '/g';
    return `
    <li class="of-row${open ? ' is-open' : ''}" style="--nfl:${t?.color || 'var(--border-subtle)'}">
        <button class="of-main" type="button" data-of-team="${s.team}" aria-expanded="${open}">
            <span class="of-rk">${i + 1}</span>
            <span class="of-team"><img class="of-logo" src="${teamLogoUrl(s.team)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
                <b>${s.team}</b><small>${esc(nomeCorto(s.team))}</small></span>
            <span class="of-bar">${barra(s, max)}</span>
            <span class="of-val">${fmt(v, 1)}<small> ${unita}</small></span>
            <span class="of-own">${chipsProprietari(s)}</span>
            <span class="of-chev" aria-hidden="true">›</span>
        </button>
        ${open ? `<div class="of-det">${dettaglio(s)}</div>` : ''}
    </li>`;
}

function classificaHTML() {
    const lista = [...stato.dati.squadre].sort((a, b) => valore(b) - valore(a));
    const max = Math.max(...lista.map(valore), 0);
    const legenda = ordine === 'free'
        ? `<span class="du-leg"><i class="du-sw of-seg--free"></i>Points from players on no roster</span>`
        : (ruolo === 'all' ? RUOLI_ATTACCO : [ruolo]).map(r =>
            `<span class="du-leg"><i class="du-sw du-c${RUOLI_ATTACCO.indexOf(r) + 1}"></i>${NOMI_RUOLO[r]}</span>`).join('');
    return `
    <section class="of-blk">
        <h2 class="du-blk-title">Fantasy points by NFL offense</h2>
        <p class="du-blk-sub">League scoring, per game played, weeks 1–${stato.chiuseFino}.
           The chips on the right say who has those players on a roster ${quandoRose()}. Click a team for its players.</p>
        <div class="du-legend">${legenda}</div>
        <ol class="of-list">${lista.map((s, i) => rigaAttacco(s, i, max)).join('')}</ol>
    </section>`;
}

/* ============================================================
   LE ROSE, PER ATTACCO
   ============================================================ */

function cardRosa(key) {
    const r = stato.dati.rose.get(key);
    const t = TEAMS[key];
    if (!r || !t) return '';
    const righe = r.attacchi.map((a, i) => {
        const nomi = a.giocatori.map(p =>
            `<a class="of-pl" href="${linkGiocatore(p)}">${esc(cognome(p.name))} ${posBadge(p.pos)}</a>`).join('');
        return `
        <li class="of-ro"${i >= ROSE_VISIBILI ? ' data-of-extra hidden' : ''}>
            <img class="of-logo" src="${teamLogoUrl(a.team)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
            <span class="of-ro-who">
                <span class="of-ro-team"><b>${a.team}</b><small>#${a.rankAttacco ?? '—'} offense</small>${a.stack ? '<span class="of-tag" title="The quarterback and at least one of his targets">QB stack</span>' : ''}</span>
                <span class="of-ro-pls">${nomi}</span>
            </span>
            <span class="of-ro-pts"><b>${fmt(a.pts, 1)}</b><small>${pct(a.quota)}</small></span>
        </li>`;
    }).join('');
    const resto = r.attacchi.length - ROSE_VISIBILI;
    return `
    <article class="of-rosa">
        <header class="of-rosa-head">${logoLega(key, 'of-rosa-logo')}
            <span><b>${esc(t.name)}</b><small>${r.squadreNfl} NFL offenses · top 3 = ${pct(r.top3)} of the roster's points</small></span>
        </header>
        <ul class="of-ros">${righe}</ul>
        ${resto > 0 ? `<button class="of-more" type="button" data-of-more aria-expanded="false"
            data-mostra="Show ${resto} more ${resto === 1 ? 'offense' : 'offenses'}">Show ${resto} more ${resto === 1 ? 'offense' : 'offenses'}</button>` : ''}
    </article>`;
}

function roseHTML() {
    const chiavi = Object.keys(TEAMS).filter(k => stato.dati.rose.has(k));
    if (!chiavi.length) return '';
    const stack = chiavi.flatMap(k => stato.dati.rose.get(k).stack.map(a => ({ k, a })));
    const frase = stack.length
        ? `${stack.length} QB ${stack.length === 1 ? 'stack' : 'stacks'} across the league: ${stack.map(({ k, a }) =>
            `${esc(TEAMS[k].name)} with ${a.team}`).join(', ')}.`
        : 'No roster has a quarterback together with one of his own targets.';
    return `
    <section class="of-blk">
        <h2 class="du-blk-title">Each roster, by offense</h2>
        <p class="du-blk-sub">Where the points of each roster's players come from ${quandoRose()} — every point those players
           scored ${stato.inCorso ? 'this season, grouped by their current NFL team' : 'that season, grouped by the last NFL team they played for'}. ${frase}</p>
        <div class="of-rose">${chiavi.map(cardRosa).join('')}</div>
    </section>`;
}

/* ============================================================
   PAGINA
   ============================================================ */

function render() {
    const wrap = document.getElementById('offenses-content');
    if (!wrap || !stato) return;
    const ruoli = [{ value: 'all', label: 'All positions' }, ...RUOLI_ATTACCO.map(r => ({ value: r, label: r }))];
    const ordini = [{ value: 'ppg', label: 'Points per game' }, { value: 'free', label: 'Free points per game' }];
    wrap.innerHTML = `
    <div class="tr-bar">
        <p class="du-lede">Which NFL offenses feed this league, from which positions — and who owns their players.
           Defenses are left out: they score on what they stop, not on what an offense does.</p>
        <div class="an-controls tr-controls">
            ${pickDropdownHTML('sort', ordini, ordini.findIndex(o => o.value === ordine))}
            ${ordine === 'free' ? '' : pickDropdownHTML('pos', ruoli, ruoli.findIndex(o => o.value === ruolo))}
        </div>
    </div>
    ${classificaHTML()}
    ${roseHTML()}
    <p class="an-footnote">How to read it. Points are the players' points in league scoring, from Sleeper box scores,
       counted only for completed weeks. A player who changed teams leaves his points with the team he scored them for.
       "Free" is the share scored by players on no Topina League roster ${quandoRose()} — the waiver wire's slice of that offense.
       The roster cards count every point a player scored, not just the weeks he was started or even rostered: what a team
       actually put in its lineup is in Analysis.</p>`;
    bindPickDropdown(wrap, (id, value) => {
        if (id === 'sort') ordine = value;
        else if (id === 'pos') ruolo = value;
        else return;
        render();
    });
}

function bindContent() {
    const wrap = document.getElementById('offenses-content');
    if (!wrap) return;
    wrap.addEventListener('click', (e) => {
        // le card delle rose: gli attacchi oltre i primi sei, a richiesta
        const piu = e.target.closest('[data-of-more]');
        if (piu) {
            const aperto = piu.getAttribute('aria-expanded') === 'true';
            piu.closest('.of-rosa').querySelectorAll('[data-of-extra]').forEach(li => { li.hidden = aperto; });
            piu.setAttribute('aria-expanded', String(!aperto));
            piu.textContent = aperto ? piu.dataset.mostra : 'Show fewer';
            return;
        }
        const b = e.target.closest('[data-of-team]');
        if (!b || !stato) return;
        const t = b.dataset.ofTeam;
        if (aperti.has(t)) aperti.delete(t); else aperti.add(t);
        const s = stato.dati.squadre.find(x => x.team === t);
        const li = b.closest('.of-row');
        const open = aperti.has(t);
        li.classList.toggle('is-open', open);
        b.setAttribute('aria-expanded', String(open));
        li.querySelector('.of-det')?.remove();
        if (open && s) li.insertAdjacentHTML('beforeend', `<div class="of-det">${dettaglio(s)}</div>`);
    });
}
