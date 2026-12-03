import {registerCopy,t} from './language.js';
import {openPilotRecord,recordPilotReference,completePilotScreen,correctPilotDecision,summarizePilot,exportPilot} from './pilot-review.mjs';

const words = {
  '登记初筛':'Log first read','独立复核':'Independent review','结果与校对':'Results and corrections',
  '匿名编号':'Anonymous ID','仅用字母、数字、短横或下划线':'Letters, numbers, hyphens or underscores',
  '试点批次':'Pilot cohort','稿件版本':'Manuscript version','已读范围':'Reading scope',
  '例如：全文或第 1、8、16 章':'Full text or chapters 1, 8 and 16',
  '样本用途':'Sample set','留出验证':'Holdout','练习':'Practice','初筛流程':'First-read workflow',
  '使用工作台':'With workbench','常规阅读':'Standard reading','首次判断':'First decision',
  '入选复审':'Advance','暂缓':'Hold','独立结论':'Independent decision','应复审':'Advance','应暂缓':'Hold',
  '材料不足':'Insufficient material','章段与判断理由':'Passage locator and rationale',
  '初筛待补证':'First read needs evidence','复核待补证':'Review needs evidence','补录初筛':'Complete a first read',
  '选择初筛待补稿件':'Choose a first read needing evidence','补证后初筛结论':'First decision after further evidence',
  '保存补证结论':'Save supported decision',
  '补证沿用原版本和已读范围。若改稿或追加章节，请在新批次用带版本后缀的新编号登记，两位编辑重新独立阅读。':'Complete an entry using the same version and reading scope. For revised text or additional chapters, open a new cohort, use a new ID with a version suffix and obtain two independent reads.',
  '补录保留最初的材料不足记录和首读用时。':'The original insufficient decision and first-read time are retained.',
  '待补与待复核分项计数，同一稿件可同时出现。双方已有明确结论的留出稿才计入矩阵和首次一致数。':'The status counts can overlap. The matrix and original agreement include only holdouts with a clear decision from both readers.',
  '如：第二章末，主角拒绝签字并承担违约后果。':'For example: at the end of chapter two, the lead refuses to sign and accepts the penalty.',
  '有效阅读分钟（选填）':'Active reading minutes (optional)','登记并锁定':'Log and lock',
  '选择待复核稿件':'Choose a pending manuscript','保存独立结论':'Save independent review','用于配对的稿件':'Paired manuscript',
  '按同类型、同形态和同等取样范围划入同一批次。仅登记匿名章段与理由。':'Group comparable genres, formats and reading scopes in one cohort. Record anonymous passage locators and reasons.',
  '请独立阅读同一版本并提交结论。复核时隐藏了初筛意见、阅读流程和读时。':'Read the same version independently. The first decision, workflow and reading time are hidden during review.',
  '比较流程':'Comparison workflow','导出本批 JSON':'Export cohort JSON','留出稿件':'Holdouts','已配对':'Paired',
  '入选精确率':'Precision','误筛率':'False positive rate','漏筛率':'Miss rate','尚未复核':'Pending reference',
  '初筛与独立复核':'First read vs. reference','初筛结论':'First decision','复核应复审':'Reference: advance','复核应暂缓':'Reference: hold',
  '首读用时':'First-read time','按流程查看首读中位分钟及有效计时篇数。':'Median active first-read minutes by workflow, with the number timed.',
  '分钟':'minutes','批次记录':'Cohort records','校对':'Correct entry','校对阶段':'Stage to correct','初筛':'First read',
  '登记结论':'Recorded decision','记录校对':'Correct a recorded decision','校对原因':'Reason for correction','保存校对':'Save correction','关闭':'Close',
  '试点流程':'Pilot workflow','选择结论':'Choose a decision','选择记录':'Choose a record','同一部稿使用同一匿名编号。':'Use one anonymous ID per work.',
  '由已锁定的原始意见更正录入，旧值与原因保留在导出记录中。':'Use the original sealed notes. Previous values and reasons are included in the export.',
  '配对结果只统计本批留出稿，与另一位编辑的判断对照。':'Paired results compare holdout manuscripts in this cohort against an independent editorial decision.',
  '由协调人录入两位编辑分别封存的意见。记录保存在此浏览器，可按批次导出。':'A coordinator enters the two editors’ independently sealed decisions. Records stay in this browser and can be exported by cohort.',
};
registerCopy(words);
const tr=label=>t(label,words[label]||label);
const text=(tag,value,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el;};
const option=(value,label)=>new Option(label,value);
const arms=['tool','manual'];
const armLabel=arm=>tr(arm==='tool'?'使用工作台':'常规阅读');
const setLabel=value=>tr(value==='holdout'?'留出验证':'练习');
const verdictLabel=(value,reference=false)=>tr(value==='insufficient'?'材料不足':value==='advance'?(reference?'应复审':'入选复审'):(reference?'应暂缓':'暂缓'));
const scopeKey=new URL('.',import.meta.url).pathname;

// Read and compare revisions within one IndexedDB transaction so competing tabs cannot overwrite each other.
let opening;
function database(){
  if(opening)return opening;
  opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('yanxuan-review-pilot:'+scopeKey,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('records',{keyPath:'code'});
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();opening=undefined;};
      resolve(db);
    };
    request.onerror=()=>{opening=undefined;reject(request.error);};
  });
  return opening;
}
async function listRecords(){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const req=db.transaction('records').objectStore('records').getAll();
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function putRecord(record,expected){
  const db=await database();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('records','readwrite'),store=tx.objectStore('records');
    let problem;
    tx.oncomplete=resolve;tx.onabort=()=>reject(problem||tx.error||Error('storage'));
    const get=store.get(record.code);
    get.onsuccess=()=>{
      if((get.result?.revision||0)!==expected){
        problem=Error(expected===0?'duplicate':'conflict');tx.abort();return;
      }
      store.put(record);
    };
  });
}
const choices=(reference=false,includeInsufficient=true)=>'<option value="">选择结论</option><option value="advance">'+(reference?'应复审':'入选复审')+'</option><option value="hold">'+(reference?'应暂缓':'暂缓')+'</option>'+(includeInsufficient?'<option value="insufficient">材料不足</option>':'');
function readingFields(reference=false,label=reference?'独立结论':'首次判断',completion=false){
  return '<label>'+ label +'<select name="verdict" required>'+choices(reference,!completion)+'</select></label>'+
    (completion?'':'<label>有效阅读分钟（选填）<input type="number" name="minutes" min="0.01" max="10080" step="any" inputmode="decimal"></label>')+
    '<label class="pilot-wide">章段与判断理由<textarea name="evidence" maxlength="240" rows="2" required placeholder="如：第二章末，主角拒绝签字并承担违约后果。"></textarea></label>';
}
const app=document.getElementById('pilot-review-app');
if(app)mount(app);
function mount(root){
  root.innerHTML='<div class="pilot-tabs" role="group" aria-label="试点流程"><button type="button" data-pilot-view="intake" aria-pressed="true">登记初筛</button><button type="button" data-pilot-view="review" aria-pressed="false">独立复核</button><button type="button" data-pilot-view="results" aria-pressed="false">结果与校对</button></div>'+
    '<section class="pilot-pane" data-pilot-pane="intake"><h2>登记初筛</h2><p>按同类型、同形态和同等取样范围划入同一批次。仅登记匿名章段与理由。</p>'+
    '<p>由协调人录入两位编辑分别封存的意见。记录保存在此浏览器，可按批次导出。</p><form id="pilot-intake" class="pilot-form"><label>匿名编号<input required name="code" maxlength="40" pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,39}" placeholder="仅用字母、数字、短横或下划线" autocomplete="off"></label>'+
    '<label>试点批次<input required name="batch" maxlength="48" placeholder="P01"></label><label>稿件版本<input required name="version" maxlength="40" placeholder="v1"></label>'+
    '<label>已读范围<input required name="scope" maxlength="80" placeholder="例如：全文或第 1、8、16 章"></label>'+
    '<label>样本用途<select name="group"><option value="holdout">留出验证</option><option value="practice">练习</option></select></label>'+
    '<label>初筛流程<select name="arm"><option value="tool">使用工作台</option><option value="manual">常规阅读</option></select></label>'+
    readingFields()+'<button class="pilot-primary" type="submit">登记并锁定</button></form>'+
    '<p>补证沿用原版本和已读范围。若改稿或追加章节，请在新批次用带版本后缀的新编号登记，两位编辑重新独立阅读。</p>'+
    '<section hidden id="pilot-followup"><h3>补录初筛</h3><p>补录保留最初的材料不足记录和首读用时。</p>'+
    '<label class="pilot-pick">选择初筛待补稿件<select id="pilot-screen-queue"></select></label><p id="pilot-screen-summary"></p>'+
    '<form id="pilot-screen-completion" class="pilot-form" hidden>'+readingFields(false,'补证后初筛结论',true)+'<button class="pilot-primary" type="submit">保存补证结论</button></form></section></section>'+
    '<section hidden class="pilot-pane" data-pilot-pane="review"><h2>独立复核</h2><p>请独立阅读同一版本并提交结论。复核时隐藏了初筛意见、阅读流程和读时。</p>'+
    '<p>补证沿用原版本和已读范围。若改稿或追加章节，请在新批次用带版本后缀的新编号登记，两位编辑重新独立阅读。</p>'+
    '<label class="pilot-pick">选择待复核稿件<select id="pilot-queue"></select></label><p id="pilot-review-summary"></p>'+
    '<form id="pilot-reference" class="pilot-form" hidden>'+readingFields(true)+'<button class="pilot-primary" type="submit">保存独立结论</button></form></section>'+
    '<section hidden class="pilot-pane" data-pilot-pane="results"><h2>结果与校对</h2><p>配对结果只统计本批留出稿，与另一位编辑的判断对照。</p>'+
    '<div class="pilot-tools"><label>试点批次<select id="pilot-cohort"></select></label><label>比较流程<select id="pilot-arm"><option value="tool">使用工作台</option><option value="manual">常规阅读</option></select></label><button id="pilot-export" type="button">导出本批 JSON</button></div>'+
    '<p>待补与待复核分项计数，同一稿件可同时出现。双方已有明确结论的留出稿才计入矩阵和首次一致数。</p><div id="pilot-results"></div></section><p role="status" id="pilot-status"></p>'+
    '<dialog id="pilot-correction"><form class="pilot-form"><h2 class="pilot-wide">记录校对</h2><p class="pilot-wide" id="pilot-correct-id"></p><p class="pilot-wide">由已锁定的原始意见更正录入，旧值与原因保留在导出记录中。</p>'+
    '<label class="pilot-wide">校对阶段<select name="stage"></select></label>'+readingFields(true,'登记结论')+'<label class="pilot-wide">校对原因<input required name="reason" maxlength="180"></label>'+
    '<div class="pilot-tools pilot-wide"><button type="submit" class="pilot-primary">保存校对</button><button id="pilot-cancel" type="button">关闭</button></div><p id="pilot-correct-status" role="status" class="pilot-wide"></p></form></dialog>';
  const by=id=>root.querySelector('#pilot-'+id);
  const intake=by('intake'),ref=by('reference'),queue=by('queue'),batch=by('cohort'),arm=by('arm'),dialog=by('correction'),correction=dialog.querySelector('form');
  const completion=by('screen-completion'), screenQueue=by('screen-queue');
  const read=form=>Object.fromEntries(new FormData(form));
  let rows=[], view='intake', selectedReview, selectedScreen, fixing, refreshId=0, busy=false;
  const writeStatus=(message,target=by('status'))=>{target.textContent=message;};
  function errorMessage(error){
    if(error?.message==='duplicate')return t('该匿名编号已登记。可在批次记录中核对。','This ID is already registered. Check the cohort records.');
    if(error?.message==='conflict')return t('这篇稿的记录已更新。请核对最新版本后重试。','This record changed. Review the latest version before retrying.');
    if(error?.message==='different-material')return t('版本或已读范围变化，请在新批次另行登记。','The version or scope changed. Register a new entry in a new cohort.');
    if(error?.message==='unchanged')return t('决定、依据和耗时均未变动。','Decision, rationale and time are unchanged.');
    if(['scope','code','batch','version','reason','evidence','minutes','verdict'].includes(error?.message))return t('请核对编号、章段理由及有效读时，必填内容应包含文字。','Check the ID, passage rationale and time. Required fields need text.');
    return t('无法读写本机记录。请检查浏览器存储权限再重试。','Local records are unavailable. Check browser storage and retry.');
  }
  async function refresh(){
    const ticket=++refreshId;
    try{const current=await listRecords();if(ticket!==refreshId)return;rows=current;render();}
    catch(error){if(ticket===refreshId)writeStatus(errorMessage(error));}
  }
  function changeView(next){
    view=next;writeStatus('');
    root.querySelectorAll('[data-pilot-pane]').forEach(el=>{el.hidden=el.dataset.pilotPane!==view;});
    root.querySelectorAll('[data-pilot-view]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.pilotView===view)));
    if(view!=='review'){ref.reset();selectedReview=null;queue.value='';}
    render();void refresh();
  }
  root.querySelectorAll('[data-pilot-view]').forEach(el=>{el.onclick=()=>changeView(el.dataset.pilotView);});
  function setScreen(row){
    selectedScreen=row;completion.reset();completion.hidden=!row;
    by('screen-summary').textContent=row ? [row.batch,row.version,row.scope,row.screen.evidence].join(' · ') : '';
  }
  screenQueue.onchange=()=>{setScreen(rows.find(row=>row.code===screenQueue.value));writeStatus('');};
  function showScreenQueue(){
    const pending=rows.filter(row=>row.screen.verdict==='insufficient');
    by('followup').hidden=!pending.length;
    const selected=pending.find(row=>row.code===selectedScreen?.code);
    screenQueue.replaceChildren(option('',tr('选择记录')),...pending.map(row=>option(row.code,row.code+' · '+row.version)));
    screenQueue.value=selected?.code || '';
    if(!selected || selected.revision!==selectedScreen?.revision)setScreen(selected);
  }
  function setReference(row){
    selectedReview=row;ref.reset();ref.hidden=!row;
    by('review-summary').textContent=row ? [row.batch,row.version,row.scope].join(' · ') : '';
  }
  queue.onchange=()=>{setReference(rows.find(r=>r.code===queue.value));writeStatus('');};
  function showQueue(){
    const pending=rows.filter(row=>!row.reference || row.reference.verdict==='insufficient');
    const selected=pending.find(r=>r.code===selectedReview?.code);
    queue.replaceChildren(option('',pending.length ? tr('选择记录') : t('暂无待复核记录','No manuscripts awaiting review')),
      ...pending.map(r=>option(r.code,r.code+' · '+r.version)));
    queue.disabled=!pending.length;queue.value=selected?.code || '';
    if(!selected || selected.revision!==selectedReview?.revision)setReference(selected);
    else by('review-summary').textContent=[selected.batch,selected.version,selected.scope].join(' · ');
  }
  function matrixTable(stats){
    const table=document.createElement('table');table.className='pilot-matrix';
    table.append(text('caption',tr('初筛与独立复核')));
    const head=table.createTHead().insertRow();
    for(const key of ['初筛结论','复核应复审','复核应暂缓']){const th=text('th',tr(key));th.scope='col';head.append(th);}
    const body=table.createTBody();
    for(const [label,a,b] of [['入选复审','tp','fp'],['暂缓','fn','tn']]){
      const r=body.insertRow(),h=text('th',tr(label));h.scope='row';r.append(h,text('td',stats.matrix[a]),text('td',stats.matrix[b]));
    }
    return table;
  }
  function addMetric(list,label,value,detail){
    const card=text('div','','pilot-metric');card.append(text('dt',tr(label)),text('dd',value),text('small',detail));list.append(card);
  }
  function percent(r){return r.value===null?'—':Math.round(r.value*1000)/10+'%';}
  function showResults(){
    const batches=[...new Set(rows.map(row=>row.batch))].sort();
    const selected=batches.includes(batch.value)?batch.value:batches[0]||'';
    batch.replaceChildren(...(batches.length ? batches.map(v=>option(v,v)) : [option('',t('暂无批次','No cohorts'))]));
    batch.value=selected;batch.disabled=!selected;arm.disabled=!selected;by('export').disabled=!selected;
    const output=by('results');output.replaceChildren();
    if(!selected){output.append(text('p',t('登记第一份匿名稿件后，可查看配对判断和实测读时。','Log a manuscript to compare editorial decisions and measured reading time.'),'pilot-empty'));return;}
    const stats=summarizePilot(rows,selected,arm.value);
    const metrics=text('dl','','pilot-metrics');
    const waiting=[tr('初筛待补证')+' '+stats.screenInsufficient,tr('复核待补证')+' '+stats.referenceInsufficient,tr('尚未复核')+' '+stats.pending].join(' · ');
    addMetric(metrics,'已配对',stats.paired+' / '+stats.enrolled,waiting);
    for(const [label,rate] of [['入选精确率',stats.precision],['误筛率',stats.falsePositiveRate],['漏筛率',stats.missRate]]){
      addMetric(metrics,label,percent(rate),rate.denominator ? rate.numerator+' / '+rate.denominator : t('暂无可计算样本','No eligible denominator'));
    }
    const detail=text('div','','pilot-detail'),time=text('section','','pilot-time');
    time.append(text('h3',tr('首读用时')),text('p',tr('按流程查看首读中位分钟及有效计时篇数。')));
    for(const key of arms){
      const measured=summarizePilot(rows,selected,key).readingMinutes;
      const line=text('p','','pilot-time-row'),duration=measured.median===null?'—':String(Number(measured.median.toFixed(2)))+' '+tr('分钟');
      line.append(text('span',armLabel(key)),text('strong',duration),text('small','n = '+measured.count));time.append(line);
    }
    const comparison=text('div','','pilot-comparison'),agreement=stats.originalAgreement;
    const explained=agreement.denominator ? t('首次明确结论一致 '+agreement.numerator+' / '+agreement.denominator+' 篇','Original decisions agreed on '+agreement.numerator+' / '+agreement.denominator+' works') : t('首次明确结论一致数待配对','Original agreement awaits paired decisions');
    comparison.append(matrixTable(stats),text('p',explained));
    detail.append(comparison,time);
    const list=text('details','','pilot-records'),summary=text('summary',tr('批次记录')+' · '+rows.filter(r=>r.batch===selected).length);
    list.append(summary);
    for(const row of rows.filter(r=>r.batch===selected)){
      const item=text('div','','pilot-record');
      const label=text('span','');label.append(text('strong',row.code),text('small',[row.version,setLabel(row.group),armLabel(row.arm)].join(' · ')));
      const first=row.screen.verdict==='insufficient'?tr('初筛待补证'):verdictLabel(row.screen.verdict);
      const outcome=!row.reference ? tr('尚未复核') : row.reference.verdict==='insufficient'?tr('复核待补证'):verdictLabel(row.reference.verdict,true);
      const btn=text('button',tr('校对'));btn.type='button';btn.onclick=()=>openCorrection(row);
      item.append(label,text('span',first+' → '+outcome),btn);list.append(item);
    }
    output.append(metrics,detail,list);
  }
  function render(){if(view==='intake')showScreenQueue();if(view==='review')showQueue();if(view==='results')showResults();}
  batch.onchange=arm.onchange=showResults;
  async function commit(make,expected,onSuccess,target=by('status')){
    if(busy)return;busy=true;
    try{
      const next=make();
      await putRecord(next,expected);
      onSuccess(next);await refresh();
    }catch(error){writeStatus(errorMessage(error),target);if(error.message==='conflict')await refresh();}
    finally{busy=false;}
  }
  intake.onsubmit=event=>{
    event.preventDefault();
    const fields=read(intake);
    void commit(()=>openPilotRecord(fields),0,row=>{
      intake.reset();
      for(const name of ['batch','version','scope','group','arm'])intake.elements[name].value=fields[name];
      writeStatus(t('已锁定初筛','First decision locked')+' · '+row.code);
      intake.elements.code.focus();
    });
  };
  ref.onsubmit=event=>{
    event.preventDefault();const prior=selectedReview;if(!prior)return;
    const fields={...read(ref),version:prior.version,scope:prior.scope};
    void commit(()=>recordPilotReference(prior,fields),prior.revision,row=>{
      setReference(null);writeStatus(t('独立复核已保存','Independent review saved')+' · '+row.code);
    });
  };
  completion.onsubmit=event=>{
    event.preventDefault();const prior=selectedScreen;if(!prior)return;
    const fields={...read(completion),version:prior.version,scope:prior.scope};
    void commit(()=>completePilotScreen(prior,fields),prior.revision,row=>{
      setScreen(null);writeStatus(t('已保存初筛补证','First-read evidence saved')+' · '+row.code);
    });
  };
  function fillCorrection(){
    const stage=correction.elements.stage.value;
    const prior=fixing[stage];
    correction.elements.verdict.replaceChildren(...['advance','hold','insufficient'].map(v=>option(v,verdictLabel(v,stage==='reference'))));
    for(const name of ['verdict','evidence','minutes'])correction.elements[name].value=prior[name]??'';
    correction.elements.reason.value='';
    by('correct-status').textContent='';
  }
  function openCorrection(row){
    fixing=row;by('correct-id').textContent=[row.code,row.version,row.scope].join(' · ');
    correction.elements.stage.replaceChildren(option('screen',tr('初筛')),...(row.reference?[option('reference',tr('独立复核'))]:[]));
    fillCorrection();dialog.showModal();
  }
  correction.elements.stage.onchange=fillCorrection;by('cancel').onclick=()=>dialog.close();
  correction.onsubmit=e=>{
    e.preventDefault();const fields=read(correction),prior=fixing;
    void commit(()=>correctPilotDecision(prior,fields.stage,fields,fields.reason),prior.revision,row=>{
      dialog.close();writeStatus(t('已保留更正记录','Correction recorded')+' · '+row.code);
    },by('correct-status'));
  };
  by('export').onclick=async()=>{
    try {
      const cohort=batch.value,records=await listRecords();
      if(!cohort || !records.some(row=>row.batch===cohort))return;
      const payload=exportPilot(records,cohort),blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
      const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download='pilot-review-'+new Date().toISOString().slice(0,10)+'.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(href),2000);
      writeStatus(t('试点记录已导出','Pilot records exported')+' · '+cohort);
    } catch(error){writeStatus(errorMessage(error));}
  };
  document.addEventListener('desk:view',e=>{if(e.detail==='pilot-review')void refresh();});
  document.addEventListener('desk:language',()=>{writeStatus('');by('correct-status').textContent='';render();});
  window.addEventListener('focus',()=>{if(!root.closest('[hidden]'))void refresh();});
  if(!root.closest('[hidden]'))void refresh();
}
