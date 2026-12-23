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

import { getHonorsBundle } from '../data/honors.js?v=728';
import { TEAM_PALETTE, TEAM_LOGOS } from '../data/team-config.js?v=538';
import { TEAMS, _sbRoman } from './team.js?v=931';
import { fetchFantasyData, getSuperBowlMatchup, SEASONS } from '../data.js?v=599';
import { playerImageService } from '../services/player-image-service.js?v=536';
import { montaLivello, razziDaiLati, coriandoliAttorno } from '../ui/live-fx.js?v=38';
import { squadraPreferita } from '../utils/preferenze.js?v=1';

const RUOLI = ['k', 'te', 'wr', 'rb', 'qb'];
const PREMI = ['steal', 'cpoy', 'oroy', 'dpoy', 'opoy', 'coach', 'mvp'];
const ORO = '#f5c518';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const colore = (k) => TEAM_PALETTE[k]?.bright || ORO;
const squadra = (k) => TEAMS[k]?.name || '';
const nomeDi = (a, v) => a.kind === 'coach' ? squadra(v.teamKey) : v.name;

/** Le righe di #honors scrivono "305,7 pt": qui numeri e unita' all'inglese. */
const stat = (s) => String(s ?? '').replace(/(\d),(\d)/g, '$1.$2').replace(/\bpt\b/g, 'pts');

/** Il cognome per la scritta grande, senza Jr/III; difese e squadre: l'ultima
 *  parola ("Steelers"), tranne le nostre, che hanno nomi propri. */
function insegna(a, v) {
    if (a.kind === 'coach') return squadra(v.teamKey);
    const p = v.name.trim().split(/\s+/);
    while (p.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(p[p.length - 1])) p.pop();
    return v.pos === 'DEF' ? p[p.length - 1] : p.slice(1).join(' ') || p[0];
}

let foto = new Map();           // nome → URL gia' risolta
const srcDi = (a, v) => a.kind === 'coach'
    ? TEAM_LOGOS[squadra(v.teamKey)] : foto.get(v.name) || 'images/fallback-player.svg';
const imgHTML = (a, v, cls) => `<img class="${cls}${a.kind === 'coach' || v.pos === 'DEF' ? ' is-logo' : ''}" src="${esc(srcDi(a, v))}" alt=""
    onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;
const chip = (k) => k ? `<span class="hc-team" style="--c:${colore(k)}"><img src="${TEAM_LOGOS[squadra(k)] || ''}" alt="">${esc(squadra(k))}</span>` : '';

/** Le foto prima di cominciare: una busta che si apre su una sagoma grigia
 *  butta via il momento. Con un tetto, poi si va in onda con quello che c'e'. */
async function preparaFoto(premi, allPro, anno) {
    foto = new Map();
    const voci = new Map();
    for (const a of premi) if (a.kind === 'player') for (const v of [a.winner, ...a.finalists.slice(0, 3)]) voci.set(v.name, v);
    for (const v of allPro) voci.set(v.name, v);
    const tutte = Promise.allSettled([...voci.values()].map(async v => {
        const url = await playerImageService.getPlayerImageUrl(v.name, v.nfl, v.pos, anno);
        if (!url) return;
        foto.set(v.name, url);
        await new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = url; });
    }));
    await Promise.race([tutte, new Promise(ok => setTimeout(ok, 4500))]);
}

/* ─── Le scene ───────────────────────────────────────────────────────
 * Ogni scena: l'HTML, quando cambia fase (`fasi`: [ms, classe]), quale fase e'
 * quella che svela (`svela`: un tocco prima ci salta, dopo passa oltre) e
 * quanto dura. */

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

/** I punti corrono da zero mentre la lama si ferma. */
function contaSu(el, ritardo, durata = 750) {
    const fine = parseFloat(el.dataset.conta), t0 = performance.now() + ritardo;
    el.textContent = '0.0';
    const passo = (ora) => {
        const q = Math.min(1, Math.max(0, (ora - t0) / durata));
        el.textContent = (fine * (1 - (1 - q) ** 3)).toFixed(1);
        if (q < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
}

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
            <div class="hc-eco" aria-hidden="true">${[0, 1, 2, 3].map(() => `<p>${`${esc(scritta)} `.repeat(giriEco(scritta))}</p>`).join('')}</div>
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
        festa: { colori: [colore(w.teamKey), '#ffffff', ORO], mvp },
    };
}

/** Quante volte ripetere il nome nell'eco: quanto basta a coprire lo schermo e la
 *  deriva. Ogni riga e' un livello del compositor: con otto ripetizioni fisse
 *  era larga tredicimila pixel, e la pagina finiva la memoria video. */
function giriEco(nome) {
    const corpo = Math.max(80, Math.min(208, innerHeight * 0.21));
    return Math.ceil(innerWidth * 1.3 / ((nome.length + 0.4) * 0.7 * corpo));
}

/** Il fondo colorato parte dalla sagoma della lama del vincitore, dov'e' in quel
 *  momento (obliqua su desktop, a fascia sul telefono), e copre lo schermo. */
function esplode(fondo, lama) {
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

/* ─── La regia ───────────────────────────────────────────────────────── */

let overlay = null;

/**
 * Va in onda. Si risolve alla chiusura (true), o subito con false se quell'anno
 * i vincitori non si possono ancora dire (`prova`, solo dal banco, li dice
 * lo stesso: sono quelli che uscirebbero oggi).
 */
export async function cerimonia(anno, { onMontata, onChiudi, prova, valida } = {}) {
    if (overlay) return false;
    // Rookie e Comeback guardano tutte le stagioni prima: se la rete ne perde una
    // uscirebbe il vincitore sbagliato. Meglio nessuna cerimonia.
    const stagioni = await Promise.all(SEASONS.filter(y => +y <= +anno).map(y => fetchFantasyData(y)));
    if (!stagioni.every(Boolean)) return false;
    const [bundle, dati] = await Promise.all([getHonorsBundle(anno), fetchFantasyData(anno)]);
    if (!(bundle?.revealed || (prova && bundle)) || overlay) return false;
    const trova = (id) => bundle.awards.find(a => a.id === id && a.winner);
    const diRuolo = RUOLI.map(trova).filter(Boolean), grandi = PREMI.map(trova).filter(Boolean);
    const squadre = { prima: diSquadra(bundle.allPro?.first), seconda: diSquadra(bundle.allPro?.second) };
    await preparaFoto([...diRuolo, ...grandi], [...squadre.prima, ...squadre.seconda].map(x => x.player), anno);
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
    const el = overlay = document.createElement('div');
    el.className = 'hc-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', `Topina Honors ${anno}, the ceremony`);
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
        <button type="button" class="hc-zona hc-zona--prima" data-hc="prima" aria-label="Previous award"></button>
        <button type="button" class="hc-zona hc-zona--dopo" data-hc="dopo" aria-label="Next award"></button>
        <div class="hc-palco" aria-live="polite"></div>`;
    document.body.appendChild(el);
    document.body.classList.add('hc-open');
    const primaFuoco = document.activeElement;
    onMontata?.();

    const palco = el.querySelector('.hc-palco'), fx = el.querySelector('.hc-fx');
    const tacche = [...el.querySelectorAll('.hc-tacche b')];
    let i = -1, t = 0, fatte = 0, pausa = false;

    const fase = (s) => {
        const cls = s.fasi[fatte++][1];
        palco.classList.add(cls);
        if (cls === s.svela) {
            el.classList.add('is-luce');
            if (!ridotto()) s.entra?.(palco);
            if (s.festa) {
                el.style.setProperty('--luce', s.festa.colori[0]);
                if (!ridotto()) esplode(el.querySelector('.hc-fondo'), palco.querySelector('.is-lui'));
                el.classList.add('is-botto');
            }
            if (s.festa && !ridotto()) {
                const liv = montaLivello(fx, 'live-fx');
                coriandoliAttorno(liv, palco.querySelector('.hc-foto'), s.festa.colori, { dura: s.festa.mvp ? 6000 : 2600, coriandoli: s.festa.mvp ? 110 : 46 });
                if (s.festa.mvp) razziDaiLati(liv, s.festa.colori, { dura: 7000, ogni: 620 });
            }
        }
    };
    const metti = (n) => {
        i = Math.max(0, Math.min(scene.length - 1, n));
        const s = scene[i];
        t = 0; fatte = 0;
        fx.innerHTML = '';
        el.classList.remove('is-luce', 'is-botto');
        el.classList.toggle('is-fine', !!s.ultima);
        el.classList.toggle('is-calma', !!s.calma);
        palco.className = 'hc-palco';
        palco.innerHTML = s.html;
        palco.scrollTop = 0;
        el.style.setProperty('--luce', ORO);        // il colore di chi vince solo col botto: prima lo direbbero i fari
        tacche.forEach((b, k) => { b.style.transform = `scaleX(${k < i ? 1 : 0})`; });
        // senza animazioni non c'e' attesa: si vede il risultato e si va avanti a mano
        if (ridotto()) while (fatte < s.fasi.length) fase(s);
        if (s.ultima) palco.querySelector('.hc-vai').focus({ preventScroll: true });
    };
    const avanti = () => {
        const s = scene[i];
        if (s.svela && !palco.classList.contains(s.svela)) {
            while (fatte < s.fasi.length) fase(s);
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
            overlay = null;
            primaFuoco?.focus?.({ preventScroll: true });
            ok(true);
        };
        const azioni = {
            prima: () => metti(i - 1), dopo: avanti, pausa: () => metteInPausa(!pausa),
            salta: () => metti(scene.length - 1), chiudi,
            honors: () => { chiudi(); location.hash = '#honors'; },
            daccapo: () => { metteInPausa(false); metti(0); },
        };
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
