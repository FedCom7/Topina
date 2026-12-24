/**
 * La pagina Standings (CSS `.cl-*`): in cima la corsa sul campo (corsa-campo.js),
 * sotto i quattro numeri giganti stanno fermi e le
 * card delle squadre ci scorrono accanto cambiando giornata; sotto, cosa
 * c'e' in palio. I conti in js/data/classifica.js.
 */
import { preparaStagione, classificaAl } from '../data/classifica.js?v=4';
import { teamAbbr, teamNameHTML } from '../data.js?v=600';
import { TEAM_KEYS, TEAM_LOGOS, teamPaletteVars } from '../data/team-config.js?v=539';
import { montaCampo } from './corsa-campo.js?v=19';
import { squadraPreferita } from '../utils/preferenze.js?v=2';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';

export const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="p" d="M7 4.5v15l12.5-7.5z"/><path class="s" d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>';
const PASSO = 700;                         // ms a giornata col tasto play
const chiave = (nome) => TEAM_KEYS[nome];
const n2 = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n1 = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const rec = (t) => `${t.w}–${t.l}`;
const pct = (p) => (p <= 0 ? '–' : p < .01 ? '<1%' : p > .99 && p < 1 ? '>99%' : `${Math.round(p * 100)}%`);
const ORD = ['', '1st', '2nd', '3rd', '4th'];
const sq = (t) => `<b style="${teamPaletteVars(chiave(t.nome))};color:var(--team-bright)">${t.nome}</b>`;

/** Disegna la pagina dentro `box`. `opz.parti` (banco) spegne i pezzi, `opz.auto`
 *  fa partire da sola la corsa della stagione. */
export function montaClassifica(box, data, year, opz = {}) {
    const st = preparaStagione(data, year);
    const parti = { corsa: true, palio: true, finale: true, ...opz.parti };
    if (!parti.finale) st.finale = null;
    if (!st.gg[0].partite.length) { box.innerHTML = '<div class="empty-state"><p class="empty-state-text">Data not available</p></div>'; return () => { }; }
    const fine = st.giocate, fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = fine, timer = 0, campo = null;

    box.innerHTML = `
    <div class="cl is-entra">
        ${parti.corsa && fine > 1 ? '<div class="cc"></div>' : ''}
        <div class="cl-griglia">
            <div class="cl-numeri" aria-hidden="true">${[1, 2, 3, 4].map(n => `<span class="st-rank-number" style="--i:${n}">${n}</span>`).join('')}</div>
            <div class="cl-card"></div>
        </div>
        <div class="cl-sotto">
            ${parti.palio ? '<section class="cl-blocco" data-b="palio"></section>' : ''}
        </div>
    </div>`;
    let barra = null;
    if (parti.corsa && fine > 1) {
        barra = document.createElement('div'); barra.className = 'cl-corsa';
        barra.innerHTML = corsaHTML(st, fine);
        (opz.barra || box.querySelector('.cl')).prepend(barra);
    }
    const pista = box.querySelector('.cl-card'), numeri = [...box.querySelectorAll('.cl-numeri span')];
    const el = new Map(), ultima = classificaAl(st, fine);
    ultima.righe.forEach((t, i) => {
        const d = document.createElement('article');
        d.className = `cl-sq${chiave(t.nome) === squadraPreferita() ? ' is-mia' : ''}`;
        d.style.cssText = `${teamPaletteVars(chiave(t.nome))};--i:${i + 1}`;
        el.set(t.name, d);
    });
    setTimeout(() => box.querySelector('.cl')?.classList.remove('is-entra'), 1700);
    if (parti.corsa && fine > 1) {
        // corsie in ordine fisso: mettendole in classifica direbbero gia' chi vince
        const fila = ['capi', 'lasers', 'oscurus', 'sommo'].map(k => ultima.righe.find(t => chiave(t.nome) === k)).filter(Boolean);
        campo = montaCampo(box.querySelector('.cc'), st, fila.map(t => ({ name: t.name, nome: t.nome, key: chiave(t.nome) })), Math.max(...ultima.righe.map(t => t.w)));
    }

    function disegna(anima) {
        const c = classificaAl(st, w), mosso = anima && !fermo;
        const prima = new Map([...el].map(([k, d]) => [k, d.isConnected ? { y: d.getBoundingClientRect().top, r: d.querySelector('.cl-record')?.textContent } : null]));
        c.righe.forEach((t, i) => {
            const d = el.get(t.name);
            d.innerHTML = cardHTML(t, w, st);
            pista.append(d);
        });
        box.querySelector('.cl').classList.toggle('is-gioco', !!mosso);
        if (mosso) c.righe.forEach((t, i) => {
            const d = el.get(t.name), p = prima.get(t.name);
            if (!p) return;
            const dy = p.y - d.getBoundingClientRect().top;
            if (p.r !== rec(t)) d.querySelector('.cl-record').animate([{ transform: 'translateY(-35%) scale(1.18)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.2,1)' });
            if (Math.abs(dy) < 2) return;
            const su = dy > 0;                 // chi sale passa davanti, piu' grande e con la luce addosso
            d.style.zIndex = su ? 3 : 1;
            d.animate(su
                ? [{ transform: `translate(0,${dy}px)` }, { transform: `translate(14px,${dy * .55}px) scale(1.035)`, offset: .35 }, { transform: 'none' }]
                : [{ transform: `translate(0,${dy}px)`, filter: 'brightness(1)' }, { transform: `translate(-10px,${dy * .5}px) scale(.97)`, filter: 'brightness(.55)', offset: .4 }, { transform: 'none', filter: 'brightness(1)' }],
            { duration: 620, easing: 'cubic-bezier(.45,0,.15,1)' });
            if (su) {
                d.querySelector('.cl-lampo').animate([{ transform: 'translateX(-110%) skewX(-18deg)' }, { transform: 'translateX(330%) skewX(-18deg)' }], { duration: 720, delay: 120, easing: 'ease-out' });
                numeri[i].animate([{ transform: 'none' }, { transform: 'scale(1.13)' }, { transform: 'none' }], { duration: 480, delay: 260, easing: 'ease-out' });
            }
        });
        campo?.vai(c, anima);
        const q = box.querySelector('[data-b="palio"]'); if (q) q.innerHTML = palioHTML(c, st);
        const r = barra?.querySelector('input');
        if (r) {
            r.value = w; r.setAttribute('aria-valuetext', `After week ${w}`);
            barra.style.setProperty('--q', (w - 1) / (st.tot - 1));
            barra.querySelector('output').textContent = w === st.tot ? 'Final' : `Week ${w}`;
        }
    }

    /* La corsa: una giornata dopo l'altra. Quando cambia la prima il campo si
       prende il tempo di dirlo; dalla terza in poi, prima cambia ogni settimana. */
    const tasto = barra?.querySelector('.cl-play');
    const ferma = () => { clearTimeout(timer); timer = 0; tasto?.classList.remove('is-via'); tasto?.setAttribute('aria-label', 'Play the season'); };
    function passo() {
        if (!box.isConnected) return ferma();
        const prima = w ? classificaAl(st, w).righe[0].name : null;
        w++;
        disegna(true);
        const capo = classificaAl(st, w).righe[0];
        if (w >= fine) {
            ferma();
            if (campo && w === st.tot) timer = setTimeout(() => { timer = 0; campo.fascia(capo, `First place, ${rec(capo)}`, capo.nome, 2600); campo.festa(capo); }, 620);
            return;
        }
        const cambio = campo && w >= 3 && prima && prima !== capo.name;
        if (cambio) campo.fascia(capo, 'New leader', capo.nome, 1250);
        timer = setTimeout(passo, cambio ? PASSO + 850 : PASSO);
    }
    function avvia() {
        ferma(); campo?.zitta();
        w = 0;
        campo?.vai({ w: 0, righe: classificaAl(st, 1).righe }, false);
        const r = barra?.querySelector('input');
        if (r) { r.value = 1; barra.style.setProperty('--q', 0); barra.querySelector('output').textContent = 'Kickoff'; }
        tasto?.classList.add('is-via'); tasto?.setAttribute('aria-label', 'Pause');
        timer = setTimeout(passo, 650);
    }
    tasto?.addEventListener('click', () => {
        if (tasto.classList.contains('is-via')) return ferma();
        if (w >= fine) return avvia();
        tasto.classList.add('is-via'); tasto.setAttribute('aria-label', 'Pause');
        passo();
    });
    barra?.querySelector('input')?.addEventListener('input', (e) => {
        ferma(); campo?.zitta();
        const v = Math.min(+e.target.value, fine);
        e.target.value = v;
        if (v !== w) { w = v; disegna(true); }
    });
    bindTooltipRicco(box);
    // le card si inclinano appena verso il puntatore, il logo dietro si sposta al contrario
    if (matchMedia('(hover: hover)').matches && !fermo) pista.addEventListener('pointermove', (e) => {
        const d = e.target.closest('.cl-sq'); if (!d) return;
        const r = d.getBoundingClientRect();
        d.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5).toFixed(3));
        d.style.setProperty('--my', ((e.clientY - r.top) / r.height - .5).toFixed(3));
    });
    disegna(false);
    if (opz.auto && campo && !fermo) timer = setTimeout(avvia, 900);
    return () => { ferma(); campo?.zitta(); };
}

const corsaHTML = (st, fine) => `
    <button type="button" class="cl-play" aria-label="Play the season">${PLAY_SVG}</button>
    <output></output>
    <input type="range" min="1" max="${st.tot}" step="1" value="${fine}" aria-label="Week" style="--fine:${(fine - 1) / (st.tot - 1)}">`;

function strisciaHTML(t, w) {
    return `<div class="cl-striscia">${t.striscia.map(g => {
        if (g.stato === 'vuota') return `<i class="is-vuota"${g.contro && g.futura ? ttAttr({ occhiello: `Week ${g.w}`, titolo: `vs ${g.contro}`, linee: ['Not played yet'] }) : ''}></i>`;
        const esito = g.stato === 'v' ? 'Won' : g.stato === 'p' ? 'Lost' : 'Tied';
        return `<i class="is-${g.stato}${g.w === w ? ' is-ora' : ''}" style="--t:${g.w}"${ttAttr({ occhiello: `Week ${g.w}`, titolo: `${esito} ${n2(g.mio)} – ${n2(g.suo)}`, linee: [`vs ${g.contro}`] })}><u></u></i>`;
    }).join('')}</div>`;
}

function cardHTML(t, w, st) {
    const k = chiave(t.nome), tipo = t.streak[0] === 'W' ? 'w' : t.streak[0] === 'L' ? 'l' : 't';
    const mossa = t.mossa > 0 ? `<span class="cl-mossa is-su" title="Up from ${ORD[t.posto + t.mossa]}">▲ ${t.mossa}</span>`
        : t.mossa < 0 ? `<span class="cl-mossa is-giu" title="Down from ${ORD[t.posto + t.mossa]}">▼ ${-t.mossa}</span>` : '';
    const fine = t.fine === 1 ? '<span class="cl-fine is-campione"><img class="cl-coppa" src="Superbowl-logo/lombardi.webp" alt="">Super Bowl champion</span>'
        : t.fine ? `<span class="cl-fine">Finished ${ORD[t.fine]} after the playoffs</span>` : '';
    return `
        <div class="cl-fondo" aria-hidden="true"><img src="${TEAM_LOGOS[t.nome]}" alt=""><i class="cl-lampo"></i></div>
        <div class="cl-testa">
            <h2 class="cl-nome"><a href="#team-${k}">${teamNameHTML(t.nome)}</a></h2>${mossa}${fine}
        </div>
        <strong class="cl-record">${rec(t)}</strong>
        <dl class="cl-dati">
            <div><dt>Behind 1st</dt><dd>${t.posto === 1 ? '–' : t.dietro ? `${t.dietro} ${t.dietro === 1 ? 'game' : 'games'}` : 'Level'}</dd></div>
            <div><dt>Points per game</dt><dd>${n1(t.pfg)}</dd></div>
            <div><dt>Allowed per game</dt><dd>${n1(t.pag)}</dd></div>
            <div><dt>Streak</dt><dd class="is-${tipo}">${t.streak}</dd></div>
        </dl>
        ${strisciaHTML(t, w)}`;
}

function palioHTML(c, st) {
    if (!c.prob) return '';
    const r = c.righe, P = (t) => c.prob[t.name], chiusa = c.w === st.tot;
    const su = (k) => r.reduce((a, b) => (k(b) > k(a) ? b : a));
    // a regular season finita il resto si vede nella Playoff Picture
    if (chiusa) return '<a class="cl-avanti" href="#playoffs">Road to the Super Bowl ›</a>';
    const a = su(t => P(t).posti[0]), p = P(a).posti[0];
    const risposta = p >= 1 ? `${sq(a)} will finish first, whatever happens.` : `${sq(a)} finishes first ${pct(p)} of the time from here.`;
    const cella = (p, on = true) => `<td class="cl-p" style="--p:${on ? p : 0}">${pct(p)}</td>`;
    return `<h3>What is at stake?</h3>
        <p class="cl-risposta">${risposta}</p>
        <div class="cl-scorri"><table class="cl-palio">
            <thead><tr><th scope="col"></th>${[1, 2, 3, 4].map(n => `<th scope="col">${ORD[n]}</th>`).join('')}<th scope="col">Super Bowl</th><th scope="col">Title</th></tr></thead>
            <tbody>${r.map(t => `<tr style="${teamPaletteVars(chiave(t.nome))}"><th scope="row"><span class="cl-lungo">${t.nome}</span><span class="cl-corto">${teamAbbr(t.nome)}</span></th>${P(t).posti.map(p => cella(p)).join('')}${cella(P(t).sb)}${cella(P(t).titolo)}</tr>`).join('')}</tbody>
        </table></div>
        <p class="cl-nota">The rest of the season played 4,000 times from here. All four teams make the playoffs: 1st plays 4th, 2nd plays 3rd. Chances come from points per game only, and one game between these teams is close to a coin flip.</p>`;
}

