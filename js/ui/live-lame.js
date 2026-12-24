/**
 * Live, "Full-screen lineup": i nove titolari a tutto schermo, una lama ciascuno in ordine di rosa. Una squadra per
 * schermata, e scorrendo di lato si passa all'avversaria. Sul telefono le lame diventano fasce orizzontali.
 *
 * Si scarica solo se e' la visione scelta nelle impostazioni (vedi sections/live.js), e porta con se' il suo CSS.
 */
import { POSTI, esc, img, inPiedi, stretto, segni, salto, logoNfl, logoSquadra } from './live-scena.js?v=1';
import { cacheGet, cacheSet } from '../utils/storage.js?v=21';

const CSS = `
.lv.lv--lame > .duo { width: var(--vw); margin-inline: calc(50% - var(--vw) / 2); border-radius: 0; z-index: 2; } .lv.lv--lame .duo-t.l1 { left: max(34px, calc(50% - 590px)); } .lv.lv--lame .duo-t.l2 { right: max(34px, calc(50% - 590px)); }
.lv.lv--lame .duo { cursor: pointer; } .lv.lv--lame .duo-l, .lv.lv--lame .duo-t { transition: clip-path 1s cubic-bezier(.3,.8,.2,1), filter .4s, opacity .4s; } .lv.lv--lame[data-vede="0"] .duo-l.l2, .lv.lv--lame[data-vede="1"] .duo-l.l1 { filter: brightness(.42) saturate(.7); } .lv.lv--lame[data-vede="0"] .duo-t.l2, .lv.lv--lame[data-vede="1"] .duo-t.l1 { opacity: .6; }
.lv.lv--lame > .palco { margin-top: -26px !important; } .lv.lv--lame .live-compare-btn { display: none; }
.lv .lm { position: relative; width: var(--vw); margin-inline: calc(50% - var(--vw) / 2); }
.lv .lm-p { display: flex; height: var(--alt, 660px); overflow: auto hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; } .lv .lm-p:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
.lv .lm-sq { --t: 3.4vw; flex: 0 0 100%; scroll-snap-align: start; scroll-snap-stop: always; display: flex; min-width: 0; overflow: hidden; background: #050506; }
.lv .la { --su: 42%; container-type: inline-size; position: relative; flex: 1 1 0; min-width: 0; margin-left: calc(var(--t) * -1 + 4px); overflow: hidden; clip-path: polygon(var(--t) 0, 100% 0, calc(100% - var(--t)) 100%, 0 100%); background: linear-gradient(180deg, color-mix(in srgb, var(--i) 88%, #fff 8%), color-mix(in srgb, var(--i) 62%, #000) 50%, #08090b 94%); transition: filter .4s; }
.lv .la:nth-child(even) { background: linear-gradient(180deg, color-mix(in srgb, var(--i) 72%, #000), color-mix(in srgb, var(--i) 46%, #000) 50%, #08090b 94%); --da: -104%; }
.lv .la:first-child { margin-left: calc(var(--t) * -1); } .lv .la:last-child { margin-right: calc(var(--t) * -1); } .lv .la:is(:first-child, :last-child) { flex-grow: 1.24; }
.lv .la::after { content: ""; position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; } .lv .la.lampo::after { animation: laLampo .7s ease-out; } .lv .la.lampo::before { animation: none; } @keyframes laLampo { from { opacity: .7; } }
.lv .la-r { position: absolute; top: 3.5%; left: var(--t); right: 0; text-align: center; font: 900 min(5rem, 34cqi)/.85 var(--font-display); letter-spacing: -.045em; color: color-mix(in srgb, var(--i) 84%, #fff 4%); -webkit-text-stroke: 3px #a9abb0; paint-order: stroke fill; } .lv .la:nth-child(even) .la-r { color: color-mix(in srgb, var(--i) 70%, #000); } .lv .la.s-pre .la-r { color: #37383d; } .lv .la.s-pre:nth-child(even) .la-r { color: #2b2c31; } .lv .la-r.lungo { font-size: 27cqi; } .lv .la:last-child :is(.la-r, .la-t) { right: var(--t); } .lv .la:first-child :is(.la-r, .la-t) { left: calc(var(--t) * 1.1); }
.lv .la.s-in:nth-child(n) .la-r { color: #fff; -webkit-text-stroke-width: 0; }
/* Le facce: ogni ritratto ESPN inquadra a modo suo, quindi si conta in larghezze di viso (--F), misurate da hall-testa.js */
.lv .la-f { --F: min(calc(var(--vw) * .071), calc(var(--alt, 660px) * .142)); position: absolute; left: 0; right: 0; bottom: var(--su); height: calc(var(--F) * 3.05); overflow: hidden; -webkit-mask: linear-gradient(#000 76%, transparent); mask: linear-gradient(#000 76%, transparent); transition: filter .4s; }
.lv .la-f img { opacity: 0; transition: opacity .25s; position: absolute; max-width: none; width: calc(var(--F) * var(--fw, 4.286)); height: calc(var(--F) * var(--fw, 4.286) * .7267); left: calc(50% - var(--F) * var(--fx, 2.143)); top: calc(var(--F) * (1.3 - var(--fy, .929))); object-fit: contain; object-position: 50% 100%; }
.lv .la:first-child .la-f { left: calc(var(--t) * .45); } .lv .la:last-child .la-f { right: calc(var(--t) * .55); }
.lv .la > img.is-logo { position: absolute; left: 50%; max-width: none; object-fit: contain; transition: filter .4s; width: 74cqi; margin-left: -37cqi; bottom: calc(var(--su) + 5%); height: 32%; object-position: 50% 50%; -webkit-mask: none; mask: none; }
.lv .la.s-pre { background: linear-gradient(180deg, #3a3b40, #1f2024 50%, #08090b 94%); } .lv .la.s-pre:nth-child(even) { background: linear-gradient(180deg, #2d2e33, #18191c 50%, #08090b 94%); } .lv .la.s-pre > :is(img, .la-f) { filter: grayscale(1) brightness(.66); }
.lv .la-t { position: absolute; left: calc(var(--t) * .3); right: calc(var(--t) * .74); top: calc(100% - var(--su) + 1.6%); bottom: 10px; display: grid; justify-items: center; align-content: start; text-align: center; gap: 7px; }
.lv .la-t b { display: flex; align-items: center; gap: 6px; font: 900 min(1.5rem, calc(118cqi / var(--n)))/1 var(--font-display); letter-spacing: -.03em; white-space: nowrap; text-shadow: 0 1px 8px #000; }
.lv .la-t .p { font-size: min(3.1rem, 34cqi); line-height: .9; } .lv .la-t .pre { font-size: min(2.6rem, 29cqi); color: #0f1012; -webkit-text-stroke: 2.6px #d3d5d9; paint-order: stroke fill; letter-spacing: -.03em; } .lv .la-t small { font-size: .84rem; font-weight: 700; } .lv .la-t em { font-style: normal; font-size: .8rem; line-height: 1.3; color: rgba(255,255,255,.78); padding: 0 6px; text-wrap: balance; }
.lv .la-t em .v { display: flex; align-items: baseline; justify-content: center; gap: 5px; font-size: .84rem; line-height: 1.12; white-space: nowrap; } .lv .la-t em .v b { display: inline; font-family: var(--font-display); font-weight: 900; letter-spacing: -.03em; font-size: clamp(1.1rem, calc(var(--alt, 660px) * .031), 1.75rem); line-height: inherit; color: #fff; } .lv .la-t em .v + .v { margin-top: 3px; } .lv .la-t em .ko { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 4px; font-size: 1rem; font-weight: 700; } .lv .la-t em .ko img { width: calc(var(--alt, 660px) * .095); height: calc(var(--alt, 660px) * .095); object-fit: contain; filter: grayscale(1) opacity(.75); }
.lv .la.s-in small::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ff4b4b; margin-right: 6px; animation: lvBatte 1.4s ease-in-out infinite; }
.lv .la .palla { width: 0; height: 9px; transition: width .3s; } .lv .la.on-palla .palla { width: 15px; } .lv .la.rz { box-shadow: none; background: linear-gradient(180deg, #ff5340, #a4180f 50%, #14080a 94%); }
.lv .la .pop { left: 50% !important; top: auto !important; bottom: calc(var(--su) + 1%); margin-left: -22px; font-size: 2rem; }
.lv .lm.entra .la { animation: laEntra .5s calc(var(--k) * 60ms) cubic-bezier(.12,.95,.25,1) both; } .lv .lm.entra .la > :is(img, .la-f) { animation: laFoto .55s calc(var(--k) * 60ms + .12s) cubic-bezier(.15,.9,.25,1) both; }
@keyframes laEntra { from { transform: translateY(var(--da, 104%)); } } @keyframes laFoto { from { transform: translateY(40%); opacity: 0; } }
.lv .lm-fr { position: absolute; z-index: 6; top: 18%; right: 40px; translate: 0 -50%; display: flex; align-items: center; gap: 10px; height: clamp(44px, calc(var(--alt, 660px) * .075), 60px); padding: 0 16px 0 20px; border: 0; border-radius: 18px; background: rgba(12,13,16,.62); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); cursor: pointer; } .lv .lm-fr img { width: 42px; height: 42px; object-fit: contain; } .lv .lm-fr::after { content: ""; width: 11px; height: 11px; border: solid #fff; border-width: 2.5px 2.5px 0 0; rotate: 45deg; }
.lv[data-vede="1"] .lm-fr { right: auto; left: 0; flex-direction: row-reverse; border-radius: 0 18px 18px 0; padding: 0 20px 0 16px; } .lv[data-vede="1"] .lm-fr::after { rotate: -135deg; } .lv .lm-fr:focus-visible { outline: 2px solid #fff; }
@media (max-width: 760px), (max-width: 1000px) and (orientation: portrait) {
  .lv .lm-sq { --t: 14px; flex-direction: column; } .lv .lm-fr { display: none; } .lv.lv--lame .duo-t.l1 { left: 16px; } .lv.lv--lame .duo-t.l2 { right: 16px; } .lv.lv--lame > .palco { margin-top: -28px !important; }
  .lv .la:nth-child(n) { flex-grow: 1; min-height: 0; margin: calc(var(--t) * -1 + 3px) 0 0; clip-path: polygon(0 var(--t), 100% 0, 100% calc(100% - var(--t)), 0 100%); background: linear-gradient(100deg, color-mix(in srgb, var(--i) 90%, #fff 6%), color-mix(in srgb, var(--i) 52%, #000) 52%, #0b0c0e); --da: 0; --dx: -104%; } .lv .la:nth-child(even) { --dx: 104%; }
  .lv .la:first-child { margin-top: calc(var(--t) * -1); } .lv .la:last-child { margin-bottom: calc(var(--t) * -1); } .lv .la.s-pre:nth-child(n) { background: linear-gradient(100deg, #3a3b40, #1d1e22 52%, #0b0c0e); } .lv .la.rz:nth-child(n) { background: linear-gradient(100deg, #ff5340, #8f150d 52%, #14080a); }
  .lv .la-r:nth-child(n), .lv .la:first-child .la-r { inset: 0 auto 0 14px; width: 62px; display: grid; place-items: center start; font-size: 2.1rem; -webkit-text-stroke-width: 2.2px; } .lv .la-r.lungo { font-size: 1.55rem !important; }
  .lv .la-f, .lv .la:first-child .la-f, .lv .la:last-child .la-f { --F: 26px; left: 62px; right: auto; width: 112px; bottom: 3px; height: calc(100% - 3px); -webkit-mask: none; mask: none; } .lv .la-f img { top: auto; bottom: calc(var(--F) * (1.72 + var(--fy, .929) - var(--fw, 4.286) * .7267)); }
  .lv .la > img.is-logo { left: 66px; bottom: 5px; width: 104px; margin: 0; height: 90%; object-fit: contain; -webkit-mask: none; mask: none; } .lv .la > img.is-logo { width: 54px; margin-left: 25px; height: 70%; bottom: 15%; }
  .lv .la:nth-child(n) .la-t { left: 172px; right: 36px; top: 0; bottom: 0; height: auto; min-height: 0; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto; align-content: center; justify-items: start; text-align: left; gap: 4px 8px; } .lv .la-t b { font-size: min(1.05rem, calc(118cqi / var(--n) / 2)); } .lv .la-t .p { grid-area: 1 / 2 / 3 / 3; align-self: center; font-size: 1.85rem; } .lv .la-t .pre { font-size: 1.5rem; } .lv .la-t small { display: none; } .lv .la-t em { padding: 0; font-size: .74rem; line-height: 1.2; text-wrap: wrap; }
  .lv .la .pop { left: auto !important; right: 14px; bottom: 50%; font-size: 1.3rem; } @keyframes laEntra { from { transform: translate(var(--dx, 0), var(--da, 104%)); } }
  @media (min-width: 761px) { .lv .la-r:nth-child(n), .lv .la:first-child .la-r { left: 34px; width: 130px; font-size: 3.4rem; } .lv .la-r.lungo { font-size: 2.7rem !important; } .lv .la-f, .lv .la:first-child .la-f, .lv .la:last-child .la-f { --F: 36px; left: 176px; width: 150px; } .lv .la > img.is-logo { left: 186px; width: 78px; } .lv .la:nth-child(n) .la-t { left: 360px; right: 34px; } .lv .la-t b { font-size: 1.45rem; } .lv .la-t .p { font-size: 2.7rem; } .lv .la-t .pre { font-size: 2.3rem; } .lv .la:nth-child(n) .la-t { grid-template-rows: auto auto auto; gap: 2px 8px; } .lv .la-t .p { grid-area: 1 / 2 / 4 / 3; } .lv .la-t small { display: block; grid-area: 2 / 1; font-size: .92rem; } .lv .la-t em { grid-area: 3 / 1; font-size: .95rem; } .lv.lv--lame .duo-t.l1 { left: 34px; } .lv.lv--lame .duo-t.l2 { right: 34px; } }
}
.lv .la-f img.ok { opacity: 1; } .lv .la[data-player-modal] { cursor: pointer; } .lv .la-t .pre { color: #0f1012 !important; }
.lv .la .inj { position: absolute; z-index: 3; left: 0; right: 0; bottom: calc(var(--su) + 1.5%); display: grid; justify-items: center; }
@media (max-width: 760px), (max-width: 1000px) and (orientation: portrait) { .lv .la .inj { left: 62px; right: auto; width: 112px; bottom: 7px; } }
@media (min-width: 761px) and (max-width: 1000px) and (orientation: portrait) { .lv .la .inj { left: 176px; width: 150px; } }
`;

/* ── Le facce tutte della stessa misura ──
   ESPN inquadra ognuno a modo suo: il viso si cerca una volta per foto (js/ui/hall-testa.js, lo stesso conto della Hall
   of Fame) e si ricorda per sempre. Fino ad allora (due secondi al massimo) la foto resta nascosta, o la si vedrebbe cambiare misura. */
const CHIAVE_VISI = 'topina_visi_v1';
let visi = null;
const primi = [];      // le misure della squadra a schermo: le altre aspettano queste

async function mettiViso(im, aSchermo) {
    const id = /\/full\/(\d+)\.png/.exec(im.currentSrc || im.src)?.[1];
    if (!id) { im.classList.add('ok'); return; }
    visi ??= cacheGet(CHIAVE_VISI, Infinity) || {};
    const posa = ([x, y, f]) => {
        im.style.setProperty('--fw', 600 / f); im.style.setProperty('--fx', x / f); im.style.setProperty('--fy', y / f);
        im.classList.add('ok');
    };
    if (visi[id]) { posa(visi[id]); return; }
    const url = im.src;
    setTimeout(() => im.classList.add('ok'), 2000);      // rete lenta: meglio un'inquadratura approssimata che nessuna faccia
    if (!aSchermo) await Promise.allSettled(primi);
    const misura = (async () => {
        const { misuraViso } = await import('./hall-testa.js?v=4'), { x, y, f } = await misuraViso(url);
        visi[id] = [x, y, f].map(Math.round);
        cacheSet(CHIAVE_VISI, visi);
    })();
    if (aSchermo) primi.push(misura);
    try { await misura; } catch { im.classList.add('ok'); return; }      // senza misura vale l'inquadratura tipica
    if (im.src === url) posa(visi[id]);
}

/** Sulle lame larghe ogni statistica ha la sua riga; prima del via, lo stemma dell'avversaria. */
function righe(em, x) {
    const h = x.f === 'pre' ? (x.sfida ? `<span class="ko">${x.casa ? 'vs' : '@'}<img src="${logoNfl(x.sfida)}" alt="${esc(x.sfida)}"></span>` : '')
        : x.testo.split(', ').filter(Boolean).map(t => { const k = t.indexOf(' '); return `<span class="v"><b>${esc(t.slice(0, k))}</b>${esc(t.slice(k + 1))}</span>`; }).join('');
    if (em._h !== h) em.innerHTML = em._h = h;
}

/**
 * `box`: dove disegnare. `s`: lo stato (live-scena.js). `vai(i)`: chi guarda e' passato con lo swipe alla squadra `i`.
 */
export function monta({ box, s, vai }) {
    if (!document.getElementById('lv-lame')) document.head.insertAdjacentHTML('beforeend', `<style id="lv-lame">${CSS}</style>`);
    let vede = s.sel, t;
    box.innerHTML = `<div class="lm"><div class="lm-p" tabindex="0" role="group" aria-label="Lineups">${s.lati.map((l, i) => `<div class="lm-sq l${i + 1}" style="--i:var(--i${i + 1})">${POSTI.map((r, k) => {
        const x = l.tit[k];
        return `<div class="la" data-l="${i}${k}" style="--k:${k}" ${x.attr}><span class="la-r${r.length > 3 ? ' lungo' : ''}" aria-hidden="true">${r}</span>${x.logo ? img(x, 'is-logo') : `<span class="la-f">${img(x)}</span>`}<span class="inj"></span><div class="la-t"><b style="--n:${Math.max(7, x.corto.length)}">${esc(x.corto)}<i class="palla"></i></b><span class="p big"></span><small></small><em></em></div></div>`;
    }).join('')}</div>`).join('')}</div><button type="button" class="lm-fr"><img alt=""></button></div>`;
    const lm = box.firstElementChild, p = lm.firstElementChild, fr = lm.lastElementChild, trova = (i, k) => lm.querySelector(`[data-l="${i}${k}"]`);
    lm.addEventListener('load', (e) => { const l = e.target.closest?.('.la-f')?.closest('.la'); if (l) mettiViso(e.target, +l.dataset.l[0] === vede); }, true);

    function segna(i) {
        vede = i;
        fr.firstElementChild.src = logoSquadra(s.lati[1 - i].key);
        fr.setAttribute('aria-label', `Show ${s.lati[1 - i].nome}`);
    }
    segna(vede);
    const scorri = (i, liscio) => p.scrollTo({ left: i * p.clientWidth, behavior: liscio ? 'smooth' : 'instant' });
    const passa = (i) => { if (i === vede) return; scorri(i, true); segna(i); vai(i); };
    p.addEventListener('scroll', () => {
        clearTimeout(t);
        t = setTimeout(() => { const i = Math.round(p.scrollLeft / (p.clientWidth || 1)); if (i !== vede) { segna(i); vai(i); } }, 70);
    }, { passive: true });
    p.onkeydown = (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); passa(e.key === 'ArrowRight' ? 1 : 0); } };
    fr.onclick = () => passa(1 - vede);

    return {
        aggiorna(n, pr) {
            s = n;
            s.lati.forEach((l, i) => l.tit.forEach((x, k) => {
                const e = trova(i, k), em = e.querySelector('em');
                segni(e, x);
                e.querySelector('small').textContent = x.dove;
                if (!inPiedi.matches) righe(em, x);
                else {
                    em._h = null;
                    em.textContent = x.f === 'pre' ? `${x.avv}${stretto.matches && x.dove ? `, ${x.dove}` : ''}`
                        : stretto.matches && (x.f === 'in' || x.f === 'bye') ? [x.dove, x.testo].filter(Boolean).join(', ') : x.testo;
                }
                if (pr) salto(e, x, pr.lati[i].tit[k]);
            }));
        },
        mostra(i, liscio) { segna(i); scorri(i, liscio); },
        entra() { lm.classList.add('entra'); setTimeout(() => lm.classList.remove('entra'), 1400); },
        /** I nove riempiono quello che resta dello schermo sotto il punteggio. */
        misura() {
            const su = lm.getBoundingClientRect().top + scrollY;
            lm.style.setProperty('--alt', `${Math.max(stretto.matches ? 612 : 560, innerHeight - su)}px`);
            scorri(vede);
        },
        bersaglio(i, k) {
            const e = i === vede && trova(i, k);
            if (!e || !e.getClientRects().length) return null;
            const b = e.getBoundingClientRect(), t = Math.max(0, ...(getComputedStyle(e).clipPath.match(/[\d.]+(?=px)/g) || []).map(Number));
            return { el: e, poli: inPiedi.matches ? [[b.left, b.top + t], [b.right, b.top], [b.right, b.bottom - t], [b.left, b.bottom]] : [[b.left + t, b.top], [b.right, b.top], [b.right - t, b.bottom], [b.left, b.bottom]] };
        },
        palco: () => ({ el: lm, raggio: '0px' }),
        smonta() { clearTimeout(t); },
    };
}
