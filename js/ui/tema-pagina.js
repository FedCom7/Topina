/**
 * Game Day sta fuori dai temi della lega (chiesto dall'utente): playoff e Super
 * Bowl sono i nostri, li' si guardano le partite NFL. Entrando il tema di fase
 * si toglie e restano il sito classico o, nel suo periodo, il Natale; uscendo
 * torna. Aprendo il sito direttamente li' lo fa gia' il <head> di index.html.
 * Il tema tolto si ricorda in `data-tema-tolto` sull'html.
 */
const html = document.documentElement;
const DI_FASE = ['tema-playoffs', 'tema-superbowl'];
const periodoNatale = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() === 1);

export function temaPerPagina(gameDay) {
    if (gameDay) {
        const tema = DI_FASE.find(c => html.classList.contains(c));
        if (tema) { html.classList.remove(tema); html.dataset.temaTolto = tema; }
        if (!html.dataset.temaTolto || !periodoNatale()) return;
        html.classList.add('natale');
        import('./natale.js?v=19')
            .then(m => { if (html.dataset.temaTolto) m.soloNeve(); })
            .catch(e => console.warn('[natale]', e.message));
    } else if (html.dataset.temaTolto) {
        // senza la classe la neve si ferma da sola; poi si tolgono i pezzi posati
        if (html.classList.contains('natale')) {
            html.classList.remove('natale');
            import('./natale.js?v=19').then(m => { if (!html.classList.contains('natale')) m.spegniNatale(); }).catch(() => { });
        }
        html.classList.add(html.dataset.temaTolto);
        delete html.dataset.temaTolto;
    }
}
