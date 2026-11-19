import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observationSummary} from '../scripts/observation-summary.mjs';

const now=new Date('2026-11-17T19:00:00Z');
const daily=(extra={})=>({id:'sunspots',title:'Daily sunspots',summary:'Observed solar activity',provenance:{frequency:'daily',units:'sunspot number (Wolf number)',source:'SILSO',retrievedAt:now.toISOString()},observations:[{date:'2026-10-31',value:24}],...extra});

test('a recent source check never makes an old daily observation current',()=>{
  const summary=observationSummary(daily(),{now});
  assert.equal(summary.state,'delayed');
  assert.equal(summary.lastObservation,'2026-10-31');
  assert.equal(summary.checkedAt,now.toISOString());
  assert.equal(summary.latest.value,24);
});

test('hourly catalogue entries preserve their cadence, observed time and required history',()=>{
  const data={...daily(),status:'ready',models:[{id:'a'}],observations:[{date:'2026-11-17T18:00:00Z',value:123}]};
  const summary=observationSummary(data,{id:'lab-wikipedia',profile:{frequency:'hourly',horizon:48},now});
  assert.equal(summary.frequency,'hourly');assert.equal(summary.minimumHistory,824);
  assert.equal(summary.stateLabel,'Latest complete hour');
  assert.equal(summary.lastObservation,'2026-11-17T18:00:00Z');
});

test('publication freshness follows the source local calendar',()=>{
  const data={...daily(),models:[{id:'a'},{id:'b'},{id:'c'},{id:'d'}],status:'ready',observations:[{date:'2026-11-16',value:100}]};
  assert.equal(observationSummary(data,{id:'lab-hong-kong',profile:{timeZone:'Asia/Hong_Kong'},now}).state,'delayed');
  assert.equal(observationSummary(data,{id:'lab-arctic-ice',profile:{timeZone:'UTC'},now}).state,'current');
});

test('source and model failures remain distinct from publication lag while retaining the last reading',()=>{
  const data={...daily(),status:'ready',models:[{id:'a'}]};
  for(const [condition,label] of [['failed','Source check failed'],['model-failed','Forecast update failed']]) {
    const summary=observationSummary(data,{id:'lab-arctic-ice',profile:{timeZone:'UTC'},publication:{condition},now});
    assert.equal(summary.stateLabel,label);assert.equal(summary.latest.value,24);assert.equal(summary.forecastCount,1);
  }
});

test('pending labs expose progress and actual dates without inventing a reading or forecast',()=>{
  const summary=observationSummary({...daily(),status:'pending',observations:[],models:[]},{id:'lab-stackoverflow',profile:{timeZone:'UTC'},publication:{condition:'insufficient-history',historyCount:14,lastAvailableDate:'2026-11-16'},now});
  assert.equal(summary.state,'collecting');assert.equal(summary.observationCount,14);
  assert.equal(summary.latest,null);assert.equal(summary.forecastCount,0);
  assert.equal(summary.lastObservation,'2026-11-16');assert.deepEqual(summary.preview,[]);
});

test('historical archives and monthly publications are never labelled as current daily feeds',()=>{
  const archive=observationSummary(daily({id:'nile-water-level',provenance:{frequency:'annual'},observations:[{date:'1284-01-01',value:1097}]}),{now});
  assert.equal(archive.state,'archive');
  const monthly=observationSummary(daily({provenance:{frequency:'monthly'},observations:[{date:'2026-09-01',value:426.07}]}),{now});
  assert.equal(monthly.state,'published');
});

test('browse summaries retain only bounded real measurements and no model histories',()=>{
  const points=Array.from({length:1000},(_,i)=>({date:new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10),value:i}));
  const summary=observationSummary(daily({observations:points,models:[{entries:['large model payload']}],checkpoints:['large holdouts']}),{now});
  assert.equal(summary.preview.length,48);assert.equal(summary.preview.at(-1).value,999);
  assert.ok(summary.preview.every(p=>points.some(source=>source===p)));
  assert.equal(summary.models,undefined);assert.equal(summary.observations,undefined);assert.equal(summary.checkpoints,undefined);
});
