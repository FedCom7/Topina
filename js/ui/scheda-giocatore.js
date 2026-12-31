/**
 * Il disegno della scheda giocatore: a sinistra la squadra NFL, a destra quella
 * della lega che ce l'ha, divise da un taglio obliquo (sul telefono sopra e
 * sotto). Solo HTML: i dati arrivano da js/data/scheda-giocatore.js, i clic li
 * lega js/components/player-modal.js. CSS `.schg-*` in fondo a main.css.
 *
 * La finestra ha una misura FISSA e le pagine stanno una sull'altra: niente si
 * allarga mentre i dati arrivano (chiesto dall'utente).
 */
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { TEAM_KEYS, TEAM_LOGOS, TEAM_PALETTE } from '../data/team-config.js?v=539';
import { vociPunti, statisticheMute, rigaStats, tondo, totaliStagione } from '../data/scheda-giocatore.js?v=6';
import { dataBreve, fineLega, etichettaGiornata, sigla } from '../data/giornate-future.js?v=3';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { dividiNome } from './player-card.js?v=6';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f1 = (x) => (Number(x) || 0).toFixed(1), f0 = (x) => Math.round(x).toLocaleString('en-US');
const NOMI = Object.fromEntries(Object.entries(TEAM_KEYS).map(([nome, k]) => [k, nome]));
const LIBERO = '#9aa0aa';

/** Il colore NFL del fondo: i quasi neri si schiariscono, l'oro dei Saints si scurisce. */
const FONDO = { NO: '#8a7340', LV: '#2b2e33', PIT: '#2b2e33' };
const BLU_NOTTE = ['SEA', 'NE', 'DEN', 'DAL', 'CHI', 'HOU'];
function fondoNfl(nfl) {
    const c = FONDO[nfl] || getTeamIdentity(nfl)?.color || '#33363e';
    return BLU_NOTTE.includes(nfl) ? `color-mix(in srgb, ${c} 84%, #7fb2ff)` : c;
}

/** Indirizzo intero: un url() dentro una variabile CSS si risolve dal foglio di stile, non dalla pagina. */
const filigrana = (f) => `url('${new URL(`images/filigrana/${f}.webp`, document.baseURI).href}')`;

const testata = (num, forte, righe = [], cls = '') => `
    <div class="schg-num${cls}"><b>${num}</b><div><strong>${forte}</strong>${righe.filter(Boolean).map(r => `<span>${r}</span>`).join('')}</div></div>`;

/* ── Game ── */

function esito(g) {
    let mio = Number.isFinite(g.score) ? g.score : null, loro = Number.isFinite(g.oppScore) ? g.oppScore : null;
    const s = /^(Win|Loss|Tie)\D+(\d+)\s*-\s*(\d+)/.exec(g.status || '');
    if (mio == null && s) { mio = +s[2]; loro = +s[3]; }
    const inCorso = g.gameState === 'in', finita = g.gameState === 'post' || (!g.gameState && !!s);
    if (mio == null || loro == null || !(inCorso || finita)) return { inCorso, testo: '' };
    return { inCorso, testo: `${inCorso ? '' : mio > loro ? 'won ' : mio < loro ? 'lost ' : 'tied '}${mio}–${loro}` };
}

export function paginaGame(g, stagione = null) {
    const { inCorso, testo } = esito(g), opp = String(g.opponent || '');
    const contro = opp ? (opp.startsWith('@') ? opp : `vs ${opp}`) : 'Bye week';
    const voci = vociPunti(g.stats, g.pts, g.projected ? null : g.projStats);
    const mx = Math.max(1, ...voci.map(x => Math.max(Math.abs(x.p), Math.abs(x.pp || 0))));
    const conTacca = voci.some(x => x.pp > 0), mute = statisticheMute(g.stats || {});
    const quando = g.week ? `${etichettaGiornata(g.week, g.year).replace(/^W/, 'Week ').replace('PO', 'Playoffs').replace('SB', 'Super Bowl')} ${g.year || ''}` : '';
    return `${testata(f1(g.pts), `${esc(contro)}${testo ? `, ${testo}` : ''}`, [
        g.injury ? `<em class="schg-fisico">${esc(g.injury)}</em>` : '',
        inCorso ? `<em class="schg-live">${esc(g.status || 'Live')}</em>` : '',
        g.projected && opp ? `Projected${oraItaliana(g.kickoff) ? `, ${oraItaliana(g.kickoff)}` : ''}` : g.projPts != null ? `${f1(g.projPts)} projected` : '',
        `${quando}, ${g.started ? 'starter' : 'bench'}`,
    ], g.projected ? ' is-prevista' : '')}
    ${voci.length ? `<ul class="schg-voci">${voci.map((x, k) => `
        <li class="schg-voce${x.p < 0 ? ' is-meno' : ''}" style="--w:${Math.abs(x.p) / mx * 100}%;--k:${k}">
            <span><b>${x.v === '' ? '' : tondo(x.v)}</b> ${x.l}</span>
            <i>${x.pp > 0 ? `<u style="left:${Math.min(99, x.pp / mx * 100)}%"></u>` : ''}</i>
            <em>${x.p > 0 ? '+' : x.p < 0 ? '−' : ''}${f1(Math.abs(x.p))}</em></li>`).join('')}</ul>`
        : `<p class="schg-vuoto">${opp ? 'No stats recorded for this game.' : 'No game this week.'}</p>`}
    <p class="schg-altro">${[mute, conTacca ? '<span class="schg-tacca"><i></i>projected</span>' : ''].filter(Boolean).join('')}</p>
    <div class="schg-spinta"></div>
    ${colonneStagione(stagione, g.year, g.week, true, voci.length > 5)}`;
}

/* ── Season ── */

const suoColore = (sq) => TEAM_PALETTE[sq]?.bright || LIBERO;

function colonneStagione(st, anno, qui, mini = false, fitta = false) {
    const righe = st || Array.from({ length: fineLega(anno) }, (_, i) => ({ w: i + 1, et: etichettaGiornata(i + 1, anno), tipo: 'attesa' }));
    const conta = (r) => r.tipo === 'giocata' || r.tipo === 'prevista', top = Math.max(1, ...righe.filter(conta).map(r => r.pts));
    return `<div class="schg-col${mini ? ` schg-mini${fitta ? ' is-fitta' : ''}` : ''}" style="--nc:${righe.length}">${righe.map((r, i) => `
        <button type="button" data-w="${r.w}" class="${[conta(r) ? '' : 'is-vuota', conta(r) && r.sq && !r.tit ? 'is-panca' : '', r.tipo === 'prevista' ? 'is-prevista' : '', r.w === Number(qui) ? 'is-qui' : ''].join(' ').trim()}"
            style="--v:${conta(r) ? (Math.max(0, r.pts) / top).toFixed(3) : 0};--k:${i};--b:${suoColore(r.sq)}" ${st ? '' : 'disabled'}
            aria-label="${esc(r.et)}${conta(r) ? `, ${f1(r.pts)} points` : ''}"><span class="q"></span>${mini ? '' : `<small>${r.et.replace(/^W/, '')}</small>`}</button>`).join('')}</div>`;
}

/** Quanto ha fatto in tutto l'anno: ricezioni su target, yard, touchdown. */
const totaliHTML = (g, pos) => `<dl class="schg-tot">${totaliStagione(g, pos).map(r => `
        <div${r.somma ? ' class="is-somma"' : ''}><dt>${r.l}</dt>${r.voci.map(v => `<dd>${v ? `<b>${typeof v[0] === 'number' ? v[0].toLocaleString('en-US') : v[0]}</b> ${v[1]}` : ''}</dd>`).join('')}</div>`).join('')}</dl>`;

/** "Detroit Lions 12–4"; scambiato a stagione in corso, le due squadre in breve. */
export const bilancioHTML = (b) => b.map(x => {
    const nome = getTeamIdentity(x.sq)?.name || x.sq;
    return `${esc(b.length > 1 ? nome.split(' ').at(-1) : nome)} <b>${x.v}–${x.p}${x.n ? `–${x.n}` : ''}</b>`;
}).join(', ');

export function paginaSeason(st, anno, qui, pos = '') {
    const g = (st || []).filter(r => r.tipo === 'giocata'), tot = g.reduce((a, r) => a + r.pts, 0);
    const top = g.reduce((a, r) => (!a || r.pts > a.pts ? r : a), null);
    return `${!st ? testata('&nbsp;', `${anno}`) : !g.length ? testata('–', `${anno}`, ['No games played yet', '<i data-nfl-rec>&nbsp;</i>'])
        : testata(f1(tot / g.length), 'points per game', [`${f0(tot)} in ${g.length} game${g.length === 1 ? '' : 's'}, ${anno}`, `Best ${f1(top.pts)}${top.avv ? `, ${top.fuori ? '@' : 'vs '}${esc(top.avv)}` : ''}`, '<i data-nfl-rec>&nbsp;</i>'])}
    ${g.length ? totaliHTML(g, pos) : ''}
    <div class="schg-spinta"></div>
    ${colonneStagione(st, anno, qui)}
    <div class="schg-riga" data-dett aria-live="polite"></div>`;
}

/** Cosa e' successo in una giornata: la riga sotto le colonne. */
export function dettaglioGiornata(r) {
    if (!r) return '';
    const contro = r.avv ? `${r.fuori ? '@' : 'vs '}${esc(r.avv)}` : '', testa = `<b>${esc(r.et)} ${contro}</b>`;
    const chi = r.sq ? `${NOMI[r.sq]}${r.tit ? '' : ', bench'}` : 'Free agent';
    if (r.tipo === 'bye') return `${testa}<span>Bye week</span><em></em>`;
    if (r.tipo === 'dnp') return `${testa}<span>Did not play</span><em></em>`;
    if (r.tipo === 'futura') return `${testa}<span>${dataBreve(r.data)}</span><em></em>`;
    if (r.tipo === 'ignoto') return `${testa}<span></span><em></em>`;
    return `${testa}<span>${esc(rigaStats(r.st))}<small style="--b:${suoColore(r.sq)}">${chi}${r.tipo === 'prevista' ? ', projected' : ''}</small></span><em>${f1(r.pts)}</em>`;
}

/* ── Career ── */

/** Piu' squadre nello stesso anno: la colonna si divide per settimane in rosa. */
function tintaAnno(chi) {
    const v = Object.entries(chi).filter(([k]) => TEAM_PALETTE[k]), tot = v.reduce((a, x) => a + x[1], 0);
    if (v.length < 2) return suoColore(v[0]?.[0]);
    let da = 0;
    return `linear-gradient(0deg, ${v.map(([k, q]) => { const a = da; da += q / tot * 100; return `${suoColore(k)} ${a}% ${da}%`; }).join(', ')})`;
}

export function paginaCareer(car, attesa = false) {
    if (!car) return attesa ? `${testata('&nbsp;', '&nbsp;')}<div class="schg-spinta"></div>
        <div class="schg-fantasma" aria-hidden="true">${[.35, .7, .55, 1, .8, .62, .9, .5].map((v, k) => `<i style="--v:${v};--k:${k}"></i>`).join('')}</div>` : '<p class="schg-vuoto">Never on a Topina roster.</p>';
    const anni = Object.keys(car.bySeason).map(Number).sort(), mx = Math.max(1, ...anni.map(y => car.bySeason[y].pts));
    return `${testata(f0(car.totPts), 'points in Topina', [`${anni.length} season${anni.length === 1 ? '' : 's'}, ${f0(car.gamesStarted)} starts`])}
    <div class="schg-spinta"></div>
    <div class="schg-col schg-col--anni" style="--nc:${Math.max(4, anni.length)}">${anni.map((y, k) => {
        const b = car.bySeason[y];
        return `<button type="button" data-y="${y}" style="--v:${(Math.max(0, b.pts) / mx).toFixed(3)};--k:${k};--b:${tintaAnno(b.teamKeys)}" aria-label="${y}, ${f0(b.pts)} points">
            <span class="q"><em>${f0(b.pts)}</em></span><small>${y}</small>
            <span class="loghi">${Object.keys(b.teamKeys).filter(t => NOMI[t]).map(t => `<img src="${encodeURI(TEAM_LOGOS[NOMI[t]])}" alt="${NOMI[t]}">`).join('')}</span></button>`;
    }).join('')}</div>
    <div class="schg-riga" data-dett aria-live="polite"></div>
    <ul class="schg-premi"></ul>`;
}

export function dettaglioAnno(car, y, posto = '') {
    const b = car.bySeason[y];
    const scelto = car.draftedBy?.find(d => Number(d.year) === y);
    const starts = `${b.gamesStarted} start${b.gamesStarted === 1 ? '' : 's'}`;
    return `<b>${y}</b><span>${Object.keys(b.teamKeys).map(t => NOMI[t]).filter(Boolean).join(', ')}<small>${starts}${scelto ? `, drafted in round ${scelto.round}` : ''}</small></span><em>${esc(posto || '')}</em>`;
}

export function premiHTML(car, premi) {
    const conta = {};
    for (const a of premi?.awards || []) conta[a.name] = (conta[a.name] || 0) + 1;
    return [[car?.sbWins, `Super Bowl ring${car?.sbWins > 1 ? 's' : ''}`], [premi?.allProFirst?.length, 'All-Pro'],
        [premi?.allProSecond?.length, 'All-Pro 2nd team'], ...Object.entries(conta).map(([k, q]) => [q, k])]
        .filter(x => x[0]).slice(0, 4).map(([q, t]) => `<li><b>${q}×</b>${esc(t)}</li>`).join('');
}

/* ── di chi e' ── */

/** Colora la meta' di destra. `chi`: { sq, dal } | { hof } | { libero: 'testo' } | null (non si sa ancora). */
export function vestiLega(el, chi) {
    const p = TEAM_PALETTE[chi?.sq], oro = !p && chi?.hof;
    const vars = { '--f': p?.bright || (oro ? '#e2bd55' : LIBERO), '--fi': p?.ink || (oro ? '#5d4612' : '#2a2d33') };
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
    el.style.setProperty('--mf', p ? filigrana(chi.sq) : 'none');
    el.classList.toggle('ha-lega', !!p);
    const testo = !chi ? '' : p ? (chi.dal == null ? '&nbsp;' : chi.dal === 1 ? 'all season' : `since week ${chi.dal}`)
        : oro ? `class of ${chi.hof}` : esc(chi.libero || '&nbsp;');
    el.querySelector('.schg-sua').innerHTML = !chi ? '' : `${p ? `<img src="${encodeURI(TEAM_LOGOS[NOMI[chi.sq]])}" alt="">` : ''}
        <span><b>${p ? NOMI[chi.sq] : oro ? 'Hall of Fame' : 'Free agent'}</b>${testo}</span>`;
}

/* ── la finestra ── */

export function schedaHTML({ name, pos, nfl, schede, pagine, link }) {
    const id = getTeamIdentity(nfl), dif = pos === 'DEF';
    let [nome, cognome] = dividiNome(name);
    // una difesa: la citta' sopra, il nome della squadra grande sotto
    if (dif && id) { const v = id.name.split(' '); cognome = v.pop(); nome = v.join(' '); }
    const chi = [dif ? 'Defense' : pos, dif ? '' : id?.name].filter(Boolean).join(', ');
    return `
    <div class="schg${dif ? ' schg--def' : ''}" role="dialog" aria-modal="true" aria-label="${esc(name)}"
        style="--c:${fondoNfl(nfl)};--len:${Math.max(cognome.length, 5)};--m:${id ? filigrana(`nfl/${nfl.toLowerCase()}`) : 'none'}">
        <div class="schg-lega"><i></i></div>
        ${id ? '<i class="schg-logo"></i>' : ''}<img class="schg-foto" alt="">
        <button type="button" class="schg-x" aria-label="Close"></button>
        <div class="schg-sx">
            <span class="schg-maglia"></span>
            <div class="schg-nome">${nome ? `<span>${esc(nome)}</span>` : ''}<strong>${esc(cognome)}</strong></div>
            <div class="schg-chi">${esc(chi)}</div>
        </div>
        <div class="schg-dx">
            <div class="schg-tabs" role="tablist">${schede.map(t => `<button type="button" role="tab" data-t="${t}"${t === 'News' ? ' hidden' : ''}>${t}</button>`).join('')}</div>
            <div class="schg-pagine">${schede.map(t => `<div class="schg-pag" data-p="${t}" role="tabpanel">${pagine[t]}</div>`).join('')}</div>
            <div class="schg-piede"><div class="schg-sua"></div><a class="schg-link" href="${esc(link)}">Full stats</a></div>
        </div>
    </div>`;
}
export { sigla };
