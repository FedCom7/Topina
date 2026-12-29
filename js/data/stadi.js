/**
 * Gli stadi di casa. Foto (`images/stadi/`) e video dall'alto (`videos/stadi/`)
 * vengono dai modelli 3D: stessa inquadratura e stessa ora per tutti. Senza voce
 * qui non escono né la foto né l'intro del recap.
 */
export const STADI = { capi: 'Planet Dome', lasers: 'The Laser Dome', oscurus: 'Oscurus Arena', sommo: 'Sommo Field' };

/** I posti in gradinata, contati nei modelli 3D e arrotondati (palchi esclusi). */
export const POSTI = { capi: 67900, lasers: 57600, oscurus: 80900, sommo: 78600 };

/**
 * I voli d'ingresso del Game Center (`videos/volo/{key}.mp4`): l'elicottero arriva
 * sullo stadio e ci finisce addosso. Senza voce qui il Game Center si apre
 * direttamente dentro e il tasto Flyover non c'e'. `VOLO_IN_PIEDI`: ci sono anche
 * i `{key}-v.mp4` per il telefono; finche' non ci sono si ritaglia l'orizzontale.
 */
export const VOLI = new Set([]);      // spento finche' non ci sono i video definitivi
export const VOLO_IN_PIEDI = false;
