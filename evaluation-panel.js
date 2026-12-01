/** 研究版 v0.2 可挂载展示面板。只渲染，不计算或推断分数。 */
import { buildView, statusLine } from './evaluation-v02-view.mjs';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** 在任意容器中挂载评估结果。 */
export function mountEvaluationPanel(root, fixture, options = {}) {
  if (!(root instanceof HTMLElement)) throw new TypeError('评估面板需要有效的挂载容器');
  const state = {
    fixture,
    audience: ['buyer', 'author'].includes(options.audience) ? options.audience : fixture?.audience ?? 'buyer',
    lang: ['zh', 'en'].includes(options.lang) ? options.lang : 'zh',
    controls: options.controls !== false,
    evidenceOpen: options.evidenceOpen !== false,
  };
  root.classList.add('evaluation-v02');
  root.setAttribute('aria-live', 'polite');

  function renderControls(view) {
    const controls = el('div', 'controls');
    const group = el('div', 'control-group');
    group.append(el('span', 'control-label', state.lang === 'zh' ? '受众' : 'Audience'));
    for (const [id, zh, en] of [['buyer', '采购端', 'Buyer'], ['author', '作者端', 'Author']]) {
      const button = el('button', 'seg-btn', state.lang === 'zh' ? zh : en);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(view.audience === id));
      button.addEventListener('click', () => { state.audience = id; render(); });
      group.append(button);
    }
    controls.append(group);
    const evidence = el('button', 'seg-btn', state.lang === 'zh'
      ? (state.evidenceOpen ? '收起依据' : '展开依据')
      : (state.evidenceOpen ? 'Hide evidence' : 'Show evidence'));
    evidence.type = 'button';
    evidence.setAttribute('aria-pressed', String(state.evidenceOpen));
    evidence.addEventListener('click', () => { state.evidenceOpen = !state.evidenceOpen; render(); });
    controls.append(evidence);
    return controls;
  }

  function renderDimension(dimension) {
    const card = el('article', 'dimension');
    card.dataset.status = dimension.status;
    const head = el('header', 'dimension-head');
    head.append(el('h3', 'dimension-label', dimension.label));
    const chip = el('span', 'score-chip', dimension.scoreText);
    chip.dataset.na = String(dimension.isNA);
    head.append(chip);
    card.append(head);
    if (dimension.isNA) card.append(el('p', 'dimension-note', state.lang === 'zh'
      ? '不可评：当前材料不足以判断。此项不计为 0 分。'
      : 'Not scorable: the material does not support a judgement. This item is not counted as zero.'));
    else if (dimension.status === 'missing-evidence') card.append(el('p', 'dimension-note warn', state.lang === 'zh'
      ? '证据缺失：该分数没有可定位的原文。'
      : 'Missing evidence: this score has no traceable source.'));
    if (state.evidenceOpen && dimension.evidence.length) {
      const list = el('ul', 'evidence-list');
      for (const item of dimension.evidence) {
        const row = el('li', 'evidence');
        row.append(el('span', 'evidence-location', item.location), el('blockquote', 'evidence-quote', item.quote), el('p', 'evidence-reason', item.reason));
        list.append(row);
      }
      card.append(list);
    }
    return card;
  }

  function renderFeasibility(view) {
    const section = el('section', 'panel-section');
    section.append(el('h2', 'section-title', state.lang === 'zh' ? '制作可行性（独立于文本潜力）' : 'Production feasibility (separate from text potential)'));
    const grid = el('div', 'feasibility-grid');
    for (const item of view.feasibility) {
      const cell = el('div', 'feasibility-cell');
      cell.append(el('span', 'feasibility-label', item.label), el('span', 'feasibility-value', item.text));
      const bar = el('div', 'bar');
      const fill = el('div', 'bar-fill');
      fill.style.width = `${item.value ?? 0}%`;
      bar.append(fill);
      cell.append(bar);
      grid.append(cell);
    }
    section.append(grid, el('p', 'section-note', state.lang === 'zh' ? '仅表示制作压力，不进入文本分。' : 'Pressure only. It does not feed the text score.'));
    return section;
  }

  function renderFormats(view) {
    const section = el('section', 'panel-section');
    section.append(el('h2', 'section-title', state.lang === 'zh' ? '形态推荐（排序）' : 'Format ranking'));
    const list = el('ol', 'format-list');
    view.formats.forEach((format, index) => {
      const card = el('li', 'format-card');
      const head = el('div', 'format-head');
      head.append(el('span', 'format-rank', `#${index + 1}`), el('h3', 'format-label', format.label), el('span', 'format-score', `${format.roundedScore} / ${format.grade}`));
      card.append(head);
      for (const [label, items] of [[state.lang === 'zh' ? '依据' : 'Reasons', format.reasons], [state.lang === 'zh' ? '风险' : 'Risks', format.risks]]) {
        const block = el('div', 'format-block');
        block.append(el('span', 'block-title', label));
        const bullets = el('ul', 'block-list');
        for (const text of items) bullets.append(el('li', null, text));
        block.append(bullets);
        card.append(block);
      }
      list.append(card);
    });
    section.append(list);
    return section;
  }

  function renderBlocked(view) {
    const wrap = el('section', 'blocked-panel');
    wrap.setAttribute('role', 'alert');
    wrap.append(el('h2', 'blocked-title', state.lang === 'zh' ? '评估数据校验失败' : 'Evaluation data failed validation'));
    wrap.append(el('p', 'blocked-lead', state.lang === 'zh' ? '为避免展示不成立的结论，本面板已停止渲染。' : 'To avoid presenting an unsupported conclusion, this panel has stopped rendering.'));
    const list = el('ul', 'blocked-list');
    for (const problem of view.problems) list.append(el('li', null, problem));
    wrap.append(list);
    return wrap;
  }

  function render() {
    const view = buildView(state.fixture, { audience: state.audience, lang: state.lang });
    root.replaceChildren();
    if (view.blocked) { root.append(renderBlocked(view)); return; }
    const header = el('header', 'panel-header');
    const badges = el('div', 'badge-row');
    badges.append(el('span', 'badge badge-version', view.versionLabel));
    const evidence = el('span', 'badge badge-evidence', view.evidenceBadge[state.lang]);
    evidence.dataset.status = view.evidenceStatus;
    badges.append(evidence);
    header.append(badges, el('h2', 'panel-title', view.title), el('p', 'panel-subtitle', view.subtitle), el('p', 'panel-disclaimer', view.disclaimer));
    if (state.controls) header.append(renderControls(view));
    root.append(header);
    const decision = el('section', 'decision');
    if (view.showDecision) {
      decision.dataset.decision = view.decision;
      decision.append(el('span', 'decision-label', state.lang === 'zh' ? '结论' : 'Decision'), el('strong', 'decision-value', view.decisionLabel[state.lang]));
    } else {
      decision.dataset.decision = 'withheld';
      decision.append(el('span', 'decision-label', state.lang === 'zh' ? '暂不形成结论' : 'No conclusion'), el('strong', 'decision-value', view.withheldNote));
    }
    root.append(decision);
    const line = statusLine(view);
    if (line) root.append(el('p', 'status-line', line));
    const dims = el('section', 'panel-section');
    dims.append(el('h2', 'section-title', state.lang === 'zh' ? '文本潜力（五维）' : 'Text potential (five dimensions)'));
    const grid = el('div', 'dimension-grid');
    for (const dimension of view.dimensions) grid.append(renderDimension(dimension));
    dims.append(grid);
    root.append(dims);
    if (view.feasibility.some(item => item.value != null)) root.append(renderFeasibility(view));
    if (view.formats.length) root.append(renderFormats(view));
    if (view.limitations.length) {
      const limits = el('section', 'panel-section limits');
      limits.append(el('h2', 'section-title', state.lang === 'zh' ? '已知限制' : 'Known limitations'));
      const list = el('ul', 'limit-list');
      for (const text of view.limitations) list.append(el('li', null, text));
      limits.append(list);
      root.append(limits);
    }
  }

  function update(nextFixture = state.fixture, nextOptions = {}) {
    state.fixture = nextFixture;
    if (['buyer', 'author'].includes(nextOptions.audience)) state.audience = nextOptions.audience;
    if (['zh', 'en'].includes(nextOptions.lang)) state.lang = nextOptions.lang;
    if (typeof nextOptions.controls === 'boolean') state.controls = nextOptions.controls;
    render();
  }
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && state.evidenceOpen) { state.evidenceOpen = false; render(); } });
  render();
  return { update, destroy: () => root.replaceChildren() };
}
