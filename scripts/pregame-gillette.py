"""
Il quarto stadio della card del Super Bowl (js/ui/sb-stadio-alto.js, tetto
`gillette`): il Gillette Stadium di Foxborough com'e' nell'ortofoto MassGIS della primavera 2025
(dato pubblico dello Stato del Massachusetts, 15 cm), girato col campo in
orizzontale e in scala vera: il campo del Game Center copre esatto quello della foto.
  gillette-fuori.jpg   il contorno, piu' leggero
  gillette-dentro.jpg  lo stadio, al doppio della nitidezza
  gillette-gente.bin   dove sta la gente (Int16 x, Int16 y, Uint8 luce): prima i
                       posti a sedere della foto, poi chi e' ancora fuori
Il giorno di gara intorno (auto, tende, pullman) e' in pregame_vita.py.
Uso: python3 scripts/pregame-gillette.py [cartella per le tessere scaricate]
"""
import io, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as sfuma, binary_opening, uniform_filter

from pregame_vita import MARCHI, Vita, foxborough, posti, togli_marchi

FUORI = Path(__file__).resolve().parent.parent / 'images' / 'pregame'
U = 2.06                       # unita' della scena per pixel della foto a zoom 20 (0,11 m)
GRADI, LAT, LON = 72.2, 42.0909, -71.2643
dep = Path(sys.argv[1]) if len(sys.argv) > 1 else None

def foto(z, r):
    n = 2 ** z; X = (LON + 180) / 360 * n; Y = (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * n
    base = 'https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer/tile'
    im = Image.new('RGB', (256 * (2 * r + 1),) * 2)
    def una(q):
        i, j = q; f = dep and dep / f'{z}_{int(Y) + j}_{int(X) + i}'
        if f and f.exists(): b = f.read_bytes()
        else:
            b = urllib.request.urlopen(f'{base}/{z}/{int(Y) + j}/{int(X) + i}', timeout=30).read()
            if f: f.write_bytes(b)
        im.paste(Image.open(io.BytesIO(b)).convert('RGB'), ((i + r) * 256, (j + r) * 256))
    with ThreadPoolExecutor(8) as p: list(p.map(una, [(i, j) for i in range(-r, r + 1) for j in range(-r, r + 1)]))
    # il centro del campo: a zoom 20, tessera intera di 7 passi, stava a (1947.14, 1949.90) dopo la rotazione attorno a (1940, 1940)
    n20 = 2 ** 20; ox, oy = (int(X * n20 / n) - 7) * 256, (int(Y * n20 / n) - 7) * 256; k = n / n20
    a = math.radians(GRADI); dx, dy = 7.14, 9.90; gx, gy = 1940 + dx * math.cos(a) - dy * math.sin(a), 1940 + dx * math.sin(a) + dy * math.cos(a)
    cx, cy = (ox + gx) * k - (int(X) - r) * 256, (oy + gy) * k - (int(Y) - r) * 256
    return im.rotate(GRADI, resample=Image.BICUBIC, center=(cx, cy)), cx, cy, k
def taglio(z, r, X, Y, px):
    im, cx, cy, k = foto(z, r); w, h = X / U * k, Y / U * k
    im = im.crop((round(cx - w), round(cy - h), round(cx + w), round(cy + h))).resize((round(2 * X * px), round(2 * Y * px)), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(1.2, 60, 2)); a = np.asarray(im, np.float32) / 255
    a = a + .10 * (a - .5) * (1 - np.abs(2 * a - 1)); l = a.mean(2, keepdims=True); a = np.clip(l + (a - l) * 1.15, 0, 1)
    return a
def salva(a, nome, q): togli_marchi(Image.fromarray((a * 255).astype(np.uint8)), *MARCHI.get(nome, ([], None))).save(FUORI / nome, quality=q, optimize=True, progressive=True)

largo = taglio(19, 7, 5300, 3050, .3)
ov = lambda x, y: (abs(x / 2520) ** 2.6 + abs(y / 2280) ** 2.6) < 1
v = Vita(largo, .3, 5300, 3050, (-.55, -.35), metro=18.6, vietato=ov, ombra=.42); foxborough(v)
salva(v.dipingi(largo, .3, 5300, 3050), 'gillette-fuori.jpg', 80)
PX = .44; a = taglio(20, 8, 2950, 2650, PX); salva(v.dipingi(a, PX, 2950, 2650), 'gillette-dentro.jpg', 80)

# dove si siede: dentro questa cinta (pixel della foto dal centro), sui sedili scuri o rossi e non su scale e cemento
CINTA = [(-1079, -604), (-903, -769), (-639, -846), (-198, -890), (220, -894), (551, -835), (815, -714), (969, -560), (903, -471), (936, -317), (877, -284), (877, 234), (958, 355), (859, 608), (958, 784), (771, 961), (441, 1060), (-22, 1104), (-507, 1071), (-837, 938), (-1068, 806), (-936, 696), (-980, 344), (-903, 256), (-881, -53), (-577, -64), (-584, -240), (-980, -317), (-958, -449), (-969, -538)]
h, w = a.shape[:2]; m = Image.new('L', (w, h)); d = ImageDraw.Draw(m); q = U * PX; P = lambda pp: [(x * q + w / 2, y * q + h / 2) for x, y in pp]
d.polygon(P(CINTA), fill=255); d.polygon(P([(-580,-330),(-440,-355),(0,-395),(440,-355),(580,-330),(710,-350),(710,250),(590,260),(480,360),(0,395),(-480,350),(-585,250)]), fill=0)
d.polygon(P([(-640,-250),(-600,-340),(-500,-400),(-480,-330)]), fill=0)
# le file sono righe chiare e scure: si guarda la media su un paio di file, non il singolo pixel
lum = a.mean(2); L2 = sfuma(lum, 2.4); b_r = sfuma(a[..., 2] - a[..., 0], 2.4); rosso = -b_r > .15
righe = np.sqrt(np.maximum(sfuma(lum * lum, 2.4) - L2 ** 2, 0))          # i sedili sono a righe, scale e cemento no
sedili = (np.asarray(m) > 0) & (((righe > .085) & (L2 < .72) & (b_r > -.05)) | ((b_r > -.004) & (L2 < .55)) | ((b_r < -.09) & (L2 < .62)) | (sfuma(a[..., 0] - a[..., 1], 2.4) > .045) | (L2 < .2))
sedili = uniform_filter(sedili.astype(np.float32), 5) > .6; sedili = binary_opening(sedili, iterations=4)
rng = np.random.default_rng(2002); luce = np.clip(sfuma(lum, 14) / .46, .34, 1.08); gente = []
# una persona ogni mezzo metro sulla fila, una fila ogni ottanta centimetri
for yy in np.arange(-2300, 2300, 13.2):
    for xx in np.arange(-2700, 2700, 9.6) + rng.normal(0, 1.5, 563)[:len(np.arange(-2700, 2700, 9.6))]:
        y = yy + rng.normal(0, 1.3); i, j = int((xx + 2950) * PX), int((y + 2650) * PX)
        if sedili[j, i] and rng.random() < .95: gente.append((xx, y, luce[j, i]))
print('seduti', len(gente)); fuori = len(v.gente); v.gente, extra = [], [(x, y, min(1.05, max(.4, v.pixel(x, y).mean() / .55))) for x, y in v.gente if v.pixel(x, y) is not None]
posti(FUORI / 'gillette-gente.bin', gente + extra); print('fuori', fuori)
for f in sorted(FUORI.glob('gillette-*')): print(f.name, f.stat().st_size // 1024, 'KB')
