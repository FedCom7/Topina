/**
 * Il tabellone di una sfida, uno solo per Game Center e Live: nero, il colore di ogni squadra dietro al suo logo che va a
 * nero verso il centro, e una linea bianca obliqua che si sposta verso chi e' dietro. CSS `.tbl` in main.css. I nomi interi
 * stanno in `data-nome`: a schermo c'e' la prima parola, e sul telefono nemmeno quella. Lo stadio 3D legge da qui nomi,
 * loghi, colori e punti.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';

const stretto = matchMedia('(max-width: 760px)');
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Dove passa la linea: `q` da 0 a 1 e' la parte della squadra di sinistra. A partita finita lo scarto si amplifica. */
export function confine(q, finita = false) {
    const d = finita ? Math.max(-.5, Math.min(.5, (q - .5) * 4)) : q - .5;
    return `${(50 + d * (stretto.matches ? 8.4 : 12)).toFixed(2)}%`;
}
/** La parte dei punti gia' fatti; a zero punti si sta in mezzo. */
export const quota = (a, b) => (a + b > 0 ? a / (a + b) : .5);

/**
 * lati: [{ key, nome, punti, perde }] (0 = sinistra). `href` lo rende un link, `scegli` fa di ogni meta' un bottone.
 */
export function tabelloneHTML({ lati, x = '50%', centro = '', href = '', titolo = '', scegli = false }) {
    const col = lati.map((l, i) => `--i${i + 1}:${TEAM_PALETTE[l.key]?.identity || '#3b3e45'}`).join(';'), tag = href ? 'a' : 'div', t = scegli ? 'button type="button"' : 'div';
    return `<${tag} class="tbl"${href ? ` href="${href}" title="${esc(titolo)}" aria-label="${esc(lati.map(l => `${l.nome} ${l.punti}`).join(', '))}. ${esc(titolo)}"` : ''} style="--x:${x};${col}">
        ${lati.map((l, i) => `<div class="tbl-l l${i + 1}"></div>${l.key ? `<img class="tbl-lg l${i + 1}" src="Team%20Logo/team_${l.key}.svg" alt="">` : ''}`).join('')}<div class="tbl-filo"></div>
        ${lati.map((l, i) => `<${t} class="tbl-t l${i + 1}${l.perde ? ' perde' : ''}" data-nome="${esc(l.nome)}"${scegli ? ` data-lato="${i}" aria-label="Show ${esc(l.nome)}"` : ''}><span class="tbl-nm">${esc(String(l.nome || '').split(' ')[0])}</span><span class="tbl-sc">${l.punti ?? ''}</span></${scegli ? 'button' : 'div'}>`).join('')}
        <span class="tbl-ctr">${centro}</span>
    </${tag}>`;
}
