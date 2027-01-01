/**
 * Il volo d'ingresso del Game Center (chiesto dall'utente, 2026-12-28): lo stadio
 * di casa da fuori, l'elicottero che ci finisce addosso, il nero al contatto e
 * dal nero il campo del Game Center che si apre dalla bandiera.
 *
 * Il video e il campo disegnato non si sovrappongono mai (provato e scartato): fra
 * l'uno e l'altro c'e' sempre il nero. Chi chiama:
 *
 *   const v = preparaVolo(casa);          // comincia a scaricare, a schermo niente
 *   if (await v.pronto(4000)) { v.copri(); v.vola(); await v.visto; ...costruisci...; await v.vola(); v.apri(campo); }
 *   else v.via();
 */
import { STADI, VOLI, FINALI } from '../data/stadi.js?v=6';
import { caricaVideo } from './video-stadio.js?v=2';

const NERO = 0.09;        // secondi prima della fine: l'ultimo fotogramma e' il contatto
const TETTO = 15000;      // se la rete si inchioda a meta' volo
// finche' c'e' una di queste scene (o il sipario) il volo aspetta: sta sotto di loro
const SCENE = '.sipario-su #sipario, .nr-overlay, .wr-overlay, .pf-overlay, .hc-overlay';

const attendi = (ms) => new Promise(ok => setTimeout(ok, ms));

/** Da solo parte solo se chi guarda non ha chiesto meno movimento o meno dati. */
export const voloDaSolo = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
export const haVolo = (casa) => VOLI.has(casa);
/** Di chi e' lo stadio su cui si vola: di chi gioca in casa, o quello della finale di quell'anno. */
export const casaDelVolo = (casa, neutro, anno) => neutro ? FINALI[anno]?.key : casa;

export function preparaVolo(casa) {
    if (!haVolo(casa)) return null;
    const el = document.createElement('div');
    el.className = 'volo';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', `Flying into ${STADI[casa] || `the ${Object.values(FINALI).find(f => f.key === casa)?.nome} stadium`}`);
    el.innerHTML = `
        <video muted playsinline preload="auto" disablepictureinpicture aria-hidden="true"></video>
        <button type="button" class="ist-salta">Skip</button>`;
    const v = el.querySelector('video');
    v.muted = true;                       // l'attributo da solo non basta a Safari
    const carico = caricaVideo(v, `videos/volo/${casa}`);

    let tolto = false, corsa = null, siVede;
    const visto = new Promise(ok => { siVede = ok; });
    const via = () => {
        if (tolto) return;
        tolto = true;
        carico.ferma();
        siVede();
        document.body.classList.remove('volo-open');
        v.pause(); v.removeAttribute('src'); v.load();
        el.remove();
        window.removeEventListener('hashchange', via);
    };
    return {
        pronto: (ms) => carico.entro(ms),
        via,
        /** Il video e' a schermo (o non ci sara'): da qui la pagina puo' anche bloccarsi per
         *  costruire lo stadio, il video va avanti da solo. */
        visto,
        /** Nero sopra la pagina, da subito: sotto si puo' montare lo stadio. */
        copri() {
            document.body.append(el);
            document.body.classList.add('volo-open');
            window.addEventListener('hashchange', via);      // si e' andati altrove
        },
        /** Il volo, una volta sola. Si risolve al nero, true se si e' ancora qui. */
        vola: () => (corsa ||= (async () => {
            while (!tolto && document.querySelector(SCENE)) await attendi(120);
            if (tolto) return false;
            await new Promise(ok => {
                const fine = () => {
                    clearTimeout(tetto);
                    document.removeEventListener('keydown', tasti, true);
                    el.classList.add('is-nero');
                    siVede();
                    ok();
                };
                const tetto = setTimeout(fine, TETTO);
                const tasti = (ev) => {
                    if (!['Escape', 'Enter', ' '].includes(ev.key)) return;
                    ev.preventDefault();
                    fine();
                };
                document.addEventListener('keydown', tasti, true);
                el.addEventListener('click', fine, { once: true });
                v.addEventListener('ended', fine, { once: true });
                const guarda = () => {
                    if (tolto || el.classList.contains('is-nero')) return fine();
                    if (v.duration && v.duration - v.currentTime <= NERO) return fine();
                    requestAnimationFrame(guarda);
                };
                v.currentTime = 0;
                // iPhone in risparmio energetico: il video non parte da solo
                v.play().then(() => { el.classList.add('is-va'); setTimeout(siVede, 450); guarda(); }, fine);
            });
            return !tolto;
        })()),
        /** Dal nero al campo: un'apertura rotonda che parte da `da` (la bandiera). */
        apri(da) {
            if (tolto) return;
            const r = da?.getBoundingClientRect();
            el.style.setProperty('--vx', `${r?.width ? r.x + r.width / 2 : innerWidth / 2}px`);
            el.style.setProperty('--vy', `${r?.width ? r.y + r.height / 2 : innerHeight / 2}px`);
            document.body.classList.remove('volo-open');
            el.classList.add('is-apre');
            el.addEventListener('animationend', (e) => { if (e.target === el) via(); });
            setTimeout(via, 1600);
        },
    };
}
