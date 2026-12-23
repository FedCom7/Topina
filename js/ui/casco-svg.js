/**
 * Il casco che corre sul campo di Standings e Playoff Picture: moderno e opaco,
 * con prese d'aria, griglia, cinturino e mentoniera. Disegnato a mano su una
 * forma scelta dall'utente (nessun marchio del produttore). I colori sono quelli
 * del casco Home di ogni squadra: tinta sotto, luci e ombre sopra in bianco e nero.
 */
import { UNIFORMS } from './uniform-svg.js?v=5';
import { TEAM_LOGO_SCALE } from '../data/team-config.js?v=538';

const CALOTTA = 'M131 204C124 172 126 140 139 116C152 86 180 58 216 41C254 23 302 22 341 34C357 39 370 45 375 53L381 67C394 78 406 93 412 109L420 133C421 152 412 168 401 187L391 214L380 262C371 267 361 262 355 262C351 286 345 301 329 312L311 322C318 306 318 292 311 284L279 243C276 226 279 208 286 192C288 180 292 174 298 168L262 158C249 159 240 164 234 170C221 181 211 198 200 214L145 240C138 228 133 217 131 204Z';
const DENTRO = 'M196 216L234 168L262 156L300 166L284 200L278 240L312 284L316 318L286 338L262 302L238 298L222 254L190 243Z';
/* la griglia: prima le sbarre dietro, poi quelle davanti */
const DIETRO = 'M256 290L284 350M181 254L219 304M204 218L252 286';
const DAVANTI = 'M250 176L203 217L151 242Q124 252 124 263Q125 275 137 273L182 257L202 246M276 262L242 285L167 347M185 336C196 361 216 381 247 397M170 346C184 372 206 393 241 404L276 366L314 310';
const clip = (x, y) => `<g transform="translate(${x} ${y}) rotate(20)"><path d="M-15 -23L15 -23L17 4Q12 21 0 23Q-12 21 -17 4Z" fill="#cfd3da" stroke="#33363d" stroke-width="2"/><path d="M-15 -23L15 -23L15.6 -13L-15.6 -13Z" fill="#fff" opacity=".75"/><circle r="9" cy="3" fill="#8b9099" stroke="#4a4e56" stroke-width="2"/><path d="M-5 3H5" stroke="#30333a" stroke-width="2.6"/></g>`;

/**
 * `team`: la chiave di una nostra squadra, o { shell, mask, logo, scala } per un casco
 * qualunque (le squadre NFL di Game Day). `id` unico nella pagina (sfumature);
 * `verso`: da che parte guarda.
 */
export function cascoSVG(team, id, verso = 'destra') {
    const altro = typeof team === 'object' ? team : null;
    const h = altro || UNIFORMS[team][0].helmet, gira = verso === 'destra', u = (n) => `cs-${id}-${n}`;
    const L = 192 * (altro ? altro.scala || 1 : TEAM_LOGO_SCALE[team] || 1), lx = 278, ly = 108;
    const file = altro ? altro.logo : `Team%20Logo/team_${team}_transparent.png`;
    // `specchia`: il verso del casco in cui il logo va specchiato, cosi' com'e'.
    const logo = !file ? '' : `<image href="${file}" x="${-L / 2}" y="${-L / 2}" width="${L}" height="${L}" transform="translate(${lx} ${ly}) ${gira ? 'scale(-1 1) rotate(10)' : 'rotate(-10)'}${altro?.specchia === verso ? ' scale(-1 1)' : ''}"/>`;
    return `<svg viewBox="106 22 340 382"${gira ? ' style="transform:scaleX(-1)"' : ''} aria-hidden="true">
    <defs>
        <radialGradient id="${u('l')}" gradientUnits="userSpaceOnUse" cx="238" cy="66" r="190"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <linearGradient id="${u('o')}" gradientUnits="userSpaceOnUse" x1="250" y1="90" x2="292" y2="320"><stop offset="0" stop-opacity="0"/><stop offset=".5" stop-opacity=".24"/><stop offset="1" stop-opacity=".62"/></linearGradient>
        <linearGradient id="${u('r')}" gradientUnits="userSpaceOnUse" x1="330" y1="0" x2="420" y2="0"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".34"/></linearGradient>
        <clipPath id="${u('c')}"><path d="${CALOTTA}"/></clipPath>
    </defs>
    <g transform="rotate(10 280 212)" stroke-linecap="round" stroke-linejoin="round">
        <path d="M418 134L431 150L438 181L392 214L384 200Z" fill="#17181d"/><path d="M431 152L438 181L432 184L426 158Z" fill="#aeb3bb"/>
        <path d="M364 250C360 292 338 332 290 335" fill="none" stroke="#c9ccd1" stroke-width="14"/><path d="M364 250C360 292 338 332 290 335" fill="none" stroke="#8f949c" stroke-width="14" stroke-dasharray="1.5 5" stroke-linecap="butt"/>
        <path d="${DENTRO}" fill="#121318"/>
        <path d="M232 332Q222 340 222 352Q224 372 242 381Q262 386 280 374Q287 356 278 338L262 328Z" fill="#1c1d23"/><path d="M231 338Q229 350 236 360" fill="none" stroke="#fff" stroke-width="5" opacity=".45"/>
        <path d="${DIETRO}" fill="none" stroke="${h.mask}" stroke-width="8"/><path d="${DIETRO}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="8"/>
        <path d="${CALOTTA}" fill="${h.shell}"/>
        <g clip-path="url(#${u('c')})">
            <path d="M375 53C356 84 352 112 360 140L330 230L352 240L420 250L440 60Z" fill="#000" opacity=".16"/>
            <path d="M375 53C356 84 352 112 361 140" fill="none" stroke="#fff" stroke-width="4" opacity=".3"/>
            <path d="M139 172C146 126 168 84 214 60" fill="none" stroke="#000" stroke-width="3" opacity=".14"/>
            <path d="M160 186L188 186L250 118" fill="none" stroke="#fff" stroke-width="6" opacity=".26"/>
            <path d="${CALOTTA}" fill="url(#${u('o')})"/><path d="${CALOTTA}" fill="url(#${u('r')})"/><path d="${CALOTTA}" fill="url(#${u('l')})"/>
            <path d="M139 116C152 86 180 58 216 41C254 23 302 22 341 34C357 39 370 45 375 53" fill="none" stroke="#fff" stroke-width="6" opacity=".3"/>
            <path d="M279 243C276 226 279 208 286 192C288 180 292 174 298 168" fill="none" stroke="#fff" stroke-width="5" opacity=".28"/>
        </g>
        ${logo}
        <g fill="#0b0c10"><path d="M168 168L188 165L218 138L191 172L186 176L168 178Z"/><path d="M190 80L222 57L219 64Z"/><path d="M272 43L312 43Q319 44 319 50L319 58Q297 45 272 43Z" /><path d="M343 170L359 168L345 210L310 219Z"/><path d="M382 72L390 80L386 86L380 82Z"/></g>
        <path d="M310 220.500L346 211L360 168" fill="none" stroke="#fff" stroke-width="3" opacity=".42"/><path d="M168 180L187 178L219 139" fill="none" stroke="#fff" stroke-width="2.500" opacity=".4"/>
        <circle cx="325" cy="251" r="8" fill="#0b0c10" opacity=".75"/><circle cx="325" cy="251" r="3.500" fill="#7d828b"/>
        <path d="M373 183L387 170L393 184L379 264Q366 272 354 262L358 226Z" fill="#17181d"/><path d="M379 194L369 226" stroke="#c9ccd1" stroke-width="13" stroke-linecap="butt"/><path d="M379 194L369 226" stroke="#8f949c" stroke-width="13" stroke-dasharray="1.500 4" stroke-linecap="butt"/>
        <path d="M254 156L268 150L298 160Q304 166 298 175L262 166Z" fill="#17181d"/><path d="M258 155L268 152L294 160" fill="none" stroke="#e8eaee" stroke-width="3.500"/><circle cx="294" cy="167" r="5" fill="#cfd3da"/>
        <path d="${DAVANTI}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="12.500"/><path d="${DAVANTI}" fill="none" stroke="${h.mask}" stroke-width="9.500"/><path d="${DAVANTI}" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="2.400" transform="translate(-1.500 -2)"/>
        ${clip(249, 199)}${clip(301, 297)}
    </g></svg>`;
}
