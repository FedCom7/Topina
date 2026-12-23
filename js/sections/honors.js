/**
 * Topina Honors — cerimonia premi di fine stagione.
 * Vincitori calcolati dai dati Firebase (js/data/honors.js).
 * Per la stagione in corso i vincitori restano nascosti fino alla
 * Super Bowl week: prima si mostrano solo i finalisti, come nella realtà.
 */

import { CURRENT_SEASON } from '../data.js?v=599';
import { getHonorsBundle, honorsSeasons } from '../data/honors.js?v=728';
import { TEAMS } from './team.js?v=934';
import { mostraCerimonia } from '../ui/honors-avvio.js?v=17';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=2';

let initialized = false;
let currentYear = CURRENT_SEASON;

export function initHonors() {
    if (initialized) return;
    initialized = true;
    renderYearSelector();
    loadYear(currentYear);
}

function renderYearSelector() {
    const container = document.getElementById('hn-year-selector');
    if (!container) return;
    const anni = honorsSeasons();
    const items = anni.map(y => ({ value: y, label: y }));
    // `bindPickDropdown` aggancia i listener agli elementi, non al contenitore:
    // riscrivendo l'HTML vanno riagganciati, come fanno Draft e Game Center.
    container.innerHTML = pickDropdownHTML('year', items, anni.indexOf(String(currentYear)));
    bindPickDropdown(container, (_id, value) => {
        // prima l'anno, poi il ridisegno: al contrario la capsula si
        // riscriveva con quello vecchio e mostrava una scelta diversa da
        // quella caricata
        currentYear = value;
        renderYearSelector();
        loadYear(value);
    });
}

async function loadYear(year) {
    currentYear = year;
    const wrap = document.getElementById('honors-content');
    wrap.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading ${year} Honors...</p></div>`;

    const bundle = await getHonorsBundle(year);
    if (!bundle) {
        wrap.innerHTML = `<div class="empty-state"><p class="empty-state-text">No data for the ${year} season</p></div>`;
        return;
    }

    if (!bundle.rsComplete) {
        wrap.innerHTML = teaserHTML(year,
            'The race for the awards is still open',
            'Topina Honors are given out once the regular season ends, and are revealed on Honors night, the Wednesday before the Super Bowl.');
        return;
    }

    wrap.innerHTML = `
        ${bundle.revealed ? '<div class="hc-rivedi-riga"><button type="button" class="hc-rivedi">Watch the ceremony</button></div>' : ''}
        <div class="honors-stage">${bundle.awards.map((a, i) => awardCard(a, bundle.revealed, i)).join('')}</div>
        ${bundle.revealed ? '' : `<p class="honors-sealed-note">The envelopes open on Honors night, the Wednesday before the ${year} Super Bowl. For now, only the finalists.</p>`}
    `;
    wrap.querySelector('.hc-rivedi')?.addEventListener('click', () => mostraCerimonia(year));
}

function teaserHTML(year, title, text) {
    return `
    <div class="honors-teaser">
        <h2 class="honors-teaser-title">${title}</h2>
        <p class="honors-teaser-text">${text}</p>
    </div>`;
}

// ─── Card premio ─────────────────────────────────────────────────

function entryName(award, entry) {
    if (!entry) return '—';
    return award.kind === 'coach' ? (TEAMS[entry.teamKey]?.name || entry.teamKey) : entry.name;
}

function entryTeam(award, entry) {
    if (!entry) return null;
    return TEAMS[entry.teamKey] || null;
}

function teamChip(team) {
    if (!team) return '';
    return `
        <span class="honors-team-chip" style="--team-color:${team.color}">
            <img src="${team.logo}" alt="" onerror="this.style.display='none'">
            ${team.name}
        </span>`;
}

function awardCard(award, revealed, i) {
    const isMvp = award.id === 'mvp';
    const winner = award.winner;
    const team = winner ? entryTeam(award, winner) : null;
    const color = team?.color || 'var(--accent-red)';

    // Finalisti: da svelati mostro 2° e 3°; da sigillati tutti in ordine alfabetico
    let finalists = award.finalists || [];
    if (revealed) {
        finalists = finalists.filter(f => f !== winner).slice(0, 2);
    } else {
        finalists = [...finalists].sort((a, b) =>
            entryName(award, a).localeCompare(entryName(award, b)));
    }

    const winnerBlock = revealed && winner ? `
        <div class="honors-winner">
            <span class="honors-winner-name">${entryName(award, winner)}</span>
            ${winner.pos && award.kind === 'player' ? `<span class="honors-winner-meta">${winner.pos}${winner.nfl ? ` · ${winner.nfl}` : ''}</span>` : ''}
            <span class="honors-winner-stat">${award.statLine(winner)}</span>
            ${teamChip(team)}
        </div>` : `
        <div class="honors-winner honors-winner--sealed">
            <span class="honors-winner-name">?</span>
            <span class="honors-winner-stat">Winner not yet revealed</span>
        </div>`;

    const finalistRows = finalists.map(f => `
        <li>
            <span class="honors-finalist-name">${entryName(award, f)}</span>
            <span class="honors-finalist-stat">${revealed ? award.statLine(f) : ''}</span>
        </li>`).join('');

    return `
    <article class="honors-card${isMvp ? ' honors-card--mvp' : ''}" style="--award-color:${revealed ? color : 'var(--accent-amber)'};--card-i:${i}">
        <header class="honors-card-head">
            <div>
                <h2 class="honors-card-title">${award.abbr ? `<span class="honors-card-abbr">${award.abbr}</span> ` : ''}${award.name}</h2>
                <p class="honors-card-desc">${award.desc}</p>
            </div>
        </header>
        ${winnerBlock}
        ${finalistRows ? `
        <div class="honors-finalists">
            <span class="honors-finalists-label">${revealed ? 'Finalists' : 'The candidates'}</span>
            <ul>${finalistRows}</ul>
        </div>` : ''}
    </article>`;
}
