/**
 * Magazine — "Topina Weekly", la prima pagina del settimanale della lega.
 *
 * Chi fa cosa:
 *  - data/magazine-desk.js   sceglie la notizia e prepara i testi;
 *  - data/magazine-voices.js le frasi;
 *  - questo file             impagina.
 * La struttura del giornale vive in UN SOLO posto, `paperTemplate()`: chi
 * aggiunge un'edizione non la tocca, prepara le stesse caselle e gliele passa.
 * Ogni settimana cambiano la foto d'apertura, la disposizione (classi `mg-l-*`)
 * e il carattere del titolo (`mg-t-*`): l'ordine dei blocchi resta quello.
 *
 * EDIZIONE POST-DRAFT — l'unica che non racconta una giornata: sta in fondo
 * alla tendina delle week (è il numero zero della stagione) e riempie le
 * stesse caselle con le pagelle del draft. Il voto NON si ricalcola qui: si
 * importa il motore di Draft Grades, perché in tutto il sito il voto è uno.
 * È anche l'unica edizione possibile prima del kickoff, quindi `loadYear`
 * chiede il draft insieme alla stagione.
 */

import {
    fetchFantasyData, fetchDraftData, flattenDraft, processStandings, weeksWithPending,
    displayName, SEASONS_DESC, CURRENT_SEASON, getSeasonConfig, getWeekCount,
} from '../data.js?v=601';
import { TEAM_KEYS, TEAM_PALETTE } from '../data/team-config.js?v=539';
import { TEAMS, STADI } from './team.js?v=970';
import { getLeagueData } from '../data/league-data.js?v=593';
import { getHonorsBundle } from '../data/honors.js?v=731';
import { calendarioCasa } from '../data/calendario-casa.js?v=1';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { redazione, weekChiusa, tabellino, articolo, RIEMPITIVI } from '../data/magazine-desk.js?v=1';
import {
    pickSeeded as pick, poss, inWords, cap, PRICES, EARS, BYLINES,
    DRAFT_LEDES, DRAFT_GM_QUOTES, DRAFT_GM_DEFENSE_QUOTES, DRAFT_STEAL_LINES, DRAFT_REACH_LINES, DRAFT_CLOSERS,
} from '../data/magazine-voices.js?v=520';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { gameCenterFieldSVG } from '../ui/field-gc-svg.js?v=16';
import { leagueShieldSVG, markSVG, LEAGUE_MARK, SB_LOGO_INK, sbEdition } from '../ui/sb-logo-svg.js?v=15';
import { modernLogoSVG, modernTheme } from '../ui/sb-logo-moderno.js?v=5';
// Edizione post-draft: lo stesso motore di Draft Grades, con la stessa
// catena usata dalle card della home (vedi home.js:loadPostDraftGrades).
import { getSeasonProjections } from '../data/projections.js?v=730';
import { getHistoryIndex } from '../data/player-history.js?v=599';
import { predictSeason } from '../data/draft-predictions.js?v=700';
import { evaluateLeague } from '../data/team-eval.js?v=600';
import { computeDraftGrade, getDraftGradeCalib, getAdpDispersion } from '../data/draft-grade.js?v=73';
import { computeGrades, makeEvaluator } from './draftgrades.js?v=952';

let initialized = false;
let currentYear = CURRENT_SEASON;
let currentWeek = 1;
const _cache = {};
const _redazioni = {};       // anno -> la redazione di quella stagione
/* L'edizione post-draft non e' una giornata: sta PRIMA della week 1 e vive
   su una "week" fittizia, perche' tutta la sezione ragiona per week. */
const DRAFT_WEEK = 'draft';
const _draftEditions = {};   // anno -> { picks, grades, dg, pred }

const P = (v) => parseFloat(v) || 0;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const teamOf = (raw) => TEAMS[TEAM_KEYS[displayName(raw)]] || null;
const nameOf = (raw) => teamOf(raw)?.name || displayName(raw);
const keyOf = (raw) => TEAM_KEYS[displayName(raw)] || null;
const CHIAVI = Object.values(TEAM_KEYS);
const NOMI = Object.fromEntries(CHIAVI.map(k => [k, TEAMS[k]?.name || k]));
/** Nomi per titoli e tabelle: "Capi dei Pianeti" non entra da nessuna parte */
const CORTI = Object.fromEntries(CHIAVI.map(k => [k, NOMI[k].split(' ')[0]]));

/**
 * La foto di apertura: il campo DISEGNATO, lo stesso del Game Center
 * (js/ui/field-gc-svg.js). Fino al 2026-09-09 qui c'era uno dei dodici
 * wallpaper da ~3,5 MB — il magazine era rimasto l'ultimo a scaricarli — con
 * le end zone rosse per tutti, cioè un campo che non diceva di chi fosse.
 * Disegnato le end zone prendono i colori delle due squadre, arriva insieme
 * al modulo e non c'è più niente da scaricare.
 *
 * Nell'edizione Super Bowl il campo è verniciato come quello vero: i due
 * loghi dell'edizione sulle 25 e lo scudetto di lega sulle 50, identici al
 * Game Center. `idPrefix` diverso da quello del Game Center perché le due
 * sezioni convivono nel DOM e gli id dentro l'SVG sono globali.
 */
function heroFieldSVG(nameA, nameB, { finale = false, year = null } = {}) {
    const ed = year != null ? sbEdition(year) : null;
    return gameCenterFieldSVG({
        className: 'mg-field',
        left: { name: nameA, color: TEAMS[TEAM_KEYS[nameA]]?.color },
        right: { name: nameB, color: TEAMS[TEAM_KEYS[nameB]]?.color },
        endzone: 'team',
        show: { logo: finale, mid: finale },
        logo: (rect, i) => modernLogoSVG({
            edition: ed, embed: rect, crop: true, idPrefix: `mgsb${year}-${i}`,
        }),
        logoYards: 16, logoRatio: SB_LOGO_INK.ratio,
        // lo scudetto vero (Logos/nfl-shield.png), come nel Game Center;
        // quello disegnato resta il ripiego se il file manca
        mid: (rect) => markSVG({ href: LEAGUE_MARK, embed: rect, idPrefix: `mgtl${year}`,
            fallback: leagueShieldSVG({ embed: rect, idPrefix: `mgtlfb${year}` }) }),
    });
}

// ─── Init & navigazione ──────────────────────────────────────────

export function initMagazine() {
    if (initialized) return;
    initialized = true;

    const container = document.getElementById('magazine-content');
    if (!container) return;

    // Anno e week in due tendine affiancate, come nel resto del sito: qui
    // erano rimaste due file di capsule, e con otto stagioni e diciassette
    // week occupavano piu' spazio della testata del giornale.
    // Week e anno in una riga sola, allineata a destra: e' la stessa `pick-row`
    // di Game Center, Draft e Analysis. L'anno sta per ultimo — piu' a destra —
    // ed e' quello rosso, perche' `[data-pick-id="year"]` e' l'aggancio con cui
    // il CSS lo distingue dall'altra scelta.
    container.innerHTML = `
        <div class="pick-row" id="mg-pick-row"></div>
        <div id="mg-paper"><div class="loading-state"><div class="spinner"></div><p>Printing...</p></div></div>`;

    montaPicks();
    loadYear(currentYear);
}

/* Le week dell'anno in corso, tenute qui perche' servono a ridisegnare la
   riga delle tendine anche quando cambia solo la week. */
let _played = [];
let _config = null;
let _hasDraft = false;

/** Week e anno, ridisegnate insieme: sono una riga sola. */
function montaPicks() {
    const box = document.getElementById('mg-pick-row');
    if (!box) return;

    const anni = SEASONS_DESC;
    // Confronto per stringa: `SEASONS` sono stringhe, e cercare un numero
    // farebbe ripiegare la capsula sulla prima voce.
    const iAnno = anni.findIndex(y => String(y) === String(currentYear));
    const vociAnno = anni.map(y => ({ value: String(y), label: String(y) }));

    let settimane = '';
    if (_config && (_played.length || _hasDraft)) {
        // le week dalla piu' recente e, in fondo, il draft: e' il numero zero
        // della stagione, non una giornata, quindi chiude la lista
        const ordine = [..._played].reverse().map(String);
        if (_hasDraft) ordine.push(DRAFT_WEEK);
        const voci = ordine.map(w => ({
            value: w,
            label: w === DRAFT_WEEK ? 'Draft'
                : +w === _config.superBowlWeek ? 'Super Bowl'
                    : +w === _config.playoffWeek ? 'Playoffs' : `Week ${w}`,
        }));
        const i = ordine.indexOf(String(currentWeek));
        settimane = pickDropdownHTML('week', voci, i < 0 ? 0 : i);
    }

    box.innerHTML = settimane + pickDropdownHTML('year', vociAnno, iAnno < 0 ? 0 : iAnno);
    bindPickDropdown(box, (id, valore) => {
        if (id === 'year') {
            if (String(valore) === String(currentYear)) return;
            loadYear(String(valore));
            return;
        }
        const w = valore === DRAFT_WEEK ? DRAFT_WEEK : parseInt(valore, 10);
        if (String(w) === String(currentWeek)) return;
        currentWeek = w;
        montaPicks();
        renderEdition();
    });
}

async function loadYear(year) {
    currentYear = year;
    _played = []; _config = null;   // le week sono quelle dell'anno vecchio
    montaPicks();                   // la capsula non si riscrive da sola
    const paper = document.getElementById('mg-paper');
    paper.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Printing the ${year} edition...</p></div>`;

    // Stagione e draft si chiedono INSIEME: prima del kickoff l'unica edizione
    // possibile e' quella del draft, e senza questa richiesta la pagina si
    // fermerebbe a "stagione non ancora cominciata" proprio quando c'e' la
    // notizia piu' fresca dell'anno.
    const [data, picks] = await Promise.all([
        _cache[year] ?? fetchFantasyData(year).catch(() => null),
        fetchDraftData(year).then(flattenDraft).catch(() => []),
    ]);
    if (currentYear !== year) return;   // l'utente ha gia' cambiato anno
    _cache[year] = data;
    _hasDraft = (picks?.length || 0) >= 4;

    // week giocate (con punteggi reali)
    const played = [];
    for (let w = 1; w <= getWeekCount(data); w++) {
        const wk = data.weeks?.[String(w)];
        if (wk?.matchups?.some(m => m.team1 && m.team2 && (P(m.team1.score) > 0 || P(m.team2.score) > 0))
            // una giornata ancora in corso non va in stampa: niente titoli su partite aperte
            && (String(year) !== String(CURRENT_SEASON) || weekChiusa(wk))) played.push(w);
    }
    if (!played.length && !_hasDraft) {
        const msg = data?.weeks ? `${year} season not started yet` : `No edition for ${year}`;
        paper.innerHTML = `<div class="empty-state"><p class="empty-state-text">${msg}</p></div>`;
        return;
    }

    // ultima edizione = ultima week giocata, o il draft se non si e' giocato
    currentWeek = played.length ? played[played.length - 1] : DRAFT_WEEK;
    _played = played;
    _config = getSeasonConfig(year);
    montaPicks();
    renderEdition();
}

// ─── L'edizione ──────────────────────────────────────────────────

const POSTI = ['', 'first', 'second', 'third', 'last'];
const ROMANI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];

async function redazioneDi(year) {
    if (_redazioni[year]) return _redazioni[year];
    const dati = _cache[year], cfg = getSeasonConfig(year), lega = await getLeagueData();
    const edizione = sbEdition(year);
    return (_redazioni[year] = redazione({
        anno: year, dati, stagioni: lega.seasons, cfg, nomi: NOMI, corti: CORTI, stadi: STADI, keyOf,
        citta: modernTheme(edizione).city, romano: ROMANI[edizione] || edizione,
        calendario: calendarioCasa({
            settimane: weeksWithPending(dati), anno: +year, cfg, nome: displayName,
            classifica: processStandings(dati, String(year)).map(t => TEAM_KEYS[displayName(t.name)]),
        }),
    }));
}

async function renderEdition() {
    if (String(currentWeek) === DRAFT_WEEK) return renderDraftEdition();
    const paper = document.getElementById('mg-paper');
    const year = currentYear, week = currentWeek;
    const finale = week === getSeasonConfig(year).superBowlWeek;
    const [desk, bundle] = await Promise.all([redazioneDi(year), finale ? getHonorsBundle(year).catch(() => null) : null]);
    if (currentYear !== year || currentWeek !== week) return; // l'utente ha già cambiato edizione
    const ed = desk.edizione(week);
    if (!ed) {
        paper.innerHTML = `<div class="empty-state"><p class="empty-state-text">No matchup this week</p></div>`;
        return;
    }
    if (ed.finale) ed.secondary = serataPremi(ed, bundle) || ed.secondary;
    paper.innerHTML = paperTemplate({
        ...ed, year,
        nome: ed.finale ? `${NOMI[ed.vincitore]} Weekly` : 'Topina Weekly',
        accento: ed.vincitore,
        foto: fotoHTML(ed.foto, year),
        timbro: ['week', week],
        folio: `Vol. ${ROMANI[ed.testata.volume]} · No. ${ed.testata.numero}`,
    });
    pareggia(paper);
    loadHeadshots(paper, year);
}

/**
 * La spalla dell'edizione Super Bowl: l'MVP della finale (il migliore della
 * partita, come nella NFL vera) e, accanto, i Topina Honors della stagione —
 * che sono un'altra cosa e hanno un altro vincitore.
 */
function serataPremi(ed, bundle) {
    if (!bundle?.revealed || !ed.mvp) return null;
    const di = (id) => bundle.awards.find(a => a.id === id)?.winner;
    const mvp = di('mvp'), dpoy = di('dpoy'), opoy = di('opoy'), coach = di('coach'), { uomo, stat, squadra } = ed.mvp;
    if (!mvp) return null;
    const f = (n) => (+n).toFixed(2);
    return {
        title: `Super Bowl MVP: ${uomo.name}`,
        subtitle: `${f(P(uomo.fantasy_points))} points on the biggest stage of the year.`,
        uomo: { nome: uomo.name, nfl: uomo.nfl_team || '', pos: uomo.position_in_team || uomo.position || '' },
        testo: [
            `Nobody in either lineup did more. ${uomo.name} finished the final with ${stat || 'a full day of work'}, and ${squadra} have their trophy.`,
            `“When the season comes down to one afternoon you find out who wants the ball,” said the ${squadra} coach. “We did not have to look very far.”`,
            ...(ed.secondary ? [`<b class="mg-run">Also played.</b> ${ed.secondary.testo[0].replace(/<span class="mg-dateline">.*?<\/span> /, '')}`] : []),
        ],
        small: 'Topina Honors', big: 'MVP',
        sub: mvp.name, subText: `${f(mvp.total)} points in the regular season${NOMI[mvp.teamKey] ? `, for ${NOMI[mvp.teamKey]}` : ''}.`,
        ritratto: { nome: mvp.name, nfl: mvp.nfl || '', pos: mvp.pos || '' },
        p1: [dpoy && `<b>Defensive Player of the Year.</b> ${dpoy.name}, ${f(dpoy.total)} points.`,
            opoy && opoy.name !== mvp.name && `<b>Offensive Player of the Year.</b> ${opoy.name}, ${f(opoy.total)} points.`].filter(Boolean).join(' '),
        p2: `${coach ? `<b>Coach of the Year.</b> ${NOMI[coach.teamKey]}, who got ${coach.efficiency.toFixed(1)}% of the points available out of their roster. ` : ''}<a href="#honors">All the winners in Topina Honors.</a>`,
    };
}

/**
 * Il titolo a misura e la chiusura delle colonne.
 * Le due colonne dell'apertura finiscono alla stessa altezza, come su un
 * foglio vero: le tabelle di riempimento restano solo se c'è posto, e quel
 * che avanza si distribuisce fra le rubriche (se è poco).
 */
function pareggia(paper) {
    // il titolo riempie la colonna senza andare a capo: si misura, perché le
    // lettere non sono tutte larghe uguali
    const titolo = paper.querySelector('.title-text');
    if (titolo?.offsetWidth) {
        titolo.classList.add('mg-misura');
        const largo = Math.max(...[...titolo.children].map(x => x.offsetWidth));
        titolo.style.fontSize = `min(5.6rem, ${(parseFloat(getComputedStyle(titolo).fontSize) / largo * 98).toFixed(2)}cqi)`;
        titolo.classList.remove('mg-misura');
    }
    const sx = paper.querySelector('.column--left'), dx = paper.querySelector('.column--right');
    if (!sx?.offsetWidth || matchMedia('(max-width: 760px)').matches) return;
    const riga = sx.parentElement;
    riga.style.alignItems = 'flex-start';
    const extra = [...dx.querySelectorAll('[data-riempi]')];
    while (extra.length && dx.offsetHeight > sx.offsetHeight + 24) extra.pop().remove();
    const avanzo = sx.offsetHeight - dx.offsetHeight;
    dx.classList.toggle('mg-spazi', avanzo > 0 && avanzo / dx.querySelectorAll('section').length < 34);
    riga.style.alignItems = '';
}

/** Foto giocatori nel giornale (stesso servizio di draft/analisi) */
function loadHeadshots(paper, year) {
    paper.querySelectorAll('.mg-headshot[data-player-name]').forEach(async (img) => {
        if (!img.dataset.playerName) return;
        img.onerror = () => {
            if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg';
        };
        try {
            const url = await playerImageService.getPlayerImageUrl(
                img.dataset.playerName, img.dataset.team, img.dataset.pos, year);
            if (url) img.src = url;
        } catch { /* resta il fallback */ }
    });
}

// ─── La foto d'apertura ──────────────────────────────────────────

const ritratto = (u, cls = '') => `<img class="mg-headshot ${cls}" src="images/fallback-player.svg" data-player-name="${esc(u.nome)}" data-team="${esc(u.nfl)}" data-pos="${esc(u.pos)}" alt="${esc(u.nome)}">`;
const colori = (k) => { const c = TEAM_PALETTE[k]; return `--c1:${c.identity};--c2:${c.ink}`; };

/** La corsa al primo posto: una linea per squadra, la posizione settimana per settimana */
function corsaSVG(sett) {
    const W = 640, H = 330, x0 = 22, x1 = W - 128, n = sett.length;
    const x = (i) => x0 + (x1 - x0) * i / Math.max(1, n - 1), y = (p) => 40 + p * 76;
    const linee = CHIAVI.map(k => {
        const pos = sett.map(s => s.indexOf(k)), c = TEAM_PALETTE[k].identity;
        const d = pos.map((p, i) => (i ? `C${(x(i - 1) + x(i)) / 2} ${y(pos[i - 1])} ${(x(i - 1) + x(i)) / 2} ${y(p)} ${x(i)} ${y(p)}` : `M${x(0)} ${y(p)}`)).join('');
        const prima = pos.at(-1) === 0;
        return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${prima ? 9 : 5}" stroke-linecap="round" opacity="${prima ? 1 : .75}"/>
            <circle cx="${x(n - 1)}" cy="${y(pos.at(-1))}" r="${prima ? 11 : 8}" fill="${c}"/>
            <text x="${x1 + 20}" y="${y(pos.at(-1)) + 6}" font-size="${prima ? 21 : 17}" font-weight="${prima ? 700 : 400}">${pos.at(-1) + 1}. ${CORTI[k]}</text>`;
    }).join('');
    const assi = sett.map((_, i) => `<line x1="${x(i)}" x2="${x(i)}" y1="20" y2="290" stroke="#000" stroke-opacity=".13"/>${n < 12 || i % 2 === 0 || i === n - 1 ? `<text x="${x(i)}" y="314" text-anchor="middle" font-size="13">${i + 1}</text>` : ''}`).join('');
    return `<svg class="mg-corsa" viewBox="0 0 ${W} ${H}" role="img" aria-label="League position by week">${assi}${linee}</svg>`;
}

/** Ogni tipo di foto ha lo stesso posto e la sua didascalia */
function fotoHTML(f, year) {
    let dentro;
    if (f.kind === 'stadium') dentro = `<div class="mg-print"><img src="images/stadi/${f.k}-s.webp" alt="${esc(STADI[f.k])}" loading="lazy"></div>`;
    else if (f.kind === 'portrait') dentro = `<div class="mg-print mg-uomo" style="${colori(f.uomo.k)}"><b>${f.uomo.punti}</b>${ritratto(f.uomo)}</div>`;
    else if (f.kind === 'duel') dentro = `<div class="mg-duello">${[f.a, f.b].map(u => `<div class="mg-print" style="${colori(u.k)}">${ritratto(u)}<span><i>${u.nome}</i><b>${u.punti}</b></span></div>`).join('')}</div>`;
    else if (f.kind === 'race') dentro = corsaSVG(f.sett);
    else if (f.kind === 'tape') dentro = `<table class="mg-tape"><thead><tr><th>${f.a}</th><th></th><th>${f.b}</th></tr></thead><tbody>${f.righe.map(r => `<tr><td class="${r.pa >= r.pb ? 'vince' : ''}">${r.a}<b>${r.pa.toFixed(1)}</b></td><th>${r.et}</th><td class="${r.pb > r.pa ? 'vince' : ''}"><b>${r.pb.toFixed(1)}</b>${r.b}</td></tr>`).join('')}</tbody><tfoot><tr><td><b>${f.sa}</b></td><th>Total</th><td><b>${f.sb}</b></td></tr></tfoot></table>`;
    else dentro = heroFieldSVG(NOMI[f.a], NOMI[f.b], { finale: f.finale, year });
    const disegno = ['race', 'tape', 'field'].includes(f.kind);
    return `<figure class="story-featured-photo mg-k-${f.kind}">${dentro}<figcaption>${f.caption} <em>${disegno ? 'Weekly Graphics' : 'Weekly Photo'}</em></figcaption></figure>`;
}

// ─── Il giornale ─────────────────────────────────────────────────

/* L'indice in fondo: pagine vere del sito. Le prime due ci sono sempre, le
   altre girano. */
const INDICE = [['Players', 'leaders'], ['Trends', 'trends'], ['Waivers', 'waivers'], ['Tactics', 'nfl-tactics'], ['NFL Games', 'nfl-games'], ['Rivalries', 'nfl-rivalries'],
    ['Draft Grades', 'draftgrades'], ['All-Pro', 'allpro'], ['Honors', 'honors'], ['Hall of Fame', 'halloffame'], ['Locker Room', 'locker-room'], ['History', 'history'], ['Stats', 'stats']];

/** Le combinazioni d'impaginazione: colonna a sinistra o a destra, foto a fianco o in testa */
const IMPAGINAZIONI = ['', 'mg-l-col', 'mg-l-wide', 'mg-l-foto', 'mg-l-col mg-l-wide', 'mg-l-foto mg-l-spalla', 'mg-l-col mg-l-foto', 'mg-l-wide mg-l-spalla'];
const TITOLI = ['mg-t-roman', 'mg-t-caps', 'mg-t-italic'];
const FORTI = ['blowout', 'recordHigh', 'recordLow', 'title', 'upset', 'streakEnd'];

/**
 * IL TEMPLATE DEL GIORNALE — unico posto in cui vive la struttura DOM, uguale
 * per ogni edizione (settimanale, playoff, Super Bowl, post-draft).
 */
function paperTemplate(t) {
    const { head, cq, paras, notesTexts, colonna, strip, secondary: s, numeri, foot, impaginazione: i } = t;
    const indice = [['Standings', 'standings'], ['Schedule', 'schedule'], ...INDICE.map((_, j) => INDICE[(j + i * 3) % INDICE.length]).slice(0, 6)];
    const stileTitolo = FORTI.includes(t.taglio) ? 'mg-t-caps' : TITOLI[i % 3];
    const lungo = Math.max(head.l1.length, head.l2.length, 9) * (stileTitolo === 'mg-t-caps' ? 1.42 : 1);
    const pagina = [`${t.taglio === 'title' ? 'mg-l-wide' : IMPAGINAZIONI[i % IMPAGINAZIONI.length]}`, stileTitolo].join(' ');

    return `
<div class="mag-wrapper">
<div class="news-page ${pagina}" style="${colori(t.accento)};--len:${lungo.toFixed(1)}">
  <div class="publisher">
    <div class="mg-orecchio">${t.testata.ear1.join('<br>')}</div>
    <div class="publisher_name"><h1 style="--n:${t.nome.length}">${t.nome}</h1></div>
    <div class="mg-orecchio">Price<br><b>${t.testata.prezzo}</b></div>
    <div class="mg-folio"><span>${t.folio}</span><span>${t.testata.data}</span><span>The official weekly of the Topina League since 2019</span></div>
  </div>
  <div class="exclusive-story">
    <div class="exclusive-story__marker">${strip.marker}</div>
    <div class="exclusive-story__preview">
      <div class="preview-title"><span>${strip.t1}</span> <span>${strip.t2}</span></div>
      <div class="preview-content-wrapper">
        <div class="preview-content"><p>${strip.left}</p><p>${strip.right}</p></div>
        <a class="preview-content--link" href="${strip.href}">${strip.link}</a>
      </div>
    </div>
  </div>
  <div class="stories">
    <div class="story story--main">
      <div class="column column--left">
        <div class="story-title">
          <div class="mg-occhiello">${head.vertical}</div>
          <h2 class="title-text"><span>${head.l1}</span> <span>${head.l2}</span></h2>
          <p class="mg-sommario">${head.deck}</p>
          <p class="mg-byline">${head.firma}</p>
        </div>
        <div class="story-content">
          <div class="story-column column--first">
            ${paras.filter(Boolean).map(p => `<p>${p}</p>`).join('')}
          </div>
          <div class="story-column column--second-third">
            ${t.foto}
            <div class="blockquote-wrapper">
              <div class="blockquote-title"><div class="text--superscript">${cq.title.sup}</div><div class="text--normal">${cq.title.main}</div></div>
              <div class="blockquote-content">${cq.quote}<cite>${cq.firma}</cite></div>
            </div>
            <div class="mg-brevi">${notesTexts.filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="column column--right">
        <div class="author"><div class="name">${colonna.nome}</div><div class="footnote">${colonna.sotto}</div></div>
        ${colonna.voci.map(v => `<section${v.riempi ? ' data-riempi' : ''}>${v.titolo ? `<h4>${v.titolo}</h4>` : ''}${v.testo.startsWith('<table') ? v.testo : `<p>${v.testo}</p>`}</section>`).join('')}
      </div>
    </div>
    ${s ? `
    <div class="story story--secondary">
      <div class="column first">
        <h3 class="story-title--secondary">${s.title}<span class="mag-subtitle">${s.subtitle}</span></h3>
        <div class="mg-spalla">${ritratto(s.uomo)}${s.testo.map(p => `<p>${p}</p>`).join('')}</div>
      </div>
      <div class="column second">
        <div class="story-title--third">
          <div class="first-part"><small>${s.small}</small>${s.big}</div>
          <div class="second-part">${s.sub}<small>${s.subText}</small></div>
        </div>
        <div class="story-content--third${s.tabella ? ' mg-agate-testo' : ''}">
          ${s.tabella || ritratto(s.ritratto)}<p>${s.p1}</p><p>${s.p2}</p>
        </div>
      </div>
    </div>` : ''}
  </div>

  <div class="weather">
    <div class="section-divider"><span>${numeri.titolo}</span></div>
    <div class="column--weathers">${numeri.voci.slice(0, 6).map(w => `
      <div class="column--weather">
        <div class="weather_value ${w.mod ? `text_shadow--${w.mod}` : ''}">${w.value}<sup>${w.unit}</sup></div>
        <div class="weather_city">${w.label}</div>
        <div class="mg-nota">${w.note || ''}</div>
      </div>`).join('')}
    </div>
  </div>

  <div class="story--footer">
    <div class="story-title--footer">${foot.title}</div>
    <div class="story_page_number"><div>${t.timbro[0]}</div><div class="number">${t.timbro[1]}</div></div>
    <div class="story_excerpt"><b>${foot.line1}</b><span>${foot.line2}</span></div>
  </div>

  <nav class="news-topics" aria-label="Inside"><b>Inside</b>${indice.map(([et, h], j) => `<a href="#${h}">${et}<i>${j + 2}</i></a>`).join('')}</nav>
</div>
</div>`;
}

// ─── EDIZIONE POST-DRAFT ─────────────────────────────────────────

/**
 * Il numero del giorno dopo il draft. Stessa identica struttura del
 * settimanale — cambia solo cosa si mette nelle caselle: al posto dei due
 * matchup ci sono le pagelle, il colpo di mano e il tabellone.
 *
 * IL VOTO NON SI RICALCOLA QUI. Arriva dallo stesso motore che alimenta
 * Draft Grades e le card della home (computeGrades/makeEvaluator +
 * computeDraftGrade): un solo voto in tutto il sito, altrimenti il giornale
 * finirebbe per contraddire la sezione che lo assegna. Il giornale ci mette
 * le parole, non i numeri.
 *
 * Le pagelle sono un di piu': se manca un pezzo dei dati (proiezioni assenti
 * — e' il caso del 2019 —, ADP o soglie di calibrazione) l'edizione esce lo
 * stesso e racconta il draft senza voti, invece di non uscire affatto.
 */
async function loadDraftEdition(year) {
    if (_draftEditions[year]) return _draftEditions[year];
    _draftEditions[year] = (async () => {
        const picks = await fetchDraftData(year).then(flattenDraft).catch(() => []);
        if (picks.length < 4) return null;   // draft non fatto, o appena iniziato

        let grades = null, dg = null, pred = null;
        try {
            const [proj, histIndex, adpDisp, calib] = await Promise.all([
                getSeasonProjections(year),
                getHistoryIndex(year).catch(() => null),
                getAdpDispersion(year).catch(() => null),
                getDraftGradeCalib().catch(() => null),
            ]);
            const evaluator = makeEvaluator(proj, histIndex, year);
            grades = computeGrades(picks, evaluator.valueOf, {
                mode: 'proj', proj, seasonPlayed: false, actualPlayers: {},
                detailOf: evaluator.detailOf,
            });
            dg = computeDraftGrade(grades, proj, { adpDisp, calib });
            // predictSeason legge value/pos/nfl dalle pick, evaluateLeague
            // attacca g.tsi allo stesso array: nessuna delle due legge l'altra
            [pred] = await Promise.all([
                predictSeason(year, grades).catch(() => null),
                evaluateLeague(grades, year).catch(() => null),
            ]);
        } catch (e) {
            console.warn('[magazine] pagelle del draft non disponibili:', e.message);
        }
        return { year, picks, grades, dg, pred };
    })();
    return _draftEditions[year];
}

async function renderDraftEdition() {
    const paper = document.getElementById('mg-paper');
    const year = currentYear;
    paper.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Printing the ${year} draft edition...</p></div>`;

    const ed = await loadDraftEdition(year);
    if (currentYear !== year || String(currentWeek) !== DRAFT_WEEK) return; // edizione gia' cambiata
    if (!ed) {
        paper.innerHTML = `<div class="empty-state"><p class="empty-state-text">No draft edition for ${year}</p></div>`;
        return;
    }
    paper.innerHTML = paperTemplate(draftParts(ed));
    pareggia(paper);
    loadHeadshots(paper, year);
}

/**
 * Le caselle del giornale riempite con il draft. Tutto quello che segue e'
 * generato dai numeri del motore: nessun testo scritto a mano su una squadra
 * o su un giocatore in particolare.
 */
function draftParts(ed) {
    const { year, picks, dg, pred } = ed;
    const seed = +year;
    const rounds = Math.max(...picks.map(p => p.round));

    // squadre in ordine di pagella (o, senza pagelle, in ordine di prima scelta)
    const teamPicks = {};
    picks.forEach(p => {
        const k = keyOf(p.team);
        if (k) (teamPicks[k] = teamPicks[k] || []).push(p);
    });
    const order = dg ? dg.ranking.filter(k => teamPicks[k]) : Object.keys(teamPicks);
    const rows = order.map((key, i) => ({
        key, rank: i + 1,
        name: NOMI[key] || key,
        t: dg?.byKey?.[key] || null,
        picks: (teamPicks[key] || []).sort((a, b) => a.pick - b.pick),
    }));
    const best = rows[0], worst = rows[rows.length - 1];

    // tutte le pick valutate, con la squadra che le ha fatte attaccata
    const allRes = rows.flatMap(r => (r.t?.picks || []).map(x => ({ ...x, teamKey: r.key, teamName: r.name })));
    const capturable = allRes.filter(r => r.capturable);
    // Il colpo: la pick col voto piu' alto, cercata PRIMA fra i giri dal
    // secondo in poi. Al primo giro nessuno puo' rubare niente a nessuno — il
    // voto e' costruito per essere neutro rispetto al giro, ma "colpo di mano"
    // su una scelta che nessuno poteva anticipare non e' una notizia.
    // Servono anche le pick con una percentuale di sopravvivenza: l'ultima
    // scelta di ogni squadra non ha un turno successivo, quindi non ha niente
    // da raccontare su chi stava per portarla via.
    const byScore = (a, b) => b.score - a.score || b.vor - a.vor;
    const stealPool = capturable.filter(r => r.survivalPct != null);
    const steal = [...stealPool].filter(r => r.round >= 2).sort(byScore)[0]
        || [...stealPool].sort(byScore)[0]
        || [...capturable].sort(byScore)[0] || null;
    const reach = [...capturable].filter(r => r.bestAlt && (!steal || r.pick !== steal.pick))
        .sort((a, b) => a.score - b.score)[0] || null;

    const posCount = {};
    picks.forEach(p => { posCount[p.pos] = (posCount[p.pos] || 0) + 1; });
    const firstAt = (pos) => picks.find(p => p.pos === pos) || null;
    const topPos = Object.entries(posCount).sort((a, b) => b[1] - a[1])[0] || null;
    const round1 = picks.filter(p => p.round === 1);
    const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);
    const primo = elenco(round1.map(p => `${p.player} to ${nameOf(p.team)}`));

    // ── Il pezzo principale ───────────────────────────────────────
    const c = best.t?.components;
    const [l1, l2] = best.t
        ? pick([[`${CORTI[best.key]} win`, 'the draft'], ['Top of the class:', CORTI[best.key]], [`An ${best.t.letter} for`, CORTI[best.key]]].slice(0, /^A/.test(best.t.letter) ? 3 : 2), seed)
        : [`${picks.length} picks later,`, 'the league is ready'];
    const deck = best.t
        ? `${best.name} earn ${best.t.grade} out of 100 from the Draft Grades desk. ${worst.name} finish last with ${worst.t.grade}.`
        : `${cap(inWords(rounds))} rounds, four teams and not a single regret so far.`;

    const giudizio = !c ? '' : c.talentRank === 1 && c.efficiencyRank === 1 ? 'They took the best players and paid little for them. The two rarely go together.'
        : c.talentRank === 1 ? 'No roster in the league is richer, even if the board handed them a gift or two along the way.'
            : c.efficiencyRank === 1 ? 'Others left with more talent. Nobody got more out of every single turn.'
                : 'There was no one dazzling moment. They kept a steady hand while others fell in love with names.';
    const p1 = `${pick(DRAFT_LEDES, seed)} ${best.t
        ? `The ${year} draft closed after ${picks.length} picks in ${rounds} rounds, and the best grade belongs to ${best.name}: ${best.t.grade} out of 100, ${/^[AF]/.test(best.t.letter) ? 'an' : 'a'} ${best.t.letter}. They rank ${POSTI[c.talentRank]} for talent, with starters worth ${c.starterVOR} points above replacement level, and ${POSTI[c.efficiencyRank]} for how well they read the board. ${giudizio}`
        : `The ${year} draft closed after ${picks.length} picks in ${rounds} rounds. First off the board was ${picks[0].player}${picks[0].pos ? ` (${picks[0].pos})` : ''}, taken by ${nameOf(picks[0].team)}${topPos ? `; the most popular position of the night was ${topPos[0]}, with ${topPos[1]} names called` : ''}.`}`;

    let p2;
    if (steal) {
        p2 = pick(DRAFT_STEAL_LINES, seed)({ player: steal.player, pos: steal.pos, pick: steal.pick, round: steal.round, pct: steal.survivalPct ?? 0, team: steal.teamName });
        if (steal.scarcity >= 20) p2 += ` Behind him the position fell off by ${steal.scarcity} points, so anyone still waiting for a ${steal.pos} found crumbs.`;
        else if (steal.takenBy && NOMI[steal.takenBy.teamKey]) p2 += ` The likeliest thief was ${NOMI[steal.takenBy.teamKey]}, who had pick No. ${steal.takenBy.pick} and a hole at the position.`;
    } else p2 = `The first round went ${primo}.`;

    const p3 = [
        reach && pick(DRAFT_REACH_LINES, seed)({ player: reach.player, pos: reach.pos, pick: reach.pick, alt: reach.bestAlt.name, altPos: reach.bestAlt.pos, team: reach.teamName }),
        pick(DRAFT_CLOSERS, seed),
    ].filter(Boolean).join(' ');

    // ── L'intervista: il GM della pagella migliore ─────────────────
    const cq = {
        quote: pick(DRAFT_GM_QUOTES, seed)({
            team: best.name, letter: best.t?.letter || 'good', grade: best.t?.grade ?? '—',
            best: best.t?.bestPick?.player || best.picks[0]?.player, rival: worst.name,
        }),
        title: pick([{ sup: 'War room', main: 'No modesty here' }, { sup: 'Draft night', main: `${poss(CORTI[best.key])} GM speaks` }, { sup: 'Open mic', main: 'They heard you laugh' }], seed),
        firma: `${best.name} general manager`,
    };

    // ── I quattro trafiletti: una squadra ciascuno ────────────────
    const notesTexts = rows.map(r => {
        const testa = `<b class="mg-run">${r.name}${r.t ? `: ${r.t.letter}` : ''}.</b>`;
        if (!r.t) return `${testa} ${r.picks.length} picks, starting with ${r.picks[0].player} (${r.picks[0].pos}) at No. ${r.picks[0].pick}.`;
        const b = r.t.bestPick, w = r.t.worstPick;
        return `${testa} ${r.t.grade} out of 100.${b ? ` Best pick: ${b.player} (${b.pos}) at No. ${b.pick}.` : ''}${w && (!b || w.pick !== b.pick) ? ` One to regret: ${w.player} at No. ${w.pick}.` : ''}`;
    });

    // ── La colonna: pagelle, tabellone, panchine, previsioni ──────
    const voci = [];
    if (dg) voci.push({ titolo: 'The report card', testo: `<table class="mg-agate"><thead><tr><th>Team</th><th>Talent</th><th>Value</th><th>Grade</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.name}</td><td>${Math.round(r.t.components.talent)}</td><td>${Math.round(r.t.components.efficiency)}</td><td><b>${r.t.letter}</b></td></tr>`).join('')}</tbody></table>` });
    const qb1 = firstAt('QB'), te1 = firstAt('TE'), k1 = firstAt('K');
    voci.push({ titolo: 'How the board fell', testo: [
        `${elenco(['QB', 'RB', 'WR', 'TE'].filter(x => posCount[x]).map(x => `${posCount[x]} ${x}s`))} were called.`,
        qb1 && `The first quarterback was ${qb1.player}, to ${nameOf(qb1.team)} at No. ${qb1.pick}.`,
        te1 && `The first tight end was ${te1.player} at No. ${te1.pick}.`,
        k1 && `Everyone resisted a kicker until No. ${k1.pick}.`,
    ].filter(Boolean).join(' ') });
    const benchRows = rows.filter(r => r.t?.strategy?.bench).sort((a, b) => b.t.strategy.bench.dead - a.t.strategy.bench.dead);
    if (benchRows.length) {
        const w = benchRows[0], d = w.t.strategy.bench.dead;
        voci.push({ titolo: 'On the bench', testo: d === 0
            ? 'Nobody wasted a turn: every reserve projects better than what is free on the wire.'
            : `${w.name} drafted ${inWords(d)} reserve${d === 1 ? '' : 's'} projected below what is free on the wire. In a league of four teams, that is the quietest way to lose value.` });
    }
    const sim = pred?.byTeam ? rows.map(r => ({ name: r.name, ...(pred.byTeam[r.key] || {}) })).filter(x => x.sbPct != null).sort((a, b) => b.sbPct - a.sbPct) : [];
    if (sim.length) voci.push({ titolo: 'Title odds', testo: `<table class="mg-agate"><thead><tr><th>Team</th><th>Record</th><th>Title</th></tr></thead><tbody>${sim.map(x => `<tr><td>${x.name}</td><td>${x.record}</td><td>${x.sbPct}%</td></tr>`).join('')}</tbody></table>` });
    if (voci.length < 3) voci.push({ titolo: 'What comes next', testo: 'The wire opens now. With only four teams there is plenty left on it, and the rosters printed here will not be the ones that finish the season.' });

    // le ultime voci riempiono la colonna: restano solo se c'è posto (`pareggia`)
    const giro2 = picks.filter(p => p.round === 2), ultimo = picks.at(-1);
    voci.push(...[
        giro2.length && { titolo: 'Round two', testo: `${elenco(giro2.map(p => `${p.player} to ${nameOf(p.team)}`))}.` },
        { titolo: 'Last name called', testo: `Pick No. ${ultimo.pick}, the end of a long night: ${ultimo.player}${ultimo.pos ? ` (${ultimo.pos})` : ''}, to ${nameOf(ultimo.team)}.` },
        ...RIEMPITIVI(seed),
    ].filter(Boolean).map(x => ({ ...x, riempi: true })));

    // ── La spalla: l'altra campana, e il primo giro ───────────────
    const facePick = worst.t?.bestPick || worst.picks[0];
    const difesa = pick(DRAFT_GM_DEFENSE_QUOTES, seed)({ team: worst.name, letter: worst.t?.letter || '—', grade: worst.t?.grade ?? '—', rival: best.name });
    const lateBest = [...capturable].filter(r => r.round >= Math.max(2, Math.ceil(rounds / 2)) && (!steal || r.pick !== steal.pick)).sort(byScore)[0] || null;
    const voto = (p) => allRes.find(x => x.pick === p.pick)?.grade;
    const secondary = {
        title: worst.t ? `${worst.name}: “We will see”` : `${worst.name} like what they have`,
        subtitle: worst.t ? `The lowest grade of the draft, ${worst.t.grade} out of 100, and no intention of apologizing.` : `${worst.picks.length} picks and plenty of confidence.`,
        uomo: { nome: facePick?.player || '', nfl: facePick?.nfl || '', pos: facePick?.pos || '' },
        testo: [
            `“${difesa}” So says the general manager of ${worst.name}.`,
            facePick ? `Everything rests on ${facePick.player}${facePick.pos ? ` (${facePick.pos})` : ''}, ${facePick.grade != null ? `their best pick of the night at ${facePick.grade} out of 100` : 'their first pick of the night'}.` : '',
            worst.t ? `The numbers are less kind. Their starters are worth ${worst.t.components.starterVOR} points above replacement level, against ${worst.t.components.leagueBestVOR} for the best roster in the league.` : '',
        ].filter(Boolean),
        small: `draft ${year}`, big: 'Board', sub: 'The first round', subText: dg ? 'Pick by pick, with the grade.' : 'Pick by pick.',
        tabella: `<table class="mg-agate mg-giro"><tbody>${(round1.length ? round1 : picks.slice(0, 4)).map(p => `<tr><td>${p.pick}</td><td><b>${esc(p.player)}</b> ${esc(p.pos || '')}${p.nfl ? `, ${esc(p.nfl)}` : ''}</td><td>${nameOf(p.team)}</td><td>${voto(p) ?? ''}</td></tr>`).join('')}</tbody></table>`,
        p1: lateBest ? `<b>Late find.</b> ${lateBest.player} (${lateBest.pos}) to ${lateBest.teamName} at No. ${lateBest.pick}, worth ${lateBest.grade} out of 100.` : '',
        p2: '<a href="#draftgrades">Every pick, one by one, in Draft Grades.</a>',
    };

    const numeri = { titolo: 'By the Numbers', voci: [
        ...rows.map((r, i) => ({ value: r.t ? r.t.grade : r.picks.length, unit: r.t ? '/100' : '', label: CORTI[r.key], note: r.t ? `grade ${r.t.letter}` : 'picks', mod: i === 0 ? 'hot' : i === rows.length - 1 ? 'cold' : '' })),
        { value: picks.length, unit: '', label: 'Picks', note: 'in one night' }, { value: rounds, unit: '', label: 'Rounds', note: 'from first to last' },
    ] };
    return {
        year, taglio: 'draft', nome: 'Topina Weekly', accento: best.key, impaginazione: seed,
        testata: { ear1: pick(EARS, seed), prezzo: pick(PRICES, seed), data: `Draft Edition, ${year}` },
        folio: `Vol. ${ROMANI[seed - 2018]} · No. 0`,
        head: { vertical: `draft ${year}`, l1, l2, deck, firma: `By ${pick(BYLINES, seed)}` },
        paras: [p1, p2, p3].map(articolo), cq, notesTexts,
        colonna: { nome: 'Draft Notes', sotto: 'grades, runs, odds', voci },
        strip: {
            marker: 'Round one', t1: 'The board is empty,', t2: 'the rosters are full',
            left: `In order: ${primo}.`,
            right: dg ? `The grades are in: ${elenco(rows.map(r => `${r.name} ${r.t.letter}`))}.` : 'Every team is sure it had the best draft. Until Week 1 nobody can prove otherwise.',
            link: 'The complete report card in Draft Grades', href: '#draftgrades',
        },
        secondary, numeri,
        foot: { title: 'Now go and play', line1: best.t ? `Best grade: ${best.t.letter}` : `${picks.length} picks`, line2: 'from Week 1, only points count' },
        foto: fotoHTML(steal
            ? { kind: 'portrait', uomo: { nome: steal.player, nfl: steal.nfl || picks.find(p => p.pick === steal.pick)?.nfl || '', pos: steal.pos, punti: `No. ${steal.pick}`, k: steal.teamKey }, caption: `${steal.player}, the steal of the night for ${steal.teamName}.` }
            : { kind: 'field', a: best.key, b: worst.key, caption: 'Quiet for now. It will not stay that way.' }, year),
        // il timbro tondo e' tarato su DUE cifre: l'anno intero sbordava
        timbro: ['draft', String(year).slice(2)],
    };
}
