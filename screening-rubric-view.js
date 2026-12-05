import {t} from './language.js';
import {intakeTasks as taskLabels,planIntakeReview} from './intake-rubric.mjs';
import {scenePairJudgments,screeningPairKey} from './screening-intake.mjs';

const votePrefix='story-diagnosis.rubric-votes.';
const choices={accepted:['接受线索','Accept cue'],falsePositive:['误报','False positive'],missed:['确认漏检','Missed cue'],unresolved:['待补证','Evidence pending']};
const dimensions=['opening','conflict','relation','visual'];
export function calibrationReport(candidates) {
  const allowed=new Set(candidates.map(c=>c.fingerprint)), groups=new Map();
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith(votePrefix))continue;
    const [fingerprint,version,task,dimension]=key.slice(votePrefix.length).split('/');
    const verdict=localStorage.getItem(key);
    if(!allowed.has(fingerprint)||!/^intake-evidence-v\d+$/.test(version)||!Object.hasOwn(taskLabels,task)||!dimensions.includes(dimension)||!Object.hasOwn(choices,verdict))continue;
    const group=[version,task,dimension,verdict].join('/');
    const prior=groups.get(group);
    if(prior)prior.count++;
    else groups.set(group,{version,task,dimension,verdict,count:1});
  }
  return {scope:'local-imported-manuscripts',counts:[...groups.values()].sort((a,b)=>[a.version,a.task,a.dimension,a.verdict].join().localeCompare([b.version,b.task,b.dimension,b.verdict].join()))};
}
function node(tag,text,className) {
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(className)el.className=className;
  return el;
}
function action(copy,onClick) {
  const btn=node('button',copy,'rubric-action');
  btn.type='button';btn.onclick=onClick;
  return btn;
}
function positionMarker(first,total) {
  if(!Number.isSafeInteger(total)||total<=0||!first||!Number.isInteger(first.start)||first.start<0||first.start>=total)return;
  const percent=Math.round(100*first.start/total);
  const marker=node('span','','rubric-position');
  const label=t('首条 '+percent+'%','First '+percent+'%');
  marker.title=t('首条引文起点约在全文的 '+percent+'% 处。','The first excerpt starts about '+percent+'% through the manuscript.');
  const track=node('span','','rubric-track');
  track.setAttribute('aria-hidden','true');
  const point=node('i');point.style.left=100*first.start/total+'%';track.append(point);
  const value=node('span',label);
  value.setAttribute('aria-hidden','true');
  marker.setAttribute('role','img');marker.setAttribute('aria-label',marker.title);
  marker.append(track,value);
  return marker;
}
export function mountRubric(root,{openEvidence,citeEvidence,onTaskChange,pairJudgment,onPairJudgment,isLocked,preview=false}) {
  let rubric,task='vertical-live',scope='unknown',genre='',openIds=new Set(),feedback='',loading='idle',record,fingerprint,readingOpen=false,pairedOpen=false;
  function render() {
    root.replaceChildren();
    if(!rubric) {
      const msg=loading==='failed'?t('暂时无法读取评审依据。','Could not read the screening evidence.'):
        loading==='loading'?t('正在核对原文…','Checking the source text…'):'';
      if(msg)root.append(node('p',msg));
      return;
    }
    const head=node('header','','rubric-head');
    head.append(node('h3',t('改编证据初评','Adaptation evidence review')));
    const select=node('select');
    select.disabled=Boolean(isLocked?.());
    select.setAttribute('aria-label',t('初审任务','Screening task'));
    for(const [id,labels] of Object.entries(taskLabels))select.add(new Option(t(...labels),id));
    select.value=task;
    select.onchange=()=>{task=select.value;onTaskChange?.(task);render();root.querySelector('select').focus({preventScroll:true});};
    head.append(select);
    const checks=node('ul','','rubric-checks');
    checks.setAttribute('aria-label',t('本次待复核','Checks for this task'));
    for(const item of rubric.tasks[task]||[])checks.append(node('li',t(item.text,item.en)));
    root.append(head,checks);
    const plan=planIntakeReview(rubric,scope,genre);
    const handoff=node('section','','rubric-handoff');
    handoff.append(node('small',t('建议的下一步','Suggested next read')),node('h4',t(...plan.title)),node('p',t(...plan.reason)));
    const samples=node('details','','rubric-samples');
    samples.open=readingOpen;
    samples.ontoggle=()=>{if(samples.isConnected)readingOpen=samples.open;};
    samples.append(node('summary',t('取样位置与题材复核','Sample locations and genre check')),node('p',t(...plan.genreQuestion)));
    const positions={first:['稿首','Start'],middle:['稿中','Middle'],last:['稿末','End']};
    const points=node('ul');
    for(const evidence of rubric.samples || []){
      const row=node('li');
      const jump=action(t(...positions[evidence.position])+' · '+evidence.chapterTitle,()=>openEvidence(evidence));
      row.append(jump,node('span',evidence.excerpt));
      if(citeEvidence)row.append(action(t('引用该段到判断依据','Cite passage in rationale'),()=>{
        feedback=citeEvidence(evidence);root.querySelector('.rubric-feedback').textContent=feedback;
      }));
      points.append(row);
    }
    samples.append(points,node('small',t('取样覆盖本次导入的正文。请回读开篇让观众期待的结果，再找一次回应这份期待的行为，核对两处原句。','Sample positions refer to the supplied text. Locate what the opening promises viewers, then find a later action that answers that promise. Cite both passages.')));
    handoff.append(samples);root.append(handoff);
    const pairs=rubric.sceneCandidates || [];
    const paired=node('details','','rubric-paired');
    paired.open=pairedOpen;
    paired.ontoggle=()=>{if(paired.isConnected)pairedOpen=paired.open;};
    paired.append(node('summary',t('连读人物的请求与回应','Read requests and responses together')+(pairs.length?' · '+pairs.length:t(' · 手工核对',' · Manual check'))));
    paired.append(node('p',t('先找到说话或行动，再找对方的回应。以下邻近片段只供复核，请确认同场关系；未出现回应时，记下需要补读的段落。','Find an utterance or action and the other person’s response. Nearby passages are prompts for verification: check that they belong to the same exchange. If a response is missing, record the passage to request.')));
    const checksList=node('ol','','rubric-pair-checks');
    for(const copy of [
      ['谁被点名、分配责任或要求作选择？写出拒绝与接受各会影响什么。','Who is addressed, given responsibility or asked to choose? Identify what accepting or refusing would affect.'],
      ['谁已付出钱、时间或行动自由？区分已付的代价、口头承诺与尚未兑现的帮助。','Who has paid money, time or freedom of action? Separate a paid cost, a verbal promise and help not yet delivered.'],
      ['前后谁能决定什么？分别标明时间和场景，保留受影响者尚未作出的回应。','Who can decide what before and after? Mark each time and setting, including responses that have not yet appeared.']
    ])checksList.append(node('li',t(...copy)));
    paired.append(checksList);
    if(!pairs.length)paired.append(node('p',t('未找到可自动成对的片段。仍需通读上述三项，不能据此暂缓稿件。','No pair was located automatically. Review the three checks manually before deciding on the manuscript.'),'rubric-gap'));
    for(const [index,pair] of pairs.entries()) {
      const pairBox=node('section','','rubric-pair');
      pairBox.append(node('h4',t(pair.title,pair.titleEn)),node('p',t(pair.question,pair.questionEn)));
      const passages=node('div','','rubric-pair-passages');
      for(const [index,evidence] of pair.evidence.entries()) {
        const figure=node('figure','','rubric-citation');
        figure.append(node('figcaption',t(index===0?'先读':'再核对',index===0?'Read first':'Then verify')+' · '+evidence.chapterTitle+' · ['+evidence.start+', '+evidence.end+')'),node('blockquote',evidence.excerpt));
        const controls=node('div','','rubric-actions');
        controls.append(action(t('定位原文','Open source passage'),()=>openEvidence(evidence)));
        if(citeEvidence)controls.append(action(t('引用到判断依据','Cite in rationale'),()=>{
          feedback=citeEvidence(evidence);
          root.querySelector('.rubric-feedback').textContent=feedback;
        }));
        figure.append(controls);passages.append(figure);
      }
      pairBox.append(passages);
      if (onPairJudgment) {
        const key=screeningPairKey(pair);
        const label=node('label','','rubric-vote'),judgment=node('select');
        judgment.dataset.pairJudgment=key;
        judgment.add(new Option(t('尚未判断','Not yet reviewed'),''));
        for (const [value,copy] of Object.entries(scenePairJudgments)) judgment.add(new Option(t(...copy),value));
        judgment.value=pairJudgment(key);
        judgment.disabled=Boolean(isLocked?.());
        judgment.onchange=()=>onPairJudgment(key,judgment.value);
        label.append(node('span',t('第 '+(index+1)+' 组编辑判断','Editorial judgment for pair '+(index+1))),judgment);
        pairBox.append(label);
      }
      paired.append(pairBox);
    }
    root.append(paired);
    for(const dim of rubric.dimensions) {
      const group=node('details','','rubric-dimension');
      group.dataset.dimension=dim.id;
      group.open=openIds.has(dim.id);
      group.ontoggle=()=>{if(group.isConnected){if(group.open)openIds.add(dim.id);else openIds.delete(dim.id);}};
      const title=node('summary');
      const partialStart=dim.id==='opening' && ['excerpt','unknown','installment'].includes(scope);
      title.append(node('strong',partialStart?t('来稿起始段的异常与时限','Disruption at the start of this file'):t(dim.label,dim.labelEn)));
      const position=positionMarker(dim.evidence?.[0],rubric.sourceLength);
      if(position)title.append(position);
      else title.append(node('small',t('待连读','Needs close reading')));
      group.append(title,node('p',partialStart
        ?t('本项检查文件开头 300 个非空白正文字符。请核实它在原作中的位置。','This checks the first 300 non-space body characters of the uploaded file. Verify where it sits in the original.')
        :t(dim.observation,dim.observationEn)));
      for(const evidence of dim.evidence || []) {
        const figure=node('figure','','rubric-citation');
        const caption=node('figcaption',evidence.chapterTitle+' · ['+evidence.start+', '+evidence.end+')'+(evidence.truncated?t(' · 节选',' · excerpt'):''));
        const controls=node('div','','rubric-actions');
        controls.append(action(preview?t('看样稿上下文','Read sample context'):t('定位原文','Open source passage'),()=>openEvidence(evidence)));
        if(citeEvidence)controls.append(action(t('引用到判断依据','Cite in rationale'),()=>{
          const result=citeEvidence(evidence);
          feedback=result;
          root.querySelector('.rubric-feedback').textContent=result;
        }));
        figure.append(node('blockquote',evidence.excerpt),caption,controls);group.append(figure);
      }
      const gap=node('p','','rubric-gap');
      gap.append(node('strong',t('需编辑判断','Editorial check')),document.createTextNode('　'+t(dim.gap,dim.gapEn)));
      group.append(gap);
      if(!preview && /^[0-9a-f]{64}$/u.test(fingerprint || '') ) {
        const row=node('label','','rubric-vote'),vote=node('select'),note=node('small');
        note.setAttribute('role','status');vote.add(new Option(t('未标记','Unmarked'),''));
        for(const id of dim.state==='cue'?['accepted','falsePositive']:['missed','unresolved'])vote.add(new Option(t(...choices[id]),id));
        const key=votePrefix+[fingerprint,rubric.version,task,dim.id].join('/');
        let last='';
        try {last=localStorage.getItem(key)||'';vote.value=last;}
        catch {vote.disabled=true;note.textContent=t('浏览器存储不可用。','Browser storage is unavailable.');}
        vote.onchange=()=>{
          try {
            if(vote.value)localStorage.setItem(key,vote.value);
            else localStorage.removeItem(key);
            last=vote.value;note.textContent=t('已在本机保存','Saved locally');
          } catch {vote.value=last;note.textContent=t('未能保存，可重试。','Could not save. Try again.');}
        };
        row.append(node('span',t('校准这项判断','Calibrate this finding')),vote,note);group.append(row);
      }
      root.append(group);
    }
    const status=node('p',feedback,'rubric-feedback');
    status.setAttribute('role','status');root.append(status);
  }
  document.addEventListener('desk:language',()=>{feedback='';render();});
  if(!preview)window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith(votePrefix))render();});
  return {
    setProfile(nextScope,nextGenre,nextTask=task) {
      if(nextScope===scope && nextGenre===genre && nextTask===task)return;
      scope=nextScope;genre=nextGenre;task=nextTask;
      if(rubric)render();
    },
    syncPairJudgments() {
      for (const judgment of root.querySelectorAll('select[data-pair-judgment]')) {
        judgment.value=pairJudgment(judgment.dataset.pairJudgment);
        judgment.disabled=Boolean(isLocked?.());
      }
    },
    set(data,id,sourceFingerprint) {
      if(record!==id) {
        const first=data?.dimensions?.find(d=>d.evidence.length) || data?.dimensions?.[0];
        openIds=new Set(first?[first.id]:[]);feedback='';readingOpen=false;pairedOpen=false;
      }
      record=id;fingerprint=sourceFingerprint;loading='idle';rubric=data;render();
    },
    pending(){rubric=undefined;loading='loading';render();},
    failed(){rubric=undefined;loading='failed';render();}
  };
}
