import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compareBallots,makeBallot,readBallot} from './scene-ballot.mjs';

const text='一盏灯🌙照亮了收据。\n  \n她撕开信封。';
const split=text.indexOf('她');
const fingerprint=createHash('sha256').update(text).digest('hex');
const context={fingerprint,text,chapters:[{id:'chapter-1',start:0,end:split},{id:'chapter-2',start:split,end:text.length}]};
const input={fingerprint,slot:'A',chapterId:'chapter-1',start:0,end:6,reason:'  看主角先发现了什么。  '};
const ballot=(overrides={})=>makeBallot({...input,...overrides});
const abstain=slot=>ballot({slot,chapterId:'',start:null,end:null,reason:'没有选到可独立拍摄的一段。'});
const rubric={dimensions:[
  {id:'visual',state:'cue',evidence:[{chapterId:'chapter-1',start:6,end:8},{chapterId:'chapter-1',start:0,end:2}]},
  {id:'relation',state:'needs-reading',evidence:[]},
  {id:'conflict',state:'cue',evidence:[{chapterId:'chapter-2',start:split,end:text.length}]}
]};

test('a portable ballot contains only seven declared fields and resolves against the original manuscript',()=>{
  const a=ballot();
  assert.deepEqual(Object.keys(a),['version','fingerprint','slot','chapterId','start','end','reason']);
  assert.equal(a.reason,'看主角先发现了什么。');
  assert.equal(a.version,'scene-ballot-v1');
  assert.ok(!JSON.stringify(a).includes(text.slice(0,6)));
  assert.deepEqual(readBallot('\uFEFF'+JSON.stringify(a),context),a);
  assert.deepEqual(readBallot(abstain('B'),context),abstain('B'));
});

test('unknown or wrong versions, fields, slots, empty reasons and source mismatches are rejected',()=>{
  const a=ballot();
  for (const changes of [{version:'v1'}, {version:1}, {version:null}, {slot:'C'}, {fingerprint:'F'.repeat(64)},
    {fingerprint:'b'.repeat(64)}, {reason:'\u200b '}, {reason:'A'.repeat(501)}, {reason:'\uD800'}, {text}, {excerpt:'一盏灯'}]){
    assert.throws(()=>readBallot({...a,...changes},context));
  }
  const {reason,...missing}=a;
  assert.throws(()=>readBallot(missing,context));
  assert.throws(()=>readBallot('{"v":',context));
  assert.throws(()=>readBallot(' '.repeat(16400),context));
  assert.throws(()=>makeBallot({...input,text}));
});

test('abstention and selected spans cannot be mixed, cross chapters, split emoji, or select only whitespace',()=>{
  const a=ballot();
  const moon=text.indexOf('🌙');
  for (const changes of [{start:-1},{start:1.5},{start:'0'},{end:0},{end:501},{start:null},{end:null},
    {chapterId:'',start:0,end:2},{chapterId:'chapter-404'},{start:split-1,end:split+1},
    {start:moon+1,end:moon+2},{start:moon,end:moon+1},{start:split-3,end:split},{end:text.length+1}]){
    assert.throws(()=>readBallot({...a,...changes},context),/ballot-range/);
  }
  assert.equal(readBallot({...a,start:moon,end:moon+2},context).end,moon+2);
  const long='字'.repeat(501);
  const fp=createHash('sha256').update(long).digest('hex');
  assert.equal(readBallot({...a,fingerprint:fp,start:0,end:500},{fingerprint:fp,text:long,chapters:[{id:'chapter-1',start:0,end:501}]}).end,500);
});

test('coincident characters, chapter identity and only the first source cue determine overlap',()=>{
  const a=ballot(), b=ballot({slot:'B',start:5,end:8});
  assert.deepEqual(compareBallots(b,a,rubric),{agreement:true,rows:[
    {slot:'A',hit:false,dimensions:[]},{slot:'B',hit:true,dimensions:['visual']}
  ]});
  assert.equal(compareBallots(a,ballot({slot:'B',start:6,end:8}),rubric).agreement,false);
  const next=ballot({slot:'B',chapterId:'chapter-2',start:split,end:text.length});
  assert.deepEqual(compareBallots(a,next,rubric).rows[1].dimensions,['conflict']);
  assert.equal(compareBallots(a,next,rubric).agreement,false);
  assert.throws(()=>compareBallots(a,a,rubric),/ballot-slot/);
  assert.throws(()=>compareBallots(a,{...b,fingerprint:'c'.repeat(64)},rubric),/ballot-fingerprint/);
});

test('two abstentions select no passage and cannot inflate normative or editorial agreement',()=>{
  const a=abstain('A'), b=abstain('B');
  assert.deepEqual(compareBallots(a,b,rubric),{agreement:false,rows:[
    {slot:'A',hit:false,dimensions:[]},{slot:'B',hit:false,dimensions:[]}
  ]});
  assert.equal(compareBallots(ballot(),b,rubric).agreement,false);
});
