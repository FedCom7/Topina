/**
 * La bandiera a stelle e strisce stesa sul campo durante l'inno: un telo in
 * WebGL che si gonfia, e che alla fine si raccoglie da un lato lungo.
 *
 * Nata nel Game Center (gc-stadio.js) e in comune col pregame del Super Bowl
 * (sb-pregame.js): e' la STESSA bandiera, quindi si corregge qui.
 */
let bandieraImg = null;
function bandiera() {
    if (bandieraImg) return bandieraImg;
    const W = 1900, H = 1000, sh = H / 13, cw = 760, ch = sh * 7;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><rect width="${W}" height="${H}" fill="#f6f6f2"/>`;
    for (let i = 0; i < 13; i += 2) svg += `<rect y="${(i * sh).toFixed(1)}" width="${W}" height="${sh.toFixed(1)}" fill="#b22234"/>`;
    svg += `<rect width="${cw}" height="${ch.toFixed(1)}" fill="#3c3b6e"/>`;
    const stella = (cx, cy, r) => {
        const p = [];
        for (let k = 0; k < 10; k++) {
            const a = (-90 + k * 36) * Math.PI / 180, rr = k % 2 ? r * .382 : r;
            p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
        }
        return `<polygon points="${p.join(' ')}" fill="#f6f6f2"/>`;
    };
    // cinquanta stelle: nove file, alternate da sei e da cinque
    for (let r = 0; r < 9; r++) {
        const n = r % 2 ? 5 : 6;
        for (let c = 0; c < n; c++) svg += stella(cw / 12 * (r % 2 ? 2 * c + 2 : 2 * c + 1), ch / 10 * (r + 1), 24);
    }
    bandieraImg = new Image();
    bandieraImg.src = `data:image/svg+xml,${encodeURIComponent(svg + '</svg>')}`;
    return bandieraImg;
}

/* Il telo agitato da chi lo tiene. Non un'onda che corre da un lato
   all'altro: chi sta attorno alza e abbassa i bordi, e il telo si
   gonfia e si sgonfia. E' una superficie a griglia in WebGL, con
   l'altezza di ogni punto data dai modi di una membrana (tutta su,
   poi a meta', a quarti, ognuno col suo tempo) piu' un tremito fitto
   vicino ai bordi, dove le mani scuotono. Un punto sollevato sale sullo
   schermo (la camera guarda dall'alto e da davanti) e la luce si
   calcola sulla pendenza: chiaro dove la stoffa guarda in alto,
   scuro nelle conche. La stoffa e' OPACA (chiesto dall'utente:
   lucida sembrava plastica): luce diffusa e basta, niente che
   superi il colore vero, conche poco profonde e la trama del
   tessuto. Senza WebGL resta la bandiera ferma. */
const VS = `
    attribute vec2 a;
    uniform float t, hf, pad, ht, amp, r, om;
    varying vec2 vUv;
    varying float vL;
    varying float vH;
    const float PI = 3.14159265;
    float m(float i, float j, vec2 p) { return sin(i * PI * p.x) * sin(j * PI * p.y); }
    float H(vec2 p) {
        float bordo = 1.0 - pow(m(1.0, 1.0, p), 0.5);
        return 1.00 * m(1.0, 1.0, p) * cos(2.1 * t)
             + 0.55 * m(2.0, 1.0, p) * cos(2.9 * t + 1.0)
             + 0.45 * m(1.0, 2.0, p) * cos(2.5 * t + 2.2)
             + 0.35 * m(3.0, 2.0, p) * cos(3.7 * t + 0.4)
             + 0.30 * m(2.0, 3.0, p) * cos(3.3 * t + 2.7)
             + 0.22 * m(4.0, 3.0, p) * cos(4.6 * t + 1.3)
             + 0.30 * bordo * sin(6.2 * t + 14.0 * p.x + 3.0 * p.y)
             + 0.22 * bordo * sin(5.4 * t - 4.0 * p.x + 17.0 * p.y);
    }
    void main() {
        float h = H(a);
        float e = 0.004;
        float hx = (H(a + vec2(e, 0.0)) - H(a - vec2(e, 0.0))) / (2.0 * e);
        float hy = (H(a + vec2(0.0, e)) - H(a - vec2(0.0, e))) / (2.0 * e);
        vec3 n = normalize(vec3(-hx * 0.07, -hy * 0.12, 1.0));
        vec3 L = normalize(vec3(-0.35, -0.55, 0.75));
        // cotone: la luce gira poco fra creste e conche (sfumature forti e lisce
        // fanno raso), e non supera mai il colore vero
        vL = clamp(0.95 + 0.5 * (dot(n, L) - L.z), 0.84, 0.97);
        vUv = a;
        // la raccolta (r da 0 a 1): il bordo lontano attraversa il telo
        // fino al lato lungo vicino, non al passo (ondeggia lungo x), e la
        // stoffa gia' raccolta si ammucchia davanti a lui in un fascio
        // che si alza e fa pieghe; il resto del telo resta dov'e'
        float y = a.y;
        if (r > 0.0) {
            float on = sin(PI * r);
            float e = clamp(r * 1.06 - 0.03 + on * (0.05 * sin(a.x * 8.0 + r * 4.0) + 0.025 * sin(a.x * 21.0 - r * 6.0)), 0.0, 1.0);
            if (a.y < e) {
                float s = a.y / max(e, 0.0001);
                float b = 0.02 + 0.06 * e;
                y = e - b * (1.0 - s);
                h = (0.25 + 1.05 * e) * (0.45 + 0.55 * sin(s * PI)) * (0.8 + 0.2 * sin(a.y * 140.0 + a.x * 9.0));
                vL *= 0.8 + 0.2 * abs(sin(a.y * 110.0 + a.x * 4.0));
            } else {
                h *= 1.0 - 0.6 * smoothstep(0.0, 0.25, r);
            }
        }
        vH = h;
        float py = pad + y * hf - h * amp;
        // l'ombra (om = 1): lo stesso telo steso sul prato, spostato verso il
        // basso; si stacca di piu' dove la stoffa e' sollevata
        float ox = 0.0;
        if (om > 0.5) { py = pad + y * hf + (0.35 + 0.25 * h) * amp; ox = -0.004; }
        gl_Position = vec4((a.x + ox) * 2.0 - 1.0, 1.0 - 2.0 * py / ht, 0.0, 1.0);
    }`;
const FS = `
    precision mediump float;
    uniform sampler2D tx;
    varying vec2 vUv;
    varying float vL;
    uniform vec2 trama;
    uniform float oscura;
    varying float vH;
    float r(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float rumore(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(r(i), r(i + vec2(1.0, 0.0)), f.x), mix(r(i + vec2(0.0, 1.0)), r(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    // una piega da magazzino: chiara da un lato, scura dall'altro
    float piega(float v, float n) {
        float q = fract(v * n);
        float d = min(q, 1.0 - q);
        return (q < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.0, 0.05, d));
    }
    void main() {
        // il bordo non e' dritto: cede fra una mano e l'altra (18 sui
        // lati lunghi, 10 su quelli corti), e si arriccia un po'
        const float PI = 3.14159265;
        // il cedimento cambia da una mano all'altra (rumore lento), cosi'
        // non diventa una mantovana di teatro
        float vx = 0.4 + 0.9 * rumore(vec2(vUv.x * 7.0, vUv.y > 0.5 ? 3.0 : 9.0));
        float vy = 0.4 + 0.9 * rumore(vec2(vUv.x > 0.5 ? 5.0 : 1.0, vUv.y * 5.0));
        float sx = 0.008 * vx * pow(1.0 - abs(sin(PI * vUv.x * 18.0)), 1.6) + 0.003 * rumore(vUv * vec2(70.0, 2.0));
        float sy = 0.007 * vy * pow(1.0 - abs(sin(PI * vUv.y * 10.0)), 1.6) + 0.003 * rumore(vUv * vec2(2.0, 50.0));
        float dy = min(vUv.y, 1.0 - vUv.y) - sx;
        float dx = min(vUv.x, 1.0 - vUv.x) - sy * 0.62;
        if (dy < 0.0 || dx < 0.0) discard;
        if (oscura > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.4); return; }
        vec2 uv = vUv;
        vec3 c = texture2D(tx, uv).rgb;
        // l'orlo: una fascia piu' scura lungo tutto il bordo
        float orlo = smoothstep(0.0, 0.009, min(dy, dx * 1.6));
        c *= 0.8 + 0.2 * orlo;
        // le pieghe della bandiera ripiegata (6 x 4), e grinze sparse
        float pg = piega(vUv.x, 6.0) * 0.045 + piega(vUv.y, 4.0) * 0.035;
        float gr = (rumore(vUv * vec2(9.0, 6.0)) - 0.5) * 0.08 + (rumore(vUv * vec2(26.0, 17.0)) - 0.5) * 0.04;
        c *= 1.0 + pg + gr;
        // le conche prendono meno luce delle creste
        c *= 0.93 + 0.07 * smoothstep(-1.6, 1.6, vH);
        // un filo meno sature e meno brillanti: il cotone non e' un pixel
        c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .14) * .9;
        // niente bianco pieno: il bianco della stoffa e' avorio
        c = min(c, vec3(.86, .84, .8));
        // trama: fili alterni in orizzontale e in verticale + grana
        vec2 q = vUv * trama;
        float tes = .5 + .5 * sin(q.x * 3.14159) * sin(q.y * 3.14159);
        float g = r(floor(q * .5));
        c *= .93 + .07 * tes + .05 * (g - .5);
        gl_FragColor = vec4(c * vL, 1.0);
    }`;
/**
 * Accende il telo sul canvas `cv` (largo quanto il suo contenitore).
 * @param {Object} o
 * @param {number} o.rapporto   altezza / larghezza della bandiera
 * @param {number} [o.larghezza] pixel del canvas; senza, si misura il contenitore
 * @param {number} [o.amp]      quanto si gonfia, in frazione dell'altezza
 * @param {boolean} [o.ombra]   disegna l'ombra nel canvas (chi non la fa in CSS)
 * @param {boolean} [o.attesa]  resta ferma sul primo fotogramma fino a `cv._parti()`
 * `cv._raccogli(ms)` la raccoglie sul lato lungo vicino. Tolto il canvas dalla
 * pagina il giro si ferma e il contesto WebGL si libera.
 */
export function telo(cv, { rapporto, larghezza = 0, amp = .036, ombra = false, attesa = false }) {
    const img = bandiera();
    const el = cv.parentElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = larghezza || Math.max(400, Math.min(2000, Math.round((el.offsetWidth || 900) * dpr * 1.25)));
    const H = Math.round(W * rapporto);
    const pad = Math.round(H * .06);
    cv.width = W;
    cv.height = H + 2 * pad;
    const src = document.createElement('canvas');
    src.width = W; src.height = H;
    const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // la raccolta la chiede l'intro: da quel momento r va da 0 a 1 in dur ms
    let racc = null, inAttesa = attesa;
    // chi parte prima che il primo fotogramma sia pronto non aspetta
    cv._parti = () => { inAttesa = false; };
    cv._raccogli = (dur) => { racc = { t0: performance.now(), dur }; };
    // senza multisample: il telo e' una texture morbida, e col 4x a 2000 px
    // il solo buffer pesava ~45 MB per card
    const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    const via = () => {
        src.getContext('2d').drawImage(img, 0, 0, W, H);
        if (!gl) {
            cv.getContext('2d')?.drawImage(src, 0, pad);
            return;
        }
        const sh = (tipo, testo) => {
            const s = gl.createShader(tipo);
            gl.shaderSource(s, testo);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
            return s;
        };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(pr);
        gl.useProgram(pr);
        // la griglia: 120 x 70 quadratini, due triangoli ciascuno
        const NX = 120, NY = 70, vt = [], ix = [];
        for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) vt.push(i / NX, j / NY);
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
            const k = j * (NX + 1) + i;
            ix.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vt), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
        const la = gl.getAttribLocation(pr, 'a');
        gl.enableVertexAttribArray(la);
        gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        src.width = src.height = 0;      // la copia e' sulla scheda video
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const u = (n) => gl.getUniformLocation(pr, n);
        gl.uniform1f(u('hf'), H);
        gl.uniform1f(u('pad'), pad);
        gl.uniform1f(u('ht'), H + 2 * pad);
        gl.uniform1f(u('amp'), H * amp);
        // un filo ogni ~2 px di tela
        gl.uniform2f(u('trama'), W / 2, H / 2);
        const ut = u('t'), ur = u('r'), uo = u('om'), us = u('oscura');
        gl.viewport(0, 0, W, H + 2 * pad);
        gl.clearColor(0, 0, 0, 0);
        let t0 = null;
        const disegna = (now) => {
            if (!cv.isConnected) {
                gl.getExtension('WEBGL_lose_context')?.loseContext();
                return;
            }
            // nascosta (l'altra partita): niente disegno, il giro resta
            if (!cv.getClientRects().length) { requestAnimationFrame(disegna); return; }
            if (t0 == null) t0 = now;
            gl.uniform1f(ut, (now - t0) / 1000);
            const k = racc ? Math.min(1, Math.max(0, (now - racc.t0) / racc.dur)) : 0;
            gl.uniform1f(ur, k * k * (3 - 2 * k));
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (ombra) {
                gl.uniform1f(uo, 1); gl.uniform1f(us, 1);
                gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
                gl.uniform1f(uo, 0); gl.uniform1f(us, 0);
            }
            gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
            if (fermo) return;
            if (inAttesa) { cv._parti = () => { inAttesa = false; cv._parti = null; t0 = null; requestAnimationFrame(disegna); }; return; }
            requestAnimationFrame(disegna);
        };
        requestAnimationFrame(disegna);
    };
    if (img.complete && img.naturalWidth) via();
    else img.addEventListener('load', via, { once: true });
}
