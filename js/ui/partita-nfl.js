/**
 * Game Center di una partita NFL (dettaglio aperto dal calendario della squadra): il campo del Live
 * con la giocata raccontata in chiaro, la curva della probabilita' di vittoria per scorrere la
 * partita, e i drive in fila, ognuno disegnato da dove e' partito a dove e' arrivato. Un drive
 * aperto mostra le sue giocate. Tutto parte da `getGameSummary` (nfl-team-live.js), senza altre
 * richieste. CSS `.pn-*`.
 */
import {
    campoHTML, tracceRecapSVG, titoloGiocata, tipoGiocata, direzioneGiocata, vicini,
    yardCalcio, yardStimate, fgBuono, azioneAnnullata, testoAzione,
} from './field-strip.js?v=196';
import { testa, logoNfl } from './hub-nfl.js?v=3';
import { esc, teamLogoUrl } from '../data/player-search-core.js?v=634';
import { canonAbbr } from '../data/nfl-schedule.js?v=561';
import { fetchPlays, headshotUrl } from '../data/nfl-plays.js?v=579';
import { volo } from '../data/campo-partita.js?v=56';
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';

const QUARTO = ['', '1st quarter', '2nd quarter', '3rd quarter', '4th quarter'], ordQ = (q) => (q > 4 ? (q > 5 ? `${q - 4}OT` : 'OT') : `Q${q ?? ''}`);
const SERVIZIO = /timeout|two-minute|end (of )?(period|quarter|game|half)|coin toss/i, SIGLE = { HST: 'HOU', BLT: 'BAL', CLV: 'CLE', ARZ: 'ARI' };
/** Il referto con le sigle del sito: quello di ESPN scrive HST, BLT, CLV, ARZ. */
const pulito = (t) => String(t || '').replace(/\b(HST|BLT|CLV|ARZ)\b/g, (m) => SIGLE[m]).replace(/\b([A-Z]{2,3})(?= -?\d)/g, (m) => canonAbbr(m) || m).replace(/([a-z])\.(?=[A-Z][\w']*\.[A-Z])/g, '$1. ').trim();

/* ── La giocata in una riga: "Burrow to Chase, 6 yards" ── */
const N = "((?:[A-Z][\\w'’]*\\.)+ ?(?:St\\. ?)?[A-Z][\\w'’-]+(?: (?:Jr|Sr|II|III|IV)\\b\\.?)?)", cognome = (n) => String(n || '').replace(/^(?:[A-Z][\w'’]*\.)+ ?(?=[A-Z])/, '').replace(/ (Jr|Sr|II|III|IV)\.?$/, '');
const yd = (n) => (+n === 0 ? 'no gain' : `${n < 0 ? `loss of ${-n}` : n} yard${Math.abs(n) === 1 ? '' : 's'}`);
export function racconta(p) {
    let t = pulito(p.text); const tipo = p.type || '';
    if (/two-minute/i.test(t + tipo)) return 'Two-minute warning';
    if (/^timeout/i.test(t) || /^timeout/i.test(tipo)) { const chi = t.match(/by ([A-Z]{2,3})/); return chi ? `Timeout, ${chi[1]}` : 'Timeout'; }
    if (/end (of )?half/i.test(tipo)) return 'Halftime';
    if (/end of game/i.test(tipo) || /^END GAME/i.test(t)) return 'End of the game';
    if (/end (period|quarter)/i.test(tipo + t)) return p.q === 2 ? 'Halftime' : `End of the ${QUARTO[p.q] || 'overtime'}`;
    // dopo una revisione vale il referto corretto, che ESPN accoda
    const rev = t.split(/REVERSED\.?/); if (rev.length > 1 && rev.at(-1).trim().length > 12) t = rev.at(-1);
    const nulla = /no play/i.test(t), fazz = t.match(/PENALTY on ([A-Z]{2,3})(?:-[^,]+)?, ([^,.]+)/);
    if (nulla && fazz) return `Penalty on ${canonAbbr(fazz[1])}: ${fazz[2].trim().toLowerCase()}`;
    const a = testoAzione(t).split(/PENALTY/)[0], m = (r) => a.match(new RegExp(r)), y = a.match(/for (-?\d+) yards?/), yy = y ? yd(+y[1]) : /for no gain/.test(a) ? 'no gain' : '';
    const td = /TOUCHDOWN/.test(a) ? ', touchdown' : '', persa = p.turnover && /FUMBLE/.test(a) ? ', fumble lost' : '', coda = (s) => `${s}${yy ? `, ${yy}` : ''}${td}${persa}`; let x;
    if ((x = m(`${N} (?:kicks|punts) (\\d+) yards?`))) { const r = a.match(new RegExp(`${N}(?: \\([^)]*\\))? (?:to|ran ob|pushed ob|for|MUFFS|muffs)\\b[^.]*? for (-?\\d+) yards?`)); return `${cognome(x[1])} ${/punts/.test(a) ? `punts ${x[2]} yards` : 'kicks off'}${td ? `, returned for a touchdown` : r ? `, ${cognome(r[1])} returns it ${r[2]}` : /touchback/i.test(a) ? ', touchback' : /fair catch/i.test(a) ? ', fair catch' : ''}`; }
    if (/punt is BLOCKED/i.test(a)) return 'Punt blocked';
    if ((x = m(`${N} (\\d+) yard field goal is ([\\w ]+)`))) return `${cognome(x[1])} ${/^GOOD/i.test(x[3]) ? 'hits' : /BLOCK/i.test(x[3]) ? 'blocked on' : 'misses'} a ${x[2]}-yard field goal`;
    // i touchdown di alcune stagioni sono scritti per esteso: "JuJu Smith-Schuster 13 Yd pass from Patrick Mahomes"
    const es = "([A-Z][\\w.'’-]+(?: [A-Z][\\w.'’-]+)+)", ult = (n) => n.split(' ').filter(w => !/^(Jr|Sr|II|III|IV)\.?$/.test(w)).slice(1).join(' ');
    if ((x = m(`${es} (\\d+) (?:Yd|Yard) pass from ${es}`))) return `${ult(x[3])} to ${ult(x[1])}, ${yd(+x[2])}, touchdown`;
    if ((x = m(`${es} Pass From ${es} for (\\d+) Yr?ds?`))) return `${ult(x[2])} to ${ult(x[1])}, ${yd(+x[3])}, touchdown`;
    if ((x = m(`${es} (\\d+) (?:Yd|Yard) (?:Rush|Run)`))) return `${ult(x[1])} runs, ${yd(+x[2])}, touchdown`;
    if ((x = m(`${es} (\\d+) (?:Yd|Yard) Field Goal`))) return `${ult(x[1])} hits a ${x[2]}-yard field goal`;
    if ((x = m(`${N} FUMBLES \\(Aborted\\)`))) return `${cognome(x[1])} fumbles the snap${p.turnover ? ', lost' : ''}`;
    if ((x = m(`${N} sacked`))) { const d = a.match(/\(([^)]+)\)/g)?.map(s => s.slice(1, -1)).find(s => new RegExp(`^${N}`).test(s)); return coda(`${cognome(x[1])} sacked${d ? ` by ${d.split(/[;,]/).map(s => cognome(s.trim())).slice(0, 2).join(' and ')}` : ''}`); }
    if ((x = m(`${N} pass.*?INTERCEPTED by ${N}`))) return `${cognome(x[1])} intercepted by ${cognome(x[2])}${td ? ', returned for a touchdown' : ''}`;
    if ((x = m(`${N} pass incomplete(?:[^.]*? (?:to|intended for) ${N})?`))) return `${cognome(x[1])} incomplete${x[2] ? ` to ${cognome(x[2])}` : ''}`;
    if ((x = m(`${N} pass (?:short |deep )?(?:left |right |middle )?to ${N}`))) return coda(`${cognome(x[1])} to ${cognome(x[2])}`);
    if ((x = m(`${N} spiked`))) return `${cognome(x[1])} spikes it`;
    if ((x = m(`${N} kneels`))) return `${cognome(x[1])} kneels`;
    if ((x = m(`${N} scrambles?`))) return coda(`${cognome(x[1])} scrambles`);
    if ((x = m(`${N} (?:left|right|up the)`))) return coda(`${cognome(x[1])} runs${/left/.test(x[0]) ? ' left' : /right/.test(x[0]) ? ' right' : ' up the middle'}`);
    if ((x = m(`${N} (?:to|ran ob|pushed ob|rushed|FUMBLES|for) `))) return coda(`${cognome(x[1])} runs`);
    if (/safety/i.test(a)) return 'Safety';
    if (fazz) return `Penalty on ${canonAbbr(fazz[1])}: ${fazz[2].trim().toLowerCase()}`;
    return titoloGiocata({ ...p, text: a, yards: p.gain });
}

/* ── I dati: drive e giocate in fila, con punteggio, probabilita' e svolte ── */
function leggi(s) {
    const casa = s.competitors.find(c => c.home), osp = s.competitors.find(c => !c.home), P = new Map();
    (s.winprob || []).forEach((w, i, l) => {
        if (w.di == null) return; let v = w.homePct; const a = l[i - 1]?.homePct, c = l[i + 1]?.homePct;
        // un salto che dura una giocata sola, senza punti ne' palla persa, e' un errore di ESPN
        if (a != null && c != null && Math.abs(v - a) > .3 && Math.abs(c - a) < .1 && !w.scoring) v = (a + c) / 2;
        P.set(`${w.di}-${w.pi}`, v);
    });
    const G = [], D = []; let A = 0, H = 0, prima = null;
    (s.drives || []).forEach((d, di) => {
        if (!d.plays?.length) return; const drive = { ...d, casa: d.team === casa?.abbr, G: [], A0: A, H0: H };
        d.plays.forEach((p, pi) => {
            const servizio = SERVIZIO.test(p.type || '') || /^(timeout|two-minute|end )/i.test(p.text || ''), g = { ...p, text: pulito(p.text), dd: pulito(p.dd), pi, servizio, k: G.length, D: drive, a0: A, h0: H };
            if (!servizio && p.away != null && p.home != null) { A = Math.max(A, p.away); H = Math.max(H, p.home); }
            Object.assign(g, { a: A, h: H, punti: A + H > g.a0 + g.h0, chi: H > g.h0 ? casa?.abbr : A > g.a0 ? osp?.abbr : null, p: P.get(`${di}-${pi}`) ?? null, persa: !!p.turnover && !servizio, titolo: racconta(p) });
            if (g.p != null && !servizio) { g.delta = prima == null ? 0 : g.p - prima; prima = g.p; }
            G.push(g); drive.G.push(g);
        });
        drive.A = A; drive.H = H; D.push(drive);
    });
    let ult = null; for (const g of G) { if (g.p == null) g.p = ult; else ult = g.p; }
    const vince = casa?.winner ? 1 : osp?.winner ? -1 : 0, veri = G.filter(g => g.delta && !g.servizio), svolte = [...veri].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 8).filter(g => Math.abs(g.delta) >= .04).sort((x, y) => x.k - y.k);
    const svolta = [...veri].filter(g => !vince || g.delta * vince > 0).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))[0] || null;
    return { casa, osp, G, D, svolte, svolta, conP: G.filter(g => g.p != null).length > 3 };
}

/** Dalla giocata del referto a quella che il campo del Live sa disegnare. I volti arrivano dopo, da
 *  `fetchPlays`: la risposta della partita non dice chi ha fatto la giocata. */
function perCampo(g, casa, chi) {
    const foto = (...r) => { const k = r.find(x => chi?.[x]); return k ? headshotUrl(chi[k]) : ''; };
    const base = { text: g.text, type: g.type || '', yards: g.gain ?? (g.e2e != null && g.s2e != null ? g.s2e - g.e2e : 0), scoring: !!g.scoring, turnover: !!g.turnover };
    const dir = direzioneGiocata(base), calcio = yardCalcio(base); let tipo = tipoGiocata(base), yards = base.yards;
    if (/field goal/i.test(testoAzione(base.text))) tipo = 'fg';
    if (calcio != null) yards = calcio; else if (tipo === 'incomplete' && !yards) yards = yardStimate(dir.profondita);
    return { pi: g.pi, titolo: g.titolo, testo: base.text, yards, tipo, lato: dir.lato, buono: fgBuono(base), segna: base.scoring, persa: base.turnover, penalita: !!g.penalty, annullata: azioneAnnullata(base.text), toEZ: g.s2e, toEZFine: g.e2e, ...(tipo === 'kick' ? volo(base.text ? g : {}, casa, g.D.casa ? 'home' : 'away') : {}), possesso: g.D.casa ? 'home' : 'away', fotoDa: foto('passer', 'rusher', 'kicker', 'punter', 'scorer'), fotoA: chi?.passer || chi?.kicker || chi?.punter ? foto('receiver', 'returner') : '' };
}
const calcia = (g) => /punt|kickoff|kicks \d+/i.test(`${g.type} ${g.text}`), inerte = (g) => g.servizio || g.s2e == null || /kneel/i.test(g.text);

const ESITI = [[/pick.?six|(interception|fumble|punt|kickoff).*touchdown|return.*touchdown/i, 'Return touchdown'], [/touchdown/i, 'Touchdown'], [/miss|no good/i, 'Missed field goal'], [/block/i, 'Blocked kick'], [/field goal/i, 'Field goal'], [/downs/i, 'Turnover on downs'], [/interception/i, 'Interception'], [/fumble/i, 'Fumble'], [/punt/i, 'Punt'], [/safety/i, 'Safety'], [/half/i, 'End of the half'], [/end|clock/i, 'End of the game']];
const esito = (r) => ESITI.find(([re]) => re.test(r || ''))?.[1] || r || 'In progress', yardDi = (d, ez) => (d.casa ? ez : 100 - ez);

/** Il drive sul campo intero, visto da sopra: parte dal punto pieno, finisce alla punta. */
function corsa(d) {
    const v = d.G.filter(g => !g.servizio && !calcia(g) && g.s2e != null); if (!v.length) return '<svg class="pn-corsa"></svg>';
    const a = yardDi(d, v[0].s2e), fg = v.at(-1), z = /field goal/i.test(fg.text) ? fg.s2e : fg.e2e ?? fg.s2e, b = yardDi(d, Math.max(0, Math.min(100, z))), v0 = d.casa ? -1 : 1, X = (y) => 4 + y * .92;
    return `<svg class="pn-corsa" viewBox="0 0 100 16" aria-hidden="true"><path d="M4,8H96M4,4V12M96,4V12M50,6V10" class="pn-prato"/><path d="M${X(a).toFixed(1)},8H${X(b).toFixed(1)}" class="pn-via"/><circle cx="${X(a).toFixed(1)}" cy="8" r="2.2"/><path d="M${X(b).toFixed(1)},4l${4 * v0},4l${-4 * v0},4z"/></svg>`;
}

const swing = (g, M) => { const c = Math.round(Math.abs(g.delta) * 100); return c ? { chi: g.delta > 0 ? M.casa.abbr : M.osp.abbr, c } : null; };
const rigaGiocata = (g) => `<button type="button" class="pn-gio${g.servizio ? ' quieta' : ''}${g.punti ? ' punti' : ''}" data-g="${g.k}"><span>${esc(g.servizio ? g.clock || '' : (g.dd || '').replace(/ at /, ', ') || (calcia(g) ? 'Kick' : g.clock || ''))}</span><b>${esc(g.titolo)}</b>${g.punti ? `<i>${g.a}–${g.h}</i>` : ''}</button>`;
const rigaDrive = (d, i) => `<div class="pn-drive ${d.casa ? 'casa' : 'osp'}${d.A + d.H > d.A0 + d.H0 ? ' segna' : ''}" data-d="${i}"><button type="button" class="pn-capo" aria-expanded="false">${logoNfl(d.team)}<span><b>${esc(esito(d.result))}</b><small>${esc(d.desc || '')}</small></span>${corsa(d)}<i>${d.A}–${d.H}</i></button><div class="pn-dentro" hidden></div></div>`;
function elenco(M, vista) {
    if (vista === 'drive') { let q = null; return M.D.map((d, i) => { const n = d.G.find(g => g.q)?.q, t = n !== q && n ? `<p class="pn-quarto">${QUARTO[n] || 'Overtime'}</p>` : ''; q = n || q; return t + rigaDrive(d, i); }).join(''); }
    const l = vista === 'punti' ? M.G.filter(g => g.punti) : M.svolte;
    return l.length ? l.map(g => { const s = vista === 'svolte' && swing(g, M); return `<button type="button" class="pn-gio larga" data-g="${g.k}">${logoNfl(s ? s.chi : g.chi)}<span><b>${esc(g.titolo)}</b><small>${ordQ(g.q)} ${esc(g.clock || '')}${g.dd ? `, ${esc(g.dd)}` : ''}</small></span><i>${s ? `+${s.c}%` : `${g.a}–${g.h}`}</i></button>`; }).join('') + (vista === 'svolte' ? '<p class="pm-note">How much each play moved that team\'s chance to win.</p>' : '') : '<p class="pm-note">None in this game.</p>';
}

const LW = 1000, LH = 150, yP = (p) => 8 + (1 - p) * (LH - 16);
function curva(M) {
    const n = M.G.length, X = (k) => k / Math.max(1, n - 1) * LW, v = M.G.filter(g => g.p != null), linea = v.map((g, i) => `${i ? 'L' : 'M'}${X(g.k).toFixed(1)},${yP(g.p).toFixed(1)}`).join(''), id = `pn${Math.random().toString(36).slice(2, 8)}`;
    const Q = [...new Set(M.G.map(g => g.q).filter(Boolean))].map(q => [q, M.G.find(g => g.q === q).k]);
    return `<div class="pn-curva" role="slider" tabindex="0" aria-label="Scrub through the game" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="0"><span class="pn-lato su">${esc(M.casa.abbr)}</span><span class="pn-lato giu">${esc(M.osp.abbr)}</span><svg viewBox="0 0 ${LW} ${LH}" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="${id}a"><rect width="${LW}" height="${LH / 2}"/></clipPath><clipPath id="${id}b"><rect y="${LH / 2}" width="${LW}" height="${LH / 2}"/></clipPath></defs>${Q.slice(1).map(([, k]) => `<path d="M${X(k).toFixed(1)},0V${LH}" class="pn-tacca"/>`).join('')}<path d="M0,${LH / 2}H${LW}" class="pn-pari"/>${['a', 'b'].map(l => `<g clip-path="url(#${id}${l})" class="${l === 'a' ? 'casa' : 'osp'}"><path d="${linea}L${X(v.at(-1).k).toFixed(1)},${LH / 2}L${X(v[0].k).toFixed(1)},${LH / 2}Z" class="pn-area"/><path d="${linea}" class="pn-linea"/></g>`).join('')}</svg>${M.G.filter(g => (g.punti || g.persa) && g.p != null).map(g => `<span class="pn-segna ${g.punti ? (g.chi === M.casa.abbr ? 'casa' : 'osp') : 'persa'}${g.punti && g.a + g.h - g.a0 - g.h0 > 3 ? ' td' : ''}" style="left:${(X(g.k) / 10).toFixed(2)}%;top:${(yP(g.p) / LH * 100).toFixed(1)}%"></span>`).join('')}<span class="pn-ago"></span></div><div class="pn-quarti">${Q.map(([q, k], i) => `<span style="left:${(X(k) / 10).toFixed(2)}%;width:${((X(Q[i + 1]?.[1] ?? n - 1) - X(k)) / 10).toFixed(2)}%">${ordQ(q)}</span>`).join('')}</div>`;
}

/** I colori delle due squadre, vivi sul nero e mai simili: il blu dei Colts si schiarisce restando
 *  blu, i Texans quasi neri passano al rosso, e un grigio si usa solo se non c'e' altro. */
function tinte(casa, osp) {
    const hsl = (h) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2; return [d ? 60 * (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
    const hex = (h, s, l) => '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
    const prove = (t) => { const v = [t.color, t.color2].filter(c => /^#[0-9a-f]{6}$/i.test(c || '')).map(c => { const [h, s, l] = hsl(c), grigio = s < .15; return { c: hex(h, grigio ? s : Math.min(s, .85), Math.max(l, grigio ? .75 : .56)), voto: grigio ? 2 : l < .11 ? 1 : 0 }; }); return [...v.sort((a, b) => a.voto - b.voto).map(x => x.c), '#eceef2']; };
    const H = prove(casa), A = prove(osp); for (const h of H) for (const a of A) if (!vicini(h, a)) return { casa: h, osp: a };
    return { casa: H[0], osp: '#eceef2' };
}

export function partitaHTML(s) {
    const M = leggi(s); if (!M.D.length || !M.casa || !M.osp) return '';
    const id = (a) => getTeamIdentity(a) || {}, H = id(M.casa.abbr), A = id(M.osp.abbr), T = tinte(H, A), lato = (t, c) => `<div class="pn-sq ${c}">${logoNfl(t.abbr)}<span><b><span class="pn-nome">${esc(t.name || t.abbr)}</span><span class="pn-sigla">${esc(t.abbr)}</span></b>${M.conP ? `<small><em data-p="${c}"></em> to win</small>` : ''}</span><strong data-s="${c}"></strong></div>`;
    const pill = (v, t, on) => `<button type="button" class="an-avg-pill${on ? ' active' : ''}" data-pn="${v}">${t}</button>`, g = M.svolta;
    const resta = g && (g.clock === '0:00' && g.q >= 4 ? 'as time expired' : g.q > 4 ? `${g.clock} left in overtime` : `${g.clock} left in the ${QUARTO[g.q]}`);
    const campo = campoHTML({ home: { abbr: M.casa.abbr, logo: teamLogoUrl(M.casa.abbr), color: H.color || '#334155' }, away: { abbr: M.osp.abbr, logo: teamLogoUrl(M.osp.abbr), color: A.color || '#334155' } }, '<g class="pn-tracce"></g>');
    return `<section class="nh-cap pn" style="--casa:${T.casa};--osp:${T.osp}">${testa(M.conP && g ? 'Turning point' : 'Play by play', M.conP && g ? `${g.titolo}, ${resta}.` : 'Every drive, one play at a time.')}
        <div class="pn-due"><div class="pn-scena"><div class="pn-palco"><div class="pn-bug">${lato(M.osp, 'osp')}<div class="pn-ora"><b></b><small></small></div>${lato(M.casa, 'casa')}</div>${campo}<div class="pn-detto" aria-live="polite"><h4></h4><p></p></div></div>
        <div class="pn-tasti"><button type="button" data-passo="-1" aria-label="Previous play"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-via aria-label="Play the game from here"><svg viewBox="0 0 24 24"><path class="va" d="M8 5l11 7-11 7z"/><path class="fermo" d="M8 5v14M16 5v14"/></svg></button><button type="button" data-passo="1" aria-label="Next play"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><span class="pn-mossa"></span></div>
        ${M.conP ? `${curva(M)}<p class="pm-note">Chance to win after every play. Slide along the line to move through the game; dots are scores in the team's color, red rings are turnovers.</p>` : ''}</div>
        <div class="pn-lista"><div class="pn-scorri"><div class="pn-filtri an-avg-toggle">${pill('drive', 'All drives', 1)}${pill('punti', 'Scores')}${M.svolte.length ? pill('svolte', 'Turning points') : ''}</div><div class="pn-righe">${elenco(M, 'drive')}</div></div></div></div></section>`;
}

export function legaPartita(root, s) {
    const box = root.querySelector('.pn'); if (!box) return;
    const M = leggi(s), $ = (q) => box.querySelector(q), tracce = $('.pn-tracce'), fst = $('.fst'), ago = $('.pn-ago'), cur = $('.pn-curva'), righe = $('.pn-righe'), scorri = $('.pn-scorri');
    let sel = { d: 0, g: null }, disegnato = '', attori = new Map(), timer = 0, vista = 'drive', aperto = -1;
    const scrivi = (q, t) => { const e = $(q); if (e) e.textContent = t; };
    /** Il palco: una giocata, o tutto il drive quando `g` manca. */
    const palco = ({ d, g }, fermo = false) => {
        const D = M.D[d], x = g || D.G.filter(q => !q.servizio).at(-1) || D.G.at(-1);
        const chiave = `${x.k}|${attori.size}`;
        if (disegnato !== chiave) {
            const l = D.G.filter(q => !inerte(q)), k = l.indexOf(x), cambia = disegnato.split('|')[0] !== String(x.k); disegnato = chiave;
            fst.classList.toggle('fst--statico', fermo || !cambia);
            // un drive intero e' la sua ultima giocata, con le altre sottili sopra: come nel Live
            tracce.innerHTML = k < 0 ? '' : tracceRecapSVG({ giocate: l.map(q => perCampo(q, M.casa.abbr, attori.get(q.id))), giocataIdx: k, possesso: D.casa ? 'home' : 'away', giocata: perCampo(x, M.casa.abbr, attori.get(x.id)) });
        }
        scrivi('[data-s=osp]', x.a); scrivi('[data-s=casa]', x.h); $('.pn-sq.osp').classList.toggle('palla', !D.casa); $('.pn-sq.casa').classList.toggle('palla', D.casa);
        if (x.p != null) { const h = Math.round(x.p * 100); scrivi('[data-p=casa]', `${h}%`); scrivi('[data-p=osp]', `${100 - h}%`); }
        scrivi('.pn-ora b', `${ordQ(x.q)} ${x.clock || ''}`); scrivi('.pn-ora small', g ? g.dd || '' : 'After the drive');
        scrivi('.pn-detto h4', g ? g.titolo : `${(D.casa ? M.casa : M.osp).name || D.team} drive: ${esito(D.result).toLowerCase()}`); scrivi('.pn-detto p', g ? g.text : [D.desc, D.start && `from ${pulito(D.start)}`].filter(Boolean).join(', '));
        const m = g && g.delta && swing(g, M); scrivi('.pn-mossa', m ? `${m.chi} +${m.c}% to win` : '');
        if (ago) { ago.style.left = `${x.k / Math.max(1, M.G.length - 1) * 100}%`; ago.style.top = `${yP(x.p ?? .5) / LH * 100}%`; ago.className = `pn-ago ${(x.p ?? .5) >= .5 ? 'casa' : 'osp'}`; cur.setAttribute('aria-valuenow', x.k); cur.setAttribute('aria-valuetext', `${ordQ(x.q)} ${x.clock || ''}, ${x.titolo}`); }
    };
    /** L'elenco segue la scelta: apre il drive giusto e scorre solo se stesso, mai la pagina. */
    const segna = (vai) => {
        if (vista === 'drive' && aperto !== sel.d) {
            const v = righe.querySelector(`[data-d="${aperto}"]`), n = righe.querySelector(`[data-d="${sel.d}"]`); aperto = sel.d;
            for (const [e, on] of [[v, false], [n, true]]) if (e) { const z = e.querySelector('.pn-dentro'); z.innerHTML = on ? M.D[sel.d].G.map(rigaGiocata).join('') : ''; z.hidden = !on; e.classList.toggle('aperto', on); e.firstElementChild.setAttribute('aria-expanded', on); }
        }
        righe.querySelectorAll('.pn-gio').forEach(e => e.classList.toggle('on', !!sel.g && +e.dataset.g === sel.g.k));
        const e = righe.querySelector('.pn-gio.on') || (vista === 'drive' && righe.querySelector('.aperto'));
        if (vai && e && scorri.scrollHeight > scorri.clientHeight + 4) { const r = e.getBoundingClientRect(), c = scorri.getBoundingClientRect(); if (r.top < c.top + 60 || r.bottom > c.bottom - 20) scorri.scrollTop += r.top - c.top - c.height * .35; }
    };
    const scegli = (n, vai = true) => { sel = n; palco(n); segna(vai); };
    const gioca = (g, vai) => g && scegli({ d: M.D.indexOf(g.D), g }, vai), ferma = () => { clearInterval(timer); timer = 0; $('[data-via]').classList.remove('on'); };
    const passo = (v) => { let k = sel.g ? sel.g.k : (v > 0 ? M.D[sel.d].G[0].k - 1 : M.D[sel.d].G[0].k); do k += v; while (M.G[k]?.servizio); if (!M.G[k]) return false; gioca(M.G[k]); return true; };
    box.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.via != null) { if (timer) return ferma(); b.classList.add('on'); passo(1); timer = setInterval(() => { if (!box.isConnected || !box.offsetParent || !passo(1)) ferma(); }, 2400); return; }
        ferma();
        if (b.dataset.passo) return void passo(+b.dataset.passo);
        if (b.dataset.g) return gioca(M.G[+b.dataset.g], false);
        if (b.dataset.pn) { vista = b.dataset.pn; aperto = -1; box.querySelectorAll('[data-pn]').forEach(x => x.classList.toggle('active', x === b)); righe.innerHTML = elenco(M, vista); scorri.scrollTop = 0; return segna(true); }
        const d = b.closest('.pn-drive'); if (!d) return;
        if (+d.dataset.d === aperto) { const z = d.querySelector('.pn-dentro'); z.hidden = true; d.classList.remove('aperto'); b.setAttribute('aria-expanded', 'false'); aperto = -1; return; }
        const y = b.getBoundingClientRect().top; scegli({ d: +d.dataset.d, g: null }, false);
        // il drive aperto prima si chiude: la riga toccata resta sotto il dito
        const dy = b.getBoundingClientRect().top - y, c = scorri.scrollHeight > scorri.clientHeight + 4 ? scorri : box.closest('.gsheet-body'); if (c && dy) c.scrollTop += dy;
    });
    if (cur) {
        const da = (e) => { const r = cur.getBoundingClientRect(); let k = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (M.G.length - 1)); while (k > 0 && M.G[k].servizio) k--; return M.G[k]; };
        // col mouse si guarda e basta, il clic sceglie; col dito si sceglie subito
        cur.addEventListener('pointermove', (e) => { if (timer) return; const g = da(e); if (e.pointerType === 'mouse' && !e.buttons) palco({ d: M.D.indexOf(g.D), g }, true); else if (g !== sel.g) gioca(g); });
        cur.addEventListener('pointerdown', (e) => { ferma(); cur.setPointerCapture?.(e.pointerId); gioca(da(e)); });
        cur.addEventListener('pointerleave', () => { if (!timer) palco(sel, true); });
        cur.addEventListener('keydown', (e) => { const v = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (v) { e.preventDefault(); ferma(); passo(v); } });
    }
    if (M.svolta && M.conP) gioca(M.svolta); else scegli({ d: 0, g: null });
    fetchPlays(s.eventId, { all: true }).then(l => { if (!box.isConnected || !l.length) return; attori = new Map(l.map(p => [p.id, p.actors])); palco(sel, true); });
}
