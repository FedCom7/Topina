/**
 * #nfl-college: il college football visto da chi segue la NFL. Il tabellone dei playoff, le quattro conference che
 * contano, e i giocatori che fra qualche mese saranno scelti al draft. Disegni in ui/college.js.
 */
import { stagioneCollege, graduatoria, tabellone, tabelloneDaSemi, conference, settimana, notizieCollege, GRANDI } from '../data/college.js?v=1';
import { logoCfp, tabelloneHTML, fraseTabellone, conferenzaHTML, settimanaHTML } from '../ui/college.js?v=1';
import { prossimoDraft } from '../data/draft-nfl.js?v=1';
import { prospettoHTML } from '../ui/draft-nfl.js?v=1';
import { testa, notizieHTML } from '../ui/hub-nfl.js?v=6';
import { esc } from '../data/player-search-core.js?v=635';

let giro = 0, orologio = 0;
const cap = (dentro, id = '') => `<section class="nh-cap"${id ? ` id="${id}"` : ''}>${dentro}</section>`;

/** Le partite di playoff ancora da giocare coi prospetti che ci vanno in campo. */
function inCampo(T, P) {
    if (!T || T.ipotesi) return [];
    return [...T.primo, ...T.quarti, ...T.semi, T.finale].filter(p => p && !p.finita).sort((a, b) => a.data.localeCompare(b.data)).map(p => ({ p, v: P.filter(x => p.squadre.some(s => s && s.id === x.team?.id)) })).filter(x => x.v.length);
}

function capitoloPlayoff(T, anno) {
    return `<div class="cf-testata">${logoCfp()}${testa('College Football Playoff', fraseTabellone(T, anno))}</div>` + tabelloneHTML(T) + '<p class="pm-note">Seeds 1 to 4 skip the first round. The number on each pennant is the seed. Times are Italian.</p>';
}

export async function initNflCollege() {
    const section = document.getElementById('nfl-college'); if (!section) return;
    const mio = ++giro, anno = stagioneCollege(), vivo = () => mio === giro && section.classList.contains('active');
    clearInterval(orologio);
    section.innerHTML = '<div class="section-inner"><div class="loading-state"><div class="spinner"></div></div></div>';
    const [G, C, N, sett, notizie] = await Promise.all([graduatoria(), conference(anno).catch(() => []), prossimoDraft(), settimana().catch(() => []), notizieCollege()]);
    const T = await tabellone(anno, G).catch(() => null) || (G && G.anno === anno && tabelloneDaSemi(G));
    if (mio !== giro) return;
    const rank = new Map((G?.righe || []).map(r => [r.id, r.rank])), P = N?.prospetti || [], campo = inCampo(T, P);
    const grandi = GRANDI.map(([id, n]) => [C.find(c => c.id === id), n]).filter(([c]) => c), altre = C.filter(c => !GRANDI.some(([id]) => id === c.id));
    const cap4 = grandi.map(([c, n]) => [n, c.righe.filter(t => rank.has(t.id)).length]).sort((a, b) => b[1] - a[1])[0];
    section.innerHTML = `<div class="section-inner cf-pagina"><header class="rv-apri"><div><a class="nh-vai" href="#players">‹ NFL Hub</a><h1 class="section-title">College Football</h1>
        <p>Where the next NFL stars are playing now: the road to the national title, the conferences that matter and the names to learn before the draft.</p></div></header>
        ${T ? cap(capitoloPlayoff(T, anno), 'cf-playoff') : ''}
        ${sett.length ? cap(testa('This week', 'The games with ranked teams, biggest first.') + settimanaHTML(sett)) : ''}
        ${P.length ? cap(testa('Future pros', campo.length ? 'These prospects still have a playoff game to play.' : `The top names for the ${N.anno} NFL Draft.`, { comandi: `<a class="nh-vai" href="#nfl-draft">All ${P.length} prospects ›</a>` })
            + (campo.length ? campo.map(({ p, v }) => `<h3 class="nh-sotto">${esc(p.squadre.map(s => s?.nome || 'to be decided').join(' v '))}</h3><ol class="df-lista">${v.slice(0, 6).map(x => prospettoHTML(x)).join('')}</ol>`).join('') + '<h3 class="nh-sotto">The top ten overall</h3>' : '')
            + `<ol class="df-lista">${P.slice(0, 10).map(x => prospettoHTML(x)).join('')}</ol>`) : ''}
        ${grandi.length ? cap(testa('Conferences', cap4?.[1] ? `The ${cap4[0]} has ${cap4[1]} of the 25 ranked teams.` : 'The four that send the most players to the NFL.')
            + `<div class="cf-confs">${grandi.map(([c, n]) => conferenzaHTML(c, rank, n)).join('')}</div>${altre.length ? `<details class="cf-altre"><summary>The other ${altre.length} conferences</summary><div class="cf-confs">${altre.map(c => conferenzaHTML(c, rank)).join('')}</div></details>` : ''}
            <p class="pm-note">The number next to a name is the ${G?.cfp ? 'playoff committee' : 'AP'} ranking. Conference record first, full record second.</p>`) : ''}
        ${notizie.length ? cap(testa('News', 'The latest from campus.') + notizieHTML(notizie)) : ''}
        ${!T && !C.length && !P.length ? '<p class="empty-state-text">College data is not available right now. Try again in a minute.</p>' : ''}
        <p class="pm-note">Scores, standings, rankings and prospects: ESPN.</p></div>`;
    // mentre si gioca il tabellone segue le partite; a pagina chiusa o nascosta non si chiede niente
    orologio = setInterval(async () => {
        if (!vivo()) return clearInterval(orologio);
        if (document.hidden) return;
        const X = await tabellone(anno, G).catch(() => null), box = document.getElementById('cf-playoff');
        if (X && box && vivo()) box.innerHTML = capitoloPlayoff(X, anno);
    }, 45e3);
}
