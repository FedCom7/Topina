/**
 * Il tema di Natale: neve, e la copertina della home vestita a festa.
 *
 * Non decide lui quando: la classe `natale` sull'html la mette lo script nel
 * <head> di index.html guardando la data (1 dicembre - 1 gennaio), e app.js
 * importa questo file solo se c'e'. Il resto dell'anno non si scarica niente.
 * I colori stanno in main.css, tutti sotto `html.natale`.
 *
 * Tre cose a schermo:
 *  - i fiocchi davanti a tutte le pagine, piu' radi verso il fondo;
 *  - dentro la copertina della home nevica di piu';
 *  - la neve si posa sulle lettere di TOPINA LEAGUE (con un cappello
 *    sull'ultima A) e sui titoli di tutte le pagine (TITOLI). Le cime delle lettere si trovano ridisegnandole di nascosto e
 *    cercando il primo pixel pieno di ogni colonna: cosi' la neve segue il
 *    font vero a qualunque misura, invece di una sagoma scritta a mano.
 */

const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const telefono = () => innerWidth < 760;
const chiaro = () => document.documentElement.dataset.theme === 'light';

/* ─── I fiocchi ────────────────────────────────────────────────────────── */

/**
 * Una nevicata su un canvas. `colore()` si rilegge a ogni fotogramma, perche'
 * il tema si cambia senza ricaricare. Si ferma da sola quando il canvas non e'
 * a schermo o la scheda e' nascosta.
 */
const acceso = () => document.documentElement.classList.contains('natale');

function nevica(canvas, { quanti, colore, attiva = () => true }) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, fiocchi = [], visto = true, prima = 0, giro = 0;

    const misura = () => {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        w = canvas.clientWidth; h = canvas.clientHeight;
        // Sezione nascosta: misura zero, e i fiocchi finirebbero tutti in un angolo.
        if (!w || !h) return;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const n = quanti();
        while (fiocchi.length < n) fiocchi.push(nuovo(true));
        fiocchi.length = n;
        // Ridimensionando, chi e' rimasto fuori rientra.
        for (const f of fiocchi) { if (f.x > w || f.y > h) Object.assign(f, nuovo(true)); }
    };
    const nuovo = (ovunque) => {
        const z = Math.random();          // vicino = grande, veloce, pieno
        return {
            x: Math.random() * w, y: ovunque ? Math.random() * h : -6,
            r: 0.9 + z * 1.9, vy: 16 + z * 30, alfa: 0.35 + z * 0.55,
            onda: 6 + Math.random() * 14, passo: 0.4 + Math.random() * 0.8, fase: Math.random() * 6.3,
        };
    };
    const disegna = (t) => {
        // tema tolto (vince il playoff: spegniNatale): il ciclo finisce qui
        if (!acceso()) return;
        giro = requestAnimationFrame(disegna);
        // Trenta fotogrammi bastano a dei fiocchi, e sul telefono si sentono.
        if (t - prima < 32) return;
        const dt = Math.min((t - prima) / 1000, 0.1);
        prima = t;
        if (!w || !h) return;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = colore();
        for (const f of fiocchi) {
            f.y += f.vy * dt;
            if (f.y > h + 6) Object.assign(f, nuovo(false));
            const x = f.x + Math.sin(t / 1000 * f.passo + f.fase) * f.onda;
            ctx.globalAlpha = f.alfa;
            ctx.beginPath();
            ctx.arc(x, f.y, f.r, 0, 6.283);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    };
    const regola = () => {
        cancelAnimationFrame(giro);
        giro = 0;
        const va = visto && !document.hidden && attiva();
        canvas.hidden = !attiva();
        if (va) { prima = performance.now(); giro = requestAnimationFrame(disegna); }
    };

    const ro = new ResizeObserver(misura);
    const io = new IntersectionObserver(([e]) => { visto = e.isIntersecting; regola(); });
    misura();
    ro.observe(canvas);
    io.observe(canvas);
    document.addEventListener('visibilitychange', regola);
    addEventListener('hashchange', regola);
    regola();
    return () => {
        cancelAnimationFrame(giro);
        ro.disconnect(); io.disconnect();
        document.removeEventListener('visibilitychange', regola);
        removeEventListener('hashchange', regola);
    };
}

/* ─── La neve sulle lettere ────────────────────────────────────────────── */

/**
 * Le scritte su cui la neve si posa, oltre alla copertina: grandi, e quasi
 * tutte a solo contorno. Provata anche sui titoli delle card, e tolta: sulle
 * lettere piccole e piene mangia la parte alta e si leggono peggio.
 */
const TITOLI = [
    '.section-header .section-title', '.mc-seed', '.st-rank-number',
    '.th-name', '.live-field-week',
].join(',');

/* Le card con un cumulo di neve nell'angolo. Niente di quello che Live e Game
   Day riscrivono a ogni aggiornamento: sparirebbe e tornerebbe ogni volta. */
const CARD = [
    '.mosaic .mosaic-card:not(.mc-hero)', '.teams-card', '.tix', '.cl-sq',
    '.st-leader-panel', '.bento-cell', '.team-alltime-panel', '.ng-xi .ng-team',
    '.pm-block:not(.pm-dialog *, .nh-cap, .nh-cap *)', '.of-rosa', '.matchup-card', '#draftgrades .mosaic-card',
].join(',');
/* Sotto questa misura una lettera non regge la neve: si vedrebbe una macchia. */
const CORPO_MINIMO = 22;

/**
 * Le lettere di un titolo, riga per riga, in coordinate di `host` (l'elemento
 * che porta il canvas). `giu` = scritta verticale che si legge dal basso, come
 * il titolo di sezione su schermo largo.
 */
function righe(el, host) {
    const o = host.getBoundingClientRect();
    // Le card entrano con un'animazione: i rettangoli vanno riportati a misura piena.
    const s = o.width / host.offsetWidth || 1;
    const x0 = o.left + host.clientLeft * s, y0 = o.top + host.clientTop * s;
    const giu = getComputedStyle(el).writingMode.startsWith('vertical');
    const penna = document.createElement('canvas').getContext('2d');
    const out = [];
    const passi = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let nodo = passi.nextNode(); nodo; nodo = passi.nextNode()) {
        const st = getComputedStyle(nodo.parentElement);
        const corpo = parseFloat(st.fontSize);
        if (!nodo.data.trim() || corpo < CORPO_MINIMO || nodo.parentElement.closest('svg')) continue;
        const font = penna.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        const m = penna.measureText('H');
        const quota = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
        for (let i = 0; i < nodo.data.length; i++) {
            const c = nodo.data[i];
            if (!c.trim()) continue;
            const r = document.createRange();
            r.setStart(nodo, i); r.setEnd(nodo, i + 1);
            const b = r.getBoundingClientRect();
            if (!b.width || !b.height) continue;
            const l = {
                c: st.textTransform === 'uppercase' ? c.toUpperCase() : c,
                x: (b.left - x0) / s, y: (b.top - y0) / s, w: b.width / s, h: b.height / s,
            };
            // Da dove parte la penna: la linea di base, dentro il rettangolo del font.
            l.px = giu ? l.x + quota * l.w : l.x;
            l.py = giu ? l.y + l.h : l.y + quota * l.h;
            const linea = giu ? l.px : l.py;
            let riga = out.find(q => Math.abs(q.linea - linea) < corpo * 0.4);
            if (!riga) out.push(riga = { linea, corpo, font, giu, lettere: [] });
            riga.corpo = Math.max(riga.corpo, corpo);
            riga.lettere.push({ ...l, font });
        }
    }
    return out;
}

/**
 * Le cime di una riga: per ogni colonna il primo pixel pieno dall'alto. Torna
 * i tratti su cui la neve puo' stare — abbastanza piani e larghi. Le scritte
 * piccole si guardano al doppio, o le gambe delle lettere sono di cinque pixel.
 */
function cime(riga, box) {
    const k = riga.corpo < 80 ? 2 : 1;
    const w = Math.ceil(box.w * k), h = Math.ceil(box.h * k);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    for (const l of riga.lettere) {
        ctx.setTransform(k, 0, 0, k, (l.px - box.x) * k, (l.py - box.y) * k);
        if (riga.giu) ctx.rotate(-Math.PI / 2);
        ctx.font = l.font;
        ctx.fillText(l.c, 0, 0);
    }
    const px = ctx.getImageData(0, 0, w, h).data;
    const top = new Array(w).fill(null);
    for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
            if (px[(y * w + x) * 4 + 3] > 128) { top[x] = y; break; }
        }
    }
    const tratti = [];
    let t = [];
    const chiudi = () => { if (t.length >= 7) tratti.push(t); t = []; };
    for (let x = 0; x < w; x++) {
        // Su una colonna troppo ripida (il fianco della A) la neve scivola.
        // Pendenza misurata a cavallo della colonna, o il bordo seghettato inganna.
        const prima = top[x - 3] ?? top[x], poi = top[x + 3] ?? top[x];
        const ripida = top[x] == null || (Math.abs(poi - prima) > 5 && Math.abs(poi - prima) < 14);
        if (ripida || (t.length && Math.abs(top[x] - t[t.length - 1].y) > 2)) chiudi();
        if (!ripida) t.push({ x, y: top[x] });
    }
    chiudi();
    // Sulle lettere tonde i pixel fanno i gradini: la neve segue la media.
    return tratti.map(tr => tr.map((p, i) => {
        const v = tr.slice(Math.max(0, i - 3), i + 4);
        return { x: p.x / k, y: v.reduce((s, q) => s + q.y, 0) / v.length / k };
    }));
}

const CAPPELLO = `
<svg class="nt-hat" viewBox="0 0 100 84" aria-hidden="true">
    <path d="M12 62C16 34 34 8 60 6c20-1 32 14 34 34-9-9-18-12-26-8 8 9 14 19 16 30Z" fill="#d3142a"/>
    <path d="M68 32c8-4 17-1 26 8-1-6-2-11-5-16-8-4-16-2-21 8Z" fill="#9c0d1f"/>
    <circle cx="93" cy="45" r="8.5" fill="#fff"/>
    <rect x="4" y="58" width="88" height="19" rx="9.5" fill="#fff"/>
</svg>`;

/**
 * Posa la neve su un titolo. `cappello` mette anche il cappello sull'ultima
 * lettera della prima riga (solo la copertina). Torna il canvas, o null.
 *
 * Il canvas sta nel genitore e non dentro il titolo: diversi titoli tagliano
 * quello che sporge, o sono ruotati — e la neve deve cadere dall'alto.
 */
function innevaScritta(el, { cappello = false, piano = true } = {}) {
    const giu = getComputedStyle(el).writingMode.startsWith('vertical');
    const host = giu ? el.closest('.section-inner') : el.parentElement;
    if (!acceso() || !host || !el.offsetWidth) return null;
    const linee = righe(el, host);
    if (!linee.length) return null;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    const tutte = linee.flatMap(q => q.lettere);
    const margine = Math.ceil(Math.max(...linee.map(q => q.corpo)) * 0.3);
    const x = Math.min(...tutte.map(l => l.x)) - margine, y = Math.min(...tutte.map(l => l.y)) - margine;
    const box = {
        x, y,
        w: Math.max(...tutte.map(l => l.x + l.w)) + margine - x,
        h: Math.max(...tutte.map(l => l.y + l.h)) + margine - y,
    };

    let mucchi = [];
    linee.forEach((q, i) => {
        const tratti = cime(q, box);
        // Sulle scritte piccole la neve e' in proporzione un po' piu' alta, o
        // non si vede; su quelle enormi ha un tetto.
        const alta = Math.min(17, Math.max(3, q.corpo * (q.corpo < 60 ? 0.1 : 0.075)));
        let salta = () => false;
        if (cappello && i === 0) {
            // Sulla punta vera dell'ultima lettera, e li' sotto niente neve.
            const a = q.lettere[q.lettere.length - 1];
            const mezzo = a.x + a.w / 2, mio = (tr) => Math.abs((tr[0].x + tr[tr.length - 1].x) / 2 + box.x - mezzo) < q.corpo * 0.3;
            const vetta = Math.min(...tratti.filter(mio).flatMap(tr => tr.map(p => p.y)), a.py - box.y - q.corpo * 0.7);
            const largo = q.corpo * 0.46;
            host.insertAdjacentHTML('beforeend', CAPPELLO);
            host.lastElementChild.style.cssText = `width:${largo}px;left:${mezzo - largo * 0.46}px;top:${vetta + box.y - largo * 0.62}px`;
            salta = mio;
        }
        mucchi = mucchi.concat(tratti.filter(tr => !salta(tr)).map(tr => ({ tr, alta, seme: Math.random() * 9 })));
    });

    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cv = document.createElement('canvas');
    cv.className = 'nt-caps';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(box.w * dpr); cv.height = Math.round(box.h * dpr);
    cv.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
    const ctx = cv.getContext('2d');
    host.append(cv);

    // Su una scritta piena l'orlo cola meno: coprirebbe la lettera.
    const piena = !cappello && !parseFloat(getComputedStyle(el).webkitTextStrokeWidth);
    const cola = piena ? 0.18 : 0.45;
    const sagoma = ({ tr, alta, seme }, p) => {
        const n = tr.length, da = tr[0].x, a = tr[n - 1].x, lungo = a - da;
        // Un tratto stretto regge poca neve: il mucchio e' tondo, non un muro.
        const cresta = Math.min(alta, lungo * 0.32) * p;
        const onda = 15 / alta;     // le gobbe seguono la misura della scritta
        const alt = (q) => {
            const bordo = Math.min(1, Math.min(q.x - da, a - q.x) / Math.max(2, alta * 1.1));
            return cresta * Math.sqrt(Math.max(0, bordo * (2 - bordo))) * (0.8 + 0.2 * Math.sin(q.x * 0.075 * onda + seme));
        };
        ctx.beginPath();
        ctx.moveTo(da - 0.8, tr[0].y + 0.8);
        for (const q of tr) ctx.lineTo(q.x, q.y - alt(q));
        ctx.lineTo(a + 0.8, tr[n - 1].y + 0.8);
        // Sotto, l'orlo che cola appena sulla lettera.
        for (let i = n - 1; i >= 0; i--) {
            ctx.lineTo(tr[i].x, tr[i].y + (0.8 + Math.max(0, Math.sin(tr[i].x * 0.13 * onda + seme)) * cresta * cola));
        }
        ctx.closePath();
    };
    const dipingi = (p) => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, box.w, box.h);
        for (const m of mucchi) {
            // L'ombra azzurrina sotto l'orlo: senza, su una scritta bianca la
            // neve bianca non si stacca.
            ctx.save();
            ctx.translate(0, Math.max(0.8, m.alta * 0.13));
            sagoma(m, p);
            ctx.fillStyle = '#8fa8c8';
            ctx.fill();
            ctx.restore();
            sagoma(m, p);
            ctx.fillStyle = '#fbfdff';
            ctx.fill();
            // Sul fondo chiaro serve anche il contorno.
            if (chiaro() && !cappello) { ctx.lineWidth = 0.7; ctx.strokeStyle = '#8fa8c8'; ctx.stroke(); }
        }
    };
    if (!piano || fermo()) { dipingi(1); return cv; }
    // Si posa piano: sei secondi, piu' in fretta all'inizio.
    const via = performance.now();
    const passo = (t) => {
        if (!cv.isConnected) return;
        const p = Math.min(1, Math.max(0, (t - via) / 6000));
        dipingi(1 - (1 - p) ** 2);
        if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    return cv;
}

/**
 * Tiene innevati i titoli di tutto il sito. Le sezioni si disegnano quando si
 * aprono e molte si ridisegnano da sole, quindi si guarda il DOM: titolo nuovo
 * → aspetta di vedersi → neve; titolo che cambia misura o posto → si rifa'
 * senza animazione; titolo sparito → via il suo canvas.
 */
function innevaTitoli() {
    const noti = new Map();      // titolo → { cv, firma, visto }
    const firma = (el) => {
        const giu = getComputedStyle(el).writingMode.startsWith('vertical');
        const h = (giu ? el.closest('.section-inner') : el.parentElement)?.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return h ? [r.width, r.height, r.left - h.left, r.top - h.top].map(Math.round).join() + el.textContent : '';
    };
    const posa = (el, st, piano) => {
        st.cv?.remove();
        st.cv = innevaScritta(el, { piano });
        st.firma = firma(el);
    };
    const io = new IntersectionObserver((voci) => {
        for (const v of voci) {
            const st = noti.get(v.target);
            if (!v.isIntersecting || !st || st.visto) continue;
            st.visto = true;
            posa(v.target, st, true);
        }
    });
    let viste = 0;
    const posaCumulo = (card) => {
        if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        const d = document.createElement('i');
        d.className = `nt-drift${card.dataset.nt === '1' ? ' nt-drift--dx' : ''}`;
        d.setAttribute('aria-hidden', 'true');
        card.append(d);
    };
    const giro = () => {
        if (!acceso()) return;
        for (const [el, st] of noti) {
            if (el.isConnected) {
                // Sparito e tornato (la sezione nascosta) non e' cambiato.
                if (st.visto && el.offsetWidth && (st.firma !== firma(el) || !st.cv?.isConnected)) posa(el, st, false);
                continue;
            }
            st.cv?.remove();
            io.unobserve(el); ro.unobserve(el);
            noti.delete(el);
        }
        // Un terzo a sinistra, un terzo a destra, un terzo niente: su tutte
        // sembrerebbe un bordo, non neve.
        document.querySelectorAll(CARD).forEach((card) => {
            // Deciso una volta per card: contandole da capo a ogni giro, il
            // resto cambierebbe e alla fine ce l'avrebbero tutte.
            if (!card.dataset.nt) { card.dataset.nt = String(viste++ % 3); if (card.dataset.nt !== '2') posaCumulo(card); }
        });
        for (const el of document.querySelectorAll(TITOLI)) {
            if (noti.has(el)) continue;
            noti.set(el, { cv: null, firma: '', visto: false });
            io.observe(el); ro.observe(el);
        }
    };
    let attesa = 0;
    const presto = () => { if (acceso() && !attesa) attesa = setTimeout(() => { attesa = 0; giro(); }, 500); };
    const ro = new ResizeObserver(presto);
    new MutationObserver(presto).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
    addEventListener('resize', presto);
    addEventListener('hashchange', presto);
    // Il contorno della neve cambia col tema.
    addEventListener('topina:theme', () => { for (const [el, st] of noti) if (st.visto && el.offsetWidth) posa(el, st, false); else st.firma = ''; });
    giro();
}

/* ─── Avvio ────────────────────────────────────────────────────────────── */

let smontaCopertina = null;

function vestiCopertina() {
    const hero = document.querySelector('#home-showcase .mc-hero');
    if (!acceso() || !hero || hero.dataset.natale) return;
    hero.dataset.natale = '1';
    smontaCopertina?.();
    const cv = document.createElement('canvas');
    cv.className = 'nt-hero-snow';
    cv.setAttribute('aria-hidden', 'true');
    hero.prepend(cv);
    const ferma = fermo() ? () => { } : nevica(cv, {
        quanti: () => (telefono() ? 34 : 90),
        colore: () => '#fff',
        attiva: () => document.getElementById('home')?.classList.contains('active') !== false,
    });
    const h1 = hero.querySelector('.mc-wordmark');
    let larga = 0, attesa = 0;
    // Anche al primo giro: ResizeObserver chiama subito, e di nuovo quando la
    // home torna a schermo (da display:none la scritta misura zero).
    const ro = new ResizeObserver(() => {
        if (h1.offsetWidth === larga) return;
        larga = h1.offsetWidth;
        clearTimeout(attesa);
        if (larga) attesa = setTimeout(async () => {
            await document.fonts?.ready;
            h1.parentElement.querySelectorAll('.nt-caps, .nt-hat').forEach(e => e.remove());
            innevaScritta(h1, { cappello: true });
        }, 250);
    });
    ro.observe(h1);
    smontaCopertina = () => { ferma(); ro.disconnect(); };
}

export function avviaNatale() {
    const vetrina = document.getElementById('home-showcase');
    if (vetrina) {
        vestiCopertina();
        new MutationObserver(vestiCopertina).observe(vetrina, { childList: true });
    }
    Promise.resolve(document.fonts?.ready).then(innevaTitoli);
    soloNeve();
}

/** I fiocchi che cadono sulla pagina, una volta sola. */
export function soloNeve() {
    if (fermo() || document.querySelector('.nt-snow')) return;
    const cv = document.createElement('canvas');
    cv.className = 'nt-snow';
    cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    nevica(cv, {
        quanti: () => (telefono() ? 28 : 75),
        colore: () => (chiaro() ? '#9fb4cf' : '#fff'),
    });
}

/**
 * Il Natale cede ai playoff (home-v2, `temaDiFase`): toglie la classe, che
 * ferma da sola neve e osservatori, e smonta tutto quello che aveva posato.
 */
export function spegniNatale() {
    document.documentElement.classList.remove('natale');
    smontaCopertina?.();
    document.querySelectorAll('.nt-snow, .nt-hero-snow, .nt-caps, .nt-hat, .nt-drift').forEach(e => e.remove());
}
