import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:8787';
const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport:{width,height:1000}});
    const errors=[];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`${base}/studies/forecast-comparison`, {waitUntil:'networkidle'});
    await page.getByRole('heading', {name:'An economy in the meter.'}).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth+1));
    for (const checkbox of await page.getByRole('checkbox').all()) {
      assert.equal(await checkbox.isChecked(), true);
      await checkbox.uncheck(); assert.equal(await checkbox.isChecked(), false);
      await checkbox.check();
    }
    const artifact = await (await page.request.get(`${base}/studies/forecast-comparison.json`)).json();
    if (artifact.status === 'ready') {
      await page.getByLabel('Forecast origin', {exact:true}).selectOption(String(artifact.checkpoints.length-1));
      await page.getByText('0 later observations', {exact:false}).waitFor();
      await page.getByLabel('Score window').selectOption('all');
      await page.getByText('Equal-weight average', {exact:false}).waitFor();
      assert.equal(await page.locator('svg[role="img"] path').count(), 7);
    } else {
      assert.equal(await page.getByLabel('Forecast origin', {exact:true}).isDisabled(), true);
      assert.equal(await page.locator('svg[role="img"] path').count(), 1);
    }
    await page.getByText('Accessible forecast values', {exact:false}).click();
    assert.equal(await page.locator('details table tbody tr').count(), 12);
    if (process.env.BROWSER_ARTIFACT_DIR) await page.screenshot({path:`${process.env.BROWSER_ARTIFACT_DIR}/comparison-${width}.png`,fullPage:true});
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
console.log('Comparison controls, accessible table, hydration and responsive layout passed.');
