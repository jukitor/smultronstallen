#!/usr/bin/env python3
"""Bygger data/stallen.json i två steg:

1. Automatiskt urval ur rådata från hamta.py. Resultatet sparas i data/automatiskt.json.
2. De handplockade filerna i data/ läggs ovanpå och dubbletter slås ihop.

  python3 verktyg/bygg_databas.py                steg 2. Räcker när man lägger till eller ändrar ställen för hand
  python3 verktyg/bygg_databas.py <rådatamapp>   båda stegen. Behövs bara med ny rådata eller ändrade urvalsregler

Inga personuppgifter sparas: inga telefonnummer eller e-postadresser, inga föreningar utan känt besöksmål
(läget kan vara någons hem) och inga loppisar utan egen webbplats (de är ofta hemma hos någon). Steg 1 kräver: pip install duckdb
"""
import collections, hashlib, json, math, os, re, sys

from dubbletter import misstankta

RA = sys.argv[1] if len(sys.argv) > 1 else None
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
# Sorter som namnet inte räcker för: Overtures egen kategori måste också stämma. Webbadress krävs utom för kaffestugor
ATA = {"cafe", "coffee_shop", "restaurant", "casual_eatery", "food_and_drink", "food_and_beverage_store", "bakery"}
BUTIK = {"arts_crafts_and_hobby_store", "hardware_home_and_garden_store", "flowers_and_gifts_store", "shopping", "specialty_store", "manufacturer",
         "arts_and_crafts_space", "art_gallery", "arts_and_entertainment", "museum", "casual_eatery", "food_and_beverage_store", None}
EXTRA = [
    ("kaffestuga", r"kaffestug|nostalgi ?-?[ck]af|retro ?-?[ck]af|50-tal", ATA, 0.6, False),
    ("konditori", r"konditori|\bcondis", ATA, 0.8, True),
    ("hantverk", r"krukmakeri|glashytta|glasbruk\b|glasblås|hemslöjd|tunnbrödsbag|repslageri|repslagarbana|handväv|dalahäst", BUTIK, 0.7, True),
    ("museum", r"mus[eé](?:um|et)\b|museijärnväg|museispår|veteranjärnväg", {"museum"}, 0.7, True),
]
EJ_EXTRA = re.compile(r"konst|moderna|\bart\b|of\b|\bthe\b|nordi|national|statens|science|natur|förening|förbund|förlag|skolan|gatan|okq8|hotel|swedish|\band\b|\bab\b", re.I)
EJ_MUSEUM = re.compile(r"konst|skulptur|naturum|national|naturhist|vetenskap|etnograf|slott|zoolog|biolog|science|samtid|moderna|besökscent|Skansen|tidigare|nedlag|före detta|planera", re.I)
BORT = re.compile(r"ekomuseum bergslagen|fritidsgård|ungdomsgård|kyrkogård|begravning|förskola|internetcaf|kattcaf|hembygdsgatan|hembygdsvägen|"
                  r"massage|kaffemaskin|barnloppis|\bsocken, |socken\)|pizzeria|kaffeautomat|förbund|busshåll|redovisning|hundbutik|hund och hem", re.I)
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
    import duckdb
    c = duckdb.connect()
    q = f"""select id, names.primary, bbox.xmin, bbox.ymin, addresses[1].locality, websites[1], socials[1],
            confidence, sources[1].dataset, basic_category from '{RA}/place.parquet'
            where addresses[1].country='SE' and coalesce(operating_status,'')<>'permanently_closed' and confidence>=0.4"""
    for i, n, lon, lat, ort, w, s, k, src, sort in c.execute(q).fetchall():
        yield dict(namn=n, lat=lat, lon=lon, ort=ort, webb=w, social=s, saker=k, kalla=f"overture:{src}:{i}", sort=sort or None, extra=True)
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

    for x in json.load(open(f"{RA}/museer.json"))["results"]["bindings"]:
        v = {k: y["value"] for k, y in x.items()}
        if "skansen.se" in v.get("w", "") or EJ_MUSEUM.search(" ".join((v["namn"], v.get("om", ""), v.get("typer", "")))):
            continue
        lon, lat = map(float, re.findall(r"[-\d.]+", v["c"]))
        yield dict(namn=v["namn"][0].upper() + v["namn"][1:], lat=lat, lon=lon, webb=v.get("w"), guide=v.get("wp"), saker=0.95, kalla="wikidata:" + v["i"].rsplit("/", 1)[1], museum=True)


ORTER = json.load(open(os.path.join(UT, "orter.json")))
STADER = [(dict(lat=o[2], lon=o[3]), 1.5 * math.sqrt(o[4] / 4700)) for o in ORTER if o[4] > 50000]


def extra(p, n):
    """Kategorin för sådant som inte syns på namnet ensamt, eller None"""
    if p.get("museum"):
        return "museum"
    if p.get("extra") and not EJ_EXTRA.search(n):
        for kat, m, sorter, saker, webb in EXTRA:
            if re.search(m, n, re.I) and p["sort"] in sorter and p["saker"] >= saker and (p.get("webb") or not webb):
                # Konditorier i storstäderna är många och sällan smultronställen
                return None if kat == "konditori" and any(avstand(p, s) < r for s, r in STADER) else kat


def samma_mal(a, b, langt):
    """Museer i samma stad delar ofta bara ortnamnet, så det räcker inte med ett gemensamt ord"""
    d, ka, kb = avstand(a, b), karna(a["namn"]), karna(b["namn"])
    return bool(ka & kb) and (d < 0.06 or d < 0.5 and len(ka & kb) >= 2 or d < langt and ka == kb)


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
    if a["kategori"] in ("museum", "hantverk"):
        return samma_mal(a, b, 2)
    return d < 0.3 and bool(ka & kb)


NYA = {"museum", "hantverk", "konditori", "kaffestuga", "fabod"}


def slaihop(q, p):
    # Favoriter sparas med id: appen hittar rätt även om den sparade posten har slagits ihop med en annan
    q["tidigare"] = [*q.get("tidigare", []), *([p["id"]] if "id" in p else []), *p.get("tidigare", [])]
    q["kallor"] = q["kallor"] + p["kallor"]
    q["taggar"] = sorted({*q["taggar"], *p["taggar"]})
    namn = {n for n in (*q.get("andra_namn", []), p["namn"], *p.get("andra_namn", [])) if n.lower() != q["namn"].lower()}
    if namn:
        q["andra_namn"] = sorted(namn)
    for f in ("webb", "social", "guide", "servering"):
        if f in p:
            q.setdefault(f, p[f])


def automatiskt_urval():
    alla = []
    for p in poster():
        n = (p["namn"] or "").strip()
        kat = [k for k, m in KATEGORIER if re.search(m, n, re.I)]
        p["ny"] = bool(p.get("museum")) or not kat
        if not kat and extra(p, n):
            kat = [extra(p, n)]
        if not kat or BORT.search(n):
            continue
        p.update(namn=n, kategori=kat[0], taggar=kat)
        # En förening är inte säkert ett besöksmål: adressen kan vara en kontaktpersons
        p["kontrollera"] = bool(re.search(r"förening|hembygdsvård", n, re.I)) and not re.search(rf"gård|museum|{CAFE}", n, re.I)
        p["servering"] = True if kat[0] in ("kaffestuga", "konditori") or re.search(CAFE + "|våff", n, re.I) else None
        alla.append(p)

    # Besöksmål före föreningar, sedan säkrast först: bästa posten ger namn och läge
    # Det som bara är med tack vare extra() kommer sist, så att äldre ställen behåller sitt id
    alla.sort(key=lambda p: (p["kontrollera"], p["ny"], -p["saker"], p["kalla"]))
    rutor, ut = collections.defaultdict(list), []
    for p in alla:
        r = (int(p["lat"] * 10), int(p["lon"] * 10))
        nara = [q for y in (-1, 0, 1) for x in (-1, 0, 1) for q in rutor[r[0] + y, r[1] + x] if samma(p, q)]
        if nara:
            q = min(nara, key=lambda q: avstand(p, q))
            q["kallor"].append(p["kalla"])
            q["namnlista"].add(p["namn"])
            if not karna(q["namn"]) and karna(p["namn"]) and not (p["ny"] and "förening" in p["namn"]):
                q["namn"] = p["namn"]  # "Hembygdsgården" får det namn som har ortnamnet med
            q["taggar"] = sorted(set(q["taggar"]) | set(p["taggar"]))
            for f in ("ort", "webb", "social", "guide", "servering"):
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
                   lat=round(p["lat"], 5), lon=round(p["lon"], 5), ort=p.get("ort"), webb=p.get("webb"), social=p.get("social"), guide=p.get("guide"),
                   servering=p.get("servering"), kallor=p["kallor"])
        res.append({k: v for k, v in rad.items() if v is not None})
    # Museum på en hembygdsgård är samma besöksmål
    gardar = [r for r in res if r["kategori"] == "hembygdsgard"]
    for p in [r for r in res if r["kategori"] == "museum"]:
        q = next((q for q in gardar if abs(q["lat"] - p["lat"]) < 0.02 and samma_mal(q, p, 1)), None)
        if q:
            slaihop(q, p)
            res.remove(p)
    print(len(alla), "poster in")
    return res


# Handplockade listor. Ordningen spelar roll: en senare lista kan förbättra ställen ur en tidigare
LISTOR = ("dalarna", "fabodar", "smaland", "stockholm_malmo", "turistsidor", "skaraborg", "oland", "halsingland", "skane", "gastrikland", "vastmanland", "narke", "kommunhus", "varmland", "fikakorg")
AUTO = os.path.join(UT, "automatiskt.json")
if RA:
    res = automatiskt_urval()
    with open(AUTO, "w") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in res) + "\n]\n")
else:
    with open(AUTO) as f:
        res = json.load(f)

# Handplockat urval: fler sorters ställen, bättre namn och egna webbadresser
perid = {r["id"]: r for r in res}
# Ett nytt område läggs sist i LISTOR, se LAGG_TILL_OMRADE.md
for k in [k for fil in LISTOR for k in json.load(open(os.path.join(UT, fil + ".json")))]:
    kalla, gammal = k.pop("kalla"), perid.get(k.pop("ersatter", None))
    egen = k.pop("egen", False)  # eget ställe även om något annat ligger intill
    if gammal:  # id:t behålls, så att sparade favoriter hittar rätt
        # Orten behålls, utom när listan rättar ett läge som var helt fel
        flyttad = "lat" in k and abs(k["lat"] - gammal["lat"]) + abs(k["lon"] - gammal["lon"]) > 0.1
        namn = {gammal["namn"], *gammal.get("andra_namn", []), *k.get("andra_namn", [])}
        namn = {n for n in namn if n.lower() != k["namn"].lower()}
        gammal.update({"kallor": gammal["kallor"] + [kalla], **k, "ort": flyttad and k.get("ort") or gammal.get("ort") or k.get("ort"), "andra_namn": sorted(namn)})
        if not namn:
            del gammal["andra_namn"]
    else:
        ny = {"id": hashlib.sha1(kalla.encode()).hexdigest()[:10], "kallor": [kalla], **k}
        for p in [r for r in res if not egen and r["kategori"] in NYA and r["kallor"][0].startswith(("overture", "wikidata")) and abs(r["lat"] - ny["lat"]) < 0.05]:
            if avstand(ny, p) < 0.04 or samma_mal(ny, p, 4):
                slaihop(ny, p)
                res.remove(p)
        res.append(ny)
        perid[ny["id"]] = ny  # en senare lista kan förbättra det
# Dubbletter som någon har sett men som reglerna inte hittar
perid = {r["id"]: r for r in res}
for k in json.load(open(os.path.join(UT, "dubbletter.json"))):
    if k["behall"] in perid and k["ta_bort"] in perid:
        slaihop(perid[k["behall"]], perid[k["ta_bort"]])
        res.remove(perid[k["ta_bort"]])
        if "nytt_namn" in k:
            q = perid[k["behall"]]
            q["andra_namn"] = sorted({*q.get("andra_namn", []), q["namn"]} - {k["nytt_namn"]})
            q["namn"] = k["nytt_namn"]
# Domäner som bytt ägare och nu visar till exempel spelreklam får aldrig komma med, vilken källa de än kommer från
KAPADE = set(json.load(open(os.path.join(UT, "kapade.json"))))
for r in res:
    for f in ("webb", "guide", "servering"):
        if isinstance(r.get(f), str) and re.sub(r"^https?://(www\.)?|[/:?#].*$", "", r[f].lower()).encode("idna").decode() in KAPADE:
            del r[f]
# Enstaka rättningar: svenskt namn, egen text, eller ett ställe som ska bort
perid = {r["id"]: r for r in res}
for k in json.load(open(os.path.join(UT, "rattningar.json"))):
    r = perid.get(k["id"])
    if not r:
        print("rattningar.json: hittar inte", k)
    elif "bort" in k:
        res.remove(r)
    else:
        if "namn" in k:
            r["andra_namn"] = sorted({*r.get("andra_namn", []), r["namn"]} - {k["namn"]})
        r.update(k)
        for f in [f for f in r if r[f] is None]:  # null tar bort en uppgift, till exempel en webbadress som någon annan har tagit över
            del r[f]
# Säkra dubbletter: samma sort och samma namn bortsett från prickar, eller samma webbsida och ett gemensamt ord
bort = set()
for saker, orsak, km, a, b in misstankta(res):
    if saker and not {a["id"], b["id"]} & bort:
        # Behåll den med egen beskrivning, helst med å, ä och ö i namnet och flest källor
        a, b = sorted((a, b), key=lambda r: ("om" in r, not r["namn"].isascii(), len(r["kallor"])), reverse=True)
        slaihop(a, b)
        bort.add(b["id"])
        print(f"slår ihop ({orsak}, {km:.2f} km): {a['namn']} + {b['namn']}")
res = [r for r in res if r["id"] not in bort]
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
    if "ort" not in r:
        o = min(ORTER, key=lambda o: avstand(r, dict(lat=o[2], lon=o[3])))
        if avstand(r, dict(lat=o[2], lon=o[3])) < 12:
            r["ort"] = o[0]
    if "webb" not in r and "oppet" in r:
        r["webb"] = r["oppet"]["kalla"]

with open(os.path.join(UT, "stallen.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in res) + "\n]\n")
print(len(res), "ställen ut")
for k, n in collections.Counter(r["kategori"] for r in res).most_common():
    v = [r for r in res if r["kategori"] == k]
    print(f"  {k:18}{n:5}  servering {sum('servering' in r for r in v):4}  webb/social {sum('webb' in r or 'social' in r for r in v):4}")
