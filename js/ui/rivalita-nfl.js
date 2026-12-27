/**
 * Le rivalita' NFL disegnate: la sciarpa meta' e meta' appesa alla stanga (la meta' di
 * chi ha vinto di piu' scende piu' in basso) e la curva di chi e' stato avanti negli anni.
 * Parole in data/rivalita-nfl.js, risultati in data/nfl/rivalries.json, montaggio in
 * sections/nfl-rivalries.js, CSS `.rv-*`. L'Hub usa `sciarpaHTML` e `caricaSfide`.
 */
import { coloriPartita } from './gameday-scena.js?v=42';
import { ttAttr } from './tooltip-ricco.js?v=3';
import { logoNfl, nick } from './hub-nfl.js?v=4';
import { esc, teamLogoUrl } from '../data/player-search-core.js?v=634';

let sfide = null;
/** I risultati di tutte le rivalita', letti una volta sola. */
export const caricaSfide = () => (sfide ??= fetch('data/nfl/rivalries.json').then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).catch(e => { sfide = null; console.warn('[rivalita]', e); return null; }));

/** Vinte da A, vinte da B, pareggi. */
export function conta(g, quali = () => true) {
    const c = { a: 0, b: 0, pari: 0 };
    for (const x of g || []) if (quali(x)) c[x[1] > x[2] ? 'a' : x[1] < x[2] ? 'b' : 'pari']++;
    return c;
}
export const colori = (r) => coloriPartita({ away: { abbr: r.a }, home: { abbr: r.b } });
const logo = (abbr) => `<img src="${teamLogoUrl(abbr).replace('/500/', '/500-dark/')}" alt="">`;
export const nomi = (r) => `${nick(r.a)} and ${nick(r.b)}`;

/** Una sciarpa appesa. `sotto`: la riga in piu' (l'Hub ci mette il perche'). */
export function sciarpaHTML(r, g, sotto = '') {
    const c = conta(g), tot = c.a + c.b || 1, scarto = Math.min(1, Math.abs(c.a - c.b) / tot / .45);
    const lunga = (mie, sue) => (mie >= sue ? 1 : 1 - .42 * scarto).toFixed(3);
    const lembo = (abbr, n, altre, l) => `<span class="rv-lembo rv-lembo--${l}" style="--l:${lunga(n, altre)}"><i>${logo(abbr)}${g ? `<b>${n}</b>` : ''}</i></span>`;
    return `<a class="rv-voce" href="#nfl-rivalries/${r.id}" style="${colori(r)}" aria-label="${esc(`${nomi(r)}: ${r.nome}${g ? `. Wins ${c.a} to ${c.b}` : ''}`)}">
        <span class="rv-sciarpa" aria-hidden="true">${lembo(r.a, c.a, c.b, 'a')}${lembo(r.b, c.b, c.a, 'b')}</span>
        <strong>${esc(nick(r.a))} <span>v</span> ${esc(nick(r.b))}</strong>${r.nome === nomi(r) ? '' : `<small>${esc(r.nome)}</small>`}${sotto ? `<p>${esc(sotto)}</p>` : ''}</a>`;
}

/** La serie in una frase: chi e' avanti, e di quanto. */
export function fraseSerie(r, g) {
    const c = conta(g);
    if (c.a === c.b) return `Dead level after ${g.length} games: ${c.a} wins each.`;
    const [chi, su, giu] = c.a > c.b ? [r.a, c.a, c.b] : [r.b, c.b, c.a];
    return `The ${nick(chi)} lead ${su}–${giu}${c.pari ? ` with ${c.pari} ${c.pari === 1 ? 'tie' : 'ties'}` : ''}.`;
}

/** Il vantaggio, stagione per stagione: sopra lo zero sta avanti A, sotto B. */
export function curvaHTML(r, g, stretta) {
    const anni = new Map();
    for (const x of g) (anni.get(x[0]) || anni.set(x[0], []).get(x[0])).push(x);
    const primo = g[0][0], ultimo = g[g.length - 1][0];
    let v = 0;
    const punti = [...anni].sort((x, y) => x[0] - y[0]).map(([y, p]) => { for (const x of p) v += Math.sign(x[1] - x[2]); return { y, p, v }; });
    const W = stretta ? 360 : 1100, H = stretta ? 290 : 340, L = stretta ? 34 : 46, R = 14, T = 34, B = 34;
    const su = Math.max(2, ...punti.map(p => p.v)), giu = Math.min(-2, ...punti.map(p => p.v));
    const X = (y) => L + (y - primo + 1) / (ultimo - primo + 1) * (W - L - R), Y = (n) => T + (su - n) / (su - giu) * (H - T - B), z = Y(0), f = (n) => n.toFixed(1);
    // a gradini: il vantaggio cambia solo quando si gioca
    let d = `M${f(X(primo - 1))} ${f(z)}`;
    for (const p of punti) d += `H${f(X(p.y))}V${f(Y(p.v))}`;
    const area = `${d}V${f(z)}Z`, k = r.id.toLowerCase();
    const passo = [5, 10, 20].find(n => (ultimo - primo) / n <= (stretta ? 5 : 10)) || 25;
    const tacche = []; for (let y = Math.ceil(primo / passo) * passo; y <= ultimo; y += passo) tacche.push(y);
    const zona = (abbr, alto) => `<text class="rv-zona" x="${L + 8}" y="${alto ? T - 14 : H - B + 10}">${esc(nick(abbr))} ahead</text>`;
    const estremi = [su, giu].filter(n => punti.some(p => p.v === n)).map(n => `<text class="rv-asse" x="${L - 8}" y="${f(Y(n) + 4)}" text-anchor="end">+${Math.abs(n)}</text>`).join('');
    // due partite vicine negli anni: il secondo numero si sposta sopra o sotto il primo
    const raggio = stretta ? 9 : 11, messi = [];
    const momenti = r.momenti.map(([y], i) => {
        const p = punti.find(q => q.y === y); if (!p) return '';
        const x = X(y), tocca = (t) => messi.some(m => Math.hypot(m[0] - x, m[1] - t) < raggio * 2 + 5), base = Y(p.v);
        const t = [0, -1, 1, -2, 2].map(k => base + k * (raggio * 2 + 5)).find(v => v > T - 6 && v < H - B && !tocca(v)) ?? base;
        messi.push([x, t]);
        return `<g class="rv-punto" transform="translate(${f(x)} ${f(t)})"><circle r="${raggio}"/><text y="4" text-anchor="middle">${i + 1}</text></g>`;
    }).join('');
    const colonne = punti.map((p, i) => {
        const da = X(p.y) - (W - L - R) / (ultimo - primo + 1) / 2, a = i < punti.length - 1 ? X(punti[i + 1].y) - (W - L - R) / (ultimo - primo + 1) / 2 : W - R;
        const avanti = p.v ? `${nick(p.v > 0 ? r.a : r.b)} ahead by ${Math.abs(p.v)}` : 'Level';
        const linee = p.p.map(x => `${x[4] ? 'Playoffs: ' : ''}${x[1] === x[2] ? `${x[1]}–${x[2]} tie` : `${nick(x[1] > x[2] ? r.a : r.b)} ${Math.max(x[1], x[2])}–${Math.min(x[1], x[2])}`}`);
        return `<rect x="${f(da)}" y="0" width="${f(Math.max(1, a - da))}" height="${H}"${ttAttr({ occhiello: String(p.y), titolo: avanti, linee })}/>`;
    }).join('');
    return `<svg class="rv-curva" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Who has been ahead, ${primo} to ${ultimo}. ${fraseSerie(r, g)}`)}">
        <defs><clipPath id="rv-su-${k}"><rect width="${W}" height="${f(z)}"/></clipPath><clipPath id="rv-giu-${k}"><rect y="${f(z)}" width="${W}" height="${f(H - z)}"/></clipPath></defs>
        <path class="rv-area rv-area--a" clip-path="url(#rv-su-${k})" d="${area}"/><path class="rv-area rv-area--b" clip-path="url(#rv-giu-${k})" d="${area}"/>
        <path class="rv-linea" d="${d}"/><line class="rv-zero" x1="${L}" x2="${W - R}" y1="${f(z)}" y2="${f(z)}"/><text class="rv-asse" x="${L - 8}" y="${f(z + 4)}" text-anchor="end">0</text>
        ${estremi}${tacche.map(y => `<text class="rv-asse" x="${f(X(y))}" y="${H - 4}" text-anchor="middle">${y}</text>`).join('')}
        ${punti.some(p => p.v > 0) ? zona(r.a, true) : ''}${punti.some(p => p.v < 0) ? zona(r.b, false) : ''}${momenti}<g class="rv-colonne">${colonne}</g></svg>`;
}

/** Le ultime dieci, dalla piu' recente. */
export function ultimeHTML(r, g) {
    return `<ol class="rv-ultime">${g.slice(-10).reverse().map(x => {
        const chi = x[1] > x[2] ? r.a : x[1] < x[2] ? r.b : '';
        return `<li>${chi ? logoNfl(chi) : '<i>Tie</i>'}<b>${Math.max(x[1], x[2])}–${Math.min(x[1], x[2])}</b><small>${x[0]}${x[4] ? ' playoffs' : ''}</small><small>${x[3] === 2 ? 'Neutral field' : `at ${esc(nick(x[3] ? r.b : r.a))}`}</small></li>`;
    }).join('')}</ol>`;
}

/** I tre numeri accanto alla storia. */
export function numeriHTML(r, g) {
    const po = conta(g, x => x[4]), dieci = conta(g.slice(-10)), n = po.a + po.b;
    const chi = (c) => (c.a === c.b ? `${c.a}–${c.b}` : `${nick(c.a > c.b ? r.a : r.b)} ${Math.max(c.a, c.b)}–${Math.min(c.a, c.b)}`);
    const larga = (i) => { const m = g.filter(x => (i ? x[2] - x[1] : x[1] - x[2]) > 0).sort((x, y) => Math.abs(y[1] - y[2]) - Math.abs(x[1] - x[2]) || y[0] - x[0])[0]; return m ? `${Math.max(m[1], m[2])}–${Math.min(m[1], m[2])}, ${m[0]}` : 'None'; };
    return `<dl class="rv-numeri"><div><dt>In the playoffs</dt><dd>${n ? esc(chi(po)) : 'Never met'}</dd></div><div><dt>Last ${Math.min(10, g.length)} games</dt><dd>${esc(chi(dieci))}</dd></div>
        <div><dt>Biggest ${esc(nick(r.a))} win</dt><dd>${larga(0)}</dd></div><div><dt>Biggest ${esc(nick(r.b))} win</dt><dd>${larga(1)}</dd></div></dl>`;
}

const giorno = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
/** La prossima partita gia' in calendario, o ''. */
export function prossima(r, n, oggi = new Date().toISOString().slice(0, 10)) {
    const p = (n || []).find(x => x[0] >= oggi);
    return p ? `Next game: ${giorno(p[0])}${p[2] === 2 ? ', neutral field' : `, at ${nick(p[2] ? r.b : r.a)}`}` : '';
}

/** La testata di una rivalita': la sciarpa intera, stesa. */
export const testataHTML = (r) => `<div class="rv-stesa" style="${colori(r)}"><span class="rv-meta rv-meta--a">${logo(r.a)}<b>${esc(nick(r.a))}</b></span><span class="rv-meta rv-meta--b"><b>${esc(nick(r.b))}</b>${logo(r.b)}</span></div>`;

export const momentiHTML = (r) => `<ol class="rv-momenti">${r.momenti.map(([y, chi, p, titolo, testo], i) => `<li><i>${i + 1}</i><div><h3>${esc(titolo)}</h3><p class="rv-quando">${y}, ${chi ? `${esc(nick(chi))} ${p}` : `${p} tie`}</p><p>${esc(testo)}</p></div></li>`).join('')}</ol>`;
