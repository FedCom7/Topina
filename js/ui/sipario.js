/**
 * Il sipario d'apertura — UNO, condiviso da Night Recap, Final Whistle e dal
 * primo disegno della pagina.
 *
 * Prima ogni scena alzava il suo: il Night Recap un `.nr-overlay`, Final
 * Whistle un `.wr-overlay`, entrambi col solito "Loading...", e sotto la home
 * aveva gia' il suo caricamento dentro la pagina. Misurato il 2026-12-09
 * aprendo il sito: caricamento della home a 0,25 s, sipario del Night Recap a
 * 1,1 s (arrivava solo quando era caricata tutta app.js), quello di Final
 * Whistle a 1,2 s sotto di lui, e quando il primo si abbassava compariva il
 * secondo identico. A schermo sembravano tre caricamenti in fila.
 *
 * Ora il sipario e' scritto in index.html, quindi c'e' dal primo istante, e si
 * abbassa UNA volta sola, quando chi lo tiene l'ha lasciato tutto:
 *
 *  - `nr`     il Night Recap, finche' non sa se c'e' un replay;
 *  - `wr`     Final Whistle, finche' non sa se c'e' un esito da mostrare;
 *  - `pagina` boot(), finche' la sezione aperta non ha smesso di caricare —
 *             senza, abbassandosi a dati non ancora arrivati, si vedeva sotto
 *             il caricamento della home e si tornava a due caricamenti.
 *
 * Le scene stanno SOPRA il sipario (z-index piu' alto): chi ha qualcosa da
 * mostrare monta la scena e poi lascia il sipario, cosi' sotto non si
 * intravede mai la home col punteggio.
 *
 * Il sipario nasce solo per chi ha una squadra del cuore (lo decide lo script
 * nel <head> di index.html, classe `sipario-su`): senza, Night Recap e Final
 * Whistle non partono, e alla pagina basta il suo caricamento.
 */

const presi = new Set();
const attese = new Map();

function elemento() {
    if (!document.documentElement.classList.contains('sipario-su')) return null;
    return document.getElementById('sipario');
}

/** Lo crea se manca (index.html lo porta gia'; serve se lo script nel head
 *  non l'ha acceso). */
function monta() {
    let el = document.getElementById('sipario');
    if (!el) {
        el = document.createElement('div');
        el.id = 'sipario';
        el.className = 'sipario';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-label', 'Loading');
        el.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading...</p></div>';
        document.body.prepend(el);
    }
    document.documentElement.classList.add('sipario-su');
    return el;
}

/**
 * Tiene alzato il sipario a nome di `chi`. Sincrona e senza rete.
 * `crea`: se non c'e', lo alza (Night Recap e Final Whistle); senza, tiene
 * solo un sipario gia' su (la pagina, che non deve coprire chi non ne ha uno).
 * Ritorna true se il sipario e' su.
 */
export function tieni(chi, { crea = false } = {}) {
    const el = elemento() || (crea ? monta() : null);
    if (!el) return false;
    presi.add(chi);
    return true;
}

/** `chi` non ne ha piu' bisogno. L'ultimo che lo lascia lo abbassa. */
export function rilascia(chi) {
    if (!presi.delete(chi)) return;
    (attese.get(chi) || []).forEach(ok => ok());
    attese.delete(chi);
    if (!presi.size) abbassa();
}

/** Si risolve quando `chi` ha lasciato il sipario (subito, se non lo teneva). */
export function rilasciato(chi) {
    if (!presi.has(chi)) return Promise.resolve();
    return new Promise(ok => {
        if (!attese.has(chi)) attese.set(chi, []);
        attese.get(chi).push(ok);
    });
}

/**
 * Lascia il sipario a nome di `chi` quando la sezione aperta ha finito di
 * caricare: nessun `.loading-state` dentro di lei per due controlli di fila
 * (una sezione appena aperta puo' metterci un attimo a scrivere il suo).
 * Con un tetto: una sezione che resta a meta' non deve tenere coperto il sito,
 * menu compreso. Otto secondi: la home di solito e' pronta in 2-4, ma Firebase
 * ha un timeout di 10 e quando lo tocca e' meglio ridare il menu che aspettare.
 */
export function rilasciaQuandoPronta(chi, { tetto = 8000 } = {}) {
    if (!presi.has(chi)) return;
    const inizio = Date.now();
    let pronte = 0;
    const guarda = () => {
        if (!presi.has(chi)) return;
        const sez = document.querySelector('.page-section.active');
        pronte = sez && !sez.querySelector('.loading-state') ? pronte + 1 : 0;
        if (pronte >= 2 || Date.now() - inizio > tetto) return rilascia(chi);
        setTimeout(guarda, 120);
    };
    setTimeout(guarda, 120);
}

function abbassa() {
    const el = document.getElementById('sipario');
    if (!el) return;
    el.removeAttribute('id');
    const via = () => {
        el.remove();
        document.documentElement.classList.remove('sipario-su');
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return via();
    // chi vuole abbassarlo a modo suo ferma l'evento; oggi nessuno lo fa (lo
    // usava il finale a inchiostro, ora solo in preview-loaders.html)
    if (!document.dispatchEvent(new CustomEvent('sipario-giu', { detail: el, cancelable: true }))) return via();
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = via;
}
