// Laddas före varje test utom hem.js: låtsas att rutan om hemskärmen redan har fått ett nej
const { chromium } = require('playwright'), starta = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await starta(...a), ny = b.newContext.bind(b);
  b.newContext = async (...x) => { const c = await ny(...x); await c.addInitScript(() => { try { localStorage.getItem('smultron.hem') ?? localStorage.setItem('smultron.hem', '{"ganger":2}') } catch { /* privat läge */ } }); return c; };
  return b;
};
