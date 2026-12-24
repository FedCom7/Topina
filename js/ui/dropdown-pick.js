/**
 * Selettore a capsula con tendina: stessa interazione dello switch squadra
 * del Live (una capsula con la scelta corrente, il resto in una tendina che
 * si apre e chiude a clic), ma generico — qui serve per anno, week, round,
 * squadra in Game Center, Draft e Analysis.
 *
 * Una voce può avere `group`: quando cambia rispetto alla precedente, la
 * tendina mette un'intestazione (le division delle 32 squadre in Tactics).
 */
export function pickDropdownHTML(id, items, activeIdx) {
    const scelta = items[activeIdx] ?? items[0];
    if (!scelta) return '';
    return `
    <div class="pick-dd" data-pick-id="${id}">
        <button class="year-pill pick-dd-btn" type="button" data-pick-btn
                aria-haspopup="listbox" aria-expanded="false">
            ${scelta.label}
            <span class="pick-dd-caret" aria-hidden="true">▾</span>
        </button>
        <div class="pick-dd-menu" role="listbox" hidden>
            ${items.map((it, i) => `${it.group && it.group !== items[i - 1]?.group ? `
            <span class="pick-dd-group" role="presentation">${it.group}</span>` : ''}
            <button class="pick-dd-item${i === activeIdx ? ' is-on' : ''}" type="button"
                    role="option" aria-selected="${i === activeIdx}" data-value="${it.value}">
                ${it.label}
            </button>`).join('')}
        </div>
    </div>`;
}

/** `onPick(pickId, value)` viene chiamato scegliendo una voce dalla tendina. */
export function bindPickDropdown(container, onPick) {
    container.querySelectorAll('.pick-dd').forEach(box => {
        const capsula = box.querySelector('[data-pick-btn]');
        const menu = box.querySelector('.pick-dd-menu');
        const apri = (si) => {
            menu.hidden = !si;
            capsula.setAttribute('aria-expanded', String(si));
            box.classList.toggle('is-open', si);
        };
        capsula.addEventListener('click', (e) => {
            e.stopPropagation();
            const apre = menu.hidden;
            apri(apre);
            // un clic fuori chiude, come nel Live
            if (apre) {
                document.addEventListener('click', (ev) => {
                    if (!box.contains(ev.target)) apri(false);
                }, { once: true });
            }
        });
        menu.querySelectorAll('[data-value]').forEach(b =>
            b.addEventListener('click', () => { apri(false); onPick(box.dataset.pickId, b.dataset.value); }));
    });
}

/**
 * Mette la capsula del sito davanti ai `<select>` di `container`. Il select
 * resta nel DOM, nascosto, e comanda ancora lui: chi legge `.value` o ascolta
 * `change` non cambia. `data-pick` sul select da' l'id (con "year" la capsula
 * e' rossa). Ritorna la funzione che riallinea le scritte dopo un `.value`
 * messo dal codice; ai `change` ci pensa da sola.
 */
export function vestiTendine(container) {
    const campi = [...container.querySelectorAll('select')].filter(s => !s.dataset.vestito);
    const chiudi = (tranne) => container.querySelectorAll('.pick-dd.is-open').forEach(b => { if (b !== tranne) b.querySelector('[data-pick-btn]').click(); });
    const fine = campi.map(sel => {
        sel.dataset.vestito = '1';
        const nome = sel.closest('label')?.querySelector('span')?.textContent || sel.getAttribute('aria-label') || '';
        const voci = [...sel.options].map(o => ({ value: o.value, label: `<span>${o.innerHTML}</span>` }));
        const t = document.createElement('template');
        t.innerHTML = pickDropdownHTML(sel.dataset.pick || sel.id, voci, Math.max(0, sel.selectedIndex)).trim();
        const box = t.content.firstElementChild, capsula = box.querySelector('[data-pick-btn]'), menu = box.querySelector('.pick-dd-menu');
        // dentro una <label> il clic tornerebbe al select nascosto
        const lab = sel.closest('label');
        if (lab) { const d = document.createElement('div'); d.className = lab.className; d.append(...lab.childNodes); lab.replaceWith(d); }
        sel.hidden = true;
        sel.after(box);
        bindPickDropdown({ querySelectorAll: () => [box] }, (_, v) => { if (v === sel.value) return; sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); });
        capsula.addEventListener('click', () => {
            if (menu.hidden) return;
            chiudi(box);
            box.classList.toggle('is-destra', box.getBoundingClientRect().left + menu.offsetWidth > document.documentElement.clientWidth - 8);
            const on = menu.querySelector('.is-on');
            if (on) menu.scrollTop = on.offsetTop - menu.clientHeight / 2;
        });
        box.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !menu.hidden) { capsula.click(); capsula.focus(); }
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu.hidden) {
                e.preventDefault();
                const b = [...menu.querySelectorAll('[data-value]')], i = b.indexOf(document.activeElement), on = b.findIndex(x => x.classList.contains('is-on'));
                b[i < 0 ? Math.max(0, on) : Math.min(b.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
            }
        });
        const scrivi = () => {
            const o = sel.selectedOptions[0];
            capsula.querySelector('span').innerHTML = o?.innerHTML || '';
            capsula.setAttribute('aria-label', `${nome}: ${o?.textContent || ''}`);
            menu.querySelectorAll('[data-value]').forEach(b => { const si = b.dataset.value === sel.value; b.classList.toggle('is-on', si); b.setAttribute('aria-selected', si); });
        };
        scrivi();
        return scrivi;
    });
    const tutte = () => fine.forEach(f => f());
    campi.forEach(s => s.addEventListener('change', tutte));
    return tutte;
}
