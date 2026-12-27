#!/bin/bash
# Kör alla tester i en riktig webbläsare (Playwright med Chromium), tre åt gången. Tar ungefär en minut.
#   bash verktyg/tester/kor.sh                       mot den lokala koden, startar en egen server
#   bash verktyg/tester/kor.sh <adress>              mot den publicerade appen
#   bash verktyg/tester/kor.sh "" om dubb            bara några av testerna
# Felkod om något går fel eller om en test kör färre kontroller än väntat. Skärmbilder och utskrifter: se sista raden.
ROT=$(cd "$(dirname "$0")/../.." && pwd); U=$1; [ $# -gt 0 ] && shift
declare -A N=([om]=4 [dubb]=5 [e4]=13 [fler]=9 [topp]=15 [ort]=36 [nara]=10 [resa]=14 [mina]=13 [dal]=7 [land]=8 [smal]=9 [tathet]=23 [rutt]=11 [hem]=12 [senaste]=10 [typer]=24 [svep]=16 [bil]=13 [ring]=14)
T=("$@"); [ $# = 0 ] && T=(e4 fler topp ort nara resa mina dal land smal tathet om dubb rutt hem senaste typer svep bil ring)
export BILDER=$(mktemp -d); export ROT
if [ -z "$U" ]; then
  P=$((20000 + RANDOM % 20000)); U=http://localhost:$P/
  python3 -m http.server $P --directory "$ROT" >/dev/null 2>&1 & SERVER=$!
  trap 'kill $SERVER' EXIT; sleep 1
fi
# Rutan om hemskärmen kommer av sig själv efter en stund och skulle täcka appen mitt i de andra testerna. hem.js testar den
export U; case $U in */) ;; *) U=$U/ ;; esac
printf '%s\n' "${T[@]}" | xargs -P 3 -I{} sh -c 'if [ {} = rutt ]; then node "$ROT/verktyg/testa_rutt.js"; else timeout 60 node $([ {} = hem ] || echo "--require=$ROT/verktyg/tester/utan_ruta.cjs") "$ROT/verktyg/tester/{}.js" "$U"; fi > "$BILDER/{}.txt" 2>&1; echo "slut $?" >> "$BILDER/{}.txt"'
FEL=0
for t in "${T[@]}"; do
  n=$(grep -c ^OK "$BILDER/$t.txt"); f=$(grep -E '^FEL|[Ee]rror|^slut [1-9]' "$BILDER/$t.txt" | cut -c1-200)
  if [ -n "$f" ] || [ "$n" != "${N[$t]}" ]; then FEL=1; echo "FEL  $t: $n av ${N[$t]} OK"; echo "$f"; else echo "OK   $t: $n"; fi
done
echo "Skärmbilder och utskrifter: $BILDER"; exit $FEL
