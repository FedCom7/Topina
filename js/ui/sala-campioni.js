/**
 * La sala dei campioni, in fondo alla home: una piccola teca per stagione, in ordine, col suo trofeo
 * (modellato in Blender, girevole.js) e un LED in alto nel colore del campione, che lo illumina (`.sala-luce`:
 * la stessa sagoma del trofeo, colorata dall'alto). Quella scelta e' accesa in pieno. La stagione in corso ha
 * gia' la sua, vuota e spenta. Sotto si legge la finale scelta: punteggio, avversaria, titolo e miglior titolare.
 *
 * Nella fila stanno le ultime `POSTI` stagioni. Il selettore passa all'albo completo: tutti i campioni
 * sulla tavola verde e oro di Wimbledon, e la card intera diventa quella tavola (`.is-albo`).
 *
 * Qui solo disegno e scelta: i dati li prepara `cardChampions` in home.js.
 * CSS `.sala-*` in main.css.
 */

import { fermaDi, MODELLATI } from './girevole.js?v=10';
import { sbEdition, toRoman } from './sb-logo-svg.js?v=15';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const punti = (n) => Number(n).toFixed(1);

const foto = (y) => (y <= MODELLATI ? fermaDi(`t${y}`) : 'Superbowl-logo/lombardi.webp');

const nicchia = (f, i, scelta) => `
    <button type="button" class="sala-nicchia${f.win ? '' : ' is-vuota'}" role="tab" id="sala-tab-${f.year}"
            aria-controls="sala-finale-${f.year}" aria-selected="${i === scelta}" tabindex="${i === scelta ? 0 : -1}"
            aria-label="${f.year}, ${f.win ? esc(f.win.name) : 'not decided yet'}" style="${f.win?.vars || ''};--i:${i}">
        <span class="sala-vano">${f.win ? `<img class="sala-coppa" src="${foto(f.year)}" alt="" loading="lazy"><i class="sala-luce" style="-webkit-mask-image:url('${foto(f.year)}');mask-image:url('${foto(f.year)}')"></i>` : ''}</span>
        <span class="sala-anno">${f.year}</span>
    </button>`;

/**
 * La finale: la testata di una partita in Game Day (`heroHTML` di gameday-scena.js, stesse classi `.gd-*`), piu'
 * sottile e senza caschi. Chi ha vinto sta a sinistra. Tutto quello che c'e' da sapere sta qui dentro: quale Super Bowl,
 * quale titolo era e il miglior titolare di chi ha vinto.
 */
function finale(f, i, scelta) {
    const nome = `Super Bowl ${toRoman(sbEdition(f.year))}`, [a, h] = f.lati || [];
    const meta = (t, l) => `<div class="gd-meta gd-meta--${l}">${t.key ? `<i style="-webkit-mask-image:url('images/filigrana/${t.key}.webp');mask-image:url('images/filigrana/${t.key}.webp')"></i>` : ''}</div>`;
    const lato = (t, l, nota) => `<div class="gd-sq gd-sq--${l}"><h3>${esc(t.name)}</h3><p>${esc(nota)}</p></div>
            <strong class="gd-punti gd-punti--${l}">${punti(t.score)}</strong>`;
    const dentro = a ? `${meta(h, 'h')}${meta(a, 'a')}
            ${lato(a, 'a', f.titolo)}${lato(h, 'h', 'Runner-up')}
            <div class="gd-mid"><span>${nome}</span><b>Final</b><span>${f.year}</span></div>
            ${f.top ? `<div class="sala-top">${f.top.avatar}<span><b>${esc(f.top.name)}</b><small>Champions' top scorer</small></span><strong>${punti(f.top.pts)}<small> pts</small></strong></div>` : ''}`
        : `<div class="gd-mid"><span>${nome}</span><b>${f.win ? esc(f.win.name) : 'Still empty'}</b><span>${f.win ? esc(f.titolo) : `The ${f.year} champion goes here`}</span></div>`;
    return `
    <div class="sala-finale" role="tabpanel" id="sala-finale-${f.year}" aria-labelledby="sala-tab-${f.year}"
         data-anno="${f.year}" ${i === scelta ? '' : 'inert'}>
        <section class="gd-hero sala-partita ${a ? 'is-post vince-a' : 'is-attesa'}"${a ? ` style="--a:${a.colore || '#3b3e45'};--h:${h.colore || '#3b3e45'}"` : ''}>
            ${dentro}
        </section>
    </div>`;
}

/** Quante nicchie reggono sul telefono prima di diventare illeggibili. */
const POSTI = 8;

/** L'albo: la tavola d'onore del Centre Court, un rigo per anno dal piu' recente, tutti allo stesso peso. */
function alboHTML(vinte) {
    return `<ol class="mc-trophy-plate" data-vista="albo" inert>${[...vinte].reverse().map((f, i) =>
        `<li class="mc-trophy-row" style="--ri:${i}"><span class="mc-trophy-year">${f.year}</span><span class="mc-trophy-team">${esc(f.win.name)}</span></li>`).join('')}</ol>`;
}

/**
 * `tutte`, dalla più vecchia: { year, win: { name, vars },
 * lati: [chi ha vinto, chi ha perso] = { key, name, colore, score }, top: { name, pts, avatar }, titolo }. Senza `win` la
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
    // il selettore sta nell'angolo in alto a destra della card: fuori da `.mc-body`, che se no lo tiene per se'
    card.querySelector('.mc-body')?.before(card.querySelector('.sala-selettore'));

    const scegli = (i) => {
        tabs.forEach((t, k) => {
            t.setAttribute('aria-selected', String(k === i));
            t.tabIndex = k === i ? 0 : -1;
        });
        pannelli.forEach((p, k) => { p.inert = k !== i; });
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
