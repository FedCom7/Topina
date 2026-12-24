/**
 * Pagina squadra NFL, linguetta Roster. Due viste, scelte a destra della riga coi numeri:
 *  - By unit: la griglia dei numeri di maglia per anni in lega, poi una tabella sola
 *    divisa per reparto e ordinabile. Niente foto in pagina.
 *  - Full list: la schermata di prima, divisa per lista (attivi, practice squad…).
 * Un clic su un numero o su un nome apre la finestra del giocatore (scheda-rosa.js).
 * CSS `.rs-*`.
 */
import { testa, nick } from './hub-nfl.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { apriScheda } from './scheda-rosa.js?v=2';

const REPARTI = [['Quarterbacks', ['QB']], ['Running backs', ['RB', 'FB']], ['Wide receivers', ['WR']], ['Tight ends', ['TE']], ['Offensive line', ['T', 'G', 'C', 'OL', 'LT', 'LG', 'RG', 'RT', 'OT', 'OG']],
    ['Defensive line', ['DE', 'DT', 'NT', 'DL', 'EDGE']], ['Linebackers', ['OLB', 'ILB', 'MLB', 'LB']], ['Secondary', ['CB', 'FS', 'SS', 'S', 'DB', 'SAF']], ['Specialists', ['K', 'PK', 'P', 'LS']]];
export const LISTE = { PS: 'Practice squad', IR: 'Injured reserve', PUP: 'PUP list', NFI: 'Non-football injury', SUSP: 'Suspended', COV: 'COVID list', DNR: 'Did not report', RES: 'Reserve', EXE: 'Exempt', INA: 'Inactive', RET: 'Retired', CUT: 'Released' };
const reparto = (p) => { const i = [p.depthPosition, p.pos].map(x => REPARTI.findIndex(r => r[1].includes(x))).find(x => x >= 0); return i ?? REPARTI.length - 1; };

export const annata = (p, year) => (p.rookieYear ? Math.max(0, year - p.rookieYear) : p.yearsExp);
export const soldi = (v) => (v == null ? '–' : v >= 1e6 ? `$${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M` : `$${Math.round(v / 1e3)}k`);
export const altezza = (h) => { const v = parseFloat(h); return v ? `${Math.floor(v / 12)}′${Math.round(v % 12)}″` : null; };
export const scelta = (p) => (p.draftNumber ? `No. ${p.draftNumber}${p.draftClub ? `, ${p.draftClub}` : ''}` : p.draftClub ? p.draftClub : 'Undrafted');

let vista = 'unit', ordine = { k: 'snap', giu: true };

const COLONNE = [['eta', 'Age', 'rs-l'], ['exp', 'Seasons', 'rs-m'], ['mole', 'Size', 'rs-l rs-t'], ['college', 'College', 'rs-l rs-t'], ['draft', 'Draft', 'rs-l'], ['paga', 'Salary', ''], ['snap', 'Snaps', '']];
const peso = (l) => (!l || l === 'ACT' ? 0 : l === 'PS' ? 2 : 1);

/* La griglia: ogni maglia nella colonna dei suoi anni in lega; piena se gioca almeno meta' degli snap */
const FASCE = [['Rookie', 0, 0], ['2nd', 1, 1], ['3rd', 2, 2], ['4th', 3, 3], ['5th', 4, 4], ['6–7', 5, 6], ['8–10', 7, 9], ['11+', 10, 99]];
function griglia(P, year) {
    const attivi = P.filter(p => peso(p.list) === 0 && annata(p, year) != null);
    if (attivi.length < 30) return '';
    return `<div class="rs-griglia" role="group" aria-label="Active roster by seasons in the league">
        <p aria-hidden="true"><span></span>${FASCE.map(f => `<span>${f[0]}</span>`).join('')}</p>
        ${REPARTI.map(([nome], i) => { const R = attivi.filter(p => reparto(p) === i); return !R.length ? '' : `<div><b>${nome}</b>${FASCE.map(([, da, a]) => `<span>${R.filter(p => { const e = annata(p, year); return e >= da && e <= a; }).sort((x, y) => (y.snapPct || 0) - (x.snapPct || 0)).map(p => `<button type="button" data-chi="${p.i}" class="${p.snapPct >= 50 ? 'is-titolare' : ''}" title="${esc(p.name)}" aria-label="${esc(`${p.name}, ${nome}`)}">${p.jersey ?? '–'}</button>`).join('')}</span>`).join('')}</div>`; }).join('')}
        </div><p class="pm-note rs-legenda"><i class="is-titolare"></i> plays at least half of the snaps <i></i> plays less. Columns are seasons in the league, this one included.</p>`;
}

function perReparto(P, year, corrente) {
    const valore = { eta: p => p.age, exp: p => annata(p, year), mole: p => p.weight, college: p => p.college, draft: p => p.draftNumber ?? 999, paga: p => p.salary, snap: p => p.snapPct, nome: p => p.name.split(' ').slice(1).join(' ') || p.name }[ordine.k];
    const segno = ordine.giu ? -1 : 1, conf = (a, b) => { const x = valore(a), y = valore(b); return (x == null) - (y == null) || (typeof x === 'string' ? x.localeCompare(y) : x - y) * segno || 0; };
    // eta' e stipendio arrivano dalla rosa ESPN di oggi: sulle stagioni passate sarebbero sbagliati
    const col = COLONNE.filter(([k]) => corrente ? P.some(p => valoreDi(p, k, year) != null) : !['eta', 'paga'].includes(k));
    const testaCol = ([k, l, c]) => `<th class="${c}" aria-sort="${ordine.k === k ? (ordine.giu ? 'descending' : 'ascending') : 'none'}"><button type="button" data-per="${k}">${l}</button></th>`;
    const cella = (p, k) => { const e = annata(p, year); return k === 'snap' ? (p.snapPct == null ? '–' : `<i class="rs-torta" style="--q:${p.snapPct}%"></i>${Math.round(p.snapPct)}%`) : k === 'eta' ? p.age ?? '–' : k === 'exp' ? (e == null ? '–' : e === 0 ? 'Rookie' : e + 1) : k === 'mole' ? [altezza(p.height), p.weight && `${p.weight} lb`].filter(Boolean).join(', ') || '–' : k === 'college' ? esc((p.college || '–').split(';')[0]) : k === 'draft' ? esc(scelta(p)) : soldi(p.salary); };
    return `<table class="rs-tabella">${REPARTI.map(([nome], i) => {
        const R = P.filter(p => p.list !== 'CUT' && reparto(p) === i).sort((a, b) => (ordine.k === 'snap' && peso(a.list) - peso(b.list)) || conf(a, b) || (b.snapPct || 0) - (a.snapPct || 0));
        return !R.length ? '' : `<tbody><tr class="rs-reparto"><th colspan="2" scope="rowgroup">${nome}<small>${R.length}</small></th>${col.map(testaCol).join('')}</tr>
            ${R.map(p => `<tr class="${peso(p.list) ? 'is-fuori' : ''}"><td class="rs-maglia">${p.jersey ?? '–'}</td><th scope="row"><button type="button" data-chi="${p.i}">${esc(p.name)}</button><small>${esc([p.depthPosition || p.pos, LISTE[p.list]].filter(Boolean).join(', '))}</small></th>${col.map(([k, , c]) => `<td class="${c}">${cella(p, k)}</td>`).join('')}</tr>`).join('')}</tbody>`; }).join('')}</table>`;
}
const valoreDi = (p, k, year) => ({ eta: p.age, exp: annata(p, year), mole: p.weight, college: p.college, draft: p.rookieYear, paga: p.salary, snap: p.snapPct })[k];

/** La frase: quanti attivi, quanti debuttanti, quanto e' giovane chi gioca. */
function frase(P, year, n) {
    const A = P.filter(p => peso(p.list) === 0 && p.list !== 'CUT'), deb = A.filter(p => annata(p, year) === 0).length, tit = A.filter(p => p.snapPct >= 50 && annata(p, year) != null), giovani = tit.filter(p => annata(p, year) <= 3).length;
    if (tit.length < 12) return `${A.length} players, ${deb} of them rookies.`;
    return `${giovani} of the ${tit.length} ${n} who play most are in their first four seasons.`;
}

/**
 * Disegna la linguetta. `ctx`: abbr, year, teamRoster, depth, lista (l'HTML della
 * vista di prima), corrente (la stagione e' quella in corso), gruppiInfortuni.
 */
export function disegnaRosa(box, ctx) {
    if (!box) return;
    const P = (ctx.teamRoster?.players || []).map((p, i) => ({ ...p, i })), n = nick(canonAbbr(ctx.abbr));
    box._rosa = { ctx, P };
    if (!P.length) { box.innerHTML = ''; return; }
    const pagina = () => {
        const { ctx, P } = box._rosa, attivi = P.filter(p => peso(p.list) === 0).length, ps = P.filter(p => p.list === 'PS').length, ris = P.filter(p => peso(p.list) === 1 && p.list !== 'CUT').length, via = P.filter(p => p.list === 'CUT').length;
        // la stessa riga nelle due viste, cosi' il selettore non si sposta
        const riga = `<div class="rs-riga"><dl class="st-numeri">${[[attivi, P.some(p => p.list) ? 'Active roster' : 'Players in the season'], [ps, 'Practice squad'], [ris, 'Reserve lists']].filter(x => x[0]).map(([v, t]) => `<div><dd>${v}</dd><dt>${t}</dt></div>`).join('')}</dl>
            <div class="an-avg-toggle rs-viste" role="group" aria-label="Roster view">${[['unit', 'By unit'], ['list', 'Full list']].map(([k, l]) => `<button type="button" class="an-avg-pill${k === vista ? ' active' : ''}" data-vista="${k}" aria-pressed="${k === vista}">${l}</button>`).join('')}</div></div>`;
        box.innerHTML = vista === 'list' ? ctx.lista.replace('</header>', `</header>${riga}`) : `<section class="pm-block pp-block nh-cap rs-pagina">${testa('Roster', frase(P, ctx.year, n))}${riga}
            ${griglia(P, ctx.year)}<div data-tabella>${perReparto(P, ctx.year, ctx.corrente)}</div>
            <p class="pm-note">Tap a name for the player’s card.${via ? ` ${via} released players are only in the full list.` : ''}</p></section>`;
    };
    pagina();
    if (box.dataset.rosa) return;
    box.dataset.rosa = '1';
    box.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const { ctx, P } = box._rosa;
        if (b.dataset.vista) { vista = b.dataset.vista; pagina(); box.querySelector(`[data-vista="${vista}"]`)?.focus({ preventScroll: true }); }
        if (b.dataset.per) {
            const k = b.dataset.per, i = [...box.querySelectorAll(`[data-per="${k}"]`)].indexOf(b), prima = b.getBoundingClientRect().top;
            ordine = { k, giu: ordine.k === k ? !ordine.giu : !['college', 'draft', 'nome'].includes(k) };
            box.querySelector('[data-tabella]').innerHTML = perReparto(P, ctx.year, ctx.corrente);
            const q = box.querySelectorAll(`[data-per="${k}"]`)[i]; q?.focus({ preventScroll: true });
            if (q) scrollBy(0, q.getBoundingClientRect().top - prima);
        }
        if (b.dataset.chi) apriScheda(P[+b.dataset.chi], ctx);
    });
}
