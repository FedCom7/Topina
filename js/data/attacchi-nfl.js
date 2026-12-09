/**
 * Offenses — quali attacchi NFL producono punti NELLA NOSTRA LEGA, e chi li ha.
 *
 * Conti puri, niente DOM e niente rete: la pagina (`sections/offenses.js`)
 * passa i tabellini di giornata di Sleeper (`getWeekStats`, sigle gia' portate
 * alla forma canonica) e la funzione "chi ce l'ha" di `roseDellaLega()`.
 *
 * Due domande:
 *
 * 1. Quanti punti di lega fa ogni attacco a partita, e da quali ruoli. Le
 *    partite sono le giornate in cui la squadra compare nei tabellini (la bye
 *    non conta). I punti di un giocatore ceduto restano alla squadra per cui
 *    li ha fatti: e' l'attacco che si misura, non il giocatore.
 *
 * 2. Di chi sono quei punti: per ogni attacco, quanta parte e' sui giocatori
 *    che OGGI stanno in una rosa di lega (a stagione chiusa: nella rosa di fine
 *    anno) e quanta e' libera. E, rosa per rosa, da quali attacchi arrivano i
 *    punti dei suoi giocatori — con gli stack QB + ricevitore della stessa
 *    squadra in evidenza.
 *
 * Attenzione a cosa NON dice: i punti sono quelli fatti dai giocatori, non
 * quelli finiti in formazione — chi e' arrivato in rosa a novembre porta con
 * se' anche le giornate di settembre. Quello che una squadra ha davvero messo
 * in campo lo dice Analysis.
 */

export const RUOLI_ATTACCO = ['QB', 'RB', 'WR', 'TE', 'K'];
const RICEVITORI = new Set(['WR', 'TE', 'RB']);

const n = (v) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

/**
 * @param settimane  array [settimana, Map] da getWeekStats, sigle canoniche
 * @param rose       nome → { finale } | null, da roseDellaLega()
 * @returns { squadre: [...], rose: Map teamKey → {...}, giornate }
 */
export function attacchiNfl(settimane, rose) {
    const squadre = new Map();     // NFL → aggregato
    const giocatori = new Map();   // chiave Sleeper → giocatore su tutta la stagione

    const squadra = (t) => squadre.get(t) || squadre.set(t, {
        team: t, partite: new Set(), tot: 0,
        ruoli: Object.fromEntries(RUOLI_ATTACCO.map(r => [r, 0])),
        giocatori: new Map(),
    }).get(t);

    for (const [w, mappa] of settimane) {
        for (const [k, v] of mappa) {
            if (!v.team || !RUOLI_ATTACCO.includes(v.pos)) continue;
            const pts = n(v.ptsLeague);
            const sq = squadra(v.team);
            sq.partite.add(w);
            sq.tot += pts;
            sq.ruoli[v.pos] += pts;
            const g = sq.giocatori.get(k) || sq.giocatori.set(k, {
                key: k, name: v.name, pos: v.pos, playerId: v.playerId, team: v.team, pts: 0, g: 0,
            }).get(k);
            g.pts += pts; g.g += 1;

            const p = giocatori.get(k) || giocatori.set(k, {
                key: k, name: v.name, pos: v.pos, playerId: v.playerId, team: v.team, pts: 0, g: 0, w: 0,
            }).get(k);
            p.pts += pts; p.g += 1;
            if (w >= p.w) { p.w = w; p.team = v.team; }   // la squadra di oggi
        }
    }

    // proprietari, attacco per attacco
    const out = [...squadre.values()].map(sq => {
        const g = sq.partite.size || 1;
        const proprietari = new Map();
        let liberi = 0;
        const lista = [...sq.giocatori.values()].map(p => {
            const owner = rose(p.name)?.finale || null;
            if (owner) proprietari.set(owner, (proprietari.get(owner) || 0) + p.pts);
            else liberi += p.pts;
            return { ...p, owner, ppg: p.g ? p.pts / p.g : 0, quota: sq.tot > 0 ? p.pts / sq.tot : 0 };
        }).sort((a, b) => b.pts - a.pts);
        const posseduti = sq.tot - liberi;
        return {
            team: sq.team, partite: sq.partite.size, tot: sq.tot, ppg: sq.tot / g,
            ruoli: Object.fromEntries(RUOLI_ATTACCO.map(r => [r, sq.ruoli[r] / g])),
            proprietari: [...proprietari].map(([key, pts]) => ({ key, pts, quota: sq.tot > 0 ? pts / sq.tot : 0 }))
                .sort((a, b) => b.pts - a.pts),
            liberi, liberiPpg: liberi / g,
            quotaPosseduta: sq.tot > 0 ? posseduti / sq.tot : 0,
            giocatori: lista,
        };
    }).sort((a, b) => b.ppg - a.ppg);
    out.forEach((s, i) => { s.rank = i + 1; });
    const rankDi = new Map(out.map(s => [s.team, s.rank]));

    // rosa per rosa: i suoi giocatori raggruppati per attacco di OGGI
    const perRosa = new Map();
    for (const p of giocatori.values()) {
        const owner = rose(p.name)?.finale;
        if (!owner) continue;
        const r = perRosa.get(owner) || perRosa.set(owner, { key: owner, tot: 0, attacchi: new Map() }).get(owner);
        r.tot += p.pts;
        const a = r.attacchi.get(p.team) || r.attacchi.set(p.team, { team: p.team, pts: 0, giocatori: [] }).get(p.team);
        a.pts += p.pts;
        a.giocatori.push({ ...p, ppg: p.g ? p.pts / p.g : 0 });
    }
    for (const r of perRosa.values()) {
        const lista = [...r.attacchi.values()].map(a => {
            a.giocatori.sort((x, y) => y.pts - x.pts);
            const qb = a.giocatori.some(p => p.pos === 'QB');
            const ric = a.giocatori.some(p => RICEVITORI.has(p.pos));
            return {
                ...a, rankAttacco: rankDi.get(a.team) || null,
                quota: r.tot > 0 ? a.pts / r.tot : 0,
                stack: qb && ric,          // il QB e almeno un suo bersaglio
                multiplo: a.giocatori.length >= 2,
            };
        }).sort((x, y) => y.pts - x.pts);
        r.attacchi = lista;
        r.stack = lista.filter(a => a.stack);
        r.squadreNfl = lista.length;
        // concentrazione: quota dei punti dai primi tre attacchi
        r.top3 = lista.slice(0, 3).reduce((s, a) => s + a.quota, 0);
    }

    return { squadre: out, rose: perRosa, giornate: settimane.map(([w]) => w) };
}
