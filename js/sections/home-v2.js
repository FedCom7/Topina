/**
 * La home del sito (#home). Non sostituisce home.js: chiama il vero
 * `initHome()` e poi RIMANEGGIA il mosaico che ne esce. Così hero,
 * classifica, numeri, franchigie e albo d'oro restano quelli di home.js (con
 * le sue fasi, MOSAIC), e cambia solo quello che si è deciso di cambiare:
 *
 *   - "This week's matchups" + "Latest results" → il Game Center: un blocco
 *     per sfida, punteggi che contano, linea della giornata;
 *   - i due rail orizzontali (Top performances, MVP race) → due classifiche
 *     verticali affiancate, le barre si riempiono con lo scroll;
 *   - Waiver wire rifatto: una riga per mossa, chi entra e chi esce accanto;
 *   - le card di home-cards.js (forma, heatmap, ruoli, rivalità a rotazione,
 *     partite punto a punto, volti della franchigia, dinastia) e il widget
 *     piccolo a rotazione ("Stat break");
 *   - una scaletta per fase (SCALETTA), sulla stessa domanda di MOSAIC.
 *
 * Il mosaico di home.js resta NASCOSTO finché non è rimaneggiato (`hv2-wait`,
 * con un caricamento al suo posto): se no si vedrebbe prima la home vecchia e
 * poi il cambio. Se le card nuove non si caricano, resta quella di home.js.
 *
 * Il movimento legato allo scroll è UN motore solo (`scrollFX`): scrive su
 * ogni `[data-sfx]` due variabili, `--sp` (quanto l'elemento ha attraversato
 * lo schermo, 0→1) e `--in` (quanto è entrato, 0→1 con un'ease), e il CSS ci
 * costruisce sopra. Si scorre indietro e l'animazione torna indietro.
 *
 * Il banco di prova resta preview-home-lab.html (fasi e temi).
 */

// stessa ?v= che usava app.js: con una diversa il modulo si caricherebbe due volte
import { initHome } from './home.js?v=1233';
import { registroLega, notizieDi, ultimeNotizie } from '../data/record-battuti.js?v=4';
import { notiziaHTML, targaHTML, idrataNotizie } from '../ui/breaking.js?v=4';
import { scheletroHome, salvaFormaHome, deriva } from '../ui/skeleton.js?v=12';
import { preparaMetamorfosi } from '../ui/metamorfosi.js?v=1';
import { finisciCorsa } from '../ui/corsa-scritta.js?v=3';
import { rilasciato } from '../ui/sipario.js?v=4';
import { montaPregame } from '../ui/sb-pregame.js?v=28';
import { montaJumbotron } from '../ui/sb-jumbotron.js?v=5';
import { vestiHero } from '../ui/hero-reveal.js?v=7';
import { drappoAllPro, montaDrappoAllPro } from '../ui/drappo.js?v=1';
import { montaBusta, montaSbusta } from '../ui/honors-envelope.js?v=6';
import { fetchLeagueWeek } from '../data/espn-fantasy.js?v=184';
import { getWinProbCalib } from '../data/win-prob.js?v=3';
import { CURRENT_SEASON } from '../data.js?v=601';
import { revealOnScroll } from '../utils/motion.js?v=3';
import { accorpa } from '../data/waiver-moves.js?v=132';
import { TEAM_KEY_LIST } from '../data/league-data.js?v=593';
import {
    loadAll, tabelloneNfl, heroDuels, heroBugHTML, weekSlots, weekLineHTML, xrayData, xrayRowsHTML,
    heatHTML, mountHeat, rivalryBodyHTML, formHTML, topPerformers, seasonLeaders, posHTML, mountPos,
    closeHTML, franchiseHTML, dynastyHTML, hydrateHeadshots, allGames, pairsOfWeek, startersOf,
    duelProb, T, keyOf, esc, P, f1, f0, logoImg, teamVars, reduced, lastName,
} from './home-cards.js?v=83';

// ─── Scaffolding ─────────────────────────────────────────────────

function v2Card({ id, span = 'half', cls = '', glow, kicker, title, body, cta, href = '#', sfx = true }) {
    return `
    <article class="mosaic-card mc-${span} hv2-new ${cls}" id="${id}" ${sfx ? 'data-sfx' : ''}
             ${glow ? `style="--card-glow:${glow}"` : ''}>
        ${kicker ? `<span class="mc-kicker">${kicker}</span>` : ''}
        ${title ? `<h2 class="mc-title">${title}</h2>` : ''}
        <div class="mc-body">${body}</div>
        ${cta ? `<a class="mc-cta" href="${href}">${cta} <span aria-hidden="true">→</span></a>` : ''}
    </article>`;
}

const headshot = (p, cls) => `<img class="${cls}" src="images/fallback-player.svg" alt="" loading="lazy"
    data-hs data-n="${esc(p.name)}" data-t="${esc(p.nfl || '')}" data-p="${esc(p.pos || '')}"
    onerror="this.src='images/fallback-player.svg'">`;
const posTag = (pos) => pos ? `<i class="mc-rail-pos pos-${esc(pos).toLowerCase()}">${esc(pos)}</i>` : '';
const playerHref = (p, year) => p.name && p.pos && !String(p.name).startsWith('#')
    ? `#player/${year}/${p.pos}/${encodeURIComponent(p.name)}` : null;

/**
 * Rotazione condivisa da tabellone, Stat break e rivalità: avanza da sola,
 * si ferma sotto il mouse, col dito sopra, fuori schermo e a scheda nascosta;
 * si scorre col dito. La durata la misura la barretta della linguetta
 * (animazione CSS): finita quella si va avanti, così barra e cambio pagina
 * non possono scollarsi.
 */
function rotator(root, { ms = 9000, onChange, manual = false } = {}) {
    if (!root) return;   // la card non c'è in questa fase
    const slides = [...root.querySelectorAll('[data-slide]')];
    const tabs = [...root.querySelectorAll('[data-go]')];
    if (slides.length < 2) { slides[0]?.classList.add('is-on'); return; }
    let cur = 0;
    root.style.setProperty('--rot-ms', `${ms}ms`);
    const go = (i, dir = 1) => {
        const next = (i + slides.length) % slides.length;
        slides.forEach((s, j) => {
            s.classList.toggle('is-on', j === next);
            s.classList.toggle('is-prev', j === cur && j !== next);
            s.style.setProperty('--dir', dir);
        });
        tabs.forEach((t, j) => {
            t.classList.toggle('is-on', j === next);
            t.classList.toggle('is-done', j < next);
            // riavvia la barretta della linguetta attiva
            const bar = t.querySelector('i');
            if (bar && j === next) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
        });
        cur = next;
        onChange?.(slides[next], next);
    };
    tabs.forEach((t, j) => {
        t.addEventListener('click', () => go(j, j >= cur ? 1 : -1));
        t.querySelector('i')?.addEventListener('animationend', () => { if (j === cur) go(cur + 1); });
    });
    // pausa
    const pause = (on, why) => root.classList.toggle(`is-paused-${why}`, on);
    root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pause(true, 'hover'); });
    root.addEventListener('pointerleave', () => pause(false, 'hover'));
    new IntersectionObserver(([e]) => pause(!e.isIntersecting, 'off'), { threshold: 0.25 }).observe(root);
    document.addEventListener('visibilitychange', () => pause(document.hidden, 'hidden'));
    if (reduced()) pause(true, 'reduced');
    if (manual) { root.classList.add('is-manual'); pause(true, 'manual'); }
    // scorrimento col dito
    let x0 = null;
    root.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
    root.addEventListener('pointerup', (e) => {
        if (x0 == null) return;
        const dx = e.clientX - x0; x0 = null;
        if (Math.abs(dx) > 45) go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    });
    go(0);
}

// ═══ GAME CENTER · un blocco per sfida ══════════════════════════

/*
 * Prende il posto di "This week's matchups" e "Latest results" (e del
 * tabellone a rotazione provato prima): due blocchi gemelli, uno per sfida.
 *
 * In cima il PALCO, che è il punteggio stesso e non un banner chiuso in un
 * riquadro: le due squadre sono due campiture a tutta card, ognuna col suo
 * colore e il logo gigante tagliato dal bordo, e il TAGLIO fra le due sta
 * dove dice la probabilità di vittoria (a giornata chiusa, la quota di
 * punti). Entrando nello schermo il taglio parte dal centro e scivola al suo
 * posto con lo scroll; i punteggi contano fino al valore vero.
 *
 * Sotto: i nove titolari di ogni parte come pallini (giocato / in campo / da
 * giocare), i migliori marcatori con la foto (prima che giochino, i migliori
 * proiettati), lo X-ray ruolo contro ruolo e, in fondo, lo scontro diretto
 * (stagione e di sempre) con record e ultime due partite di ognuna.
 */
function recordOf(D, k) {
    const reg = D.cfg?.regularSeasonWeeks || 99;
    const g = (D.season.perTeam[k]?.games || []).filter(x => x.week <= reg && (x.pts > 0 || x.oppPts > 0));
    const w = g.filter(x => x.pts > x.oppPts).length, l = g.filter(x => x.pts < x.oppPts).length;
    const t = g.length - w - l;
    return `${w}-${l}${t ? `-${t}` : ''}`;
}

function gcBlocks(D) {
    const duels = heroDuels(D);
    const X = xrayData(D);
    return duels.map((d, gi) => {
        const m = X.list.find(x => (x.a === d.a && x.b === d.b) || (x.a === d.b && x.b === d.a));
        // lo X-ray può avere le squadre al contrario: lo si riallinea alla sfida
        const flip = m && m.a !== d.a;
        const sa = m ? (flip ? m.sb : m.sa) : [], sb = m ? (flip ? m.sa : m.sb) : [];
        const mm = m ? (flip ? { ...m, a: m.b, b: m.a, sa: m.sb, sb: m.sa, rows: m.rows.map(r => ({ ...r, pa: r.pb, pb: r.pa })) } : m) : null;
        const pre = d.state === 'pre';
        const A = pre ? d.pa : d.sa, B = pre ? d.pb : d.sb;

        // dove cade il taglio, e cosa misura (lo dice l'etichetta al centro)
        const pr = d.state === 'final' ? NaN : duelProb(d);
        let p, label;
        if (pr > 0.005 && pr < 0.995) { p = pr * 100; label = 'win probability'; }
        else if (A + B > 0) { p = (A / (A + B)) * 100; label = d.state === 'final' ? 'share of points' : pre ? 'share of projection' : 'share of points'; }
        else { p = 50; label = ''; }
        const lead = p >= 50 ? d.a : d.b;
        const pct = Math.round(Math.max(p, 100 - p));
        const seam = Math.min(82, Math.max(18, p));   // i loghi devono restare visibili

        const st = (x) => x.state === 'post' || !D.live || (x.started && x.state === '') ? 'done' : x.state === 'in' ? 'in' : 'pre';
        const pips = (list, k) => {
            const done = list.filter(x => st(x) === 'done').length;
            return `<span class="hv2-gc-pips" style="${teamVars(k)}">${list.map(x => `<i class="is-${st(x)}" title="${esc(x.name)}"></i>`).join('')}<small>${done}/${list.length} played</small></span>`;
        };
        const best = (list) => [...list].sort((x, y) => y.pts - x.pts)[0];
        // Chi non ha ancora nessuno a referto mostra il migliore PROIETTATO, e
        // senza nemmeno quello una sagoma vuota: le due card restano allineate.
        const gun = (list, k, side) => {
            const top = best(list);
            const proj = !(top && top.pts > 0);
            const x = proj ? [...list].filter(p => p.proj > 0).sort((p, q) => q.proj - p.proj)[0] : top;
            if (!x) return `
            <span class="hv2-gc-gun hv2-gc-gun--${side} is-empty" style="${teamVars(k)}">
                <img class="hv2-gc-gun-img" src="images/fallback-player.svg" alt="">
                <span><small>Top projected</small><b>—</b></span>
                <em>—</em>
            </span>`;
            const h = playerHref(x, D.year);
            return `
            <a class="hv2-gc-gun hv2-gc-gun--${side}${proj ? ' is-proj' : ''}" ${h ? `href="${h}"` : ''} style="${teamVars(k)}">
                ${headshot(x, 'hv2-gc-gun-img')}
                <span><small>${x.state === 'in' ? '<i class="hl-xr-live" title="Playing now"></i>' : ''}${proj ? 'Top projected' : 'Top scorer'}</small><b>${esc(x.name)}</b>${posTag(x.pos)}</span>
                <em>${f1(proj ? x.proj : x.pts)}</em>
            </a>`;
        };
        const won = (side) => mm ? mm.rows.filter(r => (r[side === 'a' ? 'pa' : 'pb']?.pts || 0) > (r[side === 'a' ? 'pb' : 'pa']?.pts || 0)).length : 0;
        const side = (k, score, proj, s) => `
            <div class="hv2-gc-team hv2-gc-team--${s}${d.state !== 'pre' && ((s === 'a' && A < B) || (s === 'b' && B < A)) ? ' is-trail' : ''}">
                <span class="hv2-gc-id">${logoImg(k, 'hv2-gc-logo')}<span><b>${T[k].abbr}</b><small>${esc(T[k].name)}</small></span></span>
                <span class="hv2-gc-num" data-to="${score.toFixed(2)}">${f1(score)}</span>
                <small class="hv2-gc-proj">${pre ? 'projected' : d.state === 'live' ? `proj ${f1(proj)}` : `${won(s)} slots won`}</small>
            </div>`;
        const stLabel = { live: 'Live', final: 'Final', pre: 'Kickoff soon' }[d.state];

        return `
        <article class="mosaic-card mc-half hv2-new hv2-gc" id="hv2-gc-${gi}" data-sfx data-state="${d.state}" data-a="${d.a}" data-b="${d.b}"
                 style="--p:${seam.toFixed(1)}%;--card-glow:${T[lead].color};--a-tc:${T[d.a].color};--a-tb:${T[d.a].bright};--a-ti:${T[d.a].ink};--b-tc:${T[d.b].color};--b-tb:${T[d.b].bright};--b-ti:${T[d.b].ink}">
            <div class="hv2-gc-stage">
                <div class="hv2-gc-field hv2-gc-field--b">${logoImg(d.b, 'hv2-gc-wm')}</div>
                <div class="hv2-gc-field hv2-gc-field--a">${logoImg(d.a, 'hv2-gc-wm')}</div>
                <div class="hv2-gc-seam"></div>
                <header class="hv2-gc-top">
                    <span class="hv2-gc-kick">${gcKicker(D, d.week)}</span>
                    <span class="hv2-gc-st hv2-gc-st--${d.state}">${stLabel}</span>
                </header>
                <div class="hv2-gc-chip">${label ? `<b>${pct}<small>%</small></b><span>${T[lead].abbr} ${label}</span>` : '<span>vs</span>'}</div>
                <div class="hv2-gc-score">
                    ${side(d.a, A, d.pa, 'a')}
                    ${side(d.b, B, d.pb, 'b')}
                </div>
                ${sa.length ? `<div class="hv2-gc-pipsrow">${pips(sa, d.a)}${pips(sb, d.b)}</div>` : ''}
            </div>
            <div class="hv2-gc-body">
                <div class="hv2-gc-guns">${gun(sa, d.a, 'a')}${gun(sb, d.b, 'b')}</div>
                ${mm ? `<div class="hl-xr hv2-gc-xr">${xrayRowsHTML(mm)}</div>` : ''}
                ${gcFootHTML(D, d)}
            </div>
        </article>`;
    });
}

/**
 * Le partite giocate di una squadra (regular season e playoff) in una
 * stagione, senza la giornata ancora aperta della sfida in corso: Firebase
 * porta solo giornate chiuse, ma se la sfida non è finale la si esclude
 * comunque, così un dato a metà non diventa un risultato.
 */
function playedGames(D, s, k, d) {
    const t = s.perTeam[k];
    if (!t) return [];
    const open = String(s.year) === String(D.year) && d.state !== 'final';
    return [...t.games.map(g => ({ ...g, po: false })), ...(t.playoffGames || []).map(g => ({ ...g, po: true }))]
        .filter(g => (g.pts > 0 || g.oppPts > 0) && !(open && g.week === d.week))
        .map(g => ({ ...g, y: s.year }))
        .sort((x, y) => x.week - y.week);
}

/**
 * Il piede del blocco. In alto lo scontro diretto di QUEST'ANNO a quadratini,
 * come nella pagina squadra (uno per sfida: giocata, in corso, in
 * calendario) — tutti gli anni a pallini non ci stavano più già dopo otto
 * stagioni. Sotto il conto di sempre, regular season e playoff separati.
 * Poi, per ognuna delle due, il record della stagione e le ultime cinque.
 * Bordo oro = partita di playoff, ovunque.
 */
function gcFootHTML(D, d) {
    const { a, b } = d;
    const meet = D.league.seasons.flatMap(s => playedGames(D, s, a, d).filter(g => g.opp === b));
    const res = (g) => g.pts > g.oppPts ? 'a' : g.pts < g.oppPts ? 'b' : 't';
    const tally = (list) => ({ a: list.filter(g => res(g) === 'a').length, b: list.filter(g => res(g) === 'b').length, t: list.filter(g => res(g) === 't').length });
    const now = meet.filter(g => String(g.y) === String(D.year));
    const yr = tally(now);
    const reg = tally(meet.filter(g => !g.po)), po = tally(meet.filter(g => g.po));
    const nPo = po.a + po.b + po.t;
    const tie = (t) => t ? `–${t}` : '';
    const pair = (r) => `<span class="hv2-gc-at-n"><b style="color:var(--ca)">${r.a}</b>–<b style="color:var(--cb)">${r.b}</b>${tie(r.t)}</span>`;

    // i quadratini della stagione: giocate, quella di questa settimana, e le
    // sfide ancora in calendario (regular season: i playoff non si sanno)
    const chips = now.map(g => {
        const r = res(g), k = r === 'a' ? a : r === 'b' ? b : null;
        const tip = `W${g.week}${g.po ? ' · playoffs' : ''} · ${T[a].abbr} ${f1(g.pts)}–${f1(g.oppPts)} ${T[b].abbr}`;
        return `<span class="hv2-gc-sq${g.po ? ' is-po' : ''}" style="--c:${k ? T[k].bright : '#9ca3af'}" title="${esc(tip)}"><b>${k ? T[k].abbr : 'TIE'}</b><small>W${g.week}</small></span>`;
    });
    const seen = new Set(now.map(g => g.week));
    const todo = [];
    for (let w = 1; w <= (D.cfg?.regularSeasonWeeks || 0); w++) if (!D.played.includes(w)) todo.push(w);
    const future = todo.map((w, i) => ({ w, pairs: D.sched?.weeks?.[i] || [] }))
        .filter(x => x.w === d.week || x.pairs.some(([p, q]) => (p === a && q === b) || (p === b && q === a)));
    if (!seen.has(d.week) && !future.some(x => x.w === d.week)) future.unshift({ w: d.week });
    future.filter(x => !seen.has(x.w)).sort((x, y) => x.w - y.w).forEach(x => {
        const cur = x.w === d.week;
        const lab = !cur ? '·' : d.state === 'live' ? 'Live' : d.state === 'final' ? 'Final' : 'Now';
        const po = x.w > (D.cfg?.regularSeasonWeeks || 99);
        chips.push(`<span class="hv2-gc-sq is-todo${cur ? ` is-cur is-${d.state}` : ''}${po ? ' is-po' : ''}" title="${esc(`Week ${x.w} · ${cur ? 'this week' : 'scheduled'}`)}"><b>${lab}</b><small>W${x.w}</small></span>`);
    });

    const form = (k) => {
        const last = playedGames(D, D.season, k, d).slice(-5);
        if (!last.length) return '<span class="hv2-gc-f5 is-empty">No games yet</span>';
        return `<span class="hv2-gc-f5">${last.map(g => {
            const r = g.pts > g.oppPts ? 'W' : g.pts < g.oppPts ? 'L' : 'T';
            const tip = `W${g.week}${g.po ? ' · playoffs' : ''} · ${r} ${f1(g.pts)}–${f1(g.oppPts)} vs ${T[g.opp]?.abbr || ''}`;
            return `<i class="is-${r}${g.po ? ' is-po' : ''}" title="${esc(tip)}"></i>`;
        }).join('')}<small>last ${last.length}</small></span>`;
    };
    const teamCol = (k) => `
        <span class="hv2-gc-rec" style="${teamVars(k)}">
            <small>${D.year} record</small><em>${recordOf(D, k)}</em>${form(k)}
        </span>`;

    return `
    <footer class="hv2-gc-foot">
        <div class="hv2-gc-h2h" style="--ca:${T[a].bright};--cb:${T[b].bright}">
            <div class="hv2-gc-h2h-head">
                <b class="hv2-gc-h2h-n hv2-gc-h2h-n--a">${yr.a}</b>
                <span class="hv2-gc-h2h-mid">
                    <small>Head to head · ${D.year}</small>
                    <span class="hv2-gc-sqs">${chips.join('')}</span>
                </span>
                <b class="hv2-gc-h2h-n hv2-gc-h2h-n--b">${yr.b}</b>
            </div>
            <div class="hv2-gc-alltime">
                <span><small>All-time · regular season</small>${pair(reg)}</span>
                ${nPo ? `<span class="is-po"><small>All-time · playoffs</small>${pair(po)}</span>` : ''}
            </div>
        </div>
        <div class="hv2-gc-recs">
            ${teamCol(a)}
            <a class="mc-cta" href="#game-center">Game Center <span aria-hidden="true">→</span></a>
            ${teamCol(b)}
        </div>
    </footer>`;
}

/**
 * L'occhiello del blocco dice che partita è, dalla settimana VERA della sfida
 * (non dalla fase forzata in anteprima: con ?phase=PLAYOFFS e i dati di una
 * week 14 si legge "Week 14", non una semifinale inventata).
 */
function gcKicker(D, week) {
    const reg = D.cfg?.regularSeasonWeeks || 99;
    if (week === reg + 1) return `Playoffs · Week ${week}`;
    if (week >= reg + 2) return `Championship week · Week ${week}`;
    return `Game Center · Week ${week}`;
}

/*
 * Il Game Center della home segue la giornata DAL VIVO, con lo stesso ritmo
 * del Live: un giro ogni 30 s se un titolare è in campo, ogni minuto a
 * ridosso di un kickoff, se no si dorme fino al prossimo (al massimo mezz'ora,
 * e ogni tre minuti se il tabellone NFL non dice niente). A giornata chiusa ci
 * si ferma. Solo con la home a schermo e la scheda visibile: tornandoci, se
 * l'ultimo giro è vecchio si riparte subito.
 */
function liveGC(D, mosaic) {
    // Se all'apertura ESPN non ha risposto si riprova: prima la card restava
    // sulla giornata d'archivio, o senza giocatori, fino al caricamento dopo.
    if ((!D.live && D.season.complete) || !mosaic.querySelector('.hv2-gc')) return;
    let timer = null, last = Date.now(), busy = false, prove = 0;
    const starters = () => D.live.matchups.flatMap(m => [...startersOf(m.team1), ...startersOf(m.team2)]);
    const nextDelay = () => {
        if (!D.live) return prove++ < 5 ? 15e3 : 5 * 60e3;
        const st = starters();
        if (st.some(p => p.state === 'in')) return 30e3;
        const now = Date.now();
        const k = st.filter(p => p.state !== 'post' && !p.started).map(p => Date.parse(p.kickoff)).filter(t => t > 0).sort((x, y) => x - y)[0];
        if (k) return k - now < 10 * 60e3 ? 60e3 : Math.min(k - now - 5 * 60e3, 30 * 60e3);
        return heroDuels(D).every(d => d.state === 'final') ? null : 3 * 60e3;
    };
    const visible = () => !document.hidden && mosaic.isConnected && /^#?(home)?$/.test(location.hash.split('?')[0]);
    const plan = () => {
        clearTimeout(timer);
        const ms = nextDelay();
        if (ms != null) timer = setTimeout(giro, Math.max(15e3, ms));
    };
    const giro = async () => {
        if (!visible()) return;   // riparte da visibilitychange / hashchange
        busy = true;
        try {
            const r = await fetchLeagueWeek(CURRENT_SEASON, D.live?.week ?? null, tabelloneNfl, { vetrina: true });
            // una risposta senza rose non cancella i giocatori gia' a schermo
            if (r?.drafted && r.matchups?.some(m => m.team1.starters.length)) {
                if (!D.live) D.calib = await getWinProbCalib().catch(() => null);
                D.live = r; aggiornaGC(D, mosaic); }
        } catch (e) { console.warn('[home] giro live fallito:', e.message); }
        last = Date.now(); busy = false;
        plan();
    };
    const riprendi = () => {
        if (!visible() || busy) return;
        if (Date.now() - last > 30e3) giro(); else plan();
    };
    document.addEventListener('visibilitychange', riprendi);
    window.addEventListener('hashchange', riprendi);
    plan();
}

/**
 * Ridisegna i blocchi del Game Center coi dati nuovi senza rifare la card:
 * restano `--sp`/`--in` dello scroll e le classi di entrata, si sostituiscono
 * palco e corpo. Le foto già arrivate si riportano per nome (niente lampo
 * della sagoma) e i punteggi salgono dal numero a schermo al nuovo.
 */
function aggiornaGC(D, mosaic) {
    gcBlocks(D).forEach((html, gi) => {
        const old = mosaic.querySelector(`#hv2-gc-${gi}`);
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        const nu = t.content.firstElementChild;
        if (!old || !nu) return;
        // dall'archivio al vivo le sfide possono cambiare: palco e corpo si rifanno comunque
        ['a', 'b'].forEach(k => { old.dataset[k] = nu.dataset[k]; });
        const foto = new Map([...old.querySelectorAll('img[data-n]')].map(i => [i.dataset.n, i.src]));
        nu.querySelectorAll('img[data-hs]').forEach(i => {
            const src = foto.get(i.dataset.n);
            if (src && !src.endsWith('fallback-player.svg')) { i.src = src; i.removeAttribute('data-hs'); }
        });
        const prima = [...old.querySelectorAll('.hv2-gc-num')].map(n => parseFloat(n.textContent) || 0);
        ['.hv2-gc-stage', '.hv2-gc-body'].forEach(sel => old.querySelector(sel)?.replaceWith(nu.querySelector(sel)));
        old.dataset.state = nu.dataset.state;
        ['--p', '--card-glow', ...[...nu.style].filter(v => v.startsWith('--') && !['--sp', '--in'].includes(v))].forEach(v => old.style.setProperty(v, nu.style.getPropertyValue(v)));
        const nums = [...old.querySelectorAll('.hv2-gc-num')];
        if (!reduced() && nums.some((n, i) => Math.abs(+n.dataset.to - prima[i]) > 0.005)) {
            const t0 = performance.now(), dur = 900;
            const step = (now) => {
                const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
                nums.forEach((n, i) => { n.textContent = f1(prima[i] + (+n.dataset.to - prima[i]) * e); });
                if (k < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        }
        hydrateHeadshots(old, D.year);
    });
}

/** I punteggi del palco contano fino al valore vero quando il blocco entra. */
function countScores(root) {
    root.querySelectorAll('.hv2-gc').forEach(card => {
        const nums = [...card.querySelectorAll('.hv2-gc-num')];
        if (reduced()) return;
        nums.forEach(n => { n.textContent = f1(0); });
        const io = new IntersectionObserver(([e]) => {
            if (!e.isIntersecting) return;
            io.disconnect();
            const t0 = performance.now(), dur = 1400;
            const step = (t) => {
                const k = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - k, 4);
                nums.forEach(n => { n.textContent = f1(+n.dataset.to * ease); });
                if (k < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        }, { threshold: 0.35 });
        io.observe(card);
    });
}

/**
 * Breaking: i record della lega caduti nell'ultima giornata chiusa. Senza, la
 * card non c'e'. Se ne va al primo kickoff NFL della settimana dopo, anche a
 * pagina aperta (`viaBreaking`); dove quella settimana non c'e' piu', a meta'
 * gennaio, se no il Super Bowl farebbe notizia fino a settembre.
 * L'archivio e' quello che la home ha gia' letto: nessuna richiesta in piu'.
 * `?records=1` forza gli ultimi caduti (banco di prova).
 */
async function breakingHTML(D, phase) {
    const forza = new URLSearchParams(location.search).get('records') === '1';
    if (!forza && phase === 'PRESEASON') return '';
    try {
        const reg = await registroLega();
        const N = forza ? ultimeNotizie(reg) : notizieDi(reg);
        if (!N.length) return '';
        const { season, week } = N[0];
        const fine = forza ? Infinity : await fineBreaking(season, week);
        if (Date.now() >= fine) return '';
        return `
        <article class="mosaic-card mc-wide hv2-new bk-card" id="hv2-breaking" data-sfx data-fine="${fine}">
            ${targaHTML(`Week ${week}, ${season}`)}
            ${notiziaHTML(N[0], { grande: true })}
            ${N.length > 1 ? `<div class="bk-list">${N.slice(1, 5).map(e => notiziaHTML(e)).join('')}</div>` : ''}
            <a class="mc-cta" href="#stats">${N.length > 5 ? `${N.length - 5} more in the record book` : 'The record book'} <span aria-hidden="true">→</span></a>
        </article>`;
    } catch (e) {
        console.warn('[home] record della lega:', e.message);
        return '';
    }
}

/** Quando il record smette di fare notizia: il primo kickoff NFL della settimana dopo la sua. */
async function fineBreaking(season, week) {
    const gennaio = new Date(Number(season) + 1, 0, 15).getTime();
    if (Number(season) !== Number(CURRENT_SEASON)) return gennaio;
    const via = [...(await tabelloneNfl(week + 1)).values()].map(g => Date.parse(g.start)).filter(t => t > 0);
    return Math.min(gennaio, ...via);
}

/** Toglie la card all'ora giusta anche a chi ha la home aperta. */
function viaBreaking(card) {
    const manca = Number(card?.dataset.fine) - Date.now();
    // oltre i 24 giorni setTimeout scatta subito: chi tiene la pagina aperta tanto non c'e'
    if (manca < 20 * 864e5) setTimeout(() => card.remove(), Math.max(0, manca));
}

function potwHTML(p, week) {
    return `
    <div class="hv2-potw" style="${p.key ? teamVars(p.key) : ''}">
        ${headshot(p, 'hv2-potw-img')}
        <div>
            <span class="mc-kicker">Player of the week · W${week}</span>
            <b class="hv2-potw-name">${esc(p.name)}</b>
            <span class="hv2-potw-pts">${f1(p.pts)}<small> pts</small></span>
            <em>${esc(p.pos)}${p.key ? ` · ${esc(T[p.key].name)}` : ''}</em>
        </div>
    </div>`;
}

// ═══ CLASSIFICHE VERTICALI (al posto dei due rail) ═══════════════

/*
 * Il rail orizzontale nascondeva tutto oltre la quarta card, e sul telefono
 * si scorreva di lato dentro una pagina che si scorre in verticale. Qui la
 * stessa lista sta tutta a schermo: il primo in grande con la foto, gli
 * altri in righe con la barra della distanza dal primo. Barre e righe
 * entrano con lo scroll (`--in`), non con un timer.
 */
function boardList({ id, kicker, title, list, year, sub, cta, href, glow, foot = '' }) {
    if (!list.length) return '';
    const top = list[0], max = top.pts || 1;
    const rows = list.slice(1).map((p, i) => {
        const h = playerHref(p, year);
        const tag = h ? 'a' : 'div';
        return `
        <${tag} class="hv2-lb-row" ${h ? `href="${h}"` : ''} style="--ri:${i};--w:${((p.pts / max) * 100).toFixed(1)}%;${p.key ? teamVars(p.key) : ''}">
            <span class="hv2-lb-rank">${i + 2}</span>
            ${headshot(p, 'hv2-lb-img')}
            <span class="hv2-lb-name">${esc(p.name)} ${posTag(p.pos)}</span>
            ${p.key ? logoImg(p.key, 'hv2-lb-logo') : '<span></span>'}
            <span class="hv2-lb-bar"><i></i></span>
            <b class="hv2-lb-pts">${f1(p.pts)}</b>
        </${tag}>`;
    }).join('');
    const h1 = playerHref(top, year);
    return v2Card({
        id, glow, kicker, title, cta, href, cls: 'hv2-lb-card',
        body: `
        <${h1 ? 'a' : 'div'} class="hv2-lb-top" ${h1 ? `href="${h1}"` : ''} style="${top.key ? teamVars(top.key) : ''}">
            <span class="hv2-lb-crown">1</span>
            ${headshot(top, 'hv2-lb-topimg')}
            <span class="hv2-lb-topname"><b>${esc(top.name)}</b>${posTag(top.pos)}<small>${top.key ? `${logoImg(top.key, 'hv2-lb-logo')} ${esc(T[top.key].name)}` : ''}</small></span>
            <span class="hv2-lb-toppts">${f1(top.pts)}<small>${sub}</small></span>
        </${h1 ? 'a' : 'div'}>
        <div class="hv2-lb">${rows}</div>${foot}`,
    });
}

/** Le prestazioni della giornata: dal vivo se ESPN risponde, se no l'archivio. */
function weekPerformers(D) {
    if (D.live) {
        const out = D.live.matchups.flatMap(m => [m.team1, m.team2].flatMap(t =>
            startersOf(t).map(p => ({ ...p, key: keyOf(t.name) }))));
        if (out.some(p => p.pts > 0)) return { week: D.live.week, live: heroDuels(D).some(d => d.state !== 'final'), list: out.filter(p => p.pts > 0).sort((a, b) => b.pts - a.pts) };
    }
    return { week: D.lastWeek, live: false, list: topPerformers(D) };
}

// ═══ WAIVER WIRE rifatto ═════════════════════════════════════════

/*
 * Prima: la corsa in un riquadro largo con i nomi a 400px dalle squadre, e
 * ogni altra mossa in una piastrella a sé. Ora è una tabella sola, una riga
 * per transazione: chi, chi entra (con la foto), chi esce, come. In testa il
 * conto per squadra della settimana. Le richieste perse restano, barrate col
 * motivo — sono la metà interessante di una corsa di waiver.
 */
function waiverHTML(D) {
    const W = D.waivers;
    if (!W) return '';
    const weeks = [...W.corse.map(c => c.settimana), ...W.mosse.map(m => m.settimana)].filter(w => w != null);
    if (!weeks.length) return '';
    // la giornata di mercato in corso; se è ancora vuota, l'ultima che ha mosse
    const want = D.lastWeek + 1;
    const week = weeks.includes(want) ? want : Math.max(...weeks);

    const rowHTML = ({ ord, k, ins, outs, how, fail }) => `
        <div class="hv2-wv-row${fail ? ' is-fail' : ''}" style="${k ? teamVars(k) : ''}">
            <span class="hv2-wv-ord">${ord}</span>
            <span class="hv2-wv-team">${k ? logoImg(k, 'hv2-wv-logo') : ''}<b>${k ? T[k].abbr : '—'}</b></span>
            <span class="hv2-wv-in">${ins.map(p => `<span class="hv2-wv-p">${headshot(p, 'hv2-wv-img')}<b>${esc(shortName(p))}</b>${posTag(p.pos)}</span>`).join('') || '<em>—</em>'}</span>
            <span class="hv2-wv-arrow" aria-hidden="true">${outs.length ? '⇄' : '+'}</span>
            <span class="hv2-wv-out">${outs.map(p => `<span class="hv2-wv-p"><s>${esc(shortName(p))}</s>${posTag(p.pos)}</span>`).join('')}</span>
            <span class="hv2-wv-how">${how}</span>
        </div>`;
    const asP = (r) => ({ ...r, name: r.nome });
    // le difese sono "Kansas City Chiefs": si tiene solo "Chiefs"
    const shortName = (p) => p.pos === 'DEF' ? String(p.nome).split(' ').pop() : lastName(p.nome);

    const corse = W.corse.filter(c => c.settimana === week);
    const claims = corse.flatMap(c => c.transazioni).map(t => rowHTML({
        ord: t.ordine ?? '·', k: t.squadra, fail: t.esito === 'fallita',
        ins: t.righe.filter(r => r.verso === 'in').map(asP),
        outs: t.righe.filter(r => r.verso === 'out').map(asP),
        how: t.esito === 'fallita'
            ? `<em>${esc(t.motivo || 'Failed')}${t.presoDa ? ` · ${T[t.presoDa.squadra]?.abbr || ''}` : ''}</em>`
            : `Waiver${t.bid ? ` · $${esc(t.bid)}` : ''}`,
    }));
    const fa = accorpa(W.mosse.filter(m => m.settimana === week && !m.corsa)).map(g => {
        const capo = g.entrate[0] || g.uscite[0];
        return rowHTML({
            ord: '', k: capo.squadra, ins: g.entrate.map(asP), outs: g.uscite.map(asP),
            how: esc(capo.tipo || 'Free agent'),
        });
    });
    if (!claims.length && !fa.length) return '';

    // il conto per squadra: entrate riuscite della settimana
    const adds = Object.fromEntries(TEAM_KEY_LIST.map(k => [k, 0]));
    W.mosse.filter(m => m.settimana === week && m.verso === 'in' && m.esito !== 'fallita').forEach(m => { if (adds[m.squadra] != null) adds[m.squadra]++; });
    const failed = corse.flatMap(c => c.transazioni).filter(t => t.esito === 'fallita').length;

    return v2Card({
        id: 'hv2-waivers', span: 'wide', cls: 'hv2-wv-card',
        kicker: `The market · week ${week}`, title: 'Waiver wire',
        body: `
        <div class="hv2-wv-sum">
            ${TEAM_KEY_LIST.map(k => `<span class="hv2-wv-chip${adds[k] ? '' : ' is-zero'}" style="${teamVars(k)}">${logoImg(k)}<b>+${adds[k]}</b></span>`).join('')}
            <small>${claims.length} claims${failed ? ` · ${failed} failed` : ''} · ${fa.length} free-agent moves</small>
        </div>
        <div class="hv2-wv-cols">
            ${claims.length ? `<section><h3 class="hv2-wv-h">Waiver run <small>in processing order</small></h3>${claims.join('')}</section>` : ''}
            ${fa.length ? `<section><h3 class="hv2-wv-h">Free agency</h3>${fa.slice(0, 8).join('')}</section>` : ''}
        </div>`,
        cta: 'All moves', href: '#waivers',
    });
}

// ═══ STAT BREAK (widget piccolo a rotazione) ═════════════════════

/*
 * Un numero alla volta, grande, con la sua frase, e sotto la stessa cosa per
 * tutte e quattro le squadre: chi guida e di quanto. `per` da' il valore di
 * ogni squadra (null = non ce l'ha), `su` dice se vince il piu' alto.
 */
function factsHTML(D) {
    const di = (k) => D.season.perTeam[k]?.games || [];
    if (!TEAM_KEY_LIST.some(k => di(k).length)) return '';
    const rec = allGames(D).reduce((a, g) => (g.pts > a.pts ? g : a));
    const vs = (g) => `vs ${T[g.opp]?.name || ''} · week ${g.week}`;
    const conto = (g) => `${f1(g.pts)}–${f1(g.oppPts)} ${vs(g)}`;
    const media = (gg, f) => gg.reduce((s, g) => s + f(g), 0) / gg.length;

    /** Un primato su una partita: la migliore di ogni squadra fra quelle ammesse. */
    const partita = (label, ok, v, riga, o = {}) => {
        const su = o.su !== false, best = {};
        TEAM_KEY_LIST.forEach(k => { best[k] = di(k).filter(ok).reduce((a, g) => (!a || (su ? v(g) > v(a) : v(g) < v(a)) ? g : a), null); });
        return { label, unit: 'pts', fmt: f1, ...o, su, per: (k) => (best[k] ? v(best[k]) : null), line: (k) => riga(best[k], k) };
    };
    /** Un primato su tutta la stagione di una squadra. */
    const stagione = (label, v, riga, o = {}) => ({ label, unit: '', fmt: f1, su: true, ...o, per: (k) => (di(k).length ? v(di(k), k) : null), line: riga });

    const vinta = (g) => g.pts > g.oppPts, persa = (g) => g.pts < g.oppPts, tutte = () => true;
    const facts = [
        partita('Season high', tutte, g => g.pts, (g, k) => `${T[k].name} ${vs(g)}`, {
            extra: (v) => `<span class="hv2-fx-bar"><i style="--w:${((v / rec.pts) * 100).toFixed(1)}%"></i></span><small>League record ${f1(rec.pts)} · ${T[rec.k].abbr} ${rec.y}</small>` }),
        // la piu' lunga della stagione, anche se ormai chiusa; a pari lunghezza la piu' recente
        stagione('Longest win streak', (_, k) => D.season.perTeam[k].bestStreak.len, (k) => {
            const { len: n, endWeek: fine } = D.season.perTeam[k].bestStreak;
            return di(k).at(-1).week === fine ? `${T[k].name} have won ${n} in a row` : `${T[k].name} · weeks ${fine - n + 1}–${fine}`;
        }, { fmt: v => `W${v}`, min: 2, pari: (k) => D.season.perTeam[k].bestStreak.endWeek }),
        stagione('Best player game', (_, k) => D.season.perTeam[k].topPlayer?.pts ?? null, (k) => {
            const p = D.season.perTeam[k].topPlayer;
            return `${p.name}, ${T[k].name} · week ${p.week}`;
        }, { unit: 'pts' }),
        partita('Biggest rout', vinta, g => g.margin, (g, k) => `${T[k].name} ${conto(g)}`, { fmt: v => `+${f1(v)}`, unit: '' }),
        partita('Closest win', vinta, g => g.margin, (g, k) => `${T[k].name} ${conto(g)}`, { su: false, fmt: v => (v < 1 ? v.toFixed(2) : f1(v)) }),
        stagione('Best average', gg => media(gg, g => g.pts), k => `${T[k].name}, points per week`, { unit: 'pts' }),
        partita('Tough luck', persa, g => g.pts, (g, k) => `${T[k].name} lost ${conto(g)}`),
        partita('Lucky win', vinta, g => g.pts, (g, k) => `${T[k].name} won ${conto(g)}`, { su: false }),
        stagione('150-point weeks', gg => gg.filter(g => g.pts >= 150).length, k => `${T[k].name}, in ${di(k).length} weeks`, { fmt: f0, min: 1 }),
        partita('Season low', tutte, g => g.pts, (g, k) => `${T[k].name} ${vs(g)}`, { su: false }),
        stagione('Most consistent', gg => { const m = media(gg, g => g.pts); return Math.sqrt(media(gg, g => (g.pts - m) ** 2)); },
            k => `${T[k].name}, the usual swing from their average`, { su: false, fmt: v => `±${f1(v)}`, unit: 'pts', giornate: 3 }),
        stagione('Toughest opponents', gg => media(gg, g => g.oppPts), k => `${T[k].name}, points allowed per week`, { unit: 'pts' }),
        stagione('Left on the bench', (_, k) => P(D.season.perTeam[k].benchPts), k => `${T[k].name}, the most in ${D.year}`, { fmt: f0, unit: 'pts', min: 1 }),
    ].flatMap(f => {
        const fila = TEAM_KEY_LIST.map(k => ({ k, v: f.per(k) })).sort((a, b) =>
            (a.v == null) - (b.v == null) || (f.su ? b.v - a.v : a.v - b.v) || (f.pari ? f.pari(b.k) - f.pari(a.k) : 0));
        const { k, v } = fila[0];
        if (v == null || v < (f.min ?? -Infinity) || di(k).length < (f.giornate || 1)) return [];
        return [{ k, label: f.label, big: f.fmt(v), unit: f.unit, line: f.line(k), extra: f.extra?.(v) || '',
            fila: fila.map(x => `<span style="${teamVars(x.k)}" title="${esc(T[x.k].name)}">${logoImg(x.k)}<b>${x.v == null ? '–' : f.fmt(x.v)}</b></span>`).join('') }];
    });

    return `
    <article class="mosaic-card mc-half hv2-new hv2-fx" id="hv2-facts" data-sfx>
        <span class="mc-kicker">Season ${D.year}</span>
        <h2 class="mc-title">Stat break</h2>
        <div class="hv2-fx-stage">${facts.map(f => `
            <section class="hv2-fx-slide" data-slide style="${teamVars(f.k)}">
                <span class="hv2-fx-label">${f.label}</span>
                <span class="hv2-fx-big"><b>${f.big}</b>${f.unit ? `<small>${f.unit}</small>` : ''}</span>
                <span class="hv2-fx-line">${logoImg(f.k, 'hv2-fx-logo')}${esc(f.line)}</span>
                ${f.extra}
                <span class="hv2-fx-fila">${f.fila}</span>
                ${logoImg(f.k, 'hv2-fx-wm')}
            </section>`).join('')}
        </div>
        <nav class="hv2-fx-dots">${facts.map((f, i) => `<button type="button" data-go="${i}" aria-label="${esc(f.label)}"><i></i></button>`).join('')}</nav>
    </article>`;
}

// ═══ RIVALITÀ a rotazione (senza selettore) ══════════════════════

/*
 * La card della rivalità senza i dodici loghi da cliccare: gira da sola sulle
 * sei coppie, cominciando dalle due che si affrontano questa settimana (e lo
 * dice). I puntini sotto servono solo a saltare.
 */
function rivalHTML(D) {
    const pairs = [];
    const seen = new Set();
    const add = (a, b, now) => {
        const id = [a, b].sort().join('|');
        if (seen.has(id) || !a || !b) return;
        seen.add(id); pairs.push({ a, b, now });
    };
    heroDuels(D).forEach(d => add(d.a, d.b, true));
    TEAM_KEY_LIST.forEach((a, i) => TEAM_KEY_LIST.slice(i + 1).forEach(b => add(a, b, false)));
    return `
    <article class="mosaic-card mc-half hv2-new hl-rival-card hv2-rv" id="hv2-rival" data-sfx>
        <span class="mc-kicker">Head to head · since 2019</span>
        <h2 class="mc-title">Rivalries</h2>
        <div class="hv2-rv-stage">${pairs.map(p => `
            <section class="hv2-rv-slide" data-slide>
                <p class="hv2-rv-title"><b>${esc(T[p.a].name)}</b> vs <b>${esc(T[p.b].name)}</b>${p.now ? '<span class="hv2-rv-now">This week</span>' : ''}</p>
                ${rivalryBodyHTML(D, p.a, p.b)}
            </section>`).join('')}
        </div>
        <nav class="hv2-fx-dots">${pairs.map((p, i) => `<button type="button" data-go="${i}" aria-label="${esc(T[p.a].abbr)} vs ${esc(T[p.b].abbr)}"><i></i></button>`).join('')}</nav>
        <a class="mc-cta" href="#stats">All rivalries <span aria-hidden="true">→</span></a>
    </article>`;
}

// ═══ MOTORE DELLO SCROLL ═════════════════════════════════════════

/*
 * `--sp`: 0 quando l'elemento affaccia dal fondo, 1 quando è uscito in alto.
 * `--in`: 0 quando la cima entra, 1 quando la cima è arrivata a un terzo
 *         dello schermo (con un'ease in uscita). È quello che riempie barre,
 *         celle e linee: si scorre indietro e si svuotano.
 * `--drift`: lo spostamento in px delle card a mezza larghezza, opposto fra
 *         sinistra e destra — il mosaico "respira" mentre passa.
 *
 * Un solo ascoltatore, un solo rAF, niente lavoro se non si scorre. Con le
 * animazioni ridotte tutto è fermo a 1 e drift 0.
 */
function scrollFX(root) {
    const els = [...root.querySelectorAll('[data-sfx]')];
    if (reduced()) { els.forEach(el => { el.style.setProperty('--in', 1); el.style.setProperty('--sp', 0.5); }); return; }
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const clamp = (v) => Math.max(0, Math.min(1, v));
    let raf = 0;
    const tick = () => {
        raf = 0;
        const vh = innerHeight;
        const narrow = innerWidth <= 768;
        els.forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.bottom < -200 || r.top > vh + 200) return;
            const sp = clamp((vh - r.top) / (vh + r.height));
            const inn = ease(clamp((vh * 0.98 - r.top) / (vh * 0.62)));
            el.style.setProperty('--sp', sp.toFixed(3));
            el.style.setProperty('--in', inn.toFixed(3));
        });
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(tick); };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    // anche le card arrivate dopo (le altezze cambiano quando entrano le foto)
    new ResizeObserver(ask).observe(root);
    tick();
}

/** Sinistra/destra delle card a mezza larghezza, per il drift opposto. */
function markSides(mosaic) {
    let col = 0;
    [...mosaic.children].forEach(el => {
        if (el.classList.contains('mc-half')) { el.dataset.side = col % 2 ? 'r' : 'l'; col++; el.setAttribute('data-sfx', ''); }
        else col = 0;
    });
}

/** Indici di colonna per gli effetti a scorrimento (heatmap, dinastia). */
function indexCells(root) {
    root.querySelectorAll('.hl-hm-row:not(.hl-hm-head)').forEach(row =>
        [...row.querySelectorAll('.hl-hm-cell')].forEach((c, i) => c.style.setProperty('--c', i)));
    root.querySelectorAll('.hl-dy-row .hl-dy-yrs').forEach(row =>
        [...row.children].forEach((c, i) => c.style.setProperty('--c', i)));
    const hm = root.querySelector('.hl-hm');
    if (hm) hm.closest('.mosaic-card')?.style.setProperty('--cols', hm.style.getPropertyValue('--cols'));
    const dy = root.querySelector('.hl-dy-row .hl-dy-yrs');
    if (dy) dy.closest('.mosaic-card')?.style.setProperty('--cols', dy.children.length);
}

/**
 * La fase la decide home.js (detectPhase, non esportata); qui la si legge
 * dalla pillola dell'hero, che la scrive con phaseLabel.
 */
function phaseOf(mosaic) {
    const pill = mosaic.querySelector('.mc-hero .mc-pill')?.textContent || '';
    if (/^Playoffs/i.test(pill)) return 'PLAYOFFS';
    if (/^Super Bowl Week/i.test(pill)) return 'SB_WEEK';
    if (/Offseason/i.test(pill)) return 'OFFSEASON';
    if (/Kickoff in/i.test(pill)) return 'PRESEASON';
    return 'REGULAR_SEASON';
}

/** Una mezza card rimasta sola in riga diventa larga. */
function pairHalves(mosaic) {
    let run = [];
    const chiudi = () => { if (run.length % 2) run.at(-1).classList.replace('mc-half', 'mc-wide'); run = []; };
    [...mosaic.children].forEach(el => {
        if (el.classList.contains('mc-half')) run.push(el); else chiudi();
    });
    chiudi();
}

// ═══ MONTAGGIO ═══════════════════════════════════════════════════

let avviata = false;

/**
 * `root` e `status` servono al banco di prova, che non ha la pagina del sito
 * intorno: lì si costruisce la sezione da zero. Sul sito si usa #home di
 * index.html.
 */
/*
 * LO SCHELETRO. Al posto del "Loading..." la home com'e' fatta: il mosaico
 * card per card con la sua altezza e l'hero gia' disegnato a contorno
 * (js/ui/skeleton.js). La forma e' il calco dell'ultima visita su questo
 * schermo (`topina_homeforma_v1`), o quella tipica della fase. Sul sito lo
 * stampa gia' lo script in fondo a index.html, prima che arrivi app.js;
 * `scheletroHome` lo riprende se c'e'.
 *
 * Sulla home lo scheletro FA DA SIPARIO: quello condiviso (ui/sipario.js) qui
 * non si vede (`sipario-home`), e la home vera si scopre solo quando Night
 * Recap e Final Whistle hanno lasciato il sipario — il punteggio non deve
 * comparire prima che abbiano deciso. Se un replay c'e', ci si arriva
 * entrando nella scritta LEAGUE dello scheletro (js/ui/tuffo-lettera.js).
 *
 * Lo scheletro non e' un `.loading-state`: il sipario della pagina
 * (`rilasciaQuandoPronta`) guarda quelli, e su questo aspetterebbe se stesso.
 */
/*
 * Lo scheletro si COSTRUISCE (bordo, riempimento, testi, pillole: CSS "La home
 * si costruisce", e la barra in alto): la home vera aspetta che abbia finito,
 * anche se e' pronta prima, o la costruzione si interromperebbe a meta'. Si
 * aspettano le animazioni che finiscono (non il respiro, che e' infinito),
 * con un tetto se qualcosa si incastra.
 */
async function costruito(wrap) {
    // solo quelle a schermo: le card piu' in basso finiscono dopo, e non si vedono
    const aSchermo = (a) => {
        const el = a.effect?.target;
        const r = (el?.closest?.('.mosaic-card') || el)?.getBoundingClientRect?.();
        return !r || r.top < innerHeight;
    };
    const finite = (el) => el ? el.getAnimations({ subtree: true })
        
        // (solo quelle del CSS: il pieno di LEAGUE lo chiude `finisciCorsa`)
        .filter(a => a instanceof CSSAnimation && Number.isFinite(a.effect?.getComputedTiming?.().endTime) && aSchermo(a)) : [];
    const tutte = [...finite(wrap), ...finite(document.querySelector('.navbar'))];
    if (!tutte.length) return;
    await Promise.race([
        Promise.allSettled(tutte.map(a => a.finished)),
        new Promise(r => setTimeout(r, 5000)),
    ]);
}

/** Gli ornamenti posati sulla scritta (cappello, neve, spille), che il tema mette da se' poco dopo. */
const ORNAMENTI = '.nt-hat, .nt-caps, .th-orn';

/**
 * La home vera al posto dello scheletro, nello stesso fotogramma. L'hero e'
 * gia' identico (LEAGUE ha appena finito di riempirsi) e si scambia
 * senza che si veda; delle altre card a schermo ogni sagoma diventa il suo
 * pezzo (js/ui/metamorfosi.js).
 */
async function scopri(section, sk, { tieni = false } = {}) {
    await Promise.all([rilasciato('nr'), rilasciato('wr'), rilasciato('hn')]);
    await costruito(sk.wrap);
    while (blocco) await blocco;      // dalla scritta si sta entrando nel Live
    scoperta = true;
    // (il replay e' entrato dalla lettera: lo scheletro non c'e' piu' da mostrare)
    const tuffata = !!sk.wrap.querySelector('.sk-hero-card.sk-riempi');
    const mosaic = section.querySelector('#home-showcase .mosaic');
    const scritte = (c) => c && !c.classList.contains('hr-attesa');
    const veroHero = mosaic?.querySelector(':scope > .mc-hero'), heroSk = sk.wrap.querySelector('.sk-hero-card');
    if (!tieni && !tuffata) {
        // stanno per cadere le lame e lo scheletro non lo sapeva (la prima
        // volta in una fase): le scritte se ne vanno prima, non sotto le lame
        const testo = heroSk?.querySelector('.mc-hero-content');
        if (testo && scritte(heroSk) && veroHero && !scritte(veroHero)) {
            await testo.animate([{}, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => { });
        } else await finisciCorsa();
    }
    const finte = tieni || tuffata || !mosaic ? [] : [...sk.wrap.querySelectorAll('.mosaic-card')].filter(c => c.getBoundingClientRect().top < innerHeight);
    const pronte = finte.map(c => c.classList.contains('mc-hero') ? null : preparaMetamorfosi(c));
    const heroFinto = finte.find(c => c.classList.contains('mc-hero'));

    section.classList.remove('hv2-wait');
    sk.wrap.remove();
    if (tieni) {
        salvaFormaHome(mosaic, sk.fase);
        section.classList.add('hv2-wait'); section.prepend(sk.wrap); return;
    }
    if (!mosaic) return;
    const hero = mosaic.querySelector(':scope > .mc-hero');
    if (hero && heroFinto) {
        hero.classList.add('mc-in', 'mf-ferma');
        // lo scheletro aspettava un reveal che non c'e': le scritte entrano con dolcezza
        if (!scritte(heroFinto) && scritte(hero)) hero.querySelector('.mc-hero-content')?.animate([{ opacity: 0 }, {}], { duration: 420, easing: 'ease-out' });
        // il logo di playoff e Super Bowl non sta nel caricamento: entra adesso
        else if (scritte(hero) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            hero.querySelector('.mc-hero-content > .hr-logo')?.animate([{ opacity: 0, transform: 'translateY(8px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' });
        }
        deriva(hero);
        // gli ornamenti passano di qua finche' il tema non rimette i suoi
        const casa = hero.querySelector('.mc-hero-content'), pezzi = casa ? [...heroFinto.querySelectorAll(ORNAMENTI)] : [];
        if (!casa?.querySelector(ORNAMENTI)) {
            pezzi.forEach(p => { p.classList.add('sk-orn'); casa?.append(p); });
            const via = () => { pezzi.forEach(p => p.remove()); mo.disconnect(); };
            const mo = new MutationObserver((m) => { if (m.some(x => [...x.addedNodes].some(n => n.matches?.(ORNAMENTI)))) via(); });
            if (pezzi.length) { mo.observe(casa, { childList: true }); setTimeout(via, 5000); }
        }
        setTimeout(() => hero.classList.remove('mf-ferma'), 900);
    }
    const aSchermo = [...mosaic.children].filter(c => c.classList.contains('mosaic-card') && c.getBoundingClientRect().top - 40 < innerHeight);   // 40: la salita d'entrata
    if (!tuffata) {
        // prima tutte al loro posto, poi le misure: una card in salita darebbe pezzi spostati
        aSchermo.forEach(c => c.classList.add('mc-in', 'mf-ferma'));
        aSchermo.forEach((c, i) => {
            if (c === hero) return;
            const mia = finte.findIndex((f, j) => pronte[j] && Math.abs(j - i) < 2 && f.classList.contains('mc-wide') === c.classList.contains('mc-wide'));
            const via = mia >= 0 ? pronte[mia] : preparaMetamorfosi(null);
            if (mia >= 0) pronte[mia] = null;
            via(c, i * 90);
        });
    }
    // il calco per la prossima volta: a cose ferme, e senza rubare tempo adesso
    setTimeout(() => {
        if (mosaic.isConnected && section.classList.contains('active') && scrollY < 40) salvaFormaHome(mosaic, sk.fase);
    }, 1800);
}

let blocco = null, scoperta = false;
/**
 * Tiene su lo scheletro della home e si risolve quando ha finito di
 * disegnarsi, con la funzione che lo lascia andare (ui/tuffo-card.js: da li' si
 * entra nel Live). Null se la home vera lo sta gia' sostituendo.
 */
export async function tieniScheletro() {
    const wrap = document.querySelector('#home.active > .hv2-skel');
    if (!wrap || scoperta || blocco) return null;
    let lascia;
    blocco = new Promise(ok => { lascia = () => { blocco = null; ok(); }; });
    await Promise.all([rilasciato('nr'), rilasciato('wr'), rilasciato('hn')]);
    await costruito(wrap);
    return lascia;
}

let apriHome;
/** Si risolve quando la home vera ha preso il posto dello scheletro. */
export const homeAperta = new Promise(ok => { apriHome = ok; });

/**
 * `opz.fase` (banco di prova): la forma tipica e la chiave del calco di quella
 * fase. `opz.tieni`: lo scheletro resta a schermo (per guardarlo).
 */
export async function initHomeV2(root = null, status = null, opz = {}) {
    if (avviata) return null;
    avviata = true;
    if (root) {
        root.innerHTML = `
        <section class="page-section active hv2" id="home" style="padding-top:12px">
            <div id="home-showcase"><div class="loading-state"><div class="spinner"></div><p>Loading...</p></div></div>
        </section>`;
    }
    const section = root ? root.querySelector('#home') : document.getElementById('home');
    if (!section) return null;
    section.classList.add('hv2', 'hv2-wait');
    // lo scheletro resta a schermo finché il mosaico non è rimaneggiato (e
    // finché Night Recap e Final Whistle non hanno deciso): quello di home.js
    // intanto è nascosto
    const sk = scheletroHome(section, opz.fase);
    const fine = () => scopri(section, sk, { tieni: opz.tieni });
    try {
        return await monta(section, status);
    } catch (e) {
        // senza le card nuove resta la home di home.js, che è completa
        console.error('Home v2:', e);
        return null;
    } finally {
        await fine();
        apriHome();
    }
}

async function monta(root, status) {
    const [, D] = await Promise.all([initHome({ v2: true }), loadAll()]);
    status && (status.textContent = `New home · season ${D.year} · last closed week ${D.lastWeek} · live: ${D.live ? `ESPN week ${D.live.week}` : 'not available'}`);

    const mosaic = root.querySelector('#home-showcase .mosaic');
    if (!mosaic) return;
    const phase = phaseOf(mosaic);
    root.setAttribute('data-phase', phase);
    // una card di home.js si riconosce dal titolo o dall'occhiello (alcuni
    // titoli cambiano con la stagione: "Semifinals: win or go home")
    const find = (re) => [...mosaic.children].find(el =>
        re.test(el.querySelector('.mc-title')?.textContent.trim() || '') ||
        re.test(el.querySelector('.mc-kicker')?.textContent.trim() || ''));
    const hero = mosaic.querySelector('.mc-hero');
    const keep = {
        // a stagione chiusa la stessa classifica si chiama "How it ended"
        standings: find(/^(The playoff race|How it ended)$/i),
        numbers: find(/^The league by the numbers$/i),
        teams: find(/^Four contenders$/i),
        champs: find(/^Every champion$/i),
        // card che esistono solo in certe fasi
        draftGrade: find(/^How the draft went$/i),
        strength: find(/^Who's stacked$/i),
        firstRound: find(/^The first round$/i),
        champion: find(/^Super Bowl Champ/i),
        sealed: find(/^The envelopes are sealed$/i),
        superBowl: find(/^It all comes down to one night$/i),
        allPro: find(/^(The ideal lineup|The All-Pro Team)/i),
        hof: find(/^Hall of Fame/i),
        honors: find(/^The award winners$/i),
    };
    // via le card sostituite (se ci sono: dipende dalla fase)
    [/^This week's matchups$/i, /^Latest results$/i, /^Top performances$/i, /^Waiver wire$/i, /^The MVP race$/i,
        // nei playoff il tabellone lo raccontano già le due sfide del Game Center
        /^Playoffs \d{4}$/]
        .forEach(re => find(re)?.remove());

    const breaking = await breakingHTML(D, phase);
    const wp = weekPerformers(D);
    const mvp = seasonLeaders(D).filter(p => p.pos !== 'DEF').slice(0, 8);
    const frag = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return [...t.content.children]; };

    const top = () => boardList({ id: 'hv2-top', kicker: `Week ${wp.week}${wp.live ? ' · live' : ''}`, title: 'Top performances', list: wp.list.slice(0, 8), year: D.year, sub: 'pts', cta: 'Game Center', href: '#game-center',
        // la giornata in corso spinge fuori quella chiusa: il suo migliore resta qui sotto
        foot: wp.live && topPerformers(D)[0] ? potwHTML(topPerformers(D)[0], D.lastWeek) : '' });
    const mvpBoard = (o = {}) => boardList({ id: 'hv2-mvp', kicker: 'Topina Honors', title: 'The MVP race', list: mvp, year: D.year, sub: 'season pts', cta: 'The finalists', href: '#honors', glow: '#d4af37', ...o });
    const gc = () => gcBlocks(D);
    // Una card i cui dati arrivano dopo: se ci sono gia' si stampa, se no un
    // segnaposto invisibile tiene il suo posto nella scaletta (`arrivi`).
    const piuTardi = (nome, html) => html ?? `<template data-dopo="${nome}"></template>`;

    /*
     * Una scaletta per fase, con la stessa domanda di home.js (MOSAIC) ma il
     * linguaggio della home nuova. Le mezze card vanno A COPPIE: se una manca
     * (il draft non c'è ancora, il Super Bowl non è rivelato) `pairHalves`
     * allarga quella rimasta sola, invece di lasciare mezza riga vuota.
     */
    const SCALETTA = {
        // prima del via: il draft appena fatto e la stagione che è finita
        PRESEASON: () => [
            hero,
            keep.champion,
            keep.draftGrade, keep.strength,
            keep.firstRound,
            keep.standings, keep.numbers,
            factsHTML(D), rivalHTML(D),
            keep.teams,
            franchiseHTML(D),
            dynastyHTML(D),
            keep.champs,
        ],
        REGULAR_SEASON: () => [
            hero,
            breaking,
            ...gc(),
            top(), mvpBoard(),
            piuTardi('waivers', D.waivers ? waiverHTML(D) : null),
            keep.standings, keep.numbers,
            formHTML(D), factsHTML(D),
            heatHTML(D), posHTML(D),
            rivalHTML(D), closeHTML(D),
            keep.teams,
            franchiseHTML(D),
            dynastyHTML(D),
            keep.champs,
        ],
        // regular season finita: le sfide sono eliminazioni, il tabellone
        // dei playoff sale subito sotto, le buste dei premi sono chiuse
        PLAYOFFS: () => [
            hero,
            breaking,
            ...gc(),
            mvpBoard(), keep.sealed,
            top(), keep.standings,
            rivalHTML(D), closeHTML(D),
            heatHTML(D), formHTML(D),
            keep.teams,
            dynastyHTML(D),
            keep.champs,
        ],
        // la settimana del Super Bowl: il campo della finale subito sotto
        // l'hero, poi le sfide in corso e i premi della stagione
        SB_WEEK: () => [
            hero,
            keep.superBowl,
            breaking,
            ...gc(),
            keep.allPro,
            keep.honors || keep.sealed,
            mvpBoard({ kicker: `Season ${D.year}`, title: 'Season leaders', cta: 'Topina Honors' }), keep.numbers,
            factsHTML(D), rivalHTML(D),
            keep.teams,
            dynastyHTML(D),
            keep.champs,
        ],
        // a stagione chiusa: com'è finita, chi è entrato nella storia
        OFFSEASON: () => [
            hero,
            keep.champion,
            breaking,
            keep.hof, keep.allPro,
            mvpBoard({ kicker: `Season ${D.year} · final`, title: 'Season leaders', cta: 'Topina Honors' }), posHTML(D),
            keep.honors,
            heatHTML(D), keep.numbers,
            dynastyHTML(D),
            factsHTML(D), rivalHTML(D),
            keep.teams,
            franchiseHTML(D),
            keep.champs,
        ],
    };
    const order = (SCALETTA[phase] || SCALETTA.REGULAR_SEASON)();
    // quello che home.js ha messo e la scaletta non prevede entra subito
    // dopo il blocco della fase, non in fondo: è roba di stagione
    const placed = new Set(order.filter(x => x instanceof Element));
    const rest = [...mosaic.children].filter(el => !placed.has(el) && !el.classList.contains('mc-preview-flag'));
    const nodes = order.flatMap(x => !x ? [] : x instanceof Element ? [x] : frag(x));
    const dopo = nodes.findIndex((el, i) => i > 0 && !el.classList.contains('hv2-gc') && !Object.values(keep).includes(el) && el.id !== 'hv2-breaking' && el.id !== 'hv2-top' && el.id !== 'hv2-mvp');
    nodes.splice(dopo < 0 ? nodes.length : dopo, 0, ...rest);
    mosaic.replaceChildren(...nodes);
    pairHalves(mosaic);

    // le card del lab entrano senza etichette di laboratorio
    mosaic.querySelectorAll('[data-lab]').forEach(el => { el.classList.add('hv2-new'); el.setAttribute('data-sfx', ''); });
    mosaic.querySelector('#lab-franchise')?.classList.replace('mc-half', 'mc-wide');
    markSides(mosaic);
    indexCells(mosaic);

    mountHeat(); mountPos();
    countScores(mosaic);
    rotator(mosaic.querySelector('#hv2-facts'), { ms: 6000 });
    rotator(mosaic.querySelector('#hv2-rival'), { ms: 8000 });
    hydrateHeadshots(mosaic, D.year);
    idrataNotizie(mosaic.querySelector('#hv2-breaking'));
    viaBreaking(mosaic.querySelector('#hv2-breaking'));
    revealOnScroll(mosaic, { selector: '.hv2-new', onReveal: (el) => el.classList.add('hl-in') });
    scrollFX(mosaic);
    liveGC(D, mosaic);
    // la finale si apre col pregame: inno, flyover, zoom sul campo
    const sb = keep.superBowl;
    if (sb?.isConnected && T[sb.dataset.sbA] && T[sb.dataset.sbB]) {
        const o = {
            teams: { a: { key: sb.dataset.sbA, ...T[sb.dataset.sbA] }, b: { key: sb.dataset.sbB, ...T[sb.dataset.sbB] } },
            year: sb.dataset.sbYear || D.year,
        };
        // dall'elicottero sopra lo stadio (sb-pregame-3d.js); sul telefono, o se
        // qualcosa non si carica, la card di sb-pregame.js (`?campo=foto` la forza, con la foto)
        if (!/[?&]campo=foto\b/.test(location.search) && !matchMedia('(max-width: 768px)').matches) {
            import('../ui/sb-pregame-3d.js?v=36').then(m => m.montaPregame3d(sb, o)).catch(e => { console.error('Pregame 3D:', e); montaPregame(sb, o); });
        } else montaPregame(sb, o);
    }
    jumbotron(hero, sb, D);
    montaBusta(keep.sealed);
    montaSbusta(keep.honors, D.year);
    velaAllPro(keep.allPro);
    arrivi(mosaic, D);
    logoDiFase(hero, sb, phase, D, !!status);
    // nel banco (che passa `status`) il tema lo sceglie la pulsantiera
    if (!status) temaDiFase(phase, D.year);
    return { phase, year: D.year };
}

/** Il drappo copre TUTTA la card, titolo compreso: va messo figlio diretto. */
function velaAllPro(card) {
    const { apxAnno, svelata } = card?.dataset || {};
    if (!apxAnno) return;
    card.insertAdjacentHTML('beforeend', drappoAllPro(apxAnno, !!svelata));
    montaDrappoAllPro(card, apxAnno, !!svelata);
}

/** Il tema della pagina in ogni fase finale. */
const TEMA_FASE = { PLAYOFFS: 'playoffs', SB_WEEK: 'superbowl' };

/**
 * Il logo dei playoff / Super Bowl nella copertina, col suo reveal: le squadre
 * in corsa (tutte e quattro, o le due finaliste) col loro miglior giocatore
 * della stagione. Kicker e difese restano fuori: non hanno una faccia.
 */
function logoDiFase(hero, sb, phase, D, banco) {
    const tema = TEMA_FASE[phase];
    if (!tema) return;
    const chiavi = phase === 'PLAYOFFS' ? TEAM_KEY_LIST : [sb?.dataset.sbA, sb?.dataset.sbB].filter(k => T[k]);
    const migliori = seasonLeaders(D).filter(p => ['QB', 'RB', 'WR', 'TE'].includes(p.pos));
    vestiHero(hero, {
        tema,
        year: (phase === 'SB_WEEK' && sb?.dataset.sbYear) || D.year,
        squadre: chiavi.map(key => ({
            key, name: T[key].name, color: T[key].color,
            top: migliori.find(p => p.key === key) || null,
        })),
        forza: banco,
    }).catch(e => console.warn('[reveal]', e.message));
}

/**
 * Lo stile dei playoff (argento) e della settimana del Super Bowl (oro) su
 * barra, accenti e card. Vince sul Natale, come dice `temaAuto`. La fase la sa
 * solo la home, quindi la ricorda in un segnalibro (`topina-tema-fase`) che il
 * <head> di index.html legge al giro dopo: così le altre pagine e la prossima
 * apertura partono già col tema giusto, senza un lampo di Natale. Scade da
 * solo dopo 14 giorni. Una fase forzata (`?phase=`) non si ricorda: è una prova.
 */
function temaDiFase(phase, year) {
    const html = document.documentElement;
    const tema = TEMA_FASE[phase];
    if (!new URLSearchParams(location.search).has('phase')) {
        try {
            if (tema) localStorage.setItem('topina-tema-fase', `${tema}:${Date.now()}`);
            else localStorage.removeItem('topina-tema-fase');
        } catch (e) { /* storage pieno o negato: il tema vale solo per questa visita */ }
    }
    if (!tema) return;
    // se il Natale era già partito si smonta: neve, cappello e cumuli
    Promise.all([import('../lab/home-themes.js?v=62'), import('../ui/natale.js?v=20'), import('../ui/tema-pagina.js?v=8')])
        .then(async ([temi, natale, pagina]) => {
            if (html.classList.contains('natale') && !html.dataset.temaTolto) natale.spegniNatale();
            await temi.avviaTema(tema, { year });
            // intanto si puo' essere passati su Game Day, che non lo vuole
            pagina.temaPerPagina(html.classList.contains('pg-gameday'));
        })
        .catch(e => console.warn('[tema]', e.message));
}

/*
 * Le card che arrivano dopo la home (il mercato: vedi loadAll). Entrano al
 * posto del loro segnaposto e si comportano come le altre: compaiono quando
 * si scorre fin li', con le foto. Se i dati non arrivano, la card non c'e'.
 */
function arrivi(mosaic, D) {
    const posto = mosaic.querySelector('template[data-dopo="waivers"]');
    if (!posto) return;
    D.waiversP.then(() => {
        const html = D.waivers ? waiverHTML(D) : '';
        if (!posto.isConnected) return;
        if (!html) { posto.remove(); return; }
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        const card = t.content.firstElementChild;
        posto.replaceWith(card);
        card.setAttribute('data-sfx', '');
        hydrateHeadshots(card, D.year);
        revealOnScroll(card.parentElement, { selector: `#${card.id}`, onReveal: (el) => el.classList.add('hl-in') });
    });
}

/**
 * Il giorno del Super Bowl l'hero diventa il maxischermo dello stadio: da
 * quando un titolare della finale è sceso in campo fino a quando la giornata
 * si chiude (allora la fase passa all'offseason e l'hero torna quello di
 * sempre). `?jumbo=1` lo forza nel banco di prova: lì la finale viene
 * dall'archivio di Firebase, o — se manca — dalla prima sfida a disposizione.
 */
function jumbotron(hero, sb, D) {
    const forza = new URLSearchParams(location.search).get('jumbo') === '1';
    const a = sb?.dataset.sbA, b = sb?.dataset.sbB;
    if (!hero || !T[a] || !T[b]) return;
    const eFinale = (m) => {
        const k = [keyOf(m.team1?.name), keyOf(m.team2?.name)];
        return k.includes(a) && k.includes(b);
    };
    let match = D.live?.matchups?.find(eFinale) || null;
    const iniziata = match && [...(match.team1.starters || []), ...(match.team2.starters || [])].some(p => p.started);
    if (!iniziata && !forza) return;
    if (!match) match = D.archiveWeek.find(eFinale) || D.live?.matchups?.[0] || D.archiveWeek[0];
    if (!match) return;
    const live = D.live?.matchups?.includes(match);
    montaJumbotron(hero, {
        match, a, b, year: sb.dataset.sbYear || D.year, T, keyOf, calib: D.calib,
        ricarica: live ? async () => {
            const r = await fetchLeagueWeek(CURRENT_SEASON);
            return r?.matchups?.find(eFinale) || null;
        } : null,
    });
}
