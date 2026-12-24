/**
 * "Inside the game" del Live: le partite NFL in fila, e di quella scelta la testata di Game Day, il campo, chi
 * prende i palloni (coi giocatori delle due rose in evidenza) e il confronto fra le due squadre.
 * I dati li prepara sections/live.js (`datiPartita`).
 */
import { heroHTML, aggiornaHero, avviaHero, coloriPartita } from './gameday-scena.js?v=41';
import { bindFieldStrip, sostituisciStriscia } from './field-strip.js?v=195';
import { esc, f1, img, logoNfl as LOGO } from './live-scena.js?v=2';

/** La fila delle partite: prima quelle coi miei, un filo, poi le altre. I puntini sono i miei titolari. */
function filaHTML(giochi, id) {
    let staccato = false;
    return giochi.map(g => {
        const stacca = g.altra && !staccato && (staccato = true) ? '<span class="riga-altre"></span>' : '', p = g.stato === 'pre', on = g.id === id;
        return `${stacca}<button type="button" data-ir="${esc(g.sigla)}" class="is-${g.stato}${g.altra ? ' altra' : ''}${on ? ' on' : ''}" aria-pressed="${on}" aria-label="${esc(`${g.away.abbr} at ${g.home.abbr}, ${g.quando}`)}" style="${coloriPartita(g)}"><span class="due">${[g.away, g.home].map(t => `<span><img alt="" src="${LOGO(t.abbr)}">${p ? '' : t.score}</span>`).join('')}</span><span class="st">${esc(g.quando)}${`<u class="l${g.lato + 1}"></u>`.repeat(g.miei)}</span></button>`;
    }).join('');
}

const NV = (n, u) => `<em>${n}</em> ${u}`, UNO = (n, u) => (n ? `, ${NV(n, u)}` : '');

/** Bersagli, portate, lanci dell'attacco scelto. La parte piena della barra e' quello che si e' concretizzato. */
function usoHTML({ giocatori, fermi, iniziata }) {
    const riga = (p, w, pieno, testo) => `<div class="us${p.lato == null ? '' : ` mio l${p.lato + 1}`}">${`<img alt="" loading="lazy" src="${esc(p.foto)}" onerror="this.onerror=null;this.src='images/fallback-player.svg'">`}<div><div class="n"><b>${esc(p.breve)}</b><span>${testo}</span></div><div class="bar" style="--w:${w};--p:${pieno}"><i></i><i></i></div></div><span class="p big">${f1(p.pts)}</span></div>`;
    const spenti = (...ruoli) => fermi.filter(x => ruoli.includes(x.pos)).map(x => `<div class="us mio fermo l${x.lato + 1}">${img(x)}<div><div class="n"><b>${esc(x.breve)}</b><span>${iniziata ? 'nothing yet' : ''}</span></div><div class="bar"></div></div><span class="p big">${iniziata ? '0.0' : ''}</span></div>`).join('');
    const top = (k, quanti, poi) => giocatori.filter(p => p[k]).sort((a, b) => b[k] - a[k] || (b[poi] || 0) - (a[poi] || 0)).slice(0, quanti);
    const pr = top('targets', 7, 'rec_yds'), co = top('rush_att', 4, 'rush_yds'), pa = top('pass_att', 2, 'pass_yds');
    const mt = Math.max(1, ...pr.map(p => p.targets)), mc = Math.max(1, ...co.map(p => p.rush_att)), blocco = (t, r) => (r ? `<h3>${t}</h3>${r}` : '');
    return `<div>${blocco('Targets', pr.map(p => riga(p, p.targets / mt * 100, (p.rec || 0) / mt * 100, `${NV(`${p.rec || 0}/${p.targets}`, 'rec')}, ${NV(p.rec_yds || 0, 'yd')}${UNO(p.rec_td, 'TD')}`)).join('') + spenti('WR', 'TE'))}</div>
        <div>${blocco('Carries', co.map(p => riga(p, 0, p.rush_att / mc * 100, `${NV(p.rush_att, 'car')}, ${NV(p.rush_yds || 0, 'yd')}${UNO(p.rush_td, 'TD')}`)).join('') + spenti('RB'))}${blocco('Passing', pa.map(p => riga(p, 100, (p.pass_comp || 0) / p.pass_att * 100, `<em>${p.pass_comp || 0}/${p.pass_att}</em>, ${NV(p.pass_yds || 0, 'yd')}${UNO(p.pass_td, 'TD')}${UNO(p.pass_int, 'INT')}`)).join('') + spenti('QB'))}</div>`;
}

/* ESPN scrive "5-12", "2-14", "31:20": per le barre serve un numero solo. `giu`: meglio averne meno. */
const primo = (v) => parseFloat(String(v ?? '').match(/-?\d+(\.\d+)?/)?.[0]) || 0;
const quota = (v) => { const [a, b] = String(v ?? '').split('-').map(Number); return b ? a / b : 0; };
const secondi = (v) => { const [m, s] = String(v ?? '').split(':').map(Number); return (m || 0) * 60 + (s || 0); };
const VOCI = [['totalYards', 'Total yards'], ['netPassingYards', 'Passing yards'], ['rushingYards', 'Rushing yards'], ['firstDowns', 'First downs'], ['thirdDownEff', '3rd down', quota, 0, (v) => String(v).replace('-', '/')], ['sacksYardsLost', 'Sacks allowed', primo, 1, primo], ['turnovers', 'Turnovers', primo, 1], ['totalPenaltiesYards', 'Penalties', primo, 1], ['possessionTime', 'Possession', secondi]];
function confrontoHTML(a, h) {
    if (!a || !h) return '';
    return `<div class="cf">${VOCI.map(([k, nome, num = primo, giu = 0, scrivi = (v) => v]) => {
        if (a[k] == null && h[k] == null) return '';
        const [x, y] = [a, h].map(t => Math.max(0, num(t[k]))), m = Math.max(x, y) || 1, v = x === y ? 0 : (x > y) !== !!giu ? 1 : 2, t = (q) => (q[k] == null ? '–' : esc(scrivi(q[k])));
        return `<div><b class="${v === 1 ? 'top' : ''}">${t(a)}</b><i style="--w:${x / m * 100};--k:var(--ca)"></i><span>${nome}</span><i class="dx" style="--w:${y / m * 100};--k:var(--ch)"></i><b class="${v === 2 ? 'top' : ''}">${t(h)}</b></div>`;
    }).join('')}</div>`;
}

const scrivi = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; return true; } return false; };

/**
 * `d`: { giochi, id, gara (per la testata), st (stato del campo), campo (HTML della striscia), attacchi, attacco, uso, conf }.
 * La testata e il campo restano quelli finche' la partita e' la stessa: rifarli farebbe ripartire le animazioni.
 */
export function aggiornaPartita(sez, d, { giocata, idrata }) {
    const fila = sez.querySelector('.ir'), ib = sez.querySelector('.ib'), sx = fila.scrollLeft;
    if (scrivi(fila, filaHTML(d.giochi, d.id))) fila.scrollLeft = sx;
    const chi = `<div class="chi" role="group" aria-label="Offense">${d.attacchi.map(t => `<button type="button" data-chi="${esc(t.abbr)}" aria-pressed="${t.abbr === d.attacco}" style="--k:var(${t.k})"><img alt="" src="${LOGO(t.abbr)}">${esc(t.nome)}</button>`).join('')}</div>`;
    const uso = `${chi}<div class="usi">${usoHTML(d.uso)}</div>`, conf = d.gara.state === 'pre' ? '' : confrontoHTML(d.conf[0], d.conf[1]), chiave = `${d.id}|${d.gara.state}|${!!d.campo}`;
    if (ib.dataset.era !== chiave) {
        ib.dataset.era = chiave;
        ib.style.cssText = coloriPartita(d.gara);
        ib.innerHTML = `${heroHTML(d.gara, d.st)}<div class="ib-c">${d.campo}</div><div class="ib-u"></div><div class="ib-f"></div>`;
        ib.classList.remove('nuova'); void ib.offsetWidth; ib.classList.add('nuova');
        const v = ib.querySelector('.fst');
        if (v) bindFieldStrip(ib.querySelector('.ib-c'), giocata);
        avviaHero(ib.querySelector('.gd-hero'));
    } else {
        aggiornaHero(ib.querySelector('.gd-hero'), d.gara, d.st);
        const v = ib.querySelector('.fst');
        if (v && d.campo && v.dataset.scena !== d.st.scena) {
            const t = document.createElement('div'), aperto = v.querySelector('.fst-recap')?.open;
            t.innerHTML = d.campo;
            // la linea del tempo resta al suo posto, o il cursore sparirebbe sotto il dito
            const n = sostituisciStriscia(v, t.firstElementChild);
            if (aperto && n.querySelector('.fst-recap')) n.querySelector('.fst-recap').open = true;
            bindFieldStrip(n, giocata);
        }
    }
    if (scrivi(ib.querySelector('.ib-u'), uso)) idrata(ib.querySelector('.ib-u'));
    scrivi(ib.querySelector('.ib-f'), conf);
}
