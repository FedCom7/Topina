/**
 * Le tre pagine unite del menu Players. Prima erano sei voci che rispondevano
 * a pezzi della stessa domanda; qui ogni pagina raccoglie i suoi:
 *
 *  - **Players** (#leaders): la classifica dei punti col Compare, e "All stats"
 *    (le frequenze e la Big Board, ex Player Stats › Overview);
 *  - **Trends** (#trends): chi sale e chi cala, "Signals" e "Consistency"
 *    (ex Player Stats): tutte e tre dicono se un rendimento dura;
 *  - **NFL Teams** (#depth): depth chart, attacchi (ex Offenses), e le due
 *    meta' di Player Stats › Teams — i titolari in classifica col calendario,
 *    e come si dividono i palloni.
 *
 * I moduli restano quelli di prima, uno per argomento: qui si decide solo in
 * quale pagina si montano. I vecchi indirizzi (#playerstats, #offenses)
 * portano alla vista giusta (`alias`, e `data-route` in index.html).
 */
import { SEASONS_DESC, CURRENT_SEASON } from '../data.js?v=601';
import { creaPagina } from '../ui/viste.js?v=5';
import { nuoviFiltri } from '../ui/filtri-giocatori.js?v=61';
import { mostraClassifica, bottoneConfronto, alternaConfronto } from './leaders.js?v=263';
import { mostraTrend } from './player-trends.js?v=119';
import { mostraDepth } from './depth-charts.js?v=109';
import { mostraAttacchi } from './offenses.js?v=105';
import { mostraStatistiche } from './player-stats.js?v=149';

const comuni = { anni: SEASONS_DESC, anno: CURRENT_SEASON };

const fPlayers = nuoviFiltri();
export const initPlayers = creaPagina({
    ...comuni, base: 'leaders', alias: { playerstats: 'stats' },
    viste: [
        { id: 'ranking', label: 'Ranking', box: 'leaders-content',
            mostra: (y, barra) => mostraClassifica(y, fPlayers, barra),
            extra: bottoneConfronto, onExtra: alternaConfronto },
        { id: 'stats', label: 'All stats', box: 'leaders-stats',
            mostra: (y) => mostraStatistiche('leaders-stats', 'overview', y, fPlayers) },
    ],
});

const fTrends = nuoviFiltri();
export const initTrends = creaPagina({
    ...comuni, base: 'trends',
    viste: [
        { id: 'up', label: 'Heating up', box: 'trends-content', mostra: (y) => mostraTrend(y, 'up', fTrends) },
        { id: 'down', label: 'Cooling off', box: 'trends-content', mostra: (y) => mostraTrend(y, 'down', fTrends) },
        { id: 'signals', label: 'Signals', box: 'trends-stats', mostra: (y) => mostraStatistiche('trends-stats', 'signals', y, fTrends) },
        { id: 'consistency', label: 'Consistency', box: 'trends-stats', mostra: (y) => mostraStatistiche('trends-stats', 'consistency', y, fTrends) },
    ],
});

const fTeams = nuoviFiltri();
export const initNflTeams = creaPagina({
    ...comuni, base: 'depth', alias: { offenses: 'offenses' },
    viste: [
        { id: 'charts', label: 'Depth charts', box: 'depth-content', mostra: (y) => mostraDepth(y) },
        { id: 'starters', label: 'Starters & schedule', box: 'depth-stats', mostra: (y) => mostraStatistiche('depth-stats', 'starters', y, fTeams) },
        { id: 'shares', label: 'Who gets the ball', box: 'depth-stats', mostra: (y) => mostraStatistiche('depth-stats', 'shares', y, fTeams) },
        { id: 'offenses', label: 'Offenses', box: 'offenses-content', mostra: (y) => mostraAttacchi(y, fTeams) },
    ],
});
