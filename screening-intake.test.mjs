import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveScreeningPairs, savedPairJudgments, screeningPairKey, setScreeningDecision, summarizeScreening } from './screening-intake.mjs';

test('the first identifiable hook keeps its original offsets across section breaks', () => {
  const text = '第一章　漫步\n' + '晚风经过田野。'.repeat(30)
    + '\n第二章　证词\n她拒绝签下赔偿书，把门口的监控交给警察。\n' + '她把登记簿放到桌上。'.repeat(35);
  const summary = summarizeScreening(text);
  assert.equal(summary.chapterIndex,1);
  assert.equal(summary.chapterId,'chapter-2');
  assert.equal(summary.chapterCount,2);
  assert.equal(summary.excerpt,text.slice(summary.start,summary.end));
  assert.match(summary.excerpt,/拒绝/u);
  assert.match(summary.signal,/冲突/u);
  assert.ok(summary.hookCount > 0);
  assert.equal(Object.hasOwn(summary,'text'),false);
});

test('sparse writing keeps bounded evidence and an open assessment', () => {
  const text = '🙂🌙'.repeat(145);
  const summary = summarizeScreening(text);
  assert.equal(summary.genre,'待判定');
  assert.equal(summary.hookCount,0);
  assert.match(summary.signal,/待编辑/u);
  assert.equal(Array.from(summary.excerpt).length,96);
  assert.equal(summary.excerpt,text.slice(summary.start,summary.end));
  assert.equal(summary.excerpt.isWellFormed(),true);
});

test('intake respects workbench length checks and editorial decision validation', () => {
  assert.throws(() => summarizeScreening('短文'));
  assert.throws(() => summarizeScreening('字'.repeat(300001)));
  for (const [decision,reason,status] of [
    ['shortlist','   ','unknown'],['hold','','unknown'],['insufficient','  ','unknown'],['picked','原因','unknown'],
    ['pending','a'.repeat(501),'unadapted'],['pending','','invented'],
  ]) assert.throws(() => setScreeningDecision('example',1,decision,reason,status));
  for(const profile of [{origin:'invented',scope:'complete'},{origin:'qidian',scope:'invented'}]){
    assert.throws(()=>setScreeningDecision('example',1,'pending','','unknown',profile),/origin or scope/);
  }
});

test('a request needs editor-entered material and a causal question',()=>{
  const profile={scope:'excerpt',origin:'other',requestPassage:'前一章',verifyQuestion:'母亲为何决定还钱？'};
  for(const key of ['requestPassage','verifyQuestion']) {
    for(const invalid of [undefined,'  ','字'.repeat(241)]) {
      assert.throws(()=>setScreeningDecision('example',1,'insufficient','可定位还钱动作','unknown',{...profile,[key]:invalid}),/章段/);
    }
  }
});


test('paired handoff identifies both exact passages and distinguishes a judgment from an untouched pair', () => {
  const first='你愿意陪我去吗？',second='我轻轻摇头：今天要照顾孩子。';
  const text='第一章 约定\n'+first+'\n'+second+'\n'+'天色渐暗，窗外的街灯已经亮了。'.repeat(12);
  const rubric=summarizeScreening(text).rubric;
  const key=screeningPairKey(rubric.sceneCandidates[0]);
  const unreviewed=resolveScreeningPairs(text,rubric,savedPairJudgments({fingerprint:'A'}));
  assert.equal(unreviewed[0].judgment,'');
  assert.deepEqual(unreviewed[0].passages.map(({start,end,excerpt})=>{
    assert.equal(excerpt,text.slice(start,end));
    return excerpt;
  }),[first,second]);
  const saved=JSON.parse(JSON.stringify({fingerprint:'A',pairReview:{fingerprint:'A',judgments:{[key]:'confirmed'}}}));
  const reviewed=resolveScreeningPairs(text,rubric,savedPairJudgments(saved));
  assert.equal(reviewed[0].judgment,'confirmed');
  assert.equal(resolveScreeningPairs(text,rubric,savedPairJudgments({...saved,fingerprint:'B'}))[0].judgment,'');
  assert.deepEqual(savedPairJudgments({}),{});
  assert.throws(()=>resolveScreeningPairs(text.replace('摇头','点头'),rubric,savedPairJudgments(saved)),/paired-evidence-invalid/);
});
