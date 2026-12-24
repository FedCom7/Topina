/**
 * Topina Honors, la cerimonia: un premio alla volta.
 *
 * Sorella di Night Recap e Final Whistle: una scena sopra tutto il sito. I
 * premi sono gli stessi della pagina #honors (`getHonorsBundle`), qui si
 * decide solo COME si raccontano: copertina, i cinque premi di ruolo in
 * fila, poi un premio alla volta — i candidati in grigio, il buio, il vincitore
 * che si prende tutto lo schermo — MVP per ultimo, e in fondo l'albo della serata con i premi di ogni squadra.
 *
 * La sala resta buia anche nel tema chiaro: a teatro si spengono le luci.
 * Quando parte lo decide `ui/honors-avvio.js`.
 */

import { getHonorsBundle } from '../data/honors.js?v=731';
import { TEAM_PALETTE, TEAM_LOGOS } from '../data/team-config.js?v=539';
import { _sbRoman } from './team.js?v=962';
import { fetchFantasyData, getSuperBowlMatchup, SEASONS } from '../data.js?v=601';
import { montaLivello, razziDaiLati, coriandoliAttorno } from '../ui/live-fx.js?v=38';
import { squadraPreferita } from '../utils/preferenze.js?v=2';
import { ORO, esc, ridotto, colore, squadra, chip, cognome, preparaFoto, contaSu, ecoHTML, esplode, inOnda, vaInOnda } from '../ui/regia-scene.js?v=30';

const RUOLI = ['k', 'te', 'wr', 'rb', 'qb'];
const PREMI = ['steal', 'cpoy', 'oroy', 'dpoy', 'opoy', 'coach', 'mvp'];
const nomeDi = (a, v) => a.kind === 'coach' ? squadra(v.teamKey) : v.name;

/** Le righe di #honors scrivono "305,7 pt": qui numeri e unita' all'inglese. */
const stat = (s) => String(s ?? '').replace(/(\d),(\d)/g, '$1.$2').replace(/\bpt\b/g, 'pts');

const insegna = (a, v) => a.kind === 'coach' ? squadra(v.teamKey) : cognome(v);

let foto = new Map();           // nome → URL gia' risolta
const srcDi = (a, v) => a.kind === 'coach'
    ? TEAM_LOGOS[squadra(v.teamKey)] : foto.get(v.name) || 'images/fallback-player.svg';
const imgHTML = (a, v, cls) => `<img class="${cls}${a.kind === 'coach' || v.pos === 'DEF' ? ' is-logo' : ''}" src="${esc(srcDi(a, v))}" alt=""
    onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;
/* ─── Le scene (come sono fatte: ui/regia-scene.js) ──────────────────── */

/** Si apre con l'attesa della finale: solo parole, e la serata a tutto
 *  schermo: prima il contorno, poi i fari la accendono (i loghi delle finaliste
 *  e la fascia gialla sono stati scartati dall'utente). A finale giocata, per chi la
 *  rivede, la frase passa al passato. */
const attesa = (anno, giocata) => ({
    html: `<div class="hc-attesa">
        <p class="hc-attesa-sub">${giocata ? 'Before' : 'While we wait for'}</p>
        <p class="hc-attesa-sb">Super Bowl ${_sbRoman(anno)}</p>
        <h1 class="hc-attesa-sera" aria-label="Honors night"><span aria-hidden="true">Honors<br>night</span><span aria-hidden="true">Honors<br>night</span></h1>
    </div>`,
    fasi: [], dura: 4800, calma: true,
});

const copertina = (anno) => ({
    html: `<div class="hc-cover">
        <h1>Topina<br>Honors</h1>
        <p class="hc-cover-anno">${anno}</p>
        <p class="hc-cover-sub">The best of the regular season,<br>one award at a time.</p>
    </div>`,
    fasi: [], dura: 3400,
});

/** I cinque di ruolo come una presentazione in diretta: cinque lame a tutta
 *  altezza (fasce sul telefono) che entrano una dopo l'altra col vincitore gia'
 *  sopra. Niente dorsi da girare: prima dell'ingresso non c'e' niente. */
const PASSO_RUOLO = 430;
const ruoli = (premi) => ({
    html: `<div class="hc-ruoli">
        <h2 class="hc-premio">Best at every position</h2>
        <div class="hc-lame">${premi.map((a, i) => {
            const w = a.winner, cognome = insegna(a, w);
            const nome = w.name.trim().split(/\s+/)[0];
            return `
            <div class="hc-lama" style="--i:${i};--c:${colore(w.teamKey)}">
                <span class="hc-lama-ruolo" aria-hidden="true">${a.id.toUpperCase()}</span>
                ${imgHTML(a, w, 'hc-lama-foto')}
                <div class="hc-lama-testo">
                    <small>${esc(nome === cognome ? a.name : nome)}</small>
                    <b style="--n:${Math.max(6, cognome.length)}">${esc(cognome)}</b>
                    <span class="hc-lama-pt"><span data-conta="${w.total.toFixed(1)}">${w.total.toFixed(1)}</span> pts</span>
                    ${chip(w.teamKey)}
                </div>
            </div>`;
        }).join('')}</div>
    </div>`,
    fasi: [[500, 'is-svelato']], svela: 'is-svelato', dura: 500 + premi.length * PASSO_RUOLO + 4000,
    entra: (palco) => palco.querySelectorAll('[data-conta]').forEach((el, i) => contaSu(el, i * PASSO_RUOLO + 180)),
});

/** Un premio: i candidati in grigio nelle stesse lame dei ruoli, una luce che li
 *  passa in rassegna, il buio, e la lama del vincitore che esplode a tutto
 *  schermo nel colore della sua squadra. Per l'MVP prima se ne va l'ultimo. */
function premio(a) {
    const w = a.winner, mvp = a.id === 'mvp';
    const inGara = a.finalists.slice(0, a.kind === 'coach' ? 4 : 3);
    if (!inGara.includes(w)) inGara[Math.max(0, inGara.length - 1)] = w;
    const candidati = [...inGara].sort((x, y) => nomeDi(a, x).localeCompare(nomeDi(a, y)));   // l'ordine non deve tradire
    const eliminato = mvp && inGara.length > 2 ? inGara.filter(v => v !== w).pop() : null;
    const altri = a.finalists.filter(f => f !== w).slice(0, 2);
    const scritta = insegna(a, w);
    const caccia = eliminato ? 3500 : 1900, buio = caccia + (mvp ? 2000 : 1400), svela = buio + (mvp ? 900 : 420);
    return {
        html: `<div class="hc-premio-scena" style="--c:${colore(w.teamKey)}">
            ${ecoHTML(scritta)}
            <h2 class="hc-premio">${esc(a.name)}</h2>
            <p class="hc-desc">${esc(a.desc)}</p>
            <div class="hc-lame hc-lame--cand">
                ${candidati.map((v, i) => {
                    const cognome = insegna(a, v), nome = a.kind === 'coach' ? '' : v.name.trim().split(/\s+/).slice(0, v.pos === 'DEF' ? -1 : 1).join(' ');
                    return `<div class="hc-lama${v === w ? ' is-lui' : ''}${v === eliminato ? ' is-primo-fuori' : ''}" style="--i:${i}">
                    ${v.pos && a.kind !== 'coach' ? `<span class="hc-lama-ruolo" aria-hidden="true">${esc(v.pos)}</span>` : ''}
                    ${imgHTML(a, v, 'hc-lama-foto')}
                    <div class="hc-lama-testo">${nome ? `<small>${esc(nome)}</small>` : ''}<b style="--n:${Math.max(6, cognome.length)}">${esc(cognome)}</b></div>
                </div>`;
                }).join('')}
                <i class="hc-caccia" aria-hidden="true"></i>
            </div>
            <div class="hc-vince">
                <p class="hc-insegna" style="--n:${Math.max(4, scritta.length)}" aria-hidden="true">${esc(scritta)}</p>
                ${imgHTML(a, w, 'hc-foto')}
                <div class="hc-vince-testo">
                    <b class="hc-nome">${esc(nomeDi(a, w))}</b>
                    <span class="hc-stat">${esc(stat(a.statLine(w)))}</span>
                    ${a.kind === 'coach' ? '' : chip(w.teamKey)}
                    ${altri.length ? `<span class="hc-altri">Ahead of ${altri.map(v => esc(nomeDi(a, v))).join(' and ')}</span>` : ''}
                </div>
            </div>
        </div>`,
        fasi: [...(eliminato ? [[2300, 'is-elimina']] : []), [caccia, 'is-caccia'], [buio, 'is-buio'], [svela, 'is-svelato']],
        svela: 'is-svelato', dura: svela + (mvp ? 8000 : 4800),
        botto: (scena) => botto(scena, [colore(w.teamKey), '#ffffff', ORO], mvp),
    };
}

/** Il vincitore si prende lo schermo: fondo, lampo, coriandoli. */
function botto({ el, palco, fx }, colori, mvp) {
    el.style.setProperty('--luce', colori[0]);
    if (!ridotto()) esplode(el.querySelector('.hc-fondo'), palco.querySelector('.is-lui'));
    el.classList.add('is-botto');
    if (ridotto()) return;
    const liv = montaLivello(fx, 'live-fx');
    coriandoliAttorno(liv, palco.querySelector('.hc-foto'), colori, { dura: mvp ? 6000 : 2600, coriandoli: mvp ? 110 : 46 });
    if (mvp) razziDaiLati(liv, colori, { dura: 7000, ogni: 620 });
}

/** Il respiro fra i premi e le All-Pro: sala buia, fari lenti, due righe. */
const respiro = () => ({
    html: `<div class="hc-cover hc-respiro">
        <h1>All-Pro<br>Teams</h1>
        <p class="hc-cover-sub">One award left to give.<br>First, the best lineups of the season.</p>
    </div>`,
    fasi: [], dura: 4200, calma: true,
});

const diSquadra = (l) => (l || []).filter(x => x.player);

/** Una squadra All-Pro: i nove titolari in due file (tre sul telefono) di lame
 *  oblique. Niente punti: subito dopo c'e' l'MVP, che e' chi ne ha di piu'. */
function allPro(nome, squadra9, prima = false) {
    const inPiedi = matchMedia('(max-width: 900px) and (orientation: portrait)').matches;
    const perFila = inPiedi ? 3 : 5, passo = prima ? 190 : 110;
    const file = [];
    for (let i = 0; i < squadra9.length; i += perFila) file.push(squadra9.slice(i, i + perFila));
    return {
        html: `<div class="hc-ap${prima ? ' is-prima' : ''}" style="--passo:${passo}ms">
            <h2 class="hc-premio">All-Pro <em>${esc(nome)}</em></h2>
            <div class="hc-ap-file">${file.map((f, r) => `<div class="hc-ap-fila">${f.map(({ slot, player: v }, k) => {
                const cognome = insegna({}, v);
                return `<div class="hc-ap-lama" style="--i:${r * perFila + k};--c:${colore(v.teamKey)}">
                    <span class="hc-ap-ruolo">${esc(slot)}</span>
                    ${imgHTML({}, v, 'hc-ap-foto')}
                    <div class="hc-ap-testo"><b style="--n:${Math.max(7, cognome.length)}">${esc(cognome)}</b>${chip(v.teamKey)}</div>
                </div>`;
            }).join('')}</div>`).join('')}</div>
        </div>`,
        fasi: [[400, 'is-svelato']], svela: 'is-svelato', dura: 400 + squadra9.length * passo + (prima ? 5200 : 4200),
    };
}

function albo(anno, premi) {
    const mia = squadraPreferita();
    const conto = Object.keys(TEAM_PALETTE).map(k => ({ k, n: premi.filter(a => a.winner.teamKey === k).length }))
        .sort((a, b) => b.n - a.n);
    const max = Math.max(1, ...conto.map(c => c.n));
    const primi = conto.filter(c => c.n === max);
    const frase = primi.length === 1
        ? `${squadra(primi[0].k)} take${/s$/.test(squadra(primi[0].k)) ? '' : 's'} home the most: ${max} of ${premi.length}.`
        : `${primi.map(c => squadra(c.k)).join(' and ')} share the night: ${max} each.`;
    return {
        html: `<div class="hc-albo">
            <h2 class="hc-albo-tit">${esc(frase)}</h2>
            <div class="hc-conto">${conto.map(c => `
                <div class="hc-conto-sq${c.k === mia ? ' is-mia' : ''}" style="--c:${colore(c.k)};--q:${c.n / max}">
                    <img src="${TEAM_LOGOS[squadra(c.k)]}" alt="">
                    <b>${c.n}</b><i></i><span>${esc(squadra(c.k))}</span>
                </div>`).join('')}</div>
            <ol class="hc-lista">${[...premi].reverse().map(a => `
                <li style="--c:${colore(a.winner.teamKey)}">${imgHTML(a, a.winner, 'hc-lista-foto')}
                    <span><small>${esc(a.name)}</small><b>${esc(nomeDi(a, a.winner))}</b></span>
                    ${a.kind === 'coach' ? '' : `<img class="hc-lista-sq" src="${TEAM_LOGOS[squadra(a.winner.teamKey)] || ''}" alt="${esc(squadra(a.winner.teamKey))}">`}</li>`).join('')}</ol>
            <div class="hc-fine">
                <button type="button" class="hc-vai" data-hc="chiudi">Go to the site</button>
                <button type="button" class="hc-link" data-hc="honors">All the numbers</button>
                <button type="button" class="hc-link" data-hc="daccapo">Watch again</button>
            </div>
        </div>`,
        fasi: [], dura: Infinity, ultima: true,
    };
}

/**
 * Va in onda. Si risolve alla chiusura (true), o subito con false se quell'anno
 * i vincitori non si possono ancora dire (`prova`, solo dal banco, li dice
 * lo stesso: sono quelli che uscirebbero oggi).
 */
export async function cerimonia(anno, { onMontata, onChiudi, prova, valida } = {}) {
    if (inOnda()) return false;
    // Rookie e Comeback guardano tutte le stagioni prima: se la rete ne perde una
    // uscirebbe il vincitore sbagliato. Meglio nessuna cerimonia.
    const stagioni = await Promise.all(SEASONS.filter(y => +y <= +anno).map(y => fetchFantasyData(y)));
    if (!stagioni.every(Boolean)) return false;
    const [bundle, dati] = await Promise.all([getHonorsBundle(anno), fetchFantasyData(anno)]);
    if (!(bundle?.revealed || (prova && bundle)) || inOnda()) return false;
    const trova = (id) => bundle.awards.find(a => a.id === id && a.winner);
    const diRuolo = RUOLI.map(trova).filter(Boolean), grandi = PREMI.map(trova).filter(Boolean);
    const squadre = { prima: diSquadra(bundle.allPro?.first), seconda: diSquadra(bundle.allPro?.second) };
    foto = await preparaFoto([
        ...[...diRuolo, ...grandi].filter(a => a.kind === 'player').flatMap(a => [a.winner, ...a.finalists.slice(0, 3)]),
        ...[...squadre.prima, ...squadre.seconda].map(x => x.player)], anno);
    // le All-Pro stanno prima dell'MVP e dopo tutti gli altri: la difesa della
    // First Team e' il Defensive Player of the Year, prima lo direbbe
    const mvp = grandi.filter(a => a.id === 'mvp'), altri = grandi.filter(a => a.id !== 'mvp');

    if (valida && !valida()) return false;      // i dati sono arrivati troppo tardi: si e' gia' nel sito
    const sb = dati && getSuperBowlMatchup(dati, anno);       // null finche' non si e' giocata
    const giocata = !prova && (parseFloat(sb?.team1?.score) > 0 || parseFloat(sb?.team2?.score) > 0);
    const scene = [attesa(anno, giocata), copertina(anno), ...(diRuolo.length ? [ruoli(diRuolo)] : []), ...altri.map(premio),
        ...(squadre.prima.length ? [respiro()] : []),
        ...(squadre.seconda.length ? [allPro('Second Team', squadre.seconda)] : []),
        ...(squadre.prima.length ? [allPro('First Team', squadre.prima, true)] : []),
        ...mvp.map(premio), albo(anno, [...diRuolo, ...grandi])];
    return vaInOnda(scene, {
        titolo: `Topina Honors ${anno}, the ceremony`, onMontata, onChiudi,
        azioni: { honors: (chiudi) => { chiudi(); location.hash = '#honors'; } },
    });
}
