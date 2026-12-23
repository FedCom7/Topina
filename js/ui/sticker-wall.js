/**
 * La parete di adesivi sopra il nome della squadra, posata come sul casco:
 * si parte dal centro in basso, col campione in carica in mezzo, e si va verso
 * fuori; ogni pezzo si infila nel primo posto libero più vicino e segue la
 * curva, inclinandosi verso l'esterno. Niente griglia.
 *
 * La usano la pagina squadra e il banco (preview.html#stickers).
 */
const RAPPORTO = 56 / 96;
const CHAMP = 522 / 395;   // proporzioni di Logos/SB-Champ-sticker.png

/** Mescola le conquiste, o tutte le annate dello stesso premio finiscono vicine. */
function alterna(items) {
    const pile = new Map();
    items.forEach(it => pile.set(it.kind, [...(pile.get(it.kind) || []), it]));
    const giri = [...pile.values()].flatMap((p, i) => p.map((it, k) => ({ it, q: (k + .5) / p.length + i * .013 })));
    return giri.sort((a, b) => a.q - b.q).map(g => g.it);
}

/**
 * @param {Object} o
 * @param {HTMLElement} o.field    livello assoluto che copre l'hero
 * @param {HTMLElement} o.content  il blocco col nome: gli si allarga il padding-top
 * @param {HTMLElement} o.name     il titolo (e `o.kicker`, la riga sopra)
 * @param {HTMLElement} [o.stats] i numeri sotto il nome: a destra ci si può andare
 * @param {HTMLElement} [o.blocked] zona occupata (i loghi dei Super Bowl vinti)
 * @param {Array} o.items          `{ id, kind, name, svg, champ }`
 */
export function mountWall(o, inPiu = 0) {
    const { field, content, name, kicker, stats, blocked, items } = o;
    const fw = field.getBoundingClientRect().width;
    const stretto = fw < 640;
    const w = stretto ? 56 : 92, h = w * RAPPORTO;
    const passo = w + (stretto ? 1 : 2);   // quasi a contatto
    const riga = passo * RAPPORTO * .87;

    // le misure sono quelle del TESTO: i blocchi sono larghi quanto la pagina
    const campo = () => field.getBoundingClientRect();
    const rel = (el, m, testo = false) => {
        let r = el.getBoundingClientRect();
        if (testo) { const g = document.createRange(); g.selectNodeContents(el); r = g.getBoundingClientRect(); }
        const c = campo();
        return { l: r.left - c.left - m, r: r.right - c.left + m, t: r.top - c.top - m, b: r.bottom - c.top + m };
    };
    const testi = () => {
        const v = [rel(name, 8, true)];
        if (kicker) v.unshift(rel(kicker, 8, true));
        if (stats?.children.length) {
            const d = [...stats.children].map(el => rel(el, 10));
            v.push({ l: Math.min(...d.map(x => x.l)), r: Math.max(...d.map(x => x.r)), t: Math.min(...d.map(x => x.t)), b: Math.max(...d.map(x => x.b)) });
        }
        return v;
    };

    // quanti ne stanno a destra di nome e statistiche: gli altri vanno sopra
    const prima = testi();
    const destra = fw - Math.max(12, Math.min(prima[0].l, 150));
    const aLato = prima.reduce((n, m) => n + Math.max(0, Math.floor((destra - m.r) / passo)) * (m.b - m.t) / riga, 0) * .85;
    const colonne = Math.max(3, Math.min(9, fw * .92 / passo));
    const righe = Math.max(2, Math.ceil((items.length + 2 - aLato) / colonne)) + inPiu;
    content.style.paddingTop = `${Math.max(stretto ? 196 : 230, (stretto ? 74 : 70) + righe * riga + h * .5)}px`;

    const muri = testi();
    const sopra = muri[0].t, fondo = Math.max(...muri.map(m => m.b));
    const nome = muri[kicker ? 1 : 0];
    if (blocked?.children.length) muri.push(rel(blocked, 4));

    const mezzo = Math.max(w * 1.7, Math.min((nome.l + nome.r) / 2, fw - w * 1.7));
    // sul telefono si riempie tutta la larghezza, sul computer si sta attorno al nome
    const cx = stretto ? fw / 2 : Math.max(mezzo, Math.min(fw * .34, colonne * passo / 2 + 24));
    const base = sopra - h / 2 - 2;

    /* Schiacciando l'asse x l'adesivo diventa un cerchio: due pezzi non si
       toccano se i centri distano almeno un passo. */
    const dischi = [];
    const libero = (x, y, r = passo / 2) => dischi.every(d => (x - d.x) ** 2 + ((y - d.y) / RAPPORTO) ** 2 >= (r + d.r) ** 2 - .5);
    const posti = [];
    for (let y = fondo - h / 2; y > h / 2 + 2; y -= 3) {
        for (let x = w / 2 + 4; x < (y > base ? destra : fw - 4) - w / 2; x += 3) {
            if (muri.some(m => x + w * .5 > m.l && x - w * .5 < m.r && y + h * .5 > m.t && y - h * .5 < m.b)) continue;
            const dx = (x - cx) / (stretto ? 1 : x > cx ? 2.1 : 1.6), dy = y - base;
            // a destra del nome si scende appena c'è posto, come attorno alla curva
            // del casco; a sinistra no: un adesivo solo nel margine sembra perso
            if (dy > 0 && x < cx) continue;
            posti.push({ x, y, d: Math.hypot(dx, dy > 0 ? dy * .55 : dy) });
        }
    }
    posti.sort((a, b) => a.d - b.d);

    const messi = [];
    const campione = items.find(it => it.champ);
    if (campione) {
        const iw = w * .8, ih = iw * CHAMP, y = Math.max(base + h / 2 - ih / 2, ih / 2 + 2);
        // un pallone in piedi: tre dischi lungo l'asse, quello di mezzo più largo
        [[-.34, .3], [-.17, .42], [0, .47], [.17, .42], [.34, .3]].forEach(([k, r]) => dischi.push({ x: cx, y: y + ih * k, r: iw * r }));
        messi.push({ it: campione, x: cx, y, iw, rot: -2 });
    }
    /* La mano di chi li attacca: ogni adesivo ha la sua distanza dai vicini (a
       volte li sfiora, a volte li copre di un filo), la sua inclinazione, e va in
       un posto a caso fra i più vicini al centro, non nel migliore. Il caso è
       seminato: ricaricando o allargando la finestra la parete non cambia mano. */
    let seme = 7;
    for (const it of items) for (const ch of it.id) seme = (seme * 31 + ch.charCodeAt(0)) >>> 0;
    const caso = () => {
        seme = (seme + 0x6D2B79F5) >>> 0;
        let v = Math.imul(seme ^ (seme >>> 15), 1 | seme);
        v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
        return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
    const STRETTO = passo * .485;   // sotto questo raggio non si va mai
    let liberi = posti.filter(p => libero(p.x, p.y, STRETTO));
    for (const it of alterna(items.filter(i => !i.champ))) {
        const r = STRETTO + passo * .06 * caso();
        const scelta = [];
        for (const p of liberi) {
            if (scelta.length && p.d > scelta[0].d + w * .2) break;
            if (libero(p.x, p.y, r)) scelta.push(p);
        }
        if (!scelta.length) break;
        const { x, y } = scelta[Math.floor(caso() * scelta.length)];
        const d = { x, y, r };
        dischi.push(d);
        liberi = liberi.filter(p => (p.x - x) ** 2 + ((p.y - y) / RAPPORTO) ** 2 >= (STRETTO + r) ** 2);
        // la curva del guscio, più la mano: quasi sempre poco storto, ogni tanto parecchio
        const curva = Math.max(-1, Math.min(1, (x - cx) / (stretto ? 220 : 520))) * 6;
        messi.push({ it, x, y, iw: w, rot: curva + (caso() + caso() - 1) * 17 });
    }

    // non ci stanno tutti (telefono, tanti trofei): una fila in più e si riprova
    if (messi.length < items.length && inPiu < 6) { mountWall(o, inPiu + 1); return; }

    field.innerHTML = messi.map(({ it, x, y, iw, rot }, i) => {
        const ih = it.champ ? iw * CHAMP : h;
        return `
        <button type="button" class="sticker${it.champ ? ' sticker--champ' : ''}" data-tile="${it.id}" aria-label="${it.name}"
                style="--stk-i:${i};--rot:${rot.toFixed(1)}deg;left:${(x - iw / 2).toFixed(1)}px;top:${(y - ih / 2).toFixed(1)}px;width:${iw.toFixed(1)}px">
            ${it.svg}
        </button>`;
    }).join('');
}

/** Dai badge calcolati agli adesivi: uno per ogni conquista, non uno per tipo. */
export function wallItems(badges, team, stickerSVG) {
    return badges.filter(b => b.earned).flatMap(b => b.instances.map((inst, k) => ({
        id: `${b.id}-${k}`, kind: b.id, name: b.name, badge: b, instance: inst,
        svg: stickerSVG({ team, comp: 'letter', ...b.sticker, ...inst.sticker, text: inst.iconText || inst.season || '' }),
    })));
}
