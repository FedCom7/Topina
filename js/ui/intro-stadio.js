/**
 * L'intro del recap di fine giornata: lo stadio di chi gioca in casa visto
 * dall'alto, col passaggio degli aerei, e poi i punteggi (chiesto dall'utente,
 * 2026-12-27). Vale per Final Whistle e per il recap delle semifinali; chi la
 * chiama e' `racconta` in sections/week-result.js.
 *
 * Due file per stadio: orizzontale, e in piedi per il telefono (lo stesso
 * passaggio girato, con gli aerei che salgono). Si scarica solo quello che serve
 * e solo quando il recap va davvero in onda. Se il video tarda, manca, o il
 * browser non lo fa partire da solo (iPhone in risparmio energetico) l'intro
 * salta e si va dritti ai punteggi.
 */
import { STADI } from '../data/stadi.js?v=4';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ATTESA = 6000;      // quanto si aspetta il video, dietro al sipario (chi chiama puo' darsi meno)
const CODA = 900;         // l'uscita: si entra nello stadio mentre va a nero

/** Risolve true appena il video sta andando, false se non parte. */
function parte(v, attesa) {
    return new Promise(ok => {
        const fine = (x) => { clearTimeout(t); ok(x); };
        const t = setTimeout(() => fine(false), attesa);
        v.addEventListener('error', () => fine(false), { once: true });
        v.addEventListener('canplaythrough', () => v.play().then(() => fine(true), () => fine(false)), { once: true });
        v.load();
    });
}

/**
 * @param casa       chiave della squadra di casa
 * @param riga       "Capi dei Pianeti at Oscurus"
 * @param etichetta  "Week 14", "Semifinal"
 * @param attesa     quanto aspettare il video, in ms
 * @param valida     a video pronto: ha ancora senso mostrarlo?
 * @param onMontata  l'intro copre lo schermo: si puo' abbassare il sipario
 * @returns null se non si puo' mostrare, se no `{ finita, esci }`: a `finita` lo
 *          schermo e' nero, chi chiama monta la sua scena sotto e chiama `esci`.
 */
export async function introStadio({ casa, riga, etichetta, onMontata, attesa = ATTESA, valida = () => true } = {}) {
    if (!STADI[casa] || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return null;
    const inPiedi = matchMedia('(orientation: portrait)').matches;
    const el = document.createElement('div');
    // `wr-overlay`: per il resto del sito e' il recap gia' aperto (la cerimonia
    // degli Honors e il pregame aspettano che non ci sia piu')
    el.className = 'wr-overlay ist';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', `${STADI[casa]}, ${riga}`);
    el.innerHTML = `
        <video class="ist-video" src="videos/stadi/${casa}${inPiedi ? '-v' : ''}.mp4" muted playsinline preload="auto" disablepictureinpicture aria-hidden="true"></video>
        <div class="ist-testo">
            <span class="ist-sett">${esc(etichetta)}</span>
            <b class="ist-nome"><span>${esc(STADI[casa])}</span></b>
            <span class="ist-riga">${esc(riga)}</span>
        </div>
        <button type="button" class="ist-salta">Skip</button>`;
    const v = el.querySelector('video');
    v.muted = true;                       // l'attributo da solo non basta a Safari
    el.style.visibility = 'hidden';
    document.body.appendChild(el);
    if (!await parte(v, attesa) || !valida()) { el.remove(); return null; }
    v.currentTime = 0;
    el.style.visibility = '';
    el.classList.add('is-va');
    document.body.classList.add('ist-open');
    onMontata?.();

    let chiudi;
    const finita = new Promise(ok => { chiudi = ok; });
    let uscendo = false;
    const esce = () => {
        if (uscendo) return;
        uscendo = true;
        el.classList.add('is-esce');
        setTimeout(chiudi, CODA);
    };
    const guarda = () => { if (v.duration && v.duration - v.currentTime <= CODA / 1000 + 0.1) esce(); };
    v.addEventListener('timeupdate', guarda);
    v.addEventListener('ended', esce);
    const tetto = setTimeout(esce, 12000);      // se la rete si inchioda a meta'
    el.addEventListener('click', esce);
    const tasti = (ev) => { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); esce(); } };
    document.addEventListener('keydown', tasti);
    window.addEventListener('hashchange', esce);
    finita.then(() => { clearTimeout(tetto); document.removeEventListener('keydown', tasti); window.removeEventListener('hashchange', esce); });

    return {
        finita,
        esci() {
            if (!el.isConnected) return;
            document.body.classList.remove('ist-open');
            v.pause();
            // la scena sotto deve coprire subito: sfumando farebbe intravedere la home,
            // e aspettarla mangerebbe l'inizio del conteggio dei punti
            document.querySelectorAll('.wr-overlay:not(.ist), .pf-overlay').forEach(s => { s.style.animation = 'none'; });
            el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' })
                .onfinish = () => { v.removeAttribute('src'); v.load(); el.remove(); };
        },
    };
}
