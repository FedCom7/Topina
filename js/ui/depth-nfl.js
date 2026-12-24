/**
 * Pagina squadra NFL, linguetta Depth Chart: chi parte titolare e chi viene dopo.
 * Due codici diversi: gli anni in lega tingono (o sottolineano) il nome, l'infortunio
 * lo evidenzia sullo sfondo (rosso fuori, arancio forte dubbio, giallo dubbio). Se il
 * titolare e' fuori, il primo sano dietro di lui porta il segno di chi giocherebbe.
 * Un clic apre la finestra di Roster. CSS `.pp-depth-*` e `.dc-*`.
 */
import { testa } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { apriScheda } from './scheda-rosa.js?v=1';

const norm = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const ANNI = ['1st year', '2nd year', '3rd year'];
const RUOLI = { QB: 'quarterback', RB: 'running back', FB: 'fullback', WR: 'wide receiver', TE: 'tight end', LT: 'left tackle', LG: 'left guard', C: 'center', RG: 'right guard', RT: 'right tackle', LDE: 'left end', RDE: 'right end', LDT: 'left tackle on defense', RDT: 'right tackle on defense', NT: 'nose tackle', WLB: 'weak-side linebacker', SLB: 'strong-side linebacker', MLB: 'middle linebacker', LILB: 'left inside linebacker', RILB: 'right inside linebacker', LCB: 'left cornerback', RCB: 'right cornerback', NB: 'nickel back', SS: 'strong safety', FS: 'free safety', PK: 'kicker', P: 'punter', LS: 'long snapper' };
const FUORI_LISTA = { IR: 'Injured Reserve', PUP: 'PUP list', NFI: 'Non-football injury', SUSP: 'Suspended' };
const elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);

/** Stato di salute: ESPN, e per chi li' non ha niente la lista di Roster. */
function salute(pl, r) {
    const s = pl.injury?.status || '', a = pl.injury?.abbr || '';
    // "Out" generico ma in una lista di riserva: dice di piu' la lista.
    if (/^out$/i.test(s) && FUORI_LISTA[r?.list]) return { k: 'fuori', a: r.list, s: FUORI_LISTA[r.list] };
    if (s || a) return /question/i.test(s) || a === 'Q' ? { k: 'dubbio', a: a || 'Q', s } : /doubt/i.test(s) || a === 'D' ? { k: 'forte', a: a || 'D', s } : /day|probable/i.test(s) ? { k: 'dubbio', a, s } : { k: 'fuori', a: a || 'O', s: s || 'Out' };
    return FUORI_LISTA[r?.list] ? { k: 'fuori', a: r.list, s: FUORI_LISTA[r.list] } : null;
}

function prepara(ctx) {
    const rosa = new Map((ctx.teamRoster?.players || []).map(p => [norm(p.name), p])), d = ctx.depth, vivo = d.source !== 'build';
    const lati = [['offense', 'Offense'], ['defense', 'Defense'], ['special', 'Special Teams']].map(([k, nome]) => ({ k, nome, posti: (d[k] || []).map(s => {
        const G = s.players.map(pl => ({ ...pl, n: norm(pl.name), r: rosa.get(norm(pl.name)), sal: vivo ? salute(pl, rosa.get(norm(pl.name))) : null }));
        const su = G.findIndex(g => g.sal?.k !== 'fuori');
        return { pos: s.pos, G, entra: su > 0 ? su : -1, scoperto: su < 0 };
    }) }));
    return { lati, vivo };
}

/** La frase: prima i ruoli senza un sano, poi i titolari fuori. */
function frase({ lati, vivo }) {
    if (!vivo) return 'Who started, and who was next in line.';
    const posti = lati.flatMap(l => l.posti).filter(p => !['H', 'PR', 'KR'].includes(p.pos)), scoperti = [...new Set(posti.filter(p => p.scoperto && posti.every(q => q.pos !== p.pos || q.scoperto)).map(p => RUOLI[p.pos] || p.pos))];
    if (scoperti.length) return `Nobody healthy at ${elenco(scoperti)}.`;
    const fuori = [...new Map(posti.filter(p => p.G[0]?.sal?.k === 'fuori').map(p => [p.G[0].n, p.G[0].name])).values()];
    if (fuori.length) return fuori.length > 3 ? `${fuori.length} starters are out.` : `${elenco(fuori)} ${fuori.length > 1 ? 'are' : 'is'} out of the starting lineup.`;
    const incerti = new Set(posti.filter(p => p.G[0]?.sal).map(p => p.G[0].n)).size;
    return incerti ? `No starter is ruled out, ${incerti} ${incerti > 1 ? 'are' : 'is'} in doubt.` : 'Every starter is healthy.';
}

export function disegnaDepth(box, ctx) {
    if (!box) return;
    if (!ctx.depth) { box.innerHTML = ''; return; }
    const D = prepara(ctx), tutti = D.lati.flatMap(l => l.posti.flatMap(p => p.G));
    const giovane = (g) => Number.isInteger(g.yearsExp) && g.yearsExp >= 0 && g.yearsExp <= 2;
    const nome = (g, i, p) => {
        const anno = !giovane(g) ? '' : g.undrafted ? ` pp-depth-udfa pp-depth-u${g.yearsExp + 1}` : ` pp-depth-y${g.yearsExp + 1}`, gioca = p.entra === i;
        const dice = [g.sal?.s, gioca && `Next in line: ${p.G[0].name} is out`, giovane(g) && `${ANNI[g.yearsExp]} in the NFL${g.rookieYear ? `, ${g.undrafted ? 'undrafted' : 'class of'} ${g.rookieYear}` : ''}`, g.arrivedFrom && `Joined in ${ctx.year} from ${g.arrivedFrom}`].filter(Boolean).join('. ');
        return `<button type="button" class="pp-depth-player${(p.entra < 0 ? i === 0 : gioca) ? ' pp-depth-starter' : ''}${g.sal ? ` dc-${g.sal.k}` : anno}${gioca ? ' dc-entra' : ''}" data-n="${g.n}"${dice ? ` title="${esc(dice)}"` : ''}><span>${esc(g.name || '–')}</span>${g.jersey != null ? ` <small>#${g.jersey}</small>` : ''}${g.arrivedFrom ? `<span class="pp-depth-from">${esc(g.arrivedFrom)}</span>` : ''}${g.sal ? `<b class="dc-stato">${esc(g.sal.a)}</b>` : ''}</button>`;
    };
    const lato = (l) => (!l.posti.length ? '' : `<div class="pp-starters-col"><h3 class="pp-cat-title">${l.nome}</h3>${l.posti.map(p => `<div class="pp-depth-row"><span class="pp-lb-pos">${esc(p.pos || '')}</span><span class="pp-depth-players">${p.G.map((g, i) => nome(g, i, p)).join('<span class="pp-depth-sep">›</span>')}</span></div>`).join('')}</div>`);
    const [off, dif, spe] = D.lati, anni = tutti.some(giovane), da = tutti.some(g => g.arrivedFrom), male = tutti.some(g => g.sal), entra = D.lati.some(l => l.posti.some(p => p.entra > 0));
    if (!tutti.length) { box.innerHTML = ''; return; }
    box._depth = { ctx, tutti };
    box.innerHTML = `<section class="pm-block pp-block nh-cap dc-pagina">${testa('Depth chart', frase(D))}
        <div class="pp-depth-legend">
            ${male ? `<div><span class="pp-depth-legend-lbl">Injured</span><span class="dc-fuori">Out</span><span class="dc-forte">Doubtful</span><span class="dc-dubbio">Questionable</span>${entra ? '<span class="dc-entra">Steps in for the starter</span>' : ''}</div>` : ''}
            ${anni ? `<div><span class="pp-depth-legend-lbl">Drafted</span>${ANNI.map((l, i) => `<span class="pp-depth-legend-item pp-depth-y${i + 1}">${l}</span>`).join('')}<span class="pp-depth-legend-item">4th year or more</span></div>
            <div><span class="pp-depth-legend-lbl">Undrafted</span>${ANNI.map((l, i) => `<span class="pp-depth-udfa pp-depth-u${i + 1}">${l}</span>`).join('')}</div>` : ''}
            ${da ? `<div><span class="pp-depth-legend-lbl">Joined in ${ctx.year}</span><span class="pp-depth-from">previous team</span></div>` : ''}
        </div>
        <div class="pp-starters-grid">${lato(off)}${lato(dif)}</div>
        ${spe.posti.length ? `<div class="pp-depth-special">${lato(spe)}</div>` : ''}
        <p class="pm-note">Starter first, then the backups in order. Tap a name for the player’s card; point at one to see all their spots. ${D.vivo ? 'Order and injuries from ESPN, reserve lists, jerseys and seasons from nflverse: it is today’s chart.' : 'Order by snaps played, from nflverse.'}</p>
    </section>`;
    if (box.dataset.depth) return;
    box.dataset.depth = '1';
    box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]'); if (!b) return;
        const { ctx, tutti } = box._depth, g = tutti.find(x => x.n === b.dataset.n);
        apriScheda(g.r || { name: g.name, jersey: g.jersey, rookieYear: g.rookieYear, yearsExp: g.yearsExp }, ctx);
    });
    // chi copre piu' ruoli: gli altri suoi posti si accendono insieme a questo
    const accendi = (e) => { const n = e.type === 'pointerleave' || e.type === 'focusout' ? null : e.target.closest?.('[data-n]')?.dataset.n; const B = box.querySelectorAll('[data-n]'), piu = n && [...B].filter(x => x.dataset.n === n).length > 1; B.forEach(x => x.classList.toggle('dc-anche', !!piu && x.dataset.n === n)); };
    ['pointerover', 'focusin', 'focusout'].forEach(t => box.addEventListener(t, accendi)); box.addEventListener('pointerleave', accendi);
}
