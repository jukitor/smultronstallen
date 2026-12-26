// Ringen runt positionen och beskedet när telefonen bara ger ungefärlig plats
const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch(),g=(latitude,accuracy)=>({latitude,longitude:15.99,accuracy}),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1,geolocation:g(60.29,300),permissions:['geolocation']}),p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.route('**/leaflet.js*',async r=>{const s=await r.fetch();await r.fulfill({response:s,body:await s.text()+'\n;(()=>{const f=L.circle;L.circle=(...a)=>window.ring=f(...a)})()'})});
const ring=()=>p.evaluate(()=>window.ring?._map?Math.round(window.ring.getRadius()):0),text=()=>p.evaluate(()=>besked.hidden?'':besked.textContent);
await p.goto(U);await p.waitForSelector('#lista li');ok('ingen ring utan position',await ring()==0);
await p.click('#nara');await p.waitForFunction(()=>rubrik.textContent=='Nära dig');await p.waitForTimeout(900);ok('ring 300 m',await ring()==300);await p.screenshot({path:S+'g1.png'});
await c.setGeolocation(g(60.2905,2000));await p.waitForTimeout(1500);ok('större ring, inget besked genast',await ring()==2000&&await text()=='');
await p.waitForTimeout(7500);ok('besked om ungefärlig plats',/på ungefär 2,0 km när.*exakt plats/.test(await text()));await p.screenshot({path:S+'g2.png'});
await c.setGeolocation(g(60.31,2000));await p.waitForTimeout(500);ok('beskedet står kvar när man rör sig',(await text()).includes('osäker'));
await c.setGeolocation(g(60.3105,8));await p.waitForTimeout(500);ok('beskedet försvinner när positionen blir säker',await text()==''&&await ring()==8);
await p.fill('#sok','rättvik');await p.click('#traffar button');await p.waitForTimeout(300);ok('ingen ring runt en ort',await ring()==0&&await text()=='');
await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
