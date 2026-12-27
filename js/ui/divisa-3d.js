/**
 * L'armadietto di Schedule: il mobile del Locker Room col fondo di vetro (dietro si vede lo stadio), la maglia
 * appesa di spalle, pantaloni e calzettoni stesi sulla seduta che scendono verso terra, le scarpe. Il casco e' lo SVG del sito, sopra al canvas.
 *
 * Un render solo per tutte le divise, SENZA colori (scripts/uniforms/divisa.py):
 *   images/divisa/luce.webp   R = la luce sulla stoffa, G = i riflessi, B = la sagoma
 *   images/divisa/mappa.webp  meta' sinistra: R e G = il punto del cartamodello sotto il pixel, B = che pezzo
 *                             e'; meta' destra: i bit bassi di R e G
 *   images/divisa/vetro.webp  il mobile: R = vetro e lacca, G = la luce dei LED, B = quanto copre
 * Qui si disegnano i cartamodelli piatti coi colori di UNIFORMS e si stendono sul render: nome, numero,
 * fasce e strisce seguono le pieghe da soli.
 *
 * La maglia, il suo taglio, le lettere, il numero a blocco e l'insegna sono COPIATI da js/ui/spogliatoio.js, che
 * e' del collega e non si tocca: se la' cambia qualcosa, qui non si aggiorna da solo.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';

const K = 1100;                          // il cartamodello: punti al metro
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/* La curva dello spogliatoio, e la tinta di partenza che a luce piena esce proprio del colore della divisa. */
const curva = (x) => x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14);
const VERA = Float32Array.from({ length: 1025 }, (_, i) => {
    const m = i / 1024; if (m < .004) return 1;
    let a = 0, b = 2; for (let n = 0; n < 22; n++) { const x = (a + b) / 2; if (curva(x) < Math.min(m, .82)) a = x; else b = x; }
    return a / m;
});

async function pixel(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(b, 0, 0);
    return g.getImageData(0, 0, b.width, b.height);
}
let strati = null;
const carica = () => (strati ??= Promise.all(['luce', 'mappa', 'vetro'].map(n => pixel(`images/divisa/${n}.webp?v=10`)))
    .catch(e => { strati = null; throw e; }));

/** Fasce della spalla [fuori, mezzo] e bordi del numero [dentro, fuori], come nel Locker Room; la storica ha solo i suoi due colori. */
function dettagli(k, id, j) {
    const { identity: a, secondary: b, tertiary: c } = TEAM_PALETTE[k];
    return {
        capi: { home: [[b, c], [b, c]], away: [[a, b], [c, b]], alt: [[b, c], [c, b]] },
        lasers: { home: [[a, b], [c, b]], away: [[a, c], [c, a]], alt: [[c, b], [b, c]] },
        oscurus: { home: [[b, c], [c, b]], away: [[a, b], [b, c]], alt: [[b, c], [c, b]] },
        sommo: { home: [[b, c], [c, b]], away: [[a, b], [b, c]], alt: [[a, b], [a, b]] },
    }[k][id] || [[j.num, j.numLine], [j.numLine, j.numLine]];
}

/** Il logo come toppa ricamata: ritagliato, con l'orlo cucito nel colore della squadra. */
const CON_SCRITTE = new Set(['capi', 'lasers']), toppe = new Map();
function toppa(k, orlo) {
    const chiave = k + orlo;
    if (!toppe.has(chiave)) toppe.set(chiave, (async () => {
        const i = new Image(); i.src = `Team%20Logo/team_${k}.svg`; await i.decode();
        const N = 384, tela = () => new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true });
        const p = tela(); p.drawImage(i, 0, 0, N, N);
        const d = p.getImageData(0, 0, N, N).data; let x0 = N, y0 = N, x1 = 0, y1 = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const z = (N - 44) / Math.max(x1 - x0, y1 - y0), X = N / 2 - (x0 + x1) / 2 * z, Y = N / 2 - (y0 + y1) / 2 * z;
        const s = tela(); s.drawImage(i, X, Y, N * z, N * z); s.globalCompositeOperation = 'source-in'; s.fillStyle = orlo; s.fillRect(0, 0, N, N);
        const g = tela();
        for (let a = 0; a < 32; a++) g.drawImage(s.canvas, Math.cos(a * Math.PI / 16) * 10, Math.sin(a * Math.PI / 16) * 10);
        g.drawImage(i, X, Y, N * z, N * z);
        return g.canvas;
    })());
    return toppe.get(chiave);
}

/* Il numero a blocco delle maglie NFL (griglia alta 200) e le lettere del nome (alte 140, tratto 28). */
const BLOCCO = {
    0: [112, 'M26 0H86L112 26V174L86 200H26L0 174V26ZM46 36L36 46V154L46 164H66L76 154V46L66 36Z'], 1: [92, 'M28 0H64V166H92V200H0V166H28V54H0V24Z'],
    2: [112, 'M26 0H86L112 26V88L86 114H46L36 124V164H78V144H112V200H0V106L26 80H66L76 70V46L66 36H46L36 46V64H0V26Z'], 3: [112, 'M26 0H86L112 26V82L96 99L112 116V174L86 200H26L0 174V136H36V154L46 164H66L76 154V126L66 117H40V81H66L76 72V46L66 36H46L36 46V64H0V26Z'],
    4: [118, 'M58 0H100V120H118V156H100V200H63V156H0V120ZM63 58L36 120H63Z'], 5: [112, 'M0 0H112V56H78V36H36V78H86L112 104V174L86 200H26L0 174V136H36V154L46 164H66L76 154V124L66 114H0Z'],
    6: [112, 'M26 0H86L112 26V64H76V46L66 36H46L36 46V80H86L112 106V174L86 200H26L0 174V26ZM36 116V154L46 164H66L76 154V126L66 116Z'], 7: [112, 'M0 0H112V42L68 200H28L72 38H36V60H0Z'],
    8: [112, 'M26 0H86L112 26V82L96 99L112 116V174L86 200H26L0 174V116L16 99L0 82V26ZM46 34L36 44V74L46 83H66L76 74V44L66 34ZM46 116L36 125V156L46 166H66L76 156V125L66 116Z'],
    9: [112, 'M86 200H26L0 174V136H36V154L46 164H66L76 154V120H26L0 94V26L26 0H86L112 26V174ZM76 84V46L66 36H46L36 46V74L46 84Z'],
};
const LETTERE = {
    A: [80, 'M12 140L34 14H46L68 140M22 98H58'], C: [80, 'M66 48V28L52 14H28L14 28V112L28 126H52L66 112V92'], E: [70, 'M70 14H14V126H70M14 69H60'], I: [28, 'M14 0V140'], L: [68, 'M14 0V126H68'],
    M: [96, 'M14 140V10L48 92L82 10V140'], O: [80, 'M28 14H52L66 28V112L52 126H28L14 112V28Z'], P: [80, 'M14 140V14H52L66 28V66L52 80H14'], R: [82, 'M14 140V14H52L66 28V62L52 76H14M42 76L68 140'],
    S: [80, 'M66 46V28L52 14H28L14 28V54L28 69H52L66 84V112L52 126H28L14 112V94'], U: [80, 'M14 0V112L28 126H52L66 112V0'],
};
const NOMI = { capi: 'CAPI', lasers: 'LASERS', oscurus: 'OSCURUS', sommo: 'SOMMO' };

/** Una tela di un metro per un metro, x da -.5 a .5; `y0` e' la quota del bordo in alto, y in giu'. */
function telo(fondo, y0) {
    const c = new OffscreenCanvas(K, K), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = fondo; g.fillRect(0, 0, K, K);
    g.setTransform(K, 0, 0, K, K / 2, -y0 * K);
    g.lineJoin = 'round';
    return g;
}
const linea = (g, punti, colore, w, tratti = []) => {
    g.beginPath(); punti.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.setLineDash(tratti); g.strokeStyle = colore; g.lineWidth = w; g.stroke(); g.setLineDash([]);
};
const passi = (a, b, f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
const CUCITURA = 'rgba(0, 0, 0, .42)', FILO = 'rgba(255, 255, 255, .22)';

/** Quello che schiena e petto hanno uguale: forellini, fasce della spalla (fino a `giu`), cuciture e toppe delle maniche. Metri dalla base del collo, y in giu'. */
function corpo(k, id, j, stemma, giu) {
    const [[fa, fb]] = dettagli(k, id, j), m = telo(j.body, -.1);
    const manica = (y) => .283 - .10 * Math.max(0, y - .06) + .42 * Math.max(0, y - .15) ** 2;
    m.fillStyle = 'rgba(0, 0, 0, .20)';
    for (let r = 12; r < 53; r++) for (let c = -11; c <= 11; c++) { const x = (c + (r & 1) / 2) * .026, y = r * .015; if (Math.abs(x) < manica(y) - .01) m.fillRect(x - .0011, y - .0011, .0022, .0022); }
    for (const s of [-1, 1]) {
        const f = (y, d) => [s * (.172 - .06 * Math.max(0, y - .03) + d), y];
        const fascia = (a, b, colore) => { m.beginPath(); [...passi(-.1, giu, y => f(y, a), 8), ...passi(giu, -.1, y => f(y, b), 8)].forEach(([x, y]) => m.lineTo(x, y)); m.fillStyle = colore; m.fill(); };
        fascia(0, .088, fa); fascia(.031, .057, fb);
        for (const d of [0, .088]) linea(m, passi(-.1, giu, y => f(y, d), 8), CUCITURA, .0014);
        linea(m, passi(-.1, .31, y => [s * manica(y), y]), CUCITURA, .0022);
        if (stemma) {
            const l = .128; m.save(); m.translate(s * .334, .134); m.rotate(-s * .17); if (s > 0 && !CON_SCRITTE.has(k)) m.scale(-1, 1);
            m.imageSmoothingQuality = 'high'; m.drawImage(stemma, -l / 2, -l / 2, l, l); m.restore();
        }
    }
    linea(m, [[-.4, .800], [0, .792], [.4, .800]], CUCITURA, .0020);
    return m;
}
/** Una parola con le lettere del Locker Room, centrata, alta `h`. */
function parola(m, testo, cima, h, colore) {
    const nome = [...testo], GAP = 15, largo = nome.reduce((a, x) => a + LETTERE[x][0] + GAP, -GAP), z = h / 140;
    m.save(); m.translate(-largo * z / 2, cima); m.scale(z, z); m.lineJoin = 'bevel'; m.lineWidth = 28; m.strokeStyle = colore;
    for (const x of nome) { m.stroke(new Path2D(LETTERE[x][1])); m.translate(LETTERE[x][0] + GAP, 0); }
    m.restore();
    return largo * z;
}
/** Il numero: pieno, bordo stretto, bordo largo. */
function numero(m, n, cima, h, j, [dentro, fuori]) {
    const cifre = [...String(n)], ARIA = 26, w = cifre.reduce((a, x) => a + BLOCCO[x][0], ARIA * (cifre.length - 1)), via = new Path2D(); let x = -w / 2;
    for (const c of cifre) { via.addPath(new Path2D(BLOCCO[c][1]), new DOMMatrix([1, 0, 0, 1, x, 0])); x += BLOCCO[c][0] + ARIA; }
    m.save(); m.translate(0, cima); m.scale(h / 200, h / 200); m.lineJoin = 'miter'; m.miterLimit = 4;
    m.save(); m.shadowColor = 'rgba(0, 0, 0, .5)'; m.shadowBlur = 5; m.shadowOffsetY = 2.5; m.strokeStyle = fuori; m.lineWidth = 19; m.stroke(via); m.restore();
    m.strokeStyle = dentro; m.lineWidth = 10; m.stroke(via); m.fillStyle = j.num; m.fill(via, 'evenodd');
    m.restore();
}

/** La schiena. */
function schiena(k, id, j, n, stemma) {
    const m = corpo(k, id, j, stemma, .1555), sprone = (x) => .150 + .03 * Math.abs(x);
    linea(m, passi(-.28, .28, x => [x, sprone(x)]), CUCITURA, .0022);
    linea(m, passi(-.28, .28, x => [x, sprone(x) + .0045]), FILO, .0010, [.0025, .0015]);
    // il colletto
    const collo = (x) => .013 * (1 - Math.min(Math.abs(x) / .095, 1) ** 2);
    m.beginPath(); m.moveTo(-.118, -.1); passi(-.118, .118, x => [x, collo(x) + .019 - Math.max(0, Math.abs(x) - .085) * .6]).forEach(([x, y]) => m.lineTo(x, y)); m.lineTo(.118, -.1); m.fillStyle = j.collar; m.fill();
    linea(m, passi(-.1, .1, x => [x, collo(x) + .023]), CUCITURA, .0018);

    // il nome sullo sprone, su una targhetta cucita
    const tw = NOMI[k].split('').reduce((a, x) => a + LETTERE[x][0] + 15, -15) * .062 / 280 + .014, cima = .071;
    m.fillStyle = 'rgba(0, 0, 0, .06)'; m.fillRect(-tw, cima - .009, tw * 2, .080);
    m.setLineDash([.003, .002]); m.strokeStyle = CUCITURA; m.lineWidth = .0014; m.strokeRect(-tw, cima - .009, tw * 2, .080); m.setLineDash([]);
    parola(m, NOMI[k], cima, .062, j.num);
    numero(m, n, .172, .275, j, dettagli(k, id, j)[1]);
    return m;
}

/** Il petto: collo a V, etichetta della lega, scritta, numero e toppe. Nel collo si vede l'interno della schiena. `toppe` = { capitano, partita, lega }, tele quadrate. */
function petto(k, id, j, n, stemma, toppe) {
    const m = corpo(k, id, j, stemma, .125);
    const scollo = [[-.108, -.1], [-.092, .002], [0, .108], [.092, .002], [.108, -.1]], area = () => { m.beginPath(); scollo.forEach(([x, y]) => m.lineTo(x, y)); m.closePath(); };
    m.save(); area(); m.clip();
    m.fillStyle = j.body; m.fill(); m.fillStyle = 'rgba(0, 0, 0, .52)'; m.fill();
    const giro = passi(-.11, .11, x => [x, .012 * (1 - (x / .11) ** 2) + .004]);
    linea(m, giro, j.collar, .026); linea(m, giro, 'rgba(0, 0, 0, .38)', .026); linea(m, giro.map(([x, y]) => [x, y + .014]), 'rgba(0, 0, 0, .55)', .002);
    m.fillStyle = '#C9CACC'; m.fillRect(-.017, .026, .034, .020);
    m.restore();
    m.lineJoin = 'miter'; linea(m, scollo, 'rgba(0, 0, 0, .35)', .030); linea(m, scollo, j.collar, .024);
    const fuori = [[-.122, -.1], [-.104, .006], [0, .126], [.104, .006], [.122, -.1]]; linea(m, fuori, CUCITURA, .0016); m.lineJoin = 'round';
    if (j.word) parola(m, NOMI[k], .184, .030, j.wordColor || (j.body === '#FFFFFF' ? j.num : '#FFFFFF'));
    numero(m, n, .252, .240, j, dettagli(k, id, j)[1]);
    m.imageSmoothingQuality = 'high';
    const posa = (t, x, y, l) => { if (!t) return; m.save(); m.shadowColor = 'rgba(0, 0, 0, .45)'; m.shadowBlur = 5; m.shadowOffsetY = 2; m.drawImage(t, x - l / 2, y - l / 2, l, l); m.restore(); };
    posa(toppe.lega, 0, .152, .035); posa(toppe.capitano, -.140, .186, .094); posa(toppe.partita, .140, .186, .112);
    return m;
}

/** Una gamba di fianco: x dal centro, y = metri dalla vita. Le due gambe sono uguali, si vede il fuori di entrambe. */
function gamba(p) {
    const [p1, p2] = p.piping || [], g = telo(p.body, 0);
    const mezzo = [[0, 0], [.001, .05], [.009, .12], [.0115, .20], [.006, .30], [.001, .45], [0, .60], [0, .82]];
    const fianco = passi(0, .82, y => { const i = Math.min(mezzo.length - 2, mezzo.findLastIndex(q => q[1] <= y)), [a, ya] = mezzo[i], [b, yb] = mezzo[i + 1]; return [a + (b - a) * (y - ya) / (yb - ya), y]; }, 60);
    if (p1) linea(g, fianco, p1, .046);
    if (p2) linea(g, fianco, p2, .017);
    for (const d of [-.0245, .0245]) linea(g, fianco.map(([x, y]) => [x + d, y]), CUCITURA, .0014);
    // la cintura nei suoi passanti
    g.fillStyle = p.body; g.fillRect(-.5, 0, 1, .040);
    if (p1) { g.fillStyle = p1; g.fillRect(-.5, .009, 1, .021); linea(g, [[-.5, .009], [.5, .009]], CUCITURA, .001); linea(g, [[-.5, .030], [.5, .030]], CUCITURA, .001); }
    for (const x of [-.066, .004, .074]) { g.fillStyle = p.body; g.fillRect(x - .007, .003, .014, .034); g.strokeStyle = CUCITURA; g.lineWidth = .001; g.strokeRect(x - .007, .003, .014, .034); }
    linea(g, [[-.5, .040], [.5, .040]], CUCITURA, .002);
    linea(g, [[-.5, .0445], [.5, .0445]], FILO, .001, [.0025, .0015]);
    // l'orlo elastico in fondo
    for (const y of [.772, .779]) linea(g, [[-.5, y], [.5, y]], CUCITURA, .0014, [.003, .0015]);
    return g;
}

/** Un calzettone: y = metri dall'orlo. */
function calza(sk) {
    const g = telo(sk.body, 0);
    if (sk.top) { g.fillStyle = sk.top; g.fillRect(-.5, 0, 1, .22); }
    if (sk.bands?.length) for (const y of [.085, .135]) { g.fillStyle = sk.bands[0]; g.fillRect(-.5, y, 1, .028); }
    for (let x = -.054; x < .055; x += .0045) linea(g, [[x, 0], [x, .034]], 'rgba(0, 0, 0, .16)', .0012);        // l'orlo a coste
    linea(g, [[-.5, .036], [.5, .036]], CUCITURA, .0014);
    return g;
}
/**
 * I colori delle scarpe [tomaia, fascia, suola], come da regola NFL: nero, bianco o un colore ufficiale della squadra
 * (o loro combinazioni), con lo stesso colore dominante per tutti. Con la Rivalry vale il colore della maglia storica.
 */
const NERO = '#17181A', BIANCO = '#F3F3F0';
function coloriScarpa(k, id) {
    const { identity: a, secondary: b, throwback: t } = TEAM_PALETTE[k];
    return {
        capi: { home: [BIANCO, a, a], away: [a, BIANCO, BIANCO], alt: [b, a, a], rush: [BIANCO, t, a] },
        lasers: { home: [NERO, a, a], away: [BIANCO, a, a], alt: [NERO, BIANCO, a], rush: [NERO, a, t] },
        oscurus: { home: [BIANCO, a, a], away: [a, BIANCO, b], alt: [NERO, b, b], rush: [NERO, BIANCO, t] },
        sommo: { home: [a, BIANCO, b], away: [BIANCO, a, a], alt: [NERO, b, a], rush: [BIANCO, t, t] },
    }[k][id];
}
/**
 * La scarpa, senza marchi, di fianco: x da -.15 (tallone) a .15 (punta), y = altezza. Sotto, i colori pieni:
 * .30 lacci, .35 suola e conchiglia, .40 linguetta, .45 bordi e occhielli, .55 la fascia sul fianco.
 */
function scarpa(k, id) {
    const [corpo, fascia, suola] = coloriScarpa(k, id), chiara = corpo === BIANCO, g = telo(corpo, 0);
    // la trama a coste della tomaia e le cuciture
    for (let y = .02; y < .14; y += .0036) linea(g, [[-.16, y], [.16, y]], chiara ? 'rgba(0, 0, 0, .10)' : 'rgba(255, 255, 255, .09)', .0010);
    const filo = chiara ? CUCITURA : 'rgba(255, 255, 255, .30)';
    linea(g, [[-.066, .100], [-.052, .070], [-.030, .045]], filo, .0012, [.0025, .0015]);
    linea(g, [[.075, .078], [.085, .062], [.14, .050]], filo, .0010, [.0025, .0015]);
    const lacci = corpo === NERO && fascia !== BIANCO ? fascia : '#FFFFFF';
    for (const [y, colore] of [[.30, lacci], [.35, suola], [.40, corpo], [.45, corpo], [.55, fascia]]) { g.fillStyle = colore; g.fillRect(-.5, y - .02, 1, .04); }
    g.fillStyle = corpo; g.fillRect(.008, .33, .5, .04);        // davanti la suola ha il colore della tomaia
    return g;
}

/** Il colore dei LED: quello leggibile della squadra, saturato (una luce pallida non si legge come sua). Lineare. */
function led(k) {
    const h = TEAM_PALETTE[k].bright, c = [1, 3, 5].map(i => lin[parseInt(h.slice(i, i + 2), 16)]), b = Math.min(...c), m = Math.max(...c) - b;
    return m < .02 ? [1, 1, 1] : c.map(v => (v - b) / m);
}
/** Lo stesso, per il CSS. */
export const coloreLed = (k) => `rgb(${led(k).map(v => Math.round((.03 + .97 * v) ** (1 / 2.2) * 255)).join()})`;

/** L'insegna: numero, squadra e divisa a punti luminosi, come quella del Locker Room. */
export async function disegnaInsegna(canvas, { team, n, riga }) {
    const W = 128, H = 33, P = 6, FONT = "'Inter Tight', 'Arial Narrow', sans-serif", tinta = coloreLed(team);
    await document.fonts?.load(`800 20px 'Inter Tight'`).catch(() => null);
    const g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    let x = 6; const z = 23 / 200;
    g.fillStyle = tinta;
    for (const c of String(n)) { g.save(); g.translate(x, 5); g.scale(z, z); g.fill(new Path2D(BLOCCO[c][1]), 'evenodd'); g.restore(); x += BLOCCO[c][0] * z + 2; }
    x += 5;
    const testo = (s, y, corpo, colore, peso) => { g.font = `${peso} ${corpo}px ${FONT}`; g.fillStyle = colore; g.save(); g.translate(x, y); g.scale(Math.min(1, (W - x - 4) / g.measureText(s).width), 1); g.fillText(s, 0, 0); g.restore(); };
    testo(NOMI[team], 18, 17, '#fff', 800); testo(riga.toUpperCase(), 28, 9, '#a6acb5', 700);
    const d = g.getImageData(0, 0, W, H).data, o = canvas.getContext('2d');
    canvas.width = W * P; canvas.height = H * P;
    const punti = (soglia, raggio, alfa) => { for (let i = 0; i < W * H; i++) { const q = i * 4, m = Math.max(d[q], d[q + 1], d[q + 2]); if (m < soglia) continue; o.globalAlpha = alfa; o.fillStyle = `rgb(${d[q]},${d[q + 1]},${d[q + 2]})`; o.beginPath(); o.arc((i % W + .5) * P, ((i / W | 0) + .5) * P, raggio, 0, 7); o.fill(); } };
    o.fillStyle = 'rgba(255, 255, 255, .055)'; for (let i = 0; i < W * H; i++) o.fillRect((i % W + .3) * P, ((i / W | 0) + .3) * P, P * .4, P * .4);
    punti(60, P * 1.5, .10); punti(28, P * .47, 1);
}

/* La maglia sta su un canvas suo, che gira: queste righe del render (in css: .sch-gira). */
const MAGLIA = [550, 1200];
const leggi = (g) => g.getImageData(0, 0, K, K).data;
const stemmaDi = (team, u) => toppa(team, dettagli(team, u.id, u.jersey)[1][1]).catch(() => null);

/**
 * Stende i cartamodelli sul render, righe da y0 a y1. Con `maglia` disegna solo quella, senno' tutto il resto col mobile.
 * `specchia` la rovescia: il davanti e' la stessa stoffa vista dall'altra parte.
 */
function stendi(canvas, [luce, mappa, vetro], tele, { y0 = 0, y1 = luce.height, maglia = false, specchia = false, tinta = null }) {
    const { width: W, data: L } = luce, M = mappa.data, G = vetro.data, riga = W * 2 * 4, out = new ImageData(W, y1 - y0), O = out.data, c = [0, 0, 0];
    canvas.width = W; canvas.height = y1 - y0;
    for (let y = y0, j = 0; y < y1; y++) for (let x = 0; x < W; x++, j += 4) {
        const xs = specchia ? W - 1 - x : x, i = (y * W + xs) * 4;
        let r0 = 0, r1 = 0, r2 = 0, copre = 0;
        if (!maglia) {
            // il mobile: colore gia' moltiplicato per quanto copre; la luce dei LED si vede anche dove il vetro e' vuoto
            const v = (G[i] / 255) ** 2 * 2, e = (G[i + 1] / 255) ** 2 * 4;
            r0 = v + e * (tinta[0] + .06 * e); r1 = v + e * (tinta[1] + .06 * e); r2 = v + e * (tinta[2] + .06 * e);
            const cima = Math.max(r0, r1, r2, 1e-5), giu0 = curva(cima) / cima; r0 *= giu0; r1 *= giu0; r2 *= giu0;
            copre = Math.min(1, Math.max(G[i + 2] / 255, r0, r1, r2));
        }
        const a = Math.max(0, Math.min(1, (L[i + 2] - 16) * 1.12 / 255));      // sotto e' la grana della compressione
        const o = y * riga + xs * 4, b = o + W * 4, codice = a && Math.round(M[o + 2] / 30), sua = codice === 3 || codice === 4;
        if (codice && sua === maglia) {
            const D = tele[(codice + 1) >> 1], dentro = codice & 1, px = (M[o] * 256 + M[b]) / 65535 * K;
            const tx = Math.max(0, Math.min(K - 1.001, (specchia ? K - px : px) - .5));
            let ty = (M[o + 1] * 256 + M[b + 1]) / 65535; if (sua) ty = 1 - ty;       // la mappa della maglia sale, le altre scendono
            if (codice === 7) ty = .45;                                       // la fodera della scarpa: tinta unita
            ty = Math.max(0, Math.min(K - 1.001, ty * K - .5));
            const cx = tx | 0, cy = ty | 0, gx = tx - cx, gy = ty - cy, q = (cy * K + cx) * 4, giu = q + K * 4;
            for (let k = 0; k < 3; k++) c[k] = (lin[D[q + k]] * (1 - gx) + lin[D[q + 4 + k]] * gx) * (1 - gy) + (lin[D[giu + k]] * (1 - gx) + lin[D[giu + 4 + k]] * gx) * gy;
            const pieno = Math.max(c[0], c[1], c[2]), forza = VERA[Math.round(Math.min(1, pieno) * 1024)];
            const lu = (L[i] / 255) ** 2 * 3 * .80 * (dentro ? .5 : 1), ri = (L[i + 1] / 255) ** 2 * 6 * (codice === 8 ? .03 : .012), nero = .010 * Math.max(0, 1 - pieno * 25);   // i neri prendono un filo di luce, o le pieghe spariscono
            for (let k = 0; k < 3; k++) c[k] = (c[k] * forza + nero) * lu + ri;
            // la curva lavora sul canale piu' alto e tiene la tinta
            const m = Math.max(c[0], c[1], c[2], 1e-5), s = curva(m) / m;
            r0 = c[0] * s * a + r0 * (1 - a); r1 = c[1] * s * a + r1 * (1 - a); r2 = c[2] * s * a + r2 * (1 - a); copre = a + copre * (1 - a);
        }
        if (copre < .004) continue;
        O[j] = 255 * Math.min(1, r0 / copre) ** (1 / 2.2); O[j + 1] = 255 * Math.min(1, r1 / copre) ** (1 / 2.2); O[j + 2] = 255 * Math.min(1, r2 / copre) ** (1 / 2.2);
        O[j + 3] = 255 * copre;
    }
    canvas.getContext('2d').putImageData(out, 0, 0);
}

/**
 * Disegna l'armadietto con la divisa `u` (una voce di UNIFORMS) in `mobile` e la maglia di spalle in `retro`; i canvas
 * prendono la misura del render. Lancia se i file del render non arrivano.
 */
export async function disegnaDivisa({ mobile, retro }, { team, u, n }) {
    const [render, stemma] = await Promise.all([carica(), stemmaDi(team, u)]);
    if (!mobile.isConnected) return;
    stendi(mobile, render, [null, leggi(gamba(u.pants)), null, leggi(calza(u.pants.socks || { body: '#FFFFFF' })), leggi(scarpa(team, u.id))], { tinta: led(team) });
    stendi(retro, render, [null, null, leggi(schiena(team, u.id, u.jersey, n, stemma))], { y0: MAGLIA[0], y1: MAGLIA[1], maglia: true });
}
/** Il davanti della maglia, con le toppe (`petto`). */
export async function disegnaDavanti(canvas, { team, u, n, toppe }) {
    const [render, stemma] = await Promise.all([carica(), stemmaDi(team, u)]);
    if (!canvas.isConnected) return;
    stendi(canvas, render, [null, null, leggi(petto(team, u.id, u.jersey, n, stemma, toppe))], { y0: MAGLIA[0], y1: MAGLIA[1], maglia: true, specchia: true });
}
