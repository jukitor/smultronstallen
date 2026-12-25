// Svepa mellan detaljkorten, och Längs vägen till orten man har sökt på
const { chromium, devices } = require('playwright');
(async () => {
  const S = (process.env.BILDER || require('os').tmpdir()) + '/', U = process.argv[2], ok = (n, v, x) => console.log(v ? 'OK  ' : 'FEL ', n, v ? '' : x ?? '');
  const b = await chromium.launch(), ny = async (extra) => {
    const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1, ...extra }), p = await c.newPage();
    p.on('pageerror', (e) => console.log('FEL ', e.message));
    await p.goto(U); await p.waitForSelector('#lista li'); await p.waitForTimeout(700);
    return p;
  };
  const har = { geolocation: { latitude: 57.403, longitude: 14.665 }, permissions: ['geolocation'] };
  const p = await ny(har), cdp = await p.context().newCDPSession(p);
  const svep = async (x0, x1, y0 = 560, y1 = y0) => {
    const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await t('touchStart', x0, y0);
    for (let i = 1; i <= 6; i++) await t('touchMove', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6);
    await t('touchEnd'); await p.waitForTimeout(500);
  };
  const namn = () => p.innerText('#s-namn'), rader = () => p.$$eval('#lista li b', (x) => x.map((y) => y.textContent)), topp = () => p.innerText('#lista .topp b');
  await p.fill('#sok', 'Vara'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  const l = await rader();
  await p.click('#lista li:nth-child(1) button'); await p.waitForTimeout(500);
  ok('första har ingen föregående', await p.isDisabled('.forra') && await p.isEnabled('.nasta'));
  await svep(100, 300); ok('svep åt höger på första gör inget', await namn() === l[0], await namn());
  await svep(300, 100); ok('svep åt vänster ger nästa', await namn() === l[1], await namn());
  await p.screenshot({ path: S + 'svep.png' });
  await svep(300, 100); await svep(100, 300); ok('svep åt höger ger föregående', await namn() === l[1], await namn());
  await svep(200, 215, 560, 400); ok('svep uppåt byter inte', await namn() === l[1] && await p.isVisible('#stalle'));
  await p.click('.nasta'); await p.waitForTimeout(400); ok('pilen byter', await namn() === l[2]);
  const lage = await p.evaluate(() => { const m = document.querySelector('.marke.vald, .marke.pekare').getBoundingClientRect(), k = document.getElementById('karta').getBoundingClientRect(), d = document.getElementById('stalle').getBoundingClientRect(); return { x: Math.abs(m.x + m.width / 2 - k.x - k.width / 2), over: m.top >= k.top && m.bottom <= d.top + 2 }; });
  const glapp = [];
  for (const [t, w, h] of [['1', 390, 664], ['2', 390, 844], ['3', 390, 844], ['2', 384, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((x) => { document.documentElement.dataset.tathet = x; }, t); await p.waitForTimeout(120);
    glapp.push(await p.evaluate(() => { const k = document.querySelector('#stalle .kort'), gem = [...k.childNodes]; k.replaceChildren('Kort'); const g = document.getElementById('stalle').getBoundingClientRect().top - document.getElementById('karta').getBoundingClientRect().bottom; k.replaceChildren(...gem); return g; }));
  }
  ok('kort med lite text når kartans underkant', glapp.every((g) => Math.abs(g) < 1), glapp.join());
  await p.evaluate(() => { document.documentElement.dataset.tathet = '2'; }); await p.setViewportSize({ width: 390, height: 664 });
  ok('kartan visar stället ovanför rutan', lage.x < 4 && lage.over, JSON.stringify(lage));
  await p.evaluate(async () => { for (let i = 0; i < 65; i++) { document.querySelector('.nasta').click(); await new Promise((r) => setTimeout(r, 20)); } });
  await p.waitForTimeout(500);
  const n = await namn(); await p.click('#stalle .stang'); await p.waitForTimeout(400);
  ok('listan fylls på och följer med', await topp() === n && (await rader()).indexOf(n) === 67, n + ' / ' + await topp());

  // Nära mig tar tillbaka både kartan och listan, även när man har tittat långt bort
  await p.click('#nara'); await p.waitForFunction(() => rubrik.textContent === 'Nära dig'); await p.waitForTimeout(700);
  const hemma = await topp();
  for (let i = 0; i < 6; i++) { await p.click('.leaflet-control-zoom-out'); await p.waitForTimeout(280); }
  await p.locator('.leaflet-marker-icon', { has: p.locator('.marke:not(.pekare)') }).last().dispatchEvent('click').catch(() => {});
  if (!await p.isVisible('#stalle')) { await p.fill('#sok', 'Jokkmokks'); await p.waitForTimeout(200); await p.click('#traffar button:not(.osm):not(:has-text("Nära "))'); }
  await p.waitForTimeout(400);
  if (await p.isVisible('.blad')) await svep(100, 300);
  await p.click('#stalle .stang'); await p.evaluate(async () => { const e = document.getElementById('listdel'); for (let i = 0; i < 8; i++) { e.scrollTop += 2500; await new Promise((k) => setTimeout(k, 60)); } }); await p.waitForTimeout(500);
  const borta = await topp(), rader1 = (await rader()).length;
  await p.click('#nara'); await p.waitForTimeout(1200);
  ok('Nära mig börjar om listan', borta !== hemma && rader1 > 40 && await topp() === hemma && (await rader()).length === 40 && await p.$eval('#listdel', (e) => e.scrollTop) === 0, [borta, rader1, await topp()].join());

  // Längs vägen
  await p.fill('#sok', 'Växjö'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); await p.click('#langs'); await p.waitForFunction(() => document.getElementById('fran').value === 'Min plats');
  ok('härifrån till den sökta orten', await p.inputValue('#till') === 'Växjö'); await p.screenshot({ path: S + 'langs.png' });
  await p.click('#resa-visa'); await p.waitForSelector('#bredd:not([hidden])'); await p.waitForTimeout(1200);
  ok('vägen visas med ett tryck', /^Härifrån till Växjö/.test(await p.innerText('#rubrik')), await p.innerText('#rubrik')); await p.screenshot({ path: S + 'langs2.png' });
  const a = await p.innerText('#lista li b'); await p.click('#lista li button'); await p.waitForTimeout(300); await svep(300, 100); ok('svep längs vägen', await namn() !== a); await p.click('#stalle .stang');
  await p.click('#langs'); await p.waitForTimeout(300); ok('nära dig efteråt', await p.innerText('#rubrik') === 'Nära dig');

  const q = await ny({ permissions: [] }); // ingen position
  await q.fill('#sok', 'Växjö'); await q.keyboard.press('Enter'); await q.waitForTimeout(500); await q.click('#langs'); await q.waitForSelector('#resa-fel:not([hidden])');
  ok('utan position kan man skriva själv', await q.inputValue('#till') === 'Växjö' && await q.inputValue('#fran') === '' && /Skriv en ort/.test(await q.innerText('#resa-fel')));
  await q.fill('#fran', 'Kalmar'); await q.click('#resa-visa'); await q.waitForSelector('#bredd:not([hidden])'); ok('och få vägen', /Kalmar till Växjö/.test(await q.innerText('#rubrik')));
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
