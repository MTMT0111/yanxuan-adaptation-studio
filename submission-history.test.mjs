import test from 'node:test';
import assert from 'node:assert/strict';
import {submissionId,appendSubmission,appendResponse,submissionMetrics} from './submission-history.mjs';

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
  const revised = appendSubmission(old,{recipient:'A',text:'Snapshot'},'First retained copy','t2');
  assert.deepEqual(revised.events.slice(0,2),old.events);
  assert.equal(revised.events[2].version,1);
  assert.equal(submissionId('hash',true,null),'practice-hash');
  assert.notEqual(submissionId('hash',false,{batchId:'a',projectId:'p'}),submissionId('hash',false,{batchId:'b',projectId:'p'}));
});

test('each language and recipient has its own revision chain and feedback stays on its reviewed copy',() => {
  const chinese = {recipient:'Buyer',documentKind:'proposal',locale:'zh-CN',text:'采购意见'};
  const english = {...chinese,documentKind:'international',locale:'en-US',text:'International acquisition brief'};
  const delivered = appendSubmission({events:[]},chinese,'','t1');
  const bilingual = appendSubmission(delivered,english,'','t2');
  assert.throws(() => appendSubmission(bilingual,chinese,'','t3'),/unchanged/);
  assert.throws(() => appendSubmission(bilingual,{...chinese,text:'补充场地'},'','t3'),/revisionReason/);
  const newRecipient = appendSubmission(bilingual,{...english,recipient:'Other buyer'},'','t3');
  const revised = appendSubmission(newRecipient,{...english,text:'Updated international brief'},'Location confirmed','t4');
  const late = appendResponse(revised,{stage:'held',version:2,feedback:'Check location',reference:'Review meeting',reading:'discussed'},'t5');
  assert.deepEqual(late.events.map(e => e.version),[1,2,3,4,2]);
  english.text = 'Changed after handoff';
  assert.equal(late.events[1].brief.text,'International acquisition brief');
});

test('orphan feedback and missing copies cannot enter new submissions or inflate verified metrics',() => {
  const old = {id:'live-sha',practice:false,events:[{stage:'submitted'},{stage:'started',reference:'old'}]};
  const response = {stage:'started',version:1,feedback:'Pilot started',reference:'Job 42',reading:'independent'};
  for (const brief of [null,{recipient:' ' ,text:'Copy'},{recipient:'A',text:'\n  '}]) {
    assert.throws(() => appendSubmission(old,brief,'','t1'),/missingCopy/);
  }
  assert.throws(() => appendResponse(old,response,'t2'),/version/);
  assert.deepEqual(submissionMetrics([old]),{count:0,started:0,practice:0,incomplete:1});
  const valid = appendSubmission(old,{recipient:'A',text:'Copy'},'','t3');
  const started = appendResponse(valid,response,'t4');
  const practice = {...started,id:'practice-other',practice:true};
  assert.deepEqual(submissionMetrics([valid,practice]),{count:1,started:0,practice:1,incomplete:2});
  assert.deepEqual(submissionMetrics([started,{...started,id:'live-sha:batch:project'}]),{count:1,started:1,practice:0,incomplete:2});
});
