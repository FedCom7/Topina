/**
 * Playoff Picture, "Road to the Super Bowl" (CSS `.ss-*`, `.cd-*`): un campo
 * solo (la foto di scripts/playoff-field.py) con le squadre dipinte sull'erba.
 * Le semifinali stanno ai due lati; chi vince allarga la sua vernice fino a
 * meta' campo e ci manda il casco, il campione si prende tutto il centro.
 * I conti in js/data/classifica.js.
 */
import { preparaStagione, stradaPlayoff } from '../data/classifica.js?v=3';
import { teamAbbr } from '../data.js?v=599';
import { TEAM_KEYS, TEAM_LOGOS, teamPaletteVars } from '../data/team-config.js?v=539';
import { playerImageService } from '../services/player-image-service.js?v=536';
import { sbEdition, toRoman } from './sb-logo-svg.js?v=15';
import { cascoSVG } from './casco-svg.js?v=19';
import { logoSB, marchioHTML } from './teca.js?v=5';
import { FESTA_HTML, fasciaSu, festaSu } from './corsa-campo.js?v=19';
import { PLAY_SVG } from './classifica.js?v=20';
import { contaSu, esc } from './regia-scene.js?v=26';

const k = (t) => TEAM_KEYS[t.nome];
const n1 = (v) => v.toFixed(1);
const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const nome = (t) => `<span class="cl-lungo">${t.nome}</span><span class="cl-corto">${teamAbbr(t.nome)}</span>`;
const quote = (g) => { const a = Math.round(g.p * 100); return [a, 100 - a]; };

/** Un duello: due meta' tagliate dove cade la probabilita'. */
function duelloHTML(g, cls = '') {
    const q = quote(g);
    return `<div class="cd-duello ${cls}" style="--xv:${q[0]}%;--y:${Math.min(60, Math.max(40, q[0]))}%">${g.squadre.map((t, i) => `
        <a href="#team-${k(t)}" class="cd-lato cd-${'ab'[i]}" data-lato="${i}" style="${teamPaletteVars(k(t))}">${marchioHTML(k(t))}
            <span class="cd-testo"><small>#${t.posto} seed, ${t.w}–${t.l}</small><strong>${nome(t)}</strong><b></b><small class="cd-sotto"></small></span></a>`).join('')}<i class="cd-taglio"></i></div>`;
}
/* Le righe del campo in % della scena, lungo il campo (sul telefono e' in
   verticale: stesse misure, assi scambiati). Vengono dalla foto. */
const G = 9.42, META = 50.04, T = 2.5, Bo = 97.5, YD = .8123;
const stretto = matchMedia('(max-width: 1000px)');
/** La sagoma dipinta di una squadra: `m` = fin dove arriva la vernice al centro. */
function sagoma(lato, i, q, m) {
    const v = stretto.matches, d = G + YD * (v ? 25 : 30), s = v ? 50 : Math.min(57, Math.max(43, q));
    const c = T + (Bo - T) * s / 100, su = c + 4, giu = c - 4, [o, op] = i ? [Bo, T] : [T, Bo];
    const M = m === 'tutto' ? 2 * META - d : m === 'meta' ? META : d, largo = M > d;
    const pt = [[G, o], [M, o], [M, largo ? op : giu], [d, largo ? op : giu], [d, giu], [G, su]];
    return `polygon(${pt.map(([x, y]) => { const X = lato ? 2 * META - x : x; return v ? `${y}% ${X}%` : `${X}% ${y}%`; }).join(',')})`;
}
/** Una semifinale: solo le scritte e i loghi, la vernice sta nei `.ss-vernice`. */
function semiHTML(g, lato) {
    return `<div class="ss-semi ss-semi--${'ab'[lato]}">${g.squadre.map((t, i) => `
        <a href="#team-${k(t)}" class="cd-lato ss-lato ss-lato--${'ab'[i]}" data-lato="${i}" style="${teamPaletteVars(k(t))}">${marchioHTML(k(t))}
            <span class="cd-testo"><small>#${t.posto} seed, ${t.w}–${t.l}</small><strong>${nome(t)}</strong><b></b><small class="cd-sotto"></small></span></a>`).join('')}</div>`;
}
/** Il duello prima (probabilita') o dopo la partita (punteggio, chi perde si spegne). */
function segnaDuello(el, g, fatto, anima, dopo) {
    const q = quote(g);
    el.querySelectorAll('.cd-lato').forEach((l, i) => {
        const b = l.querySelector('b');
        l.classList.remove('is-persa');
        b._conta = {};
        if (fatto && anima) contaSu(b, 0, 1100, 0, g.punti[i]); else b.textContent = fatto ? n1(g.punti[i]) : `${q[i]}%`;
        l.querySelector('.cd-sotto').innerHTML = fatto ? `${q[i]}% before<span class="cd-largo"> the game</span>` : 'to win';
        const chiudi = () => l.classList.toggle('is-persa', fatto && g.squadre[i] !== g.vince);
        if (!anima) chiudi(); else dopo(chiudi, 1100);
    });
}

export function montaStrada(box, data, year, opz = {}) {
    const st = preparaStagione(data, year);
    if (!st.gg[0].partite.length) { box.innerHTML = '<div class="empty-state"><p class="empty-state-text">Data not available</p></div>'; return () => { }; }
    const S = stradaPlayoff(st), F = S.finale, ed = toRoman(sbEdition(year));
    const ultimo = F?.vince ? 3 : F ? 2 : S.semi[1].vince ? 2 : S.semi[0].vince ? 1 : 0;
    const casco = (i) => `<div class="ss-fin ss-fin--${'ab'[i]}"><div class="ss-casco"><i class="cc-ombra"></i><div class="cc-corpo"></div></div>
        <strong></strong><b></b><small></small></div>`;
    box.innerHTML = `
    <div class="ss">
        <div class="ss-prato" aria-hidden="true">${S.semi.map((g, l) => g.squadre.map((t, i) => `<i class="ss-vernice" data-v="${l}${i}" style="${teamPaletteVars(k(t))}"></i>`).join('')).join('')}
            <i class="ss-ez ss-ez--a"><span>Semifinal</span></i><i class="ss-ez ss-ez--b"><span>Semifinal</span></i></div>
        ${semiHTML(S.semi[0], 0)}
        <div class="ss-centro">
            <div class="ss-logo">${logoSB(year, 'strada')}</div>
            <p class="ss-attesa"></p>
            ${casco(0)}${casco(1)}
        </div>
        ${semiHTML(S.semi[1], 1)}
        ${FESTA_HTML}
    </div>
    ${titoloHTML(S, F)}
    ${F?.vince ? storiaHTML(S, F, ed) : ''}`;
    const scena = box.querySelector('.ss'), semi = [...box.querySelectorAll('.ss-semi')], fin = [...box.querySelectorAll('.ss-fin')];
    let timer = [], tasto = null;
    const dopo = (f, ms) => { timer.push(setTimeout(f, ms)); };
    const zitta = () => { timer.forEach(clearTimeout); timer = []; scena.getAnimations({ subtree: true }).forEach(a => a.cancel()); scena.querySelector('.cc-festa').innerHTML = ''; };

    /** La vernice: `passo` semifinali decise, `campione` a finale finita. */
    const vernici = [...box.querySelectorAll('.ss-vernice')];
    let dipinto = [0, false];
    function dipingi(passo, campione) {
        dipinto = [passo, campione];
        vernici.forEach((v) => {
            const [l, i] = [+v.dataset.v[0], +v.dataset.v[1]], g = S.semi[l], t = g.squadre[i], fatto = passo > l && g.vince, su = fatto && g.vince === t;
            const oro = campione && F.vince === t;
            v.style.clipPath = sagoma(l, i, quote(g)[0], oro ? 'tutto' : su ? 'meta' : '');
            v.classList.toggle('is-persa', !!fatto && !su);
            v.classList.toggle('is-oro', !!oro);
        });
    }
    const gira = () => dipingi(...dipinto);
    stretto.addEventListener('change', gira);

    /* I passi: 0 prima di tutto, 1 e 2 una semifinale alla volta, 3 la finale. */
    function mostra(passo, anima = false) {
        if (!anima) dipingi(Math.min(passo, 2), passo > 2);
        else if (passo < 3) dopo(() => dipingi(passo, false), 1150);
        semi.forEach((el, i) => segnaDuello(el, S.semi[i], passo > i && !!S.semi[i].vince, anima && passo === i + 1, dopo));
        fin.forEach((el, i) => {
            const t = passo > i ? S.semi[i].vince : null;
            el.classList.toggle('is-qui', !!t);
            el.classList.remove('is-persa', 'is-vinta');
            if (!t) return;
            if (el.dataset.sq !== k(t)) {
                el.dataset.sq = k(t); el.style.cssText = teamPaletteVars(k(t));
                el.querySelector('.cc-corpo').innerHTML = cascoSVG(k(t), `ss-${i}`, i ? 'sinistra' : 'destra');
                el.querySelector('strong').textContent = t.nome;
            }
            const b = el.querySelector('b'), s = el.querySelector('small'), q = F ? quote(F) : null;
            b._conta = {};
            if (passo < 3) { b.textContent = passo === 2 && q ? `${q[i]}%` : ''; s.textContent = passo === 2 && q ? 'to win it all' : ''; }
            else if (!anima) esito(el, i);
            if (anima && passo === i + 1) corri(el, i);
        });
        scena.querySelector('.ss-attesa').textContent = passo >= 2 || (passo && anima) ? '' : S.proiezione ? `If the season ended today. Playoffs start in week ${st.cfg.playoffWeek}` : passo ? 'Waiting for the second finalist' : 'The two winners meet here';
        if (anima && passo === 3) finale();
    }
    function esito(el, i) {
        const vinta = F.squadre[i] === F.vince;
        el.classList.toggle('is-vinta', vinta); el.classList.toggle('is-persa', !vinta);
        el.querySelector('b').textContent = n1(F.punti[i]);
        el.querySelector('small').textContent = vinta ? 'Champion' : '';
    }
    /** Il casco parte dalla sua meta' del duello e corre a meta' campo. */
    function corri(el, i) {
        const c = el.querySelector('.ss-casco'), lato = semi[i].querySelector(`[data-lato="${S.semi[i].squadre.indexOf(S.semi[i].vince)}"] .cd-testo`);
        const A = lato.getBoundingClientRect(), B = c.getBoundingClientRect();
        const dx = A.left + A.width / 2 - B.left - B.width / 2, dy = A.top + A.height / 2 - B.top - B.height / 2;
        const o = { duration: 900, delay: 1250, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'backwards' };
        c.animate([{ transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 }, { transform: `translate(${dx * .8}px,${dy * .8}px) scale(.7)`, opacity: 1, offset: .2 }, { transform: 'none', opacity: 1 }], o);
        const v = i ? -1 : 1;
        c.querySelector('.cc-corpo').animate([0, 1, 2, 3, 4, 5, 6].map(n => ({ transform: n === 6 ? 'none' : `translateY(${n % 2 ? -9 : 0}%) rotate(${v * (n % 2 ? 11 : 5)}deg)` })), { ...o, easing: 'linear' });
        for (const q of ['strong', 'b', 'small']) el.querySelector(q).animate([{ opacity: 0, transform: 'translateY(30%)' }, { opacity: 1, transform: 'none' }], { duration: 350, delay: 2050, fill: 'backwards', easing: 'ease-out' });
    }
    /** La finale: rincorsa, scontro, i punti che salgono, poi il campione. */
    function finale() {
        const cc = fin.map(e => e.querySelector('.ss-casco')), R = cc.map(c => c.getBoundingClientRect());
        const d = Math.max(0, (R[1].left - R[0].right) / 2 + R[0].width * .1);
        cc.forEach((c, i) => {
            const v = i ? -1 : 1;
            c.animate([{ transform: 'none' }, { transform: `translateX(${-v * 16}%) rotate(${-v * 6}deg)`, offset: .45, easing: 'cubic-bezier(.8,0,1,.6)' }, { transform: `translateX(${v * d}px) rotate(${v * 12}deg)`, offset: .66, easing: 'cubic-bezier(0,.5,.3,1)' }, { transform: `translateX(${-v * 8}%) rotate(${-v * 8}deg)`, offset: .84 }, { transform: 'none' }], { duration: 1150 });
        });
        dopo(() => { scena.animate([{ transform: 'none' }, { transform: 'translate(7px,-5px)' }, { transform: 'translate(-6px,4px)' }, { transform: 'translate(3px,-2px)' }, { transform: 'none' }], { duration: 300 }); }, 760);
        fin.forEach((el, i) => { el.querySelector('small').textContent = ''; dopo(() => contaSu(el.querySelector('b'), 0, 1700, 0, F.punti[i]), 900); });
        const w = F.squadre.indexOf(F.vince);
        dopo(() => {
            fin.forEach(esito);
            dipingi(2, true);
            fin[w].querySelector('.cc-corpo').animate([{ transform: 'none' }, { transform: 'translateY(-30%) rotate(-8deg)' }, { transform: 'none' }, { transform: 'translateY(-14%) rotate(5deg)' }, { transform: 'none' }], { duration: 900, easing: 'ease-out' });
            fasciaSu(scena, { key: k(F.vince), nome: F.vince.nome }, `Super Bowl ${ed} champion`, F.vince.nome, 3000);
            festaSu(scena, k(F.vince));
        }, 2850);
        dopo(fine, 5900);
    }
    function via() {
        zitta(); tasto?.classList.add('is-via'); tasto?.setAttribute('aria-label', 'Stop');
        mostra(0);
        dopo(() => mostra(1, true), 900);
        if (ultimo > 1) dopo(() => mostra(2, true), 3500);
        if (ultimo > 2) dopo(() => mostra(3, true), 6700); else dopo(fine, 6400);
    }
    function fine() { zitta(); tasto?.classList.remove('is-via'); tasto?.setAttribute('aria-label', 'Play the playoffs'); mostra(ultimo); }

    if (ultimo) {
        const b = document.createElement('div'); b.className = 'cl-corsa ss-barra';
        b.innerHTML = `<button type="button" class="cl-play" aria-label="Play the playoffs">${PLAY_SVG}</button><output>Replay</output>`;
        (opz.barra || box).prepend(b);
        tasto = b.querySelector('button');
        b.addEventListener('click', () => (tasto.classList.contains('is-via') ? fine() : via()));
    }
    const parte = opz.auto && ultimo && !fermo();
    mostra(parte ? 0 : ultimo);
    box.querySelectorAll('.ss-terzo').forEach(el => segnaDuello(el, S.terzo, true));
    box.querySelectorAll('img[data-foto]').forEach(async (img) => {
        const url = await playerImageService.getPlayerImageUrl(img.dataset.nome, img.dataset.nfl, img.dataset.pos, year).catch(() => null);
        if (url) { img.onerror = () => { img.onerror = null; img.src = 'images/fallback-player.svg'; }; img.src = url; }
    });
    if (parte) dopo(via, 600);
    return () => { zitta(); stretto.removeEventListener('change', gira); };
}

/** Chi poteva vincerlo: una barra sola divisa in quattro. */
function titoloHTML(S, F) {
    if (!S.prob) return '';
    const p = (t) => S.prob[t.name].titolo, per = [...S.righe].sort((a, b) => p(b) - p(a));
    return `<section class="cl-blocco ss-blocco"><h3>Chance to win the title${S.proiezione ? ' today' : F ? ' before the playoffs' : ''}</h3>
        <div class="cd-barra">${per.map(t => `<div class="${F?.vince && F.vince !== t ? 'is-persa' : ''}" style="${teamPaletteVars(k(t))};flex-grow:${Math.max(.09, p(t))}"><img src="${TEAM_LOGOS[t.nome]}" alt="${t.nome}"><b>${Math.round(p(t) * 100)}%</b></div>`).join('')}</div>
        <p class="cl-nota">Chances come from points per game in the regular season, not from the lineups, and one game between these teams is close to a coin flip.</p></section>`;
}

function storiaHTML(S, F, ed) {
    const g = [[F, `Super Bowl ${ed}`], [S.terzo, 'Third place'], [S.semi[0], 'Semifinal'], [S.semi[1], 'Semifinal']].filter(x => x[0]?.mvp);
    return `<section class="cl-blocco ss-blocco"><h3>Third place game</h3>${S.terzo?.vince ? duelloHTML(S.terzo, 'ss-terzo') : ''}</section>
        <section class="cl-blocco ss-blocco"><h3>The best player in each game</h3><div class="ss-stelle">${g.map(([x, et]) => {
        const m = x.mvp;
        return `<div class="ss-stella" style="${teamPaletteVars(k(m.di))}">${marchioHTML(k(m.di))}
            <img data-foto data-nome="${esc(m.name)}" data-nfl="${esc(m.nfl)}" data-pos="${esc(m.pos)}" src="images/fallback-player.svg" alt="">
            <div><small>${et}</small><strong>${esc(m.name)}</strong><b>${n1(m.pts)}</b><small>${esc(m.riga)}</small></div></div>`;
    }).join('')}</div></section>`;
}
