import assert from 'node:assert/strict';
import test from 'node:test';
import { buildScreeningBrief, screeningBriefText } from './screening-brief.mjs';
import { summarizeScreening } from './screening-intake.mjs';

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

test('unmatched citations are flagged and excluded; additional confirmed citations travel as locators',()=>{
  const invalid='第二章 [0, 3) «虚构句»';
  const extra='第一章 [0, 3) «第一章»';
  const brief=buildScreeningBrief({...saved,reason:[invalid,citation,extra].join('\n')},source);
  assert.ok(brief.citationNotice);
  assert.equal(brief.passage.excerpt,quote);
  assert.deepEqual(brief.otherLocators,['第一章 [0, 3)']);
  assert.ok(!screeningBriefText(brief).includes('虚构句'));
});
