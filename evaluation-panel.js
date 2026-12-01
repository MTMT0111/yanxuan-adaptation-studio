/**
 * evaluation-panel.js — 研究版 v0.2 展示面板
 *
 * 只负责渲染 buildView() 的结果；不计算分数、不生成百分位。
 */

import { buildView, statusLine } from './evaluation-v02-view.mjs';

const FIXTURE_URL = new URL('./docs/demo/evaluation-v02-fixture.json', import.meta.url);

const state = {
  fixture: null,
  audience: 'buyer',
  lang: 'zh',
  theme: 'light',
  evidenceOpen: true
};

// 演示与截图可直接用 ?lang=en&theme=dark&audience=author 指定初始状态
const initial = new URLSearchParams(location.search);
if (['buyer', 'author'].includes(initial.get('audience'))) state.audience = initial.get('audience');
if (['zh', 'en'].includes(initial.get('lang'))) state.lang = initial.get('lang');
if (['light', 'dark'].includes(initial.get('theme'))) state.theme = initial.get('theme');
if (initial.get('evidence') === 'closed') state.evidenceOpen = false;

const root = document.querySelector('#evaluation-root');
const status = document.querySelector('#evaluation-status');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const toggle = document.querySelector('#theme-toggle');
  if (toggle) toggle.setAttribute('aria-pressed', String(state.theme === 'dark'));
}

function renderControls(view) {
  const controls = el('div', 'controls');

  const audienceGroup = el('div', 'control-group');
  audienceGroup.append(el('span', 'control-label', state.lang === 'zh' ? '受众' : 'Audience'));
  for (const [id, zh, en] of [['buyer', '采购端', 'Buyer'], ['author', '作者端', 'Author']]) {
    const button = el('button', 'seg-btn', state.lang === 'zh' ? zh : en);
    button.type = 'button';
    button.dataset.audience = id;
    button.setAttribute('aria-pressed', String(view.audience === id));
    button.addEventListener('click', () => {
      state.audience = id;
      render();
    });
    audienceGroup.append(button);
  }
  controls.append(audienceGroup);

  const langButton = el('button', 'seg-btn', state.lang === 'zh' ? 'EN' : '中文');
  langButton.type = 'button';
  langButton.id = 'lang-toggle';
  langButton.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    render();
  });
  controls.append(langButton);

  const evidenceButton = el('button', 'seg-btn', state.lang === 'zh'
    ? (state.evidenceOpen ? '收起依据' : '展开依据')
    : (state.evidenceOpen ? 'Hide evidence' : 'Show evidence'));
  evidenceButton.type = 'button';
  evidenceButton.id = 'evidence-toggle';
  evidenceButton.setAttribute('aria-pressed', String(state.evidenceOpen));
  evidenceButton.addEventListener('click', () => {
    state.evidenceOpen = !state.evidenceOpen;
    render();
  });
  controls.append(evidenceButton);

  const themeButton = el('button', 'seg-btn', state.lang === 'zh'
    ? (state.theme === 'dark' ? '日间' : '夜间')
    : (state.theme === 'dark' ? 'Light' : 'Dark'));
  themeButton.type = 'button';
  themeButton.id = 'theme-toggle';
  themeButton.setAttribute('aria-pressed', String(state.theme === 'dark'));
  themeButton.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    render();
  });
  controls.append(themeButton);

  return controls;
}

function renderDimension(dimension, view) {
  const card = el('article', 'dimension');
  card.dataset.status = dimension.status;

  const head = el('header', 'dimension-head');
  head.append(el('h3', 'dimension-label', dimension.label));

  const chip = el('span', 'score-chip', dimension.scoreText);
  chip.dataset.na = String(dimension.isNA);
  head.append(chip);
  card.append(head);

  if (dimension.isNA) {
    card.append(el('p', 'dimension-note', state.lang === 'zh'
      ? '不可评：当前材料不足以判断。此项不计为 0 分。'
      : 'Not scorable: the material does not support a judgement. This item is not counted as zero.'));
  } else if (dimension.status === 'missing-evidence') {
    card.append(el('p', 'dimension-note warn', state.lang === 'zh'
      ? '证据缺失：该分数没有可定位的原文，暂不计入对外结论。'
      : 'Missing evidence: this score has no traceable source, so it is excluded from outward conclusions.'));
  }

  if (state.evidenceOpen && dimension.evidence.length) {
    const list = el('ul', 'evidence-list');
    for (const item of dimension.evidence) {
      const li = el('li', 'evidence');
      li.append(el('span', 'evidence-location', item.location || (state.lang === 'zh' ? '位置未标注' : 'Location not given')));
      li.append(el('blockquote', 'evidence-quote', item.quote || ''));
      li.append(el('p', 'evidence-reason', item.reason || ''));
      list.append(li);
    }
    card.append(list);
  } else if (state.evidenceOpen && !dimension.evidence.length && !dimension.isNA) {
    card.append(el('p', 'dimension-note warn', state.lang === 'zh'
      ? '未提供原文位置与摘录。'
      : 'No source location or excerpt supplied.'));
  }

  return card;
}

function renderFormats(view) {
  const section = el('section', 'panel-section');
  section.append(el('h2', 'section-title', state.lang === 'zh' ? '形态推荐（排序）' : 'Format ranking'));

  const list = el('ol', 'format-list');
  view.formats.forEach((format, index) => {
    const card = el('li', 'format-card');
    const head = el('div', 'format-head');
    head.append(el('span', 'format-rank', `#${index + 1}`));
    head.append(el('h3', 'format-label', format.label));
    const score = el('span', 'format-score', `${format.roundedScore} / ${format.grade}`);
    head.append(score);
    card.append(head);

    const reasons = el('div', 'format-block');
    reasons.append(el('span', 'block-title', state.lang === 'zh' ? '依据' : 'Reasons'));
    const reasonList = el('ul', 'block-list');
    for (const text of format.reasons) reasonList.append(el('li', null, text));
    reasons.append(reasonList);
    card.append(reasons);

    const risks = el('div', 'format-block');
    risks.append(el('span', 'block-title', state.lang === 'zh' ? '风险' : 'Risks'));
    const riskList = el('ul', 'block-list');
    for (const text of format.risks) riskList.append(el('li', null, text));
    risks.append(riskList);
    card.append(risks);

    list.append(card);
  });
  section.append(list);
  return section;
}

function renderFeasibility(view) {
  const section = el('section', 'panel-section');
  section.append(el('h2', 'section-title', state.lang === 'zh'
    ? '制作可行性（独立于文本潜力）'
    : 'Production feasibility (separate from text potential)'));

  const grid = el('div', 'feasibility-grid');
  for (const item of view.feasibility) {
    const cell = el('div', 'feasibility-cell');
    cell.append(el('span', 'feasibility-label', item.label));
    cell.append(el('span', 'feasibility-value', item.text));
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${item.value ?? 0}%`;
    bar.append(fill);
    cell.append(bar);
    grid.append(cell);
  }
  section.append(grid);
  section.append(el('p', 'section-note', state.lang === 'zh'
    ? '仅表示制作压力，不进入文本分，也不改变形态排序以外的判断。'
    : 'Pressure only. It does not feed the text score.'));
  return section;
}

function renderBlocked(view) {
  const wrap = el('section', 'blocked-panel');
  wrap.setAttribute('role', 'alert');
  wrap.append(el('h1', 'blocked-title', state.lang === 'zh'
    ? '演示数据校验失败'
    : 'Demo data failed validation'));
  wrap.append(el('p', 'blocked-lead', state.lang === 'zh'
    ? '为避免展示不成立的结论，本页不渲染分数、结论与形态推荐。请先修正 fixture 后重试。'
    : 'To avoid presenting an unsupported conclusion, scores, decision and format ranking are withheld. Fix the fixture and reload.'));
  const list = el('ul', 'blocked-list');
  for (const problem of view.problems) list.append(el('li', null, problem));
  wrap.append(list);
  return wrap;
}

function render() {
  if (!state.fixture) return;
  const view = buildView(state.fixture, { audience: state.audience, lang: state.lang });

  root.replaceChildren();

  if (view.blocked) {
    applyTheme();
    root.append(renderBlocked(view));
    return;
  }

  const header = el('header', 'panel-header');
  const badges = el('div', 'badge-row');
  const version = el('span', 'badge badge-version', view.versionLabel);
  const evidence = el('span', 'badge badge-evidence', view.evidenceBadge[state.lang]);
  evidence.dataset.status = view.evidenceStatus;
  badges.append(version, evidence);
  header.append(badges);
  header.append(el('h1', 'panel-title', view.title));
  header.append(el('p', 'panel-subtitle', view.subtitle));
  header.append(el('p', 'panel-disclaimer', view.disclaimer));
  header.append(renderControls(view));
  root.append(header);

  const decision = el('section', 'decision');
  if (view.showDecision) {
    decision.dataset.decision = view.decision;
    decision.append(el('span', 'decision-label', state.lang === 'zh' ? '结论' : 'Decision'));
    decision.append(el('strong', 'decision-value', view.decisionLabel[state.lang]));
    decision.append(el('p', 'decision-note', state.lang === 'zh'
      ? '切换采购端／作者端只改变措辞，底层状态不变。'
      : 'Switching buyer/author changes wording only; the underlying state is unchanged.'));
  } else {
    decision.dataset.decision = 'withheld';
    decision.append(el('span', 'decision-label', state.lang === 'zh' ? '暂不形成结论' : 'No conclusion'));
    decision.append(el('strong', 'decision-value', view.withheldNote));
    decision.append(el('p', 'decision-note', state.lang === 'zh'
      ? '证据状态为「局部可评」或材料不足时，不做采购判断。'
      : 'When evidence is partial or insufficient, no purchase judgement is made.'));
  }
  root.append(decision);

  const line = statusLine(view);
  if (line) root.append(el('p', 'status-line', line));

  const dims = el('section', 'panel-section');
  dims.append(el('h2', 'section-title', state.lang === 'zh' ? '文本潜力（五维）' : 'Text potential (five dimensions)'));
  const grid = el('div', 'dimension-grid');
  for (const dimension of view.dimensions) grid.append(renderDimension(dimension, view));
  dims.append(grid);
  root.append(dims);

  root.append(renderFeasibility(view));
  root.append(renderFormats(view));

  if (view.limitations.length) {
    const limits = el('section', 'panel-section limits');
    limits.append(el('h2', 'section-title', state.lang === 'zh' ? '已知限制' : 'Known limitations'));
    const list = el('ul', 'limit-list');
    for (const text of view.limitations) list.append(el('li', null, text));
    limits.append(list);
    root.append(limits);
  }

  if (status) status.textContent = '';
}

async function boot() {
  try {
    const response = await fetch(FIXTURE_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.fixture = await response.json();
  } catch (error) {
    if (status) {
      status.textContent = `fixture 加载失败：${error.message}。请通过本机服务或 Pages 打开本页。`;
    }
    return;
  }
  applyTheme();
  render();
}

document.querySelector('#evaluation-root')?.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    state.evidenceOpen = false;
    render();
  }
});

boot();
