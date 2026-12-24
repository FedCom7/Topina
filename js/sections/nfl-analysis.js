/**
 * Analysis (#nfl-analysis/{anno?}): la situazione della NFL, squadra per squadra.
 * Si entra dal riquadro sotto Tactics nell'NFL Hub. Qui il montaggio; i conti in
 * data/nfl-analysis.js, i disegni in ui/analisi-nfl.js.
 */
import { analizza } from '../data/nfl-analysis.js?v=1';
import { heroHTML, indiceHTML, fasceHTML, squadraHTML, schedaHTML, mappaHTML, formaHTML, fortunaHTML, pronosticiHTML, calendarioHTML, contaHTML, assentiHTML } from '../ui/analisi-nfl.js?v=1';
import { fiduciaHTML, divisioniHTML, stagioneHTML, annoHTML, yardeHTML } from '../ui/analisi-grafici.js?v=1';
import { vestiTendine } from '../ui/dropdown-pick.js?v=3';
import { testa } from '../ui/hub-nfl.js?v=2';
import { confrontoLibero } from './players-search.js?v=1029';
import { currentNflSeason, infortunatiOra } from '../data/nfl-team-extras.js?v=1008';
import { normName } from '../data/projections.js?v=729';

const PRIMO = 2019;
let giro = 0;

/** Chi gioca almeno meta' degli snap ed e' fuori adesso. Solo la stagione in corso. */
async function assenti(abbr, year) {
    const [d, fuori] = await Promise.all([
        fetch(`data/nfl/tactics/${year}/${abbr}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null), infortunatiOra(abbr).catch(() => []),
    ]);
    const t = d?.players?.snaps, c = (k) => t.cols.indexOf(k);
    if (!t) return [];
    const quota = new Map(t.rows.filter(r => r[c('games')] >= 3).map(r => [normName(r[0]), Math.max(r[c('offense_pct')], r[c('defense_pct')])]));
    return fuori.filter(p => /^(out|injured reserve|doubtful|physically unable|suspend)/i.test(p.status || '') && quota.get(normName(p.name)) >= .5)
        .map(p => ({ name: p.name, pos: p.pos || '', status: p.status, dove: (p.primaryInjury || '').toLowerCase() }));
}

export async function initNflAnalysis() {
    const section = document.getElementById('nfl-analysis');
    if (!section) return;
    const mio = ++giro, attuale = currentNflSeason();
    const chiesto = +(location.hash.split('/')[1] || 0);
    let year = chiesto >= PRIMO && chiesto <= attuale ? chiesto : attuale;
    section.innerHTML = '<div class="section-inner"><div class="loading-state"><div class="spinner"></div></div></div>';

    let A = await analizza(year, year === attuale).catch((e) => { console.error('[analysis]', e); return null; });
    // a inizio stagione non c'e' abbastanza da dire: si apre l'ultima completa
    if (!A && !chiesto && year > PRIMO) A = await analizza(--year, false).catch(() => null);
    if (mio !== giro) return;
    if (!A) { section.innerHTML = `<div class="section-inner"><p class="pm-empty">There are not enough ${year} games to analyze yet. <a href="#nfl-analysis/${attuale - 1}">Open ${attuale - 1}</a></p></div>`; return; }

    const anni = Array.from({ length: attuale - PRIMO + 1 }, (_, i) => attuale - i);
    section.innerHTML = `${heroHTML(A, anni)}<div class="section-inner na-pagina">
        ${indiceHTML(A)}${fasceHTML(A)}${squadraHTML(A, A.squadre[0].abbr)}${mappaHTML(A)}${stagioneHTML(A)}${formaHTML(A)}${fiduciaHTML(A)}${fortunaHTML(A)}${divisioniHTML(A)}<div data-anno></div>${yardeHTML(A)}${pronosticiHTML(A)}${calendarioHTML(A)}${contaHTML(A)}
        <div data-confronto></div></div>`;

    const scheda = section.querySelector('.na-scheda'), scelta = section.querySelector('#na-squadra');
    const fuori = async (abbr) => {
        if (!A.resta) return;
        const html = assentiHTML(await assenti(abbr, A.year).catch(() => []));
        if (mio === giro && scelta.value === abbr) scheda.querySelector('[data-assenti]').innerHTML = html;
    };
    const apri = (abbr) => { scelta.value = abbr; rivesti(); scheda.innerHTML = schedaHTML(A, abbr); fuori(abbr); };
    const vai = (k) => {
        const el = section.querySelector(`[data-cap="${k}"]`);
        if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 40, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    fuori(scelta.value);
    const rivesti = vestiTendine(section);
    const indice = () => section.querySelectorAll('[data-vai]').forEach(b => { b.hidden = !section.querySelector(`[data-cap="${b.dataset.vai}"]`); });
    indice();
    scelta.addEventListener('change', () => apri(scelta.value));
    section.querySelector('#na-anno').addEventListener('change', (e) => { location.hash = `#nfl-analysis/${e.target.value}`; });
    section.querySelector('.na-pagina').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.vai) vai(b.dataset.vai);
        if (b.dataset.squadra) { apri(b.dataset.squadra); vai('squadra'); }
        if (b.dataset.ordina) {
            const t = b.closest('table'), i = +b.dataset.ordina, corpo = t.tBodies[0], th = b.closest('th'), su = th.getAttribute('aria-sort') !== 'ascending';
            t.querySelectorAll('th[aria-sort]').forEach(x => x.removeAttribute('aria-sort'));
            th.setAttribute('aria-sort', su ? 'ascending' : 'descending');
            [...corpo.rows].sort((x, y) => (su ? 1 : -1) * (x.cells[i].dataset.v - y.cells[i].dataset.v)).forEach(r => corpo.appendChild(r));
        }
    });

    // la stagione prima serve solo a un capitolo: arriva dopo, senza far aspettare la pagina
    if (A.year > PRIMO) analizza(A.year - 1, false).then(P => { const p = section.querySelector('[data-anno]'); if (mio === giro && p && P) { p.innerHTML = annoHTML(A, P); indice(); } }).catch(() => {});
    const c = await confrontoLibero(A.year).catch(() => null), posto = section.querySelector('[data-confronto]');
    if (mio !== giro || !posto) return;
    if (!c) return;
    posto.innerHTML = `<section class="nh-cap" data-cap="confronto">${testa('Compare any two stats', 'Put two numbers side by side and see where all 32 teams land.')}<div class="nh-grafico">${c.grafico}</div></section>
        <section class="nh-cap" data-cap="tabella">${testa('All 32 teams in numbers', 'Every main stat with its rank. Pick a column to sort.')}${c.tabella}
        <p class="pm-note">Regular season. Diff is points scored minus allowed per game. Defensive EPA is what a team allows, so lower is better. Green is top 10, red is bottom 10.</p></section>`;
    c.monta(posto);
    vestiTendine(posto);
    indice();
}
