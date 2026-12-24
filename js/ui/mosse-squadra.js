/**
 * Pagina squadra NFL, linguetta Transactions: la stagione di mercato. In alto un punto per
 * giocatore, settimana per settimana (sopra chi arriva, sotto chi parte); sotto l'elenco coi
 * due lati e la data in mezzo. Tre viste: rosa, practice squad, infermeria. Le ultime mosse
 * ci sono subito, l'anno intero (~600 KB) si scarica quando si apre la linguetta. CSS `.mv-*`.
 */
import { testa, nick } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';
import { getMosse, dividi, normNome } from '../data/mosse-nfl.js?v=1';
import { getOrigini, unisciScambi, completaMosse } from './mosse-origini.js?v=1';
import { panoramaHTML } from './mosse-panorama.js?v=1';
import { apriScheda } from './scheda-rosa.js?v=1';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';

const VISTE = [['tutto', 'Overview'], ['rosa', 'In and out'], ['ps', 'Practice squad'], ['inf', 'Injured lists']];
const LATI = { rosa: ['In', 'Out'], ps: ['Joined or called up', 'Let go'], inf: ['On the way back', 'Sidelined'] };
const G = 864e5, data = (d, o) => new Date(d).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' }), giorno = (m) => m.data.slice(0, 10);
const persone = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;
let vista = 'tutto';

/** Mosse di una vista → una riga per lato: { giorno, verso, etichetta, chi }. Lo scambio conta nei due lati. */
const lato = (M, v) => M.filter(m => (m.scambio ? v === 'rosa' : m.k === v)).flatMap(m => (m.scambio ? [{ ...m, verso: 1, chi: m.dentro }, { ...m, verso: -1, chi: m.fuori }] : [m]));

/**
 * Il registro ESPN salta molte mosse (soprattutto i tagli di fine agosto): la frase non da' mai
 * un totale come se fosse completo. In corso d'anno dice le ultime due mosse, dopo "logged".
 */
function frase(R, v, squadra, corrente) {
    const n = (f) => R.filter(f).reduce((t, m) => t + m.chi.length, 0), resta = /Extended|Re-signed|Fifth-year/, ordine = [...R].sort((a, b) => (a.data < b.data ? 1 : -1));
    // chi e' uscito e poi rientrato (o il contrario) non e' "l'ultimo a partire": conta la sua mossa piu' recente
    const ultimo = (f) => { const gia = new Set(); for (const m of ordine) { const c = m.chi.find(x => !gia.has(x.nome)); if (c && f(m)) return c.nome; m.chi.forEach(x => gia.add(x.nome)); } return null; };
    const [su, giu] = v === 'inf' ? [ultimo(m => /Activated|Back/.test(m.etichetta)), ultimo(m => m.verso < 0)] : [ultimo(m => m.verso > 0 && !resta.test(m.etichetta || '')), ultimo(m => m.verso < 0)];
    if (corrente && su && giu) return v === 'inf' ? `${giu} is the latest to be sidelined, ${su} the latest back.` : v === 'ps' ? `${su} is the latest practice squad addition or call-up.` : `${su} is the latest to arrive, ${giu} the latest to leave.`;
    if (v === 'ps') return `${persone(n(m => /Called/.test(m.etichetta)), 'game-day call-up', 'game-day call-ups')} and ${persone(n(m => /Promoted/.test(m.etichetta)), 'promotion', 'promotions')} from the practice squad logged.`;
    if (v === 'inf') return `${persone(n(m => m.verso < 0), 'move', 'moves')} to an injured list logged, ${n(m => /Activated|Back/.test(m.etichetta))} back.`;
    return `${persone(n(m => m.verso > 0 && !resta.test(m.etichetta || '')), 'arrival', 'arrivals')} and ${persone(n(m => m.verso < 0), 'departure', 'departures')} logged for the ${squadra}.`;
}

/** Un punto per giocatore, una colonna per settimana dal 15 febbraio. */
function anno(R, year, corrente) {
    const inizio = Date.UTC(year, 1, 15), fine = corrente ? Math.min(Date.now(), Date.UTC(year + 1, 1, 14)) : Date.UTC(year + 1, 1, 14), n = Math.floor((fine - inizio) / G / 7) + 1;
    const S = Array.from({ length: n }, () => ({ su: [], giu: [] }));
    for (const m of R) { const i = Math.floor((Date.parse(m.data) - inizio) / G / 7); if (S[i]) for (const c of m.chi) S[i][m.verso > 0 ? 'su' : 'giu'].push({ c, m }); }
    const pila = (v, cls, i) => `<span class="mv-pila ${cls}" style="grid-column:${i + 1}">${v.map(({ c, m }) => `<i data-g="${giorno(m)}"${ttAttr({ occhiello: data(m.data, { month: 'long', day: 'numeric' }), titolo: c.nome, linee: [[c.pos, m.etichetta].filter(Boolean).join(', ')] })}></i>`).join('')}</span>`;
    const mesi = []; for (let i = 0; i < n; i++) { const t = data(inizio + (i * 7 + 3) * G, { month: 'short' }); if (mesi.at(-1)?.t !== t) mesi.push({ t, i, n: 1 }); else mesi.at(-1).n++; }
    return `<div class="mv-anno" style="--n:${n}" aria-hidden="true">${S.map((s, i) => pila(s.su, 'su', i) + pila(s.giu, 'giu', i)).join('')}${mesi.map(m => `<span class="mv-mese" style="grid-column:${m.i + 1}/span ${m.n}">${m.n > 2 ? m.t : ''}</span>`).join('')}</div>`;
}

export function disegnaMosse(box, ctx) {
    if (!box) return;
    const inRosa = new Map((ctx.teamRoster?.players || []).map(p => [normNome(p.name), p]));
    const st = box._mosse = { ctx, inRosa, M: dividi(ctx.recenti || []), piena: false, tutto: false };
    const disegna = () => {
        const { M, piena } = st, R = lato(M, vista), giorni = new Map();
        for (const m of R) { const g = giorno(m); if (!giorni.has(g)) giorni.set(g, []); giorni.get(g).push(m); }
        const mesi = new Map(); for (const [g, v] of [...giorni].sort((a, b) => (a[0] < b[0] ? 1 : -1))) { const k = g.slice(0, 7); if (!mesi.has(k)) mesi.set(k, []); mesi.get(k).push([g, v]); }
        const chi = (c) => { const p = inRosa.get(normNome(c.nome)); return `<b>${p ? `<button type="button" data-chi="${esc(normNome(c.nome))}">${esc(c.nome)}</button>` : esc(c.nome)}</b>${c.pos ? ` <em>${esc(c.pos)}</em>` : ''}`; };
        const voci = (v) => { const E = new Map(); for (const m of v.filter(x => !x.scambio)) E.set(m.etichetta, [...(E.get(m.etichetta) || []), ...m.chi]); return [...E].map(([e, c]) => `<p class="mv-voce"><small>${esc(e)}</small>${c.map(chi).join(', ')}</p>`).join(''); };
        const riga = ([g, v]) => { const su = voci(v.filter(m => m.verso > 0)), giu = voci(v.filter(m => m.verso < 0)), sc = [...new Set(v.filter(m => m.scambio).map(m => m.frase))];
            return `<div class="mv-giorno" data-giorno="${g}"><time datetime="${g}">${data(g, { month: 'short', day: 'numeric' })}</time>${su ? `<div class="mv-in">${su}</div>` : ''}${giu ? `<div class="mv-out">${giu}</div>` : ''}${sc.map(f => `<p class="mv-scambio"><b>Trade</b>${esc(f)}.</p>`).join('')}</div>`; };
        const tutti = [...mesi], visti = st.tutto ? tutti : tutti.slice(0, 3), nome = nick(ctx.abbr);
        const comandi = `<div class="an-avg-toggle" role="group" aria-label="Which moves">${VISTE.map(([k, l]) => `<button type="button" class="an-avg-pill${k === vista ? ' active' : ''}" data-vista="${k}" aria-pressed="${k === vista}">${l}</button>`).join('')}</div>`;
        if (vista === 'tutto' && (M.length || !piena)) {
            st.largo = box.clientWidth;
            box.innerHTML = piena ? panoramaHTML(M, ctx, inRosa, comandi, Math.max(300, st.largo), st.O, st.sc) : `<section class="nh-cap mv-pagina">${testa('The year in moves', `Every move by the ${nome}.`, { comandi })}<p class="mv-attesa" role="status">Loading the whole season…</p></section>`;
            return;
        }
        box.innerHTML = !M.length && piena ? `<section class="nh-cap mv-pagina">${testa('Roster moves', `No moves on record for the ${nome} in ${ctx.year}.`)}</section>` : `<section class="nh-cap mv-pagina">${testa('Roster moves', piena ? frase(R, vista, nome, ctx.corrente) : `The latest moves by the ${nome}.`, { comandi })}
            ${piena ? anno(R, ctx.year, ctx.corrente) : '<p class="mv-attesa" role="status">Loading the whole season…</p>'}
            ${R.length ? `<div class="mv-lati"><span>${LATI[vista][0]}<i></i></span><span><i></i>${LATI[vista][1]}</span></div>` : '<p class="mv-attesa">Nothing here yet.</p>'}
            ${visti.map(([k, v]) => `<div class="mv-blocco"><h3>${data(`${k}-15`, { month: 'long' })}${k.slice(0, 4) !== String(ctx.year) ? ` ${k.slice(0, 4)}` : ''}</h3>${v.map(riga).join('')}</div>`).join('')}
            ${visti.length < tutti.length ? `<button type="button" class="mv-piu">Show everything back to ${data(`${tutti.at(-1)[0]}-15`, { month: 'long' })}</button>` : ''}
            ${piena ? '<p class="pm-note">One dot per player, week by week from mid-February. From the ESPN transaction log, which is not complete: many of the late-August roster cuts are missing.</p>' : ''}</section>`;
    };
    st.disegna = disegna;
    disegna();
    // l'anno intero, una volta, quando la linguetta e' in vista
    box._apri = () => {
        if (st.piena || st.chiesto || box._mosse !== st) return;
        st.chiesto = true;
        Promise.all([getMosse(ctx.abbr, ctx.year), getOrigini(ctx.year)]).then(([M, O]) => { if (box._mosse !== st) return; if (M) { st.O = O; st.sc = unisciScambi(O, M, ctx.abbr); completaMosse(M, st.sc, ctx.year); st.M = M; st.piena = true; disegna(); } else { st.chiesto = false; if (vista === 'tutto') { vista = 'rosa'; disegna(); } const a = box.querySelector('.mv-attesa'); if (a) a.textContent = 'The full season could not be loaded right now.'; } });
    };
    if (box.closest('.nfl-sec')?.hidden === false) box._apri();
    bindTooltipRicco(box);
    if (box.dataset.mosse) return;
    box.dataset.mosse = '1';
    // i disegni dell'Overview sono fatti sulla larghezza del box: si rifanno quando cambia
    new ResizeObserver(() => { const s = box._mosse; if (vista === 'tutto' && s.piena && box.clientWidth && Math.abs(box.clientWidth - s.largo) > 8) s.disegna(); }).observe(box);
    box.addEventListener('click', (e) => {
        const s = box._mosse, v = e.target.closest('[data-vista]'), punto = e.target.closest('.mv-pila [data-g], .mp-quadrante [data-g]'), p = e.target.closest('[data-chi]');
        if (v) { vista = v.dataset.vista; s.tutto = false; s.disegna(); box.querySelector(`[data-vista="${vista}"]`)?.focus({ preventScroll: true }); }
        else if (e.target.closest('.mv-piu')) { s.tutto = true; s.disegna(); }
        else if (punto) { const g = punto.dataset.g; if (punto.dataset.k) { vista = punto.dataset.k; s.disegna(); } if (!box.querySelector(`[data-giorno="${g}"]`)) { s.tutto = true; s.disegna(); } const r = box.querySelector(`[data-giorno="${g}"]`); r?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); r?.classList.add('is-mira'); setTimeout(() => r?.classList.remove('is-mira'), 1800); }
        else if (p) apriScheda(s.inRosa.get(p.dataset.chi), s.ctx);
    });
}
