/**
 * Fino a quando Live e home mostrano la giornata appena finita.
 *
 * ESPN passa alla settimana dopo il martedi' mattina (verso le 9 italiane),
 * poche ore dopo il Monday Night: chi si svegliava trovava gia' la giornata
 * FUTURA, tutta a zero, e il risultato lo vedeva solo nel Game Center. I dati
 * si elaborano come sempre; qui si decide solo quale settimana sta in vetrina.
 */
const ORA_CAMBIO = 14;   // martedi', ora italiana

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
function romana(d) {
    const p = Object.fromEntries(fmt.formatToParts(d).map(x => [x.type, x.value]));
    return { giorno: p.weekday, ora: Number(p.hour) };
}

/** Martedi' prima delle 14: resta in vetrina la giornata chiusa. */
export function inVetrina(d = new Date()) {
    const { giorno, ora } = romana(d);
    return giorno === 'Tue' && ora < ORA_CAMBIO;
}

/** Il prossimo cambio (martedi' alle 14 italiane), in ms. */
export function prossimoCambio(da = Date.now()) {
    const H = 3600e3;
    for (let t = (Math.floor(da / H) + 1) * H; ; t += H) {
        const { giorno, ora } = romana(new Date(t));
        if (giorno === 'Tue' && ora === ORA_CAMBIO) return t;
    }
}
