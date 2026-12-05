import { t } from './language.js';
import { buildVerifiedScreeningBrief, screeningBriefText } from './screening-brief.mjs';

function element(tag,className,text) {
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text)node.textContent=text;
  return node;
}

export function mountScreeningBrief(header,load) {
  const controls=element('div','screening-brief-controls');
  controls.translate=false;
  const trigger=element('button','import-action'),hint=element('small');
  hint.id='screening-brief-hint';
  trigger.id='screening-brief-preview';trigger.type='button';
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-describedby',hint.id);
  controls.append(trigger,hint);header.append(controls);

  const dialog=element('dialog','screening-brief-dialog');
  dialog.id='screening-brief-dialog';dialog.translate=false;
  dialog.setAttribute('aria-labelledby','screening-brief-heading');
  const top=element('header','screening-brief-bar'),heading=element('strong'),close=element('button','import-action');
  heading.id='screening-brief-heading';close.type='button';close.autofocus=true;
  top.append(heading,close);
  const page=element('article','screening-brief-page');
  const footer=element('footer','screening-brief-bar'),status=element('small'),download=element('button','primary');
  status.setAttribute('role','status');download.id='screening-brief-download';download.type='button';
  const authorDownload=element('button','import-action');
  authorDownload.id='screening-author-request-download';authorDownload.type='button';authorDownload.hidden=true;
  footer.append(status,download,authorDownload);dialog.append(top,page,footer);
  document.body.append(dialog);
  close.onclick=()=>dialog.close();
  window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});
  let state={}, generation=0, currentBrief, reading=false;
  const locale=()=>t('zh','en');
  const stamp=record=>record ? record.projectId+'@'+record.revision : '';
  function set(record,dirty,busy) {
    const revision=stamp(record);
    if(revision!==state.revision || dirty!==state.dirty || busy!==state.busy || locale()!==state.language) {
      generation++;
      reading=false;
      if(dialog.open)dialog.close();
    }
    state={record,revision,dirty,busy,language:locale()};
    const pending=!record || record.decision==='pending' || !record.reason?.trim();
    trigger.textContent=record?.decision==='insufficient' ? t('预览索章简报','Preview material request') : t('预览单稿简报','Preview screening brief');
    trigger.disabled=!record || dirty || busy || pending || reading;
    hint.textContent=dirty ? t('先保存本次修改，再预览简报。','Save these changes to preview the brief.') : pending
      ? t('保存初筛结论和判断依据后可预览。','Save a screening decision and its rationale to preview a brief.') : '';
    hint.hidden=!hint.textContent;
  }
  function showBrief(brief) {
    page.replaceChildren();
    const {labels,passage}=brief;
    function section(title) {
      const group=element('section');group.append(element('h3','',title));page.append(group);return group;
    }
    const line=element('div','screening-brief-byline');
    line.append(element('strong',brief.hold?'brief-outcome is-held':'brief-outcome',brief.decision),element('small','',brief.edition));
    page.append(line,element('h2','',brief.title));
    const facts=element('dl','screening-brief-facts');
    for(const [label,value] of brief.facts){
      const pair=element('div');pair.append(element('dt','',label),element('dd','',value));facts.append(pair);
    }
    page.append(facts);
    section(labels.observation).append(element('p','',brief.observation));
    section(labels.rationale).append(element('p','brief-rationale',brief.rationale));
    for(const [label,value] of brief.request || [])section(label).append(element('p','',value));
    const evidence=section(labels.evidence);
    if(passage) {
      evidence.append(element('blockquote','',passage.excerpt),element('small','',passage.label+' · '+brief.locator));
    } else evidence.append(element('p','',labels.missing));
    for(const locator of brief.otherLocators)evidence.append(element('small','',locator));
    if(brief.citationNotice)evidence.append(element('p','',brief.citationNotice));
    if(brief.pairedEvidence.length) {
      const paired=section(labels.paired);
      paired.append(element('small','','SHA-256 '+brief.pairedFingerprint));
      for(const {judgment,passages} of brief.pairedEvidence) {
        const group=element('div','screening-brief-pair');
        group.append(element('strong','',judgment));
        for(const item of passages) group.append(element('small','',item.label+' · '+item.locator),element('blockquote','',item.excerpt));
        if(passages.length===1) group.append(element('p','',labels.pairedMissing));
        paired.append(group);
      }
    }
    if(brief.cases.length) {
      const cases=section(labels.cases);
      for(const item of brief.cases) {
        const anchor=element('a','',item.title+' ↗');
        anchor.href=item.path;anchor.target='_blank';anchor.rel='noopener';
        cases.append(anchor,element('p','',item.criterion));
      }
    }
    if (brief.zhihu) {
      const {citation,labels:sourceLabels,provenance}=brief.zhihu;
      const reference = section(sourceLabels.heading);
      const anchor = element('a','',citation.title+' ↗');
      anchor.href=citation.url;anchor.target='_blank';anchor.rel='noopener noreferrer';
      reference.append(anchor,element('p','',provenance),
        element('p','',sourceLabels.supports+' · '+citation.supports),
        element('p','',sourceLabels.verify+' · '+citation.verify));
    }
    const follow=section(labels.next+' · '+brief.action);
    for(const item of brief.next)follow.append(element('p','',item));
    if(brief.openItems.length) {
      const open=section(labels.open);
      for(const item of brief.openItems)open.append(element('p','',item));
    }
  }
  function failure(error) {
    if(error.name==='ProjectConflictError'||error.message==='revision-changed')return t('已存判断发生变化。请关闭简报，重新核对最新版本。','The saved decision changed. Close the brief and review the latest version.');
    if(error.message==='rationale-contains-manuscript')return t('简报字段包含整篇原稿。请简写为判断或问题后保存。','A brief field contains the full manuscript. Save a concise judgment or question first.');
    if(error.message==='request-required')return t('请补齐所需章段和待核因果，再保存判断。','Save the requested passage and causal question before previewing.');
    return t('无法核对本稿及其已存判断，请重新打开来稿复核。','The saved manuscript and decision could not be verified. Reopen the manuscript to review them.');
  }
  async function readBrief() {
    const {record,language}=state;
    const source=await load(record);
    return buildVerifiedScreeningBrief(record,source,language,location.href);
  }
  trigger.onclick=async()=>{
    if(trigger.disabled)return;
    const token=++generation;
    reading=true;trigger.disabled=true;
    currentBrief=null;
    heading.textContent=state.record.decision==='insufficient' ? t('索章简报','Material request brief') : t('单稿初筛简报','Manuscript screening brief');
    close.textContent=t('关闭','Close');
    status.textContent=t('正在核对本机已存版本…','Checking the saved local version…');
    download.textContent=t('下载简报 TXT','Download TXT');download.disabled=true;
    authorDownload.textContent=t('下载给作者的补章请求','Download request for the author');
    authorDownload.hidden=true;authorDownload.disabled=true;
    page.replaceChildren();dialog.showModal();
    try {
      const brief=await readBrief();
      if(token!==generation || !dialog.open)return;
      currentBrief=brief;showBrief(brief);
      status.textContent=brief.labels.internal;download.disabled=false;
      authorDownload.hidden=!brief.authorRequest;authorDownload.disabled=!brief.authorRequest;
    } catch(error){if(token===generation)status.textContent=failure(error);}
    finally {if(token===generation){reading=false;trigger.disabled=false;}}
  };
  async function downloadCopy(forAuthor) {
    if(!currentBrief || download.disabled || (forAuthor && !currentBrief.authorRequest))return;
    const token=generation;
    download.disabled=true;authorDownload.disabled=true;
    try {
      const refreshed=await readBrief();
      if(token!==generation || !dialog.open)return;
      const internalText=screeningBriefText(refreshed);
      if(internalText!==screeningBriefText(currentBrief) || (forAuthor && refreshed.authorRequest?.text!==currentBrief.authorRequest.text))throw new Error('revision-changed');
      const content=forAuthor ? refreshed.authorRequest.text : internalText;
      const heading=forAuthor ? refreshed.authorRequest.heading : refreshed.labels.heading;
      const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/plain;charset=utf-8'}));
      const link=element('a');
      link.href=url;link.download=refreshed.title.replace(/[<>:"/\\|?*\u0000-\u001f]/gu,'_').slice(0,80)+'-'+heading+'-v'+state.record.revision+'.txt';
      link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      status.textContent=t('已下载当前版本','Current version downloaded');download.disabled=false;
      authorDownload.disabled=!currentBrief.authorRequest;
    } catch(error){if(token===generation){status.textContent=failure(error);currentBrief=null;}}
  }
  download.onclick=()=>downloadCopy(false);
  authorDownload.onclick=()=>downloadCopy(true);
  return {set};
}
