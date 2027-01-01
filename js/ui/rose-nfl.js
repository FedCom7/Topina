/**
 * I titolari delle 32 squadre schierati: una card a squadra, un pallino a giocatore nel colore della squadra, col
 * numero dentro e il cognome sotto. Se il titolare e' fuori il pallino e' di chi prende il suo posto, e il nome
 * barrato sotto e' il suo. Dati in data/nfl/starters.json, montaggio in sections/nfl-rosters.js, CSS `.rn-*`.
 */
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { esc } from '../data/player-search-core.js?v=635';
import { nick, logoNfl } from './hub-nfl.js?v=6';

/* Lo schieramento: posto → [x, y] in percentuale del campo, piu' [x, y] sul telefono dove serve piu' largo. L'attacco
   guarda in su; la difesa gli sta di fronte e guarda in giu', quindi la sua sinistra e' a destra. */
const LINEA = { LT: [24, 11, 12, 4], LG: [37, 8, 31, 4], C: [50, 5, 50, 4], RG: [63, 8, 69, 4], RT: [76, 11, 88, 4] };
const DIETRO = { LCB: [91, 37], RCB: [9, 37], NB: [13, 5], FS: [38, 3], SS: [64, 3] };
const CAMPO = {
    offense: () => ({ ...LINEA, WR1: [8, 5, 10, 37], WR3: [19, 38, 30, 37], QB: [50, 38, 50, 37], TE: [87, 35, 70, 37], WR2: [93, 3, 90, 37], RB: [50, 71, 50, 70] }),
    defense: (posti) => (posti.NT
        ? { ...DIETRO, RILB: [38, 37], LILB: [62, 37], WLB: [12, 67], RDE: [31, 70], NT: [50, 70], LDE: [69, 70], SLB: [88, 67] }
        : { ...DIETRO, WLB: [30, 37], MLB: [50, 37], SLB: [70, 37], RDE: [20, 70], RDT: [40, 70], LDT: [60, 70], LDE: [80, 70] }),
    special: () => ({ LS: [50, 4], PK: [25, 30], P: [75, 30], KR: [25, 66], PR: [75, 66] }),
};
/** Vista "un ruolo": etichetta → posti. */
export const RUOLI = { QB: ['QB'], RB: ['RB'], WR: ['WR1', 'WR2', 'WR3'], TE: ['TE'], OL: ['LT', 'LG', 'C', 'RG', 'RT'], DL: ['LDE', 'LDT', 'NT', 'RDT', 'RDE'], LB: ['WLB', 'LILB', 'MLB', 'RILB', 'SLB'], CB: ['LCB', 'RCB', 'NB'], S: ['SS', 'FS'], K: ['PK'] };
export const NOMI_POSTI = { QB: 'Quarterback', RB: 'Running back', WR1: 'Wide receiver', WR2: 'Wide receiver', WR3: 'Wide receiver', TE: 'Tight end', LT: 'Left tackle', LG: 'Left guard', C: 'Center', RG: 'Right guard', RT: 'Right tackle', LDE: 'Left end', RDE: 'Right end', LDT: 'Left tackle', RDT: 'Right tackle', NT: 'Nose tackle', WLB: 'Weak-side linebacker', SLB: 'Strong-side linebacker', MLB: 'Middle linebacker', LILB: 'Left inside linebacker', RILB: 'Right inside linebacker', LCB: 'Left corner', RCB: 'Right corner', NB: 'Nickel corner', SS: 'Strong safety', FS: 'Free safety', PK: 'Kicker', P: 'Punter', LS: 'Long snapper', KR: 'Kick returner', PR: 'Punt returner' };
const DIVISIONI = ['East', 'North', 'South', 'West'];

/** '' sta bene, 'dubbio' o 'fuori'. */
export const grado = (st) => (!st || /news|active|probable/i.test(st) ? '' : /questionable|day-to-day/i.test(st) ? 'dubbio' : 'fuori');
/** Sotto il pallino c'e' posto solo per il cognome (il nome intero sta nella finestra). */
const cognome = (nome) => nome.replace(/\s+(jr\.?|sr\.?|i{2,3}|iv|v)$/i, '').match(/(?:\s(?:st\.?|van|von|de|del|la|le|du))*\s\S+$/i)?.[0].trim() || nome;
/** Testo scuro sulle squadre chiare (Saints). */
const chiara = (hex) => { const [r, g, b] = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2); return r * .2126 + g * .7152 + b * .0722 > .36; };

/** Chi gioca in un posto: il titolare e, se e' fuori, il primo sano dietro di lui. */
export function inPosto(D, t, k) {
    const fila = (D.squadre[t]?.posti[k] || []).map(id => ({ id, nome: D.giocatori[id][0], num: D.giocatori[id][1], st: D.giocatori[id][4], g: grado(D.giocatori[id][4]) }));
    return fila.length ? { primo: fila[0], poi: fila[0].g === 'fuori' ? fila.slice(1).find(x => x.g !== 'fuori') || null : null, fila } : null;
}

/** Un giocatore: pallino, cognome e, se sostituisce qualcuno, il cognome barrato del titolare. */
const pallino = (D, t, k, dove = null, sigla = '') => {
    const x = inPosto(D, t, k); if (!x) return '';
    const { primo: p, poi } = x, chi = poi || p;
    return `<button type="button" class="rn-p${p.g ? ` is-${p.g}` : ''}${p.g === 'fuori' && !poi ? ' is-vuoto' : ''}${k === 'NB' ? ' is-nickel' : ''}" data-rn="${t}/${k}"${dove ? ` style="--x:${dove[0]}%;--y:${dove[1]}%;--mx:${dove[2] ?? dove[0]}%;--my:${dove[3] ?? dove[1]}%"` : ''} aria-label="${esc(`${NOMI_POSTI[k]}, ${nick(t)}: ${p.nome}${p.g ? `, ${p.st}` : ''}${poi ? `. Next: ${poi.nome}` : ''}`)}"><i>${esc(chi.num || '–')}</i><b${cognome(chi.nome).length > 9 ? ' class="is-lungo"' : ''}>${esc(cognome(chi.nome))}</b>${poi ? `<s>${esc(cognome(p.nome))}</s>` : ''}${sigla ? `<small>${sigla}</small>` : ''}</button>`;
};
const tinta = (t) => { const c = NFL_TEAMS[t]; return `--t:${c.color};--t2:${c.color2}${chiara(c.color) ? ';--su:#15120a' : ''}`; };

const divisioni = (conf) => ['AFC', 'NFC'].filter(c => !conf || c === conf).flatMap(c => DIVISIONI.map(d => `${c} ${d}`));
const squadreDi = (D, d) => Object.keys(NFL_TEAMS).filter(t => NFL_TEAMS[t].division === d && D.squadre[t]);

/** Le 32 card schierate, divisione per divisione. */
export function schieratiHTML(D, reparto, conf) {
    const card = (t) => {
        const C = CAMPO[reparto](D.squadre[t].posti), v = Object.keys(C).map(k => inPosto(D, t, k)).filter(Boolean), n = (g) => v.filter(x => x.primo.g === g).length;
        const note = [n('fuori') && `${n('fuori')} out`, n('dubbio') && `${n('dubbio')} questionable`].filter(Boolean).join(', ');
        return `<article class="rn-card" style="${tinta(t)}"><header><a href="#nfl-team/${t}">${logoNfl(t)}<span>${esc(nick(t))}</span></a><small>${note || 'All available'}</small></header>
            <div class="rn-campo rn-campo--${reparto}">${Object.entries(C).map(([k, d]) => pallino(D, t, k, d, reparto === 'special' ? NOMI_POSTI[k] : '')).join('')}</div></article>`;
    };
    return divisioni(conf).map(d => `<section class="rn-gruppo"><h3>${d}</h3><div class="rn-due">${squadreDi(D, d).map(card).join('')}</div></section>`).join('');
}

export const fotoNfl = (id) => `<img src="https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${id}.png&w=220&h=160" alt="" loading="lazy" onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;

/** Un ruolo solo, squadra per squadra: col volto. */
export function ruoloHTML(D, ruolo, conf) {
    const posti = RUOLI[ruolo];
    return divisioni(conf).map(d => `<section class="rn-gruppo"><h3>${d}</h3><div>${squadreDi(D, d).map(t => {
        const capo = posti.map(k => inPosto(D, t, k)).find(Boolean);
        return `<article class="rn-volto" style="${tinta(t)}"><header>${logoNfl(t)}<a href="#nfl-team/${t}">${esc(nick(t))}</a></header><div>${posti.map(k => pallino(D, t, k)).join('')}${capo && posti.length === 1 ? fotoNfl((capo.poi || capo.primo).id) : ''}</div></article>`;
    }).join('')}</div></section>`).join('');
}

/** Quanti titolari di attacco e difesa mancano, squadra per squadra. */
export function assenze(D) {
    return Object.keys(D.squadre).map(t => { const P = D.squadre[t].posti, v = [...Object.keys(CAMPO.offense(P)), ...Object.keys(CAMPO.defense(P))].map(x => inPosto(D, t, x)).filter(Boolean); return { t, tot: v.length, fuori: v.filter(x => x.primo.g === 'fuori').length, dubbio: v.filter(x => x.primo.g === 'dubbio').length }; }).sort((a, b) => b.fuori - a.fuori);
}
export function fraseRose(D) {
    const A = assenze(D), n = A.reduce((s, x) => s + x.fuori, 0), su = A.filter(x => x.fuori === A[0].fuori);
    return !n ? 'Every starter in the league is available.' : `${n} starters are out. ${su.length === 1 ? `The ${nick(su[0].t)} miss the most, ${su[0].fuori}.` : `${su.length} teams miss ${su[0].fuori} each.`}`;
}

/** La finestra di un posto: il titolare col volto e la fila dietro di lui. */
export function finestraHTML(D, t, k) {
    const { fila } = inPosto(D, t, k), anni = (id) => { const n = D.giocatori[id][3]; return n == null ? '' : n === 0 ? 'Rookie' : `Year ${n + 1}`; };
    return `<div class="rn-fin" style="${tinta(t)}"><header>${fotoNfl(fila[0].id)}<div><small>${esc(nick(t))} · ${NOMI_POSTI[k]}</small><h2>${esc(fila[0].nome)}</h2></div><button type="button" data-chiudi aria-label="Close">×</button></header>
        <ol>${fila.map((p, i) => `<li><i>${esc(p.num ? `#${p.num}` : '')}</i><span><strong>${esc(p.nome)}</strong><small>${[i ? `Backup ${i}` : 'Starter', anni(p.id)].filter(Boolean).join(' · ')}</small></span>${p.g ? `<em class="is-${p.g}">${esc(p.st)}</em>` : ''}</li>`).join('')}</ol><a class="nh-vai" href="#nfl-team/${t}">The ${esc(nick(t))} page ›</a></div>`;
}
