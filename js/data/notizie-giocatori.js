/**
 * Il trafiletto sulla situazione di un giocatore: titolo, fatto e spiegazione.
 * Lo scrive Rotowire; si legge da Sleeper (una richiesta sola anche per una rosa
 * intera, e il titolo corto che ESPN non ha). Se Sleeper non risponde, ESPN: il
 * testo e' lo stesso. Le difese non hanno notizie da nessuna delle due.
 *
 * L'indirizzo di Sleeper non e' documentato: puo' cambiare. Chi chiama questo
 * modulo nasconde il suo riquadro quando la lista e' vuota.
 */
import { CURRENT_SEASON } from '../data.js?v=601';
import { getSeasonProjections, getSeasonStats, normName } from './projections.js?v=730';

const FONTE = 'https://sleeper.com/graphql';
const DURATA_MS = 10 * 60 * 1000, SCADENZA_MS = 6000;
/** Oltre questa eta' non e' piu' la situazione di adesso. */
const VECCHIA_MS = 90 * 24 * 3600 * 1000;

const memoria = new Map();   // nome|ruolo → { at, lista }

const nudo = (nome) => normName(nome).replace(/ (jr|sr|ii|iii|iv|v)$/, '');
const chiave = (g) => `${nudo(g.name)}|${g.pos || ''}`;

/** Id Sleeper per nome uguale (a meno di Jr. e simili): mai per somiglianza, o
 *  uscirebbero le notizie di un altro. A parita' di nome vale il ruolo. */
async function idSleeper(giocatori) {
    const out = new Map();
    for (const leggi of [getSeasonProjections, getSeasonStats]) {
        const senza = giocatori.filter(g => !out.has(chiave(g)));
        if (!senza.length) break;
        const voci = [...(await leggi(Number(CURRENT_SEASON)).catch(() => new Map())).values()];
        for (const g of senza) {
            const pari = voci.filter(e => e.playerId && nudo(e.name) === nudo(g.name));
            const hit = pari.find(e => e.pos === g.pos) || (pari.length === 1 ? pari[0] : null);
            if (hit) out.set(chiave(g), String(hit.playerId));
        }
    }
    return out;
}

async function daSleeper(ids) {
    const query = `query notizie { ${ids.map(i => `p${i}: get_player_news(sport: "nfl", player_id: "${i}", limit: 20) { metadata published source }`).join(' ')} }`;
    const res = await fetch(FONTE, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(SCADENZA_MS),
        body: JSON.stringify({ operationName: 'notizie', variables: {}, query }),
    });
    const { data } = res.ok ? await res.json() : {};
    if (!data) throw new Error(`Sleeper news ${res.status}`);
    // solo Rotowire: le altre due testate raccontano lo stesso fatto
    return new Map(ids.map(i => [i, (data[`p${i}`] || []).filter(n => n.source === 'rotowire' && n.metadata).map(n => ({
        t: Number(n.published),
        // "Saquon Barkley - Moving to IR" → "Moving to IR"
        titolo: String(n.metadata.title || '').replace(/^.*? - /, '').trim(),
        fatto: String(n.metadata.description || '').trim(),
        testo: String(n.metadata.analysis || '').trim(),
    }))]));
}

async function daEspn(g) {
    const [{ fetchNotizie }, { PLAYER_ID_MAP }] = await Promise.all([import('./infortuni-partita.js?v=3'), import('./player-map.js?v=513')]);
    return (await fetchNotizie(PLAYER_ID_MAP[g.name])).map(n => ({ t: n.t, titolo: '', fatto: n.titolo, testo: n.testo }));
}

/** Map(nome → [{ t, titolo, fatto, testo }], dalla piu' fresca). `giocatori`: [{ name, pos }]. */
export async function notizieDi(giocatori) {
    const tutti = giocatori.filter(g => g.name && g.pos !== 'DEF');
    const nuovi = tutti.filter(g => !(Date.now() - memoria.get(chiave(g))?.at < DURATA_MS));
    if (nuovi.length) {
        const ids = await idSleeper(nuovi);
        const dati = ids.size ? await daSleeper([...new Set(ids.values())]).catch(e => { console.warn('[news]', e); return null; }) : new Map();
        await Promise.all(nuovi.map(async (g) => {
            const grezze = dati ? dati.get(ids.get(chiave(g))) || [] : await daEspn(g).catch(() => []);
            const lista = grezze.filter(n => n.fatto && Date.now() - n.t < VECCHIA_MS).sort((a, b) => b.t - a.t);
            memoria.set(chiave(g), { at: Date.now(), lista });
        }));
    }
    return new Map(tutti.map(g => [g.name, memoria.get(chiave(g))?.lista || []]));
}

const FISICO = /^[^()]{0,60}\([a-z][^)]*\)|\binjur|\bIR\b|\bDNP\b|practic|ruled out|questionable|doubtful|inactive|concussion/i;
// l'ultima parte: la cronaca di una partita giocata, anche se nomina l'acciacco
const A_POSTO = /\bcleared\b|injury designation|full(?:y)? (?:participa|practic)|full participant|off (?:the )?injury report|back to normal|\bwill play\b|\b(?:rushed|caught|completed|secured|gathered|carried|turned|brought in)\b[^.]*\d/i;

const FUORI = /\bruled out\b|\bout (?:for|indefinitely)\b|\b(?:to|on|onto) (?:IR|injured reserve)\b|(?:won't|will not|not) (?:going to )?play\b/i;

/** Quanto pesa il guaio fisico di cui parla: 2 non gioca, 1 in dubbio, 0 nessuno o risolto. */
export function infortunio(n) {
    const t = `${n.fatto} ${n.titolo}`;
    return !FISICO.test(t) || A_POSTO.test(t) ? 0 : FUORI.test(t) ? 2 : 1;
}
