/**
 * Pagina squadra NFL (#nfl-team): la testata nel colore della squadra e i capitoli
 * della linguetta Home. Solo HTML e frasi: dati, linguette e ascoltatori stanno in
 * sections/nfl-team-page.js. CSS `.sn-*` in main.css; testate, righe e notizie sono
 * quelle dell'NFL Hub (ui/hub-nfl.js).
 */
import { heroHTML, coloriPartita, cascoNfl } from './gameday-scena.js?v=41';
import { testa, nick, vesti, marchio, posto } from './hub-nfl.js?v=2';
import { NFL_TEAMS, getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { esc, teamLogoUrl } from '../data/player-search-core.js?v=633';

const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const recStr = (e) => `${e.wins ?? 0}–${e.losses ?? 0}${e.ties ? `–${e.ties}` : ''}`;
const DENTRO = new Set(['x', 'y', 'z', '*']);

/* ─── La testata ───────────────────────────────────────────────────────── */

/** Record grande e parziali: si ridipinge al cambio d'anno. */
export function numeriHTML(profile, year, fallback, standings) {
    const p = profile || {}, r = p.recordSplits || {};
    const tot = r.overall || p.record?.summary || (fallback ? `${fallback.w}-${fallback.l}${fallback.t ? `-${fallback.t}` : ''}` : '');
    const voci = [['Home', r.home], ['Away', r.road], ['Division', r.div], ['Conference', r.conf]].filter(([, v]) => v);
    return `${tot ? `<p class="sn-record"><b>${esc(tot.replace(/-/g, '–'))}</b><span>${esc(posizione(p, standings, year) || `${year} season`)}</span></p>` : ''}
        ${voci.length ? `<dl>${voci.map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v.replace(/-/g, '–'))}</dd></div>`).join('')}</dl>` : ''}`;
}

export const testataHTML = (abbr, identity, numeri) => {
    const parole = identity.name.split(' '), nome = parole.pop();
    return `<header class="sn-hero tp-pieno" style="${vesti(abbr)}">${marchio(abbr)}
        <div class="sn-hero-in">
            <a class="gb-back" href="#" data-pp-back><span aria-hidden="true">←</span> Back</a>
            <div class="sn-chi"><p>${esc(identity.division)}</p><h1><small>${esc(parole.join(' '))}</small>${esc(nome)}</h1>
                <div class="sn-numeri" id="nfl-hero-chips">${numeri}</div></div>
            <div class="sn-casco">${cascoNfl(abbr, 'sn-hero', 'sinistra')}</div>
        </div>
    </header>`;
};

/* ─── La stagione, partita per partita ─────────────────────────────────── */

const vinta = (g) => (+g.score > +g.oppScore ? 'W' : +g.score < +g.oppScore ? 'L' : 'T');
const giocata = (g) => g.completed && g.score != null && g.oppScore != null;
const perData = (a, b) => new Date(a.date) - new Date(b.date);

/** "Won the last two", o niente se la serie e' di una partita sola. */
function serie(partite) {
    const v = partite.filter(giocata).sort(perData).map(vinta), u = v[v.length - 1];
    let n = 0; while (n < v.length && v[v.length - 1 - n] === u) n++;
    const PAROLE = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    return n < 2 || u === 'T' ? '' : n === v.length ? (u === 'W' ? 'Unbeaten.' : 'Still winless.') : `${u === 'W' ? 'Won' : 'Lost'} the last ${PAROLE[n] || n}.`;
}

export function fraseStagione(live, year) {
    const reg = (live?.fullSchedule || []).filter(g => g.seasonType === 2), fatte = reg.filter(giocata);
    if (!fatte.length) return reg.length ? `The ${year} season is about to start.` : `The ${year} season.`;
    const n = { W: 0, L: 0, T: 0 }; fatte.forEach(g => n[vinta(g)]++);
    const post = (live.fullSchedule || []).filter(g => g.seasonType === 3 && giocata(g)).sort(perData).pop();
    const dove = posizione(live.profile, live.standings, year);
    const inizio = `${n.W}–${n.L}${n.T ? `–${n.T}` : ''}${dove ? `, ${dove}` : ''}.`;
    if (post) return `${inizio} ${/super bowl/i.test(post.weekText || '') ? (vinta(post) === 'W' ? 'Super Bowl champions.' : 'Lost the Super Bowl.') : vinta(post) === 'W' ? 'Still alive in the playoffs.' : 'Out in the playoffs.'}`;
    return `${inizio} ${fatte.length < reg.length ? serie(reg) : ''}`.trim();
}

/** La prossima partita (o quella in corso, o l'ultima) con la testata di Game Day. */
export function prossimaHTML(live, abbr, year) {
    const tutte = (live?.fullSchedule || []).filter(g => NFL_TEAMS[g.opp] && g.date).sort(perData);
    const g = tutte.find(x => x.state === 'in') || tutte.find(x => !x.completed && x.state !== 'post') || tutte.filter(giocata).pop();
    if (!g) return '';
    const righe = (live.standings || []).flatMap(c => c.entries || []);
    const lato = (a, punti) => ({ abbr: a, name: nick(a), score: punti != null ? +punti : null, record: (r => r ? recStr(r).replace(/–/g, '-') : '')(righe.find(e => e.abbr === a)) });
    const io = lato(abbr, g.score), lui = lato(g.opp, g.oppScore), casa = g.homeAway === 'home';
    const p = { home: casa ? io : lui, away: casa ? lui : io, state: g.completed ? 'post' : g.state || 'pre', completed: g.completed, date: g.timeValid === false ? null : g.date, status: g.completed ? 'Final' : 'Live', tv: g.tv, eventId: g.eventId };
    const pre = p.state === 'pre', quando = pre ? 'Next game' : p.state === 'in' ? 'On now' : 'Last game';
    const settimana = g.seasonType === 2 ? `Week ${g.weekNum}` : g.weekText || (g.seasonType === 1 ? 'Preseason' : 'Playoffs');
    const href = pre ? `./?app=gameday#nfl-games/${year}/${g.seasonType}/${g.weekNum}` : `#nfl-team/${abbr}/${year}/game/${g.eventId}`;
    return `<h3 class="sn-sotto">${quando}<span>${esc(settimana)}</span></h3>
        <a class="nh-clou" href="${esc(href)}"${pre ? '' : ` data-sn-gara="${esc(g.eventId)}"`} style="${coloriPartita(p)}">${heroHTML(p, { away: p.away, home: p.home })}</a>`;
}

/** ESPN scrive a volte la conference per esteso ("6th in American Football Conference"). */
function posizione(p, standings, year) {
    // `standingSummary` non segue gli spareggi (Raiders 2019: 2nd, ma terzi in classifica):
    // a stagione finita il posto si legge dalla stessa classifica del capitolo Division
    const oggi = new Date(), corrente = oggi.getFullYear() - (oggi.getMonth() < 2 ? 1 : 0), righe = (standings || []).flatMap(c => c.entries || []);
    const io = +year < corrente && p?.abbr ? righe.find(e => e.abbr === p.abbr) : null, div = io && NFL_TEAMS[io.abbr]?.division;
    if (div) return `${ord(righe.filter(e => NFL_TEAMS[e.abbr]?.division === div).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99) || (b.wins ?? 0) - (a.wins ?? 0)).indexOf(io) + 1)} in ${div}`;
    return (p?.standingSummary || '').replace(/(American|National) Football Conference/, (_, c) => `the ${c[0]}FC`);
}

/** Steelers, Raiders e Bears hanno un primo colore quasi nero: sulle caselle e sulle
 *  linguette, dove il colore dice qualcosa, passa il secondo, con l'inchiostro che ci si legge. */
export function vivo(abbr) {
    const lum = (h) => [1, 3, 5].reduce((t, i, k) => t + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [.2126, .7152, .0722][k], 0);
    const t = NFL_TEAMS[abbr]; if (!t) return { css: '', chiaro: false };
    const c = lum(t.color) < .01 ? t.color2 : t.color, chiaro = lum(c) > .35;
    return { css: `--vivo:${c};--vivo-testo:${chiaro ? '#111' : '#fff'}`, chiaro };
}

/** Logo per fondi scuri; col tema chiaro il CSS rimette quello normale, salvo sui pannelli pieni. */
const logo = (a) => { const u = teamLogoUrl(a); return `<img class="sn-logo" src="${u.replace('/500/', '/500-dark/')}" style="--chiaro:url('${u}')" alt="">`; };

/* ─── La division ──────────────────────────────────────────────────────── */

export function divisionHTML(standings, identity, abbr) {
    const v = (standings || []).flatMap(c => c.entries || []).filter(e => NFL_TEAMS[e.abbr]?.division === identity.division)
        .sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99) || (b.wins ?? 0) - (a.wins ?? 0));
    if (!v.length || v.every(e => !e.wins && !e.losses)) return '';
    const io = v.find(e => e.abbr === abbr), i = v.indexOf(io), primo = v[0], altro = i ? primo : v[1];
    const gb = (a, b) => ((a.wins - b.wins) + (b.losses - a.losses)) / 2;
    const d = altro ? Math.abs(gb(altro, io)) : 0, partite = d === .5 ? 'half a game' : `${Math.floor(d)}${d % 1 ? '½' : ''} game${d === 1 ? '' : 's'}`, squadra = `The ${nick(abbr)}`;
    const cod = (io?.clincher || '').trim();
    const frase = cod === 'z' || cod === '*' ? `${squadra} won the division.`
        : !i ? (d ? `${squadra} lead the ${nick(altro.abbr)} by ${partite}.` : `${squadra} and the ${nick(altro.abbr)} are level at the top.`)
            : `${squadra} are ${ord(i + 1)}${d ? `, ${partite} behind the ${nick(primo.abbr)}` : ''}.${DENTRO.has(cod) ? ' In the playoffs.' : cod === 'e' ? ' Out of the playoffs.' : ''}`;
    return `<section class="nh-cap">${testa(identity.division, frase)}
        <ol class="sn-division">${v.map((e, k) => `<li><a class="${e.abbr === abbr ? 'tp-pieno' : ''}" href="#nfl-team/${esc(e.abbr)}" style="${vesti(e.abbr)}">${e.abbr === abbr ? marchio(e.abbr) : ''}${posto(k + 1)}
            ${logo(e.abbr)}<strong>${esc(nick(e.abbr))}</strong>
            <dl><div><dt>For</dt><dd>${e.pf ?? '–'}</dd></div><div><dt>Against</dt><dd>${e.pa ?? '–'}</dd></div><div><dt>Diff</dt><dd>${esc(String(e.diff ?? '–'))}</dd></div></dl><b>${recStr(e)}</b></a></li>`).join('')}</ol>
    </section>`;
}

/* ─── I leader, accanto al campo ───────────────────────────────────────── */

export function leaderSquadraHTML(leaders, abbr, year) {
    if (!leaders?.length) return '';
    const foto = (l) => `src="images/fallback-player.svg" alt="" data-lead-photo data-player-name="${esc(l.name)}" data-team="${esc(abbr)}" data-year="${esc(String(year))}"`;
    const [p, ...altri] = leaders, NFL = NFL_TEAMS[abbr];
    const u = `url('images/filigrana/nfl/${abbr.toLowerCase()}.webp')`;
    return `<div class="sn-leader"><div class="gd-star" style="--c:${NFL?.color || '#3a3f47'}"><i class="gd-star-logo" style="-webkit-mask-image:${u};mask-image:${u}"></i>
            <img ${foto(p)}><div><small>${esc(p.label)}</small><strong>${esc(p.name)}</strong><b>${esc(String(p.value ?? '–'))}</b></div></div>
        <ul>${altri.map(l => `<li><img ${foto(l)}><span><strong>${esc(l.name)}</strong><small>${esc(l.label)}</small></span><b>${esc(String(l.value ?? '–'))}</b></li>`).join('')}</ul></div>`;
}

/* ─── Chi prende il pallone, i numeri ──────────────────────────────────── */

/** `righe`: {name, tgtShare, rushShare} in quote 0..1. */
export function frasePallone(righe) {
    const top = (k) => [...righe].filter(r => r[k] > 0).sort((a, b) => b[k] - a[k])[0], q = (v) => `${Math.round(v * 100)}%`;
    const t = top('tgtShare'), c = top('rushShare');
    if (!t && !c) return 'Who touches the ball, and how often.';
    return [t && `${t.name} gets ${q(t.tgtShare)} of the targets`, c && `${c.name} ${t ? '' : 'gets '}${q(c.rushShare)} of the carries`].filter(Boolean).join(', ') + '.';
}

export function fraseNumeri(ranks) {
    const o = ranks?.offense?.ppg, d = ranks?.defense?.papg;
    return o && d ? `${ord(o)} in points scored, ${ord(d)} in points allowed.` : 'Where the team ranks among the 32.';
}

/** Dove sta la squadra fra le 32: il cerchio pieno col posto di oggi, quello vuoto dell'anno prima, e il
 *  tratto fra i due e' la strada fatta. Primi a destra. `righe`: {nome, v, posto, prima}. */
export function postiLegaHTML(righe, anno) {
    const v = righe.filter(r => r.posto); if (!v.length) return '';
    const x = (n) => ((32 - n) / 31 * 100).toFixed(1), su = v.filter(r => r.prima && r.posto < r.prima).length, conPrima = v.some(r => r.prima);
    return `<h4 class="ts-sub">Where they rank, ${anno}</h4><div class="sn-posti"><p aria-hidden="true"><span></span><span><i>32nd</i><i>1st</i></span><span></span></p>${v.map(r => `<div title="${esc(`${r.nome}: ${ord(r.posto)}${r.prima ? `, ${ord(r.prima)} in ${anno - 1}` : ''}`)}"><span>${r.nome}</span>
        <span class="sn-pista"><i>${r.prima ? `<s style="left:${Math.min(x(r.posto), x(r.prima))}%;width:${Math.abs(x(r.posto) - x(r.prima)).toFixed(1)}%"></s><em style="left:${x(r.prima)}%"></em>` : ''}<b style="left:${x(r.posto)}%">${r.posto}</b></i></span><span>${esc(r.v)}</span></div>`).join('')}</div>${conPrima ? `<p class="pm-note">Filled: rank this season. Hollow: ${anno - 1}. ${su ? `Better in ${su} of ${v.length}.` : 'Better in none.'}</p>` : ''}`;
}

/* ─── Il club: stadio, allenatore, draft ───────────────────────────────── */

export function clubHTML(profile, draftHistory, abbr, passata) {
    // ESPN segna "(Old)" uno stadio lasciato (i Bills nel 2026): foto e terreno sono di quello vecchio
    const vecchio = /\s*\(old\)$/i, vv = profile?.venue, c = profile?.coach;
    const v = vv && vecchio.test(vv.name || '') ? { ...vv, name: vv.name.replace(vecchio, ''), image: null, capacity: null, grass: null } : vv;
    // una stagione passata mostra il draft di quell'anno; quella in corso l'ultimo fatto
    const anno = passata ? +passata : draftHistory?.length ? Math.max(...draftHistory.map(p => p.season)) : null;
    const scelte = anno && draftHistory ? draftHistory.filter(p => p.season === anno).sort((a, b) => (a.pick || 0) - (b.pick || 0)) : [];
    if (!v?.name && !c?.name && !scelte.length) return '';
    const stadio = v?.name ? `<div class="sn-stadio tp-pieno" style="${vesti(abbr)}">${v.image ? `<img src="${esc(v.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
        <div><small>${passata ? `Stadium in ${passata}` : 'Stadium'}</small><strong>${esc(v.name)}</strong><span>${[v.city && v.state ? `${v.city}, ${v.state}` : '', v.capacity ? `${(+v.capacity).toLocaleString('en-US')} seats` : '', v.indoor ? 'indoor' : 'outdoor', v.grass == null ? '' : v.grass ? 'natural grass' : 'turf'].filter(Boolean).map(esc).join(', ')}</span></div></div>` : '';
    const anni = c?.teamTenure, bio = c ? [c.college ? `Went to ${c.college}` : '', c.birthPlace ? `born in ${c.birthPlace}` : ''].filter(Boolean).join(', ') : '';
    const coach = c?.name ? `<div class="sn-coach">${c.headshot ? `<img src="${esc(c.headshot)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
        <div><small>${passata ? 'Head coach today' : 'Head coach'}</small><strong>${esc(c.name)}</strong><span>${esc(bio)}</span></div>
        <dl>${[['With the team', anni != null ? `${anni} yr${anni === 1 ? '' : 's'}` : null], ['Record', c.recordRegular || c.recordTotal], ['Playoffs', /[1-9]/.test(c.recordPost || '') ? c.recordPost : null]].filter(([, x]) => x).map(([t, x]) => `<div><dt>${t}</dt><dd>${esc(String(x).replace(/-0$/, '').replace(/(\d)-(?=\d)/g, '$1–'))}</dd></div>`).join('')}</dl></div>` : '';
    const draft = scelte.length ? `<div class="sn-draft"><h3 class="sn-sotto">${anno} draft</h3><ol>${scelte.map(p => `<li><span>${p.round ? `R${p.round}` : ''}</span><strong>${esc(p.name || '–')}</strong><small>${esc([p.pos, p.college].filter(Boolean).join(', '))}</small><b>${p.pick ?? ''}</b></li>`).join('')}</ol></div>` : '';
    return `<section class="nh-cap">${testa('The club', passata && v?.name ? `${v.name} was home in ${passata}.` : c?.name && v?.name ? `${c.name} coaches, ${v.name} is home.` : v?.name ? `${v.name} is home.` : `The ${nick(abbr)}, off the field.`)}
        <div class="sn-club">${stadio}${coach}${draft}</div></section>`;
}
