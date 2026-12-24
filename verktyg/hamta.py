#!/usr/bin/env python3
"""Hämtar rådata till smultronställedatabasen. Kräver: pip install pyarrow

  python3 verktyg/hamta.py <rådatamapp> [overture-version]

Källor: Overture Maps (places samt OpenStreetMap-objekt i buildings/land_use) och Wikidata.
"""
import json, os, sys, urllib.parse, urllib.request
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

UT = sys.argv[1]
VERSION = sys.argv[2] if len(sys.argv) > 2 else "2026-12-16.0"
NAMN = r"(?i)hembygd|gammelg.rd|sockenstug|fornstug|bygdemuseum|sockenmuseum|kaf[eé]|caf[eé]"
SPARQL = """SELECT ?i ?iLabel ?c ?w ?tLabel WHERE { ?i wdt:P17 wd:Q34; rdfs:label ?l; wdt:P625 ?c.
 FILTER(LANG(?l)="sv") FILTER(CONTAINS(LCASE(?l),"hembygdsgård")||CONTAINS(LCASE(?l),"gammelgård"))
 OPTIONAL{?i wdt:P856 ?w} OPTIONAL{?i wdt:P31 ?t}
 SERVICE wikibase:label{bd:serviceParam wikibase:language "sv,en".} }"""

MUSEER = """SELECT ?i (SAMPLE(?l) AS ?namn) (SAMPLE(?p) AS ?c) (SAMPLE(?ww) AS ?w) (SAMPLE(?a) AS ?wp) (SAMPLE(?d) AS ?om)
 (GROUP_CONCAT(DISTINCT ?tl;separator="|") AS ?typer) WHERE { ?i wdt:P17 wd:Q34; wdt:P625 ?p; wdt:P31 ?t; rdfs:label ?l. ?t wdt:P279* wd:Q33506.
 FILTER(LANG(?l)="sv") OPTIONAL{?t rdfs:label ?tl FILTER(LANG(?tl)="sv")} OPTIONAL{?i wdt:P856 ?ww}
 OPTIONAL{?a schema:about ?i; schema:isPartOf <https://sv.wikipedia.org/>} OPTIONAL{?i schema:description ?d FILTER(LANG(?d)="sv")}
 FILTER NOT EXISTS{?i wdt:P576 ?x} FILTER NOT EXISTS{?i wdt:P3999 ?y} } GROUP BY ?i"""

os.makedirs(UT, exist_ok=True)
s3 = {"anonymous": True, "region": "us-west-2"}
if os.environ.get("HTTPS_PROXY"):
    s3["proxy_options"] = os.environ["HTTPS_PROXY"]
if os.environ.get("SSL_CERT_FILE"):
    s3["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
s3 = fs.S3FileSystem(**s3)

for tema, typ in (("places", "place"), ("buildings", "building"), ("base", "land_use")):
    d = ds.dataset(f"overturemaps-us-west-2/release/{VERSION}/theme={tema}/type={typ}", filesystem=s3, format="parquet")
    b = lambda k: pc.field("bbox", k)
    f = (b("xmin") > 10.9) & (b("xmin") < 24.2) & (b("ymin") > 55.3) & (b("ymin") < 69.1)
    if typ != "place":
        f = f & pc.match_substring_regex(pc.field("names", "primary"), NAMN)
    t = d.to_table(columns=[c for c in d.schema.names if c != "geometry"], filter=f)
    pq.write_table(t, os.path.join(UT, typ + ".parquet"))
    print(typ, t.num_rows)

for fil, fraga in (("wikidata", SPARQL), ("museer", MUSEER)):
    r = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": fraga}).encode(),
        headers={"Accept": "application/sparql-results+json", "User-Agent": "smultronstallen-datainsamling/0.1"})
    wd = json.load(urllib.request.urlopen(r, timeout=90))
    json.dump(wd, open(os.path.join(UT, fil + ".json"), "w"))
    print(fil, len(wd["results"]["bindings"]))
