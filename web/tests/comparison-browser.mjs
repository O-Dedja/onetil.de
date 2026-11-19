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
const labPath = process.env.LAB_PATH ?? '/studies/forecast-comparison';
const artifactPath = process.env.LAB_FILE ?? '/studies/forecast-comparison.json';
const heading = process.env.LAB_HEADING ?? 'An economy in the meter.';
// Synthetic quantiles exist only inside this interaction test, never in public artifacts.
if (process.argv.includes('--fixture')) {
  const source = JSON.parse(await readFile(new URL('../public/studies/forecast-comparison.json', import.meta.url)));
  const observations = source.observations;
  const checkpoints = [59, observations.length-1].map(i => ({origin:observations[i].date, inputHash:'test-only', contextCount:Math.min(i+1,512), actual:observations.slice(i+1,i+29)}));
  const fixture = {status:'ready', generatedAt:'2026-11-16T00:00:00Z', horizon:28, frequency:'daily', contextLimit:512, source:source.source, observations, checkpoints,
    models:['chronos-2','timesfm-2.5','timestral','autoarima'].map((id,m) => ({id,model:'TEST FIXTURE',revision:'test-only',packageVersion:'test-only',entries:checkpoints.map(c => ({origin:c.origin,inputHash:c.inputHash,quantiles:Array.from({length:28},()=>[35+m,40+m,45+m]),scores:c.actual.length === 28 ? {mae:2,mase:1,pinball:1,coverage:.8,width:10} : null}))}))};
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

const proxyUrl = process.env.BROWSER_USE_ENV_PROXY && process.env.HTTPS_PROXY ? new URL(process.env.HTTPS_PROXY) : null;
const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH, ...(proxyUrl ? {proxy:{server:proxyUrl.origin,username:decodeURIComponent(proxyUrl.username),password:decodeURIComponent(proxyUrl.password)}} : {})});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport:{width,height:1000}});
    const errors=[];
    const polled=[];
    page.on('request',request=>{const url=new URL(request.url()); if (url.pathname.startsWith('/studies/forecast-') && url.pathname.endsWith('.json') && url.searchParams.has('t')) polled.push(url.pathname);});
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`${base}${labPath}`, {waitUntil:'networkidle'});
    await page.getByRole('heading', {name:heading}).waitFor();
    if (!fixtureServer) assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth+1));
    const artifact = await (await page.request.get(`${base}${artifactPath}`)).json();
    const plot = page.getByTestId('forecast-plot');
    await page.locator('[data-testid=forecast-plot][data-ready=true]').waitFor();
    if(artifact.frequency==='hourly') {
      await page.getByText('Two days ahead.',{exact:false}).waitFor();
      const dates=await plot.evaluate(el=>el.data[2].x);
      assert.equal(dates.length,48);
      for(let i=1;i<dates.length;i++) assert.equal(Date.parse(dates[i])-Date.parse(dates[i-1]),3600000);
      assert.match(await page.getByLabel('Forecast origin',{exact:true}).innerText(),/UTC/);
      assert.deepEqual(await plot.evaluate(el=>el._fullLayout.xaxis.rangeselector.buttons.map(b=>b.label)),['1d','7d','All']);
    }
    assert.equal(await page.getByRole('checkbox').count(),4);
    await page.getByRole('checkbox',{name:/AutoARIMA/}).waitFor();
    for (const checkbox of await page.getByRole('checkbox').all()) {
      assert.equal(await checkbox.isChecked(), true);
      await checkbox.uncheck(); assert.equal(await checkbox.isChecked(), false);
      if (artifact.status === 'ready') await page.waitForFunction(()=>document.querySelector('[data-testid=forecast-plot]').data.length === 10);
      await checkbox.check();
      if (artifact.status === 'ready') await page.waitForFunction(()=>document.querySelector('[data-testid=forecast-plot]').data.length === 13);
    }
    if (artifact.status === 'ready') {
      await page.getByLabel('Forecast origin', {exact:true}).selectOption(String(artifact.checkpoints.length-1));
      await page.getByText('0 later observations', {exact:false}).waitFor();
      await page.getByLabel('Score window').selectOption('checkpoint');
      assert.match(await page.locator('table').first().innerText(), /—/);
      await page.getByLabel('Score window').selectOption('all');
      assert.match(await page.locator('table').first().locator('tbody').innerText(), /\d+\.\d%/);
      await page.getByText('Equal-weight average', {exact:false}).waitFor();
      assert.equal(await plot.evaluate(el=>el.data.length),13);
    } else {
      assert.equal(await page.getByLabel('Forecast origin', {exact:true}).isDisabled(), true);
      assert.equal(await plot.evaluate(el=>el.data.length),1);
    }
    await plot.scrollIntoViewIfNeeded();
    const originalRange = await plot.evaluate(el=>[...el._fullLayout.xaxis.range]);
    const box = await plot.locator('.nsewdrag').boundingBox();
    await page.mouse.move(box.x+box.width*.2,box.y+box.height*.2);
    await page.mouse.down(); await page.mouse.move(box.x+box.width*.75,box.y+box.height*.8,{steps:12}); await page.mouse.up();
    await page.waitForTimeout(400);
    assert.notDeepEqual(await plot.evaluate(el=>el._fullLayout.xaxis.range),originalRange,'Drag must zoom the date axis');
    await plot.locator('[data-title="Reset axes"]').click();
    await page.waitForTimeout(400);
    assert.deepEqual(await plot.evaluate(el=>el._fullLayout.xaxis.range),originalRange);
    await plot.locator('[data-title="Pan"]').click();
    assert.equal(await plot.evaluate(el=>el._fullLayout.dragmode),'pan');
    const hoverPoint = await plot.evaluate(el => {
      const x = el._fullLayout.xaxis, y = el._fullLayout.yaxis;
      const trace = el.data.at(-1);
      const visible = trace.x.map((date,i)=>({date,value:trace.y[i]})).filter(p=>Date.parse(p.date)>Date.parse(x.range[0]) && Date.parse(p.date)<Date.parse(x.range[1]));
      const point = visible[Math.floor(visible.length/2)];
      return {x:x._offset+x.d2p(point.date),y:y._offset+y.d2p(point.value)};
    });
    await plot.scrollIntoViewIfNeeded();
    const chartBox = await plot.boundingBox();
    await page.mouse.move(chartBox.x+hoverPoint.x,chartBox.y+hoverPoint.y);
    await page.getByText(/Observed:/).waitFor();
    await page.getByText('Accessible forecast values', {exact:false}).click();
    assert.equal(await page.locator('details table tbody tr').count(), artifact.horizon);
    if (process.env.BROWSER_ARTIFACT_DIR) await page.screenshot({path:`${process.env.BROWSER_ARTIFACT_DIR}/comparison-${width}.png`,fullPage:true});
    assert.deepEqual(errors,[]);
    assert.ok(polled.every(path=>path===artifactPath || path===artifactPath.replace('.json','-status.json')),'A lab must only poll its own data feed');
    await page.close();
  }
  if (!fixtureServer && labPath === '/studies/forecast-comparison') {
    const page = await browser.newPage({viewport:{width:1280,height:900}});
    const errors=[];
    page.on('pageerror',error=>errors.push(String(error)));
    await page.goto(`${base}/studies/forecast-comparison`,{waitUntil:'networkidle'});
    for (const [link,title,unit,file] of [
      ['Wind generation','When the wind turns.','GWh','/studies/forecast-wind.json'],
      ['Bitcoin','A market that never sleeps.','USD','/studies/forecast-bitcoin.json'],
      ['Electricity demand','An economy in the meter.','GWh','/studies/forecast-comparison.json'],
    ]) {
      await page.getByRole('navigation',{name:'Forecast lab series'}).getByRole('link',{name:link,exact:true}).click();
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
      await page.locator('[data-testid=forecast-plot][data-ready=true]').waitFor();
      assert.match(await page.locator('body').innerText(),new RegExp(`Units: ${unit}`));
      assert.equal(await page.getByRole('navigation',{name:'Forecast lab series'}).locator('[aria-current=page]').innerText(),link);
      assert.equal(await page.getByRole('link',{name:'Download observations, forecasts & provenance ↓'}).getAttribute('href'),file);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); if (fixtureServer) await new Promise(resolve => fixtureServer.close(resolve)); }
console.log('Comparison controls, accessible table, hydration and responsive layout passed.');
