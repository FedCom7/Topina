"""Chi si e' ritirato davvero, fra i giocatori che la lega puo' eleggere nella Hall of Fame.

    python scripts/espn/build_retired.py   ->  data/model/retired.json

Uno svincolato NON e' un ritirato. Contano:
  - lo stato "inactive" di ESPN;
  - gli annunci ufficiali che ESPN registra in ritardo (ANNUNCI, con la fonte: a mano);
  - chi e' fuori da ogni rosa NFL (practice squad comprese) da FUORI_ROSA stagioni intere,
    anche senza annuncio (deciso con l'utente, 2026-12-24: Dalvin Cook).

`year` e' la prima classe che puo' votarlo. Una classe si elegge a inizio stagione: chi
compare dopo vale dalla successiva (`classe`), se no cambierebbe un eletto gia' mostrato.
Chi torna a giocare prende `back`, la classe da cui non e' piu' votabile: se era gia'
eletto resta. Se ESPN non risponde per un giocatore resta quello che c'era.

Senza file (la prima volta) gli anni sono quelli veri del ritiro e la stagione in corso
conta come intera: cosi' e' nata la classe 2026. NON cancellare il file per rifarlo.
"""
import csv
import datetime
import io
import json
import pathlib
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

RADICE = pathlib.Path(__file__).resolve().parents[2]
FUORI = RADICE / "data/model/retired.json"
ANAGRAFE = "https://github.com/nflverse/nflverse-data/releases/download/players/players.csv"
ATLETA = "https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/athletes/{}"
RUOLI = ("QB", "RB", "WR", "TE", "K", "DEF")   # il resto sono posti in formazione (W/R/T, BN...)
FUORI_ROSA = 2
MIN_STAGIONI = 3   # come MIN_SEASONS in js/data/hall-of-fame.js
ANNUNCI = {
    "julio jones": (2025, "https://www.nfl.com/news/wr-julio-jones-retires-following-13-seasons-seven-pro-bowl-selections"),
    "russell wilson": (2026, "https://www.espn.com/nfl/story/_/id/48960076/russell-wilson-confirms-retiring-nfl-joining-cbs"),
}


def chiave(nome):
    """Uguale a `chiaveNome` di js/data/depth-usage.js."""
    n = re.sub(r"[.,'’]", "", (nome or "").lower())
    return re.sub(r"\s+", " ", re.sub(r"\s+(jr|sr|ii|iii|iv|v)$", "", n)).strip()


def leggi(url):
    r = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(r, timeout=30).read().decode("utf-8")


def della_lega():
    """chiave -> {nome, ruolo, stagioni} dalle rose di tutte le giornate."""
    chi = {}

    def scorri(o, anno):
        if isinstance(o, dict):
            if o.get("name") and o.get("nfl_team") and o.get("position"):
                g = chi.setdefault(chiave(o["name"]), {"anni": set()})
                g.update(nome=o["name"], ruolo=o["position"] if o["position"] in RUOLI else g.get("ruolo"))
                g["anni"].add(anno)
            for v in o.values():
                scorri(v, anno)
        elif isinstance(o, list):
            for v in o:
                scorri(v, anno)

    for p in sorted((RADICE / "data/fantasy").glob("fantasy_data_*.json")):
        scorri(json.loads(p.read_text(encoding="utf-8")).get("weeks"), int(p.stem[-4:]))
    return {k: g for k, g in chi.items() if g["ruolo"] != "DEF" and len(g["anni"]) >= MIN_STAGIONI}


def main():
    giorno = datetime.date.today()
    oggi = giorno.year
    classe = oggi + (giorno.month >= 9)               # la prossima ancora da eleggere
    prima = json.loads(FUORI.read_text(encoding="utf-8"))["players"] if FUORI.exists() else None
    # l'ultima stagione NFL finita: quella di un anno e' chiusa dal febbraio dopo
    finita = oggi if prima is None else oggi - (1 if giorno.month >= 2 else 2)
    lega, schede = della_lega(), {}
    for r in csv.DictReader(io.StringIO(leggi(ANAGRAFE))):
        k, ultima = chiave(r["display_name"]), int(r["last_season"] or 0)
        g = lega.get(k)
        if g and r["espn_id"] and r["position"] == g["ruolo"] and ultima >= max(g["anni"]) - 1:
            if k not in schede or ultima > schede[k][1]:
                schede[k] = (r["espn_id"], ultima)

    def stato(k):
        try:
            return k, json.loads(leggi(ATLETA.format(schede[k][0])))["status"]["type"]
        except Exception as e:  # un giocatore che non risponde non ferma gli altri
            print("  !", lega[k]["nome"], e)
            return k, None

    fuori = {}
    with ThreadPoolExecutor(6) as t:
        for k, s in t.map(stato, schede):
            vecchio = (prima or {}).get(k)
            gioca, ultima, nome = s in ("active", "practice-squad"), schede[k][1], lega[k]["nome"]
            if vecchio and s is None:
                fuori[k] = vecchio
            elif vecchio and gioca:
                fuori[k] = {"back": classe, **vecchio}
            elif vecchio and vecchio.get("back", classe) < classe:   # tornato, e poi fermo di nuovo
                fuori[k] = {"name": nome, "year": classe, "source": vecchio["source"]}
            elif vecchio:   # un rientro mai contato in una classe si dimentica
                fuori[k] = {c: v for c, v in vecchio.items() if c != "back"}
            elif k in ANNUNCI and not gioca:
                fuori[k] = {"name": nome, "year": ANNUNCI[k][0], "source": ANNUNCI[k][1]}
            elif s == "inactive":
                fuori[k] = {"name": nome, "year": classe if prima is not None else min(oggi, ultima + 1), "source": "espn"}
            elif s and not gioca and ultima + FUORI_ROSA <= finita:
                fuori[k] = {"name": nome, "year": classe if prima is not None else ultima + FUORI_ROSA, "source": f"last NFL roster {ultima}"}
    senza = sorted(lega[k]["nome"] for k in lega if k not in schede)
    print(f"{len(lega)} giocatori, {len(fuori)} ritirati" + (f", senza scheda ESPN: {', '.join(senza)}" if senza else ""))
    FUORI.write_text(json.dumps({"generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                                 "players": dict(sorted(fuori.items()))}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
