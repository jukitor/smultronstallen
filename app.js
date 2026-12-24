"use strict";
{
  // Filtergrupper. En grupp visas om någon av ställets taggar finns i den.
  const GRUPPER = [
    { id: "hembygd", namn: "Hembygdsgårdar", ental: "Hembygdsgård", taggar: ["hembygdsgard"], pa: true },
    { id: "kyrkcafe", namn: "Kyrkcaféer", ental: "Kyrkcafé", taggar: ["kyrkcafe"], pa: true },
    { id: "cafe", namn: "Caféer", ental: "Café", taggar: ["sommarcafe", "gardscafe", "tradgardscafe", "slott_bruk_kvarn"], pa: true },
    { id: "vaffla", namn: "Våfflor", ental: "Våffelstuga", taggar: ["vaffelstuga"], pa: true },
    { id: "bageri", namn: "Bagarstugor", ental: "Bagarstuga", taggar: ["bageri"], pa: true },
    { id: "lanthandel", namn: "Lanthandlar", ental: "Lanthandel", taggar: ["lanthandel"], pa: true },
    { id: "gardsbutik", namn: "Gårdsbutiker", ental: "Gårdsbutik", taggar: ["gardsbutik"], pa: false },
    { id: "loppis", namn: "Loppisar", ental: "Loppis", taggar: ["loppis"], pa: false },
  ];
  const ENTAL = { sommarcafe: "Sommarcafé", gardscafe: "Gårdscafé", tradgardscafe: "Trädgårdscafé", slott_bruk_kvarn: "Café i historisk miljö" };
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

  let stallen = [], orter = [], antal = SIDA, vakt = null, vald = null, folj = false;
  let utgang = minne.las("ort") || STARTORT; // { namn, lat, lon, jag }
  const sparade = minne.las("filter");
  const aktiva = new Set(Array.isArray(sparade) ? sparade : GRUPPER.filter((g) => g.pa).map((g) => g.id));

  // ---------- Karta ----------
  const karta = L.map("karta", { minZoom: 4, maxZoom: 18, zoomControl: false, preferCanvas: true }).setView([utgang.lat, utgang.lon], 10);
  L.control.zoom({ position: "topright", zoomInTitle: "Zooma in", zoomOutTitle: "Zooma ut" }).addTo(karta);
  karta.attributionControl.setPrefix("");
  karta.createPane("botten").style.zIndex = 150;
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, className: "osm", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(karta);
  const ortlager = L.layerGroup().addTo(karta);
  let kartbilder = false;
  osm.on("tileload", () => { if (!kartbilder) { kartbilder = true; ritaOrter(); } });
  const klungor = L.markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: 44, chunkedLoading: true,
    iconCreateFunction: (c) => L.divIcon({ className: "", iconSize: [38, 38], html: `<div class="klunga" style="width:38px;height:38px">${c.getChildCount()}</div>` }),
  }).addTo(karta);
  const harMarkor = L.marker([0, 0], { interactive: false, keyboard: false, zIndexOffset: 1000 });
  const ikon = (s, ar) => L.divIcon({ className: "", iconSize: [32, 32], html: `<div class="marke${ar ? " vald" : ""}">${glyf(s.grupp.id)}</div>` });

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
  karta.on("dragstart", () => { folj = false; });

  // ---------- Lista ----------
  const synliga = () => stallen.filter((s) => s.grupper.some((g) => aktiva.has(g)));
  const beskriv = (s) => [s.typ, s.ort].filter(Boolean).join(", ");

  function ritaLista() {
    if (!stallen.length) return;
    for (const s of stallen) s.avst = avstand(utgang, s);
    const v = synliga().sort((a, b) => a.avst - b.avst);
    $("rubrik").textContent = !v.length ? "Inga kategorier valda" : utgang.jag ? "Nära dig" : `Nära ${utgang.namn}`;
    $("lista").replaceChildren(...v.slice(0, antal).map((s) => {
      const m = el("span", { className: "marke" });
      m.innerHTML = glyf(s.grupp.id);
      const b = el("button", { type: "button" }, m, el("span", {}, el("b", { textContent: s.namn }), el("small", { textContent: beskriv(s) + (s.oppet?.tider.length ? ", tider finns" : "") })), el("span", { className: "avst", textContent: km(s.avst) }));
      b.onclick = () => visa(s, true);
      return el("li", {}, b);
    }));
    $("fler").hidden = v.length <= antal;
  }
  function ritaMarkorer() {
    klungor.clearLayers();
    klungor.addLayers(synliga().map((s) => s.markor));
  }
  $("fler").onclick = () => { antal += SIDA; ritaLista(); };

  $("filter").append(...GRUPPER.map((g) => {
    const b = el("button", { type: "button", id: "f-" + g.id });
    b.innerHTML = glyf(g.id);
    b.append(g.namn);
    b.setAttribute("aria-pressed", aktiva.has(g.id));
    b.onclick = () => {
      if (!aktiva.delete(g.id)) aktiva.add(g.id);
      b.setAttribute("aria-pressed", aktiva.has(g.id));
      minne.spara("filter", [...aktiva]);
      antal = SIDA;
      ritaLista();
      ritaMarkorer();
    };
    return b;
  }));

  // ---------- Ett ställe ----------
  const webb = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
  function visa(s, flytta) {
    if (vald) vald.markor.setIcon(ikon(vald));
    vald = s;
    s.markor.setIcon(ikon(s, true));
    if (flytta) { folj = false; karta.setView([s.lat, s.lon], Math.max(karta.getZoom(), 13)); }
    const lank = (href, text, stor) => el("a", { href, textContent: text, target: "_blank", rel: "noopener", className: stor ? "stor" : "" });
    const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent), mal = `${s.lat},${s.lon}`;
    const knappar = el("div", { className: "knappar" },
      lank(apple ? `https://maps.apple.com/?daddr=${mal}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${mal}&travelmode=driving`, "Vägbeskrivning", true));
    if (apple) knappar.append(lank(`https://www.google.com/maps/dir/?api=1&destination=${mal}&travelmode=driving`, "Vägbeskrivning i Google Maps"));
    if (webb(s.webb)) knappar.append(lank(webb(s.webb), "Webbplats"));
    if (webb(s.social)) knappar.append(lank(webb(s.social), "Facebook eller annan sida"));
    const stang = el("button", { className: "stang", type: "button", textContent: "×", ariaLabel: "Stäng" });
    stang.onclick = () => $("stalle").close();
    const m = el("span", { className: "marke" });
    m.innerHTML = glyf(s.grupp.id);
    $("stalle").replaceChildren(stang, el("h2", { id: "s-namn", textContent: s.namn }),
      el("p", { className: "kat" }, m, el("span", { textContent: beskriv(s) })),
      el("p", { textContent: `${km(avstand(utgang, s))} från ${utgang.jag ? "dig" : utgang.namn}, fågelvägen.` + (!s.servering ? "" : s.oppet ? " Har servering." : " Har troligen servering.") }));
    if (s.andra_namn) $("stalle").append(el("p", { className: "liten", textContent: "Kallas även: " + s.andra_namn.join(", ") }));
    const o = s.oppet;
    if (o?.om) $("stalle").append(el("p", { textContent: o.om }));
    if (o?.tider.length) {
      $("stalle").append(el("div", { className: "tider" }, el("b", { textContent: o.sasong }), el("ul", {}, ...o.tider.map((t) => el("li", { textContent: t })))),
        el("p", { className: "liten", textContent: `Tiderna kan ändras från år till år. Läst på ställets sida ${o.last}. Kontrollera innan du kör.` }));
    } else $("stalle").append(el("p", { textContent: "Vi vet inte öppettiderna. Kontrollera innan du kör." }));
    if (webb(o?.kalla)) knappar.append(lank(webb(o.kalla), "Källa för uppgifterna"));
    $("stalle").append(knappar);
    if (!$("stalle").open) $("stalle").showModal();
  }
  $("om-knapp").onclick = () => $("om").showModal();
  $("om").querySelector(".stang").onclick = () => $("om").close();
  for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d && e.offsetY < 0) d.close(); });

  // ---------- Position ----------
  const besked = (t) => { $("besked").textContent = t || ""; $("besked").hidden = !t; };
  function flyttaTill(u, zoom) {
    utgang = u;
    antal = SIDA;
    besked();
    harMarkor.setLatLng([u.lat, u.lon]).setIcon(L.divIcon({ className: "har" + (u.jag ? "" : " ort"), iconSize: [18, 18] })).addTo(karta);
    if (zoom) karta.setView([u.lat, u.lon], zoom);
    ritaLista();
    $("listdel").scrollTop = 0;
  }
  function stoppaVakt() {
    if (vakt !== null) navigator.geolocation.clearWatch(vakt);
    vakt = null;
    folj = false;
    $("nara").removeAttribute("aria-busy");
  }
  function naraMig() {
    if (!navigator.geolocation) return besked("Telefonen lämnar inte ut någon position här. Sök på en ort i stället.");
    if (vakt !== null) {
      if (utgang.jag) { folj = true; karta.setView([utgang.lat, utgang.lon], 11); }
      return;
    }
    folj = true;
    $("nara").setAttribute("aria-busy", "true");
    vakt = navigator.geolocation.watchPosition((p) => {
      const ny = { namn: "dig", lat: p.coords.latitude, lon: p.coords.longitude, jag: true };
      $("nara").removeAttribute("aria-busy");
      minne.spara("position", true);
      if (!utgang.jag) return flyttaTill(ny, 11);
      harMarkor.setLatLng([ny.lat, ny.lon]);
      if (avstand(utgang, ny) < 0.2) return;
      utgang = ny;
      besked();
      if (folj) karta.panTo([ny.lat, ny.lon]);
      ritaLista();
    }, (fel) => {
      if (fel.code !== 1 && utgang.jag) return; // tillfälligt tapp under färd: behåll senaste läget
      stoppaVakt();
      if (fel.code === 1) minne.spara("position", false);
      besked(fel.code === 1 ? "Appen fick inte läsa din position. Tillåt plats i webbläsarens inställningar, eller sök på en ort." : "Hittar inte din position just nu. Försök igen eller sök på en ort.");
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }
  $("nara").onclick = naraMig;

  // ---------- Sök ----------
  function sok() {
    const q = norm($("sok").value), ruta = $("traffar");
    if (q.length < 2) { ruta.hidden = true; return; }
    const ord = q.split(" "), passar = (t) => ord.every((o) => t.includes(o));
    const rang = (t) => t === q ? 0 : t.startsWith(q) ? 1 : t.includes(" " + q) ? 2 : 3;
    const o = orter.filter((x) => rang(x.sok) < 3).sort((a, b) => rang(a.sok) - rang(b.sok) || b.folk - a.folk).slice(0, 4);
    const s = stallen.filter((x) => passar(x.sok)).sort((a, b) => rang(norm(a.namn)) - rang(norm(b.namn)) || a.avst - b.avst).slice(0, 20);
    const knapp = (rubrik, under, gor) => {
      const b = el("button", { type: "button" }, el("b", { textContent: rubrik }), el("span", { textContent: under }));
      b.onclick = () => { ruta.hidden = true; $("sok").value = ""; $("sok").blur(); gor(); };
      return b;
    };
    ruta.replaceChildren(
      ...o.map((x) => knapp("Nära " + x.namn, "Ort i " + x.lan, () => {
        stoppaVakt();
        const u = { namn: x.namn, lat: x.lat, lon: x.lon };
        minne.spara("ort", u);
        flyttaTill(u, 11);
      })),
      ...s.map((x) => knapp(x.namn, `${beskriv(x)}, ${km(x.avst)}`, () => visa(x, true))));
    if (!ruta.children.length) ruta.append(el("p", { textContent: "Inga träffar. Prova en ort eller en del av namnet." }));
    ruta.hidden = false;
  }
  $("sok").addEventListener("input", sok);
  $("sok").addEventListener("focus", sok);
  $("sok").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("traffar").querySelector("button")?.click();
    if (e.key === "Escape") $("traffar").hidden = true;
  });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("header")) $("traffar").hidden = true; });

  // ---------- Start ----------
  async function hamta(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  }
  async function start() {
    try {
      const [s, o] = await Promise.all([hamta("data/stallen.json"), hamta("data/orter.json")]);
      orter = o.map(([namn, lan, lat, lon, folk]) => ({ namn, lan, lat, lon, folk, sok: norm(namn) }));
      stallen = s.map((x) => {
        const grupper = GRUPPER.filter((g) => g.taggar.some((t) => x.taggar.includes(t)));
        const grupp = GRUPPER.find((g) => g.taggar.includes(x.kategori));
        const y = { ...x, grupp, grupper: grupper.map((g) => g.id), typ: ENTAL[x.kategori] || grupp.ental, sok: norm([x.namn, ...(x.andra_namn || []), x.ort || ""].join(" ")) };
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
    flyttaTill(utgang);
    ritaMarkorer();
    ritaOrter();
    ritaBotten().catch(console.error);
    if (minne.las("position")) naraMig();
  }
  start();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* saknas i förhandsvisning */ });
}
