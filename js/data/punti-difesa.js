/**
 * I punti di lega di una DIFESA, da una riga di statistiche Sleeper.
 *
 * Il pezzo difficile sono i punti concessi, che il regolamento paga a fasce
 * PARTITA PER PARTITA: il totale di stagione non basta a ricostruirli. Sleeper
 * pero' dice quante partite sono finite in ogni fascia (`pts_allow_1_6`,
 * `pts_allow_21_27`…), e le sue fasce sono esattamente le nostre. Quindi:
 * partite nella fascia × punti della fascia, piu' sack, intercetti, fumble
 * recuperati, TD, safety.
 *
 * Funziona sulla riga di una stagione, di una giornata o di una somma di
 * giornate (le fasce e i conteggi si sommano): per questo la usano tutti, da
 * Players a All stats. Validato settimana per settimana sulle difese in rosa
 * nel 2025: 55 su 58 uguali al centesimo ai punti ufficiali della lega. Le
 * altre tre sono 2 punti SOTTO — un'azione che la lega conta e Sleeper non
 * registra — quindi il numero puo' solo sottostimare, e di poco.
 */
import { LEAGUE_SCORING } from './scoring.js?v=594';

const FASCE_SLEEPER = ['pts_allow_0', 'pts_allow_1_6', 'pts_allow_7_13', 'pts_allow_14_20',
    'pts_allow_21_27', 'pts_allow_28_34', 'pts_allow_35p'];

// Per chi ha giocato, un conteggio assente e' 0 (Sleeper non manda i campi che
// valgono zero).
const conta = (v) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

/** Punti-lega di una difesa dalle statistiche grezze `r`; `null` se le fasce non combaciano. */
export function puntiDifesa(r) {
    const S = LEAGUE_SCORING;
    // Se un giorno il regolamento cambiasse il numero di fasce, l'abbinamento
    // salterebbe: meglio nessun numero che uno sbagliato.
    const fasce = S.def_pts_allowed_tiers || [];
    if (fasce.length !== FASCE_SLEEPER.length) return null;
    let p = FASCE_SLEEPER.reduce((acc, k, i) => acc + conta(r[k]) * fasce[i][1], 0);
    p += conta(r.sack) * S.sack + conta(r.int) * S.def_int + conta(r.fum_rec) * S.fum_rec
        + conta(r.def_td) * S.def_td + conta(r.def_st_td) * S.def_ret_td
        + conta(r.safe) * S.safety + conta(r.def_2pt) * S.def_two_pt_ret;
    return +p.toFixed(1);
}

/** Una copia della mappa di `getSeasonStats` / `getWeekStats` con i punti di lega anche alle difese. */
export function conPuntiDifese(mappa) {
    const out = new Map();
    for (const [k, e] of mappa) {
        out.set(k, e.pos === 'DEF' && e.ptsLeague == null ? { ...e, ptsLeague: puntiDifesa(e.raw || {}) } : e);
    }
    return out;
}
