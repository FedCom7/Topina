/**
 * Le rivalita' NFL.
 *  - `initNflRivalries()`: la pagina #nfl-rivalries (la stanga con tutte le sciarpe) e
 *    #nfl-rivalries/{CHI-GB} (una rivalita': storia, curva, partite da ricordare);
 *  - `rivalitaSettimana(box, games)`: il capitolo sotto le partite dell'NFL Hub.
 */
import { RIVALITA, rivalita } from '../data/rivalita-nfl.js?v=1';
import { caricaSfide, sciarpaHTML, testataHTML, fraseSerie, curvaHTML, numeriHTML, momentiHTML, ultimeHTML, prossima, nomi, colori } from '../ui/rivalita-nfl.js?v=3';
import { optionSquadre } from '../ui/corsa-playoff.js?v=6';
import { testa } from '../ui/hub-nfl.js?v=6';
import { vestiTendine } from '../ui/dropdown-pick.js?v=3';
import { bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=635';

const stanga = (v, S, sotto) => `<div class="rv-stanga">${v.map(r => sciarpaHTML(r, S?.[r.id]?.g, sotto ? r.perche : '')).join('')}</div>`;
const IN_HUB = 4;

/** Nell'Hub: le rivalita' della settimana scelta, al massimo quattro; se non ce n'e', le piu' grandi. */
export async function rivalitaSettimana(box, games, vivo = () => true) {
    if (!box) return;
    const S = await caricaSfide();
    if (!vivo() || !box.isConnected) return;
    const oggi = RIVALITA.filter(r => (games || []).some(g => rivalita(g.home.abbr, g.away.abbr) === r)), n = oggi.length;
    const frase = !n ? 'No big rivalry this week. Start with the great ones.' : n === 1 ? 'One old grudge on this week’s schedule.' : `${n} old grudges on this week’s schedule.`;
    box.innerHTML = `<section class="nh-cap">${testa('Rivalries', frase, { comandi: `<a class="nh-vai" href="#nfl-rivalries">All ${RIVALITA.length} rivalries ›</a>` })}${stanga((n ? oggi : RIVALITA).slice(0, IN_HUB), S, true)}</section>`;
}

let giro = 0, squadra = '';

function elenco(section, S) {
    const disegna = () => {
        const v = squadra ? RIVALITA.filter(r => r.a === squadra || r.b === squadra) : RIVALITA;
        const gruppo = (k, titolo, frase) => `<section class="nh-cap">${testa(titolo, frase)}${stanga(v.filter(r => r.gruppo === k), S)}</section>`;
        section.querySelector('[data-rv]').innerHTML = squadra
            ? `<section class="nh-cap">${stanga(v, S, true)}</section>`
            : gruppo('classic', 'Start here', 'The ones every American fan knows.') + gruppo('division', 'Division rivals', 'They meet twice a year, every year.') + gruppo('cross', 'Across the league', 'They meet less often, and remember it longer.');
    };
    section.innerHTML = `<div class="section-inner rv-pagina"><header class="rv-apri"><div><a class="nh-vai" href="#players">‹ NFL Hub</a><h1 class="section-title">Rivalries</h1>
        <p>Who cannot stand whom in the NFL, and why. Each scarf hangs lower on the side that has won more games.</p></div>
        <label class="lc-field"><span>Team</span><select data-pick="rv-squadra"><option value="">All teams</option>${optionSquadre(squadra)}</select></label></header><div data-rv></div>
        <p class="pm-note">Regular season and playoffs, every game since the first. Results: nflverse from 1999, Wikipedia before. Updated every morning during the season.</p></div>`;
    disegna();
    section.querySelector('select').addEventListener('change', (e) => { squadra = e.target.value; disegna(); });
    vestiTendine(section);
}

function dettaglio(section, r, S) {
    const s = S?.[r.id], i = RIVALITA.indexOf(r), altra = (d) => RIVALITA[(i + d + RIVALITA.length) % RIVALITA.length], mq = matchMedia('(max-width: 700px)');
    const poi = s && prossima(r, s.n);
    section.innerHTML = `<div class="section-inner rv-pagina" style="${colori(r)}"><a class="nh-vai" href="#nfl-rivalries">‹ All rivalries</a>${testataHTML(r)}
        <header class="rv-capo"><h1>${esc(r.nome)}</h1><p class="rv-perche">${esc(r.perche)}</p></header>
        <div class="rv-storia"><p>${esc(r.storia)}</p>${s ? numeriHTML(r, s.g) : ''}</div>${poi ? `<p class="rv-poi">${esc(poi)}</p>` : ''}
        ${s ? `<section class="nh-cap">${testa(`${s.g.length} games since ${s.g[0][0]}`, fraseSerie(r, s.g))}<div data-rv-curva></div></section>` : ''}
        <section class="nh-cap">${testa('Games to know', r.momenti.length === 1 ? 'The one they still talk about.' : 'The ones they still talk about.')}${momentiHTML(r)}</section>
        ${s ? `<section class="nh-cap">${testa(`Last ${Math.min(10, s.g.length)} games`, 'The latest first.')}${ultimeHTML(r, s.g)}</section>` : ''}
        <nav class="rv-altre" aria-label="Other rivalries"><a href="#nfl-rivalries/${altra(-1).id}">‹ ${esc(nomi(altra(-1)))}</a><a href="#nfl-rivalries/${altra(1).id}">${esc(nomi(altra(1)))} ›</a></nav></div>`;
    const posto = section.querySelector('[data-rv-curva]');
    if (!posto) return;
    const curva = () => { if (!posto.isConnected) return mq.removeEventListener('change', curva); posto.innerHTML = curvaHTML(r, s.g, mq.matches); };
    curva();
    mq.addEventListener('change', curva);
}

export async function initNflRivalries() {
    const section = document.getElementById('nfl-rivalries');
    if (!section) return;
    const mio = ++giro;
    section.innerHTML = '<div class="section-inner"><div class="loading-state"><div class="spinner"></div></div></div>';
    const S = await caricaSfide();
    if (mio !== giro) return;
    const r = rivalita(...(location.hash.split('/')[1] || '').toUpperCase().split('-'));
    if (r) dettaglio(section, r, S); else elenco(section, S);
    bindTooltipRicco(section);
}
