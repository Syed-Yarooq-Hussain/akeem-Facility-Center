import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5187';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await mkdir('test-results', { recursive: true });
try {
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ['de', 'en']) {
      for (const route of ['', '/about', '/cleaning', '/laundry', '/facility', '/contact', '/shop', '/checkout', '/careers', '/impressum', '/privacy', '/terms', '/withdrawal']) {
        await page.goto(`${base}/${lang}${route}`);
        await page.locator('h1').waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}: ${lang}${route}`);
      }
    }
    await page.goto(`${base}/de`);
    await page.locator('.clean-stage').waitFor();
    const slider = page.locator('.clean-footer input');
    await slider.focus();
    await page.waitForTimeout(200); // Let focus-induced scrolling finish before manual input.
    await slider.press('Home');
    await slider.press('ArrowRight');
    assert.equal(await page.locator('.clean-stage').evaluate(el => el.style.getPropertyValue('--clean')), '1%');
    await page.locator('.faq-grid summary').first().click();
    assert.ok(await page.locator('.faq-grid details').first().evaluate(el => el.open));
    await page.locator('.cart-button').click();
    assert.ok(await page.locator('.cart-dialog').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.cart-dialog').count(), 0);
    if (await page.locator('.menu-toggle').isVisible()) {
      await page.locator('.menu-toggle').click();
      assert.ok(await page.locator('.desktop-nav.mobile-open').isVisible());
      await page.locator('.desktop-nav a[href="/de/about"]').click();
      await page.waitForURL('**/de/about');
      await page.goto(`${base}/de`);
    }
    await page.locator('.language-switch select').selectOption('en');
    await page.waitForURL('**/en');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.goto(`${base}/de`);
    // Load retained lazy assets before taking full-page evidence.
    await page.locator('img').evaluateAll(imgs => imgs.forEach(img => img.loading = 'eager'));
    await page.waitForFunction(() => [...document.images].every(img => img.complete));
    assert.ok(await page.locator('img').evaluateAll(imgs => imgs.every(img => img.naturalWidth > 0)), 'Broken existing image');
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `test-results/art-of-clean-${width}.png`, fullPage: true });
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${base}/de`);
  await page.locator('.clean-stage').waitFor();
  const bounds = await page.locator('.clean-stage').evaluate(el => ({ top: el.getBoundingClientRect().top + scrollY, header: document.querySelector('.header').offsetHeight }));
  for (const fraction of [0, .5, 1, 0]) {
    await page.evaluate(({ bounds, fraction }) => scrollTo(0, bounds.top - innerHeight * .85 + (innerHeight * .85 - bounds.header - 20) * fraction), { bounds, fraction });
    await page.waitForTimeout(200);
    const actual = await page.locator('.clean-stage').evaluate(el => parseFloat(el.style.getPropertyValue('--clean')));
    assert.ok(Math.abs(actual - fraction * 100) < 2, 'Scroll comparison progress');
  }
  assert.deepEqual(errors, []);
  console.log('Passed: 130 DE/EN route-layout checks; five viewport sizes; slider keyboard input, FAQ, mobile menu, language switch, cart dialog, image loading; no browser exceptions.');
} finally {
  await browser.close();
}
