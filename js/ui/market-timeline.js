/**
 * Analysis → Team → Market: la linea del tempo del mercato.
 *
 * Una riga per giocatore, sulle giornate della stagione: quando e' arrivato,
 * in quali settimane e' partito titolare (pieno) o e' rimasto in panchina
 * (chiaro), quando se n'e' andato e dove. A destra i punti che ha portato, con
 * la stessa chiave: pieno da titolare, chiaro dalla panchina.
 *
 * Due gruppi: chi e' arrivato in stagione e chi era stato scelto al draft e
 * poi e' stato lasciato andare. In cima, giornata per giornata, quanti
 * ingressi e quante uscite.
 *
 * Non ripete "Who has held a spot" di Trends: quella dice quanto ha segnato
 * ogni titolare, questa quando la rosa e' cambiata e cosa ne e' venuto fuori.
 *
 * Solo conti e HTML: i dati arrivano dal modello di analysis.js.
 */
import { ttAttr } from './tooltip-ricco.js?v=3';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Righe degli arrivi mostrate subito: le altre dietro "Show more". */
const MAX_RIGHE = 14;

const inRosa = (rec, wk, key) => {
    const w = rec.weeks[wk] || rec.pending?.[wk];
    return w?.teamKey === key ? w : null;
};
const altrove = (rec, wk, key) => {
    const k = (rec.weeks[wk] || rec.pending?.[wk])?.teamKey;
    return k && k !== key ? k : null;
};

/** Le settimane di un giocatore in questa rosa, a tratti consecutivi. */
function tratti(rec, key, settimane) {
    const out = [];
    let t = null;
    settimane.forEach((wk, i) => {
        const w = inRosa(rec, wk, key);
        if (!w) { t = null; return; }
        if (!t) out.push(t = { da: wk, sett: [], prima: i ? altrove(rec, settimane[i - 1], key) : null });
        t.sett.push({ wk, started: !!w.started, giocata: !!rec.weeks[wk] });
        t.a = wk;
        const dopo = settimane[i + 1];
        t.aperto = dopo == null;
        t.verso = dopo == null ? null : altrove(rec, dopo, key);
    });
    return out;
}

/**
 * @param model    il modello stagione di analysis.js
 * @param key      squadra
 * @param draftati Set dei nomi scelti al draft
 * @param hasDraft senza draft non si sa chi e' un arrivo: vale chi e' dopo la W1
 */
export function datiMercato(model, key, draftati, hasDraft) {
    // Le settimane con una rosa: quelle archiviate piu' quella in corso.
    const viste = new Set();
    for (const rec of model.players.values()) {
        for (const wk of [...Object.keys(rec.weeks), ...Object.keys(rec.pending || {})]) {
            if (inRosa(rec, wk, key)) viste.add(Number(wk));
        }
    }
    const settimane = [...viste].sort((a, b) => a - b);
    const arrivi = [], lasciati = [];
    const saldo = new Map(settimane.map(w => [w, { dentro: [], fuori: [] }]));

    for (const rec of model.players.values()) {
        const tt = tratti(rec, key, settimane);
        if (!tt.length) continue;
        const r = { rec, tratti: tt, titolare: 0, panchina: 0, partenze: 0, sett: 0 };
        for (const t of tt) for (const s of t.sett) {
            const w = rec.weeks[s.wk];
            if (!w) continue;
            r.sett++;
            if (w.started) { r.titolare += w.pts; r.partenze++; } else r.panchina += w.pts;
        }
        r.inRosa = tt[tt.length - 1].aperto;
        for (const t of tt) {
            if (t.da !== settimane[0]) saldo.get(t.da).dentro.push(rec);
            if (!t.aperto) saldo.get(settimane[settimane.indexOf(t.a) + 1]).fuori.push(rec);
        }
        const scelto = hasDraft ? draftati.has(rec.name) : tt[0].da === settimane[0];
        r.scelto = scelto;
        if (!scelto) arrivi.push(r);
        else if (!r.inRosa) lasciati.push(r);
    }
    const perArrivo = (a, b) => a.tratti[0].da - b.tratti[0].da || b.titolare - a.titolare;
    arrivi.sort(perArrivo);
    lasciati.sort((a, b) => a.tratti[a.tratti.length - 1].a - b.tratti[b.tratti.length - 1].a || b.titolare - a.titolare);
    return { settimane, arrivi, lasciati, saldo, chiusa: model.seasonOver };
}

/** La frase in cima: quanti sono arrivati, quanto hanno reso, chi piu' di tutti. */
export function rispostaMercato(d, fmt) {
    const n = d.arrivi.length;
    if (!n) return 'Nobody has been added since the draft.';
    const punti = d.arrivi.reduce((s, r) => s + r.titolare, 0);
    const top = [...d.arrivi].sort((a, b) => b.titolare - a.titolare)[0];
    const restano = d.arrivi.filter(r => r.inRosa).length;
    const dove = d.chiusa ? 'on the final roster' : 'still here';
    const inizio = `${n} pickup${n > 1 ? 's' : ''}, ${n === 1 ? (restano ? dove : 'since let go') : `${restano === n ? 'all' : restano || 'none'} ${dove}`}`;
    if (top.titolare <= 0) return `${inizio}. None has scored as a starter yet.`;
    return `${inizio}: ${fmt(punti, 0)} points as starters, ${fmt(top.titolare, 0)} from ${esc(top.rec.name)}.`;
}

/** @param col colonne di tutta la stagione (`colonneStagione`) */
export function lineaMercatoHTML(d, { col, teams, colore, fmt, nome }) {
    const tutte = [...d.arrivi, ...d.lasciati];
    if (!tutte.length) return '';
    const max = Math.max(1, ...tutte.map(r => Math.max(0, r.titolare) + Math.max(0, r.panchina)));
    const quando = (wk) => col.find(c => c.wk === wk)?.lunga || `Week ${wk}`;
    const posto = (wk) => col.findIndex(c => c.wk === wk) + 1;
    const ultima = d.settimane[d.settimane.length - 1];

    const fondo = col.map(c => `<i class="mt-col${c.playoff ? ' mt-col--po' : ''}${c.wk > ultima ? ' mt-col--vuota' : ''}" style="grid-column:${posto(c.wk)}"></i>`).join('');
    const logo = (k, cls) => `<img class="mt-logo ${cls}" src="${esc(teams[k]?.logo)}" alt="${esc(teams[k]?.name)}">`;

    const riga = (r, extra) => {
        let segni = '';
        for (const t of r.tratti) {
            t.sett.forEach((s, i) => {
                const cls = [
                    !s.giocata ? 'mt-p' : s.started ? 'mt-s' : 'mt-b',
                    i === 0 ? 'mt-da' : '', i === t.sett.length - 1 && !t.aperto ? 'mt-a' : '',
                ].filter(Boolean).join(' ');
                segni += `<i class="mt-t ${cls}" style="grid-column:${posto(s.wk)}"></i>`;
            });
            if (t.prima && posto(t.da) > 1) segni += `<span class="mt-segno" style="grid-column:${posto(t.da) - 1}">${logo(t.prima, 'mt-logo--da')}</span>`;
            if (!t.aperto) {
                segni += `<span class="mt-segno" style="grid-column:${posto(t.a) + 1}">${t.verso ? logo(t.verso, 'mt-logo--a') : '<b class="mt-x">×</b>'}</span>`;
            }
        }
        const linee = r.tratti.map(t => {
            const da = t.da === d.settimane[0] ? (r.scelto ? 'Drafted' : 'Added before Week 1') : `Added ${quando(t.da)}${t.prima ? `, from ${teams[t.prima]?.name}` : ''}`;
            const a = t.aperto ? '' : t.verso ? `, then to ${teams[t.verso]?.name}` : `, let go after ${quando(t.a)}`;
            return da + a;
        });
        const tt = ttAttr({
            occhiello: r.inRosa ? (d.chiusa ? 'On the final roster' : 'On the roster') : 'Let go or traded', colore, titolo: r.rec.name,
            grande: { valore: fmt(r.titolare, 1), etichetta: ' points as a starter' },
            righe: [
                ['Left on the bench', fmt(r.panchina, 1)],
                ['Weeks started', `${r.partenze} of ${r.sett}`],
            ],
            linee,
        });
        const w = (v) => `${(Math.max(0, v) / max * 100).toFixed(1)}%`;
        return `
        <div class="mt-riga${extra ? ' mt-extra' : ''}${r.inRosa ? '' : ' is-via'}"${tt}>
            <span class="mt-nome">${nome(r.rec.name, r.rec.position)} <small class="pos-${esc(String(r.rec.position || '').toLowerCase())}">${esc(r.rec.position || '')}</small></span>
            <span class="mt-pista">${fondo}${segni}</span>
            <span class="mt-punti"><span class="mt-barra"><i class="mt-s" style="width:${w(r.titolare)}"></i><i class="mt-b" style="width:${w(r.panchina)}"></i></span><b>${fmt(r.titolare, 0)}</b></span>
        </div>`;
    };

    // chi resta subito a schermo: quelli che hanno portato di piu', piu' chi
    // c'e' oggi a parita'; l'ordine resta quello d'arrivo
    const peso = (r) => r.titolare * 1000 + r.panchina + (r.inRosa ? 1 : 0);
    const visibili = new Set([...d.arrivi].sort((a, b) => peso(b) - peso(a)).slice(0, MAX_RIGHE));
    const nascoste = d.arrivi.length - visibili.size;

    const piu = Math.max(1, ...[...d.saldo.values()].map(s => Math.max(s.dentro.length, s.fuori.length)));
    const saldo = d.settimane.map(wk => {
        const s = d.saldo.get(wk);
        if (!s.dentro.length && !s.fuori.length) return '';
        const nomi = (l) => l.map(r => r.name).join(', ');
        const tt = ttAttr({
            occhiello: quando(wk), colore, titolo: `${s.dentro.length} in, ${s.fuori.length} out`,
            linee: [s.dentro.length ? `In: ${nomi(s.dentro)}` : '', s.fuori.length ? `Out: ${nomi(s.fuori)}` : ''].filter(Boolean),
        });
        const h = (n) => `${Math.round(n / piu * 100)}%`;
        return `<span class="mt-saldo" style="grid-column:${posto(wk)}"${tt}>
            <span class="mt-su"><i style="height:${h(s.dentro.length)}"></i>${s.dentro.length ? `<em>${s.dentro.length}</em>` : ''}</span>
            <span class="mt-giu"><i style="height:${h(s.fuori.length)}"></i>${s.fuori.length ? `<em>${s.fuori.length}</em>` : ''}</span>
        </span>`;
    }).join('');

    const testa = (titolo, cls = '') => `<div class="mt-riga mt-gruppo ${cls}"><span class="mt-nome">${titolo}</span></div>`;
    return `
    <div class="mt" style="--mt-n:${col.length}">
        <p class="mt-legenda">
            <span><i class="mt-k mt-s"></i>Started</span><span><i class="mt-k mt-b"></i>On the bench</span>
            ${tutte.some(r => r.tratti.some(t => t.sett.some(s => !s.giocata))) ? '<span><i class="mt-k mt-p"></i>Still to play</span>' : ''}
            <span><b class="mt-x">×</b>Let go</span><span>Logo: came from, or went to, another team</span>
        </p>
        <div class="mt-riga mt-testa">
            <span class="mt-nome"></span>
            <span class="mt-pista">${col.map(c => `<span class="mt-wk${c.playoff ? ' mt-wk--po' : ''}${c.sb ? ' mt-wk--sb' : ''}${c.playoff || [1, 5, 10].includes(c.wk) ? ' mt-wk--k' : ''}" style="grid-column:${posto(c.wk)}">${c.corta}</span>`).join('')}</span>
            <span class="mt-punti">Starter points</span>
        </div>
        <div class="mt-riga mt-riga--saldo">
            <span class="mt-nome"><span>In</span><span>Out</span></span>
            <span class="mt-pista">${fondo}${saldo}</span><span class="mt-punti"></span>
        </div>
        ${d.arrivi.length ? testa('Added after the draft') + d.arrivi.map(r => riga(r, !visibili.has(r))).join('') : ''}
        ${nascoste ? `<button type="button" class="ls-more mt-altri" data-n="${nascoste}">Show ${nascoste} more</button>` : ''}
        ${d.lasciati.length ? testa('Drafted, then let go') + d.lasciati.map(r => riga(r, false)).join('') : ''}
    </div>`;
}

/** Il pulsante "Show more" degli arrivi. */
export function legaMercato(root) {
    root.querySelector('.mt-altri')?.addEventListener('click', (e) => {
        const b = e.currentTarget;
        const aperta = b.closest('.mt').classList.toggle('mt--tutti');
        b.textContent = aperta ? 'Show fewer' : `Show ${b.dataset.n} more`;
    });
}
