import { registerCopy, t } from './language.js';
import { getScreeningPairHandoff, getScreeningRubric, importScreeningFile, importScreeningSupplement, listScreeningCandidates,
  mergeManualPairs, resolveManualScreeningPair, savedManualPairs, screeningPairChapters, validManualPairPatch,
  requestFieldLimit, savedPairJudgments, scenePairJudgments, screeningDecisions as decisions, setScreeningDecision,
  summarizeScreening, validPairJudgmentPatch, verifiedScreeningSource } from './screening-intake.mjs';
import { mountScreeningBrief } from './screening-brief-view.js';
import { watchGuidePrefill } from './guide-prefill.js';
import { screeningObservationGoal } from './screening-brief.mjs';
import { setupSelectionDesk } from './selection-panel.js';
import { mountScreeningZhihu } from './screening-zhihu.js';
import { readZhihuCitation, sameZhihuCitation, zhihuCitationLines } from './zhihu-citation.mjs';
import { calibrationReport, mountRubric } from './screening-rubric-view.js';
import { intakeTasks, manuscriptOrigins, manuscriptScopes, planIntakeReview } from './intake-rubric.mjs';

registerCopy({
  '选片会 · 批次比较与试点复盘':'Selection meeting · compare manuscripts and review the pilot',
  '来稿初筛':'Manuscript screening',
  '逐篇核对候选章节，决定哪些故事进入复审。':'Compare candidate passages and select manuscripts for editorial review.',
  '导入并保存来稿':'Import and save manuscripts',
  '授权稿件 · 保存在此浏览器':'Authorized manuscripts · saved in this browser',
  '导入记录':'Import results', '还没有来稿':'No manuscripts yet',
  '可一次选择多篇 DOCX、TXT、Markdown 或 Fountain 文件。':'Select one or more DOCX, TXT, Markdown or Fountain files.',
  '已播案例参考':'Released adaptation', '《锁金宫》到《千金谋》 ↗':'《锁金宫》 to 《千金谋》 ↗',
  '复审队列':'Review queue','改编情况':'Adaptation history','候选来稿':'Manuscript candidates',
  '规则初筛线索':'Structural lead','复读时核对':'Check in review','编辑判断':'Editor’s decision',
  '初筛结论':'Screening outcome','已知改编情况':'Known adaptation history','判断依据':'Editorial rationale',
  '记录推荐或暂缓的理由、待查证的事项':'Record why this manuscript should advance or wait.',
  '保存判断':'Save decision',
  '查找来稿':'Find manuscripts','稿名或题材':'Title or genre','导出当前清单':'Export filtered list',
  '初筛摘要':'Screening summary','试评公版《孔乙己》':'Try Kong Yiji','《孔乙己》 · 鲁迅':'Kong Yiji · Lu Xun',
  '公版样稿试评 · 仅在本页预览':'Public-domain sample · session preview','查看底本 ↗':'Source edition ↗',
  '导出匿名校准汇总':'Export anonymous calibration counts',
  '这份正文已关联投稿或索章记录。请另存项目，或在来稿初筛中接收补章。':'This manuscript is linked to a submission or material request. Save a separate project or receive a supplement in manuscript screening.',
  '后续稿本仍引用这一版。请从作品的最新版开始依次移除。':'A later version refers to this one. Remove manuscript versions starting with the latest.',
});

const adaptation = {unknown:['待核实','Unverified'],unadapted:['尚未改编','Unadapted'],adapted:['已有改编','Already adapted']};
const genres = {'逆袭':'Comeback','甜宠':'Romance','悬疑':'Mystery','现实':'Realism','待判定':'Unclassified'};
const importErrors = {
  '支持 DOCX、TXT、Markdown 和 Fountain。旧版 Word 请另存为 DOCX。':'Use DOCX, TXT, Markdown or Fountain. Convert older Word files to DOCX.',
  '文件过大，请按卷拆分或另存为纯文本。':'Split the file into volumes or save it as plain text.',
  '无法读取 Word 内容，请检查文件或另存为 TXT。':'Check the Word file or save it as TXT.',
  '无法识别文本编码，请以 UTF-8 保存。':'Save the text in UTF-8 and try again.',
  '文件含非文本数据，请检查格式或以 UTF-8 保存。':'The file contains binary data. Check the format or save it in UTF-8.',
  '文件中没有可供审阅的正文。':'The file contains no manuscript text.',
  '每次支持 30 万字符，请按卷拆分后导入。':'Split manuscripts longer than 300,000 characters into volumes.',
  '请输入 100 到 300,000 字符的故事正文。':'A manuscript must contain 100–300,000 characters.',
  '未找到 Word 正文，请检查文件是否为未加密的 DOCX。':'Use a valid, unencrypted DOCX file.',
  'Word 正文数据过大，请另存为 TXT 后导入。':'The Word document is too large. Save it as TXT.',
  'Word 文档 XML 格式不受支持。':'The DOCX contains unsupported XML.',
  'Word 文档结构损坏，请重新另存后导入。':'The DOCX structure is damaged. Save a fresh copy.',
  '未识别 Word 正文格式。':'Unrecognized Word document format.',
  '未找到 Word 正文。':'The Word document has no body.',
  '请先保存本稿的索章请求。':'Save a material request on this manuscript first.',
  '这个版本的正文已经在库中，请核对补章文件。':'This version already exists. Check the supplied manuscript.',
  '追加文件包含已导入的正文，请只选择新章段或改用完整新稿。':'The file includes previously imported text. Choose just the new chapter or supply a complete revised manuscript.',
  '相同正文已作为另一份来稿保存。':'The same text is already stored under a different submission.',
  '这一投稿编号的原稿已入库。修改正文请从已保存的索章请求接收补章。':'The original for this submission ID is already in the library. Supply revised text through its saved material request.',
  '投稿包过大，请按卷拆分。':'The submission package is too large. Split it into volumes.',
  '无法读取私下投稿包。':'Could not read the private submission package.',
  '请选择从作者投稿页下载的私下投稿包。':'Choose a private submission package downloaded from the author submission page.',
  '请核对作品名称、作者署名和投稿编号。':'Check the title, author name and submission ID.',
};
const field = key => document.getElementById('screening-' + key);
const chaptersLabel = count => t(count + ' 章', count + (count === 1 ? ' chapter' : ' chapters'));

function options(select, labels, all) {
  const value = select.value;
  const choices = Object.entries(labels).map(([id, pair]) => new Option(t(...pair), id));
  if (all) choices.unshift(new Option(t('全部','All'), 'all'));
  select.replaceChildren(...choices);
  if (choices.some(item => item.value === value)) select.value = value;
}

function sameManualPair(first,second) {
  return JSON.stringify(first || null)===JSON.stringify(second || null);
}

export function setupScreening(openReview) {
  const root = document.getElementById('screening');
  const list = field('list');
  const files = field('files');
  const selection = setupSelectionDesk(openReview);
  function profileSelect(id) {
    const label=document.createElement('label'),caption=document.createElement('span'),select=document.createElement('select');
    select.id='screening-'+id;label.htmlFor=select.id;label.translate=false;
    label.append(caption,select);
    return {label,caption,select};
  }
  const source=profileSelect('origin'),scope=profileSelect('scope'),sourceFilter=profileSelect('origin-filter');
  const profile=document.createElement('div');
  profile.className='screening-profile-fields';
  source.select.setAttribute('form','screening-form');scope.select.setAttribute('form','screening-form');
  profile.append(source.label,scope.label);field('rubric').before(profile);
  const observation=document.createElement('p');
  observation.id='screening-observation';observation.translate=false;profile.after(observation);
  const requestGroup=document.createElement('div');
  requestGroup.className='screening-request-fields';requestGroup.hidden=true;requestGroup.translate=false;
  const requestInputs={};
  for(const key of ['requestPassage','verifyQuestion']) {
    const label=document.createElement('label'),caption=document.createElement('span'),input=document.createElement('textarea');
    input.id='screening-'+key;input.rows=2;input.maxLength=requestFieldLimit;label.htmlFor=input.id;
    label.append(caption,input);requestGroup.append(label);requestInputs[key]={caption,input};
  }
  field('reason').closest('label').after(requestGroup);
  const revisionSection=document.createElement('section'),history=document.createElement('div'),supplement=document.createElement('div');
  revisionSection.translate=false;revisionSection.className='rubric-handoff';supplement.className='screening-profile-fields';
  history.id='screening-revision-history';
  const mode=profileSelect('supplement-mode'),fileLabel=document.createElement('label'),fileCaption=document.createElement('span');
  const supplementFile=document.createElement('input'),attach=document.createElement('button');
  supplementFile.type='file';supplementFile.id='screening-supplement-file';supplementFile.accept='.txt,.md,.markdown,.docx,.fountain';
  fileLabel.htmlFor=supplementFile.id;fileLabel.append(fileCaption,supplementFile);
  attach.id='screening-supplement-import';attach.type='button';attach.className='import-action';
  supplement.append(mode.label,fileLabel,attach);
  revisionSection.append(history,supplement);field('form').before(revisionSection);
  let allVersions=[],supplementTarget='';

  function renderVersions(record) {
    const target=record ? record.projectId+'@'+record.revision : '';
    if (target!==supplementTarget) {
      supplementFile.value='';mode.select.value='append';supplementTarget=target;
    }
    supplement.hidden=record?.decision!=='insufficient' || !record.requestPassage || !record.verifyQuestion;
    revisionSection.hidden=supplement.hidden && !record?.previousRequest;
    history.replaceChildren();
    let version=record;
    const cards=[];
    while (version?.previousRequest) {
      const request=version.previousRequest,card=document.createElement('div');
      const heading=document.createElement('strong'),requested=document.createElement('p'),question=document.createElement('p'),review=document.createElement('p');
      heading.textContent=t('第 '+(version.versionNumber-1)+' 版索章 → 第 '+version.versionNumber+' 版复核',
        'Version '+(version.versionNumber-1)+' request → Version '+version.versionNumber+' review');
      requested.textContent=t('需补读的章段','Requested material')+' · '+request.requestPassage;
      question.textContent=t('待核问题','Question to verify')+' · '+request.verifyQuestion;
      const result=version.requestReview;
      review.textContent=result ? t('补章复核结论','Supplement review')+' · '+t(...decisions[result.decision])+' · '+result.reason
        : t('待复核。请在编辑判断中选择结论，并填写原问题的核实结果。','Review pending. Choose an outcome below and answer the original question in the rationale.');
      card.append(heading,requested,question,review);
      const stale=drafts.get(request.projectId);
      if(stale) {
        const note=document.createElement('p'),release=document.createElement('button');
        note.textContent=t('此标签页保留的旧版草稿','Earlier unsaved draft in this tab')+' · '+
          [t(...decisions[stale.decision]),stale.reason,stale.requestPassage,stale.verifyQuestion].filter(Boolean).join(' · ');
        release.type='button';release.className='rubric-action';
        release.textContent=t('放弃这份旧版草稿','Discard earlier draft');
        release.onclick=()=>{
          if (!window.confirm(t('放弃此标签页保留的旧版草稿？','Discard this earlier unsaved draft?'))) return;
          drafts.delete(request.projectId);persistDrafts();render();
        };
        card.append(note,release);
      }
      const previous=allVersions.find(row=>row.projectId===request.projectId);
      if (previous) {
        const view=document.createElement('button');view.type='button';view.className='rubric-action';
        view.textContent=t('查看第 '+(previous.versionNumber || 1)+' 版原文','Read version '+(previous.versionNumber || 1));
        view.onclick=async()=>{
          if(busy)return;
          try { await openReview(previous.projectId,previous.summary.chapterId,previous.summary,previous); }
          catch {field('status').textContent=t('无法读取这个历史稿本。','This earlier manuscript could not be opened.');}
        };
        card.append(view);
      }
      cards.push(card);version=previous;
    }
    history.append(...cards.reverse());
  }
  function syncRequestFields(decision,sampleScope) {
    const requested=decision==='insufficient';
    requestGroup.hidden=!requested;
    for(const {input} of Object.values(requestInputs)) {
      input.required=requested;input.disabled=!requested;input.setCustomValidity('');
    }
    observation.textContent=t('本次观察目标','Reading objective')+' · '+t(...screeningObservationGoal(sampleScope));
    requestInputs.requestPassage.input.placeholder=sampleScope==='complete'
      ? t('指出原稿中待定位的一场或仍缺的材料。','Name a scene to locate in the full text or a missing item.')
      : t('填写章名、段落位置，或说明要读哪件事的前后文。','Give a chapter, a passage or the event whose context you need.');
    field('reason').placeholder=t('写下支撑这项判断的人物行动或原文位置。','Record the action or source passage that supports your decision.');
    if(records.find(row=>row.projectId===selectedId)?.previousRequest) {
      field('reason').placeholder=t('填写补章对原待核问题的回答，并标明支持结论的原文位置。','Answer the material request and identify the passage supporting your conclusion.');
    }
  }
  field('adaptation-filter').closest('label').after(sourceFilter.label);
  const casePanel=document.getElementById('scout-criterion');
  const citeCase=document.createElement('button');
  citeCase.type='button';citeCase.id='screening-cite-case';citeCase.className='rubric-action';citeCase.hidden=true;
  field('reason').closest('label').after(citeCase);
  const zhihu = mountScreeningZhihu(root,field('workspace'),citeCase,{
    onEdit:citation=>edit(undefined,undefined,undefined,citation),
    onBrowse:id=>{ preferredId=id; persistDrafts(); }
  });
  document.addEventListener('screening:stage-zhihu',event=>zhihu.stage(event.detail));
  function currentCase() {
    const id=casePanel?.dataset.studyId;
    if(!id || casePanel.hidden || location.hash!=='#screening/with/'+id)return;
    const title=casePanel.dataset.studyTitle;
    const criterion=casePanel.querySelector('p')?.textContent.trim();
    if(title && criterion)return {title,criterion,path:'#editorial-library/'+id};
  }
  function refreshCaseAction() {
    const study=currentCase();
    citeCase.hidden=!study || !selectedId;
    if(!study)return;
    const already=field('reason').value.includes(study.path);
    citeCase.disabled=busy || already;
    citeCase.textContent=already?t('本稿已引用此案例','Case cited in this manuscript')
      :t('引用《'+study.title+'》的复核标准','Cite the criterion from '+study.title);
  }
  citeCase.onclick=()=>{
    const study=currentCase(),reason=field('reason');
    if(!study || busy || !selectedId || reason.value.includes(study.path))return;
    const link=new URL(study.path,location.href);
    link.search='';
    const citation=t('案例参照','Case criterion')+' · '+study.title+' · '+study.criterion+' '+link.href;
    const next=[reason.value,citation].filter(Boolean).join('\n');
    if(next.length>reason.maxLength){
      field('note').textContent=t('加入案例会超过 500 字符，请缩短判断依据后重试。','The citation would exceed 500 characters. Shorten the rationale and try again.');
      return;
    }
    reason.value=next;edit();reason.focus({preventScroll:true});
  };
  if(casePanel)new MutationObserver(refreshCaseAction).observe(casePanel,{attributes:true,childList:true,subtree:true});
  const drafts = new Map();
  const draftKey='story-diagnosis.screening-drafts.v1:'+new URL('.',location.href).pathname;
  let preferredId='', storageFailed=false;
  try {
    const saved=JSON.parse(sessionStorage.getItem(draftKey));
    if(saved && typeof saved.selected==='string')preferredId=saved.selected;
    for(const draft of saved?.drafts || []) {
      if(typeof draft?.projectId==='string' && Number.isSafeInteger(draft.revision)
          && Object.hasOwn(decisions,draft.decision) && Object.hasOwn(adaptation,draft.adaptationStatus)
          && typeof draft.reason==='string' && draft.reason.length<=500
          && Object.keys(requestInputs).every(key=>draft[key]===undefined || typeof draft[key]==='string' && draft[key].length<=requestFieldLimit)
          && (draft.origin===undefined || Object.hasOwn(manuscriptOrigins,draft.origin))
          && (draft.scope===undefined || Object.hasOwn(manuscriptScopes,draft.scope))
          && (draft.zhihuCitation==null || readZhihuCitation(draft.zhihuCitation))
          && (draft.task===undefined || Object.hasOwn(intakeTasks,draft.task))
          && (draft.pairJudgmentPatch===undefined || validPairJudgmentPatch(draft.pairJudgmentPatch))
          && (draft.manualPairPatch===undefined || (validManualPairPatch(draft.manualPairPatch) &&
            /^[0-9a-f]{64}$/u.test(draft.manualPairFingerprint))))drafts.set(draft.projectId,draft);
    }
  } catch {storageFailed=true;}
  let records = [], selectedId, busy = false, sequence = 0, receipt = [];
  const brief=mountScreeningBrief(field('title').parentElement,verifiedScreeningSource);
  const discard=document.createElement('button');
  discard.id='screening-discard';discard.type='button';discard.className='import-action';
  field('save').after(discard);
  function persistDrafts() {
    try {
      sessionStorage.setItem(draftKey,JSON.stringify({selected:preferredId,
        drafts:Array.from(drafts,([projectId,draft])=>({...draft,projectId}))}));
      storageFailed=false;
    } catch {storageFailed=true;}
  }
  discard.onclick=()=>{
    if(busy || !drafts.has(selectedId) || !window.confirm(t('放弃这篇稿件的未保存意见，恢复已保存的判断？','Discard this manuscript’s unsaved edits and restore the saved decision?')))return;
    drafts.delete(selectedId);activeRubricKey=undefined;persistDrafts();render();
    refresh();
  };
  window.addEventListener('beforeunload',event=>{
    if(storageFailed && drafts.size){event.preventDefault();event.returnValue='';}
  });
  let activeRubricKey, rubricOrder=0, sampleText='', sampleBusy=false;
  const rubric = mountRubric(field('rubric'),{
    isLocked:()=>busy,onTaskChange(task){edit(task);},
    pairJudgment(key) {
      const record=records.find(row=>row.projectId===selectedId);
      const patch=drafts.get(selectedId)?.pairJudgmentPatch;
      return patch?.[key] ?? (record && savedPairJudgments(record)[key]) ?? '';
    },
    onPairJudgment(key,judgment) {
      if (!busy) edit(undefined,{key,judgment});
    },
    async loadPairSource(sourceRecord) {
      if (busy || !isCurrentPairSource(sourceRecord)) throw new Error('source-unavailable');
      return screeningPairChapters(await verifiedScreeningSource(sourceRecord));
    },
    onManualPair(key,review,sourceRecord) {
      if (busy || !isCurrentPairSource(sourceRecord)) return false;
      return edit(undefined,undefined,{key,review,fingerprint:sourceRecord.fingerprint});
    },
    async openEvidence(evidence) {
      const candidate=records.find(row=>row.projectId===selectedId);
      if(!candidate||busy)return;
      busy=true; updateButtons();
      try {await openReview(candidate.projectId,evidence.chapterId,evidence,candidate);}
      catch {field('status').textContent=t('暂时无法定位原文，请重试。','Could not open the source passage. Please retry.');}
      finally {busy=false;updateButtons();}
    },
    citeEvidence(evidence) {
      if(busy)return t('当前操作完成后即可引用。','Wait for the current action to finish.');
      const reason=field('reason');
      const cite=evidence.chapterTitle+' ['+evidence.start+', '+evidence.end+') «'+evidence.excerpt+'»';
      if(reason.value.includes(cite)) return t('判断依据已包含这处引文。','The rationale already includes this citation.');
      const next=reason.value+(reason.value?'\n':'')+cite;
      if(next.length>reason.maxLength)return t('现有判断加上引文超过 500 字符，请缩短文字后再引用。','Adding this citation exceeds 500 characters. Shorten the rationale and try again.');
      reason.value=next;edit();
      return t('已追加到判断依据，待编辑保存。','Citation appended. Save the decision to keep it.');
    }
  });
  const demo = mountRubric(field('demo-rubric'),{preview:true,openEvidence(evidence) {
    const out=field('demo-context'),quote=document.createElement('p'),mark=document.createElement('mark'),caption=document.createElement('strong');
    mark.textContent=sampleText.slice(evidence.start,evidence.end);
    caption.textContent=evidence.chapterTitle+' · ['+evidence.start+', '+evidence.end+')';
    quote.append(document.createTextNode(sampleText.slice(Math.max(0,evidence.start-140),evidence.start)),mark,document.createTextNode(sampleText.slice(evidence.end,evidence.end+140)));
    out.replaceChildren(caption,quote);out.hidden=false;out.focus();
  }});
  async function toggleDemo(show){
    const pane=field('demo');
    pane.hidden=!show;
    field('demo-toggle').setAttribute('aria-expanded',String(show));
    if(!show || sampleText || sampleBusy)return;
    sampleBusy=true;demo.pending();
    try {
      const response=await fetch(new URL('./reference-texts/kong-yiji.txt',import.meta.url));
      if(!response.ok)throw new Error('Sample unavailable');
      const text=await response.text();
      const summary=summarizeScreening(text);
      demo.setProfile('complete',summary.genre);
      demo.set(summary.rubric,'demo');
      sampleText=text;
    } catch {demo.failed();}
    finally {sampleBusy=false;}
  }
  field('demo-toggle').onclick=()=>toggleDemo(field('demo').hidden);
  watchGuidePrefill('screening',state=>{
    if(state.role!=='learner' || state.topic!=='trial')return;
    void toggleDemo(true);
    const title = field('demo').querySelector('h2');
    title.tabIndex=-1;
    requestAnimationFrame(()=>{
      if(field('demo').hidden || field('demo').closest('[data-pane]').hidden)return;
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'nearest'});
    });
  });

  function isCurrentPairSource(sourceRecord) {
    const active=records.find(row=>row.projectId===selectedId);
    return active?.projectId===sourceRecord.projectId && active.revision===sourceRecord.revision
      && active.fingerprint===sourceRecord.fingerprint;
  }

  async function showRubric(record) {
    const key=record?record.projectId+'@'+record.revision:'';
    if(key===activeRubricKey)return;
    const order=++rubricOrder;
    activeRubricKey=key;
    if(!record){rubric.set(undefined,'');return;}
    rubric.pending();
    try {
      const result=await getScreeningRubric(record);
      const draft=drafts.get(record.projectId);
      const edits=draft?.manualPairFingerprint===record.fingerprint ? draft.manualPairPatch : undefined;
      const manual=Object.entries(mergeManualPairs(savedManualPairs(record),edits));
      const chapters=manual.length ? await screeningPairChapters(await verifiedScreeningSource(record)) : [];
      const pairs=manual.map(([id,pair])=>resolveManualScreeningPair(id,pair,chapters));
      if(order===rubricOrder)rubric.set(result,record.projectId,record,pairs);
    } catch { if(order===rubricOrder){rubric.failed();activeRubricKey=undefined;} }
  }

  function updateButtons() {
    const draft=drafts.get(selectedId);
    const changed = !!draft;
    const record=records.find(r=>r.projectId===selectedId);
    brief.set(record,changed,busy);
    zhihu.set(record,Object.hasOwn(draft || {},'zhihuCitation') ? draft.zhihuCitation : record?.zhihuCitation,busy);
    discard.textContent=t('放弃草稿','Discard draft');
    discard.hidden=!changed;discard.disabled=busy;
    field('note').textContent=!changed ? '' : storageFailed
      ? t('仅在内存中保留草稿，请在刷新前保存判断。','Draft held in memory. Save the decision before refreshing.')
      : draft.revision!==record?.revision
      ? t('本稿已有新版本。你的草稿已保留，保存时可核对已存意见。','A newer decision exists. Your draft is retained. Compare the saved decision before replacing it.')
      : t('草稿已暂存在此标签页，尚未保存为编辑判断。','Draft retained in this tab. The editorial decision has not been saved.');
    field('save').disabled = !changed || busy;
    field('open').disabled = busy;
    field('open').textContent = changed ? t('保存并打开原文','Save & review source') : t('打开原文复审','Review source passage');
    field('form').querySelector('fieldset').disabled = busy;
    source.select.disabled=busy;scope.select.disabled=busy;
    const taskSelect=field('rubric').querySelector('.rubric-head select');
    if(taskSelect)taskSelect.disabled=busy;
    rubric.syncPairJudgments();
    field('import').disabled = busy;
    attach.disabled=busy || changed || !supplementFile.files.length;
    supplementFile.disabled=mode.select.disabled=busy || changed;
    refreshCaseAction();
  }

  function edit(chosenTask,pairChange,manualPairChange,changedCitation) {
    const record = records.find(r => r.projectId === selectedId);
    if (!record) return;
    const prior=drafts.get(selectedId);
    const citation = changedCitation!==undefined ? changedCitation : prior?.zhihuCitation;
    const citationChanged = citation!==undefined && !sameZhihuCitation(citation,record.zhihuCitation);
    const pairJudgmentPatch={...prior?.pairJudgmentPatch};
    if (pairChange) {
      const {key,judgment}=pairChange;
      if ((savedPairJudgments(record)[key] || '')===judgment) delete pairJudgmentPatch[key];
      else pairJudgmentPatch[key]=judgment;
    }
    const manualPairPatch={...prior?.manualPairPatch};
    let manualPairFingerprint=prior?.manualPairFingerprint;
    if (manualPairChange) {
      const {key,review,fingerprint}=manualPairChange;
      if (manualPairFingerprint && manualPairFingerprint!==fingerprint) {
        field('status').textContent=t('请先放弃旧版取段草稿。','Discard the passage draft from the old version first.');
        return false;
      }
      manualPairFingerprint=fingerprint;
      if (sameManualPair(savedManualPairs(record)[key],review)) delete manualPairPatch[key];
      else manualPairPatch[key]=review;
    }
    const hasManualChanges=Boolean(Object.keys(manualPairPatch).length);
    const decision = field('decision').value, adaptationStatus = field('adaptation').value, reason = field('reason').value;
    const origin=source.select.value,sampleScope=scope.select.value;
    const requestPassage=requestInputs.requestPassage.input.value,verifyQuestion=requestInputs.verifyQuestion.input.value;
    const task=typeof chosenTask==='string' ? chosenTask : drafts.get(selectedId)?.task || record.task || 'vertical-live';
    if (decision === record.decision && adaptationStatus === record.adaptationStatus && reason === record.reason
        && origin===(record.origin || 'unknown') && sampleScope===(record.scope || 'unknown') && task===(record.task || 'vertical-live')
        && (decision!=='insufficient' || requestPassage===(record.requestPassage || '') && verifyQuestion===(record.verifyQuestion || ''))
        && !Object.keys(pairJudgmentPatch).length && !hasManualChanges && !citationChanged) {
      drafts.delete(selectedId);
    } else {
      const revision = drafts.get(selectedId)?.revision ?? record.revision;
      drafts.set(selectedId,{revision,decision,adaptationStatus,reason,origin,scope:sampleScope,task,requestPassage,verifyQuestion,pairJudgmentPatch});
      if (citationChanged) drafts.get(selectedId).zhihuCitation=citation;
      if (hasManualChanges) Object.assign(drafts.get(selectedId),{manualPairPatch,manualPairFingerprint});
    }
    preferredId=selectedId;
    persistDrafts();
    rubric.setProfile(sampleScope,record.summary.genre,task);
    syncRequestFields(decision,sampleScope);
    field('reason').required = decision !== 'pending';
    field('reason').setCustomValidity('');
    field('note').textContent = '';
    updateButtons();
    return true;
  }

  function filteredRecords() {
    const reviewFilter = field('review-filter').value, historyFilter = field('adaptation-filter').value;
    const query = field('search').value.trim().toLowerCase();
    return records.filter(r => (reviewFilter === 'all' || r.decision === reviewFilter)
      && (historyFilter === 'all' || r.adaptationStatus === historyFilter)
      && (sourceFilter.select.value==='all' || sourceFilter.select.value===(r.origin || 'unknown'))
      && [r.title,r.summary.genre,genres[r.summary.genre],r.submission?.authorAlias,r.submission?.id]
        .some(text => text?.toLowerCase().includes(query)));
  }
  function render() {
    const matches = filteredRecords();
    field('export').disabled = !matches.length || busy;
    field('empty').hidden = records.length !== 0;
    field('workspace').hidden = records.length === 0;
    field('count').textContent = t(matches.length + ' / ' + records.length + ' 篇', matches.length + ' / ' + records.length + ' manuscripts');
    const active = matches.find(r => r.projectId === preferredId) || matches.find(r=>r.projectId===selectedId) || matches[0];
    selectedId = active?.projectId;
    renderVersions(active);
    showRubric(active);
    const buttons = matches.map(record => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = busy;
      const title = document.createElement('strong');
      title.textContent = record.title;
      title.translate = false;
      const meta = document.createElement('small');
      meta.textContent = [record.submission?.authorAlias,t(...decisions[record.decision]),t(...adaptation[record.adaptationStatus])].filter(Boolean).join(' · ');
      const shape = document.createElement('span');
      const {genre,chapterCount} = record.summary;
      shape.textContent = t(genre,genres[genre] || genre) + ' · ' + chaptersLabel(chapterCount);
      button.append(title,shape,meta);
      if (active === record) button.setAttribute('aria-current','true');
      button.onclick = () => {
        preferredId=record.projectId;persistDrafts();
        selectedId = record.projectId;
        field('note').textContent = '';
        render();
        field('title').focus({preventScroll:true});
        if (window.matchMedia('(max-width: 740px)').matches) field('title').scrollIntoView({block:'start'});
      };
      row.append(button);
      return row;
    });
    if (!matches.length && records.length) {
      const empty = document.createElement('li');
      empty.textContent = t('当前筛选没有来稿。','No manuscripts match these filters.');
      empty.className = 'screening-no-match';
      buttons.push(empty);
    }
    list.replaceChildren(...buttons);
    field('detail').hidden = !active;
    if (active) {
      const s = active.summary;
      field('title').tabIndex = -1;
      field('title').textContent = active.title;
      field('meta').textContent = [active.submission?.authorAlias && t('投稿人','Submitted by')+' · '+active.submission.authorAlias,
        active.submission?.id && t('投稿编号','Submission ID')+' · '+active.submission.id,
        active.versionNumber>1 && t('第 '+active.versionNumber+' 版','Version '+active.versionNumber),t(s.genre,genres[s.genre] || s.genre),
        chaptersLabel(s.chapterCount),
        t(s.characterCount.toLocaleString() + ' 字符',s.characterCount.toLocaleString() + ' characters')].filter(Boolean).join(' · ');
      field('signal').textContent = t(s.signal,s.signalEn);
      field('risk').textContent = t(s.risk,s.riskEn);
      field('excerpt').textContent = s.excerpt;
      field('location').textContent = s.chapterTitle + ' · ' + t('原文位置','Source offsets') + ' [' + s.start + ', ' + s.end + ')';
      const values = drafts.get(selectedId) || active;
      source.select.value=values.origin || active.origin || 'unknown';
      scope.select.value=values.scope || active.scope || 'unknown';
      rubric.setProfile(scope.select.value,s.genre,values.task || active.task || 'vertical-live');
      field('decision').value = values.decision;
      field('adaptation').value = values.adaptationStatus;
      if (field('reason').value !== values.reason) field('reason').value = values.reason;
      field('reason').required = values.decision !== 'pending';
      field('reason').setCustomValidity('');
      for(const [key,{input}] of Object.entries(requestInputs))input.value=values[key] || '';
      syncRequestFields(values.decision,scope.select.value);
    }
    updateButtons();
  }

  async function refresh(importedId) {
    const token = ++sequence;
    try {
      const versions = await listScreeningCandidates({includeSuperseded:true});
      if (token !== sequence) return;
      allVersions=versions;
      const data=versions.filter(row=>!row.nextVersionId);
      records = data;
      let removedDraft=false;
      const byId=new Map(records.map(r=>[r.projectId,r]));
      for(const [id,draft] of drafts) {
        const row=byId.get(id);
        if((!row && !versions.some(version=>version.projectId===id)) || (row && row.revision!==draft.revision && row.decision===draft.decision &&
          row.adaptationStatus===draft.adaptationStatus && row.reason===draft.reason.trim()
          && (draft.decision!=='insufficient' || Object.keys(requestInputs).every(key=>(row[key] || '')===(draft[key] || '').trim()))
          && (row.origin || 'unknown')===(draft.origin || 'unknown') && (row.scope || 'unknown')===(draft.scope || 'unknown')
          && (row.task || 'vertical-live')===(draft.task || 'vertical-live')
          && (draft.zhihuCitation===undefined || sameZhihuCitation(row.zhihuCitation,draft.zhihuCitation))
          && Object.entries(draft.pairJudgmentPatch || {}).every(([key,value])=>(savedPairJudgments(row)[key] || '')===value)
          && Object.entries(draft.manualPairPatch || {}).every(([key,value])=>draft.manualPairFingerprint===row.fingerprint &&
            sameManualPair(value,savedManualPairs(row)[key])))) {
          drafts.delete(id);removedDraft=true;
        }
      }
      if(removedDraft)persistDrafts();
      selection.setCandidates(versions);
      const historical=importedId && versions.find(row=>row.projectId===importedId);
      const imported = byId.get(importedId) || (historical?.nextVersionId &&
        data.find(row=>row.rootProjectId===(historical.rootProjectId || historical.projectId)));
      if (imported) {
        const hiddenByFilters = !filteredRecords().some(row => row.projectId === imported.projectId);
        if (hiddenByFilters) {
          field('search').value = '';
          field('review-filter').value = 'all';
          field('adaptation-filter').value = 'all';
          sourceFilter.select.value = 'all';
        }
        preferredId = imported.projectId;
        persistDrafts();
        field('status').textContent = importSummary() + ' · '
          + (hiddenByFilters ? t('已清除筛选，当前打开《','Filters cleared. Now reviewing “') : t('当前打开《','Now reviewing “'))
          + imported.title + t('》','”');
      }
      render();
    } catch {
      if (token === sequence) field('status').textContent = t('无法打开本机来稿库，请重新进入此页。','Local storage could not be opened. Reopen this page to retry.');
    }
  }
  function renderReceipt() {
    const detail = field('receipt');
    detail.hidden = !receipt.length;
    detail.querySelector('ul').replaceChildren(...receipt.map(item => {
      const row = document.createElement('li');
      const title = document.createElement('span');
      title.textContent = item.name;
      title.translate = false;
      row.append(title, ' · ', item.error ? t('失败','Failed') + ' · ' + t(item.error,importErrors[item.error] || item.error)
        : item.duplicate ? t('已在库中','Already in library') : t('已导入','Imported'));
      return row;
    }));
  }
  function importSummary() {
    const added = receipt.filter(r => !r.error && !r.duplicate).length;
    const failed = receipt.filter(r => r.error).length;
    const repeats = receipt.length - added - failed;
    return t('已导入 ' + added + ' 篇 · 已有 ' + repeats + ' 篇 · 失败 ' + failed + ' 篇',
      'Imported ' + added + ' · Already in library ' + repeats + ' · Failed ' + failed);
  }
  field('import').onclick = () => files.click();
  supplementFile.onchange=updateButtons;
  attach.onclick=async()=>{
    const record=records.find(row=>row.projectId===selectedId);
    const file=supplementFile.files[0];
    if (busy || !record || drafts.has(selectedId) || !file || supplementTarget!==record.projectId+'@'+record.revision) return;
    busy=true;updateButtons();
    try {
      const result=await importScreeningSupplement(record.projectId,record.revision,file,mode.select.value);
      document.dispatchEvent(new Event('screening:projects-changed'));
      await refresh(result.projectId);
      field('status').textContent=t('已收到补章并打开新稿，请核实原问题。','Supplement received. Review the original question against the new version.');
    } catch(error) {
      if (error.name==='ProjectConflictError') await refresh();
      field('status').textContent=error.name==='ProjectConflictError'
        ? t('索章请求已更新，请重新选择稿件和文件。','The request changed. Select its current manuscript and file again.')
        : t(error.message,importErrors[error.message] || error.message);
    } finally {busy=false;render();}
  };
  files.onchange = async () => {
    const batch = Array.from(files.files);
    files.value = '';
    if (busy || !batch.length) return;
    busy = true;
    receipt = [];
    field('note').textContent = '';
    updateButtons();
    renderReceipt();
    try {
      for (const file of batch) {
        field('status').textContent = t('正在初筛','Screening') + ' ' + (receipt.length + 1) + '/' + batch.length + ' · ' + file.name;
        try { receipt.push({name:file.name,...await importScreeningFile(file)}); }
        catch (error) { receipt.push({name:file.name,error:error.message || t('无法读取文件','Cannot read file')}); }
      }
      field('status').textContent = importSummary();
      field('receipt').open = receipt.some(r => r.error);
      document.dispatchEvent(new Event('screening:projects-changed'));
    } finally {
      renderReceipt();
      const target = receipt.find(item => item.projectId && !item.duplicate) || receipt.find(item => item.projectId);
      await refresh(target?.projectId);
      busy = false;
      render();
    }
  };

  async function apply(open) {
    if (busy) return;
    const record = records.find(r => r.projectId === selectedId);
    if (!record) return;
    const id = record.projectId;
    const draft = drafts.get(id);
    if (draft && draft.decision !== 'pending' && !draft.reason.trim()) {
      field('reason').setCustomValidity(t('请写下这项初筛结论的依据。','Enter the rationale for this screening decision.'));
      field('reason').reportValidity();
      return;
    }
    if(draft?.decision==='insufficient') {
      for(const [key,{input}] of Object.entries(requestInputs)) {
        if(!draft[key]?.trim()) {
          input.setCustomValidity(t('请填写这项索章信息。','Complete this material request field.'));
          input.reportValidity();return;
        }
      }
    }
    if (draft && !zhihu.validate()) return;
    if (draft && draft.revision !== record.revision
        && !window.confirm(t('该项目已更新。库内当前判断为「','This project changed. The saved decision is “')
          + [t(...decisions[record.decision]),t(...adaptation[record.adaptationStatus]),t(...manuscriptOrigins[record.origin || 'unknown']),
            t(...manuscriptScopes[record.scope || 'unknown']),t(...intakeTasks[record.task || 'vertical-live']),record.reason,
            ...(record.decision==='insufficient' ? [record.requestPassage,record.verifyQuestion] : [])].filter(Boolean).join(' · ')
          + t('」。用当前编辑内容替换这项判断？','”. Replace it with your edits?'))) return;
    busy = true;
    render();
    try {
      if (draft) {
        await setScreeningDecision(id,record.revision,draft.decision,draft.reason,draft.adaptationStatus,{
          origin:draft.origin || record.origin || 'unknown',scope:draft.scope || record.scope || 'unknown',task:draft.task || record.task || 'vertical-live',
          zhihuCitation:draft.zhihuCitation,
          requestPassage:draft.requestPassage,verifyQuestion:draft.verifyQuestion,pairJudgmentPatch:draft.pairJudgmentPatch,
          manualPairPatch:draft.manualPairPatch,manualPairFingerprint:draft.manualPairFingerprint
        });
        drafts.delete(id);
        persistDrafts();
        document.dispatchEvent(new Event('screening:projects-changed'));
      }
      await refresh();
      const saved = records.find(r => r.projectId === id);
      if (draft) field('status').textContent = t('已保存判断','Decision saved') + ' · ' + record.title;
      if (open && saved) {
        const target=saved.summary;
        await openReview(id,target.chapterId,{start:target.start,end:target.end,excerpt:target.excerpt},saved);
      }
    } catch (error) {
      if (error.name === 'ProjectConflictError') await refresh();
      field('status').textContent = error.name === 'ProjectConflictError'
        ? t('另一标签页更改了记录。你的编辑内容已保留，请复核后再次保存。','Another tab changed this record. Your edits remain available for review before saving again.')
        : error.message || t('处理失败，请重试。','Could not complete the action. Please retry.');
    } finally {
      busy = false;
      render();
    }
  }
  field('form').onsubmit = event => { event.preventDefault(); apply(false); };
  field('more').querySelector('a[href="#scene-review"]').addEventListener('click',()=>{
    if(selectedId) document.dispatchEvent(new CustomEvent('scene-review:choose',{detail:selectedId}));
  });
  field('open').onclick = () => apply(true);
  field('reason').oninput = edit;
  for(const {input} of Object.values(requestInputs))input.oninput=edit;
  field('decision').onchange = edit;
  field('adaptation').onchange = edit;
  source.select.onchange=scope.select.onchange=edit;
  sourceFilter.select.onchange=render;
  field('search').oninput = render;
  field('calibration-export').onclick=()=>{
    try {
      const report=calibrationReport(records);
      if(!report.counts.length) {field('status').textContent=t('还没有正式来稿校准记录。','No calibration judgments for imported manuscripts yet.');return;}
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;link.download='screening-calibration.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {field('status').textContent=t('无法读取本机校准记录，请检查浏览器存储后重试。','Could not read the local judgments. Check browser storage and retry.');}
  };
  field('export').onclick = async () => {
    const items = filteredRecords();
    if (!items.length) return;
    const sections=[];
    for (const [index,record] of items.entries()) {
      const s = record.summary;
      let evidence;
      const unavailable=t('本次导出未能核对成对原文，请重新打开当前稿件后再导出。','Paired passages could not be verified. Reopen the current manuscript and export again.');
      let pairedEvidence=[unavailable];
      try {
        evidence=await getScreeningRubric(record);
        pairedEvidence=[t('未定位成对原文，待人工复核。','No paired passages located. Manual review is needed.')];
      } catch {}
      if (evidence && (evidence.sceneCandidates?.length || Object.keys(savedManualPairs(record)).length)) {
        try {
          const pairs=await getScreeningPairHandoff(record,evidence);
          pairedEvidence=[
            t('成对原文 · 导入正文指纹','Paired passages · imported text fingerprint')+' · SHA-256 '+record.fingerprint,
            ...pairs.flatMap(({passages,judgment,manual},index)=>[
              t('第 '+(index+1)+' 组编辑判断','Editorial judgment for pair '+(index+1))+' · '
                +(judgment?t(...scenePairJudgments[judgment]):t('尚未判断','Not yet reviewed')),
              ...(manual?[t('编辑选段','Editor-selected passages')]:[]),
              ...passages.flatMap(({chapterTitle,start,end,excerpt},side)=>[
                t(side===0?'先读原文':'再核对原文',side===0?'Read first':'Then verify')
                  +' · '+chapterTitle+' ['+start+', '+end+')',
                excerpt
              ]),
              ...(passages.length===1?[t('第二处原文待补','Second passage still missing')]:[])
            ])
          ];
        } catch {
          pairedEvidence=[unavailable];
        }
      }
      const plan=planIntakeReview(evidence,record.scope,s.genre);
      sections.push([
        (index + 1) + '. ' + record.title,
        t('作品来源与材料范围','Source and material supplied')+' · '+t(...manuscriptOrigins[record.origin || 'unknown'])+' · '+t(...manuscriptScopes[record.scope || 'unknown']),
        t('初筛结论','Editorial decision') + ' · ' + t(...decisions[record.decision]),
        t('编辑记录的改编情况','Adaptation history recorded by editor') + ' · ' + t(...adaptation[record.adaptationStatus]),
        t('判断依据','Editorial rationale') + ' · ' + (record.reason || t('待填写','Pending')),
        ...zhihuCitationLines(record.zhihuCitation,t),
        ...(record.decision==='insufficient' ? [
          t('需补读的章段或材料','Passage or material requested')+' · '+record.requestPassage,
          t('希望核实的因果','Causal question to verify')+' · '+record.verifyQuestion
        ] : []),
        t('复核位置','Source locator') + ' · ' + s.chapterTitle + ' · [' + s.start + ', ' + s.end + ')',
        ...pairedEvidence,
        ...(evidence?[
          t('建议复读','Suggested next read')+' · '+t(...plan.title)+' · '+t(...plan.reason),
          t('初审任务','Screening task')+' · '+t(...intakeTasks[record.task || 'vertical-live']),
          ...evidence.tasks[record.task || 'vertical-live'].map(item=>t(item.text,item.en)),
          t('题材核对','Genre check')+' · '+t(...plan.genreQuestion),
          ...evidence.dimensions.map(d=>{
            const passage=d.evidence[0];
            return t(d.label,d.labelEn)+' · '+(passage?passage.chapterTitle+' ['+passage.start+', '+passage.end+')':t('待人工定位','Manual locator needed'));
          }),
          ...evidence.samples.map(point=>t('正文取样','Reading sample')+' · '+point.chapterTitle+' ['+point.start+', '+point.end+')')
        ]:[t('本次导出未能读取逐项依据，请回原稿复核。','Dimension-level evidence is unavailable for this export. Review the manuscript.')])
      ].join('\n'));
    }
    const title = t('内部选稿会清单','Internal manuscript review list');
    const text = [title,t('当前筛选结果 · 已保存的编辑记录','Current selection · saved editorial records'),...sections].join('\n\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = title + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  for (const filter of ['review-filter','adaptation-filter']) field(filter).onchange = render;

  function labels() {
    mode.caption.textContent=t('补章文件内容','Supplement file content');
    options(mode.select,{append:['追加新章段','Append new chapters'],full:['完整新稿','Complete revised manuscript']},false);
    fileCaption.textContent=t('本次索章的补充文件','File for this material request');
    attach.textContent=t('接收补章并复核','Receive supplement for review');
    requestInputs.requestPassage.caption.textContent=t('需补读的章段或材料','Passage or material requested');
    requestInputs.verifyQuestion.caption.textContent=t('希望核实的因果','Causal question to verify');
    requestInputs.verifyQuestion.input.placeholder=t('谁的行动可能改变谁的处境？补读后怎样判断？','Whose action might change whose situation? What would confirm it?');
    source.caption.textContent=t('作品来源','Manuscript source');
    field('search').placeholder=t('稿名、题材、署名或投稿编号','Title, genre, author or submission ID');
    scope.caption.textContent=t('本次来稿范围','Material supplied');
    sourceFilter.caption.textContent=t('来源平台','Source platform');
    options(source.select,manuscriptOrigins,false);options(scope.select,manuscriptScopes,false);
    options(sourceFilter.select,manuscriptOrigins,true);
    options(field('review-filter'),decisions,true);
    options(field('adaptation-filter'),adaptation,true);
    options(field('decision'),decisions,false);
    options(field('adaptation'),adaptation,false);
    renderReceipt();
    render();
  }
  labels();
  document.addEventListener('desk:language',labels);
  function refreshVisible() { if(!root.hidden && !document.hidden && !busy)refresh(); }
  window.addEventListener('focus',refreshVisible);
  document.addEventListener('visibilitychange',refreshVisible);
  document.addEventListener('screening:projects-changed',refreshVisible);
  document.addEventListener('desk:view',event => {
    if (event.detail === 'screening' && !busy) refresh();
  });
  if (!root.hidden) refresh();
}
