/**
 * Manager DNA — vista di lega (#managerdna).
 *
 * Come drafta e come si muove sul mercato ciascun allenatore, e soprattutto
 * QUALI di quelle tendenze reggono a un test e quali no.
 *
 * Due regole che questa pagina non può violare:
 *
 *  - **Niente lettere.** Il voto resta una cosa sola sul sito, il verdetto
 *    delle Pagelle. Qui non arriva nemmeno il dato: il JSON non contiene
 *    `letter`/`score`/`grade` (vedi js/data/manager-dna.js), quindi la regola
 *    regge per costruzione e non per disciplina.
 *  - **Un tratto vale come "abitudine" solo se è `signature`.** Gli altri si
 *    mostrano — sono comunque la descrizione di cosa è successo — ma come
 *    numeri, mai come frasi. Chi aggiunge prosa a un tratto `differs` o
 *    `noise` sta dicendo al lettore una cosa che i dati non sostengono.
 *
 * "Nessuna firma" è un esito legittimo e va disegnato bene: con 105 pick a
 * testa è probabile, e infatti capita a uno dei quattro.
 */

import { getManagerDNA, CONFIDENCE_LABEL, CONFIDENCE_NOTE } from '../data/manager-dna.js?v=3';
import { stripPlot } from '../ui/strip-plot.js?v=8';
import { seasonRead, seasonRowsHTML, seasonStatusHTML, SEASON_LEGEND, VERDICT_LABEL } from '../ui/dna-season.js?v=2';
import { dumbbell, scatter, multiLine, inkFor } from '../ui/charts.js?v=15';
import { pickDropdownHTML, bindPickDropdown } from '../ui/dropdown-pick.js?v=2';
import { TEAMS } from './team.js?v=957';
import { TEAM_LOGO_SCALE } from '../data/team-config.js?v=539';

const KEYS = ['capi', 'lasers', 'oscurus', 'sommo'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const f1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));
const f0 = (v) => (v == null ? '—' : String(Math.round(v)));
const sig = (z) => (z == null ? '—' : `${z >= 0 ? '+' : ''}${z.toFixed(1)}σ`);
/** "seven", "eight"… : le stagioni chiuse si contano, non si scrivono a mano */
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const nWord = (n) => NUM[n] || String(n);
const years = () => nWord(DNA.seasons.length);

let loaded = false;
let DNA = null;
let trendTrait = 'moves';

export async function initManagerDna() {
    if (loaded) return;
    loaded = true;
    const host = document.getElementById('dna-content');
    if (!host) return;

    DNA = await getManagerDNA();
    if (!DNA) {
        host.innerHTML = `
        <div class="empty-state">
            <p class="empty-state-text">Manager DNA isn't built yet. Run
            <code>npm run build-manager-dna</code> to generate it.</p>
        </div>`;
        return;
    }
    render(host);
}

// ─── helper comuni ───────────────────────────────────────────────────────────

const traitById = (id) => DNA.traits.find((t) => t.id === id);
const rowsFor = (ids) => ids.map((id) => {
    const t = traitById(id);
    if (!t) return null;
    return {
        label: t.label,
        tier: t.tier,
        points: KEYS.map((k) => ({
            key: k, name: TEAMS[k].name, color: TEAMS[k].color,
            z: t.z[k], raw: DNA.managers[k].traits[id].raw,
        })),
    };
}).filter(Boolean);

/** Gli id dei tratti di un gruppo, dal più al meno significativo. */
const idsOfGroup = (group, tiers = null) => DNA.traits
    .filter((t) => t.group === group && (!tiers || tiers.includes(t.tier)))
    .sort((a, b) => a.q - b.q)
    .map((t) => t.id);

function card(kicker, title, sub, body, extra = '') {
    if (!body) return '';
    return `
    <div class="mosaic-card mc-wide dna-card mc-in ${extra}">
        <span class="mc-kicker">${esc(kicker)}</span>
        <h2 class="mc-title">${title}</h2>
        ${sub ? `<p class="dna-card-sub">${sub}</p>` : ''}
        ${body}
    </div>`;
}

// ─── 1. le quattro firme ─────────────────────────────────────────────────────

function signatureCards() {
    const cards = KEYS.map((k) => {
        const m = DNA.managers[k];
        const t = TEAMS[k];
        const a = m.archetype;
        const chips = a
            ? a.evidence.map((e) => {
                const def = traitById(e.trait);
                const raw = m.traits[e.trait].raw;
                return `<span class="dna-chip"><b>${sig(e.z)}</b> ${esc(def.label)}
                        <i>${f1(raw)}</i></span>`;
            }).join('')
            : '';
        return `
        <a class="mosaic-card dna-mgr mc-in" href="#managerdna/${k}"
           style="--team-color:${t.color};--card-glow:${t.color};--logo-scale:${TEAM_LOGO_SCALE[k] || 1}">
            <img class="mc-watermark" src="${t.logo}" alt="" aria-hidden="true">
            <span class="mc-kicker">${esc(t.name)}</span>
            <h3 class="mc-title dna-mgr-title">${a ? esc(a.label) : '—'}</h3>
            ${a ? `<span class="dna-conf dna-conf--${a.confidence}"
                     title="${esc(CONFIDENCE_NOTE[a.confidence])}">${esc(CONFIDENCE_LABEL[a.confidence])}</span>` : ''}
            <p class="dna-mgr-blurb">${a ? esc(a.blurb) : ''}</p>
            ${chips ? `<div class="dna-chips">${chips}</div>` : ''}
            <div class="dna-mgr-foot">
                <span><b>${m.nPicks}</b> picks</span>
                <span><b>${m.nMoves}</b> pickups</span>
                <span><b>${m.nSeasons}</b> seasons</span>
            </div>
        </a>`;
    }).join('');
    return `<div class="dna-mgr-grid">${cards}</div>`;
}

// ─── 2. dove differiscono, e se è vero ───────────────────────────────────────

function stripCard(kicker, title, sub, ids) {
    const rows = rowsFor(ids);
    if (!rows.length) return '';
    return card(kicker, title, sub, stripPlot(rows, {
        band: DNA.test.zCritFWER,
        fmtRaw: (v) => f1(v),
    }) + legendaTier());
}

function legendaTier() {
    return `
    <div class="dna-legend">
        <span class="dna-tier-signature">signature</span> — differs and repeats ·
        <span class="dna-tier-differs">differs</span> — but does not repeat from year to year ·
        <span class="dna-tier-noise">noise</span> — within chance
        <span class="dna-legend-dots">${KEYS.map((k) => `
            <i style="background:${inkFor(TEAMS[k].color)}"></i>${esc(TEAMS[k].name)}`).join('')}</span>
    </div>`;
}

// ─── 3. evoluzione ───────────────────────────────────────────────────────────

function trendCard() {
    const candidates = DNA.traits
        .filter((t) => t.testable && t.tier === 'signature')
        .sort((a, b) => a.q - b.q);
    if (!candidates.length) return '';
    if (!candidates.some((t) => t.id === trendTrait)) trendTrait = candidates[0].id;
    const idx = candidates.findIndex((t) => t.id === trendTrait);
    const dd = pickDropdownHTML('dnaTrait', candidates.map((t) => ({ label: t.label, value: t.id })), idx);

    return card(
        'How they changed',
        'Season by season',
        'Signatures are not snapshots: this shows whether a tendency was always there or arrived at some point.',
        `<div class="pick-row dna-pickrow" id="dna-trend-pick">${dd}</div>
         <div id="dna-trend-chart">${trendChart()}</div>`,
    );
}

function trendChart() {
    const t = traitById(trendTrait);
    if (!t) return '';
    const series = KEYS.map((k) => ({
        name: TEAMS[k].name,
        color: inkFor(TEAMS[k].color),
        values: DNA.managers[k].traits[trendTrait].byYear
            .filter((p) => p.raw != null)
            .map((p) => ({ x: p.year, y: p.raw, tip: `${TEAMS[k].name} ${p.year}: ${f1(p.raw)}` })),
    })).filter((s) => s.values.length > 1);
    if (!series.length) return '<p class="dna-note">Not enough seasons for this trait.</p>';
    return multiLine(series, {
        points: true,
        xTicks: DNA.seasons.map((y) => ({ x: +y, label: y })),
        yFmt: (v) => f1(v),
    }) + `<p class="dna-note">${esc(t.label)} — raw value, not normalized. Closed seasons only.</p>`;
}

// ─── 4. il mercato durante l'anno ────────────────────────────────────────────

function volumeVsQualityCard() {
    const mv = traitById('moves');
    const pa = traitById('ptsPerAdd');
    if (!mv || !pa) return '';
    const pts = KEYS.map((k) => ({
        x: DNA.managers[k].traits.moves.raw,
        y: DNA.managers[k].traits.ptsPerAdd.raw,
        color: inkFor(TEAMS[k].color),
        label: TEAMS[k].name,
        tip: `${TEAMS[k].name}: ${f1(DNA.managers[k].traits.moves.raw)} pickups a season, `
            + `${f1(DNA.managers[k].traits.ptsPerAdd.raw)} starter points per pickup`,
    }));
    // il più a destra mette il nome nel margine: a sinistra cadeva sul nome
    // del vicino e sulla curva, che finisce proprio lì
    pts.reduce((a, p) => (p.x > a.x ? p : a)).labelSide = 'right';
    // iso-raccolto: le combinazioni (movimenti × punti per acquisto) che danno
    // lo stesso totale di punti. Serve a mostrare che due strade opposte
    // arrivano quasi allo stesso posto — senza, il grafico sembra dire che
    // muoversi poco è meglio.
    const totale = pts.reduce((a, p) => a + p.x * p.y, 0) / pts.length;
    const xs = pts.map((p) => p.x);
    const curve = [];
    for (let x = Math.min(...xs) * 0.85; x <= Math.max(...xs) * 1.1; x += 0.5) {
        curve.push({ x, y: totale / x });
    }
    // chi raccoglie di più e chi di meno, dal file: la frase non si scrive a mano
    const per = KEYS.map((k) => ({ k, tot: DNA.managers[k].traits.moves.raw * DNA.managers[k].traits.ptsPerAdd.raw }))
        .sort((a, b) => b.tot - a.tot);
    const spread = per[0].tot ? (per[0].tot - per[per.length - 1].tot) / per[0].tot : 0;
    return card(
        'The trade-off',
        'Volume against quality',
        `Whoever moves less picks better; whoever moves more harvests more. The curve is the league's
         average harvest: above it, a manager got more starter points from the wire than average,
         however he got there. ${pa.tier === 'signature' ? '' : `Points per pickup is not a habit (it
         does not repeat from year to year), so read the vertical axis as what happened, not as skill.`}
         Most harvested: <b>${esc(TEAMS[per[0].k].name)}</b> (${f0(per[0].tot)} a season); least:
         <b>${esc(TEAMS[per[per.length - 1].k].name)}</b> (${f0(per[per.length - 1].tot)}),
         ${Math.round(spread * 100)}% less.`,
        scatter(pts, {
            curve, curveLabel: 'same harvest', curveLabelAt: 'start',
            xLabel: 'Pickups per season', yLabel: 'Starter points per pickup',
            xFmt: (v) => f1(v), yFmt: (v) => String(Math.round(v)),
        }),
    );
}

function bridgeCard() {
    const ids = ['repeatConsec', 'holdDraftW8', 'moves'];
    if (!ids.every((id) => traitById(id)?.tier === 'signature')) return '';
    const rows = rowsFor(ids);
    const lead = KEYS.map((k) => ({
        k, z: (DNA.managers[k].traits.repeatConsec.z || 0) + (DNA.managers[k].traits.holdDraftW8.z || 0)
            - (DNA.managers[k].traits.moves.z || 0),
    })).sort((a, b) => b.z - a.z);
    const top = TEAMS[lead[0].k].name;
    const bottom = TEAMS[lead[lead.length - 1].k].name;

    return card(
        'The bridge between draft and season',
        'Sticking with your own players is one thing',
        `Two draft traits and one waiver trait, all three signatures, describe the same behaviour.
         <b>${esc(top)}</b> redrafts his players, keeps them on the roster and barely moves;
         <b>${esc(bottom)}</b> sits at the other end on all three. These are not three tendencies but one
         disposition seen from two sides, on independent data — the only claim on this page backed by
         two different sources.`,
        stripPlot(rows, { band: DNA.test.zCritFWER, fmtRaw: (v) => f1(v) }),
    );
}

// ─── 5. fortuna ──────────────────────────────────────────────────────────────

function luckCard() {
    const ids = idsOfGroup('luck');
    if (!ids.length) return '';
    const blocchi = ['lateHit', 'injWeeks'].map((id) => {
        const t = traitById(id);
        if (!t) return '';
        const rows = KEYS.map((k) => ({
            label: TEAMS[k].name,
            a: DNA.managers[k].traits[id].raw,
            b: 0,
            tip: TEAMS[k].name,
        }));
        const media = rows.reduce((a, r) => a + (r.a || 0), 0) / rows.length;
        for (const r of rows) r.b = media;
        const verdetto = t.tier === 'signature'
            ? 'This repeats from year to year: it is a quality, not chance.'
            : `It does not repeat the next year (r ${t.persistR == null ? '—' : t.persistR.toFixed(2)}). It is luck.`;
        return `
        <h3 class="dna-sub">${esc(t.label)}</h3>
        ${dumbbell(rows, {
            a: { name: 'Manager', color: 'var(--accent-amber)' },
            b: { name: 'League average', color: 'var(--text-muted)' },
            fmt: (v) => f1(v),
        })}
        <p class="dna-verdict ${t.tier === 'signature' ? 'is-skill' : 'is-luck'}">${esc(verdetto)}</p>`;
    }).join('');

    const ripete = ['lateHit', 'injWeeks'].filter((id) => traitById(id)?.tier === 'signature');
    return card(
        'Luck',
        'Late hits and staying healthy',
        'The two things the league brags and complains about most: the twelfth-round hit and the '
        + 'injuries. The differences are there, and they are large. '
        + (ripete.length
            ? `${ripete.map((id) => esc(traitById(id).label)).join(' and ')} <b>does repeat</b> from one
               year to the next, so there it is more than luck.`
            : 'But neither of them <b>repeats</b> from one year to the next — and a quality that does '
              + 'not repeat is not a quality.'),
        blocchi + stripPlot(rowsFor(ids), { band: DNA.test.zCritFWER, fmtRaw: (v) => f1(v) }),
    );
}

// ─── 6. metodo ───────────────────────────────────────────────────────────────

function methodCard() {
    const c = DNA.coverage;
    const k = c.movesByKind;
    const sigs = DNA.traits.filter((t) => t.tier === 'signature').length;
    return `
    <div class="mosaic-card mc-wide dna-card dna-method mc-in">
        <span class="mc-kicker">How it is tested</span>
        <h2 class="mc-title">Two gates, not one</h2>
        <p class="dna-card-sub">
            A trait becomes a "habit" only if it passes <b>both</b>. Of ${DNA.traits.length}
            traits tested, ${sigs} pass.
        </p>
        <ol class="dna-method-list">
            <li><b>Difference</b> — do the managers differ more than chance would make them?
                ${DNA.test.B} label shuffles, then a Benjamini-Hochberg correction at
                q ≤ ${DNA.test.fdrQ} over the whole family at once. Two different nulls: draft traits
                are shuffled <i>within the round</i> (in a four-team snake every manager has exactly one
                pick per round, and shuffling freely would inflate every timing trait), waiver traits
                <i>within the season</i>.</li>
            <li><b>Persistence</b> — does the value repeat the next year? Autocorrelation between
                consecutive seasons. This is the gate that separates an identity from luck: late hits
                and injuries pass the first gate and fail the second.</li>
        </ol>
        <p class="dna-note">
            Coverage: ${c.picks} picks (${c.adpMatched} with ADP, ${c.rosterMatched} with NFL bio data,
            ${c.ptsMatched} with season points) and ${c.moves} roster moves: ${k.clean} real pickups
            from the wire, ${k.boomerang} re-adds of players he already had (IR, byes) and
            ${k.trade} trades. Waiver traits count real pickups only: without the split, whoever parks
            injured players would look hyperactive.
        </p>
        <p class="dna-note">
            Season points are rebuilt from the league box scores (starters <i>and</i> bench) plus the
            weeks spent as a free agent. The "scored like a first-round pick" bar is internal to each
            season — the median points of the picks in rounds 1-4 — so the ${years()} seasons compare
            without having to trust a projection.
        </p>
        <p class="dna-note">
            Known limits: shuffling within the round does not keep the order <i>inside</i> the round.
            And with ${DNA.seasons.length} seasons the test only sees wide differences: inside the
            chance band (±${DNA.test.zCritFWER.toFixed(2)}σ) nothing can be said either way.
            ${DNA.current ? `The ${DNA.current.year} season is not in the tests until it is closed: an
            unfinished season must not be able to change a manager's identity in November.` : ''}
        </p>
        <p class="dna-note">
            This page measures <b>behaviour</b>, not the quality of single picks: that judgment lives in
            the <a href="#draftgrades">Draft Grades</a>, and stays there.
        </p>
    </div>`;
}

// ─── 0. la stagione in corso ─────────────────────────────────────────────────

/** quota di tratti `signature` in una famiglia (draft = tutto tranne mercato e fortuna) */
function shareSig(fam) {
    const v = DNA.traits.filter((t) => (fam === 'inseason' ? t.group === 'inseason'
        : t.group !== 'inseason' && t.group !== 'luck'));
    return v.length ? v.filter((t) => t.tier === 'signature').length / v.length : 0;
}
const pctSig = (fam) => `${Math.round(shareSig(fam) * 100)}%`;

function seasonCard() {
    const cur = DNA.current;
    if (!cur) return '';
    const panels = KEYS.map((k) => {
        const r = seasonRead(DNA, k, 4);
        if (!r || !r.rows.length) return '';
        const t = TEAMS[k];
        const a = DNA.managers[k].archetype;
        const c = cur.managers[k];
        const why = r.verdict == null ? ''
            : `${r.hit} of ${r.of} ${r.onArch ? 'archetype traits' : 'signatures'} on his usual side`;
        return `
        <a class="dna-ss-panel" href="#managerdna/${k}" style="--team-color:${t.color}">
            <span class="dna-ss-head">
                <img src="${t.logo}" alt="" aria-hidden="true">
                <span><b>${esc(t.name)}</b><small>${a ? esc(a.label) : ''}</small></span>
                ${r.verdict ? `<span class="dna-ss-verdict dna-ss-verdict--${r.verdict}" title="${esc(why)}">
                    ${esc(VERDICT_LABEL[r.verdict])}</span>` : ''}
            </span>
            ${seasonRowsHTML(DNA, r, inkFor(t.color))}
            <span class="dna-ss-foot">${c.nPicks} picks · ${c.nMoves} pickups in ${cur.year}${why ? ` · ${esc(why)}` : ''}</span>
        </a>`;
    }).join('');
    if (!panels) return '';
    return card(
        `This season · ${cur.year}`,
        'Are they playing to type?',
        `Each manager's signature traits this season, against his own ${years()} closed seasons.
         The verdict looks at the side, not the size: is he above (or below) the other three as he
         usually is? ${seasonStatusHTML(DNA)}`,
        `<div class="dna-ss-grid">${panels}</div>${SEASON_LEGEND}`,
    );
}

// ─── render ──────────────────────────────────────────────────────────────────

function render(host) {
    host.innerHTML = `
    <div class="mosaic dna-mosaic">
        ${signatureCards()}
        ${seasonCard()}
        ${stripCard('Where they differ, and whether it is real', 'The draft',
        'Each row is a trait, each dot a manager. Inside the grey band is chance: whatever lands '
        + 'there tells nobody apart from anybody.',
        [...idsOfGroup('market'), ...idsOfGroup('loyalty'), ...idsOfGroup('age'), ...idsOfGroup('structure')])}
        ${stripCard('Where they differ, and whether it is real', 'In-season moves',
        `The signal here is ${shareSig('inseason') > shareSig('draft') ? 'stronger than at the draft' : 'about as strong as at the draft'}
         (${pctSig('inseason')} of waiver traits are signatures, against ${pctSig('draft')} of draft traits),
         and that is reasonable: working the waiver wire is something done twenty times a year,
         drafting is a single afternoon.`,
        idsOfGroup('inseason'))}
        ${volumeVsQualityCard()}
        ${bridgeCard()}
        ${trendCard()}
        ${luckCard()}
        ${methodCard()}
    </div>`;

    const pick = host.querySelector('#dna-trend-pick');
    if (pick) {
        bindPickDropdown(pick, (_id, value) => {
            trendTrait = value;
            const box = host.querySelector('#dna-trend-chart');
            if (box) box.innerHTML = trendChart();
            const btn = pick.querySelector('[data-pick-btn]');
            const t = traitById(value);
            if (btn && t) btn.innerHTML = `${esc(t.label)}<span class="pick-dd-caret" aria-hidden="true">▾</span>`;
        });
    }
}
