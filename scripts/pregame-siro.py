"""
Il terzo stadio della card del Super Bowl (js/ui/sb-stadio-alto.js, tetto `siro`):
aperto, sul modello del nuovo San Siro (Generali Stadium, Foster + Partners e
MANICA, presentato il 29 ottobre 2026), messo a Foxborough al posto dello stadio
dei Patriots. Ovale rialzato su un podio in mezzo agli alberi, tetto a doppia
curvatura coperto di pannelli solari, collare chiaro sull'apertura e il bordo a
pieghe dei pilastri a X. I render pubblici non lo mostrano mai a piombo: anelli
di pannelli e pieghe sono letti da quelli, le misure sono adattate ai tre anelli.

Il contorno e' l'ortofoto MassGIS della primavera 2025 (dato pubblico dello Stato del
Massachusetts), 0,22 m a pixel. Sole e ombre dello stadio seguono la foto.
Uso: python3 scripts/pregame-siro.py [cartella per le tessere scaricate]
"""
import io, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as sfuma

from pregame_vita import Vita, foxborough

FUORI = Path(__file__).resolve().parent.parent / 'images' / 'pregame'
rng = np.random.default_rng(1926)
C = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
liscio = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
SOLE, TAN = (-.95, .31), .95
PM = 20                                          # unita' della scena per metro, come l'AT&T

def foto():
    z, lat, lon, r = 19, 42.0909, -71.2643, 7; n = 2 ** z
    X = (lon + 180) / 360 * n; Y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    base = 'https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer/tile'
    im = Image.new('RGB', (256 * (2 * r + 1),) * 2); dep = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    def una(q):
        i, j = q; f = dep and dep / f'{z}_{int(Y) + j}_{int(X) + i}'
        if f and f.exists(): b = f.read_bytes()
        else:
            b = urllib.request.urlopen(f'{base}/{z}/{int(Y) + j}/{int(X) + i}', timeout=30).read()
            if f: f.write_bytes(b)
        im.paste(Image.open(io.BytesIO(b)).convert('RGB'), ((i + r) * 256, (j + r) * 256))
    with ThreadPoolExecutor(8) as p: list(p.map(una, [(i, j) for i in range(-r, r + 1) for j in range(-r, r + 1)]))
    return im, 156543.034 * math.cos(math.radians(lat)) / n, (1482 + 512, 1354 + 512)      # il centro del campo vero

def griglia(X, Y, k): return np.meshgrid((np.arange(round(2 * X * k), dtype=np.float32) + .5) / k - X, (np.arange(round(2 * Y * k), dtype=np.float32) + .5) / k - Y)
def rumore(sh, s): a = sfuma(rng.normal(size=sh).astype(np.float32), s); return a / a.std()
def illumina(col, H, k, alto, forza=.85, stretto=30):
    gy, gx = np.gradient(sfuma(H, .6) * k); el = np.arctan(TAN); n = np.sqrt(1 + gx ** 2 + gy ** 2)
    d = np.clip((gx * SOLE[0] * np.cos(el) + gy * SOLE[1] * np.cos(el) + np.sin(el)) / n, 0, None) / np.sin(el)
    top = np.full_like(H, -1e4); h, w = H.shape
    for i in range(1, int(alto / TAN * k)):
        dx, dy = round(-SOLE[0] * i), round(SOLE[1] * i)
        top[dy:, :w - dx] = np.maximum(top[dy:, :w - dx], H[:h - dy, dx:] - i / k * TAN)
    omb = sfuma(np.clip((top - H) / 9, 0, 1), .8); occ = np.clip((sfuma(H, stretto * k) - H) / 260, 0, .55)
    return col * (((1 + (d - 1) * forza) * (1 - omb))[..., None] * np.array([.72, .69, .63]) + (1 - occ)[..., None] * np.array([.235, .27, .33])), omb
def immagine(a, alfa=None):
    a = a + rng.normal(0, .008, a.shape[:2] + (1,)); im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    if alfa is not None: im.putalpha(Image.fromarray((np.clip(alfa, 0, 1) * 255).astype(np.uint8)))
    return im
A, B, N = 2850, 2380, 2.25                       # l'ovale del tetto
a_, b_, n_ = 1800, 1400, 2.55                    # l'apertura: si vedono tutti e tre gli anelli
ell = lambda x, y, a, b, n: (np.abs(x / a) ** n + np.abs(y / b) ** n) ** (1 / n)
def giro(x, y, a=2300, b=1880):
    """Posto lungo l'ovale, 0..1, a passo costante."""
    t = np.linspace(-np.pi, np.pi, 4001); px, py = a * np.cos(t), b * np.sin(t); s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(px), np.diff(py)))]); s /= s[-1]
    return np.interp(np.arctan2(y / b, x / a), t, s)
def passo(v, p): return np.abs((v / p + .5) % 1 - .5) * p

def fuori():
    K, X, Y = .3, 5700, 3300; x, y = griglia(X, Y, K); im, m, (cx, cy) = foto()
    k = K * PM * m; r = im.rotate(71.4, resample=Image.BICUBIC, center=(cx, cy)); w, h = X * K / k, Y * K / k
    r = r.crop((round(cx - w), round(cy - h), round(cx + w), round(cy + h))).resize((x.shape[1], x.shape[0]), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 70, 2))
    f = np.asarray(r, np.float32) / 255; l = f.mean(2, keepdims=True); f = np.clip(l + (f - l) * 1.12, 0, 1) ** 1.12
    d = (ell(x, y, 3420, 2900, 2.3) - 1) * 3000 + 34 * rumore(x.shape, 60) * 0; bosco = d + 90 * rumore(x.shape, 45)
    n1, n2 = rumore(x.shape, 1.1), rumore(x.shape, 22)
    prato = C('#7a8050') * (1 + .07 * n1 + .09 * n2)[..., None]; pietra = C('#c4beb2') * (1 + .025 * n1 + .025 * n2)[..., None]
    H = np.zeros_like(x); m_ = liscio(330, 300, bosco); col = f * (1 - m_[..., None]) + prato * m_[..., None]
    # il podio: muretto, scalinate, lastre
    pod = d < 0; s = giro(x, y); H = np.where(pod, 110 + np.clip(-d, 0, 60) * .15, H); g = s * 17500
    col[pod] = (pietra * (1 - .10 * (passo(g, 92) < 3.4) - .10 * (passo(d, 92) < 3.4))[..., None])[pod]
    col = np.where((pod & (d > -26))[..., None], C('#ded9ce'), col); H += (pod & (d > -14)) * 16
    sca = (np.abs(((s * 12 + .5) % 1) - .5) < .085) & (d > -30) & (d < 150); H = np.where(sca, np.clip(112 - (d + 30) * .62, 0, 112), H); col[sca] = (C('#cfc9bd') * (1 - .22 * (passo(d, 15) < 4))[..., None])[sca]
    via = (np.abs(((s * 12 + .5) % 1) - .5) < .05) & (d >= 150) & (bosco < 330); anello = (d > 150) & (d < 215); col[via | anello] = (C('#bdb5a5') * (1 + .03 * n1)[..., None])[via | anello]
    # alberi: chiome tonde a grumi, d'inizio primavera come nella foto e qualche sempreverde
    pal = [C(c) for c in ('#4c5a34', '#5b6638', '#3d4f30', '#6d6a42', '#47573a')]; messi = []
    for _ in range(26000):
        px, py = rng.uniform(-X + 90, X - 90), rng.uniform(-Y + 90, Y - 90); j, i = int((py + Y) * K), int((px + X) * K); q = d[j, i]
        if not ((232 < q and bosco[j, i] < 330) or -330 < q < -150) or sca[j, i] or via[j, i] or np.abs(((s[j, i] * 12 + .5) % 1) - .5) < (.062 if q > 0 else .24): continue
        if q < 0 and passo(d[j, i] + 240, 1000) > 14: continue
        R = rng.uniform(44, 74) if q > 0 else 52
        if any((px - e[0]) ** 2 + (py - e[1]) ** 2 < ((e[2] + R) * (.62 if q > 0 else 1.1)) ** 2 for e in messi): continue
        messi.append((px, py, R)); z = (slice(max(0, int((py - R + Y) * K)), int((py + R + Y) * K) + 2), slice(max(0, int((px - R + X) * K)), int((px + R + X) * K) + 2))
        qq = np.hypot(x[z] - px, y[z] - py) / R * (1 + .16 * n1[z]); mm = qq < 1; alto = (110 if q < 0 else 0) + R * 2.2 * np.sqrt(np.clip(1 - qq ** 2, .02, 1)) + 14 * n1[z]
        su = mm & (alto > H[z]); H[z] = np.where(su, alto, H[z]); col[z] = np.where(su[..., None], pal[rng.integers(5)] * (1 + .2 * n1[z])[..., None], col[z])
    dentro = ell(x, y, A * .97, B * .97, N) < 1; H2 = np.where(dentro, 900, H); toc = (m_ > .02) | (H > 1)
    lu, omb = illumina(col, H2, K, 900); fot = f * (1 - .60 * omb)[..., None] * np.where(omb > .05, 1, 1)[..., None]
    mm = np.clip(sfuma(toc.astype(np.float32), .6), 0, 1)[..., None]; out = fot * (1 - mm) + lu * mm; out[ell(x, y, A * .93, B * .93, N) < 1] = C('#101216')
    # il giorno di gara: fuori come al Gillette, e sul podio la gente che entra dalle scalinate
    bordo = lambda px, py: abs(px / 3860) ** 2.3 + abs(py / 3330) ** 2.3 < 1
    v = Vita(np.clip(out, 0, 1).astype(np.float32), K, X, Y, SOLE, vietato=bordo); foxborough(v, 1.076)
    v.vietato = lambda px, py: abs(px / (A * 1.01)) ** N + abs(py / (B * 1.01)) ** N < 1 or H[int((py + Y) * K), int((px + X) * K)] > 150
    for i in range(12):
        t = np.interp((i + .0) / 12, *(lambda T: (giro(2300 * np.cos(T), 1880 * np.sin(T)), T))(np.linspace(-np.pi + 1e-4, np.pi - 1e-4, 2000))); c, z = np.cos(t), np.sin(t); p = lambda f: (3420 * f * np.sign(c) * abs(c) ** (2 / 2.3), 2900 * f * np.sign(z) * abs(z) ** (2 / 2.3))
        v.fiume([p(1.13), p(1.0), p(.9)], 210, 330)
    for _ in range(4200):
        t = v.r.uniform(0, 6.2832); q = v.r.uniform(.84, .99); c, z = np.cos(t), np.sin(t); px, py = 3420 * q * np.sign(c) * abs(c) ** (2 / 2.3), 2900 * q * np.sign(z) * abs(z) ** (2 / 2.3)
        for _ in range(v.r.integers(1, 5)): v.persona(px + v.r.normal(0, 24), py + v.r.normal(0, 24))
    for i in range(34): 
        t = i / 34 * 6.2832 + .09; c, z = np.cos(t), np.sin(t); v.tenda(3130 * np.sign(c) * abs(c) ** (2 / 2.3), 2650 * np.sign(z) * abs(z) ** (2 / 2.3), np.degrees(t), folla=9)
    out = v.dipingi(np.clip(out, 0, 1).astype(np.float32), K, X, Y); v.scrivi(FUORI / 'siro-gente.bin')
    immagine(out).save(FUORI / 'siro-fuori.jpg', quality=85, optimize=True, progressive=True)

def tetto():
    K, X, Y = .4, 2960, 2480; x, y = griglia(X, Y, K); s = giro(x, y); per = 13200
    ro, ri = ell(x, y, A, B, N), ell(x, y, a_, b_, n_); larg = 1020; v = (1 - ro) * .5 * (A + B) ; w = (ri - 1) * .5 * (a_ + b_); q = np.clip(v / np.maximum(v + w, 1), -.2, 1.2)
    # il bordo a pieghe: le teste dei pilastri a X, un prisma ogni 1/76 del giro
    u = (s * 76) % 1; tri = np.abs(u - .5) * 2; orlo = -44 * (1 - tri)
    sella = 900 + 120 * np.cos(2 * np.arctan2(y / B, x / A)); H = sella + 130 * np.sin(np.pi * np.clip(q, 0, 1) * .62) - 150 * np.clip(q, 0, 1) ** 2
    n1, n2 = rumore(x.shape, .9), rumore(x.shape, 60)
    col = C('#dcdedd') * (1 + .010 * n1 + .012 * n2)[..., None]
    pieghe = v < 40; H = np.where(pieghe, H - (40 - v) * (1.1 + 1.5 * tri), H); col[pieghe] = C('#d3d0c8')
    # i pannelli: cerchi concentrici, campate radiali, passerelle in mezzo
    fasce = [(.075, .205), (.225, .355), (.375, .505), (.525, .655), (.675, .785)]; bay = s * 152; ib = bay.astype(int) % 152; ton = rng.normal(0, 1, (152, 5, 4)); pan = np.zeros(x.shape, bool)
    for j, (a, b) in enumerate(fasce):
        f = (q > a) & (q < b); t = (q - a) / (b - a); nr = 4; r = np.clip((t * nr).astype(int), 0, nr - 1); tel = (passo(t * nr, 1) * (b - a) * larg / nr < 2.6) | (passo(bay * 3, 1) * per / 456 < 1.9)
        c = C('#74899a') * (1 + .07 * ton[ib, j, r] + .02 * n1 + .10 * n2 * .5)[..., None]; c = np.where(tel[..., None], C('#aab6bf'), c); ok = f & (passo(bay, 1) * per / 152 > 7); pan |= ok; col = np.where(ok[..., None], c, col); H += ok * 9
    # ogni quattro campate una trave radiale, e il collare chiaro con la fila di luci
    trave = (passo(bay, 4) * per / 152 < 11) & (q > .06) & (q < .80); H += trave * 26; col[trave] = C('#eceeed')
    colla = q > .80; H = np.where(colla, H + 14 * np.sin(np.pi * np.clip((q - .80) / .2, 0, 1)), H); col[colla] = C('#eceeec'); col = np.where((colla & (passo(bay, 2) * per / 152 < 1.8))[..., None], C('#c3c8ca'), col)
    for z, l, c in ((.80, 5, '#9aa3a9'), (.055, 5, '#a9afb2'), (.03, 3, '#f7f7f5')): col = np.where((np.abs(q - z) * larg < l)[..., None], C(c), col)
    bordo_i = (w < 26) & (w > 0); H += bordo_i * 14; col[bordo_i] = C('#f8f8f6')
    luci = (np.abs(w - 62) < 9) & (passo(bay * 2, 1) * per / 304 < 13); col[luci] = C('#fffbe6') * 1.25
    a, _ = illumina(col, H.astype(np.float32), K, 90, .8, 14)
    # il vetro dei pannelli riflette il cielo dalla parte del sole
    ref = np.clip(.5 - (x * SOLE[0] + y * SOLE[1]) / 5200, 0, 1) ** 2 * .17; a += (ref * pan)[..., None] * C('#cfe2ee')
    al = np.clip((v - orlo - 44) * K * .9 + .5, 0, 1) * np.clip(w * K + .5, 0, 1)
    immagine(a, al).save(FUORI / 'siro-tetto.webp', quality=87, method=5)

from concurrent.futures import ProcessPoolExecutor
if __name__ == '__main__':
    with ProcessPoolExecutor(2) as p: [f.result() for f in (p.submit(fuori), p.submit(tetto))]
    for f in FUORI.glob('siro-*'): print(f.name, f.stat().st_size // 1024, 'KB')
