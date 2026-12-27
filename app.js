"use strict";
{
  // Ändras av verktyg/ny_version.py, tillsammans med numret i sw.js
  const VERSION = "65";
  const UPPDATERAD = "27 december 2026";
  // Filtergrupper. En grupp visas om någon av ställets taggar finns i den.
  const GRUPPER = [
    { id: "hembygd", namn: "Hembygdsgårdar", ental: "Hembygdsgård", taggar: ["hembygdsgard"], pa: true },
    { id: "kyrkcafe", namn: "Kyrkcaféer", ental: "Kyrkcafé", taggar: ["kyrkcafe"], pa: true },
    { id: "cafe", namn: "Caféer", ental: "Café", taggar: ["sommarcafe", "gardscafe", "tradgardscafe", "slott_bruk_kvarn", "konditori", "kaffestuga", "vaffelstuga"], pa: true },
    { id: "fabod", namn: "Fäbodar", ental: "Fäbod", taggar: ["fabod"], pa: true },
    { id: "gamla", namn: "Gamla tider", ental: "Museum eller kulturmiljö", taggar: ["museum", "hantverk"], pa: true },
    { id: "bageri", namn: "Bagarstugor", ental: "Bagarstuga", taggar: ["bageri"], pa: true },
    { id: "lanthandel", namn: "Lanthandlar", ental: "Lanthandel", taggar: ["lanthandel"], pa: true },
    { id: "gardsbutik", namn: "Gårdsbutiker", ental: "Gårdsbutik", taggar: ["gardsbutik"], pa: false },
    { id: "loppis", namn: "Loppisar", ental: "Loppis", taggar: ["loppis"], pa: false },
    { id: "kommunhus", namn: "Kommunhus", ental: "Kommunhus", taggar: ["kommunhus"], pa: false },
    { id: "rast", namn: "Rastplatser", ental: "Rastplats", taggar: ["rastplats"], pa: false },
    { id: "utsikt", namn: "Utsiktsplatser", ental: "Utsiktsplats", taggar: ["utsikt"], pa: false },
    { id: "bad", namn: "Badplatser", ental: "Badplats", taggar: ["badplats"], pa: false },
  ];
  const ENTAL = { sommarcafe: "Sommarcafé", gardscafe: "Gårdscafé", tradgardscafe: "Trädgårdscafé", slott_bruk_kvarn: "Café i historisk miljö", konditori: "Konditori", kaffestuga: "Kaffestuga", vaffelstuga: "Våffelstuga", hantverk: "Hantverk" };
  // Knappen Fika väljer typerna där man ofta kan fika
  const FIKA = ["hembygd", "kyrkcafe", "cafe", "fabod", "bageri"];
  // Knappen Fikakorg väljer platserna där man kan duka upp sin egen fika. Det går oftast bra på en hembygdsgård
  const KORG = ["hembygd", "rast", "utsikt", "bad"];
  const STARTORT = { namn: "Leksand", lat: 60.7329, lon: 14.9968 };
  const SIDA = 40;

  const $ = (id) => document.getElementById(id);
  const minne = {
    las(k) { try { return JSON.parse(localStorage.getItem("smultron." + k)); } catch { return null; } },
    spara(k, v) { try { localStorage.setItem("smultron." + k, JSON.stringify(v)); } catch { /* privat läge */ } },
  };
  const el = (tagg, egenskaper = {}, ...barn) => {
    const e = Object.assign(document.createElement(tagg), egenskaper);
    e.append(...barn);
    return e;
  };
  const glyf = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#g-${id}"/></svg>`;
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, " ").trim();
  const avstand = (a, b) => {
    const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lon - a.lon) * r / 2);
    return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y));
  };
  const km = (d) => d < 1 ? Math.max(50, Math.round(d * 20) * 50) + " m" : d < 10 ? d.toFixed(1).replace(".", ",") + " km" : Math.round(d) + " km";

  let stallen = [], orter = [], smaorter = [], antal = SIDA, vakt = null, vald = null, folj = false;
  let rutt = null; // { fran, till, punkter, km } när Längs vägen är på
  let bredd = minne.las("bredd") || 5;
  let baraMina = false;
  // Mina ställen: [{ id, namn, lat, lon, sparad: true, besokt: "2026-07-01" }]. Namn och läge
  // gör att de hittas igen även om databasen byggs om och id:t ändras.
  let mina = minne.las("mina");
  if (!Array.isArray(mina)) mina = [];
  let utgang = minne.las("ort") || STARTORT; // { namn, lat, lon, jag }
  const sparade = minne.las("filter");
  const aktiva = new Set(Array.isArray(sparade) ? sparade : GRUPPER.filter((g) => g.pa).map((g) => g.id));
  // Kategorier som tillkommit sedan valet sparades ska synas, annars hittar ingen dem
  const kanda = minne.las("kanda") || ["hembygd", "kyrkcafe", "cafe", "vaffla", "bageri", "lanthandel", "gardsbutik", "loppis"];
  for (const g of GRUPPER) if (g.pa && !kanda.includes(g.id)) aktiva.add(g.id);
  // Version 35 slog på Kommunhus av sig själv. Slå av det en gång, sedan gäller det egna valet
  if (!minne.las("kommunhusAv")) { aktiva.delete("kommunhus"); minne.spara("kommunhusAv", true); }
  // Våfflor var en egen kategori till och med version 45. Den som bara hade den vald ska inte få en tom lista
  if (aktiva.delete("vaffla") && !aktiva.size) aktiva.add("cafe");
  minne.spara("filter", [...aktiva]);
  minne.spara("kanda", GRUPPER.map((g) => g.id));

  // ---------- Karta ----------
  const karta = L.map("karta", { minZoom: 4, maxZoom: 18, zoomControl: false, preferCanvas: true }).setView([utgang.lat, utgang.lon], 10);
  L.control.zoom({ position: "topright", zoomInTitle: "Zooma in", zoomOutTitle: "Zooma ut" }).addTo(karta);
  karta.attributionControl.setPrefix("");
  // Behåll mitten när kartans yta ändras, till exempel när tangentbordet fälls ihop
  new ResizeObserver(() => karta.invalidateSize({ animate: false })).observe($("karta"));
  karta.createPane("botten").style.zIndex = 150;
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, className: "osm", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(karta);
  const ortlager = L.layerGroup().addTo(karta);
  let kartbilder = false;
  osm.on("tileload", () => { if (!kartbilder) { kartbilder = true; ritaOrter(); } });
  const klungor = L.markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: (z) => (z > 10 ? 28 : 44), // nära orten ska ställena synas var för sig
    chunkedLoading: true,
    iconCreateFunction: (c) => L.divIcon({ className: "", iconSize: [38, 38], html: `<div class="klunga" style="width:38px;height:38px">${c.getChildCount()}</div>` }),
  }).addTo(karta);
  const harMarkor = L.marker([0, 0], { interactive: false, keyboard: false, zIndexOffset: 1000 });
  // Märket på ett ställe: kategori, och en liten symbol om det är sparat eller besökt
  const marke = (s) => glyf(s.grupp.id) + (s.mitt?.besokt ? `<i>${glyf("besokt")}</i>` : s.mitt?.sparad ? `<i>${glyf("mina")}</i>` : "");
  const ikon = (s, ar) => L.divIcon({ className: "", iconSize: [32, 32], html: `<div class="marke${ar ? " vald" : ""}">${marke(s)}</div>` });

  // Inbyggd karta: ligger under kartbilderna och syns utan täckning
  async function ritaBotten() {
    const k = await hamta("data/karta.json");
    const vand = (r) => r.map(([x, y]) => [y, x]);
    const farg = (n) => {
      const p = document.body.appendChild(el("i"));
      p.style.color = `var(${n})`;
      const f = getComputedStyle(p).color;
      p.remove();
      return f;
    };
    const renderer = L.canvas({ pane: "botten", padding: 0.3 });
    const bas = { pane: "botten", renderer, interactive: false };
    const land = L.polygon(k.land.map((p) => p.map(vand)), { ...bas, stroke: false, fillOpacity: 1 }).addTo(karta);
    const sjoar = L.polygon(k.sjoar.map((p) => p.map(vand)), { ...bas, stroke: false, fillOpacity: 1 }).addTo(karta);
    const vag = [0, 1].map((t) => L.polyline(k.vagar.filter((v) => v[0] === t).map((v) => vand(v[1])), { ...bas, weight: t ? 3 : 1.5 }).addTo(karta));
    const mala = () => {
      land.setStyle({ fillColor: farg("--land") });
      sjoar.setStyle({ fillColor: farg("--hav") });
      vag.forEach((v) => v.setStyle({ color: farg("--vag") }));
    };
    mala();
    matchMedia("(prefers-color-scheme:dark)").addEventListener("change", mala);
    new MutationObserver(mala).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  // Ortnamn behövs bara när kartbilderna saknas
  function ritaOrter() {
    ortlager.clearLayers();
    if (kartbilder) return;
    const ruta = karta.getBounds(), upptaget = [];
    for (const o of orter) {
      if (upptaget.length > 14) break;
      if (!ruta.contains([o.lat, o.lon])) continue;
      const p = karta.latLngToContainerPoint([o.lat, o.lon]);
      if (upptaget.some((q) => Math.abs(q.x - p.x) < 95 && Math.abs(q.y - p.y) < 34)) continue;
      upptaget.push(p);
      const namn = el("div", { className: "ortnamn", textContent: o.namn });
      L.marker([o.lat, o.lon], { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [-23, 10], html: namn }) }).addTo(ortlager);
    }
  }
  karta.on("moveend", ritaOrter);
  karta.on("dragstart", slapp);

  // ---------- Kartan följer med under färd ----------
  // "start": hela resan visas tills man har kört en bit, "ja": kartan följer med, "nej": man har själv flyttat kartan
  let farden = null, egenFard = false, skarmlas = null;
  const FARDKANT = { paddingTopLeft: [30, 30], paddingBottomRight: [58, 46] };
  const foljKnapp = el("button", { type: "button", id: "folj", textContent: "Följ mig", hidden: true });
  const foljRuta = L.control({ position: "bottomleft" });
  foljRuta.onAdd = () => { L.DomEvent.disableClickPropagation(foljKnapp); return foljKnapp; };
  foljRuta.addTo(karta);
  function sattFarden(v) {
    farden = v;
    foljKnapp.hidden = !v || v === "ja";
  }
  // Man tittar på något annat: varken Nära mig eller färden ska dra tillbaka kartan
  function slapp() {
    folj = false;
    if (farden) sattFarden("nej");
  }
  // Passar in rutan, och minns att det var appen som zoomade
  function passaIn(ruta, maxZoom = 18) {
    const z = Math.min(maxZoom, karta.getBoundsZoom(ruta, false, L.point(88, 76)));
    karta.stop();
    egenFard = z !== karta.getZoom();
    karta.fitBounds(ruta, { ...FARDKANT, maxZoom, animate: !lugnt() });
  }
  // Bilen och nästa ställe i samma bild. Är det långt dit visas trakten runt bilen
  function foljFarden() {
    if (!rutt || !farden || !utgang.jag) return;
    if (farden === "start" && avstand(rutt.fran, utgang) > 0.5) sattFarden("ja");
    if (farden !== "ja" || zoomar) return;
    const jag = Rutt.langs(rutt, utgang), har = jag.fran < 10 ? jag.efter : 0;
    const nasta = iListan.find((s) => s.langs.efter >= har), ruta = L.latLngBounds([[utgang.lat, utgang.lon]]);
    if (nasta) ruta.extend([nasta.lat, nasta.lon]);
    if (nasta && karta.getBoundsZoom(ruta, false, L.point(88, 76)) >= 9) return passaIn(ruta, 13);
    karta.stop();
    egenFard = karta.getZoom() !== 10;
    karta.setView([utgang.lat, utgang.lon], 10, { animate: !lugnt() });
  }
  foljKnapp.onclick = () => {
    if (vakt === null) naraMig();
    listaUpp();
    markeraTopp();
    sattFarden("ja");
    foljFarden();
  };
  karta.on("zoomstart", () => { if (!egenFard && farden) slapp(); });
  karta.on("moveend", () => { egenFard = false; });
  // Skärmen hålls tänd så länge man åker längs vägen från sin egen plats. Telefonen släpper låset när appen inte syns
  async function vaken() {
    const ja = () => rutt?.fran.jag && !document.hidden;
    if (!ja()) { skarmlas?.release().catch(() => {}); skarmlas = null; return; }
    if (skarmlas && !skarmlas.released) return;
    try {
      const las = await navigator.wakeLock?.request("screen");
      if (!las) return;
      if (ja() && (!skarmlas || skarmlas.released)) skarmlas = las;
      else las.release().catch(() => {});
    } catch { /* till exempel i strömsparläge */ }
  }
  document.addEventListener("visibilitychange", vaken);

  // ---------- Stället högst upp i listan visas på kartan ----------
  let topp = null, iListan = [], toppVakt = 0, egetHopp = false;
  // Zoomen man själv eller sökningen valt. Kartan zoomar ut från den vid behov och tillbaka när man scrollar upp
  let grundzoom = karta.getZoom(), egenZoom = false, zoomar = false, vantar = false;
  // Zoomen där flest ställen nära orten syns var för sig. Räcker det till sex väljs den närmaste
  function lagomZoom(u) {
    const yta = karta.getSize(), nara = synliga().map((s) => [avstand(u, s), s]).filter((x) => x[0] < 60).sort((a, b) => a[0] - b[0]).slice(0, 150);
    const antalVid = (zoom) => {
      const c = karta.project([u.lat, u.lon], zoom), egna = [];
      for (const [, s] of nara) {
        const p = karta.project([s.lat, s.lon], zoom).subtract(c);
        if (Math.abs(p.x) < yta.x / 2 - 16 && Math.abs(p.y) < yta.y / 2 - 16 && egna.every((q) => q.distanceTo(p) >= 28)) egna.push(p);
      }
      return Math.min(6, egna.length);
    };
    let bast = 11, flest = 0;
    for (const zoom of [14, 13, 12, 11, 10, 9]) {
      if (zoom < 11 && flest > 1) break; // långt ut bara där det är glest
      const n = antalVid(zoom);
      if (n > flest) { flest = n; bast = zoom; }
    }
    return bast;
  }
  const kartaTill = (u) => { grundzoom = lagomZoom(u); karta.setView([u.lat, u.lon], grundzoom); };
  karta.on("zoomstart", () => { zoomar = true; });
  karta.on("zoomend", () => {
    zoomar = false;
    if (!egenZoom) grundzoom = karta.getZoom();
    ritaPekare();
    egenZoom = false;
    if (vantar) { vantar = false; toppVakt ||= setTimeout(visaTopp, 0); }
  });
  // Första träffen får en egen markör, så att den syns även när den annars vore gömd i en klunga
  const forstaMarkor = L.marker([0, 0], { keyboard: false, zIndexOffset: 1900 });
  let forsta = null;
  forstaMarkor.on("click", () => { if (forsta) visa(forsta); });
  const pekare = L.marker([0, 0], { keyboard: false, zIndexOffset: 2000 });
  pekare.on("click", () => { if (topp) visa(topp); });
  // Appens eget hopp till listans början ska inte flytta kartan från orten
  const listaUpp = () => {
    clearTimeout(toppVakt);
    vantar = false;
    toppVakt = 0;
    egetHopp = $("listdel").scrollTop > 0;
    $("listdel").scrollTop = 0;
  };
  function markeraTopp() {
    const kant = $("listdel").getBoundingClientRect().top;
    const rad = [...$("lista").children].find((li) => { const r = li.getBoundingClientRect(); return li.stalle && r.bottom - kant > r.height * 0.4; });
    $("lista").querySelector(".topp")?.classList.remove("topp");
    topp = rad?.stalle || null;
    forsta = !rutt && !baraMina && topp && $("lista").firstElementChild.stalle || null;
    if (!forsta || forsta === topp) forstaMarkor.remove();
    else forstaMarkor.setLatLng([forsta.lat, forsta.lon]).setIcon(L.divIcon({ className: "", iconSize: [32, 32], html: `<div class="marke forsta">${marke(forsta)}</div>` })).addTo(karta);
    if (!topp) return pekare.remove();
    rad.classList.add("topp");
    ritaPekare();
  }
  // Den röda markören. Siffran säger hur många andra ställen som göms bakom den
  function ritaPekare() {
    if (!topp) return;
    const p = karta.project([topp.lat, topp.lon]);
    const bakom = forsta ? iListan.filter((s) => s !== topp && Math.abs(s.lat - topp.lat) < 1 && karta.project([s.lat, s.lon]).distanceTo(p) < 16).length : 0;
    pekare.setLatLng([topp.lat, topp.lon]).setIcon(L.divIcon({ className: "", iconSize: [32, 32], html: `<div class="marke pekare">${marke(topp)}${bakom ? `<b>+${bakom}</b>` : ""}</div>` })).addTo(karta);
  }
  const lugnt = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
  // Kartans läge när både första träffen och det markerade stället ska synas: mitt emellan dem.
  // Raderna ovanför räknas med, så att zoomen inte hoppar fram och tillbaka när man scrollar nedåt
  const KANT = { v: 28, h: 58, o: 28, n: 34 }; // plats för markörerna, zoomknapparna och källan
  function lageForTopp() {
    if (!forsta) return { mitt: [topp.lat, topp.lon], zoom: karta.getZoom() };
    const yta = karta.getSize(), a = karta.project([forsta.lat, forsta.lon], 0);
    let andel = 0, b = a;
    for (const { stalle: s } of $("lista").children) {
      b = karta.project([s.lat, s.lon], 0);
      andel = Math.max(andel, Math.abs(a.x - b.x) / Math.max(40, yta.x - KANT.v - KANT.h), Math.abs(a.y - b.y) / Math.max(40, yta.y - KANT.o - KANT.n));
      if (s === topp) break;
    }
    const zoom = Math.max(karta.getMinZoom(), Math.min(grundzoom, andel ? Math.floor(-Math.log2(andel)) : grundzoom));
    // Skjut mitten åt sidan om ett av ställena annars hamnar under zoomknapparna eller källan
    const skala = 2 ** zoom, halv = [Math.abs(a.x - b.x) * skala / 2, Math.abs(a.y - b.y) * skala / 2];
    const mitt = L.point((a.x + b.x) / 2 * skala + Math.max(0, halv[0] - yta.x / 2 + KANT.h), (a.y + b.y) / 2 * skala + Math.max(0, halv[1] - yta.y / 2 + KANT.n));
    return { mitt: karta.unproject(mitt, zoom), zoom };
  }
  // Flyttar kartan efter det markerade stället
  function visaTopp() {
    toppVakt = 0;
    if (!topp || document.querySelector("dialog[open]")) return;
    if (zoomar) { vantar = true; return; } // kartan tar inte emot nya lägen mitt i en zoomning
    slapp(); // annars drar positionen tillbaka kartan
    const stilla = lugnt(), { mitt, zoom } = lageForTopp();
    if (zoom === karta.getZoom()) return karta.panTo(mitt, { animate: !stilla, duration: 0.25 });
    egenZoom = true;
    karta.setView(mitt, zoom, stilla ? { animate: false } : {});
  }
  $("listdel").addEventListener("scroll", () => {
    requestAnimationFrame(markeraTopp);
    if (egetHopp) { egetHopp = false; return; }
    // Kartan följer med under tiden man scrollar, men högst var 120:e millisekund
    toppVakt ||= setTimeout(() => { markeraTopp(); visaTopp(); }, 120);
  }, { passive: true });

  // ---------- Lista ----------
  const synliga = () => stallen.filter((s) => (baraMina ? s.mitt : s.grupper.some((g) => aktiva.has(g))) && (!rutt || s.langs.fran <= bredd));
  const beskriv = (s) => [s.typ, s.ort].filter(Boolean).join(", ");

  // Fyller på listan innan man når slutet av den
  let fyllPa = () => {};
  const slutvakt = new IntersectionObserver((h) => { if (h.at(-1).isIntersecting) fyllPa(); }, { root: $("listdel"), rootMargin: "0px 0px 1000px" });
  function vaktaSlutet(finnsFler) {
    slutvakt.disconnect();
    $("fler").hidden = !finnsFler;
    matTomrum();
    if (finnsFler) slutvakt.observe($("fler")); // börjar om, så att den även säger till när slutet redan är nära
  }

  // Tomt utrymme sist, så att även det sista stället kan scrollas högst upp och markeras på kartan
  function matTomrum() {
    const lista = $("listdel"), sista = $("lista").lastElementChild, behovs = $("fler").hidden && sista?.stalle && sista !== $("lista").firstElementChild;
    const under = behovs && $("tomrum").getBoundingClientRect().top - sista.getBoundingClientRect().top + parseFloat(getComputedStyle(lista).paddingBottom);
    $("tomrum").style.height = behovs ? Math.max(0, Math.ceil(lista.clientHeight - under)) + "px" : 0;
  }
  {
    const vakt = new ResizeObserver(matTomrum);
    vakt.observe($("listdel"));
    vakt.observe($("lista"));
  }

  function ritaLista() {
    if (!stallen.length) return;
    for (const s of stallen) s.avst = avstand(utgang, s);
    let v = synliga(), har = 0;
    if (rutt) {
      // Under färd räknas avståndet härifrån, och passerade ställen försvinner
      const jag = utgang.jag && Rutt.langs(rutt, utgang);
      if (jag && jag.fran < 10) har = jag.efter;
      v = v.filter((s) => s.langs.efter >= har - 1).sort((a, b) => a.langs.efter - b.langs.efter);
      $("rubrik").textContent = `${rutt.fran.jag ? "Härifrån" : rutt.fran.namn} till ${rutt.till.namn}, ${Math.round(rutt.km - har)}\u00a0km${har ? " kvar" : ""}`;
    } else {
      v.sort((a, b) => a.avst - b.avst);
      $("rubrik").textContent = !v.length ? "Inga typer valda" : utgang.jag ? "Nära dig" : `Nära ${utgang.namn}`;
    }
    if (baraMina) {
      if (!rutt) $("rubrik").textContent = "Mina ställen";
      v.sort((a, b) => !!a.mitt.besokt - !!b.mitt.besokt); // kvar att besöka först
    }
    const borta = baraMina ? mina.filter((m) => !m.stalle) : [];
    $("saknas").hidden = !borta.length;
    $("saknas").textContent = "Finns inte längre i appen: " + borta.map((m) => m.namn).join(", ");
    $("langs").textContent = rutt ? "Avsluta" : "Längs vägen";
    $("bredd").hidden = !rutt;
    if (baraMina && !v.length) $("lista").replaceChildren(el("li", { textContent: rutt && mina.length ? "Inget av dina ställen ligger så nära vägen." : "Du har inte sparat något ännu. Öppna ett ställe och tryck på Spara eller Har varit här." }));
    else if (rutt && !v.length) $("lista").replaceChildren(el("li", { textContent: "Inga ställen så nära vägen. Välj ett större avstånd eller fler typer." }));
    else $("lista").replaceChildren(...v.slice(0, antal).map(rad));
    fyllPa = () => {
      $("lista").append(...v.slice(antal, antal + SIDA).map(rad));
      antal += SIDA;
      vaktaSlutet(v.length > antal);
    };
    vaktaSlutet(v.length > antal);
    iListan = v;
    markeraTopp();
    function rad(s) {
      const m = el("span", { className: "marke" });
      m.innerHTML = marke(s);
      const b = el("button", { type: "button" }, m, el("span", {}, el("b", { textContent: s.namn }), el("small", { textContent: beskriv(s) + (s.oppet?.tider.length ? ", tider finns" : "") + (rutt ? `, ${km(s.langs.fran)} från vägen` : "") + (s.mitt?.besokt ? `, besökt ${datum(s.mitt.besokt)}` : "") })), el("span", { className: "avst", textContent: rutt ? `om ${km(Math.max(0, s.langs.efter - har))}` : km(s.avst) }));
      b.onclick = () => visa(s, true);
      return el("li", { stalle: s }, b);
    }
  }
  // Stället man senast sökte fram syns på kartan även om dess typ är avstängd
  let sokt = null;
  function ritaMarkorer() {
    klungor.clearLayers();
    const syns = synliga();
    if (sokt && !syns.includes(sokt)) syns.push(sokt);
    klungor.addLayers(syns.map((s) => s.markor));
  }

  const minaKnapp = el("button", { type: "button", id: "f-mina" });
  minaKnapp.innerHTML = glyf("mina");
  minaKnapp.append("Mina ställen");
  const visaMina = (pa) => {
    baraMina = pa;
    minaKnapp.setAttribute("aria-pressed", pa);
    $("filter").classList.toggle("mina-pa", pa);
    antal = SIDA;
  };
  visaMina(false);
  minaKnapp.onclick = () => {
    visaMina(!baraMina);
    ritaLista();
    ritaMarkorer();
    listaUpp();
    if (baraMina && !rutt) {
      const v = synliga();
      slapp();
      if (v.length) karta.fitBounds(L.latLngBounds(v.map((s) => [s.lat, s.lon])), { padding: [40, 40], maxZoom: 12 });
    } else if (!rutt) kartaTill(utgang);
  };
  // Knappen bredvid öppnar rutan med alla typer. Den visar också hur många som är valda
  const NARA = 30; // km, för siffrorna i rutan
  const typKnapp = el("button", { type: "button", id: "typ-knapp" });
  const typer = GRUPPER.map((g) => {
    const siffra = el("small"), b = el("button", { type: "button", id: "f-" + g.id });
    b.innerHTML = glyf(g.id);
    b.append(el("span", { textContent: g.namn.replace(/(?=gårdar|stugor|handlar|butiker|platser)/, "\u00ad") }), siffra);
    b.onclick = () => { if (!aktiva.delete(g.id)) aktiva.add(g.id); bytTyper(); };
    return { g, b, siffra };
  });
  function ritaTyper() {
    for (const { g, b } of typer) b.setAttribute("aria-pressed", aktiva.has(g.id));
    const valda = GRUPPER.filter((g) => aktiva.has(g.id)), bara = (lista) => valda.length === lista.length && valda.every((g) => lista.includes(g.id));
    typKnapp.innerHTML = glyf(valda.length === 1 ? valda[0].id : "typer");
    typKnapp.append(valda.length === 1 ? valda[0].namn : bara(FIKA) ? "Fika" : bara(KORG) ? "Fikakorg" : valda.length === GRUPPER.length ? "Alla typer" : valda.length ? `${valda.length} av ${GRUPPER.length} typer` : "Inga typer");
    $("typ-alla").disabled = valda.length === GRUPPER.length;
    $("typ-inga").disabled = !valda.length;
    $("typ-fika").disabled = bara(FIKA);
    $("typ-korg").disabled = bara(KORG);
  }
  function bytTyper() {
    ritaTyper();
    minne.spara("filter", [...aktiva]);
    antal = SIDA;
    ritaLista();
    ritaMarkorer();
    listaUpp();
  }
  typKnapp.onclick = () => {
    if (baraMina) minaKnapp.click(); // tillbaka till typerna
    const nara = stallen.filter((s) => rutt ? s.langs.fran <= bredd : s.avst <= NARA);
    for (const { g, siffra } of typer) siffra.textContent = nara.filter((s) => s.grupper.includes(g.id)).length;
    $("typ-nara").textContent = "Siffran är antalet ställen " + (rutt ? "längs vägen." : `inom ${NARA / 10} mil från ${utgang.namn}.`);
    $("typer").showModal();
  };
  $("typ-alla").onclick = () => { for (const g of GRUPPER) aktiva.add(g.id); bytTyper(); };
  for (const [id, lista] of [["typ-fika", FIKA], ["typ-korg", KORG]]) $(id).onclick = () => { aktiva.clear(); for (const t of lista) aktiva.add(t); bytTyper(); };
  $("typ-inga").onclick = () => { aktiva.clear(); bytTyper(); };
  $("typer").querySelector(".stang").onclick = () => $("typer").close();
  $("typ-lista").append(...typer.map((t) => t.b));
  $("filter").append(minaKnapp, typKnapp);
  ritaTyper();

  // ---------- Mina ställen ----------
  const idag = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-"); };
  const datum = (d) => { const [y, m, dag] = d.split("-").map(Number); return new Date(y, m - 1, dag).toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" }); };
  function kopplaMina() {
    const perId = new Map(stallen.flatMap((s) => [s.id, ...(s.tidigare || [])].map((id) => [id, s])));
    for (const m of mina) {
      let s = perId.get(m.id);
      if (!s) {
        const n = norm(m.namn);
        s = stallen.filter((x) => avstand(m, x) < 3 && [x.namn, ...(x.andra_namn || [])].some((y) => norm(y) === n)).sort((a, b) => avstand(m, a) - avstand(m, b))[0];
      }
      if (!s || s.mitt === m) continue;
      if (s.mitt) { // två sparade ställen har visat sig vara samma
        s.mitt.sparad ||= m.sparad;
        s.mitt.besokt ||= m.besokt;
        mina = mina.filter((x) => x !== m);
        continue;
      }
      s.mitt = m;
      m.stalle = s;
      m.id = s.id;
    }
  }
  function sparaMina() {
    const v = mina.map(({ stalle, ...m }) => m);
    minne.spara("mina", v);
    return JSON.stringify(minne.las("mina")) === JSON.stringify(v);
  }
  // falt: "sparad" eller "besokt". Ger false om telefonen inte kunde spara
  function markera(s, falt) {
    const m = s.mitt || { id: s.id, namn: s.namn, lat: s.lat, lon: s.lon, stalle: s };
    if (m[falt]) delete m[falt];
    else m[falt] = falt === "besokt" ? idag() : true;
    if (!s.mitt) { s.mitt = m; mina.push(m); }
    if (!m.sparad && !m.besokt) { mina = mina.filter((x) => x !== m); s.mitt = null; }
    const ok = sparaMina();
    navigator.storage?.persist?.().catch(() => { /* webbläsaren bestämmer själv */ });
    s.markor.setIcon(ikon(s, vald === s));
    ritaLista();
    if (baraMina) ritaMarkorer();
    return ok;
  }

  // ---------- Ett ställe ----------
  const webb = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
  let listplats = 0; // platsen i listan för stället som visas, även om det hinner försvinna därifrån
  // Föregående (-1) eller nästa (1) ställe i listan
  const granne = (steg) => {
    const i = iListan.indexOf(vald);
    return iListan[i >= 0 ? i + steg : steg > 0 ? listplats : listplats - 1];
  };
  function bladdra(steg, fokus) {
    const s = granne(steg);
    if (!s) return;
    const i = iListan.indexOf(s);
    while (i >= antal) fyllPa();
    // Listan följer med, så att man är på rätt ställe när rutan stängs
    const rad = [...$("lista").children].find((li) => li.stalle === s), lista = $("listdel"), forut = lista.scrollTop;
    if (rad) lista.scrollTop += rad.getBoundingClientRect().top - lista.getBoundingClientRect().top;
    egetHopp = lista.scrollTop !== forut;
    visa(s, true);
    $("stalle").scrollTop = 0;
    if (fokus) $("stalle").querySelector(steg > 0 ? ".nasta" : ".forra").focus({ preventScroll: true });
    if (!lugnt()) $("stalle").querySelector(".kort").animate([{ transform: `translateX(${steg * 60}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 180, easing: "ease-out" });
  }
  function visa(s, flytta) {
    if (vald) vald.markor.setIcon(ikon(vald));
    vald = s;
    s.markor.setIcon(ikon(s, true));
        const lank = (href, text, stor) => el("a", { href, textContent: text, target: "_blank", rel: "noopener", className: stor ? "stor" : "" });
    const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent), mal = `${s.lat},${s.lon}`;
    const knappar = el("div", { className: "knappar" },
      lank(apple ? `https://maps.apple.com/?daddr=${mal}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${mal}&travelmode=driving`, "Vägbeskrivning", true));
    if (webb(s.webb)) knappar.append(lank(webb(s.webb), "Webbplats"));
    if (rutt) knappar.append(lank(`https://www.google.com/maps/dir/?api=1&destination=${rutt.till.lat},${rutt.till.lon}&waypoints=${mal}&travelmode=driving`, `Kör via hit till ${rutt.till.namn}`));
    if (apple) knappar.append(lank(`https://www.google.com/maps/dir/?api=1&destination=${mal}&travelmode=driving`, "Vägbeskrivning i Google Maps"));
    if (webb(s.social)) knappar.append(lank(webb(s.social), "Facebook eller annan sida"));
    if (webb(s.guide)) knappar.append(lank(webb(s.guide), "Läs mer " + ({ "www.visitdalarna.se": "hos Visit Dalarna", "sv.wikipedia.org": "på Wikipedia", "fabod.se": "i fäbodbrukarnas lista", "jkpg.com": "hos Destination Jönköping", "www.visittingsryd.se": "hos Visit Tingsryd", "visithultsfred.se": "hos Visit Hultsfred" }[new URL(s.guide).hostname] || "")));
    if (!webb(s.webb)) knappar.append(lank("https://www.google.com/search?q=" + encodeURIComponent(s.namn + " " + (s.ort || "")), "Sök efter en webbplats"));
    const stang = el("button", { className: "stang", type: "button", textContent: "×", ariaLabel: "Stäng" });
    stang.onclick = () => $("stalle").close();
    const m = el("span", { className: "marke" });
    m.innerHTML = marke(s);
    if (iListan.includes(s)) listplats = iListan.indexOf(s);
    const bladknapp = (steg, namn, klass, tecken) => {
      const b = el("button", { type: "button", className: klass, textContent: tecken, ariaLabel: namn, disabled: !granne(steg) });
      b.onclick = () => bladdra(steg, true);
      return b;
    };
    const blad = el("span", { className: "blad", hidden: !iListan.includes(s) }, bladknapp(-1, "Föregående ställe", "forra", "‹"), bladknapp(1, "Nästa ställe", "nasta", "›"));
    const minfel = el("p", { hidden: true, textContent: "Telefonen kunde inte spara. Är webbläsaren i privat läge?" });
    minfel.setAttribute("role", "alert");
    const minrad = el("div", { className: "mina" }, ...[["sparad", "mina", "Spara", () => "Sparad"], ["besokt", "besokt", "Har varit här", (d) => "Besökt " + datum(d)]].map(([falt, g, av, pa]) => {
      const b = el("button", { type: "button", id: "m-" + falt });
      const rita = () => {
        const v = s.mitt?.[falt];
        b.innerHTML = glyf(g);
        b.append(v ? pa(v) : av);
        b.setAttribute("aria-pressed", !!v);
      };
      b.onclick = () => { minfel.hidden = markera(s, falt); rita(); m.innerHTML = marke(s); };
      rita();
      return b;
    }));
    const kort = el("div", { className: "kort" }, el("h2", { id: "s-namn", textContent: s.namn }),
      el("p", { className: "kat" }, m, el("span", { textContent: beskriv(s) }), blad),
      el("p", { textContent: (rutt ? `Ungefär ${km(s.langs.fran)} från vägen mellan ${rutt.fran.jag ? "din start" : rutt.fran.namn} och ${rutt.till.namn}.` : `${km(avstand(utgang, s))} från ${utgang.jag ? "dig" : utgang.namn}, fågelvägen.`) + (!s.servering ? "" : s.oppet ? " Har servering." : " Har troligen servering.") }));
    if (s.andra_namn) kort.append(el("p", { className: "liten", textContent: "Kallas även: " + s.andra_namn.join(", ") }));
    const o = s.oppet;
    if (o?.om || s.om) kort.append(el("p", { textContent: o?.om || s.om }));
    if (o?.tider.length) {
      kort.append(el("div", { className: "tider" }, el("b", { textContent: o.sasong }), el("ul", {}, ...o.tider.map((t) => el("li", { textContent: t })))),
        el("p", { className: "liten", textContent: `Tiderna kan ändras från år till år. Uppgifterna lästes ${o.last}. Kontrollera innan du kör.` }));
    } else kort.append(el("p", { textContent: "Vi vet inte öppettiderna. Kontrollera innan du kör." }));
    if (webb(o?.kalla)) knappar.append(lank(webb(o.kalla), "Källa för uppgifterna"));
    kort.append(minrad, minfel, knappar);
    $("stalle").replaceChildren(stang, kort);
    if (!$("stalle").open) $("stalle").showModal();
    if (flytta) {
      // Mitt i den del av kartan som syns ovanför rutan, om den är stor nog
      const yta = $("karta").getBoundingClientRect(), zoom = Math.max(karta.getZoom(), 13), ruta = $("stalle").getBoundingClientRect();
      const tackt = ruta.left > yta.left + yta.width / 2 || ruta.top - yta.top < 60 ? 0 : Math.max(0, yta.bottom - ruta.top);
      slapp();
      karta.setView(karta.unproject(karta.project([s.lat, s.lon], zoom).add([0, tackt / 2]), zoom), zoom);
    }
  }
  const rot = document.documentElement;
  // Kortet når alltid minst upp till kartans underkant (används i app.css på smala skärmar)
  const matKort = () => rot.style.setProperty("--under-kartan", Math.max(0, innerHeight - $("karta").getBoundingClientRect().bottom) + "px");
  new ResizeObserver(matKort).observe($("listdel"));
  addEventListener("resize", matKort);
  // Svep åt vänster för nästa ställe och åt höger för föregående, eller piltangenterna
  {
    let start = null, dx = 0;
    const ruta = $("stalle"), kort = () => ruta.querySelector(".kort");
    const slapp = () => { start = null; if (kort()) kort().style.transform = ""; };
    ruta.addEventListener("touchstart", (e) => {
      if (e.touches.length > 1) return slapp();
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, vagrat: null };
      dx = 0;
    }, { passive: true });
    ruta.addEventListener("touchmove", (e) => {
      if (!start) return;
      dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (start.vagrat === null && Math.hypot(dx, dy) > 10) start.vagrat = Math.abs(dx) > Math.abs(dy) * 1.3;
      if (start.vagrat === false) return slapp();
      if (start.vagrat) kort().style.transform = `translateX(${granne(dx < 0 ? 1 : -1) ? dx : dx / 5}px)`;
    }, { passive: true });
    ruta.addEventListener("touchend", () => {
      const steg = dx < 0 ? 1 : -1, langt = start?.vagrat && Math.abs(dx) > 50 && granne(steg);
      slapp();
      if (langt) bladdra(steg);
    });
    ruta.addEventListener("touchcancel", slapp);
    ruta.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") bladdra(1); if (e.key === "ArrowLeft") bladdra(-1); });
  }
  $("version").textContent = `Version ${VERSION}, uppdaterad ${UPPDATERAD}`;
  $("om-knapp").onclick = () => $("om").showModal();
  $("stalle").addEventListener("close", () => { if (vald) vald.markor.setIcon(ikon(vald)); vald = null; });
  $("om").querySelector(".stang").onclick = () => $("om").close();
  // Hur kompakt appen är: 1 (större), 2 (standard) eller 3 (tätast). Storlekarna står i app.css, och index.html sätter läget innan sidan ritas.
  $("inst-knapp").onclick = () => $("inst").showModal();
  $("inst").querySelector(".stang").onclick = () => $("inst").close();
  for (const val of $("tathet").elements) {
    val.checked = val.value === rot.dataset.tathet;
    val.onchange = () => {
      minne.spara("tathet", +val.value);
      const rad = $("lista").querySelector(".topp"), lista = $("listdel"), forut = lista.scrollTop;
      rot.dataset.tathet = val.value;
      // Samma ställe ska ligga överst även när raderna får en annan höjd
      if (forut && rad) lista.scrollTop += rad.getBoundingClientRect().top - lista.getBoundingClientRect().top;
      egetHopp = lista.scrollTop !== forut;
    };
  }
  // ---------- Lägg på hemskärmen ----------
  // Android (Chrome, Samsung Internet, Edge) skickar beforeinstallprompt, och då kan vår knapp installera appen.
  // iPhone saknar det: där visar vi hur man gör själv. Rutan kommer av sig själv en stund efter start, högst två
  // gånger med en månad emellan, och finns alltid i Om-rutan.
  {
    const installerad = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    let fraga = null, klar = false;
    const rita = () => {
      $("hem-ja").hidden = !fraga;
      $("hem-hur").hidden = !!fraga;
      $("hem-hur").textContent = ios ? "Tryck på Dela, rutan med en pil uppåt, och välj Lägg till på hemskärmen. Ser du inte Dela? Titta under de tre prickarna."
        + (mina.length ? " Mina ställen som du har sparat här följer inte med till hemskärmen." : "")
        : "Öppna webbläsarens meny och välj Installera appen eller Lägg till på startskärmen.";
      $("hem-knapp").hidden = installerad();
    };
    const visa = () => { rita(); $("om").close(); $("hem").showModal(); };
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); fraga = e; rita(); });
    addEventListener("appinstalled", () => { klar = true; fraga = null; $("hem").close(); $("hem-knapp").hidden = true; });
    $("hem-knapp").onclick = visa;
    $("hem-ja").onclick = async () => {
      const f = fraga;
      fraga = null; // Webbläsaren låter oss bara fråga en gång per händelse
      $("hem").close();
      f?.prompt();
    };
    $("hem-nej").onclick = $("hem").querySelector(".stang").onclick = () => $("hem").close();
    $("hem").addEventListener("close", () => minne.spara("hem", { ganger: (minne.las("hem")?.ganger || 0) + 1, senast: Date.now() }));
    const sjalv = setInterval(() => {
      const m = minne.las("hem");
      if (klar || installerad() || m?.ganger >= 2 || Date.now() - (m?.senast || 0) < 30 * 864e5) return clearInterval(sjalv);
      // Stör inte mitt i något annat, och bara där det går att installera
      if (document.hidden || document.querySelector("dialog[open]") || document.activeElement?.matches("input") || !matchMedia("(pointer: coarse)").matches) return;
      if (!fraga && !(ios && /Safari\//.test(navigator.userAgent))) return;
      clearInterval(sjalv);
      visa();
    }, 20000);
    rita();
  }
  for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d && e.offsetY < 0) d.close(); });

  // ---------- Position ----------
  const besked = (t) => { $("besked").textContent = t || ""; $("besked").hidden = !t; };
  // Ringen visar hur säker positionen är. Är den mycket osäker länge har telefonen troligen bara lov att ge ungefärlig plats
  const ring = L.circle([0, 0], { radius: 0, color: "#0b67c2", weight: 1.5, opacity: 0.6, fillOpacity: 0.12, interactive: false });
  // En liten varning på kartan. Texten visas först när man trycker på den
  let felmarginal = 0, grovTid = 0, omTid = 0;
  const varning = el("div", { id: "osaker", hidden: true });
  const varningKnapp = el("button", { type: "button", ariaLabel: "Osäker position, visa mer" });
  varningKnapp.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M12 3.500 22 20.500H2zM12 10v4.500M12 17.400v.1"/></svg>';
  const varningText = el("p"), varningStang = el("button", { type: "button", className: "stang", ariaLabel: "Stäng", textContent: "×" });
  const varningRuta = el("div", { role: "status", hidden: true }, varningText, varningStang);
  varning.append(varningKnapp, varningRuta);
  const varningPlats = L.control({ position: "topleft" });
  varningPlats.onAdd = () => { L.DomEvent.disableClickPropagation(varning); return varning; };
  varningPlats.addTo(karta);
  const visaVarning = (pa) => {
    varningRuta.hidden = !pa;
    varningKnapp.hidden = pa;
  };
  varningKnapp.onclick = () => { visaVarning(true); varningStang.focus({ preventScroll: true }); };
  varningStang.onclick = () => { visaVarning(false); varningKnapp.focus({ preventScroll: true }); };
  function utanVarning() {
    clearTimeout(grovTid);
    grovTid = 0;
    varning.hidden = true;
    visaVarning(false);
  }
  function utanRing() {
    ring.remove();
    utanVarning();
  }
  const GROV = 100; // meter. Är positionen sämre än så en längre stund frågas telefonen på nytt
  function visaRing(c) {
    felmarginal = c.accuracy || 0;
    if (felmarginal <= GROV) { clearTimeout(omTid); omTid = 0; } else omTid ||= setTimeout(nyVakt, 45000);
    ring.setLatLng([c.latitude, c.longitude]).setRadius(felmarginal).addTo(karta);
    if (felmarginal < 1000) return utanVarning();
    varningText.textContent = `Din position är osäker, på ungefär ${km(felmarginal / 1000)} när. Kontrollera att exakt plats är på för webbläsaren i telefonens inställningar.`;
    // Den första positionen är ofta grov innan GPS:en har kommit igång
    grovTid ||= setTimeout(() => { varning.hidden = false; }, 8000);
  }
  function flyttaTill(u, flytta = true) {
    utgang = u;
    if (!u.jag) utanRing();
    antal = SIDA;
    besked();
    harMarkor.setLatLng([u.lat, u.lon]).setIcon(L.divIcon({ className: "har" + (u.jag ? "" : " ort"), iconSize: [18, 18] })).addTo(karta);
    if (flytta) kartaTill(u);
    ritaLista();
    listaUpp();
  }
  function stoppaVakt() {
    if (vakt !== null) navigator.geolocation.clearWatch(vakt);
    vakt = null;
    clearTimeout(omTid);
    omTid = 0;
    utanRing();
    folj = false;
    $("nara").removeAttribute("aria-busy");
  }
  function naraMig() {
    if (!navigator.geolocation) return besked("Telefonen lämnar inte ut någon position här. Sök på en ort i stället.");
    if (vakt !== null) {
      if (utgang.jag) {
        flyttaTill(utgang); // listan också, den kan vara scrollad eller svept långt bort
        folj = true;
      }
      return;
    }
    folj = true;
    $("nara").setAttribute("aria-busy", "true");
    bevaka(15000);
  }
  // Telefonen kan fastna på en grov eller gammal position. Då hjälper det att börja om, utan att godta en sparad position
  function nyVakt() {
    clearTimeout(omTid);
    omTid = 0;
    if (vakt === null) return;
    if (!document.hidden) {
      navigator.geolocation.clearWatch(vakt);
      bevaka(0);
    }
    if (felmarginal > GROV) omTid = setTimeout(nyVakt, 45000);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && utgang.jag) nyVakt(); });
  function bevaka(maximumAge) {
    vakt = navigator.geolocation.watchPosition((p) => {
      const ny = { namn: "dig", lat: p.coords.latitude, lon: p.coords.longitude, jag: true };
      $("nara").removeAttribute("aria-busy");
      minne.spara("position", true);
      if (!utgang.jag) {
        flyttaTill(ny, !rutt);
        visaRing(p.coords);
        return foljFarden();
      }
      harMarkor.setLatLng([ny.lat, ny.lon]);
      visaRing(p.coords);
      if (avstand(utgang, ny) < 0.2) return;
      utgang = ny;
      besked();
      if (folj && !rutt) karta.panTo([ny.lat, ny.lon]);
      ritaLista();
      foljFarden();
    }, (fel) => {
      if (fel.code !== 1 && utgang.jag) return; // tillfälligt tapp under färd: behåll senaste läget
      stoppaVakt();
      if (fel.code === 1) minne.spara("position", false);
      besked(fel.code === 1 ? "Appen fick inte läsa din position. Tillåt plats i webbläsarens inställningar, eller sök på en ort." : "Hittar inte din position just nu. Försök igen eller sök på en ort.");
    }, { enableHighAccuracy: true, maximumAge, timeout: 20000 });
  }
  $("nara").onclick = () => {
    // Knappen avslutar resan. Positionen följs ändå längs vägen när man åker från Min plats
    if (rutt) { avslutaRutt(); listaUpp(); ritaLista(); }
    naraMig();
  };

  // ---------- Orter ----------
  // Sorterna i data/smaorter.json
  const ORTSORT = ["By", "Stadsdel", "Stadsdel", "Ö", "Kommun"];
  const plats = (x) => ({ namn: x.namn, lat: x.lat, lon: x.lon, ...(x.jag && { jag: true }) });

  async function hamtaSmaorter() {
    smaorter = Object.entries(await hamta("data/smaorter.json")).flatMap(([kommun, [folk, rader]]) => rader.map(([namn, lat, lon, sort, andra]) => ({
      namn, lat, lon,
      under: sort === 4 ? "Kommun" : `${ORTSORT[sort]} i ${kommun}`,
      sok: norm(namn) + (andra ? " | " + norm(andra) : ""), i: norm(kommun),
      // Stadsdelar i stora städer före småbyar med samma namn
      folk: [0, folk / 2000, folk / 200, 100, 50][sort],
    })));
    if (document.activeElement === $("sok")) sok();
  }
  // Orter vars namn börjar på texten. Kommunen kan skrivas till: "Haga Orust"
  function hittaOrter(text, n) {
    const q = norm(text), ord = q.split(" "), skrivet = text.trim().toLowerCase();
    if (!q) return [];
    const traff = [];
    for (const lista of [orter, smaorter]) for (const x of lista) {
      const s = " " + x.sok;
      let rang;
      if (x.sok === q || x.sok.startsWith(q + " |")) rang = 0;
      else if (x.sok.startsWith(q)) rang = 2;
      else if (s.includes(" " + q)) rang = 3;
      else if (ord.length > 1 && s.includes(" " + ord[0]) && ord.every((o) => `${s} ${x.i}`.includes(" " + o))) rang = x.sok.startsWith(ord[0] + " ") || x.sok === ord[0] ? 1 : 4;
      else continue;
      // Å, Ä och Ö räknas som A och O, men rätt stavat går före
      traff.push({ x, rang, stavat: x.namn.toLowerCase().startsWith(skrivet) ? 0 : 1, d: avstand(utgang, x) });
    }
    traff.sort((a, b) => a.rang - b.rang || a.stavat - b.stavat || b.x.folk - a.x.folk || a.d - b.d);
    // Många byar heter samma sak: visa då fler
    return traff.slice(0, Math.max(n, Math.min(12, traff.filter((t) => t.rang < 2).length))).map((t) => t.x);
  }

  // OpenStreetMaps söktjänst får inte användas för förslag bokstav för bokstav. Den frågas därför
  // bara när appen inte hittar orten själv, och först när man har skrivit klart.
  const SKRIVPAUS = 1500; // ms
  const osmSvar = new Map(); // samma fråga ställs bara en gång
  async function fragaOsm(text) {
    if (osmSvar.has(norm(text))) return osmSvar.get(norm(text));
    const u = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ q: text.trim(), format: "jsonv2", countrycodes: "se", limit: 8, addressdetails: 1, "accept-language": "sv" });
    const r = await fetch(u, { signal: AbortSignal.timeout?.(12000) });
    if (!r.ok) throw new Error("OpenStreetMap: " + r.status);
    const ut = [];
    for (const x of await r.json()) {
      const o = { namn: x.name || x.display_name.split(",").slice(0, 2).reverse().join(" ").trim(), lat: +x.lat, lon: +x.lon, folk: 0 };
      o.under = [x.address?.municipality || x.address?.city || x.address?.town, x.address?.county || x.address?.state].filter((y) => y && y !== o.namn).join(", ") || "Sverige";
      if (!ut.some((y) => y.namn === o.namn && avstand(y, o) < 2)) ut.push(o);
    }
    osmSvar.set(norm(text), ut);
    return ut;
  }
  // Knapp som frågar OpenStreetMap och lämnar svaret till visa(orter, fel). Med sjalv trycks den in av sig själv.
  function osmKnapp(text, visa, sjalv) {
    const b = el("button", { type: "button", className: "osm" }, el("b", { textContent: `Sök ”${text.trim()}” på OpenStreetMap` }));
    b.onclick = async () => {
      if (b.getAttribute("aria-busy")) return;
      b.setAttribute("aria-busy", "true");
      b.firstChild.textContent = "Söker på OpenStreetMap …";
      try {
        const o = await fragaOsm(text);
        visa(o, o.length ? "" : `OpenStreetMap hittar inte heller ”${text.trim()}” i Sverige. Kontrollera stavningen.`);
      } catch (e) {
        console.error(e);
        visa([], "Får inget svar från OpenStreetMap. Kontrollera uppkopplingen och försök igen.");
      }
    };
    if (sjalv) {
      b.firstChild.textContent = "Söker på OpenStreetMap …";
      // Skriver man vidare byts knappen ut, och då blir det ingen fråga
      setTimeout(() => { if (b.isConnected && b.offsetParent) b.click(); }, osmSvar.has(norm(text)) ? 0 : SKRIVPAUS);
    }
    return b;
  }

  // ---------- Sök ----------
  // Det man har valt i sökrutan, senast först: { stalle: id } eller en ort. Sparas bara i telefonen.
  const SENASTE = 6;
  const senaste = () => { const l = minne.las("senaste"); return Array.isArray(l) ? l : []; };
  function minnsSokning(ny) {
    const nyckel = (x) => x.stalle || `${x.namn} ${x.lat} ${x.lon}`;
    minne.spara("senaste", [ny, ...senaste().filter((x) => nyckel(x) !== nyckel(ny))].slice(0, SENASTE));
  }
  const VAFFELORD = ["vafflor", "vafflan", "vaffelstugor", "vaffelstugan", "vaffelcafeer"];
  function sok() {
    const q = norm($("sok").value), ruta = $("traffar");
    const tom = !$("sok").value.trim();
    if (q.length < 2 && !tom) { ruta.hidden = true; return; }
    const ord = q.split(" "), passar = (t) => ord.every((o) => t.includes(o));
    const rang = (t) => t === q ? 0 : t.startsWith(q) ? 1 : t.includes(" " + q) ? 2 : 3;
    const text = $("sok").value, o = hittaOrter(text, 5);
    // ”Våfflor” ger alla ställen som har våfflor, närmast först. Fler ord begränsar: ”våfflor sälen”
    const arVaffla = (w) => w.length > 3 && VAFFELORD.some((v) => v.startsWith(w)), ovriga = ord.filter((w) => !arVaffla(w));
    const vafflor = ovriga.length === ord.length ? [] : stallen.filter((x) => x.vafflor && ovriga.every((w) => x.sok.includes(w)))
      .sort((a, b) => (rang(norm(b.namn)) === 0) - (rang(norm(a.namn)) === 0) || a.avst - b.avst).slice(0, SIDA);
    const s = vafflor.length ? vafflor : stallen.filter((x) => passar(x.sok)).sort((a, b) => rang(norm(a.namn)) - rang(norm(b.namn)) || a.avst - b.avst).slice(0, 20);
    const knapp = (rubrik, under, gor) => {
      const b = el("button", { type: "button" }, el("b", { textContent: rubrik }), el("span", { textContent: under }));
      b.onclick = () => { ruta.hidden = true; $("sok").value = ""; $("sok").blur(); gor(); };
      return b;
    };
    const ortknapp = (x) => knapp("Nära " + x.namn, x.under, () => {
      stoppaVakt();
      const u = plats({ ...x, jag: false });
      minnsSokning({ ...u, under: x.under });
      avslutaRutt();
      minne.spara("ort", u);
      flyttaTill(u);
    });
    const stallknapp = (x) => knapp(x.namn, `${beskriv(x)}, ${km(x.avst)}`, () => { minnsSokning({ stalle: x.id }); sokt = x; ritaMarkorer(); visa(x, true); });
    if (tom) {
      const rader = senaste().map((x) => {
        if (!x.stalle) return ortknapp(x);
        const y = stallen.find((z) => z.id === x.stalle); // kan ha försvunnit ur databasen
        return y && stallknapp(y);
      }).filter(Boolean);
      const rensa = el("button", { type: "button", id: "rensa", textContent: "Rensa" });
      rensa.onclick = () => { minne.spara("senaste", []); ruta.hidden = true; };
      ruta.replaceChildren(el("div", { className: "rad senaste" }, el("span", { textContent: "Senaste sökningar" }), rensa), ...rader);
      ruta.hidden = !rader.length;
      ruta.scrollTop = 0;
      return;
    }
    const stallknappar = () => s.map(stallknapp);
    // Många orter kan heta likadant. De får inte skymma ställen med samma namn: ”Vallby” är tolv orter och ett friluftsmuseum
    const forst = o.length > 3 && !vafflor.length ? s.filter((x) => rang(norm(x.namn)) < 3).slice(0, 3) : [];
    // Finns varken orten eller ett ställe med det namnet i appen frågas OpenStreetMap utan att man trycker
    const sjalv = q.length > 3 && !vafflor.length && !o.length && !s.some((x) => [x.namn, ...(x.andra_namn || [])].some((n) => rang(norm(n)) < 3));
    const osm = osmKnapp(text, (svar, fel) => {
      if ($("sok").value !== text || ruta.hidden) return; // man har hunnit göra något annat
      ruta.replaceChildren(...svar.map(ortknapp), ...(fel ? [el("p", { textContent: fel })] : []), ...stallknappar());
    }, sjalv);
    ruta.replaceChildren(
      ...o.slice(0, forst.length ? 2 : o.length).map(ortknapp),
      ...forst.map(stallknapp),
      ...(forst.length ? o.slice(2).map(ortknapp) : []),
      ...(sjalv ? [osm] : []),
      ...(vafflor.length ? [el("p", { className: "liten", textContent: `Ställen med våfflor, närmast ${utgang.jag ? "dig" : utgang.namn} först` })] : []),
      ...s.filter((x) => !forst.includes(x)).map(stallknapp),
      ...(q.length > 2 && !sjalv ? [osm] : []));
    if (!sjalv && !o.length && !s.length) ruta.prepend(el("p", { textContent: "Inga träffar i appen." }));
    ruta.hidden = false;
  }
  $("sok").addEventListener("input", sok);
  $("sok").addEventListener("focus", sok);
  // Fältet kan ha kvar markören när rutan har stängts, och då kommer inget nytt focus
  $("sok").addEventListener("click", () => { if ($("traffar").hidden) sok(); });
  $("sok").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && $("sok").value.trim()) ($("traffar").querySelector("button:not(.osm)") || $("traffar").querySelector("button"))?.click();
    if (e.key === "Escape") $("traffar").hidden = true;
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("header")) $("traffar").hidden = true; });

  // ---------- Längs vägen ----------
  const ruttlager = L.layerGroup().addTo(karta);
  const val = { fran: null, till: null }; // valda orter i formuläret
  let vagnat = null;

  const resaFel = (t) => { $("resa-fel").textContent = t || ""; $("resa-fel").hidden = !t; };
  const valj = (falt, x) => {
    val[falt] = plats(x);
    $(falt).value = x.jag ? "Min plats" : x.namn;
    $(falt + "-forslag").replaceChildren();
    resaFel();
  };
  const ortval = (falt, lista) => lista.map((x) => {
    const b = el("button", { type: "button" }, x.namn + " ", el("small", { textContent: x.under }));
    b.onclick = () => { valj(falt, x); if (falt === "fran") $("till").focus(); };
    return b;
  });
  const osmForslag = (falt, sjalv) => {
    const text = $(falt).value;
    return osmKnapp(text, (svar, fel) => {
      if ($(falt).value !== text) return;
      $(falt + "-forslag").replaceChildren(...ortval(falt, svar));
      resaFel(fel);
    }, sjalv);
  };
  // Fyller i Från med platsen där man är. Skriver man något själv under tiden gäller det
  let soker = null;
  function franMinPlats() {
    val.fran = null;
    $("fran").value = "Hämtar din plats …";
    $("fran-forslag").replaceChildren();
    resaFel();
    const denna = soker = new Promise((klar) => {
      const miss = (fel) => {
        if (soker === denna) {
          soker = null;
          $("fran").value = "";
          resaFel(fel?.code === 1 ? "Appen fick inte läsa din position. Skriv en ort att åka från." : "Hittar inte din position just nu. Skriv en ort att åka från.");
        }
        klar();
      };
      if (!navigator.geolocation) return setTimeout(miss, 0);
      navigator.geolocation.getCurrentPosition((p) => {
        if (soker === denna) {
          soker = null;
          valj("fran", { namn: "dig", lat: p.coords.latitude, lon: p.coords.longitude, jag: true });
        }
        klar();
      }, miss, { enableHighAccuracy: true, maximumAge: 60000, timeout: 15000 });
    });
  }
  for (const falt of ["fran", "till"]) {
    $(falt).addEventListener("input", () => {
      val[falt] = null;
      if (falt === "fran") soker = null;
      resaFel();
      const knappar = ortval(falt, hittaOrter($(falt).value, 5));
      const langd = norm($(falt).value).length;
      if (langd > 2) knappar.push(osmForslag(falt, langd > 3 && !knappar.length));
      if (falt === "fran" && (utgang.jag || navigator.geolocation && "min plats".startsWith(norm($(falt).value)))) {
        const b = el("button", { type: "button", textContent: "Min plats" });
        b.onclick = () => { if (utgang.jag) valj("fran", utgang); else franMinPlats(); if (!val.till) $("till").focus(); };
        knappar.unshift(b);
      }
      $(falt + "-forslag").replaceChildren(...knappar);
    });
    $(falt).addEventListener("focus", () => $(falt).select());
  }

  function ritaRutt() {
    ruttlager.clearLayers();
    if (!rutt) return;
    const l = rutt.punkter.map((p) => [p[0], p[1]]);
    L.polyline(l, { color: "#fff", weight: 9, opacity: 0.9, interactive: false }).addTo(ruttlager);
    const linje = L.polyline(l, { color: "#c4152f", weight: 5, interactive: false }).addTo(ruttlager);
    L.marker([rutt.till.lat, rutt.till.lon], { interactive: false, keyboard: false, zIndexOffset: 900, icon: L.divIcon({ className: "har ort", iconSize: [18, 18] }) }).addTo(ruttlager);
    folj = false;
    passaIn(linje.getBounds());
    sattFarden(rutt.fran.jag ? "start" : null);
    vaken();
  }
  async function startaRutt(fran, till) {
    if (!vagnat) {
      vagnat = hamta("data/vagnat.json").then(Rutt.ladda);
      vagnat.catch(() => { vagnat = null; });
    }
    await vagnat;
    const ny = Rutt.rakna(fran, till);
    if (!ny) return false;
    for (const s of stallen) s.langs = Rutt.langs(ny, s);
    rutt = { ...ny, fran, till };
    minne.spara("rutt", { fran, till });
    if (fran.jag && !utgang.jag) { // härifrån, fast man tittade på en annan ort
      utgang = fran;
      harMarkor.setLatLng([fran.lat, fran.lon]).setIcon(L.divIcon({ className: "har", iconSize: [18, 18] })).addTo(karta);
      if (vakt === null) naraMig();
    }
    if (!fran.jag) { stoppaVakt(); utgang = fran; harMarkor.setLatLng([fran.lat, fran.lon]).setIcon(L.divIcon({ className: "har ort", iconSize: [18, 18] })).addTo(karta); }
    antal = SIDA;
    besked();
    ritaRutt();
    ritaLista();
    ritaMarkorer();
    listaUpp();
    return true;
  }
  function avslutaRutt() {
    if (!rutt) return;
    rutt = null;
    minne.spara("rutt", null);
    sattFarden(null);
    vaken();
    antal = SIDA;
    ritaRutt();
    ritaMarkorer();
  }
  $("langs").onclick = () => {
    if (rutt) { avslutaRutt(); listaUpp(); kartaTill(utgang); return ritaLista(); }
    if (!stallen.length) return;
    const sokt = minne.las("ort");
    soker = null;
    $("resa").showModal();
    if (!utgang.jag && sokt && sokt.lat === utgang.lat && sokt.lon === utgang.lon) {
      // Man har sökt på en ort: föreslå vägen dit härifrån, så räcker det att trycka på Visa ställen
      valj("till", utgang);
      franMinPlats();
      return $("resa-visa").focus();
    }
    valj("fran", utgang);
    $("till").focus();
  };
  $("resa").querySelector(".stang").onclick = () => $("resa").close();
  $("resa-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (soker) {
      $("resa-visa").disabled = true;
      await soker;
      $("resa-visa").disabled = false;
      if (!val.fran && !$("fran").value) return $("fran").focus(); // felet står redan i rutan
    }
    for (const falt of ["fran", "till"]) {
      if (val[falt]) continue;
      const text = $(falt).value, q = norm(text), [x, y] = hittaOrter(text, 2);
      if (!q) { resaFel(falt === "fran" ? "Skriv en ort att åka från." : "Skriv en ort att åka till."); return $(falt).focus(); }
      if (!x) {
        const b = osmForslag(falt);
        $(falt + "-forslag").replaceChildren(b);
        return b.click();
      }
      // Flera orter med samma namn, och ingen som är mycket större: låt den som reser välja
      if (y && [x, y].every((o) => norm(o.namn) === q) && x.folk < 10 * y.folk + 50) {
        $(falt + "-forslag").replaceChildren(...ortval(falt, hittaOrter(text, 5)), osmForslag(falt));
        return resaFel(`Det finns flera orter som heter ${x.namn}. Välj en av dem.`);
      }
      valj(falt, x);
    }
    if (avstand(val.fran, val.till) < 1) return resaFel("Start och mål är samma plats.");
    $("resa-visa").disabled = true;
    try {
      if (await startaRutt(val.fran, val.till)) $("resa").close();
      else resaFel(`Hittar ingen bilväg mellan ${val.fran.jag ? "din plats" : val.fran.namn} och ${val.till.namn}. Färjor ingår inte, så välj till exempel hamnen som mål.`);
    } catch (fel) {
      console.error(fel);
      resaFel("Kunde inte hämta vägarna. Kontrollera uppkopplingen och försök igen.");
    }
    $("resa-visa").disabled = false;
  });
  $("bredd").append(el("span", { textContent: "Från vägen" }), ...[2, 5, 10, 20].map((n) => {
    const b = el("button", { type: "button", textContent: n + "\u00a0km" });
    b.setAttribute("aria-pressed", n === bredd);
    b.onclick = () => {
      bredd = n;
      minne.spara("bredd", n);
      for (const k of $("bredd").querySelectorAll("button")) k.setAttribute("aria-pressed", k === b);
      antal = SIDA;
      ritaLista();
      ritaMarkorer();
    };
    return b;
  }));

  // ---------- Start ----------
  async function hamta(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  }
  async function start() {
    try {
      const [s, o] = await Promise.all([hamta("data/stallen.json"), hamta("data/orter.json")]);
      orter = o.map(([namn, lan, lat, lon, folk]) => ({ namn, lan, lat, lon, folk: folk || 200, under: "Ort i " + lan, sok: norm(namn), i: norm(lan) }));
      hamtaSmaorter().catch(console.error);
      stallen = s.map((x) => {
        const grupper = GRUPPER.filter((g) => g.taggar.some((t) => x.taggar.includes(t)));
        const grupp = GRUPPER.find((g) => g.taggar.includes(x.kategori));
        const y = { ...x, grupp, grupper: grupper.map((g) => g.id), typ: ENTAL[x.kategori] || grupp.ental, sok: norm([x.namn, ...(x.andra_namn || []), x.ort || ""].join(" ")),
          vafflor: x.taggar.includes("vaffelstuga") || /våff/i.test([x.namn, x.om, x.oppet?.om, ...(x.oppet?.tider || [])].join(" ")) };
        y.markor = L.marker([x.lat, x.lon], { icon: ikon(y), title: x.namn, alt: x.namn });
        y.markor.on("click", () => visa(y));
        return y;
      });
    } catch (e) {
      console.error(e);
      $("rubrik").textContent = "Kunde inte hämta ställena";
      return besked("Kontrollera uppkopplingen och ladda om sidan.");
    }
    $("antal").textContent = `Just nu finns ${stallen.length.toLocaleString("sv-SE")} ställen.`;
    kopplaMina();
    for (const m of mina) m.stalle?.markor.setIcon(ikon(m.stalle));
    flyttaTill(utgang);
    ritaMarkorer();
    ritaOrter();
    ritaBotten().catch(console.error);
    const resa = minne.las("rutt");
    if (resa) await startaRutt(resa.fran, resa.till).catch(console.error);
    if (minne.las("position") && (!resa || resa.fran.jag)) naraMig();
  }
  start();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
      // En app på hemskärmen kan ligga öppen i dagar: leta efter ny version när den visas igen
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => { /* saknas i förhandsvisning */ });
  }
}
