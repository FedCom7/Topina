/**
 * Standings: due pagine dal sotto-menu, una stagione alla volta.
 *   #standings → Regular Season (js/ui/classifica.js: la corsa sul campo e le card)
 *   #playoffs  → Playoff Picture (js/ui/strada-sb.js: semifinali e Super Bowl)
 * Qui ci sono solo dati, selettore dell'anno e quando disegnare.
 */
import { fetchFantasyData, CURRENT_SEASON, SEASONS_DESC } from '../data.js?v=600';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { montaClassifica } from '../ui/classifica.js?v=21';
import { montaStrada } from '../ui/strada-sb.js?v=28';

/* L'anno scelto vale per TUTTE E DUE le pagine: classifica e playoff sono lo
   stesso anno guardato da due lati. */
let annoScelto = String(CURRENT_SEASON);

const PAGINE = {
    standings: { box: 'standings-table-wrap', barra: 'st-year-selector', monta: montaClassifica, nome: 'Standings' },
    playoffs: { box: 'playoffs-wrap', barra: 'po-year-selector', monta: montaStrada, nome: 'Playoff Picture' },
};
const aperta = () => location.hash.replace('#', '').split('/')[0];

/* Da sola la scena parte una volta per giornata chiusa e dispositivo, solo
   sulla stagione in corso; dopo c'e' il tasto. Stato di chi guarda, non cache. */
const VISTA = 'topina-corsa-v1';
function daVedere(id, data, anno) {
    if (anno !== String(CURRENT_SEASON)) return false;
    try {
        const giocate = Object.values(data.weeks || {}).filter(w => (w.matchups || []).some(m => parseFloat(m?.team1?.score) > 0)).length;
        const viste = JSON.parse(localStorage.getItem(VISTA) || '{}'), segno = `${anno}-${giocate}`;
        if (viste[id] === segno) return false;
        localStorage.setItem(VISTA, JSON.stringify({ ...viste, [id]: segno }));
        return true;
    } catch { return false; }
}

function montaSelettore(id) {
    const el = document.getElementById(PAGINE[id].barra);
    if (!el) return;
    el.style.display = '';
    const i = SEASONS_DESC.findIndex(y => String(y) === annoScelto);
    // la chiave 'year' colora di rosso la capsula, come nelle altre pagine
    el.innerHTML = pickDropdownHTML('year', SEASONS_DESC.map(y => ({ value: String(y), label: String(y) })), i < 0 ? 0 : i);
    bindPickDropdown(el, (_id, valore) => {
        if (String(valore) === annoScelto) return;
        annoScelto = String(valore);
        disegna(id);
    });
}

/** Disegna una pagina. Quella nascosta si rifa' quando ci si torna: le scene si
 *  misurano a schermo e da nascoste verrebbero larghe zero. */
async function disegna(id) {
    const P = PAGINE[id], box = document.getElementById(P.box), anno = annoScelto;
    if (!box) return;
    P.ferma?.(); P.ferma = null; P.anno = anno;
    montaSelettore(id);
    box.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading ${P.nome}...</p></div>`;
    const data = await fetchFantasyData(anno).catch(() => null);
    if (P.anno !== anno || anno !== annoScelto) return;
    if (!data) { P.anno = null; box.innerHTML = '<div class="empty-state"><p class="empty-state-text">Data not available</p></div>'; return; }
    if (aperta() !== id) { P.anno = null; return; }
    P.ferma = P.monta(box, data, anno, { barra: document.getElementById(P.barra), auto: daVedere(id, data, anno) });
}

const apri = (id) => { if (PAGINE[id].anno !== annoScelto) return disegna(id); };
addEventListener('hashchange', () => {
    const ora = aperta();
    for (const id in PAGINE) {
        if (id === ora) { if (PAGINE[id].usata) apri(id); } else PAGINE[id].ferma?.();
    }
});

export function initStandings() { PAGINE.standings.usata = true; return apri('standings'); }
export function initPlayoffs() { PAGINE.playoffs.usata = true; return apri('playoffs'); }
