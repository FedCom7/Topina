/**
 * Prova scartata e salvata (preview.html#sala, `?sala=parete`): la Hall of champions come il Locker Room,
 * un armadietto per squadra coi suoi trofei e il logo della lega a sinistra (`&logo=scudo`, images/lega/).
 * Sostituisce la bacheca del sito dopo che la card e' pronta; i trofei restano comandi di quella vera.
 * `spogliatoio-sala.js` e' una copia dello spogliatoio con la teca nello shader: quello del sito non cambia.
 */
import { TEAM_KEYS } from '../data/team-config.js?v=539';
import { montaTrofei, pianta } from './sala-trofei.js?v=1';

export async function salaParete() {
    const parete = document.querySelector('.sala-parete');
    if (!parete) return;
    const tabs = [...parete.querySelectorAll('.sala-nicchia:not(.is-vuota)')];
    const di = (t) => t.getAttribute('aria-label').split(', ')[1], anno = (t) => +t.id.replace('sala-tab-', '');
    const squadre = Object.entries(TEAM_KEYS).map(([nome, key]) => ({ key, nome, anni: tabs.filter(t => di(t) === nome).map(anno) }))
        .sort((a, b) => b.anni.length - a.anni.length || (b.anni.at(-1) || 0) - (a.anni.at(-1) || 0));
    const { rapporto, posti } = pianta(squadre);
    const scorre = document.createElement('div'); scorre.style.cssText = 'overflow-x:auto;border-radius:12px';
    const scena = document.createElement('div'); scena.style.cssText = `position:relative;min-width:900px;aspect-ratio:${rapporto}`;
    const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    scena.append(cv); scorre.append(scena); parete.before(scorre); parete.hidden = true; parete.style.display = 'none';
    const sala = await montaTrofei(cv, squadre);
    for (const p of posti) {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', String(p.anno));
        b.style.cssText = `position:absolute;border:0;background:none;cursor:pointer;left:${(p.x - p.w / 2) * 100}%;width:${p.w * 100}%;top:${p.y * 100}%;height:${p.h * 100}%`;
        b.onclick = () => { tabs.find(t => anno(t) === p.anno).click(); sala.scegli(p.anno); };
        scena.append(b);
    }
    sala.scegli(anno(tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs.at(-1)));
}
