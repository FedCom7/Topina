/**
 * Lo stadio del Super Bowl visto a piombo, come da un elicottero: tre anelli,
 * il tetto e il fuori (piazzale, strade, parcheggi, alberi). Lo usa solo la
 * card della finale in home (sb-pregame-3d.js); lo stadio del Game Center
 * (gc-stadio.js) e' un'altra cosa e NON va toccato per questa card.
 *
 * Ogni piano si disegna UNA volta su una tela e poi non si ridisegna piu': la
 * camera muove solo la scala dei livelli, che la scheda video compone da sola.
 *
 * Dei cinque stadi (TETTI) il fuori cambia: cristallo, quello in linea, e' il modello 3D
 * della finale coi colori delle due squadre, petali usa la foto aerea qui sotto,
 * cupola l'AT&T Stadium: il terreno e' una ortofoto pubblica, il tetto e'
 * ricostruito a piombo con le misure vere (scripts/pregame-att.py), siro uno
 * stadio aperto sul modello del nuovo San Siro (scripts/pregame-siro.py),
 * gillette lo stadio dei Patriots com'e' in foto (scripts/pregame-gillette.py).
 *
 * Il pubblico e' una persona per posto, coi colori mescolati (guardaroba).
 * Il fuori di petali viene dalla foto aerea della card di sempre
 * (scripts/pregame-fuori.py, la prima versione col fuori disegnato sembrava un
 * plastico). La luce segue la foto: sole da nord-est, ombre a sud-ovest.
 * La prima versione ridisegnava la folla WebGL a ogni fotogramma, e scattava.
 *
 * Unita': quelle dello SVG del campo (2432x1760, field-gc-svg.js), ~17 per
 * iarda. `d` = quanto fuori dal bordo del campo, `z` = quota (per la parallasse).
 */
export const VISTA = { w: 2432, h: 2432 / 1.75, cx: 1213.5, cy: 862 };
const L = 58, R = 2374, T = 96, B = 1628, RAG = 60;
const ANELLI = [
    { id: 'uno', da: 0, a: 250, orlo: 380, z: 80, px: .9 },
    { id: 'due', da: 262, a: 480, orlo: 640, z: 210, px: .6 },
    { id: 'tre', da: 492, a: 715, orlo: 815, z: 360, px: .6 },
];
const TETTO = 815;
const SOLE = [-.62, .78];                 // dove cadono le ombre

// le immagini di scripts/pregame-fuori.py. FOTO: un pixel della foto in unita'
// del mondo (l'ovale del Rose Bowl finisce sotto il tetto), il suo centro e i margini
const FOTO = { k: 2.0624, cx: 1516 + 130, cy: 865 + 110, w: 3040 + 260, h: 1704 + 220 };
const carica = (nome) => { const im = new Image(); im.src = new URL(`../../images/pregame/${nome}`, import.meta.url).href; return im.decode().then(() => im); };

const semi = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const respira = () => new Promise(ok => setTimeout(ok));

/** Il livello: un canvas che copre il rettangolo del mondo, piazzato in percentuale sulla card. */
function tela(cls, x0, y0, w, h, px) {
    const cv = document.createElement('canvas');
    cv.className = `sb3-piano ${cls}`;
    cv.width = Math.round(w * px); cv.height = Math.round(h * px);
    piazza(cv, x0, y0, w, h);
    const c = cv.getContext('2d');
    c.scale(px, px); c.translate(-x0, -y0);
    return [cv, c];
}
export function piazza(el, x0, y0, w, h) {
    const X = (v) => `${(v / VISTA.w * 100).toFixed(3)}%`, Y = (v) => `${(v / VISTA.h * 100).toFixed(3)}%`;
    Object.assign(el.style, { left: X(x0 - VISTA.cx + VISTA.w / 2), top: Y(y0 - VISTA.cy + VISTA.h / 2), width: X(w), height: Y(h),
        transformOrigin: `${((VISTA.cx - x0) / w * 100).toFixed(3)}% ${((VISTA.cy - y0) / h * 100).toFixed(3)}%` });
}

/** Il contorno dello stadio a distanza d dal campo. */
function giro(c, d) { c.roundRect(L - d, T - d, R - L + 2 * d, B - T + 2 * d, RAG + d); }
function corona(c, da, a, stile) { c.beginPath(); giro(c, a); giro(c, da); c.fillStyle = stile; c.fill('evenodd'); }
function filo(c, d, largo, stile) { c.beginPath(); giro(c, d); c.lineWidth = largo; c.strokeStyle = stile; c.stroke(); }

/** Cammina lungo il contorno a passo fisso: f(x, y, seSuUnaScala). */
function cammina(d, passo, f) {
    const x0 = L + RAG, x1 = R - RAG, y0 = T + RAG, y1 = B - RAG, r = RAG + d;
    const scala = (v, m, larg) => { const q = ((v % m) + m) % m; return Math.min(q, m - q) < larg; };
    for (let x = x0; x < x1; x += passo) { const s = scala(x - VISTA.cx, 178, 7); f(x, T - d, s); f(x, B + d, s); }
    for (let y = y0; y < y1; y += passo) { const s = scala(y - VISTA.cy, 178, 7); f(L - d, y, s); f(R + d, y, s); }
    const n = Math.round(Math.PI / 2 * r / passo);
    [[x1, y1, 0], [x0, y1, 1], [x0, y0, 2], [x1, y0, 3]].forEach(([cx, cy, q]) => {
        for (let i = 0; i < n; i++) { const a = (q + i / n) * Math.PI / 2; f(cx + r * Math.cos(a), cy + r * Math.sin(a), scala(a * r, Math.PI / 12 * r, 7)); }
    });
}

/** Una persona dall'alto: l'ombra lunga del pomeriggio, spalle, testa. */
function persona(c, r, x, y, maglia, casco) {
    c.save(); c.translate(x, y);
    c.strokeStyle = 'rgba(6,12,10,.42)'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(SOLE[0] * 26, SOLE[1] * 26); c.stroke();
    c.rotate(r() * Math.PI);
    c.fillStyle = maglia; c.beginPath(); c.ellipse(0, 0, 11, 6.6, 0, 0, 7); c.fill();
    c.fillStyle = casco || ['#2a1c13', '#15110e', '#4b3422', '#8b6b43'][Math.floor(r() * 4)];
    c.beginPath(); c.arc(0, 0, 4.6, 0, 7); c.fill();
    c.restore();
}

/* ─── Il pubblico ───────────────────────────────────────────────────
   Una finale ha due curve, non due meta': da ogni parte i colori di casa sono
   piu' fitti, verso il centro si mescolano, e quattro spettatori su dieci non
   tifano nessuna delle due (bianco, jeans, giacche scure). */
const NEUTRI = [['#e8e6e0', 20], ['#c9c7c1', 10], ['#8b8f95', 11], ['#2a2d33', 14], ['#17181c', 10], ['#28344c', 10], ['#50658a', 9], ['#93302f', 5], ['#b79a76', 5], ['#55624c', 3], ['#6d4a3a', 3]];
const TESTE = ['#2a1c13', '#15110e', '#4b3422', '#8b6b43', '#c9a987', '#e4e2dc', '#23314f'];
/** Chi sceglie la maglia: x = dove sta, fuori = in piazza (meno tifo, piu' mescolati). */
function guardaroba(pa, pb, r, fuori) {
    const tifo = (p) => [p.bright, p.bright, p.bright, p.identity, p.identity, p.secondary, mix(p.bright, '#ffffff', .4), mix(p.bright, '#0b0d10', .3)].filter(Boolean), A = tifo(pa), B = tifo(pb);
    const giro = NEUTRI.flatMap(([c, n]) => Array(n).fill(c)), uno = (v) => v[Math.floor(r() * v.length)], larga = fuori ? 3200 : 560, quota = fuori ? .4 : .6;
    return (x) => r() < quota ? uno(r() < 1 / (1 + Math.exp((x - CX) / larga)) ? A : B) : uno(giro);
}
/** Uno spettatore: spalle e testa. `a` = dove guarda, `luce` 0..1. */
function spettatore(c, r, x, y, a, col, luce, g = 1) {
    c.fillStyle = luce < .97 ? mix(col, '#0a0f1a', (1 - luce) * .85) : col; c.beginPath(); c.ellipse(x, y, 4.1 * g, 5.4 * g, a, 0, 7); c.fill();
    const t = TESTE[Math.floor(r() * TESTE.length)]; c.fillStyle = luce < .97 ? mix(t, '#0a0f1a', (1 - luce) * .85) : t; c.beginPath(); c.arc(x - Math.cos(a) * 1.2 * g, y - Math.sin(a) * 1.2 * g, 2.5 * g, 0, 7); c.fill();
}
/** La gente di scripts/pregame_vita.py: Int16 x, Int16 y, Uint8 luce. I primi `seduti` guardano il campo. */
async function leggiGente(nome) {
    const b = await fetch(new URL(`../../images/pregame/${nome}`, import.meta.url)).then(x => { if (!x.ok) throw new Error(nome); return x.arrayBuffer(); }), n = b.byteLength / 5;
    return { n, x: new Int16Array(b, 0, n), y: new Int16Array(b, 2 * n, n), l: new Uint8Array(b, 4 * n, n) };
}
async function popola(c, nome, pa, pb, seduti = 0, limiti = null) {
    const g = await leggiGente(nome), r = semi(53), dentro = guardaroba(pa, pb, r, false), fuori = guardaroba(pa, pb, r, true);
    for (let i = 0; i < g.n; i++) {
        const x = CX + g.x[i], y = CY + g.y[i], l = Math.min(1, g.l[i] / 200), s = i < seduti;
        if (limiti && (Math.abs(g.x[i]) > limiti[0] || Math.abs(g.y[i]) > limiti[1])) continue;
        if (!s) { c.fillStyle = `rgba(8,12,20,${(.42 * l).toFixed(2)})`; c.beginPath(); c.ellipse(x - 8, y + 2, 9, 4.5, 0, 0, 7); c.fill(); }
        spettatore(c, r, x, y, s ? normale(x, y) : r() * 6.28, (s ? dentro : fuori)(x), s ? l * (.8 + r() * .25) : l, s ? 1 : 1.55);
        if (i % 9000 === 8999) await respira();
    }
}

/** Meta' stadio per squadra, con lo stacco netto sulla linea delle 50. */
function mezzi(c, a, b, k) {
    const g = c.createLinearGradient(VISTA.cx - 1, 0, VISTA.cx + 1, 0);
    g.addColorStop(0, mix(a, '#07090c', k)); g.addColorStop(1, mix(b, '#07090c', k));
    return g;
}

/** I settori fra due scale, lungo il contorno: f(angolo in fuori, larghezza in angolo o in unita', punto a distanza d). */
function settori(d, a, f) {
    const x0 = L + RAG, x1 = R - RAG, y0 = T + RAG, y1 = B - RAG;
    const dritto = (n, lungo, punto, ang) => { for (let i = 0; i < n; i++) f(ang, lungo / n, punto((i + .5) * lungo / n), 0); };
    const nx = Math.round((x1 - x0) / 178), ny = Math.round((y1 - y0) / 178);
    dritto(nx, x1 - x0, t => [x0 + t, T - d], -Math.PI / 2);
    dritto(nx, x1 - x0, t => [x0 + t, B + d], Math.PI / 2);
    dritto(ny, y1 - y0, t => [L - d, y0 + t], Math.PI);
    dritto(ny, y1 - y0, t => [R + d, y0 + t], 0);
    const n = Math.max(4, Math.round(Math.PI / 2 * (RAG + (d + a) / 2) / 178)), q = Math.PI / 2 / n;
    [[x1, y1], [x0, y1], [x0, y0], [x1, y0]].forEach(([cx, cy], k) => { for (let i = 0; i < n; i++) f(k * Math.PI / 2 + (i + .5) * q, q, [cx, cy], RAG + d); });
}

export function anello(i, pa, pb, apre = 690) {
    const A = ANELLI[i], m = A.orlo + 30, r = semi(31 + i), alto = A.a - A.da;
    const [cv, c] = tela(`sb3-${A.id}`, L - m, T - m, R - L + 2 * m, B - T + 2 * m, A.px);
    // sotto l'anello di sopra: il corridoio, al buio (si scopre un filo quando la camera scende)
    corona(c, A.a, A.orlo, '#14161a');
    corona(c, A.da, A.a, '#4a4740');
    c.save(); c.beginPath(); giro(c, A.a); giro(c, A.da); c.clip('evenodd');
    // le gradinate, poi una persona per posto; le scale si posano sopra
    for (let d = A.da + 14; d < A.a; d += 15) filo(c, d + 6, 3, 'rgba(18,17,16,.5)');
    const veste = guardaroba(pa, pb, r, false);
    for (let d = A.da + 20; d < A.a - 4; d += 15) cammina(d, 9.6, (x, y) => { if (r() > .035) spettatore(c, r, x + (r() - .5) * 2.4, y + (r() - .5) * 2.4, normale(x, y), veste(x), .8 + r() * .25, 1.12); });
    const scale = [];
    settori(A.da, A.a, (ang, largo, [px, py], raggio) => {
        if (!raggio) return scale.push([px + Math.sin(ang) * largo / 2, py + Math.cos(ang) * largo / 2, ang]);
        [ang + largo / 2, ...(Math.abs((ang - largo / 2) % (Math.PI / 2)) < .001 ? [ang - largo / 2] : [])].forEach(a => scale.push([px + Math.cos(a) * raggio, py + Math.sin(a) * raggio, a]));
    });
    // le scale di cemento e, ogni due, il vomitorio
    scale.forEach(([x, y, a], k) => {
        c.save(); c.translate(x, y); c.rotate(a);
        c.fillStyle = 'rgba(201,192,174,.62)'; c.fillRect(0, -3.4, alto, 6.8);
        c.fillStyle = 'rgba(60,54,46,.4)'; for (let d = 4; d < alto; d += 9) c.fillRect(d, -3.4, 2, 6.8);
        if (i && k % 2) { c.fillStyle = '#d5cfc2'; c.fillRect(alto * .4, -15, 46, 30); c.fillStyle = '#17181b'; c.fillRect(alto * .4 + 5, -10, 41, 20); }
        c.restore();
    });
    // l'ombra di quello che sta sopra: il bordo dell'anello seguente, poi il tetto
    const ombra = (d, lunga, k) => { c.save(); c.beginPath(); c.rect(L - 2 * m, T - 2 * m, R - L + 4 * m, B - T + 4 * m); c.translate(SOLE[0] * lunga, SOLE[1] * lunga); giro(c, d); c.fillStyle = `rgba(9,14,30,${k})`; c.fill('evenodd'); c.restore(); };
    if (i < 2) ombra(ANELLI[i + 1].da, 60, .5);
    ombra(apre, [250, 185, 105][i], .5);
    for (let k = 0; k < 4; k++) filo(c, A.a - k * 5, 8, 'rgba(0,0,0,.13)');
    c.restore();
    // la balaustra davanti: cemento, e il filo LED nel colore
    corona(c, A.da - 2, A.da + 13, '#cbc4b6');
    filo(c, A.da + 12, 2.5, 'rgba(0,0,0,.5)');
    if (i) filo(c, A.da + 4, 5, mezzi(c, mix(pa.bright, '#ffffff', .3), mix(pb.bright, '#ffffff', .3), 0));
    // il muro di fuori, dove il coronamento lo lascia scoperto
    if (i === 2) { corona(c, A.a - 2, TETTO, '#77756f'); filo(c, TETTO - 3, 8, '#55534f'); cammina(765, 60, (x, y) => { c.save(); c.translate(x, y); c.rotate(normale(x, y)); c.fillStyle = 'rgba(30,30,32,.4)'; c.fillRect(-46, -2, 92, 4); c.restore(); }); }
    return { el: cv, z: A.z };
}

/* ─── Il coronamento ───────────────────────────────────────────────
   Tre versioni per la cima dello stadio, dagli stadi NFL che si riconoscono
   dall'alto. Un piano a se', piu' in alto degli anelli. `apre` = fin dove
   arriva il buco sul campo (serve all'ombra sulle tribune). */
export const TETTI = {
    petali: { apre: 600, da: 'Mercedes-Benz Stadium, Atlanta' },
    siro: { apre: 610, camera: { parte: .222, scivola: .37 }, da: 'il nuovo San Siro (Generali Stadium), a Foxborough' },
    // la foto dello stadio vero ha gia' le sue tribune: niente anelli disegnati, e resta anche a scena ferma
    gillette: { foto: true, camera: { parte: .26, scivola: .37 }, da: 'Gillette Stadium, Foxborough' },
    // prologo: il tetto che si apre, prima dell'inno
    cristallo: { apre: 300, prologo: 3400, camera: { parte: .205, scivola: .32 }, da: 'il modello 3D della finale, reso in images/pregame/sbs-*' },
    cupola: { apre: 300, prologo: 3400, camera: { parte: .212, scivola: .32 }, da: 'AT&T Stadium, Arlington' },
};
const CX = VISTA.cx, CY = VISTA.cy, MX = (R - L) / 2, MY = (B - T) / 2;

/** Il contorno come percorso unico: t da 0 a 1 in senso orario dall'angolo in alto a sinistra; la normale non dipende da d. */
function punto(t, d) {
    const r = RAG + 500, a = 2 * (MX - RAG), b = 2 * (MY - RAG), q = Math.PI / 2 * r, tot = 2 * (a + b) + 4 * q;
    let s = ((t % 1) + 1) % 1 * tot;
    const x0 = L + RAG, x1 = R - RAG, y0 = T + RAG, y1 = B - RAG, giri = [
        [a, u => [x0 + u, y0, -Math.PI / 2]], [q, u => [x1, y0, -Math.PI / 2 + u / r]], [b, u => [x1, y0 + u, 0]], [q, u => [x1, y1, u / r]],
        [a, u => [x1 - u, y1, Math.PI / 2]], [q, u => [x0, y1, Math.PI / 2 + u / r]], [b, u => [x0, y1 - u, Math.PI]], [q, u => [x0, y0, Math.PI + u / r]]];
    for (const [l, f] of giri) { if (s <= l) { const [x, y, n] = f(s); return { x: x + Math.cos(n) * (RAG + d), y: y + Math.sin(n) * (RAG + d), a: n }; } s -= l; }
}
const poligono = (c, pp) => { c.beginPath(); pp.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
const linea = (c, x0, y0, x1, y1, l, col) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = l; c.strokeStyle = col; c.stroke(); };
/** Una trave a traliccio: due correnti e le diagonali. */
function traliccio(c, x0, y0, x1, y1, l, col = '#eceae4') {
    const n = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    c.save(); c.translate(x0, y0); c.rotate(a);
    c.lineWidth = l * .13; c.strokeStyle = col; c.beginPath();
    for (let x = 0, k = 0; x < n; x += l, k++) { c.moveTo(x, k % 2 ? l / 2 : -l / 2); c.lineTo(Math.min(n, x + l), k % 2 ? -l / 2 : l / 2); }
    c.stroke(); c.lineWidth = l * .2; c.beginPath(); c.moveTo(0, -l / 2); c.lineTo(n, -l / 2); c.moveTo(0, l / 2); c.lineTo(n, l / 2); c.stroke();
    c.restore();
}
const ombrato = (c, dx, blur, k, f) => { c.save(); c.shadowColor = `rgba(6,9,18,${k})`; c.shadowBlur = blur; c.shadowOffsetX = SOLE[0] * dx; c.shadowOffsetY = SOLE[1] * dx; f(); c.restore(); };
function sporco(c, r, n, k = 1) {
    for (let i = 0; i < n; i++) { const q = r(); c.fillStyle = q < .55 ? `rgba(60,58,54,${(q * .12 * k).toFixed(3)})` : `rgba(255,255,255,${((q - .5) * .2 * k).toFixed(3)})`; c.beginPath(); c.arc(CX + (r() - .5) * 4400, CY + (r() - .5) * 3700, 8 + r() * 46, 0, 7); c.fill(); }
}
const metallo = (c, a, b) => { const g = c.createLinearGradient(CX + 1500, CY - 1300, CX - 1500, CY + 1300); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

/** Atlanta: otto petali a girandola, tirati indietro, e l'halo tutto intorno all'apertura. */
function petali(c, r, pa, pb, sb) {
    const N = 8, dentro = 606, fuori = 890;
    ombrato(c, 40, 20, .55, () => corona(c, dentro + 40, fuori, metallo(c, '#8f98a3', '#5d6671')));
    c.save(); c.beginPath(); giro(c, fuori); giro(c, dentro + 20); c.clip('evenodd');
    cammina(760, 58, (x, y) => { c.save(); c.translate(x, y); c.rotate(normale(x, y)); c.fillStyle = 'rgba(20,26,34,.35)'; c.fillRect(-160, -1.4, 320, 2.8); c.restore(); });
    sporco(c, r, 500, .8); c.restore();
    // ogni petalo parte largo dall'orlo e finisce in punta sul petalo dopo
    for (let i = 0; i < N; i++) {
        const t = (i + .25) / N, P = (k, d) => { const q = punto(t + k / N, d); return [q.x, q.y]; };
        const orlo = []; for (let k = 0; k <= 12; k++) orlo.push(P(k / 12 * 1.02, fuori - 26));
        const punta = P(1.34, dentro + 34), radice = []; for (let k = 0; k <= 6; k++) radice.push(P(.62 - k / 6 * .5, dentro + 26 + k * 8));
        const luce = Math.cos(punto(t + .5 / N, 700).a + Math.PI / 4);        // verso il sole, a nord-est
        ombrato(c, 54, 16, .85, () => { poligono(c, [...orlo, punta, ...radice]); c.fillStyle = mix('#ccd2d9', luce > 0 ? '#ffffff' : '#7c8590', Math.abs(luce) * .7); c.fill(); });
        // la piega: la falda in ombra e i cuscini traslucidi
        c.save(); poligono(c, [...orlo, punta, ...radice]); c.clip();
        poligono(c, [orlo[12], punta, radice[0], P(.72, fuori - 26)]); c.fillStyle = 'rgba(28,38,54,.46)'; c.fill();
        for (let k = 1; k < 9; k++) { const o = orlo[Math.min(12, Math.round(k * 1.4))]; linea(c, ...o, ...punta, 3, 'rgba(60,72,90,.42)'); }
        for (let k = 1; k < 4; k++) { const a = P(-.05, fuori - 26 - k * 62), b = P(1.2, fuori - 26 - k * 62); const q = []; for (let z = 0; z <= 10; z++) q.push(P(-.05 + z * .125, fuori - 26 - k * 62)); c.beginPath(); q.forEach(([x, y], z) => z ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = 2.4; c.strokeStyle = 'rgba(60,72,90,.3)'; c.stroke(); }
        c.restore();
        poligono(c, [...orlo, punta, ...radice]); c.lineWidth = 7; c.strokeStyle = '#2b323c'; c.stroke();
        traliccio(c, ...orlo[0], ...radice[6], 22); linea(c, ...orlo[12], ...punta, 7, '#f7f8f9');
    }
    filo(c, fuori - 6, 14, '#454c56'); filo(c, fuori - 16, 4, '#e8ebee');
    // l'halo: lo schermo ad anello, meta' per squadra, con la scritta che gira
    ombrato(c, 34, 14, .7, () => corona(c, dentro - 26, dentro + 30, '#14161a'));
    corona(c, dentro - 20, dentro + 23, mezzi(c, pa.bright, pb.bright, .12));
    filo(c, dentro - 20, 4, 'rgba(255,255,255,.75)'); filo(c, dentro + 23, 3, 'rgba(255,255,255,.45)');
    c.font = '900 31px "Inter Tight", Inter, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const frase = `SUPER BOWL ${sb}  ★  `, volte = 14, tot = frase.length * volte;
    for (let k = 0; k < tot; k++) { const q = punto(k / tot, dentro + 2); c.save(); c.translate(q.x, q.y); c.rotate(q.a + Math.PI / 2); c.fillText(frase[k % frase.length], 0, 0); c.restore(); }
}

/* ── I due stadi fatti di immagini ──────────────────────────────── */
/** Un'immagine di images/pregame messa nel mondo: x0,y0,x1,y1 dal centro del campo, in unita'. */
async function quadro(nome, x0, y0, x1, y1, px, cls = 'sb3-tetto') {
    const im = await carica(nome), [cv, c] = tela(cls, CX + x0, CY + y0, x1 - x0, y1 - y0, px || im.naturalWidth / (x1 - x0));
    c.imageSmoothingQuality = 'high'; c.drawImage(im, CX + x0, CY + y0, x1 - x0, y1 - y0);
    return [cv, c];
}

/* AT&T Stadium: 1 pixel di lavoro = 0,3 m = 6 unita', cioe' in scala vera col
   campo (l'apertura vera e' 78 x 125 m). Numeri come in pregame-att.py. */
const ATT = { k: 6, fuori: [-1100, -650, 1100, 650], tetto: [-600, -460, 600, 460], buco: [-207, -141, 207, 141], pannello: [-226, -150, 0, 150] };
const att = (v) => v.map(x => x * ATT.k);
async function attFuori(pa, pb) {
    const [cv, c] = await quadro('att-fuori.jpg', ...att(ATT.fuori));
    await popola(c, 'att-gente.bin', pa, pb);
    // sotto il tetto e' buio: si vede solo attorno alle tribune, quando i pannelli si aprono
    c.fillStyle = '#101216'; c.beginPath(); c.ellipse(CX, CY, 2650, 2150, 0, 0, 7); c.fill();
    return { el: cv, z: 0 };
}
async function attTetto() {
    const [cv, c] = await quadro('att-tetto.webp', ...att(ATT.tetto)), [x0, y0, x1, y1] = att(ATT.buco);
    // lo spessore del tetto: dal lato del sole l'ombra entra nel buco
    [[x1, 0, x1 - 330, 0, .62], [0, y0, 0, y0 + 230, .5], [x0, 0, x0 + 90, 0, .4], [0, y1, 0, y1 - 80, .35]].forEach(([a, b, d, e, k]) => { const g = c.createLinearGradient(CX + a, CY + b, CX + d, CY + e); g.addColorStop(0, `rgba(8,13,26,${k})`); g.addColorStop(1, 'rgba(8,13,26,0)'); c.fillStyle = g; c.fillRect(CX + x0, CY + y0, x1 - x0, y1 - y0); });
    // il telaio dell'apertura: la trave che gira tutto intorno, col suo spessore in ombra
    [[34, '#8d959c'], [24, '#dfe3e5'], [7, '#59626b']].forEach(([l, col]) => { c.lineWidth = l; c.strokeStyle = col; c.strokeRect(CX + x0 + 6, CY + y0 + 6, x1 - x0 - 12, y1 - y0 - 12); });
    const [px0, py0, px1, py1] = att(ATT.pannello), im = await carica('att-pannello.webp'), w = px1 - px0, h = py1 - py0, coda = 300;
    // i due pannelli, uno per verso: scorrono sui binari degli archi fin sopra il tetto fisso
    const guaina = document.createElement('div'); guaina.className = 'sb3-piano'; piazza(guaina, CX - 3000, CY - 1200, 6000, 2400);
    const scorrono = [-1, 1].map(v => {
        const x = v < 0 ? px0 : px0 + w, [p, k] = tela('sb3-pannello', CX + x - coda, CY + py0 - 30, w + coda + 30, h + 60, .34), X = CX + x, Y = CY + py0;
        // l'ombra a ovest, come nella foto; quella del pannello di destra cadrebbe nel vuoto
        if (v < 0) { const g = k.createLinearGradient(X - 170, 0, X, 0); g.addColorStop(0, 'rgba(38,52,78,.42)'); g.addColorStop(1, 'rgba(30,42,66,.62)'); poligono(k, [[X, Y], [X - 170, Y - 24], [X - 170, Y + h - 68], [X, Y + h]]); k.fillStyle = g; k.fill(); }
        k.imageSmoothingQuality = 'high'; k.drawImage(im, X, Y, w, h);
        k.lineWidth = 3; k.strokeStyle = 'rgba(70,84,102,.34)'; k.strokeRect(X + 1, Y + 1, w - 2, h - 2);
        Object.assign(p.style, { left: `${(x - coda + 3000) / 60}%`, top: `${(py0 - 30 + 1200) / 24}%`, width: `${(w + coda + 30) / 60}%`, height: `${(h + 60) / 24}%` });
        guaina.append(p);
        return { el: p, di: (v < 0 ? x0 + 8 - (x + w) : x1 - 8 - x) / (w + coda + 30) * 100 };
    });
    return [{ el: cv, z: 1450 }, { el: guaina, z: 1475, scorrono }];
}

/* Lo stadio del Super Bowl, di sera: triangoli accesi nei colori delle finaliste, che in mezzo si mescolano
   (scelto dall'utente, 2026-12-31). Le tele vengono dal modello 3D, stesse misure dell'AT&T. Le due luci,
   -a a sinistra e -b a destra, sono maschere bianche: il colore lo mette TEAM_PALETTE. */
const SBS = { fuori: ATT.fuori, tetto: [-700, -460, 700, 460], pannelli: [-222, -150, 222, 150], luce: 1.37 };
async function accendi(c, nome, box, pa, pb) {
    const [x0, y0, x1, y1] = att(box);
    for (const [q, p] of [['a', pa], ['b', pb]]) {
        const im = await carica(`sbs-${nome}-${q}.webp`), k = document.createElement('canvas'), g = k.getContext('2d');
        k.width = im.naturalWidth; k.height = im.naturalHeight;
        g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in';
        // piu' acceso della tinta piatta, ma senza che un canale sbatta contro il bianco: la tinta cambierebbe
        const v = [1, 3, 5].map(i => parseInt(p.identity.slice(i, i + 2), 16)), f = Math.min(SBS.luce, 255 / Math.max(...v));
        g.fillStyle = `rgb(${v.map(n => Math.round(n * f)).join(',')})`; g.fillRect(0, 0, k.width, k.height);
        c.save(); c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high'; c.drawImage(k, CX + x0, CY + y0, x1 - x0, y1 - y0); c.restore();
    }
}
async function sbsFuori() {
    const [cv, c] = await quadro('sbs-fuori.jpg', ...att(SBS.fuori));
    c.fillStyle = '#0b0c11'; c.beginPath(); c.ellipse(CX, CY, 2650, 2050, 0, 0, 7); c.fill();
    return { el: cv, z: 0 };
}
async function sbsTetto(pa, pb) {
    const [cv, c] = await quadro('sbs-tetto.webp', ...att(SBS.tetto));
    await accendi(c, 'tetto', SBS.tetto, pa, pb);
    // i due pannelli: chiusi fanno un tetto solo, coi triangoli mescolati; poi scorrono sopra quello fisso
    const [x0, y0, x1, y1] = att(SBS.pannelli), larga = x1 - x0, alta = y1 - y0;
    const [intero, k] = tela('', CX + x0, CY + y0, larga, alta, .4);
    k.drawImage(await carica('sbs-pannelli.webp'), CX + x0, CY + y0, larga, alta);
    await accendi(k, 'pannelli', SBS.pannelli, pa, pb);
    const guaina = document.createElement('div'); guaina.className = 'sb3-piano'; piazza(guaina, CX - 3000, CY - 1200, 6000, 2400);
    const scorrono = [0, 1].map(v => {
        const [p, g] = tela('sb3-pannello', CX + (v ? 0 : x0), CY + y0, larga / 2 + (v ? 0 : 12), alta, .4);      // un filo di sormonto, o in mezzo si vede la fessura
        g.drawImage(intero, CX + x0, CY + y0, larga, alta);
        Object.assign(p.style, { left: `${((v ? 0 : x0) + 3000) / 60}%`, top: `${(y0 + 1200) / 24}%`, width: `${(larga / 2 + (v ? 0 : 12)) / 60}%`, height: `${alta / 24}%` });
        guaina.append(p);
        return { el: p, di: v ? 97 : -97 };
    });
    // i fari sugli archi, che girano: visti da sopra sono fasci che escono verso fuori
    const cielo = document.createElement('div'); cielo.className = 'sb3-piano'; piazza(cielo, CX - 6000, CY - 3600, 12000, 7200);
    const girano = [-1, 1].flatMap(s => [-2700, -1900, -1100, -350, 350, 1100, 1900, 2700].map((x, i) => {
        const el = document.createElement('i'); el.className = 'sb3-faro';
        Object.assign(el.style, { left: `${(x + 6000) / 120}%`, top: `${(s * 952 + 3600) / 72}%` });
        cielo.append(el);
        const mira = s * 90 - s * x / 2700 * 42, ampio = 26 + i * 7 % 17;
        return { el, da: mira - ampio, a: mira + ampio, ms: 2600 + i * 613 % 1500 };
    }));
    return [{ el: cv, z: 1450 }, { el: guaina, z: 1475, scorrono }, { el: cielo, z: 1500, girano }];
}

/* Il nuovo San Siro: due immagini gia' pronte, il contorno e il tetto. */
async function siroFuori(pa, pb) { const [cv, c] = await quadro('siro-fuori.jpg', -5700, -3300, 5700, 3300); await popola(c, 'siro-gente.bin', pa, pb); return { el: cv, z: 0 }; }
async function siroTetto() { const [cv] = await quadro('siro-tetto.webp', -2960, -2480, 2960, 2480); return { el: cv, z: 900 }; }

/* Il Gillette: la foto e basta. Il contorno leggero e sopra lo stadio nitido, con
   una persona su ogni sedile della foto (SEDUTI: quanti ne stampa lo script). */
const SEDUTI = 71153;
async function gilletteFuori(pa, pb) {
    const [lontano, c1] = await quadro('gillette-fuori.jpg', -5300, -3050, 5300, 3050), [stadio, c2] = await quadro('gillette-dentro.jpg', -2950, -2650, 2950, 2650);
    await popola(c1, 'gillette-gente.bin', pa, pb, SEDUTI); await popola(c2, 'gillette-gente.bin', pa, pb, SEDUTI, [2990, 2690]);
    const el = document.createElement('div'); el.className = 'sb3-piano'; piazza(el, CX - 5300, CY - 3050, 10600, 6100); el.append(lontano, stadio);
    Object.assign(lontano.style, { left: 0, top: 0, width: '100%', height: '100%' });
    Object.assign(stadio.style, { left: `${2350 / 106}%`, top: `${400 / 61}%`, width: `${5900 / 106}%`, height: `${5300 / 61}%` });
    [lontano, stadio].forEach(x => { x.style.willChange = 'auto'; });
    return { el, z: 0 };
}

function petaliTetto(pa, pb, sb) {
    const m = 990, [cv, c] = tela('sb3-tetto', L - m, T - m, R - L + 2 * m, B - T + 2 * m, .56);
    petali(c, semi(77), pa, pb, sb);
    return { el: cv, z: 450 };
}
/** La direzione "in fuori" in quel punto del contorno. */
function normale(x, y) {
    const cx = Math.min(R - RAG, Math.max(L + RAG, x)), cy = Math.min(B - RAG, Math.max(T + RAG, y));
    return Math.atan2(y - cy, x - cx);
}

/** Il bordo campo: erba, panchine e gente dall'alto. */
export function bordo(pa, pb) {
    const [cv, c] = tela('sb3-bordo', L - 40, T - 40, R - L + 80, B - T + 80, .9), r = semi(9);
    c.beginPath(); giro(c, 34); c.fillStyle = '#35502b'; c.fill();
    c.save(); c.clip();
    for (let k = 0; k < 9000; k++) { c.fillStyle = r() < .5 ? 'rgba(18,34,14,.22)' : 'rgba(130,160,88,.16)'; c.fillRect(L - 30 + r() * (R - L + 60), T - 30 + r() * (B - T + 60), 3 + r() * 9, 2 + r() * 4); }
    c.restore();
    // il muro della tribuna, e l'ombra che butta
    c.save(); c.beginPath(); giro(c, 34); c.clip(); c.beginPath(); c.rect(L - 200, T - 200, R - L + 400, B - T + 400); c.translate(SOLE[0] * 34, SOLE[1] * 34); giro(c, 0); c.fillStyle = 'rgba(8,16,14,.45)'; c.fill('evenodd'); c.restore();
    c.setLineDash([18, 16]); filo(c, -34, 3, 'rgba(242,239,228,.6)'); c.setLineDash([]);
    const staff = ['#e6e7e8', '#1f242b', '#d9a514', '#aeb4bb', '#2d4a78', '#3a3f45'];
    const uno = (x, y, p) => { const m = p ? (r() < .72 ? p.identity : r() < .5 ? p.secondary : p.bright) : staff[Math.floor(r() * staff.length)]; persona(c, r, x, y, m, p && r() < .45 ? p.identity : ''); };
    [[pa, 186, -1], [pb, 1538, 1]].forEach(([p, y, v]) => {
        for (let k = 0; k < 3; k++) {
            const x = 800 + k * 285, yy = y + v * 26 - 12;
            c.fillStyle = 'rgba(6,12,10,.42)'; c.fillRect(x + SOLE[0] * 16, yy + SOLE[1] * 16, 260, 22);
            c.fillStyle = '#d8d9d6'; c.fillRect(x, yy, 260, 22); c.fillStyle = 'rgba(60,62,66,.5)'; c.fillRect(x, yy + (v < 0 ? 0 : 17), 260, 5);
        }
        for (let k = 0; k < 21; k++) if (r() < .85) uno(812 + k * 41 + r() * 8, y + v * 18, p);
        for (let k = 0; k < 34; k++) uno(770 + r() * 890, y - v * (6 + r() * 26), p);
        for (let k = 0; k < 26; k++) uno(k % 2 ? 210 + r() * 520 : 1700 + r() * 500, y + (r() - .5) * 38);
    });
    [118, 2316].forEach(x => { for (let k = 0; k < 18; k++) uno(x + (r() - .5) * 44, 330 + r() * 1060); });
    return { el: cv, z: 0 };
}

/** Il fuori: la foto vera attorno allo stadio, con l'ombra di quello disegnato. */
export async function esterno() {
    const pianta = (c, d) => { c.beginPath(); giro(c, TETTO - d); };
    const im = await carica('fuori.jpg'), { k, cx, cy, w, h } = FOTO;
    const x0 = VISTA.cx - cx * k, y0 = VISTA.cy - cy * k;
    const [cv, c] = tela('sb3-fuori', x0, y0, w * k, h * k, .38);
    c.drawImage(im, x0, y0, w * k, h * k);
    c.save(); c.translate(SOLE[0] * 170, SOLE[1] * 170); c.shadowColor = 'rgba(6,10,20,.6)'; c.shadowBlur = 12; pianta(c, 6); c.fillStyle = 'rgba(6,10,20,.58)'; c.fill(); c.restore();
    pianta(c, 10); c.fillStyle = '#14161a'; c.fill();
    return { el: cv, z: 0 };
}

/** I piani lontani, dal basso in alto; una pausa fra l'uno e l'altro per non fermare la pagina. */
export async function pianiLontani(pa, pb, quale, sb) {
    if (TETTI[quale].foto) return [await gilletteFuori(pa, pb)];
    const out = [], { apre } = TETTI[quale], fuori = { petali: esterno, siro: siroFuori, cupola: attFuori, cristallo: sbsFuori }[quale], sopra = { petali: petaliTetto, siro: siroTetto, cupola: attTetto, cristallo: sbsTetto }[quale];
    await document.fonts?.load('900 40px "Inter Tight"').catch(() => {});
    for (const f of [() => fuori(pa, pb), () => anello(1, pa, pb, apre), () => anello(2, pa, pb, apre), () => sopra(pa, pb, sb)]) { out.push(...[await f()].flat()); await respira(); }
    return out;
}
