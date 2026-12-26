# Smultronställen

Hobbyprojekt under utveckling. Se [PLAN.md](PLAN.md) för plan, databasens luckor och licenser, och [LAGG_TILL_OMRADE.md](LAGG_TILL_OMRADE.md) för hur man lägger till fler landskap och orter.

Appen är statisk och har inget byggsteg. Kör lokalt med `python3 -m http.server` och öppna http://localhost:8000. Positionen kräver https eller localhost.

| Fil | Innehåll |
|---|---|
| `index.html`, `app.css`, `app.js` | appen. Storlekarna för de tre lägena (större, standard, tätast) står sist i `app.css` |
| `rutt.js`, `data/vagnat.json` | ruttberäkning i telefonen och vägnätet den använder |
| `sw.js` | gör att appen fungerar utan täckning. Kör `python3 verktyg/ny_version.py` vid varje ändring, annars kan telefoner visa en gammal version |
| `data/stallen.json` | ställena som visas |
| `data/kontrollerat.json` | uppgifter lästa på ställets egen sida, med källa och datum. Redigeras för hand |
| `data/dalarna.json` | handplockat urval för Dalarna: namn, sort, webbadress och egen kort beskrivning |
| `data/fabodar.json` | fäbodar som tar emot besök, i samma format som `dalarna.json` |
| `data/smaland.json` | handplockat urval för Småland, i samma format. `egen` betyder att stället är ett eget även om något annat ligger intill |
| `data/kommunhus.json` | kommunens huvudkontor i alla 290 kommuner, en rad per kommun. `kalla` är kommunkoden och får inte ändras |
| `data/fikakorg.json` | rastplatser, utsiktsplatser och badplatser för medhavd fika. Byggs av `verktyg/hamta_fikakorg.py`: ändra inte för hand, använd `rattningar.json` |
| `data/stockholm_malmo.json`, `data/turistsidor.json` | handplockat längs E4 och E6, och från fyra turistsidor. Skånedelen har fått nya källor. Samma format |
| `data/skaraborg.json` | handplockat i Skaraborg från vastsverige.com. Samma format |
| `data/oland.json` | handplockat på Öland från oland.se. Samma format |
| `data/halsingland.json` | handplockat i Hälsingland från gladahudik.se, visitsoderhamn.se, bollnas.se och Region Gävleborgs guide till hälsingegårdarna. Samma format |
| `data/skane.json` | handplockat i Skåne från Øresundsbrons guider, Visit Lund och kommunernas guider. Samma format |
| `data/gastrikland.json` | handplockat i Gästrikland från Visit Gävles guide till hela landskapet. Samma format |
| `data/vastmanland.json` | handplockat i landskapet Västmanland, även Nora, Lindesberg och Kopparberg, från kommunernas turistsidor. Samma format |
| `data/narke.json` | handplockat i Närke, från Visit Örebro, Visit Askersund, Visit Kumla och Hallsbergs och Lekebergs kommuner. Samma format |
| `data/varmland.json` | handplockat i Värmland från ställenas egna webbplatser. Samma format |
| `data/automatiskt.json` | det automatiska urvalet ur öppna data, före de handplockade listorna. Skrivs av `verktyg/bygg_databas.py`, ändras inte för hand |
| `data/dubbletter.json` | dubbletter som slås ihop för hand |
| `data/ej_dubbletter.json` | par som liknar varandra men är granskade och är olika ställen. Se `verktyg/dubbletter.py` |
| `data/orter.json`, `data/karta.json` | städer och större byar, och inbyggd karta |
| `data/smaorter.json` | småbyar, stadsdelar, öar och kommuner, byggs av `verktyg/hamta_orter.py` |
| `verktyg/` | skript som hämtar öppna data och bygger filerna i `data/` |
| `verktyg/omrade.py` | hjälp för att samla ställen i ett nytt område |
| `verktyg/tester/` | tester i en riktig webbläsare. Kör `bash verktyg/tester/kor.sh` |
| `vendor/` | Leaflet, Leaflet.markercluster och typsnittet Overpass |

Data: © OpenStreetMaps bidragsgivare (ODbL), Overture Maps Foundation, Wikidata.
