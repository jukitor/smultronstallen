const {chromium,devices}=require('playwright');(async()=>{
const S=(process.env.BILDER||require('os').tmpdir())+'/',b=await chromium.launch();const U=process.argv[2]||'http://localhost:8123/';
const ok=(n,v)=>console.log(v?'OK  ':'FEL ',n);
const ctx=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,geolocation:{latitude:57.64,longitude:18.30},permissions:['geolocation']});
const p=await ctx.newPage();p.on('pageerror',e=>console.log('FEL  sidfel',e.message));
await p.goto(U);await p.waitForSelector('#lista li');await p.waitForTimeout(2500);
const h=()=>p.textContent('#rubrik'),n=()=>p.$$eval('#lista b',x=>x.slice(0,5).map(e=>e.textContent));
ok('start Leksand',(await h())=='Nära Leksand');console.log(await n());await p.screenshot({path:S+'1.png'});
await p.click('#nara');await p.waitForFunction(()=>rubrik.textContent=='Nära dig');console.log('Visby',await n());
await ctx.setGeolocation({latitude:59.62,longitude:17.72});await p.waitForTimeout(800);const sig=await n();console.log('Sigtuna',sig);
ok('följer med i bilen',(await p.$eval('#lista .avst',e=>e.textContent)).length>0);
await p.fill('#sok','hedemora');await p.waitForTimeout(100);console.log('sök',await p.$$eval('#traffar button',x=>x.slice(0,6).map(e=>e.textContent)));await p.screenshot({path:S+'2.png'});
await p.fill('#sok','summer café gammelg');ok('andra namn',(await p.textContent('#traffar')).includes('Hedemora Gammelgård'));
await p.click('#traffar button');await p.waitForSelector('#stalle[open]');await p.waitForTimeout(500);console.log(await p.$$eval('#stalle a',x=>x.map(e=>e.href)));await p.screenshot({path:S+'3.png'});
await p.click('#stalle .stang');
await p.fill('#sok','rättvik');await p.click('#traffar button');ok('ort',(await h())=='Nära Rättvik');
await p.fill('#sok','göteborg');await p.click('#traffar button');const ut=await p.textContent('#lista');await p.click('#typ-knapp');await p.click('#f-loppis');await p.waitForTimeout(200);ok('loppisfilter',!ut.includes('Loppis,')&&(await p.textContent('#lista')).includes('Loppis,'));await p.click('#f-loppis');await p.click('#typer .stang');
ok('ingen sidscroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
ok('40 från start',(await p.$$('#lista li')).length==40);await p.evaluate(()=>{const e=document.getElementById('listdel');e.scrollTop=e.scrollHeight});await p.waitForTimeout(300);ok('visa fler',(await p.$$('#lista li')).length>=80);
await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForTimeout(1500);await ctx.setOffline(true);await p.reload();await p.waitForSelector('#lista li');ok('offline',true);
await ctx.close();
const c2=await b.newContext({viewport:{width:390,height:844},colorScheme:'dark'});const q=await c2.newPage();q.on('pageerror',e=>console.log('FEL  sidfel',e.message));await q.goto(U);await q.waitForSelector('#lista li');await q.click('#nara');await q.waitForTimeout(1500);ok('nekad plats',(await q.textContent('#besked')).includes('fick inte läsa'));await q.screenshot({path:S+'4.png'});
const c3=await b.newContext({viewport:{width:1100,height:750}});const r=await c3.newPage();await r.goto(U);await r.waitForSelector('#lista li');await r.waitForTimeout(1500);await r.screenshot({path:S+'5.png'});
await b.close()})()
