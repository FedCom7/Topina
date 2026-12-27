/**
 * La parete della Hall of champions (home, sala-campioni.js): gli armadietti del Locker Room, uno per
 * squadra, col casco nella nicchia e i trofei al posto della maglia; a sinistra la parete della lega col suo
 * stemma (lo scudo TFL, rosso su bianco come sulle maglie). Luci, legno e LED sono quelli di spogliatoio.js (stesso shader, `sala` = 1).
 *
 * La parete sta ferma: sul telefono e' il contenitore a scorrere. Si ridisegna solo quando una luce cambia.
 */
import { logoTFL } from '../ui/logo-tfl.js?v=4';
import { TEAM_PALETTE, TEAM_LOGO_SCALE } from '../data/team-config.js?v=539';
import { UNIFORMS } from '../ui/uniform-svg.js?v=6';
import { fermaDi, MODELLATI } from '../ui/girevole.js?v=10';
import { W, Z0, Z1, PANN, LED_W, LED_H, VS, FS, FONT, tela, neon, luce, immagine, disegnoLogo, disegnoCasco, disegnaLed, aloneDi } from './spogliatoio-sala.js?v=1';

const BASSO = .395, ALTO = 1.44, LARGO = .83, PX = 900;         // il vano dei trofei (metri, come nello shader) e i punti per metro
const BIANCA = [.42, .46, .52];                                   // la luce della lega: bianca, le squadre restano le uniche a colori
const LOGO = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoTFL({ chiaro: true }))}`;
const CORTO = { capi: 'Capi' };

/** Dove sta ogni trofeo nel vano: centro x, piede z, altezza. Fino a tre su una fila, poi si aggiungono ripiani. */
function posti(n) {
    const righe = Math.max(1, Math.ceil(n / 3)), passo = (ALTO - BASSO) / righe, zoc = righe > 1 ? .085 : .15, h = Math.min(.76, passo - zoc - .05);
    return Array.from({ length: Math.max(1, n) }, (_, i) => {
        const r = Math.floor(i / 3), inFila = Math.max(1, Math.min(3, n - r * 3)), sp = Math.min(LARGO / inFila, .30);
        return { x: (i % 3 - (inFila - 1) / 2) * Math.min(sp, .268), z: ALTO - (r + 1) * passo + zoc, h, zoc, w: .25 };
    });
}
/**
 * La disposizione, in frazioni della scena (0..1), per i bottoni sopra la tela.
 * `squadre`: { key, nome, anni }. Il primo posto e' della parete della lega.
 */
export function pianta(squadre) {
    const tot = PANN + squadre.length;
    return { rapporto: tot * W / (Z1 - Z0), posti: squadre.flatMap((s, i) => s.anni.map((anno, j) => {
        const p = posti(s.anni.length)[j];
        return { anno, x: (PANN + i + .5 + p.x / W) / tot, w: p.w / W / tot, y: (Z1 - p.z - p.h - .01) / (Z1 - Z0), h: (p.h + p.zoc + .01) / (Z1 - Z0) };
    })) };
}

/** I trofei sui loro zoccoli, con l'anno; senza titoli uno zoccolo spento. */
async function disegnaTrofei(s, tinta) {
    const t = tela(Math.round(LARGO * PX), Math.round((ALTO - BASSO) * PX)), g = t.getContext('2d'), n = s.anni.length;
    const X = (x) => (x + LARGO / 2) * PX, Y = (z) => (ALTO - z) * PX; g.imageSmoothingQuality = 'high'; g.textAlign = 'center';
    const foto = await Promise.all(s.anni.map(a => immagine(a <= MODELLATI ? fermaDi(`t${a}`) : 'Superbowl-logo/lombardi.webp')));
    posti(n).forEach((p, i) => {
        const w = (n ? p.w : .46) * PX, x = X(p.x) - w / 2, y = Y(p.z), h = p.zoc * PX, f = g.createLinearGradient(0, y, 0, y + h);
        f.addColorStop(0, '#34373d'); f.addColorStop(.14, '#1d1f24'); f.addColorStop(1, '#0c0d10');
        g.fillStyle = f; g.fillRect(x, y, w, h);
        g.fillStyle = n ? tinta : '#5a5f68'; g.fillRect(x, y, w, 4);
        g.fillStyle = n ? '#fff' : '#a3a8b0'; g.font = `800 ${n ? h * .52 : 54}px ${FONT}`;
        g.fillText(n ? s.anni[i] : 'No title yet', X(p.x), y + h / 2 + (n ? h * .20 : 19));
        if (!n) return;
        /* la sagoma dentro l'immagine: il trofeo si appoggia col suo bordo vero, non con quello del file */
        const b = foto[i], m = tela(b.width, b.height), c = m.getContext('2d'); c.drawImage(b, 0, 0);
        const d = c.getImageData(0, 0, b.width, b.height).data; let x0 = b.width, x1 = 0, y0 = b.height, y1 = 0;
        for (let yy = 0; yy < b.height; yy += 4) for (let xx = 0; xx < b.width; xx += 4) if (d[(yy * b.width + xx) * 4 + 3] > 90) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
        const k = p.h * PX / (y1 - y0);
        g.drawImage(m, X(p.x) - (x0 + x1) / 2 * k, y + 5 - y1 * k, b.width * k, b.height * k);
    });
    return t;
}
/** Il LED della lega: il nome fra le quattro barrette delle squadre. */
function ledLega() {
    const t = tela(LED_W * PANN, LED_H * 2), g = t.getContext('2d'), c = ['oscurus', 'capi', 'lasers', 'sommo'].map(k => neon(luce(TEAM_PALETTE[k].bright)));
    g.fillStyle = '#000'; g.fillRect(0, 0, t.width, t.height); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 21px ${FONT}`;
    for (const y of [0, LED_H]) {
        g.fillStyle = '#fff'; g.save(); g.translate(t.width / 2, y + 24); g.scale(Math.min(1, (t.width - 38) / g.measureText('TOPINA LEAGUE').width), 1); g.fillText('TOPINA LEAGUE', 0, 0); g.restore();
        [0, 6, t.width - 10, t.width - 4].forEach((x, i) => { g.fillStyle = c[i]; g.fillRect(x, y, 4, LED_H); });
    }
    return t;
}

/** `cv`: la tela gia' nella pagina. Torna `{ scegli(anno), smonta() }`. */
export async function montaTrofei(cv, squadre) {
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) throw new Error('WebGL2');
    const pr = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n), NOMI = ['A', 'B', 'C', 'stampa', 'logo', 'led', 'alone', 'casco', 'toppa', 'fili'];
    NOMI.forEach((n, i) => gl.uniform1i(U(n), i));
    const u = Object.fromEntries(['dove', 'tipo', 'on', 'boot', 'fuoco', 'lucido', 'logoK', 'larga', 'lu', 'pxm', 'faro', 'sala', 'bianca'].map(n => [n, U(n)]));
    const tex = (src, { mip = false, pre = false } = {}) => {
        const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return x;
    };
    const nitida = { mip: true, pre: true };
    await Promise.all([800, 900].map(p => document.fonts?.load(`${p} 20px 'Inter Tight'`))).catch(() => {});
    const [strati, lega, ...armadi] = await Promise.all([
        Promise.all(['luce', 'strati', 'mappa'].map(n => immagine(`images/locker/${n}-1.webp?v=4`))).then(([a, b, c]) => [tex(a, { mip: true }), tex(b), tex(c)]),
        disegnoLogo('', LOGO).then(d => ({ w: PANN, lu: BIANCA, logoK: .86, logo: tex(d, nitida), alone: tex(aloneDi(d)), led: tex(ledLega(), { mip: true }) })),
        ...squadre.map(async (s) => {
            const lu = luce(TEAM_PALETTE[s.key].bright), tinta = neon(lu), d = await disegnoLogo(s.key);
            const [casco, trofei, fili] = await Promise.all([disegnoCasco({ ...UNIFORMS[s.key][0].helmet }, s.key, d), disegnaTrofei(s, tinta), immagine(`images/filigrana/${s.key}.webp`)]);
            const led = disegnaLed({ numero: s.anni.length, cognome: CORTO[s.key] || s.nome, sotto: s.anni.length === 1 ? 'TITLE' : 'TITLES' }, tinta);
            return { w: 1, s, lu, logoK: TEAM_LOGO_SCALE[s.key] || 1, casco: tex(casco, nitida), stampa: tex(trofei, nitida), fili: tex(fili, { mip: true }), led: tex(led, { mip: true }), posti: posti(s.anni.length) };
        }),
    ]);
    const fila = [lega, ...armadi], tot = PANN + armadi.length;
    fila.forEach(e => { e.fuoco = .78; e.forza = 0; e.dove = null; });

    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let anno = null, raf = 0, prima = 0, nasce = 0, visibile = false, vivo = true;
    const muovi = () => { if (!raf && vivo && visibile) { prima = 0; raf = requestAnimationFrame(passo); } };
    const verso = (a, b, dt) => (calmo || Math.abs(b - a) < .003 ? b : a + (b - a) * (1 - Math.exp(-dt * 9)));

    function passo(ora) {
        raf = 0; if (!vivo) return;
        const dt = Math.min(.05, prima ? (ora - prima) / 1000 : .016); prima = ora; nasce ||= ora; let ancora = false, X = 0;
        const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (!w || !h) return;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h); gl.uniform1f(u.pxm, w / tot / W); gl.uniform1f(u.bianca, document.documentElement.dataset.theme === 'light' ? 1 : 0);
        fila.forEach((e, i) => {
            /* l'accensione del Locker Room: due guizzi e poi piena, un armadietto dopo l'altro */
            const eta = calmo ? 9 : (ora - nasce) / 1000 - .25 - .16 * i, on = eta <= 0 ? 0 : eta > .85 ? 1 : eta < .07 ? .7 : eta < .14 ? .08 : eta < .22 ? .85 : eta < .30 ? .25 : .45 + .55 * Math.min(1, (eta - .3) / .5);
            const j = e.s ? e.s.anni.indexOf(anno) : -1, p = j >= 0 ? e.posti[j] : null, meta = !e.s ? .78 : p ? 1 : .55;
            if (p) e.dove = e.dove && e.forza > .05 ? { x: verso(e.dove.x, p.x, dt), z: verso(e.dove.z, p.z + p.h / 2, dt), w: p.w } : { x: p.x, z: p.z + p.h / 2, w: p.w };
            const nf = verso(e.fuoco, meta, dt), np = verso(e.forza, p ? 1 : 0, dt);
            if (eta < .85 || nf !== meta || np !== (p ? 1 : 0) || (p && e.dove.x !== p.x)) ancora = true;
            e.fuoco = nf; e.forza = np;
            [strati[0], strati[1], strati[2], e.stampa, e.logo, e.led, e.alone, e.casco, null, e.fili].forEach((x, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x || null); });
            gl.uniform2f(u.dove, Math.round(X / tot * w) / w, Math.round((X + e.w) / tot * w) / w); X += e.w;
            gl.uniform1f(u.tipo, e.s ? 0 : 1); gl.uniform1f(u.sala, 1); gl.uniform1f(u.on, on); gl.uniform1f(u.boot, Math.max(0, Math.min(1, (eta - .15) / .6))); gl.uniform1f(u.fuoco, nf);
            gl.uniform1f(u.lucido, .03); gl.uniform1f(u.logoK, e.logoK); gl.uniform1f(u.larga, e.w); gl.uniform3fv(u.lu, e.lu);
            gl.uniform4f(u.faro, e.dove?.x || 0, e.dove?.z || .9, (e.dove?.w || .25) * .62, np);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
        if (ancora && visibile) raf = requestAnimationFrame(passo);
    }
    const ro = new ResizeObserver(muovi), io = new IntersectionObserver(([v]) => { visibile = v.isIntersecting; muovi(); }, { threshold: .15 }), mo = new MutationObserver(muovi);
    ro.observe(cv); io.observe(cv); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return {
        scegli: (a) => { anno = a; muovi(); },
        smonta: () => { vivo = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
}
