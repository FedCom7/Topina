/**
 * Tooltip "ricco" dei grafici: una card che segue il puntatore al posto del
 * riquadro grigio del browser (`<title>` e attributo `title`).
 *
 * Due livelli, e il primo e' gratis:
 *  - qualunque `<title>` dentro un SVG, o `title` su un elemento di grafico
 *    (`.an-pj-heat`, `.ts-rdots`, `.an-pj-games`), viene preso al primo
 *    passaggio e mostrato nella card: titolo prima di " — ", il resto sotto.
 *    Il `<title>` si toglie, se no sotto la card spunterebbe anche quello del
 *    browser;
 *  - chi vuole di piu' mette `data-tt` (vedi `ttAttr`) con una struttura:
 *    occhiello, titolo, giocatori con la foto, un numero grande, righe
 *    etichetta/valore, `linee` di testo semplice. `tono` ('good' | 'bad')
 *    colora un valore.
 *
 * Un solo elemento per pagina, appeso al body e in `position: fixed`, cosi'
 * nessun `overflow: hidden` dei contenitori lo taglia. Delegato: si aggancia
 * una volta al contenitore della sezione e vale per tutto quello che ci viene
 * disegnato dentro dopo.
 */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Attributo `data-tt` pronto da mettere in un tag. */
export function ttAttr(dati) {
    return ` data-tt="${esc(JSON.stringify(dati))}"`;
}

const TITOLI_HTML = '.an-pj-heat [title], .ts-rdots [title], .an-pj-games [title]';

let card = null;
let corrente = null;

function cardEl() {
    if (card?.isConnected) return card;
    card = document.createElement('div');
    card.className = 'tt-card';
    card.setAttribute('role', 'tooltip');
    card.hidden = true;
    document.body.appendChild(card);
    return card;
}

/** Il testo di un `<title>` o di un `title` diventa `data-tt-text`, una volta. */
function assorbiTitolo(el) {
    if (el.dataset.tt || el.dataset.ttText != null) return;
    const t = el.querySelector?.(':scope > title');
    if (t) { el.dataset.ttText = t.textContent; t.remove(); return; }
    if (el.hasAttribute('title') && el.matches(TITOLI_HTML)) {
        el.dataset.ttText = el.getAttribute('title');
        el.removeAttribute('title');
    }
}

function bersaglio(target, root) {
    let el = target;
    while (el && el !== root && el.nodeType === 1) {
        assorbiTitolo(el);
        if (el.dataset.tt || el.dataset.ttText) return el;
        el = el.parentNode;
    }
    return null;
}

function riga([etichetta, valore, tono]) {
    return `<div class="tt-row"><span>${esc(etichetta)}</span><b${tono ? ` class="tt-${tono}"` : ''}>${esc(valore)}</b></div>`;
}

function giocatore(p, immagine) {
    const foto = p.logo
        ? `<img class="tt-logo" src="${esc(p.logo)}" alt="">`
        : (immagine ? immagine(p) : '');
    return `
    <div class="tt-pl">
        ${foto}
        <span class="tt-pl-who">${p.etichetta ? `<em>${esc(p.etichetta)}</em>` : ''}<b>${esc(p.name)}</b>${p.pos ? ` <small class="pos-${esc(String(p.pos).toLowerCase())}">${esc(p.pos)}</small>` : ''}
            ${p.nota ? `<i>${esc(p.nota)}</i>` : ''}</span>
        ${p.valore != null ? `<strong${p.tono ? ` class="tt-${p.tono}"` : ''}>${esc(p.valore)}</strong>` : ''}
    </div>`;
}

function contenuto(el, immagine) {
    if (el.dataset.ttText) {
        const [titolo, ...resto] = el.dataset.ttText.split(' — ');
        return `<div class="tt-title">${esc(titolo)}</div>${resto.length ? `<div class="tt-foot">${esc(resto.join(' — '))}</div>` : ''}`;
    }
    let d;
    try { d = JSON.parse(el.dataset.tt); } catch { return ''; }
    return `
    ${d.occhiello ? `<div class="tt-eyebrow">${d.colore ? `<i style="background:${esc(d.colore)}"></i>` : ''}${esc(d.occhiello)}</div>` : ''}
    ${d.titolo ? `<div class="tt-title">${esc(d.titolo)}</div>` : ''}
    ${d.grande ? `<div class="tt-big${d.grande.tono ? ` tt-${d.grande.tono}` : ''}">${esc(d.grande.valore)}<small>${esc(d.grande.etichetta || '')}</small></div>` : ''}
    ${d.giocatori?.length ? `<div class="tt-pls">${d.giocatori.map(p => giocatore(p, immagine)).join('')}</div>` : ''}
    ${d.righe?.length ? `<div class="tt-rows">${d.righe.map(riga).join('')}</div>` : ''}
    ${d.linee?.length ? `<div class="tt-lines">${d.linee.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
    ${d.piede ? `<div class="tt-foot">${esc(d.piede)}</div>` : ''}`;
}

function posiziona(x, y) {
    const c = cardEl();
    const m = 14;
    const w = c.offsetWidth, h = c.offsetHeight;
    let left = x + m, top = y + m;
    if (left + w > window.innerWidth - 8) left = x - w - m;
    if (top + h > window.innerHeight - 8) top = y - h - m;
    c.style.left = `${Math.max(8, left)}px`;
    c.style.top = `${Math.max(8, top)}px`;
}

function nascondi() {
    corrente?.classList.remove('tt-on');
    corrente = null;
    if (card) { card.classList.remove('is-on'); card.hidden = true; }
}

/**
 * Aggancia i tooltip a `root`. `opts.immagine(p)` disegna la foto di un
 * giocatore (markup), `opts.idrata(el)` la risolve dopo l'inserimento.
 */
export function bindTooltipRicco(root, opts = {}) {
    if (!root || root.dataset.ttBound) return;
    root.dataset.ttBound = '1';

    root.addEventListener('pointerover', (e) => {
        const el = bersaglio(e.target, root);
        if (!el) return;
        if (el === corrente) return;
        corrente?.classList.remove('tt-on');
        corrente = el;
        el.classList.add('tt-on');
        const c = cardEl();
        c.innerHTML = contenuto(el, opts.immagine);
        c.hidden = false;
        opts.idrata?.(c);
        posiziona(e.clientX, e.clientY);
        requestAnimationFrame(() => c.classList.add('is-on'));
    });
    root.addEventListener('pointermove', (e) => {
        if (corrente) posiziona(e.clientX, e.clientY);
    });
    root.addEventListener('pointerout', (e) => {
        if (!corrente) return;
        const verso = e.relatedTarget;
        if (verso && corrente.contains(verso)) return;
        nascondi();
    });
    // sul telefono il tocco apre, lo scorrimento chiude
    window.addEventListener('scroll', nascondi, { passive: true });
}
