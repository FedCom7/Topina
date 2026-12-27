/**
 * Lo scheletro del Live: la pagina com'e' fatta, prima che arrivino i dati.
 *
 * Non e' un disegno a parte: e' la visione scelta nelle impostazioni (campo,
 * lame, campo dipinto) montata su una sfida coi posti vuoti, con le barre `.sk`
 * al posto di nomi e numeri. Stesse misure, quindi quando arrivano i dati la
 * pagina vera gli sta sotto pari pari e lo scheletro sfuma (`svanisci`).
 *
 * Tabellone, colori e squadra guardata sono quelli dell'ultima visita, finche'
 * vale la stessa giornata (`ricordaSfida`); senza, i due lati restano grigi.
 *
 * Lo stampa index.html quando si apre sul Live, e sections/live.js arrivandoci
 * dal menu. Non e' un `.loading-state`: il sipario aspetterebbe se stesso.
 */
import { colori, duoHTML, aggiornaDuo, fermo } from './live-scena.js?v=3';
import { vistaLive } from '../utils/preferenze.js?v=2';
import { nota, annota } from '../utils/partite-ora.js?v=1';
import { apriDaNero } from './skeleton.js?v=12';

const CLASSE = { campo: 'lv--campo', lame: 'lv--lame', zone: 'lv--sez' };
const VISIONI = { lame: () => import('./live-lame.js?v=6'), zone: () => import('./live-sezioni.js?v=3') };
const VUOTO = { nome: '–', corto: '–', breve: '–', pos: '', nfl: '', f: 'vuoto', pts: 0, proj: null, testo: '', dove: '', avv: '', inj: '', foto: 'images/fallback-player.svg', attr: '', dati: {} };

const CSS = `
.lv-skel { pointer-events: none; user-select: none; }
.lv-skel .sk { background-color: color-mix(in srgb, var(--tx) 20%, transparent); background-image: linear-gradient(105deg, transparent 38%, color-mix(in srgb, var(--tx) 20%, transparent) 50%, transparent 62%); -webkit-text-stroke: 0; }
.lv-skel .live-header-kicker { border: 0; padding: 0; }
.lv-skel .live-refresh-btn { visibility: hidden; }
.lv-skel .tbl-sc .sk { width: 1.5em; height: .62em; border-radius: .16em; }
.lv-skel .slot-photo { animation: sk-respiro 1.9s ease-in-out infinite; }
.lv-skel .slot-photo img { opacity: .3; }
.lv-skel .live-row--line .oline-x { opacity: .45; }
.lv-skel .lampo::before { animation: none; }
.lv-skel .sk-riquadro { display: block; width: 100%; height: 300px; border-radius: 18px; opacity: .5; }
.lv-skel.is-via { position: absolute; z-index: 40; top: 0; left: 0; }
/* il tabellone cambia di netto: sfumando, i nomi si vedrebbero doppi */
.lv-skel.is-via > :is(.tbl, .live-header) { visibility: hidden; }
@media (prefers-reduced-motion: reduce) { .lv-skel .slot-photo { animation: none; } }
`;

const bar = (w) => `<span class="sk" style="width:${w}em"></span>`;

/** Il campo coi nove posti (le classi di `fieldHTML` in sections/live.js). */
function campo(s, panca) {
    const posto = (cls = '') => `<div class="formation-slot live-slot${cls}"><span class="slot-photo"><img src="images/fallback-player.svg" alt=""></span><span class="slot-name">${bar(4.6)}</span><span class="slot-pts">${bar(1.9)}</span></div>`;
    const riga = (n) => posto().repeat(n), linea = '<div class="formation-slot oline-x">✕</div>'.repeat(5);
    return `<div class="live-field-slider"><div class="matchup-field-horizontal live-field-solo" style="--tc-sel:var(--i${s.sel + 1})">
        <div class="numeri">${[10, 20, 30].map(n => `<i style="--n:${32.5 + n * 1.7}">${n}</i><i class="d" style="--n:${32.5 + n * 1.7}">${n}</i>`).join('')}</div>
        ${s.round ? `<span class="live-field-week">${s.round}</span>` : ''}
        <div class="field-overlay"><div class="live-formation-stack">
            <div class="live-row live-row--st">${riga(2)}</div>
            <div class="live-formation-bottom"><div class="live-row live-row--line">${riga(2)}${linea}${riga(2)}</div><div class="live-row live-row--backfield">${riga(3)}</div></div>
        </div></div></div>
        <div class="live-bench"><span class="live-bench-label">Bench</span><div class="live-bench-row">${posto(' live-slot--bench').repeat(panca)}</div></div></div>`;
}

/** Nomi e numeri diventano barre. */
function barre(el) {
    el.querySelectorAll('.p, .tbl-sc').forEach(p => { p.innerHTML = bar(1.5); });
    el.querySelectorAll('.la-t b, .sz-t b').forEach(b => { b.innerHTML = bar(3.6); });
    el.querySelectorAll('.sz-t em, .la-t em').forEach(e => { e.innerHTML = bar(5); });
}

/** Lo stampa in `root` (se non c'e' gia' il Live, o lui). `vista`: per il banco, quale delle tre. */
export function scheletroLive(root, { vista = vistaLive() } = {}) {
    if (!root || root.querySelector('.lv')) return;
    if (!document.getElementById('lv-scheletro')) document.head.insertAdjacentHTML('beforeend', `<style id="lv-scheletro">${CSS}</style>`);
    const n = nota().sfida, v = n?.fino > Date.now() ? n : null;
    const lato = (i) => ({ key: v?.lati[i].key || '', nome: v?.lati[i].nome || '', tit: Array(9).fill(VUOTO), pan: [], tot: 0, proj: null, mancano: 0, ora: 0 });
    const s = { lati: [lato(0), lato(1)], prob: null, via: false, finita: false, quando: '', sel: v?.sel || 0, round: v?.round || '' };
    root.innerHTML = `<div class="lv ${CLASSE[vista]} lv-skel" data-vede="${s.sel}" style="${colori(s)}" role="status" aria-label="Loading live matchups">
        <div class="live-header"><span class="live-header-kicker">${bar(5)}</span><div class="live-header-right"><button class="live-refresh-btn" type="button" tabindex="-1">↻</button><div class="sq"><button type="button" tabindex="-1">${bar(7)}</button></div></div></div>
        ${duoHTML(s)}
        <div class="palco"><div class="vista"></div></div>
        <section class="sotto"><div class="race"><h2>Score race</h2><span class="sk sk-riquadro"></span></div><div><h2>Latest plays</h2><span class="sk sk-riquadro"></span></div></section>
    </div>`;
    const el = root.firstElementChild, box = el.querySelector('.vista');
    el.style.setProperty('--vw', `${document.documentElement.clientWidth}px`);
    aggiornaDuo(el.querySelector('.tbl'), s);
    el.querySelector('.tbl-ctr').textContent = '';
    if (!VISIONI[vista]) {
        box.classList.add('campo-n', 'live-stage', 'no-entrance');
        box.innerHTML = campo(s, v?.panca || 6);
        barre(el);
        apriDaNero();
        return;
    }
    barre(el);
    VISIONI[vista]().then(({ monta }) => {
        if (!el.isConnected) return;
        const m = monta({ box, s, vai() { }, idrata() { } });
        m.aggiorna(s);
        m.misura();
        if (!s.lati[0].key) box.querySelector('.lm-fr, .sz-fr')?.remove();     // avversaria ancora ignota
        barre(el);
    }).catch(e => console.warn('[live] scheletro senza visione:', e.message)).finally(apriDaNero);
}

/** Il Live vero e' gia' in `root`: lo scheletro gli torna sopra e sfuma. */
export function svanisci(root, el) {
    if (fermo() || !root.getClientRects().length) return;
    root.style.position = 'relative';
    el.classList.add('is-via');
    el.setAttribute('aria-hidden', 'true');
    root.append(el);
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
}

/** La sfida a schermo, per il prossimo scheletro: vale fino al martedi' mattina, quando la giornata cambia. */
export function ricordaSfida(s) {
    const d = new Date();
    d.setUTCHours(6, 0, 0, 0);
    while (d.getUTCDay() !== 2 || d <= Date.now()) d.setUTCDate(d.getUTCDate() + 1);
    annota({ sfida: { fino: +d, lati: s.lati.map(l => ({ key: l.key, nome: l.nome })), sel: s.sel, round: s.round, panca: s.lati[s.sel].pan.length } });
}
