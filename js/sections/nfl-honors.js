/**
 * Honors — l'albo d'oro NFL: ogni Super Bowl e ogni premio di fine stagione
 * (#nfl-honors, #nfl-honors/{SIGLA} col filtro squadra).
 *
 * Tutto viene da ESPN, per scelta dell'utente: il file lo scrive
 * scripts/espn/build_nfl_honors.py in data/nfl/honors.json. Quello che ESPN
 * non ha resta vuoto e la pagina lo dice, non lo completa da altre fonti:
 *  - prima del 2000 le partite ci sono ma senza giornata: Game Day non le
 *    apre, quindi nel tabellone restano senza link;
 *  - negli anni vecchi qualche premio non ha il nome del vincitore (spesso il
 *    Coach of the Year, di cui ESPN tiene solo la squadra) o la squadra.
 *
 * Si entra dal riquadro nella pagina NFL Hub: il menu delle 32 squadre per
 * division non si tocca.
 */

import { getTeamIdentity } from '../data/nfl-teams.js?v=513';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// L'etichetta lunga a schermo largo, la sigla sul telefono.
const PREMI = {
    477: ['MVP', 'Most Valuable Player'],
    478: ['OPOY', 'Offensive Player of the Year'],
    479: ['DPOY', 'Defensive Player of the Year'],
    480: ['OROY', 'Offensive Rookie of the Year'],
    481: ['DROY', 'Defensive Rookie of the Year'],
    483: ['CPOY', 'Comeback Player of the Year'],
    482: ['Coach', 'Coach of the Year'],
    484: ['WPMOY', 'Walter Payton Man of the Year'],
};
const SB_MVP = '317';

/* La franchigia di una squadra. ESPN scrive le squadre come si chiamavano
 * allora, ma con sigle a volte di oggi: "BAL" e' sia la Baltimore dei Colts
 * (1970) sia quella dei Ravens, i Raiders sono OAK o LV, i Rams STL o LAR.
 * Filtro, conteggio dei titoli e colore dello stendardo ragionano per
 * franchigia, decisa prima dal NOME (che ESPN tiene giusto) e poi dalla sigla.
 * A schermo resta la sigla di ESPN. */
const FRANCHIGIA = {
    'Baltimore Colts': 'IND', 'Houston Oilers': 'TEN', 'Tennessee Oilers': 'TEN',
    'Oakland Raiders': 'LV', 'Los Angeles Raiders': 'LV',
    'Los Angeles Rams': 'LAR', 'St. Louis Rams': 'LAR', 'San Diego Chargers': 'LAC',
    'Washington Redskins': 'WSH', 'Washington Football Team': 'WSH',
    'St. Louis Cardinals': 'ARI', 'Phoenix Cardinals': 'ARI', 'Boston Patriots': 'NE',
};
const SIGLA = { OAK: 'LV', SD: 'LAC', WAS: 'WSH', LA: 'LAR' };
const fr = (t) => (t ? FRANCHIGIA[t.name] || SIGLA[t.abbr] || t.abbr : null);

let _dati = null;
const carica = () => (_dati ??= fetch('data/nfl/honors.json').then(r => (r.ok ? r.json() : null)).catch(() => null));

let filtro = null; // sigla della squadra scelta, o null

const leggiHash = () => {
    const x = (location.hash.replace(/^#/, '').split('/')[1] || '').toUpperCase();
    return x ? SIGLA[x] || x : null;
};

export async function initNflHonors() {
    const sez = document.getElementById('nfl-honors');
    if (!sez) return;
    filtro = leggiHash();
    sez.innerHTML = `
    <div class="nh-wrap">
        <header class="nh-head">
            <a class="nh-back" href="#players">NFL Hub</a>
            <h1 class="nh-title">Champions &amp; awards</h1>
            <p class="nh-sub">Every Super Bowl and every end-of-season award since 1966, newest first.</p>
        </header>
        <div class="nh-body"><div class="loading-state"><div class="spinner"></div></div></div>
    </div>`;
    const dati = await carica();
    const corpo = sez.querySelector('.nh-body');
    if (!corpo) return;
    if (!dati?.seasons?.length) {
        corpo.innerHTML = '<p class="pm-empty">Honors could not be loaded.</p>';
        return;
    }
    disegna(sez, dati.seasons);
}

/* ─── corpo ──────────────────────────────────────────────────────────── */

function disegna(sez, stagioni) {
    const corpo = sez.querySelector('.nh-body');
    corpo.innerHTML = `
        ${titoliHTML(stagioni)}
        <div class="nh-filter-note" hidden></div>
        <div class="nh-main">
            <div class="nh-list">${stagioni.map(stagioneHTML).join('')}</div>
            ${binarioHTML(stagioni)}
        </div>
        <p class="nh-note">Source: ESPN. Before 2000 ESPN keeps the games without their week, so those can't be opened in Game Day;
        it also uses today's stadium names and some of today's team abbreviations (TEN for the Houston Oilers), and a few
        details are wrong in its data (it places Super Bowl XVIII in New Orleans, and names a "Zek Parker" Coach of the Year in 1982 and 1983). The page shows them as ESPN has them.
        <span class="nh-src">†</span> Winners marked this way are missing from ESPN's awards data and come from the winners lists ESPN publishes:
        <a href="https://www.espn.com/nfl/story/_/id/43691267/who-won-nfl-mvp-all-winners-list-year" target="_blank" rel="noopener">MVP</a>,
        <a href="https://www.espn.com/nfl/story/_/id/47392288/who-won-nfl-man-year-award-all-winners-list" target="_blank" rel="noopener">Man of the Year</a>,
        <a href="http://www.espn.com/espn/wire/_/section/nfl/id/4800629" target="_blank" rel="noopener">Offensive</a> and
        <a href="https://espn.com/espn/wire?id=8908793&amp;section=nfl" target="_blank" rel="noopener">Defensive Rookie of the Year</a>.
        ESPN publishes no such list for Coach, Offensive and Defensive Player of the Year or Comeback Player, so the gaps there stay;
        for Coach of the Year ESPN usually records only the team. Ties are shown as two winners.</p>`;
    lega(sez, stagioni);
    applicaFiltro(sez);
    spia(sez);
}

/** Quante volte ha vinto il Super Bowl ogni squadra, sulle partite che ESPN ha. */
function titoliHTML(stagioni) {
    const conta = new Map();
    let primo = Infinity, ultimo = 0;
    // stagioni dalla piu' recente: logo e nome sono quelli dell'ultimo titolo
    for (const s of stagioni) {
        const w = s.superBowl?.winner;
        if (!w?.abbr) continue;
        primo = Math.min(primo, s.season); ultimo = Math.max(ultimo, s.season);
        const k = fr(w);
        const c = conta.get(k) || { n: 0, logo: w.logo, name: w.name };
        c.n++;
        conta.set(k, c);
    }
    if (!conta.size) return '';
    const righe = [...conta].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
    return `
    <section class="nh-titles" aria-label="Super Bowl titles">
        <h2 class="nh-h2">Super Bowl titles since ${primo}</h2>
        <p class="nh-h2-sub">Select a team to see only its seasons.</p>
        <div class="nh-chips">
            ${righe.map(([abbr, c]) => `
            <button type="button" class="nh-chip" data-nh-team="${esc(abbr)}" title="${esc(c.name)}">
                <img src="${esc(c.logo)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
                <b>${esc(abbr)}</b><i>${c.n}</i>
            </button>`).join('')}
        </div>
    </section>`;
}

/* ─── lo stendardo ──────────────────────────────────────────────────────
 *
 * Ogni stagione apre con lo stendardo dei campioni, come quelli appesi sotto
 * il tetto degli stadi: coda di rondine nel colore di chi ha vinto, bordo nel
 * secondo colore, il numero del Super Bowl in Bevan (il carattere dei numeri
 * del campo). Il numero si ricava dall'anno (stagione 1966 = Super Bowl I; il
 * 50 e' scritto in cifre). Prima del 2000 ESPN non ha la partita: lo stendardo
 * resta tratteggiato e senza colore, perche' il vincitore non lo sappiamo. */

const ROMANI = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
function numeroSB(stagione) {
    let n = stagione - 1965;
    if (n === 50) return '50';
    let r = '';
    for (const [v, c] of ROMANI) while (n >= v) { r += c; n -= v; }
    return r;
}
// larghezza in em delle lettere di Bevan, per far stare XXXVIII nello stendardo:
// il corpo esce come frazione della larghezza (--nk), cosi' vale a ogni misura
const LARGHEZZA = { I: 0.44, V: 0.8, X: 0.8, L: 0.7, '5': 0.66, '0': 0.66 };
const corpoNumero = (n) => Math.min(38, 66 / [...n].reduce((t, c) => t + (LARGHEZZA[c] || 0.75), 0));

function luminanza(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 0;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function stendardoHTML(s, piccolo = false) {
    const n = numeroSB(s.season);
    const w = s.superBowl?.winner;
    const id = w ? getTeamIdentity(fr(w)) : null;
    const fondo = id?.color || (w?.color ? `#${w.color}` : null);
    const anno = piccolo ? '' : `<span class="nh-bn-yr">${s.season}</span>`;
    if (!fondo) {
        return `
        <div class="nh-bn nh-bn--none${piccolo ? ' nh-bn--sm' : ''}" aria-label="${s.season} season, Super Bowl ${n}">
            <svg viewBox="0 0 100 170" aria-hidden="true"><polygon points="1.5,1.5 98.5,1.5 98.5,166 50,146 1.5,166" /></svg>
            <span class="nh-bn-txt">${anno}<b class="nh-bn-n" style="--nk:${(corpoNumero(n) / 92).toFixed(3)}">${n}</b></span>
        </div>`;
    }
    const bordo = id?.color2 && id.color2.toLowerCase() !== fondo.toLowerCase() ? id.color2 : '#ffffff';
    const inchiostro = luminanza(fondo) > 0.4 ? '#111111' : '#ffffff';
    const nome = (w.name || '').split(' ').pop();
    return `
    <div class="nh-bn${piccolo ? ' nh-bn--sm' : ''}" style="--bn-ink:${inchiostro}" aria-label="${s.season} season, Super Bowl ${n} champions: ${esc(w.name)}">
        <svg viewBox="0 0 100 170" aria-hidden="true">
            <polygon points="0,0 100,0 100,170 50,149 0,170" fill="${bordo}" />
            <polygon points="5,0 95,0 95,160 50,141 5,160" fill="${fondo}" />
        </svg>
        <span class="nh-bn-txt">${anno}<b class="nh-bn-n" style="--nk:${(corpoNumero(n) / 92).toFixed(3)}">${n}</b><span class="nh-bn-tm">${esc(nome)}</span></span>
    </div>`;
}

function stagioneHTML(s) {
    const premi = s.awards.filter(a => a.id !== SB_MVP && PREMI[a.id]);
    const mvp = s.awards.find(a => a.id === SB_MVP);
    const sigle = new Set([fr(s.superBowl?.winner), fr(s.superBowl?.loser),
        ...s.awards.flatMap(a => a.winners.map(w => fr(w.team)))].filter(Boolean));
    return `
    <article class="nh-season" id="nh-${s.season}" data-nh-dec="${Math.floor(s.season / 10) * 10}" data-nh-teams="${esc([...sigle].join(' '))}">
        ${stendardoHTML(s)}
        ${superBowlHTML(s, mvp)}
        <ul class="nh-awards">${premi.map(premioHTML).join('')}</ul>
    </article>`;
}

function superBowlHTML(s, mvp) {
    const sb = s.superBowl;
    const mvpHTML = mvp ? `
        <div class="nh-sb-mvp">
            <span class="nh-lbl">Super Bowl MVP</span>
            ${mvp.winners.length ? mvp.winners.map(w => personaHTML(w, true)).join('') : '<span class="nh-missing">Not on ESPN</span>'}
        </div>` : '';
    if (!sb) {
        return `
        <div class="nh-sb nh-sb--none">
            <p class="nh-missing">This Super Bowl is not in ESPN's data.</p>
            ${mvpHTML}
        </div>`;
    }
    // la data del posto in cui si gioca: alle 18:30 di New York in Italia e' gia' domani
    const data = sb.date ? new Date(sb.date).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' }) : '';
    const luogo = [sb.venue, sb.city].filter(Boolean).join(', ');
    const lato = (t, vince) => `
        <span class="nh-sb-team${vince ? ' is-win' : ''}" data-nh-abbr="${esc(fr(t))}" title="${esc(t.name)}">
            <img src="${esc(t.logo)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
            <b>${esc(t.abbr)}</b><i>${t.score ?? ''}</i>
        </span>`;
    // con i playoff in archivio il riquadro apre la playoff picture
    const po = s.playoffs?.length;
    return `
    <div class="nh-sb${po ? ' nh-sb--po' : ''}"${po ? ` data-nh-po="${s.season}"` : ''}>
        <div class="nh-sb-score">${lato(sb.winner, true)}${lato(sb.loser, false)}</div>
        <p class="nh-sb-where">${data ? `<span>${esc(data)}</span>` : ''}${luogo ? `<span>${esc(luogo)}</span>` : ''}</p>
        ${mvpHTML}
        <div class="nh-sb-acts">
            ${po ? '<button type="button" class="nh-pb-toggle" aria-haspopup="dialog">Playoff picture</button>' : ''}
            ${sb.week ? `<a class="nh-sb-game" href="#nfl-games/${s.season}/3/${sb.week}/${esc(sb.eventId)}">Open game</a>` : ''}
        </div>
    </div>`;
}

function premioHTML(a) {
    const [corto, lungo] = PREMI[a.id];
    return `
    <li class="nh-aw" data-nh-abbrs="${esc(a.winners.map(w => fr(w.team)).filter(Boolean).join(' '))}">
        <span class="nh-lbl"><span class="nh-lbl-long">${esc(lungo)}</span><span class="nh-lbl-short">${esc(corto)}</span></span>
        <span class="nh-aw-who">${a.winners.length ? a.winners.map(w => personaHTML(w, false, a.id === '482')).join('') : '<span class="nh-missing">Not on ESPN</span>'}</span>
    </li>`;
}

/** Foto (o sagoma), nome, ruolo e squadra. Quello che ESPN non ha resta fuori. */
function personaHTML(w, grande, coach = false) {
    // Solo la squadra (quasi sempre il Coach of the Year: ESPN non tiene
    // l'allenatore, e il suo elenco allenatori per stagione da' quelli di
    // oggi): al posto della sagoma vuota il logo e il nome della squadra.
    if (!w.name && w.team) {
        return `
    <span class="nh-person nh-person--team${grande ? ' nh-person--big' : ''}">
        <img class="nh-face nh-face--logo" src="${esc(w.team.logo)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <span class="nh-who">
            <b>${esc(w.team.name)}</b>
            <small><span class="nh-missing">${coach ? "Coach's" : "Winner's"} name not on ESPN</span></small>
        </span>
    </span>`;
    }
    const iniziali = (w.name || w.team?.abbr || '?').split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();
    const foto = w.headshot
        ? `<img class="nh-face" src="${esc(w.headshot)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'nh-face nh-face--none',textContent:'${esc(iniziali)}'}))">`
        : `<span class="nh-face nh-face--none">${esc(iniziali)}</span>`;
    // un allenatore che ha giocato ha in ESPN il ruolo di allora (Jason Garrett "QB")
    const squadra = w.team ? `<span class="nh-team"><img src="${esc(w.team.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">${esc(w.team.abbr)}</span>` : '';
    return `
    <span class="nh-person${grande ? ' nh-person--big' : ''}">
        ${foto}
        <span class="nh-who">
            <b>${w.name ? esc(w.name) : '<span class="nh-missing">Name not on ESPN</span>'}${w.src === 'espn-list' ? '<sup class="nh-src" title="Not in ESPN\'s awards data: from the winners list ESPN publishes">†</sup>' : ''}</b>
            <small>${w.pos && !coach ? `<span>${esc(w.pos)}</span>` : ''}${squadra}</small>
        </span>
    </span>`;
}

/* ─── la playoff picture ──────────────────────────────────────────────
 *
 * Si apre dal riquadro del Super Bowl in un OVERLAY (scelta dell'utente:
 * prima si apriva sotto la stagione): finestra al centro su schermo largo,
 * tutto schermo sul telefono. AFC a sinistra e NFC a destra (in specchio,
 * come i tabelloni NFL) col Super Bowl in mezzo; stretti, una sotto l'altra. L'ordine dentro il tabellone
 * si ricava dai risultati: la finale di conference chiama le sue due
 * Divisional, ogni squadra della Divisional chiama la Wild Card che ha vinto
 * o, se non ne ha giocata una, la sua bye. Le teste di serie ESPN non le da'
 * e non si scrivono. Si disegna alla prima apertura, non prima. */

/* Le epoche dei playoff, come le scrive ESPN: 1966-69 AFL contro NFL (un
 * turno prima della finale, a volte nessuno), 1970-77 otto squadre senza Wild
 * Card, dal 1978 la Wild Card (il 1982 dello sciopero: sedici squadre, quattro
 * partite al primo turno). Le colonne sono i turni che quella conference ha
 * davvero giocato, quindi da una a tre. */
function nomeTurno(s, r) {
    if (r === 3) return 'Championship';
    if (s.season < 1970) return 'Semifinal';
    if (r === 1) return s.season === 1982 ? 'First round' : 'Wild Card';
    return 'Divisional';
}
const vincitrice = (g) => ((g.home.score ?? 0) > (g.away.score ?? 0) ? g.home : g.away);

// La casella (`nh-slot`) occupa tutte le righe del suo turno e la partita ci
// sta in mezzo: cosi' le linee partono e arrivano a meta' altezza. `in` da
// chi l'ha raggiunta, `out` verso il turno dopo; senza `lega` niente linee
// (il tabellone di ripiego). `m` e' la colonna in specchio, per la NFC.
function slot(col, n, riga, span, lega, dentro) {
    const cls = lega ? `${col > 1 ? ' nh-slot--in' : ''}${col < n ? ' nh-slot--out' : ''}` : '';
    return `<div class="nh-slot nh-pb-c${col} nh-pb-m${n + 1 - col}${cls}" style="grid-row:${riga} / span ${span}">${dentro}</div>`;
}

function rigaSquadra(x, vince, punti = x.score ?? '') {
    return `
        <span class="nh-g-t${vince ? ' is-win' : ''}" data-nh-abbr="${esc(fr(x))}" title="${esc(x.name)}">
            <img src="${esc(x.logo)}" alt="" onerror="this.style.visibility='hidden'">
            <b>${esc(x.abbr)}</b><i>${punti}</i>
        </span>`;
}

// prima del 2000 la partita non ha giornata e Game Day non la sa aprire
const garaBox = (g, s, dentro, extra = '') => (g.week
    ? `<a class="nh-g${extra}" href="#nfl-games/${s.season}/3/${g.week}/${esc(g.eventId)}">${dentro}</a>`
    : `<span class="nh-g${extra}">${dentro}</span>`);

function garaHTML(g, s, col, n, riga, span, lega) {
    const v = vincitrice(g).abbr;
    return slot(col, n, riga, span, lega, garaBox(g, s, rigaSquadra(g.away, g.away.abbr === v) + rigaSquadra(g.home, g.home.abbr === v)));
}

const byeHTML = (t, n, riga) => slot(1, n, riga, 1, true,
    `<span class="nh-g nh-g--bye">${rigaSquadra(t, true, 'bye')}</span>`);

function confHTML(s, conf, lato) {
    const gare = s.playoffs.filter(g => g.conf === conf);
    const finale = gare.find(g => g.r === 3);
    const div = gare.filter(g => g.r === 2);
    const wc = gare.filter(g => g.r === 1);
    const turni = [1, 2, 3].filter(r => gare.some(g => g.r === r));
    const n = turni.length;
    const col = (r) => turni.indexOf(r) + 1;
    const intestazioni = turni.map(r => `<span class="nh-pb-rh nh-pb-c${col(r)} nh-pb-m${n + 1 - col(r)}">${nomeTurno(s, r)}</span>`).join('');
    let celle;
    const ordinate = finale && div.length === 2
        ? [finale.home, finale.away].map(t => div.find(d => vincitrice(d).abbr === t.abbr)) : null;
    if (ordinate && ordinate.every(Boolean)) {
        celle = [garaHTML(finale, s, col(3), n, 2, 4, true)];
        ordinate.forEach((d, j) => {
            celle.push(garaHTML(d, s, col(2), n, 2 + j * 2, 2, true));
            if (!turni.includes(1)) return; // niente Wild Card quell'anno: nessuna bye
            [d.away, d.home].forEach((t, k) => {
                const w = wc.find(x => vincitrice(x).abbr === t.abbr);
                celle.push(w ? garaHTML(w, s, 1, n, 2 + j * 2 + k, 1, true) : byeHTML(t, n, 2 + j * 2 + k));
            });
        });
    } else {
        // una partita sola, o un tabellone che non torna (a ESPN ne manca
        // qualcuna): le partite per turno, in colonna, senza linee
        celle = turni.flatMap(r => gare.filter(g => g.r === r).map((g, k) => garaHTML(g, s, col(r), n, 2 + k, 1, false)));
    }
    return `
    <section class="nh-pb-conf nh-pb-conf--${lato}" aria-label="${conf} playoffs">
        <h3 class="nh-pb-h">${conf}</h3>
        ${gare.length ? `<div class="nh-pb-grid${n === 1 ? ' nh-pb-grid--n1' : ''}" style="--pb-n:${n}">${intestazioni}${celle.join('')}</div>` : '<p class="nh-missing">No games in ESPN\'s data.</p>'}
    </section>`;
}

function playoffHTML(s) {
    const sb = s.superBowl;
    const [sx, dx] = s.season < 1970 ? ['AFL', 'NFL'] : ['AFC', 'NFC'];
    const vecchio = s.season < 2000;
    const html = `
    <div class="nh-pb-inner">
        ${confHTML(s, sx, 'sx')}
        <div class="nh-pb-final">
            ${stendardoHTML(s, true)}
            ${garaBox(sb, s, rigaSquadra(sb.winner, true) + rigaSquadra(sb.loser, false), ' nh-g--sb')}
        </div>
        ${confHTML(s, dx, 'dx')}
    </div>
    <p class="nh-pb-note">From ESPN's postseason scoreboard. ESPN doesn't list seeds.%BYE%
    ${vecchio ? "Before 2000 ESPN has these games without their week, so they can't be opened in Game Day." : 'Select a game to open it.'}</p>`;
    // la frase sulle bye solo se nel tabellone ce n'e' una
    return html.replace('%BYE%', html.includes('nh-g--bye') ? ' A bye is a team that started in the Divisional round.' : '');
}

let overlay = null;   // { el, daCronologia } finche' e' aperto

/**
 * Apre l'overlay. Sta su `body`, non dentro la sezione: deve coprire anche la
 * barra in alto. Il tasto indietro del telefono lo chiude: si mette una voce
 * di cronologia con lo stesso indirizzo (niente `hashchange`, la sezione non
 * riparte), come il foglio della partita nella pagina squadra NFL.
 */
function apriPlayoff(sez, anno, stagioni) {
    const s = stagioni.find(x => x.season === +anno);
    if (!s?.playoffs?.length || overlay) return;
    const el = document.createElement('div');
    el.className = 'nh-ov';
    el.innerHTML = `
    <div class="nh-ov-box" role="dialog" aria-modal="true" aria-labelledby="nh-ov-title">
        <header class="nh-ov-bar">
            <div>
                <h2 class="nh-ov-title" id="nh-ov-title">${s.season} playoffs</h2>
                <p class="nh-ov-sub">${esc(s.superBowl.winner.name)} won ${esc(s.superBowl.title)}, ${s.superBowl.winner.score}–${s.superBowl.loser.score} over the ${esc(s.superBowl.loser.name)}.</p>
            </div>
            <button type="button" class="nh-ov-close" aria-label="Close">✕</button>
        </header>
        <div class="nh-ov-body nh-pb">${playoffHTML(s)}</div>
    </div>`;
    segnaSquadra(el);
    document.body.append(el);
    document.body.classList.add('nh-ov-lock');
    overlay = { el, ritorno: document.activeElement, y: scrollY, sr: history.scrollRestoration };
    // finche' l'overlay e' aperto il browser non rimette lo scorrimento che
    // aveva salvato lui: tornando indietro la pagina saltava altrove
    history.scrollRestoration = 'manual';
    history.pushState({ nhPlayoff: true }, '', location.href);
    el.addEventListener('click', (e) => {
        // fuori dalla finestra (il velo) o sulla X
        if (e.target === el || e.target.closest('.nh-ov-close')) chiudiPlayoff(false);
    });
    el.querySelector('.nh-ov-close').focus({ preventScroll: true });
}

/** `daCronologia`: chiuso dal tasto indietro o da un cambio di pagina. */
function chiudiPlayoff(daCronologia) {
    if (!overlay) return;
    const { el, ritorno, y, sr } = overlay;
    overlay = null;
    document.body.classList.remove('nh-ov-lock');
    el.classList.add('is-closing');
    const via = () => el.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) via();
    else setTimeout(via, 200);
    // chiuso dalla X, dal velo o da Esc: si toglie la voce messa all'apertura
    if (!daCronologia && history.state?.nhPlayoff) history.back();
    // si resta dove si era; non quando un link ha portato a un'altra pagina
    const fine = () => { history.scrollRestoration = sr || 'auto'; };
    if (location.hash.startsWith('#nfl-honors')) {
        const resta = () => scrollTo({ top: y, behavior: 'instant' });
        requestAnimationFrame(resta);
        if (!daCronologia) addEventListener('popstate', () => requestAnimationFrame(() => { resta(); fine(); }), { once: true });
        else fine();
    } else fine();
    ritorno?.focus?.({ preventScroll: true });
}

if (typeof window !== 'undefined') {
    addEventListener('popstate', () => chiudiPlayoff(true));
    // un link dentro (una partita → Game Day) porta via: l'overlay se ne va
    addEventListener('hashchange', () => chiudiPlayoff(true));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay) chiudiPlayoff(false); });
}

/** Col filtro squadra attivo, nel tabellone la squadra scelta si accende. */
function segnaSquadra(box) {
    box.querySelectorAll('.nh-g-t').forEach(el => el.classList.toggle('is-me', !!filtro && el.dataset.nhAbbr === filtro));
}

/* ─── filtro squadra e salto al decennio ─────────────────────────────── */

function lega(sez, stagioni) {
    const corpo = sez.querySelector('.nh-body');
    corpo.addEventListener('click', (e) => {
        // il riquadro del Super Bowl apre e chiude la playoff picture; il
        // link "Game ›" dentro di lui resta un link
        const po = e.target.closest('[data-nh-po]');
        if (po && !e.target.closest('a')) {
            apriPlayoff(sez, po.dataset.nhPo, stagioni);
            return;
        }
        const dec = e.target.closest('.nh-rail-dec');
        if (dec) {
            vaiA(sez, +dec.dataset.nhGo, true);
            return;
        }
        const chip = e.target.closest('[data-nh-team]');
        if (chip) {
            filtro = filtro === chip.dataset.nhTeam ? null : chip.dataset.nhTeam;
            // replaceState: il filtro sta nell'indirizzo (si puo' condividere)
            // ma non fa ripartire la sezione ne' riporta in cima.
            history.replaceState(null, '', filtro ? `#nfl-honors/${filtro}` : '#nfl-honors');
            applicaFiltro(sez);
            return;
        }
        if (e.target.closest('[data-nh-clear]')) {
            filtro = null;
            history.replaceState(null, '', '#nfl-honors');
            applicaFiltro(sez);
        }
    });
}

function applicaFiltro(sez) {
    const corpo = sez.querySelector('.nh-body');
    let visibili = 0;
    corpo.querySelectorAll('.nh-chip').forEach(c => c.classList.toggle('is-on', c.dataset.nhTeam === filtro));
    // sul telefono le capsule scorrono di lato: quella scelta (anche da un
    // link #nfl-honors/{SIGLA}) va portata in vista, senza muovere la pagina
    const on = corpo.querySelector('.nh-chip.is-on');
    if (on) {
        const riga = on.parentElement;
        if (riga.scrollWidth > riga.clientWidth && (on.offsetLeft < riga.scrollLeft || on.offsetLeft + on.offsetWidth > riga.scrollLeft + riga.clientWidth - 28)) {
            riga.scrollTo({ left: on.offsetLeft - 12, behavior: 'smooth' });
        }
    }
    corpo.querySelectorAll('.nh-season').forEach(el => {
        const dentro = !filtro || el.dataset.nhTeams.split(' ').includes(filtro);
        el.hidden = !dentro;
        if (dentro) visibili++;
        // dentro una stagione filtrata, spenti i premi di altre squadre
        el.querySelectorAll('.nh-aw').forEach(li => li.classList.toggle('is-dim', !!filtro && !li.dataset.nhAbbrs.split(' ').includes(filtro)));
        el.querySelectorAll('.nh-sb-team').forEach(t => t.classList.toggle('is-dim', !!filtro && t.dataset.nhAbbr !== filtro));
    });
    // sulla linea del tempo si spengono le stagioni nascoste, e i decenni vuoti
    corpo.querySelectorAll('.nh-rail-t').forEach(t => t.classList.toggle('is-off', !!document.getElementById(`nh-${t.dataset.nhGo}`)?.hidden));
    corpo.querySelectorAll('.nh-rail-dec').forEach(b => {
        b.disabled = !corpo.querySelector(`.nh-season[data-nh-dec="${b.dataset.nhDec}"]:not([hidden])`);
    });
    aggiornaSpia(sez);
    const nota = corpo.querySelector('.nh-filter-note');
    nota.hidden = !filtro;
    if (filtro) {
        nota.innerHTML = `<span>Showing <b>${esc(filtro)}</b>: ${visibili} season${visibili === 1 ? '' : 's'} with a Super Bowl appearance or an award.</span>
            <button type="button" class="nh-clear" data-nh-clear>Show all</button>`;
    }
}

/* ─── la linea del tempo ────────────────────────────────────────────────
 *
 * A destra, ferma mentre si scorre: una tacca per stagione (la piu' recente in
 * alto, come la lista), i decenni scritti accanto, e il segno dell'anno che si
 * sta guardando. Si tocca o si trascina per saltare; da tastiera si passa dai
 * decenni, che sono bottoni (sessanta tacche sarebbero sessanta tab). */

function binarioHTML(stagioni) {
    const primaDelDecennio = new Map(); // decennio -> stagione piu' vecchia presente
    for (const s of stagioni) primaDelDecennio.set(Math.floor(s.season / 10) * 10, s.season);
    return `
    <nav class="nh-rail" aria-label="Seasons timeline">
        <div class="nh-rail-track">
            ${stagioni.map(s => {
                const d = Math.floor(s.season / 10) * 10;
                const etichetta = primaDelDecennio.get(d) === s.season
                    ? `<button type="button" class="nh-rail-dec" data-nh-go="${s.season}" data-nh-dec="${d}" aria-label="Go to the ${d}s"><span class="nh-rail-long">${d}s</span><span class="nh-rail-short">${String(d).slice(2)}s</span></button>` : '';
                return `<span class="nh-rail-t${s.season % 10 === 0 ? ' is-dec' : ''}" data-nh-go="${s.season}">${etichetta}</span>`;
            }).join('')}
            <span class="nh-rail-now" aria-hidden="true"><b></b></span>
        </div>
    </nav>`;
}

const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function vaiA(sez, anno, morbido) {
    const lista = [...sez.querySelectorAll('.nh-season:not([hidden])')];
    if (!lista.length) return;
    // la stagione visibile piu' vicina (col filtro alcune sono nascoste)
    const el = lista.reduce((m, x) => (Math.abs(+x.id.slice(3) - anno) < Math.abs(+m.id.slice(3) - anno) ? x : m));
    // 'instant', non 'auto': il sito ha scroll-behavior smooth, e trascinando
    // la lista restava indietro rispetto all'anno sotto il dito
    el.scrollIntoView({ behavior: morbido && !ridotto() ? 'smooth' : 'instant', block: 'start' });
    aggiornaSpia(sez, +el.id.slice(3));
}

/** Il segno dell'anno: la prima stagione la cui fine sta sotto la barra. */
function aggiornaSpia(sez, forzato) {
    const binario = sez.querySelector('.nh-rail');
    // non offsetParent: su un elemento fisso e' sempre null
    if (!binario || !binario.getClientRects().length) return;
    let anno = forzato;
    if (!anno) {
        const soglia = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 64) + 80;
        const viste = [...sez.querySelectorAll('.nh-season:not([hidden])')];
        // in fondo alla pagina le ultime stagioni non arrivano in cima: vale l'ultima
        const inFondo = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
        const el = inFondo ? viste[viste.length - 1] : viste.find(x => x.getBoundingClientRect().bottom > soglia);
        anno = el ? +el.id.slice(3) : null;
    }
    const t = anno && binario.querySelector(`.nh-rail-t[data-nh-go="${anno}"]`);
    const ora = binario.querySelector('.nh-rail-now');
    binario.querySelectorAll('.nh-rail-t.is-now').forEach(x => x.classList.remove('is-now'));
    if (!t) { ora.hidden = true; return; }
    t.classList.add('is-now');
    ora.hidden = false;
    ora.style.transform = `translateY(${t.offsetTop + t.offsetHeight / 2}px)`;
    ora.querySelector('b').textContent = anno;
}

let _spia = null;
function spia(sez) {
    // lo scorrimento si ascolta una volta sola; la sezione si ridisegna a ogni
    // visita, quindi il binario (nuovo ogni volta) si aggancia sempre
    if (!_spia) {
        let attesa = 0;
        _spia = () => {
            if (attesa) return;
            attesa = requestAnimationFrame(() => { attesa = 0; aggiornaSpia(sez); });
        };
        addEventListener('scroll', _spia, { passive: true });
        addEventListener('resize', _spia, { passive: true });
    }
    // la sezione si mostra dopo il disegno: il segno va messo quando ha misure
    requestAnimationFrame(() => aggiornaSpia(sez));

    // toccare o trascinare sulla tacca porta a quella stagione
    const binario = sez.querySelector('.nh-rail-track');
    if (!binario) return;
    const annoDa = (y) => {
        const tacche = [...binario.querySelectorAll('.nh-rail-t')];
        const r = binario.getBoundingClientRect();
        const i = Math.max(0, Math.min(tacche.length - 1, Math.floor((y - r.top) / (r.height / tacche.length))));
        return +tacche[i].dataset.nhGo;
    };
    let trascina = false;
    binario.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.nh-rail-dec')) return; // il click del bottone ci pensa lega()
        trascina = true;
        binario.setPointerCapture(e.pointerId);
        binario.classList.add('is-drag');
        vaiA(sez, annoDa(e.clientY), false);
        e.preventDefault();
    });
    binario.addEventListener('pointermove', (e) => { if (trascina) vaiA(sez, annoDa(e.clientY), false); });
    const fine = () => { trascina = false; binario.classList.remove('is-drag'); };
    binario.addEventListener('pointerup', fine);
    binario.addEventListener('pointercancel', fine);
}
