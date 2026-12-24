/**
 * Topina League — il reveal della copertina deve ancora andare in scena?
 *
 * Lo sa il segnalibro di hero-reveal.js (una volta al giorno per tema) e lo
 * deve sapere anche lo scheletro della home, prima che arrivi tutto il resto:
 * se oggi le lame devono cadere, la card Topina carica gia' SENZA scritte
 * (classe `hr-attesa`), e logo e nome compaiono solo alla fine del reveal.
 * Con le scritte a schermo si vedeva la card intera e poi l'animazione che
 * ricominciava da capo. File senza import: entra nel primo grafo di moduli.
 */
const STORE = 'topina-hero-reveal-v1';   // pochi byte, non è una cache

// il giorno e il tema: il Super Bowl ha il suo reveal anche se i playoff
// si sono visti la mattina stessa
const segno = (tema) => `${tema}:${new Date().toISOString().slice(0, 10)}`;
export const giaVisto = (tema) => { try { return localStorage.getItem(STORE) === segno(tema); } catch { return false; } };
export const segnaVisto = (tema) => { try { localStorage.setItem(STORE, segno(tema)); } catch { /* niente */ } };
export const ridotto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const provaReveal = () => /[?&]reveal=1\b/.test(location.search);

/** Il reveal previsto per questa visita, dal tema che il <head> ha gia' acceso. */
export function revealPrevisto() {
    const c = document.documentElement.classList;
    const tema = ['playoffs', 'superbowl'].find(t => c.contains(`tema-${t}`));
    return !!tema && !ridotto() && (!giaVisto(tema) || provaReveal());
}
