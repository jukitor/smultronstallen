// Jämför ruttberäkningen med ungefärliga verkliga köravstånd: node verktyg/testa_rutt.js
const R = require("../rutt.js"), orter = require("../data/orter.json");
R.ladda(require("../data/vagnat.json"));
const o = (n) => { const x = orter.find((y) => y[0] === n); return { lat: x[2], lon: x[3] }; };
let fel = 0;
for (const [a, b, km] of [["Stockholm", "Göteborg", 470], ["Stockholm", "Malmö", 615], ["Leksand", "Uppsala", 215], ["Göteborg", "Malmö", 272], ["Sundsvall", "Östersund", 187],
  ["Umeå", "Luleå", 265], ["Malmö", "Kiruna", 1820], ["Uppsala", "Norrtälje", 65], ["Kalmar", "Borgholm", 42], ["Visby", "Hemse", 50], ["Visby", "Stockholm", null]]) {
  const t = performance.now(), r = R.rakna(o(a), o(b)), ok = km === null ? r === null : r && Math.abs(r.km / km - 1) < 0.12;
  fel += !ok;
  console.log(ok ? "OK " : "FEL", `${a}–${b}:`, r ? Math.round(r.km) + " km" : "ingen väg", `(väntat ${km ?? "ingen väg"}),`, Math.round(performance.now() - t), "ms");
}
process.exitCode = fel ? 1 : 0;
