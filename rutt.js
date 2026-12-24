"use strict";
// Räknar ut en ungefärlig bilväg i telefonen med vägnätet i data/vagnat.json.
// Vägen används för att hitta ställen, inte för att navigera.
const Rutt = (() => {
  const FART = [108, 88, 75, 65]; // km/h: motorväg, riksväg, primär, sekundär
  const NARMASTE = 30; // km till närmaste större väg
  let lat, lon, del, grannar, kanter;

  const km = (la1, lo1, la2, lo2) => Math.hypot((la2 - la1) * 111.2, (lo2 - lo1) * 111.2 * Math.cos((la1 + la2) * Math.PI / 360));

  function ladda(natet) {
    const antal = natet.n.length / 2;
    kanter = natet.e;
    lat = new Float64Array(antal);
    lon = new Float64Array(antal);
    grannar = Array.from({ length: antal }, () => []);
    for (let i = 0; i < antal; i++) { lat[i] = natet.n[2 * i] / 1000; lon[i] = natet.n[2 * i + 1] / 1000; }
    kanter.forEach((e, i) => { grannar[e[0]].push(i); grannar[e[1]].push(i); });
    // Numrera de sammanhängande näten: Gotland har till exempel ingen väg till fastlandet
    del = new Int32Array(antal).fill(-1);
    for (let s = 0, nr = 0; s < antal; s++) {
      if (del[s] >= 0) continue;
      const ko = [s];
      del[s] = nr;
      while (ko.length) {
        const v = ko.pop();
        for (const i of grannar[v]) {
          const u = kanter[i][0] === v ? kanter[i][1] : kanter[i][0];
          if (del[u] < 0) { del[u] = nr; ko.push(u); }
        }
      }
      nr++;
    }
  }

  // Närmaste knutpunkt i varje sammanhängande nät
  function narmaste(p, granse = NARMASTE) {
    const basta = new Map();
    for (let i = 0; i < lat.length; i++) {
      const d = km(p.lat, p.lon, lat[i], lon[i]);
      if (d < granse && d < (basta.get(del[i])?.d ?? Infinity)) basta.set(del[i], { i, d });
    }
    // I fjällen kan det vara långt till en större väg: ta då den närmaste
    if (basta.size || granse > NARMASTE) return basta;
    return new Map([...narmaste(p, 100)].sort((x, y) => x[1].d - y[1].d).slice(0, 1));
  }

  function sok(start, mal) {
    const kost = new Float64Array(lat.length).fill(Infinity), via = new Int32Array(lat.length).fill(-1);
    const hog = [[0, start]]; // binär hög
    kost[start] = 0;
    while (hog.length) {
      const [k, v] = hog[0], sist = hog.pop();
      if (hog.length) {
        let i = 0;
        for (;;) {
          let b = 2 * i + 1;
          if (b >= hog.length) break;
          if (b + 1 < hog.length && hog[b + 1][0] < hog[b][0]) b++;
          if (hog[b][0] >= sist[0]) break;
          hog[i] = hog[b];
          i = b;
        }
        hog[i] = sist;
      }
      if (v === mal) break;
      if (k > kost[v]) continue;
      for (const e of grannar[v]) {
        const [a, b, klass, langd] = kanter[e], u = a === v ? b : a, ny = k + langd / 10 / FART[klass];
        if (ny >= kost[u]) continue;
        kost[u] = ny;
        via[u] = e;
        let i = hog.push([ny, u]) - 1;
        for (let f; i && hog[f = (i - 1) >> 1][0] > ny; i = f) hog[i] = hog[f];
        hog[i] = [ny, u];
      }
    }
    return Number.isFinite(kost[mal]) ? via : null;
  }

  // Ger { punkter: [[lat, lon, km från start], ...], km } eller null om det inte finns någon väg
  function rakna(fran, till) {
    const a = narmaste(fran), b = narmaste(till);
    let val = null;
    for (const [nr, x] of a) {
      const y = b.get(nr);
      if (y && (!val || x.d + y.d < val.d)) val = { d: x.d + y.d, x, y };
    }
    if (!val) return null;
    const via = sok(val.x.i, val.y.i);
    if (!via) return null;
    const bitar = [];
    for (let v = val.y.i; v !== val.x.i;) {
      const e = kanter[via[v]], framat = e[1] === v, mitt = [];
      for (let i = 4; i < e.length; i += 2) mitt.push([e[i] / 1000, e[i + 1] / 1000]);
      const u = framat ? e[0] : e[1];
      bitar.push({ langd: e[3] / 10, l: [[lat[u], lon[u]], ...(framat ? mitt : mitt.reverse()), [lat[v], lon[v]]] });
      v = u;
    }
    let sum = val.x.d;
    const punkter = [[fran.lat, fran.lon, 0], [lat[val.x.i], lon[val.x.i], sum]];
    for (const { langd, l } of bitar.reverse()) {
      // Mellanpunkterna är glesa, så den riktiga längden fördelas över dem
      const steg = l.slice(1).map((p, i) => km(...l[i], ...p)), rak = steg.reduce((x, y) => x + y, 0) || 1;
      steg.forEach((d, i) => { sum += d / rak * langd; punkter.push([...l[i + 1], sum]); });
    }
    sum += val.y.d;
    punkter.push([till.lat, till.lon, sum]);
    return { punkter, km: sum };
  }

  // Hur långt från vägen ligger punkten, och efter hur många km?
  function langs(rutt, p) {
    const kx = 111.2 * Math.cos(p.lat * Math.PI / 180);
    let basta = { fran: Infinity, efter: 0 };
    for (let i = 1; i < rutt.punkter.length; i++) {
      const [la1, lo1, k1] = rutt.punkter[i - 1], [la2, lo2, k2] = rutt.punkter[i];
      const x1 = (lo1 - p.lon) * kx, y1 = (la1 - p.lat) * 111.2, dx = (lo2 - lo1) * kx, dy = (la2 - la1) * 111.2;
      const t = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x1 + t * dx, y1 + t * dy);
      if (d < basta.fran) basta = { fran: d, efter: k1 + t * (k2 - k1) };
    }
    return basta;
  }
  return { ladda, rakna, langs };
})();
if (typeof module !== "undefined") module.exports = Rutt;
