/**
 * Transactions, vista Overview: tutte le mosse dell'anno in quattro disegni, parenti di quelli di
 * Draft Review › Moves. Il quadrante (un punto per giocatore, tre anelli), i fili per reparto
 * (com'e' arrivato → reparto → com'e' uscito), le squadre con cui si e' trattato, e i giocatori
 * che sono entrati e usciti di piu'. I disegni si fanno sulla larghezza vera del box, cosi' le
 * scritte restano della stessa misura anche sul telefono. CSS `.mp-*`.
 */
import { testa, nick, logoSvg, logoNfl } from './hub-nfl.js?v=3';
import { vivo } from './squadra-nfl.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { normNome } from '../data/mosse-nfl.js?v=2';
import { originiHTML, simile } from './mosse-origini.js?v=2';
import { ttAttr } from './tooltip-ricco.js?v=3';

const G = 864e5, data = (d, o = { month: 'short', day: 'numeric' }) => new Date(d).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const f1 = (n) => n.toFixed(1), piu = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const REPARTI = [['QB', 'quarterbacks', /^QB$/], ['RB', 'running backs', /^(RB|FB|HB)$/], ['WR', 'wide receivers', /^(WR|KR|PR)/], ['TE', 'tight ends', /^TE$/], ['OL', 'offensive line', /^(OT|OG|OL|LT|RT|LG|RG|C|G|T|G\/C|C\/G|T\/G|G\/T|OT\/G)$/], ['DL', 'defensive line', /^(DE|DT|DL|NT|EDGE)$/], ['LB', 'linebackers', /LB$/], ['DB', 'defensive backs', /^(CB|S|SS|FS|DB|SAF|CB\/S|S\/CB)$/], ['ST', 'specialists', /^(K|PK|P|LS)$/]];
const reparto = (pos) => REPARTI.find(r => r[2].test(pos || ''))?.[0];

/** Mosse → un elemento per giocatore. */
const singole = (M) => M.flatMap(m => (m.scambio ? [...m.dentro.map(c => [c, 1]), ...m.fuori.map(c => [c, -1])].map(([c, v]) => ({ ...c, k: 'rosa', verso: v, etichetta: v > 0 ? 'Trade in' : 'Traded away', data: m.data, frase: m.frase })) : m.chi.map(c => ({ ...c, k: m.k, verso: m.verso, etichetta: m.etichetta, data: m.data, frase: m.frase }))));
const punta = (e) => ttAttr({ occhiello: data(e.data, { month: 'long', day: 'numeric' }), titolo: e.nome, linee: [[e.pos, e.etichetta].filter(Boolean).join(', ')] });

/* ── 1. il quadrante ─────────────────────────────────────────────── */
const ANELLI = [['rosa', 'Roster', 272, 52, 50], ['ps', 'Practice squad', 162, 52, 30], ['inf', 'Injured lists', 92, 34, 34]];
function quadrante(E, ctx, W) {
    const L = W < 600 ? 736 : 700, c = L / 2, largo = Math.min(W, 640), u = L / largo, da = Date.UTC(ctx.year, 1, 15), sett = 52, giro = Math.PI * 1.5, ang = (w) => -Math.PI / 2 + w / sett * giro;
    const xy = (a, r) => [f1(c + Math.cos(a) * r), f1(c + Math.sin(a) * r)], arco = (r) => `M${xy(ang(0), r)}A${r} ${r} 0 1 1 ${xy(ang(sett), r)}`;
    const oggi = Math.min(sett, (Date.now() - da) / G / 7);
    let punti = '';
    for (const [k, , R, su, giu] of ANELLI) for (const v of [1, -1]) {
        const P = {}; for (const e of E) if (e.k === k && e.verso === v) (P[Math.min(sett - 1, Math.floor((Date.parse(e.data) - da) / G / 7))] ??= []).push(e);
        for (const [w, l] of Object.entries(P)) {
            const col = Math.max(1, Math.floor(R * giro / sett / 7.4)), righe = Math.ceil(l.length / col), passo = Math.min(7.6, (v > 0 ? su : giu) / righe);
            l.forEach((e, i) => { const r = R + v * (9 + Math.floor(i / col) * passo), n = Math.min(col, l.length - Math.floor(i / col) * col), a = ang(+w + .5) + ((i % col) - (n - 1) / 2) * 7.4 / r, [x, y] = xy(a, r);
                punti += `<circle cx="${x}" cy="${y}" r="3.4" class="${v > 0 ? 'su' : 'giu'}" data-g="${e.data.slice(0, 10)}" data-k="${k}"${punta(e)}/>`; });
        }
    }
    const mesi = Array.from({ length: 12 }, (_, i) => { const t = Date.UTC(ctx.year, 2 + i, 1), w = (t - da) / G / 7; if (w > sett - 3) return ''; const a = ang(w), m = ang(Math.min(sett, w + 2.17)), [x, y] = xy(m, 336); return `<path d="M${xy(a, 76)}L${xy(a, 326)}" class="mp-raggio"/><text x="${x}" y="${y}" dy=".35em" text-anchor="middle">${data(t, { month: 'short' })}</text>`; }).join('');
    return `<svg class="mp-quadrante" viewBox="0 0 ${L} ${L}" style="font-size:${f1(12.5 * u)}px" role="img" aria-label="Every logged move of the year on a dial, clockwise from mid-February">${mesi}
        ${ANELLI.map(([, t, R]) => `<path d="${arco(R)}" class="mp-anello"/><text x="${c - 12}" y="${c - R}" dy=".35em" text-anchor="end" class="forte">${t}</text>`).join('')}
        ${ctx.corrente && oggi < sett ? `<path d="M${xy(ang(oggi), 76)}L${xy(ang(oggi), 326)}" class="mp-oggi"/>` : ''}${logoSvg(ctx.abbr, c - 44, c - 44, 88)}${punti}</svg>`;
}
/** Le stesse mosse contate per tipo: e' anche la versione a tabella del quadrante. */
const GRUPPI = [['Onto the roster', e => e.k === 'rosa' && e.verso > 0], ['Off the roster', e => e.k === 'rosa' && e.verso < 0], ['Practice squad', e => e.k === 'ps'], ['Injured and reserve lists', e => e.k === 'inf']];
const tipo = (t) => t.replace(/^Signed, .*/, 'Signed').replace(/^Claimed .*/, 'Claimed off waivers').replace(/^From the .*/, 'From another practice squad').replace(/^Practice squad$/, 'Signed').replace(/^Released from the practice squad$/, 'Released');
function conti(E) {
    return `<div class="mp-conti">${GRUPPI.map(([t, f]) => { const n = new Map(); for (const e of E.filter(f)) n.set(tipo(e.etichetta), (n.get(tipo(e.etichetta)) || 0) + 1); return n.size ? `<table><caption>${t}</caption><tbody>${[...n].sort((a, b) => b[1] - a[1]).map(([l, q]) => `<tr><th scope="row">${esc(l)}</th><td>${q}</td></tr>`).join('')}</tbody></table>` : ''; }).join('')}</div>`;
}
function settimana(E, year) {
    const da = Date.UTC(year, 1, 15), n = {}; for (const e of E) { const w = Math.floor((Date.parse(e.data) - da) / G / 7); n[w] = (n[w] || 0) + 1; }
    const [w, q] = Object.entries(n).sort((a, b) => b[1] - a[1])[0], t = da + w * 7 * G;
    return `The busiest week ran from ${data(t, { month: 'long', day: 'numeric' })} to ${data(t + 6 * G, { month: 'long', day: 'numeric' })}: ${piu(q, 'move', 'moves')}.`;
}

/* ── 2. i fili per reparto ───────────────────────────────────────── */
const ARRIVI = [['Signed', /^Signed|^Futures/], ['Rookies', /^Rookie/], ['Kept', /^(Re-signed|Extended|Fifth)/], ['Waivers', /^Claimed/], ['Trade', /^Trade in/], ['Practice squads', /^(From the|Promoted)/]];
const USCITE = [['Waived', /^Waived|settlement/], ['Released', /^Released/], ['Traded', /^Traded/], ['Retired', /^Retired/]];
function fili(E, W) {
    const S = E.filter(e => (e.k === 'rosa' || /^Promoted/.test(e.etichetta)) && reparto(e.pos)).map(e => ({ ...e, r: reparto(e.pos), t: (e.verso > 0 ? ARRIVI : USCITE).find(x => x[1].test(e.etichetta))?.[0] })).filter(e => e.t);
    const stretto = W < 600, X0 = stretto ? 84 : 150, X3 = W - (stretto ? 68 : 130), XM = (X0 + X3) / 2, m = stretto ? 17 : 24, p = Math.max(3.2, Math.min(6, 430 / Math.max(1, S.length) * 2)), gap = 15;
    const ord = (e, L) => L.findIndex(x => x[0] === e.t), rep = (e) => REPARTI.findIndex(r => r[0] === e.r), quanti = (f) => S.filter(f).length;
    const colonna = (L, alto) => { const v = L.filter(x => x.n), tot = v.reduce((s, x) => s + Math.max(x.n * p, x.min || 0), 0) + gap * (v.length - 1); let y = (alto - tot) / 2; for (const x of v) { const h = Math.max(x.n * p, x.min || 0); x.y = y; x.h = h; x.q = {}; y += h + gap; } return v; };
    const misura = (L) => { const v = L.filter(x => x.n); return v.reduce((s, x) => s + Math.max(x.n * p, x.min || 0), 0) + gap * (v.length - 1); };
    const sx = ARRIVI.map(([t]) => ({ t, n: quanti(e => e.verso > 0 && e.t === t), min: 12 })), dx = USCITE.map(([t]) => ({ t, n: quanti(e => e.verso < 0 && e.t === t), min: 12 }));
    const mz = REPARTI.map(([t]) => { const a = quanti(e => e.verso > 0 && e.r === t), b = quanti(e => e.verso < 0 && e.r === t); return { t, a, b, n: Math.max(a, b), min: 20 }; });
    const H = Math.max(misura(sx), misura(mz), misura(dx)) + 16; colonna(sx, H); colonna(mz, H); colonna(dx, H);
    const presa = (nodo, chiave, n) => { nodo.q[chiave] ??= nodo.y + (nodo.h - n * p) / 2 + p / 2; const y = nodo.q[chiave]; nodo.q[chiave] += p; return y; };
    const filo = (e, x0, y0, x1, y1) => { const x = (x0 + x1) / 2; return `<path d="M${f1(x0)},${f1(y0)}C${f1(x)},${f1(y0)} ${f1(x)},${f1(y1)} ${f1(x1)},${f1(y1)}" class="mp-filo ${e.verso > 0 ? 'su' : 'giu'}" stroke-width="${f1(p - .9)}"${punta(e)}/>`; };
    let d = '';
    // ai due capi l'ordine e' diverso (per reparto da una parte, per tipo dall'altra), cosi' i fili non si arricciano
    for (const [v, L, N] of [[1, ARRIVI, sx], [-1, USCITE, dx]]) {
        const mie = S.filter(e => e.verso === v), Y = new Map(), Z = new Map();
        for (const e of [...mie].sort((a, b) => ord(a, L) - ord(b, L) || rep(a) - rep(b))) { const n = N.find(x => x.t === e.t); Y.set(e, presa(n, 'x', n.n)); }
        for (const e of [...mie].sort((a, b) => rep(a) - rep(b) || ord(a, L) - ord(b, L))) { const n = mz.find(x => x.t === e.r); Z.set(e, presa(n, v, v > 0 ? n.a : n.b)); }
        for (const e of mie) d += v > 0 ? filo(e, X0, Y.get(e), XM - m, Z.get(e)) : filo(e, XM + m, Z.get(e), X3, Y.get(e));
    }
    const nomi = (L, x, a) => L.filter(n => n.n).map(n => `<text x="${x}" y="${f1(n.y + n.h / 2)}" dy=".35em" text-anchor="${a}"><tspan class="forte">${stretto && n.t === 'Practice squads' ? 'Practice sq.' : n.t}</tspan>${stretto ? '' : ` ${n.n}`}</text>`).join('');
    const cima = REPARTI.map(([t, nome]) => ({ t, nome, a: quanti(e => e.verso > 0 && e.r === t && e.t !== 'Kept'), b: quanti(e => e.verso < 0 && e.r === t) })).sort((a, b) => b.a + b.b - a.a - a.b)[0];
    return { frase: cima && cima.a + cima.b ? `The ${cima.nome} changed the most, with ${cima.a} in and ${cima.b} out on the log.` : '', html: S.length ? `<svg class="mp-svg" width="${W}" height="${f1(H)}" viewBox="0 0 ${W} ${f1(H)}" role="img" aria-label="Every arrival and departure, one thread per player, through his position group">${d}${nomi(sx, X0 - 9, 'end')}${nomi(dx, X3 + 9, 'start')}${mz.filter(n => n.n).map(n => `<text x="${XM}" y="${f1(n.y + n.h / 2)}" dy=".35em" text-anchor="middle" class="rep">${n.t}</text>`).join('')}</svg>` : '' };
}

/* ── 3. con chi si e' trattato: scambi, waiver, practice squad altrui ───────────────────────────────────── */
/** Le provenienze: a sinistra le squadre dove giocavano l'anno prima i nuovi, a destra dove sono finiti i nostri dell'anno prima. Filo piu' spesso = gioca di piu'. */
const COME = { fa: 'Free agent', tra: 'Trade', sea: 'Added in season', dra: 'Drafted', udfa: 'Undrafted rookie' };
function provenienze(O, ctx, W) {
    const io = O?.teams[ctx.abbr]; if (!io) return null;
    const quota = (t) => { const tot = t.p.reduce((s, p) => s + p[5], 0) || 1; return (p) => p[5] / tot * 100; }, gruppi = (l) => { const T = new Map(); for (const x of l) { if (!T.has(x.abbr)) T.set(x.abbr, []); T.get(x.abbr).push(x); } return [...T].map(([abbr, voci]) => ({ abbr, voci: voci.sort((a, b) => b.q - a.q), q: voci.reduce((s, x) => s + x.q, 0) })).sort((a, b) => b.q - a.q); };
    const qi = quota(io), dentro = io.p.filter(p => p[6] && p[6] !== ctx.abbr).map(p => ({ abbr: p[6], n: p[0], pos: p[1], o: p[2], q: qi(p) }));
    const fuori = Object.entries(O.teams).flatMap(([a, t]) => { const q = quota(t); return a === ctx.abbr ? [] : t.p.filter(p => p[6] === ctx.abbr).map(p => ({ abbr: a, n: p[0], pos: p[1], q: q(p) })); });
    if (!dentro.length && !fuori.length) return null;
    // i piu' importanti al centro, cosi' i fili grossi restano corti e dritti
    const alCentro = (l) => l.reduce((r, x, i) => (i % 2 ? [...r, x] : [x, ...r]), []);
    const sx = alCentro(gruppi(dentro)), dx = alCentro(gruppi(fuori)), stretto = W < 600, riga = 17, lg = stretto ? 24 : 32, alto = (x) => Math.max(lg + 8, x.voci.length * riga + 12), tot = (l) => l.reduce((t, x) => t + alto(x), 0);
    const H = Math.max(220, tot(sx), tot(dx)) + 10, cx = W / 2, cy = H / 2, grande = stretto ? 46 : 100;
    const lato = (l, v) => { let y = (H - tot(l)) / 2; return l.map(x => { const h = alto(x), ym = y + h / 2, n = x.voci.length; y += h;
        const X = cx - v * (stretto ? .2 : .27) * W * (.6 + .4 * Math.sqrt(Math.max(0, 1 - ((ym - cy) / (H * .62)) ** 2))), B = cx - v * (grande / 2 + 8);
        return `<g class="mp-squadra">${x.voci.map((o, i) => { const y0 = ym + (i - (n - 1) / 2) * 5, w = Math.min(7, 1.3 + o.q), nome = stretto && o.n.length > 10 ? o.n.replace(/^(\S)\S*/, '$1.') : o.n;
            return `<g${ttAttr({ occhiello: v > 0 ? `From the ${nick(x.abbr)}` : `To the ${nick(x.abbr)}`, titolo: o.n, linee: [[o.pos, v > 0 ? COME[o.o] : ''].filter(Boolean).join(', '), `${o.q >= 1 ? Math.round(o.q) : o.q ? '<1' : 0}% of the ${nick(v > 0 ? ctx.abbr : x.abbr)}' snaps`] })}><path d="M${f1(X + v * (lg / 2 + 5))},${f1(y0)}Q${f1((X + B) / 2)},${f1(y0)} ${f1(B)},${f1(cy + (y0 - cy) * .16)}" class="mp-filo ${v > 0 ? 'su' : 'giu'}" stroke-width="${f1(w)}"/><text x="${f1(X - v * (lg / 2 + 7))}" y="${f1(ym + (i - (n - 1) / 2) * riga)}" dy=".35em" text-anchor="${v > 0 ? 'end' : 'start'}"><tspan class="${o.q >= 1 ? 'forte' : ''}">${esc(nome)}</tspan>${stretto ? '' : ` ${esc(o.pos)}`}</text></g>`; }).join('')}${logoSvg(x.abbr, X - lg / 2, ym - lg / 2, lg)}</g>`; }).join(''); };
    return { frase: `${piu(dentro.length, 'player', 'players')} came from ${piu(sx.length, 'other team', 'other teams')}; ${new Set(fuori.map(x => x.n)).size} former ${nick(ctx.abbr)} made a roster elsewhere.`,
        html: `<div class="mp-capi"><span>Played there last year</span><span>${ctx.corrente ? 'Play there now' : 'Played there next'}</span></div><svg class="mp-svg" width="${W}" height="${f1(H)}" viewBox="0 0 ${W} ${f1(H)}" role="img" aria-label="Teams where the newcomers played last year, and where last year's ${nick(ctx.abbr)} play now">${lato(sx, 1)}${lato(dx, -1)}${logoSvg(ctx.abbr, cx - grande / 2, cy - grande / 2, grande)}</svg><p class="pm-note">Thicker line, more offense and defense snaps this season; names in bold have at least 1%. Only players who made a 53-man roster or a reserve list; last year's team is the last one they were with. From nflverse.</p>` };
}

/** Uno scambio = un disco a due meta': sopra cio' che abbiamo preso noi, sotto cio' che ha preso l'altra. Chi si e' mosso da solo ha un disco suo. */
function affari(M, sc, ctx, O) {
    const noi = nick(ctx.abbr), S = sc.map((s, i) => ({ ...s, n: i + 1 })).filter(s => s.con.length), soli = [];
    for (const m of M) if (!m.scambio && m.con && m.verso > 0) for (const c of m.chi) soli.push({ abbr: m.con, v: 1, n: c.nome, come: /^Claimed/.test(m.etichetta) ? 'Waivers' : 'Practice squad', m });
    for (const x of M.persi || []) soli.push({ abbr: x.con, v: -1, n: x.nome, come: x.come, m: x });
    if (!S.length && !soli.length) return null;
    const P = O?.teams[ctx.abbr]?.p || [], via = (x) => x.n && P.length > 0 && !P.some(p => p[4] && simile(p[0], x.n)), pulita = (x) => x.replace(/, later used on .*/, '');
    const voce = (x, nostro) => (x.n ? `<li><b>${esc(x.n)}</b>${x.p ? ` ${esc(x.p)}` : ''}${nostro && via(x) ? `<small>${ctx.corrente ? 'no longer here' : 'gone by season end'}</small>` : ''}</li>` : `<li>${esc(pulita(x).replace('Conditional', 'Cond.'))}</li>`), detto = (l) => l.map(x => x.n || x).join(', ') || 'Not on record';
    const righe = (l, nostro) => Math.max(1, l.length) + (nostro ? l.filter(via).length * .8 : 0);
    // sopra i quattro pezzi le scelte si raccolgono per anno: "2023 picks: 1st, 2nd"
    const corti = (l) => { if (l.length <= 4) return l; const A = new Map(); for (const x of l) if (!x.n) { const m = pulita(x).match(/(\d{4}) (\w+)-round/), k = m ? m[1] : pulita(x); A.set(k, [...(A.get(k) || []), ...(m ? [m[2]] : [])]); } return [...l.filter(x => x.n), ...[...A].map(([k, v]) => (v.length ? `${k} ${v.length > 1 ? 'picks' : 'pick'}: ${v.join(', ')}` : k))]; };
    const dischi = S.map(s0 => { const s = { ...s0, got: corti(s0.got), gave: corti(s0.gave) }, a = s.con[0], d = Math.round(Math.min(350, Math.max(236, 2 * (Math.max(righe(s.got, 1), righe(s.gave)) * 21 + 68))));
        return `<figure${ttAttr({ occhiello: data(s.d, { month: 'long', day: 'numeric' }), titolo: `Trade with the ${nick(a)}`, linee: [`${noi} got: ${detto(s0.got)}`, `${nick(a)} got: ${detto(s0.gave)}`] })}><div class="ms-disco" style="--d:${d}px;${vivo(a).css.replace(/--vivo/g, '--loro')}"><span class="ms-logo su">${logoNfl(ctx.abbr)}</span><div class="ms-noi"><h4>${esc(noi)} got</h4><ul>${s.got.length ? s.got.map(x => voce(x, true)).join('') : '<li>Not on record</li>'}</ul></div><div class="ms-loro"><h4>${esc(nick(a))} got</h4><ul>${s.gave.length ? s.gave.map(x => voce(x)).join('') : '<li>Not on record</li>'}</ul></div><span class="ms-logo giu">${logoNfl(a)}</span></div><figcaption>${data(s.d)}</figcaption></figure>`; }).join('');
    const gruppo = (v, t) => { const l = soli.filter(x => x.v === v); return l.length ? `<div><h3>${t}</h3><ul class="ms-soli">${l.map(o => `<li${ttAttr({ occhiello: data(o.m.data, { month: 'long', day: 'numeric' }), titolo: o.n, linee: [o.m.frase || o.come] })}><span class="ms-solo${v > 0 ? ' su' : ''}">${logoNfl(o.abbr)}</span><b>${esc(o.n)}</b><small>${v > 0 ? 'from' : 'to'} the ${esc(nick(o.abbr))}, ${o.come.toLowerCase()}</small></li>`).join('')}</ul></div>` : ''; };
    const N = new Map(), conta = (a, k) => N.set(a, (N.get(a) || new Set()).add(k)); S.forEach(s => conta(s.con[0], s.n)); soli.forEach(o => conta(o.abbr, o.m.frase || o.n));
    const [primo, secondo] = [...N].sort((a, b) => b[1].size - a[1].size), q = primo[1].size;
    const frase = q > 1 && q > (secondo?.[1].size || 0) ? `The ${noi} dealt with the ${nick(primo[0])} most often: ${q === 2 ? 'twice' : `${q} times`}.` : `Players moved between the ${noi} and ${N.size === 1 ? `the ${nick(primo[0])}` : `${N.size} other teams`}.`;
    return { frase, html: `${S.length ? `<p class="mp-chiave">Everything inside one circle changed hands in the same trade.</p><div class="ms-dischi">${dischi}</div>` : ''}${soli.length ? `<div class="ms-lati">${gruppo(1, 'Came in on their own')}${gruppo(-1, 'Left on their own')}</div>` : ''}` };
}

/* ── 4. la porta girevole ────────────────────────────────────────── */
const STATI = ['Roster', 'Practice squad', 'Injured list', 'Out'];
/** Dove si trova il giocatore dopo la mossa; null = non cambia posto. */
const dopo = (e) => (e.etichetta === 'Cleared to practice' ? null : e.k === 'inf' ? (e.verso < 0 ? 2 : /practice squad/.test(e.etichetta) ? 1 : 0) : e.k === 'ps' ? (e.verso < 0 ? 3 : /^Called|^Promoted/.test(e.etichetta) ? 0 : 1) : e.verso > 0 ? 0 : 3);
const prima = (e) => (e.k === 'inf' ? (e.verso < 0 ? 0 : 2) : e.k === 'ps' ? (e.verso < 0 || /^Called|^Promoted|^Re-/.test(e.etichetta) ? 1 : 3) : e.verso < 0 || /^(Re-|Ext|Fifth)/.test(e.etichetta) ? 0 : 3);
function porta(E, ctx, inRosa) {
    const P = new Map(); for (const e of E) { const k = normNome(e.nome); if (!P.has(k)) P.set(k, []); P.get(k).push(e); }
    const top = [...P.entries()].map(([k, l]) => ({ k, l: l.sort((a, b) => (a.data < b.data ? -1 : 1)) })).filter(x => x.l.length >= 3).sort((a, b) => b.l.length - a.l.length || (a.l.at(-1).data < b.l.at(-1).data ? 1 : -1)).slice(0, 6);
    if (!top.length) return null;
    const W = 320, H = 124, X = 92, da = Date.UTC(ctx.year, 1, 15), fine = ctx.corrente ? Math.min(Date.now(), Date.UTC(ctx.year + 1, 1, 14)) : Date.UTC(ctx.year + 1, 1, 14), x = (d) => X + 5 + (Date.parse(d) - da) / (fine - da) * (W - X - 11), y = (s) => 14 + s * 27;
    const uno = ({ k, l }) => {
        let s = prima(l[0]), px = X + 5, d = '';
        const va = (nx) => { d += `<path d="M${f1(px)},${y(s)}H${f1(nx)}" class="${s === 3 ? 'fuori' : 'dentro'}"/>`; px = nx; }, salta = (n) => { if (n !== s) d += `<path d="M${f1(px)},${y(s)}V${y(n)}" class="salto"/>`; s = n; };
        const punti = l.map((e) => { const n = dopo(e); va(x(e.data)); if (n == null) return ''; const da0 = s; salta(n); const p = `<circle cx="${f1(px)}" cy="${y(n)}" r="4.2" class="${n === 3 ? 'giu' : 'su'}"${punta(e)}/>`; if (/^Called/.test(e.etichetta)) { s = da0 === 0 ? 1 : da0; } return p; }).join('');
        va(W - 6);
        const c = l.at(-1), p = inRosa.get(k);
        return `<figure class="mp-uno"><figcaption><b>${p ? `<button type="button" data-chi="${esc(k)}">${esc(c.nome)}</button>` : esc(c.nome)}</b> ${esc(c.pos || '')}<span>${l.length} moves</span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.nome)}: ${esc(l.map(e => `${data(e.data)} ${e.etichetta}`).join(', '))}">${STATI.map((t, i) => `<path d="M${X},${y(i)}H${W}" class="livello"/><text x="${X - 8}" y="${y(i)}" dy=".35em" text-anchor="end">${t}</text>`).join('')}${d}${punti}<text x="${X}" y="${H - 4}">${data(da, { month: 'short' })}</text><text x="${W}" y="${H - 4}" text-anchor="end">${ctx.corrente ? 'Today' : 'Feb'}</text></svg></figure>`;
    };
    const [a, b] = top;
    return { frase: b && a.l.length === b.l.length ? `${a.l.at(-1).nome} and ${b.l.at(-1).nome} moved ${a.l.length} times each.` : `${a.l.at(-1).nome} moved ${a.l.length} times, more than anyone.`, html: `<div class="mp-porte">${top.map(uno).join('')}</div>` };
}

/** La vista intera. `comandi`: il selettore delle viste, nella testata del primo capitolo. */
export function panoramaHTML(M, ctx, inRosa, comandi, W, O, sc) {
    const E = singole(M); if (!E.length) return '';
    const F = fili(E, W), A = affari(M, sc, ctx, O), P = porta(E, ctx, inRosa), chiave = '<p class="mp-chiave"><span><i class="su"></i>In, or on the way back</span><span><i class="giu"></i>Out, or sidelined</span></p>';
    const cap = (t, x) => (x?.html ? `<section class="nh-cap mv-pagina">${testa(t, x.frase)}${x.html}</section>` : '');
    return `<section class="nh-cap mv-pagina">${testa('The year in moves', settimana(E, ctx.year), { comandi })}${chiave}<div class="mp-anno">${quadrante(E, ctx, W)}${conti(E)}</div></section>
        ${originiHTML(O, M, sc, ctx, W)}
        ${cap('Where they came from, where they went', provenienze(O, ctx, W))}${cap('Unit by unit', F)}${cap('Who they dealt with', A)}${cap('The revolving door', P)}
        <p class="pm-note">From the ESPN transaction log, which is not complete: many of the late-August roster cuts are missing. Select a dot on the dial to open that day.</p>`;
}
