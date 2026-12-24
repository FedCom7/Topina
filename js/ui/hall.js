/**
 * Hall of Fame (CSS `.hf-*`): la galleria con le teste di bronzo degli eletti (js/ui/hall-teche.js),
 * le statistiche che si aprono al tocco e i finalisti dell'anno dopo. Tutto cio' che non e' teca resta minimo: niente riquadri, niente
 * colori di fondo (chiesto dall'utente). I conti in js/data/hall-of-fame.js (`datiHall`).
 */
import { FIRST_CLASS_YEAR, MIN_SEASONS, WAIT_YEARS } from '../data/hall-of-fame.js?v=643';
import { logo, squadra } from './regia-scene.js?v=30';
import { teamPaletteVars } from '../data/team-config.js?v=539';
import { montaTeche } from './hall-teche.js?v=3';
import { playerImageService } from '../services/player-image-service.js?v=538';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (v) => Math.round(v).toLocaleString('en-US');
const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const RUOLO = { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', K: 'Kicker' };
const cognome = (n) => n.replace(/\s+(Jr\.?|Sr\.?|I{2,3}|IV|V)$/, '').split(' ').slice(1).join(' ') || n;
const anni = (c) => { const s = [...c.seasons].sort(); return `${s[0]}–${s[s.length - 1]}`; };

const foto = (c, classe = '') => `<img class="${classe}" data-hf-foto data-nome="${esc(c.name)}" data-nfl="${esc(c.nflTeam)}" data-pos="${esc(c.position)}" data-anno="${esc(c.lastSeason)}" src="images/fallback-player.svg" alt="">`;
const apre = (c) => `data-player-modal data-player-name="${esc(c.name)}" data-pos="${esc(c.position)}" data-nfl="${esc(c.nflTeam)}" data-year="${esc(c.lastSeason)}"`;
/** I tre numeri che raccontano la carriera, secondo il ruolo. */
function numeri(c) {
    const s = c.stats, td = (s.rush_td || 0) + (s.rec_td || 0);
    const per = {
        QB: [[s.pass_yds, 'passing yards'], [s.pass_td, 'passing touchdowns']],
        RB: [[s.rush_yds, 'rushing yards'], [td, 'touchdowns']],
        WR: [[s.rec_yds, 'receiving yards'], [td, 'touchdowns']],
        TE: [[s.rec_yds, 'receiving yards'], [td, 'touchdowns']],
    }[c.position] || [[c.gamesStarted, 'starts']];
    return [...per, [c.totPts, 'fantasy points']].filter(x => x[0]);
}
const volte = (n, uno, piu) => (n ? `${n} ${n === 1 ? uno : piu}` : '');
const meriti = (c) => [volte(c.sbWins, 'ring', 'rings'), c.mvp && `${c.mvp}× MVP`, c.firstTeam && `${c.firstTeam}× All-Pro`,
    !c.firstTeam && c.secondTeam && `${c.secondTeam}× second team`].filter(Boolean);

const ANELLO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 7.6 12 2.6l4.4 5-4.4 4.2z" fill="currentColor"/><circle cx="12" cy="15.6" r="5.9" fill="none" stroke="currentColor" stroke-width="2.3"/></svg>';

/** Una stagione: la nostra squadra, i punti, quello che ha vinto. */
function stagione(e, y, max, i) {
    const b = e.c.bySeason[y], k = Object.entries(b.teamKeys).sort((a, z) => z[1] - a[1])[0]?.[0];
    const vinti = [e.c.sbYears.includes(y) && `<em class="hf-anello">${ANELLO}Champion</em>`,
        ...e.premi.awards.filter(a => a.year === y && a.id === 'mvp').map(() => '<em>MVP</em>'),
        e.premi.allProFirst.includes(y) ? '<em>All-Pro</em>' : e.premi.allProSecond.includes(y) ? '<em>All-Pro second team</em>' : ''].filter(Boolean).join('');
    return `<li style="${teamPaletteVars(k)};--q:${(b.pts / max).toFixed(3)};--i:${i}"><b>${y}</b><img src="${k ? logo(k) : ''}" alt="${esc(squadra(k))}"><span class="hf-barra"><i></i><strong>${num(b.pts)}</strong></span><span class="hf-vinti">${vinti}</span></li>`;
}

function carriera(e) {
    const y = [...e.c.seasons].sort(), max = Math.max(...y.map(a => e.c.bySeason[a].pts));
    return `<p class="hf-chi"><strong>${esc(e.c.name)}</strong>${RUOLO[e.c.position] || esc(e.c.position)}, ${anni(e.c)}</p><dl class="hf-numeri">${numeri(e.c).map(([v, t]) => `<div><dd data-conta="${Math.round(v)}">${num(v)}</dd><dt>${t}</dt></div>`).join('')}
            <button type="button" class="hf-scheda-intera" ${apre(e.c)}>Full player card</button></dl>
        <ol class="hf-stagioni" aria-label="Seasons in the league">${y.map((a, i) => stagione(e, a, max, i)).join('')}</ol>`;
}

const finalista = (c, i) => `<button type="button" class="hf-finalista" style="--k:${i}" ${apre(c)}>${foto(c)}<strong>${esc(cognome(c.name))}</strong><small>${esc(c.position)}, ${num(c.totPts)} pts</small><small>${meriti(c)[0] || `${c.seasons.size} seasons`}</small></button>`;

/** @param {object} d da `datiHall()` */
export function montaHall(box, d) {
    d = { ...d, eletti: [...d.eletti].reverse() };   // dal primo eletto: sul muro e' il primo da sinistra
    const uno = d.eletti.length === 1;
    box.innerHTML = `<div class="hf">
        ${d.eletti.length ? `<section class="hf-sala" aria-label="Hall of Famers"><div class="hf-scena"></div>
            <div class="hf-nomi">${d.eletti.map((e, i) => `<button type="button" data-hf="${i}" aria-expanded="false" >${uno ? 'Career stats' : esc(cognome(e.c.name))}</button>`).join('')}</div>
            <div class="hf-carriera" hidden></div></section>` : ''}
        ${d.finalisti.length ? `<section class="hf-voto"><h3>The ${d.anno} ballot</h3><p>${d.quanti === 1 ? 'One name' : `${d.quanti} names`}, one seat</p><div class="hf-finalisti">${d.finalisti.map(finalista).join('')}</div></section>` : ''}
        <p class="hof-footnote">Votes: career fantasy points plus 120 for a ring, 120 for an All-Pro first team, 60 for a second team, 80 for a season as the best at the position. Only players who have retired, or have been off every NFL roster for two full seasons, can be elected: one a year since ${FIRST_CLASS_YEAR}, at least ${MIN_SEASONS} seasons in the league, ${WAIT_YEARS} full years after the last one. Whoever is not elected stays on the ballot.</p></div>`;

    const indirizzo = (el) => playerImageService.getPlayerImageUrl(el.nome, el.nfl, el.pos, el.anno).catch(() => null);
    const pannello = box.querySelector('.hf-carriera'), nomi = [...box.querySelectorAll('[data-hf]')];
    /* aperto = teca scelta con un clic; puntato = quella sotto il mouse. Le statistiche stanno
       accanto alla teca quando c'e' posto, se no sotto la scena. */
    let aperto = -1, puntato = -1, mostrato = -1;
    const scena = box.querySelector('.hf-scena'), sala_ = box.querySelector('.hf-sala'), largo = () => scena.clientWidth >= 900;
    const accanto = () => {
        const i = aperto >= 0 ? aperto : puntato, r = i >= 0 && pannello.classList.contains('is-lato') && sala?.dove(i);
        if (!r) return;
        const w = pannello.offsetWidth, h = pannello.offsetHeight, W = scena.clientWidth, H = scena.clientHeight;
        const x = r.x1 + 16 + w <= W ? r.x1 + 16 : r.x0 - 16 - w;
        pannello.style.translate = `${Math.round(Math.max(0, Math.min(W - w, x)))}px ${Math.round(Math.max(0, Math.min(H - h, (r.y0 + r.y1 - h) / 2)))}px`;
    };
    const mostra = () => {
        const i = aperto >= 0 ? aperto : largo() ? puntato : -1, lato = largo() && !!sala;
        pannello.classList.toggle('is-lato', lato); if (!lato) pannello.style.translate = ''; pannello.classList.toggle('is-fermo', aperto >= 0);
        if (pannello.parentNode !== (lato ? scena : sala_)) (lato ? scena : sala_).append(pannello);
        pannello.hidden = i < 0;
        if (i >= 0 && i !== mostrato) { pannello.innerHTML = carriera(d.eletti[i]); if (!lato) vivo(pannello); }
        mostrato = i;
        accanto();
    };
    const apri = (i) => {
        aperto = i; if (i < 0) puntato = -1;
        sala?.vai(i, largo());
        nomi.forEach((b, k) => b.setAttribute('aria-expanded', k === i));
        mostra();
    };
    const punta = (i) => { if (i === puntato) return; puntato = i; if (aperto < 0) mostra(); };
    const vivo = (el) => { if (!fermo()) el.querySelectorAll('[data-conta]').forEach(b => corri(b, 100, 900)); };

    let sala = null, ro = null;
    if (d.eletti.length) {
        sala = montaTeche(scena, d.eletti.map(e => ({
            nome: cognome(e.c.name), sotto: `Class of ${e.anno}`,
            url: indirizzo({ nome: e.c.name, nfl: e.c.nflTeam, pos: e.c.position, anno: e.c.lastSeason }),
        })), (i) => { if (i >= 0 || aperto >= 0) apri(i === aperto ? -1 : i); }, punta, accanto);
        let stretto = !largo();
        ro = new ResizeObserver(() => { if (stretto === largo()) { stretto = !largo(); apri(aperto); } }); ro.observe(scena);
        if (!sala) scena.innerHTML = d.eletti.map(e => foto(e.c, 'hf-piatta')).join('');   // senza WebGL: le foto
        box.querySelector('.hf-nomi').addEventListener('click', (e) => {
            const b = e.target.closest('[data-hf]'); if (!b) return;
            apri(+b.dataset.hf === aperto ? -1 : +b.dataset.hf);
        });
    }
    box.querySelectorAll('[data-hf-foto]').forEach(async (im) => {
        im.removeAttribute('data-hf-foto');
        const url = await indirizzo(im.dataset);
        if (!url) { im.classList.add('is-pronta'); return; }
        im.onload = () => im.classList.add('is-pronta');
        im.onerror = () => { im.onerror = null; im.src = 'images/fallback-player.svg'; };
        im.src = url;
    });
    return () => { sala?.smonta(); ro?.disconnect(); };
}

function corri(el, ritardo, durata) {
    const a = +el.dataset.conta, t0 = performance.now() + ritardo;
    el.textContent = '0';
    const passo = (t) => {
        const q = Math.min(1, Math.max(0, (t - t0) / durata));
        el.textContent = num(a * (1 - (1 - q) ** 3));
        if (q < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
}
