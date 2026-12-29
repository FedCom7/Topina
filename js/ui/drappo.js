/**
 * Il drappo degli All-Pro: un telo rosso con le scritte stampate, buttato sopra
 * la card finche' non si svelano i Topina Honors, e poi tirato via.
 *
 * Lo usano la card della home e la pagina #allpro. Prima della serata sotto il
 * telo NON c'e' niente (nemmeno nel DOM): i nomi si stampano solo a stagione
 * `revealed`.
 *
 * Il telo e' appoggiato sulla card come su un quadro: sporge un po' ai lati, gira
 * sopra il bordo alto e ricade dietro. Fermo si disegna una volta sola. Quando
 * va via e' una simulazione di stoffa (nodi e fili, integrazione di Verlet): una
 * mano lo prende in basso e tira, il telo striscia sul davanti della card, la
 * parte di dietro scavalca il bordo e tutto cade fino in fondo allo schermo,
 * fuori dalla card.
 *
 * Un rosso solo, niente oro ne' frange, e la stoffa e' OPACA (chiesto
 * dall'utente). Senza WebGL resta il telo in CSS, che scende tutto intero; con le
 * animazioni ridotte sparisce e basta. CSS `.drappo-*` in main.css.
 */
import { serataHonors } from '../data/honors.js?v=731';

const CHIAVE = 'topina-drappo-v1';      // segnalibro: l'ultima stagione scoperta
const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Fra la serata e il 15 gennaio, gli stessi giorni della cerimonia. */
export function neiGiorni(anno, ora = new Date()) {
    return ora >= serataHonors(anno) && ora < new Date(+anno + 1, 0, 16);
}
/** Il telo cade una volta per stagione e dispositivo. */
export function daScoprire(anno) {
    try { return localStorage.getItem(CHIAVE) !== String(anno) && neiGiorni(anno); } catch { return false; }
}
const segna = (anno) => { try { localStorage.setItem(CHIAVE, String(anno)); } catch { /* ricadra' */ } };

export const drappoHTML = ({ sopra, titolo, sotto }) => `
    <div class="drappo">
        <canvas class="drappo-tela" aria-hidden="true"></canvas>
        <div class="drappo-testo"><span>${esc(sopra)}</span><b>${esc(titolo)}</b><span>${esc(sotto)}</span></div>
    </div>`;

const VS = `
    attribute vec3 p; attribute vec4 n; attribute vec2 a;
    uniform vec4 vista;                 // il rettangolo del canvas, in pixel della card
    uniform vec3 occhio;                // centro della card e distanza
    varying vec3 vN; varying vec2 vUv; varying vec3 vP; varying float vC;
    void main() {
        vN = n.xyz; vC = n.w; vUv = a; vP = p;
        float k = occhio.z / max(occhio.z - p.z, occhio.z * 0.2);
        vec2 s = occhio.xy + (p.xy - occhio.xy) * k;
        s = (s - vista.xy) / vista.zw * 2.0 - 1.0;
        gl_Position = vec4(s.x, -s.y, clamp(-p.z / occhio.z, -0.98, 0.98), 1.0);
    }`;
const FS = `
    precision highp float;
    varying vec3 vN; varying vec2 vUv; varying vec3 vP; varying float vC;
    uniform sampler2D tx; uniform vec2 lato; uniform vec3 card;     // misura del telo; card: larga, alta, spessa
    float r(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float rumore(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(r(i), r(i + vec2(1.0, 0.0)), f.x), mix(r(i + vec2(0.0, 1.0)), r(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    // le grinze fini, piu' piccole della maglia della simulazione
    float grinze(vec2 q) { return rumore(q * vec2(0.034, 0.014)) * 5.0 + rumore(q.yx * vec2(0.03, 0.045) + 9.0) * 2.2 + rumore(q * 0.11) * 0.7; }
    void main() {
        // dietro alla card il telo non si vede
        if (vP.z < -card.z * 0.55 && vP.y > card.z * 0.5 && vP.y < card.y && vP.x > 0.0 && vP.x < card.x) discard;
        vec2 q = vUv * lato;
        float g0 = grinze(q);
        vec3 n = normalize(normalize(vN) + vec3(g0 - grinze(q + vec2(2.0, 0.0)), g0 - grinze(q + vec2(0.0, 2.0)), 0.0) * 0.32);
        bool rovescio = n.z < 0.0;
        if (rovescio) n = -n;
        float d = max(dot(n, normalize(vec3(-0.42, -0.62, 0.72))), 0.0);
        // luce diffusa, un po' di rimbalzo dal basso, e meno luce in fondo alle pieghe
        float luce = 0.34 + 0.92 * d + 0.08 * max(n.y, 0.0);
        luce *= 1.0 - clamp(vC, -0.25, 1.0) * 0.55;
        // la trama: fili alterni, appena visibili
        float fili = 0.975 + 0.05 * (r(floor(q * 1.1)) - 0.5) + 0.018 * sin(q.x * 2.6) * sin(q.y * 2.6);
        vec3 rosso = vec3(0.69, 0.045, 0.075);
        // la stampa: inchiostro opaco che prende le stesse pieghe e lascia intravedere la trama
        float inchiostro = rovescio ? 0.0 : texture2D(tx, vUv).r * (0.93 + 0.07 * r(floor(q * 1.1)));
        vec3 c = mix(rosso * (rovescio ? 0.72 : 1.0), vec3(1.0, 0.975, 0.94), inchiostro);
        // l'orlo cucito, dello stesso rosso
        float b = min(min(q.x, lato.x - q.x), lato.y - q.y);
        c *= 1.0 - 0.22 * (smoothstep(8.0, 9.0, b) - smoothstep(9.6, 10.6, b));
        gl_FragColor = vec4(c * luce * fili, 1.0);
    }`;

const FONT = '"Inter Tight", Inter, system-ui, sans-serif';

/** La stampa: scritte bianche su nero, il canale rosso e' l'inchiostro. `giu` e'
 *  dove comincia la faccia davanti. */
function stampa(W, H, giu, card, el) {
    const s = Math.min(2, Math.max(1, devicePixelRatio || 1), 2600 / W, 2600 / H);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * s); cv.height = Math.round(H * s);
    const f = cv.getContext('2d');
    f.scale(s, s);
    f.fillStyle = '#000'; f.fillRect(0, 0, W, H);
    f.fillStyle = '#fff'; f.textAlign = 'center'; f.textBaseline = 'alphabetic';
    const spazia = (v) => { if ('letterSpacing' in f) f.letterSpacing = `${v}px`; };
    const cx = W / 2, [a, b, c] = [...el.querySelectorAll('.drappo-testo > *')].map(x => x.textContent);
    // il titolo su una riga, o su due se il telo e' stretto
    const righe = W < 620 ? b.split(/ (?=\S+$)/) : [b];
    f.font = `900 100px ${FONT}`; spazia(0);
    const corpo = Math.min(card * 0.27, 132, ...righe.map(r => W * 0.8 / f.measureText(r).width * 100));
    const picc = Math.max(13, Math.min(20, corpo * 0.2)), alto = corpo * 0.96;
    let y = giu + card * 0.5 - (righe.length - 1) * alto / 2 + corpo * 0.35;
    const piccola = (t, yy) => { f.font = `800 ${picc}px ${FONT}`; spazia(picc * 0.12); f.fillText(t.toUpperCase(), cx + picc * 0.06, yy); };
    piccola(a, y - corpo * 0.72 - picc * 1.4);
    f.font = `900 ${corpo}px ${FONT}`; spazia(-corpo * 0.025);
    for (const r of righe) { f.fillText(r, cx, y); y += alto; }
    piccola(c, y - alto + picc * 2.8);
    return cv;
}

/** Quanto si stacca dalla card la stoffa appoggiata: pieghe larghe che nascono
 *  sotto il bordo alto e si aprono scendendo, piu' basse dietro alle scritte. */
function piega(x, y, W, H, L) {
    const u = x / W * 2 - 1, v = Math.max(0, y / H), T = 2 * Math.PI;
    const su = (t) => 0.5 + 0.5 * Math.sin(t);
    const centro = 0.3 + 0.7 * Math.min(1, u * u * 1.7);
    const xx = x + L * (0.35 * u * v + 0.16 * Math.sin(v * 2.6 + u * 3));
    // dagli angoli alti la stoffa cade in diagonale verso il centro
    const diag = su(T * (Math.abs(u) * W * 0.5 * 0.8 + y * 0.75) / (L * 1.25)) * Math.max(0, 1 - Math.abs(v - 0.28) * 2.6) * Math.abs(u);
    return L * Math.min(1, v * 2.4 + 0.04) * centro * (0.15 * su(T * xx / L) ** 1.6 + 0.06 * su(T * xx / (L * 0.53) + 1.3) + 0.09 * su(T * xx / (L * 2.1) + 0.4) + 0.1 * diag);
}

/** Stende il telo dentro `el` (un `.drappo`). `cadi()` si risolve quando e' via. */
export function montaDrappo(el) {
    const cv = el.querySelector('.drappo-tela');
    let gl = null, st = null, giro = 0, finito = false, cade = null;

    const togli = () => {
        if (finito) return;
        finito = true;
        cancelAnimationFrame(giro);
        oss.disconnect();
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        el.remove();
    };

    function accendi() {
        gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
        if (!gl) return false;
        const prog = gl.createProgram();
        for (const [tipo, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
            const sh = gl.createShader(tipo);
            gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
        }
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[drappo]', gl.getProgramInfoLog(prog)); gl = null; return false; }
        gl.useProgram(prog);
        gl.enable(gl.DEPTH_TEST);
        gl.u = (n) => gl.getUniformLocation(prog, n);
        for (const [n, quanti] of [['p', 3], ['n', 4], ['a', 2]]) {
            const l = gl.getAttribLocation(prog, n);
            gl[`b_${n}`] = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, gl[`b_${n}`]);
            gl.enableVertexAttribArray(l);
            gl.vertexAttribPointer(l, quanti, gl.FLOAT, false, 0, 0);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
        cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); el.classList.remove('is-tela'); gl = null; });
        return true;
    }

    /** Il pezzo di pagina che il canvas copre, in pixel della card. */
    function inquadra(sx, su, dx, giu) {
        const { W, H } = st, w = sx + W + dx, h = su + H + giu;
        const s = Math.min(2, devicePixelRatio || 1, 2600 / Math.max(w, h));
        cv.width = Math.round(w * s); cv.height = Math.round(h * s);
        cv.style.cssText = `left:${-sx}px;top:${-su}px;width:${w}px;height:${h}px`;
        gl.viewport(0, 0, cv.width, cv.height);
        gl.uniform4f(gl.u('vista'), -sx, -su, w, h);
        st.fondo = H + giu;
    }

    function stendi() {
        const W = el.clientWidth, H = el.clientHeight;
        if (!W || !H || !gl) return;
        const sp = Math.min(14, W * 0.028);             // quanto sporge ai lati
        const dietro = H * 0.3, L = Math.max(84, Math.min(230, W / 6));
        const largo = W + sp * 2;
        const passo = Math.sqrt(largo * (H + dietro) / 3700), R = Math.max(9, passo);
        const arco = Math.PI * R, alto = dietro + arco + H - R + sp;
        const nx = Math.round(largo / passo), ny = Math.round(alto / passo);
        const N = (nx + 1) * (ny + 1), p = new Float32Array(N * 3), uv = new Float32Array(N * 2);
        for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
            // dietro e' un filo piu' stretta della card, o un lembo resta impigliato di lato
            const s = j / ny * alto, x0 = i / nx * largo - sp, q = Math.min(1, Math.max(0, (dietro + arco - s) / arco));
            const x = x0 + (3 + i / nx * (W - 6) - x0) * q;
            let y, z;
            if (s < dietro) { y = R + dietro - s; z = -2 * R; }
            else if (s < dietro + arco) { const t = (s - dietro) / R; y = R - R * Math.sin(t); z = -R - R * Math.cos(t); }
            else { y = R + s - dietro - arco; z = piega(x, y, W, H, L); }
            // oltre lo spigolo la stoffa gira verso il muro
            const f = Math.max(0, -x, x - W) / sp;
            if (z > -R) z -= f * f * sp * 0.9;
            p.set([x, y, z], k * 3); uv.set([i / nx, j / ny], k * 2);
        }
        const id = (i, j) => j * (nx + 1) + i, idx = [], trama = [], altri = [];
        const filo = (dove, a, b, forza) => dove.push(a, b, forza,
            Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]));
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
            if (i < nx) filo(trama, id(i, j), id(i + 1, j), 0.5);
            if (j < ny) filo(trama, id(i, j), id(i, j + 1), 0.5);
            if (i < nx && j < ny) {
                filo(altri, id(i, j), id(i + 1, j + 1), 0.25); filo(altri, id(i + 1, j), id(i, j + 1), 0.25);
                idx.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
            }
            if (i < nx - 1) filo(altri, id(i, j), id(i + 2, j), 0.03);
            if (j < ny - 1) filo(altri, id(i, j), id(i, j + 2), 0.03);
        }
        st = { W, H, L, R, nx, ny, N, passo, p, v0: p.slice(), n: new Float32Array(N * 4),
            trama: new Float32Array(trama), altri: new Float32Array(altri), quanti: idx.length, t: 0,
            primoDavanti: Math.ceil((dietro + arco) / alto * ny) * (nx + 1) };
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.b_a); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, stampa(largo, alto, dietro + arco - R, H, el));
        gl.uniform2f(gl.u('lato'), largo, alto);
        gl.uniform3f(gl.u('card'), W, H, 2 * R);
        gl.uniform3f(gl.u('occhio'), W / 2, H / 2, Math.max(W, H, 700) * 1.8);
        const m = sp + 8, r = el.getBoundingClientRect();       // senza allargare la pagina
        inquadra(Math.min(m, Math.max(0, r.left)), m, Math.min(m, Math.max(0, document.documentElement.clientWidth - r.right)), m + 6);
        disegna();
        el.classList.add('is-tela');
    }

    function disegna() {
        const { nx, ny, p, n, passo } = st;
        for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
            const o = k * 3, a = (i ? k - 1 : k) * 3, b = (i < nx ? k + 1 : k) * 3, c = (j ? k - nx - 1 : k) * 3, d = (j < ny ? k + nx + 1 : k) * 3;
            const ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2];
            const bx = p[d] - p[c], by = p[d + 1] - p[c + 1], bz = p[d + 2] - p[c + 2];
            const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
            const m = k * 4;
            n[m] = x / l; n[m + 1] = y / l; n[m + 2] = z / l;
            // quanto il punto sta in una conca rispetto ai vicini
            n[m + 3] = (i && j && i < nx && j < ny) ? ((p[a] + p[b] + p[c] + p[d] - 4 * p[o]) * x + (p[a + 1] + p[b + 1] + p[c + 1] + p[d + 1] - 4 * p[o + 1]) * y
                + (p[a + 2] + p[b + 2] + p[c + 2] + p[d + 2] - 4 * p[o + 2]) * z) / l / passo : 0;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.b_p); gl.bufferData(gl.ARRAY_BUFFER, p, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.b_n); gl.bufferData(gl.ARRAY_BUFFER, n, gl.DYNAMIC_DRAW);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, st.quanti, gl.UNSIGNED_SHORT, 0);
    }

    // ── via il telo ─────────────────────────────────────────────────────
    const DT = 1 / 90, TENDE = 0.5;
    const tira = (fili, p) => {
        for (let q = 0; q < fili.length; q += 4) {
            const a = fili[q] * 3, b = fili[q + 1] * 3;
            const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
            const l = Math.sqrt(x * x + y * y + z * z) || 1, k = (l - fili[q + 3]) / l * fili[q + 2];
            p[a] += x * k; p[a + 1] += y * k; p[a + 2] += z * k;
            p[b] -= x * k; p[b + 1] -= y * k; p[b + 2] -= z * k;
        }
    };
    function avanza() {
        const { W, H, L, R, nx, ny, N, p, v0, n, trama, altri, passo } = st;
        const t = st.t += DT, G = Math.min(2000, Math.max(1500, H * 3));
        // la mano stringe un lembo in basso, un po' a sinistra: lo tende, poi tira giu' e verso di se'
        const te = Math.min(1, t / TENDE), via = Math.max(0, t - TENDE), dolce = te * te * (3 - 2 * te);
        // appeso il telo e' gia' in equilibrio: il peso arriva tutto quando si stacca
        const g = G * DT * DT * (0.12 + 0.88 * Math.min(1, via / 0.25));
        const mx = -W * 0.03 * dolce - W * 0.1 * via, my = H * 0.035 * dolce + G * 0.62 * via * via, mz = L * (0.42 * dolce + 0.9 * via);
        const gi = Math.round(nx * 0.3), gr = Math.max(2, Math.round(26 / passo)), presa = [];
        for (let j = ny - gr; j <= ny; j++) for (let i = gi - gr; i <= gi + gr; i++) presa.push(i, j);
        const fermo = t < TENDE * 0.8;                  // finche' la mano tende, il bordo alto tiene
        for (let k = 0; k < N; k++) {
            const a = k * 3, m = k * 4;
            const dx = p[a] - v0[a], dy = p[a + 1] - v0[a + 1], dz = p[a + 2] - v0[a + 2];
            v0[a] = p[a]; v0[a + 1] = p[a + 1]; v0[a + 2] = p[a + 2];
            // l'aria frena di piatto: e' lei che gonfia il telo mentre cade
            const f = (dx * n[m] + dy * n[m + 1] + dz * n[m + 2]) * 0.05;
            p[a] += dx * 0.993 - n[m] * f;
            p[a + 1] += dy * 0.993 - n[m + 1] * f + g;
            p[a + 2] += dz * 0.985 - n[m + 2] * f;
        }
        for (let giri = 0; giri < 14; giri++) {
            tira(trama, p);
            if (giri % 2) tira(altri, p);
            // il lembo in mano si raccoglie: la stoffa stretta nel pugno
            for (let q = 0; q < presa.length; q += 2) {
                const a = (presa[q + 1] * (nx + 1) + presa[q]) * 3, s = 1 - 0.55 * dolce;
                p[a] = st.gx + (presa[q] - gi) * passo * s + mx;
                p[a + 1] = st.gy + (presa[q + 1] - ny) * passo * s + my;
                p[a + 2] = st.gz + mz + (presa[q] % 2 ? 5 : 0) * dolce;
            }
            if (giri % 3 === 1 || giri === 13) for (let k = 0, a = 0; k < N; k++, a += 3) {
                const x = p[a], y = p[a + 1], z = p[a + 2], davanti = k >= st.primoDavanti;
                if (x < -2 || x > W + 2 || y > H || z > 0) continue;
                let tocca = 1;
                if (y < R) {                            // il bordo alto, tondo
                    const d = Math.hypot(y - R, z + R);
                    if (d >= R) continue;
                    if (d > 0.01) { p[a + 1] = R + (y - R) / d * R; p[a + 2] = -R + (z + R) / d * R; }
                    if (fermo) { p[a] = v0[a]; p[a + 1] = v0[a + 1]; p[a + 2] = v0[a + 2]; continue; }
                    tocca = 2;
                } else if (davanti || z > -R) p[a + 2] = z * 0.7;       // il davanti, piano: chi rientra dai lati non scatta
                else if (z > -2 * R) p[a + 2] = -2 * R;                 // il dietro
                else continue;
                // l'attrito: chi striscia perde un po' di passo
                const m = 0.012 * tocca;
                v0[a] += (p[a] - v0[a]) * m; v0[a + 1] += (p[a + 1] - v0[a + 1]) * m;
            }
        }
    }
    const fuori = () => { for (let a = 1; a < st.N * 3; a += 3) if (st.p[a] < st.fondo + 30) return false; return true; };

    function cadi() {
        return cade ||= new Promise(ok => {
            const fine = () => { togli(); ok(); };
            el.classList.add('is-giu');
            if (ridotto() || !gl || !st) { setTimeout(fine, ridotto() ? 350 : 950); return; }
            // il canvas si allarga fino ai bordi dello schermo: il telo cade fuori dalla card
            const r = el.getBoundingClientRect(), largo = document.documentElement.clientWidth;
            inquadra(Math.max(0, r.left), 40, Math.max(0, largo - r.right), Math.max(60, Math.min(innerHeight * 1.2, innerHeight - r.bottom)));
            const k = (st.ny * (st.nx + 1) + Math.round(st.nx * 0.3)) * 3;
            [st.gx, st.gy, st.gz] = [st.p[k], st.p[k + 1], st.p[k + 2]];
            disegna();
            let prima = 0, resto = 0;
            const passo = (ora) => {
                if (finito) return ok();
                if (!el.isConnected || !gl) return fine();
                resto += prima ? Math.min(0.05, (ora - prima) / 1000) : 0;
                prima = ora;
                for (; resto >= DT; resto -= DT) avanza();
                disegna();
                if (st.t > 3.2 || (st.t > 0.9 && fuori())) return fine();
                giro = requestAnimationFrame(passo);
            };
            giro = requestAnimationFrame(passo);
        });
    }

    // cambia misura (o viene tolto dalla pagina) mentre e' steso
    const oss = new ResizeObserver(() => {
        if (!el.isConnected) return togli();
        if (!cade && gl && (el.clientWidth !== st?.W || el.clientHeight !== st?.H)) stendi();
    });
    if (accendi()) {
        const pronto = () => { if (!finito && !cade) { stendi(); oss.observe(el); } };
        stendi();       // subito, coi caratteri che ci sono; poi col carattere giusto
        Promise.race([document.fonts?.load(`900 40px ${FONT}`), new Promise(ok => setTimeout(ok, 3000))]).then(pronto, pronto);
    }
    return { cadi, togli };
}

// ── gli All-Pro ─────────────────────────────────────────────────────────

const GIORNO = 864e5;

/** Il telo degli All-Pro: prima della serata porta la data, dopo solo l'anno. */
export function drappoAllPro(anno, svelato) {
    const sera = serataHonors(anno), oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const giorni = Math.round((sera - oggi) / GIORNO);
    const data = sera.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    return drappoHTML({
        sopra: `Topina Honors ${anno}`, titolo: 'All-Pro Teams',
        sotto: svelato ? 'First and Second Team'
            : giorni === 1 ? 'Unveiled tomorrow' : giorni > 1 ? `Unveiled ${data}` : 'Unveiled very soon',
    });
}

// una scena o il sipario davanti: il telo cadrebbe senza che nessuno lo veda
export const coperto = () => document.documentElement.classList.contains('sipario-su')
    || document.body.classList.contains('hc-open')
    || !!document.querySelector('.nr-overlay, .wr-overlay, .pf-overlay, .hc-overlay');

/**
 * Accende il telo su `box` (che ha un `.drappo` dentro). A stagione svelata
 * aspetta di essere guardato e cade, una volta sola.
 */
export function montaDrappoAllPro(box, anno, svelato) {
    const el = box?.querySelector(':scope > .drappo');
    if (!el) return;
    const sotto = [...box.children].filter(c => c !== el);
    // invisibile oltre che inerte: fra le frange si leggerebbe quello che c'e' sotto
    const nascondi = (v) => { sotto.forEach(c => { c.inert = v; }); box.classList.toggle('is-coperta', v); };
    nascondi(true);
    const telo = montaDrappo(el);
    if (!svelato) return;
    let timer = 0;
    const io = new IntersectionObserver((es) => {
        clearInterval(timer);
        if (!es[es.length - 1].isIntersecting) return;
        let visto = 0;
        timer = setInterval(() => {
            if (!el.isConnected) { clearInterval(timer); io.disconnect(); return; }
            visto = coperto() || document.hidden ? 0 : visto + 1;
            if (visto < 5) return;                      // un secondo di telo fermo, poi giu'
            clearInterval(timer); io.disconnect();
            segna(anno);
            nascondi(false);
            box.classList.add('is-svelando');
            telo.cadi().then(() => box.classList.remove('is-svelando'));
        }, 200);
    }, { threshold: [0.35, 0.6] });
    io.observe(box);
}
