/**
 * Le animazioni del Live: touchdown, field goal, palla persa, il colpo dentro la zona (sack, intercetto, giocata lunga,
 * red zone) e il sorpasso. L'idea e' una sola: la giocata parte dalla zona del giocatore — la lama, il pezzo di campo
 * dipinto, il cerchio — che si apre, si prende la scena e poi si richiude al suo posto. Tutto WAAPI, solo
 * transform/opacity/clip-path. Quando partono lo decide sections/live.js (`eventiDi`).
 *
 * `d`: { l, k, nome, foto, piccola, logo, squadra, fil, ...TEAM_PALETTE, parola, righe, corta, punti, riga, yd, rosso,
 * botta, breve }. `breve` accorcia il touchdown: e' la replica di "While you were away".
 */
import { montaLivello, festaAttorno, razziDaiLati } from './live-fx.js?v=38';
import { esc } from './live-scena.js?v=3';

/* I fuochi sono quelli del Live di oggi, coi loro colori vivaci. */
const FUOCHI = ['#f5c518', '#ff7a45', '#4cc2ff', '#7ee787', '#ff5c8a', '#ffffff'];
const FERMO = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FUORI = 'cubic-bezier(.16,1,.3,1)', DENTRO = 'cubic-bezier(.7,0,.2,1)';
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const px = (P) => `polygon(${P.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

const CSS = `
.fx { position: absolute; z-index: 60; overflow: hidden; pointer-events: none; color: #fff; font-family: var(--font-display); font-variant-numeric: tabular-nums; contain: strict; }
.fx * { box-sizing: border-box; }
.fx-bg { position: absolute; inset: 0; background: linear-gradient(120deg, color-mix(in srgb, var(--i) 86%, #fff 6%), var(--i) 42%, color-mix(in srgb, var(--i) 42%, #000)); }
.fx-bg::after { content: ""; position: absolute; inset: 0; background: url(images/playoff/luce-h.webp) center / 118% 118%; mix-blend-mode: soft-light; opacity: .8; }
.fx.is-su .fx-bg::after { background-image: url(images/playoff/luce-v.webp); }
.fx-lama { position: absolute; top: -10%; bottom: -10%; width: 34%; left: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent); transform: translateX(-140%) skewX(-14deg); }
.fx-bianco { position: absolute; inset: 0; background: #fff; }
.fx-w { position: absolute; left: 0; right: 0; display: grid; justify-items: center; font-weight: 900; line-height: .84; letter-spacing: -.028em; text-transform: uppercase; white-space: nowrap; }
.fx-w > span { display: block; padding: .04em .07em .04em .02em; overflow: hidden; } .fx-w i { display: inline-block; font-style: normal; }
.fx-w.linea { color: transparent; -webkit-text-stroke: 2.5px rgba(255,255,255,.9); }
.fx-foto { position: absolute; left: 50%; bottom: 0; height: 80%; width: 100%; margin-left: -50%; object-fit: contain; object-position: 50% 100%; transform-origin: 50% 100%; }
.fx-foto.is-logo { height: 58%; bottom: 14%; }
.is-su .fx-foto:not(.is-logo) { -webkit-mask: linear-gradient(#000 72%, transparent 98%); mask: linear-gradient(#000 72%, transparent 98%); }
.fx-velo { position: absolute; inset: auto 0 0; height: 46%; background: linear-gradient(transparent, rgba(0,0,0,.78) 88%); }
.fx-chi { position: absolute; left: 4%; bottom: 6%; display: grid; gap: 8px; text-shadow: 0 2px 12px rgba(0,0,0,.5); } .fx-chi b { font-size: clamp(1.7rem, 4vw, 3.2rem); font-weight: 900; line-height: .95; letter-spacing: -.035em; } .fx-chi span { font: 650 clamp(.92rem, 1.5vw, 1.2rem)/1.3 var(--font-body); }
.fx-p { position: absolute; right: 4%; bottom: 5%; font-weight: 900; font-size: clamp(4rem, 10.5vw, 9rem); line-height: .8; letter-spacing: -.06em; transform-origin: 80% 70%; text-shadow: 0 6px 30px rgba(0,0,0,.45); }
.fx-c { position: absolute; top: 0; width: 7px; height: 26px; }
/* il calcio */
.fx--calcio { contain: layout style; } .fx-fascia { position: absolute; left: 0; right: 0; top: 24%; height: 48%; overflow: hidden; background: linear-gradient(100deg, color-mix(in srgb, var(--i) 60%, #000), var(--i) 60%, color-mix(in srgb, var(--i) 80%, #fff 14%)); }
.fx-fascia .n { position: absolute; left: 7%; top: 50%; display: grid; gap: .5rem; transform: translateY(-50%); } .fx-fascia .n b { display: flex; align-items: baseline; font-weight: 900; font-size: var(--fn); line-height: .78; letter-spacing: -.06em; } .fx-fascia .n b em { font-style: normal; font-size: .3em; letter-spacing: -.02em; margin-left: .18em; } .fx-fascia .n span { font: 700 clamp(.95rem, 1.6vw, 1.25rem)/1.2 var(--font-body); }
.fx-fascia svg { position: absolute; right: 14%; top: 0; height: 100%; width: 40%; overflow: visible; } .is-su .fx-fascia svg { right: 1%; height: 72%; width: 46%; } .is-su .fx-fascia .fx-p { bottom: 8%; font-size: 3.6rem; } .is-su .fx-chi span { max-width: 48vw; } .is-su .fx-chi b { max-width: 48vw; font-size: 1.75rem; text-wrap: balance; } .is-su .fx-p { font-size: clamp(4rem, 15vw, 8rem); } .fx-fascia svg path { fill: none; stroke: #ffd23c; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 0; }
.fx-fascia svg.fx-palla { position: absolute; left: 0; right: auto; top: 0; width: 64px; height: 40px; margin: -20px 0 0 -32px; } .fx-fascia .fx-p { right: 5%; bottom: 10%; font-size: clamp(3.4rem, 8vw, 7rem); }
/* la palla persa */
.fx--persa .fx-buio { position: absolute; inset: 0; background: #060607; } .fx--persa .fx-foto { filter: grayscale(1) brightness(.5) contrast(1.1); }
.fx-meta { position: absolute; inset: 0; } .fx-meta .fx-w { color: #fff; } .fx-taglio { position: absolute; left: -10%; width: 120%; height: 5px; background: #ff3b2f; box-shadow: 0 0 26px #ff3b2f; }
.fx--persa .fx-p { color: #ff5a4d; }
/* il colpo dentro la zona */
.fx--zona .fx-pan { position: absolute; inset: 0; background: #fff; color: var(--i); display: grid; place-content: center; justify-items: center; gap: 4px; text-align: center; } .fx--zona .fx-pan::before { content: ""; position: absolute; inset: 0 auto 0 100%; width: 14px; background: var(--c); }
.fx--zona b { font-weight: 900; line-height: 1; letter-spacing: -.055em; white-space: nowrap; display: block; } .fx--zona span { font: 750 .92rem/1.2 var(--font-body); color: #15161a; white-space: nowrap; } .fx--zona.is-rosso .fx-pan { background: #d3200f; color: #fff; } .fx--zona.is-rosso span { color: #fff; }
/* il sorpasso */
.fx--testa .fx-w { top: 50%; transform: translateY(-50%); } .fx--testa .fx-fil { position: absolute; inset: -40% 0; background: #fff; opacity: .16; -webkit-mask: var(--m) center / contain no-repeat; mask: var(--m) center / contain no-repeat; }
`;

export function creaFx({ bersaglio, palco, testa }) {
  if (!document.getElementById('fx-css')) document.head.insertAdjacentHTML('beforeend', `<style id="fx-css">${CSS}</style>`);
  let occupato = false, fine = null, giro = 0;

  /** Il livello, sopra un rettangolo della pagina. */
  function strato(r, cls, d, raggio = 0) {
    const e = document.createElement('div'); e.className = `fx ${cls}${r.height > r.width ? ' is-su' : ''}`; e.setAttribute('aria-hidden', 'true');
    e.style.cssText = `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;border-radius:${raggio};--i:${d.identity};--c:${d.bright}`;
    document.body.append(e); return e;
  }
  /** Le parole a tutta larghezza; piu' righe se lo spazio e' in piedi. */
  function parola(righe, W, max, cls = '') {
    const w = document.createElement('div'); w.className = `fx-w ${cls}`; document.body.append(w);
    w.style.cssText = 'position:absolute;visibility:hidden;font-family:var(--font-display);font-size:100px';
    w.innerHTML = righe.map(r => `<span>${[...r].map(c => `<i>${c === ' ' ? '&nbsp;' : c}</i>`).join('')}</span>`).join('');
    const l = Math.max(...[...w.children].map(s => s.getBoundingClientRect().width)); w.remove(); w.style.cssText = '';
    w.style.fontSize = `${Math.min(max, W * .95 / l * 100)}px`; return w;
  }
  const lettere = (w, ritardo, passo = 26) => w.querySelectorAll('i').forEach((i, k) => i.animate([{ transform: 'translateY(112%) skewY(9deg)' }, { transform: 'none' }], { duration: 460, delay: ritardo + k * passo, easing: FUORI, fill: 'backwards' }));
  const scossa = (el, f = 1) => el.animate([[0, 0], [-9, 6], [8, -5], [-5, 3], [3, -2], [0, 0]].map(([x, y]) => ({ transform: `translate(${x * f}px,${y * f}px)` })), { duration: 340, easing: 'linear' });
  const conta = (el, a, ms, ritardo, segno) => { const t0 = performance.now() + ritardo, giro = (t) => { const q = Math.min(1, Math.max(0, (t - t0) / ms)); el.textContent = `${segno}${f1(a * (1 - (1 - q) ** 3))}`; if (q < 1 && el.isConnected) requestAnimationFrame(giro); }; el.textContent = `${segno}0.0`; requestAnimationFrame(giro); };
  const attesa = (ms) => new Promise(ok => { const t = setTimeout(ok, ms); fine = () => { clearTimeout(t); ok(); }; });
  /** Il palco che si vede adesso: se si sta leggendo piu' in basso non si copre niente. */
  function scena() { const { el, raggio } = palco(), r = el.getBoundingClientRect(), su = Math.max(document.querySelector('.navbar')?.getBoundingClientRect().bottom || 0, r.top), giu = Math.min(innerHeight, r.bottom); return giu - su < 260 ? null : { el, raggio: su > r.top || giu < r.bottom ? `${raggio} ${raggio} 0 0` : raggio, r: { left: r.left, top: su, width: r.width, height: giu - su } }; }
  const nel = (P, r) => P.map(([x, y]) => [x - r.left, y - r.top]);
  /* Cerchio, lama e palco con lo stesso numero di punti, o il ritaglio non si puo' animare. */
  const fitto = (P, tondo) => tondo ? Array.from({ length: 24 }, (_, i) => { const [a, , c] = P, g = (i / 24 * 2 - .75) * Math.PI, R = (c[0] - a[0]) / 2; return [a[0] + R + Math.cos(g) * R, a[1] + R + Math.sin(g) * R]; }) : P.flatMap((a, i) => { const b = P[(i + 1) % 4]; return [0, 1, 2, 3, 4, 5].map(k => [a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6]); });
  const foto = (d) => { const i = new Image(); i.className = `fx-foto${d.logo ? ' is-logo' : ''}`; i.alt = ''; i.src = d.piccola || d.foto; if (d.piccola && d.piccola !== d.foto) { const g = new Image(); g.src = d.foto; g.decode().then(() => { i.src = d.foto; }).catch(() => {}); } return i; };
  const pronta = (i) => Promise.race([i.decode().catch(() => {}), new Promise(ok => setTimeout(ok, 500))]);

  function strisce(e, r, d, n) { if (FERMO()) return; for (let k = 0; k < n; k++) { const c = document.createElement('i'); c.className = 'fx-c'; c.style.cssText = `left:${Math.random() * 100}%;background:${[d.bright, '#fff', '#fff', d.secondary][k % 4]};height:${14 + Math.random() * 20}px`; e.append(c);
    const g = Math.random() * 360, x = (Math.random() - .5) * 160; c.animate([{ transform: `translate(0,-60px) rotate(${g}deg)` }, { transform: `translate(${x}px,${r.height + 60}px) rotate(${g + 260}deg) rotateX(${900 + Math.random() * 600}deg)` }], { duration: 1500 + Math.random() * 1300, delay: 560 + Math.random() * 900, easing: 'cubic-bezier(.3,.2,.7,.9)', fill: 'both' }); } }

  /* ── Touchdown: la zona si apre su tutto il palco ── */
  async function touchdown(d) {
    const s = scena(), b = bersaglio(d); if (!s) return zona({ ...d, parola: d.corta || 'TD' });
    const f = foto(d); { const g = giro; await pronta(f); if (g !== giro) return; }
    const { r } = s, W = r.width, H = r.height, su = H > W * .8, e = strato(r, 'fx--td', d, s.raggio), da = fitto(nel(b.poli, r), b.tondo), DUR = d.breve ? 4200 : 6400;
    const righe = su ? d.righe : [d.parola], dietro = parola(righe, W, H * (su ? .3 : .46)), davanti = dietro.cloneNode(true); davanti.classList.add('linea');
    const alto = su ? '5%' : '9%'; dietro.style.top = davanti.style.top = alto;
    e.innerHTML = '<div class="fx-bg"></div><div class="fx-lama"></div>'; const velo = document.createElement('div'); velo.className = 'fx-velo';
    if (su) f.style.height = d.logo ? '34%' : '58%'; if (su) f.style.bottom = d.logo ? '17%' : '15%';
    e.append(dietro); const cielo = montaLivello(e, 'live-fx'); const q = su ? 1.35 : 1.75; cielo.style.cssText = `z-index:0;inset:0 auto auto 0;width:${100 / q}%;height:${100 / q}%;overflow:visible;transform:scale(${q});transform-origin:0 0`; cielo.insertAdjacentHTML('beforeend', `<i style="position:absolute;left:${50 / q}%;top:${(su ? 46 : 40) / q}%;width:1px;height:1px"></i>`); e.append(f, davanti, velo); e.insertAdjacentHTML('beforeend', `<div class="fx-chi"><b>${esc(d.nome)}</b><span>${esc(d.riga)}</span></div><div class="fx-p"></div><div class="fx-bianco"></div>`);
    if (FERMO()) { e.querySelector('.fx-bianco').remove(); e.querySelector('.fx-p').textContent = `+${f1(d.punti)}`; await attesa(2200); e.remove(); return; }
    const pieno = fitto([[0, 0], [W, 0], [W, H], [0, H]]), oltre = fitto([[W * .04, -4], [W + 4, -4], [W * .96, H + 4], [-4, H + 4]]);
    e.animate([{ clipPath: px(da), easing: 'cubic-bezier(.4,0,1,1)' }, { clipPath: px(da), offset: .2, easing: 'cubic-bezier(.6,0,.15,1)' }, { clipPath: px(oltre), offset: .92 }, { clipPath: px(pieno) }], { duration: 680, fill: 'both' });
    e.querySelector('.fx-bianco').animate([{ opacity: 1 }, { opacity: 1, offset: .22 }, { opacity: 0 }], { duration: 620, fill: 'both', easing: 'ease-out' });
    e.querySelector('.fx-lama').animate([{ transform: 'translateX(-140%) skewX(-14deg)' }, { transform: 'translateX(420%) skewX(-14deg)' }], { duration: 1500, delay: 500, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' });
    [dietro, davanti].forEach(w => { lettere(w, 330); w.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }], { duration: DUR, easing: 'linear', fill: 'both' }); });
    davanti.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: .75 }], { duration: 900, fill: 'both' });
    f.animate([{ transform: 'translateY(46%) scale(.86)', opacity: 0, easing: FUORI }, { transform: 'none', opacity: 1, offset: .13, easing: 'linear' }, { transform: 'scale(1.06)', opacity: 1 }], { duration: DUR - 200, delay: 260, fill: 'both' });
    e.querySelector('.fx-chi').animate([{ transform: 'translateX(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 860, easing: FUORI, fill: 'both' });
    const p = e.querySelector('.fx-p'); p.textContent = `+${f1(d.punti)}`; p.animate([{ transform: 'scale(3.4)', opacity: 0, easing: 'cubic-bezier(.6,0,1,.6)' }, { transform: 'scale(.93)', opacity: 1, offset: .68 }, { transform: 'none', opacity: 1 }], { duration: 440, delay: 1120, fill: 'both' });
    strisce(e, r, d, su ? 22 : 36); setTimeout(() => { if (!e.isConnected) return; razziDaiLati(cielo, FUOCHI, { dura: DUR - 2200, ogni: 420, tetto: H * .5 / q }); festaAttorno(cielo, cielo.firstElementChild, FUOCHI, { dura: DUR - 2100, ogni: su ? 260 : 380, razzi: 5, coriandoli: 1 }); }, 620); setTimeout(() => e.isConnected && scossa(s.el, .8), 700); setTimeout(() => e.isConnected && scossa(e, 1.2), 1420);
    await attesa(DUR - 520); await chiudi(e, pieno, bersaglio(d), r);
  }
  /** Si richiude sulla zona da cui era partita. */
  async function chiudi(e, pieno, b, r) { await e.animate([{ clipPath: px(pieno) }, { clipPath: px(fitto(nel(b.poli, r), b.tondo)) }], { duration: 520, easing: DENTRO, fill: 'both' }).finished.catch(() => {}); e.remove(); b.el.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 500, easing: 'ease-out' }); }

  /* ── Field goal: la palla fra i pali, in una fascia ── */
  async function calcio(d) {
    const s = scena(); if (!s) return zona({ ...d, parola: d.yd ? `${d.yd} yd` : 'FG' });
    const { r } = s, W = r.width, su = r.height > W * .8, e = strato(r, 'fx--calcio', d, s.raggio), DUR = 3300;
    e.innerHTML = `<div class="fx-fascia" style="--fn:${Math.min(W * .24, r.height * .3)}px;${su ? 'top:26%;height:38%' : ''}"><div class="n"><b>${d.yd ? `${d.yd}<em>yd</em>` : 'FG'}</b><span>${esc(d.nome)}, field goal</span></div><svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMax meet"><path pathLength="1" d="M150 330V205M80 205H220M80 205V20M220 205V20"/></svg><svg class="fx-palla" viewBox="0 0 64 40"><path d="M2 20C14 2 50 2 62 20C50 38 14 38 2 20Z" style="fill:#8a4a22;stroke:#fff;stroke-width:1.5;stroke-dasharray:none"/><path d="M22 20H42M27 16V24M32 16V24M37 16V24" style="stroke:#fff;stroke-width:2.4;stroke-dasharray:none"/></svg><div class="fx-p">+${f1(d.punti)}</div></div>`;
    const fa = e.firstElementChild, h = fa.getBoundingClientRect(), [n, pali, palla, p] = fa.children;
    if (FERMO()) { palla.remove(); await attesa(2000); e.remove(); return; }
    const A = 'polygon(0 0,0 0,-12% 100%,-12% 100%)', B = 'polygon(0 0,112% 0,100% 100%,-12% 100%)', C = 'polygon(112% 0,112% 0,100% 100%,100% 100%)';
    fa.animate([{ clipPath: A, easing: DENTRO }, { clipPath: B, offset: .12 }, { clipPath: B, offset: .89, easing: DENTRO }, { clipPath: C }], { duration: DUR, fill: 'both' });
    n.animate([{ transform: 'translate(-90px,-50%)', opacity: 0 }, { transform: 'translate(0,-50%)', opacity: 1 }], { duration: 520, delay: 240, easing: FUORI, fill: 'both' });
    pali.firstElementChild.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 620, delay: 260, easing: 'ease-out', fill: 'both' });
    const q = pali.getBoundingClientRect(), fx = q.left - h.left + q.width / 2, fy = h.height * .3, ix = W * .3, iy = h.height * 1.12, K = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, x = ix + (fx - ix) * t, y = iy + (fy - iy) * t - Math.sin(Math.PI * t) * h.height * .34; K.push({ transform: `translate(${x}px,${y}px) rotate(${t * 1080 - 20}deg) scale(${1.9 - 1.45 * t})` }); }
    palla.animate(K, { duration: 1050, delay: 720, easing: 'cubic-bezier(.2,.5,.6,1)', fill: 'both' }); palla.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 1770, fill: 'forwards' });
    pali.animate([{ filter: 'none' }, { filter: 'brightness(2.2) drop-shadow(0 0 14px #ffd23c)', offset: .25 }, { filter: 'none' }], { duration: 620, delay: 1720 });
    p.animate([{ transform: 'scale(3)', opacity: 0, easing: 'cubic-bezier(.6,0,1,.6)' }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 400, delay: 1840, fill: 'both' });
    setTimeout(() => e.isConnected && scossa(fa, .7), 2110); await attesa(DUR); e.remove();
  }

  /* ── Palla persa: si spegne tutto e la parola si spezza ── */
  async function persa(d) {
    const s = scena(), b = bersaglio(d); if (!s) return zona({ ...d, rosso: true, parola: d.corta });
    const f = foto(d); { const g = giro; await pronta(f); if (g !== giro) return; } const { r } = s, W = r.width, H = r.height, su = H > W * .8, e = strato(r, 'fx--persa', d, s.raggio), DUR = 3300;
    const w = parola(su ? d.righe : [d.parola], W, H * (su ? .26 : .44)), mezzo = su ? 34 : 36; w.style.top = `${mezzo}%`; w.style.transform = 'translateY(-50%)';
    e.innerHTML = '<div class="fx-buio"></div>'; if (su) f.style.height = '56%'; e.append(f); e.insertAdjacentHTML('beforeend', `<div class="fx-velo"></div><div class="fx-meta"></div><div class="fx-meta"></div><div class="fx-taglio"></div><div class="fx-chi"><b>${esc(d.nome)}</b><span>${esc(d.riga)}</span></div><div class="fx-p">−${f1(Math.abs(d.punti))}</div>`);
    const [m1, m2] = e.querySelectorAll('.fx-meta'), t = e.querySelector('.fx-taglio'), y = H * mezzo / 100 + (w.children.length > 1 ? parseFloat(w.style.fontSize) * .44 : 0), k = Math.tan(-5 * Math.PI / 180) * W / 2; m1.append(w); m2.append(w.cloneNode(true)); t.style.top = `${y}px`; t.style.transform = 'rotate(-5deg)';
    m1.style.clipPath = px([[0, 0], [W, 0], [W, y + k], [0, y - k]]); m2.style.clipPath = px([[0, y - k], [W, y + k], [W, H], [0, H]]);
    if (FERMO()) { t.remove(); await attesa(2200); e.remove(); return; }
    // la corrente che salta
    e.querySelector('.fx-buio').animate([0, .8, .15, .95, .5, .95].map(o => ({ opacity: o })), { duration: 420, easing: 'steps(6)', fill: 'both' });
    f.animate([{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'none' }], { duration: 1500, delay: 420, easing: 'ease-out', fill: 'both' });
    [m1, m2].forEach((m, i) => { m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60, delay: 440, fill: 'both' }); m.animate([{ transform: 'none' }, { transform: `translate(${i ? 2.6 : -2.6}%,${i ? 1.8 : -1.8}%)`, offset: .14, easing: 'linear' }, { transform: `translate(${i ? 3.6 : -3.6}%,${i ? 2.6 : -2.6}%)` }], { duration: 2400, delay: 900, easing: FUORI, fill: 'both' }); });
    t.animate([{ transform: 'rotate(-5deg) scaleX(0)', opacity: 1 }, { transform: 'rotate(-5deg) scaleX(1)', opacity: 1, offset: .3 }, { transform: 'rotate(-5deg) scaleX(1) scaleY(.2)', opacity: 0 }], { duration: 760, delay: 800, easing: 'ease-out', fill: 'both' }); t.style.transformOrigin = '0 50%';
    e.querySelector('.fx-chi').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1150, fill: 'both' }); e.querySelector('.fx-p').animate([{ transform: 'translateY(-60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 1200, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
    setTimeout(() => e.isConnected && scossa(e, 1.6), 880); await attesa(DUR - 450); await e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'both' }).finished.catch(() => {}); e.remove(); b.el.animate([{ filter: 'grayscale(1) brightness(.4)' }, { filter: 'none' }], { duration: 900 });
  }

  /* ── Il colpo dentro la zona: giocata lunga, sack, red zone ── */
  async function zona(d) {
    const b = bersaglio(d), xs = b.poli.map(p => p[0]), ys = b.poli.map(p => p[1]), r = { left: Math.min(...xs), top: Math.min(...ys) }; r.width = Math.max(...xs) - r.left; r.height = Math.max(...ys) - r.top;
    const e = strato(r, `fx--zona${d.rosso ? ' is-rosso' : ''}`, d, b.tondo ? '50%' : 0); if (!b.tondo) e.style.clipPath = px(nel(b.poli, r));
    e.innerHTML = `<div class="fx-pan"><b>${b.tondo ? d.parola.replace(/ (?=\D)/, '<br>') : d.parola}</b>${b.tondo || r.height < 70 ? '' : `<span>${esc(d.nome)}</span>`}</div>`; const pan = e.firstElementChild, t = pan.firstElementChild; t.style.fontSize = '100px'; t.style.width = 'max-content';
    t.style.fontSize = `${Math.min(r.height * .5, r.width * (b.tondo ? .62 : .8) / t.getBoundingClientRect().width * 100)}px`; if (b.tondo) t.style.lineHeight = '.9'; const num = !b.tondo && /^(\d+)( yd)$/.exec(d.parola);
    if (FERMO()) { await attesa(1300); e.remove(); return; }
    if (num) { t.style.minWidth = `${t.getBoundingClientRect().width}px`; const t0 = performance.now() + 160, giro = (q) => { const k = Math.min(1, Math.max(0, (q - t0) / 560)); t.textContent = `${Math.round(num[1] * (1 - (1 - k) ** 2.4))}${num[2]}`; if (k < 1 && e.isConnected) requestAnimationFrame(giro); }; requestAnimationFrame(giro); }
    pan.animate([{ transform: 'translateX(-108%)', easing: DENTRO }, { transform: 'none', offset: .16 }, { transform: 'none', offset: .84, easing: DENTRO }, { transform: 'translateX(108%)' }], { duration: 1750, fill: 'both' });
    if (d.botta) { t.animate([{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 230, delay: 300, easing: 'cubic-bezier(.6,0,1,.6)', fill: 'both' }); setTimeout(() => { if (e.isConnected) { scossa(b.el, 1); scossa(e, 1); } }, 520); }
    await attesa(1750); e.remove();
  }

  /* ── Il sorpasso: la meta' di chi passa avanti si prende il punteggio ── */
  async function sorpasso(d) {
    const el = testa(), r = el.getBoundingClientRect(), W = r.width, H = r.height, e = strato(r, 'fx--testa', d, getComputedStyle(el).borderRadius), a = d.l ? [[W * .55, 0], [W, 0], [W, H], [W * .45, H]] : [[0, 0], [W * .55, 0], [W * .45, H], [0, H]], pieno = d.l ? [[0, 0], [W, 0], [W, H], [-1, H]] : [[0, 0], [W + 1, 0], [W, H], [0, H]];
    e.innerHTML = `<div class="fx-bg"></div><div class="fx-fil" style="--m:url('${d.fil}')"></div>`; const w = parola([`${d.squadra} lead`], W * .94, H * .72); e.append(w); w.style.transform = 'none'; w.style.top = `${(H - w.getBoundingClientRect().height) / 2}px`;
    if (FERMO()) { await attesa(1800); e.remove(); return; }
    e.animate([{ clipPath: px(a), easing: DENTRO }, { clipPath: px(pieno), offset: .2 }, { clipPath: px(pieno), offset: .83, easing: DENTRO }, { clipPath: px(a) }], { duration: 2500, fill: 'both' });
    e.querySelector('.fx-fil').animate([{ transform: `translateX(${d.l ? 14 : -14}%)` }, { transform: `translateX(${d.l ? -4 : 4}%)` }], { duration: 2500, fill: 'both' }); lettere(w, 260, 20);
    w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 1960, fill: 'forwards' }); setTimeout(() => e.isConnected && scossa(el, .6), 480); await attesa(2500); e.remove();
  }

  const TIPI = { touchdown, calcio, persa, zona, sorpasso };
  return {
    get occupato() { return occupato; },
    async spara(tipo, d) { if (occupato) return false; const g = ++giro; occupato = true; try { await TIPI[tipo](d); } finally { if (g === giro) { occupato = false; fine = null; } } return true; },
    ferma() { giro++; occupato = false; document.querySelectorAll('.fx').forEach(e => e.remove()); fine?.(); fine = null; },
  };
}
