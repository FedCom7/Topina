/**
 * Manager DNA — la pagina del singolo allenatore (#managerdna/{teamKey}).
 *
 * Come draftgrade-team.js: NESSUN guard `initialized`, si ri-parsa l'hash a
 * ogni chiamata, e dopo ogni `await` si ricontrolla che l'hash sia ancora
 * quello — altrimenti tornando indietro in fretta si finisce a disegnare la
 * pagina di un allenatore dentro quella di un altro.
 *
 * Le regole della vista di lega valgono qui uguali: niente lettere (il dato non
 * c'è nemmeno) e prosa solo sui tratti `signature`. Le card che non hanno dati
 * ritornano stringa vuota invece di disegnare un contenitore vuoto.
 */

import { getManagerDNA, CONFIDENCE_LABEL, CONFIDENCE_NOTE } from '../data/manager-dna.js?v=3';
import { seasonRead, seasonRowsHTML, seasonStatusHTML, SEASON_LEGEND, VERDICT_LABEL } from '../ui/dna-season.js?v=2';
import { dumbbell, multiLine, waterfall, inkFor } from '../ui/charts.js?v=15';
import { TEAMS } from './team.js?v=963';
import { TEAM_LOGO_SCALE, TEAM_PALETTE } from '../data/team-config.js?v=539';

const KEYS = ['capi', 'lasers', 'oscurus', 'sommo'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const f1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));
const f0 = (v) => (v == null ? '—' : String(Math.round(v)));
const sig = (z) => (z == null ? '—' : `${z >= 0 ? '+' : ''}${z.toFixed(1)}σ`);
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const nWord = (n) => NUM[n] || String(n);
const TIER_TIP = { signature: 'signature', differs: 'differs but does not repeat', luck: 'luck', noise: 'within chance' };

export async function initManagerDnaTeam() {
    const parts = location.hash.slice(1).split('/');
    const key = parts[1];
    const section = document.getElementById('managerdna-team');
    if (!section) return;
    if (!TEAMS[key]) { location.hash = '#managerdna'; return; }

    section.innerHTML = `<div class="section-inner gb-page">
        <div class="loading-state"><div class="spinner"></div><p>Reading the DNA...</p></div></div>`;

    const dna = await getManagerDNA();
    if (!location.hash.includes(`managerdna/${key}`)) return;   // l'utente è già altrove
    if (!dna || !dna.managers[key]) {
        section.innerHTML = `<div class="section-inner gb-page">
            <a class="gb-back" href="#managerdna"><span aria-hidden="true">←</span> Manager DNA</a>
            <div class="empty-state"><p class="empty-state-text">Manager DNA isn't built yet.</p></div>
        </div>`;
        return;
    }
    render(section, buildCtx(dna, key));
}

function buildCtx(dna, key) {
    const m = dna.managers[key];
    const picks = dna.picks.filter((p) => p.k === key);
    const moves = dna.moves.filter((x) => x.k === key);
    const trait = (id) => dna.traits.find((t) => t.id === id);
    const leagueMean = (id) => {
        const v = KEYS.map((k) => dna.managers[k].traits[id]?.raw).filter((x) => x != null);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const cur = dna.current?.managers?.[key] || null;
    return { dna, key, team: TEAMS[key], m, picks, moves, trait, leagueMean, cur };
}

function card(kicker, title, sub, body) {
    if (!body) return '';
    return `
    <div class="mosaic-card mc-wide dna-card mc-in">
        <span class="mc-kicker">${esc(kicker)}</span>
        <h2 class="mc-title">${title}</h2>
        ${sub ? `<p class="dna-card-sub">${sub}</p>` : ''}
        ${body}
    </div>`;
}

/** dumbbell "lui contro la lega" per una lista di tratti */
function vsLeague(ctx, ids, opts = {}) {
    const rows = ids.map((id) => {
        const t = ctx.trait(id);
        const mine = ctx.m.traits[id]?.raw;
        const lg = ctx.leagueMean(id);
        if (!t || mine == null || lg == null) return null;
        return {
            label: t.label,
            a: mine,
            b: lg,
            tip: `${t.label} — ${TIER_TIP[t.tier] || t.tier}`,
            meta: t.tier === 'signature' ? sig(t.z[ctx.key]) : '',
        };
    }).filter(Boolean);
    if (!rows.length) return '';
    return dumbbell(rows, {
        a: { name: ctx.team.name, color: ctx.team.color },
        b: { name: 'League average', color: 'var(--text-muted)' },
        fmt: (v) => f1(v),
        min: Math.min(0, ...rows.flatMap((r) => [r.a, r.b])),
        labelW: opts.labelW || 230,
        rightW: 96,
    });
}

// ─── 1. hero ─────────────────────────────────────────────────────────────────

function hero(ctx) {
    const a = ctx.m.archetype;
    const chips = a ? a.evidence.map((e) => {
        const def = ctx.trait(e.trait);
        return `<span class="dna-chip"><b>${sig(e.z)}</b> ${esc(def.label)}
                <i>threshold ${e.thr > 0 ? '+' : ''}${e.thr}σ</i></span>`;
    }).join('') : '';
    return `
    <header class="mosaic-card mc-wide dna-hero mc-in" style="--logo-scale:${TEAM_LOGO_SCALE[ctx.key] || 1}">
        <img class="mc-watermark" src="${ctx.team.logo}" alt="" aria-hidden="true">
        <span class="mc-kicker">${esc(ctx.team.name)}</span>
        <h1 class="mc-title dna-hero-title">${a ? esc(a.label) : '—'}</h1>
        ${a ? `<span class="dna-conf dna-conf--${a.confidence}"
                 title="${esc(CONFIDENCE_NOTE[a.confidence])}">${esc(CONFIDENCE_LABEL[a.confidence])}</span>` : ''}
        <p class="dna-hero-blurb">${a ? esc(a.blurb) : ''}</p>
        ${a ? `<p class="dna-conf-note">${esc(CONFIDENCE_NOTE[a.confidence])}</p>` : ''}
        ${chips ? `<div class="dna-chips">${chips}</div>` : ''}
        <div class="dna-kpis">
            <div class="dna-kpi"><b>${ctx.m.nPicks}</b><span>picks</span></div>
            <div class="dna-kpi"><b>${ctx.m.nMoves}</b><span>waiver pickups</span></div>
            <div class="dna-kpi"><b>${ctx.m.nSeasons}</b><span>closed seasons</span></div>
            ${ctx.cur ? `<div class="dna-kpi"><b>${ctx.cur.nMoves}</b><span>pickups in ${ctx.dna.current.year}</span></div>` : ''}
        </div>
    </header>`;
}

// ─── 1-bis. la stagione in corso ─────────────────────────────────────────────

function seasonCard(ctx) {
    if (!ctx.cur) return '';
    const r = seasonRead(ctx.dna, ctx.key, 12);
    if (!r || !r.rows.length) return '';
    const off = r.rows.filter((x) => x.same === false).map((x) => esc(x.t.label));
    const head = r.verdict == null ? ''
        : `<span class="dna-ss-verdict dna-ss-verdict--${r.verdict}">${esc(VERDICT_LABEL[r.verdict])}</span>`;
    return card(
        `This season · ${ctx.dna.current.year}`,
        `Is he playing to type? ${head}`,
        `Every signature, this season against his own ${nWord(ctx.dna.seasons.length)} closed seasons.
         ${r.verdict == null ? '' : `${r.hit} of ${r.of} ${r.onArch ? 'archetype traits' : 'signatures'}
         are on his usual side of the league.`}
         ${off.length ? `On the other side this year: ${off.join(', ')}.` : ''}
         ${seasonStatusHTML(ctx.dna)}`,
        `<div class="dna-ss-panel dna-ss-panel--solo">${seasonRowsHTML(ctx.dna, r, inkFor(ctx.team.color))}</div>
         ${SEASON_LEGEND}`,
    );
}

// ─── 4-bis. il suo board: ruolo × giro ───────────────────────────────────────

/**
 * Quante volte ha preso ogni ruolo in ogni giro, sulle stagioni chiuse. Il
 * colore è UNA tinta (la sua) che si scurisce col conteggio; il tooltip dà i
 * nomi e la media di lega della stessa casella, così "spesso" si legge contro
 * "quanto fanno gli altri".
 */
function boardHTML(ctx) {
    const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
    const rounds = Math.max(...ctx.dna.picks.map((p) => p.round));
    const n = ctx.dna.seasons.length;
    const cell = (pos, rd, rows) => rows.filter((p) => (p.pos === 'D/ST' ? 'DEF' : p.pos) === pos && p.round === rd);
    const color = TEAM_PALETTE[ctx.key]?.bright || ctx.team.color;
    const head = `<span></span>${Array.from({ length: rounds }, (_, i) => `<span class="dna-bd-h">${i + 1}</span>`).join('')}`;
    const body = POS.map((pos) => {
        const cells = Array.from({ length: rounds }, (_, i) => {
            const rd = i + 1;
            const mine = cell(pos, rd, ctx.picks);
            const lg = cell(pos, rd, ctx.dna.picks).length / 4;
            const share = mine.length / n;
            const names = mine.sort((a, b) => a.y - b.y).map((p) => `${p.y} ${p.player}`).join('\n');
            const tip = `${pos}, round ${rd}: ${mine.length} of ${n} seasons (league average ${f1(lg)})`
                + (names ? `\n${names}` : '');
            return `<span class="dna-bd-c" title="${esc(tip)}"
                style="background:${mine.length ? `color-mix(in srgb, ${color} ${Math.round(18 + share * 82)}%, transparent)` : 'transparent'}">${mine.length || ''}</span>`;
        }).join('');
        return `<span class="dna-bd-p">${pos}</span>${cells}`;
    }).join('');
    return `
        <h3 class="dna-sub">His board: position by round</h3>
        <div class="an-scroll"><div class="dna-board" style="--rounds:${rounds}">${head}${body}</div></div>
        <p class="dna-note">How many of his ${n} closed drafts had a pick at that position in that round.
        Brighter = more often. Hover a square for the names and the league average.</p>`;
}

// ─── 2. tratti per gruppo ────────────────────────────────────────────────────

function groupCards(ctx) {
    const gruppi = [
        ['market', 'How far ahead of ADP he drafts, and how predictable he is about it.'],
        ['loyalty', 'How long he keeps his players, at the draft and during the season.'],
        ['age', 'What kind of player he likes to buy.'],
        ['inseason', 'How he works the waiver wire during the season.'],
        ['structure', 'How he spreads his picks across positions.'],
    ];
    return gruppi.map(([g, sub]) => {
        const all = ctx.dna.traits.filter((t) => t.group === g);
        const ids = [...all].sort((a, b) => a.q - b.q).slice(0, 8).map((t) => t.id);
        const nSig = all.filter((t) => t.tier === 'signature').length;
        const tail = nSig ? ` ${nSig} of ${all.length} are signatures (the σ on the right).`
            : ' None of these passes both tests: numbers, not habits.';
        return card('Traits', esc(ctx.dna.groups?.[g] || g), sub + tail, vsLeague(ctx, ids));
    }).join('');
}

// ─── 3. per pick contro per giocatore ────────────────────────────────────────

function unitSplitCard(ctx) {
    // Solo dove le due unità DIVERGONO davvero: è la card che spiega l'unico
    // artefatto serio di questa analisi, e se non c'è non si disegna.
    const coppie = [['vetRatePick', 'vetRate'], ['rookieRatePick', 'rookieRate']];
    const rows = [];
    for (const [perPick, perPlayer] of coppie) {
        const a = ctx.m.traits[perPick]?.raw;
        const b = ctx.m.traits[perPlayer]?.raw;
        const ta = ctx.trait(perPick);
        const tb = ctx.trait(perPlayer);
        if (a == null || b == null || !ta || !tb) continue;
        if (Math.abs(a - b) < 5) continue;
        rows.push({
            label: ta.label.replace(', per pick', ''),
            a, b,
            tip: `${ta.label}: ${f1(a)} — counting each player once: ${f1(b)}`,
            meta: `${f1(a)} → ${f1(b)}`,
        });
    }
    if (!rows.length) return '';
    return card(
        'A trap, and how to spot it',
        'Counting picks or counting players',
        'Whoever redrafts the same players counts them more than once, and meanwhile those players '
        + 'get older. Counting <b>each player once</b> changes the picture: where the two columns drift '
        + 'apart, the difference is not a taste but an effect of redrafting.',
        dumbbell(rows, {
            a: { name: 'Per pick', color: ctx.team.color },
            b: { name: 'Per player', color: 'var(--accent-blue)' },
            fmt: (v) => f1(v),
            labelW: 230, rightW: 96,
        }),
    );
}

// ─── 4. l'orologio posizionale ───────────────────────────────────────────────

function clockCard(ctx) {
    const ids = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => `first${p}`);
    const body = vsLeague(ctx, ids, { labelW: 150 });
    if (!body) return '';
    const sigs = ids.filter((id) => ctx.trait(id)?.tier === 'signature');
    return card(
        'When he takes what',
        'The positional clock',
        'The round of his first pick at each position, against the rest of the league. '
        + (sigs.length
            ? `${sigs.map((id) => esc(ctx.trait(id).label)).join(', ')} passes both tests; the rest are numbers, not habits.`
            : 'None of these differences passes the test: numbers, not habits.'),
        `${boardHTML(ctx)}<h3 class="dna-sub">First pick at each position</h3>${body}`,
    );
}

// ─── 5. evoluzione ───────────────────────────────────────────────────────────

function evolutionCard(ctx) {
    const sigs = ctx.dna.traits.filter((t) => t.tier === 'signature' && t.testable)
        .sort((a, b) => a.q - b.q).slice(0, 3);
    if (!sigs.length) return '';
    const blocchi = sigs.map((t) => {
        const series = KEYS.map((k) => ({
            name: TEAMS[k].name,
            color: k === ctx.key ? inkFor(ctx.team.color) : 'var(--text-muted)',
            lead: k === ctx.key ? true : false,
            values: ctx.dna.managers[k].traits[t.id].byYear
                .filter((p) => p.raw != null)
                .map((p) => ({ x: p.year, y: p.raw, tip: `${TEAMS[k].name} ${p.year}: ${f1(p.raw)}` })),
        })).filter((s) => s.values.length > 1);
        if (!series.length) return '';
        return `<h3 class="dna-sub">${esc(t.label)}</h3>
        ${multiLine(series, {
            points: true, height: 240,
            xTicks: ctx.dna.seasons.map((y) => ({ x: +y, label: y })),
            yFmt: (v) => f1(v),
        })}`;
    }).join('');
    return card(
        'How he changed',
        'His signatures over time',
        'The three strongest league-wide signatures, season by season. Him highlighted, the other three as context.',
        blocchi,
    );
}

// ─── 6. le prove ─────────────────────────────────────────────────────────────

function evidenceCard(ctx) {
    // La fedeltà non si racconta con una lista di pick ma con le CATENE: lo
    // stesso giocatore ripreso anno dopo anno.
    const t = ctx.trait('repeatConsec');
    if (!t || t.tier !== 'signature') return '';
    const byPlayer = new Map();
    for (const p of ctx.picks) {
        if (!byPlayer.has(p.player)) byPlayer.set(p.player, []);
        byPlayer.get(p.player).push(p.y);
    }
    const catene = [...byPlayer.entries()]
        .map(([player, anni]) => ({ player, anni: anni.sort() }))
        .filter((c) => c.anni.length > 1)
        .sort((a, b) => b.anni.length - a.anni.length || a.player.localeCompare(b.player))
        .slice(0, 12);
    if (!catene.length) return '';

    const righe = catene.map((c) => `
        <div class="dna-chain">
            <span class="dna-chain-name">${esc(c.player)}</span>
            <span class="dna-chain-dots">${ctx.dna.seasons.map((y) => `
                <i class="${c.anni.includes(+y) ? 'is-on' : ''}" title="${y}"></i>`).join('')}</span>
            <span class="dna-chain-n">${c.anni.length}×</span>
        </div>`).join('');

    const mine = ctx.m.traits.repeatConsec.raw;
    const lg = ctx.leagueMean('repeatConsec');
    return card(
        'The evidence',
        'The players he took again',
        `One dot per season, lit when that player was his pick. ${f1(mine)}% of his picks are last
         year's player again, against a league average of ${f1(lg)}% (${sig(t.z[ctx.key])}); these are
         the cases behind that number.`,
        `<div class="dna-chains">
            <div class="dna-chain dna-chain-head">
                <span></span><span class="dna-chain-dots">${ctx.dna.seasons.map((y) => `
                    <i class="is-label">${String(y).slice(2)}</i>`).join('')}</span><span></span>
            </div>
            ${righe}
        </div>`,
    );
}

// ─── 7. la stagione di mercato ───────────────────────────────────────────────

function marketCard(ctx) {
    const clean = ctx.moves.filter((m) => m.kind === 'clean');
    if (!clean.length) return '';

    // asse comune: le settimane di tutta la lega, non solo quelle in cui si è mosso lui
    const weeks = [...new Set(ctx.dna.moves.map((m) => m.week))].sort((a, b) => a - b);
    const series = KEYS.map((k) => {
        const mine = ctx.dna.moves.filter((m) => m.k === k && m.kind === 'clean');
        return {
            name: TEAMS[k].name,
            color: k === ctx.key ? inkFor(ctx.team.color) : 'var(--text-muted)',
            lead: k === ctx.key ? true : false,
            values: weeks.map((w) => ({
                x: w,
                y: mine.filter((m) => m.week === w).length / ctx.dna.seasons.length,
                tip: `${TEAMS[k].name} — week ${w}: ${f1(mine.filter((m) => m.week === w).length / ctx.dna.seasons.length)} pickups a season`,
            })),
        };
    });

    // la stagione in corso entra nella lista: i punti da titolare sono già veri
    const curClean = (ctx.dna.current?.moves || []).filter((m) => m.k === ctx.key && m.kind === 'clean');
    const best = [...clean, ...curClean].sort((a, b) => b.startedPts - a.startedPts).slice(0, 10);
    const righe = best.map((m) => `
        <div class="an-player-row dna-add-row">
            <span class="an-cell an-player-name">${esc(m.player)}</span>
            <span class="an-cell dna-add-meta">${m.y} · week ${m.week}${m.y === ctx.dna.current?.year ? ' · this season' : ''}</span>
            <span class="an-cell dna-add-meta">${m.tenure} wk on roster</span>
            <span class="an-cell an-pts">${f0(m.startedPts)}</span>
        </div>`).join('');

    return card(
        'His waiver wire',
        'When he moves, and what he got out of it',
        `Pickups per week, averaged over the ${nWord(ctx.dna.seasons.length)} closed seasons, then the ten
         pickups that scored the most for him as a starter${ctx.dna.current ? ` (${ctx.dna.current.year} included)` : ''}.`,
        `${multiLine(series, {
            height: 250, xTicks: weeks.filter((w) => w % 2 === 1).map((w) => ({ x: w, label: `W${w}` })),
            yFmt: (v) => f1(v),
        })}
        <h3 class="dna-sub">His ten best pickups</h3>
        <div class="dna-adds">${righe}</div>`,
    );
}

// ─── 8. ha pagato ────────────────────────────────────────────────────────────

function payoffCard(ctx) {
    // Riferimento interno: quanto ha reso una pick rispetto alla MEDIANA DI
    // LEGA delle pick dello stesso giro, quell'anno. Niente proiezioni, niente
    // motore del voto: la linea di paragone è dentro la stagione.
    const fasce = [[1, 3], [4, 7], [8, 11], [12, 15]];
    const refs = new Map();
    for (const y of ctx.dna.seasons.map(Number)) {
        for (const [lo, hi] of fasce) {
            const v = ctx.dna.picks
                .filter((p) => p.y === y && p.round >= lo && p.round <= hi && p.pts != null)
                .map((p) => p.pts).sort((a, b) => a - b);
            if (v.length) refs.set(`${y}|${lo}`, v[Math.floor(v.length / 2)]);
        }
    }
    const steps = fasce.map(([lo, hi]) => {
        const mie = ctx.picks.filter((p) => p.round >= lo && p.round <= hi && p.pts != null);
        if (!mie.length) return null;
        const d = mie.reduce((a, p) => a + (p.pts - (refs.get(`${p.y}|${lo}`) ?? p.pts)), 0) / ctx.dna.seasons.length;
        return { label: `rounds ${lo}-${hi}`, d, tip: `${mie.length} picks` };
    }).filter(Boolean);
    if (!steps.length) return '';

    return card(
        'Did it pay?',
        'Points above or below the round\'s benchmark',
        'For each band of rounds, how many points a season his picks scored against the league median '
        + 'for picks in the same rounds that year. The benchmark is internal to the season: no '
        + 'projection, no grade. The verdict on single picks lives in the '
        + '<a href="#draftgrades">Draft Grades</a>. Closed seasons only.',
        waterfall(steps, { totalLabel: 'Totale', fmt: (v) => f0(v) }),
    );
}

// ─── 9. fortuna ──────────────────────────────────────────────────────────────

function luckCard(ctx) {
    const ids = ['lateHit', 'injWeeks'];
    const blocchi = ids.map((id) => {
        const t = ctx.trait(id);
        if (!t) return '';
        if (!t) return '';
        const series = KEYS.map((k) => ({
            name: TEAMS[k].name,
            color: k === ctx.key ? inkFor(ctx.team.color) : 'var(--text-muted)',
            lead: k === ctx.key ? true : false,
            values: ctx.dna.managers[k].traits[id].byYear
                .filter((p) => p.raw != null)
                .map((p) => ({ x: p.year, y: p.raw, tip: `${TEAMS[k].name} ${p.year}: ${f1(p.raw)}` })),
        })).filter((s) => s.values.length > 1);
        if (!series.length) return '';
        return `<h3 class="dna-sub">${esc(t.label)}</h3>
        ${multiLine(series, {
            points: true, height: 230,
            xTicks: ctx.dna.seasons.map((y) => ({ x: +y, label: y })),
            yFmt: (v) => f1(v),
        })}`;
    }).join('');
    if (!blocchi) return '';

    const ripete = ids.filter((id) => ctx.trait(id)?.tier === 'signature');
    const r = (id) => ctx.trait(id)?.persistR;
    return card(
        'His luck',
        'Late hits and injuries',
        'The two things the league brags and complains about. '
        + (ripete.length
            ? `${ripete.map((id) => esc(ctx.trait(id).label)).join(' and ')} <b>repeats</b> from year to year, so it is more than luck.`
            : `Over the ${nWord(ctx.dna.seasons.length)} seasons they <b>do not repeat</b> (year-to-year r
               ${r('lateHit') == null ? '—' : r('lateHit').toFixed(2)} and ${r('injWeeks') == null ? '—' : r('injWeeks').toFixed(2)}):
               a good year in the late rounds does not predict the next one, and the weeks lost to
               injury are not a curse that follows a manager. Neither a quality nor a curse.`),
        blocchi,
    );
}

// ─── render ──────────────────────────────────────────────────────────────────

function render(section, ctx) {
    section.innerHTML = `
    <div class="section-inner gb-page dna-page" style="--team-color:${ctx.team.color};--card-glow:${ctx.team.color}">
        <a class="gb-back" href="#managerdna"><span aria-hidden="true">←</span> Manager DNA</a>
        <div class="mosaic dna-mosaic">
            ${hero(ctx)}
            ${seasonCard(ctx)}
            ${groupCards(ctx)}
            ${unitSplitCard(ctx)}
            ${clockCard(ctx)}
            ${evolutionCard(ctx)}
            ${evidenceCard(ctx)}
            ${marketCard(ctx)}
            ${payoffCard(ctx)}
            ${luckCard(ctx)}
            <p class="dna-footnote">
                A trait becomes a "habit" only if it passes two independent tests: the four managers
                must differ more than chance would make them, and the value must repeat from one year
                to the next. The full method is at the bottom of <a href="#managerdna">Manager DNA</a>.
            </p>
        </div>
    </div>`;
}
