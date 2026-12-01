import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareChapterReview, validateChapterReview, validateSavedChapterReview,chapterReviewTask} from './chapter-review.mjs';
import {makeReviewFile,readReviewFile} from './review-file.mjs';
const chapter='第一章 多出来的票根\n经理将清场记录推到林芮面前，要求她签字。她把铁盒倒在桌上，数出二十七张。售票机只记了二十六张。林芮拒绝签字，伸手拿回铁盒，决定重新核对票根。';
const outside='不可发送的其他章节与私人记录。';
const text=outside+chapter;
const scope={id:'chapter-1',start:outside.length,end:text.length};
function response(card){return {selectionKey:card.selectionKey,findings:[{evidenceId:'E1',quote:'她把铁盒倒在桌上，数出二十七张。',kind:'strength',reason:'道具数量形成可见矛盾。',suggestion:'改编设想：把票根与机器记录放在同一镜头。',uncertainty:'观众是否理解签字责任需要试看片。'}]};}

test('chapter task excludes other chapters and ties source offsets and medium to fingerprint',async()=>{
 const card=await prepareChapterReview(text,scope,'live');assert.ok(!chapterReviewTask(card).includes(outside));assert.equal(card.evidence.map(e=>e.text).join(''),chapter);
 const result=validateChapterReview(card,response(card));const item=result.findings[0];assert.equal(text.slice(item.start,item.end),item.quote);
 assert.notEqual(card.selectionKey,(await prepareChapterReview(text,scope,'aigc')).selectionKey);
 await assert.rejects(prepareChapterReview('字'.repeat(20001),{start:0,end:20001}),/20,000/);
});

test('rejects invented quotes, incorrect evidence, duplicate findings, missing fields and wrong chapter key',async()=>{
 const card=await prepareChapterReview(text,scope);
 for(const mutate of [r=>r.findings[0].quote='原文中并不存在的台词不可接受',r=>r.findings[0].evidenceId='E999',r=>r.findings.push(r.findings[0]),r=>delete r.findings[0].uncertainty,r=>r.selectionKey='0'.repeat(64),r=>r.findings[0].kind='guaranteed-hit']){
 const raw=response(card);mutate(raw);assert.throws(()=>validateChapterReview(card,raw));}
});

test('ambiguous quote locations are rejected instead of picking an arbitrary occurrence',async()=>{
 const repeated=chapter+chapter;const card=await prepareChapterReview(repeated,{start:0,end:repeated.length});assert.throws(()=>validateChapterReview(card,response(card)),/位置不唯一/);
});

test('v4 review survives archive roundtrip with original quotes and editorial decision',async()=>{
 const card=await prepareChapterReview(text,scope);const review=validateChapterReview(card,response(card),'test fixture');
 const notes=new Map([[scope.id,{modelReview:review,verdict:'keep',text:'复核票数'}]]);
 const file=await makeReviewFile(text,[scope],notes);assert.equal(file.version,4);
 const restored=await readReviewFile(JSON.stringify(file),text,[scope]);assert.deepEqual(restored.get(scope.id).modelReview,review);
 const changed=structuredClone(review);changed.findings[0].start++;await assert.rejects(validateSavedChapterReview(changed,text,scope),/位置不匹配/);
 const changedQuote=structuredClone(file);changedQuote.entries[0].modelReview.findings[0].quote='不存在于当前原稿里的连续文字';await assert.rejects(readReviewFile(JSON.stringify(changedQuote),text,[scope]),/引用/);
});
