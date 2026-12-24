/**
 * Le avversarie come cartogramma a cerchi (Dorling, l'idea delle mappe olimpiche del New York Times),
 * terza vista di Schedule. Un cerchio per partita, in ordine di calendario, grande quanto e' forte
 * l'avversaria (`g.voto`). Dentro, dieci petali: attacco sopra, difesa sotto, lunghi quanto il reparto e'
 * in alto nella lega. Dove e' fra gli ultimi otto il vuoto si riempie del nostro colore: li' si puo'
 * attaccare. Quello scelto si legge in grande nella scheda. I posti vengono da `postiReparti` di
 * nfl-analysis.js. CSS `.avv-*`.
 */
import { testa, nick, logoSvg } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { REPARTI } from '../data/nfl-analysis.js?v=1';
import { turno, primo, estero, pulitaCitta } from './mappa-viaggi.js?v=1';

const f1 = (n) => n.toFixed(1), th = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const PAROLE = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const ATT = REPARTI.filter(r => r.lato === 'off'), DIF = REPARTI.filter(r => r.lato === 'def');
// da sinistra a destra, attacco nella meta' di sopra e difesa in quella di sotto
const SPICCHI = [...ATT.map((r, i) => ({ r, a: Math.PI + (i + .5) * Math.PI / 5 })), ...DIF.map((r, i) => ({ r, a: Math.PI - (i + .5) * Math.PI / 5 }))];

function spicchio(x, y, a, r0, r1, giu = .035) {
    const m = Math.PI / 10, p = (r, b) => `${f1(x + Math.cos(b) * r)},${f1(y + Math.sin(b) * r)}`, k = (r) => m - giu * 60 / Math.max(r, 26);
    return `M${p(r0, a - k(r0))}A${f1(r0)},${f1(r0)} 0 0 1 ${p(r0, a + k(r0))}L${p(r1, a + k(r1))}A${f1(r1)},${f1(r1)} 0 0 0 ${p(r1, a - k(r1))}Z`;
}
/** Il fiore di una squadra. `P` = { reparto: posto }. */
function fiore(g, P, x, y, R) {
    const r0 = R * .4, petali = SPICCHI.map(({ r, a }) => { const n = P?.[r.key]; if (!n) return ''; const l = r0 + (R - r0) * (.06 + .94 * (32 - n) / 31); return `${n >= 25 ? `<path d="${spicchio(x, y, a, l + 1, R)}" class="debole"/>` : ''}<path d="${spicchio(x, y, a, r0, l)}" class="${n <= 8 ? 'forte-p' : 'medio'}"/>`; }).join(''), l = r0 * 1.5;
    return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(R)}" class="avv-orlo"/>${petali}${logoSvg(g.opp, x - l / 2, y - l / 2, l)}`;
}

/** I centri: su computer l'ordine e' la x, sul telefono la y. Nessuno si tocca, etichetta compresa. */
function disponi(T, W, gira, casa) {
    // in Home sul telefono, quattro per riga come le parole di una pagina: a zigzag erano 1100px
    if (gira && casa) {
        const lo = Math.min(...T.map(g => g.voto)), hi = Math.max(...T.map(g => g.voto)), N = T.map(g => ({ g, R: 20 + 19 * (hi > lo ? (g.voto - lo) / (hi - lo) : .5) }));
        let y = 0; for (let i = 0; i < N.length; i += 4) { const r = N.slice(i, i + 4), m = Math.max(...r.map(n => n.R)); r.forEach((n, j) => { n.x = W * (j + .5) / 4; n.y = y + m + 4; }); y += 2 * m + (r.some(n => estero(n.g)) ? 46 : 32); }
        return { N, H: y + 4, righe: true };
    }
    const lo = Math.min(...T.map(g => g.voto)), hi = Math.max(...T.map(g => g.voto)), [a, b] = gira ? [30, 56] : T.length > 18 ? [27, 52] : [31, 60];
    const N = T.map(g => ({ g, R: a + (b - a) * (hi > lo ? (g.voto - lo) / (hi - lo) : .5) })), H = 34, L = 39, fatti = [];
    const urta = (p, q) => { const m = 5; if (Math.hypot(p.x - q.x, p.y - q.y) < p.R + q.R + m) return true; const et = (o) => ({ x: o.x, y: o.y + o.R + H / 2 }), v = (o, e) => Math.hypot(Math.max(Math.abs(o.x - e.x) - L, 0), Math.max(Math.abs(o.y - e.y) - H / 2, 0)) < o.R + 2, e1 = et(p), e2 = et(q); return v(p, e2) || v(q, e1) || (Math.abs(e1.x - e2.x) < 2 * L && Math.abs(e1.y - e2.y) < H); };
    N.forEach((n, i) => {
        if (gira) { n.x = i % 2 ? W - 70 : 70; n.y = i ? fatti[i - 1].y + 24 : n.R; while (fatti.some(q => urta(n, q))) n.y += 3; }
        else { const x0 = Math.max(N[0].R, L) + 2, x1 = W - Math.max(N[N.length - 1].R, L) - 2; n.x = x0 + (x1 - x0) * i / (N.length - 1); n.y = 0; for (let d = 0; fatti.some(q => urta(n, q)); d += 3) n.y = (i % 2 ? 1 : -1) * (Math.floor(d / 3) % 2 ? -1 : 1) * d; }
        fatti.push(n);
    });
    const su = Math.min(...N.map(n => n.y - n.R)) - 6; N.forEach(n => { n.y -= su; }); return { N, H: Math.max(...N.map(n => n.y + n.R)) + H + 8 };
}

function campo(T, posti, W, k, casa) {
    const gira = W < 700, { N, H, righe } = disponi(T, W, gira, casa);
    return `<svg class="cl2-svg avv-campo" width="${W}" height="${f1(H)}" viewBox="0 0 ${W} ${f1(H)}" role="group" aria-label="Opponents in calendar order">${righe ? '' : `<path d="M${N.map(n => `${f1(n.x)},${f1(n.y)}`).join('L')}" class="avv-filo"/>`}${N.map(({ g, x, y, R }, i) => { const via = estero(g); return `<g class="avv-uno${i === k ? ' on' : ''}" data-avv="${i}" role="button" tabindex="0" aria-label="${esc(`Week ${turno(g)}, ${nick(g.opp)}, ${primo(g)}`)}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(R + 3)}" class="avv-fondo"/>${fiore(g, posti[g.opp], x, y, R)}<text x="${f1(x)}" y="${f1(y + R + 17)}" text-anchor="middle" class="forte"><tspan class="avv-sett">${turno(g)}</tspan>  <tspan class="${g.esito === 'W' ? 'vince' : ''}">${primo(g, true)}</tspan></text>${via ? `<text x="${f1(x)}" y="${f1(y + R + 32)}" text-anchor="middle" class="forte" style="font-size:12px">${esc(pulitaCitta(g.citta))}</text>` : ''}</g>`; }).join('')}</svg>`;
}

/** La scheda: il fiore in grande col nome di ogni petalo, e fa anche da legenda. */
function scheda(T, posti, k, noi) {
    const g = T[k], P = posti[g.opp] || {}, R = 104, x = 220, y = 158, dopo = estero(g) ? `, ${pulitaCitta(g.citta)}` : '';
    const nomi = SPICCHI.map(({ r, a }) => { const n = P[r.key]; if (!n) return ''; const c = Math.cos(a), s = Math.sin(a), tx = x + c * (R + 13), ty = y + s * (R + 15), fine = c > .25 ? 'start' : c < -.25 ? 'end' : 'middle', v = s < 0 ? -10 : 6; return `<text x="${f1(tx)}" y="${f1(ty + (Math.abs(c) > .9 ? (s < 0 ? -8 : 2) : v))}" text-anchor="${fine}" class="${n >= 25 ? 'forte vince' : n <= 8 ? 'forte' : ''}">${r.label.replace(' defense', ' D').replace('Red zone stops', 'Red zone D')}<tspan x="${f1(tx)}" dy="14">${th(n)}</tspan></text>`; }).join('');
    const lista = (f, d) => REPARTI.filter(r => P[r.key] && f(P[r.key])).sort((a, b) => d * (P[a.key] - P[b.key])).slice(0, 3).map(r => `<li>${r.nome}, <b>${th(P[r.key])}</b></li>`).join(''), forti = lista(n => n <= 8, 1), deboli = lista(n => n >= 25, -1), btn = (i, t, f) => `<button type="button" data-avv-passo="${i}"${T[i] ? '' : ' disabled'} aria-label="${t}"><svg viewBox="0 0 24 24"><path d="${f}"/></svg></button>`;
    return `<svg class="cl2-svg avv-grande" viewBox="0 0 440 316" role="img" aria-label="${esc(REPARTI.map(r => `${r.label} ${P[r.key] ? th(P[r.key]) : ''}`).join(', '))}">${fiore(g, P, x, y, R)}${nomi}</svg>
        <div class="avv-testo"><p class="avv-quando">${/^\d+$/.test(turno(g)) ? `Week ${turno(g)}` : esc((g.weekText || '').replace(/Championships$/, 'Championship'))}${esc(dopo)}</p><h3>${g.casa || g.neutro ? 'vs' : 'at'} ${esc(nick(g.opp))}</h3><p class="avv-ris"><b class="${g.esito === 'W' ? 'vince' : ''}">${primo(g)}</b>${g.posto ? `<span>${g.posto === 1 ? 'Strongest' : g.posto === 32 ? 'Weakest' : `${th(g.posto)} strongest`} of 32</span>` : ''}</p>
        ${forti ? `<div class="avv-lista"><h4>Strong at</h4><ul>${forti}</ul></div>` : ''}${deboli ? `<div class="avv-lista"><h4 class="vince">Weak at</h4><ul>${deboli}</ul></div>` : ''}${!forti && !deboli ? `<p class="avv-lista">No unit in the top or bottom eight.</p>` : ''}
        <div class="avv-passi">${btn(k - 1, 'Previous opponent', 'M15 5l-7 7 7 7')}${btn(k + 1, 'Next opponent', 'M9 5l7 7-7 7')}${g.punti && g.eventId ? `<button type="button" class="mu-apri" data-sn-gara="${esc(g.eventId)}">Open the game</button>` : ''}</div></div>`;
}

export function avversarieHTML(T, W, { posti, noi, year, corrente, k, comandi, prima }) {
    if (!posti) return `<section class="nh-cap avv">${testa(`${year} opponents`, 'Where every opponent is strong and weak.', { comandi })}<p class="tappa-sommario">${posti === null ? 'No unit rankings for this season.' : 'Loading the rankings.'}</p></section>`;
    // il reparto in cui le avversarie (quelle che restano, se la stagione e' in corso) vanno peggio
    const dopo = corrente ? T.filter(g => !g.punti) : [], L = dopo.length ? dopo : T, m = REPARTI.map(r => { const v = L.map(g => posti[g.opp]?.[r.key]).filter(Boolean); return { r, m: v.reduce((a, b) => a + b, 0) / (v.length || 1) }; }).sort((a, b) => b.m - a.m)[0].r;
    const frase = L.length === 1 ? `The ${nick(L[0].opp)}, the last opponent, rank ${th(posti[L[0].opp]?.[m.key] || 32)} at ${m.nome}.` : dopo.length ? `The ${PAROLE[dopo.length] || dopo.length} opponents left struggle most at ${m.nome}.` : `Opponents struggled most at ${m.nome}.`;
    return `<section class="nh-cap avv">${testa(`${year} opponents`, frase, { comandi })}<p class="tappa-sommario">One circle per opponent in calendar order, bigger when the team is stronger. Ten petals, offense on top and defense below: the longer the petal, the better the unit ranks in the league. A gap filled in ${esc(noi)} color is a bottom eight unit, the place to attack.</p>
        <div class="avv-scheda" aria-live="polite">${scheda(T, posti, k, noi)}</div>${campo(T, posti, W, k)}<p class="pm-note">Pick a circle to read it up close.${prima ? ' Too few games so far: unit ranks are from last season.' : ''}</p></section>`;
}

/** In Home: solo i cerchi; la scheda di una squadra si apre sotto quando la si sceglie (`k`). */
export function avversarieCasaHTML(T, W, { posti, noi, k, prima, pre }) {
    return `<p class="tappa-sommario">One circle per opponent, bigger when the team is stronger. The petals are its ten units, offense on top and defense below: longer is better, and a gap filled in ${esc(noi)} color is a weak spot.</p>${campo(T, posti || {}, W, k, true)}<div class="avv-scheda" aria-live="polite"${k < 0 || !posti ? ' hidden' : ''}>${k < 0 || !posti ? '' : scheda(T, posti, k, noi)}</div>
        <p class="pm-note">Pick a circle for the details${T.some(g => g.punti) ? ' and the box score' : ''}.${prima ? ' Too few games so far: unit ranks are from last season.' : ''}${pre ? ` Preseason: ${esc(pre)}.` : ''}</p>`;
}

/** Scelta di un cerchio e frecce della scheda. Si lega una volta sola; i dati freschi stanno in `box._avv`. */
export function legaAvversarie(box) {
    if (box._avvLegato) return; box._avvLegato = true;
    const scegli = (k, vai) => { const D = box._avv; if (!D?.T[k] || !D.posti) return; const S = box.querySelector('.avv-scheda'); if (D.casa && vai && D.k === k) { D.k = -1; S.hidden = true; box.querySelectorAll('.avv-uno.on').forEach(e => e.classList.remove('on')); return; } D.k = k; S.hidden = false; S.innerHTML = scheda(D.T, D.posti, k, D.noi); box.querySelectorAll('[data-avv]').forEach(e => e.classList.toggle('on', +e.dataset.avv === k)); if (vai && D.casa) S.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); else if (vai) { const s = box.querySelector('.avv-scheda'), r = s.getBoundingClientRect(); if (r.top < 110) scrollBy({ top: r.top - 130, behavior: 'smooth' }); } };
    box.addEventListener('click', (e) => { const p = e.target.closest('[data-avv-passo]'), a = e.target.closest('[data-avv]'); if (p) { const avanti = p.getAttribute('aria-label'); scegli(+p.dataset.avvPasso); box.querySelector(`[aria-label="${avanti}"]`)?.focus({ preventScroll: true }); } else if (a) scegli(+a.dataset.avv, true); });
    box.addEventListener('keydown', (e) => { const a = e.target.closest?.('[data-avv]'); if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); scegli(+a.dataset.avv, true); } });
}
