/* ================= Game Center 3D: lo stadio =================
   Sopra le card del Game Center (game-center.js le disegna come sempre) si
   costruisce lo stadio: il campo sdraiato in prospettiva con le luci dei
   riflettori, i giocatori in piedi, porte e panchine in 3D, la gente a bordo
   campo nei colori delle due squadre, le tribune a due anelli con la folla
   (un solo canvas WebGL, solo su desktop), il nastro LED col punteggio, l'inno
   con la bandiera alla prima apertura e la coreografia dei cartoncini.

   Su desktop si vede una partita alla volta, scelta dalla barra nella riga di
   settimana e anno. Il tasto "Choreography" in basso a destra alza una
   coreografia per dieci secondi, la successiva a ogni pressione, e toglie il
   tabellone finche' i cartoncini sono su; restando nel Game Center ne parte
   un pezzo da solo, col tabellone al suo posto. Se la squadra di casa e'
   ultima col record negativo, alla giornata guardata, le coreografie
   diventano protesta contro l'allenatore, con una a sostegno della squadra
   ogni due. Contro l'avversario che ha battuto
   di piu' (o di meno) ogni tanto arriva lo sfotto' (o la sfida).
   Le scritte delle curve dietro le porte si leggono dal campo, come un tifo
   vero: dalla telecamera si vedono ruotate.

   Nato nel banco di prova preview-gamecenter-3d.html (locale, nel
   .gitignore). Il CSS sta in fondo a main.css ("Game Center 3D").
   Si carica solo entrando nel Game Center (import dinamico da
   game-center.js): sono parecchi KB che il resto del sito non usa. */
import { haVolo, preparaVolo, casaDelVolo } from './volo-stadio.js?v=7';
import { telo } from './bandiera-telo.js?v=1';

const root = document.documentElement;
root.classList.add('gc3d', 'in-piedi');

/* ================= Omini stilizzati =================
   Manichini bianchi, come i pupazzi 3D: testa grande e tonda senza
   faccia ne' capelli, busto e arti grossi, mani a moffola e piedi
   larghi e tondi, un chiaroscuro morbido (filtro di luce) e l'ombra a
   terra. Tutti portano una MAGLIETTA a maniche corte nel loro colore
   (`maglia`; righe per l'arbitro, maglia con numero per i giocatori);
   il resto del corpo resta bianco. Colorati anche cappelli, casco,
   gilet, cartelli e oggetti in mano. Un manichino a segmenti visto di fronte: anche,
   spalle, gomiti, mani, ginocchia e piedi si ricavano da una lista di
   angoli (la POSA), il vestito dal TIPO, gli oggetti in mano da `extra`
   (della posa o passati a mano). Angoli in gradi da "dritto in giu'",
   positivi verso l'esterno del corpo, negativi verso il centro:
   0 = braccio lungo il fianco, 90 = orizzontale, 180 = dritto in su.
   Tela 100x200, terra a y 195.
   La TESTA (capelli, cappelli, occhiali, casco, mascotte) si disegna in
   una scala di comodo con raggio 23 e poi si rimpicciolisce attorno al
   suo centro (K): i ritocchi alle teste si fanno in quella scala.
   TIPI: giocatore, arbitro, tifoso, volontario, staff, coach, medico,
   steward, cheer, venditore, mascotte. */
const PELLI = ['#f6d5bd', '#e8b48e', '#c48a5f', '#93603e', '#66412c'];
const CAPELLI = ['#2b2018', '#5a3a1e', '#8a5a2b', '#c9a14a', '#b04a2a', '#151515', '#a7acb3'];
const TERRA = 195;
const POSE = {
    fermo: { b: [[12, 6], [12, 6]], g: [[4, 2], [4, 2]] },
    pronto: { hip: 156, torso: 38, b: [[30, 50], [30, 50]], g: [[24, -8], [24, -8]] },
    corsa: { b: [[50, 120], [-20, 30]], g: [[48, -40], [-4, 4]] },
    portatore: { b: [[35, 15], [22, 150]], g: [[34, -20], [-4, 4]], extra: 'palla-fianco' },
    lancio: { b: [[80, 96], [135, 172]], g: [[14, 4], [8, 2]], extra: 'palla-alta' },
    esulta: { b: [[140, 165], [140, 165]], g: [[12, 4], [12, 4]], gioia: true },
    trepunti: { hip: 164, torso: 30, cosce: 18, stinchi: 18, b: [[30, 22], [10, 2]], g: [[42, 20], [42, 20]] },
    fischio: { b: [[12, 6], [-30, -170]], g: [[4, 2], [4, 2]], extra: 'fischietto' },
    touchdown: { b: [[165, 178], [165, 178]], g: [[6, 3], [6, 3]], gioia: true },
    fallo: { b: [[14, 6], [155, 165]], g: [[8, 3], [6, 3]], extra: 'fazzoletto' },
    incompleto: { b: [[92, 92], [92, 92]], g: [[6, 3], [6, 3]] },
    primodown: { b: [[12, 6], [90, 90]], g: [[6, 3], [6, 3]] },
    sciarpa: { b: [[30, 95], [30, 95]], g: [[8, 3], [8, 3]], extra: 'sciarpa', gioia: true },
    manone: { b: [[12, 6], [168, 178]], g: [[7, 3], [7, 3]], extra: 'manone', gioia: true },
    bandierina: { b: [[12, 6], [155, 170]], g: [[7, 3], [7, 3]], extra: 'bandierina' },
    saluta: { b: [[12, 6], [150, 140]], g: [[6, 3], [6, 3]] },
    seduto: { hip: 160, cosce: 10, b: [[20, 60], [20, 60]], g: [[10, 3], [10, 3]], extra: 'sedile' },
    tiene: { b: [[30, 70], [30, 70]], g: [[6, 3], [6, 3]] },
    // bordo campo
    palo: { b: [[12, 6], [34, 150]], g: [[6, 3], [6, 3]], extra: 'palo' },
    downbox: { b: [[12, 6], [34, 150]], g: [[6, 3], [6, 3]], extra: 'downbox' },
    lavagna: { b: [[10, -70], [95, 95]], g: [[6, 3], [6, 3]], extra: 'lavagna' },
    indica: { b: [[12, 6], [95, 95]], g: [[6, 3], [6, 3]] },
    telecamera: { b: [[10, -70], [150, 190]], g: [[10, 3], [10, 3]], extra: 'telecamera' },
    fotocamera: { b: [[150, -160], [150, -160]], g: [[10, 3], [10, 3]], extra: 'fotocamera' },
    microfono: { b: [[12, 6], [-10, -150]], g: [[6, 3], [6, 3]], extra: 'microfono' },
    conserte: { b: [[-20, -95], [-20, -95]], g: [[8, 3], [8, 3]] },
    acqua: { b: [[0, -25], [0, -25]], g: [[8, 3], [8, 3]], extra: 'acqua' },
    vassoio: { b: [[0, -25], [0, -25]], g: [[8, 3], [8, 3]], extra: 'vassoio' },
    vu: { b: [[150, 168], [150, 168]], g: [[12, 4], [12, 4]], extra: 'pompon', gioia: true },
    fianco: { b: [[150, 168], [40, -60]], g: [[4, 2], [16, 4]], extra: 'pompon', gioia: true },
    // pubblico
    cartello: { b: [[165, 178], [165, 178]], g: [[7, 3], [7, 3]], extra: 'cartello' },
    applaude: { b: [[5, -115], [5, -115]], g: [[7, 3], [7, 3]], gioia: true },
    popcorn: { b: [[15, -90], [20, 120]], g: [[7, 3], [7, 3]], extra: ['popcorn', 'bibita'] },
    selfie: { b: [[12, 6], [120, 160]], g: [[7, 3], [7, 3]], extra: 'telefono', gioia: true },
    binocolo: { b: [[150, -160], [150, -160]], g: [[7, 3], [7, 3]], extra: 'binocolo' },
    trombetta: { b: [[12, 6], [-10, -150]], g: [[7, 3], [7, 3]], extra: 'trombetta' },
};
const luminanza = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
};
let nOmini = 0;
function omino(o = {}) {
    const id = `om${++nOmini}`;
    const tipo = o.tipo || 'giocatore';
    const gioc = tipo === 'giocatore', masc = tipo === 'mascotte', cheer = tipo === 'cheer';
    const P = { hip: 156, torso: 40, cosce: 19, stinchi: 18, ...POSE[o.posa || 'fermo'] };
    const E = new Set([].concat(P.extra || [], o.extra || []));
    if (o.senzaSedile) E.delete('sedile');
    // i piedi a terra in ogni posa: gambe corte e piegate alzerebbero il
    // fondo della scarpa, quindi si sposta l'anca (non chi e' seduto)
    if (!E.has('sedile') && !o.senzaSedile) {
        const giu = Math.max(...P.g.map(([a, b]) => P.cosce * Math.cos(a * Math.PI / 180) + (P.stinchi - 1) * Math.cos(b * Math.PI / 180)));
        P.hip = TERRA - 7.5 - 2 - giu;
    }
    const gioia = o.gioia ?? P.gioia;
    const pelo = o.pelo || '#8a5a2b';
    const BIANCO = '#f3f4f6', BORDO = '#c3c8d0';
    const pelle = masc ? '#fafafa' : BIANCO;
    const maglia = o.maglia || '#7d8590';
    const seconda = o.seconda || '#ffffff';
    const tinta = o.tintaCapelli || '#2b2018';
    const pant = masc ? pelo : BIANCO;
    const scarpe = masc ? pelo : BIANCO;
    // la testa: disegnata con raggio 23 (R0) e scalata di K attorno al centro
    const R0 = masc ? 27 : gioc ? 24 : 23, K = 21 / 23, Rv = R0 * K;
    const neckY = P.hip - P.torso, spY = neckY, hy = neckY - Rv + 3;
    const rad = (a) => a * Math.PI / 180;
    const seg = (p, L, a, s) => ({ x: p.x + s * L * Math.sin(rad(a)), y: p.y + L * Math.cos(rad(a)) });
    const xy = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    const f1 = (n) => n.toFixed(1);
    const tratto = (pts, col, w) => `<path d="M${pts.map(xy).join(' L')}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const mano = (m) => `<circle cx="${f1(m.x)}" cy="${f1(m.y)}" r="6.6" fill="${pelle}" stroke="${BORDO}" stroke-width=".9"/>`;
    // un arto: il bordo grigio sotto separa braccio e busto quando si sovrappongono
    const osso = (pts, w, col = BIANCO) => tratto(pts, BORDO, w + 1.4) + tratto(pts, col, w);
    // un oggetto disegnato attorno a (0,0) e messo in mano, rimpicciolito
    const inMano = (m, cont, s = .62, rot = 0) => `<g transform="translate(${f1(m.x)} ${f1(m.y)}) rotate(${rot}) scale(${s})">${cont}</g>`;
    const testa = (cont) => `<g transform="translate(50 ${f1(hy)}) scale(${K.toFixed(4)}) translate(-50 -${f1(hy)})">${cont}</g>`;
    let defs = '', out = '';

    // la geometria delle braccia prima di tutto: gli oggetti in mano
    // (pali, cartelli) si dispongono sulle mani
    const w = masc ? 19 : gioc ? 18.5 : 17, hB = P.hip + 5 - spY;
    const braccia = [-1, 1].map((s, i) => {
        const su = Math.abs(P.b[i][0]) > 100;
        const sh = { x: 50 + s * (w - 5), y: spY + 7 };
        const el = seg(sh, 18, P.b[i][0], s), ma = seg(el, 16, P.b[i][1], s);
        return { sh, el, ma, su };
    });
    const [mS, mD] = braccia.map(b => b.ma);

    if (E.has('sedile')) out += `<rect x="30" y="${P.hip - 2}" width="40" height="14" rx="4" fill="#5a6274"/><rect x="30" y="${P.hip - 42}" width="40" height="40" rx="6" fill="#4a5163"/>`;

    // dietro la testa: code, parrucche (nella scala della testa)
    const capelli = o.capelli || 'corti';
    const R = R0;
    if (!gioc && !masc && tipo !== 'arbitro') {
        let d = '';
        if (false) d += `<ellipse cx="${50 + R - 1}" cy="${f1(hy + 4)}" rx="7" ry="15" transform="rotate(-18 ${50 + R - 1} ${f1(hy + 4)})" fill="${tinta}"/>`;
        if (capelli === 'parrucca') for (let k = 0; k < 11; k++) {
            const a = rad(170 + k * 20);
            d += `<circle cx="${f1(50 + (R + 3) * Math.cos(a))}" cy="${f1(hy - 2 + (R + 3) * Math.sin(a))}" r="10" fill="${maglia}"/>`;
        }
        if (d) out += testa(d);
    }
    // pali delle catene e del down box: dietro la mano che li tiene
    if (E.has('palo') || E.has('downbox')) {
        const x = f1(mD.x);
        out += `<path d="M${x} ${TERRA} V${E.has('downbox') ? 22 : 18}" stroke="#e6e6e6" stroke-width="2.4" stroke-linecap="round"/>`;
        out += E.has('downbox')
            ? `<rect x="${f1(mD.x - 9)}" y="4" width="18" height="17" rx="3" fill="#ff7a1a"/><text x="${x}" y="17.5" text-anchor="middle" font-family="'Archivo Black', Inter, sans-serif" font-size="12" fill="#1b1b1f">${o.down || 1}</text>`
            : `<rect x="${f1(mD.x - 7)}" y="9" width="14" height="10" rx="3" fill="#ff7a1a"/><rect x="${f1(mD.x - 7)}" y="13" width="14" height="2" fill="#1b1b1f"/>`;
    }

    // gambe grosse, piedi larghi e tondi; il bacino bianco le unisce
    out += `<rect x="${50 - w + 3}" y="${P.hip - 4}" width="${2 * w - 6}" height="13" rx="6.5" fill="${pant}" stroke="${BORDO}" stroke-width="1"/>`;
    [-1, 1].forEach((s, i) => {
        const hip = { x: 50 + s * 7.5, y: P.hip + 2 };
        const knee = seg(hip, P.cosce, P.g[i][0], s), foot = seg(knee, P.stinchi - 1, P.g[i][1], s);
        out += osso([hip, knee, foot], 15, pant);
        out += `<ellipse cx="${f1(foot.x + s * 3)}" cy="${f1(foot.y + 2.5)}" rx="11" ry="6" fill="${scarpe}" stroke="${BORDO}" stroke-width="1"/>`;
    });

    // busto: la maglietta, larga di spalle e un filo stretta in vita
    let fillBusto = maglia;
    if (tipo === 'arbitro') {
        defs += `<pattern id="${id}r" width="6" height="10" patternUnits="userSpaceOnUse"><rect width="6" height="10" fill="#fafafa"/><rect width="3" height="10" fill="#1b1b1f"/></pattern>`;
        fillBusto = `url(#${id}r)`;
    }
    const orlo = (c) => luminanza(c.startsWith('#') ? c : '#7d8590') > .75 ? BORDO : 'rgba(0,0,0,.28)';
    const yb = spY + hB, wv = w - 2;
    out += `<path d="M${50 - w} ${spY + 8} Q${50 - w} ${spY} ${50 - w + 8} ${spY} H${50 + w - 8} Q${50 + w} ${spY} ${50 + w} ${spY + 8} L${50 + wv} ${yb - 5} Q${50 + wv} ${yb} ${50 + wv - 5} ${yb} H${50 - wv + 5} Q${50 - wv} ${yb} ${50 - wv} ${yb - 5} Z" fill="${fillBusto}" stroke="${orlo(maglia)}" stroke-width="1.1"/>`;
    // il girocollo
    out += `<path d="M${50 - 7} ${spY} Q50 ${spY + 6} ${50 + 7} ${spY}" fill="${BIANCO}" stroke="${orlo(maglia)}" stroke-width="1"/>`;
    if (gioc) out += `<circle cx="${50 - w + 4}" cy="${spY + 5}" r="7" fill="${maglia}"/><circle cx="${50 + w - 4}" cy="${spY + 5}" r="7" fill="${maglia}"/>`;
    if (cheer) out += `<path d="M39 ${P.hip - 3} H61 L66 ${P.hip + 10} H34 Z" fill="${maglia}"/><path d="M34.5 ${P.hip + 7} H65.5" stroke="${seconda}" stroke-width="2"/><path d="M46 ${spY + 1} L50 ${spY + 7} L54 ${spY + 1}" fill="none" stroke="${seconda}" stroke-width="2.2" stroke-linejoin="round"/>`;
    if (['volontario', 'coach', 'staff'].includes(tipo)) out += `<path d="M46.5 ${spY + 1} L50 ${spY + 6} L53.5 ${spY + 1}" fill="none" stroke="${seconda}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const gilet = o.gilet || (tipo === 'steward' ? '#d8f23a' : null);
    if (gilet) out += `<rect x="${50 - w + 2}" y="${spY + 2}" width="${2 * w - 4}" height="${hB - 4}" rx="${f1(w * .6)}" fill="${gilet}"/><rect x="${50 - w + 2}" y="${f1(spY + hB * .42)}" width="${2 * w - 4}" height="2.4" fill="#eef0f2"/><rect x="${50 - w + 2}" y="${f1(spY + hB * .66)}" width="${2 * w - 4}" height="2.4" fill="#eef0f2"/><path d="M50 ${spY + 2} V${spY + hB - 2}" stroke="${maglia}" stroke-width="1.8"/>`;
    if (tipo === 'medico') out += `<path d="M50 ${f1(spY + hB * .3)} V${f1(spY + hB * .56)} M${f1(50 - hB * .13)} ${f1(spY + hB * .43)} H${f1(50 + hB * .13)}" stroke="#d9312b" stroke-width="3.4"/>`;
    if (o.numero != null) {
        const fs = Math.min(13, hB * 0.32);
        const ink = o.seconda && o.seconda !== maglia ? seconda : (luminanza(maglia) > 0.6 ? '#1b1b1f' : '#ffffff');
        out += `<text x="50" y="${f1(spY + hB * .45 + fs * 0.36)}" text-anchor="middle" font-family="'Archivo Black', Inter, sans-serif" font-size="${f1(fs)}" fill="${ink}">${o.numero}</text>`;
    }
    const cy = (mS.y + mD.y) / 2;
    if (E.has('vassoio')) out += `<path d="M${50 - w + 3} ${spY + 3} L29 ${f1(cy - 1)} M${50 + w - 3} ${spY + 3} L71 ${f1(cy - 1)}" stroke="#6b5a3a" stroke-width="1.6"/>`;

    // braccia: quelle giu' prima della testa, quelle ALZATE dopo
    let sopra = '';
    braccia.forEach((b) => {
        const manica = tipo === 'arbitro' ? `url(#${id}r)` : maglia;
        const fine = masc ? b.el : lerp(b.sh, b.el, .6);
        const br = osso([b.sh, b.el], 12) + osso([b.el, b.ma], 11, masc ? pelo : BIANCO)
            + tratto([b.sh, fine], orlo(maglia), 15.6) + tratto([b.sh, fine], manica, 14.4) + mano(b.ma);
        if (b.su) sopra += br; else out += br;
    });
    if (E.has('sciarpa')) out += `<path d="M${xy(mS)} L${xy(mD)}" stroke="${seconda}" stroke-width="7" stroke-linecap="round"/><path d="M${xy(lerp(mS, mD, .2))} L${xy(lerp(mS, mD, .28))} M${xy(lerp(mS, mD, .46))} L${xy(lerp(mS, mD, .54))} M${xy(lerp(mS, mD, .72))} L${xy(lerp(mS, mD, .8))}" stroke="${maglia}" stroke-width="7"/>` + mano(mS) + mano(mD);
    if (E.has('acqua')) out += [40.5, 46.5, 52.5, 58.5].map((x, k) => `<rect x="${x - 2.2}" y="${f1(cy - 15)}" width="4.4" height="12" rx="2" fill="#dfe9f2"/><rect x="${x - 1.6}" y="${f1(cy - 17)}" width="3.2" height="2.6" rx="1" fill="${k % 2 ? maglia : seconda}"/>`).join('')
        + `<rect x="37" y="${f1(cy - 4)}" width="26" height="12" rx="3" fill="#2f6db5"/>` + mano(mS) + mano(mD);
    if (E.has('vassoio')) out += `<rect x="27" y="${f1(cy - 2)}" width="46" height="9" rx="2" fill="#ece5d3"/>`
        + [34, 44, 54, 64].map(x => `<ellipse cx="${x + 1}" cy="${f1(cy - 3)}" rx="4.2" ry="2.3" fill="#e3ab5e"/><ellipse cx="${x + 1}" cy="${f1(cy - 3.6)}" rx="3.5" ry="1.1" fill="#c4572e"/>`).join('')
        + `<rect x="33" y="${f1(cy + 2)}" width="34" height="4" rx="1.5" fill="${maglia}"/>` + mano(mS) + mano(mD);

    // ---- la testa, nella scala di comodo (raggio 23) ----
    const occhiY = hy + 4;
    const faccia = (y, dx = 7.5, r = 2.6) => `<circle cx="${50 - dx}" cy="${f1(y)}" r="${r}" fill="#1b1b1f"/><circle cx="${50 + dx}" cy="${f1(y)}" r="${r}" fill="#1b1b1f"/>`
        + (gioia ? `<path d="M45.5 ${f1(y + 6)} Q50 ${f1(y + 11)} 54.5 ${f1(y + 6)}" fill="none" stroke="#5a2a22" stroke-width="2.2" stroke-linecap="round"/>` : '');
    const cupola = (col, y = hy - 4) => `<path d="M${50 - R} ${f1(y)} A${R} ${R} 0 0 1 ${50 + R} ${f1(y)} Z" fill="${col}"/>`;
    const visiera = (col) => `<rect x="${50 - R - 3}" y="${f1(hy - 7)}" width="${2 * R + 6}" height="6" rx="3" fill="${col}"/>`;
    let t = '';
    if (gioc) {
        const casco = o.casco || maglia;
        t += `<circle cx="50" cy="${f1(hy)}" r="${R}" fill="${casco}"/>`
            + `<path d="M50 ${f1(hy - R + 1)} V${f1(hy - 9)}" stroke="${seconda}" stroke-width="5" stroke-linecap="round"/>`
            + `<rect x="35" y="${f1(hy - 5)}" width="30" height="23" rx="10" fill="${BIANCO}"/>`
            + `<path d="M34 ${f1(hy + 7)} Q50 ${f1(hy + 24)} 66 ${f1(hy + 7)}" fill="none" stroke="#c9ced6" stroke-width="2.8" stroke-linecap="round"/>`;
    } else if (masc) {
        const chiaro = '#ecd2ad';
        t += [-1, 1].map(s => `<circle cx="${50 + s * 20}" cy="${f1(hy - 19)}" r="10" fill="${pelo}"/><circle cx="${50 + s * 20}" cy="${f1(hy - 19)}" r="5" fill="${chiaro}"/>`).join('')
            + `<circle cx="50" cy="${f1(hy)}" r="${R}" fill="${pelo}"/><ellipse cx="50" cy="${f1(hy + 11)}" rx="13" ry="10" fill="${chiaro}"/>`
            + `<circle cx="40.5" cy="${f1(hy - 3)}" r="3.4" fill="#1b1b1f"/><circle cx="59.5" cy="${f1(hy - 3)}" r="3.4" fill="#1b1b1f"/>`
            + `<ellipse cx="50" cy="${f1(hy + 7)}" rx="4.5" ry="3.2" fill="#2a1b12"/>`
            + (gioia ? `<path d="M45 ${f1(hy + 12)} Q50 ${f1(hy + 18)} 55 ${f1(hy + 12)}" fill="none" stroke="#2a1b12" stroke-width="2.2" stroke-linecap="round"/>` : '')
            + `<rect x="35" y="${f1(hy - R - 1)}" width="30" height="8" rx="4" fill="${maglia}"/>`;
    } else {
        t += `<circle cx="50" cy="${f1(hy)}" r="${R}" fill="${BIANCO}" stroke="${BORDO}" stroke-width="1.6"/>`;
        if (tipo === 'arbitro') {
            const cap = o.cappello || '#1b1b1f';
            t += cupola(cap) + visiera(cap);
        } else if (false) t += `<path d="M${50 - R} ${f1(hy)} A${R} ${R} 0 0 1 ${50 + R} ${f1(hy)} Q66 ${f1(hy - 7)} 58 ${f1(hy - 4)} Q50 ${f1(hy - 11)} 42 ${f1(hy - 4)} Q34 ${f1(hy - 7)} ${50 - R} ${f1(hy)} Z" fill="${tinta}"/>`;
        else if (false) t += `<path d="M${50 - R - 1} ${f1(hy + 20)} L${50 - R - 1} ${f1(hy)} A${R + 1} ${R + 1} 0 0 1 ${50 + R + 1} ${f1(hy)} L${50 + R + 1} ${f1(hy + 20)} Q${50 + R - 4} ${f1(hy + 23)} ${50 + R - 7} ${f1(hy + 18)} L${50 + R - 7} ${f1(hy - 3)} Q50 ${f1(hy - 13)} ${50 - R + 7} ${f1(hy - 3)} L${50 - R + 7} ${f1(hy + 18)} Q${50 - R + 4} ${f1(hy + 23)} ${50 - R - 1} ${f1(hy + 20)} Z" fill="${tinta}"/>`;
        else if (capelli === 'cappello') t += cupola(maglia) + visiera(maglia) + `<circle cx="50" cy="${f1(hy - R + 1)}" r="2.5" fill="${seconda}"/>`;
        else if (capelli === 'berretto') t += cupola(maglia, hy - 3) + `<rect x="${50 - R}" y="${f1(hy - 8)}" width="${2 * R}" height="7" rx="3.5" fill="${seconda}"/><circle cx="50" cy="${f1(hy - R - 3)}" r="6" fill="${seconda}"/>`;
        else if (capelli === 'cilindro') t += `<rect x="36" y="${f1(hy - R - 26)}" width="28" height="32" rx="3" fill="${maglia}"/><rect x="36" y="${f1(hy - R - 1)}" width="28" height="5" fill="${seconda}"/><rect x="${50 - R - 1}" y="${f1(hy - R + 3)}" width="${2 * R + 2}" height="6" rx="3" fill="${maglia}"/>`;
        else if (capelli === 'parrucca') t += `<path d="M${50 - R} ${f1(hy - 1)} A${R} ${R} 0 0 1 ${50 + R} ${f1(hy - 1)} Q50 ${f1(hy - 9)} ${50 - R} ${f1(hy - 1)} Z" fill="${maglia}"/>`;
        else if (false) for (let k = 0; k < 8; k++) {
            const a = rad(195 + k * 21.5);
            t += `<circle cx="${f1(50 + (R - 2) * Math.cos(a))}" cy="${f1(hy - 1 + (R - 2) * Math.sin(a))}" r="7" fill="${tinta}"/>`;
        }
        if (capelli === 'fascia') t += `<rect x="${50 - R + 1}" y="${f1(hy - 9)}" width="${2 * R - 2}" height="6" rx="3" fill="${maglia}"/><rect x="${50 - R + 1}" y="${f1(hy - 7)}" width="${2 * R - 2}" height="2" fill="${seconda}"/>`;
        if (false) t += `<circle cx="${50 + R - 3}" cy="${f1(hy - 10)}" r="4.5" fill="${cheer ? seconda : maglia}"/>`;
        if (false) t += `<path d="M${50 - R + 3} ${f1(hy + 6)} Q${50 - R + 6} ${f1(hy + R + 2)} 50 ${f1(hy + R + 1)} Q${50 + R - 6} ${f1(hy + R + 2)} ${50 + R - 3} ${f1(hy + 6)} Q50 ${f1(hy + 28)} ${50 - R + 3} ${f1(hy + 6)} Z" fill="${tinta}"/>`;
        if (false) t += `<path d="M35 ${f1(hy + 9)} l5 -2 M60 ${f1(hy + 7)} l5 2" stroke="${maglia}" stroke-width="3" stroke-linecap="round"/>`;
        if (o.occhiali) {
            const pieno = o.occhiali === 'sole';
            t += [-1, 1].map(s => `<circle cx="${50 + s * 7.5}" cy="${f1(occhiY)}" r="5.4" fill="${pieno ? '#1b1b1f' : 'none'}" stroke="#1b1b1f" stroke-width="2"/>`).join('')
                + `<path d="M47 ${f1(occhiY - 1)} Q50 ${f1(occhiY - 3)} 53 ${f1(occhiY - 1)}" fill="none" stroke="#1b1b1f" stroke-width="2"/>`;
        }
        if (o.cuffie) t += `<path d="M${50 - R + 1} ${f1(hy - 1)} A${R - 1} ${R - 1} 0 0 1 ${50 + R - 1} ${f1(hy - 1)}" fill="none" stroke="#2a2d38" stroke-width="3.5"/>`
            + `<rect x="${50 - R - 4}" y="${f1(hy - 6)}" width="9" height="14" rx="4" fill="#2a2d38"/><rect x="${50 + R - 5}" y="${f1(hy - 6)}" width="9" height="14" rx="4" fill="#2a2d38"/>`
            + `<path d="M${50 - R} ${f1(hy + 6)} Q${50 - R + 4} ${f1(hy + 16)} 45 ${f1(hy + 13)}" fill="none" stroke="#2a2d38" stroke-width="2.2"/><circle cx="45" cy="${f1(hy + 13)}" r="2.4" fill="#2a2d38"/>`;
    }
    // gli oggetti attaccati alla faccia stanno nella stessa scala
    if (E.has('telecamera')) t += `<rect x="55" y="${f1(hy - 12)}" width="38" height="24" rx="5" fill="#2b2e36"/><rect x="66" y="${f1(hy - 19)}" width="18" height="6" rx="2" fill="#2b2e36"/><circle cx="66" cy="${f1(hy)}" r="9.5" fill="#15171c"/><circle cx="66" cy="${f1(hy)}" r="5.5" fill="#35609a"/><circle cx="88" cy="${f1(hy - 7)}" r="2" fill="#ff3b30"/>`;
    if (E.has('fotocamera')) t += `<rect x="33" y="${f1(hy - 4)}" width="34" height="20" rx="4" fill="#2b2e36"/><rect x="36" y="${f1(hy - 8)}" width="10" height="5" rx="1.5" fill="#2b2e36"/><circle cx="50" cy="${f1(hy + 6)}" r="9" fill="#15171c"/><circle cx="50" cy="${f1(hy + 6)}" r="5" fill="#35609a"/>`;
    if (E.has('binocolo')) t += [-1, 1].map(s => `<rect x="${50 + s * 8 - 6}" y="${f1(occhiY - 6)}" width="12" height="13" rx="4" fill="#25272e"/><circle cx="${50 + s * 8}" cy="${f1(occhiY + 4)}" r="3.5" fill="#4a6c96"/>`).join('') + `<rect x="47" y="${f1(occhiY - 3)}" width="6" height="5" fill="#25272e"/>`;
    if (E.has('trombetta')) t += `<path d="M52 ${f1(hy + 13)} L84 ${f1(hy - 8)} L92 ${f1(hy + 5)} Z" fill="#e9b93a" stroke="#e9b93a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="88" cy="${f1(hy - 1)}" rx="5" ry="8" transform="rotate(-34 88 ${f1(hy - 1)})" fill="#f6d77a"/>`;
    out += testa(t);

    out += sopra;

    // oggetti in mano (disegnati attorno a 0,0 e rimpiccioliti)
    const palla = `<ellipse rx="9" ry="5.5" fill="#8a4a24"/><path d="M-4 0 H4 M-2 -1.6 V1.6 M0 -1.6 V1.6 M2 -1.6 V1.6" stroke="#fff" stroke-width="1.1"/>`;
    if (E.has('palla-alta')) out += inMano({ x: mD.x + 1, y: mD.y - 4 }, palla, .62, -35);
    if (E.has('palla-fianco')) out += inMano({ x: mD.x - 2, y: mD.y + 1 }, palla, .62, -20);
    if (E.has('fischietto')) out += `<circle cx="${f1(mD.x + 1)}" cy="${f1(mD.y - 4)}" r="2" fill="#c9cdd2"/>` + mano(mD);
    if (E.has('fazzoletto')) out += inMano(mD, `<path d="M0 -3 q7 -7 13 -2 q-2 7 3 10 q-8 3 -14 -1 Z" fill="#ffd21f"/>`);
    if (E.has('manone')) out += inMano(mD, `<rect x="-10" y="-14" width="20" height="20" rx="8" fill="${maglia}"/><rect x="-4" y="-33" width="9" height="23" rx="4.5" fill="${maglia}"/><text x="0" y="1" text-anchor="middle" font-size="7" font-family="Inter, sans-serif" font-weight="800" fill="${seconda}">#1</text>`, .6);
    if (E.has('bandierina')) out += `<path d="M${f1(mD.x)} ${f1(mD.y + 3)} V${f1(mD.y - 24)}" stroke="#e2e2e2" stroke-width="1.6" stroke-linecap="round"/><path d="M${f1(mD.x)} ${f1(mD.y - 24)} L${f1(mD.x + 17)} ${f1(mD.y - 19)} L${f1(mD.x)} ${f1(mD.y - 14)} Z" fill="${maglia}"/>`;
    if (E.has('palo') || E.has('downbox')) out += mano(mD);
    if (E.has('lavagna')) out += inMano({ x: mS.x, y: mS.y - 3 }, `<g transform="rotate(-8)"><rect x="-11" y="-15" width="22" height="28" rx="2.5" fill="#9a6a3a"/><rect x="-8.5" y="-11" width="17" height="22" rx="1" fill="#fafafa"/><path d="M-6 -6 h12 M-6 -1 h9 M-6 4 h11" stroke="#9aa3b0" stroke-width="1.4"/><circle cx="-2" cy="2" r="2.2" fill="none" stroke="#d9312b" stroke-width="1.2"/><rect x="-5" y="-17" width="10" height="5" rx="1.5" fill="#b8bec7"/></g>`, .66) + mano(mS);
    if (E.has('fotocamera') || E.has('binocolo')) out += mano(mS) + mano(mD);
    if (E.has('trombetta')) out += inMano(mD, `<rect x="-4" y="-8" width="8" height="10" rx="2" fill="${maglia}"/>`, .7) + mano(mD);
    if (E.has('microfono')) out += inMano(mD, `<rect x="-2" y="-8" width="4" height="16" rx="2" fill="#2a2d38"/><rect x="-5" y="-8" width="10" height="7" rx="1.5" fill="${seconda}"/><circle cx="0" cy="-13" r="5.5" fill="#4a4e58"/>`, .62) + mano(mD);
    if (E.has('pompon')) braccia.forEach((b, i) => {
        if (!b.su) return;
        for (let k = 0; k < 9; k++) {
            const a = rad(k * 40 + i * 20);
            out += `<circle cx="${f1(b.ma.x + 4.6 * Math.cos(a))}" cy="${f1(b.ma.y + 4.6 * Math.sin(a))}" r="4" fill="${k % 2 ? seconda : maglia}"/>`;
        }
    });
    if (E.has('popcorn')) out += inMano({ x: mS.x, y: mS.y - 1 }, `${[-7, -2, 3, 7, -4, 1, 5].map((x, k) => `<circle cx="${x}" cy="${k < 4 ? -11 : -15}" r="4.2" fill="#fff4cf"/>`).join('')}<path d="M-10 -10 H10 L7 12 H-7 Z" fill="#fafafa"/><path d="M-5.5 -10 L-4 12 M0 -10 V12 M5.5 -10 L4 12" stroke="#d9312b" stroke-width="2.6"/>`, .6) + mano(mS);
    if (E.has('bibita')) out += inMano({ x: mD.x, y: mD.y - 4 }, `<path d="M2 -12 L5 -20" stroke="#d9312b" stroke-width="2" stroke-linecap="round"/><path d="M-6 -11 H6 L4.5 10 H-4.5 Z" fill="${maglia}"/><rect x="-7" y="-13" width="14" height="3.5" rx="1.5" fill="#fafafa"/>`, .6) + mano(mD);
    if (E.has('telefono')) out += inMano(mD, `<rect x="-5" y="-15" width="10" height="17" rx="2.5" fill="#1f2229"/><rect x="-3.5" y="-13" width="7" height="12" rx="1" fill="#6aa2e8"/>`, .6) + mano(mD);
    if (E.has('borsa')) out += inMano(mS, `<rect x="-11" y="2" width="22" height="17" rx="4" fill="#d9312b"/><path d="M0 6 v9 M-4.5 10.5 h9" stroke="#fff" stroke-width="2.6"/>`, .62) + mano(mS);
    if (E.has('cartello')) {
        const testo = o.testo || 'GO!';
        const fondo = o.fondo || '#fafafa', ink = o.fondo ? '#ffffff' : maglia;
        const fs = Math.min(15, 72 / (Math.max(3, testo.length) * .72));
        const yb = Math.min(mS.y, mD.y) - 2, ya = yb - 34;
        out += `<rect x="10" y="${f1(ya)}" width="80" height="34" rx="2.5" fill="${fondo}" stroke="${maglia}" stroke-width="2"/><text x="50" y="${f1(ya + 17 + fs * .36)}" text-anchor="middle" font-family="'Archivo Black', Inter, sans-serif" font-size="${f1(fs)}" fill="${ink}">${testo}</text>` + mano(mS) + mano(mD);
    }

    const ombra = E.has('sedile') || o.senzaSedile ? '' : `<ellipse cx="50" cy="${TERRA + 1}" rx="23" ry="3.2" fill="#000" opacity=".22"/>`;
    // il chiaroscuro: l'alfa sfocata fa da rilievo, una luce da sinistra in
    // alto lo illumina, e il risultato moltiplica i colori
    defs += `<filter id="${id}l" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/><feDiffuseLighting in="b" surfaceScale="5" diffuseConstant="1.18" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting><feComposite in="l" in2="SourceAlpha" operator="in" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply"/></filter>`;
    // lo specchio va DENTRO il filtro: sotto una scala negativa la luce
    // di Chrome si rompe e la figura esce nera; cosi' anche la luce resta
    // da sinistra in alto
    if (o.specchio) out = `<g transform="translate(100 0) scale(-1 1)">${out}</g>`;
    let corpo = `${ombra}<g filter="url(#${id}l)">${out}</g>`;
    if (o.scala) corpo = `<g transform="translate(50 ${TERRA}) scale(${o.scala}) translate(-50 -${TERRA})">${corpo}</g>`;
    const alt = o.h ? `height="${o.h}"` : '';
    return `<svg class="omino" viewBox="0 0 100 200" ${alt} aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ''}${corpo}</svg>`;
}

/* Il tifoso DI PROFILO, rivolto a destra: quelli dietro le porte la
   camera li vede di fianco (guardano il campo, non lei). Stesso omino
   della galleria — testa tonda senza faccia, maglietta, mani a pallina,
   piedi grossi — e stessi oggetti, girati: il cartello e la sciarpa
   sono un po' ruotati verso la camera, se no si vedrebbero di taglio.
   Braccia: [omero, avambraccio] in gradi, 0 = giu', 90 = avanti,
   180 = su; la prima e' quella lontana (dietro il busto). */
const POSE_LATO = {
    fermo: [[8, 4], [-6, -2]], applaude: [[35, 120], [30, 112]], esulta: [[125, 150], [115, 145]],
    touchdown: [[142, 168], [132, 160]], vu: [[120, 140], [108, 132]], cartello: [[135, 170], [128, 164]],
    sciarpa: [[150, 176], [105, 140]], manone: [[10, 5], [140, 172]], bandierina: [[12, 6], [135, 170]],
    popcorn: [[22, 100], [34, 140]], trombetta: [[62, 158], [52, 150]], binocolo: [[72, 168], [62, 164]],
    selfie: [[10, 4], [118, 135]], saluta: [[8, 4], [125, 168]], conserte: [[40, 108], [42, 104]],
};
function ominoLato(o = {}) {
    const id = `ol${++nOmini}`;
    const BIANCO = '#f3f4f6', BORDO = '#c3c8d0', OMBRA = '#d9dde3';
    const maglia = o.maglia || '#7d8590', seconda = o.seconda || '#ffffff';
    const [bL, bV] = POSE_LATO[o.posa] || POSE_LATO.fermo;
    const hip = TERRA - 9.5 - 36, spY = hip - 40, R = 21, hx = 53, hy = spY - R + 3;
    const rad = (a) => a * Math.PI / 180, f1 = (n) => n.toFixed(1);
    const seg = (p, L, a) => ({ x: p.x + L * Math.sin(rad(a)), y: p.y + L * Math.cos(rad(a)) });
    const xy = (p) => `${f1(p.x)} ${f1(p.y)}`;
    const tratto = (pts, col, w) => `<path d="M${pts.map(xy).join(' L')}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const osso = (pts, w, col = BIANCO) => tratto(pts, BORDO, w + 1.4) + tratto(pts, col, w);
    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const mano = (m, col = BIANCO) => `<circle cx="${f1(m.x)}" cy="${f1(m.y)}" r="6.4" fill="${col}" stroke="${BORDO}" stroke-width=".9"/>`;
    const orlo = luminanza(maglia) > .75 ? BORDO : 'rgba(0,0,0,.28)';
    const braccio = (b, sh, lontano) => {
        const el = seg(sh, 20, b[0]), ma = seg(el, 18, b[1]);
        const pelle = lontano ? OMBRA : BIANCO;
        const s = osso([sh, el], 12, pelle) + osso([el, ma], 11, pelle)
            + tratto([sh, lerp(sh, el, .6)], orlo, 15.4) + tratto([sh, lerp(sh, el, .6)], maglia, 14.2);
        return { s, el, ma, pelle };
    };
    const shL = { x: 47, y: spY + 8 }, shV = { x: 52, y: spY + 8 };
    const L = braccio(bL, shL, true), V = braccio(bV, shV, false);
    const posa = o.posa || 'fermo';
    let out = '';
    // dietro a tutto: la parrucca, il braccio lontano, la gamba lontana
    if (o.capelli === 'parrucca') for (let k = 0; k < 8; k++) {
        const a = rad(100 + k * 26);
        out += `<circle cx="${f1(hx - 2 + (R + 2) * Math.cos(a))}" cy="${f1(hy - 3 - (R + 2) * Math.sin(a))}" r="9" fill="${maglia}"/>`;
    }
    out += L.s + mano(L.ma, L.pelle);
    // gambe: la lontana un filo piu' scura e indietro
    [[46, OMBRA, -1.5], [52, BIANCO, 1.5]].forEach(([x, col, dx]) => {
        const a = { x, y: hip + 2 }, b = { x: x + dx, y: TERRA - 7.5 };
        out += osso([a, b], 15, col) + `<ellipse cx="${f1(b.x + 6)}" cy="${f1(b.y + 2.5)}" rx="12" ry="6" fill="${col}" stroke="${BORDO}" stroke-width="1"/>`;
    });
    out += `<rect x="37" y="${hip - 4}" width="26" height="13" rx="6.5" fill="${BIANCO}" stroke="${BORDO}" stroke-width="1"/>`;
    // il busto di fianco: schiena dritta, petto e pancia un po' in fuori
    const yb = hip + 5;
    out += `<path d="M38 ${spY + 8} Q38 ${spY} 46 ${spY} H56 Q63 ${spY} 64 ${spY + 9} Q66 ${f1(spY + 26)} 63 ${yb - 5} Q62 ${yb} 57 ${yb} H43 Q38 ${yb} 38 ${yb - 5} Z" fill="${maglia}" stroke="${orlo}" stroke-width="1.1"/>`;
    out += `<path d="M53 ${spY + .5} Q57 ${spY + 4} 61 ${spY + 2}" fill="none" stroke="${BIANCO}" stroke-width="2.2" stroke-linecap="round"/>`;
    if (o.sciarpaCollo) out += `<path d="M44 ${spY + 2} Q53 ${spY + 7} 62 ${spY + 3}" stroke="${seconda}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M59 ${spY + 4} L62 ${spY + 22}" stroke="${seconda}" stroke-width="5" stroke-linecap="round"/><path d="M59.6 ${spY + 10} l1.6 0 M60.4 ${spY + 16} l1.6 0" stroke="${maglia}" stroke-width="3"/>`;
    // la testa
    let t = `<circle cx="${hx + R - 1}" cy="${f1(hy + 4)}" r="3.6" fill="${BIANCO}" stroke="${BORDO}" stroke-width="1.2"/><circle cx="${hx}" cy="${f1(hy)}" r="${R}" fill="${BIANCO}" stroke="${BORDO}" stroke-width="1.5"/><circle cx="${hx + R - 2}" cy="${f1(hy + 4)}" r="3" fill="${BIANCO}"/>`;
    const cupola = (col, y = hy - 3) => `<path d="M${hx - R} ${f1(y)} A${R} ${R} 0 0 1 ${hx + R} ${f1(y)} Z" fill="${col}"/>`;
    if (o.capelli === 'cappello') t += cupola(maglia) + `<path d="M${hx + R - 6} ${f1(hy - 6)} H${hx + R + 13} Q${hx + R + 15} ${f1(hy - 2)} ${hx + R + 10} ${f1(hy - 1)} H${hx + R - 6} Z" fill="${maglia}"/><circle cx="${hx}" cy="${f1(hy - R + 1)}" r="2.4" fill="${seconda}"/>`;
    else if (o.capelli === 'berretto') t += cupola(maglia, hy - 2) + `<rect x="${hx - R}" y="${f1(hy - 8)}" width="${2 * R}" height="7" rx="3.5" fill="${seconda}"/><circle cx="${hx - 3}" cy="${f1(hy - R - 3)}" r="6" fill="${seconda}"/>`;
    else if (o.capelli === 'cilindro') t += `<rect x="${hx - 13}" y="${f1(hy - R - 25)}" width="26" height="31" rx="3" fill="${maglia}"/><rect x="${hx - 13}" y="${f1(hy - R - 1)}" width="26" height="5" fill="${seconda}"/><rect x="${hx - R - 2}" y="${f1(hy - R + 3)}" width="${2 * R + 4}" height="5" rx="2.5" fill="${maglia}"/>`;
    else if (o.capelli === 'parrucca') t += `<path d="M${hx - R} ${f1(hy - 2)} A${R} ${R} 0 0 1 ${hx + R} ${f1(hy - 2)} Q${hx} ${f1(hy - 9)} ${hx - R} ${f1(hy - 2)} Z" fill="${maglia}"/>`;
    else if (o.capelli === 'fascia') t += `<rect x="${hx - R + 1}" y="${f1(hy - 9)}" width="${2 * R - 2}" height="6" rx="3" fill="${maglia}"/><rect x="${hx - R + 1}" y="${f1(hy - 7)}" width="${2 * R - 2}" height="2" fill="${seconda}"/>`;
    if (o.occhiali) t += `<path d="M${hx + R - 9} ${f1(hy + 3)} H${hx + R + 1}" stroke="#1b1b1f" stroke-width="5" stroke-linecap="round"/><path d="M${hx + 2} ${f1(hy + 1)} H${hx + R - 8}" stroke="#1b1b1f" stroke-width="1.8"/>`;
    if (posa === 'binocolo') t += `<rect x="${hx + R - 6}" y="${f1(hy - 3)}" width="17" height="11" rx="3.5" fill="#25272e"/><rect x="${hx + R + 9}" y="${f1(hy - 4)}" width="4" height="13" rx="1.5" fill="#4a6c96"/>`;
    if (posa === 'trombetta') t += `<path d="M${hx + R - 2} ${f1(hy + 6)} L${hx + R + 26} ${f1(hy - 4)} L${hx + R + 26} ${f1(hy + 16)} Z" fill="#e9b93a" stroke="#e9b93a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="${hx + R + 26}" cy="${f1(hy + 6)}" rx="3.5" ry="10" fill="#f6d77a"/>`;
    out += t;
    // il braccio vicino e gli oggetti
    const mV = V.ma, mL = L.ma;
    if (posa === 'cartello') {
        // il cartello girato di tre quarti: stretto, con la scritta schiacciata
        const testo = o.testo || 'GO!', fondo = o.fondo || '#fafafa', ink = o.fondo ? '#ffffff' : maglia;
        const x0 = Math.min(mV.x, mL.x) - 4, x1 = x0 + 34, ya = Math.min(mV.y, mL.y) - 30, yb2 = ya + 32;
        const fs = Math.min(15, 72 / (Math.max(3, testo.length) * .72));
        out += `<path d="M${f1(x0)} ${f1(ya + 3)} L${f1(x1)} ${f1(ya)} L${f1(x1)} ${f1(yb2 - 3)} L${f1(x0)} ${f1(yb2)} Z" fill="${fondo}" stroke="${maglia}" stroke-width="2" stroke-linejoin="round"/>`
            + `<text transform="translate(${f1((x0 + x1) / 2)} ${f1((ya + yb2) / 2 + fs * .3)}) skewY(-5) scale(.42 1)" text-anchor="middle" font-family="'Archivo Black', Inter, sans-serif" font-size="${f1(fs)}" fill="${ink}">${testo}</text>`;
    }
    if (posa === 'sciarpa') out += `<path d="M${xy(mL)} L${xy(mV)}" stroke="${seconda}" stroke-width="7" stroke-linecap="round"/><path d="M${xy(lerp(mL, mV, .22))} L${xy(lerp(mL, mV, .32))} M${xy(lerp(mL, mV, .5))} L${xy(lerp(mL, mV, .6))} M${xy(lerp(mL, mV, .78))} L${xy(lerp(mL, mV, .86))}" stroke="${maglia}" stroke-width="7"/>`
        + `<path d="M${xy(mV)} q3 9 1 17" stroke="${seconda}" stroke-width="5" fill="none" stroke-linecap="round"/>` + mano(mL, L.pelle);
    if (posa === 'popcorn') out += `<g transform="translate(${f1(mL.x + 2)} ${f1(mL.y - 2)}) scale(.62)">${[-7, -2, 3, 7, -4, 1, 5].map((x, k) => `<circle cx="${x}" cy="${k < 4 ? -11 : -15}" r="4.2" fill="#fff4cf"/>`).join('')}<path d="M-10 -10 H10 L7 12 H-7 Z" fill="#fafafa"/><path d="M-5.5 -10 L-4 12 M0 -10 V12 M5.5 -10 L4 12" stroke="#d9312b" stroke-width="2.6"/></g>`;
    out += V.s;
    if (posa === 'manone') out += `<g transform="translate(${f1(mV.x)} ${f1(mV.y)}) rotate(8) scale(.62)"><rect x="-10" y="-14" width="20" height="20" rx="8" fill="${maglia}"/><rect x="-1" y="-33" width="9" height="23" rx="4.5" fill="${maglia}"/></g>`;
    if (posa === 'bandierina') out += `<path d="M${f1(mV.x)} ${f1(mV.y + 3)} V${f1(mV.y - 26)}" stroke="#e2e2e2" stroke-width="1.6" stroke-linecap="round"/><path d="M${f1(mV.x)} ${f1(mV.y - 26)} Q${f1(mV.x - 9)} ${f1(mV.y - 24)} ${f1(mV.x - 18)} ${f1(mV.y - 20)} L${f1(mV.x)} ${f1(mV.y - 15)} Z" fill="${maglia}"/>`;
    if (posa === 'selfie') out += `<g transform="translate(${f1(mV.x)} ${f1(mV.y)}) rotate(-20) scale(.6)"><rect x="-5" y="-15" width="10" height="17" rx="2.5" fill="#1f2229"/><rect x="-3.5" y="-13" width="7" height="12" rx="1" fill="#6aa2e8"/></g>`;
    out += mano(mV);
    const ombra = `<ellipse cx="52" cy="${TERRA + 1}" rx="22" ry="3" fill="#000" opacity=".22"/>`;
    const defs = `<filter id="${id}l" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/><feDiffuseLighting in="b" surfaceScale="5" diffuseConstant="1.18" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting><feComposite in="l" in2="SourceAlpha" operator="in" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply"/></filter>`;
    let corpo = `${ombra}<g filter="url(#${id}l)">${out}</g>`;
    if (o.scala) corpo = `<g transform="translate(50 ${TERRA}) scale(${o.scala}) translate(-50 -${TERRA})">${corpo}</g>`;
    return `<svg class="omino" viewBox="0 0 100 200" aria-hidden="true"><defs>${defs}</defs>${corpo}</svg>`;
}

/* Una scena di piu' omini insieme (le catene): ogni omino in una sua
   casella da 100x200, `specchio` per girarlo verso sinistra (meglio
   `omino({ specchio: true })`: qui il filtro di luce si annerisce). */
function scena(W, sfondo, figure, davanti = '') {
    const dentro = figure.map(f => {
        const inner = f.svg.replace(/^<svg class="omino"[^>]*>/, '').replace(/<\/svg>$/, '');
        const n = `<svg width="100" height="200" viewBox="0 0 100 200" overflow="visible">${inner}</svg>`;
        return f.specchio ? `<g transform="translate(${f.x + 100} 0) scale(-1 1)">${n}</g>` : `<g transform="translate(${f.x} 0)">${n}</g>`;
    }).join('');
    return `<svg class="omino omino--scena" viewBox="0 0 ${W} 200" style="width:${Math.round(W / 200 * 120)}px" aria-hidden="true">${sfondo}${dentro}${davanti}</svg>`;
}

/* La panchina vista DALL'ALTO, come quelle degli stadi NFL: moduli
   bianchi stampati (schienale inclinato verso le tribune, seduta, bordo
   davanti), sul tappeto di gomma verde scuro, i ventilatori grandi
   dietro e il tavolino della borraccia in fondo. Il campo e' in basso.
   `seduti`: per ogni posto, null o i colori di chi ci sta seduto
   (visto dall'alto: spalle e casco). */
function panchinaDallAlto({ moduli = 3, posti = 4, seduti = [] } = {}) {
    const M = 128, GAP = 10, X0 = 54, W = X0 + moduli * (M + GAP) + 64, H = 150;
    let s = `<rect x="6" y="58" width="${W - 12}" height="86" rx="4" fill="#1b2a21"/>`;
    for (let x = 14; x < W - 12; x += 14) s += `<path d="M${x} 60 V142" stroke="#22342a" stroke-width="1"/>`;
    // i ventilatori dietro, a cavallo dei moduli: il tamburo visto da sopra
    const vent = (x) => `<rect x="${x}" y="6" width="40" height="30" rx="7" fill="#e3e7eb"/><rect x="${x + 3}" y="30" width="34" height="6" rx="2" fill="#c3c9d0"/>`
        + [0, 1, 2, 3, 4].map(k => `<path d="M${x + 8 + k * 6} 11 V27" stroke="#c9cfd6" stroke-width="2" stroke-linecap="round"/>`).join('')
        + `<rect x="${x + 14}" y="36" width="12" height="8" fill="#9aa2ac"/>`;
    s += vent(8);
    for (let m = 1; m < moduli; m++) s += vent(X0 + m * (M + GAP) - GAP / 2 - 20);
    // i moduli: ombra sul tappeto, schienale, seduta, bordo
    for (let m = 0; m < moduli; m++) {
        const x = X0 + m * (M + GAP);
        s += `<rect x="${x + 2}" y="76" width="${M}" height="10" rx="6" fill="#000" opacity=".28"/>`
            + `<rect x="${x}" y="30" width="${M}" height="52" rx="9" fill="#d4d9df"/>`
            + `<rect x="${x}" y="30" width="${M}" height="18" rx="9" fill="#eceff2"/><rect x="${x + 2}" y="31" width="${M - 4}" height="3" rx="1.5" fill="#fbfcfd"/>`
            + `<rect x="${x + 4}" y="46" width="${M - 8}" height="30" rx="6" fill="#ffffff"/>`
            + `<rect x="${x + 26}" y="38" width="12" height="2.6" rx="1" fill="#3a3f48"/><rect x="${x + M - 38}" y="38" width="12" height="2.6" rx="1" fill="#3a3f48"/>`;
    }
    // il tavolino con la borraccia grande e i bicchieri, in fondo a destra
    const xt = W - 58;
    s += `<rect x="${xt}" y="48" width="48" height="40" rx="4" fill="#5a6274"/><circle cx="${xt + 17}" cy="66" r="13" fill="#ff8a1f"/><circle cx="${xt + 17}" cy="66" r="9" fill="#ffffff"/><circle cx="${xt + 17}" cy="66" r="3" fill="#ff8a1f"/>`
        + [0, 1, 2].map(k => `<circle cx="${xt + 38}" cy="${56 + k * 10}" r="3.6" fill="#f4f4f4"/>`).join('');
    // chi e' seduto, dall'alto: spalle larghe e casco un filo in avanti
    for (let m = 0; m < moduli; m++) for (let p = 0; p < posti; p++) {
        const c = seduti[m * posti + p];
        if (!c) continue;
        const x = X0 + m * (M + GAP) + (p + .5) * (M / posti);
        s += `<ellipse cx="${f2(x)}" cy="58" rx="13" ry="8.5" fill="${c.maglia}"/><text x="${f2(x)}" y="56" text-anchor="middle" font-family="'Archivo Black', Inter, sans-serif" font-size="6.5" fill="${luminanza(c.maglia) > .6 ? '#1b1b1f' : '#fff'}">${c.numero ?? ''}</text>`
            + `<circle cx="${f2(x)}" cy="64" r="7.5" fill="${c.maglia}"/><path d="M${f2(x)} 57 V69" stroke="${c.seconda}" stroke-width="2.2"/><path d="M${f2(x - 5)} 69 Q${f2(x)} 74 ${f2(x + 5)} 69" fill="none" stroke="#c9ced6" stroke-width="1.6"/>`;
    }
    return `<svg class="omino omino--scena" viewBox="0 0 ${W} ${H}" style="width:${Math.round(W / H * 120)}px" aria-hidden="true">${s}</svg>`;
}
const f2 = (n) => n.toFixed(1);


/* ---------- I CARTELLI (card stunt) e la striscia LED ----------
   Quando il pubblico alza i cartoncini e fa un disegno: ogni tifoso e'
   un "pixel". Un disegno si fa alla risoluzione dei cartoncini (un
   cartoncino = un tifoso), si riporta ai soli colori della squadra
   (bianco e nero compresi: i cartoncini veri sono di pochi colori) e
   si stampa a quadretti con un filo di luce diverso su ognuno, come
   cartoncini tenuti a mano. Lo stesso disegno serve al lato lungo
   (296 x 24 cartoncini) e alle curve dietro le porte (166 x 24, letto
   in verticale come la scritta della end zone). */
const NOMI_SQ = { capi: 'CAPI DEI PIANETI', lasers: 'LASERS', oscurus: 'OSCURUS', sommo: 'SOMMO' };
/* La coreografia dei cartelli e' SPENTA per ora (deciso con l'utente:
   prima la folla completa a riposo). Il codice e i disegni restano:
   rimettendo true tornano i piani sugli spalti, l'avvio a fine intro, i
   comandi e la galleria del banco */
const COREOGRAFIA = false;
const loghiSq = new Map();
function logoSq(key) {
    if (!loghiSq.has(key)) loghiSq.set(key, new Promise(ok => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => ok(null);
        im.src = `Team%20Logo/team_${key}.svg`;
    }));
    return loghiSq.get(key);
}
const FONT_C = "'Archivo Black', 'Arial Black', Impact, sans-serif";
// una scritta centrata nel riquadro (x, y, w, h), rimpicciolita se non ci sta
function scrivi(cx, testo, x, y, w, h, col, bordo) {
    let fs = h;
    cx.font = `${fs}px ${FONT_C}`;
    const m = cx.measureText(testo).width;
    if (m > w) { fs = fs * w / m; cx.font = `${fs}px ${FONT_C}`; }
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const tx = x + w / 2, ty = y + h / 2 + fs * .05;
    if (bordo) { cx.lineJoin = 'round'; cx.lineWidth = Math.max(1.2, fs * .16); cx.strokeStyle = bordo; cx.strokeText(testo, tx, ty); }
    cx.fillStyle = col;
    cx.fillText(testo, tx, ty);
}
const rett = (cx, col, x, y, w, h) => { cx.fillStyle = col; cx.fillRect(x, y, w, h); };
// fra i colori dati, quello che si stacca di piu' dal fondo
const staccato = (fondo, ...cc) => cc.reduce((a, b) => Math.abs(luminanza(b) - luminanza(fondo)) > Math.abs(luminanza(a) - luminanza(fondo)) ? b : a);
/* I disegni dei cartelli. Col tasto il tabellone sparisce e la tribuna di
   fronte si vede tutta: l'anello basso (file 0-23) porta la scritta
   principale, grande quanto ci sta (Z.titolo, fino a 21 file), l'anello
   alto (28-41, la cima spesso fuori finestra) una seconda scritta o le
   figure. Le scritte sono a PIXEL, un cartoncino per pixel: in un
   carattere vero diventavano macchie (in altezza una fila vale circa
   tre posti). Partita da sola la coreografia lascia il tabellone, che
   copre il centro dell'anello basso: e' il prezzo del punteggio a vista.
   S = { c1, c2, c3, nome, corto, key, logo, punti, avanti }. */
const RIGHE_CRT = 24 + 4 + 14;      // = TRIB.file + FILE_CRT.gap + TRIB.file2
const AR = 19 / 6.6;                // una fila e' alta quasi tre posti
const BIANCO = '#FFFFFF', NERO = '#141414', ROSSO = '#C8102E';
const FONT5 = { 'A': 'ehhvhhh', 'B': 'uhhuhhu', 'C': 'ehggghe', 'D': 'uhhhhhu', 'E': 'vgguggv', 'F': 'vgguggg', 'G': 'ehgnhhf', 'H': 'hhhvhhh', 'I': 'e44444e', 'J': '72222ic', 'K': 'hikokih', 'L': 'ggggggv', 'M': 'hrllhhh', 'N': 'hhpljhh', 'O': 'ehhhhhe', 'P': 'uhhuggg', 'Q': 'ehhhlid', 'R': 'uhhukih', 'S': 'fgge11u', 'T': 'v444444', 'U': 'hhhhhhe', 'V': 'hhhhha4', 'W': 'hhhllla', 'X': 'hha4ahh', 'Y': 'hha4444', 'Z': 'v1248gv', '0': 'ehjlphe', '1': '4c4444e', '2': 'eh1248v', '3': 'v2421he', '4': '26aiv22', '5': 'vgu11he', '6': '68guhhe', '7': 'v124888', '8': 'ehhehhe', '9': 'ehhf12c', '!': '4444404', '?': 'eh12404', '\'': '4480000', '#': 'aavavaa', '-': '000v000', '.': '00000cc', '&': 'cik8lid', '$': '4fke5u4', '*': '0avve40' };
// una lettera: sette righe di cinque, ogni carattere della stringa una riga in base 32
const glifo = (c) => [...FONT5[c]].map(ch => parseInt(ch, 32).toString(2).padStart(5, '0'));
// le figure a pixel, righe dall'alto
const FIG = {
    stella: ['0001000', '0001000', '1111111', '0111110', '0011100', '0110110', '1000001'],
    cuore: ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'],
    trofeo: ['1111111', '1111111', '0111110', '0011100', '0001000', '0011100', '0111110'],
    manone: ['0011000', '0011000', '0011000', '0111110', '1111111', '1111111', '0111110'],
    corona: ['100010001', '110111011', '111111111', '111111111', '111111111', '000000000', '111111111'],
    giu: ['0011100', '0011100', '0011100', '1111111', '0111110', '0011100', '0001000'],
    sacchetto: ['10101', '11111', '10101', '11111', '11111', '11011', '11111'],
    biglietto: ['1111011111', '1111011111', '0111011110', '0111111110', '0111011110', '1111011111', '1111011111'],
    freccia: ['0001000', '0001100', '1111110', '1111111', '1111110', '0001100', '0001000'],
};
// il righello di un disegno: dove cade ogni fila di cartoncini sul canvas
function righello(cx, W, H) {
    const hr = H / RIGHE_CRT;
    // cima della fila r (0 = la piu' bassa), a pixel interi: con i bordi
    // a meta' pixel le file si mescolavano e la quantizzazione sbavava
    // (il cartoncino legge il centro della fila, che resta dentro)
    const y = (r) => Math.round((RIGHE_CRT - r - 1) * hr);
    const Z = {
        hr, y,
        file(r0, r1, col) { cx.fillStyle = col; cx.fillRect(0, y(r1), W, y(r0 - 1) - y(r1)); },
        // pr = file per pixel (1 di fronte; sui lati le lettere sono piu' alte)
        figura(righe, x, r0, p, col, pr = 1) {
            cx.fillStyle = col;
            righe.forEach((rg, i) => {
                const r = r0 + (righe.length - 1 - i) * pr;
                [...rg].forEach((b, j) => { if (b === '1') cx.fillRect(x + j * p, y(r + pr - 1), p, y(r - 1) - y(r + pr - 1)); });
            });
        },
        larghezza: (t) => [...t].reduce((s, c) => s + (FONT5[c] ? 6 : 4), -1),
        // la scritta su sette file da r0 in su, centrata fra x0 e x1;
        // fondo = un riquadro dietro la sola scritta
        scritta(testo, r0, col, { x0 = 0, x1 = W, p = 0, pr = 1, pmax = 4, fondo } = {}) {
            const t = testo.toUpperCase(), l = Z.larghezza(t);
            p = p || Math.max(1, Math.min(pmax, Math.floor((x1 - x0 - 6) / l)));
            const da = Math.round(x0 + (x1 - x0 - l * p) / 2);
            if (fondo) { cx.fillStyle = fondo; cx.fillRect(da - 2 * p, y(r0 + 7 * pr - 1), (l + 4) * p, y(r0 - 1) - y(r0 + 7 * pr - 1)); }
            let x = da;
            for (const c of t) {
                if (FONT5[c]) Z.figura(glifo(c), x, r0, p, col, pr);
                x += (FONT5[c] ? 6 : 4) * p;
            }
            return { p, da, a: da + l * p };
        },
        /* la scritta GRANDE dell'anello basso (file r0..r1): una riga, o
           due se cosi' viene piu' grande (una stringa con spazi si spezza
           da sola; un array e' gia' diviso). Pixel alti pr file (1-3) e
           larghi p posti: quadrati quando p = pr * AR, stretti fino a meta'
           se la riga e' lunga. fondo = riquadro dietro tutto il blocco. */
        titolo(righe, col, { r0 = 1, r1 = 22, x0 = 0, x1 = W, fondo, gap = 1 } = {}) {
            const alto = r1 - r0 + 1, largo = x1 - x0 - 8;
            const combo = (n) => n === 0 ? [[]] : combo(n - 1).flatMap(c => [1, 2, 3].map(v => [...c, v]));
            const prova = (rr) => {
                const lt = rr.map(t => Z.larghezza(t.toUpperCase()));
                let best = null;
                for (const prs of combo(rr.length)) {
                    const h = prs.reduce((s, pr) => s + 7 * pr, 0) + gap * (prs.length - 1);
                    // la riga grande e' l'ultima: la parola che conta (COACH, CAPI, TEAM...)
                    if (h > alto || prs.at(-1) < Math.max(...prs)) continue;
                    const ps = prs.map((pr, i) => Math.min(Math.round(pr * AR), Math.floor(largo / lt[i])));
                    if (ps.some((p, i) => p < 1 || (prs[i] > 1 && p < prs[i] * AR * .5))) continue;
                    const area = prs.reduce((s, pr, i) => s + 7 * pr * ps[i] * lt[i], 0);
                    if (!best || area > best.area) best = { prs, ps, h, area, rr, lt };
                }
                return best;
            };
            let best = prova(Array.isArray(righe) ? righe : [righe]);
            if (!Array.isArray(righe) && righe.includes(' ')) {
                const parole = righe.split(' ');
                for (let i = 1; i < parole.length; i++) {
                    const b = prova([parole.slice(0, i).join(' '), parole.slice(i).join(' ')]);
                    if (b && (!best || b.area > best.area * 1.1)) best = b;
                }
            }
            if (!best) return Z.scritta([].concat(righe).join(' '), r0, col, { x0, x1, fondo });
            // dall'alto in basso, centrato in altezza
            let cima = r1 - Math.floor((alto - best.h) / 2);
            const pezzi = best.rr.map((t, i) => {
                const pr = best.prs[i], p = best.ps[i], l = best.lt[i], rb = cima - 7 * pr + 1;
                cima = rb - 1 - gap;
                return { t, pr, p, l, rb, da: Math.round(x0 + (x1 - x0 - l * p) / 2) };
            });
            const da = Math.min(...pezzi.map(q => q.da)), a = Math.max(...pezzi.map(q => q.da + q.l * q.p));
            if (fondo) {
                const m = Math.max(...pezzi.map(q => q.p)) * 2;
                const rT = Math.min(r1 + 1, pezzi[0].rb + 7 * pezzi[0].pr), rB = Math.max(r0 - 1, pezzi.at(-1).rb - 1);
                cx.fillStyle = fondo; cx.fillRect(da - m, y(rT), a - da + 2 * m, y(rB - 1) - y(rT));
            }
            pezzi.forEach(q => Z.scritta(q.t, q.rb, col, { x0: q.da, x1: q.da + q.l * q.p, p: q.p, pr: q.pr }));
            return { da, a, pezzi };
        },
    };
    return Z;
}
// un fondo pixel per pixel: fn(x, r) da' il colore; x in posti, r in file (0 = la piu' bassa)
function campo(cx, W, H, fn) {
    const img = cx.createImageData(W, H), px = img.data, cache = new Map();
    for (let yy = 0; yy < H; yy++) {
        const r = RIGHE_CRT - (yy + .5) / H * RIGHE_CRT - .5;
        for (let x = 0; x < W; x++) {
            const c = fn(x, r);
            let v = cache.get(c);
            if (!v) cache.set(c, v = rgb(c));
            const i = (yy * W + x) * 4;
            px[i] = v[0]; px[i + 1] = v[1]; px[i + 2] = v[2]; px[i + 3] = 255;
        }
    }
    cx.putImageData(img, 0, 0);
}
const par = (n) => ((Math.floor(n) % 2) + 2) % 2;
function strisce(cx, W, H, cc, passo = H * .35) {
    for (let i = -Math.ceil(H / passo) - 2, k = 0; i * passo < W + H; i++, k++) {
        cx.fillStyle = cc[k % cc.length];
        cx.beginPath(); cx.moveTo(i * passo, H); cx.lineTo(i * passo + passo, H); cx.lineTo(i * passo + passo + H, 0); cx.lineTo(i * passo + H, 0); cx.fill();
    }
}
// la stessa figura a file sfalsate su tutta la tribuna
function tappeto(Z, W, fig, p, passo, colori) {
    const w = fig[0].length * p;
    for (let b = 0; b < 6; b++) for (let x = (b % 2) * passo / 2 + 3, i = 0; x < W - w; x += passo, i++) Z.figura(fig, x, b * 7, p, colori[(i + b) % colori.length]);
}
const chiaro = (S) => staccato(S.c1, S.c2, S.c3, BIANCO);       // quello che si legge sul colore della squadra
const scuroDi = (S) => [S.c1, S.c2, S.c3, NERO].reduce((a, b) => luminanza(b) < luminanza(a) ? b : a);
// la protesta e' in bianco, nero e rosso: il colore della squadra resta solo per l'ironia
const PROTESTA = (S) => [NERO, BIANCO, ROSSO, S.c1];
const logoIn = (cx, S, x, y, l) => {
    if (!S.logo) return;
    const k = Math.min(l / S.logo.width, l / S.logo.height);
    cx.drawImage(S.logo, x + (l - S.logo.width * k) / 2, y + (l - S.logo.height * k) / 2, S.logo.width * k, S.logo.height * k);
};
// il motivo della squadra: pianeti, laser, lune, corone
const MOTIVI = {
    capi(cx, W, H, S, Z) {
        rett(cx, S.c2, 0, 0, W, H);
        cx.fillStyle = BIANCO;
        for (let i = 0; i < 110; i++) cx.fillRect((i * 97) % W, (i * 53) % H, 1, 1);
        [[.12, 32, 7], [.38, 31, 5], [.64, 33, 8], [.9, 31, 6], [.065, 12, 12], [.935, 14, 13]].forEach(([fx, r, rr]) => {
            const x = fx * W, yy = Z.y(r) + Z.hr / 2;
            cx.fillStyle = S.c1; cx.beginPath(); cx.arc(x, yy, rr, 0, 7); cx.fill();
            cx.strokeStyle = BIANCO; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(x, yy, rr * 1.9, rr * .42, -.25, 0, 7); cx.stroke();
        });
        Z.titolo('RULE THE GALAXY', BIANCO, { fondo: S.c2, x0: 34, x1: W - 34 });
    },
    lasers(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        for (let i = 0; i < 16; i++) {
            cx.strokeStyle = i % 3 ? S.c1 : BIANCO; cx.lineWidth = 5;
            cx.beginPath(); cx.moveTo(i % 2 ? 0 : W, H); cx.lineTo(W * i / 15, 0); cx.stroke();
        }
        Z.titolo('LIGHT \'EM UP', S.c1, { fondo: NERO });
    },
    oscurus(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        cx.fillStyle = BIANCO;
        for (let i = 0; i < 90; i++) cx.fillRect((i * 71) % W, (i * 37) % H, 1, 1);
        const luna = (x, yy, r) => {
            cx.fillStyle = S.c2; cx.beginPath(); cx.arc(x, yy, r, 0, 7); cx.fill();
            cx.fillStyle = NERO; cx.beginPath(); cx.arc(x + r * .45, yy - r * .25, r * .85, 0, 7); cx.fill();
        };
        for (let x = 14; x < W; x += 36) luna(x, Z.y(32) + Z.hr / 2, 8);
        luna(W * .06, Z.y(13), 13); luna(W * .94, Z.y(11), 12);
        Z.titolo('FEAR THE DARK', S.c2, { fondo: NERO, x0: 34, x1: W - 34 });
    },
    sommo(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        tappeto(Z, W, FIG.corona, 3, 34, [BIANCO, S.c2]);
        Z.titolo('BOW TO THE KING', BIANCO, { fondo: S.c1 });
    },
};
const CARTELLI = [
    /* --- il tifo --- */
    { id: 'nome', nome: 'Name', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        Z.file(0, 0, S.c3); Z.file(23, 23, S.c3);
        Z.titolo(S.nome, chiaro(S));
        Z.scritta(`GO ${S.corto}`, 29, chiaro(S));
    } },
    { id: 'scacchi', nome: 'Checkered', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => par(x / 21) ^ par((r + .5) / 7) ? S.c1 : S.c2);
        Z.titolo('DEFENSE', staccato(S.c3, S.c1, S.c2, BIANCO), { fondo: S.c3 });
    } },
    { id: 'motivo', nome: 'Team motif', disegna(cx, W, H, S, Z) {
        (MOTIVI[S.key] || MOTIVI.sommo)(cx, W, H, S, Z);
    } },
    { id: 'strisce', nome: 'Stripes', disegna(cx, W, H, S, Z) {
        strisce(cx, W, H, [S.c1, S.c2, S.c3]);
        Z.titolo(S.nome, chiaro(S), { fondo: S.c1 });
    } },
    { id: 'dfence', nome: 'D-fence', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        Z.file(0, 23, S.c2);
        const col = chiaro(S), picchetto = ['010', '111', '111', '111', '111', '111', '111'];
        // la D e il recinto: picchetti larghi tre pixel con uno di spazio, due traverse
        const recinto = (r0, pr, pD, p, nP, col) => {
            const wD = 5 * pD, wF = nP * 4 * p - p;
            let x = Math.round((W - (wD + 3 * p + wF)) / 2);
            Z.figura(glifo('D'), x, r0, pD, col, pr);
            x += wD + 3 * p;
            for (let i = 0; i < nP; i++) Z.figura(picchetto, x + i * 4 * p, r0, p, col, pr);
            cx.fillStyle = col;
            [1, 4].forEach(k => { const rb = r0 + k * pr, rt = rb + pr - 1; cx.fillRect(x, Z.y(rt), wF, Z.y(rb - 1) - Z.y(rt)); });
        };
        recinto(1, 3, 8, 4, 10, staccato(S.c2, S.c1, S.c3, BIANCO));
        recinto(29, 1, 4, 2, 10, col);
    } },
    { id: 'raggi', nome: 'Sunburst', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        const ox = W / 2, oy = Z.y(12), R = W;
        cx.fillStyle = S.c2;
        for (let i = 0; i < 28; i += 2) {
            const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2;
            cx.beginPath(); cx.moveTo(ox, oy); cx.lineTo(ox + Math.cos(a0) * R, oy + Math.sin(a0) * R); cx.lineTo(ox + Math.cos(a1) * R, oy + Math.sin(a1) * R); cx.fill();
        }
        Z.titolo(`${S.corto} NATION`, chiaro(S), { fondo: S.c1 });
    } },
    { id: 'letsgo', nome: 'Let\'s go', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        Z.file(0, 23, S.c2);
        Z.titolo(`LET'S GO ${S.corto}`, staccato(S.c2, S.c1, S.c3, BIANCO));
        Z.scritta('LET\'S GO', 29, chiaro(S));
    } },
    { id: 'stelle', nome: 'Stars', figura: 'stella', disegna(cx, W, H, S, Z) {
        const fondo = scuroDi(S);
        rett(cx, fondo, 0, 0, W, H);
        tappeto(Z, W, FIG.stella, 2, 28, [BIANCO, BIANCO, staccato(fondo, S.c1, S.c2)]);
        Z.titolo(`${S.corto} ALL-STARS`, BIANCO, { fondo });
    } },
    { id: 'punteggio', nome: 'Scoreboard', quando: (S) => S.avanti, disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        Z.file(0, 0, S.c1); Z.file(23, 23, S.c1);
        const col = staccato(NERO, S.c1, S.c2, BIANCO);
        Z.titolo(`${S.punti?.[0] ?? '0'}-${S.punti?.[1] ?? '0'}`, col);
        Z.scritta('SCOREBOARD', 29, col);
    } },
    { id: 'onda', nome: 'Wave', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => r < 20 + Math.sin(x / W * Math.PI * 6) * 13 ? S.c3 : S.c1);
        Z.titolo(`#1 ${S.corto}`, staccato(S.c2, S.c1, S.c3, BIANCO), { fondo: S.c2 });
    } },
    { id: 'numero1', nome: 'Foam finger', figura: 'manone', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        Z.file(0, 23, S.c2);
        const col = staccato(S.c2, S.c1, S.c3, BIANCO);
        Z.titolo('WE\'RE #1', col, { x0: 46, x1: W - 46 });
        Z.figura(FIG.manone, 5, 1, 5, col, 3); Z.figura(FIG.manone, W - 40, 1, 5, col, 3);
        for (let x = 8; x < W - 21; x += 34) Z.figura(FIG.manone, x, 29, 3, chiaro(S));
    } },
    { id: 'bandiera', nome: 'Flag', disegna(cx, W, H, S, Z) {
        Z.file(0, 23, S.c2); Z.file(24, 27, BIANCO); Z.file(28, 41, S.c1);
        Z.titolo(['HOME OF THE', S.corto], staccato(S.c2, S.c1, S.c3, BIANCO));
        for (let x = 8; x < W - 21; x += 28) Z.figura(FIG.stella, x, 29, 3, staccato(S.c1, BIANCO, NERO, S.c2));
    } },
    { id: 'frecce', nome: 'Chevrons', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => par((r * AR - Math.abs((x % 48) - 24)) / 12) ? S.c1 : S.c2);
        Z.titolo(['MOVE THE', 'CHAINS'], staccato(S.c3, S.c1, S.c2, BIANCO), { fondo: S.c3 });
    } },
    { id: 'fiamme', nome: 'Flames', disegna(cx, W, H, S, Z) {
        const fondo = scuroDi(S), alt = staccato(S.c1, S.c2, S.c3, BIANCO);
        campo(cx, W, H, (x, r) => {
            const h = 25 + 7 * Math.sin(x * .09) + 5 * Math.sin(x * .23 + 1) + 3 * Math.sin(x * .61 + 2);
            return r < h * .55 ? S.c1 : r < h * .8 ? alt : r < h ? S.c1 : fondo;
        });
        Z.titolo('ON FIRE', alt === BIANCO ? fondo : BIANCO, { fondo: S.c1 });
    } },
    { id: 'logo', nome: 'Logo', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        Z.file(0, 23, S.c3);
        const l = Math.round(21 * Z.hr);
        logoIn(cx, S, 6, Z.y(21), l); logoIn(cx, S, W - 6 - l, Z.y(21), l);
        Z.titolo(S.corto, staccato(S.c3, S.c1, S.c2, BIANCO), { x0: l + 10, x1: W - l - 10 });
        const l2 = 7 * Z.hr;
        for (let x = 6; x < W - l2; x += l2 * 1.8) logoIn(cx, S, x, Z.y(35), l2);
    } },
    { id: 'bersaglio', nome: 'Target', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => par(Math.hypot(x - W / 2, (r - 12) * AR) / 16) ? S.c1 : BIANCO);
        Z.titolo(S.nome, chiaro(S), { fondo: S.c1 });
    } },
    { id: 'fulmine', nome: 'Bolt', disegna(cx, W, H, S, Z) {
        rett(cx, S.c1, 0, 0, W, H);
        const pt = [[0, .7], [.43, .36], [.41, .53], [1, .16], [.57, .66], [.59, .49]];
        cx.beginPath(); pt.forEach(([x, yy], i) => cx[i ? 'lineTo' : 'moveTo'](x * W, yy * H)); cx.closePath();
        cx.fillStyle = S.c2; cx.fill();
        cx.strokeStyle = BIANCO; cx.lineWidth = 4; cx.stroke();
        Z.titolo('ELECTRIC', chiaro(S), { fondo: S.c1 });
    } },
    { id: 'trofeo', nome: 'Trophy', figura: 'trofeo', disegna(cx, W, H, S, Z) {
        const fondo = scuroDi(S), col = staccato(fondo, S.c1, S.c2, BIANCO);
        rett(cx, fondo, 0, 0, W, H);
        Z.file(0, 0, S.c1); Z.file(23, 23, S.c1);
        Z.titolo('SUPER BOWL BOUND', BIANCO);
        for (let x = 8; x < W - 21; x += 30) Z.figura(FIG.trofeo, x, 29, 3, col);
    } },
    { id: 'cuore', nome: 'Hearts', figura: 'cuore', disegna(cx, W, H, S, Z) {
        rett(cx, BIANCO, 0, 0, W, H);
        tappeto(Z, W, FIG.cuore, 3, 32, [S.c1]);
        Z.titolo(`WE * ${S.corto}`, S.c1, { fondo: BIANCO });
    } },
    { id: 'rombi', nome: 'Argyle', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => {
            const u = x / 22 + r / 7, v = x / 22 - r / 7;
            if (u - Math.floor(u) < .07 || v - Math.floor(v) < .07) return BIANCO;
            return par(u) ^ par(v) ? S.c1 : S.c2;
        });
        Z.titolo(S.nome, chiaro(S), { fondo: S.c1 });
    } },
    { id: 'casa', nome: 'Our house', disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => x / W + r / RIGHE_CRT * .5 < .75 ? S.c1 : S.c2);
        Z.titolo('OUR HOUSE', BIANCO, { fondo: NERO });
        Z.scritta(S.corto, 29, BIANCO, { fondo: NERO });
    } },

    /* --- la protesta: la squadra di casa perde, e i tifosi se la
       prendono con l'allenatore --- */
    { id: 'licenzia', nome: 'Fire the coach', tipo: 'protesta', pal: PROTESTA, disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        campo(cx, W, H, (x, r) => r < 23 && r < 7 + 5 * Math.sin(x * .13) + 3 * Math.sin(x * .41) ? ROSSO : NERO);
        Z.file(28, 28, ROSSO);
        Z.titolo(['FIRE THE', 'COACH'], BIANCO, { fondo: NERO });
        Z.scritta('FIRE THE COACH', 29, ROSSO);
    } },
    { id: 'boo', nome: 'Boo', tipo: 'protesta', pal: PROTESTA, mono: () => BIANCO, figura: 'giu', disegna(cx, W, H, S, Z) {
        rett(cx, BIANCO, 0, 0, W, H);
        Z.titolo('BOOOO', NERO, { x0: 44, x1: W - 44 });
        Z.figura(FIG.giu, 4, 1, 5, ROSSO, 3); Z.figura(FIG.giu, W - 39, 1, 5, ROSSO, 3);
        for (let x = 6; x < W - 28; x += 40) Z.figura(FIG.giu, x, 29, 4, ROSSO);
    } },
    { id: 'chi', nome: 'Who drafted this?', tipo: 'protesta', pal: PROTESTA, mono: () => BIANCO, figura: glifo('?'), disegna(cx, W, H, S, Z) {
        rett(cx, BIANCO, 0, 0, W, H);
        tappeto(Z, W, glifo('?'), 3, 30, [ROSSO, NERO]);
        Z.titolo(['WHO', 'DRAFTED THIS?'], NERO, { fondo: BIANCO });
    } },
    { id: 'sacchetti', nome: 'Paper bags', tipo: 'protesta', pal: PROTESTA, mono: () => BIANCO, figura: 'sacchetto', disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        tappeto(Z, W, FIG.sacchetto, 2, 18, [BIANCO]);
        Z.titolo('NO COMMENT', BIANCO, { fondo: NERO });
    } },
    { id: 'vendi', nome: 'Sell the team', tipo: 'protesta', pal: PROTESTA, figura: glifo('$'), disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        tappeto(Z, W, glifo('$'), 2, 24, [BIANCO, ROSSO]);
        Z.titolo(['SELL THE', 'TEAM'], ROSSO, { fondo: BIANCO });
    } },
    { id: 'sveglia', nome: 'Wake up', tipo: 'protesta', pal: PROTESTA, disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => par((r * AR + Math.abs((x % 30) - 15)) / 10) ? ROSSO : NERO);
        Z.titolo(['WAKE UP', 'COACH'], BIANCO, { fondo: NERO });
        Z.scritta('ZZZ', 29, BIANCO, { fondo: NERO });
    } },
    { id: 'fuori', nome: 'Coach out', tipo: 'protesta', pal: PROTESTA, figura: 'freccia', disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        const s = Z.titolo('COACH OUT', BIANCO, { x1: W - 52 });
        Z.figura(FIG.freccia, Math.min(W - 46, s.a + 10), 1, 6, ROSSO, 3);
        for (let x = 8; x < W - 21; x += 32) Z.figura(FIG.freccia, x, 29, 3, ROSSO);
    } },
    { id: 'waiver', nome: 'Check the waivers', tipo: 'protesta', pal: PROTESTA, mono: () => BIANCO, disegna(cx, W, H, S, Z) {
        // un foglio a righe, col margine rosso
        campo(cx, W, H, (x, r) => x > 18 && x < 21 ? ROSSO : Math.round(r) % 3 === 0 ? NERO : BIANCO);
        Z.titolo(['CHECK THE', 'WAIVERS'], NERO, { fondo: BIANCO, x0: 24 });
        Z.scritta('ANYONE?', 29, ROSSO, { fondo: BIANCO, x0: 24 });
    } },
    { id: 'lavoro', nome: 'Do your job', tipo: 'protesta', pal: PROTESTA, disegna(cx, W, H, S, Z) {
        strisce(cx, W, H, [NERO, ROSSO], H * .22);
        Z.titolo(['DO YOUR', 'JOB'], BIANCO, { fondo: NERO });
        Z.scritta('DO YOUR JOB', 29, BIANCO, { fondo: NERO });
    } },
    { id: 'rimborso', nome: 'Refund', tipo: 'protesta', pal: PROTESTA, figura: 'biglietto', disegna(cx, W, H, S, Z) {
        rett(cx, ROSSO, 0, 0, W, H);
        tappeto(Z, W, FIG.biglietto, 2, 30, [BIANCO]);
        Z.titolo(['WE WANT A', 'REFUND'], BIANCO, { fondo: ROSSO });
    } },
    { id: 'panchina', nome: 'Bench the coach', tipo: 'protesta', pal: PROTESTA, disegna(cx, W, H, S, Z) {
        rett(cx, NERO, 0, 0, W, H);
        Z.file(0, 0, S.c1); Z.file(23, 23, S.c1);
        Z.titolo(['BENCH THE', 'COACH'], BIANCO);
        Z.scritta('BENCH HIM', 29, ROSSO);
    } },
    { id: 'tank', nome: 'Tank', tipo: 'protesta', pal: PROTESTA, disegna(cx, W, H, S, Z) {
        campo(cx, W, H, (x, r) => par(x / 12) ^ par((r + .5) / 4) ? NERO : ROSSO);
        Z.titolo(['TANK FOR', 'PICK #1'], BIANCO, { fondo: NERO });
        Z.scritta('#1 PICK', 29, BIANCO, { fondo: NERO });
    } },
];
const tipoDi = (d) => d.tipo || 'tifo';
/* Le parole dei lati dietro le porte, disegno per disegno: [anello alto,
   anello basso]. Si leggono dal CAMPO, come una scritta vera in curva:
   corrono lungo la tribuna, col piede verso il campo e la testa verso le
   file alte. Quella in basso e' la principale (alta fino a 21 file),
   quella in alto la introduce; '' in alto = la figura del disegno in
   fila. '*' e' il cuore. */
const PAROLE_LATI = {
    scacchi: ['GO', 'DEFENSE'], dfence: ['GO', 'DEFENSE'], letsgo: (S) => ['LET\'S GO', S.corto], stelle: ['ALL', 'STARS'],
    punteggio: ['WE', 'LEAD'], onda: ['WE ARE', '#1'], numero1: ['WE\'RE', '#1'], bandiera: (S) => ['HOME OF THE', S.corto],
    frecce: ['MOVE THE', 'CHAINS'], fiamme: ['ON', 'FIRE'], fulmine: ['', 'ZAP!'],
    trofeo: ['', 'WIN IT'], cuore: (S) => ['WE *', S.corto], casa: ['OUR', 'HOUSE'],
    motivo: (S) => ({ capi: ['RULE THE', 'GALAXY'], lasers: ['LIGHT', '\'EM UP'], oscurus: ['FEAR THE', 'DARK'], sommo: ['BOW TO THE', 'KING'] })[S.key] || ['GO', S.corto],
    licenzia: ['FIRE THE', 'COACH'], boo: ['', 'BOOOO'], chi: ['WHO', 'DRAFTED?'], sacchetti: ['NO', 'COMMENT'],
    vendi: ['SELL THE', 'TEAM'], sveglia: ['WAKE UP', 'COACH'], fuori: ['COACH', 'OUT'], waiver: ['CHECK THE', 'WAIVERS'],
    lavoro: ['DO YOUR', 'JOB'], rimborso: ['WE WANT A', 'REFUND'], panchina: ['BENCH', 'HIM'], tank: ['TANK FOR', '#1 PICK'],
};
CARTELLI.forEach(d => { if (PAROLE_LATI[d.id]) d.lato = PAROLE_LATI[d.id]; });
/* --- Le rivalita'. Ogni tanto, se l'avversario di oggi e' quello che la
   squadra di casa ha battuto di PIU' (ruolo 'preda'), la curva lo
   sfotte; se e' quello che ha battuto di MENO ('bestia', la bestia
   nera), lo sfida. Lo storico e' di tutte le stagioni fino alla
   giornata guardata (rivalita() nella scena). S.avv = l'avversario
   (stessa forma di S), S.riv = { w, l, t } della squadra di casa contro
   di lui. contro = il disegno e' solo per quell'avversario: ogni
   squadra ha il suo sfotto' e la sua sfida, sul suo marchio (le
   batterie dei Lasers, il buio di Oscurus, la corona di Sommo, lo
   spazio dei Capi). --- */
const RIV = (S) => S.riv || { w: 0, l: 0, t: 0 };
const recordRiv = (S) => { const r = RIV(S); return `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}`; };
const AVV = (S) => S.avv || { corto: 'THEM', nome: 'THEM', c1: ROSSO, c2: NERO, c3: BIANCO };
const PAL_RIV = (S) => [S.c1, S.c2, S.c3, BIANCO, NERO, AVV(S).c1, ROSSO];
Object.assign(FIG, {
    batteria: ['11111111110', '10000000010', '10000000011', '10000000011', '10000000011', '10000000010', '11111111110'],
    carica: ['00000000000', '01000000000', '01000000000', '01000000000', '01000000000', '01000000000', '00000000000'],
    luna: ['0011100', '0110000', '1100000', '1100000', '1100000', '0110000', '0011100'],
    pianeta: ['0000111000', '0001111100', '0011111110', '1111111111', '0011111110', '0001111100', '0000111000'],
    sole: ['1001001', '0101010', '0011100', '1111111', '0011100', '0101010', '1001001'],
    coronaGiu: [...FIG.corona].reverse(),
});
// una fila di figure nell'anello alto, alternate e centrate
function filaFigure(Z, W, figs, colori, { r0 = 29, p = 3, gap = 14 } = {}) {
    const larghe = figs.map(f => f[0].length * p);
    const passo = Math.max(...larghe) + gap, n = Math.floor((W - 8 + gap) / passo);
    let x = Math.round((W - (n * passo - gap)) / 2);
    for (let i = 0; i < n; i++, x += passo) {
        const k = i % figs.length;
        Z.figura(figs[k], x + Math.round((passo - gap - larghe[k]) / 2), r0, p, colori[i % colori.length]);
    }
}
// la batteria scarica: il contorno e una tacca rossa
function batterie(Z, W, col, carica = true) {
    filaFigure(Z, W, [FIG.batteria], [col], { p: 3, gap: 16 });
    if (carica) filaFigure(Z, W, [FIG.carica], [ROSSO], { p: 3, gap: 16 });
}
const cielo = (cx, W, H, fondo) => {
    rett(cx, fondo, 0, 0, W, H);
    cx.fillStyle = BIANCO;
    for (let i = 0; i < 120; i++) cx.fillRect((i * 97) % W, (i * 53) % H, 1, 1);
};
CARTELLI.push(
    /* lo sfotto': contro chi si batte sempre */
    { id: 'papa', nome: 'Who\'s your daddy', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: ['WHO\'S YOUR', 'DADDY'],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            Z.file(0, 23, NERO);
            Z.titolo(['WHO\'S YOUR', 'DADDY?'], BIANCO);
            Z.scritta(`${S.corto} ${recordRiv(S)} ${AVV(S).corto}`, 29, chiaro(S));
        } },
    { id: 'possesso', nome: 'We own you', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: (S) => ['WE OWN', AVV(S).corto],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            Z.file(0, 23, S.c2);
            Z.titolo(['WE OWN', AVV(S).corto], staccato(S.c2, S.c1, S.c3, BIANCO));
            // le tacche delle vittorie, a gruppi di cinque: la quinta in rosso
            Z.file(28, 41, NERO);
            const w = Math.min(RIV(S).w, 40), gruppi = Math.ceil(w / 5), p = 3;
            let x = Math.round((W - (gruppi * (5 * 2 * p) + (gruppi - 1) * 3 * p)) / 2);
            for (let i = 0; i < w; i++) {
                const k = i % 5;
                if (k === 0 && i) x += 3 * p;
                Z.figura(['1', '1', '1', '1', '1', '1', '1'], x, 29, p, k === 4 ? ROSSO : BIANCO);
                x += 2 * p;
            }
        } },
    { id: 'sfotto-lasers', contro: 'lasers', nome: 'Low battery', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: ['JUST', 'POINTERS'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            Z.file(0, 0, AVV(S).c1); Z.file(23, 23, AVV(S).c1);
            Z.titolo(['LASERS', 'LOW BATTERY'], BIANCO);
            batterie(Z, W, BIANCO);
        } },
    { id: 'sfotto-oscurus', contro: 'oscurus', nome: 'Night night', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: ['NIGHT', 'NIGHT'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, NERO);
            Z.titolo(['NIGHT NIGHT', 'OSCURUS'], BIANCO, { fondo: NERO });
            filaFigure(Z, W, [FIG.luna, glifo('Z'), glifo('Z')], [AVV(S).c1, BIANCO, BIANCO]);
        } },
    { id: 'sfotto-sommo', contro: 'sommo', nome: 'So-so', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: ['KING OF', 'NOTHING'],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            Z.file(0, 23, BIANCO);
            Z.titolo(['SOMMO?', 'SO-SO'], AVV(S).c1);
            filaFigure(Z, W, [FIG.coronaGiu], [BIANCO, NERO]);
        } },
    { id: 'sfotto-capi', contro: 'capi', nome: 'Lost in space', tipo: 'rivale', ruolo: 'preda', pal: PAL_RIV,
        lato: ['LOST IN', 'SPACE'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, NERO);
            Z.titolo(['LOST IN', 'SPACE'], BIANCO, { fondo: NERO });
            Z.scritta('HOUSTON WE HAVE A PROBLEM', 29, AVV(S).c1, { fondo: NERO });
        } },
    /* la sfida: contro la bestia nera */
    { id: 'rivincita', nome: 'Not this time', tipo: 'rivale', ruolo: 'bestia', pal: PAL_RIV,
        lato: ['PAY', 'BACK'],
        disegna(cx, W, H, S, Z) {
            strisce(cx, W, H, [S.c1, NERO], H * .3);
            Z.titolo(['NOT', 'THIS TIME'], BIANCO, { fondo: NERO });
            Z.scritta('PAYBACK TIME', 29, BIANCO, { fondo: NERO });
        } },
    { id: 'sfida-lasers', contro: 'lasers', nome: 'Unplug the Lasers', tipo: 'rivale', ruolo: 'bestia', pal: PAL_RIV,
        lato: ['CUT THE', 'POWER'],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            Z.file(0, 23, NERO);
            Z.titolo(['UNPLUG', 'THE LASERS'], BIANCO);
            Z.file(28, 41, NERO);
            batterie(Z, W, AVV(S).c1, false);
        } },
    { id: 'sfida-oscurus', contro: 'oscurus', nome: 'Lights on', tipo: 'rivale', ruolo: 'bestia', pal: PAL_RIV,
        lato: ['LIGHTS', 'ON'],
        disegna(cx, W, H, S, Z) {
            rett(cx, BIANCO, 0, 0, W, H);
            Z.titolo(['TURN ON', 'THE LIGHTS'], NERO);
            filaFigure(Z, W, [FIG.sole], [S.c1]);
        } },
    { id: 'sfida-sommo', contro: 'sommo', nome: 'Dethrone the king', tipo: 'rivale', ruolo: 'bestia', pal: PAL_RIV,
        lato: ['NO MORE', 'KINGS'],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            Z.file(0, 23, NERO);
            Z.titolo(['DETHRONE', 'THE KING'], BIANCO);
            filaFigure(Z, W, [FIG.corona, FIG.giu], [AVV(S).c1, BIANCO]);
        } },
    { id: 'sfida-capi', contro: 'capi', nome: 'Back to Earth', tipo: 'rivale', ruolo: 'bestia', pal: PAL_RIV,
        lato: ['CRASH', 'LAND'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, NERO);
            Z.titolo(['BACK TO', 'EARTH'], BIANCO, { fondo: NERO });
            filaFigure(Z, W, [FIG.pianeta, FIG.giu], [AVV(S).c1, BIANCO]);
        } },
);
/* --- Le coreografie DISEGNATE. Figure vere al posto delle lettere a
   pixel: razzi, mirini, eclissi, pezzi degli scacchi, pagliacci. Il
   disegno si fa sul canvas del righello (un posto = un pixel, una
   fila = Z.hr pixel, quasi tre) e ogni cartoncino ne legge il centro
   della sua fila: una linea orizzontale piu' sottile di una fila
   sparisce, per questo i tratti orizzontali sono spessi. Il pezzo
   forte sta nell'anello BASSO (file 0-23, sempre a schermo):
   dell'anello alto la camera vede di solito solo le file 28-35.
   squadra = il disegno e' solo per quella squadra di casa. Le prese
   in giro dell'allenatore avversario girano col tifo, contro
   chiunque; quelle del proprio allenatore sono protesta. --- */
const bandaBassa = (Z, H) => ({ y0: Z.y(23), y1: H, h: H - Z.y(23), m: (Z.y(23) + H) / 2 });
const ALTO = { r0: 28, r1: 35 };       // la riga dell'anello alto che si vede
function kTondo(cx, x, y, r, col) { cx.fillStyle = col; cx.beginPath(); cx.arc(x, y, Math.max(.5, r), 0, Math.PI * 2); cx.fill(); }
function kPoli(cx, pts, col) { cx.fillStyle = col; cx.beginPath(); pts.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y)); cx.closePath(); cx.fill(); }
function kLinea(cx, pts, col, lw) { cx.strokeStyle = col; cx.lineWidth = lw; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); pts.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y)); cx.stroke(); }
function kAnello(cx, x, y, r, col, lw) { cx.strokeStyle = col; cx.lineWidth = lw; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.stroke(); }
// due parole ai due lati di un disegno centrale, della STESSA misura
// (decide la piu' lunga): "LIGHTS" | eclissi | "OUT"
function aiLati(Z, sx, dx, col, xa, xb, W) {
    const lungo = Z.larghezza(sx) >= Z.larghezza(dx);
    const t = lungo ? Z.titolo([sx], col, { x0: 6, x1: xa }) : Z.titolo([dx], col, { x0: xb, x1: W - 6 });
    const q = t.pezzi?.[0];
    if (!q) return;
    if (lungo) Z.scritta(dx, q.rb, col, { x0: xb, x1: W - 6, p: q.p, pr: q.pr });
    else Z.scritta(sx, q.rb, col, { x0: 6, x1: xa, p: q.p, pr: q.pr });
}
// il re degli scacchi: base al centro (0, 0), alto h, verso l'alto
function pezzoRe(cx, h, col) {
    const u = h / 10;
    cx.fillStyle = col;
    cx.fillRect(-2.3 * u, -1.1 * u, 4.6 * u, 1.1 * u);
    cx.fillRect(-1.9 * u, -1.9 * u, 3.8 * u, .9 * u);
    kPoli(cx, [[-1.5 * u, -1.8 * u], [-.8 * u, -6.1 * u], [.8 * u, -6.1 * u], [1.5 * u, -1.8 * u]], col);
    cx.fillRect(-1.4 * u, -6.9 * u, 2.8 * u, .9 * u);
    kPoli(cx, [[-1 * u, -6.8 * u], [-1.6 * u, -8.3 * u], [1.6 * u, -8.3 * u], [1 * u, -6.8 * u]], col);
    cx.fillRect(-.3 * u, -10 * u, .6 * u, 1.8 * u);
    cx.fillRect(-.9 * u, -9.5 * u, 1.8 * u, .6 * u);
}
// l'omino dell'uscita di sicurezza che corre verso destra (testa in x, y)
function corridore(cx, x, y, s, col) {
    kTondo(cx, x, y, 2.6 * s, col);
    const sp = [x - 1.5 * s, y + 3.6 * s], an = [x - 4.8 * s, y + 12 * s];
    kLinea(cx, [sp, an], col, 3.4 * s);
    kLinea(cx, [[sp[0] - .5 * s, sp[1] + 1.2 * s], [x + 3.2 * s, y + 6.4 * s], [x + 6.4 * s, y + 4.2 * s]], col, 2.4 * s);
    kLinea(cx, [[sp[0] - .5 * s, sp[1] + 1.2 * s], [x - 6.4 * s, y + 7 * s], [x - 9.2 * s, y + 5 * s]], col, 2.4 * s);
    kLinea(cx, [an, [x + 1.6 * s, y + 15.5 * s], [x + 3.2 * s, y + 21 * s]], col, 2.6 * s);
    kLinea(cx, [an, [x - 9 * s, y + 16.5 * s], [x - 15 * s, y + 17 * s]], col, 2.6 * s);
}
const annoDi = (S) => S.anno ? String(S.anno) : '';
const PAL_AVV = (S) => [S.c1, S.c2, S.c3, BIANCO, NERO, ROSSO];
const DISEGNATE = [
    /* --- Capi dei Pianeti: lo spazio --- */
    { id: 'capi-razzo', squadra: 'capi', nome: 'Next stop', lato: ['NEXT STOP', 'SB'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, S.c2);
            const B = bandaBassa(Z, H), rx = W * .34, ry = B.m - 4;
            // la scia: sale dal fondo a sinistra fino al razzo
            const scia = [[-6, B.y1 + 4], [W * .07, B.y1 - 8], [W * .15, B.m + 6], [rx - 52, ry + 2]];
            kLinea(cx, scia, S.c1, 24);
            kLinea(cx, scia, BIANCO, 9);
            // la fiamma, il corpo, le alette, il muso, l'oblo'
            kPoli(cx, [[rx - 44, ry - 10], [rx - 66, ry], [rx - 44, ry + 10]], S.c1);
            kPoli(cx, [[rx - 44, ry - 5], [rx - 56, ry], [rx - 44, ry + 5]], BIANCO);
            kPoli(cx, [[rx - 42, ry - 12], [rx - 30, ry - 12], [rx - 48, ry - 28]], S.c1);
            kPoli(cx, [[rx - 42, ry + 12], [rx - 30, ry + 12], [rx - 48, ry + 28]], S.c1);
            cx.fillStyle = BIANCO; cx.beginPath(); cx.roundRect(rx - 46, ry - 13, 40, 26, 6); cx.fill();
            kPoli(cx, [[rx - 8, ry - 13], [rx + 16, ry], [rx - 8, ry + 13]], S.c1);
            kTondo(cx, rx - 22, ry, 8, S.c1);
            kTondo(cx, rx - 22, ry, 5, S.c2);
            // pianeti lontani
            kTondo(cx, W * .93, B.y0 + 12, 7, S.c1);
            kTondo(cx, W * .05, Z.y(31), 5, BIANCO);
            Z.titolo('SUPER BOWL', BIANCO, { x0: W * .44, x1: W - 6 });
            Z.titolo('NEXT STOP', S.c1, { ...ALTO, x0: W * .3, x1: W * .7, fondo: S.c2 });
        } },
    { id: 'capi-pianeta', squadra: 'capi', nome: 'Our planet', lato: ['OUR', 'PLANET'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, S.c2);
            const B = bandaBassa(Z, H), px = W * .17, py = B.m + 2, R = B.h * .4;
            // l'anello: prima la meta' dietro, poi il pianeta, poi quella davanti
            const anello = (da, a) => { cx.strokeStyle = BIANCO; cx.lineWidth = 5; cx.beginPath(); cx.ellipse(px, py, R * 2, R * .42, -.18, da, a); cx.stroke(); };
            anello(Math.PI, Math.PI * 2);
            cx.save(); cx.beginPath(); cx.arc(px, py, R, 0, Math.PI * 2); cx.clip();
            rett(cx, S.c1, px - R, py - R, 2 * R, 2 * R);
            // le fasce del pianeta
            [[-.5, 5], [-.05, 4], [.42, 6]].forEach(([k, s]) => { cx.fillStyle = S.c2; cx.fillRect(px - R, py + k * R - s / 2, 2 * R, s); });
            cx.restore();
            anello(0, Math.PI);
            // due lune
            kTondo(cx, px + R * 2.35, B.y0 + 9, 5, BIANCO);
            kTondo(cx, W * .05, B.y1 - 9, 3.5, BIANCO);
            Z.titolo('OUR PLANET', BIANCO, { x0: W * .44, x1: W - 6 });
            Z.titolo('WELCOME TO', S.c1, { ...ALTO, x0: W * .46, x1: W - 30, fondo: S.c2 });
        } },

    /* --- Lasers: il mirino e la carica. E la curva che se la prende col
       SUO allenatore, che non mette la formazione (chiesta
       dall'utente): l'avviso di persona scomparsa --- */
    { id: 'lasers-formazione', squadra: 'lasers', nome: 'Missing: the lineup', pal: PROTESTA,
        lato: ['NO', 'LINEUP'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H), x0 = 8, x1 = W * .27, mx = (x0 + x1) / 2;
            // il foglio: MISSING in testa, la sagoma col punto di domanda
            cx.fillStyle = BIANCO; cx.fillRect(x0, B.y0 + 1, x1 - x0, B.h - 2);
            Z.scritta('MISSING', 16, ROSSO, { x0, x1, p: 1 });
            kTondo(cx, mx, Z.y(10), 11, NERO);
            cx.fillStyle = NERO; cx.beginPath(); cx.ellipse(mx, B.y1 - 2, 28, 17, 0, Math.PI, Math.PI * 2); cx.fill();
            Z.scritta('?', 7, BIANCO, { x0: mx - 6, x1: mx + 6, p: 2 });
            // i nove posti della formazione, vuoti
            // (lati orizzontali alti una fila, o fra una fila e l'altra spariscono)
            for (let i = 0; i < 9; i++) {
                const x = W * .31 + i * 21, t = Z.y(35), b = Z.y(27);
                cx.fillStyle = S.c1;
                cx.fillRect(x, t, 15, Z.hr); cx.fillRect(x, b - Z.hr, 15, Z.hr);
                cx.fillRect(x, t, 2, b - t); cx.fillRect(x + 13, t, 2, b - t);
            }
            Z.titolo('EMPTY', S.c1, { ...ALTO, x0: 6, x1: W * .29, fondo: NERO });
            Z.titolo(['NO LINEUP', 'FIRE HIM'], BIANCO, { x0: W * .31, x1: W - 6 });
        } },
    { id: 'lasers-mirino', squadra: 'lasers', nome: 'Target locked', pal: (S) => [NERO, S.c1, BIANCO, ROSSO],
        lato: ['TARGET', 'LOCKED'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H), mx = W * .16, my = B.m, R = B.h * .45;
            logoIn(cx, AVV(S), mx - R * .58, my - R * .58, R * 1.16);
            kAnello(cx, mx, my, R, S.c1, 4);
            kAnello(cx, mx, my, R * .7, S.c1, 2.5);
            cx.fillStyle = S.c1;
            cx.fillRect(mx - R * 1.45, my - 2, R * 1.05, 4); cx.fillRect(mx + R * .4, my - 2, R * 1.05, 4);
            cx.fillRect(mx - 1.5, my - R * 1.35, 3, R * .9); cx.fillRect(mx - 1.5, my + R * .45, 3, R * .9);
            kTondo(cx, mx, my, 3.4, ROSSO);
            // il raggio che parte dal bordo e arriva sul bersaglio
            kLinea(cx, [[W + 4, Z.y(30)], [mx + R * .2, my]], ROSSO, 2);
            Z.titolo(AVV(S).corto, BIANCO, { x0: W * .36, x1: W - 6 });
            Z.titolo('TARGET LOCKED', S.c1, { ...ALTO, x0: W * .3, x1: W - 30, fondo: NERO });
        } },
    { id: 'lasers-carica', squadra: 'lasers', nome: 'Full power', lato: ['FULL', 'POWER'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            // l'anello alto attraversato dai raggi
            for (let i = -4; i < 16; i++) kLinea(cx, [[i * 22, Z.y(27)], [i * 22 + 44, 0]], i % 2 ? S.c1 : BIANCO, 2.5);
            const B = bandaBassa(Z, H);
            // due batterie piene ai lati
            const pila = (x, verso) => {
                const w = 62, h = B.h * .62, y = B.m - h / 2;
                cx.strokeStyle = BIANCO; cx.lineWidth = 4; cx.strokeRect(x, y, w, h);
                cx.fillStyle = BIANCO; cx.fillRect(verso > 0 ? x + w + 2 : x - 8, B.m - h * .22, 6, h * .44);
                for (let k = 0; k < 4; k++) { cx.fillStyle = S.c1; cx.fillRect(x + 5 + k * 13.5, y + 6, 10, h - 12); }
            };
            pila(10, 1); pila(W - 72, -1);
            Z.titolo('FULL POWER', S.c1, { x0: 84, x1: W - 84 });
            Z.titolo('CHARGED UP', BIANCO, { ...ALTO, x0: W * .28, x1: W * .72, fondo: NERO });
        } },

    /* --- Oscurus: il buio --- */
    { id: 'oscurus-eclissi', squadra: 'oscurus', nome: 'Eclipse', lato: ['LIGHTS', 'OUT'],
        disegna(cx, W, H, S, Z) {
            cielo(cx, W, H, NERO);
            const B = bandaBassa(Z, H), ex = W * .16, ey = B.m, R = B.h * .3;
            // la corona: raggi di lunghezza diversa attorno al disco nero
            for (let i = 0; i < 44; i++) {
                const a = i / 44 * Math.PI * 2, l = R * (1.5 + (i % 2 ? .25 : .6) + .18 * Math.sin(i * 1.7));
                kPoli(cx, [[ex + Math.cos(a - .1) * R, ey + Math.sin(a - .1) * R], [ex + Math.cos(a) * l, ey + Math.sin(a) * l], [ex + Math.cos(a + .1) * R, ey + Math.sin(a + .1) * R]], S.c2);
            }
            kTondo(cx, ex, ey, R * 1.14, S.c2);
            kTondo(cx, ex, ey, R, NERO);
            // l'anello di diamante
            kTondo(cx, ex + R * .72, ey - R * .74, 4.2, BIANCO);
            Z.titolo('LIGHTS OUT', S.c2, { x0: W * .38, x1: W - 6 });
            Z.titolo('TOTAL ECLIPSE', BIANCO, { ...ALTO, x0: W * .4, x1: W - 30, fondo: NERO });
        } },
    { id: 'oscurus-occhi', squadra: 'oscurus', nome: 'We see you', lato: ['WE SEE', 'YOU'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            // occhi nel buio dell'anello alto, a coppie
            const occhio = (x, y, s, verso) => kPoli(cx, [[x, y], [x + 6 * s * verso, y + 1.6 * s], [x + .6 * s * verso, y + 3.4 * s]], S.c2);
            for (let i = 0; i < 13; i++) {
                const x = 12 + i * 21.5 + (i * 37 % 9), y = Z.y(34) + (i * 53 % 11);
                occhio(x, y, 1.1, 1); occhio(x + 14, y, 1.1, -1);
            }
            // il cappuccio, con gli occhi accesi
            const B = bandaBassa(Z, H), hx = W * .15, top = B.y0 - 10;
            cx.fillStyle = S.c1; cx.beginPath();
            cx.moveTo(hx - 42, B.y1); cx.quadraticCurveTo(hx - 40, top + 6, hx, top); cx.quadraticCurveTo(hx + 40, top + 6, hx + 42, B.y1); cx.fill();
            cx.fillStyle = NERO; cx.beginPath();
            cx.moveTo(hx - 24, B.y1); cx.quadraticCurveTo(hx - 24, top + 22, hx, top + 16); cx.quadraticCurveTo(hx + 24, top + 22, hx + 24, B.y1); cx.fill();
            const oy = B.m - 4;
            kPoli(cx, [[hx - 17, oy - 3], [hx - 3, oy + 2], [hx - 15, oy + 5]], S.c2);
            kPoli(cx, [[hx + 17, oy - 3], [hx + 3, oy + 2], [hx + 15, oy + 5]], S.c2);
            Z.titolo(['WE SEE YOU', AVV(S).corto], BIANCO, { x0: W * .34, x1: W - 6 });
        } },

    /* --- Sommo: il re --- */
    { id: 'sommo-scacco', squadra: 'sommo', nome: 'Checkmate', pal: (S) => [S.c1, S.c2, S.c3, BIANCO, NERO, AVV(S).c1],
        lato: ['CHECK', 'MATE'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H), bx = W * .46;
            // la scacchiera: caselle di 18 posti per 3 file
            for (let r = 0; r < 8; r++) for (let c = 0; c * 18 < bx; c++) {
                cx.fillStyle = (r + c) % 2 ? S.c1 : S.c2;
                cx.fillRect(c * 18, Z.y(r * 3 + 2), 18, Z.y(r * 3 - 1) - Z.y(r * 3 + 2));
            }
            // il nostro re in piedi, il loro steso
            cx.save(); cx.translate(W * .14, B.y1 - 2); pezzoRe(cx, B.h * 1.12, NERO); cx.restore();
            cx.save(); cx.translate(W * .25, B.y1 - 12); cx.rotate(Math.PI / 2 - .1);
            pezzoRe(cx, B.h * .95, AVV(S).c1); cx.restore();
            Z.titolo(['CHECKMATE', AVV(S).corto], BIANCO, { x0: bx + 6, x1: W - 6 });
            filaFigure(Z, W, [FIG.corona], [S.c2]);
        } },
    { id: 'sommo-trono', squadra: 'sommo', nome: 'Long live the king', lato: ['LONG LIVE', 'THE KING'],
        disegna(cx, W, H, S, Z) {
            rett(cx, S.c1, 0, 0, W, H);
            const B = bandaBassa(Z, H), kx = W / 2, yb = B.y1 - 4, k = (B.h - 8) / 66;      // la punta piu' alta resta dentro l'anello
            // i raggi dietro la corona
            for (let i = 0; i < 24; i += 2) {
                const a0 = Math.PI + i / 24 * Math.PI, a1 = Math.PI + (i + 1) / 24 * Math.PI;
                kPoli(cx, [[kx, yb - 22], [kx + Math.cos(a0) * W, yb - 22 + Math.sin(a0) * W], [kx + Math.cos(a1) * W, yb - 22 + Math.sin(a1) * W]], S.c3);
            }
            // la corona: fascia, cinque punte con le perle, le gemme
            const w = 46, q = (v) => yb - v * k;
            kPoli(cx, [[kx - w, q(14)], [kx - w, q(46)], [kx - w * .75, q(26)], [kx - w * .5, q(54)], [kx - w * .25, q(28)], [kx, q(60)],
                [kx + w * .25, q(28)], [kx + w * .5, q(54)], [kx + w * .75, q(26)], [kx + w, q(46)], [kx + w, q(14)]], S.c2);
            cx.fillStyle = S.c2; cx.fillRect(kx - w - 3, q(15), 2 * w + 6, 15 * k);
            [-1, -.5, 0, .5, 1].forEach((o, i) => kTondo(cx, kx + o * w, q([46, 54, 60, 54, 46][i]), 4.5, BIANCO));
            [-.6, 0, .6].forEach((o, i) => kTondo(cx, kx + o * w, q(7.5), 4, i === 1 ? S.c1 : NERO));
            aiLati(Z, 'LONG LIVE', 'THE KING', BIANCO, kx - w - 8, kx + w + 8, W);
            Z.titolo(`ALL HAIL ${S.corto}`, BIANCO, { ...ALTO, x0: W * .26, x1: W * .74, fondo: S.c1 });
        } },

    /* --- L'allenatore degli altri: lo sfotto' a chiunque si incontri --- */
    { id: 'coach-navigatore', nome: 'Lost coach', pal: PAL_AVV,
        lato: ['COACH', 'LOST?'],
        disegna(cx, W, H, S, Z) {
            const B = bandaBassa(Z, H), fondo = scuroDi(S);
            rett(cx, fondo, 0, 0, W, H);
            // la mappa: strade nel colore della squadra
            const strada = staccato(fondo, S.c1, S.c2, S.c3);
            cx.fillStyle = strada;
            [B.y0 + 12, B.y1 - 16].forEach(y => cx.fillRect(W * .6, y, W * .4, 5));
            [W * .66, W * .93].forEach(x => cx.fillRect(x, B.y0, 4, B.h));
            // il segnaposto, piantato nel posto sbagliato
            const px = W * .79, py = B.y0 + 22;
            kPoli(cx, [[px - 15, py + 6], [px, B.y1 - 3], [px + 15, py + 6]], ROSSO);
            kTondo(cx, px, py, 17, ROSSO);
            kTondo(cx, px, py, 6.5, BIANCO);
            Z.titolo('LOST?', BIANCO, { x0: 6, x1: W * .55 });
            Z.titolo(`${AVV(S).corto} COACH`, BIANCO, { ...ALTO, x0: W * .22, x1: W * .78, fondo });
        } },
    { id: 'coach-freccette', nome: 'Dartboard draft', pal: PAL_AVV,
        lato: ['NICE', 'DRAFT'],
        disegna(cx, W, H, S, Z) {
            const B = bandaBassa(Z, H), fondo = scuroDi(S);
            rett(cx, fondo, 0, 0, W, H);
            const dx = W * .17, dy = B.m, R = B.h * .47;
            kTondo(cx, dx, dy, R + 3, NERO);
            for (let i = 0; i < 20; i++) {
                const a0 = i / 20 * Math.PI * 2 - Math.PI / 20, a1 = a0 + Math.PI / 10;
                const spicchio = (r0, r1, col) => { cx.fillStyle = col; cx.beginPath(); cx.arc(dx, dy, r1, a0, a1); cx.arc(dx, dy, r0, a1, a0, true); cx.closePath(); cx.fill(); };
                spicchio(R * .2, R, i % 2 ? NERO : BIANCO);
                spicchio(R * .84, R, i % 2 ? ROSSO : S.c1);
                spicchio(R * .48, R * .6, i % 2 ? ROSSO : S.c1);
            }
            kTondo(cx, dx, dy, R * .2, S.c1); kTondo(cx, dx, dy, R * .1, ROSSO);
            // tre freccette, tutte fuori dal bersaglio
            const freccia = (x, y, a) => {
                const ux = Math.cos(a), uy = Math.sin(a);
                kLinea(cx, [[x, y], [x - ux * 26, y - uy * 26]], BIANCO, 3);
                kPoli(cx, [[x - ux * 20, y - uy * 20], [x - ux * 30 - uy * 7, y - uy * 30 + ux * 7], [x - ux * 30 + uy * 7, y - uy * 30 - ux * 7]], ROSSO);
            };
            freccia(W * .36, B.y0 + 10, .35); freccia(W * .02 + 30, B.y1 - 4, 1.1); freccia(W * .37, B.y1 - 12, -.25);
            Z.titolo('NICE DRAFT', BIANCO, { x0: W * .42, x1: W - 6 });
            Z.titolo(`${AVV(S).corto} COACH`, BIANCO, { ...ALTO, x0: W * .3, x1: W * .8, fondo });
        } },
    { id: 'coach-biberon', nome: 'Baby bottle', pal: PAL_AVV,
        lato: ['CRY', 'BABY'],
        disegna(cx, W, H, S, Z) {
            const B = bandaBassa(Z, H), fondo = scuroDi(S), tinta = staccato(fondo, S.c1, S.c2, S.c3);
            rett(cx, fondo, 0, 0, W, H);
            const biberon = (x) => {
                const top = B.y0 + 2, w = 15;
                // la tettarella, la ghiera, il corpo col latte e le tacche
                cx.fillStyle = tinta; cx.beginPath(); cx.ellipse(x, top + 9, 5, 8, 0, 0, Math.PI * 2); cx.fill();
                cx.fillRect(x - 8, top + 13, 16, 5);
                cx.fillStyle = tinta; cx.fillRect(x - w - 2, top + 18, 2 * w + 4, 7);
                cx.fillStyle = BIANCO; cx.beginPath(); cx.roundRect(x - w, top + 25, 2 * w, B.y1 - top - 28, 6); cx.fill();
                cx.fillStyle = tinta; cx.fillRect(x - w + 3, top + 44, 2 * w - 6, B.y1 - top - 50);
                [32, 40, 48].forEach(d => { cx.fillStyle = NERO; cx.fillRect(x + w - 9, top + d, 7, 3); });
            };
            biberon(W * .1); biberon(W * .9);
            Z.titolo('CRY BABY', BIANCO, { x0: W * .2, x1: W * .8 });
            Z.titolo(`${AVV(S).corto} COACH`, BIANCO, { ...ALTO, x0: W * .26, x1: W * .74, fondo });
        } },

    /* --- La protesta disegnata: il proprio allenatore --- */
    { id: 'trova', nome: 'Find the coach', tipo: 'protesta', pal: PROTESTA, lato: ['FIND THE', 'COACH'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            // la lente d'ingrandimento sulla sagoma con le cuffie da allenatore
            const B = bandaBassa(Z, H), x = W * .14, y = B.m - 5, R = 25;
            kLinea(cx, [[x + 18, y + 18], [x + 36, y + 36]], ROSSO, 9);
            kTondo(cx, x, y, R + 4, ROSSO);
            kTondo(cx, x, y, R, BIANCO);
            cx.save(); cx.beginPath(); cx.arc(x, y, R, 0, Math.PI * 2); cx.clip();
            kTondo(cx, x, y - 2, 9, NERO);
            cx.fillStyle = NERO; cx.beginPath(); cx.ellipse(x, y + 25, 19, 14, 0, 0, Math.PI * 2); cx.fill();
            cx.strokeStyle = ROSSO; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y - 3, 15, Math.PI, Math.PI * 2); cx.stroke();
            cx.fillStyle = ROSSO; cx.fillRect(x - 18, y - 5, 7, 10); cx.fillRect(x + 11, y - 5, 7, 10);
            kLinea(cx, [[x - 14, y + 5], [x - 5, y + 10]], ROSSO, 3);
            cx.restore();
            Z.titolo(['FIND THE', 'COACH'], BIANCO, { x0: W * .28, x1: W - 6 });
            Z.titolo('WE NEED TO FIRE HIM', NERO, { ...ALTO, x0: W * .1, x1: W * .9, fondo: BIANCO });
        } },
    { id: 'circo', nome: 'Clown show', tipo: 'protesta', pal: PROTESTA, lato: ['CLOWN', 'SHOW'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            // il tendone del circo nell'anello alto
            for (let x = 0; x < W; x += 24) { cx.fillStyle = ROSSO; cx.fillRect(x, 0, 12, Z.y(27)); cx.fillStyle = BIANCO; cx.fillRect(x + 12, 0, 12, Z.y(27)); }
            const B = bandaBassa(Z, H);
            const pagliaccio = (x) => {
                const y = B.m + 2;
                kTondo(cx, x - 23, y - 8, 12, S.c1); kTondo(cx, x + 23, y - 8, 12, S.c1);   // i capelli
                kTondo(cx, x, y, 25, BIANCO);
                [-9, 9].forEach(o => { kLinea(cx, [[x + o - 4, y - 12], [x + o + 4, y - 5]], NERO, 3); kLinea(cx, [[x + o + 4, y - 12], [x + o - 4, y - 5]], NERO, 3); });
                kTondo(cx, x, y + 1, 6, ROSSO);
                cx.strokeStyle = ROSSO; cx.lineWidth = 4.5; cx.beginPath(); cx.arc(x, y + 3, 14, .18 * Math.PI, .82 * Math.PI); cx.stroke();
                kPoli(cx, [[x - 9, y - 22], [x, y - 40], [x + 9, y - 22]], ROSSO);     // il cappello
            };
            pagliaccio(W * .12); pagliaccio(W * .88);
            Z.titolo('CLOWN SHOW', BIANCO, { x0: W * .25, x1: W * .75 });
            Z.titolo('WELCOME TO THE CIRCUS', NERO, { ...ALTO, x0: W * .12, x1: W * .88, fondo: BIANCO });
        } },
    { id: 'rip', nome: 'Rest in peace', tipo: 'protesta', pal: PROTESTA, lato: ['R.I.P.', 'SEASON'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H);
            Z.file(0, 1, S.c1);                        // l'erba, nel colore della squadra
            const lapide = (x) => {
                kTondo(cx, x, B.y0 + 22, 22, BIANCO);
                cx.fillStyle = BIANCO; cx.fillRect(x - 22, B.y0 + 22, 44, B.y1 - B.y0 - 28);
                Z.scritta('RIP', 10, NERO, { x0: x - 20, x1: x + 20, p: 2 });
            };
            lapide(W * .1); lapide(W * .9);
            // le croci in fila nell'anello alto
            for (let x = 14; x < W; x += 26) { cx.fillStyle = BIANCO; cx.fillRect(x - 1, Z.y(35), 3, Z.y(28) - Z.y(35)); cx.fillRect(x - 5, Z.y(34), 11, Z.y(33) - Z.y(34)); }
            Z.titolo(annoDi(S) ? ['REST IN PEACE', `SEASON ${annoDi(S)}`] : ['REST IN', 'PEACE'], BIANCO, { x0: W * .2, x1: W * .8 });
        } },
    { id: 'clessidra', nome: 'Time\'s up', tipo: 'protesta', pal: PROTESTA, lato: ['TIME\'S UP', 'COACH'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H), x = W / 2, t = B.y0 + 3, b = B.y1 - 3, m = (t + b) / 2, w = 22;
            // la sabbia tutta giu', un filo che cade ancora
            kPoli(cx, [[x - w + 3, b - 4], [x, m + 8], [x + w - 3, b - 4]], ROSSO);
            cx.fillStyle = ROSSO; cx.fillRect(x - 1, m, 2, 10);
            kLinea(cx, [[x - w, t + 4], [x, m], [x - w, b - 4]], BIANCO, 2.5);
            kLinea(cx, [[x + w, t + 4], [x, m], [x + w, b - 4]], BIANCO, 2.5);
            cx.fillStyle = BIANCO; cx.fillRect(x - w - 6, t, 2 * w + 12, 5); cx.fillRect(x - w - 6, b - 5, 2 * w + 12, 5);
            cx.fillRect(x - w - 5, t, 3, b - t); cx.fillRect(x + w + 2, t, 3, b - t);
            aiLati(Z, 'TIME\'S', 'UP', BIANCO, x - w - 14, x + w + 14, W);
            Z.titolo('TICK TOCK COACH', ROSSO, { ...ALTO, x0: W * .2, x1: W * .8, fondo: NERO });
        } },
    { id: 'uscita', nome: 'Exit', tipo: 'protesta', pal: PROTESTA, lato: ['EXIT', 'COACH'],
        disegna(cx, W, H, S, Z) {
            rett(cx, NERO, 0, 0, W, H);
            const B = bandaBassa(Z, H), x0 = W * .64, x1 = W - 6;
            // il cartello dell'uscita: la porta e l'omino che ci corre dentro
            cx.fillStyle = ROSSO; cx.fillRect(x0, B.y0 + 2, x1 - x0, B.h - 4);
            const px = x1 - 26;
            cx.strokeStyle = BIANCO; cx.lineWidth = 3; cx.strokeRect(px, B.y0 + 9, 16, B.h - 18);
            cx.fillStyle = BIANCO; cx.fillRect(px + 1, B.y0 + 10, 7, B.h - 20);
            corridore(cx, px - 22, B.y0 + 14, 2, BIANCO);
            kLinea(cx, [[x0 + 8, B.y1 - 9], [x0 + 32, B.y1 - 9]], BIANCO, 4);
            kPoli(cx, [[x0 + 30, B.y1 - 15], [x0 + 40, B.y1 - 9], [x0 + 30, B.y1 - 3]], BIANCO);
            Z.titolo('THIS WAY COACH', BIANCO, { x0: 6, x1: x0 - 6 });
            filaFigure(Z, W, [FIG.freccia], [ROSSO]);
        } },

    /* --- La fede: la stagione va male ma la curva resta con la squadra.
       Escono in mezzo alla protesta, una ogni due (FEDE) --- */
    { id: 'fede-cuore', nome: 'Patched heart', tipo: 'fede', lato: ['WE STILL', 'LOVE YOU'],
        disegna(cx, W, H, S, Z) {
            rett(cx, BIANCO, 0, 0, W, H);
            const B = bandaBassa(Z, H);
            // un cuore col cerotto
            const cuore = (x) => {
                const y = B.y0 + 21;
                kTondo(cx, x - 13, y, 15, S.c1); kTondo(cx, x + 13, y, 15, S.c1);
                kPoli(cx, [[x - 26, y + 7], [x, B.y1 - 6], [x + 26, y + 7], [x, y - 6]], S.c1);
                kLinea(cx, [[x - 13, y + 17], [x + 13, y - 1]], BIANCO, 11);
                kTondo(cx, x - 5, y + 11, 2, S.c1); kTondo(cx, x + 5, y + 5, 2, S.c1);
            };
            cuore(W * .11); cuore(W * .89);
            Z.titolo(['WE STILL', 'LOVE YOU'], chiaro(S) === BIANCO ? S.c1 : NERO, { x0: W * .22, x1: W * .78 });
            Z.titolo(`FOREVER ${S.corto}`, chiaro(S), { ...ALTO, x0: W * .2, x1: W * .8, fondo: S.c1 });
        } },
    { id: 'fede-ombrello', nome: 'Rain or shine', tipo: 'fede', lato: ['RAIN OR', 'SHINE'],
        disegna(cx, W, H, S, Z) {
            const fondo = S.c1, ink = chiaro(S), tinta = ink === BIANCO ? NERO : BIANCO;
            rett(cx, fondo, 0, 0, W, H);
            const B = bandaBassa(Z, H), x = W * .15, y = B.y0 + 42;
            // la pioggia, poi l'ombrello che la ferma
            for (let i = 0; i < 44; i++) { const gx = (i * 37) % Math.round(W * .3), gy = B.y0 + (i * 23) % B.h; if (gy < y - 30 || Math.abs(gx - x) > 32) kLinea(cx, [[gx + 2, gy], [gx, gy + 7]], ink, 2); }
            cx.fillStyle = fondo; cx.beginPath(); cx.arc(x, y, 31, Math.PI, Math.PI * 2); cx.fill();
            [[29, tinta], [13, ink]].forEach(([rx, c]) => { cx.fillStyle = c; cx.beginPath(); cx.ellipse(x, y, rx, 29, 0, Math.PI, Math.PI * 2); cx.fill(); });
            kLinea(cx, [[x, y], [x, B.y1 - 8], [x + 4, B.y1 - 4], [x + 9, B.y1 - 8]], ink, 3);
            Z.titolo(['RAIN OR SHINE', 'WE\'RE HERE'], ink, { x0: W * .31, x1: W - 6 });
            Z.titolo(`${S.corto} TILL THE END`, fondo, { ...ALTO, x0: W * .16, x1: W * .84, fondo: ink });
        } },
    { id: 'fede-alba', nome: 'Better days ahead', tipo: 'fede', lato: ['BETTER DAYS', 'AHEAD'],
        disegna(cx, W, H, S, Z) {
            const fondo = S.c1, ink = chiaro(S), tinta = ink === BIANCO ? NERO : BIANCO;
            rett(cx, fondo, 0, 0, W, H);
            // il sole che spunta, coi raggi
            const B = bandaBassa(Z, H), x = W * .15, y = B.y1 - 7;
            for (let i = 0; i < 9; i++) {
                const a = Math.PI * (1 + i / 8), c = Math.cos(a), s = Math.sin(a);
                kLinea(cx, [[x + c * 34, y + s * 34], [x + c * 47, y + s * 47]], i % 2 ? tinta : ink, 5);
            }
            cx.fillStyle = ink; cx.beginPath(); cx.arc(x, y, 27, Math.PI, Math.PI * 2); cx.fill();
            Z.file(0, 1, ink);
            Z.titolo(['BETTER DAYS', 'AHEAD'], ink, { r0: 3, x0: W * .33, x1: W - 6 });
            Z.titolo('KEEP THE FAITH', fondo, { ...ALTO, x0: W * .16, x1: W * .84, fondo: ink });
        } },
    { id: 'fede-pugno', nome: 'Never give up', tipo: 'fede', lato: ['NEVER', 'GIVE UP'],
        disegna(cx, W, H, S, Z) {
            const fondo = S.c1, ink = chiaro(S), tinta = ink === BIANCO ? NERO : BIANCO;
            rett(cx, fondo, 0, 0, W, H);
            const B = bandaBassa(Z, H);
            // il pugno alzato: polso, quattro dita, il pollice di traverso
            const pugno = (x, v) => {
                const y = B.y0 + 5;
                cx.fillStyle = tinta; cx.fillRect(x - 13, y + 46, 26, B.y1 - y - 46);
                cx.fillStyle = ink; cx.beginPath(); cx.roundRect(x - 20, y + 14, 40, 34, 7); cx.fill();
                for (let i = 0; i < 4; i++) { cx.fillStyle = ink; cx.beginPath(); cx.roundRect(x - 20 + i * 10.3, y, 9, 26, 4); cx.fill(); }
                [1, 2, 3].forEach(i => { cx.fillStyle = fondo; cx.fillRect(x - 21.5 + i * 10.3, y, 2, 26); });
                kLinea(cx, [[x + v * 17, y + 33], [x - v * 6, y + 31]], fondo, 13);
                kLinea(cx, [[x + v * 17, y + 33], [x - v * 6, y + 31]], ink, 8);
            };
            pugno(W * .1, -1); pugno(W * .9, 1);
            Z.titolo(['NEVER', 'GIVE UP'], ink, { x0: W * .2, x1: W * .8 });
            Z.titolo(`KEEP FIGHTING ${S.corto}`, fondo, { ...ALTO, x0: W * .1, x1: W * .9, fondo: ink });
        } },
];
// in testa al giro: le disegnate escono per prime col tasto
CARTELLI.unshift(...DISEGNATE);
const LATO_W = Math.round((1760 - 96 - 210) / 6.6);     // posti lungo un lato: (TRIB.giu - TRIB.T - TRIB.raggio) / 6.6
// una scritta a pixel come bitmap: sette stringhe di 0/1
function bitmapTesto(testo) {
    const righe = Array.from({ length: 7 }, () => '');
    for (const ch of testo.toUpperCase()) {
        const g = FONT5[ch] ? glifo(ch) : null;
        for (let i = 0; i < 7; i++) righe[i] += g ? g[i] + '0' : '0000';
    }
    return righe.map(r => r.slice(0, -1));
}
/* Il righello dei lati. Il canvas ha in larghezza le file (meta'
   sinistra per il lato sinistro, destra per il destro) e in altezza i
   posti, dalla curva (in cima) verso la camera. Le scritte si leggono
   dal campo: il piede della lettera sulla fila piu' bassa, la riga che
   corre lungo la tribuna. Per chi sta in campo e guarda la curva di
   sinistra la lettura va dalla camera verso la curva, su quella di
   destra al contrario. Un pixel = pr file x pq posti. */
function righelloLati(cx, H) {
    const T = RIGHE_CRT;
    const Z = {
        H,
        fila(r, c) { cx.fillStyle = c; cx.fillRect(T - 1 - r, 0, 1, H); cx.fillRect(T + r, 0, 1, H); },
        // un rettangolo pieno: file r0..r1, posti y0..y1, su tutti e due i lati
        riquadro(r0, r1, y0, y1, c) { cx.fillStyle = c; cx.fillRect(T - 1 - r1, y0, r1 - r0 + 1, y1 - y0); cx.fillRect(T + r0, y0, r1 - r0 + 1, y1 - y0); },
        // una bitmap (righe dall'alto) fra le file rA..rB, centrata fra i posti y0..y1
        bitmap(bmp, rA, rB, y0, y1, c, pr, pq, fondo) {
            const nR = bmp.length, L = bmp[0].length, tot = L * pq;
            const ya = y0 + Math.round((y1 - y0 - tot) / 2), yb = ya + tot;
            const rTop = rB - Math.floor((rB - rA + 1 - nR * pr) / 2);
            if (fondo) Z.riquadro(rA, rB, Math.max(0, ya - 2 * pq), Math.min(H, yb + 2 * pq), fondo);
            cx.fillStyle = c;
            bmp.forEach((rg, gy) => {
                const hi = rTop - gy * pr, lo = hi - pr + 1;
                [...rg].forEach((b, gx) => {
                    if (b !== '1') return;
                    cx.fillRect(T + lo, ya + gx * pq, pr, pq);             // destra: dalla curva verso la camera
                    cx.fillRect(T - 1 - hi, yb - (gx + 1) * pq, pr, pq);    // sinistra: dalla camera verso la curva
                });
            });
        },
        // la scritta piu' grande che ci sta: pixel alti pr file (fra quelli dati),
        // larghi fino a un quadrato (pr * AR posti), stretti fino a meta'
        testo(t, rA, rB, y0, y1, c, fondo, prs) {
            const bmp = bitmapTesto(t), L = bmp[0].length;
            for (const pr of prs) {
                if (7 * pr > rB - rA + 1) continue;
                const pq = Math.min(Math.round(pr * AR), Math.floor((y1 - y0) / (L + 4)));
                if (pq >= Math.max(1, pr * AR * .5) || pr === 1) return Z.bitmap(bmp, rA, rB, y0, y1, c, pr, Math.max(1, pq), fondo);
            }
        },
    };
    return Z;
}
/* I lati dietro le porte, se il disegno non ne ha uno suo: fasce di tre
   file nei due colori del disegno (restano alle due estremita' e negli
   archi), la parola principale nell'anello basso e la prima parola, o
   la figura del disegno in fila, in quello alto. */
const lineeLato = (d, S) => d.lato ? (typeof d.lato === 'function' ? d.lato(S) : d.lato)
    : tipoDi(d) === 'protesta' ? ['', 'BOO'] : ['GO', S.corto];
function latiBase(cx, W, H, S, Z, d) {
    const pr = tipoDi(d) === 'protesta';
    const a = d.mono ? d.mono(S) : pr ? NERO : S.c1;
    const b = pr ? (a === NERO ? ROSSO : NERO) : staccato(a, S.c2, S.c3, BIANCO);
    for (let r = 0; r < RIGHE_CRT; r++) Z.fila(r, Math.floor(r / 3) % 2 ? b : a);
    const [alto, basso] = lineeLato(d, S);
    const y0 = Math.round(H * .04), y1 = Math.round(H * .92);
    if (basso) Z.testo(basso, 0, 23, y0, y1, b, a, [3, 2, 1]);
    if (alto) Z.testo(alto, 28, 41, y0, y1, b, a, [2, 1]);
    else {
        const fig = Array.isArray(d.figura) ? d.figura : FIG[d.figura] || (pr ? FIG.giu : FIG.stella);
        const pq = 5, w = fig[0].length, n = Math.max(1, Math.floor(((y1 - y0) / pq + 4) / (w + 4)));
        const bmp = fig.map(rg => Array.from({ length: n }, () => rg).join('0000'));
        Z.bitmap(bmp, 28, 41, y0, y1, b, 2, pq, a);
    }
}
const tavolozza = (d, S) => (d.pal ? d.pal(S) : [S.c1, S.c2, S.c3, BIANCO, NERO]);
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
// il disegno d alla risoluzione dei cartoncini, stampato a quadretti
function mosaico(d, S, cols, rows, px = 6, gap = 1, lati = false) {
    const a = document.createElement('canvas');
    a.width = cols; a.height = rows;
    const ax = a.getContext('2d', { willReadFrequently: true });
    if (lati) (d.lati || latiBase)(ax, cols, rows, S, righelloLati(ax, rows), d);
    else d.disegna(ax, cols, rows, S, righello(ax, cols, rows));
    const dati = ax.getImageData(0, 0, cols, rows).data;
    const pal = tavolozza(d, S).map(rgb), base = pal[0];
    const b = document.createElement('canvas');
    b.width = cols * px; b.height = rows * px;
    const bx = b.getContext('2d');
    let seme = cols * 977 + rows;
    const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
    // la tribuna di fronte ha 42 file: ogni cartoncino legge il CENTRO
    // della sua fila, come nello stadio (i lati no: li' una fila e' un pixel)
    const hf = rows / RIGHE_CRT;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const yc = lati ? y : Math.min(rows - 1, Math.floor((Math.floor(y / hf) + .5) * hf));
        const i = (yc * cols + x) * 4;
        const c = dati[i + 3] < 128 ? base : [dati[i], dati[i + 1], dati[i + 2]];
        let best = pal[0], bd = 1e9;
        pal.forEach(p => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = p; } });
        const k = .88 + caso() * .24;
        bx.fillStyle = `rgb(${best.map(v => Math.min(255, Math.round(v * k))).join(',')})`;
        bx.fillRect(x * px, y * px, px - gap, px - gap);
        if (px > 2) { bx.fillStyle = 'rgba(255,255,255,.14)'; bx.fillRect(x * px, y * px, px - gap, 1); }
    }
    return b;
}
// la squadra per i cartelli, dalla palette
const CORTI = { capi: 'CAPI', lasers: 'LASERS', oscurus: 'OSCURUS', sommo: 'SOMMO' };
async function squadraCartelli(key, pal) {
    const p = pal[key];
    return { key, c1: p.identity, c2: p.secondary, c3: p.tertiary, luce: p.bright, nome: NOMI_SQ[key] || key.toUpperCase(), corto: CORTI[key] || key.toUpperCase(), logo: await logoSq(key) };
}
/* La striscia LED fra i due anelli: nomi e punteggio, come i nastri
   degli stadi veri. I LED sono pallini: la scritta si fa a bassa
   risoluzione (una riga = un LED) e ogni pixel acceso diventa un
   pallino del suo colore; quelli spenti restano appena visibili. */
function nastroLed(pezzi, righe = 14, passo = 5) {
    const fs = Math.round(righe * .8);
    const m = document.createElement('canvas').getContext('2d');
    m.font = `${fs}px ${FONT_C}`;
    const larghi = pezzi.map(p => Math.ceil(m.measureText(p.t).width));
    const W = larghi.reduce((s, w) => s + w, 0);
    const a = document.createElement('canvas');
    a.width = W; a.height = righe;
    const ax = a.getContext('2d');
    ax.font = `${fs}px ${FONT_C}`; ax.textBaseline = 'middle';
    let x = 0;
    pezzi.forEach((p, i) => { ax.fillStyle = p.c; ax.fillText(p.t, x, righe / 2 + 1); x += larghi[i]; });
    const dati = ax.getImageData(0, 0, W, righe).data;
    const b = document.createElement('canvas');
    b.width = W * passo; b.height = righe * passo;
    const bx = b.getContext('2d');
    bx.fillStyle = '#050505'; bx.fillRect(0, 0, b.width, b.height);
    for (let y = 0; y < righe; y++) for (let x2 = 0; x2 < W; x2++) {
        const i = (y * W + x2) * 4, acceso = dati[i + 3] > 90;
        bx.fillStyle = acceso ? `rgb(${dati[i]},${dati[i + 1]},${dati[i + 2]})` : 'rgba(255,255,255,.06)';
        bx.beginPath(); bx.arc(x2 * passo + passo / 2, y * passo + passo / 2, passo * .38, 0, Math.PI * 2); bx.fill();
    }
    return b;
}
const inBlob = (cv) => new Promise(ok => cv.toBlob(b => ok(b ? URL.createObjectURL(b) : ''), 'image/png'));



/* Le luci stanno DENTRO lo SVG del campo, tagliate sul rettangolo di
   gioco (piu' il contorno chiaro): fuori dal campo non c'e' niente da
   illuminare, e sul telefono, dove lo SVG e' ruotato, girano con lui.
   Misure in unita' della viewBox (2432x1760, BOX di field-gc-svg.js). */
let nLuci = 0;
function luci(svg) {
    const n = ++nLuci, x0 = 165, y0 = 242, w = 2097, h = 1240;
    const pozza = (cx, cy, r, a) => `<radialGradient id="g3l${n}-${cx}-${cy}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff6dc" stop-opacity="${a}"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>`;
    // quattro torri ai lati lunghi piu' una luce larga al centro: il
    // campo e' illuminato TUTTO allo stesso modo, appena piu' scuro
    // solo negli angoli (prima erano pozze, e la meta' vicina restava
    // in ombra)
    const fonti = [[700, 120, 1500, .24], [1730, 120, 1500, .24], [700, 1600, 1500, .24], [1730, 1600, 1500, .24], [1215, 862, 1300, .16]];
    svg.insertAdjacentHTML('beforeend', `<g class="gc3d-luci">
        <defs>
            <clipPath id="g3c${n}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath>
            ${fonti.map(([cx, cy, r, a]) => pozza(cx, cy, r, a)).join('')}
            <radialGradient id="g3v${n}" cx="1215" cy="862" r="1250" gradientUnits="userSpaceOnUse">
                <stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
        </defs>
        <g clip-path="url(#g3c${n})">
            <g style="mix-blend-mode:screen">${fonti.map(([cx, cy]) => `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#g3l${n}-${cx}-${cy})"/>`).join('')}</g>
            <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#g3v${n})"/>
        </g>
    </g>`);
}

/* La linea di limite attorno al campo con gli angoli TONDI, col raggio
   della curva dello stadio (TRIB.raggio). Le misure sono quelle di
   cornice() in field-gc-svg.js (BOX, APRON e i 96 di margine, la zona
   panchine al 30% con lo scalino di 40): se cambiano la', vanno cambiate
   qui. Sta qui e non la' perche' il raggio e' quello dello stadio: il
   campo del Live e della home, senza tribune, resta col tracciato dritto. */
function arrotonda(svg) {
    const p = svg.querySelector('path[stroke-dasharray="18 16"]');
    if (!p) return;
    const x0 = 69, y0 = 146, x1 = 2358, y1 = 1578, r = 210, sp = 40;
    const m = (x0 + x1) / 2, z = (x1 - x0) * .3 / 2, a = `A ${r} ${r} 0 0 1`;
    p.setAttribute('d', `M ${x0} ${y0 + r} ${a} ${x0 + r} ${y0} H ${m - z} l ${sp} ${-sp} H ${m + z - sp} l ${sp} ${sp} H ${x1 - r} ${a} ${x1} ${y0 + r}`
        + ` V ${y1 - r} ${a} ${x1 - r} ${y1} H ${m + z} l ${-sp} ${sp} H ${m - z + sp} l ${-sp} ${-sp} H ${x0 + r} ${a} ${x0} ${y1 - r} Z`);
}

/* Le porte in piedi, nelle misure di pali() in field-gc-svg.js
   (traversa 276, montante 52 in pianta, collo 34, tampone 17,
   tubo 18). Le altezze non ci sono, nel disegno dall'alto: sono
   scelte, ingrandite come lo e' gia' la traversa. */
const U = (n) => `calc(${n} * var(--u))`, UZ = (n) => `calc(${n} * var(--uz))`;
const ALTA = 120, MONTANTE = 230, TRAV = 276, TUBO = 18, DIETRO = 51, TAMP = 17;
function porta(lato) {
    const f = lato === 'left' ? -1 : 1, x = lato === 'left' ? 199 : 2228, cy = 862;
    const px = f * DIETRO;           // il tampone, dietro la linea di fondo
    const st = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
    const pezzo = (cls, o) => `<i class="${cls}" style="${st(o)}"></i>`;
    // un tubo in piedi e' fatto di DUE strisce a croce: una sola, vista
    // di taglio (sul telefono il campo e' ruotato), spariva
    const inPiedi = (dx, dy, alto, z) => ['', ' rotateY(90deg)'].map(r => pezzo('g3-pezzo', {
        left: U(dx - TUBO / 2), top: `calc(${U(dy)} - ${UZ(alto)})`, width: U(TUBO), height: UZ(alto),
        'transform-origin': '50% 100%', transform: `translateZ(${UZ(z)}) rotateX(-90deg)${r}`,
    })).join('');
    return `<div class="g3-porta g3-porta--${lato}" style="left:${x / 2432 * 100}%;top:${cy / 1760 * 100}%">
        ${pezzo('g3-ombra', { left: U(Math.min(px, 0)), top: U(TUBO), width: U(Math.abs(px) + 40), height: U(TUBO) })}
        ${pezzo('g3-ombra', { left: U(TUBO), top: U(-TRAV / 2 + 30), width: U(TUBO * 1.4), height: U(TRAV) })}
        ${pezzo('g3-tampone', { left: U(px - TAMP), top: U(-TAMP), width: U(TAMP * 2), height: U(TAMP * 2) })}
        ${inPiedi(px, 0, ALTA, 0)}
        ${pezzo('g3-pezzo', { left: U(Math.min(px, 0) - TUBO / 2), top: U(-TUBO / 2), width: U(Math.abs(px) + TUBO), height: U(TUBO), transform: `translateZ(${UZ(ALTA)})` })}
        ${pezzo('g3-pezzo', { left: U(-TUBO / 2), top: U(-TRAV / 2 - TUBO / 2), width: U(TUBO), height: U(TRAV + TUBO), transform: `translateZ(${UZ(ALTA)})` })}
        ${inPiedi(0, -TRAV / 2, MONTANTE, ALTA)}
        ${inPiedi(0, TRAV / 2, MONTANTE, ALTA)}
    </div>`;
}

/* Le panchine in 3D sulle due linee laterali, come quelle bianche degli
   stadi NFL ma PICCOLE: tre moduli con la seduta rialzata, il
   frontale e i fianchi in piedi, lo schienale inclinato verso le
   tribune, la borraccia arancione in fondo. Niente tappeto e niente
   ventilatori (tolti su richiesta). Sopra il campo (lato lontano) e
   sotto (lato vicino), staccate dalla linea laterale; lo schienale sta
   sempre dalla parte opposta al campo. Unita' della viewBox del campo;
   altezze in --uz. */
const PANCA = { cx: 1213, lungo: 112, gap: 10, n: 3, prof: 24, seduta: 13, schiena: 27, piega: 70, fronte: [168, 1596] };
function panche() {
    const st = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
    const pz = (cls, o) => `<i class="g3-pp ${cls}" style="${st(o)}"></i>`;
    const { cx, lungo, gap, n, prof, seduta: SH, schiena: BH, piega } = PANCA;
    const tot = n * lungo + (n - 1) * gap, x0 = cx - tot / 2;
    // lato: -1 sopra (il campo e' verso y crescenti), +1 sotto
    const lato = (v) => {
        const fronte = PANCA.fronte[v < 0 ? 0 : 1];  // bordo verso il campo
        const retro = fronte + v * prof;               // bordo verso le tribune
        const yTop = Math.min(fronte, retro);
        const su = (y, h) => v < 0 ? `calc(${U(y)} - ${UZ(h)})` : U(y);
        const giro = v < 0 ? '50% 100%' : '50% 0%', rx = v < 0 ? -90 : 90;
        let h = '';
        const xc = x0 + tot + 26;
        h += pz('g3-pp-cooler', { left: U(xc), top: su(fronte - v * 4, 22), width: U(15), height: UZ(22), 'transform-origin': giro, transform: `rotateX(${rx}deg)` });
        for (let m = 0; m < n; m++) {
            const x = x0 + m * (lungo + gap);
            h += pz('g3-pp-ombra', { left: U(x - 3), top: U(yTop + (v < 0 ? 5 : -2)), width: U(lungo + 6), height: U(prof + 6) });
            h += pz('g3-pp-front', { left: U(x), top: su(fronte, SH), width: U(lungo), height: UZ(SH), 'transform-origin': giro, transform: `rotateX(${rx}deg)` });
            [x, x + lungo].forEach(xf => {
                h += pz('g3-pp-side', { left: U(xf), top: U(yTop), width: UZ(SH), height: U(prof), 'transform-origin': '0 50%', transform: 'rotateY(-90deg)' });
            });
            h += pz('g3-pp-seat', { left: U(x), top: U(yTop), width: U(lungo), height: U(prof), transform: `translateZ(${UZ(SH)})` });
            h += pz(v < 0 ? 'g3-pp-back' : 'g3-pp-back g3-pp-back--retro', { left: U(x), top: su(retro, BH), width: U(lungo), height: UZ(BH),
                'transform-origin': giro, transform: `translateZ(${UZ(SH)}) rotateX(${v < 0 ? -piega : piega}deg)` });
        }
        return h;
    };
    return `<div class="g3-panche">${lato(-1)}${lato(1)}</div>`;
}

/* La gente a bordo campo: i manichini della galleria, piccoli e in
   piedi rivolti alla camera (come le card dei giocatori). Ogni lato e'
   di una squadra, nei suoi colori: sopra team1, sotto team2. Il grosso
   sta attorno alla panchina (giocatori seduti, in piedi, a gruppetti;
   allenatori con le cuffie, preparatori, acqua), gli addetti sparsi
   lungo tutto il campo (catene, fotografi, telecamere, sicurezza,
   raccattapalle, cheerleader verso le end zone). Posizioni, pose e
   vestiti da un generatore pseudocasuale col seme fisso: la folla e'
   varia ma sempre la stessa a ogni caricamento. */
const PAL = import('../data/team-config.js?v=539').then(m => m.TEAM_PALETTE).catch(() => null);
/* L'allenamento dei caricamenti, per il riscaldamento prima della partita */
const PRATICA = import('./loading-practice.js?v=4').catch(() => null);
/* Ogni figura si passa una volta sola in bitmap (PNG in memoria), che il
   compositore scala da se': un SVG coi filtri di luce, in 3D, si
   ridisegnava a ogni cambio di scala e l'intro andava a scatti.
   Le bitmap si fanno a fogli (foglio(), sotto). */
/* Le tessere del pubblico NON sono piu' un SVG con dentro cento
   figure: rasterizzare quei filtri di luce teneva fermo il browser
   per secondi (e a fine intro i tempi slittavano). Si disegna una
   RISERVA di figure, ognuna una volta sola, e le tessere si
   compongono su canvas copiandole. */
/* Tante figure in UN SVG: un documento solo invece di uno per figura.
   Per ogni <img> con dentro un SVG il browser costruisce un documento
   intero e, anche buttato, lascia il heap gonfio: le ~420 figure di
   una card (bordo campo + atlante della folla) lo portavano a ~170 MB
   per 15 di oggetti vivi. Gli id interni delle figure sono gia'
   unici (om1, om2...), quindi stanno insieme senza scontrarsi.
   Le figure hanno tutte viewBox 0 0 100 200. */
function foglio(svgs, cols, cw, ch) {
    const rows = Math.ceil(svgs.length / cols), W = cols * cw, H = rows * ch;
    const dentro = svgs.map((s, i) => s.replace(/^<svg\b[^>]*>/, `<svg x="${(i % cols) * cw}" y="${Math.floor(i / cols) * ch}" width="${cw}" height="${ch}" viewBox="0 0 100 200" preserveAspectRatio="none" overflow="hidden">`)).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${dentro}</svg>`;
    return new Promise((ok) => {
        const img = new Image();
        img.onload = () => {
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            cv.getContext('2d').drawImage(img, 0, 0);
            ok(cv);
        };
        img.onerror = () => ok(null);
        img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    });
}
const riserva = new Map();
function inCanvas(svg, w, h) {
    const k = `${w}x${h}|${svg}`;
    if (!riserva.has(k)) riserva.set(k, new Promise((ok) => {
        const img = new Image();
        img.onload = () => {
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            cv.getContext('2d').drawImage(img, 0, 0, w, h);
            ok(cv);
        };
        img.onerror = () => ok(null);
        img.src = `data:image/svg+xml,${encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
    }));
    return riserva.get(k);
}
// una tessera: lo sfondo (SVG senza figure, facoltativo), le figure
// (pezzi in unita' del campo) e il buio da sinistra a destra
async function componi({ W, H, px, strati, pezzi, scuro }) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * px); cv.height = Math.round(H * px);
    const cx = cv.getContext('2d');
    for (const st of strati || [{ pezzi }]) {
        if (st.sfondo) { const b = await inCanvas(st.sfondo, cv.width, cv.height); if (b) cx.drawImage(b, 0, 0); continue; }
        const imgs = await Promise.all(st.pezzi.map(p => p.spr));
        st.pezzi.forEach((p, i) => imgs[i] && cx.drawImage(imgs[i], p.x * px, p.y * px, p.w * px, p.h * px));
    }
    if (scuro) {
        const g = cx.createLinearGradient(0, 0, cv.width, 0);
        (Array.isArray(scuro) ? scuro : [[0, scuro], [1, 0]]).forEach(([t, a]) => g.addColorStop(t, `rgba(0,0,0,${a})`));
        cx.globalCompositeOperation = 'source-atop';
        cx.fillStyle = g; cx.fillRect(0, 0, cv.width, cv.height);
    }
    return new Promise(ok => cv.toBlob(b => ok(b ? URL.createObjectURL(b) : ''), 'image/png'));
}
function semi(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
/* ---- il telefono: le sideline viste dall'alto ----
   Sul telefono il campo e' piatto e niente sta in piedi: la gente a
   bordo campo si disegna dall'alto (spalle nel colore della maglia,
   testa o casco), con le panchine e l'area della squadra fra le due
   linee delle 25. Due SVG ai lati del campo, nel piano, che escono
   dalla card (il campo non si stringe per loro). Coordinate: la
   lunghezza e' quella del campo (2432 come la viewBox), la
   larghezza 232 con il bordo del campo a x = 232 (a destra si
   specchia). In alto c'e' la squadra di sq[0], a destra sul telefono. */
const PELLE = ['#f1c9a5', '#e0ac7e', '#c68b59', '#8d5524', '#5c3a1e', '#3b2617'];
function sidelineAlto(sq, vuoto) {
    const lato = (T, seme, destra) => {
        const r = semi(seme);
        const tra = (a, b) => a + r() * (b - a);
        const uno = (arr) => arr[Math.floor(r() * arr.length)];
        const W = 232, LINEA = 207, Y0 = 790, Y1 = 1636;
        let s = '';
        // una persona dall'alto: spalle (ellisse lungo il campo), testa
        // verso il campo; casco = testa nel colore con la griglia
        const persona = (x, y, o) => {
            // a schermo un'unita' e' ~0,2 px: piu' piccole sarebbero puntini
            const rot = o.rot ?? tra(-25, 25), k = 1.5 * (o.sc || 1);
            let p = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${k.toFixed(2)})">`;
            p += `<ellipse cx="-1" cy="0" rx="12.5" ry="20.5" fill="#000" opacity=".28" transform="translate(3 3)"/>`;
            p += `<ellipse cx="-1" cy="0" rx="11" ry="19" fill="${o.maglia}"/>`;
            if (o.numero) p += `<rect x="-6" y="-7" width="5" height="14" rx="2" fill="${o.seconda}" opacity=".85"/>`;
            if (o.casco) {
                p += `<circle cx="3" cy="0" r="9" fill="${o.casco}"/><path d="M8 -6 Q13 0 8 6" fill="none" stroke="#c9ccd2" stroke-width="2.4"/>`;
                p += `<rect x="-6" y="-1.6" width="14" height="3.2" fill="${o.seconda}" opacity=".9"/>`;
            } else {
                p += `<circle cx="2" cy="0" r="8" fill="${o.pelle || uno(PELLE)}"/>`;
                if (o.capello) p += `<circle cx="1" cy="0" r="8.4" fill="${o.capello}"/><rect x="5" y="-7" width="7" height="14" rx="3" fill="${o.capello}"/>`;
                else p += `<path d="M-6 -6 A8 8 0 0 0 -6 6 Z" fill="#1d1712" opacity=".9"/>`;
                if (o.cuffie) p += `<path d="M2 -9 A9 9 0 0 1 2 9" fill="none" stroke="#111" stroke-width="2.6"/>`;
            }
            return p + '</g>';
        };
        // la fascia di gioco e l'area della squadra, nella tinta della squadra
        // sotto tutto l'erba sintetica della sideline, piu' scura del campo
        s += `<rect x="0" y="250" width="${W}" height="1932" rx="30" fill="#1e3424" opacity=".75"/>`;
        s += `<rect x="0" y="${Y0}" width="${LINEA - 10}" height="${Y1 - Y0}" fill="${T.maglia}" opacity=".16"/>`;
        s += `<path d="M0 ${Y0} H${LINEA - 10} V${Y1} H0" fill="none" stroke="#f2f2f2" stroke-width="3.5" stroke-dasharray="14 10" opacity=".8"/>`;
        // le panchine: tre moduli, schienale verso fuori
        const PB = [[880, 1060], [1110, 1320], [1370, 1550]];
        PB.forEach(([a, b]) => {
            s += `<rect x="12" y="${a + 3}" width="34" height="${b - a}" rx="6" fill="#000" opacity=".3"/>`;
            s += `<rect x="8" y="${a}" width="34" height="${b - a}" rx="6" fill="#2c3038"/>`;
            s += `<rect x="8" y="${a}" width="9" height="${b - a}" rx="4" fill="${T.terza || '#15171b'}"/>`;
            s += `<line x1="22" y1="${a + 8}" x2="22" y2="${b - 8}" stroke="#454b55" stroke-width="2"/>`;
        });
        const out = [];
        const numeri = () => 1 + Math.floor(r() * 98);
        const gioc = (x, y, o = {}) => out.push([x, y, { maglia: T.maglia, seconda: T.seconda, numero: numeri(), ...T.gara, casco: r() < .45 ? T.gara?.casco || T.maglia : null, ...o }]);
        // seduti in panchina, con dei posti vuoti
        PB.forEach(([a, b]) => { for (let y = a + 30; y < b - 20; y += 58) if (r() > .2) gioc(32, y + tra(-4, 4), { rot: tra(-8, 8), sc: .92 }); });
        // in piedi davanti alla panchina: la sideline di una partita e'
        // piena, tre file lasche lungo tutta l'area
        [78, 118, 158, 190].forEach((x, fila) => {
            for (let y = Y0 + 40; y < Y1 - 30; y += tra(52, 92)) if (r() > .18 + fila * .1) gioc(x + tra(-8, 8), y);
        });
        // lo staff: allenatori con le cuffie vicino alla linea
        out.push([162, tra(1150, 1300), { maglia: T.seconda === '#ffffff' ? '#1b1d22' : T.seconda, seconda: T.maglia, cuffie: true, capello: T.maglia, sc: 1.05 }]);
        out.push([150, tra(960, 1080), { maglia: '#1b1d22', seconda: T.maglia, cuffie: true }]);
        out.push([148, tra(1420, 1560), { maglia: T.maglia, seconda: T.seconda, cuffie: true }]);
        out.push([95, tra(840, 900), { maglia: '#f4f4f4', seconda: T.maglia }]);
        // fuori dall'area: fotografi e addetti sparsi
        for (let k = 0; k < 16; k++) {
            let y; do y = tra(200, 2230); while (y > Y0 - 50 && y < Y1 + 50);
            out.push([tra(110, 190), y, { maglia: uno(['#202227', '#2b2e35', '#3a3d44', '#d8dade']), seconda: '#888', sc: .92 }]);
        }
        // i bidoni del Gatorade e il tavolo
        // stadio chiuso: restano area e panchine
        if (vuoto) out.length = 0;
        else [[60, Y0 + 26], [60, Y1 - 26]].forEach(([x, y]) => {
            s += `<circle cx="${x + 2}" cy="${y + 2}" r="13" fill="#000" opacity=".3"/><circle cx="${x}" cy="${y}" r="13" fill="#ff7a1a"/><circle cx="${x}" cy="${y}" r="7" fill="#ffb066"/>`;
        });
        if (!vuoto) s += `<rect x="54" y="${Y0 + 50}" width="20" height="70" rx="3" fill="#d9dbe0"/>`;
        // prima chi sta piu' lontano dal campo: chi e' davanti copre chi e' dietro
        out.sort((a, b) => a[0] - b[0]).forEach(([x, y, o]) => { s += persona(x, y, o); });
        const flip = destra ? ` transform="translate(${W} 0) scale(-1 1)"` : '';
        return `<svg class="g3-side g3-side--${destra ? 'r' : 'l'}" viewBox="0 0 ${W} 2432" aria-hidden="true"><g${flip}>${s}</g></svg>`;
    };
    const def = { maglia: '#7d8590', seconda: '#ffffff', terza: '#15171b' };
    return lato(sq[1] || def, 4211, false) + lato(sq[0] || def, 1777, true);
}
/* La settimana prima della partita lo stadio si PREPARA, e quanto e'
   preparato lo dice il tempo che manca al primo kickoff della
   giornata (data-kickoff sulla griglia, da game-center.js):
   - piu' di 7 giorni: niente vernice (end zone d'erba, niente nomi
     ne' loghi), solo il trattorino che taglia il prato;
   - da 7 giorni a 1: l'imbianchino dipinge end zone, nomi e loghi,
     un pezzo dopo l'altro, e il giorno prima e' tutto finito;
   - l'ultimo giorno: le lampade che tengono verde l'erba;
   - da 6 a 3 ore prima: gli idranti bagnano il campo;
   - le ultime 3 ore: lo stadio si allestisce piano piano, luci che
     salgono, gente in tribuna e a bordo campo;
   - dal kickoff: lo stadio di sempre.
   Fino alle ultime 3 ore lo stadio e' chiuso: luci spente, tribune e
   sideline vuote (restano le panchine), niente inno ne' coreografie.
   Vale per le settimane future (senza giocatori) e per quella in
   corso fino al primo kickoff (coi giocatori schierati: lampade solo
   nelle end zone, niente trattorino). */
const ORE = { pittura: 168, finita: 24, idranti: 6, apertura: 3, bandiera: 25 / 60 };
function oreAlKickoff(f) {
    if (typeof window.__gc3dOre === 'number') return window.__gc3dOre;   // il banco
    const k = Date.parse(f.closest('#gc-matchup-grid')?.dataset.kickoff || '');
    return Number.isFinite(k) ? (k - Date.now()) / 36e5 : null;
}
/* A pagina aperta il cantiere va avanti da solo: al prossimo cambio
   di fase (lampade, idranti, apertura, kickoff) la giornata si
   ridisegna, riscegliendo la week gia' scelta; durante l'apertura
   ogni dieci minuti, perche' lo stadio si riempie piano. Al kickoff
   escono i titolari. Il banco (ore forzate) non ha orologio. */
let giroCantiere = null;
function prossimoCambio() {
    clearTimeout(giroCantiere);
    if (typeof window.__gc3dOre === 'number') return;
    const ore = [...document.querySelectorAll('.matchup-field-horizontal.gc3d-on')]
        .map(f => f._cant ? oreAlKickoff(f) : null).filter(o => o != null && o > 0);
    if (!ore.length) return;
    const o = Math.min(...ore);
    let fra = o - Math.max(0, ...[ORE.pittura, ORE.finita, ORE.idranti, ORE.apertura, ORE.bandiera].filter(s => s < o));
    if (o <= ORE.apertura) fra = Math.min(fra, 1 / 6);
    giroCantiere = setTimeout(() => {
        document.querySelector('#gc-pick-row [data-pick-id="week"] .pick-dd-item.is-on')?.click();
    }, fra * 36e5 + 1500);
}
function statoCantiere(ore, futura) {
    // senza orario: una settimana futura resta chiusa e dipinta
    if (ore == null) return futura ? { fase: 'chiuso', vernice: 1, q: 0 } : null;
    if (ore <= 0) return null;
    if (ore > ORE.pittura) return { fase: 'nulla', vernice: 0, q: 0 };
    if (ore > ORE.finita) return { fase: 'pittura', vernice: (ORE.pittura - ore) / (ORE.pittura - ORE.finita), q: 0 };
    if (ore > ORE.idranti) return { fase: 'lampade', vernice: 1, q: 0 };
    if (ore > ORE.apertura) return { fase: 'idranti', vernice: 1, q: 0 };
    // negli ultimi 25 minuti la bandiera e' gia' stesa sul campo
    return { fase: 'apertura', vernice: 1, q: (ORE.apertura - ore) / ORE.apertura, bandiera: ore <= ORE.bandiera };
}
/* Il trattorino va avanti e indietro su due corsie e a ogni fine
   corsa fa un'inversione a U su un arco. Disegnato in piano, girarlo
   specchiandolo mostrava che era piatto: ha CINQUE disegni (fianco,
   tre quarti davanti, fronte, tre quarti dietro, spalle; specchiati
   fanno le otto direzioni) e lungo l'arco passa dall'uno all'altro
   ogni 45 gradi, come gli sprite dei videogiochi. Sul telefono, dove
   il campo e' piatto, e' disegnato dall'alto e ruota davvero.
   x, y = dove parte (y = la corsia di andata), dx = quanto corre,
   dy = lo scarto della corsia di ritorno (= diametro della curva),
   dur = secondi per giro, via = a che punto del giro si comincia */
const TRATTORINO = { x: 430, y: 640, dx: 1560, dy: 100, dur: 60, via: -6 };
const GD = (() => {
    const B = '#f3f4f6', BO = '#c3c8d0', NERO = '#1b1c20', LUCIDO = '#4a4e57', SCURO = '#2a2c31', TELAIO = '#34373e';
    const POLO = '#3f7d4f', CAP = '#2b5a39', CUFFIE = '#ff8a1f', TUTA = '#3a4656', RUOTA = '#0e0f11', MOZZO = '#8d939b', PIATTO = '#3b3f46';
    const t = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const osso = (d, w, col = B) => t(d, BO, w + 1.4) + t(d, col, w);
    const mano = (x, y) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${B}" stroke="${BO}" stroke-width=".9"/>`;
    const lampeggia = (x, y, r) => `<circle class="g3-gd-lamp" cx="${x}" cy="${y}" r="${r}" fill="#ffb020"/>`;
    const faro = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff3c4" opacity=".3"/><circle cx="${x}" cy="${y}" r="3" fill="#fff3c4"/>`;
    // la testa di profilo: berretto con la visiera in avanti e le cuffie antirumore
    const testa = (x, y) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${B}" stroke="${BO}" stroke-width="1.2"/>`
        + `<path d="M${x - 8.5} ${y - 1} A8.5 8.5 0 0 1 ${x + 8.5} ${y - 1} Z" fill="${CAP}"/>`
        + `<path d="M${x + 6} ${y - 3} H${x + 15} Q${x + 16} ${y - 1} ${x + 13} ${y} H${x + 6} Z" fill="${CAP}"/>`
        + `<circle cx="${x - 1}" cy="${y + 1.5}" r="3.4" fill="${CUFFIE}"/>`;
    // la testa di fronte e di spalle: le cuffie ai due lati, archetto sopra
    const testaDritta = (x, y, fronte) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${B}" stroke="${BO}" stroke-width="1.2"/>`
        + `<path d="M${x - 8.5} ${y - 1} A8.5 8.5 0 0 1 ${x + 8.5} ${y - 1} Z" fill="${CAP}"/>`
        + (fronte ? `<ellipse cx="${x}" cy="${y - .5}" rx="8" ry="2.4" fill="${CAP}"/>` : `<path d="M${x - 8.5} ${y - 1} Q${x} ${y + 4} ${x + 8.5} ${y - 1}" fill="${CAP}"/><rect x="${x - 3}" y="${y - 1}" width="6" height="2.4" rx="1.2" fill="${B}"/>`)
        + t(`M${x - 8.6} ${y + 1} A8.8 9 0 0 1 ${x + 8.6} ${y + 1}`, '#1d1f24', 1.6)
        + `<rect x="${x - 11.4}" y="${y - 2}" width="4.4" height="7" rx="2" fill="${CUFFIE}"/><rect x="${x + 7}" y="${y - 2}" width="4.4" height="7" rx="2" fill="${CUFFIE}"/>`;
    // dall'alto: spalle, braccia, berretto con visiera, cuffie
    const dallAlto = (x, y, mani) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="14" fill="${POLO}"/>`
        + mani.map(([a, b, dx = 15]) => osso(`M${x + 2} ${y + a} L${x + dx} ${y + b}`, 4)).join('')
        + `<circle cx="${x + 1}" cy="${y}" r="7" fill="${CAP}"/><rect x="${x + 5}" y="${y - 4}" width="6" height="8" rx="3" fill="${CAP}"/>`
        + `<circle cx="${x + 1}" cy="${y - 7.5}" r="2.6" fill="${CUFFIE}"/><circle cx="${x + 1}" cy="${y + 7.5}" r="2.6" fill="${CUFFIE}"/>`;
    const svg = (cls, w, h, s) => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
    const faretto = (x) => `<rect x="${x - 3.5}" y="5" width="7" height="5" rx="2" fill="#ffb020"/>${lampeggia(x, 7.5, 6)}`;
    // di fianco, verso destra
    const fianco = svg('g3-gd-fianco', 120, 90, `
        <ellipse cx="62" cy="86.5" rx="50" ry="3.2" fill="#000" opacity=".35"/>
        ${t('M16 62 V14 Q16 10 20 10 H23', TELAIO, 3.2)}${faretto(21.5)}
        <rect x="19" y="31" width="7" height="22" rx="3.5" fill="${SCURO}"/>
        <rect x="30" y="73" width="60" height="9" rx="3" fill="${PIATTO}"/>
        <circle cx="31" cy="72" r="14" fill="${RUOTA}"/><circle cx="31" cy="72" r="5.5" fill="${MOZZO}"/>
        <circle cx="97" cy="78" r="8" fill="${RUOTA}"/><circle cx="97" cy="78" r="3.2" fill="${MOZZO}"/>
        ${t('M15 70 A16 16 0 0 1 47 70', NERO, 6)}
        <path d="M44 61 H62 V72 H46 Z" fill="${NERO}"/>
        <path d="M60 52 L98 54 Q109 56 111 65 V71 Q104 70 99 72 H60 Z" fill="${NERO}"/>
        ${t('M63 55 L96 57', LUCIDO, 2)}${t('M18 63 A14 14 0 0 1 30 55', LUCIDO, 1.4)}
        <rect x="68" y="60" width="18" height="6" rx="2" fill="${LUCIDO}" opacity=".6"/>
        ${faro(108.5, 61.5)}
        <path d="M22 51 H46 Q48 51 48 54 V56 H22 Z" fill="${SCURO}"/>
        <path d="M29 50 Q27 33 33 24 Q37 21 42 22 Q48 24 47 34 L45 50 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${osso('M37 49 L56 50', 9, TUTA)}${osso('M56 50 L61 66', 8, TUTA)}
        <ellipse cx="63.5" cy="67" rx="5.5" ry="3" fill="#2b2017"/>
        ${t('M66 54 L59 39', TELAIO, 3)}${t('M53 41 L64 35', TELAIO, 3.2)}
        ${osso('M41 27 L49 38', 6.5)}${t('M41 27 L44.5 32', POLO, 8.4)}${osso('M49 38 L57 37', 6)}${mano(57, 37)}
        ${testa(40, 14)}`);
    // tre quarti davanti, verso destra e verso la camera
    const tqf = svg('g3-gd-tqf', 120, 90, `
        <ellipse cx="62" cy="86.5" rx="46" ry="3.4" fill="#000" opacity=".35"/>
        ${t('M22 60 V14 Q22 10 26 10 H38 Q42 10 42 14 V54', TELAIO, 3.2)}${faretto(32)}
        <ellipse cx="50" cy="66" rx="7" ry="12" fill="${RUOTA}"/>
        <rect x="24" y="31" width="13" height="22" rx="4" fill="${SCURO}"/>
        <ellipse cx="28" cy="70" rx="10" ry="15" fill="${RUOTA}"/><ellipse cx="28" cy="70" rx="4" ry="5.5" fill="${MOZZO}"/>
        <path d="M34 74 L92 72 L102 80 L40 84 Z" fill="${PIATTO}"/>
        ${t('M17 68 A12 15 0 0 1 39 66', NERO, 5.5)}
        <path d="M38 60 L62 58 L62 73 L40 74 Z" fill="${NERO}"/>
        <ellipse cx="100" cy="77" rx="4" ry="6.5" fill="${RUOTA}"/>
        <path d="M60 52 L86 54 L88 72 L62 73 Z" fill="${NERO}"/>
        <path d="M86 54 L103 60 L103 74 L88 72 Z" fill="${SCURO}"/>
        ${t('M62 53 L86 55 L102 60.5', LUCIDO, 1.6)}
        <path d="M90 61 L100 64.5 L100 70 L90 68 Z" fill="${NERO}" opacity=".7"/>
        ${faro(89.5, 59.5)}${faro(101, 63.5)}
        <ellipse cx="80" cy="79" rx="5" ry="7.5" fill="${RUOTA}"/>
        <path d="M26 51 H46 L48 55 H28 Z" fill="${SCURO}"/>
        ${osso('M47 50 L62 54 L66 68', 8, '#2c3644')}
        <path d="M32 50 Q30 33 36 24 Q40 21 46 22 Q52 25 51 35 L49 50 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${osso('M41 49 L57 52', 9, TUTA)}${osso('M57 52 L61 67', 8, TUTA)}<ellipse cx="63" cy="68" rx="5.5" ry="3" fill="#2b2017"/>
        ${t('M68 55 L62 41', TELAIO, 3)}<ellipse cx="62" cy="40" rx="7" ry="2.6" fill="none" stroke="${TELAIO}" stroke-width="2.6" transform="rotate(-12 62 40)"/>
        ${osso('M50 27 L57 36', 6, '#e1e4e8')}${osso('M57 36 L64 38', 5.5, '#e1e4e8')}
        ${osso('M43 27 L49 38', 6.5)}${t('M43 27 L46 32', POLO, 8.4)}${osso('M49 38 L59 41', 6)}${mano(59, 41)}
        <circle cx="43" cy="14" r="8.5" fill="${B}" stroke="${BO}" stroke-width="1.2"/>
        <path d="M34.5 13 A8.5 8.5 0 0 1 51.5 13 Z" fill="${CAP}"/><path d="M46 11 Q53 11 57 15 Q53 17 46 14 Z" fill="${CAP}"/>
        ${t('M35 15 A8.6 9 0 0 1 49 8', '#1d1f24', 1.6)}<rect x="36" y="12" width="4.4" height="7" rx="2" fill="${CUFFIE}"/>`);
    // di fronte (in mezzo alla curva verso la camera)
    const fronte = svg('g3-gd-fronte', 120, 90, `
        <ellipse cx="60" cy="86.5" rx="40" ry="3.2" fill="#000" opacity=".35"/>
        ${t('M38 58 V14 Q38 10 42 10 H78 Q82 10 82 14 V58', TELAIO, 3.2)}${faretto(60)}
        <rect x="24" y="57" width="13" height="29" rx="5" fill="${RUOTA}"/><rect x="83" y="57" width="13" height="29" rx="5" fill="${RUOTA}"/>
        <rect x="47" y="30" width="26" height="22" rx="5" fill="${SCURO}"/>
        <path d="M48 52 Q46 34 52 26 H68 Q74 34 72 52 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${osso('M52 30 L50 43', 6.5)}${osso('M68 30 L70 43', 6.5)}${t('M52 30 L51.3 35', POLO, 8.4)}${t('M68 30 L68.7 35', POLO, 8.4)}
        ${testaDritta(60, 16, true)}
        ${osso('M53 52 L52 58 L51 70', 8, TUTA)}${osso('M67 52 L68 58 L69 70', 8, TUTA)}
        <ellipse cx="60" cy="46" rx="10" ry="3" fill="none" stroke="${TELAIO}" stroke-width="2.6"/>${mano(51, 45)}${mano(69, 45)}
        <rect x="27" y="74" width="66" height="8" rx="3" fill="${PIATTO}"/>
        <rect x="34" y="71" width="8" height="15" rx="3" fill="${RUOTA}"/><rect x="78" y="71" width="8" height="15" rx="3" fill="${RUOTA}"/>
        <path d="M45 52 H75 Q80 52 80 58 V75 H40 V58 Q40 52 45 52 Z" fill="${NERO}"/>
        ${t('M46 54.5 H74', LUCIDO, 1.6)}
        <rect x="50" y="59" width="20" height="11" rx="2" fill="${SCURO}"/>${t('M52 62 H68 M52 65 H68 M52 68 H68', LUCIDO, .9)}
        ${faro(45, 63)}${faro(75, 63)}`);
    // tre quarti dietro, verso sinistra e lontano dalla camera
    const tqr = svg('g3-gd-tqr', 120, 90, `
        <ellipse cx="58" cy="86.5" rx="46" ry="3.4" fill="#000" opacity=".35"/>
        <path d="M14 57 L40 53 L58 55 L58 67 L18 70 Z" fill="${NERO}"/>${t('M16 58 L40 54 L57 56', LUCIDO, 1.6)}
        <ellipse cx="22" cy="72" rx="5" ry="7" fill="${RUOTA}"/>
        <ellipse cx="54" cy="68" rx="8" ry="13" fill="${RUOTA}"/>
        <path d="M20 76 L84 74 L94 82 L26 85 Z" fill="${PIATTO}"/>
        <ellipse cx="38" cy="79" rx="5" ry="7.5" fill="${RUOTA}"/>
        ${osso('M60 30 L52 40', 6.5)}${t('M60 30 L57.5 34', POLO, 8.4)}
        <path d="M56 52 Q54 34 60 26 H72 Q78 34 76 52 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${t('M66 28 V44', 'rgba(0,0,0,.18)', 1.4)}
        <circle cx="65" cy="16" r="8.5" fill="${B}" stroke="${BO}" stroke-width="1.2"/>
        <path d="M56.5 15 A8.5 8.5 0 0 1 73.5 15 Q66 21 56.5 15 Z" fill="${CAP}"/>
        ${t('M57 17 A8.6 9 0 0 1 73 15', '#1d1f24', 1.6)}<rect x="70.5" y="13" width="4.4" height="7" rx="2" fill="${CUFFIE}"/>
        <rect x="56" y="38" width="22" height="18" rx="5" fill="${SCURO}"/>
        <path d="M52 56 H94 L96 78 H54 Z" fill="${NERO}"/>${t('M54 58.5 H93', LUCIDO, 1.4)}
        <rect x="85" y="61" width="7" height="4" rx="1.5" fill="#d63a2e"/><rect x="57" y="61" width="6" height="4" rx="1.5" fill="#d63a2e"/>
        <ellipse cx="96" cy="70" rx="10" ry="15" fill="${RUOTA}"/><ellipse cx="96" cy="70" rx="4" ry="5.5" fill="${MOZZO}"/>
        ${t('M85 64 A11 14 0 0 1 106 65', NERO, 5)}
        ${t('M58 60 V14 Q58 10 62 10 H86 Q90 10 90 14 V62', TELAIO, 3.2)}${faretto(74)}`);
    // di spalle (in mezzo alla curva lontano dalla camera)
    const retro = svg('g3-gd-retro', 120, 90, `
        <ellipse cx="60" cy="86.5" rx="40" ry="3.2" fill="#000" opacity=".35"/>
        <rect x="27" y="74" width="66" height="8" rx="3" fill="${PIATTO}"/>
        <path d="M45 46 H75 Q78 46 78 50 V56 H42 V50 Q42 46 45 46 Z" fill="${NERO}"/>
        <path d="M48 52 Q46 34 52 26 H68 Q74 34 72 52 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${t('M60 28 V44', 'rgba(0,0,0,.18)', 1.4)}
        ${osso('M52 30 L48 42', 6.5)}${osso('M68 30 L72 42', 6.5)}${t('M52 30 L50.6 35', POLO, 8.4)}${t('M68 30 L69.4 35', POLO, 8.4)}
        ${testaDritta(60, 16, false)}
        <rect x="46" y="38" width="28" height="18" rx="5" fill="${SCURO}"/>
        <path d="M36 56 H84 V77 H36 Z" fill="${NERO}"/>${t('M38 58.5 H82', LUCIDO, 1.4)}
        <rect x="39" y="61" width="7" height="4" rx="1.5" fill="#d63a2e"/><rect x="74" y="61" width="7" height="4" rx="1.5" fill="#d63a2e"/>
        <rect x="20" y="55" width="17" height="31" rx="6" fill="${RUOTA}"/><rect x="83" y="55" width="17" height="31" rx="6" fill="${RUOTA}"/>
        ${t('M19 60 Q28 50 38 60', NERO, 5)}${t('M82 60 Q92 50 101 60', NERO, 5)}
        ${t('M36 62 V14 Q36 10 40 10 H80 Q84 10 84 14 V62', TELAIO, 3.2)}${faretto(60)}`);
    const alto = svg('', 130, 76, `
        <rect x="15" y="11" width="108" height="64" rx="10" fill="#000" opacity=".3"/>
        <rect x="44" y="4" width="44" height="68" rx="10" fill="${PIATTO}"/>
        <rect x="18" y="8" width="26" height="12" rx="5" fill="${RUOTA}"/><rect x="18" y="56" width="26" height="12" rx="5" fill="${RUOTA}"/>
        <rect x="92" y="16" width="14" height="8" rx="3" fill="${RUOTA}"/><rect x="92" y="52" width="14" height="8" rx="3" fill="${RUOTA}"/>
        <path d="M20 22 H96 Q118 24 120 38 Q118 52 96 54 H20 Q16 54 16 50 V26 Q16 22 20 22 Z" fill="${NERO}"/>
        <rect x="80" y="30" width="34" height="16" rx="6" fill="${SCURO}"/>${t('M84 33 H110', LUCIDO, 1.4)}
        <circle cx="118" cy="30" r="2.4" fill="#fff3c4"/><circle cx="118" cy="46" r="2.4" fill="#fff3c4"/>
        <rect x="26" y="28" width="18" height="20" rx="5" fill="${SCURO}"/>
        <rect x="19" y="18" width="4" height="40" rx="2" fill="${TELAIO}"/>
        ${lampeggia(21, 38, 3.4)}
        <circle cx="56" cy="38" r="6" fill="none" stroke="${TELAIO}" stroke-width="2.6"/>
        ${dallAlto(38, 38, [[-9, -4], [9, 4]])}`);
    // l'imbianchino: rullo sull'asta, secchio della vernice ai piedi
    const pittoreLato = (ink) => svg('', 100, 90, `
        <ellipse cx="50" cy="86.5" rx="36" ry="3" fill="#000" opacity=".35"/>
        <path d="M12 72 H28 L26.5 86 H13.5 Z" fill="#c9ccd2"/><ellipse cx="20" cy="72" rx="8" ry="2.2" fill="${ink}"/>
        ${osso('M42 55 L48 84', 8, '#2c3644')}<ellipse cx="51" cy="84.5" rx="5.5" ry="2.8" fill="#2b2017"/>
        ${osso('M42 55 L38 70 L36 84', 8.6, TUTA)}<ellipse cx="39" cy="84.5" rx="5.5" ry="2.8" fill="#2b2017"/>
        <path d="M34 56 Q31 38 38 30 Q42 27 47 28 Q53 30 52 40 L50 56 Z" fill="${POLO}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
        ${t('M50 42 L86 83', TELAIO, 2.4)}
        <rect x="80" y="81" width="15" height="6" rx="3" fill="${ink}" transform="rotate(42 87.5 84)"/>
        ${osso('M47 32 L51 43', 6.5)}${t('M47 32 L48.6 36.5', POLO, 8.4)}${osso('M51 43 L56 48', 6)}${mano(56, 48)}${mano(50, 42)}
        ${testa(44, 20)}`);
    const pittoreAlto = (ink) => svg('', 100, 56, `
        <circle cx="16" cy="44" r="7" fill="#c9ccd2"/><circle cx="16" cy="44" r="5" fill="${ink}"/>
        ${t('M44 28 L82 28', TELAIO, 2.4)}
        <rect x="80" y="19" width="7" height="18" rx="3" fill="${ink}"/>
        ${dallAlto(34, 28, [[-8, -2, 13], [8, 2, 13]])}`);
    /* La rampa di lampade per l'erba: un traliccio su due cavalletti
       con le ruote, le lampade sotto. Lunga L unita'. */
    const nLampade = (L) => Math.max(3, Math.round((L - 80) / 28));
    const rampaLato = (L) => {
        const n = nLampade(L), passo = (L - 80) / (n - 1);
        let lampade = '';
        for (let k = 0; k < n; k++) {
            const x = 40 + k * passo;
            lampade += `<path d="M${x.toFixed(1)} 36 L${(x - 24).toFixed(1)} 86 L${(x + 24).toFixed(1)} 86 Z" fill="#ffb35c" opacity=".09"/>`
                + `<ellipse cx="${x.toFixed(1)}" cy="38" rx="14" ry="5" fill="#ffb35c" opacity=".4"/><rect x="${(x - 9).toFixed(1)}" y="31" width="18" height="6" rx="2" fill="#ffe2b0"/>`;
        }
        let zig = 'M24 24';
        for (let x = 36; x <= L - 24; x += 12) zig += ` L${x} ${(x / 12) % 2 ? 29 : 24}`;
        return svg('', L, 90, `
            <rect x="6" y="84" width="${L - 12}" height="4" rx="2" fill="#000" opacity=".3"/>
            ${lampade}
            ${t(`M14 86 L30 20 L46 86 M${L - 46} 86 L${L - 30} 20 L${L - 14} 86`, '#8d939b', 4)}
            <rect x="24" y="16" width="${L - 48}" height="8" fill="#9aa0a8"/><rect x="24" y="28" width="${L - 48}" height="3" fill="#7d838b"/>
            ${t(zig, '#7d838b', 1.5)}
            ${[14, 46, L - 46, L - 14].map(x => `<circle cx="${x}" cy="84" r="3.5" fill="${RUOTA}"/>`).join('')}`);
    };
    const rampaAlto = (L) => svg('', L, 60, `
        <rect x="8" y="8" width="22" height="44" rx="4" fill="#5d636b"/><rect x="${L - 30}" y="8" width="22" height="44" rx="4" fill="#5d636b"/>
        <rect x="18" y="24" width="${L - 36}" height="12" rx="3" fill="#9aa0a8"/>
        ${Array.from({ length: nLampade(L) }, (_, k) => `<circle cx="${(40 + k * (L - 80) / (nLampade(L) - 1)).toFixed(1)}" cy="30" r="4" fill="#ffe2b0"/>`).join('')}`);
    return { fianco, tqf, fronte, tqr, retro, alto, pittoreLato, pittoreAlto, rampaLato, rampaAlto, faro: [56, 240, 92, .42] };
})();
/* La vernice del campo, a quota p (0..1): i lavori in fila sono end
   zone di sinistra (il colore, poi il nome), end zone di destra,
   marchio a meta' campo e i due loghi sulle 25; ognuno vale uguale.
   Un lavoro non cominciato non c'e' (sotto le end zone l'erba), uno
   finito resta com'e', quello in corso e' tagliato a un bordo
   irregolare, come le passate di rullo, col tracciato tratteggiato
   dove la vernice non e' ancora arrivata. Il taglio e' in
   objectBoundingBox: non serve misurare niente, e anche la card
   nascosta (dove getBBox darebbe zero) viene giusta.
   Restituisce dove sta il bordo, per metterci l'imbianchino. */
let nCantieri = 0;
const EZ_GEO = { y0: 276, y1: 1448, w: 189, goal: [388, 2039], grass: ['#90b070', '#306040'] };
function cantiere(svg, p) {
    if (p >= 1) return null;
    const testi = [...svg.querySelectorAll(':scope > text')];
    const nomeSx = testi.find(t => /rotate\(-90/.test(t.getAttribute('transform') || ''));
    const nomeDx = testi.find(t => /rotate\(90/.test(t.getAttribute('transform') || ''));
    const lavori = [];
    [[nomeSx, -1], [nomeDx, 1]].forEach(([nome, verso]) => {
        const ez = nome?.previousElementSibling;
        if (ez?.tagName === 'rect') lavori.push({ el: ez, tipo: 'ez', verso });
        if (nome) lavori.push({ el: nome, tipo: 'nome', verso });
    });
    // i loghi: i figli del gruppo della vernice; prima il marchio a meta' campo
    const gLoghi = svg.querySelector(':scope > g[opacity]:not([class])');
    const loghi = gLoghi ? [...gLoghi.children] : [];
    const YD = (EZ_GEO.goal[1] - EZ_GEO.goal[0]) / 100, cy = (EZ_GEO.y0 + EZ_GEO.y1) / 2;
    const meta = { cx: (EZ_GEO.goal[0] + EZ_GEO.goal[1]) / 2, w: 14 * YD };
    const geo = loghi.length === 3
        ? [{ cx: EZ_GEO.goal[0] + 25 * YD, w: 16 * YD }, { cx: EZ_GEO.goal[1] - 25 * YD, w: 16 * YD }, meta]
        : loghi.map(() => meta);
    const ordine = loghi.length === 3 ? [2, 0, 1] : loghi.map((_, i) => i);
    ordine.forEach(i => lavori.push({ el: loghi[i], tipo: 'logo', geo: geo[i] }));
    // l'erba sotto le end zone: due strisce da 5 iarde, a continuare il taglio del campo
    [nomeSx, nomeDx].forEach((nome, lato) => {
        const ez = nome?.previousElementSibling;
        if (ez?.tagName !== 'rect') return;
        const x0 = +ez.getAttribute('x'), w = EZ_GEO.w / 2;
        const [chiara, scura] = EZ_GEO.grass;
        const strisce = lato ? [[x0, scura], [x0 + w, chiara]] : [[x0, chiara], [x0 + w, scura]];
        ez.insertAdjacentHTML('beforebegin', strisce.map(([x, c]) => `<rect x="${x}" y="${EZ_GEO.y0}" width="${w}" height="${EZ_GEO.y1 - EZ_GEO.y0}" fill="${c}"/>`).join(''));
    });
    const N = lavori.length;
    let pittore = null;
    lavori.forEach((l, i) => {
        const f = Math.min(1, Math.max(0, p * N - i));
        if (f >= 1) return;
        if (f <= 0) { l.el.style.display = 'none'; return; }
        const id = `g3cant${++nCantieri}`;
        // il bordo della vernice: morbido e irregolare
        const onda = (k) => .012 * Math.sin(k * 1.3) + .006 * Math.sin(k * 3.7 + 1);
        let d;
        if (l.tipo === 'ez') {      // il colore va da una sideline all'altra
            d = 'M-.1 -.1 H1.1';
            for (let k = 20; k >= 0; k--) d += ` L${(k / 20).toFixed(2)} ${(f + onda(k)).toFixed(4)}`;
            d += ' L-.1 -.1 Z';
        } else {                    // nomi e loghi da un capo all'altro
            d = 'M-.1 -.1';
            for (let k = 0; k <= 30; k++) d += ` L${(f + onda(k)).toFixed(4)} ${(k / 30).toFixed(3)}`;
            d += ' L-.1 1.1 Z';
        }
        l.el.insertAdjacentHTML('beforebegin', `<clipPath id="${id}" clipPathUnits="objectBoundingBox"><path d="${d}"/></clipPath>`);
        l.el.setAttribute('clip-path', `url(#${id})`);
        // il tracciato: il contorno tratteggiato di quello che manca
        const fs = parseFloat(l.el.style.fontSize) || 100;
        if (l.tipo !== 'logo') {
            const guida = l.el.cloneNode(true);
            guida.removeAttribute('clip-path');
            guida.setAttribute('fill', 'none');
            guida.style.fill = 'none';
            guida.style.stroke = l.tipo === 'nome' ? (l.el.style.fill || '#fff') : '#e9e6da';
            guida.setAttribute('stroke-width', l.tipo === 'nome' ? (fs * .025).toFixed(1) : '4');
            guida.setAttribute('stroke-dasharray', l.tipo === 'nome' ? `${(fs * .07).toFixed(1)} ${(fs * .05).toFixed(1)}` : '16 12');
            guida.setAttribute('opacity', '.5');
            l.el.before(guida);
        }
        // dove sta l'imbianchino: sul bordo della vernice
        if (l.tipo === 'ez') {
            const x0 = +l.el.getAttribute('x');
            pittore = { x: x0 + EZ_GEO.w * .5, y: EZ_GEO.y0 + f * (EZ_GEO.y1 - EZ_GEO.y0), ink: l.el.getAttribute('fill') || '#ccc' };
        } else if (l.tipo === 'nome') {
            const cx = +l.el.getAttribute('x'), cyT = +l.el.getAttribute('y');
            const w = l.el.textContent.length * fs * .747, b = cx - w / 2 + f * w;
            // ruotata di -90 (sinistra) o +90 (destra) attorno a (cx, cy)
            pittore = { x: cx - l.verso * fs * .12, y: cyT + l.verso * (b - cx) - l.verso * fs * .1, ink: l.el.style.fill || '#fff' };
        } else {
            pittore = { x: l.geo.cx - l.geo.w / 2 + f * l.geo.w, y: cy + 70, ink: '#e9e6da' };
        }
    });
    return pittore;
}
/* I lavori sul campo, nel livello delle porte: trattorino (settimane
   future, finche' c'e' da tagliare), imbianchino, lampade per l'erba,
   idranti. Ognuno ha il disegno in piedi (desktop) e quello
   dall'alto (telefono). */
function lavoriCampo(f, pittore) {
    const c = f._cant;
    let h = '';
    // il prato si taglia finche' si dipinge, anche sulla settimana in
    // corso: prima del kickoff i titolari non sono in campo (g3-prato)
    if (['nulla', 'pittura', 'chiuso'].includes(c.fase)) {
        const g = TRATTORINO, [fx, fw, fh, fa] = GD.faro;
        h += `<div class="g3-gd" style="left:${U(g.x)};top:${U(g.y)};--dx:${g.dx};--dy:${g.dy};--gd-dur:${g.dur}s;--gd-via:${g.via}s">`
            + `<div class="g3-gd-dir"><i class="g3-gd-faro" style="left:${U(fx)};top:${U(-fh / 2)};width:${U(fw)};height:${U(fh)};--fa:${fa}"></i>`
            + `<div class="g3-gd-alto" style="left:${U(-65)};top:${U(-38)};width:${U(130)};height:${U(76)}">${GD.alto}</div></div>`
            + `<div class="g3-gd-lato" style="left:${U(-55)};top:calc(-1 * ${UZ(82)});width:${U(110)};height:${UZ(82)}">${GD.fianco}${GD.tqf}${GD.fronte}${GD.tqr}${GD.retro}</div></div>`;
    }
    if (c.fase === 'pittura' && pittore) h += `<div class="g3-gd-pt" style="left:${U(pittore.x)};top:${U(pittore.y)}">`
        + `<div class="g3-gd-alto" style="left:${U(-75)};top:${U(-42)};width:${U(150)};height:${U(84)};transform:rotate(-90deg)">${GD.pittoreAlto(pittore.ink)}</div>`
        + `<div class="g3-gd-lato" style="left:${U(-48)};top:calc(-1 * ${UZ(86)});width:${U(96)};height:${UZ(86)}">${GD.pittoreLato(pittore.ink)}</div></div>`;
    if (c.fase === 'lampade') {
        // tutto il campo: i titolari entrano solo al kickoff
        const rampe = [470, 860, 1250].flatMap(y => [620, 1213, 1806].map(x => [x, y, 400]));
        rampe.forEach(([x, y, L]) => {
            h += `<div class="g3-gd-pt" style="left:${U(x)};top:${U(y)}">`
                + `<i class="g3-rampa-luce" style="left:${U(-L * .55)};top:${U(-90)};width:${U(L * 1.1)};height:${U(180)}"></i>`
                + `<div class="g3-gd-alto" style="left:${U(-L / 2)};top:${U(-30)};width:${U(L)};height:${U(60)}">${GD.rampaAlto(L)}</div>`
                + `<div class="g3-gd-lato" style="left:${U(-L / 2)};top:calc(-1 * ${UZ(90)});width:${U(L)};height:${UZ(90)}">${GD.rampaLato(L)}</div></div>`;
        });
    }
    if (c.fase === 'idranti') {
        /* tre file da tre, grandi: il getto lungo (gittata 310, colmo
           110) e il ventaglio corto che il martelletto stacca vicino
           alla testa */
        /* Non un filo ma uno spruzzo: ogni goccia ha la sua gittata, il
           suo colmo e uno scarto di lato (--sl, col quadrato del volo: il
           filo esce compatto e si apre ricadendo). Verso
           la camera o di schiena una parabola sola si legge come una
           riga; il ventaglio di gocce invece ha sempre una larghezza. */
        const rg = semi(5113);
        const getto = (n, sd, sh, sv, sz, ap) => Array.from({ length: n }, (_, i) =>
            `<i class="g3-sp-goccia" style="--sd:${(sd * (.86 + rg() * .22)).toFixed(0)};--sh:${(sh * (.8 + rg() * .4)).toFixed(0)};--sl:${((rg() * 2 - 1) * ap).toFixed(0)};--sv:${sv}s;--sz:${(sz * (.75 + rg() * .5)).toFixed(1)};animation-delay:${(-i * sv / n).toFixed(3)}s"><i class="g3-sp-faccia"></i></i>`).join('');
        const GOCCE = getto(34, 310, 110, 2.1, 14, 80) + getto(12, 130, 42, 1.3, 10, 40);
        let k = 0;
        // [y, arco]: la fila di mezzo gira tutta, quelle a bordo campo
        // solo verso l'interno, o bagnerebbero panchine e tribune
        [[480, 5, 175, 8], [860, -95, 265, 14], [1240, 185, 355, 8]].forEach(([y, a0, a1, dur]) => [700, 1213, 1726].forEach(x => {
            // il bagnato delle file a bordo campo sta verso l'interno
            const mezzo = a1 - a0 < 360, oy = mezzo ? (a0 < 90 ? 150 : -150) : 0, rb = mezzo ? 250 : 310;
            h += `<div class="g3-gd-pt" style="left:${U(x)};top:${U(y)};--sp-a0:${a0}deg;--sp-a1:${a1}deg;--sp-dur:${dur}s;--sp-via:${(-((k++ * 1.37) % dur)).toFixed(2)}s">`
                + `<i class="g3-sp-bagnato" style="left:${U(-rb)};top:${U(oy - rb)};width:${U(2 * rb)};height:${U(2 * rb)}"></i>`
                + `<div class="g3-sp-testa">${GOCCE}`
                + `<i class="g3-sp-nebbia" style="left:${U(230)};top:${U(-70)};width:${U(160)};height:${U(140)}"></i></div>`
                + `<i class="g3-gd-lato g3-sp-ugello" style="left:${U(-6)};top:calc(-1 * ${UZ(22)});width:${U(12)};height:${UZ(22)}"></i></div>`;
        }));
    }
    if (c.fase === 'apertura' && !c.bandiera) h += riscaldamento();
    return h ? `<div class="g3-giardini">${h}</div>` : '';
}
/* Il riscaldamento: finiti gli idranti e prima della bandiera le due
   squadre si allenano, ognuna nella sua meta' campo, con le postazioni
   dei caricamenti (js/ui/loading-practice.js: stesso motore, stessi
   omini) messe IN PIEDI sul campo come il trattorino: un cartello che
   si alza col campo (rotateX). Ognuno guarda verso la sua end zone, dove
   il kicker calcia nei pali. Le maglie le colora popola() quando arriva
   la palette (--wu-m, --wu-s), i QB tengono la maglia rossa.
   [postazione, squadra, x, y] sul desktop; sul telefono il campo e' in
   verticale e piatto, quindi ogni postazione ruota per restare dritta
   sullo schermo e le tre di una squadra si mettono in colonna (xt, yt).
   Il field goal calcia nei pali VERI dello stadio (porta('right'): x 2228,
   al centro della linea di fondo, traversa a ALTA): sta sulla linea di
   mezzo del campo, coi suoi pali disegnati nascosti, e la palla passa
   sopra la traversa fra i montanti (a 2.1 di scala ci passa a ~230).
   Sul telefono un calcio visto di lato non arriva ai pali visti
   dall'alto: li' al suo posto ci sono le prese (solo = 'desk' / 'tel'). */
/* dove sta il centro della postazione fg perche' i suoi pali (x 284+20
   su 340 del disegno, scala 2.1) cadano su quelli dello stadio */
const WU_FG_X = 2228 - (304 - 340 / 2) * 2.1;
const RISCALDA = [
    ['punt', 0, 640, 520, 300, 862], ['route', 0, 760, 880, 620, 862], ['ladder', 0, 600, 1220, 900, 862],
    ['db', 1, 1700, 520, 1820, 862], ['linea', 1, 1830, 1220, 1530, 862],
    ['fg', 1, WU_FG_X, 862, 0, 0, 'desk'], ['catch', 1, 0, 0, 2130, 862, 'tel'],
];
// la scala (--ws in main.css: 2.1 sul desktop, 2.3 sul telefono): omini alti 38 unita' nel disegno, ~68 nel campo come a bordo campo
function riscaldamento() {
    return `<div class="g3-wu-gruppo">${RISCALDA.map(([nome, sq, x, y, xt, yt, solo]) =>
        `<div class="g3-wu${solo ? ` g3-wu--${solo}` : ''}" data-wu="${nome}" data-sq="${sq}" style="--wx:${x.toFixed(1)};--wy:${y};--wxt:${xt};--wyt:${yt}"></div>`).join('')}</div>`;
}
/* Le scene si scrivono quando arriva il modulo dell'allenamento (gia'
   caricato dal sito per i caricamenti, quindi subito). Le misure in U:
   sul desktop --uz = --u, sul telefono il cartello sta piatto nel piano
   ingrandito e le altezze vanno in U anche li'. */
/* La luce degli omini a bordo campo (il filtro di omino()): bordo grigio
   e rilievo. Una volta sola nel documento, fuori dalle card: dentro una
   card nascosta il filtro non si disegnerebbe. */
function luceRiscaldamento() {
    if (document.getElementById('g3-wu-luce')) return;
    document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="g3-wu-luce" x="-10%" y="-20%" width="120%" height="140%" color-interpolation-filters="sRGB">`
        + `<feMorphology in="SourceAlpha" operator="dilate" radius=".55" result="d"/><feFlood flood-color="#9aa0aa"/><feComposite in2="d" operator="in" result="bordo"/>`
        + `<feMerge result="s"><feMergeNode in="bordo"/><feMergeNode in="SourceGraphic"/></feMerge>`
        + `<feGaussianBlur in="d" stdDeviation="1.1" result="b"/><feDiffuseLighting in="b" surfaceScale="3" diffuseConstant="1.18" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting>`
        + `<feComposite in="l" in2="d" operator="in" result="m"/><feBlend in="s" in2="m" mode="multiply"/></filter></svg>`);
}
async function montaRiscaldamento(f, sq) {
    const box = f.querySelector('.g3-wu-gruppo');
    const m = box && await PRATICA;
    if (!m || !box.isConnected) return;
    luceRiscaldamento();
    box.querySelectorAll('.g3-wu').forEach(el => {
        const nome = el.dataset.wu, mis = m.practiceStationSize(nome);
        if (!mis) return;
        const T = sq[+el.dataset.sq] || {};
        el.style.setProperty('--wu-m', T.maglia || '#7d8590');
        el.style.setProperty('--wu-s', T.seconda || '#ffffff');
        el.style.setProperty('--ww', mis.w);
        el.style.setProperty('--wh', mis.h);
        el.style.setProperty('--wt', mis.terra);
        // la squadra di sinistra guarda a sinistra, verso la sua end zone
        el.innerHTML = `<div class="g3-wu-lato">${m.practiceStation(nome, { specchio: +el.dataset.sq === 0 })}</div>`;
    });
    m.startPracticeLoaders();
}
function bordoCampo(sq, { svgs, file }, riemp = 1) {
    const out = [];
    // riemp < 1: lo stadio si sta riempiendo, a bordo campo c'e' solo una parte della gente
    const rq = semi(4243);
    const fig = (x, y, o, sc = 1) => { if (riemp < 1 && rq() > riemp) return; out.push({ x, y, o, sc }); };
    [-1, 1].forEach((v, lato) => {
        const r = semi(lato ? 917 : 331);
        const tra = (a, b) => a + r() * (b - a);
        const uno = (arr) => arr[Math.floor(r() * arr.length)];
        const T = sq[lato] || { maglia: '#7d8590', seconda: '#ffffff' };
        const linea = v < 0 ? 236 : 1488;                 // il bordo chiaro del campo
        // sotto la gente sta davanti alle card della fila bassa: un po' piu' in la'
        const via = v > 0 ? 28 : 0;
        const fronte = PANCA.fronte[lato], retro = fronte + v * PANCA.prof;
        const tot = PANCA.n * PANCA.lungo + (PANCA.n - 1) * PANCA.gap, bx0 = PANCA.cx - tot / 2;
        // fra la linea e la panchina: la fascia della squadra
        const area = (frac) => linea + v * via + v * (14 + frac * (Math.abs(fronte - linea) - via - 22));
        // quattro numeri per squadra: a 18 pixel non si leggono, e con pochi
        // numeri le stesse figure si ripetono (una bitmap per tutte)
        const numeri = [0, 1, 2, 3].map(() => 1 + Math.floor(r() * 98));
        const numero = () => uno(numeri);
        const gioc = (posa) => ({ tipo: 'giocatore', maglia: T.maglia, seconda: T.seconda, ...T.gara, numero: numero(), posa, specchio: r() < .5 });
        // seduti in panchina, con dei posti vuoti
        for (let m = 0; m < PANCA.n; m++) for (let k = 0; k < 4; k++) {
            if (r() < .3) continue;
            const x = bx0 + m * (PANCA.lungo + PANCA.gap) + (k + .5) * PANCA.lungo / 4 + tra(-5, 5);
            fig(x, fronte - v * 3, { ...gioc('seduto'), senzaSedile: true }, .95);
        }
        // in piedi davanti alla panchina, a gruppetti
        const POSE_G = ['fermo', 'fermo', 'conserte', 'applaude', 'indica', 'pronto', 'saluta', 'esulta', 'tiene'];
        for (let g = 0; g < 15; g++) {
            const gx = tra(bx0 - 160, bx0 + tot + 160), gy = tra(0, 1), n = 1 + Math.floor(r() * 3);
            for (let k = 0; k < n; k++) fig(gx + tra(-26, 26), area(Math.min(1, Math.max(0, gy + tra(-.25, .25)))), gioc(uno(POSE_G)), tra(.94, 1.04));
        }
        // qualcuno dietro la panchina
        for (let k = 0; k < 10; k++) fig(tra(bx0 - 60, bx0 + tot + 40), retro + v * tra(10, 30), gioc(uno(['fermo', 'conserte', 'fermo', 'applaude'])), tra(.94, 1.02));
        // lo staff della squadra
        const coachPol = { maglia: T.maglia, seconda: T.seconda };
        fig(tra(bx0 + tot * .3, bx0 + tot * .7), area(.08), { tipo: 'coach', ...coachPol, cuffie: true, posa: 'lavagna', capelli: 'cappello' }, 1.02);
        fig(tra(bx0 - 60, bx0 + tot * .3), area(.2), { tipo: 'coach', maglia: T.seconda, seconda: T.maglia, cuffie: true, posa: 'indica', specchio: r() < .5 });
        fig(tra(bx0 + tot * .6, bx0 + tot + 60), area(.3), { tipo: 'coach', ...coachPol, cuffie: true, posa: 'conserte', occhiali: 'sole' });
        fig(tra(bx0, bx0 + tot), area(.55), { tipo: 'staff', maglia: '#1b1b1f', seconda: T.maglia, cuffie: true, posa: 'fermo' });
        fig(tra(bx0 - 120, bx0 - 30), area(.65), { tipo: 'medico', maglia: '#f4f4f4', seconda: T.maglia, posa: 'fermo', specchio: true });
        fig(tra(bx0 + tot + 30, bx0 + tot + 110), area(.6), { tipo: 'staff', maglia: T.maglia, seconda: T.seconda, posa: 'acqua' });
        fig(tra(bx0 - 140, bx0 - 60), area(.4), { tipo: 'staff', maglia: T.seconda, seconda: T.maglia, posa: 'acqua' });
        fig(tra(bx0 + 40, bx0 + tot - 40), retro + v * 40, { tipo: 'staff', maglia: T.seconda, seconda: T.maglia, posa: 'tiene', capelli: 'cappello' });
        // gli addetti lungo tutto il campo, fuori dalla zona panchina
        const fuori = () => { let x; do x = tra(230, 2200); while (x > bx0 - 230 && x < bx0 + tot + 230); return x; };
        const ADDETTI = [
            { tipo: 'staff', maglia: '#2b2e36', seconda: '#ffffff', posa: 'fotocamera' },
            { tipo: 'staff', maglia: '#2b2e36', seconda: '#ffffff', posa: 'fotocamera', capelli: 'cappello' },
            { tipo: 'staff', maglia: '#1b1b1f', seconda: '#ffffff', posa: 'telecamera', cuffie: true },
            { tipo: 'steward', maglia: '#1b1b1f', seconda: '#1b1b1f', posa: 'conserte' },
            { tipo: 'steward', maglia: '#1b1b1f', seconda: '#1b1b1f', posa: 'fermo', capelli: 'cappello' },
            { tipo: 'volontario', maglia: '#f4f4f4', seconda: '#1b1b1f', posa: 'fermo', capelli: 'cappello', scala: .8 },
            { tipo: 'staff', maglia: '#1d3a6b', seconda: '#ffffff', posa: 'microfono' },
            { tipo: 'staff', maglia: '#f4f4f4', seconda: '#1b1b1f', posa: 'indica', gilet: '#ff7a1a' },
        ];
        for (let k = 0; k < 18; k++) {
            const a = ADDETTI[(k + lato * 3 + Math.floor(r() * 3)) % ADDETTI.length];
            fig(fuori(), linea + v * via + v * tra(16, 70), { ...a, specchio: r() < .5 }, tra(.92, 1.03));
        }
        // le cheerleader verso le end zone, nei colori della squadra
        [tra(260, 420), tra(2000, 2170)].forEach(cx => {
            for (let k = 0; k < 3; k++) fig(cx + k * 22 + tra(-4, 4), linea + v * via + v * tra(40, 64), { tipo: 'cheer', maglia: T.maglia, seconda: T.seconda, posa: uno(['vu', 'fianco', 'vu']), specchio: k % 2 === 1 }, .96);
        });
        // le catene del primo down: solo sotto, dalla parte della camera
        if (v > 0) {
            const crew = { tipo: 'staff', maglia: '#f4f4f4', seconda: '#1b1b1f', gilet: '#ff7a1a' };
            const cx = tra(620, 760);
            fig(cx, linea + v * via + v * 18, { ...crew, posa: 'palo', specchio: true });
            fig(cx + 170, linea + v * via + v * 18, { ...crew, posa: 'palo' });
            fig(cx + 85, linea + v * via + v * 22, { ...crew, posa: 'downbox', down: 1 + Math.floor(r() * 4) });
        }
    });
    // da lontano a vicino: il browser ordina i piani in 3D, ma un ordine
    // giusto nel DOM evita sfarfallii fra card alla stessa profondita'
    out.sort((p, q) => p.y - q.y);
    const W = 40, H = 80;
    // una figura uguale a un'altra usa la stessa bitmap: `om` e'
    // l'indice dell'SVG nell'elenco delle figure DIVERSE
    const idx = new Map();
    const quale = (o) => { const k = JSON.stringify(o); if (!idx.has(k)) idx.set(k, svgs.push(omino(o)) - 1); return idx.get(k); };
    /* Unite per panca: chi sta alla stessa profondita' (una fila ogni
       BANDA unita') e vicino (meno di STACCO l'uno dall'altro) finisce
       in UNA striscia in piedi, un'immagine sola. Non un piano unico per
       lato: chi e' dietro la panchina deve restare dietro lo schienale, e
       il browser ordina i piani per profondita'. Spostare qualcuno di
       sei unita' (due pixel) per metterlo nella sua fila non si vede. */
    const BANDA = 12, STACCO = 160;
    const righe = new Map();
    out.forEach(p => { const b = Math.round(p.y / BANDA); if (!righe.has(b)) righe.set(b, []); righe.get(b).push(p); });
    const strisce = [];
    [...righe.entries()].sort((a, b) => a[0] - b[0]).forEach(([b, ps]) => {
        let cur = null;
        ps.sort((p, q) => p.x - q.x).forEach(p => {
            if (!cur || p.x - cur.ultimo > STACCO) strisce.push(cur = { y: b * BANDA, ps: [] });
            cur.ps.push(p);
            cur.ultimo = p.x;
        });
    });
    return `<div class="g3-folla">${strisce.map(({ y, ps }) => {
        const sx = Math.min(...ps.map(p => p.x - W * p.sc / 2)), dx = Math.max(...ps.map(p => p.x + W * p.sc / 2));
        const h = H * Math.max(...ps.map(p => p.sc));
        // dentro la striscia: prima i piu' lontani, i piedi sul fondo
        const figs = ps.slice().sort((p, q) => p.y - q.y || p.x - q.x)
            .map(p => ({ x: p.x - W * p.sc / 2 - sx, w: W * p.sc, h: H * p.sc, om: quale(p.o) }));
        const i = file.push({ w: dx - sx, h, figs }) - 1;
        return `<img class="g3-om" alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-fila="${i}" style="left:${U(sx)};top:calc(${U(y)} - ${UZ(h)});width:${U(dx - sx)};height:${UZ(h)}">`;
    }).join('')}</div>`;
}
/* DUE anelli e la loro struttura. In sezione, dal campo in fuori:
   la gradinata bassa (file da `prof` x `alza`), il corridoio
   coperto, la fascia dell'anello di sopra (cemento, vetrate dei
   palchi accese, striscia LED nel colore di casa), la gradinata
   alta piu' ripida e il bordo del tetto coi fari. Tutto e' misurato
   in (d = quanto fuori dal bordo del campo, z = quanto su).
   Piu' si va in fuori e in alto, piu' si va al buio e si sfuma
   (--buio, --op): la curva non finisce su un bordo netto, si perde
   nel nero e si capisce che continua. */
const TRIB = { file: 24, prof: 19, alza: 9, pezzo: 480, L: 58, R: 2374, T: 96, giu: 1760, raggio: 210, archi: 4,
    file2: 14, prof2: 17, alza2: 11, corridoio: 30, fascia: 48, tetto: 22 };
const ANELLI = (() => {
    const { file, prof, alza, file2, prof2, alza2, corridoio, fascia, tetto } = TRIB;
    const d1 = (file - 1) * prof, z1 = (file - 1) * alza;
    const dF = d1 + prof / 2 + 12;                  // la fronte dell'anello alto
    const zC = z1 + corridoio, z2 = zC + fascia;    // il corridoio sotto la fascia
    const d2 = dF + 6 + prof2 / 2;
    const dE = d2 + (file2 - 1) * prof2, zE = z2 + (file2 - 1) * alza2;
    return { d1, z1, dF, zC, z2, d2, dE, zE, dT: dE + prof2 / 2 + 2, zT: zE + tetto };
})();
// quanto e' al buio a distanza d dal campo
const BUIO = [[-8, 0], [ANELLI.d1, .3], [ANELLI.dF, .34], [ANELLI.dE, .82], [ANELLI.dT + 6, .9]];
const buioA = (d) => {
    for (let i = 1; i < BUIO.length; i++) if (d <= BUIO[i][0]) {
        const [a, va] = BUIO[i - 1], [b, vb] = BUIO[i];
        return va + (vb - va) * Math.max(0, (d - a) / (b - a));
    }
    return BUIO[BUIO.length - 1][1];
};
/* Una tessera di pubblico: i tifosi della galleria (omino()), con
   cartelli, sciarpe, manoni, bandierine, pompon, cappelli, popcorn,
   selfie e trombette, stretti uno accanto all'altro e un po' sfalsati
   in altezza. Ogni figura e' la sua casella 100x200 tagliata dalla
   cima del cartello ai piedi e rimpicciolita; la tessera si ripete
   lungo la fila. `righe` 2 = due file, quella dietro piu' su (l'anello
   alto, dove ogni striscia porta due gradini). */
const TIFO = {
    pose: ['cartello', 'cartello', 'sciarpa', 'sciarpa', 'manone', 'bandierina', 'applaude', 'applaude', 'esulta', 'touchdown', 'vu', 'popcorn', 'selfie', 'binocolo', 'trombetta', 'fermo', 'conserte', 'saluta'],
    teste: [null, null, null, 'berretto', 'berretto', 'cappello', 'cappello', 'cilindro', 'parrucca', 'fascia'],
    scritte: ['GO!', 'DEFENSE', '#1 FAN', 'HI MOM!', 'TD!', 'D-FENSE', 'LET\u2019S GO', 'WE BELIEVE', 'MVP'],
};
function tifoso(r, colori) {
    const uno = (arr) => arr[Math.floor(r() * arr.length)];
    const sq = uno(colori), posa = uno(TIFO.pose);
    const o = { tipo: 'tifoso', maglia: sq.maglia, seconda: sq.seconda, posa };
    const testa = uno(TIFO.teste);
    if (testa) o.capelli = testa;
    if (posa === 'cartello') { o.testo = uno(TIFO.scritte); if (r() < .35) o.fondo = sq.maglia; }
    if (r() < .1) o.scala = .8;
    return o;
}
// le figure di fronte della riserva: casella 100x200, tagliata in
// alto di 18 (la casella va da 18 a 200 = ch unita')
const CH_F = 28.56, S_F = CH_F / 182;
function riservaFronte(r, colori, n = 48, grezzo = false) {
    return Array.from({ length: n }, () => {
        const o = tifoso(r, colori);
        o.specchio = r() < .5;
        if (r() < .12) o.occhiali = r() < .6 ? 'sole' : 'vista';
        if (r() < .1) o.numero = 1 + Math.floor(r() * 99);
        return { spr: grezzo ? omino(o) : inCanvas(omino(o), 96, 192), basso: !!o.scala };
    });
}
function tesseraFolla(r, pool, righe = 1) {
    const W = 120, dz = 19, H = CH_F + (righe - 1) * dz, cw = 100 * S_F, passo = 6.6;
    const figure = [];
    for (let j = righe - 1; j >= 0; j--)
        for (let x = -cw / 2 + 2 + (j % 2) * passo / 2; x < W - 2; x += passo + (r() - .5) * 1.6) {
            if (r() < .06) continue;                           // un posto vuoto
            const f = pool[Math.floor(r() * pool.length)];
            figure.push({ j, x, dy: (r() - .5) * 2.4 + (f.basso ? 1 : 0), spr: f.spr });
        }
    // la fila dietro prima, e in ogni fila prima i piu' alti
    const pezzi = figure.sort((p, q) => q.j - p.j || p.dy - q.dy)
        .map(({ j, x, dy, spr }) => ({ spr, x, y: H - CH_F - j * dz + dy - 18 * S_F, w: cw, h: 200 * S_F }));
    return { W, H, pezzi };
}
/* Una SEZIONE della tribuna dietro la porta: un taglio verticale di
   tutto lo stadio — gradinata bassa, corridoio, fascia, gradinata alta,
   tetto — in cemento, coi tifosi di profilo (ominoLato) rivolti verso
   il campo, cioe' a destra. Viste dalla camera, le strisce lungo quei
   lati erano di taglio e la gente sembrava dipinta su un foglio; i
   tagli invece guardano la camera, e messi uno dietro l'altro fanno
   la gradinata piena. Il campo e' a destra (d = 0). Le figure sono
   allungate di un quinto in verticale: il taglio e' in piedi e la
   camera lo vede da 50 gradi, schiacciato; le strisce della curva
   invece sono inclinate verso di lei. */
/* Un taglio porta QUATTRO fette, una dietro l'altra a `passo / 4`:
   quella dietro e' disegnata piu' su di quanto la sposta la camera a
   50 gradi. Un taglio ogni 7 unita' erano 800 livelli 3D per card, e
   la scheda video non ce la faceva piu'. */
const SEZ = { tile: 6, passo: 28, fette: 4, px: 1.5, alto: 1.2 };
const S_L = 31 / 182;
function riservaLato(r, colori, n = 40, grezzo = false) {
    return Array.from({ length: n }, () => {
        const o = tifoso(r, colori);
        if (r() < .12) o.occhiali = 1;
        if (r() < .15) o.sciarpaCollo = 1;
        return grezzo ? ominoLato(o) : inCanvas(ominoLato(o), 56, 112);
    });
}
// `pools[c]`: le figure della fascia c; la fascia di una fila e' la stessa
// della striscia di fronte (due gradini per striscia, tre colori in giro)
function tesseraLato(r, pools, led) {
    // ogni tifoso pesca a caso uno dei tre colori: niente fasce
    const prendi = () => { const p = pools[Math.floor(r() * pools.length)]; return p[Math.floor(r() * p.length)]; };
    const { file, prof, alza, file2, prof2, alza2 } = TRIB, A = ANELLI;
    const su1 = SEZ.passo / SEZ.fette * Math.cos(50 * Math.PI / 180);   // quanto sale una fetta dietro
    const TW = Math.ceil(A.dT + 6 + 9 + 6), TH = Math.ceil(A.zT + 31 * SEZ.alto + 6 + su1 * (SEZ.fette - 1));
    const X = (d) => +(TW - 9 - d).toFixed(1), Y = (z) => +(TH - z).toFixed(1);
    const P = ([d, z]) => `${X(d)},${Y(z)}`;
    const ch = 31 * SEZ.alto, cw = 100 * S_L;
    // il cemento: la gradinata bassa fino al corridoio...
    const g1 = [[-8, 0]], g2 = [[A.dF, A.zC], [A.dF, A.z2]], gradini = [];
    for (let k = 0; k < file; k++) { const d = k * prof, z = k * alza; g1.push([d - prof / 2, z], [d + prof / 2, z]); gradini.push([d - prof / 2, z, d + prof / 2]); }
    g1.push([A.dF + 6, A.z1], [A.dF + 6, 0]);
    // ...e quella alta, dalla fascia al bordo del tetto
    for (let j = 0; j < file2; j++) { const d = A.d2 + j * prof2, z = A.z2 + j * alza2; g2.push([d - prof2 / 2, z], [d + prof2 / 2, z]); gradini.push([d - prof2 / 2, z, d + prof2 / 2]); }
    g2.push([A.dT, A.zE], [A.dT, A.zT], [A.dT + 6, A.zT], [A.dT + 6, A.zC]);
    const profilo = (dy) => `<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${TH}" viewBox="0 0 ${TW} ${TH}">`
        + `<defs><linearGradient id="cem" x1="0" y1="${Y(A.zT)}" x2="0" y2="${TH}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#363a42"/><stop offset=".55" stop-color="#1f2227"/><stop offset="1" stop-color="#0a0b0d"/></linearGradient></defs>`
        + `<g transform="translate(0 ${(-dy).toFixed(2)})">`
        // il corridoio: buio, con qualche luce
        + `<rect x="${X(A.dF + 6)}" y="${Y(A.zC)}" width="${(A.dF + 6 - A.d1 - prof / 2).toFixed(1)}" height="${A.zC - A.z1}" fill="#08090b"/>`
        + [.3, .7].map(t => `<circle cx="${X(A.d1 + prof / 2 + t * (A.dF - A.d1))}" cy="${Y(A.zC - 6)}" r="2" fill="#ffd9a0"/>`).join('')
        + `<polygon points="${g1.map(P).join(' ')}" fill="url(#cem)"/><polygon points="${g2.map(P).join(' ')}" fill="url(#cem)"/>`
        // il filo chiaro di ogni gradino, la striscia LED sulla fascia, i fari sul tetto
        + `<path d="${gradini.map(([a, z, b]) => `M${X(a)} ${Y(z)} H${X(b)}`).join(' ')}" stroke="#4d535d" stroke-width="1.3"/>`
        + `<path d="M${X(A.dF) - 1} ${Y(A.z2 - 5)} V${Y(A.z2 - 14)}" stroke="${led}" stroke-width="3"/>`
        + `<circle cx="${X(A.dT + 3)}" cy="${Y(A.zT) - 3}" r="3.2" fill="#fff6d8"/></g></svg>`;
    const strati = [];
    // dalla fetta dietro a quella davanti; in ogni fetta dalle file
    // alte alle basse. Due tifosi per gradino: di profilo una persona
    // e' sottile, e con uno solo da lontano si vedevano righe
    for (let f = SEZ.fette - 1; f >= 0; f--) {
        const dy = f * su1, figure = [];
        const metti = (d, z, ord, dx, c) => {
            if (r() < .07) return;                              // un posto vuoto
            figure.push({ ord, x: X(d) + (r() - .5) * dx - cw / 2, y: Y(z) - dy - ch + (r() - .5) * 1.6, spr: prendi(c) });
        };
        for (let k2 = 0; k2 < file * 2 - 1; k2++) metti(k2 / 2 * prof, k2 / 2 * alza, k2, 6, FASCIA(Math.floor(k2 / 4)));
        for (let j2 = 0; j2 < file2 * 2 - 1; j2++) metti(A.d2 + j2 / 2 * prof2, A.z2 + j2 / 2 * alza2, 100 + j2, 5, FASCIA(file / 2 + Math.floor(j2 / 4)));
        strati.push({ sfondo: profilo(dy) }, { pezzi: figure.sort((p, q) => q.ord - p.ord)
            .map(({ x, y, spr }) => ({ spr, x, y: y - 18 * S_L * SEZ.alto, w: cw, h: 200 * S_L * SEZ.alto })) });
    }
    // il buio, da destra (campo) a sinistra (fuori): fermate per la bitmap
    const scuro = BUIO.map(([d, v]) => [Math.min(1, Math.max(0, X(d) / TW)), v]).sort((a, b) => a[0] - b[0]);
    return { W: TW, H: TH, TW, TH, strati, scuro };
}
/* quale gruppo di tessere usa la striscia s: le tessere sono tutte
   miste allo stesso modo, i gruppi servono solo a non ripetere la
   stessa bitmap su file vicine */
const FASCIA = (s) => s % 3;
let nTribune = 0;
function tribune(sq) {
    const st = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
    const pz = (cls, o) => `<i class="g3-tr ${cls}" style="${st(o)}"></i>`;
    const r = semi(77);
    // in casa e' la squadra con la panchina in basso (la seconda): lo
    // stadio e' suo, i tifosi coi suoi tre colori mescolati uno per uno; gli ospiti
    // hanno il loro spicchio nell'angolo in alto a sinistra dell'anello alto
    const grigio = { maglia: '#7d8590', seconda: '#ffffff', terza: '#2b2e36' };
    const casa = sq[1] || sq[0] || grigio, ospiti = sq[0] || casa;
    const C = (maglia, seconda) => ({ maglia, seconda });
    const fasce = [[C(casa.maglia, casa.seconda)], [C(casa.seconda, casa.maglia)], [C(casa.terza || '#2b2e36', casa.maglia)]];
    const ospC = [C(ospiti.maglia, ospiti.seconda), C(ospiti.maglia, ospiti.seconda), C(ospiti.seconda, ospiti.maglia)];
    // le strisce puntano a variabili (--tf0-0..., --tg..., --ts...); le
    // riempie la bitmap della tessera quando e' pronta
    const id = `g3tr${++nTribune}`;
    const su = (nome) => (b) => document.getElementById(id)?.style.setProperty(nome, `url('${b}')`);
    const pfC = fasce.map(c => riservaFronte(r, c, 16)), pfO = riservaFronte(r, ospC, 16);
    // i tre colori in parti uguali, tifoso per tifoso (chiesto dall'utente: non a fasce)
    const misto = () => [...pfC[0], ...pfC[1], ...pfC[2]];
    const plC = fasce.map(c => riservaLato(r, c, 14));
    [0, 1, 2].forEach(c => {
        for (let i = 0; i < 3; i++) componi({ ...tesseraFolla(r, misto(c), 2), px: 6 }).then(su(`--tf${c}-${i}`));
        for (let i = 0; i < 2; i++) componi({ ...tesseraFolla(r, misto(c), 2), px: 5 }).then(su(`--tg${c}-${i}`));
    });
    for (let i = 0; i < 2; i++) componi({ ...tesseraFolla(r, pfO, 2), px: 6 }).then(su(`--tfo${i}`));
    const H2 = CH_F + 19;
    const A = ANELLI;
    const { file, prof, alza, file2, prof2, alza2, pezzo, L, R, T, giu, raggio, archi } = TRIB;
    const LEAN = 38;
    const cS = { x: L + raggio, y: T + raggio }, cD = { x: R - raggio, y: T + raggio };
    let h = '', n = 0;
    const f2 = (v) => (+v).toFixed(2);
    // la U a distanza d dal campo, a tratti, in senso orario: angolo,
    // lato lungo, angolo (i lati dietro le porte sono le sezioni).
    // `npA` fissa i tratti di ogni angolo, per accoppiare due U
    const percorso = (d, npA) => {
        const rr = raggio + d, tratti = [];
        const arco = (c, a0, a1) => {
            const pt = (a) => ({ x: c.x + rr * Math.cos(a * Math.PI / 180), y: c.y + rr * Math.sin(a * Math.PI / 180) });
            const np = npA || archi + Math.round(rr / 200);
            for (let i = 0; i < np; i++) tratti.push([pt(a0 + (a1 - a0) * i / np), pt(a0 + (a1 - a0) * (i + 1) / np), c === cS ? 'S' : 'D']);
        };
        arco(cS, 180, 270);
        const np = Math.max(1, Math.round((cD.x - cS.x) / pezzo));
        for (let i = 0; i < np; i++) tratti.push([{ x: cS.x + (cD.x - cS.x) * i / np, y: T - d }, { x: cS.x + (cD.x - cS.x) * (i + 1) / np, y: T - d }]);
        arco(cD, 270, 360);
        return tratti;
    };
    const geo = (p, q) => ({ lung: Math.hypot(q.x - p.x, q.y - p.y), ang: f2(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI) });
    // una fila di gente: strisce in piedi, inclinate all'indietro come
    // chi sta in gradinata, rivolte al campo (a destra del verso)
    // Negli ANGOLI le strisce non seguono l'arco: girate di sbieco la
    // camera le vedeva schiacciate, si capiva che erano fogli. Lì ogni
    // pezzo guarda la camera (come il lato lungo), messo a scaletta
    // lungo la curva, largo almeno quanto due o tre tifosi
    // Dove la curva scende quasi dritta verso le porte, i pezzi rivolti
    // alla camera lasciavano fra un gradino e l'altro piu' cemento che
    // gente (i "settori vuoti" negli angoli). Ora ogni pezzo e' girato a
    // META' verso la curva: copre meta' della profondita' del suo tratto,
    // e si vede ancora quasi di fronte (a 45 gradi al massimo, non di
    // taglio come quando seguiva l'arco). Il resto lo copre la gente
    // inclinata all'indietro (~29 unita'); dove non basta il tratto si
    // spezza. Pezzi fitti a camera piena erano 1500 livelli: troppi.
    const PASSO_A = 54, GIRO_A = .5;
    const fila = (d, z, alta, img, buio, op = 1) => percorso(d, archi + 3 + Math.round((raggio + d) / 160)).forEach(([p, q, arco]) => {
        const pezzi = [];
        if (arco) {
            const m = Math.max(1, Math.ceil(Math.abs(q.y - p.y) / PASSO_A));
            const t = Math.atan2(q.y - p.y, q.x - p.x), a = t * GIRO_A;
            const lung = Math.hypot(q.x - p.x, q.y - p.y) / m * Math.cos(t - a) + 4;
            for (let k = 0; k < m; k++) {
                const xm = p.x + (q.x - p.x) * (k + .5) / m, ym = p.y + (q.y - p.y) * (k + .5) / m;
                // l'origine e' il capo sinistro del pezzo: dal centro mezzo pezzo indietro lungo `a`
                pezzi.push([xm - Math.cos(a) * lung / 2, ym - Math.sin(a) * lung / 2, lung, f2(a * 180 / Math.PI)]);
            }
        } else { const g = geo(p, q); pezzi.push([p.x, p.y, g.lung, g.ang]); }
        pezzi.forEach(([x0, y0, lung, ang]) => {
            n++;
            h += pz('g3-tr-fila', { left: U(x0), top: `calc(${U(y0)} - ${UZ(alta)})`, width: U(lung + .6), height: UZ(alta), 'transform-origin': '0 100%',
                transform: `translateZ(${UZ(z)}) rotateZ(${ang}deg) rotateX(${LEAN - 90}deg)`, 'background-image': img(n, arco),
                'background-size': `${U(120)} 100%`, 'background-position': `${U(-((n * 31 + Math.round(z) * 7) % 120))} 0`, '--buio': f2(buio), '--op': f2(op) });
        });
    });
    // un muro in piedi lungo la U, da z0 a z1
    const muro = (d, z0, z1, cls, buio) => { let s = 0; percorso(d).forEach(([p, q]) => {
        const { lung, ang } = geo(p, q);
        h += pz(`g3-tr-muro ${cls}`, { left: U(p.x), top: `calc(${U(p.y)} - ${UZ(z1 - z0)})`, width: U(lung + .6), height: UZ(z1 - z0), 'transform-origin': '0 100%',
            transform: `translateZ(${UZ(z0)}) rotateZ(${ang}deg) rotateX(-90deg)`, '--buio': f2(buio), '--led': casa.maglia, '--sx': U(s) });
        s += lung;
    }); };
    // la gradinata di cemento sotto la gente: un piano inclinato da
    // (dA, zA) a (dB, zB), a trapezio negli angoli (fuori e' piu' largo)
    const rampa = (dA, zA, dB, zB, gradino) => {
        const s = Math.atan2(zB - zA, dB - dA) * 180 / Math.PI, H = Math.hypot(dB - dA, zB - zA);
        const fuori = percorso(dB, 8);
        percorso(dA, 8).forEach(([p, q], i) => {
            const [p2, q2] = fuori[i], Li = Math.hypot(q.x - p.x, q.y - p.y), Lo = Math.hypot(q2.x - p2.x, q2.y - p2.y);
            const { ang } = geo(p, q), lato = (Lo - Li) / 2 / Lo * 100;
            h += pz('g3-tr-rampa', { left: `calc(${U((p.x + q.x) / 2)} - ${U(Lo / 2 + .3)})`, top: `calc(${U((p.y + q.y) / 2)} - ${UZ(H)})`, width: U(Lo + .6), height: UZ(H),
                'transform-origin': '50% 100%', transform: `translateZ(${UZ(zA)}) rotateZ(${ang}deg) rotateX(${f2(-s)}deg)`,
                'clip-path': lato > .05 ? `polygon(${f2(lato)}% 100%, ${f2(100 - lato)}% 100%, 100% 0, 0 0)` : 'none',
                '--gr': UZ(gradino), '--b0': f2(buioA(dA)), '--b1': f2(buioA(dB)) });
        });
    };
    // anello basso: il cemento, poi una fila per gradino
    rampa(-6, 0, A.d1 + prof / 2, A.z1 + alza / 2, Math.hypot(prof, alza));
    // una striscia ogni due gradini (due file per tessera)
    for (let k = 0; k < file; k += 2) fila(k * prof, k * alza, H2, (m) => `var(--tf${FASCIA(k / 2)}-${(m * 2 + k) % 3})`, buioA(k * prof));
    // il corridoio coperto (in fondo, buio) e la fascia davanti all'anello alto
    muro(A.dF + 5, A.z1, A.zC, 'g3-tr-corr', buioA(A.dF));
    muro(A.dF, A.zC, A.z2 + 3, 'g3-tr-fascia', buioA(A.dF) * .6);
    // anello alto: piu' ripido, una striscia ogni due gradini; le
    // ultime file si sfumano nel nero
    rampa(A.d2 - prof2 / 2, A.z2 - alza2 / 2, A.dE + prof2 / 2, A.zE + alza2 / 2, Math.hypot(prof2, alza2));
    for (let j = 0; j < file2; j += 2) {
        const d = A.d2 + j * prof2, op = j < file2 - 7 ? 1 : 1 - (j - (file2 - 7)) / 8 * .7;
        // il settore ospiti: anello alto, angolo in alto a sinistra
        fila(d, A.z2 + j * alza2, H2, (m, arco) => arco === 'S' ? `var(--tfo${m % 2})` : `var(--tg${FASCIA(file / 2 + j / 2)}-${m % 2})`, buioA(d), op);
    }
    muro(A.dT, A.zE, A.zT, 'g3-tr-tetto', .55);
    // dietro le porte: un taglio ogni `passo`, dal fondo dell'angolo
    // fino al lato vicino; a destra lo stesso taglio specchiato. Verso
    // la camera, oltre il fondo campo, i tagli si sfumano
    const lato = Array.from({ length: SEZ.tile }, () => tesseraLato(r, plC, casa.maglia));
    const { TW, TH } = lato[0];
    // dove tagliare in altezza: l'anello alto comincia alla fascia, il
    // basso finisce sopra il corridoio (con la gente e le fette dietro)
    const su1 = SEZ.passo / SEZ.fette * Math.cos(50 * Math.PI / 180);
    const ALTO0 = A.zC - 2, BASSO1 = Math.min(TH, A.zC + 4 + su1 * (SEZ.fette - 1));
    lato.forEach((t, i) => componi({ ...t, px: SEZ.px }).then(su(`--ts${i}`)));
    let i = 0;
    for (let y = cS.y + 4; y <= giu; y += SEZ.passo + (r() - .5) * 2, i++) {
        const op = y < 1470 ? 1 : 1 - (y - 1470) / (giu - 1470);
        if (op < .2) break;                           // quasi invisibili: non valgono un livello
        // ogni taglio in due pezzi (anello alto e anello basso), divisi
        // ESATTAMENTE sulla fascia: li' passa il muro della striscia LED,
        // che cosi' li tocca senza attraversarli. Un piano che ne taglia
        // altri costringe il browser a spezzarli tutti, e con duecento
        // tagli lo stadio usciva a buchi. Serve anche al velo, che prende
        // solo il pezzo sotto una scritta
        const img = (s) => `var(--ts${(i * 3 + s * 5 + Math.floor(r() * 3)) % SEZ.tile})`;
        // Ogni pezzo e' anche RITAGLIATO in altezza sul suo anello: la
        // tessera intera e' alta quanto lo stadio, e sotto l'anello alto
        // e sopra quello basso era trasparente. I tagli erano l'80% della
        // memoria video: cosi' si dimezza
        const taglio = TW - 9 - A.dF;                 // la fascia, in coordinate della tessera
        [[L - TW + 9, 1, 0], [R - 9, -1, 1]].forEach(([x, sx, s]) => {
            const tela = img(s);
            // [a, b] in larghezza, [z0, z1] in altezza (da terra)
            [[0, taglio, ALTO0, TH], [taglio, TW, 0, BASSO1]].forEach(([a, b, z0, z1]) => {
                // a destra la tessera e' specchiata: il tratto [a, b] cade in [TW - b, TW - a]
                const x0 = sx > 0 ? x + a : x + TW - b;
                h += pz('g3-tr-sez', { left: U(x0), top: `calc(${U(y)} - ${UZ(z1 - z0)})`, width: U(b - a), height: UZ(z1 - z0), 'transform-origin': '50% 100%',
                    transform: `translateZ(${UZ(z0)}) rotateX(-90deg)${sx < 0 ? ' scaleX(-1)' : ''}`, 'background-image': tela,
                    'background-size': `${U(TW)} ${UZ(TH)}`, 'background-position': `${U(-a)} ${UZ(-(TH - z1))}`, '--op': f2(op) });
            });
        });
    }
    /* La fascia con la striscia LED continua anche dietro le porte:
       un muro lungo ogni lato, dove il taglio delle sezioni ha la sua
       fascia di profilo. Il nastro prosegue da quello dell'angolo
       (a sinistra arriva dal basso, a destra riparte dove finisce la U).
       Verso la camera si sfuma con le sezioni. */
    {
        const d = A.dF, z0 = A.zC, H = A.z2 + 3 - A.zC;
        const tot = percorso(d).reduce((s, [p, q]) => s + geo(p, q).lung, 0);
        const y0 = cS.y, np = Math.ceil((giu - y0) / 240), pl = (giu - y0) / np;
        for (let i = 0; i < np; i++) {
            const ya = y0 + i * pl, ym = ya + pl / 2;
            const op = ym < 1470 ? 1 : Math.max(.08, 1 - (ym - 1470) / (giu - 1470));
            const comune = { width: U(pl + .6), height: UZ(H), 'transform-origin': '0 100%', '--buio': f2(buioA(d) * .6), '--led': casa.maglia, '--op': f2(op) };
            h += pz('g3-tr-muro g3-tr-fascia', { ...comune, left: U(L - d), top: `calc(${U(ya + pl)} - ${UZ(H)})`,
                transform: `translateZ(${UZ(z0)}) rotateZ(-90deg) rotateX(-90deg)`, '--sx': U(-(ya + pl - y0)) });
            h += pz('g3-tr-muro g3-tr-fascia', { ...comune, left: U(R + d), top: `calc(${U(ya)} - ${UZ(H)})`,
                transform: `translateZ(${UZ(z0)}) rotateZ(90deg) rotateX(-90deg)`, '--sx': U(tot + ya - y0) });
        }
    }
    // a coreografia spenta i piani dei cartelli non si montano nemmeno
    const pzM = COREOGRAFIA ? pz : () => '';
    /* I cartelli: un piano sopra le teste, inclinato come la gradinata
       bassa, sul lato lungo (a pezzi, per l'onda) e sulle due curve.
       Restano nascosti: li accende alzaCartelli(). */
    const OFF = 30, mA = -6, mB = A.d1 + prof / 2, zB = A.z1 + alza / 2;
    const sM = Math.atan2(zB, mB - mA) * 180 / Math.PI, HM = Math.hypot(mB - mA, zB);
    /* sul lato lungo il tabellone copre le file alte: i cartelli li
       alzano solo le prime file, quelle che si vedono fra lui e il campo */
    const FT = .36, HT = HM * FT;
    const Wt = cD.x - cS.x, npM = Math.max(1, Math.round(Wt / pezzo));
    for (let i = 0; i < npM; i++) {
        const x0 = cS.x + Wt * i / npM;
        h += pzM('g3-mos g3-mos-top', { left: U(x0), top: `calc(${U(T - mA)} - ${UZ(HT)})`, width: U(Wt / npM + .6), height: UZ(HT), 'transform-origin': '50% 100%',
            transform: `translateZ(${UZ(OFF)}) rotateX(${f2(-sM)}deg)`, 'background-size': `${U(Wt)} 100%`, 'background-position': `${U(-(x0 - cS.x))} 0`, '--rit': `${(i * .16).toFixed(2)}s` });
    }
    const yA = cS.y + 10, yB = 1470;
    h += pzM('g3-mos g3-mos-sx', { left: `calc(${U(L - mA)} - ${UZ(HM)})`, top: U(yA), width: UZ(HM), height: U(yB - yA), 'transform-origin': '100% 50%',
        transform: `translateZ(${UZ(OFF + 10)}) rotateY(${f2(sM)}deg)`, '--rit': '.3s' });
    h += pzM('g3-mos g3-mos-dx', { left: U(R + mA), top: U(yA), width: UZ(HM), height: U(yB - yA), 'transform-origin': '0 50%',
        transform: `translateZ(${UZ(OFF + 10)}) rotateY(${f2(-sM)}deg)`, '--rit': '.3s' });
    /* negli angoli cartelli monocolore: trapezi sopra la gradinata
       bassa, come i pezzi della rampa, che si accendono a onda lungo
       la curva. Sono pochi piani a parte: scambiare i cartelli sulle
       centinaia di pezzi di gente faceva ridisegnare tutto lo stadio */
    const fuoriM = percorso(mB, 8);
    percorso(mA, 8).forEach(([p, q, arco], i) => {
        if (!arco) return;
        const [p2, q2] = fuoriM[i], Lo = Math.hypot(q2.x - p2.x, q2.y - p2.y), Li = Math.hypot(q.x - p.x, q.y - p.y);
        const lato = (Lo - Li) / 2 / Lo * 100, k = arco === 'S' ? 7 - i : i - (fuoriM.length - 8);
        h += pzM('g3-mos g3-mos-arco', { left: `calc(${U((p.x + q.x) / 2)} - ${U(Lo / 2 + .3)})`, top: `calc(${U((p.y + q.y) / 2)} - ${UZ(HM)})`, width: U(Lo + .6), height: UZ(HM),
            'transform-origin': '50% 100%', transform: `translateZ(${UZ(OFF)}) rotateZ(${geo(p, q).ang}deg) rotateX(${f2(-sM)}deg)`,
            'clip-path': `polygon(${f2(lato)}% 100%, ${f2(100 - lato)}% 100%, 100% 0, 0 0)`,
            'background-size': `${U(120)} ${UZ(HM / file * 2)}`, '--rit': `${(.3 + k * .12).toFixed(2)}s` });
    });
    MOS.top = [Math.round(Wt / 6.6), Math.round(file * FT)]; MOS.lato = [Math.round((yB - yA) / 7), file];
    return `<div class="g3-tribune" id="${id}">${h}</div>`;
}
// quanti cartoncini per lato: [lungo il lato, file]
const MOS = { top: [296, 24], lato: [166, 24] };
/* Alza i cartelli del disegno `idDis` sulla card del campo f: lo fa
   la squadra di casa (la panchina in basso). I tre disegni (lato
   lungo, curva sinistra e destra) si fanno al volo; la curva
   sinistra si legge dal basso in alto, la destra dall'alto in basso,
   come le scritte delle due end zone. */
async function alzaCartelli(f, idDis) {
    const tr = f.querySelector('.g3-tribune');
    const key = f._casa;
    if (!tr || !key) return;
    const d = CARTELLI.find(c => c.id === idDis) || CARTELLI[0];
    await document.fonts?.load(`20px "Archivo Black"`).catch(() => { });
    const S = await squadraCartelli(key, await PAL);
    const top = mosaico(d, S, ...MOS.top);
    const fascia = mosaico(d, S, ...MOS.lato);
    const ruota = (verso) => {
        const c = document.createElement('canvas');
        c.width = fascia.height; c.height = fascia.width;
        const cx = c.getContext('2d');
        if (verso < 0) { cx.translate(0, c.height); cx.rotate(-Math.PI / 2); }
        else { cx.translate(c.width, 0); cx.rotate(Math.PI / 2); }
        cx.drawImage(fascia, 0, 0);
        return c;
    };
    const [uT, uS, uD] = await Promise.all([inBlob(top), inBlob(ruota(-1)), inBlob(ruota(1))]);
    tr.style.setProperty('--mos-top', `url('${uT}')`);
    tr.style.setProperty('--mos-sx', `url('${uS}')`);
    tr.style.setProperty('--mos-dx', `url('${uD}')`);
    // negli angoli cartoncini tutti nel colore della squadra
    const mono = mosaico({ disegna: (cx, W, H) => rett(cx, S.c1, 0, 0, W, H) }, S, 18, 2);
    tr.style.setProperty('--mono', `url('${await inBlob(mono)}')`);
    tr.classList.remove('g3-alza');
    void tr.offsetWidth;
    tr.classList.add('g3-alza');
}
/* La striscia LED: nomi (nel colore leggibile della squadra) e
   punteggio, letti dal tabellone della card; si rifa' quando cambia */
async function nastro(f) {
    const card = f.closest('.matchup-card'), tr = f.querySelector('.g3-tribune');
    if (!card || (!tr && !f._gl)) return;
    const pal = await PAL;
    const nomi = [...card.querySelectorAll('.tbl-t')].map(n => n.dataset.nome.toUpperCase());
    const punti = [...card.querySelectorAll('.tbl-sc')].map(n => n.textContent.trim());
    const col = nomi.map(n => { const k = pal && Object.keys(pal).find(k => n.toLowerCase().includes(k)); return k ? pal[k].bright : '#ffffff'; });
    const firma = nomi.join('|') + punti.join('|');
    if (f._nastro === firma) return;
    barraPartite();
    if (f._vuoto || f._riemp < .5) return;   // stadio chiuso: la striscia LED resta spenta
    f._nastro = firma;
    const pezzi = [];
    for (let g = 0; g < 2; g++) nomi.forEach((n, i) => pezzi.push({ t: `  ${n} `, c: col[i] }, { t: `${punti[i] || ''}  `, c: '#ffffff' }, { t: i ? ' ◆ TOPINA LEAGUE ◆' : ' —', c: '#ffb020' }));
    const img = nastroLed(pezzi);
    if (f._gl) nastroGL(f, img);
    if (tr) tr.style.setProperty('--nastro', `url('${await inBlob(img)}')`);
}
/* i veli si rifanno su TUTTE le card a layout fermo: ogni adatta()
   cambia l'altezza di una card e sposta quelle sotto, e a fine intro le
   transizioni non sono ancora finite. Uno solo, poco dopo l'ultima
   misura. */
let tVeli = [];
function programmaVeli() {
    tVeli.forEach(clearTimeout);
    const tutti = () => document.querySelectorAll('.matchup-field-horizontal.gc3d-on').forEach(trasparenze);
    // due passate: subito dopo la misura e quando la pagina si e' fermata
    tVeli = [setTimeout(tutti, 350), setTimeout(tutti, 2000)];
}
// anche quando la pagina si assesta da sola (foto delle panchine,
// font, card che cambiano altezza): basta che una card si muova
const osservaVeli = new ResizeObserver(programmaVeli);
document.fonts?.ready.then(programmaVeli);
/* le file che coprono una scritta si fanno trasparenti */
function trasparenze(f) {
    const card = f.closest('.matchup-card');
    if (!card) return;
    // i tabelloni e le panchine di TUTTE le card (la curva di una
    // partita sale fin sulla card di sopra) e le scritte della pagina
    // (titolo verticale della sezione, scelta di giornata): sopra di
    // loro la tribuna si vede appena
    const scritte = [...document.querySelectorAll('.field-bottom-row')]
        .map(e => e.getBoundingClientRect()).filter(q => q.width);
    if (f._gl) { f._gl.veli = scritte; disegnaFolla(f); }
    f.querySelectorAll('.g3-tr').forEach(el => {
        const q = el.getBoundingClientRect();
        // l'elemento e' largo quanto il settore: conta la parte sopra la scritta
        const copre = scritte.some(s => q.left < s.right && q.right > s.left && q.top < s.bottom && q.bottom > s.top);
        el.classList.toggle('g3-tr--velo', copre);
    });
}

/* ===================== La folla in un canvas solo =====================
   Lo stadio non e' piu' fatto di piani CSS (erano 1400 livelli per
   card, la scheda video finiva la memoria e lasciava dei buchi): e'
   UN canvas WebGL dietro al campo. Ci sono le gradinate vere (pedate,
   alzate, corridoio, fascia con la striscia LED, bordo del tetto) e
   un tifoso per posto, disegnato come un cartoncino sempre rivolto
   alla camera: di fronte sul lato lungo e nelle curve, di profilo sui
   lati dietro le porte. Tutte le figure stanno in un'unica immagine
   (atlante) e la scheda video le disegna tutte in un colpo.
   La camera e' quella del campo: si legge la matrice CSS del piano
   (getComputedStyle(...).transform) e la si applica uguale, quindi il
   canvas segue tilt, distanza, zoom e l'intro senza conti a parte.
   Senza WebGL2 resta lo stadio a piani CSS (tribune()). */
const GL_OK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
const CELLA = [64, 128];                      // casella di una figura nell'atlante
/* Le file del disegno dei cartelli sulla tribuna di fronte: tutte e
   due gli anelli, dalla prima fila del basso all'ultima dell'alto, e
   in mezzo il corridoio con la fascia LED (a schermo e' alto come ~4
   file: li' il disegno c'e' ma non lo tiene in mano nessuno). Gran
   parte dell'anello basso sta sotto al tabellone, ed e' voluto: il
   disegno e' quello di tutta la tribuna, non della parte che si vede. */
const FILE_CRT = { gap: 4, tot: TRIB.file + 4 + TRIB.file2 };
// le stazioni lungo la U, uguali per tutte le distanze: cosi' i bordi
// di una pedata (dentro e fuori) hanno gli stessi punti
const STAZIONI = (() => {
    const { L, R, T, giu, raggio } = TRIB, yS = T + raggio, st = [];
    for (let y = giu; y > yS; y -= 80) st.push({ k: 'sx', y });
    for (let i = 0; i <= 18; i++) st.push({ k: 'S', a: 180 + 90 * i / 18 });
    const x0 = L + raggio, x1 = R - raggio, nT = Math.ceil((x1 - x0) / 160);
    for (let i = 1; i < nT; i++) st.push({ k: 'top', x: x0 + (x1 - x0) * i / nT });
    for (let i = 0; i <= 18; i++) st.push({ k: 'D', a: 270 + 90 * i / 18 });
    for (let y = yS + 80; y <= giu; y += 80) st.push({ k: 'dx', y });
    if (st[st.length - 1].y !== giu) st.push({ k: 'dx', y: giu });
    return st;
})();
/* Gli SPALTI di ogni squadra, presi dai loro stadi (chiesto dall'utente,
   2026-12-28): quanti gradoni, cosa c'e' fra l'uno e l'altro, che pianta.
   Comanda la squadra di casa. Per tutti le file sono 38 con uno stacco dopo
   la 24a: li' sta la striscia col punteggio, e li' il disegno dei cartelli
   ha il suo vuoto (FILE_CRT.gap). Negli altri stacchi la striscia porta il
   nome della squadra.
   stacco: `vuoto` = il corridoio buio sotto la striscia, `palchi` = al suo
   posto una fila di box illuminati (`piani` = quanti, uno sull'altro).
   I primi ~16 di altezza li coprono le teste dell'ultima fila.
   gradone: `testa` = manca dietro le porte, e li' c'e' una vetrata accesa
   ('vetri') o il bordo del tetto ('tetto'); `cala` = di quanto e' piu'
   basso dietro le porte. */
const PROFILI = {
    // tre gradoni in una conca ovale
    capi: { pianta: 'ovale',
        gradoni: [{ n: 12, prof: 19, alza: 8 }, { n: 12, prof: 18, alza: 10 }, { n: 14, prof: 17, alza: 11.5 }],
        stacchi: [{ vuoto: 26, fascia: 26 }, { vuoto: 28, fascia: 46 }] },
    // tre gradoni sui lati lunghi, due dietro le porte e sopra la parete di vetro
    lasers: { pianta: 'tonda',
        gradoni: [{ n: 12, prof: 19, alza: 8 }, { n: 12, prof: 18, alza: 10 }, { n: 14, prof: 17, alza: 11.5, testa: 'vetri' }],
        stacchi: [{ vuoto: 26, fascia: 26 }, { vuoto: 28, fascia: 46 }] },
    // cinque piani a lati dritti e angoli tagliati, coi palchi rossi in mezzo
    oscurus: { pianta: 'quadra', luce: '#ff2436',
        gradoni: [{ n: 8, prof: 19, alza: 7 }, { n: 8, prof: 18, alza: 7.5 }, { n: 8, prof: 18, alza: 8 }, { n: 7, prof: 17, alza: 9 }, { n: 7, prof: 17, alza: 10, testa: 'tetto' }],
        stacchi: [{ palchi: 36, piani: 1, fascia: 20 }, { palchi: 36, piani: 1, fascia: 20 }, { palchi: 38, piani: 1, fascia: 42 }, { palchi: 38, piani: 1, fascia: 20 }] },
    // gradinata bassa, il club, due piani di box bianchi e l'ultimo gradone piu' basso in testa
    sommo: { pianta: 'tonda', luce: '#fff4dc',
        gradoni: [{ n: 16, prof: 19, alza: 8 }, { n: 8, prof: 18, alza: 10 }, { n: 14, prof: 17, alza: 11, cala: 34 }],
        stacchi: [{ vuoto: 26, fascia: 26 }, { palchi: 84, piani: 2, fascia: 44 }] },
};
// lo stadio generico, due gradoni: il campo neutro del Super Bowl
const DUE_ANELLI = { pianta: 'tonda',
    gradoni: [{ n: TRIB.file, prof: TRIB.prof, alza: TRIB.alza }, { n: TRIB.file2, prof: TRIB.prof2, alza: TRIB.alza2 }],
    stacchi: [{ vuoto: TRIB.corridoio, fascia: TRIB.fascia }] };
const profili = {};
// le misure di uno stadio: di ogni gradone la prima fila (d0, z0) e l'ultima (d1, z1), di ogni
// stacco la fronte dF, il soffitto del corridoio zC e la cima della striscia z2
function profiloDi(key) {
    if (profili[key]) return profili[key];
    const { gradoni, stacchi, ...altro } = PROFILI[key] || DUE_ANELLI, G = [], K = [];
    let d0 = 0, z0 = 0, riga = 0;
    gradoni.forEach((g, i) => {
        const d1 = d0 + (g.n - 1) * g.prof, z1 = z0 + (g.n - 1) * g.alza;
        G.push({ ...g, d0, z0, d1, z1, riga });
        riga += g.n;
        const k = stacchi[i];
        if (!k) return;
        const dF = d1 + g.prof / 2 + 12, zC = z1 + (k.palchi || k.vuoto), z2 = zC + k.fascia;
        K.push({ ...k, dF, z1, zC, z2, punti: riga === TRIB.file });
        d0 = dF + 6 + gradoni[i + 1].prof / 2; z0 = z2;
    });
    const u = G[G.length - 1], pk = K.find(k => k.punti), dT = u.d1 + u.prof / 2 + 2;
    const buio = [[-8, 0], [pk.dF - 12, .3], [pk.dF, .34], [u.d1, .82], [dT + 6, .9]];
    const buioA = (d) => {
        for (let i = 1; i < buio.length; i++) if (d <= buio[i][0]) {
            const [a, va] = buio[i - 1], [b, vb] = buio[i];
            return va + (vb - va) * Math.max(0, (d - a) / (b - a));
        }
        return buio[buio.length - 1][1];
    };
    return profili[key] = { ...altro, gradoni: G, stacchi: K, buioA, dT, zE: u.z1, zT: u.z1 + TRIB.tetto, hF: pk.fascia + 3 };
}
// quanto una stazione sta dietro le porte: 0 sul lato lungo, 1 in testa
const inTesta = (st) => st.k === 'top' ? 0 : st.k === 'S' ? (270 - st.a) / 90 : st.k === 'D' ? (st.a - 270) / 90 : 1;
/* il punto della stazione a distanza d dal campo. Il bordo interno e'
   uguale per tutti (il campo ha gli angoli tondi); la pianta della
   squadra viene fuori allontanandosi: i lati si gonfiano (ovale) o gli
   angoli si aprono in uno smusso (quadra) */
function puntoU(st, d, pianta) {
    const { L, R, T, raggio, giu } = TRIB, yS = T + raggio;
    const v = Math.min(1, Math.max(0, d / 300)), forma = v * v * (3 - 2 * v);
    const gonfia = (q) => pianta === 'ovale' ? forma * (1 - q * q) ** 2 : 0;   // q: -1..1 lungo il lato
    if (st.k === 'sx' || st.k === 'dx') {
        const g = 70 * gonfia(Math.min(1, Math.abs((st.y - yS) / (giu - yS) * 2 - 1)));
        return { x: st.k === 'sx' ? L - d - g : R + d + g, y: st.y };
    }
    if (st.k === 'top') return { x: st.x, y: T - d - 90 * gonfia((st.x - (L + R) / 2) / ((R - L) / 2 - raggio)) };
    const c = st.k === 'S' ? { x: L + raggio, y: yS } : { x: R - raggio, y: yS }, a = st.a * Math.PI / 180;
    const co = Math.cos(a), si = Math.sin(a), A = Math.abs(co), B = Math.abs(si);
    const q = pianta === 'quadra' ? 1 + forma * (Math.min(1 / Math.max(A, B), 1.62 / (A + B)) - 1) : 1, rr = (raggio + d) * q;
    return { x: c.x + rr * co, y: c.y + rr * si };
}
// verso la camera i lati si perdono nel nero
const sfumaY = (y) => y < 1470 ? 1 : Math.max(0, 1 - (y - 1470) / (TRIB.giu - 1470));

const VS_STR = `#version 300 es
    uniform mat4 uM; uniform vec2 uO; uniform vec2 uU; uniform vec2 uOff; uniform vec2 uSize;
    in vec3 aPos; in vec3 aCol; in vec4 aInfo;
    out vec3 vCol; out vec4 vInfo;
    void main() {
        vec4 c = uM * vec4(aPos.x * uU.x - uO.x, aPos.y * uU.x - uO.y, aPos.z * uU.y, 1.0);
        vec2 s = uO + c.xy / c.w;
        vec2 n = (s - uOff) / uSize * 2.0 - 1.0;
        gl_Position = vec4(n.x, -n.y, clamp((c.w - 0.2) / 4.0, 0.0, 1.0) * 2.0 - 1.0, 1.0);
        vCol = aCol; vInfo = aInfo;
    }`;
// materiali: 0 cemento, 1 corridoio, 2 striscia col punteggio, 3 bordo del tetto,
// 4 palchi illuminati (vz conta i piani), 5 parete di vetro, 6 striscia col nome
const FS_STR = (A) => `#version 300 es
    precision highp float;
    uniform sampler2D uNastro; uniform float uNastroW; uniform sampler2D uNome; uniform float uNomeW; uniform vec3 uLed; uniform vec3 uPal; uniform vec4 uVeli[6]; uniform int uNVeli; uniform float uChiaro;
    in vec3 vCol; in vec4 vInfo; out vec4 o;
    vec3 luce(vec3 c, float l) { return uChiaro > .5 ? mix(c, vec3(1.0), 1.0 - l) : c * l; }
    float veli() { for (int i = 0; i < 6; i++) { if (i >= uNVeli) break; vec4 r = uVeli[i];
        if (gl_FragCoord.x > r.x && gl_FragCoord.x < r.z && gl_FragCoord.y > r.y && gl_FragCoord.y < r.w) return .16; } return 1.0; }
    float luci(float s, float vz, float passo, float y0, float r) { vec2 q = vec2((fract(s / passo) - .5) * passo, vz - y0); return smoothstep(r, r * .45, length(q)); }
    float caso(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
        float m = vInfo.x, s = vInfo.y, vz = vInfo.z, lu = vInfo.w;
        vec3 c = vCol;
        if (m > .5 && m < 1.5) {
            c = mix(vec3(.03, .035, .045), vec3(.07, .08, .095), vz / ${A.hC.toFixed(1)});
            c = mix(c, vec3(1., .85, .63), .85 * luci(s, vz, 60., ${(A.hC * .18).toFixed(2)}, 3.5));
        } else if (m > 1.5 && m < 2.5) {
            float v = vz / ${A.hF.toFixed(1)};
            c = mix(vec3(.18, .196, .224), vec3(.10, .11, .13), v);
            if (v > .07 && v < .16) c = uLed;
            if (v > .39 && v < .81) c = texture(uNastro, vec2(s / uNastroW, (v - .39) / .42)).rgb;
            if (v > .94) c *= .4;
        } else if (m > 5.5) {
            float v = vz;
            c = v > .1 && v < .9 ? texture(uNome, vec2(s / uNomeW, (v - .1) / .8)).rgb : uLed * .45;
        } else if (m > 4.5) {
            // i vetri: telai scuri, e dietro stanze accese o quasi spente
            vec2 q = vec2(s / 24., vz / 17.), n = floor(q), g = fract(q);
            float l = caso(n), t = step(.09, g.x) * step(.12, g.y);
            c = mix(vec3(.05, .055, .065), vec3(1., .86, .62) * (.28 + .72 * l * l) * (.8 + .2 * g.y), t);
        } else if (m > 3.5) {
            // i palchi: il soffitto acceso, la gente in controluce, i divisori
            float n = floor(vz), v = fract(vz); vec2 q = vec2(s / 52., n); float g = fract(q.x);
            c = uPal * (.5 + .4 * caso(floor(q))) * mix(1.05, .5, v);
            float p = fract(s / 8.5), h = .52 + .2 * caso(vec2(floor(s / 8.5), n));
            if (v > h && abs(p - .5) < .34 && caso(vec2(floor(s / 8.5), n + 7.)) > .3) c *= .22;
            if (v < .1) c = mix(uPal, vec3(1.), .35);
            if (g < .05) c *= .3;
            if (v > .9) c = vec3(.09, .095, .11);
        } else if (m > 2.5) {
            c = mix(vec3(.114, .125, .149), vec3(.05, .055, .067), vz / ${A.hT.toFixed(1)});
            c = mix(c, vec3(1., .965, .85), luci(s, vz, 46., ${(A.hT * .3).toFixed(2)}, 4.));
        }
        float a = veli();
        o = vec4(luce(c, lu) * a, a);
    }`;
const VS_TIF = `#version 300 es
    uniform mat4 uM; uniform vec2 uO; uniform vec2 uU; uniform vec2 uOff; uniform vec2 uSize; uniform float uK;
    in vec2 aAngolo; in vec3 aPos; in vec4 aUV; in vec2 aDim; in vec2 aLuce;
    out vec2 vUV; out float vLuce;
    void main() {
        vec4 c = uM * vec4(aPos.x * uU.x - uO.x, aPos.y * uU.x - uO.y, aPos.z * uU.y, 1.0);
        vec2 s = uO + c.xy / c.w;
        float k = uU.x * uK / c.w;                  // pixel per unita' a quella distanza
        s += vec2(aAngolo.x * aDim.x, -aAngolo.y * aDim.y) * k;
        vec2 n = (s - uOff) / uSize * 2.0 - 1.0;
        gl_Position = vec4(n.x, -n.y, clamp((c.w - 0.2) / 4.0, 0.0, 1.0) * 2.0 - 1.0, 1.0);
        float u = aLuce.y > .5 ? .5 - aAngolo.x : aAngolo.x + .5;
        vUV = vec2(mix(aUV.x, aUV.z, u), mix(aUV.w, aUV.y, aAngolo.y));
        vLuce = aLuce.x;
    }`;
const FS_TIF = `#version 300 es
    precision highp float;
    uniform sampler2D uAtl; uniform vec4 uVeli[6]; uniform int uNVeli; uniform float uChiaro;
    in vec2 vUV; in float vLuce; out vec4 o;
    vec3 luce(vec3 c, float l) { return uChiaro > .5 ? mix(c, vec3(1.0), 1.0 - l) : c * l; }
    float veli() { for (int i = 0; i < 6; i++) { if (i >= uNVeli) break; vec4 r = uVeli[i];
        if (gl_FragCoord.x > r.x && gl_FragCoord.x < r.z && gl_FragCoord.y > r.y && gl_FragCoord.y < r.w) return .16; } return 1.0; }
    void main() {
        vec4 t = texture(uAtl, vUV);
        if (t.a < .5) discard;
        float a = veli();
        o = vec4(luce(t.rgb / t.a, vLuce) * a, a);
    }`;
/* La coreografia: ogni tifoso di casa alza un cartoncino sopra la
   testa, che copre la sua figura (stessa profondita', disegnato
   dopo). aCart = (u, v, gruppo, s): sul tratto dritto della tribuna
   di fronte, anello basso, il cartoncino prende il colore del disegno
   nel punto (u, v) — tutte le file, anche quelle sotto al tabellone;
   nelle curve, sui lati e nell'anello alto e' nel colore della squadra
   (3 = di profilo, cartoncino piu' largo: le file corrono verso la
   camera e restavano dei vuoti); 0 = ospiti, non partecipano.
   s (0..1 lungo la U) fa l'onda: si alzano da sinistra a destra.
   Piu' disegni di fila (fino a quattro, impilati nella texture): ogni
   PASSO_CRT secondi il cartoncino si gira sull'asse verticale e
   mostra il disegno dopo, con la stessa onda della discesa.
   I lati dietro le porte hanno un disegno loro (uLati): in larghezza
   le file (meta' per lato), in altezza i posti lungo il lato dalla
   curva verso la camera. Le curve leggono l'ultima riga, cioe' le
   sole fasce di colore. */
const PASSO_CRT = 4.6;
const durataCrt = (n) => n * PASSO_CRT + 3.2;
const VS_CRT = `#version 300 es
    uniform mat4 uM; uniform vec2 uO; uniform vec2 uU; uniform vec2 uOff; uniform vec2 uSize; uniform float uK;
    uniform float uT; uniform float uDur; uniform float uHF; uniform float uN; uniform float uP; uniform float uLH;
    in vec2 aAngolo; in vec3 aPos; in vec2 aLuce; in vec4 aCart;
    out vec2 vL; out vec2 vUV; flat out float vGrp; out float vLuce; out float vCaso; out float vGiro;
    float caso(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    void main() {
        float h = caso(float(gl_InstanceID) + .5);
        float s0 = .25 + aCart.w * 1.5 + h * .35, e0 = uDur - 2.5 + aCart.w * 1.2 + h * .3;
        float p = smoothstep(s0, s0 + .45, uT) * (1.0 - smoothstep(e0, e0 + .45, uT));
        if (aCart.z < .5 || p < .01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 c = uM * vec4(aPos.x * uU.x - uO.x, aPos.y * uU.x - uO.y, aPos.z * uU.y, 1.0);
        vec2 s = uO + c.xy / c.w;
        float k = uU.x * uK / c.w;
        // il cartoncino sale dal grembo e si apre (alto p), tenuto sopra la testa
        // quale disegno: si cambia con l'onda della discesa
        float q = uT - 1.6 - aCart.w * 1.2 - h * .3, m = q / uP;
        float kd = clamp(floor(m), 0.0, uN - 1.0), j = floor(m + .5), fl = 1.0;
        if (j >= 1.0 && j <= uN - 1.0) fl = smoothstep(0.0, .22, abs(q - j * uP));
        float cw = (aCart.z > 2.5 ? 10.0 : 7.6) * max(fl, .06), ch = 19.5 * mix(.12, 1.0, p);
        float base = uHF * mix(.2, .42, p);
        s += vec2(aAngolo.x * cw, -(base + aAngolo.y * ch)) * k;
        vec2 n = (s - uOff) / uSize * 2.0 - 1.0;
        gl_Position = vec4(n.x, -n.y, clamp((c.w - 0.2) / 4.0, 0.0, 1.0) * 2.0 - 1.0, 1.0);
        vL = vec2(aAngolo.x + .5, aAngolo.y);
        float ux = aCart.x, uy = aCart.y;
        if (aCart.z < .5 || aCart.z > 1.5) {
            bool destro = aCart.x > 1.5;
            float q = aCart.x < 0.0 ? 1.0 : destro ? aCart.x - 2.0 : aCart.x;
            // a sinistra si legge verso il campo (la fila scende), a destra la fila sale
            ux = destro ? .5 + (1.0 - aCart.y) * .5 : aCart.y * .5;
            uy = min(q, 1.0 - .5 / uLH);
        }
        vUV = vec2(ux, (kd + uy) / uN); vGrp = aCart.z;
        vGiro = fl;
        // i cartoncini prendono la luce dei fari: nell'anello alto, al
        // buio, il colore della squadra deve restare leggibile
        vLuce = pow(aLuce.x, .55) * (.9 + .1 * sin(uT * 3.0 + h * 40.0));
        vCaso = .88 + caso(float(gl_InstanceID) * 1.7 + 3.1) * .24;
    }`;
const FS_CRT = `#version 300 es
    precision highp float;
    uniform sampler2D uMos; uniform sampler2D uLati; uniform vec4 uVeli[6]; uniform int uNVeli; uniform float uChiaro;
    vec3 luce(vec3 c, float l) { return uChiaro > .5 ? mix(c, vec3(1.0), 1.0 - l) : c * l; }
    in vec2 vL; in vec2 vUV; flat in float vGrp; in float vLuce; in float vCaso; in float vGiro; out vec4 o;
    float veli() { for (int i = 0; i < 6; i++) { if (i >= uNVeli) break; vec4 r = uVeli[i];
        if (gl_FragCoord.x > r.x && gl_FragCoord.x < r.z && gl_FragCoord.y > r.y && gl_FragCoord.y < r.w) return .16; } return 1.0; }
    void main() {
        vec3 c = vGrp > .5 && vGrp < 1.5 ? texture(uMos, vUV).rgb : texture(uLati, vUV).rgb;
        c *= vCaso * mix(.5, 1.0, vGiro);                // di taglio, mentre si gira, e' piu' scuro
        if (vL.y > .9) c = mix(c, vec3(1.0), .14);      // il filo di luce in cima
        if (vL.x < .05 || vL.x > .95) c *= .7;           // lo stacco fra due cartoncini
        float a = veli();
        o = vec4(luce(min(c, 1.0), vLuce) * a, a);
    }`;

function programma(gl, vs, fs) {
    const sh = (tipo, testo) => {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, testo); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
}

// le gradinate: un quadrilatero per pedata e per alzata a ogni tratto
// fra due stazioni, piu' corridoio, fascia e tetto (con la coordinata
// s lungo la U per luci e striscia LED)
function strutturaU(P) {
    const { buioA, pianta } = P, w = STAZIONI.map(inTesta);
    const out = [];
    const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const PEDATA = hex('#3b4048'), ALZATA = hex('#22252b'), FONDO = hex('#2a2e35');
    const vert = (p, z, col, m, s, vz, lu) => out.push(p.x, p.y, z, ...col, m, s, vz, lu);
    const tutta = () => true;
    // una pedata: piano a quota z fra le distanze da e db; `cala` = quanto
    // scende dietro le porte, `dove` = in quali tratti c'e'
    const piano = (da, db, z, col, cala = 0, dove = tutta) => {
        for (let i = 0; i < STAZIONI.length - 1; i++) {
            if (!dove(i)) continue;
            const s0 = STAZIONI[i], s1 = STAZIONI[i + 1], z0 = z - cala * w[i], z1 = z - cala * w[i + 1];
            const a0 = puntoU(s0, da, pianta), a1 = puntoU(s1, da, pianta), b0 = puntoU(s0, db, pianta), b1 = puntoU(s1, db, pianta);
            const la = (1 - buioA(da)), lb = (1 - buioA(db));
            const q = [[a0, la * sfumaY(a0.y), z0], [a1, la * sfumaY(a1.y), z1], [b1, lb * sfumaY(b1.y), z1], [b0, lb * sfumaY(b0.y), z0]];
            [0, 1, 2, 0, 2, 3].forEach(j => vert(q[j][0], q[j][2], col, 0, 0, 0, q[j][1]));
        }
    };
    // un muro in piedi a distanza d da z0 a z1 (materiale m). `vMax` = la
    // misura in altezza che legge lo shader (di base le unita' vere),
    // `sScala` = quella in lunghezza
    const muro = (d, z0, z1, col, m, buio, { cala0 = 0, cala1 = 0, dove = tutta, vMax = 0, sScala = 1 } = {}) => {
        let s = 0;
        for (let i = 0; i < STAZIONI.length - 1; i++) {
            const p0 = puntoU(STAZIONI[i], d, pianta), p1 = puntoU(STAZIONI[i + 1], d, pianta);
            const ds = Math.hypot(p1.x - p0.x, p1.y - p0.y) * sScala, l0 = (1 - buio) * sfumaY(p0.y), l1 = (1 - buio) * sfumaY(p1.y), v = vMax || z1 - z0;
            const b0 = z0 - cala0 * w[i], b1 = z0 - cala0 * w[i + 1], t0 = z1 - cala1 * w[i], t1 = z1 - cala1 * w[i + 1];
            const q = [[p0, t0, s, 0, l0], [p1, t1, s + ds, 0, l1], [p1, b1, s + ds, v, l1], [p0, b0, s, v, l0]];
            if (dove(i)) [0, 1, 2, 0, 2, 3].forEach(j => { const [p, z, ss, vz, lu] = q[j]; vert(p, z, col, m, ss, vz, lu); });
            s += ds;
        }
    };
    P.gradoni.forEach((g, n) => {
        const k = P.stacchi[n - 1], cala = g.cala || 0, dove = g.testa ? (i) => sulLato(w[i], w[i + 1]) : tutta, no = (i) => !dove(i);
        if (k) {
            // il pavimento dietro l'ultima fila, poi il corridoio o i palchi, e la striscia
            const buio = buioA(k.dF), su = g.d0 - g.prof / 2, prima = P.gradoni[n - 1];
            piano(prima.d1 + prima.prof / 2, k.dF + 5, k.z1, FONDO);
            if (k.palchi) muro(k.dF + 1, k.z1, k.zC, FONDO, 4, buio * .35, { cala1: cala, vMax: k.piani });
            else muro(k.dF + 5, k.z1, k.zC, FONDO, 1, buio, { cala1: cala, vMax: TRIB.corridoio });
            const hF = k.fascia + 3, cale = { cala0: cala, cala1: cala };
            if (k.punti) muro(k.dF, k.zC, k.z2 + 3, FONDO, 2, buio * .6, cale);
            else muro(k.dF, k.zC, k.z2 + 3, FONDO, 6, buio * .6, { ...cale, vMax: 1, sScala: 1 / hF });
            piano(k.dF, su, k.z2 + 3, FONDO, cala);
            // dove il gradone manca: la vetrata fino al tetto, o solo il bordo
            if (g.testa === 'vetri') muro(su, k.z2 + 3, g.z1 + 6, FONDO, 5, buio * .8, { dove: no });
            else if (g.testa) muro(su, k.z2 + 3, k.z2 + 3 + TRIB.tetto, FONDO, 3, .55, { dove: no });
        }
        for (let r = 0; r < g.n; r++) {
            const d = g.d0 + r * g.prof, z = g.z0 + r * g.alza, da = d - g.prof / 2;
            if (r) muro(da, z - g.alza, z, ALZATA, 0, buioA(da), { cala0: cala, cala1: cala, dove });
            else if (n) muro(da, g.z0, z + 3, ALZATA, 0, buioA(d), { cala0: cala, cala1: cala, dove });
            piano(n || r ? da : -6, d + g.prof / 2, n && !r ? z + 3 : z, PEDATA, cala, dove);
            // il fianco del gradone, dove si interrompe
            if (g.testa) for (let i = 1; i < STAZIONI.length - 1; i++) if (dove(i) !== dove(i - 1)) {
                const a = puntoU(STAZIONI[i], da, pianta), c = puntoU(STAZIONI[i], d + g.prof / 2, pianta), l = 1 - buioA(d);
                [[a, z], [c, z], [c, g.z0 - 4], [a, z], [c, g.z0 - 4], [a, g.z0 - 4]].forEach(([p, h]) => vert(p, h, ALZATA, 0, 0, 0, l * sfumaY(p.y)));
            }
        }
    });
    const u = P.gradoni[P.gradoni.length - 1], dove = u.testa ? (i) => sulLato(w[i], w[i + 1]) : tutta, cala = u.cala || 0;
    piano(u.d1 + u.prof / 2, P.dT, P.zE, FONDO, cala, dove);
    muro(P.dT, P.zE, P.zT, FONDO, 3, .55, { cala0: cala, cala1: cala, dove });
    return { dati: new Float32Array(out), n: out.length / 10 };
}
// un gradone che manca in testa arriva fino a poco oltre meta' angolo
const sulLato = (a, b) => Math.max(a, b) < .62;

// i tifosi: uno per posto, lungo ogni fila della U
function tifosiU(P, r, nF, nL, nO, riemp = 1) {
    const { L, R, T, raggio } = TRIB, { buioA, pianta } = P, testa = STAZIONI.map(inTesta);
    const out = [], yS = T + raggio;
    const cella = (i) => { const c = i % 32, rr = Math.floor(i / 32); return [c * CELLA[0] / 2048, rr * CELLA[1] / 512, (c + 1) * CELLA[0] / 2048, (rr + 1) * CELLA[1] / 512]; };
    const wF = 100 * S_F, hF = 200 * S_F, wL = 100 * S_L, hL = 200 * S_L;
    // `soloRipido`: la mezza fila in piu' dei tratti di profilo (una
    // persona di profilo e' sottile: con una sola per gradino da
    // lontano si vedevano righe)
    // cartelli: il tratto dritto della tribuna di fronte (anello basso)
    // porta il disegno, il resto della casa il colore della squadra
    const xD0 = L + raggio, xD1 = R - raggio;
    const fila = (d, z, luce, ospitiQui, soloRipido, riga, g) => {
        // cammino lungo la U a passo di un tifoso; s = quanto si e'
        // camminato (0..1), per l'onda dei cartelli che sale da sinistra
        let tot = 0;
        for (let i = 1; i < STAZIONI.length; i++) { const a = puntoU(STAZIONI[i - 1], d, pianta), b = puntoU(STAZIONI[i], d, pianta); tot += Math.hypot(b.x - a.x, b.y - a.y); }
        let pr = puntoU(STAZIONI[0], d, pianta), avanzo = r() * 6, fatto = 0;
        for (let i = 1; i < STAZIONI.length; i++) {
            const st = STAZIONI[i], p = puntoU(st, d, pianta), ds = Math.hypot(p.x - pr.x, p.y - pr.y);
            if (g.testa && !sulLato(testa[i - 1], testa[i])) { pr = p; fatto += ds; continue; }
            for (let t = avanzo; t < ds; t += 6.6 + (r() - .5) * 1.6) {
                const x = pr.x + (p.x - pr.x) * t / ds, y = pr.y + (p.y - pr.y) * t / ds;
                if (r() < 1 - .94 * riemp) continue;      // un posto vuoto (e prima del kickoff molti di piu')
                const lu = luce * sfumaY(y);
                if (lu < .03) continue;
                // di profilo dove la fila corre verso la camera (lati e
                // meta' ripida delle curve), di fronte altrove
                const ripido = Math.abs(p.y - pr.y) > Math.abs(p.x - pr.x);
                if (soloRipido && !ripido) continue;
                const sinistra = x < (L + R) / 2;
                const ospite = ospitiQui && st.k === 'S';
                let spr, w, h, flip = 0;
                if (soloRipido && ospite) continue;
                if (ripido && !ospite) { spr = nF + nO + Math.floor(r() * nL); w = wL; h = hL; flip = sinistra ? 0 : 1; }
                else { spr = ospite ? nF + Math.floor(r() * nO) : Math.floor(r() * nF); w = wF; h = hF; }
                const dritto = !ospite && x >= xD0 && x <= xD1 && (st.k === 'top' || STAZIONI[i - 1].k === 'top');
                const grp = ospite ? 0 : dritto ? 1 : ripido ? 3 : 2;
                // u: sul dritto di fronte la colonna del disegno; sui lati
                // dietro le porte q, quanto si e' lontani dalla curva (0..1,
                // +2 sul lato destro); nelle curve -1
                const lato = st.k === 'sx' || st.k === 'dx';
                const q = Math.min(1, Math.max(0, (y - yS) / (TRIB.giu - yS)));
                const u = dritto ? (x - xD0) / (xD1 - xD0) : lato ? (sinistra ? q : 2 + q) : -1;
                out.push(x, y, z - (g.cala || 0) * (testa[i - 1] + (testa[i] - testa[i - 1]) * t / ds) + (r() - .5) * 1.6, ...cella(spr), w, h, lu, flip,
                    u, (FILE_CRT.tot - riga - .5) / FILE_CRT.tot, grp, (fatto + t) / tot);
            }
            avanzo = 0; pr = p; fatto += ds;
        }
    };
    // le file si contano tutte di seguito: dopo la 24a il disegno dei
    // cartelli ha il suo vuoto; da li' in su c'e' anche lo spicchio ospiti
    // e le ultime si perdono nel buio
    P.gradoni.forEach(g => {
        for (let k = 0; k < g.n; k++) {
            const n = g.riga + k, alto = n >= TRIB.file, j = n - TRIB.file, op = j < TRIB.file2 - 7 ? 1 : 1 - (j - (TRIB.file2 - 7)) / 8 * .7;
            const d = g.d0 + k * g.prof, z = g.z0 + k * g.alza, riga = n + (alto ? FILE_CRT.gap : 0);
            fila(d, z, (1 - buioA(d)) * op, alto, false, riga, g);
            if (k < g.n - 1) fila(d + g.prof / 2, z, (1 - buioA(d + g.prof / 2)) * op, alto, true, riga, g);
        }
    });
    return new Float32Array(out);
}

async function follaGL(f, sq) {
    const r = semi(77);
    const grigio = { maglia: '#7d8590', seconda: '#ffffff', terza: '#2b2e36' };
    const casa = sq[1] || sq[0] || grigio, ospiti = sq[0] || casa;
    const C = (maglia, seconda) => ({ maglia, seconda });
    const fasce = [[C(casa.maglia, casa.seconda)], [C(casa.seconda, casa.maglia)], [C(casa.terza || '#2b2e36', casa.maglia)]];
    const ospC = [C(ospiti.maglia, ospiti.seconda), C(ospiti.maglia, ospiti.seconda), C(ospiti.seconda, ospiti.maglia)];
    // la riserva di figure: di fronte (casa, tre colori mescolati),
    // ospiti di fronte, casa di profilo
    const fronte = fasce.flatMap(c => riservaFronte(r, c, 16, true)).map(x => x.spr);
    const osp = riservaFronte(r, ospC, 16, true).map(x => x.spr);
    const lato = fasce.flatMap(c => riservaLato(r, c, 14, true));
    // 106 figure, 32 per riga: l'atlante e' direttamente il foglio
    const atl = await foglio([...fronte, ...osp, ...lato], 32, CELLA[0], CELLA[1]);
    if (!atl) return false;

    const cv = document.createElement('canvas');
    cv.className = 'g3-gl';
    // niente antialiasing: col multisample 4x, a risoluzione doppia, ogni canvas
    // teneva ~150 MB di memoria video, e finita quella il browser buttava
    // via i pezzi 3D piu' piccoli (gli omini a bordo campo lontani)
    const gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) return false;
    const P = profiloDi('neutro' in f.dataset ? '' : casa.key);   // al Super Bowl campo neutro: lo stadio generico
    const pS = programma(gl, VS_STR, FS_STR({ hC: TRIB.corridoio, hF: P.hF, hT: TRIB.tetto }));
    const pT = programma(gl, VS_TIF, FS_TIF), pC = programma(gl, VS_CRT, FS_CRT);
    const S = strutturaU(P), T_ = f._vuoto ? new Float32Array(0) : tifosiU(P, r, fronte.length, lato.length, osp.length, f._riemp);

    // gradinate
    const vaoS = gl.createVertexArray(); gl.bindVertexArray(vaoS);
    const bS = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bS); gl.bufferData(gl.ARRAY_BUFFER, S.dati, gl.STATIC_DRAW);
    [['aPos', 3, 0], ['aCol', 3, 3], ['aInfo', 4, 6]].forEach(([nome, n, off]) => {
        const l = gl.getAttribLocation(pS, nome); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, off * 4);
    });
    // tifosi: un quadrato ripetuto per ogni tifoso
    const vaoT = gl.createVertexArray(); gl.bindVertexArray(vaoT);
    const bA = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bA);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, 0, .5, 0, .5, 1, -.5, 0, .5, 1, -.5, 1]), gl.STATIC_DRAW);
    const lA = gl.getAttribLocation(pT, 'aAngolo'); gl.enableVertexAttribArray(lA); gl.vertexAttribPointer(lA, 2, gl.FLOAT, false, 0, 0);
    const bT = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bT); gl.bufferData(gl.ARRAY_BUFFER, T_, gl.STATIC_DRAW);
    [['aPos', 3, 0], ['aUV', 4, 3], ['aDim', 2, 7], ['aLuce', 2, 9]].forEach(([nome, n, off]) => {
        const l = gl.getAttribLocation(pT, nome); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 60, off * 4); gl.vertexAttribDivisor(l, 1);
    });
    // i cartelli: stesso tifoso, stesso buffer, un quadrato a mezz'aria
    const vaoC = gl.createVertexArray(); gl.bindVertexArray(vaoC);
    gl.bindBuffer(gl.ARRAY_BUFFER, bA);
    const lC = gl.getAttribLocation(pC, 'aAngolo'); gl.enableVertexAttribArray(lC); gl.vertexAttribPointer(lC, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bT);
    [['aPos', 3, 0], ['aLuce', 2, 9], ['aCart', 4, 11]].forEach(([nome, n, off]) => {
        const l = gl.getAttribLocation(pC, nome); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 60, off * 4); gl.vertexAttribDivisor(l, 1);
    });
    gl.bindVertexArray(null);

    const tex = (img, ripeti) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, ripeti ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
    };
    const vuota = document.createElement('canvas'); vuota.width = vuota.height = 4;
    vuota.getContext('2d').fillStyle = '#050505'; vuota.getContext('2d').fillRect(0, 0, 4, 4);
    const nome = nastroNome(casa, f._vuoto);
    const rgb1 = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    f._gl = {
        P, nome: tex(nome, true), nomeW: nome.width / nome.height * .8, pal: rgb1(P.luce || '#ffd9a0').map(v => f._vuoto ? v * .12 : v),
        cv, gl, pS, pT, pC, vaoS, vaoT, vaoC, nS: S.n, nT: T_.length / 15, atl: tex(atl, false), nastro: tex(vuota, true), nastroW: 100,
        mos: null, lati: null, cartelli: null,
        led: rgb1(casa.maglia), veli: [], box: null,
        buio: f.classList.contains('g3-buio'), fuori: false,
    };
    f.prepend(cv);
    // l'atlante e' sulla scheda video: la copia in pagina e le figure
    // da cui e' nato non servono piu'
    atl.width = atl.height = 0;
    return true;
}

// la striscia col nome, fra gli altri gradoni: fondo nel colore della
// squadra, scritta chiara o scura secondo il fondo; a stadio chiuso e' spenta
function nastroNome(casa, spento) {
    const cv = document.createElement('canvas'), cx = cv.getContext('2d'), H = 64, testo = (casa.key || 'topina').toUpperCase();
    const font = `40px ${FONT_C}`;
    cx.font = font;
    cv.width = Math.ceil(cx.measureText(testo).width) + 150; cv.height = H;
    const [r, g, b] = rgb(casa.maglia), chiaro = r * .3 + g * .59 + b * .11 > 140;
    cx.fillStyle = spento ? '#101215' : casa.maglia; cx.fillRect(0, 0, cv.width, H);
    cx.fillStyle = spento ? '#23262c' : chiaro ? '#14110a' : '#ffffff';
    cx.font = font; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(testo, cv.width / 2, H / 2 + 3);
    return cv;
}
// la striscia LED: la scritta (canvas di nastroLed) diventa la texture
function nastroGL(f, img) {
    const G = f._gl;
    if (!G) return;
    const { gl } = G;
    gl.bindTexture(gl.TEXTURE_2D, G.nastro);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    // larghezza di una ripetizione, in unita': alta il 42% della fascia
    G.nastroW = .42 * G.P.hF * img.width / img.height;
    disegnaFolla(f);
}

/* Il disegno della tribuna di fronte, un pixel per cartoncino in
   larghezza. In altezza un cartoncino a schermo e' circa tre volte
   piu' alto che largo (19 unita' fra due file contro 6,6 fra due
   posti): il disegno si fa a quella proporzione, se no le scritte
   venivano lunghe e strette. Riportato ai colori della squadra, come
   i cartoncini veri; la scheda video lo legge senza sfumare. */
function disegnoTribuna(d, S) {
    const { L, R, raggio } = TRIB;
    const cols = Math.round((R - L - 2 * raggio) / 6.6), rows = Math.round(FILE_CRT.tot * 19 / 6.6);
    const a = document.createElement('canvas');
    a.width = cols; a.height = rows;
    const ax = a.getContext('2d', { willReadFrequently: true });
    d.disegna(ax, cols, rows, S, righello(ax, cols, rows));
    return quantizza(a, tavolozza(d, S));
}
// i lati dietro le porte (vedi righelloLati)
const LATI_W = 2 * RIGHE_CRT;
function disegnoLati(d, S) {
    const a = document.createElement('canvas');
    a.width = LATI_W; a.height = LATO_W;
    const ax = a.getContext('2d', { willReadFrequently: true });
    (d.lati || latiBase)(ax, LATI_W, LATO_W, S, righelloLati(ax, LATO_W), d);
    return quantizza(a, tavolozza(d, S));
}
// riporta il canvas ai colori dei cartoncini (il piu' vicino della tavolozza)
function quantizza(a, tav) {
    const ax = a.getContext('2d', { willReadFrequently: true });
    const img = ax.getImageData(0, 0, a.width, a.height), px = img.data;
    const pal = tav.map(rgb), base = pal[0];
    for (let i = 0; i < px.length; i += 4) {
        const c = px[i + 3] < 128 ? base : [px[i], px[i + 1], px[i + 2]];
        let best = pal[0], bd = 1e9;
        pal.forEach(p => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = p; } });
        px[i] = best[0]; px[i + 1] = best[1]; px[i + 2] = best[2]; px[i + 3] = 255;
    }
    ax.putImageData(img, 0, 0);
    return a;
}
/* Alza i cartelli sul campo f (folla WebGL): i disegni ids uno dopo
   l'altro, ridisegnando finche' dura. eventi: passo(d, k) quando
   cambia il disegno, avanza(0..1), fine() alla fine o quando un
   altro giro lo sostituisce. */
async function alzaGL(f, ids, eventi = {}) {
    const G = f._gl, key = f._casa;
    if (!G || !key) return false;
    // tutti impilati in una texture: quanti ne entrano (i lati sono alti LATO_W)
    const nMax = Math.max(1, Math.floor(G.gl.getParameter(G.gl.MAX_TEXTURE_SIZE) / LATO_W));
    const dd = ids.map(id => CARTELLI.find(c => c.id === id)).filter(Boolean).slice(0, nMax);
    if (!dd.length) return false;
    const riv = await rivalita(f);
    const anno = document.querySelector('#gc-pick-row [data-pick-id="year"] .pick-dd-item.is-on')?.dataset.value;
    const S = Object.assign(await squadraCartelli(key, await PAL), punteggio(f), { riv, anno });
    if (riv.avv) S.avv = await squadraCartelli(riv.avv, await PAL);
    const tele = dd.map(d => disegnoTribuna(d, S));
    const img = document.createElement('canvas');
    img.width = tele[0].width; img.height = tele[0].height * dd.length;
    const ix = img.getContext('2d');
    tele.forEach((t, k) => { ix.drawImage(t, 0, k * t.height); t.width = t.height = 0; });
    const { gl } = G;
    if (!G.mos) G.mos = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, G.mos);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
        .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    img.width = img.height = 0;
    // i lati dietro le porte, impilati allo stesso modo
    const lati = dd.map(d => disegnoLati(d, S));
    const il = document.createElement('canvas');
    il.width = LATI_W; il.height = lati[0].height * dd.length;
    const ilx = il.getContext('2d');
    lati.forEach((t, k) => { ilx.drawImage(t, 0, k * t.height); t.width = t.height = 0; });
    if (!G.lati) G.lati = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, G.lati);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, il);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
        .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    il.width = il.height = 0;

    const giro = { t0: performance.now(), n: dd.length, dur: eventi.dur || durataCrt(dd.length), eventi };
    const prima = G.cartelli;
    G.cartelli = giro;
    prima?.eventi?.fine?.();
    let ultimo = -1;
    const card = f.closest('.matchup-card');
    const passo = () => {
        if (G.cartelli !== giro) return;              // ne e' partito un altro
        const t = (performance.now() - giro.t0) / 1000;
        if (t > giro.dur) {
            card?.classList.remove('g3-coreo');
            G.cartelli = null;
            disegnaFolla(f);
            eventi.fine?.();
            return;
        }
        // il disegno a meta' onda (quello che mostra il centro della tribuna)
        const k = Math.max(0, Math.min(dd.length - 1, Math.floor((t - 2.2) / PASSO_CRT)));
        if (k !== ultimo) { ultimo = k; eventi.passo?.(dd[k], k); }
        // chiesta col pulsante, il tabellone si toglie finche' i cartoncini
        // sono su (copre la tribuna di fronte) e torna mentre scendono;
        // partita da sola no: chi sta leggendo il punteggio non lo perde
        if (eventi.svela) card?.classList.toggle('g3-coreo', t < giro.dur - 2.2);
        eventi.avanza?.(t / giro.dur);
        disegnaFolla(f);
        requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    return true;
}
// abbassa i cartoncini adesso: la discesa parte da qui (uDur)
function abbassaGL(f) {
    const g = f._gl?.cartelli;
    if (!g) return;
    g.dur = Math.min(g.dur, (performance.now() - g.t0) / 1000 + 2.6);
}
// il punteggio della card, dal lato della squadra di casa (il banner
// ha prima la squadra di sopra, poi quella di casa)
function punteggio(f) {
    const card = f.closest('.matchup-card');
    const testi = [...card?.querySelectorAll('.tbl-sc') || []].map(e => e.textContent.trim());
    const casa = f._sq?.[1] ? 1 : 0, fuori = 1 - casa, n = testi.map(parseFloat);
    const giocata = n.some(v => v > 0);
    return { punti: [testi[casa] || '0', testi[fuori] || '0'], avanti: giocata && n[casa] > n[fuori], dietro: giocata && n[casa] < n[fuori] };
}
// un fotogramma: camera dal CSS del piano, canvas grande quanto lo
// stadio a schermo (tagliato alla finestra in larghezza)
function disegnaFolla(f) {
    const G = f._gl;
    if (!G || G.buio || G.fuori) return;
    const plane = f.querySelector('.gc3d-plane'), porte = plane?.querySelector('.gc3d-porte');
    if (!plane || !porte || !root.classList.contains('gc3d')) return;
    const tr = getComputedStyle(plane).transform;
    if (!tr || tr === 'none') return;
    const M = new DOMMatrix(tr);
    const u = parseFloat(porte.style.getPropertyValue('--u')) || porte.offsetWidth / 2432;
    const O = [plane.offsetLeft + plane.offsetWidth / 2, plane.offsetTop + plane.offsetHeight];
    const oL = [plane.offsetLeft, plane.offsetTop];
    // dove cade lo stadio: gli estremi della U, a terra e sul tetto
    const proj = (X, Y, Z) => { const p = M.transformPoint(new DOMPoint(X * u - plane.offsetWidth / 2, Y * u - plane.offsetHeight, Z * u, 1)); return [O[0] + p.x / p.w, O[1] + p.y / p.w]; };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    STAZIONI.forEach(st => [-6, G.P.dT].forEach(d => [0, G.P.zT].forEach(z => {
        const p = puntoU(st, d, G.P.pianta), [sx, sy] = proj(p.x, p.y, z);
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    })));
    const fr = f.getBoundingClientRect();
    x0 = Math.max(x0, -fr.left); x1 = Math.min(x1, innerWidth - fr.left);
    // mentre la camera scende (intro) il riquadro dello stadio cambia a
    // ogni fotogramma: il canvas resta grande quanto la finestra, fermo,
    // o si riallocherebbero i buffer sessanta volte al secondo
    const box = f._g3cam
        ? (G.fisso ||= [Math.floor(-fr.left), Math.floor(-fr.top), Math.ceil(innerWidth), Math.ceil(innerHeight)])
        : [Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)];
    if (box[2] < 2 || box[3] < 2) return;
    // 1.5 e non 2: la folla e' una grana fitta, la differenza non si
    // vede, e i tre buffer (immagine, disegno, profondita') scendono
    // da ~44 a ~25 MB
    let dpr = Math.min(1.5, devicePixelRatio || 1);
    if (box[2] * box[3] * dpr * dpr > 7e6) dpr = Math.sqrt(7e6 / (box[2] * box[3]));
    const { cv, gl } = G;
    const W = Math.round(box[2] * dpr), H = Math.round(box[3] * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (G.box?.join() !== box.join()) {
        Object.assign(cv.style, { left: `${box[0]}px`, top: `${box[1]}px`, width: `${box[2]}px`, height: `${box[3]}px` });
        G.box = box;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // i veli, in pixel del canvas (origine in basso)
    const veli = new Float32Array(24);
    G.veli.slice(0, 6).forEach((q, i) => veli.set([(q.left - fr.left - box[0]) * dpr, (box[3] - (q.bottom - fr.top - box[1])) * dpr, (q.right - fr.left - box[0]) * dpr, (box[3] - (q.top - fr.top - box[1])) * dpr], i * 4));
    const comuni = (p) => {
        gl.useProgram(p);
        gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uM'), false, M.toFloat32Array());
        gl.uniform2f(gl.getUniformLocation(p, 'uO'), plane.offsetWidth / 2, plane.offsetHeight);
        gl.uniform2f(gl.getUniformLocation(p, 'uU'), u, u);
        // uO nel vertex e' l'origine nel piano; lo spostamento del piano nel riquadro va in uOff
        gl.uniform2f(gl.getUniformLocation(p, 'uOff'), box[0] - oL[0], box[1] - oL[1]);
        gl.uniform2f(gl.getUniformLocation(p, 'uSize'), box[2], box[3]);
        gl.uniform4fv(gl.getUniformLocation(p, 'uVeli'), veli);
        gl.uniform1i(gl.getUniformLocation(p, 'uNVeli'), Math.min(6, G.veli.length));
        // tema chiaro: la tribuna sfuma verso il bianco della pagina, non verso il nero
        gl.uniform1f(gl.getUniformLocation(p, 'uChiaro'), root.dataset.theme === 'light' ? 1 : 0);
    };
    comuni(G.pS);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.nastro);
    gl.uniform1i(gl.getUniformLocation(G.pS, 'uNastro'), 0);
    gl.uniform1f(gl.getUniformLocation(G.pS, 'uNastroW'), G.nastroW);
    gl.uniform3fv(gl.getUniformLocation(G.pS, 'uLed'), G.led);
    gl.uniform3fv(gl.getUniformLocation(G.pS, 'uPal'), G.pal);
    gl.uniform1f(gl.getUniformLocation(G.pS, 'uNomeW'), G.nomeW);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.nome);
    gl.uniform1i(gl.getUniformLocation(G.pS, 'uNome'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(G.vaoS);
    gl.drawArrays(gl.TRIANGLES, 0, G.nS);
    comuni(G.pT);
    gl.uniform1f(gl.getUniformLocation(G.pT, 'uK'), M.m11);
    gl.bindTexture(gl.TEXTURE_2D, G.atl);
    gl.uniform1i(gl.getUniformLocation(G.pT, 'uAtl'), 0);
    gl.bindVertexArray(G.vaoT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, G.nT);
    if (G.cartelli && G.mos) {
        comuni(G.pC);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uK'), M.m11);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uT'), (performance.now() - G.cartelli.t0) / 1000);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uDur'), G.cartelli.dur);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uN'), G.cartelli.n);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uP'), PASSO_CRT);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uHF'), 200 * S_F);
        gl.uniform1f(gl.getUniformLocation(G.pC, 'uLH'), LATO_W);
        gl.bindTexture(gl.TEXTURE_2D, G.mos);
        gl.uniform1i(gl.getUniformLocation(G.pC, 'uMos'), 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.lati);
        gl.uniform1i(gl.getUniformLocation(G.pC, 'uLati'), 1);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(G.vaoC);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, G.nT);
    }
    gl.bindVertexArray(null);
}
// spento (inno) o fuori schermo il canvas si riduce a un pixel: la
// memoria video del suo buffer torna libera. Riacceso si ridisegna.
function statoFolla(f) {
    const G = f._gl;
    if (!G) return;
    if (G.buio || G.fuori) {
        G.cv.style.display = 'none';
        G.cv.width = G.cv.height = 1;
        G.box = null;
    } else {
        G.cv.style.display = '';
        disegnaFolla(f);
    }
}

const inVista = new IntersectionObserver((voci) => voci.forEach(v => {
    const fuori = v.intersectionRatio < .3;
    v.target.querySelector('.g3-tribune')?.classList.toggle('g3-fuori', fuori);
    const f = v.target.querySelector('.matchup-field-horizontal.gc3d-on');
    if (!f) return;
    f._fuori = fuori;
    if (f._gl) { f._gl.fuori = fuori; statoFolla(f); }
    accendi(f);
}), { threshold: [0, .3, .6, 1] });
// la folla di una partita che non si e' ancora vista non si costruisce:
// atlante, buffer e contesto WebGL costano ~40 MB a card
async function accendiGL(f) {
    f._glAvvio = true;
    const ok = await follaGL(f, f._sq).catch(e => { console.warn('folla GL', e); return false; });
    if (!ok) {
        f.querySelector('.gc3d-porte')?.insertAdjacentHTML('afterbegin', tribune(f._sq));
        adatta(f);
    } else {
        f._gl.fuori = !!f._fuori;
        if (f._g3cam) f._gl.cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
    }
    f._nastro = null;
    nastro(f);
    trasparenze(f);
    statoFolla(f);
    aggiornaTasto();
}
// si guarda il campo e non la card: il banner della partita sotto
// spunta spesso in fondo alla finestra, e il suo campo no
const lontano = new IntersectionObserver((voci) => voci.forEach(v => {
    v.target.classList.toggle('g3-via', !v.isIntersecting);
}), { rootMargin: '60px 0px' });
/* L'SVG di un omino NON va mai in un <img> della pagina: per ognuno il
   browser costruisce un documento intero, e i 314 omini a bordo campo
   pesavano ~85 MB. Gli SVG restano in un elenco (data-om e' l'indice),
   si disegnano a fogli da 40 e nella pagina entra solo la bitmap. */
/* La divisa della partita (game-center.js): la portano i giocatori a bordo campo.
   Folla, LED e staff restano nei colori della squadra. */
function divisaGara(v) {
    const [maglia, seconda, casco] = (v || '').split(' ');
    return casco ? { maglia, seconda, casco } : null;
}
async function popola(f) {
    const pal = await PAL;
    const nomi = [...f.closest('.matchup-card')?.querySelectorAll('.tbl-t') || []].map(n => n.dataset.nome.toLowerCase());
    const card0 = f.closest('.matchup-card');
    const sq = nomi.map((n, i) => {
        const k = pal && Object.keys(pal).find(k => n.includes(k));
        return k ? { maglia: pal[k].identity, seconda: pal[k].secondary, terza: pal[k].tertiary, key: k, gara: divisaGara(card0?.dataset[`gara${i}`]) } : null;
    });
    const porte = f.querySelector('.gc3d-porte');
    if (!porte || f._pop) return;
    f._pop = true;
    f._casa = (sq[1] || sq[0])?.key;
    aggiornaTasto();
    const om = { svgs: [], file: [] };
    // stadio chiuso (settimana da giocare): a bordo campo nessuno
    if (!f._vuoto) porte.insertAdjacentHTML('afterbegin', bordoCampo(sq, om, f._riemp));
    // le sideline dall'alto per il telefono (sul desktop non si vedono)
    porte.closest('.gc3d-plane')?.insertAdjacentHTML('beforeend', sidelineAlto(sq, f._vuoto));
    f._om = om;           // le bitmap le fa figureBordo, a card in vista
    // la folla in un canvas solo, costruito quando la card arriva a
    // schermo (accendiGL, da inVista); senza WebGL2 lo stadio a piani CSS
    f._sq = sq;
    montaRiscaldamento(f, sq);
    if (!GL_OK) porte.insertAdjacentHTML('afterbegin', tribune(sq));
    adatta(f);
    // la striscia LED segue il tabellone (punti dal vivo)
    nastro(f);
    const card = f.closest('.matchup-card');
    if (card) new MutationObserver(() => nastro(f)).observe(card.querySelector('.tbl') || card, { subtree: true, characterData: true, childList: true });
    // lo stadio c'e' solo sulle card che si vedono davvero: ognuno sono
    // centinaia di piani, e con due stadi a schermo la memoria video
    // finiva e il browser lasciava dei pezzi vuoti
    if (card) inVista.observe(card);
    lontano.observe(f);
}
// le strisce della gente a bordo campo: le figure DIVERSE si disegnano a
// fogli da 40 (un SVG per foglio, lasciando respirare la pagina fra
// l'uno e l'altro), poi ogni striscia si compone su canvas copiando le
// sue figure dai fogli, e le strisce entrano tutte insieme alla fine.
// A schermo una figura e' alta 20-40 pixel veri: 1,2 pixel per unita'.
// Nella pagina entra il CANVAS, non un <img>: fuori schermo Chrome butta
// l'immagine decodificata, e per le <img> dentro il 3D al rientro non la
// ridisegnava piu' (gli omini della panca lontana sparivano passando da
// una partita all'altra). Un canvas non ha niente da ridecodificare.
async function figureBordo(f) {
    const om = f._om;
    if (!om || f._omAvvio) return;
    f._omAvvio = true;
    const { svgs, file } = om, CW = 48, CH = 96, K = CW / 40, fogli = [];
    for (let i = 0; i < svgs.length; i += 40) {
        fogli.push(await foglio(svgs.slice(i, i + 40), 8, CW, CH));
        await new Promise(ok => setTimeout(ok));
    }
    const imgs = [...f.querySelectorAll('img.g3-om[data-fila]')];
    const tele = imgs.map(im => {
        const s = file[+im.dataset.fila];
        const cv = document.createElement('canvas');
        cv.width = Math.ceil(s.w * K); cv.height = Math.ceil(s.h * K);
        const cx = cv.getContext('2d');
        s.figs.forEach(g => {
            const fo = fogli[Math.floor(g.om / 40)], j = g.om % 40;
            if (fo) cx.drawImage(fo, (j % 8) * CW, Math.floor(j / 8) * CH, CW, CH, g.x * K, (s.h - g.h) * K, g.w * K, g.h * K);
        });
        cv.className = im.className;
        cv.style.cssText = im.style.cssText;
        return cv;
    });
    imgs.forEach((im, i) => im.replaceWith(tele[i]));
    fogli.forEach(fo => fo && (fo.width = fo.height = 0));
    f._om = null;
}
/* Gente a bordo campo e folla si costruiscono quando la card arriva a
   schermo, e sul telefono mai: li' spalti e bordo campo sono nascosti
   (prima si costruivano lo stesso, per niente) */
function accendi(f) {
    if (f._fuori !== false || telefono.matches) return;
    figureBordo(f);
    if (GL_OK && f._sq && !f._gl && !f._glAvvio) accendiGL(f);
}

/* Il nome curvo attorno al tondo. Parte a "ore 35" (i 35 minuti
   dell'orologio, cioe' le 7) e sale in senso orario lungo il lato
   sinistro fino alle 2: un tracciato orario tiene le lettere col
   piede verso il tondo e la testa verso l'esterno. Unita' della
   viewBox: 200x200 per uno SVG largo il doppio del tondo, quindi il
   tondo ha raggio 50 e la riga di base sta a 57. */
let nArchi = 0;
const punto = (gradi, r) => {
    const a = gradi * Math.PI / 180;
    return `${(100 + r * Math.sin(a)).toFixed(1)} ${(100 - r * Math.cos(a)).toFixed(1)}`;
};
function arco(slot) {
    if (slot.querySelector('.g3-arco')) return;
    const foto = slot.querySelector('.slot-photo'), etichetta = slot.querySelector('.slot-name');
    if (!foto || !etichetta) return;
    // la scatola del nome porta due versioni: intera e corta (quella del
    // telefono). Ai giocatori l'intera; alle difese la corta, che e'
    // gia' il soprannome senza citta' (e sa del "Football Team")
    const def = /-def\b/.test(slot.className);
    const pezzo = etichetta.querySelector(def ? '.slot-nm-m' : '.slot-nm-full');
    const nome = (pezzo || etichetta).textContent.trim();
    const id = `g3a${++nArchi}`, R = 57;
    const esc = nome.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    foto.insertAdjacentHTML('afterend', `<svg class="g3-arco" viewBox="0 0 200 200" aria-hidden="true">
        <path id="${id}" d="M ${punto(210, R)} A ${R} ${R} 0 1 1 ${punto(420, R)}" fill="none"/>
        <text><textPath href="#${id}">${esc}</textPath></text></svg>`);
    slot.classList.add('g3-ad-arco');
}

/* ---------- l'intro ----------
   La bandiera copre il campo quasi da una linea di meta all'altra
   (finisce a mezza iarda), come negli stadi durante l'inno. Unita'
   della viewBox del campo (2432x1760). */
const INTRO = { da: 75, attesa: 1600, discesa: 3600, pausa: 500, racc: 2800, via: 700 };
const BAND = { x: 397, y: 392, w: 1632, h: 940 };
function cerimonia(porte) {
    porte.querySelector('.g3-cerimonia')?.remove();
    const pc = (x, y) => `left:${(x / 2432 * 100).toFixed(3)}%;top:${(y / 1760 * 100).toFixed(3)}%`;
    // niente volontari attorno (tolti su richiesta): solo il telo
    porte.insertAdjacentHTML('beforeend', `<div class="g3-cerimonia">
        <div class="g3-bandiera" style="${pc(BAND.x, BAND.y)};width:${(BAND.w / 2432 * 100).toFixed(3)}%;height:${(BAND.h / 1760 * 100).toFixed(3)}%"><canvas class="g3-telo"></canvas></div></div>`);
    telo(porte.querySelector('.g3-telo'), { rapporto: BAND.h / BAND.w });
}
const inIntro = new WeakSet();
let introDi = '';      // la giornata (chiaveGiornata) per cui l'intro e' gia' partita
/* Chi lascia una partita a meta' intro la ritrova ferma e completa: poi, tornandoci, riparte da capo. */
function fermaIntro(f) {
    if (!inIntro.has(f)) return;
    f.getAnimations().forEach(a => a.cancel());
    (f._g3t || []).forEach(clearTimeout);
    f._g3cam = null;
    if (f._gl) f._gl.fisso = null;
    f.querySelector('.g3-cerimonia')?.remove();
    f.classList.remove('gc3d-intro', 'gc3d-intro-via', 'gc3d-entrano', 'g3-inno');
    inIntro.delete(f);
}
function intro(f, attesa = INTRO.attesa) {
    if (!root.classList.contains('gc3d') || f._cant) return;
    const porte = f.querySelector('.gc3d-porte');
    if (!porte) return;
    f.getAnimations().forEach(a => a.cancel());
    (f._g3t || []).forEach(clearTimeout);
    f.classList.remove('gc3d-intro-via', 'gc3d-entrano');
    // lo stadio c'e' anche durante l'inno, in penombra (g3-inno), e la
    // folla segue la camera che scende: si ridisegna a ogni fotogramma
    // finche' la discesa non e' finita, su un canvas di misura fissa
    // (vedi disegnaFolla: rifarlo a ogni passo riallocava i buffer)
    f.classList.remove('g3-buio');
    if (f._gl?.buio) { f._gl.buio = false; statoFolla(f); }
    f.classList.add('g3-inno');
    const gett = f._g3cam = {};
    if (f._gl) f._gl.fisso = null;
    const segui = () => {
        if (f._g3cam !== gett) return;
        disegnaFolla(f);
        requestAnimationFrame(segui);
    };
    requestAnimationFrame(segui);
    const ferma = () => {
        if (f._g3cam !== gett) return;
        f._g3cam = null;
        if (f._gl) f._gl.fisso = null;
        disegnaFolla(f);
    };
    // misure sul campo FINALE (50 gradi): il riquadro resta di quella
    // altezza per tutta l'intro, e il campo ci scende dentro
    inIntro.delete(f);
    adatta(f);
    inIntro.add(f);
    f.querySelectorAll('.gc3d-plane .formation-slot:not(.bench-slot)').forEach((sl, i) => sl.style.setProperty('--g3i', i));
    // la bandiera solo dove la si vede: la card sotto, fuori schermo,
    // scende senza (il telo e' un canvas WebGL da 2000 px)
    if (f.getClientRects().length && f.getBoundingClientRect().top < innerHeight) cerimonia(porte);
    f.classList.add('gc3d-intro');
    const fine = getComputedStyle(f).getPropertyValue('--tilt').trim() || '50deg';
    const discesa = f.animate([{ '--tilt': `${INTRO.da}deg` }, { '--tilt': fine }],
        { duration: INTRO.discesa, delay: attesa, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'backwards' });
    // la coda (via la bandiera, entrano i giocatori, misura finale) parte
    // quando la discesa e' DAVVERO finita, non a orologio: se la pagina
    // e' lenta l'animazione resta indietro, e misurare il campo ancora
    // inclinato lo sistemava fuori posto
    // la bandiera si raccoglie da un lato lungo (raccolta in telo()) e,
    // ridotta a un fascio, sparisce
    const tVia = INTRO.pausa + INTRO.racc;
    f._g3t = [];
    discesa.finished.then(() => { ferma(); f._g3t = [
        setTimeout(() => porte.querySelector('.g3-telo')?._raccogli?.(INTRO.racc), INTRO.pausa),
        setTimeout(() => f.classList.add('gc3d-intro-via'), tVia),
        setTimeout(() => {
            porte.querySelector('.g3-cerimonia')?.remove();
            f.classList.remove('gc3d-intro', 'gc3d-intro-via');
            f.classList.add('gc3d-entrano');
            // entrano i giocatori: si accendono gli spalti
            f.classList.remove('g3-inno');
        }, tVia + INTRO.via),
        setTimeout(() => {
            f.classList.remove('gc3d-entrano');
            inIntro.delete(f);
            adatta(f);
        }, tVia + INTRO.via + 2200),
        ...(COREOGRAFIA ? [setTimeout(() => alzaCartelli(f, CARTELLI[0].id), tVia + INTRO.via + 4500)] : []),
    ]; }).catch(ferma);
}

/* Una partita alla volta su desktop. La barra si rifa' a ogni giornata
   (e coi punti dal vivo); la scelta resta finche' esiste. L'altra
   partita si prepara quando la pagina e' ferma (atlante, buffer,
   figure a bordo campo): passandoci, c'e' solo da disegnarla. */
/* Il tasto dei tifosi, in basso a destra: c'e' solo dove c'e' la
   folla (desktop, col WebGL). Una pressione alza UNA coreografia per
   dieci secondi (DUR_TASTO), la successiva a ogni pressione;
   ripremendolo i cartoncini si abbassano. Contro la preda o la bestia
   nera, alla seconda pressione e poi una volta su tre, la rivalita'. Se si resta nel Game Center, ogni tanto ne
   parte un pezzo da solo (tre disegni).
   Le coreografie diventano protesta contro l'allenatore quando la
   squadra di casa ha il record negativo ED e' ultima in classifica,
   alla giornata che si sta guardando (la classifica del sito,
   processStandings). Nel banco di prova l'umore si puo' forzare. */
let umoreForzato = 'auto';
const giriCrt = { tifo: 0, protesta: 0, rivale: 0 };
const FEDE = ['cuore', 'letsgo'];      // dal tifo di sempre, buone anche quando va male
const DUR_TASTO = 10;      // secondi di una coreografia chiesta col tasto
let premuti = 0;
const AUTO_PRIMA = 60e3, AUTO_POI = 4 * 60e3, AUTO_QUANTI = 3;
const DATI = import('../data.js?v=601');      // la stessa ?v= del Game Center: un modulo solo, una cache sola
const tasto = document.createElement('button');
tasto.type = 'button';
tasto.className = 'g3-tifo';
tasto.hidden = true;
tasto.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h3l7 4.5v-13L6 10H3z" fill="currentColor"/><path d="M16 9.2c1.3 1.5 1.3 4.1 0 5.6M18.6 6.6c2.7 3 2.7 7.8 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="g3-tifo-t"></span><i class="g3-tifo-bar"></i>`;
const tasti = document.createElement('div');
tasti.className = 'g3-tasti';
/* Il tasto del volo: lo stadio di casa visto da fuori, quando lo si vuole (chiesto
   dall'utente, 2026-12-28). Anche sul telefono, dove la coreografia non c'e'. */
const tastoVolo = document.createElement('button');
tastoVolo.type = 'button';
tastoVolo.className = 'g3-tifo g3-volo';
tastoVolo.hidden = true;
tastoVolo.title = 'See the stadium from outside, then fly in'; tastoVolo.setAttribute('aria-label', 'Flyover');
tastoVolo.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg><span>Flyover</span>`;
tasti.append(tastoVolo, tasto);
document.body.append(tasti);
const testoTasto = tasto.querySelector('.g3-tifo-t');
const campoScelto = () => {
    const carte = [...document.querySelectorAll('#gc-matchup-grid > .matchup-card')];
    return (carte.find(c => c.classList.contains('g3-scelta')) || carte[0])?.querySelector('.matchup-field-horizontal.gc3d-on');
};
// anno e giornata scelti nelle tendine del Game Center
const scelto = (id) => document.querySelector(`#gc-pick-row [data-pick-id="${id}"] .pick-dd-item.is-on`)?.dataset.value;
const umori = new Map();
async function umore(f) {
    if (umoreForzato !== 'auto') return umoreForzato;
    const anno = scelto('year'), sett = Number(scelto('week')) || 99, key = f._casa;
    if (!anno || !key) return 'tifo';
    // nella firma anche i punti della card: a giornata in corso il record cambia
    const firma = `${anno}|${sett}|${key}|${punteggio(f).punti.join('-')}`;
    if (!umori.has(firma)) umori.set(firma, (async () => {
        const { fetchFantasyData, processStandings, displayName } = await DATI;
        const dati = await fetchFantasyData(anno);
        const weeks = Object.fromEntries(Object.entries(dati?.weeks || {}).filter(([w]) => Number(w) <= sett));
        const cl = processStandings({ ...dati, weeks }, anno);
        const i = cl.findIndex(t => displayName(t.name).toLowerCase().includes(key));
        return i >= 0 && i === cl.length - 1 && cl[i].w < cl[i].l ? 'protesta' : 'tifo';
    })().catch(() => 'tifo'));
    return umori.get(firma);
}
/* Lo storico della squadra di casa contro l'avversario di oggi: tutte
   le partite (playoff compresi) di tutte le stagioni, fino alla
   giornata guardata. ruolo = 'preda' se e' l'avversario contro cui
   ha la percentuale migliore, 'bestia' se la peggiore (servono
   almeno quattro partite con almeno due avversari), se no null. */
const SIGLE = ['capi', 'lasers', 'oscurus', 'sommo'];
const rivali = new Map();
async function rivalita(f) {
    const key = f._casa, avv = (f._sq || []).find(q => q && q.key !== key)?.key;
    const anno = Number(scelto('year')), sett = Number(scelto('week')) || 99;
    const vuoto = { avv, ruolo: null, w: 0, l: 0, t: 0 };
    if (!key || !avv || !anno) return vuoto;
    const firma = `${anno}|${sett}|${key}|${avv}`;
    if (!rivali.has(firma)) rivali.set(firma, (async () => {
        const { fetchFantasyData, displayName, SEASONS } = await DATI;
        const sigla = (n) => n && SIGLE.find(k => displayName(n).toLowerCase().includes(k));
        const conti = {};
        const stagioni = SEASONS.filter(y => Number(y) <= anno);
        const tutti = await Promise.all(stagioni.map(y => fetchFantasyData(y).catch(() => null)));
        tutti.forEach((dati, i) => {
            const y = Number(stagioni[i]);
            for (const [w, wk] of Object.entries(dati?.weeks || {})) {
                if (y === anno && Number(w) >= sett) continue;
                for (const m of wk?.matchups || []) {
                    const a = sigla(m.team1?.name), b = sigla(m.team2?.name);
                    const s1 = parseFloat(m.team1?.score || 0), s2 = parseFloat(m.team2?.score || 0);
                    if (!a || !b || (s1 === 0 && s2 === 0) || (a !== key && b !== key)) continue;
                    const [suo, mio, lui] = a === key ? [b, s1, s2] : [a, s2, s1];
                    const c = conti[suo] ||= { w: 0, l: 0, t: 0 };
                    if (mio > lui) c.w++; else if (mio < lui) c.l++; else c.t++;
                }
            }
        });
        const pct = (c) => (c.w + c.t / 2) / Math.max(1, c.w + c.l + c.t);
        const ordine = Object.entries(conti).filter(([, c]) => c.w + c.l + c.t >= 4)
            .sort((x, y) => pct(y[1]) - pct(x[1]) || y[1].w - x[1].w);
        const ruolo = ordine.length < 2 ? null : ordine[0][0] === avv ? 'preda' : ordine.at(-1)[0] === avv ? 'bestia' : null;
        return { avv, ruolo, ...(conti[avv] || { w: 0, l: 0, t: 0 }) };
    })().catch(() => vuoto));
    return rivali.get(firma);
}
let tAuto = 0;
const programmaAuto = (ms) => { clearTimeout(tAuto); tAuto = setTimeout(autoTifo, ms); };
const senzaVolo = new Set();      // il video non c'e' o non parte: il tasto se ne va
const doveVola = (f) => casaDelVolo(f._casa, f.hasAttribute('data-neutro'), scelto('year'));
async function aggiornaVolo(f) {
    const casa = f && doveVola(f), ok = !!(f && root.classList.contains('gc3d') && f.getClientRects().length
        && haVolo(casa) && !senzaVolo.has(casa));
    tastoVolo.hidden = !ok;
    if (!ok) return;
    const pal = await PAL;
    if (pal?.[casa]) tastoVolo.style.setProperty('--g3t', pal[casa].bright); else tastoVolo.style.removeProperty('--g3t');
}
tastoVolo.addEventListener('click', async () => {
    const f = campoScelto();
    if (!f || tastoVolo.getAttribute('aria-busy') === 'true') return;
    const casa = doveVola(f), v = preparaVolo(casa);
    tastoVolo.setAttribute('aria-busy', 'true');
    const ok = await v?.pronto(12000);
    tastoVolo.removeAttribute('aria-busy');
    if (!ok) { senzaVolo.add(casa); aggiornaVolo(f); }
    // intanto si puo' aver cambiato partita, giornata o pagina
    if (!ok || campoScelto() !== f || !f.getClientRects().length) { v?.via(); return; }
    if (tasto.classList.contains('is-via')) abbassaGL(f);
    v.copri();
    entraDalVolo(v, f);
});
/* Il volo, e al nero l'ingresso di sempre: il campo si apre dalla bandiera e la
   camera sale. Sulle giornate da giocare intro() non fa niente: ci si trova dentro. */
async function entraDalVolo(v, f) {
    if (!await v.vola()) return;
    if (!f.isConnected || !f.getClientRects().length) { v.via(); return; }
    // sul telefono il video finisce col campo in mezzo allo schermo: la pagina si apre gia'
    // li', o il campo ricompare piu' in basso (chiesto dall'utente, 2026-12-31)
    const r = telefono.matches && f.getBoundingClientRect();
    scrollTo({ top: r ? Math.max(0, scrollY + r.top + r.height / 2 - innerHeight / 2) : 0, behavior: 'instant' });
    fermaIntro(f);
    intro(f, 650);
    requestAnimationFrame(() => setTimeout(() => v.apri(f.querySelector('.g3-bandiera') || f), 60));
}
/* Il volo di apertura (game-center.js, premendo Game Center): la giornata che sta per
   entrare in pagina non fa partire l'intro da sola, aspetta il nero. */
let inVolo = null;
export function apriColVolo(v) { inVolo = v; chiaveGiornata = ''; introDi = ''; }
/* Senza volo, ma da capo: prima partita e intro. */
export function daCapo() { inVolo = null; chiaveGiornata = ''; introDi = ''; }

async function aggiornaTasto() {
    const f = campoScelto();
    aggiornaVolo(f);
    const ok = !!(f?._gl && !f._cant && root.classList.contains('gc3d') && !telefono.matches && f.getClientRects().length);
    tasto.hidden = !ok;
    if (ok && !tAuto) programmaAuto(AUTO_PRIMA);
    if (!ok || tasto.classList.contains('is-via')) return;
    const pr = (await umore(f)) === 'protesta';
    if (tasto.classList.contains('is-via')) return;
    tasto.classList.toggle('is-protesta', pr);
    const pal = await PAL;
    if (!pr && pal?.[f._casa]) tasto.style.setProperty('--g3t', pal[f._casa].bright);
    else tasto.style.removeProperty('--g3t');
    testoTasto.textContent = 'Choreography';
    tasto.title = pr ? 'Last place with a losing record: the home crowd turns on the coach, not on the team' : 'The home crowd holds up every card stunt, one after another';
}
function fineTasto() {
    tasto.classList.remove('is-via');
    tasto.removeAttribute('aria-busy');
    tasto.style.removeProperty('--g3p');
    aggiornaTasto();
}
// quanti = quante coreografie (Infinity = tutte)
async function spettacolo(f, quanti, svela = false, dur = 0) {
    const tipo = await umore(f), S = punteggio(f);
    const tutte = CARTELLI.filter(d => tipoDi(d) === tipo && (!d.quando || d.quando(S)) && (!d.squadra || d.squadra === f._casa));
    // la protesta e' contro l'allenatore, non contro la squadra: ogni due una di sostegno
    const fede = CARTELLI.filter(d => tipoDi(d) === 'fede' || FEDE.includes(d.id));
    const giro = tipo === 'protesta' ? tutte.flatMap((d, i) => i % 2 ? [d, fede[(i >> 1) % fede.length]] : [d]) : tutte;
    const n = Math.min(quanti, giro.length);
    const ids = Array.from({ length: n }, (_, i) => giro[(giriCrt[tipo] + i) % giro.length].id);
    giriCrt[tipo] = (giriCrt[tipo] + n) % giro.length;
    // contro la preda o la bestia nera, ogni tanto, la rivalita': col tasto
    // alla seconda pressione e poi una ogni tre, da sola una per giro.
    // In protesta no: la curva ce l'ha con l'allenatore, non con loro
    const riv = tipo === 'tifo' ? await rivalita(f) : null;
    const derby = riv?.ruolo ? CARTELLI.filter(d => tipoDi(d) === 'rivale' && d.ruolo === riv.ruolo && (!d.contro || d.contro === riv.avv)) : [];
    if (derby.length && (quanti > 1 || premuti++ % 3 === 1)) {
        ids[Math.min(1, ids.length - 1)] = derby[giriCrt.rivale++ % derby.length].id;
    }
    tasto.classList.add('is-via');
    tasto.setAttribute('aria-busy', 'true');
    tasto.title = 'Press again to lower the cards';
    const ok = await alzaGL(f, ids, {
        svela, dur,
        avanza: (x) => tasto.style.setProperty('--g3p', x.toFixed(3)),
        fine: () => { fineTasto(); programmaAuto(AUTO_POI); },
    });
    if (!ok) fineTasto();
}
tasto.addEventListener('click', () => {
    const f = campoScelto();
    if (!f?._gl) return;
    if (tasto.classList.contains('is-via')) { abbassaGL(f); return; }
    spettacolo(f, 1, true, DUR_TASTO);
});
// da solo: solo a scheda visibile, stadio a schermo, niente in corso,
// e mai con le animazioni ridotte
function autoTifo() {
    const f = campoScelto();
    const pronto = f?._gl && !f._gl.fuori && !f._gl.buio && !tasto.hidden && !tasto.classList.contains('is-via');
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || !pronto) { programmaAuto(30e3); return; }
    spettacolo(f, AUTO_QUANTI);
}

let sceltaIdx = 0, chiaveGiornata = '';
// lo swipe e' quello delle pagine a tab (soglie e "il gesto e' di qualcun altro")
const SWIPE = import('./tab-swipe.js?v=1').catch(() => null);
const sceltoIn = (id) => document.querySelector(`#gc-pick-row [data-pick-id="${id}"] .pick-dd-item.is-on`)?.dataset.value || '';
const esc = (t) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function barraPartite() {
    const grid = document.getElementById('gc-matchup-grid');
    const carte = [...grid.querySelectorAll(':scope > .matchup-card')];
    let bar = document.querySelector('.g3-partite');
    if (carte.length < 2) { bar?.remove(); grid.classList.remove('g3-sola'); aggiornaTasto(); grid.dispatchEvent(new Event('g3-partita')); return; }
    // la riga di settimana e anno si riscrive a ogni giornata: si rimette
    if (!bar) {
        bar = document.createElement('nav');
        bar.className = 'g3-partite';
        bar.setAttribute('aria-label', 'Matchups');
        bar.addEventListener('click', (e) => {
            const b = e.target.closest('button[data-i]');
            if (b) mostraPartita(+b.dataset.i);
        });
    }
    const riga = document.getElementById('gc-pick-row');
    if (riga && bar.parentNode !== riga) riga.prepend(bar);
    // giornata nuova: si riparte dalla prima card, quella della squadra del
    // cuore (game-center.js la mette in cima). Lo stesso ridisegno della
    // stessa giornata (punti dal vivo, prossimoCambio) tiene la scelta
    const chiave = [sceltoIn('year'), sceltoIn('week'), ...carte.map(c => [...c.querySelectorAll('.tbl-t')].map(e => e.dataset.nome).join('-'))].join('|');
    if (chiave !== chiaveGiornata) { chiaveGiornata = chiave; sceltaIdx = 0; delete grid.dataset.verso; }
    if (sceltaIdx >= carte.length) sceltaIdx = 0;
    if (!grid._swipe) {
        grid._swipe = true;
        SWIPE.then(m => m?.bindTabSwipe(grid, (dir) => {
            if (!grid.classList.contains('g3-sola')) return;
            const n = grid.querySelectorAll(':scope > .matchup-card').length;
            const j = sceltaIdx + dir;
            if (j >= 0 && j < n) mostraPartita(j);
        }));
    }
    const html = carte.map((c, i) => {
        const ban = c.querySelector('.tbl');
        // nome corto = la prima parola ("Capi dei Pianeti" -> "Capi")
        const n = [...c.querySelectorAll('.tbl-t')].map(e => esc(e.dataset.nome.split(/\s+/)[0]));
        const nl = [...c.querySelectorAll('.tbl-t')].map(e => esc(e.dataset.nome));
        const lg = [...c.querySelectorAll('.tbl-lg')].map(e => esc(e.getAttribute('src') || ''));
        return `<button type="button" class="g3-partita" data-i="${i}" aria-pressed="${i === sceltaIdx}" aria-label="${nl[0] || ''} vs ${nl[1] || ''}" title="${nl[0] || ''} vs ${nl[1] || ''}" style="--tc1:${ban?.style.getPropertyValue('--i1') || '#888'};--tc2:${ban?.style.getPropertyValue('--i2') || '#888'}">
            <img src="${lg[0] || ''}" alt=""><span class="g3-pn">${n[0] || ''}</span><small>vs</small><span class="g3-pn">${n[1] || ''}</span><img src="${lg[1] || ''}" alt=""></button>`;
    }).join('');
    if (bar.innerHTML !== html) bar.innerHTML = html;
    // la scelta sempre in vista, se la barra scorre (telefono stretto)
    SWIPE.then(m => m?.centerActiveTab(bar, bar.querySelector('[aria-pressed="true"]')));
    grid.classList.add('g3-sola');
    carte.forEach((c, i) => c.classList.toggle('g3-scelta', i === sceltaIdx));
    aggiornaTasto();
    grid.dispatchEvent(new Event('g3-partita'));      // il cassetto dei record segue la partita
}
function mostraPartita(i) {
    if (i === sceltaIdx) return;
    // la card entra dal lato verso cui si va, come sfogliando
    document.getElementById('gc-matchup-grid').dataset.verso = i > sceltaIdx ? 'avanti' : 'indietro';
    const campo = (n) => document.querySelectorAll('#gc-matchup-grid > .matchup-card')[n]?.querySelector('.matchup-field-horizontal.gc3d-on');
    const via = campo(sceltaIdx);
    if (via) fermaIntro(via);
    sceltaIdx = i;
    barraPartite();
    const f = campo(i);
    // era nascosta: misure a zero. Si rimisura appena e' in pagina
    if (f) requestAnimationFrame(() => {
        if (sceltaIdx !== i) return;
        adatta(f); trasparenze(f); intro(f);
    });
}
function preparaAltre() {
    if (telefono.matches || !GL_OK) return;
    const altre = [...document.querySelectorAll('#gc-matchup-grid.g3-sola > .matchup-card:not(.g3-scelta) .matchup-field-horizontal.gc3d-on')]
        .filter(f => f._sq && !f._gl && !f._glAvvio);
    if (!altre.length) return;
    const una = () => {
        const f = altre.shift();
        if (!f) return;
        if (f._fuori === undefined) f._fuori = true;
        figureBordo(f);
        if (!f._gl && !f._glAvvio) accendiGL(f);
        if (altre.length) (window.requestIdleCallback || setTimeout)(una, { timeout: 3000 });
    };
    (window.requestIdleCallback || setTimeout)(una, { timeout: 3000 });
}

/* Il contenitore che serve al 3D: campo e giocatori nello stesso
   piano. Adottandolo, andrebbe scritto direttamente nel markup. */
function avvolgi() {
    const nuovi = [];
    document.querySelectorAll('#gc-matchup-grid .matchup-field-horizontal:not(.gc3d-on)').forEach(f => {
        const svg = f.querySelector(':scope > .field-bg');
        const overlay = f.querySelector(':scope > .field-overlay');
        if (!svg || !overlay) return;
        const plane = document.createElement('div');
        plane.className = 'gc3d-plane';
        svg.before(plane);
        plane.append(svg, overlay);
        luci(svg);
        arrotonda(svg);
        // la settimana prima della partita: il campo in preparazione,
        // lo stadio chiuso e poi, nelle ultime ore, acceso piano piano
        f._futura = !!f.closest('.gc-futura');
        f._cant = statoCantiere(oreAlKickoff(f), f._futura);
        const q = f._cant ? f._cant.q : 1;
        f._vuoto = !!f._cant && f._cant.fase !== 'apertura';
        f._riemp = q;
        f.classList.toggle('g3-vuoto', f._vuoto);
        f.classList.toggle('g3-apre', f._cant?.fase === 'apertura');
        // fino al kickoff della giornata (il Thursday Night) il campo
        // e' dei giardinieri: i titolari entrano quando si gioca
        f.classList.toggle('g3-prato', !!f._cant);
        f.style.setProperty('--q', q.toFixed(3));
        // il velo della notte e' DENTRO lo SVG: sul telefono lo SVG e' ruotato e ritagliato
        if (q < 1) svg.insertAdjacentHTML('beforeend', `<rect class="g3-notte" x="-50" y="-50" width="2532" height="1860" fill="#040a18" opacity="${(.72 * (1 - q)).toFixed(3)}"/>`);
        const pittore = f._cant ? cantiere(svg, f._cant.vernice) : null;
        overlay.insertAdjacentHTML('beforebegin', `<div class="gc3d-porte">${panche()}${porta('left')}${porta('right')}${f._cant ? lavoriCampo(f, pittore) : ''}</div>`);
        plane.insertAdjacentHTML('beforebegin', '<div class="gc3d-fasci"></div>');
        // 25 minuti al kickoff: la bandiera stesa aspetta l'inno
        if (f._cant?.bandiera) cerimonia(f.querySelector('.gc3d-porte'));
        f.classList.add('gc3d-on');
        const cardF = f.closest('.matchup-card');
        if (cardF) osservaVeli.observe(cardF);
        popola(f);
        f.querySelectorAll('.formation-slot:not(.bench-slot):not(.oline-x)').forEach(arco);
        nuovi.push(f);
    });
    barraPartite();
    adattaTutti();
    if (nuovi.length) prossimoCambio();
    // la partita nascosta si prepara dopo l'intro, a pagina ferma
    if (nuovi.length) setTimeout(preparaAltre, introDi === chiaveGiornata ? 1500 : 12000);
    // l'intro va a ogni partita che si apre: qui per la giornata nuova, in mostraPartita
    // passando all'altra (chiesto dall'utente). Il ridisegno della stessa giornata no.
    // (non sulle settimane da giocare: lo stadio e' chiuso), e solo sulla
    // partita a schermo: su quella nascosta l'intro restava a meta' e,
    // finche' e' in corso, adatta() non la misura — mostrandola dopo, il
    // campo era senza misure e finiva sopra l'intestazione
    const pieni = nuovi.filter(f => !f._cant && f.getClientRects().length);
    const volo = nuovi.length ? inVolo : null;
    if (volo) {
        inVolo = null;
        introDi = chiaveGiornata;
        const f = campoScelto();
        if (f) entraDalVolo(volo, f); else volo.via();
    } else if (pieni.length && introDi !== chiaveGiornata) {
        introDi = chiaveGiornata;
        pieni.forEach(f => intro(f));
    }
}

/* Sdraiato, il campo occupa molta meno altezza di prima, e in basso:
   il riquadro resterebbe alto come oggi con un vuoto sopra. Qui si
   misura il campo gia' sdraiato (giocatori in piedi compresi), lo si
   solleva a filo e si accorcia il riquadro alla sua altezza vera. */
const telefono = matchMedia('(max-width: 768px)');
// dal telefono al desktop (finestra allargata): quello che manca si costruisce ora
telefono.addEventListener('change', () => { document.querySelectorAll('.matchup-field-horizontal.gc3d-on').forEach(accendi); aggiornaTasto(); });
function adatta(f) {
    const plane = f.querySelector('.gc3d-plane');
    if (!plane || inIntro.has(f)) return;
    // nascosto (un'altra sezione aperta, l'altra partita): misurato adesso
    // darebbe tutto a zero, e tornando il campo restava schiacciato in cima.
    // Si tengono le misure di prima; mostrandolo si rimisura
    if (!f.getClientRects().length) return;
    f.style.height = '';
    plane.style.height = '';
    plane.style.setProperty('--su', '0px');
    if (!root.classList.contains('gc3d')) return;
    const porte = plane.querySelector('.gc3d-porte');
    if (porte) {
        const u = porte.offsetWidth / 2432;
        porte.style.setProperty('--u', `${u}px`);
        // sul telefono le porte sono ingrandite 1.78 nel piano ma non
        // in altezza (scale() e' solo 2D): le altezze lo recuperano
        porte.style.setProperty('--uz', `${telefono.matches ? u * 1.78 : u}px`);
    }
    const h0 = f.offsetHeight;
    // sul telefono il piano riempie il riquadro: gli si fissa l'altezza
    // di prima, se no accorciando il riquadro si accorcerebbe anche lui
    if (telefono.matches) plane.style.height = `${h0}px`;
    const fr = f.getBoundingClientRect();
    let top = plane.getBoundingClientRect().top, bot = plane.getBoundingClientRect().bottom;
    plane.querySelectorAll('.formation-slot, .g3-pezzo, .g3-pp-back, .g3-om').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.height) { top = Math.min(top, r.top); bot = Math.max(bot, r.bottom); }
    });
    const sopra = 8, sotto = 4;
    plane.style.setProperty('--su', `${Math.round(fr.top - top + sopra)}px`);
    f.style.height = `${Math.round(bot - top + sopra + sotto)}px`;
    disegnaFolla(f);
    programmaVeli();
}
const adattaTutti = () => {
    const ff = document.querySelectorAll('.matchup-field-horizontal.gc3d-on');
    ff.forEach(adatta);
};
addEventListener('resize', adattaTutti);
// cambiando tema la folla si ridisegna (la sfumatura va verso il fondo della pagina)
new MutationObserver(adattaTutti).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
// le foto arrivano dopo: la sagoma ha misura fissa, ma il nome no
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') adattaTutti(); }, true);

// uscendo dal Game Center (cambio di hash, sezione nascosta) il tasto sparisce
// e i cartoncini si abbassano; rientrando torna
addEventListener('hashchange', () => requestAnimationFrame(() => {
    const f = campoScelto();
    if (f?._gl && !f.getClientRects().length && tasto.classList.contains('is-via')) abbassaGL(f);
    aggiornaTasto();
    // rientrando (dall'analisi di una partita, da un'altra sezione) il campo
    // si rimisura: mentre era nascosto la finestra puo' aver cambiato misura
    if (document.getElementById('gc-matchup-grid')?.getClientRects().length) adattaTutti();
}));

/* Lo chiama game-center.js. Le card possono essere gia' in pagina (il modulo
   arriva dopo la prima giornata) o arrivare dopo: si avvolgono tutte e due. */
let montato = false;
export function montaStadio() {
    const grid = document.getElementById('gc-matchup-grid');
    if (!grid || montato) return;
    montato = true;
    new MutationObserver(avvolgi).observe(grid, { childList: true });
    avvolgi();
}
