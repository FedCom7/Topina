/**
 * Il recap di fine giornata delle due settimane che contano: semifinali e Super
 * Bowl. Prende il posto di Final Whistle (`week-result.js` decide quando) e usa
 * la stessa sala buia della cerimonia dei premi (`ui/regia-scene.js`).
 *
 * Semifinale: la sfida posto per posto, col confine fra le due meta' che si
 * sposta verso chi perde; chi vince si prende lo schermo e scopre l'avversaria,
 * per chi perde si spengono le luci e si saluta la stagione.
 * Super Bowl: la stessa sfida per tutti e quattro, poi l'incoronazione, l'MVP,
 * la strada, la teca dei trofei e in fondo il piazzamento di chi guarda.
 */

import { raccontoSemifinale, raccontoFinale, titoliDi, turnoPlayoff } from '../data/playoff-recap.js?v=13';
import { logoSB, marchioHTML, tecaHTML } from '../ui/teca.js?v=6';
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { SEASONS } from '../data.js?v=601';
import { registroLega, notizieDi, squadreRecord } from '../data/record-battuti.js?v=4';
import { notiziaHTML, targaHTML, idrataNotizie } from '../ui/breaking.js?v=4';
import { montaLivello, razziDaiLati, coriandoliAttorno } from '../ui/live-fx.js?v=38';
import { _sbRoman } from './team.js?v=971';
import { ORO, esc, ridotto, colore, squadra, logo, chip, cognome, preparaFoto, contaSu, ecoHTML, esplode, inOnda, vaInOnda } from '../ui/regia-scene.js?v=38';

const f1 = (n) => (+n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ORDINALI = ['', '1st', '2nd', '3rd', '4th'];
const PAROLE = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const plurale = (k) => /s$/.test(squadra(k)) || k === 'capi';
/** "Sommo wins", "Lasers win": i nomi delle squadre non sono tutti plurali. */
const verbo = (k, v) => (plurale(k) ? v : `${v}s`);

const inPiedi = () => matchMedia('(max-width: 900px) and (orientation: portrait)').matches;

let foto = new Map();
const imgHTML = (v, cls) => `<img class="${cls}${v?.pos === 'DEF' ? ' is-logo' : ''}" src="${esc(foto.get(v?.name) || 'images/fallback-player.svg')}" alt=""
    onerror="this.onerror=null;this.src='images/fallback-player.svg'">`;
/** Il nome a tutta larghezza: su una riga, o una parola per riga in piedi. */
const nomeHTML = (testo, cls = '') => {
    const p = testo.split(' ');
    return `<p class="pf-nome ${cls}" style="--n:${Math.max(5, testo.length)};--p:${Math.max(4, ...p.map(x => x.length))};--r:${p.length}">${p.map(x => `<span>${esc(x)}</span>`).join(' ')}</p>`;
};

/** Punti e nome di chi ha perso, in argento. */
const battuta = (punti, k) => `<span class="pf-secondo">${f1(punti)}</span> over <span class="pf-secondo">${esc(squadra(k))}</span>`;

/* ─── Le scene ───────────────────────────────────────────────────────── */

/** Solo parole, come l'apertura degli Honors: contorno d'oro, dentro nero. */
const apertura = (sopra, riga, grande, cls = '') => ({
    html: `<div class="hc-attesa pf-apre ${cls}">
        <p class="hc-attesa-sub">${esc(sopra)}</p>
        <p class="hc-attesa-sb">${esc(riga)}</p>
        <h1 class="hc-attesa-sera" aria-label="${esc(grande.join(' '))}">${`<span aria-hidden="true">${grande.map(esc).join('<br>')}</span>`.repeat(2)}</h1>
    </div>`,
    fasi: [], dura: 4200, calma: true,
});

/** L'apertura della finale: al posto del titolone il logo di quel Super Bowl. */
const aperturaFinale = (r, sb) => ({
    html: `<div class="hc-attesa pf-apre pf-apre-sb">
        <p class="hc-attesa-sub">${esc(`${squadra(r.sfida.a.chiave)} against ${squadra(r.sfida.b.chiave)}`)}</p>
        <p class="hc-attesa-sb">Super Bowl ${sb}</p>
        <div class="pf-logo-sb" aria-hidden="true">${logoSB(r.year, 'apre')}</div>
    </div>`,
    fasi: [], dura: 4800, calma: true,
});

/** L'apertura della semifinale: il Super Bowl che c'e' in palio, col suo logo. */
const aperturaSemi = (r, sb) => ({
    html: `<div class="hc-attesa pf-apre pf-apre-semi">
        <p class="hc-attesa-sub">One win away from</p>
        <div class="pf-logo-sb" role="img" aria-label="Super Bowl ${sb}">${logoSB(r.year, 'semi')}</div>
        <h1 class="hc-attesa-sera" aria-label="Semifinal">${'<span aria-hidden="true">Semifinal</span>'.repeat(2)}</h1>
    </div>`,
    fasi: [], dura: 4800, calma: true,
});

/** Nero o bianco, quello che si legge sopra a una tinta. */
function inchiostro(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#0b0a0d' : '#ffffff';
}

/** Il sottopancia di un titolare: i punti sulla targa obliqua, il nome, la sua
 *  partita vera. Chi vince il posto accende la targa, l'altro resta spento. */
function cartello(v, scarto) {
    const cog = v ? cognome(v) : 'Empty';
    const nome = v ? v.name.slice(0, v.name.indexOf(cog)).trim() : '';
    const dove = v ? [v.nfl, v.contro].filter(Boolean).join(' ') : '';
    return `<div class="pf-g-testo${scarto > 0 ? ' is-su' : scarto < 0 ? ' is-giu' : ''}" style="--n:${Math.max(7, cog.length)}">
        <div class="pf-targa"><b>${(v?.pts || 0).toFixed(1)}</b></div>
        <div class="pf-chi">
            <small>${nome ? `<strong>${esc(nome)}</strong>` : ''}${dove ? `<i>${esc(dove)}</i>` : ''}</small>
            <span>${esc(cog)}</span>
            <em>${esc(v ? v.riga || 'No stats' : 'No starter')}</em>
        </div>
    </div>`;
}

/**
 * La sfida: due meta' oblique (una sopra l'altra sul telefono), un posto alla
 * volta. Il confine segue il vantaggio. Prima dell'ultimo titolare ci si ferma:
 * da li' in poi il risultato e' deciso.
 */
function duello(d, { passo, dopo, coda, svelato = '', botto }) {
    const N = d.passi.length;
    const lato = (l, q) => `
        <div class="pf-lato pf-lato--${q}" style="--c:${colore(l.chiave)};--ink:${inchiostro(colore(l.chiave))}">
            <div class="pf-giocatori">${d.passi.map(p => {
                const v = p[q], altro = p[q === 'a' ? 'b' : 'a'], scarto = (v?.pts || 0) - (altro?.pts || 0);
                return `<div class="pf-g">${imgHTML(v, 'pf-g-foto')}${cartello(v, scarto)}</div>`;
            }).join('')}</div>
            <div class="pf-conto"><span class="pf-sq"><img src="${logo(l.chiave)}" alt="">${esc(l.nome)}</span><b class="pf-tot">0.0</b></div>
        </div>`;
    const mostra = (k) => (palco, salto) => {
        const box = palco.querySelector('.pf-duello'), p = d.passi[k];
        box.classList.remove('is-fiato');
        const prima = d.passi[k - 1] || { totA: 0, totB: 0 };
        for (const [q, da, a] of [['a', prima.totA, p.totA], ['b', prima.totB, p.totB]]) {
            const l = box.querySelector(`.pf-lato--${q}`);
            l.querySelectorAll('.pf-g').forEach((g, i) => { g.classList.toggle('is-ora', i === k); g.classList.toggle('is-via', i === k - 1); });
            const tot = l.querySelector('.pf-tot');
            const pt = l.querySelectorAll('.pf-g')[k].querySelector('.pf-targa b'), suoi = p[q]?.pts || 0;
            for (const [el, x, y] of [[tot, da, a], [pt, 0, suoi]]) {
                if (salto || ridotto()) { el._conta = null; el.textContent = y.toFixed(1); } else contaSu(el, 180, 520, x, y);
            }
        }
        const v = p.totA - p.totB;
        box.style.setProperty('--x', `${50 + Math.sign(v) * Math.min(inPiedi() ? 4 : innerHeight < 460 ? 6 : 9, Math.abs(v) * 0.3)}%`);
        box.classList.toggle('is-a', v > 0);
        box.classList.toggle('is-b', v < 0);
        const s = box.querySelector('.pf-posto');
        s.innerHTML = `<b>${p.posto}</b>`;
    };
    const inizio = 1300, fine = inizio + (N - 1) * passo + 1700, chiude = fine + dopo;
    return {
        html: `<div class="pf-duello" style="--a:${colore(d.a.chiave)};--b:${colore(d.b.chiave)}">
            <div class="pf-campo pf-campo--a">${marchioHTML(d.a.chiave)}</div><i class="pf-filo"></i><div class="pf-campo pf-campo--b">${marchioHTML(d.b.chiave)}</div>
            ${lato(d.a, 'a')}${lato(d.b, 'b')}
            <div class="pf-posto"></div>
            ${svelato}
        </div>`,
        fasi: [
            ...d.passi.slice(0, -1).map((_, k) => [inizio + k * passo, mostra(k)]),
            [inizio + (N - 1) * passo, (palco) => {
                palco.querySelector('.pf-duello').classList.add('is-fiato');
                palco.querySelector('.pf-posto').innerHTML = '<span>One starter left</span>';
            }],
            [fine, mostra(N - 1)], [chiude, botto ? 'is-svelato' : 'is-buio'],
        ],
        svela: botto ? 'is-svelato' : 'is-buio', dura: chiude + coda, botto,
    };
}

/** Coriandoli (e fuochi) nei colori di chi vince. */
function festa(fx, attorno, k, grande) {
    if (ridotto()) return;
    const c = [colore(k), '#ffffff', ORO, TEAM_PALETTE[k]?.secondary || '#ffffff'];
    const liv = montaLivello(fx, 'live-fx');
    coriandoliAttorno(liv, attorno, c, { dura: grande ? 9000 : 3600, coriandoli: grande ? 120 : 70 });
    razziDaiLati(liv, c, { dura: grande ? 9000 : 3600, ogni: grande ? 520 : 760 });
}

function semifinale(r, opz) {
    const d = r.sfida, sb = _sbRoman(r.year);
    const [alto, basso] = [Math.max(d.a.punti, d.b.punti), Math.min(d.a.punti, d.b.punti)];
    const svelato = r.vinta ? `<div class="pf-vince pf-oro">
            ${ecoHTML(squadra(r.io))}
            ${nomeHTML(squadra(r.io))}
            <p class="pf-verso">To the Super&nbsp;Bowl</p>
            <p class="pf-riga">${f1(alto)} to ${battuta(basso, d.b.chiave)}</p>
        </div>` : `<div class="pf-spento">
            <p class="pf-over">Season<br>over</p>
            <p class="pf-riga">${esc(squadra(d.b.chiave))} ${verbo(d.b.chiave, 'win')} by ${f1(d.scarto)}</p>
        </div>`;
    const sfida = duello(d, {
        passo: 1250, dopo: 1300, coda: r.vinta ? 5600 : 5200, svelato,
        botto: ({ el, palco, fx }) => {
            const box = palco.querySelector('.pf-duello');
            if (!r.vinta) { el.classList.add('is-spenta'); opz.pioggia?.(fx); return; }
            box.style.setProperty('--x', d.a.chiave === r.io ? '140%' : '-40%');       // la sua meta' si prende lo schermo
            el.style.setProperty('--luce', colore(r.io));
            el.classList.add('is-botto');
            festa(fx, palco.querySelector('.pf-nome'), r.io);
        },
    });
    return [aperturaSemi(r, sb), sfida,
        ...(r.vinta ? (r.poi ? [avversaria(r, sb)] : []) : [addio(r)]), fineSemi(r, sb, opz)];
}

/** Chi ha vinto scopre chi trova in finale: la sua lama c'e' gia', l'altra piomba. */
const avversaria = (r, sb) => ({
    html: `<div class="hc-ruoli pf-poi">
        <h2 class="hc-premio">Your Super Bowl ${sb} opponent</h2>
        <div class="hc-lame">${[[r.io, r.stagione], [r.poi, r.stagionePoi]].map(([k, s], i) => `
            <div class="hc-lama${i ? ' pf-poi-lei' : ''}" style="--c:${colore(k)}">
                <img class="hc-lama-foto is-logo" src="${logo(k)}" alt="">
                <div class="hc-lama-testo"><b style="--n:${Math.max(9, squadra(k).length)}">${esc(squadra(k))}</b>
                    <span class="hc-lama-pt">${s.record}, finished ${ORDINALI[s.posto]}</span>
                    <small>${f1(s.media)} points a game</small></div>
            </div>`).join('')}</div>
    </div>`,
    fasi: [[1500, 'is-svelato']], svela: 'is-svelato', dura: 6600,
    botto: ({ el }) => { el.style.setProperty('--luce', colore(r.poi)); },
});

/** Il saluto alla stagione di chi e' fuori: luci basse, il logo in grigio, i numeri. */
function addio(r) {
    const s = r.stagione;
    return {
        html: `<div class="pf-addio" style="--c:${colore(r.io)}">
            <p class="hc-attesa-sub">${esc(squadra(r.io))}</p>
            <h2 class="hc-premio">Try again next&nbsp;year</h2>
            <img class="pf-addio-logo" src="${logo(r.io)}" alt="">
            <div class="pf-addio-testo">
                <dl class="pf-numeri">
                    <div><dt>Record</dt><dd>${s.record}</dd></div>
                    <div><dt>Regular season</dt><dd>${ORDINALI[s.posto]}</dd></div>
                    <div><dt>Points a game</dt><dd>${f1(s.media)}</dd></div>
                </dl>
            </div>
        </div>`,
        fasi: [], dura: 7000, calma: true,
    };
}

function finale(r, opz) {
    const d = r.sfida, sb = _sbRoman(r.year), k = r.campione;
    const sfida = duello(d, { passo: 1650, dopo: 1500, coda: 1200 });
    const corona = {
        html: `<div class="pf-corona pf-oro" style="--c:${colore(k)}">
            ${ecoHTML(squadra(k))}
            <i class="pf-seme is-lui"></i>
            <div class="hc-vince pf-corona-in">
                ${nomeHTML(squadra(k))}
                <div class="pf-coppa hc-foto"><img src="Superbowl-logo/lombardi.webp" alt="The Lombardi Trophy"></div>
                <div class="hc-vince-testo">
                    <b class="hc-nome">Super Bowl ${sb} champions</b>
                    <span class="hc-stat">${f1(Math.max(d.a.punti, d.b.punti))} to ${battuta(Math.min(d.a.punti, d.b.punti), r.battuta)}</span>
                </div>
            </div>
        </div>`,
        fasi: [[1100, 'is-svelato']], svela: 'is-svelato', dura: 1100 + 10000,
        botto: ({ el, palco, fx }) => {
            el.style.setProperty('--luce', colore(k));
            if (!ridotto()) esplode(el.querySelector('.hc-fondo'), palco.querySelector('.is-lui'));
            el.classList.add('is-botto');
            festa(fx, palco.querySelector('.pf-corona'), k, true);
        },
    };
    return [aperturaFinale(r, sb), sfida, corona,
        ...(r.mvp ? [mvpFinale(r)] : []), strada(r, sb), ...(opz.titoli ? [teca(r, opz.titoli)] : []),
        // chi giocava per il 3° posto rivede anche la sua partita, piu' svelta
        ...(r.posto > 2 && r.terzoPosto ? [
            { ...apertura('Before the final', `${squadra(r.terzoPosto.a.chiave)} against ${squadra(r.terzoPosto.b.chiave)}`, ['Third', 'place'], 'pf-terzo'), dura: 3600 },
            duello(r.terzoPosto, { passo: 1150, dopo: 1300, coda: 1000 })] : []),
        ...(r.posto && r.posto > 1 ? [piazzamento(r, opz)] : []), fineFinale(r, sb, opz)];
}

function mvpFinale(r) {
    const v = r.mvp, scritta = cognome(v);
    return {
        html: `<div class="hc-premio-scena pf-mvp pf-oro${v.chiave === r.battuta ? ' is-del-secondo' : ''}" style="--c:${colore(v.chiave)}">
            ${ecoHTML(scritta)}
            <h2 class="hc-premio">Super Bowl MVP</h2><p class="hc-desc"></p>
            <i class="pf-seme is-lui"></i>
            <div class="hc-vince">
                <p class="hc-insegna" style="--n:${Math.max(4, scritta.length)}" aria-hidden="true">${esc(scritta)}</p>
                ${imgHTML(v, 'hc-foto')}
                <div class="hc-vince-testo"><b class="hc-nome">${esc(v.name)}</b>
                    <span class="hc-stat">${f1(v.pts)} points, the most by any starter in the game</span>${chip(v.chiave)}</div>
            </div>
        </div>`,
        fasi: [[1300, 'is-svelato']], svela: 'is-svelato', dura: 6800,
        botto: ({ el, palco }) => {
            el.style.setProperty('--luce', colore(v.chiave));
            if (!ridotto()) esplode(el.querySelector('.hc-fondo'), palco.querySelector('.is-lui'));
            el.classList.add('is-botto');
        },
    };
}

/** La strada fino al titolo: una colonna per giornata, piena se vinta. I playoff
 *  sono in oro, tranne coi Lasers, che le vittorie le hanno gia' gialle. */
function strada(r, sb) {
    const s = r.stagione, G = s.giornate, max = Math.max(...G.map(g => g.punti), 1), passo = 130;
    const nome = squadra(r.campione);
    return {
        html: `<div class="pf-strada pf-oro${r.campione === 'lasers' ? ' is-gialla' : ''}" style="--c:${colore(r.campione)}">
            <h2 class="hc-premio">The road to ${sb}</h2>
            <p class="hc-desc">${esc(nome)} went ${s.record}, finished ${ORDINALI[s.posto]} and then won the two that count.</p>
            <ol class="pf-giornate" style="--g:${G.length}">${G.map((g, i) => `
                <li class="${g.vinta ? 'is-vinta' : ''}${g.turno ? ' is-po' : ''}" style="--i:${i};--h:${(g.punti / max).toFixed(3)}"
                    aria-label="${g.turno === 'semi' ? 'Semifinal' : g.turno ? 'Super Bowl' : `Week ${g.week}`}: ${g.vinta ? 'won' : 'lost'}, ${f1(g.punti)} points against ${esc(squadra(g.contro))}">
                    <span>${Math.round(g.punti)}</span><i></i><b>${g.turno === 'semi' ? 'SF' : g.turno ? 'SB' : g.week}</b></li>`).join('')}</ol>
            <p class="pf-chiave"><i class="is-vinta"></i>Won <i></i>Lost <i class="is-po"></i>Playoffs</p>
            <dl class="pf-numeri">
                <div><dt>Points a game</dt><dd>${f1(s.media)}</dd></div>
                ${s.migliore ? `<div><dt>Best starter</dt><dd>${esc(s.migliore.name)}</dd></div>` : ''}
            </dl>
        </div>`,
        fasi: [], dura: G.length * passo + 5200,
    };
}

/** La teca dei trofei: una coppa per titolo, sul piedistallo il logo di quel Super Bowl;
 *  quella nuova si posa al suo posto. */
function teca(r, titoli) {
    const anni = [...titoli, r.year], n = anni.length;
    return {
        html: `<div class="pf-bacheca pf-oro" style="--n:${n};--c:${colore(r.campione)}">
            ${tecaHTML({ chiave: r.campione, nome: squadra(r.campione), anni, nuova: true })}
            <div class="pf-bacheca-testo">
                <h2 class="hc-premio">Their ${PAROLE[n] || `${n}th`} trophy</h2>
                <p class="hc-desc">${n === 1 ? 'The first one in the case.' : `It goes next to ${titoli.join(', ').replace(/, (\d+)$/, ' and $1')}.`}</p>
            </div>
        </div>`,
        fasi: [], dura: 8200,
    };
}

/** Il posto finale di chi guarda e non ha vinto il titolo. */
function piazzamento(r, opz) {
    const secondo = r.posto === 2, d = secondo ? r.sfida : r.terzoPosto;
    const altra = d && (d.a.chiave === r.io ? d.b.chiave : d.a.chiave);
    const frase = secondo ? `${f1(d.scarto)} points away from the title.`
        : !d ? 'That is where the season ends.'
            : r.posto === 3 ? `Beat ${squadra(altra)} by ${f1(d.scarto)} to end on a win.` : `Lost the third-place game to ${squadra(altra)} by ${f1(d.scarto)}.`;
    return {
        html: `<div class="hc-attesa pf-posto-mio${secondo ? ' pf-argento' : r.posto === 3 ? ' pf-terzo-posto' : ''}" style="--c:${colore(r.io)}">
            ${secondo ? ecoHTML(squadra(r.io)) : ''}
            <p class="hc-attesa-sub">${secondo ? 'So close' : 'Final place'}</p>
            <p class="hc-attesa-sb">${esc(squadra(r.io))}</p>
            <h1 class="hc-attesa-sera" aria-label="${ORDINALI[r.posto]} place">${`<span aria-hidden="true">${ORDINALI[r.posto]}</span>`.repeat(2)}</h1>
            <p class="pf-riga">${esc(frase)}</p>
        </div>`,
        fasi: [[600, secondo ? 'is-svelato' : 'is-nota']], svela: 'is-svelato', dura: 5600, calma: true,
        botto: ({ el, fx }) => { el.style.setProperty('--luce', '#c9ced6'); opz.pioggia?.(fx); },
    };
}

/* ─── La chiusura ────────────────────────────────────────────────────── */

/** Il tabellino della sfida, posto per posto. */
function tabellino(d) {
    const testa = (l, vince) => `<span class="pf-tab-sq${vince ? ' is-su' : ''}" style="--c:${colore(l.chiave)}"><img src="${logo(l.chiave)}" alt="">${esc(l.nome)}<b>${f1(l.punti)}</b></span>`;
    const nome = (v) => (v ? esc(v.name) : 'Empty');
    return `<div class="pf-tab" style="--a:${colore(d.a.chiave)};--b:${colore(d.b.chiave)}">
        <div class="pf-tab-testa">${testa(d.a, d.vinceA)}${testa(d.b, !d.vinceA)}</div>
        <ol>${d.coppie.map(({ posto, a, b }) => {
            const x = a?.pts || 0, y = b?.pts || 0;
            return `<li><span>${nome(a)}</span><b class="${x > y ? 'is-su' : ''}">${f1(x)}</b><i>${posto}</i><b class="${y > x ? 'is-su' : ''}">${f1(y)}</b><span>${nome(b)}</span></li>`;
        }).join('')}</ol>
    </div>`;
}

const chiusura = (titolo, sotto, corpo, r, opz, di) => ({
    html: `<div class="hc-albo pf-fine">
        <h2 class="hc-albo-tit">${esc(titolo)}</h2>
        ${sotto ? `<p class="hc-desc">${esc(sotto)}</p>` : ''}
        <div class="pf-record" hidden></div>
        ${corpo}
        <div class="hc-fine">
            <button type="button" class="hc-vai" data-hc="chiudi">${esc(opz.pulsante || 'Go to the site')}</button>
            <button type="button" class="hc-link" data-hc="daccapo">Watch again</button>
        </div>
    </div>`,
    fasi: [], dura: Infinity, ultima: true,
    montata: (palco) => record(palco.querySelector('.pf-record'), r, di),
});

const fineSemi = (r, sb, opz) => chiusura(
    r.vinta ? `See you in Super Bowl ${sb}` : r.poi ? 'One game left: third place' : 'Season over',
    r.poi ? `Next week against ${squadra(r.poi)}.` : '', tabellino(r.sfida), r, opz, r.io);

function fineFinale(r, sb, opz) {
    const mia = r.posto > 2 && r.terzoPosto;
    return chiusura(`${squadra(r.campione)} ${plurale(r.campione) ? 'are' : 'is'} the ${r.year} champion${plurale(r.campione) ? 's' : ''}`, '',
        `<ol class="pf-classifica">${r.classifica.map((k, i) => `<li class="${k === r.io ? 'is-mia' : ''}" style="--c:${colore(k)}"><b>${ORDINALI[i + 1]}</b><img src="${logo(k)}" alt=""><span>${esc(squadra(k))}</span></li>`).join('')}</ol>
        ${mia ? `<h3 class="pf-tab-tit">Your third-place game</h3>${tabellino(r.terzoPosto)}<h3 class="pf-tab-tit">Super Bowl ${sb}</h3>` : ''}${tabellino(r.sfida)}`, r, opz, null);
}

/** I record della lega caduti in giornata: tutti dopo la finale, in semifinale
 *  solo quelli di chi guarda. Se l'archivio non arriva la riga non c'e'. */
async function record(posto, r, di) {
    try {
        const reg = await registroLega({ leggero: true });
        const N = notizieDi(reg, { season: r.year, week: r.week }).filter(n => !di || squadreRecord(n).includes(di)).slice(0, 3);
        if (!N.length || !posto.isConnected) return;
        posto.innerHTML = `${targaHTML()}<div class="bk-list">${N.map(n => notiziaHTML(n)).join('')}</div>`;
        posto.hidden = false;
        idrataNotizie(posto);
    } catch (e) {
        console.warn('[playoff-recap] record della lega:', e?.message || e);
    }
}

/* ─── L'avvio ────────────────────────────────────────────────────────── */

/** Le finali vinte prima. Se manca anche una sola stagione niente teca: il
 *  conto uscirebbe sbagliato. */
async function titoli(anno, k) {
    const prima = SEASONS.filter(y => +y < +anno);
    // le stagioni chiuse sono anche nel repo: arrivano prima che da Firebase
    const dati = await Promise.race([
        Promise.all(prima.map(y => fetch(`data/fantasy/fantasy_data_${y}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null))),
        new Promise(ok => setTimeout(ok, 6000, null))]);
    return dati?.every(Boolean) ? titoliDi(new Map(prima.map((y, i) => [y, dati[i]])), k) : null;
}

/**
 * Manda in onda il recap di una giornata di playoff vista da `k`. Si risolve true
 * alla chiusura, false se non c'e' niente di speciale da raccontare (giornata
 * qualunque, o risultati che mancano): allora tocca alla schermata di sempre.
 */
export async function recapPlayoff(data, year, week, k, { onMontata, onChiudi, pioggia, pulsante, attesa } = {}) {
    const turno = turnoPlayoff(year, week);
    if (!turno || inOnda()) return false;
    const r = turno === 'semi' ? raccontoSemifinale(data, year, k) : raccontoFinale(data, year, k);
    if (!r?.sfida.passi.length) return false;
    const [f, vinti] = await Promise.all([
        preparaFoto([...[r.sfida, r.posto > 2 && r.terzoPosto].filter(Boolean).flatMap(d => d.passi).flatMap(p => [p.a, p.b]), r.mvp].filter(Boolean), year),
        turno === 'finale' ? titoli(year, r.campione) : null,
    ]);
    foto = f;
    await attesa;          // il video dello stadio: intanto qui si e' preparato tutto
    const opz = { pioggia, pulsante, titoli: vinti };
    return vaInOnda(turno === 'semi' ? semifinale(r, opz) : finale(r, opz), {
        titolo: turno === 'semi' ? `${year} semifinal recap` : `Super Bowl ${_sbRoman(year)} recap`, classe: 'pf-overlay', onMontata, onChiudi,
    });
}
