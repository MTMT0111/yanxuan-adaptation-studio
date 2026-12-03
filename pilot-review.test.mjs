import test from 'node:test';
import assert from 'node:assert/strict';
import {openPilotRecord,recordPilotReference,completePilotScreen,correctPilotDecision,summarizePilot,exportPilot} from './pilot-review.mjs';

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
  assert.equal(summarizePilot([correctedRef],'P01','tool').originalAgreement.denominator,0);
});
test('separates missing reads and insufficient evidence on either side without counting false negatives',()=>{
  const rows=[record('pending','advance',null),record('screen-and-pending','insufficient',null),
    record('screen','insufficient','advance'),record('reference','advance','insufficient'),
    record('both','insufficient','insufficient'),record('clear','hold','advance')];
  const stats=summarizePilot(rows,'P01','tool');
  assert.equal(stats.enrolled,6);
  assert.equal(stats.pending,2);
  assert.equal(stats.screenInsufficient,3);
  assert.equal(stats.referenceInsufficient,2);
  assert.equal(stats.insufficient,4);
  assert.equal(stats.paired,1);
  assert.deepEqual(stats.matrix,{tp:0,fp:0,fn:1,tn:0});
  assert.deepEqual(stats.originalAgreement,{numerator:0,denominator:1,value:0});
  assert.deepEqual(exportPilot(rows,'P01').holdout.tool,stats);
});
test('supports both readers supplying evidence, preserves the first-read clock and exports the sealed entries',()=>{
  const initial=record('both','insufficient','insufficient',{minutes:6});
  const supplied={verdict:'hold',evidence:'P6: the actor leaves before a response'};
  assert.throws(()=>completePilotScreen(initial,{...supplied,verdict:'insufficient'}),/verdict/);
  assert.throws(()=>completePilotScreen(initial,{...supplied,evidence:' '}),/evidence/);
  assert.throws(()=>completePilotScreen(initial,{...supplied,scope:'new chapter'}),/different-material/);
  assert.throws(()=>recordPilotReference(initial,{...supplied,version:'v2'}),/different-material/);
  const first=completePilotScreen(initial,supplied,'T1');
  assert.equal(first.screen.minutes,6);
  assert.deepEqual(first.corrections[0],{stage:'screen',reason:'completed-screen',previous:initial.screen,at:'T1'});
  assert.equal(initial.corrections.length,0);
  assert.equal(summarizePilot([first],'P01','tool').originalAgreement.denominator,0);
  assert.throws(()=>completePilotScreen(first,supplied),/locked/);
  const paired=recordPilotReference(first,supplied,'T2');
  const corrected=correctPilotDecision(paired,'screen',{...supplied,verdict:'advance',minutes:6},'checked sealed entry','T3');
  const exported=exportPilot([corrected],'P01');
  assert.equal(exported.records[0].corrections[1].previous.verdict,'insufficient');
  assert.equal(exported.records[0].corrections[2].previous.verdict,'hold');
  assert.equal(exported.holdout.tool.originalAgreement.value,1);
  assert.equal(exported.holdout.tool.matrix.fp,1);
  const withdrawn=correctPilotDecision(corrected,'screen',{...supplied,verdict:'insufficient',minutes:6},'sealed entry pending','T4');
  const stats=summarizePilot([withdrawn],'P01','tool');
  assert.equal(stats.paired,0);
  assert.equal(stats.screenInsufficient,1);
  assert.equal(stats.originalAgreement.denominator,0);
});
