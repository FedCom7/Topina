#!/usr/bin/env python3
"""Filigrane delle card della home: contorno sottile riempito di righe
ondulate, come sulle banconote. Scrive images/filigrana-card/<nome>.svg, usati come
maschera da css/home-cards-lab.css (il colore lo mette il CSS).
Uso: python3 scripts/lab/build-filigrana.py"""
import math, pathlib

def stella(cx, cy, R, r=None, n=5):
    r = r or R * .42
    p = [(cx + (R if i % 2 == 0 else r) * math.sin(math.pi * i / n), cy - (R if i % 2 == 0 else r) * math.cos(math.pi * i / n)) for i in range(2 * n)]
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + 'Z'
def cerchio(x, y, r): return f'M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0Z'
def fiocco():
    s = ''
    for k in range(6):
        a = math.radians(60 * k); u = lambda d, l=0: (100 + d*math.sin(a) + l*math.cos(a), 100 - d*math.cos(a) + l*math.sin(a))
        q = lambda *t: ' '.join(f'{v:.1f}' for v in u(*t))
        s += f'M100 100L{q(90)}M{q(40)}L{q(58,18)}M{q(40)}L{q(58,-18)}M{q(62)}L{q(80,18)}M{q(62)}L{q(80,-18)}'
    return s

# nome: (sagome piene di righe, solo tratto)
D = {
 'trofeo': (['M100 8C132 14 146 44 136 72C126 92 108 98 92 94C66 84 58 54 70 30C78 14 90 8 100 8Z', 'M88 96L112 96L122 150L146 190L54 190L78 150Z'], ['M96 22L108 80', 'M92 40L108 37M95 52L111 49M98 64L114 61']),
 'corona': (['M24 150L12 58L62 98L100 30L138 98L188 58L176 150Z', 'M26 160H174V178H26Z'], [cerchio(100, 22, 7), cerchio(10, 50, 6), cerchio(190, 50, 6)]),
 'medaglia': (['M62 8H94L112 66L84 76Z', 'M138 8H106L96 40L112 74L122 70Z', cerchio(100, 130, 58)], [cerchio(100, 130, 48), stella(100, 130, 34)]),
 'palla': (['M12 100C40 40 160 40 188 100C160 160 40 160 12 100Z'], ['M64 100H136', 'M76 90V110M88 90V110M100 90V110M112 90V110M124 90V110', 'M40 68Q54 100 40 132M160 68Q146 100 160 132']),
 'fiocco': ([], [fiocco()]),
 'fulmine': (['M118 6L40 112H92L78 194L162 78H108Z'], []),
 'calendario': (['M18 34H182V66H18Z'], ['M18 34H182V184H18Z', 'M18 106H182M18 145H182M59 66V184M100 66V184M141 66V184', 'M54 18V46M146 18V46', 'M68 116L91 135M91 116L68 135M109 155L132 174M132 155L109 174']),
 'schema': ([], [cerchio(40, 150, 16), cerchio(100, 150, 16), cerchio(160, 150, 16), 'M28 72L52 96M52 72L28 96M148 72L172 96M172 72L148 96', 'M100 132V84Q100 50 134 40L160 32M146 22L162 31L152 47', 'M12 118H188']),
 'fiamma': (['M104 6C112 46 160 66 160 124C160 164 134 192 100 192C66 192 40 164 40 126C40 98 56 82 66 62C72 78 78 84 86 86C80 54 88 26 104 6Z'], ['M102 104C108 126 128 132 128 156C128 174 116 184 100 184C84 184 72 174 72 156C72 138 92 130 102 104Z']),
 'porta': (['M94 122H106V194H94Z'], ['M30 8V104Q30 122 48 122H152Q170 122 170 104V8', 'M42 8V100Q42 110 52 110H148Q158 110 158 100V8', 'M30 8H42M158 8H170']),
 'campo': (['M46 40H154L192 170H8Z'], ['M42 54H158M37 72H163M31 93H169M23 117H177M15 144H185', 'M100 40V170']),
 'scambio': (['M14 62H138V34L188 78L138 122V94H14Z'], ['M186 138H62V110L12 154L62 198V170H186Z']),
 'casco': (['M18 112C14 54 56 18 106 18C156 18 184 54 184 92L122 100C112 102 110 112 114 124L122 152C96 166 40 168 28 148Z'], ['M118 122H192L182 172H134L122 142', 'M126 146H187M158 122V172', cerchio(92, 112, 9), 'M70 22C54 60 52 110 62 158']),
 'lavagna': (['M70 12H130V38H70Z'], ['M30 26H70M130 26H170V190H30V26', 'M50 66L66 82M66 66L50 82M50 104L66 120M66 104L50 120', cerchio(58, 154, 9), 'M84 74H150M84 112H150M84 154H126']),
 'strati': (['M100 16L188 62L100 108L12 62Z'], ['M12 96L100 142L188 96', 'M12 130L100 176L188 130']),
 'maglia': (['M66 14L22 34L4 84L38 96L46 78V190H154V78L162 96L196 84L178 34L134 14C126 34 74 34 66 14Z'], ['M84 92L104 78V158M84 158H124', 'M8 74L42 86M192 74L158 86']),
 'stella': ([stella(100, 106, 96)], [stella(100, 106, 58)]),
 'tempio': (['M100 14L190 66H10Z', 'M10 176H190V192H10Z'], ['M22 78H178', 'M30 78V176M46 78V176M70 78V176M86 78V176M114 78V176M130 78V176M154 78V176M170 78V176', stella(100, 47, 14)]),
}
onde = ''.join('M-10 %.1f' % y + ''.join(f'q12.5 -5 25 0t25 0' for _ in range(5)) for y in [i * 5.5 for i in range(38)])
out = pathlib.Path(__file__).resolve().parents[2] / 'images/filigrana-card'; out.mkdir(parents=True, exist_ok=True)
for n, (pieni, tratti) in D.items():
    clip = ''.join(f'<path d="{d}"/>' for d in pieni)
    s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 208 208" width="416" height="416" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">'
    if pieni: s += f'<clipPath id="c">{clip}</clipPath><path clip-path="url(#c)" stroke-width="1.5" d="{onde}"/>'
    s += f'<path stroke-width="2.6" d="{"".join(pieni + tratti)}"/></svg>'
    (out / f'{n}.svg').write_text(s)
    # a gesso: solo i contorni, per le carte dello stile Hub
    (out / f'gesso-{n}.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 208 208" width="416" height="416" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">'
        f'<path stroke-width="4" d="{"".join(pieni + tratti)}"/></svg>')
print(len(D), 'filigrane in', out)
