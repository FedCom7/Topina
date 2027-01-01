/**
 * #nfl-draft/{anno?}: il draft NFL. Senza anno apre il prossimo: l'ordine del primo giro se la stagione finisse
 * oggi e la graduatoria dei prospetti. Nei giorni del draft la stessa pagina segue le scelte dal vivo (ESPN, ogni
 * 15 secondi). Con un anno, la classe di allora e che cosa e' diventata. Disegni in ui/draft-nfl.js.
 */
import { prossimoDraft, classe, draftEspn, famiglia, FAMIGLIE, DOVE } from '../data/draft-nfl.js?v=1';
import { ordineHTML, fraseOrdine, senzaPrima, magliaHTML, righeHTML, prospettoHTML, maglia } from '../ui/draft-nfl.js?v=1';
import { testa, nick } from '../ui/hub-nfl.js?v=6';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=3';
import { esc } from '../data/player-search-core.js?v=635';

const OGNI = 15e3, elenco = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`);
let giro = 0, orologio = 0;
const cap = (html) => `<section class="nh-cap">${html}</section>`;
const filtri = (su) => `<div class="an-avg-toggle df-filtri" role="group" aria-label="Position">${['', ...FAMIGLIE].map(f => `<button type="button" class="an-avg-pill${f === su ? ' active' : ''}" data-fam="${f}" aria-pressed="${f === su}">${f || 'All'}</button>`).join('')}</div>`;

/** I giri di una classe: il primo in maglia, gli altri in righe. */
function giriHTML(v, fam) {
    const mie = fam ? v.filter(p => famiglia(p.pos) === fam) : v, per = new Map();
    for (const p of mie) per.set(p.giro, [...(per.get(p.giro) || []), p]);
    return [...per].map(([g, x]) => `<h3 class="nh-sotto">Round ${g}</h3>${g === 1 ? `<ol class="df-rack">${x.map(magliaHTML).join('')}</ol>` : righeHTML(x)}`).join('') || '<p class="pm-note">Nobody at this position.</p>';
}

function classeHTML(v, anno) {
    const hof = v.filter(p => p.hof), pb = v.filter(p => p.pb), prima = v[0];
    const frase = hof.length ? `${hof.length} ${hof.length === 1 ? 'player' : 'players'} from this class made the Hall of Fame.` : pb.length ? `${pb.length} of ${v.length} picks have made a Pro Bowl.` : `${prima.nome} went first, to the ${nick(prima.team)}.`;
    // i colpi: dal quarto giro in poi, chi e' arrivato piu' in alto
    const colpi = v.filter(p => p.giro >= 4 && p.pb).sort((a, b) => b.hof - a.hof || b.ap - a.ap || b.pb - a.pb).slice(0, 6);
    return cap(testa(`The ${anno} draft`, frase, { comandi: filtri('') }) + `<div data-giri>${giriHTML(v, '')}</div>`)
        + (colpi.length ? cap(testa('The steals', `Found in round ${Math.min(...colpi.map(p => p.giro))} or later.`) + `<ol class="df-rack df-rack--pochi">${colpi.map(magliaHTML).join('')}</ol>`) : '');
}

function prospettiHTML(P, fam) { return `<ol class="df-lista">${P.filter(p => !fam || famiglia(p.pos) === fam).slice(0, fam ? 40 : 32).map(p => prospettoHTML(p)).join('')}</ol>`; }

function prossimoHTML(N) {
    const d = DOVE[N.anno], giorni = d ? Math.ceil((Date.parse(`${d.da}T20:00:00-04:00`) - Date.now()) / 864e5) : 0, O = N.ordine?.righe, senza = O ? senzaPrima(O) : [];
    const qb = N.prospetti.filter(p => p.pos === 'QB' && p.rank <= 32).length;
    return `${d ? `<p class="df-quando"><b>${giorni > 0 ? `${giorni} ${giorni === 1 ? 'day' : 'days'} to go` : 'Draft week'}</b> ${esc(d.quando)}, ${esc(d.citta)}</p>` : ''}
        ${O ? cap(testa(N.ordine.chiusa ? 'First-round order' : 'If the season ended today', fraseOrdine(O)) + ordineHTML(O) + `<p class="pm-note">${senza.length ? `No first-round pick right now: ${esc(elenco(senza))}. ` : ''}Teams out of the playoffs pick first, worst record first; on equal records, the easier schedule goes first. Playoff teams follow as they are knocked out. Updated every morning.</p>`) : ''}
        ${N.prospetti.length ? cap(testa('The prospects', `${N.prospetti[0].nome} leads ESPN’s board. ${qb ? `${qb === 1 ? 'One quarterback is' : `${qb} quarterbacks are`} in the top 32.` : ''}`, { comandi: filtri('') }) + `<div data-prosp>${prospettiHTML(N.prospetti, '')}</div><p class="pm-note">ESPN’s ranking of ${N.prospetti.length} players, with their college stats. Tap a name for the scouting report. The list changes until the draft, and some juniors may go back to school.</p>`) : ''}`;
}

/** Il draft in corso: chi e' sul tavolo, le ultime scelte, i migliori rimasti. */
function vivoHTML(L, N) {
    const fatte = L.scelte.filter(s => s.nome), s = L.sulTavolo, prese = new Set(fatte.map(x => x.nome)), liberi = (N?.prospetti || []).filter(p => !prese.has(p.nome)).slice(0, 8);
    return (s ? `<section class="df-tavolo">${maglia(s.team, s.n)}<div><p>${L.stato === 'in' ? 'On the clock' : 'Up next'}</p><h2>${esc(nick(s.team))}</h2><p>Round ${s.giro}, pick ${s.n}${s.nota ? `. ${esc(s.nota)}` : ''}</p></div></section>` : '')
        + (fatte.length ? cap(testa('Just in', `${fatte.at(-1).nome} to the ${nick(fatte.at(-1).team)}.`) + `<ol class="df-rack df-rack--pochi">${fatte.slice(-6).reverse().map(magliaHTML).join('')}</ol>`) : '')
        + (liberi.length && s ? cap(testa('Best available', 'The top names still waiting for a call.') + `<ol class="df-lista">${liberi.map(p => prospettoHTML(p)).join('')}</ol>`) : '')
        + cap(testa('Every pick', `${fatte.length} of ${L.scelte.length} picks are in.`) + giriHTML(L.scelte.filter(x => x.nome || x.giro === (s?.giro ?? 0)), ''));
}

export async function initNflDraft() {
    const section = document.getElementById('nfl-draft'); if (!section) return;
    const mio = ++giro; clearInterval(orologio);
    section.innerHTML = '<div class="section-inner"><div class="loading-state"><div class="spinner"></div></div></div>';
    const N = await prossimoDraft(), prossimo = N?.anno || new Date().getFullYear(), chiesto = +location.hash.split('/')[1] || prossimo;
    const anni = Array.from({ length: prossimo - (N?.dal || 1980) + 1 }, (_, i) => prossimo - i), anno = anni.includes(chiesto) ? chiesto : prossimo;
    const futuro = anno === prossimo, [v, L0] = await Promise.all([futuro ? null : classe(anno), futuro ? draftEspn(anno).catch(e => (console.warn('[draft espn]', e.message), null)) : null]);
    if (mio !== giro) return;
    let L = L0;
    const live = () => L && L.scelte.length && L.stato !== 'pre';
    section.innerHTML = `<div class="section-inner df-pagina"><header class="rv-apri"><div><a class="nh-vai" href="#players">‹ NFL Hub</a><h1 class="section-title">NFL Draft ${anno}</h1>
        <p>${futuro ? 'Who picks when, and who they can pick. During the draft this page follows every pick live.' : 'Who went where, and what they became.'}</p></div>${pickDropdownHTML('df-anno', anni.map(a => ({ value: a, label: a === prossimo ? `${a}, next` : String(a) })), anni.indexOf(anno))}</header><div data-corpo></div>
        <p class="pm-note">${futuro ? 'Prospects and live picks: ESPN. Results: nflverse. Traded picks checked by hand on January 1, 2027.' : 'Picks and honors: nflverse and Pro Football Reference.'}</p></div>`;
    const corpo = section.querySelector('[data-corpo]');
    const disegna = () => {
        if (!futuro) corpo.innerHTML = v ? classeHTML(v, anno) : '<p class="empty-state-text">This draft is not available right now. Try again in a minute.</p>';
        else if (live()) corpo.innerHTML = vivoHTML(L, N);
        else {
            // appena ESPN pubblica le scelte vere, l'ordine e' quello
            const vere = L?.scelte.filter(s => s.giro === 1 && s.team), rec = new Map((N?.ordine?.righe || []).map(r => [r.da || r.di, r.rec]));
            corpo.innerHTML = N ? prossimoHTML(vere?.length >= 30 ? { ...N, ordine: { chiusa: true, righe: vere.map(s => ({ di: s.team, da: null, rec: rec.get(s.team) || '' })) } } : N) : '<p class="empty-state-text">The next draft is not available right now. Try again in a minute.</p>';
        }
    };
    disegna();
    bindPickDropdown(section, (_, a) => { location.hash = +a === prossimo ? 'nfl-draft' : `nfl-draft/${a}`; });
    section.onclick = (e) => {
        const b = e.target.closest('[data-fam]'); if (!b) return;
        const f = b.dataset.fam, giri = section.querySelector('[data-giri]'), pr = section.querySelector('[data-prosp]');
        b.parentElement.querySelectorAll('[data-fam]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
        if (giri && v) giri.innerHTML = giriHTML(v, f);
        if (pr && N) pr.innerHTML = prospettiHTML(N.prospetti, f);
    };
    // si guarda ESPN solo a ridosso del draft: prima il file della mattina basta
    const d = DOVE[anno], vicino = futuro && (L?.stato === 'in' || (d && Date.now() > Date.parse(d.da) - 864e5 && Date.now() < Date.parse(d.a) + 2 * 864e5));
    if (!vicino) return;
    orologio = setInterval(async () => {
        if (mio !== giro || !section.classList.contains('active')) return clearInterval(orologio);
        if (document.hidden) return;
        const X = await draftEspn(anno).catch(() => null);
        if (!X || mio !== giro || !section.classList.contains('active')) return;
        const firma = (x) => `${x?.stato}${x?.scelte.filter(s => s.nome).length}${x?.sulTavolo?.team}`;
        if (firma(X) === firma(L)) return;
        L = X; disegna();
        if (X.stato === 'post') clearInterval(orologio);
    }, OGNI);
}
