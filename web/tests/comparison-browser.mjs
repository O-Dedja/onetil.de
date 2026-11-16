import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
let base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:8787';
let fixtureServer;
// Synthetic quantiles exist only inside this interaction test, never in public artifacts.
if (process.argv.includes('--fixture')) {
  const source = JSON.parse(await readFile(new URL('../../data/registry/germany-electricity-demand.json', import.meta.url)));
  const observations = source.observations;
  const checkpoints = [59, observations.length-1].map(i => ({origin:observations[i].date, inputHash:'test-only', contextCount:Math.min(i+1,120), actual:observations.slice(i+1,i+13)}));
  const fixture = {status:'ready', generatedAt:'2026-11-16T00:00:00Z', horizon:12, contextLimit:120, source:source.provenance, observations, checkpoints,
    models:['chronos-2','timesfm-2.5','timestral'].map((id,m) => ({id,model:'TEST FIXTURE',revision:'test-only',packageVersion:'test-only',entries:checkpoints.map(c => ({origin:c.origin,inputHash:c.inputHash,quantiles:Array.from({length:12},()=>[35+m,40+m,45+m]),scores:c.actual.length === 12 ? {mae:2,mase:1,pinball:1,coverage:.8,width:10} : null}))}))};
  const {build} = require('esbuild');
  const directory = path.dirname(fileURLToPath(import.meta.url));
  const bundle = await build({stdin:{contents:`import React from 'react'; import {createRoot} from 'react-dom/client'; import {ForecastComparison} from '../components/studies/ForecastComparison'; createRoot(document.getElementById('app')).render(React.createElement(ForecastComparison,{data:${JSON.stringify(fixture)}}));`,resolveDir:directory,loader:'tsx'},bundle:true,write:false,format:'iife',loader:{'.css':'empty','.module.css':'empty'},define:{'process.env.NODE_ENV':'"production"'}});
  fixtureServer = createServer((request,response) => {
    if (request.url.endsWith('.json')) {response.setHeader('Content-Type','application/json'); response.end(JSON.stringify(fixture));}
    else if (request.url === '/app.js') {response.setHeader('Content-Type','text/javascript'); response.end(bundle.outputFiles[0].contents);}
    else {response.setHeader('Content-Type','text/html'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>An economy in the meter.</h1><p>SYNTHETIC INTERACTION TEST ONLY</p><div id="app"></div><script src="/app.js"></script></html>');}
  });
  await new Promise(resolve => fixtureServer.listen(0,'127.0.0.1',resolve));
  base = `http://127.0.0.1:${fixtureServer.address().port}`;
}

const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport:{width,height:1000}});
    const errors=[];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`${base}/studies/forecast-comparison`, {waitUntil:'networkidle'});
    await page.getByRole('heading', {name:'An economy in the meter.'}).waitFor();
    if (!fixtureServer) assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth+1));
    const artifact = await (await page.request.get(`${base}/studies/forecast-comparison.json`)).json();
    for (const checkbox of await page.getByRole('checkbox').all()) {
      assert.equal(await checkbox.isChecked(), true);
      await checkbox.uncheck(); assert.equal(await checkbox.isChecked(), false);
      if (artifact.status === 'ready') assert.equal(await page.locator('svg[role="img"] path').count(),5);
      await checkbox.check();
    }
    if (artifact.status === 'ready') {
      await page.getByLabel('Forecast origin', {exact:true}).selectOption(String(artifact.checkpoints.length-1));
      await page.getByText('0 later observations', {exact:false}).waitFor();
      assert.match(await page.locator('table').first().innerText(), /—/);
      await page.getByLabel('Score window').selectOption('all');
      assert.match(await page.locator('table').first().locator('tbody').innerText(), /\d+\.\d%/);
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
} finally { await browser.close(); if (fixtureServer) await new Promise(resolve => fixtureServer.close(resolve)); }
console.log('Comparison controls, accessible table, hydration and responsive layout passed.');
