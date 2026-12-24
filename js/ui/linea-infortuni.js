/**
 * Pagina squadra NFL, linguetta Injuries: la stagione di ogni infortunato, settimana per
 * settimana. Sopra i giorni di allenamento (un punto al giorno), sotto la partita: un
 * cerchio che si riempie con gli snap giocati, una croce se e' mancato, una fascia per le
 * settimane in lista di riserva. Dati: data/nfl/availability (build-nfl-availability.mjs).
 * CSS `.ln-*`.
 */
import { testa, nick } from './hub-nfl.js?v=3';
import { esc } from '../data/player-search-core.js?v=634';
import { getDisponibilita } from '../data/nfl-team-extras.js?v=1009';
import { apriScheda } from './scheda-rosa.js?v=2';
import { ttAttr, bindTooltipRicco } from './tooltip-ricco.js?v=3';

const norm = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
const FISICO = new Set(['IR', 'PUP', 'NFI']);
const LISTA = { IR: 'Injured reserve', PUP: 'PUP list', NFI: 'Non-football injury list', SUSP: 'Suspended', RES: 'Reserve list' };
const GIORNO = { DNP: 'Did not practice', LP: 'Limited', FP: 'Full practice' };
const STATO = { OUT: 'Out', DOUBTFUL: 'Doubtful', QUESTIONABLE: 'Questionable' };
const NOMI = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const male = (i) => (i || '').split('/').map(x => x.trim()).filter(x => x && !/not injury related/i.test(x)).join(', ');

function prepara(d) {
    const W = Object.keys(d.games).map(Number).sort((a, b) => a - b), finita = W.every(w => d.games[w].r);
    // Il risultato arriva prima degli snap: finche' mancano a tutti, di quella partita non si sa chi c'era.
    const nota = (w) => !!d.games[w]?.r && d.players.some(p => p.w[w]?.s);
    // la settimana in corso: la prima da giocare che ha gia' un referto
    const ora = W.find(w => !d.games[w].r && d.players.some(p => p.w[w]?.d || p.w[w]?.g || p.w[w]?.t)) || null;
    const ultima = Math.max(0, ...W.filter(w => d.players.some(p => p.w[w])));
    const S = Array.from({ length: finita ? Math.max(...W) : ora || ultima }, (_, i) => i + 1);
    const stati = ora && d.players.some(p => STATO[p.w[ora]?.g]);
    const P = d.players.map(p => {
        const c = S.map(w => {
            const v = p.w[w] || {}; let r = v.r;
            // "Reserve" generico nella settimana prima di una lista precisa: e' il giorno in cui ci e' entrato
            if (r === 'RES') r = [p.w[w + 1]?.r, p.w[w + 2]?.r, p.w[w - 1]?.r].find(x => FISICO.has(x)) || 'RES';
            const cosa = male(v.i), g = STATO[v.g] ? v.g : '', riserva = !!LISTA[r];
            // allenato a pieno e senza designazione, ma inattivo: scelta tecnica, non infortunio
            const pieno = (v.d || []).filter(Boolean).at(-1) === 'FP' || v.t === 'FP';
            const perso = nota(w) && !v.s && r !== 'PS' && r !== 'SUSP' && (FISICO.has(r) || !!g || (!!cosa && r === 'INA' && !pieno) || (r === 'RES' && !!cosa));
            return { w, ...v, r, cosa, g, riserva, perso, nota: nota(w), partita: d.games[w] };
        });
        // la settimana di riposo in mezzo a una lista fa parte della lista
        c.forEach((x, i) => { if (!x.partita && !x.riserva && c[i - 1]?.riserva && c[i + 1]?.r === c[i - 1].r) { x.r = c[i - 1].r; x.riserva = true; } });
        const adesso = c[(ora || ultima) - 1] || {};
        return { ...p, c, persi: c.filter(x => x.perso).length, adesso, k: ora && adesso.riserva ? 'lista' : ora && (adesso.g || (!stati && adesso.cosa && /DNP|LP/.test((adesso.d || []).filter(Boolean).at(-1) || adesso.t || ''))) ? 'ora' : 'prima' };
    });
    return { S, P, ora, games: d.games };
}

const giorni = (x) => (x.d || (x.t ? [x.t] : []));
function racconto(p, x, year) {
    const g = x.partita, righe = [];
    (x.d || []).forEach((v, i) => v && righe.push([NOMI[g?.dl?.[i]] || g?.dl?.[i] || `Day ${i + 1}`, GIORNO[v], v === 'DNP' ? 'bad' : v === 'FP' ? 'good' : '']));
    if (!x.d && x.t) righe.push(['Last practice', GIORNO[x.t], x.t === 'DNP' ? 'bad' : x.t === 'FP' ? 'good' : '']);
    if (x.g) righe.push(['Listed as', STATO[x.g]]);
    if (g) righe.push(['Game', x.s ? `Played ${x.s}% of the snaps` : x.perso ? 'Missed' : x.nota ? (x.r === 'INA' ? 'Inactive' : 'Did not play') : g.r ? 'Snaps not out yet' : 'To be played', x.perso ? 'bad' : '']);
    return ttAttr({ occhiello: `Week ${x.w}${g ? ` ${g.h ? 'vs' : 'at'} ${nick(g.o) || g.o}${g.r ? `, ${g.r}` : ''}` : ', bye'}`, titolo: p.n, righe, piede: [x.cosa, x.riserva && LISTA[x.r]].filter(Boolean).join(', ') });
}

function riga(p, D, ctx) {
    const pezzi = [];
    for (const x of p.c) {
        const col = `grid-column:${x.w + 1}`, tt = Object.keys(p.w[x.w] || {}).length || x.riserva ? racconto(p, x, ctx.year) : '';
        const g = giorni(x).filter(Boolean).length ? `<span class="ln-giorni">${giorni(x).map(v => `<i class="${v ? `g-${v}` : ''}"></i>`).join('')}</span>` : '';
        let segno = '';
        if (!x.riserva && x.partita) segno = x.s ? `<b class="ln-snap" style="--s:${x.s}"></b>` : x.perso ? '<b class="ln-no"></b>' : !x.nota && x.g ? `<b class="ln-attesa a-${x.g}"></b>` : x.r === 'INA' ? '<b class="ln-fermo"></b>' : '';
        pezzi.push(`<span class="ln-c${x.w === D.ora ? ' is-ora' : ''}" style="${col}"${tt}>${g}<span class="ln-segno">${segno}</span></span>`);
    }
    // le fasce: settimane consecutive nella stessa lista
    for (let i = 0; i < p.c.length; i++) {
        if (!p.c[i].riserva) continue;
        let j = i; while (p.c[j + 1]?.riserva && p.c[j + 1].r === p.c[i].r) j++;
        const r = p.c[i].r; pezzi.push(`<span class="ln-fascia f-${r}" style="grid-column:${i + 2}/${j + 3}"><b>${r === 'RES' ? 'Reserve' : r === 'SUSP' ? (j > i ? 'Suspended' : 'S') : r}</b></span>`); i = j;
    }
    const cosa = p.k === 'prima' ? [...new Set(p.c.map(x => x.cosa).filter(Boolean).flatMap(x => x.split(', ')))].slice(0, 2).join(', ') : (p.c.map(x => x.cosa).filter(Boolean).at(-1) || '');
    return `<div class="ln-riga"><span class="ln-nome"><button type="button" data-chi="${esc(p.n)}">${esc(p.n)}</button><small>${esc([p.p, cosa].filter(Boolean).join(', '))}</small></span>${pezzi.join('')}<span class="ln-persi${p.persi ? '' : ' is-zero'}">${p.persi}</span></div>`;
}

export function disegnaLinea(box, ctx) {
    if (!box) return;
    box.innerHTML = '';
    const giro = box._giro = (box._giro || 0) + 1;
    getDisponibilita(ctx.abbr, ctx.year).then(d => {
        if (box._giro !== giro || !d?.players?.length) return;
        const D = prepara(d), conf = (a, b) => b.persi - a.persi || b.c.filter(x => x.cosa).length - a.c.filter(x => x.cosa).length;
        const G = D.ora ? [['ora', `On this week’s report`], ['lista', 'On a reserve list'], ['prima', 'Missed time earlier']] : [['prima', '']];
        const tot = D.P.reduce((n, p) => n + p.persi, 0), primo = [...D.P].sort(conf)[0], giocate = D.S.filter(w => D.P.some(p => p.c[w - 1].nota)).length, sempre = D.P.filter(p => p.persi && p.persi === giocate).length, altri = D.P.filter(p => p.k === 'prima' && !p.persi).sort(conf);
        const frase = !tot ? `Injuries have not cost the ${nick(ctx.abbr)} a single game.` : `Injuries ${ctx.corrente ? 'have cost' : 'cost'} the ${nick(ctx.abbr)} ${tot} player games, ${sempre > 1 ? `and ${sempre} players ${ctx.corrente ? 'have not played at all' : 'never played'}` : `${primo.persi} of them from ${primo.n}`}.`;
        const fuori = (w) => D.P.filter(p => p.c[w - 1].perso).length, haGiorni = D.P.some(p => p.c.some(x => x.d)), Rs = [...new Set(D.P.flatMap(p => p.c.filter(x => x.riserva).map(x => x.r)))];
        box._linea = { D, ctx };
        box.innerHTML = `<section class="pm-block pp-block nh-cap ln-pagina">${testa('Season availability', frase)}
            <div class="ln-legenda">
                <div><span>Practice</span>${haGiorni ? '' : '<em>last of the week</em>'}<span><i class="g-DNP"></i>Did not practice</span><span><i class="g-LP"></i>Limited</span><span><i class="g-FP"></i>Full</span></div>
                <div><span>Game</span><span><b class="ln-snap" style="--s:70"></b>Played, filled by snap share</span><span><b class="ln-no"></b>Missed</span><span><b class="ln-fermo"></b>Inactive, not hurt</span>${D.ora ? '<span><b class="ln-attesa a-OUT"></b>Out</span><span><b class="ln-attesa a-DOUBTFUL"></b>Doubtful</span><span><b class="ln-attesa a-QUESTIONABLE"></b>Questionable</span>' : ''}</div>
            </div>
            <div class="ln-scorri" tabindex="0" role="region" aria-label="Season availability by week"><div class="ln-tavola" style="--w:${D.S.length}">
                <div class="ln-riga ln-testa"><span class="ln-nome">Week</span>${D.S.map(w => `<span class="ln-c${w === D.ora ? ' is-ora' : ''}" style="grid-column:${w + 1}"><b>${w}</b><small>${D.games[w] ? `${D.games[w].h ? '' : '@'}${esc(D.games[w].o)}` : 'bye'}</small></span>`).join('')}<span class="ln-persi">Missed</span></div>
                ${G.map(([k, t]) => { const v = D.P.filter(p => p.k === k && (k !== 'prima' || p.persi)).sort(conf); return v.length ? `${t ? `<h3 class="ln-gruppo">${t}</h3>` : ''}${v.map(p => riga(p, D, ctx)).join('')}` : ''; }).join('')}
                <div class="ln-riga ln-somma"><span class="ln-nome">Players missing</span>${D.S.map(w => `<span class="ln-c" style="grid-column:${w + 1}">${D.P.some(p => p.c[w - 1].nota) ? fuori(w) : ''}</span>`).join('')}<span class="ln-persi">${tot}</span></div>
                ${altri.length ? `<div class="ln-altri" hidden><h3 class="ln-gruppo">On the report, never missed a game</h3>${altri.map(p => riga(p, D, ctx)).join('')}</div>` : ''}
            </div></div>
            ${altri.length ? `<button type="button" class="ln-piu" aria-expanded="false">Show ${altri.length} more who never missed a game</button>` : ''}
            <p class="pm-note">${haGiorni ? 'Daily practice from the teams’ official injury reports; ' : 'Practice from the weekly injury report; '}snaps and reserve lists from nflverse. Rest days are not counted as injuries.${Rs.includes('PUP') ? ' PUP: physically unable to perform.' : ''}${Rs.includes('NFI') ? ' NFI: non-football injury.' : ''}</p></section>`;
        // sul telefono si parte dalle settimane piu' recenti
        const sc = box.querySelector('.ln-scorri'), vai = () => { if (sc.scrollWidth > sc.clientWidth + 4 && sc.clientWidth) { const u = D.ora || D.S.length; sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) * Math.min(1, u / D.S.length); return true; } return sc.clientWidth > 0; };
        if (!vai()) { const o = new ResizeObserver(() => { if (vai()) o.disconnect(); }); o.observe(sc); }
        bindTooltipRicco(box);
    }).catch(() => {});
    if (box.dataset.linea) return;
    box.dataset.linea = '1';
    box.addEventListener('click', (e) => {
        const piu = e.target.closest('.ln-piu');
        if (piu) { const a = box.querySelector('.ln-altri'); a.hidden = !a.hidden; piu.setAttribute('aria-expanded', !a.hidden); piu.textContent = a.hidden ? `Show ${a.querySelectorAll('.ln-riga').length} more who never missed a game` : 'Show fewer'; return; }
        const b = e.target.closest('[data-chi]'); if (!b) return;
        const { ctx: c, D } = box._linea, k = norm(b.dataset.chi), p = D.P.find(x => x.n === b.dataset.chi);
        apriScheda(c.teamRoster?.players?.find(x => norm(x.name) === k) || { name: p.n, pos: p.p, espnId: p.e }, c);
    });
}
