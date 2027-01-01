/**
 * College football disegnato: i gagliardetti di feltro (uno per universita', nel suo colore) montati sul tabellone
 * dei playoff, le conference in colonna, i giocatori da tenere d'occhio. Dati in data/college.js, CSS `.cf-*`.
 */
import { esc } from '../data/player-search-core.js?v=635';
import { oraItaliana } from '../utils/ora-italiana.js?v=1';
import { logoCollege, logoCollegeChiaro } from '../data/college.js?v=1';

const luce = (c) => { const n = parseInt(c, 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)); };
/** Il feltro: il colore della scuola, scurito se il bianco non ci si legge sopra. */
const feltro = (c) => { const x = /^[0-9a-f]{6}$/i.test(c || '') ? c : '3a3f47', l = luce(x); return `--f:${l > 150 ? `color-mix(in srgb, #${x} 62%, #000)` : l < 24 ? `color-mix(in srgb, #${x} 82%, #fff)` : `#${x}`}`; };
export const logo = (id) => `<img class="cf-logo" src="${logoCollege(id)}" style="--chiaro:url('${logoCollegeChiaro(id)}')" alt="" loading="lazy" onerror="this.onerror=null;this.src='${logoCollegeChiaro(id)}'">`;

/** Un gagliardetto. `giu` = ha perso. */
export function gagliardetto(t, { giu = false, grande = false } = {}) {
    if (!t) return '<span class="cf-gag is-vuoto"><b>To be decided</b></span>';
    return `<span class="cf-gag${giu ? ' is-giu' : ''}${grande ? ' cf-gag--grande' : ''}" style="${feltro(t.color)}">${t.seme ? `<i>${t.seme}</i>` : ''}<img src="${logoCollege(t.id)}" alt="" onerror="this.remove()"><b>${esc(t.nome)}</b>${t.punti != null && t.mostra ? `<em>${t.punti}</em>` : ''}</span>`;
}

const boccia = (nota) => (nota.match(/at the (.+)$/i)?.[1] || '').replace(/\s*(Presented|Pres\.) by.*$/i, '').replace(/^(Chick-fil-A|Goodyear|Vrbo|Capital One|Allstate)\s+/i, '').replace(/ (Classic|Game)$/i, '');
/* I loghi del playoff, dei turni e dei sei bowl (images/cfp/). Dove la scritta e' nera, sul tema scuro serve la
   versione `-scuro`. L'indirizzo in `--chiaro` e' intero: uno relativo il CSS lo cerca in css/. */
const img = (classe, file, doppia, alt = '') => { const [nome, est] = file.split('.'); return `<img class="${classe}" src="images/cfp/${nome}${doppia ? '-scuro' : ''}.${est}" style="--chiaro:url('${new URL(`images/cfp/${file}`, document.baseURI)}')" alt="${alt}">`; };
export const logoCfp = () => img('cf-evento cf-evento--grande', 'cfp.svg', true);
const evento = (nota) => { const b = nota.match(/\b(cotton|fiesta|orange|peach|rose|sugar) bowl/i)?.[1].toLowerCase(); return b ? img('cf-evento', `${b}.svg`, b === 'rose') : ''; };
function casella(p, altro = '') {
    if (!p) return `<div class="cf-partita">${gagliardetto(null)}${gagliardetto(null)}</div>`;
    const via = p.stato === 'in' || p.stato === 'post', v = [...p.squadre].sort((a, b) => (a?.seme ?? 99) - (b?.seme ?? 99));
    const quando = p.stato === 'ipotesi' ? '' : p.stato === 'in' ? `<strong>Live</strong> ${esc(p.dettaglio)}` : p.finita ? 'Final' : esc(oraItaliana(p.data));
    const bowl = evento(p.nota || '');
    return `<div class="cf-partita${p.stato === 'in' ? ' is-viva' : ''}${bowl ? ' has-bowl' : ''}"><div>${v.map(t => gagliardetto(t && { ...t, mostra: via }, { giu: p.finita && t && !t.vince })).join('')}</div>${bowl}
        <small>${[boccia(p.nota || '') || altro, quando].filter(Boolean).join(' · ')}</small></div>`;
}

export function tabelloneHTML(T) {
    const campione = T.finale?.finita ? T.finale.squadre.find(s => s?.vince) : null;
    const col = (nome, v, turno) => `<div class="cf-turno"><h3>${nome}</h3><div class="cf-posti">${v.map(x => `<div class="cf-posto">${x}</div>`).join('')}</div>${img('cf-marchio', `turno-${turno}.webp`, true)}</div>`;
    return `<div class="cf-tabellone">${col('First round', T.primo.map(p => casella(p, 'On campus')), 'primo')}${col('Quarterfinals', T.quarti.map(p => casella(p)), 'quarti')}${col('Semifinals', T.semi.map(p => casella(p)), 'semifinali')}${col('Championship', [`${casella(T.finale)}${campione ? `<div class="cf-campione">${gagliardetto({ ...campione, mostra: false }, { grande: true })}<span>National champion</span></div>` : ''}`], 'finale')}</div>`;
}

export function fraseTabellone(T, anno) {
    if (T.ipotesi) return 'If the playoff started today, these twelve would be in.';
    const f = T.finale, tutte = [...T.primo, ...T.quarti, ...T.semi, f].filter(Boolean);
    if (f?.finita) { const v = f.squadre.find(s => s?.vince), p = f.squadre.find(s => s && !s.vince); return `${v.nome} beat ${p.nome} ${v.punti}–${p.punti} and won the ${anno} title.`; }
    const vive = tutte.filter(p => p.stato === 'in');
    if (vive.length) { const [a, b] = vive[0].squadre; return `${a.nome} and ${b.nome} are playing right now.`; }
    const fuori = new Set(tutte.filter(p => p.finita).map(p => p.squadre.find(s => s && !s.vince)?.id)), n = 12 - fuori.size;
    return n === 12 ? 'Twelve teams, eleven games, one champion.' : n === 2 ? `${f.squadre.filter(Boolean).map(s => s.nome).join(' and ')} play for the title.` : `${n} of the twelve teams are still alive.`;
}

/** Una conference: la classifica, col numero della graduatoria nazionale accanto a chi ce l'ha. */
export const conferenzaHTML = (c, rank, nome = c.nome) => `<article class="cf-conf"><h3>${esc(nome)}</h3><table><thead><tr><th>Team</th><th title="Record against conference teams">Conf</th><th title="Full season record">All</th></tr></thead><tbody>${c.righe.map(t => `
    <tr><td><span>${logo(t.id)}<b>${esc(t.nome)}</b>${rank.get(t.id) ? `<i title="National ranking">${rank.get(t.id)}</i>` : ''}</span></td><td>${esc(t.conf || '–')}</td><td>${esc(t.rec)}</td></tr>`).join('')}</tbody></table></article>`;

export const settimanaHTML = (v) => `<div class="cf-settimana">${v.map(p => casella({ ...p, squadre: p.squadre.map(s => ({ ...s, seme: s.rank })) })).join('')}</div>`;
