/**
 * Milestones (All-Time Stats): una scheda per statistica — Passing, Rushing,
 * Receiving, Touchdowns, Fantasy, Kicking & Defense, piu' i premi — e dentro tutto quello che la riguarda.
 * Solo HTML; i conti e la composizione delle schede sono in
 * data/record-giocatori.js (`traguardi`).
 *
 * Prima erano undici etichette (partita, stagione, strisce, rookie…): per
 * sapere tutto sulle corse se ne aprivano otto.
 */
import { displayName } from '../data.js?v=599';

const NOMI = { game: 'Best game', season: 'Best season', career: 'Career' };
const num = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });

const nomi = (l) => l.map(displayName).join(' / ');

/** Dove e quando: la riga piccola sotto al nome. */
function sotto(r) {
    if (r.sotto) return r.sotto;
    if (r.da) return `${nomi(r.squadre)} · W${r.da}–W${r.a} ${r.season}${r.viva ? ' · active' : ''}`;
    if (r.week) return `${displayName(r.team)} · W${r.week} ${r.season}${r.panchina ? ' · bench' : ''}`;
    if (r.squadre) return `${nomi(r.squadre)} · ${r.season}`;
    return displayName(r.team);
}

function eroeHTML({ tipo, r, unita }) {
    return `
    <div class="ms-eroe">
        <img class="an-img ms-foto" src="images/fallback-player.svg" alt="" loading="lazy"
             data-player-name="${r.player}" data-team="${r.nfl || ''}" data-pos="${r.pos || ''}">
        <div class="ms-eroe-testo">
            <div class="ms-eroe-tipo">${NOMI[tipo] || tipo}</div>
            <div class="ms-eroe-num">${r.testo || num(r.value)} <span>${unita}</span></div>
            <div class="ms-eroe-nome">${r.player}</div>
            <div class="ms-eroe-sotto">${sotto(r)}</div>
        </div>
    </div>`;
}

function pannelloHTML(p, quante) {
    return `
    <div class="ms-pan">
        <h4 class="ms-pan-tit">${p.titolo}</h4>
        ${p.righe.slice(0, quante).map((r, i) => `
        <div class="ms-riga${i === 0 ? ' ms-riga--prima' : ''}">
            <span class="ms-pos">${i + 1}</span>
            <span class="ms-chi"><b>${r.player}</b><small>${sotto(r)}</small></span>
            <span class="ms-val">${r.testo || num(r.value)}</span>
        </div>`).join('')}
    </div>`;
}

/** I primi della lega in ordine di calendario, su una linea del tempo. */
function lineaHTML(primi) {
    if (!primi?.length) return '';
    return `
    <section class="ms-sez">
        <h3 class="ms-sez-tit">First in the league</h3>
        <div class="ms-linea" tabindex="0" aria-label="First players to reach each mark, in order">
            ${primi.map(p => `
            <div class="ms-tappa">
                <div class="ms-quando">W${p.week} ${p.season}</div>
                <div class="ms-punto"></div>
                <div class="ms-tappa-num">${p.testo}</div>
                <div class="ms-tappa-dove">in a ${p.dove}</div>
                <div class="ms-tappa-chi">${p.nomi.join('<br>')}</div>
            </div>`).join('')}
        </div>
    </section>`;
}

export function milestonesHTML(schede, scelta) {
    const s = schede.find(x => x.id === scelta) || schede[0];
    return `
    <h2 class="records-title st-leader-title">Milestones</h2>
    <div class="ms-schede" role="tablist">
        ${schede.map(x => `<button class="ms-scheda" role="tab" aria-selected="${x === s}" data-traguardo="${x.id}">${x.nome}</button>`).join('')}
    </div>
    ${s.attesa ? `<p class="ms-attesa">${s.attesa}</p>` : ''}
    <div class="ms-eroi">${s.eroi.map(eroeHTML).join('')}</div>
    ${s.sezioni.map(z => {
        const pieni = z.pannelli.filter(p => p.righe.length);
        return pieni.length ? `
    <section class="ms-sez">
        <h3 class="ms-sez-tit">${z.titolo}</h3>
        ${z.nota ? `<p class="ms-sez-nota">${z.nota}</p>` : ''}
        <div class="ms-griglia" style="--ms-n:${pieni.length}">${pieni.map(p => pannelloHTML(p, z.principale ? 5 : 3)).join('')}</div>
    </section>` : '';
    }).join('')}
    ${lineaHTML(s.primi)}
    <p class="an-footnote st-base-nota">${s.piede || 'Since 2019, counting every week on a league roster, starters and bench, so NFL totals can be higher.'}</p>`;
}
