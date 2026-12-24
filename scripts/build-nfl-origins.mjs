/**
 * Genera data/nfl/origins/{Y}.json — com'e' fatta la rosa di ogni squadra NFL, per la vista
 * Overview di Transactions (js/ui/mosse-origini.js). Fonte nflverse: rose settimanali di
 * quest'anno e dell'anno prima, draft, snap, scambi. Per squadra:
 *   base  quanti erano in rosa (practice squad compresa) all'ultima giornata dell'anno prima
 *   p     chi e' stato fra i 53 o in lista di riserva: [nome, ruolo, origine, settimana 1, ultima, snap, squadra dell'anno prima]
 *         origine: ret dall'anno prima, dra draft, udfa rookie non scelto, tra scambio,
 *         fa arrivato prima della settimana 1, sea arrivato a stagione iniziata
 *   via   scelti al draft e mai stati in rosa
 *   sc    scambi: { d data, con squadra, got [...], gave [...] }; nflverse li pubblica con mesi di
 *         ritardo, i piu' recenti li aggiunge il sito dal registro ESPN
 * `ru`: i rookie non scelti di tutta la lega, per riconoscerli nelle frasi ESPN.
 *
 * Uso:  node scripts/build-nfl-origins.mjs [anni…]
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, canonAbbr, loadCsv } from './lib/nflverse.mjs';

const OUT = path.join(ROOT, 'data', 'nfl', 'origins');
const inCorso = ((d = new Date()) => (d.getMonth() + 1 >= 3 ? d.getFullYear() : d.getFullYear() - 1))();
const anni = process.argv.slice(2).filter(a => /^\d{4}$/.test(a)).map(Number);
const norm = (n) => (n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const ROSA = new Set(['ACT', 'INA', 'RES', 'EXE']), reg = (r) => (r.game_type || r.season_type) === 'REG';
const ORD = (n) => `${n}${['th', 'st', 'nd', 'rd'][n > 3 ? 0 : n]}`;

async function stagione(year) {
    const ttl = (y) => ({ ttlHours: y === inCorso ? 6 : 24 * 30 });
    const [ora, prima, snap, scelte, scambi, tutti] = await Promise.all([
        loadCsv('weekly_rosters', [`roster_weekly_${year}.csv`], ttl(year)), loadCsv('weekly_rosters', [`roster_weekly_${year - 1}.csv`], ttl(year - 1)),
        loadCsv('snap_counts', [`snap_counts_${year}.csv`], ttl(year)), loadCsv('draft_picks', ['draft_picks.csv'], { ttlHours: 24 }), loadCsv('trades', ['trades.csv'], { ttlHours: 6 }), loadCsv('players', ['players.csv'], { ttlHours: 24 }),
    ]);
    if (!ora || !prima) return console.log(`  ${year}: mancano le rose, salto.`);
    const T = {}, sq = (a) => (T[a] ??= { P: new Map(), w1: new Set(), snap: new Map() });
    for (const r of ora.filter(reg)) {
        const t = sq(canonAbbr(r.team)), w = +r.week; t.ultima = Math.max(t.ultima || 0, w);
        if (w === 1 && (ROSA.has(r.status) || r.status === 'DEV')) t.w1.add(r.gsis_id);
        if (!ROSA.has(r.status)) continue;
        const p = t.P.get(r.gsis_id) || t.P.set(r.gsis_id, { r, w: new Set() }).get(r.gsis_id); p.w.add(w); p.r = r;
    }
    const vecchia = Math.max(...prima.filter(reg).map(r => +r.week)), base = {}, dove = new Map();
    for (const r of prima) if (reg(r) && (ROSA.has(r.status) || r.status === 'DEV')) dove.set(r.gsis_id, canonAbbr(r.team));
    for (const r of prima) if (reg(r) && +r.week === vecchia && (ROSA.has(r.status) || r.status === 'DEV')) (base[canonAbbr(r.team)] ??= new Set()).add(r.gsis_id);
    for (const s of (snap || []).filter(reg)) { const m = sq(canonAbbr(s.team)).snap, n = (+s.offense_snaps || 0) + (+s.defense_snaps || 0); for (const k of [s.pfr_player_id, norm(s.player)]) if (k) m.set(k, (m.get(k) || 0) + n); }

    // scambi: una riga del CSV per ogni cosa che cambia mano
    const ruolo = new Map((tutti || []).filter(p => p.pfr_id).map(p => [p.pfr_id, p.position])), per = {}; for (const t of scambi || []) if (+t.season === year && (t.pfr_name || t.pick_round)) (per[t.trade_id] ??= []).push(t);
    // accanto a una scelta il nome e' di chi e' stato preso POI con quella scelta, non di uno scambiato
    const cosa = (t) => (!t.pick_round ? { n: t.pfr_name, p: ruolo.get(t.pfr_id) || '' } : `${t.conditional === '1' ? 'Conditional ' : ''}${t.pick_season} ${ORD(+t.pick_round)}-round pick${t.pfr_name ? `, later used on ${t.pfr_name}` : ''}`);
    const sc = {}; for (const l of Object.values(per)) for (const a of new Set(l.flatMap(t => [canonAbbr(t.gave), canonAbbr(t.received)]))) {
        const got = l.filter(t => canonAbbr(t.received) === a), gave = l.filter(t => canonAbbr(t.gave) === a);
        (sc[a] ??= []).push({ d: l[0].trade_date, con: [...new Set([...got.map(t => canonAbbr(t.gave)), ...gave.map(t => canonAbbr(t.received))])], got: got.map(cosa), gave: gave.map(cosa), ids: got.filter(t => !t.pick_round).map(t => t.pfr_id).filter(Boolean) });
    }
    const teams = {};
    for (const [a, t] of Object.entries(T).sort()) {
        const presi = new Set((sc[a] || []).flatMap(s => [...s.ids, ...s.got.filter(x => x.n).map(x => norm(x.n))])), visti = new Set();
        const p = [...t.P].map(([id, { r, w }]) => {
            const n = norm(r.full_name), scelto = r.draft_number && canonAbbr(r.draft_club) === a && +(r.rookie_year || r.entry_year) === year; visti.add(n);
            const o = base[a]?.has(id) ? 'ret' : scelto ? 'dra' : presi.has(r.pfr_id) || presi.has(n) ? 'tra' : !r.draft_number && +(r.rookie_year || r.entry_year) === year && t.w1.has(id) ? 'udfa' : t.w1.has(id) ? 'fa' : 'sea';
            return [r.full_name, r.position, o, w.has(1) ? 1 : 0, w.has(t.ultima) ? 1 : 0, t.snap.get(r.pfr_id) ?? t.snap.get(n) ?? 0, ...(o !== 'ret' && dove.has(id) ? [dove.get(id)] : [])];
        });
        const via = (scelte || []).filter(s => +s.season === year && canonAbbr(s.team) === a && !visti.has(norm(s.pfr_player_name)) && !t.P.has(s.gsis_id)).map(s => [s.pfr_player_name, s.position]);
        teams[a] = { base: base[a]?.size || 0, w: t.ultima, p: p.sort((x, y) => y[5] - x[5]), via, sc: (sc[a] || []).map(({ ids, ...s }) => s).sort((x, y) => (x.d < y.d ? 1 : -1)) };
    }
    const ru = (tutti || []).filter(p => +p.rookie_season === year && !p.draft_round).map(p => norm(p.display_name));
    await mkdir(OUT, { recursive: true });
    const s = JSON.stringify({ season: year, generatedAt: new Date().toISOString(), teams, ru }); await writeFile(path.join(OUT, `${year}.json`), s);
    console.log(`  ${year}: ${Object.keys(teams).length} squadre, ${Math.round(s.length / 1024)} KB`);
}

for (const y of (anni.length ? anni : [inCorso])) { console.log(`Stagione ${y}…`); await stagione(y); }
