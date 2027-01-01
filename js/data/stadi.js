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
 * direttamente dentro e il tasto Flyover non c'e'. Per il telefono c'e' un volo a
 * parte, `{key}-v.mp4`, che entra dal tetto; `{key}-4k.mp4` per gli schermi grandi.
 */
export const VOLI = new Set(['capi', 'lasers', 'oscurus', 'sommo', 'sb-2026']);

/**
 * Lo stadio della finale, anno per anno: campo neutro, col tetto acceso nei colori delle due
 * finaliste. Per questo i video valgono per un solo Super Bowl: senza la voce dell'anno
 * si entra senza volo e il recap parte senza lo stadio, come prima.
 */
export const FINALI = { 2026: { key: 'sb-2026', nome: 'Super Bowl VIII', citta: 'San Francisco' } };
