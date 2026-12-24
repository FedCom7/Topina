/**
 * Un oggetto da girare col dito: gli anelli dei campioni e i trofei Lombardi della
 * Trophy Room (vetrina.js), modellati in Blender.
 *
 * Ognuno e' un file solo, `images/anelli/{anno}.bin` (anelli) o `t{anno}.bin` (trofei),
 * fatto da scripts/anelli/: 60 render (uno ogni 6 gradi), una sagoma 3D leggera, i punti
 * in cui i riflessi lampeggiano e la camera con cui e' stato fotografato. Per non vedere gli scatti fra un render e l'altro le
 * immagini si PROIETTANO sulla sagoma: ogni punto dell'anello, all'angolo di adesso,
 * prende il colore che aveva nei due render piu' vicini.
 */

const VER = 13;
/** L'ultima stagione con anello e trofeo gia' modellati: si alza dopo ogni finale (scripts/anelli/). */
export const MODELLATI = 2025;
const TAU = Math.PI * 2;
// la camera degli anelli (scripts/anelli/anello.py); i trofei scrivono la loro nel file
const CAM = { d: 13.7, el: 17, mira: -.17 };
const F = 100 / 18;
const FERMO = matchMedia('(prefers-reduced-motion: reduce)');

const VS = `
attribute vec3 p; uniform float a, a0, a1, el, rz, D, M, E; varying vec3 q0, q1;
const float F = ${F.toFixed(5)};
vec3 vista(vec3 v, float g, float e) {
    float c = cos(g), s = sin(g);
    v = vec3(v.x * c + v.z * s, v.y - M, v.z * c - v.x * s);
    // la camera guarda (0, M, 0) da un punto fisso: l'elevazione vera tiene conto di M
    vec3 o = vec3(0., D * sin(e) - M, D * cos(e)); float l = length(o); vec3 z = o / l;
    vec3 y = vec3(0., z.z, -z.y);
    return vec3(v.x * F, dot(v, y) * F, l - dot(v, z));
}
// l'anello che si mette in piedi: tutta l'immagine ruota attorno al centro
vec3 piega(vec3 v) { float c = cos(rz), s = sin(rz); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
void main() {
    q0 = vista(p, a0, E); q1 = vista(p, a1, E);
    vec3 v = piega(vista(p, a, el));
    gl_Position = vec4(v.xy, (v.z - D) * .3 * v.z, v.z);
}`;
const FS = `
precision highp float; varying vec3 q0, q1; uniform sampler2D t0, t1; uniform float w;
vec4 pr(sampler2D t, vec3 q) { vec2 u = q.xy / q.z * .5 + .5; return texture2D(t, vec2(u.x, 1. - u.y)); }
void main() { vec4 c = mix(pr(t0, q0), pr(t1, q1), w); if (c.a < .03) discard; gl_FragColor = c; }`;
const VL = VS.replace('attribute vec3 p;', 'attribute vec3 p; attribute float k; varying float vk; uniform float px;')
    .replace(/void main\(\) \{[\s\S]*$/, 'void main() { vec3 v = piega(vista(p, a, el)); vk = k; gl_Position = vec4(v.xy, -.98 * v.z, v.z); gl_PointSize = px * (.5 + .5 * k); }')
    .replace('varying vec3 q0, q1;', '');
// un lampo: il punto e quattro raggi sottili
const FL = `
precision mediump float; varying float vk;
void main() {
    vec2 u = abs(gl_PointCoord * 2. - 1.); float r = length(u);
    float raggi = exp(-u.x * 34.) * exp(-u.y * 4.2) + exp(-u.y * 34.) * exp(-u.x * 4.2);
    float c = (exp(-r * 15.) * 1.2 + raggi * .85) * max(0., 1. - r) * vk;
    gl_FragColor = vec4(vec3(1., .985, .95) * c, 0.);
}`;

/** Girando, l'anello si mette in piedi: le scritte dei fianchi si leggono con la testa in
 *  alto, come sugli anelli veri. Fermo di fronte e sui due fianchi, svelto nel mezzo. */
const inPiedi = (a) => a - Math.sin(4 * a) / 4;
const giro = (x) => ((x % TAU) + TAU) % TAU;

/* ---------- il file ---------- */
/** Legge il file mentre arriva: i render sono in ordine di distanza dalla faccia, quindi
 *  l'oggetto si vede (e si muove poco) molto prima che sia arrivato tutto. */
async function leggi(anno, dati, segnale, avviso) {
    const r = await fetch(`images/anelli/${anno}.bin?v=${VER}`, { signal: segnale });
    if (!r.ok) throw new Error(`ring ${anno}: ${r.status}`);
    const lett = r.body.getReader();
    let buf = new Uint8Array(1 << 20), n = 0, da = 0, i = 0;
    const svuota = () => {
        const dv = new DataView(buf.buffer);
        if (!dati.testa) {
            if (n < 4) return;
            const l = dv.getUint32(0, true); if (n < 4 + l) return;
            const t = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + l)));
            if (n < 4 + l + t.nv * 6 + t.ni * 2) return;
            da = 4 + l;
            dati.punti = new Float32Array(new Int16Array(buf.slice(da, da + t.nv * 6).buffer)).map(v => v / 10000); da += t.nv * 6;
            dati.facce = new Uint16Array(buf.slice(da, da + t.ni * 2).buffer); da += t.ni * 2;
            dati.testa = t; dati.foto = new Array(t.nf); dati.arrivate = 0;
        }
        while (i < dati.testa.nf && n >= da + dati.testa.misure[i]) {
            dati.foto[dati.testa.ordine[i]] = new Blob([buf.slice(da, da + dati.testa.misure[i])], { type: 'image/webp' });
            da += dati.testa.misure[i++]; dati.arrivate = i;
        }
        avviso();
    };
    for (;;) {
        const { done, value } = await lett.read();
        if (done) break;
        if (n + value.length > buf.length) { const b = new Uint8Array(Math.max(buf.length * 2, n + value.length)); b.set(buf.subarray(0, n)); buf = b; }
        buf.set(value, n); n += value.length;
        svuota();
    }
    if (dati.arrivate !== dati.testa?.nf) throw new Error(`ring ${anno}: incomplete file`);
}

/* ---------- la scena ---------- */
function scena(tela) {
    const gl = tela.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const prog = (v, f) => {
        const p = gl.createProgram();
        for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
            const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
            if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
            gl.attachShader(p, o);
        }
        gl.linkProgram(p);
        const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
        return { p, u, a: (n) => gl.getAttribLocation(p, n) };
    };
    const P1 = prog(VS, FS), P2 = prog(VL, FL);
    const vb = gl.createBuffer(), ib = gl.createBuffer(), lb = gl.createBuffer();
    let D = null, tex = new Map(), giroN = 0;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const QUANTE = 14;   // immagini tenute sulla scheda video: ~2,5 MB l'una
    /** La texture di un render; se non c'e' ancora la prepara e torna null. */
    function foto(i) {
        const t = tex.get(i);
        if (t) { t.uso = giroN; return t.id; }
        if (!D.foto[i]) return null;
        const mio = D, v = { id: null, uso: giroN };
        tex.set(i, v);
        const crea = (im) => {
            if (D !== mio || tex.get(i) !== v) return;
            v.id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, v.id);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
            for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            sveglia();
        };
        // <img> e non createImageBitmap: li' Safari ignora la trasparenza premoltiplicata
        const im = new Image(), url = URL.createObjectURL(D.foto[i]);
        im.src = url;
        im.decode().then(() => crea(im), () => tex.delete(i)).finally(() => URL.revokeObjectURL(url));
        return null;
    }
    let sveglia = () => {};
    const butta = () => { for (const t of tex.values()) if (t.id) gl.deleteTexture(t.id); tex = new Map(); };
    return {
        gl,
        suArrivo(f) { sveglia = f; },
        metti(d) {
            butta(); D = d;
            gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d.punti, gl.STATIC_DRAW);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.facce, gl.STATIC_DRAW);
        },
        /** true se ha disegnato. */
        disegna(a, del, verso, rz) {
            if (!D) return false;
            giroN++;
            const cam = D.testa.cam || CAM, E = cam.el * Math.PI / 180, el = E + del;
            const camera = (u) => { gl.uniform1f(u.a, a); gl.uniform1f(u.el, el); gl.uniform1f(u.rz, rz); gl.uniform1f(u.D, cam.d); gl.uniform1f(u.M, cam.mira); };
            const nf = D.testa.nf, passo = TAU / nf, x = giro(-a) / passo;
            const i0 = Math.floor(x) % nf, i1 = (i0 + 1) % nf;
            let t0 = foto(i0), t1 = foto(i1), w = x - Math.floor(x), g0 = i0, g1 = i1;
            for (let k = 1; k <= 3; k++) foto((verso < 0 ? i1 + k : i0 - k + nf) % nf);   // quelle dopo, in anticipo
            if (!t0 && !t1) {
                // il dito e' piu' veloce delle immagini: la piu' vicina gia' pronta
                let m = 9; for (const [i, t] of tex) { let d = Math.abs(i - x); d = Math.min(d, nf - d); if (t.id && d < m) { m = d; g0 = g1 = i; t0 = t1 = t.id; } }
                if (t0) tex.get(g0).uso = giroN;
                if (!t0) return false;
            } else if (!t0) { t0 = t1; g0 = g1; } else if (!t1) { t1 = t0; g1 = g0; }
            for (const [i, t] of tex) if (tex.size > QUANTE && t.id && t.uso < giroN - 1) { gl.deleteTexture(t.id); tex.delete(i); }

            gl.viewport(0, 0, tela.width, tela.height);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.DEPTH_TEST); gl.useProgram(P1.p);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t1);
            gl.uniform1i(P1.u.t0, 0); gl.uniform1i(P1.u.t1, 1); gl.uniform1f(P1.u.w, w);
            camera(P1.u); gl.uniform1f(P1.u.E, E); gl.uniform1f(P1.u.a0, -g0 * passo); gl.uniform1f(P1.u.a1, -g1 * passo);
            gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
            const ap = P1.a('p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 0, 0);
            gl.drawElements(gl.TRIANGLES, D.facce.length, gl.UNSIGNED_SHORT, 0);
            gl.activeTexture(gl.TEXTURE0);

            // i lampi: ognuno e' al massimo nel suo render e sparisce in quello accanto
            const L = [];
            for (const [i, f] of [[i0, 1 - w], [i1, w]]) for (const [px, py, pz, k] of D.testa.lampi[i] || []) L.push(px / 1000, py / 1000, pz / 1000, k * f * f);
            if (!L.length) return true;
            gl.disable(gl.DEPTH_TEST); gl.useProgram(P2.p);
            camera(P2.u); gl.uniform1f(P2.u.px, tela.width * .15);
            gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.DYNAMIC_DRAW);
            const a1 = P2.a('p'), a2 = P2.a('k');
            gl.enableVertexAttribArray(a1); gl.vertexAttribPointer(a1, 3, gl.FLOAT, false, 16, 0);
            gl.enableVertexAttribArray(a2); gl.vertexAttribPointer(a2, 1, gl.FLOAT, false, 16, 12);
            gl.drawArrays(gl.POINTS, 0, L.length / 4);
            if (a2 !== ap) gl.disableVertexAttribArray(a2);
            return true;
        },
        smonta() { butta(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
}

/* ---------- l'oggetto ---------- */
/** La foto ferma di un oggetto: si vede subito, e resta se WebGL non c'e'. */
export const fermaDi = (id) => `images/anelli/${id}-mini.webp?v=${VER}`;

/**
 * Fa girare un oggetto in `pal` (un contenitore quadrato). Il contenitore puo' cambiare
 * posto nella pagina: la scena resta la stessa.
 * @param {{ inizio:number, anello?:boolean }} opz  l'angolo di partenza; `anello`: girando si mette in piedi
 */
export function girevole(pal, { inizio, anello = false }) {
    pal.tabIndex = 0; pal.setAttribute('role', 'img');
    const tela = pal.appendChild(document.createElement('canvas'));
    const S = scena(tela), pronti = new Map();
    let D = null, stop = null, vivo = true, raf = 0, prima = 0, vede = true;
    let a = inizio, v = 0, el = 0, elv = 0, dito = null, libero = 0, t0 = 0, entrata = null, verso = 1;
    const tutto = () => D?.arrivate === D?.testa?.nf;
    const chiama = () => { if (!raf && vivo && S) { prima = 0; raf = requestAnimationFrame(passo); } };

    function misura() {
        const l = Math.round(tela.clientWidth * Math.min(devicePixelRatio || 1, 2));
        if (l && tela.width !== l) { tela.width = tela.height = l; chiama(); }
    }
    /** Quanto puo' girare: solo dove le immagini sono gia' arrivate. */
    const freno = () => tutto() ? Infinity : Math.max(0, (D.arrivate - 3) / 2) * TAU / D.testa.nf;

    function passo(t) {
        raf = 0;
        if (!vivo || !pal.isConnected) return;
        const dt = Math.min(.05, prima ? (t - prima) / 1000 : .016); prima = t;
        if (!D?.testa) return;
        if (entrata) {
            const k = Math.min(1, (t - (entrata.t ??= t)) / 1700), e = 1 - (1 - k) ** 4;
            a = entrata.da + (inizio - entrata.da) * e; verso = 1;
            if (k === 1) { entrata = null; libero = t; t0 = t; }
        } else if (!dito) {
            if (Math.abs(v) > .02) { a += v * dt; v *= Math.exp(-dt * 2.4); libero = t; }
            else if (!FERMO.matches && t - libero > 2600) {
                // da solo torna verso la faccia e dondola piano
                const onda = inizio * Math.cos((t - t0) / 2100), giri = Math.round((a - onda) / TAU) * TAU;
                const d = giri + onda - a; a += d * Math.min(1, dt * 1.6); verso = Math.sign(d) || 1;
            } else v = 0;
        }
        const f = freno(); if (f < Infinity) a = Math.max(-f, Math.min(f, a));
        el += (elv - el) * Math.min(1, dt * 7);
        if (S.disegna(a, el, verso, anello ? inPiedi(a) : 0)) pal.classList.add('is-viva');
        const muove = entrata || dito || Math.abs(v) > .02 || Math.abs(elv - el) > .001 || !FERMO.matches;
        if (muove && vede) raf = requestAnimationFrame(passo); else prima = 0;
    }

    /** Smette di mostrare l'oggetto di adesso (sotto resta la foto ferma). */
    function togli() { stop?.abort(); D = null; dito = null; entrata = null; pal.classList.remove('is-viva', 'is-presa'); }

    async function metti(id) {
        togli(); if (!S) return;
        const mio = stop = new AbortController();
        a = inizio; v = 0; el = elv = 0; libero = t0 = performance.now();
        let d = pronti.get(id), su = false;
        const parti = () => {
            if (mio.signal.aborted || su || !d.testa || d.arrivate < Math.min(9, d.testa.nf)) return;
            su = true; D = d; S.metti(d); misura();
            if (d.arrivate === d.testa.nf && !FERMO.matches) entrata = { da: inizio - TAU * .8 };
            chiama();
        };
        if (d) { parti(); return; }
        d = {};
        try {
            await leggi(id, d, mio.signal, parti);
            pronti.set(id, d);
            if (pronti.size > 3) pronti.delete(pronti.keys().next().value);
        } catch (e) { if (e.name !== 'AbortError') console.warn(e); }   // resta la foto ferma
    }

    pal.addEventListener('pointerdown', (e) => {
        if (e.button || !D) return;
        dito = { x: e.clientX, y: e.clientY, a, el, t: e.timeStamp, ux: e.clientX }; v = 0; entrata = null;
        pal.setPointerCapture(e.pointerId); pal.classList.add('is-presa'); chiama();
    });
    pal.addEventListener('pointermove', (e) => {
        if (!dito) return;
        const k = 4.4 / tela.clientWidth, dt = Math.max(1, e.timeStamp - dito.t);
        const na = dito.a + (e.clientX - dito.x) * k;
        verso = Math.sign(e.clientX - dito.ux) || verso;
        v = v * .6 + (e.clientX - dito.ux) * k / dt * 1000 * .4; a = na; dito.ux = e.clientX; dito.t = e.timeStamp;
        // in verticale solo un accenno: i render sono fatti a un'altezza sola
        elv = anello ? Math.max(-.09, Math.min(.09, dito.el + (e.clientY - dito.y) * k * .12)) : 0;
    });
    const lascia = (e) => {
        if (!dito) return;
        if (e.timeStamp - dito.t > 90) v = 0;
        v = Math.max(-9, Math.min(9, v)); dito = null; elv = 0; libero = performance.now(); t0 = libero + 2600;
        pal.classList.remove('is-presa'); chiama();
    };
    pal.addEventListener('pointerup', lascia); pal.addEventListener('pointercancel', lascia);
    pal.addEventListener('keydown', (e) => {
        const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s) return;
        e.preventDefault(); e.stopPropagation(); entrata = null; v += s * 1.6; chiama();
    });
    const occhio = new IntersectionObserver(([x]) => { vede = x.isIntersecting; if (vede) chiama(); }); occhio.observe(pal);
    const metro = new ResizeObserver(misura); metro.observe(tela);
    S?.suArrivo(chiama);
    if (S) tela.addEventListener('webglcontextlost', () => { vivo = false; pal.classList.remove('is-viva'); });
    return {
        metti, togli,
        gira: (g) => { entrata = null; v = 0; a = g; libero = performance.now() + 1e7; chiama(); },
        smonta() { vivo = false; togli(); occhio.disconnect(); metro.disconnect(); S?.smonta(); },
    };
}
