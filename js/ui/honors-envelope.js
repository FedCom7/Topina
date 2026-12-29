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
 *
 * Dalla serata la busta si apre davvero (`montaSbusta`): il sigillo si spezza,
 * esce la lettera coi vincitori, la busta cade e la lettera diventa la card "The
 * award winners". Una volta per stagione e dispositivo, dopo la cerimonia.
 */
import { serataHonors } from '../data/honors.js?v=731';
import { coperto, neiGiorni } from './drappo.js?v=1';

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

// ── la busta che si apre ────────────────────────────────────────────────

const CHIAVE = 'topina-busta-v1';       // segnalibro: l'ultima stagione aperta
const aperta = (anno) => { try { return localStorage.getItem(CHIAVE) === String(anno); } catch { return true; } };
const segna = (anno) => { try { localStorage.setItem(CHIAVE, String(anno)); } catch { /* si riaprira' */ } };

/** L'elenco dei premi: il premio e, accanto, chi l'ha vinto. */
export const premiHTML = (premi) => `<dl class="premi">${premi.map(({ premio, nome, href }) => `
    <div><dt>${premio}</dt><dd>${href ? `<a href="${href}">${nome}</a>` : nome}</dd></div>`).join('')}</dl>`;

/**
 * Chiude la card dei vincitori in una busta e la apre quando la si guarda. La
 * lettera E' la card vera: finche' sta sul foglio e' scritta a inchiostro, poi il
 * foglio svanisce e resta la card. La busta e' grande quanto lei, cosi' alla fine
 * attorno non si sposta niente.
 * `subito` per il banco: non guarda ne' date ne' segnalibro.
 */
export function montaSbusta(card, anno, { subito = false } = {}) {
    if (!card) return;
    if (!subito && (aperta(anno) || !neiGiorni(anno))) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !card.animate) return;

    const lettera = document.createElement('div');
    lettera.className = 'env-foglio';
    lettera.append(...card.children);
    lettera.inert = true;
    [...lettera.querySelectorAll('.premi > div')].forEach((c, i) => c.style.setProperty('--env-i', i));
    card.classList.add('env-sbusta');
    card.append(lettera);
    card.insertAdjacentHTML('beforeend', `
        <div class="env-dietro env-pezzo" aria-hidden="true"></div>
        <div class="env-davanti env-pezzo" aria-hidden="true">
            <svg class="env-tasca" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path class="env-lato" d="M0 0 51 58 0 100Z"/><path class="env-lato env-lato--dx" d="M100 0 49 58 100 100Z"/>
                <path class="env-fondo" d="M0 100 46 55Q50 51 54 55L100 100Z"/>
            </svg>
            <p><span>Topina Honors ${anno}</span><b>And the winners are…</b></p>
        </div>
        <div class="env-aletta env-pezzo" aria-hidden="true"><div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0H100L54 96Q50 103 46 96Z"/></svg>
            <svg class="env-fodera" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0H100L54 96Q50 103 46 96Z"/></svg>
        </div></div>
        <div class="env-rotto env-pezzo" aria-hidden="true"><i>${SIGILLO}</i><i>${SIGILLO}</i></div>`);

    let timer = 0;
    const pronta = () => {
        const r = card.getBoundingClientRect(), alto = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
        // il telo degli All-Pro, se cade o e' abbastanza in vista da cadere, passa prima
        const telo = document.querySelector('.is-coperta, .is-svelando')?.getBoundingClientRect();
        const aspetta = telo && Math.min(telo.bottom, innerHeight) - Math.max(telo.top, 0) > telo.height * 0.36;     // sopra la soglia a cui cade, o si aspettano a vicenda
        return alto > r.height * 0.8 && !document.hidden && !coperto() && !aspetta;
    };
    const io = new IntersectionObserver((es) => {
        clearInterval(timer);
        if (!es[es.length - 1].isIntersecting) return;
        let visto = 0;
        timer = setInterval(() => {
            if (!card.isConnected) { clearInterval(timer); io.disconnect(); return; }
            visto = pronta() ? visto + 1 : 0;
            if (visto < 5) return;                      // un secondo di busta chiusa
            clearInterval(timer); io.disconnect();
            if (!subito) segna(anno);
            apriBusta(card, lettera);
        }, 200);
    }, { threshold: [0.1, 0.5, 0.8] });
    io.observe(card);
}

async function apriBusta(card, lettera) {
    const $ = (s) => card.querySelector(s);
    const fa = (el, passi, duration, easing = 'ease', delay = 0) => el.animate(passi, { duration, easing, delay, fill: 'both' }).finished.catch(() => {});
    const aspetta = (ms) => new Promise(ok => setTimeout(ok, ms));
    const dietro = $('.env-dietro'), davanti = $('.env-davanti'), aletta = $('.env-aletta'), linguetta = $('.env-aletta > div');
    const [sx, dx] = card.querySelectorAll('.env-rotto i');

    // 1. il sigillo cede: un colpo, la crepa, e le due meta' cadono
    const colpo = [{ transform: 'none' }, { transform: 'scale(1.07)' }, { transform: 'scale(.97)' }, { transform: 'none' }];
    await Promise.all([sx, dx].map(m => fa(m, colpo, 320)));
    card.classList.add('is-rotta');
    fa(sx, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-9px, 2px) rotate(-7deg)', opacity: 1, offset: 0.25, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translate(-52px, 190px) rotate(-75deg)', opacity: 0 }], 900);
    fa(dx, [{ transform: 'none', opacity: 1 }, { transform: 'translate(9px, 1px) rotate(6deg)', opacity: 1, offset: 0.25, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translate(60px, 210px) rotate(95deg)', opacity: 0 }], 980);
    await aspetta(300);

    // 2. la linguetta si alza; a meta' giro passa dietro alla lettera
    setTimeout(() => { aletta.style.zIndex = 0; }, 420);
    await fa(linguetta, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(180deg)' }], 800, 'cubic-bezier(.45,.05,.3,1)');

    // 3. la lettera sale, piu' stretta della busta; la tasca le copre il fondo
    const su = lettera.offsetHeight * 0.66;
    await fa(lettera, [{ transform: 'translateY(2%) scale(.93)' }, { transform: `translateY(${-su}px) scale(.93)` }], 1150, 'cubic-bezier(.3,.05,.2,1)');
    await aspetta(650);

    // 4. la busta cade via e la lettera viene avanti, a misura di card
    const giu = [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: 'translateY(130%) rotate(-3deg)', opacity: 0 }];
    [dietro, davanti, aletta].forEach(e => fa(e, giu, 750, 'cubic-bezier(.55,0,.85,.5)'));
    await aspetta(380);
    await fa(lettera, [{ transform: `translateY(${-su}px) scale(.93)` }, { transform: 'translateY(0) scale(1.025)', offset: 0.75 }, { transform: 'none' }], 950, 'cubic-bezier(.35,0,.2,1)');

    // 5. il foglio svanisce, sotto c'e' la card
    card.classList.add('is-card');
    lettera.inert = false;
    await aspetta(1500);
    lettera.getAnimations().forEach(a => a.cancel());
    card.querySelectorAll('.env-pezzo').forEach(e => e.remove());
    lettera.replaceWith(...lettera.children);
    card.classList.remove('env-sbusta', 'is-rotta', 'is-card');
}
