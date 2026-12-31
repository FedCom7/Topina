/**
 * Schedule (#schedule, #schedule/{anno}/{week}): il calendario con casa e
 * trasferta. Quattro guardaroba, una maglia appesa per giornata, e sotto le due
 * partite della giornata scelta nello stadio di chi gioca in casa. Le regole
 * stanno in js/data/calendario-casa.js.
 */
import { SEASONS_DESC, CURRENT_SEASON, fetchFantasyData, weeksWithPending, getSeasonConfig, displayName, processStandings, TEAM_ABBR } from '../data.js?v=601';
import { TEAM_KEYS, TEAM_PALETTE, TEAM_LOGO_SCALE } from '../data/team-config.js?v=539';
import { calendarioCasa } from '../data/calendario-casa.js?v=1';
import { uniformSVG, uniformsFor } from '../ui/uniform-svg.js?v=6';
import { cascoSVG } from '../ui/casco-svg.js?v=19';
import { disegnaDivisa, disegnaDavanti, disegnaInsegna, coloreLed } from '../ui/divisa-3d.js?v=15';
import { toppeDi, disegnaToppa } from '../ui/toppe.js?v=9';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { STADI } from './team.js?v=972';
import { modernTheme, modernLogoSVG } from '../ui/sb-logo-moderno.js?v=5';
import { sbEdition, toRoman } from '../ui/sb-logo-svg.js?v=15';

const $ = (id) => document.getElementById(id);
const NOME = Object.fromEntries(Object.entries(TEAM_KEYS).map(([n, k]) => [k, n]));
const SQUADRE = Object.keys(TEAM_PALETTE);
const CORTO = Object.fromEntries(SQUADRE.map(k => [k, NOME[k].split(' ')[0]]));
const SIGLA = Object.fromEntries(SQUADRE.map(k => [k, TEAM_ABBR[NOME[k]]]));
const logo = (k, rivalry) => `Team%20Logo/team_${k}${rivalry ? '_rivalry' : ''}.svg`;
const divisa = (k, id) => uniformsFor(k).find(u => u.id === id);
const nomeDivisa = (k, id) => (id === 'rush' ? `Rivalry: ${divisa(k, id).label}` : divisa(k, id).label);
const etichetta = (g) => ({ playoff: 'PO', superbowl: 'SB' }[g.tipo] || g.w);

let calendario = null, anno = '', giro = 0, pronta = false;
let classifica = [];        // le chiavi dalla prima all'ultima: il posto e' il seed dei playoff
/* Sul telefono si vedono TRE giornate, da quella attuale (`prima`) in poi, finche' non si chiedono tutte. */
const TRE = 3;
let prima = 0, tutte = false;
let campione = null;        // promessa: chi ha vinto il Super Bowl dell'anno prima, che porta l'etichetta d'oro

/* Sedici divise disegnate una volta sola: le maglie appese le richiamano con <use>. */
function modelli() {
    $('sch-modelli').innerHTML = `<div style="position:absolute;width:0;height:0;overflow:hidden">${SQUADRE.flatMap(k => uniformsFor(k).map(u =>
        uniformSVG({ team: k, ...u, number: anno.slice(-2), idPrefix: `sm-${k}-${u.id}` })
            .replace('class="uni-jersey"', `class="uni-jersey" id="sch-maglia-${k}-${u.id}"`))).join('')}</div>`;
}
const maglia = (k, id) => `<svg viewBox="50 330 880 1010" aria-hidden="true">
    <path class="sch-gruccia" d="M490 440V395c0-22 34-22 34-48 0-20-15-30-34-30M300 520L490 440 680 520"/>
    <use href="#sch-maglia-${k}-${id}"/></svg>`;

const partitaDi = (g, k) => g.partite.find(p => p.casa === k || p.ospite === k);

function rail() {
    const n = calendario.length;
    $('sch-rail').innerHTML = `<div class="sch-rail" style="--n:${n}">
        ${calendario.map((g, i) => `<button type="button" class="sch-sett" style="--w:${i + 1}" data-i="${i}" aria-label="${titoloGiornata(g)}">${etichetta(g)}</button>`).join('')}
        ${SQUADRE.map((k, r) => `
            <div class="sch-nome" style="--r:${r + 2}"><img src="${logo(k)}" alt="" width="34" height="34">${CORTO[k]}</div>
            <div class="sch-asta" style="--r:${r + 2}"></div>
            ${calendario.map((g, i) => {
                const p = partitaDi(g, k), casa = p.casa === k, altro = casa ? p.ospite : p.casa;
                const id = casa ? p.divisaCasa : p.divisaOspite;
                const dove = p.neutro ? 'vs' : casa ? 'vs' : 'at';
                return `<button type="button" class="sch-capo" style="--w:${i + 1};--r:${r + 2}" data-i="${i}"
                    aria-label="${titoloGiornata(g)}: ${CORTO[k]} ${dove} ${CORTO[altro]}, ${nomeDivisa(k, id)} uniform">${maglia(k, id)}<span class="sch-dove">${dove} ${SIGLA[altro]}</span></button>`;
            }).join('')}`).join('')}
    </div>${n > TRE ? '<button type="button" class="sch-tutte"></button>' : ''}`;
    finestra();
}
/** Segna le giornate fuori dalle tre; le nasconde solo il CSS del telefono. */
function finestra() {
    const box = $('sch-rail');
    box.querySelector('.sch-rail').classList.toggle('is-tutte', tutte);
    box.querySelectorAll('[data-i]').forEach(b => { const v = +b.dataset.i - prima; b.classList.toggle('sch-fuori', v < 0 || v >= TRE); b.style.setProperty('--v', v + 1); });
    const t = box.querySelector('.sch-tutte');
    if (t) { t.textContent = tutte ? 'Show fewer weeks' : `Show all ${calendario.length} weeks`; t.setAttribute('aria-expanded', tutte); }
}

const titoloGiornata = (g) => ({ rivalry: `Week ${g.w}, Rivalry Week`, playoff: 'Playoffs', superbowl: 'Super Bowl week' }[g.tipo] || `Week ${g.w}`);

/* L'armadietto della partita (divisa-3d.js): mobile e stoffa sono un render tinto coi colori di quella divisa,
   il casco e' quello del sito, girato finche' poggia da solo sul ripiano. I due caschi si guardano. */
function figura(k, id, prefisso, destra) {
    const u = divisa(k, id);
    const casco = cascoSVG({ shell: u.helmet.shell, mask: u.helmet.mask, logo: logo(k), scala: TEAM_LOGO_SCALE[k] }, prefisso, destra ? 'destra' : 'sinistra')
        .replace('rotate(10 280 212)', 'rotate(40 280 212)').replace(/viewBox="[^"]*"/, 'viewBox="92 28 376 316"');
    return `<div class="sch-figura" data-divisa="${k} ${id}" role="group" aria-label="${CORTO[k]} locker, ${nomeDivisa(k, id)} uniform" style="--led:${coloreLed(k)}">
        <i class="sch-nicchia"></i><canvas class="sch-mobile"></canvas><canvas class="sch-insegna"></canvas>${casco}
        <button type="button" class="sch-gira" aria-pressed="false" disabled aria-label="${CORTO[k]} jersey, show the front"><span class="sch-perno"><canvas></canvas><canvas></canvas></span><span class="sch-verso">${GIRO}<b>Front</b></span></button>
        <i class="sch-inciso" style="-webkit-mask-image:url('images/filigrana/${k}.webp');mask-image:url('images/filigrana/${k}.webp')"></i></div>`;
}
const GIRO = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5"/></svg>';
/** Tinge le divise a schermo; se il render non arriva restano quelle piatte. */
async function vesti(g) {
    const mio = giro, n = anno.slice(-2), pronte = [], figure = [...$('sch-giornata').querySelectorAll('.sch-figura')];
    for (const box of figure) {
        const [k, id] = box.dataset.divisa.split(' '), u = divisa(k, id);
        try {
            const riga = { home: 'Home', away: 'Away', alt: 'Alternate', rush: 'Rivalry' }[id];
            await Promise.all([disegnaDivisa({ mobile: box.querySelector('.sch-mobile'), retro: box.querySelector('.sch-perno canvas') }, { team: k, u, n }), disegnaInsegna(box.querySelector('.sch-insegna'), { team: k, n, riga })]);
            box.classList.add('is-pronta');
            pronte.push({ box, k, u });
        } catch (e) {
            console.warn('[schedule] divisa 3D:', e.message);
            box.outerHTML = uniformSVG({ team: k, ...u, number: n, idPrefix: `piatta-${k}`, label: `${CORTO[k]}, ${nomeDivisa(k, id)} uniform` });
        }
    }
    // poi le toppe e il davanti: serve il campione dell'anno prima, che puo' arrivare dopo
    const oro = await campione;
    if (mio !== giro) return;
    const toppe = {};
    for (const k of SQUADRE) {
        const p = partitaDi(g, k);
        if (!p) continue;
        const v = toppeDi({ k, altra: p.casa === k ? p.ospite : p.casa, anno: +anno, w: g.w, tipo: p.tipo, campione: oro });
        toppe[k] = (await Promise.all(v.map(async t => ({ ...t, tela: await disegnaToppa(t).catch(e => console.warn('[schedule] toppa:', t.id, e.message)) })))).filter(t => t.tela);
        const elenco = $('sch-giornata').querySelector(`.sch-toppe[data-k="${k}"]`);
        if (!elenco?.isConnected || mio !== giro) return;
        elenco.replaceChildren(...toppe[k].map(t => {
            const li = document.createElement('li'), c = document.createElement('canvas');
            c.width = c.height = 144; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t.tela, 0, 0, 144, 144);
            li.append(c, t.nome); return li;
        }));
    }
    const lega = await disegnaToppa({ id: 'lega' }).catch(() => null);
    for (const { box, k, u } of pronte) {
        if (!box.isConnected) return;
        const di = (dove) => toppe[k]?.find(t => t.dove === dove)?.tela, b = box.querySelector('.sch-gira');
        await disegnaDavanti(b.querySelectorAll('canvas')[1], { team: k, u, n, toppe: { lega: di('lega') || lega, capitano: di('capitano'), partita: di('partita') } });
        b.disabled = false;
    }
}
function gira(b) {
    const davanti = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', davanti);
    b.setAttribute('aria-label', `${b.getAttribute('aria-label').split(',')[0]}, show the ${davanti ? 'back' : 'front'}`);
    b.querySelector('b').textContent = davanti ? 'Back' : 'Front';
}

function partita(p, i) {
    const rivalry = p.tipo === 'rivalry';
    // semifinali e finalina nello stadio del seed piu' alto; il Super Bowl nella citta' del logo di quell'anno
    const sb = p.neutro && modernTheme(sbEdition(anno)), casa = STADI[p.casa] || `the home of ${CORTO[p.casa]}`, seed = classifica.indexOf(p.casa) + 1;
    const luogo = p.neutro ? `Super Bowl ${toRoman(sbEdition(anno))}${sb.city ? `, ${sb.city}` : ''}`
        : p.tipo === 'playoff' || p.tipo === 'third' ? `${p.tipo === 'third' ? 'Third place game' : 'Semifinal'} at ${casa}${seed ? `<small>${CORTO[p.casa]} host as the No. ${seed} seed</small>` : ''}` : `At ${casa}`;
    const sfondo = p.neutro ? `<div class="sch-citta" style="--c1:${sb.alto};--c2:${sb.medio};--c3:${sb.basso};--c4:${sb.vicino}">${modernLogoSVG({ year: anno, crop: true, idPrefix: 'sch-sb' })}</div>` : STADI[p.casa]
        ? `<img class="sch-foto" src="images/stadi/${p.casa}-s.webp" alt="">`
        : `<img class="sch-stemma" src="${logo(p.casa, rivalry)}" alt="">`;
    const lato = (k, id, mio, suo, u) => `<div class="sch-lato${p.giocata && mio < suo ? ' perde' : ''}">
        ${figura(k, id, `sp${i}-${u}`, u === 'o')}
        </div>`;
    const testo = (k, id, mio, suo) => `<div class="sch-lato${p.giocata && mio < suo ? ' perde' : ''}">
        <b>${NOME[k]}</b><small>${nomeDivisa(k, id)}</small>${p.giocata ? `<strong>${mio.toFixed(2)}</strong>` : ''}
        <ul class="sch-toppe" data-k="${k}" aria-label="Patches on the ${CORTO[k]} jersey"></ul></div>`;
    return `<article class="sch-partita" style="--ink:${TEAM_PALETTE[p.casa].ink}">${sfondo}
        <div class="sch-dentro">
            <div class="sch-luogo">${luogo}</div>
            <div class="sch-campo">
                ${lato(p.ospite, p.divisaOspite, p.puntiOspite, p.puntiCasa, 'o')}${lato(p.casa, p.divisaCasa, p.puntiCasa, p.puntiOspite, 'c')}
                ${testo(p.ospite, p.divisaOspite, p.puntiOspite, p.puntiCasa)}${testo(p.casa, p.divisaCasa, p.puntiCasa, p.puntiOspite)}
            </div>
        </div></article>`;
}

function giornata(i) {
    const g = calendario[i];
    if (!tutte && (i < prima || i >= prima + TRE)) { prima = i; finestra(); }
    $('sch-giornata').innerHTML = `<h2 class="sch-giorno">${titoloGiornata(g)}</h2>
        <div class="sch-partite">${g.partite.map((p, n) => partita(p, n)).join('')}</div>`;
    vesti(g).catch(e => console.warn('[schedule]', e));
    $('schedule').querySelectorAll('.sch-sett').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
    $('schedule').querySelectorAll('.sch-capo').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
}

function selettore() {
    const el = $('sch-pick-row');
    el.innerHTML = pickDropdownHTML('year', SEASONS_DESC.map(y => ({ value: String(y), label: String(y) })), SEASONS_DESC.indexOf(anno));
    bindPickDropdown(el, (_id, y) => {
        // da qui decide chi guarda: l'indirizzo con anno e giornata non vale piu'
        history.replaceState(history.state, '', '#schedule');
        if (y !== anno) apri(y);
    });
}

/** Chi ha vinto il Super Bowl di quell'anno; null se non c'e' o se i dati non arrivano. */
async function vincitore(y) {
    if (!SEASONS_DESC.includes(String(y))) return null;
    try {
        const dati = await fetchFantasyData(String(y));
        const p = calendarioCasa({ settimane: weeksWithPending(dati), anno: y, cfg: getSeasonConfig(y), nome: displayName,
            classifica: processStandings(dati, String(y)).map(t => TEAM_KEYS[displayName(t.name)]) })?.flatMap(g => g.partite).find(x => x.tipo === 'superbowl' && x.giocata);
        return p ? (p.puntiCasa > p.puntiOspite ? p.casa : p.ospite) : null;
    } catch (e) { console.warn('[schedule] campione:', e.message); return null; }
}

async function apri(y, settimana) {
    const mio = ++giro;
    anno = String(y);
    pronta = false;
    selettore();
    $('sch-giornata').innerHTML = '';
    $('sch-rail').innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading schedule...</p></div>';
    $('sch-frase').textContent = $('sch-sotto').textContent = '';
    const dati = await fetchFantasyData(anno);
    if (mio !== giro) return;   // nel frattempo si e' scelto un altro anno
    classifica = processStandings(dati, anno).map(t => TEAM_KEYS[displayName(t.name)]);
    calendario = dati && calendarioCasa({ settimane: weeksWithPending(dati), anno: +anno, cfg: getSeasonConfig(anno), nome: displayName, classifica });
    if (calendario) campione = vincitore(+anno - 1);
    if (!calendario) {
        $('sch-rail').innerHTML = `<p class="sch-vuoto">${dati ? 'The schedule appears once the first three weeks are set.' : 'The schedule could not be loaded. Reload the page to try again.'}</p>`;
        return;
    }
    const r = calendario.findIndex(g => g.tipo === 'rivalry'), riv = calendario[r];
    const giocata = riv.partite.every(p => p.giocata);
    $('sch-frase').textContent = `Rivalry Week ${giocata ? 'was' : 'is'} Week ${riv.w}`;
    $('sch-sotto').textContent = `${riv.partite.map(p => `${CORTO[p.ospite]} at ${CORTO[p.casa]}`).join(' and ')}, all four in their rivalry uniforms. Pick a week to see its games.`;
    // la stagione in corso si apre sulla giornata attuale (la prima non ancora giocata, o l'ultima a stagione finita), le altre sulla Rivalry Week
    const chiesta = calendario.findIndex(g => g.w === Number(settimana));
    const ultima = calendario.findLastIndex(g => g.partite.some(p => p.giocata));
    const attuale = anno === String(CURRENT_SEASON) ? Math.min(ultima + 1, calendario.length - 1) : r;
    prima = attuale;
    tutte = false;
    modelli();
    rail();
    giornata(chiesta >= 0 ? chiesta : attuale);
    pronta = true;
}

let ascolta = false;
export function initSchedule() {
    const [, y, w] = location.hash.slice(1).split('/');
    const voluto = SEASONS_DESC.includes(y) ? y : '';
    if (!ascolta) {
        ascolta = true;
        $('sch-rail').addEventListener('click', (e) => {
            const t = e.target.closest('.sch-tutte');
            if (t) {
                const su = t.getBoundingClientRect().top;
                tutte = !tutte;
                finestra();
                if (!tutte) { const on = +$('sch-rail').querySelector('.sch-sett[aria-pressed="true"]').dataset.i; if (on < prima || on >= prima + TRE) { prima = on; finestra(); } scrollBy({ top: t.getBoundingClientRect().top - su, behavior: 'instant' }); }
                return;
            }
            const b = e.target.closest('[data-i]');
            if (!b) return;
            giornata(+b.dataset.i);
            // sul telefono le partite stanno sotto diciassette righe di maglie: ci si va
            if (matchMedia('(max-width: 860px)').matches) $('sch-giornata').querySelector('.sch-giorno').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
        $('sch-giornata').addEventListener('click', (e) => { const b = e.target.closest('.sch-gira'); if (b) gira(b); });
        return apri(voluto || CURRENT_SEASON, w);
    }
    if (voluto && voluto !== anno) return apri(voluto, w);
    if (!pronta) return apri(anno, w);
    const i = voluto ? calendario.findIndex(g => g.w === Number(w)) : -1;
    if (i >= 0) giornata(i);
}
