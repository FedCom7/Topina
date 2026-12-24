/**
 * La figurina del giocatore, una sola per tutto il sito: scheda, Hall of Fame,
 * Draft Recap, home, All-Pro e Franchise Players. CSS `.pm-panini*` in main.css.
 *
 * Fondo pieno nel colore della squadra NFL con lo stemma in filigrana, foto
 * scontornata, cognome grande in basso. Senza squadra NFL prende `--team-color`
 * di chi la contiene e, con `stemma`, il logo della squadra di lega. Oro solo per chi è eletto nella Hall of Fame.
 *
 * Niente import che tocchino Firebase: la usa anche preview-player-card.html.
 */
import { getTeamIdentity } from '../data/nfl-teams.js?v=513';

/** Colori che col testo bianco non si leggono: qui si scuriscono, la palette resta com'è. */
const TINTA_CARTA = { NO: '#8a7340' };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Data di nascita · altezza (m) · peso (kg). */
function bioLine(info) {
    if (!info) return '';
    const d = info.birth_date ? new Date(`${String(info.birth_date).slice(0, 10)}T12:00:00`) : null;
    const h = parseFloat(info.height), w = parseFloat(info.weight);
    return [
        d && !isNaN(d) && d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        h && `${(h * 0.0254).toFixed(2)} m`,
        w && `${Math.round(w * 0.453592)} kg`,
    ].filter(Boolean).join(' · ');
}

/** "James Cook III" → ["James", "Cook III"]; "Amon-Ra St. Brown" → ["Amon-Ra", "St. Brown"]. */
export function dividiNome(name) {
    const parole = name.trim().split(/\s+/);
    let i = parole.length - 1;
    while (i > 0 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(parole[i])) i--;
    if (i > 1 && /^st\.?$/i.test(parole[i - 1])) i--;
    return [parole.slice(0, i).join(' '), parole.slice(i).join(' ')];
}

/** I traguardi di carriera. A parte, perché le card sparse per il sito li ricevono dopo. */
export function paniniBadgesHTML(career) {
    if (!career) return '';
    const targa = (n, testo, cls) => n ? `<span class="pm-panini-targa ${cls}">${n}× ${testo}</span>` : '';
    return targa(career.mvp, 'MVP', 'is-mvp') + targa(career.sbWins, 'SB', 'is-sb')
        + targa(career.firstTeam, 'AP1', 'is-ap1') + targa(career.secondTeam, 'AP2', 'is-ap2');
}

/** `info`, `career` e `hofYear` sono facoltativi: mancano mentre la scheda si carica.
 *  `stemma`: il logo di una squadra di lega (URL) al posto di quello NFL, con la sua
 *  correzione ottica in `scalaStemma` (TEAM_LOGO_SCALE). */
export function paniniCard({ name, pos, nfl, info, career, hofYear, stemma, scalaStemma = 1, compact = false }) {
    const [nome, cognome] = dividiNome(name);
    const tinta = nfl ? TINTA_CARTA[nfl] || getTeamIdentity(nfl)?.color : null;
    const logo = stemma || (nfl ? `https://a.espncdn.com/i/teamlogos/nfl/500/${esc(nfl.toLowerCase())}.png` : '');
    const n = career?.seasons.size;
    const sotto = compact ? [] : [bioLine(info), n && `${n} Topina season${n === 1 ? '' : 's'}`].filter(Boolean);
    return `
    <div class="pm-panini${hofYear ? ' pm-panini--gold' : ''}" style="--len:${Math.max(cognome.length, 6)}${tinta ? `;--nfl:${tinta}` : ''}">
        <div class="pm-panini-inner">
            ${logo ? `<img class="pm-panini-stemma" src="${logo}"${scalaStemma !== 1 ? ` style="scale:${scalaStemma}"` : ''} alt="" onerror="this.remove()">` : ''}
            <img class="pm-headshot pm-panini-photo" src="images/fallback-player.svg" alt=""
                 data-player-name="${esc(name)}" data-team="${esc(nfl || '')}" data-pos="${esc(pos || '')}">
            ${pos ? `<span class="pm-panini-pos">${esc(pos)}<span class="pm-panini-num" data-jersey hidden></span></span>` : ''}
            <div class="pm-panini-badges">${paniniBadgesHTML(career)}</div>
            <div class="pm-panini-nome">
                ${nome ? `<span>${esc(nome)}</span>` : ''}<strong>${esc(cognome)}</strong>
                ${sotto.map(t => `<small>${esc(t)}</small>`).join('')}
            </div>
        </div>
    </div>`;
}
