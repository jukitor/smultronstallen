#!/usr/bin/env python3
"""Bygger data/stallen.json av rådata från hamta.py och de handkontrollerade uppgifterna i data/kontrollerat.json.

Inga personuppgifter sparas: inga telefonnummer eller e-postadresser, inga föreningar utan känt besöksmål
(läget kan vara någons hem) och inga loppisar utan egen webbplats (de är ofta hemma hos någon). Kräver: pip install duckdb

  python3 verktyg/bygg_databas.py <rådatamapp>
"""
import collections, hashlib, json, math, os, re, sys
import duckdb

RA = sys.argv[1]
UT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
CAFE = r"(?:caf[eéè]|kaf[eéè]|(?<!s)kaffe(?!r|kvarn)|fika|servering)"
# Första träffen blir huvudkategori, alla träffar sparas.
KATEGORIER = [
    ("hembygdsgard", r"hembygd|gammelgård|fornstuga|bygdemuse|sockenmuse|sockenstuga"),
    ("kyrkcafe", rf"(?:kyrk|församling|prästgård|domkyrko|kapell).*{CAFE}|{CAFE}.*(?:kyrk|prästgård|församling|kapell)"),
    ("sommarcafe", rf"sommar.?{CAFE}"),
    ("tradgardscafe", rf"(?:trädgård|växthus|handelsträdgård).*{CAFE}|{CAFE}.*(?:trädgård|växthus)"),
    ("gardscafe", rf"gård(?:s|en|ens)?\b.*{CAFE}|gårds{CAFE}|{CAFE}.*gård(?:en)?\b"),
    ("slott_bruk_kvarn", rf"(?:slott|herrgård|bruk|kvarn).*{CAFE}|{CAFE}.*(?:slott|herrgård|bruk|kvarn)"),
    ("vaffelstuga", r"våff"),
    ("bageri", r"stenugnsbag|vedugnsbag|bagarstug"),
    ("gardsbutik", r"gårdsbutik|gårdsmejeri|gårdsglass"),
    ("lanthandel", r"lanthand"),
    ("loppis", r"loppis"),
]
BORT = re.compile(r"fritidsgård|ungdomsgård|kyrkogård|begravning|förskola|internetcaf|kattcaf|hembygdsgatan|hembygdsvägen|"
                  r"massage|kaffemaskin|barnloppis|\bsocken, |socken\)|pizzeria|kaffeautomat|förbund|busshåll|redovisning", re.I)
UTFYLLNAD = re.compile(r"hembygds?\w*|förening\w*|fornminnes\w*|sockens?|gammelgård\w*|museum|\bcaf\w*|\bkaf\w*|\boch\b|\bi\b|\bvid\b|\bpå\b|&", re.I)


def avstand(a, b):
    dy = (a["lat"] - b["lat"]) * 111.2
    return math.hypot(dy, (a["lon"] - b["lon"]) * 111.2 * math.cos(math.radians(a["lat"])))


def karna(namn):
    return {re.sub(r"s$", "", o) for o in re.findall(r"\w+", UTFYLLNAD.sub(" ", namn.lower())) if len(o) > 1}


def doman(p):
    m = re.match(r"https?://(?:www\.)?([^/]+)", p.get("webb") or "")
    return m and m[1]


def poster():
    c = duckdb.connect()
    q = f"""select id, names.primary, bbox.xmin, bbox.ymin, addresses[1].locality, websites[1], socials[1],
            confidence, sources[1].dataset from '{RA}/place.parquet'
            where addresses[1].country='SE' and coalesce(operating_status,'')<>'permanently_closed' and confidence>=0.4"""
    for i, n, lon, lat, ort, w, s, k, src in c.execute(q).fetchall():
        yield dict(namn=n, lat=lat, lon=lon, ort=ort, webb=w, social=s, saker=k, kalla=f"overture:{src}:{i}")
    for typ in ("building", "land_use"):
        q = f"""select names.primary, (bbox.xmin+bbox.xmax)/2, (bbox.ymin+bbox.ymax)/2, sources[1].record_id
                from '{RA}/{typ}.parquet' where sources[1].dataset='OpenStreetMap'"""
        for n, lon, lat, i in c.execute(q).fetchall():
            yield dict(namn=n, lat=lat, lon=lon, saker=0.9, kalla=f"osm:{i}")
    sedda = set()
    for x in json.load(open(f"{RA}/wikidata.json"))["results"]["bindings"]:
        qid = x["i"]["value"].rsplit("/", 1)[1]
        if qid in sedda or "c" not in x or re.search(r"sjö|tätort|småort|vattendrag|ort i|bebyggelse", x.get("tLabel", {}).get("value", "")):
            continue
        sedda.add(qid)
        lon, lat = map(float, re.findall(r"[-\d.]+", x["c"]["value"]))
        yield dict(namn=x["iLabel"]["value"], lat=lat, lon=lon, webb=x.get("w", {}).get("value"), saker=0.9, kalla=f"wikidata:{qid}")


def samma(a, b):
    d = avstand(a, b)
    if a["namn"].lower() == b["namn"].lower():
        # Samma ovanliga namn långt isär är nästan alltid en felaktig adress på samma ställe
        return d < (10 if len(karna(a["namn"])) >= 2 or doman(a) and doman(a) == doman(b) else 3)
    if a["kategori"] != b["kategori"]:
        return False
    ka, kb = karna(a["namn"]), karna(b["namn"])
    if a["kategori"] == "hembygdsgard":
        # "Hembygdsgården" utan ortnamn hör ihop med närmaste namngivna hembygdsgård
        return d < 0.3 or (d < 5 and bool(ka & kb) and (ka <= kb or kb <= ka))
    return d < 0.3 and bool(ka & kb)


alla = []
for p in poster():
    n = (p["namn"] or "").strip()
    kat = [k for k, m in KATEGORIER if re.search(m, n, re.I)]
    if not kat or BORT.search(n):
        continue
    p.update(namn=n, kategori=kat[0], taggar=kat)
    # En förening är inte säkert ett besöksmål: adressen kan vara en kontaktpersons
    p["kontrollera"] = bool(re.search(r"förening|hembygdsvård", n, re.I)) and not re.search(rf"gård|museum|{CAFE}", n, re.I)
    p["servering"] = True if re.search(CAFE + "|våff", n, re.I) else None
    alla.append(p)

# Besöksmål före föreningar, sedan säkrast först: bästa posten ger namn och läge
alla.sort(key=lambda p: (p["kontrollera"], -p["saker"], p["kalla"]))
rutor, ut = collections.defaultdict(list), []
for p in alla:
    r = (int(p["lat"] * 10), int(p["lon"] * 10))
    nara = [q for y in (-1, 0, 1) for x in (-1, 0, 1) for q in rutor[r[0] + y, r[1] + x] if samma(p, q)]
    if nara:
        q = min(nara, key=lambda q: avstand(p, q))
        q["kallor"].append(p["kalla"])
        q["namnlista"].add(p["namn"])
        if not karna(q["namn"]) and karna(p["namn"]):
            q["namn"] = p["namn"]  # "Hembygdsgården" får det namn som har ortnamnet med
        q["taggar"] = sorted(set(q["taggar"]) | set(p["taggar"]))
        for f in ("ort", "webb", "social", "servering"):
            q[f] = q.get(f) or p.get(f)
        continue
    p["kallor"] = [p["kalla"]]
    p["namnlista"] = {p["namn"]}
    rutor[r].append(p)
    ut.append(p)

res = []
for p in sorted(ut, key=lambda p: (p["kategori"], p["namn"], p["kalla"])):
    # Kan vara en privatpersons hem: sparas inte
    if p["kontrollera"] or (set(p["taggar"]) <= {"loppis"} and not p.get("webb")):
        continue
    for f in ("webb", "social"):
        if p.get(f) and re.search(r"mailto|@|/people/|profile\.php|groups/", p[f]):
            p[f] = None
        if p.get(f):  # spårningskoder ska inte följa med när man trycker på länken
            p[f] = re.sub(r"[?&]$", "", re.sub(r"(?:(?<=[?&])(?:utm_\w+|fbclid|igsh\w*|gclid|eid|__tn__)=[^&#]*&?)+", "", p[f]))
    if p.get("ort"):
        p["ort"] = p["ort"].title() if p["ort"].isupper() else p["ort"]
    rad = dict(id=hashlib.sha1(p["kalla"].encode()).hexdigest()[:10], namn=p["namn"], andra_namn=sorted(p["namnlista"] - {p["namn"]}) or None, kategori=p["kategori"], taggar=p["taggar"],
               lat=round(p["lat"], 5), lon=round(p["lon"], 5), ort=p.get("ort"), webb=p.get("webb"), social=p.get("social"),
               servering=p.get("servering"), kallor=p["kallor"])
    res.append({k: v for k, v in rad.items() if v is not None})
# Handplockat urval för ett landskap: fler sorters ställen, bättre namn och egna webbadresser
perid = {r["id"]: r for r in res}
for k in json.load(open(os.path.join(UT, "dalarna.json"))):
    kalla, gammal = k.pop("kalla"), perid.get(k.pop("ersatter", None))
    if gammal:  # id:t behålls, så att sparade favoriter hittar rätt
        namn = {gammal["namn"], *gammal.get("andra_namn", []), *k.get("andra_namn", [])}
        namn = {n for n in namn if n.lower() != k["namn"].lower()}
        gammal.update({"kallor": gammal["kallor"] + [kalla], **k, "ort": gammal.get("ort") or k.get("ort"), "andra_namn": sorted(namn)})
        if not namn:
            del gammal["andra_namn"]
    else:
        res.append({"id": hashlib.sha1(kalla.encode()).hexdigest()[:10], "kallor": [kalla], **k})
# Uppgifter som är lästa på ställets egen sida går före de automatiska
for k in json.load(open(os.path.join(UT, "kontrollerat.json"))):
    if "uppdaterar" in k:
        gamla = k.pop("uppdaterar")
        t = [r for r in res if r["namn"] == gamla and r.get("ort") == k["ort"]]
        if len(t) != 1:
            sys.exit(f"kontrollerat.json: {gamla}, {k['ort']} finns {len(t)} gånger")
        r = t[0]
        if k.get("namn", gamla) != gamla:
            r["andra_namn"] = sorted({gamla, *r.get("andra_namn", [])})
        if "kategori" in k:
            k.setdefault("taggar", sorted({k["kategori"], *r["taggar"]}))
        r.update(k)
    else:
        if any(avstand(k, r) < 0.15 and k["kategori"] in r["taggar"] for r in res):
            sys.exit(f"kontrollerat.json: {k['namn']} finns redan, använd uppdaterar")
        res.append({"id": hashlib.sha1(("kontrollerat:" + k["namn"]).encode()).hexdigest()[:10], "taggar": [k["kategori"]], "kallor": ["kontrollerat"], **k})

for r in res:
    if "webb" not in r and "oppet" in r:
        r["webb"] = r["oppet"]["kalla"]

with open(os.path.join(UT, "stallen.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in res) + "\n]\n")
print(len(alla), "poster in,", len(res), "ställen ut")
for k, n in collections.Counter(r["kategori"] for r in res).most_common():
    v = [r for r in res if r["kategori"] == k]
    print(f"  {k:18}{n:5}  servering {sum('servering' in r for r in v):4}  webb/social {sum('webb' in r or 'social' in r for r in v):4}")
