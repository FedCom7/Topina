/**
 * Topina League — l'omino del caricamento diventa inchiostro e scrive la pagina.
 *
 * FUORI DAL SITO dal 26-12-2026 (chiesto dall'utente): vive solo nel banco
 * preview-loaders.html, che lo monta sulla sua pagina finta.
 *
 * Quando una pagina ha finito di caricare la figura si
 * scioglie in rivoli, uno per riga di testo a schermo: ognuno piega, prende la
 * riga da sinistra e la percorre, e la scritta resta dietro alla sua testa.
 * Il resto (card, foto, grafici) compare sotto con una dissolvenza breve.
 * Tutto in otto decimi di secondo: la pagina e' gia' pronta, non deve aspettare.
 *
 * (Le gocce sciolte, una per punto, sembravano bastoncini: scartate.)
 *
 * I rivoli stanno su una tela sopra la pagina; le righe si scoprono col taglio
 * dell'elemento vero (WAAPI, senza residui): finita la corsa non resta niente.
 */
const VOLO = 300;           // la testa del rivolo, dalla figura alla riga
const ONDA = 180;           // fra la prima riga in alto e l'ultima in basso
const SCRIVE = 190;         // una riga, da sinistra a destra
const CODA = 150;           // quanto la coda sta dietro alla testa
const DURATA = VOLO + ONDA + SCRIVE + CODA;
const RIGHE = 46, PASSI = 22;

const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const caso = (a, b) => a + Math.random() * (b - a);
const colore = (s) => { const m = String(s).match(/[\d.]+/g)?.map(Number); return m && /^rgb/.test(s) && (m[3] ?? 1) > 0.05 ? m.slice(0, 3) : null; };

let ferma = null;

/** I tratti di una figura a schermo: { x1, y1, x2, y2, r, c, a } in px. */
function tratti(svg) {
    const out = [];
    for (const el of svg.querySelectorAll('line, circle, ellipse, path')) {
        if (el.closest('defs, .tl-run-speed, .tl-run-passo, .tl-pass-terra')) continue;
        const m = el.getScreenCTM(), cs = getComputedStyle(el);
        if (!m) continue;
        let a = 1;
        for (let e = el; e && e !== svg.parentNode; e = e.parentElement) a *= Number(getComputedStyle(e).opacity);
        if (a < 0.1) continue;
        const k = Math.hypot(m.a, m.b), su = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
        const c = colore(cs.fill !== 'none' && el.tagName !== 'line' ? cs.fill : cs.stroke) || colore(cs.color) || [128, 128, 128];
        if (el.tagName === 'line') {
            const [x1, y1] = su(el.x1.baseVal.value, el.y1.baseVal.value), [x2, y2] = su(el.x2.baseVal.value, el.y2.baseVal.value);
            out.push({ x1, y1, x2, y2, r: (parseFloat(cs.strokeWidth) || 1) * k / 2, c, a });
        } else {
            const b = el.getBBox(), [x, y] = su(b.x + b.width / 2, b.y + b.height / 2);
            out.push({ x1: x, y1: y, x2: x, y2: y, r: Math.min(b.width, b.height) * k / 2, c, a });
        }
    }
    return out;
}

/** Le righe di testo a schermo dentro `radici`: elemento, riquadro, colore. */
function righe(radici, alto) {
    const perEl = new Map(), g = document.createRange();
    let visti = 0;
    const nodi = function* () {
        for (const r of radici) {
            const giro = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
            while (giro.nextNode() && visti < 2500) yield giro.currentNode;
        }
    };
    for (const n of nodi()) {
        const el = n.parentElement;
        if (!n.data.trim() || !el || /^(SCRIPT|STYLE|TEMPLATE|OPTION)$/.test(el.tagName)) continue;
        visti++;
        g.selectNodeContents(n);
        const rr = g.getClientRects();
        if (!rr.length) continue;
        const r = rr[0], tutto = g.getBoundingClientRect();
        if (r.width < 4 || r.height < 6 || tutto.bottom < alto || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        const v = perEl.get(el);
        if (v) { v.x2 = Math.max(v.x2, tutto.right); v.x = Math.min(v.x, tutto.left); v.y2 = Math.max(v.y2, tutto.bottom); }
        else perEl.set(el, { el, x: tutto.left, y: tutto.top, x2: tutto.right, y2: tutto.bottom, h: r.height });
    }
    const out = [];
    for (const v of perEl.values()) {
        const cs = getComputedStyle(v.el);
        if (cs.visibility === 'hidden') continue;
        v.svg = !!v.el.ownerSVGElement;
        v.c = (v.svg ? colore(cs.fill) || colore(cs.stroke) : colore(cs.webkitTextFillColor))
            // scritte a contorno: il colore e' quello del filo
            || (parseFloat(cs.webkitTextStrokeWidth) > 0 && colore(cs.webkitTextStrokeColor)) || colore(cs.color);
        v.taglia = v.x2 - v.x > (v.y2 - v.y) * 0.5 && cs.clipPath === 'none' && !v.svg && v.el.getAnimations().length === 0;
        v.dritta = v.x2 - v.x > (v.y2 - v.y) * 0.5&& !/^(vertical|sideways)/.test(cs.writingMode);   // non le scritte in verticale
        out.push(v);
    }
    return out;
}

/**
 * `figura`: l'<svg> dell'omino, a schermo e fermo nella sua posa. `radice`: la
 * sezione; `sotto`: solo da quest'altezza in giu'; `blocchi`: gli
 * elementi appena arrivati, che compaiono in dissolvenza e dentro cui si cercano
 * (senza, tutta la radice). Ritorna false se non
 * c'e' niente da scrivere.
 */
export function inchiostro(figura, { radice, sotto = 0, blocchi = [] }) {
    if (ridotto() || document.hidden) return false;
    ferma?.();
    const corpo = tratti(figura);
    if (!corpo.length) return false;

    // le entrate a scomparsa della pagina si chiudono subito: entra scritta
    for (const a of radice.getAnimations({ subtree: true })) {
        if (!(a instanceof CSSAnimation) || !Number.isFinite(a.effect.getComputedTiming().endTime)) continue;
        const t = a.effect.target;
        if (!a.effect.pseudoElement && t.textContent.trim() && a.effect.getKeyframes().some(k => k.opacity === '0' || (k.transform && k.transform !== 'none'))) a.finish();
    }
    const arrivati = blocchi.filter(b => b.nodeType === 1);
    const tutte = righe(arrivati.length ? arrivati : [radice], sotto);
    if (!tutte.length) return false;

    // un rivolo alle righe piu' grandi, le altre si scrivono insieme a loro
    const col = tutte.filter(r => r.dritta).sort((a, b) => (b.x2 - b.x) * b.h - (a.x2 - a.x) * a.h).slice(0, RIGHE);
    const cima = Math.min(...tutte.map(r => r.y)), fondo = Math.max(...tutte.map(r => r.y), cima + 1);
    const quando = (r) => ONDA * Math.max(0, (r.y - cima) / (fondo - cima));

    const tela = document.createElement('canvas');
    tela.className = 'inchiostro';
    tela.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    tela.width = W * dpr; tela.height = H * dpr;
    const q = tela.getContext('2d');
    q.scale(dpr, dpr);
    q.lineCap = 'round';

    // da dove esce ogni rivolo: un punto della figura, i tratti grossi di piu'
    const peso = corpo.map(t => (Math.hypot(t.x2 - t.x1, t.y2 - t.y1) + t.r * 2) * t.r), totale = peso.reduce((a, b) => a + b, 0);
    const rivoli = [];
    col.forEach((r) => {
        // una scritta alta la riempiono piu' rivoli, uno sopra l'altro
        const fili = r.h > 70 ? 4 : r.h > 34 ? 3 : r.h > 20 ? 2 : 1;
        for (let f = 0; f < fili; f++) {
            let s = Math.random() * totale, k = 0;
            while (k < peso.length - 1 && (s -= peso[k]) > 0) k++;
            const t = corpo[k], u = Math.random();
            const x = t.x1 + (t.x2 - t.x1) * u, y = t.y1 + (t.y2 - t.y1) * u;
            const ax = r.x, ay = r.y + r.h * (0.28 + 0.44 * (f + 0.5) / fili), d = Math.hypot(ax - x, ay - y), piega = caso(-0.24, 0.24);
            const c = [[x, y],
                [x + (ax - x) * 0.25 - (ay - y) * piega, y + (ay - y) * 0.25 + (ax - x) * piega + 22],      // prima cola
                [ax - Math.min(120, d * 0.4), ay + caso(-14, 14)], [ax, ay]];                                 // poi entra nel verso della riga
            rivoli.push({
                c, lungo: Math.max(40, d * 1.15), riga: r.x2 - r.x, t0: quando(r) + f * 14,
                da: t.c, a: r.c || t.c, sp: Math.max(1.1, Math.min(6, r.h * 0.42 / fili)), fase: caso(0, 6.3),
                gocce: [caso(0.15, 0.5), caso(0.5, 0.95)].map(z => ({ z, dx: caso(-9, 9), dy: caso(-9, 9), r: caso(0.5, 1.5) })),
            });
        }
    });
    document.body.append(tela);

    // sotto: i blocchi in dissolvenza, le scritte dietro alla testa del rivolo
    const anim = arrivati.map(b => b.animate([{ opacity: 0 }, {}], { duration: 260, easing: 'ease-out', fill: 'backwards' }));
    for (const r of tutte) {
        const delay = quando(r) + VOLO;
        if (r.taglia) {
            const b = r.el.getBoundingClientRect(), da = b.right - r.x, a = b.right - r.x2;
            anim.push(r.el.animate([{ clipPath: `inset(-40% ${da}px -40% -40px)` }, { clipPath: `inset(-40% ${a - 40}px -40% -40px)` }], { duration: SCRIVE + 30, delay, fill: 'backwards' }));
        } else anim.push(r.el.animate([{ opacity: 0 }, {}], { duration: SCRIVE, delay, fill: 'backwards' }));
    }
    anim.forEach(a => a.pause());

    /** Quanta strada ha fatto un rivolo dopo `t` ms: accelera in volo, poi scrive a passo costante. */
    const strada = (v, t) => t <= 0 ? 0 : t < VOLO ? v.lungo * (t / VOLO) ** 1.9 : v.lungo + v.riga * Math.min(1, (t - VOLO) / SCRIVE);
    /** Il punto del percorso a `d` px dalla figura: la curva, poi dritto sulla riga. */
    const punto = ({ c, lungo }, d) => {
        if (d >= lungo) return [c[3][0] + d - lungo, c[3][1]];
        const p = d / lungo, m = 1 - p, k = [m * m * m, 3 * m * m * p, 3 * m * p * p, p * p * p];
        return [0, 1].map(i => k.reduce((s, w, j) => s + w * c[j][i], 0));
    };

    let inizio = 0, vivo = true;
    const disegna = (t) => {
        q.clearRect(0, 0, W, H);
        // la figura resta intera finche' i rivoli non se la portano via
        const via = Math.min(1, t / (ONDA + 160));
        for (const s of corpo) {
            const r = s.r * (1 - via * via);
            if (r < 0.2) continue;
            const cola = via * via * 12;
            q.globalAlpha = s.a; q.strokeStyle = `rgb(${s.c})`; q.lineWidth = r * 2;
            q.beginPath(); q.moveTo(s.x1, s.y1 + cola); q.lineTo(s.x2 + 0.01, s.y2 + cola); q.stroke();
        }
        q.globalAlpha = 1;
        for (const v of rivoli) {
            const testa = strada(v, t - v.t0), coda = strada(v, t - v.t0 - CODA);
            if (testa <= 0 || coda >= v.lungo + v.riga) continue;
            const e = Math.min(1, testa / v.lungo);
            q.fillStyle = `rgb(${v.da.map((c, i) => Math.round(c + (v.a[i] - c) * e * e))})`;
            // il corpo: grosso verso la testa, a filo in coda, coi bordi che ondeggiano
            const su = [], giu = [];
            for (let i = 0; i <= PASSI; i++) {
                const z = 1 - (1 - i / PASSI) ** 1.7, d = coda + (testa - coda) * z, [x, y] = punto(v, d), [x2, y2] = punto(v, d + 1.5);
                const nl = Math.hypot(x2 - x, y2 - y) || 1, nx = -(y2 - y) / nl, ny = (x2 - x) / nl;
                const w = v.sp * z ** 0.8 * Math.sqrt(Math.max(0, 1 - z ** 10)) * (1 + 0.28 * Math.sin(d * 0.055 + v.fase));
                su.push([x + nx * w, y + ny * w]); giu.push([x - nx * w, y - ny * w]);
            }
            q.beginPath();
            q.moveTo(...su[0]);
            for (const p of su) q.lineTo(...p);
            for (const p of giu.reverse()) q.lineTo(...p);
            q.fill();
            // due gocce staccate, solo in volo
            if (e < 1) for (const g of v.gocce) {
                const [x, y] = punto(v, coda + (testa - coda) * g.z);
                q.beginPath(); q.arc(x + g.dx, y + g.dy, g.r, 0, 6.3); q.fill();
            }
        }
    };
    const via = () => {
        if (!vivo) return;
        vivo = false; ferma = null;
        removeEventListener('hashchange', via);
        tela.remove();
        anim.forEach(a => a.cancel());
    };
    // l'orologio e' uno solo, per rivoli e scritte: se un fotogramma e' lungo (la
    // pagina sta ancora finendo) si rallenta invece di saltare
    let t = 0;
    const passo = (ora) => {
        if (!vivo) return;
        // la pagina si e' bloccata (un 3D che si costruisce): basta cosi'
        if (inizio && ora - inizio > 300) return via();
        if (inizio) t += Math.min(34, ora - inizio);
        inizio = ora;
        if (t > DURATA + 90) return via();
        disegna(t);
        anim.forEach(a => { a.currentTime = t; });
        requestAnimationFrame(passo);
    };
    disegna(0);
    requestAnimationFrame(passo);
    ferma = via;
    addEventListener('hashchange', via);
    setTimeout(via, 3000);          // scheda andata in fondo: non resta niente a meta'
    return true;
}
