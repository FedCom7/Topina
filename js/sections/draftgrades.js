/**
 * Draft Grades — pagelle del draft in stile analisi NFL post-draft.
 *
 * Il voto giudica la scelta COL SENNO DEL GIORNO DEL DRAFT: si basa sulle
 * proiezioni preseason Sleeper (fonte Rotowire) dell'anno del draft stesso —
 * Sleeper le conserva storicamente per ogni stagione dal 2018 in poi, non
 * solo per l'anno corrente — convertite nello scoring della lega, con l'ADP
 * reale a stimare chi sarebbe sopravvissuto al turno dopo (manca solo il 2019).
 *
 * ── UN SOLO VOTO ─────────────────────────────────────────────────
 * Il motore è js/data/draft-grade.js e la gerarchia a schermo è rigida:
 *   1. Draft Grade — una lettera e un numero. La risposta.
 *   2. Metriche di supporto — NUMERI, mai lettere: spiegano quella lettera.
 *   3. Why — una frase generata dai dati (in inglese, come tutto il sito).
 * Nessun indicatore di supporto è espresso in lettere: l'ambiguità "quale
 * voto guardo?" nasceva proprio dall'avere più cose della stessa forma.
 *
 * Qui prima convivevano QUATTRO voti (ratio v1, Draft Score v2, FS di fine
 * stagione, TSI) di cui i primi due erano scorrelati fra loro (ρ 0.147 sulle
 * pick, 86% di disaccordo sulla posizione di lega) e nessuno dei due
 * correlava con la stagione vera. Sono stati ritirati: i dettagli della
 * diagnosi stanno nell'intestazione di draft-grade.js. TSI, SOS+ e il voto di
 * fine stagione restano, ma nella pagina squadra e sotto il voto, come indici
 * separati — non come pagelle concorrenti.
 *
 * Per le stagioni già giocate, ogni pick mostra anche come è andata poi
 * (produzione reale da honors bundle) con badge "breakout"/"flop" quando si
 * discosta molto dal proiettato — un confronto in più, non un secondo voto.
 *
 * Per K e DEF il valore pesa anche la produzione reale recente (pesi
 * calibrati empiricamente, vedi player-history.js); per l'attacco lo storico
 * alimenta solo trend e segnali di rischio, non il numero.
 */

import { fetchDraftData, flattenDraft, displayName, SEASONS } from '../data.js?v=601';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { TEAM_KEYS } from '../data/team-config.js?v=539';
import { TEAMS } from './team.js?v=961';
import { getHonorsBundle } from '../data/honors.js?v=731';
import { getSeasonProjections, matchProjection } from '../data/projections.js?v=730';
import { getHistoryIndex, blendValue, riskFlag, trendBadge, historyLine } from '../data/player-history.js?v=599';
import { initPlayerModal } from '../components/player-modal.js?v=897';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { predictSeason } from '../data/draft-predictions.js?v=700';
import { getContextScore, getDraftModel } from '../data/context-score.js?v=689';
import { evaluateLeague, replacementLevels } from '../data/team-eval.js?v=600';
import { computeDraftGrade, gradeBand, getDraftGradeCalib, getAdpDispersion } from '../data/draft-grade.js?v=73';
import { decorateTerms } from '../ui/glossary.js?v=4';
import { bindTooltipRicco } from '../ui/tooltip-ricco.js?v=3';
import { processVsResult, slotChart, boardGrid, leakChart, urgencyChart, marketChart, runsChart, rosterShape } from '../ui/draft-grade-charts.js?v=8';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';

let initialized = false;
let currentYear = null;
const _draftCache = {};

const fmt0 = (n) => Math.round(n).toLocaleString('it-IT');
const fmt1 = (n) => (+n).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ordinal = (n) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
export const POS_ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
export const POS_FALLBACK_PROJ = { K: 125, DEF: 110 }; // media storica di lega, usata solo senza dati

// ─── Init & navigazione ──────────────────────────────────────────

export async function initDraftGrades() {
    if (initialized) return;
    initialized = true;

    const container = document.getElementById('dg-year-selector');
    const content = document.getElementById('draftgrades-content');
    if (!container || !content) return;

    // anni con draft: tutte le stagioni note + l'eventuale draft già fatto
    // per la prossima (appare da solo quando draft_data_{next} esiste)
    // In parallelo: erano otto richieste una dopo l'altra, e la pagina restava
    // vuota per la somma dei tempi invece che per il più lento.
    const nextYear = String(+SEASONS[SEASONS.length - 1] + 1);
    const candidates = [...SEASONS, nextYear];
    await Promise.all(candidates.filter(y => !_draftCache[y]).map(async (y) => {
        _draftCache[y] = await fetchDraftData(y).catch(() => null);
    }));
    const years = candidates.filter(y => _draftCache[y]?.teams);
    if (!years.length) {
        content.innerHTML = `<div class="empty-state"><p class="empty-state-text">No draft available</p></div>`;
        return;
    }

    currentYear = years[years.length - 1];
    // Tendina come nelle altre sezioni (Draft Recap, Players, Waivers): erano
    // ancora le pastiglie di un anno ciascuna, una fila che cresce ogni stagione.
    // Il piu' recente in cima, come altrove.
    const recenti = [...years].reverse();
    const disegnaAnni = () => {
        container.innerHTML = pickDropdownHTML('year',
            recenti.map(y => ({ value: y, label: y })), recenti.indexOf(currentYear));
        bindPickDropdown(container, (id, value) => {
            if (id !== 'year' || value === currentYear) return;
            currentYear = value;
            disegnaAnni();
            loadYear();
        });
    };
    disegnaAnni();

    // click su una card → pagina di analisi della squadra
    // (i giocatori con [data-player-modal] aprono la scheda, non navigano)
    content.addEventListener('click', (e) => {
        if (e.target.closest('details, a, button, [data-player-modal]')) return;
        const card = e.target.closest('.dg-card[data-team-key]');
        if (card) location.hash = `draftgrades/${card.dataset.year}/${card.dataset.teamKey}`;
    });

    initPlayerModal();
    bindTooltipRicco(content);
    // i grafici sono disegnati sulla larghezza vera: si rifanno se cambia
    let lastW = 0, tmr = 0;
    new ResizeObserver(() => {
        const w = content.clientWidth;
        if (!_last || Math.abs(w - lastW) < 24) return;
        clearTimeout(tmr);
        tmr = setTimeout(() => { lastW = w; drawPage(); }, 180);
    }).observe(content);
    loadYear();
}

/** L'ultimo anno calcolato: basta per ridisegnare senza rifare i conti. */
let _last = null;

async function loadYear() {
    const year = currentYear;
    const content = document.getElementById('draftgrades-content');
    content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Grading the ${year} homework...</p></div>`;

    try {
        const picks = flattenDraft(_draftCache[year]);
        const [proj, histIndex, bundle] = await Promise.all([
            getSeasonProjections(year), // proiezioni preseason DELL'ANNO DEL DRAFT
            getHistoryIndex(year).catch(() => null),
            getHonorsBundle(year).catch(() => null),
        ]);
        const actualPlayers = bundle?.players || {};
        const seasonPlayed = Object.keys(actualPlayers).length > 0;

        const evaluator = makeEvaluator(proj, histIndex, year);
        const meta = {
            mode: 'proj',
            label: `${year} preseason projections (Rotowire via Sleeper)`,
            proj, seasonPlayed, actualPlayers,
            detailOf: evaluator.detailOf,
        };
        const grades = computeGrades(picks, evaluator.valueOf, meta);
        const pred = await predictSeason(year, grades).catch(() => null);
        // Context Score (SOS+) da nflverse: layer aggiuntivo, NON tocca il voto.
        // Degradazione graceful: se i dati mancano, ctx resta null.
        const model = await attachContextScores(grades, year).catch(() => null);
        // Team Strength Index (TSI): indice di forza della ROSA. Non è una
        // pagella e non entra nel voto: vive nella pagina squadra.
        await evaluateLeague(grades, year).catch((e) => console.warn('[team-eval]', e));

        // Il Draft Grade: un voto solo, per la pick e per la squadra.
        const [adpDisp, calib] = await Promise.all([
            getAdpDispersion(year).catch(() => null),  // ADP di consenso + dispersione (FFC)
            getDraftGradeCalib().catch(() => null),    // soglie-lettera dai quantili storici
        ]);
        const dg = computeDraftGrade(grades, proj, { adpDisp, calib });
        if (currentYear !== year) return;

        _last = { year, grades, meta, pred, model, dg, calib };
        drawPage();
        setTimeout(() => console.log(`[draftgrades] pick matchate su proiezioni ${year}: ${evaluator.matched()}/${picks.length}`), 0);
    } catch (e) {
        console.error('[draftgrades]', e);
        content.innerHTML = `<div class="empty-state"><p class="empty-state-text">Error computing the grades</p></div>`;
    }
}

/**
 * Il Draft Grade di una stagione, per chi lo deve solo MOSTRARE (la pagina
 * squadra, una tessera per anno). Stesso percorso di loadPostDraftGrades in
 * home.js e loadDraftEdition in magazine.js — proiezioni dell'anno, storico,
 * ADP, soglie — così la lettera è la stessa delle Pagelle: il voto è uno solo.
 * Senza TSI, Monte Carlo e SOS+, che non toccano il voto e costano.
 * In cache la promessa, una per anno. null se manca il draft o un dato.
 */
const _seasonGrades = {};
export function seasonDraftGrade(year) {
    if (_seasonGrades[year]) return _seasonGrades[year];
    _seasonGrades[year] = (async () => {
        try {
            const picks = flattenDraft(await fetchDraftData(year));
            if (picks.length < 4) return null;
            const [proj, histIndex, adpDisp, calib] = await Promise.all([
                getSeasonProjections(year),
                getHistoryIndex(year).catch(() => null),
                getAdpDispersion(year).catch(() => null),
                getDraftGradeCalib().catch(() => null),
            ]);
            const evaluator = makeEvaluator(proj, histIndex, year);
            const grades = computeGrades(picks, evaluator.valueOf, {
                mode: 'proj', proj, seasonPlayed: false, actualPlayers: {},
                detailOf: evaluator.detailOf,
            });
            return computeDraftGrade(grades, proj, { adpDisp, calib });
        } catch (e) {
            console.warn(`[draftgrades] voto ${year} non disponibile:`, e.message);
            return null;
        }
    })();
    return _seasonGrades[year];
}

// ─── Motore di valutazione ───────────────────────────────────────

/**
 * Valutatore condiviso (lista + pagina team): proiezione pura per l'attacco,
 * blend calibrato per K/DEF, più il dettaglio storico per la UI.
 */
export function makeEvaluator(proj, histIndex, year) {
    const cache = new Map();
    let matched = 0;
    const parts = (p) => {
        const key = `${p.player}|${p.pos}`;
        if (cache.has(key)) return cache.get(key);
        const hit = matchProjection(proj, p.player, p.pos);
        if (hit) matched++;
        const projValue = hit?.projPts ?? hit?.ptsStd ?? POS_FALLBACK_PROJ[p.pos] ?? 0;
        const hist = histIndex ? histIndex.forPlayer(p.player, p.pos) : null;
        const blend = blendValue(projValue, hist, p.pos);
        const expAtDraft = hit?.rookieYear ? +year - hit.rookieYear : null;
        const out = { ...blend, hist, expAtDraft, risk: riskFlag(hist, expAtDraft) };
        cache.set(key, out);
        return out;
    };
    return {
        valueOf: (p) => parts(p).value,
        detailOf: (p) => parts(p),
        matched: () => matched,
    };
}

export function computeGrades(picks, valueOf, meta) {
    // valore di ogni pick + baseline "draft perfetto"
    const evaluated = picks.map(p => ({ ...p, value: valueOf(p) }));
    const sorted = [...evaluated.map(p => p.value)].sort((a, b) => b - a);
    evaluated.forEach(p => {
        p.expected = sorted[p.pick - 1] ?? 0;
        p.delta = p.value - p.expected;
        const hit = matchProjection(meta.proj, p.player, p.pos);
        p.adp = hit?.adp ?? null;
        p.actual = meta.seasonPlayed ? (meta.actualPlayers[p.player]?.total ?? null) : null;
    });

    const teams = {};
    evaluated.forEach(p => {
        const key = TEAM_KEYS[displayName(p.team)];
        if (!key) return;
        (teams[key] = teams[key] || []).push(p);
    });

    const leaguePosMedian = {};
    POS_ORDER.forEach(pos => {
        const vals = Object.values(teams)
            .map(list => list.filter(p => p.pos === pos).reduce((s, p) => s + p.value, 0))
            .sort((a, b) => a - b);
        // mediana vera, per qualunque numero di squadre: `(vals[1] + vals[2]) / 2`
        // dava NaN con meno di tre squadre (un draft ancora a metà) e, con
        // quattro, andava bene solo perché i quattro erano sempre presenti
        const m = vals.length >> 1;
        leaguePosMedian[pos] = !vals.length ? 0 : vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
    });

    return Object.entries(teams).map(([key, list]) => {
        const total = list.reduce((s, p) => s + p.value, 0);
        const expected = list.reduce((s, p) => s + p.expected, 0);
        const ratio = expected ? total / expected : 0;

        const byPos = POS_ORDER.map(pos => {
            const val = list.filter(p => p.pos === pos).reduce((s, p) => s + p.value, 0);
            const med = leaguePosMedian[pos] || 1;
            const deltaPct = med ? (val - med) / med * 100 : 0;
            return { pos, val, deltaPct, n: list.filter(p => p.pos === pos).length };
        });

        const withValue = list.filter(p => p.value > 0);
        const best = [...withValue].sort((a, b) => b.delta - a.delta)[0] || null;
        const worst = [...list].sort((a, b) => a.delta - b.delta)[0] || null;

        return { key, list: list.sort((a, b) => a.pick - b.pick), total, expected, ratio, byPos, best, worst };
    }).sort((a, b) => b.ratio - a.ratio);
}

/**
 * Valutatore di FINE STAGIONE basato su VOR (Value Over Replacement): il valore
 * di una pick è la produzione REALE sopra il livello di replacement della lega
 * per quel ruolo. Rende comparabili ruoli diversi (300 pt QB ≠ 300 pt WR) e,
 * dato in pasto a computeGrades, produce un voto retrospettivo con la stessa
 * scala del voto post-draft. Richiede la stagione già giocata (actualPlayers).
 */
export function makeVorEvaluator(picks, actualPlayers) {
    const actualOf = (p) => actualPlayers[p.player]?.total ?? null;
    const repl = replacementLevels(
        picks.map(p => ({ pos: p.pos, __v: actualOf(p) ?? 0 })), '__v');
    return {
        valueOf: (p) => { const a = actualOf(p); return a == null ? 0 : Math.max(0, a - (repl[p.pos] || 0)); },
        replacement: repl,
    };
}

/**
 * Resa di FINE STAGIONE: quanto ha prodotto davvero ogni rosa draftata,
 * misurata in VOR reale, e che quota rappresenta sul totale della lega.
 *
 * NON è un voto e non ha una lettera, di proposito. Il Draft Grade giudica le
 * DECISIONI col board di quel giorno; questo dice com'è finita. Dargli una
 * lettera lo trasformerebbe in una seconda pagella che contraddice la prima —
 * era esattamente il difetto del vecchio "FS". Qui resta un numero, in una
 * sezione a parte della pagina squadra.
 * Ritorna null se la stagione non è stata giocata.
 */
export function computeSeasonDelivery(picks, meta) {
    if (!meta.seasonPlayed) return null;
    const vor = makeVorEvaluator(picks, meta.actualPlayers);
    const grades = computeGrades(picks, vor.valueOf, { ...meta, mode: 'vor' });
    const league = grades.reduce((s, g) => s + g.total, 0) || 1;
    const byKey = {};
    grades
        .slice()
        .sort((a, b) => b.total - a.total)
        .forEach((g, i) => {
            byKey[g.key] = {
                vor: Math.round(g.total),
                share: +(g.total / league).toFixed(3),
                rank: i + 1,
            };
        });
    return { grades, byKey, replacement: vor.replacement };
}

export { gradeBand };

/**
 * Lettera-voto pronta per essere allineata IN COLONNA, non solo colorata:
 * un voto è "B", "C-" o "D" — se si allinea la stringa intera a destra, "C-"
 * (due caratteri) parte prima di "B" (uno solo) e il bordo destro comune non
 * basta a farli leggere come colonna, perché l'occhio segue la LETTERA, non
 * l'ultimo pixel della casella. Qui la base (B/C/D) è il primo figlio di
 * `.dg-grade` e il segno "+"/"-" la segue come fratello senza spostarla: un
 * contenitore a larghezza FISSA con la base allineata a sinistra (vedi
 * `.dg-grade` nel CSS, tarato per ogni riga che lo usa) la mantiene sempre
 * nello stesso punto, con o senza segno. Il colore sta sul contenitore, non
 * sulla lettera, perché il segno è un fratello e non un discendente di
 * `.dg-letter` — da solo resterebbe nel colore di default.
 * Condivisa fra la lista di riepilogo qui sotto e il widget "How the draft
 * went" della home (js/sections/home.js).
 */
export function gradeLetterHTML(letter) {
    const sign = /[+-]$/.exec(letter)?.[0] || '';
    const base = sign ? letter.slice(0, -1) : letter;
    return `
    <span class="dg-grade dg-letter--${gradeBand(letter)}">
        <span class="dg-letter">${base}</span>${sign ? `<span class="dg-letter-sign">${sign}</span>` : ''}
    </span>`;
}

/** Badge "com'è andata poi" — confronta produzione reale con la proiezione */
export function outcomeBadge(p) {
    if (p.actual == null || p.value < 15) return '';
    const ratio = p.value > 0 ? p.actual / p.value : (p.actual > 50 ? 99 : 0);
    if (ratio >= 1.35) return `<span class="dg-badge dg-badge--up">breakout</span>`;
    if (ratio <= 0.55) return `<span class="dg-badge dg-badge--down">flop</span>`;
    return '';
}

/** Lettura data-driven della strategia (prime scelte + tempistiche ruoli) */
export function strategyLine(list) {
    const early = list.filter(p => p.round <= 3).map(p => p.pos);
    const count = (pos) => early.filter(x => x === pos).length;
    const firstOf = (pos) => list.find(p => p.pos === pos)?.round ?? null;
    const parts = [];
    if (count('RB') >= 2) parts.push(`RB-heavy start (${count('RB')} RBs in the first 3 rounds)`);
    else if (count('WR') >= 2) parts.push(`receivers first (${count('WR')} WRs in the first 3 rounds)`);
    else parts.push(`balanced start (${early.join(', ') || '—'})`);
    const qbR = firstOf('QB');
    if (qbR) parts.push(qbR <= 3 ? `QB early, round ${qbR}` : qbR >= 8 ? `QB pushed back to round ${qbR}` : `QB in round ${qbR}`);
    const kR = firstOf('K'), dR = firstOf('DEF');
    const earliest = Math.min(kR ?? 99, dR ?? 99);
    if (earliest <= 10) parts.push(`K/DEF taken as early as round ${earliest} — a bold call, to put it kindly`);
    return parts.join(' · ');
}

// ─── Rendering ───────────────────────────────────────────────────

/**
 * Attacca a ogni pick d'attacco il Player Context Score (SOS+) da nflverse.
 * NON modifica value/expected/ratio: le pagelle restano identiche (il modello
 * di regressione non è adottato, vedi build-draft-model.mjs). Aggiunge solo il
 * layer informativo (sub-score, floor/ceiling, bust%). Ritorna il modello.
 */
async function attachContextScores(grades, year) {
    const model = await getDraftModel();
    const OFF = new Set(['QB', 'RB', 'WR', 'TE']);
    const tasks = [];
    for (const g of grades) for (const p of g.list) {
        if (!OFF.has(p.pos)) continue;
        tasks.push(getContextScore({ name: p.player, pos: p.pos, team: p.nfl, year: +year, projValue: p.value })
            .then(ctx => { p.ctx = ctx; }).catch(() => { p.ctx = null; }));
    }
    await Promise.all(tasks);
    for (const g of grades) {
        const cs = g.list.map(p => p.ctx?.contextScore).filter(v => v != null);
        g.sosAvg = cs.length ? Math.round(cs.reduce((a, b) => a + b, 0) / cs.length) : null;
    }
    return model;
}

function drawPage() {
    const content = document.getElementById('draftgrades-content');
    if (!_last || !content) return;
    content.innerHTML = renderGrades(_last, content.clientWidth);
    // la larghezza vera è quella del blocco, non del contenitore: si misura
    // dopo il primo disegno e, se diversa, si ridisegna una volta
    const real = content.querySelector('.dg2-blk')?.clientWidth;
    if (real && Math.abs(real - Math.min(1100, content.clientWidth)) > 4) content.innerHTML = renderGrades(_last, real);
    decorateTerms(content);   // i termini si marcano sul testo disegnato
    loadHeadshots(content, _last.year);
    legaCarosello(content);
}

/**
 * La pagina di lega: due voti per squadra (Decisions e Roster on paper), poi i
 * grafici che li spiegano. Il dettaglio di ogni squadra sta nella sua pagina
 * (#draftgrades/{anno}/{squadra}), a un clic dalla pagella: qui si confrontano
 * le quattro.
 */
function renderGrades({ year, grades, meta, pred, model, dg, calib }, width) {
    if (!dg) {
        return `<div class="empty-state"><p class="empty-state-text">The ${year} draft can't be graded: projections are missing.</p></div>`;
    }
    const T = Object.fromEntries(Object.keys(dg.byKey).map(k => [k, {
        name: TEAMS[k]?.name || k, abbr: (TEAMS[k]?.name || k).split(' ')[0], logo: TEAMS[k]?.logo || '', color: TEAM_PALETTE[k]?.bright || TEAMS[k]?.color || '#888',
    }]));
    const C = { year, dg, grades, pred, meta, calib, T, W: Math.max(300, Math.min(1100, width)), letterHTML: gradeLetterHTML };
    const review = meta.seasonPlayed
        ? `<a class="dr-xlink" href="#draftreview">See how the ${year} draft really played out — injuries, busts, waiver fixes <span aria-hidden="true">→</span></a>` : '';
    const safe = (fn) => { try { return fn(C); } catch (e) { console.warn('[draftgrades]', fn.name, e); return ''; } };
    return `
    <div class="dg2-page dr-page">
    ${carosello(C)}
    ${review}
    ${safe(processVsResult)}
    ${safe(slotChart)}
    ${safe(boardGrid)}
    ${safe(leakChart)}
    ${safe(urgencyChart)}
    ${safe(marketChart)}
    ${safe(runsChart)}
    ${safe(rosterShape)}
    ${methodNote(year, meta, pred, model, dg)}
    </div>`;
}

/**
 * Come si legge il voto: nota metodologica in fondo alla pagina. Dichiara i
 * pesi (che sono una scelta di design, non una taratura) e cosa NON è un voto.
 */
/* ─── Le card per squadra, una alla volta ─────────────────────────
 * In cima alla pagina: le quattro pagelle fanno da linguette, sotto la card
 * di una squadra sola, e si scorre fra le quattro (frecce, linguette, swipe,
 * tastiera). La squadra mostrata si ricorda (`_carKey`): la pagina si
 * ridisegna al ridimensionamento e senza tornerebbe sempre alla prima. */
let _carKey = null;

function carosello(C) {
    const { dg, grades, year, meta, pred } = C;
    const keys = dg.ranking.filter(k => grades.some(g => g.key === k));
    if (!keys.includes(_carKey)) _carKey = keys[0];
    // le linguette sono le pagelle di prima, a misura piena: cliccandole si
    // sceglie la card sotto, non si cambia pagina
    const tabs = keys.map((k, i) => {
        const t = dg.byKey[k], R = t.roster, p = pred?.byTeam?.[k];
        return `
        <button type="button" class="dg2-card dg2-tab${k === _carKey ? ' is-on' : ''}" data-car="${i}" role="tab" aria-selected="${k === _carKey}" style="--tm:${C.T[k].color}">
            <header><img src="${C.T[k].logo}" alt="" onerror="this.style.display='none'">
                <b>${C.T[k].name}</b>${t.slot ? `<span class="dg2-slot">#${t.slot} slot</span>` : ''}</header>
            <div class="dg2-grades">
                <div><small>Decisions</small>${gradeLetterHTML(t.letter)}<em>${t.grade} · ${ordinal(t.rank)}</em></div>
                <div><small>Roster on paper</small>${gradeLetterHTML(R.letter)}<em>${R.grade} · ${ordinal(R.rank)}</em></div>
            </div>
            <p class="dg2-why">${t.why}</p>
            ${p ? `<footer><span>Forecast <b>${p.record}</b></span><span>Super Bowl <b>${p.sbPct}%</b></span></footer>` : ''}
        </button>`;
    }).join('');
    const slides = keys.map(k => `<div class="dg2-slide" role="tabpanel">${teamCard(grades.find(g => g.key === k), year, meta, pred, dg.byKey[k])}</div>`).join('');
    return `
    <section class="dg2-car" aria-roledescription="carousel" aria-label="Team draft cards">
        <div class="dg2-tabs" role="tablist">${tabs}</div>
        <div class="dg2-car-frame">
            <button type="button" class="dg2-car-arr dg2-car-arr--prev" aria-label="Previous team">‹</button>
            <div class="dg2-car-track" tabindex="0">${slides}</div>
            <button type="button" class="dg2-car-arr dg2-car-arr--next" aria-label="Next team">›</button>
        </div>
    </section>`;
}

function legaCarosello(root) {
    const car = root.querySelector('.dg2-car');
    if (!car) return;
    const track = car.querySelector('.dg2-car-track');
    const tabs = [...car.querySelectorAll('.dg2-tab')];
    const keys = _last.dg.ranking.filter(k => _last.grades.some(g => g.key === k));
    const n = tabs.length;
    let cur = Math.max(0, keys.indexOf(_carKey));
    const segna = (i) => {
        cur = i; _carKey = keys[i];
        tabs.forEach((b, j) => { b.classList.toggle('is-on', j === i); b.setAttribute('aria-selected', j === i); });
        const bar = car.querySelector('.dg2-tabs');
        if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: tabs[i].offsetLeft - bar.offsetLeft - 16, behavior: 'smooth' });
        car.querySelector('.dg2-car-arr--prev').disabled = i === 0;
        car.querySelector('.dg2-car-arr--next').disabled = i === n - 1;
    };
    const vai = (i, liscio = true) => {
        i = Math.max(0, Math.min(n - 1, i));
        track.scrollTo({ left: i * track.clientWidth, behavior: liscio ? 'smooth' : 'instant' });
        segna(i);
    };
    vai(cur, false);
    tabs.forEach((b, i) => b.addEventListener('click', () => vai(i)));
    car.querySelector('.dg2-car-arr--prev').addEventListener('click', () => vai(cur - 1));
    car.querySelector('.dg2-car-arr--next').addEventListener('click', () => vai(cur + 1));
    track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); vai(cur - 1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); vai(cur + 1); }
    });
    // lo swipe: la card su cui si ferma lo scroll diventa quella attiva
    let t = 0;
    track.addEventListener('scroll', () => {
        clearTimeout(t);
        t = setTimeout(() => {
            const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
            if (i !== cur) segna(i);
        }, 90);
    }, { passive: true });
}

/** Chip SOS+ (+ badge flop se il modello stima alto rischio). */
function sosChip(ctx) {
    if (!ctx || ctx.contextScore == null) return '';
    const bust = ctx.bustProb != null && ctx.bustProb >= 0.4
        ? ` <span class="dg-bust" title="Model-estimated flop probability (Brier score beats the base rate in 6 of 7 seasons)">flop ${Math.round(ctx.bustProb * 100)}%</span>` : '';
    return `<span class="dg-sos" title="Player Context Score (SOS+): NFL offense, volume, efficiency, schedule, trend">SOS+ ${ctx.contextScore}</span>${bust}`;
}

/**
 * Card di una squadra. Gerarchia: i due voti, poi i NUMERI che li spiegano,
 * poi la frase. Nessun indicatore di supporto porta una lettera (regola 1).
 */
function teamCard(g, year, meta, pred, d) {
    const t = TEAMS[g.key];

    const bars = g.byPos.map(({ pos, val, deltaPct, n }) => {
        const cls = deltaPct >= 15 ? ' dg-bar--strong' : deltaPct <= -15 ? ' dg-bar--weak' : '';
        const w = Math.max(4, Math.min(100, 50 + deltaPct / 2));
        return `
        <div class="dg-bar${cls}">
            <span class="dg-bar-pos">${pos}</span>
            <span class="dg-bar-track"><span style="width:${w}%"></span></span>
            <span class="dg-bar-val">${fmt0(val)} pt <small>(${n})</small></span>
            <span class="dg-bar-delta">${deltaPct >= 0 ? '+' : ''}${Math.round(deltaPct)}%</span>
        </div>`;
    }).join('');

    const c = d?.components;
    const support = c ? `
        <div class="dg-support">
            <div class="dg-support-item">
                <span class="dg-support-label">Reachable lineup drafted</span>
                <span class="dg-support-val">${Math.round(c.capture * 100)}<small>%</small></span>
                <span class="dg-support-rank">${fmt0(c.starterVOR)} of ${fmt0(c.ceilingVOR)} VOR these slots allowed</span>
            </div>
            <div class="dg-support-item">
                <span class="dg-support-label">Draft efficiency</span>
                <span class="dg-support-val">${c.efficiencyGrade}<small>/100</small></span>
                <span class="dg-support-rank">average pick, weighted by round</span>
            </div>
            <div class="dg-support-item">
                <span class="dg-support-label">Value in the starters</span>
                <span class="dg-support-val">${Math.round(c.starterShare * 100)}<small>%</small></span>
                <span class="dg-support-rank">of everything drafted</span>
            </div>
        </div>` : '';

    const pickBox = (p, kind) => {
        if (!p) return '';
        const r = d?.picks?.find(x => x.pick === p.pick) || null;
        const title = kind === 'best' ? 'Best decision' : 'Weakest decision';
        const det = meta.detailOf?.(p);
        const histRow = det?.hist?.seasons?.length
            ? `<span class="dg-pick-hist">${historyLine(det.hist, p.pos)} ${trendBadge(det.hist)}</span>` : '';
        const surv = r ? (r.survivalBand === 'gone' ? 'would have been gone next turn'
            : r.survivalBand === 'lasted' ? 'would have lasted to your next turn'
            : r.survivalBand === 'tossup' ? 'a coin flip to last' : '') : '';
        return `
        <div class="dg-pick dg-pick--${kind}" data-player-modal
             data-player-name="${p.player}" data-pos="${p.pos}" data-nfl="${p.nfl || ''}" data-year="${year}">
            <img class="dg-headshot" src="images/fallback-player.svg" alt="${p.player}"
                 data-player-name="${p.player}" data-team="${p.nfl}" data-pos="${p.pos}">
            <div class="dg-pick-info">
                <span class="dg-pick-kind">${title}</span>
                <span class="dg-pick-name">${p.player} <small>${p.pos}${p.nfl ? ` · ${p.nfl}` : ''}</small></span>
                <span class="dg-pick-meta">pick #${p.pick} · round ${p.round}${r ? ` · ${r.grade}/100` : ''}</span>
                <span class="dg-pick-val">${fmt0(p.value)} pt ${det?.wHist ? 'expected (projection + history)' : 'projected'}${surv ? ` <small>${surv}</small>` : ''}</span>
                ${p.ctx ? `<span class="dg-pick-sos">${sosChip(p.ctx)}${p.ctx.floor != null ? ` <small>range ${fmt0(p.ctx.floor)}–${fmt0(p.ctx.ceiling)}</small>` : ''}</span>` : ''}
                ${histRow}
                ${p.actual != null ? `<span class="dg-pick-actual">then: ${fmt0(p.actual)} real pt ${outcomeBadge(p)}</span>` : ''}
            </div>
        </div>`;
    };

    const rows = g.list.map(p => {
        const det = meta.detailOf?.(p);
        const risk = det?.risk?.level === 'alto'
            ? `<span class="dg-risk" title="${det.risk.label}">!</span>` : '';
        const r = d?.picks?.find(x => x.pick === p.pick) || null;
        return `
        <div class="dg-row" data-player-modal
             data-player-name="${p.player}" data-pos="${p.pos}" data-nfl="${p.nfl || ''}" data-year="${year}">
            <span class="dg-row-pick">#${p.pick}</span>
            <span class="allpro-pos pos-${p.pos.toLowerCase().replace('/', '')}">${p.pos}</span>
            <span class="dg-row-name">${p.player}${risk}</span>
            <span class="dg-row-val">${fmt0(p.value)}</span>
            ${r ? `<span class="dg-row-grade dg-letter--${gradeBand(r.letter)}">${r.letter}</span>` : ''}
            ${p.ctx?.contextScore != null ? `<span class="dg-row-sos" title="Player Context Score (SOS+)">SOS+ ${p.ctx.contextScore}</span>` : ''}
            ${det?.hist ? trendBadge(det.hist) : ''}
            ${outcomeBadge(p)}
        </div>`;
    }).join('');

    const stack = (label, letter, grade) => `
        <div class="dg-grade-stack"><small class="dgt-two-l">${label}</small>
            <span class="dg-letter dg-letter--big dg-letter--${gradeBand(letter)}">${letter}</span>
            <span class="dg-grade-score">${grade}<small>/100</small></span></div>`;

    return `
    <article class="mosaic-card mc-wide dg-card mc-in" data-team-key="${g.key}" data-year="${year}" style="--team-color:${t.color};--card-glow:${t.color}">
        <header class="dg-head">
            <img class="dg-head-logo" src="${t.logo}" alt="${t.name}" onerror="this.style.display='none'">
            <div class="dg-head-info">
                <h2 class="mc-title">${t.name}</h2>
                <span class="dg-head-meta">${d ? `${ordinal(d.rank)} in decisions, ${ordinal(d.roster.rank)} roster on paper${d.slot ? ` · picking from the #${d.slot} slot` : ''} · ` : ''}${fmt0(g.total)} points projected at the draft</span>
                ${d ? `<p class="dg-why">${d.why}</p>` : ''}
                <span class="dg-cta">Full draft analysis →</span>
            </div>
            ${d ? `<div class="dgt-two">${stack('Decisions', d.letter, d.grade)}${stack('Roster on paper', d.roster.letter, d.roster.grade)}</div>` : ''}
        </header>
        ${support}
        <div class="dg-body">
            <div class="dg-col">
                <span class="mc-kicker">Positions vs league median</span>
                <div class="dg-bars">${bars}</div>
                <span class="mc-kicker">Strategy</span>
                <p class="dg-strategy">${strategyLine(g.list)}</p>
            </div>
            <div class="dg-col">
                ${pickBox(d?.bestPick ? g.list.find(p => p.pick === d.bestPick.pick) : g.best, 'best')}
                ${pickBox(d?.worstPick ? g.list.find(p => p.pick === d.worstPick.pick) : g.worst, 'worst')}
                <details class="dg-details">
                    <summary>All ${g.list.length} picks</summary>
                    <div class="dg-rows">${rows}</div>
                </details>
            </div>
        </div>
        ${predStrip(pred, g.key)}
    </article>`;
}

/** Striscia pronostico in fondo alla card: record previsto e chance Super Bowl. */
function predStrip(pred, teamKey) {
    const p = pred?.byTeam?.[teamKey];
    if (!p) return '';
    return `
    <div class="dg-pred">
        <div class="dg-pred-item">
            <span class="dg-pred-label">Season forecast</span>
            <span class="dg-pred-value">${p.record}</span>
            <small>${fmt1(p.expW)} expected wins out of ${pred.weeks}</small>
        </div>
        <div class="dg-pred-item">
            <span class="dg-pred-label">Projected average</span>
            <span class="dg-pred-value">${fmt1(p.muAvg)} pt</span>
            <small>per week, byes included</small>
        </div>
        <div class="dg-pred-item dg-pred-item--sb">
            <span class="dg-pred-label">Super Bowl odds</span>
            <span class="dg-pred-value">${p.sbPct}%</span>
            <span class="dg-pred-bar"><span style="width:${Math.min(100, p.sbPct)}%"></span></span>
        </div>
    </div>`;
}

function methodNote(year, meta, pred, model, dg) {
    const w = dg?.weights;
    return `<p class="dg-footnote">
    Every draft gets <b>two grades</b>, because they answer two different questions. <b>Decisions</b>: how right were the calls from where the team was picking? ${w ? `It weighs how much of the best lineup the team's own turns allowed was actually drafted (${Math.round(w.talent * 100)}%) and the pick-by-pick grades, weighted by draft capital (${Math.round(w.efficiency * 100)}%).` : ''} A pick is measured against the players realistically in contention at that moment and against the best of them who would still have been there at the team's next turn, so the first and the fifteenth round sit on the same scale. <b>Roster on paper</b>: how strong is the starting lineup that came out, against the league average that year? It depends on the decisions and on the slot drawn — with the last pick of a 4-team snake you can make every right call and still end up shortest.
    Both letter scales are the empirical quantiles of every team draft since 2019, so an A is as rare now as it was then${dg && !dg.calibrated ? ' (defaults in use: the calibration file is missing)' : ''}. Since 2019 the roster on paper has tracked real regular-season points better (ρ +0.46) than the decisions (+0.34).
    Values come from ${meta.label}${year === '2019' ? ', with no ADP available for 2019: survival is estimated from projected value alone' : ', with real consensus ADP and its dispersion behind every survival estimate'}. For kicker and defense the value also weighs recent real production (60% and 35%), which across 419 picks from 2019-2025 markedly improves the forecast. Nothing on this page uses what happened after the draft.
    ${pred ? `Forecasts and Super Bowl odds: Monte Carlo across ${fmt0(pred.iterations)} seasons simulated from the draft values — optimal lineup week by week${pred.byesKnown ? ' with real NFL bye weeks' : ' (bye weeks not available for this season)'}, league schedule, playoffs, weekly per-player variability.` : ''}
    ${model ? '<b>SOS+</b> and <b>TSI</b> are context indices on each team page, not grades.' : ''}
    </p>`;
}

/** Headshot async (stesso pattern di draft/analisi) */
function loadHeadshots(root, year) {
    root.querySelectorAll('.dg-headshot').forEach(async (img) => {
        img.onerror = () => {
            if (!img.src.endsWith('fallback-player.svg')) img.src = 'images/fallback-player.svg';
        };
        try {
            const url = await playerImageService.getPlayerImageUrl(
                img.dataset.playerName, img.dataset.team, img.dataset.pos, year);
            if (url) img.src = url;
        } catch { /* resta il fallback */ }
    });
}
