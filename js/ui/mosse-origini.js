/**
 * Transactions, vista Overview: com'e' fatta la rosa e quanto dura chi arriva. Tre pezzi:
 * i grappoli per provenienza (un cerchio per giocatore, grande quanto gioca), chi e' rimasto fra
 * arrivo, settimana 1 e oggi, il confronto delle 32 squadre sui free agent. Dati: data/nfl/origins/{Y}.json (scripts/build-nfl-origins.mjs) piu' il
 * registro ESPN per chi ha firmato senza mai entrare in rosa e per gli scambi recenti. CSS `.mo-*`.
 */
import { testa, nick, logoSvg } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { normNome, cose } from '../data/mosse-nfl.js?v=1';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { ttAttr } from './tooltip-ricco.js?v=3';

const cache = {};
export const getOrigini = (y) => (cache[y] ??= fetch(`data/nfl/origins/${y}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null));
const f1 = (n) => n.toFixed(1), somma = (l, f) => l.reduce((s, x) => s + f(x), 0), pct = (n) => (n > 0 && n < .5 ? '<1%' : `${Math.round(n)}%`);
const GRUPPI = [['ret', "Last year's roster"], ['fa', 'Free agents'], ['dra', 'Draft class'], ['udfa', 'Undrafted rookies'], ['tra', 'Trades'], ['sea', 'Added in season']];
const breve = (n) => n.replace(/ (Jr|Sr|II|III|IV|V)\.?$/, '').split(' ').slice(1).join(' ') || n;
export const simile = (a, b) => normNome(a) === normNome(b) || (a[0] === b[0] && normNome(breve(a)) === normNome(breve(b)));

/** Gli scambi di nflverse e quelli del registro ESPN che nflverse non ha ancora, dal piu' recente. */
export function unisciScambi(O, M, abbr) {
    const base = O?.teams[abbr]?.sc || [], nomi = (l) => l.filter(x => x.n).map(x => x.n);
    const nuovi = M.filter(m => m.scambio && !m.aggiunto).map(m => ({ d: m.data.slice(0, 10), con: m.con ? [m.con] : [], got: cose(m.testi[0]), gave: cose(m.testi[1]) }))
        .filter(s => !base.some(b => (!s.con.length || b.con.includes(s.con[0])) && ((s.con.length && Math.abs(Date.parse(b.d) - Date.parse(s.d)) < 25 * 864e5) || [...nomi(s.got), ...nomi(s.gave)].some(n => [...nomi(b.got), ...nomi(b.gave)].some(x => simile(x, n))))));
    // ESPN a volte non dice con chi: vale la squadra in cui giocava chi e' arrivato
    for (const s of nuovi) if (!s.con.length) { const p = O?.teams[abbr]?.p.find(q => q[6] && s.got.some(x => x.n && simile(x.n, q[0]))); if (p) s.con = [p[6]]; }
    return [...base, ...nuovi].sort((a, b) => (a.d < b.d ? 1 : -1));
}
/** Mette fra le mosse gli scambi che il registro ESPN ha saltato, cosi' tutte le viste contano le stesse cose. */
export function completaMosse(M, sc, year) {
    const da = `${year}-02-15`, detto = (l) => l.map(x => x.n || x).join(', ') || 'nothing on record';
    for (const s of sc) {
        if (s.d < da || !s.con.length || M.some(m => m.scambio && (m.con === s.con[0]) && Math.abs(Date.parse(m.data) - Date.parse(s.d)) < 25 * 864e5)) continue;
        const g = (l) => l.filter(x => x.n).map(x => ({ nome: x.n, pos: x.p || '' }));
        M.push({ k: 'rosa', verso: 0, etichetta: 'Trade', scambio: true, aggiunto: true, dentro: g(s.got), fuori: g(s.gave), chi: [], con: s.con[0], data: `${s.d}T12:00Z`, frase: `Acquired ${detto(s.got)} from the ${nick(s.con[0])} for ${detto(s.gave)}` });
    }
}

/** Per provenienza: chi ha giocato, chi c'e' ancora, chi non e' mai entrato in rosa. */
function gruppi(O, M, sc, abbr, year) {
    const t = O.teams[abbr], via = M.scambiLega?.[abbr], presi = [...sc.flatMap(s => s.got.filter(x => x.n).map(x => x.n)), ...t.p.map(p => p[0]).filter(n => via?.has(normNome(n)))], tot = somma(t.p, p => p[5]) || 1;
    const G = Object.fromEntries(GRUPPI.map(([k]) => [k, { p: [], mai: [] }]));
    for (const [n, pos, o, w1, ora, s, da] of t.p) G[(o === 'fa' || o === 'sea') && presi.some(x => simile(x, n)) ? 'tra' : o].p.push({ n, pos, w1, ora, da, q: s / tot * 100 });
    G.dra.mai = t.via.map(([n, pos]) => ({ n, pos }));
    const ru = new Set(O.ru), fuori = new Set(), noti = [...t.p.map(p => p[0]), ...t.via.map(v => v[0])];
    for (const m of M) if (m.k === 'rosa' && m.verso > 0 && !m.scambio && /^(Signed|Rookie|Claimed|From the)/.test(m.etichetta) && m.data < `${year}-09-06`) for (const c of m.chi) {
        const id = normNome(c.nome); if (fuori.has(id) || noti.some(n => simile(n, c.nome)) || presi.some(n => simile(n, c.nome))) continue;
        fuori.add(id); G[ru.has(id) || /^Rookie/.test(m.etichetta) ? 'udfa' : 'fa'].mai.push({ n: c.nome, pos: c.pos });
    }
    for (const n of presi) if (!t.p.some(p => simile(p[0], n))) G.tra.mai.push({ n });
    const persi = Math.max(0, t.base - G.ret.p.length); G.ret.mai = Array.from({ length: persi }, () => ({}));
    for (const k in G) { const g = G[k]; g.tot = g.p.length + g.mai.length; g.w1 = somma(g.p, p => p.w1); g.ora = somma(g.p, p => p.ora); g.q = somma(g.p, p => p.q); }
    return G;
}

/** Cerchi { r } stretti attorno al centro, i grandi prima. */
function stringi(C) {
    const fatti = []; let R = 0;
    for (const c of [...C].sort((a, b) => b.r - a.r)) {
        let ok = !fatti.length; c.x = c.y = 0;
        for (let d = 1; !ok && d < 400; d += 2) for (let i = 0, n = Math.max(8, Math.round(d * .8)); i < n; i++) { const a = i / n * Math.PI * 2 + d; c.x = Math.cos(a) * d; c.y = Math.sin(a) * d; if (fatti.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= o.r + c.r + 1.6)) { ok = true; break; } }
        fatti.push(c); R = Math.max(R, Math.hypot(c.x, c.y) + c.r);
    }
    return R;
}
function grappoli(G, corrente) {
    return `<p class="mp-chiave"><span><i class="su"></i>${corrente ? 'On the roster now' : 'On the roster at the end'}</span><span><i class="era"></i>Made the roster, then left</span><span><i class="mai"></i>Never made the roster</span></p>
    <div class="mo-grappoli">${GRUPPI.filter(([k]) => G[k].tot).map(([k, t]) => {
        const g = G[k], C = [...g.p.map(p => ({ ...p, r: Math.max(4.5, 12.5 * Math.sqrt(p.q)), cls: p.ora ? 'su' : 'era' })), ...g.mai.map(p => ({ ...p, r: 3.6, cls: 'mai' }))], R = Math.ceil(stringi(C)) + 2;
        return `<figure class="mo-${k}"><svg width="${2 * R}" height="${2 * R}" viewBox="${-R} ${-R} ${2 * R} ${2 * R}" role="img" aria-label="${t}: ${esc(g.p.map(p => p.n).join(', '))}">${C.map(c => { const n = c.n ? breve(c.n) : '', fs = Math.min(12.5, c.r * 1.75 / Math.max(1, n.length * .56));
            return `<g${c.n ? ttAttr({ occhiello: [c.pos, t].filter(Boolean).join(', '), titolo: c.n, linee: [c.cls === 'mai' ? 'Never made the roster' : `${pct(c.q)} of the team's offense and defense snaps`, ...(c.da ? [`With the ${nick(c.da)} last year`] : []), ...(c.cls === 'era' ? [corrente ? 'No longer on the roster' : 'Gone by the end of the season'] : [])] }) : ''}><circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="${f1(c.r)}" class="${c.cls}"/>${c.cls !== 'mai' && fs >= 8.5 ? `<text x="${f1(c.x)}" y="${f1(c.y)}" dy=".35em" text-anchor="middle" style="font-size:${f1(fs)}px" class="${c.cls}">${esc(n)}</text>` : ''}</g>`; }).join('')}</svg>
        <figcaption><b>${t}</b><span>${g.p.length} made the roster</span><span>${pct(g.q)} of the snaps</span></figcaption></figure>`; }).join('')}</div>`;
}

/** Chi e' durato: arrivati → settimana 1 → oggi, in percentuale di chi e' arrivato. */
function durata(G, W, corrente, firme) {
    const L = GRUPPI.filter(([k]) => k !== 'sea' && (firme || !['fa', 'udfa'].includes(k)) && G[k].tot >= 3).map(([k, t]) => ({ k, t, g: G[k], v: [100, G[k].w1 / G[k].tot * 100, G[k].ora / G[k].tot * 100] }));
    if (!L.length) return '';
    const stretto = W < 600, H = 330, X = [6, 0, W - (stretto ? 132 : 250)]; X[1] = (X[0] + X[2]) * .5; const y = (v) => 34 + (100 - v) / 100 * (H - 60);
    const E = [...L].sort((a, b) => b.v[2] - a.v[2]); E.forEach((l, i) => { l.y = Math.max(y(l.v[2]), i ? E[i - 1].y + 36 : 0); }); const troppo = E.at(-1).y - (H - 14); if (troppo > 0) for (let i = E.length - 1, lim = H - 14; i >= 0; i--, lim -= 36) E[i].y = Math.min(E[i].y, lim);
    return `<svg class="mp-svg mo-durata" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(L.map(l => `${l.t}: ${l.g.tot} arrived, ${l.g.w1} in Week 1, ${l.g.ora} ${corrente ? 'now' : 'at the end'}`).join('; '))}">
        ${['Arrived', 'Week 1', corrente ? 'Now' : 'Season end'].map((t, i) => `<path d="M${f1(X[i])},22V${H - 22}" class="mp-raggio"/><text x="${f1(X[i])}" y="12" text-anchor="${['start', 'middle', 'middle'][i]}">${t}</text>`).join('')}
        ${[...L].sort((a) => (a.k === 'fa' ? 1 : -1)).map(l => `<g class="${l.k === 'fa' ? 'forti' : ''}"${ttAttr({ titolo: l.t, righe: [['Arrived', l.g.tot], ['On the Week 1 roster', l.g.w1], [corrente ? 'On the roster now' : 'On the last roster', l.g.ora]] })}><path d="M${X.map((x, i) => `${f1(x)},${f1(y(l.v[i]))}`).join('L')}" class="presa"/><path d="M${X.map((x, i) => `${f1(x)},${f1(y(l.v[i]))}`).join('L')}" class="linea"/>${X.slice(1).map((x, i) => `<circle cx="${f1(x)}" cy="${f1(y(l.v[i + 1]))}" r="4.5"/>`).join('')}<path d="M${f1(X[2] + 7)},${f1(y(l.v[2]))}L${f1(X[2] + 18)},${f1(l.y)}" class="guida"/><text x="${f1(X[2] + 23)}" y="${f1(l.y - 7)}" dy=".35em" class="forte">${l.t}</text><text x="${f1(X[2] + 23)}" y="${f1(l.y + 8)}" dy=".35em">${l.g.ora} of ${l.g.tot}</text></g>`).join('')}</svg>`;
}

/** Quota di snap dei nuovi free agent nelle 32 squadre, i loghi su una linea. */
function lega(O, M, abbr, W) {
    const V = Object.entries(O.teams).filter(([a]) => NFL_TEAMS[a]).map(([a, t]) => { const via = M.scambiLega?.[a] || new Set(), tot = somma(t.p, p => p[5]) || 1; return { a, v: somma(t.p.filter(p => p[2] === 'fa' && !via.has(normNome(p[0]))), p => p[5]) / tot * 100 }; }).sort((x, y) => y.v - x.v);
    const max = Math.ceil(V[0].v / 10) * 10, lg = W < 600 ? 24 : 34, x = (v) => lg + v / max * (W - 2 * lg - 4), posti = [];
    for (const t of [...V].sort((p) => (p.a === abbr ? -1 : 1))) { const l = t.a === abbr ? lg * 1.5 : lg; let d = 0, s = 1; const X = x(t.v); while (posti.some(o => Math.hypot(o.X - X, o.Y - d * s) < (o.l + l) / 2 * .98)) { if (s > 0) s = -1; else { s = 1; } if (s > 0) d += 3; } posti.push({ ...t, X, Y: d * s, l }); }
    const su = Math.max(...posti.map(p => p.l / 2 - p.Y)), giu = Math.max(...posti.map(p => p.Y + p.l / 2)), H = su + giu + 34, posto = V.findIndex(t => t.a === abbr) + 1, io = V[posto - 1];
    return { posto, io, html: `<svg class="mp-svg mo-lega" width="${W}" height="${f1(H)}" viewBox="0 0 ${W} ${f1(H)}" role="img" aria-label="${esc(V.map(t => `${nick(t.a)} ${pct(t.v)}`).join(', '))}">${Array.from({ length: max / 10 + 1 }, (_, i) => `<path d="M${f1(x(i * 10))},0V${f1(H - 22)}" class="mp-raggio"/><text x="${f1(x(i * 10))}" y="${f1(H - 6)}" text-anchor="middle">${i * 10}%</text>`).join('')}${posti.map(p => `<g${ttAttr({ titolo: NFL_TEAMS[p.a].name, linee: [`New free agents play ${pct(p.v)} of the snaps`, `${V.findIndex(t => t.a === p.a) + 1} of 32`] })}><rect x="${f1(p.X - p.l / 2)}" y="${f1(su + p.Y - p.l / 2)}" width="${p.l}" height="${p.l}" fill="transparent"/><g class="${p.a === abbr ? '' : 'altra'}">${logoSvg(p.a, p.X - p.l / 2, su + p.Y - p.l / 2, p.l)}</g></g>`).join('')}</svg>` };
}

const cap = (t, frase, corpo, nota = '') => `<section class="nh-cap mv-pagina">${testa(t, frase)}${corpo}${nota ? `<p class="pm-note">${nota}</p>` : ''}</section>`;
export function originiHTML(O, M, sc, ctx, W) {
    const t = O?.teams[ctx.abbr], nome = nick(ctx.abbr), c = ctx.corrente; let h = '';
    if (t && t.p.some(p => p[5])) {
        // il registro ESPN del 2019 comincia a fine luglio: le firme di primavera non ci sono
        const firme = ctx.year > 2019, G = gruppi(O, M, sc, ctx.abbr, ctx.year), L = lega(O, M, ctx.abbr, W), th = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
        h += cap('How the roster was built', `Last year's players ${c ? 'take' : 'took'} ${pct(G.ret.q)} of the snaps, new free agents ${pct(G.fa.q)}, the draft class ${pct(G.dra.q)}.`, grappoli(G, c), `One circle per player; the bigger the circle, the more he ${c ? 'plays' : 'played'} on offense and defense. Free agents joined before Week 1, waiver claims included. Players who never made the roster may still have been on the practice squad. Rosters and snaps from nflverse.`);
        h += cap('Who lasted', firme && G.fa.tot ? `${G.fa.w1} of ${G.fa.tot} free agents made the Week 1 roster; ${G.fa.ora} ${c ? 'are on it now' : 'were there at the end'}.` : `${G.dra.w1} of ${G.dra.tot} draft picks made the Week 1 roster.`, durata(G, W, c, firme), 'Share of each group on the roster, reserve lists included. Last year’s roster counts everyone there in the final week, practice squad too. Players who signed and were cut before Week 1 come from the ESPN log, which can miss some.');
        h += cap('Free agents around the league', L.posto === 1 ? `No team ${c ? 'leans' : 'leaned'} on new free agents more than the ${nome}: ${pct(L.io.v)} of the snaps.` : `The ${nome} ${c ? 'rank' : 'ranked'} ${th(L.posto)} for snaps played by new free agents, at ${pct(L.io.v)}.`, L.html);
    }
    return h;
}
