/**
 * La stagione come profilo di una tappa, prima vista di Schedule (calendario-squadra.js). Le settimane
 * vanno da sinistra a destra (sul telefono dall'alto in basso) e la linea sale con la forza
 * dell'avversaria, `g.voto`: punti sopra o sotto una squadra media, da `forzaOra` di nfl-analysis.js.
 * Sotto ogni partita, in colonna, punteggio, campo e tv. Un colore solo, quello della squadra, per le
 * vittorie; le note stanno sul disegno. CSS `.tappa-*`.
 */
import { nick, logoSvg } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { turno, primo, estero, pulitaCitta } from './mappa-viaggi.js?v=1';

const f1 = (n) => n.toFixed(1), media = (l) => l.reduce((a, g) => a + g.voto, 0) / l.length;
const PAROLE = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], parola = (n) => PAROLE[n] || n;
const bilancio = (l) => { const n = (e) => l.filter(g => g.esito === e).length; return `${n('W')}–${n('L')}${n('T') ? `–${n('T')}` : ''}`; };
const segno = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;

/** Le quattro partite di fila piu' dure della stagione regolare. */
function salita(T) {
    const r = T.filter(g => g.seasonType === 2); if (r.length < 8) return null; let m = null;
    for (let i = 0; i + 4 <= r.length; i++) { const l = r.slice(i, i + 4), v = media(l); if (!m || v > m.v) m = { l, v }; }
    return m.l;
}

export function fraseProfilo(T, corrente) {
    const dopo = T.filter(g => !g.punti), prima = T.filter(g => g.punti), S = salita(T), noti = S && `Weeks ${S[0].weekNum} to ${S[3].weekNum}`;
    if (corrente && prima.length >= 4 && dopo.length === 1) return `One game left, ${dopo[0].casa ? 'against' : 'at'} the ${nick(dopo[0].opp)}.`;
    if (corrente && prima.length >= 4 && dopo.length) {
        const d = media(dopo) - media(prima), n = dopo.length;
        return d > 1.2 ? `The last ${parola(n)} games are harder than the ones before.` : d < -1.2 ? `The hard part is over: the last ${parola(n)} games are easier.` : `The last ${parola(n)} games are about as hard as the rest.`;
    }
    if (!S) return 'How hard the schedule is, game by game.';
    return S.every(g => g.esito) ? `The hardest ${T.some(g => g.seasonType === 3) ? 'regular season ' : ''}stretch was ${noti}, and they went ${bilancio(S)}.` : `The hardest stretch is ${noti}.`;
}

/** Curva morbida per i punti; `gira` = il tempo scende. */
const curva = (P, gira) => P.map(([x, y], i) => { if (!i) return `M${f1(x)},${f1(y)}`; const [a, b] = P[i - 1]; return gira ? `C${f1(a)},${f1((b + y) / 2)} ${f1(x)},${f1((b + y) / 2)} ${f1(x)},${f1(y)}` : `C${f1((a + x) / 2)},${f1(b)} ${f1((a + x) / 2)},${f1(y)} ${f1(x)},${f1(y)}`; }).join('');

export function profiloHTML(T, W, { abbr, noi, apri, punta }) {
    const gira = W < 700, N = []; let prec = null;
    for (const g of T) { if (prec && g.seasonType === 2 && prec.seasonType === 2 && g.weekNum - prec.weekNum === 2) N.push(null); N.push(g); prec = g; }
    const S = salita(T), voti = [...T.map(g => g.voto), noi ?? 0], lo = Math.min(-3, ...voti), hi = Math.max(3, ...voti);
    // le due note: la vittoria sulla piu' forte e la sconfitta con la piu' debole
    const V = T.filter(g => g.esito === 'W').sort((a, b) => b.voto - a.voto)[0], P = T.filter(g => g.esito === 'L').sort((a, b) => a.voto - b.voto)[0], nota = (g) => (g === V ? 'Best win' : g === P ? 'Worst loss' : '');
    const campo = (g) => (estero(g) ? pulitaCitta(g.citta).replace('Mexico City', 'Mexico').replace('Rio De Janeiro', 'Rio') : g.neutro ? 'Neutral' : g.casa ? 'Home' : 'Away'), punti = (g) => (g.punti ? `${g.score}–${g.oppScore}` : primo(g, true)), tv = (g) => (g.tv || '').replace('Prime Video', 'Prime');
    const segna = (g, x, y, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" class="${g.esito === 'W' ? 'vinta' : g.punti ? 'persa' : 'futura'}"/>${g.esito ? `<text x="${f1(x)}" y="${f1(y)}" dy=".36em" text-anchor="middle" class="tappa-esito${g.esito === 'W' ? ' su' : ''}">${g.esito}</text>` : ''}`;
    const tacche = [-10, -5, 0, 5, 10].filter(t => t >= lo - .5 && t <= hi + .5), dettoS = S && `Hardest four${gira ? '' : ' in a row'}${S.some(g => g.esito) ? `, ${bilancio(S)}${S.every(g => g.esito) ? '' : ' so far'}` : ''}`;
    const etichetta = `role="group" aria-label="${esc(T.map(g => `Week ${turno(g)} ${g.casa ? 'vs' : 'at'} ${nick(g.opp)} ${primo(g)}, opponent ${segno(g.voto)}`).join('; '))}"`;

    if (gira) {
        const R = 46, top = 44, H = top + N.length * R + 6, x0 = 34, x1 = W - 74, X = (v) => x0 + 20 + (v - lo) / (hi - lo) * (x1 - x0 - 62), Y = (i) => top + (i + .5) * R, Q = N.map((g, i) => g && { g, i, x: X(g.voto), y: Y(i) }).filter(Boolean), ult = Q.filter(q => q.g.punti).length;
        const sopra = Q.map(q => [q.x, q.y]), d = curva(sopra, true), area = `${d}L${x0},${f1(Q[Q.length - 1].y)}L${x0},${f1(Q[0].y)}Z`, i0 = S && Q.find(q => q.g === S[0]).i, i1 = S && Q.find(q => q.g === S[3]).i;
        // la nota sta fra due righe del tratto duro, dal lato dove la linea non passa
        let ns = null; if (S) { const l = dettoS.length * 7, m = []; for (let i = i0; i < i1; i++) { const a = Q.find(q => q.i === i), b = Q.find(q => q.i === i + 1); if (a && b) { const x = (a.x + b.x) / 2; m.push({ x: x0 + 8, fine: 'start', c: x - x0 - 8 - l, y: top + (i + 1) * R }, { x: x1, fine: 'end', c: x1 - l - x, y: top + (i + 1) * R }); } } ns = m.sort((a, b) => b.c - a.c)[0]; }
        return `<svg class="cl2-svg tappa" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${etichetta}>${S ? `<rect x="${x0}" y="${top + i0 * R}" width="${W - x0}" height="${(i1 - i0 + 1) * R}" class="tappa-dura"/>` : ''}
            <path d="${area}" class="tappa-terra"/>${tacche.map(t => `<path d="M${f1(X(t))},${top - 8}V${H - 6}" class="tappa-tacca${t ? '' : ' zero'}"/><text x="${f1(X(t))}" y="${top - 14}" text-anchor="middle">${t ? segno(t).replace('.0', '') : 'Average'}</text>`).join('')}
            <text x="0" y="12">Weaker</text><text x="${x1}" y="12" text-anchor="end">Stronger</text>
            <path d="${curva(sopra.slice(0, Math.max(1, ult)), true)}" class="tappa-linea"/>${ult < Q.length ? `<path d="${curva(sopra.slice(Math.max(0, ult - 1)), true)}" class="tappa-linea poi"/>` : ''}
            ${N.map((g, i) => (g ? '' : `<text x="0" y="${Y(i)}" dy=".35em">Bye</text>`)).join('')}
            ${Q.map(({ g, i, x, y }) => `<g${apri(g).replace('class="', 'class="tappa-gara ')}${punta(g)}><rect x="0" y="${f1(y - R / 2)}" width="${W}" height="${R}" class="tappa-presa"/><text x="0" y="${f1(y)}" dy=".35em" class="forte">${turno(g)}</text>${segna(g, x, y, 10)}${logoSvg(g.opp, x + 14, y - 14, 28)}${nota(g) ? `<text x="${f1(x - 15)}" y="${f1(y)}" dy=".35em" text-anchor="end" class="tappa-nota">${nota(g)}</text>` : ''}<text x="${W}" y="${f1(y - 2)}" text-anchor="end" class="forte${g.esito === 'W' ? ' vince' : ''}">${punti(g)}</text><text x="${W}" y="${f1(y + 14)}" text-anchor="end" class="${estero(g) ? 'fuori' : ''}" style="font-size:11.5px">${esc([campo(g), estero(g) ? '' : tv(g)].filter(Boolean).join(', '))}</text></g>`).join('')}
            ${ns ? `<text x="${ns.x}" y="${ns.y}" dy=".35em" text-anchor="${ns.fine}" class="tappa-nota">${dettoS}</text>` : ''}</svg>`;
    }

    const x0 = 78, passo = (W - x0) / N.length, top = 66, alto = 300, fondo = top + alto, X = (i) => x0 + (i + .5) * passo, Y = (v) => top + 34 + (hi - v) / (hi - lo) * (alto - 84), H = fondo + 100, lg = Math.min(36, passo - 12);
    const Q = N.map((g, i) => g && { g, i, x: X(i), y: Y(g.voto) }).filter(Boolean), ult = Q.filter(q => q.g.punti).length, sopra = Q.map(q => [q.x, q.y]), chiudi = (l) => `${curva(l)}L${f1(l[l.length - 1][0])},${fondo}L${f1(l[0][0])},${fondo}Z`, dura = S && Q.filter(q => S.includes(q.g)), righe = [['Week', 22], ['Score', 46], ['Where', 68], ['TV', 88]];
    const oggi = ult && ult < Q.length ? (Q[ult - 1].x + Q[ult].x) / 2 : null, cima = dura && Math.min(...dura.map(q => q.y)) - lg - 34;
    // il nome della squadra sulla sua linea, il piu' a destra possibile senza toccare punti, loghi e curva
    let nx = W; if (noi != null) { const y = Y(noi) - 12, l = nick(abbr).length * 8 + 40, libero = (a) => !Q.some((q, k) => (q.x + (nota(q.g) ? 42 : 20) > a && q.x - (nota(q.g) ? 42 : 20) < a + l && y > q.y - 24 - lg && y < q.y + (nota(q.g) ? 44 : 20)) || (k && q.x > a && Q[k - 1].x < a + l && (q.y - y + 4) * (Q[k - 1].y - y + 4) < 0)); for (let a = W - l; a > x0; a -= 8) if (libero(a)) { nx = a + l; break; } }
    const su = Math.max(0, Math.min(cima ?? 1e9, ...Q.map(q => q.y - 16 - lg), noi != null ? Y(noi) - 20 : 1e9) - 22);
    return `<svg class="cl2-svg tappa" width="${W}" height="${f1(H - su)}" viewBox="0 ${f1(su)} ${W} ${f1(H - su)}" ${etichetta}>
        <path d="${chiudi(sopra)}" class="tappa-terra"/>${dura ? `<path d="${chiudi(dura.map(q => [q.x, q.y]))}" class="tappa-terra dura"/>` : ''}
        ${tacche.map(t => `<path d="M${x0},${f1(Y(t))}H${W}" class="tappa-tacca${t ? '' : ' zero'}"/><text x="0" y="${f1(Y(t))}" dy=".35em">${t ? `${segno(t).replace('.0', '')} points` : 'Average'}</text>`).join('')}
        ${noi != null ? `<path d="M${x0},${f1(Y(noi))}H${W}" class="tappa-noi"/><text x="${f1(nx)}" y="${f1(Y(noi) - 7)}" text-anchor="end" class="tappa-nota vince">${esc(nick(abbr))} ${segno(noi)}</text>` : ''}
        <path d="${curva(sopra.slice(0, Math.max(1, ult)))}" class="tappa-linea"/>${ult < Q.length ? `<path d="${curva(sopra.slice(Math.max(0, ult - 1)))}" class="tappa-linea poi"/>` : ''}
        ${oggi ? `<path d="M${f1(oggi)},${fondo - 26}V${H}" class="tappa-oggi"/><text x="${f1(oggi + 8)}" y="${fondo - 14}">Still to play</text>` : ''}
        <path d="M${x0},${fondo}H${W}" class="tappa-tacca zero"/>${righe.map(([t, y]) => `<text x="0" y="${fondo + y}">${t}</text>`).join('')}
        ${N.map((g, i) => (g ? '' : `<text x="${f1(X(i))}" y="${fondo + 22}" text-anchor="middle">Bye</text>`)).join('')}
        ${dura ? `<path d="M${f1(dura[0].x)},${f1(cima + 8)}v-6H${f1(dura[3].x)}v6" class="tappa-graffa"/><text x="${f1((dura[0].x + dura[3].x) / 2)}" y="${f1(cima - 6)}" text-anchor="middle" class="tappa-nota">${dettoS}</text>` : ''}
        ${Q.map(({ g, i, x, y }) => `<g${apri(g).replace('class="', 'class="tappa-gara ')}${punta(g)}><rect x="${f1(x - passo / 2)}" y="${top}" width="${f1(passo)}" height="${H - top}" class="tappa-presa"/>${segna(g, x, y, 11)}${logoSvg(g.opp, x - lg / 2, y - 16 - lg, lg)}${nota(g) ? `<text x="${f1(x)}" y="${f1(y + 27)}" text-anchor="middle" class="tappa-nota">${nota(g)}</text>` : ''}<text x="${f1(x)}" y="${fondo + 22}" text-anchor="middle">${turno(g)}</text><text x="${f1(x)}" y="${fondo + 46}" text-anchor="middle" class="forte${g.esito === 'W' ? ' vince' : ''}" style="font-size:14px">${punti(g)}</text><text x="${f1(x)}" y="${fondo + 68}" text-anchor="middle" class="${estero(g) ? 'fuori' : ''}" style="font-size:12px">${esc(campo(g))}</text><text x="${f1(x)}" y="${fondo + 88}" text-anchor="middle" style="font-size:11.5px">${esc(tv(g))}</text></g>`).join('')}</svg>`;
}
