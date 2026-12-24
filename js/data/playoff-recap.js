/**
 * Cosa raccontano i recap di semifinale e Super Bowl. Conti puri: niente DOM,
 * niente rete. La scena sta in `sections/playoff-recap.js`; quando aprirla lo
 * decide `sections/week-result.js`, come per ogni altra giornata.
 */

import { getSeasonConfig, getSuperBowlMatchup, processPlayoffStandings, displayName } from '../data.js?v=601';
import { TEAM_KEYS } from './team-config.js?v=539';

const P = (v) => Number.parseFloat(v) || 0;
const chiave = (t) => TEAM_KEYS[displayName(t?.name)] || null;
const tondo = (n) => +n.toFixed(2);

/** I nove posti nell'ordine in cui si raccontano. */
const POSTI = ['QB', 'RB', 'WR', 'TE', 'W/R', 'K', 'DEF'];
const etichetta = (p) => (p === 'W/R' ? 'FLEX' : p);

/** 'semi', 'finale' o null per una giornata qualunque. */
export function turnoPlayoff(year, week) {
    const c = getSeasonConfig(year);
    return week === c.superBowlWeek ? 'finale' : week === c.playoffWeek ? 'semi' : null;
}

const partite = (data, week) => (data?.weeks?.[String(week)]?.matchups || [])
    .filter(m => m.team1 && m.team2 && (P(m.team1.score) > 0 || P(m.team2.score) > 0));

/** La partita vera in tre voci al massimo, le piu' pesanti per il ruolo. */
function riga(s, pos) {
    const v = [], n = (k) => P(s[k]);
    const metti = (x, et, sempre) => { if (x || sempre) v.push(`${x} ${et}`); };
    if (pos === 'K') {
        // dal 2026 c'e' il totale; prima solo le fasce
        const fg = s.fg_made != null ? n('fg_made') : ['fg_0_19', 'fg_20_29', 'fg_30_39', 'fg_0_39', 'fg_40_49', 'fg_50_plus'].reduce((a, k) => a + n(k), 0);
        metti(fg, 'FG', true); metti(n('fg_50_plus'), 'from 50+'); metti(n('pat_made'), 'XP', true);
    } else if (pos === 'DEF') {
        // dal 2026 `def_td` comprende i ritorni e `def_ret_td` ne e' una parte
        const td = s.yds_allowed != null ? n('def_td') : n('def_td') + n('def_ret_td');
        metti(td, 'TD'); metti(n('def_int') + n('fum_rec'), n('def_int') + n('fum_rec') === 1 ? 'takeaway' : 'takeaways');
        metti(n('sack'), n('sack') === 1 ? 'sack' : 'sacks');
        v.splice(2); metti(n('pts_allowed'), 'allowed', true);
    } else {
        const aria = n('rec_yds'), terra = n('rush_yds'), td = n('rush_td') + n('rec_td') + n('ret_td') + n('fum_td');
        if (pos === 'QB') { metti(n('pass_yds'), 'yds', true); metti(n('pass_td'), 'TD'); metti(n('pass_int'), 'INT'); if (terra >= 10) metti(terra, 'rush yds'); metti(td, 'rush TD'); }
        else {
            const voci = [[terra, 'rush'], [aria, 'rec']];
            if (Math.abs(aria) > Math.abs(terra)) voci.reverse();
            for (const [i, [y, et]] of voci.entries()) if (i ? y > 0 : y) v.push(`${y} ${et} yds`);
            metti(td, 'TD');
        }
        if (!v.some(x => P(x))) return '';
    }
    return v.slice(0, 3).join(' · ');
}

export const giocatore = (p) => {
    if (!p) return p;
    const pos = String(p.position_in_team || p.position || '').toUpperCase();
    const contro = /^@?[A-Z]{2,3}$/.test(p.opponent || '') ? (p.opponent[0] === '@' ? `at ${p.opponent.slice(1)}` : `vs ${p.opponent}`) : '';
    return { name: p.name, pos, nfl: p.nfl_team || '', pts: P(p.fantasy_points), contro, riga: riga(p.stats || {}, pos) };
};

/**
 * Le coppie nell'ordine che tiene aperta la sfida piu' a lungo (chiesto
 * dall'utente): vantaggio piccolo, soprattutto verso la fine, e sorpassi. Il
 * vantaggio dipende solo da quali coppie sono uscite, quindi l'ordine migliore si
 * trova esatto costruendo tutti i gruppi (512 con nove posti).
 */
function suspense(coppie) {
    const N = coppie.length, tutte = (1 << N) - 1;
    const scarto = coppie.map(c => (c.a?.pts || 0) - (c.b?.pts || 0));
    const v = new Array(tutte + 1).fill(0), costo = new Array(tutte + 1).fill(Infinity), ultima = [];
    costo[0] = 0;
    for (let g = 1; g <= tutte; g++) {
        let k = 0;
        for (let i = 0; i < N; i++) if (g & (1 << i)) k++;
        const primo = 31 - Math.clz32(g & -g);
        v[g] = v[g ^ (1 << primo)] + scarto[primo];
        for (let i = 0; i < N; i++) {
            if (!(g & (1 << i))) continue;
            const p = g ^ (1 << i), sorpasso = v[p] * v[g] < 0 ? 8 : 0;
            const c = costo[p] + k * (Math.abs(v[g]) - sorpasso);
            if (c < costo[g]) { costo[g] = c; ultima[g] = i; }
        }
    }
    const ordine = [];
    for (let g = tutte; g; g ^= 1 << ultima[g]) ordine.unshift(coppie[ultima[g]]);
    return ordine;
}

/**
 * Una sfida posto per posto: a ogni passo i due titolari e i due totali. L'ultimo
 * passo porta sul punteggio UFFICIALE, che comanda (nella week 17 del 2022
 * l'archivio dei giocatori e' incompleto e la somma resta sotto).
 */
function duello(ta, tb) {
    const perPosto = (t) => {
        const m = new Map(POSTI.map(p => [p, []]));
        for (const p of t.starters || []) if (p?.name) (m.get(String(p.position || '').toUpperCase()) || m.get('W/R')).push(giocatore(p));
        return m;
    };
    const A = perPosto(ta), B = perPosto(tb), coppie = [];
    for (const p of POSTI) {
        for (let i = 0; i < Math.max(A.get(p).length, B.get(p).length); i++) {
            const pa = A.get(p)[i] || null, pb = B.get(p)[i] || null;
            coppie.push({ posto: etichetta(p), a: pa, b: pb });
        }
    }
    let a = 0, b = 0;
    const passi = suspense(coppie).map(c => {
        a += c.a?.pts || 0; b += c.b?.pts || 0;
        return { ...c, totA: tondo(a), totB: tondo(b) };
    });
    const lato = (t) => ({ chiave: chiave(t), nome: displayName(t.name), punti: P(t.score) });
    const la = lato(ta), lb = lato(tb);
    if (passi.length) Object.assign(passi[passi.length - 1], { totA: la.punti, totB: lb.punti });
    return { a: la, b: lb, vinceA: la.punti >= lb.punti, scarto: tondo(Math.abs(la.punti - lb.punti)), passi, coppie };
}

/** La sfida con la squadra `k` a sinistra (se non c'e', nell'ordine dell'archivio). */
const sfida = (m, k) => (chiave(m.team2) === k ? duello(m.team2, m.team1) : duello(m.team1, m.team2));
const vincente = (m) => (P(m.team1.score) >= P(m.team2.score) ? m.team1 : m.team2);
const perdente = (m) => (P(m.team1.score) >= P(m.team2.score) ? m.team2 : m.team1);

/** La stagione di una squadra fino a `fino`: ogni giornata, record, posto, miglior titolare. */
function stagione(data, year, fino, k) {
    const { regularSeasonWeeks: reg } = getSeasonConfig(year);
    const giornate = [], conto = {}, punti = new Map();
    for (let w = 1; w <= fino; w++) {
        for (const m of partite(data, w)) {
            for (const [t, o] of [[m.team1, m.team2], [m.team2, m.team1]]) {
                const kt = chiave(t), mio = P(t.score), suo = P(o.score);
                const c = conto[kt] ||= { v: 0, p: 0, n: 0, pf: 0 };
                if (w <= reg) { c.pf += mio; if (mio > suo) c.v++; else if (mio < suo) c.p++; else c.n++; }
                if (kt !== k) continue;
                giornate.push({ week: w, punti: mio, vinta: mio > suo, turno: turnoPlayoff(year, w), contro: chiave(o) });
                for (const s of t.starters || []) {
                    if (!s?.name) continue;
                    const g = punti.get(s.name) || { ...giocatore(s), pts: 0 };
                    g.pts += P(s.fantasy_points); g.nfl = s.nfl_team || g.nfl;
                    punti.set(s.name, g);
                }
            }
        }
    }
    const c = conto[k] || { v: 0, p: 0, n: 0, pf: 0 };
    const ordine = Object.entries(conto).sort(([, x], [, y]) => (y.v - x.v) || (y.pf - x.pf)).map(([n]) => n);
    const giocate = c.v + c.p + c.n;
    return {
        giornate, record: `${c.v}–${c.p}${c.n ? `–${c.n}` : ''}`, posto: ordine.indexOf(k) + 1,
        media: giocate ? c.pf / giocate : 0,
        migliore: [...punti.values()].sort((x, y) => y.pts - x.pts)[0] || null,
    };
}

/** La semifinale di `k`: null se non l'ha giocata. */
export function raccontoSemifinale(data, year, k) {
    const { playoffWeek: week } = getSeasonConfig(year);
    const tutte = partite(data, week);
    const mia = tutte.find(m => [chiave(m.team1), chiave(m.team2)].includes(k));
    if (!mia) return null;
    const altra = tutte.find(m => m !== mia);
    const vinta = chiave(vincente(mia)) === k;
    const poi = altra ? chiave(vinta ? vincente(altra) : perdente(altra)) : null;     // con chi si gioca fra una settimana
    return {
        turno: 'semi', year: +year, week, io: k, vinta, sfida: sfida(mia, k), poi,
        stagione: stagione(data, year, week, k), stagionePoi: poi && stagione(data, year, week, poi),
    };
}

/** La finale, uguale per tutti e quattro; `io` serve solo al piazzamento. */
export function raccontoFinale(data, year, k) {
    const { superBowlWeek: week } = getSeasonConfig(year);
    const m = getSuperBowlMatchup(data, year);
    if (!m?.team1 || !m?.team2 || !(P(m.team1.score) > 0 || P(m.team2.score) > 0)) return null;
    const campione = chiave(vincente(m)), battuta = chiave(perdente(m));
    const altra = partite(data, week).find(x => x !== m);
    // lo stesso MVP della finale che racconta History: il miglior titolare delle due
    const mvp = [m.team1, m.team2].flatMap(t => (t.starters || []).filter(p => p?.name).map(p => ({ ...giocatore(p), chiave: chiave(t) })))
        .sort((x, y) => y.pts - x.pts)[0] || null;
    const classifica = processPlayoffStandings(data, year).map(t => TEAM_KEYS[displayName(t.name)]);
    return {
        turno: 'finale', year: +year, week, io: k, campione, battuta, mvp, classifica,
        sfida: sfida(m, k), terzoPosto: altra ? sfida(altra, k) : null,
        posto: classifica.indexOf(k) + 1 || null, stagione: stagione(data, year, week, campione),
    };
}

/** Gli anni vinti da `k` nelle stagioni passate (`stagioni`: Map anno → dati). */
export function titoliDi(stagioni, k) {
    return [...stagioni].filter(([y, d]) => {
        const m = getSuperBowlMatchup(d, y);
        return m?.team1 && m?.team2 && P(m.team1.score) + P(m.team2.score) > 0 && chiave(vincente(m)) === k;
    }).map(([y]) => +y).sort((a, b) => a - b);
}
