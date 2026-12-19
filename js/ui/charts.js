/**
 * Forme di grafico condivise.
 *
 * Il sito ha già un linguaggio grafico — SVG inline, griglia appena accennata,
 * etichette dirette a fine serie invece della legenda, callout che spiegano il
 * punto saliente — ma finora viveva come funzioni locali dentro le singole
 * sezioni, con `niceTicks` duplicata quattro volte. Questo modulo è la casa
 * condivisa di quelle forme, scritte una volta e parametriche.
 *
 * Contratto uguale per tutte: prendono dati piatti, restituiscono una STRINGA
 * HTML con l'SVG dentro, e i tooltip sono `<title>` nativi — nessun JS di
 * hydration da ricordarsi dopo l'inserimento nel DOM.
 *
 * Le classi sono quelle già globali in css/main.css: `an-svg`, `an-gridline`,
 * `an-tick`, `an-endlabel`, `an-leader`, più `pp-wf-*` per il waterfall e
 * `ts-rdot-*` per il dot plot, riusate invece di duplicarne l'aspetto.
 *
 * Le sezioni che avevano già la loro copia (draftgrade-team, player-page,
 * nfl-team-page) non sono state toccate: migrarle è un lavoro a sé.
 */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const num = (v) => Number.parseFloat(v) || 0;

/* ── Ciambella / sunburst ─────────────────────────────────────────────
 * Geometria pura: le classi arrivano da fuori, così la stessa primitiva serve
 * l'anello delle quote in Projections e quello della pagina squadra NFL senza
 * che i due divergano. Stavano dentro projections.js come funzioni locali.
 */

/** Punto sul cerchio: 0° = ore 12, in senso orario. */
export function donutPoint(cx, cy, r, deg) {
    const rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/** Settore di corona circolare (donut segment) da startDeg a endDeg. */
export function donutSeg(cx, cy, rIn, rOut, startDeg, endDeg, cls, title) {
    if (endDeg - startDeg <= 0.05) return '';
    // 359.99 e non 360: un arco che torna al punto di partenza non viene reso
    const end = Math.min(endDeg, startDeg + 359.99);
    const large = end - startDeg > 180 ? 1 : 0;
    const a = donutPoint(cx, cy, rOut, startDeg), b = donutPoint(cx, cy, rOut, end);
    const c = donutPoint(cx, cy, rIn, end), d = donutPoint(cx, cy, rIn, startDeg);
    const p = (v) => v.toFixed(2);
    return `<path class="${cls}" d="M ${p(a.x)} ${p(a.y)} A ${rOut} ${rOut} 0 ${large} 1 ${p(b.x)} ${p(b.y)} L ${p(c.x)} ${p(c.y)} A ${rIn} ${rIn} 0 ${large} 0 ${p(d.x)} ${p(d.y)} Z"><title>${title}</title></path>`;
}

/** Etichetta diretta fuori dall'anello: nome sopra, valore in grassetto sotto. */
export function donutLabel(cx, cy, r, deg, name, value, cls = '', valCls = '') {
    const p = donutPoint(cx, cy, r, deg);
    const right = p.x >= cx;
    const anchor = right ? 'start' : 'end';
    const x = (p.x + (right ? 4 : -4)).toFixed(1);
    return `
    <text x="${x}" y="${(p.y - 3).toFixed(1)}" class="${cls}" text-anchor="${anchor}">${name}</text>
    <text x="${x}" y="${(p.y + 9).toFixed(1)}" class="${valCls}" text-anchor="${anchor}">${value}</text>`;
}

/** Tick "belli" (1, 2, 5 × 10^n) che coprono l'intervallo. */
export function niceTicks(min, max, count = 4) {
    const span = max - min || 1;
    const step = Math.pow(10, Math.floor(Math.log10(span / count)));
    const err = span / count / step;
    const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    const s = mult * step;
    const lo = Math.floor(min / s) * s;
    const hi = Math.ceil(max / s) * s;
    const out = [];
    for (let v = lo; v <= hi + 1e-9; v += s) out.push(v);
    return out;
}

/**
 * Colore di tratto leggibile sul fondo scuro.
 *
 * Due dei quattro colori squadra sono molto scuri (#800020, #1c4750): usati tali
 * e quali su fondo nero il tratto sparisce. Si schiariscono verso il bianco solo
 * per il disegno, lasciando intatta l'identità.
 */
export const inkFor = (colore) => `color-mix(in srgb, ${colore || 'var(--accent-red)'} 68%, white 32%)`;

/** Legenda a chiavi colorate: obbligatoria da due serie in su. */
export function legend(voci) {
    if (!voci?.length) return '';
    return `<div class="an-chart-legend">${voci.map(v => `
        <span class="an-legend-item"><i class="an-legend-key" style="background:${v.color}"></i>${esc(v.name)}</span>`).join('')}</div>`;
}

/**
 * Dumbbell: due valori sullo stesso asse, uniti da un segmento.
 *
 * `rows`: [{ label, a, b, tip, meta }] — `a` e `b` sono i due valori da
 * confrontare; `meta` è una scritta incolonnata a destra (i valori per esteso,
 * quando leggerli conta quanto vederli).
 * `opts`: { a: {name, color}, b: {name, color}, fmt, unit, width, labelW, rightW }
 *
 * Il segmento prende il colore di chi è avanti, così la direzione si legge
 * prima ancora dei numeri; a destra lo scarto con il segno.
 *
 * L'asse regge anche valori negativi (es. VORP sotto al replacement): parte
 * da 0 quando tutti i dati sono ≥0 come prima, si allarga verso il negativo
 * solo se serve davvero.
 */
export function dumbbell(rows, opts = {}) {
    // `vuoto: true` = riga senza dato (giornata da giocare): resta il suo posto
    const righe = (rows || []).filter(r => r && (r.vuoto || r.a != null || r.b != null));
    const piene = righe.filter(r => !r.vuoto);
    if (!piene.length) return '';

    const fmt = opts.fmt || ((v) => (Math.round(v * 10) / 10).toFixed(1));
    const inkA = inkFor(opts.a?.color);
    const inkB = inkFor(opts.b?.color);
    const W = opts.width || 860;
    const L = opts.labelW || 74;
    const R = opts.rightW || 68;
    const T = 12;
    const rowH = opts.rowH || 30;
    const bottom = T + righe.length * rowH;
    const H = bottom + 30;

    // l'asse parte da 0 nel caso comune (tutti i valori ≥0, il min(0,…) non
    // sposta nulla), ma si apre verso il negativo quando serve — un valore
    // sotto lo zero altrimenti finiva fuori dal plot, addosso all'etichetta
    // di riga a sinistra.
    const minimo = Math.min(0, ...piene.flatMap(r => [num(r.a), num(r.b)]));
    const massimo = Math.max(...piene.flatMap(r => [num(r.a), num(r.b)]), 1);
    // `min`: il dumbbell codifica POSIZIONI, non lunghezze, quindi partire da un
    // valore diverso da zero non inganna — e a volte serve: con punti fatti e
    // subiti tutti intorno a 2000, un asse da zero schiaccia i quattro segmenti
    // in un pixel e non si vede più niente.
    const ticks = niceTicks(opts.min ?? 0, massimo);
    const xMin = ticks[0];
    const xMax = ticks[ticks.length - 1] || 1;
    const plotW = W - L - R;
    const xx = (v) => L + ((num(v) - xMin) / ((xMax - xMin) || 1)) * plotW;

    const grid = ticks.map(v => `
        <line x1="${xx(v).toFixed(1)}" y1="${T}" x2="${xx(v).toFixed(1)}" y2="${bottom}" class="an-gridline"/>
        <text x="${xx(v).toFixed(1)}" y="${H - 11}" class="an-tick" text-anchor="middle">${fmt(v)}</text>`).join('');

    const corpi = righe.map((r, i) => {
        const yc = T + i * rowH + rowH / 2;
        const cls = r.oro ? 'an-tick an-tick--po' : 'an-tick';
        if (r.vuoto) {
            return `
        <text x="${L - 12}" y="${yc + 4}" class="${cls}" text-anchor="end">${esc(r.label)}</text>
        <rect x="${L}" y="${yc - 6}" width="${plotW}" height="12" rx="6" class="an-vuota"/>`;
        }
        const va = num(r.a), vb = num(r.b);
        const avanti = va >= vb ? inkA : inkB;
        const d = va - vb;
        const segno = d > 0 ? '+' : '';
        const fine = Math.max(xx(va), xx(vb));
        return `
        <g class="an-dumb">
            <title>${esc(r.tip || r.label)} — ${esc(opts.a?.name || 'A')} ${fmt(va)}, ${esc(opts.b?.name || 'B')} ${fmt(vb)}</title>
            <line x1="${xx(va).toFixed(1)}" y1="${yc}" x2="${xx(vb).toFixed(1)}" y2="${yc}"
                  stroke="${avanti}" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>
            <circle cx="${xx(va).toFixed(1)}" cy="${yc}" r="5" fill="${inkA}" stroke="#000" stroke-width="1.5"/>
            <circle cx="${xx(vb).toFixed(1)}" cy="${yc}" r="5" fill="${inkB}" stroke="#000" stroke-width="1.5"/>
            <text x="${L - 12}" y="${yc + 4}" class="${cls}" text-anchor="end">${esc(r.label)}</text>
            <text x="${(fine + 10).toFixed(1)}" y="${yc + 4}" class="an-endlabel"
                  fill="${d === 0 ? 'var(--text-muted)' : avanti}">${d === 0 ? '=' : segno + fmt(d)}</text>
            ${r.meta ? `<text x="${W - 8}" y="${yc + 4}" class="an-tick" text-anchor="end">${esc(r.meta)}</text>` : ''}
        </g>`;
    }).join('');

    return `
    ${legend([opts.a, opts.b].filter(s => s?.name).map(s => ({ name: s.name, color: inkFor(s.color) })))}
    <div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg${W > 640 ? ' an-svg--wide' : ''}">${grid}${corpi}</svg></div>`;
}

/**
 * Waterfall: da zero al totale, un passo per voce.
 *
 * `steps`: [{ label, d, tip, vuoto }] — `d` è il contributo, con segno.
 *   `vuoto: true` = colonna senza dato (giornata non ancora giocata): resta il
 *   suo posto sull'asse, senza barra, e il livello prosegue tratteggiato.
 * `opts`: { totalLabel, fmt, width, barW, extra, extraLabel }
 *   - `barW` tetto alla larghezza delle colonne (42 di base): con tante voci su
 *     un grafico largo restano sottili;
 *   - `extra`: colonne DOPO il totale, ognuna dallo zero e fuori dal conto
 *     (stessa forma di `steps`). Servono ai playoff, che si mostrano ma non si
 *     sommano alla stagione; `extraLabel` mette sopra di loro la graffa oro
 *     della striscia del record in Analysis, con la sua scritta.
 *
 * Serve a rispondere a "come si è formato questo numero": ogni colonna dice
 * quanto ha aggiunto o tolto quella voce, e l'ultima è il risultato.
 */
export function waterfall(steps, opts = {}) {
    const passi = (steps || []).filter(s => s && (s.vuoto || Number.isFinite(num(s.d))));
    if (!passi.some(s => !s.vuoto)) return '';
    const extra = (opts.extra || []).filter(s => s && (s.vuoto || Number.isFinite(num(s.d))));

    const fmt = opts.fmt || ((v) => (Math.round(v * 10) / 10).toFixed(1));
    const cats = [...passi.map(s => s.label), opts.totalLabel || 'Total', ...extra.map(s => s.label)];
    const n = cats.length;
    const W = opts.width || Math.max(360, 60 + n * 62);
    const conGraffa = extra.length && opts.extraLabel;
    const H = 236 + (conGraffa ? 24 : 0);
    const M = { l: 42, r: 16, t: conGraffa ? 50 : 26, b: 58 };
    const plotW = W - M.l - M.r, plotH = H - M.t - M.b;

    // il cammino tocca valori sopra e sotto lo zero: l'asse deve contenerli
    let cum = 0;
    const cammino = passi.map(s => { if (!s.vuoto) cum += num(s.d); return cum; });
    const totale = cum;
    const valoriExtra = extra.filter(s => !s.vuoto).map(s => num(s.d));
    const lo = Math.min(0, ...cammino, ...valoriExtra);
    const hi = Math.max(0, ...cammino, ...valoriExtra);
    const ticks = niceTicks(lo, hi);
    const yLo = ticks[0], yHi = ticks[ticks.length - 1];
    const span = (yHi - yLo) || 1;
    const y = (v) => M.t + (1 - (v - yLo) / span) * plotH;
    const bw = Math.min(opts.barW || 42, (plotW / n) * 0.62);
    const cx = (i) => M.l + (i + 0.5) * (plotW / n);

    const grid = ticks.map(v => `
        <line x1="${M.l}" y1="${y(v).toFixed(1)}" x2="${M.l + plotW}" y2="${y(v).toFixed(1)}" class="an-gridline"/>
        <text x="${M.l - 6}" y="${(y(v) + 3).toFixed(1)}" class="an-tick" text-anchor="end">${fmt(v)}</text>`).join('');
    const zero = `<line x1="${M.l}" y1="${y(0).toFixed(1)}" x2="${M.l + plotW}" y2="${y(0).toFixed(1)}"
                        stroke="var(--text-muted)" stroke-width="1" opacity="0.5"/>`;

    const colonna = (xi, da, a, s, cls) => {
        const d = a - da;
        const su = d >= 0;
        const yTop = Math.min(y(da), y(a));
        const h = Math.max(1.5, Math.abs(y(da) - y(a)));
        let out = `<rect x="${(xi - bw / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}"
                          height="${h.toFixed(1)}" rx="2" class="pp-wf-step pp-wf-step--${su ? 'up' : 'down'}${cls}">
            <title>${esc(s.tip || s.label)} — ${su ? '+' : ''}${fmt(d)}</title></rect>`;
        if (Math.abs(d) > 0.05) {
            out += `<text x="${xi.toFixed(1)}" y="${(yTop - 6).toFixed(1)}"
                              class="pp-wf-lbl pp-wf-lbl--${su ? 'up' : 'down'}" text-anchor="middle">${su ? '+' : ''}${fmt(d)}</text>`;
        }
        return out;
    };

    const parti = [];
    let corrente = 0;
    passi.forEach((s, i) => {
        const da = corrente, a = corrente + (s.vuoto ? 0 : num(s.d));
        const xi = cx(i);
        // il tratteggio porta il livello da una colonna all'altra; su una
        // colonna vuota la attraversa
        if (i > 0) {
            parti.push(`<line x1="${(cx(i - 1) + bw / 2).toFixed(1)}" y1="${y(da).toFixed(1)}"
                              x2="${(xi + (s.vuoto ? bw / 2 : -bw / 2)).toFixed(1)}" y2="${y(da).toFixed(1)}" class="pp-wf-conn"/>`);
        }
        if (!s.vuoto) parti.push(colonna(xi, da, a, s, ''));
        corrente = a;
    });

    const it = passi.length;
    const xt = cx(it);
    const yTot = Math.min(y(0), y(totale));
    parti.push(`<line x1="${(cx(it - 1) + bw / 2).toFixed(1)}" y1="${y(totale).toFixed(1)}"
                      x2="${(xt - bw / 2).toFixed(1)}" y2="${y(totale).toFixed(1)}" class="pp-wf-conn"/>`);
    parti.push(`<rect x="${(xt - bw / 2).toFixed(1)}" y="${yTot.toFixed(1)}" width="${bw.toFixed(1)}"
                      height="${Math.max(1.5, Math.abs(y(0) - y(totale))).toFixed(1)}" rx="2" class="pp-wf-actual">
        <title>${esc(opts.totalLabel || 'Total')} ${fmt(totale)}</title></rect>`);
    parti.push(`<text x="${xt.toFixed(1)}" y="${(yTot - 6).toFixed(1)}" class="pp-wf-lbl pp-wf-lbl--actual"
                      text-anchor="middle">${totale >= 0 ? '+' : ''}${fmt(totale)}</text>`);

    // le colonne fuori conto: ognuna dallo zero
    extra.forEach((s, k) => {
        if (!s.vuoto) parti.push(colonna(cx(it + 1 + k), 0, num(s.d), s, ' pp-wf-step--extra'));
    });
    if (conGraffa) {
        const passoX = plotW / n;
        const x1 = cx(it + 1) - passoX / 2 + 4, x2 = cx(n - 1) + passoX / 2 - 4, mx = (x1 + x2) / 2;
        const b = M.t - 14;
        parti.push(`<path d="M${x1.toFixed(1)},${b} Q${x1.toFixed(1)},${b - 5} ${(x1 + 5).toFixed(1)},${b - 5} L${(mx - 5).toFixed(1)},${b - 5} Q${mx.toFixed(1)},${b - 5} ${mx.toFixed(1)},${b - 10} Q${mx.toFixed(1)},${b - 5} ${(mx + 5).toFixed(1)},${b - 5} L${(x2 - 5).toFixed(1)},${b - 5} Q${x2.toFixed(1)},${b - 5} ${x2.toFixed(1)},${b}"
                          fill="none" class="pp-wf-graffa"/>
            <text x="${mx.toFixed(1)}" y="${b - 14}" class="pp-wf-graffa-lbl" text-anchor="middle">${esc(opts.extraLabel)}</text>`);
    }

    const xlabels = cats.map((c, i) => `<text x="${cx(i).toFixed(1)}" y="${H - M.b + 16}" class="pp-wf-xlbl${i > it ? ' pp-wf-xlbl--extra' : ''}"
        text-anchor="end" transform="rotate(-32 ${cx(i).toFixed(1)} ${H - M.b + 16})">${esc(c)}</text>`).join('');

    return `<div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg an-svg--wide">${grid}${zero}${parti.join('')}${xlabels}</svg></div>`;
}

/**
 * Dot plot rispetto a un riferimento: una riga per voce, la linea tratteggiata
 * al centro è il valore atteso, il punto dice di quanto ci si è discostati.
 *
 * `rows`: [{ label, value, ref, tip, meta }]
 * `opts`: { axisLabel, fmt, maxRatio } — `maxRatio` è lo scarto che tocca il
 * bordo (default 1 = il doppio o lo zero della media).
 *
 * È HTML/CSS, non SVG, come gli altri dot plot del sito: riusa `ts-rdot-*`.
 */
export function dotPlot(rows, opts = {}) {
    const righe = (rows || []).filter(r => r && Number.isFinite(num(r.value)));
    if (!righe.length) return '';
    const fmt = opts.fmt || ((v) => (Math.round(v * 10) / 10).toFixed(1));
    const maxRatio = opts.maxRatio || 1;

    const corpo = righe.map(r => {
        const rif = num(r.ref);
        // scarto relativo, tagliato ai bordi: 0.5 = sul riferimento
        const scarto = rif > 0 ? (num(r.value) - rif) / rif : (num(r.value) > 0 ? maxRatio : 0);
        const g = Math.max(0, Math.min(1, 0.5 + (scarto / maxRatio) / 2));
        const su = num(r.value) >= rif;
        const pos = (g * 100).toFixed(1);
        const left = su ? 50 : g * 100;
        const larg = Math.abs(g * 100 - 50);
        return `
        <div class="ts-rankrow ts-rdot ${su ? 'ts-rdot--up' : 'ts-rdot--down'}" title="${esc(r.tip || '')}">
            <span class="ts-rankl">${esc(r.label)}</span>
            <span class="ts-ranktrack ts-rdot-track">
                <span class="ts-rdot-avg"></span>
                <span class="ts-rdot-fill" style="left:${left.toFixed(1)}%;width:${larg.toFixed(1)}%"></span>
                <span class="ts-rdot-pt" style="left:${pos}%"></span>
            </span>
            <span class="ts-rankv">${fmt(num(r.value))}${r.meta ? ` <small>${esc(r.meta)}</small>` : ''}</span>
        </div>`;
    }).join('');

    return `<div class="ts-ranks ts-rdots">
        <div class="ts-rdot-axis"><span></span><span class="ts-rdot-axislbl">${esc(opts.axisLabel || 'average')}</span><span></span></div>
        ${corpo}
    </div>`;
}

/**
 * Linee con etichetta diretta a fine serie — niente legenda, il nome sta dove
 * finisce la linea, spostato in verticale quando due si accavallerebbero.
 *
 * `series`: [{ name, color, lead, values: [{ x, y, tip }] }] — `x` numerico.
 *   `labelSide: 'left' | 'right'` forza il lato dell'etichetta.
 * `opts`: { width, height, xTick(v), yFmt(v), points, callout: { x, y, text, sub } }
 *
 * Con `lead: true` la serie è la protagonista: tratto pieno e nome acceso, le
 * altre restano contesto grigio.
 *
 * Con `opts.points: true` ogni voce di ogni serie prende un pallino (più il
 * `tip` come tooltip nativo, se c'è) — per quando l'asse X non è un tempo
 * continuo ma un elenco di voci reali (un giocatore per rank, per esempio):
 * lì la linea da sola dice la forma ma nasconde le singole voci.
 */
export function multiLine(series, opts = {}) {
    const serie = (series || []).filter(s => s?.values?.length);
    if (!serie.length) return '';

    const W = opts.width || 880;
    const H = opts.height || 300;
    // Il margine destro ospita le etichette a fine linea: con nomi lunghi
    // ("Capi dei Pianeti") 96px non bastano e il testo viene tagliato via.
    const M = { l: 44, r: opts.marginRight || 96, t: 16, b: 34 };
    const plotW = W - M.l - M.r, plotH = H - M.t - M.b;
    const yFmt = opts.yFmt || ((v) => String(Math.round(v)));

    const xs = serie.flatMap(s => s.values.map(v => num(v.x)));
    const ys = serie.flatMap(s => s.values.map(v => num(v.y)));
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    const ticks = niceTicks(Math.min(0, ...ys), Math.max(...ys, 1));
    const yLo = ticks[0], yHi = ticks[ticks.length - 1];
    const x = (v) => M.l + (xMax > xMin ? (num(v) - xMin) / (xMax - xMin) : 0.5) * plotW;
    const y = (v) => M.t + (1 - (num(v) - yLo) / ((yHi - yLo) || 1)) * plotH;

    const grid = ticks.map(v => `
        <line x1="${M.l}" y1="${y(v).toFixed(1)}" x2="${M.l + plotW}" y2="${y(v).toFixed(1)}" class="an-gridline"/>
        <text x="${M.l - 8}" y="${(y(v) + 3).toFixed(1)}" class="an-tick" text-anchor="end">${yFmt(v)}</text>`).join('');

    // Le etichette dell'asse x si accavallano appena i punti sono vicini: si
    // tengono solo quelle che stanno a una distanza leggibile dalla precedente,
    // stimando la larghezza dal numero di caratteri.
    const minGap = opts.xMinGap || 58;
    let ultimaX = -Infinity;
    const xTicks = (opts.xTicks || [])
        .filter(t => {
            const px = x(t.x);
            const largh = Math.max(minGap, String(t.label).length * 6.2);
            if (px - ultimaX < largh) return false;
            ultimaX = px;
            return true;
        })
        .map(t => `<text x="${x(t.x).toFixed(1)}" y="${H - 10}" class="an-tick" text-anchor="middle">${esc(t.label)}</text>`)
        .join('');

    // etichette a fine linea, scostate in verticale se troppo vicine
    const fini = serie.map(s => {
        const ultimo = s.values[s.values.length - 1];
        return { s, lx: x(ultimo.x), ly: y(ultimo.y), labelY: y(ultimo.y) };
    }).sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < fini.length; i++) {
        if (fini[i].labelY - fini[i - 1].labelY < 15) fini[i].labelY = fini[i - 1].labelY + 15;
    }

    // il contesto prima, il protagonista sopra a tutto
    //
    // `pathLength="1"` normalizza la lunghezza del tratto: chi vuole far
    // *disegnare* la linea (la home, allo scroll) può animare stroke-dashoffset
    // da 1 a 0 in CSS, senza misurare ogni path in JS. È inerte per tutti gli
    // altri — conta solo se qualcuno usa i trattini, e qui non li usa nessuno.
    const ordinate = [...serie].sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0));
    const linee = ordinate.map(s => `
        <polyline points="${s.values.map(v => `${x(v.x).toFixed(1)},${y(v.y).toFixed(1)}`).join(' ')}"
                  pathLength="1" fill="none" stroke="${s.color}" stroke-width="${s.lead === false ? 1.6 : 2.4}"
                  stroke-linejoin="round" stroke-linecap="round"${s.lead === false ? ' opacity="0.75"' : ''}/>`).join('');

    const punti = fini.map(({ s, lx, ly, labelY }) => `
        ${Math.abs(labelY - ly) > 2 ? `<line x1="${lx + 5}" y1="${ly}" x2="${lx + 12}" y2="${labelY}" class="an-leader"/>` : ''}
        <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4.5" fill="${s.color}" stroke="#000" stroke-width="2"/>
        <text x="${(lx + 14).toFixed(1)}" y="${(labelY + 4).toFixed(1)}" class="an-endlabel${s.lead === false ? '' : ' an-endlabel--lead'}"
              fill="${s.color}">${esc(s.name)}</text>`).join('');

    // pallini intermedi opzionali: quando ogni punto è una VOCE REALE (un
    // giocatore, non un istante di tempo continuo), serve poterla vedere e
    // passarci sopra col mouse — non solo intuire la linea. Additivo e
    // spento di default: non cambia nessuno degli usi esistenti.
    const midPoints = opts.points ? serie.flatMap(s => s.values.map(v => `
        <circle cx="${x(v.x).toFixed(1)}" cy="${y(v.y).toFixed(1)}" r="2.6" fill="${s.color}" stroke="#000" stroke-width="1">
            ${v.tip ? `<title>${esc(v.tip)}</title>` : ''}</circle>`)).join('') : '';

    const c = opts.callout;
    const callout = !c ? '' : `
        <line x1="${x(c.x).toFixed(1)}" y1="${y(c.y).toFixed(1)}" x2="${x(c.x).toFixed(1)}" y2="${M.t + 6}" class="an-leader"/>
        <circle cx="${x(c.x).toFixed(1)}" cy="${y(c.y).toFixed(1)}" r="4" fill="none" stroke="var(--text-secondary)" stroke-width="1.6"/>
        <text x="${Math.min(x(c.x) + 8, M.l + plotW - 4).toFixed(1)}" y="${M.t + 4}" class="an-callout"
              text-anchor="${x(c.x) > M.l + plotW * 0.62 ? 'end' : 'start'}">${esc(c.text)}</text>`;

    return `<div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg an-svg--wide">${grid}${xTicks}${linee}${midPoints}${punti}${callout}</svg></div>`;
}

/**
 * Nuvola di punti — due grandezze per la stessa entità, una per asse.
 *
 * Mancava, ed era già stata riscritta a mano due volte con geometrie diverse
 * (draftgrades.js:leagueScatter, draftgrade-team.js:scatterChartBody). Questa
 * è la forma parametrica: stesso contratto delle altre (dati piatti dentro,
 * stringa HTML fuori, tooltip `<title>` nativi).
 *
 * `points`: [{ x, y, color, label, tip, dim, attrs }] — `attrs`: attributi in
 *   piu' sul pallino (es. `data-tt` del tooltip ricco, che allora prende il
 *   posto del `<title>`). `label` presente = etichetta
 *   scritta accanto al punto; gli altri restano punti muti col solo tooltip.
 *   `dim: true` per il contesto di sfondo (raggio e opacità ridotti).
 *   `labelSide: 'left' | 'right'` forza il lato dell'etichetta.
 * `opts`: { width, height, xLabel, yLabel, xFmt, yFmt, curve, curveLabel,
 *           curveLabelAt ('end' | 'start'), xInvert, callout: { x, y, text } }
 *
 * Due scelte non ovvie:
 *  - `xInvert` serve perché l'asse naturale di questa pagina è l'ADP, dove il
 *    numero PICCOLO è il giocatore importante: senza invertire, i primi della
 *    classe finiscono schiacciati a sinistra e si legge al contrario di come
 *    si legge un board.
 *  - si etichettano SOLO i punti che il chiamante marca. Con 200 giocatori
 *    etichettarli tutti è illeggibile, e sceglierli qui dentro vorrebbe dire
 *    decidere al posto del chiamante quali sono gli outlier che contano.
 */
export function scatter(points, opts = {}) {
    const pts = (points || []).filter(p => p && p.x != null && p.y != null);
    if (!pts.length) return '';

    const W = opts.width || 880;
    const H = opts.height || 380;
    // b generoso: i tick dell'asse x e il suo titolo stanno su DUE righe. Con
    // una riga sola il titolo ("ADP — earlier to the right") finiva sopra
    // l'ultimo tick e si leggevano due testi sovrapposti.
    const M = { l: 46, r: 116, t: 18, b: 54 };
    const plotW = W - M.l - M.r, plotH = H - M.t - M.b;
    const xFmt = opts.xFmt || ((v) => String(Math.round(v)));
    const yFmt = opts.yFmt || ((v) => String(Math.round(v)));

    const allX = pts.map(p => num(p.x)).concat((opts.curve || []).map(c => num(c.x)));
    const allY = pts.map(p => num(p.y)).concat((opts.curve || []).map(c => num(c.y)));
    const xt = niceTicks(Math.min(...allX), Math.max(...allX));
    const yt = niceTicks(Math.min(0, ...allY), Math.max(...allY, 1));
    const xLo = xt[0], xHi = xt[xt.length - 1], yLo = yt[0], yHi = yt[yt.length - 1];
    const fx = (v) => {
        const t = (num(v) - xLo) / ((xHi - xLo) || 1);
        return M.l + (opts.xInvert ? 1 - t : t) * plotW;
    };
    const fy = (v) => M.t + (1 - (num(v) - yLo) / ((yHi - yLo) || 1)) * plotH;

    const grid = yt.map(v => `
        <line x1="${M.l}" y1="${fy(v).toFixed(1)}" x2="${M.l + plotW}" y2="${fy(v).toFixed(1)}" class="an-gridline"/>
        <text x="${M.l - 8}" y="${(fy(v) + 3).toFixed(1)}" class="an-tick" text-anchor="end">${yFmt(v)}</text>`).join('');
    const xTicks = xt.map(v => `
        <text x="${fx(v).toFixed(1)}" y="${H - 26}" class="an-tick" text-anchor="middle">${xFmt(v)}</text>`).join('');

    // curva di riferimento (es. il valore che il mercato compra a ogni prezzo):
    // tratteggiata, perché non è un dato osservato ma un andamento lisciato
    const curva = !opts.curve?.length ? '' : `
        <polyline points="${opts.curve.map(c => `${fx(c.x).toFixed(1)},${fy(c.y).toFixed(1)}`).join(' ')}"
                  fill="none" class="dgt-alt-line"/>`;
    // etichetta della curva: al capo che sta verso il bordo, staccata in
    // verticale — appoggiata sulla linea il tratteggio le passava dentro.
    // `curveLabelAt: 'start'` la porta all'altro capo, quando sull'ultimo ci
    // sono i punti (Manager DNA: chi si muove di più sta proprio dove la curva
    // finisce, e il suo nome ci finiva sopra)
    const inizio = opts.curveLabelAt === 'start';
    const capo = !opts.curve?.length ? null : opts.curve[inizio ? 0 : opts.curve.length - 1];
    const versoDentro = (inizio ? 1 : -1) * (opts.xInvert ? -1 : 1);
    const curvaLab = !capo || !opts.curveLabel ? '' : `
        <text x="${(fx(capo.x) + 8 * versoDentro).toFixed(1)}" y="${(fy(capo.y) - 9).toFixed(1)}"
              class="an-endlabel" text-anchor="${versoDentro > 0 ? 'start' : 'end'}">${esc(opts.curveLabel)}</text>`;

    // il contesto sotto, i punti pieni sopra, le etichette in cima a tutto
    const ordinati = [...pts].sort((a, b) => (a.dim ? 0 : 1) - (b.dim ? 0 : 1));
    const dots = ordinati.map(p => `
        <circle cx="${fx(p.x).toFixed(1)}" cy="${fy(p.y).toFixed(1)}" r="${p.dim ? 2.6 : 4.2}"
                fill="${p.color || 'var(--accent-blue)'}" ${p.dim ? 'opacity="0.45"' : 'stroke="#000" stroke-width="1.2"'}${p.attrs || ''}>
            ${p.tip && !p.attrs ? `<title>${esc(p.tip)}</title>` : ''}</circle>`).join('');

    // etichette dirette: scostate in verticale quando si accavallerebbero,
    // con la lineetta di richiamo quando si sono spostate abbastanza
    // a destra se c'è spazio, altrimenti a sinistra: sul bordo destro le
    // etichette uscivano dal viewBox e venivano tagliate. `labelSide` sul
    // punto forza il lato (il margine destro ospita un nome corto). Lo
    // scostamento si fa lato per lato: due nomi su lati opposti non si toccano.
    const etichettati = pts.filter(p => p.label)
        .map(p => {
            const px = fx(p.x);
            const destra = p.labelSide ? p.labelSide === 'right' : px < M.l + plotW * 0.74;
            return { p, px, py: fy(p.y), ly: fy(p.y), destra };
        })
        .sort((a, b) => a.py - b.py);
    for (const lato of [true, false]) {
        const fila = etichettati.filter(e => e.destra === lato);
        for (let i = 1; i < fila.length; i++) {
            if (fila[i].ly - fila[i - 1].ly < 13) fila[i].ly = fila[i - 1].ly + 13;
        }
    }
    const labels = etichettati.map(({ p, px, py, ly, destra }) => {
        const lx = destra ? px + 8 : px - 8;
        return `
        ${Math.abs(ly - py) > 2 ? `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${lx.toFixed(1)}" y2="${ly.toFixed(1)}" class="an-leader"/>` : ''}
        <text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" class="an-endlabel" text-anchor="${destra ? 'start' : 'end'}"
              fill="${p.color || 'var(--text-secondary)'}">${esc(p.label)}</text>`;
    }).join('');

    const assi = `
        ${opts.yLabel ? `<text x="${M.l}" y="${M.t - 4}" class="an-tick" text-anchor="start">${esc(opts.yLabel)}</text>` : ''}
        ${opts.xLabel ? `<text x="${(M.l + plotW / 2).toFixed(1)}" y="${H - 6}" class="an-tick" text-anchor="middle">${esc(opts.xLabel)}</text>` : ''}`;

    const c = opts.callout;
    const callout = !c ? '' : `
        <text x="${Math.min(fx(c.x) + 8, M.l + plotW - 4).toFixed(1)}" y="${(fy(c.y) - 8).toFixed(1)}" class="an-callout"
              text-anchor="${fx(c.x) > M.l + plotW * 0.62 ? 'end' : 'start'}">${esc(c.text)}</text>`;

    return `<div class="an-scroll"><svg viewBox="0 0 ${W} ${H}" class="an-svg an-svg--wide">${grid}${xTicks}${assi}${curva}${curvaLab}${dots}${labels}${callout}</svg></div>`;
}
