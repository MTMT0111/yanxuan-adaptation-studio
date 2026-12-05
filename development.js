import { registerCopy, t } from './language.js';
import { submissionId, appendResponse, appendSubmission, submittedCopies, previousCopy, submissionMetrics, submissionRecords as records } from './submission-history.mjs';
import { registerSelectionSubmission } from './project-store.js';

const englishStages = {
  submitted: 'Submitted, awaiting response', evidence: 'More evidence requested', held: 'Development on hold',
  agreed: 'Test approved, not started', started: 'Adaptation test started',
};
const stages = {
  submitted: '已送审，待回复', evidence: '要求补证', held: '暂缓开发',
  agreed: '同意试改，尚未开工', started: '已实际启动试改',
};
const englishSources = {
  hot_list: 'Trending', zhihu_search: 'Zhihu search', global_search: 'Web search', zhida: 'Zhihu Answers',
};
registerCopy({
  '本机保存本次接收方看到的简报及后续反馈。演练记录单列。':'The recipient copy and subsequent feedback are stored locally. Rehearsals are tracked separately.',
  '本次修改与补证依据':'Revision and supporting evidence',
  '送审文件':'Submitted document',
  '采购提案':'Acquisition proposal',
  '英文采购简报':'International acquisition brief',
  '查看本次登记正文':'View the copy to record',
  '返回选片批次':'Return to selection batch',
  ...Object.fromEntries(Object.entries(stages).map(([key,label]) => [label,englishStages[key]])),
  '请先在采购提案中选择已审阅的章节。': 'Select a reviewed chapter in the acquisition brief first.',
  '制片决定': 'Production decision',
  '回复摘要或试改任务编号': 'Response summary or adaptation test ID',
  '保存反馈': 'Save feedback',
  '请填写可回查的回复摘要或试改任务编号。': 'Enter a traceable response summary or adaptation test ID.',
  '已保存反馈。': 'Feedback saved.',
  '移除记录': 'Remove record',
  '已移除。': 'Record removed.',
  '暂无已登记的送审记录。': 'No submissions recorded yet.',
  '这个稿本已登记，请在已有记录中补充反馈。': 'This draft is already registered. Add feedback to its existing record.',
  '记录未保存，请重新打开本页核对浏览器存储和最新记录。': 'The record could not be saved. Reopen the page to check browser storage and the latest records.',
  '已登记演练。': 'Rehearsal recorded.',
  '已登记实际送审。': 'Submission recorded.',
  '无法读取本机反馈记录。': 'Unable to read local feedback records.',
  '暂时无法读取每日索引，可重新进入此页重试。': 'Unable to load the daily index. Reopen this page to retry.',
});
const byId = id => document.getElementById(id);
function node(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

export { listSelectionSubmissions } from './submission-history.mjs';

const readingLabels = {independent:['独立阅读','Independent read'],discussed:['会中讨论','Meeting discussion'],unknown:['未记录','Unrecorded']};
function copyLabel(brief) {
  if (!brief) return '';
  if (!brief.documentKind) return t('历史简报','Earlier brief');
  return [brief.documentKind === 'international' ? t('英文采购简报','International acquisition brief') :
    t('采购提案','Acquisition proposal'),brief.locale].filter(Boolean).join(' · ');
}
export function eventLabel(event,events = []) {
  const stage = t(stages[event.stage],englishStages[event.stage]);
  const version = event.version ? 'V' + event.version : t('版本未记录','Version unrecorded');
  const reading = readingLabels[event.reading];
  const brief = event.brief || (event.version && events.find(e => e.stage === 'submitted' && e.version === event.version)?.brief);
  return [new Date(event.time).toLocaleString(t('zh-CN','en')),version,copyLabel(brief),stage,brief?.recipient,
    event.feedback,event.reference,reading && t(...reading)].filter(Boolean).join(' · ');
}

export function setupDevelopment(context) {
  const status = byId('decision-status');
  const choose = node('label','送审文件 ');
  const documentKind = document.createElement('select');
  documentKind.id = 'decision-document';
  documentKind.add(new Option('采购提案','proposal'));
  documentKind.add(new Option('英文采购简报','international'));
  choose.append(documentKind);
  const preview = document.createElement('details');
  const previewText = node('pre','');
  previewText.translate = false;
  preview.append(node('summary','查看本次登记正文'),previewText);
  byId('decision-current').before(choose);
  byId('decision-current').after(preview);
  const selectedContext = () => context(documentKind.value);
  let lastReport, visibleRecords = [], allRecords = [], currentId, inspectId, viewGeneration = 0;
  const calendar = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
  const dateOf = time => calendar.format(new Date(time));
  async function showContext() {
    const generation = ++viewGeneration;
    const {report, title, chapter, sample, brief, hasSelection, text} = selectedContext();
    const entry = report?.chapters[chapter];
    byId('decision-register').disabled = true;
    byId('decision-return').hidden = !hasSelection && !inspectId;
    byId('decision-current').textContent = brief ? [brief.selection?.batchName,title,entry?.title,copyLabel(brief),brief.recipient].filter(Boolean).join(' · ') :
      t('请在采购提案中选定送审原段、填写接收方，并导出所选简报。修改正文后需重新导出。','Select the passage, enter the recipient, and export the chosen brief. Export again after revising the copy.');
    preview.hidden = !brief;
    previewText.textContent = brief?.text || '';
    const practice = byId('decision-practice');
    if (lastReport !== report || sample) practice.checked = true;
    if (brief?.selection) practice.checked = brief.selection.kind === 'practice' || sample;
    practice.disabled = sample || hasSelection;
    lastReport = report;
    if (!entry || !brief) { currentId = null; byId('decision-revision-label').hidden = true; return; }
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    if (generation !== viewGeneration) return;
    const fingerprint = Array.from(new Uint8Array(bytes),b => b.toString(16).padStart(2,'0')).join('');
    if (brief?.selection && brief.selection.fingerprint !== fingerprint) { currentId = null; return; }
    const id = submissionId(fingerprint,practice.checked,brief?.selection);
    if (id !== currentId) byId('decision-revision').value = '';
    currentId = id;
    const record = allRecords.find(r => r.id === id);
    byId('decision-revision-label').hidden = !previousCopy(record,brief);
    byId('decision-register').disabled = false;
  }
  function row(record) {
    const item = document.createElement('details');
    item.dataset.submission = record.id;
    const copies = submittedCopies(record);
    const latestVersion = copies.at(-1)?.version;
    const last = latestVersion ? record.events.filter(event => event.version === latestVersion).at(-1) : record.events.at(-1);
    const heading = node('summary', '');
    item.append(heading);
    const submitted = dateOf(record.events[0].time);
    const metadata = node('p', '');
    item.append(metadata);
    const history = document.createElement('ol');
    for (const event of record.events) history.append(node('li', ''));
    function updateLabels() {
      const stage = key => t(stages[key], englishStages[key]);
      heading.textContent = [record.practice && t('演练','Rehearsal'),record.selection?.batchName,record.title,last.version && 'V' + last.version,stage(last.stage)].filter(Boolean).join(' · ');
      metadata.textContent = t('登记于 ' + submitted + ' · 第 ' + record.chapter + ' 段', 'Logged ' + submitted + ' · Chapter ' + record.chapter) + ' · ' + record.medium;
      Array.from(history.children).forEach((entry, index) => {
        const event = record.events[index];
        entry.textContent = eventLabel(event,record.events);
        if (event.brief) {
          const copy = document.createElement('details');
          const body = node('pre',event.brief.text); body.translate = false;
          copy.append(node('summary',t('查看当时送审正文','View submitted copy')),body);
          entry.append(copy);
        }
      });
    }
    updateLabels();
    item.updateLabels = updateLabels;
    item.append(history);
    const select = document.createElement('select');
    select.setAttribute('aria-label', '制片决定');
    for (const [key, label] of Object.entries(stages)) if (key !== 'submitted') select.add(new Option(label, key));
    const reason = document.createElement('input');
    reason.maxLength = 200;
    reason.placeholder = '回复摘要或试改任务编号';
    reason.setAttribute('aria-label', reason.placeholder);
    const feedback = document.createElement('input');
    feedback.placeholder = t('制片原话或需要补充的证据','Producer response or evidence requested');
    feedback.setAttribute('aria-label',feedback.placeholder); feedback.maxLength = 1200;
    const versions = document.createElement('select');
    versions.setAttribute('aria-label',t('反馈对应版本','Reviewed version'));
    for (const event of copies) versions.add(new Option(['V' + event.version,copyLabel(event.brief),event.brief.recipient].join(' · '),event.version));
    versions.selectedIndex = versions.options.length - 1;
    if (versions.length) {
      reason.placeholder = t('反馈出处或任务编号','Feedback source or task ID');
      reason.setAttribute('aria-label',reason.placeholder);
    }
    const reading = document.createElement('select');
    reading.setAttribute('aria-label',t('反馈方式','Reading context'));
    for (const key of ['unknown','independent','discussed']) reading.add(new Option(t(...readingLabels[key]),key));
    const save = node('button', '保存反馈');
    save.onclick = async () => {
      const reference = reason.value.trim();
      if (!reference) { status.textContent = '请填写可回查的回复摘要或试改任务编号。'; reason.focus(); return; }
      if (versions.length && !feedback.value.trim()) { feedback.focus(); status.textContent = feedback.placeholder; return; }
      await change(async () => {
        await records('readwrite', (store, tx) => {
          const q = store.get(record.id);
          q.onsuccess = () => {
            if (JSON.stringify(q.result) !== JSON.stringify(record)) { tx.abort(); return; }
            const time = new Date().toISOString();
            store.put(appendResponse(q.result,{stage:select.value,version:Number(versions.value),
              feedback:feedback.value,reference,reading:reading.value},time));
          };
        });
        return '已保存反馈。';
      });
    };
    const remove = node('button', '移除记录');
    remove.onclick = () => {
      if (window.confirm(t('移除此稿本的送审记录和反馈？', 'Remove the submission and feedback for this draft?'))) change(async () => {
        await records('readwrite', store => store.delete(record.id));
        return '已移除。';
      });
    };
    if (versions.length) item.append(versions,feedback,reading,select,reason,save);
    else item.append(node('p',t('历史登记缺少可核对的接收方或版本正文。新反馈需关联一份已登记的简报。','This historical record lacks a verifiable recipient or versioned copy. New feedback requires a recorded brief.')));
    if (!record.selection) item.append(remove);
    return item;
  }
  function renderMetrics() {
    const {started,count,practice,incomplete} = submissionMetrics(visibleRecords);
    const ratio = count ? (100 * started / count).toLocaleString(t('zh-CN','en'), {maximumFractionDigits:1}) + '%' : t('暂无实际样本','No live submissions');
    byId('decision-metric').textContent = t(
      '实际送审 ' + count + ' 份 · 启动试改 ' + started + ' 份 · ' + ratio + ' · 演练 ' + practice + ' 份',
      'Submissions: ' + count + ' · Tests started: ' + started + ' · ' + ratio + ' · Rehearsals: ' + practice,
    ) + (incomplete ? t(' · 另存缺项的历史送审 ' + incomplete + ' 条',' · Incomplete historical submissions: ' + incomplete) : '');
  }
  async function refresh() {
    let all = await records('readonly', store => store.getAll());
    allRecords = all;
    await showContext();
    if (byId('decision-period').value === 'week') {
      const start = dateOf(Date.now() - 6 * 86400000);
      all = all.filter(item => dateOf((submittedCopies(item)[0] || item.events[0]).time) >= start);
    }
    visibleRecords = all;
    byId('decision-export').disabled = !all.length;
    renderMetrics();
    byId('decision-list').replaceChildren(...all.sort((a,b) => Number(b.id === currentId) - Number(a.id === currentId) || b.events.at(-1).time.localeCompare(a.events.at(-1).time)).map(row));
    const inspected = Array.from(byId('decision-list').children).find(item => item.dataset.submission === inspectId);
    if (inspected) inspected.open = true;
    if (!all.length) byId('decision-list').textContent = '暂无已登记的送审记录。';
  }
  byId('decision-period').onchange = open;
  byId('decision-practice').onchange = showContext;
  documentKind.onchange = () => { byId('decision-revision').value = ''; status.textContent = ''; showContext(); };
  document.addEventListener('development:exported',event => { documentKind.value = event.detail; open(); });
  byId('decision-return').onclick = event => {
    const target = allRecords.find(record => record.id === inspectId)?.selection || selectedContext().brief?.selection;
    if (target) {
      event.preventDefault();
      document.dispatchEvent(new CustomEvent('selection:return',{detail:target}));
    }
  };
  byId('decision-export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({type:'送审与试改反馈',version:1,
      exportedAt:new Date().toISOString(),period:byId('decision-period').value,records:visibleRecords},null,2)], {type:'application/json'}));
    const a = document.createElement('a');
    a.href = url; a.download = '送审与试改反馈-' + dateOf(Date.now()) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  async function change(task) {
    try { const message = await task(); await refresh(); status.textContent = message; document.dispatchEvent(new Event('development:saved')); }
    catch (error) {
      status.textContent = error.message === 'unchanged' ? t('这份简报已经登记，请先修改提案。','This copy was already registered. Revise the brief first.') :
        error.message === 'revisionReason' ? t('请填写本次修改与补证依据。','Enter what changed and the supporting evidence.') :
        error.message === 'missingCopy' ? t('请填写接收方并重新导出拟登记的简报。','Enter the recipient and export the brief to record.') :
        error.message === 'selectionHistory' ? t('批次或候选稿件已变化，请返回选片批次核对。','The batch or candidate changed. Return to the selection batch to verify it.') :
        error.name === 'ConstraintError' ? '这个稿本已登记，请在已有记录中补充反馈。' : '记录未保存，请重新打开本页核对浏览器存储和最新记录。';
    }
  }
  byId('decision-register').onclick = () => change(async () => {
    const ctx = selectedContext();
    if (!currentId || !ctx.report?.chapters[ctx.chapter] || !ctx.brief) throw new Error('missingCopy');
    const practice = ctx.sample || byId('decision-practice').checked;
    const id = currentId;
    const previous = allRecords.find(r => r.id === id);
    const initial = {id,practice,title:ctx.title,chapter:ctx.chapter + 1,medium:ctx.medium,selection:ctx.brief?.selection || null,events:[]};
    const time = new Date().toISOString();
    const next = appendSubmission(previous || initial,ctx.brief,byId('decision-revision').value,time);
    await registerSelectionSubmission(initial.selection, practice, () => records('readwrite',(store,tx) => {
      if (!previous) return store.add(next);
      const q = store.get(id);
      q.onsuccess = () => {
        if (JSON.stringify(q.result) !== JSON.stringify(previous)) { tx.abort(); return; }
        store.put(next);
      };
    }));
    byId('decision-revision').value = '';
    return practice ? '已登记演练。' : '已登记实际送审。';
  });
  function open() {
    if (location.hash === '#decisions') {
      byId('decision-register').disabled = true;
      status.textContent = '';
      refresh().catch(() => { status.textContent = '无法读取本机反馈记录。'; });
    }
  }
  document.addEventListener('development:inspect',event => {
    inspectId = event.detail;
    byId('decision-period').value = 'all';
    location.hash = 'decisions';
  });
  document.addEventListener('desk:view', event => {
    if (event.detail !== 'decisions' && location.hash !== '#decisions') inspectId = null;
    open();
  });
  document.addEventListener('development:report', open);
  document.addEventListener('desk:language', () => {
    if (location.hash !== '#decisions') return;
    showContext();
    renderMetrics();
    Array.from(byId('decision-list').children).forEach(item => item.updateLabels?.());
  });
  open();
  setupSources();
}

function setupSources() {
  let items = [], limit = 20, serial = 0, failed = false;
  function render() {
    const term = byId('daily-search').value.trim().toLowerCase();
    const matches = items.filter(item => [item.title,item.topic,item.via].join(' ').toLowerCase().includes(term));
    const count = Math.min(limit, matches.length);
    byId('daily-count').textContent = failed ? '暂时无法读取每日索引，可重新进入此页重试。'
      : t(matches.length + ' 条线索，已显示 ' + count + ' 条', 'Showing ' + count + ' of ' + matches.length + ' leads');
    byId('daily-more').hidden = matches.length <= limit;
    byId('daily-list').replaceChildren(...matches.slice(0,limit).map(item => {
      const entry = document.createElement('li');
      const anchor = node('a', item.title);
      anchor.href = item.url; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
      const via = t({hot_list:'热榜',zhihu_search:'站内搜索',global_search:'全网搜索',zhida:'直答'}[item.via] || item.via, englishSources[item.via] || item.via);
      const label = item.quoteMatched ? t('摘要摘录已核对','Excerpt matched') : t('待编辑核验','Awaiting editorial verification');
      entry.append(anchor, node('small',[item.topic,via,label].filter(Boolean).join(' · ')));
      return entry;
    }));
  }
  async function load() {
    if (location.hash !== '#daily-research') return;
    const turn = ++serial;
    try {
      const response = await fetch('/research/daily-sources.json', {cache:'no-store'});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (serial !== turn) return;
      failed = false;
      items = data.items.filter(item => typeof item.title === 'string' && /^https:\/\//u.test(item.url)).sort((a,b) => String(b.foundAt).localeCompare(String(a.foundAt)));
      render();
    } catch {
      if (serial !== turn) return;
      items = []; failed = true; render();
    }
  }
  byId('daily-search').oninput = () => { limit = 20; render(); };
  byId('daily-more').onclick = () => { limit += 20; render(); };
  document.addEventListener('desk:view', load);
  document.addEventListener('desk:language', () => { if (location.hash === '#daily-research') render(); });
  load();
}
