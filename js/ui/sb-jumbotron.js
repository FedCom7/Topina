/**
 * Super Bowl · Jumbotron — l'hero "Topina League" diventa il maxischermo
 * LCD dello stadio per tutta la giornata del Super Bowl.
 *
 * Sopra il tabellone della finale (punteggio, chi deve ancora giocare,
 * probabilità di vittoria — o FINAL), sotto un pannello che gira come sui
 * maxischermi veri: i titolari delle due squadre fianco a fianco, poi i
 * migliori in campo con la loro riga di statistiche; in fondo la striscia
 * che scorre con la riga di ogni titolare.
 *
 * I dati sono quelli che la home ha già (`D.live`, la giornata ESPN): il
 * modulo non scarica niente al montaggio. Finché la finale è in corso si
 * rilegge la giornata ogni minuto (solo a scheda visibile e con la card a
 * schermo), e si riscrivono i numeri: la striscia che scorre si tocca solo
 * se il suo testo è cambiato, o ripartirebbe da capo a ogni giro.
 *
 * La griglia dei pixel, il riflesso sul vetro e la cornice sono CSS
 * (`.sbj-*` in main.css). Niente immagini dei giocatori: un maxischermo
 * mostra numeri e loghi, e le foto a quella scala sarebbero francobolli.
 */
import { matchupWinProb } from '../data/win-prob.js?v=1';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const P = (v) => parseFloat(v) || 0;
const f1 = (n) => (+n).toFixed(1);
const ROMANI = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const roman = (n) => ROMANI.reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');

const POLL_MS = 60000;
const STRETTO = window.matchMedia('(max-width: 760px)');
const GIRO_MS = 9000;

/** La riga di statistiche di un titolare, come la scrive un maxischermo. */
function rigaStats(p) {
    const s = p.stats || {};
    const n = (k) => P(s[k]);
    const pezzi = [];
    const pos = p.pos;
    if (pos === 'QB') {
        if (n('pass_att')) pezzi.push(`${n('pass_comp')}/${n('pass_att')}`);
        if (n('pass_yds')) pezzi.push(`${n('pass_yds')} YDS`);
        if (n('pass_td')) pezzi.push(`${n('pass_td')} TD`);
        if (n('pass_int')) pezzi.push(`${n('pass_int')} INT`);
        if (n('rush_yds')) pezzi.push(`${n('rush_yds')} RUSH`);
        if (n('rush_td')) pezzi.push(`${n('rush_td')} RUSH TD`);
    } else if (pos === 'K') {
        if (n('fg_att') || n('fg_made')) pezzi.push(`FG ${n('fg_made')}/${n('fg_att') || n('fg_made')}`);
        if (n('pat_made')) pezzi.push(`XP ${n('pat_made')}`);
    } else if (pos === 'DEF' || pos === 'D/ST') {
        if (n('sack')) pezzi.push(`${n('sack')} SACK`);
        if (n('def_int')) pezzi.push(`${n('def_int')} INT`);
        if (n('fum_rec')) pezzi.push(`${n('fum_rec')} FR`);
        if (n('def_td')) pezzi.push(`${n('def_td')} TD`);
        if (s.pts_allowed != null && p.started) pezzi.push(`${n('pts_allowed')} PA`);
    } else {
        if (n('rush_att')) pezzi.push(`${n('rush_att')}-${n('rush_yds')} RUSH`);
        else if (n('rush_yds')) pezzi.push(`${n('rush_yds')} RUSH`);
        if (n('rec')) pezzi.push(`${n('rec')}-${n('rec_yds')} REC`);
        const td = n('rush_td') + n('rec_td');
        if (td) pezzi.push(`${td} TD`);
    }
    if (pezzi.length) return pezzi.join(' · ');
    if (!p.started) return p.kickoff ? `KICKOFF ${orario(p.kickoff)}` : 'YET TO PLAY';
    return 'NO STATS';
}

const orario = (iso) => {
    const d = new Date(iso);
    if (!Number.isFinite(+d)) return '';
    return d.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Rome' }).toUpperCase();
};

// l'ordine del foglio partita: ESPN e l'archivio li danno in ordine di slot
const ORDINE = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DEF'];
const posto = (p) => {
    const s = ['W/R', 'RB/WR', 'FLEX', 'OP'].includes(p.slot) ? 'FLEX' : p.pos;
    const i = ORDINE.indexOf(s);
    return i < 0 ? 4 : i;
};

/** I titolari di un lato, nella forma del maxischermo. */
function titolari(team) {
    return (team?.starters || []).map(p => {
        const pos = String(p.position_in_team || p.position || '').toUpperCase();
        // l'archivio di Firebase (banco di prova) non ha lo stato della
        // partita: lì sono tutte giocate
        const archivio = p.started === undefined;
        const state = p.game_state || '';
        const done = archivio || state === 'post' || (p.started && state === '');
        return {
            name: p.name || '', pos: pos === 'D/ST' ? 'DEF' : pos,
            slot: String(p.position || '').toUpperCase(),
            nfl: p.nfl_team || '', pts: P(p.fantasy_points),
            proj: p.projected_points != null ? P(p.projected_points) : null,
            started: archivio || !!p.started, kickoff: p.kickoff || '',
            stato: done ? 'done' : state === 'in' ? 'in' : 'pre',
            stats: p.stats || {},
        };
    }).sort((x, y) => posto(x) - posto(y));
}

const cognome = (nome, pos) => {
    const n = String(nome || '').trim();
    if (pos === 'DEF') return n.split(/\s+/).at(-1);   // "Denver Broncos" → Broncos
    if (!n.includes(' ')) return n;
    const parti = n.split(/\s+/);
    const fine = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(parti.at(-1)) ? parti.slice(-2).join(' ') : parti.at(-1);
    return `${parti[0][0]}. ${fine}`;
};

/** Il modello della finale: due lati, stato, probabilità. */
function modello(m, sbA, keyOf, calib) {
    const flip = keyOf(m.team1.name) !== sbA;
    const t1 = flip ? m.team2 : m.team1, t2 = flip ? m.team1 : m.team2;
    const A = titolari(t1), B = titolari(t2);
    const tutti = [...A, ...B];
    const chiusa = m.winner && m.winner !== 'UNDECIDED';
    const finita = chiusa || (tutti.length && tutti.every(p => p.stato === 'done'));
    const iniziata = tutti.some(p => p.started);
    let prob = null;
    if (!finita && iniziata && calib) {
        const wp = matchupWinProb(t1, t2, calib);
        if (wp.ready && !wp.settled) prob = wp.p1;
    }
    return {
        A, B, sa: P(t1.score), sb: P(t2.score),
        pa: P(t1.projected_score), pb: P(t2.projected_score),
        stato: finita ? 'final' : iniziata ? 'live' : 'pre', prob,
    };
}

function latoHTML(T, k, score, proj, M, lato, vince) {
    const t = T[k];
    const fatti = (lato === 'a' ? M.A : M.B);
    const giocati = fatti.filter(p => p.stato === 'done').length;
    const inCampo = fatti.filter(p => p.stato === 'in').length;
    const valore = M.stato === 'pre' ? proj : score;
    return `
    <div class="sbj-team sbj-team--${lato}${vince ? ' is-lead' : ''}" style="--tc:${t.bright || t.color}">
        <img class="sbj-logo" src="${t.logo}" alt="" style="--s:${t.scale || 1}">
        <div class="sbj-team-txt">
            <span class="sbj-name">${esc(t.name)}</span>
            <span class="sbj-sub">${giocati}/${fatti.length} PLAYED${inCampo ? ` · <b>${inCampo} ON FIELD</b>` : ''}</span>
        </div>
        <div class="sbj-pts">
            <span class="sbj-num" data-sbj-num="${lato}">${f1(valore)}</span>
            <span class="sbj-proj${M.stato === 'final' && vince ? ' is-champ' : ''}">${M.stato === 'pre' ? 'PROJECTED' : M.stato === 'live' ? `PROJ ${f1(proj)}` : vince ? 'CHAMPIONS' : '&nbsp;'}</span>
        </div>
    </div>`;
}

function centroHTML(M) {
    if (M.stato === 'final') return `<div class="sbj-mid"><span class="sbj-mid-big">FINAL</span></div>`;
    if (M.prob == null) return `<div class="sbj-mid"><span class="sbj-mid-big">${M.stato === 'pre' ? 'VS' : 'LIVE'}</span></div>`;
    const p = Math.round(M.prob * 100);
    return `
    <div class="sbj-mid" title="Win probability, from what each starter still has to play">
        <span class="sbj-mid-lab">WIN PROB</span>
        <span class="sbj-wp"><i style="width:${p}%"></i></span>
        <span class="sbj-mid-pct"><b>${p}%</b><b>${100 - p}%</b></span>
    </div>`;
}

function rigaTitolare(p) {
    return `
    <li class="sbj-row is-${p.stato}">
        <span class="sbj-pos">${esc(p.slot === 'FLEX' || p.slot === 'W/R' || p.slot === 'RB/WR' ? 'FLX' : p.pos)}</span>
        <span class="sbj-pn">${esc(cognome(p.name, p.pos))}<small>${esc(rigaStats(p))}</small></span>
        <span class="sbj-pp">${p.started ? f1(p.pts) : p.proj != null ? `<em>${f1(p.proj)}</em>` : '–'}</span>
    </li>`;
}

/** Le schermate del pannello che gira. */
function schermate(M, T, a, b) {
    const out = [];
    const col = (k, L) => `<div class="sbj-col" style="--tc:${T[k].bright || T[k].color}"><h4>${esc(T[k].name)} · starters</h4><ul>${L.map(rigaTitolare).join('')}</ul></div>`;
    // sul telefono le due rose non stanno affiancate: una schermata ciascuna
    if (STRETTO.matches) {
        out.push(`<div class="sbj-slide sbj-slide--roster">${col(a, M.A)}</div>`, `<div class="sbj-slide sbj-slide--roster">${col(b, M.B)}</div>`);
    } else {
        out.push(`<div class="sbj-slide sbj-slide--roster">${col(a, M.A)}${col(b, M.B)}</div>`);
    }
    const migliori = [...M.A.map(p => ({ ...p, k: a })), ...M.B.map(p => ({ ...p, k: b }))]
        .filter(p => p.started && p.pts > 0).sort((x, y) => y.pts - x.pts).slice(0, 3);
    if (migliori.length) {
        out.push(`
        <div class="sbj-slide sbj-slide--leaders">
            <h4 class="sbj-slide-tit">Player of the game · leaders</h4>
            <ol>${migliori.map((p, i) => `
                <li style="--tc:${T[p.k].bright || T[p.k].color}">
                    <span class="sbj-rank">${i + 1}</span>
                    <img src="${T[p.k].logo}" alt="">
                    <span class="sbj-ln"><b>${esc(p.name)}</b><small>${esc(p.pos)} · ${esc(p.nfl)} · ${esc(rigaStats(p))}</small></span>
                    <span class="sbj-lp">${f1(p.pts)}<small>PTS</small></span>
                </li>`).join('')}</ol>
        </div>`);
    }
    // i due lati ruolo per ruolo: dove si sta vincendo la finale
    const ruoli = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
    const somma = (L, r) => L.filter(p => p.pos === r).reduce((s, p) => s + (p.started ? p.pts : 0), 0);
    if (M.stato !== 'pre') {
        out.push(`
        <div class="sbj-slide sbj-slide--split">
            <h4 class="sbj-slide-tit">Points by position</h4>
            <div class="sbj-split">${ruoli.map(r => {
                const x = somma(M.A, r), y = somma(M.B, r), tot = Math.max(1, x + y);
                return `<div class="sbj-sp"><b>${f1(x)}</b><span class="sbj-sp-bar"><i style="width:${(x / tot) * 100}%;background:${T[a].bright || T[a].color}"></i><i style="width:${(y / tot) * 100}%;background:${T[b].bright || T[b].color}"></i></span><b>${f1(y)}</b><em>${r}</em></div>`;
            }).join('')}</div>
        </div>`);
    }
    return out;
}

function striscia(M, T, a, b) {
    const pezzo = (p, k) => `<span><img src="${T[k].logo}" alt="">${esc(cognome(p.name, p.pos))} <i>${esc(rigaStats(p))}</i> <b>${p.started ? f1(p.pts) : '–'}</b></span>`;
    return [...M.A.map(p => pezzo(p, a)), ...M.B.map(p => pezzo(p, b))].join('');
}

/**
 * Trasforma l'hero nel maxischermo.
 * @param {HTMLElement} hero   la card `.mc-hero`
 * @param {object} o
 *   o.match   la sfida ESPN della finale (team1/team2 con i titolari)
 *   o.a, o.b  le chiavi delle finaliste (a = sinistra, come sulla card)
 *   o.year    la stagione (per il numero del Super Bowl)
 *   o.T, o.keyOf, o.calib   dalla home
 *   o.ricarica  async () => nuova sfida, per il giro ogni minuto (facoltativo)
 */
export function montaJumbotron(hero, o) {
    if (!hero || hero.querySelector('.sbj')) return;
    const { T, keyOf, a, b } = o;
    let match = o.match;
    const sb = roman(Math.max(1, +o.year - 2018));
    hero.classList.add('sbj-host');
    const box = document.createElement('div');
    box.className = 'sbj';
    box.innerHTML = `
        <div class="sbj-frame">
            <div class="sbj-screen">
                <div class="sbj-top">
                    <span class="sbj-tag"><i></i><b class="sbj-tag-txt">LIVE</b></span>
                    <span class="sbj-title">TOPINA LEAGUE · SUPER BOWL ${sb}</span>
                    <span class="sbj-clock"></span>
                </div>
                <div class="sbj-score"></div>
                <div class="sbj-board"></div>
                <div class="sbj-crawl"><div class="sbj-crawl-in"></div></div>
                <div class="sbj-pixels" aria-hidden="true"></div>
                <div class="sbj-glare" aria-hidden="true"></div>
            </div>
        </div>`;
    hero.appendChild(box);
    const $ = (s) => box.querySelector(s);

    let slide = 0, nSlides = 0, crawlTxt = '';
    const disegna = () => {
        const M = modello(match, a, keyOf, o.calib);
        box.dataset.stato = M.stato;
        $('.sbj-tag-txt').textContent = M.stato === 'final' ? 'FINAL' : M.stato === 'live' ? 'LIVE' : 'TONIGHT';
        $('.sbj-score').innerHTML =
            latoHTML(T, a, M.sa, M.pa, M, 'a', M.stato !== 'pre' && M.sa > M.sb) +
            centroHTML(M) +
            latoHTML(T, b, M.sb, M.pb, M, 'b', M.stato !== 'pre' && M.sb > M.sa);
        const S = schermate(M, T, a, b);
        nSlides = S.length;
        slide %= nSlides;
        $('.sbj-board').innerHTML = S.map((h, i) => h.replace('class="sbj-slide', `class="sbj-slide${i === slide ? ' is-on' : ''}`)).join('');
        const txt = striscia(M, T, a, b);
        if (txt !== crawlTxt) {
            crawlTxt = txt;
            // due copie in fila: a metà strada la seconda è dove partiva la prima
            $('.sbj-crawl-in').innerHTML = txt + txt;
        }
        return M;
    };
    let M = disegna();
    STRETTO.addEventListener?.('change', () => { if (box.isConnected) M = disegna(); });

    const ora = () => { $('.sbj-clock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
    ora();

    const visibile = () => document.visibilityState === 'visible' && box.isConnected;
    const giro = setInterval(() => {
        if (!box.isConnected) return clearInterval(giro);
        ora();
        if (!visibile() || nSlides < 2) return;
        const els = box.querySelectorAll('.sbj-slide');
        els[slide]?.classList.remove('is-on');
        slide = (slide + 1) % nSlides;
        els[slide]?.classList.add('is-on');
    }, GIRO_MS);

    if (o.ricarica && M.stato !== 'final') {
        const poll = setInterval(async () => {
            if (!box.isConnected) return clearInterval(poll);
            if (!visibile()) return;
            try {
                const nuovo = await o.ricarica();
                if (nuovo) { match = nuovo; M = disegna(); }
                if (M.stato === 'final') clearInterval(poll);
            } catch { /* resta l'ultimo dato: il prossimo giro riprova */ }
        }, POLL_MS);
    }
}
