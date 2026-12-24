/**
 * Genera data/nfl/availability/{Y}_{SQUADRA}.json — chi c'era e chi no, settimana per
 * settimana, per la timeline della linguetta Injuries (js/ui/linea-infortuni.js):
 *   - i singoli giorni di allenamento (DNP / LP / FP) e lo stato per la partita, dalla
 *     tabella ufficiale dei siti delle squadre: SOLO stagione in corso (gli indirizzi non
 *     hanno l'anno). Una pagina per partita: contiene le tabelle di tutt'e due;
 *   - snap giocati, lista di riserva e referto settimanale da nflverse, dal 2019. Per le
 *     stagioni passate l'allenamento e' uno solo a settimana (`t`), l'ultimo.
 *
 * Incrementale: le settimane finite gia' lette dai siti non si richiedono piu'; si rifanno
 * solo le ultime due. `--tutto` rilegge da capo.
 *
 * Uso:  node scripts/build-nfl-availability.mjs [anni…] [--tutto]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, canonAbbr, loadCsv, num } from './lib/nflverse.mjs';

const OUT = path.join(ROOT, 'data', 'nfl', 'availability');
const inCorso = ((d = new Date()) => (d.getMonth() + 1 >= 3 ? d.getFullYear() : d.getFullYear() - 1))();
const tutto = process.argv.includes('--tutto');
const anni = process.argv.slice(2).filter(a => /^\d{4}$/.test(a)).map(Number);

const SITI = { ARI: 'azcardinals', ATL: 'atlantafalcons', BAL: 'baltimoreravens', BUF: 'buffalobills', CAR: 'panthers', CHI: 'chicagobears', CIN: 'bengals', CLE: 'clevelandbrowns', DAL: 'dallascowboys', DEN: 'denverbroncos', DET: 'detroitlions', GB: 'packers', HOU: 'houstontexans', IND: 'colts', JAX: 'jaguars', KC: 'chiefs', LAC: 'chargers', LAR: 'therams', LV: 'raiders', MIA: 'miamidolphins', MIN: 'vikings', NE: 'patriots', NO: 'neworleanssaints', NYG: 'giants', NYJ: 'newyorkjets', PHI: 'philadelphiaeagles', PIT: 'steelers', SEA: 'seahawks', SF: '49ers', TB: 'buccaneers', TEN: 'tennesseetitans', WAS: 'commanders' };
const norm = (n) => (n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const testo = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#x2019;|&#8217;|’|&#x27;|&#39;|&rsquo;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// il codice nflverse dice quale lista; R48 e R49 sono "puo' tornare ad allenarsi"
const LISTA = { R01: 'IR', R48: 'IR', R04: 'PUP', R49: 'PUP', R05: 'NFI', R40: 'SUSP' };
const PRATICA = (s) => (/did not/i.test(s) ? 'DNP' : /limited/i.test(s) ? 'LP' : /full/i.test(s) ? 'FP' : null);

/** I siti delle squadre scrivono a mano ("Anklw", "Goin"): si riporta alla parola nflverse piu' vicina. */
const distanza = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] !== b[j - 1])); r = n; } return r[b.length]; };
function correggi(i, parole) {
    return [...new Set(i.split(/[/,]/).map(x => x.trim()).filter(Boolean).map(x => {
        if (/\bNIR\b|non?t? injury|\brest\b|personal/i.test(x)) return 'Not injury related';
        if (/^(full|limited|dnp|lp|fp)$/i.test(x)) return '';
        x = x.replace(/^rt\.? /i, 'Right ').replace(/^lt\.? /i, 'Left ').replace(/^(right|left) (.)/i, (_, l, c) => `${l} ${c.toLowerCase()}`); x = x[0].toUpperCase() + x.slice(1);
        if (parole.has(x.toLowerCase()) || x.length < 4) return x;
        const v = [...parole].filter(p => Math.abs(p.length - x.length) < 2 && distanza(p, x.toLowerCase()) <= (x.length > 6 ? 2 : 1));
        return v.length === 1 ? v[0][0].toUpperCase() + v[0].slice(1) : x;
    }).filter(Boolean))].join(' / ');
}

/** Le tabelle di una pagina: [{ nome, giorni: ['Wed','Thu','Fri'], righe }]. */
function leggi(html) {
    return [...html.matchAll(/injury-report__club-name">([^<]*)<[\s\S]*?<table([\s\S]*?)<\/table>/g)].map(([, nome, t]) => {
        const teste = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(x => testo(x[1]));
        const righe = [...t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => testo(x[1]))).filter(r => r.length === teste.length);
        return { nome: testo(nome), giorni: teste.slice(3, -1), righe: righe.map(r => ({ n: r[0].replace(/,\s*[A-Z/]{1,5}\W*$/, ''), p: r[1], i: r[2], d: r.slice(3, -1).map(x => (/^(DNP|LP|FP)$/.test(x) ? x : '')), g: /^\(?-?\)?$/.test(r.at(-1)) ? '' : r.at(-1).toUpperCase() })) };
    });
}

async function pagina(abbr, week) {
    for (let i = 0; i < 2; i++) {
        try {
            const r = await fetch(`https://www.${SITI[abbr]}.com/team/injury-report/week/REG-${week}`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; topina-league-build/1.0)' }, signal: AbortSignal.timeout(20000) });
            if (r.ok) return leggi(await r.text());
        } catch { /* riprova una volta */ }
    }
    return [];
}

/** Map "SQUADRA week" → { giorni, righe } dai siti, solo per le settimane chieste. */
async function daiSiti(partite, nomi) {
    const out = new Map(), coda = [...partite];
    await Promise.all(Array.from({ length: 8 }, async () => {
        for (let g; (g = coda.shift());) {
            const prendi = (tt) => { for (const t of tt) for (const a of [g.casa, g.fuori]) if (t.righe.length && nomi[a] === t.nome) out.set(`${a} ${g.week}`, t); };
            prendi(await pagina(g.casa, g.week));
            if (!out.has(`${g.casa} ${g.week}`) || !out.has(`${g.fuori} ${g.week}`)) prendi(await pagina(g.fuori, g.week));
        }
    }));
    return out;
}

async function stagione(year) {
    const fresco = { ttlHours: year === inCorso ? 6 : 24 * 30 };
    const [cal, rose, snap, referto] = await Promise.all([
        loadCsv('schedules', ['games.csv'], { ttlHours: 6 }), loadCsv('weekly_rosters', [`roster_weekly_${year}.csv`], fresco),
        loadCsv('snap_counts', [`snap_counts_${year}.csv`], fresco), loadCsv('injuries', [`injuries_${year}.csv`], fresco),
    ]);
    if (!cal || !rose) return console.log(`  ${year}: mancano calendario o rose, salto.`);
    const oggi = new Date().toISOString().slice(0, 10), reg = (r) => (r.game_type || r.season_type) === 'REG';
    const partite = cal.filter(g => +g.season === year && g.game_type === 'REG').map(g => ({ week: +g.week, data: g.gameday, casa: canonAbbr(g.home_team), fuori: canonAbbr(g.away_team), pc: num(g.home_score), pf: num(g.away_score) }));
    const squadre = [...new Set(partite.flatMap(g => [g.casa, g.fuori]))].sort(), T = {};
    for (const a of squadre) {
        const games = {};
        for (const g of partite.filter(x => x.casa === a || x.fuori === a)) {
            const [io, lui] = g.casa === a ? [g.pc, g.pf] : [g.pf, g.pc];
            games[g.week] = { o: g.casa === a ? g.fuori : g.casa, h: g.casa === a ? 1 : 0, d: g.data, ...(io != null && lui != null ? { r: `${io > lui ? 'W' : io < lui ? 'L' : 'T'} ${io}-${lui}` } : {}) };
        }
        T[a] = { games, P: new Map() };
    }
    // Stesso giocatore, nome diverso ("Greg" / "Gregory Rousseau"): cognome e iniziale, se in rosa ce n'e' uno solo;
    // se no cognome e reparto. Le rose si leggono per prime, quindi la chiave buona e' la loro.
    const REP = { OL: 'OL', T: 'OL', G: 'OL', C: 'OL', OT: 'OL', DL: 'DL', DE: 'DL', DT: 'DL', NT: 'DL', LB: 'LB', OLB: 'LB', ILB: 'LB', MLB: 'LB', DB: 'DB', CB: 'DB', S: 'DB', FS: 'DB', SS: 'DB', SAF: 'DB', FB: 'RB' };
    const pezzi = (n) => { const v = n.replace(/ (jr|sr|ii|iii|iv|v)\.?$/i, '').split(' '); return [norm(v[0])[0], norm(v.slice(1).join(' '))]; }, rep = (p) => REP[p] || p, visti = new Map();
    const alias = (a, n, p) => {
        const id = `${a} ${n} ${p}`; if (visti.has(id)) return visti.get(id);
        const [i, c] = pezzi(n), v = [...T[a].P].filter(([, x]) => x.rosa && pezzi(x.n)[1] === c), vi = v.filter(([, x]) => pezzi(x.n)[0] === i);
        const s = vi.length === 1 ? vi : v.filter(([, x]) => rep(x.p) === rep((p || '').split('/')[0]));
        const k = c && s.length === 1 ? s[0][0] : null; visti.set(id, k); return k;
    };
    const voce = (a, n, p, w) => { const P = T[a]?.P; if (!P) return {}; const k = P.has(norm(n)) ? norm(n) : (alias(a, n, p) || norm(n)); if (!P.has(k)) P.set(k, { n, p, w: {} }); return (P.get(k).w[w] ??= {}); };

    for (const r of rose.filter(reg)) {
        const a = canonAbbr(r.team), v = voce(a, r.full_name, r.position, +r.week);
        if (r.status === 'RES') v.r = LISTA[r.status_description_abbr] || 'RES';
        else if (r.status === 'INA') v.r = 'INA';
        else if (r.status === 'DEV') v.r = 'PS';
        const p = T[a]?.P.get(norm(r.full_name)); if (p) { p.rosa = 1; if (r.espn_id) p.e = r.espn_id; }
    }
    visti.clear();
    for (const s of (snap || []).filter(reg)) { const q = Math.max(+s.offense_pct || 0, +s.defense_pct || 0, +s.st_pct || 0); if (q > 0) voce(canonAbbr(s.team), s.player, s.position, +s.week).s = Math.max(1, Math.round(q * 100)); }
    for (const r of (referto || []).filter(reg)) {
        const v = voce(canonAbbr(r.team), r.full_name, r.position, +r.week);
        v.i = r.report_primary_injury || r.practice_primary_injury || ''; if (r.report_status) v.g = r.report_status.toUpperCase(); const t = PRATICA(r.practice_status || ''); if (t) v.t = t;
    }

    // parole viste almeno 5 volte: i refusi restano fuori
    const conta = {}; for (const r of referto || []) for (const x of [r.report_primary_injury, r.practice_primary_injury]) if (x) { const k = x.toLowerCase(); conta[k] = (conta[k] || 0) + 1; }
    const parole = new Set(Object.keys(conta).filter(k => conta[k] >= 5));
    if (year === inCorso) {
        const nomi = {}; for (const r of await (await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams?limit=40')).json().then(d => d.sports[0].leagues[0].teams)) nomi[canonAbbr(r.team.abbreviation)] = r.team.displayName;
        const vecchi = {};
        if (!tutto) await Promise.all(squadre.map(async a => { try { vecchi[a] = JSON.parse(await readFile(path.join(OUT, `${year}_${a}.json`), 'utf8')); } catch { /* prima volta */ } }));
        const corrente = Math.max(1, ...partite.filter(g => g.data <= new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10)).map(g => g.week));
        const fatta = (a, w) => w < corrente - 1 && vecchi[a]?.games?.[w]?.dl;
        const siti = await daiSiti(partite.filter(g => g.week <= corrente && !(fatta(g.casa, g.week) && fatta(g.fuori, g.week))), nomi);
        let presi = 0;
        for (const a of squadre) for (const w of Object.keys(T[a].games)) {
            const t = siti.get(`${a} ${w}`), gia = vecchi[a]?.games?.[w]?.dl;
            if (t) { T[a].games[w].dl = t.giorni; presi++; for (const r of t.righe) { const v = voce(a, r.n, r.p, +w); v.d = r.d; v.i = correggi(r.i, parole) || v.i; if (r.g) v.g = r.g; delete v.t; } }
            else if (gia) { T[a].games[w].dl = gia; presi++; for (const p of vecchi[a].players) if (p.w[w]?.d) { const v = voce(a, p.n, p.p, +w), o = p.w[w]; v.d = o.d; v.i = o.i; if (o.g) v.g = o.g; delete v.t; } }
        }
        console.log(`  giorni di allenamento: ${presi} tabelle su ${partite.filter(g => g.week <= corrente).length * 2} (${siti.size} lette ora)`);
    }

    // dove c'e' la tabella dei giorni, chi non c'e' (di solito il riposo di un veterano) non ha allenamenti da mostrare
    for (const a of squadre) for (const p of T[a].P.values()) for (const w of Object.keys(p.w)) if (T[a].games[w]?.dl) delete p.w[w].t;
    // Restano solo quelli con un problema fisico: a referto, o in una lista di riserva per infortunio.
    const fisico = (v) => (v.i && !/^not injury related[^/]*$/i.test(v.i)) || ['IR', 'PUP', 'NFI'].includes(v.r) || /OUT|DOUBT|QUEST/.test(v.g || '');
    await mkdir(OUT, { recursive: true });
    let byte = 0;
    for (const a of squadre) {
        const players = [...T[a].P.values()].filter(p => Object.values(p.w).some(fisico));
        for (const p of players) delete p.rosa;
        for (const p of players) for (const w of Object.keys(p.w)) if (!T[a].games[w] && !p.w[w].r) delete p.w[w];
        const s = JSON.stringify({ season: year, team: a, generatedAt: new Date().toISOString(), games: T[a].games, players }); byte += s.length;
        await writeFile(path.join(OUT, `${year}_${a}.json`), s);
    }
    console.log(`  ${year}: ${squadre.length} squadre, ${Math.round(byte / 1024)} KB`);
}

for (const y of (anni.length ? anni : [inCorso])) { console.log(`Stagione ${y}…`); await stagione(y); }
