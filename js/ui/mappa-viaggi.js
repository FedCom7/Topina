/**
 * La stagione sulla carta geografica, in cima alla linguetta Schedule (calendario-squadra.js).
 * Stati Uniti a puntini; attorno al logo di casa un cerchietto per ogni avversaria che viene, nelle
 * altre citta' avversario, settimana, risultato e tv. Una linea sola va da una partita alla successiva. All'estero il paese e' disegnato
 * a parte. Sotto, la stagione in fila su tre livelli (casa, trasferta, estero) da' l'ordine: la
 * partita scelta accende il suo tratto e lascia visibili quelli gia' fatti. Le partite in casa stanno in colonna. CSS `.mu-*`.
 */
import { testa, nick, logoSvg, logoNfl } from './hub-nfl.js?v=2';
import { esc } from '../data/player-search-core.js?v=633';

/* Contorno dei 48 stati (us-atlas, dominio pubblico), semplificato e gia' proiettato: x da 0 a 1000. */
const USA = [51,10,53,5,62,14,76,17,78,23,81,20,82,26,70,36,74,36,70,35,83,26,79,40,76,39,75,43,74,39,76,44,83,40,83,32,88,26,87,19,87,23,85,21,88,17,84,13,89,11,87,0,205,29,328,49,411,57,496,60,525,60,524,51,528,51,533,66,547,71,560,68,565,70,570,78,575,74,583,81,594,76,596,79,617,80,595,92,576,111,578,114,596,107,598,108,595,116,598,113,604,116,627,104,643,91,647,93,639,98,636,109,641,104,639,107,647,105,655,114,664,114,675,107,691,104,694,103,694,110,708,107,707,116,714,119,719,116,721,120,701,120,700,125,687,120,684,124,674,125,669,134,670,127,663,133,662,129,648,157,649,162,664,142,657,161,652,193,656,216,666,231,677,226,683,212,683,199,675,182,675,171,681,149,689,141,690,153,691,140,699,136,695,132,696,127,710,129,725,136,729,158,720,173,725,177,729,168,737,163,742,168,749,189,748,198,746,200,746,196,743,197,735,221,753,227,766,222,808,189,812,183,806,172,817,167,842,165,853,156,851,149,853,147,848,145,849,141,867,117,924,102,926,95,934,95,939,76,938,57,945,35,952,40,962,33,971,38,980,70,987,70,988,77,995,79,1000,86,997,92,994,91,993,97,989,96,986,102,983,102,984,105,981,106,978,102,979,112,973,102,970,105,971,116,955,128,951,138,949,150,954,154,950,164,955,165,963,174,970,171,964,166,968,166,972,177,971,174,965,176,956,185,961,180,958,176,952,185,950,181,949,185,950,179,946,178,947,188,923,196,912,206,910,212,935,197,939,200,943,197,921,213,909,218,906,216,903,221,909,221,911,237,901,260,900,255,886,251,885,245,885,251,898,264,901,274,891,309,889,304,892,287,888,289,886,278,883,282,879,280,877,274,882,274,876,272,877,266,874,268,878,250,874,257,872,255,871,260,869,259,873,265,871,271,879,288,864,280,860,283,862,276,859,277,859,283,864,282,867,286,882,291,881,298,869,291,882,299,884,305,881,303,883,306,880,307,885,312,872,309,877,309,882,315,891,313,906,338,893,322,899,332,891,329,894,332,886,332,889,334,885,337,881,331,883,339,894,335,896,343,897,336,899,335,903,343,896,352,890,352,887,349,889,348,886,349,888,352,879,351,890,354,885,363,882,363,895,360,892,369,889,369,892,369,900,358,892,371,883,371,874,379,868,394,860,394,852,400,844,419,840,420,833,431,824,435,825,439,819,441,822,443,813,456,810,475,812,486,822,508,839,532,840,541,856,570,858,594,855,606,858,601,852,615,853,609,840,613,833,600,824,598,818,586,810,580,812,573,808,579,796,561,801,551,799,553,795,549,798,554,796,559,792,554,792,528,789,523,784,524,769,507,755,504,754,509,739,515,741,517,748,513,741,518,734,517,732,510,713,502,678,509,682,507,676,498,675,507,650,508,639,517,644,520,647,515,650,519,653,517,649,525,644,526,648,532,659,536,650,543,653,536,641,534,633,540,628,534,625,535,619,541,609,536,613,535,606,532,603,526,598,527,598,524,591,526,595,529,590,531,564,526,538,537,543,533,537,532,537,527,533,529,534,538,529,543,538,537,496,566,485,579,481,592,486,616,481,604,482,585,488,572,502,560,496,562,495,560,491,567,486,566,489,569,485,574,478,573,484,577,480,586,475,587,480,587,479,603,486,619,479,621,475,617,463,616,444,607,436,592,435,579,419,561,412,541,397,524,378,520,371,523,360,540,354,539,332,522,326,498,298,467,262,462,260,473,202,465,132,423,135,418,86,413,83,392,74,380,68,378,67,371,56,366,50,357,30,348,33,335,18,301,22,286,14,277,16,263,22,273,19,259,22,256,18,255,16,262,8,255,11,249,2,229,6,208,0,190,14,169,15,134,30,111,48,58,56,59,47,57,50,48,50,55,55,48,51,46,51,42,56,42,52,39,50,41,51,10];
/** Proiezione di Albers con le stesse costanti del contorno. */
function albers(la, lo) {
    const r = Math.PI / 180, n = .6028370046288244, R = Math.sqrt(1.351221325417899 - 2 * n * Math.sin(la * r)) / n, h = n * (lo + 96) * r;
    return [(R * Math.sin(h) + .3688841452039383) * 1385.0493515326652, (R * Math.cos(h) - 1.3032624269880215 + .24474281920622132) * 1385.0493515326652];
}
/* I paesi delle partite all'estero, in un riquadro da 100: `o` origine e scala, `p` i contorni (world-atlas, dominio pubblico). */
const PAESI = {"Spain":{"o":[-9.236,43.765,7.3759,9.6138],"w":100,"h":74,"p":[[91,38,94,39,91,43,86,40,90,37,92,37,91,38],[55,3,58,5,58,7,68,10,73,10,73,9,78,10,79,13,92,13,92,18,83,24,76,26,73,28,75,29,66,41,67,45,70,48,64,52,62,59,56,61,52,67,36,68,30,71,27,74,24,73,21,69,22,66,21,67,17,62,13,63,13,59,17,54,14,51,17,45,13,39,17,38,17,27,22,21,20,20,19,18,8,19,7,16,3,18,4,13,3,11,1,11,2,9,0,8,0,6,11,0,16,2,25,1,35,3,55,3]]},"Mexico":{"o":[-117.129,32.716,3.2861,3.5869],"w":100,"h":65,"p":[[0,1,8,0,20,5,35,3,46,13,48,11,52,11,59,22,66,24,63,37,70,50,74,52,81,50,84,51,87,48,88,42,99,40,100,41,96,52,95,50,92,53,86,53,86,55,85,55,88,60,83,60,82,65,75,59,76,60,73,58,68,61,45,52,38,46,39,40,37,36,30,27,26,25,26,22,16,13,13,6,7,3,8,9,18,22,21,30,25,33,23,35,17,28,16,23,7,18,10,18,10,15,5,11,0,1]]},"Ireland":{"o":[-10.392,55.365,15.3119,25.6929],"w":67,"h":100,"p":[[49,7,46,9,43,15,38,17,40,20,34,23,39,30,43,31,47,32,52,25,57,31,57,34,65,34,62,37,65,46,67,63,64,73,60,78,62,80,54,82,52,80,52,82,44,84,36,91,30,89,31,93,24,97,8,100,13,95,4,97,12,90,5,92,1,92,0,90,7,83,0,83,1,81,4,79,9,80,7,76,12,72,25,69,21,67,19,70,13,70,7,72,13,66,17,58,22,55,13,55,12,52,8,52,9,51,5,50,4,47,10,45,7,44,7,42,12,40,12,38,7,39,8,33,7,33,6,30,5,31,5,30,13,27,16,27,19,30,21,28,28,29,27,26,33,22,35,19,30,19,25,18,31,12,32,6,40,5,40,3,42,3,43,6,42,10,45,8,44,3,47,2,47,0,53,3,49,7]]},"Germany":{"o":[5.859,55.058,8.0605,12.8551],"w":74,"h":100,"p":[[30,97,22,94,21,96,14,96,14,89,18,78,7,76,4,72,5,68,2,64,4,59,0,52,2,50,3,47,1,42,7,40,9,36,7,32,9,31,11,27,10,22,11,18,17,18,18,20,20,19,21,21,22,15,27,15,32,19,25,15,25,10,22,10,25,7,23,2,30,3,34,5,32,8,42,9,41,14,45,14,54,8,63,12,65,15,68,17,69,24,67,28,71,33,72,38,70,41,74,49,72,54,68,52,69,53,57,60,54,60,52,63,50,61,54,66,53,68,55,73,64,81,63,84,61,83,61,86,56,89,58,97,51,94,42,99,37,96,35,100,33,97,30,97]]},"France":{"o":[-4.761,51.096,6.9845,10.0987],"w":100,"h":98,"p":[[99,84,100,90,97,98,95,96,93,88,98,85,99,82,99,84],[86,35,82,37,75,49,81,47,82,52,81,54,83,58,80,61,82,63,81,68,87,70,86,74,76,81,69,77,61,76,55,83,56,88,47,88,45,86,39,83,38,85,33,85,23,81,23,79,21,78,23,76,26,65,25,65,26,56,29,62,25,54,26,54,25,48,21,46,19,43,18,40,21,39,16,38,16,37,14,35,3,33,1,31,3,30,1,28,4,28,0,27,11,23,14,26,24,25,20,14,24,14,25,17,32,18,36,17,34,16,35,14,44,9,45,2,51,0,53,3,55,3,59,8,62,9,62,11,65,11,67,10,67,13,72,16,77,16,80,20,90,21,86,30,86,35]]},"Brazil":{"o":[-74.001,5.257,2.4853,2.5641],"w":97,"h":100,"p":[[18,10,21,12,26,8,23,3,28,4,33,0,35,0,35,7,38,10,45,9,45,7,52,8,56,2,60,10,53,17,57,16,59,19,61,18,61,20,64,15,66,15,73,18,73,22,76,20,85,21,96,28,97,35,89,46,87,46,87,59,82,70,79,72,73,73,63,79,63,87,55,96,58,92,56,90,51,100,52,97,50,96,41,91,50,83,51,81,48,79,49,75,46,75,45,71,40,70,39,64,41,60,39,55,34,55,34,49,22,44,21,38,13,42,8,42,9,38,5,39,2,38,0,33,3,27,10,25,11,17,10,12,12,12,10,9,16,8,18,10]]},"Australia":{"o":[112.91,-10.053,2.4567,2.7532],"w":100,"h":92,"p":[[74,5,76,12,80,13,82,25,88,28,90,34,93,34,93,37,99,44,100,51,98,59,94,65,91,76,86,77,82,79,82,80,80,78,78,78,79,77,75,79,70,78,66,75,65,70,62,70,62,66,61,69,59,69,61,65,61,62,56,69,52,62,45,59,32,61,26,66,17,66,12,69,5,67,7,60,1,44,2,45,1,43,3,45,1,40,3,33,3,34,9,29,20,26,23,22,23,19,25,18,26,21,26,17,29,17,28,15,32,11,36,11,37,15,38,13,41,14,40,12,44,7,49,6,47,3,54,6,57,5,57,7,58,5,59,6,55,13,68,21,70,17,72,2,73,2,74,5],[79,85,87,85,86,91,84,90,83,92,81,92,78,86,79,85]]},"England":{"o":[-8.145,59.348,6.1987,10.7229],"w":61,"h":100,"p":[[34,83,28,85,23,82,20,83,18,80,25,75,25,69,21,70,24,67,29,64,31,65,31,63,33,65,31,63,33,55,31,56,28,51,32,47,26,49,21,48,20,50,19,48,21,41,21,34,18,37,20,33,17,36,16,42,15,43,18,28,15,30,12,28,15,27,15,17,19,16,17,14,19,12,20,8,32,8,31,11,26,15,27,16,25,19,30,18,39,19,35,29,30,32,33,32,34,33,30,36,27,35,37,37,40,41,43,50,50,56,51,62,46,60,52,64,51,69,52,70,57,69,61,72,60,78,55,82,56,83,53,85,59,86,56,90,52,92,42,91,38,94,32,93,29,93,28,98,24,96,19,100,16,100,25,87,31,87,34,83],[12,56,9,57,7,53,5,56,0,53,7,45,12,44,15,49,14,50,16,51,16,54,12,56]]}};
/* Gli stadi: latitudine, longitudine, e il paese se non sono gli Stati Uniti. */
const LUOGHI = { Arlington: [32.75, -97.09], Atlanta: [33.76, -84.4], Baltimore: [39.28, -76.62], Carson: [33.86, -118.26], Charlotte: [35.23, -80.85], Chicago: [41.86, -87.62], Cincinnati: [39.1, -84.52], Cleveland: [41.51, -81.7], Denver: [39.74, -105.02], Detroit: [42.34, -83.05], 'East Rutherford': [40.81, -74.07], Foxborough: [42.09, -71.26], Glendale: [33.53, -112.26], 'Green Bay': [44.5, -88.06], Houston: [29.68, -95.41], Indianapolis: [39.76, -86.16], Inglewood: [33.95, -118.34], Jacksonville: [30.32, -81.64], 'Kansas City': [39.05, -94.48], Landover: [38.91, -76.86], 'Las Vegas': [36.09, -115.18], 'Los Angeles': [34.01, -118.29], 'Miami Gardens': [25.96, -80.24], Minneapolis: [44.97, -93.26], Nashville: [36.17, -86.77], 'New Orleans': [29.95, -90.08], Oakland: [37.75, -122.2], 'Orchard Park': [42.77, -78.79], Philadelphia: [39.9, -75.17], Pittsburgh: [40.45, -80.02], 'Santa Clara': [37.4, -121.97], Seattle: [47.6, -122.33], Tampa: [27.98, -82.5],
    Dublin: [53.36, -6.25, 'Ireland'], London: [51.56, -.2, 'England'], Berlin: [52.51, 13.24, 'Germany'], Paris: [48.92, 2.36, 'France'], Frankfurt: [50.07, 8.65, 'Germany'], Munich: [48.22, 11.62, 'Germany'], Madrid: [40.45, -3.69, 'Spain'], 'Mexico City': [19.3, -99.15, 'Mexico'], 'Sao Paulo': [-23.55, -46.47, 'Brazil'], 'Rio De Janeiro': [-22.91, -43.23, 'Brazil'], Melbourne: [-37.82, 144.98, 'Australia'] };
const DI = { ARI: 'Glendale', ATL: 'Atlanta', BAL: 'Baltimore', BUF: 'Orchard Park', CAR: 'Charlotte', CHI: 'Chicago', CIN: 'Cincinnati', CLE: 'Cleveland', DAL: 'Arlington', DEN: 'Denver', DET: 'Detroit', GB: 'Green Bay', HOU: 'Houston', IND: 'Indianapolis', JAX: 'Jacksonville', KC: 'Kansas City', LAC: 'Inglewood', LAR: 'Inglewood', LV: 'Las Vegas', MIA: 'Miami Gardens', MIN: 'Minneapolis', NE: 'Foxborough', NO: 'New Orleans', NYG: 'East Rutherford', NYJ: 'East Rutherford', PHI: 'Philadelphia', PIT: 'Pittsburgh', SEA: 'Seattle', SF: 'Santa Clara', TB: 'Tampa', TEN: 'Nashville', WAS: 'Landover' };
const pulita = (c) => String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^St\. Denis$|^Saint-Denis$/, 'Paris');
const miglia = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 7918 * Math.asin(Math.sqrt(h)); };
const f1 = (n) => n.toFixed(1), num = (n) => (Math.round(n / 10) * 10).toLocaleString('en-US');

export const pulitaCitta = pulita;
/** Il paese di una partita all'estero, o null. */
export const estero = (g) => LUOGHI[pulita(g.citta)]?.[2] || null;

/** Le partite col loro posto e la distanza da casa. */
function viaggio(V, abbr) {
    const inCasa = {}; V.forEach(g => { const c = pulita(g.citta); if (g.casa && !g.neutro && LUOGHI[c]) inCasa[c] = (inCasa[c] || 0) + 1; });
    const casa = Object.keys(inCasa).sort((a, b) => inCasa[b] - inCasa[a])[0] || DI[abbr];
    const T = V.filter(x => x.seasonType >= 2).map(g => { const c = pulita(g.citta), dove = LUOGHI[c] ? c : g.neutro ? null : g.casa ? casa : DI[g.opp]; return dove && LUOGHI[casa] ? { g, dove, via: dove !== casa, paese: LUOGHI[dove][2] || null, mi: miglia(LUOGHI[casa], LUOGHI[dove]) } : null; }).filter(Boolean);
    T.forEach((t, k) => { t.k = k; }); return { casa, T };
}
const TURNO = { 'Wild Card': 'WC', Divisional: 'DIV', Conference: 'CC', 'Super Bowl': 'SB' };
export const turno = (g) => (g.seasonType === 3 ? Object.entries(TURNO).find(([k]) => (g.weekText || '').startsWith(k))?.[1] || 'PO' : String(g.weekNum));
const quando = (g, corto) => { const o = { timeZone: 'Europe/Rome' }, d = new Date(g.date); if (!g.date || Number.isNaN(+d)) return 'Date TBD'; const s = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...o }); return corto || g.timeValid === false ? s : `${s}, ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', ...o })}`; };
export const primo = (g, corto) => (g.viva ? `Live ${g.score}–${g.oppScore}` : g.punti ? `${g.esito} ${g.score}–${g.oppScore}` : quando(g, corto));
const stato = (g) => (g.esito === 'W' ? 'vinta' : g.punti ? 'persa' : 'futura');
/** Un contorno riempito di puntini su righe sfalsate. `anelli`: liste piatte x,y; `k` la scala, `passo` in pixel. */
function puntini(anelli, k, X, Y, passo) {
    const lati = anelli.flatMap(a => { const v = []; for (let i = 0; i < a.length; i += 2) v.push([a[i], a[i + 1]]); return v.map((p, i) => [...p, ...v[(i + 1) % v.length]]); }), giu = Math.max(...lati.map(l => l[1])), largo = Math.max(...lati.map(l => l[0])); let d = '';
    for (let j = 0, y = .01; y < giu; j++, y = .01 + j * passo * .87 / k) {
        const tagli = lati.filter(([, b, , e]) => (b > y) !== (e > y)).map(([a, b, c, e]) => a + (y - b) / (e - b) * (c - a));
        for (let x = j % 2 ? passo / 2 / k : 0; x < largo; x += passo / k) if (tagli.filter(t => t < x).length % 2) d += `M${f1(X + x * k)},${f1(Y + y * k)}h0`;
    }
    return d;
}
/** Il numero della settimana, appoggiato al logo: e' lui che da' l'ordine. */
const targhetta = (g, x, y, r) => { const t = turno(g), w = Math.max(2 * r, t.length * r * .92 + r * .7); return `<g class="mu-num"><rect x="${f1(x - w / 2)}" y="${f1(y - r)}" width="${f1(w)}" height="${2 * r}" rx="${r}"/><text x="${f1(x)}" y="${f1(y)}" dy=".36em" text-anchor="middle" style="font-size:${f1(r * 1.35)}px">${t}</text></g>`; };

function mappaSVG(J, W, stretta, { apri, punta, abbr }) {
    const paesi = [...new Set(J.T.filter(t => t.paese).map(t => t.paese))], X = stretta ? 8 : 18, Y = stretta ? 44 : 22, fuori = !stretta && paesi.length, k = (W - 2 * X - (stretta ? 14 : fuori ? 176 : 84)) / 1000, lg = stretta ? 22 : 30, corpo = stretta ? 11.5 : 13.5, hh = lg + 6;
    // all'estero: il paese in un angolo suo, a destra su computer e sotto gli Stati Uniti sul telefono
    const lato = stretta ? 70 : 92, alti = {}; let yy = stretta ? Y + 640 * k + 60 : Y;
    paesi.forEach((n, i) => { const D = PAESI[n], z = lato / 100, l = J.T.filter(t => t.paese === n), x = stretta ? X : W - 154; alti[n] = { D, z, x, y: yy + (stretta ? 0 : 40), l, lx: stretta ? X + lato + 14 : x, ly: stretta ? yy + 36 : yy + 40 + D.h * z + 10, tx: stretta ? X + lato + 14 : x, ty: stretta ? yy + 10 : yy + 13 }; yy = Math.max(alti[n].y + D.h * z, alti[n].ly + l.length * (hh + 4)) + (stretta ? 20 : 26); });
    const H = Math.max(Y + 640 * k + (stretta ? 52 : 30), paesi.length ? yy : 0), P = (c) => { const [la, lo, n] = LUOGHI[c]; if (!n) { const [a, b] = albers(la, lo); return [X + a * k, Y + b * k]; } const { D, z, x, y } = alti[n]; return [x + (lo - D.o[0]) * D.o[2] * z, y + (D.o[1] - la) * D.o[3] * z]; };
    // casa: il logo e attorno un cerchietto per ogni avversaria che viene, in senso orario
    const R = stretta ? 14 : 20, via = J.T.filter(t => t.via), inCasa = J.T.filter(t => !t.via), rc = stretta ? 8.5 : 13, giro = Math.max(R + rc + 5, inCasa.length * (2 * rc + (stretta ? 2.5 : 5)) / 6.283), RT = giro + rc + (stretta ? 12 : 15);
    const [px, py] = P(J.casa), cx = Math.max(RT, Math.min(W - RT, px)), cy = py;
    // una citta' troppo vicina a casa finirebbe sotto l'anello: si sposta appena fuori, nella sua direzione
    const posto = (t) => { const [x, y] = P(t.dove), d = Math.hypot(x - cx, y - cy); if (t.paese || d > RT + 6) return [x, y]; const u = d < 2 ? 0 : (x - cx) / d, w = d < 2 ? 1 : (y - cy) / d; return [cx + u * (RT + 7), cy + w * (RT + 7)]; };
    const anello = (g0) => (t) => { if (t.via) return posto(t); const an = g0 + inCasa.indexOf(t) * 2 * Math.PI / inCasa.length; return [cx + Math.sin(an) * giro, cy - Math.cos(an) * giro]; };
    // l'anello si gira finche' la linea della stagione e' la piu' corta: meno righe che lo attraversano
    let dov = null, corto = 1e9; for (let i = 0; i < 24; i++) { const f = anello(i * Math.PI / 12), l = J.T.slice(1).reduce((t, v, j) => { const [a, b] = f(J.T[j]), [c, d] = f(v); return t + Math.hypot(c - a, d - b); }, 0); if (l < corto) { corto = l; dov = f; } }
    // una linea sola, da una partita alla successiva; piega sempre a sinistra, cosi' andata e ritorno non si coprono
    const linea = (dov) => J.T.map((t, i) => { const [a, b] = i ? dov(J.T[i - 1]) : [cx, cy], [c, d] = dov(t), z = i && !t.via && !J.T[i - 1].via ? .3 : .17; return { t, a, b, c, d, m: Math.max(4, Math.min(W - 4, (a + c) / 2 + (d - b) * z)), n: (b + d) / 2 - (c - a) * z }; });
    const punti = (curve) => curve.flatMap(({ a, b, c, d, m, n }) => Array.from({ length: 19 }, (_, i) => { const t = (i + 1) / 20, u = 1 - t; return [u * u * a + 2 * u * t * m + t * t * c, u * u * b + 2 * u * t * n + t * t * d]; })), scie = punti(linea(dov));
    const ospiti = inCasa.map(t => { const [x, y] = dov(t), u = (x - cx) / giro, w = (y - cy) / giro, q = rc + (stretta ? 6 : 8); return `<g data-k="${t.k}"${apri(t.g)}${punta(t.g)}><circle cx="${f1(x)}" cy="${f1(y)}" r="${rc}" class="${stato(t.g)}"/>${logoSvg(t.g.opp, x - rc * .76, y - rc * .76, rc * 1.52)}<text x="${f1(x + u * q)}" y="${f1(y + w * q)}" dy=".36em" text-anchor="middle" class="forte" style="font-size:${stretta ? 9.5 : 11.5}px">${turno(t.g)}</text></g>`; }).join('');
    const vuoti = Object.values(alti).map(({ D, z, x, y, l, ly }) => ({ x: x - 8, y: y - (stretta ? 14 : 44), w: stretta ? W : 170, h: Math.max(D.h * z + 50, ly - y + l.length * (hh + 4) + 50) }));
    // le etichette: il logo sta sulla sua citta', o nel posto libero piu' vicino, col testo da un lato
    const E = via.map(t => { const [x, y] = posto(t), g = t.g, a = primo(g, stretta), b = [(!stretta || t.paese) && t.dove, (g.tv || '').replace('Prime Video', stretta && !t.paese ? 'Prime' : 'Prime Video')].filter(Boolean).join(', '); return { t, g, x, y, a, b, w: lg + 9 + Math.max(a.length * corpo * .63, b.length * corpo * .51), h: hh }; });
    Object.values(alti).forEach(({ l, lx, ly }) => l.forEach((t, i) => { const e = E.find(o => o.t === t); Object.assign(e, { q: { x: lx - 3, y: ly + i * (hh + 4), w: e.w, h: hh }, sx: 0 }); }));
    const F = E.filter(e => !e.q), rl = lg / 2 + 3, fissi = [{ x: cx - RT, y: cy - RT, w: 2 * RT, h: 2 * RT }, ...vuoti];
    const tocca = (a, b, m = 3) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m, dentro = ([a, b], q, m = 0) => a > q.x - m && a < q.x + q.w + m && b > q.y - m && b < q.y + q.h + m;
    F.forEach(e => {
        e.ressa = F.filter(o => Math.hypot(o.x - e.x, o.y - e.y) < (stretta ? 60 : 130)).length; e.posti = [];
        for (const d of [0, 7, 14, 22, 32, 44, 58, 76, 98, 124]) for (let i = 0; i < (d ? 16 : 1); i++) for (const sx of [0, 1]) {
            const an = i * Math.PI / 8, x = e.x + Math.cos(an) * d, y = e.y + Math.sin(an) * d, q = { x: sx ? x + rl - e.w : x - rl, y: y - e.h / 2, w: e.w, h: e.h };
            if (q.x < 6 || q.y < 6 || q.x + q.w > W - 1 || q.y + q.h > H - 1 || fissi.some(f => tocca(q, f))) continue;
            e.posti.push({ q, sx, c: d * 1.4 + scie.filter(p => dentro(p, q)).length * 3 });
        }
        e.posti.sort((a, b) => a.c - b.c);
    });
    // si posano una alla volta, in piu' ordini diversi, e si tiene la disposizione che costa meno
    let miglior = null, seme = 7; const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
    for (let giro = 0; giro < 60; giro++) {
        const ordine = F.map((e, i) => [giro ? caso() * 3 - e.ressa * .3 : -e.ressa, i]).sort((a, b) => a[0] - b[0]), posa = []; let tot = 0;
        for (const [, i] of ordine) { let m = null; for (const p of F[i].posti) { if (m && p.c >= m.c) break; let c = p.c; for (const o of posa) { if (tocca(p.q, o.q, 5)) c += 900; } if (!m || c < m.c) m = { ...p, c, i }; } if (m) { posa.push(m); tot += m.c; } }
        if (!miglior || tot < miglior.tot) miglior = { tot, posa };
    }
    (miglior?.posa || []).forEach(p => Object.assign(F[p.i], { q: p.q, sx: p.sx }));
    const messe = E.filter(e => e.q), centro = (e) => [e.sx ? e.q.x + e.w - rl : e.q.x + rl, e.q.y + e.h / 2], curve = linea(t => { const e = t.via && messe.find(o => o.t === t); return e ? centro(e) : dov(t); });
    piega(curve, [...messe.map(e => ({ t: e.t, p: centro(e), r: rl + 4 })), ...inCasa.map(t => ({ t, p: dov(t), r: rc + 3 })), { p: [cx, cy], r: R + 3 }], W);
    const righe = punti(curve);
    const archi = curve.map(({ t, a, b, c, d, m, n }, i) => `<path d="M${f1(a)},${f1(b)}Q${f1(m)},${f1(n)} ${f1(c)},${f1(d)}" pathLength="1" class="mu-arco${t.g.punti ? '' : ' poi'}" data-k="${t.k}" style="--n:${i}"/>`).join('');
    const su = Math.max(0, Math.min(Y, ...messe.map(e => e.q.y), cy - RT, ...righe.map(p => p[1]), ...Object.values(alti).map(a => a.ty - 13)) - 8), giu = Math.min(H, Math.max(Y + 622 * k, cy + RT, ...righe.map(p => p[1]), paesi.length ? yy - 14 : 0, ...messe.map(e => e.q.y + e.h)) + 8);
    const tappe = messe.map(e => { const { x, y } = e.q, [ox, my] = centro(e), tx = f1(ox + (e.sx ? -1 : 1) * (rl + 4)), c = stato(e.g), fine = e.sx ? ' text-anchor="end"' : '', [qx, qy] = P(e.t.dove); return `<g data-k="${e.t.k}"${apri(e.g)}${punta(e.g)}>${e.t.paese ? `<circle cx="${f1(qx)}" cy="${f1(qy)}" r="${stretta ? 3 : 4}" class="mu-citta ${c}"/>` : ''}<rect x="${f1(x)}" y="${f1(y)}" width="${f1(e.w)}" height="${f1(e.h)}" rx="${f1(e.h / 2)}" class="mu-fondo"/><circle cx="${f1(ox)}" cy="${f1(my)}" r="${rl}" class="${c}"/>${logoSvg(e.g.opp, ox - lg / 2, my - lg / 2, lg)}<text x="${tx}" y="${f1(my - (e.b ? 2 : -4))}"${fine} class="forte" style="font-size:${corpo}px">${esc(e.a)}</text>${e.b ? `<text x="${tx}" y="${f1(my + corpo - 1)}"${fine} style="font-size:${corpo - (stretta ? 1 : 1.5)}px">${esc(e.b)}</text>` : ''}${targhetta(e.g, ox + (e.sx ? rl - 3 : 3 - rl), my - rl + 3, stretta ? 7 : 8.5)}</g>`; }).join('');
    const terre = Object.entries(alti).map(([n, { D, z, x, y, tx, ty }]) => `<g class="mu-paese"><text x="${f1(tx)}" y="${f1(ty)}">International</text><text x="${f1(tx)}" y="${f1(ty + (stretta ? 16 : 18))}" class="forte" style="font-size:${stretta ? 14 : 16}px">${n}</text><path d="${puntini(D.p, z, x, y, stretta ? 4.4 : 5.4)}" style="stroke-width:${stretta ? 2.1 : 2.7}"/></g>`).join('');
    return `<svg class="cl2-svg mu-carta" width="${W}" height="${f1(giu - su)}" viewBox="0 ${f1(su)} ${W} ${f1(giu - su)}" role="img" aria-label="${esc(E.map(e => `Week ${turno(e.g)}, ${e.t.dove}: ${e.a} ${nick(e.g.opp)} ${e.g.tv || ''}`).join('; '))}"><path d="${puntini([USA], k, X, Y, stretta ? 6.6 : 9.4)}" class="mu-grana" style="stroke-width:${stretta ? 2.3 : 3.4}"/>${archi}${terre}<g class="mu-casa"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${R}"/>${logoSvg(abbr, cx - R * .72, cy - R * .72, R * 1.44)}</g>${ospiti}${tappe}</svg>`;
}

/** La stagione in fila: una linea che salta fra casa, trasferta ed estero. */
function filaSVG(J, W, { punta }) {
    const righe = J.T.some(t => t.paese) ? ['Abroad', 'Away', 'Home'] : ['Away', 'Home'], X0 = W < 640 ? 42 : 74, p = (W - X0 - 4) / J.T.length, l = Math.min(28, p - (W < 640 ? 1 : 12)), dy = l + (W < 640 ? 12 : 16), H = righe.length * dy + 24;
    const y = (t) => dy * (righe.indexOf(t.paese ? 'Abroad' : t.via ? 'Away' : 'Home') + .5) + 2, x = (t) => X0 + p * (t.k + .5); let d = '';
    J.T.forEach((t, i) => { const a = x(t), b = y(t); if (!i) { d = `M${f1(a)},${f1(b)}`; return; } const o = J.T[i - 1], m = (x(o) + a) / 2; d += `C${f1(m)},${f1(y(o))} ${f1(m)},${f1(b)} ${f1(a)},${f1(b)}`; });
    return `<svg class="cl2-svg mu-fila" width="${W}" height="${f1(H)}" viewBox="0 0 ${W} ${f1(H)}" role="group" aria-label="The season in order">${righe.map((r, i) => `<path d="M${X0},${f1(dy * (i + .5) + 2)}H${W}" class="cl2-riga"/><text x="0" y="${f1(dy * (i + .5) + 2)}" dy=".35em">${r}</text>`).join('')}<path d="${d}" class="cl2-linea"/>${J.T.map(t => `<g class="cl2-gara apre" data-mu="${t.k}" role="button" tabindex="0" aria-label="${esc(`Week ${turno(t.g)}, ${primo(t.g)} ${nick(t.g.opp)}, ${t.dove}`)}"><rect x="${f1(x(t) - p / 2)}" y="0" width="${f1(p)}" height="${f1(H)}" fill="transparent"/><circle cx="${f1(x(t))}" cy="${f1(y(t))}" r="${f1(l / 2 + (W < 640 ? 1 : 3.5))}" class="${stato(t.g)}"/>${logoSvg(t.g.opp, x(t) - l * .46, y(t) - l * .46, l * .92)}<text x="${f1(x(t))}" y="${f1(H - 4)}" text-anchor="middle">${turno(t.g)}</text></g>`).join('')}</svg>`;
}

/** Ogni tratto sceglie da che parte e quanto piegare, per non passare sui cerchi degli altri ne' sopra i tratti gia' messi. */
function piega(curve, cerchi, W) {
    const messi = [];
    curve.forEach((q, i) => {
        const { a, b, c, d, t } = q, dx = c - a, dy = d - b, l = Math.hypot(dx, dy), prima = curve[i - 1]?.t; let m = null;
        for (const z of [.14, -.14, .24, -.24, .05, -.05, .36, -.36, .5, -.5]) {
            const x = (a + c) / 2 + dy * z, y = (b + d) / 2 - dx * z; if (x < 0 || x > W || y < -20) continue;
            const n = Math.max(8, Math.round(l / 9)), v = Array.from({ length: n - 1 }, (_, j) => { const s = (j + 1) / n, u = 1 - s; return [u * u * a + 2 * u * s * x + s * s * c, u * u * b + 2 * u * s * y + s * s * d]; });
            const vicino = v.reduce((s, p) => s + cerchi.filter(o => (!o.t || (o.t !== t && o.t !== prima)) && Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r).length * 5 + (messi.some(o => Math.abs(o[0] - p[0]) < 9 && Math.abs(o[1] - p[1]) < 9) ? 2 : 0), 0) + Math.abs(z) * 14;
            if (!m || vicino < m.vicino) m = { vicino, x, y, v };
        }
        if (m) { q.m = m.x; q.n = m.y; messi.push(...m.v); }
    });
}

/** @param aiuti { apri, punta } di calendario-squadra.js: rendono cliccabile una partita. */
export function mappaHTML(V, W, { abbr, year, corrente, apri, punta, comandi = '' }) {
    const J = viaggio(V, abbr), via = J.T.filter(t => t.via); if (!via.length) return '';
    const stretta = W < 760, somma = (l) => l.reduce((t, s) => t + 2 * s.mi, 0), fatte = somma(via.filter(t => t.g.punti)), poi = somma(via.filter(t => !t.g.punti)), lungo = [...via].sort((a, b) => b.mi - a.mi)[0], mondo = [...new Set(via.filter(t => t.paese).map(t => t.paese))];
    const miglia = corrente && poi > 0 ? (fatte ? `${num(fatte)} miles done, ${num(poi)} to go` : `${num(poi)} miles to go`) : `${num(fatte)} miles on the road`, frase = `${miglia}${mondo.length ? `, with ${mondo.length > 1 ? 'stops' : 'a stop'} in ${mondo.join(' and ')}` : ''}.`;
    const lista = J.T.filter(t => !t.via).map(({ g, k }) => `<li><button type="button" data-k="${k}"${g.punti && g.eventId ? ` data-sn-gara="${esc(g.eventId)}"` : ' disabled'} class="${g.esito === 'W' ? 'vinta' : ''}"><span class="mu-logo">${logoNfl(g.opp)}<em>${turno(g)}</em></span><span><b>${esc(primo(g))}</b><small>${esc([`${g.casa ? '' : 'at '}${nick(g.opp)}`, g.tv].filter(Boolean).join(', '))}</small></span></button></li>`).join('');
    const detti = J.T.map(({ g, dove, via: v, paese, mi }) => ({ t: `${/^\d+$/.test(turno(g)) ? `Week ${turno(g)}` : g.weekText}: ${primo(g)} ${g.neutro ? 'vs' : g.casa ? 'vs' : 'at'} ${nick(g.opp)}`, s: [paese ? `International game in ${dove}, ${paese}` : v ? dove : `At home in ${dove}`, g.tv, v && `${num(mi)} miles from home`].filter(Boolean).join(', '), e: g.punti && g.eventId ? g.eventId : null }));
    return `<section class="nh-cap mu" data-detti="${esc(JSON.stringify(detti))}">${testa(`${year} on the map`, frase, { comandi })}<div class="mu-due"><div>${mappaSVG(J, stretta ? W : W - 238, stretta, { apri, punta, abbr })}</div><div class="mu-qui"><h3>At home in ${esc(J.casa)}</h3><ul>${lista}</ul></div></div>
        <div class="mu-ora"><button type="button" class="mu-via" aria-label="Play the season on the map"><svg viewBox="0 0 24 24"><path class="va" d="M8 5l11 7-11 7z"/><path class="fermo" d="M8 5v14M16 5v14"/></svg></button><p aria-live="polite"><b>The season in order</b><small>Pick a game, or play the season one stop at a time.</small></p><button type="button" class="mu-apri" hidden>Open the game</button></div>${filaSVG(J, W, { punta })}
        <p class="pm-note">Small numbers are weeks. The line runs from each game to the next, dashed for those still to come; the circles around the logo are the teams visiting ${esc(J.casa)}. Miles count every trip there and back; the longest is ${esc(lungo.dove)}, ${num(lungo.mi)} each way.${corrente ? ' Dates and times are Italian.' : ''}</p></section>`;
}

/** Una partita scelta accende il suo tratto di linea; quelli prima restano, quelli dopo si spengono. Si lega una volta sola a `box`, che resta. */
export function legaMappa(box) {
    if (box._mappa) return; box._mappa = true; let sel = null, timer = 0;
    const mostra = (k) => {
        const m = box.querySelector('.mu'); if (!m) return; const D = JSON.parse(m.dataset.detti)[k], b = m.querySelector('.mu-ora b'), a = m.querySelector('.mu-apri');
        m.classList.toggle('scelta', !!D); m.querySelectorAll('[data-k], [data-mu]').forEach(e => { const n = +(e.dataset.k ?? e.dataset.mu); e.classList.toggle('on', !!D && n === k); e.classList.toggle('gia', !!D && n < k); });
        b.textContent = D ? D.t : 'The season in order'; b.nextElementSibling.textContent = D ? D.s : 'Pick a game, or play the season one stop at a time.'; a.hidden = !D?.e; if (D?.e) a.dataset.snGara = D.e; else delete a.dataset.snGara;
    };
    const ferma = () => { clearInterval(timer); timer = 0; box.querySelector('.mu-via')?.classList.remove('on'); }, quanti = () => box.querySelectorAll('[data-mu]').length;
    const scegli = (k) => { sel = k; mostra(k); };
    box.addEventListener('click', (e) => {
        const s = e.target.closest('[data-vista]'); if (s) { ferma(); sel = null; box._vista = s.dataset.vista; box._ridisegna?.(); box.querySelector(`[data-vista="${box._vista}"]`)?.focus({ preventScroll: true }); return; }
        const v = e.target.closest('.mu-via'), t = e.target.closest('[data-mu]');
        if (v) { if (timer) return ferma(); v.classList.add('on'); let k = sel == null || sel >= quanti() - 1 ? 0 : sel + 1; scegli(k); timer = setInterval(() => { if (!box.isConnected || !box.offsetParent || ++k >= quanti()) return ferma(); scegli(k); }, 1500); return; }
        if (t) { ferma(); scegli(+t.dataset.mu === sel ? null : +t.dataset.mu); }
    });
    box.addEventListener('keydown', (e) => { const t = e.target.closest?.('[data-mu]'); if (!t) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ferma(); scegli(+t.dataset.mu); } const v = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (v) { e.preventDefault(); box.querySelector(`[data-mu="${+t.dataset.mu + v}"]`)?.focus(); } });
    // col mouse basta passarci sopra
    box.addEventListener('pointerover', (e) => { if (timer || e.pointerType !== 'mouse') return; const t = e.target.closest('.mu [data-mu], .mu [data-k]'); if (t) mostra(+(t.dataset.k ?? t.dataset.mu)); else if (!e.target.closest('.mu-ora')) mostra(sel); });
}
