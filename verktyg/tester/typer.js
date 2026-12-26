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
  ok('kommunhus, gårdsbutiker, loppisar och fikakorgens platser är av från början', forst === `${n - 6} av ${n} typer` && await p.getAttribute('#f-kommunhus', 'aria-pressed') === 'false', forst);
  await p.click('#typ-inga'); ok('inga', await p.textContent('#typ-knapp') === 'Inga typer' && !(await p.$$('#lista li')).length && await p.isDisabled('#typ-inga'));
  await p.click('#f-kyrkcafe'); await p.waitForTimeout(100);
  const s = await p.$$eval('#lista small', (x) => x.map((y) => y.textContent));
  ok('bara kyrkcaféer, listan ändras medan rutan är öppen', s.length > 5 && await p.textContent('#typ-knapp') === 'Kyrkcaféer', s.slice(0, 3).join() + await p.textContent('#typ-knapp'));
  await stang(); await p.reload(); await p.waitForSelector('#lista li'); ok('valet minns', await knapp() === 'Kyrkcaféer', await knapp());
  await p.click('#typ-knapp'); await p.click('#typ-alla'); ok('alla', await p.textContent('#typ-knapp') === 'Alla typer' && await p.isDisabled('#typ-alla'));
  await p.click('#typ-fika'); const fv = await p.$$eval('#typ-lista [aria-pressed=true]', (x) => x.map((y) => y.id.slice(2)).join()); await p.screenshot({ path: S + 'fika.png' });
  ok('fika', fv === 'hembygd,kyrkcafe,cafe,fabod,bageri' && await p.textContent('#typ-knapp') === 'Fika' && await p.isDisabled('#typ-fika') && await p.isEnabled('#typ-alla') && await p.isEnabled('#typ-inga'), fv);
  await p.click('#typ-korg'); const kv = await p.$$eval('#typ-lista [aria-pressed=true]', (x) => x.map((y) => y.id.slice(2)).join()), kl = await p.$$eval('#lista small', (x) => x.map((y) => y.textContent));
  ok('fikakorg', kv === 'hembygd,rast,utsikt,bad' && await p.textContent('#typ-knapp') === 'Fikakorg' && await p.isDisabled('#typ-korg') && await p.isEnabled('#typ-fika') && kl.length > 3 && kl.every((x) => /Hembygdsgård|Rastplats|Utsiktsplats|Badplats/.test(x)), kv + kl.slice(0, 3)); await p.screenshot({ path: S + 'korg.png' });
  await p.click('#typ-alla');
  await p.click('#f-loppis'); ok('en bort', await p.textContent('#typ-knapp') === `${n - 1} av ${n} typer`, forst);
  await stang(); await p.click('#f-mina'); await p.click('#typ-knapp'); ok('lämnar Mina ställen', await p.getAttribute('#f-mina', 'aria-pressed') === 'false'); await stang();
  // Våfflor: egen kategori till och med version 45, nu under Caféer och sökbart
  await p.evaluate(() => localStorage.setItem('smultron.filter', '["vaffla"]')); await p.reload(); await p.waitForSelector('#lista li');
  ok('den som bara hade Våfflor får Caféer', await knapp() === 'Caféer', await knapp());
  const v = await p.evaluate(async () => { const r = await (await fetch('data/stallen.json')).json(); return Object.fromEntries(r.filter((x) => /våff/i.test(JSON.stringify(x)) || x.taggar.includes('vaffelstuga')).map((x) => [x.namn, true])); });
  const sok = async (t) => { await p.fill('#sok', t); await p.waitForTimeout(150); return p.$$eval('#traffar button:not(.osm)', (x) => x.map((y) => [y.children[0].textContent, y.children[1].textContent])); };
  const km = (t) => { const [, a, e] = t.match(/(\d+(?:,\d+)?)\s(k?m)$/); return parseFloat(a.replace(/\s/g, '').replace(',', '.')) * (e === 'm' ? .001 : 1); };
  const w = await sok('våfflor'), d = w.map((x) => km(x[1])); await p.screenshot({ path: S + 'vafflor.png' });
  ok('sök på våfflor: närmast först, även andra typer', w.length === 40 && w.every((x) => v[x[0]]) && d.every((x, i) => !i || x >= d[i - 1]) && w.some((x) => !/Våffelstuga/.test(x[1])), JSON.stringify([w.length, w.filter((x) => !v[x[0]]), d]));
  const sa = await sok('våfflor sälen'); ok('våfflor sälen', sa.length > 2 && sa.every((x) => /Sälen/.test(x.join())), JSON.stringify(sa));
  ok('namn hittas som förut', (await sok('våffelkungen'))[0][0] === 'Våffelkungen'); await p.keyboard.press('Escape'); await p.fill('#sok', '');
  await p.click('#typ-knapp'); await p.click('#typ-alla'); await stang();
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
  // Vallby är tolv orter och ett friluftsmuseum. Museet ska synas i sökningen, och på kartan även när museer är avstängda
  await p.click('#typ-knapp'); await p.click('#typ-inga'); await p.click('#f-loppis'); await stang();
  const vb = (await sok('Vallby')).map((x) => x[0]); ok('ställe skyms inte av orter med samma namn', vb[0] === 'Nära Vallby' && vb.indexOf('Vallby friluftsmuseum') === 2 && vb.length > 12, vb.join());
  await p.screenshot({ path: S + 'vallby1.png' }); await p.click('#traffar button:has-text("friluftsmuseum")'); await p.waitForSelector('#stalle[open]'); await p.click('#stalle .stang'); await p.waitForTimeout(1200);
  ok('framsökt ställe syns fast typen är av', await p.locator('.leaflet-marker-icon[title="Vallby friluftsmuseum"]').isVisible()); await p.screenshot({ path: S + 'vallby2.png' });
  await p.click('#typ-knapp'); await p.keyboard.press('Escape'); ok('stängs med bakåt', !(await p.isVisible('#typer')));
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
