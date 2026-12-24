/**
 * Elezioni Hall of Fame — logica di ballottaggio condivisa tra la sezione
 * dedicata (js/sections/halloffame.js) e chiunque altro debba sapere se un
 * giocatore è stato eletto (es. player-modal.js per la card dorata).
 *
 * Si elegge solo chi si e' RITIRATO davvero (chiesto dall'utente): data/model/retired.json,
 * scritto da scripts/espn/build_retired.py: ritiro annunciato, oppure due stagioni intere
 * fuori da ogni rosa NFL. Chi torna a giocare esce dalla scheda, ma se era gia' eletto resta.
 * Un giocatore è eleggibile WAIT_YEARS anni pieni dopo l'ultima apparizione
 * nei dati (classe X → ritirati entro X-4), con almeno MIN_SEASONS stagioni,
 * DEF escluse. Ballottaggio cumulativo: chi non viene eletto resta candidato
 * negli anni successivi. Un eletto all'anno dal FIRST_CLASS_YEAR.
 */

import { CURRENT_SEASON } from '../data.js?v=601';
import { buildCareers, getPlayerAwards } from './careers.js?v=654';
import { chiaveNome } from './depth-usage.js?v=2';

/* La prima classe è il 2026: nel 2025 non si è eletto nessuno. */
export const FIRST_CLASS_YEAR = 2026;
export const MIN_SEASONS = 3;
/** Anni pieni di attesa dopo l'ultima stagione giocata prima di finire sulla
 *  scheda. Classe X → ultima stagione entro X - WAIT_YEARS - 1. */
export const WAIT_YEARS = 3;
const SB_BONUS = 120;
const TOP1_BONUS = 80;
const ALLPRO1_BONUS = 120;
const ALLPRO2_BONUS = 60;

let _classes = null;

/** Il punteggio con cui si vota: punti in carriera piu' i bonus. */
export const punteggio = (c) => c.totPts
    + SB_BONUS * c.sbWins
    + TOP1_BONUS * c.top1Count
    + ALLPRO1_BONUS * c.firstTeam
    + ALLPRO2_BONUS * c.secondTeam;

let _ritirati = null;
/** chiaveNome → { year: prima classe che puo' votarlo, back: classe da cui non vale piu' }. */
async function ritirati() {
    return (_ritirati ??= fetch('data/model/retired.json', { cache: 'no-cache' })
        .then(r => { if (!r.ok) throw new Error(`retired.json ${r.status}`); return r.json(); })
        .then(d => new Map(Object.entries(d.players)))
        .catch(e => { _ritirati = null; throw e; }));
}

const ritirato = (r, year) => !!r && r.year <= year && !(r.back <= year);

/** Chi puo' essere votato nella classe `year`, senza i gia' eletti. */
const candidati = (careers, year, eletti, via) => [...careers.values()].filter(c =>
    c.position !== 'DEF' &&
    (!via || ritirato(via.get(chiaveNome(c.name)), year)) &&
    c.lastSeason <= String(year - WAIT_YEARS - 1) &&
    c.seasons.size >= MIN_SEASONS &&
    !eletti.has(c.name)
);

function electClasses(careers, via, fino = Number(CURRENT_SEASON)) {
    const classes = [];
    const inducted = new Set();

    for (let year = FIRST_CLASS_YEAR; year <= fino; year++) {
        const ballot = candidati(careers, year, inducted, via);

        if (!ballot.length) {
            classes.push({ year, inductee: null });
            continue;
        }

        const scored = ballot.map(c => ({ career: c, score: punteggio(c) })).sort((a, b) => b.score - a.score);

        const winner = scored[0];
        inducted.add(winner.career.name);
        classes.push({ year, inductee: winner.career });
    }

    return classes;
}

/** Classi di elezione (FIRST_CLASS_YEAR → oggi): [{year, inductee|null}]. Cache in memoria. */
export async function electHallOfFame() {
    if (_classes) return _classes;
    // buildCareers popola già firstTeam/secondTeam (oltre a mvp, sbWins, top1)
    const [careers, via] = await Promise.all([buildCareers(), ritirati()]);
    return (_classes = electClasses(careers, via));
}

/**
 * Tutto quello che mostra la pagina (js/ui/hall.js): gli eletti dal piu' recente,
 * e la scheda dell'anno dopo. `fino` e `tutti` (vale anche chi
 * gioca ancora) servono al banco di prova per vedere la sala piena.
 */
export async function datiHall(fino = Number(CURRENT_SEASON), tutti = false) {
    const [careers, via] = await Promise.all([buildCareers(), tutti ? null : ritirati()]);
    const eletti = electClasses(careers, via, fino).filter(x => x.inductee);
    const gia = new Set(eletti.map(x => x.inductee.name));
    const anno = fino + 1;
    const scheda = candidati(careers, anno, gia, via).sort((a, b) => punteggio(b) - punteggio(a));
    return {
        eletti: await Promise.all([...eletti].reverse().map(async x => ({
            anno: x.year, c: x.inductee, premi: await getPlayerAwards(x.inductee.name),
        }))),
        anno, quanti: scheda.length,
        // i primi cinque, in ordine alfabetico: quello dei punti direbbe chi entra
        finalisti: scheda.slice(0, 5).sort((a, b) => cognomeDi(a).localeCompare(cognomeDi(b))),
    };
}
const cognomeDi = (c) => c.name.replace(/\s+(Jr\.?|Sr\.?|I{2,3}|IV|V)$/, '').split(' ').slice(1).join(' ');

/** Anno di elezione del giocatore (nome esatto), o null se non eletto. */
export async function getHallOfFameYear(name) {
    const classes = await electHallOfFame();
    return classes.find(cl => cl.inductee?.name === name)?.year ?? null;
}
