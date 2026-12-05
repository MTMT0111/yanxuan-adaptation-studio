import {t} from './language.js';
import {siteFetch, staticPages} from './site-runtime.js';

function node(tag, text) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}
function zhihuLink(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port
      && ['zhihu.com','www.zhihu.com','zhuanlan.zhihu.com'].includes(url.hostname)
      && /^\/(?:p\/\d+|question\/\d+(?:\/answer\/\d+)?|answer\/\d+)\/?$/.test(url.pathname)) return url.origin + url.pathname;
  } catch {}
  return '';
}

export function mountExchangeZhihu(root) {
  const heading = node('h3');
  const controls = node('form');
  controls.className = 'exchange-zhihu-controls';
  const query = node('input');
  query.type = 'search';
  query.maxLength = 80;
  query.autocomplete = 'off';
  const mode = node('select');
  const localMode = new Option('','index');
  const searchMode = new Option('','search');
  const agentMode = new Option('','agent');
  mode.add(localMode);
  const submit = node('button');
  submit.type = 'submit';
  controls.append(query,mode,submit);
  const note = node('p');
  const status = node('p');
  status.setAttribute('role','status');
  const results = node('ul');
  const more = node('button');
  more.type = 'button';
  root.replaceChildren(heading,controls,note,status,results,more);
  let items, indexError, request, live, error;
  let limit = 4;
  let title = '';
  function clearSearch() {
    request?.abort();
    request = live = error = undefined;
    limit = 4;
  }
  function render() {
    heading.textContent = t('知乎资料','Zhihu sources');
    query.placeholder = t('作品名或题材词','Title or topic');
    query.setAttribute('aria-label',query.placeholder);
    mode.setAttribute('aria-label',t('检索范围','Search scope'));
    localMode.text = t('已收录索引','Saved index');
    searchMode.text = t('站内实时搜索','Live Zhihu search');
    agentMode.text = t('站内搜索与直答','Search and Zhida');
    const offline = mode.value === 'index';
    note.textContent = offline ? t('来源为已收录的公开讨论。','Previously indexed public discussions.')
      : mode.value === 'agent' ? t('提交题材词后调用 1 次知乎搜索；有结果时再调用 1 次直答筛选摘录。','Submitting the topic uses one search and, when sources are available, one Zhida call.')
      : t('提交的题材词会发送给知乎站内搜索。','The submitted topic is sent to Zhihu Search.');
    more.textContent = t('查看更多来源','Show more sources');
    submit.textContent = offline ? t('筛选','Filter') : t('检索','Search');
    submit.disabled = Boolean(request) || (!offline && query.value.trim().length < 2);
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = offline ? (items || []).filter(item => words.every(word => (item.title + ' ' + item.topic).toLowerCase().includes(word))) : live?.sources || [];
    status.textContent = offline ? indexError ? t('索引加载失败，可重新筛选以重试。','The index could not load. Filter again to retry.')
      : !items ? t('正在读取索引…','Loading index…') : t('索引匹配 ' + rows.length + ' 条','Index matches: ' + rows.length)
      : request ? t('正在检索…','Searching…') : error || (live ? t('知乎返回 ' + rows.length + ' 条来源','Zhihu returned ' + rows.length + ' sources') : '');
    if (!offline && live?.notice) {
      const info = live.findings.length ? 'Excerpts matched the returned search summaries. Read the original for context.'
        : live.sources.length ? 'Search sources available. No verified excerpts included.' : 'Try a different title or topic.';
      status.textContent += ' · ' + t(live.notice,info);
    }
    results.replaceChildren();
    for (const row of rows.slice(0,limit)) {
      const li = node('li');
      const link = node('a',row.title);
      link.href = zhihuLink(row.url);
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      link.translate = false;
      li.append(link);
      const detail = offline ? [row.topic,row.foundAt?.slice(0,10),row.quoteMatched ? t('直答摘录已与摘要核对','Zhida excerpt matched the source summary') : ''].filter(Boolean).join(' · ') : row.author;
      if (detail) li.append(node('small',detail));
      const quote = offline ? null : live.findings.find(item => item.sourceId === row.id);
      if (quote) li.append(node('blockquote',quote.quote));
      results.append(li);
    }
    more.hidden = rows.length <= limit;
  }
  async function loadIndex() {
    indexError = false;
    render();
    try {
      const result = await fetch(new URL('./research/daily-sources.json',import.meta.url));
      if (!result.ok) throw new Error();
      const data = await result.json();
      if (!Array.isArray(data.items)) throw new Error();
      const supplementary = await fetch(new URL('./research/shelf-sources.json',import.meta.url))
        .then(response=>response.ok ? response.json() : null).catch(()=>null);
      const records = [...(supplementary?.items || []),...data.items];
      const seen=new Set();
      items = records.filter(row=>{
        const url=zhihuLink(row?.url);
        if (!url || typeof row.title!=='string' || seen.has(url)) return false;
        seen.add(url);
        return true;
      });
    } catch { indexError = true; }
    render();
  }
  controls.onsubmit = async event => {
    event.preventDefault();
    if (mode.value === 'index') {
      if (indexError) await loadIndex();
      else render();
      return;
    }
    const topic = query.value.trim();
    if (topic.length < 2 || topic.length > 80 || request) return;
    clearSearch();
    const controller = new AbortController();
    request = controller;
    render();
    try {
      const result = await siteFetch('/api/zhihu/topic-context',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({topic,mode:mode.value}),
      });
      const data = await result.json();
      if (request !== controller) return;
      if (!result.ok || !Array.isArray(data.sources)) throw new Error(data.error?.message || t('检索暂不可用。','Search is unavailable.'));
      live = {sources:data.sources.filter(row => row?.title && zhihuLink(row.url)),findings:Array.isArray(data.findings) ? data.findings : [],notice:data.notice};
    } catch (problem) {
      if (request === controller) error = problem.message || t('检索失败，请稍后重试。','Search failed. Please retry.');
    } finally {
      if (request === controller) { request = undefined; render(); }
    }
  };
  query.oninput = mode.onchange = () => { clearSearch(); render(); };
  more.onclick = () => { limit += 6; render(); };
  document.addEventListener('desk:language',render);
  loadIndex();
  if (!staticPages) siteFetch('/api/zhihu/status').then(response => response.ok && response.json()).then(state => {
    if (state?.configured) { mode.add(searchMode); mode.add(agentMode); render(); }
  }).catch(() => {});
  function setTitle(next, replaceQuery = false) {
    const value = typeof next === 'string' ? next.trim().replace(/[\r\n]+/g,' ').slice(0,80) : '';
    if (title === value && !replaceQuery) return;
    title = value;
    query.value = title;
    clearSearch();
    render();
  }
  return {setTitle, openTitle(next) {
    setTitle(next, true);
    query.focus();
  }};
}
