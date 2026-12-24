/**
 * Pagina squadra NFL, linguetta Schedule. In cima il profilo della stagione (profilo-stagione.js) o,
 * col selettore, le avversarie a cerchi (cartogramma-avversarie.js) e la mappa dei viaggi
 * (mappa-viaggi.js); poi gli avversari in fila per percentuale di vittorie, e l'elenco. L'elenco resta una tabella con `tr.pp-game-row` e
 * `td.pp-opp`: le legge il dettaglio partita di nfl-team-page.js. Le caselle settimana per
 * settimana stanno in Home. CSS `.cl2-*`.
 */
import { testa, nick, logoSvg, logoNfl } from './hub-nfl.js?v=3';
import { mappaHTML, legaMappa, estero, pulitaCitta, primo } from './mappa-viaggi.js?v=2';
import { profiloHTML, fraseProfilo } from './profilo-stagione.js?v=2';
import { avversarieHTML, avversarieCasaHTML, legaAvversarie } from './cartogramma-avversarie.js?v=2';
import { forzaOra, servePrima, postiReparti } from '../data/nfl-analysis.js?v=2';
import { getTeamStats } from '../data/nfl-team-stats.js?v=860';
import { esc } from '../data/player-search-core.js?v=634';
import { vivo } from './squadra-nfl.js?v=3';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';

const f1 = (n) => n.toFixed(1), G = 864e5, ROMA = { timeZone: 'Europe/Rome' };
const th = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const giorno = (d, o = { month: 'short', day: 'numeric' }) => (d ? new Date(d).toLocaleDateString('en-US', { ...o, ...ROMA }) : '');
const GIRO = (g) => ({ 'Wild Card Round': 'Wild Card', 'Divisional Round': 'Divisional', 'Conference Championship': 'Conference', 'Conference Championships': 'Conference' }[g.weekText] || g.weekText || 'Playoffs');
const SIGLA = { 'Wild Card': 'WC', Divisional: 'DIV', Conference: 'CONF', 'Super Bowl': 'SB' };
// giorni contati sulla data americana: in Italia le partite di notte cadono il giorno dopo
const dataET = (d) => Date.parse(new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
const sett = (g) => (g.seasonType === 3 ? GIRO(g) : `Week ${g.weekNum}`), citta = (a) => NFL_TEAMS[a]?.name || a;

/** Le partite in ordine, con scarto, esito, riposo e forza dell'avversario. */
function partite({ live, ctx, teams, corrente }) {
    const per = new Map((ctx?.opponents || []).map(o => [o.week, o])), CL = new Map((live?.standings || []).flatMap(c => c.entries || []).map(e => [e.abbr, e]));
    // senza calendario ESPN restano settimana, avversario e punteggio dai file
    const base = live?.fullSchedule?.length ? live.fullSchedule : (ctx?.opponents || []).map(o => ({ seasonType: 2, weekNum: o.week, opp: o.opp, homeAway: o.home ? 'home' : 'away', completed: o.result != null, score: o.pf, oppScore: o.pa }));
    const v = base.filter(g => g.opp).map(g => {
        const o = g.seasonType === 2 ? per.get(g.weekNum) : null, viva = !g.completed && g.state === 'in' && g.score != null, punti = (g.completed || viva) && g.score != null && g.oppScore != null, m = punti ? g.score - g.oppScore : null;
        const e = CL.get(g.opp), r = e?.wins != null ? { w: e.wins, l: e.losses, t: e.ties || 0 } : (o?.record || teams?.[g.opp]?.record), n = r ? r.w + r.l + (r.t || 0) : 0;
        const ra = o?.ranks || teams?.[g.opp]?.ranks;
        return { ...g, viva, punti, m, esito: punti && !viva ? (m > 0 ? 'W' : m < 0 ? 'L' : 'T') : null, casa: g.homeAway === 'home', rec: r, forza: n ? (r.w + (r.t || 0) / 2) / n : null, def: ra?.defense?.papg ?? null, att: ra?.offense?.ppg ?? null, papg: (o?.def || teams?.[g.opp]?.defense)?.papg ?? null, fpaWR: o?.fpa?.WR || null };
    }).sort((a, b) => (a.seasonType - b.seasonType) || (a.weekNum || 0) - (b.weekNum || 0) || new Date(a.date) - new Date(b.date));
    let prec = null, w = 0, l = 0, t = 0;
    for (const g of v) {
        if (g.seasonType >= 2) { if (prec?.date && g.date) g.riposo = Math.round((dataET(g.date) - dataET(prec.date)) / G); prec = g; }
        if (g.seasonType === 2 && g.esito) { g.esito === 'W' ? w++ : g.esito === 'L' ? l++ : t++; g.dopo = `${w}–${l}${t ? `–${t}` : ''}`; }
    }
    return v;
}
const punteggio = (g) => `${g.score}–${g.oppScore}`, contro = (g) => `${g.casa ? 'vs' : 'at'} ${citta(g.opp)}`;
const punta = (g) => ttAttr({ occhiello: [estero(g) && 'International game', sett(g), giorno(g.date, { weekday: 'short', month: 'short', day: 'numeric' })].filter(Boolean).join(', '), titolo: `${g.esito ? `${g.esito} ${punteggio(g)} ` : ''}${contro(g)}`, righe: [g.rec && ['Opponent record', `${g.rec.w}–${g.rec.l}${g.rec.t ? `–${g.rec.t}` : ''}`], g.posto && ['Strength', `${th(g.posto)} of 32, ${g.voto > 0 ? '+' : ''}${g.voto.toFixed(1)} points`], g.riposo && ['Days since last game', g.riposo]].filter(Boolean), piede: g.punti && g.eventId ? 'Select for the box score' : '' });
const apri = (g) => (g.punti && g.eventId ? ` data-sn-gara="${esc(g.eventId)}" class="cl2-gara apre"` : ' class="cl2-gara"');

/** Gli avversari per percentuale di vittorie: chi e' stato battuto, chi no, chi manca. */
function forza(V, W, corrente) {
    const v = V.filter(g => g.seasonType >= 2 && g.forza != null), lg = W < 640 ? 24 : 34, X0 = W < 640 ? 0 : 128, x = (f) => X0 + lg / 2 + 4 + f * (W - X0 - lg - 8);
    const corsie = [['W', 'Beat'], ['L', 'Lost to'], ['T', 'Tied'], [null, 'Still to play']].map(([e, t]) => [t, v.filter(g => (e ? g.esito === e : !g.esito)), e]).filter(c => c[1].length);
    if (!v.length) return '';
    let y = 0, d = '';
    for (const [t, l, e] of corsie) {
        const posti = []; for (const g of [...l].sort((a, b) => b.forza - a.forza)) { const X = x(g.forza); let r = 0; while (posti.some(o => o.r === r && Math.abs(o.X - X) < lg + 6)) r++; posti.push({ g, X, r }); }
        const righe = Math.max(...posti.map(p => p.r)) + 1, h = righe * (lg + 8) + (W < 640 ? 42 : 26), y0 = y + (W < 640 ? 28 : 10);
        d += `<g>${y ? `<path d="M0,${f1(y)}H${W}" class="cl2-riga"/>` : ''}<text x="0" y="${f1(W < 640 ? y + 17 : y + h / 2)}" dy="${W < 640 ? 0 : '.35em'}" class="forte">${t} <tspan class="quanti">${l.length}</tspan></text>${posti.map(({ g, X, r }) => { const cy = y0 + lg / 2 + 3 + r * (lg + 8); return `<g${apri(g)}${punta(g)}><circle cx="${f1(X)}" cy="${f1(cy)}" r="${lg / 2 + 3}" class="${e === 'W' ? 'vinta' : e ? 'persa' : 'futura'}"/>${logoSvg(g.opp, X - lg / 2, cy - lg / 2, lg)}</g>`; }).join('')}</g>`; y += h;
    }
    const tacche = [0, .25, .5, .75, 1].map(f => `<path d="M${f1(x(f))},0V${f1(y)}" class="${f === .5 ? 'cl2-meta' : 'cl2-riga'}"/><text x="${f1(x(f))}" y="${f1(y + 18)}" text-anchor="${W < 640 && !f ? 'start' : W < 640 && f === 1 ? 'end' : 'middle'}">${f === .5 ? '.500' : f === 1 ? '1.000' : f ? String(f).slice(1).padEnd(4, '0') : '.000'}</text>`).join('');
    const R = (f) => { const q = v.filter(g => g.esito && f(g)), n = (e) => q.filter(g => g.esito === e).length; return q.length ? `${n('W')}–${n('L')}${n('T') ? `–${n('T')}` : ''}` : null; }, forti = R(g => g.forza > .5), altri = R(g => g.forza <= .5);
    const frase = forti && altri ? `${forti} against winning teams, ${altri} against everyone else.` : forti ? `${forti}, all against winning teams.` : altri ? `${altri}, without facing a winning team${corrente ? ' yet' : ''}.` : 'How strong the opponents are.';
    return { frase, html: `<svg class="cl2-svg cl2-forza" width="${W}" height="${f1(y + 24)}" viewBox="0 0 ${W} ${f1(y + 24)}" role="img" aria-label="${esc(corsie.map(([t, l]) => `${t}: ${l.map(g => nick(g.opp)).join(', ')}`).join('. '))}">${tacche}${d}</svg><p class="pm-note">Left to right: opponent's winning percentage${corrente ? ' as of today' : ' at the end of the season'}.</p>` };
}

function elenco(V, preseason) {
    const ora = (g) => { const d = g.date ? new Date(g.date) : null; if (!d || Number.isNaN(+d)) return '–'; if (g.timeValid === false) return 'Time TBD'; return `<b>${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', ...ROMA })}</b><small>${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} ET${g.tv ? `<span class="cl2-tv">, </span><span>${esc(g.tv)}</span>` : ''}</small>`; };
    const riga = (g) => { const reg = g.seasonType >= 2, dett = [g.att != null && `offense ${th(g.att)}`, g.def != null && `defense ${th(g.def)}`].filter(Boolean).join(', '), wr = g.fpaWR?.pgLeague ?? g.fpaWR?.pgHalf;
        const tt = reg && (g.papg != null || wr != null) ? ttAttr({ titolo: citta(g.opp), righe: [g.papg != null && ['Points allowed per game', `${f1(g.papg)}${g.def != null ? ` (${th(g.def)})` : ''}`], wr != null && ['Fantasy points to WRs per game', `${f1(wr)}${g.fpaWR.rank != null ? ` (${th(g.fpaWR.rank)} most)` : ''}`]].filter(Boolean) }) : '';
        return `<tr class="${g.punti && g.eventId ? 'pp-game-row' : ''}${g.esito === 'W' ? ' vinta' : ''}${g.punti ? '' : ' futura'}"${g.punti && g.eventId ? ` data-event-id="${esc(g.eventId)}"` : ''}>
            <td class="cl2-sett">${g.seasonType === 3 ? esc(GIRO(g)) : g.seasonType === 1 ? preseason(g).replace(/^Wk /, '') : g.weekNum}</td>
            <td class="cl2-data">${giorno(g.date, { weekday: 'short', month: 'short', day: 'numeric' }) || '–'}</td>
            <td class="pp-opp"><span class="cl2-chi">${logoNfl(g.opp)}<span><i>${g.casa ? 'vs' : 'at'}</i> <b>${esc(nick(g.opp))}</b>${reg && g.rec ? ` <i>(${g.rec.w}–${g.rec.l}${g.rec.t ? `–${g.rec.t}` : ''})</i>` : ''}</span></span>${estero(g) ? `<small class="cl2-dove">International, ${esc(pulitaCitta(g.citta))}, ${estero(g)}</small>` : g.neutro && g.citta ? `<small class="cl2-dove">in ${esc(g.citta)}</small>` : ''}<small class="cl2-sotto">${giorno(g.date, { weekday: 'short', month: 'short', day: 'numeric' })}</small></td>
            <td class="cl2-esito">${g.viva ? `<b>${punteggio(g)}</b><small>Live</small>` : g.punti ? `<b>${g.esito} ${punteggio(g)}</b>${g.ot ? '<small>Overtime</small>' : ''}${g.dopo ? `<small class="cl2-sotto">${g.dopo} so far</small>` : ''}` : ora(g)}</td>
            <td class="cl2-dopo">${g.dopo || ''}</td>
            <td class="cl2-forti"${tt}>${reg && dett ? dett[0].toUpperCase() + dett.slice(1) : ''}</td>
            <td class="cl2-riposo">${g.riposo ? `${g.riposo}${g.riposo <= 5 ? '<small>short week</small>' : ''}` : ''}</td></tr>`; };
    const gruppo = (t, titolo) => { const l = V.filter(g => g.seasonType === t); if (!l.length) return ''; const r = l.some(g => g.punti), pre = t === 1;
        return `<h3 class="nfl-sched-group">${titolo}</h3><div class="pm-table-wrap"><table class="pm-table pp-table nfl-cal-clickable nfl-cal-baked cl2-tab${pre ? ' cl2-pre' : ''}"><thead><tr><th>${t === 3 ? 'Round' : 'Week'}</th><th class="cl2-data">Date</th><th>Opponent</th><th class="cl2-esito">${r ? 'Result' : 'Kickoff'}</th><th class="cl2-dopo">${t === 2 ? 'Record' : ''}</th><th class="cl2-forti">${pre ? '' : 'Opponent ranks'}</th><th class="cl2-riposo">${pre ? '' : 'Days of rest'}</th></tr></thead><tbody>${l.map((g, i) => (t === 2 && i && g.weekNum - l[i - 1].weekNum === 2 ? `<tr class="cl2-riposa"><td class="cl2-sett">${g.weekNum - 1}</td><td class="cl2-data"></td><td>Bye week</td><td class="cl2-esito"></td><td class="cl2-dopo"></td><td class="cl2-forti"></td><td class="cl2-riposo"></td></tr>` : '') + riga(g)).join('')}</tbody></table></div>`; };
    return gruppo(3, 'Postseason') + gruppo(2, 'Regular season') + gruppo(1, 'Preseason');
}

// senza voti resta la percentuale di vittorie, sulla stessa scala
const pesa = (T, voti) => T.forEach(g => { const v = voti?.[g.opp]; g.voto = v ? v.tot : ((g.forza ?? .5) - .5) * 20; g.posto = v?.posto; });
// una squadra grigia (Raiders) non si distinguerebbe dalle sconfitte: vince in bianco, o nero col tema chiaro
const pagina = (abbr) => { const t = (vivo(abbr).css.match(/#([0-9a-f]{6})/i)?.[1].match(/../g) || []).map(x => parseInt(x, 16)); return `cl2-pagina${t.length && Math.max(...t) - Math.min(...t) < 24 ? ' cl2-grigia' : ''}`; };

/** Il profilo della stagione: quanto e' forte oggi ogni avversaria (conta anche l'anno prima a inizio stagione). */
function capitoloProfilo(V, W, voti, dati, comandi) {
    const T = V.filter(g => g.seasonType >= 2), noi = nick(dati.abbr); if (T.length < 2) return '';
    pesa(T, voti);
    return `<section class="nh-cap tappa-cap">${testa(`${dati.year} schedule`, fraseProfilo(T, dati.corrente), { comandi })}<p class="tappa-sommario">The line rises when the opponent is strong: how many points better or worse than an average team it is ${dati.corrente ? 'today' : 'over the season'}. Filled circles are ${esc(noi)} wins.</p>${profiloHTML(T, W, { abbr: dati.abbr, noi: voti?.[dati.abbr]?.tot, apri, punta })}${servePrima(dati.teams) && dati.corrente && voti ? '<p class="pm-note">Early in the season last year still counts, less with every game, and is gone after eight.</p>' : ''}</section>`;
}
const VISTE = [['profilo', 'Season'], ['avversarie', 'Opponents'], ['viaggi', 'Travel map']];

export function disegnaCalendario(box, dati) {
    if (!box) return;
    const V = partite(dati), noi = nick(dati.abbr), c = dati.corrente;
    if (!V.length) { box.innerHTML = `<section class="nh-cap" data-calendario="1">${testa('Schedule', `No ${dati.year} schedule for the ${noi} yet.`)}</section>`; return; }
    const manca = V.filter(g => g.seasonType === 2 && !g.punti).length, prossima = V.find(g => g.seasonType >= 2 && !g.punti);
    const pag = pagina(dati.abbr);
    box.innerHTML = `<div class="${pag}"></div><section class="pm-block pp-block nh-cap ${pag}" data-calendario="1">${testa('Every game', c && prossima ? `Next: ${prossima.casa ? 'the' : 'at the'} ${nick(prossima.opp)}, ${giorno(prossima.date, { weekday: 'long', month: 'long', day: 'numeric' })}.` : 'Open a game for the box score.')}${elenco(V, dati.preseason)}<p class="pm-note">Open a played game for box score and drives. Dates and times are Italian, Eastern time below. Ranks: 1st is the most points scored, or the fewest allowed.</p></section>`;
    const grafici = box.firstElementChild; let largo = 0, voti = forzaOra(dati.teams);
    // la scheda delle avversarie parte dalla prossima, o dalla piu' forte a stagione finita
    const T = V.filter(g => g.seasonType >= 2), forte = () => T.reduce((m, g, i) => (g.voto > T[m].voto ? i : m), 0);
    box._avv = { T, noi, k: T.findIndex(g => !g.punti), posti: undefined };
    let chiesti = false; const chiediPosti = () => { if (chiesti) return; chiesti = true; postiReparti(+dati.year).then(d => { if (!grafici.isConnected) return; Object.assign(box._avv, d); if (box._avv.k < 0) box._avv.k = forte(); if (box._vista === 'avversarie') box._ridisegna(); }).catch(() => {}); };
    // disegnati sulla larghezza vera: quando cambia si rifanno loro, non l'elenco, che puo' avere una partita aperta
    const disegna = () => {
        const W = box.clientWidth || box.closest('.nfl-team-inner')?.clientWidth || 1000; if (Math.abs(W - largo) < 8) return; largo = W;
        const vista = box._vista || 'profilo', comandi = `<div class="an-avg-toggle" role="group" aria-label="View">${VISTE.map(([k, n]) => `<button type="button" class="an-avg-pill${k === vista ? ' active' : ''}" aria-pressed="${k === vista}" data-vista="${k}">${n}</button>`).join('')}</div>`, profilo = capitoloProfilo(V, W, voti, dati, comandi);
        const F = forza(V, W, c); if (vista === 'avversarie') chiediPosti();
        grafici.innerHTML = `${vista === 'viaggi' ? mappaHTML(V, W, { abbr: dati.abbr, year: dati.year, corrente: c, apri, punta, comandi }) : vista === 'avversarie' ? avversarieHTML(T, W, { ...box._avv, year: dati.year, corrente: c, comandi }) : profilo}${F ? `<section class="nh-cap">${testa('Who they faced', F.frase)}${F.html}</section>` : ''}`;
    };
    box._ridisegna = () => { largo = 0; disegna(); };
    disegna(); bindTooltipRicco(box); legaMappa(box); legaAvversarie(box);
    // a inizio stagione serve anche l'anno prima: arriva dopo e il grafico si rifa'
    if (servePrima(dati.teams) || !dati.teams) getTeamStats(dati.year - 1).then(s => { const v = forzaOra(dati.teams, s?.teams); if (v && grafici.isConnected) { voti = v; box._ridisegna(); } }).catch(() => {});
    box._osserva?.disconnect(); (box._osserva = new ResizeObserver(() => { if (box.clientWidth) disegna(); })).observe(box);
}

/** In Home, sotto la prossima partita: tutte le avversarie a cerchi, in ordine di calendario. */
export function disegnaCalendarioHome(box, dati) {
    if (!box) return;
    const V = partite(dati), T = V.filter(g => g.seasonType >= 2); if (T.length < 2) { box.innerHTML = ''; return; }
    const pre = V.filter(g => g.seasonType === 1 && g.esito).map(g => `${primo(g)} ${g.casa ? 'vs' : 'at'} ${nick(g.opp)}`).join(', ');
    box.innerHTML = `<h3 class="sn-sotto">The schedule<span>${T.filter(g => g.punti).length} played, ${T.filter(g => !g.punti).length} to go</span></h3><div class="avv avv-casa ${pagina(dati.abbr)}"></div>`;
    const dove = box.lastElementChild; let largo = 0; pesa(T, forzaOra(dati.teams));
    box._avv = { T, noi: nick(dati.abbr), k: -1, posti: undefined, pre, casa: true };
    const disegna = () => { const W = box.clientWidth || 1000; if (Math.abs(W - largo) < 8) return; largo = W; dove.innerHTML = avversarieCasaHTML(T, W, box._avv); };
    const rifai = () => { if (!dove.isConnected) return; largo = 0; disegna(); };
    disegna(); legaAvversarie(box);
    postiReparti(+dati.year).then(d => { Object.assign(box._avv, d); rifai(); }).catch(() => {});
    if (servePrima(dati.teams) || !dati.teams) getTeamStats(dati.year - 1).then(s => { const v = forzaOra(dati.teams, s?.teams); if (v) { pesa(T, v); rifai(); } }).catch(() => {});
    new ResizeObserver(() => { if (box.clientWidth) disegna(); }).observe(box);
}
