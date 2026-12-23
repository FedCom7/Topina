"""Genera i loghi delle squadre in SVG ricalcando i JPG di `Team Logo/`.

    python3 scripts/logos/trace-logos.py [capi lasers oscurus sommo]

Scrive `Team Logo/team_<squadra>.svg`. Servono numpy, opencv-python-headless
e potracer.

Come funziona, perché non è ovvio:
  - si parte dai JPG e non dai PNG del sito: l'inquadratura è la stessa, ma
    Capi e Sommo nel PNG sono a meno di metà risoluzione. Dal PNG si legge
    solo quali zone bianche sono fori e quali sono disegno;
  - ogni pixel va al colore più vicino della tavolozza. La sfumatura del bordo
    fra due colori A e B può somigliare a un terzo colore L: dove L è sottile
    e ha accanto sia A sia B, il pixel torna al più vicino dei due;
  - ogni colore è un livello `<g id>`: il primo è la sagoma intera, e ogni
    livello si allarga di poco SOTTO quelli che lo coprono, così fra due
    campiture non resta una fessura.
"""
import sys, itertools, pathlib
from multiprocessing import Pool
import numpy as np, cv2, potrace

DIR = pathlib.Path(__file__).resolve().parents[2] / 'Team Logo'
# livelli dal basso verso l'alto: id, colore
LOGHI = {
    'capi': [('ink', '#030002'), ('helmet', '#f0572a'), ('skin', '#eda648'),
             ('trim', '#f1efa8'), ('ring-blue', '#0202a0'), ('ring-red', '#c30350')],
    'lasers': [('ink', '#010101'), ('shell-deep', '#24241b'), ('shell-dark', '#444433'),
               ('shell', '#5a5a46'), ('shell-light', '#858369'), ('steel', '#a6a8a8'),
               ('steel-light', '#d2d3cf'), ('white', '#fdfdfd'), ('laser-dark', '#aca620'),
               ('laser-mid', '#d6cf3c'), ('laser-amber', '#e3b90c'), ('laser', '#f9ea02'),
               ('lens-dark', '#aca620'), ('lens-mid', '#d6cf3c'), ('lens', '#f9ea02')],
    'oscurus': [('ink', '#021841'), ('rim', '#4c678b'), ('hood-deep', '#4a1d2b'),
                ('hood-dark', '#74232d'), ('hood', '#a62d2b'), ('hood-light', '#d0584c'),
                ('ball-dark', '#70222d'), ('ball', '#ac2c2a'), ('ball-light', '#eb5a4e'),
                ('steel', '#93a3b8'), ('white', '#f6f6f3')],
    'sommo': [('ink', '#0f040a'), ('green', '#7f9472'), ('leather', '#b67442'),
              ('skin', '#f7e0b6'), ('beard', '#faf6df'), ('white', '#ffffff')],
}
# colori che esistono solo come campitura piena: dove sono sottili sono sfumature
PIENI = {'capi': ['ring-blue', 'ring-red']}
# toni vicini: il confine fra loro nel JPG è mosso dal rumore e si liscia (sigma)
TONI = {
    'capi': [(['helmet', 'ring-red'], 3.5)],
    'lasers': [(['shell-deep', 'shell-dark', 'shell', 'shell-light'], 3),
               (['steel-light', 'white'], 2.5),
               (['laser-dark', 'laser-mid', 'laser-amber', 'laser'], 1.5),
               (['lens-dark', 'lens-mid', 'lens'], 1.5)],
    'oscurus': [(['hood-deep', 'hood-dark', 'hood', 'hood-light'], 2), (['rim', 'steel'], 1.5),
                (['ball-dark', 'ball', 'ball-light'], 2)],
    'sommo': [(['skin', 'beard'], 1.5)],
}
# filo chiaro attorno alla sagoma, come nei PNG: senza, su fondo nero il
# contorno nero sparisce. Oscurus ha già il suo filo azzurro.
FILO = {'capi': '#8c8c8c', 'lasers': '#8c8c8c', 'sommo': '#8c8c8c'}
# il contorno nero del JPG è un poligono ritagliato a mano: qui si rifà
LISCI = ('capi', 'lasers')
# raggi e stelle dei Lasers: nel JPG sono pennellate sfumate, e ricalcate
# danno briciole. Si ridisegnano; i punti sono letti dal JPG, in pixel suoi.
# stella: punta, valle, punta, valle...; ombra: lato del raggio che la porta
RAGGI = [
    {'centro': (958, 561),
     'stella': [(960, 441), (974, 529), (1061, 505), (992, 580), (959, 650), (946, 598),
                (886, 604), (921, 565), (882, 518), (947, 527)],
     'sopra': [(985, 563), (1390, 663)], 'sotto': [(985, 588), (1390, 740)],
     'fuori': lambda x, y: x > 1082},
    {'centro': (624, 936),
     'stella': [(615, 848), (632, 903), (730, 861), (667, 936), (744, 987), (636, 976),
                (550, 992), (584, 941), (541, 901), (603, 903)],
     'sopra': [(650, 965), (806, 1382)], 'sotto': [(617, 965), (735, 1382)],
     'fuori': lambda x, y: y > 1058},
]
SCALA = 2
RAGGIO = 5          # mezza larghezza della sfumatura di bordo, in pixel scalati
MINIMA = 14         # area sotto cui una macchia è rumore, in pixel scalati

def disco(r): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
def lab(rgb):
    a = np.asarray(rgb, np.float32).reshape(-1, 1, 3) / 255
    return cv2.cvtColor(a, cv2.COLOR_RGB2LAB).reshape(-1, 3)

def traccia(nome):
    livelli = LOGHI[nome]
    jpg = cv2.imread(str(DIR / f'{nome}.JPG'))
    lato = jpg.shape[0]
    n = lato * SCALA
    img = cv2.resize(cv2.fastNlMeansDenoisingColored(jpg, None, 4, 6, 5, 15), (n, n), interpolation=cv2.INTER_CUBIC)
    rgb = img[:, :, ::-1].astype(np.float32)
    alfa = cv2.imread(str(DIR / f'team_{nome}_transparent.png'), -1)[:, :, 3]
    alfa = cv2.resize(alfa, (n, n), interpolation=cv2.INTER_LINEAR)

    pal = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in livelli], np.float32)
    # il fuori è un colore in più, bianco come lo sfondo del JPG
    FUORI = len(pal)
    pal = np.vstack([pal, [255, 255, 255]]).astype(np.float32)
    plab, ilab = lab(pal), lab(rgb).reshape(n, n, 3)
    dist = np.stack([((ilab - p) ** 2).sum(2) for p in plab], 2)
    if nome == 'lasers':
        # la lente ha gli stessi gialli dei raggi, ma livelli suoi
        lente = np.zeros((n, n), np.uint8)
        cv2.ellipse(lente, (835 * SCALA, 765 * SCALA), (105 * SCALA, 118 * SCALA), 0, 0, 360, 1, -1)
        for i, (idl, _) in enumerate(livelli):
            if idl.startswith('lens'): dist[:, :, i][lente == 0] = np.inf
            if idl.startswith('laser'): dist[:, :, i][lente > 0] = np.inf
    if nome == 'oscurus':
        # la palla ha livelli suoi, così si ricolora senza toccare la felpa
        rombo = np.array([(583, 648), (650, 690), (668, 760), (650, 830),
                          (583, 885), (516, 830), (498, 760), (516, 690)]) * SCALA
        palla = np.zeros((n, n), np.uint8)
        cv2.fillPoly(palla, [rombo.astype(np.int32)], 1)
        for i, (idl, _) in enumerate(livelli):
            if idl.startswith('ball'): dist[:, :, i][palla == 0] = np.inf
            if idl.startswith('hood'): dist[:, :, i][palla > 0] = np.inf
    et = dist[:, :, :FUORI].argmin(2).astype(np.uint8)
    chiaro = (rgb.min(2) > 128).astype(np.uint8)
    _, cc, st, _ = cv2.connectedComponentsWithStats(chiaro, connectivity=4)
    for i in range(1, len(st)):
        x, y, w, h, area = st[i]
        if area < 60: continue
        m = cc[y:y + h, x:x + w] == i
        if (alfa[y:y + h, x:x + w][m] < 128).mean() > .6:
            et[y:y + h, x:x + w][m] = FUORI

    # sfumature di bordo scambiate per un colore vero
    for L in range(FUORI):
        m = (et == L).astype(np.uint8)
        sottile = (m > 0) & (cv2.morphologyEx(m, cv2.MORPH_OPEN, disco(RAGGIO - 2)) == 0)
        for A, B in itertools.combinations([i for i in range(FUORI + 1) if i != L], 2):
            ab = pal[B] - pal[A]
            if not ab.any(): continue
            t = float((pal[L] - pal[A]) @ ab / (ab @ ab))
            if not .12 < t < .88 or np.linalg.norm(pal[A] + t * ab - pal[L]) > 48: continue
            va = cv2.dilate((et == A).astype(np.uint8), disco(RAGGIO))
            vb = cv2.dilate((et == B).astype(np.uint8), disco(RAGGIO))
            q = sottile & (va > 0) & (vb > 0) & (et == L)
            et[q] = np.where(((rgb[q] - pal[A]) @ ab) / (ab @ ab) < .5, A, B)

    num = {idl: i for i, (idl, _) in enumerate(livelli)}
    for idl in PIENI.get(nome, []):
        m = (et == num[idl]).astype(np.uint8)
        pieno = cv2.dilate(cv2.morphologyEx(m, cv2.MORPH_OPEN, disco(8)), disco(6))
        q = (m > 0) & (pieno == 0)
        altri = [i for i in range(FUORI) if livelli[i][0] not in PIENI[nome]]
        et[q] = np.array(altri, np.uint8)[dist[q][:, altri].argmin(1)]
        # sul bordo di un altro anello la sfumatura è dell'anello, a meno che
        # lì accanto non ci sia davvero il nero del contorno
        nero = cv2.morphologyEx((et == 0).astype(np.uint8), cv2.MORPH_OPEN, disco(5))
        nero = cv2.dilate(nero, disco(6)) > 0
        for altro in PIENI[nome]:
            if altro == idl: continue
            vicino = cv2.dilate((et == num[altro]).astype(np.uint8), disco(4)) > 0
            et[q & vicino & ~nero] = num[altro]

    if nome == 'capi':
        # la pelle è solo il volto: altrove è la sfumatura fra crema e arancio
        m = (et == num['skin']).astype(np.uint8)
        _, cc, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        q = (m > 0) & (st[cc, 4] < 4000)
        due = np.array([num['helmet'], num['trim']], np.uint8)
        et[q] = due[dist[q][:, due].argmin(1)]

    if nome == 'lasers':
        # la linea grigia attorno alla palla è così sottile che si mescola al
        # nero e sembra oliva scuro: la tinta però resta neutra
        gusci = np.isin(et, [num[i] for i in ('shell-deep', 'shell-dark', 'shell', 'shell-light')])
        largo = cv2.morphologyEx(gusci.astype(np.uint8), cv2.MORPH_OPEN, disco(5))
        et[gusci & (largo == 0) & (ilab[:, :, 2] < 5) & (ilab[:, :, 0] > 30)] = num['steel']

    if nome == 'oscurus':
        # il filo azzurro esterno sfuma nel bianco: si riconosce dal bordo
        d = cv2.distanceTransform((et != FUORI).astype(np.uint8), cv2.DIST_L2, 5) / SCALA
        scuro = np.isin(et, [num['ink'], num['rim'], num['hood-deep']])
        et[((d <= 7) & scuro & (rgb[:, :, 0] > 38)) | ((d <= 2.5) & (et != FUORI))] = num['rim']

        # sotto la palla corre un filo rosso staccato da una linea blu: nel JPG
        # sono larghi 2-3 px e si fondono, quindi si ridisegnano. I punti sono
        # letti dal JPG, in pixel suoi: dove finisce la palla e dove passa il filo
        orlo = [(545, 854.5), (550, 858.8), (555, 863), (560, 867), (565, 870.2), (570, 873),
                (575, 875.5), (583, 877), (591, 874), (596, 872), (601, 868.7), (606, 865.2),
                (611, 860.6), (616, 855.5)]
        filo = [(535, 850), (540, 855), (545, 860), (550, 864), (555, 868), (560, 872),
                (565, 875.3), (570, 878.5), (575, 881), (581, 882.6), (586, 881.8), (591, 880),
                (596, 876.7), (601, 873.5), (606, 870), (611, 866), (616, 862), (621, 857),
                (626, 852.5), (631, 848)]
        punti = lambda v: (np.array(v) * SCALA).round().astype(np.int32)
        rossi = [i for i, (idl, _) in enumerate(livelli) if idl.startswith(('hood', 'ball'))]
        sotto = np.zeros((n, n), np.uint8)
        cv2.fillPoly(sotto, [punti([(530, 846), (540, 850)] + orlo + [(622, 849), (636, 843)]
                                   + [(x, y + 5) for x, y in filo[::-1]])], 1)
        et[(sotto > 0) & np.isin(et, rossi)] = num['ink']
        sopra = np.zeros((n, n), np.uint8)
        cv2.fillPoly(sopra, [punti(orlo + [(x, y - 9) for x, y in orlo[::-1]])], 1)
        et[(sopra > 0) & (et == num['hood-deep'])] = num['ball-dark']
        tratto = np.zeros((n, n), np.uint8)
        cv2.polylines(tratto, [punti(filo)], False, 1, 5)
        et[tratto > 0] = num['ball-dark']
        # accanto ai lacci il rosso scuro è solo la sfumatura verso il nero
        lacci = np.zeros((n, n), bool)
        lacci[690 * SCALA:822 * SCALA, 556 * SCALA:612 * SCALA] = True
        q = lacci & (et == num['ball-dark'])
        et[q] = np.where(rgb[q][:, 0] > 95, num['ball'], num['ink'])

    for ids, sigma in TONI.get(nome, []):
        idx = [num[i] for i in ids]
        peso = np.stack([cv2.GaussianBlur((et == i).astype(np.float32), (0, 0), sigma) for i in idx], 2)
        q = np.isin(et, idx)
        et[q] = np.array(idx, np.uint8)[peso[q].argmax(1)]

    if nome == 'lasers': raggi(et, num, FUORI)

    if nome in LISCI:
        # bordo di spessore costante attorno al disegno colorato, con lo
        # spessore mediano di quello originale; i neri interni restano
        dentro = (et != FUORI).astype(np.uint8)
        disegno = ((et != FUORI) & (et != 0)).astype(np.uint8)
        disegno = cv2.morphologyEx(disegno, cv2.MORPH_OPEN, disco(2))
        d = cv2.distanceTransform(1 - disegno, cv2.DIST_L2, 5)
        orlo = (dentro > 0) & (cv2.erode(dentro, disco(1)) == 0)
        w = float(np.median(d[orlo]))
        cuore = cv2.distanceTransform(dentro, cv2.DIST_L2, 5) > w * 1.35
        nuovo = ((d <= w) | cuore).astype(np.float32)
        nuovo = (cv2.GaussianBlur(nuovo, (0, 0), 9) > .5) | (disegno > 0)
        print(nome, 'bordo', round(w / SCALA, 1), 'px')
        et[nuovo & (et == FUORI)] = 0
        et[~nuovo] = FUORI

    # macchioline: vanno al colore che le circonda
    for L in range(FUORI + 1):
        _, cc, st, _ = cv2.connectedComponentsWithStats((et == L).astype(np.uint8), connectivity=4)
        for i in np.where(st[:, 4] < MINIMA)[0]:
            x, y, w, h, _ = st[i]
            y0, x0 = max(y - 1, 0), max(x - 1, 0)
            z = et[y0:y + h + 1, x0:x + w + 1]
            m = cc[y0:y + h + 1, x0:x + w + 1] == i
            giro = (cv2.dilate(m.astype(np.uint8), disco(1)) > 0) & ~m
            if giro.any(): z[m] = np.bincount(z[giro]).argmax()

    gruppi = []
    if nome in FILO:
        m = cv2.dilate((et != FUORI).astype(np.uint8), disco(round(n / 640))) > 0
        gruppi.append(f'<g id="edge" fill="{FILO[nome]}"><path fill-rule="evenodd" d="{curve(m)}"/></g>')
    for L, (idl, colore) in enumerate(livelli):
        m = (et == L)
        if L == 0: m = et != FUORI
        else:
            sopra = (et > L) & (et != FUORI)
            m = m | ((cv2.dilate(m.astype(np.uint8), disco(3)) > 0) & sopra)
        d = curve(m)
        if d: gruppi.append(f'<g id="{idl}" fill="{colore}"><path fill-rule="evenodd" d="{d}"/></g>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{lato}" height="{lato}" viewBox="0 0 {lato} {lato}">\n'
           + '\n'.join(gruppi) + '\n</svg>\n')
    out = DIR / f'team_{nome}.svg'
    out.write_text(svg)
    print(nome, len(svg) // 1024, 'KB', len(gruppi), 'livelli')

def raggi(et, num, FUORI):
    n = et.shape[0]
    P = lambda v: (np.array(v, float) * SCALA).round().astype(np.int32)
    def pieno(v):
        m = np.zeros((n, n), np.uint8)
        cv2.fillPoly(m, [P(v)], 1)
        return m > 0
    gialli = np.isin(et, [i for idl, i in num.items() if idl.startswith('laser')])
    yy, xx = np.mgrid[0:n, 0:n] / SCALA
    zona, forme = np.zeros((n, n), bool), []
    for r in RAGGI:
        # ogni punta scende nelle due valli con una curva che parte lungo il
        # proprio asse: così resta affilata e simmetrica
        o = np.array(r['centro'], float)
        s, giro = [np.array(p, float) for p in r['stella']], []
        for i in range(0, len(s), 2):
            a, v, b = s[i], s[i + 1], s[(i + 2) % len(s)]
            for p, q in ((a, v), (v, b)):
                punta = a if q is v else b
                asse = (punta - o) / np.hypot(*(punta - o))
                c = (o + asse * np.hypot(*(v - o)) * 1.1) * .6 + v * .4
                giro += [(1 - t) ** 2 * p + 2 * t * (1 - t) * c + t * t * q for t in np.linspace(0, 1, 16)]
        stella, raggio = pieno(giro), pieno(r['sopra'] + r['sotto'][::-1])
        a, b = (np.array(p, float) for p in r['sopra'])
        c, d = (np.array(p, float) for p in r['sotto'])
        ombra = pieno([a + (b - a) * .45, b, b + (d - b) * .27])
        # goccia bianca al centro, con la coda lungo il raggio
        dire = (b + d) / 2 - o
        dire /= np.hypot(*dire)
        lato = np.array([-dire[1], dire[0]])
        tondo = [o + 8.5 * (np.cos(t) * dire + np.sin(t) * lato) for t in np.linspace(.45 * np.pi, 1.55 * np.pi, 24)]
        forme.append((stella | raggio, ombra, pieno(tondo + [o + dire * 58])))
        # fuori dalla palla, attorno al raggio c'è solo il nero del bordo
        largo = cv2.dilate(raggio.astype(np.uint8), disco(18 * SCALA)) > 0
        et[largo & r['fuori'](xx, yy) & (et != FUORI) & ~gialli] = 0
        vicino = cv2.dilate((stella | raggio).astype(np.uint8), disco(24 * SCALA)) > 0
        zona |= vicino
    # via le pennellate vecchie: il disegno della palla le ricopre dal più vicino
    via = cv2.dilate((gialli & zona).astype(np.uint8), disco(4)) > 0
    buono = ~via & ~gialli
    _, idx = cv2.distanceTransformWithLabels((~buono).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    tab = np.zeros(idx.max() + 1, np.uint8)
    tab[idx[buono]] = et[buono]
    et[via] = tab[idx[via]]
    # la scritta è a tinta unita, senza sfumature grigie attorno
    scritta = gialli & ~zona
    et[scritta] = num['laser']
    orlo = cv2.dilate(scritta.astype(np.uint8), disco(5 * SCALA)) > 0
    et[orlo & np.isin(et, [i for idl, i in num.items() if idl.startswith(('shell', 'steel'))])] = 0
    for sagoma, ombra, goccia in forme:
        et[sagoma] = num['laser']
        et[ombra] = num['laser-amber']
        et[goccia] = num['white']

def curve(m):
    # coordinate relative in decimi di pixel: pesano molto meno delle assolute
    t = lambda p: (round(p.x / SCALA * 10), round(p.y / SCALA * 10))
    def scrivi(punti, da):
        s = ''
        for p in punti:
            for a, b in zip(p, da):
                v = f'{(a - b) / 10:g}'
                s += v if not s or v[0] == '-' else ' ' + v
        return s
    pezzi = []
    # potracer legge gli array al negativo: True è il fondo
    for c in potrace.Bitmap(~m).trace(turdsize=MINIMA, alphamax=1.0, opttolerance=.5):
        qui = t(c.start_point)
        s = 'M' + scrivi([qui], (0, 0))
        for g in c.segments:
            fine = t(g.end_point)
            if g.is_corner:
                s += 'l' + scrivi([t(g.c)], qui) + 'l' + scrivi([fine], t(g.c))
            else:
                s += 'c' + scrivi([t(g.c1), t(g.c2), fine], qui)
            qui = fine
        pezzi.append(s + 'z')
    return ''.join(pezzi)

if __name__ == '__main__':
    cv2.setNumThreads(1)
    with Pool(4) as p: p.map(traccia, sys.argv[1:] or list(LOGHI), chunksize=1)
