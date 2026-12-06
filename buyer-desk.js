import { registerCopy, t } from './language.js';
import { listScreeningCandidates } from './screening-intake.mjs';
import { formats } from './international-review.mjs';
import { listBuyerBriefs, saveBuyerBrief, deleteBuyerBrief, assessBuyerFit, saveCandidateSupply, emptySupply,
  buyerGenres, buyerMarkets, buyerFormats, briefGenres } from './buyer-fit.mjs';
import { GUIDE_OPTIONS } from './guide-state.mjs';
import { watchGuidePrefill } from './guide-prefill.js';

registerCopy({
  '海外采购选稿':'International acquisitions desk', '采购需求':'Buyer request', '新建需求':'New request',
  '导出英文内部清单':'Export internal list in English', '买方需求':'Buyer requirements',
  '采购方 / 内部代称':'Buyer or internal alias', '所需题材':'Requested genre', '制作形态':'Production format',
  '目标受众':'Target audience', '预算、集数及创作条件':'Budget, episode count and creative requirements',
  '只考虑尚未改编的作品':'Unadapted titles only','保存需求':'Save request','删除需求':'Delete request',
  '取消编辑':'Cancel edits','导入授权来稿':'Import authorized manuscripts','来稿与需求对照':'Manuscripts against this request',
  '来稿':'Manuscripts','稿源与作者意愿':'Supply and author interest','稿源类型':'Source type',
  '稿源凭据（内部）':'Source record (internal)','作者洽谈意愿':'Author’s interest in a discussion',
  '沟通记录出处（内部）':'Contact record (internal)','编辑核实的题材':'Genre verified by editor',
  '编辑判定适用的形态':'Formats assessed as suitable','保存稿源记录':'Save supply record','回到原文复审':'Review source passage',
});

const sourceTypes = {unknown:['待核实','Unverified'],author:['作者自投','Author'],platform:['内容平台','Content platform'],agency:['版权代理','Rights agent']};
const willingness = {unknown:['待询问','Unknown'],open:['愿意洽谈','Open to discussion'],declined:['已婉拒','Declined']};
const states = {review:['可内部复审','Internal review'],missing:['待补证','Evidence needed'],excluded:['本次暂缓','Set aside for this request']};
const findings = {met:['有依据','Supported'],missing:['待补证','Missing evidence'],mismatch:['不匹配','Mismatch'],manual:['人工复核','Check manually']};
const by = key => document.getElementById('buyer-' + key);
const mk = (tag, text) => Object.assign(document.createElement(tag),{textContent:text});
const genreNames = Object.fromEntries(Object.entries(buyerGenres).map(([zh,en]) => [zh,[zh,en]]));
const formatNames = Object.fromEntries(Object.entries(buyerFormats).map(([zh,en]) => [zh,[zh,en]]));
const guideFormats = {'live-short':'真人竖屏短剧','aigc-short':'AIGC 竖屏短剧',animation:'二维动画短剧','film-series':'长篇或短片'};
const guideConstraints = {
  open:['只考虑有明确记录表明作者愿意洽谈的来稿。','Only consider manuscripts with documented author interest in talking.'],
  'low-cost':['优先少场景、小成本。请核对主要场地、演员与制作成本。','Prefer fewer locations and lower costs. Check locations, cast and production costs.'],
  local:['筛查本浏览器导入的自有稿件，逐篇核对稿源与许可。','Screen manuscripts imported into this browser and verify source and permission for each.'],
};
const blankBrief = () => ({buyer:'',market:'en-US',genre:'any',format:'真人竖屏短剧',requireUnadapted:false,audience:'',constraints:''});
const inputs = {buyer:'name',market:'market',genre:'genre',format:'format',audience:'audience',constraints:'constraints'};
function options(id,values) {
  const select = by(id);
  const oldValue = select.value;
  select.replaceChildren(...Object.entries(values).map(([key,label])=>new Option(t(...label),key)));
  if (Object.hasOwn(values,oldValue)) select.value = oldValue;
}
function memo(brief,rows) {
  const header = [
    'Internal acquisitions list', 'Buyer · ' + brief.buyer, 'Market · ' + buyerMarkets[brief.market][1],
    'Genre · ' + (briefGenres(brief).map(genre=>buyerGenres[genre]).join(' / ') || 'Any'), 'Format · ' + buyerFormats[brief.format],
    'Unadapted titles required · ' + (brief.requireUnadapted ? 'Yes' : 'No'),
    'Audience (buyer input, original language) · ' + (brief.audience || 'Unspecified'),
    'Production and creative conditions (original language) · ' + (brief.constraints || 'Unspecified'),
  ];
  const items = rows.map(({candidate,fit},index) => [
    (index + 1) + '. ' + candidate.title + ' · ' + states[fit.status][1],
    ...fit.reasons.map(reason=>findings[reason.state][1] + ' · ' + reason.en),
  ].join('\n'));
  return [header.join('\n'),...items,'For internal selection. Confirm permission for the named recipient and intended use before sharing project materials.'].join('\n\n');
}

export function setupBuyerDesk(openReview) {
  const root = by('desk');
  const heading = by('heading');
  const guideNote = mk('div',''), guideStatus = mk('p',''), guideApply = mk('button','');
  guideNote.className='guide-prefill-note';guideNote.hidden=true;guideNote.translate=false;
  guideStatus.setAttribute('role','status');guideApply.type='button';guideApply.className='import-action';
  guideNote.append(guideStatus,guideApply);
  by('brief-details').before(guideNote);
  let briefs = [], candidates = [], briefId = '', candidateId = '';
  let newMode = false, briefDirty = false, supplyDirty = false, busy = false, token = 0;
  let briefBase, supplyBase, guideRequest, guidedDraft, currentGenres=[];
  const activeBrief = () => briefs.find(item=>item.id === briefId);
  const activeCandidate = () => candidates.find(item=>item.projectId === candidateId);
  const say = (zh,en) => { by('status').textContent = t(zh,en); };
  const confirmDiscard = () => (!briefDirty && !supplyDirty) || window.confirm(t('放弃尚未保存的编辑？','Discard unsaved edits?'));
  function genreOptions() {
    const values = {any:['不限','Any'],...genreNames};
    if (currentGenres.length>1) values.guided=[currentGenres.join(' / '),currentGenres.map(genre=>buyerGenres[genre]).join(' / ')];
    options('genre',values);
  }
  function renderGuideStatus() {
    guideNote.hidden = !guideRequest && !guidedDraft;
    guideApply.hidden = !guideRequest;
    guideApply.disabled = busy || briefDirty || supplyDirty;
    guideApply.textContent=t('将导引选择填入新需求','Fill a new request from the guide');
    guideStatus.textContent = guideRequest
      ? t('已保留当前编辑。保存或取消编辑后，可将导引选择填入新需求。','Your edits are still here. Save or cancel them to fill a new request from the guide.')
      : guidedDraft === 'register'
        ? t('已带入选片需求。填入内部代称后，点击保存需求完成本地登记。','Your selection criteria are filled in. Add an internal alias and save to register the request in this browser.')
        : t('已带入导引选择。核对并保存需求后，即可比对本机来稿。','Your guide choices are filled in. Review and save the request to compare manuscripts in this browser.');
  }
  function applyGuide() {
    if (!guideRequest || busy || briefDirty || supplyDirty) return;
    const {state,action} = guideRequest;
    guideRequest = undefined;
    guidedDraft = action || 'browse';
    briefId=''; newMode=true;
    fillBrief();
    currentGenres=state.genre.map(genre=>GUIDE_OPTIONS.genre[genre][0]);
    genreOptions();
    by('genre').value=currentGenres.length>1?'guided':(currentGenres[0] || 'any');
    by('format').value=guideFormats[state.format];
    by('market').value=state.market;
    by('constraints').value=t(...guideConstraints[state.limit]);
    briefDirty=true;
    render();
    requestAnimationFrame(()=>{if(!root.hidden)by('name').focus({preventScroll:true});});
  }
  guideApply.onclick = applyGuide;

  function setLabels() {
    options('market',buyerMarkets);
    genreOptions();
    options('format',formatNames);
    options('supply-source',sourceTypes);
    options('supply-willingness',willingness);
    options('supply-genre',{'':['使用初筛线索','Use screening lead'],...genreNames});
    for (const span of by('supply-formats').querySelectorAll('span')) span.textContent = t(...formatNames[span.dataset.format]);
  }
  for (const format of Object.keys(formats)) {
    const label = document.createElement('label');
    label.className = 'buyer-check';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.value = format;
    const span = document.createElement('span');
    span.dataset.format = format;
    label.append(check,span);
    by('supply-formats').append(label);
  }
  setLabels();
  function controls() {
    by('export').disabled = busy || !activeBrief() || !candidates.length || briefDirty || supplyDirty;
    by('open').disabled = busy || !activeCandidate() || briefDirty || supplyDirty;
    by('save').disabled = busy || (!briefDirty && !!activeBrief());
    by('supply-save').disabled = busy || !supplyDirty;
    by('supply-source-ref').required = by('supply-source').value !== 'unknown';
    by('supply-contact-ref').required = by('supply-willingness').value !== 'unknown';
    renderGuideStatus();
  }
  function fillBrief() {
    const saved = activeBrief() || blankBrief();
    briefBase = saved;
    currentGenres = saved.genres || [];
    genreOptions();
    for (const [key,id] of Object.entries(inputs)) by(id).value = saved[key];
    if (currentGenres.length>1) by('genre').value='guided';
    by('unadapted').checked = saved.requireUnadapted;
    briefDirty = false;
  }
  function fillSupply() {
    const candidate = activeCandidate();
    const supply = candidate?.supply || emptySupply();
    supplyBase = candidate;
    by('supply-source').value = supply.sourceType;
    by('supply-source-ref').value = supply.sourceRef;
    by('supply-willingness').value = supply.willingness;
    by('supply-contact-ref').value = supply.contactRef;
    by('supply-genre').value = supply.genre || '';
    for (const checkbox of by('supply-formats').querySelectorAll('input')) checkbox.checked = supply.formats.includes(checkbox.value);
    supplyDirty = false;
  }
  const sortedRows = brief => candidates.map(candidate=>({candidate,fit:assessBuyerFit(brief,candidate)}))
    .sort((a,b)=>['review','missing','excluded'].indexOf(a.fit.status)-['review','missing','excluded'].indexOf(b.fit.status));

  function render() {
    const brief = activeBrief();
    const candidate = activeCandidate();
    heading.textContent=t('采购选稿台','Acquisitions desk');
    const opts = briefs.map(item => new Option(item.buyer + ' · ' + t(...buyerMarkets[item.market]) + ' · ' + t(item.format,buyerFormats[item.format]), item.id));
    if (!brief) opts.unshift(new Option(t('新需求','New request'),''));
    by('brief-select').replaceChildren(...opts);
    by('brief-select').value = briefId;
    by('brief-select').disabled = !briefs.length;
    by('delete').hidden = !brief;
    by('cancel').hidden = !briefs.length && !briefDirty;
    if (!brief) by('brief-details').open = true;
    by('caption').textContent = brief ? [brief.buyer,t(...buyerMarkets[brief.market]),t(brief.format,buyerFormats[brief.format])].join(' · ') : '';
    by('results').hidden = !brief || !candidates.length;
    by('empty').hidden = !!brief && !!candidates.length;
    by('import').hidden = !!candidates.length;
    by('empty-message').textContent = !brief ? t('保存采购需求后，可比对本机来稿。','Save a request to compare local manuscripts.') :
      t('此浏览器尚无初筛来稿。','No screened manuscripts in this browser.');
    if (brief && candidate) {
      const criteria = [[t('采购条件','Requirements'),[
        t(...buyerMarkets[brief.market]),t(brief.format,buyerFormats[brief.format]),
        briefGenres(brief).map(genre=>t(genre,buyerGenres[genre])).join(' / ') || t('题材不限','Any genre'),
        brief.requireUnadapted ? t('只收未改编作品','Unadapted only') : '',
      ].filter(Boolean).join(' · ')]];
      if (brief.audience) criteria.push([t('目标受众','Target audience'),brief.audience]);
      if (brief.constraints) criteria.push([t('制作条件','Production conditions'),brief.constraints]);
      by('criteria').replaceChildren(...criteria.flatMap(([key,value])=>{
        const detail = mk('dd',value);
        detail.translate = false;
        return [mk('dt',key),detail];
      }));
      const rows = sortedRows(brief);
      const counts = ['review','missing','excluded'].map(state=>t(...states[state])+' '+rows.filter(r=>r.fit.status===state).length);
      by('count').textContent = counts.join(' · ');
      by('titles').replaceChildren(...rows.map(row => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-current',String(row.candidate.projectId === candidateId));
        const name = mk('strong',row.candidate.title);
        name.translate = false;
        btn.append(name,mk('small',t(...states[row.fit.status])));
        btn.onclick = () => {
          if (candidateId === row.candidate.projectId || (supplyDirty && !window.confirm(t('放弃未保存的稿源记录？','Discard unsaved supply edits?')))) return;
          candidateId = row.candidate.projectId;
          fillSupply();
          by('supply-details').open = false;
          render();
          by('title').focus();
        };
        li.append(btn);
        return li;
      }));
      const fit = rows.find(row=>row.candidate.projectId===candidateId).fit;
      by('title').textContent = candidate.title;
      by('fit').textContent = t(...states[fit.status]);
      by('reasons').replaceChildren(...fit.reasons.map(reason=>{
        const li = document.createElement('li');
        li.append(mk('small',t(...findings[reason.state])),mk('span',t(reason.zh,reason.en)));
        return li;
      }));
    }
    controls();
  }
  async function refresh() {
    const seq = ++token;
    const [nextBriefs,nextCandidates] = await Promise.all([listBuyerBriefs(),listScreeningCandidates()]);
    if (seq !== token) return;
    briefs = nextBriefs;
    candidates = nextCandidates;
    if (!newMode && !activeBrief() && !briefDirty) briefId = briefs[0]?.id || '';
    if (!activeCandidate()) {candidateId = candidates[0]?.projectId || ''; supplyDirty = false;}
    if (!briefDirty) fillBrief();
    if (!supplyDirty) fillSupply();
    render();
  }
  async function action(work) {
    if (busy) return;
    busy = true;
    root.inert = true;
    try { await work(); }
    catch (error) {
      if (error.name === 'ProjectConflictError') {
        await refresh().catch(()=>{});
        say('其他标签页已更改记录。取消当前编辑后可查看最新版本。','Another tab changed this record. Cancel your edits to review the latest version.');
      } else by('status').textContent = error.message || t('操作失败，请重试。','The operation failed. Please retry.');
    } finally { busy = false; root.inert = false; controls(); }
  }
  by('form').oninput = () => {briefDirty = true; by('cancel').hidden = false; controls();};
  by('supply-form').oninput = () => {supplyDirty = true; controls();};
  by('form').onsubmit = ev => {
    ev.preventDefault();
    action(async()=>{
      const values = Object.fromEntries(Object.entries(inputs).map(([key,id])=>[key,by(id).value.trim()]));
      if (values.genre==='guided') {values.genre='any';values.genres=currentGenres;}
      if (!values.buyer) {say('请填写采购方或内部代称。','Enter the buyer or an internal alias.');return;}
      const saved = await saveBuyerBrief({...values,id:briefBase?.id,revision:briefBase?.revision,requireUnadapted:by('unadapted').checked});
      briefId = saved.id;
      guidedDraft=undefined;
      briefDirty = newMode = false;
      by('brief-details').open = false;
      await refresh();
      say('需求已保存在本浏览器。','Request saved in this browser.');
    });
  };
  by('supply-form').onsubmit = ev => {
    ev.preventDefault();
    action(async()=>{
      if (!supplyBase) return;
      await saveCandidateSupply(supplyBase.projectId,supplyBase.revision,{
        sourceType:by('supply-source').value,sourceRef:by('supply-source-ref').value.trim(),willingness:by('supply-willingness').value,
        contactRef:by('supply-contact-ref').value.trim(),genre:by('supply-genre').value,
        formats:Array.from(by('supply-formats').querySelectorAll('input:checked'),input=>input.value),
      });
      supplyDirty = false;
      await refresh();
      document.dispatchEvent(new Event('screening:projects-changed'));
      say('稿源记录已保存。','Supply record saved.');
    });
  };
  by('cancel').onclick = () => {
    guidedDraft=undefined;
    briefDirty = newMode = false;
    if (!activeBrief()) briefId = briefs[0]?.id || '';
    fillBrief();render();
    by('brief-details').open = !activeBrief();
  };
  by('supply-cancel').onclick = () => {fillSupply();render();};
  by('new').onclick = () => {
    if (!confirmDiscard()) return;
    briefId = '';guidedDraft=undefined;
    newMode = true;
    fillBrief();fillSupply();render();by('name').focus();
  };
  by('brief-select').onchange = () => {
    if (!confirmDiscard()) {by('brief-select').value = briefId;return;}
    briefId = by('brief-select').value;guidedDraft=undefined;
    newMode = false;
    fillBrief();fillSupply();render();
    by('brief-details').open = false;
  };
  by('delete').onclick = () => action(async()=>{
    const brief = activeBrief();
    if (!brief || !window.confirm(t('删除这份采购需求？','Delete this buyer request?') + ' ' + brief.buyer)) return;
    await deleteBuyerBrief(brief.id,briefBase.revision);
    briefId = '';
    briefDirty = newMode = false;
    await refresh();
    say('需求已删除。','Request removed.');
  });
  by('export').onclick = () => {
    const brief = activeBrief();
    if (!brief || !candidates.length || briefDirty || supplyDirty) return;
    const url = URL.createObjectURL(new Blob(['\uFEFF',memo(brief,sortedRows(brief))],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'internal-acquisitions-'+brief.market+'.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  by('open').onclick = () => action(async()=>{
    if (briefDirty || supplyDirty || !activeBrief() || !activeCandidate()) return;
    await openReview(activeCandidate(),activeBrief());
  });
  const reload = () => {if (!root.hidden && !busy) refresh().catch(()=>say('本机资料暂时无法读取。','Local records could not be loaded.'));};
  document.addEventListener('desk:view',reload);
  document.addEventListener('screening:projects-changed',reload);
  document.addEventListener('desk:language',()=>{setLabels();render();});
  window.addEventListener('focus',reload);
  watchGuidePrefill('buyer-desk',(state,{action}={})=>{
    if (state.role !== 'buyer') return;
    guideRequest={state,action};
    applyGuide();
    renderGuideStatus();
  });
  reload();
}
