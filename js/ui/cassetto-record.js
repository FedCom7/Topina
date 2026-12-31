/**
 * Il cassetto dei record nel Game Center e nel Live (chiesto dall'utente, 2026-12-31): sta
 * fuori dallo schermo a sinistra e se ne vede solo la linguetta. Si tira verso destra, o si
 * tocca, e si apre sopra tutto. Prima era una riga sopra il campo: lo spostava in basso e,
 * sfogliando le partite, il campo saltava.
 *
 *   riempiCassetto('live', eventi, { coda, nota })   // la sezione, e i suoi record; vuoto = linguetta via
 *
 * Uno per sezione: quella che si aggiorna a pagina nascosta non tocca l'altro. Si vede solo
 * con la sua sezione aperta (CSS, `.gc-cassetto--{sezione}`).
 */
import { notiziaHTML, targaHTML, idrataNotizie } from './breaking.js?v=4';

const MOSSO = 6;           // px: sotto e' un tocco, sopra e' un trascinamento
const SCATTO = 0.35;       // px/ms: oltre decide la direzione del dito, non dove si e' fermato

const cassetti = new Map();

function monta(sezione) {
    const el = document.createElement('aside');
    el.className = `gc-cassetto gc-cassetto--${sezione}`;
    el.setAttribute('aria-label', 'League records');
    el.innerHTML = `
        <div class="gc-cassetto-pan" id="cassetto-${sezione}"></div>
        <button type="button" class="gc-cassetto-ling" aria-controls="cassetto-${sezione}"><span></span></button>`;
    const [pannello, linguetta] = el.children;
    function apri(si) {
        el.classList.toggle('is-aperto', si);
        el.style.removeProperty('--tira');
        pannello.inert = !si;
        linguetta.setAttribute('aria-expanded', si);
    }
    const aperto = () => el.classList.contains('is-aperto');
    apri(false);
    document.body.append(el);

    let dito = null;
    // il bordo dello schermo su iPhone e' "indietro": sulla linguetta no
    linguetta.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
        if (e.button || (!aperto() && !linguetta.contains(e.target))) return;
        el.setPointerCapture(e.pointerId);        // subito: un mouse veloce e' gia' fuori al primo movimento
        dito = { id: e.pointerId, x: e.clientX, ux: e.clientX, ut: e.timeStamp, v: 0, da: aperto() ? 0 : -pannello.offsetWidth, ling: linguetta.contains(e.target), mosso: false };
    });
    el.addEventListener('pointermove', (e) => {
        if (dito?.id !== e.pointerId) return;
        const dx = e.clientX - dito.x;
        if (!dito.mosso && Math.abs(dx) < MOSSO) return;
        if (!dito.mosso) { dito.mosso = true; el.classList.add('is-tirato'); }
        if (e.timeStamp > dito.ut) dito.v = (e.clientX - dito.ux) / (e.timeStamp - dito.ut);
        [dito.ux, dito.ut] = [e.clientX, e.timeStamp];
        el.style.setProperty('--tira', `${Math.min(0, Math.max(-pannello.offsetWidth, dito.da + dx))}px`);
    });
    const lascia = (e) => {
        if (dito?.id !== e.pointerId) return;
        const d = dito;
        dito = null;
        el.classList.remove('is-tirato');
        if (e.type === 'pointercancel') return apri(d.da === 0);
        if (d.mosso) return apri(Math.abs(d.v) > SCATTO ? d.v > 0 : d.da + d.ux - d.x > -pannello.offsetWidth / 2);
        if (d.ling) apri(!aperto());
    };
    el.addEventListener('pointerup', lascia);
    el.addEventListener('pointercancel', lascia);
    // da tastiera non ci sono puntatori
    linguetta.addEventListener('click', (e) => { if (!e.detail) apri(!aperto()); });
    document.addEventListener('pointerdown', (e) => { if (aperto() && !el.contains(e.target)) apri(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aperto()) { apri(false); linguetta.focus(); } });
    window.addEventListener('hashchange', () => apri(false));
    return { el, pannello, linguetta, apri, aperto, firma: '' };
}

export function riempiCassetto(sezione, eventi, { coda = '', nota = '' } = {}) {
    let c = cassetti.get(sezione);
    if (!c && !eventi?.length) return;
    if (!c) cassetti.set(sezione, c = monta(sezione));
    const html = eventi?.length ? `${targaHTML(coda)}<div class="bk-list">${eventi.map(e => notiziaHTML(e)).join('')}</div>${nota ? `<p class="bk-nota">${nota}</p>` : ''}` : '';
    if (html === c.firma) return;
    c.firma = html;
    // nel Live i numeri salgono anche a cassetto aperto: resta aperto finche' c'e' qualcosa
    if (!html) c.apri(false);
    c.el.classList.toggle('ha-record', !!html);
    if (!html) return;
    c.linguetta.firstElementChild.textContent = eventi.length > 1 ? 'Records' : 'Record';
    c.pannello.innerHTML = html;
    idrataNotizie(c.pannello);
}
