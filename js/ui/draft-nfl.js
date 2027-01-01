/**
 * Il draft NFL disegnato: ogni scelta e' la maglia che il commissioner mette in mano al giocatore, nei colori della
 * squadra e col numero della scelta. Dati in data/draft-nfl.js, montaggio in sections/nfl-draft.js, CSS `.df-*`.
 */
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { esc } from '../data/player-search-core.js?v=635';
import { nick, logoNfl } from './hub-nfl.js?v=6';
import { logo } from './college.js?v=1';

const luce = (h) => { const n = parseInt(h.slice(1), 16); return .299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255); };
const SUFFISSI = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
export const cognome = (nome) => { const v = String(nome).split(' ').filter(x => !SUFFISSI.test(x)); return v.length > 1 ? v.slice(1).join(' ') : v[0] || ''; };

/** La maglia vista da dietro. Senza nome resta il posto vuoto: la scelta non e' ancora fatta. */
export function maglia(team, n, nome = '') {
    const t = NFL_TEAMS[team] || { color: '#3a3f47', color2: '#9aa0a8' }, chiara = luce(t.color) > 165;
    const bordo = Math.abs(luce(t.color2) - luce(t.color)) < 40 ? (chiara ? '#1b1b1b' : '#e9e6df') : t.color2, c = cognome(nome).toUpperCase(), corpo = Math.min(15, 104 / Math.max(5, c.length) * 1.32);
    return `<svg class="df-maglia" viewBox="0 0 160 170" aria-hidden="true"><path d="M52 10Q80 26 108 10L134 20Q150 42 156 76L126 86L122 66V162H38V66L34 86L4 76Q10 42 26 20Z" fill="${t.color}" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>
        <path d="M52 10Q80 26 108 10" fill="none" stroke="${bordo}" stroke-width="5"/><path d="M6.500 66.500L35 76M153.500 66.500L125 76" fill="none" stroke="${bordo}" stroke-width="6"/>
        <g fill="${chiara ? '#14120e' : '#fff'}" text-anchor="middle">${c ? `<text x="80" y="53" style="font-size:${corpo.toFixed(1)}px" class="df-nome">${esc(c)}</text>` : ''}<text x="80" y="${c ? 128 : 116}" class="df-num" stroke="${bordo}" stroke-width="${luce(bordo) > 200 && !chiara ? 0 : 2.5}" paint-order="stroke">${n}</text></g></svg>`;
}

/** Il primo giro come sarebbe oggi. */
export const ordineHTML = (righe) => `<ol class="df-rack">${righe.map((r, i) => `<li><a href="#nfl-team/${r.di}">${maglia(r.di, i + 1)}<strong>${esc(nick(r.di))}</strong><small>${r.da ? `from the ${esc(nick(r.da))}, <span>${esc(r.rec)}</span>` : esc(r.rec)}</small></a></li>`).join('')}</ol>`;

/** Chi sceglie piu' di una volta, e chi resta a guardare. */
export function fraseOrdine(righe) {
    const per = new Map(); righe.forEach((r, i) => per.set(r.di, [...(per.get(r.di) || []), i + 1]));
    const [chi, quali] = [...per].sort((a, b) => b[1].length - a[1].length)[0];
    const primo = `The ${nick(righe[0].di)} would pick first.`;
    return quali.length < 2 ? primo : `${primo} The ${nick(chi)} own ${quali.length} first-round picks.`;
}
export const senzaPrima = (righe) => Object.keys(NFL_TEAMS).filter(t => !righe.some(r => r.di === t)).map(nick);

/** Le scelte fatte (o da fare, nel draft in corso) di un giro, in maglia. */
export const magliaHTML = (p) => `<li${p.nome ? '' : ' class="is-vuota"'}>${maglia(p.team, p.n, p.nome)}<strong>${esc(p.nome || nick(p.team))}</strong><small>${p.nome ? `${esc(p.pos)}, ${esc(p.college)}` : 'On the way'}</small>${stelle(p)}</li>`;
const stelle = (p) => (p.hof ? '<em class="df-hof">Hall of Fame</em>' : p.ap ? `<em>${p.ap === 1 ? 'All-Pro' : `${p.ap}× All-Pro`}</em>` : p.pb ? `<em>${p.pb === 1 ? 'Pro Bowl' : `${p.pb}× Pro Bowl`}</em>` : '');

/** I giri dal secondo in poi: una riga a scelta. */
export const righeHTML = (v) => `<ol class="df-righe">${v.map(p => `<li><i>${p.n}</i>${logoNfl(p.team)}<span><strong>${esc(p.nome || 'On the way')}</strong><small>${esc([p.pos, p.college].filter(Boolean).join(', '))}</small></span>${stelle(p)}</li>`).join('')}</ol>`;

const foto = (p) => (p.cid ? `<img class="df-foto" src="https://a.espncdn.com/combiner/i?img=/i/headshots/college-football/players/full/${p.cid}.png&w=160&h=116" alt="" loading="lazy" onerror="this.onerror=null;this.src='images/fallback-player.svg'">` : '<img class="df-foto" src="images/fallback-player.svg" alt="">');
export const statTesto = (p) => (p.stat ? `${p.stat.voci.map(([v, e]) => `${v} ${+v === 1 ? e.replace(/^(sack|tackle)s$/, '$1').replace('passes', 'pass').replace('catches', 'catch') : e}`).join(', ')}` : '');

/** Un prospetto: posto in graduatoria, volto, scuola, stagione; aperto, il giudizio di ESPN. */
export const prospettoHTML = (p, extra = '') => `<li><details class="df-prosp"><summary><i>${p.rank}</i>${foto(p)}<span><strong>${esc(p.nome)}</strong><small>${p.team ? `${logo(p.team.id)}${esc(p.team.nome)}` : ''}</small></span><b>${esc(p.pos)}${p.posRank ? `<small>No. ${p.posRank}</small>` : ''}</b><em>${esc(statTesto(p)) || '&nbsp;'}</em></summary>
    <div>${extra}${p.nota ? `<p>${esc(p.nota)}</p>` : '<p>No scouting report yet.</p>'}<small>${esc([p.alt, p.peso ? `${Math.round(p.peso)} lbs` : '', p.stat ? `${p.stat.anno} season stats` : ''].filter(Boolean).join(' · '))}</small></div></details></li>`;
