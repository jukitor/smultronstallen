"""Hittar ställen som kan vara samma ställe två gånger.

Säkra fall slår bygg_databas.py ihop själv. Resten ska en människa titta på:
  python3 verktyg/dubbletter.py             visar par som ingen har granskat, felkod om det finns några
  python3 verktyg/dubbletter.py --granskat  sparar alla par som visas som "inte dubbletter"
Är ett par samma ställe: lägg det i data/dubbletter.json och bygg om i stället."""
import collections
import difflib
import json
import math
import os
import re
import sys
import unicodedata

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
EJ = os.path.join(DATA, "ej_dubbletter.json")
# Ord som säger vad det är, inte vilket ställe det är
SORT = set("""och i pa vid the of museum museet cafe kafe kaffe kaffestuga konditori bageri gard gardsbutik butik hembygdsgard
hembygdsgarden hembygdsforening hembygdsmuseum loppis kyrka sommarcafe vaffelstuga tradgard tradgardscafe gardscafe slott lanthandel
handelsbod gamla fabod ab antik restaurang""".split())


def avstand(a, b):
    return math.hypot((a["lat"] - b["lat"]) * 111.2, (a["lon"] - b["lon"]) * 111.2 * math.cos(math.radians(a["lat"])))


def vik(s):
    """Små bokstäver utan prickar, så att Aberg och Åberg blir lika"""
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))


def egna_ord(namn):
    o = {w[:-1] if len(w) > 4 and w.endswith("s") else w for w in re.findall(r"\w+", vik(namn))}
    return o - SORT


def sida(u):
    return re.sub(r"^https?://(www\.)?", "", (u or "").lower()).split("?")[0].rstrip("/")


def misstankta(stallen):
    """Ger (säker, orsak, avstånd, a, b) för varje par som liknar varandra"""
    with open(EJ) as f:
        granskade = {frozenset(k["par"]) for k in json.load(f)}
    vard = collections.Counter(sida(d.get("webb")).split("/")[0] for d in stallen)
    rutor = collections.defaultdict(list)
    for d in stallen:
        rutor[int(d["lat"] * 10), int(d["lon"] * 10)].append(d)
    ut = []
    for a in stallen:
        r = int(a["lat"] * 10), int(a["lon"] * 10)
        for b in [b for y in (-1, 0, 1) for x in (-1, 0, 1) for b in rutor[r[0] + y, r[1] + x]]:
            if a["id"] >= b["id"] or frozenset((a["id"], b["id"])) in granskade:
                continue
            if (a["kategori"] == "kommunhus") != (b["kategori"] == "kommunhus"):
                continue  # kommunens webbplats delas av många ställen
            if {a["kategori"], b["kategori"]} & {"rastplats", "utsikt", "badplats"}:
                continue  # hamta_fikakorg.py har redan sållat, och rastplatser ligger ofta i par på var sin sida av vägen
            km, oa, ob = avstand(a, b), egna_ord(a["namn"]), egna_ord(b["namn"])
            sa, sb, samma_sort = sida(a.get("webb")), sida(b.get("webb")), a["kategori"] == b["kategori"]
            lika = difflib.SequenceMatcher(None, vik(a["namn"]).replace(" ", ""), vik(b["namn"]).replace(" ", "")).ratio()
            if oa and oa == ob and km < 3:
                orsak, saker = "samma namn", samma_sort
            elif sa and sa == sb and km < 10:
                orsak, saker = "samma webbsida", samma_sort and bool(oa & ob) and km < 3
            elif sa and sa.split("/")[0] == sb.split("/")[0] and vard[sa.split("/")[0]] <= 3 and km < 10:
                orsak, saker = "samma webbplats", False
            elif a.get("social") and sida(a["social"]) == sida(b.get("social")):
                orsak, saker = "samma Facebooksida", False
            elif lika > 0.85 and km < 2:
                orsak, saker = "liknande namn", False
            elif oa & ob and km < 0.15 and samma_sort:
                orsak, saker = "gemensamt ord och nära", False
            else:
                continue
            ut.append((saker, orsak, km, a, b))
    return sorted(ut, key=lambda p: (not p[0], p[1], p[2], p[3]["id"]))


if __name__ == "__main__":
    with open(os.path.join(DATA, "stallen.json")) as f:
        par = misstankta(json.load(f))
    for _, orsak, km, a, b in par:
        print(f"{orsak}, {km:.2f} km: {a['namn']} ({a['id']}) / {b['namn']} ({b['id']}), {a.get('ort')}")
    if "--granskat" in sys.argv:
        with open(EJ) as f:
            alla = json.load(f)
        alla += [{"par": [a["id"], b["id"]], "namn": f"{a['namn']} / {b['namn']}"} for *_, a, b in par]
        with open(EJ, "w") as f:
            f.write("[\n" + ",\n".join(" " + json.dumps(k, ensure_ascii=False) for k in alla) + "\n]\n")
    print(len(par), "ogranskade par")
    sys.exit(bool(par) and "--granskat" not in sys.argv)
