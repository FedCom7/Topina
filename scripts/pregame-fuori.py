"""
Prepara le immagini dello stadio visto dall'elicottero (js/ui/sb-stadio-alto.js)
dalla foto aerea gia' nel repo:

  python3 scripts/pregame-fuori.py

Da images/pregame/stadio.jpg (vedi pregame-photos.py) esce:
  images/pregame/fuori.jpg   quello che c'e' INTORNO allo stadio. Lo stadio
                             della foto finisce sotto quello disegnato; la
                             tribuna stampa, che sporge in basso, e' coperta
                             con la fascia di sopra girata; i bordi sono
                             allungati a specchio
"""
import numpy as np
from PIL import Image, ImageFilter

D = 'images/pregame/'
im = Image.open(D + 'stadio.jpg').convert('RGB')
a = np.asarray(im).astype(np.float32)
H, W, _ = a.shape
CX, CY = 1516, 865          # il centro dell'ovale nella foto

# la fascia bassa: la meta' alta girata di 180 gradi attorno al centro, sfumata
g = np.zeros_like(a)
yy, xx = np.mgrid[0:H, 0:W]
sy = np.clip(2 * CY - yy, 0, H - 1); sx = np.clip(2 * CX - xx, 0, W - 1)
g = a[sy, sx]
f = np.clip((yy - 1290) / 60, 0, 1) * np.clip((960 - np.abs(xx - CX)) / 160, 0, 1)
a = a * (1 - f[..., None]) + g * f[..., None]

# margini a specchio
MX, MY = 130, 110     # poco: di piu' tornerebbe a vedersi lo stadio, riflesso
a = np.pad(a, ((MY, MY), (MX, MX), (0, 0)), mode='reflect')
H2, W2, _ = a.shape
# sotto lo stadio disegnato non si vede niente: nero, il file dimagrisce
yy, xx = np.mgrid[0:H2, 0:W2]
q = ((xx - MX - CX) / 800) ** 2 + ((yy - MY - CY) / 600) ** 2
a[q < 1] = 12
fuori = Image.fromarray(a.clip(0, 255).astype(np.uint8))
fuori = fuori.resize((2640, round(2640 * H2 / W2)), Image.LANCZOS)
fuori.save(D + 'fuori.jpg', quality=80, optimize=True, progressive=True)
print('fuori', fuori.size, 'centro', (MX + CX) / W2, (MY + CY) / H2, 'px foto', W2, H2)
