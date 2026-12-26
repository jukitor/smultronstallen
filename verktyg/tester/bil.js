// Längs vägen under färd: kartan följer med och skärmen hålls tänd
const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1,geolocation:{latitude:60.73,longitude:14.999},permissions:['geolocation']}),p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.addInitScript(()=>{window.las=0;Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{las++;const l={released:false,release:async()=>{if(!l.released){l.released=true;las--}}};window.sista=l;return l}}})});
const synlig=q=>p.evaluate(q=>{const k=karta_yta(),e=[...document.querySelectorAll(q)].find(x=>x.offsetWidth);if(!e)return false;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return x>k.left&&x<k.right&&y>k.top&&y<k.bottom;function karta_yta(){return document.getElementById('karta').getBoundingClientRect()}},q);
const vantaStill=()=>p.waitForTimeout(900);
await p.goto(U);await p.waitForSelector('#lista li');await p.click('#nara');await p.waitForFunction(()=>rubrik.textContent=='Nära dig');ok('ingen knapp utan resa',await p.isHidden('#folj'));
await p.click('#langs');await p.fill('#till','upps');await p.click('#till-forslag button');await p.click('#resa-visa');await p.waitForSelector('#bredd:not([hidden])');await vantaStill();await p.screenshot({path:S+'b1.png'});
ok('skärmen hålls tänd',await p.evaluate(()=>las)==1);ok('hela resan först, med knapp',await synlig('.har.ort')&&await synlig('.har:not(.ort)')&&await p.isVisible('#folj'));
await c.setGeolocation({latitude:60.29,longitude:15.99});await vantaStill();await vantaStill();await p.screenshot({path:S+'b2.png'});
ok('följer när man åker',await p.isHidden('#folj')&&await synlig('.har:not(.ort)')&&!await synlig('.har.ort'));ok('nästa ställe i bild',await synlig('.pekare'));
await c.setGeolocation({latitude:60.14,longitude:16.17});await vantaStill();await vantaStill();ok('följer vidare till Avesta',await p.isHidden('#folj')&&await synlig('.har:not(.ort)')&&await synlig('.pekare'));await p.screenshot({path:S+'b3.png'});
const r=await p.evaluate(()=>{const r=document.getElementById('karta').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]});await p.mouse.move(r[0]-60,r[1]+30);await p.mouse.down();await p.mouse.move(r[0]+90,r[1]-20,{steps:6});await p.mouse.up();await vantaStill();ok('knapp när man flyttar kartan',await p.isVisible('#folj'));
const fore=await p.evaluate(()=>document.querySelector('.leaflet-map-pane').style.transform);await c.setGeolocation({latitude:60.12,longitude:16.2});await vantaStill();ok('kartan står kvar',fore==await p.evaluate(()=>document.querySelector('.leaflet-map-pane').style.transform));
await p.click('#folj');await vantaStill();ok('Följ mig',await p.isHidden('#folj')&&await synlig('.har:not(.ort)'));
await p.click('.leaflet-control-zoom-in');await vantaStill();ok('knapp när man zoomar',await p.isVisible('#folj'));
await p.evaluate(()=>{sista.released=true;las=0;document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(100);ok('tänd igen när appen visas',await p.evaluate(()=>las)==1);
await p.click('#langs');await p.waitForTimeout(200);ok('avsluta släpper skärmen',await p.evaluate(()=>las)==0&&await p.isHidden('#folj'));
await p.click('#langs');await p.fill('#fran','leksand');await p.click('#fran-forslag button:has-text("Leksand")');await p.fill('#till','upps');await p.click('#till-forslag button');await p.click('#resa-visa');await p.waitForSelector('#bredd:not([hidden])');await p.waitForTimeout(300);ok('från en ort: varken följa eller hålla tänd',await p.evaluate(()=>las)==0&&await p.isHidden('#folj'));
await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
