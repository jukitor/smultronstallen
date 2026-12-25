// Rutan där man väljer vilka typer av ställen som visas
const { chromium, devices } = require('playwright');
(async () => {
  const S = (process.env.BILDER || require('os').tmpdir()) + '/', U = process.argv[2], ok = (n, v, x) => console.log(v ? 'OK  ' : 'FEL ', n, v ? '' : x ?? '');
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage();
  p.on('pageerror', (e) => console.log('FEL ', e.message));
  await p.goto(U); await p.waitForSelector('#lista li'); await p.waitForTimeout(800);
  const knapp = () => p.innerText('#typ-knapp'), stang = () => p.click('#typer .stang');
  const ryms = () => p.evaluate(() => {
    const d = document.getElementById('typer'), k = [...document.querySelectorAll('#typ-lista button')];
    return d.scrollHeight <= d.clientHeight + 1 && k.every((x) => x.firstElementChild.nextElementSibling.scrollWidth <= x.firstElementChild.nextElementSibling.clientWidth && (innerWidth < 360 || x.offsetHeight < 50) && x.getBoundingClientRect().bottom <= innerHeight) && [...document.querySelectorAll('#filter button')].every((x) => x.offsetHeight < 50 && x.scrollWidth <= x.clientWidth) && document.documentElement.scrollWidth <= innerWidth;
  });
  const n = await p.$$eval('#typ-lista button', (x) => x.length), forst = await knapp();
  ok('raden ryms utan scroll', await p.evaluate(() => { const f = document.getElementById('filter'); return f.scrollWidth <= f.clientWidth; }));
  await p.screenshot({ path: S + 'typ1.png' });
  await p.click('#typ-knapp');
  ok('alla typer syns utan scroll', n >= 10 && await ryms());
  ok('siffror och ort', (await p.$$eval('#typ-lista small', (x) => x.map((y) => +y.textContent))).some((x) => x > 0) && /Leksand/.test(await p.innerText('#typ-nara')));
  await p.waitForTimeout(300); await p.screenshot({ path: S + 'typ2.png' });
  ok('kommunhus, gårdsbutiker och loppisar är av från början', forst === `${n - 3} av ${n} typer` && await p.getAttribute('#f-kommunhus', 'aria-pressed') === 'false', forst);
  await p.click('#typ-inga'); ok('inga', await p.textContent('#typ-knapp') === 'Inga typer' && !(await p.$$('#lista li')).length && await p.isDisabled('#typ-inga'));
  await p.click('#f-kyrkcafe'); await p.waitForTimeout(100);
  const s = await p.$$eval('#lista small', (x) => x.map((y) => y.textContent));
  ok('bara kyrkcaféer, listan ändras medan rutan är öppen', s.length > 5 && await p.textContent('#typ-knapp') === 'Kyrkcaféer', s.slice(0, 3).join() + await p.textContent('#typ-knapp'));
  await stang(); await p.reload(); await p.waitForSelector('#lista li'); ok('valet minns', await knapp() === 'Kyrkcaféer', await knapp());
  await p.click('#typ-knapp'); await p.click('#typ-alla'); ok('alla', await p.textContent('#typ-knapp') === 'Alla typer' && await p.isDisabled('#typ-alla'));
  await p.click('#f-loppis'); ok('en bort', await p.textContent('#typ-knapp') === `${n - 1} av ${n} typer`, forst);
  await stang(); await p.click('#f-mina'); await p.click('#typ-knapp'); ok('lämnar Mina ställen', await p.getAttribute('#f-mina', 'aria-pressed') === 'false'); await stang();
  let bra = true;
  for (const t of ['', '2', '3']) {
    for (const w of [390, 360, 320]) {
      await p.setViewportSize({ width: w, height: w === 320 ? 568 : 664 });
      await p.evaluate((x) => { if (x) document.documentElement.dataset.tathet = x; else delete document.documentElement.dataset.tathet; }, t);
      await p.click('#typ-knapp'); await p.waitForTimeout(80);
      if (!(await ryms())) { bra = false; console.log('    ryms inte:', t || 'standard', w); }
      await p.screenshot({ path: S + `typ-${t || 1}-${w}.png` }); await stang();
    }
  }
  ok('ryms på små skärmar i alla storlekar', bra);
  const kh = await p.evaluate(async () => (await (await fetch('data/stallen.json')).json()).filter((x) => x.kategori === 'kommunhus'));
  ok('ett kommunhus per kommun, alla med webbadress', kh.length === 290 && new Set(kh.map((x) => x.webb)).size === 290, kh.length);
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('#typ-knapp'); await p.click('#typ-inga'); await p.click('#f-kommunhus'); await stang();
  const kn = await p.$$eval('#lista small', (x) => x.map((y) => y.textContent));
  ok('bara kommunhus', kn.length > 3 && kn.every((x) => /Kommunhus/.test(x)), kn.slice(0, 3).join()); await p.screenshot({ path: S + 'kommunhus.png' });
  await p.reload(); await p.waitForSelector('#lista li'); ok('eget val av kommunhus minns', await knapp() === 'Kommunhus', await knapp());
  await p.evaluate(() => localStorage.removeItem('smultron.kommunhusAv')); await p.click('#typ-knapp'); await p.click('#typ-alla'); await stang();
  await p.reload(); await p.waitForSelector('#lista li'); await p.reload(); await p.waitForSelector('#lista li'); ok('slås av en gång efter version 35', await knapp() === `${n - 1} av ${n} typer`, await knapp());
  await p.click('#typ-knapp'); await p.keyboard.press('Escape'); ok('stängs med bakåt', !(await p.isVisible('#typer')));
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
