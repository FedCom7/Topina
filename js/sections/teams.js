/**
 * Teams Index Section — indice dei franchise
 * Griglia dei 4 team con record all-time e titoli; ogni card porta
 * alla pagina franchise (#team-capi, #team-lasers, …). Qui le card sono piene
 * nel colore della squadra, col casco (`franchigiaHTML`); la home usa quelle
 * scure di teamsCardsHTML, perché là lo sfondo resta nero come le altre card.
 */

import { TEAMS } from './team.js?v=963';
import { getLeagueData } from '../data/league-data.js?v=593';
import { teamNameHTML } from '../data.js?v=601';
import { teamPaletteVars } from '../data/team-config.js?v=539';
import { cascoSVG } from '../ui/casco-svg.js?v=19';
import { logoSB, marchioHTML } from '../ui/teca.js?v=5';

let loaded = false;

/** HTML delle 4 card scure della home (league può essere null: stats omesse) */
export function teamsCardsHTML(league) {
    return Object.values(TEAMS).map((team, i) => {
        const at = league?.allTime?.[team.key];
        let stats = '';
        if (at) {
            const winPct = at.games ? (at.w / at.games * 100).toFixed(1) : '0.0';
            const titles = at.sbWins.length;
            stats = `
                <span class="teams-card-stat"><strong>${at.w}–${at.l}${at.t ? `–${at.t}` : ''}</strong> Record</span>
                <span class="teams-card-stat"><strong>${winPct}%</strong> Win</span>
                <span class="teams-card-stat"><strong>${titles}</strong> ${titles === 1 ? 'title' : 'titles'}</span>`;
        }
        return `
        <a href="#team-${team.key}" class="teams-card" style="--team-color:${team.color};--card-i:${i}">
            <img class="teams-card-watermark" src="${team.logo}" alt="" aria-hidden="true"
                 onerror="this.style.display='none'">
            <div class="teams-card-body">
                <div class="teams-card-info">
                    <span class="teams-card-kicker">Est. 2019</span>
                    <h2 class="teams-card-name">${teamNameHTML(team.name)}</h2>
                    <div class="teams-card-stats">${stats}</div>
                </div>
                <span class="teams-card-arrow" aria-hidden="true">&rarr;</span>
            </div>
        </a>`;
    }).join('');
}

/** Una card dell'indice: nome, numeri, casco e i loghi dei Super Bowl vinti. */
function franchigiaHTML(team, i, league) {
    const at = league?.allTime?.[team.key];
    const dato = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
    return `
    <a href="#team-${team.key}" class="tix tp-pieno" style="${teamPaletteVars(team.key)};--card-i:${i}">${marchioHTML(team.key)}
        <h2>${team.name}</h2>
        <div class="tix-casco">${cascoSVG(team.key, `tix-${team.key}`, 'sinistra')}</div>
        <dl>${at ? dato('Record', `${at.w}–${at.l}${at.t ? `–${at.t}` : ''}`) + dato('Win %', at.games ? (at.w / at.games * 100).toFixed(1) : '0.0') + dato('Titles', at.sbWins.length) : ''}</dl>
        <div class="tix-titoli">${at ? at.sbWins.map(y => `<span role="img" aria-label="${y} champions" title="${y}">${logoSB(y, `tix-${team.key}`)}</span>`).join('') || '<small>No title yet</small>' : ''}</div>
    </a>`;
}

export async function initTeams() {
    if (loaded) return;
    loaded = true;

    const grid = document.getElementById('teams-index');
    if (!grid) return;

    // Render immediato senza stats, poi arricchito coi record
    const disegna = (league) => { grid.innerHTML = Object.values(TEAMS).map((t, i) => franchigiaHTML(t, i, league)).join(''); };
    disegna(null);
    try {
        const league = await getLeagueData();
        disegna(league);
    } catch (e) {
        console.error('Teams index load error:', e);
    }
}
