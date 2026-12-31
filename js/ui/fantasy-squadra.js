/**
 * Pagina squadra NFL, linguetta Analysis: la squadra letta coi punti della
 * Topina League. Un capitolo per domanda, ognuno con un disegno suo; quasi
 * tutti vengono da Draft Review (cerchi, flusso, calendario, rischio, uso,
 * sankey, farfalla). I conti stanno in data/fantasy-squadra.js, il CSS e' `.fs-*`.
 */
import { testa, nick, logoSvg, logoNfl } from './hub-nfl.js?v=5';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';
import { esc } from '../data/player-search-core.js?v=635';
import { fantasySquadra, RUOLI, ATTACCO, TITOLARI, PLAYOFF, somma, media } from '../data/fantasy-squadra.js?v=13';

const stretto = () => matchMedia('(max-width: 600px)').matches;
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '−');
const seg = (v) => `${Math.round(v * 10) > 0 ? '+' : ''}${f1(v)}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const n1 = (v) => (+v).toFixed(1);
const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const pc = (r) => `var(--pc-${r})`;
const NOMI = { QB: 'quarterbacks', RB: 'running backs', WR: 'receivers', TE: 'tight ends', K: 'kickers', DEF: 'defense' };
const LIV = { titolare: 'Topina starter', panchina: 'Bench stash', fuori: 'Leave him', pochi: 'Too few games' };
const cognome = (n) => { const p = n.split(' ').filter(x => !/^(jr|sr|i{2,3}|iv|v)\.?$/i.test(x)); return p.length > 1 ? p.slice(1).join(' ') : p[0]; };
let doppi = new Set();   // cognomi portati da due giocatori della squadra: si aggiunge l'iniziale
const chi = (p) => (p.pos === 'DEF' ? 'Defense' : `${doppi.has(cognome(p.name)) ? `${p.name[0]}. ` : ''}${cognome(p.name)}`);
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);
const legenda = (ruoli) => `<div class="fs-legenda">${ruoli.map(r => `<span><i style="background:${pc(r)}"></i>${r}</span>`).join('')}</div>`;
const nota = (t) => `<p class="pm-note">${t}</p>`;
const cap = (id, titolo, frase, corpo) => `<section class="pm-block pp-block nh-cap fs-cap" data-parte="${id}">${testa(titolo, frase)}${corpo}</section>`;
const svg = (W, H, dentro, aria, cls = '') => `<svg class="fs-svg ${cls}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${dentro}</svg>`;

function tacche(min, max, n = 5) {
    const g = (max - min) / n || 1, m = 10 ** Math.floor(Math.log10(g)), k = g / m, p = (k >= 5 ? 5 : k >= 2 ? 2 : 1) * m, v = [];
    for (let x = Math.ceil(min / p) * p; x <= max + 1e-9; x += p) v.push(+x.toFixed(6));
    return v;
}
const scheda = (p, A, righe = []) => ttAttr({ occhiello: `${p.pos}${p.posto ? ` · ${p.pos}${p.posto} in the NFL` : ''}`, titolo: p.name,
    righe: [['Points a game', f1(p.pg)], ['Games', p.g], ...righe] });

/* ─── 1. Il verdetto: sei righelli coi 32 ──────────────────────────────── */

function verdetto(A) {
    const N = stretto(), W = N ? 380 : 1000, L = N ? 40 : 60, R = N ? 78 : 170, alt = N ? 54 : 58, T = 26, H = T + alt * A.ruoli.length + 4;
    const max = Math.max(...A.ruoli.flatMap(x => x.tutti.map(t => t.v))) * 1.02, X = (v) => L + Math.max(0, v) / max * (W - L - R), lato = N ? 26 : 32;
    const righe = A.ruoli.map((x, i) => {
        const y = T + alt * (i + .5);
        return `<g ${ttAttr({ occhiello: `${nick(A.abbr)} · ${x.r}`, titolo: `${f1(x.pg)} points a game`, righe: [['Rank', `${ord(x.posto)} of ${A.quante}`], ['NFL average', f1(x.media)], ['Best', `${nick(x.tutti[0].abbr)} ${f1(x.tutti[0].v)}`]] })}>
            <rect x="0" y="${y - alt / 2}" width="${W}" height="${alt}" fill="transparent"/>
            <text x="0" y="${y + 5}" class="fs-ruolo" fill="${pc(x.r)}">${x.r}</text>
            <path d="M${L} ${y}H${W - R}" class="fs-filo"/>
            ${x.tutti.map(t => `<path d="M${n1(X(t.v))} ${y - 9}v18" stroke="${pc(x.r)}" class="fs-tacca"/>`).join('')}
            <path d="M${n1(X(x.media))} ${y - 15}v30" class="fs-media"/>
            <circle cx="${n1(X(x.pg))}" cy="${y}" r="${lato / 2 + 3}" fill="var(--bg-primary)" stroke="${pc(x.r)}" stroke-width="2.5"/>${logoSvg(A.abbr, X(x.pg) - lato / 2, y - lato / 2, lato)}
            <text x="${W - R + 22}" y="${y + 7}" class="fs-num">${f1(x.pg)}</text><text x="${W}" y="${y + 6}" text-anchor="end" class="fs-testo">${ord(x.posto)}</text></g>`;
    }).join('');
    const off = A.ruoli.filter(x => ATTACCO.includes(x.r)).sort((a, b) => a.posto - b.posto), [su, giu] = [off[0], off.at(-1)];
    return cap('verdict', 'Fantasy verdict', `The ${nick(A.abbr)} score ${f1(A.tot)} Topina points a game on offense, ${ord(A.posto)} of ${A.quante}. Look at the ${NOMI[su.r]} (${ord(su.posto)}), be careful with the ${NOMI[giu.r]} (${ord(giu.posto)}).`,
        `${svg(W, H, `<text x="${W - R + 22}" y="14" class="fs-asse">${N ? 'pts' : 'points a game'}</text><text x="${W}" y="14" text-anchor="end" class="fs-asse">rank</text>${righe}`, `Topina points a game by position, ${nick(A.abbr)} against the other 31 teams`)}
        ${nota('Each thin mark is an NFL team, the dashed one is the league average. The offense total counts QB, RB, WR and TE.')}`);
}

/* ─── 2. I cerchi: chi porta i punti, e chi vale un posto ──────────────── */

function impacca(voci, aria = 1.5) {
    const out = [];
    for (const it of [...voci].sort((a, b) => b.r - a.r)) {
        let best = out.length ? null : { x: 0, y: 0, d: 0 };
        for (let a = 0; a < 48 && out.length; a++) {
            const ang = a / 48 * Math.PI * 2;
            for (let d = 0; d < 1500; d += 1.5) {
                if (best && d >= best.d) break;
                const x = Math.cos(ang) * d, y = Math.sin(ang) * d;
                if (out.every(o => Math.hypot(o.x - x, o.y - y) >= o.r + it.r + aria)) { best = { x, y, d }; break; }
            }
        }
        out.push({ ...it, x: best.x, y: best.y });
    }
    const m = (f, s) => Math[f](...out.map(s)), cx = (m('min', o => o.x - o.r) + m('max', o => o.x + o.r)) / 2, cy = (m('min', o => o.y - o.r) + m('max', o => o.y + o.r)) / 2;
    out.forEach(o => { o.x -= cx; o.y -= cy; });
    return { v: out, r: m('max', o => Math.hypot(o.x, o.y) + o.r) };
}

function chiPortaPunti(A) {
    const vivi = A.nostri.filter(p => p.puntiQui > 0), tot = somma(vivi, p => p.puntiQui);
    const gruppi = RUOLI.map(r => { const v = vivi.filter(p => p.pos === r).map(p => ({ p, r: Math.sqrt(p.puntiQui) })); if (!v.length) return null; const d = impacca(v, .7); return { r: d.r + 1.6, d, ruolo: r }; }).filter(Boolean);
    const fuori = impacca(gruppi, 1.5), S = 520, ex = Math.max(...fuori.v.map(o => Math.abs(o.x) + o.r)), ey = Math.max(...fuori.v.map(o => Math.abs(o.y) + o.r)), k = (S / 2 - 4) / ex, HB = Math.ceil(ey * k * 2 + 8), nomi = [];
    const bolle = fuori.v.map(g => `<circle cx="${n1(S / 2 + g.x * k)}" cy="${n1(HB / 2 + g.y * k)}" r="${n1(g.r * k)}" fill="${pc(g.ruolo)}" fill-opacity=".13"/>
        ${g.d.v.map(b => { const cx = S / 2 + (g.x + b.x) * k, cy = HB / 2 + (g.y + b.y) * k, r = b.r * k, t = chi(b.p), c = Math.min(20, r * 1.75 / (t.length * .56));
        if (c >= 10.5) nomi.push(`<text x="${n1(cx)}" y="${n1(cy + (r > 30 ? -1 : 4))}" text-anchor="middle" class="fs-dentro" style="font-size:${n1(c)}px">${esc(t)}</text>${r > 30 ? `<text x="${n1(cx)}" y="${n1(cy + 17)}" text-anchor="middle" class="fs-dentro fs-dentro--n">${Math.round(b.p.puntiQui)}</text>` : ''}`);
        return `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="${pc(g.ruolo)}" ${b.p.livello === 'titolare' ? 'class="fs-anello"' : ''} ${scheda(b.p, A, [[`Points for the ${nick(A.abbr)}`, Math.round(b.p.puntiQui)], ['Share of the team', pct(b.p.puntiQui / tot)]])}/>`; }).join('')}`).join('');
    const righe = vivi.filter(p => !p.via && p.posto).slice(0, 9), tit = righe.filter(p => p.livello === 'titolare'), pan = righe.filter(p => p.livello === 'panchina');
    const frase = tit.length ? `${elenco(tit.map(p => p.pos === 'DEF' ? 'The defense' : p.name))} ${tit.length > 1 || 0 ? 'are' : 'is'} worth a starting spot in a four-team league${pan.length ? `; ${elenco(pan.map(p => (p.pos === 'DEF' ? 'the defense' : p.name)))} ${pan.length > 1 ? 'belong' : 'belongs'} on a bench` : ''}.`
        : pan.length ? `Nobody here starts in a four-team league, but ${elenco(pan.map(p => (p.pos === 'DEF' ? 'the defense' : p.name)))} can sit on a bench.` : 'Nobody here is worth a spot in a four-team league right now.';
    return cap('players', 'Who is worth having', frase, `<div class="fs-due">
        <div>${svg(S, HB, bolle + nomi.join(''), 'Topina points of the season by position and player')}${legenda(gruppi.map(g => g.ruolo))}</div>
        <ol class="fs-lista">${righe.map(p => `<li><b style="color:${pc(p.pos)}">${p.pos}${p.posto}</b><span><strong>${esc(p.name)}</strong><small class="fs-l-${p.livello}">${LIV[p.livello]} · top ${TITOLARI[p.pos]} in ${p.daTitolare} of ${p.g} games${A.inCorso && p.gare.at(-1).w < A.ultima && !(A.giornate.at(-1) < A.ultima) ? `, out since week ${p.gare.at(-1).w}` : ''}</small></span><em>${f1(p.pg)}</em></li>`).join('')}</ol></div>
        ${nota(`Circle size is the points of the season; a white ring means Topina starter. Four teams start ${TITOLARI.QB} QB, about ${TITOLARI.RB} RB and ${TITOLARI.WR} WR, ${TITOLARI.TE} TE, ${TITOLARI.K} K and ${TITOLARI.DEF} defenses in total: the verdict compares points a game with that line.`)}`);
}

/* ─── 3. Lo sciame: contro tutta la NFL ────────────────────────────────── */

function sciame(A) {
    const N = stretto(), W = N ? 380 : 1000, alt = N ? 86 : 96, L = N ? 34 : 46, T = 6, H = T + alt * 4 + 30, rr = N ? 3.4 : 5;
    const pool = Object.fromEntries(ATTACCO.map(r => [r, A.tutti.filter(p => p.pos === r && p.posto && p.pg >= 3)]));
    const max = Math.max(...ATTACCO.flatMap(r => pool[r].map(p => p.pg))) * 1.03, X = (v) => L + 8 + (v - 3) / (max - 3) * (W - L - 20);
    const nostri = new Set(A.nostri.filter(p => !p.via).map(p => p.key)), righe = [];
    ATTACCO.forEach((r, i) => {
        const y0 = T + alt * (i + .5), messi = [], cut = pool[r].find(p => p.posto === TITOLARI[r]);
        const v = [...pool[r]].sort((a, b) => nostri.has(b.key) - nostri.has(a.key) || b.pg - a.pg);
        for (const p of v) {
            const mio = nostri.has(p.key), rag = mio ? rr * 1.7 : rr, x = X(p.pg); let y = 0;
            for (let j = 0; j < 60; j++) { y = (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 2.4; if (messi.every(m => Math.hypot(m.x - x, m.y - y) >= m.rag + rag - .5)) break; }
            messi.push({ x, y: Math.max(-alt / 2 + 6, Math.min(alt / 2 - 6, y)), rag, p, mio });
        }
        righe.push(`<text x="0" y="${y0 + 5}" class="fs-ruolo" fill="${pc(r)}">${r}</text>
            ${cut ? `<path d="M${n1(X(cut.pg))} ${y0 - alt / 2 + 5}v${alt - 10}" class="fs-media"/>` : ''}
            ${messi.filter(m => !m.mio).map(m => `<circle cx="${n1(m.x)}" cy="${n1(y0 + m.y)}" r="${m.rag}" class="fs-altri"/>`).join('')}
            ${messi.filter(m => m.mio).map(m => `<circle cx="${n1(m.x)}" cy="${n1(y0 + m.y)}" r="${m.rag}" fill="${pc(r)}" class="fs-mio" ${scheda(m.p, A)}/>`).join('')}
            ${(() => { let fine = 1e9; return messi.filter(m => m.mio).sort((a, b) => b.x - a.x).slice(0, N ? 2 : 4).map(m => { const t = chi(m.p), l = t.length * (N ? 6.4 : 7.4); if (m.x + l / 2 > fine) return ''; fine = m.x - l / 2 - 6; return `<text x="${n1(Math.min(W - l / 2, m.x))}" y="${n1(y0 + m.y - m.rag - 5)}" text-anchor="middle" class="fs-nome">${esc(t)}</text>`; }).join(''); })()}`);
    });
    const assi = tacche(3, max, N ? 4 : 7).map(v => `<text x="${n1(X(v))}" y="${H - 8}" text-anchor="middle" class="fs-asse">${v}</text>`).join('');
    const mio = A.nostri.filter(p => !p.via && p.posto && ATTACCO.includes(p.pos)).sort((a, b) => a.posto / TITOLARI[a.pos] - b.posto / TITOLARI[b.pos]), top = mio[0];
    if (!top) return '';
    const sopra = mio.filter(p => p.posto <= TITOLARI[p.pos]).length;
    return cap('players', 'Against every other option', `${top.name} is the ${top.pos}${top.posto} of the league. ${sopra ? `${sopra} ${sopra > 1 ? 'players clear' : 'player clears'} the Topina starter line` : 'No one clears the Topina starter line'}.`,
        `${svg(W, H, righe.join('') + assi, `Points a game of every NFL player by position, ${nick(A.abbr)} players highlighted`)}
        ${nota(`One dot is an NFL player with at least ${A.minimo} games, placed by points a game. Right of the dashed line he would start in our league.`)}`);
}

/* ─── 4. Il flusso della stagione ──────────────────────────────────────── */

function flusso(A) {
    const ws = A.giornate; if (ws.length < 3) return '';
    const N = stretto(), W = N ? 380 : 1000, H = N ? 300 : 400, L = 14, B = 28, T = 10;
    const serie = A.nostri.filter(p => ATTACCO.includes(p.pos) && p.puntiQui > 0).map(p => ({ p, v: ws.map(w => Math.max(0, p.qui.find(g => g.w === w)?.pts || 0)) }));
    const top = serie.slice(0, N ? 7 : 10), resto = serie.slice(top.length);
    top.sort((a, b) => ATTACCO.indexOf(a.p.pos) - ATTACCO.indexOf(b.p.pos) || b.p.puntiQui - a.p.puntiQui);
    if (resto.length) top.push({ p: null, v: ws.map((_, i) => somma(resto, s => s.v[i])) });
    const tot = ws.map((_, i) => somma(top, s => s.v[i])), sc = (H - T - B) / Math.max(...tot), mid = T + (H - T - B) / 2, X = (i) => L + i / (ws.length - 1) * (W - 2 * L);
    const curva = (pt) => pt.map((p, i) => { if (!i) return `${n1(p[0])},${n1(p[1])}`; const q = pt[i - 1], m = (q[0] + p[0]) / 2; return `C${n1(m)},${n1(q[1])} ${n1(m)},${n1(p[1])} ${n1(p[0])},${n1(p[1])}`; }).join('');
    let base = tot.map(t => mid - t * sc / 2); const ombra = {}, nomi = [];
    const strati = top.map(s => {
        const su = base.map((y, i) => [X(i), y]), giu = base.map((y, i) => [X(i), y + s.v[i] * sc]); base = giu.map(p => p[1]);
        const r = s.p?.pos, k = r ? (ombra[r] = (ombra[r] ?? -1) + 1) : 0, t = s.p ? chi(s.p) : 'Others', l = t.length * (N ? 7 : 8);
        // il nome dove lo strato e' piu' spesso, se ci sta
        const m = s.v.map((v, i) => [Math.min(v, ...[s.v[i - 1], s.v[i + 1]].filter(x => x != null).map(x => x * 1.4 + 1)), i]).filter(([, i]) => X(i) - l / 2 > 4 && X(i) + l / 2 < W - 4).sort((a, b) => b[0] - a[0])[0];
        if (m && s.v[m[1]] * sc > 19) nomi.push(`<text x="${n1(X(m[1]))}" y="${n1((su[m[1]][1] + giu[m[1]][1]) / 2 + 4.5)}" text-anchor="middle" class="fs-dentro">${esc(t)}</text>`);
        return `<path d="M${curva(su)}L${curva([...giu].reverse())}Z" fill="${r ? pc(r) : 'var(--text-muted)'}" fill-opacity="${r ? Math.max(.4, .95 - k * .2) : .3}" class="fs-strato" ${s.p ? scheda(s.p, A, [['Best week', `${f1(Math.max(...s.v))} in W${ws[s.v.indexOf(Math.max(...s.v))]}`]]) : ttAttr({ titolo: `${resto.length} other players`, righe: [['Points', Math.round(somma(s.v))]] })}/>`;
    }).join('');
    const iM = tot.indexOf(Math.max(...tot)), im = tot.indexOf(Math.min(...tot)), m3 = media(tot.slice(-4)), m0 = media(tot.slice(0, -4));
    return cap('workload', 'The season as a river', `From ${Math.round(tot[im])} points in week ${ws[im]} to ${Math.round(tot[iM])} in week ${ws[iM]}.${ws.length >= 8 ? ` The last four games are ${Math.abs(m3 - m0) < 4 ? 'in line with the rest' : m3 > m0 ? `up by ${f1(m3 - m0)} points a game` : `down by ${f1(m0 - m3)} points a game`}.` : ''}`,
        `${legenda(ATTACCO)}${svg(W, H, strati + nomi.join('') + ws.map((w, i) => (N && i % 2 ? '' : `<text x="${n1(X(i))}" y="${H - 6}" text-anchor="middle" class="fs-asse">W${w}</text>`)).join(''), 'Topina points by player, week by week')}
        ${nota('Each stream is a player, as thick as the points he scored that week. The whole shape is the offense.')}`);
}

/* ─── 5. Il calendario dei giocatori ───────────────────────────────────── */

function calendario(A) {
    const v = A.nostri.filter(p => p.qui.length >= 2 && p.puntiQui > 5).slice(0, 14), ws = A.giornate;
    const cella = (p, w) => {
        const g = p.qui.find(x => x.w === w); if (!g) return '<td class="vuota">·</td>';
        const t = TITOLARI[p.pos], c = g.posto <= t ? 1 : g.posto <= t * 2 ? 2 : g.pts < 5 ? 4 : 3;
        return `<td class="fs-c${c}"${ttAttr({ occhiello: `Week ${w}${g.opp ? ` · ${nick(g.opp)}` : ''}`, titolo: `${p.name}: ${f1(g.pts)}`, righe: [['Finish', `${p.pos}${g.posto}`], ...(g.snap ? [['Snaps', pct(g.snap)]] : []), ...(g.tgt ? [['Targets', g.tgt]] : []), ...(g.car ? [['Carries', g.car]] : [])] })}>${Math.round(g.pts)}</td>`;
    };
    const f = v.filter(p => p.g >= A.minimo).sort((a, b) => b.daTitolare / b.g - a.daTitolare / a.g)[0];
    if (!f) return '';
    return cap('players', 'Week by week', f.daTitolare ? `${f.pos === 'DEF' ? 'The defense' : f.name} is the most dependable: a starter-level week in ${f.daTitolare} of ${f.g} games.` : 'No one has had a starter-level week so far.',
        `<div class="fs-scorri"><table class="fs-cal"><thead><tr><th></th>${ws.map(w => `<th>${w}</th>`).join('')}<th>Avg</th></tr></thead><tbody>${v.map(p => `<tr><th><i style="background:${pc(p.pos)}"></i>${esc(chi(p))}</th>${ws.map(w => cella(p, w)).join('')}<td class="fs-tot">${f1(p.pg)}</td></tr>`).join('')}</tbody></table></div>
        <div class="fs-legenda"><span><i class="fs-c1"></i>starter week</span><span><i class="fs-c2"></i>close to it</span><span><i class="fs-c3"></i>ordinary</span><span><i class="fs-c4"></i>under 5 points</span></div>
        ${nota('A starter week finishes among the players our four teams would start at that position. A dot means he did not play for this team.')}`);
}

/* ─── 6 e 7. Due campi: rischio e rendimento, uso e produzione ─────────── */

function campo(A, { x, y, r, xl, yl, sfondo, nostri, angoli = [], linea, righe, aria, medie }) {
    const N = stretto(), W = N ? 380 : 1000, H = N ? 400 : 500, L = N ? 30 : 44, R = 10, T = 30, B = 44;
    const tutti = [...sfondo, ...nostri], x1 = Math.max(...tutti.map(x)) * 1.05, y1 = Math.max(...tutti.map(y)) * 1.06;
    const X = (v) => L + v / x1 * (W - L - R), Y = (v) => H - B - v / y1 * (H - T - B), presi = [];
    const punti = nostri.map(p => ({ p, cx: X(x(p)), cy: Y(y(p)), rr: (r ? r(p) : 9) * (N ? .72 : 1) })).sort((a, b) => b.rr - a.rr);
    const nomi = [...punti].sort((a, b) => y(b.p) - y(a.p)).map(q => {
        const t = chi(q.p), l = t.length * (N ? 6.8 : 7.8);
        for (const [dx, dy, an] of [[q.rr + 5, 4, 'start'], [-q.rr - 5, 4, 'end'], [0, -q.rr - 6, 'middle'], [0, q.rr + 15, 'middle']]) {
            const x0 = q.cx + dx - (an === 'end' ? l : an === 'middle' ? l / 2 : 0), b = { x0, x1: x0 + l, y0: q.cy + dy - 11, y1: q.cy + dy + 3 };
            if (b.x0 < L || b.x1 > W - R || b.y0 < T || b.y1 > H - B || presi.some(k => b.x0 < k.x1 && b.x1 > k.x0 && b.y0 < k.y1 && b.y1 > k.y0) || punti.some(o => o !== q && o.cx + o.rr > b.x0 && o.cx - o.rr < b.x1 && o.cy + o.rr > b.y0 && o.cy - o.rr < b.y1)) continue;
            presi.push(b); return `<text x="${n1(q.cx + dx)}" y="${n1(q.cy + dy)}" text-anchor="${an}" class="fs-nome">${esc(t)}</text>`;
        }
        return '';
    }).join('');
    const [as, ad, bs, bd] = angoli, scr = (t, a, b, fine) => (t ? `<text x="${a}" y="${b}" class="fs-angolo"${fine ? ' text-anchor="end"' : ''}>${t}</text>` : '');
    return svg(W, H, `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="lc-zona"/>
        ${tacche(0, x1, N ? 4 : 7).map(v => `<text x="${n1(X(v))}" y="${H - B + 17}" text-anchor="middle" class="fs-asse">${v}</text>`).join('')}${tacche(0, y1).map(v => `<text x="${L - 7}" y="${n1(Y(v) + 4)}" text-anchor="end" class="fs-asse">${v}</text>`).join('')}
        <text x="${L}" y="16" class="fs-asse">↑ ${yl}</text><text x="${W - R}" y="${H - 3}" text-anchor="end" class="fs-asse">${xl} →</text>
        ${sfondo.map(p => `<circle cx="${n1(X(x(p)))}" cy="${n1(Y(y(p)))}" r="${N ? 2.4 : 3.6}" class="fs-altri"/>`).join('')}
        ${linea ? `<path d="M${n1(X(0))} ${n1(Y(linea(0)))}L${n1(X(x1))} ${n1(Y(linea(x1)))}" class="fs-media"/>` : ''}${medie ? `<path d="M${n1(X(medie[0]))} ${T}V${H - B}M${L} ${n1(Y(medie[1]))}H${W - R}" class="fs-media"/>` : ''}
        ${scr(as, L + 10, T + 20)}${scr(ad, W - R - 10, T + 20, 1)}${scr(bs, L + 10, H - B - 10)}${scr(bd, W - R - 10, H - B - 10, 1)}
        ${punti.map(q => `<circle cx="${n1(q.cx)}" cy="${n1(q.cy)}" r="${n1(q.rr)}" fill="${pc(q.p.pos)}" class="fs-mio" ${scheda(q.p, A, righe(q.p))}/>`).join('')}${nomi}`, aria);
}

function rischio(A) {
    const ok = (p) => ATTACCO.includes(p.pos) && p.posto && p.pg >= 4 && p.g >= 4, sfondo = A.tutti.filter(p => ok(p) && p.team !== A.abbr && p.pg >= 6), nostri = A.nostri.filter(p => ok(p) && !p.via);
    if (nostri.length < 2) return '';
    const ms = media(sfondo.map(p => p.scarto)), v = nostri.map(p => ({ p })), calmi = v.filter(q => q.p.scarto <= ms).sort((a, b) => b.p.pg - a.p.pg), saldo = calmi[0] || [...v].sort((a, b) => a.p.scarto - b.p.scarto)[0], matto = v.filter(q => q.p !== saldo.p).sort((a, b) => b.p.scarto - a.p.scarto)[0];
    return cap('players', 'Risk and return', `${saldo.p.name} is the steady one: ${f1(saldo.p.pg)} points, give or take ${f1(saldo.p.scarto)}. ${matto.p.name} swings the most, by ${f1(matto.p.scarto)}.`,
        `${campo(A, { x: p => p.scarto, y: p => p.pg, xl: 'swing from week to week', yl: 'points a game', sfondo, nostri, angoli: ['Safe and strong', 'Boom or bust', 'Safe but quiet', 'Avoid'], medie: [media(sfondo.map(p => p.scarto)), media(sfondo.map(p => p.pg))], righe: p => [['Typical swing', `±${f1(p.scarto)}`], ['Best', f1(Math.max(...p.gare.map(g => g.pts)))], ['Worst', f1(Math.min(...p.gare.map(g => g.pts)))]], aria: 'Average points against weekly swing' })}
        ${legenda(ATTACCO)}${nota('Grey dots are the rest of the NFL, dashed lines their average.')}`);
}

function uso(A) {
    const R3 = ['RB', 'WR', 'TE'], ok = (p) => R3.includes(p.pos) && p.posto && p.occ >= 1.5, tutti = A.tutti.filter(ok), nostri = A.nostri.filter(p => ok(p) && !p.via);
    if (nostri.length < 2 || tutti.length < 30) return '';
    // quanto vale un target e quanto una corsa, dalla media di tutta la NFL (minimi quadrati, senza costante)
    const T = (p) => somma(p.gare, g => g.tgt) / p.g, C = (p) => somma(p.gare, g => g.car) / p.g, S = (f) => somma(tutti, f);
    const tt = S(p => T(p) ** 2), cc = S(p => C(p) ** 2), tc = S(p => T(p) * C(p)), ty = S(p => T(p) * p.pg), cy = S(p => C(p) * p.pg), det = tt * cc - tc * tc;
    const bt = (ty * cc - cy * tc) / det, bc = (cy * tt - ty * tc) / det, vale = (p) => bt * T(p) + bc * C(p);
    const v = nostri.map(p => ({ p, d: p.pg - vale(p) })).sort((a, c) => c.d - a.d), su = v[0], giu = v.at(-1);
    return cap('workload', 'Touches and points', `${su.p.name} makes the most of his work (${seg(su.d)} points a game more than that workload usually brings)${giu.d < -.5 ? `; ${giu.p.name} the least (${seg(giu.d)})` : ''}.`,
        `${campo(A, { x: vale, y: p => p.pg, r: p => 6 + (p.snap ?? .3) * 14, xl: 'points that workload usually brings', yl: 'points a game', sfondo: tutti.filter(p => p.team !== A.abbr), nostri, linea: x => x, angoli: ['Efficient', '', '', 'Busy but quiet'], righe: p => [['Targets and carries', `${f1(p.occ)} a game`], ['Snaps', p.snap ? pct(p.snap) : '—'], ['Over the line', seg(p.pg - vale(p))]], aria: 'Expected points from the workload against points a game' })}
        ${legenda(R3)}${nota(`Circle size is the share of snaps. Across the NFL a target is worth ${f1(bt)} points and a carry ${f1(bc)}: on the dashed line a player scores exactly what his work is worth; points above it tend to fade, a big workload below it tends to pay later.`)}`);
}

/* ─── 8. Come si sposta il lavoro ──────────────────────────────────────── */

function spostamento(A) {
    const ws = A.giornate; if (ws.length < 7) return '';
    const dopo = ws.slice(-4), prima = ws.slice(0, -4), R3 = ['RB', 'WR', 'TE'], att = A.nostri.filter(p => R3.includes(p.pos));
    const quota = (p, v) => { const t = somma(att, q => somma(q.qui.filter(g => v.includes(g.w)), g => g.tgt + g.car)); return somma(p.qui.filter(g => v.includes(g.w)), g => g.tgt + g.car) / (t || 1); };
    const v = att.map(p => ({ p, a: quota(p, prima), b: quota(p, dopo) })).filter(q => Math.max(q.a, q.b) >= .05).sort((a, b) => Math.max(b.a, b.b) - Math.max(a.a, a.b)).slice(0, 9);
    if (v.length < 3) return '';
    const N = stretto(), W = N ? 380 : 1000, H = N ? 400 : 440, T = 34, B = 14, xa = N ? 128 : 300, xb = W - xa, max = Math.max(...v.flatMap(q => [q.a, q.b])), Y = (q) => T + 12 + (1 - q / max) * (H - T - B - 24);
    const stacca = (k) => { const o = [...v].sort((a, b) => b[k] - a[k]), y = o.map(q => Y(q[k])); for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + 19); for (let i = y.length - 1, t = H - B; i >= 0; i--) { y[i] = Math.min(y[i], t); t = y[i] - 19; } return new Map(o.map((q, i) => [q, y[i]])); };
    const ya = stacca('a'), yb = stacca('b'), ord2 = [...v].sort((a, b) => (b.b - b.a) - (a.b - a.a)), su = ord2[0], giu = ord2.at(-1);
    return cap('workload', 'Whose role is growing', su.b - su.a > .03 ? `${su.p.name} went from ${pct(su.a)} to ${pct(su.b)} of the touches in the last four games${giu.a - giu.b > .03 ? `, while ${giu.p.name} dropped from ${pct(giu.a)} to ${pct(giu.b)}` : ''}.` : 'The split of the work has barely moved in the last four games.',
        `${svg(W, H, `<text x="${xa}" y="16" text-anchor="end" class="fs-asse">weeks ${prima[0]}–${prima.at(-1)}</text><text x="${xb}" y="16" class="fs-asse">last four games</text><path d="M${xa + 8} ${T}V${H - B}M${xb - 8} ${T}V${H - B}" class="fs-filo"/>
        ${v.map(q => { const d = q.b - q.a, forte = Math.abs(d) >= .03; return `<g class="${forte ? '' : 'fs-calmo'}" ${scheda(q.p, A, [['Before', pct(q.a)], ['Last four', pct(q.b)]])}><path d="M${xa + 8} ${n1(Y(q.a))}L${xb - 8} ${n1(Y(q.b))}" stroke="${pc(q.p.pos)}" stroke-width="${forte ? 4 : 2}" stroke-linecap="round"/><circle cx="${xa + 8}" cy="${n1(Y(q.a))}" r="5" fill="${pc(q.p.pos)}"/><circle cx="${xb - 8}" cy="${n1(Y(q.b))}" r="5" fill="${pc(q.p.pos)}"/>
            <text x="${xa - 6}" y="${n1(ya.get(q) + 4)}" text-anchor="end" class="fs-nome">${esc(chi(q.p))} ${pct(q.a)}</text><text x="${xb + 6}" y="${n1(yb.get(q) + 4)}" class="fs-nome">${pct(q.b)} ${esc(chi(q.p))}</text></g>`; }).join('')}`, 'Share of targets and carries, before and in the last four games')}
        ${legenda(R3)}${nota('Share of the team\'s targets and carries going to backs, receivers and tight ends.')}`);
}

/* ─── 9. Il sankey: di che cosa sono fatti i punti ─────────────────────── */

function sankey(A) {
    const F = [['prese', 'Catches'], ['yard', 'Yards'], ['td', 'Touchdowns']], att = A.nostri.filter(p => ATTACCO.includes(p.pos));
    const v = att.map(p => ({ t: chi(p), pos: p.pos, p, f: Object.fromEntries(F.map(([k]) => [k, Math.max(0, somma(p.qui, g => g.fonti[k]))])) })).map(q => ({ ...q, tot: somma(F, ([k]) => q.f[k]) })).filter(q => q.tot > 0).sort((a, b) => b.tot - a.tot);
    if (v.length < 3) return '';
    const top = v.slice(0, 8), resto = v.slice(8); if (resto.length) top.push({ t: 'Others', f: Object.fromEntries(F.map(([k]) => [k, somma(resto, q => q.f[k])])), tot: somma(resto, q => q.tot) });
    const N = stretto(), W = N ? 380 : 1000, H = N ? 440 : 480, L = N ? 104 : 190, R = N ? 96 : 190, tot = somma(top, q => q.tot), gs = N ? 8 : 9, gd = 22, sc = (H - 12 - gs * (top.length - 1)) / tot;
    let y = 6; top.forEach(q => { q.y = y; q.q = y; y += q.tot * sc + gs; });
    const fn = F.map(([k, n]) => ({ k, n, tot: somma(top, q => q.f[k]) })); y = (H - (tot * sc + gd * 2)) / 2; fn.forEach(f => { f.y = y; f.q = y; y += f.tot * sc + gd; });
    const nastri = top.flatMap(q => fn.map(f => { const h = q.f[f.k] * sc; if (h < .2) return ''; const a = q.q, b = f.q, m = (L + 12 + W - R - 12) / 2; q.q += h; f.q += h; return `<path d="M${L + 12} ${n1(a)}C${m} ${n1(a)} ${m} ${n1(b)} ${W - R - 12} ${n1(b)}V${n1(b + h)}C${m} ${n1(b + h)} ${m} ${n1(a + h)} ${L + 12} ${n1(a + h)}Z" fill="${q.pos ? pc(q.pos) : 'var(--text-muted)'}" class="fs-nastro" ${ttAttr({ occhiello: f.n, titolo: q.p?.name || 'Everyone else', righe: [['Points', Math.round(q.f[f.k])], ['Of his total', pct(q.f[f.k] / q.tot)]] })}/>`; })).join('');
    const td = fn[2].tot / tot, dip = top.filter(q => q.p && q.tot > 40).sort((a, b) => b.f.td / b.tot - a.f.td / a.tot)[0], d = td - A.tdLega;
    return cap('workload', 'What the points are made of', `Touchdowns are ${pct(td)} of the points, ${Math.abs(d) < .015 ? 'like the average NFL offense' : `${d > 0 ? 'more' : 'less'} than the usual ${pct(A.tdLega)}`}.${dip ? ` ${dip.p.name} leans on them the most (${pct(dip.f.td / dip.tot)}).` : ''}`,
        `${svg(W, H, `${nastri}${top.map(q => `<rect x="${L}" y="${n1(q.y)}" width="12" height="${n1(Math.max(1, q.tot * sc))}" rx="2" fill="${q.pos ? pc(q.pos) : 'var(--text-muted)'}"/><text x="${L - 8}" y="${n1(q.y + q.tot * sc / 2 + 4.5)}" text-anchor="end" class="fs-nome">${esc(q.t)}${N ? '' : ` <tspan class="fs-tenue">${Math.round(q.tot)}</tspan>`}</text>`).join('')}
        ${fn.map(f => `<rect x="${W - R - 12}" y="${n1(f.y)}" width="12" height="${n1(f.tot * sc)}" rx="2" class="fs-barra"/><text x="${W - R + 10}" y="${n1(f.y + f.tot * sc / 2)}" class="fs-nome">${f.n}</text><text x="${W - R + 10}" y="${n1(f.y + f.tot * sc / 2 + 21)}" class="fs-num">${pct(f.tot / tot)}</text>`).join('')}`, 'Points by player flowing into catches, yards and touchdowns')}
        ${nota('Interceptions, fumbles, returns and two-point plays are left out. Touchdowns are the least stable part: a high share is a warning.')}`);
}

/* ─── 10. Attesa e realta' ─────────────────────────────────────────────── */

function attese(A) {
    const v = A.nostri.filter(p => !p.via && p.attesa != null && p.g >= 2 && Math.max(p.attesa, p.pg) >= 3 && ATTACCO.concat('K').includes(p.pos)).map(p => ({ p, d: p.pg - p.attesa })).sort((a, b) => b.d - a.d).slice(0, 14);
    if (v.length < 3) return '';
    const N = stretto(), W = N ? 380 : 1000, alt = N ? 32 : 36, L = N ? 112 : 210, R = N ? 48 : 80, T = 26, H = T + alt * v.length + 24, max = Math.max(...v.flatMap(q => [q.p.pg, q.p.attesa])) * 1.05, X = (q) => L + Math.max(0, q) / max * (W - L - R);
    const su = v[0], giu = v.at(-1);
    return cap('players', 'Promise and reality', `${su.d > .5 ? `${su.p.name} beats his preseason projection by ${f1(su.d)} points a game` : 'No one is really beating the preseason projection'}${giu.d < -.5 ? `; ${giu.p.name} is ${f1(-giu.d)} short` : ''}.`,
        `${svg(W, H, `<text x="${L}" y="14" class="fs-asse">points a game</text>${tacche(0, max, N ? 4 : 8).map(t => `<path d="M${n1(X(t))} ${T}V${H - 22}" class="fs-filo"/><text x="${n1(X(t))}" y="${H - 5}" text-anchor="middle" class="fs-asse">${t}</text>`).join('')}
        ${v.map((q, i) => { const y = T + alt * (i + .5), c = pc(q.p.pos); return `<g ${scheda(q.p, A, [['Projected', f1(q.p.attesa)], ['Difference', seg(q.d), q.d >= 0 ? 'good' : 'bad']])}><rect x="0" y="${y - alt / 2}" width="${W}" height="${alt}" fill="transparent"/><text x="${L - 14}" y="${y + 5}" text-anchor="end" class="fs-nome">${esc(chi(q.p))}</text><path d="M${n1(X(q.p.attesa))} ${y}H${n1(X(q.p.pg))}" stroke="${c}" stroke-width="7" opacity=".4"/><circle cx="${n1(X(q.p.attesa))}" cy="${y}" r="6" fill="var(--bg-primary)" stroke="${c}" stroke-width="2.5"/><circle cx="${n1(X(q.p.pg))}" cy="${y}" r="7.5" fill="${c}"/><text x="${W}" y="${y + 5}" text-anchor="end" class="fs-nome ${Math.abs(q.d) < .05 ? '' : q.d > 0 ? 'fs-su' : 'fs-giu'}">${seg(q.d)}</text></g>`; }).join('')}`, 'Projected and actual points a game')}
        <div class="fs-legenda"><span><i class="fs-vuoto"></i>preseason projection</span><span><i class="fs-pieno"></i>actual</span></div>${nota('Projections are Rotowire\'s, turned into Topina points and spread over 17 games.')}`);
}

/* ─── 11. La farfalla: quanto fanno e quanto concedono ─────────────────── */

function farfalla(A) {
    const N = stretto(), W = N ? 380 : 1000, alt = N ? 52 : 56, T = 30, H = T + alt * RUOLI.length, C = W / 2, g = N ? 25 : 40, pos = N ? 34 : 66, max = Math.max(...A.ruoli.flatMap(x => [x.pg, x.sub, x.media, x.subMedia])), S = (v) => Math.max(0, v) / max * (C - g - pos);
    const conc = [...A.ruoli].filter(x => ATTACCO.includes(x.r)).sort((a, b) => a.subPosto - b.subPosto), facile = conc[0], duro = conc.at(-1);
    return cap('matchups', 'What they score, what they allow', `Against the ${nick(A.abbr)}, ${NOMI[facile.r]} have the best day (${f1(facile.sub)} points a game, ${ord(facile.subPosto)} most allowed). It is hardest for ${NOMI[duro.r]}: ${f1(duro.sub)}.`,
        `${svg(W, H, `<text x="${C - g}" y="15" text-anchor="end" class="fs-asse">they score</text><text x="${C + g}" y="15" class="fs-asse">they allow</text>
        ${A.ruoli.map((x, i) => { const y = T + alt * (i + .5), h = N ? 26 : 30, a = S(x.pg), b = S(x.sub), dopo = (v, m) => (m > v - 4 && m < v + (N ? 46 : 62) ? Math.max(v, m) : v); return `<g ${ttAttr({ occhiello: x.r, titolo: `${f1(x.pg)} scored, ${f1(x.sub)} allowed`, righe: [['Scoring rank', ord(x.posto)], ['Average scored', f1(x.media)], ['Most allowed', ord(x.subPosto)]] })}>
            <rect x="${n1(C - g - a)}" y="${y - h / 2}" width="${n1(a)}" height="${h}" rx="4" fill="${pc(x.r)}"/><rect x="${C + g}" y="${y - h / 2}" width="${n1(b)}" height="${h}" rx="4" fill="${pc(x.r)}" fill-opacity=".45"/>
            <path d="M${n1(C - g - S(x.media))} ${y - h / 2 - 5}v${h + 10}M${n1(C + g + S(x.subMedia))} ${y - h / 2 - 5}v${h + 10}" class="fs-media fs-media--forte"/>
            <text x="${C}" y="${y + 5}" text-anchor="middle" class="fs-ruolo" fill="${pc(x.r)}">${x.r}</text><text x="${n1(C - g - dopo(a, S(x.media)) - 9)}" y="${y + 6}" text-anchor="end" class="fs-num">${f1(x.pg)}</text><text x="${n1(C + g + dopo(b, S(x.subMedia)) + 9)}" y="${y + 6}" class="fs-num">${f1(x.sub)}</text></g>`; }).join('')}`, 'Topina points scored and allowed by position')}
        ${nota('The dashed marks are the NFL average.')}`);
}

/* ─── 12. Chi arriva ───────────────────────────────────────────────────── */

function prossime(A) {
    if (!A.restano.length) return '';
    const v = A.restano, peso = (r) => media(v.map(g => g.dif[r].posto)), o = [...ATTACCO].sort((a, b) => peso(a) - peso(b));
    const quando = (w) => (w === PLAYOFF.start ? 'Topina semifinals' : w === PLAYOFF.end ? 'Topina final' : `Week ${w}`);
    return cap('matchups', 'Who comes next', `${v.length > 1 ? `The ${v.length} games left are` : 'The game left is'} kindest to the ${NOMI[o[0]]} and toughest on the ${NOMI[o.at(-1)]}.`,
        `<div class="fs-prossime">${v.map(g => `<article class="${g.week >= PLAYOFF.start && g.week <= PLAYOFF.end ? 'is-topina' : ''}"><header>${logoNfl(g.opp)}<div><small>${quando(g.week)}</small><b>${g.casa ? 'vs' : 'at'} ${esc(nick(g.opp))}</b></div></header>
            <ul>${RUOLI.map(r => { const p = g.dif[r].posto, k = p <= 8 ? 1 : p <= 16 ? 2 : p <= 24 ? 3 : 4; return `<li${ttAttr({ occhiello: `${nick(g.opp)} against ${r}`, titolo: `${f1(g.dif[r].pg)} points allowed a game`, righe: [['Most allowed', `${ord(p)} of ${A.quante}`]] })}><span style="color:${pc(r)}">${r}</span><i class="fs-m${k}" style="--p:${Math.round((1 - (p - 1) / 31) * 100)}%"></i><em>${ord(p)}</em></li>`; }).join('')}</ul></article>`).join('')}</div>
        ${nota('A full green bar is a defense that gives that position plenty of points; 1st is the most generous of the 32.')}`);
}

/* ─── 13. Il posto, anno per anno ──────────────────────────────────────── */

function anni(A) {
    const v = A.anni; if (v.length < 3) return '';
    const N = stretto(), W = N ? 380 : 1000, H = N ? 360 : 400, L = N ? 30 : 46, R = N ? 58 : 90, T = 14, B = 30, X = (i) => L + i / (v.length - 1) * (W - L - R), Y = (p) => T + (p - 1) / 31 * (H - T - B);
    const fine = ATTACCO.map(r => ({ r, y: Y(v.at(-1).posti[r]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < fine.length; i++) fine[i].y = Math.max(fine[i].y, fine[i - 1].y + 18);
    for (let i = fine.length - 1, t = H - B; i >= 0; i--) { fine[i].y = Math.min(fine[i].y, t); t = fine[i].y - 18; }
    const curva = (r) => v.map((a, i) => { const x = X(i), y = Y(a.posti[r]); if (!i) return `M${n1(x)} ${n1(y)}`; const m = (X(i - 1) + x) / 2; return `C${n1(m)} ${n1(Y(v[i - 1].posti[r]))} ${n1(m)} ${n1(y)} ${n1(x)} ${n1(y)}`; }).join('');
    const d = ATTACCO.map(r => ({ r, d: v.at(-2).posti[r] - v.at(-1).posti[r] })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0], st = [...ATTACCO].sort((a, b) => media(v.map(x => x.posti[a])) - media(v.map(x => x.posti[b])))[0];
    return cap('matchups', 'The habit over the years', `Since ${v[0].y} the ${NOMI[st]} have been the surest bet here (on average ${ord(Math.round(media(v.map(x => x.posti[st]))))}). ${Math.abs(d.d) > 2 ? `The big change from ${v.at(-2).y}: ${NOMI[d.r]}, ${d.d > 0 ? 'up' : 'down'} ${Math.abs(d.d)} places.` : `Little has changed from ${v.at(-2).y}.`}`,
        `${svg(W, H, `${[1, 8, 16, 24, 32].map(p => `<path d="M${L} ${n1(Y(p))}H${W - R}" class="fs-filo"/><text x="${L - 8}" y="${n1(Y(p) + 4)}" text-anchor="end" class="fs-asse">${p}</text>`).join('')}${v.map((a, i) => `<text x="${n1(X(i))}" y="${H - 6}" text-anchor="middle" class="fs-asse">${N ? `’${String(a.y).slice(2)}` : a.y}</text>`).join('')}
        ${ATTACCO.map(r => `<path d="${curva(r)}" fill="none" stroke="${pc(r)}" stroke-width="${N ? 3 : 4}" stroke-linecap="round"/>${v.map((a, i) => `<circle cx="${n1(X(i))}" cy="${n1(Y(a.posti[r]))}" r="${N ? 5 : 6.5}" fill="${pc(r)}" class="fs-mio" ${ttAttr({ occhiello: `${a.y} · ${r}`, titolo: `${ord(a.posti[r])} of 32` })}/>`).join('')}`).join('')}
        ${fine.map(q => `<text x="${W - R + 14}" y="${n1(q.y + 5)}" class="fs-ruolo" fill="${pc(q.r)}">${q.r} ${ord(v.at(-1).posti[q.r])}</text>`).join('')}`, 'Fantasy rank by position, season by season')}
        ${nota('Rank among the 32 teams for Topina points at each position; 1 is the best.')}`);
}

/* ─── La linguetta ─────────────────────────────────────────────────────── */

const PARTI = [['verdict', 'Verdict'], ['players', 'Players'], ['workload', 'Workload'], ['matchups', 'Matchups']];
let ultimo = 0;

export async function disegnaFantasy(box, abbr, anno) {
    const io = ++ultimo, chiave = `${abbr}/${anno}/${stretto()}`;
    if (box.dataset.fatto === chiave) return;
    box.dataset.fatto = '';
    box.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
    let A = null; try { A = await fantasySquadra(abbr, anno); } catch (e) { console.warn('[fantasy squadra]', e); }
    if (io !== ultimo || !box.isConnected) return;
    if (!A || !A.g) { box.innerHTML = `<p class="nfl-news-empty">No games to analyse for ${anno} yet.</p>`; return; }
    const visti = new Set(); doppi = new Set(); for (const p of A.nostri) { const c = cognome(p.name); if (visti.has(c)) doppi.add(c); visti.add(c); }
    const html = [verdetto, chiPortaPunti, sciame, calendario, rischio, attese, flusso, uso, spostamento, sankey, farfalla, prossime, anni].map(f => { try { return f(A); } catch (e) { console.warn('[fantasy squadra]', f.name, e); return ''; } }).join('');
    box.innerHTML = `<div class="fs-pagina"><nav class="fs-indice" aria-label="Parts of the analysis">${PARTI.filter(([k]) => html.includes(`data-parte="${k}"`)).map(([k, n]) => `<button type="button" data-vai="${k}">${n}</button>`).join('')}<span>${A.ultima ? `${A.inCorso ? `After week ${A.ultima}` : `${anno} season`} · Topina League scoring` : ''}</span></nav>${html}</div>`;
    box.dataset.fatto = chiave;
    bindTooltipRicco(box);
    box.querySelector('.fs-indice').addEventListener('click', (e) => {
        const b = e.target.closest('[data-vai]'); if (!b) return;
        const c = box.querySelector(`[data-parte="${b.dataset.vai}"]`), barra = document.querySelector('.nfl-secnav')?.offsetHeight || 0;
        scrollTo({ top: c.getBoundingClientRect().top + scrollY - barra - 64, behavior: 'smooth' });
    });
}
