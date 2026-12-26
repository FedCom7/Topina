/**
 * La corsa ai playoff NFL: la guida al tifo di una squadra (capitolo dell'NFL Hub e pagina #nfl-playoffs), le
 * partite della settimana da decidere a mano e lo stato delle 32 squadre. Solo HTML: i conti sono in
 * data/scenari-nfl.js, il montaggio in sections/nfl-playoffs.js. CSS `.cp-*`.
 */
import { testa, nick, logoNfl } from './hub-nfl.js?v=3';
import { coloriPartita } from './gameday-scena.js?v=42';
import { correnti, fraseFinali, numeri } from './strada-nfl.js?v=4';
import { ttAttr } from './tooltip-ricco.js?v=3';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { esc } from '../data/player-search-core.js?v=634';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { METE } from '../data/scenari-nfl.js?v=1';

const SIGLE = Object.keys(NFL_TEAMS), DIVISIONI = ['East', 'North', 'South', 'West'];
const NOMI = { playoff: 'Playoffs', division: 'Division', primo: 'No. 1 seed', titolo: 'Super Bowl' };
/** 0% e 100% solo se non e' mai (o sempre) successo, come nel disegno; "In" e "Out" li dicono i codici ufficiali. */
const perc = (x) => (x > 0 && x < .5 ? '<1%' : x > 99.5 && x < 100 ? '>99%' : `${Math.round(x)}%`);
/** I playoff non si danno per fatti finche' non lo dice l'NFL. */
const stima = (m, x) => (m === 'playoff' && x >= 99.5 ? '>99%' : perc(x));
const rec = (e) => (e ? `${e.wins ?? 0}–${e.losses ?? 0}${e.ties ? `–${e.ties}` : ''}` : '');
const codice = (D, a) => (D.voci[a]?.clincher || '').trim();
export const dentro = (D, a) => /^[xyz*]$/.test(codice(D, a)), fuori = (D, a) => codice(D, a) === 'e';
const perDivision = (D, a) => /^[z*]$/.test(codice(D, a));
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`);
const avversaria = (g, chi) => (chi === 'h' ? g.away : g.home), squadra = (g, chi) => (chi === 'h' ? g.home : g.away);

/** Di quanto e' cambiato un numero coi vincitori scelti da chi guarda. */
const mossa = (ora, prima) => { const d = Math.round(ora) - Math.round(prima); return d ? `<i class="cp-mossa ${d > 0 ? 'su' : 'giu'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</i>` : ''; };

/* ─── La guida di una squadra ──────────────────────────────────────────── */

/** Per chi tifare in ogni partita aperta: la meta piu' alta che la partita muove davvero decide da che parte stare. */
function consigli(D, R, io) {
    return D.aperte.map(g => {
        const v = Object.fromEntries(METE.map(m => [m, R.leva(g.id, io, m)])), guida = METE.find(m => v[m]?.vera);
        if (!guida) return null;
        const chi = v[guida].h > v[guida].a ? 'h' : 'a', no = chi === 'h' ? 'a' : 'h';
        return { g, chi, guida, peso: Math.abs(v[guida].h - v[guida].a), v: Object.fromEntries(METE.map(m => [m, v[m] && { si: v[m][chi], no: v[m][no], vera: v[m].vera }])) };
    }).filter(Boolean).sort((x, y) => METE.indexOf(x.guida) - METE.indexOf(y.guida) || y.peso - x.peso);
}

const bottone = (g, chi, scelto, tifo) => { const a = squadra(g, chi); return `<button type="button" class="cp-chi${tifo === chi ? ' is-tifo' : ''}" data-cp-gara="${esc(g.id)}" data-cp-chi="${chi}" aria-pressed="${scelto === chi}" aria-label="${esc(`${nick(a)} win against the ${nick(avversaria(g, chi))}`)}">${logoNfl(a)}<b>${esc(a)}</b></button>`; };

function rigaConsiglio(c, io, mete, scelte, attuale) {
    const { g, chi, v } = c, a = squadra(g, chi), sua = a === io, [prima, ...altre] = mete, p = v[prima];
    const pista = p?.vera ? `<div class="cp-pista" style="--no:${Math.min(p.no, p.si).toFixed(1)};--si:${Math.max(p.no, p.si).toFixed(1)};--ora:${attuale[prima].toFixed(1)}"${ttAttr({ occhiello: NOMI[prima], titolo: `${perc(p.si)} if the ${nick(a)} win`, righe: [[`If they lose`, perc(p.no)], ['Right now', perc(attuale[prima])]] })}><span>${perc(p.no)}</span><i></i><strong>${perc(p.si)}</strong></div>` : `<span class="cp-altra cp-fermo">No real change</span>`;
    return `<li class="cp-riga">
        <div class="cp-scelta">${bottone(g, 'a', scelte.get(g.id), chi)}<span>at</span>${bottone(g, 'h', scelte.get(g.id), chi)}</div>
        <p><b>${sua ? `Beat the ${esc(nick(avversaria(g, chi)))}` : `${esc(nick(a))} over ${esc(nick(avversaria(g, chi)))}`}</b><small>${g.state === 'in' ? 'Playing now' : esc(oraItaliana(g.date))}</small></p>
        ${pista}${altre.map(m => `<span class="cp-altra"><small>${NOMI[m]}</small>${v[m]?.vera ? `${perc(v[m].no)} <em>→</em> <b>${perc(v[m].si)}</b>` : '<em>–</em>'}</span>`).join('')}</li>`;
}

export const optionSquadre = (io) => ['AFC', 'NFC'].flatMap(c => DIVISIONI.map(d => `${c} ${d}`)).map(d => `<optgroup label="${d}">${SIGLE.filter(a => NFL_TEAMS[a].division === d).sort((x, y) => nick(x).localeCompare(nick(y))).map(a => `<option value="${a}"${a === io ? ' selected' : ''}>${esc(nick(a))}</option>`).join('')}</optgroup>`).join('');

/** Tutto cio' che cambia con la squadra o con un vincitore scelto. `R0`: senza scelte. */
export function guidaHTML(D, R, R0, scelte, io) {
    const s = R.sq[io], s0 = R0.sq[io], n = nick(io), e = D.voci[io], fatte = scelte.size > 0;
    const v = [s.primo, s.division - s.primo, s.playoff - s.division, s.fuori - s.prima, s.prima].map(x => Math.max(0, x));
    const tutti = consigli(D, R, io), mete = METE.filter(m => tutti.some(c => c.v[m]?.vera));
    const settimana = tutti.filter(c => c.g.week === D.week), dopo = tutti.filter(c => c.g.week > D.week), restano = D.aperte.filter(g => g.week === D.week && !scelte.has(g.id)).length - settimana.length;
    const riga = (c) => rigaConsiglio(c, io, mete, scelte, s);
    const gia = D.aperte.filter(g => scelte.has(g.id));
    const testo = fuori(D, io) ? `The ${n} are out of the playoffs. What is left is the draft order.` : perDivision(D, io) ? `The ${n} have won the division. The No. 1 seed is ${s.primo > 99.5 ? 'all but theirs' : `a ${perc(s.primo)} chance`}.` : dentro(D, io) ? `The ${n} are in the playoffs. They win the division ${perc(s.division)} of the time.` : fraseFinali(v, n);
    return `<p class="cl-risposta">${esc(testo)}${fatte ? ' <small>with your picks</small>' : ''}</p>
        <div class="sf-finali cp-correnti">${correnti(v, rec(e), D.year, n)}</div>
        <dl class="st-numeri cp-numeri">${METE.map(m => `<div><dd>${m === 'playoff' && dentro(D, io) ? 'In' : m === 'playoff' && fuori(D, io) ? 'Out' : stima(m, s[m])}${fatte ? mossa(s[m], s0[m]) : ''}</dd><dt>${{ playoff: 'Make the playoffs', division: 'Win the division', primo: 'Get the No. 1 seed', titolo: 'Win the Super Bowl' }[m]}</dt></div>`).join('')}</dl>
        ${gia.length ? `<div class="cp-tue"><b>Your picks</b>${gia.map(g => `<div class="cp-scelta">${bottone(g, 'a', scelte.get(g.id))}<span>at</span>${bottone(g, 'h', scelte.get(g.id))}</div>`).join('')}</div>` : ''}
        ${tutti.length ? `<div class="cp-tabella" style="--altre:${Math.max(0, mete.length - 1)}">
            <h3>Week ${D.week}: what the ${esc(n)} need</h3>
            ${settimana.length ? `<div class="cp-capo" aria-hidden="true"><span></span><span></span><span>${NOMI[mete[0]]}: if it goes wrong, if it goes right</span>${mete.slice(1).map(m => `<span>${NOMI[m]}</span>`).join('')}</div><ol>${settimana.map(riga).join('')}</ol>` : `<p class="pm-note">No game left this week changes much for the ${esc(n)}.</p>`}
            ${settimana.length && restano > 0 ? `<p class="pm-note">The other ${restano === 1 ? 'game' : `${restano} games`} this week barely move${restano === 1 ? 's' : ''} the ${esc(n)}.</p>` : ''}
            ${dopo.length ? `<details class="cp-dopo"><summary>After this week: ${dopo.length} more game${dopo.length === 1 ? '' : 's'} that matter</summary><ol>${dopo.map(riga).join('')}</ol></details>` : ''}
        </div>` : `<p class="pm-note">Nothing left on the schedule changes much for the ${esc(n)}.</p>`}`;
}

export const notaCorsa = `<p class="pm-note">The games left are played 20,000 times with ESPN’s power ratings and the official tiebreakers, so these numbers can be a few points off ESPN’s own. Tap a team to decide a game yourself; tap it again to undo.</p>`;

/** La striscia che ricorda i vincitori scelti e li toglie. */
export const barraHTML = (D, scelte) => (scelte.size ? `<div class="cp-barra"><span>${scelte.size === 1 ? '1 game' : `${scelte.size} games`} decided by you: ${esc(elenco(D.aperte.filter(g => scelte.has(g.id)).slice(0, 4).map(g => nick(squadra(g, scelte.get(g.id))))))}${scelte.size > 4 ? ' and more' : ''}</span><button type="button" data-cp-azzera>Clear all</button></div>` : '');

/* ─── Le partite della settimana: chi ci guadagna ──────────────────────── */

const SPOSTATE = 4;
/** Chi sale di piu' se vince `chi`, su una meta. */
const salgono = (R, g, chi, m) => SIGLE.map(a => { const l = R.leva(g.id, a, m); return l?.vera && { a, m, d: l[chi] - R.sq[a][m] }; }).filter(x => x && x.d >= 1).sort((x, y) => y.d - x.d);
export function giornataHTML(D, R, R0, scelte, week) {
    // si parla di playoff; dove la partita non li muove, di division e poi di primo posto
    const legge = (R) => D.aperte.filter(g => g.week === week).map(g => {
        const m = ['playoff', 'division', 'primo'].find(k => ['h', 'a'].some(c => salgono(R, g, c, k).length));
        return { g, m, h: m ? salgono(R, g, 'h', m) : [], a: m ? salgono(R, g, 'a', m) : [] };
    });
    // l'ordine e' quello senza scelte: le tessere non si spostano sotto il dito
    const dati = legge(R), prima = scelte.size ? legge(R0) : dati, posto = Object.fromEntries(prima.map(x => [x.g.id, x]));
    const peso = (x) => [...x.h, ...x.a].reduce((s, y) => s + y.d, 0) + (x.m === 'playoff' ? 1000 : x.m ? 500 : 0);
    dati.sort((x, y) => peso(posto[y.g.id]) - peso(posto[x.g.id]));
    const meta = (x, chi) => {
        const { g, m } = x, a = squadra(g, chi), v = x[chi], scelto = scelte.get(g.id);
        return `<div class="cp-meta"><button type="button" class="cp-lato cp-lato--${chi}" data-cp-gara="${esc(g.id)}" data-cp-chi="${chi}" aria-pressed="${scelto === chi}" aria-label="${esc(`${nick(a)} win`)}">${logoNfl(a)}<span><b>${esc(nick(a))}</b><small>${rec(D.voci[a])}</small></span></button>
            ${scelto || !m ? '' : `<p>${v.length ? `${v.slice(0, SPOSTATE).map(y => `<span${ttAttr({ occhiello: `If the ${nick(a)} win`, titolo: `${nick(y.a)} ${perc(R.sq[y.a][m] + y.d)}`, righe: [[`${NOMI[m]} now`, perc(R.sq[y.a][m])]] })}>${logoNfl(y.a)}+${Math.round(y.d)}</span>`).join('')}${m === 'playoff' ? '' : `<em>${m === 'primo' ? 'No. 1 seed' : 'division'}</em>`}` : '<em>Nobody gains</em>'}</p>`}</div>`;
    };
    const tessera = (x) => `<article class="cp-gara${scelte.has(x.g.id) ? ' is-scelta' : ''}" style="${coloriPartita({ home: { abbr: x.g.home }, away: { abbr: x.g.away } })}">
        <small class="cp-quando">${x.g.state === 'in' ? 'Playing now' : esc(oraItaliana(x.g.date))}${scelte.has(x.g.id) ? '' : `. ${esc(nick(R.vince(x.g.id) >= 50 ? x.g.home : x.g.away))} win ${Math.round(Math.max(R.vince(x.g.id), 100 - R.vince(x.g.id)))}% of the time`}</small>${meta(x, 'a')}${meta(x, 'h')}</article>`;
    const pesano = dati.filter(x => posto[x.g.id].m), altre = dati.filter(x => !pesano.includes(x));
    return `<div class="cp-gare">${pesano.map(tessera).join('')}</div>${altre.length ? `<h3 class="cp-ferme">${altre.length === 1 ? 'This one barely moves' : `These ${altre.length} barely move`} the race</h3><div class="cp-gare">${altre.map(tessera).join('')}</div>` : ''}`;
}

/* ─── Le 32 squadre: probabilita' e posti ──────────────────────────────── */

const COLONNE = ['playoff', 'division', 'primo', 'titolo'];
export function legaHTML(D, R, R0, scelte, vista, io) {
    const mosse = scelte.size > 0;
    const riga = (a) => {
        const s = R.sq[a], s0 = R0.sq[a], out = fuori(D, a);
        const cella = (m) => { const certo = m === 'playoff' ? (dentro(D, a) ? 'In' : out ? 'Out' : '') : m === 'division' && perDivision(D, a) ? 'Won' : ''; if (out && !certo) return '<td class="cp-q is-zero">–</td>'; return `<td class="cp-q${certo ? ` is-${certo.toLowerCase()}` : ''}${!certo && s[m] < .5 ? ' is-zero' : ''}">${certo || stima(m, s[m])}${mosse && !certo ? mossa(s[m], s0[m]) : ''}</td>`; };
        return `<tr class="${out ? 'is-fuori' : ''}${a === io ? ' is-io' : ''}"><th scope="row"><button type="button" data-cp-squadra="${a}">${logoNfl(a)}<b>${esc(nick(a))}</b><small>${rec(D.voci[a])}</small></button></th>${COLONNE.map(cella).join('')}${s.semi.map((q, i) => `<td class="cp-posto"${q >= .5 ? ttAttr({ occhiello: `${nick(a)}, No. ${i + 1} seed`, titolo: perc(q) }) : ''}>${q >= 1 ? `<i style="--q:${Math.sqrt(q / 100).toFixed(3)}" class="${i ? i < 4 ? 'is-div' : 'is-wc' : 'is-uno'}"></i>` : ''}</td>`).join('')}</tr>`;
    };
    const ordine = (m) => (x, y) => R.sq[y][m] - R.sq[x][m] || R.sq[y].playoff - R.sq[x].playoff || (D.voci[x]?.seed ?? 99) - (D.voci[y]?.seed ?? 99);
    // dentro la conference: prima chi e' piu' in alto in media, cosi' i pallini scendono in diagonale
    const alto = (a) => R.sq[a].semi.reduce((t, q, i) => t + q * (8 - i), 0);
    const tavola = (c) => {
        const sue = SIGLE.filter(a => NFL_TEAMS[a].conf === c);
        const corpo = vista === 'division' ? DIVISIONI.map(d => `<tbody><tr class="cp-div"><th colspan="12" scope="rowgroup">${c} ${d}</th></tr>${sue.filter(a => NFL_TEAMS[a].division === `${c} ${d}`).sort(ordine('division')).map(riga).join('')}</tbody>`).join('')
            : `<tbody>${sue.sort((x, y) => alto(y) - alto(x) || ordine('playoff')(x, y)).map(riga).join('')}</tbody>`;
        return `<table class="cp-lega"><thead><tr><th scope="col">${c}</th>${COLONNE.map(m => `<th scope="col">${NOMI[m]}</th>`).join('')}${[1, 2, 3, 4, 5, 6, 7].map(i => `<th scope="col" class="cp-posto">${i === 1 ? '<span>Seed</span>' : ''}${i}</th>`).join('')}</tr></thead>${corpo}</table>`;
    };
    return tavola('AFC') + tavola('NFC');
}

/** La testata della pagina: quanti posti restano e chi se li gioca. */
export function apertaHTML(D, R) {
    const liberi = 14 - SIGLE.filter(a => dentro(D, a)).length, inBilico = SIGLE.filter(a => R.sq[a].playoff > 8 && R.sq[a].playoff < 92).sort((x, y) => Math.abs(R.sq[x].playoff - 50) - Math.abs(R.sq[y].playoff - 50));
    const w = D.aperte.filter(g => g.week === D.week).length;
    return `<div class="na-hero cp-hero"><svg viewBox="0 0 860 260" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g class="nh-schema"><path d="M300 30H400V80H500M300 130H400V80M300 180H400V230M300 232H400V206H500M500 80V143H620M500 206V143M620 143H700"/><path d="M700 143l16-26h64l16 26-16 26h-64z"/></g></svg>
        <div class="na-hero-in"><div><p>NFL playoff race, Week ${D.week}</p><h1>${liberi > 0 ? `${liberi === 1 ? 'One spot is' : `${liberi} spots are`} still open.` : 'All 14 spots are taken.'}</h1>
        <p class="na-hero-sotto">${inBilico.length ? `${inBilico.length === 1 ? 'Only the' : 'The'} ${esc(elenco(inBilico.slice(0, 5).map(a => `${nick(a)} (${perc(R.sq[a].playoff)})`)))} ${inBilico.length > 1 ? 'are' : 'is'} closest to the line. ` : ''}${D.aperte.length} games left, ${w} of them this week.</p></div></div></div>`;
}
export { testa, nick, numeri };
