import test from 'node:test';
import assert from 'node:assert/strict';
import {openPilotRecord,recordPilotReference,correctPilotDecision,summarizePilot,exportPilot} from './pilot-review.mjs';

function record(code, screen='advance', reference='advance', fields={}) {
  const row=openPilotRecord({code,batch:'P01',version:'v1',scope:'full story',group:'holdout',arm:'tool',verdict:screen,evidence:'ch. 1',minutes:10,...fields});
  return reference ? recordPilotReference(row,{verdict:reference,evidence:'ch. 2'}) : row;
}
test('counts only completed holdouts in the same batch and arm',()=>{
  const rows=[record('1'),record('2'),record('3'),record('4','advance','hold'),
    record('5','hold','advance'),...Array.from({length:5},(_,i)=>record('x'+i,'hold','hold')),
    record('pending','advance',null),record('partial','advance','insufficient'),record('practice','hold','hold',{group:'practice'}),
    record('manual','hold','hold',{arm:'manual'}),record('other','hold','hold',{batch:'other'})];
  const stats=summarizePilot(rows,'P01','tool');
  assert.equal(stats.enrolled,12);
  assert.equal(stats.pending,1);assert.equal(stats.insufficient,1);assert.equal(stats.paired,10);
  assert.deepEqual(stats.matrix,{tp:3,fp:1,fn:1,tn:5});
  assert.equal(stats.precision.value,3/4);assert.equal(stats.falsePositiveRate.value,1/6);assert.equal(stats.missRate.value,1/4);
  assert.deepEqual(stats.originalAgreement,{numerator:8,denominator:10,value:0.8});
  assert.equal(exportPilot(rows,'P01').records.length,14);
});
test('uses the median of measured first-read times and leaves zero denominators uncomputed',()=>{
  const rows=[record('a','hold','hold',{minutes:2}),record('b','hold',null,{minutes:9}),record('c','hold','hold',{minutes:''})];
  const stats=summarizePilot(rows,'P01','tool');
  assert.deepEqual(stats.readingMinutes,{count:2,median:5.5});
  assert.deepEqual(stats.precision,{numerator:0,denominator:0,value:null});assert.equal(stats.missRate.value,null);
  assert.equal(summarizePilot(rows,'P01','manual').readingMinutes.median,null);
  assert.throws(()=>record('d','advance',null,{minutes:'-1'}),/minutes/);
  assert.throws(()=>record('e','advance',null,{minutes:true}),/minutes/);
});
test('protects a locked reference and audits corrections without mutating the first record',()=>{
  const pending=record('a','hold','insufficient');
  const full=recordPilotReference(pending,{verdict:'advance',evidence:'ch. 3'});
  assert.equal(full.corrections[0].previous.verdict,'insufficient');
  assert.throws(()=>recordPilotReference(full,{verdict:'hold',evidence:'ch. 1'}),/locked/);
  assert.throws(()=>correctPilotDecision(full,'screen',{verdict:'advance',evidence:'ch. 1'},''),/reason/);
  const edit=correctPilotDecision(full,'screen',{verdict:'advance',evidence:'ch. 1'},'corrected from sealed notes');
  assert.equal(edit.screen.verdict,'advance');assert.equal(full.screen.verdict,'hold');
  assert.deepEqual(edit.corrections[1].previous,full.screen);
  assert.equal(edit.revision,full.revision+1);
  const corrected=summarizePilot([edit],'P01','tool');
  assert.deepEqual(corrected.originalAgreement,{numerator:0,denominator:1,value:0});
  assert.equal(corrected.matrix.tp,1);
  const correctedRef=correctPilotDecision(edit,'reference',{verdict:'insufficient',evidence:'ch. 3'},'withdrawn verdict');
  assert.equal(summarizePilot([correctedRef],'P01','tool').paired,0);
  assert.equal(summarizePilot([correctedRef],'P01','tool').originalAgreement.denominator,1);
});
