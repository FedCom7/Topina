/**
 * Quale file di uno stesso video scaricare, e quanto aspettarlo. Tre per stadio:
 * `{key}.mp4` (1920), `{key}-4k.mp4` per gli schermi che hanno davvero quei punti
 * (chiesto dall'utente, 2026-12-29: sullo schermo grande si vedeva la poca
 * qualita'), `{key}-v.mp4` in piedi per il telefono, a 1080. Se il 4K non arriva in tempo si
 * ripiega da soli su quello da 1920.
 */
const PUNTI_4K = 2400;    // punti veri in larghezza: sotto, il 1920 basta e pesa un quarto
const attendi = (ms) => new Promise(ok => setTimeout(ok, ms, false));

const inPiedi = () => matchMedia('(orientation: portrait)').matches;
// la velocita' che dichiara Chrome sbaglia troppo per decidere: decide il tempo che ci mette davvero
const serve4K = () => innerWidth * devicePixelRatio >= PUNTI_4K;

/** Comincia a scaricare `base` (senza estensione) in `v`. `entro(ms)`: true se si puo' far partire. */
export function caricaVideo(v, base) {
    const prova = (coda) => new Promise(ok => {
        v.addEventListener('canplaythrough', () => ok(true), { once: true });
        v.addEventListener('error', () => ok(false), { once: true });
        v.src = `${base}${coda}.mp4`;
        v.load();
    });
    const grande = !inPiedi() && serve4K();
    let giro = prova(inPiedi() ? '-v' : grande ? '-4k' : ''), fermo = false;
    return {
        async entro(ms) {
            if (grande) {
                if (await Promise.race([giro, attendi(ms * .6)])) return !fermo;
                if (fermo) return false;
                giro = prova('');
            }
            return await Promise.race([giro, attendi(ms)]) && !fermo;
        },
        ferma() { fermo = true; },
    };
}
