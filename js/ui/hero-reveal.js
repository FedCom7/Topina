/**
 * Topina League — il logo dei playoff e del Super Bowl nella copertina.
 *
 * Al posto della pillola "Playoffs 2026" c'è il logo vero, a colori, sopra la
 * scritta (il BADGE). La prima volta della giornata ci arriva con un REVEAL:
 * le squadre rimaste in corsa entrano a lame oblique, ognuna col suo miglior
 * giocatore, poi buio, lampo, il logo grande che vola al suo posto.
 *
 * La pillola resta nel DOM, nascosta: da lì `phaseOf` (home-v2.js) legge la
 * fase. Il movimento è WAAPI di sole transform/opacity, come sb-pregame.js.
 *
 * La scena (`.hr-scena`) si mette al montaggio, quando la home è ancora
 * nascosta, ed è trasparente finché non parte. Da quel momento la copertina è
 * senza scritte (`hr-attesa`), come nel caricamento (hero-attesa.js): tornano
 * solo quando il logo vola al suo posto. Finché c'è ed è a schermo il pregame della finale aspetta:
 * `sipariAperti` di sb-pregame.js guarda `.hr-scena.is-vista`.
 */
import { modernLogoSVG } from './sb-logo-moderno.js?v=5';
import { giaVisto, segnaVisto, ridotto, provaReveal } from './hero-attesa.js?v=1';
import { playerImageService } from '../services/player-image-service.js?v=537';

const PASSO = 260;          // fra una lama e la successiva
const TENUTA = 1300;        // a lame tutte entrate, prima del buio
const FOTO_MS = 2500;       // oltre non si aspettano: si parte con quelle arrivate
const SCATTO = 'cubic-bezier(.12,.95,.25,1)';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const attesa = (ms) => new Promise(r => setTimeout(r, ms));
const cognome = (n) => {
    const p = String(n).replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, '').split(' ');
    return p.length > 1 ? p.slice(1).join(' ') : p[0];
};
const coperta = (card) => document.hidden || card.closest('.hv2-wait')
    || document.documentElement.classList.contains('sipario-su')
    || document.querySelector('.nr-overlay, .wr-overlay, .hc-overlay');

let n = 0;
function logoHTML(tema, year) {
    const alt = tema === 'playoffs' ? `Playoffs ${year}` : `Super Bowl Week ${year}`;
    const art = tema === 'playoffs'
        ? '<img src="Logos/nfl-playoffs.png" alt="">'
        : modernLogoSVG({ year, crop: true, idPrefix: `hr${++n}` });
    return `<span class="hr-logo hr-logo--${tema}" role="img" aria-label="${esc(alt)}">${art}</span>`;
}

/**
 * Veste la copertina. `tema` è 'playoffs' o 'superbowl'; `squadre` le squadre
 * da presentare, in ordine: `{ key, name, color, top }`, dove `top` è il
 * giocatore `{ name, pos, nfl }` (senza, la lama porta solo la squadra).
 * `forza` ignora il segnalibro (banco di prova). Restituisce una promessa che
 * si chiude a copertina scoperta.
 */
export async function vestiHero(card, { tema, year, squadre = [], forza = false }) {
    const content = card?.querySelector('.mc-hero-content');
    // il giorno della finale la copertina è il maxischermo: non si tocca (e il
    // reveal per oggi è fatto: lo scheletro non deve più aspettarselo)
    if (card?.classList.contains('sbj-host')) segnaVisto(tema);
    if (!content || card.classList.contains('sbj-host') || card.classList.contains('hr-badge')) return;
    card.classList.add('hr-badge');
    content.insertAdjacentHTML('afterbegin', logoHTML(tema, year));

    if (squadre.length < 2 || ridotto() || (giaVisto(tema) && !forza && !provaReveal())) return;
    card.classList.add('hr-attesa');

    const scena = document.createElement('div');
    scena.className = 'hr-scena is-vista';
    scena.setAttribute('aria-hidden', 'true');
    scena.innerHTML = `
        <div class="hr-lame">${squadre.map(s => `
            <div class="hr-lama" style="--c:${esc(s.color)}">
                <img class="hr-stemma" src="images/filigrana/${esc(s.key)}.webp" alt="">
                ${s.top ? '<img class="hr-foto" alt="">' : ''}
                <div class="hr-nome">${s.top ? `<b>${esc(cognome(s.top.name))}</b>` : ''}<small>${esc(s.name)}</small></div>
            </div>`).join('')}</div>
        <div class="hr-buio"></div>
        <div class="hr-colpo">${logoHTML(tema, year)}</div>
        <div class="hr-lampo"></div>`;
    card.appendChild(scena);

    const foto = Promise.all([...scena.querySelectorAll('.hr-lama')].map(async (lama, i) => {
        const el = lama.querySelector('.hr-foto');
        const p = squadre[i].top;
        if (el) {
            const url = await playerImageService.getPlayerImageUrl(p.name, p.nfl, p.pos, year).catch(() => null);
            if (!url || /fallback/.test(url)) el.remove();
            else { el.src = url; await el.decode().catch(() => el.remove()); }
        }
        await lama.querySelector('.hr-stemma').decode().catch(() => { });
    }));
    // il conto parte adesso: quando la home si scopre di solito è già finito
    const pronte = Promise.race([foto, attesa(FOTO_MS)]);

    // si parte a copertina a schermo e senza sipari sopra; se si è già scesi
    // più in basso si aspetta, e intanto il pregame può partire
    let vista = true;
    const io = new IntersectionObserver((es) => {
        vista = es[es.length - 1].isIntersecting;
        scena.classList.toggle('is-vista', vista);
    }, { threshold: 0.4 });
    let osservata = false;
    for (;;) {
        await attesa(osservata ? 50 : 30);
        if (!card.isConnected || card.classList.contains('sbj-host')) {
            io.disconnect(); scena.remove(); card.classList.remove('hr-attesa');
            if (card.isConnected) segnaVisto(tema);
            return;
        }
        if (coperta(card)) continue;
        // nascosta non ha misure: si osserva solo da quando la home si vede
        if (!osservata) { osservata = true; io.observe(card); continue; }
        if (vista) break;
    }
    io.disconnect();
    scena.classList.add('is-vista');
    await pronte;
    segnaVisto(tema);
    try { await reveal(card, scena, squadre.length); } catch (e) { console.warn('[reveal]', e.message); }
    scena.remove();
    card.classList.remove('hr-volo', 'hr-attesa');
}

async function reveal(card, scena, quante) {
    const $ = (s) => scena.querySelector(s);
    const fine = quante * PASSO + TENUTA;
    scena.classList.add('is-on');
    // il fondo si fa nero dietro le lame, mentre cadono sulla copertina
    scena.animate([{ backgroundColor: 'transparent' }, { backgroundColor: '#050607' }], { duration: quante * PASSO + 300, easing: 'ease-in' });
    scena.querySelectorAll('.hr-lama').forEach((l, i) => {
        l.animate([{ transform: `translateY(${i % 2 ? -104 : 104}%)` }, { transform: 'none' }],
            { duration: 520, delay: i * PASSO, easing: SCATTO, fill: 'backwards' });
        l.querySelector('.hr-foto')?.animate([{ transform: 'translateY(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 560, delay: i * PASSO + 150, easing: SCATTO, fill: 'backwards' });
    });
    $('.hr-buio').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: fine, fill: 'forwards' });
    $('.hr-lampo').animate([{ opacity: 0 }, { opacity: .85, offset: .2 }, { opacity: 0 }], { duration: 420, delay: fine + 380 });
    $('.hr-colpo').animate([{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'none' }],
        { duration: 380, delay: fine + 420, easing: SCATTO, fill: 'forwards' });
    await attesa(fine + 1900);

    // il logo vola al suo posto e la copertina vera si scopre sotto
    const meta = card.querySelector('.mc-hero-content .hr-logo');
    const da = $('.hr-colpo .hr-logo').getBoundingClientRect(), a = meta.getBoundingClientRect();
    const volo = { duration: 700, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'both' };
    card.classList.remove('hr-attesa');
    card.classList.add('hr-volo');   // il contenuto passa davanti alla scena che sfuma
    $('.hr-lame').remove();
    $('.hr-colpo').remove();
    if (a.height) {
        const dx = da.x + da.width / 2 - a.x - a.width / 2, dy = da.y + da.height / 2 - a.y - a.height / 2;
        const anim = meta.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${da.height / a.height})` }, { transform: 'none' }], volo);
        anim.finished.then(() => anim.cancel(), () => { });
    }
    card.querySelectorAll('.mc-wordmark, .mc-tagline').forEach((e, i) =>
        e.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
            { duration: 600, delay: 320 + i * 120, easing: SCATTO, fill: 'backwards' }));
    await scena.animate([{ opacity: 1 }, { opacity: 0 }], volo).finished;
}
