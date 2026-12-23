"""Il campo della Playoff Picture, dalla foto aerea gia' pulita del pregame.

Scrive in images/playoff/ il campo ritagliato (bordo bianco, end zone scure) e
la sua LUCE: un grigio dove l'erba sta a meta' e le righe sono chiare. Il sito la
stende sul colore di una squadra (background-blend-mode: hard-light) e ne esce
vernice sull'erba. Versioni orizzontale e verticale. Lanciare: py scripts/playoff-field.py
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

R = Path(__file__).resolve().parent.parent / 'images'
OUT = R / 'playoff'; OUT.mkdir(exist_ok=True)
# le stesse misure di FOTO.campo in sb-pregame.js, piu' il margine del bordo
X0, X1, Y0, Y1, MX, MY = 181.5, 2066, 227, 1054, 26, 22
box = (int(X0 - MX), Y0 - MY, int(X1 + MX), Y1 + MY)

im = Image.open(R / 'pregame/campo.jpg').convert('RGB')
a = np.asarray(im).astype(float)
# via righe e ombre delle persone: resta l'erba (mediana larga piu' la sua grana);
# le righe si ridisegnano pulite, con le fasce del taglio ogni 5 yard
rng = np.random.default_rng(7)
m = np.asarray(im.resize((750, 427)).filter(ImageFilter.MedianFilter(17)).filter(ImageFilter.GaussianBlur(5)).resize(im.size, Image.BILINEAR)).astype(float)
gr = a - m
strano = np.asarray(Image.fromarray((np.abs(gr.mean(2)) > 11).astype('uint8') * 255).filter(ImageFilter.MaxFilter(5))) > 0
a = m + np.where(strano[..., None], rng.normal(0, 4, gr.shape[:2])[..., None], gr)
GO, YD = (338, 1911), 1573 / 100
righe = Image.new('L', im.size, 0); pen = ImageDraw.Draw(righe)
for n in range(101):
    x = GO[0] + n * YD
    if n % 5 == 0 and 0 < n < 100: pen.rectangle((x - 2, Y0, x + 1.5, Y1), fill=255)
    elif n % 5:
        for y in (Y0 + 6, 531, 734, Y1 - 20): pen.rectangle((x - 1, y, x + 1, y + 14), fill=235)
righe = np.asarray(righe.filter(ImageFilter.GaussianBlur(.8))).astype(float) / 255
fasce = np.where(((np.arange(im.width) - GO[0]) // (5 * YD)) % 2 == 0, 1.055, .945)[None, :, None]
a = a * fasce
g = a @ [.3, .59, .11]

campo = a.copy()
yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
dentro = (yy > Y0) & (yy < Y1)
ez = dentro & (((xx > X0) & (xx < 334)) | ((xx > 1915) & (xx < X1)))
goal = dentro & (((xx >= 334) & (xx < 341)) | ((xx > 1908) & (xx <= 1915)))
fuori = (yy < Y0) | (yy > Y1) | (xx < X0) | (xx > X1)
# erba piu' ricca, sera: contrasto su, un filo di blu nelle ombre
campo = campo * [.86, 1.02, .92]
s = (1 + rng.normal(0, .05, g.shape))[..., None]
campo = campo * (1 - righe[..., None] * .8) + 235 * righe[..., None] * .8
campo[ez] = (np.array([17, 22, 31]) * s)[ez]
campo[goal] = 232
campo[fuori] = 240
# i riflettori: chiaro in mezzo, scuro agli angoli
d = np.hypot((xx - 1124) / 1000, (yy - 640) / 520)
luci = np.clip(1.24 - .42 * d ** 1.7, .55, 1.24)[..., None]
campo = np.where(fuori[..., None], campo, campo * luci)

# la luce: grana dell'erba attorno a .5, righe a .7
erba = np.median(g[400:880, 500:1700])
l = .5 + (g - erba) / 255 * 1.5
l = np.where(l > .5, .5 + np.minimum((l - .5) * .55, .2), np.maximum(l, .42))
l = l * np.clip(1.1 - .3 * d ** 1.6, .6, 1.1)
l = l + righe * .2

for nome, arr, q in (('campo', campo, 80), ('luce', np.repeat((l * 255)[..., None], 3, 2), 72)):
    h = Image.fromarray(arr.clip(0, 255).astype('uint8')).crop(box)
    h.resize((1720, 780), Image.LANCZOS).save(OUT / f'{nome}-h.webp', quality=q, method=6)
    h.transpose(Image.ROTATE_270).resize((760, 1500), Image.LANCZOS).save(OUT / f'{nome}-v.webp', quality=q, method=6)
