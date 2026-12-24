/**
 * La vetrina: uno spazio nero con un anello (o un trofeo) in primo piano, da girare col dito,
 * e sotto tutti gli altri. CSS `.vt-*`. Con `dentro` riempie quell'elemento ed e' la pagina;
 * senza, si apre sopra a tutto.
 *
 * In quel caso si chiude con la X, Esc e il tasto indietro (una voce di cronologia con lo stesso
 * indirizzo, come le altre finestre a tutto schermo del sito).
 */
import { girevole, fermaDi } from './girevole.js?v=10';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COSE = {
    anelli: { nome: 'Rings', uno: 'ring', id: (y) => String(y), opz: { inizio: -.32, anello: true } },
    trofei: { nome: 'Trophies', uno: 'trophy', id: (y) => `t${y}`, opz: { inizio: -.21 } },
};
const FERMO = matchMedia('(prefers-reduced-motion: reduce)');
let aperta = null;

/**
 * @param {{ cosa:'anelli'|'trofei', anno:number|string, colore:string, da?:HTMLElement,
 *           dentro?:HTMLElement, titoli:{year:string, colore?:string, nome:string, contro:string, punti:number[], link?:string}[] }} o
 *        `da`: l'elemento toccato, da cui l'oggetto si ingrandisce
 */
export function apriVetrina({ cosa, anno, colore, da, titoli, dentro }) {
    if ((aperta && !dentro) || !titoli.length) return;
    const v = document.createElement('div');
    v.className = dentro ? 'vt vt--pagina' : 'vt';
    if (!dentro) { v.tabIndex = -1; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); } else v.setAttribute('role', 'region');
    v.innerHTML = `
        <div class="vt-cosa" role="tablist">${Object.entries(COSE).map(([k, c]) => `<button type="button" role="tab" data-cosa="${k}">${c.nome}</button>`).join('')}</div>
        ${dentro ? '' : '<button type="button" class="vt-x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button>'}
        <div class="vt-palco"><img class="vt-ferma" alt="" draggable="false"></div>
        ${titoli.length > 1 ? `<button type="button" class="vt-freccia vt-freccia--p" aria-label="Previous title"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg></button>
        <button type="button" class="vt-freccia vt-freccia--d" aria-label="Next title"><svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8"/></svg></button>` : ''}
        <div class="vt-testo" aria-live="polite"></div>
        <div class="vt-fila" role="tablist" aria-label="Titles"></div>`;
    const $ = (s) => v.querySelector(s), palco = $('.vt-palco'), ferma = $('.vt-ferma'), fila = $('.vt-fila');
    let G = null, pal = null, qui = '', i = Math.max(0, titoli.findIndex(t => t.year === String(anno)));

    function mostra(n) {
        i = (n + titoli.length) % titoli.length;
        const t = titoli[i], c = COSE[qui];
        v.style.setProperty('--c', t.colore || colore);
        ferma.src = fermaDi(c.id(t.year));
        pal.setAttribute('aria-label', `${t.nome}, ${t.year} championship ${c.uno}. Drag or use the arrow keys to turn it.`);
        $('.vt-testo').innerHTML = `<h2>${esc(t.nome)}</h2>${t.punti ? `<p><b>${t.punti[0].toFixed(2)}</b><i>–</i>${t.punti[1].toFixed(2)} <span>${esc(t.contro)}</span>${t.link ? ` <a href="${t.link}">See the game</a>` : ''}</p>` : ''}`;
        [...fila.children].forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
        const b = fila.children[i]; fila.scrollTo({ left: b.offsetLeft - (fila.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
        G.metti(c.id(t.year));
    }
    /** Anelli o trofei: cambia la scena, resta lo stesso titolo. */
    function passaA(k) {
        if (k === qui) return;
        qui = k; const c = COSE[k];
        v.dataset.cosa = k; v.setAttribute('aria-label', `Championship ${c.nome.toLowerCase()}`);
        for (const b of $('.vt-cosa').children) b.setAttribute('aria-selected', b.dataset.cosa === k);
        fila.innerHTML = titoli.map((t, n) => `<button type="button" role="tab" data-i="${n}" aria-label="${t.year}"><img src="${fermaDi(c.id(t.year))}" alt="" draggable="false"><span>${t.year}</span></button>`).join('');
        G?.smonta(); pal?.remove();
        pal = document.createElement('div'); pal.className = 'vt-ogg'; palco.append(pal);
        G = girevole(pal, c.opz); mostra(i);
    }

    const prima = document.activeElement;
    const lucchetto = document.documentElement.style.overflow;
    function chiudi() {          // chiamata dal popstate: la voce di cronologia e' gia' tornata indietro
        if (aperta !== v) return;
        aperta = null; removeEventListener('popstate', chiudi); G.smonta();
        document.documentElement.style.overflow = lucchetto;
        prima?.focus?.({ preventScroll: true });
        if (FERMO.matches) v.remove(); else v.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.finally(() => v.remove());
    }
    v.addEventListener('click', (e) => {
        const b = e.target.closest('button, a'); if (!b) return;
        if (b.matches('.vt-x')) history.back();
        else if (b.dataset.cosa) passaA(b.dataset.cosa);
        else if (b.dataset.i) mostra(+b.dataset.i);
        else if (b.matches('.vt-freccia')) mostra(i + (b.matches('.vt-freccia--d') ? 1 : -1));
        else if (b.matches('a') && !dentro) { e.preventDefault(); chiudi(); location.replace(b.href); }      // al posto della voce della vetrina
    });
    v.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !dentro) { e.preventDefault(); history.back(); }
        const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (s && titoli.length > 1) { e.preventDefault(); mostra(i + s); if (fila.contains(document.activeElement)) fila.children[i].focus({ preventScroll: true }); }
        if (e.key === 'Tab' && !dentro) {       // il fuoco resta dentro
            const f = [...v.querySelectorAll('button:not([tabindex="-1"]), a, [tabindex="0"]')], a = document.activeElement;
            if (e.shiftKey ? a === f[0] || a === v : a === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        }
    });

    if (dentro) { dentro.append(v); passaA(cosa); return () => { G.smonta(); v.remove(); }; }
    aperta = v; document.body.append(v); passaA(cosa);
    document.documentElement.style.overflow = 'hidden';
    history.pushState({ vetrina: true }, '', location.href); addEventListener('popstate', chiudi);
    v.focus({ preventScroll: true });
    if (!FERMO.matches) {
        v.animate({ backgroundColor: ['transparent', '#050506'] }, { duration: 380, easing: 'ease-out' });
        // l'oggetto si stacca da dov'era e viene avanti
        const a = da?.getBoundingClientRect(), b = palco.getBoundingClientRect();
        if (a?.width) palco.animate({ transform: [`translate(${a.x + a.width / 2 - b.x - b.width / 2}px, ${a.y + a.height / 2 - b.y - b.height / 2}px) scale(${a.height / b.height})`, 'none'] }, { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
        for (const s of ['.vt-testo', '.vt-fila', '.vt-cosa']) $(s).animate({ opacity: [0, 0, 1] }, { duration: 760, easing: 'ease-out' });
    }
}
