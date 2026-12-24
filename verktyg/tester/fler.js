const { chromium, devices } = require('playwright');
(async () => {
  const U = process.argv[2] || 'http://localhost:8123/', ok = (n, v, x) => console.log(v ? 'OK  ' : 'FEL ', n, v ? '' : x ?? '');
  const b = await chromium.launch();
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1 });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('FEL  sidfel', e.message));
  await p.goto(U);
  await p.waitForSelector('#lista li');
  await p.waitForTimeout(500);
  const n = () => p.$$eval('#lista li', (x) => x.length), n0 = await n();
  ok('ingen knapp', !/Visa fler/.test(await p.innerText('#listdel')));
  const r = await p.evaluate(async () => {
    const e = document.getElementById('listdel');
    let slut = 0;
    for (let i = 0; i < 260; i++) {
      e.scrollTop += 60;
      await new Promise(requestAnimationFrame);
      if (e.scrollHeight - e.scrollTop - e.clientHeight < 5) slut++;
    }
    return { slut, y: e.scrollTop };
  });
  ok('når aldrig slutet vid scroll', r.slut === 0, JSON.stringify(r));
  ok('fler har laddats', await n() > n0 + 80, await n());
  const rader = await p.$$eval('#lista li', (x) => x.map((e) => e.innerText));
  ok('inga dubbletter', new Set(rader).size > rader.length - 3, rader.length - new Set(rader).size);
  const km = await p.$$eval('#lista .avst', (x) => x.map((e) => { const t = e.textContent.replace(/\s/g, '').replace(',', '.'); return parseFloat(t) * (/km/.test(t) ? 1 : 0.001); }));
  ok('sorterad', km.every((v, i) => !i || v >= km[i - 1] - 0.51));
  await p.waitForTimeout(500);
  ok('markören följer', (await p.innerText('#lista .topp b')).length > 0 && await p.$$eval('.pekare', (x) => x.length) === 1);
  await p.fill('#sok', 'Kiruna');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  ok('ny sökning börjar om', await n() === 40 && await p.$eval('#listdel', (e) => e.scrollTop) === 0, await n());
  await p.click('#f-mina');
  await p.waitForTimeout(200);
  ok('tom lista', await n() === 1);
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
