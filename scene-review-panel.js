import {t} from './language.js';
import {makeBallot,readBallot} from './scene-ballot.mjs';

const slots=['A','B'];
const dimensionLabels={opening:['开篇异常与时限','Opening disruption or deadline'],conflict:['冲突与选择','Conflict and choice'],relation:['人物与关系','Characters and relationships'],visual:['可拍动作','Visible actions']};
const maxFileSize=16*1024;
function el(tag,cls) {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  return node;
}
function control(tag,id) {
  const node=el(tag);
  node.id='ballot-'+id;
  if(tag==='button')node.type='button';
  return node;
}
function label(input) {const node=el('label'),text=el('span');node.append(text,input);return {node,text};}
function set(node,zh,en){node.textContent=t(zh,en);}
// Textareas display CRLF and CR as LF. Preserve a map back to UTF-16 manuscript offsets.
function chapterOffsets(raw,base) {
  const positions=[base];
  for(let index=0;index<raw.length;index++){
    if(raw[index]==='\r' && raw[index+1]==='\n')index++;
    positions.push(base+index+1);
  }
  return positions;
}
export function mountSceneReview(root,{source,ballots,save,compare,adopt}) {
  const initial=()=>({viewChapter:source.chapters[0]?.id||'',chapterId:'',start:null,end:null,reason:'',abstain:false});
  const drafts={A:initial(),B:initial()},submitted={};
  for(const slot of slots)if(ballots?.[slot])submitted[slot]=readBallot(ballots[slot],source);
  let slot=submitted.A && !submitted.B?'B':'A', editing=false, busy=false, disposed=false, comparison;
  let map=[],currentChapter, feedback;
  const heading=el('header','ballot-heading'),summary=el('div'),h=el('h2'),subtitle=el('p');
  h.textContent=source.title;summary.append(h,subtitle);
  const select=control('select','slot'),slotLabel=label(select);heading.append(summary,slotLabel.node);
  const form=el('div','ballot-work');
  const reader=el('section','ballot-read'),chapter=control('select','chapter'),chapterLabel=label(chapter);
  const text=control('textarea','source');text.readOnly=true;text.spellcheck=false;
  const capture=control('button','capture'),range=control('p','range');range.setAttribute('aria-live','polite');
  reader.append(chapterLabel.node,text,capture,range);
  const decision=el('section','ballot-decision');
  const abstain=control('input','abstain');abstain.type='checkbox';const abstainLabel=label(abstain);abstainLabel.node.className='ballot-check';
  const reason=control('textarea','reason');reason.maxLength=500;reason.rows=5;const reasonLabel=label(reason);
  const saveButton=control('button','save');saveButton.className='primary';
  const cancel=control('button','cancel');
  decision.append(abstainLabel.node,reasonLabel.node,saveButton,cancel);form.append(reader,decision);
  const locked=el('div','ballot-locked'),lockedText=el('p'),revise=control('button','revise');locked.append(lockedText,revise);
  const files=el('div','ballot-files'),file=control('input','file');file.type='file';file.accept='.json,application/json';file.hidden=true;
  const importButton=control('button','import'),exportButton=control('button','export'),fileHint=el('small');
  files.append(importButton,exportButton,file,fileHint);fileHint.id='ballot-file-info';
  importButton.setAttribute('aria-describedby',fileHint.id);exportButton.setAttribute('aria-describedby',fileHint.id);
  const message=control('p','status');message.className='ballot-status';message.setAttribute('role','status');
  const revealBar=el('div','ballot-revealbar'),completed=control('p','progress'),reveal=control('button','reveal');
  revealBar.append(completed,reveal);
  const results=control('section','results');results.className='ballot-results';results.tabIndex=-1;
  root.replaceChildren(heading,form,locked,files,message,revealBar,results);
  function say(zh,en) { feedback=[zh,en];set(message,zh,en); }
  function clearMessage(){feedback=undefined;message.replaceChildren();}
  function updateControls(){
    const draft=drafts[slot],frozen=!!submitted[slot]&&!editing;
    form.hidden=frozen;locked.hidden=!frozen;
    select.disabled=busy;revise.disabled=busy;
    importButton.disabled=busy;file.disabled=busy;
    exportButton.disabled=busy||!submitted[slot];
    reason.disabled=busy;abstain.disabled=busy;
    cancel.hidden=!editing;cancel.disabled=busy;
    saveButton.disabled=busy||!draft.reason.trim()||(!draft.abstain && draft.start===null);
    capture.disabled=busy||draft.abstain||!currentChapter;
    chapter.disabled=busy||draft.abstain;
    reveal.disabled=busy||editing||!submitted.A||!submitted.B;
    for(const button of results.querySelectorAll('button'))button.disabled=busy;
    set(completed,'独立提交 '+slots.filter(s=>submitted[s]).length+' / 2','Submitted independently · '+slots.filter(s=>submitted[s]).length+' / 2');
  }
  function showRange(){
    const d=drafts[slot];
    if(d.abstain)set(range,'本票选择不试拍。','This ballot passes on the manuscript.');
    else if(d.start===null)set(range,'尚未选段','No passage selected');
    else {const ch=source.chapters.find(x=>x.id===d.chapterId);range.textContent=(ch?.title||'')+' · ['+d.start+', '+d.end+')　'+source.text.slice(d.start,d.end);}
  }
  function readChapter(){
    const d=drafts[slot];
    currentChapter=source.chapters.find(ch=>ch.id===d.viewChapter);
    const base=currentChapter?.bodyStart ?? currentChapter?.start ?? 0;
    const raw=currentChapter?source.text.slice(base,currentChapter.end):'';
    map=chapterOffsets(raw,base);text.value=raw;
    text.scrollTop=0;
    chapter.value=d.viewChapter;
    if(!d.abstain && d.start!==null && d.chapterId===d.viewChapter) {
      const left=map.indexOf(d.start),right=map.indexOf(d.end);
      if(left>=0 && right>left)text.setSelectionRange(left,right);
    }
    showRange();
  }
  function showResult(){
    results.replaceChildren();results.hidden=!comparison;
    set(reveal,comparison?'收起揭晓':'揭晓选场对照',comparison?'Hide comparison':'Reveal comparison');
    if(!comparison)return;
    const a=submitted.A,b=submitted.B;
    const heading=el('h3');
    if(source.sample){
      const sample=el('p','ballot-match');sample.textContent=t('公版样稿演练','Public-domain practice')+' · '+source.title;
      results.append(sample);
    }
    if(a.start===null && b.start===null)set(heading,'两位编辑均选择不试拍','Both editors passed');
    else if(a.start===null)set(heading,'A 选择不试拍，B 提出试拍场','A passed; B selected a scene');
    else if(b.start===null)set(heading,'A 提出试拍场，B 选择不试拍','A selected a scene; B passed');
    else if(comparison.agreement)set(heading,'两位编辑的选段在同章重叠','The selections overlap within one chapter');
    else set(heading,'两位编辑选择了不同位置','The editors selected different passages');
    results.append(heading);
    const rows=el('div','ballot-compared');
    for(const s of slots){
      const vote=submitted[s],item=el('article'),title=el('h4');
      title.textContent=t('编辑 ','Editor ')+s;item.append(title);
      if(vote.start!==null){
        const ch=source.chapters.find(x=>x.id===vote.chapterId),loc=el('small');
        loc.textContent=ch.title+' · ['+vote.start+', '+vote.end+')';item.append(loc);
        const quote=el('blockquote');quote.textContent=source.text.slice(vote.start,vote.end);item.append(quote);
        const row=comparison.rows.find(r=>r.slot===s);
        const dims=(row?.dimensions||[]).filter(id=>Object.hasOwn(dimensionLabels,id)).map(id=>t(...dimensionLabels[id]));
        const match=el('p','ballot-match');
        match.textContent=dims.length?t('重叠的规则首条引文 · ','Overlapping first rule citations · ')+dims.join(' / '):t('与四项规则的首条引文均无重叠。','No overlap with the first citation from any of the four rules.');
        item.append(match);
      }else {const pass=el('p');set(pass,'本稿不试拍','Passed on this manuscript');item.append(pass);}
      const reason=el('p','ballot-rationale');reason.textContent=t('编辑理由 · ','Editor’s rationale · ')+vote.reason;item.append(reason);
      if(adopt && vote.start!==null){
        const button=control('button','adopt-'+s);
        set(button,'采纳 '+s+' 的选段并打开采购简报','Use editor '+s+'’s passage in the acquisition brief');
        button.onclick=()=>run(async()=>{
          if(!await adopt(s,submitted))say('未采纳，请核对当前稿件和选场版本。','Passage not adopted. Check the manuscript and ballot versions.');
        },['无法采纳，请重新打开本稿并核对选场。','Could not adopt the passage. Reopen this manuscript and check the ballots.']);
        item.append(button);
      }
      rows.append(item);
    }
    results.append(rows);
    const evidence=el('details','ballot-evidence'),summary=el('summary'),list=el('dl');
    set(summary,'核对四项规则的首条原句','Check the first source passage for each rule');
    evidence.append(summary,list);
    for(const [id,names] of Object.entries(dimensionLabels)){
      const citation=comparison.citations?.find(item=>item.id===id);
      const chapter=source.chapters.find(ch=>ch.id===citation?.chapterId);
      const row=el('div'),term=el('dt'),description=el('dd');
      term.textContent=t(...names);
      if(chapter && Number.isSafeInteger(citation.start) && Number.isSafeInteger(citation.end) &&
         citation.start>=chapter.start && citation.end<=chapter.end && citation.end>citation.start){
        const locator=el('small'),quote=el('blockquote');
        locator.textContent=chapter.title+' · ['+citation.start+', '+citation.end+')';
        quote.textContent=source.text.slice(citation.start,citation.end);
        description.append(locator,quote);
      }else set(description,'本稿未定位到首条原句。','No first passage located in this manuscript.');
      row.append(term,description);list.append(row);
    }
    results.append(evidence);
  }
  function render(){
    select.replaceChildren(...slots.map(s=>new Option(t('编辑 ','Editor ')+s,s)));select.value=slot;
    set(subtitle,source.sample?'公版 / 练习稿 · 本机独立选场':'正式来稿 · 本机独立选场',source.sample?'Practice manuscript · independent local review':'Imported manuscript · independent local review');
    set(slotLabel.text,'本次记录角色','Reviewer slot');
    set(chapterLabel.text,'原文章节','Source chapter');
    chapter.replaceChildren(...source.chapters.map(ch=>new Option(ch.title,ch.id)));
    text.setAttribute('aria-label',t('原文选区','Select a source passage'));
    text.setAttribute('aria-describedby','ballot-range');
    set(capture,'采用选中原文','Use selected passage');
    set(abstainLabel.text,'本稿不选试拍场','Pass on this manuscript');
    set(reasonLabel.text,'选择或放弃的理由','Reason for selecting or passing');
    set(saveButton,'确认提交此票','Submit ballot');
    set(cancel,'取消修改','Cancel revision');
    set(lockedText,'编辑 '+slot+' 已提交。','Editor '+slot+' has submitted.');
    set(revise,'修改此票','Revise this ballot');set(importButton,'导入单人 JSON','Import one ballot');set(exportButton,'导出本票 JSON','Export this ballot');
    set(fileHint,'文件含稿件指纹、位置和编辑理由。交换文件前请核对理由中的私密内容。','Files include a manuscript fingerprint, offsets and editor comments. Check comments for private details before sharing.');
    if(feedback)set(message,...feedback);
    reason.value=drafts[slot].reason;abstain.checked=drafts[slot].abstain;
    readChapter();showResult();updateControls();
  }
  function clearComparison(){comparison=undefined;showResult();}
  select.onchange=()=>{if(busy)return;slot=select.value;editing=false;clearComparison();clearMessage();render();};
  chapter.onchange=()=>{drafts[slot].viewChapter=chapter.value;clearMessage();readChapter();updateControls();};
  capture.onclick=()=>{
    const left=text.selectionStart,right=text.selectionEnd;
    if(left===right || map[right]-map[left]>500){
      say('请在本章原文中圈选 1 至 500 个字符。','Select a passage of 1 to 500 characters in this chapter.');return;
    }
    Object.assign(drafts[slot],{chapterId:currentChapter.id,start:map[left],end:map[right]});clearMessage();showRange();updateControls();
  };
  abstain.onchange=()=>{drafts[slot].abstain=abstain.checked;clearMessage();showRange();updateControls();};
  reason.oninput=()=>{drafts[slot].reason=reason.value;clearMessage();updateControls();};
  async function store(vote) {
    const prior=submitted[slot];
    if(prior && !window.confirm(t('替换编辑 '+slot+' 已提交的选场？','Replace editor '+slot+'’s submitted ballot?')))return;
    const result=await save(vote,prior||null);
    if(disposed)return;
    if(result===false)throw new Error('save-failed');
    submitted[slot]=vote;
    drafts[slot]=initial();editing=false;clearComparison();
    say('编辑 '+slot+' 的选场已记录。','Editor '+slot+'’s ballot was recorded.');
  }
  async function run(job,errorText) {
    if(busy || disposed)return;
    busy=true;clearMessage();updateControls();
    try {await job();}
    catch(error) {if(!disposed){
      if(error?.message==='ballot-conflict')say('另一标签页已更新这张票。请先保留当前理由，再刷新页面读取最新记录。','Another tab changed this ballot. Keep a copy of your rationale, then refresh to read the latest ballot.');
      else say(...errorText);
    }}
    finally {if(!disposed){busy=false;render();}}
  }
  saveButton.onclick=()=>run(async()=>{
    const d=drafts[slot];
    const ballot=makeBallot({fingerprint:source.fingerprint,slot,chapterId:d.abstain?'':d.chapterId,start:d.abstain?null:d.start,end:d.abstain?null:d.end,reason:d.reason.trim()});
    await store(readBallot(ballot,source));
  },['未能保存，请核对选区和理由。若另一标签页刚提交，请重新打开本稿。','Could not save. Check the passage and rationale. Reopen the manuscript if another tab just submitted.']);
  revise.onclick=()=>{
    const last=submitted[slot];
    if(!last || !window.confirm(t('打开编辑 '+slot+' 的已提交意见进行修改？','Open editor '+slot+'’s submitted rationale for revision?')))return;
    clearComparison();editing=true;
    drafts[slot]={viewChapter:last.chapterId||source.chapters[0]?.id||'',chapterId:last.chapterId,start:last.start,end:last.end,reason:last.reason,abstain:last.start===null};
    render();reason.focus();
  };
  cancel.onclick=()=>{drafts[slot]=initial();editing=false;clearMessage();render();};
  importButton.onclick=()=>file.click();
  file.onchange=()=>{
    const chosen=file.files?.[0];file.value='';if(!chosen)return;
    if(chosen.size>maxFileSize){say('文件超过 16 KB。','The file exceeds 16 KB.');return;}
    run(async()=>{
      const vote=readBallot(await chosen.text(),source);
      if(disposed)return;
      if(vote.slot!==slot){say('文件角色与当前角色不同，请切换至编辑 '+vote.slot+' 再导入。','This file belongs to editor '+vote.slot+'. Switch to that slot before importing.');return;}
      if(!submitted[slot] && (drafts[slot].reason || drafts[slot].start!==null || drafts[slot].abstain) &&
         !window.confirm(t('用导入的选场替换当前未提交草稿？','Replace the unsubmitted draft with the imported ballot?')))return;
      await store(vote);
    },['导入失败，请核对稿件版本、选区和文件格式，或重新打开本稿。','Import failed. Check the manuscript, range and file format, or reopen the manuscript.']);
  };
  exportButton.onclick=()=>{
    const vote=submitted[slot];if(!vote)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(vote,null,2)],{type:'application/json'})),a=el('a');
    a.href=url;a.download='scene-ballot-'+slot+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  reveal.onclick=()=>run(async()=>{
    if(comparison){clearComparison();return;}
    if(!submitted.A || !submitted.B || editing)return;
    const value=await compare(submitted.A,submitted.B);if(disposed)return;comparison=value;
    requestAnimationFrame(()=>{if(!disposed&&!results.hidden)results.focus({preventScroll:false});});
  },['暂时无法计算对照，可重试。','Could not calculate the comparison. Please retry.']);
  document.addEventListener('desk:language',render);
  render();
  return ()=>{disposed=true;document.removeEventListener('desk:language',render);root.replaceChildren();};
}
