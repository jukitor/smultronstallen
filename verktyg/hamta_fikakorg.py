#!/usr/bin/env python3
"""Bygger data/fikakorg.json: rastplatser och ställen för medhavd fika. Kräver: pip install pyarrow shapely

Källor: Overture Maps, och OpenStreetMaps rastplatser och picknickplatser ur HOT:s öppna Sverigeuttag (de saknas i Overture).

  python3 verktyg/hamta_fikakorg.py <rådatamapp> [overture-version]

Rådatamappen fylls första gången (några minuter) och återanvänds sedan. Kör bygg_databas.py efteråt.
Bara platser med parkering nära kommer med: appen är till för stopp på en bilresa.
"""
import collections, json, math, os, re, sys, urllib.request
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely

RA, V = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "2026-12-16.0"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
b, falt = lambda k: pc.field("bbox", k), pc.field
RUTA = (b("xmin") > 10.9) & (b("xmin") < 24.2) & (b("ymin") > 55.3) & (b("ymin") < 69.1)
KALLOR = {
    "infrastructure": ("base", ["bbox", "class", "names", "source_tags", "sources"], falt("class").isin(["viewpoint", "observation", "parking", "toilets", "picnic_table"])),
    "land": ("base", ["bbox", "class", "names", "source_tags", "sources"], falt("class") == "beach"),
    "place": ("places", ["id", "bbox", "names", "addresses", "confidence", "operating_status", "websites", "sources"],
              pc.match_substring_regex(falt("names", "primary"), r"(?i)rastplats|rastst.lle|utsiktsplats|utsiktspunkt|grillplats|badplats|picknickplats")),
}


def las(typ):
    fil = os.path.join(RA, f"fk_{typ}.parquet")
    if not os.path.exists(fil):
        a = {"anonymous": True, "region": "us-west-2"}
        if os.environ.get("HTTPS_PROXY"): a["proxy_options"] = os.environ["HTTPS_PROXY"]
        if os.environ.get("SSL_CERT_FILE"): a["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
        tema, kol, f = KALLOR[typ]
        d = ds.dataset(f"overturemaps-us-west-2/release/{V}/theme={tema}/type={typ}", filesystem=fs.S3FileSystem(**a), format="parquet")
        os.makedirs(RA, exist_ok=True)
        pq.write_table(d.to_table(columns=kol, filter=RUTA & f), fil)
    ut = []
    for r in pq.read_table(fil).to_pylist():
        x = r["bbox"]
        ut.append({**r, "lat": (x["ymin"] + x["ymax"]) / 2, "lon": (x["xmin"] + x["xmax"]) / 2, "namn": ((r["names"] or {}).get("primary") or "").strip(),
                   "tagg": dict(r.get("source_tags") or [])})
    return ut


HOT = "https://production-raw-data-api.s3.amazonaws.com/ISO3/SWE/_layers/osm/"


def las_osm(lager, nyckel, varden):
    fil = os.path.join(RA, f"hot_{lager}.parquet")
    if not os.path.exists(fil):  # vägarna är drygt en halv gigabyte
        urllib.request.urlretrieve(HOT + lager + ".parquet", fil + ".del")
        os.rename(fil + ".del", fil)
    t = ds.dataset(fil).to_table(columns=["id", "name", "bbox"], filter=falt(nyckel).isin(varden))
    return [{"osm": r["id"], "namn": (r["name"] or "").strip(), "tagg": {}, "lat": (r["bbox"]["ymin"] + r["bbox"]["ymax"]) / 2, "lon": (r["bbox"]["xmin"] + r["bbox"]["xmax"]) / 2} for r in t.to_pylist()]


def meter(a, b):
    return 111200 * math.hypot(a["lat"] - b["lat"], (a["lon"] - b["lon"]) * math.cos(math.radians(a["lat"])))


class Rutnat:
    def __init__(self, lista):
        self.r = collections.defaultdict(list)
        for p in lista: self.r[int(p["lat"] * 100), int(p["lon"] * 50)].append(p)

    def narmast(self, p):
        return self.vilken(p)[0]

    def vilken(self, p):
        y, x = int(p["lat"] * 100), int(p["lon"] * 50)
        return min(((meter(p, q), q) for i in (-1, 0, 1) for j in (-1, 0, 1) for q in self.r[y + i, x + j]), key=lambda t: t[0], default=(9e9, None))


infra, strand, plats = las("infrastructure"), las("land"), las("place")
privat = lambda p: p["tagg"].get("access") in ("private", "no", "customers", "permit")
raster, picknick = las_osm("roads", "highway", ["rest_area"]), las_osm("points_of_interest", "tourism", ["picnic_site"])
rast, pick = Rutnat(raster), Rutnat(picknick)
parkering = Rutnat(raster + [p for p in infra if p["class"] == "parking" and not privat(p)])
toalett = Rutnat([p for p in infra if p["class"] == "toilets" and not privat(p)])
bord = Rutnat([p for p in infra if p["class"] == "picnic_table"])
karta = json.load(open(f"{DATA}/karta.json"))
sverige = shapely.union_all([shapely.Polygon(p[0]).buffer(0) for p in karta["land"]]).buffer(0.005)
shapely.prepare(sverige)

SORT = [("rastplats", "rastplats", r"(?i)rastplats|rastställe"), ("grillplats", "rastplats", r"(?i)grillplats|picknickplats"), ("bad", "badplats", r"(?i)badplats"), ("utsikt", "utsikt", r"(?i)utsikts(plats|punkt)")]
NAMN = {"picknick": "Picknickplats", "rastplats": "Rastplats", "grillplats": "Grillplats", "bad": "Badplats", "utsikt": "Utsiktsplats", "torn": "Utsiktstorn", "fagel": "Fågeltorn"}
MAX = {"picknick": 300, "rastplats": 400, "grillplats": 300, "bad": 300, "utsikt": 300, "torn": 400, "fagel": 500}  # meter till parkering
BORT = r"(?i)hund|camping|restaurang|kiosk|caf[eé]|kaf[eé]|\bAB\b|förening|naturist|nudist|hotell|stugor|flyg|kontroll|control|mobil|pariserhjul|vandring|näköala|lintuto"
kand = []
for p in plats:
    if not any((a.get("country") or "") == "SE" for a in p["addresses"] or []) or p["operating_status"] not in (None, "open") or re.search(BORT, p["namn"]): continue
    sort, kat = next((s, k) for s, k, m in SORT if re.search(m, p["namn"]) or s == "utsikt")
    kand.append((sort, kat, p, "overture:" + p["id"], p["confidence"] or 0))
for p in infra + strand:
    k, t = p["class"], p["tagg"]
    if privat(p) or re.search(BORT, p["namn"]): continue
    if k == "observation":
        if not re.search(r"(?i)fågel|utsikt|torn", p["namn"]) or re.search(r"(?i)klock|kyrk|vatten|radio|brand", p["namn"]): continue
        sort = "fagel" if "fågel" in p["namn"].lower() else "torn"
    elif k == "viewpoint": sort = "fagel" if "fågeltorn" in p["namn"].lower() else "utsikt"
    elif k == "beach" and p["namn"]: sort = "bad"
    else: continue
    kand.append((sort, "badplats" if sort == "bad" else "utsikt", p, "osm:" + p["sources"][0]["record_id"].split("@")[0], 2))

# Sist, så att namngivna ställen intill går före
kand += [(sort, "rastplats", p, "osm:" + p["osm"][0] + p["osm"].split("/")[1], saker) for sort, lista, saker in (("rastplats", raster, 0), ("picknick", picknick, -1)) for p in lista if not re.search(BORT, p["namn"])]

ut, nat = [], collections.defaultdict(list)
stat = collections.Counter()
for sort, kat, p, kalla, saker in sorted(kand, key=lambda k: (-k[4], not k[2]["namn"], k[3])):
    if not shapely.contains_xy(sverige, p["lon"], p["lat"]): stat["utomlands"] += 1; continue
    if sort == "rastplats" and "osm" not in p:  # namnet kommer från Overture, det säkraste läget från OpenStreetMap
        d, q = rast.vilken(p)
        if d < 500: p = {**p, "lat": q["lat"], "lon": q["lon"]}
    par, vid = parkering.narmast(p), pick.narmast(p)
    # En namnlös utsiktsplats tas bara med om den ligger alldeles vid parkeringen
    if par > (MAX[sort] if p["namn"] else 100): stat[sort + " långt från bilen"] += 1; continue
    y, x = int(p["lat"] * 100), int(p["lon"] * 50)
    if any(meter(p, q) < (250 if sort == "picknick" else 400 if q["kategori"] == kat and q["sort"] == sort else 60) for i in (-1, 0, 1) for j in (-1, 0, 1) for q in nat[y + i, x + j]): stat[sort + " dubblett"] += 1; continue
    if sort != "rastplats" and any(q["namn"].lower() == p["namn"].lower() and meter(p, q) < 5000 for q in ut): stat[sort + " samma namn"] += 1; continue
    om = [NAMN[sort] + "."] if p["namn"] and sort in ("picknick", "grillplats", "torn", "fagel") else []
    if par >= 100: om.append(f"Parkering ungefär {round(par / 50) * 50} m bort.")
    elif sort != "rastplats": om.append("Parkering intill.")
    if sort != "picknick" and vid < 250: om.append("Picknickplats intill.")
    if bord.narmast(p) < 100 or p["tagg"].get("picnic_table") == "yes": om.append("Picknickbord.")
    if toalett.narmast(p) < 200: om.append("Toalett i närheten.")
    webb = p["tagg"].get("website") or next(iter(p.get("websites") or []), None)
    rad = {"kalla": kalla, "egen": True, "namn": p["namn"] or NAMN[sort], "kategori": kat, "taggar": [kat], "lat": round(p["lat"], 5), "lon": round(p["lon"], 5), **({"om": " ".join(om)} if om else {})}
    if webb and webb.startswith("http") and not re.search(r"facebook|instagram|@", webb): rad["webb"] = webb
    ut.append(rad); nat[y, x].append({**rad, "sort": sort}); stat[sort + " MED"] += 1
print(*sorted(stat.items()), sep="\n")
ut.sort(key=lambda r: (r["kategori"], -r["lat"]))
with open(f"{DATA}/fikakorg.json", "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in ut) + "\n]\n")
print(len(ut), "platser")
