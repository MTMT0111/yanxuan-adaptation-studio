import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogueOutcomes} from './exchange-outcomes.mjs';

test('conversion counts distinct titles, with delivery and pilot reported only from confirmed stages', () => {
  const entries = [
    {number:11,requests:[{stage:'interest'},{stage:'sample-shared'},{stage:'sample-shared'}]},
    {number:17,requests:[{stage:'pilot-started'}]},
    {number:20,requests:[]},
  ];
  assert.deepEqual(catalogueOutcomes(entries),{listed:3,requested:2,shared:1,started:1});
  assert.deepEqual(catalogueOutcomes([]),{listed:0,requested:0,shared:0,started:0});
});
