/**
 * Il campo coi titolari della pagina squadra NFL (dal depth chart, vista
 * dall'alto) e l'etichetta delle settimane di preseason. Nessun fetch proprio:
 * riceve dati già caricati da nfl-team-page.js.
 */

import { playerImageService } from '../services/player-image-service.js?v=537';
import { esc } from '../data/player-search-core.js?v=633';
import { fieldMarker, fieldClipDefs, hydrateFieldPhotos } from '../ui/field-formation.js?v=3';

// ─── Preseason ────────────────────────────────────────────────────────────

/**
 * L'etichetta della settimana in preseason, che NON è il numero che manda ESPN.
 *
 * ESPN numera la preseason da 2: la sua week 1 è la Hall of Fame Game, che
 * esiste solo per le due squadre che la giocano (CAR-ARI nel 2026) e sta nel
 * calendario di tutte e sole quelle. Mostrando `weekNum` crudo, le tre partite
 * di agosto si chiamavano «Wk 2, 3, 4» e la prima settimana sembrava saltata.
 *
 * Il numero giusto ESPN ce l'ha già scritto in `weekText` — «Preseason Week 1»
 * — quindi si legge da lì, che è il dato dichiarato; `weekNum - 1` resta come
 * ripiego se quel testo un domani cambiasse forma. La partita di apertura si
 * riconosce dal suo `weekText` («Hall of Fame Weekend») o dal numero 1, e si
 * chiama «HOF Game»: è una partita a sé, non la prima di una serie.
 */
export function preseasonWeek(g) {
    const txt = g.weekText || '';
    if (/hall of fame/i.test(txt) || g.weekNum === 1) return 'HOF Game';
    const m = txt.match(/week\s*(\d+)/i);
    if (m) return `Wk ${m[1]}`;
    return g.weekNum != null ? `Wk ${Math.max(1, g.weekNum - 1)}` : '';
}

// ─── Campo formazione (depth chart, vista dall'alto) ───────────────────────

// Proiezione lineare pura (vera vista dall'alto, niente omografia/prospettiva).
// Scala non uniforme x/y intenzionale: campo "ritratto" stilizzato per impilare
// attacco/difesa e lasciare spazio ai nomi sotto ogni foto.
// Basso apposta (2026-12): sei file a 77 unita' l'una bastano a disco, nome e ruolo.
const TDF = { W: 53.3, vbW: 460, spanY: 24, vbH: 480, losY: 12.55 };
const tdX = (fx) => (fx / TDF.W) * TDF.vbW;
const tdY = (fy) => (fy / TDF.spanY) * TDF.vbH;

// Template fisso: 11 offense (11 personnel: 5 OL, QB, RB, 3 WR, TE) + 11 difesa (base 4-3).
// Coordinate distanziate (split di linea "aperti") così che disco foto + nome
// sotto non si sovrappongano tra giocatori adiacenti.
const OFFENSE_SLOTS = [
    { key: 'WR1', fx: 5, fy: 14.4, label: 'WR' },
    { key: 'WR3', fx: 11, fy: 18.4, label: 'WR' },
    { key: 'LT', fx: 15, fy: 14.6, label: 'LT' },
    { key: 'LG', fx: 20.6, fy: 14.6, label: 'LG' },
    { key: 'C', fx: 26.65, fy: 14.6, label: 'C' },
    { key: 'RG', fx: 32.7, fy: 14.6, label: 'RG' },
    { key: 'RT', fx: 38.3, fy: 14.6, label: 'RT' },
    { key: 'TE', fx: 44, fy: 14.6, label: 'TE' },
    { key: 'WR2', fx: 48, fy: 18.4, label: 'WR' },
    { key: 'QB', fx: 26.65, fy: 18.4, label: 'QB' },
    { key: 'RB', fx: 19.6, fy: 21.2, label: 'RB' },
];
// Secondario e safety sono uguali nei due fronti: definiti una volta sola.
const BACK_SEVEN_TAIL = [
    { key: 'CBL', fx: 4.4, fy: 5.4, label: 'CB' },
    { key: 'CBR', fx: 48.9, fy: 5.4, label: 'CB' },
    { key: 'FS', fx: 20, fy: 2.4, label: 'FS' },
    { key: 'SS', fx: 33.3, fy: 2.4, label: 'SS' },
];
const DEFENSE_SLOTS_43 = [
    { key: 'LE', fx: 15, fy: 10.4, label: 'DE' },
    { key: 'DT1', fx: 22, fy: 10.4, label: 'DT' },
    { key: 'DT2', fx: 31.3, fy: 10.4, label: 'DT' },
    { key: 'RE', fx: 38.3, fy: 10.4, label: 'DE' },
    { key: 'WLB', fx: 17.5, fy: 6.5, label: 'LB' },
    { key: 'MLB', fx: 26.65, fy: 6.5, label: 'LB' },
    { key: 'SLB', fx: 35.8, fy: 6.5, label: 'LB' },
    ...BACK_SEVEN_TAIL,
];
// Fronte 3-4 (20 squadre su 32 secondo ESPN): tre uomini sulla linea, i due
// outside linebacker larghi e vicini alla linea, i due inside al centro.
const DEFENSE_SLOTS_34 = [
    { key: 'LE', fx: 18.65, fy: 10.4, label: 'DE' },
    { key: 'NT', fx: 26.65, fy: 10.4, label: 'NT' },
    { key: 'RE', fx: 34.65, fy: 10.4, label: 'DE' },
    { key: 'WLB', fx: 10.5, fy: 9.2, label: 'OLB' },
    { key: 'SLB', fx: 42.8, fy: 9.2, label: 'OLB' },
    { key: 'LILB', fx: 22, fy: 6.5, label: 'ILB' },
    { key: 'RILB', fx: 31.3, fy: 6.5, label: 'ILB' },
    ...BACK_SEVEN_TAIL,
];

const _norm = (s) => (s || '').toUpperCase();

/**
 * Primi `count` giocatori (dedup per nome) dai gruppi depth-chart il cui `pos`
 * matcha uno dei pattern, in ordine di pattern.
 *
 * Scansione per LIVELLO di profondità, non gruppo per gruppo: prima i titolari
 * (indice 0) di tutti i gruppi che matchano, poi le seconde scelte, e così via.
 * Il depth chart ESPN ha un gruppo per LATO (LCB/RCB, LDE/RDE, WLB/SLB…), quindi
 * scendendo dentro il primo gruppo si finirebbe per schierare il titolare e la
 * sua riserva lasciando fuori il titolare dell'altro lato.
 */
function _pickFrom(groups, patterns, count, used) {
    const out = [];
    if (count <= 0) return out;
    const maxDepth = Math.max(0, ...groups.map(g => (g.players || []).length));
    for (let d = 0; d < maxDepth; d++) {
        for (const re of patterns) {
            for (const grp of groups) {
                if (!re.test(_norm(grp.pos))) continue;
                const pl = (grp.players || [])[d];
                if (!pl || used.has(pl.name)) continue;
                out.push(pl);
                used.add(pl.name);
                if (out.length >= count) return out;
            }
        }
    }
    return out;
}

/**
 * Mappa i gruppi generici del depth chart (getTeamDepthChart) sul template
 * fisso 11+11. Tollerante alle diverse fonti/etichette osservate:
 * - nflverse (stagioni passate / fallback): etichette semplici (DE, DT, OLB,
 *   ILB, CB, FS, SS, ...);
 * - ESPN live (stagione corrente): etichette con lato (LDE/RDE, LDT/RDT,
 *   WLB/MLB/SLB, LCB/RCB, ...), verificate sull'endpoint reale /depthcharts.
 * Ogni gruppo prova prima i pattern più specifici poi quelli generici; un
 *'ultimo giro raccoglie qualunque giocatore avanzato dello stesso lato per
 * riempire gli slot ancora vuoti, così la formazione mostra sempre 11+11
 * titolari quando il depth chart ne contiene abbastanza (quasi sempre).
 */
function buildFormationSlots(depthChart) {
    const offense = depthChart?.offense || [];
    const defense = depthChart?.defense || [];
    const usedOff = new Set(), usedDef = new Set();

    const qb = _pickFrom(offense, [/^QB$/], 1, usedOff);
    const rb = _pickFrom(offense, [/^RB$/, /^FB$/], 1, usedOff);
    const wr = _pickFrom(offense, [/^WR/], 3, usedOff);
    const te = _pickFrom(offense, [/^TE/], 1, usedOff);
    const lt = _pickFrom(offense, [/^LT$/, /^T$/, /^OT$/, /^OL$/], 1, usedOff);
    const rt = _pickFrom(offense, [/^RT$/, /^T$/, /^OT$/, /^OL$/], 1, usedOff);
    const lg = _pickFrom(offense, [/^LG$/, /^G$/, /^OG$/, /^OL$/], 1, usedOff);
    const rg = _pickFrom(offense, [/^RG$/, /^G$/, /^OG$/, /^OL$/], 1, usedOff);
    const c = _pickFrom(offense, [/^C$/, /^OL$/], 1, usedOff);
    const offAssign = {
        QB: qb[0], RB: rb[0], WR1: wr[0], WR2: wr[1], WR3: wr[2], TE: te[0],
        LT: lt[0], LG: lg[0], C: c[0], RG: rg[0], RT: rt[0],
    };
    _fillRemaining(offense, OFFENSE_SLOTS, offAssign, usedOff);

    // Il fronte lo dichiara ESPN ("Base 3-4 D"/"Base 4-3 D"); senza dichiarazione
    // (nflverse, stagioni passate) resta il 4-3, che ha le etichette generiche.
    const is34 = depthChart?.scheme === '3-4';
    const defSlots = is34 ? DEFENSE_SLOTS_34 : DEFENSE_SLOTS_43;

    const de = _pickFrom(defense, [/^(DE|EDGE|LDE|RDE)$/, /^DL$/], 2, usedDef);
    const dt = _pickFrom(defense, [/^(DT|NT|LDT|RDT)$/, /^DL$/], is34 ? 1 : 2, usedDef);
    // Dentro: MLB nel 4-3, LILB/RILB nel 3-4 (etichette ESPN col lato).
    const lbMid = _pickFrom(defense, [/^(ILB|MLB|MIKE|LILB|RILB)$/], is34 ? 2 : 1, usedDef);
    const lbOut = _pickFrom(defense, [/^(OLB|WLB|SLB|WILL|SAM)$/], 2, usedDef);
    // Etichetta generica "LB" (nflverse) o rosa corta: riempio i posti rimasti.
    const midNeed = (is34 ? 2 : 1) - lbMid.length, outNeed = 2 - lbOut.length;
    const lbFill = _pickFrom(defense, [/^LB$/], Math.max(0, midNeed + outNeed), usedDef);
    const lbInside = lbMid.concat(lbFill.slice(0, Math.max(0, midNeed)));
    const lbOutside = lbOut.concat(lbFill.slice(Math.max(0, midNeed)));
    const cb = _pickFrom(defense, [/^(CB|LCB|RCB)$/], 2, usedDef);
    const cbFill = _pickFrom(defense, [/^(DB|NB)$/], Math.max(0, 2 - cb.length), usedDef);
    const cbAll = cb.concat(cbFill);
    const fs = _pickFrom(defense, [/^FS$/], 1, usedDef);
    const ss = _pickFrom(defense, [/^SS$/], 1, usedDef);
    const sFill = _pickFrom(defense, [/^(S|DB|NB)$/], (fs.length ? 0 : 1) + (ss.length ? 0 : 1), usedDef);
    let sIdx = 0;
    const defAssign = is34
        ? {
            LE: de[0], RE: de[1], NT: dt[0],
            LILB: lbInside[0], RILB: lbInside[1], WLB: lbOutside[0], SLB: lbOutside[1],
            CBL: cbAll[0], CBR: cbAll[1],
            FS: fs[0] || sFill[sIdx++], SS: ss[0] || sFill[sIdx++],
        }
        : {
            LE: de[0], RE: de[1], DT1: dt[0], DT2: dt[1],
            MLB: lbInside[0], WLB: lbOutside[0], SLB: lbOutside[1],
            CBL: cbAll[0], CBR: cbAll[1],
            FS: fs[0] || sFill[sIdx++], SS: ss[0] || sFill[sIdx++],
        };
    _fillRemaining(defense, defSlots, defAssign, usedDef);
    return { offAssign, defAssign, defSlots, scheme: is34 ? '3-4' : '4-3' };
}

/** Ultimo giro: qualunque slot ancora senza giocatore viene riempito con il primo titolare avanzato dello stesso lato (dedup già garantito da `used`). */
function _fillRemaining(groups, slots, assign, used) {
    for (const slot of slots) {
        if (assign[slot.key]) continue;
        const leftover = _pickFrom(groups, [/./], 1, used);
        if (leftover[0]) assign[slot.key] = leftover[0];
    }
}

// Numero yard stile NFL: 2 cifre "a cavallo" della linea (la yard line passa in
// mezzo), ruotate di 90° e leggibili dalla linea laterale più vicina (i due lati
// sono specchiati, come su un campo vero). Il "40" ha una freccia verso la
// endzone più vicina (endDir: -1 = verso l'alto, +1 = verso il basso; il 50 no).
function _yardNumber(fx, fy, num, endDir) {
    const x = tdX(fx), y = tdY(fy);
    const rot = fx < TDF.W / 2 ? 90 : -90;   // sinistra e destra specchiati
    const gap = 12;                          // semi-distanza cifre attorno alla linea (la yard line passa in mezzo)
    const d1 = num[0], d2 = num[1];
    // La yard line passa tra le due cifre; le cifre sopra/sotto la linea si
    // scambiano tra i due lati così il numero resta leggibile dalla propria
    // linea laterale (i due lati sono specchiati, come su un campo vero).
    const near = rot === 90 ? d1 : d2, far = rot === 90 ? d2 : d1;
    let s = `
        <text x="${x.toFixed(1)}" y="${(y - gap).toFixed(1)}" class="nfl-fd2-num" text-anchor="middle" dominant-baseline="central" transform="rotate(${rot} ${x.toFixed(1)} ${(y - gap).toFixed(1)})">${near}</text>
        <text x="${x.toFixed(1)}" y="${(y + gap).toFixed(1)}" class="nfl-fd2-num" text-anchor="middle" dominant-baseline="central" transform="rotate(${rot} ${x.toFixed(1)} ${(y + gap).toFixed(1)})">${far}</text>`;
    if (endDir) {
        // Freccia adiacente al top del numero, verso la endzone. Proporzioni da
        // regolamento NFL: lati lunghi 36" / base 18" → rapporto lato:base ≈ 2:1.
        const baseY = y + endDir * 28;        // base appena oltre il bordo goalward del numero
        const halfBase = 4;                   // base 8px
        const tipY = baseY + endDir * 15;     // altezza → lati ≈ √(4²+15²) ≈ 15.5 ≈ 2× base
        s += `<path d="M ${(x - halfBase).toFixed(1)} ${baseY.toFixed(1)} L ${(x + halfBase).toFixed(1)} ${baseY.toFixed(1)} L ${x.toFixed(1)} ${tipY.toFixed(1)} Z" class="nfl-fd2-arrow"/>`;
    }
    return s;
}

// Righe stile football americano: linee bianche ogni 5 yard, numeri (40·50·40)
// ogni 10 yard vicino a entrambe le linee laterali, hash mark centrali ogni yard.
function _fieldMarkings() {
    let s = '';
    // Bande "erba tagliata" alternate ogni 5 yard.
    for (let fy = 0; fy < TDF.spanY; fy += 5) {
        if (((fy / 5) | 0) % 2 === 0) continue;
        s += `<rect x="0" y="${tdY(fy).toFixed(1)}" width="${TDF.vbW}" height="${(tdY(Math.min(fy + 5, TDF.spanY)) - tdY(fy)).toFixed(1)}" class="nfl-fd2-band"/>`;
    }
    // Linee yard ogni 5 (a fy 2,7,12,17,22 così il midfield "50" cade al centro).
    for (let fy = 2; fy <= 22; fy += 5) {
        const y = tdY(fy);
        s += `<line x1="0" y1="${y.toFixed(1)}" x2="${TDF.vbW}" y2="${y.toFixed(1)}" class="nfl-fd2-yl"/>`;
    }
    // Numeri: 40 in alto (freccia su), 50 al centro (no freccia), 40 in basso (freccia giù).
    // A ~9 yд dalla linea laterale (regolamento: tops dei numeri 9 yd dal bordo).
    for (const [fy, num, endDir] of [[2, '40', -1], [12, '50', 0], [22, '40', 1]]) {
        s += _yardNumber(9, fy, num, endDir);
        s += _yardNumber(44.3, fy, num, endDir);
    }
    // Hash mark ogni yard su due colonne centrali (NFL: 6,17 yd dal centro) + tacche a bordo campo.
    for (let fy = 1; fy < TDF.spanY; fy++) {
        const y = tdY(fy);
        for (const hx of [23.58, 29.72]) {
            const x = tdX(hx);
            s += `<line x1="${(x - 2).toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + 2).toFixed(1)}" y2="${y.toFixed(1)}" class="nfl-fd2-hash"/>`;
        }
        s += `<line x1="0" y1="${y.toFixed(1)}" x2="6" y2="${y.toFixed(1)}" class="nfl-fd2-hash"/>`;
        s += `<line x1="${(TDF.vbW - 6).toFixed(1)}" y1="${y.toFixed(1)}" x2="${TDF.vbW}" y2="${y.toFixed(1)}" class="nfl-fd2-hash"/>`;
    }
    return s;
}

function _playerMarker({ fx, fy, label, player, side, abbr, year }) {
    const s = stato(player), segno = s ? `<g class="nfl-fd-stato is-${s.k}" transform="translate(${(tdX(fx) + 17).toFixed(1)},${(tdY(fy) - 13).toFixed(1)})"><title>${s.dice}</title><rect x="-${s.a.length * 3.4 + 4}" y="-7" width="${s.a.length * 6.8 + 8}" height="14" rx="7"/><text y="3.6" text-anchor="middle">${s.a}</text></g>` : '';
    return fieldMarker({ x: tdX(fx), y: tdY(fy), label, player, side, abbr, year, clipId: 'nfl-fd-clip' }) + segno;
}

/** Chi e' fuori (rosso) e chi e' in dubbio (giallo), solo dal depth chart di oggi. */
function stato(p) {
    const s = String(p?.injury?.status || ''), a = String(p?.injury?.abbr || '');
    if (!s && !a) return null;
    if (/question|day/i.test(s) || a === 'Q') return { k: 'dubbio', a: 'Q', dice: 'Questionable' };
    if (/doubt/i.test(s) || a === 'D') return { k: 'dubbio', a: 'D', dice: 'Doubtful' };
    return /probable|active/i.test(s) && !/inactive/i.test(s) ? null : { k: 'fuori', a: /injured|^ir/i.test(s) || a === 'IR' ? 'IR' : 'OUT', dice: 'Out' };
}

/** Fra i 22 disegnati in campo: i nomi di chi e' fuori e di chi e' in dubbio. */
export function titolariFermi(depthChart) {
    const v = { fuori: [], dubbi: [] };
    if (!depthChart || depthChart.source === 'build') return v;
    const { offAssign, defAssign } = buildFormationSlots(depthChart);
    for (const p of [...Object.values(offAssign), ...Object.values(defAssign)]) { const s = stato(p); if (s) v[s.k === 'fuori' ? 'fuori' : 'dubbi'].push(p.name); }
    return v;
}

/** Campo vista dall'alto con attacco/difesa titolari schierati (template 11 personnel / 4-3 base). */
export function formationFieldBlock(depthChart, abbr, year) {
    if (!depthChart || (!depthChart.offense?.length && !depthChart.defense?.length)) {
        return `
        <section class="pm-block pp-block nfl-home-field">
            <span class="mc-kicker">Starting lineup</span>
            <div class="empty-state" style="padding:20px 0"><p class="empty-state-text">Depth chart not available for this season.</p></div>
        </section>`;
    }
    const { offAssign, defAssign, defSlots, scheme } = buildFormationSlots(depthChart);
    const marker = (slot, assign, side) => _playerMarker({ fx: slot.fx, fy: slot.fy, label: slot.label, player: assign[slot.key], side, abbr, year });
    const offMarkers = OFFENSE_SLOTS.map(s => marker(s, offAssign, 'off')).join('');
    const defMarkers = defSlots.map(s => marker(s, defAssign, 'def')).join('');
    const losY = tdY(TDF.losY), F = titolariFermi(depthChart);
    const fermi = [F.fuori.length && `<b>Out:</b> ${F.fuori.map(esc).join(', ')}.`, F.dubbi.length && `<b>In doubt:</b> ${F.dubbi.map(esc).join(', ')}.`].filter(Boolean).map(t => `${t} `).join('');
    return `
    <section class="pm-block pp-block nfl-home-field">
        <div class="nfl-fd2" data-fd2>
            <svg class="nfl-fd2-svg" viewBox="0 0 ${TDF.vbW} ${TDF.vbH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Starting lineup, top-down view">
                <defs>${fieldClipDefs('nfl-fd-clip')}</defs>
                <rect x="0" y="0" width="${TDF.vbW}" height="${TDF.vbH}" class="nfl-fd2-turf"/>
                ${_fieldMarkings()}
                <line x1="0" y1="${losY.toFixed(1)}" x2="${TDF.vbW}" y2="${losY.toFixed(1)}" class="nfl-fd2-los"/>
                <text x="10" y="16" class="nfl-fd2-side-lbl">DEFENSE</text>
                <text x="10" y="${TDF.vbH - 8}" class="nfl-fd2-side-lbl">OFFENSE</text>
                ${defMarkers}${offMarkers}
            </svg>
        </div>
        <p class="pm-note">${fermi}Starters from the depth chart: three-receiver offense, base ${scheme} defense.</p>
    </section>`;
}

/** Idrata le foto (elementi SVG &lt;image&gt;: si aggiorna l'attributo href, non .src). */
export function hydrateFormationPhotos(section) {
    hydrateFieldPhotos(section, playerImageService);
}
