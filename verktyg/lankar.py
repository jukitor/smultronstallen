#!/usr/bin/env python3
"""Kontrollerar att webbadresserna i appen fungerar och inte har tagits över av någon annan.

  python3 verktyg/lankar.py kolla MAPP [regexp för värden]   hämtar varje adress en gång, kan avbrytas och köras igen
  python3 verktyg/lankar.py visa MAPP [sort]                 visar det som behöver granskas av en människa

Läser robots.txt precis som omrade.py och rör inte SPARRADE. Facebook och Instagram går inte att kontrollera utan inloggning.
Kräver att miljöns nätverk är öppet, annars ser alla adresser döda ut.
Rättelser skrivs i data/rattningar.json: ny "webb", eller null för att ta bort adressen."""
import collections, concurrent.futures, html, json, os, re, subprocess, sys, time, unicodedata, urllib.parse
from omrade import AGENT, PERSON, SPARRADE, VAKT, robots, stallen

SOCIALA = re.compile(r"(^|\.)(facebook|instagram|twitter|x|tradera|google|youtube|tripadvisor)\.\w+$")
SPEL = re.compile(r"casino|kasino|\bbetting\b|spelbolag|\bslots?\b|slot gacor|\bjudi\b|togel|poker online|казино|1xbet|vavada|free spins|odds(?:bonus|sajt)|viagra|cialis|escort|\bporn|onlyfans|snabblån|lån utan uc|crypto(?:currency)? trading", re.I)
PARKERAD = re.compile(r"domain (?:is |name is |may be )?(?:for sale|parked|has expired)|buy this domain|this domain|parked (?:free|domain)|domänen? (?:är |kan vara )?(?:till salu|parkerad|registrerad|ledig)|hugedomains|sedoparking|afternic|dan\.com|loopia parking|webbplatsen är (?:inte|ej) (?:publicerad|konfigurerad)|account (?:has been )?suspended|default web ?page|index of /|website is (?:no longer|not) available|under (?:construction|konstruktion|uppbyggnad)", re.I)


def ord_i(s):
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    return set(re.findall(r"[a-z]{4,}", s))


ALLMANNA = ord_i("museum museet gård gården cafe kafé café gårdsbutik hembygdsgård hembygdsförening butik loppis konditori bageri antik lanthandel sommarcafé trädgård trädgårdscafé kommunhus stadshus kommun svenska gamla våffelstuga hembygdsmuseum")


def doman(u):
    v = (urllib.parse.urlsplit(u).hostname or "").removeprefix("www.")
    return ".".join(v.split(".")[-2:])


def sakert(u):
    """Molnmiljön når bara https, så gamla http-adresser provas med https i stället"""
    return re.sub(r"^http://", "https://", u)


def finns(vard):
    """Frågar DNS om domänen finns kvar. True, False eller None om det inte gick att få svar"""
    r = subprocess.run(["curl", "-s", "-m", "15", "-G", "--data-urlencode", "name=" + vard, "https://dns.google/resolve"], capture_output=True)
    try:
        d = json.loads(r.stdout)
        return bool(d.get("Answer")) if d["Status"] in (0, 3) else None
    except (ValueError, KeyError):
        return None


def hamta(u, hopp=3):
    kod, till, ut, t = hamta_en(sakert(u))
    if ut and till.startswith("http://") and hopp:  # skickas vidare till http
        return hamta(till, hopp - 1)
    return kod, till, ut, t


def hamta_en(u):
    r = subprocess.run(["curl", "-sL", "--compressed", "-m", "20", "--max-redirs", "8", "-A", AGENT, "-w", "\n%{http_code}\t%{url_effective}\t%{exitcode}", u], capture_output=True)
    kropp, _, slut = r.stdout.rpartition(b"\n")
    kod, till, ut = slut.decode("utf-8", "replace").split("\t")
    m = re.search(rb"charset=[\"']?([\w-]+)", kropp[:3000])
    try:
        t = kropp.decode(m[1].decode() if m else "utf-8", "replace")
    except LookupError:
        t = kropp.decode("utf-8", "replace")
    return int(kod), till, int(ut), t


def kolla_en(u, namn):
    kod, till, ut, t = hamta(u)
    r = {"u": u, "kod": kod, "curl": ut}
    if ut:
        r["finns"] = finns(urllib.parse.urlsplit(till or u).hostname)
    if till.rstrip("/") != u.rstrip("/"):
        r["till"] = till
    ti = re.search(r"<title[^>]*>(.*?)</title>", t, re.S | re.I)
    b = re.sub(r"<(script|style|svg|noscript)\b[\s\S]*?</\1>", " ", t, flags=re.I)
    b = PERSON.sub("", re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", b))).strip())
    r["titel"], r["text"], r["langd"] = ti and html.unescape(ti[1]).strip()[:120], b[:350], len(b)
    if VAKT.search(t[:5000]):
        r["vakt"] = True
    r["spel"] = len(SPEL.findall(b + " " + (r["titel"] or "")))
    r["parkerad"] = bool(PARKERAD.search(b[:3000] + (r["titel"] or "")))
    r["traff"] = bool(ord_i(b + (r["titel"] or "")) & (ord_i(namn) - ALLMANNA))
    return r


def kolla(mapp, monster="."):
    os.makedirs(mapp, exist_ok=True)
    fil = os.path.join(mapp, "lankar.jsonl")
    klara = {json.loads(l)["u"] for l in open(fil)} if os.path.exists(fil) else set()
    vard = collections.defaultdict(dict)
    for p in stallen():
        for f in ("webb", "guide"):
            u = p.get(f)
            h = u and urllib.parse.urlsplit(u).hostname
            if u and u not in klara and not SOCIALA.search(h) and re.search(monster, h):
                vard[h][u] = " ".join([p["namn"], p.get("ort") or "", *p.get("andra_namn", [])])
    ut, slut = open(fil, "a"), time.time() + 1500

    def en_vard(par):
        for u, namn in par[1].items():
            if time.time() > slut:
                return
            try:
                ja, vanta, varfor = robots(sakert(u))
                if not ja and "gick inte" not in varfor:
                    r = {"u": u, "hoppad": varfor}
                else:  # robots.txt som inte går att läsa: en enda begäran, för att se om sidan lever
                    r = kolla_en(u, namn)
                    time.sleep(vanta)
            except Exception as e:
                r = {"u": u, "kod": 0, "curl": -1, "fel": repr(e)[:150]}
            ut.write(json.dumps(r, ensure_ascii=False) + "\n")
            ut.flush()
            if r.get("vakt") or r.get("kod") in (403, 429):
                return  # webbplatsen vill inte bli läst automatiskt
    with concurrent.futures.ThreadPoolExecutor(20) as e:
        list(e.map(en_vard, sorted(vard.items(), key=lambda x: -len(x[1]))))
    print(sum(map(len, vard.values())), "adresser att kolla,", sum(1 for _ in open(fil)), "klara totalt")


def sort(r):
    if "hoppad" in r:
        return "hoppad"
    if r.get("spel", 0) >= 3 and not r.get("vakt"):
        return "spel"
    if r["kod"] in (404, 410):
        return "borta"
    if r.get("curl"):
        return "nere" if r.get("finns") is False else "svarar_inte"
    if r.get("vakt") or r["kod"] in (401, 403, 405, 406, 429, 503):
        return "okand"
    if r["kod"] >= 400:
        return "serverfel"
    if r.get("parkerad"):
        return "parkerad"
    if r.get("till") and doman(r["till"]) != doman(r["u"]):
        return "flyttad"
    return "ok" if r["traff"] else "tom" if r["langd"] < 200 else "ingen_traff"


def visa(mapp, vilken=None):
    R = list({r["u"]: r for r in map(json.loads, open(os.path.join(mapp, "lankar.jsonl")))}.values())
    print(dict(collections.Counter(map(sort, R))))
    if vilken:
        P = collections.defaultdict(list)
        for p in stallen():
            for f in ("webb", "guide"):
                if p.get(f):
                    P[p[f]].append(f"{p['id']} {p['namn']}, {p.get('ort')} ({f}{', fb' if p.get('social') else ''})")
        for r in sorted((r for r in R if sort(r) == vilken), key=lambda r: r["u"]):
            print("##", r["u"], "->", r.get("till", ""), r.get("kod"), r.get("curl"), "|", "; ".join(P[r["u"]]), "|", r.get("titel") or "", "|", (r.get("text") or r.get("hoppad", ""))[:170])


if __name__ == "__main__":
    {"kolla": kolla, "visa": visa}[sys.argv[1]](*sys.argv[2:])
