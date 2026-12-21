/**
 * Analysis · League, "Draft: Value per Pick": ogni scelta contro quello che
 * quella scelta rende di solito.
 *
 * La linea e' la mediana dei nostri draft chiusi DOPO LE STESSE GIORNATE
 * (data/model/draft_expected.json, da scripts/build-draft-expected.py): punti
 * veri, niente medie moltiplicate per le partite. Il segno
 * verde o rosso e' il distacco: le prime scelte devono reggere la linea, le
 * ultime che la superano sono quelle che fanno vincere.
 *
 * Contano i punti fatti in una rosa della lega, di chiunque sia, titolare o in
 * panchina, piu' le ultime 4 settimane da svincolato prima che qualcuno lo
 * riprenda (deciso con l'utente, 2026-12-17; vedi `puntiDaSvincolato` in
 * analysis.js). La linea e' calcolata allo stesso modo. Si giudica la scelta:
 * chi segna tanto dalla panchina, o per chi l'ha ripreso, era una scelta giusta.
 *
 * Non importa niente da sections/: riceve i dati gia' pronti da analysis.js.
 */
import { ttAttr } from './tooltip-ricco.js?v=3';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const n0 = (v) => Math.round(v).toLocaleString('en-US');
const segno = (v) => `${v < 0 ? '−' : '+'}${n0(Math.abs(v))}`;

const PRIMI = 5;             // giri che devono rendere
const ULTIMI = 9;            // da questo giro in poi, tutto quello che arriva e' in piu'
const DELUSIONE = 0.5;       // sotto questa quota dell'atteso
const PANCHINA = 0.85;       // sotto questa, se e' partito titolare al massimo meta' delle volte
const DECISIVI = 12;         // quanti se ne evidenziano fra quelli che hanno fatto vincere
const FUORICLASSE = 6;       // quanti degli altri anni portano il nome, a ruolo acceso

let attesa = null;
/** La curva dell'atteso. Null se il file non arriva: il blocco lo dichiara. */
export function getDraftExpected() {
    attesa ||= fetch('data/model/draft_expected.json')
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .then(d => { if (!d) attesa = null; return d; });
    return attesa;
}

/**
 * Perche' una scelta alta e' sotto la linea, dal piu' netto al piu' generico.
 * `etichetta` e' la parola sulla targhetta, `testo` i numeri che la reggono.
 */
export function motivo(p, giornate) {
    const testo = [`started ${p.titolare} of ${giornate}`];
    if (!p.settimane) return { etichetta: 'Never played', testo: 'dropped before his first week' };
    const via = p.ultima < giornate;
    if (via) testo.push(`off the roster after W${p.ultima}`);
    // Le giornate senza un punto: infortunio, squalifica o bye.
    if (p.vuote >= 3) testo.push(`no points in ${p.vuote} weeks`);
    if (p.esclusi >= 1) testo.push(`${n0(p.esclusi)} more while nobody had him, not counted`);
    const etichetta = via ? 'Let go'
        : p.vuote >= p.settimane / 2 ? 'Missing'
        : p.titolare <= p.settimane / 2 ? 'Benched' : 'Underperformed';
    return { etichetta, testo: testo.join(', ') };
}

/** La linea dopo `giornate` giornate: una voce per numero di scelta. */
const lineaDi = (curva, giornate) => curva.atteso[Math.min(giornate, curva.atteso.length) - 1];

/** Conti puri: `scelte` da draftValueScatter, `curva` da getDraftExpected. */
export function contiDraft(scelte, curva, giornate, squadre) {
    const perGiro = squadre.length;
    const linea = lineaDi(curva, giornate);
    const righe = scelte.map(p => {
        const atteso = linea[Math.min(p.pick, linea.length) - 1];
        const punti = p.schierati + p.panchina + p.altrove + p.liberi;
        return { ...p, punti, atteso, giro: Math.ceil(p.pick / perGiro), scarto: punti - atteso };
    });
    const prime = righe.filter(p => p.giro <= PRIMI);
    // Anche chi sta sopra la meta' ma ben sotto la linea, se non e' partito
    // titolare piu' della meta' delle volte: e' finito in panchina perche' andava
    // male. Chi e' quasi sulla linea no: segnava, e andava schierato.
    const delusioni = prime.filter(p => p.punti < p.atteso * DELUSIONE || (p.punti < p.atteso * PANCHINA && p.titolare <= giornate / 2)).sort((a, b) => a.scarto - b.scarto);
    // Chi ha fatto la differenza: i punti DA TITOLARE nelle giornate vinte dalla
    // sua squadra, in qualunque giro (deciso con l'utente: coi punti totali era
    // evidenziato chi segnava dalla panchina). Sotto la linea non ci si entra.
    const decisivi = righe.filter(p => p.scarto >= 0 && p.puntiVinte > 0)
        .sort((a, b) => b.puntiVinte - a.puntiVinte).slice(0, DECISIVI);
    const giri = Math.max(...righe.map(p => p.giro));
    const fasce = [[1, PRIMI], [PRIMI + 1, ULTIMI - 1], [ULTIMI, giri]];
    const perSquadra = squadre.map(s => ({
        ...s,
        fasce: fasce.map(([a, b]) => righe.filter(p => p.teamKey === s.key && p.giro >= a && p.giro <= b).reduce((t, p) => t + p.scarto, 0)),
    }));
    return { righe, prime, delusioni, decisivi, fasce, perSquadra, perGiro, giri };
}

/**
 * Le scelte degli altri draft, pronte da disegnare: si vedono accendendo un
 * ruolo. I punti sono quelli che avevano davvero dopo le stesse giornate (alla
 * W14 di quest'anno, la loro W14): una stagione intera starebbe sempre sopra.
 */
function storiaDraft(curva, anno, giornate, perGiro, squadraDi) {
    const linea = lineaDi(curva, giornate);
    return (curva.scelte || []).map(r => Object.fromEntries(curva.campi.map((k, i) => [k, r[i]])))
        .filter(s => String(s.anno) !== String(anno))
        .map(s => {
            const sue = s.punti.length, dopo = Math.min(giornate, sue), punti = s.punti[dopo - 1];
            const atteso = linea[Math.min(s.pick, linea.length) - 1];
            const q = squadraDi(s.squadra);
            return { anno: s.anno, pick: s.pick, name: s.nome, position: s.ruolo, teamName: q.name, color: q.color, dopo, sue,
                giro: Math.ceil(s.pick / perGiro), punti, atteso, scarto: punti - atteso,
                stagione: s.punti[sue - 1], titolare: s.titolare, esclusi: s.esclusi };
        });
}

/** Le righe dei punti fatti lontano da chi l'ha scelto, solo se ce ne sono. */
const fuoriRosa = (p) => [['For other teams', p.altrove], ['Unrostered, before a team took him', p.liberi], ['Unrostered, not counted', p.esclusi]]
    .filter(([, v]) => Math.abs(v || 0) >= 0.5).map(([t, v]) => [t, n0(v)]);

const tondo = (max) => [50, 100, 200, 250, 500].find(s => max / s <= 4.5) || 500;

/** Il cognome da solo; con l'iniziale se ce ne sono due uguali. */
function etichette(lista) {
    const cognome = (p) => (p.position === 'DEF' ? p.name.split(' ').pop()
        : p.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, '').split(' ').slice(1).join(' ') || p.name);
    const conta = {};
    for (const p of lista) conta[cognome(p)] = (conta[cognome(p)] || 0) + 1;
    return new Map(lista.map(p => [p, conta[cognome(p)] > 1 ? `${p.name[0]}. ${cognome(p)}` : cognome(p)]));
}

/** `ruolo` vuoto = tutti i giocatori dell'anno. Se no solo quel ruolo, tutti col
 *  nome, e dietro in piccolo quelli dello stesso ruolo negli altri draft. */
function disegno(c, W, giornate, ruolo = '') {
    const stretto = W < 600;
    const PAD = { l: 38, r: 10, t: 34, b: 76 };   // sotto lo zero c'e' posto per i nomi delle delusioni
    const H = stretto ? 380 : 440;
    const N = c.perGiro * c.giri;
    const passo = (W - PAD.l - PAD.r) / N;
    const acceso = (p) => !ruolo || p.position === ruolo;
    const passati = ruolo ? c.storia.filter(acceso) : [];
    const max = Math.max(...[...c.righe.filter(acceso), ...passati].map(p => p.punti), ...c.righe.map(p => p.atteso), 1);
    const st = tondo(max), top = Math.ceil((max * 1.06) / st) * st;
    const X = (q) => PAD.l + (q - 0.5) * passo;
    const Y = (v) => PAD.t + (1 - Math.max(v, 0) / top) * (H - PAD.t - PAD.b);
    const p1 = (v) => v.toFixed(1);
    const base = Y(0);

    let s = '';
    const titoli = stretto ? ['Must deliver', '', 'Extra is a gift']
        : [`Rounds 1–${PRIMI}: they have to deliver`, '', `Round ${ULTIMI} on: anything extra is a gift`];
    c.fasce.forEach(([a, b], i) => {
        if (i === 1 || b < a) return;
        const x0 = PAD.l + (a - 1) * c.perGiro * passo, x1 = PAD.l + b * c.perGiro * passo;
        s += `<rect x="${p1(x0)}" y="${PAD.t}" width="${p1(x1 - x0)}" height="${p1(base - PAD.t)}" class="dv-fascia"/>
            <text x="${p1(x0 + 6)}" y="${PAD.t - 12}" class="dv-zona">${titoli[i]}</text>`;
    });
    for (let v = 0; v <= top; v += st) {
        s += `<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${p1(Y(v))}" y2="${p1(Y(v))}" class="an-gridline"/>
            <text x="${PAD.l - 8}" y="${p1(Y(v) + 4)}" class="dv-tick" text-anchor="end">${v}</text>`;
    }
    for (let g = 1; g <= c.giri; g += 1) {
        if (stretto && g % 2 === 0) continue;
        s += `<text x="${p1(PAD.l + (g - 0.5) * c.perGiro * passo)}" y="${H - 6}" class="dv-tick" text-anchor="middle">${stretto ? g : `R${g}`}</text>`;
    }

    const segnate = new Set([...c.delusioni, ...c.decisivi].filter(acceso));
    const daNominare = ruolo ? new Set([...segnate, ...c.righe.filter(acceso)]) : segnate;
    const r = stretto ? 3 : 4.2;
    const scelta = (p) => {
        const forte = segnate.has(p), x = p1(X(p.pick)), su = p.scarto >= 0;
        // La stanghetta si ferma al bordo del punto, che e' trasparente.
        const raggio = forte ? r + 1.8 : r, y0 = Y(p.atteso), y1 = Y(p.punti);
        const lungo = Math.abs(y1 - y0) > raggio + 2;
        const inizio = y0 + (su ? -2 : 2), fine = y1 + (su ? raggio : -raggio);
        const tt = ttAttr({
            occhiello: `Pick #${p.pick} · Round ${p.giro} · ${p.teamName}`, colore: p.color,
            titolo: p.name, grande: { valore: segno(p.scarto), etichetta: 'vs expected', tono: su ? 'good' : 'bad' },
            righe: [['Points', n0(p.punti)], ['Expected for that pick', n0(p.atteso)],
                ['As a starter', n0(p.schierati)], ['On the bench', n0(p.panchina)], ...fuoriRosa(p), ['Started', `${p.titolare} of ${giornate}`],
                ['As a starter in wins', `${n0(p.puntiVinte)} in ${p.vinte}`]],
            piede: segnate.has(p) && !su ? `${motivo(p, giornate).etichetta}: ${motivo(p, giornate).testo}` : '',
        });
        return `<g class="dv-p${forte ? ' dv-p--forte' : ''}"${tt}>
            ${ruolo ? `<circle cx="${x}" cy="${p1(y1)}" r="10" class="dv-presa"/>`
                : `<rect x="${p1(X(p.pick) - passo / 2)}" y="${PAD.t}" width="${p1(passo)}" height="${p1(base - PAD.t + 8)}" fill="transparent"/>`}
            ${lungo ? `<line x1="${x}" x2="${x}" y1="${p1(inizio)}" y2="${p1(fine)}" class="${su ? 'dv-su' : 'dv-giu'}"/>` : ''}
            <circle cx="${x}" cy="${p1(y1)}" r="${raggio + 1}" class="dv-fondo"/><circle cx="${x}" cy="${p1(y1)}" r="${raggio}" fill="${p.color}"/></g>`;
    };
    // La linea sta dietro: i punti che la seguono ci finivano sotto e sparivano.
    s += `<path d="M${c.righe.map(p => `${p1(X(p.pick))},${p1(Y(p.atteso))}`).join(' L')}" class="dv-linea"/>`;
    s += passati.map(p => {
        const su = p.scarto >= 0, x = p1(X(p.pick)), y = p1(Y(p.punti));
        const tt = ttAttr({
            occhiello: `${p.anno} draft · Pick #${p.pick} · Round ${p.giro} · ${p.teamName}`, colore: p.color,
            titolo: p.name, grande: { valore: segno(p.scarto), etichetta: 'vs expected', tono: su ? 'good' : 'bad' },
            righe: [[`Points after ${p.dopo} weeks`, n0(p.punti)], ['Expected for that pick', n0(p.atteso)],
                ...(p.sue === p.dopo ? [] : [[`Whole season, ${p.sue} weeks`, n0(p.stagione)]]),
                ['Started that season', `${p.titolare} of ${p.sue}`], ...fuoriRosa(p)],
        });
        return `<g class="dv-ieri"${tt}><circle cx="${x}" cy="${y}" r="${stretto ? 6 : 7}" class="dv-presa"/><circle cx="${x}" cy="${y}" r="${stretto ? 2.4 : 3}" class="dv-grigio"/></g>`;
    }).join('');
    s += c.righe.filter(p => acceso(p) && !segnate.has(p)).map(scelta).join('') + c.righe.filter(p => segnate.has(p)).map(scelta).join('');

    // I nomi: i decisivi sopra il punto, le delusioni sotto. Se li' e' occupato si
    // prova di fianco (solo dove nessuna stanghetta passa sotto il nome), poi ci
    // si allontana, con una lineetta che riporta al punto. Chi non ci sta si
    // legge nell'elenco.
    const nomi = etichette([...daNominare]);
    const presi = [...daNominare].map(p => ({ x: X(p.pick), y: Y(p.punti), w: 16, h: 14 }));
    const largo = stretto ? 6.2 : 6.9;
    let fili = '', scritte = '';
    for (const p of daNominare) {
        const su = p.scarto >= 0, t = nomi.get(p), w = t.length * largo + 8;
        const px = X(p.pick), py = Y(p.punti), verso = su ? -1 : 1;
        const dritto = Math.min(Math.max(px, PAD.l + w / 2), W - PAD.r - w / 2);
        const passaSotto = (x, y) => c.righe.some(q => q !== p && acceso(q) && Math.abs(X(q.pick) - x) < w / 2 + 3
            && Y(Math.max(q.punti, q.atteso)) < y + 8 && Y(Math.min(q.punti, q.atteso)) > y - 8);
        const posti = [{ x: dritto, y: py + verso * 16 },
            ...[1, -1].map(d => ({ x: px + d * (w / 2 + 8), y: py, lato: true })),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => ({ x: dritto, y: py + verso * (2 + k * 14), filo: true }))];
        const posto = posti.find(({ x, y, lato }) => y <= H - 30 && y >= PAD.t
            && x - w / 2 >= PAD.l - 1 && x + w / 2 <= W - PAD.r + 1 && !(lato && passaSotto(x, y))
            && !presi.some(q => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < (q.h + 13) / 2));
        if (!posto) continue;
        presi.push({ x: posto.x, y: posto.y, w, h: 13 });
        if (posto.filo) fili += `<line x1="${p1(px)}" x2="${p1(px)}" y1="${p1(py + verso * 8)}" y2="${p1(posto.y - verso * 7)}" class="dv-filo"/>`;
        scritte += `<text x="${p1(posto.x)}" y="${p1(posto.y + 4)}" class="dv-nome" text-anchor="middle">${esc(t)}</text>`;
    }
    // I migliori degli altri anni, col loro anno, dove resta posto
    for (const p of [...passati].sort((a, b) => b.scarto - a.scarto).slice(0, FUORICLASSE)) {
        const t = `${etichette([p]).get(p)} ’${String(p.anno).slice(2)}`, w = t.length * largo + 10;
        const px = X(p.pick), py = Y(p.punti);
        const posto = [{ x: Math.min(Math.max(px, PAD.l + w / 2), W - PAD.r - w / 2), y: py - 11 }, ...[1, -1].map(d => ({ x: px + d * (w / 2 + 6), y: py }))]
            .find(({ x, y }) => y >= PAD.t - 6 && x - w / 2 >= PAD.l - 1 && x + w / 2 <= W - PAD.r + 1
                && !presi.some(q => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < (q.h + 12) / 2));
        if (!posto) continue;
        presi.push({ x: posto.x, y: posto.y, w, h: 12 });
        scritte += `<text x="${p1(posto.x)}" y="${p1(posto.y + 4)}" class="dv-nome dv-nome--ieri" text-anchor="middle">${esc(t)}</text>`;
    }
    s += fili + scritte;
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="dv-svg${ruolo ? ' dv-svg--ruolo' : ''}">${s}</svg>`;
}

/** "103 pts (82 on the bench, 12 for other teams) against 193 expected." */
const resa = (p) => {
    const parti = [[p.panchina, 'on the bench'], [p.altrove, 'for other teams'], [p.liberi, 'between teams']]
        .filter(([v]) => v >= 1).map(([v, t]) => `${n0(v)} ${t}`);
    return `${n0(p.punti)} pts${parti.length ? ` (${parti.join(', ')})` : ''} against ${n0(p.atteso)} expected.`;
};

function elenco(titolo, righe, vuoto, sotto, numero, foto) {
    return `<div><h4 class="dv-h">${titolo}</h4>${righe.length ? `<ul class="dv-lista">${righe.map(p => `
        <li>${foto(p)}<div class="dv-chi"><b>${esc(p.name)}</b> <small>#${p.pick} <span style="color:${p.color}">${esc(p.teamName)}</span></small>
            <p>${sotto(p)}</p></div>${numero(p)}</li>`).join('')}</ul>`
        : `<p class="dv-vuoto">${vuoto}</p>`}</div>`;
}

function squadreHTML(c, ruolo = '') {
    const max = Math.max(...c.perSquadra.flatMap(s => s.fasce.map(Math.abs)), 1);
    const cella = (v) => {
        const w = (Math.abs(v) / max) * 50;
        return `<div class="dv-barra"><i class="${v < 0 ? 'dv-meno' : 'dv-piu'}" style="left:${v < 0 ? 50 - w : 50}%;width:${w}%"></i><u></u></div><em>${segno(v)}</em>`;
    };
    const capi = c.fasce.map(([a, b]) => `Rounds ${a}–${b}`);
    return `<h4 class="dv-h dv-h--sq">Where each team beat the line, and where it fell short${ruolo ? ` · ${ruolo} only` : ''}</h4>
    <div class="dv-sq">
        <div class="dv-sq-r dv-sq-capo"><span></span>${capi.map(t => `<span class="dv-capo">${t}</span>`).join('')}</div>
        ${c.perSquadra.map(s => `<div class="dv-sq-r"><b style="color:${s.color}">${esc(s.name)}<small>${s.record}</small></b>${s.fasce.map((v, i) =>
            `<div class="dv-cella"><small>${capi[i]}</small>${cella(v)}</div>`).join('')}</div>`).join('')}
    </div>`;
}

/** Quello che sta sotto il grafico: segue il ruolo scelto, come i punti. */
function sottoHTML(c, giornate, ruolo, foto) {
    const suo = (p) => !ruolo || p.position === ruolo;
    const male = c.delusioni.filter(suo), bene = c.decisivi.filter(suo);
    const perSquadra = !ruolo ? c.perSquadra : c.perSquadra.map(s => ({
        ...s,
        fasce: c.fasce.map(([a, b]) => c.righe.filter(p => suo(p) && p.teamKey === s.key && p.giro >= a && p.giro <= b).reduce((t, p) => t + p.scarto, 0)),
    }));
    return `<div class="dv-due">
            ${elenco('Early picks that let their team down', male, ruolo ? `No ${ruolo} from the first ${PRIMI} rounds has let his team down.`
                : `No pick from the first ${PRIMI} rounds is far below the line or stuck on the bench.`,
                p => { const m = motivo(p, giornate); return `<span class="dv-tag">${m.etichetta}</span> ${resa(p)} ${m.testo.charAt(0).toUpperCase()}${m.testo.slice(1)}.`; },
                p => `<em class="dv-meno">${segno(p.scarto)}</em>`, foto)}
            ${elenco('Picks that made the difference', bene, ruolo ? `No ${ruolo} among the ${c.decisivi.length} picks that did most to win games.` : 'No drafted starter has won a week yet.',
                p => `Round ${p.giro}. Started ${p.titolare} of ${giornate}, won ${p.vinte} of them${p.strette ? `, ${p.strette} by less than he scored` : ''}. ${segno(p.scarto)} against the line.`,
                p => `<em class="dv-piu">${n0(p.puntiVinte)}<small>pts in wins</small></em>`, foto)}
        </div>
        ${squadreHTML({ ...c, perSquadra }, ruolo)}`;
}

/** Accanto al selettore: quanti del ruolo, quanti sopra, e cosa sono i puntini. */
function contoRuolo(c, ruolo) {
    if (!ruolo) return '';
    const suoi = c.righe.filter(p => p.position === ruolo);
    const prima = c.storia.filter(p => p.position === ruolo), anni = prima.map(p => p.anno);
    return `${suoi.length} ${ruolo} drafted, ${suoi.filter(p => p.scarto >= 0).length} above the line.`
        + (prima.length ? ` The grey dots are the ${prima.length} taken in the other drafts, ${Math.min(...anni)}–${Math.max(...anni)}, with the points they had after the same ${c.giornate} weeks.` : '');
}

let ruoloScelto = '';        // resta cambiando anno, per confrontare le stagioni
let vivo = null;
let attesaResize = null;
if (typeof window !== 'undefined') addEventListener('resize', () => {
    clearTimeout(attesaResize);
    attesaResize = setTimeout(() => {
        const tela = vivo?.el.isConnected && vivo.el.querySelector('.dv-tela');
        if (tela) tela.innerHTML = disegno(vivo.c, tela.clientWidth, vivo.giornate, ruoloScelto);
    }, 150);
});

/**
 * Monta il blocco in `el`. `dati`: scelte, giornate, squadre ({key, name,
 * color, record}, gia' in ordine di classifica); `foto(p)` da' il markup della
 * foto, `idrata(el)` la risolve, `ruoli` e' {ruolo: colore} per il selettore,
 * `squadraDi(nome grezzo)` da' {name, color} alle scelte degli altri anni.
 */
export async function montaDraftValue(el, dati, { foto, idrata, ruoli = {}, squadraDi = (raw) => ({ name: raw, color: '#888' }) } = {}) {
    if (!el) return;
    const curva = await getDraftExpected();
    if (!el.isConnected) return;
    if (!curva) { el.innerHTML = '<p class="an-footnote">Could not load what each pick is expected to return. Reload the page to try again.</p>'; return; }
    const { scelte, giornate, squadre, anno, mancano = [] } = dati;
    const c = contiDraft(scelte, curva, giornate, squadre);
    c.giornate = giornate;
    c.storia = storiaDraft(curva, anno, giornate, c.perGiro, squadraDi);
    const presenti = Object.keys(ruoli).filter(r => c.righe.some(p => p.position === r));
    if (!presenti.includes(ruoloScelto)) ruoloScelto = '';
    const pillola = (r, testo) => `<button type="button" class="an-avg-pill dv-ruolo" data-dv-ruolo="${r}"${r ? ` style="--ruolo:${ruoli[r]}"` : ''}>${testo}</button>`;
    const male = c.delusioni.length, tardi = c.decisivi.filter(p => p.giro > PRIMI).length;
    const risposta = `${male ? `${male} of the first ${c.prime.length} picks ${male === 1 ? 'has' : 'have'} let their team down` : `None of the first ${c.prime.length} picks has let its team down`}; ${
        tardi ? `${tardi} of the ${c.decisivi.length} that did most to win games came after round ${PRIMI}` : `the ones that did most to win games all came in the first ${PRIMI} rounds`}.`;
    el.innerHTML = `
        <p class="an-lead">${risposta}</p>
        <div class="dv-ruoli">
            <div class="an-avg-toggle" role="group" aria-label="Position">${pillola('', 'All')}${presenti.map(r => pillola(r, r)).join('')}</div>
            <span class="dv-conto" aria-live="polite"></span>
        </div>
        <div class="an-chart-legend">
            ${squadre.map(s => `<span class="an-legend-item"><span class="an-legend-key" style="background:${s.color}"></span>${esc(s.name)}</span>`).join('')}
            <span class="an-legend-item"><span class="dv-key-linea"></span>Expected for that pick</span>
        </div>
        <div class="dv-tela"></div>
        <div class="dv-sotto"></div>
        <p class="an-footnote"><b>The points a player scored on any of our four rosters</b> count, starting or on the bench. If he was dropped and
            picked up again, the last 4 weeks before his return count too; what he scored after being dropped for good does not.${mancano.length ? ` The weeks without a team could not be loaded for ${esc(mancano.join(', '))}.` : ''} The line is the median return of each pick and the ones around it, counted the same way, in the ${curva.from}–${curva.to} drafts,
            with the points they really had after ${giornate} weeks: half of those picks did better, half did worse. Let down = first ${PRIMI} rounds, less than half of the line, or at least ${Math.round((1 - PANCHINA) * 100)}% below it while starting no more than half of the weeks for the team that drafted him. Made the difference = the ${DECISIVI} picks above the
            line with the most points as a starter in the weeks their team won. All positions share one line: quarterbacks score the most
            and usually end up above it, tight ends and defenses more often below. Choose a position to compare a player with everyone taken there in the other years.</p>`;
    vivo = { el, c, giornate };
    const tela = el.querySelector('.dv-tela'), sotto = el.querySelector('.dv-sotto');
    const mostra = () => {
        el.querySelectorAll('[data-dv-ruolo]').forEach(b => {
            const si = b.dataset.dvRuolo === ruoloScelto;
            b.classList.toggle('active', si);
            b.setAttribute('aria-pressed', si);
        });
        el.querySelector('.dv-conto').textContent = contoRuolo(c, ruoloScelto);
        tela.innerHTML = disegno(c, tela.clientWidth || 800, giornate, ruoloScelto);
        sotto.innerHTML = sottoHTML(c, giornate, ruoloScelto, foto);
        idrata?.(sotto);
    };
    el.querySelector('.dv-ruoli').addEventListener('click', (e) => {
        const b = e.target.closest('[data-dv-ruolo]');
        if (!b) return;
        // ripremere il ruolo acceso riporta a tutti
        ruoloScelto = b.dataset.dvRuolo === ruoloScelto ? '' : b.dataset.dvRuolo;
        mostra();
    });
    mostra();
}
