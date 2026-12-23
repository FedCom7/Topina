/**
 * History Section
 * Per-year recap built entirely from Firebase data:
 *  - Regular season standings
 *  - Super Bowl final (banner stile Game Center, cliccabile → analisi partita)
 *  - Champion + highlights per-giocatore (MVP stagione, miglior prova, MVP del SB)
 *  - Dynamic season recap narratives
 */
import { fetchFantasyData, processStandings, processPlayoffStandings, getSuperBowlMatchup, getSeasonConfig, displayName, SEASONS } from '../data.js?v=599';
import { TEAM_LOGOS, TEAM_KEYS } from '../data/team-config.js?v=538';
import { TEAMS } from './team.js?v=934';
import { getHonorsBundle } from '../data/honors.js?v=728';

let loaded = false;

export async function initHistory() {
    if (loaded) return;
    loaded = true;

    const container = document.getElementById('history-timeline');
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading history...</p></div>`;

    // Load all seasons in parallel
    const results = await Promise.all(
        SEASONS.map(async (year) => {
            const [data, honors] = await Promise.all([
                fetchFantasyData(year), getHonorsBundle(year).catch(() => null)]);
            if (!data) return null;
            const standings = processStandings(data, year);
            const finali = processPlayoffStandings(data, year);
            const sbMatchup = getSuperBowlMatchup(data, year);
            const highlights = seasonHighlights(data, sbMatchup, honors);
            // Indice del SB nella sua settimana, per il link #game/{year}/{week}/{idx}
            const config = getSeasonConfig(year);
            const sbWeekMatchups = data.weeks?.[String(config.superBowlWeek)]?.matchups || [];
            const sbIdx = sbWeekMatchups.indexOf(sbMatchup);
            return { year, standings, finali, sbMatchup, highlights, sbWeek: config.superBowlWeek, sbIdx };
        })
    );

    // Solo le stagioni davvero concluse, dalla più recente
    const seasons = results.filter(s => s && seasonIsComplete(s.sbMatchup)).reverse();

    if (!seasons.length) {
        container.innerHTML = `<div class="empty-state"><p class="empty-state-text">No historical data available</p></div>`;
        return;
    }

    stagioni = seasons;
    container.innerHTML = seasons.map((s, i) => renderSeasonCard(s, i)).join('');
    bindModo(container);
}

/* ── Quale classifica si guarda ──────────────────────────────────────────
   Due classifiche per la stessa stagione, e non dicono la stessa cosa: il
   record premia la costanza di quindici settimane, i playoff decidono chi
   alza la coppa. In questa lega capita spesso che non coincidano, ed e'
   proprio il confronto a essere interessante — per questo si scambiano sul
   posto invece di stare una sotto l'altra. */

/* Una scelta per STAGIONE, non una per la pagina: si va in History per
   guardare un anno alla volta, e volendo confrontare il 2019 col 2025 servono
   due modalita' aperte insieme. Chi non tocca niente vede come e' FINITA:
   questa e' la pagina della storia, e la storia di una stagione e' chi ha
   alzato la coppa, non chi comandava a dicembre. */
const modi = new Map();
let stagioni = [];

const modoDi = (year) => modi.get(String(year)) || 'finale';

function modoSwitchHTML(year) {
    const attuale = modoDi(year);
    const voce = (chiave, testo) =>
        `<button class="an-avg-pill hist-modo-pill${attuale === chiave ? ' active' : ''}"
                 type="button" data-hist-modo="${chiave}">${testo}</button>`;
    return `
    <div class="an-avg-toggle hist-modo-toggle">
        ${voce('regular', 'Regular Season')}
        ${voce('finale', 'Final')}
    </div>`;
}

/**
 * Un ascoltatore solo, sul contenitore: i pulsanti vivono dentro il pezzo che
 * viene riscritto a ogni cambio, quindi agganciarli uno per uno significava
 * perderli al primo clic.
 *
 * Si riscrive SOLO la classifica, non la scheda: rifacendo tutto riparte
 * l'animazione d'ingresso della stagione, e a ogni clic il blocco si
 * rianimava da capo.
 */
function bindModo(root) {
    root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-hist-modo]');
        if (!b || !root.contains(b)) return;
        const box = b.closest('[data-hist-standings]');
        if (!box) return;
        const year = box.dataset.histStandings;
        if (b.dataset.histModo === modoDi(year)) return;
        modi.set(String(year), b.dataset.histModo);
        const s = stagioni.find(x => String(x.year) === String(year));
        if (s) box.innerHTML = standingsHTML(s);
    });
}

/**
 * Stagione da mostrare in questa pagina: il Super Bowl dev'essere stato
 * giocato per davvero. Serve perché una stagione appena caricata esiste già
 * a calendario, con tutte le settimane e i punteggi a zero: senza questo
 * filtro comparirebbe in cima con un campione inventato dal generatore di
 * recap.
 *
 * Tre condizioni: la finale esiste, non è data per ancora da giocare
 * (`winner: UNDECIDED`, campo presente solo dal 2026), ed entrambe le
 * finaliste hanno segnato punti.
 */
function seasonIsComplete(sbMatchup) {
    if (!sbMatchup?.team1 || !sbMatchup?.team2) return false;
    if (sbMatchup.winner === 'UNDECIDED') return false;
    const s1 = parseFloat(sbMatchup.team1.score) || 0;
    const s2 = parseFloat(sbMatchup.team2.score) || 0;
    return s1 > 0 && s2 > 0;
}

/**
 * Highlights per-giocatore della stagione (dai dati stats settimanali):
 * MVP (quello di Topina Honors, quindi sulla regular season: contato qui a
 * parte, playoff compresi, nel 2022 dava un altro nome), miglior prova singola da titolare,
 * MVP del Super Bowl (miglior titolare della finale).
 */
function seasonHighlights(data, sbMatchup, honors) {
    let bestGame = null;

    for (const [wkStr, wkData] of Object.entries(data.weeks || {})) {
        for (const m of wkData.matchups || []) {
            for (const side of [m.team1, m.team2]) {
                if (!side) continue;
                for (const [list, started] of [[side.starters, true], [side.bench, false]]) {
                    for (const p of list || []) {
                        if (!p?.name) continue;
                        const pos = p.position_in_team || p.position;
                        const pts = parseFloat(p.fantasy_points || 0);
                        if (started && pos !== 'DEF' && (!bestGame || pts > bestGame.pts)) {
                            bestGame = { name: p.name, pos, wk: Number(wkStr), pts };
                        }
                    }
                }
            }
        }
    }

    const v = honors?.awards.find(a => a.id === 'mvp')?.winner;
    const mvp = v ? { name: v.name, pos: v.pos, pts: v.total } : null;

    let sbMvp = null;
    if (sbMatchup) {
        for (const side of [sbMatchup.team1, sbMatchup.team2]) {
            for (const p of side?.starters || []) {
                if (!p?.name) continue;
                const pts = parseFloat(p.fantasy_points || 0);
                if (!sbMvp || pts > sbMvp.pts) {
                    sbMvp = { name: p.name, pos: p.position_in_team || p.position, pts, team: displayName(side.name) };
                }
            }
        }
    }

    return { mvp, bestGame, sbMvp };
}

/**
 * Generate a dynamic season recap based on actual data with narrative flair
 */
function generateRecap({ year, standings, sbMatchup }) {
    if (!standings.length) return '';

    const first = standings[0];
    const last = standings[standings.length - 1];
    const firstName = displayName(first.name);
    const lastName = displayName(last.name);

    let champion = null, loserName = null, margin = 0;
    if (sbMatchup) {
        const s1 = parseFloat(sbMatchup.team1.score);
        const s2 = parseFloat(sbMatchup.team2.score);
        const winner = s1 >= s2 ? sbMatchup.team1 : sbMatchup.team2;
        const loser = s1 >= s2 ? sbMatchup.team2 : sbMatchup.team1;
        champion = displayName(winner.name);
        loserName = displayName(loser.name);
        margin = Math.abs(s1 - s2).toFixed(2);
    }

    const parts = [];

    // --- 2019: l'origine ---
    if (year === '2019') {
        parts.push(`2019, Year Zero. Where it all began: the first Topina League season kicks off on pure enthusiasm and a few very green GMs.`);
        if (champion) {
            parts.push(`In the end it is ${champion} who writes the first name in the record book, leaving ${loserName} with the first heartbreak in league history.`);
        }
        return parts.join(' ');
    }

    // Le frasi si scelgono con l'anno, non a caso: la stessa stagione si
    // racconta sempre allo stesso modo.
    const yInt = parseInt(year) || 0;
    const scegli = (frasi, k = 0) => frasi[(yInt + k) % frasi.length];

    // 1. Regular season
    const secondName = displayName(standings[1]?.name || '');
    const gap = first.w - (standings[1]?.w || 0);
    const rec = `${first.w}-${first.l}`;

    if (first.w >= 12) {
        parts.push(scegli([
            `${firstName} bullied the league in the regular season (${rec}), looking down on everyone.`,
            `Total domination by ${firstName}: a ${rec} record, with the rest reduced to extras.`,
            `A victory parade for ${firstName}, who made it clear early who was in charge: ${rec}.`,
        ]));
    } else if (gap >= 3) {
        parts.push(scegli([
            `${firstName} left everyone else fighting for scraps.`,
            `${firstName} opened a gap nobody could close and finished alone at the top.`,
            `It was never a race: ${firstName} took the lead and never looked back.`,
        ], 1));
    } else if (gap <= 1) {
        parts.push(scegli([
            `A season decided at the wire: ${firstName} edges ${secondName} by a whisker.`,
            `Neck and neck at the top: ${firstName} and ${secondName} traded blows to the very last week.`,
            `Nothing between them: ${firstName} takes first place by the slimmest of margins over a stubborn ${secondName}.`,
        ], 2));
    } else {
        parts.push(scegli([
            `${firstName} set the pace in the regular season with a solid ${rec}.`,
            `Steady leadership from ${firstName}, who earned the top of the standings.`,
            `${firstName} proved the most consistent team and won the regular season.`,
        ]));
    }

    // 2. L'ultima in classifica
    if (last.w <= 2) {
        parts.push(scegli([
            `A disaster for ${lastName}, the laughing stock of the league at an embarrassing ${last.w}-${last.l}.`,
            `${lastName} managed to lose almost everything: a ${last.w}-${last.l} horror show.`,
            `Nothing to save for ${lastName}, stuck in a nightmare season.`,
        ]));
    } else if (last.w <= 4) {
        parts.push(scegli([
            `A season to forget for ${lastName}, never really in it and deservedly last.`,
            `${lastName} settles for last place after a year of regrets and defeats.`,
            `The wooden spoon goes to ${lastName}, who will want to erase this one quickly.`,
            `${lastName} brings up the rear, looking up at everyone.`,
        ], 3));
    }

    // 3. Il Super Bowl
    if (champion) {
        const posto = standings.findIndex(t => displayName(t.name) === champion);
        if (parseFloat(margin) < 5) {
            parts.push(scegli([
                `The Super Bowl? A thriller! ${champion} stuns ${loserName} by just ${margin} points. That one will sting for years.`,
                `A heart-stopping final: ${champion} gets past ${loserName} by a mere ${margin} points. What a show!`,
                `What an ending! ${champion} survives a point-by-point battle with ${loserName}.`,
            ]));
        } else if (parseFloat(margin) > 35) {
            parts.push(scegli([
                `A Super Bowl massacre: ${champion} annihilates ${loserName} by a humiliating ${margin} points.`,
                `It was never a game: ${champion} demolishes ${loserName} in a one-sided final.`,
                `A football lesson: ${champion} sweeps ${loserName} aside by ${margin} points.`,
            ], 1));
        } else if (posto >= 2) {
            parts.push(scegli([
                `Super Bowl shocker! ${champion} defies every prediction and silences the critics by beating ${loserName}.`,
                `The fairy tale comes true: ${champion} started as the underdog and ends on top of the world, past ${loserName}.`,
                `Against all odds, ${champion} takes the ring from ${loserName}.`,
            ], 2));
        } else if (posto === 0) {
            parts.push(scegli([
                `${champion} finishes the job: first in the regular season, ring on the finger. A perfect year.`,
                `A legendary double for ${champion}: the regular season, then the Super Bowl.`,
                `Nobody else gets a look in: ${champion} confirms its superiority, beating ${loserName} in the final too.`,
            ], 3));
        } else {
            parts.push(scegli([
                `In the big one, ${champion} breaks ${loserName}'s resistance and takes eternal glory.`,
                `The ring goes to ${champion}, who gets past ${loserName} in the last act of the season.`,
                `${champion} joins the roll of honor by beating ${loserName} in the Super Bowl.`,
            ]));
        }
    }

    return parts.join(' ');
}

function renderSeasonCard({ year, standings, finali, sbMatchup, highlights, sbWeek, sbIdx }, index) {
    // Determine champion from SB matchup
    let champion = null;
    let sbHtml = '';

    if (sbMatchup) {
        const s1 = parseFloat(sbMatchup.team1.score);
        const s2 = parseFloat(sbMatchup.team2.score);
        const w1 = s1 >= s2;
        champion = w1 ? sbMatchup.team1.name : sbMatchup.team2.name;

        const n1 = displayName(sbMatchup.team1.name);
        const n2 = displayName(sbMatchup.team2.name);
        const logo1 = TEAM_LOGOS[n1] || 'images/nfl_logo.png';
        const logo2 = TEAM_LOGOS[n2] || 'images/nfl_logo.png';
        const c1 = TEAMS[TEAM_KEYS[n1]]?.color || 'var(--accent-red)';
        const c2 = TEAMS[TEAM_KEYS[n2]]?.color || 'var(--accent-blue)';

        // Banner stile Game Center; cliccabile → analisi partita se conosciamo l'indice
        const href = sbIdx >= 0 ? ` href="#game/${year}/${sbWeek}/${sbIdx}"` : '';
        const tag = sbIdx >= 0 ? 'a' : 'div';
        const sbMvp = highlights?.sbMvp;

        sbHtml = `
        <div class="history-sub-title">Super Bowl Final</div>
        <${tag} class="gc-banner history-sb-banner"${href} style="--tc1:${c1};--tc2:${c2}" title="Open the final's analysis">
            <img class="gc-banner-wm gc-banner-wm-l" src="${logo1}" alt="" aria-hidden="true">
            <img class="gc-banner-wm gc-banner-wm-r" src="${logo2}" alt="" aria-hidden="true">
            <div class="gc-banner-inner">
                <div class="gc-banner-side">
                    <span class="gc-banner-name">${n1}</span>
                </div>
                <span class="gc-banner-score${w1 ? ' winner' : ''}">${s1.toFixed(2)}</span>
                <div class="gc-banner-mid">
                    <span class="gc-banner-vs">vs</span>
                    ${sbIdx >= 0 ? '<span class="gc-banner-cta">Analysis <span aria-hidden="true">→</span></span>' : ''}
                </div>
                <span class="gc-banner-score${!w1 ? ' winner' : ''}">${s2.toFixed(2)}</span>
                <div class="gc-banner-side gc-banner-side-r">
                    <span class="gc-banner-name">${n2}</span>
                </div>
            </div>
        </${tag}>
        ${sbMvp ? `<div class="history-sb-mvp">Super Bowl MVP: <b>${sbMvp.name}</b> (${sbMvp.pos} · ${sbMvp.team}) — ${sbMvp.pts.toFixed(2)} pt</div>` : ''}`;
    }

    // Season recap narrative
    const recap = generateRecap({ year, standings, sbMatchup });
    const recapHtml = recap ? `<div class="history-recap">${recap}</div>` : '';

    // Highlights per-giocatore (nuovi dati stats)
    const hl = highlights || {};
    const chips = [];
    if (hl.mvp) chips.push(hlChip('Season MVP', hl.mvp.name, `${hl.mvp.pos} · ${hl.mvp.pts.toFixed(0)} pt`));
    if (hl.bestGame) chips.push(hlChip('Best Performance', hl.bestGame.name, `W${hl.bestGame.wk} · ${hl.bestGame.pts.toFixed(1)} pt`));
    const highlightsHtml = chips.length ? `<div class="history-highlights">${chips.join('')}</div>` : '';

    // Le classifiche stanno in un contenitore proprio: al cambio di modalita'
    // si riscrive solo quello.
    const standingsHtml = `<div data-hist-standings="${year}">${standingsHTML({ year, standings, finali, sbMatchup })}</div>`;

    return `
    <div class="history-season-block" style="animation-delay:${index * 100}ms">
        <div class="history-year-header">
            <span class="history-year-badge">${year}</span>
            ${champion ? `<span class="history-champion"><span class="champion-label">SB Champion:</span> <span class="champion-name">${displayName(champion)}</span></span>` : ''}
        </div>
        <div class="history-body">
            ${recapHtml}
            ${highlightsHtml}
            ${standingsHtml}
            ${sbHtml}
        </div>
    </div>`;
}

/**
 * La classifica nella modalita' scelta.
 *
 * Le due colonne di destra cambiano significato insieme alla classifica: in
 * regular season sono record e percentuale di vittorie, nei playoff sono il
 * record della POSTSEASON (due partite a testa) e i punti fatti in quelle due.
 * La percentuale li' non direbbe niente — su due partite vale 100, 50 o 0.
 */
function standingsHTML({ year, standings, finali, sbMatchup }) {
    // Stessa regola del resto della pagina, pari punti compresi: chi vince il
    // Super Bowl e' `team1` se non ha meno punti.
    const champion = sbMatchup && sbMatchup.team1 && sbMatchup.team2
        ? ((parseFloat(sbMatchup.team1.score) || 0) >= (parseFloat(sbMatchup.team2.score) || 0)
            ? sbMatchup.team1.name : sbMatchup.team2.name)
        : null;
    const playoff = modoDi(year) === 'finale';
    const lista = playoff ? (finali || []) : (standings || []);
    // L'interruttore sta sopra la classifica di QUESTA stagione, ed e' anche
    // la sua intestazione: la voce accesa dice gia' cosa si sta guardando,
    // quindi un titolo separato ripeterebbe la stessa parola due volte.
    const testa = modoSwitchHTML(year);
    if (!lista.length) {
        return `${testa}<p class="pm-empty">No playoff bracket for this season.</p>`;
    }
    return `
        ${testa}
        <div class="history-standings-list">
            ${lista.map((t, i) => {
        const nome = displayName(t.name);
        const logo = TEAM_LOGOS[nome] || 'images/nfl_logo.png';
        // In regular season i punti fatti e subiti vengono PRIMA del record:
        // sono la misura di quanto forte e' andata una squadra, il record e'
        // gia' il risultato di quella misura contro il calendario.
        const destra = playoff
            ? `<span class="standing-record">${t.w}-${t.l}</span>
               <span class="standing-pct">${(t.pf || 0).toFixed(1)}</span>`
            : `<span class="standing-pts">${(t.pf || 0).toFixed(1)}</span>
               <span class="standing-pts standing-pts--against">${(t.pa || 0).toFixed(1)}</span>
               <span class="standing-record">${t.w}-${t.l}</span>
               <span class="standing-pct">${((t.w / (t.w + t.l)) * 100).toFixed(0)}%</span>`;
        return `
                <div class="history-standing-row${playoff ? '' : ' history-standing-row--reg'}${t.name === champion ? ' champion' : ''}" data-rank="${i + 1}">
                    <span class="standing-rank rank-${i + 1}">${i + 1}</span>
                    <img src="${logo}" alt="${nome}" class="standing-logo">
                    <span class="standing-team">${nome}</span>
                    ${destra}
                </div>`;
    }).join('')}
        </div>`;
}

function hlChip(label, name, meta) {
    return `
    <div class="hh-chip">
        <span class="hh-chip-label">${label}</span>
        <span class="hh-chip-name">${name}</span>
        <span class="hh-chip-meta">${meta}</span>
    </div>`;
}
