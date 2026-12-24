/**
 * "The Drive": una home ripensata da capo. Per ora vive SOLO nel banco
 * (preview-home-drive.html, linguetta `drive` di preview.html).
 *
 * Si parte sopra lo stadio, con le tribune colorate dai tifosi delle quattro
 * squadre (piu' vittorie, piu' settori), e scorrendo la camera scende sull'erba.
 * Da li' la pagina E' il campo: si va da una end zone all'altra, le yard ai lati
 * sono quelle vere della pagina, e ogni zona risponde a una domanda. La palla in
 * basso dice dove sei e porta dove vuoi.
 *
 * Solo dati veri, dagli stessi moduli della home (home-cards.js). Una zona senza
 * dati non si disegna. Il movimento legato allo scroll tocca solo transform,
 * opacity e il tratto della corsa. CSS: css/home-drive.css, prefisso `dr-`.
 */
import {
    loadAll, heroDuels, duelProb, topPerformers, seasonLeaders, startersOf, allGames,
    hydrateHeadshots, T, esc, P, f1, f0, logoImg, keyOf,
} from '../sections/home-cards.js?v=72';
import { matchupWinProb } from '../data/win-prob.js?v=2';
import { accorpa } from '../data/waiver-moves.js?v=123';
import { TEAM_KEY_LIST } from '../data/league-data.js?v=593';
import { TEAM_PALETTE, teamPaletteVars } from '../data/team-config.js?v=539';
import { cascoSVG } from '../ui/casco-svg.js?v=19';
import { logoSB } from '../ui/teca.js?v=6';
import { FESTA_HTML, festaSu } from '../ui/corsa-campo.js?v=19';
import { lastName } from '../ui/field-formation.js?v=3';
import { paniniCard, initPlayerModal, hydratePaniniBadges } from '../components/player-modal.js?v=900';
import { playerImageService } from '../services/player-image-service.js?v=538';

const FERMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SITO = 'index.html';            // nel banco i link portano al sito vero
const vai = (hash) => `${SITO}#${hash}`;
const blocca = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const tratto = (p, a, b) => blocca((p - a) / (b - a));
const morbida = (t) => t * t * (3 - 2 * t);
const ed = (nomi) => (nomi.length < 2 ? nomi[0] : `${nomi.slice(0, -1).join(', ')} and ${nomi.at(-1)}`);
const foto = (p, cls) => `<img class="${cls}" src="images/fallback-player.svg" alt="" loading="lazy" data-hs data-n="${esc(p.name)}" data-t="${esc(p.nfl || '')}" data-p="${esc(p.pos || '')}">`;
const scheda = (p, anno) => `data-player-modal data-player-name="${esc(p.name)}" data-pos="${esc(p.pos || '')}" data-nfl="${esc(p.nfl || '')}" data-year="${anno}"`;
const cognome = (p) => (p.pos === 'DEF' || p.pos === 'D/ST' ? String(p.name).split(' ').pop() : lastName(p.name));

// ─── I conti ─────────────────────────────────────────────────────

/** Le sfide con probabilita', posti in classifica e precedenti. */
function sfide(D) {
    const posto = Object.fromEntries(D.season.standings.map((s, i) => [keyOf(s.name), i + 1]));
    return heroDuels(D).map(d => {
        const wp = d.raw && D.calib ? matchupWinProb(d.raw.team1, d.raw.team2, D.calib) : null;
        const p = d.state === 'final' ? null : wp?.ready && !wp.settled ? wp.p1 : duelProb(d);
        const anno = (D.season.perTeam[d.a]?.games || []).filter(g => g.opp === d.b);
        const sempre = D.league.allTime[d.a]?.vs?.[d.b];
        const migliori = (t) => startersOf(t).map(x => ({ ...x, val: d.state === 'pre' ? x.proj || 0 : x.pts })).sort((x, y) => y.val - x.val).slice(0, 3);
        const arch = D.archiveWeek.find(m => [m.team1, m.team2].some(t => keyOf(t?.name) === d.a));
        const lato = (k) => d.raw ? (keyOf(d.raw.team1.name) === k ? d.raw.team1 : d.raw.team2)
            : [arch?.team1, arch?.team2].find(t => keyOf(t?.name) === k);
        return {
            ...d, p, posto,
            qui: [anno.filter(g => g.won).length, anno.filter(g => !g.won).length],
            sempre: sempre ? [sempre.w, sempre.l] : null,
            topA: migliori(lato(d.a)), topB: migliori(lato(d.b)),
        };
    });
}
const nomeGiornata = (D, w) => (w === D.cfg.superBowlWeek ? 'Super Bowl week' : w === D.cfg.playoffWeek ? 'The semifinals' : `Week ${w}`);

// ─── La discesa ──────────────────────────────────────────────────

/* Misure sulla foto dello stadio (3040x1704), portata a 1520x852: centro e lati
   del campo, centro e raggi delle tribune. */
const FOTO = { w: 1520, h: 852, fx: 756.5, fy: 426.5, fw: 413, fh: 192.5, cx: 757, cy: 435, rx: 489, ry: 373 };

function voloHTML(D, S) {
    const tot = D.season.standings.reduce((s, t) => s + t.w, 0) || 1;
    let da = -70;
    const settori = D.season.standings.map(t => {
        const k = keyOf(t.name), ampio = 40 + 200 * t.w / tot, meta = da + ampio / 2, r = meta * Math.PI / 180;
        const x = Math.sin(r), y = -Math.cos(r), l = (innerHeight > innerWidth ? .67 : y > .5 ? .62 : .75) / Math.sqrt((x / FOTO.rx) ** 2 + (y / FOTO.ry) ** 2);
        const o = { k, t, da, a: da + ampio, x: FOTO.cx + x * l, y: FOTO.cy + y * l };
        da += ampio;
        return o;
    });
    const g0 = settori[0].da;
    const gradi = settori.map(s => `${T[s.k].color} ${s.da - g0}deg ${s.a - g0}deg`).join(',');
    const yd = FOTO.fw / 120, linee = Array.from({ length: 21 }, (_, i) => `<path d="M${(10 + i * 5) * yd} 0V${FOTO.fh}"/>`).join('');
    const bande = [1, 3, 5, 7, 9].map(i => `<path d="M${(10 + i * 10) * yd} 0h${10 * yd}V${FOTO.fh}h${-10 * yd}Z"/>`).join('');
    const numeri = [10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, i) => `<text x="${(20 + i * 10) * yd}" y="40">${n}</text><text x="${(20 + i * 10) * yd}" y="${FOTO.fh - 27}">${n}</text>`).join('');
    const mini = S.map(d => {
        const lato = (k, s, p) => `<span style="${teamPaletteVars(k)}">${logoImg(k)}<b>${T[k].abbr}</b><strong>${f1(d.state === 'pre' ? p : s)}</strong></span>`;
        const nota = d.state === 'final' ? 'Final' : d.state === 'live' ? `Live · ${Math.round(d.p * 100)}%` : `Projected · ${Math.round(Math.max(d.p, 1 - d.p) * 100)}% ${T[d.p >= .5 ? d.a : d.b].abbr}`;
        return `<a href="${vai('live')}">${lato(d.a, d.sa, d.pa)}<small>${nota}</small>${lato(d.b, d.sb, d.pb)}</a>`;
    }).join('');
    return `
    <section class="dr-volo" id="dr-volo">
        <div class="dr-cielo">
            <div class="dr-mondo">
                <img class="dr-stadio" src="images/pregame/stadio.jpg" alt="">
                <div class="dr-tifo" style="background:conic-gradient(from ${g0}deg at 50% 50%, ${gradi})"></div>
                <svg class="dr-campetto" viewBox="0 0 ${FOTO.fw} ${FOTO.fh}" style="left:${FOTO.fx - FOTO.fw / 2}px;top:${FOTO.fy - FOTO.fh / 2}px;width:${FOTO.fw}px;height:${FOTO.fh}px" aria-hidden="true">
                    <rect width="${FOTO.fw}" height="${FOTO.fh}" class="e0"/><g class="e1">${bande}</g>
                    <path class="ez" d="M0 0H${10 * yd}V${FOTO.fh}H0ZM${110 * yd} 0H${FOTO.fw}V${FOTO.fh}H${110 * yd}Z"/>
                    <g class="l">${linee}</g><g class="n">${numeri}</g>
                    <text class="z" transform="translate(${5 * yd} ${FOTO.fh / 2}) rotate(-90)">TOPINA</text><text class="z" transform="translate(${115 * yd} ${FOTO.fh / 2}) rotate(90)">LEAGUE</text>
                    <rect width="${FOTO.fw}" height="${FOTO.fh}" class="b"/>
                </svg>
                ${settori.map((s, i) => `<a class="dr-tribuna" href="${vai(`team-${s.k}`)}" style="left:${s.x}px;top:${s.y}px;${teamPaletteVars(s.k)}"><span>${logoImg(s.k)}<b>${s.t.w}–${s.t.l}</b><small>${i + 1}. ${T[s.k].name}</small></span></a>`).join('')}
            </div>
            <div class="dr-buio"></div>
            <div class="dr-arrivo" aria-hidden="true"><span>Kickoff</span></div>
            <header class="dr-testa"><h1>Topina<br>League</h1><p>Season ${D.year} · ${S[0] ? nomeGiornata(D, S[0].week) : 'Offseason'}</p></header>
            <div class="dr-subito">${mini}<p class="dr-giu">Scroll to take the field</p></div>
        </div>
    </section>`;
}

// ─── Le zone del campo ───────────────────────────────────────────

function zonaSfide(D, S) {
    if (!S.length) return null;
    const pre = S.every(d => d.state === 'pre'), fine = S.every(d => d.state === 'final');
    const su = S.map(d => T[(fine ? d.sa >= d.sb : d.p >= .5) ? d.a : d.b].name);
    const frase = fine ? `${ed(su)} took week ${S[0].week}.` : pre ? `${ed(su)} are favored.` : `${ed(su)} have the edge right now.`;
    const blocco = (d, i) => {
        const pre = d.state === 'pre', fin = d.state === 'final';
        const q = fin ? null : Math.round(d.p * 100), va = pre ? d.pa : d.sa, vb = pre ? d.pb : d.sb;
        const lato = (k, v, top, dx) => `
            <div class="dr-lato${dx ? ' is-dx' : ''}${fin && v < Math.max(va, vb) ? ' is-persa' : ''}">
                <a class="dr-casco" href="${vai(`team-${k}`)}" aria-label="${T[k].name}">${cascoSVG(k, `dr-${i}-${k}`, dx ? 'sinistra' : 'destra')}</a>
                <div class="dr-lato-testo"><span>#${d.posto[k]} ${T[k].name}</span><b>${f1(v)}</b></div>
                <ul>${top.map(p => `<li><button type="button" ${scheda(p, D.year)}>${esc(cognome(p))}</button><em>${f1(p.val)}</em></li>`).join('')}</ul>
            </div>`;
        const righe = Array.from({ length: 9 }, (_, j) => `<i style="left:${(j + 1) * 10}%"></i>`).join('');
        return `
        <article class="dr-sfida" style="--ca:${T[d.a].color};--cb:${T[d.b].color}">
            <div class="dr-lati">${lato(d.a, va, d.topA, false)}${lato(d.b, vb, d.topB, true)}</div>
            ${fin ? '' : `<div class="dr-palla-campo" style="--p:${q}%" role="img" aria-label="${T[d.a].name} ${q}% to win, ${T[d.b].name} ${100 - q}%">
                <span class="dr-parte"></span>${righe}<b class="dr-q dr-q--a">${q}%</b><b class="dr-q dr-q--b">${100 - q}%</b><span class="dr-ovale">${OVALE}</span>
            </div>`}
            <p class="dr-nota">${fin ? 'Final score' : pre ? 'Projected points. The ball sits on the chance to win' : 'Live points. The ball sits on the chance to win'}.
                ${d.qui[0] + d.qui[1] ? `This season ${T[d.a].abbr} ${d.qui[0]}–${d.qui[1]} ${T[d.b].abbr}` : ''}${d.sempre ? `, all-time ${d.sempre[0]}–${d.sempre[1]}` : ''}.</p>
        </article>`;
    };
    return { id: 'week', voce: 'Matchups', capo: nomeGiornata(D, S[0].week), frase, html: `<div class="dr-sfide">${S.map(blocco).join('')}</div>`, link: ['Open the live scores', 'live'] };
}

function zonaClassifica(D) {
    const s = D.season.standings;
    if (!s.length) return null;
    const n = D.cfg.regularSeasonWeeks, [a, b] = s, dif = a.w - b.w, chiusa = D.played.length >= n;
    const k0 = T[keyOf(a.name)].name, tanto = `${dif} win${dif === 1 ? '' : 's'}`;
    const frase = !dif ? `${k0} ${chiusa ? 'finished first' : 'lead'} on points scored.` : chiusa ? `${k0} won the regular season by ${tanto}.` : `${k0} lead by ${tanto}.`;
    return {
        id: 'race', voce: 'Standings', capo: `Regular season ${D.year}`, frase,
        html: `<div class="dr-corsa" style="--n:${n}">${s.map((t, i) => {
            const k = keyOf(t.name), ult = (D.season.perTeam[k]?.games || []).slice(-5);
            return `<a class="dr-corsia" href="${vai(`team-${k}`)}" style="${teamPaletteVars(k)};--v:${t.w / n * 100}%">
                <span class="dr-chi"><b>${i + 1}</b><strong>${T[k].name}</strong></span>
                <span class="dr-pista"><i class="dr-vernice"></i><span class="dr-corre">${cascoSVG(k, `dr-c-${k}`)}</span></span>
                <span class="dr-rec"><b>${t.w}–${t.l}</b><small>${f0(t.pf)} for, ${f0(t.pa)} against</small></span>
                <span class="dr-ult" aria-label="Last ${ult.length} games">${ult.map(g => `<i class="${g.won ? 'is-v' : ''}">${g.won ? 'W' : 'L'}</i>`).join('')}</span>
            </a>`;
        }).join('')}</div>`,
        link: ['Full standings', 'standings'],
    };
}

function zonaMigliore(D) {
    const l = topPerformers(D).slice(0, 6), p = l[0];
    if (!p) return null;
    return {
        id: 'star', voce: 'Player of the week', capo: `Best of week ${D.lastWeek}`, frase: `${esc(p.name)} was the best player on the field.`,
        html: `<div class="dr-stella" style="${teamPaletteVars(p.key)}">
            <button type="button" class="dr-uomo" ${scheda(p, D.year)} aria-label="${esc(p.name)}"><span class="dr-faro"></span>${logoImg(p.key, 'dr-uomo-logo')}${foto(p, 'dr-uomo-foto')}</button>
            <div class="dr-stella-testo"><b>${f1(p.pts)}</b><span>points for ${T[p.key].name} (${esc(p.pos)}${p.nfl ? `, ${esc(p.nfl)}` : ''})</span>
                <ol start="2">${l.slice(1).map(x => `<li style="${teamPaletteVars(x.key)};--v:${x.pts / p.pts * 100}%"><button type="button" ${scheda(x, D.year)}>${foto(x, 'dr-mini')}<span>${esc(x.name)}</span><em>${f1(x.pts)}</em></button></li>`).join('')}</ol>
            </div></div>`,
        link: ['Every game, player by player', 'game-center'],
    };
}

function zonaMvp(D) {
    const l = seasonLeaders(D).slice(0, 5);
    if (l.length < 3) return null;
    const dif = l[0].pts - l[1].pts;
    return {
        id: 'mvp', voce: 'MVP race', capo: 'The MVP race', frase: `${esc(lastName(l[0].name))} is ${f1(dif)} points ahead of everyone.`,
        html: `<div class="dr-mano">${l.map((p, i) => `
            <div class="dr-carta" style="--i:${[0, -1, 1, -2, 2][i]};--o:${[3, 2, 4, 1, 5][i]};${p.key ? teamPaletteVars(p.key) : ''}" ${scheda(p, D.year)}>
                ${paniniCard({ name: p.name, pos: p.pos, nfl: p.nfl, compact: true })}
                <p><b>${f1(p.pts)}</b><span>${i + 1}. ${p.key ? T[p.key].name : 'Free agent'}</span></p>
            </div>`).join('')}</div>`,
        link: ['All player rankings', 'leaders'],
    };
}

function zonaPunteggi(D) {
    const n = D.played.length, tutte = TEAM_KEY_LIST.flatMap(k => (D.season.perTeam[k]?.games || []).map(g => ({ ...g, k })));
    if (n < 2) return null;
    const max = (f, l = tutte) => l.reduce((a, g) => (f(g) > f(a) ? g : a), l[0]);
    const alta = max(g => g.pts), larga = max(g => g.margin), stretta = max(g => -g.margin, tutte.filter(g => g.won));
    const rec = max(g => g.pts, allGames(D)), panca = TEAM_KEY_LIST.map(k => [k, P(D.season.perTeam[k]?.benchPts)]).sort((a, b) => b[1] - a[1])[0];
    const partita = (w, k) => Math.max(0, (D.fantasy?.weeks?.[w]?.matchups || []).findIndex(m => [m.team1, m.team2].some(t => keyOf(t?.name) === k)));
    const vs = (g) => `${T[g.k].name} against ${T[g.opp]?.name || '—'}, week ${g.week}`;
    const fatti = [
        [f1(alta.pts), 'Highest score', `${vs(alta)}. League record: ${f1(rec.pts)}`, alta.k], [`+${f1(larga.margin)}`, 'Biggest win', vs(larga), larga.k],
        [`+${f1(stretta.margin)}`, 'Closest win', vs(stretta), stretta.k], [f0(panca[1]), 'Points left on the bench', `${T[panca[0]].name}, the most this season`, panca[0]],
    ];
    const ordine = D.season.standings.map(s => keyOf(s.name));
    return {
        id: 'scores', voce: 'Every score', capo: `All ${n} weeks`, frase: `Nobody has topped ${T[alta.k].name}'s ${f1(alta.pts)}.`,
        html: `<div class="dr-griglia" style="--n:${n}">
            <span class="dr-vuota"></span>${D.played.map(w => `<span class="dr-w">${w}</span>`).join('')}
            ${ordine.map(k => `<span class="dr-sq" style="${teamPaletteVars(k)}">${logoImg(k)}<b>${T[k].name}</b></span>${D.played.map(w => {
                const g = D.season.perTeam[k].games.find(x => x.week === w);
                return g ? `<a href="${vai(`game/${D.year}/${w}/${partita(w, k)}`)}" class="dr-pt${g.won ? ' is-v' : ''}${g.k === alta.k && g.pts === alta.pts || (k === alta.k && w === alta.week) ? ' is-top' : ''}" style="${teamPaletteVars(k)}" title="${T[k].name} ${f1(g.pts)}–${f1(g.oppPts)} ${T[g.opp]?.name || ''}, week ${w}">${f0(g.pts)}</a>` : '<span></span>';
            }).join('')}`).join('')}
        </div>
        <p class="dr-nota">Filled is a win, outlined is a loss, white is the season high.</p>
        <div class="dr-fatti">${fatti.map(([v, t, d, k]) => `<div style="${teamPaletteVars(k)}"><b>${v}</b><strong>${t}</strong><span>${esc(d)}</span></div>`).join('')}</div>`,
        link: ['The season, explained', 'analysis'],
    };
}

/** Il mercato arriva dopo (una ventina di richieste ESPN): la zona ha gia' il suo posto. */
const zonaMercato = () => ({ id: 'market', voce: 'Waiver wire', capo: 'The market', frase: 'Checking the wire…', html: '<div class="dr-mercato"></div>', link: ['Every move', 'waivers'] });
function riempiMercato(zona, D, W) {
    const mosse = W ? accorpa(W.mosse.filter(m => m.esito !== 'fallita' && m.tipo !== 'Move')).filter(g => g.entrate.length).slice(0, 6) : [];
    if (!mosse.length) { zona.remove(); return; }
    const as = (r) => ({ ...r, name: r.nome }), conta = {};
    mosse.forEach(g => { const k = g.entrate[0].squadra; conta[k] = (conta[k] || 0) + 1; });
    const p = as(mosse[0].entrate[0]);
    zona.querySelector('h2').textContent = `${T[p.squadra].name} just picked up ${p.name}.`;
    zona.querySelector('.dr-mercato').innerHTML = mosse.map(g => {
        const e = as(g.entrate[0]), u = g.uscite[0] && as(g.uscite[0]);
        return `<button type="button" class="dr-mossa" style="${teamPaletteVars(e.squadra)}" ${scheda(e, D.year)}>
            ${logoImg(e.squadra, 'dr-mossa-logo')}${foto(e, 'dr-mossa-foto')}
            <strong>${esc(e.name)}</strong><span>${esc(e.pos)}, ${esc(e.tipo)}, week ${e.settimana}</span>${u ? `<small>Out: ${esc(u.name)}</small>` : ''}</button>`;
    }).join('');
    hydrateHeadshots(zona, D.year);
}

/** Red zone: chi puo' vincere il titolo. Semifinale vera, finale stimata dalle medie. */
function zonaTitolo(D, S) {
    if (D.season.complete || D.season.standings.length < 4) return null;
    const semi = S[0]?.week === D.cfg.playoffWeek && S.every(d => d.state !== 'final');
    const st = D.season.standings.map(t => keyOf(t.name));
    const media = Object.fromEntries(st.map(k => { const g = D.season.perTeam[k].games; return [k, g.reduce((s, x) => s + x.pts, 0) / (g.length || 1)]; }));
    const batte = (a, b) => duelProb({ state: 'pre', pa: media[a], pb: media[b] });
    const semiF = semi ? S.map(d => ({ a: d.a, b: d.b, p: d.p })) : [[0, 3], [1, 2]].map(([i, j]) => ({ a: st[i], b: st[j], p: batte(st[i], st[j]) }));
    if (S[0]?.week > D.cfg.playoffWeek) return null;
    const [x, y] = semiF, fin = {}, tit = {};
    fin[x.a] = x.p; fin[x.b] = 1 - x.p; fin[y.a] = y.p; fin[y.b] = 1 - y.p;
    st.forEach(k => { const altri = [x.a, x.b].includes(k) ? [y.a, y.b] : [x.a, x.b]; tit[k] = fin[k] * altri.reduce((s, o) => s + fin[o] * batte(k, o), 0); });
    const l = [...st].sort((a, b) => tit[b] - tit[a]), pc = (v) => (v < .01 ? '<1' : Math.round(v * 100));
    return {
        id: 'title', voce: 'Title odds', capo: 'Red zone', rossa: true, frase: `${T[l[0]].name} are the team to beat.`,
        html: `<div class="dr-titolo"><div class="dr-sblogo">${logoSB(D.year, 'dr')}</div>
            <div class="dr-quote">${l.map(k => `<a href="${vai(`team-${k}`)}" style="${teamPaletteVars(k)};--h:${Math.max(7, tit[k] / tit[l[0]] * 100)}%">
                <b>${pc(tit[k])}%</b><i></i><strong>${T[k].name}</strong><small>${pc(fin[k])}% to reach the final</small></a>`).join('')}</div></div>
            <p class="dr-nota">${semi ? 'Semifinal chances from the current projections' : 'If the season ended today'}; the rest is estimated from each team's points per game.</p>`,
        link: ['The playoff picture', 'playoffs'],
    };
}

function endZoneHTML(D) {
    const v = D.league.seasons.filter(s => s.sbWinnerKey), u = v.at(-1);
    if (!u) return '';
    const k = u.sbWinnerKey, n = {};
    v.forEach(s => { n[s.sbWinnerKey] = (n[s.sbWinnerKey] || 0) + 1; });
    return `
    <section class="dr-end" id="dr-end" data-voce="Champions" style="${teamPaletteVars(k)}">
        ${FESTA_HTML}
        <p>Touchdown</p>
        <h2>${T[k].name} are the champions to dethrone.</h2>
        <div class="dr-end-casco">${cascoSVG(k, 'dr-end')}</div>
        <ol>${v.map(s => `<li style="${teamPaletteVars(s.sbWinnerKey)}">${logoImg(s.sbWinnerKey)}<b>${s.year}</b><span>${T[s.sbWinnerKey].name}</span></li>`).join('')}</ol>
        <p class="dr-end-conto">${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([q, c]) => `${T[q].name} ${c}`).join(' · ')} titles</p>
        <a class="dr-link" href="${vai('history')}">The full history</a>
    </section>`;
}

const PAGINE = [
    ['Now', [['Live', 'live'], ['Game Center', 'game-center'], ['Standings', 'standings'], ['Playoffs', 'playoffs'], ['Waivers', 'waivers']]],
    ['Teams', TEAM_KEY_LIST.map(k => [T[k].name, `team-${k}`])],
    ['Players', [['Rankings', 'leaders'], ['Trends', 'trends'], ['Search', 'players'], ['NFL teams', 'depth']]],
    ['Draft', [['Draft Recap', 'draft'], ['Draft Grades', 'draftgrades'], ['Draft Review', 'draftreview'], ['Manager DNA', 'managerdna']]],
    ['History', [['Seasons', 'history'], ['All-Time Stats', 'stats'], ['Honors', 'honors'], ['All-Pro', 'allpro'], ['Hall of Fame', 'halloffame']]],
];

const OVALE = '<svg viewBox="0 0 60 36" aria-hidden="true"><path d="M2 18C12 3 22 1 30 1S48 3 58 18C48 33 38 35 30 35S12 33 2 18Z" fill="#8a4a22"/><path d="M11 8.500C14 14 14 22 11 27.500M49 8.500C46 14 46 22 49 27.500" fill="none" stroke="#fff" stroke-width="3"/><path d="M20 18H40M24 14V22M30 14V22M36 14V22" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg>';

// ─── Montaggio e movimento ───────────────────────────────────────

export async function montaDrive(root) {
    const D = await loadAll(), S = sfide(D);
    const zone = [zonaSfide(D, S), zonaClassifica(D), zonaMigliore(D), zonaMvp(D), zonaPunteggi(D), zonaMercato(), zonaTitolo(D, S)].filter(Boolean);
    root.innerHTML = `${voloHTML(D, S)}
    <div class="dr-campo" id="dr-campo">
        <div class="dr-yard" aria-hidden="true"></div>
        <svg class="dr-traccia" aria-hidden="true"><path class="prima"/><path class="dopo"/></svg>
        <div class="dr-ball" aria-hidden="true">${OVALE}</div>
        ${zone.map((z, i) => `<section class="dr-zona${z.rossa ? ' is-rossa' : ''}" id="dr-${z.id}" data-voce="${z.voce}">
            <header><p>${z.capo}</p><h2>${z.frase}</h2></header>${z.html}
            <a class="dr-link" href="${vai(z.link[1])}">${z.link[0]}</a></section>`).join('')}
    </div>
    ${endZoneHTML(D)}
    <nav class="dr-pagine" aria-label="Every page">${PAGINE.map(([t, l]) => `<div><h3>${t}</h3>${l.map(([n, h]) => `<a href="${vai(h)}">${n}</a>`).join('')}</div>`).join('')}</nav>
    <nav class="dr-hud" aria-label="Move around the home"><p><strong></strong><span></span></p><div class="dr-hud-campo"><i class="dr-hud-fatto"></i><span class="dr-hud-palla">${OVALE}</span></div></nav>`;

    hydrateHeadshots(root, D.year);
    root.querySelectorAll('.pm-headshot').forEach(img => playerImageService
        .getPlayerImageUrl(img.dataset.playerName, img.dataset.team, img.dataset.pos, D.year).then(u => { if (u) img.src = u; }).catch(() => { }));
    initPlayerModal();
    hydratePaniniBadges(root);
    const muovi = movimento(root);
    D.waiversP.then(W => { const z = root.querySelector('#dr-market'); if (z) { riempiMercato(z, D, W); muovi.misura(); } });
}

function movimento(root) {
    const $ = (q) => root.querySelector(q);
    const volo = $('#dr-volo'), mondo = $('.dr-mondo'), campo = $('#dr-campo'), hud = $('.dr-hud'), palla = $('.dr-ball'), fine = $('#dr-end');
    const vie = root.querySelectorAll('.dr-traccia path');
    let W = 0, H = 0, m = {}, punti = [], tappe = [], chiesto = false;

    // La corsa: scende di lato alle zone e taglia il campo negli spazi fra l'una e l'altra.
    function traccia() {
        const z = [...campo.querySelectorAll('.dr-zona')], alto = campo.offsetHeight, largo = campo.offsetWidth;
        const bordo = Math.max(9, Math.min((largo - 1120) / 4, 30)), x = (i) => (i % 2 ? largo - bordo : bordo);
        let d = `M${largo / 2} 0`, px = largo / 2, py = 0;
        z.forEach((s, i) => {
            const a = s.offsetTop + 110, b = s.offsetTop + s.offsetHeight - 40, y = (py + a) / 2;
            d += `C${px} ${y} ${x(i)} ${y} ${x(i)} ${a}V${b}`; px = x(i); py = b;
        });
        d += `C${px} ${(py + alto) / 2} ${largo / 2} ${(py + alto) / 2} ${largo / 2} ${alto}`;
        const svg = $('.dr-traccia'); svg.setAttribute('viewBox', `0 0 ${largo} ${alto}`);
        vie.forEach(v => v.setAttribute('d', d));
        const L = vie[1].getTotalLength(), n = Math.ceil(alto / 60);
        punti = Array.from({ length: n + 1 }, (_, i) => { const l = L * i / n, p = vie[1].getPointAtLength(l); return { l, x: p.x, y: p.y }; });
        vie[1].style.strokeDasharray = `${L} ${L}`; m.L = L;
    }
    function misura() {
        W = innerWidth; H = innerHeight;
        const ritto = H > W;
        m = { ...m, ritto, r0: ritto ? 90 : 0, s0: ritto ? Math.max(W / FOTO.h, H / FOTO.w) : Math.max(W / FOTO.w, H / FOTO.h), s1: W * 1.1 / FOTO.fh };
        mondo.style.setProperty('--k', 1 / m.s0); mondo.style.setProperty('--g', `${-m.r0}deg`);
        // le yard vere: il campo intero, da una goal line all'altra, sono 100
        const dieci = campo.offsetHeight / 10;
        campo.style.setProperty('--dieci', `${dieci}px`);
        $('.dr-yard').innerHTML = [10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, i) => `<span style="top:${(i + 1) * dieci}px">${n}</span><span style="top:${(i + 1) * dieci}px">${n}</span>`).join('');
        traccia();
        const y0 = campo.offsetTop, tot = campo.offsetHeight + (fine?.offsetHeight || 0);
        tappe = [...campo.querySelectorAll('.dr-zona'), fine].filter(Boolean).map(el => ({ el, voce: el.dataset.voce, y: el === fine ? fine.offsetTop : y0 + el.offsetTop }));
        m.y0 = y0; m.tot = tot;
        hud.querySelectorAll('button').forEach(b => b.remove());
        $('.dr-hud-campo').insertAdjacentHTML('beforeend', tappe.map((t, i) => `<button type="button" data-t="${i}" style="left:${(t.y - y0) / campo.offsetHeight * 90}%" aria-label="${t.voce}" title="${t.voce}"></button>`).join(''));
        passo();
    }
    function passo() {
        chiesto = false;
        const y = scrollY;
        // la discesa
        const p = FERMO ? 0 : blocca(y / Math.max(1, volo.offsetHeight - H));
        if (y < volo.offsetHeight) {
            const e = morbida(p), s = m.s0 * (m.s1 / m.s0) ** e, giro = m.r0 + (90 - m.r0) * morbida(tratto(p, .1, .8));
            const pende = Math.sin(Math.PI * tratto(p, .05, .85)) * 40;
            mondo.style.transform = `translate(${W / 2 - FOTO.fx}px,${H * (.5 - .055 * (1 - e)) - FOTO.fy}px) perspective(1300px) rotateX(${pende}deg) rotate(${giro}deg) scale(${s})`;
            volo.style.setProperty('--via', 1 - tratto(p, .02, .2));
            volo.style.setProperty('--giu', tratto(p, .68, .9));
            volo.classList.toggle('is-partita', p > .2);
        }
        // la corsa
        const testa = y + H * .62 - m.y0, a = blocca(testa / campo.offsetHeight);
        let lo = 0, hi = punti.length - 1;
        while (hi - lo > 1) { const c = (lo + hi) >> 1; if (punti[c].y <= testa) lo = c; else hi = c; }
        const A = punti[lo], B = punti[hi], q = blocca((testa - A.y) / Math.max(1, B.y - A.y)), l = A.l + (B.l - A.l) * q;
        vie[1].style.strokeDashoffset = m.L - l;
        palla.style.transform = `translate(${A.x + (B.x - A.x) * q}px,${A.y + (B.y - A.y) * q}px) rotate(${Math.atan2(B.y - A.y, B.x - A.x)}rad)`;
        palla.style.opacity = a > 0 && a < 1 ? 1 : 0;
        // la barra
        const qui = tappe.reduce((r, t, i) => (y + H * .5 >= t.y ? i : r), 0), yd = Math.round(blocca((y + H * .5 - m.y0) / campo.offsetHeight) * 100);
        hud.classList.toggle('is-su', y > volo.offsetHeight - H * .6 && y < m.y0 + m.tot - H * .35);
        hud.querySelector('strong').textContent = tappe[qui]?.voce || '';
        hud.querySelector('span').textContent = yd >= 100 ? 'End zone' : yd <= 0 ? 'Kickoff' : `Ball on the ${yd > 50 ? 100 - yd : yd}`;
        $('.dr-hud-fatto').style.transform = `scaleX(${yd * .9 / 100})`;
        $('.dr-hud-palla').style.left = `${yd >= 100 ? 95 : yd * .9}%`;
        hud.querySelectorAll('button').forEach((b, i) => b.classList.toggle('is-qui', i === qui));
    }
    const chiedi = () => { if (!chiesto) { chiesto = true; requestAnimationFrame(passo); } };
    addEventListener('scroll', chiedi, { passive: true });
    let alt = 0;
    new ResizeObserver(() => { const h = `${campo.offsetHeight}|${innerWidth}|${innerHeight}`; if (h !== alt) { alt = h; misura(); } }).observe(campo);
    addEventListener('resize', misura);
    hud.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) scrollTo({ top: tappe[+b.dataset.t].y - 10, behavior: FERMO ? 'instant' : 'smooth' }); });

    const io = new IntersectionObserver((l) => l.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in'); io.unobserve(e.target);
        if (e.target === fine) festaSu(fine, TEAM_KEY_LIST.find(k => fine.style.getPropertyValue('--team-color') === TEAM_PALETTE[k].identity) || 'capi');
    }), { threshold: .18 });
    [...campo.querySelectorAll('.dr-zona'), fine].filter(Boolean).forEach(el => io.observe(el));
    misura();
    return { misura };
}
