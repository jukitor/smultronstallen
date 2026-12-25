// Senaste sökningar när man trycker i det tomma sökfältet
const { chromium, devices } = require('playwright');
(async () => {
  const S = (process.env.BILDER || require('os').tmpdir()) + '/', U = process.argv[2], ok = (n, v, x) => console.log(v ? 'OK  ' : 'FEL ', n, v ? '' : x ?? '');
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage();
  p.on('pageerror', (e) => console.log('FEL ', e.message));
  const L = p.waitForResponse(/smaorter/); await p.goto(U); await p.waitForSelector('#lista li'); await L; await p.waitForTimeout(400);
  const oppen = () => p.isVisible('#traffar');
  const rader = () => p.$$eval('#traffar button:not(#rensa) b', (x) => x.map((y) => y.innerText));
  const valj = async (q) => { await p.fill('#sok', q); await p.keyboard.press('Enter'); await p.waitForTimeout(150); if (await p.isVisible('#stalle')) await p.click('#stalle .stang'); };
  await p.click('#sok'); ok('tomt första gången', !(await oppen()));
  for (const o of ['Uppsala', 'Leksand', 'Tant Grön']) await valj(o);
  await p.click('#sok'); let r = await rader();
  ok('senast först, orter och ställen', r.join() === 'Tant Grön,Nära Leksand,Nära Uppsala', r.join());
  await p.screenshot({ path: S + 'senaste.png' });
  ok('ingen sidscroll', await p.evaluate(() => { const t = document.getElementById('traffar'); return t.scrollWidth <= t.clientWidth; }));
  await p.fill('#sok', 'Visby'); r = await rader(); ok('byts mot träffar när man skriver', /Visby/.test(r[0]) && !r.includes('Tant Grön'), r.join());
  await p.fill('#sok', ''); ok('kommer tillbaka när fältet töms', (await rader()).length === 3);
  await p.keyboard.press('Enter'); ok('enter i tomt fält väljer inget', await oppen());
  await p.click('#traffar button:has-text("Nära Uppsala")'); await p.waitForTimeout(200);
  await p.click('#sok'); r = await rader();
  ok('valet fungerar och hamnar först, utan dubblett', /Uppsala/.test(await p.innerText('#rubrik')) && r.join() === 'Nära Uppsala,Tant Grön,Nära Leksand', r.join());
  await p.reload(); await p.waitForSelector('#lista li'); await p.waitForTimeout(400);
  for (const o of ['Visby', 'Falun', 'Kalmar', 'Lund']) await valj(o);
  await p.click('#sok'); r = await rader(); ok('minns efter omladdning, högst sex', r.length === 6 && r[0] === 'Nära Lund' && r.includes('Nära Uppsala'), r.join());
  await p.keyboard.press('Escape'); await p.click('#sok'); ok('öppnas igen med markören kvar i fältet', await oppen());
  await p.click('#rensa'); const borta = !(await oppen()); await p.click('#sok'); ok('rensa', borta && !(await oppen()));
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
