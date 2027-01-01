/**
 * Il pregame del Super Bowl visto da un elicottero: si parte sopra lo stadio
 * intero, tre anelli e il fuori, e la camera scende a piombo fino al campo coi
 * titolari. La regia e' quella di sb-pregame.js (inno, flyover del B-2,
 * bandiera raccolta, discesa); campo e slot sono quelli del Game Center, lo
 * stadio e' disegnato apposta in sb-stadio-alto.js. Il Game Center non c'entra
 * e non si tocca (chiesto dall'utente).
 *
 * E' la card della finale su desktop; sul telefono c'e' quella di
 * sb-pregame.js, con lo stesso stadio. Lo
 * stadio e' STADIO, qui sotto; `?tetto=` prova gli altri (banco: preview.html#home).
 * CSS `.sb3-*`.
 */
import { fetchFantasyData, getSuperBowlMatchup, getPlayoffMatchups, weeksWithPending } from '../data.js?v=601';
import { campoFinaleHTML, hydrateSlotPhotos } from '../sections/game-center.js?v=1004';
import { initPlayerModal } from '../components/player-modal.js?v=909';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { telo } from './bandiera-telo.js?v=1';
import { piazza, bordo, anello, pianiLontani, TETTI } from './sb-stadio-alto.js?v=17';
import { TEMPI as TL, b2Html, roman, giaVisto, segnaVisto, forzato, ridotto, sipariAperti } from './sb-pregame.js?v=28';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Le due finaliste con le loro formazioni, con la stessa regola della card (cardSuperBowl). */
async function finale(year) {
    const letti = await fetchFantasyData(year);
    const dati = { ...letti, weeks: weeksWithPending(letti) };
    const sb = getSuperBowlMatchup(dati, year);
    if (sb?.team1 && sb?.team2) return { dati, m: sb };
    const [a, b] = getPlayoffMatchups(dati, year) || [];
    if (!a || !b) return null;
    const vince = (x) => parseFloat(x.team1.score) >= parseFloat(x.team2.score) ? x.team1 : x.team2;
    return { dati, m: { team1: vince(a), team2: vince(b) } };
}

/** Lo stadio in linea; gli altri di TETTI sono pronti per le prossime stagioni. */
const STADIO = 'cristallo';
// la camera: quanto e' larga la vista all'inizio (1 = il campo riempie la card;
// sotto .39 ai lati finisce la foto del fuori e si vede il suo riflesso)
// e a che quota sta all'arrivo, nelle unita' del campo: da li' la parallasse
const CAMERA = { parte: .392, scivola: .412, quota: 3000 }, SCOSSA = [2500, 4700];

/** Come `montaPregame`. Lancia un errore se non si puo': chi chiama mette la card di sempre. */
export async function montaPregame3d(card, { teams, year }) {
    const body = card.querySelector('.mc-body');
    const f3 = await finale(year);
    if (!body || !f3) throw new Error('finale non trovata');
    const pa = TEAM_PALETTE[teams.a.key], pb = TEAM_PALETTE[teams.b.key];
    body.innerHTML = `<div class="sb3"><div class="sb3-mondo"><div class="sb3-piano sb3-campo"></div></div>
        <div class="matchup-field-horizontal sb3-titolari"></div>
        <div class="sb3-velo" aria-hidden="true">${b2Html()}<div class="sbp-vig"></div></div>
        <div class="sbp-l3" hidden><span class="sbp-l3-k">Super Bowl ${roman(Math.max(1, +year - 2018))} · ${esc(teams.a.name)} vs ${esc(teams.b.name)}</span><b class="sbp-l3-t"></b></div>
        <button type="button" class="sbp-skip" hidden>Skip <span aria-hidden="true">›</span></button>
        <button type="button" class="sbp-replay" title="Watch the pregame again: anthem, flyover, starting lineups"><span aria-hidden="true">▶</span> Pregame</button></div>`;
    const box = body.firstElementChild, $ = (s) => box.querySelector(s);
    const mondo = $('.sb3-mondo'), campo = $('.sb3-campo'), titolari = $('.sb3-titolari');
    const l3 = $('.sbp-l3'), titolo = $('.sbp-l3-t'), salta = $('.sbp-skip'), rivedi = $('.sbp-replay');
    const gc = document.createElement('template');
    gc.innerHTML = campoFinaleHTML(f3.dati, year, f3.m);
    campo.append(gc.content.querySelector('.field-bg'));
    titolari.append(gc.content.querySelector('.field-overlay'));
    piazza(campo, 0, 0, 2432, 1760); piazza(titolari, 0, 0, 2432, 1760);
    titolari.querySelectorAll('.formation-slot').forEach((s, i) => s.style.setProperty('--g3i', i));
    hydrateSlotPhotos(box);
    initPlayerModal();

    // i piani: quelli vicini servono sempre, i lontani solo per l'intro
    const piani = [{ el: campo, z: 0 }];
    const scala = (s, z) => { const h = CAMERA.quota / s; return CAMERA.quota / (h - z); };
    const metti = (p, prima) => { mondo.insertBefore(p.el, prima); p.el.style.transform = `scale(${scala(1, p.z)})`; piani.push(p); };
    metti(bordo(pa, pb), campo);
    // gli stadi da scegliere: `?tetto=cristallo|petali|siro|gillette|cupola`
    const chiesto = new URLSearchParams(location.search).get('tetto'), tetto = TETTI[chiesto] ? chiesto : STADIO;
    // col tetto chiuso si comincia dall'apertura: tutto il resto slitta di P
    const P = TETTI[tetto].prologo || 0, { parte, scivola } = { ...CAMERA, ...TETTI[tetto].camera };
    const { foto } = TETTI[tetto];
    if (!foto) metti(anello(0, pa, pb), null);
    let lontani = null;
    const preparaLontani = () => lontani ||= pianiLontani(pa, pb, tetto, roman(Math.max(1, +year - 2018))).then(([fuori, ...sopra]) => {
        if (!foto) [fuori, ...sopra].forEach(p => p.el.classList.add('sb3-lontano'));
        metti(fuori, mondo.firstChild);
        sopra.forEach(p => metti(p, null));
    });

    if (foto) await preparaLontani();

    let timers = [], voli = [], camera = [], bandiera = null;
    const fine = () => {
        timers.forEach(clearTimeout); [...voli, ...camera].forEach(a => a.cancel());
        timers = []; voli = []; camera = [];
        bandiera?.remove(); bandiera = null;
        box.classList.remove('is-volo');
        l3.hidden = salta.hidden = true;
        rivedi.hidden = false;
    };
    const prepara = async () => {
        fine();
        rivedi.hidden = true;
        await preparaLontani();
        box.classList.add('is-volo');
        bandiera = document.createElement('canvas');
        bandiera.className = 'sbp-telo';
        campo.append(bandiera);
        telo(bandiera, { rapporto: 940 / 1632, larghezza: 1200, amp: .026, ombra: true, attesa: true });
        // una scala per piano, gia' calcolata: durante il volo non gira nessuno script
        const [z0, z1] = TL.zoom, curva = (x) => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2, tempi = [];
        if (P) tempi.push(0);
        for (let t = 0; t < z1; t += t < z0 ? 400 : 50) tempi.push(P + t);
        tempi.push(P + z1);
        const zoom = (q) => { const t = Math.max(0, q - P); return t < z0 ? parte * (scivola / parte) ** (t / z0) : scivola ** (1 - curva((t - z0) / (z1 - z0))); };
        camera = piani.map(p => p.el.animate(tempi.map(t => ({ offset: t / (P + z1), transform: `scale(${scala(zoom(t), p.z).toFixed(5)})` })), { duration: P + z1, easing: 'linear', fill: 'both' }));
        // il tetto che si apre: la stessa curva della discesa
        const passi = Array.from({ length: 41 }, (_, k) => k / 40);
        piani.flatMap(p => p.scorrono || []).forEach(({ el, di }) => camera.push(el.animate(passi.map(k => ({ transform: `translateX(${(di * curva(k)).toFixed(3)}%)` })), { duration: P - 500, delay: 700, fill: 'both' })));
        piani.flatMap(p => p.girano || []).forEach(({ el, da, a, ms }) => camera.push(el.animate([{ transform: `rotate(${da}deg)` }, { transform: `rotate(${a}deg)` }], { duration: ms, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' })));
        const scossa = [{ offset: 0, transform: 'translate(0,0)' }];
        for (let t = SCOSSA[0]; t <= SCOSSA[1]; t += 16) {
            const f = Math.sin(Math.PI * (t - SCOSSA[0]) / (SCOSSA[1] - SCOSSA[0])) ** 2, w = t * .0628;
            scossa.push({ offset: t / z1, transform: `translate(${(f * 3 * Math.sin(w)).toFixed(2)}px,${(f * 2.6 * Math.sin(w * 1.21 + 2)).toFixed(2)}px)` });
        }
        camera.push(mondo.animate([...scossa, { offset: 1, transform: 'translate(0,0)' }], { duration: z1, delay: P, easing: 'linear', fill: 'both' }));
        camera.forEach(a => a.pause());
    };
    const vola = () => {
        const W = box.clientWidth, H = box.clientHeight, k = Math.max(W * .27, 200) / 54;     // apertura alare: 27% della card
        const da = { x: -W * .2, y: H * 1.2 }, a = { x: W * 1.2, y: -H * .3 };
        const gradi = Math.atan2(a.x - da.x, da.y - a.y) * 180 / Math.PI;
        const pos = (p, s, dx = 0, dy = 0) => `translate(${p.x + dx - 27}px,${p.y + dy - 11}px) rotate(${gradi}deg) scale(${s})`;
        const o = { duration: TL.b2[1] - TL.b2[0], delay: P + TL.b2[0], easing: 'linear' };
        const anima = (el, ...x) => voli.push(el.animate([{ transform: pos(da, ...x), opacity: 1 }, { transform: pos(a, ...x), opacity: 1 }], o));
        anima($('.sbp-b2'), k);
        anima($('.sbp-b2-shadow'), k * .9, -W * .08, H * .16);
    };
    const dopo = (ms, f) => timers.push(setTimeout(f, ms));
    const parti = () => {
        l3.hidden = salta.hidden = false;
        [...(P ? [[0, 'Roof opening']] : []), [P, 'National Anthem'], [P + TL.b2[0] + 600, 'B-2 Spirit flyover'], [P + TL.zoom[0] + 900, 'Starting lineups']].forEach(([ms, testo]) => dopo(ms, () => {
            titolo.textContent = testo;
            titolo.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease' });
        }));
        vola();
        bandiera?._parti?.();
        dopo(P + TL.flagOut[0], () => bandiera?._raccogli?.(TL.flagOut[1] - TL.flagOut[0]));
        dopo(P + TL.flagVia[0], () => bandiera?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' }).finished.then(() => bandiera?.remove(), () => {}));
        camera.forEach(a => a.play());
        camera[0]?.finished.then(fine, () => {});
    };
    salta.addEventListener('click', fine);
    rivedi.addEventListener('click', () => prepara().then(parti));

    if ((giaVisto() || ridotto()) && !forzato()) return;
    // la prima volta della giornata: ferma sopra lo stadio, parte quando la
    // card e' a schermo e non c'e' un sipario sopra
    await prepara();
    let visibile = false;
    const io = new IntersectionObserver((v) => { visibile = v.at(-1).isIntersecting; }, { threshold: .5 });
    io.observe(box);
    const prova = setInterval(() => {
        if (!card.isConnected) { clearInterval(prova); io.disconnect(); return; }
        if (!visibile || document.hidden || sipariAperti()) return;
        clearInterval(prova); io.disconnect();
        segnaVisto();
        parti();
    }, 300);
}
