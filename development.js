const stages = {
  submitted: '已送审，待回复', evidence: '要求补证', held: '暂缓开发',
  agreed: '同意试改，尚未开工', started: '已实际启动试改',
};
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
    item.append(node('summary', (record.practice ? '演练 · ' : '') + record.title + ' · ' + stages[last.stage]));
    const submitted = dateOf(record.events[0].time);
    item.append(node('p', '登记于 ' + submitted + ' · 第 ' + record.chapter + ' 段 · ' + record.medium));
    const history = document.createElement('ol');
    for (const event of record.events) history.append(node('li', dateOf(event.time) + ' · ' + stages[event.stage] + (event.reference ? ' · ' + event.reference : '')));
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
      if (window.confirm('移除此稿本的送审记录和反馈？')) change(async () => {
        await records('readwrite', store => store.delete(record.id));
        return '已移除。';
      });
    };
    item.append(select, reason, save, remove);
    return item;
  }
  async function refresh() {
    let all = await records('readonly', store => store.getAll());
    if (byId('decision-period').value === 'week') {
      const start = dateOf(Date.now() - 6 * 86400000);
      all = all.filter(item => dateOf(item.events[0].time) >= start);
    }
    visibleRecords = all;
    byId('decision-export').disabled = !all.length;
    const live = all.filter(item => !item.practice);
    const started = live.filter(item => item.events.some(event => event.stage === 'started')).length;
    const ratio = live.length ? (100 * started / live.length).toLocaleString('zh-CN', {maximumFractionDigits:1}) + '%' : '暂无实际样本';
    byId('decision-metric').textContent = '实际送审 ' + live.length + ' 份 · 启动试改 ' + started + ' 份 · ' + ratio + ' · 演练 ' + (all.length - live.length) + ' 份';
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
  open();
  setupSources();
}

function setupSources() {
  let items = [], limit = 20, serial = 0;
  function render() {
    const term = byId('daily-search').value.trim().toLowerCase();
    const matches = items.filter(item => [item.title,item.topic,item.via].join(' ').toLowerCase().includes(term));
    byId('daily-count').textContent = matches.length + ' 条线索，已显示 ' + Math.min(limit, matches.length) + ' 条';
    byId('daily-more').hidden = matches.length <= limit;
    byId('daily-list').replaceChildren(...matches.slice(0,limit).map(item => {
      const entry = document.createElement('li');
      const anchor = node('a', item.title);
      anchor.href = item.url; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
      const via = {hot_list:'热榜',zhihu_search:'站内搜索',global_search:'全网搜索',zhida:'直答'}[item.via] || item.via;
      entry.append(anchor, node('small',[item.topic,via,item.quoteMatched ? '摘要摘录已核对' : '待编辑核验'].filter(Boolean).join(' · ')));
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
      items = data.items.filter(item => typeof item.title === 'string' && /^https:\/\//u.test(item.url)).sort((a,b) => String(b.foundAt).localeCompare(String(a.foundAt)));
      render();
    } catch {
      if (serial !== turn) return;
      items = []; render(); byId('daily-count').textContent = '暂时无法读取每日索引，可重新进入此页重试。';
    }
  }
  byId('daily-search').oninput = () => { limit = 20; render(); };
  byId('daily-more').onclick = () => { limit += 20; render(); };
  document.addEventListener('desk:view', load);
  load();
}
