/**
 * Le proiezioni ESPN contro la stagione vera — i conti, niente DOM e niente
 * rete. Li disegna `sections/analysis.js` (vista League e tab "Projections").
 *
 * Esistono solo dal 2026: la lega è su ESPN da quell'anno, e lo scraper
 * archivia per ogni giocatore di ogni rosa, titolari e panchina, la
 * proiezione di quella giornata accanto ai punti veri. Le stagioni prima non
 * ne hanno, e il blocco non esce.
 *
 * Tre domande:
 *
 * 1. **Start/sit: hai battuto ESPN?** La "formazione di ESPN" è la migliore
 *    costruibile dalla rosa di quella giornata ordinando per PROIEZIONE, con
 *    gli stessi slot e lo stesso algoritmo della formazione ottimale di
 *    Analysis (che ordina per punti veri). Dove la formazione schierata è
 *    diversa, l'allenatore ha scelto contro le proiezioni, e la differenza in
 *    punti VERI fra le due è quanto ci ha guadagnato o perso. È un giudizio
 *    con quello che si sapeva PRIMA, a differenza di "Started vs best
 *    possible", che giudica col senno di poi.
 *
 *    Un titolare proiettato a ZERO (fuori, in bye) non è una scelta contro
 *    ESPN: è un posto lasciato vuoto. Si conta a parte (`vuoti`), o una
 *    squadra abbandonata per qualche giornata risulterebbe "quella che
 *    sbaglia le scelte".
 *
 * 2. **Proiezione contro realtà.** Somma delle proiezioni dei titolari contro
 *    i loro punti veri, giornata per giornata, e per giocatore.
 *
 * 3. **Favoriti e sorprese.** La probabilità di vittoria prima del calcio
 *    d'inizio, col modello già tarato del banner (`data/win-prob.js`, stessi
 *    parametri, stessa correlazione fra compagni NFL) applicato ai titolari
 *    schierati. Sommata sulle giornate dà le vittorie attese.
 *
 * Avvertenza, dichiarata anche a schermo: la proiezione archiviata è quella
 * che ESPN mostra a giornata chiusa, cioè l'ultima prima della partita.
 * L'allenatore può aver deciso giorni prima, su una proiezione diversa.
 */

import { matchupWinProb } from './win-prob.js?v=1';

const RUOLI_SCAMBIO = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

/** Un giocatore di una giornata, nel formato che serve qui. */
function voce(model, name, wk) {
    const rec = model.players.get(name);
    const w = rec?.weeks[wk];
    if (!w) return null;
    return {
        name, pos: rec.position, nflTeam: rec.nflTeam,
        pts: w.pts || 0,
        proj: Number.isFinite(w.proj) ? w.proj : null,
        stats: w.stats,
    };
}

/** La formazione migliore della rosa secondo `valore`: stessi slot e stessa
 *  avidità di `bestLineupPoints` in analysis.js. */
function formazione(rosa, slots, valore) {
    const ordinati = [...rosa].sort((a, b) => valore(b) - valore(a));
    const presi = new Set();
    const out = [];
    for (const { eligible } of slots) {
        const p = ordinati.find(x => !presi.has(x.name) && eligible.includes(x.pos));
        if (p) { presi.add(p.name); out.push(p); }
    }
    return out;
}

/**
 * Accoppia chi è entrato (schierato ma non nella formazione di ESPN) con chi
 * è rimasto fuori (nella formazione di ESPN ma in panchina): prima lo stesso
 * ruolo, poi quel che resta (il flex). La somma dei `delta` è esattamente la
 * differenza fra le due formazioni, perché i titolari in comune si elidono.
 */
function accoppia(entrati, usciti) {
    const liberi = [...usciti];
    const coppie = [];
    const prendi = (p, stessoRuolo) => {
        const i = liberi.findIndex(u => !stessoRuolo || u.pos === p.pos);
        return i < 0 ? null : liberi.splice(i, 1)[0];
    };
    const resto = [];
    for (const p of entrati) {
        const u = prendi(p, true);
        if (u) coppie.push({ dentro: p, fuori: u }); else resto.push(p);
    }
    for (const p of resto) coppie.push({ dentro: p, fuori: prendi(p, false) });
    return coppie.map(c => ({
        ...c,
        // proiettato a zero: fuori o in bye, non una scelta
        vuoto: !(c.dentro.proj > 0),
        delta: c.dentro.pts - (c.fuori?.pts || 0),
    }));
}

/** Nel formato di lega che legge `matchupWinProb`, prima del calcio d'inizio. */
const perProbabilita = (lista) => lista.map(p => ({
    position_in_team: p.pos, nfl_team: p.nflTeam,
    projected_points: p.proj ?? 0, fantasy_points: 0, game_state: 'pre',
}));

/**
 * @param model      il modello di stagione di analysis.js
 * @param squadre    [{ key, name }]
 * @param settimane  le giornate giocate, playoff e Super Bowl compresi
 * @param playoffDa  la prima giornata di playoff: da li' in poi le giornate
 *                   restano in `giornate` (i grafici le mostrano, marcate
 *                   `playoff`) ma stanno FUORI da tutti i totali, dai
 *                   giocatori e dai favoriti — come nel resto di Analysis:
 *                   due partite, e con accoppiamenti diversi
 * @param slots      gli slot di formazione (LINEUP_SLOTS)
 * @param calib      la calibrazione della probabilità di vittoria
 */
export function analisiProiezioni(model, { squadre, settimane, slots, calib, playoffDa = Infinity }) {
    const perSquadra = new Map();
    const giocatori = new Map();      // `${nome}|${squadra}` → totali da titolare
    const partite = [];

    // Le rose di ogni squadra di ogni giornata, una volta sola.
    const rose = {};
    for (const s of squadre) {
        for (const wk of settimane) {
            const tw = model.teamWeeks[s.key]?.[wk];
            // a zero = giornata non giocata (o playoff di chi e' fuori)
            if (!tw || !(tw.score > 0)) continue;
            (rose[s.key] ||= {})[wk] = {
                titolari: tw.starters.map(n => voce(model, n, wk)).filter(Boolean),
                panchina: tw.bench.map(n => voce(model, n, wk)).filter(Boolean),
                score: tw.score, opp: tw.opp,
            };
        }
    }

    for (const s of squadre) {
        const giornate = [];
        for (const wk of settimane) {
            const r = rose[s.key]?.[wk];
            if (!r) continue;
            const conProiezione = [...r.titolari, ...r.panchina].some(p => p.proj != null);
            if (!conProiezione) continue;

            const reale = r.titolari.reduce((t, p) => t + p.pts, 0);
            const proiettato = r.titolari.reduce((t, p) => t + (p.proj || 0), 0);

            const espn = formazione([...r.titolari, ...r.panchina], slots, p => p.proj || 0);
            const nomiEspn = new Set(espn.map(p => p.name));
            const nomiMiei = new Set(r.titolari.map(p => p.name));
            const scambi = accoppia(
                r.titolari.filter(p => !nomiEspn.has(p.name)),
                espn.filter(p => !nomiMiei.has(p.name)),
            );
            const espnReale = espn.reduce((t, p) => t + p.pts, 0);

            const avv = r.opp ? rose[r.opp]?.[wk] : null;
            const prob = avv
                ? matchupWinProb({ starters: perProbabilita(r.titolari) }, { starters: perProbabilita(avv.titolari) }, calib).p1
                : null;
            const esito = avv ? (r.score > avv.score ? 'W' : r.score < avv.score ? 'L' : 'T') : null;

            const playoff = wk >= playoffDa;
            giornate.push({
                wk, reale, proiettato, espnReale, scambi, prob, esito, playoff,
                opp: r.opp, score: r.score, oppScore: avv?.score ?? null,
            });
            if (playoff) continue;   // i giocatori contano la sola regular season

            for (const p of r.titolari) {
                if (!(p.proj > 0) || !RUOLI_SCAMBIO.includes(p.pos)) continue;
                const k = `${p.name}|${s.key}`;
                const g = giocatori.get(k) || giocatori.set(k, {
                    name: p.name, pos: p.pos, nflTeam: p.nflTeam, teamKey: s.key,
                    partite: 0, proj: 0, pts: 0, sopra: 0, migliore: null, peggiore: null,
                }).get(k);
                g.partite++;
                g.proj += p.proj;
                g.pts += p.pts;
                if (p.pts > p.proj) g.sopra++;
                const scarto = p.pts - p.proj;
                if (!g.migliore || scarto > g.migliore.scarto) g.migliore = { wk, scarto };
                if (!g.peggiore || scarto < g.peggiore.scarto) g.peggiore = { wk, scarto };
            }
        }

        const regular = giornate.filter(g => !g.playoff);
        const tutte = regular.flatMap(g => g.scambi.map(c => ({ ...c, wk: g.wk })));
        const scelte = tutte.filter(c => !c.vuoto);
        const vuoti = tutte.filter(c => c.vuoto);
        const somma = (l, f) => l.reduce((t, x) => t + f(x), 0);
        const conProb = regular.filter(g => g.prob != null && g.esito);
        perSquadra.set(s.key, {
            key: s.key, name: s.name, giornate, regular,
            reale: somma(regular, g => g.reale),
            proiettato: somma(regular, g => g.proiettato),
            espnReale: somma(regular, g => g.espnReale),
            scelte, vuoti,
            nettoScelte: somma(scelte, c => c.delta),
            nettoVuoti: somma(vuoti, c => c.delta),
            scelteGiuste: scelte.filter(c => c.delta > 0).length,
            giornateDiverse: regular.filter(g => g.scambi.length).length,
            vinte: conProb.filter(g => g.esito === 'W').length + conProb.filter(g => g.esito === 'T').length / 2,
            attese: somma(conProb, g => g.prob),
            giocate: conProb.length,
        });
    }

    // Le partite una volta sola, dal punto di vista di chi era favorito.
    const viste = new Set();
    for (const t of perSquadra.values()) {
        for (const g of t.regular) {
            if (g.prob == null || !g.esito || !g.opp) continue;
            const id = `${g.wk}|${[t.key, g.opp].sort().join('|')}`;
            if (viste.has(id)) continue;
            viste.add(id);
            const favA = g.prob >= 0.5;
            partite.push({
                wk: g.wk,
                favorito: favA ? t.key : g.opp,
                sfavorito: favA ? g.opp : t.key,
                prob: favA ? g.prob : 1 - g.prob,
                vinceFavorito: g.esito === 'T' ? null : (g.esito === 'W') === favA,
                punti: favA ? [g.score, g.oppScore] : [g.oppScore, g.score],
            });
        }
    }
    partite.sort((a, b) => a.wk - b.wk);

    return { anno: model.year, squadre: [...perSquadra.values()], giocatori: [...giocatori.values()], partite };
}

/** C'è almeno una proiezione nelle giornate giocate? Le stagioni prima del
 *  2026 non ne hanno. */
export function haProiezioni(model, settimane) {
    for (const rec of model.players.values()) {
        for (const wk of settimane) if (Number.isFinite(rec.weeks[wk]?.proj)) return true;
    }
    return false;
}
