/**
 * Il cassetto dei record nel Game Center (chiesto dall'utente, 2026-12-31): sta fuori
 * dallo schermo a sinistra e se ne vede solo la linguetta. Si tira verso destra, o si
 * tocca, e si apre sopra tutto. Prima era una riga sopra il campo: lo spostava in
 * basso e, sfogliando le partite, il campo saltava.
 *
 *   riempiCassetto(eventi)     // i record da mostrare; vuoto o niente = linguetta via
 */
import { notiziaHTML, targaHTML, idrataNotizie } from './breaking.js?v=4';

const MOSSO = 6;           // px: sotto e' un tocco, sopra e' un trascinamento
const SCATTO = 0.35;       // px/ms: oltre decide la direzione del dito, non dove si e' fermato

let el = null, linguetta, pannello, firma = '';

function apri(si) {
    el.classList.toggle('is-aperto', si);
    el.style.removeProperty('--tira');
    pannello.inert = !si;
    linguetta.setAttribute('aria-expanded', si);
}
const aperto = () => el.classList.contains('is-aperto');

function monta() {
    el = document.createElement('aside');
    el.className = 'gc-cassetto';
    el.setAttribute('aria-label', 'League records of this game');
    el.innerHTML = `
        <div class="gc-cassetto-pan" id="gc-cassetto-pan"></div>
        <button type="button" class="gc-cassetto-ling" aria-controls="gc-cassetto-pan"><span></span></button>`;
    [pannello, linguetta] = el.children;
    apri(false);
    document.body.append(el);

    let dito = null;
    // il bordo dello schermo su iPhone e' "indietro": sulla linguetta no
    linguetta.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
        if (e.button || (!aperto() && !linguetta.contains(e.target))) return;
        dito = { id: e.pointerId, x: e.clientX, ux: e.clientX, ut: e.timeStamp, v: 0, da: aperto() ? 0 : -pannello.offsetWidth, ling: linguetta.contains(e.target), mosso: false };
    });
    el.addEventListener('pointermove', (e) => {
        if (dito?.id !== e.pointerId) return;
        const dx = e.clientX - dito.x;
        if (!dito.mosso && Math.abs(dx) < MOSSO) return;
        if (!dito.mosso) { dito.mosso = true; el.classList.add('is-tirato'); el.setPointerCapture(e.pointerId); }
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
}

export function riempiCassetto(eventi) {
    if (!el && !eventi?.length) return;
    if (!el) monta();
    const html = eventi?.length ? `${targaHTML()}<div class="bk-list">${eventi.map(e => notiziaHTML(e)).join('')}</div>` : '';
    if (html === firma) return;          // lo stesso ridisegno (punti dal vivo) non lo chiude
    firma = html;
    apri(false);
    el.classList.toggle('ha-record', !!html);
    if (!html) return;
    linguetta.firstElementChild.textContent = eventi.length > 1 ? 'Records' : 'Record';
    pannello.innerHTML = html;
    idrataNotizie(pannello);
}
