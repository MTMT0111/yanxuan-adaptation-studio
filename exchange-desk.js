import {registerCopy, t} from './language.js';
import {exchangeLinks, getAuthorContact, loadExchange, makeRequestUrl, makeSubmissionUrl} from './exchange-api.mjs';
import {mountExchangeZhihu} from './exchange-zhihu.js';
import {readScreeningZhihuLookup} from './screening-zhihu.js';
import {mountStoryShelf} from './story-shelf.js';
import {storyShelf} from './story-shelf-data.mjs';
import {makePickButton,mountShelfPicks} from './shelf-picks.js';
import {staticPages} from './site-runtime.js';
import {makeAuthorSubmission} from './author-intake.mjs';
import {readManuscriptFile} from './import-manuscript.js';
import {GUIDE_OPTIONS, splitGuideHash} from './guide-state.mjs';
import {watchGuidePrefill} from './guide-prefill.js';
import {recordGuideExchangeCatalog} from './guide-assets.js';
import {isOpenGuideListing} from './guide-matcher.mjs';

registerCopy({
  '私下提交原稿':'Submit a manuscript privately','原稿文件':'Manuscript file','下载私下投稿包':'Download private submission',
  '支持私下投稿包和原稿文件，保存在此浏览器。':'Private submission packages and manuscript files are saved in this browser.',
  '填好上方作品名称和署名，选择正文。下载的投稿包包含完整原稿，请私下交给编辑，在「来稿初筛」中导入。':'Enter the title and author name above, then choose your manuscript. Give the downloaded package, including the full text, privately to the editor for import in manuscript intake.',
  '作品选片厅':'Story exchange','为下一部短剧，找到值得试拍的故事。':'Find a story and a scene worth piloting.',
  '作者投稿':'Submit a story','编辑入口':'For editors','在选作品':'Available projects',
  '查看作者公开的梗概、编辑推荐的试拍场和制作条件。':'Read public synopses, pilot-scene recommendations and production requirements.',
  '刷新目录':'Refresh listings','题材':'Genre','制作形态':'Format','适合团队':'Team fit','清除筛选':'Clear filters',
  '已播改编对照':'Released adaptations','从原著和成片里，看一场戏怎样成立。':'Compare published stories with scenes from their screen adaptations.',
  '全部镜头对照':'All scene studies','《锁金宫》 → 《千金谋》':'Suo Jin Gong → Qian Jin Mou',
  '《洗铅华》 → 《为有暗香来》':'Xi Qian Hua → Scent of Time','《执笔者》 → 《执笔》':'Zhi Bi Zhe → The Fortune Writer',
  '红果 · 01 / 00:01–00:06':'Hongguo · Ep 1 / 00:01–00:06','优酷 · 01 / 08:00':'Youku · Ep 1 / 08:00','WeTV · 01 / 15:32':'WeTV · Ep 1 / 15:32',
  '从婚后自述，读懂首集救人场的选择。':'Compare the narrator’s account of marriage with the opening rescue.',
  '雪地、红盖头、抬眼，三次切换交代重生。':'Snow, a red veil and a raised gaze establish the return to her wedding day.',
  '读编剧谈人物主动性，再看首集对峙的站位。':'Read the writer on agency and study blocking in the first episode.',
  '登记公开合作意向':'Register public interest','意向将在 GitHub Issues 公开。请使用可公开署名，勿填写联系方式、预算底价或合同内容。':'Your interest will appear publicly in GitHub Issues. Use a public name and omit contact details, confidential rates and contract terms.',
  '采购方或公开署名':'Public buyer or team name','团队身份':'Team type','拟发行渠道或市场':'Intended market or channel',
  '例如：北美英语竖屏短剧':'e.g. English-language vertical drama in North America','希望进一步了解什么':'What would you like to discuss?',
  '例如：想了解第一场样片的制作条件':'e.g. Production requirements for a pilot scene',
  '我同意公开以上意向，后续许可由双方另行确认。':'I agree to publish this interest. Both parties will confirm any rights separately.',
  '准备意向草稿':'Prepare interest draft','准备投稿草稿':'Prepare submission draft',
  '只提交有权公开的作品资料。投稿即发布到公开 GitHub Issues，编辑复核后才会进入选片厅。请保留原稿、联系方式与许可文件。':'Submit only material you may disclose. Submissions are public GitHub issues and appear in the catalog after editorial review. Keep manuscripts, contact details and permissions private.',
  '作品名称':'Story title','作者公开署名':'Public author name','作品题材':'Genre','拟改编形态':'Proposed format',
  '可公开梗概':'Public synopsis','用自己的话介绍主角、困境和关键选择，最多 600 字。':'Describe the protagonist, their dilemma and the key choice in up to 600 characters.',
  '公开作品页（选填）':'Public source page (optional)','我有权公开以上内容，同意将其作为投稿发布。':'I have the right to disclose this material and agree to publish it as a submission.',
  '编辑审阅与上架':'Editorial review and listing','试点对接进度':'Pilot progress','查找知乎题材与来源':'Explore topics and sources on Zhihu',
});

const genres = {逆袭:['逆袭','Comeback'],甜宠:['甜宠','Romance'],悬疑:['悬疑','Mystery'],现实:['现实','Realism'],古装:['古装','Period'],奇幻:['奇幻','Fantasy'],家庭:['家庭','Family'],喜剧:['喜剧','Comedy'],其他:['其他','Other']};
const formats = {'真人竖屏短剧':['真人竖屏短剧','Live-action vertical drama'],'AIGC 竖屏短剧':['AIGC 竖屏短剧','AI vertical drama'],'动画 / 漫剧':['动画 / 漫剧','Animation / motion comic'],'影视短片':['影视短片','Short film'],'待定':['待定','Open format']};
const teams = {opc:['一人公司 / OPC','Solo studio / OPC'],creator:['独立创作者','Independent creator'],producer:['制片团队','Production team'],platform:['平台采购','Platform buyer']};
const get = id => document.getElementById(id);
const node = (tag,copy) => Object.assign(document.createElement(tag),{textContent:copy || ''});
const label = (dict,key) => Object.hasOwn(dict,key) ? t(...dict[key]) : key;
function link(copy,href,external=false) {
  const a = node('a',copy);
  if (external) {
    let url;
    try { url = new URL(href); } catch { return node('span',copy); }
    if (url.protocol !== 'https:' || url.username || url.password) return node('span',copy);
    a.href = url.href;
  } else a.href = href;
  if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  return a;
}
const maxCatalogAge = 24 * 60 * 60 * 1000;
async function readSnapshot() {
  const response = await fetch(new URL('./exchange-catalogue.json',import.meta.url),
    {cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if (!response.ok) throw new Error('Catalog snapshot unavailable');
  const data = await response.json();
  const asOf = Date.parse(data?.generatedAt);
  if (!Number.isFinite(asOf) || asOf>Date.now()+300000 || data.version !== 1 || typeof data.partial !== 'boolean' ||
      !Array.isArray(data.entries) || data.counts?.entries !== data.entries.length ||
      !data.entries.every(entry=>entry && Number.isSafeInteger(entry.number) && entry.number>0 &&
        typeof entry.title==='string' && (entry.review || entry.listingMode==='author-direct') && Array.isArray(entry.requests))) throw new Error('Invalid catalog snapshot');
  return {result:data,asOf,source:'snapshot'};
}
function selectOptions(select,keys,dict,emptyLabel) {
  const value = select.value;
  select.replaceChildren(new Option(emptyLabel,''),...keys.map(key=>new Option(label(dict,key),key)));
  if (keys.includes(value)) select.value = value;
}
function setUpDraft(form,makeUrl,extra) {
  const result = form.querySelector('.ex-result');
  const clear = () => result.replaceChildren();
  form.addEventListener('input',clear);
  form.addEventListener('reset',clear);
  document.addEventListener('desk:language',clear);
  form.onsubmit = event => {
    event.preventDefault();
    clear();
    const fields = Object.fromEntries(new FormData(form));
    fields.shareConsent = form.elements.shareConsent.checked;
    try {
      const href = makeUrl({...fields,...extra()});
      const a = link(t('去 GitHub 核对并发布 ↗','Review and publish on GitHub ↗'),href,true);
      result.append(a);
      a.focus();
    } catch {
      result.textContent = t('请检查必填项并移除联系方式。来源链接须为不带参数的公开 HTTPS 页面。','Check required fields and remove contact details. Source links must be public HTTPS pages without query parameters.');
    }
  };
}

export function setupExchange() {
  const root = get('exchange');
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = 'true';
  const shelfRoot = get('story-shelf');
  mountShelfPicks(shelfRoot);
  const shelf = mountStoryShelf(shelfRoot);
  const form = get('ex-submission-form'), request = get('ex-request-form');
  const packetButton = get('ex-private-download'), fileInput = get('ex-manuscript'), packetStatus = get('ex-private-status');
  const authorGuide = node('p');
  authorGuide.className = 'guide-prefill-note';
  authorGuide.setAttribute('role','status');
  authorGuide.tabIndex = -1;
  authorGuide.translate = false;
  authorGuide.hidden = true;
  form.before(authorGuide);
  let authorIntent;
  const guidedFields = new WeakMap();
  const touchedFields = new WeakSet();
  function showAuthorGuide() {
    if (!authorIntent) return;
    const direction = {
      public: ['请核对公开梗概与授权选项，再准备公开投稿草稿。','Review the public synopsis and consent options before preparing a public submission.'],
      private: ['请填写作品名称和署名，再到下方选择原稿并下载私下投稿包。','Enter the title and author name, then choose your manuscript below and download the private submission.'],
      'self-test': ['可先在稿件审阅中自测试拍场景，或在本页核对投稿资料。','You can test a scene in manuscript review or check your submission details here.'],
    };
    const choices = [form.elements.genre,form.elements.format].filter(field=>guidedFields.get(field) === field.value)
      .map(field=>field.selectedOptions[0].textContent);
    authorGuide.textContent = [choices.length ? t('已带入导引选择','Guide choices filled in')+' · '+choices.join(' / ') : '',t(...direction[authorIntent])].filter(Boolean).join(' · ');
  }
  form.addEventListener('change',event=>{
    touchedFields.add(event.target);
    guidedFields.delete(event.target);
    showAuthorGuide();
  });
  form.addEventListener('reset',()=>{
    authorIntent = undefined;
    guidedFields.delete(form.elements.genre);
    guidedFields.delete(form.elements.format);
    touchedFields.delete(form.elements.genre);
    touchedFields.delete(form.elements.format);
    authorGuide.hidden = true;
  });
  let lastPacket;
  packetButton.onclick = async () => {
    const file = fileInput.files[0];
    if (!form.elements.title.reportValidity() || !form.elements.authorAlias.reportValidity()) return;
    if (!file) { packetStatus.textContent = t('请选择原稿文件。','Choose a manuscript file.'); fileInput.focus(); return; }
    packetButton.disabled = true;
    try {
      const title = form.elements.title.value.trim(), alias = form.elements.authorAlias.value.trim();
      const text = await readManuscriptFile(file);
      const same = lastPacket?.title === title && lastPacket.submission.authorAlias === alias && lastPacket.text === text;
      lastPacket = makeAuthorSubmission(title, alias, text, same ? lastPacket.submission.id : undefined);
      const url = URL.createObjectURL(new Blob([JSON.stringify(lastPacket)],{type:'application/json'}));
      const a = document.createElement('a');
      a.href = url; a.download = 'submission-' + lastPacket.submission.id + '.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      packetStatus.textContent = t('投稿包已下载，编号 ','Downloaded submission ') + lastPacket.submission.id;
    } catch (error) { packetStatus.textContent = error.message; }
    finally { packetButton.disabled = false; }
  };
  packetButton.disabled = false;
  const detail = get('ex-detail'), intent = get('ex-intent'), state = get('ex-state');
  const zhihu = mountExchangeZhihu(get('exchange-zhihu'));
  let catalog, catalogAsOf=0, catalogSource, error, refreshError, expiryTimer;
  let busy=false, updated=0, selectedNumber=0, lastRoute, focusDetails=false;
  const selected = () => catalog?.entries.find(row=>row.number === selectedNumber);
  const stale = () => catalog && Date.now()-catalogAsOf>=maxCatalogAge;
  const notify = (state,result=null) => {
    const detail={state,result,asOf:catalogAsOf,source:catalogSource};
    recordGuideExchangeCatalog(detail);
    document.dispatchEvent(new CustomEvent('exchange:catalog',{detail}));
  };
  function labels() {
    const choose = t('请选择','Select…');
    selectOptions(form.elements.genre,Object.keys(genres),genres,choose);
    selectOptions(form.elements.format,Object.keys(formats),formats,choose);
    selectOptions(request.elements.buyerType,Object.keys(teams),teams,choose);
  }
  function message(title,text,action) {
    const wrap = node('div'), body = node('div');
    wrap.className = 'ex-empty';
    body.append(node('strong',title),node('p',text));
    wrap.append(body);
    if (action) wrap.append(action);
    return wrap;
  }
  function renderDetail() {
    detail.replaceChildren();
    const entry = selected();
    const availabilityStale = stale();
    if (entry) zhihu.setTitle(entry.title);
    detail.hidden = !entry;
    intent.hidden = !entry || availabilityStale;
    if (intent.hidden) { intent.open=false; request.querySelector('.ex-result').replaceChildren(); }
    if (!entry) { intent.open = false; return; }
    const header = node('header');
    header.append(node('h3',entry.title),link(t('返回目录 ↑','Back to listings ↑'),'#exchange'));
    const byline = node('div',[entry.authorAlias,label(genres,entry.genre),label(formats,entry.format)].join(' · '));
    byline.className = 'ex-byline';
    const assessment = node('dl');
    assessment.className = 'ex-assessment';
    const review = entry.review;
    for (const [title,copy] of review ? [[t('建议试拍场','Suggested pilot scene'),review.pilot],[t('制作条件','Production requirements'),review.constraints],[t('编辑建议','Editorial recommendation'),review.recommendation]] : entry.scenePitch ? [[t('作者的试拍设想','Author’s proposed scene'),entry.scenePitch]] : []) {
      const item = node('div'); item.append(node('dt',title),node('dd',copy)); assessment.append(item);
    }
    const suitable = (review?.suitableFor || []).map(team=>label(teams,team));
    const credit = node('div', (review ? t('具名初评','Reviewed by') + ' · ' + review.reviewer : t('作者自荐','Author submission')) +
      (suitable.length ? '　' + t('适合','Team fit') + ' · ' + suitable.join(' / ') : ''));
    credit.className = 'ex-chips';
    const sources = node('div');
    sources.className = 'ex-links';
    const provenance=node('details'),recordsLinks=node('div');
    recordsLinks.className='ex-links';
    provenance.append(node('summary',t('作品来源与编辑记录','Sources and editorial record')),credit,recordsLinks);
    if (review) recordsLinks.append(link(t('编辑初评记录 ↗','Editorial record ↗'),review.url,true));
    recordsLinks.append(link(t('公开投稿 ↗','Public submission ↗'),entry.url,true));
    const globalLink=link(t('查看出海路径','Explore international routes'),'#global-desk');
    globalLink.onclick=()=>document.dispatchEvent(new CustomEvent('global:work',{detail:{kind:'listing',id:String(entry.number),title:entry.title}}));
    sources.append(globalLink);
    const authorOpen = isOpenGuideListing(entry);
    if (authorOpen && !availabilityStale) {
      const contact = node('button',t('联系投稿作者','Contact submitting author')+' @'+entry.authorLogin);
      contact.type='button'; contact.className='ex-solid';
      const status = node('span'); status.setAttribute('role','status');
      contact.onclick = async () => {
        if (stale()) return;
        contact.disabled=true; status.textContent=t('正在确认作者是否仍开放洽谈…','Checking the author’s availability…');
        try {
          const verified=await getAuthorContact(entry.number);
          if (!contact.isConnected || stale() || selected()?.number!==entry.number) return;
          status.textContent='';
          const reply=link(t('进入这部作品的公开对话','Open this story’s public conversation')+' · @'+verified.authorLogin,verified.url,true);
          contact.replaceWith(reply); reply.focus();
        } catch (reason) {
          contact.disabled=false;
          status.textContent=reason.code==='not_available' ? t('作者已停止公开洽谈。','The author closed public discussions.') : t('暂时无法核实对接状态，可稍后重试。','Availability could not be verified. Please try again.');
        }
      };
      sources.prepend(contact,status);
    }
    if (entry.sourceUrl) recordsLinks.append(link(t('公开作品页 ↗','Source page ↗'),entry.sourceUrl,true));
    const summary=node('section'), options=node('aside'), overview=node('div');
    overview.className='listing-overview'; summary.className='listing-summary'; options.className='listing-options';
    summary.append(byline,node('p',entry.synopsis));
    const rights=node('p',availabilityStale?t('洽谈状态待刷新','Refresh to verify availability'):authorOpen?t('作者开放洽谈','Author open to inquiries'):t('公开投稿','Public submission'));
    rights.className='dossier-state';
    options.append(rights,node('p',t('改编范围、地区与许可条件需与权利方确认。','Confirm adaptation rights, territories and terms with the rights holder.')),sources,makePickButton('issue:'+entry.number,true));
    overview.append(summary,options);
    detail.append(header,overview,assessment,provenance);
    document.dispatchEvent(new Event('shelf:rendered'));
    const interests = node('details');
    interests.append(node('summary',t('已复核意向','Reviewed expressions of interest') + ' · ' + entry.requests.length));
    const records = node('ul');
    for (const item of entry.requests) {
      const li = node('li');
      li.append(link(item.buyerAlias + ' · ' + label(teams,item.buyerType) + ' · ' + item.channel,item.url,true),node('p',item.note));
      records.append(li);
    }
    interests.append(entry.requests.length ? records : node('p',t('尚无已复核的公开意向。','No reviewed expressions of interest yet.')));
    detail.append(interests);
    if (availabilityStale) detail.append(node('p',t('请刷新目录，实时确认项目仍在选后再登记意向。','Refresh the catalog to confirm that the project is still available before registering interest.')));
    if (focusDetails) {
      focusDetails = false;
      requestAnimationFrame(()=>{ if (!detail.hidden && !root.hidden) { detail.focus({preventScroll:true}); detail.scrollIntoView({block:'start'}); } });
    }
  }
  function render() {
    state.replaceChildren();
    shelf.setCatalog(catalog?.entries || [],{state:busy?'loading':error?'error':'ready',stale:Boolean(stale())});
    get('ex-refresh').disabled = busy;
    if (busy || error) {
      const retry = error?.retryAt ? new Date(error.retryAt).toLocaleTimeString(document.documentElement.lang,{hour:'2-digit',minute:'2-digit'}) : '';
      const copy = busy ? t('正在读取已审核作品…','Loading reviewed projects…') :
        error.code === 'rate_limit' ? t('GitHub 公共读取额度已用完。','GitHub’s public read limit has been reached.') : t('暂时无法读取作品目录。','The catalog could not be loaded.');
      const repoIssues = new URL(exchangeLinks.submissionQueue);
      repoIssues.search = '';
      state.append(message(copy,busy ? t('正在核对公开投稿和编辑记录。','Checking public submissions and editorial records.') :
        retry ? t('可重试时间 ','Retry after ') + retry : t('可点击「刷新目录」重试。','Use Refresh listings to try again.'),
        busy ? null : link(t('查看仓库公开记录 ↗','View public repository records ↗'),repoIssues.href,true)));
      detail.hidden = true; intent.hidden = true;
      return;
    }
    if (!catalog) return;
    if (staticPages || catalogSource==='snapshot' || refreshError || stale()) {
      const time = new Date(catalogAsOf).toLocaleString(document.documentElement.lang,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
      const source = catalogSource==='snapshot' ? t('本站目录更新于','Site catalog updated') : t('目录实时核对于','Catalog verified live');
      state.append(node('p',source + ' ' + time));
      if (refreshError) state.append(node('p',t('实时刷新失败，当前仍显示上次核对的目录。','Live refresh failed. Showing the most recently verified catalog.')));
      if (stale()) state.append(node('p',t('目录已过期。请刷新以确认作者是否仍开放洽谈。','This catalog has expired. Refresh it to check whether authors are still open to inquiries.')));
    }
    if (catalog.partial) state.append(node('p',t('本次只核对了部分公开记录。','Only part of the public catalog could be verified on this pass.')));
    if (selectedNumber && !selected()) {
      state.append(message(t('未找到这部作品的有效公开初评','No current public assessment for this project'), t('可以返回目录查看目前已审核的作品。','Return to the catalog to see currently reviewed projects.'),link(t('返回目录','Back to listings'),'#exchange')));
    }
    renderDetail();
  }
  async function refresh(force=false) {
    if (busy || (!force && (catalog || error) && Date.now()-updated<180000)) return;
    busy = true; error = undefined; refreshError=undefined; updated=Date.now();
    notify('loading'); render();
    try {
      let next;
      if (!force) {
        try { next=await readSnapshot(); } catch { /* A first deployment may still be publishing its snapshot. */ }
      }
      if (!next) next={result:await loadExchange(),asOf:Date.now(),source:'live'};
      if (!catalog || next.asOf>=catalogAsOf || next.source==='live') {
        catalog=next.result; catalogAsOf=next.asOf; catalogSource=next.source;
      }
      notify('ready',catalog);
    } catch(problem) {
      if (force && !catalog) {
        try {
          const snapshot=await readSnapshot();
          catalog=snapshot.result; catalogAsOf=snapshot.asOf; catalogSource=snapshot.source;
        } catch { /* Both sources are unavailable. */ }
      }
      if (catalog) { refreshError=problem; notify('ready',catalog); }
      else { error=problem; catalog=undefined; notify('error'); }
    }
    finally { busy=false; updated=Date.now(); labels(); render(); }
    clearTimeout(expiryTimer);
    if (catalog && !stale()) expiryTimer=setTimeout(()=>{
      recordGuideExchangeCatalog({state:'stale'});
      render();
    },Math.max(1,catalogAsOf+maxCatalogAge-Date.now()+25));
  }
  function enter() {
    const {route} = splitGuideHash(location.hash);
    const hash = route ? '#'+route : '';
    if (hash && hash!=='#guide' && !/^#exchange(?:$|-)/.test(hash)) { lastRoute=undefined; return; }
    if (lastRoute !== hash) {
      lastRoute=hash;
      const match = /^#exchange-title-([1-9]\d*)$/.exec(hash);
      const next = match ? Number(match[1]) : 0;
      if (selectedNumber !== next) { request.reset(); intent.open=false; }
      selectedNumber=next;
      root.classList.toggle('market-reading',Boolean(next));
      focusDetails=Boolean(next);

      render();
    }
    refresh();
  }
  labels();
  watchGuidePrefill('author-intake',incoming=>{
    if (incoming.role !== 'author') return;
    const selections = {genre:GUIDE_OPTIONS.genre[incoming.genre[0]]?.[0],format:{
      'live-short':'真人竖屏短剧','aigc-short':'AIGC 竖屏短剧',animation:'动画 / 漫剧','short-film':'影视短片',undecided:'待定',
    }[incoming.format]};
    for (const [key,value] of Object.entries(selections)) {
      const field = form.elements[key];
      if (!touchedFields.has(field) && (!field.value || field.value === guidedFields.get(field))) {
        const previous = field.value;
        field.value = value || '';
        if (value) guidedFields.set(field,value);
        else guidedFields.delete(field);
        if (field.value !== previous) form.querySelector('.ex-result').replaceChildren();
      }
    }
    authorIntent = incoming.intent;
    authorGuide.hidden = false;
    showAuthorGuide();
    requestAnimationFrame(()=>{if(!form.closest('[data-pane]').hidden)authorGuide.focus({preventScroll:true});});
  });
  setUpDraft(form,makeSubmissionUrl,()=>form.elements.directListingConsent.checked ? {directListingConsent:true,discussionConsent:true} : {});
  setUpDraft(request,makeRequestUrl,()=>({targetIssue:busy || error || stale() ? 0 : selected()?.number}));
  const sourceRoute = /^#exchange-source-tools(?:\/([a-z0-9-]+))?$/;
  function syncSourceTools() {
    const match = sourceRoute.exec(location.hash);
    if (!match) return;
    const work = storyShelf.find(row=>row.id===match[1]);
    const screeningLookup = !match[1] && readScreeningZhihuLookup();
    if (work) zhihu.openTitle(work.title);
    else if (screeningLookup) zhihu.openTitle(screeningLookup.title,screeningLookup.returnTo);
    else zhihu.setTitle('',true);
  }
  document.addEventListener('shelf:source',event=>{
    // The catalogue deselects the reference during navigation to source tools.
    if (!sourceRoute.test(location.hash) && !selected()) zhihu.setTitle(event.detail?.title || '');
  });
  document.addEventListener('shelf:open-zhihu',event=>{
    location.hash = `#exchange-source-tools/${event.detail.id}`;
  });
  get('ex-refresh').onclick=()=>refresh(true);
  window.addEventListener('hashchange',enter);
  document.addEventListener('desk:view',event=>{
    syncSourceTools();
    if (event.detail==='exchange') enter(); else lastRoute=undefined;
  });
  document.addEventListener('desk:language',()=>{labels();showAuthorGuide();render();});
  syncSourceTools();
  enter();
}
