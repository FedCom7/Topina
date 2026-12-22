/**
 * I filtri delle pagine dei giocatori (Players, Trends, NFL Teams), in un posto
 * solo: stesse voci, stessi nomi, stesso ordine in tutte le viste. Prima ogni
 * pagina aveva i suoi — il ruolo era una tendina in tre pagine e una fila di
 * pillole in Player Stats, e "Available" mancava proprio dove si cerca chi
 * prendere.
 *
 * `filtri` e' UN oggetto per pagina ({ ruolo, soloLiberi }), passato a tutte le
 * sue viste: scelto "RB" in una scheda, la scheda accanto si apre sugli RB.
 */
import { TEAMS } from '../sections/team.js?v=931';
import { pickDropdownHTML } from './dropdown-pick.js?v=2';

export const nuoviFiltri = () => ({ ruolo: 'all', soloLiberi: false });

/**
 * Le voci del ruolo. RB / WR insieme sono i due che si contendono il flex:
 * stanno subito dopo i due che uniscono, dove ci sono tutti e due.
 */
function voci(ruoli, tutti) {
    return [...(tutti ? [{ value: 'all', label: 'All positions' }] : []),
        ...ruoli.flatMap(r => (r === 'WR' && tutti && ruoli.includes('RB')
            ? [{ value: r, label: r }, { value: 'RB/WR', label: 'RB / WR' }]
            : [{ value: r, label: r }]))];
}

/** Il ruolo che vale in QUESTA vista: una scheda senza difese, con "DEF" scelto altrove, mostra tutti. */
export function ruoloValido(filtri, ruoli, ripiego = 'all') {
    return voci(ruoli, ripiego === 'all').some(v => v.value === filtri.ruolo) ? filtri.ruolo : ripiego;
}

/** Il ruolo di un giocatore passa il filtro? */
export const nelRuolo = (ruolo, pos) => ruolo === 'all' || ruolo.split('/').includes(pos);

export function tendinaRuolo(filtri, ruoli, ripiego = 'all') {
    const v = voci(ruoli, ripiego === 'all');
    return pickDropdownHTML('pos', v, v.findIndex(x => x.value === ruoloValido(filtri, ruoli, ripiego)));
}

export function tendinaMostra(filtri) {
    return pickDropdownHTML('show', [{ value: 'all', label: 'All players' }, { value: 'available', label: 'Available' }],
        filtri.soloLiberi ? 1 : 0);
}

/** Scrive la scelta di una tendina comune. `false` se la tendina non e' sua. */
export function scegliFiltro(filtri, id, valore) {
    if (id === 'pos') filtri.ruolo = valore;
    else if (id === 'show') filtri.soloLiberi = valore === 'available';
    else return false;
    return true;
}

/**
 * Chi ha questo giocatore, da una voce di `roseDellaLega()`: la targhetta col
 * nome della squadra dove c'e' posto, il pallino nelle righe strette.
 */
export function targhettaRosa(info) {
    const sq = info?.finale ? TEAMS[info.finale] : null;
    return sq ? ` <span class="an-badge ld-team-badge" style="--team-color:${sq.color}">${sq.name}</span>` : '';
}

export function pallinoRosa(info) {
    const sq = info?.finale ? TEAMS[info.finale] : null;
    return sq ? `<i class="du-own" style="--c:${sq.color}" title="On ${sq.name}'s roster"></i>` : '';
}
