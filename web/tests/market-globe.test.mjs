import test from 'node:test';
import assert from 'node:assert/strict';
import {direction, movement, percent} from '../lib/market-globe.ts';

const clock = '2026-11-23T14:00:00Z';
const row = {zone:'America/New_York', status:'ok', retrieved:clock, history:[
  {date:'2026-11-19',value:250}, {date:'2026-11-20',value:255},
]};

test('the latest completed pair sets the sign through the weekend', () => {
  assert.equal(movement(row).percent,2);
  assert.equal(direction(row,clock),'up');
  for (const [value,state] of [[250,'flat'],[240,'down']]) {
    assert.equal(direction({...row,history:[row.history[0],{date:'2026-11-20',value}]},clock),state);
  }
  assert.equal(percent(-.003),'−<0.01%');
});
test('missing, retained, old and unchecked markets remain neutral', () => {
  for(const patch of [{history:[]},{retrieved:null},{status:'retained'},{retrieved:'2026-11-20T23:00:00Z'}]) {
    assert.equal(direction({...row,...patch},clock),'unavailable');
  }
  assert.equal(direction({...row,retrieved:'2026-12-01T12:00:00Z'},'2026-12-01T12:00:00Z'),'unavailable');
});
