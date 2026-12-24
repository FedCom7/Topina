/**
 * Topina League — la busta dei Topina Honors, nella home.
 *
 * A regular season finita i vincitori ci sono ma restano segreti fino alla
 * serata degli Honors: la card È la busta, chiusa col sigillo di ceralacca.
 * Quando arriva a schermo si apre da sola una volta, fa vedere il biglietto
 * con la data e si richiude; poi si apre e si chiude col tocco. Sul biglietto
 * NON ci sono i nomi: quelli li danno la cerimonia e la pagina Honors.
 *
 * Quattro strati: interno dorato, biglietto, tasca, linguetta (l'unica che si
 * muove in 3D: ruota sul bordo di sopra ed esce dalla card, che taglia). Le
 * pieghe sono SVG stirati sulla card, che ha l'altezza della card accanto.
 * CSS `.env-*` in main.css.
 */
import { serataHonors } from '../data/honors.js?v=730';

const ATTESA = 700;     // a schermo, prima di aprirsi da sola
const APERTA = 4200;    // quanto resta aperta la prima volta
const GIORNO = 864e5;

// il bordo di una colata di ceralacca, non un cerchio perfetto
const SIGILLO = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path class="env-cera" d="M50 3c9-2 14 5 22 7s15 4 18 12 1 14 4 22 5 14 0 22-11 9-16 16-10 13-19 14-14-3-22-1-16 1-22-6-5-14-10-21S0 54 3 45s8-12 11-20S22 11 31 8s11-3 19-5Z"/>
    <circle class="env-conio" cx="49" cy="50" r="33"/>
    <circle class="env-filo" cx="49" cy="50" r="28.5"/>
    <text x="49" y="61" text-anchor="middle">TH</text>
</svg>`;

function quando(year) {
    const sera = serataHonors(year);
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const giorni = Math.round((sera - oggi) / GIORNO);
    return {
        data: sera.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }),
        // le semifinali possono chiudersi in ritardo: a data passata niente conto
        conto: giorni > 1 ? `${giorni} days to go` : giorni === 1 ? 'Tomorrow' : giorni === 0 ? 'Tonight' : 'Very soon',
    };
}

/** Il titolo resta un `.mc-title`: home-v2.js riconosce la card da lì. */
export function bustaHTML(year) {
    const { data, conto } = quando(year);
    return `
    <article class="mosaic-card mc-half env-card" style="--card-glow:#d4af37">
        <div class="env-corpo">
        <div class="env-lettera" aria-hidden="true">
            <span>And the winner is…</span>
            <b>${conto}</b>
            <small>${data}</small>
        </div>
        <svg class="env-tasca" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="env-lato" d="M0 0 51 58 0 100Z"/><path class="env-lato env-lato--dx" d="M100 0 49 58 100 100Z"/>
            <path class="env-fondo" d="M0 100 46 55Q50 51 54 55L100 100Z"/>
        </svg>
        <div class="env-linguetta" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0H100L54 96Q50 103 46 96Z"/></svg>
            <span class="env-sigillo">${SIGILLO}</span>
        </div>
        </div>
        <button type="button" class="env-tocca" aria-expanded="false" aria-label="Open the envelope: winners revealed ${data}"></button>
        <div class="env-testo">
            <span class="mc-kicker">Topina Honors ${year}</span>
            <h2 class="mc-title">The envelopes are sealed</h2>
            <a class="mc-cta" href="#honors">See the finalists <span aria-hidden="true">→</span></a>
        </div>
    </article>`;
}

/** Accende la busta: il tocco, e l'apertura da sola la prima volta che si vede. */
export function montaBusta(card) {
    const tasto = card?.querySelector('.env-tocca');
    if (!tasto) return;
    let timer = 0, toccata = false;
    const apri = (si) => {
        card.classList.toggle('is-aperta', si);
        tasto.setAttribute('aria-expanded', si);
    };
    tasto.addEventListener('click', () => {
        toccata = true;
        clearTimeout(timer);
        apri(!card.classList.contains('is-aperta'));
    });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((es) => {
        if (toccata) { io.disconnect(); return; }
        clearTimeout(timer);
        if (!es[es.length - 1].isIntersecting) { apri(false); return; }
        timer = setTimeout(() => {
            io.disconnect();
            apri(true);
            timer = setTimeout(() => apri(false), APERTA);
        }, ATTESA);
    }, { threshold: 0.6 });
    io.observe(card);
}
