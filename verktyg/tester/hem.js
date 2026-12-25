// Rutan om att lägga appen på hemskärmen
const { chromium, devices } = require('playwright');
(async () => {
  const S = (process.env.BILDER || require('os').tmpdir()) + '/', U = process.argv[2], ok = (n, v, x) => console.log(v ? 'OK  ' : 'FEL ', n, v ? '' : x ?? '');
  const b = await chromium.launch();
  const ny = async (enhet, fore) => {
    const c = await b.newContext({ ...devices[enhet], defaultBrowserType: undefined }), p = await c.newPage();
    p.on('pageerror', (e) => console.log('FEL ', e.message));
    await p.clock.install(); if (fore) await c.addInitScript(fore);
    await p.goto(U); await p.waitForSelector('#lista li');
    p.oppen = () => p.evaluate(() => document.getElementById('hem').open);
    return p;
  };
  const erbjud = (p) => p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.fragad = (window.fragad || 0) + 1; }; dispatchEvent(e); return e.defaultPrevented; });

  let p = await ny('Galaxy S9+');
  await p.clock.runFor(21000);
  // Chromium kan själv skicka händelsen, men inte utan installationsstöd: rutan ska då vara stängd
  ok('android utan stöd: ingen ruta', !(await p.oppen()));
  ok('tar över webbläsarens egen ruta', await erbjud(p));
  await p.click('#om-knapp'); await p.clock.runFor(21000);
  ok('stör inte när en annan ruta är öppen', !(await p.oppen()));
  await p.click('#om .stang'); await p.clock.runFor(21000);
  ok('kommer av sig själv', await p.oppen());
  ok('installera-knapp utan anvisning', await p.isVisible('#hem-ja') && !(await p.isVisible('#hem-hur')));
  await p.screenshot({ path: S + 'hem-android.png' });
  await p.click('#hem-ja');
  ok('knappen startar installationen', await p.evaluate(() => window.fragad === 1) && !(await p.oppen()));

  p = await ny('Galaxy S9+'); await erbjud(p); await p.clock.runFor(21000); await p.click('#hem-nej');
  await p.reload(); await p.waitForSelector('#lista li'); await erbjud(p); await p.clock.runFor(61000);
  ok('nej gäller efter omladdning', !(await p.oppen()));
  await p.click('#om-knapp'); await p.click('#hem-knapp');
  ok('går alltid att nå från Om', await p.oppen() && await p.isVisible('#hem-ja'));
  await p.evaluate(() => dispatchEvent(new Event('appinstalled')));
  ok('försvinner när appen är installerad', !(await p.oppen()) && await p.evaluate(() => document.getElementById('hem-knapp').hidden));

  p = await ny('iPhone 13'); await p.clock.runFor(21000);
  ok('iphone: anvisning i stället för knapp', await p.oppen() && /Dela/.test(await p.innerText('#hem-hur')) && !(await p.isVisible('#hem-ja')));
  ok('ingen sidscroll', await p.evaluate(() => document.getElementById('hem').scrollWidth <= document.getElementById('hem').clientWidth));
  await p.screenshot({ path: S + 'hem-iphone.png' });
  p = await ny('iPhone 13', () => { Object.defineProperty(navigator, 'standalone', { value: true }); }); await p.clock.runFor(61000);
  ok('aldrig i den installerade appen', !(await p.oppen()));
  await b.close();
})().catch((e) => { console.log('FEL ', e.message.slice(0, 300)); process.exit(1); });
