import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({reducedMotion:'reduce'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
 for(const width of [1440,390,320]) {
  await page.setViewportSize({width,height:900});
  for(const route of ['','/cleaning','/laundry','/contact']) {
   await page.goto(`http://127.0.0.1:5199/de${route}`);
   await page.locator('h1').waitFor();await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}${route}`);
   const wa=await page.locator('.whatsapp-float').evaluate(e=>({width:e.getBoundingClientRect().width,bg:getComputedStyle(e).backgroundColor}));
   assert.ok(wa.width>=60);assert.equal(wa.bg,'rgb(16, 40, 68)');
   if(route==='/cleaning') {
    assert.ok((await page.locator('.intro-image').getAttribute('src')).endsWith('professional-vacuum-cleaning.jpg'));
    assert.equal(await page.locator('.tailored-panel').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(234, 241, 248)');
    await page.locator('img').evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
    await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
    assert.ok(await page.locator('img').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0)));
    await page.screenshot({path:`test-results/client-cleaning-${width}.png`,fullPage:true});
   }
   if(route==='') await page.screenshot({path:`test-results/client-home-${width}.png`});
  }
 }
 assert.deepEqual(errors,[]);console.log('Passed: 12 layouts, replacement image, pale-blue panels, enlarged blue WhatsApp button, no JS exceptions.');
}finally{await browser.close();}
