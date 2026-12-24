/**
 * Analysis (#nfl-analysis): i cinque disegni nati da quelli di Draft Review,
 * riportati sulle squadre NFL: affidabilita' (risk/return), division
 * (beeswarm), stagione partita per partita (calendario della rosa), posto
 * dell'anno prima contro quello di adesso (slopegraph), yard contro punti
 * (usage/production). CSS `.na-*`.
 */
import { testa, nick, logoNfl, logoSvg } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { ord } from './analisi-nfl.js?v=1';

const stretto = () => matchMedia('(max-width: 600px)').matches;
const media = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
const segno = (v, d = 1) => `${+v.toFixed(d) > 0 ? '+' : ''}${v.toFixed(d).replace(/^-(0(\.0+)?)$/, '$1').replace('-', '−')}`;
const ora = (A) => A.inCorso && A.resta;
const collega = (A, s, tip, dentro) => `<a href="#nfl-team/${s.abbr}/${A.year}" aria-label="${esc(tip)}"><title>${esc(tip)}</title>${dentro}</a>`;

/** Numeri tondi per un asse. */
function tacche(min, max, n = 5) {
    const g = (max - min) / n, m = 10 ** Math.floor(Math.log10(g)), k = g / m, p = (k >= 5 ? 5 : k >= 2 ? 2 : 1) * m, v = [];
    for (let x = Math.ceil(min / p) * p; x <= max + 1e-9; x += p) v.push(+x.toFixed(6));
    return v;
}

/** I loghi troppo vicini si scostano quel tanto che basta a riconoscerli. */
function scosta(p, d, W, H) {
    for (let giro = 0; giro < 60; giro++) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        let dx = p[j].cx - p[i].cx, dy = p[j].cy - p[i].cy; const q = Math.hypot(dx, dy) || .01;
        if (q >= d) continue;
        const k = (d - q) / q / 2; dx *= k; dy *= k;
        p[i].cx -= dx; p[i].cy -= dy; p[j].cx += dx; p[j].cy += dy;
    }
    p.forEach(a => { a.cx = Math.min(W, Math.max(a.x0, a.cx)); a.cy = Math.min(H, Math.max(a.y0, a.cy)); });
}

/** Campo coi loghi. `angoli`: le scritte nei quattro angoli (as, ad, bs, bd). */
function campo(A, punti, { xl, yl, fx = String, fy = String, medie, linea, angoli = [], aria }) {
    const N = stretto(), W = N ? 380 : 1000, H = N ? 400 : 500, L = N ? 34 : 50, R = 8, T = 30, B = 46, lato = N ? 24 : 38;
    const est = (v) => { const a = Math.min(...v), b = Math.max(...v), g = (b - a) * .07 || 1; return [a - g, b + g]; };
    const [x0, x1] = est(punti.map(p => p.x)), [y0, y1] = est(punti.map(p => p.y));
    const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - R), Y = (v) => H - B - (v - y0) / (y1 - y0) * (H - T - B);
    const m = lato / 2, p = punti.map(q => ({ ...q, cx: X(q.x), cy: Y(q.y), x0: L + m, y0: T + m }));
    scosta(p, lato * .82, W - R - m, H - B - m);
    const [as, ad, bs, bd] = angoli, scr = (t, x, y, fine) => (t ? `<text x="${x}" y="${y}" class="lc-angolo"${fine ? ' text-anchor="end"' : ''}>${t}</text>` : '');
    const ret = linea ? `<path d="M${X(x0).toFixed(1)} ${Y(linea(x0)).toFixed(1)}L${X(x1).toFixed(1)} ${Y(linea(x1)).toFixed(1)}" class="lc-mediana"/>` : '';
    const med = medie ? `<path d="M${X(medie[0]).toFixed(1)} ${T}V${H - B}M${L} ${Y(medie[1]).toFixed(1)}H${W - R}" class="na-media"/>` : '';
    return `<svg class="na-campo" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="lc-zona"/>
        <g class="na-assi">${tacche(x0, x1, N ? 4 : 7).map(v => `<text x="${X(v).toFixed(1)}" y="${H - B + 18}" text-anchor="middle">${fx(v)}</text>`).join('')}${tacche(y0, y1).map(v => `<text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${fy(v)}</text>`).join('')}
        <text x="${L}" y="16">↑ ${yl}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${xl} →</text></g>${med}${ret}
        ${scr(as, L + 10, T + 20)}${scr(ad, W - R - 10, T + 20, 1)}${scr(bs, L + 10, H - B - 10)}${scr(bd, W - R - 10, H - B - 10, 1)}
        ${p.map(q => collega(A, q.s, q.tip, `<g class="lc-squadra">${logoSvg(q.s.abbr, q.cx - m, q.cy - m, lato)}</g>`)).join('')}</svg>`;
}

/* ─── Di chi ci si puo' fidare ─────────────────────────────────────────── */

export function fiduciaHTML(A) {
    const v = A.squadre.filter(s => s.gare.length >= 5).map(s => { const y = media(s.gare.map(g => g.resa)); return { s, y, x: Math.sqrt(media(s.gare.map(g => (g.resa - y) ** 2))) }; });
    if (v.length < 20) return '';
    v.forEach(p => { p.tip = `${p.s.name}: ${segno(p.y)} points a game against an average team, swinging ±${p.x.toFixed(1)}`; });
    const buone = v.filter(p => p.y >= 2).sort((a, b) => a.x - b.x), c = buone[0], m = buone[buone.length - 1], N = stretto();
    return `<section class="nh-cap" data-cap="fiducia">
        ${testa('Who you can trust', c && m !== c ? `Among the good teams the ${nick(c.s.abbr)} ${ora(A) ? 'are' : 'were'} the steadiest, the ${nick(m.s.abbr)} the hardest to read.` : 'How good each team is, and how much it changes from week to week.')}
        <div class="nh-grafico">${campo(A, v, { xl: 'Swing from game to game', yl: 'Average level', fy: v0 => segno(v0, 0), fx: v0 => `±${v0}`, medie: [media(v.map(p => p.x)), 0], angoli: N ? [] : ['Good and steady', 'Good, but up and down', 'Weak every week', 'Weak, with a surprise in them'], aria: 'Average level of play against how much it swings, for the 32 teams' })}</div>
        <p class="pm-note">Up is better play, right is less predictable. Both are in points against an average team, with opponent and home field taken out. The dashed lines are the league average.</p>
    </section>`;
}

/* ─── Le division ──────────────────────────────────────────────────────── */

export function divisioniHTML(A) {
    const per = {};
    A.squadre.forEach(s => (per[NFL_TEAMS[s.abbr].division] ||= []).push(s));
    const d = Object.entries(per).map(([nome, sq]) => ({ nome, sq: [...sq].sort((a, b) => a.tot - b.tot), m: media(sq.map(s => s.tot)) })).sort((a, b) => b.m - a.m);
    const N = stretto(), W = N ? 380 : 1000, L = N ? 76 : 120, R = N ? 44 : 70, T = 26, riga = N ? 46 : 54, lato = N ? 28 : 40, H = T + riga * d.length + 8;
    const tot = A.squadre.map(s => s.tot), a = Math.min(...tot) - .6, b = Math.max(...tot) + .6, X = (v) => L + lato / 2 + (v - a) / (b - a) * (W - L - R - lato);
    const largo = [...d].sort((p, q) => (q.sq[3].tot - q.sq[0].tot) - (p.sq[3].tot - p.sq[0].tot))[0];
    return `<section class="nh-cap" data-cap="divisioni">
        ${testa('The toughest division', `The ${d[0].nome} ${ora(A) ? 'is' : 'was'} the strongest division, the ${d[d.length - 1].nome} the weakest.`)}
        <div class="nh-grafico"><svg class="na-campo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength of the 32 teams by division">
            <g class="na-assi">${tacche(a, b, N ? 4 : 7).map(v => `<path d="M${X(v).toFixed(1)} ${T}V${H - 6}" class="${v ? 'na-riga' : 'na-media'}"/><text x="${X(v).toFixed(1)}" y="16" text-anchor="middle">${segno(v, 0)}</text>`).join('')}</g>
            ${d.map((v, i) => { const cy = T + riga * i + riga / 2; let prima = -99, su = 1;
        return `<text x="0" y="${cy + 5}" class="na-nome">${v.nome}</text><path d="M${X(v.sq[0].tot).toFixed(1)} ${cy}H${X(v.sq[3].tot).toFixed(1)}" class="na-corda"/>${v.sq.map(s => { const cx = X(s.tot), vicino = cx - prima < lato * .7; prima = cx; su = vicino ? -su : 1; return collega(A, s, `${s.name}: ${segno(s.tot)} points, ${s.record}`, `<g class="lc-squadra">${logoSvg(s.abbr, cx - lato / 2, cy - lato / 2 + (vicino ? su * 11 : 0), lato)}</g>`); }).join('')}<text x="${W}" y="${cy + 6}" text-anchor="end" class="na-valore ${v.m > .5 ? 'su' : v.m < -.5 ? 'giu' : ''}">${segno(v.m)}</text>`; }).join('')}</svg></div>
        <p class="pm-note">Each logo sits at the team's strength in points against an average team. The number on the right is the average of the four. The widest gap inside a division ${ora(A) ? 'is' : 'was'} in the ${largo.nome}, ${(largo.sq[3].tot - largo.sq[0].tot).toFixed(1)} points from first to last.</p>
    </section>`;
}

/* ─── La stagione partita per partita ──────────────────────────────────── */

export function stagioneHTML(A) {
    const sett = Array.from({ length: A.ultima }, (_, i) => i + 1), serie = (s) => { let n = 0, m = 0; for (const g of s.gare) { n = g.scarto > 0 ? n + 1 : 0; m = Math.max(m, n); } return m; };
    const lunghe = A.squadre.map(s => ({ s, n: serie(s) })).sort((a, b) => b.n - a.n), max = lunghe.filter(x => x.n === lunghe[0].n);
    const colpo = A.squadre.flatMap(s => s.gare.map(g => ({ s, g }))).sort((a, b) => b.g.resa - a.g.resa)[0];
    const cella = (s, w) => { const g = s.gare.find(x => x.week === w);
        if (!g) return '<td class="vuota">–</td>';
        const e = g.scarto > 0 ? 'Won' : g.scarto < 0 ? 'Lost' : 'Tied', k = g.resa >= 14 ? 1 : g.resa >= 4 ? 2 : g.resa > -4 ? 3 : g.resa > -14 ? 4 : 5;
        return `<td class="na-c${k}" title="${esc(`${s.name}, Week ${w} ${g.casa ? 'vs' : 'at'} ${A.di[g.opp].name}: ${e.toLowerCase()} ${g.pf}–${g.pa}. Level ${segno(g.resa)}`)}">${segno(g.scarto, 0)}</td>`; };
    return `<section class="nh-cap" data-cap="stagione">
        ${testa('The season, game by game', `The best game of the year ${ora(A) ? 'is still' : 'was'} the ${nick(colpo.s.abbr)} in Week ${colpo.g.week}, ${colpo.g.pf}–${colpo.g.pa} ${colpo.g.casa ? 'against' : 'at'} the ${nick(colpo.g.opp)}.`)}
        <div class="na-mappa-box"><table class="na-mappa na-stagione"><thead><tr><th scope="col">Team</th>${sett.map(w => `<th scope="col">${w}</th>`).join('')}</tr></thead>
        <tbody>${A.squadre.map(s => `<tr><th scope="row"><a href="#nfl-team/${s.abbr}/${A.year}" aria-label="${esc(s.name)}">${logoNfl(s.abbr)}<span>${esc(nick(s.abbr))}</span></a></th>${sett.map(w => cella(s, w)).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="pm-note">Teams from strongest to weakest, one column per week. The number is the final margin, the color is how well they played once the opponent is taken into account, so a green loss is a good game against a strong team. The longest winning streak: ${max.length > 3 ? `${max.length} teams` : max.map(x => esc(nick(x.s.abbr))).join(', ')}, ${max[0].n} in a row.</p>
    </section>`;
}

/* ─── Rispetto all'anno prima ──────────────────────────────────────────── */

export function annoHTML(A, P) {
    const v = A.squadre.map(s => ({ s, da: P.di[s.abbr].rank, a: s.rank })).map(x => ({ ...x, d: x.da - x.a }));
    const [su] = [...v].sort((a, b) => b.d - a.d), [giu] = [...v].sort((a, b) => a.d - b.d);
    const N = stretto(), W = N ? 380 : 1000, r = N ? 25 : 27, T = 34, H = T + r * 32, lato = N ? 20 : 23, xa = N ? 136 : 300, xb = W - xa, y = (n) => T + (n - .5) * r;
    const riga = (x) => { const forte = Math.abs(x.d) >= 12, k = forte ? (x.d > 0 ? 'su' : 'giu') : '', c = (xa + xb) / 2;
        return collega(A, x.s, `${x.s.name}: ${ord(x.da)} in ${P.year}, ${ord(x.a)} in ${A.year}`, `<g class="na-salto ${k}"><path d="M${xa} ${y(x.da).toFixed(1)}C${c} ${y(x.da).toFixed(1)} ${c} ${y(x.a).toFixed(1)} ${xb} ${y(x.a).toFixed(1)}"/>
            <text x="${xa - lato - 14}" y="${(y(x.da) + 5).toFixed(1)}" text-anchor="end">${esc(nick(x.s.abbr))} <tspan>${x.da}</tspan></text>${logoSvg(x.s.abbr, xa - lato - 6, y(x.da) - lato / 2, lato)}${logoSvg(x.s.abbr, xb + 6, y(x.a) - lato / 2, lato)}<text x="${xb + lato + 14}" y="${(y(x.a) + 5).toFixed(1)}"><tspan>${x.a}</tspan> ${esc(nick(x.s.abbr))}</text></g>`); };
    const n = v.filter(x => Math.abs(x.d) >= 12).length;
    return `<section class="nh-cap" data-cap="anno">
        ${testa(`${P.year} against ${A.year}`, su.d < 3 ? 'Almost nobody moved from last season.' : `The ${nick(su.s.abbr)} climbed ${su.d} places from last season, the ${nick(giu.s.abbr)} fell ${-giu.d}.`)}
        <div class="nh-grafico"><svg class="na-campo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength rank in ${P.year} and in ${A.year}"><text x="${xa}" y="18" text-anchor="end" class="na-nome">End of ${P.year}</text><text x="${xb}" y="18" class="na-nome">${ora(A) ? `${A.year} so far` : `End of ${A.year}`}</text>${v.sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).map(riga).join('')}</svg></div>
        <p class="pm-note">Place in the strength ranking, 1 is the best. In color the ${n} teams that moved 12 places or more.</p>
    </section>`;
}

/* ─── Yard e punti ─────────────────────────────────────────────────────── */

export function yardeHTML(A) {
    const v = A.squadre.filter(s => s.yarde > 0 && s.gare.length).map(s => ({ s, x: s.yarde, y: media(s.gare.map(g => g.pf)) }));
    if (v.length < 20) return '';
    const mx = media(v.map(p => p.x)), my = media(v.map(p => p.y)), b = media(v.map(p => (p.x - mx) * (p.y - my))) / media(v.map(p => (p.x - mx) ** 2)), linea = (x) => my + b * (x - mx);
    v.forEach(p => { p.d = p.y - linea(p.x); p.tip = `${p.s.name}: ${p.x.toFixed(0)} yards and ${p.y.toFixed(1)} points a game, ${segno(p.d)} against what those yards usually bring`; });
    const o = [...v].sort((a, c) => c.d - a.d), su = o[0], giu = o[o.length - 1], N = stretto();
    return `<section class="nh-cap" data-cap="yarde">
        ${testa('Do the yards become points', `The ${nick(su.s.abbr)} ${ora(A) ? 'score' : 'scored'} ${su.d.toFixed(1)} points a game more than their yards suggest, the ${nick(giu.s.abbr)} ${Math.abs(giu.d).toFixed(1)} fewer.`)}
        <div class="nh-grafico">${campo(A, v, { xl: 'Yards per game', yl: 'Points per game', linea, angoli: N ? [] : ['More points than yards', '', '', 'Yards that go to waste'], aria: 'Yards per game against points per game for the 32 teams' })}</div>
        <p class="pm-note">The line is what those yards usually bring this season. Above it come short fields, red zone touchdowns and scores by the defense or on returns, below it turnovers and field goals.</p>
    </section>`;
}
