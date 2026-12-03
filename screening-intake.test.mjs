import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeScreening, setScreeningDecision } from './screening-intake.mjs';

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
