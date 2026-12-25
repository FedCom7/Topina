/**
 * L'elenco del Night Recap: la partita in cui non ho nessuno, seguita con chi
 * tocca palla nelle DUE squadre. Al posto dei cerchi dei titolari ci sono
 * target share, ricezioni, corse, yard, touchdown e punti, che crescono
 * giocata per giocata — l'uso di "Inside the game" del Live, affiancato.
 *
 * I numeri li porta la sequenza (`passo.uso`, da `usoGiocata` in
 * data/night-recap.js). Le righe sono in numero FISSO, vuote finché nessuno le
 * riempie: l'elenco che si allunga sposterebbe tutta la scena a ogni giocata.
 */

import { resolveAthlete } from '../data/nfl-plays.js?v=580';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Quante righe per reparto. Il CSS ne nasconde le ultime dove non ci stanno. */
const RICEVITORI = 5, CORRIDORI = 3;

/** I nomi di chi ha passato, corso o ricevuto: Map id ESPN → nome. */
export async function nomiElenco(giocate) {
    const ids = new Set();
    for (const g of giocate || []) {
        for (const k of ['passer', 'receiver', 'rusher']) if (g.actors?.[k]) ids.add(String(g.actors[k]));
    }
    const v = await Promise.all([...ids].map(async id => [id, (await resolveAthlete(id).catch(() => null))?.name || '']));
    return new Map(v);
}

/** "Amon-Ra St. Brown" → "A. St. Brown". */
const corto = (n) => {
    const p = String(n || '').split(' ');
    return p.length < 2 ? (n || '—') : `${p[0][0]}. ${p.slice(1).join(' ')}`;
};
const chiave = (n) => String(n || '').toLowerCase().replace(/ (jr|sr|i{2,3}|iv)\.?$/, '').replace(/[^a-z]/g, '');

/**
 * @param {Array<string>} squadre  le due sigle, ospite e casa
 * @param {Map}           nomi     da `nomiElenco`
 * @param {Array<string>} suoi     id ESPN dei titolari dell'avversario
 */
export function creaElenco(squadre, nomi, suoi = []) {
    return { squadre, nomi, suoi: new Set(suoi.map(String)), righe: new Map() };
}

/** Aggiunge una giocata. Ritorna gli id toccati, per accenderne le righe. */
export function aggiungiUso(el, uso) {
    const toccati = new Set();
    for (const u of uso || []) {
        const id = u.id || trovaCorto(el, u);
        if (!id) continue;
        const k = `${u.squadra}|${id}`;
        const r = el.righe.get(k) || { id, squadra: u.squadra, nome: el.nomi.get(id) || '', pts: 0, stats: {} };
        r.pts = +(r.pts + u.pts).toFixed(2);
        for (const [s, n] of Object.entries(u.stats)) r.stats[s] = (r.stats[s] || 0) + n;
        el.righe.set(k, r);
        toccati.add(id);
    }
    return toccati;
}

/** "J.Jefferson" → l'id, fra chi quella squadra ha già mandato in campo. */
function trovaCorto(el, u) {
    const c = chiave(u.corto);
    for (const r of el.righe.values()) {
        if (r.squadra === u.squadra && chiave(corto(r.nome)) === c) return r.id;
    }
    return null;
}

/** La giocata in una riga, coi nomi: la forma che vuole `riassunto()`. */
export const comeTocchi = (el, uso) => (uso || []).filter(u => u.id)
    .map(u => ({ nome: el.nomi.get(u.id) || '', pts: u.pts, stats: u.stats })).filter(t => t.nome);

/** Sul telefono l'iniziale sparisce (CSS): in mezza riga ci sta il cognome. */
const nomeHTML = (nome) => esc(corto(nome)).replace(/^(.\. )/, '<em>$1</em>');

const n = (r, k) => Math.round(r?.stats[k] || 0);

function rigaHTML(el, r, valori, toccati) {
    if (!r) return '<li class="nr-el-riga is-vuota">&nbsp;</li>';
    const { quota, conta, yard, td } = valori;
    const pct = quota == null ? null : Math.round(quota * 100);
    const cls = [el.suoi.has(r.id) ? 'is-suo' : '', toccati?.has(r.id) ? 'is-ora' : ''].join(' ');
    return `
    <li class="nr-el-riga ${cls}">
        <span class="nr-el-nome"><span>${nomeHTML(r.nome)}</span>${td ? `<i class="nr-el-td">${td > 1 ? td : '<u>1</u>'}<s>TD</s></i>` : ''}</span>
        <span class="nr-el-bar">${pct == null ? '' : `<i style="width:${pct}%"></i>`}</span>
        <span class="nr-el-pct">${pct == null ? '' : `${pct}%`}</span>
        <span>${conta}</span><span>${yard}</span><b>${r.pts.toFixed(1)}</b>
    </li>`;
}

const testaHTML = (titolo, quota, conta) => `
    <li class="nr-el-riga nr-el-testa"><span class="nr-el-nome">${titolo}</span><span class="nr-el-bar"></span>
        <span class="nr-el-pct">${quota}</span><span>${conta}</span><span>yd</span><b>pts</b></li>`;

/** Le righe di una squadra: chi lancia, chi riceve, chi corre. */
export function squadraHTML(el, sigla, toccati = null) {
    const tutti = [...el.righe.values()].filter(r => r.squadra === sigla);
    const somma = (k) => tutti.reduce((s, r) => s + n(r, k), 0);
    const top = (k, poi, quanti) => {
        const l = tutti.filter(r => n(r, k) > 0).sort((a, b) => n(b, k) - n(a, k) || n(b, poi) - n(a, poi));
        return Array.from({ length: quanti }, (_, i) => l[i] || null);
    };
    const tgt = somma('targets'), car = somma('rush_att');
    return `
    <ul class="nr-el-blocco nr-el-blocco--qb">${testaHTML('Passing', '', 'c/att')}${top('pass_att', 'pass_yds', 1).map(r => rigaHTML(el, r, r && {
        quota: null, conta: `${n(r, 'pass_comp')}/${n(r, 'pass_att')}`, yard: n(r, 'pass_yds'), td: n(r, 'pass_td'),
    }, toccati)).join('')}</ul>
    <ul class="nr-el-blocco nr-el-blocco--rec">${testaHTML('Receiving', 'tgt%', 'r/tgt')}${top('targets', 'rec_yds', RICEVITORI).map(r => rigaHTML(el, r, r && {
        quota: n(r, 'targets') / tgt, conta: `${n(r, 'rec')}/${n(r, 'targets')}`, yard: n(r, 'rec_yds'), td: n(r, 'rec_td'),
    }, toccati)).join('')}</ul>
    <ul class="nr-el-blocco nr-el-blocco--rush">${testaHTML('Rushing', 'car%', 'car')}${top('rush_att', 'rush_yds', CORRIDORI).map(r => rigaHTML(el, r, r && {
        quota: n(r, 'rush_att') / car, conta: n(r, 'rush_att'), yard: n(r, 'rush_yds'), td: n(r, 'rush_td'),
    }, toccati)).join('')}</ul>`;
}

/** Le due squadre affiancate, ospite a sinistra come nel tabellone. */
export const elencoHTML = (el, tinte, testate = false) => `
    <div class="nr-elenco">${el.squadre.map((ab, i) => `
        <section class="nr-el" style="--el:${tinte[i]}">
            ${testate ? `<h4 class="nr-el-squadra">${esc(ab)}</h4>` : ''}
            <div data-nr-el="${esc(ab)}">${squadraHTML(el, ab)}</div>
        </section>`).join('')}
    </div>`;

/* ── I colori di una squadra sul palco ───────────────────────────────── */

function luminanza(c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return 0;
    const v = parseInt(m[1], 16);
    const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const schiarito = (c) => `color-mix(in srgb, ${c} 55%, #fff)`;

/** `fondo` e l'`inchiostro` che ci si legge sopra; `segno` si vede sul nero. */
export function tinteSquadra(id) {
    const fondo = id?.color || '#555555';
    const segno = [fondo, id?.color2].find(c => c && luminanza(c) >= 0.1);
    return {
        fondo,
        inchiostro: luminanza(fondo) > 0.3 ? '#111' : '#fff',
        segno: segno || schiarito(fondo),
    };
}

const rgb = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : null);
const simili = (a, b) => {
    const [x, y] = [rgb(a), rgb(b)];
    return !!x && !!y && Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90;
};

/**
 * I due `segno` di una partita, mai uguali: Patriots (blu troppo scuro, quindi
 * il loro rosso) contro Chiefs dava due lati rossi, e il colore è quello che
 * dice di chi è la palla. Cede chi stava usando il secondo colore.
 */
export function segniPartita(via, casa) {
    const s = [tinteSquadra(via).segno, tinteSquadra(casa).segno];
    if (!simili(...s)) return s;
    const id = [via, casa];
    const i = s[0] !== via?.color ? 0 : 1;
    s[i] = s[i] !== id[i]?.color || !id[i]?.color2 || simili(id[i].color2, s[1 - i])
        ? schiarito(id[i]?.color || '#555555') : id[i].color2;
    // Un secondo colore troppo scuro sul nero non si vedrebbe.
    if (rgb(s[i]) && luminanza(s[i]) < 0.1) s[i] = schiarito(s[i]);
    return s;
}
