# Till dig som arbetar med appen

Läs [README.md](README.md) för filerna och [PLAN.md](PLAN.md) för beslut och kända luckor. Ska du lägga till ställen, ett landskap eller en ort: följ [LAGG_TILL_OMRADE.md](LAGG_TILL_OMRADE.md) steg för steg.

Regler som alltid gäller:

- **Inga personuppgifter.** Inga telefonnummer, e-postadresser, kontaktpersoner eller länkar till personliga Facebooksidor. Skriv inte ut namn på nu levande privatpersoner. Användarens position och resvägar skickas aldrig till någon tjänst.
- **Repot är publikt.** Inga hemligheter eller privata uppgifter i filer eller commits. Sätt commitens e-postadress till `noreply@anthropic.com` eller en annan noreply-adress, aldrig ägarens jobbadress.
- **Kringgå aldrig robotskydd.** Följ robots.txt, använd en ärlig user agent och skicka inga uppgifter om ägaren till andra webbplatser.
- **Skriv bara det källan säger.** Hellre ingen beskrivning än en gissning.
- **Svenska överallt,** i appen, i dokumenten och till ägaren, som läser på mobilen. Skriv kort och enkelt.
- **Appen ska inte synas i sökmotorer under utvecklingen.** Därför har `index.html` `noindex`. Ta bort den raden först när användaren vill lansera. Av samma skäl är beskrivningen på GitHub och inledningen i README medvetet intetsägande. Lägg inte till någon `robots.txt` som spärrar sidan, för då kan sökmotorn inte läsa `noindex`.
- **Varje publicering:** `python3 verktyg/ny_version.py`, sedan `bash verktyg/tester/kor.sh`, sedan commit och push till `main`. GitHub Pages publicerar `main` på https://jukitor.github.io/smultronstallen/ inom ungefär en minut. Ändras bara dokument eller verktyg behövs ingen ny version.
- **Öppettider är inte viktiga,** de blir snabbt gamla. Ställets webbadress är viktig.
- Uppdatera Om-rutan i `index.html`, README och PLAN när det du gör påverkar dem.
