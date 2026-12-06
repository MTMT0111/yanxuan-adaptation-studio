import { t } from './language.js';
import { loadGuideAssets } from './guide-assets.js';
import { matchGuide } from './guide-matcher.mjs';
import { sendGuidePrefill } from './guide-prefill.js';
import {
  GUIDE_ROLES, GUIDE_FIELDS, GUIDE_OPTIONS, guideOptionIds, normalizeGuideState,
  guideHash, guideStateFromHash, splitGuideHash, readGuideSession, writeGuideSession,
} from './guide-state.mjs';
import { makePickButton } from './shelf-picks.js';

const roles = {
  author: {
    title: ['原创作者 / 版权方', 'Author / rights holder'],
    description: ['想把自己的小说或大纲改成剧本。', 'Adapt your story or outline for the screen.'],
    benefit: ['找同类案例，预填投稿', 'Find comparable titles and prepare a submission'],
    icon: ['M13 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5', 'm12 11 6.7-6.7a1.5 1.5 0 0 1 2.1 2.1L14 13l-3 1z', 'M7 17h9'],
  },
  buyer: {
    title: ['平台 / 制作采购方', 'Platform / production buyer'],
    description: ['按题材、发行市场和拍摄条件找剧本。', 'Find scripts by genre, release market and production constraints.'],
    benefit: ['筛开放来稿，对比试拍场次', 'Filter open submissions and compare pilot scenes'],
    icon: ['M4 10h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'm4 10-1-4 15-4 1 4z', 'm7 5 3 3m3-4 3 3M8 15h8'],
  },
  learner: {
    title: ['学习 / 体验访客', 'Learner / explorer'],
    description: ['想试做改编初审，或看看文字怎么变成镜头。', 'Try reviewing an adaptation or see how prose becomes a filmed scene.'],
    benefit: ['直接试评样稿，查看分镜与制作 Skill', 'Review a sample, explore storyboards and production skills'],
    icon: ['M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m-7-7h7M3 9h6', 'M17 3v3M7 3v3M7 18v3', 'M20 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1.2 2.8L22 19'],
  },
};

const fields = {
  genre: ['题材', 'Genre'],
  format: ['改编形态', 'Adaptation format'],
  stage: ['篇幅与状态', 'Length and stage'],
  intent: ['当前诉求', 'What you want to do'],
  market: ['目标市场', 'Release market'],
  limit: ['选片限制', 'Selection constraints'],
  topic: ['想体验什么', 'What to explore'],
  source: ['内容来源', 'Source'],
};

const badges = {
  open: ['开放洽谈来稿', 'Submission open to inquiries'],
  reference: ['参考对标剧目 · 非在售版权', 'Reference title · Rights not for sale here'],
  research: ['改编拆解 / 方法 / 试评', 'Adaptation study / method / sample'],
};

const copy = pair => t(...pair);

function el(tag, value = '', className = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

function button(label, action, focusKey, className = 'guide-button') {
  const node = el('button', label, className);
  node.type = 'button';
  node.dataset.guideFocus = focusKey;
  node.addEventListener('click', action);
  return node;
}

function icon(paths) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const coordinates of paths) {
    const path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', coordinates);
    svg.append(path);
  }
  return svg;
}

function radioNavigation(group) {
  group.addEventListener('keydown', event => {
    const choices = [...group.children].filter(node => node.getAttribute('role') === 'radio');
    const index = choices.indexOf(event.target);
    if (index < 0) return;
    let next;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp': next = (index - 1 + choices.length) % choices.length; break;
      case 'ArrowRight':
      case 'ArrowDown': next = (index + 1) % choices.length; break;
      case 'Home': next = 0; break;
      case 'End': next = choices.length - 1; break;
      default: return;
    }
    event.preventDefault();
    choices[next].click();
  });
}

function currentGuideRoute() {
  return ['', 'exchange', 'guide'].includes(splitGuideHash(location.hash).route);
}

export function startOnboardingGuide(root) {
  const saved = readGuideSession();
  const shared = guideStateFromHash(location.hash);
  let state = shared ?? saved.state;
  let phase = state ? 'matched' : 'idle';
  let collapsed = saved.collapsed && (!shared || guideHash(shared) === guideHash(saved.state));
  let assets;
  let loading;
  let catalogueExpiryTimer;
  root.setAttribute('translate', 'no');
  const pane = el('div', '', 'guide-content');
  const status = el('p', '', 'sr-only');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  root.replaceChildren(pane, status);

  function persist(syncHash = false) {
    writeGuideSession({ state, collapsed });
    if (syncHash && currentGuideRoute()) {
      const hash = guideHash(state, splitGuideHash(location.hash).route);
      if (hash !== location.hash) history.replaceState(history.state, '', hash);
    }
  }

  function loadAssets(force = false) {
    if ((!state && !assets) || loading || (assets && !force)) return;
    loading = Promise.resolve().then(loadGuideAssets)
      .then(next => {
        assets = next;
        clearTimeout(catalogueExpiryTimer);
        if (next.catalogExpiresAt) {
          catalogueExpiryTimer = setTimeout(() => loadAssets(true), Math.max(0, next.catalogExpiresAt - Date.now()));
        }
      })
      .catch(() => { assets = { unavailableCollections: ['research'] }; })
      .finally(() => {
        loading = null;
        render();
      });
  }

  function open() {
    collapsed = false;
    persist(Boolean(state));
    loadAssets();
    render(state ? firstFieldFocus() : 'role-author', false);
  }

  function collapse() {
    collapsed = true;
    persist();
    render('edit', false);
  }

  function chooseRole(role) {
    if (state?.role !== role) {
      state = normalizeGuideState({ role });
      phase = 'intake';
      persist(true);
      loadAssets();
    }
    render('role-' + role);
  }

  function chooseValue(field, id) {
    let value = id;
    if (field === 'genre') {
      value = id === 'any' ? [] : [id];
      if (state.role === 'buyer' && id !== 'any') {
        value = state.genre.includes(id) ? state.genre.filter(genre => genre !== id) : [...state.genre, id];
      }
    }
    state = normalizeGuideState({ ...state, [field]: value });
    phase = 'matched';
    persist(true);
    render(field + '-' + id);
  }

  function reset() {
    state = null;
    phase = 'idle';
    collapsed = false;
    persist(true);
    render('role-author', false);
  }

  function routeLink(label, href, focusKey, { target, options, primary = false } = {}) {
    const link = el('a', label, 'guide-button' + (primary ? ' guide-button-primary' : ''));
    link.href = href;
    link.dataset.guideFocus = focusKey;
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (target) sendGuidePrefill(target, state, options);
      collapsed = true;
      persist();
      location.hash = href;
      render();
    });
    return link;
  }

  function chosen(field, id) {
    if (field !== 'genre') return state[field] === id;
    return id === 'any' ? state.genre.length === 0 : state.genre.includes(id);
  }

  function visibleOptionIds(field) {
    const ids = guideOptionIds(state.role, field);
    return state.role === 'author' && field === 'genre' ? ids.filter(id => id !== 'any') : ids;
  }

  function firstFieldFocus() {
    const field = GUIDE_FIELDS[state.role][0];
    const ids = visibleOptionIds(field);
    const id = ids.find(value => chosen(field, value)) ?? ids[0];
    return field + '-' + id;
  }

  function summary() {
    if (!state) return t('浏览全部内容', 'Browse all content');
    const selected = GUIDE_FIELDS[state.role].flatMap(field => {
      if (field === 'genre' && !state.genre.length) return [];
      const value = state[field];
      const options = Array.isArray(value) ? value : [value];
      return options.map(id => copy(GUIDE_OPTIONS[field][id]));
    });
    return [copy(roles[state.role].title), ...selected].join(' · ');
  }

  function renderCollapsed() {
    const bar = el('div', '', 'guide-context');
    const label = el('div', '', 'guide-context-view');
    label.append(el('span', t('当前视角', 'Current view')), el('strong', summary()));
    const actions = el('div', '', 'guide-context-actions');
    const edit = button(state ? t('修改需求', 'Edit preferences') : t('展开导引', 'Open guide'), open, 'edit');
    edit.setAttribute('aria-expanded', 'false');
    actions.append(edit);
    if (state) actions.append(button(t('重置视角', 'Reset view'), reset, 'reset'));
    bar.append(label, actions);
    return bar;
  }

  function renderRoles() {
    const group = el('div', '', 'guide-roles');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', t('选择你的角色', 'Choose your role'));
    for (const role of GUIDE_ROLES) {
      const meta = roles[role];
      const tile = button('', () => chooseRole(role), 'role-' + role, 'guide-role');
      tile.dataset.guideRole = role;
      tile.setAttribute('role', 'radio');
      tile.setAttribute('aria-checked', String(state?.role === role));
      tile.setAttribute('aria-label', copy(meta.title));
      tile.setAttribute('aria-describedby', 'guide-role-description-' + role);
      tile.tabIndex = (state?.role ?? GUIDE_ROLES[0]) === role ? 0 : -1;
      const text = el('span', '', 'guide-role-text');
      const description = el('span', '', 'guide-role-description');
      description.id = 'guide-role-description-' + role;
      description.append(el('span', copy(meta.description)), el('span', copy(meta.benefit), 'guide-role-benefit'));
      text.append(el('strong', copy(meta.title)), description);
      tile.append(icon(meta.icon), text);
      group.append(tile);
    }
    radioNavigation(group);
    return group;
  }

  function renderQuestion(field) {
    const row = el('div', '', 'guide-question');
    const title = el('strong', copy(fields[field]));
    title.id = 'guide-field-' + field;
    const multiple = field === 'genre' && state.role === 'buyer';
    const group = el('div', '', 'guide-chips');
    group.setAttribute('role', multiple ? 'group' : 'radiogroup');
    group.setAttribute('aria-labelledby', title.id);
    const ids = visibleOptionIds(field);
    const active = ids.find(id => chosen(field, id)) ?? ids[0];
    for (const id of ids) {
      const chip = button(copy(GUIDE_OPTIONS[field][id]), () => chooseValue(field, id), field + '-' + id, 'guide-chip');
      chip.dataset.guideField = field;
      chip.dataset.guideOption = id;
      if (!multiple) {
        chip.setAttribute('role', 'radio');
        chip.tabIndex = id === active ? 0 : -1;
      }
      chip.setAttribute(multiple ? 'aria-pressed' : 'aria-checked', String(chosen(field, id)));
      group.append(chip);
    }
    if (!multiple) radioNavigation(group);
    row.append(title, group);
    return row;
  }

  function catalogueAction() {
    return routeLink(t('带条件浏览市场目录', 'Browse the catalogue with these filters'), '#exchange-catalogue', 'catalogue', {
      target: 'exchange-catalogue',
    });
  }

  function buyerAction(register, primary) {
    return routeLink(register ? t('登记选片需求', 'Register selection needs') : t('前往采购台筛查本地稿件', 'Screen local manuscripts in the buyer desk'),
      '#buyer-desk', register ? 'register' : 'buyer-desk',
      { target: 'buyer-desk', options: register ? { action: 'register' } : {}, primary });
  }

  function renderActions(result) {
    const actions = el('div', '', 'guide-actions');
    if (state.role === 'author') {
      const selfTest = state.intent === 'self-test';
      actions.append(
        routeLink(t('带着条件去投稿', 'Continue to submission'), '#exchange-submit', 'author-intake', { target: 'author-intake', primary: !selfTest }),
        routeLink(t('先自测我的稿件', 'Test my manuscript first'), '#workbench', 'workbench', { target: 'workbench', primary: selfTest }),
      );
    }
    if (state.role === 'buyer') {
      if (!result || result.publicStatus === 'matched') actions.append(buyerAction(false, true));
      actions.append(catalogueAction(), routeLink(t('查看选片夹', 'View shortlist'), '#exchange-picks', 'shortlist'));
    }
    if (state.role === 'learner' && state.topic === 'aigc' && result?.count) {
      actions.append(routeLink(t('打开分镜提示词工作室', 'Open the storyboard prompt studio'), '#prompt-studio', 'prompt-studio'));
    }
    return actions;
  }

  function renderPublicStatus(result) {
    const callout = el('div', '', 'guide-callout');
    const available = result.publicStatus === 'empty';
    callout.append(
      el('h3', available ? t('当前暂无匹配的公开可洽谈来稿', 'No open submissions match these filters') :
        t('暂时无法核验公开目录', 'The public catalogue could not be verified')),
      el('p', t('你可以先将需求存在这台设备，或导入自己的稿件筛查。', 'Save your requirements on this device or import your own manuscripts to screen.')),
    );
    const actions = el('div', '', 'guide-actions');
    actions.append(buyerAction(true, true), buyerAction(false, false));
    callout.append(actions);
    return callout;
  }

  function renderItem(item) {
    const card = el('article', '', 'guide-match');
    card.dataset.guideBadge = item.badge;
    const head = el('div', '', 'guide-match-head');
    head.append(el('h4', copy(item.title)), el('span', copy(badges[item.badge]), 'guide-badge'));
    card.append(head);
    if (item.details?.length) {
      const details = el('dl', '', 'guide-details');
      for (const detail of item.details) {
        const entry = el('div');
        entry.append(el('dt', copy(detail.label)), el('dd', copy(detail.value)));
        details.append(entry);
      }
      card.append(details);
    }
    const reasons = el('p', '', 'guide-reasons');
    reasons.append(el('strong', t('匹配依据', 'Why this matches')), el('span', item.matchReasons.map(copy).join(' · ')));
    card.append(reasons);
    const actions = el('div', '', 'guide-actions');
    if (item.href) {
      const lesson = state.role === 'learner' && state.topic === 'trial';
      const label = lesson ? t('打开试评', 'Start review') : t('查看详情', 'View details');
      const link = routeLink(label, item.href, 'result-' + item.id, { target: item.prefillTarget, options: item.prefillOptions });
      link.setAttribute('aria-label', label + ' · ' + copy(item.title));
      actions.append(link);
    }
    if (item.download) {
      const download = el('a', t('下载 Skill', 'Download skill'), 'guide-button');
      download.href = item.download;
      download.download = '';
      download.dataset.guideFocus = 'download-' + item.id;
      download.setAttribute('aria-label', download.textContent + ' · ' + copy(item.title));
      actions.append(download);
    }
    if (state.role === 'buyer' && item.pickId) {
      const pick = makePickButton(item.pickId, true);
      pick.dataset.guideFocus = 'pick-' + item.id;
      actions.append(pick);
    }
    if (actions.childElementCount) card.append(actions);
    return card;
  }

  function resultMessage(result) {
    if (!result) return t('正在查找可用内容…', 'Finding available materials…');
    return t(`已匹配 ${result.count} 项内容`, `${result.count} matching ${result.count === 1 ? 'result' : 'results'}`);
  }

  function renderResults(result) {
    const region = el('section', '', 'guide-results');
    region.setAttribute('aria-label', t('匹配结果', 'Matching results'));
    const head = el('div', '', 'guide-result-head');
    head.append(el('h3', resultMessage(result)));
    const actions = renderActions(result);
    if (actions.childElementCount) head.append(actions);
    region.append(head);
    if (!result) return region;
    if (state.role === 'buyer' && result.publicStatus !== 'matched') region.append(renderPublicStatus(result));
    if (result.publicStatus === 'matched' && result.catalogPartial) {
      region.append(el('p', t('公开目录仅部分可核验，结果限于已核验记录。', 'Only part of the public catalogue could be verified. Results reflect the verified records.'), 'guide-catalogue-status'));
    }
    if (result.formatAdvice) {
      const advice = el('div', '', 'guide-callout');
      advice.append(el('h3', t('改编形态建议', 'Suggested adaptation format')), el('p', copy(result.formatAdvice)));
      region.append(advice);
    }
    const studySourcesUnavailable = state.role === 'learner' && assets?.unavailableCollections?.length;
    if (studySourcesUnavailable && result.count) {
      region.append(el('p', t('部分资料暂不可用，已显示可核验的结果。', 'Some materials are unavailable. Results reflect the sources that loaded.'), 'guide-catalogue-status'));
    }
    if (state.role === 'learner' && !result.count) {
      const empty = el('div', '', 'guide-callout');
      empty.append(el('h3', studySourcesUnavailable
        ? t('部分资料加载失败，暂时无法确认是否有符合条件的内容', 'Some materials failed to load, so matches could not be confirmed')
        : t('这个主题暂无符合来源条件的内容', 'No materials match this topic and source')));
      if (state.source !== 'any') {
        empty.append(button(t('查看全部来源', 'Show all sources'), () => chooseValue('source', 'any'), 'clear-source'));
      }
      region.append(empty);
    }
    for (const group of result.groups) {
      const section = el('section', '', 'guide-result-group');
      const grid = el('div', '', 'guide-matches');
      grid.append(...group.items.map(renderItem));
      section.append(el('h3', copy(group.label)), grid);
      region.append(section);
    }
    return region;
  }

  function render(focusKey = document.activeElement?.dataset.guideFocus, preventScroll = true) {
    root.dataset.guideState = collapsed ? 'collapsed' : phase;
    root.setAttribute('aria-label', t('三角色导引', 'Role guide'));
    if (collapsed) {
      pane.replaceChildren(renderCollapsed());
      status.textContent = '';
    } else {
      const head = el('header', '', 'guide-head');
      const intro = el('div');
      intro.append(
        el('h2', t('找到适合你的工作流', 'Find the right workflow')),
        el('p', t('选一个角色，按你的需求查看项目里的作品与工具。', 'Choose a role to find titles, examples and tools for your next step.')),
      );
      const collapseButton = button(state ? t('收起导引', 'Collapse guide') : t('跳过导引', 'Skip guide'), collapse, 'collapse');
      collapseButton.setAttribute('aria-expanded', 'true');
      head.append(intro, collapseButton);
      pane.replaceChildren(head, renderRoles());
      if (state) {
        const intake = el('div', '', 'guide-intake');
        intake.setAttribute('role', 'group');
        intake.setAttribute('aria-label', t('选择条件', 'Choose preferences'));
        intake.append(...GUIDE_FIELDS[state.role].map(renderQuestion));
        const result = assets ? matchGuide(state, assets) : null;
        pane.append(intake, renderResults(result));
        status.textContent = resultMessage(result);
        document.dispatchEvent(new Event('shelf:rendered'));
      } else {
        status.textContent = '';
      }
    }
    if (focusKey) pane.querySelector('[data-guide-focus="' + CSS.escape(focusKey) + '"]')?.focus({ preventScroll });
  }

  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || collapsed) return;
    event.preventDefault();
    collapse();
  });
  window.addEventListener('hashchange', () => {
    if (!currentGuideRoute()) return;
    const incoming = guideStateFromHash(location.hash);
    if (!incoming && state) persist(true);
    if (incoming && guideHash(incoming) !== guideHash(state)) {
      state = incoming;
      phase = 'matched';
      collapsed = false;
      persist();
      loadAssets();
      render();
    }
  });
  document.addEventListener('desk:language', () => render());
  document.addEventListener('guide:catalog-updated', () => loadAssets(true));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && assets?.catalogExpiresAt && Date.now() >= assets.catalogExpiresAt) loadAssets(true);
  });
  persist(Boolean(state && !shared));
  loadAssets();
  render();
}
