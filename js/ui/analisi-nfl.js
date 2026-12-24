/**
 * Analysis (#nfl-analysis): i disegni e le frasi. I conti stanno in
 * data/nfl-analysis.js, il montaggio in sections/nfl-analysis.js. CSS `.na-*`.
 * Ogni capitolo risponde a una domanda e la sua frase e' la risposta.
 */
import { testa, nick, logoNfl, logoSvg } from './hub-nfl.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { FASCE, fasciaDi, REPARTI, pregi, difetti } from '../data/nfl-analysis.js?v=2';

export const ord = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const segno = (v, d = 1) => `${v > 0 && v.toFixed(d) !== (0).toFixed(d) ? '+' : ''}${v.toFixed(d).replace(/^-(0(\.0+)?)$/, '$1').replace('-', '−')}`;
const punti = (v) => { const n = Math.abs(v).toFixed(1).replace(/\.0$/, ''); return `${n} point${n === '1' ? '' : 's'}`; };
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`);
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
const pc = (p) => `${Math.min(99, Math.max(1, Math.round(p * 100)))}%`;
/** "is" a stagione in corso, "was" a stagione chiusa. */
const tempo = (A, ora, dopo) => (A.inCorso && A.resta ? ora : dopo);
const tono = (rank) => (rank <= 8 ? 'su' : rank >= 25 ? 'giu' : '');

/* ─── Testata ──────────────────────────────────────────────────────────── */

export function heroHTML(A, anni) {
    const [a, b] = A.squadre, ultima = A.squadre[31], forti = A.squadre.filter(s => fasciaDi(s).key === 'top');
    const fonda = [...A.squadre].sort((x, y) => x.offRank - y.offRank)[0], muro = [...A.squadre].sort((x, y) => x.difRank - y.difRank)[0];
    const pari = a.tot - b.tot < .5;
    return `<div class="na-hero"><svg viewBox="0 0 860 260" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g class="nh-schema"><path d="M0 214H860" stroke-dasharray="11 9"/>${A.squadre.slice().reverse().map((s, i) => { const h = 24 + (s.tot - ultima.tot) / (a.tot - ultima.tot || 1) * 160; return `<path d="M${18 + i * 26} 214V${(214 - h).toFixed(0)}h13V214"/>`; }).join('')}</g></svg>
        <div class="na-hero-in"><div><p>NFL Analysis, ${A.resta ? `through Week ${A.ultima}` : `${A.year} regular season`}</p>
            <h1>${pari ? `The ${nick(a.abbr)} and the ${nick(b.abbr)} ${tempo(A, 'are', 'were')} the teams to beat.` : `The ${nick(a.abbr)} ${tempo(A, 'are', 'were')} the team to beat.`}</h1>
            <p class="na-hero-sotto">${forti.length > 1 ? `${forti.length} teams ${tempo(A, 'stand', 'stood')} above the rest. ` : ''}The best offense ${tempo(A, 'belongs', 'belonged')} to the ${nick(fonda.abbr)}, the best defense to the ${nick(muro.abbr)}. The ${nick(ultima.abbr)} ${tempo(A, 'are', 'were')} at the bottom.</p></div>
            <label class="lc-field"><span>Season</span><select id="na-anno" data-pick="year">${anni.map(y => `<option${y === A.year ? ' selected' : ''}>${y}</option>`).join('')}</select></label></div></div>`;
}

export const CAPITOLI = (A) => [['forza', 'Strength'], ['squadra', 'Team report'], ['reparti', 'Strong and weak spots'], ['stagione', 'Game by game'], ['forma', 'Form'], ['fiducia', 'Consistency'], ['fortuna', 'Luck'], ['divisioni', 'Divisions'], ['anno', 'Last season'], ['yarde', 'Yards and points'],
    ...(A.giornata.length ? [['pronostici', 'Next games']] : []), ['calendario', 'Schedule'], ['conta', 'What matters'], ['confronto', 'Compare'], ['tabella', 'Table']];
export const indiceHTML = (A) => `<nav class="na-indice" aria-label="Chapters">${CAPITOLI(A).map(([k, n]) => `<button type="button" data-vai="${k}">${n}</button>`).join('')}</nav>`;

/* ─── Chi e' forte: i cinque gruppi ────────────────────────────────────── */

export function fasceHTML(A) {
    const gruppi = FASCE.map(f => ({ ...f, v: A.squadre.filter(s => fasciaDi(s) === f) })).filter(f => f.v.length);
    const [a] = A.squadre, z = A.squadre[31];
    return `<section class="nh-cap" data-cap="forza">
        ${testa('Who is strong, who is weak', `${maiuscola(punti(a.tot - z.tot))} separate${tempo(A, '', 'd')} the ${nick(a.abbr)} from the ${nick(z.abbr)} on a neutral field.`)}
        <div class="na-fasce">${gruppi.map(f => `<div class="na-fascia na-fascia--${f.key}"><header><h3>${f.nome}</h3><p>${f.che}</p></header>
            <div>${f.v.map(s => `<button type="button" class="na-sq" data-squadra="${s.abbr}" aria-label="${esc(`${s.name}, ${segno(s.tot)} points, open the report`)}">${logoNfl(s.abbr)}<b>${esc(nick(s.abbr))}</b><span>${segno(s.tot)}</span></button>`).join('')}</div></div>`).join('')}</div>
        <p class="pm-note">The number is the margin expected against an average team on a neutral field. It comes from every score of the season, corrected for the opponent, with recent games counting a little more. Pick a team to read its report.</p>
    </section>`;
}

/* ─── La scheda di una squadra ─────────────────────────────────────────── */

/** Le frasi che spiegano una squadra. */
function ritratto(A, s) {
    const ora = A.inCorso && A.resta, noi = `The ${nick(s.abbr)}`, su = pregi(s).slice(0, 3), giu = difetti(s).slice(0, 3), f = [];
    const lato = (r) => (r <= 5 ? 'one of the best' : r <= 12 ? 'above average' : r <= 20 ? 'average' : r <= 27 ? 'below average' : 'one of the worst');
    const [lo, ld] = [lato(s.offRank), lato(s.difRank)], v = ora ? 'is' : 'was';
    f.push(lo === ld ? `Both the offense (${ord(s.offRank)}) and the defense (${ord(s.difRank)}) ${ora ? 'are' : 'were'} ${lo.replace('one of ', 'among ')}.` : `The offense ${v} ${lo} (${ord(s.offRank)}) and the defense ${v} ${ld} (${ord(s.difRank)}).`);
    if (su.length) f.push(`They ${ora ? 'are' : 'were'} at their best ${elenco(su.map(r => `${r.nome} (${ord(s.rep[r.key].rank)})`))}.`);
    if (giu.length) f.push(`The weak spot${giu.length > 1 ? 's' : ''}: ${elenco(giu.map(r => `${r.nome} (${ord(s.rep[r.key].rank)})`))}.`);
    if (!su.length && !giu.length) f.push('No area stands out, good or bad.');
    if (s.cambio != null && Math.abs(s.cambio) >= 4) f.push(`Over the last five games they ${s.cambio > 0 ? 'played' : 'dropped'} ${punti(s.cambio)} a game ${s.cambio > 0 ? 'better than before' : 'from their earlier level'}.`);
    if (Math.abs(s.fortuna) >= 1.5) f.push(`Their points say ${s.attese.toFixed(1)} wins, ${s.fortuna > 0 ? 'fewer' : 'more'} than the ${s.w + s.t / 2} they ${ora ? 'have' : 'got'}.`);
    return { titolo: `${noi} ${ora ? 'are' : 'were'} ${ord(s.rank)} of 32, ${Math.abs(s.tot) < .05 ? 'exactly average' : `${punti(s.tot)} ${s.tot > 0 ? 'better' : 'worse'} than an average team`}.`, testo: f.join(' ') };
}

/** Partita per partita: quanto bene ha giocato, tolti campo e avversario. */
function andamento(s) {
    const N = matchMedia('(max-width: 600px)').matches, n = s.gare.length, W = N ? 380 : 1000, A = N ? 150 : 210, passo = W / n, L = Math.min(passo * .86, 34);
    const alto = Math.max(4, ...s.gare.map(g => g.resa)), basso = Math.max(4, ...s.gare.map(g => -g.resa)), k = A / (alto + basso), mezzo = 6 + alto * k, y = A + 18, H = y + L + 24;
    return `<svg class="na-gare" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${esc(`${s.name}, level of play game by game`)}">
        <path d="M0 ${mezzo.toFixed(1)}H${W}" class="na-zero"/>${s.gare.map((g, i) => { const x = i * passo, c = x + passo / 2, h = Math.max(3, Math.abs(g.resa) * k), su = g.resa >= 0, e = g.scarto > 0 ? 'W' : g.scarto < 0 ? 'L' : 'T';
        return `<g><title>${esc(`Week ${g.week}, ${g.casa ? 'vs' : 'at'} ${g.opp}: ${{ W: 'won', L: 'lost', T: 'tied' }[e]} ${g.pf}–${g.pa}. Level ${segno(g.resa)}`)}</title><rect x="${(x + passo * .16).toFixed(1)}" y="${(su ? mezzo - h : mezzo).toFixed(1)}" width="${(passo * .68).toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="${su ? 'su' : 'giu'}"/>
        ${logoSvg(g.opp, c - L / 2, y, L)}<text x="${c.toFixed(1)}" y="${(y + L + 18).toFixed(1)}" class="${{ W: 'su', L: 'giu', T: '' }[e]}">${e}</text></g>`; }).join('')}</svg>`;
}

const righello = (r, x) => `<li><span>${r.label}</span><i class="na-scala" style="--p:${((32 - x.rank) / 31 * 100).toFixed(1)}%"><u class="${tono(x.rank)}"></u></i><b>${r.fmt(x.v).replace('-', '−')}</b><em class="${tono(x.rank)}">${ord(x.rank)}</em></li>`;
const colonna = (s, lato, titolo) => { const v = REPARTI.filter(r => r.lato === lato && s.rep[r.key].rank); return v.length ? `<div><h4>${titolo}</h4><ul class="na-righe">${v.map(r => righello(r, s.rep[r.key])).join('')}</ul></div>` : ''; };

export function schedaHTML(A, abbr) {
    const s = A.di[abbr], r = ritratto(A, s);
    return `<header class="na-sq-testa">${logoNfl(abbr)}<div><h3>${esc(r.titolo)}</h3><p>${esc(r.testo)}</p></div></header>
        <dl class="na-numeri"><div><dt>Record</dt><dd>${s.record}</dd></div><div><dt>Offense</dt><dd>${segno(s.off)}</dd></div><div><dt>Defense</dt><dd>${segno(s.dif)}</dd></div><div><dt>One-score games</dt><dd>${s.vicine.w}–${s.vicine.l}${s.vicine.t ? `–${s.vicine.t}` : ''}</dd></div>${s.resto.length ? `<div><dt>Projected wins</dt><dd>${s.vittorieFinali.toFixed(1)}</dd></div>` : ''}</dl>
        <div class="nh-grafico"><header><div><h3>${esc(fraseAndamento(s))}</h3><p>How well they played each week, in points against an average team, once opponent and home field are taken out</p></div></header>${andamento(s)}</div>
        <div class="na-due">${colonna(s, 'off', 'On offense')}${colonna(s, 'def', 'On defense')}</div>
        ${s.resto.length ? `<h4>Still to play</h4><div class="na-resto">${s.resto.map(g => `<div>${logoNfl(g.opp)}<span><b>${g.casa ? 'vs' : 'at'} ${esc(nick(g.opp))}</b><small>Week ${g.week}, ${ord(A.di[g.opp].rank)} of 32</small></span><strong>${pc(g.p)}</strong></div>`).join('')}</div>` : ''}
        <div data-assenti></div>
        <p class="na-vai"><a href="#nfl-team/${abbr}/${A.year}">Open the team page ›</a><a href="#nfl-tactics/${abbr}/${A.year}">See how they play ›</a></p>`;
}
function fraseAndamento(s) {
    const g = [...s.gare].sort((a, b) => b.resa - a.resa), m = g[0], p = g[g.length - 1], dove = (x) => `Week ${x.week} ${x.casa ? 'against' : 'at'} the ${nick(x.opp)}`;
    return `Best in ${dove(m)}, worst in ${dove(p)}.`;
}
export const squadraHTML = (A, abbr) => `<section class="nh-cap" data-cap="squadra">
    ${testa('Team report', 'Pick a team to see what it does well and what it does not.', { comandi: `<label class="lc-field"><span>Team</span><select id="na-squadra">${[...A.squadre].sort((a, b) => a.name.localeCompare(b.name)).map(s => `<option value="${s.abbr}"${s.abbr === abbr ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` })}
    <div class="na-scheda">${schedaHTML(A, abbr)}</div></section>`;

/** I titolari fuori adesso, dentro la scheda. */
export const assentiHTML = (v) => v.length ? `<h4>Regulars out or on injured reserve</h4><ul class="na-assenti">${v.map(p => `<li><b>${esc(p.name)}</b> ${esc(p.pos)}<small>${esc([p.status, p.dove].filter(Boolean).join(', '))}</small></li>`).join('')}</ul>` : '';

/* ─── Punti forti e deboli: 32 squadre per dieci reparti ────────────────── */

export function mappaHTML(A) {
    const usati = REPARTI.filter(r => A.squadre.filter(s => s.rep[r.key].rank).length > 20);
    if (!usati.length) return '';
    const completa = [...A.squadre].map(s => ({ s, su: usati.filter(r => s.rep[r.key].rank <= 8).length, giu: usati.filter(r => s.rep[r.key].rank >= 25).length }));
    const [m] = [...completa].sort((a, b) => b.su - a.su || a.giu - b.giu), [p] = [...completa].sort((a, b) => b.giu - a.giu || a.su - b.su);
    const cella = (rank, tip) => `<td class="na-c na-c${Math.min(5, Math.ceil(rank / 6.4))}" data-v="${rank}" title="${esc(tip)}">${rank}</td>`;
    const teste = [['Overall', 'Strength rating'], ['Offense', 'Points scored, corrected for the opponent'], ['Defense', 'Points allowed, corrected for the opponent'], ...usati.map(r => [r.label, r.che])];
    return `<section class="nh-cap" data-cap="reparti">
        ${testa('Strong and weak spots', `The ${nick(m.s.abbr)} ${tempo(A, 'are', 'were')} top 8 in ${m.su} of ${usati.length} areas, the ${nick(p.s.abbr)} bottom 8 in ${p.giu}.`)}
        <div class="na-mappa-box"><table class="na-mappa"><thead><tr><th scope="col">Team</th>${teste.map(([n, t], i) => `<th scope="col"${i ? '' : ' aria-sort="ascending"'}><button type="button" data-ordina="${i + 1}" title="${esc(t)}">${n}</button></th>`).join('')}</tr></thead>
        <tbody>${A.squadre.map(s => `<tr><th scope="row"><a href="#nfl-team/${s.abbr}/${A.year}">${logoNfl(s.abbr)}<span>${esc(nick(s.abbr))}</span></a></th>${cella(s.rank, `${s.name}: ${segno(s.tot)} points`)}${cella(s.offRank, `Offense ${segno(s.off)} points`)}${cella(s.difRank, `Defense ${segno(s.dif)} points`)}${usati.map(r => { const x = s.rep[r.key]; return x.rank ? cella(x.rank, `${r.che}: ${r.fmt(x.v)}`) : '<td data-v="99">—</td>'; }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="pm-note">Each number is the rank among the 32 teams, 1 is always the best. Green is good, red is bad. Pick a column to sort by it.</p>
    </section>`;
}

/* ─── La forma ─────────────────────────────────────────────────────────── */

const scintilla = (s) => { const max = Math.max(...s.gare.map(g => Math.abs(g.resa)), 14), n = s.gare.length;
    return `<svg class="na-scintilla" viewBox="0 0 ${n * 10} 40" preserveAspectRatio="none" aria-hidden="true">${s.gare.map((g, i) => { const h = Math.max(1.5, Math.abs(g.resa) / max * 19); return `<rect x="${i * 10 + 1}" y="${(g.resa >= 0 ? 20 - h : 20).toFixed(1)}" width="8" height="${h.toFixed(1)}" class="${g.resa >= 0 ? 'su' : 'giu'}${i >= n - 5 ? '' : ' prima'}"/>`; }).join('')}</svg>`; };

export function formaHTML(A) {
    const v = A.squadre.filter(s => s.cambio != null).sort((a, b) => b.cambio - a.cambio);
    if (v.length < 20) return '';
    const su = v.slice(0, 6), giu = v.slice(-6).reverse();
    const riga = (s) => `<li>${logoNfl(s.abbr)}<b>${esc(nick(s.abbr))}</b>${scintilla(s)}<strong class="${s.cambio > 0 ? 'su' : 'giu'}">${segno(s.cambio)}</strong></li>`;
    const calda = [...A.squadre].sort((a, b) => a.formaRank - b.formaRank)[0];
    return `<section class="nh-cap" data-cap="forma">
        ${testa('Who is rising, who is falling', `The ${nick(su[0].abbr)} improved the most over the last five games, the ${nick(giu[0].abbr)} fell the furthest.`)}
        <div class="na-due"><div><h4>Playing better</h4><ul class="na-forma">${su.map(riga).join('')}</ul></div><div><h4>Playing worse</h4><ul class="na-forma">${giu.map(riga).join('')}</ul></div></div>
        <p class="pm-note">Points a game, last five against all the games before, with the opponent taken into account. One bar per game: above the line is better than an average team. The best five-game stretch right ${tempo(A, 'now', 'at the end')} belongs to the ${esc(nick(calda.abbr))}, ${punti(calda.forma)} better than average.</p>
    </section>`;
}

/* ─── La fortuna ───────────────────────────────────────────────────────── */

export function fortunaHTML(A) {
    const v = [...A.squadre].sort((a, b) => b.fortuna - a.fortuna), su = v.slice(0, 6), giu = v.slice(-6).reverse(), n = Math.max(...A.squadre.map(s => s.gare.length));
    const riga = (s) => { const vere = s.w + s.t / 2, a = Math.min(vere, s.attese) / n * 100, b = Math.max(vere, s.attese) / n * 100;
        return `<li title="${esc(`${s.name}: ${vere} wins, ${s.attese.toFixed(1)} expected from the points`)}">${logoNfl(s.abbr)}<b>${esc(nick(s.abbr))}<small>${s.record}, ${s.vicine.w}–${s.vicine.l}${s.vicine.t ? `–${s.vicine.t}` : ''} in close games</small></b><i class="na-manubrio ${s.fortuna > 0 ? 'su' : 'giu'}" style="--a:${a.toFixed(1)}%;--b:${b.toFixed(1)}%"><u></u><s style="left:${(s.attese / n * 100).toFixed(1)}%"></s><s class="vere" style="left:${(vere / n * 100).toFixed(1)}%"></s></i><strong class="${s.fortuna > 0 ? 'su' : 'giu'}">${segno(s.fortuna)}</strong></li>`; };
    return `<section class="nh-cap" data-cap="fortuna">
        ${testa('Whose record is misleading', `The ${nick(su[0].abbr)} ${tempo(A, 'have', 'had')} ${su[0].fortuna.toFixed(1)} more wins than their points deserve, the ${nick(giu[0].abbr)} ${Math.abs(giu[0].fortuna).toFixed(1)} fewer.`)}
        <div class="na-due"><div><h4>Better record than play</h4><ul class="na-fortuna">${su.map(riga).join('')}</ul></div><div><h4>Better play than record</h4><ul class="na-fortuna">${giu.map(riga).join('')}</ul></div></div>
        <p class="pm-note"><span class="na-chiave"><s class="vere"></s>Actual wins</span> <span class="na-chiave"><s></s>Wins expected from points scored and allowed</span> Close games are the ones decided by 8 points or fewer. They tend to even out, so a gap this wide rarely lasts.</p>
    </section>`;
}

/* ─── La prossima giornata ─────────────────────────────────────────────── */

export function pronosticiHTML(A) {
    if (!A.giornata.length) return '';
    const vicina = [...A.giornata].sort((a, b) => Math.abs(a.atteso) - Math.abs(b.atteso))[0], netta = [...A.giornata].sort((a, b) => Math.abs(b.atteso) - Math.abs(a.atteso))[0];
    const chi = (g) => (g.atteso >= 0 ? [g.home, g.away] : [g.away, g.home]);
    return `<section class="nh-cap" data-cap="pronostici">
        ${testa(`Week ${A.prossima}, game by game`, `The ${nick(chi(netta)[0])} are the biggest favorites, ${nick(vicina.away)} at ${nick(vicina.home)} is a coin flip.`)}
        <div class="na-pronostici">${A.giornata.map(g => { const casa = g.p >= .5, p = casa ? g.p : 1 - g.p;
        return `<div class="na-partita"><small>${esc(oraItaliana(g.date) || '')}</small>${[[g.away, 1 - g.p], [g.home, g.p]].map(([t, q]) => `<div class="${q >= .5 ? 'fav' : ''}">${logoNfl(t)}<b>${esc(nick(t))}</b><span>${pc(q)}</span></div>`).join('')}<i style="--p:${(100 - g.p * 100).toFixed(0)}%"></i><p>${Math.abs(g.atteso) < .5 ? 'Too close to call' : `${esc(nick(casa ? g.home : g.away))} by ${punti(g.atteso).replace(/ points?/, '')}`}</p></div>`; }).join('')}</div>
        <p class="pm-note">Win chance from the strength ratings and home field, without injuries. On the 2019–2025 seasons the same method picked the winner 64% of the time and missed the margin by about 10 points, so read it as a lean, not a promise.</p>
    </section>`;
}

/* ─── Il calendario ────────────────────────────────────────────────────── */

export function calendarioHTML(A) {
    const futuro = A.squadre.filter(s => s.resto.length).length > 20, k = futuro ? 'futuro' : 'passato';
    const v = A.squadre.filter(s => s[k] != null).sort((a, b) => b[k] - a[k]), duri = v.slice(0, 6), facili = v.slice(-6).reverse();
    const riga = (s) => `<li>${logoNfl(s.abbr)}<b>${esc(nick(s.abbr))}<small>${futuro ? `${s.record}, projected to finish with ${s.vittorieFinali.toFixed(1)} wins` : s.record}</small></b>${futuro ? `<span class="na-avv">${s.resto.map(g => `<span title="${esc(`Week ${g.week} ${g.casa ? 'vs' : 'at'} ${A.di[g.opp].name}, ${pc(g.p)} to win`)}">${logoNfl(g.opp)}<small>${g.casa ? 'vs' : 'at'}</small></span>`).join('')}</span>` : '<span></span>'}<strong>${segno(s[k])}</strong></li>`;
    const [d] = duri, [f] = facili;
    return `<section class="nh-cap" data-cap="calendario">
        ${testa(futuro ? 'The road ahead' : 'Who had it hard', futuro ? `The ${nick(d.abbr)} have the hardest games left, the ${nick(f.abbr)} the easiest.` : `The ${nick(d.abbr)} faced the hardest schedule, the ${nick(f.abbr)} the easiest.`)}
        <div class="na-due"><div><h4>Hardest</h4><ul class="na-strada">${duri.map(riga).join('')}</ul></div><div><h4>Easiest</h4><ul class="na-strada">${facili.map(riga).join('')}</ul></div></div>
        <p class="pm-note">The number is the average strength of the opponents${futuro ? ' still to play' : ''}, in points against an average team.</p>
    </section>`;
}

/* ─── Cosa conta ───────────────────────────────────────────────────────── */

export function contaHTML(A) {
    if (A.pesi.length < 5) return '';
    const [a, b] = A.pesi, z = A.pesi[A.pesi.length - 1], parola = (r) => (r >= .6 ? 'Strong link' : r >= .4 ? 'Some link' : r >= .2 ? 'Weak link' : 'Almost none');
    return `<section class="nh-cap" data-cap="conta">
        ${testa('What good teams have in common', `${maiuscola(a.nome)} and ${b.nome} ${tempo(A, 'go', 'went')} hand in hand with winning, ${z.nome} much less.`)}
        <ol class="na-conta">${A.pesi.map(p => `<li><b>${p.label}</b><i style="--p:${(p.r * 100).toFixed(0)}%"></i><span>${parola(p.r)}</span></li>`).join('')}</ol>
        <p class="pm-note">How closely each area follows the strength rating across the 32 teams this season. A full bar would mean that knowing the area is enough to rank the teams.</p>
    </section>`;
}
