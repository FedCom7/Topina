/**
 * La galleria della Hall of Fame, come quella vera di Canton (foto data dall'utente):
 * parete nera lucida, teste di bronzo su mensole di vetro lucido, soffitto a
 * listelli e pavimento caldo. Una mensola accesa per eletto, le altre sono spente e
 * aspettano. WebGL scritto a mano, una tela sola; si disegna solo quando qualcosa si muove.
 *
 * Le mensole sono SFALSATE come nella foto: fra due montanti c'e' una colonna da tre, poi due
 * pannelli larghi con due colonne da due, la seconda mezzo passo piu' in basso (`CAMPATA`).
 *
 * NIENTE 3D nel movimento (chiesto dall'utente): ogni posto e' visto di fronte, sempre dallo
 * stesso punto (`OCCHIO`), e la parete scorre solo di lato come un'immagine. Niente zoom.
 *
 * La testa e' il ritratto ESPN portato in bronzo (js/ui/hall-testa.js), piatto. Provati e
 * scartati dall'utente: il rilievo dai chiaroscuri, la sagoma gonfiata in 3D, la vista che
 * gira col mouse, le teche a scatola, la parete curva, l'avvicinamento al clic. ESPN manda
 * `Access-Control-Allow-Origin: *`.
 */
import { figura, BASE_V } from './hall-testa.js?v=2';

/* un posto sulla parete: passo, mensola (bordo di sopra, dal centro del posto), zoccolo, testa */
const PX = 1.42, PY = 1.8, BASE = -.36, ZOCCOLO = .09, ALTA = 1.1, FACCIA = .52, LARGA = .60, SPORGE = .62, SPESSA = .06;
const ALTO = 1.5 * PY, MONTANTE = .28;                 // mezza altezza della parete, larghezza dei montanti
/* le colonne che si ripetono: altezza dei posti (in passi, nell'ordine in cui si riempiono) e se dopo c'e' un montante */
const CAMPATA = [[[0, 1, -1], 1], [[.5, -.5], 0], [[0, -1], 1], [[.5, -.5], 0], [[0, -1], 1]], POSTI = 11;
const DIST = 13.2, OCCHIO = 2.5;                       // da dove si vede ogni posto: distanza e altezza, sempre le stesse

/* ---------- shader ---------- */
// La prospettiva e' quella del posto (`cella`), non della vista: `centro` e `scala` spostano l'immagine gia'
// fatta, quindi scorrendo nessuna forma cambia.
const VS = `attribute vec3 p; attribute vec3 n; attribute vec2 t; uniform vec3 pos, dim; uniform vec2 cella, scala; uniform float centro;
varying vec3 vP, vN; varying vec2 vT;
void main(){ vec3 w = p * dim + pos; vT = t; vN = n; vP = w;
  float q = (${DIST.toFixed(2)} - w.z) / ${DIST.toFixed(2)}; vec2 o = cella + vec2(0., ${OCCHIO.toFixed(2)}), s = o + (w.xy - o) / q;
  if (t.y > 3.5) s = vec2(w.x, w.y / q);                                   // la sala: pavimento, soffitto, parete, montanti
  gl_Position = vec4((s - vec2(centro, 0.)) * scala * q, q - .3, q); }`;
const FS = `precision highp float; varying vec3 vP, vN; varying vec2 vT;
uniform vec3 tinta; uniform vec2 cella; uniform float tipo, scorri, acceso; uniform sampler2D img;
const vec2 PASSO = vec2(${PX.toFixed(3)}, ${PY.toFixed(3)}); const vec3 LUCE = vec3(1., .955, .88);
float caso(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
void main(){
  vec3 c; float a = 1.; vec2 q = vP.xy - cella; float su = q.y - ${BASE.toFixed(3)};
  if (tipo < .5) {
    if (vT.y < .5) {                                 // la luce della mensola sulla parete: si somma
      float k = su > 0. ? exp(-su * 1.7) : .30 * exp(su * 7.); k *= smoothstep(PASSO.x * .5, .1, abs(q.x)) * smoothstep(PASSO.y * .5, .25, q.y) * smoothstep(-PASSO.y * .5, -.6, q.y);   // spenta ai bordi del posto
      c = LUCE * k * .40;
    } else if (vT.y < 1.5) {                         // mensola: lastra di vetro lucido, accesa da dentro o spenta
      float bx = ${LARGA.toFixed(2)} - abs(q.x), spigolo = smoothstep(.012, .0, bx);
      float luci = exp(-pow((q.x + .34 - vP.z * .25) * 9., 2.)) + .55 * exp(-pow((q.x - .40 - vP.z * .25) * 15., 2.));   // i faretti riflessi
      if (vN.y > .5) {                               // il piano: specchia parete, zoccolo e faretti
        float z = vP.z / ${SPORGE.toFixed(2)}, orlo = smoothstep(.94, 1., z);
        float ombra = smoothstep(.27, .19, abs(q.x)) * smoothstep(.70, .84, z) * (1. - .5 * smoothstep(.84, 1., z));
        vec3 on = LUCE * (.34 + .40 * z * z) * (1. - .45 * smoothstep(.30, .62, abs(q.x))) + LUCE * luci * .28; on = mix(on, vec3(.10, .068, .040), ombra * .85);
        vec3 off = vec3(.020, .022, .026) + vec3(.09, .10, .115) * luci * (.3 + .7 * z);
        c = mix(off, on, acceso) + vec3(1.) * orlo * mix(.20, .5, acceso) + spigolo * mix(.10, .25, acceso);
      } else {                                       // il bordo: filo di luce sopra, corpo piu' scuro, filo sotto
        float h = clamp(1. + su / ${SPESSA.toFixed(3)}, 0., 1.), filo = smoothstep(.80, .95, h), sottile = smoothstep(.16, .04, h);
        float corpo = mix(.30, .72, smoothstep(.05, .75, h)) * (1. - .5 * smoothstep(.25, .62, abs(q.x)));
        vec3 on = LUCE * corpo + vec3(1.) * filo * .55 + LUCE * sottile * .22 + LUCE * luci * .30;
        vec3 off = vec3(.012, .013, .016) + vec3(.16, .175, .20) * filo + vec3(.045) * sottile + vec3(.07, .078, .09) * luci;
        c = mix(off, on, acceso) + spigolo * mix(.06, .20, acceso);
      }
    } else if (vT.y < 2.5) c = LUCE * .20 * acceso;    // sotto la mensola
    else if (vT.y < 3.5) c = vec3(.016) + vec3(.05) * smoothstep(.012, 0., abs(su - ${ZOCCOLO.toFixed(2)})) + LUCE * .14 * smoothstep(.09, 0., su) * acceso;   // zoccolo nero
    else if (vT.y < 4.5) {                           // pavimento: terrazzo caldo, riflette la parete
      float z = vP.z; vec2 g = floor(vec2(vP.x * 26., z * 26.)); float n = caso(g);
      c = vec3(.115, .062, .030) * (.7 + .6 * n) + vec3(.55, .33, .15) * step(.955, n) * .5; c += LUCE * .085 * exp(-z * .8); c *= exp(-z * .16) * smoothstep(0., .12, z + .02);
    } else if (vT.y < 5.5) {                         // soffitto: listelli di legno
      float z = vP.z, l = fract(z * 2.1); c = vec3(.26, .105, .060) * (.75 + .25 * caso(vec2(floor(z * 2.1), 3.))) * smoothstep(.0, .10, l) * smoothstep(.72, .62, l) * (.35 + .65 * exp(-abs(z - 1.6) * .5));
    } else if (vT.y < 6.5) {                         // parete nera lucida, con un riflesso largo che scorre
      c = vec3(.020, .021, .024) + vec3(.020, .022, .026) * exp(-abs(fract(vP.x * .11 + vP.y * .05 - scorri) - .5) * 14.);
    } else {                                         // montante: legno scuro, piu' chiaro in mezzo
      float o = min(vT.x, 1. - vT.x); c = vec3(.175, .135, .100) * (.72 + .28 * caso(floor(vP.xy * vec2(70., 5.)))) * (.45 + .55 * smoothstep(.0, .34, o)) * (.6 + .4 * smoothstep(${ALTO.toFixed(2)}, 0., abs(vP.y)));
      c += vec3(.13, .108, .084) * smoothstep(.06, .02, o) * smoothstep(.0, .015, o);
    }
  } else if (tipo < 1.5) {                           // testa di bronzo: faretto dall'alto, mensola da sotto
    vec4 x = texture2D(img, vT); if (x.a < .06) discard; a = x.a; float h = (su - ${ZOCCOLO.toFixed(2)}) / ${ALTA.toFixed(2)};
    c = x.rgb * mix(.80, 1.18, smoothstep(.1, .9, h)) + vec3(.30, .20, .11) * exp(-h * 9.) * .55;
  } else { vec4 x = texture2D(img, vT); a = x.a; c = tinta; }   // nome sulla parete
  gl_FragColor = vec4(c, a);
}`;

/** La parete: le colonne con la loro x, i posti in ordine di riempimento, i montanti. Finita: cresce di una campata quando e' piena. */
function parete(quanti) {
    const posti = [], montanti = [0];
    let x = MONTANTE / 2;
    for (let k = 0, n = Math.max(2, Math.ceil(quanti / POSTI)) * CAMPATA.length; k < n; k++) {
        const [righe, chiude] = CAMPATA[k % CAMPATA.length];
        righe.forEach(r => posti.push([x + PX / 2, r * PY]));
        x += PX;
        if (chiude) { montanti.push(x + MONTANTE / 2); x += MONTANTE; }
    }
    return { posti, montanti, fine: x - MONTANTE / 2 };
}

/** Le due forme: la sala (ferma) e un posto (parete illuminata, mensola, zoccolo) da ripetere. */
function forme({ montanti, fine }) {
    const nuova = () => {
        const v = [], i = [], quad = (a, b, c, d, n, m, u = [0, 0, 0, 0]) => { const k = v.length / 8; [a, b, c, d].forEach((p, j) => v.push(...p, ...n, u[j], m)); i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        return { v, i, quad };
    };
    const S = nuova(), P = nuova(), A = -8, B = fine + 8;
    S.quad([A, -ALTO, -.02], [B, -ALTO, -.02], [B, ALTO, -.02], [A, ALTO, -.02], [0, 0, 1], 6);
    S.quad([A, -ALTO, 8], [B, -ALTO, 8], [B, -ALTO, 0], [A, -ALTO, 0], [0, 1, 0], 4);
    S.quad([A, ALTO, 0], [B, ALTO, 0], [B, ALTO, 8], [A, ALTO, 8], [0, -1, 0], 5);
    for (const m of montanti) S.quad([m - MONTANTE / 2, -ALTO, -.01], [m + MONTANTE / 2, -ALTO, -.01], [m + MONTANTE / 2, ALTO, -.01], [m - MONTANTE / 2, ALTO, -.01], [0, 0, 1], 7, [0, 1, 1, 0]);
    /** Un parallelepipedo appoggiato alla parete: fronte, sopra, sotto, fianchi. */
    const blocco = (l, y0, y1, z0, z1, m, sotto = m) => {
        P.quad([-l, y0, z1], [l, y0, z1], [l, y1, z1], [-l, y1, z1], [0, 0, 1], m); P.quad([-l, y1, z1], [l, y1, z1], [l, y1, z0], [-l, y1, z0], [0, 1, 0], m);
        P.quad([-l, y0, z0], [l, y0, z0], [l, y0, z1], [-l, y0, z1], [0, -1, 0], sotto);
        P.quad([-l, y0, z0], [-l, y0, z1], [-l, y1, z1], [-l, y1, z0], [-1, 0, 0], m); P.quad([l, y0, z1], [l, y0, z0], [l, y1, z0], [l, y1, z1], [1, 0, 0], m);
    };
    P.quad([-PX / 2, -PY / 2, 0], [PX / 2, -PY / 2, 0], [PX / 2, PY / 2, 0], [-PX / 2, PY / 2, 0], [0, 0, 1], 0);
    blocco(LARGA, BASE - SPESSA, BASE, 0, SPORGE, 1, 2);
    blocco(.23, BASE, BASE + ZOCCOLO, .14, .50, 3);
    return [S, P];
}

/**
 * @param {HTMLElement} box dove montare la sala
 * @param {{nome:string, sopra:string, sotto:string, url:Promise<string>}[]} teche
 * @param {(i:number)=>void} tocco teca toccata (-1 = una spenta o la parete)
 * @param {(i:number)=>void} punta teca sotto il mouse (-1 = nessuna)
 * @param {()=>void} mosso_ la vista e' cambiata: chi sta accanto a una teca si riposiziona
 * @returns {{vai:(i:number, lato?:boolean)=>void, dove:(i:number)=>object, smonta:()=>void}|null} `vai(i)` fa scorrere la parete fino alla teca, `lato` la tiene a sinistra, `vai(-1)` torna all'inizio; null se il browser non ha WebGL
 */
export function montaTeche(box, teche, tocco, punta = () => {}, mosso_ = () => {}) {
    const tela = document.createElement('canvas');
    const gl = tela.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) return null;
    box.append(tela);
    const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prog = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { console.warn('[teche]', gl.getShaderInfoLog(h)); tela.remove(); return null; }
        gl.attachShader(prog, h);
    }
    ['p', 'n', 't'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog); gl.useProgram(prog);
    const U = Object.fromEntries(['pos', 'dim', 'tinta', 'tipo', 'cella', 'acceso', 'scala', 'centro', 'scorri'].map(n => [n, gl.getUniformLocation(prog, n)]));
    [0, 1, 2].forEach(i => gl.enableVertexAttribArray(i));
    const mesh = (v, i) => {
        const a = gl.createBuffer(), b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW);
        return { a, b, n: i.length };
    };
    const texture = (img) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        return t;
    };
    const disegna = (m, pos, dim, da = 0, n = m.n) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.a); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.b);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
        gl.uniform3fv(U.pos, pos); gl.uniform3fv(U.dim, dim); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, da * 2);
    };
    /* si parte da sinistra e si va avanti, colonna per colonna (chiesto dall'utente). Il posto non cambia piu'. */
    const muro = parete(teche.length), posto = muro.posti;
    const [sala, mensola] = forme(muro).map(f => mesh(f.v, f.i)), foglio = mesh([-.5, -.5, 0, 0, 0, 1, 0, 1, .5, -.5, 0, 0, 0, 1, 1, 1, .5, .5, 0, 0, 0, 1, 1, 0, -.5, .5, 0, 0, 0, 1, 0, 0], [0, 1, 2, 0, 2, 3]);
    const scene = teche.map(() => ({}));

    const targhetta = async (t, o) => {
        await Promise.all(['700 80px Cinzel', '600 40px Inter'].map(f => document.fonts.load(f, t.nome))).catch(() => {});
        const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 190 }), x = c.getContext('2d');
        x.textAlign = 'center'; x.fillStyle = '#fff';
        const riga = (s, f, y, corpo) => { let k = corpo; do { x.font = f(k); k -= 3; } while (x.measureText(s).width > 960); x.fillText(s, 512, y); };
        riga(t.nome, k => `700 ${k}px Cinzel, serif`, 104, 120); riga(t.sotto, k => `600 ${k}px Inter, sans-serif`, 178, 64);
        o.scritta = texture(c); muovi();
    };
    teche.forEach(async (t, i) => {
        targhetta(t, scene[i]);
        try {
            const f = await figura(await t.url);
            if (!vivo) return;
            Object.assign(scene[i], f.viso, { foto: texture(f.dati), w: f.dati.width, h: f.dati.height });
        } catch (e) { console.warn('[teche]', t.nome, e.message); }
        muovi();
    });

    /* ---------- la camera ---------- */
    let vivo = true, visibile = true, raf = 0, vista = null;
    // x = dove sono lungo la parete, fra il primo montante (`casa`) e l'ultimo (`fondo`): dipendono da quanta se ne vede.
    const bordo = () => (vista.mezza > 2 * PX ? .22 : -.10), casa = () => vista.mezza - MONTANTE / 2 - bordo();
    const fondo = () => Math.max(casa(), muro.fine + MONTANTE / 2 + bordo() - vista.mezza), dentro = (v) => Math.min(fondo(), Math.max(casa(), v));
    let x = null, scopo = casa;
    const quadro = () => {
        raf = 0;
        if (!vivo) return;
        if (!tela.isConnected) { smonta(); return; }
        const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(tela.clientWidth * dpr), h = Math.round(tela.clientHeight * dpr);
        if (!w || !h) return;
        if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
        const a = w / h, mezza = a < 1 ? Math.max(ALTO + .42, PX * .95 / a) : ALTO + .6;      // mezza altezza inquadrata
        vista = { x: 0, mezza: mezza * a, sx: 1 / (mezza * a), sy: 1 / mezza };
        const la = dentro(scopo()), mosso = x !== null && !fermo && Math.abs(la - x) > 4e-4;
        x = vista.x = mosso ? x + (la - x) * .085 : la;
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform2f(U.scala, vista.sx, vista.sy); gl.uniform1f(U.centro, vista.x);
        const UNO = [1, 1, 1];
        gl.uniform1f(U.tipo, 0); gl.uniform2f(U.cella, 0, 0); gl.uniform1f(U.scorri, x * .06); disegna(sala, [0, 0, 0], UNO);
        posto.forEach(([X, Y], i) => {
            if (Math.abs(X - x) > vista.mezza + PX) return;
            const o = scene[i];
            gl.uniform2f(U.cella, X, Y); gl.uniform1f(U.tipo, 0); gl.uniform1f(U.acceso, o ? 1 : 0);
            if (o) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); disegna(mensola, [X, Y, 0], UNO, 0, 6); gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.BLEND); }
            disegna(mensola, [X, Y, 0], UNO, 6, o ? 60 : 30);           // senza eletto niente zoccolo
            if (!o) return;
            if (o.foto) {
                gl.bindTexture(gl.TEXTURE_2D, o.foto); gl.uniform1f(U.tipo, 1); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
                const k = FACCIA / o.f;                       // unita' di parete per pixel: il viso e' largo uguale per tutti
                disegna(foglio, [X + (o.w / 2 - o.x) * k, Y + BASE + ZOCCOLO - .012 + (o.y + BASE_V * o.f - o.h / 2) * k, .32], [o.w * k, o.h * k, 1]);
                gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
            }
            if (o.scritta) {
                gl.enable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, o.scritta); gl.uniform1f(U.tipo, 2); gl.uniform3fv(U.tinta, [.95, .93, .89]);
                disegna(foglio, [X, Y - .735, .006], [1.4, .26, 1]); gl.disable(gl.BLEND);
            }
        });
        mosso_();
        if (mosso) muovi();
    };
    const muovi = () => { if (!raf && vivo && visibile) raf = requestAnimationFrame(quadro); };
    const vai = (i, lato = false) => {
        scopo = i < 0 ? casa : () => posto[i][0] + (lato ? vista.mezza * .42 : 0);
        muovi();
    };
    /** Il rettangolo della teca i sullo schermo, in pixel dal bordo della tela. */
    const dove = (i) => {
        if (!vista) return null;
        const px = (x, y) => [((x - vista.x) * vista.sx + 1) / 2 * tela.clientWidth, (1 - y * vista.sy) / 2 * tela.clientHeight], [X, Y] = posto[i];
        const [x0, y0] = px(X - PX / 2, Y + PY / 2), [x1, y1] = px(X + PX / 2, Y - PY / 2);
        return { x0, y0, x1, y1 };
    };
    /** L'eletto sotto il puntatore. */
    const sotto = (e) => {
        if (!vista) return -1;
        const r = tela.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 2 - 1) / vista.sx + vista.x, y = (1 - (e.clientY - r.top) / r.height * 2) / vista.sy;
        return posto.findIndex(([X, Y], i) => i < teche.length && Math.abs(x - X) <= PX / 2 && Math.abs(y - Y) <= PY / 2);
    };

    /* ---------- mouse e dito ---------- */
    let presa = null;
    tela.addEventListener('pointerdown', (e) => { presa = { x: e.clientX, y: e.clientY, dx: x, via: false }; tela.setPointerCapture(e.pointerId); });
    tela.addEventListener('pointermove', (e) => {
        const r = tela.getBoundingClientRect(), mouse = e.pointerType === 'mouse';
        if (presa) {
            const dx = e.clientX - presa.x, y = e.clientY - presa.y;
            presa.via ||= Math.hypot(dx, y) > 6;
            if (!presa.via || !vista) return;
            tela.style.cursor = 'grabbing'; punta(-1);
            const u = 2 / (vista.sx * r.width);       // unita' di parete per pixel
            const la = dentro(presa.dx - dx * u); scopo = () => la;
            muovi();
        } else if (mouse) { const i = sotto(e); tela.style.cursor = i >= 0 ? 'pointer' : 'grab'; punta(i); }
    });
    const lascia = (e) => {
        if (!presa) return;
        const via = presa.via; presa = null; tela.style.cursor = '';
        if (!via && e.type === 'pointerup') tocco(sotto(e));
    };
    tela.addEventListener('pointerup', lascia); tela.addEventListener('pointercancel', lascia);

    tela.addEventListener('pointerleave', () => { if (!presa) punta(-1); });

    const ro = new ResizeObserver(muovi), io = new IntersectionObserver(([v]) => { visibile = v.isIntersecting; muovi(); });
    ro.observe(tela); io.observe(tela);
    function smonta() { vivo = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    muovi();
    return { vai, dove, smonta };
}
