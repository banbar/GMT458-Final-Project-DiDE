// Starts its own isolated demo; requires Playwright Chromium installed.
'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async()=>{
 const server=require('../blindspot/demo-server').createDemo().listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:1100}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/blindspot.html`);
  await page.waitForFunction(()=>document.getElementById('stat-coverage').textContent!=='—',null,{timeout:30000});
  await page.locator('#map .leaflet-interactive').first().click({force:true});
  await page.locator('#outcome').selectOption('not_seen');
  await page.locator('#note').fill('DEMO: Tarayıcı etkileşim testi; gerçek saha gözlemi değildir.');
  await page.locator('#scope').check();
  await page.locator('#save').click();
  await page.waitForFunction(()=>document.getElementById('message').textContent.includes('Demo gözlemi eklendi'));
  await page.waitForFunction(()=>document.getElementById('history-list').textContent.includes('Tarayıcı etkileşim testi'));
  await Promise.all([page.waitForResponse(r=>r.url().includes('days=90')&&r.status()===200),page.locator('#days').selectOption('90')]);
  fs.mkdirSync('images/ss',{recursive:true});
  await page.screenshot({path:'images/ss/blindspot-demo-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'images/ss/blindspot-demo-mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal overflow on mobile');
  assert.deepEqual(errors,[]);
  console.log('PASS: Leaflet grid, point selection, observation POST, history, time filter, desktop/mobile layout.');
  console.log('OSM tile image count:',await page.locator('img.leaflet-tile-loaded').count());
 } finally { await browser.close();await new Promise(resolve=>server.close(resolve)); }
})().catch(e=>{console.error(e);process.exitCode=1;});
