const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1});const p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.goto(U);await p.waitForSelector('#lista li');
const oppna=async q=>{await p.fill('#sok',q);await p.waitForTimeout(150);await p.click('#traffar button:not(.osm):not(:has-text("Nära "))');await p.waitForSelector('#stalle[open]');const t=await p.innerText('#stalle');return t};
const st=async()=>p.click('#stalle .stang');
let t=await oppna('rommelsjö');ok('jkpg-länk',/missionshus/.test(t)&&/hos Destination Jönköping/.test(t));await p.screenshot({path:S+'s1.png'});await st();
t=await oppna('kafé tre systrar');ok('hultsfred-länk och webbplats',/hos Visit Hultsfred/.test(t)&&/Webbplats/.test(t));await st();
t=await oppna('porslinsmuseet');ok('tingsryd-länk',/hos Visit Tingsryd/.test(t));await st();
t=await oppna('bankeryds vägkyrka');ok('vägkyrka med tider',/27 juli/.test(t)&&/hembygdsgården/.test(t));await st();
t=await oppna('pelarne');ok('Pelarne kyrka',/vägkyrka/.test(t)&&/Webbplats/.test(t));await st();
t=await oppna('kafé hembygdsstugan');ok('gammalt namn hittar rätt',/friluftsmuseum/.test(t));await st();
t=await oppna('katthult');ok('Katthult',/Emils/.test(t));await st();
t=await oppna('telemuseum i virserum');ok('museum finns kvar',/Virserum/.test(t));await st();
ok('ingen sidscroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
