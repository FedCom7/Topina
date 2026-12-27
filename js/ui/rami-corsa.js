/**
 * Rooting guide, i due disegni sotto le correnti:
 *  - "This week": un albero. Ogni colonna e' una partita che conta, ogni ramo un risultato, l'altezza e' la probabilita' della squadra.
 *    I rami sono tutte le combinazioni; il piu' spesso e' il piu' probabile adesso. Le partite finite lasciano solo la strada presa.
 *  - "Every week": il caso migliore e il peggiore, partita dopo partita, fino all'ultima giornata.
 * A destra il minimo e il massimo ancora possibili e il punto dove siamo. Conti in data/scenari-nfl.js, CSS `.cp-rami` e `.rc-*`.
 */
import { nick, logoSvg } from './hub-nfl.js?v=3';
import { ttAttr } from './tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { METE, giocaCorsa, scenariCorsa, quotaCasa, primaDellaSettimana } from '../data/scenari-nfl.js?v=2';

const stretto = () => matchMedia('(max-width: 600px)').matches;
const n1 = (v) => (+v).toFixed(1);
export const perc = (x) => (x > 0 && x < .5 ? '<1%' : x > 99.5 && x < 100 ? '>99%' : `${Math.round(x)}%`);
export const COSA = { playoff: 'playoff', division: 'division', primo: 'No. 1 seed' };
const COLONNE = 5, APERTE = 4, PASSI = 10;   // partite nell'albero, quante al massimo ancora da finire, partite nell'altro disegno

/** Per chi tifare in ogni partita aperta: la meta piu' alta che la partita muove davvero decide da che parte stare. */
export function consigli(D, R, io) {
    return D.aperte.map(g => {
        const v = Object.fromEntries(METE.map(m => [m, R.leva(g.id, io, m)])), guida = METE.find(m => v[m]?.vera);
        if (!guida) return null;
        const chi = v[guida].h > v[guida].a ? 'h' : 'a', no = chi === 'h' ? 'a' : 'h';
        return { g, chi, guida, peso: Math.abs(v[guida].h - v[guida].a), v: Object.fromEntries(METE.map(m => [m, v[m] && { si: v[m][chi], no: v[m][no], vera: v[m].vera }])) };
    }).filter(Boolean).sort((x, y) => METE.indexOf(x.guida) - METE.indexOf(y.guida) || y.peso - x.peso);
}
const buona = (c) => (c.chi === 'h' ? c.g.home : c.g.away), cattiva = (c) => (c.chi === 'h' ? c.g.away : c.g.home);
const perData = (x, y) => new Date(x.g.date) - new Date(y.g.date);
/** Porta i numeri di pochi giri su quello grande scritto in pagina: tutto si sposta insieme, 0 e 100 restano fermi. */
const accorda = (vero, mio) => (x) => (mio > 0 && mio < 100 ? Math.min(100, Math.max(0, x + (vero - mio) * x * (100 - x) / (mio * (100 - mio)))) : x);

const passate = new WeakMap();
/** Le partite gia' finite questa settimana che contavano per la squadra. */
async function finite(D, io, meta, vivo) {
    if (!passate.has(D)) { const P = primaDellaSettimana(D); passate.set(D, P ? giocaCorsa(P, new Map(), () => true, 8000).then(R => ({ P, R })) : Promise.resolve(null)); }
    const x = await passate.get(D); if (!x || !vivo()) return [];
    return consigli(x.P, x.R, io).filter(c => c.g.finita != null && c.v[meta]?.vera).map(c => { const l = c.v[meta], giusto = l.si >= l.no; return { ...c, chi: giusto ? c.chi : c.chi === 'h' ? 'a' : 'h', finita: true }; });
}

async function albero(D, R, scelte, io, tutti, meta, vivo) {
    const aperte = tutti.filter(c => c.g.week === D.week && c.v[meta]?.vera).slice(0, APERTE);
    if (!aperte.length) return null;
    const gia = (await finite(D, io, meta, vivo)).slice(0, COLONNE - aperte.length); if (!vivo()) return null;
    const gare = [...gia.sort(perData), ...aperte.sort(perData)], K = gare.length, F = gia.length;
    const esito = (c, bene) => +((c.chi === 'h') === bene);
    const scenari = Array.from({ length: 1 << K }, (_, b) => new Map(gare.map((c, i) => [c.g.id, esito(c, !!(b >> (K - 1 - i) & 1))])));
    const val = await scenariCorsa(D, scelte, io, meta, scenari, { giri: Math.max(500, Math.round(12000 / (1 << K))), riaperte: new Set(gia.map(c => c.g.id)), vivo });
    if (!val) return null;
    const p = gare.map(c => { const h = quotaCasa(D, c.g); return c.chi === 'h' ? h : 1 - h; }), vero = gia.map(c => c.g.finita === esito(c, true));
    // il valore di un nodo: la media di cio' che viene dopo, pesata su quanto e' probabile adesso
    const valore = (d, b) => (d === K ? val[b] : p[d] * valore(d + 1, b << 1 | 1) + (1 - p[d]) * valore(d + 1, b << 1));
    const ora = vero.reduce((b, v) => b << 1 | +v, 0), giusto = accorda(R.sq[io][meta], valore(F, ora));
    const nodi = [];
    const visita = (d, b, q, padre) => {
        const n = { d, b, q, v: giusto(valore(d, b)), padre, bene: !!(b & 1), chiuso: q === 0 }; nodi.push(n);
        if (d < K && q > 0) for (const x of [1, 0]) visita(d + 1, b << 1 | x, q * (d < F ? +(vero[d] === !!x) : x ? p[d] : 1 - p[d]), n);
    };
    visita(0, 0, 1, null);
    return { gare, K, F, p, vero, nodi, ora: R.sq[io][meta] };
}

async function strada(D, R, scelte, io, tutti, meta, vivo) {
    const gare = tutti.filter(c => c.v[meta]?.vera).slice(0, PASSI).sort((x, y) => x.g.week - y.g.week || perData(x, y));
    if (!gare.length) return null;
    const fino = (k, bene) => new Map(gare.slice(0, k).map(c => [c.g.id, +((c.chi === 'h') === bene)]));
    const val = await scenariCorsa(D, scelte, io, meta, [new Map(), ...gare.map((_, i) => fino(i + 1, true)), ...gare.map((_, i) => fino(i + 1, false))], { giri: 600, vivo });
    if (!val) return null;
    const ora = R.sq[io][meta], giusto = accorda(ora, val[0]), K = gare.length, v = val.map(giusto);
    // a caso fortunato i pochi giri possono far scendere di un soffio la linea alta: non deve
    const su = [ora], giu = [ora]; for (let i = 1; i <= K; i++) { su.push(Math.max(su[i - 1], v[i])); giu.push(Math.min(giu[i - 1], v[K + i])); }
    return { gare, K, su, giu, ora };
}

/* ─── I disegni ─────────────────────────────────────────────────────────── */

function tela(valori, testa) {
    const N = stretto(), W = N ? 360 : 1100, H = N ? 330 : 380, x0 = N ? 12 : 44, x1 = N ? 276 : 930, su = testa + 16, giu = H - (N ? 26 : 34);
    let lo = Math.min(...valori), hi = Math.max(...valori); const manca = 12 - (hi - lo); if (manca > 0) { lo -= manca / 2; hi += manca / 2; }
    return { N, W, H, x0, x1, su, giu, y: (v) => giu - (v - lo) / (hi - lo) * (giu - su) };
}
/** La barra a destra: massimo, minimo e dove siamo, con le scritte che non si toccano. */
function estremi(T, max, min, ora) {
    const { N, x1, y } = T, a = y(max), b = y(min), o = y(ora), X = x1 + (N ? 12 : 24), aria = N ? 36 : 46;
    const su = T.su - 6, giu = T.giu + 8, yo = Math.min(Math.max(o, su + aria), giu - aria), ya = Math.max(su, Math.min(a, yo - aria)), yb = Math.min(giu, Math.max(b, yo + aria));
    const voce = (Y, v, t, c) => `<text x="${X}" y="${n1(Y + 6)}" class="rc-cifra ${c}">${perc(v)}</text><text x="${X}" y="${n1(Y + (N ? 20 : 25))}" class="rc-voce">${t}</text>`;
    return `<rect x="${x1 - 3}" y="${n1(a)}" width="6" height="${n1(Math.max(4, b - a))}" rx="3" fill="url(#rc-scala)"/><path class="rc-tacca" d="M${x1 - 9} ${n1(o)}h18"/>
        ${voce(ya, max, 'Best case', 'rc-su')}${voce(yo, ora, 'Right now', '')}${voce(yb, min, 'Worst case', 'rc-giu')}`;
}
const sfumature = '<defs><linearGradient id="rc-scala" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="rc-stop-su"/><stop offset="1" class="rc-stop-giu"/></linearGradient></defs>';

function alberoSVG(A, n, meta) {
    const testa = stretto() ? 64 : 84, T = tela(A.nodi.map(x => x.v), testa), { N, W, H, x0, x1, y } = T, { gare, K, F, p, vero, nodi, ora } = A;
    const X = (d) => x0 + (x1 - x0) * d / K, l = N ? 20 : 30, dentro = nodi.filter(x => x.d === K && x.q > 0).map(x => x.v);
    const nomi = (x) => { const v = []; for (let k = x; k.padre; k = k.padre) { const c = gare[k.d - 1]; v.unshift(nick(k.bene ? buona(c) : cattiva(c))); } return v; };
    const rami = [...nodi].filter(x => x.padre).sort((a, b) => a.q - b.q).map(x => {
        const xa = X(x.d - 1), xb = X(x.d), ya = y(x.padre.v), yb = y(x.v), m = (xa + xb) / 2, s = x.chiuso ? 1.2 : 1.2 + (N ? 6 : 9) * x.q;
        return `<path class="rc-ramo rc-${x.bene ? 'su' : 'giu'}${x.chiuso ? ' is-chiuso' : ''}" d="M${n1(xa)} ${n1(ya)}C${n1(m)} ${n1(ya)} ${n1(m)} ${n1(yb)} ${n1(xb)} ${n1(yb)}" style="stroke-width:${n1(s)}${x.chiuso ? '' : `;opacity:${(.28 + .72 * Math.sqrt(x.q)).toFixed(2)}`}"/>`;
    }).join('');
    const punti = nodi.filter(x => x.padre).map(x => `<g${ttAttr({ occhiello: `${nomi(x).join(', ')} win`, titolo: `${perc(x.v)} ${COSA[meta]}`, righe: [[x.chiuso ? 'Did not happen' : x.d <= F ? 'Already decided' : 'How likely', x.chiuso || x.d <= F ? '' : perc(x.q * 100)]] })}><circle cx="${n1(X(x.d))}" cy="${n1(y(x.v))}" r="11" fill="transparent"/><circle class="rc-punto rc-${x.bene ? 'su' : 'giu'}${x.chiuso ? ' is-chiuso' : ''}" cx="${n1(X(x.d))}" cy="${n1(y(x.v))}" r="${N ? 2.4 : 3.4}"/></g>`).join('');
    const teste = gare.map((c, i) => {
        const x = (X(i) + X(i + 1)) / 2, live = c.g.state === 'in' && !c.finita, fine = c.finita, a = N ? 11 : 17, tri = N ? 3 : 4.5;
        const lato = (sq, dx, su, spento) => `<g${spento ? ' opacity=".3"' : ''}><path class="rc-${su ? 'su' : 'giu'}" d="M${n1(x + dx - tri)} ${su ? tri + 3 : 3}h${tri * 2}l${-tri} ${su ? -tri - 3 : tri + 3}Z"/>${logoSvg(sq, x + dx - l / 2, N ? 11 : 13, l)}</g>`;
        const sotto = fine ? 'Final' : `${perc(p[i] * 100)}`, nota = fine ? '' : live ? (c.g.punti ? `${c.g.punti[c.chi]}–${c.g.punti[c.chi === 'h' ? 'a' : 'h']}, ${c.g.tempo}` : 'Playing now') : oraItaliana(c.g.date);
        return `<g${ttAttr({ occhiello: fine ? 'Final' : nota, titolo: fine ? `The ${nick(vero[i] ? buona(c) : cattiva(c))} won` : `${nick(buona(c))} ${perc(p[i] * 100)} to win`, righe: [['Cheer for', nick(buona(c))], ['Against', nick(cattiva(c))]] })}>${lato(buona(c), -a, true, fine && !vero[i])}${lato(cattiva(c), a, false, fine && vero[i])}
            <text x="${n1(x)}" y="${N ? 45 : 60}" text-anchor="middle" class="rc-quota${live ? ' is-live' : ''}">${sotto}</text>${N ? (live ? `<text x="${n1(x)}" y="58" text-anchor="middle" class="rc-live">Live</text>` : '') : `<text x="${n1(x)}" y="77" text-anchor="middle" class="rc-voce">${esc(nota)}</text>`}</g>`;
    }).join('');
    const qui = nodi.find(x => x.d === F && x.q > 0), inizio = nodi[0];
    return `<svg class="fs-svg rc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${n}, ${COSA[meta]} chances: ${perc(ora)} now, between ${perc(Math.min(...dentro))} and ${perc(Math.max(...dentro))} after these games`)}">${sfumature}
        <path class="rc-ora" d="M${n1(X(F))} ${n1(y(ora))}H${x1}"/>${rami}${punti}${teste}
        ${F ? `<circle class="rc-inizio" cx="${x0}" cy="${n1(y(inizio.v))}" r="4"/><text x="${x0 - (N ? 8 : 4)}" y="${n1(y(inizio.v) + (inizio.v >= ora ? -14 : 24))}" class="rc-voce">${N ? '' : 'Started at '}${perc(inizio.v)}</text>` : ''}
        <circle class="rc-qui" cx="${n1(X(F))}" cy="${n1(y(qui.v))}" r="${N ? 5 : 7}"/>${estremi(T, Math.max(...dentro), Math.min(...dentro), ora)}</svg>`;
}

function stradaSVG(S, n, meta) {
    const testa = stretto() ? 40 : 56, T = tela([...S.su, ...S.giu], testa), { N, W, H, x0, x1, su, giu, y } = T, { gare, K, ora } = S;
    const X = (i) => x0 + (x1 - x0) * i / K, l = N ? 19 : 32, linea = (v) => v.map((q, i) => `${n1(X(i))} ${n1(y(q))}`);
    const settimane = [...new Set(gare.map(c => c.g.week))].map(w => ({ w, da: gare.findIndex(c => c.g.week === w), a: gare.findLastIndex(c => c.g.week === w) + 1 }));
    return `<svg class="fs-svg rc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${n}, ${COSA[meta]} chances game by game: best case ${perc(S.su[K])}, worst case ${perc(S.giu[K])}, ${perc(ora)} now`)}">${sfumature}
        ${settimane.map(({ w, da, a }, i) => `${i ? `<path class="rc-confine" d="M${n1(X(da))} ${su - 8}V${giu + 8}"/>` : ''}<text x="${n1((X(da) + X(a)) / 2)}" y="${H - 4}" text-anchor="middle" class="rc-voce">${N && a - da < 2 ? `W${w}` : `Week ${w}`}</text>`).join('')}
        <path class="rc-area" fill="url(#rc-scala)" d="M${linea(S.su).join('L')}L${linea(S.giu).reverse().join('L')}Z"/><path class="rc-ora" d="M${x0} ${n1(y(ora))}H${x1}"/>
        <path class="rc-riga rc-su" d="M${linea(S.su).join('L')}"/><path class="rc-riga rc-giu" d="M${linea(S.giu).join('L')}"/>
        ${gare.map((c, i) => { const x = X(i + 1); return `<g${ttAttr({ occhiello: `After ${nick(c.g.away)} at ${nick(c.g.home)}, Week ${c.g.week}`, titolo: `Cheer for the ${nick(buona(c))}`, righe: [['All good so far', perc(S.su[i + 1])], ['All bad so far', perc(S.giu[i + 1])], ['This game alone', `${perc(c.v[meta].no)} or ${perc(c.v[meta].si)}`]] })}><rect x="${n1((X(i) + x) / 2)}" y="0" width="${n1((x1 - x0) / K)}" height="${giu}" fill="transparent"/>${logoSvg(buona(c), x - l / 2, N ? 8 : 6, l)}<circle class="rc-punto rc-su" cx="${n1(x)}" cy="${n1(y(S.su[i + 1]))}" r="${N ? 2.6 : 4}"/><circle class="rc-punto rc-giu" cx="${n1(x)}" cy="${n1(y(S.giu[i + 1]))}" r="${N ? 2.6 : 4}"/></g>`; }).join('')}
        <circle class="rc-qui" cx="${x0}" cy="${n1(y(ora))}" r="${N ? 5 : 7}"/>${estremi(T, S.su[K], S.giu[K], ora)}</svg>`;
}

/** Il capitoletto intero, o '' se non c'e' niente da disegnare; null se nel frattempo e' cambiato qualcosa. */
export async function ramiHTML(D, R, scelte, io, vista, vivo) {
    const n = nick(io), tutti = consigli(D, R, io), meta = METE.find(m => tutti.some(c => c.v[m]?.vera));
    if (!COSA[meta]) return '';
    const conta = tutti.filter(c => c.v[meta]?.vera), ora = conta.some(c => c.g.week === D.week), dopo = conta.some(c => c.g.week > D.week);
    const quale = vista === 'tutte' ? (dopo ? 'tutte' : 'settimana') : ora ? 'settimana' : 'tutte';
    const pillole = ora && dopo ? `<div class="an-avg-toggle" role="group">${[['settimana', `Week ${D.week}`], ['tutte', 'Every week']].map(([k, l]) => `<button type="button" class="an-avg-pill${k === quale ? ' active' : ''}" data-cp-rami-vista="${k}" aria-pressed="${k === quale}">${l}</button>`).join('')}</div>` : '';
    const capo = (titolo, sotto) => `<div class="rc-capo"><div><h3>${esc(titolo)}</h3><p class="cp-spiega">${esc(sotto)}</p></div>${pillole}</div>`;
    if (quale === 'tutte') {
        const S = await strada(D, R, scelte, io, tutti, meta, vivo); if (!vivo()) return null; if (!S) return '';
        const quando = (v, vale) => { const i = v.findIndex(vale); return i > 0 ? S.gare[i - 1].g.week : null; }, dentro = quando(S.su, x => x > 99.5), via = quando(S.giu, x => x < .5);
        const [si, no] = { playoff: ['all but in', 'out'], division: ['title all but won', 'title gone'], primo: ['No. 1 all but won', 'No. 1 gone'] }[meta];
        const titolo = `Best case: ${dentro ? `${si} by Week ${dentro}` : `up to ${perc(S.su[S.K])}`}. Worst case: ${via ? `${no} by Week ${via}` : `down to ${perc(S.giu[S.K])}`}.`;
        return `${capo(titolo, `The ${n}’ ${COSA[meta]} chances after each game that matters. Top line: everything goes right. Bottom line: everything goes wrong.`)}${stradaSVG(S, n, meta)}`;
    }
    const A = await albero(D, R, scelte, io, tutti, meta, vivo); if (!vivo()) return null; if (!A) return '';
    const foglie = A.nodi.filter(x => x.d === A.K && x.q > 0).map(x => x.v), live = A.gare.some(c => !c.finita && c.g.state === 'in'), quante = A.K - A.F;
    return `${capo(`Week ${D.week} can still end between ${perc(Math.min(...foglie))} and ${perc(Math.max(...foglie))}`, `Every way ${quante === 1 ? 'the game that matters' : `the ${quante} games that matter`} to the ${n} can end. Thicker lines are more likely${live ? ', and they move with the live scores' : ''}.`)}${alberoSVG(A, n, meta)}`;
}
