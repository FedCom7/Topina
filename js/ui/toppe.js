/**
 * Le toppe cucite sul davanti delle maglie di Schedule, disegnate qui senza marchi NFL, tranne il logo dei playoff (scelta dell'utente).
 * Come nella lega vera: la C del capitano sta a sinistra di chi guarda, la toppa della partita a destra, e chi ha
 * vinto l'ultimo Super Bowl porta lo scudo della lega d'oro sotto il collo.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';
import { modernLogoSVG } from './sb-logo-moderno.js?v=5';
import { logoTFL } from './logo-tfl.js?v=4';
import { toRoman, sbEdition } from './sb-logo-svg.js?v=15';

const N = 384, ORO = '#F0B93A', SCURO = '#14161B';
const FONT = "'Inter Tight', 'Arial Narrow', sans-serif";
const PRIMO_ANNO = 2019;
const FOGLIA = 'M12 1L13.9 6.2L17.8 4.1L17 9.1L22 8.8L19.1 12.2L21.6 15.3L15.4 14.4L13 18.8L12.9 23H11.1L11 18.8L8.6 14.4L2.4 15.3L4.9 12.2L2 8.8L7 9.1L6.2 4.1L10.1 6.2Z';

/** La giornata NFL di Thanksgiving: il quarto giovedi' di novembre, contando dal giovedi' dopo il Labor Day. */
export function settimanaThanksgiving(anno) {
    const primo = (mese, giorno) => 1 + (giorno - new Date(anno, mese, 1).getDay() + 7) % 7;
    const via = Date.UTC(anno, 8, primo(8, 1) + 3), festa = Date.UTC(anno, 10, primo(10, 4) + 21);
    return Math.round((festa - via) / 6048e5) + 1;
}

/** Le toppe di una squadra in una partita: [{ id, nome, dove: 'capitano'|'partita'|'lega' }]. `tipo` e' quello di calendario-casa.js. */
export function toppeDi({ k, altra, anno, w, tipo, campione }) {
    const v = [{ id: 'capitano', nome: 'Captain', dove: 'capitano' }];
    const gara = tipo === 'superbowl' ? ['superbowl', `Super Bowl ${toRoman(sbEdition(anno))}`]
        : tipo === 'playoff' || tipo === 'third' ? ['playoffs', 'Playoffs']
            : tipo === 'rivalry' ? ['rivalry', 'Rivalry Game']
                : w === 1 ? ['kickoff', 'Kickoff']
                    : w === settimanaThanksgiving(anno) ? ['thanksgiving', 'Thanksgiving'] : null;
    if (gara) v.push({ id: gara[0], nome: gara[1], dove: 'partita' });
    if (campione === k) v.push({ id: 'campione', nome: `${anno - 1} champion`, dove: 'lega' });
    return v.map(t => ({ ...t, k, altra, anno }));
}

const tela = () => { const g = new OffscreenCanvas(N, N).getContext('2d'); g.lineJoin = 'round'; g.textAlign = 'center'; return g; };
const immagine = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
/** Un logo col bordo bianco cucito attorno, largo `r`. */
function bordato(g, logo, x, y, l, h, r) {
    const s = tela(); s.drawImage(logo, x, y, l, h); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#fff'; s.fillRect(0, 0, N, N);
    for (let a = 0; a < 32; a++) g.drawImage(s.canvas, Math.cos(a * Math.PI / 16) * r, Math.sin(a * Math.PI / 16) * r);
    g.drawImage(logo, x, y, l, h);
}
const stella = (g, x, y, r, colore) => {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
    g.closePath(); g.fillStyle = colore; g.fill();
};
/* Il campo della toppa del capitano: il colore della squadra, o quello scuro della divisa se l'oro non ci si legge. */
const CAMPO = { capi: TEAM_PALETTE.capi.secondary, lasers: TEAM_PALETTE.lasers.tertiary, oscurus: TEAM_PALETTE.oscurus.identity, sommo: TEAM_PALETTE.sommo.identity };
/** Una stella ricamata a spicchi, meta' in luce e meta' in ombra. */
function stellaCucita(g, x, y, r, oro) {
    for (let i = 0; i < 10; i++) {
        const p = (n) => { const a = -Math.PI / 2 + n * Math.PI / 5, q = n % 2 ? r * .42 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; };
        g.beginPath(); g.moveTo(x, y); g.lineTo(...p(i)); g.lineTo(...p(i + 1)); g.closePath();
        g.fillStyle = oro ? (i % 2 ? '#F7C93F' : '#C98F1E') : (i % 2 ? '#FFFFFF' : '#C3C8D2'); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke();
    }
}
/** Il fondo ricamato: orlo scuro, bordo, pieno e un giro di punti. */
function fondo(g, via, bordo, pieno) {
    g.strokeStyle = SCURO; g.lineWidth = 38; g.stroke(via); g.strokeStyle = bordo; g.lineWidth = 24; g.stroke(via);
    g.fillStyle = pieno; g.fill(via);
    g.setLineDash([7, 5]); g.strokeStyle = 'rgba(0, 0, 0, .28)'; g.lineWidth = 3; g.stroke(via); g.setLineDash([]);
}
function scritta(g, s, y, corpo, largo, colore) {
    g.font = `800 ${corpo}px ${FONT}`; g.fillStyle = colore; g.save(); g.translate(N / 2, y); g.scale(Math.min(1, largo / g.measureText(s).width), 1); g.fillText(s, 0, 0); g.restore();
}
/** La fascia col nome della partita, che esce dai lati della toppa. */
function fascia(g, s, y, colore, testo) {
    g.fillStyle = SCURO; g.fillRect(6, y - 7, N - 12, 94); g.fillStyle = colore; g.fillRect(13, y, N - 26, 80);
    scritta(g, s, y + 64, 70, N - 50, testo);
}
function pallone(g, x, y, l, gira = -.5) {
    g.save(); g.translate(x, y); g.rotate(gira); g.scale(l / 100, l / 100);
    const p = new Path2D('M-50 0Q-28 -31 0 -31T50 0Q28 31 0 31T-50 0Z');
    g.strokeStyle = SCURO; g.lineWidth = 7; g.stroke(p); g.fillStyle = '#8A4A22'; g.fill(p); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-18, 0); g.lineTo(18, 0); for (const q of [-12, 0, 12]) { g.moveTo(q, -7); g.lineTo(q, 7); } g.stroke(); g.restore();
}
const TONDO = () => { const p = new Path2D(); p.arc(192, 192, 162, 0, 7); return p; };

const DISEGNI = {
    /* Come quella vera: quadrata, nel colore della squadra col bordo d'oro, C larga e quattro stelle. D'oro una stella per stagione
       da capitano, bianche quelle da guadagnare; dalla quinta stagione e' d'oro anche la C. */
    capitano(g, { k, anno }) {
        const anni = anno - PRIMO_ANNO + 1, veterano = anni > 4, via = new Path2D(); via.roundRect(26, 26, 332, 332, 26);
        const filo = g.createLinearGradient(0, 20, 0, 364); filo.addColorStop(0, '#FFD23C'); filo.addColorStop(1, '#C98A1C');
        g.strokeStyle = 'rgba(0, 0, 0, .55)'; g.lineWidth = 26; g.stroke(via);
        g.fillStyle = CAMPO[k]; g.fill(via); g.strokeStyle = filo; g.lineWidth = 16; g.stroke(via);
        // la C e il suo ricamo: punti che seguono il contorno
        const c = new Path2D('M96 48H288Q332 48 332 92V120H264V112Q264 98 250 98H142Q126 98 126 114V186Q126 202 142 202H250Q264 202 264 188V180H332V208Q332 252 288 252H96Q52 252 52 208V92Q52 48 96 48Z');
        g.fillStyle = veterano ? '#E8BC4A' : '#F7F7F5'; g.fill(c);
        g.save(); g.clip(c); g.strokeStyle = veterano ? 'rgba(110, 70, 0, .22)' : 'rgba(40, 50, 80, .15)'; g.lineWidth = 2; g.setLineDash([9, 3]);
        for (let q = 6; q < 74; q += 6) { g.beginPath(); g.roundRect(52 + q, 48 + q * .68, 280 - q * 2, 204 - q * 1.36, Math.max(4, 44 - q * .5)); g.stroke(); }
        g.restore();
        for (let i = 0; i < 4; i++) stellaCucita(g, 192 + (i - 1.5) * 74, 304, 35, i < anni);
    },
    kickoff(g, { anno }) {
        fondo(g, TONDO(), '#fff', '#1E6B3C');
        g.strokeStyle = 'rgba(255, 255, 255, .5)'; g.lineWidth = 6; for (const y of [92, 142]) { g.beginPath(); g.moveTo(74 - (y - 92) * .5, y); g.lineTo(310 + (y - 92) * .5, y); g.stroke(); }
        pallone(g, 192, 116, 150); fascia(g, 'KICKOFF', 190, '#fff', SCURO); scritta(g, String(anno), 332, 54, 140, '#fff');
    },
    thanksgiving(g, { anno }) {
        fondo(g, TONDO(), '#F3D9A4', '#A8431A');
        g.save(); g.translate(112, 26); g.scale(6.7, 6.7); g.fillStyle = '#F2A83B'; g.fill(new Path2D(FOGLIA)); g.restore();
        fascia(g, 'THANKSGIVING', 190, '#F3D9A4', '#4A1D0C'); scritta(g, String(anno), 332, 54, 140, '#F3D9A4');
    },
    /* Lo stesso logo che il sito usa per i playoff nella home (chiesto dall'utente). */
    async playoffs(g) {
        const l = 356, h = l * 540 / 760; bordato(g, await immagine('Logos/nfl-playoffs.png'), (N - l) / 2, (N - h) / 2, l, h, 7);
    },
    async rivalry(g, { k, altra, anno }) {
        const [a, b] = [k, altra].sort(), via = TONDO();
        fondo(g, via, '#fff', TEAM_PALETTE[a].identity);
        g.save(); g.clip(via); g.fillStyle = TEAM_PALETTE[b].identity; g.beginPath(); g.moveTo(222, 0); g.lineTo(N, 0); g.lineTo(N, N); g.lineTo(162, N); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.moveTo(222, 0); g.lineTo(162, N); g.stroke(); g.restore();
        const loghi = await Promise.all([a, b].map(x => immagine(`Team%20Logo/team_${x}.svg`)));
        g.drawImage(loghi[0], 52, 50, 140, 140); g.drawImage(loghi[1], 204, 50, 140, 140);
        fascia(g, 'RIVALRY', 196, '#fff', SCURO); g.shadowColor = '#000'; g.shadowBlur = 10; scritta(g, String(anno), 336, 54, 140, '#fff'); g.shadowBlur = 0;
    },
    /* Il logo dell'edizione. Un SVG usato come immagine non carica file: la foto del trofeo gli va messa dentro. */
    async superbowl(g, { anno }) {
        const foto = await fetch('Superbowl-logo/lombardi.webp').then(r => { if (!r.ok) throw new Error('lombardi'); return r.blob(); });
        const dentro = await new Promise((si, no) => { const f = new FileReader(); f.onload = () => si(f.result); f.onerror = no; f.readAsDataURL(foto); });
        const svg = modernLogoSVG({ year: anno, crop: true, standalone: true, idPrefix: 'toppa', photoHref: dentro }).replace('<svg', '<svg width="1200" height="968"');
        const logo = await immagine(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`), h = 350 * 484 / 600, y = (N - h) / 2;
        bordato(g, logo, 17, y, 350, h, 11);
    },
    lega(g, { stile = STILE_LEGA }) { return LEGA[stile](g, false); },
    campione(g, { stile = STILE_LEGA }) { return LEGA[stile](g, true); },
};

/*
 * L'etichetta della lega, sotto il collo. Le prime sei partono dal logo del sito, le quattro barrette 7:20 sempre in
 * quest'ordine; l'ultima e' lo scudo TFL di logo-tfl.js. Il secondo parametro = d'oro, per i campioni
 * in carica. Banco: preview.html#patches.
 */
const ORDINE = ['oscurus', 'capi', 'lasers', 'sommo'];
const TINTE = (oro, suNero) => ORDINE.map(k => (oro ? (suNero ? ORO : '#7A4E06') : TEAM_PALETTE[k][suNero ? 'bright' : 'identity']));
/** Le barrette: `x`, `y` = angolo in alto a sinistra, `l` = larghezza di una. */
function barrette(g, x, y, l, h, vuoto, colori) {
    colori.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect(x + i * (l + vuoto), y, l, h, l * .28); g.fill(); });
}
/** Il tassello cucito: orlo scuro, bordo e campo. */
function tassello(g, via, bordo, campo, w = 12) {
    g.strokeStyle = 'rgba(0, 0, 0, .55)'; g.lineWidth = w * 2.2; g.stroke(via); g.strokeStyle = bordo; g.lineWidth = w * 1.4; g.stroke(via); g.fillStyle = campo; g.fill(via);
}
const LEGA = {
    /* Le barrette tagliate a punta, come il collo a V che hanno sopra. */
    punta(g, oro) {
        const via = new Path2D('M64 50H320V244L192 338L64 244Z'); tassello(g, via, oro ? '#FFE08A' : '#fff', oro ? '#6B4304' : '#fff', 18);
        g.save(); g.clip(via); TINTE(oro, oro).forEach((c, i) => { g.fillStyle = c; g.fillRect(64 + i * 65.3, 40, 60, 310); }); g.restore();
    },
    /* Il logo com'e', su un quadrato nero. */
    nero(g, oro) {
        const via = new Path2D(); via.roundRect(52, 52, 280, 280, 40); tassello(g, via, oro ? ORO : '#fff', SCURO, 10);
        barrette(g, 73, 122, 49, 140, 14, TINTE(oro, true));
    },
    /* Solo le barrette, cucite sulla maglia senza fondo. */
    libere(g, oro) {
        const colori = TINTE(oro).map(c => (oro ? ORO : c)), l = 74, h = 212, v = 14;
        for (const [q, c] of [[13, 'rgba(0, 0, 0, .55)'], [8, oro ? '#7A4E06' : '#fff']]) for (let i = 0; i < 4; i++) { g.fillStyle = c; g.beginPath(); g.roundRect(23 + i * (l + v) - q, 86 - q, l + q * 2, h + q * 2, 26); g.fill(); }
        barrette(g, 23, 86, l, h, v, colori);
    },
    /* Barrette e nome, come nell'intestazione del sito. */
    nome(g, oro) {
        const via = new Path2D(); via.roundRect(14, 122, 356, 140, 24); tassello(g, via, oro ? ORO : '#fff', SCURO, 9);
        barrette(g, 32, 145, 26, 94, 7, TINTE(oro, true));
        g.textAlign = 'left'; g.fillStyle = oro ? ORO : '#fff'; g.font = `800 52px ${FONT}`;
        for (const [t, y] of [['TOPINA', 186], ['LEAGUE', 236]]) { g.save(); g.translate(174, y); g.scale(180 / g.measureText(t).width, 1); g.fillText(t, 0, 0); g.restore(); }
    },
    /* Un pallone diviso nelle quattro tinte. */
    pallone(g, oro) {
        const via = new Path2D('M14 192Q88 84 192 84T370 192Q296 300 192 300T14 192Z'); tassello(g, via, oro ? '#FFE08A' : '#fff', oro ? '#6B4304' : '#fff', 12);
        g.save(); g.clip(via); TINTE(oro, oro).forEach((c, i) => { g.fillStyle = c; g.fillRect(14 + i * 90, 80, 84, 230); }); g.restore();
        g.strokeStyle = oro ? '#6B4304' : '#fff'; g.lineCap = 'round'; g.lineWidth = 13; g.beginPath(); g.moveTo(136, 192); g.lineTo(248, 192); for (const x of [150, 178, 206, 234]) { g.moveTo(x, 172); g.lineTo(x, 212); } g.stroke();
    },
    /* Le barrette sopra una striscia con TOPINA: una targhetta. */
    targa(g, oro) {
        const via = new Path2D(); via.roundRect(56, 40, 272, 304, 22); tassello(g, via, oro ? ORO : '#fff', '#fff', 10);
        g.save(); g.clip(via); if (oro) { g.fillStyle = ORO; g.fill(via); } barrette(g, 78, 62, 48, 168, 12, TINTE(oro)); g.fillStyle = SCURO; g.fillRect(50, 252, 290, 100); g.restore();
        scritta(g, 'TOPINA', 320, 68, 236, oro ? ORO : '#fff');
    },
};
/* Lo scudo TFL (logo-tfl.js): sulla maglia ha la misura vera, circa 3 cm. `rosso` = lo stesso con le lettere rosse su bianco. */
LEGA.scudo = async (g, oro) => { g.drawImage(await immagine(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoTFL({ oro }))}`), 0, 0, N, N); };
LEGA.rosso = async (g, oro) => { g.drawImage(await immagine(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoTFL({ oro, chiaro: true }))}`), 0, 0, N, N); };
export const STILI_LEGA = Object.keys(LEGA);
const STILE_LEGA = 'rosso';

const fatte = new Map();
/** Il disegno di una toppa, 384x384. Ognuno si fa una volta sola. */
export function disegnaToppa(t) {
    const chiave = [t.id, t.anno, ...(t.id === 'rivalry' ? [t.k, t.altra].sort() : t.id === 'capitano' ? [t.k] : []), t.stile || ''].join();
    if (!fatte.has(chiave)) {
        const p = (async () => {
            await document.fonts?.load(`800 20px 'Inter Tight'`).catch(() => null);
            const g = tela(); g.imageSmoothingQuality = 'high'; await DISEGNI[t.id](g, t); return g.canvas;
        })();
        p.catch(() => fatte.delete(chiave)); fatte.set(chiave, p);
    }
    return fatte.get(chiave);
}
