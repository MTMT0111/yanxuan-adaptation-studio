import { registerCopy, t } from './language.js';
import { siteFetch, staticPages } from './site-runtime.js';
import { channelProfiles } from './platform-playbook-data.mjs';
import {
  anchors, buildInternationalBrief, buildLocalizationTask, dimensions, emptyReview, markets,
  observedStatus, platformPilotFromHash, requestGenres, requestedGenres, sceneKey, shareable,
  statuses, validSnapshot,
} from './international-review.mjs';

const copy = {
  '海外采购简报':'International acquisition brief',
  '目标市场':'Target market', '出海参考':'International references',
  '出海资料库':'International references', '查看填写实例':'View a worked brief',
  '本场评审':'Scene review', '记录每项判断的依据与出处。可逐项选择附给采购方的笔记。':'Record each observation and its source. Choose which notes the buyer may receive.',
  '英文提案':'English pitch', '一句话故事梗概':'One-sentence English logline',
  '编辑推荐或暂缓理由':'Editorial rationale in English', '本地化处理':'Localization note in English',
  '预览英文简报':'Preview English brief', '下载英文简报':'Download English brief',
  '导出本地化任务':'Export localization task', '证据状态':'Evidence status', '出处与观察':'Source and observation',
  '记录来源、所见事实或待补证的差异':'Record a source, observation or unresolved difference',
  '附给已获准的接收方':'Include for the cleared recipient', '通过条件':'Acceptance anchor',
  '模型试拟英文提案':'Draft with a language model', '模型服务':'Model provider',
  '发送选段并试拟':'Send passage and draft', '采用建议并替换三项英文文本':'Apply suggestion and replace all three fields',
};
for (const pair of [...Object.values(markets), ...Object.values(statuses), ...Object.values(anchors), ...dimensions.flatMap(d => [d.label,d.test])]) {
  copy[pair[0]] = pair[1];
}
registerCopy(copy);

const get = name => document.getElementById('overseas-' + name);
const fields = ['logline','rationale','localization'];

function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}
function addOptions(select, entries) {
  for (const [value,label] of Object.entries(entries)) select.add(new Option(label[0],value));
}
function download(text,filename) {
  const url = URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
  const link = node('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

export function createOverseasDesk(onChange,onMarketChange,workIdentity,onBriefDownload) {
  const root = get('desk');
  const proposalContent = document.getElementById('coop-content');
  const proposalEmpty = document.getElementById('coop-empty');
  const records = new Map();
  const activeRequests = new Map();
  const requestPanel = node('div');
  requestPanel.className = 'overseas-caption';
  requestPanel.id = 'overseas-request';
  requestPanel.hidden = true;
  get('context').after(requestPanel);
  const pilotPanel = node('div');
  pilotPanel.id = 'overseas-platform-pilot';
  pilotPanel.className = 'overseas-caption project-feedback';
  pilotPanel.translate = false;
  pilotPanel.hidden = true;
  const pilotLabel = node('strong');
  const pilotNote = node('p');
  pilotNote.setAttribute('role','status');
  const pilotActions = node('div');
  pilotActions.className = 'coop-actions';
  const applyPilot = node('button');
  const dismissPilot = node('button');
  const removePilot = node('button');
  applyPilot.id = 'overseas-platform-apply';
  dismissPilot.id = 'overseas-platform-dismiss';
  removePilot.id = 'overseas-platform-remove';
  for (const button of [applyPilot,dismissPilot,removePilot]) {
    button.type = 'button';
    button.className = 'import-action';
    pilotActions.append(button);
  }
  pilotPanel.append(pilotLabel,pilotNote,pilotActions);
  proposalEmpty.before(pilotPanel);
  const rows = new Map();
  let context;
  let key;
  let review;
  let market = 'en-US';
  let modelRequest;
  let modelSignature;
  let suggestion;
  let pendingPilot;
  let providersLoaded = false;
  addOptions(get('market'),markets);
  let handoff=0;
  get('global-route').onclick=async event=>{
    event.preventDefault();
    const source=context, targetMarket=market, from=location.hash, token=++handoff;
    if (!source?.title || !source.sourceText) return;
    try {
      const identity=await workIdentity(source.sourceText);
      if (!identity || token!==handoff || source!==context || targetMarket!==market || from!==location.hash) return;
      document.dispatchEvent(new CustomEvent('global:work',{detail:{...identity,title:source.title,market:targetMarket}}));
      location.hash='global-desk';
    } catch { get('scope').textContent=t('无法识别当前稿件，请重试。','Could not identify the current manuscript. Try again.'); }
  };

  function currentBuyerPassage() {
    return context?.material === 'buyer' && Boolean(context.range);
  }
  function conflictsWithRequest(pilot) {
    return pilot.market !== market && (review?.brief || activeRequests.has(sceneKey(context,pilot.market)));
  }
  function renderPilotPanel() {
    const hasPassage = currentBuyerPassage();
    const attached = hasPassage && review?.platformPilot;
    const plan = pendingPilot || attached;
    pilotPanel.hidden = !plan;
    if (!plan) return;
    if (hasPassage && pilotPanel.parentElement !== proposalContent) proposalContent.prepend(pilotPanel);
    else if (!hasPassage && pilotPanel.parentElement === proposalContent) proposalEmpty.before(pilotPanel);
    const marketLabel = t(...markets[plan.market]);
    pilotLabel.textContent = t('平台试投方案', 'Platform discovery pilot') + ' · ' + channelProfiles[plan.channel].name + ' · ' + marketLabel;
    applyPilot.hidden = dismissPilot.hidden = !pendingPilot;
    removePilot.hidden = Boolean(pendingPilot || !attached);
    applyPilot.textContent = t('应用到当前选段', 'Apply to current passage');
    dismissPilot.textContent = t('取消带入', 'Dismiss handoff');
    removePilot.textContent = t('移除平台试投方案', 'Remove platform pilot');
    if (!hasPassage) {
      applyPilot.disabled = true;
      pilotNote.textContent = t('先从项目库或稿件审阅打开选段的采购推荐稿。', 'Open an acquisition proposal for a manuscript passage first.');
      return;
    }
    const passageLabel = context.title + ' · ' + context.chapter.title + ' [' + context.range.start + ', ' + context.range.end + ')'
      + ' · ' + (context.buyer || t('接收方待填', 'Recipient pending'));
    const conflict = Boolean(pendingPilot && conflictsWithRequest(pendingPilot));
    applyPilot.disabled = conflict;
    if (!pendingPilot) {
      pilotNote.textContent = t('已应用到英文简报 · ', 'Included in the English brief · ') + passageLabel;
    } else if (conflict) {
      pilotNote.textContent = passageLabel + t('。此选段已有采购需求绑定，请使用同一市场的试投方案。', '. This passage has a linked commissioning brief. Use a pilot for the same market.');
    } else {
      pilotNote.textContent = t('应用目标 · ', 'Apply to · ') + passageLabel + (plan.market !== market
        ? t('。切换市场后需重新确认分享范围。', '. Changing market resets sharing clearance.') : '');
    }
  }
  function dismissHandoff() {
    pendingPilot = undefined;
    if (platformPilotFromHash(location.hash)) history.replaceState(history.state,'','#cooperation');
  }
  function readPilotHandoff() {
    const pilot = platformPilotFromHash(location.hash);
    if (pilot) pendingPilot = pilot;
    renderPilotPanel();
  }
  applyPilot.onclick = () => {
    if (!pendingPilot || !currentBuyerPassage() || conflictsWithRequest(pendingPilot)) return;
    const pilot = pendingPilot;
    dismissHandoff();
    const previousMarket = market;
    market = pilot.market;
    const baseKey = sceneKey(context,market);
    const targetKey = activeRequests.get(baseKey) || baseKey;
    records.set(targetKey,{...(records.get(targetKey) || emptyReview()),platformPilot:pilot});
    key = undefined;
    root.open = true;
    if (previousMarket !== market) onMarketChange();
    else { render(context); onChange(); }
    root.querySelector(':scope > summary').focus({preventScroll:true});
  };
  dismissPilot.onclick = () => {
    dismissHandoff();
    renderPilotPanel();
    (root.hidden ? document.getElementById('project-select') : root.querySelector(':scope > summary')).focus({preventScroll:true});
  };
  removePilot.onclick = () => {
    if (!currentBuyerPassage() || !review?.platformPilot) return;
    delete review.platformPilot;
    get('message').textContent = '';
    render(context);
    onChange();
    root.querySelector(':scope > summary').focus({preventScroll:true});
  };

  function refreshPreview() {
    const evidenced = dimensions.filter(d => observedStatus(review.checks[d.id]) !== 'pending').length;
    get('progress').textContent = t(market + ' · 已记录依据 ' + evidenced + '/' + dimensions.length,market + ' · Evidence recorded ' + evidenced + '/' + dimensions.length);
    get('preview').textContent = buildInternationalBrief(context,market,review);
    get('scope').textContent = shareable(context)
      ? t('已确认这位接收方可阅读选段与英文提案。地区改编权须另行核实。','This recipient is cleared to read the passage and pitch. Territorial adaptation rights require separate confirmation.')
      : t('可导出审阅状态、原文位置和已应用的平台试投方案。填入接收方并确认选段展示范围后，简报才会附上选段与英文提案。','The draft includes review status, source locations and any applied platform pilot. Name the recipient and clear the passage in Proposal settings to include the excerpt and English pitch.');
    for (const d of dimensions) {
      const row = review.checks[d.id];
      const status = observedStatus(row);
      const {badge,summary} = rows.get(d.id);
      badge.textContent = row && row.status !== 'pending' && !row.note.trim()
        ? t('待补来源','Evidence required') : t(...statuses[status]);
      summary.dataset.status = status;
    }
  }
  function showRequest(brief) {
    requestPanel.replaceChildren();
    requestPanel.hidden = !brief;
    if (!brief) return;
    const genres = requestedGenres(brief).map(genre=>t(genre,requestGenres[genre]));
    requestPanel.append(node('strong',t('内部采购需求','Internal commissioning brief') + ' · v' + brief.revision));
    const details = [
      [t('选题','Objective'),[genres.length ? genres.join(' / ') : t('不限题材','Any genre'),
        brief.requireUnadapted ? t('仅考虑尚未改编作品','Previously unadapted titles only') : ''].filter(Boolean).join(' · ')],
      [t('目标受众（原文）','Target audience (as supplied)'),brief.audience],
      [t('制作约束（原文）','Production constraints (as supplied)'),brief.constraints],
    ];
    for (const [label,text] of details) if (text) {
      const line = node('p',label + ' · ' + text);
      line.translate = false;
      requestPanel.append(line);
    }
  }
  function changed() {
    invalidateSuggestion();
    records.set(key,review);
    get('message').textContent = '';
    refreshPreview();
    renderPilotPanel();
    onChange();
  }
  for (const d of dimensions) {
    const section = node('details');
    section.className = 'overseas-row';
    const summary = node('summary');
    const badge = node('span');
    summary.append(node('b',d.label[0]),badge);
    const statusLabel = node('label','证据状态');
    const select = node('select');
    select.id = 'overseas-' + d.id + '-status';
    statusLabel.append(select);
    addOptions(select,statuses);
    const noteLabel = node('label','出处与观察');
    const note = node('textarea');
    note.id = 'overseas-' + d.id + '-note';
    note.rows = 2;
    note.maxLength = 480;
    note.placeholder = '记录来源、所见事实或待补证的差异';
    noteLabel.append(note);
    const include = node('input');
    include.type = 'checkbox';
    include.id = 'overseas-' + d.id + '-include';
    const includeLabel = node('label');
    includeLabel.className = 'overseas-include';
    includeLabel.append(include,document.createTextNode('附给已获准的接收方'));
    const anchor = node('p');
    anchor.append(node('strong','通过条件'),document.createTextNode(' · '),node('span',anchors[d.id][0]));
    section.append(summary,node('p',d.test[0]),anchor,statusLabel,noteLabel,includeLabel);
    get('dimensions').append(section);
    rows.set(d.id,{section,summary,badge,select,note,include});
    function record() {
      review.checks[d.id] = {status:select.value,note:note.value,include:include.checked};
      changed();
    }
    select.onchange = record;
    include.onchange = record;
    note.oninput = record;
  }
  for (const field of fields) get(field).oninput = () => {
    review[field] = get(field).value;
    changed();
  };

  function render(next) {
    context = next;
    if (!next?.range || next.material !== 'buyer') {
      invalidateSuggestion();
      root.hidden = true;
      renderPilotPanel();
      return;
    }
    root.hidden = false;
    const baseKey = sceneKey(next,market);
    const nextKey = activeRequests.get(baseKey) || baseKey;
    const signature = JSON.stringify([nextKey,next.rights,next.decision,next.quote]);
    if (modelSignature !== signature) invalidateSuggestion();
    modelSignature = signature;
    if (key !== nextKey) {
      key = nextKey;
      review = records.get(key) || emptyReview();
      get('message').textContent = '';
      for (const field of fields) get(field).value = review[field];
      for (const [id,row] of rows) {
        row.select.value = review.checks[id]?.status || 'pending';
        row.note.value = review.checks[id]?.note || '';
        row.include.checked = review.checks[id]?.include === true;
      }
    }
    const rationale = next.assessment?.reason?.trim();
    get('context').textContent = [next.chapter.title, next.buyer || t('接收方待填','Recipient pending'),
      rationale ? t('编辑全稿依据（原文） · ','Original editorial rationale · ') + rationale : ''].filter(Boolean).join('  /  ');
    get('market').value = market;
    showRequest(review.brief);
    updateDisclosure();
    refreshPreview();
    renderPilotPanel();
  }
  get('market').onchange = () => {
    market = get('market').value;
    onMarketChange();
  };
  function invalidateSuggestion() {
    modelRequest?.abort();
    modelRequest = suggestion = undefined;
    get('suggestion').hidden = true;
    get('suggestion').querySelector('pre').textContent = '';
    get('model-status').textContent = '';
    get('send').disabled = false;
  }
  function updateDisclosure() {
    const provider = get('provider').selectedOptions[0];
    if (!provider || !context) return;
    const tooLong = !context.quote?.trim() || context.quote.length > 1500;
    get('send').disabled = Boolean(modelRequest) || tooLong;
    get('disclosure').textContent = tooLong
      ? t('请选择 1 至 1500 个字符的选段。','Choose a passage of 1 to 1,500 characters.')
      : t('点击即向 ' + provider.text + ' 发送本场选段、市场、制作形式和编辑结论。请确认该选段可交给此服务处理。',
        'Sending shares the selected passage, market, format and decision with ' + provider.text + '. Use a passage you may share with this provider.');
  }
  get('provider').onchange = () => { invalidateSuggestion(); updateDisclosure(); };
  root.addEventListener('toggle',async () => {
    if (staticPages || !root.open || providersLoaded) return;
    providersLoaded = true;
    try {
      const response = await siteFetch('/api/prompt/providers');
      if (!response.ok) throw new Error();
      const data = await response.json();
      for (const p of data.providers) {
        if (p.configured && ['ark','deepseek'].includes(p.id)) get('provider').add(new Option(p.label,p.id));
      }
      get('model').hidden = !get('provider').options.length;
      updateDisclosure();
    } catch { providersLoaded = false; }
  });
  get('send').onclick = async () => {
    const provider = get('provider').value;
    if (staticPages || !context || context.material !== 'buyer' || !provider || !context.quote?.trim() || context.quote.length > 1500) return;
    invalidateSuggestion();
    const request = new AbortController();
    modelRequest = request;
    get('send').disabled = true;
    get('model-status').textContent = t('正在试拟…','Drafting…');
    try {
      const response = await siteFetch('/api/localization/draft?provider=' + encodeURIComponent(provider),{
        method:'POST',headers:{'Content-Type':'application/json'},signal:request.signal,
        body:JSON.stringify({market,format:context.format,passage:context.quote,decision:context.decision}),
      });
      const body = await response.json();
      if (modelRequest !== request) return;
      if (!response.ok) throw new Error(body.error?.message || t('试拟失败。','Draft unavailable.'));
      if (!fields.every(f => typeof body.draft?.[f] === 'string' && body.draft[f].trim() && body.draft[f].length <= 800)) {
        throw new Error(t('模型建议格式无效。','The provider returned an incomplete draft.'));
      }
      suggestion = body.draft;
      get('suggestion').hidden = false;
      get('suggestion').querySelector('pre').textContent = ['Logline','Rationale','Localization'].map((label,i) => label + ' · ' + suggestion[fields[i]]).join('\n\n');
      get('model-status').textContent = t('模型建议待编辑复核。','Model suggestion awaiting editorial review.');
    } catch (error) {
      if (modelRequest === request) get('model-status').textContent = error.message;
    } finally {
      if (modelRequest === request) { modelRequest = undefined; updateDisclosure(); }
    }
  };
  get('apply').onclick = () => {
    if (!suggestion) return;
    for (const field of fields) {
      review[field] = suggestion[field];
      get(field).value = review[field];
    }
    changed();
    get('model-status').textContent = t('建议已写入英文提案。','Suggestion applied to the English pitch.');
  };
  function recipientCopy() {
    if (!context?.range || context.material !== 'buyer') return null;
    return {locale:market,includesPassage:shareable(context),text:buildInternationalBrief(context,market,review)};
  }
  get('download').onclick = () => {
    const copy = recipientCopy();
    if (!copy) return;
    download(copy.text, 'buyer-brief-' + market + '-' + context.chapter.id + '.txt');
    onBriefDownload(copy);
    get('message').textContent = t('英文简报已导出。','English brief exported.');
  };
  get('task').onclick = () => {
    if (!context?.range || context.material !== 'buyer') return;
    download(buildLocalizationTask(context,market,review),'localization-task-' + market + '-' + context.chapter.id + '.txt');
    get('message').textContent = t('任务文件已导出，含选段位置与任务要求。','Task exported with a source locator and instructions.');
  };
  function clear() {
    invalidateSuggestion();
    modelSignature = undefined;
    records.clear();
    activeRequests.clear();
    showRequest();
    market = 'en-US';
    key = review = context = undefined;
    root.hidden = true;
    root.open = false;
    root.querySelectorAll('details').forEach(el => { el.open = false; });
    get('preview').textContent = get('context').textContent = get('message').textContent = '';
    for (const field of fields) get(field).value = '';
    for (const row of rows.values()) { row.note.value = ''; row.select.value = 'pending'; row.include.checked = false; }
    renderPilotPanel();
  }
  document.addEventListener('desk:view',event => {
    if (event.detail === 'global-desk') pendingPilot = undefined;
    if (event.detail === 'cooperation') readPilotHandoff();
  });
  document.addEventListener('desk:language',renderPilotPanel);
  readPilotHandoff();
  return {
    render,clear,validSnapshot,recipientCopy,
    bindRequest(next,brief) {
      market = brief.market;
      const baseKey = sceneKey(next,market);
      const requestKey = sceneKey(next,market,brief);
      const existing = records.get(requestKey);
      // Restore uses insertion order to recover the last selected request for each scene.
      records.delete(requestKey);
      records.set(requestKey,{...(existing || emptyReview()),brief});
      activeRequests.set(baseKey,requestKey);
      key = undefined;
      invalidateSuggestion();
      root.open = true;
    },
    snapshot:() => ({version:1,market,records:Array.from(records)}),
    restore(data) {
      clear();
      if (!data) return;
      market = data.market;
      for (const [recordKey,item] of data.records) {
        records.set(recordKey,structuredClone(item));
        if (item.brief) activeRequests.set(JSON.stringify(JSON.parse(recordKey).slice(0,6)),recordKey);
      }
    },
  };
}
