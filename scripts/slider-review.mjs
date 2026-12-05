import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
 await page.clock.install();
 await page.goto('http://127.0.0.1:5199/de');
 await page.locator('.hero-slider').waitFor();
 await page.waitForTimeout(100);
 await page.clock.runFor(5000);
 const first=Number(await page.locator('.hero-slider').getAttribute('data-active'));
 await page.clock.runFor(5000);
 assert.equal(Number(await page.locator('.hero-slider').getAttribute('data-active')),(first+1)%6);
 await page.getByRole('button',{name:'Diashow pausieren'}).click();
 const paused=await page.locator('.hero-slider').getAttribute('data-active');
 await page.clock.runFor(10000);
 assert.equal(await page.locator('.hero-slider').getAttribute('data-active'),paused);
 await page.locator('.hero-slider-controls button').nth(1).click();
 assert.equal(Number(await page.locator('.hero-slider').getAttribute('data-active')),(Number(paused)+1)%6);
 for(let i=0;i<6;i++) await page.locator('.hero-slider-controls button').nth(1).click();
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [1440,390,320]) {
  await page.setViewportSize({width,height:1000});
  await page.goto('http://127.0.0.1:5199/de');
  await page.locator('.hero-slider').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('img').evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
  await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
  assert.ok(await page.locator('img').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0)));
  const sources=await page.locator('.bau-home img').evaluateAll(imgs=>imgs.map(i=>i.src));
  assert.equal(sources.length,new Set(sources).size,'Repeated homepage photo');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:`test-results/slider-cover-${width}.png`});
  await page.screenshot({path:`test-results/slider-page-${width}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);
 console.log('Passed: 5-second rotation, pause, manual navigation, six slides, unique homepage photos, all assets loaded, desktop/mobile layout.');
} finally {await browser.close();}


