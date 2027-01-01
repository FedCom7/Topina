/**
 * #nfl-rosters: i titolari di tutte e 32 le squadre in un colpo d'occhio, per reparto o un ruolo alla volta.
 * Il file e' della mattina; gli infortuni si aggiornano dal vivo. Disegni in ui/rose-nfl.js.
 */
import { schieratiHTML, ruoloHTML, fraseRose, finestraHTML, RUOLI } from '../ui/rose-nfl.js?v=1';
import { testa } from '../ui/hub-nfl.js?v=6';

let dati = null, giro = 0;
const scelta = { vista: 'offense', conf: '' };   // vale finche' il sito resta aperto

function carica() {
    return dati ??= (async () => {
        const [D, I] = await Promise.all([
            fetch('data/nfl/starters.json').then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status)))),
            fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries', { signal: AbortSignal.timeout(6000) }).then(r => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (I?.injuries?.length) {
            const st = new Map(I.injuries.flatMap(t => t.injuries || []).map(x => [x.athlete?.links?.map(l => l.href.match(/\/id\/(\d+)/)?.[1]).find(Boolean), x.status]));
            // chi non e' piu' nell'elenco di oggi e' guarito; le liste della rosa (IR, practice squad) restano
            for (const [id, g] of Object.entries(D.giocatori)) { const ora = st.get(id); if (ora) g[4] = ora === 'Active' ? '' : ora; else if (/questionable|doubtful|day-to-day|^out$/i.test(g[4])) g[4] = ''; }
        }
        return D;
    })().catch(e => { dati = null; console.warn('[rose nfl]', e.message); return null; });
}

const pillole = (v, attr, su) => v.map(([k, n]) => `<button type="button" class="an-avg-pill${k === su ? ' active' : ''}" data-${attr}="${k}" aria-pressed="${k === su}">${n}</button>`).join('');

export async function initNflRosters() {
    const section = document.getElementById('nfl-rosters'); if (!section) return;
    const mio = ++giro;
    section.innerHTML = '<div class="section-inner"><div class="loading-state"><div class="spinner"></div></div></div>';
    const D = await carica(); if (mio !== giro) return;
    if (!D) { section.innerHTML = '<div class="section-inner"><a class="nh-vai" href="#players">‹ NFL Hub</a><p class="empty-state-text">The lineups are not available right now. Try again in a minute.</p></div>'; return; }
    section.innerHTML = `<div class="section-inner rn-pagina"><header class="rv-apri"><div><a class="nh-vai" href="#players">‹ NFL Hub</a><h1 class="section-title">Starting Lineups</h1>
        <p>Who starts for all 32 teams, lined up on the field. Tap a player to see who is behind him.</p></div></header>
        <section class="nh-cap">${testa(`${D.stagione} season`, fraseRose(D))}<div class="rn-comandi"><div class="an-avg-toggle" role="group" aria-label="Unit" data-zona="reparto"></div><div class="an-avg-toggle" role="group" aria-label="One position" data-zona="ruolo"></div><div class="an-avg-toggle" role="group" aria-label="Conference" data-zona="conf"></div></div>
        <p class="rn-legenda"><span class="is-dubbio">Questionable</span><span class="is-fuori">Starter out: his backup is on the field</span></p><div data-rn-corpo></div>
        <p class="pm-note">A dashed circle is the nickel corner: he comes on for a linebacker or a lineman against three receivers. Depth charts and injuries: ESPN. Lineups refresh every morning, injuries every time you open the page. Teams set their own depth chart, so game-day lineups can differ.</p></section>
        <dialog class="rn-dialogo"></dialog></div>`;
    const $ = (s) => section.querySelector(s), dlg = $('.rn-dialogo');
    const disegna = () => {
        const { vista, conf } = scelta;
        $('[data-zona="reparto"]').innerHTML = pillole([['offense', 'Offense'], ['defense', 'Defense'], ['special', 'Special teams']], 'vista', vista);
        $('[data-zona="ruolo"]').innerHTML = pillole(Object.keys(RUOLI).map(k => [k, k]), 'vista', vista);
        $('[data-zona="conf"]').innerHTML = pillole([['', 'All'], ['AFC', 'AFC'], ['NFC', 'NFC']], 'conf', conf);
        $('[data-rn-corpo]').innerHTML = RUOLI[vista] ? ruoloHTML(D, vista, conf) : schieratiHTML(D, vista, conf);
    };
    disegna();
    section.onclick = (e) => {
        if (e.target === dlg || e.target.closest('[data-chiudi], .rn-dialogo a')) return dlg.close();
        const b = e.target.closest('button'); if (!b) return;
        const k = b.dataset.vista != null ? 'vista' : b.dataset.conf != null ? 'conf' : '';
        if (k) { scelta[k] = b.dataset[k]; disegna(); $(`[data-${k}="${scelta[k]}"]`)?.focus({ preventScroll: true }); }
        else if (b.dataset.rn) { dlg.innerHTML = finestraHTML(D, ...b.dataset.rn.split('/')); dlg.showModal(); }
    };
}
