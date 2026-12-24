/**
 * Pagina squadra NFL, linguetta Franchise: Super Bowl, premi, stagioni con le
 * epoche dei quarterback, la mappa delle scelte al draft e gli scambi a due
 * facce. Dati: honors.json (ESPN), draft e scambi nflverse. CSS `.fr-*`.
 */
import { testa, nick, logoNfl } from './hub-nfl.js?v=2';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=633';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { canonAbbr } from '../data/nfl-schedule.js?v=560';
import { getTeamDraftHistory } from '../data/context-score.js?v=688';
import { getTeamTrades } from '../data/nfl-team-profile-extra.js?v=537';

const stretto = () => matchMedia('(max-width: 600px)').matches;
const n1 = (v) => (+v).toFixed(1);
const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const conta = (n, s, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;
const cap = (titolo, frase, corpo) => `<section class="pm-block pp-block nh-cap fr-cap">${testa(titolo, frase)}${corpo}</section>`;

/* Stessa tavola di sections/nfl-honors.js: le vecchie citta' portano alla franchigia di oggi. */
const FRANCHIGIA = {
    'Baltimore Colts': 'IND', 'Houston Oilers': 'TEN', 'Tennessee Oilers': 'TEN', 'Oakland Raiders': 'LV', 'Los Angeles Raiders': 'LV',
    'Los Angeles Rams': 'LAR', 'St. Louis Rams': 'LAR', 'San Diego Chargers': 'LAC', 'St. Louis Cardinals': 'ARI', 'Phoenix Cardinals': 'ARI', 'Boston Patriots': 'NE',
};
const fr = (t) => (t ? canonAbbr(FRANCHIGIA[t.name] || ({ OAK: 'LV', SD: 'LAC', WSH: 'WAS', LA: 'LAR' })[t.abbr] || t.abbr) : null);
// ESPN segna Unitas ai Chiefs: i due premi li vinse coi Colts
const SBAGLIATE = { 'Johnny Unitas': 'IND' };
let _honors; const honors = () => (_honors ??= fetch('data/nfl/honors.json').then(r => (r.ok ? r.json() : null)).catch(() => { _honors = null; return null; }));

/* ─── Super Bowl: i numeri romani ──────────────────────────────────────── */

function superBowl(A, stagioni) {
    const v = stagioni.filter(s => s.superBowl).map(s => ({ y: s.season, sb: s.superBowl, vinto: fr(s.superBowl.winner) === A, perso: fr(s.superBowl.loser) === A, mvp: s.awards?.find(a => /Super Bowl MVP/.test(a.name))?.winners?.[0] })).filter(x => x.vinto || x.perso);
    const vinti = v.filter(x => x.vinto), persi = v.filter(x => x.perso), n = nick(A), romano = (x) => esc((x.sb.title || '').replace('Super Bowl ', '')), ris = (x) => { const a = x.vinto ? x.sb.winner : x.sb.loser, b = x.vinto ? x.sb.loser : x.sb.winner; return `${a.score}–${b.score} ${x.vinto ? 'over' : 'against'} the ${esc(nick(fr(b)))}`; };
    const frase = vinti.length ? `${conta(vinti.length, 'Super Bowl')} won in ${conta(v.length, 'trip')}, the last after the ${vinti[0].y} season.` : persi.length ? `${conta(persi.length, 'trip')} to the Super Bowl, no win yet. The last was after the ${persi[0].y} season.` : `The ${n} have never played in a Super Bowl.`;
    return cap('Super Bowls', frase, v.length ? `
        ${vinti.length ? `<ol class="fr-titoli">${vinti.map(x => `<li><strong>${romano(x)}</strong><b>${x.y} season</b><span>${ris(x)}</span>${x.mvp?.name ? `<small>MVP ${esc(x.mvp.name)}</small>` : ''}</li>`).join('')}</ol>` : ''}
        ${persi.length ? `<ul class="fr-persi">${vinti.length ? '<li>Lost</li>' : ''}${persi.map(x => `<li><b>${romano(x)}</b> <span>${x.y}, ${ris(x)}</span></li>`).join('')}</ul>` : ''}` : '');
}

/* ─── I premi: una faccia per vincitore ────────────────────────────────── */

const CORTI = { 'Super Bowl MVP': 'Super Bowl MVP', 'NFL MVP': 'MVP', 'NFL Offensive Player of the Year': 'Offensive Player', 'NFL Defensive Player of the Year': 'Defensive Player', 'NFL Offensive Rookie of the Year': 'Offensive Rookie', 'NFL Defensive Rookie of the Year': 'Defensive Rookie', 'NFL Coach of the Year': 'Coach', 'NFL Comeback Player of the Year': 'Comeback Player', 'Walter Payton NFL Man of the Year': 'Man of the Year' };
const PESO = ['MVP', 'Super Bowl MVP', 'Defensive Player', 'Offensive Player', 'Offensive Rookie', 'Defensive Rookie', 'Coach', 'Comeback Player', 'Man of the Year'];

function premi(A, stagioni) {
    const chi = new Map();
    for (const s of stagioni) for (const a of s.awards || []) for (const w of a.winners || []) {
        if (!w.name || (SBAGLIATE[w.name] || fr(w.team)) !== A) continue;
        const p = chi.get(w.name) || chi.set(w.name, { name: w.name, foto: null, premi: {}, n: 0, ultimo: 0 }).get(w.name), k = CORTI[a.name] || a.name;
        (p.premi[k] ||= []).push(s.season); p.n++; p.foto ||= w.headshot; p.ultimo = Math.max(p.ultimo, s.season);
    }
    const forza = (p) => Object.entries(p.premi).reduce((t, [k, v]) => t + v.length * (10 - PESO.indexOf(k)), 0), v = [...chi.values()].sort((a, b) => forza(b) - forza(a) || b.ultimo - a.ultimo), n = v.reduce((t, p) => t + p.n, 0);
    if (!v.length) return '';
    const iniz = (t) => t.split(' ').map(x => x[0]).slice(0, 2).join('');
    const riga = (p) => Object.entries(p.premi).sort((a, b) => PESO.indexOf(a[0]) - PESO.indexOf(b[0])).map(([k, y]) => `<span><b>${esc(k)}</b> ${y.sort().join(', ')}</span>`).join('');
    const top = v.slice(0, 4), resto = v.slice(4), piu = [...v].sort((a, b) => b.n - a.n)[0];
    return cap('Award winners', `${conta(n, 'major award')} since 1966.${piu.n > 1 ? ` ${piu.name} has ${piu.n} of them.` : ''}`,
        `<ul class="fr-facce">${top.map(p => `<li>${p.foto ? `<img src="${esc(p.foto)}" alt="" loading="lazy">` : `<i>${esc(iniz(p.name))}</i>`}<div><strong>${esc(p.name)}</strong>${riga(p)}</div></li>`).join('')}</ul>
        ${resto.length ? `<ul class="fr-albo">${resto.map(p => `<li><strong>${esc(p.name)}</strong>${riga(p)}</li>`).join('')}</ul>` : ''}`);
}

/* ─── Stagioni sopra e sotto il pari, con le epoche dei quarterback ────── */

function stagioniHTML(trend) {
    const v = (trend || []).filter(s => s.record).sort((a, b) => a.year - b.year); if (v.length < 3) return '';
    const N = stretto(), W = N ? 380 : 1000, H = N ? 330 : 380, B = 64, T = 24, d = (s) => s.record.w - s.record.l, max = Math.max(4, ...v.map(s => Math.abs(d(s)))), su = Math.max(3, ...v.map(d)), giu = Math.max(3, ...v.map(s => -d(s)));
    const k = (H - T - B - 44) / (su + giu), zero = T + 20 + su * k, c = W / v.length, l = Math.min(64, c * .62), rec = (r) => `${r.w}\u2060–\u2060${r.l}${r.t ? `\u2060–\u2060${r.t}` : ''}`;   // unito: a capo non si spezza
    const epoche = []; v.forEach((s, i) => { const q = s.qb || '—', u = epoche.at(-1); if (u?.qb === q) { u.b = i; u.w += s.record.w; u.l += s.record.l; } else epoche.push({ qb: q, a: i, b: i, w: s.record.w, l: s.record.l }); });
    const tw = v.reduce((a, s) => a + s.record.w, 0), tl = v.reduce((a, s) => a + s.record.l, 0), tt = v.reduce((a, s) => a + (s.record.t || 0), 0), best = [...v].sort((a, b) => d(b) - d(a))[0], ep = [...epoche].sort((a, b) => b.w + b.l - a.w - a.l)[0];
    const cogn = (t) => t.split(' ').filter(x => !/^(jr|sr|i{2,3}|iv)\.?$/i.test(x)).slice(1).join(' ') || t;
    return cap('Seasons and quarterbacks', `${rec({ w: tw, l: tl, t: tt })} since ${v[0].year}, at best ${rec(best.record)} in ${best.year}. ${ep.qb !== '—' && ep.b > ep.a ? `${ep.qb} led them for ${ep.b - ep.a + 1} straight seasons.` : epoche.length >= v.length - 1 ? 'A new quarterback almost every year.' : ''}`,
        `<svg class="fs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wins minus losses, season by season"><path d="M0 ${n1(zero)}H${W}" class="fs-filo"/>
        ${v.map((s, i) => { const x = c * (i + .5), q = d(s), h = Math.max(3, Math.abs(q) * k), y = q >= 0 ? zero - h : zero; return `<g ${ttAttr({ occhiello: `${s.year} season`, titolo: rec(s.record), righe: [['Quarterback', s.qb || '—'], ...(s.ranks?.offense?.ppg ? [['Scoring rank', ord(s.ranks.offense.ppg)]] : [])] })}><rect x="${n1(x - l / 2)}" y="${n1(y)}" width="${n1(l)}" height="${n1(h)}" rx="5" class="${q >= 0 ? 'fr-su' : 'fr-giu'}"/><text x="${n1(x)}" y="${n1(q >= 0 ? y - 8 : y + h + 18)}" text-anchor="middle" class="fs-nome">${rec(s.record)}</text><text x="${n1(x)}" y="${H - 42}" text-anchor="middle" class="fs-asse">${N ? `’${String(s.year).slice(2)}` : s.year}</text></g>`; }).join('')}
        ${epoche.map(e => { const a = c * e.a + 5, b = c * (e.b + 1) - 5, t = cogn(e.qb), ci = Math.floor((b - a) / (N ? 6.6 : 7.8)); return `<path d="M${n1(a)} ${H - 28}H${n1(b)}" class="fr-epoca"/><text x="${n1((a + b) / 2)}" y="${H - 9}" text-anchor="middle" class="fs-nome">${esc(t.length > ci ? `${t.slice(0, Math.max(2, ci - 1))}.` : t)}</text>`; }).join('')}</svg>
        <p class="pm-note">The bar is wins minus losses: above the line a winning season, below a losing one. Under it, the quarterback who threw the most.</p>`);
}

/* ─── La mappa del draft ───────────────────────────────────────────────── */

const grado = (p) => (p.allpro ? 2 : p.probowls ? 1 : 0);
const tit = (p) => [p.allpro ? `${p.allpro}× All-Pro` : '', p.probowls ? `${p.probowls}× Pro Bowl` : ''].filter(Boolean).join(', ');
const classeHTML = (v, y) => { const q = v.filter(p => p.season === y).sort((a, b) => a.pick - b.pick); return `<h3 class="sn-sotto">Class of ${y} <span>${conta(q.length, 'pick')}</span></h3><ol class="fr-classe">${q.map(p => `<li class="g${grado(p)}"><b>${p.pick}</b><span><strong>${esc(p.name)}</strong><small>${esc([p.pos, p.college].filter(Boolean).join(', '))}${tit(p) ? ` · ${tit(p)}` : ''}</small></span></li>`).join('')}</ol>`; };

function draft(A, v, resa) {
    if (!v.length) return '';
    const anni = [...new Set(v.map(p => p.season))].sort((a, b) => a - b), giri = 8, N = stretto(), c = N ? 20 : Math.max(20, 940 / anni.length), r = 26, L = 40, W = L + c * anni.length + 4, H = r * giri * 1.25 + 30;
    const celle = new Map(); for (const p of v) { const k = `${p.season}/${Math.min(giri, p.round || giri)}`; (celle.get(k) || celle.set(k, []).get(k)).push(p); }
    const Y = (g) => 6 + (g - .5) * r * 1.25;
    const punti = [...celle].flatMap(([k, ps]) => { const [y, g] = k.split('/').map(Number), x0 = L + c * (anni.indexOf(y) + .5); ps.sort((a, b) => a.pick - b.pick); const per = Math.min(ps.length, 2), righe = Math.ceil(ps.length / per); return ps.map((p, i) => { const s = grado(p), rr = (ps.length > 4 ? 2.6 : ps.length > 1 ? 4 : 5.5) + (s ? 1.4 : 0); return { s, h: `<circle cx="${n1(x0 + (i % per - (per - 1) / 2) * 9.5)}" cy="${n1(Y(g) + (Math.floor(i / per) - (righe - 1) / 2) * 9)}" r="${rr}" class="fr-p${s}" data-anno="${y}"${ttAttr({ occhiello: `${p.season} · round ${p.round}, pick ${p.pick}`, titolo: p.name, linee: [[p.pos, p.college].filter(Boolean).join(', ')], piede: tit(p) })}/>` }; }); }).sort((a, b) => a.s - b.s).map(p => p.h).join('');
    const buoni = v.filter(grado), pregio = (p) => p.allpro * 2 + p.probowls, colpi = [...buoni].sort((a, b) => pregio(b) - pregio(a) || b.pick - a.pick).slice(0, 5), rubati = buoni.filter(p => p.round >= 4 && !colpi.includes(p)).sort((a, b) => pregio(b) - pregio(a) || b.pick - a.pick).slice(0, 5);
    const lista = (t, q) => (q.length ? `<div><h3 class="sn-sotto">${t}</h3><ol class="fr-colpi">${q.map(p => `<li><span><strong>${esc(p.name)}</strong><small>${tit(p)}</small></span><em>${p.season}<small>pick ${p.pick}</small></em></li>`).join('')}</ol></div>` : '');
    return cap('Draft map', `One pick in ${Math.round(1 / resa.q)} became a Pro Bowler, a rate that ranks ${ord(resa.posto)} of 32.${colpi[0] ? ` The best of them: ${colpi[0].name}, pick ${colpi[0].pick} in ${colpi[0].season}.` : ''}`,
        `<div class="fs-scorri fr-scorri"><svg class="fr-mappa" style="${N ? `width:${W}px` : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Every draft pick by year and round">
            <g class="fr-colonne">${anni.map((y, i) => `<rect x="${n1(L + c * i)}" y="0" width="${n1(c)}" height="${H}" data-anno="${y}" class="${i === anni.length - 1 ? 'is-on' : ''}"/>`).join('')}</g>
            ${Array.from({ length: giri }, (_, i) => `<text x="0" y="${Y(i + 1) + 4}" class="fs-asse">${i === giri - 1 ? '8+' : `R${i + 1}`}</text>`).join('')}${anni.map((y, i) => (y % 5 ? '' : `<text x="${n1(L + c * (i + .5))}" y="${H - 5}" text-anchor="middle" class="fs-asse">${y}</text>`)).join('')}${punti}</svg></div>
        <div class="fs-legenda"><span><i class="fr-l2"></i>All-Pro</span><span><i class="fr-l1"></i>Pro Bowl</span><span><i class="fr-l0"></i>neither</span><span class="fr-passo"><button type="button" data-passo="-1" aria-label="Previous class">‹</button><button type="button" data-passo="1" aria-label="Next class">›</button> pick a year on the map</span></div>
        <div id="fr-classe" aria-live="polite">${classeHTML(v, anni.at(-1))}</div>
        <div class="fr-tre">${lista('Best picks', colpi)}${lista('Found after round three', rubati)}</div>
        <p class="pm-note">All-Pro and Pro Bowl selections count the whole career, also with other teams. The rate compares classes from 1980 to 2022.</p>`);
}

/* ─── Gli scambi, a due facce ──────────────────────────────────────────── */

/* Chi e' uscito dalla scelta ceduta: nflverse mette il nome del giocatore, ma a cambiare squadra fu la scelta. */
const roba = (t, scelte) => { const s = t.player && scelte.get(t.player); if (s && t.date <= `${s.season}-05-01`) return `${s.season} pick ${s.pick} <small>became ${esc(t.player)}</small>`; const m = /^(\d{4}) R(\d+)$/.exec(t.pick || ''); return `${t.player ? esc(t.player) : m ? `${m[1]} round ${m[2]} pick` : esc(t.pick || 'Undisclosed')}${t.conditional ? ' <small>conditional</small>' : ''}`; };
async function scambi(A, scelte) {
    const dati = (await getTeamTrades(A).catch(() => [])).filter(t => t.received && t.date); if (!dati.length) return '';
    const con = [...new Set(dati.map(t => canonAbbr(t.received)))], altri = Object.fromEntries(await Promise.all(con.map(async a => [a, await getTeamTrades(a).catch(() => [])]))), m = new Map();
    const affare = (date, o) => m.get(`${date}/${o}`) || m.set(`${date}/${o}`, { date, o, dati: [], presi: [] }).get(`${date}/${o}`);
    for (const t of dati) affare(t.date, canonAbbr(t.received)).dati.push(t);
    for (const [o, v] of Object.entries(altri)) for (const t of v) if (canonAbbr(t.received) === A && t.date >= dati.at(-1).date) affare(t.date, o).presi.push(t);
    const v = [...m.values()].sort((a, b) => b.date.localeCompare(a.date)), n = v.length, soci = {}; v.forEach(x => { soci[x.o] = (soci[x.o] || 0) + 1; });
    const [so, sn] = Object.entries(soci).sort((a, b) => b[1] - a[1])[0], el = (q, vuoto) => (q.length ? `<ul>${q.map(t => `<li>${roba(t, scelte)}</li>`).join('')}</ul>` : `<p>${vuoto}</p>`);
    const una = (x) => `<li><header>${logoNfl(x.o)}<div><b>${esc(nick(x.o))}</b><small>${new Date(`${x.date}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</small></div></header><div><h4>Sent</h4>${el(x.dati, 'Not listed')}</div><div><h4>Received</h4>${el(x.presi, 'Not listed')}</div></li>`;
    return cap('Trades', `${conta(n, 'deal')} since ${new Date(`${v.at(-1).date}T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}${sn > 1 ? `, ${sn} of them with the ${nick(so)}` : ''}.`,
        `<ol class="fr-scambi">${v.slice(0, 6).map(una).join('')}</ol>${n > 6 ? `<ol class="fr-scambi" hidden>${v.slice(6).map(una).join('')}</ol><button type="button" class="fr-altri">Show ${n - 6} more</button>` : ''}`);
}

const quota = (ats, anno) => (ats?.wins == null ? '' : cap('Against the spread', `${ats.wins}–${ats.losses}${ats.pushes ? `–${ats.pushes}` : ''} against the betting line in ${anno}.`,
    `<dl class="fr-quota">${[['home', 'At home'], ['away', 'Away'], ['favorite', 'As favorite'], ['underdog', 'As underdog']].filter(([k]) => ats[k]).map(([k, n]) => `<div><dt>${n}</dt><dd>${ats[k].wins}–${ats[k].losses}</dd></div>`).join('')}</dl>`));

/** Tutta la linguetta: si disegna una volta, quando la si apre. */
export async function disegnaFranchigia(box, sigla, { statTrend, teamExtras, year }) {
    if (box.dataset.fatto) return; box.dataset.fatto = '1';
    box.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
    const A = canonAbbr(sigla);
    const [H, tutte] = await Promise.all([honors(), Promise.all(Object.keys(NFL_TEAMS).map(async a => [canonAbbr(a), await getTeamDraftHistory(a).catch(() => [])]))]);
    const tr = await scambi(A, new Map(tutte.flatMap(([, v]) => v).filter(p => p.season >= 2021).map(p => [p.name, p]))).catch(() => '');
    if (!box.isConnected) return;
    const st = H?.seasons || [], resa = tutte.map(([a, v]) => { const q = v.filter(p => p.season <= 2022); return { a, q: q.length ? q.filter(p => p.probowls || p.allpro).length / q.length : 0 }; }).sort((a, b) => b.q - a.q), i = resa.findIndex(x => x.a === A), mie = tutte.find(([a]) => a === A)?.[1] || [];
    box.innerHTML = `<div class="fr-pagina">${st.length ? superBowl(A, st) + premi(A, st) : ''}${stagioniHTML(statTrend)}${mie.length ? draft(A, mie, { q: resa[i]?.q || .1, posto: i + 1 }) : ''}${tr}${quota(teamExtras?.ats, year)}</div>`;
    bindTooltipRicco(box);
    const anni = [...new Set(mie.map(p => p.season))].sort((a, b) => a - b), sc = box.querySelector('.fr-scorri'); if (sc) sc.scrollLeft = sc.scrollWidth;
    const scegli = (y) => { if (!anni.includes(y)) return; box.querySelectorAll('.fr-colonne rect').forEach(r => r.classList.toggle('is-on', +r.dataset.anno === y)); box.querySelector('#fr-classe').innerHTML = classeHTML(mie, y); };
    box.addEventListener('click', (e) => {
        const alt = e.target.closest('.fr-altri'); if (alt) { alt.previousElementSibling.hidden = false; alt.remove(); return; }
        const p = e.target.closest('[data-passo]'); if (p) { scegli(anni[anni.indexOf(+box.querySelector('.fr-colonne .is-on').dataset.anno) + +p.dataset.passo]); return; }
        const y = e.target.closest('.fr-mappa [data-anno]'); if (y) scegli(+y.dataset.anno);
    });
}
