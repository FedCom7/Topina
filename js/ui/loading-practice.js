/**
 * Topina League — il caricamento a pagina intera: l'allenamento pregame.
 *
 * Una sezione che si apre vuota non ha niente da far vedere, e uno spinner da
 * 84px in mezzo a uno schermo nero e' un francobollo nel nulla. Qui lo spazio
 * si riempie con quello che succede in campo un'ora prima del kickoff: ogni
 * reparto alla sua postazione, tutti insieme, nessuno fermo.
 *
 * Le postazioni (`STAZIONI`):
 *   route   — tre QB in fila (lancia quello davanti, maglia rossa) e una fila
 *             di ricevitori; il ritorno lo prende il WR accanto ai QB.
 *   punt    — long snapper → punter → returner, che riceve il calcio alto e
 *             butta la palla nel mucchio.
 *   fg      — snapper → holder → kicker, palla fra i pali che gira su se stessa.
 *   linea   — OL contro DL, due coppie: stance, scatto, mani, si rimettono giu'.
 *   db      — backpedal, break sulla palla del coach, ritorno.
 *   catch   — due QB che si lanciano la palla, ognuno con un WR che riceve.
 *   ladder  — i RB nella scaletta dell'agilita', in fila, con la palla in mano.
 *
 * L'omino e' lo stesso rig degli spinner (js/ui/spinner.js): tratto 4.6, testa
 * r 3.5, coscia e stinco 6.5, braccio 6 + avambraccio 5.5, busto 11.7. Li'
 * il movimento e' CSS scritto a mano per due figure; qui le figure sono
 * trenta, e le pose si CALCOLANO: ogni postazione e' una funzione pura del
 * tempo. Due conseguenze volute:
 *   - il banco di prova puo' fermare e scorrere la scena (`el.__practice`);
 *   - una palla in volo parte esattamente dalla mano di chi la lancia e arriva
 *     esattamente nelle mani di chi la prende, perche' entrambe le posizioni
 *     si ricavano dalla stessa funzione che disegna l'omino in quell'istante.
 *
 * LANCI E CORSE SONO QUELLI DEGLI SPINNER, non pose nuove: la tabella del
 * lancio di scripts/gen-pass-loader.py con le sue curve (la frustata
 * accelera fino al rilascio e frena dopo), i suoi tempi (0.58 s dal via al
 * rilascio, presa al 33%), l'impugnatura col muso sul bersaglio e il volo a
 * 25 gradi; le curve di coscia, stinco e braccio del corridore (tl-run-* in
 * main.css). Unica differenza voluta: qui le braccia vanno in controtempo con
 * la gamba dello stesso lato, nello spinner `run` sono in fase. Ritoccando gli
 * spinner si ritocca anche qui (`LANCIO_TAB`, `COSCIA_CORSA`…).
 *
 * I piedi toccano terra da soli: l'anca si mette all'altezza del punto piu'
 * basso fra ginocchia e piedi (`giunti`). Per questo nelle pose si scrivono
 * solo angoli, mai altezze — anche l'holder in ginocchio.
 *
 * DISPOSIZIONE: righe giustificate. Si riempie una riga con le postazioni che
 * ci stanno (la prima che entra, nell'ordine di `SCALETTA`), si distribuisce
 * lo spazio avanzato fra loro e poi fra le righe. Una postazione su due e'
 * specchiata. Ne esce un campo pieno da bordo a bordo, uniforme ma non in
 * griglia: il "casino ordinato" dell'allenamento vero.
 */

const NS = 'http://www.w3.org/2000/svg';
const DEG = Math.PI / 180;
const COSCIA = 6.5, STINCO = 6.5, BUSTO = 11.7, BRACCIO = 6, AVAMB = 5.5, COLLO = 5.9;

/* ── matematica minima ─────────────────────────────────────────────────── */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const tratto = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
const liscio = (k) => k * k * (3 - 2 * k);
const mod = (a, n) => ((a % n) + n) % n;

/* Angoli in gradi, 0 = verso il basso, positivo = verso dove guarda la
   figura. Gli arti sono in coordinate di MONDO, non relative al busto: si
   scrivono pose leggibili ("braccio in avanti a 90°") senza fare conti.
   ATTENZIONE: negli spinner la convenzione e' l'opposta (rotazione positiva =
   arto verso dietro) e le braccia sono figlie del busto. La traduzione sta
   tutta in `tabella()` e `passo()`: chi copia numeri da main.css o da
   scripts/gen-pass-loader.py passa da li'. */
const TESTA = -7.4;   // la testa sopra la spalla, appena avanti: (25.3, 8.2) contro (24, 14) negli spinner
const IN_PIEDI = { L: 16, h: TESTA, tA: 12, sA: -4, tB: -12, sB: -6, aA: 6, fA: 22, aB: -6, fB: 26, lift: 0 };
const P = (o) => ({ ...IN_PIEDI, ...o });

// le pose ricorrenti che NON vengono dagli spinner (snap, punt, stance)
const CESTO = { L: 18, tA: 12, sA: -22, tB: -6, sB: -18, aA: 52, fA: 78, aB: 46, fB: 84 };
// dal corridore (main.css, tl-run-arm/forearm): mani sulla palla al 48%,
// palla stretta al petto dal 72%
const PRESA_CORSA = { aA: 79, fA: 78, aB: 72, fB: 70 };
const AL_PETTO = { aA: 4, fA: 107, aB: -2, fB: 100 };

/** Mescola due pose numero per numero. */
function misto(a, b, k) {
    const o = { ...a };
    for (const key in b) {
        o[key] = (typeof a[key] === 'number' && typeof b[key] === 'number') ? lerp(a[key], b[key], k) : (k < 0.5 ? a[key] : b[key]);
    }
    return o;
}

/** Fotogrammi chiave: [[u, posa], ...] con l'interpolazione morbida. */
function chiave(u, fotogrammi) {
    if (u <= fotogrammi[0][0]) return fotogrammi[0][1];
    for (let i = 1; i < fotogrammi.length; i++) {
        const [u1, p1] = fotogrammi[i];
        if (u <= u1) {
            const [u0, p0] = fotogrammi[i - 1];
            return misto(p0, p1, liscio((u - u0) / (u1 - u0)));
        }
    }
    return fotogrammi[fotogrammi.length - 1][1];
}

/* Le curve CSS, per interpolare come interpola il browser fra i keyframe
   degli spinner: stesse pose E stesso modo di passare dall'una all'altra. */
function bezier(x1, y1, x2, y2) {
    return (x) => {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        let t = x;
        for (let i = 0; i < 8; i++) {
            const e = 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3 - x;
            const de = 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
            if (Math.abs(de) < 1e-6) break;
            t = clamp(t - e / de, 0, 1);
        }
        return 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
    };
}
const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1);
const EASE_IN = bezier(0.45, 0, 0.9, 0.35);    // la frustata accelera fino al rilascio…
const EASE_OUT = bezier(0.1, 0.7, 0.3, 1);     // …e frena dopo

/** Valore di una tabella {pct: valore} al punto `f`, con l'ease-in-out degli spinner. */
function interpola(tab, f, curve = {}) {
    const ks = Object.keys(tab).map(Number).sort((a, b) => a - b);
    if (f <= ks[0]) return tab[ks[0]];
    for (let i = 1; i < ks.length; i++) {
        if (f <= ks[i]) {
            const a = ks[i - 1], b = ks[i];
            const e = (curve[a] || EASE_IN_OUT)((f - a) / (b - a));
            return tab[a] + (tab[b] - tab[a]) * e;
        }
    }
    return tab[ks[ks.length - 1]];
}

/* ── il lancio: la tabella della scena `pass` ────────────────────────────
   Copiata da scripts/gen-pass-loader.py (POSES), figura che guarda a destra,
   ciclo intero: 0-50 lancia, 50-100 riceve. Se si ritocca la' si ritocca
   qui. Dello spostamento del corpo si tiene solo la x: l'altezza la decidono
   i piedi a terra (`giunti`). */
const LANCIO_TAB = {
    shift: { 0: -0.5, 8: -1.2, 13: -0.8, 15: 0.8, 18: 3, 22: 3.4, 30: 3.6, 42: 1.0, 50: -0.5, 62: -0.5, 75: -0.5, 83: -0.5, 88: -0.5, 92: -0.5, 100: -0.5 },
    turn: { 0: -4, 8: -6, 13: -7, 15: -2, 18: 6, 22: 8, 30: 8, 42: 2, 50: -4, 62: -4, 75: 2, 83: 5, 88: 0, 92: -2, 100: -4 },
    'arm-throw': { 0: 19, 8: 60, 13: 81, 15: 125, 18: 251, 22: 285, 30: 349, 42: 379, 50: 379, 62: 372, 75: 340, 83: 306, 88: 330, 92: 382, 100: 379 },
    'forearm-throw': { 0: -116, 8: -200, 13: -256, 15: -275, 18: -387, 22: -380, 30: -307, 42: -476, 50: -476, 62: -472, 75: -466, 83: -451, 88: -465, 92: -489, 100: -476 },
    'arm-off': { 0: 12, 8: -20, 13: -60, 15: -75, 18: 10, 22: 35, 30: 30, 42: 14, 50: 12, 62: 6, 75: -34, 83: -45, 88: -14, 92: 28, 100: 12 },
    'forearm-off': { 0: -104, 8: -70, 13: -40, 15: -35, 18: -120, 22: -130, 30: -125, 42: -108, 50: -104, 62: -100, 75: -80, 83: -97, 88: -115, 92: -133, 100: -104 },
    'thigh-a': { 0: -12, 8: -16, 13: -30, 15: -34, 18: -26, 22: -24, 30: -22, 42: -14, 50: -12, 62: -14, 75: -18, 83: -36, 88: -24, 92: -18, 100: -12 },
    'shin-a': { 0: 4, 8: 14, 13: 26, 15: 20, 18: 8, 22: 5, 30: 3, 42: 4, 50: 4, 62: 6, 75: 12, 83: 46, 88: 20, 92: 12, 100: 4 },
    'thigh-b': { 0: 12, 8: 14, 13: 16, 15: 20, 18: 26, 22: 42, 30: 55, 42: 10, 50: 12, 62: 13, 75: 14, 83: 26, 88: 18, 92: 14, 100: 12 },
    'shin-b': { 0: 6, 8: 4, 13: 6, 15: 14, 18: 22, 22: 34, 30: 44, 42: 14, 50: 6, 62: 10, 75: 16, 83: 28, 88: 20, 92: 16, 100: 6 },
};
const FRUSTA = new Set(['shift', 'turn', 'arm-throw', 'forearm-throw', 'thigh-a', 'thigh-b', 'shin-b']);
const CURVE_FRUSTA = { 15: EASE_IN, 18: EASE_OUT };
const CICLO = 3.2;                       // secondi, come lo spinner
const T_RILASCIO = 0.18 * CICLO;         // dal via del lancio alla palla che parte
const T_PRESA_PRIMA = 0.08 * CICLO;      // da 75% (mani pronte) a 83% (presa)
const T_PRESA_DOPO = 0.17 * CICLO;       // da 83% a 100% (stretta al petto)

/* La posa della tabella al `pct`, tradotta nel rig di qui.
   Due destrimani: chi guarda a destra lancia col braccio LONTANO (B), chi
   guarda a sinistra col VICINO (A) — la stessa disposizione dello spinner,
   l'unica possibile per due destrimani che si guardano. */
function tabella(pct, d) {
    const f = mod(pct, 100) || (pct > 0 ? 100 : 0);
    const v = (n) => interpola(LANCIO_TAB[n], f, FRUSTA.has(n) ? CURVE_FRUSTA : {});
    const turn = v('turn');
    const lancio = { a: -(turn + v('arm-throw')), f: -v('forearm-throw') };
    const libero = { a: -(turn + v('arm-off')), f: -v('forearm-off') };
    const [A, B] = d > 0 ? [libero, lancio] : [lancio, libero];
    return {
        L: 20 + turn, h: TESTA, lift: 0, dx: v('shift'),
        tA: -v('thigh-a'), sA: -v('shin-a'), tB: -v('thigh-b'), sB: -v('shin-b'),
        aA: A.a, fA: A.f, aB: B.a, fB: B.f,
    };
}
const manoDelLancio = (j) => (j.d > 0 ? j.manoB : j.manoA);

/** Il lancio, `s` secondi dopo il via (0 → 1.6 s, cioe' 0% → 50% dello spinner). */
function lancia(s, x, gy, d) {
    return { ...tabella(clamp(s / CICLO * 100, 0, 50), d), x, gy, d };
}

/* La presa, `s` secondi rispetto all'istante in cui la palla arriva (negativo
   prima). Dalla posa `prima` si passa alle mani pronte (75%) nell'ultimo
   quarto di secondo, poi presa (83%) e stretta (100%). */
function riceve(s, x, gy, d, prima) {
    const pronte = -T_PRESA_PRIMA;
    if (prima && s < pronte) {
        const k = liscio(tratto(s, pronte - 0.25, pronte));
        return { ...misto(prima, tabella(75, d), k), x, gy, d };
    }
    return { ...tabella(clamp(83 + s / CICLO * 100, 75, 100), d), x, gy, d };
}

/* ── la corsa: le curve del corridore (main.css, tl-run-*) ───────────────
   Coscia ±40°, stinco con le sue quattro pose (stacco dietro quasi steso,
   tallone al sedere, ginocchio alto, gamba che si distende), gomito chiuso,
   busto a 20° e il rimbalzo di 1.4 a ogni appoggio. `k` scala l'ampiezza
   per le corsette, non cambia le pose.
   `fase` si ricava dalla strada fatta (strada / falcata), non dal tempo:
   cosi' le gambe vanno alla velocita' dei piedi e si fermano con loro.
   Le braccia vanno in controtempo con la gamba dello STESSO lato, come si
   corre. */
const COSCIA_CORSA = { 0: 40, 0.5: -42, 1: 40 };
const STINCO_CORSA = { 0: 20, 0.25: 110, 0.5: 60, 0.75: 5, 1: 20 };
const BRACCIO_CORSA = { 0: 35, 0.5: -35, 1: 35 };
function passo(fase, k = 1) {
    const f = mod(fase, 1), g = mod(fase + 0.5, 1);
    const st = (x) => 5 + k * (interpola(STINCO_CORSA, x) - 5);
    return {
        tA: -k * interpola(COSCIA_CORSA, f), sA: -st(f),
        tB: -k * interpola(COSCIA_CORSA, g), sB: -st(g),
        aA: -k * interpola(BRACCIO_CORSA, g), fA: 85,
        aB: -k * interpola(BRACCIO_CORSA, f), fB: 80,
        L: 16 + 4 * k, h: TESTA, lift: 1.4 * k * (0.5 - 0.5 * Math.cos(4 * Math.PI * f)),
    };
}

/** Le articolazioni di una posa, in coordinate della postazione. */
function giunti(p) {
    const d = p.d || 1;
    const v = (a, l) => [d * Math.sin(a * DEG) * l, Math.cos(a * DEG) * l];
    const kA = v(p.tA, COSCIA), sA = v(p.tA + p.sA, STINCO);
    const kB = v(p.tB, COSCIA), sB = v(p.tB + p.sB, STINCO);
    const pA = [kA[0] + sA[0], kA[1] + sA[1]], pB = [kB[0] + sB[0], kB[1] + sB[1]];
    const basso = Math.max(kA[1], pA[1], kB[1], pB[1]);
    const anca = [p.x + d * (p.dx || 0), p.gy - (p.lift || 0) - basso];
    const add = (o, w) => [o[0] + w[0], o[1] + w[1]];
    const spalla = [anca[0] + d * Math.sin(p.L * DEG) * BUSTO, anca[1] - Math.cos(p.L * DEG) * BUSTO];
    const testa = [spalla[0] + d * Math.sin((p.L + p.h) * DEG) * COLLO, spalla[1] - Math.cos((p.L + p.h) * DEG) * COLLO];
    const gA = add(spalla, v(p.aA, BRACCIO)), gB = add(spalla, v(p.aB, BRACCIO));
    return {
        d, anca, spalla, testa,
        ginA: add(anca, kA), piedeA: add(anca, pA), ginB: add(anca, kB), piedeB: add(anca, pB),
        gomA: gA, manoA: add(gA, v(p.aA + p.fA, AVAMB)),
        gomB: gB, manoB: add(gB, v(p.aB + p.fB, AVAMB)),
        terra: p.gy, lift: p.lift || 0,
    };
}
const mani = (j) => [(j.manoA[0] + j.manoB[0]) / 2, (j.manoA[1] + j.manoB[1]) / 2];

/* ── il calcio (field goal e kickoff) ─────────────────────────────────────
   In secondi rispetto all'impatto (0). La gamba che calcia e' la VICINA (A).
   L'ultimo appoggio e' lungo; il piede d'appoggio arriva accanto alla palla
   mentre la gamba che calcia si carica col tallone al sedere; poi l'anca
   porta avanti il GINOCCHIO con lo stinco ancora dietro, e solo all'ultimo
   lo stinco scatta dritto. E' la stessa frustata del lancio, e ha le stesse
   due curve: accelera fino all'impatto, frena dopo. Il braccio opposto va in
   fuori per l'equilibrio, il busto si apre all'indietro nel follow-through,
   e il piede d'appoggio si stacca in un saltello. */
const CALCIO_TAB = {
    tA: { '-0.34': -30, '-0.22': -42, '-0.08': 10, 0: 48, 0.14: 112, 0.36: 30, 0.7: 12 },
    sA: { '-0.34': -60, '-0.22': -112, '-0.08': -112, 0: -12, 0.14: -4, 0.36: -20, 0.7: -4 },
    tB: { '-0.34': 25, '-0.22': 12, '-0.08': 4, 0: -2, 0.14: -6, 0.36: -14, 0.7: -12 },
    sB: { '-0.34': -8, '-0.22': -6, '-0.08': -4, 0: -2, 0.14: -4, 0.36: -10, 0.7: -6 },
    L: { '-0.34': 16, '-0.22': 8, '-0.08': 4, 0: 0, 0.14: -14, 0.36: 8, 0.7: 16 },
    aA: { '-0.34': -20, '-0.22': -45, '-0.08': -40, 0: -50, 0.14: -55, 0.36: -10, 0.7: 6 },
    fA: { '-0.34': 40, '-0.22': 20, '-0.08': 20, 0: 20, 0.14: 20, 0.36: 30, 0.7: 22 },
    aB: { '-0.34': 30, '-0.22': 95, '-0.08': 100, 0: 105, 0.14: 112, 0.36: 40, 0.7: -6 },
    fB: { '-0.34': 40, '-0.22': 0, '-0.08': 0, 0: 0, 0.14: 4, 0.36: 30, 0.7: 26 },
    lift: { '-0.34': 0, '-0.08': 0, 0: 0.5, 0.14: 3, 0.36: 0, 0.7: 0 },
};
const CURVE_CALCIO = { '-0.08': EASE_IN, 0: EASE_OUT };
const CALCIO_DA = -0.34, CALCIO_A = 0.7;
function interpolaT(tab, s, curve) {
    const ks = Object.keys(tab).map(Number).sort((a, b) => a - b);
    if (s <= ks[0]) return tab[String(ks[0])] ?? tab[ks[0]];
    for (let i = 1; i < ks.length; i++) {
        if (s <= ks[i]) {
            const a = ks[i - 1], b = ks[i];
            const va = tab[String(a)] ?? tab[a], vb = tab[String(b)] ?? tab[b];
            return va + (vb - va) * (curve[String(a)] || EASE_IN_OUT)((s - a) / (b - a));
        }
    }
    return tab[String(ks[ks.length - 1])];
}
/** La posa del calcio a `s` secondi dall'impatto (da -0.34 a 0.7). */
function calcio(s) {
    const o = { h: TESTA, dx: 0 };
    for (const k in CALCIO_TAB) o[k] = interpolaT(CALCIO_TAB[k], s, CURVE_CALCIO);
    return o;
}
/* Dove sta il piede che calcia, rispetto all'anca, nell'istante dell'impatto:
   serve per mettere il kicker in modo che il piede arrivi SULLA palla. */
const PIEDE_IMPATTO = (() => { const j = giunti({ ...calcio(0), x: 0, gy: 0, d: 1 }); return j.piedeA[0]; })();

/** La parabola di una palla in volo, col muso sempre sulla tangente.
 *  `alta` = altezza dell'apice sopra la retta fra i due punti (punt, calci). */
function volo(da, a, alta, k) {
    const x = lerp(da[0], a[0], k);
    const y = lerp(da[1], a[1], k) - 4 * alta * k * (1 - k);
    const dx = a[0] - da[0], dy = (a[1] - da[1]) - 4 * alta * (1 - 2 * k);
    return { x, y, rot: Math.atan2(dy, dx) / DEG };
}

/* Il passaggio, come nello spinner (`_parabola` in gen-pass-loader.py): parte
   a 25 gradi sopra l'orizzonte, orizzontale a velocita' costante, verticale
   quadratico. L'altezza non si sceglie: viene dall'angolo e dalla distanza. */
const ALFA = 25;
function passaggio(da, a, k) {
    const R = a[0] - da[0];
    const b = -Math.abs(R) * Math.tan(ALFA * DEG);
    const c = (a[1] - da[1]) - b;
    return { x: da[0] + R * k, y: da[1] + b * k + c * k * k, rot: Math.atan2(b + 2 * c * k, R) / DEG };
}
/* Quanto dura un passaggio: lo spinner fa 105 unita' in 0.48 s; i lanci piu'
   lunghi ci mettono di piu', ma non in proporzione (vanno piu' forte). */
const durataPassaggio = (dist) => 0.48 * Math.sqrt(Math.abs(dist) / 105);
// la spirale: cinque giri in 0.48 s, come lo spinner
const GIRI_AL_SECONDO = 5 / 0.48;

/* ── disegno ───────────────────────────────────────────────────────────── */
function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
}
const pt = (a) => a[0].toFixed(1) + ',' + a[1].toFixed(1);

// lo stesso cappello dello spinner (main.css lo accende solo con html.natale)
const CAPPELLO = '<path class="tl-hat-body" d="M22.3 6 Q21.6 3.4 19.6 3.2 Q24.1 -2.4 29.1 5.1 Z" /><line class="tl-hat-fur" x1="22.2" y1="6.1" x2="29.2" y2="5.2" /><circle class="tl-hat-pom" cx="19.6" cy="3.3" r="1.2" />';

/* L'ordine di disegno e' la profondita', come negli spinner: ombra, la palla
   tenuta col braccio LONTANO (sotto tutto l'omino), arti lontani (spenti),
   busto e testa, poi lo SLOT della palla tenuta davanti, poi gli arti vicini.
   Nello slot le braccia le passano davanti, ed e' cio' che la fa sembrare
   stretta invece che appiccicata. */
function nuovoOmino(parent, opz = {}) {
    const g = el('g', { class: 'tp-fig' }, parent);
    const ombra = el('ellipse', { class: 'tp-shadow', rx: 7, ry: 1.5 }, g);
    const dietro = el('g', {}, g);
    const gambaB = el('polyline', { class: 'tp-limb tp-far' }, g);
    const braccioB = el('polyline', { class: 'tp-limb tp-far' }, g);
    const busto = el('line', { class: opz.maglia === 'rossa' ? 'tp-limb tp-redshirt' : 'tp-limb' }, g);
    const testa = el('circle', { class: 'tp-head', r: 3.5 }, g);
    const cappello = el('g', { class: 'tl-hat', 'aria-hidden': 'true' }, g);
    cappello.innerHTML = CAPPELLO;
    const slot = el('g', {}, g);
    const gambaA = el('polyline', { class: 'tp-limb' }, g);
    const braccioA = el('polyline', { class: 'tp-limb' }, g);
    const o = {
        g, slot, dietro, ombra, gy: 0,
        disegna(p) {
            const j = giunti(p);
            o.gy = p.gy;
            ombra.setAttribute('cx', j.anca[0].toFixed(1));
            ombra.setAttribute('cy', j.terra.toFixed(1));
            ombra.setAttribute('rx', (7 - Math.min(3, j.lift)).toFixed(1));
            gambaB.setAttribute('points', pt(j.anca) + ' ' + pt(j.ginB) + ' ' + pt(j.piedeB));
            braccioB.setAttribute('points', pt(j.spalla) + ' ' + pt(j.gomB) + ' ' + pt(j.manoB));
            busto.setAttribute('x1', j.anca[0].toFixed(1)); busto.setAttribute('y1', j.anca[1].toFixed(1));
            busto.setAttribute('x2', j.spalla[0].toFixed(1)); busto.setAttribute('y2', j.spalla[1].toFixed(1));
            testa.setAttribute('cx', j.testa[0].toFixed(1)); testa.setAttribute('cy', j.testa[1].toFixed(1));
            cappello.setAttribute('transform', `translate(${j.testa[0].toFixed(1)} ${j.testa[1].toFixed(1)}) scale(${j.d} 1) translate(-25.8 -8.2)`);
            gambaA.setAttribute('points', pt(j.anca) + ' ' + pt(j.ginA) + ' ' + pt(j.piedeA));
            braccioA.setAttribute('points', pt(j.spalla) + ' ' + pt(j.gomA) + ' ' + pt(j.manoA));
            return j;
        },
    };
    return o;
}

/* La palla: stessa geometria di quella degli spinner (rx 4.2, ry 2.7, quattro
   cuciture). Si sposta di genitore — slot di chi la tiene, oppure lo strato
   in cima alla postazione quando vola — solo quando cambia stato. */
const PRESA_PUNTA = 2.3;   // la mano sta verso la punta VICINA: 1.9 dalle dita, 6.5 di palla che sporge
function nuovaPalla(parent) {
    const g = el('g', { class: 'tp-ball' }, parent);
    el('ellipse', { class: 'tp-ball-body', rx: 4.2, ry: 2.7 }, g);
    const cuciture = el('g', {}, g);
    el('line', { class: 'tp-lace', x1: -2, y1: 0, x2: 2, y2: 0 }, cuciture);
    for (const x of [-1.1, 0, 1.1]) el('line', { class: 'tp-lace', x1: x, y1: -0.6, x2: x, y2: 0.6 }, cuciture);
    return {
        g,
        /* `giro` = giri di spirale fatti. Girando sul proprio asse la sagoma
           della palla non cambia: a muoversi sono le cuciture, che salgono
           sulla faccia, si schiacciano sul bordo e spariscono dietro
           (tl-run-spiral in main.css). */
        metti(dove, x, y, rot, op = 1, giro = 0) {
            if (g.parentNode !== dove) dove.appendChild(g);
            g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)})`);
            g.style.opacity = op < 1 ? String(Math.max(0, op)) : '';
            const a = 2 * Math.PI * giro, c = Math.cos(a);
            if (giro) {
                cuciture.setAttribute('transform', `translate(0 ${(-2.1 * Math.sin(a)).toFixed(2)}) scale(1 ${Math.max(0.08, Math.abs(c)).toFixed(2)})`);
                cuciture.style.opacity = String(Math.max(0, c).toFixed(2));
            } else if (cuciture.style.opacity !== '') {
                cuciture.removeAttribute('transform');
                cuciture.style.opacity = '';
            }
        },
        /* In mano a chi lancia o a chi l'ha appena presa, come nello spinner
           (`palla_in_mano`): fra le due mani (`due` = 1) o nel pugno del lancio
           (`due` = 0), impugnata verso la punta vicina e col MUSO SUL
           BERSAGLIO — chi tiene la palla per lanciarla la punta verso chi la
           ricevera'. Chi guarda a destra la tiene col braccio lontano, quindi
           sta sotto tutto l'omino. */
        tieni(omino, j, mira, due = 1) {
            const m = mani(j), h = manoDelLancio(j);
            const G = [lerp(h[0], m[0], due), lerp(h[1], m[1], due)];
            const dx = mira[0] - G[0], dy = mira[1] - G[1], n = Math.hypot(dx, dy) || 1;
            this.metti(j.d > 0 ? omino.dietro : omino.slot, G[0] + PRESA_PUNTA * dx / n, G[1] + PRESA_PUNTA * dy / n, Math.atan2(dy, dx) / DEG);
        },
        /* Stretta al petto da chi corre, come il corridore: fra le mani, sopra
           il corpo e sotto le braccia, inclinata di 75.5 gradi (tl-run-ball). */
        stringi(omino, j) {
            const m = mani(j);
            this.metti(omino.slot, m[0], m[1], 75.5 * j.d);
        },
        inMano(omino, j) {
            const m = mani(j);
            this.metti(omino.slot, m[0], m[1] - 0.6, -15 * j.d);
        },
    };
}

/* Dov'e' la palla tenuta: la stessa regola di `tieni`, senza disegnare. Serve
   per far partire il volo esattamente da li'. */
function puntoPresa(j, mira, due = 0) {
    const m = mani(j), h = manoDelLancio(j);
    const G = [lerp(h[0], m[0], due), lerp(h[1], m[1], due)];
    const dx = mira[0] - G[0], dy = mira[1] - G[1], n = Math.hypot(dx, dy) || 1;
    return [G[0] + PRESA_PUNTA * dx / n, G[1] + PRESA_PUNTA * dy / n];
}

/* Una palla in volo da `da` ad `a`, fra gli istanti t0 e t1, con la spirale. */
function inVolo(b, s, da, a, t0, t1, t) {
    const k = tratto(t, t0, t1);
    const v = passaggio(da, a, k);
    b.metti(s.cielo, v.x, v.y, v.rot, 1, (t - t0) * GIRI_AL_SECONDO || 0.001);
}

/* Il contesto di una postazione: lo strato delle cose ferme (pali, scaletta,
   mucchio di palloni), quello degli omini (riordinato per profondita') e
   quello delle palle in volo, sopra tutto. */
function postazione(g) {
    const fondo = el('g', {}, g);
    const gente = el('g', {}, g);
    const cielo = el('g', {}, g);
    const omini = [];
    let ordine = '';
    return {
        fondo, cielo,
        omino(opz) { const o = nuovoOmino(gente, opz); omini.push(o); return o; },
        palla() { return nuovaPalla(cielo); },
        // chi sta piu' in basso (gy piu' grande) e' piu' vicino e va disegnato dopo
        profondita() {
            const ord = omini.map((o, i) => [o.gy, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            const firma = ord.map(x => x[1]).join(',');
            if (firma === ordine) return;
            ordine = firma;
            for (const [, i] of ord) gente.appendChild(omini[i].g);
        },
    };
}

/* Una palla ferma, a terra o nel mucchio. */
function pallaFerma(parent, x, y, rot) {
    const b = nuovaPalla(parent);
    b.metti(parent, x, y, rot);
    return b;
}

/* ── le postazioni ─────────────────────────────────────────────────────── */
/* Ognuna dichiara la sua impronta: `w` di larghezza, `h` d'aria sopra la
   terra (le palle alte ne vogliono di piu'), `p` la durata di un giro.
   `monta(s)` crea il disegno e restituisce `aggiorna(t)`. Terra a y = 0,
   la postazione guarda a destra; lo specchio lo decide la disposizione. */

const STAZIONI = {
    /* Tre QB in fila, una fila di quattro ricevitori, e un WR accanto ai QB.
       Lancia sempre il QB DAVANTI: lancia, poi va in fondo alla sua fila
       passando dietro, e gli altri due avanzano di un posto. Il primo della
       fila dei ricevitori corre, si gira, prende, rilancia; la palla di
       ritorno NON la prende il QB — un QB non riceve — ma il WR accanto, che
       la passa in mano al prossimo QB quando arriva davanti. Una palla sola.
       I QB hanno la maglia rossa dell'allenamento: non si toccano.
       Lanci e prese sono quelli dello spinner, coi suoi tempi. Tempi in
       SECONDI. */
    route: {
        w: 300, h: 92, p: 4.8,
        monta(s) {
            const QS = [58, 42, 26], FILA = [124, 110, 96, 82], GY = 5, N = 4, X_PRESA = 268;
            const FX = 68, FGY = 8;                  // il WR accanto ai QB
            const qb = QS.map(() => s.omino({ maglia: 'rossa' }));
            const wr = FILA.map(() => s.omino());
            const feeder = s.omino();
            const palla = s.palla();
            const P_ = this.p;
            const T_DAVANTI = 0.35, T_PRESA_QB = 0.5;                      // il QB arriva e prende la palla dal WR
            const T_VIA = 0.85, T_LANCIO = T_VIA + T_RILASCIO;
            const T_PRESA = T_LANCIO + durataPassaggio(X_PRESA - (QS[0] - 8));
            const T_VIA2 = T_PRESA + T_PRESA_DOPO, T_LANCIO2 = T_VIA2 + T_RILASCIO;
            const T_PRESA_F = T_LANCIO2 + durataPassaggio(X_PRESA - FX);
            const T_CORSA = T_VIA2 + 0.3 * CICLO;
            const STANCE = P({ L: 22, tA: 28, sA: -50, tB: -14, sB: -34, aA: -20, fA: 70, aB: 30, fB: 70 });
            const miraWR = [X_PRESA, -22], miraF = [FX, -24];
            const cammina = (x0, x1, gy, t0, t1, t, d, k = 0.5) => {
                const x = lerp(x0, x1, liscio(tratto(t, t0, t1)));
                return P({ ...passo(Math.abs(x - x0) / 16, k), x, gy, d });
            };

            function posaQB(i, giro, t, tt) {
                const q = mod(i - giro, 3);
                const sosta = (x) => ({ ...tabella(50, 1), L: 16 + Math.sin(tt * 1.7 + i * 2.1) * 1.5, x, gy: 0, d: 1 });
                if (q === 2) return t < 0.4 ? sosta(QS[2]) : sosta(QS[2]);
                if (q === 1) return t < 0.6 ? cammina(QS[2], QS[1], 0, 0.1, 0.6, t, 1) : sosta(QS[1]);
                // q === 0: avanza, prende la palla dal WR, lancia, va in fondo
                if (t < T_DAVANTI) return cammina(QS[1], QS[0], 0, 0, T_DAVANTI, t, 1);
                if (t < T_PRESA_QB + 0.05) return riceve(t - T_PRESA_QB + 0.08 * CICLO * 0.6, QS[0], 0, 1, sosta(QS[0]));
                if (t < T_VIA) {
                    const x = lerp(QS[0], QS[0] - 8, liscio(tratto(t, T_PRESA_QB + 0.05, T_VIA)));
                    return { ...tabella(0, 1), ...pick(passo(-(QS[0] - x) / 12, 0.4), ['tA', 'sA', 'tB', 'sB', 'lift']), x, gy: 0, d: 1 };
                }
                if (t < T_VIA + 1.0) return lancia(t - T_VIA, QS[0] - 8, 0, 1);
                // in fondo alla fila passando DIETRO gli altri due
                if (t < P_ - 0.2) {
                    const k = tratto(t, T_VIA + 1.0, P_ - 0.2);
                    const gy = -7 * Math.sin(Math.PI * k);
                    return { ...cammina(QS[0] - 8, QS[2], 0, T_VIA + 1.0, P_ - 0.2, t, -1), gy };
                }
                return sosta(QS[2]);
            }
            function posaCorsa(t) {
                if (t < 0.3) return { ...STANCE, x: FILA[0], gy: GY, d: 1 };
                const T_ARRIVO = T_PRESA - 0.55;
                if (t < T_ARRIVO) {
                    const k = tratto(t, 0.3, T_ARRIVO);
                    const x = lerp(FILA[0], 262, k * k * (2 - k) * 0.5 + k * 0.5);
                    return P({ ...passo((x - FILA[0]) / 30, 1), x, gy: GY, d: 1 });
                }
                const giro0 = (t) => {
                    const k = tratto(t, T_ARRIVO, T_ARRIVO + 0.25);
                    const x = lerp(262, X_PRESA, liscio(k));
                    return P({ ...passo((x - 262) / 14 + 0.5, 1 - k), x, gy: GY, d: k < 0.5 ? 1 : -1 });
                };
                if (t < T_ARRIVO + 0.25) return giro0(t);
                if (t < T_VIA2) return riceve(t - T_PRESA, X_PRESA, GY, -1, giro0(T_ARRIVO + 0.25));
                if (t < T_CORSA) return lancia(t - T_VIA2, X_PRESA, GY, -1);
                if (t < P_ - 0.08) {
                    // torna in fondo alla fila correndo, nella corsia dietro
                    const k = tratto(t, T_CORSA, P_ - 0.08);
                    const x = lerp(X_PRESA, FILA[3], k);
                    const gy = GY - 9 * liscio(tratto(k, 0, 0.12)) + 9 * liscio(tratto(k, 0.85, 1));
                    const corsa = P({ ...passo((X_PRESA - x) / 30, 1), x, gy, d: -1 });
                    return misto(lancia(0.3 * CICLO, X_PRESA, GY, -1), corsa, liscio(tratto(t, T_CORSA, T_CORSA + 0.2)));
                }
                return P({ x: FILA[3], gy: GY, d: 1 });
            }
            function posaWR(j, giro, t, tt) {
                const q = mod(j - giro, N);
                if (q === 0) return posaCorsa(t);
                const k = tratto(t, 0.1, 0.6);
                const x = lerp(FILA[q], FILA[q - 1], liscio(k));
                if (k > 0 && k < 1) return P({ ...passo((x - FILA[q]) / 22, 0.7), x, gy: GY, d: 1 });
                return P({ x, gy: GY, d: 1, L: 15 + Math.sin(tt * 2.3 + j) * 1.5 });
            }
            /* Il WR accanto: guarda il campo, prende la palla di ritorno, poi
               si gira verso il QB che arriva e gliela mette in mano. */
            const porge = { aA: 62, fA: 12, aB: 56, fB: 16 };
            function posaFeeder(t) {
                if (t < T_PRESA_QB + 0.1) {
                    // porge la palla al QB che arriva (da P_-0.3 del giro prima)
                    return { ...P({ ...porge, L: 18 }), x: FX, gy: FGY, d: -1 };
                }
                if (t < T_PRESA_QB + 0.35) return { ...misto(P({ ...porge }), P({}), liscio(tratto(t, T_PRESA_QB + 0.1, T_PRESA_QB + 0.35))), x: FX, gy: FGY, d: t < T_PRESA_QB + 0.22 ? -1 : 1 };
                if (t < T_PRESA_F + T_PRESA_DOPO) return riceve(t - T_PRESA_F, FX, FGY, 1, P({ x: FX, gy: FGY, d: 1 }));
                const k = liscio(tratto(t, P_ - 0.45, P_ - 0.1));
                return { ...misto(tabella(0, 1), P({ ...porge, L: 18 }), k), x: FX, gy: FGY, d: k < 0.5 ? 1 : -1 };
            }

            return (tt) => {
                const giro = Math.floor(tt / P_), t = mod(tt, P_);
                const J = qb.map((o, i) => o.disegna(posaQB(i, giro, t, tt)));
                const corridore = mod(giro, N), lanciatore = mod(giro, 3);
                const JW = wr.map((o, j) => o.disegna(posaWR(j, giro, t, tt)));
                const JF = feeder.disegna(posaFeeder(t));
                const Jq = J[lanciatore];
                if (t < T_DAVANTI) palla.inMano(feeder, JF);
                else if (t < T_PRESA_QB) {
                    // dalle mani del WR a quelle del QB
                    const a = mani(JF), b = mani(Jq), k = liscio(tratto(t, T_DAVANTI, T_PRESA_QB));
                    palla.metti(qb[lanciatore].slot, lerp(a[0], b[0], k), lerp(a[1], b[1], k), 15);
                } else if (t < T_LANCIO) palla.tieni(qb[lanciatore], Jq, miraWR, 1 - tratto(t, T_VIA, T_VIA + 0.08 * CICLO));
                else if (t < T_PRESA) {
                    const da = puntoPresa(giunti(posaQB(lanciatore, giro, T_LANCIO, 0)), miraWR);
                    inVolo(palla, s, da, mani(giunti(posaCorsa(T_PRESA))), T_LANCIO, T_PRESA, t);
                } else if (t < T_LANCIO2) palla.tieni(wr[corridore], JW[corridore], miraF, 1 - tratto(t, T_VIA2, T_VIA2 + 0.08 * CICLO));
                else if (t < T_PRESA_F) {
                    const da = puntoPresa(giunti(posaCorsa(T_LANCIO2)), miraF);
                    inVolo(palla, s, da, mani(giunti(posaFeeder(T_PRESA_F))), T_LANCIO2, T_PRESA_F, t);
                } else palla.inMano(feeder, JF);
                s.profondita();
            };
        },
    },

    /* Snapper, punter, returner. Una palla nuova a ogni giro: compare nelle
       mani dello snapper chino accanto alla sacca, finisce nel mucchio dietro
       il returner e li' si spegne. Due palle che si danno il cambio, perche'
       la nuova compare prima che la vecchia sia sparita. */
    punt: {
        w: 380, h: 138, p: 4.4,
        monta(s) {
            const SX = 98, PX = 34, RX = 344;
            sacca(s.fondo, 124);
            for (const [x, r] of [[356, -10], [364, 8], [360, -4]]) pallaFerma(s.fondo, x, x === 360 ? -6 : -2.7, r);
            const snapper = s.omino(), punter = s.omino(), ret = s.omino();
            const palle = [s.palla(), s.palla()];
            const CHINO = P({ L: 78, h: -10, tA: 38, sA: -78, tB: 22, sB: -66, aA: -2, fA: -4, aB: 4, fB: -2 });
            const U_SNAP = 0.12, U_IN_MANO = 0.19, U_CADE = 0.34, U_CALCIO = 0.38, U_PRESA = 0.80, U_VIA = 0.94, U_MUCCHIO = 0.97;

            const posaSnapper = (u) => ({
                ...chiave(u, [[0.10, CHINO], [0.14, { ...CHINO, aA: -55, fA: -10, aB: -48, fB: -8 }],
                    [0.30, P({})], [0.78, P({})], [0.88, CHINO]]), x: SX, gy: 0, d: 1,
            });
            const CALCIO = [
                [0, P({ L: 8, aA: 60, fA: 30, aB: 55, fB: 30, tA: -10, sA: -30, tB: 10, sB: -10 })],
                [0.25, P({ L: 10, aA: 45, fA: 10, aB: 42, fB: 14, tA: -45, sA: -70, tB: 12, sB: -8 })],
                [0.5, P({ L: -2, aA: -30, fA: 10, aB: 85, fB: 5, tA: 70, sA: -15, tB: -5, sB: -6 })],
                [0.7, P({ L: -8, aA: -40, fA: 10, aB: 95, fB: 5, tA: 112, sA: -5, tB: -10, sB: -4, lift: 2 })],
                [1, P({})],
            ];
            const PRONTO = P({ L: 12, tA: 14, sA: -24, tB: -8, sB: -20, aA: 70, fA: 15, aB: 62, fB: 20 });
            function posaPunter(u) {
                if (u < U_IN_MANO) return { ...PRONTO, x: PX, gy: 0, d: 1 };
                if (u < 0.30) {
                    const x = lerp(PX, PX + 14, tratto(u, U_IN_MANO, 0.30));
                    return P({ ...passo((x - PX) / 14, 0.5), aA: 60, fA: 30, aB: 55, fB: 30, x, gy: 0, d: 1 });
                }
                if (u < 0.46) {
                    const k = tratto(u, 0.30, 0.46);
                    return { ...chiave(k, CALCIO), x: PX + 14 + 6 * liscio(tratto(k, 0.5, 1)), gy: 0, d: 1 };
                }
                if (u < 0.56) return P({ x: PX + 20, gy: 0, d: 1 });
                if (u < 0.92) {
                    const x = lerp(PX + 20, PX, liscio(tratto(u, 0.56, 0.92)));
                    return P({ ...passo(-(PX + 20 - x) / 9, 0.3), L: 3, x, gy: 0, d: 1 });
                }
                return { ...PRONTO, x: PX, gy: 0, d: 1 };
            }
            /* Il returner: sotto la palla, presa a cesto, la stringe al petto
               come il corridore, torna al suo posto e la lascia cadere nel
               mucchio. Nessun lancio da sotto: i lanci veri sono quelli dello
               spinner, e qui non ce n'e' bisogno. */
            function posaRet(u) {
                if (u < 0.40) return P({ x: RX, gy: 0, d: -1, L: 22, tA: 14, sA: -26, tB: -6, sB: -22, aA: 30, fA: 40, aB: 26, fB: 44 });
                if (u < 0.70) {
                    const x = lerp(RX, RX - 14, liscio(tratto(u, 0.40, 0.70)));
                    return P({ ...passo((RX - x) / 14, 0.35), x, gy: 0, d: -1 });
                }
                if (u < 0.86) {
                    const braccia = chiave(u, [[0.70, P({})], [0.77, P(CESTO)], [0.81, P(CESTO)], [0.86, P(AL_PETTO)]]);
                    return { ...braccia, x: RX - 14, gy: 0, d: -1 };
                }
                if (u < 0.94) {
                    const x = lerp(RX - 14, RX, liscio(tratto(u, 0.86, 0.94)));
                    return P({ ...passo((x - RX + 14) / 14, 0.4), ...AL_PETTO, x, gy: 0, d: 1 });
                }
                return P({ x: RX, gy: 0, d: u < 0.98 ? 1 : -1 });
            }

            return (t) => {
                const giro = Math.floor(t / this.p), u = mod(t / this.p, 1);
                const Js = snapper.disegna(posaSnapper(u));
                const Jp = punter.disegna(posaPunter(u));
                const Jr = ret.disegna(posaRet(u));
                const attuale = palle[mod(giro, 2)], prossima = palle[mod(giro + 1, 2)];
                // la palla di questo giro
                if (u < U_SNAP) attuale.inMano(snapper, Js);
                else if (u < U_IN_MANO) {
                    const da = mani(giunti(posaSnapper(U_SNAP))), a = mani(giunti(posaPunter(U_IN_MANO)));
                    const v = volo(da, a, 4, tratto(u, U_SNAP, U_IN_MANO));
                    attuale.metti(s.cielo, v.x, v.y, v.rot + 180);
                } else if (u < U_CADE) attuale.inMano(punter, Jp);
                else if (u < U_CALCIO) {
                    const da = mani(giunti(posaPunter(U_CADE))), a = giunti(posaPunter(U_CALCIO)).piedeA;
                    const k = tratto(u, U_CADE, U_CALCIO);
                    attuale.metti(s.cielo, lerp(da[0], a[0], k), lerp(da[1], a[1] - 3, k * k), -15);
                } else if (u < U_PRESA) {
                    const da = giunti(posaPunter(U_CALCIO)).piedeA, a = mani(giunti(posaRet(U_PRESA)));
                    const v = volo([da[0], da[1] - 3], a, 118, tratto(u, U_CALCIO, U_PRESA));
                    attuale.metti(s.cielo, v.x, v.y, v.rot);
                } else if (u < 0.83) attuale.inMano(ret, Jr);
                else if (u < U_VIA) attuale.stringi(ret, Jr);
                else if (u < U_MUCCHIO) {
                    // cade: avanti per inerzia, giu' per gravita'
                    const da = mani(giunti(posaRet(U_VIA))), k = tratto(u, U_VIA, U_MUCCHIO);
                    attuale.metti(s.cielo, lerp(da[0], 358, k), lerp(da[1], -9, k * k), lerp(75, 20, k));
                } else attuale.metti(s.fondo, 358, -9, 20, 1 - tratto(u, U_MUCCHIO, 1));
                // quella del giro dopo compare fra le mani dello snapper chino
                if (u >= 0.88) { prossima.inMano(snapper, Js); prossima.g.style.opacity = String(tratto(u, 0.88, 0.95)); }
                else prossima.metti(s.cielo, 0, 0, 0, 0);
                s.profondita();
            };
        },
    },

    /* Snapper, holder in ginocchio, kicker. La palla di un field goal non
       spiraleggia: gira di punta su se stessa, ed e' quello che la distingue
       a colpo d'occhio dal lancio dei QB accanto. */
    fg: {
        w: 300, h: 124, p: 3.8,
        monta(s) {
            const KX = 4, HX = 52, SX = 120, PX = 284, SPOT = [63, -4.6], KGY = -6;
            sacca(s.fondo, 146);
            // i pali visti di lato: base, collo d'oca, traversa (un punto) e montanti
            el('path', { class: 'tp-post', d: `M${PX + 6} 0 L${PX + 6} -36 Q${PX + 6} -44 ${PX} -44 L${PX} -120` }, s.fondo);
            el('line', { class: 'tp-post tp-post-far', x1: PX + 3, y1: -44, x2: PX + 3, y2: -116 }, s.fondo);
            const kicker = s.omino(), holder = s.omino(), snapper = s.omino();
            const palle = [s.palla(), s.palla()];
            const CHINO = P({ L: 78, h: -10, tA: 38, sA: -78, tB: 22, sB: -66, aA: -2, fA: -4, aB: 4, fB: -2 });
            const GINOCCHIO = { L: 8, tA: 85, sA: -85, tB: 0, sB: -95 };
            const U_SNAP = 0.12, U_HOLD = 0.18, U_POSATA = 0.25, U_CALCIO = 0.30 + 0.14 * 0.55, U_FINE = 0.70;

            const posaSnapper = (u) => ({
                ...chiave(u, [[0.10, CHINO], [0.14, { ...CHINO, aA: -55, fA: -10, aB: -48, fB: -8 }],
                    [0.32, P({})], [0.80, P({})], [0.90, CHINO]]), x: SX, gy: 0, d: 1,
            });
            const posaHolder = (u) => ({
                ...chiave(u, [[0.12, P({ ...GINOCCHIO, aA: 72, fA: 10, aB: 64, fB: 16 })],
                    [0.18, P({ ...GINOCCHIO, aA: 66, fA: 30, aB: 60, fB: 34 })],
                    [0.25, P({ ...GINOCCHIO, L: 18, aA: 38, fA: 30, aB: 20, fB: 40 })],
                    [U_CALCIO, P({ ...GINOCCHIO, L: 18, aA: 38, fA: 30, aB: 20, fB: 40 })],
                    [0.42, P({ ...GINOCCHIO, L: 4, aA: 20, fA: 20, aB: 14, fB: 30 })],
                    [0.9, P({ ...GINOCCHIO, L: 4, aA: 20, fA: 20, aB: 14, fB: 30 })],
                    [1, P({ ...GINOCCHIO, aA: 72, fA: 10, aB: 64, fB: 16 })]]),
                x: HX, gy: 0, d: 1,
            });
            // il kicker: rincorsa di tre passi, poi il calcio (`calcio`), col
            // piede che arriva sulla palla nell'istante dell'impatto
            const T_IMPATTO = U_CALCIO * this.p, P_ = this.p;
            const X_IMPATTO = SPOT[0] - PIEDE_IMPATTO;
            const X_PIANTA = X_IMPATTO - 7;    // l'anca avanza ancora di 7 durante il calcio
            function posaKicker(u) {
                // il kicker sta un passo DIETRO l'holder (gy piu' piccolo = piu'
                // lontano): visti di lato i due si sovrappongono, e senza la
                // profondita' sembrava che il kicker gli passasse attraverso
                const t = u * P_, s = t - T_IMPATTO;
                const fermo = P({ x: KX, gy: KGY, d: 1, aA: 20, fA: 10, aB: -10 });
                if (s < CALCIO_DA - 0.55) return fermo;
                if (s < CALCIO_DA) {
                    const k = tratto(s, CALCIO_DA - 0.55, CALCIO_DA);
                    const x = lerp(KX, X_PIANTA, k);
                    return P({ ...passo((x - KX) / 26, 0.85), x, gy: KGY, d: 1 });
                }
                if (s < CALCIO_A) {
                    const avanti = s < 0 ? 7 * tratto(s, CALCIO_DA, 0) : 7 + 5 * liscio(tratto(s, 0, 0.36));
                    return { ...calcio(s), x: X_PIANTA + avanti, gy: KGY, d: 1 };
                }
                const xf = X_PIANTA + 12;
                const k = liscio(tratto(s, CALCIO_A, CALCIO_A + 1.3));
                const x = lerp(xf, KX, k);
                return k < 1 ? P({ ...passo(-(xf - x) / 12, 0.35), x, gy: KGY, d: 1 }) : fermo;
            }

            return (t) => {
                const giro = Math.floor(t / this.p), u = mod(t / this.p, 1);
                const Jk = kicker.disegna(posaKicker(u));
                const Jh = holder.disegna(posaHolder(u));
                const Js = snapper.disegna(posaSnapper(u));
                const attuale = palle[mod(giro, 2)], prossima = palle[mod(giro + 1, 2)];
                if (u < U_SNAP) attuale.inMano(snapper, Js);
                else if (u < U_HOLD) {
                    const da = mani(giunti(posaSnapper(U_SNAP))), a = mani(giunti(posaHolder(U_HOLD)));
                    const v = volo(da, a, 6, tratto(u, U_SNAP, U_HOLD));
                    attuale.metti(s.cielo, v.x, v.y, v.rot + 180);
                } else if (u < U_POSATA) {
                    const da = mani(giunti(posaHolder(U_HOLD)));
                    const k = liscio(tratto(u, U_HOLD, U_POSATA));
                    attuale.metti(holder.slot, lerp(da[0], SPOT[0], k), lerp(da[1], SPOT[1], k), lerp(-15, -78, k));
                } else if (u < U_CALCIO) attuale.metti(holder.slot, SPOT[0], SPOT[1], -78);
                else if (u < U_FINE) {
                    const k = tratto(u, U_CALCIO, U_FINE);
                    const v = volo(SPOT, [PX + 40, -70], 96, k);
                    attuale.metti(s.cielo, v.x, v.y, -78 + k * 900, 1 - tratto(u, 0.62, U_FINE));
                } else attuale.metti(s.cielo, 0, 0, 0, 0);
                if (u >= 0.88) { prossima.inMano(snapper, Js); prossima.g.style.opacity = String(tratto(u, 0.88, 0.95)); }
                else prossima.metti(s.cielo, 0, 0, 0, 0);
                void Jk; void Jh;
                s.profondita();
            };
        },
    },

    /* Due coppie OL contro DL, sfasate di mezzo giro: mentre una si scontra
       l'altra e' ancora in stance. */
    linea: {
        w: 230, h: 56, p: 2.8,
        monta(s) {
            const coppie = [0, 1].map(() => ({ ol: s.omino(), dl: s.omino() }));
            const STANCE_OL = P({ L: 30, tA: 45, sA: -75, tB: 20, sB: -55, aA: 50, fA: 60, aB: 45, fB: 65 });
            const STANCE_DL = P({ L: 72, tA: 55, sA: -110, tB: 25, sB: -85, aA: 0, fA: 0, aB: 40, fB: 60 });
            const MANI = { aA: 82, fA: 4, aB: 76, fB: 8 };
            function coppia(u, t, base) {
                const xo = base + 28, xd = base + 76;
                if (u < 0.22) {
                    const fiato = Math.sin(t * 3) * 1;
                    return [{ ...STANCE_OL, L: 30 + fiato, x: xo, gy: 0, d: 1 }, { ...STANCE_DL, x: xd, gy: 0, d: -1 }];
                }
                if (u < 0.32) {
                    const k = liscio(tratto(u, 0.22, 0.32));
                    return [{ ...misto(STANCE_OL, P({ L: 24, tA: 30, sA: -55, tB: 5, sB: -45, ...MANI }), k), x: lerp(xo, xo - 4, k), gy: 0, d: 1 },
                        { ...misto(STANCE_DL, P({ L: 40, tA: 30, sA: -50, tB: -20, sB: -40, ...MANI }), k), x: lerp(xd, xd - 18, k), gy: 0, d: -1 }];
                }
                if (u < 0.72) {
                    const k = tratto(u, 0.32, 0.72);
                    const spinta = 5 * Math.sin(k * Math.PI * 2.5);
                    const gOl = passo(t * 2.2, 0.35), gDl = passo(t * 2.2 + 0.5, 0.4);
                    // le gambe frullano ma restano piegate: si spinge da bassi
                    const bassi = (g) => ({ ...g, tA: g.tA + 26, sA: g.sA - 38, tB: g.tB + 20, sB: g.sB - 32 });
                    return [P({ ...bassi(gOl), ...MANI, L: 26, x: xo - 4 + spinta, gy: 0, d: 1 }),
                        P({ ...bassi(gDl), ...MANI, L: 40, x: xd - 18 + spinta, gy: 0, d: -1 })];
                }
                const k = liscio(tratto(u, 0.72, 1));
                return [{ ...misto(P({ L: 20, ...MANI }), STANCE_OL, k), x: lerp(xo - 4, xo, k), gy: 0, d: 1 },
                    { ...misto(P({ L: 20, ...MANI }), STANCE_DL, k), x: lerp(xd - 18, xd, k), gy: 0, d: -1 }];
            }
            return (t) => {
                coppie.forEach((c, i) => {
                    const [po, pd] = coppia(mod(t / this.p + i * 0.5, 1), t, i * 118);
                    c.ol.disegna(po); c.dl.disegna(pd);
                });
            };
        },
    },

    /* Il coach lancia, i due DB a turno: backpedal, piantano il piede, rompono
       sulla palla, la prendono in corsa con le mani del corridore e gliela
       rilanciano. Tempi in secondi. */
    db: {
        w: 240, h: 78, p: 4.6,
        monta(s) {
            const CX = 10, DBX = [98, 108], DGY = [-5, 6];
            const coach = s.omino(), db = DBX.map(() => s.omino());
            const palla = s.palla();
            const P_ = this.p;
            const STANCE = { L: 22, tA: 30, sA: -55, tB: 10, sB: -45, aA: 40, fA: 60, aB: 35, fB: 65 };
            const T_PRESA = 2.0, T_RILANCIO_VIA = 2.45, T_RILANCIO = T_RILANCIO_VIA + T_RILASCIO;
            const miraCoach = [CX, -26];
            const T_LANCIO = 1.45, T_VIA = T_LANCIO - T_RILASCIO;
            const T_RITORNO = (j) => T_RILANCIO + durataPassaggio(DBX[j] + 34 - CX);

            function posaDB(j, giro, t, tt) {
                const x0 = DBX[j], gy = DGY[j];
                if (mod(giro, 2) !== j) return P({ ...STANCE, L: 18 + Math.sin(tt * 2 + j) * 2, x: x0, gy, d: -1 });
                if (t < 0.3) return P({ ...STANCE, x: x0, gy, d: -1 });
                if (t < 1.4) {
                    const x = lerp(x0, x0 + 70, liscio(tratto(t, 0.3, 1.4)));
                    return P({ ...passo(-(x - x0) / 16, 0.55), L: 24, x, gy, d: -1 });
                }
                if (t < 1.55) return P({ ...STANCE, L: 30, tA: 40, sA: -40, x: x0 + 70, gy, d: -1 });
                if (t < 2.3) {
                    // rompe in avanti e la prende in corsa: le braccia del corridore
                    const k = liscio(tratto(t, 1.55, 2.3));
                    const x = lerp(x0 + 70, x0 + 34, k);
                    const g = passo((x0 + 70 - x) / 24, 0.9 * (1 - tratto(t, 2.05, 2.3)));
                    const braccia = t < T_PRESA
                        ? misto(pick(g, ['aA', 'fA', 'aB', 'fB']), PRESA_CORSA, liscio(tratto(t, T_PRESA - 0.2, T_PRESA)))
                        : misto(PRESA_CORSA, AL_PETTO, liscio(tratto(t, T_PRESA, T_PRESA + 0.25)));
                    return P({ ...g, ...braccia, x, gy, d: -1 });
                }
                if (t < T_RILANCIO_VIA) return P({ ...AL_PETTO, x: x0 + 34, gy, d: -1 });
                const fine = T_RILANCIO_VIA + 0.3 * CICLO;
                if (t < fine) return lancia(t - T_RILANCIO_VIA, x0 + 34, gy, -1);
                const k = tratto(t, fine, P_ - 0.1);
                const x = lerp(x0 + 34, x0, liscio(k));
                return misto(lancia(0.3 * CICLO, x0 + 34, gy, -1), P({ ...passo((x0 + 34 - x) / 14, 0.35), x, gy, d: -1 }), liscio(tratto(t, fine, fine + 0.2)));
            }
            function posaCoach(t, j) {
                const riposo = { ...tabella(0, 1), x: CX, gy: 0, d: 1 };
                if (t < T_VIA) return riposo;
                if (t < T_VIA + 1.6) return lancia(t - T_VIA, CX, 0, 1);
                return riceve(t - T_RITORNO(j), CX, 0, 1, { ...tabella(50, 1), x: CX, gy: 0, d: 1 });
            }
            return (tt) => {
                const giro = Math.floor(tt / P_), t = mod(tt, P_), j = mod(giro, 2);
                const Jc = coach.disegna(posaCoach(t, j));
                const JD = db.map((o, k) => o.disegna(posaDB(k, giro, t, tt)));
                const miraDB = [DBX[j] + 40, -24];
                if (t < T_LANCIO) palla.tieni(coach, Jc, miraDB, 1 - tratto(t, T_VIA, T_VIA + 0.08 * CICLO));
                else if (t < T_PRESA) {
                    const da = puntoPresa(giunti(posaCoach(T_LANCIO, j)), miraDB);
                    const a = mani(giunti(posaDB(j, giro, T_PRESA, tt)));
                    inVolo(palla, s, da, a, T_LANCIO, T_PRESA, t);
                } else if (t < T_RILANCIO_VIA) palla.stringi(db[j], JD[j]);
                else if (t < T_RILANCIO) palla.tieni(db[j], JD[j], miraCoach, 1 - tratto(t, T_RILANCIO_VIA, T_RILANCIO_VIA + 0.08 * CICLO));
                else if (t < T_RITORNO(j)) {
                    const da = puntoPresa(giunti(posaDB(j, giro, T_RILANCIO, tt)), miraCoach);
                    const a = mani(giunti(posaCoach(T_RITORNO(j), j)));
                    inVolo(palla, s, da, a, T_RILANCIO, T_RITORNO(j), t);
                } else palla.tieni(coach, Jc, miraDB);
                s.profondita();
            };
        },
    },

    /* Due QB che si lanciano la palla, ognuno con un WR accanto: il QB non
       riceve MAI. Lancia il QB di sinistra, prende il WR di destra, che si
       gira e la mette in mano al suo QB; mezzo giro dopo, lo stesso dall'altra
       parte. Lancio, volo e presa sono lo spinner `pass` paro paro (tabella,
       distanza, ciclo da 3.2 s, presa al 33%). */
    catch: {
        w: 150, h: 60, p: CICLO,
        monta(s) {
            const QA = s.omino({ maglia: 'rossa' }), QB = s.omino({ maglia: 'rossa' });
            const WA = s.omino(), WB = s.omino();
            const palla = s.palla();
            const XA = 10, XB = 136, WXA = 22, WXB = 124, WGY = 7;
            const porge = { aA: 62, fA: 12, aB: 56, fB: 16 };
            // il QB: lancia nella sua meta' di giro, nell'altra riceve la palla in mano dal suo WR
            const posaQ = (q, x, d) => {
                if (q < 50) return lancia(q / 100 * CICLO, x, 0, d);
                if (q < 86) return { ...tabella(50, d), x, gy: 0, d };
                return { ...tabella(75 + (q - 86) / 14 * 25, d), x, gy: 0, d };
            };
            // il WR: aspetta, prende al 33% del lancio dell'altro, si gira e porge
            const posaW = (q, x, d) => {
                // q = percentuale nel lancio del QB di FRONTE
                if (q < 33 - 8) return P({ x, gy: WGY, d, L: 16 });
                if (q < 40) return { ...tabella(83 + (q - 33) * 1.0, d), x, gy: WGY, d };
                if (q < 50) return { ...misto(tabella(90, d), P({ ...porge, L: 18 }), liscio((q - 40) / 10)), x, gy: WGY, d: -d };
                if (q < 62) return { ...misto(P({ ...porge, L: 18 }), P({ L: 16 }), liscio((q - 50) / 12)), x, gy: WGY, d: q < 56 ? -d : d };
                return P({ x, gy: WGY, d, L: 16 });
            };
            const presaW = (q, x, d) => (q >= 25 && q < 33 ? { ...tabella(75 + (q - 25), d), x, gy: WGY, d } : posaW(q, x, d));
            const miraA = [WXA, -24], miraB = [WXB, -24];
            return (tt) => {
                const pct = mod(tt / CICLO, 1) * 100;
                const qA = pct, qB = mod(pct + 50, 100);    // la percentuale nel PROPRIO lancio
                const JA = QA.disegna(posaQ(qA, XA, 1)), JB = QB.disegna(posaQ(qB, XB, -1));
                // il WR di destra prende i lanci di A: la sua fase e' quella di A
                const JWB = WB.disegna(presaW(qA, WXB, -1)), JWA = WA.disegna(presaW(qB, WXA, 1));
                const primaA = pct < 50, q = primaA ? qA : qB;
                const [Q, J, W, JW, Q2, J2, mira, xL, dL, wx, wd] = primaA
                    ? [QA, JA, WB, JWB, QB, JB, miraB, XA, 1, WXB, -1]
                    : [QB, JB, WA, JWA, QA, JA, miraA, XB, -1, WXA, 1];
                if (q < 18) palla.tieni(Q, J, mira, 1 - tratto(q, 0, 8));
                else if (q < 33) {
                    const da = puntoPresa(giunti(lancia(0.18 * CICLO, xL, 0, dL)), mira);
                    const a = mani(giunti(presaW(33, wx, wd)));
                    inVolo(palla, s, da, a, 0.18 * CICLO, 0.33 * CICLO, q / 100 * CICLO);
                } else if (q < 44) palla.inMano(W, JW);
                else if (q < 49) {
                    const a = mani(JW), b = mani(J2), k = liscio(tratto(q, 44, 49));
                    palla.metti(Q2.slot, lerp(a[0], b[0], k), lerp(a[1], b[1], k), 15);
                } else palla.tieni(Q2, J2, primaA ? miraA : miraB);
                s.profondita();
            };
        },
    },

    /* La scaletta dell'agilita': tre RB in fila, ognuno con la sua palla
       stretta al petto. Il primo la attraversa a passi corti e svelti, torna
       in coda passando davanti. */
    ladder: {
        w: 230, h: 50, p: 3,
        monta(s) {
            const FILA = [36, 22, 8], N = 3;
            for (let x = 52; x <= 184; x += 12) el('line', { class: 'tp-rung', x1: x - 3, y1: 2.5, x2: x + 3, y2: 2.5 }, s.fondo);
            el('line', { class: 'tp-rail', x1: 46, y1: 2.5, x2: 190, y2: 2.5 }, s.fondo);
            const rb = FILA.map(() => s.omino());
            const palle = FILA.map(() => s.palla());
            const TUCK = AL_PETTO;
            function posa(j, giro, u, t) {
                const q = mod(j - giro, N);
                if (q > 0) {
                    const k = tratto(u, 0.02, 0.16);
                    const x = lerp(FILA[q], FILA[q - 1], liscio(k));
                    if (k > 0 && k < 1) return P({ ...passo((x - FILA[q]) / 22, 0.7), ...TUCK, x, gy: 2, d: 1 });
                    return P({ ...TUCK, x, gy: 2, d: 1, L: 15 + Math.sin(t * 2 + j) * 1.5 });
                }
                if (u < 0.06) return P({ ...TUCK, x: FILA[0], gy: 2, d: 1, L: 20 });
                if (u < 0.55) {
                    const x = lerp(FILA[0], 196, tratto(u, 0.06, 0.55));
                    const g = passo((x - FILA[0]) / 30, 1);
                    return P({ ...g, ...TUCK, x, gy: 2, d: 1 });
                }
                if (u < 0.62) return P({ ...TUCK, x: 198, gy: 2, d: tratto(u, 0.55, 0.62) < 0.5 ? 1 : -1 });
                if (u < 0.97) {
                    const x = lerp(198, FILA[N - 1], tratto(u, 0.62, 0.97));
                    const gy = 2 + 10 * liscio(tratto(u, 0.62, 0.68)) - 10 * liscio(tratto(u, 0.90, 0.97));
                    return P({ ...passo((198 - x) / 30, 1), ...TUCK, x, gy, d: -1 });
                }
                return P({ ...TUCK, x: FILA[N - 1], gy: 2, d: 1 });
            }
            return (t) => {
                const giro = Math.floor(t / this.p), u = mod(t / this.p, 1);
                rb.forEach((o, j) => palle[j].stringi(o, o.disegna(posa(j, giro, u, t))));
                s.profondita();
            };
        },
    },
};

function pick(o, keys) {
    const r = {};
    for (const k of keys) if (k in o) r[k] = o[k];
    return r;
}

/* La sacca dei palloni accanto allo snapper: e' lei a spiegare da dove
   arriva la palla nuova a ogni giro. */
function sacca(parent, x) {
    el('rect', { class: 'tp-bag', x: x - 7, y: -8, width: 14, height: 8, rx: 3 }, parent);
    pallaFerma(parent, x - 2.5, -9, -30);
    pallaFerma(parent, x + 3, -8.5, 25);
}

/* ── la disposizione ───────────────────────────────────────────────────── */
/* L'ordine in cui le postazioni entrano in campo. Le prime quattro sono
   quelle che si riconoscono subito (lancio, punt, field goal, linea): sul
   telefono, dove ne stanno cinque o sei, devono esserci loro. Poi si
   ripetono, ma mai due volte di fila la stessa. */
const SCALETTA = ['route', 'punt', 'fg', 'linea', 'db', 'ladder', 'catch',
    'linea', 'route', 'catch', 'db', 'ladder', 'fg', 'linea', 'catch', 'punt', 'route'];
const SPAZIO_MIN = 34;   // fra due postazioni della stessa riga
const ARIA_RIGA = 30;    // sotto ogni riga: i piedi, le ombre, chi torna in fila davanti

function disponi(W, H) {
    const coda = SCALETTA.slice();
    const righe = [];
    let usato = 0;
    for (;;) {
        const riga = [];
        let largo = 0;
        for (let i = 0; i < coda.length;) {
            const st = STAZIONI[coda[i]];
            const serve = st.w + (riga.length ? SPAZIO_MIN : 0);
            if (largo + serve <= W) { riga.push(coda[i]); largo += serve; coda.splice(i, 1); }
            else i++;
        }
        if (!riga.length) break;
        const alta = Math.max(...riga.map(n => STAZIONI[n].h)) + ARIA_RIGA;
        if (usato + alta > H) { coda.unshift(...riga); break; }
        righe.push({ riga, alta, largo: riga.reduce((a, n) => a + STAZIONI[n].w, 0) });
        usato += alta;
    }
    // lo spazio avanzato in verticale si divide fra le righe, sopra e sotto
    const vuoto = (H - usato) / (righe.length + 1);
    const posti = [];
    let y = vuoto, n = 0;
    for (const r of righe) {
        const gap = (W - r.largo) / (r.riga.length + 1);
        let x = gap;
        for (const nome of r.riga) {
            const st = STAZIONI[nome];
            // un po' di disordine: mai fuori dalla sua corsia, mai addosso al vicino
            const scarto = (n % 3 - 1) * Math.min(gap * 0.25, 14);
            posti.push({ nome, x: x + scarto, y: y + st.h + (r.alta - ARIA_RIGA - st.h) * 0.5, specchio: n % 2 === 1 });
            x += st.w + gap;
            n++;
        }
        y += r.alta + vuoto;
    }
    return posti;
}

/* ── montaggio ─────────────────────────────────────────────────────────── */

/** Il markup: lo riempie `startPracticeLoaders()` appena entra nel documento. */
export function practiceLoader(label = 'Loading') {
    return `<div class="tl-practice" role="status" aria-label="${label}">
        <svg class="tl-practice-svg" aria-hidden="true" focusable="false"></svg>
        <p class="tl-practice-label">${label}</p>
    </div>`;
}

/* La scala: quanti pixel per unita' del disegno. Gli omini sono alti 38
   unita' (come negli spinner), quindi a scala 1.5 fanno 57px.
   Non e' una formula: si CERCA la scala piu' grande a cui entrano ancora
   tutti i reparti (otto postazioni diverse su uno schermo largo, sei sul
   telefono, dove le righe hanno posto per una postazione sola). Cosi' lo
   schermo si riempie ingrandendo gli omini, non aggiungendo gente: con una
   scala fissa un monitor grande diventava un formicaio, un telefono un
   francobollo. */
function scelta(wPx, hPx) {
    const servono = wPx >= 700 ? Object.keys(STAZIONI).length : 6;
    for (let sc = 2.6; sc >= 0.6; sc -= 0.05) {
        const W = wPx / sc, H = hPx / sc;
        const posti = disponi(W, H - 40);
        if (new Set(posti.map(p => p.nome)).size >= servono) return { sc, W, H, posti };
    }
    const W = wPx / 0.6, H = hPx / 0.6;
    return { sc: 0.6, W, H, posti: disponi(W, H - 40) };
}

function costruisci(root) {
    const svg = root.querySelector('svg');
    // il banco mostra anche le postazioni una per una: stessa scena,
    // disposizione forzata a quella sola
    const sola = STAZIONI[root.dataset.only];
    if (sola) {
        const W = sola.w + 40, H = sola.h + ARIA_RIGA + 16;
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.innerHTML = '';
        // `data-specchio`: girata verso sinistra DENTRO il disegno. Uno
        // scaleX(-1) da fuori, sotto un filtro di luce, annerisce gli omini
        const tr = root.dataset.specchio ? `translate(${W - 20} ${sola.h + 12}) scale(-1 1)` : `translate(20 ${sola.h + 12})`;
        const g = el('g', { class: 'tp-station', transform: tr }, svg);
        return [{ aggiorna: sola.monta.call(sola, postazione(g)), off: 0 }];
    }
    const rect = root.getBoundingClientRect();
    const { W, H, posti } = scelta(Math.max(200, rect.width), Math.max(200, rect.height));
    svg.setAttribute('viewBox', `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`);
    svg.innerHTML = '';

    // il campo, appena accennato: linee delle yard ogni cinque e i numeri
    const campo = el('g', { class: 'tp-field' }, svg);
    const passoY = W / 11;
    const NUMERI = ['', '10', '20', '30', '40', '50', '40', '30', '20', '10', ''];
    for (let i = 1; i < 11; i++) {
        const x = i * passoY;
        el('line', { class: i % 2 ? 'tp-yard tp-yard-5' : 'tp-yard', x1: x, y1: 0, x2: x, y2: H }, campo);
        if (i % 2 === 0) {
            // solo in alto: in basso c'e' la scritta del caricamento
            const n = el('text', { class: 'tp-num', x, y: 30, 'text-anchor': 'middle' }, campo);
            n.textContent = NUMERI[i];
        }
    }

    // le postazioni. Ognuna con il suo sfasamento: a tempo tutte insieme
    // sembrerebbe una coreografia, non un allenamento.
    const vive = [];
    posti.forEach((p, i) => {
        const st = STAZIONI[p.nome];
        const tr = p.specchio ? `translate(${(p.x + st.w).toFixed(1)} ${p.y.toFixed(1)}) scale(-1 1)` : `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;
        const g = el('g', { class: 'tp-station', 'data-st': p.nome, transform: tr }, svg);
        const aggiorna = st.monta.call(st, postazione(g));
        vive.push({ aggiorna, off: (i * 0.37 + 0.13) * st.p });
    });
    return vive;
}

function monta(root) {
    // la partita (loading-game.js) usa la stessa cornice ma si monta da se'
    if (root.dataset.tpOn || root.classList.contains('tl-game')) return;
    root.dataset.tpOn = '1';
    let vive = costruisci(root);
    let t0 = performance.now(), base = 1.2, rate = 1, fermo = false, raf = 0, inPausa = false;
    const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const disegna = (t) => { for (const v of vive) v.aggiorna(t + v.off); };
    const ora = () => base + (performance.now() - t0) / 1000 * rate;
    function giro() {
        raf = 0;
        if (!root.isConnected) { ro.disconnect(); return; }
        if (fermo) return;
        // nascosto (il sipario sulla home): fermo finche' non riprende misura,
        // e lo riaccende il ResizeObserver
        if (!root.offsetWidth) { inPausa = true; return; }
        disegna(ora());
        raf = requestAnimationFrame(giro);
    }
    // ridisegna da capo se cambia la misura: la disposizione dipende da li'
    let ultima = root.getBoundingClientRect().width + 'x' + root.getBoundingClientRect().height;
    const ro = new ResizeObserver(() => {
        const r = root.getBoundingClientRect();
        const m = r.width.toFixed(0) + 'x' + r.height.toFixed(0);
        if (m === ultima || !r.width) return;
        ultima = m;
        vive = costruisci(root);
        disegna(ora());
        if (inPausa && !fermo && !raf) { inPausa = false; raf = requestAnimationFrame(giro); }
    });
    ro.observe(root);

    // gli agganci del banco di prova
    root.__practice = {
        pausa() { base = ora(); fermo = true; },
        play() { if (!fermo) return; t0 = performance.now(); fermo = false; if (!raf) raf = requestAnimationFrame(giro); },
        vai(t) { base = t; t0 = performance.now(); disegna(t); },
        velocita(r) { base = ora(); t0 = performance.now(); rate = r; },
        get tempo() { return fermo ? base : ora(); },
    };

    disegna(base);
    // gli omini entrano in dissolvenza: niente scena che compare di colpo
    requestAnimationFrame(() => root.classList.add('is-pronto'));
    if (ridotto) { fermo = true; return; }
    raf = requestAnimationFrame(giro);
}

let avviato = false;

/** Monta le scene gia' in pagina e sorveglia quelle che arriveranno
 *  (le sezioni scrivono in innerHTML, come per gli spinner). */
export function startPracticeLoaders() {
    document.querySelectorAll('.tl-practice').forEach(monta);
    if (avviato) return;
    avviato = true;
    new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.classList.contains('tl-practice')) monta(n);
            else n.querySelectorAll?.('.tl-practice').forEach(monta);
        }
    }).observe(document.body, { childList: true, subtree: true });
}

/** Le postazioni, per il banco di prova. */
export function practiceStations() { return Object.keys(STAZIONI); }

/** Una postazione sola, per guardarla da vicino nel banco. */
export function practiceStation(nome, { specchio = false } = {}) {
    return `<div class="tl-practice tl-practice--one" data-only="${nome}"${specchio ? ' data-specchio="1"' : ''} role="img" aria-label="${nome}">
        <svg class="tl-practice-svg" aria-hidden="true" focusable="false"></svg></div>`;
}

/** La misura della scena di `practiceStation(nome)`, in unita' del disegno:
 *  larghezza, altezza e a che altezza sta la terra. Serve al Game Center,
 *  che la mette in piedi sul campo. */
export function practiceStationSize(nome) {
    const st = STAZIONI[nome];
    return st ? { w: st.w + 40, h: st.h + ARIA_RIGA + 16, terra: st.h + 12 } : null;
}

/* Il motore degli omini, per la partita vera (loading-game.js): stesse pose,
   stessi lanci, stessa corsa. Una copia divergerebbe. */
export const motore = {
    P, IN_PIEDI, CESTO, PRESA_CORSA, AL_PETTO, CICLO, T_RILASCIO, CALCIO_DA, CALCIO_A, PIEDE_IMPATTO, DEG,
    clamp, tratto, lerp, liscio, mod, misto, tabella, lancia, riceve, passo, calcio, giunti, mani,
    nuovoOmino, nuovaPalla, el, manoDelLancio, GIRI_AL_SECONDO, durataPassaggio,
};
