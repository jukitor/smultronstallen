#!/usr/bin/env python3
"""Hjälper till att samla ställen för ett nytt område. Hela arbetsgången står i LAGG_TILL_OMRADE.md.

  omrade.py befintliga <ruta> [mönster]     ställen som redan finns i rutan
  omrade.py robots <adress>...              får vi läsa sidorna automatiskt?
  omrade.py sidkarta <adress till sitemap>  skriver ut alla sidadresser
  omrade.py hamta <mapp>                    hämtar sidorna i <mapp>/urls.txt till <mapp>/sidor.jsonl. Kör igen tills allt är klart
  omrade.py las <mapp> <från> <till> [tecken]   visar hämtade sidor som text
  omrade.py lage <rådatamapp> <ruta> <mönster>  söker namn och gatuadresser i Overture. Kräver duckdb
  omrade.py adress "Gatan 1, Orten"...      söker läge hos OpenStreetMap, en fråga i sekunden
  omrade.py lista <mapp> <område>           gör <mapp>/rader.txt till data/<område>.json

<ruta> är söder,väster,norr,öster i grader, till exempel 60.2,15.8,61.1,17.5. <mönster> är ett reguljärt uttryck.
"""
import concurrent.futures, gzip, html, json, math, os, re, subprocess, sys, time, urllib.parse

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
AGENT = "smultronstallen-datainsamling/0.1"
# Stänger en sida ute någon av de här så läser vi den inte, även om vårt eget namn inte står där
ROBOTAR = [AGENT, "ClaudeBot", "Claude-User", "anthropic-ai"]
# Webbplatser som inte vill bli lästa av AI eller som har robotkontroll. Tillåtelse ska vara skriftlig innan någon tas bort härifrån
SPARRADE = {"hembygd.se", "naturkartan.se", "visitsmaland.se", "visitskane.com", "visittrelleborg.se", "gavle.se", "jarvso.se", "roslagen.se", "destinationhalsingland.se", "ekomuseum.se", "visitvarmland.com"}
VAKT = re.compile(r"one moment, please|just a moment|checking your browser|enable javascript and cookies|captcha-delivery|verify you are human", re.I)
TAGGAR = set("hembygdsgard kyrkcafe sommarcafe tradgardscafe gardscafe slott_bruk_kvarn vaffelstuga bageri gardsbutik lanthandel loppis "
             "kaffestuga konditori hantverk museum fabod".split())
PERSON = re.compile(r"[\w.+-]+@[\w-]+\.\w+|(?:\+ ?\d{1,3}|\b0)[\d \-–/()]{6,}\d")


def curl(u, sek=20):
    """Ger (statuskod, innehåll). Kastar aldrig: 0 betyder att det inte gick att nå sidan"""
    r = subprocess.run(["curl", "-sL", "--compressed", "-m", str(sek), "-A", AGENT, "-w", "\n%{http_code}", u], capture_output=True)
    kropp, _, kod = r.stdout.rpartition(b"\n")
    if kropp[:2] == b"\x1f\x8b":
        kropp = gzip.decompress(kropp)
    return int(kod or 0), kropp.decode("utf-8", "replace")


def km(a, b):
    return math.hypot((a["lat"] - b["lat"]) * 111.2, (a["lon"] - b["lon"]) * 111.2 * math.cos(math.radians(a["lat"])))


def stallen():
    with open(os.path.join(DATA, "stallen.json")) as f:
        return json.load(f)


def kontrollerade():
    """Namn och ort för ställen som styrs av kontrollerat.json. Byts namnet i en områdeslista hittar bygget dem inte längre"""
    with open(os.path.join(DATA, "kontrollerat.json")) as f:
        return {(k.get("namn") or k["uppdaterar"], k.get("ort")) for k in json.load(f)}


def ruta(s):
    a = [float(x) for x in s.split(",")]
    assert len(a) == 4 and a[0] < a[2] and a[1] < a[3], "rutan ska vara söder,väster,norr,öster"
    return a


def befintliga(r, monster="."):
    s, v, n, o = ruta(r)
    t = [d for d in stallen() if s <= d["lat"] <= n and v <= d["lon"] <= o and re.search(monster, d["namn"] + " " + (d.get("ort") or ""), re.I)]
    print("id|namn|lat|lon|taggar|ort|O=egen text, G=guidelänk, W=egen webb, K=ändras i kontrollerat.json")
    K = kontrollerade()
    for d in sorted(t, key=lambda d: -d["lat"]):
        print(d["id"], d["namn"], round(d["lat"], 4), round(d["lon"], 4), ",".join(d["taggar"]), d.get("ort", ""),
              "".join(k for k, f in (("O", "om"), ("G", "guide"), ("W", "webb")) if d.get(f)) + "K" * ((d["namn"], d.get("ort")) in K), sep="|")
    print(len(t), "ställen")


def robotregler(t, agent):
    """Ger ([(tillåt, mönster)], väntetid) för agenten. Pythons egen urllib.robotparser missar grupper med tomrader i"""
    grupper, namn, nytt = {}, [], True
    for rad in t.lstrip("\ufeff").splitlines():
        nyckel, _, v = rad.split("#")[0].partition(":")
        nyckel, v = nyckel.strip().lower(), v.strip()
        if nyckel == "user-agent":
            namn = [v.lower()] if nytt else namn + [v.lower()]
            nytt = False
        elif nyckel in ("allow", "disallow", "crawl-delay"):
            nytt = True
            for n in namn:
                grupper.setdefault(n, []).append((nyckel, v))
    g = grupper.get(agent.split("/")[0].lower(), grupper.get("*", []))
    vanta = [float(v) for k, v in g if k == "crawl-delay" and re.fullmatch(r"[\d.]+", v)]
    return [(k == "allow", v) for k, v in g if k != "crawl-delay" and v], max(vanta, default=0)


def far_lasa(regler, vag):
    """Den längsta regeln som passar gäller, och vid lika längd vinner tillåt"""
    t = [(len(m), ja) for ja, m in regler if re.match(re.escape(m).replace(r"\*", ".*").replace(r"\$", "$"), vag)]
    return max(t)[1] if t else True


_robots = {}


def robots(u):
    """Ger (får läsas, väntetid i sekunder, förklaring)"""
    p = urllib.parse.urlsplit(u)
    if re.sub(r"^www\.", "", p.netloc) in SPARRADE:
        return False, 0, "står i SPARRADE i omrade.py"
    rot = f"{p.scheme}://{p.netloc}"
    if rot not in _robots:
        _robots[rot] = curl(rot + "/robots.txt")
    kod, t = _robots[rot]
    if kod in (404, 410) or kod == 200 and re.match(r"\s*<", t) and not VAKT.search(t):
        return True, 0.5, "ingen robots.txt"
    if kod != 200 or VAKT.search(t):
        _robots.pop(rot)
        return False, 0, ("webbplatsen har robotkontroll" if VAKT.search(t) else
                          "webbplatsen gick inte att nå, troligen spärrad av miljöns nätinställningar" if kod == 0 else f"robots.txt gick inte att läsa (svar {kod})")
    vag = (p.path or "/") + ("?" + p.query if p.query else "")
    R = {a: robotregler(t, a) for a in ROBOTAR}
    nej = [a for a in ROBOTAR if not far_lasa(R[a][0], vag)]
    return not nej, max(0.5, *(v for _, v in R.values())), "nej för " + ", ".join(nej) if nej else "ja"


def sidkarta(u, djup=0):
    kod, t = curl(u, 40)
    if kod != 200:
        print("svar", kod, u, file=sys.stderr)
    for l in re.findall(r"<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>", t, re.S):
        l = html.unescape(l)
        if re.search(r"\.xml(\.gz)?($|\?)", l) and djup < 2:
            time.sleep(0.5)
            sidkarta(l, djup + 1)
        else:
            print(l)


def lage_i(t):
    for m in (r'data-lat="([\d.]+)"[^>]*?data-l(?:ng|on)="([\d.]+)"', r"maps/place/([\d.]+),([\d.]+)", r"[?&](?:q|query|ll|center|destination)=([\d.]+)(?:,|%2C)([\d.]+)",
              r"/@([\d.]+),([\d.]+)", r'"?lat(?:itude)?"?\s*[:=]\s*"?([\d.]+)"?\s*,\s*"?(?:lng|lon|longitude)"?\s*[:=]\s*"?([\d.]+)'):
        for a, b in re.findall(m, t, re.I):
            try:
                if 55 < float(a) < 69.2 and 10.5 < float(b) < 24.3:
                    return float(a), float(b)
            except ValueError:
                pass
    return None, None


def hamta_sida(u, vanta):
    kod, t = curl(u)
    time.sleep(vanta)
    if kod != 200 or VAKT.search(t[:5000]):
        return {"u": u, "fel": kod if kod != 200 else "robotkontroll"}
    la, lo = lage_i(t)
    ti = re.search(r"<title[^>]*>(.*?)</title>", t, re.S)
    b = re.sub(r"<(script|style|svg|nav|footer|header|noscript)\b[\s\S]*?</\1>", " ", t)
    b = re.sub(r'<a [^>]*href="(https?[^"]*)"[^>]*>', r" [\1] ", b)
    b = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", b)))
    b = re.sub(r"(Kontaktperson(?:er)?:?) (?:[A-ZÅÄÖ][\w-]+ ?){1,3}", r"\1 ", PERSON.sub("", b))  # personuppgifter sparas inte ens tillfälligt
    return {"u": u, "namn": ti and re.split(r" [|–-] ", html.unescape(ti[1]).strip())[0], "lat": la, "lon": lo, "t": b[:20000], "kapad": len(b) > 20000}


def hamta(mapp):
    ut = os.path.join(mapp, "sidor.jsonl")
    alla = list(dict.fromkeys(x.strip() for x in open(os.path.join(mapp, "urls.txt")) if x.strip() and x[0] != "#"))
    klara = {json.loads(l)["u"] for l in open(ut)} if os.path.exists(ut) else set()
    slut, stoppade = time.time() + 75, set()
    hittills = {}
    for u in alla:
        if u not in klara:
            hittills.setdefault(urllib.parse.urlsplit(u).netloc, []).append(u)

    def en_vard(par):
        vard, us = par
        for u in us:
            if time.time() > slut:
                return
            ja, vanta, varfor = robots(u)
            if not ja and re.search("gick inte|robotkontroll", varfor):
                stoppade.add(f"{vard}: {varfor}")
                return
            r = hamta_sida(u, vanta) if ja else {"u": u, "fel": "robots.txt: " + varfor}
            if r.get("fel") in (401, 403, 429, "robotkontroll"):
                stoppade.add(f"{vard}: {r['fel']}")  # webbplatsen vill inte bli läst automatiskt: sluta direkt
                return
            if r.get("fel") == 0 or str(r.get("fel")).startswith("5"):
                print("  tillfälligt fel, försök igen:", r["fel"], u)
                continue
            spara(r)

    f = open(ut, "a")
    spara = lambda r: (f.write(json.dumps(r, ensure_ascii=False) + "\n"), f.flush())
    with concurrent.futures.ThreadPoolExecutor(4) as e:  # en sida i taget per webbplats
        list(e.map(en_vard, hittills.items()))
    f.close()
    r = [json.loads(l) for l in open(ut)]
    print(len(r), "av", len(alla), "klara,", sum("fel" in x for x in r), "med fel,", sum(bool(x.get("lat")) for x in r), "har läge")
    for x in r:
        if "fel" in x:
            print("  fel", x["fel"], x["u"])
    for s in stoppade:
        print("  STOPP", s, "(sluta där, se steg 4 i LAGG_TILL_OMRADE.md)")
    if len(r) < len(alla) and not stoppade:
        print("  Kör samma kommando igen för resten")


def las(mapp, fran, till, tecken="400"):
    D = stallen()
    for i, r in enumerate(json.loads(l) for l in open(os.path.join(mapp, "sidor.jsonl"))):
        if not int(fran) <= i < int(till) or "fel" in r:
            continue
        w = [x for x in re.findall(r"\[(https?://[^\]]*)\]", r["t"]) if urllib.parse.urlsplit(x).netloc != urllib.parse.urlsplit(r["u"]).netloc
             and not re.search(r"facebook\.com/(?:sharer|dialog)|(?:twitter|x)\.com/|linkedin|pinterest|instagram|youtube|tiktok|google\.\w+/maps|goo\.gl|whatsapp", x)]
        w = list(dict.fromkeys(w))
        t = re.sub(r"\s+", " ", re.sub(r"\[[^\]]*\]", "", r["t"])).strip()
        m = t.find(r["namn"] or "#")
        t = t[m:] if 0 <= m < 1500 else t
        n = sorted((round(km(r, d), 2), d["id"], d["namn"]) for d in D if abs(d["lat"] - r["lat"]) < 0.01)[:2] if r["lat"] else []
        print(f"{i} {r['namn']} | {r['lat']},{r['lon']} | {r['u']} | länkar: {' '.join(w[:8])[:600]} | i databasen: {[x for x in n if x[0] < 0.4]}{' | SIDAN ÄR AVKORTAD' * bool(r.get('kapad'))}\n   {t[:int(tecken)]}")


def lage(ra, r, monster):
    import duckdb
    s, v, n, o = ruta(r)
    q = f"""select names.primary, bbox.ymin, bbox.xmin, addresses[1].freeform, addresses[1].locality, websites[1], confidence from '{ra}/place.parquet'
            where bbox.ymin between {s} and {n} and bbox.xmin between {v} and {o} and coalesce(operating_status,'')<>'permanently_closed'"""
    for x in sorted(duckdb.connect().execute(q).fetchall(), key=lambda x: x[0] or ""):
        if re.search(monster, f"{x[0]} | {x[3]}", re.I):
            print(x[0], f"{x[1]:.5f},{x[2]:.5f}", x[3] or "", x[4] or "", x[5] or "", f"säkerhet {x[6]:.2f}", sep=" | ")


def adress(*fragor):
    for q in fragor:
        kod, t = curl("https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(dict(q=q, format="json", limit=2, countrycodes="se")))
        svar = json.loads(t) if kod == 200 and t.startswith("[") else []
        print(q, "->", " // ".join(f"{float(x['lat']):.5f},{float(x['lon']):.5f} ({x['addresstype']}) {x['display_name'][:70]}" for x in svar) or ("ingen träff" if kod == 200 else f"tillfälligt fel ({kod}), försök igen"), flush=True)
        time.sleep(1.2)


def lista(mapp, omrade):
    """Raderna: källa|läge|namn|taggar|om|webb|ort  (formatet beskrivs i LAGG_TILL_OMRADE.md)"""
    assert re.fullmatch(r"[a-z_]+", omrade), "området skrivs med små bokstäver utan å, ä och ö"
    fil = os.path.join(mapp, "sidor.jsonl")
    S = [json.loads(l) for l in open(fil)] if os.path.exists(fil) else []
    alla = stallen()
    K = kontrollerade()
    egna = lambda d: any(k.startswith(omrade + ":") for k in d["kallor"])
    DB, fel, ut, sedda = {d["id"]: d for d in alla}, [], [], set()
    for nr, rad in enumerate(open(os.path.join(mapp, "rader.txt")), 1):
        rad = rad.strip()
        if not rad or rad[0] == "#":
            continue
        falt = [x.strip() for x in rad.split("|")]
        klaga = lambda s: fel.append(f"rad {nr} ({falt[2] if len(falt) > 2 and falt[2] else rad[:40]}): {s}")
        if not 4 <= len(falt) <= 7:
            klaga(f"{len(falt)} fält, ska vara 4 till 7")
            continue
        kalla, plats, namn, taggar, om, webb, ort = (falt + [""] * 3)[:7]
        if kalla.isdigit() and (int(kalla) >= len(S) or "fel" in S[int(kalla)]):
            klaga(f"sida {kalla} finns inte i sidor.jsonl")
            continue
        sida = S[int(kalla)] if kalla.isdigit() else {}
        guide = sida.get("u") or (kalla if kalla.startswith("http") else None)
        o, gammal = {}, None
        if re.fullmatch(r"[0-9a-f]{10}@?", plats):
            gammal = DB.get(plats[:10])
            if not gammal:
                klaga(f"id {plats} finns inte")
                continue
            if (gammal["namn"], gammal.get("ort")) in K:
                klaga(f"{gammal['namn']} ändras i data/kontrollerat.json, inte här")
                continue
            o = {"namn": namn or gammal["namn"], "ersatter": gammal["id"]}
            la, lo = (sida.get("lat"), sida.get("lon")) if plats.endswith("@") else (gammal["lat"], gammal["lon"])
            if sida.get("lat") and km(sida, gammal) > 0.4:
                print(f"AVSTÅND rad {nr}: {o['namn']} ligger {km(sida, gammal):.1f} km från sidans läge {sida['lat']},{sida['lon']}")
            ort = ort or gammal.get("ort", "")
        else:
            o = {"namn": namn or sida.get("namn") or "", "egen": True}
            try:
                la, lo = map(float, plats.split(",")) if plats else (sida.get("lat"), sida.get("lon"))
            except ValueError:
                klaga(f"förstår inte läget {plats}")
                continue
        if not la or not (55 < la < 69.2 and 10.5 < lo < 24.3):
            klaga("saknar läge i Sverige")
            continue
        tg = [t for t in taggar.rstrip("*").split(",") if t] or (gammal and [gammal["kategori"], *(t for t in gammal["taggar"] if t != gammal["kategori"])]) or []
        for t in set(tg) - TAGGAR or ([] if tg else ["(tom)"]):
            klaga(f"okänd tagg {t}")
        if not o["namn"] or not ort:
            klaga("namn eller ort saknas")
        if PERSON.search(om + " " + webb) or re.search(r"/people/|profile\.php|/groups/", webb):
            klaga("innehåller en personuppgift eller en personlig sida")
        if len(om) > 170:
            klaga(f"beskrivningen är {len(om)} tecken, högst 170")
        if not tg:
            continue
        o.update(kategori=tg[0], taggar=tg, lat=round(la, 6), lon=round(lo, 6), ort=ort)
        if webb == "-":
            webb = ""
            if gammal and gammal.get("webb"):
                print(f"OBS rad {nr}: {o['namn']} behåller {gammal['webb']}, för - tar inte bort en gammal adress")
        elif not webb and gammal:
            webb = gammal.get("webb", "")
        if webb:
            m = re.match(r"(https?://)([^/]+)(.*)", webb)
            if not m:
                klaga(f"webbadressen ska börja med http: {webb}")
                continue
            o["webb"] = m[1] + m[2].encode("idna").decode() + m[3]
        if guide:
            o["guide"] = guide
        if om:
            o["om"] = om
        if taggar.endswith("*") or not taggar and gammal and gammal.get("servering"):
            o["servering"] = True
        if gammal and all(gammal.get(k) == v for k, v in o.items() if k not in ("ersatter", "lat", "lon")) and km(o, gammal) < 0.01 and not egna(gammal):
            print(f"OBS rad {nr}: {o['namn']} ändrar ingenting, ta bort raden")
        o["kalla"] = omrade + ":" + (gammal["id"] if gammal else (re.sub(r"^https?://", "", guide or "-") + "#" + o["namn"]))
        if o["kalla"] in sedda:
            klaga("samma ställe två gånger")
        sedda.add(o["kalla"])
        if not gammal:
            for d in alla:
                if km(o, d) < 0.12 and not egna(d):
                    print(f"NÄRA rad {nr}: {o['namn']} ligger {km(o, d) * 1000:.0f} m från {d['namn']} ({d['id']})")
        ut.append(o)
    if fel:
        sys.exit("Inget sparat. Rätta först:\n  " + "\n  ".join(fel))
    mal = os.path.join(DATA, omrade + ".json")
    gamla = json.load(open(mal)) if os.path.exists(mal) else []
    borta = {k["kalla"] for k in gamla} - sedda
    if borta and "--skriv-over" not in sys.argv:
        sys.exit(f"Inget sparat. {mal} har {len(borta)} ställen som inte finns i rader.txt, till exempel {sorted(borta)[0]}.\n"
                 "De försvinner ur appen om du kör med --skriv-over. Ändra annars direkt i filen.")
    with open(mal, "w") as f:
        f.write("[\n" + ",\n".join(json.dumps(o, ensure_ascii=False) for o in ut) + "\n]\n")
    print(f"{os.path.normpath(mal)}: {sum('egen' in o for o in ut)} nya, {sum('ersatter' in o for o in ut)} förbättrade,",
          sum("om" not in o for o in ut), "utan beskrivning,", sum("webb" not in o for o in ut), "utan egen webbadress")


if __name__ == "__main__":
    val, arg = sys.argv[1] if len(sys.argv) > 1 else "", [a for a in sys.argv[2:] if a != "--skriv-over"]
    if val == "robots":
        for u in arg:
            ja, vanta, varfor = robots(u)
            print("JA " if ja else "NEJ", u, f"({varfor}, vänta {vanta:g} s mellan sidorna)" if ja else f"({varfor})")
    elif val in ("befintliga", "sidkarta", "hamta", "las", "lage", "adress", "lista"):
        globals()[val](*arg)
    else:
        sys.exit(__doc__)
