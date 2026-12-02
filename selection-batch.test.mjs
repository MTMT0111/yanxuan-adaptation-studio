import test from 'node:test';
import assert from 'node:assert/strict';
import {newBatch,newEntry,batchError,orderedEntries,resourceChecks,pilotMetrics,isPracticeText,locateSelection} from './selection-batch.mjs';
import {samples} from './samples.mjs';

function fixture() {
  const batch = {...newBatch(), name:'first',client:'studio',brief:'One interior set',slots:2};
  batch.entries = ['A','B','C'].map(projectId => newEntry({projectId,fingerprint:projectId,title:projectId}));
  return batch;
}

test('editorial ranking respects limited slots, rationale and distinct manuscript versions',() => {
  const b = fixture(), [a,c,d] = b.entries;
  Object.assign(a,{outcome:'hold',fit:'No exterior permit'});
  Object.assign(c,{outcome:'pick',fit:'One set',rank:'2'});
  Object.assign(d,{outcome:'pick',fit:'Existing cast',rank:'1'});
  assert.equal(batchError(b),'');
  assert.deepEqual(orderedEntries(b).map(e => e.title),['C','B','A']);
  d.rank = 2; assert.equal(batchError(b),'rank');
  d.rank = 3; assert.equal(batchError(b),'rank');
  d.rank = 1; a.fit = ''; assert.equal(batchError(b),'fit');
  a.fit = 'reason'; b.entries.push(a); assert.equal(batchError(b),'duplicate');
});

test('an estimate requires provenance and a missing estimate stays unknown, including with a zero budget',() => {
  const b = fixture(), e = b.entries[0]; b.maxCost = '0'; b.maxCast = 2; e.cast = 2;
  assert.deepEqual(resourceChecks(b,e).map(c => c.state),['within','uncapped','unknown']);
  assert.equal(batchError(b),'estimateSource');
  e.estimateSource = 'Crew meeting'; e.cost = '0'; assert.equal(batchError(b),'');
  e.cost = '0.01'; assert.equal(resourceChecks(b,e)[2].state,'over');
  e.cast = '1.5'; assert.equal(batchError(b),'resource');
});

test('all candidates count, including pending and negative decisions; independence is explicitly recorded',() => {
  const b = fixture(), e = b.entries[0];
  e.producer = 'stop'; assert.equal(batchError(b),'feedback');
  e.source = 'Meeting 01'; e.feedback = 'Too costly'; e.reading = 'independent';
  assert.equal(batchError(b),'');
  assert.deepEqual(pilotMetrics(b,[]).counts,{pending:2,try:0,more:0,stop:1});
});

test('only comparable observed times produce a difference, including a negative difference',() => {
  const b = fixture(); b.baseline = '0'; b.assisted = '15';
  assert.equal(pilotMetrics(b,[]).minutesDifference,null);
  b.comparable = true; assert.equal(batchError(b),'baseline');
  b.timingNote = 'Same task and time boundary'; assert.equal(pilotMetrics(b,[]).minutesDifference,-15);
  b.assisted = ''; assert.equal(batchError(b),'baseline'); assert.equal(pilotMetrics(b,[]).minutesDifference,null);
});

test('repeat orders require distinct paid live orders for the same client; quotes alone do not count',() => {
  const b = fixture();
  assert.equal(pilotMetrics(b,[]).orders,null);
  Object.assign(b,{kind:'live',paid:'50',quote:'70',quoteDecision:'accepted'});
  assert.equal(batchError(b),'receipt'); b.order = 'O1'; b.receipt = 'R1'; assert.equal(batchError(b),'');
  const records = [b,b,{...b,order:'O2',receipt:'R2'},{...b,client:'another',order:'O3'},
    {...b,kind:'practice',order:'O4'},{...b,paid:'',order:'O5'},{...b,receipt:'',order:'O6'}];
  assert.equal(pilotMetrics(b,records).orders,2);
  b.quote = ''; assert.equal(batchError(b),'quote');
  b.quote = '-1'; assert.equal(batchError(b),'amount');
});

test('all built-in samples are recognized even after changing whitespace',() => {
  for (const s of samples) assert.equal(isPracticeText(' ' + s.text.replaceAll('\n','\r\n')),true);
  assert.equal(isPracticeText('Another manuscript.'),false);
});

test('editorial evidence locates a unique verbatim passage in a single chapter',() => {
  const text = samples[0].text;
  const result = locateSelection(text,'经理却拦住她，把一份清场记录推过来。');
  assert.equal(text.slice(result.start,result.end),result.excerpt);
  assert.equal(result.chapterId,'chapter-1');
  for (const invalid of ['','票根','不在原文的情节','字'.repeat(301)]) {
    assert.throws(() => locateSelection(text,invalid),/citation/);
  }
});
