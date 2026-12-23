/**
 * La sala dei campioni, in fondo alla home: una nicchia per stagione, in ordine,
 * col trofeo illuminato nel colore di chi l'ha vinto. La stagione in corso ha
 * già la sua, vuota e al buio. Si tocca una nicchia e sotto si legge quella
 * finale: punteggio, avversaria, miglior titolare della vincitrice.
 *
 * Nella parete stanno le ultime `POSTI` stagioni. Il selettore in alto a
 * sinistra passa all'albo completo: tutti i campioni dal primo, in colonna
 * come sulla tavola di Wimbledon.
 *
 * Qui solo disegno e scelta: i dati li prepara `cardChampions` in home.js.
 * CSS `.sala-*` in main.css.
 */

import { logoSB } from './teca.js?v=5';
import { sbEdition, toRoman } from './sb-logo-svg.js?v=15';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const punti = (n) => Number(n).toFixed(1);

const nicchia = (f, i, scelta) => `
    <button type="button" class="sala-nicchia${f.win ? '' : ' is-vuota'}" role="tab" id="sala-tab-${f.year}"
            aria-controls="sala-finale-${f.year}" aria-selected="${i === scelta}" tabindex="${i === scelta ? 0 : -1}"
            aria-label="${f.year}, ${f.win ? esc(f.win.name) : 'not decided yet'}" style="${f.win?.vars || ''};--i:${i}">
        <span class="sala-arco">
            ${f.win ? '<img class="sala-coppa" src="Superbowl-logo/lombardi.webp" alt="" loading="lazy">' : ''}
            <span class="sala-base">${f.win ? `<img src="${f.win.logo}" alt="" style="scale:${f.win.scala}">` : ''}</span>
        </span>
        <span class="sala-anno">${f.year}</span>
    </button>`;

function finale(f, i, scelta) {
    const nome = `Super Bowl ${toRoman(sbEdition(f.year))}`;
    const testo = f.win ? `
            <p class="sala-nome">${esc(f.win.name)}</p>
            <p class="sala-titolo">${f.titolo}</p>` : `
            <p class="sala-nome">Still empty</p>
            <p class="sala-titolo">The ${f.year} champion goes here after ${nome}.</p>`;
    return `
    <div class="sala-finale" role="tabpanel" id="sala-finale-${f.year}" aria-labelledby="sala-tab-${f.year}"
         data-anno="${f.year}" style="${f.win?.vars || ''}" ${i === scelta ? '' : 'inert'}>
        <div class="sala-logo" role="img" aria-label="${nome}"></div>
        <div class="sala-chi">${testo}</div>
        ${f.lose ? `
        <dl class="sala-punti">
            <div class="is-win"><dt>${esc(f.win.name)}</dt><dd>${punti(f.win.score)}</dd></div>
            <div><dt>${esc(f.lose.name)}</dt><dd>${punti(f.lose.score)}</dd></div>
        </dl>` : ''}
        ${f.top ? `
        <div class="sala-top">${f.top.avatar}
            <span><b>${esc(f.top.name)}</b><small>Champions' top scorer, ${punti(f.top.pts)} pts</small></span>
        </div>` : ''}
    </div>`;
}

/** Quante nicchie reggono sul telefono prima di diventare illeggibili. */
const POSTI = 8;

/** L'albo: si legge in colonna, e le righe libere aspettano i prossimi nomi. */
function alboHTML(vinte) {
    const n = vinte.length;
    const colonne = n <= 12 ? 2 : n <= 24 ? 3 : 4;
    const righe = Math.max(5, Math.ceil(n / colonne));
    const posti = colonne * righe;
    const riga = (f) => f
        ? `<li><span class="sala-albo-anno">${f.year}</span><img src="${f.win.logo}" alt="" loading="lazy" style="scale:${f.win.scala}"><span class="sala-albo-nome">${esc(f.win.name)}</span></li>`
        : '<li aria-hidden="true"></li>';
    return `<ol class="sala-albo" data-vista="albo" inert
        style="--colonne:${colonne};--righe:${righe};--righe-tel:${Math.ceil(posti / 2)}">${Array.from({ length: posti }, (_, i) => riga(vinte[i])).join('')}</ol>`;
}

/**
 * `tutte`, dalla più vecchia: { year, win: { name, logo, scala, vars, score },
 * lose: { name, score }, top: { name, pts, avatar }, titolo }. Senza `win` la
 * nicchia è vuota.
 */
export function salaHTML(tutte) {
    const finali = tutte.slice(-POSTI);
    const scelta = finali.findLastIndex(f => f.win);
    return `
    <div class="mc-seg sala-selettore" role="group" aria-label="View">
        <button type="button" class="mc-seg-btn is-active" data-sala="trofei" aria-pressed="true">Trophies</button>
        <button type="button" class="mc-seg-btn" data-sala="albo" aria-pressed="false">Full list</button>
    </div>
    <div class="sala" style="--n:${finali.length}">
        <div class="sala-trofei" data-vista="trofei">
            <div class="sala-parete" role="tablist" aria-label="Champions by season">${finali.map((f, i) => nicchia(f, i, scelta)).join('')}</div>
            <div class="sala-racconto">${finali.map((f, i) => finale(f, i, scelta)).join('')}</div>
        </div>
        ${alboHTML(tutte.filter(f => f.win))}
    </div>`;
}

export function montaSala(root) {
    const sala = root.querySelector('.sala');
    if (!sala) return;
    const tabs = [...sala.querySelectorAll('.sala-nicchia')];
    const pannelli = [...sala.querySelectorAll('.sala-finale')];
    const card = sala.closest('.mosaic-card');

    const scegli = (i) => {
        tabs.forEach((t, k) => {
            t.setAttribute('aria-selected', String(k === i));
            t.tabIndex = k === i ? 0 : -1;
        });
        pannelli.forEach((p, k) => { p.inert = k !== i; });
        // la luce della sala prende il colore del campione scelto
        card.style.setProperty('--sala-luce', tabs[i].style.getPropertyValue('--tc') || 'transparent');
        // il logo dell'edizione è un SVG pesante: si disegna la prima volta che serve
        const logo = pannelli[i].querySelector('.sala-logo');
        if (!logo.firstChild) logo.innerHTML = logoSB(pannelli[i].dataset.anno, 'sala');
    };

    tabs.forEach((t, i) => t.addEventListener('click', () => scegli(i)));
    sala.querySelector('.sala-parete').addEventListener('keydown', (e) => {
        const ora = tabs.indexOf(document.activeElement);
        const va = { ArrowLeft: ora - 1, ArrowRight: ora + 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (ora < 0 || va == null) return;
        e.preventDefault();
        const i = (va + tabs.length) % tabs.length;
        scegli(i);
        tabs[i].focus();
    });

    const bottoni = [...card.querySelectorAll('[data-sala]')];
    bottoni.forEach(b => b.addEventListener('click', () => {
        const vista = b.dataset.sala;
        card.classList.toggle('is-albo', vista === 'albo');
        bottoni.forEach(x => {
            x.classList.toggle('is-active', x === b);
            x.setAttribute('aria-pressed', String(x === b));
        });
        sala.querySelectorAll('[data-vista]').forEach(v => { v.inert = v.dataset.vista !== vista; });
    }));
    scegli(tabs.findIndex(t => t.getAttribute('aria-selected') === 'true'));
}
