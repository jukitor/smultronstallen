#!/usr/bin/env python3
"""Bygger registret över småbyar, stadsdelar, öar och kommuner (data/smaorter.json) av Overture Maps.
Städer och större byar ligger i data/orter.json, som byggs av hamta_karta.py.
Kräver: pip install pyarrow shapely

  python3 verktyg/hamta_orter.py [overture-version]

Format: { kommun: [invånare i största orten, [[namn, lat, lon, sort, andra namn], ...]] }
Sort: 0 by, 1 liten stadsdel, 2 stadsdel, 3 ö, 4 kommun
"""
import json, math, os, sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely
from shapely.ops import unary_union

V = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
a = {"anonymous": True, "region": "us-west-2"}
if os.environ.get("HTTPS_PROXY"): a["proxy_options"] = os.environ["HTTPS_PROXY"]
if os.environ.get("SSL_CERT_FILE"): a["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
S3 = fs.S3FileSystem(**a)
b = lambda k: pc.field("bbox", k)
SV = (b("xmin") > 10.0) & (b("xmin") < 24.3) & (b("ymin") > 55.0) & (b("ymin") < 69.2)


def las(tema, typ, kol, f):
    d = ds.dataset(f"overturemaps-us-west-2/release/{V}/theme={tema}/type={typ}", filesystem=S3, format="parquet")
    t = d.to_table(columns=kol, filter=f).to_pylist()
    print(typ, len(t), flush=True)
    return t


with ThreadPoolExecutor(3) as p:
    land = p.submit(las, "divisions", "division_area", ["geometry"], (pc.field("subtype") == "country") & (pc.field("country") == "SE") & (pc.field("class") == "land"))
    platser = p.submit(las, "divisions", "division", ["names", "class", "subtype", "population", "bbox", "hierarchies"], pc.field("country") == "SE")
    oar = p.submit(las, "base", "land", ["names", "geometry"], SV & (pc.field("class") == "island"))
    land, platser, oar = (x.result() for x in (land, platser, oar))

km = lambda la1, lo1, la2, lo2: math.hypot((la2 - la1) * 111.2, (lo2 - lo1) * 111.2 * math.cos(math.radians(la1)))
stora = defaultdict(list)
for namn, _, la, lo, _ in json.load(open(f"{DATA}/orter.json")):
    stora[namn].append((la, lo))
SORT = {"locality": 0, "neighborhood": 1, "microhood": 1, "macrohood": 2, "county": 4}
folk, rader, rutor = defaultdict(int), [], defaultdict(list)
for r in platser:
    if not r["names"] or r["subtype"] not in SORT:
        continue
    h = {x["subtype"]: x["name"] for x in (r["hierarchies"] or [[]])[0]}
    namn, kommun, la, lo = r["names"]["primary"], h["county"], round(r["bbox"]["ymin"], 3), round(r["bbox"]["xmin"], 3)
    folk[kommun] = max(folk[kommun], r["population"] or 0) if r["subtype"] == "locality" else folk[kommun]
    rutor[int(la * 10), int(lo * 5)].append((la, lo, kommun))
    if r["class"] in ("city", "town", "village"):
        continue
    andra = {x["value"] for x in r["names"]["rules"] or [] if x["language"] in (None, "sv")} - {namn}
    rader.append((SORT[r["subtype"]], namn, la, lo, kommun, sorted(andra)))

sv = unary_union([shapely.from_wkb(r["geometry"]) for r in land])
shapely.prepare(sv)
for r in oar:
    g = shapely.from_wkb(r["geometry"])
    if not r["names"] or not r["names"]["primary"]:
        continue
    c = g.representative_point()
    if g.area * 111.2 ** 2 * math.cos(math.radians(c.y)) < 0.3 or not sv.intersects(c):
        continue
    nara = [x for i in (-1, 0, 1) for j in (-1, 0, 1) for x in rutor[int(c.y * 10) + i, int(c.x * 5) + j]]
    if nara:
        rader.append((3, r["names"]["primary"], round(c.y, 3), round(c.x, 3), min(nara, key=lambda x: km(c.y, c.x, x[0], x[1]))[2], []))

ut, sedda = defaultdict(list), defaultdict(list)
for sort, namn, la, lo, kommun, andra in sorted(rader, key=lambda r: (r[0] == 3, -r[0], r[1])):
    # Samma namn på samma plats räcker en gång
    if any(km(la, lo, *x) < (15 if sort == 3 else 3) for x in stora[namn]) or any(km(la, lo, *x) < 2 for x in sedda[namn]):
        continue
    sedda[namn].append((la, lo))
    ut[kommun].append([namn, la, lo, sort] + ([" ".join(andra)] if andra else []))
with open(f"{DATA}/smaorter.json", "w") as f:
    f.write("{\n" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:" + json.dumps([folk[k], sorted(v)], ensure_ascii=False, separators=(",", ":")) for k, v in sorted(ut.items())) + "\n}\n")
print(len(ut), "kommuner,", sum(map(len, ut.values())), "platser")
