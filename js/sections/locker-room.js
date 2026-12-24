/**
 * Locker Room (#locker-room, #locker-room/{squadra}): lo spogliatoio delle quattro rose, a tutto schermo.
 * La scena e' js/ui/spogliatoio.js, i dati js/data/spogliatoio.js: si scaricano solo entrando qui o arrivando
 * alla fascia nel capitolo Roster della pagina squadra (`montaFascia`), che porta a questa pagina.
 */
import { initPlayerModal, openPlayerModal } from '../components/player-modal.js?v=900';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { squadraPreferita } from '../utils/preferenze.js?v=2';

const carica = () => Promise.all([import('../ui/spogliatoio.js?v=3'), import('../data/spogliatoio.js?v=11')]);
const FRECCIA = (d) => `<svg viewBox="0 0 26 52" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="${d}"/></svg>`;
let sala = null, inCorso = false;

/** La squadra dell'indirizzo; senza, quella del cuore. */
function squadraScelta() {
    const k = location.hash.split('/')[1];
    return TEAM_PALETTE[k] ? k : null;
}

export async function initLockerRoom() {
    const k = squadraScelta();
    if (sala) { if (k) sala.vaiSquadra(k); return; }
    if (inCorso) return;
    inCorso = true;
    const box = document.getElementById('lk-sala'), nav = document.getElementById('lk-squadre');
    try {
        const [{ montaSpogliatoio }, { datiSpogliatoio }] = await carica();
        const { anno, squadre } = await datiSpogliatoio(k || squadraPreferita() || 'sommo');
        if (!squadre.some(s => s.giocatori.length)) throw new Error('nessuna rosa');
        initPlayerModal();
        nav.innerHTML = squadre.map(s => `<button type="button" data-k="${s.key}" aria-pressed="false" aria-label="${s.nome}" style="--c:${TEAM_PALETTE[s.key].bright}"><img src="Team%20Logo/team_${s.key}.svg" alt=""><span>${s.nome}</span></button>`).join('');
        sala = await montaSpogliatoio(box, squadre, {
            tocco: (p) => openPlayerModal({ name: p.nome, pos: p.pos, nfl: p.nfl, year: String(anno), game: null }),
            squadra: (key) => nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key)),
        });
        nav.onclick = (e) => {
            const b = e.target.closest('button'); if (!b) return;
            history.replaceState(history.state, '', `#locker-room/${b.dataset.k}`);     // niente cambio di pagina: ricaricando si torna qui
            sala.vaiSquadra(b.dataset.k);
        };
        box.insertAdjacentHTML('afterend', `<button type="button" class="lk-va sx" aria-label="Previous lockers">${FRECCIA('M20 6 6 26l14 20')}</button><button type="button" class="lk-va dx" aria-label="Next lockers">${FRECCIA('m6 6 14 20L6 46')}</button>
            <div class="lk-divise" role="group" aria-label="Jersey"><button type="button" data-d="home" aria-pressed="true">Home</button><button type="button" data-d="away" aria-pressed="false">Away</button><button type="button" data-d="alt" aria-pressed="false">Alternate</button></div>`);
        const stanza = box.parentElement, divise = stanza.querySelector('.lk-divise');
        stanza.querySelector('.sx').onclick = () => sala.scorri(-1);
        stanza.querySelector('.dx').onclick = () => sala.scorri(1);
        divise.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sala.divisa(b.dataset.d); divise.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
        const ora = squadraScelta(); if (ora && ora !== (k || '')) sala.vaiSquadra(ora);      // ha cambiato indirizzo mentre caricava
    } catch (e) {
        console.error('Locker room error:', e);
        box.innerHTML = '<div class="empty-state"><p class="empty-state-text">The locker room did not load. Reload the page to try again.</p></div>';
    }
    inCorso = false;
}

let fascia = null, attesa = null;
/** La fascia nella pagina squadra: i primi armadietti, fermi; toccandola si entra. Si monta solo arrivandoci. */
export function montaFascia(link, key) {
    fascia?.smonta(); fascia = null; attesa?.disconnect();
    attesa = new IntersectionObserver(async ([v]) => {
        if (!v.isIntersecting) return;
        attesa.disconnect();
        try {
            const [{ montaSpogliatoio }, { datiSpogliatoio }] = await carica(), { squadre } = await datiSpogliatoio(key), mia = squadre.find(s => s.key === key);
            if (!link.isConnected) return;
            if (!mia?.giocatori.length) { link.hidden = true; return; }
            const m = await montaSpogliatoio(link.querySelector('.lk-fascia-scena'), [mia], { vetrina: true });
            if (link.isConnected) { fascia?.smonta(); fascia = m; } else m.smonta();
        } catch (e) { console.warn('[locker room]', e.message); link.hidden = true; }
    }, { rootMargin: '300px' });
    attesa.observe(link);
}
