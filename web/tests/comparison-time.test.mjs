import assert from 'node:assert/strict';
import {test} from 'node:test';
import {forecastDate,comparisonDate} from '../lib/comparison-time.ts';

test('hourly forecasts cross midnight and daylight-saving dates in UTC without duplicating hours',()=>{
  assert.equal(forecastDate('2026-10-25T23:00:00Z',1,'hourly'),'2026-10-26T00:00:00Z');
  const dates=Array.from({length:48},(_,i)=>forecastDate('2026-10-24T18:00:00Z',i+1,'hourly'));
  assert.equal(new Set(dates).size,48);
  for(let i=1;i<dates.length;i++) assert.equal(Date.parse(dates[i])-Date.parse(dates[i-1]),3600000);
  assert.match(comparisonDate(dates[0],'hourly'),/19:00 UTC/);
});

test('daily date advancement remains independent of browser time zones',()=>{
  assert.equal(forecastDate('2026-12-31',1,'daily'),'2027-01-01');
  assert.equal(comparisonDate('2026-12-31','daily'),'2026-12-31');
});
