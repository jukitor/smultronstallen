// Sparar appen och databasen i telefonen, så att de fungerar utan täckning.
// Kartbilder från OpenStreetMap sparas inte.
const CACHE = "smultron-v5";
const FILER = ["./", "app.css", "app.js", "rutt.js", "manifest.webmanifest", "data/stallen.json", "data/orter.json", "data/karta.json", "data/vagnat.json",
  "vendor/leaflet.js", "vendor/leaflet.css", "vendor/leaflet.markercluster.js", "vendor/MarkerCluster.css",
  "vendor/overpass-latin-400-normal.woff2", "vendor/overpass-latin-700-normal.woff2", "ikoner/ikon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILER)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith("smultron-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
// Nätet först, annars den sparade kopian. Långsamt nät får 4 sekunder på sig.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const nat = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    nat.catch(() => {});
    e.waitUntil(nat.catch(() => {}));
    const sparad = await c.match(e.request, { ignoreSearch: true });
    if (!sparad) return nat;
    return Promise.race([nat, new Promise((_, nej) => setTimeout(nej, 4000))]).then((r) => r.ok ? r : sparad, () => sparad);
  })());
});
