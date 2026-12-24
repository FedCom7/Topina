/**
 * Pagina squadra NFL, linguetta News: in apertura il pezzo piu' fresco sulla squadra, sotto gli
 * altri che la riguardano, in fondo i pezzi di lega che la citano fra tante. CSS `.nw-*`.
 */
import { testa, nick, logoNfl } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';

const quando = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 6e4); return !Number.isFinite(m) ? '' : m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : m < 2880 ? 'Yesterday' : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const TIPO = { Media: 'Video', Recap: 'Game recap', Preview: 'Game preview' };
// i pezzi d'agenzia cominciano con "— "
const pulito = (t) => String(t || '').replace(/^\s*—\s*/, '');

export function notizieSquadra(news, abbr) {
    const v = (news || []).filter(n => n.headline && n.link).sort((a, b) => Date.parse(b.published) - Date.parse(a.published)).map(n => ({ ...n }));
    if (!v.length) return '';
    const sue = v.filter(n => n.squadre > 0 && n.squadre <= 2), lega = v.filter(n => !sue.includes(n));
    // l'apertura e' un articolo con una foto vera, non piu' vecchio di una settimana rispetto all'ultima notizia
    const apre = sue.find(n => n.scatto && !TIPO[n.type] && Date.parse(sue[0].published) - Date.parse(n.published) < 7 * 864e5) || sue.find(n => n.scatto), altre = sue.filter(n => n !== apre).slice(0, 12);
    // la stessa foto su due pezzi vicini sembra un errore: la seconda volta va il logo
    const viste = new Set(); for (const n of [apre, ...altre]) { if (!n?.scatto) continue; const k = n.scatto.split('?')[0]; if (viste.has(k)) n.scatto = null; else viste.add(k); }
    const foto = (n, pigra = true) => `<span class="nw-foto${n.type === 'Media' ? ' nw-video' : ''}${n.scatto ? '' : ' nw-solo'}">${n.scatto ? `<img src="${esc(n.scatto)}" alt=""${pigra ? ' loading="lazy"' : ''} onerror="this.remove()">` : logoNfl(abbr)}</span>`;
    const firma = (n) => `<span class="nw-firma">${esc([TIPO[n.type], n.autore && !/^ESPN( staff)?$/i.test(n.autore) ? n.autore : '', quando(n.published)].filter(Boolean).join(', '))}</span>`;
    const link = (n, cls, corpo) => `<a${cls ? ` class="${cls}"` : ''} href="${esc(n.link)}" target="_blank" rel="noopener">${corpo}</a>`;
    const testo = (n) => (n.testo && pulito(n.testo) !== n.headline ? `<span class="nw-testo">${esc(pulito(n.testo))}</span>` : '');
    const sette = sue.filter(n => Date.now() - Date.parse(n.published) < 7 * 864e5).length;
    return `<section class="nh-cap nw-pagina">${testa('News', sette ? `${sette === 1 ? 'One story' : `${sette} stories`} about the ${nick(abbr)} this week.` : `The latest on the ${nick(abbr)}.`)}
        ${apre ? link(apre, 'nw-apre', `${foto(apre, false)}<span><strong>${esc(apre.headline)}</strong>${testo(apre)}${firma(apre)}</span>`) : ''}
        ${altre.length ? `<div class="nw-griglia">${altre.map(n => link(n, '', `${foto(n)}<strong>${esc(n.headline)}</strong>${testo(n)}${firma(n)}`)).join('')}</div>` : ''}
        ${lega.length ? `<h3 class="nw-titolo">Around the league</h3><ul class="nw-lega">${lega.slice(0, 16).map(n => `<li>${link(n, '', `<strong>${esc(n.headline)}</strong><span>${quando(n.published)}</span>`)}</li>`).join('')}</ul>` : ''}
        <p class="pm-note">Stories open on ESPN.</p></section>`;
}

/** Le tre piu' fresche con la foto, per la Home. */
export function ultimeNotizie(news, abbr) {
    const viste = new Set(), v = (news || []).filter(n => n.headline && n.link && n.scatto && n.squadre > 0 && n.squadre <= 2).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
        .filter(n => { const k = n.scatto.split('?')[0]; return !viste.has(k) && viste.add(k); }).slice(0, 3);
    if (!v.length) return '';
    return `<section class="nh-cap">${testa('Latest', `What is new with the ${nick(abbr)}.`, { comandi: '<button type="button" class="ts-seg-more" data-goto-sec="news">All the news <span aria-hidden="true">→</span></button>' })}
        <div class="nw-griglia nw-ultime">${v.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener"><span class="nw-foto${n.type === 'Media' ? ' nw-video' : ''}"><img src="${esc(n.scatto)}" alt="" loading="lazy" onerror="this.remove()"></span><span><strong>${esc(n.headline)}</strong><span class="nw-firma">${esc([TIPO[n.type], quando(n.published)].filter(Boolean).join(', '))}</span></span></a>`).join('')}</div></section>`;
}
