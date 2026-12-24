// Sparar appen och databasen i telefonen, så att de fungerar utan täckning.
// Kartbilder från OpenStreetMap sparas inte.
// HÖJ NUMRET VID VARJE ÄNDRING med verktyg/ny_version.py: då byter alla telefoner till den nya versionen.
const CACHE = "smultron-v31";
const FILER = ["./", "app.css", "app.js", "rutt.js", "manifest.webmanifest", "data/stallen.json", "data/orter.json", "data/smaorter.json", "data/karta.json", "data/vagnat.json",
  "vendor/leaflet.js", "vendor/leaflet.css", "vendor/leaflet.markercluster.js", "vendor/MarkerCluster.css",
  "vendor/overpass-latin-400-normal.woff2", "vendor/overpass-latin-700-normal.woff2", "ikoner/ikon-192.png?v=2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILER.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const gamla = (await caches.keys()).filter((n) => n.startsWith("smultron-") && n !== CACHE);
  await Promise.all(gamla.map((n) => caches.delete(n)));
  await self.clients.claim();
  // Ladda om öppna sidor, så att de inte blir kvar på den gamla versionen
  if (gamla.length) for (const s of await self.clients.matchAll({ type: "window" })) s.navigate(s.url).catch(() => {});
})()));
// Nätet först, annars den sparade kopian. Långsamt nät får 4 sekunder på sig.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // no-cache: fråga alltid servern om filen är ändrad. GitHub Pages låter annars webbläsaren
    // använda en gammal kopia i tio minuter.
    const nat = fetch(e.request.url, { cache: "no-cache" }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    nat.catch(() => {});
    e.waitUntil(nat.catch(() => {}));
    const sparad = await c.match(e.request, { ignoreSearch: true });
    if (!sparad) return nat;
    return Promise.race([nat, new Promise((_, nej) => setTimeout(nej, 4000))]).then((r) => r.ok ? r : sparad, () => sparad);
  })());
});
