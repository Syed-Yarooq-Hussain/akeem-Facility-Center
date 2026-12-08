import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 700, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:5174/en');
    await page.locator('.hero-slide.is-active').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const slides = page.locator('.hero-slide');
    assert.equal(await slides.count(), 5);
    for (let index = 0; index < 5; index++) {
      const active = page.locator('.hero-slide.is-active');
      await active.evaluate(image => image.decode());
      assert.equal(await active.evaluate(image => getComputedStyle(image).objectFit), width <= 700 ? 'contain' : 'cover');
      if (width <= 700) {
        await page.evaluate(() => window.scrollTo(0, 0));
        const photo = await page.locator('.bau-hero-photo').boundingBox();
        const copy = await page.locator('.premium-hero-inner').boundingBox();
        const controls = await page.locator('.hero-slider-controls').boundingBox();
        assert.ok(photo.x >= 0 && photo.x + photo.width <= width);
        assert.ok(controls.y >= photo.y + photo.height);
        const heading = await page.locator('h1').boundingBox();
        assert.ok(heading.y >= photo.y && heading.y + heading.height <= photo.y + photo.height);
        assert.ok(heading.y >= 0 && heading.y + heading.height <= 900);
      }
      await page.getByRole('button', { name: 'Next image', exact: true }).click();
    }
    assert.equal(await page.locator('.hero-slider').getAttribute('data-active'), '0');
    await page.getByRole('button', { name: 'Previous image', exact: true }).click();
    assert.equal(await page.locator('.hero-slider').getAttribute('data-active'), '4');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390) await page.screenshot({ path: 'test-results/mobile-slider.png', fullPage: false });
  }
  console.log('Passed: five slides at four widths, full-image mobile styling, heading over slider, navigation wraparound, no horizontal overflow.');
} finally {
  await browser.close();
}
