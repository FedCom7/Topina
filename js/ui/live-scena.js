/**
 * I pezzi comuni del Live, qualunque sia la visione scelta: tabellone, confronto fra le due rose, panchine,
 * ultime giocate, Score race. Solo HTML e numeri: niente rete e niente dati della lega, quelli li prepara
 * sections/live.js (`statoLive`) in uno stato `s` fatto cosi':
 *   s.lati[0|1]  { key, nome, tit: [nove x], pan: [x], tot, proj, mancano, ora }   0 = a sinistra nel tabellone
 *   s.prob       { p1, exp1, exp2 } o null       s.via  la giornata e' cominciata       s.finita, s.sel, s.round
 *   x            { nome, corto, pos, nfl, f: pre|in|post|bye|vuoto, pts, proj, testo (le statistiche), dove (l'ora, "Q3 5:20",
 *                  "Final", "Bye"), avv ("vs BUF"), sfida (la sigla), palla, rz, inj, foto, attr, dati, logo (vero per le difese) }
 * Un numero col solo contorno e' una previsione, in tutte le visioni.
 */
import { TEAM_PALETTE } from '../data/team-config.js?v=539';

/** I nove posti, nell'ordine in cui li mostrano tutte le visioni. */
export const POSTI = ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'DEF', 'K'];
export const inPiedi = matchMedia('(max-width: 760px), (max-width: 1000px) and (orientation: portrait)');
export const stretto = matchMedia('(max-width: 760px)');
export const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const f1 = (n) => (Math.round((+n || 0) * 10) / 10).toFixed(1);
export const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const segno = (n) => `${n > 0 ? '+' : '−'}${f1(Math.abs(n))}`;
/** Nelle maschere serve l'indirizzo intero: in una variabile CSS si risolverebbe dal foglio di stile. */
export const filigrana = (key) => new URL(`images/filigrana/${key}.webp`, document.baseURI).href;
export const logoSquadra = (key) => `Team%20Logo/team_${key}.svg`;

export const logoNfl = (sigla) => `https://a.espncdn.com/i/teamlogos/nfl/500-dark/${String(sigla).toLowerCase()}.png`;

export const colori = (s) => s.lati.map((l, i) => { const c = TEAM_PALETTE[l.key] || { bright: '#c9ccd2', identity: '#3b3e45' }; return `--c${i + 1}v:${c.bright};--i${i + 1}:${c.identity}`; }).join(';');

export const img = (x, cls = '') => `<img alt=""${cls ? ` class="${cls}"` : ''} src="${x.foto}"${x.f === 'vuoto' || x.logo ? '' : ` data-headshot data-player-name="${esc(x.nome)}" data-team="${esc(x.nfl)}" data-pos="${esc(x.pos)}"`}>`;
export const prima = (x) => x.f === 'pre' || x.f === 'bye' || x.f === 'vuoto';
/** Il numero di un giocatore: punti veri, o la previsione finche' la sua partita non comincia. */
export const cifra = (x) => (x.f === 'pre' ? (x.proj == null ? '–' : f1(x.proj)) : x.f === 'bye' || x.f === 'vuoto' ? '–' : f1(x.pts));

/** Classi e numero su un elemento che porta un `.p`. */
export function segni(e, x) {
    const pre = prima(x), p = e.querySelector('.p');
    e.classList.toggle('s-pre', pre);
    e.classList.toggle('s-in', x.f === 'in');
    e.classList.toggle('on-palla', !!x.palla);
    e.classList.toggle('rz', !!x.rz);
    const t = cifra(x);
    if (p.textContent !== t) p.textContent = t;
    p.classList.toggle('pre', x.f === 'pre' && t !== '–');
    const i = e.querySelector('.inj');
    if (i && i.innerHTML !== x.inj) i.innerHTML = x.inj;
    for (const [k, v] of Object.entries(x.dati)) if (e.dataset[k] !== v) e.dataset[k] = v;
}

/** I punti appena arrivati, che salgono dal numero. `era`: com'era lo stesso giocatore al giro prima. */
export function salto(e, x, era, dove = null) {
    if (!era || era.nome !== x.nome || prima(x) || fermo()) return;
    const d = x.pts - (prima(era) ? 0 : era.pts);
    if (Math.abs(d) < .05 || !e.getClientRects().length) return;
    const o = document.createElement('span'), p = dove || e.querySelector('.p');
    o.className = 'pop';
    o.textContent = segno(d);
    const a = p.getBoundingClientRect(), b = e.getBoundingClientRect();
    o.style.left = `${a.left - b.left}px`;
    o.style.top = `${a.top - b.top - 16}px`;
    e.append(o);
    setTimeout(() => o.remove(), 1600);
    e.classList.remove('lampo'); void e.offsetWidth; e.classList.add('lampo');
}

/* ── Il tabellone: il confine fra le due meta' segue la probabilita' ── */
export const duoHTML = (s) => `<div class="duo">${s.lati.map((l, i) => `<div class="duo-l l${i + 1}">${l.key ? `<div class="fil" style="--m:url('${filigrana(l.key)}')"></div>` : ''}</div>`).join('')}<div class="duo-filo"></div>
    ${s.lati.map((l, i) => `<button type="button" class="duo-t l${i + 1}" data-lato="${i}" aria-label="Show ${esc(l.nome)}"><strong>${esc(l.nome)}</strong><span class="big"></span><small></small></button>`).join('')}</div>`;

const conti = new WeakMap();
/** Il numero sale (o scende) invece di cambiare di scatto. */
function conta(el, a) {
    const da = parseFloat(el.textContent), giro = {};
    conti.set(el, giro);
    if (!Number.isFinite(da) || Math.abs(da - a) < .05 || fermo()) { el.textContent = f1(a); return; }
    const t0 = performance.now(), passo = (t) => {
        if (conti.get(el) !== giro) return;
        const q = Math.min(1, Math.max(0, (t - t0) / 900));
        el.textContent = f1(da + (a - da) * (1 - (1 - q) ** 3));
        if (q < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
}

export function aggiornaDuo(d, s, anima = false) {
    const [a, b] = s.lati, p1 = s.prob ? s.prob.p1 : s.via && a.tot + b.tot > 0 ? a.tot / (a.tot + b.tot) : .5;
    d.style.setProperty('--x', `${stretto.matches ? 45 + p1 * 10 : 32 + p1 * 36}%`);
    s.lati.forEach((l, i) => {
        const e = d.querySelector(`.duo-t.l${i + 1}`), n = e.querySelector('.big'), v = s.via ? l.tot : l.proj;
        n.classList.toggle('pre', !s.via && v != null);
        if (v == null) n.textContent = '–'; else if (anima && s.via) conta(n, v); else { conti.delete(n); n.textContent = f1(v); }
        const pr = s.prob && Math.min(99, Math.max(1, Math.round((i ? 1 - s.prob.p1 : s.prob.p1) * 100)));   // finche' si gioca niente e' certo
        e.querySelector('small').innerHTML = s.finita ? (l.tot >= s.lati[1 - i].tot ? (a.tot === b.tot ? '<b>Tied</b>' : '<b>Winner</b>') : `by ${f1(Math.abs(a.tot - b.tot))}`)
            : s.prob ? `<b>${pr}%</b> to win${s.via && !stretto.matches ? `, ${f1(i ? s.prob.exp2 : s.prob.exp1)} projected` : ''}`
                : s.via && l.proj != null ? `${f1(l.proj)} projected` : '';
    });
}

/* ── Il confronto: i nove posti faccia a faccia, la barra e' quanto ha fatto, la tacca quanto ci si aspettava ── */
const PIENO = 42;
export const confrontoHTML = (s) => `<div class="fac"><div class="ult"></div>${POSTI.map((r, k) => `<div class="fr" style="--k:${k}">${s.lati.map((l, i) => { const x = l.tit[k];
    return `<div class="fg l${i + 1}" data-f="${i}${k}" ${x.attr}>${img(x)}<span class="inj"></span><div class="w"><b><span class="nl">${esc(x.nome)}</span><span class="nc">${esc(x.corto)}</span><i class="palla"></i></b><small></small></div><span class="p big"></span></div>`; }).join(`<i>${r}</i>`)}</div>`).join('')}</div>`;

export function aggiornaConfronto(box, s, pr) {
    s.lati.forEach((l, i) => l.tit.forEach((x, k) => {
        const e = box.querySelector(`[data-f="${i}${k}"]`);
        segni(e, x);
        e.style.setProperty('--w', prima(x) ? 0 : Math.min(100, Math.max(3, x.pts / PIENO * 100)));
        e.style.setProperty('--pj', x.proj == null ? -2 : Math.min(100, x.proj / PIENO * 100));
        e.classList.toggle('vince', !prima(x) && x.pts >= s.lati[1 - i].tit[k].pts);
        e.querySelector('small').textContent = x.f === 'pre' ? [stretto.matches ? '' : x.avv, x.dove].filter(Boolean).join(', ') : x.f === 'in' ? [x.dove, stretto.matches ? '' : x.testo].filter(Boolean).join(', ') : x.testo || x.dove;
        if (pr) salto(e, x, pr.lati[i].tit[k]);
    }));
}

export function aggiornaUltima(e, u, attesa) {
    const id = u ? u.id : attesa;
    if (!e || e.dataset.id === id) return;
    e.dataset.id = id;
    e.className = `ult l${(u?.l ?? 0) + 1}`; void e.offsetWidth; e.classList.add('nuova');
    e.innerHTML = u ? `${img(u.x)}<b>${esc(u.x.corto)}</b><span class="p">${segno(u.pts)}</span><span>${esc(u.testo)}</span><span class="dov">${esc(u.partita)}</span>` : `<span>${esc(attesa)}</span>`;
}

/* ── Le panchine, una colonna per squadra ── */
export const pancaHTML = (s) => `<h2 class="tp">Bench</h2><div class="pan">${s.lati.map((l, i) => `<div>${l.pan.map((x, k) => `<div class="pa" data-b="${i}${k}" ${x.attr}>${img(x)}<span class="inj"></span><span class="chi-e">${esc(x.nome)}<small></small></span><b class="p"></b></div>`).join('')}</div>`).join('')}</div>`;
export function aggiornaPanca(box, s) {
    s.lati.forEach((l, i) => l.pan.forEach((x, k) => {
        const e = box.querySelector(`[data-b="${i}${k}"]`);
        segni(e, x);
        e.querySelector('small').textContent = x.f === 'pre' ? '' : x.testo || x.dove;
    }));
}

/* ── Le ultime giocate dei titolari ── */
const RIGHE = 6;
export function aggiornaFeed(box, giocate, tutte) {
    const u = giocate.slice(0, tutte ? 60 : RIGHE), id = `${u.map(x => x.id).join()}|${giocate.length > RIGHE}|${tutte}`;
    if (box.dataset.id === id) return false;
    box.dataset.id = id;
    box.innerHTML = u.length ? u.map(g => `<div class="fe l${g.l + 1}" ${g.x.attr}>${img(g.x)}<div><b>${esc(g.x.corto)}</b><small>${esc(g.testo)}</small></div><em>${segno(g.pts)}</em></div>`).join('')
        + (giocate.length > RIGHE ? `<button type="button" class="fe-piu" data-feed>${tutte ? 'Show less' : `Show all ${giocate.length}`}</button>` : '')
        : '<p class="lv-vuoto">Plays by the starters show up here.</p>';
    return true;
}

/* ── Score race: i due totali giocata per giocata, sul solo tempo in cui si gioca ── */
const GIORNO = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short' });
/** `r`: { vivo, blocchi, eventi, finali, adesso } — vedi `datiRace` in live.js. */
export function raceSVG(r, s, W, H) {
    const st = stretto.matches, PR = st ? 62 : 84, PB = 26, LD = 34, fine = r.blocchi.at(-1).b, tot = Math.max(1, r.vivo(fine));
    const mete = s.finita || !s.prob ? r.finali : s.via ? [s.prob.exp1, s.prob.exp2] : s.lati.map(l => l.proj || 0), mx = Math.max(60, ...r.finali, ...mete) * 1.1;
    const x = (t) => LD + r.vivo(t) / tot * (W - PR - LD), y = (v) => 12 + (1 - v / mx) * (H - PB - 12), n = (v) => v.toFixed(1);
    const conto = [0, 0], d = [`M${LD},${n(y(0))}`, `M${LD},${n(y(0))}`], td = [], xf = Math.max(LD, x(Math.min(r.adesso, fine)));
    for (const e of r.eventi) {
        conto[e.lato] += e.pts;
        d[e.lato] += ` H${n(x(e.ts))} V${n(y(conto[e.lato]))}`;
        if (e.td) td.push(`<circle cx="${n(x(e.ts))}" cy="${n(y(conto[e.lato]))}" r="5" class="l${e.lato + 1}"><title>${esc(e.chi)} ${segno(e.pts)}, ${esc(e.testo)}</title></circle>`);
    }
    // la linea finisce sul totale ufficiale
    r.finali.forEach((v, i) => { d[i] += ` H${n(xf)} V${n(y(v))}`; });
    const scosta = (ys, min) => { const o = [...ys]; if (Math.abs(o[0] - o[1]) < min) { const m = (o[0] + o[1]) / 2, a = o[0] <= o[1] ? 0 : 1; o[a] = m - min / 2; o[1 - a] = m + min / 2; } return o; };
    const ye = scosta(r.finali.map(y), st ? 21 : 26), yp = scosta(mete.map(y), 20), passo = mx > 120 ? 50 : 25;
    let righe = '';
    for (let v = passo; v < mx; v += passo) righe += `<path d="M${LD},${n(y(v))}H${W - PR}" class="gr"/><text x="0" y="${n(y(v) + 4)}">${v}</text>`;
    let ultimo = '';
    const giorni = r.blocchi.map(b => { const g = GIORNO.format(b.a + 6e5), t = g === ultimo ? '' : `<text x="${n(x(b.a) + 5)}" y="${H - 7}">${g}</text>`; ultimo = g; return `<path d="M${n(x(b.a))},12V${H - PB}" class="gr gr--v"/>${t}`; }).join('');
    const cominciata = r.eventi.length > 0 || r.finali.some(Boolean), stacca = W - PR - xf > 70;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Score race: ${s.lati.map((l, i) => `${esc(l.nome)} ${f1(r.finali[i])}`).join(', ')}">${righe}${giorni}
        <defs>${[1, 2].map(i => `<linearGradient id="lv-a${i}" x1="0" x2="0" y1="0" y2="1"><stop style="stop-color:var(--c${i})" stop-opacity=".28"/><stop offset="1" style="stop-color:var(--c${i})" stop-opacity="0"/></linearGradient>`).join('')}</defs>
        ${cominciata ? [0, 1].map(i => `<path d="${d[i]} V${n(y(0))} H${LD} Z" fill="url(#lv-a${i + 1})"/>`).join('') + [0, 1].map(i => `<path d="${d[i]}" class="ln l${i + 1}"/>`).join('') + td.join('') : ''}
        ${s.prob && !s.finita ? [0, 1].map(i => `<path d="M${n(xf)},${n(y(r.finali[i]))} L${W - PR},${n(y(mete[i]))}" class="pj l${i + 1}"/><text x="${W - PR + 8}" y="${n(yp[i] + 5)}" class="pt l${i + 1}">${f1(mete[i])}</text>`).join('') : ''}
        ${cominciata && (stacca || s.finita || !s.prob) ? r.finali.map((v, i) => `<text x="${n(xf + 10)}" y="${n(ye[i] + 7)}" class="tt l${i + 1}">${f1(v)}</text>`).join('') : ''}</svg>`;
}

/* ── Il menu della squadra, in alto a destra ── */
export const menuHTML = (squadre, scelta) => `<div class="sq"><button type="button" aria-haspopup="menu" aria-expanded="false"><img alt="" src="${logoSquadra(squadre[scelta].key)}"><span>${esc(squadre[scelta].nome)}</span></button>
    <div class="sq-m" role="menu">${squadre.map((q, i) => `<button type="button" role="menuitemradio" aria-checked="${i === scelta}" data-sq="${i}"><img alt="" src="${logoSquadra(q.key)}">${esc(q.nome)}</button>`).join('')}<a role="menuitem" href="#settings">Change the Live view</a></div></div>`;

export function legaMenu(m, scegli) {
    const b = m.firstElementChild, apri = (v) => { m.toggleAttribute('data-su', v); b.setAttribute('aria-expanded', v); };
    b.onclick = () => apri(!m.hasAttribute('data-su'));
    m.querySelector('.sq-m').onclick = (e) => { const x = e.target.closest('[data-sq]'); if (!x) return; apri(false); scegli(+x.dataset.sq); };
    m.onkeydown = (e) => { if (e.key === 'Escape' && m.hasAttribute('data-su')) { apri(false); b.focus(); } };
    const fuori = (e) => { if (!m.isConnected) document.removeEventListener('click', fuori); else if (!m.contains(e.target)) apri(false); };
    document.addEventListener('click', fuori);
}
export function segnaMenu(m, squadre, scelta) {
    m.querySelector('button img').src = logoSquadra(squadre[scelta].key);
    m.querySelector('button span').textContent = squadre[scelta].nome;
    m.querySelectorAll('[data-sq]').forEach(b => b.setAttribute('aria-checked', +b.dataset.sq === scelta));
}
