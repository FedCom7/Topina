/**
 * League History (CSS `.sl-*`): il muro degli stendardi in cima, poi una scena per
 * stagione nel colore del campione. I conti in js/data/storia-lega.js.
 */
import { arrivo, filo, racconto, stagioneChiusa } from '../data/storia-lega.js?v=5';
import { fetchFantasyData, SEASONS, teamAbbr } from '../data.js?v=601';
import { TEAM_KEYS, TEAM_LOGOS, teamPaletteVars } from '../data/team-config.js?v=539';
import { playerImageService } from '../services/player-image-service.js?v=538';
import { cascoSVG } from './casco-svg.js?v=19';
import { sbEdition, toRoman } from './sb-logo-svg.js?v=15';
import { logoSB, marchioHTML } from './teca.js?v=5';
import { contaSu, esc } from './regia-scene.js?v=30';

const k = (nome) => TEAM_KEYS[nome];
const n1 = (v) => v.toFixed(1);
const nome = (n) => `<span class="cl-lungo">${n}</span><span class="cl-corto">${teamAbbr(n)}</span>`;
// il contorno per differenza: tratto meno riempimento, o nel 4 si vedono i pezzi
// sovrapposti di cui e' fatta la cifra
const contorno = (y) => `<svg class="sl-num" viewBox="0 0 268 86" aria-hidden="true"><mask id="sl-n${y}" maskUnits="userSpaceOnUse" x="0" y="0" width="268" height="86"><text x="2" y="80" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round">${y}</text><text x="2" y="80" fill="#000">${y}</text></mask><rect width="268" height="86" fill="#fff" mask="url(#sl-n${y})"/></svg>`;
const campione = (y) => `<svg class="sl-champion" viewBox="0 0 530 84" aria-hidden="true"><mask id="sl-c${y}" maskUnits="userSpaceOnUse" x="0" y="0" width="530" height="84"><text x="265" y="78" text-anchor="middle" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round">CHAMPION</text><text x="265" y="78" text-anchor="middle" fill="#000">CHAMPION</text></mask><rect width="530" height="84" fill="#fff" mask="url(#sl-c${y})"/></svg>`;
// MVP in verticale sul lato sinistro delle due card, dal basso in su. Per la finale la
// riga prima porta il numero dell'edizione.
const verticale = (id, sopra = '') => {
    const w = sopra ? 132 : 84;
    const t = (a) => `${sopra ? `<text class="is-sopra" transform="translate(41 221) rotate(-90)" ${a}>${sopra}</text>` : ''}<text transform="translate(${w - 4} 113) rotate(-90)" text-anchor="middle" ${a}>MVP</text>`;
    return `<svg class="sl-mvp${sopra ? ' is-finale' : ''}" viewBox="0 0 ${w} 226" aria-hidden="true"><mask id="sl-m${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="226">${t('fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"')}${t('fill="#000"')}</mask><rect width="${w}" height="226" fill="#fff" mask="url(#sl-m${id})"/></svg>`;
};
const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// I teli appesi in alto allo stadio, sul modello di quelli dei Patriots (foto data
// dall'utente): telo scuro della divisa, filetto, logo, scritte, faretti.
const telo = (y, i, dentro, classe = '') => `<span class="sl-telaio" style="--n:${i}"><span class="sl-stoffa${classe}">${dentro}<span class="sl-telo-logo">${logoSB(y, 'muro')}</span>`;
const stendardo = (s, i) => `<button type="button" class="sl-telo" data-vai="${s.year}" data-k="${k(s.campione.nome)}" style="${teamPaletteVars(k(s.campione.nome))}" aria-label="${s.year}: ${s.campione.nome}, Super Bowl ${toRoman(sbEdition(s.year))} champion">
    ${telo(s.year, i, `<img src="${TEAM_LOGOS[s.campione.nome]}" alt=""><span class="sl-telo-nome">${s.campione.nome}</span>`)}<span class="sl-telo-nome">League champions</span><b>${s.year}</b></span></span></button>`;
const prossimo = (y, i) => `<div class="sl-telo is-vuoto">${telo(y, i, '')}<span class="sl-telo-nome">Up for grabs</span><b>${y}</b></span></span></div>`;

function stella(p, etichetta, sotto, anno, scritta = '') {
    return `<div class="ss-stella" style="${teamPaletteVars(k(p.di))}">${marchioHTML(k(p.di))}${scritta}
        <img data-foto data-anno="${anno}" data-nome="${esc(p.name)}" data-nfl="${esc(p.nfl)}" data-pos="${esc(p.pos)}" src="images/fallback-player.svg" alt="">
        <div><small>${etichetta}</small><strong>${esc(p.name)}</strong><b>${n1(p.pts)}</b><small>${esc(sotto)}</small></div></div>`;
}

/** Record, punti fatti e subiti: della regular season o delle due partite di playoff. */
const punti = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const numeri = (r) => `<dl><div><dt>Record</dt><dd>${r.w}–${r.l}</dd></div>${[['Points for', r.pf], ['Points against', r.pa]].map(([t, v]) => `<div><dt>${t}</dt><dd>${punti(v)}</dd></div>`).join('')}</dl>`;

/** Le quattro squadre in ordine d'arrivo: a fine regular season o dopo i playoff. */
function tabella(s, playoff) {
    const righe = playoff ? s.righe : [...s.righe].sort((a, b) => a.seme - b.seme);
    const mossa = (r) => { const d = r.seme - r.posto; return d ? `<em class="${d > 0 ? 'is-su' : 'is-giu'}"><span class="cl-lungo">${d > 0 ? 'Up' : 'Down'} </span>${Math.abs(d)}</em>` : '<em>=</em>'; };
    return `<div class="sl-tab${playoff ? ' is-playoff' : ''}"${playoff ? '' : ' hidden'}><ol aria-label="${playoff ? 'After the playoffs' : 'Regular season'}">${righe.map((r, i) => `
        <li style="${teamPaletteVars(k(r.nome))};--i:${i}">${playoff ? marchioHTML(k(r.nome)) + (i ? '' : campione(s.year)) : ''}<svg class="sl-posto is-${i + 1}" viewBox="0 0 44 50" aria-hidden="true"><mask id="sl-p${s.year}${+playoff}${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="44" height="50"><text x="22" y="43" text-anchor="middle" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round">${i + 1}</text><text x="22" y="43" text-anchor="middle" fill="#000">${i + 1}</text></mask><rect width="44" height="50" fill="currentColor" mask="url(#sl-p${s.year}${+playoff}${i})"/></svg>
            <img src="${TEAM_LOGOS[r.nome]}" alt=""><strong>${nome(r.nome)}</strong>${playoff ? mossa(r) : ''}${numeri(playoff ? r.post : r.reg)}</li>`).join('')}</ol></div>`;
}

function scena(s, prima) {
    const c = s.campione, f = s.finalista, ed = toRoman(sbEdition(s.year)), tag = s.link ? 'a' : 'div';
    const lato = (r, i) => `<div class="sl-lato${i ? ' is-persa' : ''}"><div class="sl-casco">${cascoSVG(k(r.nome), `sl-${s.year}-${i}`, i ? 'sinistra' : 'destra')}</div><strong>${nome(r.nome)}</strong><b data-conta="${s.punti[i]}">${n1(s.punti[i])}</b></div>`;
    return `<article class="sl-anno" id="stagione-${s.year}" data-anno="${s.year}" style="${teamPaletteVars(k(c.nome))}">
        <p class="sl-filo">${filo(s, prima)}</p>
        <div class="sl-hero">${marchioHTML(k(c.nome))}
            <div class="sl-chi">${contorno(s.year)}
                <h2><small>Super Bowl ${ed} champion</small><a href="#team-${k(c.nome)}">${c.nome}</a></h2>
                <p>${racconto(s)}</p></div>
            <${tag} class="sl-finale"${s.link ? ` href="${s.link}" aria-label="Open Super Bowl ${ed} in the Game Center"` : ''}>
                <div class="sl-sb">${logoSB(s.year, 'scena')}</div>${lato(c, 0)}${lato(f, 1)}
                ${s.link ? '<span class="sl-apri">See the game ›</span>' : ''}</${tag}>
        </div>
        <section class="sl-corsa"><h3>Final standings</h3><p class="cl-risposta">${arrivo(s)}</p><div class="an-avg-toggle sl-scelta" role="group" aria-label="Which standings"><button type="button" class="an-avg-pill" aria-pressed="false" data-cl="0">Regular season</button><button type="button" class="an-avg-pill active" aria-pressed="true" data-cl="1">After the playoffs</button></div>${tabella(s, false)}${tabella(s, true)}</section>
        <div class="ss-stelle sl-stelle">${[
        s.mvp && stella(s.mvp, 'Season MVP', `${s.mvp.pos}, regular season points`, s.year, verticale(`${s.year}r`)),
        s.sbMvp && stella(s.sbMvp, 'Super Bowl MVP', s.sbMvp.riga, s.year, verticale(`${s.year}s`, `SB ${toRoman(sbEdition(s.year))}`)),
        s.prova && stella(s.prova, `Best game, week ${s.prova.w}`, s.prova.riga, s.year)].filter(Boolean).join('')}</div>
    </article>`;
}

/**
 * Tutte le stagioni concluse. Se Firebase non risponde vale l'archivio del sito; se
 * manca anche quello si lancia un errore: con una stagione in meno titoli, strisce e
 * "Up for grabs" racconterebbero una storia falsa.
 */
export async function caricaStoria() {
    const { getHonorsBundle } = await import('../data/honors.js?v=731');
    const tutte = await Promise.all(SEASONS.map(async (y) => {
        const d = await fetchFantasyData(y).catch(() => null)
            || await fetch(`data/fantasy/fantasy_data_${y}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null);
        if (!d?.weeks) throw new Error(`Season ${y} did not load`);
        return stagioneChiusa(d, y, await getHonorsBundle(y).catch(() => null));
    }));
    return tutte.filter(Boolean).sort((a, b) => a.year - b.year);
}

/** `stagioni`: di stagioneChiusa, dalla piu' vecchia. Restituisce chi ferma tutto. */
export function montaStoria(box, stagioni) {
    const nuove = [...stagioni].reverse(), dopo = String(+nuove[0].year + 1);
    box.innerHTML = `<div class="sl">
        <div class="sl-muro" style="--tot:${stagioni.length + 1}">${stagioni.map(stendardo).join('')}${prossimo(dopo, stagioni.length)}</div>
        ${nuove.map((s, i) => scena(s, stagioni.slice(0, stagioni.length - 1 - i))).join('')}</div>`;
    // sotto i 1000px il muro scorre: si apre sugli ultimi
    const muro = box.querySelector('.sl-muro');
    muro.scrollLeft = muro.scrollWidth;
    // le due classifiche stanno nello stesso posto: se ne vede una alla volta
    box.querySelectorAll('.sl-scelta').forEach(g => g.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cl]'); if (!b) return;
        g.querySelectorAll('[data-cl]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
        g.parentElement.querySelectorAll('.sl-tab').forEach((t, i) => { t.hidden = i !== +b.dataset.cl; });
    }));
    muro.addEventListener('click', (e) => {
        const b = e.target.closest('[data-vai]'); if (!b) return;
        const el = box.querySelector(`#stagione-${b.dataset.vai}`);
        scrollTo({ top: el.getBoundingClientRect().top + scrollY - 84, behavior: fermo() ? 'instant' : 'smooth' });
    });
    // le foto si chiedono solo avvicinandosi: sono ventuno
    const foto = new IntersectionObserver((v) => v.forEach(async (x) => {
        if (!x.isIntersecting) return;
        const i = x.target; foto.unobserve(i);
        const url = await playerImageService.getPlayerImageUrl(i.dataset.nome, i.dataset.nfl, i.dataset.pos, i.dataset.anno).catch(() => null);
        if (url) { i.onerror = () => { i.onerror = null; i.src = 'images/fallback-player.svg'; }; i.src = url; }
    }), { rootMargin: '600px' });
    box.querySelectorAll('img[data-foto]').forEach(i => foto.observe(i));
    if (fermo()) return () => { foto.disconnect(); };
    // ogni pezzo parte quando si vede: i caschi si scontrano, le righe entrano
    box.firstElementChild.classList.add('is-mossa');
    const io = new IntersectionObserver((v) => v.forEach((x) => {
        if (!x.isIntersecting) return;
        io.unobserve(x.target); x.target.classList.add('is-viva');
        x.target.querySelectorAll('[data-conta]').forEach(b => contaSu(b, 420, 1100));
    }), { threshold: .3 });
    box.querySelectorAll('.sl-muro, .sl-hero, .sl-corsa').forEach(e => io.observe(e));
    return () => { io.disconnect(); foto.disconnect(); };
}
