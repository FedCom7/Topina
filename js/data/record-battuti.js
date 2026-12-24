/**
 * I record della lega battuti, giornata per giornata: la fonte sola di
 * "Breaking" — la card della home, la riga del Final Whistle, l'avviso del Live
 * e la targhetta NEW di All-Time Stats.
 *
 * Si ripercorre l'archivio dal 2019 una giornata alla volta tenendo i record in
 * vigore. Quando uno cade resta l'evento: chi, quanto, e il record di PRIMA. Il
 * Live fa la stessa cosa con la giornata aperta, su una copia: stesse regole,
 * un conto solo.
 *
 * Cosa e' una notizia:
 *  - partita: qualunque miglioramento;
 *  - stagione e carriera: solo quando il record cambia MANO. Chi lo ha gia' e
 *    lo allunga ogni domenica non fa notizia;
 *  - squadra: punteggi, scarti, strisce (la settimana del sorpasso); i punti di
 *    stagione solo a stagione finita.
 * Alla pari il record resta di chi l'ha fatto per primo.
 *
 * Valori e campioni sono quelli della griglia di All-Time Stats
 * (`recordGiocatori`, `calculateStats`): se cambia la', cambia qua.
 */
import { fetchFantasyData, getSeasonConfig, displayName, SEASONS, CURRENT_SEASON } from '../data.js?v=600';
import { TEAM_KEYS } from './team-config.js?v=539';
import { chiaveNome } from './depth-usage.js?v=2';
import { STAT_CATS } from './record-giocatori.js?v=6';

const P = (v) => Number.parseFloat(v) || 0;
const EPS = 1e-6;
const zero = () => Object.fromEntries(STAT_CATS.map(c => [c.key, 0]));

function statoVuoto() {
    return {
        rec: { game: {}, season: {}, career: {}, team: {} },
        carriere: new Map(),   // giocatore -> { chi, somme }
        annata: new Map(),     // giocatore|squadra -> { chi, somme }, solo la stagione che scorre
        strisce: {},           // squadra -> { tipo, n, da }
        punti: {},             // squadra -> punti di regular season
        season: null,
    };
}

/**
 * Fa scorrere una giornata sullo stato e ritorna gli eventi. `vivo`: la
 * giornata e' ancora aperta, quindi niente scarti, strisce e punteggi bassi.
 */
function applica(S, season, week, matchups, vivo = false) {
    const cfg = getSeasonConfig(season);
    const eventi = [];
    if (S.season !== season) { S.annata = new Map(); S.punti = {}; S.season = season; }

    const batti = (ambito, key, nuovo, { meno = false, muto = false } = {}) => {
        const vecchio = S.rec[ambito][key];
        if (vecchio && !(meno ? nuovo.value < vecchio.value - EPS : nuovo.value > vecchio.value + EPS)) return;
        S.rec[ambito][key] = nuovo;
        if (vecchio && !muto && vecchio.id !== nuovo.id) eventi.push({ ambito, key, season, week, nuovo, vecchio });
    };

    // ── giocatori: titolari e panchina, playoff e Super Bowl compresi
    const partita = {}, toccati = { season: new Map(), career: new Map() };
    for (const m of matchups) {
        if (!m?.team1 || !m?.team2) continue;
        if (!vivo && P(m.team1.score) <= 0 && P(m.team2.score) <= 0) continue;
        for (const side of [m.team1, m.team2]) {
            const squadra = displayName(side.name);   // Firebase e ESPN la scrivono in due modi
            for (const p of [...(side.starters || []), ...(side.bench || [])]) {
                if (!p?.name || !p.stats) continue;
                const k = chiaveNome(p.name), ks = `${k}|${squadra}`;
                const chi = {
                    player: p.name, team: squadra, nfl: p.nfl_team || '',
                    pos: String(p.position_in_team || p.position || '').toUpperCase(), season, week,
                };
                if (!S.carriere.has(k)) S.carriere.set(k, { somme: zero() });
                if (!S.annata.has(ks)) S.annata.set(ks, { somme: zero() });
                const car = S.carriere.get(k), an = S.annata.get(ks);
                car.chi = an.chi = chi;
                toccati.career.set(k, car);
                toccati.season.set(`${ks}|${season}`, an);
                for (const c of STAT_CATS) {
                    const v = c.extract(p);
                    car.somme[c.key] += v;
                    an.somme[c.key] += v;
                    if (v > (partita[c.key]?.value || 0)) partita[c.key] = { ...chi, value: v, id: `${k}|${season}|${week}` };
                }
            }
        }
    }
    for (const c of STAT_CATS) {
        if (partita[c.key]) batti('game', c.key, partita[c.key]);
        for (const ambito of ['season', 'career']) {
            // Chi ha il record sta giocando anche lui: si parte dal suo numero di adesso.
            const r = S.rec[ambito][c.key], suo = r && toccati[ambito].get(r.id);
            const prima = r;
            if (suo) S.rec[ambito][c.key] = { ...suo.chi, value: suo.somme[c.key], id: r.id };
            let best = null;
            for (const [id, t] of toccati[ambito]) {
                const v = t.somme[c.key];
                if (v > EPS && (!best || v > best.value + EPS)) best = { ...t.chi, value: v, id };
            }
            if (!best) continue;
            batti(ambito, c.key, best);
            // il "vecchio record" e' quello che c'era prima della giornata
            const e = eventi.at(-1);
            if (e?.ambito === ambito && e.key === c.key) e.vecchio = prima;
        }
    }

    // ── squadre
    for (const m of matchups) {
        if (!m?.team1 || !m?.team2) continue;
        const a = { team: displayName(m.team1.name), v: P(m.team1.score) }, b = { team: displayName(m.team2.name), v: P(m.team2.score) };
        if (a.v <= 0 && b.v <= 0) continue;
        const [w, l] = a.v >= b.v ? [a, b] : [b, a];
        for (const t of [a, b]) {
            const r = { team: t.team, value: t.v, season, week, id: `${t.team}|${season}|${week}` };
            batti('team', 'high', r);
            if (!vivo && t.v > 0) batti('team', 'low', r, { meno: true });
        }
        if (vivo) continue;
        const scarto = { team: w.team, contro: l.team, value: +(w.v - l.v).toFixed(2), season, week, id: `${w.team}|${season}|${week}` };
        batti('team', 'maxMargin', scarto);
        batti('team', 'minMargin', scarto, { meno: true });
        if (week > cfg.regularSeasonWeeks) continue;
        for (const t of [a, b]) {
            S.punti[t.team] = (S.punti[t.team] || 0) + t.v;
            const tipo = a.v === b.v ? 'T' : t === w ? 'W' : 'L';
            const s = S.strisce[t.team];
            if (s?.tipo === tipo) s.n += 1;
            else S.strisce[t.team] = { tipo, n: 1, da: `W${week} ${season}` };
            const x = S.strisce[t.team];
            if (tipo !== 'T') {
                batti('team', tipo === 'W' ? 'winStreak' : 'lossStreak',
                    { team: t.team, value: x.n, da: x.da, season, week, id: `${t.team}|${x.da}` });
            }
        }
    }
    if (!vivo && week === cfg.superBowlWeek) {
        for (const [team, v] of Object.entries(S.punti)) {
            const r = { team, value: +v.toFixed(2), season, id: `${team}|${season}` };
            batti('team', 'mostPts', r);
            if (v > 0) batti('team', 'fewestPts', r, { meno: true });
        }
    }
    return eventi;
}

/**
 * @param stagioni { anno: fetchFantasyData(anno) }
 * @returns { stato, prima, ultima, eventi } — `prima` sono i record com'erano
 *          all'inizio dell'ultima stagione, `ultima` l'ultima giornata chiusa.
 */
export function componiRegistro(stagioni) {
    const S = statoVuoto();
    const eventi = [];
    let prima = null, ultima = null;
    for (const anno of Object.keys(stagioni).map(Number).sort((a, b) => a - b)) {
        const weeks = stagioni[anno]?.weeks;
        if (!weeks) continue;
        const giocate = Object.keys(weeks).map(Number).sort((a, b) => a - b)
            .filter(w => (weeks[w]?.matchups || []).some(m => P(m.team1?.score) > 0 || P(m.team2?.score) > 0));
        if (!giocate.length) continue;
        prima = Object.fromEntries(Object.entries(S.rec).map(([k, v]) => [k, { ...v }]));
        for (const w of giocate) {
            eventi.push(...applica(S, anno, w, weeks[w].matchups));
            ultima = { season: anno, week: w };
        }
    }
    return { stato: S, prima, ultima, eventi };
}

/**
 * Il record in vigore e' caduto in questa stagione? Ritorna quello di prima,
 * se no null. Serve alla targhetta NEW.
 */
export function recordPrima(reg, ambito, key) {
    const ora = reg?.stato.rec[ambito][key], allora = reg?.prima?.[ambito][key];
    if (!ora || !allora || ora.id === allora.id || ora.season !== reg.ultima.season) return null;
    return allora;
}

/* Le somme di altre voci: se c'e' gia' la voce vera, la stessa notizia due
   volte non si da' (19 TD di corsa sono anche 19 TD corsa + ricezione). */
const DERIVATE = {
    scrim: ['rushYds', 'recYds'], td: ['rushTd', 'recTd'],
    totYds: ['passYds', 'rushYds', 'recYds', 'scrim'], totTd: ['passTd', 'rushTd', 'recTd', 'td'],
};
const PESO = { career: 0, season: 1, game: 2, team: 3 };
const BRUTTI = new Set(['passInt', 'low', 'lossStreak', 'fewestPts', 'minMargin']);

/** Le notizie da mostrare: senza doppioni, le piu' grosse in testa. */
export function notizie(eventi) {
    const ci = new Set(eventi.map(e => `${e.ambito}|${e.key}|${e.nuovo.id}`));
    const ordine = (e) => (BRUTTI.has(e.key) ? 1000 : 0) + PESO[e.ambito] * 100 + STAT_CATS.findIndex(c => c.key === e.key);
    // due record di squadra uguali nella stessa giornata: vale l'ultimo
    const ultimi = new Map();
    for (const e of eventi) {
        const k = `${e.ambito}|${e.key}`, gia = ultimi.get(k);
        ultimi.set(k, gia ? { ...e, vecchio: gia.vecchio } : e);
    }
    return [...ultimi.values()]
        .filter(e => !(DERIVATE[e.key] || []).some(k => ci.has(`${e.ambito}|${k}|${e.nuovo.id}`)))
        .sort((a, b) => ordine(a) - ordine(b));
}

/** Le notizie dell'ultima giornata chiusa (o di `quando`). */
export const notizieDi = (reg, quando = reg?.ultima) =>
    (quando ? notizie(reg.eventi.filter(e => e.season === quando.season && e.week === quando.week)) : []);

/** L'ultima giornata in cui un record e' caduto: per i banchi di prova. */
export const ultimeNotizie = (reg) => (reg?.eventi.length ? notizieDi(reg, reg.eventi.at(-1)) : []);

/**
 * I record che stanno cadendo ADESSO. [] se l'archivio non arriva esattamente
 * alla giornata prima: mancando una settimana i totali sarebbero sbagliati.
 */
export function notizieVive(reg, season, week, matchups) {
    const u = reg?.ultima;
    if (!u) return [];
    const attaccata = u.season === season ? u.week === week - 1 : (week === 1 && u.season === season - 1);
    if (!attaccata) return [];
    return notizie(applica(structuredClone(reg.stato), season, week, matchups, true));
}

/* ─── Le parole ─────────────────────────────────────────────────────── */

const DOVE = { game: 'in a game', season: 'in a season', career: 'in a career' };
const SQUADRA = {
    high: 'Highest score', low: 'Lowest score', maxMargin: 'Largest margin', minMargin: 'Smallest margin',
    winStreak: 'Longest win streak', lossStreak: 'Longest losing streak',
    mostPts: 'Most points in a season', fewestPts: 'Fewest points in a season',
};

/** "Most rushing touchdowns in a season". */
export const titoloRecord = (e) => (e.ambito === 'team' ? SQUADRA[e.key]
    : `Most ${STAT_CATS.find(c => c.key === e.key).parole} ${DOVE[e.ambito]}`);

export const valoreRecord = (r) => r.value.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Di chi e' e di quando: "Jonathan Taylor, 2021". */
export function chiRecord(e, r, { squadra = false } = {}) {
    if (e.ambito === 'team') {
        const quando = r.week ? `W${r.week} ${r.season}` : r.season;
        return r.contro ? `${r.team} def. ${r.contro}, ${quando}` : `${r.team}, ${quando}`;
    }
    const nome = squadra ? `${r.player} — ${r.team}` : r.player;
    return e.ambito === 'game' ? `${nome}, W${r.week} ${r.season}` : e.ambito === 'season' ? `${nome}, ${r.season}` : nome;
}

/** Le chiavi delle squadre di lega dentro la notizia. */
export const squadreRecord = (e) => [e.nuovo.team, e.nuovo.contro].filter(Boolean).map(t => TEAM_KEYS[t]);

/* ─── La lettura ────────────────────────────────────────────────────── */

let memo = null, memoQuando = 0;
const DURATA = 30 * 60 * 1000;

/**
 * Il registro della lega, uno per tutto il sito. `leggero`: le stagioni chiuse
 * dai file del repo (40 KB l'una, compressi) invece che da Firebase, per le
 * pagine che non le hanno gia' in memoria: il Live non deve scaricare l'archivio
 * dal websocket. `fresco`: butta quello in memoria.
 */
export function registroLega({ leggero = false, fresco = false } = {}) {
    if (memo && !fresco && Date.now() - memoQuando < DURATA) return memo;
    const leggi = async (anno) => {
        if (leggero && String(anno) !== String(CURRENT_SEASON)) {
            const r = await fetch(`data/fantasy/fantasy_data_${anno}.json`).catch(() => null);
            if (r?.ok) return r.json();
        }
        return fetchFantasyData(anno);
    };
    memoQuando = Date.now();
    memo = Promise.all(SEASONS.map(leggi)).then(dati => {
        // una stagione mancante cambierebbe i record: meglio nessuna notizia
        const attese = SEASONS.filter(y => Number(y) < Number(CURRENT_SEASON));
        if (attese.some(y => !dati[SEASONS.indexOf(y)]?.weeks)) throw new Error('archivio incompleto');
        return componiRegistro(Object.fromEntries(SEASONS.map((y, i) => [y, dati[i]])));
    });
    memo.catch(() => { memo = null; });
    return memo;
}
