import assert from 'node:assert/strict';
import test from 'node:test';
import { buildScreeningBrief, buildVerifiedScreeningBrief, screeningBriefText } from './screening-brief.mjs';
import { fingerprintOf, screeningPairChapters, summarizeScreening } from './screening-intake.mjs';

const source='第一章 门票\n'+'她把票根递给站长。'.repeat(16)+'\n第二章 归还\n她拒绝签字，把照片推回去。随后转身上了车。'+'脚步停住。'.repeat(12);
const quote='她拒绝签字，把照片推回去。';
const start=source.indexOf(quote);
const citation='第二章 归还 ['+start+', '+(start+quote.length)+') «'+quote+'»';
const saved={title:'回程票',revision:3,decision:'shortlist',origin:'zhihu',scope:'opening',task:'english-pilot',adaptationStatus:'unknown',
  summary:summarizeScreening(source),reason:'退回照片改变了站长的选择。\n'+citation+'\n案例参照 · 参考作品 · 观察道具在何时易手 https://example.org/other/#editorial-library/ticket'};

test('saved decision carries a verified editor citation and explicitly attached case into the current workspace',()=>{
  const brief=buildScreeningBrief(saved,source,'zh','https://demo.test/app/?old=1#screening');
  assert.equal(brief.passage.excerpt,quote);
  assert.equal(brief.passage.start,start);
  assert.equal(brief.rationale,'退回照片改变了站长的选择。');
  assert.equal(brief.cases[0].path,'#editorial-library/ticket');
  assert.match(brief.cases[0].link,/^https:\/\/demo.test\/app\//u);
  const text=screeningBriefText(brief);
  assert.equal(new URL(brief.cases[0].link).search,'');
  for(const required of ['入选复审','知乎盐言故事','开篇试读','英语试改初审','补读中段','授权','预算'])assert.ok(text.includes(required),required);
  assert.ok(!text.includes(source));
  assert.equal(text.split(quote).length-1,1);
});

test('legacy and held records identify the rule suggestion and retain unknown scope, permissions and costs',()=>{
  const brief=buildScreeningBrief({...saved,origin:undefined,scope:undefined,task:undefined,reason:'Confirm who owns the photographs.',decision:'hold'},source,'en');
  assert.equal(brief.decision,'On hold');
  assert.equal(brief.passage.label,'Passage suggested by cue rules');
  assert.equal(source.slice(brief.passage.start,brief.passage.end),brief.passage.excerpt);
  assert.ok(Array.from(brief.passage.excerpt).length<=48);
  assert.match(screeningBriefText(brief),/Source unverified[\s\S]*Scope unconfirmed[\s\S]*Reconsider after follow-up[\s\S]*production budget/u);
  assert.deepEqual(brief.cases,[]);
});

test('draft-only, missing-source and full-manuscript rationales cannot generate a brief',()=>{
  assert.throws(()=>buildScreeningBrief({...saved,decision:'pending'},source),/decision-required/u);
  assert.throws(()=>buildScreeningBrief(saved,''),/source-unavailable/u);
  assert.throws(()=>buildScreeningBrief({...saved,reason:'全文如下\n'+source},source),/rationale-contains-manuscript/u);
});

test('material requests retain the editor’s precise question and chapter in both languages',()=>{
  const record={...saved,submission:{id:'private-submission-23'},decision:'insufficient',requestPassage:'索站长接过照片之后的连续一章。',verifyQuestion:'女孩是否因被退票而换乘？'};
  for(const locale of ['zh','en']) {
    const brief=buildScreeningBrief(record,source,locale),text=screeningBriefText(brief);
    assert.equal(brief.hold,false);
    assert.equal(brief.request[0][1],record.requestPassage);
    assert.equal(brief.request[1][1],record.verifyQuestion);
    assert.equal(brief.rationale,'退回照片改变了站长的选择。');
    assert.ok(text.includes(brief.labels.heading));
    assert.ok(text.includes(record.verifyQuestion));
    assert.ok(text.includes(record.submission.id));
    const legacy=screeningBriefText(buildScreeningBrief({...record,submission:undefined},source,locale));
    assert.doesNotMatch(legacy,/投稿编号|Submission ID/u);
    assert.doesNotMatch(text,/授权费|production budget|暂缓推进/u);
  }
  for(const key of ['requestPassage','verifyQuestion']) {
    assert.throws(()=>buildScreeningBrief({...record,[key]:'   '},source),/request-required/);
    assert.throws(()=>buildScreeningBrief({...record,[key]:source},source),/contains-manuscript/);
  }
  for(const [scope,goal] of [['complete','从全稿选一场'],['opening','索取后续章节'],['excerpt','选段中具体发生的动作']]) {
    assert.ok(buildScreeningBrief({...record,scope},source).observation.includes(goal));
  }
  const held=buildScreeningBrief({...record,decision:'hold'},source);
  assert.equal(held.request,null);
  assert.ok(!screeningBriefText(held).includes(record.verifyQuestion));
});

test('unmatched citations are flagged and excluded; additional confirmed citations travel as locators',()=>{
  const invalid='第二章 [0, 3) «虚构句»';
  const extra='第一章 [0, 3) «第一章»';
  const brief=buildScreeningBrief({...saved,reason:[invalid,citation,extra].join('\n')},source);
  assert.ok(brief.citationNotice);
  assert.equal(brief.passage.excerpt,quote);
  assert.deepEqual(brief.otherLocators,['第一章 [0, 3)']);
  assert.ok(!screeningBriefText(brief).includes('虚构句'));
});

test('the author copy contains only the request, its return identifier and private handoff instructions',()=>{
  const record={...saved,decision:'insufficient',requestPassage:'请补第二章。',verifyQuestion:'是谁换了车票？',submission:{id:'SUB-23'}};
  for(const locale of ['zh','en']) {
    const brief=buildScreeningBrief(record,source,locale);
    const copy=brief.authorRequest.text;
    assert.deepEqual(copy.split('\n\n'),[
      brief.authorRequest.heading+' · '+record.title,
      (locale==='en'?'Submission ID':'投稿编号')+' · SUB-23',
      ...brief.request.map(([label,value])=>label+'\n'+value),
      locale==='en'?'Please return the additional material privately to the editor and include the submission ID above.':'请将补充材料私下交回编辑，并注明上述投稿编号。',
    ]);
    assert.ok(screeningBriefText(brief).includes(brief.rationale));
    for(const privateText of [brief.rationale,quote,brief.observation,'参考作品','https://',brief.labels.internal])assert.ok(!copy.includes(privateText),privateText);
    const legacy=buildScreeningBrief({...record,submission:undefined},source,locale).authorRequest.text;
    assert.match(legacy,locale==='en'?/privately.*manuscript title/:/私下.*书名/u);
    assert.doesNotMatch(legacy,/投稿编号|submission ID/iu);
    for(const decision of ['shortlist','hold'])assert.equal(buildScreeningBrief({...record,decision},source,locale).authorRequest,null);
  }
});

test('a v3 or missing rubric gets the same assignment and follow-up as a new screening without revising the saved decision',()=>{
  const original='她拒绝让步。她扶起孩子。'+'雪还在下。'.repeat(30);
  const summary=summarizeScreening(original);
  const record={...saved,scope:'complete',task:'vertical-live',summary,reason:'请责编复核这两处是否相关。'};
  const fresh=buildScreeningBrief(record,original);
  assert.match(fresh.action,/试拍场/u);
  for(const old of [undefined,{version:'intake-evidence-v3',sourceLength:original.length,dimensions:[],tasks:{}}]) {
    const previous={...record,summary:{...summary,rubric:old}};
    const migrated=buildScreeningBrief(previous,original);
    assert.deepEqual(migrated,fresh);
    assert.equal(previous.summary.rubric,old);
  }
});

test('the handoff prints verified editor-selected passages, judgment and missing response',async()=>{
  const [first,second]=await screeningPairChapters(source);
  const fingerprint=await fingerprintOf(source);
  const makePassage=(chapter,excerpt)=>{
    const start=source.indexOf(excerpt,chapter.start);
    return {chapterId:chapter.id,chapterFingerprint:chapter.fingerprint,start,end:start+excerpt.length};
  };
  const record={...saved,fingerprint,pairReview:{fingerprint,manualPairs:{
    'manual:15f23e60-42c8-46a1-be09-50aa0b8293df':{judgment:'unrelated',evidence:[
      makePassage(first,'她把票根递给站长。'),makePassage(second,quote)
    ]},
    'manual:e1692f81-51e1-4101-938c-9abccd25bd04':{judgment:'missing',evidence:[makePassage(second,'随后转身上了车。')]}
  }}};
  const brief=await buildVerifiedScreeningBrief(record,source,'en');
  assert.deepEqual(brief.pairedEvidence.map(({judgment,passages})=>[judgment,passages.map(spans=>spans.excerpt)]),[
    ['Different scene or unrelated',['她把票根递给站长。',quote]],
    ['Response still missing',['随后转身上了车。']]
  ]);
  const exported=screeningBriefText(brief);
  assert.match(exported,/Paired passages and editorial judgments\nSHA-256/u);
  assert.ok(exported.includes(fingerprint));
  assert.match(exported,/Different scene or unrelated[\s\S]*她把票根递给站长。[\s\S]*她拒绝签字，把照片推回去。/u);
  assert.match(exported,/Response still missing[\s\S]*Second passage still missing/u);
});
