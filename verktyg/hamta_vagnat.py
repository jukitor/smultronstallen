#!/usr/bin/env python3
"""Bygger vägnätet för "Längs vägen" (data/vagnat.json) av Overture Maps. Kräver: pip install pyarrow shapely

  python3 verktyg/hamta_vagnat.py [overture-version]

Vägnätet är grovt: motorvägar till och med sekundära vägar, knutpunkter avrundade till cirka 100 meter.
Det räcker för att hitta ställen längs vägen. Själva navigeringen sköter telefonens kartapp.

Format: {"n": [lat, lon, ...] (tusendels grader),
         "e": [[nod a, nod b, vägklass 0-3, längd i 100 m, lat, lon, ... mellanpunkter], ...]}
"""
import collections, json, math, os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely
from shapely.ops import substring

V = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
KLASS = {"motorway": 0, "trunk": 1, "primary": 2, "secondary": 3}
a = {"anonymous": True, "region": "us-west-2"}
if os.environ.get("HTTPS_PROXY"): a["proxy_options"] = os.environ["HTTPS_PROXY"]
if os.environ.get("SSL_CERT_FILE"): a["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
b = lambda k: pc.field("bbox", k)
d = ds.dataset(f"overturemaps-us-west-2/release/{V}/theme=transportation/type=segment", filesystem=fs.S3FileSystem(**a), format="parquet")
rader = d.to_table(columns=["geometry", "class", "connectors"], filter=(b("xmin") > 10.0) & (b("xmin") < 24.3) & (b("ymin") > 55.0) & (b("ymin") < 69.2)
                   & (pc.field("subtype") == "road") & pc.field("class").isin(list(KLASS))).to_pylist()
karta = json.load(open(f"{DATA}/karta.json"))
sverige = shapely.union_all([shapely.Polygon(p[0]).buffer(0) for p in karta["land"]]).buffer(0.02)
shapely.prepare(sverige)
print(len(rader), "segment", flush=True)

antal = collections.Counter(k["connector_id"] for r in rader for k in r["connectors"] or [])
nyckel = lambda p: (round(p[1] * 1000), round(p[0] * 1000))


def langd(l):
    return sum(math.hypot((y2 - y1) * 111.2, (x2 - x1) * 111.2 * math.cos(math.radians(y1))) for (x1, y1), (x2, y2) in zip(l, l[1:]))


# Dela segmenten där de möter andra vägar
graf = collections.defaultdict(dict)  # nod -> {granne: (kostnad, klass, längd, punkter)}
FART = [108, 88, 75, 65]


def lagg(p, q, kl, km, mitt):
    if p == q:
        return
    kost = km / FART[kl]
    if q not in graf[p] or graf[p][q][0] > kost:
        graf[p][q] = (kost, kl, km, mitt)
        graf[q][p] = (kost, kl, km, mitt[::-1])


for r in rader:
    g = shapely.from_wkb(r["geometry"])
    if not sverige.intersects(g):
        continue
    at = sorted({0.0, 1.0} | {k["at"] for k in r["connectors"] or [] if antal[k["connector_id"]] > 1})
    for s, t in zip(at, at[1:]):
        l = list(substring(g, s, t, normalized=True).coords)
        if len(l) > 1:
            lagg(nyckel(l[0]), nyckel(l[-1]), KLASS[r["class"]], langd(l), [nyckel(x) for x in l[1:-1]])

# Ta bort knutpunkter som bara binder ihop två bitar av samma väg
for n in list(graf):
    g = graf[n]
    if len(g) == 2:
        p, q = g
        if g[p][1] == g[q][1] and q not in graf[p]:
            (_, kl, k1, m1), (_, _, k2, m2) = graf[p][n], g[q]
            del graf[p][n], graf[q][n], graf[n]
            lagg(p, q, kl, k1 + k2, m1 + [n] + m2)

# Bara sammanhängande nät av rimlig storlek (fastlandet, Gotland ...)
kvar, sedda = set(), set()
for s in list(graf):
    if s in sedda: continue
    del_, ko = {s}, [s]
    while ko:
        for m in graf[ko.pop()]:
            if m not in del_: del_.add(m); ko.append(m)
    sedda |= del_
    if len(del_) >= 40:
        kvar |= del_; print("nät med", len(del_), "knutpunkter")
nr = {n: i for i, n in enumerate(sorted(kvar))}
e = []
for p in nr:
    for q, (_, kl, km, mitt) in graf[p].items():
        if p < q:
            l = shapely.LineString([p, *mitt, q]).simplify(1.6).coords[1:-1]
            e.append([nr[p], nr[q], kl, max(1, round(km * 10)), *(int(v) for x in l for v in x)])
json.dump({"n": [v for n in nr for v in n], "e": e}, open(f"{DATA}/vagnat.json", "w"), separators=(",", ":"))
print(len(nr), "knutpunkter", len(e), "vägar")
