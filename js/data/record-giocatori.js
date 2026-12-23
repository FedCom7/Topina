/**
 * I record dei giocatori in All-Time Stats: griglia (partita / stagione /
 * carriera) e "Milestones". Conti puri, niente DOM ne'
 * rete.
 *
 * Una riga = un giocatore in una giornata, in una rosa della lega, titolare o
 * in panchina: { p, team, season, week, titolare, nostri } (l'ultimo
 * e' il punteggio della sua squadra). Contano TUTTE le giornate,
 * playoff e Super Bowl compresi: sono partite di regular season NFL, e senza
 * mancavano i sei TD di Kamara del Natale 2020 (la nostra W16).
 *
 * Un giocatore e' la sua `chiaveNome`, non il nome scritto: "James Cook" dal
 * 2026 e' "James Cook III" e la carriera risultava divisa in due. A schermo va
 * l'ultimo nome usato.
 */
import { chiaveNome } from './depth-usage.js?v=2';

const n = (v) => Number(v) || 0;
const somma = (p, ...k) => k.reduce((t, x) => t + n(p.stats?.[x]), 0);

/** Field goal segnati. `fg_made` c'e' dal 2026; prima solo le fasce. */
export const fieldGoal = (p) => (p.stats?.fg_made != null
    ? n(p.stats.fg_made)
    : somma(p, 'fg_0_19', 'fg_20_29', 'fg_30_39', 'fg_0_39', 'fg_40_49', 'fg_50_plus'));

/**
 * Touchdown della difesa, ritorni di kickoff e punt compresi. Dal 2026 (le righe
 * con `yds_allowed`) `def_td` e' gia' il totale di ESPN; prima i ritorni stanno
 * a parte in `def_ret_td`, e col solo `def_td` ne mancavano una ventina.
 */
export const tdDifesa = (p) => (p.stats?.yds_allowed != null
    ? n(p.stats.def_td) : somma(p, 'def_td', 'def_ret_td'));

/** In campo davvero: in bye o infortunato la riga c'e' lo stesso, tutta a zero. */
export const haGiocato = (punti, stats) => n(punti) !== 0 || Object.values(stats || {}).some(v => Number(v));

const V = {
    passYds: p => somma(p, 'pass_yds'),
    rushYds: p => somma(p, 'rush_yds'),
    recYds: p => somma(p, 'rec_yds'),
    scrim: p => somma(p, 'rush_yds', 'rec_yds'),
    passTd: p => somma(p, 'pass_td'),
    rushTd: p => somma(p, 'rush_td'),
    recTd: p => somma(p, 'rec_td'),
    td: p => somma(p, 'rush_td', 'rec_td'),
    totYds: p => somma(p, 'pass_yds', 'rush_yds', 'rec_yds'),
    totTd: p => somma(p, 'pass_td', 'rush_td', 'rec_td'),
    rec: p => somma(p, 'rec'),
    int: p => somma(p, 'pass_int'),
    qbRush: p => ((p.position_in_team || '').toUpperCase() === 'QB' ? somma(p, 'rush_yds') : 0),
};
export const VALORI = V;

// Categorie di statistiche giocatore unificate su tre granularità (game/season/career). `parole`:
// come si dice in una frase (record-battuti.js)
export const STAT_CATS = [
    { key: 'pts', label: 'Fantasy Points', parole: 'fantasy points', extract: p => Number(p.fantasy_points) || 0, decimals: 1 },
    { key: 'passYds', label: 'Pass Yards', parole: 'passing yards', extract: p => Number(p.stats.pass_yds) || 0 },
    { key: 'passTd', label: 'Pass TDs', parole: 'touchdown passes', extract: p => Number(p.stats.pass_td) || 0 },
    { key: 'rushYds', label: 'Rush Yards', parole: 'rushing yards', extract: p => Number(p.stats.rush_yds) || 0 },
    { key: 'rushTd', label: 'Rush TDs', parole: 'rushing touchdowns', extract: p => Number(p.stats.rush_td) || 0 },
    { key: 'recYds', label: 'Receiving Yards', parole: 'receiving yards', extract: p => Number(p.stats.rec_yds) || 0 },
    { key: 'recTd', label: 'Receiving TDs', parole: 'receiving touchdowns', extract: p => Number(p.stats.rec_td) || 0 },
    { key: 'rec', label: 'Receptions', parole: 'receptions', extract: V.rec },
    { key: 'scrim', label: 'Scrimmage Yards', parole: 'scrimmage yards', extract: V.scrim },
    { key: 'td', label: 'Rushing + Receiving TDs', parole: 'rushing + receiving touchdowns', extract: V.td },
    { key: 'totYds', label: 'Total Yards', parole: 'total yards', extract: V.totYds },
    { key: 'totTd', label: 'Total TDs', parole: 'total touchdowns', extract: V.totTd },
    { key: 'qbRush', label: 'Rushing Yards by a QB', parole: 'rushing yards by a QB', extract: V.qbRush },
    { key: 'sacks', label: 'Sacks', parole: 'sacks', extract: p => Number(p.stats.sack) || 0 },
    { key: 'defTo', label: 'Turnovers Forced', parole: 'turnovers forced', extract: p => (Number(p.stats.def_int) || 0) + (Number(p.stats.fum_rec) || 0) },
    { key: 'defTd', label: 'Defensive TDs', parole: 'defensive touchdowns', extract: tdDifesa },
    { key: 'patMade', label: 'Extra Points Made', parole: 'extra points', extract: p => Number(p.stats.pat_made) || 0 },
    { key: 'fgMade', label: 'Field Goals Made', parole: 'field goals', extract: fieldGoal },
    { key: 'fg50', label: '50+ Yard Field Goals', parole: '50+ yard field goals', extract: p => Number(p.stats.fg_50_plus) || 0 },
    { key: 'passInt', label: 'Interceptions Thrown', parole: 'interceptions thrown', extract: p => Number(p.stats.pass_int) || 0 },
];

/* Quante partite oltre una soglia, in carriera. `pari` decide a parita'. */
const GARE = [
    ['300-Yard Passing Games', p => V.passYds(p) >= 300, 'passYds'],
    ['100-Yard Rushing Games', p => V.rushYds(p) >= 100, 'rushYds'],
    ['100-Yard Receiving Games', p => V.recYds(p) >= 100, 'recYds'],
    ['10-Catch Games', p => V.rec(p) >= 10, 'rec'],
    ['4+ TD Pass Games', p => V.passTd(p) >= 4, 'passTd'],
    ['2+ Rushing TD Games', p => V.rushTd(p) >= 2, 'rushTd'],
    ['2+ Receiving TD Games', p => V.recTd(p) >= 2, 'recTd'],
    ['3+ TD Games (Rush + Rec)', p => V.td(p) >= 3, 'td'],
    // Partite pulite: senza intercetti
    ['300 Yards, 3+ TDs, 0 INT', p => V.passYds(p) >= 300 && V.passTd(p) >= 3 && !V.int(p), 'passYds'],
    ['4+ TD Passes, 0 INT', p => V.passTd(p) >= 4 && !V.int(p), 'passTd'],
    ['250+ Passing Yards, 0 INT', p => V.passYds(p) >= 250 && !V.int(p), 'passYds'],
    ['TD Pass, 0 INT', p => V.passTd(p) >= 1 && !V.int(p), 'passTd'],
];

/* Quante stagioni oltre una soglia. */
const STAGIONI = [
    ['4,000-Yard Passing Seasons', s => s.passYds >= 4000, 'passYds'],
    ['1,000-Yard Rushing Seasons', s => s.rushYds >= 1000, 'rushYds'],
    ['1,000-Yard Rec Seasons', s => s.recYds >= 1000, 'recYds'],
    ['1,500 Scrimmage Yards', s => s.scrim >= 1500, 'scrim'],
    ['30-TD Passing Seasons', s => s.passTd >= 30, 'passTd'],
    ['10-TD Seasons (Rush + Rec)', s => s.td >= 10, 'td'],
    ['1,000 Yards + 10 TDs', s => s.scrim >= 1000 && s.td >= 10, 'td'],
    ['100-Catch Seasons', s => s.rec >= 100, 'rec'],
];

const STRISCE = [
    ['Games with a TD', p => V.td(p) > 0],
    ['Games with a TD Pass', p => V.passTd(p) > 0],
    ['100-Scrimmage-Yard Games', p => V.scrim(p) >= 100],
    ['300-Yard Passing Games', p => V.passYds(p) >= 300],
    ['100-Yard Rushing Games', p => V.rushYds(p) >= 100],
    ['100-Yard Receiving Games', p => V.recYds(p) >= 100],
    ['Games with a TD Catch', p => V.recTd(p) > 0],
];

/* Stagioni di fila oltre una soglia. */
const STAGIONI_DI_FILA = [
    ['1,000-Yard Rushing Years', s => s.rushYds >= 1000, 'rushYds'],
    ['1,000-Yard Rec Years', s => s.recYds >= 1000, 'recYds'],
    ['10-TD Years', s => s.td >= 10, 'td'],
    ['4,000-Yard Passing Years', s => s.passYds >= 4000, 'passYds'],
];

/* Meno partite per arrivarci, contando da quella d'esordio in una nostra rosa. */
const VELOCI = [
    ['10,000 Passing Yards', 'passYds', 10000], ['5,000 Rushing Yards', 'rushYds', 5000],
    ['5,000 Receiving Yards', 'recYds', 5000], ['300 Catches', 'rec', 300],
    ['100 TD Passes', 'passTd', 100], ['50 Rushing TDs', 'rushTd', 50],
    ['50 TDs (Rush + Rec)', 'td', 50], ['30 Receiving TDs', 'recTd', 30],
];

const ROOKIE = [
    ['Passing Yards — Season', 'passYds', 'S'], ['Rushing Yards — Season', 'rushYds', 'S'],
    ['Receiving Yards — Season', 'recYds', 'S'], ['Receptions — Season', 'rec', 'S'],
    ['TD Passes — Season', 'passTd', 'S'], ['Rush + Rec TDs — Season', 'td', 'S'],
    ['Rushing Yards — Game', 'rushYds', 'G'], ['Receiving Yards — Game', 'recYds', 'G'],
];

/* Le cose che di solito non fa quel ruolo, e il tight end contro i tight end. */
const PER_RUOLO = [
    ['TE — Receiving Yards, Season', 'recYds', 'S', 'TE'], ['TE — Receptions, Season', 'rec', 'S', 'TE'],
    ['TE — Receiving TDs, Season', 'recTd', 'S', 'TE'], ['TE — Receiving Yards, Game', 'recYds', 'G', 'TE'],
    ['RB — Receptions, Season', 'rec', 'S', 'RB'], ['RB — Receiving Yards, Season', 'recYds', 'S', 'RB'],
    ['RB — Receiving Yards, Game', 'recYds', 'G', 'RB'], ['QB — Rushing TDs, Season', 'rushTd', 'S', 'QB'],
];

/* I primi della lega: G = in una partita, S = in una stagione, C = in carriera. */
const PRIMI = [
    ['First to Pass For', 'passYds', [['G', 400], ['G', 500], ['S', 4000], ['S', 5000], ['C', 10000], ['C', 20000], ['C', 30000]], 'yds'],
    ['First to Rush For', 'rushYds', [['G', 200], ['G', 250], ['S', 1000], ['S', 1500], ['S', 2000], ['C', 5000], ['C', 10000]], 'yds'],
    ['First to Catch', 'recYds', [['G', 200], ['G', 250], ['S', 1000], ['S', 1500], ['C', 2500], ['C', 5000], ['C', 7500]], 'yds'],
    ['First to Score (Rush + Rec)', 'td', [['G', 4], ['G', 5], ['G', 6], ['S', 20], ['C', 25], ['C', 50], ['C', 100]], 'TDs'],
];
const DOVE_PRIMI = { G: 'game', S: 'season', C: 'career' };

const IMPRESE = [
    ['100 Rushing + 100 Receiving', p => V.rushYds(p) >= 100 && V.recYds(p) >= 100, p => `${V.rushYds(p)} + ${V.recYds(p)}`, 'scrim'],
    ['300 Passing + 100 Rushing', p => V.passYds(p) >= 300 && V.rushYds(p) >= 100, p => `${V.passYds(p)} + ${V.rushYds(p)}`, 'passYds'],
    ['TD Pass, TD Run and TD Catch', p => V.passTd(p) > 0 && V.rushTd(p) > 0 && V.recTd(p) > 0, p => `${V.passTd(p)} · ${V.rushTd(p)} · ${V.recTd(p)}`, 'td'],
];

const giocata = (p) => haGiocato(p.fantasy_points, p.stats);

const cinque = (righe) => righe
    .filter(r => r.value > 0)
    .sort((a, b) => b.value - a.value || (b.pari || 0) - (a.pari || 0) || a.player.localeCompare(b.player))
    .slice(0, 5);

/**
 * @param righe  vedi in testa
 * @param cats   le categorie della griglia: { key, extract(p) }
 * @param rookie funzione (nome, ruolo, anno) -> era rookie NFL? Senza, niente gruppo Rookies.
 * @param aperta { season, week } dell'ultima giornata, se la stagione e' in corso
 */
export function recordGiocatori(righe, cats, aperta = null, rookie = null) {
    const vuoto = () => ({ value: 0, player: '', team: '', altri: 0 });
    const leaders = { game: {}, season: {}, career: {} };
    for (const c of cats) for (const k of Object.keys(leaders)) leaders[k][c.key] = vuoto();
    // Alla pari il record resta di chi l'ha fatto per primo; gli altri si contano.
    const prova = (modo, key, r) => {
        const L = leaders[modo][key];
        if (r.value > L.value) leaders[modo][key] = { ...r, altri: 0 };
        else if (r.value > 0 && r.value === L.value) L.altri += 1;
    };

    const carriera = new Map();      // chiave -> { player, team, pos, somme }
    const perSquadra = new Map();    // chiave|squadra|anno -> somme (griglia: Per Season)
    const annate = new Map();        // chiave|anno -> { player, squadre, righe, somme }
    const somme = () => Object.fromEntries([...cats.map(c => c.key), ...Object.keys(V)].map(k => [k, 0]));

    for (const r of righe) {
        const { p, team, season, week } = r;
        const k = chiaveNome(p.name);
        if (!carriera.has(k)) carriera.set(k, { ...somme(), pos: '', gare: GARE.map(() => 0) });
        const car = carriera.get(k);
        car.player = p.name;
        car.team = team;
        // `position` è lo slot (BN, W/R, RES…): il ruolo vero è position_in_team
        const ruolo = (p.position_in_team || '').toUpperCase();
        if (ruolo) car.pos = ruolo;

        const ks = `${k}|${team}|${season}`, ka = `${k}|${season}`;
        if (!perSquadra.has(ks)) perSquadra.set(ks, { ...somme(), team, season });
        if (!annate.has(ka)) annate.set(ka, { ...somme(), k, season, squadre: [], righe: [] });
        const sq = perSquadra.get(ks), an = annate.get(ka);
        sq.player = an.player = p.name;
        if (!an.squadre.includes(team)) an.squadre.push(team);
        an.righe.push(r);

        // Prima le grandezze dei traguardi, poi quelle della griglia: dove la
        // chiave e' la stessa (passYds, rushTd…) il valore e' lo stesso e si
        // somma una volta sola.
        const voci = Object.fromEntries(Object.entries(V).map(([x, f]) => [x, f(p)]));
        for (const c of cats) {
            voci[c.key] = c.extract(p);
            prova('game', c.key, { value: voci[c.key], player: p.name, team, season, week });
        }
        for (const [x, v] of Object.entries(voci)) { car[x] += v; sq[x] += v; an[x] += v; }
        GARE.forEach(([, test], i) => { if (test(p)) car.gare[i] += 1; });
    }

    for (const s of perSquadra.values()) {
        for (const c of cats) prova('season', c.key, { value: s[c.key], player: s.player, team: s.team, season: s.season });
    }
    for (const c of carriera.values()) {
        for (const cat of cats) prova('career', cat.key, { value: c[cat.key], player: c.player, team: c.team });
    }

    /** Top 5 di carriera: `pos` filtra per ruolo, `valueFn` per i totali derivati. */
    const top5 = ({ key, pos, valueFn } = {}) => cinque([...carriera.values()]
        .filter(c => !pos || c.pos === pos)
        .map(c => ({ player: c.player, team: c.team, value: valueFn ? valueFn(c) : c[key] })));

    /* ----- Milestones ----- */
    const inCarriera = GARE.map(([titolo, , pari], i) => ({
        titolo,
        righe: cinque([...carriera.values()].map(c => ({ player: c.player, team: c.team, value: c.gare[i], pari: c[pari] }))),
    }));

    const stagioni = STAGIONI.map(([titolo, test, pari]) => {
        const conta = new Map();
        for (const a of annate.values()) if (test(a)) conta.set(a.k, [...(conta.get(a.k) || []), a.season]);
        return {
            titolo,
            righe: cinque([...conta].map(([k, anni]) => {
                const c = carriera.get(k);
                return { player: c.player, value: anni.length, pari: c[pari], sotto: anni.sort().map(y => `’${String(y).slice(2)}`).join(' ') };
            })),
        };
    });

    // Strisce DENTRO una stagione: la lega non vede la week 18, e fra un anno e
    // l'altro la striscia salterebbe una partita. Bye e assenze non la fermano;
    // la ferma una giornata in cui non era di nessuno, che non sappiamo leggere.
    const fila = ([titolo, test, conta = (r) => giocata(r.p)]) => {
        const out = [];
        for (const a of annate.values()) {
            let c = 0, da = null, prima = null, best = null;
            for (const r of [...a.righe].sort((x, y) => x.week - y.week)) {
                if (prima != null && r.week > prima + 1) { c = 0; da = null; }
                prima = r.week;
                if (!conta(r)) continue;
                if (!test(r.p)) { c = 0; da = null; continue; }
                da ??= r.week;
                c += 1;
                if (!best || c >= best.value) best = { value: c, da, a: r.week };
            }
            if (!best || best.value < 2) continue;
            // Viva solo se dopo la sua ultima partita non ne ha giocate altre.
            const viva = aperta && aperta.season === a.season
                && !a.righe.some(r => r.week > best.a && giocata(r.p))
                && a.righe.some(r => r.week === aperta.week);
            out.push({ player: a.player, value: best.value, season: a.season, squadre: a.squadre, da: best.da, a: best.a, viva });
        }
        return { titolo, righe: cinque(out) };
    };
    const strisce = STRISCE.map(fila);

    const diFila = STAGIONI_DI_FILA.map(([titolo, test, pari]) => {
        const anniDi = new Map();
        for (const a of annate.values()) if (test(a)) anniDi.set(a.k, [...(anniDi.get(a.k) || []), a.season]);
        const out = [];
        for (const [k, tutti] of anniDi) {
            let fila = [], best = [];
            for (const y of tutti.sort((x, z) => x - z)) {
                fila = fila.length && y === fila[fila.length - 1] + 1 ? [...fila, y] : [y];
                if (fila.length > best.length) best = fila;
            }
            if (best.length > 1) out.push({ player: carriera.get(k).player, value: best.length, pari: carriera.get(k)[pari], sotto: `${best[0]}–${best[best.length - 1]}` });
        }
        return { titolo, righe: cinque(out) };
    });

    // Righe in ordine di calendario: "chi arriva prima" si legge camminando.
    const inOrdine = [...righe].sort((a, b) => a.season - b.season || a.week - b.week);

    const veloci = VELOCI.map(([titolo, key, soglia]) => {
        const c = new Map(), out = [];
        for (const r of inOrdine) {
            if (!giocata(r.p)) continue;
            const k = chiaveNome(r.p.name);
            const v = c.get(k) || { gare: 0, tot: 0, fatto: false };
            c.set(k, v);
            if (v.fatto) continue;
            v.gare += 1;
            v.tot += V[key](r.p);
            if (v.tot >= soglia) {
                v.fatto = true;
                out.push({ player: r.p.name, value: v.gare, testo: `${v.gare} games`, sotto: `Reached in W${r.week} ${r.season}` });
            }
        }
        // Qui vince chi ne ha usate MENO; a parita' chi ci e' arrivato prima.
        return { titolo, righe: out.sort((a, b) => a.value - b.value).slice(0, 5) };
    });

    const valore = Object.fromEntries([...cats.map(c => [c.key, c.extract]), ...Object.entries(V)]);
    const migliori = (key, dove1, filtro) => (dove1 === 'S'
        ? cinque([...annate.values()].filter(a => filtro(a.player, a.righe[a.righe.length - 1].p, a.season))
            .map(a => ({ player: a.player, value: a[key], squadre: a.squadre, season: a.season })))
        : cinque(righe.filter(r => filtro(r.p.name, r.p, r.season))
            .map(r => ({ r, player: r.p.name, value: valore[key](r.p), pari: n(r.p.fantasy_points) }))).map(dove));
    const ruoloDi = (p) => (p.position_in_team || '').toUpperCase();

    const rookies = !rookie ? [] : ROOKIE.map(([titolo, key, tipo]) => ({
        titolo, righe: migliori(key, tipo, (nome, p, anno) => rookie(nome, ruoloDi(p), anno)),
    }));
    const ruoli = PER_RUOLO.map(([titolo, key, tipo, pos]) => ({
        titolo, righe: migliori(key, tipo, (nome, p) => ruoloDi(p) === pos),
    }));

    const primi = PRIMI.map(([titolo, key, soglie, unita]) => {
        const tot = new Map();
        const trovati = soglie.map(() => null);
        for (const r of inOrdine) {
            const k = chiaveNome(r.p.name), v = V[key](r.p);
            const s = (tot.get(`${k}|${r.season}`) || 0) + v, c = (tot.get(k) || 0) + v;
            tot.set(`${k}|${r.season}`, s);
            tot.set(k, c);
            soglie.forEach(([tipo, soglia], i) => {
                if (({ G: v, S: s, C: c })[tipo] < soglia) return;
                const t = trovati[i];
                if (!t) trovati[i] = { nomi: [r.p.name], r };
                // Nella stessa giornata non si sa chi ci e' arrivato prima: tutti e due.
                else if (t.r.season === r.season && t.r.week === r.week && !t.nomi.includes(r.p.name)) t.nomi.push(r.p.name);
            });
        }
        // Dal piu' vecchio al piu' recente: vanno su una linea del tempo.
        return {
            titolo,
            righe: soglie.map(([tipo, soglia], i) => trovati[i] && {
                nomi: trovati[i].nomi, dove: DOVE_PRIMI[tipo], season: trovati[i].r.season, week: trovati[i].r.week,
                testo: `${soglia.toLocaleString('en-US')} ${unita}`,
            }).filter(Boolean).sort((a, b) => a.season - b.season || a.week - b.week),
        };
    });

    /* ----- Punti fantasy ----- */
    const punti = (r) => n(r.p.fantasy_points);
    const uno = (v) => v.toFixed(1);
    const partenze = righe.filter(r => r.titolare && giocata(r.p));
    const suPartita = (lista, valore, testo) => cinque(lista
        .map(r => ({ r, player: r.p.name, value: valore(r) }))).map(x => ({ ...dove(x), testo: testo(x.value) }));
    /** Somma o media per gruppo (giocatore, o giocatore e anno), sulle righe date. */
    const suGruppo = (lista, perAnno, valore, { minimo = 0, media = false, testo } = {}) => {
        const g = new Map();
        for (const r of lista) {
            const k = chiaveNome(r.p.name) + (perAnno ? `|${r.season}` : '');
            if (!g.has(k)) g.set(k, { tot: 0, gare: 0, squadre: [], season: r.season });
            const v = g.get(k);
            v.tot += valore(r);
            v.gare += 1;
            v.player = r.p.name;
            v.team = r.team;
            if (!v.squadre.includes(r.team)) v.squadre.push(r.team);
        }
        return cinque([...g.values()].filter(v => v.gare >= minimo).map(v => ({
            player: v.player, value: media ? v.tot / v.gare : v.tot, pari: v.gare,
            ...(perAnno ? { squadre: v.squadre, season: v.season } : { team: v.team }),
        }))).map(x => (testo ? { ...x, testo: testo(x.value) } : x));
    };
    const oltre = (soglia) => suGruppo(partenze, false, r => (punti(r) >= soglia ? 1 : 0));
    const fantasy = [
        ['Points — Game', suPartita(righe, punti, uno)],
        ['Points — Season', suGruppo(righe, true, punti, { testo: uno })],
        ['Points per Start — Season', suGruppo(partenze, true, punti, { minimo: 8, media: true, testo: uno })],
        ['Points per Start — Career', suGruppo(partenze, false, punti, { minimo: 30, media: true, testo: uno })],
        ['20+ Point Games', oltre(20)],
        ['30+ Point Games', oltre(30)],
        ['40+ Point Games', oltre(40)],
        ['20+ Points in a Row', fila(['', p => n(p.fantasy_points) >= 20, r => r.titolare && giocata(r.p)]).righe],
        ['Share of Team Points — Game', suPartita(partenze.filter(r => r.nostri > 0), r => 100 * punti(r) / r.nostri, v => `${uno(v)}%`)],
    ].map(([titolo, lista]) => ({ titolo, righe: lista }));

    const imprese = IMPRESE.map(([titolo, test, testo, pari]) => ({
        titolo,
        righe: cinque(righe.filter(r => test(r.p)).map(r => ({ r, player: r.p.name, value: V[pari](r.p), testo: testo(r.p) }))).map(dove),
    }));

    /* ----- Le schede: ogni statistica con tutto quello che la riguarda ----- */
    const uguale = (lista, titolo, nuovo) => {
        const p = lista.find(x => x.titolo === titolo);
        if (!p) throw new Error(`Milestones: manca "${titolo}"`);
        return nuovo ? { ...p, titolo: nuovo } : p;
    };
    const G = (t, nuovo) => uguale(inCarriera, t, nuovo);
    const A = (t, nuovo) => uguale(stagioni, t, nuovo);
    const F = (t, nuovo) => uguale(strisce, t, nuovo);
    const D = (t, nuovo) => uguale(diFila, t, nuovo);
    const U = (t, nuovo) => uguale(veloci, t, nuovo);
    const N = (t, nuovo) => (rookie ? uguale(rookies, t, nuovo) : { titolo: '', righe: [] });
    const R = (t, nuovo) => uguale(ruoli, t, nuovo);
    const P = (t, nuovo) => uguale(fantasy, t, nuovo);
    const tutti = () => true;
    /** La stessa misura sulle tre distanze. `pos` la restringe a un ruolo. */
    const tre = (key, pos) => {
        const f = pos ? (nome, p) => ruoloDi(p) === pos : tutti;
        return [
            { titolo: 'Game', righe: migliori(key, 'G', f) },
            { titolo: 'Season', righe: migliori(key, 'S', f) },
            { titolo: 'Career', righe: top5({ key, pos }) },
        ];
    };
    const trePunti = [
        P('Points — Game', 'Game'), P('Points — Season', 'Season'),
        { titolo: 'Career', righe: suGruppo(righe, false, punti, { testo: v => Math.round(v).toLocaleString('en-US') }) },
    ];
    const ultima = new Map(inOrdine.map(r => [chiaveNome(r.p.name), r.p]));
    const eroi = (pannelli, unita) => ['game', 'season', 'career'].map((tipo, i) => {
        const r = pannelli[i].righe[0], p = r && ultima.get(chiaveNome(r.player));
        return r && { tipo, unita, r: { ...r, pos: ruoloDi(p), nfl: p.nfl_team } };
    }).filter(Boolean);
    /** Un record grande fuori dalla terna partita / stagione / carriera. */
    const eroe = (r, tipo, unita) => {
        const p = r && ultima.get(chiaveNome(r.player));
        return r && { tipo, unita, r: { ...r, pos: p ? ruoloDi(p) : '', nfl: p?.nfl_team || '' } };
    };
    const rigaPrimi = (t) => uguale(primi, t).righe;
    const DI_FILA = 'Game streaks stay within one season; byes and missed games do not break them.';
    const VELOCE = 'Fastest counts games from the first one on a league roster. Rookie means first NFL season.';

    const schede = [{
        id: 'passing', nome: 'Passing', eroi: eroi(tre('passYds'), 'yards'), primi: rigaPrimi('First to Pass For'),
        sezioni: [
            { titolo: 'Passing yards', principale: true, pannelli: tre('passYds') },
            { titolo: 'Touchdown passes', principale: true, pannelli: tre('passTd') },
            { titolo: 'Big games and big seasons', nota: 'How many times each player did it.', pannelli: [
                G('300-Yard Passing Games', '300-Yard Games'), G('4+ TD Pass Games', '4+ TD Games'),
                A('4,000-Yard Passing Seasons', '4,000-Yard Seasons'), A('30-TD Passing Seasons', '30-TD Seasons')] },
            { titolo: 'No interceptions', nota: 'Clean games, by what else came with them.', pannelli: [
                G('300 Yards, 3+ TDs, 0 INT', '300 Yards + 3 TDs'), G('4+ TD Passes, 0 INT', '4+ TDs'),
                G('250+ Passing Yards, 0 INT', '250+ Yards'), G('TD Pass, 0 INT', '1+ TD')] },
            { titolo: 'In a row', nota: DI_FILA, pannelli: [
                F('Games with a TD Pass'), F('300-Yard Passing Games', '300-Yard Games'), D('4,000-Yard Passing Years', '4,000-Yard Seasons')] },
            { titolo: 'Fastest and rookies', nota: VELOCE, pannelli: [
                U('10,000 Passing Yards', 'To 10,000 Yards'), U('100 TD Passes', 'To 100 TDs'),
                N('Passing Yards — Season', 'Rookie Season, Yards'), N('TD Passes — Season', 'Rookie Season, TDs')] },
        ],
    }, {
        id: 'rushing', nome: 'Rushing', eroi: eroi(tre('rushYds'), 'yards'), primi: rigaPrimi('First to Rush For'),
        sezioni: [
            { titolo: 'Rushing yards', principale: true, pannelli: tre('rushYds') },
            { titolo: 'Rushing touchdowns', principale: true, pannelli: tre('rushTd') },
            { titolo: 'Yards from scrimmage', nota: 'Rushing and receiving together.', principale: true, pannelli: tre('scrim') },
            { titolo: 'Big games and big seasons', nota: 'How many times each player did it.', pannelli: [
                G('100-Yard Rushing Games', '100-Yard Games'), G('2+ Rushing TD Games', '2+ TD Games'),
                A('1,000-Yard Rushing Seasons', '1,000-Yard Seasons'), A('1,500 Scrimmage Yards', '1,500-Scrimmage Seasons')] },
            { titolo: 'In a row', nota: DI_FILA, pannelli: [
                F('100-Yard Rushing Games', '100-Yard Games'), F('100-Scrimmage-Yard Games', '100-Scrimmage Games'), D('1,000-Yard Rushing Years', '1,000-Yard Seasons')] },
            { titolo: 'Running quarterbacks', pannelli: [
                ...tre('qbRush').map(p => ({ ...p, titolo: `Yards, ${p.titolo}` })), R('QB — Rushing TDs, Season', 'TDs, Season')] },
            { titolo: 'Fastest and rookies', nota: VELOCE, pannelli: [
                U('5,000 Rushing Yards', 'To 5,000 Yards'), U('50 Rushing TDs', 'To 50 TDs'),
                N('Rushing Yards — Season', 'Rookie Season'), N('Rushing Yards — Game', 'Rookie Game')] },
        ],
    }, {
        id: 'receiving', nome: 'Receiving', eroi: eroi(tre('recYds'), 'yards'), primi: rigaPrimi('First to Catch'),
        sezioni: [
            { titolo: 'Receiving yards', principale: true, pannelli: tre('recYds') },
            { titolo: 'Receptions', principale: true, pannelli: tre('rec') },
            { titolo: 'Receiving touchdowns', principale: true, pannelli: tre('recTd') },
            { titolo: 'Big games and big seasons', nota: 'How many times each player did it.', pannelli: [
                G('100-Yard Receiving Games', '100-Yard Games'), G('10-Catch Games'),
                A('1,000-Yard Rec Seasons', '1,000-Yard Seasons'), A('100-Catch Seasons')] },
            { titolo: 'In a row', nota: DI_FILA, pannelli: [
                F('100-Yard Receiving Games', '100-Yard Games'), F('Games with a TD Catch'), D('1,000-Yard Rec Years', '1,000-Yard Seasons')] },
            { titolo: 'Wide receivers', nota: 'Careers, against other wide receivers only.', principale: true, pannelli: [
                { titolo: 'Yards', righe: top5({ key: 'recYds', pos: 'WR' }) }, { titolo: 'Catches', righe: top5({ key: 'rec', pos: 'WR' }) },
                { titolo: 'TDs', righe: top5({ key: 'recTd', pos: 'WR' }) }] },
            { titolo: 'Tight ends', principale: true, pannelli: [
                ...tre('recYds', 'TE').map(p => ({ ...p, titolo: `Yards, ${p.titolo}` })), R('TE — Receptions, Season', 'Catches, Season'),
                R('TE — Receiving TDs, Season', 'TDs, Season'), { titolo: 'TDs, Career', righe: top5({ key: 'recTd', pos: 'TE' }) }] },
            { titolo: 'Running backs', pannelli: [
                R('RB — Receiving Yards, Game', 'Yards, Game'), R('RB — Receiving Yards, Season', 'Yards, Season'), R('RB — Receptions, Season', 'Catches, Season')] },
            { titolo: 'Fastest and rookies', nota: VELOCE, pannelli: [
                U('5,000 Receiving Yards', 'To 5,000 Yards'), U('300 Catches', 'To 300 Catches'), U('30 Receiving TDs', 'To 30 TDs'),
                N('Receiving Yards — Season', 'Rookie Season, Yards'), N('Receptions — Season', 'Rookie Season, Catches'), N('Receiving Yards — Game', 'Rookie Game, Yards')] },
        ],
    }, {
        id: 'td', nome: 'Touchdowns', eroi: eroi(tre('td'), 'TDs'), primi: rigaPrimi('First to Score (Rush + Rec)'),
        sezioni: [
            { titolo: 'Rushing and receiving', principale: true, pannelli: tre('td') },
            { titolo: 'Passing included', principale: true, pannelli: tre('totTd') },
            { titolo: 'Big games and big seasons', nota: 'How many times each player did it. Rushing and receiving only.', pannelli: [
                G('3+ TD Games (Rush + Rec)', '3+ TD Games'), A('10-TD Seasons (Rush + Rec)', '10-TD Seasons'), A('1,000 Yards + 10 TDs', '1,000 Yards + 10 TDs')] },
            { titolo: 'Streaks, fastest and rookies', nota: DI_FILA, pannelli: [
                F('Games with a TD', 'Games in a Row'), D('10-TD Years', '10-TD Seasons in a Row'),
                U('50 TDs (Rush + Rec)', 'Fastest to 50'), N('Rush + Rec TDs — Season', 'Rookie Season')] },
            { titolo: 'Rare feats', nota: 'Same player, same game. Every time it happened.', pannelli: imprese },
        ],
    }, {
        id: 'fantasy', nome: 'Fantasy', eroi: eroi(trePunti, 'points'), primi: null,
        sezioni: [
            { titolo: 'Fantasy points', principale: true, pannelli: trePunti },
            { titolo: 'Career points by position', principale: true, pannelli: ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(pos => ({
                titolo: pos, righe: top5({ key: 'pts', pos }).map(r => ({ ...r, testo: r.value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })) })) },
            { titolo: 'Week in, week out', nota: 'Starts only. Averages need 8 starts in a season, 30 in a career.', pannelli: [
                P('Points per Start — Season', 'Average, Season'), P('Points per Start — Career', 'Average, Career'),
                P('20+ Point Games'), P('20+ Points in a Row')] },
            { titolo: 'Monster games', nota: 'Starts only.', pannelli: [
                P('30+ Point Games'), P('40+ Point Games'), P('Share of Team Points — Game', 'Share of Team Points')] },
        ],
    }, {
        id: 'kickdef', nome: 'Kicking & Defense', primi: null,
        eroi: [
            eroe(top5({ key: 'fgMade', pos: 'K' })[0], 'Field goals', 'in a career'),
            eroe(top5({ key: 'defTd', pos: 'DEF' })[0], 'Defensive touchdowns', 'in a career'),
            eroe(migliori('sacks', 'G', (nome, p) => ruoloDi(p) === 'DEF')[0], 'Sacks', 'in a game'),
        ].filter(Boolean),
        sezioni: [
            { titolo: 'Field goals', principale: true, pannelli: tre('fgMade', 'K') },
            { titolo: 'Field goals from 50+ yards', principale: true, pannelli: tre('fg50', 'K') },
            { titolo: 'Extra points', principale: true, pannelli: tre('patMade', 'K') },
            { titolo: 'Defensive touchdowns', nota: 'Kickoff and punt returns included.', principale: true, pannelli: tre('defTd', 'DEF') },
            { titolo: 'Sacks', principale: true, pannelli: tre('sacks', 'DEF') },
            { titolo: 'Turnovers forced', nota: 'Interceptions and fumbles recovered.', principale: true, pannelli: tre('defTo', 'DEF') },
        ],
    }];

    return { leaders, traguardi: schede, eroe };
}

/** Dalla riga di giornata a dove e quando e' successo. */
function dove({ r, ...resto }) {
    return { ...resto, team: r.team, season: r.season, week: r.week, panchina: !r.titolare };
}
