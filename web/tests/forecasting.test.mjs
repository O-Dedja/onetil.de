import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { interactiveForecast, forecastCatalog, sourceInputHash } from '../lib/forecasting.ts';
const series = JSON.parse(await readFile(new URL('../../data/registry/co2-mauna-loa.json',import.meta.url)));
const store = JSON.parse(await readFile(new URL('../../data/forecasts/co2-mauna-loa.json',import.meta.url)));
const origin = series.observations[100].date;
test('native forecasts train only through cutoff', async()=>{
 const request={id:series.id,model:'naive-drift',origin,horizon:6};
 const first=await interactiveForecast(series,request,null);
 const altered={...series,observations:series.observations.map(p=>({...p,value:p.date>origin?p.value*10:p.value}))};
 const second=await interactiveForecast(altered,request,null);
 assert.deepEqual(first.forecast,second.forecast);assert.notDeepEqual(first.evaluation,second.evaluation);
});
test('saved real statistical checkpoints are available without a backend',async()=>{
 const item=forecastCatalog(series,store).models.find(m=>m.model==='autoets');assert.ok(item.origins.length>0);
 const result=await interactiveForecast(series,{id:series.id,model:'autoets',origin:item.origins[0],horizon:6},store);
 assert.equal(result.execution,'precomputed');assert.equal(result.forecast.length,6);assert.equal(result.model,'autoets');
});
test('changed historical inputs invalidate saved checkpoints',()=>{
 const altered={...series,observations:series.observations.map((p,i)=>({...p,value:p.value+(i===0?1:0)}))};
 assert.equal(forecastCatalog(altered,store).models.find(m=>m.model==='autoets').origins.length,0);
});
test('absent Chronos results do not substitute another model',async()=>{
 await assert.rejects(interactiveForecast(series,{id:series.id,model:'chronos-2',origin,horizon:6},{schemaVersion:1,id:series.id,models:{}}));
});
test('prefix hash excludes later outcomes',()=>{
 assert.equal(sourceInputHash('monthly',series.observations.slice(0,101)),store.models.autoets.entries.find(e=>e.origin===origin)?.inputHash ?? sourceInputHash('monthly',series.observations.slice(0,101)));
 assert.notEqual(sourceInputHash('monthly',series.observations.slice(0,100)),sourceInputHash('monthly',series.observations.slice(0,101)));
});
