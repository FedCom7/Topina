/**
 * Lo spogliatoio (#locker-room e la fascia nella pagina squadra): un armadietto per giocatore delle
 * quattro rose, con la maglia appesa di spalle, il casco nella nicchia e il LED con nome e numero.
 * Modello: gli spogliatoi veri di Jets e Bengals (legno nero laccato, nicchia bianca, fili di luce).
 *
 * L'armadietto e' un render (Blender) scomposto in strati, in images/locker/: la luce che non dipende
 * dai colori, quella che arriva su maglia/casco/griglia, la stessa cosa per le luci di squadra, le
 * maschere, e per ogni pixel il punto del cartamodello che gli sta sotto. Lo shader li ricompone coi
 * colori della divisa (UNIFORMS, Home, Away o la terza): nome e numero seguono le pieghe perche' stanno sul cartamodello.
 *
 * La Hall of champions (sala-trofei.js) usa lo stesso shader con `sala` = 1: al posto della maglia una teca coi trofei
 * (`stampa`); `bianca` = 1 fa il laccato bianco del tema chiaro. Qui valgono tutti e due 0.
 *
 * Vista sempre frontale, si scorre solo di lato e in tondo. Si disegna solo quando qualcosa si muove.
 */
import { TEAM_PALETTE, TEAM_LOGO_SCALE } from '../data/team-config.js?v=539';
import { UNIFORMS } from '../ui/uniform-svg.js?v=6';
import { cascoSVG } from '../ui/casco-svg.js?v=19';

export const W = .92, Z0 = -.20, Z1 = 2.44, PANN = 1.5;                 // teglia in metri; larghezza (in armadietti) della parete di squadra
const POSA = 40, BASSO = 344;                                    // il casco: quanto e' girato e dove finisce in basso
export const LED_W = 128, LED_H = 33;                                  // punti del LED di un armadietto
const SCR = { x: .30, y0: -.055, y1: -.555, px: 1100 };         // la zona stampata sul cartamodello (metri) e la sua risoluzione
/* La finestra sul disegno del casco (unita' dello SVG, il fondo e' dove tocca il ripiano) e quanto e' grande nell'armadietto. */
const CASCO = (() => { const x = 92, y = 28, w = 376, h = BASSO - 28, k = .00118; return { x, y, w, h: h * k, l: w * k, u: h }; })();
const rgb = (h) => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
/**
 * Quello che le divise di UNIFORMS non dicono, per ogni maglia: fasce della spalla [fuori, mezzo], bordi del numero
 * [dentro, fuori] (il secondo e' anche l'orlo della toppa) e, per la terza, il casco di un altro colore.
 */
const divise = (k) => {
    const { identity: a, secondary: b, tertiary: c } = TEAM_PALETTE[k];
    return {
        capi: { home: { fasce: [b, c], bordi: [b, c] }, away: { fasce: [a, b], bordi: [c, b] }, alt: { fasce: [b, c], bordi: [c, b], casco: { shell: b, mask: a } } },
        lasers: { home: { fasce: [a, b], bordi: [c, b] }, away: { fasce: [a, c], bordi: [c, a], orloNome: c }, alt: { fasce: [c, b], bordi: [b, c], casco: { shell: '#F1F1EE', mask: c } } },
        oscurus: { home: { fasce: [b, c], bordi: [c, b] }, away: { fasce: [a, b], bordi: [b, c] }, alt: { fasce: [b, c], bordi: [c, b], casco: { shell: b, mask: a } } },
        sommo: { home: { fasce: [b, c], bordi: [c, b] }, away: { fasce: [a, b], bordi: [b, c] }, alt: { fasce: [a, b], bordi: [a, b], casco: { shell: b, mask: c } } },
    }[k];
};
/** Una tinta portata a dove serve perche', a luce piena, a schermo esca proprio quella (la curva dello shader schiarisce i toni medi). */
const vera = (h) => { const c = rgb(h), m = Math.max(...c); if (m < .004) return c; let a = 0, b = 2; for (let i = 0; i < 24; i++) { const x = (a + b) / 2; if (x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14) < Math.min(m, .82)) a = x; else b = x; } return c.map(v => v * a / m); };
export const neon = (c) => `rgb(${c.map(v => Math.round((.03 + .97 * v) ** (1 / 2.2) * 255)).join()})`;
/** Il colore della luce: quello leggibile della squadra, saturato (una luce pallida non si legge come sua). */
export const luce = (h) => { const c = rgb(h), b = Math.min(...c), m = Math.max(...c) - b; return c.map(v => (v - b) / m); };

export const VS = `#version 300 es
in vec2 p; uniform vec2 dove; out vec2 t;
void main(){ t = p; gl_Position = vec4(mix(dove.x, dove.y, p.x) * 2. - 1., p.y * 2. - 1., 0., 1.); }`;
export const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 t; out vec4 esce;
uniform sampler2D A, B, C, stampa, logo, led, alone, casco, toppa, fili;
uniform vec3 mag, col, lu, fa, fb; uniform vec4 faro; uniform float sala, bianca; uniform float tipo, on, fuoco, pag, pxm, lucido, logoK, larga, boot, gira;
const float LATO_T = .128, GIRO_T = .17; const vec2 POS_T = vec2(.334, -.134);          // la toppa: lato, inclinazione, centro sul cartamodello
const float CASCO_L = ${CASCO.l.toFixed(4)}, CASCO_H = ${CASCO.h.toFixed(4)}, Z0 = ${Z0.toFixed(2)}, ALT = ${(Z1 - Z0).toFixed(2)};
float quale(float metri){ return max(0., log2(1024. / (metri * pxm)) - .35); }        // il mip giusto per un logo largo tot metri
vec3 chiaro(vec3 c){ return c + .017 * smoothstep(.03, 0., max(c.r, max(c.g, c.b))); }        // solo i neri: un filo di luce, o le pieghe spariscono
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 fisso(vec2 q){ vec3 e = pow(texture(A, q).rgb, vec3(2.2)); return e / max(1. - e, .02); }
vec3 marchio(vec2 q, float lod, out float a){ vec4 x = textureLod(logo, q, lod); a = x.a; return lin(x.rgb / max(x.a, .001)); }
/* il LED: punti tondi, spenti appena visibili, con l'alone di quelli accesi */
vec3 schermo(vec2 m, float w, float n){
  float passo = ${(W / LED_W).toFixed(6)}; vec2 g = vec2(m.x, m.y) / passo, d = floor(g) + .5;
  if (d.y < 0. || d.y > ${LED_H}.) return vec3(0.);
  vec2 q = vec2(d.x / n, (d.y + pag * ${LED_H}.) / ${LED_H * 2}.);
  vec3 c = lin(textureLod(led, vec2(q.x, 1. - q.y), 0.).rgb);
  float nitido = smoothstep(1.8, 3.4, passo * pxm), r = length(g - d);
  float punto = mix(.62, smoothstep(.52, .52 - .9 / max(passo * pxm, 1.), r) * 1.15, nitido);
  vec3 alone = lin(textureLod(led, vec2(g.x / n, 1. - (g.y + pag * ${LED_H}.) / ${LED_H * 2}.), 2.6).rgb);
  float acceso = step(d.y / ${LED_H}., boot * 1.1);
  return (c * punto * 2.6 + alone * .16) * acceso + vec3(.010, .011, .013) * punto + lu * .9 * punto * smoothstep(1.6, 0., abs(d.y - boot * 36.)) * step(boot, .97);
}
void main(){
  float z = Z0 + t.y * ALT, x = (t.x - .5) * larga * ${W}; vec3 c; vec2 q = vec2(t.x, 1. - t.y);
  if (tipo < .5 && abs(x) < .13 + .04 * bianca && z > .240 - .02 * bianca && z < .284 + .02 * bianca) q.x += .28;          // via la maniglia del cassetto: al suo posto c'e' il logo inciso
  if (tipo < .5) {                                      // un armadietto
    ivec2 S = textureSize(B, 0); vec2 f = q * vec2(S) - .5; ivec2 i0 = ivec2(floor(f)); vec2 k = fract(f);
    vec3 b = texture(B, q).rgb; float Lw = b.r * b.r * 3., Lt = b.g * b.g * 3., Ft = b.b * b.b * 16.;
    ivec2 iq = clamp(ivec2(q * vec2(S)), ivec2(0), S - 1); float parte = texelFetch(C, iq, 0).b;
    vec3 M = texture(C, vec2(q.x / 3. + 2. / 3., q.y)).rgb; M.x *= step(q.x, 1.);
    vec2 uv = vec2(0.); float som = 0.;
    for (int j = 0; j < 4; j++) {                       // le coordinate a 16 bit si interpolano a mano, solo fra pixel della stessa parte
      ivec2 o = ivec2(j & 1, j >> 1), i = clamp(i0 + o, ivec2(0), S - 1); vec3 alto = texelFetch(C, i, 0).rgb, basso = texelFetch(C, i + ivec2(S.x, 0), 0).rgb;
      float p = (o.x == 1 ? k.x : 1. - k.x) * (o.y == 1 ? k.y : 1. - k.y) * step(abs(alto.b - parte), .1) + 1e-5;
      uv += p * (alto.rg * 255. * 256. + basso.rg * 255.) / 65535.; som += p;
    }
    uv /= som;
    vec3 stoffa = mag; float a;
    if (parte > .9) {                                   // la schiena
      vec2 m = vec2(uv.x - .5, uv.y - .9); float ax = abs(m.x), nv = 0.;
      vec2 s = vec2(m.x / ${(SCR.x * 2).toFixed(2)} + .5, (${SCR.y0.toFixed(3)} - m.y) / ${(SCR.y0 - SCR.y1).toFixed(3)});
      if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) { vec4 n = textureLod(stampa, s, max(0., log2(${(SCR.px / (SCR.x * 2)).toFixed(1)} / pxm))); stoffa = mix(stoffa, lin(n.rgb / max(n.a, .001)), n.a); nv = n.a; }
      float px = 1. / pxm, collo = -.013 * (1. - pow(min(ax / .095, 1.), 2.)), dc = collo - m.y;
      if (ax < .118) stoffa = mix(stoffa, col, smoothstep(.019 + px, .019 - px, dc + max(0., ax - .085) * .6));
      /* il taglio delle maglie NFL: tre fasce sulla spalla, sprone, manica attaccata; cuciture a punti di filo */
      float giro = .283 - .10 * max(0., -.06 - m.y) + .42 * pow(max(0., -.15 - m.y), 2.), sprone = -.150 - .03 * ax, f0 = ax - .172 + .06 * max(0., -.03 - m.y), su = smoothstep(-px, px, m.y - sprone);
      float fascia = smoothstep(-px, px, f0) * smoothstep(px, -px, f0 - .088) * su, mezzo = smoothstep(-px, px, f0 - .031) * smoothstep(px, -px, f0 - .057);
      stoffa = mix(stoffa, mix(fa, fb, mezzo), fascia);
      float g = min(px, .0011), punti = .55 + .45 * step(.35, fract((ax + m.y) * 260.)), riga = 0., filo = 0.;
      #define LINEA(d, w) (smoothstep(w + px, w, abs(d)))
      riga = max(LINEA(m.y - sprone, .0011) * step(ax, giro), LINEA(ax - giro, .0012) * step(-.31, m.y));
      riga = max(riga, max(LINEA(dc - .023, .0009) * step(ax, .10), LINEA(m.y + .792 - .02 * ax, .0010)));
      riga = max(riga, max(LINEA(f0, .0008), LINEA(f0 - .088, .0008)) * su);
      filo = max(LINEA(m.y - sprone + .0045, .0004) * step(ax, giro), max(LINEA(f0 - .004, .0004), LINEA(f0 - .084, .0004)) * su) * punti;
      stoffa *= 1. - .50 * min(riga, 1.); stoffa = mix(stoffa, min(stoffa * 1.9 + .05, 1.), filo * .55);
      /* i forellini del tessuto, sfalsati, solo sul corpo */
      vec2 fg = m / vec2(.026, .015); fg.x += .5 * mod(floor(fg.y), 2.); vec2 fc = (fract(fg) - .5) * vec2(.026, .015);
      stoffa *= 1. - .45 * smoothstep(.0011 + px * .6, .0004, length(fc)) * step(m.y, sprone - .008) * step(ax, giro - .008) * (1. - nv);
      /* la toppa della squadra sulla manica: dritta, a destra specchiata se il logo non ha scritte */
      float la = sign(m.x), an = la * GIRO_T; vec2 r = m - vec2(la * POS_T.x, POS_T.y); r = mat2(cos(an), -sin(an), sin(an), cos(an)) * r;
      vec2 l = r / LATO_T; if (la > 0.) l.x *= gira; l += .5;
      if (all(greaterThan(l, vec2(0.))) && all(lessThan(l, vec2(1.)))) { vec4 h = textureLod(toppa, vec2(l.x, 1. - l.y), max(0., log2(512. / (LATO_T * pxm)) - .5)); stoffa = mix(stoffa, lin(h.rgb / max(h.a, .001)), h.a); }
    } else if (parte > .6) stoffa = mag * .55;           // l'interno del davanti
    vec3 alb = M.r * chiaro(stoffa), lb = fisso(q) * (1. - .96 * M.r);       // il velo grigio della stoffa quasi via: slavava i colori scuri
    if (z > 1.505 && z < 1.915 && abs(x) < .41) lb *= .58 + .55 * smoothstep(1.505, 1.93, z);     // la nicchia: piu' luce in alto, verso il faretto
    float dentro = smoothstep(-.01, .04, z) * smoothstep(1.97, 1.94, z), s = on * mix(1., mix(.62, 1.10, fuoco), dentro);   // chi si guarda si accende: solo l'armadietto, non soffitto e pavimento
    c = (lb + pow(Lw / 1.36, 1.25) * alb * .74 ) * s + (Ft + Lt * alb * .45) * lu * on * mix(1., mix(.72, 1.15, fuoco), dentro) + lb * .012;
    if (bianca > .5) c += (vec3(.30, .305, .315) * smoothstep(.0, .012, lb.g) + lb * 7.) * s * step(z, 1.9765) * step(-.02, z);
    /* il logo in filigrana inciso sul frontale della panca */
    vec2 pf = vec2(x, z - .195) / .172 + .5;
    if (pf.x > 0. && pf.x < 1. && pf.y > 0. && pf.y < 1.) { float f = textureLod(fili, vec2(pf.x, 1. - pf.y), max(0., log2(640. / (.172 * pxm)) - .6)).a; c = bianca > .5 ? c * (1. - .62 * f) : c + mix(vec3(.62), lu, .30) * f * .34 * s; }
    /* il casco del sito, posato sul ripiano: la sua ombra sfumata sul fondo, poi il disegno */
    vec2 h = vec2(x / CASCO_L + .5, (z - 1.4985) / CASCO_H);
    /* il fondo della nicchia: un vetro fume' nel colore della squadra, con la luce che entra dai bordi (scuro in mezzo, o il casco dello stesso colore ci si perderebbe) */
    vec2 n = vec2(x, z - 1.687); float lastra = 1. - smoothstep(-.5 / pxm, .5 / pxm, max(abs(n.x) - .383, abs(n.y) - .1885));
    if (lastra > 0.) {
      float orlo = min(.383 - abs(n.x), .1885 - abs(n.y)), alto = .1885 - n.y;
      vec3 g = vec3(.004) + lu * (.012 + .20 * exp(-alto * 13.) + .10 * exp(-orlo * 34.) + .035 * exp(-dot(n * 4., n * 4.)));
      float d = n.x + n.y * .55;                                                   // due riflessi obliqui, quello largo e quello stretto
      g += (vec3(.010) + lu * .016) * (.35 + 1.3 * smoothstep(-.19, .19, n.y)) * (smoothstep(-.300, -.296, d) * smoothstep(-.170, -.174, d) + .6 * smoothstep(-.150, -.147, d) * smoothstep(-.125, -.128, d));
      g += (lu * .9 + .06) * smoothstep(.0042, .0, orlo);       // il filo di luce sul bordo del vetro
      c = mix(c, g * s, lastra);
    }
    if (z > 1.4985 && z < 1.93) {
      c *= 1. - .55 * textureLod(casco, vec2(h.x + .012, 1. - h.y - .03), 5.5).a * step(abs(x), .41);
      vec4 k = textureLod(casco, vec2(h.x, 1. - h.y), max(0., log2(1024. / (CASCO_L * pxm)) - .3)); k *= step(0., h.x) * step(h.x, 1.) * step(h.y, 1.);
      vec3 v = lin(k.rgb / max(k.a, .001)) * mix(.52, .92, smoothstep(.0, .75, h.y));
      v += .05 * exp(-pow((x - lucido * 1.6 + (h.y - .7) * .16) * 26., 2.)) * smoothstep(.45, .8, h.y);        // il riflesso che scivola scorrendo
      c = mix(c, (v + lu * .012) * s, k.a);
    }
    /* la teca dei trofei: lo stesso vetro della nicchia, alto quanto il vano; faro = centro, mezza larghezza e forza della luce sul trofeo scelto */
    if (sala > .5) {
      vec2 v = vec2(x, z - .9175); float vetro = 1. - smoothstep(-.5 / pxm, .5 / pxm, max(abs(v.x) - .415, abs(v.y) - .5225));
      if (vetro > 0.) {
        float orlo = min(.415 - abs(v.x), .5225 - abs(v.y)), alto = .5225 - v.y, d = v.x + v.y * .55, m = faro.w * exp(-pow(abs(x - faro.x) / faro.z, 4.)), lampo = faro.w * exp(-dot(vec2(x - faro.x, (z - faro.y) * .62) * 4.6, vec2(x - faro.x, (z - faro.y) * .62) * 4.6));
        vec3 g = vec3(.004) + lu * (.010 + .13 * exp(-alto * 9.) + .10 * exp(-orlo * 34.) + .022 * exp(-dot(v * 2.6, v * 2.6)));
        g += (lu * .20 + .02) * lampo;
        g += (vec3(.007) + lu * .012) * (smoothstep(-.420, -.414, d) * smoothstep(-.200, -.206, d) + .6 * smoothstep(-.170, -.166, d) * smoothstep(-.130, -.134, d));
        g += (lu * .9 + .06) * smoothstep(.0045, .0, orlo);
        vec4 k = textureLod(stampa, vec2(v.x / .83 + .5, .5 - v.y / 1.045), max(0., log2(${(900).toFixed(1)} / pxm) - .3));
        g = mix(g, lin(k.rgb / max(k.a, .001)) * mix(.80 - .25 * faro.w, 1.45, m), k.a);
        c = mix(c, g * s, vetro);
      }
    }
    float zs = (z - 1.9765) ; if (zs > 0. && zs < .238) c = c * .35 + schermo(vec2(x + ${(W / 2).toFixed(2)}, zs), 1., ${LED_W}.);
  } else {                                              // la parete di squadra: laccato nero, logo retroilluminato
    float bordo = larga * ${(W / 2).toFixed(2)} - abs(x), a, h; vec2 qm = vec2(bordo > .027 && z < 1.9765 && z > 0. ? .5 : min(bordo, z < 1.9765 && z > 0. ? .020 : .46) / ${W}, q.y);       // al bordo e' il montante dell'armadietto accanto
    vec3 lb = fisso(qm); float Ft = pow(texture(B, qm).b, 2.) * 16.;
    if (z > .022 && z < 1.9765 && bordo > .027) {
      vec3 base = vec3(.0065, .0068, .0078) * (1. + 1.6 * smoothstep(1.3, 1.95, z)) + vec3(.0045) * exp(-pow((x + z * .35 - .55) * 3.2, 2.));
      base *= 1. - .75 * smoothstep(.006, .0, abs(bordo - .03));
      vec2 l = vec2(x, z - 1.10) / (1.62 * logoK * .82) + .5; vec3 lg = vec3(0.); a = 0.; h = 0.;
      if (all(greaterThan(l, vec2(0.))) && all(lessThan(l, vec2(1.)))) { vec2 v = vec2(l.x, 1. - l.y); lg = marchio(v, quale(1.33 * logoK), a);
        }
      vec2 g = vec2(x, z - 1.10) / (1.62 * logoK * .82) / 1.6 + .5; if (all(greaterThan(g, vec2(0.))) && all(lessThan(g, vec2(1.)))) h = texture(alone, vec2(g.x, 1. - g.y)).r;
      c = base * on + (mix(vec3(1.), lu, .84) * h * .55 * on + lu * (.05 * exp(-z * 5.) + .02 * exp(-pow(length(vec2(x, z - 1.1)) * 1.4, 2.))) * on) * (1. - a);
      if (bianca > .5) c = (vec3(.62, .63, .65) + .16 * smoothstep(.2, 1.9, z)) * (1. - .45 * h) * (1. - .7 * smoothstep(.006, .0, abs(bordo - .03))) * on;      // laccato bianco: dietro il logo un'ombra, non un alone
      c = mix(c, lg * (.78 * on + .015), a);
      c += lu * 3.2 * on * (1. - bianca) * smoothstep(.0045, .0015, abs(bordo - .033)) * step(.05, z) * step(z, 1.94);
    } else { c = lb * mix(on, 1., .012); c += Ft * lu * on; float zs = z - 1.9765; if (zs > 0. && zs < .238) c = c * .35 + schermo(vec2(x + larga * ${(W / 2).toFixed(2)}, zs), 1., larga * ${LED_W}.); }
  }
  c *= z > 2.235 ? mix(.16, 1.1, exp(-(z - 2.235) * 13.)) : 1.;                                    // la gola luminosa si spegne salendo
  /* la curva lavora sul canale piu' alto e tiene la tinta: canale per canale il bordeaux diventava rosso e le sue luci fucsia */
  float m = max(max(c.r, c.g), max(c.b, 1e-5)), y = m * (2.51 * m + .03) / (m * (2.43 * m + .59) + .14); c = mix(c / m * y, vec3(y), .55 * smoothstep(1.5, 12., m));
  esce = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

/* ---------- le scritte ---------- */
/* Le stesse cifre a blocco di uniform-svg.js (griglia 100x200), piu' la D delle difese. */
const T = 36, CIFRE = { 0: [100, 'M18 18H82V182H18Z'], 1: [76, 'M54 0V200M54 22L14 62'], 2: [100, 'M18 56V18H82V100H18V182H82'], 3: [100, 'M18 18H82V182H18M36 100H82'], 4: [100, 'M18 0V112H82M82 0V200'], 5: [100, 'M82 18H18V100H82V182H18'], 6: [100, 'M82 18H18V182H82V100H18'], 7: [100, 'M18 18H82V60L48 200'], 8: [100, 'M18 18H82V182H18ZM18 100H82'], 9: [100, 'M82 100H18V18H82V182H18'], D: [100, 'M18 18H60L82 42V158L60 182H18Z'] };
const cifre = (n) => { const c = [...String(n)].filter(x => CIFRE[x]); let x = 0; const v = c.map(k => { const r = [x, CIFRE[k][1]]; x += CIFRE[k][0] + 14; return r; }); return { v, w: x - 14 }; };
export const tela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** Come sulle maglie vere: McCAFFREY, con la c piccola. */
const maiuscolo = (s) => s.toUpperCase().replace(/\bMC(?=[A-Z])/g, 'Mc');
export const FONT = "'Inter Tight', 'Arial Narrow', sans-serif";

/* Il numero a blocco delle maglie NFL: angoli smussati e grazie squadrate, sagome piene su una griglia alta 200. */
const BLOCCO = {
    0: [112, 'M26 0H86L112 26V174L86 200H26L0 174V26ZM46 36L36 46V154L46 164H66L76 154V46L66 36Z'], 1: [92, 'M28 0H64V166H92V200H0V166H28V54H0V24Z'],
    2: [112, 'M26 0H86L112 26V88L86 114H46L36 124V164H78V144H112V200H0V106L26 80H66L76 70V46L66 36H46L36 46V64H0V26Z'], 3: [112, 'M26 0H86L112 26V82L96 99L112 116V174L86 200H26L0 174V136H36V154L46 164H66L76 154V126L66 117H40V81H66L76 72V46L66 36H46L36 46V64H0V26Z'],
    4: [118, 'M58 0H100V120H118V156H100V200H63V156H0V120ZM63 58L36 120H63Z'], 5: [112, 'M0 0H112V56H78V36H36V78H86L112 104V174L86 200H26L0 174V136H36V154L46 164H66L76 154V124L66 114H0Z'],
    6: [112, 'M26 0H86L112 26V64H76V46L66 36H46L36 46V80H86L112 106V174L86 200H26L0 174V26ZM36 116V154L46 164H66L76 154V126L66 116Z'], 7: [112, 'M0 0H112V42L68 200H28L72 38H36V60H0Z'],
    8: [112, 'M26 0H86L112 26V82L96 99L112 116V174L86 200H26L0 174V116L16 99L0 82V26ZM46 34L36 44V74L46 83H66L76 74V44L66 34ZM46 116L36 125V156L46 166H66L76 156V125L66 116Z'],
    9: [112, 'M86 200H26L0 174V136H36V154L46 164H66L76 154V120H26L0 94V26L26 0H86L112 26V174ZM76 84V46L66 36H46L36 46V74L46 84Z'], D: [112, 'M0 0H80L112 32V168L80 200H0ZM36 36V164H64L76 152V48L64 36Z'],
};
/* Le lettere del nome, anch'esse a blocco: tratti spessi 28 su una griglia alta 140, gli angoli li smussa `lineJoin: bevel`. */
const LETTERE = {
    A: [80, 'M12 140L34 14H46L68 140M22 98H58'], B: [80, 'M14 14H52L66 28V56L54 68L66 80V112L52 126H14ZM14 68H54'], C: [80, 'M66 48V28L52 14H28L14 28V112L28 126H52L66 112V92'], D: [80, 'M14 14H50L66 30V110L50 126H14Z'], E: [70, 'M70 14H14V126H70M14 69H60'], F: [70, 'M70 14H14V140M14 70H60'],
    G: [80, 'M66 46V28L52 14H28L14 28V112L28 126H66V74H42'], H: [80, 'M14 0V140M66 0V140M14 70H66'], I: [28, 'M14 0V140'], J: [76, 'M62 0V112L48 126H28L14 112V90'], K: [80, 'M14 0V140M66 0L24 74L68 140'], L: [68, 'M14 0V126H68'], M: [96, 'M14 140V10L48 92L82 10V140'], N: [84, 'M14 140V8L70 132V0'],
    O: [80, 'M28 14H52L66 28V112L52 126H28L14 112V28Z'], P: [80, 'M14 140V14H52L66 28V66L52 80H14'], Q: [82, 'M28 14H52L66 28V112L52 126H28L14 112V28ZM42 94L72 138'], R: [82, 'M14 140V14H52L66 28V62L52 76H14M42 76L68 140'], S: [80, 'M66 46V28L52 14H28L14 28V54L28 69H52L66 84V112L52 126H28L14 112V94'], T: [76, 'M0 14H76M38 14V140'],
    U: [80, 'M14 0V112L28 126H52L66 112V0'], V: [80, 'M12 0L40 130L68 0'], W: [104, 'M12 0L30 128L52 34L74 128L92 0'], X: [80, 'M12 0L68 140M68 0L12 140'], Y: [80, 'M12 0L40 68L68 0M40 62V140'], Z: [76, 'M4 14H62L14 126H74'], '.': [28, 'M0 126H28'], "'": [28, 'M14 0V38'], '-': [40, 'M0 72H40'], ' ': [34, ''],
    c: [60, 'M46 84V74L36 64H24L14 74V116L24 126H36L46 116V106'],
};
/** Nome e numero sulla schiena: numero pieno, bordo stretto e bordo largo, come pezze cucite una sull'altra. */
function stampaSchiena(p, j) {
    const m = SCR.px / (SCR.x * 2), H = Math.round(m * (SCR.y0 - SCR.y1)), t = tela(SCR.px, H), g = t.getContext('2d');
    /* il nome sta sullo sprone, su una targhetta dello stesso tessuto cucita tutto intorno */
    const l = [...maiuscolo(p.cognome).normalize('NFD')].filter(x => LETTERE[x]), GAP = 15, lw = l.reduce((a, x) => a + LETTERE[x][0] + GAP, -GAP), alto = .062 * m / 140, sx = Math.min(alto * 1.06, .305 * m / lw), nx = SCR.px / 2, ny = .016 * m;
    const tw = lw * sx / 2 + .012 * m, th = .080 * m, zig = new Path2D(); let k0 = 0;
    for (const [ax, ay, bx, by] of [[-tw, 0, tw, 0], [tw, 0, tw, th], [tw, th, -tw, th], [-tw, th, -tw, 0]]) { const d = Math.hypot(bx - ax, by - ay), q = Math.round(d / 5), ux = (bx - ax) / d, uy = (by - ay) / d; for (let i = 0; i <= q; i++) { const s = (k0++ % 2 ? 1 : -1) * 2.6, a = d * i / q, X = nx + ax + ux * a - uy * s, Y = ny - .009 * m + ay + uy * a + ux * s; if (k0 === 1) zig.moveTo(X, Y); else zig.lineTo(X, Y); } }
    g.fillStyle = `rgba(0,0,0,${j.chiara ? .03 : .10})`; g.fillRect(nx - tw, ny - .009 * m, tw * 2, th); g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 1.7; g.stroke(zig);
    g.save(); g.translate(nx - lw * sx / 2, ny); g.scale(sx, alto); g.lineJoin = 'bevel'; g.lineWidth = 28; g.strokeStyle = j.num; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5;
    const scrivi = () => { g.save(); for (const x of l) { g.stroke(new Path2D(LETTERE[x][1])); g.translate(LETTERE[x][0] + GAP, 0); } g.restore(); };
    if (j.orloNome) { g.lineWidth = 41; g.lineCap = 'square'; g.strokeStyle = j.orloNome; scrivi(); g.shadowColor = 'transparent'; g.lineCap = 'butt'; g.lineWidth = 28; g.strokeStyle = j.num; }
    scrivi(); g.restore();
    const c = [...String(p.numero ?? '')].filter(x => BLOCCO[x]); if (!c.length) return t;
    const ARIA = 26, w = c.reduce((a, x) => a + BLOCCO[x][0], ARIA * (c.length - 1)), k = .275 * m / 200, d = new Path2D(); let x = -w / 2;
    for (const n of c) { d.addPath(new Path2D(BLOCCO[n][1]), new DOMMatrix([1, 0, 0, 1, x, 0])); x += BLOCCO[n][0] + ARIA; }
    g.translate(SCR.px / 2, .117 * m); g.scale(k, k); g.lineJoin = 'miter'; g.miterLimit = 4;
    const [dentro, fuori] = j.bordi;
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2.5; g.strokeStyle = fuori; g.lineWidth = 19; g.stroke(d); g.restore();
    g.strokeStyle = dentro; g.lineWidth = 10; g.stroke(d); g.fillStyle = j.num; g.fill(d, 'evenodd');
    /* il punto fitto del ricamo sul bordo */
    g.setLineDash([1.4, 1.6]); g.strokeStyle = 'rgba(0,0,0,.20)'; g.lineWidth = 4; g.stroke(d); g.lineWidth = 19; g.strokeStyle = 'rgba(0,0,0,.10)'; g.stroke(d); g.setLineDash([]);
    return t;
}
/** Il LED: sopra (pagina 0) nome e numero, sotto (pagina 1) la stagione. */
export function disegnaLed(p, tinta) {
    const t = tela(LED_W, LED_H * 2), g = t.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, t.width, t.height); g.textBaseline = 'alphabetic';
    const testo = (s, x, y, corpo, c, max, peso = 800) => { g.font = `${peso} ${corpo}px ${FONT}`; g.fillStyle = c; const w = g.measureText(s).width, k = Math.min(1, max / w); g.save(); g.translate(x, y); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); return w * k; };
    for (const pagina of [0, 1]) {
        const y = (1 - pagina) * LED_H; let x = 7;       // la pagina 0 sta nella meta' bassa della tela (v = 0 in basso)
        if (!pagina) {
            const { v, w } = cifre(p.numero ?? ''); if (v.length) { const k = 23 / 200; g.save(); g.translate(x, y + 5); g.scale(k, k); g.strokeStyle = tinta; g.lineWidth = 40; v.forEach(([a, d]) => { g.save(); g.translate(a, 0); g.stroke(new Path2D(d)); g.restore(); }); g.restore(); x += w * k + 7; }
            testo(maiuscolo(p.cognome), x, y + 18, 17, '#fff', LED_W - x - 5);
            testo(p.sotto || (p.pos === 'DEF' ? 'DEFENSE' : `${p.pos}  ${p.nfl}`), x, y + 28, 9, '#9aa0a8', LED_W - x - 5, 700);
        } else {
            const w = testo((p.punti || 0).toFixed(1), x, y + 26, 28, '#fff', 66);
            testo('POINTS', x + w + 7, y + 14, 10, tinta, LED_W - x - w - 12, 700); testo(`${(p.media || 0).toFixed(1)} / GAME`, x + w + 7, y + 26, 10, '#9aa0a8', LED_W - x - w - 12, 700);
        }
    }
    return t;
}
function ledSquadra(s, tinta) {
    const t = tela(LED_W * PANN, LED_H * 2), g = t.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, t.width, t.height); g.textAlign = 'center';
    for (const y of [0, LED_H]) { g.font = `900 24px ${FONT}`; g.fillStyle = '#fff'; const w = g.measureText(s.nome.toUpperCase()).width; g.save(); g.translate(t.width / 2, y + 25); g.scale(Math.min(1, (t.width - 40) / w), 1); g.fillText(s.nome.toUpperCase(), 0, 0); g.restore(); g.fillStyle = tinta; g.fillRect(0, y, 6, LED_H); g.fillRect(t.width - 6, y, 6, LED_H); }
    return t;
}
export async function immagine(url) {
    const r = await fetch(url); if (!r.ok) throw new Error(url);
    return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
export async function disegnoLogo(k, url = `Team%20Logo/team_${k}.svg`) {
    const i = new Image(); i.src = url; await i.decode(); const t = tela(1024, 1024); t.getContext('2d').drawImage(i, 0, 0, 1024, 1024); return t;
}

/**
 * Il casco del sito (casco-svg.js), girato finche' poggia da solo su griglia e mentoniera. Il logo si disegna a
 * parte fra i due strati: un'immagine dentro uno SVG caricato come immagine non si vede.
 */
export async function disegnoCasco(h, k, logo) {
    const t = tela(1024, Math.round(1024 * CASCO.u / CASCO.w)), g = t.getContext('2d'), z = 1024 / CASCO.w;
    const s = cascoSVG({ shell: h.shell, mask: h.mask, logo: 'x' }, 'lk', 'sinistra').replace('rotate(10 280 212)', `rotate(${POSA} 280 212)`).replace(/<svg [^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${t.width}" height="${t.height}" viewBox="${CASCO.x} ${CASCO.y} ${CASCO.w} ${CASCO.u}">`);
    const [sotto, sopra] = s.split(/<image [^>]*>/), testa = sotto.slice(0, sotto.indexOf('stroke-linejoin="round">') + 24), L = 192 * (TEAM_LOGO_SCALE[k] || 1);
    const strato = async (x) => { const i = new Image(); i.src = `data:image/svg+xml,${encodeURIComponent(x)}`; await i.decode(); g.drawImage(i, 0, 0); };
    await strato(`${sotto}</g></svg>`);
    g.save(); g.scale(z, z); g.translate(-CASCO.x, -CASCO.y); g.translate(280, 212); g.rotate(POSA * Math.PI / 180); g.translate(278 - 280, 108 - 212); g.rotate(-24 * Math.PI / 180); g.imageSmoothingQuality = 'high';
    g.drawImage(logo, -L / 2, -L / 2, L, L); g.restore();
    await strato(testa + sopra); return t;
}

/** Il logo come toppa ricamata: riempie sempre la stessa casella, bordo cucito nel colore chiaro della squadra, filo in rilievo. */
const CON_SCRITTE = new Set(['capi', 'lasers']);
function toppaDi(logo, orlo) {
    const N = 512, B = 13, d = logo.getContext('2d').getImageData(0, 0, 1024, 1024).data; let x0 = 1024, y0 = 1024, x1 = 0, y1 = 0;
    for (let y = 0; y < 1024; y += 2) for (let x = 0; x < 1024; x += 2) if (d[(y * 1024 + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = (N - 60) / Math.max(x1 - x0, y1 - y0), w = 1024 * k, X = N / 2 - (x0 + x1) / 2 * k, Y = N / 2 - (y0 + y1) / 2 * k;
    const sagoma = (colore) => { const t = tela(N, N), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(logo, X, Y, w, w); g.globalCompositeOperation = 'source-in'; g.fillStyle = colore; g.fillRect(0, 0, N, N); return t; };
    const largo = (s, r) => { const t = tela(N, N), g = t.getContext('2d'); for (let a = 0; a < 48; a++) g.drawImage(s, Math.cos(a * Math.PI / 24) * r, Math.sin(a * Math.PI / 24) * r); g.drawImage(s, 0, 0); return t; };
    const fili = (t, passo, forza) => { const g = t.getContext('2d'); g.globalCompositeOperation = 'source-atop'; g.lineWidth = passo * .4; for (const [c, o] of [['0,0,0', 0], ['255,255,255', passo / 2]]) { g.strokeStyle = `rgba(${c},${forza})`; g.beginPath(); for (let x = -N; x < N; x += passo) { g.moveTo(x + o, N); g.lineTo(x + o + N, 0); } g.stroke(); } return t; };
    const orlato = fili(largo(sagoma(orlo), B), 5, .16), dentro = tela(N, N), h = dentro.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(logo, X, Y, w, w); fili(dentro, 4, .07);
    const t = tela(N, N), g = t.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.drawImage(orlato, 0, 0);
    g.shadowBlur = 3; g.shadowOffsetY = 1; g.drawImage(dentro, 0, 0); return t;
}

/** L'alone dietro il logo: la sua sagoma sfumata due volte (stretta e larga). Fatto a mano: Safari non ha `filter` sul canvas. */
export function aloneDi(d) {
    const N = 160, t = tela(N, N), g = t.getContext('2d'), m = N * (1 - 1 / 1.6) / 2; g.imageSmoothingQuality = 'high'; g.drawImage(d, m, m, N / 1.6, N / 1.6);
    const im = g.getImageData(0, 0, N, N), a = new Float32Array(N * N); for (let i = 0; i < a.length; i++) a[i] = im.data[i * 4 + 3] / 255;
    const sfuma = (s, r) => { let v = s; for (let giro = 0; giro < 3; giro++) for (const [p, q] of [[1, N], [N, 1]]) { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) { let som = 0; const k = (x) => x < 0 || x >= N ? 0 : v[y * q + x * p]; for (let x = -r; x < r; x++) som += k(x); for (let x = 0; x < N; x++) { som += k(x + r); o[y * q + x * p] = som / (2 * r + 1); som -= k(x - r); } } v = o; } return v; };
    const b = sfuma(a, 2), c = sfuma(a, 8); for (let i = 0; i < a.length; i++) { const v = Math.min(255, (b[i] * .55 + c[i] * .45) * 255); im.data.set([v, v, v, 255], i * 4); }
    g.putImageData(im, 0, 0); return t;
}

/**
 * @param {HTMLElement} box
 * @param {{key:string, nome:string, giocatori:{nome,cognome,numero,pos,nfl,media,partite}[]}[]} squadre
 * `vetrina`: la parete col logo e i primi armadietti, fermi, senza comandi.
 * @param {{tocco:(p:object)=>void, squadra:(key:string)=>void}} avvisi
 */
export async function montaSpogliatoio(box, squadre, { tocco = () => {}, squadra = () => {}, vetrina = false } = {}) {
    const cv = document.createElement('canvas'); cv.className = 'lk-tela'; if (vetrina) cv.setAttribute('aria-hidden', 'true'); else { cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', 'Locker room. Left and right arrows to move, Enter to open the player.'); }
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) throw new Error('WebGL2');
    const pr = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const U = {}; for (let i = 0; i < gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(pr, i).name; U[n] = gl.getUniformLocation(pr, n); }
    ['A', 'B', 'C', 'stampa', 'logo', 'led', 'alone', 'casco', 'toppa', 'fili'].forEach((n, i) => gl.uniform1i(U[n], i));
    const tex = (src, { mip = false, vicino = false, pre = false } = {}) => {
        const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, vicino ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : vicino ? gl.NEAREST : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return x;
    };
    await Promise.all([document.fonts?.load(`800 20px 'Inter Tight'`), document.fonts?.load(`900 20px 'Inter Tight'`)]).catch(() => {});
    const strati = await Promise.all([1, 2].map(async v => { const [a, b, c] = await Promise.all(['luce', 'strati', 'mappa'].map(n => immagine(`images/locker/${n}-${v}.webp?v=4`))); return [tex(a, { mip: true }), tex(b), tex(c)]; }));
    const S = {}; await Promise.all(squadre.map(async s => { const p = TEAM_PALETTE[s.key]; S[s.key] = { kit: {}, lu: luce(p.bright), tinta: neon(luce(p.bright)), logoK: TEAM_LOGO_SCALE[s.key] || 1, logo: null }; const d = await disegnoLogo(s.key); S[s.key].logo = tex(d, { mip: true, pre: true }); S[s.key].alone = tex(aloneDi(d)); S[s.key].fili = tex(await immagine(`images/filigrana/${s.key}.webp`), { mip: true });
        const D = divise(s.key), casa = tex(await disegnoCasco({ ...UNIFORMS[s.key][0].helmet }, s.key, d), { mip: true, pre: true });
        for (const id of ['home', 'away', 'alt']) { const v = D[id], u = UNIFORMS[s.key].find(x => x.id === id).jersey; S[s.key].kit[id] = { j: { num: u.num, bordi: v.bordi, chiara: id === 'away', orloNome: v.orloNome }, fa: vera(v.fasce[0]), fb: vera(v.fasce[1]), mag: vera(u.body), col: vera(u.collar), toppa: tex(toppaDi(d, v.bordi[1]), { mip: true, pre: true }), casco: v.casco ? tex(await disegnoCasco(v.casco, s.key, d), { mip: true, pre: true }) : casa }; } }));

    /* la fila, in armadietti: per ogni squadra la parete col logo e poi i suoi; poi si ricomincia */
    const fila = []; let X = 0; const inizio = {};
    squadre.forEach(s => { inizio[s.key] = X + PANN / 2; fila.push({ x: X, w: PANN, s, on: 0, fuoco: .5, pag: 0 }); X += PANN; s.giocatori.forEach((p, i) => { fila.push({ x: X, w: 1, s, p, v: i % 2, on: 0, fuoco: .5, pag: 0 }); X += 1; }); });
    const giro = X, mod = (v) => ((v % giro) + giro) % giro;
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

    box.replaceChildren(cv);
    let cx = 0, meta = null, vel = 0, raf = 0, prima = 0, vivo = true, visibile = true, sopra = -1, presa = null, attuale = '', nate = 0, scelto = -1, divisa = 'home', cambio = false;
    const vista = () => { const h = cv.clientHeight || 1, L = h * W / (Z1 - Z0); return { L, n: cv.clientWidth / L }; };       // px per armadietto, armadietti a schermo
    const alCentro = (e) => { let d = mod(e.x + e.w / 2 - cx); return d > giro / 2 ? d - giro : d; };                       // distanza dal centro, per la via piu' corta
    const muovi = () => { if (!raf && vivo && visibile) { prima = 0; raf = requestAnimationFrame(passo); } };
    const verso = (a, b, k, dt) => Math.abs(b - a) < .002 ? b : a + (b - a) * (1 - Math.exp(-dt * k));

    function passo(ora) {
        raf = 0; if (!vivo) return; const dt = Math.min(.05, prima ? (ora - prima) / 1000 : .016); prima = ora; let ancora = false;
        if (presa) ancora = false;
        else if (meta != null) { const d = meta - cx; cx += d * (1 - Math.exp(-dt * 6.5)); if (Math.abs(d) < .0015) { cx = meta; meta = null; } else ancora = true; }
        else if (Math.abs(vel) > .02) { cx += vel * dt; vel *= Math.exp(-dt * 2.6); ancora = true; } else vel = 0;
        const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const { L, n } = vista(); if (vetrina) cx = n / 2; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(U.pxm, L * dpr / W);
        let mini = 9, vicina = null; const inVista = fila.map(e => ({ e, d: alCentro(e) })).filter(o => Math.abs(o.d) < n / 2 + o.e.w / 2).sort((a, b) => a.d - b.d);
        for (const o of inVista) if (Math.abs(o.d) < mini) { mini = Math.abs(o.d); vicina = o.e; }
        if (vicina && vicina.s.key !== attuale) { attuale = vicina.s.key; squadra(attuale); }
        /* cambio di divisa: gli armadietti a schermo si spengono uno dopo l'altro e si riaccendono con l'altra maglia */
        if (cambio) { cambio = false; const v = inVista.filter(o => o.e.p); fila.forEach(e => { e.cambia = 0; }); v.forEach((o, i) => { o.e.cambia = ora + (calmo ? 0 : 70 * i); }); }
        inVista.forEach(({ e, d }, i) => {
            if (e.p && e.kit !== divisa) { if (e.cambia && ora < e.cambia) ancora = true; else { if (e.t1) { gl.deleteTexture(e.t1); e.t1 = null; } if (e.kit && e.cambia) e.riacceso = ora; e.kit = divisa; } }
            const c = S[e.s.key], k_ = c.kit[e.kit || divisa]; e.nasce ??= ora + (nate < inVista.length && !calmo ? 350 + 130 * nate++ : 0);
            const eta = (ora - e.nasce) / 1000, durata = .85;
            /* l'accensione: due guizzi e poi piena, come i neon; il LED si riempie dal basso */
            const on = calmo ? 1 : eta <= 0 ? 0 : eta > durata ? 1 : (eta < .07 ? .7 : eta < .14 ? .08 : eta < .22 ? .85 : eta < .30 ? .25 : .45 + .55 * Math.min(1, (eta - .3) / .5)), boot = calmo ? 1 : Math.max(0, Math.min(1, (eta - .15) / .6));
            const eta2 = e.riacceso && !calmo ? (ora - e.riacceso) / 1000 : 9, on2 = eta2 > .75 ? 1 : eta2 < .16 ? 0 : eta2 < .22 ? .7 : eta2 < .28 ? .1 : .4 + .6 * Math.min(1, (eta2 - .28) / .45);
            if (eta < durata || eta2 < .75) ancora = true;
            const io = fila.indexOf(e), qui = sopra >= 0 ? io === sopra : scelto >= 0 ? io === scelto : false, f = sopra < 0 && scelto < 0 ? .78 : qui ? 1 : .30;
            const nf = verso(e.fuoco, f, 9, dt), np = verso(e.pag, qui && e.p ? 1 : 0, 9, dt); if (nf !== e.fuoco || np !== e.pag) ancora = true; e.fuoco = nf; e.pag = np;
            if (e.p) { e.t1 ||= tex(stampaSchiena(e.p, k_.j), { mip: true, pre: true }); }
            e.t2 ||= tex(e.p ? disegnaLed(e.p, c.tinta) : ledSquadra(e.s, c.tinta), { mip: true });
            const x0 = .5 + (d - e.w / 2) / n, x1 = .5 + (d + e.w / 2) / n, r = strati[e.v || 0];
            [r[0], r[1], r[2], e.t1 || null, c.logo, e.t2, c.alone, k_.casco, k_.toppa, c.fili].forEach((x, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); });
            gl.uniform2f(U.dove, Math.round(x0 * w) / w, Math.round(x1 * w) / w); gl.uniform1f(U.tipo, e.p ? 0 : 1); gl.uniform1f(U.on, on * on2); gl.uniform1f(U.boot, boot); gl.uniform1f(U.fuoco, e.fuoco); gl.uniform1f(U.pag, e.pag); gl.uniform1f(U.lucido, -d * .075 + .03); gl.uniform1f(U.logoK, c.logoK); gl.uniform1f(U.gira, CON_SCRITTE.has(e.s.key) ? 1 : -1); gl.uniform1f(U.larga, e.w);
            for (const k of ['mag', 'col', 'fa', 'fb']) gl.uniform3fv(U[k], k_[k]); gl.uniform3fv(U.lu, c.lu);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
        /* le scritte di chi e' lontano si buttano: ne bastano una ventina */
        for (const e of fila) if (Math.abs(alCentro(e)) > n / 2 + 9) for (const k of ['t1', 't2']) if (e[k]) { gl.deleteTexture(e[k]); e[k] = null; }
        if (ancora && visibile) raf = requestAnimationFrame(passo);
    }
    const chi = (e) => { const r = cv.getBoundingClientRect(), u = cx + ((e.clientX - r.left) / r.width - .5) * vista().n, v = mod(u); return fila.findIndex(f => v >= f.x && v < f.x + f.w); };
    const vai = (v) => { let d = mod(v - cx); if (d > giro / 2) d -= giro; vel = 0; meta = cx + d; if (calmo) { cx = meta; meta = null; } muovi(); };
    /** Fila di `quanti` armadietti piu' in la', fermandosi con un armadietto intero sul bordo. */
    const scorri = (quanti) => { scelto = -1; vel = 0; meta = (meta ?? cx) + quanti; muovi(); };
    if (!vetrina) {
    cv.addEventListener('pointerdown', (e) => { if (e.button) return; presa = { x: e.clientX, y: e.clientY, cx, via: false, t: e.timeStamp, ux: e.clientX }; vel = 0; meta = null; scelto = -1; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
        if (!presa) { if (e.pointerType === 'mouse') { const i = chi(e), s = fila[i]?.p ? i : -1; cv.style.cursor = s >= 0 ? 'pointer' : 'grab'; if (s !== sopra) { sopra = s; muovi(); } } return; }
        if (!presa.via && Math.hypot(e.clientX - presa.x, e.clientY - presa.y) < 6) return;
        presa.via = true; sopra = -1; cv.style.cursor = 'grabbing'; const { L } = vista(); cx = presa.cx - (e.clientX - presa.x) / L;
        const dt = (e.timeStamp - presa.t) / 1000; if (dt > 0) { vel = vel * .6 + .4 * (-(e.clientX - presa.ux) / L / dt); presa.t = e.timeStamp; presa.ux = e.clientX; } muovi();
    });
    const lascia = (e) => { if (!presa) return; const p = presa; presa = null; cv.style.cursor = 'grab'; if (!p.via) { vel = 0; if (e.type === 'pointerup') { const f = fila[chi(e)]; if (f?.p) tocco(f.p); } } else if (e.timeStamp - p.t > 90) vel = 0; vel = Math.max(-14, Math.min(14, vel)); muovi(); };
    cv.addEventListener('pointerup', lascia); cv.addEventListener('pointercancel', lascia); cv.addEventListener('pointerleave', () => { if (!presa && sopra >= 0) { sopra = -1; muovi(); } });
    /* la rotella scorre di lato solo col movimento orizzontale: quello verticale resta alla pagina */
    cv.addEventListener('wheel', (e) => { const d = e.shiftKey ? e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0; if (!d) return; e.preventDefault(); meta = null; vel = 0; cx += d / vista().L; muovi(); }, { passive: false });
    cv.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); let i = scelto; if (i < 0) i = fila.reduce((m, f, k) => Math.abs(alCentro(f)) < Math.abs(alCentro(fila[m])) ? k : m, 0); do i = (i + d + fila.length) % fila.length; while (!fila[i].p); scelto = i; sopra = -1; cv.setAttribute('aria-label', `${fila[i].p.nome}, ${fila[i].s.nome}`); vai(fila[i].x + .5); }
        else if (e.key === 'Enter' && scelto >= 0) tocco(fila[scelto].p);
    });
    cv.addEventListener('blur', () => { scelto = -1; muovi(); });
    }
    const ro = new ResizeObserver(muovi), io = new IntersectionObserver(([v]) => { visibile = v.isIntersecting; muovi(); }); ro.observe(cv); io.observe(cv);
    const allInizio = (k) => { const { n } = vista(); if (n < 3) return (inizio[k] ?? 0) + PANN / 2 + .5; return (inizio[k] ?? 0) + Math.max(0, n / 2 - PANN / 2 - .25); };      // la parete di squadra a sinistra, i suoi accanto
    cx = allInizio(squadre[0].key);
    /* sul telefono si parte dal logo e, accese le luci, si scivola sul primo armadietto */
    if (!vetrina && vista().n < 3 && !calmo) { const la = cx; cx = inizio[squadre[0].key]; const fermo = cx; setTimeout(() => { if (vivo && !presa && cx === fermo && meta == null) { meta = la; muovi(); } }, 1700); }
    muovi();
    return {
        vaiSquadra: (k) => { scelto = -1; vai(allInizio(k)); }, vaiGiocatore: (nome) => { const f = fila.find(e => e.p?.nome === nome); if (f) { scelto = fila.indexOf(f); vai(f.x + .5); } },
        divisa: (id) => { if (id === divisa) return; divisa = id; cambio = true; muovi(); },
        scorri: (d) => scorri(d * Math.max(1, Math.floor(vista().n) - 1)),
        smonta: () => { vivo = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
}
