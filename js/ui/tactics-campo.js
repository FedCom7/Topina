/**
 * Tactics (#nfl-tactics): la testata sul prato, i due schemi col gesso (dove
 * passano le corse, dove vanno i lanci), il profilo sulla scala delle 32 e le
 * frasi che aprono i capitoli. Solo HTML: conti e tabelle stanno in
 * sections/nfl-tactics.js. CSS `.tx-*` in main.css.
 */
import { testa, nick, vesti, marchio } from './hub-nfl.js?v=3';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';
import { esc } from '../data/player-search-core.js?v=634';

const POCHE = 30; // sotto le trenta giocate un valore resta spento
const q = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const segno = (x) => `${x > 0 ? '+' : ''}${x.toFixed(2)}`;
export const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const somma = (v) => Object.values(v || {}).reduce((s, a) => s + a[0], 0);

/* ─── La testata ───────────────────────────────────────────────────────── */

/** Uno schema a tre ricevitori, disegnato col gesso dietro al nome. */
const SCHEMA = `<svg class="tx-schema" viewBox="0 0 520 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <g>${[212, 236, 260, 284, 308].map(x => `<circle cx="${x}" cy="214" r="9"/>`).join('')}<circle cx="260" cy="254" r="9"/><circle cx="90" cy="214" r="9"/><circle cx="352" cy="224" r="9"/><circle cx="450" cy="214" r="9"/></g>
    <path d="M90 200V92l74-44M156 40l10 7-5 11"/><path d="M352 210v-60h88M430 142l11 8-11 8"/><path d="M450 200V52M441 62l9-11 9 11"/><path d="M272 262q50 16 88-8" stroke-dasharray="3 10"/>
    ${[[170, 150], [286, 126], [392, 96]].map(([x, y]) => `<path d="M${x - 8} ${y - 8}l16 16m0-16l-16 16"/>`).join('')}</g></svg>`;

export const testataHTML = (team, anno) => {
    const parole = (getTeamIdentity(team)?.name || team).split(' '), nome = parole.pop();
    return `<header class="tx-hero" style="${vesti(team)}">${SCHEMA}
        <div class="tx-hero-in">
            <div class="tx-meta">${marchio(team)}</div>
            <div class="tx-chi"><p>Tactics, ${anno}</p><h1><small>${esc(parole.join(' '))}</small>${esc(nome)}</h1></div>
        </div>
    </header>`;
};

/** La frase in testa all'analisi: quanto passa e quanto rende (o quanto concede). */
export function fraseLato(d, lato) {
    const M = d.side[lato].metrics, [pr] = M.passRate || [], [e, re] = M.epa || [];
    if (pr == null || e == null) return lato === 'off' ? 'What they do with the ball.' : 'What they show, and what they allow.';
    return lato === 'off' ? `The ${nick(d.team)} throw on ${q(pr)} of their plays and rank ${ord(re)} in points added per play.`
        : `Opponents throw on ${q(pr)} of their plays, and the defense ranks ${ord(33 - re)} in points allowed per play.`;
}

/* ─── I due schemi ─────────────────────────────────────────────────────── */

/** Quanto un valore sta sopra o sotto la lega, letto dal lato giusto. */
function voce(vals, lega, k, lato) {
    const a = vals?.[k], tot = somma(vals), b = lega?.[k];
    if (!a?.[0]) return null;
    const epa = a[1] / a[0], diff = b?.[0] ? (epa - b[1] / b[0]) * (lato === 'def' ? -1 : 1) : 0;
    return { n: a[0], share: a[0] / tot, epa, tono: a[0] < POCHE ? 'poco' : diff > .03 ? 'su' : diff < -.03 ? 'giu' : 'pari' };
}
const linea = Array.from({ length: 5 }, (_, i) => `<circle class="tx-ol" cx="${220 + i * 40}" cy="214" r="13"/>`).join('');
const freccia = (d, v, px, titolo) => `<path class="tx-fr tx-fr--${v.tono}" d="${d}" stroke-width="${px.toFixed(1)}" marker-end="url(#tx-p-${v.tono})"><title>${esc(titolo)}</title></path>`;
const PUNTE = `<defs>${['su', 'giu', 'pari', 'poco'].map(t => `<marker id="tx-p-${t}" viewBox="0 0 10 10" refX="4" refY="5" markerUnits="userSpaceOnUse" markerWidth="26" markerHeight="26" orient="auto"><path class="tx-pu tx-fr--${t}" d="M0 0L10 5L0 10z"/></marker>`).join('')}</defs>`;
const righe = [54, 94, 134, 174].map(y => `<line class="tx-riga" x1="0" x2="600" y1="${y}" y2="${y}"/>`).join('');
const etich = (x, y, v, nome, corto = nome) => `<text class="tx-et" x="${x}" y="${y}"><tspan>${q(v.share)}</tspan><tspan class="tx-et-nome" x="${x}" dy="15"><tspan class="tx-lungo">${nome}</tspan><tspan class="tx-corto">${corto}</tspan></tspan><tspan class="tx-et-epa tx-fr--${v.tono}" x="${x}" dy="15">${segno(v.epa)}</tspan></text>`;

const VARCHI = [['Left end', 78, 'left end'], ['Left tackle', 160, 'left tackle'], ['Left guard', 234, 'left guard'], ['Middle', 300, 'middle'], ['Right guard', 366, 'right guard'], ['Right tackle', 440, 'right tackle'], ['Right end', 522, 'right end']];
const DOVE = { 'Left end': 'around the left end', 'Left tackle': 'off left tackle', 'Left guard': 'behind the left guard', Middle: 'up the middle', 'Right guard': 'behind the right guard', 'Right tackle': 'off right tackle', 'Right end': 'around the right end' };

function corseSVG(v) {
    const max = Math.max(...v.map(x => x.r?.share || 0));
    // Il varco a terra, fra un uomo di linea e l'altro: da li' la freccia si apre verso l'etichetta.
    const terra = { 'Left end': 184, 'Left tackle': 198, 'Left guard': 240, Middle: 300, 'Right guard': 360, 'Right tackle': 402, 'Right end': 416 };
    return `<svg viewBox="0 0 600 300" role="img" aria-label="Runs by gap">${PUNTE}${righe}<line class="tx-los" x1="0" x2="600" y1="194" y2="194"/>${v.map(({ k, x, nome, r }) => r
        ? `${freccia(`M300 268Q${terra[k]} 250 ${terra[k] + (k === 'Left end' ? -30 : k === 'Right end' ? 30 : 0)} 196T${x} 88`, r, 3 + 15 * r.share / max, `${k}: ${r.n} runs, ${q(r.share, 1)}, EPA per play ${segno(r.epa)}`)}${etich(x, 26, r, nome, nome === 'middle' ? 'mid' : nome.split(' ').map(p => p[0].toUpperCase()).join(''))}` : '').join('')}${linea}<circle class="tx-ol tx-ol--palla" cx="300" cy="272" r="13"/></svg>`;
}

const FASCE = [['20+', 6, 50, '20+ yards'], ['10–19', 56, 50, '10–19'], ['0–9', 106, 50, '0–9'], ['Behind the line', 156, 38, 'Behind the line']];
function lanciSVG(dir, prof) {
    const mx = Math.max(...dir.map(x => x.r?.share || 0)), mp = Math.max(...prof.map(x => x?.share || 0));
    const vie = { Left: 'M290 262Q220 200 210 70', Middle: 'M300 260V70', Right: 'M310 262Q380 200 390 70' }, X = { Left: 210, Middle: 300, Right: 390 };
    return `<svg viewBox="0 0 600 300" role="img" aria-label="Passes by direction and depth">${PUNTE}${FASCE.map(([k, y, h, nome], i) => { const r = prof[i]; return r ? `<g><rect class="tx-fascia" x="0" y="${y}" width="600" height="${h}" style="opacity:${(.06 + .34 * r.share / mp).toFixed(2)}"><title>${esc(`${k}: ${r.n} passes, ${q(r.share, 1)}, EPA per play ${segno(r.epa)}`)}</title></rect><text class="tx-prof" x="14" y="${y + h / 2 + 5}">${nome}</text><text class="tx-prof tx-prof--n" x="586" y="${y + h / 2 + 5}">${q(r.share)}<tspan class="tx-fr--${r.tono}" dx="8">${segno(r.epa)}</tspan></text></g>` : ''; }).join('')}
        <line class="tx-los" x1="0" x2="600" y1="194" y2="194"/>${dir.map(({ k, r }) => r ? `${freccia(vie[k], r, 4 + 14 * r.share / mx, `${k}: ${r.n} passes, ${q(r.share, 1)}, EPA per play ${segno(r.epa)}`)}${etich(X[k], 24, r, k.toLowerCase())}` : '').join('')}${linea}<circle class="tx-ol tx-ol--palla" cx="300" cy="272" r="13"/></svg>`;
}

/** Corse per varco e lanci per direzione e profondita': spessore = uso, colore = resa contro la lega. */
export function schemiHTML(d, L, lato) {
    const D = d.side[lato].dims, lg = L.dims, chi = lato === 'off';
    const v = VARCHI.map(([k, x, nome]) => ({ k, x, nome, r: voce(D.runGap, lg.runGap, k, lato) }));
    const dir = ['Left', 'Middle', 'Right'].map(k => ({ k, r: voce(D.passDir, lg.passDir, k, lato) }));
    const prof = FASCE.map(([k]) => voce(D.airYards, lg.airYards, k, lato));
    const cima = (r) => r.filter(x => x.r && x.r.tono !== 'poco').sort((a, b) => b.r.share - a.r.share)[0];
    const c = cima(v), p = cima(dir);
    if (!c && !p) return '';
    const lontano = prof[0], quadro = (titolo, sotto, svg) => `<figure class="tx-campo"><figcaption><h3>${esc(titolo)}</h3><p>${esc(sotto)}</p></figcaption>${svg}</figure>`;
    return `<div class="tx-campi">
        ${c ? quadro(`${chi ? 'Most runs go' : 'Opponents mostly run'} ${DOVE[c.k]}.`, `${somma(D.runGap)} runs by gap, with the points added per play`, corseSVG(v)) : ''}
        ${p ? quadro(`${p.k === 'Middle' ? 'Most passes go over the middle' : `Most passes go to the ${p.k.toLowerCase()}`}${lontano ? `, ${q(lontano.share)} fly 20 yards or more` : ''}.`, `${somma(D.passDir)} passes by direction and air yards`, lanciSVG(dir, prof)) : ''}
    </div>
    <p class="tx-chiave"><span>Thicker line: used more</span><span class="su">Better than the league</span><span class="giu">Worse</span><span class="poco">Under ${POCHE} plays</span></p>`;
}

/* ─── Il profilo: ogni numero al suo posto fra le 32 ───────────────────── */

const CAPI = [
    ['What the plays are worth', ['epa', 'success', 'explosive', 'stuffed', 'turnoverRate', 'drivePoints', 'driveTdRate', 'driveScoreRate', 'redZoneTd', 'fourthConv']],
    ['Play calling and pace', ['passRate', 'proe', 'xpass', 'neutralPassRate', 'secPerPlay', 'fourthGoRate', 'drivePlays', 'driveTop']],
    ['Through the air', ['adot', 'cpoe', 'yac', 'yacOE', 'timeToThrow', 'ngsAirYards', 'sackRate', 'hitRate', 'pressureRate']],
    ['Field position and flags', ['driveStart', 'penaltiesPg', 'penaltyYdsPg']],
];
/** `voci`: {key, label, val, lega, rank, buono}: `buono` false = scelta di gioco, senza un verso. */
export function profiloHTML(voci) {
    const riga = (m) => {
        const tono = !m.buono ? '' : m.rank <= 8 ? 'su' : m.rank >= 25 ? 'giu' : '';
        return `<li><span>${esc(m.label)}</span><b>${m.val}</b><i class="tx-scala" ${m.rank ? `style="--p:${((32 - m.rank) / 31 * 100).toFixed(1)}%"` : ''}>${m.rank ? `<u class="${tono}"></u>` : ''}</i><em class="${tono}">${m.rank ? ord(m.rank) : ''}</em><small>League ${m.lega}</small></li>`;
    };
    const noti = new Set(CAPI.flatMap(c => c[1]));
    const gruppi = [...CAPI, ['More', voci.filter(m => !noti.has(m.key)).map(m => m.key)]];
    return `<div class="tx-profilo">${gruppi.map(([t, chiavi]) => { const v = chiavi.map(k => voci.find(m => m.key === k)).filter(Boolean); return v.length ? `<div><h3 class="sn-sotto">${t}</h3><ul>${v.map(riga).join('')}</ul></div>` : ''; }).join('')}</div>`;
}
export function fraseProfilo(voci) {
    const v = voci.filter(m => m.buono && m.rank).sort((a, b) => a.rank - b.rank), su = v[0], giu = v[v.length - 1];
    const n = (m) => m.label.replace(/\s*\(.*?\)/g, '').replace(/^([A-Z])(?=[a-z])/, c => c.toLowerCase());
    return su && giu && su !== giu ? `Best at ${n(su)} (${ord(su.rank)}), worst at ${n(giu)} (${ord(giu.rank)}).` : 'Where they rank among the 32.';
}

/* ─── La frase di un capitolo: cio' che piu' si stacca dalla lega ──────── */

const solo = (mappa) => (v) => mappa[v];
const NOMI = {
    playType: solo({ Pass: 'Passes', Run: 'Runs' }), shotgun: solo({ Shotgun: 'Shotgun', 'Under center / pistol': 'Under center or pistol' }), noHuddle: solo({ 'No huddle': 'No huddle' }),
    formation: (v) => `${v.charAt(0)}${v.slice(1).toLowerCase().replace('_', '-')} formation`, personnel: (v) => `${v} personnel`,
    motion: solo({ Motion: 'Pre-snap motion' }), playAction: solo({ 'Play action': 'Play action' }), rpo: solo({ RPO: 'Run-pass options' }), screen: solo({ Screen: 'Screens' }), qbLocation: solo({ 'Under center': 'Quarterback under center', Shotgun: 'Quarterback in the shotgun', Pistol: 'Quarterback in the pistol' }),
    outOfPocket: solo({ 'Out of pocket': 'Quarterback out of the pocket' }), readThrown: solo({ '1st read': 'Throws to the first read', Checkdown: 'Checkdowns' }), contested: solo({ Contested: 'Contested targets' }), passDepth: solo({ 'Deep (15+ air yards)': 'Deep throws' }), passDir: solo({ Left: 'Throws to the left', Middle: 'Throws over the middle', Right: 'Throws to the right' }), scramble: solo({ Scramble: 'Scrambles' }), pressure: solo({ Pressure: 'Pressure on the quarterback', Pressured: 'Pressure on the quarterback' }),
    runGap: (v) => `Runs ${DOVE[v] || v.toLowerCase()}`, sneak: solo({ 'QB sneak': 'Quarterback sneaks' }),
    ftnBox: (v) => `${v} defenders in the box`, box: (v) => `${v} defenders in the box`, blitzers: solo({ 'No blitz': 'No blitz' }), ftnRushers: (v) => `${v} pass rushers`, rushers: (v) => `${v} pass rushers`, manZone: (v) => `${v} coverage`, coverage: (v) => (/^COVER_\d$/.test(v) ? v.replace('COVER_', 'Cover ') : null),
    score: (v) => v.replace('9+', 'nine or more'), zone: solo({ 'Inside the 10': 'Snaps inside the 10', 'Opponent half': 'Snaps in the opponent half' }), thirdDown: (v) => v,
};
export function fraseGruppo(dims, d, L, lato) {
    let top = null;
    for (const dim of dims) {
        const vals = d.side[lato].dims[dim.key], lv = L.dims[dim.key], tot = somma(vals), totL = somma(lv);
        if (!NOMI[dim.key] || !tot || !totL) continue;
        for (const [v, a] of Object.entries(vals)) {
            const nome = NOMI[dim.key](v), s = a[0] / tot, sl = (lv[v]?.[0] || 0) / totL;
            if (!nome || a[0] < POCHE) continue;
            if (!top || Math.abs(s - sl) > Math.abs(top.s - top.sl)) top = { nome, s, sl };
        }
    }
    if (!top) return 'What the numbers say, value by value.';
    return Math.abs(top.s - top.sl) < .015 ? `${top.nome}: ${q(top.s)} of the time, right at the league average.` : `${top.nome}: ${q(top.s)} of the time, against ${q(top.sl)} for the league.`;
}

/* ─── I drive ──────────────────────────────────────────────────────────── */

const FINE = { Touchdown: '#1f8f4a', 'Field goal': '#8fbf4d', Punt: '#6b7280', Turnover: '#b0303a', 'Turnover on downs': '#d9733a', 'Missed field goal': '#c79a2b', 'End of half': '#474d57', 'Opp touchdown': '#6d1a22', Safety: '#6d1a22' };
/** I drive in fila, uno spazio per esito: prima i punti, in fondo i regali. */
export function driveHTML(res) {
    const tot = Object.values(res || {}).reduce((s, x) => s + x, 0), ordine = Object.keys(FINE);
    if (!tot) return '';
    return `<div class="tx-drive">${Object.entries(res).sort((a, b) => (ordine.indexOf(a[0]) + 99) % 99 - (ordine.indexOf(b[0]) + 99) % 99).map(([k, n]) => `<span style="flex-grow:${n};background:${FINE[k] || '#474d57'}" title="${esc(k)}: ${n} drives, ${q(n / tot, 1)}">${n / tot >= .075 ? `<b>${q(n / tot)}</b><small>${esc(k)}</small>` : ''}</span>`).join('')}</div>`;
}
export function fraseDrive(res, lato) {
    const tot = Object.values(res || {}).reduce((s, x) => s + x, 0), k = (n) => q((res[n] || 0) / tot);
    return tot ? `${k('Touchdown')} of ${lato === 'off' ? 'drives' : 'opponent drives'} end in a touchdown, ${k('Punt')} in a punt.` : 'How the drives ended.';
}
export { testa };
