/* ── Il caricamento a pagina intera, seconda versione: una giocata vera ────
   Ventidue omini in campo, due squadre di due colori, ripresi di lato come in
   TV: lo stesso stile dell'allenamento (loading-practice.js), ma su un'azione
   intera. Quattro giocate — un passaggio, una corsa, un punt, un kickoff —
   ognuna chiusa da un placcaggio, cucite in un drive continuo: fra l'una e
   l'altra ci si rialza, si fa lo huddle e ci si schiera sulla nuova linea di
   scrimmage (vedi `COPIONE` e `transizione`).

   Gli omini sono quelli dell'allenamento e si muovono col suo motore
   (`motore`): stessa corsa, stesso lancio, stessa presa, stesso calcio. Qui
   c'e' solo quello che serve a una partita:

   - IL CAMPO in prospettiva. X = yard lungo il campo (l'attacco della
     squadra A va a destra, la linea di scrimmage e' a 0), Z = yard di
     larghezza (0 la laterale lontana, 53.3 quella vicina). Chi e' piu'
     vicino sta piu' in basso ed e' piu' grande; la camera segue la palla.
   - LE GIOCATE sono dati: per ogni giocatore la strada (`via`, fotogrammi
     [t, X, Z]), le azioni a tempo (blocco, lancio, presa, placcaggio…) e,
     dove serve, `segue`: dopo un certo istante insegue il portatore. Le
     strade si calcolano UNA volta al montaggio, a 60 Hz, e da li' si leggono:
     cosi' la falcata viene dalla strada fatta, come nell'allenamento, e la
     scena resta una funzione del tempo (il banco la ferma e la scorre).
   - LA PALLA vive nel mondo: in mano a qualcuno sta nel suo `slot` (gira e
     cade con lui), in volo e' un punto (X, Z, altezza) proiettato.
   - IL PLACCAGGIO: chi placca si tuffa (ruota in avanti attorno ai piedi,
     braccia tese), il portatore cade avanti o indietro secondo il colpo, e
     restano a terra fino alla fine della giocata. */

import { motore as M } from './loading-practice.js';

const { P, IN_PIEDI, CESTO, PRESA_CORSA, AL_PETTO, CICLO, T_RILASCIO, CALCIO_DA, CALCIO_A, PIEDE_IMPATTO, DEG,
    clamp, tratto, lerp, liscio, mod, misto, lancia, riceve, passo, calcio, giunti, mani,
    nuovoOmino, nuovaPalla, el, manoDelLancio, GIRI_AL_SECONDO } = M;

const LARGO = 53.3;
const U = 1.9 / 38;      // yard per unita' del disegno: un omino (38 unita') e' alto 1.9 yard
const HZ = 60;
const SNAP = 0.7;
const ASSE = 26.7;       // il centro del campo in larghezza

/* ── pose di partita ───────────────────────────────────────────────────── */
// tre punti (linee): una mano a terra sotto la spalla, l'altra sul ginocchio
const TRE_PUNTI = P({ L: 72, h: -14, tA: 62, sA: -110, tB: 30, sB: -80, aA: 4, fA: 0, aB: 28, fB: 24 });
// due punti (ricevitori, linebacker, secondary): piegati, mani avanti
const DUE_PUNTI = P({ L: 30, h: -10, tA: 30, sA: -42, tB: 8, sB: -30, aA: 22, fA: 46, aB: 14, fB: 54 });
const PRONTO = P({ L: 22, aA: 18, fA: 40, aB: 10, fB: 48 });
const BRACCIA_BLOCCO = { L: 38, h: -12, aA: 78, fA: -6, aB: 72, fB: 2 };
const TUFFO = P({ L: 6, h: -6, tA: -8, sA: -12, tB: -30, sB: -24, aA: 156, fA: 8, aB: 146, fB: 14 });
const A_TERRA = { tA: 18, sA: -34, tB: -12, sB: -40 };

/* ── le giocate ────────────────────────────────────────────────────────── */
/* Ogni giocatore: { sq: 'a'|'b', via: [[t,X,Z]…], az: [[da, a, tipo, opz]…],
   segue: { da, chi, dx, dz, v }, posa: la posa d'attesa prima dello snap }.
   `az` con `a` = Infinity resta fino alla fine (chi e' a terra). */
const inf = Infinity;
const linea = (sq, X, Z, opz = {}) => ({ sq, via: [[0, X, Z]], posa: TRE_PUNTI, ...opz });

function giocataPassaggio() {
    const T_LANCIO = 2.25, T_PRESA = 2.85, T_COLPO = 3.85;
    const protegge = (chi, fino = 3.4) => ({ marca: { da: SNAP + 0.04, chi, verso: 'QB', v: 4.5, fino } });
    const g = {
        nome: 'pass', T: 5.9, los: 0, primo: 10,
        squadre: {
            // la tasca: ognuno si mette fra il suo uomo e il QB e cede un passo alla volta
            C: linea('a', -0.7, ASSE, { via: [[0, -0.7, ASSE], [1.2, -1.4, ASSE], [3.4, -2.2, ASSE]], az: [[SNAP, SNAP + 0.22, 'snap'], [SNAP + 0.22, 3.4, 'blocco']], guarda: [[SNAP, 3.4, 1]] }),
            LG: linea('a', -0.8, 24.9, { ...protegge('DT1'), az: [[SNAP + 0.1, 3.4, 'blocco']] }),
            RG: linea('a', -0.8, 28.5, { ...protegge('DT2'), az: [[SNAP + 0.1, 3.4, 'blocco']] }),
            LT: linea('a', -0.9, 23.1, { ...protegge('DE1', 5), az: [[SNAP + 0.1, 3.4, 'blocco']] }),
            RT: linea('a', -0.9, 30.3, { ...protegge('DE2', 5), az: [[SNAP + 0.1, 3.4, 'blocco']] }),
            // arretra guardando la difesa: backpedal, non si gira
            QB: { sq: 'a', posa: PRONTO, via: [[0, -5, ASSE], [SNAP + 0.35, -5, ASSE], [1.7, -7.2, ASSE], [3.2, -7.2, ASSE], [4.4, -5.5, 27]], guarda: [[0, inf, 1]],
                az: [[SNAP, SNAP + 0.5, 'prendeSnap', { t: SNAP + 0.3 }], [T_LANCIO - T_RILASCIO, T_LANCIO - T_RILASCIO + 1.4, 'lancio', { d: 1 }]] },
            RB: { sq: 'a', posa: PRONTO, via: [[0, -5, 28.7], [SNAP + 0.45, -5, 28.7], [1.35, -4.4, 29.6], [3.4, -4.8, 29.6]], az: [[1.3, 3.6, 'blocco']], guarda: [[0, 3.6, 1]] },
            TE: linea('a', -0.9, 32.4, { via: [[SNAP, -0.9, 32.4], [1.6, 6, 32.6], [2.6, 13, 33.2], [3.6, 17.5, 32.4], [4.6, 19, 31]] }),
            WR1: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.5, 7], [1.2, 3.5, 7], [3.4, 22, 8], [4.6, 26, 10]] },
            WR2: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -1, 18], [1.6, 7, 18], [1.9, 8.4, 19.5], [T_PRESA, 13, 25.4], [3.5, 17.3, 27.4], [T_COLPO, 19.3, 28.3], [4.3, 20.4, 28.7]],
                az: [[T_PRESA - 0.3, T_PRESA + 0.35, 'presa', { t: T_PRESA }], [T_COLPO - 0.05, inf, 'cade', { verso: 1 }]] },
            WR3: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.5, 46], [1.8, 9, 46], [2.3, 10, 48.6], [3.5, 10.4, 50]] },

            // la pressione: tutti verso il QB, le ali larghe attorno ai tackle
            DE1: linea('b', 1.0, 22.4, { segue: [{ da: SNAP + 0.06, chi: 'QB', dx: 0.5, dz: -2.6, v: 6, spinge: 1.7 }, { da: 3.4, chi: 'WR2', dx: -8, dz: -4, v: 2.4 }] }),
            DT1: linea('b', 1.0, 25.7, { segue: [{ da: SNAP + 0.06, chi: 'QB', dz: -1.5, v: 5, spinge: 0.9 }, { da: 3.4, chi: 'WR2', dx: -9, dz: -1.5, v: 2 }] }),
            DT2: linea('b', 1.0, 28.0, { segue: [{ da: SNAP + 0.06, chi: 'QB', dz: 1.5, v: 5, spinge: 0.9 }, { da: 3.4, chi: 'WR2', dx: -9, dz: 1, v: 2 }] }),
            DE2: linea('b', 1.0, 31.0, { segue: [{ da: SNAP + 0.06, chi: 'QB', dx: 0.5, dz: 2.6, v: 6, spinge: 1.7 }, { da: 3.4, chi: 'WR2', dx: -8, dz: 3, v: 2.4 }] }),
            LB1: { sq: 'b', posa: DUE_PUNTI, guarda: [[SNAP, T_LANCIO + 0.1, -1]], via: [[SNAP, 4.5, 21], [1.2, 5.5, 20.5], [2.2, 8, 21.5]], segue: { da: 2.9, chi: 'WR2', dx: -1.6, dz: -1.4, v: 6.5 } },
            LB2: { sq: 'b', posa: DUE_PUNTI, guarda: [[SNAP, T_LANCIO + 0.1, -1]], via: [[SNAP, 4.5, 26.8], [1.2, 5.6, 26.6], [2.2, 7.5, 26.2]], segue: { da: 2.85, chi: 'WR2', dx: -1.2, dz: 0.9, v: 6.8 } },
            LB3: { sq: 'b', posa: DUE_PUNTI, guarda: [[SNAP, T_LANCIO + 0.1, -1]], via: [[SNAP, 4.5, 32.6], [1.2, 5.6, 33], [2.2, 8, 33.5]], segue: { da: 2.9, chi: 'WR2', dx: -0.8, dz: 2.4, v: 6.2 } },
            CB1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 6, 7], [1.5, 8, 7.4], [3.4, 20.5, 8.6], [4.6, 24.5, 10.5]] },
            CB2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 6, 46], [1.8, 8, 46.4], [2.4, 9, 48], [3.1, 9.8, 48.6]], segue: { da: 3.1, chi: 'WR2', dx: 1.5, dz: 4, v: 5 } },
            // chi placca: arriva di traverso e si tuffa sul portatore
            S1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 18], [2.0, 13, 19], [2.7, 14.6, 22.2], [3.45, 17.6, 26.4], [T_COLPO - 0.2, 18.6, 27.6], [T_COLPO + 0.25, 20.2, 28.5]],
                az: [[T_COLPO - 0.3, inf, 'placca']] },
            S2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 35], [2.2, 12.6, 33], [2.9, 15, 31]], segue: { da: 2.9, chi: 'WR2', dx: 1.2, dz: 1.5, v: 7 } },
        },
        palla: [
            ['mano', 0, SNAP + 0.05, 'C', 'terra'],
            ['volo', SNAP + 0.05, SNAP + 0.3, 'C', 'QB', { alta: 0.25 }],
            ['mano', SNAP + 0.3, T_LANCIO, 'QB', 'tieni', 'WR2'],
            ['volo', T_LANCIO, T_PRESA, 'QB', 'WR2', { da: 'lancio' }],
            ['mano', T_PRESA, inf, 'WR2', 'stringi'],
        ],
        fine: T_COLPO + 0.4,
    };
    return g;
}

function giocataCorsa() {
    const T_CONSEGNA = 1.4, T_COLPO = 2.8;
    const blocca = (X, Z, dz = 0) => ({ via: [[SNAP, X, Z], [1.3, X + 1.0, Z + dz], [2.7, X + 1.9, Z + dz]], az: [[SNAP + 0.1, 3.3, 'blocco']] });
    const respinto = (X, Z, dz = 0) => ({ via: [[SNAP, X, Z], [1.3, X + 0.5, Z + dz], [2.7, X + 1.4, Z + dz]], az: [[SNAP + 0.1, 3.0, 'blocco']] });
    return {
        nome: 'run', T: 5.0, los: 0, primo: 10,
        squadre: {
            C: linea('a', -0.7, ASSE, { ...blocca(-0.7, ASSE), az: [[SNAP, SNAP + 0.22, 'snap'], [SNAP + 0.22, 3.3, 'blocco']] }),
            LG: linea('a', -0.8, 24.9, blocca(-0.8, 24.9, -0.4)),
            RG: linea('a', -0.8, 28.5, blocca(-0.8, 28.5)),
            LT: linea('a', -0.9, 23.1, blocca(-0.9, 23.1, -0.8)),
            RT: linea('a', -0.9, 30.3, blocca(-0.9, 30.3)),
            QB: { sq: 'a', posa: PRONTO, via: [[0, -5, ASSE], [SNAP + 0.3, -5, ASSE], [T_CONSEGNA, -5.2, 26.9], [2.2, -7.5, 30], [3.4, -8.5, 31]],
                az: [[SNAP, SNAP + 0.5, 'prendeSnap', { t: SNAP + 0.3 }], [T_CONSEGNA - 0.3, T_CONSEGNA + 0.15, 'consegna']] },
            RB: { sq: 'a', posa: PRONTO, via: [[0, -5, 29], [SNAP + 0.2, -5, 29], [T_CONSEGNA, -4.4, 27.6], [1.9, -1.4, 25.4], [2.4, 1.9, 24.0], [T_COLPO, 4.3, 23.4], [3.15, 3.7, 23.5]],
                az: [[T_CONSEGNA - 0.25, T_CONSEGNA + 0.1, 'prendeConsegna'], [T_COLPO, inf, 'cade', { verso: -1 }]] },
            TE: linea('a', -0.9, 32.4, blocca(-0.9, 32.4, 0.4)),
            WR1: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.5, 7], [1.5, 4.2, 7.5], [2.4, 5.6, 8.5]], az: [[2.1, 3.4, 'blocco']] },
            WR2: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -1, 18], [1.4, 3.2, 18.8], [2.3, 5.4, 19.6]], az: [[1.8, 3.4, 'blocco']] },
            WR3: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.5, 46], [1.5, 4.2, 45.5], [2.4, 5.6, 44.5]], az: [[2.1, 3.4, 'blocco']] },

            DE1: linea('b', 1.0, 22.4, { ...respinto(1.0, 22.4, -0.6), segue: { da: 2.3, chi: 'RB', dx: -1.5, dz: -1.5, v: 4 } }),
            DT1: linea('b', 1.0, 25.7, respinto(1.0, 25.7, -0.4)),
            DT2: linea('b', 1.0, 28.0, respinto(1.0, 28.0)),
            DE2: linea('b', 1.0, 31.0, { ...respinto(1.0, 31.0, 0.5), segue: { da: 1.8, chi: 'RB', dx: -1, dz: 2.5, v: 5 } }),
            LB1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 4.5, 21], [1.2, 4.2, 21.4]], segue: { da: 1.5, chi: 'RB', dx: 0.8, dz: -1.3, v: 5.5 } },
            // chi placca: il linebacker centrale, di fronte
            LB2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 4.5, 26.8], [1.4, 4.1, 26.0], [2.2, 4.9, 24.6], [T_COLPO - 0.25, 5.4, 23.9], [T_COLPO + 0.2, 4.1, 23.5]],
                az: [[T_COLPO - 0.3, inf, 'placca', { d: -1 }]] },
            LB3: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 4.5, 32.6], [1.2, 4.2, 31.6]], segue: { da: 1.5, chi: 'RB', dx: 1.2, dz: 1.6, v: 5.5 } },
            CB1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 6, 7], [1.4, 6.6, 8]], segue: { da: 1.6, chi: 'RB', dx: 3, dz: -4, v: 5 } },
            CB2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 6, 46], [1.4, 6.6, 45]], segue: { da: 1.6, chi: 'RB', dx: 3, dz: 5, v: 5 } },
            S1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 18], [1.4, 11.5, 19]], segue: { da: 1.5, chi: 'RB', dx: 2.2, dz: -1.5, v: 6.5 } },
            S2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 35], [1.4, 11.5, 33]], segue: { da: 1.5, chi: 'RB', dx: 2.6, dz: 2, v: 6.5 } },
        },
        palla: [
            ['mano', 0, SNAP + 0.05, 'C', 'terra'],
            ['volo', SNAP + 0.05, SNAP + 0.3, 'C', 'QB', { alta: 0.25 }],
            ['mano', SNAP + 0.3, T_CONSEGNA - 0.08, 'QB', 'inMano'],
            ['volo', T_CONSEGNA - 0.08, T_CONSEGNA, 'QB', 'RB', { alta: 0 }],
            ['mano', T_CONSEGNA, inf, 'RB', 'stringi'],
        ],
        fine: T_COLPO + 0.3,
    };
}

function giocataPunt() {
    const T_SNAP_ARRIVA = SNAP + 0.5, T_IMPATTO = 2.05, T_PRESA = 5.55, T_COLPO = 6.45;
    const X_P = -14;
    const copre = (X, Z, v = 7, ritardo = 0) => ({
        via: [[SNAP, X, Z], [1.3 + ritardo, X - 0.6, Z]], az: [[SNAP + 0.1, 1.6 + ritardo, 'blocco']],
        segue: { da: 1.9 + ritardo, chi: 'R', dx: -4 - Math.abs(Z - ASSE) * 0.25, dz: (Z - ASSE) * 0.55, v: v + 1.5, spinge: 1.2 },
    });
    return {
        nome: 'punt', T: 7.6, los: 0,
        squadre: {
            LS: linea('a', -0.7, ASSE, { ...copre(-0.7, ASSE, 6.5, 0.2), az: [[SNAP, SNAP + 0.25, 'snap'], [SNAP + 0.25, 1.8, 'blocco']] }),
            G1: linea('a', -0.8, 25.1, copre(-0.8, 25.1, 7)),
            G2: linea('a', -0.8, 28.3, copre(-0.8, 28.3, 7)),
            T1: linea('a', -0.9, 23.5, copre(-0.9, 23.5, 7.4)),
            T2: linea('a', -0.9, 29.9, copre(-0.9, 29.9, 7.4)),
            W1: { sq: 'a', posa: DUE_PUNTI, ...copre(-1.7, 21.8, 7.6) },
            W2: { sq: 'a', posa: DUE_PUNTI, ...copre(-1.7, 31.6, 7.6) },
            PP: { sq: 'a', posa: DUE_PUNTI, ...copre(-6, 27.8, 6.4, 0.3) },
            GU1: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.4, 5], [1.3, 2, 6], [4.8, 27.5, 14], [5.7, 30, 19.5], [6.15, 30.7, 22.6], [T_COLPO + 0.25, 32.3, 24.0]],
                az: [[T_COLPO - 0.3, inf, 'placca']] },
            GU2: { sq: 'a', posa: DUE_PUNTI, via: [[SNAP, -0.4, 48.5]], segue: { da: SNAP + 0.05, chi: 'R', dx: -2.2, dz: 3, v: 8.2, spinge: 2.2 } },
            P: { sq: 'a', posa: P({ L: 22, aA: 60, fA: 36, aB: 54, fB: 40 }),
                via: [[0, X_P, ASSE], [T_SNAP_ARRIVA, X_P, ASSE], [T_IMPATTO + CALCIO_DA, X_P + 1.6, ASSE], [T_IMPATTO, X_P + 2.4, ASSE], [T_IMPATTO + CALCIO_A, X_P + 3.4, ASSE], [4.2, X_P + 6, ASSE]],
                az: [[T_SNAP_ARRIVA - 0.3, T_SNAP_ARRIVA + 0.3, 'prendeSnap', { t: T_SNAP_ARRIVA }],
                    [T_SNAP_ARRIVA + 0.3, T_IMPATTO + CALCIO_DA, 'palla'],
                    [T_IMPATTO + CALCIO_DA, T_IMPATTO + CALCIO_A, 'calcio', { t: T_IMPATTO }]] },

            // chi corre addosso al punter si ferma sulla protezione; partito il
            // calcio si gira, scende insieme alla copertura e la blocca davanti
            // al returner. Ognuno ha il suo uomo.
            ...Object.fromEntries([[22, 'W1'], [24.4, 'T1'], [26.1, 'G1'], [27.6, 'G2'], [29.3, 'T2'], [31.6, 'W2']].map(([Z, chi], i) => ['RU' + i, linea('b', 1.0, Z, {
                via: [[SNAP, 1.0, Z], [1.3, -0.5, Z], [2.0, -0.7, Z + (i - 2.5) * 0.3]],
                az: [[SNAP + 0.1, 1.9, 'blocco']],
                marca: { da: 2.1, prende: 4.9 + (i % 3) * 0.15, chi, v: 10.5, lato: i < 3 ? -1.3 : 1.3 },
            })])),
            J1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 1.2, 5.6]], segue: { da: SNAP + 0.1, chi: 'GU1', dx: 1.2, dz: 0.9, v: 8.1 }, az: [[SNAP + 0.3, 1.6, 'blocco']] },
            J2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 1.2, 48]], marca: { da: SNAP + 0.1, chi: 'GU2', v: 8.4, fino: 2.3 }, segue: { da: 2.3, chi: 'GU2', dx: 1.4, dz: -1.2, v: 7.6 } },
            // gli ultimi due davanti al returner: aspettano e bloccano chi arriva al centro
            B1: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 21], [3.6, 28, 22.5]], guarda: [[2.2, 4.4, -1]], marca: { da: 4.4, chi: 'LS', v: 6.5 } },
            B2: { sq: 'b', posa: DUE_PUNTI, via: [[SNAP, 12, 32], [3.6, 28, 30.5]], guarda: [[2.2, 4.4, -1]], marca: { da: 4.4, chi: 'PP', v: 6.5 } },
            R: { sq: 'b', posa: PRONTO, via: [[0, 40, ASSE], [2.4, 40, ASSE], [4.6, 37.8, 25.6], [T_PRESA, 37.4, 25.4], [6.0, 34.8, 24.9], [T_COLPO, 32.4, 24.3], [6.9, 33.2, 24.4]],
                az: [[T_PRESA - 0.8, T_PRESA + 0.3, 'cesto', { t: T_PRESA }], [T_COLPO, inf, 'cade', { verso: -1 }]] },
        },
        palla: [
            ['mano', 0, SNAP + 0.05, 'LS', 'terra'],
            ['volo', SNAP + 0.05, T_SNAP_ARRIVA, 'LS', 'P', { alta: 0.5 }],
            ['mano', T_SNAP_ARRIVA, T_IMPATTO - 0.22, 'P', 'inMano'],
            ['volo', T_IMPATTO - 0.22, T_IMPATTO, 'P', 'P', { a: 'piede', alta: 0, modo: 'giu' }],
            ['volo', T_IMPATTO, T_PRESA, 'P', 'R', { da: 'piede', alta: 17 }],
            ['mano', T_PRESA, inf, 'R', 'stringi'],
        ],
        fine: T_COLPO + 0.4,
    };
}

function giocataKickoff() {
    const T_IMPATTO = 1.35, T_PRESA = 5.0, T_COLPO = 6.3;
    const X_K = -PIEDE_IMPATTO * U - 0.15;    // dove sta l'anca perche' il piede arrivi sulla palla
    const Zs = [4, 9, 14, 19, 23.2, 30.4, 35, 40, 45, 50];
    const copertura = Object.fromEntries(Zs.map((Z, i) => {
        if (i === 4) return ['K' + i, { sq: 'a', posa: DUE_PUNTI,
            via: [[0, -6, Z], [0.55, -6, Z], [T_IMPATTO, -0.6, Z], [4.9, 31, 23.6], [5.85, 37.8, 23.2], [T_COLPO + 0.25, 40.2, 23.6]],
            az: [[T_COLPO - 0.32, inf, 'placca']] }];
        return ['K' + i, { sq: 'a', posa: DUE_PUNTI, via: [[0, -6, Z], [0.55, -6, Z], [T_IMPATTO, -0.6, Z]],
            segue: { da: T_IMPATTO, chi: 'R', dx: -3.5 - Math.abs(Z - ASSE) * 0.15, dz: (Z - ASSE) * 0.5, v: 9.4, spinge: 1.2 } }];
    }));
    return {
        nome: 'kickoff', T: 7.6, los: 0,
        squadre: {
            KI: { sq: 'a', posa: P({ L: 26, aA: 10, fA: 20, aB: -10, fB: 30 }),
                via: [[0, X_K - 6.5, ASSE], [0.45, X_K - 6.5, ASSE], [T_IMPATTO + CALCIO_DA, X_K - 0.35, ASSE], [T_IMPATTO, X_K, ASSE], [T_IMPATTO + CALCIO_A, X_K + 0.6, ASSE], [3.4, X_K + 9, ASSE]],
                az: [[T_IMPATTO + CALCIO_DA, T_IMPATTO + CALCIO_A, 'calcio', { t: T_IMPATTO }]] },
            ...copertura,
            // la linea di ricezione arretra guardando chi arriva (backpedal), poi
            // va incontro ognuno al suo uomo e lo blocca fra lui e il returner
            ...Object.fromEntries([[7, 'K0'], [15, 'K1'], [23, 'K3'], [30.5, 'K5'], [38, 'K7'], [46, 'K9']].map(([Z, chi], i) => ['F' + i, { sq: 'b', posa: DUE_PUNTI,
                via: [[0, 31, Z], [T_IMPATTO + 0.2, 31, Z], [3.9, 37, Z * 0.7 + ASSE * 0.3]], guarda: [[T_IMPATTO, 3.9, -1]],
                marca: { da: 3.9, chi, v: 6.5 } }])),
            ...Object.fromEntries([[18.5, 'K2'], [26.7, 'K4', 5.7], [35, 'K6']].map(([Z, chi, fino], i) => ['M' + i, { sq: 'b', posa: DUE_PUNTI,
                via: [[0, 40, Z], [T_IMPATTO + 0.2, 40, Z], [4.1, 43, Z * 0.6 + ASSE * 0.4]], guarda: [[T_IMPATTO, 4.1, -1]],
                marca: { da: 4.1, chi, v: 6.5, fino },
                // chi viene battuto scivola via di lato, verso il returner
                ...(fino ? { segue: { da: fino, chi: 'R', dx: 1.5, dz: 3, v: 3.5 } } : {}) }])),
            R2: { sq: 'b', posa: PRONTO, via: [[0, 50, 34], [T_IMPATTO, 50, 34], [4.0, 49.5, 31]], guarda: [[T_IMPATTO, 4.0, -1]], marca: { da: 4.0, chi: 'K8', v: 8 } },
            R: { sq: 'b', posa: PRONTO, via: [[0, 52, 23.5], [2.0, 52, 23.5], [4.3, 51.2, 25.6], [T_PRESA, 51, 25.8], [5.5, 47.4, 25], [T_COLPO, 41.2, 23.9], [6.75, 40.4, 23.8]],
                az: [[T_PRESA - 0.8, T_PRESA + 0.3, 'cesto', { t: T_PRESA }], [T_COLPO, inf, 'cade', { verso: -1 }]] },
        },
        palla: [
            ['fissa', 0, T_IMPATTO, [0, ASSE, 0.3], -78],
            ['volo', T_IMPATTO, T_PRESA, [0, ASSE, 0.3], 'R', { alta: 16, modo: 'capriola' }],
            ['mano', T_PRESA, inf, 'R', 'stringi'],
        ],
        fine: T_COLPO + 0.45,
    };
}

const GIOCATE = { pass: giocataPassaggio, run: giocataCorsa, punt: giocataPunt, kickoff: giocataKickoff };
const SCALETTA = ['pass', 'run', 'punt', 'kickoff'];

/* ── le strade, calcolate una volta ────────────────────────────────────── */
function viaIn(via, t) {
    if (t <= via[0][0]) return [via[0][1], via[0][2]];
    for (let i = 1; i < via.length; i++) {
        if (t <= via[i][0]) {
            const [t0, x0, z0] = via[i - 1], [t1, x1, z1] = via[i];
            const k = (t - t0) / (t1 - t0);
            return [lerp(x0, x1, k), lerp(z0, z1, k)];
        }
    }
    const u = via[via.length - 1];
    return [u[1], u[2]];
}

/* Tutti insieme, fotogramma per fotogramma: chi blocca e chi e' bloccato
   dipendono l'uno dall'altro, quindi non si possono calcolare uno alla volta.
   Tre modi di muoversi:
   - `via`: la strada scritta;
   - `segue` (uno o piu', l'ultimo partito vince): insegue un giocatore con
     uno scarto, a velocita' `v`; se qualcuno lo sta bloccando avanza solo a
     `spinge` (yard/s), spingendo il bloccatore;
   - `marca`: il BLOCCO vero. Il bloccatore va a mettersi fra l'avversario
     `chi` e il giocatore da proteggere `verso` (il portatore, o il QB), a un
     passo da lui; arrivato lo aggancia e da li' gli resta davanti finche'
     `fino`. Prima di `prende` lo accompagna di fianco, avanti di due yard,
     senza agganciarlo: e' la corsa di chi scende in copertura insieme. */
const CONTATTO = 0.85;
function prepara(g) {
    const N = Math.ceil(g.T * HZ) + 2;
    const ids = Object.keys(g.squadre);
    const num = Object.fromEntries(ids.map((id, k) => [id, k]));
    const tab = {};
    for (const id of ids) {
        const s = g.squadre[id];
        if (s.segue && !Array.isArray(s.segue)) s.segue = [s.segue];
        tab[id] = { X: new Float32Array(N), Z: new Float32Array(N), con: new Int16Array(N).fill(-1) };
    }
    const presoDa = {};
    const freno = (t) => 1 - tratto(t, g.fine - 0.1, g.fine + 0.9);
    const muovi = (tb, i, tx, tz, dmax) => {
        const x0 = tb.X[i - 1], z0 = tb.Z[i - 1], dx = tx - x0, dz = tz - z0, n = Math.hypot(dx, dz);
        const k = n > dmax ? dmax / n : 1;
        tb.X[i] = x0 + dx * k; tb.Z[i] = z0 + dz * k;
    };
    for (let i = 0; i < N; i++) {
        const t = i / HZ, pr = Math.max(0, i - 1);
        const segue = [], marca = [];
        for (const id of ids) {
            const s = g.squadre[id], tb = tab[id];
            const m = s.marca && t >= s.marca.da && t < (s.marca.fino ?? inf) ? s.marca : null;
            let q = null;
            if (s.segue) for (const x of s.segue) if (t >= x.da) q = x;
            if (i > 0 && m) { marca.push([id, m]); tb.libero = true; }
            else if (i > 0 && q) { segue.push([id, q]); tb.libero = true; }
            // finito il blocco senz'altro da fare: resta dov'e', non torna alla sua strada
            else if (tb.libero) { tb.X[i] = tb.X[i - 1]; tb.Z[i] = tb.Z[i - 1]; }
            else { const [x, z] = viaIn(s.via, t); tb.X[i] = x; tb.Z[i] = z; }
        }
        for (const [id, q] of segue) {
            const b = tab[q.chi];
            const v = presoDa[id] ? (q.spinge ?? 1.1) : q.v;
            muovi(tab[id], i, b.X[pr] + (q.dx || 0), b.Z[pr] + (q.dz || 0), v * freno(t) / HZ);
        }
        for (const [id, m] of marca) {
            const tb = tab[id], c = tab[m.chi], r = tab[m.verso || 'R'];
            const cx = c.X[i], cz = c.Z[i];
            let ux = r.X[pr] - cx, uz = r.Z[pr] - cz;
            const n = Math.hypot(ux, uz) || 1; ux /= n; uz /= n;
            if (presoDa[m.chi] === id) {
                tb.X[i] = cx + ux * CONTATTO; tb.Z[i] = cz + uz * CONTATTO;
            } else {
                const ora = t >= (m.prende ?? m.da);
                const av = ora ? CONTATTO : 2.2, lato = ora ? 0 : (m.lato ?? 1.2);
                const gx = cx + ux * av - uz * lato, gz = cz + uz * av + ux * lato;
                muovi(tb, i, gx, gz, (m.v ?? 6) * freno(t) / HZ);
                if (ora && !presoDa[m.chi] && Math.hypot(tb.X[i] - gx, tb.Z[i] - gz) < 0.8) presoDa[m.chi] = id;
            }
        }
        // chi non marca piu' lascia andare
        for (const c in presoDa) {
            const b = presoDa[c], m = g.squadre[b].marca;
            if (t >= (m.fino ?? inf)) { delete presoDa[c]; continue; }
            tab[b].con[i] = num[c]; tab[c].con[i] = num[b];
        }
    }
    // strada fatta, velocita', verso, e quanto si e' dentro un blocco
    for (const id of ids) {
        const s = g.squadre[id], tb = tab[id], { X, Z, con } = tb;
        const dist = new Float32Array(N), vel = new Float32Array(N), vx = new Float32Array(N), dir = new Int8Array(N), lotta = new Float32Array(N);
        const avanti = (s.sq === 'a' ? 1 : -1) * (g.verso || 1);
        let d = avanti;
        for (let i = 0; i < N; i++) {
            const t = i / HZ;
            const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
            vx[i] = (X[b] - X[a]) * HZ / (b - a || 1);
            const vz = (Z[b] - Z[a]) * HZ / (b - a || 1);
            vel[i] = Math.hypot(vx[i], vz);
            if (i) dist[i] = dist[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
            // (isteresi: chi si muove in larghezza non si gira a ogni passo)
            if (vx[i] > 0.8) d = 1; else if (vx[i] < -0.8) d = -1;
            let di = d;
            // chi blocca guarda chi ha davanti, anche quando arretra
            const blocca = con[i] >= 0 || s.az?.some((z) => z[2] === 'blocco' && t >= z[0] && t < z[1]);
            if (blocca) {
                let altro = con[i] >= 0 ? ids[con[i]] : null;
                if (!altro) {
                    let best = 3.5;
                    for (const o of ids) {
                        // conta solo chi ha davanti: chi passa alle spalle non si blocca
                        if (g.squadre[o].sq === s.sq || (tab[o].X[i] - X[i]) * avanti < 0.3) continue;
                        const dd = Math.hypot(tab[o].X[i] - X[i], tab[o].Z[i] - Z[i]);
                        if (dd < best) { best = dd; altro = o; }
                    }
                }
                const dx = altro ? tab[altro].X[i] - X[i] : 0;
                di = Math.abs(dx) > 0.3 ? Math.sign(dx) : (i ? dir[i - 1] : avanti);
                if (Math.abs(dx) <= 0.3 && !altro) di = avanti;
                d = di;
            }
            if (s.guarda) for (const [da, fino, verso] of s.guarda) if (t >= da && t < fino) { di = verso; d = verso; }
            dir[i] = di;
            lotta[i] = con[i] >= 0 ? Math.min(1, (i ? lotta[i - 1] : 0) + 1 / (0.18 * HZ)) : Math.max(0, (i ? lotta[i - 1] : 0) - 1 / (0.25 * HZ));
        }
        Object.assign(tb, { dist, vel, vx, dir, lotta });
    }
    return tab;
}

const leggi = (arr, t) => {
    const f = clamp(t * HZ, 0, arr.length - 1.001), i = Math.floor(f);
    return lerp(arr[i], arr[i + 1], f - i);
};

/* ── la posa di un giocatore a un istante ──────────────────────────────── */
function azioneDi(s, t) {
    if (!s.az) return null;
    let trovata = null;
    for (const a of s.az) if (t >= a[0] && t < a[1]) trovata = a;
    return trovata;
}

function stato(g, id, t) {
    const s = g.squadre[id], tb = g.tab[id];
    const X = leggi(tb.X, t), Z = leggi(tb.Z, t), v = leggi(tb.vel, t), strada = leggi(tb.dist, t);
    let d = tb.dir[clamp(Math.round(t * HZ), 0, tb.dir.length - 1)];
    const a = azioneDi(s, t);
    if (a?.[3]?.d) d = a[3].d;
    const tienePalla = g.chiHa(t) === id;
    // la corsa: falcata di 2.4 yard, ampiezza secondo la velocita'. Chi si
    // muove all'indietro guardando avanti (il QB che arretra, chi scende in
    // copertura) fa il backpedal: passi corti al contrario.
    const vx = leggi(tb.vx, t);
    const indietro = v > 0.5 && vx * d < -0.5;
    const corsa = v > 0.5 ? (indietro ? passo(-strada / 1.5, clamp(v / 10, 0.25, 0.55)) : passo(strada / 2.4, clamp(v / 8, 0.3, 1))) : null;
    const attesa = t < SNAP ? s.posa || PRONTO : PRONTO;
    let p = corsa ? P(corsa) : attesa;
    if (tienePalla && corsa) p = { ...p, ...AL_PETTO };
    let ang = 0;
    // agganciato a un avversario (blocco o chi lo subisce): lo stesso corpo a corpo
    const lotta = leggi(tb.lotta, t);
    if (!a && lotta > 0) p = misto(p, P({ ...passo(strada / 1.1 + t * 1.6, 0.32), ...BRACCIA_BLOCCO }), liscio(lotta));
    if (a) {
        const [da, fino, tipo, o = {}] = a;
        const r = t - da;
        switch (tipo) {
            case 'snap': {
                const k = liscio(tratto(r, 0, fino - da));
                p = misto(TRE_PUNTI, { ...TRE_PUNTI, aA: -55, fA: -10, aB: -40, fB: -6 }, k);
                break;
            }
            case 'blocco': {
                // gambe che spingono a passi corti, braccia tese sul petto dell'altro
                const gambe = passo(strada / 1.1 + t * 1.6, 0.32);
                const entra = liscio(tratto(r, 0, 0.18));
                p = misto(p, P({ ...gambe, ...BRACCIA_BLOCCO }), entra);
                break;
            }
            case 'prendeSnap':
                p = riceve(t - o.t, 0, 0, d, attesa);
                break;
            case 'palla':
                p = P({ L: 22, ...(corsa || {}), aA: 60, fA: 36, aB: 54, fB: 40 });
                break;
            case 'lancio':
                p = lancia(r, 0, 0, d);
                break;
            case 'consegna': {
                const k = liscio(tratto(r, 0, 0.18)) * (1 - liscio(tratto(r, 0.32, 0.45)));
                p = misto(PRONTO, P({ L: 24, aA: 72, fA: 6, aB: 66, fB: 10 }), k);
                break;
            }
            case 'prendeConsegna':
                p = corsa ? P({ ...corsa, ...AL_PETTO, aA: 30, fA: 100 }) : P(AL_PETTO);
                break;
            case 'presa': {
                // in corsa: braccia avanti fino alla palla, poi strette al petto
                const prima = liscio(tratto(t, o.t - 0.3, o.t)), dopo = liscio(tratto(t, o.t + 0.05, o.t + 0.35));
                const gambe = corsa || PRONTO;
                p = misto(misto(gambe, { ...gambe, ...PRESA_CORSA }, prima), { ...gambe, ...AL_PETTO }, dopo);
                break;
            }
            case 'cesto': {
                const prima = liscio(tratto(t, o.t - 0.6, o.t - 0.2)), dopo = liscio(tratto(t, o.t + 0.05, o.t + 0.3));
                const base = corsa ? P(corsa) : PRONTO;
                p = misto(misto(base, P({ ...(corsa || {}), ...CESTO, L: corsa ? 20 : 18 }), prima), P({ ...(corsa || {}), ...AL_PETTO }), dopo);
                break;
            }
            case 'calcio':
                p = calcio(t - o.t);
                break;
            case 'placca': {
                // il tuffo: dalla corsa alla posa tesa, poi giu' ruotando sui piedi
                const k = liscio(tratto(r, 0, 0.14));
                p = misto(p, TUFFO, k);
                ang = d * 84 * Math.pow(tratto(r, 0.04, 0.42), 1.6);
                break;
            }
            case 'cade': {
                const verso = o.verso ?? 1;
                const k = tratto(r, 0, 0.45);
                p = misto(p, P({ ...A_TERRA, L: verso > 0 ? 14 : -6, ...AL_PETTO }), liscio(tratto(r, 0, 0.2)));
                ang = verso * d * 86 * k * k;
                break;
            }
        }
    }
    return { p: { ...p, x: 0, gy: 0, d, lift: ang ? 0 : p.lift }, ang, X, Z, d };
}

/* Un punto dell'omino (in unita' sue) nel mondo: ruotato con lui, in yard. */
function nelMondo(st, q) {
    const c = Math.cos(st.ang * DEG), s = Math.sin(st.ang * DEG);
    const x = q[0] * c - q[1] * s, y = q[0] * s + q[1] * c;
    return [st.X + x * U, st.Z, -y * U];
}

/* ── montaggio ─────────────────────────────────────────────────────────── */
export function gameLoader(label = 'Loading') {
    return `<div class="tl-practice tl-game" role="status" aria-label="${label}">
        <svg class="tl-practice-svg" aria-hidden="true" focusable="false"></svg>
        <p class="tl-practice-label">${label}</p>
    </div>`;
}

export const gamePlays = () => [...SCALETTA];

/* ── la giocata messa in campo ─────────────────────────────────────────────
   Le giocate sono scritte tutte uguali: linea di scrimmage a 0, chi ha la
   palla (o calcia) e' la squadra `a` e va verso X crescenti. `orienta` le
   mette dove sono davvero: spostate sul punto in cui e' finita l'azione di
   prima (X0) e, se attacca chi va a sinistra, specchiate (verso -1). */
function orienta(g, X0, verso) {
    const wx = (x) => X0 + verso * x;
    for (const s of Object.values(g.squadre)) {
        s.via = s.via.map(([t, x, z]) => [t, wx(x), z]);
        if (s.segue) s.segue = (Array.isArray(s.segue) ? s.segue : [s.segue]).map(q => ({ ...q, dx: (q.dx || 0) * verso }));
        if (s.az) s.az = s.az.map(([a, b, tipo, o]) => [a, b, tipo, o?.d ? { ...o, d: o.d * verso } : o]);
        if (s.guarda) s.guarda = s.guarda.map(([a, b, v]) => [a, b, v * verso]);
    }
    g.palla = g.palla.map(e => e[0] === 'fissa' ? ['fissa', e[1], e[2], [wx(e[3][0]), e[3][1], e[3][2]], e[4] * verso] : e);
    g.los = wx(g.los);
    g.verso = verso;
    return g;
}

function costruisciGiocata(nome, X0 = 0, verso = 1) {
    const g = orienta(GIOCATE[nome](), X0, verso);
    // chi ha la palla: serve alle pose (chi corre con la palla la stringe)
    g.chiHa = (t) => {
        for (const e of g.palla) if (e[0] === 'mano' && t >= e[1] && t < e[2]) return e[3];
        return null;
    };
    g.tab = prepara(g);
    // la palla: dove parte e dove arriva ogni volo, calcolati dalle pose
    const punti = new Map();
    const punto = (chi, t, quale) => {
        const key = chi + '|' + t + '|' + quale;
        if (punti.has(key)) return punti.get(key);
        let w;
        if (Array.isArray(chi)) w = chi;
        else {
            const st = stato(g, chi, t), j = giunti(st.p);
            const q = quale === 'piede' ? j.piedeA : quale === 'lancio' ? manoDelLancio(j) : mani(j);
            w = nelMondo(st, q);
        }
        punti.set(key, w);
        return w;
    };
    g.punto = punto;
    g.pallaIn = (t) => {
        for (const e of g.palla) {
            if (t < e[1] || t >= e[2]) continue;
            if (e[0] === 'mano') return { tipo: 'mano', chi: e[3], modo: e[4], mira: e[5] };
            if (e[0] === 'fissa') return { tipo: 'mondo', w: e[3], rot: e[4] };
            const o = e[5] || {};
            const da = punto(e[3], e[1], o.da || 'mani'), a = punto(e[4], e[2], o.a || 'mani');
            const dist = Math.hypot(a[0] - da[0], a[1] - da[1]);
            const alta = o.alta ?? dist * 0.12;
            const k = tratto(t, e[1], e[2]);
            const w = (k) => [lerp(da[0], a[0], k), lerp(da[1], a[1], k), lerp(da[2], a[2], k) + 4 * alta * k * (1 - k)];
            return { tipo: 'volo', w: w(k), w2: w(Math.min(1, k + 0.01)), modo: o.modo || 'spirale', s: t - e[1] };
        }
        return null;
    };
    // la X della palla nel mondo, per la camera
    g.pallaX = (t) => {
        const b = g.pallaIn(t);
        if (!b) return g.los;
        if (b.tipo === 'mano') return leggi(g.tab[b.chi].X, t);
        return b.w[0];
    };
    // dove inquadrare: la palla, un po' avanti nel verso dell'attacco
    const avanti = nome === 'punt' || nome === 'kickoff' ? 0 : 2;
    g.mira = (t) => g.pallaX(t) + verso * (avanti + (nome === 'punt' ? 4 * (1 - tratto(t, 0, 2)) : 0));
    // dove finisce: il punto in cui il portatore e' andato giu'
    const ultimo = g.palla[g.palla.length - 1];
    g.portatore = ultimo[3];
    g.fineX = leggi(g.tab[g.portatore].X, g.T);
    g.calcio = nome === 'punt' || nome === 'kickoff';
    g.nome = nome;
    return g;
}

/* ── il drive: azione, huddle, schieramento, azione… ───────────────────────
   Le squadre restano le stesse 22 persone: la blu attacca verso destra, la
   oro verso sinistra. Si parte dal kickoff della blu; l'oro riceve e ha il
   suo drive (passaggio, corsa, punt), poi la blu il suo, e da capo — il
   ritorno al kickoff e' l'unico stacco, in dissolvenza. Ogni azione parte
   dove e' finita quella prima, e chi attacca dopo un calcio e' l'altra
   squadra. */
const COPIONE = [['kickoff', 'blu'], ['pass', 'oro'], ['run', 'oro'], ['punt', 'oro'], ['pass', 'blu'], ['run', 'blu'], ['punt', 'blu']];
const VERSO = { blu: 1, oro: -1 };
const ALTRA = { blu: 'oro', oro: 'blu' };
const TRANS = 6.2;    // fra un'azione e l'altra: in piedi, huddle, schieramento

/* Ogni giocata assegna i suoi undici per parte ai ventidue omini: blu 0-10,
   oro 11-21. */
function assegna(g, atk) {
    g.atk = atk;
    g.chi = {}; g.di = [];
    const base = { blu: 0, oro: 11 };
    const n = { a: 0, b: 0 };
    for (const id of Object.keys(g.squadre)) {
        const sq = g.squadre[id].sq, team = sq === 'a' ? atk : ALTRA[atk];
        const k = base[team] + n[sq]++;
        g.chi[id] = k; g.di[k] = id;
    }
}

// in piedi, chini sulle ginocchia ad ascoltare la chiamata
const HUDDLE = P({ L: 34, h: -8, tA: 26, sA: -30, tB: 6, sB: -24, aA: 26, fA: 16, aB: 20, fB: 22 });

/* La transizione fra g1 e g2, calcolata a 60 Hz come le giocate: chi e' a
   terra si rialza, ognuno va al suo huddle (l'attacco dietro la nuova linea,
   la difesa davanti), lo huddle si rompe e ognuno va al suo posto nello
   schieramento di g2. La velocita' e' quella che serve ad arrivare in tempo,
   cosi' chi era lontano corre e chi era vicino cammina. */
function transizione(g1, g2) {
    const N = Math.ceil(TRANS * HZ) + 2;
    const T_SU = 0.7, T_HUDDLE = 3.0, T_ROMPE = 3.8, T_LINEA = TRANS - 0.7;
    const v2 = g2.verso;
    const centro = { [g2.atk]: [g2.los - v2 * 7.5, ASSE], [ALTRA[g2.atk]]: [g2.los + v2 * 7, ASSE] };
    const omini = [];
    for (let k = 0; k < 22; k++) {
        const team = k < 11 ? 'blu' : 'oro';
        const s1 = stato(g1, g1.di[k], g1.T), s2 = stato(g2, g2.di[k], 0);
        omini.push({ k, team, s1, s2 });
    }
    // il posto nel cerchio: in ordine di dove andranno, cosi' non si incrociano
    for (const team of ['blu', 'oro']) {
        const tutti = omini.filter(o => o.team === team).sort((a, b) => a.s2.Z - b.s2.Z);
        const [cx, cz] = centro[team];
        tutti.forEach((o, i) => {
            const a = Math.PI * 2 * i / 11 + Math.PI / 2;
            o.huddle = [cx + Math.cos(a) * 1.7, cz + Math.sin(a) * 2.2];
            o.centro = [cx, cz];
        });
    }
    for (const o of omini) {
        const X = new Float32Array(N), Z = new Float32Array(N), dist = new Float32Array(N), vel = new Float32Array(N), dir = new Int8Array(N);
        X[0] = o.s1.X; Z[0] = o.s1.Z;
        let d = o.s1.d;
        for (let i = 1; i < N; i++) {
            const t = i / HZ;
            let tx = X[i - 1], tz = Z[i - 1], scad = 1;
            if (t >= T_ROMPE) { [tx, tz] = [o.s2.X, o.s2.Z]; scad = T_LINEA; }
            else if (t >= T_SU) { [tx, tz] = o.huddle; scad = T_HUDDLE; }
            const dx = tx - X[i - 1], dz = tz - Z[i - 1], n = Math.hypot(dx, dz);
            const v = clamp(n / Math.max(0.2, scad - t), 2.2, 10);
            const k = n > v / HZ ? v / HZ / n : 1;
            X[i] = X[i - 1] + dx * k; Z[i] = Z[i - 1] + dz * k;
            // in fondo si arriva esatti sul posto dello schieramento
            const fine = tratto(t, TRANS - 0.35, TRANS);
            X[i] = lerp(X[i], o.s2.X, fine); Z[i] = lerp(Z[i], o.s2.Z, fine);
            dist[i] = dist[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
        }
        for (let i = 0; i < N; i++) {
            const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
            const vx = (X[b] - X[a]) * HZ / (b - a || 1), vz = (Z[b] - Z[a]) * HZ / (b - a || 1);
            vel[i] = Math.hypot(vx, vz);
            if (vx > 0.6) d = 1; else if (vx < -0.6) d = -1;
            dir[i] = d;
        }
        Object.assign(o, { X, Z, dist, vel, dir });
    }
    // la palla: in mano a chi e' andato giu', poi l'arbitro la mette sulla nuova linea
    const C = Object.keys(g2.squadre).find(id => g2.palla[0][3] === id);
    const sopra = g2.palla[0][0] === 'mano' ? g2.punto(C, 0, 'mani') : null;
    return {
        T: TRANS, omini, T_SU, T_ROMPE,
        portatore: g1.chi[g1.portatore],
        spot: sopra ? [sopra[0] + 0.4 * v2, sopra[1], 0.12] : [g2.los, ASSE, 0.12],
        mira: (t) => lerp(g1.mira(g1.T), g2.mira(0), liscio(tratto(t, 0.4, TRANS - 0.6))),
        g1, g2,
    };
}

function statoTrans(tr, k, t) {
    const o = tr.omini[k];
    const X = leggi(o.X, t), Z = leggi(o.Z, t), v = leggi(o.vel, t), strada = leggi(o.dist, t);
    let d = o.dir[clamp(Math.round(t * HZ), 0, o.dir.length - 1)];
    let p, ang = 0;
    if (t < tr.T_SU) {
        // chi e' a terra si rialza
        const k2 = liscio(t / tr.T_SU);
        p = misto(o.s1.p, PRONTO, k2);
        ang = o.s1.ang * (1 - k2);
        d = o.s1.d;
    } else if (v > 0.4) {
        p = v < 4.5 ? P(passo(strada / 1.5, clamp(v / 8, 0.22, 0.45))) : P(passo(strada / 2.4, clamp(v / 8, 0.3, 1)));
    } else if (t < tr.T_ROMPE + 0.2) {
        // fermi nello huddle, chini verso il centro
        const vicino = Math.hypot(X - o.huddle[0], Z - o.huddle[1]) < 0.3;
        p = vicino ? HUDDLE : PRONTO;
        if (vicino && Math.abs(o.centro[0] - X) > 0.3) d = Math.sign(o.centro[0] - X);
    } else p = PRONTO;
    // l'ultimo tratto: si mettono in posa (tre punti, due punti…)
    const posa = liscio(tratto(t, tr.T - 0.6, tr.T));
    if (posa > 0) { p = misto(p, o.s2.p, posa); if (posa > 0.5) d = o.s2.d; }
    return { p: { ...p, x: 0, gy: 0, d, lift: ang ? 0 : p.lift }, ang, X, Z, d };
}

/* La linea del primo down: si sposta solo quando la si e' passata. */
function copione() {
    const giocate = [], linee = [];
    let X0 = 0, palla = null, primo = null;
    for (const [nome, atk] of COPIONE) {
        if (palla && palla !== atk) primo = null;     // cambio di possesso: serie nuova
        const verso = VERSO[atk];
        const g = costruisciGiocata(nome, X0, verso);
        assegna(g, atk);
        if (!g.calcio || nome === 'punt') {
            if (primo == null || (X0 - primo) * verso >= 0) primo = X0 + verso * 10;
            g.primoX = primo;
        }
        giocate.push(g);
        X0 = g.fineX;
        palla = g.calcio ? ALTRA[atk] : atk;
    }
    return giocate;
}

/* La linea del tempo: [giocata, transizione, giocata, …]. Una giocata sola
   (le card del banco) e' una linea di un pezzo. */
function lineaDelTempo(sola) {
    if (sola) {
        const g = costruisciGiocata(sola);
        assegna(g, 'blu');
        if (!g.calcio) g.primoX = g.los + 10;
        return [{ tipo: 'gioco', g, T: g.T }];
    }
    const giocate = copione(), pezzi = [];
    giocate.forEach((g, i) => {
        pezzi.push({ tipo: 'gioco', g, T: g.T });
        if (i < giocate.length - 1) { const tr = transizione(g, giocate[i + 1]); pezzi.push({ tipo: 'trans', tr, T: tr.T }); }
    });
    return pezzi;
}

function monta(root) {
    if (root.dataset.tpOn) return;
    root.dataset.tpOn = '1';
    const svg = root.querySelector('svg');
    const pezzi = lineaDelTempo(root.dataset.play);
    let inizio = 0;
    for (const pz of pezzi) { pz.t0 = inizio; inizio += pz.T; }
    const totale = inizio;

    // la camera, una sola per tutto il giro: insegue la mira con un ritardo
    const NC = Math.ceil(totale * HZ) + 2, cam = new Float32Array(NC);
    const miraA = (T) => {
        const pz = pezzi.find(p => T < p.t0 + p.T) || pezzi[pezzi.length - 1];
        const t = T - pz.t0;
        return pz.tipo === 'gioco' ? pz.g.mira(t) : pz.tr.mira(t);
    };
    cam[0] = miraA(0);
    for (let i = 1; i < NC; i++) cam[i] = cam[i - 1] + (miraA(i / HZ) - cam[i - 1]) * (1 - Math.exp(-1 / (HZ * 0.45)));

    let W = 0, H = 0, ppy = 0;
    let scena, campo, gente, cielo, volante, pallaV, linee, los, primo, omini = [], ordine = '';

    function misura() {
        const r = root.getBoundingClientRect();
        W = Math.max(200, r.width); H = Math.max(200, r.height);
        svg.setAttribute('viewBox', `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`);
        ppy = W >= 700 ? W / 30 : W / 19;
        ppy = Math.min(ppy, H / 15);
    }

    // la prospettiva: profondita' → altezza a schermo e scala
    const fz = (Z) => 0.74 + 0.36 * clamp(Z / LARGO, -0.05, 1.05);
    const yz = (Z) => H * (0.12 + 0.74 * Z / LARGO);
    let camX = 0;
    const proietta = (X, Z, h = 0) => {
        const f = fz(Z);
        return [W / 2 + (X - camX) * ppy * f, yz(Z) - h * ppy * f, ppy * f * U];
    };

    function allestisci() {
        svg.innerHTML = '';
        scena = el('g', { class: 'tg-scene' }, svg);
        campo = el('g', { class: 'tp-field' }, scena);
        el('line', { class: 'tg-side', x1: -10, x2: W + 10, y1: yz(0), y2: yz(0) }, campo);
        el('line', { class: 'tg-side', x1: -10, x2: W + 10, y1: yz(LARGO), y2: yz(LARGO) }, campo);
        linee = Array.from({ length: 22 }, () => el('line', { class: 'tg-yard' }, campo));
        los = el('line', { class: 'tg-los' }, campo);
        primo = el('line', { class: 'tg-first' }, campo);
        gente = el('g', {}, scena);
        cielo = el('g', {}, scena);
        volante = el('g', {}, cielo);
        omini = Array.from({ length: 22 }, (_, k) => {
            const o = nuovoOmino(gente);
            o.g.classList.add(k < 11 ? 'tg-a' : 'tg-b');
            return o;
        });
        pallaV = nuovaPalla(cielo);
        ordine = '';
    }

    const linea = (ln, X) => {
        if (X == null) { ln.style.display = 'none'; return; }
        ln.style.display = '';
        const a = proietta(X, 0), b = proietta(X, LARGO);
        ln.setAttribute('x1', a[0].toFixed(1)); ln.setAttribute('y1', a[1].toFixed(1));
        ln.setAttribute('x2', b[0].toFixed(1)); ln.setAttribute('y2', b[1].toFixed(1));
    };

    function disegna(tt) {
        if (!W) misura();
        if (!scena) allestisci();
        const T = mod(tt, totale);
        const pz = pezzi.find(p => T < p.t0 + p.T) || pezzi[pezzi.length - 1];
        const t = T - pz.t0;
        camX = leggi(cam, T);
        // l'unico stacco e' il ritorno all'inizio del giro
        scena.style.opacity = String(Math.min(tratto(T, 0, 0.35), 1 - tratto(T, totale - 0.5, totale)));

        // il campo: linee ogni cinque yard, scrimmage e primo down
        const x0 = Math.floor((camX - 60) / 5) * 5;
        linee.forEach((ln, k) => {
            const X = x0 + k * 5;
            const a = proietta(X, -2), b = proietta(X, LARGO + 2);
            ln.setAttribute('x1', a[0].toFixed(1)); ln.setAttribute('y1', a[1].toFixed(1));
            ln.setAttribute('x2', b[0].toFixed(1)); ln.setAttribute('y2', b[1].toFixed(1));
            ln.classList.toggle('tg-yard-5', mod(X, 10) !== 0);
        });
        const gL = pz.tipo === 'gioco' ? pz.g : pz.tr.g2;
        // durante il kickoff non c'e' linea di scrimmage; nella transizione
        // le linee sono gia' quelle dell'azione che viene
        linea(los, gL.nome === 'kickoff' ? null : gL.los);
        linea(primo, gL.primoX ?? null);

        // gli omini
        const S = [], J = [];
        for (let k = 0; k < 22; k++) {
            const o = omini[k];
            let st;
            if (pz.tipo === 'gioco') {
                const id = pz.g.di[k];
                if (id == null) { o.g.style.display = 'none'; continue; }
                o.g.style.display = '';
                st = stato(pz.g, id, t);
            } else st = statoTrans(pz.tr, k, t);
            const [sx, sy, sc] = proietta(st.X, st.Z);
            o.g.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${st.ang.toFixed(1)}) scale(${sc.toFixed(3)})`);
            o.ombra.style.opacity = Math.abs(st.ang) > 8 ? '0' : '';
            J[k] = o.disegna(st.p);
            S[k] = st;
        }
        // chi e' piu' vicino (Z piu' grande) va disegnato dopo
        const ord = [...S.keys()].filter(k => S[k]).sort((a, b) => S[a].Z - S[b].Z);
        const firma = ord.join(',');
        if (firma !== ordine) { ordine = firma; for (const k of ord) gente.appendChild(omini[k].g); }

        // la palla
        let b = null;
        if (pz.tipo === 'gioco') {
            b = pz.g.pallaIn(t);
            if (b?.tipo === 'mano') b.k = pz.g.chi[b.chi];
        } else if (t < pz.tr.T_SU) b = { tipo: 'mano', k: pz.tr.portatore, modo: 'stringi' };
        else b = { tipo: 'mondo', w: pz.tr.spot, rot: 0 };
        if (!b) pallaV.metti(volante, 0, 0, 0, 0);
        else if (b.tipo === 'mano') {
            const o = omini[b.k], j = J[b.k];
            if (b.modo === 'stringi') pallaV.stringi(o, j);
            else if (b.modo === 'tieni') pallaV.tieni(o, j, [j.d * 60, -30], 1);
            else if (b.modo === 'terra') pallaV.metti(o.slot, mani(j)[0] + 1.5 * j.d, mani(j)[1] - 0.5, 0);
            else pallaV.inMano(o, j);
        } else {
            const [sx, sy, sc] = proietta(b.w[0], b.w[1], b.w[2]);
            volante.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)}) scale(${sc.toFixed(3)})`);
            if (b.tipo === 'mondo') pallaV.metti(volante, 0, 0, b.rot);
            else {
                const [ax, ay] = proietta(b.w2[0], b.w2[1], b.w2[2]);
                const tang = Math.atan2(ay - sy, ax - sx) / DEG;
                const v = pz.g.verso;
                if (b.modo === 'capriola') pallaV.metti(volante, 0, 0, v * b.s * 620);
                else if (b.modo === 'giu') pallaV.metti(volante, 0, 0, -20 * v);
                else pallaV.metti(volante, 0, 0, tang, 1, b.s * GIRI_AL_SECONDO || 0.001);
            }
        }
    }

    let t0 = performance.now(), base = 0, rate = 1, fermo = false, raf = 0;
    const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ora = () => base + (performance.now() - t0) / 1000 * rate;
    function giro() {
        raf = 0;
        if (!root.isConnected) { ro.disconnect(); return; }
        if (fermo) return;
        disegna(ora());
        raf = requestAnimationFrame(giro);
    }
    const ro = new ResizeObserver(() => { misura(); scena = null; disegna(fermo ? base : ora()); });
    ro.observe(root);
    root.__practice = {
        pausa() { base = ora(); fermo = true; },
        play() { if (!fermo) return; t0 = performance.now(); fermo = false; if (!raf) raf = requestAnimationFrame(giro); },
        vai(t) { base = t; t0 = performance.now(); disegna(t); },
        velocita(r) { base = ora(); t0 = performance.now(); rate = r; },
        get tempo() { return fermo ? base : ora(); },
        durata: totale,
        // per il banco: dove comincia ogni pezzo del giro
        pezzi: pezzi.map(p => ({ t0: p.t0, T: p.T, nome: p.tipo === 'gioco' ? p.g.nome + ' · ' + p.g.atk : 'huddle' })),
    };
    misura();
    disegna(base);
    if (ridotto) { fermo = true; return; }
    raf = requestAnimationFrame(giro);
}

let avviato = false;
export function startGameLoaders() {
    document.querySelectorAll('.tl-game').forEach(monta);
    if (avviato) return;
    avviato = true;
    new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.classList.contains('tl-game')) monta(n);
            else n.querySelectorAll?.('.tl-game').forEach(monta);
        }
    }).observe(document.body, { childList: true, subtree: true });
}

/** Una giocata sola, per il banco. */
export function gamePlay(nome, label = '') {
    return `<div class="tl-practice tl-game" data-play="${nome}" role="img" aria-label="${nome}">
        <svg class="tl-practice-svg" aria-hidden="true" focusable="false"></svg>
        ${label ? `<p class="tl-practice-label">${label}</p>` : ''}</div>`;
}

/** Per il banco: la giocata calcolata (strade, aggancio, verso). */
export const __debug = (nome) => costruisciGiocata(nome);
