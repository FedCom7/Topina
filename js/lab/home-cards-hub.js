/**
 * Prova di stile "Hub" per le card della home (?cards=hub nel banco): la card
 * dell'NFL Hub, cioe' una carta illustrata (titolo, numero grande, protagonista
 * scontornato, disegno a gesso) e sotto le righe nude sulla pagina.
 *
 * Non chiede dati: li legge dalla card che home.js e home-v2.js hanno gia'
 * disegnato. Solo laboratorio: se lo stile viene scelto, la carta va scritta
 * nei costruttori delle card. CSS in css/home-cards-lab.css.
 */
const NOMI = { capi: 'Capi dei Pianeti', lasers: 'Lasers', oscurus: 'Oscurus', sommo: 'Sommo' };
const FUORI = '.mc-hero, .bk-card, .hv2-gc, .env-card, .mc-sb-card, .sk-card';
const testo = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
const primoTesto = (el) => (el?.firstChild?.textContent || '').trim();
const nomeDaLogo = (img) => NOMI[/team_(\w+)\./.exec(img?.src || '')?.[1]] || '';
const vince = (riga) => riga.querySelectorAll('.mc-dot--w').length;
const andamento = (riga) => { const t = testo(riga.querySelector('.hl-fg-trend')); return (t.includes('▼') ? -1 : 1) * (parseFloat(t.replace(/[^\d.]/g, '')) || 0); };

/** Il migliore della classifica giocatori: la sua riga sparisce, e' diventata la carta. */
function giocatore(c) {
    const r = c.querySelector('.hv2-lb-top');
    if (!r) return null;
    r.hidden = true;
    return {
        num: primoTesto(r.querySelector('.hv2-lb-toppts')), unita: testo(r.querySelector('.hv2-lb-toppts small')),
        nome: testo(r.querySelector('.hv2-lb-topname b')), sotto: testo(r.querySelector('.hv2-lb-topname small')),
        foto: r.querySelector('.hv2-lb-topimg')?.src, href: r.getAttribute('href'),
    };
}

/** Voto del draft o indice di forza: la prima squadra dell'elenco. */
const votoSquadra = (c) => {
    const r = c.querySelector('.mc-row');
    return r && { num: testo(r.querySelector('.dg-grade')) || testo(r.querySelector('.mc-row-value')), nome: testo(r.querySelector('.tname')), logo: r.querySelector('.mc-team img')?.src };
};

/* selettore -> colore della carta, disegno a gesso, protagonista (se c'e') */
const CARTE = [
    ['#hv2-top', 'campo', 'palla', giocatore],
    ['#hv2-mvp', 'oro', 'medaglia', giocatore],
    ['.mc-standings-card', 'dati', 'porta', (c) => {
        const r = c.querySelector('.mc-team-row');
        return r && { num: testo(r.querySelector('.mc-row-value')), nome: testo(r.querySelector('.tname')), logo: r.querySelector('.mc-team img')?.src };
    }],
    ['#lab-close', 'dati', 'fiocco', (c) => {
        const r = c.querySelector('.hl-cc-row'), l = r?.querySelector('.hl-cc-logo');
        return r && { num: testo(r.querySelector('.hl-cc-rec')), unita: 'in close games', nome: nomeDaLogo(l), logo: l?.src };
    }],
    ['#lab-form', 'dati', 'fiamma', (c) => {
        const r = [...c.querySelectorAll('.hl-fg-row')].sort((a, b) => vince(b) - vince(a) || andamento(b) - andamento(a))[0], l = r?.querySelector('.hl-fg-logo');
        return r && { num: `${vince(r)}–${r.querySelectorAll('.mc-dot').length - vince(r)}`, unita: 'last 5', nome: nomeDaLogo(l), logo: l?.src };
    }],
    ['#lab-dynasty', 'oro', 'corona', (c) => {
        const r = c.querySelector('.hl-dy-row'), n = r?.querySelectorAll('.hl-dy-rings b').length;
        return n ? { num: String(n), unita: n === 1 ? 'title' : 'titles', nome: testo(r.querySelector('.hl-dy-team')), logo: r.querySelector('img')?.src } : null;
    }],
    ['.sala-card', 'oro', 'trofeo', (c) => {
        const [anno, nome] = (c.querySelector('.sala-nicchia[aria-selected="true"]')?.getAttribute('aria-label') || '').split(', ');
        return nome ? { num: anno, unita: 'champion', nome, foto: c.querySelector('.sala-coppa')?.src, coppa: true } : null;
    }],
    [':has(> .mc-cta[href="#draftgrades"]) ~ .mosaic-card:has(> .mc-cta[href="#draftgrades"])', 'dati', 'strati', votoSquadra],
    [':has(> .mc-cta[href="#draftgrades"])', 'dati', 'lavagna', votoSquadra],
    ['.mc-nums-card', 'campo', 'campo'], ['#hv2-facts', 'campo', 'palla'], ['#lab-pos', 'campo', 'schema'],
    ['#hv2-waivers', 'dati', 'scambio'], ['#lab-heat', 'dati', 'calendario'], ['#lab-franchise', 'campo', 'casco'],
    [':has(> .mc-cta[href="#draft"])', 'dati', 'maglia'], [':has(> .mc-cta[href="#allpro"])', 'oro', 'stella'],
    [':has(> .mc-cta[href="#halloffame"])', 'oro', 'tempio'],
];

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
const immagine = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; return i; };

/** Rivalita': due meta' oblique coi colori delle squadre, come le partite
 *  dell'Hub. La sfida ruota, quindi si ridisegna quando cambia. */
function sfida(card, carta) {
    const palco = card.querySelector('.hv2-rv-stage');
    let fatto = '';
    const disegna = () => {
        const s = palco.querySelector('.hv2-rv-slide.is-on'), f = s?.querySelector('.hl-rv-face');
        if (!f) return;
        const [a, b] = f.querySelectorAll('.hl-rv-logo'), [va, vb] = f.querySelectorAll('.hl-rv-w');
        const chiave = a.src + b.src;
        if (chiave === fatto) return;
        fatto = chiave;
        carta.style.setProperty('--ca', f.style.getPropertyValue('--ca'));
        carta.style.setProperty('--cb', f.style.getPropertyValue('--cb'));
        const riga = el('div', 'hc-sfida');
        riga.append(immagine(a.src), el('b', '', va.dataset.count || testo(va)), el('b', '', vb.dataset.count || testo(vb)), immagine(b.src));
        carta.querySelector('.hc-sfida')?.remove();
        carta.append(riga);
    };
    disegna();
    new MutationObserver(disegna).observe(palco, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

function vesti(card) {
    if (card.matches(FUORI) || card.querySelector(':scope > .hc-carta')) return;
    const titolo = card.querySelector(':scope > .mc-title'), sopra = card.querySelector(':scope > .mc-kicker');
    if (!titolo) return;
    const rivali = card.id === 'hv2-rival';
    const [, colore, disegno, chi] = CARTE.find(([s]) => card.matches('.mosaic-card' + s)) || ['', 'dati', 'palla'];
    const carta = el('header', `hc-carta hc-carta--${rivali ? 'sfida' : colore}`);
    titolo.before(carta);
    if (sopra) carta.append(sopra);
    carta.append(titolo);
    if (rivali) { sfida(card, carta); return; }
    const p = chi?.(card);
    const gesso = el('i', 'hc-gesso');
    gesso.style.setProperty('--gesso', `url("${new URL(`../../images/filigrana-card/gesso-${disegno}.svg`, import.meta.url)}")`);
    carta.append(gesso);
    if (!p?.num) { carta.classList.add('hc-carta--porta'); return; }
    const num = el('p', 'hc-num', p.num);
    if (p.unita) num.append(el('small', '', p.unita));
    const nome = el(p.href ? 'a' : 'p', 'hc-nome', p.nome);
    if (p.href) nome.href = p.href;
    if (p.sotto) nome.append(el('small', '', p.sotto));
    carta.append(num, nome, immagine(p.foto || p.logo, p.coppa ? 'hc-coppa' : p.foto ? 'hc-foto' : 'hc-logo'));
}

export function cardHub() {
    const mosaico = document.querySelector('.mosaic');
    if (!mosaico) return;
    const tutte = () => mosaico.querySelectorAll(':scope > .mosaic-card').forEach(vesti);
    tutte();
    // qualche card (waiver, Breaking) arriva dopo
    new MutationObserver(tutte).observe(mosaico, { childList: true });
}
