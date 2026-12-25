const {chromium,devices}=require('playwright');(async()=>{const S=(process.env.BILDER||require('os').tmpdir())+'/',U=process.argv[2]||'http://localhost:8123/',ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1});const p=await c.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
const l=()=>p.$$eval('#lista li',x=>x.map(e=>e.innerText.replace(/\n+/g,' | '))),hamta=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('smultron.mina')));
const oppna=async q=>{await p.fill('#sok',q);await p.waitForTimeout(80);await p.click('#traffar button:not(.osm):not(:has-text("Nära "))');await p.waitForSelector('#stalle[open]')},stang=()=>p.click('#stalle .stang');
await p.goto(U);await p.waitForSelector('#lista li');
await p.click('#f-mina');ok('tom vy',(await l())[0].startsWith('Du har inte sparat'));await p.click('#f-mina');ok('tillbaka',(await l()).length==40);
await oppna('vägkyrkan i vendel');await p.click('#m-sparad');await p.waitForTimeout(100);await p.screenshot({path:S+'m1.png'});await stang();
await oppna('disagården');await p.click('#m-besokt');ok('besökt med datum',/Besökt \d+ \S+ 20\d\d/.test(await p.textContent('#m-besokt')));await stang();
await oppna('skogsjungfruns');await p.click('#m-sparad');await stang();
await p.click('#f-mina');await p.waitForTimeout(2500);let v=await l();console.log(v);ok('tre, besökt sist, avstängd kategori med',v.length==3&&v[2].includes('besökt')&&v.join().includes('Skogsjungfruns'));await p.screenshot({path:S+'m2.png'});
await p.click('#lista button');await p.waitForTimeout(200);await p.click('#m-sparad');await stang();ok('ta bort',(await l()).length==2);
// Databasen byggs om: nytt id, och ett ställe som försvunnit
await p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('smultron.mina'));m.forEach(x=>x.id='gammalt'+x.id);m.push({id:'x',namn:'Borta Café',lat:60,lon:15,sparad:true});localStorage.setItem('smultron.mina',JSON.stringify(m))});
await p.reload();await p.waitForSelector('#lista li');await p.click('#f-mina');ok('hittas trots nytt id',(await l()).length==2);ok('försvunnet ställe visas',(await p.textContent('#saknas')).includes('Borta Café'));
await oppna('vägkyrkan i vendel');if(await p.getAttribute('#m-sparad','aria-pressed')=='false')await p.click('#m-sparad');await stang();ok('försvunnet raderas inte',(await hamta()).some(x=>x.namn=='Borta Café'));ok('inget onödigt sparas',(await hamta()).every(x=>!('stalle' in x)));
await p.click('#langs');await p.fill('#till','uppsala');await p.click('#resa-visa');await p.waitForSelector('#bredd:not([hidden])');v=await l();ok('mina längs vägen: '+v.length,v.length==1&&v[0].includes('Disagården'));await p.click('#langs');
await p.click('#typ-knapp');ok('kategori lämnar Mina',await p.getAttribute('#f-mina','aria-pressed')=='false'&&await p.getAttribute('#f-kyrkcafe','aria-pressed')=='true');await p.click('#typer .stang');
await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('fullt')}});await oppna('härnevi');await p.click('#m-sparad');ok('fel visas när det inte går att spara',await p.isVisible('#stalle [role=alert]'));
ok('ingen sidscroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await b.close()})().catch(e=>{console.log('FEL ',e.message);process.exit(1)})
