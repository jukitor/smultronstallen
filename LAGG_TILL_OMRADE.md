# Lägga till ett landskap, ett område eller en ort

Den här instruktionen är skriven för en agent eller person som inte har arbetat med appen förut. Följ stegen i ordning. En ort eller några enstaka ställen går till på samma sätt, bara med färre sidor.

Ett helt landskap har hittills betytt 200 till 400 lästa turistsidor och 100 till 150 nya ställen.

## Det viktigaste först

- **Vad vi letar efter:** ställen värda ett stopp på bilturen, gärna med nostalgi. Se [Välja ställen](#6-välj-ställen).
- **Webbadressen är viktig, öppettiderna är det inte.** De blir snabbt gamla.
- **Inga personuppgifter och inget kringgående av robotskydd.** Reglerna i [CLAUDE.md](CLAUDE.md) gäller hela vägen.
- **Hitta inte på.** Beskrivningen ska gå att belägga i källan.
- **Arbeta i en tillfällig mapp.** Hämtade sidor och rådata ska aldrig in i repot, bara den färdiga listan.

## Så hänger filerna ihop

```
data/automatiskt.json      automatiskt urval ur öppna data för hela landet
  + data/<område>.json     handplockade listor, en per område, i ordningen i LISTOR
  + data/dubbletter.json   par som är samma ställe
  + data/rattningar.json   svenskt namn, egen text eller borttagning för ett enskilt id ("webb": null tar bort en övertagen adress)
  + data/kapade.json       domäner som bytt ägare (ofta spelreklam); bygget tar bort dem oavsett källa
  + data/kontrollerat.json uppgifter lästa på ställets egen sida, till exempel kyrkcaféer
  = data/stallen.json      det appen visar. Ändras aldrig för hand
```

`python3 verktyg/bygg_databas.py` slår ihop allt på några sekunder. Kör det efter varje ändring i `data/`.

## 1. Förbered

```
cd <repot>
git pull
M=$(mktemp -d)                                # arbetsmapp utanför repot
RUTA=61.0,14.6,62.35,17.6                     # söder,väster,norr,öster i grader, här Hälsingland
python3 verktyg/omrade.py                     # visar alla kommandon
python3 verktyg/omrade.py befintliga $RUTA > $M/finns.txt
```

`finns.txt` är listan över ställen som redan finns. Du behöver deras id:n för att förbättra dem i stället för att lägga in dem en gång till. Ställen märkta `K` styrs av `data/kontrollerat.json` och ändras bara där. Rutan får gärna gå lite utanför området.

Rådata behövs bara för att söka lägen i steg 7. Hämta den i bakgrunden medan du läser. Den tar ungefär 170 MB:

```
pip install pyarrow duckdb
python3 verktyg/hamta.py $M/ra
```

Får du fel om att utgåvan saknas har Overture tagit bort den. Ange en nyare som andra argument. Aktuella utgåvor står på https://docs.overturemaps.org/release/latest/. Kör **inte** `bygg_databas.py $M/ra` när du lägger till ett område, för då byts hela det automatiska urvalet ut.

## 2. Hitta källor

Sök efter områdets officiella turistsidor, kommunernas sidor om sevärdheter, kaféer, gårdsbutiker och loppisar, samt regionens guider. Turistsidor är bäst: de har ofta en sida per ställe med beskrivning och länk.

Arbetar du i en molnmiljö med begränsat nät är nya webbplatser spärrade från början. Ta reda på vilka du behöver och be ägaren tillåta alla på en gång. Går det inte, arbeta vidare med det du når och skriv i PLAN.md vad som saknas. **Når du ingen källa alls: stanna och fråga ägaren.** Fyll inte på med ställen bara ur Overture. Den säger att ett ställe finns, men inte om det är värt ett stopp eller om det är öppet, och det automatiska urvalet har redan tagit det som går att ta därifrån.

## 3. Kontrollera att sidorna får läsas

```
python3 verktyg/omrade.py robots https://www.turistsida.se/ https://www.kommunen.se/uppleva/
```

Prova en adress av samma sort som du ska läsa, inte bara startsidan. Står det `NEJ` läser du inte webbplatsen automatiskt. Verktyget säger nej om robots.txt stänger ute oss eller AI-robotar, om den inte går att läsa och om webbplatsen står i `SPARRADE` i `verktyg/omrade.py`. `gick inte att nå` betyder däremot oftast att miljöns nät är spärrat, och då kan ägaren tillåta adressen.

Hittar du en webbplats som inte vill bli läst, till exempel genom en robotkontroll eller ett förbud i användarvillkoren: lägg den i `SPARRADE` och nämn den i PLAN.md. hembygd.se är spärrad, så hembygdsgårdar får beskrivas ur turistsidor. Att länka dit går bra.

## 4. Välj sidor och hämta dem

```
python3 verktyg/omrade.py sidkarta https://www.turistsida.se/sitemap.xml > $M/alla.txt
```

Adressen till sidkartan står ofta i robots.txt. Saknas den, samla länkarna från kategorisidorna. Välj sidorna om ställen som passar och skriv adresserna, en per rad, i `$M/urls.txt`. Hoppa över boende, evenemang, artiklar och andra språk.

```
python3 verktyg/omrade.py hamta $M            # kör igen tills alla är klara
```

Varje körning slutar efter drygt en minut. Verktyget hämtar en sida i taget per webbplats, följer väntetiden i robots.txt och tar bort telefonnummer och e-postadresser. Skriver det `STOPP` ska du sluta läsa den webbplatsen: den har svarat 401, 403, 429 eller med en robotkontroll. Är det 429, eller 403 från en webbplats som har gått bra förut, kan du göra ett nytt försök en annan dag. Robotkontroll, eller 403 redan på första sidan av en ny webbplats, betyder att den ska in i `SPARRADE`.

## 5. Läs sidorna

```
python3 verktyg/omrade.py las $M 0 50 400     # sida 0 till 49, 400 tecken av varje
```

Du får sidans nummer, namn, läge, länkar till andra webbplatser och ställen i databasen inom 400 meter. **Läs alla valda sidor själv.** Gissa inte utifrån namnet. Behöver du mer av en sida, kör till exempel `las $M 12 13 3000`.

## 6. Välj ställen

| Ta med | Hoppa över |
|---|---|
| hembygdsgårdar, museer, bruk, kvarnar | boende utan kafé eller butik |
| sommarcaféer, kyrkcaféer, trädgårdscaféer, våffelstugor | vanliga restauranger, pizzerior, kedjor |
| anrika konditorier och bagerier | klädbutiker och vanlig inredning |
| gårdsbutiker, rökerier, självbetjäningsbodar | naturområden, badplatser, vandringsleder |
| lanthandlar, loppisar, antikt | evenemang och eventföretag |
| hantverk man kan besöka, fäbodar som tar emot | ateljéer som bara är någons hem |

En loppis eller ateljé hemma hos någon tas bara med om den själv annonserar för besökare på en turistsida eller egen webbplats.

**Kyrkcaféer** är viktiga (svenskakyrkan.se går att läsa men kräver 10 sekunder mellan sidorna och svarar ibland 403, sluta då för dagen). De står sällan på turistsidor. Sök på församlingarnas sidor på svenskakyrkan.se efter sommarcafé, vägkyrka och sommaröppen kyrka. De läggs in i [kontrollerat.json](#kyrkcaféer-och-andra-kontrollerade-uppgifter) när du har läst tider på sidan, annars som vanliga rader. Många sommarsidor är borta på vintern. Skriv dem i PLAN.md för kontroll nästa vår.

## 7. Hitta läget

Använd det första som fungerar:

1. Läget på turistsidan (visas av `las`).
2. Läget för ett ställe som redan finns i databasen.
3. Overture, sökt på namn eller gatuadress: `python3 verktyg/omrade.py lage $M/ra $RUTA 'växbo kvarn|storgatan 31$'`
4. Adressen hos OpenStreetMap: `python3 verktyg/omrade.py adress "Storgatan 31, Hudiksvall"`

Kontrollera att träffen är rätt ställe och rätt ort. En träff på en väg eller by är ungefärlig: använd den bara om den ligger inom ungefär en kilometer, och skriv i PLAN.md att läget är ungefärligt. Hittar du inget läge tar du inte med stället, utan skriver det i PLAN.md.

## 8. Skriv listan

Skriv en rad per ställe i `$M/rader.txt`:

```
källa|läge|namn|taggar|om|webb|ort
```

| Fält | Vad du skriver |
|---|---|
| källa | numret från `las`, eller en webbadress om stället kommer från en guide eller PDF, eller `-` om källa saknas. Blir länken Läs mer i appen |
| läge | **ett id** ur `finns.txt` om stället redan finns, så förbättras det. Läget behålls då. `id@` flyttar det till sidans läge. För ett **nytt ställe**: `61.4051,16.5555`, eller tomt för sidans läge |
| namn | tomt ger sidans namn, eller det gamla namnet om stället redan finns |
| taggar | en eller flera med komma emellan, den viktigaste först. Sluta med `*` om man kan fika eller äta där. Tomt behåller taggarna på ett ställe som redan finns |
| om | egen kort beskrivning, högst 170 tecken. Får vara tomt |
| webb | ställets egen webbadress. `-` eller tomt om den saknas. Tomt behåller den gamla på ett ställe som redan finns |
| ort | närmaste ort. Behövs för nya ställen |

Flera rader får ha samma källa, till exempel en sida som listar många loppisar. Raderna behöver inte ha alla fält på slutet. En rad som börjar med `#` räknas inte.

```
17|61.4051,16.5555||slott_bruk_kvarn,hantverk,sommarcafe*|Gammal kvarnby med små hantverksbutiker, smed, café, djur och vattenlek.|https://www.vaxbokvarn.se/|Växbo
23|6a0c843905|||Konditori sedan 1937 med eget bageri och trädgårdsservering.
https://www.turistsida.se/guide.pdf|61.8226,16.0622|Engbergs kafé|tradgardscafe,bageri*|Trädgårdscafé på en hälsingegård, med eget tunnbröd.||Ljusdal
```

**Taggar:** `hembygdsgard`, `museum`, `kyrkcafe`, `sommarcafe`, `tradgardscafe`, `gardscafe`, `kaffestuga`, `konditori`, `bageri`, `vaffelstuga`, `slott_bruk_kvarn`, `gardsbutik`, `lanthandel`, `loppis`, `hantverk`, `fabod`.

**Beskrivningen:**

- Egna ord, aldrig turistsidans meningar. En eller två korta meningar.
- Säg det som gör stället värt ett stopp: "Loge full av allmoge, lanthandelsprylar, glas och porslin."
- Bara det som står i källan. Årtal, antal och "äldst" eller "störst" kontrolleras en extra gång.
- Inga exakta öppettider. "Öppet på sommaren" och "Ring innan" går bra.
- Inga namn på nu levande privatpersoner, om det inte är ställets namn.

**Webbadressen:** bara ställets egen sida, inte bokningssidor, Instagram eller personliga Facebooksidor. Har stället ingen egen sida räcker länken till turistsidan.

Gör sedan listan:

```
python3 verktyg/omrade.py lista $M halsingland
```

Området skrivs med små bokstäver utan å, ä och ö. Ingenting sparas så länge det finns fel. Gå igenom varningarna:

- `NÄRA`: ett ställe finns redan intill. Är det samma ställe, byt läget mot dess id. Annars är det bara grannar.
- `AVSTÅND`: databasen och turistsidan är oense om läget. Ta reda på vilket som stämmer. Skriv `id@` för sidans läge.

- `OBS ... ändrar ingenting`: ta bort raden.

Tar du bort en rad och gör om listan säger verktyget nej, eftersom stället försvinner ur filen. Är det meningen, lägg till `--skriv-over` sist i kommandot.

När listan är publicerad är `data/<område>.json` originalet. Ändra direkt i den filen. **Ändra aldrig fältet `kalla`,** för ställets id räknas ut från det, och sparade favoriter hittar annars inte rätt.

### Kyrkcaféer och andra kontrollerade uppgifter

`data/kontrollerat.json` är för uppgifter som du har läst på ställets egen eller församlingens sida och som har tider. Fältet `uppdaterar` pekar ut ett befintligt ställe med namn och ort. Utan det blir raden ett nytt ställe. `last` är dagen du läste sidan. Så här ser de två sorterna ut:

```
{"uppdaterar": "Prostgårdens Kafé", "ort": "Enköping", "kategori": "kyrkcafe", "oppet": {"sasong": "Sommaren 2026", "tider": ["Fredagar 12–15, utom midsommarafton"], "kalla": "https://www.svenskakyrkan.se/enkoping/sommar-i-kyrkan-2026", "last": "2026-12-24", "om": "Hembakt fika till självkostnadspris, intill Kyrkans hus."}}
{"namn": "Vägkyrkan i Vendel", "kategori": "kyrkcafe", "lat": 60.16367, "lon": 17.60103, "ort": "Vendel", "servering": true, "oppet": {"sasong": "Sommaren 2026", "tider": ["21 juni–19 juli: alla dagar 11–16"], "kalla": "https://www.svenskakyrkan.se/vendel-tegelsmora/vagkyrkan-i-vendel", "last": "2026-12-24", "om": "Hembakat fikabröd, lättare lunch och glass i församlingshemmet. Andakt kl 14 och guidning kl 15."}}
```

## 9. Bygg och granska dubbletter

1. Lägg till området **sist** i `LISTOR` i `verktyg/bygg_databas.py`. (Kommunhusen finns redan för hela landet i `data/kommunhus.json`, så ta inte med dem.)
2. Kör `python3 verktyg/bygg_databas.py`. Ungefär 17 rader med `slår ihop` från andra delar av landet är normalt. Titta bara på dem som gäller ditt område.
3. Kör `python3 verktyg/dubbletter.py` och bedöm varje par:
   - Samma ställe: lägg till det i `data/dubbletter.json` som `{"namn": "…", "behall": "<id>", "ta_bort": "<id>"}`, eventuellt med `"nytt_namn"`. Behåll helst posten med beskrivning. Bygg om.
   - Olika ställen: när **alla** par som är kvar är olika ställen kör du `python3 verktyg/dubbletter.py --granskat`.
4. Kontrollera antalet: nya ställen minus hopslagna ska stämma med ökningen i `data/stallen.json`. Kör `omrade.py befintliga $RUTA` och läs igenom hela listan en gång.
5. Kontrollera påståenden om helheten, till exempel "alla sju världsarvsgårdar är med", mot källan innan du skriver dem.

## 10. Uppdatera dokumenten

- `index.html`, Om-rutan: området i meningen om handplockade ställen, och källorna i listan sist.
- `README.md`: en rad för `data/<område>.json`.
- `LAGG_TILL_OMRADE.md`: området i Klara områden längst ner.
- `PLAN.md`: ett avsnitt med datum, källor, antal nya och förbättrade, vad som valdes bort, ungefärliga lägen, sidor som inte gick att läsa och vad som ska kontrolleras nästa vår. Var ärlig om det osäkra.

## 11. Testa och publicera

```
python3 verktyg/ny_version.py                 # vägrar om det finns ogranskade dubbletter
bash verktyg/tester/kor.sh                    # ungefär en minut, alla rader ska vara OK
git status                                    # inget från arbetsmappen ska vara med
git add -A && git commit                      # noreply-adress, se CLAUDE.md
git push origin main
```

Testerna kräver Node och Playwright med Chromium. De letar efter vissa kända ställen. Går en test sönder för att du medvetet har ändrat ett sådant ställe, till exempel dess namn, rättar du testen. Ta aldrig bort en test för att bli klar. Lägger du till eller tar bort kontroller, ändra antalet överst i `kor.sh`.

Vänta tills den nya versionen är ute, ungefär en minut, och prova den publicerade appen:

```
curl -s "https://jukitor.github.io/smultronstallen/app.js?x=$RANDOM" | grep 'VERSION ='
bash verktyg/tester/kor.sh https://jukitor.github.io/smultronstallen/ om dubb tathet
```

## 12. Berätta för ägaren

Kort och på svenska: antal nya och förbättrade ställen, några godbitar, källor som länkar, vad som är osäkert eller saknas, och ett förslag på nästa område.

## Checklista

- [ ] Alla källor gav `JA` i `omrade.py robots`
- [ ] Alla valda sidor är lästa, och beskrivningarna stämmer med dem
- [ ] Inga telefonnummer, e-postadresser eller privatpersoner
- [ ] `NÄRA`, `AVSTÅND` och alla dubblettpar är genomgångna
- [ ] Om-rutan, README och PLAN är uppdaterade
- [ ] Alla tester är OK, lokalt och mot den publicerade appen
- [ ] Rapport till ägaren

## Klara områden

Listorna finns i `LISTOR` i `verktyg/bygg_databas.py`, och PLAN.md har ett avsnitt om varje: Uppland (bara kyrkcaféer och några till i `kontrollerat.json`), Dalarna, Småland, sträckan Stockholm–Malmö, Skaraborg, Öland, Hälsingland, Skåne, Gästrikland, Västmanland, Närke och Värmland. Resten av landet har bara det automatiska urvalet.

## Kontrollera webbadresserna

`verktyg/lankar.py` hämtar varje adress i appen en gång och sorterar svaren (kapade, borttagna, döda, flyttade). Bruksanvisningen står överst i filen. Tänk på:

- Nätet måste vara öppet under körningen. Stäng det efteråt.
- Facebook och Instagram går inte att kontrollera. Sidor som bara finns på `http://` når molnmiljön inte, de hamnar under `svarar_inte` och ska vara kvar.
- Läs titel och text själv. Kapade domäner visar inte bara spelreklam utan också allmänna bloggar ("Inspiration till en drömträdgård") på ställets gamla adress. De hamnar under `spel`, `ingen_traff` eller `ok`.
- Prova en död adress med och utan `www.` innan den tas bort. För borttagna undersidor: leta efter ställets nya sida i webbplatsens `sitemap.xml`.
- Skriv rättelsen i `data/rattningar.json` och lägg kapade domäner i `data/kapade.json`. Ett ställe tas inte bort bara för att länken är död.
