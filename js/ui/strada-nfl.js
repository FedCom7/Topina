/**
 * Pagina squadra NFL, Home: le previsioni ESPN. Non sono statistiche, quindi non
 * stanno in Stats. Due disegni, niente barre: le correnti dal record di oggi ai
 * cinque finali possibili (come i grafici di The Athletic), e il triangolo attacco / difesa / special
 * teams sopra quelli delle altre 31. CSS `.sf-*`, scritte `.fs-*`, numeri `.st-numeri`.
 */
import { testa, nick } from './hub-nfl.js?v=3';
import { ttAttr } from './tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { finaliStagione } from '../data/finali-stagione.js?v=3';

const stretto = () => matchMedia('(max-width: 600px)').matches;
const n1 = (v) => (+v).toFixed(1), meno = (v) => String(v).replace('-', '−');
const ord = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const perc = (x) => (x > 0 && x < .5 ? '<1%' : x >= 99.5 && x < 100 ? '>99%' : `${Math.round(x)}%`);
export const numeri = (v) => { const u = v.filter(Boolean); return u.length ? `<dl class="st-numeri">${u.map(([n, t, s]) => `<div><dd>${esc(n)}</dd><dt>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</dt></div>`).join('')}</dl>` : ''; };

/** Interi che sommano a 100: le due correnti e i cinque finali devono tornare fra loro. */
export function interi(v) {
    const t = v.reduce((x, y) => x + y, 0) || 1, q = v.map(x => x / t * 100), b = q.map(Math.floor);
    let manca = 100 - b.reduce((x, y) => x + y, 0);
    q.map((x, i) => [x - b[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (manca-- > 0) b[i]++; });
    return b;
}
export const scritta = (vero, n) => (vero > 0 && n < 1 ? '<1%' : vero < 99.99 && n > 99 ? '>99%' : `${n}%`);

/** Le quote vere dei cinque finali, dall'alto: totali ESPN, primo posto e prima scelta dalla simulazione. */
function finali(f, sim) {
    const po = f.probPlayoffs ?? 0, dv = Math.min(po, f.probDivision ?? 0), q = (x, y) => (y ? x / y : 0);
    const primo = dv * q(sim?.primo, sim?.division), prima = (100 - po) * q(sim?.prima, sim?.fuori);
    return [primo, dv - primo, po - dv, 100 - po - prima, prima];
}

/** Dal record di oggi due correnti, playoff e fuori, che si dividono nei cinque finali. */
export function correnti(v, record, anno, n) {
    const N = stretto(), W = N ? 360 : 1100, passo = N ? 74 : 98, H = passo * 5 + (N ? 0 : 6), T = N ? 64 : 88, cy = H / 2 - (N ? 6 : 4);
    const x0 = N ? 52 : 128, xm = N ? 150 : 480, x1 = N ? 246 : 860, d = N ? 24 : 42, i5 = interi(v), dentro = v[0] + v[1] + v[2], iDentro = i5[0] + i5[1] + i5[2];
    const alto = cy - T / 2, h = v.map(x => x / 100 * T), hp = dentro / 100 * T, slot = (i) => passo * (i + .5) - (N ? 8 : 10);
    // un nastro fra due altezze: bordi a esse, spessore costante
    const nastro = (xa, ya, xb, yb, s) => { const m = (xa + xb) / 2; return `M${n1(xa)} ${n1(ya)}C${n1(m)} ${n1(ya)} ${n1(m)} ${n1(yb)} ${n1(xb)} ${n1(yb)}v${n1(s)}C${n1(m)} ${n1(yb + s)} ${n1(m)} ${n1(ya + s)} ${n1(xa)} ${n1(ya + s)}Z`; };
    const filo = (xa, ya, xb, yb) => { const m = (xa + xb) / 2; return `<path class="sf-vuoto" d="M${n1(xa)} ${n1(ya)}C${n1(m)} ${n1(ya)} ${n1(m)} ${n1(yb)} ${n1(xb)} ${n1(yb)}"/>`; };
    const min = (x) => Math.max(x, 1.2), su = alto - d, giu = alto + hp + d;
    const NOMI = [['Division champ,', 'No. 1 seed + bye'], ['Division champ,', 'No. 2, 3 or 4 seed'], ['Wild card,', 'No. 5, 6 or 7 seed'], ['Pick No. 2–18', `${anno + 1} draft`], ['No. 1 pick', `${anno + 1} draft`]];
    const tronco = (q, ya, yb, c) => (q > 0 ? `<path d="${nastro(x0, ya, xm + 1.5, yb, min(q))}" fill="url(#sf-${c})"/>` : filo(x0, ya, xm, yb));
    let y = [su, giu], rami = '', testi = '';
    v.forEach((q, i) => {
        const lato = i < 3 ? 0 : 1, c = slot(i), s = h[i], ya = y[lato];
        rami += q > 0 ? `<path class="sf-${lato ? 'fuori' : 'dentro'}" d="${nastro(xm, ya, x1, c - min(s) / 2, min(s))}"/>` : filo(xm, ya, x1, c);
        y[lato] += s;
        const X = x1 + (N ? 7 : 18), b = c + (N ? 2 : 4);
        testi += `<g ${ttAttr({ occhiello: NOMI[i].join(' '), titolo: `${q > 0 && q < 100 ? n1(q) : Math.round(q)}%` })}><text x="${X}" y="${n1(b)}" class="sf-cifra sf-${lato ? 'fuori' : 'dentro'}">${esc(scritta(q, i5[i]))}</text><text x="${X}" y="${n1(b + (N ? 15 : 21))}" class="sf-voce">${NOMI[i][0]}</text><text x="${X}" y="${n1(b + (N ? 29 : 39))}" class="sf-voce">${NOMI[i][1]}</text></g>`;
    });
    const xt = x0 + (xm - x0) * (N ? .46 : .42), k = N ? 1 : 1.35, sopra = alto - d * .42 - 8, sotto = alto + T + d * .42 + 8;
    const freccia = (y, v) => `M${n1(xt - 5 * k)} ${n1(y)}h${n1(10 * k)}l${n1(-5 * k)} ${n1(v * 8 * k)}Z`;
    return `<svg class="fs-svg sf-correnti" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${n}, ${record}: ${iDentro}% make the playoffs, ${100 - iDentro}% out. ${NOMI.map((t, i) => `${t.join(' ')} ${i5[i]}%`).join('; ')}`)}">
        <defs>${['dentro', 'fuori'].map(c => `<linearGradient id="sf-${c}" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${xm}" y1="0" y2="0"><stop offset="0" class="sf-inizio"/><stop offset=".92" class="sf-stop-${c}"/></linearGradient>`).join('')}</defs>
        ${tronco(hp, alto, su, 'dentro')}${tronco(T - hp, alto + hp, giu, 'fuori')}${rami}
        <path class="sf-barra" d="M${x0 - 3} ${n1(alto)}v${T}"/>
        <text x="${x0 - (N ? 9 : 18)}" y="${n1(cy - (N ? 7 : 10))}" text-anchor="end" class="sf-voce">Record</text><text x="${x0 - (N ? 9 : 18)}" y="${n1(cy + (N ? 14 : 20))}" text-anchor="end" class="sf-record">${esc(record)}</text>
        <g class="sf-dentro"><path d="${freccia(sopra - 8 * k, 1)}"/><text x="${n1(xt)}" y="${n1(sopra - 14 * k)}" text-anchor="middle" class="sf-grande">${esc(scritta(dentro, iDentro))}</text><text x="${n1(xt)}" y="${n1(sopra - (N ? 48 : 70))}" text-anchor="middle" class="sf-titolo">Make playoffs</text></g>
        <g class="sf-fuori"><path d="${freccia(sotto + 8 * k, -1)}"/><text x="${n1(xt)}" y="${n1(sotto + (N ? 41 : 57))}" text-anchor="middle" class="sf-grande">${esc(scritta(100 - dentro, 100 - iDentro))}</text><text x="${n1(xt)}" y="${n1(sotto + (N ? 62 : 88))}" text-anchor="middle" class="sf-titolo">Out</text></g>${testi}</svg>`;
}

/** La frase: cosa e' gia' deciso, e il finale piu' probabile fra quelli aperti. */
export function fraseFinali(v, n) {
    const [primo, resto, wc, , prima] = v, po = primo + resto + wc, i5 = interi(v), iPo = i5[0] + i5[1] + i5[2];
    // le stesse cifre arrotondate del disegno
    const q = (x, n) => (x >= 99.5 ? 'almost certainly' : `${scritta(x, n)} of the time`);
    if (po <= 0) return prima >= 1 ? `The ${n} are out, and get the first pick ${q(prima, i5[4])}.` : `The ${n} are out of the playoffs.`;
    if (po >= 99.5) {
        const [x, t, k] = [[primo, 'the No. 1 seed', i5[0]], [resto, 'a division title', i5[1]], [wc, 'a wild card', i5[2]]].sort((a, b) => b[0] - a[0])[0];
        return `The ${n} are ${po >= 99.99 ? '' : 'all but '}in the playoffs, with ${t} ${q(x, k)}.`;
    }
    return po >= 50 ? `The ${n} make the playoffs ${q(po, iPo)}.` : `The ${n} miss the playoffs ${q(100 - po, 100 - iPo)}.`;
}

const ASSI = [['effOff', 'Offense', -90], ['effDef', 'Defense', 30], ['effSt', 'Special teams', 150]];
/** Un triangolo per squadra: vertice lontano = fase forte. */
function triangolo(lega, io, n) {
    const v = Object.entries(lega).map(([a, t]) => ({ a: canonAbbr(a), t })).filter(x => ASSI.every(([k]) => x.t[k] != null)), mio = v.find(x => x.a === io);
    if (!mio || v.length < 20) return '';
    const cx = 260, cy = 232, R = 172, punto = (q, ang) => [cx + R * q * Math.cos(ang * Math.PI / 180), cy + R * q * Math.sin(ang * Math.PI / 180)];
    const tetto = Math.max(...v.flatMap(x => ASSI.map(([k]) => x.t[k])));   // il bordo e' la fase migliore della lega
    const forma = (q) => `M${ASSI.map(([, , ang], i) => punto(q[i], ang).map(n1).join(' ')).join('L')}Z`, quota = (t) => ASSI.map(([k]) => Math.max(0, Math.min(1, t[k] / tetto)));
    const media = ASSI.map(([k]) => v.reduce((s, x) => s + x.t[k], 0) / v.length / tetto), rango = (k) => v.filter(x => x.t[k] > mio.t[k]).length + 1;
    const testi = ASSI.map(([k, nome, ang], i) => { const [x, y] = punto(1, ang), X = i ? (i === 1 ? 516 : 4) : cx, Y = i ? y + 34 : y - 34, anc = i ? (i === 1 ? 'end' : 'start') : 'middle'; return `<g ${ttAttr({ occhiello: nome, titolo: `${n1(mio.t[k])} out of 100`, righe: [['Rank', `${ord(rango(k))} of ${v.length}`], ['NFL average', n1(media[i] * tetto)]] })}><path class="fs-filo" d="M${cx} ${cy}L${n1(x)} ${n1(y)}"/><text x="${X}" y="${n1(Y)}" text-anchor="${anc}" class="fs-testo">${nome}</text><text x="${X}" y="${n1(Y + 23)}" text-anchor="${anc}" class="fs-num">${ord(rango(k))}<tspan class="fs-asse" dx="8">${n1(mio.t[k])}</tspan></text></g>`; }).join('');
    return `<figure class="sf-triangolo"><svg class="fs-svg" viewBox="0 0 520 390" role="img" aria-label="${esc(`${n}: ${ASSI.map(([k, nome]) => `${nome} ${ord(rango(k))}`).join(', ')}`)}">
        ${v.filter(x => x !== mio).map(x => `<path class="sf-altri" d="${forma(quota(x.t))}"/>`).join('')}<path class="sf-media" d="${forma(media)}"/><path class="sf-noi" d="${forma(quota(mio.t))}"/>${quota(mio.t).map((q, i) => { const [x, y] = punto(q, ASSI[i][2]); return `<circle class="sf-vertice" cx="${n1(x)}" cy="${n1(y)}" r="5"/>`; }).join('')}${testi}</svg></figure>`;
}

const recordDi = (live, io) => { const e = (live?.standings || []).flatMap(c => c.entries || []).find(x => x.abbr === io); return e ? `${e.wins ?? 0}–${e.losses ?? 0}${e.ties ? `–${e.ties}` : ''}` : ''; };
const inCorso = (f) => f?.probWinOut > 0 && f.probWinOut < 100 || ['probPlayoffs', 'probDivision', 'probTitle'].some(k => f?.[k] > 0 && f[k] < 100);

/** I due capitoli della Home; a stagione finita il primo sparisce e resta il giudizio.
 *  Il disegno arriva da `legaStrada`, quando la simulazione e' pronta. */
export function stradaHTML(live, abbr) {
    const f = live?.fpi, io = canonAbbr(abbr), n = nick(io);
    if (!f) return '';
    const corre = inCorso(f), tri = triangolo(live.fpiLega || {}, io, n);
    const giudizio = f.rank != null || tri ? `<section class="nh-cap">${testa('The power index', f.rank != null ? `ESPN has them ${ord(f.rank)} of 32.` : 'How strong ESPN thinks they are.')}
        <div class="sf-giudizio">${tri}<div>${numeri([f.fpi != null && [`${f.fpi > 0 ? '+' : ''}${meno(n1(f.fpi))}`, 'Expected margin against an average team'], f.winProb != null && [`${n1(f.winProb)}%`, 'Average win probability during games'], f.sosRank && [ord(f.sosRank), 'Hardest schedule so far'], corre && f.sosLeft && [ord(f.sosLeft), 'Hardest schedule left']])}
        ${tri ? '<p class="pm-note">The further a corner, the better that phase, from 0 to 100 and adjusted for the opponents. The thin triangles are the other 31 teams, the dashed one is the average.</p>' : ''}</div></div></section>` : '';
    return `${corre ? '<section class="nh-cap sf-finali" id="sf-finali"><div class="loading-state"><div class="spinner"></div></div></section>' : ''}${giudizio}`;
}

export async function legaStrada(box, live, abbr, year) {
    const c = box?.querySelector('#sf-finali'), f = live?.fpi, io = canonAbbr(abbr), n = nick(io), odds = live?.futures;
    if (!c || !f) return;
    const S = await finaliStagione(+year, live.fpiLega || {}).catch(e => { console.warn('[team page] simulazione', e); return null; });
    if (!c.isConnected) return;
    const pieno = numeri([f.projW != null && f.projL != null && S?.restano !== 0 && [`${Math.round(f.projW)}–${Math.round(f.projL)}`, 'Projected record'], S?.restano !== 0 && f.probWinOut != null && [perc(f.probWinOut), 'Win every game left'],
        ...(f.probPlayoffs > 0 ? [['probDivisional', 'Divisional round'], ['probConference', 'Conference final'], ['probSuperBowl', 'Super Bowl'], ['probTitle', 'Win it all']].map(([k, t]) => f[k] != null && [perc(f[k]), t, k === 'probTitle' && odds?.odds != null ? `${meno(odds.odds)} at ${odds.provider || 'the books'}` : '']) : [])]);
    // senza simulazione (calendario non arrivato) i due finali rari non si possono dire: niente disegno
    const vivo = S?.restano > 0 && f.probPlayoffs != null, v = vivo ? finali(f, S[io]) : null;
    const disegna = () => { c.innerHTML = `${testa('How it can end', v ? fraseFinali(v, n) : `What ESPN expects from the ${n}.`)}${v ? correnti(v, recordDi(live, io), +year, n) : ''}${pieno}
        <p class="pm-note">Chances from ESPN’s simulations. ${v ? `The No. 1 seed and the No. 1 pick come from playing the ${S.restano} games left in the league ${S.giri.toLocaleString('en-US')} times with ESPN’s ratings. Picks are by finish, before trades.` : ''}</p>`; };
    disegna();
    // telefono girato: il disegno cambia proporzioni
    const mq = matchMedia('(max-width: 600px)'), gira = () => (c.isConnected ? disegna() : mq.removeEventListener('change', gira));
    mq.addEventListener('change', gira);
}
