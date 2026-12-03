import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeScreening,getScreeningRubric} from './screening-intake.mjs';
import {intakeRubricVersion,planIntakeReview} from './intake-rubric.mjs';

const byId=(rubric,id)=>rubric.dimensions.find(item=>item.id===id);
const quiet='雨一直下。'.repeat(40);

test('reading checkpoints locate submitted prose at the start, middle and end across chapters',()=>{
  const text=['第一章 只剩一天','屋门始终关着。'.repeat(30),'第二章 隔壁','她向女儿追问钥匙的去处。'.repeat(30),'第三章 回来','她放下信封。'.repeat(30)].join('\r\n');
  const rubric=summarizeScreening(text).rubric;
  assert.deepEqual(rubric.samples.map(p=>[p.position,p.chapterIndex]),[['first',0],['middle',1],['last',2]]);
  for(const q of rubric.samples)assert.equal(text.slice(q.start,q.end),q.excerpt);
  const long='🙂'.repeat(700)+' '.repeat(900);
  for(const q of summarizeScreening(long).rubric.samples) {
    assert.ok(q.start<q.end && q.excerpt.trim()===q.excerpt && q.excerpt.isWellFormed());
  }
});

test('editor-declared scope and locatable evidence change the next reading step independently of source and popularity',()=>{
  const rubric=summarizeScreening('她拒绝签字。她推开房门。'+quiet).rubric;
  assert.match(planIntakeReview(rubric,'complete','悬疑').title[0],/试拍场/u);
  assert.match(planIntakeReview(rubric,'opening','悬疑').title[0],/补读/u);
  assert.match(planIntakeReview(rubric,'installment','悬疑').reason[0],/进度/u);
  assert.match(planIntakeReview(rubric,'excerpt','现实').reason[0],/前/u);
  assert.match(planIntakeReview(rubric,undefined,'待判定').title[0],/范围/u);
  assert.match(planIntakeReview(summarizeScreening(quiet).rubric,'complete','现实').title[0],/通读/u);
  assert.notDeepEqual(planIntakeReview(rubric,'complete','悬疑').genreQuestion,planIntakeReview(rubric,'complete','现实').genreQuestion);
});

test('the queue carries bilingual observations, exact original spans and separate buyer follow-ups', async()=>{
  const text='第一章　开门\r\n🙂只剩十分钟。母亲把钥匙交给女儿。她拒绝交出账本。'+quiet+'\r\n第二章　车站\r\n她撕开信封。';
  const summary=summarizeScreening(text);
  assert.equal(await getScreeningRubric({summary}),summary.rubric);
  assert.equal(summary.rubric.version,intakeRubricVersion);
  assert.equal(summary.rubric.sourceLength,text.length);
  assert.deepEqual(summary.rubric.dimensions.map(d=>d.id),['opening','conflict','relation','visual']);
  for(const dim of summary.rubric.dimensions){
    assert.equal(dim.state,'cue',dim.id);
    const q=dim.evidence[0];
    assert.equal(q.excerpt,text.slice(q.start,q.end));
    assert.ok(q.excerpt.isWellFormed());
    assert.equal(q.chapterId,'chapter-'+(q.chapterIndex+1));
    assert.ok(dim.gap && dim.gapEn && dim.observationEn);
  }
  assert.notDeepEqual(summary.rubric.tasks['vertical-live'],summary.rubric.tasks['english-pilot']);
  assert.ok(!Object.hasOwn(summary.rubric,'score') && !Object.hasOwn(summary.rubric,'probability'));
});

test('the first 300 non-whitespace codepoints skip headings, cross chapters, and stop at the exact cutoff',()=>{
  const before='第一章 拒绝签字\n'+'🌙 '.repeat(295)+'\n第二章 撕开信封\n';
  const rubric=summarizeScreening(before+'只剩三分钟。'+quiet).rubric;
  const q=byId(rubric,'opening').evidence[0];
  assert.equal(q.chapterId,'chapter-2');
  assert.equal(q.excerpt,'只剩三分钟');
  assert.equal(q.truncated,true);
  assert.equal(q.excerpt,(before+'只剩三分钟。'+quiet).slice(q.start,q.end));
  const late=summarizeScreening('第一章 拒绝\n'+'🌙 '.repeat(300)+'她拒绝签字。'+quiet).rubric;
  assert.equal(byId(late,'opening').state,'needs-reading');
  assert.equal(byId(late,'conflict').state,'cue');
});

test('negated and hypothetical events, headings and lone relationship labels do not become observed evidence',()=>{
  const text='第一章 拒绝签字\n她没有拒绝签字。她未拒绝。她不肯拒绝。如果母亲拿起钥匙，她会出门。那是我母亲。'+quiet;
  const rubric=summarizeScreening(text).rubric;
  for(const dim of rubric.dimensions) {
    assert.equal(dim.state,'needs-reading',dim.id);
    assert.deepEqual(dim.evidence,[]);
  }
});

test('a long paragraph yields a bounded quote at the actual occurrence, without cutting a surrogate pair',()=>{
  const text='🌙'.repeat(140)+'她推开房门。'+'这是一条很长的路。'.repeat(50);
  const q=byId(summarizeScreening(text).rubric,'visual').evidence[0];
  assert.ok(q.truncated);
  assert.match(q.excerpt,/推开房门/u);
  assert.equal(q.excerpt,text.slice(q.start,q.end));
  assert.ok(q.excerpt.isWellFormed());
});

test('visible handling of money needs an affirmative action and a physical object',()=>{
  for(const line of ['他从破衣袋里摸出四文大钱，放在我手里。','她从衣袋里摸出钱包。']) {
    const dim=byId(summarizeScreening(line+quiet).rubric,'visual');
    assert.equal(dim.evidence[0].excerpt,line);
  }
  for(const line of ['他没有从口袋里摸出硬币。','他从衣袋里摸出一点门道。','如果她摸出钱包，就冒着被发现的风险。']) {
    assert.equal(byId(summarizeScreening(line+quiet).rubric,'visual').state,'needs-reading');
  }
});

test('visual evidence belongs to an affirmed verb and its nearby prop in either word order',()=>{
  for (const line of ['门锁差点被打开。','信封不曾被拆开。','她拒绝拿起钥匙。','她拿起勇气想要推开房门。','如果他拿起钥匙，却没有推开房门。']) {
    assert.equal(byId(summarizeScreening(line+quiet).rubric,'visual').state,'needs-reading',line);
  }
  for (const line of ['她没拿起钥匙却推开房门。','房门被她推开。','她没有犹豫就推开房门。']) {
    const q=byId(summarizeScreening(line+quiet).rubric,'visual').evidence[0];
    assert.equal(q.excerpt,line);
    assert.equal((line+quiet).slice(q.start,q.end),line);
  }
});

test('relationship evidence requires two local character references near the exchange',()=>{
  for (const line of ['母亲在院子里晒太阳，远处有人拒绝签字。','母亲拒绝签字。','我的母亲拒绝签字。','我母亲拒绝签字。','母亲先签字，又向女儿借钱。']) {
    assert.equal(byId(summarizeScreening(line+quiet).rubric,'relation').state,'needs-reading',line);
  }
  for (const line of ['母亲把钥匙交给女儿。','她向母亲借钱。','母亲先签字，她又向女儿借钱。']) {
    const q=byId(summarizeScreening(line+quiet).rubric,'relation').evidence[0];
    assert.equal(q.excerpt,line);
    assert.equal((line+quiet).slice(q.start,q.end),line);
  }
});

test('a physical change of route and aid to a person retain the exact source sentence',()=>{
  for(const line of [
    '司机在路口改走小巷。','她停下脚步，提着行李折返回岔路口。',
    '车夫扶住老人。','她把伤员扶了起来。','她搀扶着他的胳膊向前走。','路人接住了孩子。'
  ]) {
    const source=quiet+'\n'+line;
    const rubric=summarizeScreening(source).rubric;
    const cue=byId(rubric,'visual').evidence[0];
    assert.equal(cue?.excerpt,line,line);
    assert.equal(source.slice(cue.start,cue.end),line);
    assert.equal(byId(rubric,'conflict').state,'needs-reading');
    assert.match(planIntakeReview(rubric,'complete','现实').title[0],/通读/u);
  }
});

test('a possible action, figurative route, object on its own or a static description cannot supply a visual cue',()=>{
  for(const line of [
    '她没有扶起老人。','她打算明早改走小路。','假设桥头有人，她便搀扶伤员。','她若要改道去小巷，还得等天亮。',
    '她仿佛扶住了老人。','她折返回人生的岔路口。','她改走小路的计划刚提出来。','她扶住我的梦想。',
    '路口的箭头折返回巷口。','一张扶起老人的照片挂在墙上。','她的影子折返回小路。',
    '她站定，风折返回小路。','老人身旁有一扇打开的房门。','她可能会推开房门。','她接住老人递来的花。','她把老人留下的雕像扶了起来。'
  ]) assert.equal(byId(summarizeScreening(line+quiet).rubric,'visual').state,'needs-reading',line);
});

test('questions do not assert an event while an action before the quoted question stays locatable',()=>{
  for(const line of ['可是父亲逼你入宫选秀？','父亲逼你入宫，是真的吗？','你拒绝母亲了吗？','她是否拒绝签字。','你推开房门了吗？']) {
    const rubric=summarizeScreening(line+quiet).rubric;
    for(const dimension of rubric.dimensions)assert.equal(dimension.state,'needs-reading',line+' '+dimension.id);
  }
  const rubric=summarizeScreening('她推开房门，问：你拒绝签字了吗？'+quiet).rubric;
  assert.equal(byId(rubric,'visual').state,'cue');
  assert.equal(byId(rubric,'conflict').state,'needs-reading');
});

test('a nearby addressed question and an affirmed response produce two exact spans but no confirmed conflict',()=>{
  const first='你愿意陪我去吗？',second='我轻轻摇头：今天要照顾孩子。';
  const text='第一章 约定\r\n🙂'+first+'\r\n'+second+'\r\n'+quiet;
  const rubric=summarizeScreening(text).rubric;
  const [candidate]=rubric.sceneCandidates;
  assert.equal(rubric.sceneCandidates.length,1);
  assert.equal(candidate.kind,'request-response');
  assert.equal(candidate.state,'needs-confirmation');
  assert.deepEqual(candidate.evidence.map(e=>e.excerpt),['🙂'+first,second]);
  for(const evidence of candidate.evidence) {
    assert.equal(evidence.excerpt,text.slice(evidence.start,evidence.end));
    assert.ok(evidence.excerpt.isWellFormed());
    assert.equal(evidence.chapterId,'chapter-1');
  }
  assert.ok(candidate.title && candidate.titleEn && candidate.questionEn);
  assert.match(candidate.question,/普通问答.*不等于/u);
  assert.match(candidate.question,/选择范围或行动责任/u);
  assert.equal(byId(rubric,'conflict').state,'needs-reading');
  assert.equal(byId(rubric,'relation').state,'needs-reading');
  assert.match(planIntakeReview(rubric,'complete','现实').title[0],/通读/u);
});

test('the candidate window connects a short delayed response without crossing chapters, scenes, or long gaps',()=>{
  const question='母亲请求女儿帮忙。',response='女儿摇头，收回手里的钥匙。';
  const near=[question,'窗户还开着。','雨水敲着屋檐。',response,quiet].join('\n');
  assert.equal(summarizeScreening(near).rubric.sceneCandidates.length,1);
  const sources=[
    ['第一章 门口',question,'第二章 车站',response,quiet].join('\n'),
    [question,'第二天，院子里下起雨。',response,quiet].join('\n'),
    [question,'03',response,quiet].join('\n'),
    [question,'天亮了。','屋外有风。','门还开着。','雨落下来。',response,quiet].join('\n'),
    [question,'风'.repeat(361)+'。',response,quiet].join('\n'),
    question+'窗外下雨。屋里亮灯。夜还很长。钟响了。'+response+quiet
  ];
  for(const text of sources)assert.deepEqual(summarizeScreening(text).rubric.sceneCandidates,[],text.slice(0,80));
});

test('scene candidates reject rhetorical, hypothetical, denied, self-directed and wrong-party links',()=>{
  const pairs=[
    ['难道你真的愿意去吗？','我点头。'],
    ['谁说我要你的钱？','我摇头。'],
    ['她自问：你真的要走吗？','我点头。'],
    ['如果母亲向女儿求助。','女儿点头。'],
    ['母亲没有向女儿求助。','女儿点头。'],
    ['母亲拒绝向女儿求助。','女儿点头。'],
    ['母亲想向女儿求助。','女儿点头。'],
    ['母亲请求女儿帮忙。','女儿没有点头。'],
    ['母亲请求女儿帮忙。','女儿仿佛点头了。'],
    ['母亲请求女儿帮忙。','女儿若是点头，事情就好办了。'],
    ['母亲请求女儿帮忙。','父亲点头。'],
    ['母亲请求女儿帮忙。','母亲点头。'],
    ['母亲请求女儿帮忙。','女儿的照片笑了。'],
    ['你愿意去吗？','她们的照片笑了。'],
    ['母亲请求女儿帮忙。','女儿站定，风笑了起来。'],
    ['母亲请求女儿帮忙。','女儿询问父亲：你愿意去吗？\n父亲点头。']
  ];
  for(const [first,second] of pairs) {
    const text=[first,second,quiet].join('\n');
    const candidates=summarizeScreening(text).rubric.sceneCandidates;
    assert.ok(!candidates.some(candidate=>candidate.evidence[0].excerpt===first),first+' / '+second);
  }
});

test('candidate hints retain unknown outcomes and a small source-ordered limit',()=>{
  const text=Array.from({length:5},(_,i)=>`你愿意第${i+1}次再来吗？\n我摇头，放下钥匙。`).join('\n')+'\n'+quiet;
  const rubric=summarizeScreening(text).rubric;
  assert.equal(rubric.sceneCandidates.length,3);
  for(const candidate of rubric.sceneCandidates) {
    assert.equal(candidate.state,'needs-confirmation');
    assert.ok(!Object.hasOwn(candidate,'score') && !Object.hasOwn(candidate,'confirmed') && !Object.hasOwn(candidate,'consequence'));
  }
  assert.ok(rubric.sceneCandidates[0].evidence[0].start<rubric.sceneCandidates[1].evidence[0].start);
  assert.deepEqual(summarizeScreening('我问风愿不愿意回来。\n一片树叶落下。'+quiet).rubric.sceneCandidates,[]);
});
