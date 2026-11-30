import { registerCopy, t } from './language.js';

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

// One IndexedDB transaction per edit keeps simultaneous tabs from replacing each other's decisions.
let database;
function openRecords() {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open('adaptation-editor-decisions', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('submissions', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(error => { database = undefined; throw error; });
  return database;
}
async function records(mode, work) {
  const db = await openRecords();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('submissions', mode);
    let result;
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = () => reject(tx.error || new Error('记录已变化，请重新查看。'));
    result = work(tx.objectStore('submissions'), tx);
  });
}

export function setupDevelopment(context) {
  const status = byId('decision-status');
  let lastReport, visibleRecords = [];
  const calendar = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
  const dateOf = time => calendar.format(new Date(time));
  function showContext() {
    const {report, title, chapter, sample} = context();
    const entry = report?.chapters[chapter];
    byId('decision-current').textContent = entry ? title + ' · ' + entry.title : '请先在采购提案中选择已审阅的章节。';
    byId('decision-register').disabled = !entry;
    const practice = byId('decision-practice');
    if (lastReport !== report || sample) practice.checked = true;
    practice.disabled = sample;
    lastReport = report;
  }
  function row(record) {
    const item = document.createElement('details');
    const last = record.events.at(-1);
    const heading = node('summary', '');
    item.append(heading);
    const submitted = dateOf(record.events[0].time);
    const metadata = node('p', '');
    item.append(metadata);
    const history = document.createElement('ol');
    for (const event of record.events) history.append(node('li', ''));
    function updateLabels() {
      const stage = key => t(stages[key], englishStages[key]);
      heading.textContent = (record.practice ? t('演练 · ', 'Rehearsal · ') : '') + record.title + ' · ' + stage(last.stage);
      metadata.textContent = t('登记于 ' + submitted + ' · 第 ' + record.chapter + ' 段', 'Logged ' + submitted + ' · Chapter ' + record.chapter) + ' · ' + record.medium;
      Array.from(history.children).forEach((entry, index) => {
        const event = record.events[index];
        entry.textContent = dateOf(event.time) + ' · ' + stage(event.stage) + (event.reference ? ' · ' + event.reference : '');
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
    const save = node('button', '保存反馈');
    save.onclick = async () => {
      const reference = reason.value.trim();
      if (!reference) { status.textContent = '请填写可回查的回复摘要或试改任务编号。'; reason.focus(); return; }
      await change(async () => {
        await records('readwrite', (store, tx) => {
          const q = store.get(record.id);
          q.onsuccess = () => {
            if (!q.result || q.result.events.length !== record.events.length) { tx.abort(); return; }
            q.result.events.push({stage:select.value, time:new Date().toISOString(), reference});
            store.put(q.result);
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
    item.append(select, reason, save, remove);
    return item;
  }
  function renderMetrics() {
    const live = visibleRecords.filter(item => !item.practice);
    const started = live.filter(item => item.events.some(event => event.stage === 'started')).length;
    const ratio = live.length ? (100 * started / live.length).toLocaleString(t('zh-CN','en'), {maximumFractionDigits:1}) + '%' : t('暂无实际样本','No live submissions');
    const practice = visibleRecords.length - live.length;
    byId('decision-metric').textContent = t(
      '实际送审 ' + live.length + ' 份 · 启动试改 ' + started + ' 份 · ' + ratio + ' · 演练 ' + practice + ' 份',
      'Submissions: ' + live.length + ' · Tests started: ' + started + ' · ' + ratio + ' · Rehearsals: ' + practice,
    );
  }
  async function refresh() {
    let all = await records('readonly', store => store.getAll());
    if (byId('decision-period').value === 'week') {
      const start = dateOf(Date.now() - 6 * 86400000);
      all = all.filter(item => dateOf(item.events[0].time) >= start);
    }
    visibleRecords = all;
    byId('decision-export').disabled = !all.length;
    renderMetrics();
    byId('decision-list').replaceChildren(...all.sort((a,b) => b.events.at(-1).time.localeCompare(a.events.at(-1).time)).map(row));
    if (!all.length) byId('decision-list').textContent = '暂无已登记的送审记录。';
  }
  byId('decision-period').onchange = open;
  byId('decision-export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({type:'送审与试改反馈',version:1,
      exportedAt:new Date().toISOString(),period:byId('decision-period').value,records:visibleRecords},null,2)], {type:'application/json'}));
    const a = document.createElement('a');
    a.href = url; a.download = '送审与试改反馈-' + dateOf(Date.now()) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  async function change(task) {
    try { const message = await task(); await refresh(); status.textContent = message; }
    catch (error) {
      status.textContent = error.name === 'ConstraintError' ? '这个稿本已登记，请在已有记录中补充反馈。' : '记录未保存，请重新打开本页核对浏览器存储和最新记录。';
    }
  }
  byId('decision-register').onclick = () => change(async () => {
    const ctx = context();
    if (!ctx.report?.chapters[ctx.chapter]) throw new Error('missing report');
    const practice = ctx.sample || byId('decision-practice').checked;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ctx.text));
    const id = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
    await records('readwrite', store => store.add({
      id: (practice ? 'practice-' : 'live-') + id, practice, title:ctx.title,
      chapter:ctx.chapter + 1, medium:ctx.medium, events:[{stage:'submitted',time:new Date().toISOString()}],
    }));
    return practice ? '已登记演练。' : '已登记实际送审。';
  });
  function open() {
    if (location.hash === '#decisions') {
      showContext();
      refresh().catch(() => { status.textContent = '无法读取本机反馈记录。'; });
    }
  }
  document.addEventListener('desk:view', open);
  document.addEventListener('development:report', open);
  document.addEventListener('desk:language', () => {
    if (location.hash !== '#decisions') return;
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
