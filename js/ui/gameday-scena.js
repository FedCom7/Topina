/**
 * Game Day (#nfl-games): la testata della partita — le due meta' nei colori delle
 * squadre, i caschi, il punteggio — e le card dei protagonisti. Solo HTML e piccoli
 * ritocchi sul posto; dati e giri di aggiornamento stanno in sections/nfl-games.js.
 * CSS `.gd-*` in main.css.
 */
import { cascoSVG } from './casco-svg.js?v=19';
import { vicini, tinteDue } from './field-strip.js?v=196';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { headshotUrl } from '../data/nfl-plays.js?v=579';
import { normName } from '../data/espn-boxscore.js?v=583';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* I caschi di casa 2026: calotta e griglia. `logo: null` = casco senza logo. */
const BIANCO = '#f3f4f5', NERO = '#15161a', ARGENTO = '#aeb4ba', GRIGIO = '#8d949c';
const CASCHI = {
    ARI: [BIANCO, GRIGIO], ATL: [NERO, NERO], BAL: [NERO, NERO], BUF: [BIANCO, BIANCO],
    CAR: [ARGENTO, NERO], CHI: ['#0b162a', '#0b162a'], CIN: ['#fb4f14', NERO], CLE: ['#ff3c00', '#4a2a12', null],
    DAL: [ARGENTO, GRIGIO], DEN: ['#0a2343', '#0a2343'], DET: [ARGENTO, '#0076b6'], GB: ['#ffb612', '#203731'],
    HOU: ['#03202f', '#03202f'], IND: [BIANCO, GRIGIO], JAX: [NERO, NERO], KC: ['#e31837', BIANCO],
    LAR: ['#003594', '#003594'], LAC: [BIANCO, '#ffc20e'], LV: [ARGENTO, GRIGIO], MIA: [BIANCO, BIANCO],
    MIN: ['#4f2683', NERO], NE: [ARGENTO, '#c60c30'], NO: ['#d3bc8d', NERO], NYG: ['#0b2265', GRIGIO],
    NYJ: ['#115740', NERO], PHI: ['#004c54', NERO], PIT: [NERO, NERO], SEA: ['#002244', '#002244'],
    SF: ['#b3995d', GRIGIO], TB: ['#4c4743', NERO], TEN: [BIANCO, '#d50a0a'], WAS: ['#5a1414', '#ffb612'],
};
/* Il logo del casco di destra e' quello di sinistra specchiato, cosi' com'e': i
   ritocchi (lettere ridisegnate dentro un logo girato) sono stati scartati
   dall'utente. Chi ha LETTERE da leggere resta dritto da tutti e due i lati. I
   loghi ESPN guardano a destra; gli Eagles al contrario, e si specchiano a sinistra. */
const CON_LETTERE = new Set(['CIN', 'GB', 'KC', 'LAR', 'LV', 'NYG', 'NYJ', 'PIT', 'SF', 'TEN', 'WAS']);
const specchia = (abbr) => (CON_LETTERE.has(abbr) ? '' : abbr === 'PHI' ? 'destra' : 'sinistra');
/** Anche la filigrana dietro. */
const girata = (abbr, lato) => (specchia(abbr) === (lato === 'h' ? 'sinistra' : 'destra') ? 'scale:-1 1;' : '');
function casco(abbr, lato, verso) {
    const [shell, mask, logo] = CASCHI[abbr] || [GRIGIO, NERO, null];   // squadra ancora da decidere: casco vuoto
    return cascoSVG({ shell, mask, scala: .82, specchia: specchia(abbr), logo: logo === null ? '' : `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500-dark/${abbr.toLowerCase()}.png&amp;w=200&amp;h=200` }, `gd-${lato}`, verso);
}

/** Il casco di una squadra NFL fuori da Game Day (podio dell'NFL Hub): `id` unico nella pagina. */
export const cascoNfl = (abbr, id, verso) => casco(abbr, id, verso);

/** Lo sfondo di ogni meta': il primo colore, e se le due si somigliano una prende l'altro. */
function sfondi(g) {
    const t = (x) => NFL_TEAMS[x.abbr] || { color: '#444444', color2: '#888888' };
    const h = t(g.home), a = t(g.away);
    if (!vicini(a.color, h.color)) return [a.color, h.color];
    if (!vicini(a.color2, h.color)) return [a.color2, h.color];
    return [a.color, h.color2];
}

/** Variabili dei colori da mettere sulla partita: sfondi e tinte leggibili. */
export function coloriPartita(g) {
    const [a, h] = sfondi(g), t = (x) => NFL_TEAMS[x.abbr] || {}, due = tinteDue(t(g.home), t(g.away));
    return `--a:${a};--h:${h};--ca:${due.osp};--ch:${due.casa}`;
}

const ord = (n) => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;
const PALLA = '<svg viewBox="-12 -8 24 16" aria-hidden="true"><path d="M-11 0Q0 -12 11 0Q0 12 -11 0Z" fill="#fff"/><path d="M-4 0H4M-2.6 -1.8V1.8M0 -1.8V1.8M2.6 -1.8V1.8" stroke="#23262b" stroke-width="1.2"/></svg>';

function manca(date) {
    const s = Math.floor((Date.parse(date) - Date.now()) / 1000);
    if (!Number.isFinite(s) || s <= 0) return 'Kickoff';
    const due = (n) => String(n).padStart(2, '0'), g = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return g ? `${g}d ${due(h)}h ${due(m)}m` : `${due(h)}:${due(m)}:${due(s % 60)}`;
}

/** Il centro: conto alla rovescia, quarto e situazione, o Final. */
function centro(g, s) {
    if (g.state === 'pre') return `<b class="gd-conta" data-kick="${esc(g.date)}">${manca(g.date)}</b><span>${esc(oraItaliana(g.date) || '')}</span>${g.tv ? `<span>${esc(g.tv)}</span>` : ''}`;
    if (g.state === 'post' && !s.rivista) return `<b>${/OT/.test(g.status) ? 'Final/OT' : 'Final'}</b>`;
    const pausa = !s.rivista && /half/i.test(g.status || '');
    const q = s.periodo > 4 ? 'OT' : s.periodo ? ord(s.periodo) : '';
    const dd = s.down >= 1 && s.down <= 4 ? `${ord(s.down)} & ${s.distance ?? 10}` : '';
    const dove = dd && s.toEZ != null && s.possesso ? `${s.toEZ <= 50 ? s[s.possesso === 'home' ? 'away' : 'home'].abbr : s[s.possesso].abbr} ${s.toEZ <= 50 ? s.toEZ : 100 - s.toEZ}` : '';
    return pausa ? '<b>Halftime</b>' : `<b>${esc(q)} ${esc(s.orologio || g.status || '')}</b>${dd ? `<span class="gd-dd">${dd}</span><span>${esc(dove)}</span>` : ''}`;
}
const sotto = (t, s, lato, g) => g.state !== 'in' ? esc(t.record || '')
    : `${Number.isFinite(t.timeouts) ? `<i class="gd-to" aria-label="${t.timeouts} timeouts left">${[0, 1, 2].map(i => `<u${i < t.timeouts ? '' : ' class="is-off"'}></u>`).join('')}</i>` : ''}${s.possesso === lato ? PALLA : ''}`;
const punti = (t) => t.score ?? 0;

/** I pezzi che cambiano durante la partita, ognuno col suo `data-gd`. */
const pezzi = (g, s) => ({ mid: centro(g, s), sa: sotto(g.away, s, 'away', g), sh: sotto(g.home, s, 'home', g), pa: String(punti(s.away)), ph: String(punti(s.home)) });
function classi(g, s) {
    const d = s.rivista ? 0 : punti(g.away) - punti(g.home), rossa = g.state === 'in' && s.possesso && s.toEZ != null && s.toEZ <= 20;
    return `gd-hero is-${g.state}${g.state === 'post' && d ? ` vince-${d > 0 ? 'a' : 'h'}` : ''}${g.state === 'in' && s.possesso ? ` palla-${s.possesso === 'away' ? 'a' : 'h'}` : ''}${rossa ? ' is-redzone' : ''}`;
}

export function heroHTML(g, s) {
    const p = pezzi(g, s), segno = (t, l) => { const u = `url('images/filigrana/nfl/${t.abbr.toLowerCase()}.webp')`; return `<i style="${girata(t.abbr, l)}-webkit-mask-image:${u};mask-image:${u}"></i>`; };
    const lato = (t, l, verso) => `<div class="gd-sq gd-sq--${l}"><div class="gd-casco">${casco(t.abbr, l, verso)}</div><h2>${esc(t.name)}</h2><p data-gd="s${l}">${p[`s${l}`]}</p></div>`;
    const cifra = (l) => g.state === 'pre' ? '' : `<strong class="gd-punti gd-punti--${l}" data-gd="p${l}" data-conta="${p[`p${l}`]}">${p[`p${l}`]}</strong>`;
    return `<section class="${classi(g, s)}" aria-label="${esc(g.away.name)} at ${esc(g.home.name)}">
        <div class="gd-meta gd-meta--h">${segno(g.home, 'h')}</div><div class="gd-meta gd-meta--a">${segno(g.away, 'a')}</div>
        ${lato(g.away, 'a', 'destra')}${cifra('a')}<div class="gd-mid" data-gd="mid">${p.mid}</div>${cifra('h')}${lato(g.home, 'h', 'sinistra')}
    </section>`;
}

/* ─── La settimana da giocare: una lama per partita ────────────────────── */

const roma = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', ...o }).format(d);
const PER_FILA = 4;

/**
 * Tutte le sfide di una giornata ancora da giocare, in ordine d'orario: una fila
 * per fascia di kickoff (al massimo quattro lame), chi e' in trasferta a
 * sinistra, chi e' in casa a destra. Toccandone una si apre la partita.
 */
export function settimanaHTML(games) {
    const fasce = [];
    for (const g of games) {
        const u = fasce[fasce.length - 1];
        if (u && u[0].date === g.date) u.push(g); else fasce.push([g]);
    }
    const file = fasce.flatMap(f => {
        const n = Math.ceil(f.length / PER_FILA), base = Math.floor(f.length / n), piu = f.length % n;
        let da = 0;
        return Array.from({ length: n }, (_, i) => f.slice(da, da += base + (i < piu ? 1 : 0)));
    });
    let k = 0;
    const lama = (g) => {
        // playoff ancora senza squadre: l'ora di ESPN e' un segnaposto, il giorno no
        const decisa = NFL_TEAMS[g.away.abbr] || NFL_TEAMS[g.home.abbr];
        const d = new Date(g.date), ok = !Number.isNaN(d.getTime()), id = `gw${k}`;
        const lato = (t, l, verso) => {
            const u = `url('images/filigrana/nfl/${t.abbr.toLowerCase()}.webp')`, nota = !!NFL_TEAMS[t.abbr];
            return `<span class="gw-meta gw-meta--${l}">${nota ? `<i style="${girata(t.abbr, l)}-webkit-mask-image:${u};mask-image:${u}"></i>` : ''}</span>
            <span class="gw-sq gw-sq--${l}"><span class="gw-casco">${casco(t.abbr, `${id}${l}`, verso)}</span><b>${esc(t.name || t.abbr)}</b><small>${esc(t.record || '')}</small></span>`;
        };
        return `<button type="button" class="gw-lama"${decisa ? '' : ' disabled'} data-ng-ev="${esc(g.eventId)}" style="${coloriPartita(g)};--k:${k++}" aria-label="${esc(`${g.away.name} at ${g.home.name}, ${oraItaliana(g.date) || 'time to be announced'}${g.tv ? `, on ${g.tv}` : ''}`)}">
            ${lato(g.away, 'a', 'destra')}${lato(g.home, 'h', 'sinistra')}
            <span class="gw-ora"><b>${ok && !decisa ? roma(d, { day: 'numeric', month: 'short' }) : ok ? roma(d, { hour: '2-digit', minute: '2-digit', hour12: false }) : 'TBD'}</b><small>${ok ? roma(d, decisa ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long' }) : ''}</small>${g.tv ? `<em>${esc(g.tv)}</em>` : ''}</span>
        </button>`;
    };
    return `<div class="gw">${file.map(f => `<div class="gw-fila" style="--n:${f.length}">${f.map(lama).join('')}</div>`).join('')}</div>`;
}

/** Entrata: i punteggi salgono (a partita finita) e parte il conto alla rovescia. */
export function avviaHero(el) {
    if (!el) return;
    if (el.classList.contains('is-post') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const cifre = [...el.querySelectorAll('[data-conta]')], via = performance.now() + 350;
        cifre.forEach(b => { b.textContent = '0'; });
        const passo = (t) => {
            const x = Math.min(1, Math.max(0, (t - via) / 900)), e = 1 - (1 - x) ** 3;
            cifre.forEach(b => { b.textContent = Math.round(b.dataset.conta * e); });
            if (x < 1 && el.isConnected) requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
        // a scheda nascosta i fotogrammi non arrivano: il numero giusto ci sta comunque
        setTimeout(() => cifre.forEach(b => { b.textContent = b.dataset.conta; }), 1400);
    }
    const c = el.querySelector('.gd-conta');
    if (!c) return;
    const t = setInterval(() => { if (!c.isConnected) clearInterval(t); else if (c.offsetParent) c.textContent = manca(c.dataset.kick); }, 1000);
}

/** Solo cio' che e' cambiato: rifarla tutta farebbe ripartire l'entrata a ogni giro. */
export function aggiornaHero(el, g, s) {
    const p = pezzi(g, s);
    el.className = classi(g, s);
    for (const [k, v] of Object.entries(p)) {
        const e = el.querySelector(`[data-gd="${k}"]`);
        // prima del confronto: se l'entrata sta ancora contando, deve fermarsi qui e non sul finale
        if (e?.dataset.conta) e.dataset.conta = v;
        if (!e || e.dataset.era === v || (e.dataset.era == null && (e.innerHTML === v || k === 'mid' && g.state === 'pre'))) continue;
        const segna = k[0] === 'p';
        e.innerHTML = v; e.dataset.era = v;
        if (segna) e.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.9,.2,1)' });
    }
}

/* ─── I protagonisti ───────────────────────────────────────────────────── */

const quanti = (n, uno) => `${n} ${uno}${n === 1 ? '' : 's'}`;

/** Il migliore al lancio, nelle corse, in ricezione e in difesa, fra le due squadre. */
export function protagonistiHTML(g, box, fum) {
    const tutti = [g.away, g.home].flatMap(t => (box?.usage?.get(t.abbr)?.players || []).map(p => ({ ...p, t })));
    const primo = (voto) => tutti.map(p => [voto(p), p]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0])[0]?.[1];
    const td = (n) => (n ? quanti(n, 'TD') : '');
    const d = (p) => ({ tk: 0, sk: 0, tfl: 0, pd: 0, int: 0, td: 0, ...p.def, ff: fum.ff.get(p.id) || 0, fr: fum.fr.get(p.id) || 0 });
    const lancio = primo(p => (p.pass_yds || 0) + 20 * (p.pass_td || 0)), corsa = primo(p => (p.rush_yds || 0) + 20 * (p.rush_td || 0));
    const presa = primo(p => (p.rec_yds || 0) + 20 * (p.rec_td || 0));
    const difesa = primo(p => { const x = d(p); return p.def || x.ff || x.fr ? 3 * x.int + 2 * x.sk + 2 * x.ff + 1.5 * x.fr + 4 * x.td + x.pd + .5 * x.tfl + .3 * x.tk : 0; });
    const card = (p, che, n, unita, sotto) => `<div class="gd-star" style="--c:var(--${p.t === g.away ? 'a' : 'h'})">
        <i class="gd-star-logo" style="-webkit-mask-image:url('images/filigrana/nfl/${p.t.abbr.toLowerCase()}.webp');mask-image:url('images/filigrana/nfl/${p.t.abbr.toLowerCase()}.webp')"></i>
        <img src="${headshotUrl(p.id)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='images/fallback-player.svg'">
        <div><small>${che}</small><strong>${esc(p.name)}</strong><b>${n}<em>${unita}</em></b><small>${sotto.filter(Boolean).join(' · ')}</small></div></div>`;
    const s = lancio && (box.players?.get(normName(lancio.name)) || {}), x = difesa && d(difesa);
    // il numero grande della difesa e' la giocata che pesa di piu'
    const voce = x && [[x.int, 'INT'], [x.sk, x.sk === 1 ? 'sack' : 'sacks'], [x.ff, 'FF'], [x.fr, 'FR'], [x.pd, 'PD'], [x.tk, 'tackles']].filter(([n]) => n);
    const c = [
        lancio && card(lancio, 'Passing', lancio.pass_yds || 0, 'yds', [`${s.pass_comp || 0}/${s.pass_att || 0}`, td(lancio.pass_td), s.pass_int ? `${s.pass_int} INT` : '']),
        corsa && card(corsa, 'Rushing', corsa.rush_yds || 0, 'yds', [quanti(corsa.rush_att || 0, 'carry').replace('carrys', 'carries'), td(corsa.rush_td)]),
        presa && card(presa, 'Receiving', presa.rec_yds || 0, 'yds', [quanti(presa.rec || 0, 'catch').replace('catchs', 'catches'), td(presa.rec_td)]),
        difesa && voce.length && card(difesa, 'Defense', voce[0][0], voce[0][1], voce.slice(1, 4).map(v => v.join(' '))),
    ].filter(Boolean);
    return c.length ? `<div class="gd-stars">${c.join('')}</div>` : '';
}

/* ─── Le formazioni: una riga per ruolo, titolari | panchina ───────────── */

/** La statistica di ogni titolare, per id: la riga piccola sotto il nome. */
export function numeriTitolari(g, box, fum) {
    const m = new Map();
    for (const t of [g.away, g.home]) for (const p of box?.usage?.get(t.abbr)?.players || []) {
        const x = p.def || {}, td = (n) => (n ? ` · ${n} TD` : ''), corse = (p.rush_yds || 0) > (p.rec_yds || 0);
        const attacco = p.pass_yds ? `${p.pass_yds} yds${td(p.pass_td)}` : (p.rush_yds || p.rec_yds) ? `${corse ? p.rush_yds : p.rec_yds} yds${td((p.rush_td || 0) + (p.rec_td || 0))}` : '';
        const difesa = [[x.int, 'INT'], [x.sk, x.sk === 1 ? 'sack' : 'sacks'], [fum.ff.get(p.id), 'FF'], [fum.fr.get(p.id), 'FR'], [x.tk, x.tk === 1 ? 'tackle' : 'tackles']].find(([n]) => n);
        m.set(String(p.id), { attacco, difesa: difesa ? difesa.join(' ') : '' });
    }
    return m;
}

const cognome = (n) => String(n || '').replace(/\s+(Jr\.?|Sr\.?|I{2,3}|IV|V)$/, '').replace(/^\S+\s+(?=\S)/, '');
/* tante foto insieme: ESPN le da' gia' ridotte */
const fotoPiccola = (id) => `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${id}.png&w=220&h=160`;

function meta(t, l, dati, numeri) {
    const u = `url('images/filigrana/nfl/${t.abbr.toLowerCase()}.webp')`, visti = new Set();
    const posto = (p) => { const k = p.slot && !visti.has(p.slot) ? p.slot : p.pos; visti.add(p.slot); return String(k || '').replace(/\d$/, '').toUpperCase(); };
    const uno = (che, panca) => (p) => `<div class="gd-xi-p${panca ? ' is-panca' : ''}" title="${esc(p.name)}">
            <img src="${fotoPiccola(p.id)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='images/fallback-player.svg';this.className='is-vuota'">
            <strong${cognome(p.name).split(/[\s-]/).some(x => x.length > 9) ? ' class="is-lungo"' : ''}>${esc(cognome(p.name))}</strong><small>${p.jersey != null ? `<b>${esc(p.jersey)}</b> ` : ''}${esc(posto(p))}</small>
            <span data-xi="${esc(p.id)}" data-che="${che}">${esc(numeri?.get(String(p.id))?.[che] || '')}</span></div>`;
    const riga = (r, i) => {
        const che = ['DL', 'LB', 'DB'].includes(r.ruolo) ? 'difesa' : 'attacco';
        return `<div class="gd-xi-riga" style="--i:${i}"><h4>${r.ruolo === 'ST' ? 'K/P' : esc(r.ruolo)}</h4><div class="gd-xi-fila">${r.titolari.map(uno(che)).join('')}${r.titolari.length && r.panchina.length ? '<i class="gd-xi-barra"></i>' : ''}${r.panchina.map(uno(che, r.titolari.length > 0)).join('')}</div></div>`;
    };
    return `<div class="gd-xi-m gd-xi-m--${l}"><i style="-webkit-mask-image:${u};mask-image:${u}"></i>
        <h3>${esc(t.name)}</h3><p class="gd-xi-chiave">${dati?.fonte === 'depth' ? 'Projected starters' : 'Starters'}<i></i>Bench</p>
        ${dati ? dati.ruoli.map(riga).join('') : '<p>Lineup not available.</p>'}</div>`;
}

export const undiciHTML = (g, away, home, numeri) => `<section class="gd-xi-poster">${meta(g.away, 'a', away, numeri)}${meta(g.home, 'h', home, numeri)}</section>`;

/** Durante la partita cambiano solo i numeri sotto i nomi. */
export function aggiornaUndici(root, numeri) {
    root.querySelectorAll('[data-xi]').forEach(e => { const v = numeri?.get(e.dataset.xi)?.[e.dataset.che] || ''; if (e.textContent !== v) e.textContent = v; });
}
