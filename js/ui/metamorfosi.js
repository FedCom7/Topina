/**
 * Topina League — la metamorfosi: dalla card che carica a quella vera.
 *
 * Il caricamento e la card vera sono la stessa card. Tre pezzi:
 *
 *   `rilievo(card)`        — il calco di una card: dove stanno le foto, le righe
 *                            di testo, i riquadri. Lo salva la home a ogni
 *                            visita (js/ui/skeleton.js), e alla visita dopo lo
 *                            scheletro ha le sagome gia' al posto giusto.
 *   `sagomeHTML(pezzi)`    — quelle sagome, disegnate.
 *   `metamorfosi(sk, vera)`— le sagome scivolano sul contenuto vero, ne prendono
 *                            il colore e ci si sciolgono dentro, un pezzo dopo
 *                            l'altro. Se il contenuto e' cambiato (una giornata
 *                            nuova) le sagome si spostano: la forma si vede
 *                            cambiare, non saltare.
 *
 * Si muovono solo `transform` e `opacity`: la home che arriva occupa il
 * processore per un decimo di secondo, e il resto si incepperebbe.
 */

const MASSIMO = 64;         // pezzi per card: oltre non si leggono e costano
const VOLO = 420, SCIOGLI = 300, ONDA = 320;
const CURVA = 'cubic-bezier(.3,.7,.2,1)';

const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * I pezzi di una card, in px rispetto a lei: { t, x, y, w, h, r, el }.
 * t: 'f' figura (foto, logo, disegno), 't' riga di testo, 's' riquadro.
 */
export function rilievo(card) {
    const R = card.getBoundingClientRect();
    if (!R.width) return [];
    const k = card.offsetWidth / R.width || 1;      // la card entra appena rimpicciolita
    const W = card.offsetWidth, H = card.offsetHeight, out = [];
    const metti = (t, r, el, raggio = 0) => {
        let x = (r.left - R.left) * k, y = (r.top - R.top) * k, w = r.width * k, h = r.height * k;
        // fuori dalla card non si vede: si taglia
        const x2 = Math.min(W, x + w), y2 = Math.min(H, y + h);
        x = Math.max(0, x); y = Math.max(0, y); w = x2 - x; h = y2 - y;
        if (w < 4 || h < 4) return;
        out.push({ t, x, y, w, h, r: Math.min(raggio, w / 2, h / 2), el });
    };
    const giro = (el, opaco) => {
        if (out.length > MASSIMO * 3 || /^(SCRIPT|STYLE|TEMPLATE|CANVAS)$/.test(el.tagName)) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const o = opaco * Number(cs.opacity);
        if (o < 0.3) return;                         // filigrane e pagine nascoste dei caroselli
        const r = el.getBoundingClientRect(), raggio = cs.borderTopLeftRadius.endsWith('%')
            ? r.width * parseFloat(cs.borderTopLeftRadius) / 100 : parseFloat(cs.borderTopLeftRadius) || 0;
        const area = (r.width * r.height * k * k) / (W * H);
        if (/^(IMG|svg|VIDEO)$/.test(el.tagName)) {
            if (area < 0.75 && r.width > 9) metti('f', r, el, raggio);
            return;
        }
        if (el !== card && area < 0.75 && r.width > 40 && r.height > 22
            && (cs.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0(\.0[0-5]?\d*)?\))$/.test(cs.backgroundColor))) metti('s', r, el, raggio);
        const testo = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
        if (testo.length && parseFloat(cs.fontSize) > 5) {
            const g = document.createRange();
            g.setStartBefore(testo[0]); g.setEndAfter(testo.at(-1));
            let prima = -99, n = 0;
            for (const q of g.getClientRects()) {
                if (q.width < 3 || Math.abs(q.top - prima) < q.height * 0.5) continue;
                prima = q.top;
                // alta quanto le maiuscole, non quanto la riga
                metti('t', { left: q.left, width: q.width, top: q.top + q.height * 0.2, height: q.height * 0.6 }, el, q.height * 0.18);
                if (++n === 3) break;
            }
        }
        for (const f of el.children) giro(f, o);
    };
    giro(card, 1);
    if (out.length <= MASSIMO) return out;
    // troppi: restano i piu' grandi, nell'ordine in cui si leggono
    const soglia = out.map(p => p.w * p.h).sort((a, b) => b - a)[MASSIMO - 1];
    return out.filter(p => p.w * p.h >= soglia).slice(0, MASSIMO);
}

/** Il calco da tenere in memoria: larghezze in millesimi, che lo schermo puo' cambiare. */
export const strizza = (pezzi, W) => pezzi.map(p => [p.t, Math.round(p.x / W * 1000), Math.round(p.y), Math.round(p.w / W * 1000), Math.round(p.h), Math.round(p.r)]);

/** Le sagome di un calco. */
export const sagomeHTML = (calco) => `<div class="mf-sagome" aria-hidden="true">${calco.map(([t, x, y, w, h, r]) =>
    `<i class="mf mf-${t === 'f' ? 'f' : t === 's' ? 's' : 't'}" style="left:${+x / 10}%;top:${+y}px;width:${+w / 10}%;height:${+h}px;border-radius:${+r}px"></i>`).join('')}</div>`;

/** Le sagome a schermo di uno scheletro: quelle del calco, o le sue barre generiche. */
function daScheletro(sk) {
    const R = sk.getBoundingClientRect();
    return [...sk.querySelectorAll('.mf, .sk')].map(e => {
        const r = e.getBoundingClientRect();
        return { t: e.classList.contains('mf-f') || e.classList.contains('sk-stage') ? 'f' : e.classList.contains('mf-s') ? 's' : 't', x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height };
    }).filter(p => p.w > 0);
}

/** A ogni pezzo vero la sagoma piu' vicina e simile; una sagoma serve una volta. */
function abbina(vecchi, nuovi) {
    const coppie = [];
    nuovi.forEach((n, i) => vecchi.forEach((v, j) => {
        if ((n.t === 's') !== (v.t === 's')) return;
        const d = Math.hypot(n.x + n.w / 2 - v.x - v.w / 2, (n.y + n.h / 2 - v.y - v.h / 2) * 1.4)
            + Math.abs(n.w - v.w) * 0.3 + Math.abs(n.h - v.h) * 0.5 + (n.t !== v.t ? 160 : 0);
        if (d < 420) coppie.push([d, i, j]);
    }));
    coppie.sort((a, b) => a[0] - b[0]);
    const da = new Map(), presi = new Set();
    for (const [, i, j] of coppie) if (!da.has(i) && !presi.has(j)) { da.set(i, vecchi[j]); presi.add(j); }
    return { da, soli: vecchi.filter((_, j) => !presi.has(j)) };
}

/**
 * Prepara la metamorfosi finche' lo scheletro e' ancora a schermo (le sue
 * misure spariscono con lui). Ritorna `via(vera, ritardo)`, da chiamare nello
 * stesso fotogramma in cui la card vera prende il suo posto.
 */
export function preparaMetamorfosi(sk) {
    const vecchi = sk ? daScheletro(sk) : [], altezza = sk?.offsetHeight || 0;
    return (vera, ritardo = 0) => {
        if (ridotto()) return;
        vera.classList.add('mf-ferma');              // a posto subito, senza la salita d'entrata
        const nuovi = rilievo(vera), H = vera.offsetHeight;
        const { da, soli } = abbina(vecchi, nuovi);
        const bordo = vera.getBoundingClientRect();
        const piano = document.createElement('div');
        piano.className = 'mf-sagome mf-piano';
        piano.setAttribute('aria-hidden', 'true');
        const parti = [];
        // quante righe ha ogni elemento: solo quelle singole escono dalla barra
        const quante = new Map();
        nuovi.forEach(p => { if (p.t === 't') quante.set(p.el, (quante.get(p.el) || 0) + (p.el.children.length ? 2 : 1)); });
        const inizio = (p) => ritardo + ONDA * (p.y / Math.max(H, 1) * 0.7 + p.x / vera.offsetWidth * 0.3);
        nuovi.forEach((p, i) => {
            const v = da.get(i), i0 = inizio(p), e = document.createElement('i');
            e.className = `mf mf-${p.t}`;
            e.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;border-radius:${p.r}px`;
            if (p.t === 't') {
                // la riga prende il colore del testo che diventera'
                const c = getComputedStyle(p.el), col = c.webkitTextFillColor || c.color;
                const b = document.createElement('b');
                b.style.background = /, 0\)$|transparent/.test(col) ? 'var(--text-primary)' : col;
                e.append(b);
                parti.push([b, [{ opacity: 0 }, { opacity: 0.85 }], { duration: VOLO, delay: i0, easing: 'ease-in', fill: 'both' }]);
            }
            piano.append(e);
            const partenza = v
                ? { transform: `translate(${v.x - p.x}px,${v.y - p.y}px) scale(${v.w / p.w},${v.h / p.h})`, opacity: 1, easing: CURVA }
                : { transform: 'scale(.6)', opacity: 0, easing: CURVA };
            const arrivo = VOLO / (VOLO + SCIOGLI);
            parti.push([e, p.t === 't' && quante.get(p.el) === 1
                // la barra si ritira verso destra e lascia dietro le lettere
                ? [partenza, { transform: 'none', opacity: 1, offset: arrivo, easing: 'ease-in-out' }, { transform: `translate(${p.w}px,0) scale(0,1)`, opacity: 1 }]
                : [partenza, { transform: 'none', opacity: 1, offset: arrivo, easing: 'ease-in' }, { transform: 'none', opacity: 0 }],
            { duration: VOLO + SCIOGLI, delay: i0, fill: 'both' }]);
        });
        // ogni elemento compare mentre la sua sagoma si scioglie
        const visti = new Set();
        nuovi.forEach((p) => {
            if (visti.has(p.el)) return;
            visti.add(p.el);
            const d = inizio(p) + VOLO;
            if (p.t === 't' && quante.get(p.el) === 1) {
                const q = p.el.getBoundingClientRect(), x0 = q.right - bordo.left - p.x;
                parti.push([p.el, [{ clipPath: `inset(-30% ${x0}px -30% -2px)` }, { clipPath: `inset(-30% ${x0 - p.w - 2}px -30% -2px)` }], { duration: SCIOGLI, delay: d, easing: 'ease-in-out', fill: 'backwards' }]);
            } else {
                // le figure crescono di un soffio mentre la sagoma svanisce
                parti.push([p.el, [p.t === 'f' ? { opacity: 0, scale: 0.93 } : { opacity: 0 }, {}], { duration: SCIOGLI, delay: d - 130, easing: 'ease-out', fill: 'backwards' }]);
            }
        });
        // fili e fondi che non sono pezzi: con dolcezza anche loro
        [...vera.children].forEach(f => parti.push([f, [{ opacity: 0 }, {}], { duration: 380, delay: ritardo, easing: 'ease-out', fill: 'backwards' }]));
        // le sagome che non servono piu'
        soli.forEach((v) => {
            const e = document.createElement('i');
            e.className = `mf mf-${v.t}`;
            e.style.cssText = `left:${v.x}px;top:${v.y}px;width:${v.w}px;height:${v.h}px;border-radius:6px`;
            piano.append(e);
            parti.push([e, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }], { duration: VOLO, delay: inizio(v), easing: 'ease-in', fill: 'both' }]);
        });
        vera.append(piano);
        parti.forEach(([e, f, o]) => e.animate(f, o));
        // la card stessa cambia altezza, e quelle sotto la seguono
        if (altezza && Math.abs(altezza - H) > 3) {
            vera.animate([{ height: `${altezza}px`, minHeight: 0 }, { height: `${H}px`, minHeight: 0 }], { duration: 480, delay: ritardo, easing: CURVA, fill: 'backwards' });
        }
        setTimeout(() => { piano.remove(); vera.classList.remove('mf-ferma'); }, ritardo + ONDA + VOLO + SCIOGLI + 80);
    };
}
