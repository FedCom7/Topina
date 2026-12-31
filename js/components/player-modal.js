/**
 * La scheda giocatore: si apre cliccando qualunque elemento con
 * `data-player-modal` (data-player-name / data-pos / data-nfl / data-year) in
 * tutto il sito. Una sola finestra, rifatta il 2026-12-24.
 *
 * Con `data-game` (Game Center, Live) si apre su Game, altrimenti su Career.
 * I numeri della partita arrivano col clic e si disegnano subito; stagione,
 * carriera e squadra della lega entrano dopo, dentro una finestra di misura
 * fissa. Finche' resta aperta dal Live segue la partita: rilegge il `data-game`
 * dell'elemento cliccato, che il Live riscrive a ogni giro.
 *
 * News (il trafiletto Rotowire) compare solo se ce n'e' uno; con `data-scheda="News"`
 * la finestra si apre li'.
 *
 * Conti in js/data/scheda-giocatore.js, disegno in js/ui/scheda-giocatore.js.
 */

import { getCareer, getPlayerAwards } from '../data/careers.js?v=655';
import { CURRENT_SEASON } from '../data.js?v=601';
import { TEAMS } from '../sections/team.js?v=973';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { getHallOfFameYear } from '../data/hall-of-fame.js?v=644';
import { paniniCard, paniniBadgesHTML } from '../ui/player-card.js?v=6';
import { roseDi, daQuando, stagione, bilancioNfl, squadraDiOggi, postoNelRuolo, ruoloVero } from '../data/scheda-giocatore.js?v=6';
import { resolveDefAbbrSync } from '../data/player-full.js?v=679';
import {
    schedaHTML, vestiLega, paginaGame, paginaSeason, bilancioHTML, paginaCareer, dettaglioGiornata, dettaglioAnno, premiHTML, sigla,
} from '../ui/scheda-giocatore.js?v=8';
import { notizieDi } from '../data/notizie-giocatori.js?v=3';
import { paginaNews } from '../ui/notizie-giocatore.js?v=1';
import { bindTabSwipe, nextTab } from '../ui/tab-swipe.js?v=1';

export { paniniCard, paniniBadgesHTML };

const fmt0 = (n) => Math.round(n).toLocaleString('it-IT');

let _wired = false;
let _overlay = null;
let _openToken = 0;
let _segue = 0;       // il timer che segue la partita dal vivo
let _tornaA = null;   // chi aveva il fuoco prima di aprire

// ─── Apertura ────────────────────────────────────────────────────

const leggiGame = (testo) => { try { return JSON.parse(decodeURIComponent(testo)); } catch { return null; } };

export function initPlayerModal() {
    if (_wired) return;
    _wired = true;

    // Flag sul document, non solo sul modulo: se una copia stale del modulo
    // resta viva in cache, il suo listener non registra un secondo handler.
    if (document.documentElement.dataset.pmWired) return;
    document.documentElement.dataset.pmWired = '1';

    document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-player-modal]');
        if (!el?.dataset.playerName) return;
        const { playerName, pos, nfl, year, game, scheda } = el.dataset;
        openPlayerModal({ name: playerName, pos: pos || '', nfl: nfl || '', year: year || '', game: game ? leggiGame(game) : null, da: el, scheda });
    });
    document.addEventListener('keydown', (e) => {
        if (!_overlay) return;
        if (e.key === 'Escape') closePlayerModal();
        // il Tab resta dentro la finestra
        if (e.key === 'Tab') {
            const vivi = [..._overlay.querySelectorAll('button:not(:disabled), a')].filter(x => x.offsetParent && getComputedStyle(x).visibility !== 'hidden');
            const capo = e.shiftKey ? vivi[0] : vivi.at(-1);
            if (document.activeElement === capo || (e.shiftKey && document.activeElement?.tabIndex === -1) || !_overlay.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? vivi.at(-1) : vivi[0])?.focus(); }
        }
    });
}

export function closePlayerModal() {
    _openToken++;
    clearInterval(_segue);
    if (!_overlay) return;
    _overlay.remove();
    _overlay = null;
    document.body.classList.remove('pm-open');
    if (_tornaA?.isConnected) _tornaA.focus?.({ preventScroll: true });
}

export async function openPlayerModal({ name, pos, nfl, year, game = null, da = null, scheda = '' }) {
    document.querySelectorAll('.schg-velo').forEach(x => x.remove());
    clearInterval(_segue);
    const token = ++_openToken, vivo = () => token === _openToken;
    const ruolo = ruoloVero(pos), anno = Number(year || game?.year) || Number(CURRENT_SEASON);
    // le difese non hanno `nfl_team` nei dati: la squadra sta nel nome
    const sqNfl = sigla(nfl) || resolveDefAbbrSync(name) || '';
    if (game) game.year ||= anno;
    const schede = game ? ['Game', 'Season', 'Career', 'News'] : ['Career', 'Season', 'News'];

    const velo = document.createElement('div');
    velo.className = 'schg-velo';
    velo.innerHTML = schedaHTML({
        name, pos: ruolo, nfl: sqNfl, schede,
        pagine: { Game: game ? paginaGame(game) : '', Season: paginaSeason(null, anno, game?.week), Career: paginaCareer(null, true), News: '' },
        // un ruolo con la barra ("W/R") spezzerebbe la rotta #player/anno/ruolo/nome
        link: `#player/${anno}/${encodeURIComponent(ruolo)}/${encodeURIComponent(name)}`,
    });
    if (!_overlay) _tornaA = document.activeElement;
    _overlay = velo;
    const el = velo.firstElementChild, $ = (s) => el.querySelector(s), pag = (t) => $(`[data-p="${t}"]`);
    document.body.append(velo);
    document.body.classList.add('pm-open');

    let st = null, car = null, news = [], scelta = false;
    const mostra = (t, tocco = true) => {
        scelta ||= tocco;
        el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === t)));
        el.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('is-on', b.dataset.p === t));
        anima();
    };
    const anima = () => { el.classList.remove('is-via'); void el.offsetWidth; el.classList.add('is-via'); };
    const giornata = (w) => {
        const p = pag('Season'), r = st?.find(x => x.w === w);
        if (!r) return;
        p.querySelectorAll('[data-w]').forEach(b => b.classList.toggle('is-qui', +b.dataset.w === w));
        p.querySelector('[data-dett]').innerHTML = dettaglioGiornata(r);
    };
    const annata = (y) => {
        const p = pag('Career'), riga = p.querySelector('[data-dett]');
        p.querySelectorAll('[data-y]').forEach(b => b.classList.toggle('is-qui', +b.dataset.y === y));
        riga.dataset.y = y;
        riga.innerHTML = dettaglioAnno(car, y);
        postoNelRuolo(name, ruolo, y).then(x => { if (vivo() && riga.dataset.y === String(y)) riga.innerHTML = dettaglioAnno(car, y, x); }).catch(() => { });
    };

    velo.addEventListener('click', (e) => {
        if (e.target === velo || e.target.closest('.schg-x, .schg-link')) { closePlayerModal(); return; }
        const b = e.target.closest('button');
        if (b?.dataset.t) mostra(b.dataset.t);
        else if (b?.dataset.w) { giornata(+b.dataset.w); if (b.closest('.schg-mini')) mostra('Season'); }
        else if (b?.dataset.y) annata(+b.dataset.y);
        else if (b?.dataset.n) { pag('News').innerHTML = paginaNews(news, +b.dataset.n); pag('News').scrollTop = 0; }
    });
    bindTabSwipe($('.schg-dx'), (verso) => {
        const b = nextTab([...el.querySelectorAll('[data-t]')], $('[data-t][aria-selected="true"]'), verso);
        if (b) mostra(b.dataset.t);
    });
    vestiLega(el, game?.sq ? { sq: game.sq } : null);
    mostra(schede[0], false);
    // sulla finestra, non sulla X: aprendo col dito la X compariva col riquadro del fuoco
    const finestra = $('.schg-x').closest('[role="dialog"]') || $('.schg');
    finestra.tabIndex = -1; finestra.focus({ preventScroll: true });

    // la foto e il numero di maglia
    const foto = $('.schg-foto'), sagoma = () => { foto.classList.add('is-sagoma'); foto.src = 'images/fallback-player.svg'; };
    foto.onerror = () => { foto.onerror = null; sagoma(); };
    playerImageService.getPlayerImageUrl(name, sqNfl, ruolo, anno).then(u => (u && !u.endsWith('fallback-player.svg') ? (foto.src = u) : sagoma())).catch(sagoma);
    if (ruolo !== 'DEF') playerImageService.getPlayerJersey(name, sqNfl, anno).then(x => { if (x != null) $('.schg-maglia').textContent = x; }).catch(() => { });

    // dal Live: i numeri salgono anche con la scheda aperta
    const zona = da?.closest('.page-section');
    if (game && zona) {
        let letto = da.dataset.game;
        const cerca = `[data-player-modal][data-game][data-player-name="${CSS.escape(name)}"]`;
        _segue = setInterval(() => {
            const nuovo = (da.isConnected ? da : zona.querySelector(cerca))?.dataset.game;
            const g = nuovo && nuovo !== letto ? leggiGame(nuovo) : null;
            if (!g || g.week !== game.week || String(g.year) !== String(game.year)) return;
            letto = nuovo;
            Object.assign(game, g);
            el.classList.remove('is-via');   // niente rincorse a ogni aggiornamento
            pag('Game').innerHTML = paginaGame(game, st);
        }, 3000);
    }

    // la linguetta News sta in fondo e si accende solo se c'e' qualcosa: le altre non si spostano
    notizieDi([{ name, pos: ruolo }]).then((m) => {
        news = m.get(name) || [];
        if (!vivo() || !news.length) return;
        pag('News').innerHTML = paginaNews(news);
        $('[data-t="News"]').hidden = false;
        if (scheda === 'News' && !scelta) mostra('News');
    }).catch(e => console.warn('[player-modal] news', e));

    // stagione e squadra della lega
    const roseP = roseDi(name, anno);
    const stagioneP = roseP.then(({ rose }) => stagione({ name, pos, nfl: sqNfl, year: anno, game, rose })).then((righe) => {
        if (!vivo()) return;
        st = righe;
        const ultima = game?.week || [...st].reverse().find(r => r.tipo === 'giocata')?.w;
        pag('Season').innerHTML = paginaSeason(st, anno, ultima, pos);
        if (ultima) giornata(Number(ultima));
        // il bilancio della squadra vera arriva dopo, nella riga che ha gia' il suo posto
        bilancioNfl(st.squadre, anno).then(b => { const r = vivo() && pag('Season').querySelector('[data-nfl-rec]'); if (r && b.length) r.innerHTML = bilancioHTML(b); }).catch(() => { });
        // solo le colonne: ridisegnando tutto le barre ripartirebbero da capo
        if (game) {
            const nuova = document.createElement('template');
            nuova.innerHTML = paginaGame(game, st);
            pag('Game').querySelector('.schg-col')?.replaceWith(nuova.content.querySelector('.schg-col'));
        }
    });
    const carrieraP = getCareer(name).catch(() => null).then((c) => {
        if (!vivo()) return null;
        car = c;
        pag('Career').innerHTML = paginaCareer(c);
        if (c) annata(Math.max(...Object.keys(c.bySeason).map(Number)));
        // mai stato in una rosa: aprire su una pagina vuota non serve a nessuno
        else if (!game && !scelta) mostra('Season', false);
        return c;
    });
    const hofP = carrieraP.then(c => (c ? getHallOfFameYear(c.name) : null)).catch(() => null);

    const legaP = game
        ? roseP.then(({ rose }) => {
            const sq = game.sq || rose.get(Number(game.week))?.sq;
            return sq ? { sq, dal: rose.get(Number(game.week))?.sq === sq ? daQuando(rose, Number(game.week)) : null } : { libero: '' };
        })
        : Promise.all([squadraDiOggi(name), carrieraP, hofP]).then(([oggi, c, hof]) => {
            if (hof) return { hof };
            if (oggi?.sq) return oggi;
            const y = c && Math.max(...Object.keys(c.bySeason).map(Number));
            const sq = y && Object.entries(c.bySeason[y].teamKeys).sort((a, b) => b[1] - a[1])[0]?.[0];
            return { libero: sq ? `last with ${TEAMS[sq].name}, ${y}` : 'never on a Topina roster' };
        });

    const falla = (e) => console.error('[player-modal]', e);
    await Promise.all([
        stagioneP.catch(falla),
        legaP.then(chi => { if (vivo()) vestiLega(el, chi); }).catch(falla),
        hofP.then(hof => { if (hof && vivo()) el.classList.add('schg--hof'); }),
        Promise.all([carrieraP, getPlayerAwards(name)]).then(([c, premi]) => {
            const ul = c && vivo() && pag('Career').querySelector('.schg-premi');
            if (ul) ul.innerHTML = premiHTML(c, premi);
        }).catch(falla),
    ]);
}

// ─── Per le altre pagine ─────────────────────────────────────────

/** Riempie i badge di carriera nelle card già renderizzate (foto a parte). */
export async function hydratePaniniBadges(container) {
    const cards = container.querySelectorAll('.pm-panini');
    for (const card of cards) {
        const badges = card.querySelector('.pm-panini-badges');
        const name = card.querySelector('.pm-headshot')?.dataset.playerName;
        if (!badges || !name) continue;
        const career = await getCareer(name).catch(() => null);
        if (career) badges.innerHTML = paniniBadgesHTML(career);
    }
}

// ─── Blocco: carriera Topina ─────────────────────────────────────

export function topinaBlock(career) {
    if (!career) {
        return `
        <section class="pm-block">
            <span class="mc-kicker">Topina Career</span>
            <p class="pm-empty">Never fielded in Topina League.</p>
        </section>`;
    }

    const seasons = Object.keys(career.bySeason).sort((a, b) => b - a);
    const seasonRows = seasons.map(y => {
        const bs = career.bySeason[y];
        const logos = Object.keys(bs.teamKeys)
            .sort((a, b) => bs.teamKeys[b] - bs.teamKeys[a])
            .map(k => TEAMS[k] ? `<img class="pm-team-logo" src="${TEAMS[k].logo}" alt="${TEAMS[k].name}" title="${TEAMS[k].name}" onerror="this.style.display='none'">` : '')
            .join('');
        const dr = career.draftedBy.find(d => d.year === y);
        const drLabel = dr && TEAMS[dr.teamKey]
            ? `drafted #${dr.pick} (R${dr.round}) by ${TEAMS[dr.teamKey].name}` : 'undrafted (waiver/market)';
        return `
        <div class="pm-season-row">
            <span class="pm-season-year">${y}</span>
            <span class="pm-season-logos">${logos}</span>
            <span class="pm-season-pts">${fmt0(bs.pts)} pt</span>
            <span class="pm-season-note">${bs.gamesStarted} starts · ${drLabel}</span>
        </div>`;
    }).join('');

    // draft già fatto per una stagione non ancora nei dati (es. anno prossimo)
    const upcoming = career.draftedBy.filter(d => !career.bySeason[d.year] && TEAMS[d.teamKey])
        .map(d => `
        <div class="pm-season-row pm-season-row--future">
            <span class="pm-season-year">${d.year}</span>
            <span class="pm-season-logos"><img class="pm-team-logo" src="${TEAMS[d.teamKey].logo}" alt="" onerror="this.style.display='none'"></span>
            <span class="pm-season-pts">—</span>
            <span class="pm-season-note">drafted #${d.pick} (R${d.round}) by ${TEAMS[d.teamKey].name}</span>
        </div>`).join('');

    return `
    <section class="pm-block">
        <span class="mc-kicker">Topina Career</span>
        <div class="pm-ministats">
            <div class="ministat"><span class="ministat-value">${fmt0(career.totPts)}</span><span class="ministat-label">Fantasy points</span></div>
            <div class="ministat"><span class="ministat-value">${career.seasons.size}</span><span class="ministat-label">Seasons</span></div>
            <div class="ministat"><span class="ministat-value">${fmt0(career.gamesStarted)}</span><span class="ministat-label">Starts</span></div>
        </div>
        <div class="pm-seasons">${seasonRows}${upcoming}</div>
    </section>`;
}

// ─── Blocco: bacheca premi ───────────────────────────────────────

export function awardsBlock(career, awards) {
    const chips = [];
    for (const a of awards.awards) {
        chips.push(`<span class="pm-award">${a.name} <b>${a.year}</b></span>`);
    }
    if (awards.allProFirst.length) {
        chips.push(`<span class="pm-award pm-award--gold">All-Pro 1st Team <b>${awards.allProFirst.join(', ')}</b></span>`);
    }
    if (awards.allProSecond.length) {
        chips.push(`<span class="pm-award">All-Pro 2nd Team <b>${awards.allProSecond.join(', ')}</b></span>`);
    }
    if (career?.sbWins) {
        chips.push(`<span class="pm-award pm-award--gold">Super Bowl ring${career.sbWins === 1 ? '' : 's'} ×${career.sbWins}</span>`);
    }
    if (career?.top1Count) {
        chips.push(`<span class="pm-award">Position top 1 ×${career.top1Count}</span>`);
    }

    return `
    <section class="pm-block">
        <span class="mc-kicker">Trophy case</span>
        ${chips.length ? `<div class="pm-awards">${chips.join('')}</div>`
            : `<p class="pm-empty">No awards in the trophy case (yet).</p>`}
    </section>`;
}
