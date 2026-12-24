/**
 * Movimenti di mercato NFL (ESPN), una stagione intera, divisi mossa per mossa e giocatore
 * per giocatore. ESPN da' solo frasi di tutta la lega ("Signed LB X and RB Y to the practice
 * squad. Waived…"), per anno solare, e spesso ripete la stessa mossa il giorno dopo.
 */
import { canonAbbr } from './nfl-schedule.js?v=560';
import { ESPN_TEAM_IDS } from './player-map.js?v=513';
import { NFL_TEAMS } from './nfl-teams.js?v=513';

const URL_MOSSE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/transactions?limit=1000';
const RUOLI = 'QB|RB|FB|HB|WR|TE|OT|OG|OL|LT|RT|LG|RG|C|G|T|DE|DT|DL|NT|LB|OLB|ILB|MLB|CB|S|SS|FS|DB|SAF|K|PK|P|LS|EDGE|KR|PR|WR/KR|WR/PR|G/C|C/G|T/G|G/T|OT/G|CB/S|S/CB';
const MAIUSC = "[A-Z][\\w.'’-]*";
const NOME = `(?:${MAIUSC}|de|St\\.|von|van|la|Jr|Sr|II|III|IV)`;
export const normNome = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');

/** "LBs Chris Braswell and Chad Muma" → [{ pos: 'LB', nome }…]; solo chi ha il ruolo davanti, o lo eredita dal plurale. */
export function giocatoriDi(t) {
    const out = []; let eredita = null;
    for (const p of t.replace(/, (Jr|Sr|II|III|IV)\b/g, ' $1').split(/,\s*(?:and\s+)?|\s+and\s+/)) {
        const m = p.trim().match(new RegExp(`^(?:(${RUOLI})(s)?\\s+)?(${MAIUSC}(?:\\s+${NOME})*)`));
        if (!m || (!m[1] && !eredita)) continue;
        if (m[1]) eredita = m[2] ? m[1] : null;
        out.push({ pos: m[1] || eredita, nome: m[3].replace(/[.,]$/, '') });
    }
    return out;
}

/** Una frase → { k, verso, etichetta, chi, chiFuori }. `k`: rosa | ps | inf; `verso`: 1 arriva o torna, -1 esce. */
export function leggiFrase(s) {
    const f = s.trim().replace(/practice\. squad/, 'practice squad').replace(/^agreed to terms? with/i, 'Signed').replace(/^(activat|plac|elevat|releas)(ing|e|ion)\b/i, '$1ed').replace(/^waiving/i, 'Waived').replace(/^signing/i, 'Signed').replace(/^assigned/i, 'Signed').replace(/^promoted (.*) to the active roster/i, 'Signed $1 from the practice squad to the active roster');
    const via = (f.match(/off waivers from ([A-Z][\w .]*?)(?: and |,|$)/) || [])[1];
    const pro = /practice[- ]squad/i.test(f), corpo = f.replace(/^[\w/-]+( the (contract|retirement|fifth-year option) o[fn]| draft considerations to .*? for)?\s+/i, '');
    const testa = corpo.split(/ (?:to|from|on|off|as|by|with|after|for|in exchange|who|due)\b/)[0], chi = () => { const v = giocatoriDi(testa); if (v.length) return v; const m = testa.trim().match(new RegExp(`^${MAIUSC}(?:\\s+${NOME})+$`)); return m ? [{ pos: '', nome: m[0] }] : []; };
    const R = (k, verso, etichetta) => ({ k, verso, etichetta, chi: chi(), frase: f });
    if (/^(acquired|traded)/i.test(f)) {
        const [a, b = ''] = corpo.split(/ (?:in exchange for|for) /), preso = /^acquired/i.test(f);
        // "Traded draft considerations to New England for LB X": il corpo e' gia' solo quello che si riceve
        const dc = /^traded draft/i.test(f) || (!preso && !giocatoriDi(a).length), A = giocatoriDi(a), B = giocatoriDi(b);
        return { k: 'rosa', verso: 0, etichetta: 'Trade', scambio: true, dentro: preso ? A : dc && !b ? A : B, fuori: preso ? B : dc && !b ? [] : A, testi: preso ? [a, b] : dc && !b ? [a, 'draft considerations'] : [b, a], chi: [], frase: f };
    }
    if (/^claimed/i.test(f)) return R('rosa', 1, via ? `Claimed from ${via}` : 'Claimed off waivers');
    if (/^elevated/i.test(f)) return R('ps', 1, 'Called up for the game');
    if (/^designated/i.test(f)) return R('inf', 1, 'Cleared to practice');
    if (/^(placed|reverted|moved)/i.test(f)) {
        if (/retired/i.test(f)) return R('rosa', -1, 'Retired');
        if (/practice squad/i.test(f) && !/injur/i.test(f)) return R('ps', 1, 'To the practice squad');
        const dove = /suspen/i.test(f) ? 'Suspended' : /\bPUP\b|physically unable/i.test(f) ? 'PUP list' : /non-football|\bNFI\b/i.test(f) ? 'Non-football injury list' : /exempt/i.test(f) ? 'Exempt list' : pro ? 'Practice squad injured list' : /injur/i.test(f) ? 'Injured reserve' : 'Reserve list';
        return R('inf', -1, dove);
    }
    if (/^(activated|reinstated)/i.test(f)) return R('inf', 1, /practice squad/i.test(f) ? 'Back on the practice squad' : 'Activated');
    if (/^(signed|re-signed|agreed)/i.test(f)) {
        if (/ to the practice squad/i.test(f)) return R('ps', 1, /^re-/i.test(f) ? 'Re-signed to the practice squad' : 'Practice squad');
        // "off the X practice squad": viene da un'altra squadra
        const altra = (f.match(/(?:from|off) (?:the )?([A-Z][\w. ]+?)(?:'s?|’s?)? practice squad/) || [])[1];
        if (altra) return R('rosa', 1, `From the ${altra} practice squad`);
        if (/from the practice squad|to the active roster/i.test(f) && pro) return R('ps', 1, 'Promoted to the roster');
        if (/extension/i.test(f)) return R('rosa', 1, 'Extended');
        if (/^re-|exclusive rights|restricted/i.test(f)) return R('rosa', 1, 'Re-signed');
        const anni = (f.match(/\b(one|two|three|four|five|six)-year/i) || [])[1];
        return R('rosa', 1, /rookie|UDFA/i.test(f) ? 'Rookie contract' : /futures?/i.test(f) ? 'Futures contract' : anni ? `Signed, ${anni.toLowerCase()} ${/one/i.test(anni) ? 'year' : 'years'}` : 'Signed');
    }
    if (/^suspended/i.test(f)) return R('inf', -1, 'Suspended');
    if (/^exercised/i.test(f)) return R('rosa', 1, 'Fifth-year option');
    if (/^(waived|released|terminated)/i.test(f)) {
        if (pro) return R('ps', -1, 'Released from the practice squad');
        return R('rosa', -1, /settlement/i.test(f) ? 'Injury settlement' : /^waived\/injured/i.test(f) ? 'Waived, injured' : /^waived/i.test(f) ? 'Waived' : 'Released');
    }
    if (/^announced the retirement/i.test(f)) return R('rosa', -1, 'Retired');
    return null;
}

/** Quante lettere cambiano fra due parole. */
function distanza(a, b) {
    let r = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; }
    return r[b.length];
}
/** ESPN sbaglia i cognomi ("Espenesa" per Epenesa): stesso nome e una o due lettere diverse → vale la grafia piu' usata. */
function correggiNomi(v) {
    const T = v.flatMap(m => (m.scambio ? [...m.dentro, ...m.fuori] : m.chi)), q = new Map(), giusto = new Map();
    for (const g of T) q.set(g.nome, (q.get(g.nome) || 0) + 1);
    const nomi = [...q].sort((a, b) => b[1] - a[1]).map(x => x[0]), parti = (n) => { const i = n.indexOf(' '); return [n.slice(0, i), n.slice(i + 1)]; };
    nomi.forEach((n, i) => { const [nome, cogn] = parti(n); if (cogn.length < 6) return; const g = nomi.slice(0, i).find(x => { const [a, b] = parti(x); return a === nome && b[0] === cogn[0] && b.length >= 6 && distanza(b, cogn) <= 2; }); if (g) giusto.set(n, giusto.get(g) || g); });
    for (const g of T) g.nome = giusto.get(g.nome) || g.nome;
}
const GIRI = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th' };
/** "WR X and a conditional 2027 fifth-round pick" → [{ n, p }, 'Conditional 2027 5th-round pick']. */
export function cose(t) {
    return String(t || '').split(/,\s*(?:and\s+)?|\s+and\s+/).flatMap(p => {
        const g = p.match(/\b(first|second|third|fourth|fifth|sixth|seventh)[- ]round/i);
        if (g) return [`${/conditional/i.test(p) ? 'Conditional ' : ''}${(p.match(/\b20\d\d\b/) || [''])[0]} ${GIRI[g[1].toLowerCase()]}-round pick`.replace(/  +/g, ' ').trim()];
        if (/considerations|undisclosed|\bpicks?\b/i.test(p)) return ['Draft considerations'];
        return giocatoriDi(p).map(c => ({ n: c.nome, p: c.pos }));
    });
}
/** Frasi di una squadra → mosse in ordine, dalla piu' recente, senza i doppioni del giorno dopo. */
export function dividi(frasi) {
    const v = [];
    for (const t of [...frasi].sort((a, b) => new Date(b.date) - new Date(a.date))) {
        for (const s of (t.description || '').trim().replace(/\.$/, '').split(/(?<=[a-z)\]0-9]|Jr|Sr|I)\.\s+(?=[A-Z])/)) { const m = leggiFrase(s); if (m && (m.scambio || m.chi.length)) v.push({ ...m, data: t.date }); }
    }
    correggiNomi(v);
    // stessa mossa, stesso giocatore, entro tre giorni: resta quella che dice di piu'. ESPN corregge
    // anche il nome ("Jalen" / "Jaden Davis"), quindi conta il cognome col ruolo.
    const cogn = (g) => normNome(g.nome.split(' ').slice(1).join(' ') || g.nome), vicini = (a, b) => Math.abs(new Date(a) - new Date(b)) <= 3 * 864e5, visti = [];
    for (const m of v) {
        if (m.scambio) {
            const id = [...m.dentro, ...m.fuori].map(cogn).sort().join();
            const g = visti.find(x => x.id === id && id && vicini(x.data, m.data)); if (g) { m.doppio = true; continue; }
            visti.push({ id, data: m.data }); continue;
        }
        m.chi = m.chi.filter(p => {
            const id = `${cogn(p)} ${m.k === 'inf' ? 'inf' : m.verso < 0 ? 'via' : m.k} ${m.verso}`, g = visti.find(x => x.id === id && vicini(x.data, m.data) && (x.n[0] === p.nome[0] || !p.nome.includes(' ')));
            if (g) { if (m.k === 'ps' && g.m.k === 'rosa' && g.m.chi.length === 1) { g.m.k = 'ps'; g.m.etichetta = m.etichetta; } else if (m.etichetta.length > g.m.etichetta.length && m.etichetta.startsWith(g.m.etichetta.split(' ')[0]) && g.m.chi.length === 1) g.m.etichetta = m.etichetta; return false; }
            visti.push({ id, data: m.data, n: p.nome, m }); return true;
        });
    }
    return v.filter(m => !m.doppio && (m.scambio || m.chi.length));
}

const pagine = {};
const pagina = (anno, p) => (pagine[`${anno}-${p}`] ??= fetch(`${URL_MOSSE}&season=${anno}&page=${p}`).then(r => (r.ok ? r.json() : null)).catch(() => null).then(d => { if (!d) delete pagine[`${anno}-${p}`]; return d; }));
async function annoSolare(anno) {
    const uno = await pagina(anno, 1); if (!uno) return null;
    const altre = await Promise.all(Array.from({ length: Math.max(0, (uno.pageCount || 1) - 1) }, (_, i) => pagina(anno, i + 2)));
    return [uno, ...altre].flatMap(d => d?.transactions || []);
}

/** Le squadre nominate in una frase: per soprannome, o per citta' quando la citta' ne ha una sola. */
function squadreIn(t) {
    const S = Object.entries(NFL_TEAMS).map(([abbr, x]) => { const i = x.name.lastIndexOf(' '); return { abbr, citta: x.name.slice(0, i), nick: x.name.slice(i + 1) }; });
    return S.filter(s => new RegExp(`\\b${s.nick}\\b`).test(t) || (!/^(New York|Los Angeles)$/.test(s.citta) && new RegExp(`\\b${s.citta}\\b`).test(t))).map(s => s.abbr);
}

/** Tutta la stagione di una squadra: dal 15 febbraio (dopo il Super Bowl) al 14 febbraio dopo. */
export async function getMosse(abbr, year) {
    const id = String(ESPN_TEAM_IDS[canonAbbr(abbr)] || ''), da = `${year}-02-15`, a = `${year + 1}-02-15`;
    const anni = await Promise.all([annoSolare(year), new Date() >= new Date(`${year + 1}-01-01`) ? annoSolare(year + 1) : []]);
    if (!anni[0]) return null;
    const lega = anni.flatMap(x => x || []).filter(t => t.date >= da && t.date < a), io = canonAbbr(abbr);
    const M = dividi(lega.filter(t => String(t.team?.id) === id)), altra = (f) => squadreIn(f).find(x => canonAbbr(x) !== io) || null;
    // con chi: scambi, waiver e practice squad altrui nominano l'altra squadra
    for (const m of M) if (m.scambio || /^(Claimed from|From the)/.test(m.etichetta)) m.con = altra(m.scambio ? m.frase : m.etichetta);
    // chi ci e' stato preso lo dicono solo le frasi delle altre squadre
    const sigla = Object.fromEntries(Object.entries(ESPN_TEAM_IDS).map(([k, v]) => [String(v), k])), per = {};
    for (const t of lega) if (String(t.team?.id) !== id && /waivers from|practice squad/i.test(t.description || '') && squadreIn(t.description).some(x => canonAbbr(x) === io)) (per[t.team?.id] ??= []).push(t);
    M.persi = Object.entries(per).flatMap(([k, l]) => dividi(l).filter(m => !m.scambio && /^(Claimed from|From the)/.test(m.etichetta) && squadreIn(m.etichetta).some(x => canonAbbr(x) === io)).flatMap(m => m.chi.map(c => ({ ...c, con: canonAbbr(sigla[k]), come: /^Claimed/.test(m.etichetta) ? 'Waivers' : 'Practice squad', data: m.data, frase: m.frase }))));
    // a volte la frase non dice con chi ("Acquired LB X in exchange for…"): lo dice quella dell'altra squadra
    for (const m of M) if (m.scambio && !m.con) {
        const nomi = [...m.dentro, ...m.fuori].map(c => c.nome), t = nomi.length && lega.find(x => String(x.team?.id) !== id && /acquired|traded/i.test(x.description || '') && nomi.some(n => x.description.includes(n)) && Math.abs(Date.parse(x.date) - Date.parse(m.data)) < 7 * 864e5);
        if (t) m.con = canonAbbr(sigla[t.team.id]);
    }
    // chi e' arrivato per scambio in ogni squadra: serve a non contarlo fra i free agent nel confronto di lega
    M.scambiLega = {}; for (const t of lega) if (/^(acquired|traded)|\. (Acquired|Traded)/i.test(t.description || '')) for (const m of dividi([t])) if (m.scambio) for (const c of m.dentro) (M.scambiLega[canonAbbr(sigla[t.team?.id])] ??= new Set()).add(normNome(c.nome));
    return M;
}
