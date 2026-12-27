/**
 * La corsa ai playoff NFL, dal giorno dopo il Ringraziamento all'ultima di regular season.
 *  - `montaGuida(box)`: il capitolo "Rooting guide" dell'NFL Hub, una squadra alla volta;
 *  - `initNflPlayoffs()`: la pagina #nfl-playoffs/{sigla?}, tutta la lega e che cosa sposta ogni partita.
 * Conti in data/scenari-nfl.js, disegni in ui/corsa-playoff.js.
 */
import { caricaCorsa, giocaCorsa, aggiornaCorsa } from '../data/scenari-nfl.js?v=2';
import { ramiHTML } from '../ui/rami-corsa.js?v=2';
import { guidaHTML, notaCorsa, barraHTML, giornataHTML, legaHTML, apertaHTML, optionSquadre } from '../ui/corsa-playoff.js?v=4';
import { testa } from '../ui/hub-nfl.js?v=4';
import { vestiTendine } from '../ui/dropdown-pick.js?v=3';
import { bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';

const OGNI = 40e3, RUOTA = '<div class="loading-state"><div class="spinner"></div></div>';
/** I vincitori scelti valgono sia nell'Hub sia nella pagina, finche' il sito resta aperto. */
const scelte = new Map();
let vistaRami = 'settimana';
let base = null, perChi = null;   // la corsa senza scelte, e i dati per cui e' stata fatta

async function corsaBase(D) {
    if (perChi !== D) { perChi = D; base = giocaCorsa(D); for (const id of [...scelte.keys()]) if (!D.aperte.some(g => g.id === id)) scelte.delete(id); }
    return base;
}
const conScelte = async (D, vivo) => (scelte.size ? giocaCorsa(D, scelte, vivo) : corsaBase(D));

/** Si parte dai Patriots (chiesto dall'utente); la squadra scelta vale finche' il sito resta aperto. */
let ultima = 'NE';
const cambia = (b) => { const { cpGara: id, cpChi: chi } = b.dataset; if (scelte.get(id) === chi) scelte.delete(id); else scelte.set(id, chi); };

/**
 * Tiene in pari una zona della pagina: `disegna(R, R0)` riscrive l'HTML, i clic su un vincitore rifanno i conti.
 * Il pulsante toccato resta sotto il dito (e col fuoco), i dettagli aperti restano aperti.
 */
function tieniInPari(box, dati, disegna, squadra, clic = () => false) {
    let giro = 0, toccato = null, rami = { io: null, html: '' };
    const trova = ({ zona, sel }) => box.querySelector(`${zona} ${sel}`);
    const rifai = async () => {
        const mio = ++giro, vivo = () => mio === giro && box.isConnected;
        box.setAttribute('aria-busy', 'true');
        const D = dati.D, R0 = await corsaBase(D); if (!vivo()) return;
        const R = await conScelte(D, vivo);
        if (!R || !vivo()) return;
        const era = toccato && trova(toccato)?.getBoundingClientRect().top, aperti = [...box.querySelectorAll('.cp-dopo')].map(d => d.open), quanti = aperti.length;
        disegna(R, R0);
        const dd = [...box.querySelectorAll('.cp-dopo')]; if (dd.length === quanti) dd.forEach((d, i) => { d.open = aperti[i]; });
        // il disegno dei rami arriva dopo i numeri: intanto resta quello di prima, cosi' la pagina non salta
        const io = squadra(), posto = box.querySelector('[data-cp-rami]'); if (posto && rami.io === io) posto.innerHTML = rami.html;
        const b = toccato && trova(toccato); toccato = null;
        if (b) { b.focus({ preventScroll: true }); if (era != null) scrollBy({ top: b.getBoundingClientRect().top - era, behavior: 'instant' }); }
        box.removeAttribute('aria-busy');
        if (!posto) return;
        const html = await ramiHTML(D, R, scelte, io, vistaRami, vivo).catch(e => { console.warn('[corsa playoff]', e); return ''; });
        if (html == null || !vivo()) return;
        const su = posto.getBoundingClientRect(), prima = su.height, fuoco = document.activeElement?.dataset?.cpRamiVista;
        rami = { io, html }; posto.innerHTML = html; posto.classList.add('is-pronto');
        if (fuoco) posto.querySelector(`[data-cp-rami-vista="${fuoco}"]`)?.focus({ preventScroll: true });
        if (su.bottom < 0) scrollBy({ top: posto.offsetHeight - prima, behavior: 'instant' });   // sta sopra a chi legge
    };
    box.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.cpGara) {
            toccato = { zona: b.closest('[data-cp-gare]') ? '[data-cp-gare]' : '[data-cp-guida]', sel: `[data-cp-gara="${CSS.escape(b.dataset.cpGara)}"][data-cp-chi="${b.dataset.cpChi}"]` };
            cambia(b); rifai();
        }
        else if (b.dataset.cpRamiVista) { vistaRami = b.dataset.cpRamiVista; rifai(); }
        else if (b.hasAttribute('data-cp-azzera')) { scelte.clear(); rifai(); }
        else if (clic(b)) rifai();
    };
    // telefono girato: il disegno delle correnti cambia proporzioni
    const mq = matchMedia('(max-width: 600px)'), gira = () => (box.isConnected ? rifai() : mq.removeEventListener('change', gira));
    mq.addEventListener('change', gira);
    // mentre si gioca i numeri seguono le partite; a pagina nascosta non si chiede niente
    const orologio = setInterval(async () => {
        if (!box.isConnected) return clearInterval(orologio);
        if (document.hidden || !box.offsetParent) return;
        const D = await aggiornaCorsa(dati.D);
        if (D !== dati.D && box.isConnected) { dati.D = D; rifai(); }
    }, OGNI);
    return rifai;
}

const tendina = (io) => `<label class="lc-field"><span>Team</span><select data-pick="cp-squadra">${optionSquadre(io)}</select></label>`;

/** Il capitolo dell'NFL Hub. Fuori periodo il posto resta vuoto. */
export async function montaGuida(box, vivo = () => true) {
    if (!box) return;
    box.innerHTML = '';
    const D = await caricaCorsa(); if (!D || !vivo()) return;
    const R0 = await corsaBase(D); if (!R0 || !vivo() || !box.isConnected) return;
    let io = ultima;
    box.innerHTML = `<section class="nh-cap cp">${testa('Rooting guide', 'Who to cheer for this week.', { comandi: `<div class="cp-comandi">${tendina(io)}<a class="nh-vai" href="#nfl-playoffs">The whole league ›</a></div>` })}<div data-cp-guida>${RUOTA}</div><div data-cp-barra></div>${notaCorsa}</section>`;
    const guida = box.querySelector('[data-cp-guida]'), barra = box.querySelector('[data-cp-barra]');
    const dati = { D }, rifai = tieniInPari(box, dati, (R, R0) => { const D = dati.D; guida.innerHTML = guidaHTML(D, R, R0, scelte, io); barra.innerHTML = barraHTML(D, scelte); }, () => io);
    box.querySelector('select').addEventListener('change', (e) => { io = e.target.value; ultima = io; rifai(); });
    vestiTendine(box);
    bindTooltipRicco(box);
    await rifai();
}

let pagina = 0;
export async function initNflPlayoffs() {
    const section = document.getElementById('nfl-playoffs'); if (!section) return;
    const mio = ++pagina;
    section.innerHTML = `<div class="section-inner">${RUOTA}</div>`;
    const D = await caricaCorsa(); if (mio !== pagina) return;
    if (!D) { section.innerHTML = '<div class="section-inner"><p class="pm-empty">The playoff race opens the day after Thanksgiving and closes with the regular season. <a href="#players">Back to the NFL Hub</a></p></div>'; return; }
    const R0 = await corsaBase(D); if (!R0 || mio !== pagina) return;
    const chiesta = (location.hash.split('/')[1] || '').toUpperCase();
    let io = NFL_TEAMS[chiesta] ? chiesta : ultima, vista = 'conference', week = D.week;
    const settimane = [...new Set(D.aperte.map(g => g.week))].sort((a, b) => a - b);
    const pillole = (v, attr, su) => `<div class="an-avg-toggle" role="group">${v.map(([k, l]) => `<button type="button" class="an-avg-pill${k === su ? ' active' : ''}" ${attr}="${k}" aria-pressed="${k === su}">${l}</button>`).join('')}</div>`;
    section.innerHTML = `<div data-cp-hero>${apertaHTML(D, R0)}</div><div class="section-inner na-pagina cp">
        <section class="nh-cap">${testa('Game by game', 'Pick a winner and watch the race move.', { comandi: settimane.length > 1 ? pillole(settimane.map(w => [w, `Week ${w}`]), 'data-cp-week', week) : '' })}<p class="cp-spiega">Under each team, who gains playoff chances if they win, in percentage points.</p><div data-cp-gare></div></section>
        <section class="nh-cap" data-cp-cap="lega">${testa('Where all 32 teams stand', 'Every chance, and the seed each team is heading for.', { comandi: pillole([['conference', 'Conference'], ['division', 'Division']], 'data-cp-vista', vista) })}<div class="cp-leghe" data-cp-lega></div>
            <p class="pm-note cp-legenda"><i class="is-uno"></i>First seed and bye <i class="is-div"></i>Division winner <i class="is-wc"></i>Wild card. The bigger the dot, the more likely the seed. Pick a team to see its guide below.</p></section>
        <section class="nh-cap" data-cp-cap="guida">${testa('Rooting guide', 'What one team needs from everybody else.', { comandi: `<div class="cp-comandi">${tendina(io)}</div>` })}<div data-cp-guida></div></section>
        ${notaCorsa}<div data-cp-barra></div></div>`;
    const q = (s) => section.querySelector(s), corpo = q('.na-pagina'), select = q('select');
    const segna = (attr, v) => section.querySelectorAll(`[${attr}]`).forEach(b => { const si = b.getAttribute(attr) === String(v); b.classList.toggle('active', si); b.setAttribute('aria-pressed', si); });
    const apri = (a) => { io = a; ultima = a; select.value = a; rivesti(); };
    const dati = { D }, rifai = tieniInPari(corpo, dati, (R, R0) => {
        const D = dati.D; q('[data-cp-hero]').innerHTML = apertaHTML(D, R0);
        q('[data-cp-gare]').innerHTML = giornataHTML(D, R, R0, scelte, week);
        q('[data-cp-lega]').innerHTML = legaHTML(D, R, R0, scelte, vista, io);
        q('[data-cp-guida]').innerHTML = guidaHTML(D, R, R0, scelte, io);
        q('[data-cp-barra]').innerHTML = barraHTML(D, scelte);
    }, () => io, (b) => {
        const d = b.dataset;
        if (d.cpWeek) { week = +d.cpWeek; segna('data-cp-week', week); return true; }
        if (d.cpVista) { vista = d.cpVista; segna('data-cp-vista', vista); return true; }
        if (d.cpSquadra) { apri(d.cpSquadra); q('[data-cp-cap="guida"]').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return true; }
        return false;
    });
    const rivesti = vestiTendine(corpo);
    select.addEventListener('change', () => { io = select.value; ultima = io; rifai(); });
    bindTooltipRicco(section);
    await rifai();
}
