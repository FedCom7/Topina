/**
 * Manager DNA — "quest'anno si sta comportando come al solito?"
 *
 * Legge `DNA.current` (la stagione in corso, scritta dal builder FUORI dai due
 * cancelli) e la mette accanto alle stagioni chiuse dello stesso allenatore.
 * Usato dalla vista di lega (quattro pannelli) e dalla pagina allenatore (uno,
 * con tutte le firme).
 *
 * Tre regole:
 *  - **Solo tratti `signature`.** Sono gli unici che la pagina chiama abitudini;
 *    chiedersi se una "non-abitudine" si ripete quest'anno non ha senso.
 *  - **La scala è comune per tratto** a tutti i pannelli: min e max su tutte le
 *    stagioni di tutti e quattro, così due pannelli affiancati si confrontano.
 *  - **Il verdetto guarda il SEGNO**, non il valore: lo z di quest'anno (fra i
 *    quattro di quest'anno) contro quello di carriera. "Sopra la lega come
 *    sempre" è la domanda; il valore assoluto cambia con la piattaforma (dal
 *    2026 si gioca su ESPN) e con le settimane ancora da giocare.
 */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const f1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));

/** I tratti utilizzabili per la stagione in corso, dal più al meno solido. */
export function seasonTraits(DNA) {
    const cur = DNA?.current;
    if (!cur) return [];
    return DNA.traits
        .filter((t) => t.tier === 'signature' && t.testable && t.group !== 'luck')
        .filter((t) => Object.values(cur.managers).some((m) => m.traits[t.id]?.raw != null))
        .sort((a, b) => a.q - b.q);
}

/**
 * Per un allenatore: i tratti da mostrare (prima quelli del suo archetipo, poi
 * le altre firme per |z| di carriera) e il verdetto.
 */
export function seasonRead(DNA, key, max = 5) {
    const cur = DNA?.current;
    const m = DNA?.managers?.[key];
    if (!cur || !m) return null;
    const ok = seasonTraits(DNA);
    const okIds = new Set(ok.map((t) => t.id));
    const arch = (m.archetype?.evidence || []).map((e) => e.trait).filter((id) => okIds.has(id));
    const rest = ok.map((t) => t.id).filter((id) => !arch.includes(id))
        .sort((a, b) => Math.abs(m.traits[b].z || 0) - Math.abs(m.traits[a].z || 0));
    const ids = [...arch, ...rest].slice(0, max)
        .filter((id) => cur.managers[key].traits[id]?.raw != null);

    const rows = ids.map((id) => {
        const t = DNA.traits.find((x) => x.id === id);
        const now = cur.managers[key].traits[id];
        const career = m.traits[id];
        // vicino allo zero (quest'anno o in carriera) il "lato" è un lancio di
        // moneta: niente verdetto su quel tratto, invece di uno a caso
        const same = now.z == null || career.z == null
            || Math.abs(career.z) < 0.25 || Math.abs(now.z) < 0.25
            ? null : Math.sign(now.z) === Math.sign(career.z);
        const past = career.byYear.filter((p) => p.raw != null).map((p) => p.raw);
        const outside = now.below === 0 ? 'low' : now.below === now.nPast ? 'high' : null;
        return { id, t, now, career, same, past, outside, isArch: arch.includes(id) };
    });

    // verdetto sui tratti dell'archetipo se ci sono, altrimenti su tutti
    const base = rows.filter((r) => r.isArch && r.same !== null);
    const pool = base.length ? base : rows.filter((r) => r.same !== null);
    const hit = pool.filter((r) => r.same).length;
    const verdict = !pool.length ? null
        : hit === pool.length ? 'to-type' : hit === 0 ? 'off-type' : 'mixed';
    return { rows, verdict, hit, of: pool.length, onArch: base.length > 0 };
}

export const VERDICT_LABEL = {
    'to-type': 'True to type',
    mixed: 'Partly to type',
    'off-type': 'Out of character',
};

/** Scala comune per tratto: tutte le stagioni chiuse e quella in corso, tutti e quattro. */
function scaleOf(DNA, id) {
    const v = [];
    for (const k of Object.keys(DNA.managers)) {
        for (const p of DNA.managers[k].traits[id].byYear) if (p.raw != null) v.push(p.raw);
        const now = DNA.current.managers[k].traits[id]?.raw;
        if (now != null) v.push(now);
    }
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return { lo, hi: hi > lo ? hi : lo + 1 };
}

/**
 * Le righe di un pannello: etichetta, binario con le sue stagioni chiuse
 * (tacche) e la stagione in corso (pallino), valore a destra.
 */
export function seasonRowsHTML(DNA, read, color) {
    const year = DNA.current.year;
    return read.rows.map((r) => {
        const { lo, hi } = scaleOf(DNA, r.id);
        const x = (v) => `${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`;
        const pmin = Math.min(...r.past);
        const pmax = Math.max(...r.past);
        const ticks = r.career.byYear.filter((p) => p.raw != null).map((p) => `
            <i class="dna-ss-tick" style="left:${x(p.raw)}" title="${p.year}: ${f1(p.raw)}"></i>`).join('');
        const where = r.outside === 'high' ? `above all ${r.now.nPast} of his past seasons`
            : r.outside === 'low' ? `below all ${r.now.nPast} of his past seasons`
                : `higher than ${r.now.below} of his ${r.now.nPast} past seasons`;
        const side = r.same === null ? '' : r.same ? ' · same side of the league as usual'
            : ' · opposite side of the league from usual';
        const tip = `${r.t.label} — ${year}: ${f1(r.now.raw)}, ${where}${side}`;
        return `
        <div class="dna-ss-row${r.same === false ? ' is-off' : ''}">
            <span class="dna-ss-label">${esc(r.t.label)}${r.isArch ? ' <b title="One of the two traits behind his archetype">★</b>' : ''}</span>
            <span class="dna-ss-track" title="${esc(tip)}">
                <i class="dna-ss-range" style="left:${x(pmin)};width:calc(${x(pmax)} - ${x(pmin)})"></i>
                ${ticks}
                <i class="dna-ss-now" style="left:${x(r.now.raw)};background:${color}"></i>
            </span>
            <span class="dna-ss-val">${f1(r.now.raw)}${r.outside ? `<em>${r.outside === 'high' ? '▲' : '▼'}</em>` : ''}</span>
        </div>`;
    }).join('');
}

/** La riga di stato sotto il titolo: quante giornate, cosa è definitivo. */
export function seasonStatusHTML(DNA) {
    const c = DNA.current;
    const reg = c.regularWeeks;
    const played = Math.min(c.weeksPlayed, reg);
    return `${c.year}: the draft is final; the waiver wire is through week ${played} of ${reg}
        ${played < reg ? '(counts like pickups per season are still short of a full year)' : ''}.
        ${c.adp ? '' : `There is no ADP for ${c.year}, so the reach traits are left out.`}`;
}

export const SEASON_LEGEND = `
    <p class="dna-note dna-ss-legend">
        <span><i class="dna-ss-key dna-ss-key--range"></i> range of his closed seasons</span>
        <span><i class="dna-ss-key dna-ss-key--tick"></i> one closed season</span>
        <span><i class="dna-ss-key dna-ss-key--now"></i> this season</span>
        <span>▲▼ outside his own range</span>
        <span>★ archetype trait</span>
        <span class="dna-ss-legend-full">A red label means he is on the other side of the league from his
        usual one; values close to the league average get no verdict. Same scale for each trait
        across the four managers.</span>
    </p>`;
