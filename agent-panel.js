import { t, registerCopy } from './language.js';
import { siteFetch, staticPages } from './site-runtime.js';

registerCopy({
  '实时检索需要服务端':'Live search requires a server',
  '此版本可查看工作台中的知乎每日线索与素材库。':'Open the daily Zhihu leads and materials in the studio.',
  'Pages 版可在本机修订提示词。远程复核需要服务端。':'Edit prompts in the browser. Remote review requires a server.',
});

const form = document.querySelector('#topic-form');
const topic = document.querySelector('#topic');
const length = document.querySelector('#topic-length');
const submit = document.querySelector('#submit-query');
const searchMode = document.querySelector('#search-mode');
const connection = document.querySelector('#connection');
const authorize = document.querySelector('#authorize');
const model = document.querySelector('#agent-model');
const sourceList = document.querySelector('#source-list');
const resultState = document.querySelector('#result-state');
const resultQuery = document.querySelector('#result-query');
const researchExamples = document.querySelector('#research-examples');
const quotaQuery = document.querySelector('#quota-query');
const quotaStatus = document.querySelector('#quota-status');
const quotaTable = document.querySelector('#quota-table');
const quotaRows = document.querySelector('#quota-rows');
const sourceHosts = new Set(['zhihu.com', 'www.zhihu.com', 'zhuanlan.zhihu.com']);
const sourcePath = /^\/(?:p\/\d+|question\/\d+(?:\/answer\/\d+)?|answer\/\d+)$/u;
const quotaTime = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai' });
let displayedQuery;
let displayedQuotaTime;

function showQuery() {
  if (!displayedQuery) return;
  const {value, mode, count} = displayedQuery;
  const label = mode === 'agent' ? t('搜索 + 直答摘录', 'Search and Zhida excerpts') : t('只搜知乎', 'Zhihu search only');
  resultQuery.textContent = [value, label, count === undefined ? '' : t(count + ' 个来源', count + ' sources')].filter(Boolean).join(' · ');
}
document.addEventListener('desk:language', () => {
  showQuery();
  if (displayedQuotaTime) quotaStatus.textContent = t('更新于 ', 'Updated at ') + displayedQuotaTime;
});

function setConnection(state, label) {
  connection.dataset.state = state;
  connection.textContent = label;
  authorize.hidden = state !== 'unauthorized';
}

function updateLength() {
  topic.setCustomValidity('');
  length.textContent = `${topic.value.trim().length} / ${topic.maxLength}`;
}

function sourceHref(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port
      && sourceHosts.has(url.hostname) && sourcePath.test(url.pathname)) {
      return value;
    }
  } catch {
    return null;
  }
  return null;
}

function renderSources(sources, findings) {
  const quotesBySource = new Map();
  for (const { sourceId, quote } of findings) {
    if (!quotesBySource.has(sourceId)) quotesBySource.set(sourceId, new Set());
    quotesBySource.get(sourceId).add(quote);
  }

  for (const source of sources) {
    const href = sourceHref(source.url);
    if (!href) continue;

    const card = document.createElement('li');
    const heading = document.createElement('h3');
    const link = document.createElement('a');
    link.href = href;
    link.textContent = source.title;
    link.setAttribute('aria-label', `${source.title}（查看知乎原文）`);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    heading.append(link);
    card.append(heading);

    if (source.author) {
      const author = document.createElement('p');
      author.className = 'source-author';
      author.textContent = source.author;
      card.append(author);
    }

    const summary = document.createElement('p');
    summary.className = 'source-snippet';
    summary.textContent = source.snippet;
    if (source.snippet.length > 260) {
      const details = document.createElement('details');
      const toggle = document.createElement('summary');
      toggle.textContent = '阅读完整摘要';
      const preview = document.createElement('p');
      preview.className = 'source-preview';
      preview.textContent = Array.from(source.snippet).slice(0, 135).join('') + '…';
      details.append(toggle, summary);
      details.addEventListener('toggle', () => { preview.hidden = details.open; });
      card.append(preview, details);
    } else {
      card.append(summary);
    }

    for (const quote of quotesBySource.get(source.id) ?? []) {
      if (!quote || !source.snippet.includes(quote)) continue;
      if (quote === source.snippet) {
        const verified = document.createElement('small');
        verified.className = 'source-verified';
        verified.textContent = '直答摘录覆盖全文摘要';
        card.append(verified);
        continue;
      }
      const excerpt = document.createElement('blockquote');
      excerpt.textContent = quote;
      card.append(excerpt);
    }
    sourceList.append(card);
  }

  sourceList.hidden = sourceList.childElementCount === 0;
}

async function checkAuthorization() {
  try {
    const response = await siteFetch('/api/zhihu/status');
    const data = await response.json();
    if (!response.ok || typeof data.configured !== 'boolean') throw new Error();
    if (connection.dataset.state !== 'checking') return;

    if (data.configured) {
      setConnection('configured', '授权已配置');
    } else {
      setConnection('unauthorized', '待配置授权');
      if (!resultState.dataset.state) {
        resultState.textContent = '配置服务端授权后即可查询。';
      }
    }
  } catch {
    if (connection.dataset.state === 'checking') {
      setConnection('unavailable', '状态暂不可用');
    }
  }
}

topic.addEventListener('input', updateLength);

const linkedTopic = new URLSearchParams(location.search).get('topic')?.trim();
if (linkedTopic && linkedTopic.length >= topic.minLength && linkedTopic.length <= topic.maxLength) {
  topic.value = linkedTopic;
  updateLength();
}

for (const sample of document.querySelectorAll('[data-topic]')) {
  sample.addEventListener('click', () => {
    topic.value = sample.dataset.topic;
    updateLength();
    topic.focus();
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;

  const value = topic.value.trim();
  if (value.length < topic.minLength) {
    topic.setCustomValidity(t('请输入至少两个字符的公开题材。', 'Enter at least two characters.'));
    topic.reportValidity();
    return;
  }

  const mode = searchMode.value;
  displayedQuery = {value, mode};
  resultQuery.hidden = false;
  showQuery();
  researchExamples.hidden = true;
  submit.disabled = true;
  model.hidden = true;
  sourceList.hidden = true;
  sourceList.replaceChildren();
  resultState.dataset.state = 'loading';
  resultState.textContent = '正在检索题材资料…';

  try {
    const response = await siteFetch('/api/zhihu/topic-context', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: value, mode }),
    });
    const data = await response.json();

    if (!response.ok || !Array.isArray(data.sources) || !Array.isArray(data.findings)) {
      resultState.dataset.state = 'error';
      resultState.textContent = data.error?.message || '没有收到有效的题材资料，请重试。';
      if (data.error?.code === 'AUTH_REQUIRED') {
        setConnection('unauthorized', '待配置授权');
      } else if (data.error?.code === 'AUTH_INVALID' || data.error?.code === 'MODEL_UNAVAILABLE') {
        setConnection('unauthorized', '知乎授权未通过');
      }
      return;
    }

    setConnection('connected', '知乎检索已返回');
    if (data.status === 'quoted' && typeof data.model === 'string' && data.model) {
      model.textContent = data.model;
      model.hidden = false;
    }
    renderSources(data.sources, data.status === 'quoted' ? data.findings : []);
    resultState.dataset.state = data.status === 'quoted' ? 'success' : 'limited';
    if (sourceList.hidden) {
      model.hidden = true;
      resultState.textContent = data.status === 'no_sources' && data.notice
        ? data.notice : '未找到可打开的知乎原文，请尝试其他关键词。';
    } else {
      displayedQuery.count = sourceList.childElementCount;
      showQuery();
      resultState.textContent = data.notice || (data.status === 'search_only'
        ? '本次仅展示知乎搜索摘要。' : '直答摘录来自下列搜索摘要。');
    }
  } catch {
    resultState.dataset.state = 'error';
    resultState.textContent = '暂时无法获取题材资料，请重试。';
  } finally {
    submit.disabled = false;
  }
});

quotaQuery.addEventListener('click', async () => {
  displayedQuotaTime = undefined;
  quotaQuery.disabled = true;
  quotaStatus.hidden = false;
  quotaStatus.dataset.state = 'loading';
  quotaStatus.textContent = '正在查询…';
  try {
    const response = await siteFetch('/api/zhihu/quota');
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.items)) {
      throw new Error(data.error?.message || '暂时无法查询今日额度。');
    }

    const rows = data.items.map(item => {
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = item.label || item.id;
      row.append(label);
      for (const value of [item.limit, item.remaining, item.used]) {
        const cell = document.createElement('td');
        cell.textContent = Number.isFinite(value) ? String(value) : '—';
        row.append(cell);
      }
      return row;
    });
    quotaRows.replaceChildren(...rows);
    quotaTable.hidden = rows.length === 0;
    quotaStatus.dataset.state = 'ready';
    const time = new Date(data.checkedAt);
    quotaStatus.textContent = rows.length === 0 ? '知乎暂未返回可展示的额度。'
      : !data.checkedAt || Number.isNaN(time.getTime()) ? '已更新今日额度' : t('更新于 ', 'Updated at ') + (displayedQuotaTime = quotaTime.format(time));
  } catch (error) {
    quotaRows.replaceChildren();
    quotaTable.hidden = true;
    quotaStatus.dataset.state = 'error';
    quotaStatus.textContent = error.message || '暂时无法查询今日额度。';
  } finally {
    quotaQuery.disabled = false;
  }
});

if (staticPages) {
  setConnection('unavailable', '实时检索需要服务端');
  resultState.textContent = '此版本可查看工作台中的知乎每日线索与素材库。';
  submit.disabled = quotaQuery.disabled = topic.disabled = searchMode.disabled = true;
  for (const button of form.querySelectorAll('[data-topic]')) button.disabled = true;
} else checkAuthorization();
