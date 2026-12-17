"""Quanto rende di solito ogni scelta del draft, per la linea dell'atteso di
"Draft: Value per Pick" in Analysis -> data/model/draft_expected.json

Stagioni chiuse, dalla prima fino a quella prima dell'ultimo file. Contano i
punti fatti in una rosa della lega, di chiunque sia, e le ultime ATTESA settimane
da svincolato prima che qualcuno lo riprenda; dopo il taglio definitivo niente
(deciso con l'utente, 2026-12-17). E' la stessa regola di `puntiDaSvincolato` in
js/sections/analysis.js: cambiando una va cambiata l'altra.

Niente medie riportate a un numero di giornate (chiesto dall'utente): di ogni
scelta si scrivono i punti VERI che aveva dopo la giornata 1, 2, 3… (`punti`, una
lista), e c'e' una linea per ogni giornata (`atteso`). Il grafico di una stagione
alla W14 usa la linea e i punti della W14. Dopo la giornata n la regola vede solo
le giornate fino a n: chi sara' ripreso alla W15 alla W14 e' ancora svincolato,
come succede a chi guarda la stagione in corso.

Le settimane da svincolato: QB/RB/WR/TE da data/nfl/unrostered_scores_{Y}.json;
kicker, difese e chi non e' mai stato in nessuna rosa dai tabellini Sleeper, col
regolamento letto da league-rules.js e scoring.js. Il giro stampa di quanto
Sleeper si scosta dai punti veri della lega sulle settimane che hanno tutti e due.

E' la MEDIANA, non la media (deciso con l'utente): meta' delle scelte fatte li'
ha reso di piu', meta' di meno, e un Keenan Allen 2023 al 13o giro non alza la linea per
tutti. Ogni numero di scelta ha solo sette casi, quindi la mediana si fa anche
sui vicini, pesati per distanza; poi si liscia (una mediana va a gradini) e si
obbliga a non risalire mai.

Nel file vanno anche le scelte una per una (`scelte`): il grafico le mostra
quando si accende un ruolo.

Si rilancia a mano a fine stagione:  py scripts/build-draft-expected.py
"""
import glob
import json
import math
import os
import re
import unicodedata
import urllib.request

QUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
LARGHEZZA = 6      # scelte di raggio della mediana (pesi gaussiani)
ATTESA = 4         # settimane da svincolato che contano, prima del ritorno
LISCIO = 2.5       # e della lisciatura dei suoi gradini


def anno(p):
    return int(re.search(r'(\d{4})', os.path.basename(p)).group(1))


def leggi(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def chiave(nome):
    """Sole lettere, senza il suffisso, come in unrostered_scores."""
    n = unicodedata.normalize('NFKD', nome.lower())
    return re.sub(r'[^a-z]', '', re.sub(r'\s+(jr|sr|ii|iii|iv|v)\.?$', '', n))


def regolamento():
    """Coefficienti e nomi Sleeper dai file del sito: qui non se ne tiene una copia."""
    js = lambda f: open(os.path.join(QUI, '..', 'js', 'data', f), encoding='utf-8').read()
    regole = js('league-rules.js').split('export const SCORING = {')[1]
    valori = {k: float(a) / float(b or 1) for k, a, b in
              re.findall(r'^    (\w+): (-?[\d.]+)(?: / (\d+))?,', regole, re.M)}
    fasce = [(math.inf if a == 'Infinity' else float(a), float(b)) for a, b in
             re.findall(r'\[(\d+|Infinity), (-?\d+)\]', regole.split('def_pts_allowed_tiers: [')[1].split('],\n}')[0])]
    mappa = js('scoring.js').split('const SLEEPER_MAP = {')[1].split('\n};')[0]
    mappa = re.sub(r'//.*', '', mappa)
    return {k: valori[v] for k, v in re.findall(r"(\w+): '(\w+)'", mappa)}, fasce


COEFF, FASCE = regolamento()


def sleeper(y, w):
    """{(chiave, ruolo): punti di lega} di una giornata, per chi ha giocato."""
    url = f'https://api.sleeper.com/stats/nfl/{y}/{w}?season_type=regular' + ''.join(
        f'&position[]={r}' for r in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF'))
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'python-script'}), timeout=60) as r:
        righe = json.load(r)
    out = {}
    for e in righe:
        s, g = e.get('stats') or {}, e['player']
        if not s.get('gp'):
            continue
        p = sum(float(s.get(k) or 0) * c for k, c in COEFF.items())
        if g['position'] == 'DEF':
            p += next(v for m, v in FASCE if float(s.get('pts_allow') or 0) <= m)
        out[(chiave(f"{g['first_name']} {g['last_name']}"), g['position'])] = round(p, 2)
    return out


def stagione(y):
    """Le scelte di una stagione coi loro punti, e le giornate giocate."""
    weeks = leggi(os.path.join(QUI, 'fantasy', f'fantasy_data_{y}.json'))['weeks']
    titolare, giocate, in_rosa = {}, [], {}
    for n, w in weeks.items() if isinstance(weeks, dict) else enumerate(weeks):
        lati = [m.get(t) for m in (w or {}).get('matchups') or [] for t in ('team1', 'team2')]
        lati = [t for t in lati if t]
        if not any(float(t.get('score') or 0) > 0 for t in lati):
            continue
        giocate.append(int(n))
        for t in lati:
            for p in t.get('starters') or []:
                k = (t['name'].lower(), chiave(p['name']))
                titolare[k] = titolare.get(k, 0) + 1
            for p in (t.get('starters') or []) + (t.get('bench') or []):
                in_rosa.setdefault(chiave(p['name']), {})[int(n)] = float(p.get('fantasy_points') or 0)
    draft = leggi(os.path.join(QUI, 'draft', f'draft_data_{y}.json'))
    liberi = leggi(os.path.join(QUI, 'nfl', f'unrostered_scores_{y}.json'))['players']
    tabellini = {n: sleeper(y, n) for n in giocate}
    out, scarti, vuoti = [], [], []
    for squadra, scelte in (draft.get('teams') or draft).items():
        for s in scelte:
            k = (squadra.lower(), chiave(s['name']))
            sue, c = in_rosa.get(k[1], {}), (chiave(s['name']), s['position'])
            if s['position'] in ('K', 'DEF') or not sue:
                fuori = {n: t[c] for n, t in tabellini.items() if c in t}
                scarti += [abs(fuori[n] - v) for n, v in sue.items() if n in fuori]
                if not fuori:
                    vuoti.append(s['name'])
            else:
                # i file delle stagioni vecchie hanno ancora la chiave col suffisso
                voci = liberi.get(c[0]) or liberi.get(re.sub(r'[^a-z]', '', s['name'].lower())) or []
                fuori = {g['week']: g['pts'] for g in voci}
            corsa = []
            for oggi in sorted(giocate):
                tot = 0
                for n in giocate:
                    if n > oggi:
                        continue
                    if n in sue:
                        tot += sue[n]
                    elif any(n < r <= min(n + ATTESA, oggi) for r in sue):
                        tot += fuori.get(n, 0)
                corsa.append(round(tot, 1))
            senza = sum(v for n, v in fuori.items() if n in giocate and n not in sue) + sum(sue.values()) - corsa[-1]
            out.append({'anno': y, 'pick': int(s['pick']), 'nome': s['name'], 'ruolo': s['position'], 'squadra': squadra,
                        'titolare': titolare.get(k, 0), 'esclusi': round(senza, 1), 'punti': corsa})
    print(y, 'giornate', len(giocate), 'scelte', len(out), 'punti', round(sum(s['punti'][-1] for s in out)),
          'non contati', round(sum(s['esclusi'] for s in out)),
          f'- K/DEF Sleeper contro lega: {len(scarti)} settimane, uguali {sum(x < 0.05 for x in scarti)}, scarto medio {sum(scarti) / len(scarti):.2f}',
          'senza tabellino:', vuoti)
    return out


def mediana_pesata(q, casi):
    v = sorted((v, math.exp(-((x - q) / LARGHEZZA) ** 2 / 2)) for x, v in casi)
    meta, corsa = sum(p for _, p in v) / 2, 0
    for valore, p in v:
        corsa += p
        if corsa >= meta:
            return valore


def linea(casi):
    """La curva dell'atteso, una voce per numero di scelta, da [(scelta, punti)]."""
    ultima = max(q for q, _ in casi)
    mediane = [mediana_pesata(q, casi) for q in range(1, ultima + 1)]
    liscia = []
    for q in range(ultima):
        pesi = [math.exp(-((x - q) / LISCIO) ** 2 / 2) for x in range(ultima)]
        liscia.append(sum(p * v for p, v in zip(pesi, mediane)) / sum(pesi))
    # mai in salita: si fondono i tratti che lo farebbero (pool adjacent violators)
    blocchi = []
    for v in liscia:
        blocchi.append([v, 1])
        while len(blocchi) > 1 and blocchi[-2][0] < blocchi[-1][0]:
            (a, n), (b, m) = blocchi[-2], blocchi[-1]
            blocchi[-2:] = [[(a * n + b * m) / (n + m), n + m]]
    return [round(v, 1) for v, n in blocchi for _ in range(n)]


def main():
    anni = sorted(anno(p) for p in glob.glob(os.path.join(QUI, 'draft', 'draft_data_*.json')))[:-1]
    scelte = []
    for y in anni:
        scelte += stagione(y)
    # una stagione piu' corta di n giornate (il 2021 ne ha una in piu') sta ferma al suo totale
    dopo = lambda s, n: s['punti'][min(n, len(s['punti'])) - 1]
    atteso = [linea([(s['pick'], dopo(s, n)) for s in scelte]) for n in range(1, max(len(s['punti']) for s in scelte) + 1)]
    out = os.path.join(QUI, 'model', 'draft_expected.json')
    campi = ['anno', 'pick', 'nome', 'ruolo', 'squadra', 'titolare', 'esclusi', 'punti']
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'from': anni[0], 'to': anni[-1], 'atteso': atteso, 'campi': campi,
                   'scelte': [[s[c] for c in campi] for s in scelte]}, f, separators=(',', ':'), ensure_ascii=False)
    for n in (4, 14, 17):
        print(f'dopo {n} giornate, sopra la linea', sum(dopo(s, n) >= atteso[n - 1][s['pick'] - 1] for s in scelte), 'su', len(scelte),
              '- atteso per giro:', [round(v) for v in atteso[n - 1][1::4]])
    for r in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF'):
        d = sorted(dopo(s, 17) - atteso[16][s['pick'] - 1] for s in scelte if s['ruolo'] == r)
        print(r, 'sopra', sum(x >= 0 for x in d), 'su', len(d), '- scarto mediano', round(d[len(d) // 2]))


if __name__ == '__main__':
    main()
