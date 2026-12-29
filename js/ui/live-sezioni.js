/**
 * Live, "Painted field": i nove titolari dentro il campo diviso in zone, come la Playoff Picture. Chi e' sceso in campo ha
 * la zona dipinta nel colore della squadra, chi deve ancora giocare e' sull'erba. Cinque fasce da 20 yard col QB in mezzo;
 * sul telefono il campo sta in piedi e gli assi si scambiano. Le misure della foto sono quelle di js/ui/strada-sb.js.
 *
 * Si scarica solo se e' la visione scelta nelle impostazioni (vedi sections/live.js), e porta con se' il suo CSS.
 */
import { POSTI, esc, img, inPiedi, prima, segni, salto, logoSquadra } from './live-scena.js?v=3';

const CSS = `
.lv.lv--sez > .tbl, .lv .sz { width: min(var(--vw) - 48px, 1480px); margin-inline: calc(50% - min(var(--vw) - 48px, 1480px) / 2); }
.lv .sz { position: relative; aspect-ratio: 1720 / 780; border-radius: 22px; overflow: hidden; isolation: isolate; touch-action: pan-y; background: #17351f url(images/playoff/campo-h.webp) 0 0 / 100% 100%; color: #fff; }
.lv .sz-f { position: absolute; left: var(--l); top: var(--t); width: var(--w); height: var(--h); } .lv .sz-f i { position: absolute; inset: 0; }
.lv .sz-f .tinta { background: url(images/playoff/luce-h.webp) var(--bx) var(--by) / var(--bw) var(--bh); background-color: color-mix(in srgb, var(--i) 90%, #fff 3%); background-blend-mode: hard-light; clip-path: circle(100%); transition: clip-path 1s cubic-bezier(.5,0,.15,1); }
.lv .sz-f.s-pre .tinta { clip-path: circle(0%); } .lv .sz-f.rz .tinta { background-color: #c5200f; }
.lv .sz-f .velo { background: linear-gradient(transparent 34%, rgba(0,0,0,.66) 82%); transition: background-color .5s; } .lv .sz-f.s-post .velo { background-color: rgba(0,0,0,.4); } .lv .sz-f.s-pre .velo { background: linear-gradient(rgba(4,12,7,.3), rgba(4,10,6,.82) 82%); }
.lv .sz-righe { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; pointer-events: none; } .lv .sz-righe path { fill: none; stroke: #eceee6; stroke-width: 5px; vector-effect: non-scaling-stroke; opacity: .92; }
.lv .sz-ez { position: absolute; display: grid; place-items: center; top: 2.5%; bottom: 2.5%; width: 7.9%; } .lv .sz-ez.a { left: 1.4%; } .lv .sz-ez.b { right: 1.4%; } .lv .sz-ez span { writing-mode: vertical-rl; font: 400 clamp(1.5rem, 3.4vw, 3rem)/1 Bevan, serif; text-transform: uppercase; color: #eceee6; opacity: .93; } .lv .sz-ez.a span { transform: rotate(180deg); }
.lv .sz-c { position: absolute; left: var(--l); top: var(--t); width: var(--w); height: var(--h); container-type: size; overflow: hidden; }
.lv .sz-c > img { position: absolute; max-width: none; right: -9cqw; bottom: 34cqh; width: 96cqw; height: 63cqh; object-fit: contain; object-position: 60% 100%; -webkit-mask: linear-gradient(#000 74%, transparent 99%); mask: linear-gradient(#000 74%, transparent 99%); transition: filter .5s; } .lv .sz-c > img.is-logo { right: 8cqw; width: 58cqw; height: 46cqh; bottom: 42cqh; -webkit-mask: none; mask: none; }
.lv .sz-c.s-pre > img { filter: grayscale(1) brightness(.72); }
.lv .sz-r { position: absolute; left: 14px; top: 12px; font: 900 1.5rem/1 var(--font-display); letter-spacing: -.03em; text-shadow: 0 1px 6px rgba(0,0,0,.5); } .lv .sz-c.s-pre .sz-r { opacity: .66; }
.lv .sz-t { position: absolute; left: 14px; right: 10px; bottom: 11px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 11px; align-items: center; text-shadow: 0 1px 6px rgba(0,0,0,.75); }
.lv .sz-t b { grid-column: 1 / -1; display: flex; align-items: center; gap: 7px; font: 900 1.22rem/1 var(--font-display); letter-spacing: -.02em; white-space: nowrap; } .lv .sz-t .p { font-size: 2.7rem; line-height: .95; grid-row: 2; } .lv .sz-t .p.pre { font-size: 2.3rem; text-shadow: none; }
.lv .sz-t div { min-height: 48px; display: grid; align-content: center; gap: 1px; } .lv .sz-t small { font-size: .82rem; font-weight: 750; white-space: nowrap; } .lv .sz-t em { font-style: normal; font-size: .8rem; line-height: 1.22; color: rgba(255,255,255,.88); }
.lv .sz .palla { width: 0; height: 9px; transition: width .3s; } .lv .sz .on-palla .palla { width: 15px; } .lv .sz-c.s-in small::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ff4b4b; margin-right: 6px; animation: lvBatte 1.4s ease-in-out infinite; }
.lv .sz-c.qb > img { right: -28cqw; width: 156cqw; height: 58cqh; bottom: 27cqh; object-position: 50% 100%; } .lv .sz-c.qb .sz-r { left: 0; right: 0; top: 5cqh; text-align: center; font-size: 2.6rem; }
.lv .sz-c.qb .sz-t { left: 8px; right: 8px; bottom: 26px; grid-template-columns: 1fr; justify-items: center; text-align: center; gap: 8px; } .lv .sz-c.qb .sz-t b { font-size: 1.7rem; } .lv .sz-c.qb .sz-t .p { font-size: 4.4rem; } .lv .sz-c.qb .sz-t .p.pre { font-size: 3.8rem; } .lv .sz-c.qb .sz-t div { min-height: 36px; justify-items: center; }
.lv .sz-fr { position: absolute; z-index: 5; right: 1.4%; bottom: 2.5%; width: 7.9%; height: 92px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; background: none; cursor: pointer; } .lv .sz-fr img { width: 46px; height: 46px; object-fit: contain; } .lv .sz-fr::after { content: ""; width: 10px; height: 10px; border: solid #fff; border-width: 2.5px 2.5px 0 0; rotate: 45deg; } .lv .sz-fr:focus-visible { outline: 2px solid #fff; outline-offset: -6px; border-radius: 14px; }
.lv .sz .pop { left: 14px !important; top: auto !important; bottom: 88px; font-size: 1.7rem; }
.lv.lv--sez .live-compare-btn { color: #fff; right: calc(50% - min(var(--vw) - 48px, 1480px) / 2 + 1.4%); top: 3.2%; width: min(7.9%, 118px); min-width: 0; height: 44px; padding: 0; background: none; border: 0; box-shadow: none; }
.lv .sz.entra .tinta { animation: szTinta 1s calc(var(--k) * 70ms) cubic-bezier(.5,0,.15,1) backwards; } .lv .sz.entra .sz-c > img { animation: szSu .5s calc(var(--k) * 70ms + .25s) cubic-bezier(.15,.9,.25,1) backwards; } .lv .sz.entra .sz-t { animation: szSu .4s calc(var(--k) * 70ms + .4s) ease-out backwards; }
@keyframes szTinta { from { clip-path: circle(0%); } } @keyframes szSu { from { opacity: 0; transform: translateY(24px); } }
@media (max-width: 760px), (max-width: 1000px) and (orientation: portrait) {
  .lv.lv--sez > .tbl, .lv .sz { width: var(--vw); margin-inline: calc(50% - var(--vw) / 2); } .lv .sz { aspect-ratio: 390 / 850; border-radius: 0; background-image: url(images/playoff/campo-v.webp); } .lv .sz-f .tinta { background-image: url(images/playoff/luce-v.webp); }
  .lv .sz-ez { left: 2.5% !important; right: 2.5% !important; width: auto; height: 7.9%; } .lv .sz-ez.a { top: 1.4%; bottom: auto; } .lv .sz-ez.b { top: auto; bottom: 1.4%; } .lv .sz-ez span, .lv .sz-ez.a span { writing-mode: horizontal-tb; transform: none; font-size: 1.8rem; }
  @media (max-width: 760px) { .lv .sz-ez.a { justify-items: start; padding-left: 14px; } .lv .sz-ez.a span { font-size: min(1.8rem, calc((100vw - 160px) / var(--n) * 1.24)); white-space: nowrap; } }
  .lv .sz-c > img { right: -6px; width: 66cqw; height: 66cqh; bottom: 30cqh; object-position: 100% 100%; } .lv .sz-c > img.is-logo { right: 10px; width: 40cqw; height: 48cqh; bottom: 40cqh; }
  .lv .sz-r { left: 11px; top: 10px; font-size: 1.05rem; } .lv .sz-t { left: 11px; right: 6px; bottom: 8px; grid-template-columns: 1fr; gap: 3px; } .lv .sz-t .p { grid-row: 1; font-size: 1.9rem; justify-self: start; } .lv .sz-t .p.pre { font-size: 1.65rem; } .lv .sz-t b { font-size: 1.02rem; } .lv .sz-t div { min-height: 27px; align-content: start; gap: 0; } .lv .sz-t small, .lv .sz-t em { font-size: .7rem; line-height: 1.25; } .lv .sz-t em { white-space: nowrap; }
  .lv .sz-c.qb > img { right: 0; left: 0; margin: auto; width: 60cqw; height: 92cqh; bottom: 0; } .lv .sz-c.qb .sz-r { left: 11px; right: auto; top: 10px; font-size: 1.7rem; } .lv .sz-c.qb .sz-t { left: 11px; right: 14px; bottom: 10px; grid-template-columns: 1fr auto; justify-items: start; text-align: left; gap: 3px; } .lv .sz-c.qb .sz-t b { grid-column: 1; font-size: 1.3rem; } .lv .sz-c.qb .sz-t .p { grid-area: 1 / 2 / 3 / 3; align-self: end; font-size: 3rem; } .lv .sz-c.qb .sz-t .p.pre { font-size: 2.6rem; } .lv .sz-c.qb .sz-t div { justify-items: start; min-height: 0; } .lv .sz-c.qb .sz-t :is(small, em) { font-size: .8rem; }
  .lv .sz-fr { right: 3%; bottom: 1.4%; width: 76px; height: 7.9%; } .lv .sz-fr img { width: 38px; height: 38px; } .lv.lv--sez .live-compare-btn { right: 46px; top: 24px; width: auto; height: 44px; } .lv .sz .pop { bottom: 78px; font-size: 1.3rem; }
}
@media (min-width: 761px) and (max-width: 1000px) and (orientation: portrait) { .lv .sz { aspect-ratio: 820 / 1120; } .lv .sz-r { font-size: 1.5rem; left: 18px; } .lv .sz-t, .lv .sz-c.qb .sz-t { left: 18px; } .lv .sz-t .p { font-size: 2.8rem; } .lv .sz-t .p.pre { font-size: 2.4rem; } .lv .sz-t b { font-size: 1.4rem; } .lv .sz-t :is(small, em) { font-size: .9rem; } .lv .sz-c > img { width: 58cqw; height: 80cqh; bottom: 14cqh; right: 0; } .lv .sz-ez span { font-size: 2.6rem !important; } .lv.lv--sez .live-compare-btn { top: 40px; } .lv .sz-c.qb .sz-r { left: 18px; } .lv.lv--sez > .tbl { border-radius: 0; } }
.lv .sz-c[data-player-modal] { cursor: pointer; } .lv .sz .inj { position: absolute; z-index: 2; right: 10px; top: 12px; }
`;

const FASCE = [[3, 4], [5, 6], [0], [1, 2], [7, 8]];     // i posti di ogni fascia, dalla end zone di casa
const G0 = 9.42, F = .8123 * 20, SU = 2.5, GIU = 97.5;   // linea di meta, larghezza di una fascia, laterali: % della foto
/** Dove passa la riga che divide una fascia in due: verso la meta' campo si alza, per il cerchio del QB. */
const taglio = (u) => 54 - 8 * Math.min(1, Math.min(Math.abs(u - G0), Math.abs(100 - G0 - u)) / (2 * F));

function campoHTML(s, i) {
    const v = inPiedi.matches, P = (u, w) => (v ? [w, u] : [u, w]), l = s.lati[i], riga = [];
    let zone = '', posti = '';
    FASCE.forEach((f, c) => {
        const a = G0 + c * F, b = a + F, solo = f.length < 2;
        if (c) riga.push([[a, SU], [a, GIU]]);
        if (!solo) riga.push([[a, taglio(a)], [b, taglio(b)]]);
        f.forEach((k, j) => {
            const su = solo || !j ? [SU, SU] : [taglio(a), taglio(b)], giu = solo || j ? [GIU, GIU] : [taglio(a), taglio(b)];
            /* La zona e' grande quanto il suo riquadro, col ritaglio e la foto della luce riportati li' dentro. Con nove
               livelli grandi quanto il campo, piu' un filtro, Safari su iPhone ne lasciava dei pezzi senza colore. */
            const [L0, T0] = P(a, Math.min(...su)), [R0, B0] = P(b, Math.max(...giu)), W = R0 - L0, H = B0 - T0;
            const poli = [[a, su[0]], [b, su[1]], [b, giu[1]], [a, giu[0]]].map(q => P(...q)).map(([x, y]) => `${((x - L0) / W * 100).toFixed(2)}% ${((y - T0) / H * 100).toFixed(2)}%`).join(',');
            const zst = `--l:${L0}%;--t:${T0}%;--w:${W}%;--h:${H}%;--bw:${1e4 / W}%;--bh:${1e4 / H}%;--bx:${L0 / (100 - W) * 100}%;--by:${T0 / (100 - H) * 100}%;--k:${c * 2 + j}`;
            const [L, U] = P(a, Math.max(...su)), [L2, U2] = P(b, Math.min(...giu)), x = l.tit[k];
            const st = `--l:${L}%;--t:${U}%;--w:${L2 - L}%;--h:${U2 - U}%;--k:${c * 2 + j}`;
            zone += `<div class="sz-f" data-zf="${k}" style="${zst};clip-path:polygon(${poli})"><i class="tinta"></i><i class="velo"></i></div>`;
            posti += `<div class="sz-c${solo ? ' qb' : ''}" data-z="${k}" style="${st}" ${x.attr}><span class="sz-r">${POSTI[k]}</span>${img(x, x.logo ? 'is-logo' : '')}<span class="inj"></span><div class="sz-t"><b>${esc(x.corto)}<i class="palla"></i></b><span class="p big"></span><div><small></small><em></em></div></div></div>`;
        });
    });
    return `${zone}<svg class="sz-righe" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${riga.map(([a, b]) => `M${P(...a)}L${P(...b)}`).join('')}"/></svg>
        <div class="sz-ez a" aria-hidden="true"><span style="--n:${l.nome.length}">${esc(l.nome)}</span></div><div class="sz-ez b" aria-hidden="true"><span>${esc(s.round)}</span></div>${posti}
        <button type="button" class="sz-fr" aria-label="Show ${esc(s.lati[1 - i].nome)}"><img alt="" src="${logoSquadra(s.lati[1 - i].key)}"></button>`;
}

/**
 * `box`: dove disegnare. `s`: lo stato (live-scena.js). `vai(i)`: chi guarda e' passato alla squadra `i`. `idrata`: le foto.
 */
export function monta({ box, s, vai, idrata }) {
    if (!document.getElementById('lv-sezioni')) document.head.insertAdjacentHTML('beforeend', `<style id="lv-sezioni">${CSS}</style>`);
    box.innerHTML = '<div class="sz"></div>';
    const sz = box.firstElementChild;
    let vede = s.sel, x0 = null, y0 = 0;

    function aggiorna(n, pr) {
        s = n;
        s.lati[vede].tit.forEach((x, k) => {
            const e = sz.querySelector(`[data-z="${k}"]`), z = sz.querySelector(`[data-zf="${k}"]`);
            segni(e, x);
            z.classList.toggle('s-pre', prima(x));
            z.classList.toggle('s-post', x.f === 'post');
            z.classList.toggle('rz', !!x.rz);
            e.querySelector('small').textContent = x.dove;
            // il numero resta attaccato alla sua parola
            e.querySelector('em').textContent = x.f === 'pre' ? x.avv : x.testo.replace(/(\d) (?=[a-zA-Z])/g, '$1\u00a0');
            if (pr) salto(e, x, pr.lati[vede].tit[k]);
        });
    }
    function disegna() { sz.style.setProperty('--i', `var(--i${vede + 1})`); sz.innerHTML = campoHTML(s, vede); idrata(sz); aggiorna(s); }
    function entra() { sz.classList.remove('entra'); void sz.offsetWidth; sz.classList.add('entra'); setTimeout(() => sz.classList.remove('entra'), 2000); }
    function mostra(i, liscio) { if (i === vede) return; vede = i; disegna(); if (liscio) entra(); }
    const passa = (i) => { mostra(i, true); vai(i); };

    sz.addEventListener('click', (e) => { if (e.target.closest('.sz-fr')) { passa(1 - vede); sz.querySelector('.sz-fr').focus({ preventScroll: true }); } });
    sz.addEventListener('touchstart', (e) => { [x0, y0] = e.touches.length > 1 ? [null, 0] : [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
    sz.addEventListener('touchend', (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) passa(1 - vede);
    }, { passive: true });
    inPiedi.addEventListener('change', disegna);
    disegna();

    return {
        aggiorna, mostra, entra,
        misura() {},
        bersaglio(i, k) {
            const z = i === vede && sz.querySelector(`[data-zf="${k}"]`), b = z && z.getBoundingClientRect();
            if (!z || !b.height) return null;
            const n = z.style.clipPath.match(/[\d.]+(?=%)/g).map(parseFloat), poli = [];
            for (let j = 0; j < n.length; j += 2) poli.push([b.left + n[j] * b.width / 100, b.top + n[j + 1] * b.height / 100]);
            if (inPiedi.matches) poli.push(...poli.splice(1).reverse());   // gli assi sono scambiati: senza, la festa si apriva storta
            return { el: sz.querySelector(`[data-z="${k}"]`), poli };
        },
        palco: () => ({ el: sz, raggio: inPiedi.matches ? '0px' : '22px' }),
        smonta() { inPiedi.removeEventListener('change', disegna); },
    };
}
