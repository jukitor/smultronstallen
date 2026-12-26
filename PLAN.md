# Smultronställen: plan

En webbapp för mobilen som visar hembygdsgårdar, kyrkcaféer, sommarcaféer och andra smultronställen nära dig på bilturen.

## Så ska appen fungera

- **Nära mig:** appen frågar efter din position och visar de närmaste ställena som lista och på karta, med avstånd. Knappen avslutar en pågående resa längs vägen.
- **Sök:** på namn, ort och kategori.
- **Filter:** kategori, "har servering" och senare "öppet nu".
- **Ställets sida:** beskrivning, webb/Facebook, knapp för vägbeskrivning i mobilens kartapp.
- **Längs vägen:** ange ett mål och se ställen med liten omväg.
- **Mina smultronställen:** spara favoriter, markera besökta.
- **Offline:** listan och en enkel inbyggd karta fungerar utan täckning. Den detaljerade kartan kräver nät.

## Teknik

En statisk webbapp (PWA) i ren HTML, CSS och JavaScript, publicerad på GitHub Pages. Den kan läggas på hemskärmen, kräver ingen server och kan utvecklas helt från mobilen. Positionen stannar i telefonen. Karta: Leaflet med OpenStreetMaps kartbilder, som är till för måttlig användning. Får appen många användare behövs en annan kartleverantör. Favoriter sparas i telefonen.

Databasen är filen `data/stallen.json`. En riktig databasserver behövs först om flera personer ska kunna lägga in ställen.

Typerna av ställen väljs i en ruta (`#typer`) som öppnas med knappen bredvid Mina ställen. Siffrorna gäller 3 mil runt orten, eller längs vägen. En ny typ i `GRUPPER` hamnar där av sig själv. Gårdsbutiker, loppisar och kommunhus är av från början (`pa: false`). Testas i `typer.js`.

I rutan om ett ställe sveper man åt vänster till nästa träff i listan och åt höger till föregående. Pilarna i rutan gör samma sak. Kartan och listan följer med. Har man sökt på en ort fyller Längs vägen i Min plats och orten, så att det räcker att trycka på Visa ställen. Testas i `svep.js`.

Våffelstugor ligger under Caféer sedan version 47. Söker man på "våfflor" visas de närmaste ställena som har taggen `vaffelstuga` eller nämner våfflor i namn, text eller tider, oavsett typ. Skriv därför våfflor i `om` när ett ställe har det.

Efter Nära mig eller en sökning väljer `lagomZoom` den zoom där flest ställen nära orten syns var för sig, så att båda ger samma karta. Siffran på den röda markören (+1) säger hur många ställen som göms bakom den.

När man scrollar i listan visar kartan området mellan första träffen och det översta stället i listan. Den zoomar ut så mycket som behövs för att båda ska synas, och zoomar tillbaka när man scrollar upp. I Längs vägen och Mina ställen ligger i stället det översta stället mitt på kartan, och zoomen är kvar. Testas i `topp.js`.

Trycker man i det tomma sökfältet visas de sex senaste valen, orter och ställen. De sparas bara i telefonen och kan rensas. Testas i `senaste.js`.

Rutan "Lägg appen på hemskärmen" kommer av sig själv ungefär 20 sekunder efter start på en telefon som kan installera appen. På Android startar knappen installationen (`beforeinstallprompt`). iPhone tillåter inte det, så där visas en anvisning. Säger man nej kommer rutan en gång till efter en månad, sedan aldrig mer. Den finns alltid under Om. Testas i `hem.js`, och `utan_ruta.cjs` håller den borta från de andra testerna.

## Databasen

`python3 verktyg/bygg_databas.py` skriver ut antalet per kategori. Källor: Overture Maps (öppna platsdata), OpenStreetMap via Overture och Wikidata, med urval på ord i namnet, samt handkontrollerade uppgifter i `data/kontrollerat.json`.

### Personuppgifter

Databasen ska inte innehålla personuppgifter. Därför sparas inte:

- telefonnummer, e-postadresser eller namn på kontaktpersoner
- föreningar utan känt besöksmål, eftersom läget kan vara någons hem
- loppisar utan egen webbplats, eftersom de ofta är hemma hos någon

Företagsnamn kan innehålla ett förnamn ("Kerstins sommarcafé"). Den som vill få bort sitt ställe ska kunna få det. Användarens position lämnar aldrig telefonen.

### Kända luckor

- **Öppettider saknas nästan överallt.** Det är den viktigaste luckan, eftersom många ställen bara har öppet några sommarveckor.
- **Kyrkcaféer är få.** De syns sällan i kartdata utan står på församlingarnas egna sidor.
- **Servering** är bara känd när den syns i namnet. En hembygdsgård utan märkning kan mycket väl ha kafé.
- Ställen med namn som inte avslöjar vad de är saknas. Felträffar finns också, eftersom inget är kontrollerat för hand.
- hembygd.se har ett robotskydd och kan inte läsas automatiskt. Sveriges Hembygdsförbund bör tillfrågas om en lista.

### Kommunhus, 25 december 2026

`data/kommunhus.json` har en rad per kommun, 290 stycken: det hus där kommunledningen sitter nu. Grunden är SCB:s öppna geodata "Myndighets- och kommunkontor" (register från december 2025), som ger adress och läge. Webbadresserna kommer från SKR:s kommunlista. Adresserna jämfördes med kommunernas egna webbplatser, mest genom sökträffar därifrån, och omkring 40 rättades. `webb` är kommunens startsida.

Flyttar en kommun: ändra `lat`, `lon`, `ort` och `om` i raden, men aldrig `kalla`. Stegvis kontroll en gång om året: hämta SCB:s nya fil och sök på varje kommuns webbplats efter besöksadress, flytt och tillfälliga lokaler.

Kontrollera igen:

- Upplands Väsby, början av 2027: flyttar till Anton Tamms väg 1.
- Oxelösund och Stenungsund, slutet av 2027: tillfälliga lokaler. I Stenungsund är det bara säkert att receptionen har flyttat.
- Högsby, Gagnef och Huddinge, 2028: de två första flyttar tillbaka, Huddinge får ett nytt hus.
- Vaggeryd (tillfälligt, slutdatum okänt) och Åstorp (nytt hus byggs).
- Osäkra: Nybro (var ledningen sitter), Härnösand (Stadshuset eller Rådhuset intill), Hedemora (Tjädern eller Rådhuset).

### Dubbletter med olika namn, 25 december 2026

`dubbletter.py` hittar par med liknande namn eller samma webbsida inom en mil. Den missar översatta namn (Channel Museum och Kanalmuseet) och ställen med helt fel läge. Därför gicks alla ställen av samma sort inom 80 meter igenom för hand, och 31 par lades till. Engelska namn på svenska museer byttes till svenska i `rattningar.json`.

Kvar som två ställen eftersom det inte gick att bekräfta: Wällufs hantverksmuseum och Välluvs hembygdsmuseum, Rickards traktormuseum och Sjötorps motorsamlingar, Skuggans Kaffestuga och Kaffestugan Härnevi, Hönsalottas luffarmuseum i Boda och i Ljungbyholm. Möbeldesignmuseum i Älmhult ska öppna i februari 2027, kontrollera då.

### Uppland, läst 24 december 2026

Tio ställen har uppgifter lästa på ställets egen sida. Kvar att kontrollera våren 2027, när sommarsidorna brukar komma upp igen: Odensala kyrka, Norrsunda församling, Vaksala kyrka, våffelcaféet i Espesta (Skepptuna), Börstils sockenstuga, Rimbo, Vallentuna klockargård, Vaxholms kyrka och Össeby hembygdsgård (Kvarnstugan, läget är okänt).

### Dalarna, 24 december 2026

`data/dalarna.json` är ett handplockat urval av ungefär 220 ställen: hembygdsgårdar, fäbodar, museer och bruk, hantverk, konditorier och kaffestugor. Namn, läge och länkar kommer från Visit Dalarnas sidor, beskrivningarna är egna. Länkarna till ställenas egna sidor är inte provade. Webbadressen är viktigast. Öppettider läggs bara in när de är lätta att få tag på, eftersom de snabbt blir gamla.

Kontrollera våren 2027: kyrkcaféerna i Falun, Mora, Avesta och Djurås, och Skräddar-Djurberga fäbod, där uppgifterna om servering går isär.

### Småland, 24 december 2026

`data/smaland.json` är ett handplockat urval för landskapet Småland (inte Öland, Habo eller Mullsjö). Namn, läge och webbadresser kommer främst från Overture, samt från jkpg.com, Visit Tingsryd och Visit Hultsfred. Beskrivningarna är egna och finns bara där vi har underlag. Kyrkcaféerna i `kontrollerat.json` är lästa på svenskakyrkan.se.

- **Används inte:** Visit Småland har en robotkontroll och Naturkartan tillåter inte vår sorts insamling i sin robots.txt. Hembygd.se svarar med 403.
- **Ungefärliga lägen:** Virserums hembygdspark, Lönneberga hembygdsgård, Dalsebo väderkvarn, Fröreda Storegård, Humlegårdens Café och Sommarcafé i Ålem.
- **Kontrollera våren 2027:** vägkyrkorna i Bankeryd och Pelarne, sommarcaféerna i Ålem och Björkö, samt vägkyrkan i Sandseryd, sommarcafét i Villstad och öppna sommarkyrkor i Nybro, som inte gick att läsa eller placera nu.

### Stockholm–Malmö, 24 december 2026

`data/stockholm_malmo.json` är ett handplockat urval inom ungefär 16 km från E4 och E6 genom Södermanland, Östergötland, västra Småland och Skåne. Namn, läge och webbadresser kommer från Overture. Beskrivningarna är egna och finns bara där vi har underlag, främst från sökträffar hos turistsidor. Ställen utan beskrivning är valda på namn, sort och egen länk och är inte kontrollerade var för sig. Ställenas egna sidor är inte lästa.

- **Kyrkcaféer:** bara två lästa på svenskakyrkan.se, i Nyköping och Åkarp. Kontrollera våren 2027: Klippans vägkyrka S:t Petri, våffelcaféet i Munka-Ljungby kyrka och sommarkyrkorna i Strängnäs, Linköpings och Lunds stift.
- **Osäkert:** Hellmanska gården i Nyköping kan vara stängd.

### Turistsidor längs Stockholm–Malmö, 24 december 2026

`data/turistsidor.json` bygger på sidor som vi har läst hos Nyköpingsguiden, Visit Linköping, Göta kanal och Upplev Vadstena, som tillåter automatisk läsning i robots.txt. 26 ställen kom från början från Visit Skåne, som säger nej till AI-robotar. Deras beskrivningar och länkar byttes i version 27 mot andra källor, se Skåne nedan. Vi hämtade en sida i taget och tog bara med namn, läge, länk och en egen kort beskrivning. Fältet `guide` länkar till källan.

- **Kyrkcaféer:** 18 kyrkor med servering står i Linköpings stifts häfte Sommaröppna kyrkor 2026 och på Göta kanals sida. De ligger i `data/kontrollerat.json`. Häftet är en PDF på 41 MB, så `kalla` går till sidan som länkar till det. Tiderna gäller sommaren 2026: läs det nya häftet våren 2027.
- **Medvetet utelämnat:** kyrkor med servering en enda dag eller högst en vecka, utom Pelarne som redan fanns. Nyköpings församlings övriga sommarkaféer, eftersom datumen på sidan var från 2024.

### Dubbletter, 24 december 2026

Samma ställe kan finnas flera gånger i källorna: med engelskt namn, utan å, ä och ö eller med fel läge. Tre skydd:

1. `bygg_databas.py` slår ihop säkra fall: samma sort inom 3 km, med samma namn bortsett från prickar eller med samma webbsida och ett gemensamt ord.
2. `data/dubbletter.json` har de fall som en människa har bedömt.
3. `verktyg/dubbletter.py` visar misstänkta par som ingen har granskat. `ny_version.py` vägrar höja versionen så länge det finns sådana.

Fältet `tidigare` i `stallen.json` har id:n för de poster som slogs ihop, så att sparade favoriter hittar rätt.

Osäkert, ligger kvar som två ställen: Eda hembygdsgård (6 km isär) och Prästgårdens Café i Mörbylånga (13 km isär). Troligen är det ena läget fel, men vi vet inte vilket.

### Hälsingland, 24 december 2026

`data/halsingland.json` bygger på ungefär 230 sidor som vi har läst på gladahudik.se, visitsoderhamn.se och bollnas.se, som tillåter automatisk läsning i robots.txt, och på Region Gävleborgs guide till hälsingegårdarna. 97 ställen är nya och 34 fanns redan men fick bättre uppgifter. Alla sju världsarvsgårdarna är med. Bort valdes boende, klädbutiker, vanliga restauranger och naturområden.

Osäkert, att kontrollera våren 2027:

- Guiden till hälsingegårdarna är från 2019. Ställena som bara kommer därifrån (främst i Ljusdal, Järvsö, Färila, Alfta, Edsbyn och Hassela) kan ha ändrats. Nordanstig, Ljusdal och Ovanåker är tunnast täckta.
- jarvso.se, destinationhalsingland.se och hembygd.se gick inte att läsa automatiskt.
- Sidorna från Hudiksvall och Bollnäs saknar läge. Lägena kommer från Overture, eller från adressen i OpenStreetMap. Bror Hillgrens museum ligger vid Delsbo kyrka, och Edhs snickerimuseum och Gårdstunet i Finnfara har bara läge på vägen eller byn.
- Inte med, eftersom läget saknas: Sävtorpet i Acktjära, Innergården i Bofara, Undersviks hembygdsgård, Harsens fäbodvall, Kvar-Eriks i Vallsta, Logens loppis och Östansjö loppis.
- Kyrkcaféer hittades i Bollnäs, Arbrå och Söderhamn. Ljusdal och Hudiksvall är inte klara.

### Skåne, 24 december 2026

`data/skane.json` har 43 nya ställen och 27 som fanns men fick bättre uppgifter. Källorna är Øresundsbrons guider till Skåne (danska), Visit Lund, Hörby kommuns guide, Kristianstads och Höörs kommuner och Söderslättskommunernas turistkarta. Hörby kommun saknar robots.txt, de andra tillåter automatisk läsning. Øresundsbron är huvudkällan för större delen.

De 26 ställen som byggde på Visit Skåne har kvar sina id:n i `data/turistsidor.json`, men beskrivningarna är omskrivna från källorna ovan, ställenas egna sidor och sökträffar. visitskane.com läses inte.

Osäkert, att kontrollera våren 2027:

- Turistkartan över Söderslätt är från 2020. Ställena som bara kommer därifrån finns i Overture men kan ha ändrats.
- Bara sökträffar, ingen läst sida: Mölle Krukmakeri, Emmpatus Fredriksdal, Birgit Nilsson Museum, Örum 119 och Österlenkryddor.
- Östarps gästgivaregård får ny drift av Torna Hällestad Lanthandel.
- Inte med, eftersom läget saknas eller är osäkert: Antikt & Design i Kämpinge, Kullalamm, Köksträdgården i Hällestad, Bondekockens bod och Anne-Britts kuriosa.
- Läses inte automatiskt: visittrelleborg.se har robotkontroll och ilandskrona.se kräver tio minuter mellan sidorna.

### Värmland, 25 december 2026

`data/varmland.json` har 30 nya ställen och 27 som fanns men fick bättre uppgifter. Källorna är ställenas egna webbplatser, ungefär 90 stycken. Turistsidan visitvarmland.com har en robotkontroll, läses inte och står i `SPARRADE`. Be Visit Värmland om skriftligt tillstånd, det skulle ge betydligt fler ställen. För Fröken Ruths Café och Nässundets station finns bara en länk dit, och uppgifterna kommer från sökträffar.

**Övertagna webbadresser.** Lesjoforsmuseum.com, cafegamlaskolan.se och nordmarksmuseum.com visar numera spelreklam eller annat innehåll, och edsbergsgard.se skickar vidare till en hotellsajt. De får aldrig läggas in som `webb`. Samma sak kan ha hänt med andra adresser i det automatiska urvalet, och de är inte kontrollerade.

Osäkert, att kontrollera våren 2027:

- Lägena kommer från Overture. Café Broms och Bergstugan Café har webbplatser som nästan saknar text, så att de har öppet är inte bekräftat.
- Nässundets station bytte ägare 2025 och har haft öppet till och från. Annefors Gårdsbutik var stängd för renovering.
- Fryksta Krukmakeri har lagt ner och är borttaget. Matildas Bod i Brunskog har också stängt.
- Kyrkcaféer: bara Mariagården i Skattkärr är ny. Hammars gård på Hammarö hade sommarcafé 24 juni–2 augusti 2026 men saknar läge. svenskakyrkan.se svarade 403.
- Robotkontroll eller nej i robots.txt: Glava glasbruk, Norramon, Korsbyn, Esters Café. Gick inte att nå: bland andra Sandgrund, Eskebohl, Just a Farm, Bjurbäckens slussar, Eda skans, Strandcaféet, Sundsbergs gård och Tossebergsklätten.
- Adresser med å, ä eller ö kan inte tillåtas i miljöns nätverk: Källmans Konditori och Nisseboträdgård.
- Lendelundens Antikt ligger i Flyinge i Skåne, inte i Torsby som Overture säger.

### Närke, 24 december 2026

`data/narke.json` har 69 nya ställen och 23 som fanns men fick bättre uppgifter. Källorna är ungefär 110 sidor på visitorebro.se, visitaskersund.se, visitkumla.se, hallsberg.se, lekeberg.se och laxa.se, som alla tillåter automatisk läsning i robots.txt. Bort valdes boende, vanliga restauranger, kedjor, stora second hand-butiker och ateljéer som bara tar emot efter överenskommelse.

Osäkert, att kontrollera våren 2027:

- Nästan alla sidor saknar läge. Lägena kommer från Overture och OpenStreetMap. Ungefärliga: Ormesta Glasskafé (stadsdelen), Bageri Sonja (bruket) och kyrkcaféerna i Edsberg, Längbro och Skagershult (kyrkan, inte församlingshemmet).
- Kyrkcaféer: svenskakyrkan.se svarade 403 efter en sida. De 13 kyrkcaféerna och Tångeråsagården bygger på sökträffar från sommaren 2026. Längbro har en egen sida utan årtal. Inte klara: Askersund, Hallsberg, Lerbäck, Viby, Sköllersta, Glanshammar, Asker och Tived.
- Café Tonic i Hammar beskrivs som nytt 2023. Kolla att det finns kvar. Kaffestugan på Kvarntorpshögen i Kumla var stängd sommaren 2026 och är inte med.
- Inte med, eftersom läget saknas: Café Bakfickan och Hjälmarfrukt på Vinön, Åmmebergs grönsaker, konstmuseet Kvarnenart i Mårsäter, Lokal surdegsbageri i Kumla, Rasch-Retro i Knutstorp, Bergsgården i Närkesberg, kyrkans sommarcafé Paradiset i Kumla och Loppans trädgård vid Hjälmare docka.
- Hembygdsföreningarna i Adolfsberg, Axberg-Hovsta, Kilsbergen, Svennevad, Bo och Åmmeberg är inte med, för ingen källa säger om de har en gård att besöka. hembygd.se läses inte.
- Loppisar och musterier som bara finns i Overture är inte med.

### Västmanland, 24 december 2026

`data/vastmanland.json` täcker landskapet, alltså även Nora, Lindesberg och Kopparberg i Örebro län. 140 ställen är nya och 50 fanns men fick bättre uppgifter. Källorna är ungefär 330 sidor på visitvasteras.se, visithallstahammar.se, fagersta.se, surahammar.se, visitkopparberg.se, visitlindesberg.se, visitnora.se och turistsidorna för Köping, Arboga och Kungsör, som alla tillåter automatisk läsning i robots.txt. Salas ställen kommer från silvergruvans sida och kommunens cykelfolder från 2023. Bort valdes boende, kedjor, vanliga restauranger och stora second hand-butiker.

Osäkert, att kontrollera våren 2027:

- De flesta sidorna saknar läge. Lägena kommer därför från Overture och OpenStreetMap. Ungefärliga lägen: Ida's cookies i Kolsva, Litero gårdsbutik, Limnäs gård, Sädesmagasinet i Högfors och Abramsgården. De ligger mitt i byn, inte vid huset.
- Kyrkcaféer: svenskakyrkan.se svarade 403. Irsta, Hubbostugan, Karbenning, Norrby, Kristina kyrka och Möklinta bygger på sökträffar, och läget är kyrkans. Årtalet för Salas schema framgick inte. Köping, Arboga, Kungsör, Fagersta och Bergslagen är inte klara.
- Salas cykelfolder är från 2023. Sofielunds café och Fläckebo hembygdsgård och orgelmuseum behöver kontrolleras. Nässelbo bygdemuseum i foldern är troligen samma som Möklinta traktor- och nostalgimuseum, men lägena skiljer 11 km. Vi har kvar läget från Wikidata.
- Inte med, eftersom läget saknas: hembygdsgården Torpet i Kolsva, Söderhammar i Ramnäs, kyrkans café på Skälby gård i Västerås, Lasses Loppis i Nora och Sörgårdens Lisselbruk.
- Norberg, Sala och Skinnskatteberg är tunna. visitnorberg.se och destinationsala.se är inte tillåtna i miljöns nätverk, och skinnskatteberg.se gick inte att nå. ekomuseum.se har robotkontroll och läses inte.

### Gästrikland, 24 december 2026

`data/gastrikland.json` har 80 nya ställen och 32 som fanns men fick bättre uppgifter. Nästan allt kommer från ungefär 190 sidor på visitgavle.se, som täcker Gävle, Sandviken, Ockelbo och Hofors och tillåter automatisk läsning i robots.txt. Axmar bruk kommer från Länsstyrelsen Gävleborg. Bort valdes boende, klädbutiker, vanliga restauranger och naturområden.

Osäkert, att kontrollera våren 2027:

- Sidorna på visitgavle.se saknar datum och är olika gamla. Ställenas egna sidor är inte lästa.
- Kyrkcaféer: svenskakyrkan.se svarade 403. Ansgariikyrkan och Gamla prästgården i Hedesunda och Kyrkans hus i Ockelbo bygger på sökträffar. Gävle, Valbo, Sandviken, Ovansjö-Järbo, Torsåker, Hofors och Hille är inte klara.
- Lars Pers i Fors, Oklagård och Åttersta hytta tar bara emot den som ringer innan. Lyckebo Hantverk är mest en webbutik.
- Inte med, eftersom läget saknas eller är osäkert: Hjärte-saken i Järbo, Loppismagasinet i Oslättfors, Majas Kaffestuga i Gamla Gefle och sommarkaféet på Limön.
- gavle.se svarar 403 på automatisk läsning och läses inte. wij.se och www2.sandviken.se gick inte att nå.

### Öland, 24 december 2026

`data/oland.json` täcker hela Öland och bygger på ungefär 300 sidor som vi har läst på oland.se, som tillåter automatisk läsning i robots.txt. 115 ställen är nya och 27 fanns redan men fick bättre uppgifter. Med är kaféer, gårdsbutiker, loppisar, hantverk, museer och väderkvarnar. Bort valdes boende, klädbutiker, vanliga restauranger, fyrar utan verksamhet och naturområden.

Osäkert, att kontrollera våren 2027:

- Gullegårdens glutenfria bageri saknar läge på oland.se. Det ligger i Torps gamla byskola, och vi har satt läget till Torp. Det kan vara någon kilometer fel.
- Inga kyrkcaféer hittades på Svenska kyrkans sidor för norra och södra Öland. De två Prästgårdens Café kommer från öppna data och är inte kontrollerade.
- hembygd.se släpper inte in automatisk läsning, så hembygdsgårdarna på Öland är inte genomgångna.
- Många loppisar och små gårdsbutiker har ingen egen webbplats. Där finns bara länken till oland.se.

### Skaraborg, 24 december 2026

`data/skaraborg.json` täcker de 15 kommunerna i Skaraborg och bygger på ungefär 420 sidor som vi har läst på vastsverige.com, som tillåter automatisk läsning i robots.txt. Med är museer, hembygdsgårdar, kaféer, loppisar, gårdsbutiker och hantverk. Bort valdes boende, klädbutiker, naturområden och eventföretag. Beskrivningarna är egna och `guide` länkar till källan. Ställenas egna sidor är inte lästa.

Kvar att göra:

- Kyrkkaféer. Mariestads församling har haft ett sommarcafé i Prästgårdens trädgård, men sidan gick inte att läsa på vintern. Kontrollera våren 2027.
- Vretens sågverk ligger på olika platser i Wikidata och på vastsverige.com (4 km isär). Vi behöll läget från Wikidata.
- Några sidor saknar läge och är inte med: Clay Krukmakeri, Stenugnsbageri Mysten, Marcusgården, Nemas Problemas Loppis, Jockes Bageri och Örnstugan.

### Hela landet, 24 december 2026

- **Museer:** Wikidata (främst arbetslivsmuseer) och Overture. Konstmuseer, konsthallar, naturum och Skansens hus är borttagna. Ungefär 40 procent saknar länk, och där visar appen en sökknapp.
- **Hantverk och konditorier:** Overture, bara med egen webbadress. Konditorier i städer med över 50 000 invånare är borttagna. Urvalet är automatiskt och kan innehålla vanliga konditorier utan nostalgi.
- **Fäbodar:** `data/fabodar.json`, från listan hos Förbundet Svensk Fäbodkultur och utmarksbruk samt Wikipedia. Inga kontaktpersoner är sparade.


## Steg

1. **Första appen (klar):** nära mig, sök, filter, karta och ställets sida, med dagens databas.
2. **Bättre data:** kyrkcaféer (Svenska kyrkans öppna data undersöks först), servering och säsong, ett landskap i taget. Varje uppgift får källa och kontrolldatum.
3. **Bilturen:** längs vägen (klar), favoriter (klar). Vägen räknas ut i telefonen med `data/vagnat.json`, så varken start eller mål skickas till någon tjänst.
4. **Bidrag:** tipsa om ett ställe eller rätta en uppgift.

## Fikakorgen: rastplatser, utsiktsplatser och badplatser

Tre typer för den som har egen fika med sig. De är av från början, och knappen Fikakorg i typrutan väljer dem och hembygdsgårdarna. `verktyg/hamta_fikakorg.py` bygger `data/fikakorg.json` ur Overture Maps (som bland annat innehåller OpenStreetMap). Bara platser med parkering inom några hundra meter kommer med, och en namnlös utsiktsplats måste ligga alldeles vid parkeringen.

Rastplatserna (`highway=rest_area`) och picknickplatserna (`tourism=picnic_site`) kommer från OpenStreetMap genom HOT:s Sverigeuttag på Amazon (`production-raw-data-api`, november 2026), eftersom Overpass och Geofabrik inte gick att nå. Uttaget saknar taggarna för bord och vatten samt enskilda bord (`leisure=picnic_table`), så appen skriver aldrig att det finns bord bara för att det är en picknickplats. "Toalett i närheten" betyder att en toalett är utritad inom 200 meter. Trafikverkets öppna API har säkrare uppgifter om rastplatserna men kräver en nyckel.

## Licenser

OpenStreetMap-data har licensen ODbL: appen ska visa "© OpenStreetMaps bidragsgivare", och en databas som bygger på den ska delas på samma villkor. Overture Places har CDLA-Permissive 2.0, Apache 2.0 eller CC0 beroende på post. Wikidata har CC0. Varje ställe har sina källor i fältet `kallor`.

## Uppdatera databasen

Så lägger man till ett område, steg för steg: [LAGG_TILL_OMRADE.md](LAGG_TILL_OMRADE.md).

Efter en ändring i någon av de handplockade filerna i `data/` räcker `python3 verktyg/bygg_databas.py`. Det automatiska urvalet ligger sparat i `data/automatiskt.json`, så rådata behövs inte.

Rådata behövs bara för att söka lägen, ändra urvalsreglerna eller hämta en nyare utgåva:

```
pip install pyarrow duckdb shapely
python3 verktyg/hamta.py /tmp/radata [utgåva]
python3 verktyg/bygg_databas.py /tmp/radata   # gör om urvalet och skriver över data/automatiskt.json
python3 verktyg/hamta_karta.py        # karta och ortregister, behövs sällan
python3 verktyg/hamta_orter.py        # småbyar, stadsdelar och öar, behövs sällan
python3 verktyg/hamta_vagnat.py       # vägnät för Längs vägen, behövs sällan
```

En ny utgåva av Overture kan ge ställen nya id:n. Då tappar `ersatter`, `dubbletter.json` och telefonernas sparade favoriter kontakten med dem. Jämför därför alltid id:n före och efter, och gör det som ett eget arbete, aldrig samtidigt som ett nytt område.

## Länkkontroll, 26 december 2026

Drygt 5 000 adresser gicks igenom med `lankar.py`. 47 domäner hade tagits över av någon annan, de flesta av spelreklam, och ligger nu i `data/kapade.json`. 317 ställen förlorade en adress som inte ledde rätt (oftast en domän som inte finns längre) och 98 fick en ny. Drygt 400 adresser finns bara på `http://` eller har trasigt certifikat och gick inte att kontrollera, och drygt 400 får inte läsas av robotar.

54 ställen blev helt utan länk och söktes upp ett och ett. 34 fick en länk, sju togs bort (nedlagda, flyttade eller inget eget ställe), ett var en dubblett av Glasets hus. Sju till togs bort för att det inte gick att hitta några spår av dem. Fem är kvar utan länk: Sveas Hem & Trädgård, Stengården i Byske, Old Amsterdam, Second Hand Loppis Ängelholm och Åmåls järnvägsmuseum. Sökningar som begränsas till facebook.com, kommunens och turistbyråns webbplatser hittar mycket mer än öppna sökningar. Gör om kontrollen ungefär en gång om året.
