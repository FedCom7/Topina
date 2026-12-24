"""
La giornata di partita fuori dallo stadio, comune a pregame-att, -siro e
-gillette: parcheggi pieni, tende e grigliate, pullman, file di gente ai cancelli.
Modello: la foto vera del Rose Bowl, che e' stata scattata il giorno di una gara.

Le cose si dispongono in unita' della scena (dal centro del campo) una volta
sola, poi `dipingi` le stampa su una o piu' foto. La gente non si stampa: esce
in un file .bin (Int16 x, Int16 y, Uint8 luce) e la veste il modulo JS, cosi'
una parte porta i colori delle due finaliste.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as sfuma

AUTO = [('#e9eaea', 28), ('#1c1e21', 19), ('#8d9297', 16), ('#b9bdc0', 13), ('#4b5057', 9), ('#27405f', 6), ('#8e2225', 6), ('#5d6b58', 2), ('#9a8a72', 1)]
TENDE = [('#f2f2ef', 62), ('#2b4270', 12), ('#a83a38', 11), ('#4a4f55', 3), ('#5a83b4', 6), ('#d3a850', 3), ('#4f7857', 3)]
tinta = lambda h, k=1.: tuple(int(max(0, min(255, int(h[i:i + 2], 16) * k))) for i in (1, 3, 5))

def dentro(px, py, poly):
    s = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > py) != (y1 > py) and px < (x1 - x0) * (py - y0) / (y1 - y0) + x0: s = not s
    return s

class Vita:
    def __init__(s, foto, k, X, Y, sole, metro=20., seme=7, vietato=None, chiaro=.84, ombra=.56):
        """foto: 0..1 a k pixel per unita', larga 2X x 2Y. `vietato(x, y)`: dove non si mette niente."""
        s.f, s.k, s.X, s.Y, s.sole, s.m, s.r = foto, k, X, Y, np.array(sole, float), metro / 20., np.random.default_rng(seme)
        s.medio = np.stack([sfuma(foto[..., c], 2) for c in range(3)], -1); s.vietato, s.chiaro = vietato or (lambda x, y: False), chiaro
        s.cose, s.gente, s.asfalti, s.ombra = [], [], [], ombra
    def pixel(s, x, y):
        i, j = int((x + s.X) * s.k), int((y + s.Y) * s.k)
        return s.medio[j, i] if 0 <= i < s.f.shape[1] and 0 <= j < s.f.shape[0] else None
    def libero(s, x, y, erba=False):
        p = s.pixel(x, y)
        if p is None or s.vietato(x, y): return False
        return p.mean() < s.chiaro and (erba or not p[1] > p[0] * 1.03)
    def scegli(s, el): p = np.array([w for _, w in el], float); return el[s.r.choice(len(el), p=p / p.sum())][0]
    def persona(s, x, y, erba=False):
        if s.libero(x, y, erba): s.gente.append((x, y))
    def tenda(s, x, y, g, lato=62, erba=False, folla=9, col=None):
        if not s.libero(x, y, erba): return
        s.cose.append(('tenda', x, y, g, lato * s.m, lato * s.m, col or s.scegli(TENDE)))
        for _ in range(s.r.poisson(folla)): a, d = s.r.uniform(0, 6.3), s.r.uniform(.75, 1.9) * lato * s.m; s.persona(x + np.cos(a) * d, y + np.sin(a) * d, erba)
    def parcheggio(s, poly, g, pieno=.93, feste=.10, rifai=True, erba=False, corsia=130, colore=None):
        """File doppie ad angolo g (gradi) dentro il poligono; ogni tanto al posto dell'auto una tenda con la grigliata."""
        if rifai: s.asfalti.append((poly, g, erba, colore))
        if colore:                      # si copre tutto quello che c'e' sotto
            m = Image.new('L', s.f.shape[1::-1]); ImageDraw.Draw(m).polygon([((x + s.X) * s.k, (y + s.Y) * s.k) for x, y in poly], fill=1); s.medio[np.asarray(m) > 0] = [int(colore[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        a = np.radians(g); u, v = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); P = np.array(poly, float); c = P.mean(0)
        pu, pv = (P - c) @ u, (P - c) @ v; posto, lungo = 52 * s.m, 100 * s.m; giro = 2 * lungo + corsia * s.m
        for z in np.arange(pv.min(), pv.max(), giro):
            for fila in (0, 1):
                festa = 0
                for w in np.arange(pu.min() + 30, pu.max(), posto):
                    x, y = c + u * w + v * (z + (fila + .5) * lungo)
                    if not dentro(x, y, poly) or not s.libero(x, y, erba): continue
                    if festa: festa -= 1; continue
                    q = s.r.random()
                    if q < feste * .45: s.tenda(x + u[0] * posto * .5, y + u[1] * posto * .5, g + s.r.normal(0, 5), erba=erba); festa = 1
                    elif q < feste * .45 + (1 - pieno): 
                        if s.r.random() < .5: [s.persona(x + s.r.normal(0, 26), y + s.r.normal(0, 26), erba) for _ in range(s.r.integers(1, 5))]
                    else: s.cose.append(('auto', x + s.r.normal(0, 3), y + s.r.normal(0, 4), g + 90 + 180 * s.r.integers(2) + s.r.normal(0, 1.3), s.r.choice([82, 88, 94, 102]) * s.m, 36 * s.m, s.scegli(AUTO)))
                    if s.r.random() < .16: xx, yy = c + u * (w + s.r.normal(0, 30)) + v * (z + 2 * lungo + s.r.uniform(10, corsia - 10)); s.persona(xx, yy, erba) if dentro(xx, yy, poly) else None
    def fila(s, linea, passo=135, scarto=0, pullman=.06):
        """Auto e pullman in coda lungo una strada."""
        for (x0, y0), (x1, y1) in zip(linea, linea[1:]):
            l = np.hypot(x1 - x0, y1 - y0); g = np.degrees(np.arctan2(y1 - y0, x1 - x0)); t = s.r.uniform(0, passo) 
            while t < l:
                b = s.r.random() < pullman; x, y = x0 + (x1 - x0) * t / l - np.sin(np.radians(g)) * scarto, y0 + (y1 - y0) * t / l + np.cos(np.radians(g)) * scarto
                if s.libero(x, y): s.cose.append(('pullman', x, y, g, 244 * s.m, 52 * s.m, '#eceeee') if b else ('auto', x, y, g, 90 * s.m, 36 * s.m, s.scegli(AUTO)))
                t += (passo + (180 if b else 0)) * s.r.uniform(.85, 1.35)
    def mezzi(s, x, y, g, n, passo=66, tipo='camion', l=200):
        a = np.radians(g)
        for i in range(n): s.cose.append((tipo, x - np.sin(a) * passo * i * s.m, y + np.cos(a) * passo * i * s.m, g, l * s.m, 50 * s.m, s.scegli([('#f0f0ee', 7), ('#2b3036', 2), ('#a02a2c', 1), ('#274a80', 1)])))
    def folla(s, poly, n, grumi=.55, erba=False):
        P = np.array(poly, float); lo, hi = P.min(0), P.max(0); fatti = 0; giri = 0
        while fatti < n and giri < n * 12:
            giri += 1; x, y = s.r.uniform(lo[0], hi[0]), s.r.uniform(lo[1], hi[1])
            if not dentro(x, y, poly): continue
            for _ in range(1 + (s.r.poisson(3.2) if s.r.random() < grumi else 0)): s.persona(x + s.r.normal(0, 24), y + s.r.normal(0, 24), erba); fatti += 1
    def fiume(s, linea, largo, n, erba=False):
        """Gente che cammina verso i cancelli, piu' fitta al centro e verso la fine."""
        p = np.array(linea, float); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        for t in s.r.random(n) ** .75 * d[-1]:
            i = min(len(p) - 2, np.searchsorted(d, t, 'right') - 1); q = (t - d[i]) / (d[i + 1] - d[i]); e = (p[i + 1] - p[i]) / (d[i + 1] - d[i]); o = s.r.normal(0, largo * .38)
            x, y = p[i] + (p[i + 1] - p[i]) * q + np.array([-e[1], e[0]]) * o; s.persona(x, y, erba)

    def dipingi(s, a, k, X, Y, solo=None):
        """Stampa asfalti, ombre e cose sull'immagine a (0..1). Ritorna una copia."""
        h, w = a.shape[:2]; q = 3 if k < .3 else 2; kk = k * q; a = a.copy(); r = np.random.default_rng(3)
        P = lambda pp: [((x + X) * kk, (y + Y) * kk) for x, y in pp]
        if s.asfalti:
            verde = np.clip((sfuma(a[..., 1], 2) / np.maximum(sfuma(a[..., 0], 2), .02) - 1.0) / .05, 0, 1)
            for poly, g, erba, colore in s.asfalti:
                m = Image.new('L', (w, h)); ImageDraw.Draw(m).polygon([(x / q, y / q) for x, y in P(poly)], fill=255); m = sfuma(np.asarray(m, np.float32) / 255, 2)
                if erba: continue
                m = m if colore else m * (1 - verde); z = m > .5
                if z.sum() < 50: continue
                b = np.array(tinta(colore), np.float32) / 255 if colore else np.median(a[z], 0); n = sfuma(r.normal(size=(h, w)).astype(np.float32), 30 * k * 8); n /= n.std(); a += (b * (1 + .035 * n + r.normal(0, .02, (h, w)))[..., None] - a) * (m * .93)[..., None]
        omb = Image.new('L', (w * q, h * q)); do = ImageDraw.Draw(omb); ogg = Image.new('RGBA', (w * q, h * q)); d = ImageDraw.Draw(ogg)
        # le righe dei posti, dove l'asfalto e' stato rifatto
        for t, x, y, g, l, b, col in s.cose:
            c_, s_ = np.cos(np.radians(g)), np.sin(np.radians(g)); R = lambda pp: P([(x + u * c_ - v * s_, y + u * s_ + v * c_) for u, v in pp]); L, B = l / 2, b / 2
            alto = {'auto': 30, 'tenda': 58, 'pullman': 66, 'camion': 62}[t] * s.m; ox, oy = s.sole * alto
            sag = [(-L, -B * .8), (-L * .9, -B), (L * .84, -B), (L, -B * .62), (L, B * .62), (L * .84, B), (-L * .9, B), (-L, B * .8)] if t == 'auto' else [(-L, -B), (L, -B), (L, B), (-L, B)]
            for f in (.35, .7, 1): do.polygon([(px + ox * f * kk, py + oy * f * kk) for px, py in R(sag)], fill=255)
            if t == 'auto':
                d.polygon(R(sag), fill=tinta(col) + (255,)); v = (22, 27, 33, 255)
                d.polygon(R([(L * .42, -B * .74), (L * .16, -B * .62), (L * .16, B * .62), (L * .42, B * .74)]), fill=v); d.polygon(R([(-L * .74, -B * .7), (-L * .54, -B * .6), (-L * .54, B * .6), (-L * .74, B * .7)]), fill=v)
                d.polygon(R([(L * .14, -B * .66), (-L * .52, -B * .66), (-L * .52, B * .66), (L * .14, B * .66)]), fill=tinta(col, 1.1 if col != '#1c1e21' else 1.6) + (255,))
            elif t == 'tenda':
                o = R([(0, 0)])[0]; e = R(sag)
                for i in range(4):
                    m = np.radians(g + (-90, 0, 90, 180)[i]); lu = 1 - .22 * (np.cos(m) * s.sole[0] + np.sin(m) * s.sole[1]) - .08; d.polygon([e[i], e[(i + 1) % 4], o], fill=tinta(col, lu) + (255,))
            else:
                d.polygon(R(sag), fill=tinta(col) + (255,)); d.polygon(R([(L * .97, -B * .85), (L * .86, -B * .85), (L * .86, B * .85), (L * .97, B * .85)]), fill=(24, 29, 35, 255))
                for u in (-.6, -.1, .4): d.polygon(R([(L * u, -B * .45), (L * (u + .16), -B * .45), (L * (u + .16), B * .45), (L * u, B * .45)]), fill=tinta(col, .82) + (255,))
        om = np.asarray(omb.resize((w, h), Image.BOX), np.float32)[..., None] / 255; a = a * (1 - om * s.ombra * np.array([1, .96, .88]))
        o = np.asarray(ogg.convert('RGBa').resize((w, h), Image.BOX), np.float32) / 255; al = o[..., 3:]
        luce = np.clip(sfuma(s_lum(a), 26 * k * 4) / .5, .45, 1.08)[..., None]          # all'ombra dello stadio anche le auto sono al buio
        return np.clip(a * (1 - al) + o[..., :3] * luce * .94, 0, 1)
    def scrivi(s, dove, extra=()):
        """Il .bin: la luce viene dalla foto, cosi' chi sta in ombra resta in ombra."""
        g = [(x, y, np.clip((s.pixel(x, y).mean() if s.pixel(x, y) is not None else .5) / .55, .4, 1.05)) for x, y in s.gente] + list(extra)
        posti(dove, g); print(dove.name, len(g), 'persone', len(s.cose), 'cose', dove.stat().st_size // 1024, 'KB')

s_lum = lambda a: a.mean(2)
def posti(dove, g):
    g = np.array(g, np.float32); dove.write_bytes(g[:, 0].round().astype('<i2').tobytes() + g[:, 1].round().astype('<i2').tobytes() + np.clip(g[:, 2] * 200, 0, 255).astype('u1').tobytes())

def foxborough(v, q=1.):
    """Il giorno di gara attorno al Gillette: vale per la foto vera e per lo stadio nuovo, che sta nello stesso posto (q = scala)."""
    Q = lambda pp: [(x * q, y * q) for x, y in pp]
    # dove nel 2025 c'e' ancora la terra smossa del nuovo centro sportivo: un parcheggio pieno
    v.parcheggio(Q([(3420, -3150), (5600, -3150), (5600, -1840), (3560, -1840), (3440, -1900)]), 0, feste=.2, colore='#8e8f8e')
    v.parcheggio(Q([(1420, 1960), (2660, 1960), (2660, 3150), (1420, 3150)]), 90, feste=.3, pieno=.9)
    v.parcheggio(Q([(3620, -1700), (5600, -1700), (5600, -640), (3620, -640)]), 90, feste=.5, pieno=.8, erba=True, rifai=False)
    v.parcheggio(Q([(-2800, 2120), (-1950, 2120), (-1950, 2380), (-2800, 2380)]), 0, feste=.05, rifai=True); v.parcheggio(Q([(-2850, 2480), (-1300, 2480), (-1300, 2780), (-2850, 2780)]), 0, feste=.12)
    v.parcheggio(Q([(-3980, 1960), (-3560, 1900), (-3060, 2650), (-3380, 2930)]), 58, feste=.06)
    v.parcheggio(Q([(2250, -3000), (2980, -2960), (2980, -2640), (2300, -2700)]), 8, feste=.1)
    # la festa sul campo di allenamento: tendoni, palco, una marea di gente
    for _ in range(46):
        x, y = v.r.uniform(3250, 5450), v.r.uniform(800, 2800)
        if x > 4350 and y < 1500 or any(np.hypot(x * q - c[1], y * q - c[2]) < 165 * q for c in v.cose if c[0] == 'tenda'): continue
        v.tenda(x * q, y * q, v.r.normal(0, 7), lato=v.r.choice([62, 62, 62, 84, 125]), erba=True, folla=17)
    v.cose.append(('camion', 4900 * q, 560 * q, 0, 420 * q, 170 * q, '#23272d')); v.folla(Q([(4350, 680), (5450, 680), (5300, 1350), (4500, 1350)]), 900, erba=True); v.folla(Q([(3150, 700), (5400, 700), (5400, 2850), (3250, 2850)]), 2400, erba=True)
    # la regia della tv e i camion delle griglie
    v.mezzi(2560 * q, -1230 * q, 0, 5, l=230); v.mezzi(2950 * q, -1050 * q, 90, 6); v.mezzi(4060 * q, -380 * q, 0, 6, l=190)
    for i in range(9): v.tenda((-4350 + i * 155) * q, (-2480 + 30 * np.sin(i)) * q, 0, folla=10)
    for x, y in ((-4300, -1950), (-4000, -1500), (-4250, -1000), (-3650, -650), (-3300, -780), (2250, 1500), (2450, 1620)): v.tenda(x * q, y * q, 20, lato=80, folla=16)
    # la piazza del faro e i cancelli
    v.fiume(Q([(-4800, -2650), (-4050, -1500), (-3500, -420), (-2950, -150)]), 420, 1700); v.fiume(Q([(-5000, 100), (-4100, 60), (-3100, 280), (-2850, 260)]), 170, 700)
    v.fiume(Q([(-3700, 2900), (-3500, 1650), (-3650, 700), (-3750, 200)]), 150, 550); v.folla(Q([(-4700, -2750), (-2950, -2700), (-3900, -1900), (-2900, -900), (-2850, -350), (-4100, -300)]), 1100)
    v.fiume(Q([(-1000, 2980), (900, 2980)]), 90, 200); v.folla(Q([(-900, 2520), (1380, 2520), (1380, 2700), (-900, 2700)]), 650); v.folla(Q([(1950, 1380), (2620, 1350), (2620, 1800), (1950, 1830)]), 420)
    v.fiume(Q([(2600, 2900), (2420, 1900), (2300, 1500)]), 120, 380); v.fiume(Q([(3350, -1900), (2700, -1500), (2250, -1150)]), 160, 420); v.folla(Q([(2050, -2250), (2650, -2300), (2700, -1700), (2150, -1700)]), 280)
    v.fila(Q([(-3950, -2790), (-1900, -2760), (-1200, -2850), (600, -2870), (1500, -2720), (3150, -2000)]), scarto=34); v.fila(Q([(3150, -2060), (1500, -2790), (600, -2940), (-1200, -2920), (-3950, -2860)]), scarto=34, passo=170)
    v.fiume(Q([(-3900, -2620), (-1700, -2600)]), 60, 260)


def togli_marchi(im, zone, colore=None):
    """Via scritte e loghi (diritti): ogni zona, in frazioni (x0, y0, x1, y1), si ricostruisce riga
    per riga da quello che ha a destra e a sinistra; col `colore`, piatta (sotto al tetto non si vede)."""
    a = np.asarray(im.convert('RGB'), np.float32).copy(); h, w = a.shape[:2]; r = np.random.default_rng(5)
    for x0, y0, x1, y1 in zone:
        x0, x1, y0, y1 = round(x0 * w), round(x1 * w), round(y0 * h), round(y1 * h)
        if colore is not None: a[y0:y1, x0:x1] = colore; continue
        s, d = a[y0:y1, x0 - 3:x0].mean(1), a[y0:y1, x1:x1 + 3].mean(1); t = np.linspace(0, 1, x1 - x0)[None, :, None]
        a[y0:y1, x0:x1] = s[:, None] * (1 - t) + d[:, None] * t + r.normal(0, 2.5, (y1 - y0, x1 - x0, 1))
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))

MARCHI = {  # dove stanno, in frazioni della foto finita
    'att-fuori.jpg': ([(.42, .28, .64, .75), (.31, .40, .73, .63)], (214, 218, 220)),
    'gillette-dentro.jpg': ([(.727, .415, .7405, .593), (.2065, .5226, .2325, .551), (.2095, .557, .2288, .5915)], None),
    'gillette-fuori.jpg': ([(.6245, .428, .6350, .580), (.337, .5165, .3515, .5445), (.3385, .549, .35, .5795)], None),
}
