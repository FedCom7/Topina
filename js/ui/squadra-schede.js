/**
 * Analysis → Team: i pezzi grafici delle schede Roster, Draft, Lineup e
 * Projections. Solo HTML: i conti e i dati arrivano da analysis.js.
 *
 * Una chiave sola per tutte: pieno nel colore della squadra = titolare, chiaro
 * = panchina, grigio = in un'altra squadra della lega, viola = di nessuno. E'
 * la stessa della linea del tempo di Market (market-timeline.js).
 */
import { ttAttr } from './tooltip-ricco.js?v=3';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Col segno, tranne quando arrotondato fa zero. */
const segno = (v, fmt, d = 1) => (Number(Math.abs(v).toFixed(d)) ? `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v), d)}` : fmt(0, d));
/** Le giornate che portano il numero anche sul telefono. */
const chiave = (c) => c.playoff || [1, 5, 10].includes(c.wk);
const clsSett = (c) => `${c.playoff ? 'sq-w--po' : ''}${chiave(c) ? ' sq-w--k' : ''}`;

/* ---------- la striscia della stagione, una colonna per giornata ---------- */

const STATI = {
    s: 'Started', b: 'On the bench', x: 'On another team', l: 'Nobody had him',
};

/** Le giornate di un giocatore viste da questa squadra. */
export function giornateDi(rec, key, col, liberi) {
    return col.map(c => {
        const w = rec.weeks[c.wk], p = rec.pending?.[c.wk], g = liberi?.get(c.wk);
        if (w) return { ...c, stato: w.teamKey !== key ? 'x' : w.started ? 's' : 'b', pts: w.pts, opp: w.opponent, squadra: w.teamKey };
        if (p) return { ...c, stato: p.teamKey !== key ? 'x' : 'p', pts: null, opp: p.opponent, squadra: p.teamKey };
        if (g) return { ...c, stato: 'l', pts: g.pts, opp: g.opponent };
        return { ...c, stato: '' };
    });
}

/** Il punteggio piu' alto fra tutte le righe: la scala e' una sola. */
export const scalaStrisce = (righe) => Math.max(15, ...righe.flat().map(g => g.pts || 0));

export function strisciaHTML(nome, giornate, max, { ultima, colore, teams, fmt }) {
    return `<span class="sq-str" style="--sq-n:${giornate.length}">${giornate.map(g => {
        const cls = `sq-g${g.playoff ? ' sq-g--po' : ''}${g.wk > ultima && !g.stato ? ' sq-g--dopo' : ''}`;
        if (!g.stato) return `<i class="${cls}"></i>`;
        const h = Math.max(0, g.pts || 0) / max * 100;
        const tt = ttAttr({
            occhiello: `${g.lunga}${g.opp ? ` · ${g.opp}` : ''}`, colore, titolo: nome,
            grande: g.pts === null ? null : { valore: fmt(g.pts, 1), etichetta: ' points' },
            linee: [g.stato === 'p' ? 'Still to play' : g.stato === 'x' ? `With ${teams[g.squadra]?.name || 'another team'}` : STATI[g.stato]],
        });
        return `<i class="${cls} sq-g--${g.stato}"${tt}><b style="height:${h.toFixed(0)}%"></b></i>`;
    }).join('')}</span>`;
}

/** Le settimane in testa alla colonna delle strisce. */
export const testaStriscia = (col) => `<span class="sq-str sq-str--testa" style="--sq-n:${col.length}">${col.map(c =>
    `<span class="${clsSett(c)}">${c.playoff ? c.corta : c.wk}</span>`).join('')}</span>`;

export function legendaStrisce(righe) {
    const stati = new Set(righe.flat().map(g => g.stato));
    return `<p class="mt-legenda">${Object.entries(STATI).filter(([k]) => stati.has(k))
        .map(([k, t]) => `<span><i class="mt-k sq-k--${k}"></i>${t}</span>`).join('')}<span>Taller = more points that week</span></p>`;
}

/* ---------- Draft: quanto ha reso ogni scelta contro il solito ---------- */

/**
 * @param righe  da contiDraft (draft-value.js), solo di questa squadra
 * @param motivi Map nome → { etichetta, testo } per le scelte alte andate male
 */
export function sceltePronteHTML(righe, motivi, { fmt, nome, colore }) {
    const max = Math.max(1, ...righe.map(p => Math.max(p.punti, p.atteso)));
    const w = (v) => `${(Math.max(0, v) / max * 100).toFixed(1)}%`;
    return `
    <p class="mt-legenda"><span><i class="mt-k sq-k--s"></i>Started</span><span><i class="mt-k sq-k--b"></i>On the bench</span>
        ${righe.some(p => p.altrove + p.liberi > 0) ? '<span><i class="mt-k sq-k--x"></i>On another team, or just before coming back</span>' : ''}
        <span><i class="sq-tacca-k"></i>What that pick usually returns</span></p>
    <div class="sq-draft">${righe.map(p => {
        const m = motivi.get(p.name);
        const altro = p.altrove + p.liberi;
        const tt = ttAttr({
            occhiello: `Pick ${p.pick} · Round ${p.giro}`, colore, titolo: p.name,
            grande: { valore: segno(p.scarto, fmt, 0), etichetta: ' against the usual', tono: p.scarto >= 0 ? 'good' : 'bad' },
            righe: [
                ['As a starter', fmt(p.schierati, 1)], ['On the bench', fmt(p.panchina, 1)],
                ...(altro ? [['Elsewhere', fmt(altro, 1)]] : []), ['Usual for this pick', fmt(p.atteso, 0)],
            ],
            piede: m ? `${m.etichetta}: ${m.testo}` : '',
        });
        return `
        <div class="sq-scelta"${tt}>
            <span class="sq-num">${p.pick}</span>
            <span class="mt-nome">${nome(p.name, p.position)} <small class="pos-${esc(String(p.position || '').toLowerCase())}">${esc(p.position || '')}</small></span>
            <span class="sq-barra"><i class="sq-k--s" style="width:${w(p.schierati)}"></i><i class="sq-k--b" style="width:${w(p.panchina)}"></i><i class="sq-k--x" style="width:${w(altro)}"></i><u style="left:${w(p.atteso)}"></u></span>
            <b class="${p.scarto >= 0 ? 'an-delta-up' : 'an-delta-down'}">${segno(p.scarto, fmt, 0)}</b>
            <span class="sq-motivo">${m ? esc(m.etichetta) : ''}</span>
        </div>`;
    }).join('')}</div>`;
}

export function rispostaScelte(righe, fmt) {
    const su = righe.filter(p => p.scarto >= 0).length;
    const tot = righe.reduce((s, p) => s + p.scarto, 0);
    const top = [...righe].sort((a, b) => b.scarto - a.scarto)[0];
    const coda = top.scarto > 0 ? `, with ${esc(top.name)} the best value (${segno(top.scarto, fmt, 0)})` : '';
    return `${su} of ${righe.length} picks did better than their spot usually does: ${fmt(Math.abs(tot), 0)} points ${tot >= 0 ? 'more' : 'less'} overall${coda}.`;
}

/* ---------- Lineup: posto per posto contro le altre tre ---------- */

/** @param reparti [{ slot, etichetta, squadre: [{ key, nome, colore, media, chi }] }] */
export function repartiHTML(reparti, key, { fmt }) {
    const max = Math.ceil(Math.max(10, ...reparti.flatMap(r => r.squadre.map(s => s.media || 0))) / 5) * 5;
    const x = (v) => `${(Math.max(0, v) / max * 100).toFixed(1)}%`;
    const tacche = Array.from({ length: Math.floor(max / 10) + 1 }, (_, i) => i * 10);
    const griglia = tacche.map(v => `<i class="an-cmp-g" style="left:${x(v)}"></i>`).join('');
    const ORD = ['1st', '2nd', '3rd', '4th'];
    return `
    <p class="mt-legenda">${reparti[0].squadre.map(s => `<span><i class="an-cmp-k" style="background:${s.colore}"></i>${esc(s.nome)}</span>`).join('')}</p>
    <div class="sq-rep">
        <div class="sq-rep-riga sq-rep-testa"><span></span><span class="an-cmp-scala">${tacche.map(v => `<i style="left:${x(v)}">${v}</i>`).join('')}</span><span></span></div>
        ${reparti.map(r => {
        const io = r.squadre.find(s => s.key === key);
        const fila = r.squadre.filter(s => s.media !== null).sort((a, b) => b.media - a.media);
        const tt = ttAttr({
            occhiello: 'Points per game', titolo: r.etichetta,
            righe: fila.map(s => [`${s.nome} · ${s.chi}`, fmt(s.media, 1)]),
        });
        return `
        <div class="sq-rep-riga"${tt}>
            <span class="sq-rep-n">${esc(r.etichetta)}</span>
            <span class="an-cmp-pista">${griglia}${fila.filter(s => s !== io).map(s =>
            `<i class="an-cmp-p sq-altro" style="left:${x(s.media)};background:${s.colore}"></i>`).join('')}${
            io.media === null ? '' : `<i class="an-cmp-p sq-mio" style="left:${x(io.media)};background:${io.colore}"></i>`}</span>
            <span class="sq-rep-v">${io.media === null ? '<small>No games yet</small>' : `<b>${fmt(io.media, 1)}</b><small>${ORD[fila.indexOf(io)]} of ${fila.length}</small>`}</span>
        </div>`;
    }).join('')}
    </div>`;
}

/* ---------- Projections: favorita o no, giornata per giornata ---------- */

/** `partite`: Map wk → { prob, esito, opp, score, oppScore }; `col` tutta la stagione. */
export function favoritiHTML(partite, col, { teams, fmt }) {
    return `
    <p class="mt-legenda"><span><i class="an-cmp-k sq-w"></i>Won</span><span><i class="an-cmp-k sq-l"></i>Lost</span>
        <span>Above the line: favoured. Below: underdog.</span></p>
    <div class="sq-fav" style="--sq-n:${col.length}">
        <span class="sq-fav-asse"><i style="bottom:100%">100%</i><i style="bottom:50%">50%</i><i style="bottom:0">0%</i></span>
        ${col.map(c => {
        const g = partite.get(c.wk);
        const testa = `<small class="${clsSett(c)}">${c.playoff ? c.corta : c.wk}</small>`;
        const po = c.playoff ? ' sq-g--po' : '';
        if (!g) return `<span class="sq-fav-c is-vuota${po}"><span class="sq-fav-p"></span><span></span>${testa}</span>`;
        const p = Math.round(g.prob * 100);
        const cls = g.esito === 'W' ? 'sq-w' : g.esito === 'L' ? 'sq-l' : 'sq-t';
        // stessa soglia della lista della lega: sotto il 45% per chi vince
        const sorpresa = (g.esito === 'W' && g.prob <= 0.45) || (g.esito === 'L' && g.prob >= 0.55);
        const tt = ttAttr({
            occhiello: `${c.lunga} · vs ${teams[g.opp]?.name || g.opp}`,
            titolo: `${g.esito === 'W' ? 'Won' : g.esito === 'L' ? 'Lost' : 'Tied'} ${fmt(g.score, 1)}–${fmt(g.oppScore, 1)}`,
            grande: { valore: `${p}%`, etichetta: ' to win before kickoff' },
            piede: sorpresa ? (g.esito === 'W' ? 'Upset win' : 'Upset loss') : '',
        });
        return `<span class="sq-fav-c${po}"${tt}>
                <span class="sq-fav-p"><i class="sq-fav-l ${cls}" style="bottom:${Math.min(p, 50)}%;height:${Math.abs(p - 50)}%"></i><b class="${cls}" style="bottom:${p}%"></b></span>
                <img src="${esc(teams[g.opp]?.logo)}" alt="${esc(teams[g.opp]?.name)}">${testa}</span>`;
    }).join('')}
    </div>`;
}
