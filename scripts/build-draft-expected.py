"""Quanto rende in media ogni scelta del draft, per la linea dell'atteso di
"Draft: Value per Pick" in Analysis -> data/model/draft_expected.json

TUTTI i punti fatti nella rosa di chi l'ha scelto, titolare o panchina, a
giornata, sulle stagioni chiuse (dalla prima fino a quella prima dell'ultimo
file). Deve contare gli stessi punti che il grafico mostra (`punti` in
js/ui/draft-value.js), o la linea starebbe su un'altra scala. La media per numero di scelta si liscia sui vicini (28 casi per
giro sono pochi: il 4o giro renderebbe piu' del 3o) e poi si obbliga a non
risalire mai.

Niente rete. Si rilancia a mano a fine stagione:  py scripts/build-draft-expected.py
"""
import glob
import json
import math
import os
import re

QUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
LARGHEZZA = 6      # scelte di raggio della media (gaussiana)


def anno(p):
    return int(re.search(r'(\d{4})', os.path.basename(p)).group(1))


def leggi(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def stagione(y):
    """[(scelta, punti a giornata)] di una stagione."""
    weeks = leggi(os.path.join(QUI, 'fantasy', f'fantasy_data_{y}.json'))['weeks']
    weeks = weeks.values() if isinstance(weeks, dict) else weeks
    punti, giocate = {}, 0
    for w in weeks:
        lati = [m.get(t) for m in (w or {}).get('matchups') or [] for t in ('team1', 'team2')]
        lati = [t for t in lati if t]
        if not any(float(t.get('score') or 0) > 0 for t in lati):
            continue
        giocate += 1
        for t in lati:
            for p in (t.get('starters') or []) + (t.get('bench') or []):
                k = (t['name'].lower(), p['name'])
                punti[k] = punti.get(k, 0) + float(p.get('fantasy_points') or 0)
    draft = leggi(os.path.join(QUI, 'draft', f'draft_data_{y}.json'))
    out, agganciati = [], 0
    for squadra, scelte in (draft.get('teams') or draft).items():
        for s in scelte:
            v = punti.get((squadra.lower(), s['name']))
            agganciati += v is not None
            out.append((int(s['pick']), (v or 0) / giocate))
    return out, giocate, agganciati


def main():
    anni = sorted(anno(p) for p in glob.glob(os.path.join(QUI, 'draft', 'draft_data_*.json')))[:-1]
    casi = []
    for y in anni:
        s, giocate, agg = stagione(y)
        print(y, 'giornate', giocate, 'scelte', len(s), 'mai in rosa', len(s) - agg)
        casi += s
    ultima = max(q for q, _ in casi)
    liscia = []
    for q in range(1, ultima + 1):
        pesi = [(math.exp(-((x - q) / LARGHEZZA) ** 2 / 2), v) for x, v in casi]
        liscia.append(sum(p * v for p, v in pesi) / sum(p for p, _ in pesi))
    # mai in salita: si fondono i tratti che lo farebbero (pool adjacent violators)
    blocchi = []
    for v in liscia:
        blocchi.append([v, 1])
        while len(blocchi) > 1 and blocchi[-2][0] < blocchi[-1][0]:
            (a, n), (b, m) = blocchi[-2], blocchi[-1]
            blocchi[-2:] = [[(a * n + b * m) / (n + m), n + m]]
    curva = [round(v, 3) for v, n in blocchi for _ in range(n)]
    out = os.path.join(QUI, 'model', 'draft_expected.json')
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'from': anni[0], 'to': anni[-1], 'picks': len(casi), 'perWeek': curva}, f, separators=(',', ':'))
    print('atteso su 17 giornate, per giro:', [round(v * 17) for v in curva[1::4]])


if __name__ == '__main__':
    main()
