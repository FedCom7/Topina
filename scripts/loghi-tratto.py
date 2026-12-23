"""I loghi delle squadre ridotti a disegno al tratto, per le filigrane dei recap di
semifinale e Super Bowl (js/sections/playoff-recap.js).

    python scripts/loghi-tratto.py

Da `Team Logo/team_{k}.svg` a `images/filigrana/{k}.webp`: solo il
canale alfa conta (contorno della sagoma e linee interne), il colore lo mette il
CSS usando il file come maschera. Va rilanciato dopo scripts/logos/trace-logos.py.
Servono Pillow, numpy e node (l'SVG lo disegna @resvg/resvg-js).
"""
import io, os, re, subprocess
import numpy as np
from PIL import Image, ImageFilter

LATO = 640
os.makedirs('images/filigrana', exist_ok=True)

DISEGNA = '''
const { Resvg } = require('@resvg/resvg-js');
const svg = require('fs').readFileSync(0, 'utf8');
process.stdout.write(new Resvg(svg).render().asPng());
'''

def logo(k):
    svg = open(f'Team Logo/team_{k}.svg').read()
    # senza il filo grigio esterno, che farebbe un secondo contorno
    svg = re.sub(r'<g id="edge".*?</g>\n', '', svg)
    png = subprocess.run(['node', '-e', DISEGNA], input=svg.encode(), stdout=subprocess.PIPE, check=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')

for k in ('capi', 'lasers', 'oscurus', 'sommo'):
    im = logo(k)
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())
    q = (LATO - 80) / max(im.size)     # il margine e' lo spazio fra un logo e l'altro nelle file
    im = im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)
    tela = Image.new('RGBA', (LATO, LATO))
    tela.paste(im, ((LATO - im.width) // 2, (LATO - im.height) // 2))
    a = tela.getchannel('A').filter(ImageFilter.GaussianBlur(2))
    fondo = Image.new('RGBA', tela.size, (0, 0, 0, 255))
    fondo.alpha_composite(tela)
    # poche tinte piatte, senza le sfumature: dove cambia la tinta passa una linea
    img = fondo.convert('RGB').filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(2.2))
    v = np.asarray(img, float)
    def bordo(c):
        gy, gx = np.gradient(c)
        return np.hypot(gx, gy)
    dentro = np.max([bordo(v[..., i]) for i in range(3)], axis=0)
    sagoma = bordo(np.asarray(a, float))
    linee = np.clip((dentro - 7) / 12, 0, 1) * 0.8
    orlo = np.clip((sagoma - 8) / 14, 0, 1)
    alfa = np.maximum(linee * (np.asarray(a) > 90), orlo)
    out = np.zeros((LATO, LATO, 4), np.uint8)
    out[..., :3] = 255
    out[..., 3] = (alfa * 255).astype(np.uint8)
    out = Image.fromarray(out).filter(ImageFilter.GaussianBlur(0.6))
    out.save(f'images/filigrana/{k}.webp', quality=80, alpha_quality=80, method=6)
    print(k, os.path.getsize(f'images/filigrana/{k}.webp') // 1024, 'KB')
