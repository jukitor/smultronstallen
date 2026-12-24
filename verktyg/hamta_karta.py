#!/usr/bin/env python3
"""Bygger den inbyggda kartan (data/karta.json) och ortregistret (data/orter.json) av Overture Maps.
Kräver: pip install pyarrow shapely

  python3 verktyg/hamta_karta.py [overture-version]
"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely
from shapely.geometry import mapping
from shapely.ops import linemerge, unary_union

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


with ThreadPoolExecutor(4) as p:
    land = p.submit(las, "divisions", "division_area", ["geometry"], (pc.field("subtype") == "country") & (pc.field("country") == "SE") & (pc.field("class") == "land"))
    orter = p.submit(las, "divisions", "division", ["names", "class", "population", "bbox", "hierarchies"], (pc.field("country") == "SE") & (pc.field("subtype") == "locality"))
    sjoar = p.submit(las, "base", "water", ["geometry"], SV & (pc.field("subtype") == "lake") & ((b("xmax") - b("xmin")) > 0.05))
    vagar = p.submit(las, "transportation", "segment", ["geometry", "class"], SV & pc.field("class").isin(["motorway", "trunk", "primary"]))
    land, orter, sjoar, vagar = (x.result() for x in (land, orter, sjoar, vagar))

sv = unary_union([shapely.from_wkb(r["geometry"]) for r in land])
grovt = sv.simplify(0.002)
kart = {"land": [], "sjoar": [], "vagar": []}


def ringar(g, minsta):
    for y in getattr(g, "geoms", [g]):
        if y.geom_type == "Polygon" and y.area > minsta:
            yield [[[round(x, 3), round(z, 3)] for x, z in r.coords] for r in (y.exterior, *y.interiors)]


kart["land"] = list(ringar(grovt, 0.0002))
for r in sjoar:
    g = shapely.from_wkb(r["geometry"])
    if g.geom_type.endswith("Polygon") and g.area > 0.0012 and g.intersects(grovt):
        kart["sjoar"] += ringar(g.simplify(0.002), 0.0008)
shapely.prepare(grovt)
for klass in ("motorway", "trunk", "primary"):
    l = [g for r in vagar if r["class"] == klass and (g := shapely.from_wkb(r["geometry"])).intersects(grovt)]
    m = linemerge(l)
    for g in getattr(m, "geoms", [m]):
        if g.length > 0.01:
            kart["vagar"].append([0 if klass == "primary" else 1, [[round(x, 3), round(y, 3)] for x, y in g.simplify(0.0015).coords]])
json.dump(kart, open(f"{DATA}/karta.json", "w"), separators=(",", ":"))

ut = {}
for r in orter:
    if r["class"] in ("city", "town", "village") and r["names"]:
        h = (r["hierarchies"] or [[]])[0] or []
        lan = next((x["name"] for x in h if x["subtype"] == "region"), "")
        ut[r["names"]["primary"], lan] = [r["names"]["primary"], lan, round(r["bbox"]["ymin"], 4), round(r["bbox"]["xmin"], 4), r["population"] or 0]
o = sorted(ut.values(), key=lambda x: (-x[4], x[0]))
with open(f"{DATA}/orter.json", "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in o) + "\n]\n")
print({k: len(v) for k, v in kart.items()}, len(o), "orter", o[:3])
