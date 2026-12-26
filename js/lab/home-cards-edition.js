/**
 * Prova di stile "Edition" per le card della home (?cards=edition nel banco):
 * superfici piatte e molto spazio alla Apple, grafici alla New York Times. Ogni
 * card ha un titolo che dice la notizia, scritto dai dati, una riga che spiega
 * come si legge il grafico e un disegno suo, coi nomi sul disegno.
 *
 * Qui le card si RIFANNO da zero sugli stessi dati (`loadAll`): prende il posto
 * di quelle di home.js e home-v2.js, una per una e nello stesso ordine. Solo
 * laboratorio. CSS in css/home-cards-edition.css.
 *
 * I grafici si disegnano alla larghezza vera del riquadro (niente viewBox che
 * rimpicciolisce i testi) e si rifanno quando cambia.
 */
import {
    loadAll, T, esc, f1, f0, teamVars, keyOf, allGames, xrayData, heroDuels, duelProb, topPerformers,
    seasonLeaders, startersOf, hydrateHeadshots, lastName, reduced,
} from '../sections/home-cards.js?v=73';
import { getSeasonConfig } from '../data.js?v=601';
import { TEAM_KEY_LIST as K } from '../data/league-data.js?v=593';
import { seasonStarted, weeklyStandings, numberSets } from '../data/season-story.js?v=51';
import { getHonorsBundle } from '../data/honors.js?v=731';
import { registroLega, notizieDi, titoloRecord, valoreRecord } from '../data/record-battuti.js?v=4';
import { revealOnScroll } from '../utils/motion.js?v=3';

// ─── Attrezzi ────────────────────────────────────────────────────

const PAROLE = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const parola = (n) => PAROLE[n] || String(n);
const grande = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const somma = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const media = (a, f) => (a.length ? somma(a, f) / a.length : 0);
const migliore = (a, f) => a.reduce((m, x) => (m == null || f(x) > f(m) ? x : m), null);
const scala = (a, b, x0, x1) => (v) => x0 + ((v - a) / ((b - a) || 1)) * (x1 - x0);
const giochi = (D, k) => D.season.perTeam[k]?.games || [];
const n1 = (v) => v.toFixed(1);
const segno = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1(Math.abs(v))}`;
const di = (n) => `${n}${/s$/i.test(n) ? '’' : '’s'}`;
const testo = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

const txt = (x, y, s, cls = '', a = 'start') => `<text x="${n1(x)}" y="${n1(y)}" class="ed-t ${cls}" text-anchor="${a}">${esc(s)}</text>`;
const riga = (x1, y1, x2, y2, cls = 'ed-grid') => `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" class="${cls}"/>`;
const punto = (x, y, r, cls = '', tip = '', stile = '') => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" class="${cls}"${tip ? ` data-tip="${esc(tip)}"` : ''}${stile ? ` style="${stile}"` : ''}/>`;
const via = (pp) => pp.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])},${n1(p[1])}`).join('');
const gradini = (pp) => pp.map((p, i) => (i ? `H${n1(p[0])}V${n1(p[1])}` : `M${n1(p[0])},${n1(p[1])}`)).join('');
/** Lo stemma centrato in un punto, con la correzione ottica del sito. */
const stemma = (k, x, y, d = 24, tip = '') => { const s = d * 1.6 * T[k].scale; return `<image href="${T[k].logo}" x="${n1(x - s / 2)}" y="${n1(y - s / 2)}" width="${n1(s)}" height="${n1(s)}"${tip ? ` data-tip="${esc(tip)}"` : ''}/>`; };
const svg = (w, h, dentro, etichetta = '') => `<svg width="${w}" height="${h}" role="img" aria-label="${esc(etichetta)}">${dentro}</svg>`;
const foto = (p, cls = '', stile = '') => `<img class="ed-foto ${cls}" src="images/fallback-player.svg" alt="" data-hs data-n="${esc(p.name)}" data-t="${esc(p.nfl || '')}" data-p="${esc(p.pos || '')}" style="${stile}" onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;
const logo = (k, cls = '') => `<img class="ed-logo ${cls}" src="${T[k].logo}" alt="" style="scale:${(T[k].scale * 1.5).toFixed(2)}">`;
/** Colonne invisibili su cui passare il dito o il mouse: una settimana, un testo. */
const colonne = (xs, h, tip) => { const p = (xs[1] - xs[0]) || 20; return xs.map((x, i) => `<rect x="${n1(x - p / 2)}" y="0" width="${n1(p)}" height="${h}" class="ed-col" data-tip="${esc(tip(i))}"/>`).join(''); };

/** Sposta le etichette quanto basta a non toccarsi, restando fra lo e hi. */
function stacca(voci, passo, lo, hi) {
    const v = voci.map(x => ({ ...x, ly: x.y })).sort((a, b) => a.y - b.y || (a.o ?? 0) - (b.o ?? 0));
    v.forEach((x, i) => { x.ly = Math.max(x.ly, i ? v[i - 1].ly + passo : lo); });
    for (let i = v.length - 1; i >= 0; i--) v[i].ly = Math.min(v[i].ly, i === v.length - 1 ? hi : v[i + 1].ly - passo);
    return v;
}

/** Sciame: ogni punto sta alla sua x, e sale o scende finche' trova posto. */
function sciame(pp, y0, aria = 1.5) {
    const messi = [];
    [...pp].sort((a, b) => b.r - a.r || a.x - b.x).forEach(p => {
        let y = y0;
        for (let i = 0; i < 160; i++) {
            y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2;
            if (!messi.some(q => Math.hypot(q.x - p.x, q.y - y) < q.r + p.r + aria)) break;
        }
        messi.push({ ...p, y });
    });
    return messi;
}

const viste = new WeakMap();
const misura = new ResizeObserver(vv => vv.forEach(v => disegna(v.target)));
function disegna(fig, forza = false) {
    const f = viste.get(fig), w = Math.floor(fig.clientWidth);
    if (!f || !w || (!forza && f.w === w)) return;
    f.w = w;
    fig.innerHTML = f.fig(w);
    hydrateHeadshots(fig, f.anno);
}

/** Una card di Edition. `fig(w)` disegna alla larghezza data. */
function carta(D, { id, span = 'half', cls = '', kick, head, sub, fig, dopo = '', cta, href = '#', nodo }) {
    const el = document.createElement('article');
    el.className = `mosaic-card mc-${span} mc-in ed-card ${cls}`;
    if (id) el.id = id;
    el.innerHTML = `
        <p class="ed-kick">${kick}</p>
        <h2 class="ed-head">${head}</h2>
        ${sub ? `<p class="ed-sub">${sub}</p>` : ''}
        ${fig ? '<div class="ed-fig"></div>' : ''}${dopo}
        ${cta ? `<a class="ed-cta" href="${href}">${cta}<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11"/><path d="M9 7l4 4-4 4"/></svg></a>` : ''}`;
    if (nodo) el.querySelector('.ed-cta') ? el.querySelector('.ed-cta').before(nodo) : el.append(nodo);
    const f = el.querySelector('.ed-fig');
    if (f) { viste.set(f, { fig, anno: D.year }); misura.observe(f); }
    return el;
}
const ridisegna = (el) => disegna(el.querySelector('.ed-fig'), true);

// ─── Le card ─────────────────────────────────────────────────────

/** La corsa: vittorie meno sconfitte, settimana per settimana. */
function corsa(D, chiusa) {
    const sett = D.played, primo = D.season.standings[0], kp = keyOf(primo?.name);
    if (!kp || !sett.length) return null;
    const nomi = Object.fromEntries(D.season.standings.map(s => [keyOf(s.name), s]));
    const serie = K.map(k => {
        let v = 0;
        return { k, val: [0, ...sett.map(w => { const g = giochi(D, k).find(x => x.week === w); if (g) v += Math.sign(g.pts - g.oppPts); return v; })] };
    });
    const st = weeklyStandings(D.season);
    let da = st.length - 1;
    while (da > 0 && st[da - 1].ranks[kp] === 1) da--;
    const rec = (k) => `${nomi[k].w}–${nomi[k].l}${nomi[k].t ? `–${nomi[k].t}` : ''}`;
    const n = T[kp].name;
    const head = chiusa ? `${n} finished on top at ${rec(kp)}`
        : da === 0 ? `${n} have led since opening week` : st.length - da < 2 ? `${n} just took over first place` : `${n} have been in first since Week ${st[da].week}`;
    return carta(D, {
        id: 'ed-corsa', cls: 'mc-standings-card', kick: chiusa ? 'How it ended' : 'The playoff race', head, sub: 'Wins minus losses, week by week',
        cta: 'Full standings', href: '#standings',
        fig: (w) => {
            const h = w < 400 ? 292 : 340, dx = w < 400 ? 74 : 142, x = scala(0, sett.length, 26, w - dx);
            const tutti = serie.flatMap(s => s.val), hi = Math.max(3, ...tutti), lo = Math.min(-3, ...tutti);
            const y = scala(hi, lo, 14, h - 34), passo = hi - lo > 14 ? 5 : 3;
            let g = '';
            for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) g += riga(26, y(v), w - dx, y(v), v ? 'ed-grid' : 'ed-zero') + txt(18, y(v) + 4, v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0', 'ed-t--sm', 'end');
            sett.forEach((s, i) => { if (s === 1 || s % 5 === 0) g += txt(x(i + 1), h - 8, `W${s}`, 'ed-t--sm', 'middle'); });
            const linee = [...serie].reverse().map(s => `<path d="${via(s.val.map((v, i) => [x(i), y(v)]))}" class="ed-linea" pathLength="1" style="${teamVars(s.k)}"/>`).join('');
            const fine = stacca(serie.map(s => ({ k: s.k, y: y(s.val.at(-1)), o: nomi[s.k] && D.season.standings.indexOf(nomi[s.k]) })), 34, 18, h - 40);
            const capi = fine.map(f => stemma(f.k, w - dx + 20, f.ly, 26)
                + (w < 400 ? txt(w - dx + 38, f.ly + 4, rec(f.k), 'ed-t--b') : txt(w - dx + 38, f.ly - 2, T[f.k].name, 'ed-t--b') + txt(w - dx + 38, f.ly + 13, rec(f.k), 'ed-t--sm'))).join('');
            const tip = (i) => `Week ${sett[i]} · ${K.map(k => ({ k, r: st[i]?.ranks[k] })).sort((a, b) => a.r - b.r).map(o => { const gg = giochi(D, o.k).filter(q => q.week <= sett[i]); return `${T[o.k].abbr} ${gg.filter(q => q.won).length}–${gg.filter(q => q.pts < q.oppPts).length}`; }).join('  ')}`;
            return svg(w, h, g + linee + serie.map(s => punto(x(sett.length), y(s.val.at(-1)), 4.5, 'ed-pt', '', teamVars(s.k))).join('') + capi + (sett.length > 1 ? colonne(sett.map((_, i) => x(i + 1)), h - 24, tip) : ''), `${head}. ${K.map(k => `${T[k].name} ${rec(k)}`).join(', ')}`);
        },
    });
}

/** Tutti i titolari della giornata su una riga sola; i primi tre col numero. */
function giornata(D) {
    let lista = topPerformers(D).filter(p => p.key), sett = D.lastWeek, stato = 'final', ora = '';
    if (D.live) {
        const vivi = D.live.matchups.flatMap(m => [m.team1, m.team2].flatMap(t => startersOf(t).map(p => ({ ...p, key: keyOf(t.name) })))).filter(p => p.pts > 0 && p.key).sort((a, b) => b.pts - a.pts);
        // con pochi giocatori a referto il disegno sarebbe vuoto: resta la giornata chiusa
        if (vivi.length >= 12) { lista = vivi; sett = D.live.week; stato = 'live'; }
        else if (vivi[0]) ora = `Week ${D.live.week} so far: ${esc(vivi[0].name)} leads with ${f1(vivi[0].pts)}`;
    }
    if (lista.length < 3) return null;
    const p0 = lista[0], tre = lista.slice(0, 3);
    return carta(D, {
        id: 'hv2-top', kick: `Top performances · Week ${sett}${stato === 'live' ? ', live' : ''}`,
        head: stato === 'live' ? `${esc(p0.name)} leads the week with ${f1(p0.pts)} points` : `Nobody in Week ${sett} topped ${esc(di(p0.name))} ${f1(p0.pts)}`,
        sub: `Every starter’s points${ora ? `. ${ora}` : ''}`, cta: 'Game Center', href: '#game-center',
        fig: (w) => {
            const h = 214, max = Math.ceil(p0.pts / 10) * 10, x = scala(0, max, 12, w - 16), y0 = 92;
            let g = '';
            for (let v = 0; v <= max; v += 10) g += riga(x(v), 10, x(v), h - 32) + txt(x(v), h - 12, v === max ? `${v} pts` : String(v), 'ed-t--sm', v === max ? 'end' : 'middle');
            const pp = sciame(lista.map((p, i) => ({ p, i, x: x(p.pts), r: i < 3 ? 11 : w < 400 ? 5 : 6 })), y0);
            return svg(w, h, g + pp.map(q => `<g class="ed-pop" style="${teamVars(q.p.key)};--d:${Math.round(q.x)}ms">${punto(q.x, q.y, q.r, 'ed-pieno', `${q.p.name} · ${q.p.pos} · ${f1(q.p.pts)} pts · ${T[q.p.key].name}`)}${q.i < 3 ? txt(q.x, q.y + 4, String(q.i + 1), 'ed-t--in', 'middle') : ''}</g>`).join(''), `Points of ${lista.length} starters`)
                + `<ol class="ed-podio">${tre.map((p, i) => `<li>${foto(p)}<span><b>${i + 1}. ${esc(lastName(p.name))}</b><small>${f1(p.pts)} · ${T[p.key].abbr}</small></span></li>`).join('')}</ol>`;
        },
    });
}

/** Punti accumulati da ogni giocatore, settimana per settimana (panchina compresa, come i totali). */
function accumuli(D, nomi) {
    const out = Object.fromEntries(nomi.map(n => [n, []])), tot = {};
    D.played.forEach(w => {
        (D.fantasy?.weeks?.[String(w)]?.matchups || []).forEach(m => [m.team1, m.team2].forEach(t => [...(t?.starters || []), ...(t?.bench || [])].forEach(p => {
            if (out[p.name]) tot[p.name] = (tot[p.name] || 0) + (parseFloat(p.fantasy_points) || 0);
        })));
        nomi.forEach(n => out[n].push(tot[n] || 0));
    });
    return out;
}

/** La corsa all'MVP come distacco dal primo: il primo e' la linea dritta. */
function mvp(D, vecchia) {
    const lista = seasonLeaders(D).filter(p => p.pos !== 'DEF').slice(0, 8);
    if (lista.length < 3 || D.played.length < 2) return null;
    const A = accumuli(D, lista.map(p => p.name)), n = D.played.length, p0 = lista[0];
    const primoA = (i) => migliore(lista, p => A[p.name][i]).name;
    let da = n - 1;
    while (da > 0 && primoA(da - 1) === p0.name) da--;
    const gap = p0.pts - lista[1].pts, cogn = esc(lastName(p0.name));
    const finita = /leaders/i.test(testo(vecchia?.querySelector('.mc-title')));
    return carta(D, {
        id: 'hv2-mvp', kick: finita ? 'Season leaders' : 'The MVP race',
        head: `${cogn} ${finita ? 'won it' : 'leads'} by ${f1(gap)} points${da > 0 ? `, in front since Week ${D.played[da]}` : ', and has never trailed'}`,
        sub: `Season points behind or ahead of ${cogn}, after each week`, cta: finita ? 'Topina Honors' : 'The finalists', href: '#honors',
        fig: (w) => {
            const h = 292, dx = w < 400 ? 126 : 178, x = scala(0, n - 1, 34, w - dx);
            const d = lista.map(p => A[p.name].map((v, i) => v - A[p0.name][i]));
            const lo = Math.min(...d.flat()), hi = Math.max(8, ...d.flat()), y = scala(hi, lo, 16, h - 34);
            const passo = hi - lo > 160 ? 50 : 25;
            let g = '';
            for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) if (v) g += riga(34, y(v), w - dx, y(v)) + txt(27, y(v) + 4, v > 0 ? `+${v}` : `−${-v}`, 'ed-t--sm', 'end');
            D.played.forEach((s, i) => { if (s === 1 || s % 5 === 0) g += txt(x(i), h - 8, `W${s}`, 'ed-t--sm', 'middle'); });
            const linee = lista.map((p, i) => `<path d="${via(d[i].map((v, j) => [x(j), y(v)]))}" class="ed-linea ${i > 2 ? 'ed-linea--g' : ''}" pathLength="1" style="${p.key ? teamVars(p.key) : ''}"/>`).reverse().join('');
            const fine = stacca(lista.map((p, i) => ({ p, i, o: i, y: y(d[i].at(-1)) })), 32, 18, h - 26);
            const nomi = fine.map(f => (Math.abs(f.ly - f.y) > 5 ? `<path d="M${n1(w - dx + 6)},${n1(f.y)}L${n1(w - dx + 14)},${n1(f.ly)}" class="ed-richiamo"/>` : '')
                + txt(w - dx + 50, f.ly - 1, lastName(f.p.name).length > 14 ? `${lastName(f.p.name).slice(0, 13)}…` : lastName(f.p.name), f.i < 3 ? 'ed-t--b' : '') + txt(w - dx + 50, f.ly + 12, f1(f.p.pts), 'ed-t--sm')).join('');
            const tip = (i) => `After Week ${D.played[i]} · ${[...lista].sort((a, b) => A[b.name][i] - A[a.name][i]).slice(0, 3).map(p => `${lastName(p.name)} ${f1(A[p.name][i])}`).join('  ')}`;
            return svg(w, h, g + linee + lista.map((p, i) => punto(x(n - 1), y(d[i].at(-1)), i > 2 ? 3 : 4.5, i > 2 ? 'ed-pt ed-pt--g' : 'ed-pt', '', p.key ? teamVars(p.key) : '')).join('') + nomi + colonne(D.played.map((_, i) => x(i)), h - 24, tip), `Season points: ${lista.map(p => `${p.name} ${f1(p.pts)}`).join(', ')}`)
                + fine.map(f => foto(f.p, 'ed-foto--sm', `left:${n1(w - dx + 17)}px;top:${n1(f.ly - 14)}px`)).join('');
        },
    });
}

/** Il mercato: ogni arrivo della stagione e' un punto, sotto le mosse dell'ultima settimana. */
function mercato(D) {
    const W = D.waivers, arrivi = (W?.mosse || []).filter(m => m.verso === 'in' && m.esito !== 'fallita' && m.settimana != null && T[m.squadra]);
    if (!arrivi.length) return null;
    const sett = [...arrivi.map(m => m.settimana), ...W.corse.map(c => c.settimana)].filter(w => w != null), ultima = Math.max(...sett), want = sett.includes(D.lastWeek + 1) ? D.lastWeek + 1 : ultima;
    const qui = arrivi.filter(m => m.settimana === want), per = K.map(k => ({ k, n: arrivi.filter(m => m.squadra === k).length })).sort((a, b) => b.n - a.n);
    const perse = W.corse.filter(c => c.settimana === want).flatMap(c => c.transazioni).filter(t => t.esito === 'fallita').length;
    const nome = (p) => (p.pos === 'DEF' ? String(p.nome).split(' ').pop() : lastName(p.nome));
    const mosse = K.map(k => ({ k, ins: qui.filter(m => m.squadra === k), outs: W.mosse.filter(m => m.settimana === want && m.verso === 'out' && m.squadra === k && m.esito !== 'fallita') })).filter(x => x.ins.length || x.outs.length);
    return carta(D, {
        id: 'hv2-waivers', span: 'wide', kick: `Waiver wire · Week ${want}`,
        head: `${T[per[0].k].name} have added ${per[0].n} players this season. ${T[per[3].k].name}, ${per[3].n}`,
        sub: 'Every player added, stacked by week', cta: 'All moves', href: '#waivers',
        dopo: `<div class="ed-mosse"><p><b>Week ${want}</b> ${qui.length} ${qui.length === 1 ? 'player' : 'players'} added${perse ? `, ${perse} ${perse === 1 ? 'claim' : 'claims'} failed` : ''}</p><ul>${mosse.map(x => `<li>${logo(x.k)}<span>${x.ins.map(p => `<b>${esc(nome(p))}</b> <small>${esc(p.pos)}</small>`).join(', ') || '<small>No additions</small>'}${x.outs.length ? `<em>for ${x.outs.map(p => esc(nome(p))).join(', ')}</em>` : ''}</span></li>`).join('')}</ul></div>`,
        fig: (w) => {
            const da = Math.min(...sett), n = ultima - da + 1, perS = Array.from({ length: n }, (_, i) => arrivi.filter(m => m.settimana === da + i).sort((a, b) => K.indexOf(a.squadra) - K.indexOf(b.squadra)));
            const max = Math.max(...perS.map(a => a.length)), larg = (w - 8) / n, file = Math.max(1, Math.min(4, Math.floor(larg / 13)));
            const p = Math.min(14, larg / file), alt = Math.ceil(max / file) * p, h = alt + 62;
            let g = riga(0, h - 28, w, h - 28, 'ed-zero');
            perS.forEach((a, i) => {
                const x0 = 4 + larg * i + larg / 2 - ((Math.min(file, Math.max(1, a.length)) - 1) * p) / 2;
                a.forEach((m, j) => { g += punto(x0 + (j % file) * p, h - 28 - p / 2 - 2 - Math.floor(j / file) * p, p / 2 - 1.2, 'ed-pieno ed-pop', `Week ${da + i} · ${T[m.squadra].name} added ${m.nome}`, `${teamVars(m.squadra)};--d:${i * 30}ms`); });
                if (n < 12 || w > 620 || (da + i) % 3 === 1 || da + i === want) g += txt(4 + larg * i + larg / 2, h - 9, w > 620 ? `W${da + i}` : String(da + i), da + i === want ? 'ed-t--b' : 'ed-t--sm', 'middle');
            });
            const passo = Math.min(210, w / 4);
            per.forEach((x, i) => { g += stemma(x.k, 14 + i * passo, 16, 22) + punto(32 + i * passo, 16, 4, 'ed-pieno', '', teamVars(x.k)) + txt(41 + i * passo, 20, w > 620 ? `${T[x.k].name} ${x.n}` : String(x.n), 'ed-t--b'); });
            return svg(w, h, g, per.map(x => `${T[x.k].name} ${x.n} additions`).join(', '));
        },
    });
}

/** Tutti i punteggi come mucchi di punti: chi ha vinto e' pieno. */
function numeri(D, inizio) {
    const insiemi = numberSets({ league: D.league, season: D.season });
    const G = { season: K.flatMap(k => giochi(D, k).map(g => ({ ...g, k, y: D.year }))), allTime: allGames(D) };
    if (!G.allTime.length) return null;
    let modo = G.season.length && inizio === 'season' ? 'season' : 'allTime';
    const dati = () => {
        const g = G[modo], s = [150, 140, 130, 120].find(v => g.filter(x => x.pts >= v).length >= 5) || 120;
        const alti = g.filter(x => x.pts >= s);
        return { g, s, pct: Math.round((alti.filter(x => x.pts > x.oppPts).length / (alti.length || 1)) * 100) };
    };
    const head = () => { const d = dati(); return d.pct === 100 ? `Score ${d.s} and you have never lost` : `Score ${d.s} and you win ${d.pct}% of the time`; };
    const el = carta(D, {
        id: 'ed-numeri', cls: 'mc-nums-card', kick: 'The league by the numbers', head: head(), sub: 'Every weekly score. <i class="ed-key"></i>won <i class="ed-key ed-key--v"></i>lost',
        cta: 'Records & stats', href: '#stats',
        fig: (w) => {
            const { g, s } = dati(), h = 176, passo = 10, lo = Math.floor(Math.min(...g.map(x => x.pts)) / passo) * passo, hi = Math.ceil((Math.max(...g.map(x => x.pts)) + 0.01) / passo) * passo;
            const nb = (hi - lo) / passo, larg = (w - 8) / nb, x = scala(lo, hi, 4, w - 4);
            const sec = Array.from({ length: nb }, (_, i) => g.filter(q => Math.min(nb - 1, Math.floor((q.pts - lo) / passo)) === i).sort((a, b) => (b.pts > b.oppPts) - (a.pts > a.oppPts)));
            const max = Math.max(...sec.map(a => a.length)), alt = h - 60;
            let file = 1; while (Math.ceil(max / file) * Math.min(13, larg / file) > alt) file++;
            const p = Math.min(13, (larg - 2) / file);
            let o = riga(0, h - 28, w, h - 28, 'ed-zero');
            sec.forEach((a, i) => { const x0 = 4 + larg * i + larg / 2 - ((file - 1) * p) / 2; a.forEach((q, j) => { o += punto(x0 + (j % file) * p, h - 28 - p / 2 - 2 - Math.floor(j / file) * p, p / 2 - (p > 8 ? 1.2 : 0.6), `ed-pop ${q.pts > q.oppPts ? 'ed-si' : 'ed-no'}`, `${T[q.k].name} ${f1(q.pts)}–${f1(q.oppPts)} ${T[q.opp]?.abbr || ''} · ${modo === 'season' ? '' : `${q.y} `}W${q.week}`, `--d:${i * 25}ms`); }); });
            for (let v = Math.ceil(lo / 50) * 50; v <= hi; v += 50) o += txt(x(v), h - 9, v === 100 ? '100 pts' : String(v), 'ed-t--sm', 'middle');
            const m = media(g, q => q.pts), top = migliore(g, q => q.pts);
            o += riga(x(m), 14, x(m), h - 28, 'ed-rif') + txt(x(m) + (m > s - 8 ? -6 : 6) * 1, 18, `Average ${f1(m)}`, 'ed-t--b', m > s - 8 ? 'end' : 'end').replace(/x="[\d.]+"/, `x="${n1(x(m) - 6)}"`);
            o += txt(w - 2, h - 28 - p - 12 - Math.floor((Math.max(...sec.slice(-Math.ceil(84 / larg)).map(a => a.length)) - 1) / file) * p, `${T[top.k].abbr} ${f1(top.pts)}`, 'ed-t--b', 'end');
            return svg(w, h, o, `${g.length} scores, average ${f1(m)}, best ${f1(top.pts)}`) + `<dl class="ed-num">${(insiemi[modo] || []).filter(t => !/average|best week|worst week/i.test(t.label)).slice(0, 6).map(t => `<div><dt>${t.label}</dt><dd>${t.value.toLocaleString('en-US', { minimumFractionDigits: t.decimals || 0, maximumFractionDigits: t.decimals || 0 })}</dd><small>${t.note || ''}</small></div>`).join('')}</dl>`;
        },
    });
    if (G.season.length) {
        const seg = document.createElement('div');
        seg.className = 'ed-seg';
        seg.innerHTML = `<button type="button" data-m="season">${D.year}</button><button type="button" data-m="allTime">All-time</button>`;
        const segna = () => seg.querySelectorAll('button').forEach(b => { b.classList.toggle('is-on', b.dataset.m === modo); b.setAttribute('aria-pressed', b.dataset.m === modo); });
        seg.addEventListener('click', e => { const m = e.target.dataset.m; if (!m || m === modo) return; modo = m; segna(); el.querySelector('.ed-head').textContent = head(); ridisegna(el); });
        segna();
        el.querySelector('.ed-kick').append(seg);
    }
    return el;
}

/** Quattro riquadri: quanto sopra o sotto la media di lega, settimana per settimana. */
function forma(D) {
    if (D.played.length < 3) return null;
    const m = Object.fromEntries(D.played.map(w => [w, media(K.map(k => giochi(D, k).find(g => g.week === w)).filter(Boolean), g => g.pts)]));
    const S = K.map(k => { const g = giochi(D, k), u = g.slice(-5); return { k, d: g.map(x => ({ w: x.week, v: x.pts - m[x.week], g: x })), v: u.filter(x => x.won).length, n: u.length, f: media(u, x => x.pts - m[x.week]) }; }).sort((a, b) => b.v - a.v || b.f - a.f);
    const a = S[0], z = S.at(-1);
    return carta(D, {
        id: 'lab-form', kick: 'Who’s hot, who’s not',
        head: `${T[a.k].name} have won ${a.v === a.n ? `their last ${parola(a.n)}` : `${parola(a.v)} of ${parola(a.n)}`}. ${T[z.k].name} ${z.v ? `have won ${parola(z.v)}` : `have lost ${parola(z.n)} straight`}`,
        sub: 'Points above or below the league average that week', cta: 'Teams', href: '#teams',
        fig: (w) => {
            const larg = (w - 24) / 2, h = 128, max = Math.max(...S.flatMap(s => s.d.map(q => Math.abs(q.v))));
            return `<div class="ed-multi">${S.map((s, i) => {
                const x = scala(D.played[0], D.played.at(-1), 2, larg - 6), y = scala(max, -max, 38, h - 4), y0 = y(0), pp = s.d.map(q => [x(q.w), y(q.v)]), area = `M${n1(pp[0][0])},${n1(y0)}${pp.map(p => `L${n1(p[0])},${n1(p[1])}`).join('')}L${n1(pp.at(-1)[0])},${n1(y0)}Z`;
                return `<div style="${teamVars(s.k)}">${svg(larg, h, `<clipPath id="edf${i}"><rect x="0" y="0" width="${larg}" height="${n1(y0)}"/></clipPath><clipPath id="edg${i}"><rect x="0" y="${n1(y0)}" width="${larg}" height="${h}"/></clipPath>`
                    + `<path d="${area}" class="ed-su" clip-path="url(#edf${i})"/><path d="${area}" class="ed-giu" clip-path="url(#edg${i})"/>${riga(0, y0, larg, y0, 'ed-zero')}`
                    + stemma(s.k, 12, 14, 22) + txt(28, 18, larg < 190 ? T[s.k].abbr : T[s.k].name, 'ed-t--b') + txt(larg - 2, 18, `${s.v}–${s.n - s.v} last ${s.n}`, 'ed-t--sm', 'end')
                    + punto(pp.at(-1)[0], pp.at(-1)[1], 4, 'ed-pt') + colonne(s.d.map(q => x(q.w)), h, j => `Week ${s.d[j].w} · ${f1(s.d[j].g.pts)} pts, ${segno(s.d[j].v)} vs average · ${s.d[j].g.won ? 'won' : 'lost'}`), `${T[s.k].name}, ${s.v} wins in the last ${s.n}`)}</div>`;
            }).join('')}</div>`;
        },
    });
}

/** Stat break: un primato alla volta, le quattro squadre sulla stessa riga. */
function primati(D, vecchia) {
    const slide = [...vecchia.querySelectorAll('.hv2-fx-slide')].map(s => ({
        nome: testo(s.querySelector('.hv2-fx-label')), num: testo(s.querySelector('.hv2-fx-big b')), unita: testo(s.querySelector('.hv2-fx-big small')), frase: testo(s.querySelector('.hv2-fx-line')),
        fila: [...s.querySelectorAll('.hv2-fx-fila > span')].map(x => ({ k: /team_(\w+)\./.exec(x.querySelector('img')?.src || '')?.[1], t: testo(x.querySelector('b')) })).map(x => ({ ...x, v: parseFloat(x.t.replace(/,/g, '').replace(/[^\d.]/g, '')) })).filter(x => T[x.k] && Number.isFinite(x.v)),
    })).filter(s => s.fila.length > 1);
    if (!slide.length) return null;
    let i = 0;
    const el = carta(D, {
        id: 'hv2-facts', kick: 'Stat break', head: '', sub: ' ',
        dopo: `<nav class="ed-giri"><button type="button" data-v="-1" aria-label="Previous stat"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M13 7l-4 4 4 4"/></svg></button><span></span><button type="button" data-v="1" aria-label="Next stat"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M9 7l4 4-4 4"/></svg></button></nav>`,
        fig: (w) => {
            const s = slide[i], h = 176, vv = s.fila.map(f => f.v), lo = Math.min(...vv), hi = Math.max(...vv), x = scala(lo, hi, 34, w - 34), y0 = 70;
            const pp = sciame(s.fila.map((f, j) => ({ ...f, j, x: hi === lo ? w / 2 : x(f.v), r: j ? 20 : 29 })), y0, 3);
            const alto = Math.max(...pp.map(p => p.y + p.r)), et = stacca(pp.map(p => ({ ...p, y: p.x })), 46, 18, w - 18);
            return `<p class="ed-cifra">${s.num}<small>${s.unita}</small></p>` + svg(w, h, riga(0, y0, w, y0, 'ed-zero') + pp.map(p => punto(p.x, p.y, p.r, 'ed-disco', `${T[p.k].name} · ${p.t}`, teamVars(p.k)) + stemma(p.k, p.x, p.y, p.r * 1.15)).join('')
                + et.map(p => `<path d="M${n1(p.x)},${n1(p.y0 ?? pp.find(q => q.k === p.k).y + p.r + 3)}L${n1(p.ly)},${n1(alto + 14)}" class="ed-richiamo"/>` + txt(p.ly, alto + 29, p.t, p.j ? '' : 'ed-t--b', 'middle')).join(''), `${s.nome}: ${s.fila.map(f => `${T[f.k].name} ${f.t}`).join(', ')}`);
        },
    });
    const mostra = () => { const s = slide[i]; el.querySelector('.ed-head').textContent = s.nome; el.querySelector('.ed-sub').textContent = s.frase; el.querySelector('.ed-giri span').textContent = `${i + 1} of ${slide.length}`; ridisegna(el); };
    const vai = (d) => { i = (i + d + slide.length) % slide.length; mostra(); };
    mostra();
    let fermo = reduced();
    el.querySelector('.ed-giri').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { fermo = true; vai(+b.dataset.v); } });
    const t = setInterval(() => { if (!el.isConnected) { clearInterval(t); return; } if (!fermo && !document.hidden && !el.matches(':hover, :focus-within')) vai(1); }, 7000);
    return el;
}

/** La stagione intera: un cerchio per settimana, grande quanto i punti. */
function stagione(D) {
    const tutte = K.flatMap(k => giochi(D, k).map(g => ({ ...g, k })));
    if (!tutte.length) return null;
    const top = migliore(tutte, g => g.pts), low = migliore(tutte, g => -g.pts), n = D.cfg.regularSeasonWeeks;
    return carta(D, {
        id: 'lab-heat', kick: 'Every week, at a glance', head: `${di(T[top.k].name)} ${f1(top.pts)} in Week ${top.week} is the best score of the year`,
        sub: 'Bigger circle, more points. <i class="ed-key"></i>win <i class="ed-key ed-key--v"></i>loss', cta: 'Season stats', href: '#stats',
        fig: (w) => {
            const sx = 34, p = (w - sx) / n, rMax = Math.min(p / 2 - 0.5, 17), r = (v) => 2.5 + (rMax - 2.5) * ((v - low.pts) / ((top.pts - low.pts) || 1)), alt = 54, h = alt * 4 + 28;
            let o = '';
            K.forEach((k, i) => {
                const y = 26 + i * alt;
                o += riga(sx, y, w, y) + stemma(k, 13, y, 24);
                giochi(D, k).forEach(g => { const x = sx + p * (g.week - 0.5); o += punto(x, y, r(g.pts), `ed-pop ${g.won ? 'ed-pieno' : 'ed-vuoto'}`, `${T[k].name} · Week ${g.week} · ${f1(g.pts)}–${f1(g.oppPts)} vs ${T[g.opp]?.abbr || ''} · ${g.won ? 'won' : 'lost'}`, `${teamVars(k)};--d:${g.week * 25}ms`); });
            });
            for (let s = 1; s <= n; s++) if (s === 1 || s % 5 === 0) o += txt(sx + p * (s - 0.5), h - 4, `W${s}`, 'ed-t--sm', 'middle');
            [[top, 'best'], [low, 'worst']].forEach(([g, e]) => { const x = sx + p * (g.week - 0.5), y = 26 + K.indexOf(g.k) * alt; o += txt(Math.min(w - 36, Math.max(sx + 30, x)), y + rMax + 11, `${f1(g.pts)}, ${e}`, 'ed-t--b ed-t--sm2', 'middle'); });
            return svg(w, h, o, `Best ${f1(top.pts)}, worst ${f1(low.pts)}`);
        },
    });
}

const RUOLI = [['QB', 'Quarterbacks'], ['RB', 'Running backs'], ['WR', 'Receivers'], ['TE', 'Tight ends'], ['K', 'Kickers'], ['DEF', 'Defenses']];
const ruolo = (p) => { const r = String(p.position_in_team || p.position || '').toUpperCase(); return r === 'D/ST' || r === 'DST' ? 'DEF' : r; };

/** Da dove vengono i punti: una riga per ruolo, le quattro squadre a confronto. */
function ruoli(D) {
    const mix = Object.fromEntries(K.map(k => [k, {}]));
    D.played.forEach(w => (D.fantasy?.weeks?.[String(w)]?.matchups || []).forEach(m => [m.team1, m.team2].forEach(t => { const k = keyOf(t?.name); if (k) (t.starters || []).forEach(p => { const r = ruolo(p); mix[k][r] = (mix[k][r] || 0) + (parseFloat(p.fantasy_points) || 0); }); })));
    const q = Object.fromEntries(K.map(k => { const tot = somma(RUOLI, ([r]) => mix[k][r] || 0); return [k, Object.fromEntries(RUOLI.map(([r]) => [r, tot ? ((mix[k][r] || 0) / tot) * 100 : 0]))]; }));
    const scarti = RUOLI.slice(0, 4).flatMap(([r, nome]) => K.map(k => ({ r, nome, k, v: q[k][r], d: q[k][r] - media(K.filter(o => o !== k), o => q[o][r]) })));
    const x0 = migliore(scarti, s => s.d);
    if (!x0?.v) return null;
    return carta(D, {
        id: 'lab-pos', kick: 'Where the points come from', head: `${T[x0.k].name} lean on ${x0.nome.toLowerCase()} more than anyone`,
        sub: 'Share of each team’s points, by position', cta: 'Player stats', href: '#player-stats',
        fig: (w) => {
            const sx = w < 400 ? 40 : 112, alt = 34, h = RUOLI.length * alt + 34, max = Math.ceil(Math.max(...K.flatMap(k => Object.values(q[k]))) / 10) * 10, x = scala(0, max, sx, w - 14);
            let o = '';
            for (let v = 0; v <= max; v += 10) o += riga(x(v), 4, x(v), h - 30) + txt(x(v), h - 10, `${v}%`, 'ed-t--sm', 'middle');
            RUOLI.forEach(([r, nome], i) => {
                const y = 20 + i * alt, vv = K.map(k => q[k][r]);
                o += txt(0, y + 4, w < 400 ? r : nome, r === x0.r ? 'ed-t--b' : '') + riga(x(Math.min(...vv)), y, x(Math.max(...vv)), y, 'ed-tratto');
                sciame(K.map(k => ({ k, x: x(q[k][r]), r: 5.5 })), y, -3).forEach(p => { o += punto(p.x, p.y, p.r, 'ed-pt', `${T[p.k].name} · ${nome} · ${Math.round(q[p.k][r])}% of points`, teamVars(p.k)); });
                if (r === x0.r) o += stemma(x0.k, Math.min(w - 12, x(x0.v) + 21), y, 22);
            });
            return `<p class="ed-legenda">${K.map(k => `<span style="${teamVars(k)}"><i></i>${w < 400 ? T[k].abbr : T[k].name}</span>`).join('')}</p>` + svg(w, h, o, RUOLI.map(([r, nome]) => `${nome}: ${K.map(k => `${T[k].name} ${Math.round(q[k][r])}%`).join(', ')}`).join('. '));
        },
    });
}

/** Le sei rivalita' insieme: chi e' avanti nella serie, partita dopo partita. */
function rivali(D) {
    const G = allGames(D).sort((a, b) => a.y - b.y || a.week - b.week), coppie = K.flatMap((a, i) => K.slice(i + 1).map(b => [a, b]));
    const S = coppie.map(([a, b]) => {
        const g = G.filter(x => x.k === a && x.opp === b), w = g.filter(x => x.pts > x.oppPts).length, l = g.filter(x => x.pts < x.oppPts).length;
        const giu = l > w; let v = 0;
        return { a: giu ? b : a, b: giu ? a : b, w: Math.max(w, l), l: Math.min(w, l), g, v: [0, ...g.map(x => (v += Math.sign(x.pts - x.oppPts) * (giu ? -1 : 1)))] };
    }).filter(s => s.g.length).sort((x, y) => (y.w - y.l) - (x.w - x.l));
    if (!S.length) return null;
    const s0 = S[0], max = Math.max(...S.flatMap(s => s.v.map(Math.abs)));
    const oggi = heroDuels(D);
    return carta(D, {
        id: 'hv2-rival', kick: 'Rivalries', head: Math.min(...s0.v) < -2 ? `${T[s0.a].name} trailed ${T[s0.b].name} early. Now they lead ${s0.w}–${s0.l}` : `${T[s0.a].name} own ${T[s0.b].name}, ${s0.w}–${s0.l}`,
        sub: 'Who has led each series, meeting by meeting, since 2019', cta: 'All rivalries', href: '#stats',
        fig: (w) => {
            const col = w < 400 ? 2 : 3, larg = (w - (col - 1) * 20) / col, h = 128;
            return `<div class="ed-multi ed-multi--${col}">${S.map((s, i) => {
                const x = scala(0, s.v.length - 1, 0, larg - 5), y = scala(max, -max, 36, h - 6), y0 = y(0), pp = s.v.map((v, j) => [x(j), y(v)]), area = `${gradini(pp).replace('M', `M0,${n1(y0)}L`)}V${n1(y0)}Z`;
                const ora = oggi.some(d => [d.a, d.b].includes(s.a) && [d.a, d.b].includes(s.b)) && !D.season.complete;
                return `<div>${svg(larg, h, `<clipPath id="edr${i}"><rect x="0" y="0" width="${larg}" height="${n1(y0)}"/></clipPath><clipPath id="eds${i}"><rect x="0" y="${n1(y0)}" width="${larg}" height="${h}"/></clipPath>`
                    + `<g style="${teamVars(s.a)}"><path d="${area}" class="ed-su" clip-path="url(#edr${i})"/></g><g style="${teamVars(s.b)}"><path d="${area}" class="ed-su" clip-path="url(#eds${i})"/></g>${riga(0, y0, larg, y0, 'ed-zero')}`
                    + stemma(s.a, 11, 14, 21) + txt(larg / 2, 19, `${s.w}–${s.l}`, 'ed-t--b ed-t--lg', 'middle') + stemma(s.b, larg - 11, 14, 21) + (ora ? txt(larg / 2, h - 4, 'This week', 'ed-t--sm', 'middle') : '')
                    + colonne(s.g.map((_, j) => x(j + 1)), h, j => { const q = s.g[j], [ka, pa, kb, pb] = [q.k, q.pts, q.opp, q.oppPts]; return `${q.y} · Week ${q.week} · ${T[ka].abbr} ${f1(pa)}–${f1(pb)} ${T[kb].abbr}`; }), `${T[s.a].name} ${s.w}, ${T[s.b].name} ${s.l}`)}</div>`;
            }).join('')}</div>`;
        },
    });
}

/** Le partite decise da meno di dieci punti, ognuna al suo scarto. */
function puntoAPunto(D) {
    const S = K.map(k => { const g = giochi(D, k).filter(x => Math.abs(x.margin) < 10); return { k, g, w: g.filter(x => x.margin > 0).length, l: g.filter(x => x.margin < 0).length }; }).sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.w - a.w);
    if (!S.some(s => s.g.length)) return null;
    const a = S[0], corta = migliore(S.flatMap(s => s.g.filter(x => x.margin > 0).map(x => ({ ...x, k: s.k }))), x => -x.margin);
    return carta(D, {
        id: 'lab-close', kick: 'Ice in the veins', head: `When it’s close, ${T[a.k].name} are ${a.w}–${a.l}`, sub: 'Games decided by less than 10 points, by margin', cta: 'Game Center', href: '#game-center',
        fig: (w) => {
            const sx = 36, dx = 42, alt = 62, h = alt * 4 + 40, x = scala(-10, 10, sx, w - dx);
            let o = `<rect x="${n1(x(0))}" y="22" width="${n1(x(10) - x(0))}" height="${h - 52}" class="ed-fascia"/>` + txt((x(-10) + x(0)) / 2, 13, 'Lost by', 'ed-t--sm', 'middle') + txt((x(0) + x(10)) / 2, 13, 'Won by', 'ed-t--sm', 'middle');
            [-10, -5, 0, 5, 10].forEach(v => { o += riga(x(v), 22, x(v), h - 30, v ? 'ed-grid' : 'ed-zero') + txt(x(v), h - 12, String(Math.abs(v)), 'ed-t--sm', 'middle'); });
            S.forEach((s, i) => {
                const y = 22 + alt * (i + 0.5);
                o += stemma(s.k, 13, y, 24) + txt(w, y + 5, `${s.w}–${s.l}`, 'ed-t--b ed-t--lg', 'end');
                sciame(s.g.map(g => ({ g, x: x(g.margin), r: 7 })), y).forEach(p => { o += punto(p.x, p.y, p.r, `ed-pop ${p.g.margin > 0 ? 'ed-pieno' : 'ed-vuoto'}`, `Week ${p.g.week} · ${p.g.margin > 0 ? 'beat' : 'lost to'} ${T[p.g.opp]?.name || ''} ${f1(p.g.pts)}–${f1(p.g.oppPts)}`, teamVars(s.k)); });
                if (corta && s.k === corta.k) o += txt(x(corta.margin), y + 23, `Week ${corta.week}, by ${corta.margin < 1 ? corta.margin.toFixed(2) : f1(corta.margin)}`, 'ed-t--sm2');
            });
            return svg(w, h, o, S.map(s => `${T[s.k].name} ${s.w}–${s.l}`).join(', '));
        },
    });
}

/** Le quattro squadre: ogni partita di sempre e' una stanghetta, su o giu'. */
function squadre(D) {
    const S = K.map(k => ({ k, g: allGames(D).filter(x => x.k === k).sort((a, b) => a.y - b.y || a.week - b.week), a: D.league.allTime[k] }));
    const pct = (s) => (s.a.w / ((s.a.w + s.a.l) || 1)) * 100, best = migliore(S, pct);
    return carta(D, {
        id: 'ed-squadre', span: 'wide', kick: 'Four contenders', head: `${S[0].g.length} games each, and nobody wins ${pct(best) < 60 ? 'even 60%' : `more than ${Math.ceil(pct(best))}%`} of them`,
        sub: 'Every game since 2019, in order. Up is a win, down is a loss', cta: 'All franchises', href: '#teams',
        fig: (w) => `<div class="ed-quattro">${S.map(s => {
            const larg = w > 760 ? (w - 40) / 2 - 4 : w, h = 62, p = larg / s.g.length;
            let o = '';
            s.g.forEach((g, i) => { const su = g.pts > g.oppPts; o += `<rect x="${n1(i * p)}" y="${su ? 4 : 33}" width="${n1(Math.max(1, p - 1))}" height="25" class="${su ? 'ed-su' : 'ed-giu'}" data-tip="${esc(`${g.y} · Week ${g.week} · ${su ? 'beat' : 'lost to'} ${T[g.opp]?.name || ''} ${f1(g.pts)}–${f1(g.oppPts)}`)}"/>`; });
            const t = s.a.sbWins.length;
            return `<div style="${teamVars(s.k)}"><a href="#team-${s.k}">${logo(s.k)}<b>${esc(T[s.k].name)}</b></a><p><b>${s.a.w}–${s.a.l}</b> ${f1(pct(s))}%<span>${t ? `${t} ${t === 1 ? 'title' : 'titles'}` : 'No titles yet'}</span></p>${svg(Math.floor(larg), h, o, `${T[s.k].name}, ${s.a.w} wins and ${s.a.l} losses`)}</div>`;
        }).join('')}</div>`,
    });
}

/** Chi viene scelto ogni anno dallo stesso allenatore. */
function fedeli(D) {
    const fp = D.league.franchisePlayers || {}, anni = D.league.seasons.map(s => +s.year);
    const tutti = K.flatMap(k => (fp[k] || []).map(p => ({ ...p, k }))), p0 = migliore(tutti, p => p.seasons.length);
    if (!p0) return null;
    const nflDi = (p) => { for (const s of [...D.league.seasons].reverse()) { const q = (s.draftPicks[p.k] || []).find(x => x.player === p.name); if (q?.nfl) return q.nfl; } return ''; };
    return carta(D, {
        id: 'lab-franchise', span: 'wide', kick: 'Faces of the franchise', head: `${T[p0.k].name} have drafted ${esc(p0.name)} ${p0.seasons.length} times in ${anni.length} years`,
        sub: `Players the same manager keeps going back for. Each dot is a draft, ${anni[0]} to ${anni.at(-1)}`, cta: 'Manager DNA', href: '#managerdna',
        fig: (w) => {
            const col = w > 900 ? 4 : w > 520 ? 2 : 1, larg = (w - (col - 1) * 32) / col;
            return `<div class="ed-fedeli" style="--col:${col}">${K.map(k => `<div style="${teamVars(k)}"><p>${logo(k)}<b>${esc(T[k].name)}</b></p>${(fp[k] || []).slice(0, 3).map(p => {
                const x = scala(0, anni.length - 1, 6, larg - 62), on = p.seasons.map(Number), ii = anni.map((a, i) => (on.includes(a) ? i : -1)).filter(i => i >= 0);
                return `<div class="ed-fedele">${foto({ ...p, nfl: nflDi({ ...p, k }) })}<span><b>${esc(p.name)}</b>${svg(Math.floor(larg - 54), 16, riga(x(ii[0]), 8, x(ii.at(-1)), 8, 'ed-tratto') + anni.map((a, i) => punto(x(i), 8, on.includes(a) ? 5 : 2, on.includes(a) ? 'ed-pieno' : 'ed-nulla', on.includes(a) ? `Drafted in ${a}` : `Not in ${a}`)).join(''), `Drafted in ${on.join(', ')}`)}</span></div>`;
            }).join('') || '<small>No repeat picks</small>'}</div>`).join('')}</div>`;
        },
    });
}

/** Il piazzamento anno per anno, e l'anello d'oro di chi ha vinto il titolo. */
function dinastia(D) {
    const S = D.league.seasons.filter(seasonStarted);
    if (S.length < 2) return null;
    const A = D.league.allTime, vinte = migliore(K, k => A[k].w / ((A[k].w + A[k].l) || 1)), titoli = migliore(K, k => A[k].sbWins.length), nt = A[titoli].sbWins.length;
    const head = vinte === titoli ? `${T[vinte].name} lead in wins and in titles` : `${T[vinte].name} win the most games. ${T[titoli].name} win the titles`;
    return carta(D, {
        id: 'lab-dynasty', span: 'wide', kick: 'The dynasty table', head, sub: 'Regular-season finish each year. A gold ring marks the champion', cta: 'History', href: '#history',
        fig: (w) => {
            const st = w < 560, h = 250, dx = st ? 78 : 250, x = scala(0, S.length - 1, 34, w - dx), y = scala(1, 4, 28, h - 48);
            let o = '';
            [1, 2, 3, 4].forEach(r => { o += riga(34, y(r), w - dx, y(r)) + txt(0, y(r) + 4, ord(r), 'ed-t--sm'); });
            S.forEach((s, i) => { o += txt(x(i), h - 10, st ? `’${String(s.year).slice(2)}` : String(s.year), s.complete ? 'ed-t--sm' : 'ed-t--b', 'middle'); });
            K.forEach(k => { o += `<path d="${S.map((s, i) => { const yy = y(s.perTeam[k].rank || 4), xx = x(i); if (!i) return `M${n1(xx)},${n1(yy)}`; const px = x(i - 1), py = y(S[i - 1].perTeam[k].rank || 4), m = (px + xx) / 2; return `C${n1(m)},${n1(py)} ${n1(m)},${n1(yy)} ${n1(xx)},${n1(yy)}`; }).join('')}" class="ed-linea" pathLength="1" style="${teamVars(k)}"/>`; });
            S.forEach((s, i) => K.forEach(k => { const t = s.sbWinnerKey === k, r = s.perTeam[k].rank || 4; o += (t ? punto(x(i), y(r), 11, 'ed-anello') : '') + punto(x(i), y(r), 6, 'ed-pt', `${T[k].name} · ${s.year} · ${ord(r)}, ${s.perTeam[k].w}–${s.perTeam[k].l}${t ? ' · champions' : s.sbLoserKey === k ? ' · lost the final' : ''}`, teamVars(k)); }));
            const ult = S.at(-1);
            K.forEach(k => { const yy = y(ult.perTeam[k].rank || 4), X = w - dx + 30, n = A[k].sbWins.length; o += stemma(k, X, yy, 28) + (st ? txt(X + 20, yy + 4, `${n}×`, 'ed-t--b') : txt(X + 24, yy - 2, T[k].name, 'ed-t--b') + txt(X + 24, yy + 14, `${A[k].w}–${A[k].l}, ${n ? `${parola(n)} ${n === 1 ? 'title' : 'titles'}` : 'no titles'}`, 'ed-t--sm')); });
            return svg(w, h, o, `${T[titoli].name} have ${nt} titles`);
        },
    });
}

/** Tutte le finali: il punteggio di chi ha vinto e di chi ha perso. */
function finali(D) {
    const F = D.league.seasons.filter(s => s.sbWinnerKey).map(s => {
        const g = (s.perTeam[s.sbWinnerKey].playoffGames || []).find(x => x.week === getSeasonConfig(s.year).superBowlWeek);
        return g && { y: s.year, a: s.sbWinnerKey, b: s.sbLoserKey, va: g.pts, vb: g.oppPts, d: g.pts - g.oppPts };
    }).filter(Boolean);
    if (!F.length) return null;
    const conta = K.map(k => ({ k, n: F.filter(f => f.a === k).length })).sort((a, b) => b.n - a.n), corta = migliore(F, f => -f.d);
    return carta(D, {
        id: 'ed-finali', span: 'wide', kick: 'Every champion', head: `${grande(parola(conta[0].n))} of ${parola(F.length)} titles belong to ${T[conta[0].k].name}`,
        sub: 'Points scored in each Super Bowl. The logo on top took the title', cta: 'The full history', href: '#history',
        fig: (w) => {
            const h = 320, st = w < 560, vv = F.flatMap(f => [f.va, f.vb]), lo = Math.floor((Math.min(...vv) - 8) / 20) * 20, hi = Math.ceil((Math.max(...vv) + 8) / 20) * 20, y = scala(hi, lo, 16, h - 34), larg = (w - 34) / F.length;
            let o = '';
            for (let v = lo; v <= hi; v += st ? 40 : 20) o += riga(34, y(v), w, y(v)) + txt(0, y(v) + 4, String(v), 'ed-t--sm');
            const d = st ? 26 : 40;
            F.forEach((f, i) => {
                const x = 34 + larg * (i + 0.5), vicini = Math.abs(y(f.va) - y(f.vb)) < d * 1.05, da = vicini ? larg * (st ? 0.24 : 0.17) : 0;
                o += (vicini ? '' : `<line x1="${n1(x)}" x2="${n1(x)}" y1="${n1(y(f.va) + d / 2)}" y2="${n1(y(f.vb) - d / 3)}" class="ed-gambo" style="${teamVars(f.a)}"/>`)
                    + stemma(f.a, x - da, y(f.va), d, `${f.y} · ${T[f.a].name} ${f1(f.va)}, ${T[f.b].name} ${f1(f.vb)}`) + `<g class="ed-perso">${stemma(f.b, x + da, y(f.vb), d * 0.66, `${f.y} · ${T[f.a].name} ${f1(f.va)}, ${T[f.b].name} ${f1(f.vb)}`)}</g>`
                    + txt(x, h - 9, st ? `’${String(f.y).slice(2)}` : String(f.y), 'ed-t--b', 'middle');
                if (!st) o += txt(x - da + (vicini ? 0 : d / 2 + 5), vicini ? y(f.va) - d / 2 - 8 : y(f.va) + 4, f1(f.va), 'ed-t--b', vicini ? 'middle' : 'start');
                if (f === corta && !st) o += txt(x, y(Math.min(f.va, f.vb)) + d / 2 + 18, `Closest final, by ${f1(f.d)}`, 'ed-t--sm2', i === F.length - 1 ? 'end' : i ? 'middle' : 'start');
            });
            return svg(w, h, o, F.map(f => `${f.y}: ${T[f.a].name} ${f1(f.va)}, ${T[f.b].name} ${f1(f.vb)}`).join('. '));
        },
    });
}

/** Una sfida della settimana: i due totali, poi ruolo contro ruolo. */
function partite(D) {
    const X = xrayData(D);
    return heroDuels(D).map((d, i) => {
        const pre = d.state === 'pre', fin = d.state === 'final', va = pre ? d.pa : d.sa, vb = pre ? d.pb : d.sb, p = duelProb(d), av = va >= vb ? d.a : d.b, fav = p >= 0.5 ? d.a : d.b, pf = Math.round(Math.max(p, 1 - p) * 100);
        const na = T[av].name, nb = T[av === d.a ? d.b : d.a].name, nf = T[fav].name, scarto = f1(Math.abs(va - vb));
        const head = fin ? `${na} beat ${nb} by ${scarto}` : pf > 99 ? `${nf} have this one all but won` : pf < 55 ? `${T[d.a].name} against ${T[d.b].name} is a coin flip` : pre || va === vb ? `${nf} are ${pf}% favorites over ${T[fav === d.a ? d.b : d.a].name}` : av === fav ? `${na} lead by ${scarto}, with a ${pf}% chance to win` : `${na} lead by ${scarto}, but ${nf} are the favorites`;
        const s = giochi(D, d.a).filter(g => g.opp === d.b), v = s.filter(g => g.won).length, st = D.league.allTime[d.a].vs[d.b] || { w: 0, l: 0 };
        const serie = v === s.length - v ? `The season series is even, ${v}–${v}` : `${T[v > s.length - v ? d.a : d.b].name} lead the season series ${Math.max(v, s.length - v)}–${Math.min(v, s.length - v)}`;
        const m = X.list.find(x => [x.a, x.b].includes(d.a) && [x.a, x.b].includes(d.b)), gira = m && m.a !== d.a;
        const righe = (m?.rows || []).map(r => ({ slot: r.slot, a: gira ? r.pb : r.pa, b: gira ? r.pa : r.pb }));
        const lato = (k, val, proj, x) => `<div class="${x}${val < Math.max(va, vb) ? ' is-giu' : ''}">${logo(k)}<b>${f1(val)}</b><small>${pre ? 'projected' : fin ? T[k].name : `projected ${f1(proj)}`}</small></div>`;
        return carta(D, {
            id: `ed-gc-${i}`, cls: 'ed-gc', kick: `Game Center · Week ${d.week}${d.state === 'live' ? '<span class="ed-live">Live</span>' : fin ? ', final' : ''}`, head,
            dopo: `<p class="ed-nota">${s.length ? serie : 'First meeting of the season'}. All-time, ${T[d.a].abbr} ${st.w}–${st.l} ${T[d.b].abbr}</p>`, cta: 'Open the matchup', href: '#game-center',
            fig: (w) => {
                const testa = `<div class="ed-punti">${lato(d.a, va, d.pa, 'a')}${lato(d.b, vb, d.pb, 'b')}</div>`;
                if (!righe.length) return testa;
                const alt = 30, h = righe.length * alt + 6, c = w / 2, nome = w < 400 ? 74 : 112, max = Math.max(20, ...righe.flatMap(r => [r.a, r.b]).filter(Boolean).flatMap(q => [q.pts, q.proj || 0])), len = c - 30 - nome - 38;
                let o = '';
                righe.forEach((r, j) => {
                    const y = 18 + j * alt;
                    o += txt(c, y + 4, r.slot.replace('RB/WR/TE', 'FLEX').replace('D/ST', 'DEF'), 'ed-t--sm', 'middle');
                    [[r.a, -1, d.a], [r.b, 1, d.b]].forEach(([q, dir, k]) => {
                        if (!q) return;
                        const fatto = q.state === 'post' || q.state === 'in' || fin || q.pts > 0, val = fatto ? q.pts : q.proj || 0, x0 = c + dir * 26, x1 = x0 + dir * Math.max(0, val / max) * len, altro = dir < 0 ? r.b : r.a, vince = fatto && val > (altro?.pts || 0);
                        const cg = q.pos === 'DEF' || q.pos === 'D/ST' ? String(q.name).replace(/ D\/ST$/, '').split(' ').pop() : lastName(q.name), maxC = w < 400 ? 10 : 15;
                        o += `<g style="${teamVars(k)}" data-tip="${esc(`${q.name} · ${f1(q.pts)} pts${q.proj != null ? ` · projected ${f1(q.proj)}` : ''}`)}"><rect x="${n1(dir < 0 ? 0 : c + 20)}" y="${y - 14}" width="${n1(c - 20)}" height="28" class="ed-col"/>`
                            + `<line x1="${n1(x0)}" x2="${n1(x1)}" y1="${y}" y2="${y}" class="ed-gambo${fatto ? '' : ' is-proj'}"/>` + punto(x1, y, 4.5, fatto ? 'ed-pt' : 'ed-vuoto')
                            + txt(x1 + dir * 9, y + 4, f1(val), fatto ? 'ed-t--b' : 'ed-t--sm', dir < 0 ? 'end' : 'start') + txt(dir < 0 ? 0 : w, y + 4, cg.length > maxC ? `${cg.slice(0, maxC - 1)}…` : cg, vince ? 'ed-t--b' : '', dir < 0 ? 'start' : 'end') + '</g>';
                    });
                });
                return testa + svg(w, h, o, `${T[d.a].name} ${f1(va)}, ${T[d.b].name} ${f1(vb)}`) + (fin ? '' : '<p class="ed-chiave"><i></i>points <i class="v"></i>projection, still to play</p>');
            },
        });
    });
}

/** Un record caduto: come si e' alzato negli anni. */
async function notizia(D) {
    const reg = await registroLega().catch(() => null), N = reg ? notizieDi(reg) : [];
    if (!N.length) return null;
    const e = N[0], squadra = e.ambito === 'team', chi = squadra ? e.nuovo.team : e.nuovo.player, cresce = e.nuovo.value > e.vecchio.value;
    const nomeDi = (r) => (squadra ? r.team : lastName(r.player || ''));
    // la catena dei record: il primo "vecchio", poi ogni volta che e' caduto
    const cat = reg.eventi.filter(x => x.ambito === e.ambito && x.key === e.key && (x.season < e.season || (x.season === e.season && x.week <= e.week)));
    const passi = [{ v: cat[0].vecchio.value, chi: nomeDi(cat[0].vecchio), y: cat[0].vecchio.season ?? cat[0].season - 1, w: cat[0].vecchio.week || 1 }];
    cat.forEach(x => { const q = { v: x.nuovo.value, chi: nomeDi(x.nuovo), y: x.season, w: x.week }; if (passi.at(-1).chi === q.chi && passi.at(-1).y === q.y) passi[passi.length - 1] = q; else passi.push(q); });
    const t = titoloRecord(e), k = keyOf(e.nuovo.team);
    return carta(D, {
        id: 'hv2-breaking', span: 'wide', cls: 'ed-breaking', kick: `<span class="ed-live">Breaking</span>League record, Week ${e.week}`,
        head: `${esc(chi)} now ${squadra ? 'own' : 'owns'} the record for ${esc(t.charAt(0).toLowerCase() + t.slice(1))}`,
        sub: `How the record has ${cresce ? 'climbed' : 'fallen'} over the years`, cta: 'The record book', href: '#stats',
        dopo: N.length > 1 ? `<ul class="ed-altre">${N.slice(1, 5).map(x => `<li><b>${valoreRecord(x.nuovo)}</b><span>${esc(titoloRecord(x))}<small>${esc(x.ambito === 'team' ? x.nuovo.team : x.nuovo.player)}, was ${valoreRecord(x.vecchio)}</small></span></li>`).join('')}</ul>` : '',
        fig: (w) => {
            const st = w < 620, wl = st ? w : w - 260, h = 210, tempo = (q) => +q.y + q.w / 18, t0 = Math.floor(tempo(passi[0])), t1 = tempo(passi.at(-1)), vv = passi.map(q => q.v), a = Math.min(...vv), z = Math.max(...vv), m = (z - a) * 0.25 || 1;
            const x = scala(t0, t1, 4, wl - 60), y = scala(z + m * 0.6, a - m, 24, h - 34), pp = passi.map(q => [x(tempo(q)), y(q.v)]);
            let o = riga(0, h - 28, wl, h - 28, 'ed-zero');
            for (let an = Math.ceil(t0); an <= t1; an++) if (!st || (an - t0) % 2 === 0) o += txt(x(an), h - 9, String(an), 'ed-t--sm', an === t0 ? 'start' : 'middle');
            o += `<g style="${k ? teamVars(k) : ''}"><path d="${gradini(pp)}" class="ed-linea" pathLength="1"/>${pp.map((p, i) => punto(p[0], p[1], i === pp.length - 1 ? 7 : 4.5, 'ed-pt', `${passi[i].chi}, ${passi[i].y} · ${valoreRecord({ value: passi[i].v })}`)).join('')}</g>`;
            let ult = -1e9;
            pp.slice(0, -1).forEach((p, i) => { if (p[0] - ult < 92 && i) return; ult = p[0]; const sopra = cresce; o += txt(p[0] + (i ? 0 : 0), p[1] + (sopra ? 20 : -12), `${passi[i].chi} ${valoreRecord({ value: passi[i].v })}`, 'ed-t--sm2'); });
            return `<div class="ed-primato"><div class="ed-eroe">${squadra ? (k ? logo(k) : '') : foto({ ...e.nuovo, name: e.nuovo.player })}<span><b>${valoreRecord(e.nuovo)}</b><small>was ${valoreRecord(e.vecchio)}</small></span></div>${svg(wl, h, o, passi.map(q => `${q.y} ${q.chi} ${q.v}`).join(', '))}</div>`;
        },
    });
}

/** Draft: cento stagioni simulate, quante ne vince ognuno. */
function draft(D, vecchia) {
    const S = [...vecchia.querySelectorAll('a.mc-row')].map(r => ({ k: r.getAttribute('href').split('/').pop(), n: parseInt(testo(r.querySelector('.mc-row-value')), 10), voto: testo(r.querySelector('.dg-grade')) || testo(r).match(/[A-F][+-]?$/)?.[0] || '' })).filter(s => T[s.k]);
    if (S.length < 2 || S.some(s => !Number.isFinite(s.n))) return null;
    const a = migliore(S, s => s.n);
    return carta(D, {
        id: 'ed-draft', kick: 'How the draft went', head: `Play the season 100 times and ${T[a.k].name} win ${a.n}`, sub: 'Each dot is a simulated Super Bowl title. The letter is the draft grade', cta: 'Full draft grades', href: '#draftgrades',
        fig: (w) => {
            const sx = w < 400 ? 40 : 150, dx = 46, max = Math.max(...S.map(s => Math.ceil(s.n / 3))), p = Math.min(18, (w - sx - dx - 30) / max), alt = Math.max(56, p * 3 + 16), h = alt * S.length;
            let o = '';
            S.forEach((s, i) => {
                const y = alt * (i + 0.5);
                o += (i ? riga(0, alt * i, w, alt * i) : '') + stemma(s.k, 13, y, 26) + (w < 400 ? '' : txt(34, y + 4, T[s.k].name, 'ed-t--b'));
                for (let j = 0; j < s.n; j++) o += punto(sx + Math.floor(j / 3) * p + p / 2, y + (j % 3 - 1) * p, p / 2 - 1.4, 'ed-pieno ed-pop', `${T[s.k].name} · ${s.n} titles in 100 seasons`, `${teamVars(s.k)};--d:${j * 14}ms`);
                o += txt(sx + Math.ceil(s.n / 3) * p + 8, y + 4, String(s.n), '') + txt(w, y + 8, s.voto, 'ed-t--voto', 'end');
            });
            return svg(w, h, o, S.map(s => `${T[s.k].name} ${s.n} of 100, grade ${s.voto}`).join(', '));
        },
    });
}

/** La forza delle rose, tutte sulla stessa scala. */
function forza(D, vecchia) {
    const S = [...vecchia.querySelectorAll('a.mc-row')].map(r => ({ k: r.getAttribute('href').split('/').pop(), v: parseFloat(testo(r.querySelector('.mc-row-value'))) })).filter(s => T[s.k] && Number.isFinite(s.v)).sort((a, b) => b.v - a.v);
    if (S.length < 2) return null;
    const vicine = S[0].v - S[1].v < 5;
    return carta(D, {
        id: 'ed-forza', kick: 'Who’s stacked', head: vicine ? `${T[S[0].k].name} and ${T[S[1].k].name} have the rosters to beat` : `${T[S[0].k].name} have the roster to beat`, sub: 'Team Strength Index, on a scale from 0 to 100', cta: 'Team-by-team breakdown', href: '#draftgrades',
        fig: (w) => {
            const h = 270, lo = Math.max(0, Math.floor((S.at(-1).v - 6) / 10) * 10), hi = Math.min(100, Math.ceil((S[0].v + 6) / 10) * 10), y = scala(hi, lo, 12, h - 12), x = w < 400 ? 60 : w * 0.3;
            let o = `<line x1="${x}" x2="${x}" y1="12" y2="${h - 12}" class="ed-zero"/>`;
            for (let v = lo; v <= hi; v += 10) o += riga(34, y(v), w, y(v)) + txt(0, y(v) + 4, String(v), 'ed-t--sm');
            stacca(S.map(s => ({ ...s, y: y(s.v) })), 34, 20, h - 18).forEach((s, i) => { o += punto(x, s.y, 6, 'ed-pt', `${T[s.k].name} · ${f1(s.v)}`, teamVars(s.k)) + `<path d="M${n1(x + 9)},${n1(s.y)}L${n1(x + 30)},${n1(s.ly)}" class="ed-richiamo"/>` + stemma(s.k, x + 48, s.ly, 28) + txt(x + 70, s.ly + 5, T[s.k].name, 'ed-t--b ed-t--al') + txt(w - 2, s.ly + 5, f1(s.v), 'ed-t--b ed-t--al', 'end'); });
            return svg(w, h, o, S.map(s => `${T[s.k].name} ${f1(s.v)}`).join(', '));
        },
    });
}

/** L'All-Pro: tutti i giocatori di un ruolo, e chi ha staccato gli altri. */
function ideale(D) {
    const primi = (D.bundle?.allPro?.first || []).filter(s => s.player && ['QB', 'RB', 'WR', 'TE'].includes(s.slot));
    const per = ['QB', 'RB', 'WR', 'TE'].map(r => ({ r, sc: primi.filter(s => s.slot === r).map(s => s.player), tutti: Object.values(D.bundle?.players || {}).filter(p => p.pos === r && p.total > 0) })).filter(x => x.sc.length);
    if (!per.length) return null;
    const dist = per.map(x => { const v = x.tutti.map(p => p.total).sort((a, b) => b - a); return { p: migliore(x.sc, p => p.total), d: v[0] - (v[1] || 0) }; }), re = migliore(dist, q => q.d).p;
    return carta(D, {
        id: 'ed-ideale', kick: 'The ideal lineup', head: `Nobody ran away from the pack like ${esc(re.name)}`, sub: 'Season points of every rostered player. The All-Pros in color', cta: 'First and Second Team', href: '#allpro',
        fig: (w) => {
            const alt = 66, h = per.length * alt + 26, max = Math.ceil(Math.max(...per.flatMap(x => x.tutti.map(p => p.total))) / 100) * 100, x = scala(0, max, 34, w - 16);
            let o = '';
            for (let v = 0; v <= max; v += 100) o += riga(x(v), 4, x(v), h - 26) + txt(x(v), h - 8, v === max ? `${v}` : String(v), 'ed-t--sm', 'middle');
            per.forEach((q, i) => {
                const y = alt * i + 26, su = new Set(q.sc.map(p => p.name));
                o += txt(0, y + 4, q.r, 'ed-t--b');
                q.tutti.filter(p => !su.has(p.name)).forEach(p => { o += punto(x(p.total), y, 4, 'ed-sfondo', `${p.name} · ${f1(p.total)} pts`); });
                stacca(q.sc.map(p => ({ p, y: x(p.total) })), 84, 60, w - 34).forEach(s => { o += punto(s.y, y, 7, 'ed-pt', `${s.p.name} · ${f1(s.p.total)} pts`, s.p.teamKey ? teamVars(s.p.teamKey) : '') + txt(s.ly, y + 26, lastName(s.p.name), 'ed-t--b', 'middle'); });
            });
            return svg(w, h, o, primi.map(s => `${s.slot} ${s.player.name} ${f1(s.player.total)}`).join(', '));
        },
    });
}

/** L'ultimo entrato nella Hall of Fame: i suoi punti in ogni stagione. */
async function leggenda(D, vecchia) {
    const nome = testo(vecchia.querySelector('.mc-hof-name')), pos = testo(vecchia.querySelector('.mc-hof-role')), img = vecchia.querySelector('.mc-hof-feature img'), classe = testo(vecchia.querySelector('.mc-kicker')).match(/\d{4}/)?.[0];
    if (!nome) return null;
    const S = (await Promise.all(D.league.seasons.filter(seasonStarted).map(async s => ({ y: s.year, p: (await getHonorsBundle(s.year).catch(() => null))?.players?.[nome] })))).map(s => ({ y: s.y, v: s.p?.total || 0, k: s.p?.teamKey }));
    const top = migliore(S, s => s.v), tot = somma(S, s => s.v);
    if (!top?.v) return null;
    return carta(D, {
        id: 'ed-hof', kick: `Hall of Fame · Class of ${classe}`, head: `${esc(nome)} leaves with ${f0(tot)} points and a place in the Hall`, sub: 'Points in our league, season by season', cta: 'The Hall of Fame', href: '#halloffame',
        fig: (w) => {
            const h = 180, x = scala(0, S.length - 1, 22, w - 22), y = scala(top.v, 0, 30, h - 30), pp = S.map((s, i) => [x(i), y(s.v)]);
            return `<div class="ed-leg">${foto({ name: nome, nfl: img?.dataset.team || img?.dataset.t || '', pos }, 'ed-foto--xl')}</div>` + svg(w, h, riga(0, h - 28, w, h - 28, 'ed-zero') + `<path d="M${n1(pp[0][0])},${h - 28}${pp.map(p => `L${n1(p[0])},${n1(p[1])}`).join('')}L${n1(pp.at(-1)[0])},${h - 28}Z" class="ed-lava"/><path d="${via(pp)}" class="ed-linea ed-linea--oro" pathLength="1"/>`
                + S.map((s, i) => txt(x(i), h - 9, `’${String(s.y).slice(2)}`, 'ed-t--sm', 'middle') + punto(pp[i][0], pp[i][1], s.v ? 5 : 3, s.v ? 'ed-pt' : 'ed-nulla', `${s.y} · ${s.v ? `${f1(s.v)} pts${s.k ? ` · ${T[s.k].name}` : ''}` : 'not on a roster'}`, s.k ? teamVars(s.k) : '') + (s === top ? txt(x(i), pp[i][1] - 13, f1(s.v), 'ed-t--b', 'middle') : '')).join(''), S.map(s => `${s.y} ${f1(s.v)}`).join(', '));
        },
    });
}

/** I premi: facce e nomi, senza cornici. */
async function premi(D) {
    // il banco puo' guardare una stagione passata (`?year=`): i premi sono i suoi
    const anno = new URLSearchParams(location.search).get('year') || D.year, B = anno === D.year ? D.bundle : await getHonorsBundle(anno);
    const A = (B?.awards || []).filter(a => a.winner);
    if (!B?.revealed || !A.length) return null;
    const m = A.find(a => a.id === 'mvp') || A[0], coach = (a) => a.kind === 'coach';
    const el = carta(D, {
        id: 'ed-premi', span: 'wide', kick: 'The award winners', head: `${coach(m) ? T[m.winner.teamKey].name : esc(m.winner.name)} is the ${anno} ${m.abbr || m.name}`, cta: 'The full ceremony', href: '#honors',
        dopo: `<ul class="ed-premi">${A.map(a => `<li>${coach(a) ? logo(a.winner.teamKey) : foto(a.winner)}<small>${esc(a.name)}</small><b>${coach(a) ? T[a.winner.teamKey].name : esc(a.winner.name)}</b><span>${coach(a) ? '' : `${a.winner.pos} · ${f1(a.winner.total)} pts`}</span></li>`).join('')}</ul>`,
    });
    hydrateHeadshots(el, anno);
    return el;
}

/** Il primo giro: le figurine restano, la notizia e' dove sono finite. */
function primoGiro(D, vecchia) {
    const corpo = vecchia.querySelector('.draft-grid'), f = corpo?.querySelector('.draft-fig');
    if (!f) return null;
    return carta(D, { id: 'ed-giro', span: 'wide', kick: 'The first round', head: `${esc(f.dataset.playerName)} went first, to ${testo(f.querySelector('.draft-fig-team'))}`, sub: 'The four opening picks', cta: 'Full draft recap', href: '#draft', nodo: corpo });
}

// ─── Montaggio ───────────────────────────────────────────────────

/** Il testo del punto sotto il mouse (o il dito), uno solo per tutta la home. */
function suggerimenti(mosaico) {
    const t = document.createElement('div');
    t.className = 'ed-tip'; t.setAttribute('role', 'status');
    document.body.append(t);
    const via = () => t.classList.remove('is-on');
    const su = (e) => {
        const el = e.target.closest?.('[data-tip]');
        if (!el || !el.closest('.ed-card')) { via(); return; }
        t.textContent = el.dataset.tip;
        const r = el.getBoundingClientRect(), alto = r.height > 60, m = t.offsetWidth / 2 + 8;
        t.style.left = `${Math.min(innerWidth - m, Math.max(m, r.left + r.width / 2))}px`;
        t.style.top = `${(alto ? Math.max(r.top, e.clientY - 26) : r.top) - 8}px`;
        t.classList.add('is-on');
    };
    mosaico.addEventListener('pointermove', su);
    mosaico.addEventListener('pointerdown', su);
    mosaico.addEventListener('pointerleave', via);
    addEventListener('scroll', via, { passive: true });
}

export async function cardEdition() {
    const mosaico = document.querySelector('.mosaic');
    if (!mosaico) return;
    const D = await loadAll().catch(e => { document.documentElement.classList.add('ed-pronta'); throw e; });
    const titolo = (el) => testo(el.querySelector('.mc-title'));
    const perTitolo = [
        [/^The playoff race$/i, () => corsa(D, false)], [/^How it ended$/i, () => corsa(D, true)],
        [/^The league by the numbers$/i, (el) => numeri(D, el.querySelector('.mc-seg-btn.is-active')?.dataset.nums || 'season')],
        [/^Four contenders$/i, () => squadre(D)], [/^Every champion$/i, () => finali(D)],
        [/^How the draft went$/i, (el) => draft(D, el)], [/^Who's stacked$/i, (el) => forza(D, el)], [/^The first round$/i, (el) => primoGiro(D, el)],
        [/^The ideal lineup$/i, () => ideale(D)], [/^The latest inductee$/i, (el) => leggenda(D, el)],
        [/^(The award winners|This season's award winners)$/i, () => premi(D)],
    ];
    const perId = {
        'hv2-breaking': () => notizia(D), 'hv2-top': () => giornata(D), 'hv2-mvp': (el) => mvp(D, el), 'hv2-facts': (el) => primati(D, el), 'hv2-rival': () => rivali(D),
        'lab-form': () => forma(D), 'lab-heat': () => stagione(D), 'lab-pos': () => ruoli(D), 'lab-close': () => puntoAPunto(D), 'lab-franchise': () => fedeli(D), 'lab-dynasty': () => dinastia(D), 'hv2-waivers': () => mercato(D),
    };
    const gc = partite(D);
    const rifai = async (el) => {
        if (el.matches('.ed-card, .mc-hero, .sk-card')) return;
        const g = /^hv2-gc-(\d)$/.exec(el.id);
        try {
            const f = g ? () => gc[+g[1]] : perId[el.id] || perTitolo.find(([re]) => re.test(titolo(el)))?.[1], nuova = await f?.(el);
            if (!nuova) { el.classList.add('ed-resta'); return; }
            // se una mezza card era stata allargata per non restare sola, resta larga
            if (el.classList.contains('mc-wide')) nuova.classList.replace('mc-half', 'mc-wide');
            el.replaceWith(nuova);
            revealOnScroll(nuova.parentElement, { selector: `#${nuova.id}`, onReveal: (x) => x.classList.add('ed-in') });
        } catch (e) { console.error('[edition]', el.id || titolo(el), e); el.classList.add('ed-resta'); }
    };
    await Promise.all([...mosaico.children].map(rifai));
    document.documentElement.classList.add('ed-pronta');
    // il mercato arriva dopo le altre
    new MutationObserver(mm => mm.forEach(m => m.addedNodes.forEach(n => { if (n.id === 'hv2-waivers' && !n.matches('.ed-card')) D.waiversP.then(() => rifai(n)); }))).observe(mosaico, { childList: true });
    suggerimenti(mosaico);
}
