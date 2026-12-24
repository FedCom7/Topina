/**
 * Pagina squadra NFL, linguetta Injuries: tre card, una per lista (IR, PUP, Reserve),
 * per vedere subito chi c'e'. Si disegnano con la rosa; parte del corpo, data e rientro
 * stimato entrano quando ESPN risponde. Un clic sul nome apre la finestra del giocatore.
 * CSS `.li-*`.
 */
import { testa } from './hub-nfl.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { getDettaglioInfortuni, getDisponibilita } from '../data/nfl-team-extras.js?v=1009';
import { apriScheda } from './scheda-rosa.js?v=2';

const norm = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const CARD = [['IR', 'Injured reserve', 'li-ir'], ['PUP', 'Physically unable to perform', 'li-pup'], ['RES', 'Other reserve lists', 'li-res']];
// INA resta fuori: sono gli esclusi dell'ultima partita, non una lista di riserva
const PERCHE = { NFI: 'Non-football injury', SUSP: 'Suspended', COV: 'COVID list', DNR: 'Did not report', EXE: 'Exempt', RET: 'Retired' };
const GIORNI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const data = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).replace(' ', '\u00a0');

/** "Right hamstring strain", "Knee (ACL), surgery". */
function guaio(d) {
    if (!d?.tipo) return '';
    if (/undisclosed/i.test(d.tipo)) return 'Undisclosed injury';
    let t = d.tipo.replace(/^(.+?) - (.+)$/, '$1 ($2)');
    if (/^(left|right)$/i.test(d.lato || '')) t = `${d.lato} ${t[0].toLowerCase()}${t.slice(1)}`;
    const x = d.dettaglio;
    return !x || /not specified|undisclosed/i.test(x) || x === d.tipo ? t : /strain|sprain|tear|fracture|soreness|bruise|contusion/i.test(x) ? `${t} ${x.toLowerCase()}` : `${t}, ${x.toLowerCase()}`;
}

/** Quando e' finito in lista: solo se una notizia lo dice, mai la data dell'ultimo aggiornamento. */
function messoIl(d, p, mosse) {
    if (d?.data && /\b(placed|moved to|reverted to)\b|^(ir|pup|nfi)\b/i.test(d.nota || '')) {
        const g = new Date(d.data), detto = GIORNI.findIndex(x => (d.nota || '').includes(x));
        // la notizia esce anche il giorno dopo: vale il giorno scritto nella frase
        if (detto >= 0) g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() - detto + 7) % 7));
        return g;
    }
    const nome = norm(p.name), m = (mosse || []).find(t => (t.description || '').split(/(?<=[a-z)])\.\s+/).some(f => /\bplaced\b.*\b(reserve|physically)/i.test(f) && norm(f).includes(nome)));
    return m?.date ? new Date(m.date) : null;
}

function prepara(ctx, dettagli) {
    const ora = new Date(), finita = Date.UTC(ctx.year + 1, 1, 1);
    const referto = new Map((ctx.infortuni || []).map(p => [norm(p.name), p]));
    return (ctx.teamRoster?.players || []).map((p, i) => ({ ...p, i })).filter(p => p.list === 'IR' || p.list === 'PUP' || p.list === 'RES' || PERCHE[p.list]).map(p => {
        const d = ctx.corrente ? dettagli?.get(String(p.espnId)) : null;
        // "Reserve" senza altro: la nota ESPN a volte dice quale lista e'
        const list = p.list === 'PUP' && /^nfi/i.test(d?.nota || '') ? 'NFI' : p.list === 'RES' && d ? (/^nfi|non-football/i.test(d.nota || '') ? 'NFI' : /^pup|\bPUP\b/i.test(d.nota || '') ? 'PUP' : /suspen/i.test(`${d.stato} ${d.nota}`) ? 'SUSP' : p.list) : p.list;
        const vecchio = (referto.get(norm(p.name))?.weeks || []).flatMap(w => [w.primaryInjury || w.practicePrimaryInjury]).filter(x => x && !/not injury/i.test(x)).at(-1);
        const torna = d?.rientro ? new Date(d.rientro) : null;
        return { ...p, list, cosa: PERCHE[list] && list !== 'NFI' ? '' : guaio(d) || vecchio || '', dal: list === 'RET' ? null : messoIl(d, p, ctx.mosse),
            libero: /designated .*(for|to) return/i.test(d?.nota || '') && !/won.t be/i.test(d?.nota || ''), finita: !!torna && +torna >= finita, torna: torna && torna > ora && +torna < finita ? torna : null };
    });
}

const elenco = (P, conRientro) => `<ul>${P.map(p => `<li><button type="button" data-chi="${p.i}">${esc(p.name)}</button>${conRientro && (p.libero || p.torna) ? `<b>${p.libero ? 'Cleared to practice' : data(p.torna)}</b>` : ''}
    <small>${[p.pos, PERCHE[p.list], p.cosa, p.dal && `since ${data(p.dal)}`].filter(Boolean).map(esc).join(', ')}</small></li>`).join('')}</ul>`;

function card([k, nome, cls], P, ctx) {
    const G = P.filter(p => (k === 'RES' ? p.list === 'RES' || PERCHE[p.list] : p.list === k)).sort((a, b) => b.libero - a.libero || (a.torna || Infinity) - (b.torna || Infinity) || (b.snapPct || 0) - (a.snapPct || 0));
    const chiusi = G.filter(p => p.finita), aperti = G.filter(p => !p.finita), divisa = chiusi.length > 0;
    return `<article class="li-card ${cls}${G.length > 6 ? ' is-lunga' : ''}" data-sigla="${k}"><header><h3><b>${k === 'RES' ? 'Reserve' : k}</b>${nome}</h3><span class="li-quanti">${G.length}</span></header>
        ${!G.length ? `<p>${ctx.corrente ? 'Nobody right now.' : 'Nobody.'}</p>` : ''}
        ${aperti.length ? `${divisa ? '<h4>Could still be back</h4>' : ''}${elenco(aperti, true)}` : ''}
        ${divisa ? `<h4>Out for the season</h4>${elenco(chiusi)}` : ''}</article>`;
}

export function disegnaListe(box, ctx) {
    if (!box) return;
    const disegna = (dettagli) => {
        const P = prepara(ctx, dettagli), ir = P.filter(p => p.list === 'IR').length, chiusi = P.filter(p => p.finita).length, tot = P.length;
        if (!ctx.teamRoster?.players?.some(p => p.list)) { box.innerHTML = ''; return; }
        const frase = !tot ? 'Nobody is on a reserve list.' : !ctx.corrente ? `${tot} ${tot > 1 ? 'players' : 'player'} finished ${ctx.year} on a reserve list.`
            : chiusi ? `${tot} ${tot > 1 ? 'players are' : 'player is'} on a reserve list, ${chiusi === tot ? (tot > 1 ? 'all out for the season' : 'out for the season') : `${chiusi} out for the season`}.` : `${tot} ${tot > 1 ? 'players are' : 'player is'} on a reserve list${ir && ir < tot ? `, ${ir} on IR` : ''}.`;
        // Finche' (o se) non si sa quale lista era, una card sola: "IR 0" sarebbe falso.
        const distinte = ctx.corrente || P.some(p => p.list === 'IR' || p.list === 'PUP');
        const carte = distinte ? CARD : [['RES', 'The source does not say which list', 'li-res li-sola']];
        box._liste = { P, ctx };
        box.innerHTML = `<section class="pm-block pp-block nh-cap">${testa('Reserve lists', frase)}
            <div class="li-tre">${carte.map(c => card(c, P, ctx)).join('')}</div>
            <p class="pm-note">${ctx.corrente ? 'Lists from nflverse and Sleeper, injuries and expected returns from ESPN. The date on the right is the earliest expected return. ' : 'Lists as they stood at the end of the season, from nflverse. '}Tap a name for the player’s card.</p></section>`;
    };
    disegna(null);
    const giro = box._giro = (box._giro || 0) + 1;
    if (ctx.corrente && box._liste) {
        const ids = box._liste.P.map(p => p.espnId).filter(Boolean);
        if (ids.length) getDettaglioInfortuni(ctx.abbr, ids).then(m => { if (m?.size && box._giro === giro && box.isConnected) disegna(m); }).catch(() => {});
    }
    // Stagioni passate: la rosa scrive solo "Reserve"; quale lista fosse lo dicono le rose settimanali.
    if (!ctx.corrente && box._liste?.P.some(p => p.list === 'RES')) getDisponibilita(ctx.abbr, ctx.year).then(d => {
        if (!d || box._giro !== giro) return;
        const ultima = new Map(d.players.map(p => [norm(p.n), Object.keys(p.w).map(Number).sort((a, b) => b - a).map(w => p.w[w].r).find(r => r && r !== 'RES')]));
        ctx = { ...ctx, teamRoster: { ...ctx.teamRoster, players: ctx.teamRoster.players.map(p => (p.list === 'RES' && /^(IR|PUP|NFI|SUSP)$/.test(ultima.get(norm(p.name)) || '') ? { ...p, list: ultima.get(norm(p.name)) } : p)) } };
        disegna(null);
    }).catch(() => {});
    if (box.dataset.liste) return;
    box.dataset.liste = '1';
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-chi]'); if (b) { const { P, ctx: c } = box._liste; apriScheda(P.find(p => p.i === +b.dataset.chi), c); } });
}
