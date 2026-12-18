"""
Prepara le due foto dell'intro del Super Bowl (js/ui/sb-pregame.js).

  python3 scripts/pregame-photos.py <foto-campo.png> <foto-stadio.png>

Le foto sono le aeree del Rose Bowl 2024 di Mark Holtzman (screenshot dati
dall'utente): il campo da vicino e lo stadio intero senza B-2. Escono:
  images/pregame/campo.jpg       il campo ritagliato, senza loghi Rose Bowl /
                                 Prudential / CFP; nelle zone delle squadre
                                 c'e' la sola LUCE (grigio), il colore lo mette
                                 il sito con quello delle finaliste;
  images/pregame/campo-zone.png  la maschera: rosso = squadra di sinistra,
                                 verde = squadra di destra;
  images/pregame/stadio.jpg      lo stadio, ruotato di 180 gradi (Michigan a
                                 sinistra come nella foto del campo).
Le coordinate (in pixel delle foto originali) sono misurate a mano: se
cambiano le foto vanno rimisurate, e con loro le costanti FOTO in sb-pregame.js.
"""
import sys
import numpy as np
from PIL import Image

OUT = 'images/pregame/'
campo = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
H, W, _ = campo.shape
CROP = (360, 230, 2610, 1510)  # il ritaglio del campo: x0, y0, x1, y1
TEN = 157  # 10 yard in pixel nella foto del campo

def clona(a, x0, x1, y0, y1, dx, f=6):
    """Copia sopra [x0,x1)x[y0,y1) quello che sta dx pixel piu' in la' (stessa fase di bande e hash)."""
    src = a[y0:y1, x0 + dx:x1 + dx].copy()
    h, w = y1 - y0, x1 - x0
    yy = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None]
    xx = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :]
    al = np.clip(np.minimum(yy, xx) / f, 0, 1)[..., None]
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - al) + src * al

# i loghi: rosa al centro (due meta' da due lati), Prudential e CFP sulle 25
# la rosa: una toppa sola, la meta' sinistra presa 10 yard a sinistra e la
# destra 10 yard a destra (cosi' nessuna sorgente tocca un altro logo)
toppa = np.concatenate([campo[752:1075, 1335 - TEN:1485 - TEN], campo[752:1075, 1485 + TEN:1640 + TEN]], 1)
h, w = toppa.shape[:2]
yy = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None]
xx = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :]
al = np.clip(np.minimum(yy, xx) / 10, 0, 1)[..., None]
campo[752:1075, 1335:1640] = campo[752:1075, 1335:1640] * (1 - al) + toppa * al
clona(campo, 1008, 1172, 832, 912, -TEN)
clona(campo, 1798, 1962, 832, 912, +TEN)
clona(campo, 1036, 1150, 606, 742, +TEN)
clona(campo, 1826, 1930, 606, 742, -TEN)

# le persone in campo (la banda, i fotografi, le ombre): fra le due goal line
# righe, hash e bande di taglio si ripetono identiche ogni 10 yard, le persone
# no. Per ogni pixel si prende la mediana (per luminanza) delle dieci copie
# distanti 10 yard: chi sta in meno di meta' delle copie sparisce.
G0, G1 = 698, 2271           # goal line nella foto
Y0, Y1 = 460, 1282           # dentro le laterali
P10 = (G1 - G0) / 10
xs = np.arange(G0, G1)
o = (xs - G0) % P10
pile = np.stack([campo[Y0:Y1, np.clip(np.round(G0 + k * P10 + o).astype(int), 0, W - 1)] for k in range(10)])
lp = pile @ np.array([0.3, 0.59, 0.11], np.float32)
idx = np.argsort(lp, axis=0)[4]
campo[Y0:Y1, G0:G1] = np.take_along_axis(pile, idx[None, ..., None], 0)[0]
# i numeri e le G non si ripetono (10, 20, 30...): la mediana li rende una
# poltiglia, quindi le loro due fasce si coprono con l'erba di poco sotto/sopra
# (stessa colonna: righe e bande restano). Li ridisegna il sito.
campo[546:616, G0:G1] = campo[641:711, G0:G1]
campo[1120:1192, G0:G1] = campo[1025:1097, G0:G1]

# le fasce attorno al campo (vernice uniforme lungo la fascia): mediana mobile
# nel verso della fascia, a tratti separati dove cambia colore (sulle 20)
from numpy.lib.stride_tricks import sliding_window_view as finestre
def liscia(y0, y1, x0, x1, asse, k=81):
    blocco = campo[y0:y1, x0:x1]
    p = k // 2
    pad = np.pad(blocco, ((p, p), (0, 0), (0, 0)) if asse == 0 else ((0, 0), (p, p), (0, 0)), mode='edge')
    v = finestre(pad, k, axis=asse)
    campo[y0:y1, x0:x1] = np.median(v, axis=-1)
# solo la fascia bianca fra le 20: quelle nel colore delle squadre si
# ridipingono piene piu' sotto (fasce()), la folla le copriva troppo
liscia(392, 457, 1013, 1957, 1)
liscia(1284, 1348, 1013, 1957, 1)

r, g, b = campo[..., 0], campo[..., 1], campo[..., 2]
lum = 0.3 * r + 0.59 * g + 0.11 * b
verde = (g > r + 10) & (g > b + 4)

def box(m, k):
    """Media mobile k x k di una maschera (dilatazione/erosione morbida)."""
    c = np.pad(m.astype(np.float32), k // 2 + 1).cumsum(0).cumsum(1)
    s = c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]
    return s[:m.shape[0], :m.shape[1]] / (k * k)

def fasce(xo, xf, xi, lato):
    """Le fasce della squadra attorno al suo lato di campo, misurate sulla foto:
    oltre la linea di fondo (xo..xf) e lungo le laterali fino alle 20 (xi),
    con gli angoli esterni smussati a 45 gradi come quelli veri."""
    m = np.zeros((H, W), bool)
    T, B = 414, 1327                      # bordo esterno sopra / sotto
    a, b = min(xo, xi), max(xo, xi)
    m[T:B, min(xo, xf):max(xo, xf)] = True
    m[T:457, a:b] = True
    m[1284:B, a:b] = True
    yy, xx = np.mgrid[0:H, 0:W]
    dx = (xx - xo) if lato == 0 else (xo - xx)
    m &= ~((dx + (yy - T) < 44) | (dx + (B - yy) < 44))
    return m

def zona(colore, blocco, fasce):
    """Maschera della squadra: le fasce attorno e il blocco della end zone."""
    m = fasce.copy()
    # il blocco e' tutto vernice: il rettangolo si misura sui pixel del colore
    x0, x1, y0, y1 = blocco
    ys, xs = np.nonzero(colore[y0:y1, x0:x1])
    bx0, bx1 = x0 + int(np.percentile(xs, 0.5)) - 2, x0 + int(np.percentile(xs, 99.5)) + 3
    by0, by1 = y0 + int(np.percentile(ys, 0.5)) - 2, y0 + int(np.percentile(ys, 99.5)) + 3
    m[by0:by1, bx0:bx1] = True
    print('blocco (ritaglio):', bx0 - CROP[0], by0 - CROP[1], bx1 - CROP[0], by1 - CROP[1])
    return m

blu = (b > r + 25) & (b > g - 5)
bordeaux = (r > g + 30) & (r > b + 10)
#           blocco end zone (x0,x1,y0,y1)      fasce: oltre la linea di fondo, laterali fino alle 20
fsx = fasce(496, 537, 1013, 0)
fdx = fasce(2476, 2433, 1957, 1)
sx = zona(blu, (548, 694, 462, 1280), fsx)
dx = zona(bordeaux, (2275, 2421, 462, 1280), fdx)

# la luce: rispetto al tono medio della vernice, schiarita mai oltre 1.06
rng = np.random.default_rng(7)
grana = 1 + 0.07 * rng.standard_normal((H, W)).astype(np.float32)
grana = 0.55 * grana + 0.45 * box(grana, 3)  # fili, non sale

for m, col, f in ((sx, blu, fsx), (dx, bordeaux, fdx)):
    # vernice piena con la sola grana: senza persone in campo non c'e' piu'
    # ombra da tenere, e la luce misurata conservava l'impronta delle scritte
    s = np.clip(grana * 0.97, 0, 1.08)
    for ch in range(3):
        campo[..., ch][m] = s[m] * 200

x0, y0, x1, y1 = CROP
Image.fromarray(np.clip(campo, 0, 255).astype(np.uint8)[y0:y1, x0:x1]).save(OUT + 'campo.jpg', quality=84, optimize=True, progressive=True)
z = np.zeros((H, W, 3), np.uint8)
z[..., 0][sx] = 255
z[..., 1][dx] = 255
Image.fromarray(z[y0:y1, x0:x1]).convert('P', palette=Image.ADAPTIVE, colors=4).save(OUT + 'campo-zone.png', optimize=True)

stadio = Image.open(sys.argv[2]).convert('RGB').rotate(180)
stadio.save(OUT + 'stadio.jpg', quality=80, optimize=True, progressive=True)
print('ok', campo.shape, stadio.size)

# lo scudo NFL di metà campo: ritagliato sui margini e alto 480 (il sito lo
# disegna alto 104 unità a 2 px per unità). Fatto qui e non nel browser: lì
# scansionare l'originale 1920×2639 era un compito lungo a ogni apertura.
nfl = Image.open('Logos/National_Football_League_logo.svg.png').convert('RGBA')
nfl = nfl.crop(nfl.getbbox())
nfl.resize((round(nfl.width * 480 / nfl.height), 480), Image.LANCZOS).save(OUT + 'nfl.png', optimize=True)
