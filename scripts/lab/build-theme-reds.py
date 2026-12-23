#!/usr/bin/env python3
"""
I temi speciali cambiano `--accent-red`, l'accento del sito (argento ai
playoff, oro al Super Bowl, arancio a Thanksgiving...). Ma in main.css quel
token fa DUE mestieri: è l'accento, ed è anche il rosso che vuol dire "male" —
in calo, sconfitta, infortunato, live. Su 288 regole che lo usano, circa 128
sono di questo secondo tipo: con l'accento d'argento un −12 si leggerebbe come
un dato neutro.

Questo script le trova (dal NOME del selettore: down, bad, neg, loss, live,
injury, --L...) e scrive css/home-themes-reds.css: le stesse regole, sotto
`html[class*="tema-"]`, con `var(--th-bad)` — un rosso vero — al posto
dell'accento. Si rilancia quando main.css cambia:

    python3 scripts/lab/build-theme-reds.py

Quando i temi passano nel sito, la soluzione pulita è un token apposta in
main.css (`--accent-bad`) usato da quelle regole; questo file è il ponte.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'css' / 'main.css'
OUT = ROOT / 'css' / 'home-themes-reds.css'
PRE = 'html[class*="tema-"]'

# parole che nel nome di un selettore dicono "qui il rosso significa male";
# si cercano come parola intera o dopo un trattino ("dropdown" non conta)
SEMANTICO = re.compile(
    r'(?:^|[-_.\s:])(down|bad|neg|negative|loss|lost|lose|live|error|danger|minus|fail|'
    r'injur\w*|injury|out|redzone|red-zone|worse|drop|cut|dead|alert|warn|giu|meno|injdot|L)(?:$|[-_.\s:\[)>+~,])')


def prefissa(sel):
    out = []
    for parte in sel.split(','):
        p = parte.strip()
        if not p:
            continue
        if p.startswith(':root'):
            out.append(PRE + p[len(':root'):])
        elif re.match(r'html\b', p):
            out.append(PRE + p[4:])
        else:
            out.append(f'{PRE} {p}')
    return ',\n'.join(out)


def blocchi(testo):
    """(prelude, corpo) per ogni blocco al primo livello, con le graffe annidate."""
    i, n = 0, len(testo)
    while i < n:
        a = testo.find('{', i)
        if a < 0:
            return
        prelude = testo[i:a]
        prelude = re.sub(r'/\*.*?\*/', '', prelude, flags=re.S).strip()
        prof, j = 1, a + 1
        while j < n and prof:
            if testo[j] == '{':
                prof += 1
            elif testo[j] == '}':
                prof -= 1
            j += 1
        yield prelude, testo[a + 1:j - 1]
        i = j


def regole(testo):
    righe = []
    for prelude, corpo in blocchi(testo):
        if prelude.startswith('@media') or prelude.startswith('@supports') or prelude.startswith('@container'):
            dentro = regole(corpo)
            if dentro:
                righe.append(f'{prelude} {{\n' + '\n'.join('    ' + r.replace('\n', '\n    ') for r in dentro) + '\n}')
            continue
        if prelude.startswith('@'):
            continue
        if 'var(--accent-red' not in corpo or not SEMANTICO.search(prelude):
            continue
        decl = [d.strip() for d in re.sub(r'/\*.*?\*/', '', corpo, flags=re.S).split(';')]
        decl = [re.sub(r'var\(--accent-red(?:,[^)]*)?\)', 'var(--th-bad)', d) for d in decl if 'var(--accent-red' in d]
        if decl:
            righe.append(prefissa(prelude) + ' { ' + '; '.join(decl) + '; }')
    return righe


def main():
    out = regole(re.sub(r'/\*.*?\*/', '', SRC.read_text(), flags=re.S))
    testa = (
        '/*\n'
        ' * GENERATO da scripts/lab/build-theme-reds.py — non modificare a mano.\n'
        ' * Le regole di main.css in cui --accent-red vuol dire "male" (in calo,\n'
        ' * sconfitta, infortunato, live): coi temi speciali l\'accento cambia\n'
        ' * colore, queste restano rosse (--th-bad, in home-themes.css).\n'
        ' */\n\n'
    )
    OUT.write_text(testa + '\n'.join(out) + '\n')
    print(f'{len(out)} regole → {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
