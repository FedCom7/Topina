/**
 * La corsa della classifica: un campo in prospettiva, quattro caschi, una linea
 * per ogni vittoria. Chi chiude primo entra in end zone. Solo disegno e
 * movimento (transform e opacity): chi e' avanti lo decide classifica.js.
 */
import { cascoSVG } from './casco-svg.js?v=18';
import { TEAM_PALETTE, TEAM_LOGOS, teamPaletteVars } from '../data/team-config.js?v=538';

const FERMO = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const FESTA_HTML = '<div class="cc-festa" aria-hidden="true"></div><div class="cc-fascia" aria-hidden="true"><div><img alt=""><p><small></small><strong></strong></p></div></div>';

/** La fascia obliqua che attraversa la scena: nuova prima, arrivo, campione. */
export function fasciaSu(box, { key, nome }, occhiello, testo, ms) {
    const f = box.querySelector('.cc-fascia');
    f.style.cssText = teamPaletteVars(key);
    f.querySelector('img').src = TEAM_LOGOS[nome];
    f.querySelector('small').textContent = occhiello; f.querySelector('strong').textContent = testo;
    const A = 'polygon(0 0,0 0,-14% 100%,-14% 100%)', B = 'polygon(0 0,114% 0,100% 100%,-14% 100%)', C = 'polygon(114% 0,114% 0,100% 100%,100% 100%)';
    const o = { duration: ms, easing: 'linear', fill: 'both' }, e = 'cubic-bezier(.7,0,.2,1)';
    f.getAnimations({ subtree: true }).forEach(a => a.cancel());
    f.animate([{ clipPath: A, easing: e }, { clipPath: B, offset: 300 / ms }, { clipPath: B, offset: 1 - 260 / ms, easing: e }, { clipPath: C }], o);
    f.firstElementChild.animate([{ transform: 'translateX(-14%)', easing: 'cubic-bezier(.1,.8,.2,1)' }, { transform: 'translateX(-1%)', offset: 380 / ms }, { transform: 'translateX(3%)' }], o);
    if (!FERMO()) box.animate([{ transform: 'none' }, { transform: 'scale(1.018)', offset: .25 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
}
/** Coriandoli nei colori della squadra. */
export function festaSu(box, key) {
    if (FERMO()) return;
    const p = TEAM_PALETTE[key], col = [p.identity, p.bright, p.secondary, '#fff'], q = box.querySelector('.cc-festa'), H = box.clientHeight, r = Math.random;
    q.innerHTML = Array.from({ length: box.clientWidth < 560 ? 40 : 80 }, (_, i) => `<i style="left:${r() * 100}%;background:${col[i % 4]}"></i>`).join('');
    [...q.children].forEach(e => {
        e.animate([{ transform: 'translate3d(0,-20px,0) rotate(0)' }, { transform: `translate3d(${(r() - .5) * 160}px,${H + 30}px,0) rotate(${(r() - .5) * 1400}deg) rotateX(${r() * 900}deg)` }],
            { duration: 1500 + r() * 1700, delay: r() * 700, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'both' }).finished.then(() => e.remove()).catch(() => { });
    });
}

/** `squadre`: [{ name, nome, key }]. `st`: la stagione di preparaStagione. */
export function montaCampo(box, st, squadre, max) {
    const chiusa = st.giocate === st.tot;
    const linee = max + (chiusa ? 1 : 2);          // l'ultima e' la goal line
    const tot = linee + 1.7;                       // piu' l'end zone
    let via = .9;                                  // quanto campo c'e' prima della partenza
    box.innerHTML = `<div class="cc-dietro" aria-hidden="true"><span></span></div>
        <svg class="cc-prato" aria-hidden="true"></svg>
        <div class="cc-piste" aria-hidden="true">${squadre.map(s => `
            <div class="cc-scia" style="${teamPaletteVars(s.key)}"></div>`).join('')}${squadre.map((s, i) => `
            <div class="cc-casco" style="${teamPaletteVars(s.key)}">
                <i class="cc-ombra"></i><i class="cc-vento"></i>
                <div class="cc-corpo">${cascoSVG(s.key, `cc-${i}`)}</div>
                <b class="cc-rec"></b><em class="cc-punti"></em>
            </div>`).join('')}</div>
        ${FESTA_HTML}`;
    const $ = (q) => box.querySelector(q), scie = [...box.querySelectorAll('.cc-scia')], caschi = [...box.querySelectorAll('.cc-casco')];
    let W = 0, H = 0, ora = null;

    // u = vittorie (0 = partenza), d = 0 lontano … 1 vicino
    const scala = (d) => .66 + .34 * d;
    const px = (u, d) => W / 2 + ((u + via) / (tot + via) - .5) * W * 1.03 * scala(d);
    const py = (d) => H * (.4 + .53 * (d ** 1.12));
    const corsia = (i) => (i + .5) / 4;

    function prato() {
        W = box.clientWidth; H = box.clientHeight;
        if (!W) return;
        via = W < 560 ? 1.7 : .9;
        const quad = (a, b, c, d) => `M${px(a, c)} ${py(c)}L${px(b, c)} ${py(c)}L${px(b, d)} ${py(d)}L${px(a, d)} ${py(d)}Z`;
        const s = $('.cc-prato'); s.setAttribute('viewBox', `0 0 ${W} ${H}`);
        let h = `<path class="e0" d="${quad(-via, linee, 0, 1)}"/>`;
        for (let u = 0; u < linee; u += 2) h += `<path class="e1" d="${quad(u, u + 1, 0, 1)}"/>`;
        h += `<path class="ez" d="${quad(linee, tot, 0, 1)}"/>`;
        for (let u = 0; u <= linee; u++) h += `<path class="l${u % 5 && u !== linee ? '' : ' forte'}" d="M${px(u, 0)} ${py(0)}L${px(u, 1)} ${py(1)}"/>`;
        for (const d of [.25, .5, .75]) for (let u = 0; u < linee; u++) h += `<path class="h" d="M${px(u + .4, d)} ${py(d)}L${px(u + .6, d)} ${py(d)}"/>`;
        h += `<path class="bordo" d="${quad(-via, tot, 0, 1)}"/>`;
        const passo = W < 560 ? 5 : 1;
        for (let u = 0; u < linee; u++) if (!(u % passo)) h += `<text x="${px(u, 1)}" y="${py(1) + 18}">${u}${u === 0 ? ' wins' : ''}</text>`;
        s.innerHTML = h;
        const lato = Math.min(H * .29, W * .155);
        squadre.forEach((_, i) => {
            const d = corsia(i), k = scala(d), c = caschi[i], t = scie[i];
            c.style.cssText += `;--l:${lato * k}px;top:${py(d)}px;z-index:${i + 5}`;
            t.style.cssText += `;top:${py(d)}px;height:${H * .062 * k}px;left:${px(-via, d)}px;width:${W}px`;
        });
        if (ora) metti(ora, false);
    }
    function metti(c, anima) {
        const pf = c.righe.map(t => t.pf), lo = Math.min(...pf), hi = Math.max(...pf);
        box.classList.toggle('is-ferma', !anima);
        squadre.forEach((s, i) => {
            const t = c.righe.find(x => x.name === s.name), d = corsia(i);
            // a pari vittorie davanti sta chi ha piu' punti, come in classifica
            let u = c.w ? t.w + .55 * (hi > lo ? (t.pf - lo) / (hi - lo) : 0) : 0;
            if (chiusa && c.w === st.tot && t.posto === 1) u = linee + .85;
            const x = px(u, d);
            caschi[i].style.transform = `translate3d(${x}px,0,0)`;
            scie[i].style.transform = `scaleX(${Math.max(0, x - px(-via, d)) / W})`;
            caschi[i].classList.toggle('is-fondo', t.w >= max);   // sul telefono il record uscirebbe dal bordo
            caschi[i].querySelector('.cc-rec').textContent = c.w ? `${t.w}–${t.l}` : '';
            caschi[i].classList.toggle('is-primo', c.w > 0 && t.posto === 1);
            if (!anima || !c.w) return;
            const g = t.striscia[c.w - 1], corpo = caschi[i].querySelector('.cc-corpo');
            if (g.stato === 'v') {
                corpo.animate([{ transform: 'none' }, { transform: 'translateY(-16%) rotate(9deg)', offset: .3 }, { transform: 'translateY(0) rotate(5deg)', offset: .55 }, { transform: 'translateY(-7%) rotate(3deg)', offset: .75 }, { transform: 'none' }], { duration: 560, easing: 'ease-out' });
                caschi[i].querySelector('.cc-vento').animate([{ opacity: 0, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'none', offset: .35 }, { opacity: 0, transform: 'scaleX(.5) translateX(-40%)' }], { duration: 560 });
                const p = caschi[i].querySelector('.cc-punti'); p.textContent = g.mio.toFixed(1);
                p.animate([{ opacity: 0, transform: 'translate(-50%,40%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%,0) scale(1)', offset: .25 }, { opacity: 1, transform: 'translate(-50%,-15%)', offset: .7 }, { opacity: 0, transform: 'translate(-50%,-60%)' }], { duration: 760 });
            } else corpo.animate([{ transform: 'none' }, { transform: 'translateX(-5%) rotate(-7deg)', offset: .3 }, { transform: 'translateX(2%) rotate(2deg)', offset: .65 }, { transform: 'none' }], { duration: 480 });
        });
        const arrivo = chiusa && c.w === st.tot, primo = c.righe[0];
        const chi = squadre.find(s => s.name === primo.name);
        box.classList.toggle('is-arrivo', arrivo);
        box.style.setProperty('--vince', TEAM_PALETTE[chi.key].identity);
        const n = $('.cc-dietro span'); n.textContent = !c.w ? 'Kickoff' : arrivo ? 'Final' : `Week ${c.w}`;
        if (anima) n.animate([{ transform: 'translateY(22%) scale(1.06)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }

    const di = (riga) => squadre.find(s => s.name === riga.name);
    const fascia = (riga, occhiello, testo, ms) => fasciaSu(box, di(riga), occhiello, testo, ms);
    const festa = (riga) => festaSu(box, di(riga).key);

    const ro = new ResizeObserver(() => { if (!box.isConnected) return ro.disconnect(); if (box.clientWidth !== W || box.clientHeight !== H) prato(); });
    ro.observe(box);
    prato();
    return {
        vai(c, anima) { ora = c; metti(c, anima && !FERMO()); },
        fascia, festa,
        zitta() { box.getAnimations({ subtree: true }).forEach(a => { if (!(a instanceof CSSTransition)) a.cancel(); }); $('.cc-festa').innerHTML = ''; },
    };
}
