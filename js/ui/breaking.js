/**
 * "Breaking": come si mostra un record appena caduto. La stessa grafica da
 * notiziario in tre posti — la card della home, la riga del Final Whistle, la
 * striscia del Live — e il sottopancia che entra nel Live nel momento in cui
 * succede. I conti stanno in data/record-battuti.js.
 */
import { titoloRecord, valoreRecord, chiRecord, squadreRecord } from '../data/record-battuti.js?v=4';
import { TEAM_LOGOS, TEAM_PALETTE } from '../data/team-config.js?v=539';
import { playerImageService } from '../services/player-image-service.js?v=538';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const FALLBACK = 'images/fallback-player.svg';

const chi = (e) => (e.ambito === 'team' ? e.nuovo.team : e.nuovo.player);
const colore = (e) => TEAM_PALETTE[squadreRecord(e)[0]]?.identity || '#444';

function figura(e) {
    const logo = encodeURI(TEAM_LOGOS[e.nuovo.team] || '');
    if (e.ambito === 'team') return logo ? `<img class="bk-foto bk-foto--logo" src="${esc(logo)}" alt="">` : '';
    return `<img class="bk-foto" src="${FALLBACK}" alt="" data-bk-foto data-n="${esc(e.nuovo.player)}" data-t="${esc(e.nuovo.nfl)}" data-p="${esc(e.nuovo.pos)}" data-y="${e.season}">`;
}

/** Sotto il nome: di chi e' in lega e, se la notizia e' di una partita, contro chi. */
function sotto(e) {
    if (e.ambito === 'team') return e.nuovo.contro ? `def. ${e.nuovo.contro}` : '';
    return `${e.nuovo.pos}${e.nuovo.nfl ? ` · ${e.nuovo.nfl}` : ''} · ${e.nuovo.team}`;
}

const vecchioHTML = (e) => `<span class="bk-old">Old record <b>${valoreRecord(e.vecchio)}</b> ${esc(chiRecord(e, e.vecchio))}</span>`;

/** Una notizia. `grande`: quella d'apertura della card di home. */
export function notiziaHTML(e, { grande = false } = {}) {
    return `
    <article class="bk-item${grande ? ' bk-item--big' : ''}" style="--bk-c:${colore(e)}">
        <span class="bk-fig">${figura(e)}</span>
        <span class="bk-txt">
            <span class="bk-tit">${esc(titoloRecord(e))}</span>
            <b class="bk-chi">${esc(chi(e))}</b>
            <span class="bk-sub">${esc(sotto(e))}</span>
            ${vecchioHTML(e)}
        </span>
        <b class="bk-num">${valoreRecord(e.nuovo)}</b>
    </article>`;
}

/** La targa rossa in testa. `coda` dice quando, o che i numeri sono in corso. */
export const targaHTML = (coda = '') => `
    <header class="bk-targa"><b>Breaking</b><span>League record${coda ? ` · ${esc(coda)}` : ''}</span></header>`;

/** Le foto, dalla stessa fonte del resto del sito. */
export function idrataNotizie(root) {
    root?.querySelectorAll('img[data-bk-foto]').forEach(img => {
        img.onerror = () => { img.onerror = null; img.src = FALLBACK; };
        playerImageService.getPlayerImageUrl(img.dataset.n, img.dataset.t, img.dataset.p, img.dataset.y)
            .then(u => { if (u) img.src = u; }).catch(() => {});
    });
}

/* ─── Il sottopancia del Live ───────────────────────────────────────── */

const coda = [];
let inOnda = null;
const DURATA_MS = 9000;

/** Mette in onda una notizia; se ce n'e' gia' una, aspetta il suo turno. */
export function mandaInOnda(e) {
    coda.push(e);
    if (!inOnda) prossima();
}

function prossima() {
    const e = coda.shift();
    if (!e) return;
    const el = document.createElement('div');
    el.className = 'bk-onda';
    el.setAttribute('role', 'status');
    el.innerHTML = `${targaHTML('live')}${notiziaHTML(e)}`;
    inOnda = el;
    document.body.appendChild(el);
    idrataNotizie(el);
    const via = () => {
        if (inOnda !== el) return;
        clearTimeout(t);
        inOnda = null;
        el.classList.add('is-out');
        setTimeout(() => { el.remove(); prossima(); }, 400);
    };
    const t = setTimeout(via, DURATA_MS);
    el.addEventListener('click', via);
}

/** Uscendo dal Live le notizie in attesa non inseguono chi guarda altro. */
export function fermaOnda() {
    coda.length = 0;
    inOnda?.remove();
    inOnda = null;
}
