"""Genera images/salute/f18.svg e images/salute/f35.svg: i due caccia del
sorvolo di Salute to Service (js/lab/home-themes.js), ricalcati pixel per
pixel dalle tavole di profilo di FighterStudios (fstudiosweb.com: il CF-188M
del 439 Sqn "Tigers" e l'F-35B BF-05 di VX-23 "Salty Dogs"), scelte
dall'utente. Le tavole non sono nel repo: vanno scaricate.

    python3 scripts/salute/trace-jets.py <f18.png> <f35.png> [cartella-uscita]

Servono numpy, scipy, opencv-python-headless.

Le tavole mostrano gli aerei A TERRA e ARMATI; in volo e scarichi vanno
cambiate cinque cose, e il resto resta identico (livrea, scritte):
  - tettuccio CHIUSO: quello aperto e il seggiolino che sporge si cancellano,
    e al loro posto si disegna in vettoriale il tettuccio chiuso (CANOPY);
  - niente scaletta;
  - carrello RETRATTO: ruote, gambe e portelli aperti si cancellano sotto la
    linea della pancia (misurata a mano, in pixel della tavola);
  - niente da hangar: nastri rossi "Remove before flight", tacchi sotto le
    ruote, sull'F-35 i pannelli avionici aperti sul muso e l'asta che li
    tiene (richiusi: la pelle si ricostruisce per inpainting).
  - niente carichi (chiesto dall'utente): serbatoi, bombe, missili, il pod
    del cannone e, sull'F-35, la stiva aperta. Sotto la linea della pancia
    (`pancia`) si cancella tutto; dove i carichi stanno DAVANTI alla
    fiancata la fiancata si rifà (`fiancata`): ogni colonna coperta prende
    le stesse righe di una colonna pulita, avanti e indietro su un
    intervallo, così bande e pannelli continuano senza salto.
`serbatoio` (ricostruire un serbatoio coperto dal carrello) non serve più a
nessuno dei due, ma resta per un domani.
Le coordinate sono misurate a mano sulle tavole da 1683×817 e 1820×876: se
cambiano le tavole vanno rimisurate.

Poi: sagoma = tutto ciò che non è bianco, aperto di 3 px (le linee sottili
della tavola tecnica dietro spariscono), componente più grande; colori ridotti
a K tinte (k-means in Lab) e ripuliti col filtro di maggioranza; ogni tinta
diventa un path. Il primo path è la sagoma intera nella tinta più diffusa:
le altre ci stanno sopra, così fra due zone non resta mai una fessura.
"""
import sys, os, numpy as np, cv2
from scipy import ndimage as ndi

SCALA = 0.5          # le tavole sono il doppio di quanto serve
K = 24               # tinte
EPS = 0.6            # semplificazione dei contorni, in px dell'uscita

JETS = {
    'f18': {
        # tutto quello che sta sopra il davanzale della cabina e fuori dal
        # tettuccio chiuso: il tettuccio aperto, il seggiolino, i montanti
        'cancella': [
            [(415, 170), (730, 170), (730, 338), (642, 342), (624, 352), (614, 372), (446, 378), (441, 328), (415, 318)],
            # scaletta, carrello anteriore e portelli sotto il muso
            [(336, 498), (560, 499), (600, 504), (720, 508), (858, 512), (858, 700), (336, 700)],
            # carrello principale e tacchi
            [(880, 551), (1150, 551), (1150, 700), (880, 700)],
        ],
        # serbatoio subalare: profilo e colonna pulita da copiare dove era coperto
        'serbatoio': None,
        # niente carichi: sotto la linea della pancia si cancella tutto
        # (serbatoio, bomba, pod), e dove i missili e il pilone stanno davanti
        # alla fiancata la fiancata si rifà copiando le colonne pulite
        'pancia': [(560, 500), (720, 503), (860, 505), (1000, 505), (1140, 503), (1250, 500)],
        'fiancata': [
            {'poli': [(830, 430), (900, 420), (1000, 412), (1150, 402), (1170, 402), (1170, 505), (830, 505)], 'da': (700, 828)},
        ],
        # le alette di coda del missile, oltre la fiancata rifatta
        'inpaint': [[(1160, 402), (1235, 402), (1268, 440), (1268, 488), (1160, 488)]],
        # la scaletta che attraversa la fiancata: solo i suoi pixel chiari
        'chiari': [[(484, 398), (566, 398), (566, 500), (484, 500)]],
        'rosso': True,
        'canopy': {
            'vetro': 'M338 377 L437 330 C465 320 520 314 566 321 C598 326 622 336 640 348 L620 374 L446 379 Z',
            'arco': 'M437 330 L447 378',
            'riflesso': 'M470 330 C510 322 560 322 600 334',
            'tinta': ('#2a3a48', '#11181f'),
        },
        'coda': (1548, 466),   # da dove esce il fumo (gli ugelli, non la punta dello stabilizzatore)
    },
    'f35': {
        'cancella': [
            # tettuccio aperto (incernierato davanti) e seggiolino
            [(150, 150), (530, 150), (530, 336), (505, 337), (440, 334), (380, 337), (320, 352), (262, 382), (218, 410), (150, 410)],
            # asta, carrello anteriore, nastro rosso
            [(330, 603), (500, 603), (560, 593), (662, 592), (662, 770), (330, 770)],
            # carrello principale, portelli aperti, tacchi
            [(900, 642), (1000, 633), (1100, 619), (1200, 606), (1300, 596), (1345, 590), (1345, 770), (900, 770)],
        ],
        'serbatoio': None,
        'pancia': [(150, 540), (240, 551), (400, 557), (700, 565), (1000, 568), (1300, 560), (1450, 548), (1560, 538)],
        # stiva aperta coi carichi: si richiude rifacendo la fiancata
        'fiancata': [
            {'poli': [(862, 503), (960, 492), (1100, 489), (1210, 492), (1330, 507), (1330, 575), (862, 575)], 'da': (600, 736)},
            # la coda dell'ultimo carico, sul fondo scuro della parte posteriore
            {'poli': [(1325, 502), (1394, 502), (1394, 565), (1325, 565)], 'da': (1455, 1500)},
        ],
        # i due pannelli avionici aperti sul muso e l'asta: si richiudono
        'inpaint': [
            [(286, 452), (452, 452), (452, 550), (286, 550)],
            [(378, 540), (402, 540), (402, 604), (378, 604)],
            # il pod del cannone sotto il muso, dove copre la fiancata
            [(236, 512), (300, 520), (500, 540), (525, 560), (236, 560)],
            [(1296, 466), (1394, 466), (1394, 503), (1296, 503)],
        ],
        'rosso': True,
        'canopy': {
            'vetro': 'M216 418 C246 396 290 372 340 358 C390 346 450 342 506 344 L500 432 L262 434 Z',
            'arco': 'M503 344 L498 432',
            'riflesso': 'M270 400 C306 378 352 362 418 354',
            'tinta': ('#a08a5a', '#3a3020'),
        },
        'coda': (1736, 505),
    },
}


def poligono(shape, pts):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 1)
    return m.astype(bool)


def serbatoio(img, s):
    """Ricostruisce i tratti coperti del serbatoio copiando la colonna pulita,
    stirata sul profilo (semi-ellisse a punta) del serbatoio."""
    x0, x1, cy, h, xc = s['x0'], s['x1'], s['cy'], s['h'], s['pulita']
    a = (x1 - x0) / 2
    cx = x0 + a
    alto = lambda x: h * max(0.0, 1 - abs((x - cx) / a) ** 2.6) ** 0.5
    hc = alto(xc)
    col = img[int(cy - hc):int(cy + hc) + 1, xc].astype(float)
    for (ra, rb) in s['rifai']:
        for x in range(ra, rb):
            hx = alto(x)
            if hx < 1:
                continue
            for y in range(int(cy - hx), int(cy + hx) + 1):
                v = (y - cy) / hx
                img[y, x] = col[int(round((v + 1) / 2 * (len(col) - 1)))]
            # fuori dal profilo, nella zona rifatta, si cancella
    return img


def prepara(src, cfg):
    img = cv2.imread(src)[:, :, ::-1].copy()
    H, W = img.shape[:2]
    bianco = np.zeros((H, W), bool)
    for pts in cfg['cancella']:
        bianco |= poligono((H, W), pts)
    tank = np.zeros((H, W), bool)
    if cfg['serbatoio']:
        s = cfg['serbatoio']
        yy, xx = np.mgrid[0:H, 0:W]
        a = (s['x1'] - s['x0']) / 2
        cx = s['x0'] + a
        u = np.clip(np.abs((xx - cx) / a), 0, 1)
        hx = s['h'] * np.maximum(0, 1 - u ** 2.6) ** 0.5
        tank = (np.abs(yy - s['cy']) <= hx) & (xx >= s['x0']) & (xx <= s['x1'])
        img = serbatoio(img, s)
    # fiancata: ogni colonna coperta prende la riga corrispondente di una
    # colonna pulita (avanti e indietro sull'intervallo, così non c'è salto)
    for f in cfg.get('fiancata', []):
        m = poligono((H, W), f['poli'])
        a, b = f['da']
        n = b - a
        for x in np.where(m.any(axis=0))[0]:
            k = (x - a) % (2 * n)
            xs = a + (k if k < n else 2 * n - 1 - k)
            ys = np.where(m[:, x])[0]
            img[ys, x] = img[ys, xs]
    img[bianco & ~tank] = 255
    # nastri rossi: si ricostruisce sotto (sopra il bianco diventano bianco)
    ritocca = np.zeros((H, W), np.uint8)
    if cfg['rosso']:
        r, g, b = [img[:, :, i].astype(int) for i in range(3)]
        rosso = (r > 110) & (r - g > 60) & (r - b > 50) & (g < 110)
        ritocca |= cv2.dilate(rosso.astype(np.uint8), np.ones((5, 5), np.uint8))
    for pts in cfg['inpaint']:
        ritocca |= poligono((H, W), pts).astype(np.uint8)
    for pts in cfg.get('chiari', []):
        chiaro = (img.astype(int).min(axis=2) > 205) & poligono((H, W), pts)
        ritocca |= cv2.dilate(chiaro.astype(np.uint8), np.ones((5, 5), np.uint8))
    if ritocca.any():
        img = cv2.inpaint(img[:, :, ::-1].copy(), ritocca, 6, cv2.INPAINT_TELEA)[:, :, ::-1]
    if cfg.get('pancia'):
        px, py = zip(*cfg['pancia'])
        for x in range(px[0], px[-1] + 1):
            img[int(round(np.interp(x, px, py))) + 1:, x] = 255
    return img


def sagoma(img):
    a = img.astype(int)
    mn, mx = a.min(axis=2), a.max(axis=2)
    ink = (mn < 238) | (mx - mn > 25)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    m = cv2.morphologyEx(ink.astype(np.uint8), cv2.MORPH_OPEN, k)
    lab, n = ndi.label(m)
    s = ndi.sum(m, lab, range(1, n + 1))
    m = lab == (np.argmax(s) + 1)
    return ndi.binary_fill_holes(m)


def path_di(mask, ox, oy):
    cs, hier = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < 4:
            continue
        c = cv2.approxPolyDP(c, EPS, True)
        if len(c) < 3:
            continue
        pts = c[:, 0, :]
        out.append('M' + ' '.join(f'{x - ox:.0f} {y - oy:.0f}' for x, y in pts) + 'Z')
    return ''.join(out)


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(v) for v in c)


def traccia(nome, src, outdir):
    cfg = JETS[nome]
    img = prepara(src, cfg)
    m = sagoma(img)
    ys, xs = np.where(m)
    pad = 4
    x0, y0 = xs.min() - pad, ys.min() - pad
    # il tettuccio può sporgere dalla sagoma: il riquadro lo include
    y0 = min(y0, 300)
    x1, y1 = xs.max() + pad, ys.max() + pad
    img = img[y0:y1, x0:x1]
    m = m[y0:y1, x0:x1]
    h, w = m.shape
    w2, h2 = int(w * SCALA), int(h * SCALA)
    small = cv2.resize(img, (w2, h2), interpolation=cv2.INTER_AREA)
    ms = cv2.resize(m.astype(np.uint8) * 255, (w2, h2), interpolation=cv2.INTER_AREA) > 127
    small = cv2.bilateralFilter(small, 3, 20, 3)

    lab = cv2.cvtColor(small[:, :, ::-1].copy(), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    sel = ms.reshape(-1)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 0.5)
    cv2.setRNGSeed(7)
    _, lbl, cen = cv2.kmeans(lab[sel], K, None, crit, 4, cv2.KMEANS_PP_CENTERS)
    L = np.full(sel.shape, -1, np.int32)
    L[sel] = lbl[:, 0]
    L = L.reshape(h2, w2)
    # filtro di maggioranza 3×3, due giri: via i pixel isolati
    for _ in range(1):
        votes = np.stack([ndi.uniform_filter((L == i).astype(float), 3) for i in range(K)])
        best = votes.argmax(0)
        L = np.where(ms, best, -1)
    rgb = cv2.cvtColor(cen.reshape(-1, 1, 3).astype(np.uint8), cv2.COLOR_LAB2BGR)[:, 0, ::-1]
    aree = [(L == i).sum() for i in range(K)]
    ordine = np.argsort(aree)[::-1]
    base = ordine[0]

    S = SCALA
    parti = [f'<path fill="{hexc(rgb[base])}" d="{path_di(ms, 0, 0)}"/>']
    for i in ordine[1:]:
        d = path_di(L == i, 0, 0)
        if d:
            # il bordo della stessa tinta chiude la fessura di mezzo pixel che
            # i contorni (sul centro dei pixel) lasciano fra due zone
            parti.append(f'<path fill="{hexc(rgb[i])}" stroke="{hexc(rgb[i])}" stroke-width="1.1" stroke-linejoin="round" fill-rule="evenodd" d="{d}"/>')
    cp = cfg['canopy']
    tr = f'transform="scale({S}) translate({-x0} {-y0})"'
    canopy = f'''<defs><linearGradient id="{nome}-glass" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="{cp['tinta'][0]}"/><stop offset="1" stop-color="{cp['tinta'][1]}"/></linearGradient></defs>
<g {tr}><path d="{cp['vetro']}" fill="url(#{nome}-glass)" stroke="#3b4148" stroke-width="3" stroke-linejoin="round"/>
<path d="{cp['arco']}" stroke="#4a5058" stroke-width="5" stroke-linecap="round" fill="none"/>
<path d="{cp['riflesso']}" stroke="rgba(225,235,245,.45)" stroke-width="3" stroke-linecap="round" fill="none"/></g>'''
    cx, cy = cfg['coda']
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w2} {h2}" width="{w2}" height="{h2}" '
           f'data-coda="{(cx - x0) * S:.0f} {(cy - y0) * S:.0f}">\n'
           + '\n'.join(parti) + '\n' + canopy + '\n</svg>\n')
    os.makedirs(outdir, exist_ok=True)
    out = os.path.join(outdir, f'{nome}.svg')
    open(out, 'w').write(svg)
    print(f'{out}: {w2}×{h2}, {len(svg) // 1024} KB, coda {(cx - x0) * S:.0f},{(cy - y0) * S:.0f}')


if __name__ == '__main__':
    outdir = sys.argv[3] if len(sys.argv) > 3 else 'images/salute'
    traccia('f18', sys.argv[1], outdir)
    traccia('f35', sys.argv[2], outdir)
