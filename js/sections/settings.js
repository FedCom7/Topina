/**
 * Settings (#settings): si apre dall'ingranaggio della barra. Tre scelte, tenute su questo dispositivo
 * (utils/preferenze.js): la squadra del cuore, come si vede il Live, il tema.
 * Le visioni del Live si scelgono da uno schizzo su carta da progetto: il Live poi scarica solo quella.
 */
import { TEAMS } from './team.js?v=963';
import { squadraPreferita, impostaSquadraPreferita, vistaLive, impostaVistaLive, impostaTema } from '../utils/preferenze.js?v=2';

/* ── Gli schizzi: foglio 320x200 del colore della pagina, sempre gli stessi pezzi ── */
const testa = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - r * .42} ${y + r * .72}c0-${r * .5} ${r * .84}-${r * .5} ${r * .84} 0" class="f"/><circle cx="${x}" cy="${y - r * .18}" r="${r * .36}" class="f"/><path d="M${x - r * .8} ${y + r + 5}h${r * 1.6}" class="t"/>`;
const punteggio = '<path d="M20 14H300V38H20ZM168 14 152 38"/><path d="M34 26h34M252 26h34" class="t"/>';
const quota = (d, testo, x, y) => `<path d="${d}" class="q"/><text x="${x}" y="${y}">${testo}</text>`;

const FASCE = [40, 88, 136, 184, 232, 280];
const SCHIZZI = {
    campo: `${punteggio}<path d="M20 48H300V178H20Z"/><path d="M20 70H300M20 97H300M20 124H300M20 151H300" class="f"/>
        ${[[118, 58, 7], [202, 58, 7], [48, 106], [96, 106], [224, 106], [272, 106], [112, 146], [160, 146], [208, 146]].map(a => testa(...a)).join('')}
        <path d="M137 103l6 6m0-6-6 6M157 103l6 6m0-6-6 6M177 103l6 6m0-6-6 6" class="t"/>${quota('M20 188H300M20 184v8M300 184v8', 'one team on the field', 160, 197)}`,
    lame: `${punteggio}${Array.from({ length: 9 }, (_, i) => { const x = 14 + i * 32.4; return `<path d="M${x + 8} 46h${28}L${x + 28} 178h-28Z"/>${testa(x + 18, 98, 8)}<path d="M${x + 14} 64h8M${x + 8} 134h14M${x + 8} 144h14" class="t"/>`; }).join('')}
        ${quota('M22 188H298M22 184v8M298 184v8', 'nine starters, edge to edge', 160, 197)}`,
    zone: `${punteggio}<path d="M20 48H300V178H20Z"/><path d="${FASCE.map(x => `M${x} 48V178`).join('')}M40 116L88 108M88 108L136 113M184 113L232 108M232 108L280 116"/>
        ${[[64, 76], [64, 142], [112, 74], [112, 140], [160, 104, 15], [208, 74], [208, 140], [256, 76], [256, 142]].map(a => testa(...a)).join('')}
        <path d="M92 52l-14 14M106 52l-26 26M120 52l-40 0M190 52l38 38M204 52l24 24M218 52l10 10" class="f"/><path d="M30 98v30M290 98v30" class="t"/>${quota('M40 188H88M40 184v8M88 184v8', '20 yd', 104, 191)}`,
};
const VISTE = [
    ['campo', 'Field', 'One team in formation. Compare shows both, player by player.'],
    ['lame', 'Full-screen lineup', 'Nine starters from edge to edge. Swipe for the opponent.'],
    ['zone', 'Painted field', 'A zone for each starter, painted at kickoff.'],
];
const TEMI = [['dark', 'Dark'], ['light', 'Light']];

const opzione = (gruppo, valore, scelto, dentro, cls = '', stile = '') => `<button type="button" role="radio" class="imp-o ${cls}" data-g="${gruppo}" data-v="${valore}" aria-checked="${scelto}" tabindex="${scelto ? 0 : -1}"${stile ? ` style="${stile}"` : ''}>${dentro}</button>`;
const chiaro = () => document.documentElement.dataset.theme === 'light';

let fatto = false;
export function initSettings() {
    const root = document.getElementById('settings-root');
    if (!root || fatto) return;
    fatto = true;
    root.innerHTML = `
    <section class="imp"><h2 id="imp-sq">Your team</h2><p>The site opens on it, and wears its colour.</p>
        <div class="imp-sq" role="radiogroup" aria-labelledby="imp-sq">${Object.entries(TEAMS).map(([k, t]) => opzione('squadra', k, false, `<i style="--m:url('${new URL(`images/filigrana/${k}.webp`, document.baseURI).href}')"></i><img src="Team%20Logo/team_${k}.svg" alt=""><b>${t.name}</b>`, '', `--c:${t.color}`)).join('')}${opzione('squadra', '', false, '<b>No team</b>', 'imp-o--vuota')}</div></section>
    <section class="imp"><h2 id="imp-live">Live view</h2><p>Only the one you pick is loaded.</p>
        <div class="imp-live" role="radiogroup" aria-labelledby="imp-live">${VISTE.map(([k, n, d]) => opzione('vista', k, false, `<span class="imp-bp"><svg viewBox="0 0 320 204" aria-hidden="true">${SCHIZZI[k]}</svg></span><b>${n}</b><small>${d}</small>`, 'imp-o--bp')).join('')}</div></section>
    <section class="imp"><h2 id="imp-tema">Theme</h2>
        <div class="imp-tema" role="radiogroup" aria-labelledby="imp-tema">${TEMI.map(([k, n]) => opzione('tema', k, false, `<i class="imp-pag imp-pag--${k}"><u></u><u></u><u></u></i><b>${n}</b>`)).join('')}</div></section>`;

    const segna = () => {
        const ora = { squadra: squadraPreferita() || '', vista: vistaLive(), tema: chiaro() ? 'light' : 'dark' };
        root.querySelectorAll('.imp-o').forEach(b => { const si = ora[b.dataset.g] === b.dataset.v; b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1; });
    };
    const scegli = (b) => {
        const { g, v } = b.dataset;
        if (g === 'squadra') impostaSquadraPreferita(v || null);
        if (g === 'vista') impostaVistaLive(v);
        if (g === 'tema') impostaTema(v === 'light');
        segna();
    };
    root.addEventListener('click', (e) => { const b = e.target.closest('.imp-o'); if (b) scegli(b); });
    // le frecce si muovono dentro il gruppo, come in ogni scelta a una sola voce
    root.addEventListener('keydown', (e) => {
        const b = e.target.closest('.imp-o'), passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!b || !passo) return;
        e.preventDefault();
        const tutti = [...b.parentElement.children], n = tutti[(tutti.indexOf(b) + passo + tutti.length) % tutti.length];
        scegli(n); n.focus();
    });
    ['topina:squadra', 'topina:vista', 'topina:theme'].forEach(ev => window.addEventListener(ev, segna));
    segna();
}
