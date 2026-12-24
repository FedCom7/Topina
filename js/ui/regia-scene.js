/**
 * La regia delle serate a scene: una sala buia sopra tutto il sito, una scena
 * dopo l'altra con le tacche in alto, pausa, Skip, tocco a destra e a sinistra
 * come nelle storie. La usano la cerimonia dei Topina Honors e i recap di
 * semifinale e Super Bowl; ognuno scrive solo le sue scene.
 *
 * Una scena: `html`; `fasi`, elenco di [ms, classe da mettere sul palco] oppure
 * [ms, funzione(palco, salto)]; `svela`, la classe che scopre il risultato (un
 * tocco prima ci salta, dopo passa oltre); `dura`; e i ganci `entra(palco)` e
 * `botto({ el, palco, fx })`, chiamati allo svelamento. `ultima` e' quella coi
 * pulsanti: resta a schermo finche' non si chiude.
 */

import { TEAM_PALETTE, TEAM_LOGOS } from '../data/team-config.js?v=539';
import { TEAMS } from '../sections/team.js?v=958';
import { playerImageService } from '../services/player-image-service.js?v=537';

export const ORO = '#f5c518';
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const colore = (k) => TEAM_PALETTE[k]?.bright || ORO;
export const squadra = (k) => TEAMS[k]?.name || '';
export const logo = (k) => TEAM_LOGOS[squadra(k)] || '';
export const chip = (k) => k ? `<span class="hc-team" style="--c:${colore(k)}"><img src="${logo(k)}" alt="">${esc(squadra(k))}</span>` : '';

/** Il cognome per la scritta grande, senza Jr/III; di una difesa l'ultima
 *  parola ("Steelers"). */
export function cognome(v) {
    const p = v.name.trim().split(/\s+/);
    while (p.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(p[p.length - 1])) p.pop();
    return v.pos === 'DEF' ? p[p.length - 1] : p.slice(1).join(' ') || p[0];
}

/** Le foto prima di cominciare (nome → URL): una scena che si apre su una sagoma
 *  grigia butta via il momento. Con un tetto, poi si va in onda con quello che c'e'. */
export async function preparaFoto(giocatori, anno) {
    const foto = new Map();
    const tutte = Promise.allSettled([...new Map(giocatori.map(v => [v.name, v])).values()].map(async v => {
        const url = await playerImageService.getPlayerImageUrl(v.name, v.nfl, v.pos, anno);
        if (!url) return;
        foto.set(v.name, url);
        await new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = url; });
    }));
    await Promise.race([tutte, new Promise(ok => setTimeout(ok, 4500))]);
    return foto;
}

/** Un numero che corre da un valore all'altro. Se ne parte un altro sullo stesso
 *  elemento, il primo si ferma. */
export function contaSu(el, ritardo = 0, durata = 750, da = 0, a = parseFloat(el.dataset.conta)) {
    const t0 = performance.now() + ritardo, gettone = el._conta = {};
    el.textContent = da.toFixed(1);
    const passo = (ora) => {
        if (el._conta !== gettone) return;
        const q = Math.min(1, Math.max(0, (ora - t0) / durata));
        el.textContent = (da + (a - da) * (1 - (1 - q) ** 3)).toFixed(1);
        if (q < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
}

/** L'eco di un nome dietro alla scena. Si ripete quanto basta a coprire lo
 *  schermo e la deriva: ogni riga e' un livello del compositor, e con otto
 *  ripetizioni fisse era larga tredicimila pixel e finiva la memoria video. */
export function ecoHTML(nome) {
    const corpo = Math.max(80, Math.min(208, innerHeight * 0.21));
    const giri = Math.ceil(innerWidth * 1.3 / ((nome.length + 0.4) * 0.7 * corpo));
    return `<div class="hc-eco" aria-hidden="true">${[0, 1, 2, 3].map(() => `<p>${`${esc(nome)} `.repeat(giri)}</p>`).join('')}</div>`;
}

/** Il fondo colorato parte dalla sagoma di una lama, dov'e' in quel momento
 *  (obliqua su desktop, a fascia sul telefono), e copre lo schermo. */
export function esplode(fondo, lama) {
    const W = innerWidth, H = innerHeight, m = Math.max(W, H) * 0.3;
    const r = lama?.getBoundingClientRect();
    if (!r?.width || !fondo.animate) return;
    const poli = (...p) => `polygon(${p.map(([x, y]) => `${Math.round(x)}px ${Math.round(y)}px`).join(',')})`;
    const fascia = r.width > r.height * 1.6, t = fascia ? 16 : W * 0.055;
    const da = fascia
        ? poli([r.left, r.top + t], [r.right, r.top], [r.right, r.bottom - t], [r.left, r.bottom])
        : poli([r.left + t, r.top], [r.right, r.top], [r.right - t, r.bottom], [r.left, r.bottom]);
    fondo.animate([{ clipPath: da }, { clipPath: poli([-m, -m], [W + m, -m], [W + m, H + m], [-m, H + m]) }],
        { duration: 520, easing: 'cubic-bezier(0.7, 0, 0.15, 1)' });
}

let aperta = null;
export const inOnda = () => !!aperta;

/**
 * Manda in onda le scene. Si risolve true alla chiusura, false se ce n'e' gia'
 * una. `azioni`: i pulsanti propri di chi chiama, `data-hc` → funzione(chiudi).
 */
export function vaInOnda(scene, { titolo, classe = '', azioni: proprie = {}, onMontata, onChiudi } = {}) {
    if (aperta) return Promise.resolve(false);
    const el = aperta = document.createElement('div');
    el.className = `hc-overlay ${classe}`;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', titolo);
    el.innerHTML = `
        <div class="hc-fondo" aria-hidden="true"></div>
        <div class="hc-luci" aria-hidden="true">${[-2, -1, 0, 1, 2, 3].map(k => `<i style="--k:${k - 0.5}"></i>`).join('')}</div>
        <div class="hc-fx" aria-hidden="true"></div>
        <div class="hc-lampo" aria-hidden="true"></div>
        <div class="hc-testa">
            <div class="hc-tacche" aria-hidden="true">${scene.slice(0, -1).map(() => '<i><b></b></i>').join('')}</div>
            <button type="button" class="hc-tasto" data-hc="pausa" aria-label="Pause">❚❚</button>
            <button type="button" class="hc-tasto hc-tasto--testo" data-hc="salta">Skip</button>
        </div>
        <button type="button" class="hc-zona hc-zona--prima" data-hc="prima" aria-label="Previous"></button>
        <button type="button" class="hc-zona hc-zona--dopo" data-hc="dopo" aria-label="Next"></button>
        <div class="hc-palco" aria-live="polite"></div>`;
    document.body.appendChild(el);
    document.body.classList.add('hc-open');
    const primaFuoco = document.activeElement;
    onMontata?.();

    const palco = el.querySelector('.hc-palco'), fx = el.querySelector('.hc-fx');
    const tacche = [...el.querySelectorAll('.hc-tacche b')];
    let i = -1, t = 0, fatte = 0, pausa = false;

    const fase = (s, salto) => {
        const cosa = s.fasi[fatte++][1];
        if (typeof cosa === 'function') return cosa(palco, salto);
        palco.classList.add(cosa);
        if (cosa !== s.svela) return;
        el.classList.add('is-luce');
        if (!ridotto()) s.entra?.(palco);
        s.botto?.({ el, palco, fx });
    };
    const metti = (n) => {
        i = Math.max(0, Math.min(scene.length - 1, n));
        const s = scene[i];
        t = 0; fatte = 0;
        fx.innerHTML = '';
        el.classList.remove('is-luce', 'is-botto', 'is-spenta');
        el.classList.toggle('is-fine', !!s.ultima);
        el.classList.toggle('is-calma', !!s.calma);
        palco.className = 'hc-palco';
        palco.innerHTML = s.html;
        palco.scrollTop = 0;
        el.style.setProperty('--luce', ORO);        // il colore di chi vince solo col botto: prima lo direbbero i fari
        tacche.forEach((b, k) => { b.style.transform = `scaleX(${k < i ? 1 : 0})`; });
        // senza animazioni non c'e' attesa: si vede il risultato e si va avanti a mano
        if (ridotto()) while (fatte < s.fasi.length) fase(s, true);
        s.montata?.(palco);
        if (s.ultima) palco.querySelector('.hc-vai').focus({ preventScroll: true });
    };
    const avanti = () => {
        const s = scene[i];
        if (s.svela && !palco.classList.contains(s.svela)) {
            while (fatte < s.fasi.length) fase(s, true);
            t = s.fasi[s.fasi.length - 1][0];
            return;
        }
        metti(i + 1);
    };
    const metteInPausa = (v) => {
        pausa = v;
        el.classList.toggle('is-pausa', v);
        const b = el.querySelector('[data-hc="pausa"]');
        b.textContent = v ? '▶' : '❚❚';
        b.setAttribute('aria-label', v ? 'Play' : 'Pause');
    };

    // Un orologio solo, che la pausa ferma: con un setTimeout per fase la
    // pausa avrebbe dovuto rifare i conti di quello che mancava.
    let ultimo = performance.now();
    const orologio = setInterval(() => {
        const ora = performance.now(), dt = Math.min(200, ora - ultimo);
        ultimo = ora;
        const s = scene[i];
        if (pausa || document.hidden || ridotto() || s.ultima) return;
        t += dt;
        while (fatte < s.fasi.length && t >= s.fasi[fatte][0]) fase(s);
        if (tacche[i]) tacche[i].style.transform = `scaleX(${Math.min(1, t / s.dura)})`;
        if (t >= s.dura) metti(i + 1);
    }, 50);

    return new Promise(ok => {
        const chiudi = () => {
            clearInterval(orologio);
            document.removeEventListener('keydown', tasti, true);
            document.body.classList.remove('hc-open');
            onChiudi?.();
            el.remove();
            aperta = null;
            primaFuoco?.focus?.({ preventScroll: true });
            ok(true);
        };
        const azioni = {
            prima: () => metti(i - 1), dopo: avanti, pausa: () => metteInPausa(!pausa),
            salta: () => metti(scene.length - 1), chiudi,
            daccapo: () => { metteInPausa(false); metti(0); },
        };
        for (const [k, f] of Object.entries(proprie)) azioni[k] = () => f(chiudi);
        const tasti = (e) => {
            const a = e.key === 'Escape' ? (scene[i].ultima ? 'chiudi' : 'salta')
                : scene[i].ultima ? '' : e.key === 'ArrowRight' ? 'dopo' : e.key === 'ArrowLeft' ? 'prima'
                    : e.key === ' ' && !e.target.closest?.('button') ? 'pausa' : '';
            // chi naviga da tastiera resta dentro la scena
            if (e.key === 'Tab') {
                const f = [...el.querySelectorAll('button')].filter(b => b.offsetParent || b.getClientRects().length);
                const k = f.indexOf(document.activeElement);
                e.preventDefault();
                f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
                return;
            }
            if (!a) return;
            e.preventDefault(); e.stopPropagation();
            azioni[a]();
        };
        document.addEventListener('keydown', tasti, true);
        el.addEventListener('click', (e) => azioni[e.target.closest('[data-hc]')?.dataset.hc]?.());
        metti(0);
    });
}
