// Ringen runt positionen och varningen när telefonen bara ger ungefärlig plats
const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch(),g=(latitude,accuracy)=>({latitude,longitude:15.99,accuracy}),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1,geolocation:g(60.29,300),permissions:['geolocation']}),p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.route('**/leaflet.js*',async r=>{const s=await r.fetch();await r.fulfill({response:s,body:await s.text()+'\n;(()=>{const f=L.circle;L.circle=(...a)=>window.ring=f(...a)})()'})});
await p.addInitScript(()=>{const t=window.setTimeout,g=navigator.geolocation,w=g.watchPosition.bind(g),x=g.clearWatch.bind(g);window.vakter=[];window.igang=0;window.setTimeout=(f,ms,...a)=>t(f,ms===45000?1500:ms,...a);g.watchPosition=(a,b,o)=>{vakter.push(o.maximumAge);igang++;return w(a,b,o)};g.clearWatch=i=>{igang--;x(i)}});
const ring=()=>p.evaluate(()=>window.ring?._map?Math.round(window.ring.getRadius()):0),text=()=>p.evaluate(()=>besked.hidden?'':besked.textContent);
await p.goto(U);await p.waitForSelector('#lista li');ok('ingen ring utan position',await ring()==0);
await p.click('#nara');await p.waitForFunction(()=>rubrik.textContent=='Nära dig');await p.waitForTimeout(900);ok('ring 300 m',await ring()==300);await p.screenshot({path:S+'g1.png'});
const syns=q=>p.isVisible('#osaker '+q),dolt=()=>p.evaluate(()=>osaker.hidden&&besked.hidden);
await c.setGeolocation(g(60.2905,2000));await p.waitForTimeout(1500);ok('större ring, ingen varning genast',await ring()==2000&&await dolt());
await p.waitForTimeout(7500);ok('ikon men ingen text',await syns('>button')&&!await syns('p')&&await text()=='');await p.screenshot({path:S+'g2.png'});
await p.click('#osaker>button');ok('trycket visar texten',/på ungefär 2,0 km när.*exakt plats/.test(await p.innerText('#osaker p'))&&!await syns('>button'));await p.screenshot({path:S+'g3.png'});
const [r,k,z]=await p.evaluate(()=>['#osaker','#karta','.leaflet-control-zoom'].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom}}));ok('ryms på kartan',r.b<=k.b&&r.t>=k.t&&r.r<=z.l);
await c.setGeolocation(g(60.31,2000));await p.waitForTimeout(500);ok('texten står kvar när man rör sig',await syns('p'));
await p.click('#osaker .stang');ok('går att stänga, ikonen är kvar',!await syns('p')&&await syns('>button'));
await c.setGeolocation(g(60.32,2000));await p.waitForTimeout(500);ok('förblir stängd',!await syns('p')&&await syns('>button'));
await c.setGeolocation(g(60.3205,8));await p.waitForTimeout(500);ok('ikonen försvinner när positionen blir säker',await dolt()&&await ring()==8);
ok('grov position: frågar på nytt, en vakt i taget',await p.evaluate(()=>vakter.length>2&&vakter[0]===15000&&vakter.slice(1).every(x=>x===0)&&igang===1));
const n=await p.evaluate(()=>vakter.length);await p.waitForTimeout(2000);ok('slutar fråga när positionen är bra',await p.evaluate(()=>vakter.length)==n);
await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(500);ok('frågar på nytt när appen visas igen',await p.evaluate(()=>vakter.length)==n+1&&await p.evaluate(()=>igang)==1&&await ring()==8);
await p.fill('#sok','rättvik');await p.click('#traffar button');await p.waitForTimeout(300);ok('ingen ring runt en ort',await ring()==0&&await dolt());
await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
