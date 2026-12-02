import test from 'node:test';
import assert from 'node:assert/strict';
import {submissionId,appendSubmission,appendResponse} from './submission-history.mjs';

test('two brief versions and late responses retain the submitted text and evidence',() => {
  const original = {events:[]}, a = {recipient:'A',text:'first copy'}, b = {...a,text:'revised copy'};
  const first = appendSubmission(original,a,'','t1');
  const reply = {stage:'evidence',version:1,feedback:'Location missing',reference:'Meeting 4',reading:'independent'};
  const feedback = appendResponse(first,reply,'t2');
  assert.throws(() => appendSubmission(feedback,a,'explicit reason','t3'),/unchanged/);
  assert.throws(() => appendSubmission(feedback,b,' ','t3'),/revisionReason/);
  const second = appendSubmission(feedback,b,'Added location quote','t3');
  const accepted = appendResponse(second,{...reply,version:2,stage:'agreed',feedback:'Proceed'},'t4');
  const late = appendResponse(accepted,reply,'t5');
  assert.deepEqual(late.events.map(e => e.version),[1,1,2,2,1]);
  assert.equal(late.events[0].brief.text,'first copy');
  assert.equal(late.events[2].reference,'Added location quote');
  assert.deepEqual(original.events,[]);
  assert.throws(() => appendResponse(second,{...reply,version:3},'t5'),/version/);
  assert.throws(() => appendResponse(second,{...reply,reference:' '},'t5'),/feedback/);
});

test('older unversioned feedback stays unversioned when a snapshot is added',() => {
  const old = {events:[{stage:'submitted',time:'t0'},{stage:'held',reference:'meeting',time:'t1'}]};
  const revised = appendSubmission(old,{text:'Snapshot'},'First retained copy','t2');
  assert.deepEqual(revised.events.slice(0,2),old.events);
  assert.equal(revised.events[2].version,1);
  assert.equal(submissionId('hash',true,null),'practice-hash');
  assert.notEqual(submissionId('hash',false,{batchId:'a',projectId:'p'}),submissionId('hash',false,{batchId:'b',projectId:'p'}));
});
