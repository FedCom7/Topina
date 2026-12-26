/**
 * La corsa ai playoff NFL, dal giorno dopo il Ringraziamento all'ultima di regular season.
 *  - `montaGuida(box)`: il capitolo "Rooting guide" dell'NFL Hub, una squadra alla volta;
 *  - `initNflPlayoffs()`: la pagina #nfl-playoffs/{sigla?}, tutta la lega e che cosa sposta ogni partita.
 * Conti in data/scenari-nfl.js, disegni in ui/corsa-playoff.js.
 */
import { caricaCorsa, giocaCorsa } from '../data/scenari-nfl.js?v=1';
import { guidaHTML, notaCorsa, barraHTML, giornataHTML, legaHTML, apertaHTML, optionSquadre } from '../ui/corsa-playoff.js?v=1';
import { testa } from '../ui/hub-nfl.js?v=3';
import { vestiTendine } from '../ui/dropdown-pick.js?v=3';
import { bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { cacheGet, cacheSet } from '../utils/storage.js?v=22';

const RUOTA = '<div class="loading-state"><div class="spinner"></div></div>', CHIAVE = 'nfl-corsa-squadra';
/** I vincitori scelti valgono sia nell'Hub sia nella pagina, finche' il sito resta aperto. */
const scelte = new Map();
let base = null, perChi = null;   // la corsa senza scelte, e i dati per cui e' stata fatta

async function corsaBase(D) {
    if (perChi !== D) { perChi = D; base = giocaCorsa(D); for (const id of [...scelte.keys()]) if (!D.aperte.some(g => g.id === id)) scelte.delete(id); }
    return base;
}
const conScelte = async (D, vivo) => (scelte.size ? giocaCorsa(D, scelte, vivo) : corsaBase(D));

/** L'ultima squadra guardata; la prima volta quella piu' in bilico. */
function squadraIniziale(R) {
    const s = cacheGet(CHIAVE, Infinity);
    return NFL_TEAMS[s] ? s : Object.keys(R.sq).sort((x, y) => Math.abs(R.sq[x].playoff - 50) - Math.abs(R.sq[y].playoff - 50))[0];
}
const cambia = (b) => { const { cpGara: id, cpChi: chi } = b.dataset; if (scelte.get(id) === chi) scelte.delete(id); else scelte.set(id, chi); };

/**
 * Tiene in pari una zona della pagina: `disegna(R, R0)` riscrive l'HTML, i clic su un vincitore rifanno i conti.
 * Il pulsante toccato resta sotto il dito (e col fuoco), i dettagli aperti restano aperti.
 */
function tieniInPari(box, D, disegna, clic = () => false) {
    let giro = 0, toccato = null;
    const trova = ({ zona, sel }) => box.querySelector(`${zona} ${sel}`);
    const rifai = async () => {
        const mio = ++giro, vivo = () => mio === giro && box.isConnected;
        box.setAttribute('aria-busy', 'true');
        const R0 = await corsaBase(D), R = await conScelte(D, vivo);
        if (!R || !vivo()) return;
        const era = toccato && trova(toccato)?.getBoundingClientRect().top, aperto = !!box.querySelector('.cp-dopo')?.open;
        disegna(R, R0);
        const d = box.querySelector('.cp-dopo'); if (d) d.open = aperto;
        const b = toccato && trova(toccato); toccato = null;
        if (b) { b.focus({ preventScroll: true }); if (era != null) scrollBy({ top: b.getBoundingClientRect().top - era, behavior: 'instant' }); }
        box.removeAttribute('aria-busy');
    };
    box.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.cpGara) {
            toccato = { zona: b.closest('[data-cp-gare]') ? '[data-cp-gare]' : '[data-cp-guida]', sel: `[data-cp-gara="${CSS.escape(b.dataset.cpGara)}"][data-cp-chi="${b.dataset.cpChi}"]` };
            cambia(b); rifai();
        }
        else if (b.hasAttribute('data-cp-azzera')) { scelte.clear(); rifai(); }
        else if (clic(b)) rifai();
    };
    // telefono girato: il disegno delle correnti cambia proporzioni
    const mq = matchMedia('(max-width: 600px)'), gira = () => (box.isConnected ? rifai() : mq.removeEventListener('change', gira));
    mq.addEventListener('change', gira);
    return rifai;
}

const tendina = (io) => `<label class="lc-field"><span>Team</span><select data-pick="cp-squadra">${optionSquadre(io)}</select></label>`;

/** Il capitolo dell'NFL Hub. Fuori periodo il posto resta vuoto. */
export async function montaGuida(box, vivo = () => true) {
    if (!box) return;
    box.innerHTML = '';
    const D = await caricaCorsa(); if (!D || !vivo()) return;
    const R0 = await corsaBase(D); if (!R0 || !vivo() || !box.isConnected) return;
    let io = squadraIniziale(R0);
    box.innerHTML = `<section class="nh-cap cp">${testa('Rooting guide', 'Who to cheer for this week.', { comandi: `<div class="cp-comandi">${tendina(io)}<a class="nh-vai" href="#nfl-playoffs">The whole league ›</a></div>` })}<div data-cp-guida>${RUOTA}</div><div data-cp-barra></div>${notaCorsa}</section>`;
    const guida = box.querySelector('[data-cp-guida]'), barra = box.querySelector('[data-cp-barra]');
    const rifai = tieniInPari(box, D, (R, R0) => { guida.innerHTML = guidaHTML(D, R, R0, scelte, io); barra.innerHTML = barraHTML(D, scelte); });
    box.querySelector('select').addEventListener('change', (e) => { io = e.target.value; cacheSet(CHIAVE, io); rifai(); });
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
    let io = NFL_TEAMS[chiesta] ? chiesta : squadraIniziale(R0), vista = 'conference', week = D.week;
    const settimane = [...new Set(D.aperte.map(g => g.week))].sort((a, b) => a - b);
    const pillole = (v, attr, su) => `<div class="an-avg-toggle" role="group">${v.map(([k, l]) => `<button type="button" class="an-avg-pill${k === su ? ' active' : ''}" ${attr}="${k}" aria-pressed="${k === su}">${l}</button>`).join('')}</div>`;
    section.innerHTML = `${apertaHTML(D, R0)}<div class="section-inner na-pagina cp">
        <section class="nh-cap">${testa('Game by game', 'Pick a winner and watch the race move.', { comandi: settimane.length > 1 ? pillole(settimane.map(w => [w, `Week ${w}`]), 'data-cp-week', week) : '' })}<p class="cp-spiega">Under each team, who gains playoff chances if they win, in percentage points.</p><div data-cp-gare></div></section>
        <section class="nh-cap" data-cp-cap="lega">${testa('Where all 32 teams stand', 'Every chance, and the seed each team is heading for.', { comandi: pillole([['conference', 'Conference'], ['division', 'Division']], 'data-cp-vista', vista) })}<div class="cp-leghe" data-cp-lega></div>
            <p class="pm-note cp-legenda"><i class="is-uno"></i>First seed and bye <i class="is-div"></i>Division winner <i class="is-wc"></i>Wild card. The bigger the dot, the more likely the seed. Pick a team to see its guide below.</p></section>
        <section class="nh-cap" data-cp-cap="guida">${testa('Rooting guide', 'What one team needs from everybody else.', { comandi: `<div class="cp-comandi">${tendina(io)}</div>` })}<div data-cp-guida></div></section>
        ${notaCorsa}<div data-cp-barra></div></div>`;
    const q = (s) => section.querySelector(s), corpo = q('.na-pagina'), select = q('select');
    const segna = (attr, v) => section.querySelectorAll(`[${attr}]`).forEach(b => { const si = b.getAttribute(attr) === String(v); b.classList.toggle('active', si); b.setAttribute('aria-pressed', si); });
    const apri = (a) => { io = a; cacheSet(CHIAVE, a); select.value = a; rivesti(); };
    const rifai = tieniInPari(corpo, D, (R, R0) => {
        q('[data-cp-gare]').innerHTML = giornataHTML(D, R, R0, scelte, week);
        q('[data-cp-lega]').innerHTML = legaHTML(D, R, R0, scelte, vista, io);
        q('[data-cp-guida]').innerHTML = guidaHTML(D, R, R0, scelte, io);
        q('[data-cp-barra]').innerHTML = barraHTML(D, scelte);
    }, (b) => {
        const d = b.dataset;
        if (d.cpWeek) { week = +d.cpWeek; segna('data-cp-week', week); return true; }
        if (d.cpVista) { vista = d.cpVista; segna('data-cp-vista', vista); return true; }
        if (d.cpSquadra) { apri(d.cpSquadra); q('[data-cp-cap="guida"]').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return true; }
        return false;
    });
    const rivesti = vestiTendine(corpo);
    select.addEventListener('change', () => { io = select.value; cacheSet(CHIAVE, io); rifai(); });
    bindTooltipRicco(section);
    await rifai();
}
