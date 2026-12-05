import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({channel:'chrome',headless:true});
const page = await browser.newPage({reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 for(const width of [1440,768,390,320]) {
  await page.setViewportSize({width,height:900});
  for(const lang of ['de','en','fr']) {
   await page.goto(`http://127.0.0.1:5199/${lang}`);
   await page.locator('.bau-home').waitFor();
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width} ${lang}`);
   assert.equal(await page.locator('.premium-services').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(43, 50, 52)');
   await page.locator('img').evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
   await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
   assert.ok(await page.locator('img').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0)));
  }
  await page.locator('.faq-grid summary').first().click();
  assert.ok(await page.locator('.faq-grid details').first().evaluate(e=>e.open));
  await page.screenshot({path:`test-results/bau-photos-${width}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);
 console.log('Passed: 12 responsive/localized layouts; charcoal palette; all photos loaded; FAQ; no JS exceptions.');
} finally { await browser.close(); }
