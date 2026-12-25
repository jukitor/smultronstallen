const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1});const p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.addInitScript(()=>{if(!localStorage.getItem('t')){localStorage.setItem('t','1');localStorage.setItem('smultron.filter','["hembygd","kyrkcafe"]')}});
await p.goto(U);await p.waitForSelector('#lista li');const on=id=>p.getAttribute('#f-'+id,'aria-pressed');
ok('nya kategorier syns trots sparat val',await on('fabod')=='true'&&await on('gamla')=='true'&&await on('cafe')=='false');
await p.click('#typ-knapp');await p.click('#f-gamla');await p.reload();await p.waitForSelector('#lista li');ok('avstängd ny kategori förblir av',await on('gamla')=='false'&&await on('fabod')=='true');await p.click('#typ-knapp');await p.click('#f-gamla');await p.click('#typer .stang');await p.waitForTimeout(1500);await p.screenshot({path:S+'d1.png'});
const oppna=async q=>{await p.fill('#sok',q);await p.waitForTimeout(100);await p.click('#traffar button:not(.osm):not(:has-text("Nära "))');await p.waitForSelector('#stalle[open]');const t=await p.innerText('#stalle');return t};
let t=await oppna('minnesmaskinen');await p.waitForTimeout(100);await p.screenshot({path:S+'d2.png'});ok('nostalgimuseum med beskrivning och länkar',/nostalgiprylar/.test(t)&&/Webbplats/.test(t)&&/Visit Dalarna/.test(t));await p.click('#stalle .stang');
t=await oppna('karl-tövåsen');ok('fäbod',/Fäbod/.test(t)&&/Entréavgift/.test(t));await p.click('#stalle .stang');
t=await oppna('kornboden');ok('kyrkcafé med tider',/15 juni/.test(t));await p.click('#stalle .stang');
t=await oppna('café mary');ok('kyrkcafé utan tider',/Stadsparken/.test(t));await p.click('#stalle .stang');
ok('ingen sidscroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
