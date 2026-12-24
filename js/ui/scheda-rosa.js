/**
 * La finestra di un giocatore NFL, per Roster (e Depth Chart): foto, dati, come e'
 * arrivato, contratto, statistiche della stagione e infortuni. Si apre subito con
 * quello che la rosa sa gia'; il resto entra quando arriva. CSS `.rs-scheda`.
 */
import { esc } from '../data/player-search-core.js?v=634';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { NFL_TEAMS } from '../data/nfl-teams.js?v=513';
import { getGiocatoriStat } from '../data/statistiche-piu.js?v=2';
import { getPlayerInjuries, getDettaglioInfortuni } from '../data/nfl-team-extras.js?v=1009';
import { nick } from './hub-nfl.js?v=3';
import { vivo } from './squadra-nfl.js?v=3';
import { statDi } from './statistiche-giocatori.js?v=2';
import { annata, soldi, altezza, scelta, LISTE } from './rosa-nfl.js?v=3';

const norm = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const RUOLO = { QB: 'Quarterback', RB: 'Running back', FB: 'Fullback', WR: 'Wide receiver', TE: 'Tight end', T: 'Tackle', LT: 'Left tackle', RT: 'Right tackle', G: 'Guard', LG: 'Left guard', RG: 'Right guard', C: 'Center', OL: 'Offensive line', DE: 'Defensive end', DT: 'Defensive tackle', NT: 'Nose tackle', DL: 'Defensive line', OLB: 'Outside linebacker', ILB: 'Inside linebacker', MLB: 'Middle linebacker', LB: 'Linebacker', CB: 'Cornerback', FS: 'Free safety', SS: 'Strong safety', S: 'Safety', DB: 'Defensive back', K: 'Kicker', PK: 'Kicker', P: 'Punter', LS: 'Long snapper' };
const CON_PAGINA = new Set(['QB', 'RB', 'WR', 'TE', 'K']);
const fila = (v) => { const u = v.filter(x => x && x[1] != null && x[1] !== ''); return u.length ? `<dl class="rs-dati">${u.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` : ''; };
const parte = (t, corpo) => (corpo ? `<section><h3>${t}</h3>${corpo}</section>` : '');
const ordinale = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

/** Il contratto di un anno solo: la lista completa costerebbe una chiamata per ogni stagione. */
const contratto = async (id, year) => { const r = await fetch(`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/${id}/contracts/${year}`); return r.ok ? r.json() : null; };

/** Il posto nel depth chart: "Starter at LT", "2nd at LCB". */
function posto(depth, nome) {
    const v = [];
    for (const l of ['offense', 'defense', 'special']) for (const s of depth?.[l] || []) { const i = s.players.findIndex(p => norm(p.name) === nome); if (i >= 0) v.push([i, s.pos, l, s.players[i].arrivedFrom]); }
    v.sort((a, b) => (a[2] === 'special') - (b[2] === 'special') || a[0] - b[0]);
    return v.length ? { testo: [...new Set(v.map(([i, p]) => `${i ? ordinale(i + 1) : 'Starter'} at ${p}`))].slice(0, 3).join(', '), da: v.find(x => x[3])?.[3] } : null;
}

// il reparto del suo ruolo viene prima: a un tight end con una corsa interessano le ricezioni
const PRIMO = { WR: 'Receiving', TE: 'Receiving', K: 'Kicking', P: 'Punting', QB: 'Passing', RB: 'Rushing', DL: 'Defense', LB: 'Defense', DB: 'Defense' };
function statistiche(tutto, nome, pos) {
    const v = statDi(tutto, nome).sort((a, b) => (b.titolo === PRIMO[pos]) - (a.titolo === PRIMO[pos]));
    return v.map(({ titolo, base, piu }) => `<h4>${titolo}</h4><dl class="rs-stat">${base.map(([l, x]) => `<div><dd>${esc(x)}</dd><dt>${esc(l)}</dt></div>`).join('')}</dl>${piu.length ? `<details><summary>Advanced</summary><dl class="rs-stat">${piu.map(([l, x]) => `<div><dd>${esc(x)}</dd><dt>${esc(l)}</dt></div>`).join('')}</dl></details>` : ''}`).join('');
}

function infortuni(anni, gruppi) {
    const v = anni.flatMap(a => gruppi(a.weeks).map(g => ({ y: a.year, ...g, stati: [...new Set(g.weeks.map(w => w.status).filter(Boolean))] })).reverse());
    return v.length ? `<ul class="rs-infortuni">${v.map(g => `<li><b>${g.y}</b><span>${esc(g.injury)}<small>${g.from === g.to ? `Week ${g.from}` : `Weeks ${g.from}–${g.to}`}${g.stati.length ? `, listed as ${esc(g.stati.join(' then ').toLowerCase())}` : ', practice report only'}</small></span></li>`).join('')}</ul>` : '';
}

let finestra = null;
export function apriScheda(p, ctx) {
    if (!p) return;
    const abbr = canonAbbr(ctx.abbr), year = +ctx.year, nome = norm(p.name), e = annata(p, year), qui = posto(ctx.depth, nome), v = vivo(abbr), da = qui?.da;
    if (!finestra) {
        finestra = document.createElement('dialog'); finestra.className = 'rs-scheda';
        finestra.addEventListener('click', (ev) => { if (ev.target === finestra || ev.target.closest('[data-chiudi], a')) finestra.close(); });
        addEventListener('hashchange', () => finestra.open && finestra.close());
        document.body.append(finestra);
    }
    finestra.style.cssText = `${v.css};--team-color:${NFL_TEAMS[abbr]?.color || '#444'}`;
    finestra.setAttribute('aria-label', p.name);
    const volto = (u) => (u ? `<img src="${esc(u)}" alt="" onerror="this.remove()">` : ''), scritta = p.name.split(' '), ruolo = RUOLO[p.depthPosition] || RUOLO[p.pos] || p.pos || '';
    const nato = p.birth ? new Date(p.birth).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null;
    finestra.innerHTML = `<header><b class="rs-numero" aria-hidden="true">${p.jersey ?? ''}</b><div class="rs-volto">${volto(p.headshot)}</div>
            <div class="rs-nome"><span>${esc([ruolo, p.jersey != null ? `No. ${p.jersey}` : ''].filter(Boolean).join(', '))}</span><h2>${esc(scritta[0])}<b>${esc(scritta.slice(1).join(' '))}</b></h2><span>${esc([nick(abbr), year, LISTE[p.list]].filter(Boolean).join(', '))}</span></div>
            <button type="button" data-chiudi aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg></button></header>
        <div class="rs-corpo">
            <div class="rs-due"><div>${parte('Profile', fila([ctx.corrente && ['Age', p.age], ['Size', [altezza(p.height), p.weight && `${p.weight} lb`].filter(Boolean).join(', ')], ['Season', e == null ? null : e === 0 ? 'Rookie' : `${ordinale(e + 1)} in the league`], ['College', p.college?.split(';').map(x => x.trim()).join(', ')], ['Born', [nato, p.luogo].filter(Boolean).join(', ')]]))}
            </div><div>${parte('Role', fila([['Draft', p.rookieYear ? `${p.rookieYear}, ${scelta(p)}` : p.draftNumber ? scelta(p) : null], da && ['Last season', NFL_TEAMS[canonAbbr(da)]?.name || da], ['Depth chart', qui?.testo], p.snapPct != null && ['Snaps', `${Math.round(p.snapPct)}%`]]))}<div data-pezzo="contratto"></div></div></div>
            <div data-pezzo="stat"><section><h3>${year} stats</h3><div class="loading-state"><div class="spinner"></div></div></section></div>
            <div data-pezzo="notizia"></div><div data-pezzo="infortuni"></div>
            ${CON_PAGINA.has(p.pos) ? `<a class="rs-pagina-link" href="#player/${year}/${p.pos}/${encodeURIComponent(p.name)}">Full player page</a>` : ''}
        </div>`;
    if (!finestra.open) finestra.showModal();
    finestra.scrollTop = 0; document.documentElement.classList.add('rs-ferma');
    finestra.onclose = () => document.documentElement.classList.remove('rs-ferma');

    // le risposte lente di un giocatore non finiscono nella scheda del prossimo
    const giro = finestra._giro = (finestra._giro || 0) + 1, metti = (k, h) => { if (finestra._giro === giro) finestra.querySelector(`[data-pezzo="${k}"]`).innerHTML = h; };
    if (p.espnId && ctx.corrente) contratto(p.espnId, year).then(c => { if (c?.salary) metti('contratto', parte('Contract', fila([[`${year} salary`, soldi(c.salary)], c.bonus > 0 && ['Bonus', soldi(c.bonus)], c.signedThrough && ['Signed through', c.signedThrough]]))); }).catch(() => {});
    // l'ultima notizia ESPN: solo se e' una frase, non una sigla di lista
    if (p.espnId && ctx.corrente) getDettaglioInfortuni(abbr, [p.espnId]).then(m => { const d = m.get(String(p.espnId)); if (d?.nota?.length > 30) metti('notizia', parte('Latest news', `<p class="rs-notizia">${esc(d.nota)}${d.data ? `<small>${new Date(d.data).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</small>` : ''}</p>`)); }).catch(() => {});
    getGiocatoriStat(abbr, year).then(t => {
        const s = statistiche(t, nome, p.pos);
        metti('stat', parte(`${year} stats`, s || '<p class="rs-niente">No stats this season.</p>'));
        const id = !p.headshot && (t.espn || []).flatMap(c => c.leaders || []).find(l => norm(l.athlete?.displayName) === nome)?.athlete?.id;
        if (id && finestra._giro === giro) finestra.querySelector('.rs-volto').innerHTML = volto(`https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png`);
    }).catch(() => metti('stat', ''));
    getPlayerInjuries(p.gsis, p.name, p.pos, [year, year - 1, year - 2].filter(y => !p.rookieYear || y >= p.rookieYear)).then(a => metti('infortuni', parte('Injury report', infortuni(a, ctx.gruppiInfortuni) || '<p class="rs-niente">Never on the report in the last three seasons.</p>'))).catch(() => {});
}
