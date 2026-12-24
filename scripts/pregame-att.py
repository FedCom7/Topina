"""
L'AT&T Stadium vero per la card del Super Bowl (js/ui/sb-stadio-alto.js, tetto `cupola`).

Fonte: ortofoto NAIP dell'USDA, 13 luglio 2022, servita dall'USGS (pubblico
dominio negli Stati Uniti). Un pixel di lavoro = 0,3 m (la foto e' a 0,6).
Si raddrizza col campo in orizzontale. La foto pero' e' presa di sbieco: il
tetto, alto 89 m, cade 25 m a destra della sua base. Quindi dalla foto si tiene
solo il terreno, centrato sui quattro piedi degli archi, e il tetto si
ricostruisce visto a piombo, simmetrico, con le misure lette sulla foto (media
delle due meta') e la stessa luce, da destra.
  att-fuori.jpg      Arlington attorno allo stadio, con l'ombra vera
  att-tetto.webp     il tetto fisso, col buco dell'apertura
  att-pannello.webp  uno dei due pannelli mobili

Uso: python3 scripts/pregame-att.py [foto.png [tetto]]   (numpy, scipy e pillow)
"""
import io, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter as sfuma, map_coordinates

from pregame_vita import Vita

FUORI = Path(__file__).resolve().parent.parent / 'images' / 'pregame'
E0, N0 = 678300, 3624535
URL = ('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?'
       f'bbox={E0},{N0},{E0+800},{N0+800}&bboxSR=26914&imageSR=26914&size=2667,2667&format=png&interpolation=RSP_BilinearInterpolation&f=image')
grezza = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(URL, timeout=90).read()
foto = Image.open(io.BytesIO(grezza)).convert('RGB').rotate(-22.17, resample=Image.BICUBIC, center=(1333.5, 1333.5))

# il centro vero: a meta' fra i quattro piedi degli archi (che stanno a terra, li' la foto non mente)
_a = np.radians(.42); _v = np.array([1289 - 1333.5, 1291 - 1333.5])
CENTRO = (1333.5 + _v[0] * np.cos(_a) - _v[1] * np.sin(_a), 1333.5 + _v[0] * np.sin(_a) + _v[1] * np.cos(_a))

def grada(im, scuro=1.32):
    """La foto e' lavata dalla foschia: si abbassano le luci e si apre il contrasto."""
    a = np.asarray(im).astype(np.float32) / 255
    a = np.clip((a - .05) / .97, 0, 1) ** scuro
    l = a.mean(2, keepdims=True)
    a = l + (a - l) * 1.18
    a = a * (1 - .16 * l ** 4)
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))

def nitida(im, k, forza=130):
    im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(2.6 * k, forza, 2))
    r = np.random.default_rng(3).normal(0, 3.2, (im.height, im.width, 1))
    return Image.fromarray(np.clip(np.asarray(im) + r, 0, 255).astype(np.uint8))

# il fuori: 660 x 390 m attorno al campo. Le gambe degli archi salgono di sbieco: si raddrizzano
mx, my = 1100, 650
yy, xx = np.mgrid[0:2 * my, 0:2 * mx].astype(np.float32); X, Y = xx - mx, yy - my
spinta = 15 * np.clip((639 - np.abs(X)) / 110, 0, 1) * np.clip((250 - np.abs(Y)) / 60, 0, 1)
f = np.asarray(foto).astype(np.float32)
fuori = np.stack([map_coordinates(f[..., c], [yy + CENTRO[1] - my + spinta, xx + CENTRO[0] - mx], order=1, mode='nearest') for c in range(3)], -1)
base = np.asarray(nitida(grada(Image.fromarray(fuori.astype(np.uint8))), 2, 120), np.float32) / 255
if sys.argv[2:] != ['tetto']:
    # il giorno di gara: i parcheggi di Arlington, che nella foto (un mercoledi' di luglio) sono mezzi vuoti
    edif = lambda x, y: abs(x) < 3050 and abs(y) < 2620 * np.sqrt(max(0, 1 - (x / 3900) ** 2)) and not (abs(y) < 950 and abs(x) > 2900)
    v = Vita(base, 1 / 3, 6600, 3900, (-.8, -.34), vietato=edif, chiaro=.9, ombra=.5)
    v.parcheggio([(-6700, -3950), (-3650, -3950), (-3500, -3000), (-4250, -2150), (-4700, -1750), (-6700, -2150)], -14, feste=.14)
    v.parcheggio([(-3600, -3950), (-1750, -3950), (-1680, -3080), (-3250, -2740)], -22, feste=.12)
    v.parcheggio([(-1500, -3950), (1750, -3950), (1700, -3330), (300, -3180), (-1500, -3150)], 0, feste=.12)
    v.parcheggio([(2000, -3420), (3700, -2850), (3560, -2250), (2850, -2150), (1950, -2850)], 27, feste=.12)
    v.parcheggio([(3950, -1980), (5100, -2500), (6300, -2620), (6500, -2150), (4250, -1480)], -14, feste=.12)
    v.parcheggio([(1450, 3000), (3950, 1500), (5000, 1750), (4550, 3950), (2050, 3950)], -31, feste=.12)
    v.parcheggio([(-4350, 2050), (-2350, 2480), (-1750, 2950), (-1950, 3420), (-4400, 3320), (-5050, 2700)], 20, feste=.16)
    v.parcheggio([(-1350, 2960), (900, 2980), (900, 3420), (-1350, 3380)], 0, feste=.2)
    for c_ in (-170, -115, -60, 60, 115, 170): v.fila([(5480, 3900), (5950, 1900), (6250, 700), (6620, -300)], passo=125, scarto=c_)
    # la fiera sulle due piazze e la gente alle porte da 36 metri
    for s_ in (-1, 1):
        v.fiume([(s_ * 5900, 380), (s_ * 4300, 330), (s_ * 2950, 250)], 260, 1100); v.fiume([(s_ * 5900, -380), (s_ * 4300, -330), (s_ * 2950, -250)], 260, 1100); v.folla([(s_ * 2950, -700), (s_ * 3900, -700), (s_ * 3900, 700), (s_ * 2950, 700)], 1100)
        for y in (-660, -560, 560, 660):
            for x in range(3150, 5900, 135): v.r.random() < .5 and v.tenda(s_ * x, y + v.r.normal(0, 12), 0, folla=8)
    v.folla([(-5950, -260), (-4650, -260), (-4650, 260), (-5950, 260)], 700, erba=True)
    for t in np.linspace(0, 6.2832, 1700):
        a_ = t + v.r.normal(0, .02); f_ = v.r.uniform(1.04, 1.13); x, y = 3250 * f_ * np.cos(a_), 2560 * f_ * np.sin(a_)
        if abs(y) > 1000: [v.persona(x + v.r.normal(0, 26), y + v.r.normal(0, 26)) for _ in range(v.r.integers(1, 4))]
    for p in ([(-3400, -3000), (-3150, -2050)], [(0, -3200), (0, -2700)], [(2900, -2300), (2500, -2000)], [(-3300, 2450), (-2700, 1950)], [(-200, 3000), (-200, 2650)], [(3000, 2150), (2500, 1950)], [(4300, 1450), (3500, 700)], [(4200, -1450), (3500, -700)], [(-4700, -1750), (-3600, -700)], [(-4300, 2050), (-3600, 700)]): v.fiume(p, 230, 260)
    fatto = v.dipingi(base, 1 / 3, 6600, 3900); v.scrivi(FUORI / 'att-gente.bin')
    Image.fromarray((fatto * 255).astype(np.uint8)).resize((3000, round(3000 * my / mx)), Image.LANCZOS).save(FUORI / 'att-fuori.jpg', quality=82, optimize=True, progressive=True)

# ── il tetto, in pixel della foto (0,3 m) dal centro ──
K = 2.4; W, H_ = 600, 460; rng = np.random.default_rng(12)
C = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def griglia(x0, y0, x1, y1):
    w, h = round((x1 - x0) * K), round((y1 - y0) * K)
    return np.meshgrid((np.arange(w, dtype=np.float32) + .5) / K + x0, (np.arange(h, dtype=np.float32) + .5) / K + y0)
SOLE, TAN = (-.93, -.37), 1.05           # dove cadono le ombre: a sinistra e un filo in su, come a terra
def illumina(col, H, alto=60):
    gy, gx = np.gradient(sfuma(H, .7) * K); el = np.arctan(TAN); n = np.sqrt(1 + gx ** 2 + gy ** 2)
    dir = np.clip((gx * SOLE[0] * np.cos(el) + gy * SOLE[1] * np.cos(el) + np.sin(el)) / n, 0, None) / np.sin(el)
    top = np.full_like(H, -1e4); h, w = H.shape
    for i in range(1, int(alto / TAN * K)):
        dx, dy = round(-SOLE[0] * i), round(-SOLE[1] * i)
        top[:h - dy, :w - dx] = np.maximum(top[:h - dy, :w - dx], H[dy:, dx:] - i / K * TAN)
    omb = sfuma(np.clip((top - H) / 1.6, 0, 1), .8); occ = np.clip((sfuma(H, 6 * K) - H) / 26, 0, .45)
    dir = 1 + (dir - 1) * .85
    return col * ((dir * (1 - omb))[..., None] * np.array([.70, .67, .61]) + (1 - occ)[..., None] * np.array([.245, .275, .33]))
def immagine(a, alfa=None):
    a = a + rng.normal(0, .008, a.shape[:2] + (1,)); im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    if alfa is not None: im.putalpha(Image.fromarray((np.clip(alfa, 0, 1) * 255).astype(np.uint8)))
    return im
def nuvole(sh, s): a = sfuma(rng.normal(size=sh).astype(np.float32), s * K); return a / a.std()

x, y = griglia(-W, -H_, W, H_); ax, ay = np.abs(x), np.abs(y)
# la gronda: mezza curva letta sulla foto, uguale per i quattro quarti
CX = [0, 67, 133, 200, 267, 333, 400, 467, 497, 640]; CY = [383, 380, 370, 354, 329, 294, 250, 204, 182, 70]
t = np.arange(0, 641); cur = np.interp(t, CX, CY); cur = np.concatenate([cur[:0:-1], cur]); cur = sfuma(cur, 14)[640:]
ye = np.interp(ax, t, cur); pend = np.interp(ax, t, np.gradient(cur)); vic = (ye - ay) / np.sqrt(1 + pend ** 2)     # distanza dalla gronda
S, PX = 172, 474                                       # la fascia centrale finisce rientrata: meta' larghezza e lunghezza
fascia = (ay < S) & (ax < PX); spicchio = (ay >= S) & (vic > 0)
muro = (ay >= S - 1) & (vic <= 0) & (vic > -27) & (ax < 536)
arco = 150 + 140 * (1 - (ax / 640) ** 2); q = np.clip((ay - 148) / np.maximum(ye - 148, 1), 0, 1)
H = np.where(muro, 128 + vic * 1.1, np.where(fascia | spicchio, 135 + (arco - 135) * (1 - q ** 1.9), 0)).astype(np.float32)
# la membrana e' quella VERA: ogni punto si va a prendere dove la foto lo mostra. Piu' e'
# alto, piu' e' spostato (la testa del tetto di 25 m), e l'altezza la da' la forma qui sopra
Hs = sfuma(H, 3 * K); dx_, dy_ = .55 * (Hs - 125), .155 * (Hs - 60)
vera = np.stack([map_coordinates(f[..., c], [CENTRO[1] + y + dy_, CENTRO[0] + x + dx_], order=3, mode='nearest') for c in range(3)], -1).clip(0, 255) / 255
col = np.broadcast_to(C('#e3e5e5'), x.shape + (3,)).copy()
def passo(v, p): return np.abs((v / p + .5) % 1 - .5) * p
tel = rng.normal(0, 1, (90, 60))
col *= (1 - .010 * (passo(x, 22) < .45) - .008 * (passo(y + 7, 34) < .4))[..., None]
# le linee parallele alla gronda e i parapetti bianchi
def riga(d, l): return np.clip((l - np.abs(d)) * K + .5, 0, 1)
for d, l, k in ((11, .7, .16), (15, .6, .10), (46, .5, .09)): col *= (1 - k * riga(vic - d, l) * spicchio)[..., None]
par = (spicchio & (vic < 8)) | (fascia & (ax > PX - 9)) | ((ay > S - 5) & (ay < S + 4) & (ax > PX - 9) & (vic > 0)); H += par * 5; col[par] = C('#f3f4f3')
H -= (fascia & (ax < PX - 9) & (ax > PX - 27)) * 5
# i binari sugli archi: un solco con le traversine
bin_ = (np.abs(ay - 152) < 4.5) & (ax < PX - 30); H -= bin_ * 1.6; col[bin_] = C('#d3d8dc'); col[bin_ & (np.abs(ay - 152) < .9)] = C('#f0f2f2')
tr = (ay < 146) & (ay > 138) & (ax < PX - 40) & (ax > 214) & (passo(x, 9) < 1.1) & (x < 0); H += tr * .7
# la vetrata inclinata sotto la gronda, coi montanti, e il suo bordo
# dall'alto e' quasi tutta bianca: la gronda larga, una fessura chiara di vetro, il bordo esterno
giro = np.arctan2(y, x * .72) * 430; col[muro] = C('#eceeee'); ves = muro & (vic < -9) & (vic > -17)
col[ves] = (C('#bccad6') * (1 + .04 * tel[(giro // 9).astype(int) % 90, 3])[..., None])[ves]; col = np.where((ves & (passo(giro, 9) < .6))[..., None], C('#e4e9ec'), col)
H = np.where(muro, np.where(vic > -9, 134 + vic * .15, np.where(ves, 126, 131)), H); pm = muro & (passo(giro, 46) < .5) & ~ves; col[pm] *= .95
sag = (fascia | spicchio | muro).astype(np.float32) * (1 - ((ax < 207) & (ay < 141)))
a = illumina(col, H)
# la luce e lo sporco della foto sopra le forme nitide: la foto da' la materia, il disegno i bordi.
# Colore solo in grande (a pixel singolo e' rumore), chiaro e scuro anche in piccolo
g_ = np.asarray(grada(Image.fromarray((vera * 255).astype(np.uint8)), 1.5), np.float32) / 255
def togli(m):
    """Riempie la zona m con quello che ha attorno, piu' grana."""
    m = sfuma(m.astype(np.float32), 2.5) > .04; b = (~m).astype(np.float32); w_ = sfuma(b, 24 * K) + 1e-4
    p_ = np.stack([sfuma(g_[..., c] * b, 24 * K) / w_ for c in range(3)], -1); k_ = sfuma(m.astype(np.float32), 2.5)[..., None]
    return g_ * (1 - k_) + p_ * k_
# scritte e globi della foto sono sfocati: si tolgono e si rifanno nitidi; via anche l'ombra dei pannelli chiusi, che se la portano dietro loro
q2 = 3; u = K * q2; sc = lambda f_: (lambda im: (f_(ImageDraw.Draw(im), im), np.asarray(im.resize((x.shape[1], x.shape[0]), Image.BOX), np.float32) / 255)[1])(Image.new('L', (x.shape[1] * q2, x.shape[0] * q2)))
r_ = np.hypot(ax - 341, y); gl = r_ < 50
g_ = togli(((np.abs(ay - 250) < 30) & (ax < 222)) | (np.hypot(x + 341, y - 2) < 62) | (np.hypot(x - 341, y - 2) < 60) | ((x > -312) & (x < -200) & (ay < 150)))
l_ = g_.mean(2, keepdims=True); tono = np.stack([sfuma(g_[..., c], 7 * K) for c in range(3)], -1); tl = tono.mean(2, keepdims=True)
fine = l_ - sfuma(l_[..., 0], 5)[..., None]
# la membrana vera e' bianca e pulita, al sole quasi abbaglia: si tiene l'andamento della luce, non la grana della foto
lt = np.clip((tl - .60) * .75 + .765, .52, .865) * (1 + .045 * (x / 500))[..., None] + .75 * fine; g_ = (tono / tl * .6 + .4 * np.array([.995, 1.0, .995])) * lt
font = next(p for p in ('/System/Library/Fonts/HelveticaNeue.ttc', '/System/Library/Fonts/Helvetica.ttc') if Path(p).exists()); ft = ImageFont.truetype(font, int(54 * u), index=1)
def scritte(d, im):
    lar = d.textlength('AT&T STADIUM', font=ft); t = Image.new('L', (int(lar) + 20, int(70 * u))); ImageDraw.Draw(t).text((10, 0), 'AT&T STADIUM', font=ft, fill=255)
    t = t.crop(t.getbbox()).resize((int(400 * u), int(38 * u)), Image.LANCZOS); im.paste(t, (int((W - 200) * u), int((H_ + 250 - 19) * u))); im.paste(t.rotate(180), (int((W - 200) * u), int((H_ - 250 - 19) * u)))
lett = sc(scritte)
# il globo: una sfera a fasce con l'asse inclinato, quindi mezzelune; le due sono girate una verso l'altra
gx_ = (ax - 341) * np.sign(x) * np.where(x < 0, 1, -1) / 48; gy_ = y / 48; gz = np.sqrt(np.clip(1 - gx_ ** 2 - gy_ ** 2, 0, 1)); la = np.arcsin(np.clip(gx_ * .94 + gz * .34, -1, 1)) / np.pi + .5
st = sfuma(((gx_ ** 2 + gy_ ** 2 < 1) & ((la * 8.2) % 1 < .30 + .34 * np.clip(1 - la, 0, 1))).astype(np.float32), .7)
# lettere e fasce sono pezzi bianchi rialzati: si leggono dall'ombra che buttano e dal bordo in luce, non dal colore
segno = np.clip(lett + st, 0, 1); cade = np.maximum.reduce([np.roll(np.roll(segno, -k, 1), -round(k * .4), 0) * (1 - k / 16) for k in range(1, 12)])
luce_ = np.clip(segno - np.roll(segno, -2, 1), 0, 1); buio = sfuma(np.clip(cade - segno, 0, 1), .6)
g_ = g_ * (1 - buio[..., None] * np.array([.40, .34, .24])) * (1 + .035 * segno - .10 * np.clip(segno - np.roll(segno, 2, 1), 0, 1) + .05 * luce_)[..., None]
det = a / np.maximum(np.stack([sfuma(a[..., c], 9 * K) for c in range(3)], -1), .08)
piano = np.clip(sfuma(((fascia | spicchio) & (vic > 10)).astype(np.float32), 3), 0, 1)[..., None]
tratti = sfuma(rng.normal(size=x.shape).astype(np.float32), (9 * K, .7)); tratti /= tratti.std()        # i teli, stesi dal colmo alla gronda
grana = 1 + .007 * nuvole(x.shape, 1.1) + .010 * nuvole(x.shape, 14) + .007 * tratti
a = np.where(muro[..., None], a * .42 + col * .47, g_ * np.clip(det, .72, 1.12) * piano + (a * .62 + col * .30) * (1 - piano)) * grana[..., None]
immagine(a, sfuma(sag, .55)).save(FUORI / 'att-tetto.webp', quality=88, method=6)

# il pannello: membrana bianca tesa fra le nervature
x, y = griglia(0, 0, 226, 300); pas = 226 / 14; onda = np.sin(np.pi * ((x / pas) % 1))
orlo_ = np.minimum(np.minimum(x, 226 - x), np.minimum(y, 300 - y))
H = .26 * onda ** .8 + 5 * np.sqrt(np.clip(orlo_ / 7, 0, 1)) + 1.5 * np.sin(np.pi * y / 300)
# fibra di vetro col teflon: la parte piu' bianca di tutto il tetto, coi teli tesi appena accennati
col = C('#fbfcfb') * (1 + .008 * nuvole(x.shape, 16) - .016 * (passo(x, pas) < .7) + .006 * np.sin(2 * np.pi * x / pas))[..., None]
a = illumina(col, H.astype(np.float32)); immagine(np.minimum(a * .60 + col * .39, .985)).save(FUORI / 'att-pannello.webp', quality=90, method=6)
