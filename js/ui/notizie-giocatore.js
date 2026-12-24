/**
 * Il trafiletto Rotowire disegnato: la linguetta News della scheda giocatore (CSS
 * `.schg-news`) e il capitolo Team News della pagina squadra (`.tn-*`). Solo HTML,
 * i dati sono di js/data/notizie-giocatori.js.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function quando(t) {
    const m = Math.round((Date.now() - t) / 6e4);
    return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago`
        : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** La notizia `k` per intero, e i titoli delle altre: toccandone uno si apre quella. */
export function paginaNews(lista, k = 0) {
    const n = lista[k], altre = lista.slice(0, 4).map((x, i) => ({ x, i })).filter(({ i }) => i !== k);
    return `<article class="schg-news">
        <p class="schg-news-ora">${quando(n.t)}, Rotowire</p>
        <h3${n.titolo ? '' : ' class="is-frase"'}>${esc(n.titolo || n.fatto)}</h3>
        ${n.titolo ? `<p class="schg-news-fatto">${esc(n.fatto)}</p>` : ''}
        ${n.testo ? `<p>${esc(n.testo)}</p>` : ''}
    </article>
    <div class="schg-spinta"></div>
    ${altre.length ? `<ul class="schg-news-altre">${altre.map(({ x, i }) => `<li><button type="button" data-n="${i}"><b>${esc(x.titolo || x.fatto)}</b><span>${quando(x.t)}</span></button></li>`).join('')}</ul>` : ''}`;
}

/** `voci`: [{ g: { name, pos, nfl }, n }], la prima e' l'apertura. `marchio`: il logo in filigrana. */
export function notizieRosa(voci, marchio) {
    const apre = (g) => `data-player-modal data-scheda="News" data-player-name="${esc(g.name)}" data-pos="${esc(g.pos)}" data-nfl="${esc(g.nfl)}"`;
    const foto = (g, cls) => `<img class="pm-headshot ${cls}" src="images/fallback-player.svg" alt="" data-player-name="${esc(g.name)}" data-team="${esc(g.nfl)}" data-pos="${esc(g.pos)}">`;
    const [{ g, n }, ...altre] = voci;
    return `
    <button type="button" class="bento-cell tp-pieno tn-prima${altre.length ? '' : ' is-sola'}" ${apre(g)}>${marchio}
        ${foto(g, 'tn-foto')}
        <span class="tn-chi">${esc(g.name)}<small>${quando(n.t)}</small></span>
        <strong>${esc(n.titolo || n.fatto)}</strong>
        ${n.titolo ? `<span class="tn-fatto">${esc(n.fatto)}</span>` : ''}
        ${n.testo ? `<span class="tn-testo">${esc(n.testo)}</span>` : ''}
    </button>
    ${altre.length ? `<div class="bento-cell tn-altre">${altre.map(({ g, n }) => `
        <button type="button" class="tn-riga" ${apre(g)}>${foto(g, 'tb-photo')}
            <span><small>${esc(g.name)}, ${quando(n.t)}</small><strong>${esc(n.titolo || n.fatto)}</strong>${n.titolo ? `<em>${esc(n.fatto)}</em>` : ''}</span>
        </button>`).join('')}</div>` : ''}`;
}
