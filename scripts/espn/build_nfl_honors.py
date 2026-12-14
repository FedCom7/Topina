"""Albo d'oro NFL: Super Bowl e premi di fine stagione, solo da ESPN.

Scrive data/nfl/honors.json, letto dalla pagina #nfl-honors dell'NFL Hub.

Fonti (tutte ESPN, decisione dell'utente: niente altre fonti per ora)
---------------------------------------------------------------------
- Premi: core API `seasons/{Y}/awards`. Ci sono dal 1966 (3 premi allora,
  9 dal 2000): Super Bowl MVP, MVP, OPOY, DPOY, OROY, DROY, Comeback, Coach
  of the Year, Walter Payton Man of the Year. Ogni vincitore e' un `$ref` al
  giocatore (o all'allenatore) e uno alla squadra di quella stagione. Negli
  anni vecchi ESPN ha dei buchi — un vincitore senza nome, o senza squadra —
  e si lasciano buchi: la pagina scrive quello che c'e', non lo completa.
  Quando il premio porta l'atleta ma non la squadra, la squadra si prende dal
  profilo stagionale dell'atleta (`seasons/{Y}/athletes/{id}` -> `team`).
  Gli allenatori NO: `seasons/{Y}/teams/{id}/coaches` restituisce quello di
  oggi per qualunque stagione (Dallas 1985 -> Schottenheimer), quindi il
  Coach of the Year resta con la sola squadra. Una cinquantina di premi fino
  al 1991 nell'API sono proprio vuoti (`winners: [{}]`, es. MVP 1976): MVP,
  Man of the Year, OROY e DROY si riempiono dagli elenchi che ESPN pubblica
  sul sito (honors_liste_espn.json, vedi `completa_da_liste`).
- Super Bowl: tabellone `seasontype=3` della stagione, giornata 5 o 4, la
  partita con "Super Bowl" nelle note.
- Playoff (`playoffs`, la playoff picture che si apre dal Super Bowl):
  giornate 1-3 dello stesso tabellone, una riga per partita col turno e la
  conference.
- PRIMA DEL 2000 la richiesta per giornata torna vuota, ma le partite ESPN le
  ha: si chiedono PER MESE (`dates=YYYYMM`, dicembre-febbraio) e si tengono
  quelle con `season.year` = stagione e `season.type` = 3. Lì la giornata non
  c'e' (`week` null) e il turno si legge dalle note ("AFC Playoffs-First
  Round", "-Second Round", "-Championship", "Super Bowl XXV"). Le epoche:
  1966-69 AFL contro NFL (ESPN scrive anche "NFC" per la NFL: si rinomina),
  1970-77 otto squadre (il primo turno e' gia' la Divisional), dal 1978 c'e'
  la Wild Card, il 1982 (sciopero) ha sedici squadre. Gli errori di ESPN
  restano: sigle di oggi su squadre di allora (TEN per gli Oilers), lo stadio
  sbagliato del Super Bowl XVIII, la finale AFC 1970 datata 31 gennaio.

Incrementale: le stagioni chiuse non cambiano, quindi di base si rifanno solo
le stagioni che mancano nel file e le ultime due (quella in corso riceve
Super Bowl e premi a febbraio). `--all` rifa' tutto (~1700 richieste).

Uso:  py -3 scripts/espn/build_nfl_honors.py            # mancanti + ultime due
      py -3 scripts/espn/build_nfl_honors.py 2024 2025  # quelle stagioni
      py -3 scripts/espn/build_nfl_honors.py --all
"""
import concurrent.futures as cf
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "nfl" / "honors.json"
SB = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"
CORE = "https://sports.core.api.espn.com/v2/sports/football/leagues/nfl"
PRIMA = 1966  # stagione del Super Bowl I

# L'ordine in cui la pagina li mostra: il Super Bowl MVP sta col Super Bowl.
ORDINE = ["317", "477", "478", "479", "480", "481", "483", "482", "484"]


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def fetch_safe(url):
    try:
        return fetch(url)
    except (urllib.error.URLError, TimeoutError, ValueError):
        return None


def https(url):
    return (url or "").replace("http://", "https://", 1)


_squadre = {}


def squadra(ref):
    """{abbr, name, logo, color} della squadra di quella stagione (in cache)."""
    if not ref:
        return None
    key = ref.split("?")[0]
    if key not in _squadre:
        t = fetch_safe(https(ref)) or {}
        _squadre[key] = None if not t.get("abbreviation") else {
            "abbr": t["abbreviation"],
            "name": t.get("displayName") or t["abbreviation"],
            "logo": next((l.get("href") for l in t.get("logos") or [] if l.get("href")), None),
            "color": t.get("color") or None,
        }
    return _squadre[key]


def vincitore(w):
    persona = (w.get("athlete") or {}).get("$ref")
    a = fetch_safe(https(persona)) if persona else None
    out = {
        "name": (a or {}).get("displayName") or None,
        # ESPN scrive "-" quando il ruolo non c'e' (allenatori, vecchi giocatori)
        "pos": (((a or {}).get("position") or {}).get("abbreviation") or "").strip("- ") or None,
        "espnId": str(a["id"]) if a and a.get("id") else None,
        "headshot": ((a or {}).get("headshot") or {}).get("href") or None,
        # molti premi ESPN portano solo l'atleta, senza squadra (Khalil Mack
        # DPOY 2016, le squadre poi traslocate): la squadra di quella stagione
        # sta nel profilo stagionale dell'atleta
        "team": squadra((w.get("team") or {}).get("$ref") or ((a or {}).get("team") or {}).get("$ref")),
    }
    return out if (out["name"] or out["team"]) else None


def premi(anno):
    lista = fetch_safe(f"{CORE}/seasons/{anno}/awards?limit=50") or {}
    out = []
    for it in lista.get("items") or []:
        a = fetch_safe(https(it.get("$ref"))) or {}
        if not a.get("id"):
            continue
        out.append({
            "id": str(a["id"]),
            "name": a.get("name") or "",
            "description": a.get("description") or "",
            "winners": [v for v in (vincitore(w) for w in a.get("winners") or []) if v],
        })
    out.sort(key=lambda p: ORDINE.index(p["id"]) if p["id"] in ORDINE else 99)
    return out


def lato(c):
    t = c.get("team") or {}
    return {
        "abbr": t.get("abbreviation"),
        "name": t.get("displayName") or t.get("abbreviation"),
        "logo": t.get("logo") or None,
        "color": t.get("color") or None,
        "score": int(c["score"]) if str(c.get("score", "")).isdigit() else None,
    }


def super_bowl(anno):
    for week in (5, 4):
        d = fetch_safe(f"{SB}?seasontype=3&week={week}&dates={anno}") or {}
        for ev in d.get("events") or []:
            comp = (ev.get("competitions") or [{}])[0]
            titolo = next((n.get("headline") for n in comp.get("notes") or []
                           if "Super Bowl" in (n.get("headline") or "")), None)
            if not titolo or not (comp.get("status") or {}).get("type", {}).get("completed"):
                continue
            cs = comp.get("competitors") or []
            vince = next((c for c in cs if c.get("winner")), None)
            perde = next((c for c in cs if c is not vince), None)
            if not vince or not perde:
                continue
            luogo = comp.get("venue") or {}
            ind = luogo.get("address") or {}
            return {
                "title": titolo.strip(),
                "eventId": str(ev.get("id")),
                "week": week,
                "date": comp.get("date") or ev.get("date"),
                "venue": luogo.get("fullName") or None,
                "city": ", ".join(x for x in (ind.get("city"), ind.get("state")) if x) or None,
                "winner": lato(vince),
                "loser": lato(perde),
            }
    return None


# Le squadre NFC, sigle storiche comprese. Serve solo a dare il nome alle due
# meta' del tabellone quando ESPN non scrive "AFC"/"NFC" nelle note (fino al
# 2000-2010 circa): si vota a maggioranza, cosi' una squadra che ha cambiato
# conference (Seattle era AFC fino al 2001) non sposta il risultato.
NFC = {"ARI", "ATL", "CAR", "CHI", "DAL", "DET", "GB", "LA", "LAR", "STL", "MIN",
       "NO", "NYG", "PHI", "SF", "SEA", "TB", "WSH", "WAS"}


def playoff(anno):
    """Le partite di Wild Card (r=1), Divisional (2) e Championship (3).

    Il turno e' la giornata di postseason ESPN; il Pro Bowl (giornata 4 in
    certi anni, squadre "AFC"/"NFC") si scarta. La conference viene dalle note
    quando c'e'; se no dal tabellone stesso: prima del Super Bowl si gioca
    solo dentro la conference, quindi le partite formano due gruppi separati.
    Le teste di serie ESPN non le da': non si scrivono.
    """
    gare = []
    for week in (1, 2, 3):
        d = fetch_safe(f"{SB}?seasontype=3&week={week}&dates={anno}") or {}
        for ev in d.get("events") or []:
            comp = (ev.get("competitions") or [{}])[0]
            nota = " ".join(n.get("headline") or "" for n in comp.get("notes") or [])
            if "Pro Bowl" in nota or (comp.get("type") or {}).get("abbreviation") == "ALLSTAR":
                continue
            if not (comp.get("status") or {}).get("type", {}).get("completed"):
                continue
            cs = comp.get("competitors") or []
            casa = next((c for c in cs if c.get("homeAway") == "home"), None)
            fuori = next((c for c in cs if c.get("homeAway") == "away"), None)
            if not casa or not fuori:
                continue
            conf = "AFC" if "AFC" in nota.upper() else "NFC" if "NFC" in nota.upper() else None
            gare.append({"r": week, "conf": conf, "eventId": str(ev.get("id")), "week": week,
                         "date": comp.get("date") or ev.get("date"),
                         "home": lato(casa), "away": lato(fuori)})
    if not gare:
        return []
    # gruppi di squadre collegate da una partita = le due conference
    gruppo = {}
    def radice(x):
        while gruppo.setdefault(x, x) != x:
            x = gruppo[x]
        return x
    for g in gare:
        gruppo[radice(g["home"]["abbr"])] = radice(g["away"]["abbr"])
    nomi = {}
    for g in gare:
        k = radice(g["home"]["abbr"])
        voti = nomi.setdefault(k, {"note": set(), "nfc": 0, "n": 0})
        if g["conf"]:
            voti["note"].add(g["conf"])
        for t in (g["home"]["abbr"], g["away"]["abbr"]):
            voti["n"] += 1
            voti["nfc"] += t in NFC
    for k, v in nomi.items():
        v["nome"] = next(iter(v["note"])) if len(v["note"]) == 1 else ("NFC" if v["nfc"] * 2 > v["n"] else "AFC")
    for g in gare:
        g["conf"] = nomi[radice(g["home"]["abbr"])]["nome"]
    return gare


def _sb_da_evento(ev, titolo, week):
    comp = (ev.get("competitions") or [{}])[0]
    cs = comp.get("competitors") or []
    vince = next((c for c in cs if c.get("winner")), None)
    perde = next((c for c in cs if c is not vince), None)
    if not vince or not perde:
        return None
    luogo = comp.get("venue") or {}
    ind = luogo.get("address") or {}
    return {
        "title": titolo.strip(),
        "eventId": str(ev.get("id")),
        "week": week,
        "date": comp.get("date") or ev.get("date"),
        "venue": luogo.get("fullName") or None,
        "city": ", ".join(x for x in (ind.get("city"), ind.get("state")) if x) or None,
        "winner": lato(vince),
        "loser": lato(perde),
    }


def vecchia_postseason(anno):
    """(superBowl, playoffs) di una stagione prima del 2000, dalle note ESPN."""
    eventi = []
    for mese in (f"{anno}12", f"{anno + 1}01", f"{anno + 1}02"):
        eventi += (fetch_safe(f"{SB}?dates={mese}") or {}).get("events") or []
    sb, grezze = None, []
    for ev in eventi:
        st = ev.get("season") or {}
        if st.get("year") != anno or st.get("type") != 3:
            continue
        comp = (ev.get("competitions") or [{}])[0]
        if not (comp.get("status") or {}).get("type", {}).get("completed"):
            continue
        nota = " ".join(n.get("headline") or "" for n in comp.get("notes") or [])
        if "Pro Bowl" in nota or (comp.get("type") or {}).get("abbreviation") == "ALLSTAR":
            continue
        if "Super Bowl" in nota:
            sb = _sb_da_evento(ev, re.search(r"Super Bowl\s*\S+", nota).group(0), None) or sb
            continue
        cs = comp.get("competitors") or []
        casa = next((c for c in cs if c.get("homeAway") == "home"), None)
        fuori = next((c for c in cs if c.get("homeAway") == "away"), None)
        if not casa or not fuori:
            continue
        su = nota.upper()
        if anno < 1970:  # prima della fusione: AFL contro NFL (ESPN scrive anche "NFC")
            conf = "AFL" if "AFL" in su else "NFL"
        else:
            conf = "AFC" if "AFC" in su else "NFC" if "NFC" in su else None
        turno = 3 if "CHAMPIONSHIP" in su else 1 if "FIRST ROUND" in su else 2
        grezze.append({"r": turno, "conf": conf, "eventId": str(ev.get("id")), "week": None,
                       "date": comp.get("date") or ev.get("date"),
                       "home": lato(casa), "away": lato(fuori)})
    # fino al 1977 la Wild Card non c'era: il primo turno e' la Divisional
    # (ESPN nel 1976-77 ne segna alcune "First Round" e altre "Second Round")
    if anno <= 1977:
        for g in grezze:
            if g["r"] == 1:
                g["r"] = 2
    grezze.sort(key=lambda g: (g["r"], g["date"] or ""))
    return sb, grezze


def stagione(anno):
    p = premi(anno)
    if anno < 2000:
        sb, po = vecchia_postseason(anno)
        if not p and not sb:
            return None
        out = {"season": anno, "superBowl": sb, "awards": p}
        if sb and po:
            out["playoffs"] = po
        return out
    sb = super_bowl(anno)
    if not p and not sb:
        return None
    out = {"season": anno, "superBowl": sb, "awards": p}
    if sb:
        po = playoff(anno)
        if po:
            out["playoffs"] = po
    return out


# ─── i buchi dell'API riempiti dagli elenchi che ESPN pubblica sul sito ───
#
# Una cinquantina di premi, quasi tutti prima del 1992, nell'API core sono
# vuoti (`winners: [{}]`, es. MVP 1976) o portano solo la squadra. ESPN
# pubblica pero' gli elenchi completi di MVP, Man of the Year, OROY e DROY
# (articoli e pagine wire AP): stanno in honors_liste_espn.json con le URL, e
# si usano SOLO dove l'API non ha il nome. Il vincitore riempito cosi' porta
# `src: "espn-list"`, e la pagina lo dichiara. Dove l'API ha il nome, si
# confronta con l'elenco e le differenze si stampano: e' il controllo che
# anni e premi siano allineati.
LISTE = Path(__file__).with_name("honors_liste_espn.json")
NOMI_PREMI = {"477": "NFL MVP", "484": "Walter Payton NFL Man of the Year",
              "480": "NFL Offensive Rookie of the Year", "481": "NFL Defensive Rookie of the Year"}
CITTA = {
    "Minnesota": "Minnesota Vikings", "Atlanta": "Atlanta Falcons", "Pittsburgh": "Pittsburgh Steelers",
    "Denver": "Denver Broncos", "Chicago": "Chicago Bears", "New England": "New England Patriots",
    "Cincinnati": "Cincinnati Bengals", "Detroit": "Detroit Lions", "Miami": "Miami Dolphins",
    "New Orleans": "New Orleans Saints", "Dallas": "Dallas Cowboys", "Green Bay": "Green Bay Packers",
    "Carolina": "Carolina Panthers", "San Francisco": "San Francisco 49ers", "Kansas City": "Kansas City Chiefs",
    "Buffalo": "Buffalo Bills", "Cleveland": "Cleveland Browns", "Seattle": "Seattle Seahawks",
    "Philadelphia": "Philadelphia Eagles", "Jacksonville": "Jacksonville Jaguars",
    "Tampa Bay": "Tampa Bay Buccaneers", "Indianapolis": "Indianapolis Colts", "Arizona": "Arizona Cardinals",
    "Oakland": "Oakland Raiders", "San Diego": "San Diego Chargers", "Los Angeles": "Los Angeles Rams",
    "L.A. Rams": "Los Angeles Rams", "L.A. Raiders": "Los Angeles Raiders",
    "N.Y. Jets": "New York Jets", "N.Y. Giants": "New York Giants",
}


def nome_squadra(scritto, anno):
    """Il nome intero della squadra di quella stagione, da come lo scrive ESPN."""
    epoca = {
        "Houston": "Houston Oilers" if anno <= 1996 else "Houston Texans",
        "St. Louis": "St. Louis Cardinals" if anno <= 1987 else "St. Louis Rams",
        "Baltimore": "Baltimore Colts" if anno <= 1983 else "Baltimore Ravens",
        "Washington": "Washington Redskins" if anno <= 2019 else "Washington Football Team" if anno <= 2021 else "Washington Commanders",
        "Tennessee": "Tennessee Oilers" if anno <= 1998 else "Tennessee Titans",
    }
    return epoca.get(scritto) or CITTA.get(scritto) or scritto


# squadre che nei dati gia' scaricati non compaiono mai: si chiedono a ESPN
# col loro id (quello della franchigia di oggi, che ESPN tiene anche per gli
# anni vecchi: seasons/1979/teams/22 sono i St. Louis Cardinals)
ID_ESPN = {"St. Louis Cardinals": 22, "Phoenix Cardinals": 22}


def squadra_da_id(nome, anno):
    i = ID_ESPN.get(nome)
    t = squadra(f"{CORE}/seasons/{anno}/teams/{i}") if i else None
    return t if t and t.get("name") == nome else None


def _chiave(nome):
    return re.sub(r"[^a-z]", "", (nome or "").lower().replace("ñ", "n"))


def completa_da_liste(stagioni):
    if not LISTE.exists():
        return
    liste = json.loads(LISTE.read_text(encoding="utf-8"))["premi"]
    # tutte le squadre gia' viste, per nome: sigla, logo e colore di ESPN
    squadre = {}
    for s in stagioni:
        sb = s.get("superBowl") or {}
        tutte = [sb.get("winner"), sb.get("loser")]
        tutte += [w.get("team") for a in s["awards"] for w in a["winners"]]
        tutte += [g[k] for g in s.get("playoffs") or [] for k in ("home", "away")]
        for t in tutte:
            if t and t.get("name") and t.get("abbr"):
                squadre.setdefault(t["name"], {k: t.get(k) for k in ("abbr", "name", "logo", "color")})
    riempiti, diversi, senza_squadra = 0, [], set()
    for s in stagioni:
        anno = s["season"]
        for aid, lista in liste.items():
            righe = [r for r in lista if r[0] == anno]
            if not righe:
                continue
            premio = next((a for a in s["awards"] if a["id"] == aid), None)
            if not premio:
                premio = {"id": aid, "name": NOMI_PREMI[aid], "description": "", "winners": []}
                s["awards"].append(premio)
                s["awards"].sort(key=lambda p: ORDINE.index(p["id"]) if p["id"] in ORDINE else 99)
            nominati = {_chiave(w["name"]) for w in premio["winners"] if w.get("name")}
            # ex aequo che l'API non ha (Man of the Year 2006: Brees e Tomlinson)
            nuovi = max(0, len(righe) - len(premio["winners"]))
            for _, nome, ruolo, squadra_scritta in righe:
                if _chiave(nome) in nominati:
                    continue
                libero = any(not w.get("name") for w in premio["winners"])
                if not libero and not nuovi:
                    # l'API ha gia' un nome diverso: non si tocca, si segnala
                    diversi.append((anno, aid, nome, sorted(nominati)))
                    continue
                if not libero:
                    nuovi -= 1
                pieno = nome_squadra(squadra_scritta, anno)
                squadra = squadre.get(pieno) or squadra_da_id(pieno, anno)
                if not squadra:
                    senza_squadra.add(pieno)
                vuoto = next((w for w in premio["winners"] if not w.get("name")), None)
                # l'API ha la squadra e non e' quella dell'elenco: le due fonti
                # parlano di vincitori diversi (OROY 1970: API Buffalo, cioe'
                # Dennis Shaw; elenco Duane Thomas dei Cowboys). Non si riempie.
                if vuoto and vuoto.get("team") and vuoto["team"].get("name") != pieno:
                    diversi.append((anno, aid, nome, f"squadra API {vuoto['team']['name']} / elenco {pieno}"))
                    continue
                if vuoto is None:
                    vuoto = {"name": None, "pos": None, "espnId": None, "headshot": None, "team": None}
                    premio["winners"].append(vuoto)
                vuoto["name"] = nome
                vuoto["pos"] = vuoto.get("pos") or ruolo
                vuoto["team"] = vuoto.get("team") or squadra
                vuoto["src"] = "espn-list"
                riempiti += 1
    print(f"Dagli elenchi ESPN: {riempiti} vincitori riempiti")
    for d in diversi:
        print("  DIVERSO:", d)
    if senza_squadra:
        print("  squadre non trovate:", sorted(senza_squadra))


def main(argv):
    ultimo = datetime.now(timezone.utc).year
    vecchio = {}
    if OUT.exists():
        try:
            vecchio = {s["season"]: s for s in json.loads(OUT.read_text(encoding="utf-8")).get("seasons", [])}
        except ValueError:
            vecchio = {}
    if "--all" in argv:
        anni = list(range(PRIMA, ultimo + 1))
    elif argv:
        anni = sorted({int(a) for a in argv})
    else:
        anni = sorted({a for a in range(PRIMA, ultimo + 1) if a not in vecchio} | {ultimo - 1, ultimo})

    print(f"Stagioni da (ri)fare: {len(anni)}")
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        fatte = dict(zip(anni, ex.map(stagione, anni)))
    for a, s in fatte.items():
        if s:
            vecchio[a] = s
            sb = s["superBowl"]
            print(f"  {a}: {len(s['awards'])} premi" + (f", {sb['title']} {sb['winner']['abbr']} {sb['winner']['score']}-{sb['loser']['score']} {sb['loser']['abbr']}" if sb else ""))
        else:
            print(f"  {a}: niente su ESPN")

    stagioni = [vecchio[a] for a in sorted(vecchio, reverse=True)]
    completa_da_liste(stagioni)
    payload = {
        "source": "ESPN",
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "seasons": stagioni,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"-> {OUT.relative_to(ROOT)} ({len(payload['seasons'])} stagioni)")


if __name__ == "__main__":
    main(sys.argv[1:])
