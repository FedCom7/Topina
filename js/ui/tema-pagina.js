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
        import('./natale.js?v=20')
            .then(m => { if (html.dataset.temaTolto) m.soloNeve(); })
            .catch(e => console.warn('[natale]', e.message));
    } else if (html.dataset.temaTolto) {
        // senza la classe la neve si ferma da sola; poi si tolgono i pezzi posati
        if (html.classList.contains('natale')) {
            html.classList.remove('natale');
            import('./natale.js?v=20').then(m => { if (!html.classList.contains('natale')) m.spegniNatale(); }).catch(() => { });
        }
        html.classList.add(html.dataset.temaTolto);
        delete html.dataset.temaTolto;
    }
}

/**
 * Hall of Fame e Locker Room non hanno il tema chiaro (chiesto dall'utente): entrando la luce
 * si abbassa su tutta la pagina, barra compresa, uscendo torna. La scelta salvata
 * non si tocca, e il bottone del tema li' non c'e' (`.pg-hall` in main.css).
 */
export function salaBuia(si) {
    html.classList.toggle('pg-hall', si);
    const cambia = () => {
        const buio = html.classList.contains('pg-hall');
        if (buio === !!html.dataset.chiaroTolto || (buio && html.dataset.theme !== 'light')) return;
        if (buio) { html.dataset.chiaroTolto = '1'; delete html.dataset.theme; }
        else { delete html.dataset.chiaroTolto; html.dataset.theme = 'light'; }
        window.dispatchEvent(new CustomEvent('topina:theme', { detail: { theme: buio ? 'dark' : 'light' } }));
    };
    const sfuma = si && html.dataset.theme === 'light' && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (sfuma) document.startViewTransition(cambia).finished.catch(() => { }); else cambia();
}
