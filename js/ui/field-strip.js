/**
 * La striscia della partita vera: scorebug, campo in prospettiva, ultima
 * giocata. Sta in cima al "dentro la partita" del Live.
 *
 * Il campo del Live (`field-svg.js`) e' un'altra cosa: e' visto dall'alto con
 * UNA end zone in cima, e ci stanno sopra le figurine della formazione
 * fantasy. Qui serve il contrario — il campo intero da bordo campo, con le due
 * end zone ai lati, su cui far correre la palla. Sono due disegni diversi con
 * due scopi diversi, e provare a farne uno solo li rovinerebbe entrambi.
 *
 * Nessun dato, nessuna fetch: riceve uno stato gia' pronto e restituisce
 * markup. Cosi' si prova da solo, senza una partita in corso.
 *
 * Lo stato:
 *   { home:{abbr,name,logo,color,score}, away:{...},
 *     periodo, orologio, down, distance, possesso: 'home'|'away'|null,
 *     toEZ,                         // yard alla end zone di chi attacca
 *     giocata: { testo, titolo, yards, tipo, toEZ, logo } | null,
 *     stato: 'pre'|'in'|'post' }
 */

/* ── Geometria ───────────────────────────────────────────────────────────
   Il campo e' un trapezio: il lato lontano piu' corto di quello vicino. Ogni
   punto si ottiene interpolando fra i due bordi, cosi' la palla e le linee
   stanno sempre sulla prospettiva senza trasformazioni CSS — che con un SVG
   avrebbero sfocato il testo e reso impossibile ancorarci sopra qualcosa. */
const VB_W = 1000;
// Il riquadro sta cucito addosso al campo: con margini larghi l'SVG si portava
// dietro una settantina di pixel vuoti fra il disegno e l'ultima giocata.
// Quello che esce (i pali, la cima della parabola) resta visibile: la classe
// `.fst-campo` non ritaglia.
// Alto quanto serve a porte e parabola: nel riferimento lo spazio sopra il
// campo non e' vuoto, e' il posto dove vive la giocata.
const VB_H = 327;

const LONTANO = { y: 164, x0: 97, x1: 900 };   // bordo in fondo
const VICINO = { y: 293, x0: 46, x1: 956 };    // bordo davanti
const EZ = 0.115;                             // quota di campo presa da una end zone
// Le linee bianche non toccano i bordi: sul campo vero si fermano prima della
// sideline, e disegnarle da sponda a sponda faceva sembrare il manto una
// griglia invece che un campo.
const LINEA_DA = 0.05;
const LINEA_A = 0.95;
// Lo storico del drive corre fra i numeri e la linea laterale di sotto. Ogni
// volta che il drive cambia verso scala di una corsia: vedi `storicoDrive`.
const V_STORICO = 0.915, V_STORICO_MIN = 0.78, CORSIA = 0.065;
const SPESSORE = 3;

/** Punto del campo: `u` da 0 (end zone sinistra) a 1 (destra), `v` da 0
 *  (fondo) a 1 (davanti). */
function P(u, v) {
    const y = LONTANO.y + (VICINO.y - LONTANO.y) * v;
    const x0 = LONTANO.x0 + (VICINO.x0 - LONTANO.x0) * v;
    const x1 = LONTANO.x1 + (VICINO.x1 - LONTANO.x1) * v;
    return [x0 + (x1 - x0) * u, y];
}

const punto = (u, v) => P(u, v).map(n => n.toFixed(1)).join(',');

/* Gli id di `defs` e `clipPath` vivono nel documento, non nell'SVG che li
   contiene: con due strisce a schermo la seconda ereditava le definizioni
   della prima. Ogni istanza si prende il suo suffisso. */
let nIstanza = 0, nTratto = 0;
let ID = '0';
const rifId = (nome) => `fst-${nome}-${ID}`;

/** Dalla yard di gioco (0-100, 0 = end zone sinistra) alla coordinata `u`,
 *  tenendo conto che le due end zone occupano una fetta del disegno. */
const uDaYard = (y) => EZ + (Math.max(0, Math.min(100, y)) / 100) * (1 - 2 * EZ);

/**
 * `toEZ` e' relativo a chi attacca ("quanto mi manca alla end zone
 * avversaria"). Qui si passa a una scala assoluta 0-100 con lo zero a
 * sinistra, dove sta sempre l'OSPITE — come sugli scorebug in TV.
 *
 * Di conseguenza: l'ospite difende a sinistra e attacca verso destra, quindi
 * la palla sta a 100 - toEZ; la squadra di casa fa il contrario e sta a toEZ.
 * Invertendo le due, il punt partiva dalla meta' campo sbagliata e volava
 * dalla parte opposta.
 */
function yardAssoluta(toEZ, possesso) {
    if (toEZ == null) return null;
    return possesso === 'away' ? 100 - toEZ : toEZ;
}

/** Da che parte si guadagna terreno: l'ospite verso destra, la casa a sinistra. */
const versoDi = (possesso) => (possesso === 'away' ? 1 : -1);

/* ── Disegno ───────────────────────────────────────────────────────────
   La geometria e' MISURATA sul riferimento, non stimata a occhio: campo
   poco convergente (il bordo lontano e' l'88% del vicino, non il 69%) e
   molto schiacciato (alto il 14% della larghezza, non il 21%). Andare a
   sentimento dava un campo troppo "a imbuto" e troppo alto, che e' la prima
   cosa che si notava nel confronto. */

/** Angoli smussati su un quadrilatero in prospettiva: il campo e' un tappeto,
 *  non un foglio tagliato con la forbice. */
function tappeto(r = 14, mu = 0, mv = 0) {
    const A = P(mu, mv), B = P(1 - mu, mv), C = P(1 - mu, 1 - mv), D = P(mu, 1 - mv);
    const verso = (da, a, q) => [da[0] + (a[0] - da[0]) * q, da[1] + (a[1] - da[1]) * q];
    const q = (p1, p2) => {
        const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        return Math.min(0.5, r / (d || 1));
    };
    const f = (n) => n.map(v => v.toFixed(1)).join(',');
    return `M${f(verso(A, B, q(A, B)))}
            L${f(verso(B, A, q(A, B)))} Q${f(B)} ${f(verso(B, C, q(B, C)))}
            L${f(verso(C, B, q(B, C)))} Q${f(C)} ${f(verso(C, D, q(C, D)))}
            L${f(verso(D, C, q(C, D)))} Q${f(D)} ${f(verso(D, A, q(D, A)))}
            L${f(verso(A, D, q(D, A)))} Q${f(A)} ${f(verso(A, B, q(A, B)))} Z`;
}

/** Il quadrilatero fra due yard: serve alle strisce d'erba e alle end zone. */
function fascia(u0, u1) {
    return `M${punto(u0, 0)} L${punto(u1, 0)} L${punto(u1, 1)} L${punto(u0, 1)} Z`;
}

/** L'inclinazione della yard line a quel punto, in gradi. */
function inclinazione(u) {
    const [xt] = P(u, 0);
    const [xb] = P(u, 1);
    return Math.atan2(xb - xt, VICINO.y - LONTANO.y) * 180 / Math.PI;
}

/** Erba tagliata a strisce larghe, alternate, ben visibili come allo stadio. */
function erba() {
    const out = [`<path d="${fascia(0, 1)}" fill="url(#${rifId('erba')})"/>`];
    for (let y = 0; y < 100; y += 20) {
        out.push(`<path d="${fascia(uDaYard(y), uDaYard(Math.min(100, y + 10)))}"
            fill="#ffffff" opacity="0.1"/>`);
    }
    return out.join('');
}

/** Solo le linee da 10: nel riferimento non c'e' il pettine da 5 in 5. */
function yardLines() {
    const out = [];
    for (let y = 10; y <= 90; y += 10) {
        const u = uDaYard(y);
        const [x1, y1] = P(u, LINEA_DA), [x2, y2] = P(u, LINEA_A);
        out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}"
            x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"
            stroke="rgba(255,255,255,0.8)" stroke-width="${SPESSORE}"/>`);
    }
    return out.join('');
}

/**
 * I numeri sul manto: solo 20 / 50 / 20, grandi, con la freccia verso la end
 * zone piu' vicina. Schiacciati in verticale, perche' un numero dipinto per
 * terra e guardato di sbieco si accorcia — e la prospettiva la fa quella,
 * non la rotazione.
 */
function numeri() {
    const SCHIACCIA = 0.58;
    return [20, 50, 80].map(y => {
        const u = uDaYard(y);
        const [x, yy] = P(u, 0.66);
        const n = y === 50 ? 50 : 20;
        const freccia = y === 50 ? '' : (y < 50 ? -1 : 1);
        const fx = freccia ? x + freccia * 42 : 0;
        return `
        <g transform="translate(${x.toFixed(1)},${yy.toFixed(1)}) scale(1,${SCHIACCIA})">
            <text x="0" y="0" class="fst-num">${n}</text>
        </g>
        ${freccia ? `<path class="fst-freccia" transform="translate(${fx.toFixed(1)},${yy.toFixed(1)})"
            d="M${freccia * 9},0 L${-freccia * 2},-6 L${-freccia * 2},6 Z"/>` : ''}`;
    }).join('');
}

/* In quante strisce si taglia il logo per farlo stare nel piano del campo.
   Sedici bastano: le giunture non si vedono e restano trentadue elementi in
   tutto, che e' poco per un disegno gia' fatto di centinaia di nodi. */
const FETTE = 16;

/**
 * Il logo DISTESO nel piano del campo, dentro la end zone.
 *
 * Non e' una rotazione, ed e' il punto in cui avevo sbagliato: la end zone e'
 * un TRAPEZIO — le sue due righe verticali convergono verso il fondo, perche'
 * il campo si stringe andando lontano — quindi nessun angolo puo' squadrarle
 * entrambe. Allineando il logo alla riga interna resta storto sull'esterna, e
 * viceversa.
 *
 * Un `<image>` SVG pero' accetta solo trasformazioni affini, e un'affine manda
 * rettangoli in rettangoli: il trapezio non lo sa fare. Si taglia allora il
 * logo in strisce sottili — lungo la direzione che a schermo diventa la
 * profondita' — e ognuna prende la SUA affine, calcolata con la stessa
 * `P(u, v)` che disegna il campo. Su una striscia sola l'errore e' invisibile;
 * messe in fila compongono il trapezio.
 *
 * Il vantaggio di passare da `P` invece che da numeri a mano: se un domani
 * cambia la prospettiva del campo, il logo la segue da solo.
 */
function logoDisteso(lato, logo) {
    if (!logo) return '';
    const [u0, u1] = lato === 'l' ? [0, EZ] : [1 - EZ, 1];
    const um = (u0 + u1) / 2;
    // Quanto occupa: una frazione della end zone in larghezza, e una fetta
    // centrale in profondita'.
    // Misure prese per stare quanto il logo di prima, 52x35 unita': a occhio
    // riempiva la end zone, e coricato la riempiva ancora di piu'.
    const du = (u1 - u0) * 0.22;
    const dv = 0.14;
    const S = 100;                       // lato del quadrato sorgente

    /*
     * Il quarto di giro sta qui, nella CORRISPONDENZA fra gli assi: l'altezza
     * del logo corre lungo il campo (u) e la sua larghezza lungo la
     * profondita' (v). A sinistra la cima del logo guarda verso il fondo
     * campo, a destra dalla parte opposta — cosi' le due scritte si leggono
     * ognuna dalla sua parte, come nelle end zone vere.
     */
    const uSu = lato === 'l' ? um - du : um + du;    // sorgente y = 0
    const uGiu = lato === 'l' ? um + du : um - du;   // sorgente y = S
    const vSx = lato === 'l' ? 0.5 + dv : 0.5 - dv;  // sorgente x = 0
    const vDx = lato === 'l' ? 0.5 - dv : 0.5 + dv;  // sorgente x = S

    const pezzi = [], tagli = [];
    for (let k = 0; k < FETTE; k++) {
        const xa = (k * S) / FETTE;
        // un filo di sovrapposizione: senza, fra una striscia e l'altra
        // resta una riga di sfondo larga meno di un pixel ma visibile
        const xb = ((k + 1) * S) / FETTE + 0.35;
        const va = vSx + (vDx - vSx) * (xa / S);
        const vb = vSx + (vDx - vSx) * (xb / S);

        const [x00, y00] = P(uSu, va);     // sorgente (xa, 0)
        const [x10, y10] = P(uGiu, va);    // sorgente (xa, S)
        const [x01, y01] = P(uSu, vb);     // sorgente (xb, 0)

        // matrix(a,b,c,d,e,f):  x' = a·x + c·y + e
        const a = (x01 - x00) / (xb - xa);
        const bb = (y01 - y00) / (xb - xa);
        const c = (x10 - x00) / S;
        const d = (y10 - y00) / S;
        const e = x00 - a * xa;
        const f = y00 - bb * xa;

        // Le clipPath si dichiarano UNA volta sola: le strisce vengono
        // disegnate due volte (alone e logo) e ripetere le definizioni
        // avrebbe messo nel documento trentadue id doppi.
        const id = rifId(`ez${lato}${k}`);
        tagli.push(`<clipPath id="${id}"><rect x="${xa.toFixed(2)}" y="0"
            width="${(xb - xa).toFixed(2)}" height="${S}"/></clipPath>`);
        pezzi.push(`
        <g clip-path="url(#${id})"
           transform="matrix(${a.toFixed(4)},${bb.toFixed(4)},${c.toFixed(4)},${d.toFixed(4)},${e.toFixed(2)},${f.toFixed(2)})">
            <image href="${logo}" x="0" y="0" width="${S}" height="${S}"
                   preserveAspectRatio="xMidYMid meet"/>
        </g>`);
    }
    /*
     * Due passate. Sotto l'alone bianco, che senza i loghi scuri sparivano
     * dentro le end zone scure; sopra il logo vero, non filtrato.
     *
     * Filtrando il gruppo unico, come si faceva prima, `feMorphology`
     * lavorava sull'immagine gia' composta e amplificava le microdifferenze
     * di alfa lungo i tagli: le sedici strisce si vedevano una per una.
     * Nell'alone quelle differenze finiscono dentro una sagoma bianca piena e
     * spariscono, e il logo sopra non passa per nessun filtro.
     */
    const strisce = pezzi.join('');
    return `
    <defs>${tagli.join('')}</defs>
    <g opacity="0.95" filter="url(#${rifId('alone')})" aria-hidden="true">${strisce}</g>
    <g opacity="0.95">${strisce}</g>`;
}

function endZone(lato, colore, logo) {
    const [u0, u1] = lato === 'l' ? [0, EZ] : [1 - EZ, 1];
    const d = fascia(u0, u1);
    const um = (u0 + u1) / 2;
    /*
     * Solo il logo, al centro della end zone. La sigla accanto raddoppiava la
     * stessa informazione — sta gia' nello scorebug sopra — e in due lettere
     * larghe quanto la end zone finiva per coprire il logo.
     *
     * Il logo e' CORICATO come sul campo vero: guardando la partita da bordo campo, la
     * scritta nella end zone di sinistra si legge girando la testa a sinistra
     * e quella di destra girandola a destra. Quindi -90 gradi a sinistra e
     * +90 a destra. La rotazione sta DENTRO allo schiacciamento verticale
     * (l'ordine dei transform e' dall'ultimo al primo): prima si gira il
     * disegno, poi la prospettiva lo accorcia, come farebbe con qualunque
     * cosa dipinta sul manto.
     */
    // Sotto va il nero: senza, una squadra dal colore scuro (il verde dei
    // Packers) finiva a filo dell'erba e la end zone spariva.
    const uG = lato === 'l' ? u1 : u0;
    const [gx0, gy0] = P(uG, LINEA_DA), [gx1, gy1] = P(uG, LINEA_A);
    return `
    <path d="${d}" fill="#0b0d0f"/>
    <path d="${d}" fill="${colore}"/>
    <path d="${d}" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="${SPESSORE}"
          stroke-linejoin="round"/>
    <line x1="${gx0.toFixed(1)}" y1="${gy0.toFixed(1)}" x2="${gx1.toFixed(1)}" y2="${gy1.toFixed(1)}"
          stroke="#fff" stroke-width="${SPESSORE}" opacity="0.92"/>
    ${logoDisteso(lato, logo)}`;
}

/**
 * Le porte, come quelle vere: un palo che sale dietro la linea di fondo,
 * si piega a collo d'oca verso il campo e regge la traversa a sbalzo, da cui
 * partono i due montanti alti. Sono la cosa piu' alta del disegno dopo
 * l'arco, e stanno FUORI dal verde.
 */
/**
 * Dove deve passare un field goal: il centro della traversa, appena sopra.
 * E' la stessa geometria di `pali()` — se cambia una, va cambiata l'altra, e
 * per questo i numeri stanno qui in un posto solo.
 */
const PORTA = { alt: 52, collo: 18, semi: 15, su: 76 };

function centroPorta(lato) {
    const u = lato === 'l' ? 0 : 1;
    const [px, py] = P(u, 0.5);
    const dentro = lato === 'l' ? 1 : -1;
    // A meta' altezza dei montanti, non sulla traversa: finendo sulla traversa
    // la palla sembrava fermarsi contro il palo invece di passarci sopra.
    return [px + dentro * PORTA.collo, py - PORTA.alt - PORTA.su * 0.5];
}

function pali(lato) {
    // Il piede sta SUL campo, sulla linea di fondo e a meta' della sua
    // larghezza: nel nostro punto di vista la larghezza del campo e' la
    // profondita', quindi v = 0.5. Prima lo mettevo a v = 0 e la porta
    // restava per aria dietro al disegno invece di poggiare sull'erba.
    const u = lato === 'l' ? 0 : 1;
    const [px, py] = P(u, 0.5);
    const dentro = lato === 'l' ? 1 : -1;   // da che parte sporge la traversa

    const trav = py - PORTA.alt;            // quota della traversa
    const collo = PORTA.collo;              // sbalzo in avanti
    const semi = PORTA.semi;                // mezza traversa
    const su = PORTA.su;                    // quanto salgono i montanti

    // La traversa e' parallela alla linea di meta, quindi in prospettiva e'
    // inclinata come lei: orizzontale sembrava incollata sopra al disegno.
    const [gx0, gy0] = P(u, 0), [gx1, gy1] = P(u, 1);
    const len = Math.hypot(gx1 - gx0, gy1 - gy0) || 1;
    const dx = (gx1 - gx0) / len, dy = (gy1 - gy0) / len;

    const cx = px + dentro * collo;   // centro della traversa, a sbalzo
    const ax = cx - semi * dx, ay = trav - semi * dy;   // estremo lontano
    const bx = cx + semi * dx, by = trav + semi * dy;   // estremo vicino
    const f = (n) => n.toFixed(1);

    // Il collo d'oca si piega IN ALTO, dove incontra la traversa: sale dritto
    // dall'erba e solo in cima si sporge in avanti. Curvarlo in basso, dove
    // tocca il campo, e' l'opposto di come sono fatte le porte vere.
    // Il palo non regge la traversa al centro: nel disegno di riferimento si
    // innesta sull'ESTREMO piu' lontano — e' quello dietro, e visto di sbieco
    // finisce li'. Sale dritto dall'erba e si piega solo in cima.
    return `
    <g class="fst-pali">
        <path d="M${f(px)},${f(py)} L${f(px)},${f(ay + 30)}
                 Q${f(px)},${f(ay)} ${f(ax)},${f(ay)}"/>
        <path d="M${f(ax)},${f(ay)} L${f(bx)},${f(by)}"/>
        <path d="M${f(ax)},${f(ay)} L${f(ax)},${f(ay - su)}"/>
        <path d="M${f(bx)},${f(by)} L${f(bx)},${f(by - su)}"/>
    </g>`;
}

/**
 * La giocata. L'arco esce SOPRA il campo — nel riferimento e' la cosa che
 * salta all'occhio, e tenerlo dentro al verde lo faceva sembrare un graffio.
 * Il ritratto sta appeso a un'asta verticale piantata dove la palla e'
 * arrivata, non sospeso a mezz'aria.
 */
/* ── Com'e' fatta una giocata ─────────────────────────────────────────
 *
 * Due cose diverse, che si riconoscono prima di leggere:
 *  - cio' che VOLA e' una scia che si allarga verso l'arrivo, col pallone vero
 *    in testa, la sua ombra sull'erba e il velo di luce fra la scia e terra;
 *  - cio' che CORRE e' una freccia sdraiata sul prato, calcolata in yard e poi
 *    messa in prospettiva: fatta in pixel sembrava incollata sopra al disegno.
 * Le giocate gia' viste sono la CATENA del drive (`.fst-passato`), da dov'e'
 * partito fin li': tutte sulla stessa linea, dritte le corse, a palombella i lanci.
 */
const n1 = (n) => n.toFixed(1);
const coloreDi = (poss) => poss === 'home' ? 'var(--fst-casa)' : poss === 'away' ? 'var(--fst-osp)' : '#fff';
/** Come `uDaYard`, ma puo' entrare nella end zone: un touchdown finisce dentro. */
const uLibera = (y) => EZ + (Math.max(-9, Math.min(109, y)) / 100) * (1 - 2 * EZ);

/** La scia: una quadratica con spessore, sottile alla partenza e piena all'arrivo. */
function scia(x1, y1, cx, cy, x2, y2, da, a) {
    const su = [], giu = [], N = 30;
    for (let i = 0; i <= N; i++) {
        const t = i / N, q = 1 - t, w = da + (a - da) * t;
        const x = q * q * x1 + 2 * q * t * cx + t * t * x2, y = q * q * y1 + 2 * q * t * cy + t * t * y2;
        const tx = q * (cx - x1) + t * (x2 - cx), ty = q * (cy - y1) + t * (y2 - cy), l = Math.hypot(tx, ty) || 1;
        su.push(`${n1(x - ty / l * w)},${n1(y + tx / l * w)}`);
        giu.unshift(`${n1(x + ty / l * w)},${n1(y - tx / l * w)}`);
    }
    return `M${su.join('L')}L${giu.join('L')}Z`;
}

/** La freccia sul prato da una yard all'altra; '' se lo spostamento non fa una freccia. */
// Non i 53 yard veri: il disegno schiaccia la profondita' molto piu' della
// larghezza, e con la misura vera una freccia di traverso aveva la punta storta.
const LARGO_CAMPO = 24;
function freccia(ya, yb, va, vb) {
    const dz = (vb - va) * LARGO_CAMPO, dist = Math.hypot(yb - ya, dz);
    if (dist < 1) return '';
    // un nastro solo che nell'ultimo tratto si affila fino alla punta: niente alette
    const punta = Math.min(6, dist * 0.55) / dist, asta = 0.78;
    // parte dritta e poi piega verso il lato della corsa
    const c = (t) => { const k = t * t * (3 - 2 * t); return [ya + (yb - ya) * t, va * LARGO_CAMPO + dz * k]; };
    const lati = [[], []], N = 22;
    const giu = (y, z) => punto(uLibera(y), z / LARGO_CAMPO);
    const norma = (t) => {
        const [a0, b0] = c(Math.max(0, t - 0.02)), [a1, b1] = c(Math.min(1, t + 0.02)), l = Math.hypot(a1 - a0, b1 - b0) || 1;
        return [-(b1 - b0) / l, (a1 - a0) / l];
    };
    for (let i = 0; i <= N; i++) {
        const t = i / N, [y, z] = c(t), [ny, nz] = norma(t);
        const w = asta * Math.min(0.72 + 0.28 * t, (1 - t) / punta);
        lati[0].push(giu(y + ny * w, z + nz * w));
        lati[1].unshift(giu(y - ny * w, z - nz * w));
    }
    return `M${[...lati[0], ...lati[1]].join('L')}Z`;
}

const frecciaSVG = (d, cls = '') => !d ? '' : `
            <path class="fst-freccia-sotto ${cls}" d="${d}" transform="translate(0,3.2)"/>
            <path class="fst-freccia ${cls}" d="${d}"/>`;

const PALLONE = `<path class="fst-pallone" d="M-12.5,0Q-6,-8.2 0,-8.2T12.5,0Q6,8.2 0,8.2T-12.5,0Z"/>
                <path class="fst-pallone-luce" d="M-9,-2.6Q0,-8 9,-2.6"/>
                <path class="fst-pallone-riga" d="M-8.2,-4.6Q-6.6,0 -8.2,4.6M8.2,-4.6Q6.6,0 8.2,4.6M-4,-1.4H4M-2.4,-3.2V.4M0,-3.2V.4M2.4,-3.2V.4"/>`;

/**
 * Il pallone in volo. La parabola e' scomposta: avanza a velocita' costante
 * (`fst-vx`) mentre sale e scende (`fst-vy`) — cosi' basta il CSS, e resta
 * esattamente sulla scia, che si scopre alla stessa velocita'.
 */
function inVolo(x1, y1, cx, cy, x2, y2, gx, gy) {
    const pend = (dx, dy) => Math.atan(dy / (dx || 0.01)) * 180 / Math.PI;
    return `
            <g transform="translate(${n1(x1)},${n1(y1)})"><g class="fst-vx" style="--dx:${n1(gx - x1)}px;--dy:${n1(gy - y1)}px"><ellipse class="fst-pallone-ombra" rx="10" ry="3.6"/></g></g>
            <g transform="translate(${n1(x1)},${n1(y1)})"><g class="fst-vx" style="--dx:${n1(x2 - x1)}px;--dy:${n1(y2 - y1)}px"><g class="fst-vy" style="--su:${n1((cy - (y1 + y2) / 2) / 2)}px"><g class="fst-vr" style="--r0:${n1(pend(cx - x1, cy - y1))}deg;--r1:${n1(pend(x2 - cx, y2 - cy))}deg">
                ${PALLONE}</g></g></g></g>`;
}

/**
 * Il tratto di una giocata.
 */
function tratto(g, possesso, corrente, lato, attr = '') {
    // Su un calcio il ritorno comincia dove la palla ATTERRA, non dalla
    // `start` del tabellino: quella e' un punto di comodo che non combacia
    // col referto, e faceva partire la corsa da meta' campo.
    const da = yardAssoluta(g.toEZ, possesso);
    if (da == null) return { svg: '', x1: 0, y1: 0, x2: 0, y2: 0 };
    // Che tipo di giocata e', prima di ogni calcolo: l'arrivo e la partenza
    // dipendono da questo, e dichiararlo dopo mandava tutto in errore.
    const incompleto = g.tipo === 'incomplete';
    const calcio = g.tipo === 'fg';
    const allontana = g.tipo === 'kick';        // punt e kickoff
    const aereo = g.tipo === 'pass' || incompleto || calcio || allontana;

    const yards = Number(g.yards) || 0;
    const verso = versoDi(possesso);
    /*
     * Dove finisce la palla lo dice il tabellino, non l'aritmetica. Su un
     * kickoff "kicks 63 yards from CIN 35 to PHI 2" le yard del testo sono
     * quelle VOLATE dal pallone, ma per chi riceve la palla ARRETRA — e
     * ESPN mette come attacco proprio il ricevente. Sommando le yard il
     * calcio partiva dalla parte sbagliata e finiva fuori campo.
     * `toEZFine` e' `end.yardsToEndzone`: sui touchdown vale 0, cioe' la end
     * zone, e su tutto il resto e' il punto vero d'arrivo.
     */
    /*
     * Un calcio sono DUE momenti della stessa giocata: il pallone che vola
     * dal piede a dove cade, e la corsa di chi lo raccoglie. Le tre posizioni
     * vengono da tre posti diversi, ed e' per questo che mescolarle era cosi'
     * facile: il PIEDE dal referto ("from PIT 35"), l'ATTERRAGGIO dal referto
     * ("to BUF 3"), la FINE DEL RITORNO dal tabellino (`end`). La `start` del
     * tabellino, su un calcio, non e' nessuna delle tre.
     */
    const spostata = !!g.penalita && /enforced/i.test(g.testo || '') && g.toEZFine !== g.toEZ;
    const a = (allontana && g.atterra != null)
        ? g.atterra
        // un incompleto per ESPN finisce dov'e' cominciato: vale la profondita' del lancio
        // (non se una penalita' l'ha spostato: li' la fine e' quella vera)
        : g.toEZFine != null && (!incompleto || spostata)
            ? yardAssoluta(g.toEZFine, possesso)
            : Math.max(0, Math.min(100, da + (yards || (incompleto ? (g.profondita === 'deep' ? 18 : 8) : 0)) * verso));
    const vDa = 0.55;
    // Un calcio parte e arriva in mezzo al campo: non ha un lato, e mandarne
    // l'arrivo di traverso lasciava il ritorno a partire dal centro mentre la
    // palla era caduta di lato. Il lato vale per passaggi e corse.
    const vLato = (allontana || calcio || g.lato === 'middle' || !g.lato)
        ? 0.55
        : ((g.lato === 'left') === (verso > 0) ? 0.26 : 0.84);
    /*
     * Una penalita' "No Play" cancella quello che era successo. La riga gialla
     * allora non e' un'azione ma la MISURA del fazzoletto: torna indietro
     * dritta, senza lato e senza campanile, perche' nessuno ha corso quelle
     * dieci yard all'indietro. Il lato e la parabola restano all'azione
     * annullata, che si disegna a parte.
     */
    const annulla = !!(g.penalita && g.annullata);
    // su una giocata corta lo spostamento di lato si riduce: la freccia diventava
    // tutta traversa, con la punta larga il doppio dell'asta
    // (e chi perde yard torna indietro dritto)
    const vA = annulla || (!aereo && !allontana && yards < 0) ? vDa : vDa + (vLato - vDa) * Math.min(1, (Math.abs(a - da) + (aereo ? 6 : 2)) / 15);

    const f = (n) => n.toFixed(1);

    /*
     * Da dove parte il calcio, e qui i due casi si comportano al contrario.
     *
     * PUNT: chi calcia e' ancora l'attacco (e' un quarto down), quindi la
     * posizione del tabellino E' il piede del calciatore — misurato: PIT
     * punta con `toEZ 62`, cioe' la propria 38, che e' esattamente da dove
     * parte. Va bene `da`.
     *
     * KICKOFF: l'attacco per ESPN e' gia' chi RICEVE, e la posizione e' il
     * punto di raccolta. Li' il piede lo dice solo il referto ("from PIT 35"),
     * e per fortuna i kickoff quel pezzo di testo ce l'hanno sempre.
     */
    /*
     * Da dove parte il calcio.
     *
     * KICKOFF: il piede lo dice il referto ("from PIT 35"), e i kickoff quel
     * pezzo di testo ce l'hanno sempre.
     *
     * PUNT: il referto non dice "from", e sulla posizione ESPN cambia
     * convenzione — `yardsToEndzone` li' si misura dalla PROPRIA end zone,
     * non da quella attaccata come in tutte le altre giocate. Verificato su
     * 18 punt di due partite: `100 - toEZ` azzecca 18 volte, la formula
     * normale 6. Sulle giocate ordinarie invece la formula normale resta
     * quella giusta (74 su 75), quindi la deroga vale solo qui.
     */
    // Una corsa parte da DIETRO la linea, come il running back: quella da due
    // yard cosi' si vede, e quanto ha guadagnato lo dice la linea di scrimmage.
    // Sack e perdite partono dalla linea e tornano indietro.
    const corre = !aereo && !annulla && yards >= 0 && !/sacked/i.test(g.testo || '');
    const inizio = corre ? da - 4 * verso
        : !allontana ? da
        : g.parte != null ? g.parte
        : Math.max(0, Math.min(100, 100 - g.toEZ));
    const [x1, y1] = P(uLibera(inizio), vDa);
    // Un field goal finisce FRA I PALI, non su una yard line: l'arrivo e' il
    // centro della traversa della porta che si sta attaccando.
    // un touchdown finisce DENTRO la end zone, non sulla linea
    const dentro = (y) => (g.segna && y <= 0.5 ? -5 : g.segna && y >= 99.5 ? 105 : y);
    const aDis = calcio || allontana ? a : dentro(a);
    const [x2, y2] = calcio
        ? centroPorta(verso > 0 ? 'r' : 'l')
        : P(uLibera(aDis), vA);

    // L'arco: un solo punto di controllo, alzato sopra la corda. Sul calcio
    // la palla parte da terra e arriva alta, quindi la gobba sta piu' avanti.
    // Tre voli diversi: il punt e il kickoff vanno altissimi a campanile, il
    // field goal e' teso perche' deve solo scavalcare la traversa, e la corsa
    // non vola affatto — li' la linea e' dritta, non una curva schiacciata.
    // 145 e' il massimo che ci sta: il vertice di una quadratica sale di
    // `picco` sopra la corda, e piu' in su il calcio finirebbe sopra lo
    // scorebug invece che in cielo.
    // Il campanile va commisurato allo spostamento DISEGNATO: su un kickoff
    // ricevuto sulla propria 3 e riportato alla 26 il tratto e' corto, e un
    // picco fisso ci disegnava sopra un arco altissimo e sottile come un ago.

    // Il tratto principale di un calcio col volo gia' disegnato e' il RITORNO,
    // e un ritorno e' una corsa: piatta.
    const picco = annulla ? 0
        : allontana ? Math.max(60, Math.min(145, Math.abs(a - inizio) * 2.2))
        : calcio ? 70
        : aereo ? Math.max(20, Math.min(62, Math.abs(a - da) * 1.1))
        : 0;
    const cx = calcio ? x1 + (x2 - x1) * 0.5 : (x1 + x2) / 2;
    const cy = Math.min(y1, y2) - picco * 2;
    const senzaPunta = incompleto || (calcio && !g.buono);

    // Il calcio non e' terreno guadagnato: grigio se entra, rosso se no.
    // Il calcio non e' terreno guadagnato ma nemmeno un fondale: prende un
    // colore suo, cosi' si distingue dal ritorno che gli sta accanto.
    // Il giallo del fazzoletto: una giocata con penalita' si riconosce prima
    // di leggere il testo, e sovrascrive l'esito perche' spesso lo annulla.
    const cat = g.penalita ? 'pen'
        : allontana ? 'kick'
        : calcio ? (g.buono ? 'kick' : 'to')
        : g.segna ? 'sc' : (g.persa || incompleto) ? 'to'
        : yards > 0 ? 'gain' : yards < 0 ? 'loss' : 'none';
    // Il tratto si scopre dal punto di PARTENZA: verso sinistra si apre da
    // destra. Aperto sempre da sinistra, un calcio di casa sembrava partire
    // da dove la palla atterra e finire al piede.
    const sx = (da, a) => (a < da ? ' fst-linea--sx' : '');
    const stato = corrente === null ? '' : corrente ? ' is-cur' : ' is-dim';

    const vola = aereo && !annulla;

    // Il RITORNO: dalla caduta a dove il ricevitore viene fermato. Fa parte
    // della stessa giocata del calcio, quindi si accende insieme a lui invece
    // di restare grigio come lo sfondo.
    let ritorno = '';
    /*
     * Un ritorno finito in touchdown non dice mai dove finisce: il referto si
     * ferma alle yard — "K.Wetjen for 45 yards, TOUCHDOWN" — e non c'e' il
     * "to XXX N" che `volodelCalcio` cerca. Senza fine il ritorno non veniva
     * proprio disegnato, e la festa finiva nella end zone del calcio invece
     * che in quella in cui si era segnato. La end zone giusta e' quella alle
     * spalle di chi ha calciato: il ritorno corre all'indietro rispetto al volo.
     */
    // Il verso lo da' `inizio`, non `g.parte`: su "T.Doman punts 44 yards to
    // BUF 45" il referto non scrive da dove si calcia, e col solo `parte` il
    // ripiego non si accendeva mai — proprio sul caso che doveva risolvere.
    const fineRit = g.fineRitorno != null ? g.fineRitorno
        : (allontana && g.segna && g.atterra != null)
            ? (a > inizio ? 0 : 100)
            : null;
    let xFine = x2;
    if (allontana && g.atterra != null && fineRit != null) {
        const fine = fineRit;
        if (Math.abs(fine - a) > 0.5) {
            const [rx1] = P(uDaYard(a), vDa), [rx2, ry2] = P(uLibera(dentro(fine)), vA);
            ritorno = `<g class="fst-c-${g.segna ? 'sc' : 'gain'}">${frecciaSVG(freccia(a, dentro(fine), vDa, vA), `fst-ritorno${sx(rx1, rx2)}`)}</g>`;
            xFine = rx2;
        }
    }

    /*
     * L'azione cancellata: bianca e spenta, perche' e' successa davvero ma non
     * conta. Tiene il LATO suo (una corsa "left end" resta sulla sinistra):
     * a raddrizzarla anche lei si sarebbero visti due tratti sovrapposti sulla
     * stessa riga, e non si capiva piu' quale fosse quale.
     */
    let cancellata = '';
    let annX = null, annY = null;
    if (annulla && g.annullata.yards != null) {
        const yAnn = Number(g.annullata.yards) || 0;
        const aAnn = Math.max(0, Math.min(100, da + yAnn * verso));
        const [ax1, ay1] = P(uDaYard(da), vDa);
        const [ax2, ay2] = P(uDaYard(aAnn), vLato);
        annX = ax2; annY = ay2;
        cancellata = `
            <path class="fst-cancellata${sx(ax1, ax2)}"
                  d="M${f(ax1)},${f(ay1)} L${f(ax2)},${f(ay2)}"/>
            <g class="fst-x" transform="translate(${f((ax1 + ax2) / 2)},${f((ay1 + ay2) / 2)})">
                <path d="M-9,-9 L9,9"/><path d="M9,-9 L-9,9"/></g>`;
    }

    // L'ombra corre sull'erba: su un field goal arriva al piede della porta.
    const [gx, gy] = calcio ? P(verso > 0 ? 1 : 0, 0.5) : [x2, y2];
    const largo = allontana || calcio ? 3.6 : 3.2, idV = rifId(`velo${++nTratto}`);
    const volo = !vola ? '' : `
            <linearGradient id="${idV}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(Math.min(y1, y2) - picco)}" x2="0" y2="${f(Math.max(y1, y2))}">
                <stop offset="0" stop-color="currentColor" stop-opacity=".42"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
            <path class="fst-ombra-volo${sx(x1, x2)}" d="M${f(x1)},${f(y1 - 0.1)}L${f(gx)},${f(gy)}"/>
            <path class="fst-velo${sx(x1, x2)}" fill="url(#${idV})" d="M${f(x1)},${f(y1)}Q${f(cx)},${f(cy)} ${f(x2)},${f(y2)}L${f(gx)},${f(gy)}Z"/>
            <path class="fst-scia${sx(x1, x2)}" d="${scia(x1, y1, cx, cy, x2, y2, 1.2, largo)}"/>
            <path class="fst-scia-luce${sx(x1, x2)}" d="${scia(x1, y1, cx, cy, x2, y2, 0.2, largo * 0.3)}"/>`;
    // Cosa lascia nello storico del drive. Calci, lanci a vuoto e palle perse
    // non lo spostano e non ci entrano. Bordo giallo = penalita' applicata,
    // rosso = sack.
    const passo = allontana || calcio || (incompleto && !spostata) || g.persa || Math.abs(a - da) < 0.5 ? null
        : { da, a, vola, indietro: (a - da) * verso < 0,
            classe: spostata ? ' is-pen' : /sacked/i.test(g.testo || '') ? ' is-sack' : '' };
    return {
        // `x2` e' dove arriva il PALLONE; su un calcio col ritorno la giocata
        // finisce piu' in la', dove il ricevitore viene fermato. Chi deve
        // sapere "dov'e' finita" — la festa — guarda `xFine`.
        passo, x1, y1, x2, y2, xFine, calcio, buono: !!g.buono, senzaPunta,
        // Fine dell'azione annullata: e' li' che il ricevitore era arrivato,
        // e li' va il suo ritratto. Appeso alla fine della riga gialla — che
        // e' la misura del fallo, non una corsa — i due volti finivano
        // appiccicati sulla stessa yard.
        annX, annY,
        svg: `<g class="fst-tratto fst-c-${cat}${stato}${ritorno ? ' fst-tratto--rit' : ''}"${attr ? ' ' + attr : ''}>
            ${volo}
            ${cancellata}
            ${vola ? '' : frecciaSVG(freccia(inizio, aDis, vDa, vA), sx(x1, x2))}
            ${ritorno}
            <ellipse class="fst-base" cx="${f(x1)}" cy="${f(y1)}" rx="7" ry="3.2"/>
            ${ritorno || calcio || (!vola && Math.hypot(x2 - x1, y2 - y1) > 9) ? '' : `<ellipse class="fst-fine" cx="${f(x2)}" cy="${f(y2)}" rx="7" ry="3.2"/>`}
            ${vola && !incompleto && !calcio ? `<ellipse class="fst-onda" cx="${f(x2)}" cy="${f(y2)}" rx="16" ry="7"/>` : ''}
            ${vola ? inVolo(x1, y1, cx, cy, x2, y2, gx, gy) : ''}
        </g>`,
    };
}

/**
 * Il drive intero sul campo: tutte le sue giocate, con quella scelta accesa e
 * le altre smorzate — la stessa lettura del campo di NFL Hub. Cambiando drive
 * si azzera e si riparte, perche' il disegno e' costruito da capo ogni volta.
 */
/**
 * Lo storico del drive fino a `corrente`: dritte le corse, a palombella i
 * lanci, una tacca fra le azioni. Quando la squadra torna indietro (sack,
 * penalita', perdita) la linea entra di una corsia verso il centro del campo, e
 * di un'altra quando riavanza: si comincia contro la laterale, la yard resta quella vera e niente si accavalla.
 * Le corsie si contano su TUTTO il drive, o la catena si sposterebbe mentre lo
 * si riguarda.
 */
function storicoDrive(lista, corrente, possesso, prima, conVia) {
    const f = (n) => n.toFixed(1);
    let corsia = 0, verso = false;
    const passi = lista.map((x, k) => {
        const p = tratto(x, x.possesso || possesso, false).passo;
        if (!p) return null;
        const da = corsia;
        if (p.indietro !== verso) { corsia++; verso = p.indietro; }
        return { ...p, k, corsia, prec: da };
    }).filter(Boolean);
    const passoCorsia = corsia ? Math.min(CORSIA, (V_STORICO - V_STORICO_MIN) / corsia) : 0;
    const v = (c) => V_STORICO - c * passoCorsia;
    const pezzi = passi.filter(p => p.k < corrente).map(p => {
        const [x1, y] = P(uDaYard(p.da), v(p.corsia)), [x2] = P(uDaYard(p.a), v(p.corsia));
        const alto = Math.min(corsia ? 6 : 12, Math.max(3, Math.abs(x2 - x1) * 0.15));
        // il gradino segue la riga della yard, che in prospettiva e' inclinata
        const [x0, y0] = P(uDaYard(p.da), v(p.prec));
        const d = `M${p.prec !== p.corsia ? `${f(x0)},${f(y0)}L` : ''}${f(x1)},${f(y)}`
            + (p.vola ? `Q${f((x1 + x2) / 2)},${f(y - 2 * alto)} ` : 'L') + `${f(x2)},${f(y)}`;
        const t = 2.6;
        return `<g class="fst-passato${p.classe}"><path d="${d}"/><path class="fst-passato-tacca" d="M${f(x2)},${f(y - t)}V${f(y + t)}"/></g>`;
    });
    if (conVia) {
        const poss = lista[prima].possesso || possesso, [x, y] = P(uDaYard(yardAssoluta(lista[prima].toEZ, poss)), v(0));
        pezzi.push(`<ellipse class="fst-via" cx="${f(x)}" cy="${f(y)}" rx="3" ry="2.1"/>`);
    }
    return pezzi.join('');
}

function tracciaGiocate(lista, corrente, possesso, g, esito = null) {
    if (!lista?.length) return '';
    const f = (n) => n.toFixed(1);
    // Solo le giocate FINO a quella scelta: quelle successive raccontano un
    // futuro che, mentre si riguarda l'azione, non e' ancora successo — e
    // riempivano il campo di tratti che confondevano la lettura.
    const pezzi = lista.map((x, k) => k > corrente ? null
        : tratto(x, x.possesso || possesso, lista.length === 1 ? null : k === corrente))
        .filter(Boolean);
    const cur = pezzi[corrente] || pezzi[pezzi.length - 1];
    const gCur = lista[corrente] || lista[lista.length - 1];


    let segno = '';
    if (gCur.tipo === 'incomplete') {
        segno = `<g class="fst-x" transform="translate(${f(cur.x2)},${f(cur.y2)})">
            <path d="M-15,-6.5L15,6.5M15,-6.5L-15,6.5"/></g>`;
    } else if (cur.calcio && !cur.buono) {
        segno = `<g class="fst-x" transform="translate(${f(cur.x2)},${f(cur.y2)})">
            <path d="M-11,-9 L11,-9 L-11,9 L11,9"/></g>`;
    }

    // Su un calcio la scrimmage sta dove parte il PALLONE, non dove viene
    // raccolto: la posizione del tabellino li' e' il punto di ricezione.
    // La scrimmage di un calcio sta dove parte il pallone, e li' vale la
    // regola dei calci — non quella normale, che sui punt e' specchiata.
    const da = gCur.tipo !== 'kick'
        ? yardAssoluta(gCur.toEZ, gCur.possesso || possesso)
        : gCur.parte != null
            ? gCur.parte
            : Math.max(0, Math.min(100, 100 - gCur.toEZ));
    const [lx1, ly1] = P(uDaYard(da), LINEA_DA), [lx2, ly2] = P(uDaYard(da), LINEA_A);

    // Il ritratto sta FUORI dal campo, non a cavallo del bordo: partendo da
    // meta' profondita' (y ~235) e col cerchio da 19, ottantacinque unita' lo
    // portano a ~133, sopra il bordo del manto che sta a 164.
    const astaSu = 85;
    /*
     * Il contorno prende il colore della squadra del giocatore. Su un CALCIO
     * le due facce non sono della stessa squadra — chi calcia e chi ritorna
     * stanno di fronte — quindi la seconda si specchia: colorarle uguali
     * avrebbe detto una cosa falsa proprio dove le squadre sono due.
     *
     * Sotto resta un cerchietto chiaro appena piu' largo: stacca il ritratto
     * dallo sfondo senza toccare il colore, che resta quello vero della
     * squadra — il nero di Pittsburgh compreso.
     */
    const colore = coloreDi;
    const possDa = gCur.possesso || possesso;
    const altro = possDa === 'home' ? 'away' : possDa === 'away' ? 'home' : null;
    const cDa = colore(possDa);
    const cA = colore(gCur.tipo === 'kick' ? altro : possDa);
    const faccia = (x, y, url, n, col) => !url ? '' : `
        <ellipse class="fst-piede" cx="${f(x)}" cy="${f(y)}" rx="7" ry="3.2"/>
        <line class="fst-filo" x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y - astaSu)}"/>
        <g class="fst-ritratto">
            <circle cx="${f(x)}" cy="${f(y - astaSu - 17)}" r="19" fill="#0e1116"/>
            <clipPath id="${rifId('clip' + n)}"><circle cx="${f(x)}" cy="${f(y - astaSu - 17)}" r="17"/></clipPath>
            <image href="${url}" x="${f(x - 17)}" y="${f(y - astaSu - 34)}"
                   width="34" height="34" clip-path="url(#${rifId('clip' + n)})"
                   preserveAspectRatio="xMidYMid slice"/>
            <circle cx="${f(x)}" cy="${f(y - astaSu - 17)}" r="19.4" fill="none"
                    stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
            <circle cx="${f(x)}" cy="${f(y - astaSu - 17)}" r="18" fill="none"
                    stroke="${col}" stroke-width="2.6"/>
        </g>`;
    // I ritratti stanno in alto fuori dal campo: si toccano solo se le due
    // estremita' sono quasi sovrapposte, quindi la soglia scende e il
    // ricevitore compare anche sui passaggi corti, dove prima spariva.
    const fx2 = cur.annX != null ? cur.annX : cur.x2;
    const fy2 = cur.annY != null ? cur.annY : cur.y2;
    const distanti = Math.hypot(fx2 - cur.x1, fy2 - cur.y1) > 26;
    const foto = faccia(cur.x1, cur.y1, gCur.fotoDa, 'a', cDa)
        + (distanti ? faccia(fx2, fy2, gCur.fotoA, 'b', cA) : '');

    // Su un calcio la linea di scrimmage non vuol dire niente: il gioco non
    // riparte da li', e disegnata in mezzo al campo sembrava indicare un
    // punto che nell'azione non esiste.
    const los = `
        <line class="fst-los-ombra" x1="${f(lx1)}" y1="${f(ly1)}" x2="${f(lx2)}" y2="${f(ly2)}"/>
        <line class="fst-los" x1="${f(lx1)}" y1="${f(ly1)}" x2="${f(lx2)}" y2="${f(ly2)}"/>`;
    /*
     * L'esito scritto in fondo alla giocata ("+17", "TD", "INT"): solo il
     * Night Recap lo chiede (vedi `tracceRecapSVG`), il Live no. Sta sul
     * prato appena davanti al punto d'arrivo, sotto l'asta del ritratto,
     * così non le finisce addosso.
     */
    const xE = cur.xFine != null ? cur.xFine : fx2;
    const etichettaEsito = !esito?.testo ? '' : `
        <g class="fst-esito fst-esito--${esito.cls || 'none'}" transform="translate(${f(Math.max(40, Math.min(VB_W - 40, xE)))},${f(cur.y2 + 30)})">
            <rect x="-34" y="-17" width="68" height="30" rx="15"/>
            <text x="0" y="5">${esc(esito.testo)}</text>
        </g>`;
    // Da dove e' partito il drive: la prima azione che non e' un calcio.
    const prima = lista.findIndex(x => x.tipo !== 'kick' && x.toEZ != null);
    const storico = prima >= 0 && prima < corrente
        ? storicoDrive(lista, corrente, possesso, prima, gCur.tipo !== 'kick') : '';
    return `
    ${los}
    ${storico}
    ${pezzi.length ? pezzi[pezzi.length - 1].svg : ''}
    ${segno}
    ${foto}
    ${etichettaEsito}`;
}

/**
 * Le tracce del Night Recap: il drive fino alla giocata corrente (le prime
 * spente), più due cose che il Live non disegna e che vengono da Madden —
 * la riga GIALLA del primo down e l'esito in fondo alla giocata.
 *
 * Ritorna solo il contenuto da mettere dentro un campo già disegnato con
 * `campoHTML`: il recap cambia giocata più volte al secondo, e ridisegnare
 * ogni volta erba, loghi e pali faceva lampeggiare le immagini. Si prende un
 * suffisso d'istanza nuovo a ogni chiamata, perché i ritratti hanno
 * `clipPath` con id propri e due pannelli a schermo non devono pestarseli.
 *
 * @param s      lo stato di `statoPartita` (data/campo-partita.js)
 * @param esito  { testo, cls } da scrivere in fondo alla giocata, o null
 */
export function tracceRecapSVG(s, esito = null) {
    ID = String(++nIstanza);
    if (!s?.giocate?.length) return '';
    const g = s.giocate[s.giocataIdx] || s.giocate[s.giocate.length - 1];
    let primo = '';
    const da = g.tipo === 'kick' ? null : yardAssoluta(g.toEZ, g.possesso || s.possesso);
    // Niente riga gialla su un "& Goal": il primo down sarebbe dentro la end
    // zone, e la riga lì non vuol dire niente.
    if (da != null && s.down >= 1 && s.down <= 4 && s.distance > 0 && s.distance < g.toEZ) {
        const y = da + versoDi(g.possesso || s.possesso) * s.distance;
        const [x1, y1] = P(uDaYard(y), LINEA_DA), [x2, y2] = P(uDaYard(y), LINEA_A);
        const f = (n) => n.toFixed(1);
        primo = `<line class="fst-primo" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`;
    }
    return primo + tracciaGiocate(s.giocate, s.giocataIdx ?? 0, s.possesso, s.giocata, esito);
}

/**
 * Una parola appoggiata sul campo. Schiacciata come i numeri delle yard,
 * perche' e' vernice sul manto e non un cartello appeso: la prospettiva la fa
 * lo schiacciamento verticale, non una rotazione.
 *
 * Il corpo si stringe da solo sulle scritte lunghe: "TWO-MINUTE WARNING" a
 * corpo fisso sbordava oltre le end zone.
 */
export function cartello(testo) {
    // La riga dove le lettere POGGIANO i piedi. Non e' il centro del campo:
    // da li' in su ci vuole spazio per l'altezza, e verso il fondo il campo
    // si stringe e la scritta non ci starebbe piu'.
    const V = 0.74;
    const [x, y] = P(0.5, V);
    // La larghezza utile la dice la geometria a QUELLA profondita', non un
    // numero a mano: il campo si stringe salendo.
    const [xa] = P(uDaYard(0), V), [xb] = P(uDaYard(100), V);
    const LARGO = Math.abs(xb - xa) * 0.94;
    /*
     * Quanto sara' larga, per scegliere il corpo. I coefficienti sono MISURATI
     * su questo carattere (Inter Tight 900, spaziatura -0.02em): 0.58-0.64 di
     * corpo per lettera secondo la parola, gli spazi meno della meta'.
     */
    const peso = [...testo].reduce((n, c) => n + (c === ' ' ? 0.32 : 0.68), 0);
    // Il tetto lo impone l'altezza, non la larghezza: a corpo 120 la cima
    // arriva gia' oltre il bordo in fondo al campo.
    const corpo = Math.min(108, LARGO / peso);

    /*
     * Lettere IN PIEDI sul campo, non dipinte sul manto. Si vede la faccia
     * davanti piu' lo spessore che se ne va verso il fondo: verso il fondo
     * vuol dire IN ALTO, perche' il campo e' disegnato in prospettiva e il
     * lontano sta in cima. Le copie stanno quindi sopra la faccia e vengono
     * disegnate prima, cosi' la faccia le copre.
     *
     * Sotto, l'ombra: la stessa parola ribaltata e schiacciata sull'erba a
     * partire dal piede. E' quella che dice "appoggiata" — senza, le lettere
     * galleggiano.
     */
    const STRATI = 10;
    const PASSO = Math.max(0.6, corpo * 0.013);
    const fianco = [];
    for (let k = STRATI; k >= 1; k--) {
        const t = 1 - k / STRATI;                 // 0 = il piu' lontano
        // Ogni strato si stringe un filo, come fa il campo andando verso il
        // fondo. Senza, le copie sono tutte larghe uguali e la pila si legge
        // come una seconda parola sopra la prima invece che come spessore.
        const sx = (1 - k * 0.0045).toFixed(4);
        fianco.push(`<text x="0" y="${(-k * PASSO / sx).toFixed(1)}" class="fst-cartello-lato"
            transform="scale(${sx},1)"
            style="font-size:${corpo.toFixed(1)}px;fill:${sfuma(t)}">${esc(testo)}</text>`);
    }
    /*
     * Due ombre, tutte e due DIETRO — cioe' verso l'alto, che in prospettiva
     * e' il fondo del campo: la luce viene da davanti e l'ombra cade
     * dall'altra parte. La lunga e' la proiezione sul manto; la corta e'
     * il buio dove la lettera tocca l'erba, ed e' lei a togliere
     * l'impressione che la scritta galleggi.
     *
     * Quella corta prima cadeva in AVANTI, sotto il piede verso chi guarda:
     * con la luce davanti e' il verso sbagliato, e si leggeva come un riflesso
     * invece che come un'ombra.
     */
    return `
    <g class="fst-cartello-g" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
        <g class="fst-cartello-dietro" transform="scale(1.05,0.5)">
            <text x="0" y="0" style="font-size:${corpo.toFixed(1)}px">${esc(testo)}</text>
        </g>
        <g class="fst-cartello-ombra" transform="scale(1,0.17)">
            <text x="0" y="0" style="font-size:${corpo.toFixed(1)}px">${esc(testo)}</text>
        </g>
        ${fianco.join('')}
        <text x="0" y="0" class="fst-cartello"
              style="font-size:${corpo.toFixed(1)}px">${esc(testo)}</text>
    </g>`;
}

/** Il grigio dello spessore: scuro in fondo, chiaro sotto la faccia. */
function sfuma(t) {
    const a = [18, 30, 22], b = [120, 134, 124];
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
}



/**
 * Da che parte del CAMPO e' finita la giocata che segna, o null se non segna.
 * Passa da `tratto` come il disegno, cosi' non ci sono due modi di dire dov'e'
 * finita l'azione: se il tratto e' giusto, e' giusta anche la festa.
 */
function latoSegnato(lista, corrente, possesso, g) {
    const gCur = lista?.[corrente] || lista?.[lista.length - 1] || g;
    if (!gCur?.segna || gCur.toEZ == null) return null;
    const t = tratto(gCur, gCur.possesso || possesso, null);
    return t.xFine > VB_W / 2 ? 'r' : 'l';
}

/* ── Markup ──────────────────────────────────────────────────────────── */

const esc = (s) => String(s ?? '').replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Esportata: il Night Recap la riusa per disegnare lo stesso scorebug. */
export const logoImg = (t) => t.logo
    ? `<img class="fst-logo" src="${esc(t.logo)}" alt="" loading="lazy">`
    : `<span class="fst-logo fst-logo--vuoto">${esc(t.abbr || '')}</span>`;

/**
 * Il pallone di chi ha la palla, accanto al logo della sua squadra.
 *
 * E' lo stesso ovale della scena di caricamento (ui/spinner.js) — quattro
 * cuciture e via — ma bianco: qui sta su fondo scuro accanto a un logo
 * colorato, e un pallone rosso si sarebbe confuso con le tinte delle squadre.
 * Compare solo a partita in corso, perche' fuori da li' il possesso non vuol
 * dire niente.
 *
 * Esportata insieme a `logoImg`: il Night Recap la riusa per lo stesso
 * scorebug. Il colore del pallone (`.fst-palla-corpo`/`-cuciture`) resta
 * fisso qui — il Live sta sempre su fondo scuro — ma il Night Recap lo
 * ricolora per il tema chiaro (vedi `.nr-board .fst-palla-corpo` in main.css).
 */
export const pallaPossesso = () => `
    <svg class="fst-palla" viewBox="-6 -4 12 8" aria-hidden="true" focusable="false">
        <ellipse class="fst-palla-corpo" cx="0" cy="0" rx="4.2" ry="2.7"/>
        <g class="fst-palla-cuciture">
            <line x1="-2" y1="0" x2="2" y2="0"/>
            <line x1="-1.1" y1="-0.6" x2="-1.1" y2="0.6"/>
            <line x1="0" y1="-0.6" x2="0" y2="0.6"/>
            <line x1="1.1" y1="-0.6" x2="1.1" y2="0.6"/>
        </g>
    </svg>`;

/** Riga di mezzo dello scorebug: quarto e orologio sopra, situazione sotto. */
function situazione(s) {
    if (s.stato === 'pre') return `<span class="fst-quando">${esc(s.orologio || 'Kickoff')}</span>`;
    if (s.stato === 'post' && !s.rivista) return '<span class="fst-quando">Final</span>';
    const q = s.periodo ? `${s.periodo}${['st', 'nd', 'rd', 'th'][Math.min(s.periodo, 4) - 1]}` : '';
    // Solo un down vero (1-4). ESPN manda down -1 e distanza 0 sui timeout
    // ufficiali e sulle righe di servizio ("GAME"): scritto cosi' com'era usciva
    // "-1undefined & 0 at CHI 0", che sbordava dal riquadro.
    const downOk = Number.isInteger(s.down) && s.down >= 1 && s.down <= 4;
    const dd = downOk
        ? `${s.down}${['st', 'nd', 'rd', 'th'][s.down - 1]} & ${s.distance ?? 10}`
        : '';
    const dove = downOk && s.toEZ != null && s.possesso
        // in uno span suo: dove lo scorebug e' stretto (Inside the game, sul
        // telefono) si toglie questo e resta il down & distance
        ? `<span class="fst-dove"> at ${s.toEZ <= 50 ? esc(s[s.possesso === 'home' ? 'away' : 'home'].abbr) : esc(s[s.possesso].abbr)} ${s.toEZ <= 50 ? s.toEZ : 100 - s.toEZ}</span>`
        : '';
    // Il down & distance sta SOPRA: e' il dato che cambia a ogni giocata ed
    // e' quello che si guarda per primo; l'orologio fa da contorno.
    return `
        ${dd ? `<span class="fst-dd">${esc(dd)}${dove}</span>` : ''}
        <span class="fst-quando">${esc(q)} ${esc(s.orologio || '')}</span>`;
}

/**
 * Punteggio e, sotto, i timeout rimasti: tre trattini, spenti quelli spesi.
 * ESPN li da' solo a partita in corso — senza il dato non si disegnano, che
 * e' meglio che mostrarne tre pieni per finta.
 */
const punteggio = (t, attivo) => `
    <div class="fst-col">
        <span class="fst-score${attivo ? ' is-pos' : ''}">${t.score ?? 0}</span>
        ${Number.isFinite(t.timeouts) ? `<span class="fst-to" aria-label="${t.timeouts} timeouts left">
            ${[0, 1, 2].map(i => `<i${i < t.timeouts ? '' : ' class="is-off"'}></i>`).join('')}
        </span>` : ''}
    </div>`;

/**
 * SOLO il campo: erba, end zone coi loghi, yard line, numeri, pali e luce.
 * `contenuto` finisce dentro l'SVG, sopra il manto — le tracce della striscia
 * qui, il gruppo delle frecce nel Game Center di NFL Hub.
 *
 * Esiste perche' il campo lo disegnano in due: la striscia del Live e il
 * play-by-play della pagina squadra. Copiarlo avrebbe voluto dire due campi
 * che si somigliano finche' qualcuno non tocca il primo.
 */
function campoSVG(s, contenuto = '') {
    return `
    <svg class="fst-campo" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="xMidYMid meet"
         role="img" aria-label="Field position">
        <defs>
            <linearGradient id="${rifId('erba')}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#285c33"/>
                <stop offset="0.55" stop-color="#347541"/>
                <stop offset="1" stop-color="#3c884a"/>
            </linearGradient>
            <!-- La luce dello stadio: batte dal fondo e si spegne verso di
                 noi. Senza, il manto e' una campitura piatta. -->
            <linearGradient id="${rifId('luce')}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
                <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.02"/>
                <stop offset="1" stop-color="#000000" stop-opacity="0.22"/>
            </linearGradient>
            <clipPath id="${rifId('taglio')}"><path d="${tappeto()}"/></clipPath>
            <!-- Contorno che segue la SAGOMA del logo: si dilata il suo
                 canale alfa, lo si riempie di bianco e ci si rimette
                 sopra l'originale. Un cerchio avrebbe bordato il
                 riquadro dell'immagine, non lo stemma. -->
            <filter id="${rifId('bordo')}" x="-25%" y="-25%" width="150%" height="150%">
                <feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="grosso"/>
                <feFlood flood-color="#ffffff" flood-opacity="0.95" result="bianco"/>
                <feComposite in="bianco" in2="grosso" operator="in" result="contorno"/>
                <feMerge>
                    <feMergeNode in="contorno"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
            </filter>
            <!-- Lo stesso alone ma SENZA l'originale sopra: serve al logo
                 della end zone, che va disegnato in due passate. Filtrando
                 il logo intero, la dilatazione lavorava sul gruppo gia'
                 composto e faceva risaltare le giunture fra una striscia e
                 l'altra; cosi' invece il filtro tocca solo la passata di
                 sotto, dove le giunture finiscono dentro una sagoma bianca
                 piena e non si vedono, e la passata di sopra, il logo
                 vero, non e' filtrata affatto. -->
            <filter id="${rifId('alone')}" x="-25%" y="-25%" width="150%" height="150%">
                <feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="grosso"/>
                <feFlood flood-color="#ffffff" flood-opacity="0.95" result="bianco"/>
                <feComposite in="bianco" in2="grosso" operator="in"/>
            </filter>
        </defs>
        <!-- Lo spessore del tappeto: due copie sfalsate sotto, non un
             rettangolo — cosi' anche il bordo e' arrotondato. -->
        <g transform="translate(0,10)"><path d="${tappeto()}" fill="#122e19"/></g>
        <g transform="translate(0,5)"><path d="${tappeto()}" fill="#193d22"/></g>
        <g clip-path="url(#${rifId('taglio')})">
            ${erba()}
        ${yardLines()}
        ${s.cartello ? '' : numeri()}
        ${endZone('l', 'var(--fst-osp)', s.away.logo)}
        ${endZone('r', 'var(--fst-casa)', s.home.logo)}
            <path d="${fascia(EZ, 1 - EZ)}" fill="url(#${rifId('luce')})"/>
        </g>
        <!-- La sideline: una riga dipinta, rientrata come le altre. -->
        <path d="${tappeto(11, 0.012, LINEA_DA)}" fill="none"
              stroke="rgba(255,255,255,0.8)" stroke-width="${SPESSORE}"/>
        ${pali('l')}
        ${pali('r')}
        ${s.cartello ? cartello(s.cartello) : ''}
        ${contenuto}
    </svg>
`;
}

/**
 * Il campo da solo, senza scorebug ne' pannelli: il contenitore `.fst` serve
 * lo stesso, perche' i colori delle end zone e le classi delle tracce leggono
 * `--fst-casa` / `--fst-osp` da li'.
 */
export function campoHTML(s, contenuto = '') {
    ID = String(++nIstanza);
    const cCasa = s.home?.color || 'var(--accent-red)';
    const cOsp = coloreOspite(s) || 'var(--accent-blue)';
    return `
    <div class="fst fst--solo${s.statico ? ' fst--statico' : ''}"
         style="--fst-casa:${cCasa};--fst-osp:${cOsp}">
        ${campoSVG(s, contenuto)}
    </div>`;
}

/**
 * Le tracce di un drive INTERO, una per giocata, con `data-pi` addosso: e' la
 * chiave con cui il Game Center accende quella del momento e spegne le altre.
 * La striscia del Live invece disegna fino alla giocata scelta e ci appende i
 * ritratti, quindi resta su `tracciaGiocate`.
 */
export function tracceDrive(giocate, possesso) {
    return (giocate || []).map((g, k) => {
        if (g?.toEZ == null) return '';
        return tratto(g, g.possesso || possesso, null, null, `data-pi="${k}"`).svg;
    }).join('');
}

/**
 * Lo scorebug da solo: loghi, punteggi coi timeout, down & distance e
 * orologio. Esportato perché la Film Room di Tactics mostra lo stesso
 * tabellone sopra il suo campo; va dentro un contenitore `.fst` (le classi
 * `fst-*` sono scritte lì).
 */
export function scorebugHTML(s) {
    // acceso: in partita chi ha la palla, a partita finita chi ha vinto (a
    // pari tutti e due). Col solo possesso restava acceso chi aveva avuto
    // l'ultima palla, spesso chi aveva perso (CHI-BUF 2026, W15)
    const fine = s.stato === 'post', pa = Number(s.away.score) || 0, ph = Number(s.home.score) || 0;
    const acceso = (lato) => fine ? (lato === 'away' ? pa >= ph : ph >= pa) : s.possesso === lato;
    return `
        <div class="fst-bug">
            <div class="fst-lato">
                ${logoImg(s.away)}
                <span class="fst-abbr">${esc(s.away.abbr)}</span>
                ${s.stato === 'in' && s.possesso === 'away' ? pallaPossesso() : ''}
            </div>
            ${punteggio(s.away, acceso('away'))}
            <div class="fst-mid">${situazione(s)}</div>
            ${punteggio(s.home, acceso('home'))}
            <div class="fst-lato fst-lato--r">
                ${logoImg(s.home)}
                <span class="fst-abbr">${esc(s.home.abbr)}</span>
                ${s.stato === 'in' && s.possesso === 'home' ? pallaPossesso() : ''}
            </div>
        </div>`;
}

/* ─── La linea del tempo di una partita finita ──────────────────────────
 *
 * Sopra il "game flow": il margine nel punteggio lungo la partita, la casa
 * sopra e l'ospite sotto, ognuno nel suo colore; le segnature come punti nel
 * colore di chi ha segnato (cliccabili: portano alla giocata), le palle
 * perse come anelli rossi, i quarti come righe sottili con l'etichetta
 * sotto. La testina verticale e' la giocata scelta.
 *
 * Il cursore e' un `<input type=range>` VERO, steso trasparente su tutto il
 * riquadro: tastiera, trascinamento e lettori di schermo li fa il browser.
 * L'asse e' l'indice della giocata, non il cronometro: e' la stessa scala
 * del cursore, quindi un punto sta esattamente dove il cursore lo raggiunge.
 */
const pctTl = (i, n) => (n > 1 ? (i / (n - 1)) * 100 : 0);

/* Luminanza relativa di un colore #rrggbb; null se non e' un esadecimale. */
function luminanza(c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return null;
    const v = parseInt(m[1], 16);
    const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Il colore di una squadra che si LEGGE sul nero del grafico: il primo dei
 * candidati con contrasto almeno 3:1, se no il primo schiarito. Il verde dei
 * Packers o il blu dei Bears, presi cosi' come sono, sparivano.
 */
function tintaSuNero(...cand) {
    for (const c of cand) {
        const l = luminanza(c);
        if (l != null && l >= 0.1) return c;
    }
    const base = cand.find(c => luminanza(c) != null);
    return base ? `color-mix(in srgb, ${base} 55%, #fff)` : (cand.find(Boolean) || '#9aa0a6');
}

/** Due colori troppo vicini per dire due squadre: i rossi di Patriots e Chiefs. */
export function vicini(a, b) {
    const n = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim()); return m ? parseInt(m[1], 16) : null; };
    const x = n(a), y = n(b);
    if (x == null || y == null) return false;
    const d = (k) => ((x >> k) & 255) - ((y >> k) & 255);
    return Math.sqrt(2 * d(16) ** 2 + 4 * d(8) ** 2 + 3 * d(0) ** 2) < 130;
}

/** I colori delle due squadre leggibili sul nero, e mai uguali fra loro. */
export function tinteDue(home, away) {
    const chiara = (c) => {                       // un esadecimale, o non si confronta
        const l = luminanza(c);
        if (l == null) return null;
        if (l >= 0.1) return c;
        const v = parseInt(String(c).replace('#', ''), 16);
        return '#' + [16, 8, 0].map(k => Math.round(((v >> k) & 255) * 0.55 + 255 * 0.45).toString(16).padStart(2, '0')).join('');
    };
    const casa = tintaSuNero(home?.color, home?.color2);
    const base = luminanza(casa) != null ? casa : chiara(home?.color);
    const prove = [luminanza(away?.color2) >= 0.1 ? away.color2 : null, chiara(away?.color), chiara(away?.color2)].filter(Boolean);
    return { casa: base || casa, osp: prove.find(c => !vicini(c, base)) || (prove.length ? '#eceef2' : tintaSuNero(away?.color2, away?.color)) };
}

/** Come le maglie: la casa col primo colore, l'ospite con l'altro se si distingue. */
const coloreOspite = (s) => (s.away?.color2 && !vicini(s.away.color2, s.home?.color) ? s.away.color2 : s.away?.color) || s.away?.color2;

function timelineHTML(t, s) {
    const tinte = tinteDue(s.home, s.away);
    const { n, i, margine = [], quarti = [], segni = [], perse = [] } = t;
    const max = Math.max(7, ...margine.map(Math.abs));
    // y in percento dell'altezza: 50 e' la parita', 6 e 94 i bordi
    const y = (m) => 50 - (m / max) * 44;
    const X = (k) => pctTl(k, n) * 10;          // viewBox largo 1000
    let d = `M0 ${y(margine[0] || 0).toFixed(2)}`;
    for (let k = 1; k < n; k++) {
        if (margine[k] !== margine[k - 1]) d += ` H${X(k).toFixed(1)} V${y(margine[k]).toFixed(2)}`;
    }
    d += ' H1000';
    // Una barretta per giocata, dalla parita' alla linea del margine, nel
    // colore di chi aveva la palla: i drive diventano blocchi di colore.
    // A punteggio pari la barretta e' corta e centrata, o il possesso dei
    // primi minuti non si vedrebbe.
    const passo = 1000 / Math.max(1, n);
    const larga = Math.max(passo * 0.62, 0.8);
    const barre = { h: '', a: '' };
    for (let k = 0; k < n; k++) {
        const chi = t.palla?.[k];
        if (!chi) continue;
        let y0 = 50, y1 = y(margine[k] || 0);
        if (Math.abs(y1 - 50) < 5) { y0 = 46; y1 = 54; }
        const top = Math.min(y0, y1), alt = Math.abs(y1 - y0);
        barre[chi] += `M${(X(k) - larga / 2).toFixed(1)} ${top.toFixed(2)}h${larga.toFixed(2)}v${alt.toFixed(2)}h${(-larga).toFixed(2)}Z`;
    }
    const sep = quarti.slice(1).map(q => `<i class="fst-tl-sep" style="left:${pctTl(q.da, n).toFixed(2)}%"></i>`).join('');
    const etichette = quarti.map((q, k) => {
        const fine = k + 1 < quarti.length ? quarti[k + 1].da : n - 1;
        const dentro = q.da <= i && i <= fine && (k + 1 >= quarti.length || i < quarti[k + 1].da);
        return `<span class="fst-tl-q${dentro ? ' is-on' : ''}" style="left:${pctTl((q.da + fine) / 2, n).toFixed(2)}%">${esc(q.nome)}</span>`;
    }).join('');
    const punto = (cls, p) => `
        <button type="button" class="fst-tl-pt ${cls}${p.i === i ? ' is-on' : ''}" data-fst-go="${p.i}"
                style="left:${pctTl(p.i, n).toFixed(2)}%;top:${y(margine[p.i] || 0).toFixed(2)}%"
                title="${esc(p.titolo)}" aria-label="${esc(p.titolo)}"></button>`;
    return `
        <div class="fst-tl" data-chiave="${esc(t.chiave || '')}"
             style="--p:${pctTl(i, n).toFixed(3)}%;--tl-casa:${tinte.casa};--tl-osp:${tinte.osp}">
            <button class="fst-tl-btn" type="button" data-fst-step="-1" aria-label="Previous play">‹</button>
            <div class="fst-tl-stack">
                <div class="fst-tl-flow">
                    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
                        <path class="fst-tl-bar fst-tl-bar--home" d="${barre.h}"/>
                        <path class="fst-tl-bar fst-tl-bar--away" d="${barre.a}"/>
                        <line class="fst-tl-zero" x1="0" y1="50" x2="1000" y2="50" vector-effect="non-scaling-stroke"/>
                        <path class="fst-tl-line" d="${d}" vector-effect="non-scaling-stroke"/>
                    </svg>
                    <span class="fst-tl-team fst-tl-team--home">${esc(t.casa || '')}</span>
                    <span class="fst-tl-team fst-tl-team--away">${esc(t.ospite || '')}</span>
                    ${sep}
                    <i class="fst-tl-head" aria-hidden="true"></i>
                    ${perse.map(p => punto(`fst-tl-pt--perse fst-tl-pt--${p.chi}`, p)).join('')}
                    ${segni.map(p => punto(`fst-tl-pt--${p.tipo} fst-tl-pt--${p.chi}`, p)).join('')}
                </div>
                <div class="fst-tl-track" aria-hidden="true"><i class="fst-tl-fill"></i><i class="fst-tl-knob"></i></div>
                <input class="fst-tl-range" type="range" min="0" max="${n - 1}" value="${i}" step="1" data-fst-range
                       aria-label="Play ${i + 1} of ${n}" aria-valuetext="${esc(t.quando || '')}, play ${i + 1} of ${n}">
                <div class="fst-tl-qs" aria-hidden="true">${etichette}</div>
            </div>
            <button class="fst-tl-btn" type="button" data-fst-step="1" aria-label="Next play">›</button>
            <span class="fst-tl-when"><b>${esc(t.quando || '')}</b><i>${i + 1} / ${n}</i></span>
        </div>`;
}

/**
 * Sostituisce una striscia con una nuova e ritorna quella che resta nel
 * documento. Se tutte e due hanno la linea del tempo della stessa partita,
 * la linea del tempo NON si tocca: si aggiorna sul posto e si rimpiazza
 * tutto quello che le sta attorno, tenendo il contenitore vecchio.
 * Rimpiazzarla — o anche solo spostarla da un contenitore all'altro — la
 * stacca dal documento, e il browser molla il cursore sotto il dito: ogni
 * passo cambia giocata, quindi scena, quindi striscia, e il trascinamento
 * finiva alla prima giocata.
 */
export function sostituisciStriscia(vecchia, fresca) {
    const tv = vecchia?.querySelector?.('.fst-tl');
    const tn = fresca?.querySelector?.('.fst-tl');
    if (!tv || !tn || tv.dataset.chiave !== tn.dataset.chiave || tv.parentElement !== vecchia || tn.parentElement !== fresca) {
        vecchia.replaceWith(fresca);
        return fresca;
    }
    tv.style.setProperty('--p', tn.style.getPropertyValue('--p'));
    tv.querySelector('.fst-tl-when').innerHTML = tn.querySelector('.fst-tl-when').innerHTML;
    const rv = tv.querySelector('[data-fst-range]'), rn = tn.querySelector('[data-fst-range]');
    if (rv && rn) {
        if (rv.value !== rn.value) rv.value = rn.value;
        rv.setAttribute('aria-label', rn.getAttribute('aria-label'));
        rv.setAttribute('aria-valuetext', rn.getAttribute('aria-valuetext'));
    }
    const sel = rn?.value;
    tv.querySelectorAll('.fst-tl-pt').forEach(b => b.classList.toggle('is-on', b.dataset.fstGo === sel));
    const qn = [...tn.querySelectorAll('.fst-tl-q')];
    tv.querySelectorAll('.fst-tl-q').forEach((q, k) => q.classList.toggle('is-on', !!qn[k]?.classList.contains('is-on')));
    // il contenitore vecchio prende attributi e figli del nuovo, tranne lei
    for (const at of [...vecchia.attributes]) if (!fresca.hasAttribute(at.name)) vecchia.removeAttribute(at.name);
    for (const at of [...fresca.attributes]) vecchia.setAttribute(at.name, at.value);
    for (const c of [...vecchia.childNodes]) if (c !== tv) c.remove();
    const figli = [...fresca.childNodes];
    const k = figli.indexOf(tn);
    tv.before(...figli.slice(0, k));
    tv.after(...figli.slice(k + 1));
    return vecchia;
}

export function fieldStripHTML(s) {
    ID = String(++nIstanza);
    /*
     * Come le maglie: in casa il primo colore, in trasferta l'alternativo.
     * Vale per le end zone e per il contorno dei ritratti, che leggono le
     * stesse due variabili — cosi' le due squadre non finiscono mai sullo
     * stesso colore e si distinguono a colpo d'occhio.
     */
    const cCasa = s.home.color || 'var(--accent-red)';
    const cOsp = coloreOspite(s) || 'var(--accent-blue)';
    const g = s.giocata;
    /*
     * Da che parte dello SCOREBUG va la festa. La conversione e' INVERTITA e
     * non e' un errore: chi segna nella end zone di destra e' l'ospite, e
     * l'ospite nello scorebug sta a sinistra ("l'ospite va sempre a sinistra",
     * come in TV). Prendere il lato del campo cosi' com'e' avrebbe messo i
     * fuochi accanto al logo di chi ha SUBITO il touchdown.
     *
     * Qui si dice solo DOVE: la festa la spara `live.js` col motore degli
     * effetti. Messa nel markup ripartiva da capo a ogni polling, perche'
     * `aggiornaCampo` rimpiazza lo scorebug appena l'orologio scorre.
     */
    const latoCampo = latoSegnato(s.giocate || (g ? [g] : []), s.giocataIdx ?? 0, s.possesso, g);
    const latoBug = latoCampo === 'r' ? 'l' : latoCampo === 'l' ? 'r' : null;

    return `
    <div class="fst${s.statico ? ' fst--statico' : ''}" data-scena="${esc(s.scena || '')}"
         data-festa="${latoBug || ''}"
         style="--fst-casa:${cCasa};--fst-osp:${cOsp}">
        ${scorebugHTML(s)}

        ${campoSVG(s, tracciaGiocate(s.giocate || (g ? [g] : []), s.giocataIdx ?? 0, s.possesso, g))}

        ${s.drives?.length ? `
        <div class="fst-ds">
            ${s.drives.map(d => `<button type="button"
                class="pp-ds-ev pp-fdseg-${d.cls}${d.i === s.driveIdx ? ' is-active' : ''}"
                data-fst-drive="${d.i}" title="${esc(d.team)} · ${esc(d.res)}">${esc(d.tag)}</button>`).join('')}
        </div>` : ''}

        ${s.timeline ? timelineHTML(s.timeline, s) : ''}

        ${s.timeout ? `
        <div class="fst-last fst-last--timeout">
            <div class="fst-last-txt">
                <span class="fst-last-head"><b>${esc(s.timeout.titolo)}</b></span>
                ${s.timeout.squadra ? `<span class="fst-last-desc">${esc(s.timeout.squadra)}</span>` : ''}
            </div>
        </div>` : ''}

        ${g ? `
        <div class="fst-last">
            ${g.logo ? `<img class="fst-last-logo" src="${esc(g.logo)}" alt="" loading="lazy">` : ''}
            <div class="fst-last-txt">
                <span class="fst-last-head">
                    <b>${esc(g.titolo || '')}</b><i>${s.timeline ? 'Selected play' : 'Last play'}</i>
                </span>
                <span class="fst-last-desc">${esc(g.testo || '')}</span>
            </div>
        </div>` : ''}

        ${s.recap?.length ? `
        <details class="fst-recap">
            <summary>All plays <b>${s.recap.length}</b></summary>
            <ol class="fst-recap-list">
                ${s.recap.map(r => `
                <li class="fst-recap-row${r.segna ? ' is-score' : ''}${r.persa ? ' is-turn' : ''}"
                    data-fst-go="${r.i}">
                    <span class="fst-recap-when">
                        <b>${r.periodo ? `Q${r.periodo}` : ''} ${esc(r.clock || '')}</b>
                        ${r.dd ? `<i>${esc(r.dd)}</i>` : ''}
                    </span>
                    <span class="fst-recap-txt"><b>${esc(r.titolo)}</b>${esc(r.testo)}</span>
                </li>`).join('')}
            </ol>
        </details>` : ''}
    </div>`;
}

/**
 * Aggancia timeline e recap. `onScegli(i)` riceve l'indice della giocata
 * scelta; il modulo non sa cosa farne — ridisegnare e' compito di chi lo usa.
 */
/**
 * `onScegli(indiceGiocata, indiceDrive)`: la giocata quando si scorre la
 * timeline o si clicca il recap, il drive quando si tocca una pastiglia.
 */
export function bindFieldStrip(root, onScegli) {
    const fst = root?.querySelector?.('.fst') || root;
    if (!fst) return;
    // La linea del tempo puo' arrivare gia' agganciata da un campo di prima
    // (`sostituisciStriscia`): riagganciarla raddoppierebbe ogni click.
    const tl = fst.querySelector('.fst-tl');
    const tlGia = !!tl?.dataset.legata;
    if (tl) tl.dataset.legata = '1';
    const range = fst.querySelector('[data-fst-range]');
    if (range && !tlGia) {
        // `input` e non `change`: si vuole vedere il campo muoversi mentre si
        // trascina, non solo quando si lascia. La testina si sposta subito,
        // senza aspettare il ridisegno.
        range.addEventListener('input', () => {
            const v = Number(range.value);
            range.closest('.fst-tl')?.style.setProperty('--p', `${pctTl(v, Number(range.max) + 1).toFixed(3)}%`);
            onScegli(v);
        });
    }
    if (!tlGia) fst.querySelectorAll('[data-fst-step]').forEach(b =>
        b.addEventListener('click', () => {
            if (!range) return;
            const v = Number(range.value) + Number(b.dataset.fstStep);
            const max = Number(range.max);
            onScegli(Math.max(0, Math.min(max, v)));
        }));
    fst.querySelectorAll('[data-fst-go]').forEach(li => {
        if (tlGia && tl.contains(li)) return;
        li.addEventListener('click', () => onScegli(Number(li.dataset.fstGo)));
    });
    fst.querySelectorAll('[data-fst-drive]').forEach(b =>
        b.addEventListener('click', () => onScegli(null, Number(b.dataset.fstDrive))));
}

/**
 * Titolo corto della giocata, quello grande accanto a "Last play":
 * "47-yd Punt", "12-yd Pass", "Touchdown".
 */
export function titoloGiocata(p) {
    if (!p) return '';
    if (p.scoring) return /field goal/i.test(p.type || p.text || '') ? 'Field Goal' : 'Touchdown';
    const y = Number(p.yards) || 0;
    const t = String(p.type || '');
    if (/punt/i.test(t)) { const v = yardCalcio(p) ?? Math.abs(y); return v ? `${v}-yd Punt` : 'Punt'; }
    if (/kickoff/i.test(t)) return 'Kickoff';
    if (/field goal/i.test(t)) return /miss/i.test(t) ? 'FG Missed' : 'Field Goal';
    if (/sack/i.test(t)) return 'Sack';
    if (/interception/i.test(t)) return 'Interception';
    if (/fumble/i.test(t)) return 'Fumble';
    if (/incompletion|incomplete/i.test(t)) return 'Incomplete';
    if (/pass/i.test(t)) return `${y}-yd Pass`;
    if (/rush|run/i.test(t)) return `${y}-yd Run`;
    return t || 'Play';
}

/**
 * Dove e' andato il pallone, letto dal referto: "pass short left", "deep
 * right", "up the middle". Il lato serve a metterlo sulla meta' giusta del
 * campo, la profondita' a dare una lunghezza agli incompleti — che di yard
 * ufficiali ne hanno zero, ma un "short" e un "deep" non si somigliano.
 */
/**
 * Dove è andata la giocata, letto dal referto.
 *
 * `lato` e `profondita` servono alla striscia del campo. `corsia` è più fine e
 * serve al grafico NGS del Night Recap: un numero fra -1 (tutto a sinistra) e
 * +1 (tutto a destra), perché ESPN distingue le sette porte della corsa —
 * "left end" è molto più largo di "left guard" — e le tre corsie del
 * passaggio. Sta qui e non in un secondo parser: è lo stesso testo, e due
 * lettori dello stesso testo divergono.
 *
 * Null quando il referto non dice niente (calci, giocate speciali): chi
 * disegna decide cosa farne invece di ricevere uno zero che sembra "centro".
 */
const CORSIE = [
    [/left end/i, -0.92], [/left tackle/i, -0.62], [/left guard/i, -0.3],
    [/up the middle|middle for|middle to/i, 0],
    [/right guard/i, 0.3], [/right tackle/i, 0.62], [/right end/i, 0.92],
    // `incomplete` in mezzo: ESPN scrive "pass incomplete deep left", e senza
    // questo ramo tutti i passaggi sbagliati restavano senza corsia — che sono
    // proprio quelli che sul grafico si vogliono vedere andare a vuoto.
    [/pass (?:incomplete )?(?:short |deep )?left/i, -0.72],
    [/pass (?:incomplete )?(?:short |deep )?middle/i, 0],
    [/pass (?:incomplete )?(?:short |deep )?right/i, 0.72],
    [/scrambles? left|left side/i, -0.72], [/scrambles? right|right side/i, 0.72],
];

export function direzioneGiocata(p) {
    const t = String(p?.text || '');
    let corsia = null;
    for (const [re, v] of CORSIE) if (re.test(t)) { corsia = v; break; }
    return {
        lato: /left/i.test(t) ? 'left' : /right/i.test(t) ? 'right' : 'middle',
        profondita: /deep/i.test(t) ? 'deep' : /short/i.test(t) ? 'short' : 'media',
        corsia,
    };
}

/**
 * Le yard di un calcio stanno nel testo, non nelle statistiche: "punts 50
 * yards", "33 yard field goal". Un punt registrato come giocata da zero yard
 * veniva disegnato come un puntino in mezzo al campo.
 */
export function yardCalcio(p) {
    const t = String(p?.text || '');
    if (!/punts|field goal|kicks/i.test(t)) return null;
    const m = t.match(/(\d+)\s*yards?/i);
    return m ? Number(m[1]) : null;
}

/**
 * Dove atterra il pallone e da dove parte, letti dal referto: "kicks 62 yards
 * from PIT 35 to BUF 3". Sono le due cose che il tabellino NON dice: la
 * `start` di un calcio e' gia' il punto di raccolta e la `end` quello dove
 * finisce il ritorno, quindi senza il testo del volo non resta traccia.
 * Il punto d'atterraggio c'e' su tutti i calci, la partenza solo sui kickoff.
 *
 * `posDaSigla` porta "BUF 3" nella scala assoluta del disegno: zero a
 * sinistra, dove sta l'ospite.
 */
export function posDaSigla(sigla, yard, homeAbbr) {
    const n = Math.max(0, Math.min(100, Number(yard)));
    return String(sigla).toUpperCase() === String(homeAbbr).toUpperCase() ? 100 - n : n;
}

export function volodelCalcio(text, homeAbbr) {
    const t = testoAzione(text);
    const arr = t.match(/to (?:the )?([A-Z]{2,3}) (\d+)/);
    const par = t.match(/from (?:the )?([A-Z]{2,3}) (\d+)/);
    // La fine del RITORNO sta pure nel testo, con le yard accanto: "Cha.Jones
    // to CIN 29 for 8 yards". Il tabellino qui non aiuta — provate le due
    // convenzioni sui nove ritorni delle partite, ne azzeccavano 5 e 0. Letta
    // dal testo torna 22 volte su 22.
    const rit = t.match(/to (?:the )?([A-Z]{2,3}) (\d+) for (-?\d+) yards?/);
    return {
        atterra: arr ? posDaSigla(arr[1], arr[2], homeAbbr) : null,
        parte: par ? posDaSigla(par[1], par[2], homeAbbr) : null,
        fineRitorno: rit ? posDaSigla(rit[1], rit[2], homeAbbr) : null,
    };
}

/** Un field goal e' entrato o no: cambia il disegno, non solo il colore. */
export const fgBuono = (p) => /is GOOD/i.test(String(p?.text || ''));

/**
 * L'esito del drive, per la pastiglia: le stesse sigle di NFL Hub. Qui pero'
 * non arriva un campo "result" gia' pronto — va letto dal testo dell'ultima
 * azione vera del drive, e a ordinarle per prime devono essere le cose che
 * chiudono un drive, non le parole che compaiono ovunque.
 */
export function tagDrive(res) {
    const r = (res || '').toLowerCase();
    if (/touchdown/.test(r)) return { l: 'TD', c: 'td' };
    if (/safety/.test(r)) return { l: 'SAF', c: 'td' };
    if (/field goal is good/.test(r)) return { l: 'FG', c: 'fg' };
    if (/field goal is no good|field goal is blocked|missed field goal/.test(r))
        return { l: 'MFG', c: 'to' };
    if (/intercepted/.test(r)) return { l: 'INT', c: 'to' };
    if (/fumble/.test(r) && /recovered by/.test(r)) return { l: 'FUM', c: 'to' };
    if (/punts?/.test(r)) return { l: 'PNT', c: 'punt' };
    if (/on downs/.test(r)) return { l: 'DWN', c: 'to' };
    if (/end game/.test(r)) return { l: 'END', c: 'end' };
    if (/end quarter|two-minute|end of half/.test(r)) return { l: '—', c: 'end' };
    return { l: '—', c: 'end' };
}

/**
 * Le azioni di servizio non dicono com'e' finito un drive: un timeout in coda
 * faceva leggere "OFFI" al posto di "PNT".
 */
export const eDiServizio = (p) => {
    const t = String(p?.text || '').trim();
    // ESPN infila touchdown e trasformazione nella STESSA riga ("...for 1
    // yard, TOUCHDOWN. T.Bass extra point is GOOD"): cercare "extra point"
    // buttava via tutti e sette i touchdown della partita insieme al PAT.
    if (/touchdown|safety/i.test(t)) return false;
    return /timeout|end quarter|two-minute|^game$|extra point|two-point|kicks \d+ yard/i.test(t);
};

/** Quanto lungo disegnare un passaggio che non ha fatto yard. */
export const yardStimate = (prof) => (prof === 'deep' ? 18 : prof === 'short' ? 6 : 11);

/* Fine primo, fine terzo, supplementari. Il secondo quarto non e' qui: quello
   e' l'intervallo, e si chiama col suo nome. */
const ORDINALE = { 1: '1ST', 2: '2ND', 3: '3RD', 4: '4TH' };

/**
 * Le righe che non sono giocate ma momenti della partita: sorteggio, fine
 * quarto, intervallo, fine partita. ESPN le manda con una posizione di comodo
 * (`toEZ 0` e una fine a meta' campo) e il campo ci disegnava sopra un'azione
 * che non e' mai esistita — a fine partita restava a schermo un ritratto e una
 * linea di scrimmage sotto la scritta END GAME.
 *
 * Qui diventano una parola sola, dipinta sul manto.
 */
export function cartelloGiocata(p) {
    const tipo = String(p?.type || '');
    const t = String(p?.text || '').trim();
    const per = Number(p?.period) || 0;
    if (/coin toss/i.test(tipo) || /^GAME$/i.test(t)) return 'COIN TOSS';
    if (/end of game/i.test(tipo) || /^END GAME$/i.test(t)) return 'FINAL';
    // L'intervallo prima del generico: ESPN lo manda come "END QUARTER 2", e
    // col ramo generico sarebbe uscito "END OF 2ND" invece di HALFTIME.
    if (/end of half/i.test(tipo) || (/^END QUARTER/i.test(t) && per === 2)) return 'HALFTIME';
    if (/end period/i.test(tipo) || /^END QUARTER/i.test(t)) {
        return per > 4 ? 'END OF OT' : `END OF ${ORDINALE[per] || 'QUARTER'}`;
    }
    if (/two-minute/i.test(t)) return 'TWO-MINUTE WARNING';
    return null;
}

/*
 * Il testo della sola AZIONE, senza la trasformazione che ESPN accoda sulla
 * stessa riga. Quella coda descrive un'altra giocata e ne rubava la
 * classificazione: "T.Doman punts 44 yards to BUF 45. K.Wetjen for 45 yards,
 * TOUCHDOWN. TWO-POINT CONVERSION ATTEMPT. D.Allar pass to M.Hurleman is
 * incomplete" veniva letto come un passaggio sbagliato — l'`incomplete` della
 * conversione vince sul `punts` perche' arriva prima nei controlli — e il
 * punt ritornato in touchdown finiva disegnato come un lancio a vuoto in
 * mezzo al campo, con la festa nella end zone sbagliata. Vale uguale per
 * "extra point is No Good", che pesca nello stesso ramo.
 */
export const testoAzione = (t) => String(t || '')
    .split(/TWO[- ]POINT CONVERSION|extra point/i)[0];

/**
 * L'azione ANNULLATA da una penalita' "No Play": quello che era successo sul
 * campo prima che il fazzoletto lo cancellasse. ESPN la scrive per intero
 * PRIMA della parola PENALTY — "(Shotgun) J.Haynes left end to CIN 42 for 12
 * yards" — e poi dichiara "- No Play". Senza disegnarla, quella giocata si
 * legge come una perdita secca di dieci yard, mentre erano dodici guadagnate
 * e poi cancellate: due fatti diversi che meritano due tratti diversi.
 */
export function azioneAnnullata(text) {
    const t = String(text || '');
    if (!/no play/i.test(t)) return null;
    // Il "No Play" da solo basta a raddrizzare la riga gialla: anche un falso
    // movimento, dove sul campo non e' successo niente, e' una misura e non
    // un'azione. Le yard invece ci sono solo quando qualcosa era successo, e
    // senza quelle il tratto bianco non si disegna.
    const prima = t.split(/PENALTY/i)[0];
    const m = prima.match(/for (-?\d+) yards?/i);
    const yards = m ? Number(m[1]) : (/for no gain/i.test(prima) ? 0 : null);
    return { noPlay: true, yards };
}

/** Che disegno fa la giocata: per aria, per terra, o a vuoto. */
export function tipoGiocata(p) {
    const t = `${p?.type || ''} ${testoAzione(p?.text)}`;
    // L'incompleto si riconosce prima di tutto il resto: e' pur sempre un
    // passaggio, e cadendo nel ramo 'pass' avrebbe preso la freccia di arrivo
    // su una palla che a terra non e' mai arrivata.
    if (/incomplet|no good|missed/i.test(t)) return 'incomplete';
    /*
     * Un calcio con RITORNO va disegnato come una corsa, non come un
     * campanile. Il tratto che finisce sul campo non e' il volo del pallone:
     * ESPN registra come partenza il punto dove la palla viene raccolta e
     * come arrivo dove il ritornatore viene placcato — cioe' esattamente la
     * corsa che segue il calcio ("E.Ezukanma to PHI 24 for 22 yards").
     * Il campanile resta per i calci che non vengono riportati: touchback,
     * fair catch, palla fuori, e i field goal.
     */
    if (/punts|kicks \d+ yard|kickoff/i.test(t)) return 'kick';
    if (/field goal|pass|interception/i.test(t)) return 'pass';
    return 'run';
}
