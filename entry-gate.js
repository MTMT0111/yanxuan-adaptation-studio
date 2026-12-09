import { t, toggleLanguage } from './language.js';
import { mountZhihuLogin } from './zhihu-login.js';

const DONE_KEY = 'yanxuan:entry-done';
const STORE_KEY = 'yanxuan:entry';

const roles = [
  { id: 'author', ico: '✍', title: ['原创作者 / 版权方', 'Author / rights holder'], desc: ['把自己的小说或大纲改成剧本。', 'Adapt your story or outline for the screen.'], benefit: ['找同类案例，预填投稿', 'Find comparable titles and prepare a submission'], dest: '#exchange-submit' },
  { id: 'buyer', ico: '🎬', title: ['平台 / 制作采购方', 'Platform / production buyer'], desc: ['按题材、发行市场和拍摄条件找剧本。', 'Find scripts by genre, release market and constraints.'], benefit: ['筛开放来稿，对比试拍场次', 'Filter open submissions and compare pilot scenes'], dest: '#exchange' },
  { id: 'learner', ico: '🧭', title: ['学习 / 体验访客', 'Learner / explorer'], desc: ['试做改编初审，看看文字怎么变成镜头。', 'Try reviewing an adaptation, see how prose becomes film.'], benefit: ['直接试评样稿，查看分镜', 'Review a sample and explore storyboards'], dest: '#first-review' },
];

const genres = [
  ['suspense', '悬疑', 'Suspense'], ['romance', '甜宠', 'Romance'], ['comeback', '逆袭', 'Comeback'],
  ['reality', '现实', 'Realist'], ['costume', '古装', 'Period'], ['fantasy', '玄幻', 'Fantasy'],
];
const markets = [
  ['any', '不限', 'Any'], ['en', '英语高 ARPU（美/英/加/澳）', 'English high-ARPU (US/UK/CA/AU)'],
  ['sea', '东南亚（印尼/泰/越）', 'Southeast Asia (ID/TH/VN)'], ['latam', '拉美西葡（墨/巴）', 'Latin America (MX/BR)'],
  ['jpkr', '日韩', 'Japan & Korea'], ['mena', '中东阿语', 'Middle East (Arabic)'],
];
const intents = [
  ['cases', '找同类案例', 'Find comparable cases'], ['supply', '筛开放来稿', 'Filter open submissions'], ['sample', '试评样稿', 'Review a sample'],
];

const state = { step: 1, role: 'buyer', genre: '', market: 'any', intent: '' };
let overlay = null;

function skipReason() {
  if (new URLSearchParams(location.search).has('forceEntry')) return '';
  if (navigator.webdriver) return 'automation';
  if (new URLSearchParams(location.search).has('skipEntry')) return 'param';
  try { if (localStorage.getItem(DONE_KEY) === '1') return 'done'; }
  catch { /* browser storage is unavailable */ }
  return '';
}

function selected(group) {
  const node = overlay?.querySelector(`[data-group="${group}"] .entry-gate-chip.is-on`);
  return node ? node.dataset.value : '';
}

function pips() {
  return [1, 2, 3, 4].map(i => `<i class="${i <= state.step ? 'on' : ''}"></i>`).join('');
}

function roleCards() {
  return roles.map(role => `
    <button type="button" class="entry-gate-role ${role.id === state.role ? 'is-on' : ''}" data-role="${role.id}">
      <span class="ico">${role.ico}</span>
      <strong>${t(...role.title)}</strong>
      <span>${t(...role.desc)}</span>
      <span class="benefit">${t(...role.benefit)}</span>
    </button>`).join('');
}

function chips(group, list, current) {
  return `<div class="entry-gate-group"><h3>${t(group.zh, group.en)}</h3><div class="entry-gate-chips" data-group="${group.id}">${
    list.map(([value, zh, en]) => `<button type="button" class="entry-gate-chip ${value === current ? 'is-on' : ''}" data-value="${value}">${t(zh, en)}</button>`).join('')
  }</div></div>`;
}

function summary() {
  const role = roles.find(r => r.id === state.role) || roles[1];
  const genre = genres.find(g => g[0] === state.genre);
  const market = markets.find(m => m[0] === state.market);
  const intent = intents.find(i => i[0] === state.intent);
  return t('身份：', 'Role: ') + `<strong>${t(...role.title)}</strong>` +
    ' · ' + t('题材：', 'Genre: ') + `<strong>${genre ? t(genre[1], genre[2]) : t('未选', 'None')}</strong>` +
    ' · ' + t('市场：', 'Market: ') + `<strong>${market ? t(market[1], market[2]) : t('不限', 'Any')}</strong>` +
    ' · ' + t('诉求：', 'Goal: ') + `<strong>${intent ? t(intent[1], intent[2]) : t('未选', 'None')}</strong>`;
}

const MARKET_ID = { any: 'any', en: 'en-US', sea: 'any', latam: 'any', jpkr: 'any', mena: 'any' };
let assetsPromise = null;

function guideInput() {
  const genre = state.genre || 'any';
  const market = MARKET_ID[state.market] || 'any';
  if (state.role === 'author') return { role: 'author', genre, format: 'undecided', stage: 'finished', intent: 'private' };
  if (state.role === 'learner') return { role: 'learner', topic: 'trial', source: 'any' };
  return { role: 'buyer', genre, market, format: 'live-short', limit: 'open' };
}

function itemTitle(item) {
  return Array.isArray(item.title) ? t(...item.title) : item.title;
}

async function renderMatch() {
  const node = overlay?.querySelector('#entry-match');
  if (!node) return;
  node.hidden = false;
  node.textContent = t('正在按你的选择匹配对标…', 'Matching comparables…');
  assetsPromise ??= import('./guide-assets.js').then(({ loadGuideAssets }) => loadGuideAssets()).catch(() => ({}));
  let result = { count: 0, items: [] };
  try {
    const assets = await assetsPromise;
    const { matchGuide } = await import('./guide-matcher.mjs');
    const out = matchGuide(guideInput(), assets);
    const items = (out.groups || []).flatMap(group => group.items || [])
      .sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 3);
    result = { count: out.count || items.length, items };
  } catch { result = { count: 0, items: [] }; }
  if (!overlay || !node.isConnected) return;
  if (!result.items.length) {
    node.textContent = t('本机暂无与你选择完全对标的样本，进入后可浏览全部作品。', 'No local sample matches your selection exactly; browse everything after entering.');
    return;
  }
  const titles = result.items.map(item => `<strong>${itemTitle(item)}</strong>`).join(t('、', ', '));
  node.innerHTML = t('为你匹配到 ', 'Matched ') + `<strong>${result.count}</strong>` + t(' 条对标，例如：', ' comparable items, e.g. ') + titles;
}

function build(focusLanguage = false) {
  overlay = document.createElement('div');
  overlay.className = 'entry-gate';
  overlay.id = 'entry-gate';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', t('进入平台前导览', 'Pre-entry walkthrough'));
  overlay.innerHTML = `
    <div class="entry-gate-card">
      <div class="entry-gate-top">
        <div class="entry-gate-brand">${t('盐选改编工作台', 'Yanxuan Studio')}</div>
        <div class="entry-gate-meta">
          <div class="entry-gate-pips" id="entry-pips"></div>
          <span class="entry-gate-step" id="entry-step">1 / 4</span>
          <button type="button" class="language-toggle" data-entry-language lang="${t('en', 'zh-CN')}" aria-label="${t('切换到英文', 'Switch to Chinese')}">${t('EN', '中文')}</button>
        </div>
      </div>
      <div class="entry-gate-body">
        <section class="entry-gate-step-panel" data-step="1">
          <p class="entry-gate-eyebrow">${t('知乎黑客松 S3 · AI × 出海', 'Hackathon S3 · AI × Global')}</p>
          <h1>${t('把一篇小说，<br>变成能开拍的选片材料。', 'Turn a novel into<br>a shoot-ready selection.')}</h1>
          <p class="entry-gate-lead">${t('导入授权稿，按章定位原文，选一场值得试改的戏，输出采购初评、作者函与出海本地化任务。先花一分钟告诉我们你是谁、想做什么，进入后直接落到你要的地方。', 'Import a cleared manuscript, locate evidence by chapter, pick a scene worth piloting, and export an acquisition brief, an author note and an overseas localization task. Tell us who you are and what you want to do; we will drop you in the right place.')}</p>
          <p class="entry-gate-note"><span class="entry-gate-stamp">${t('可以使用知乎账号登录，也可以游客体验。', 'Sign in with Zhihu or continue as a guest.')}</span></p>
          <div class="entry-gate-actions">
            <div data-zhihu-login="entry"></div>
            <button type="button" data-go="2" data-entry-focus>${t('开始导览 →', 'Start the walkthrough →')}</button>
            <button type="button" class="ghost" data-skip>${t('直接进入工作台', 'Go to the studio')}</button>
          </div>
        </section>
        <section class="entry-gate-step-panel hide" data-step="2">
          <p class="entry-gate-eyebrow">${t('第 1 步 · 你是谁', 'Step 1 · Who you are')}</p>
          <h2>${t('先选一个身份，我们给你对的路。', 'Pick a role and we route you right.')}</h2>
          <p class="entry-gate-lead">${t('不同身份进入后看到的入口不同，不用登录也能用。', 'Each role lands on a different entry. No login needed.')}</p>
          <div class="entry-gate-roles" id="entry-roles"></div>
          <div class="entry-gate-actions">
            <button type="button" data-go="1">${t('← 上一步', '← Back')}</button>
            <span class="grow"></span>
            <button type="button" class="ghost" data-skip>${t('跳过', 'Skip')}</button>
            <button type="button" class="primary" data-go="3">${t('下一步 →', 'Next →')}</button>
          </div>
        </section>
        <section class="entry-gate-step-panel hide" data-step="3">
          <p class="entry-gate-eyebrow">${t('第 2 步 · 你想做什么', 'Step 2 · What you want')}</p>
          <h2>${t('选一下题材和目标市场。', 'Pick a genre and target market.')}</h2>
          <div id="entry-fields"></div>
          <div class="entry-gate-actions">
            <button type="button" data-go="2">${t('← 上一步', '← Back')}</button>
            <span class="grow"></span>
            <button type="button" class="ghost" data-skip>${t('跳过', 'Skip')}</button>
            <button type="button" class="primary" data-go="4">${t('确认 →', 'Confirm →')}</button>
          </div>
        </section>
        <section class="entry-gate-step-panel hide" data-step="4">
          <p class="entry-gate-eyebrow">${t('准备好了', 'Ready')}</p>
          <h2>${t('直接进工作台。', 'Head into the studio.')}</h2>
          <div class="entry-gate-summary" id="entry-summary"></div>
          <div class="entry-gate-match" id="entry-match" hidden></div>
          <p class="entry-gate-lead">${t('进入后按你的身份落到对应入口，题材与市场会记在本机。', 'You will land on the entry for your role; genre and market are remembered on this device.')}</p>
          <div class="entry-gate-actions">
            <button type="button" class="primary" data-enter>${t('进入平台 →', 'Enter the platform →')}</button>
            <button type="button" data-go="3">${t('← 返回修改', '← Edit')}</button>
          </div>
        </section>
      </div>
    </div>`;

  overlay.querySelector('#entry-roles').innerHTML = roleCards();
  overlay.querySelector('#entry-fields').innerHTML =
    chips({ id: 'genre', zh: '题材', en: 'Genre' }, genres, state.genre) +
    chips({ id: 'market', zh: '目标市场', en: 'Target market' }, markets, state.market) +
    chips({ id: 'intent', zh: '当前诉求', en: 'Goal' }, intents, state.intent);

  overlay.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey, true);
  document.body.append(overlay);
  mountZhihuLogin(overlay.querySelector('[data-zhihu-login]'));
  document.documentElement.classList.add('entry-gate-open');
  show(state.step);
  if (focusLanguage) overlay.querySelector('[data-entry-language]').focus({ preventScroll: true });
}

function onClick(event) {
  if (event.target.closest('[data-entry-language]')) { toggleLanguage(); return; }
  const roleBtn = event.target.closest('[data-role]');
  if (roleBtn) {
    state.role = roleBtn.dataset.role;
    overlay.querySelectorAll('.entry-gate-role').forEach(node => node.classList.toggle('is-on', node === roleBtn));
    return;
  }
  const chip = event.target.closest('.entry-gate-chip');
  if (chip) {
    const group = chip.closest('[data-group]').dataset.group;
    overlay.querySelectorAll(`[data-group="${group}"] .entry-gate-chip`).forEach(node => node.classList.toggle('is-on', node === chip));
    state[group] = chip.dataset.value;
    return;
  }
  if (event.target.closest('[data-enter]')) { enter(); return; }
  if (event.target.closest('[data-skip]')) { enter(true); return; }
  const go = event.target.closest('[data-go]');
  if (go) show(Number(go.dataset.go));
}

function onKey(event) {
  if (!overlay) return;
  if (event.key === 'Escape') {
    const account = document.activeElement?.closest('.zhihu-login-account[open]');
    event.preventDefault();
    if (account) {
      account.open = false;
      account.querySelector('summary').focus();
    } else {
      enter(true);
    }
  }
  if (event.key === 'Tab') {
    const controls = [...overlay.querySelectorAll('button:not([disabled]), summary')].filter(control => control.getClientRects().length);
    const edge = event.shiftKey ? controls[0] : controls.at(-1);
    if (document.activeElement !== edge && overlay.contains(document.activeElement)) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
  }
}

function show(step) {
  state.step = Math.max(1, Math.min(4, step));
  overlay.querySelectorAll('.entry-gate-step-panel').forEach(panel => panel.classList.toggle('hide', Number(panel.dataset.step) !== state.step));
  overlay.querySelector('#entry-pips').innerHTML = pips();
  overlay.querySelector('#entry-step').textContent = `${state.step} / 4`;
  if (state.step === 4) { overlay.querySelector('#entry-summary').innerHTML = summary(); void renderMatch(); }
  const card = overlay.querySelector('.entry-gate-card');
  card.scrollTop = 0;
  const primary = overlay.querySelector('.entry-gate-step-panel:not(.hide) :is(button.primary, [data-entry-focus])');
  primary?.focus({ preventScroll: true });
}

function enter(skipped) {
  try {
    localStorage.setItem(DONE_KEY, '1');
    if (!skipped) sessionStorage.setItem(STORE_KEY, JSON.stringify({ role: state.role, genre: state.genre || selected('genre'), market: state.market || selected('market'), intent: state.intent || selected('intent') }));
  } catch { /* storage blocked */ }
  document.documentElement.classList.add('entry-done');
  close();
  if (new URLSearchParams(location.search).has('forceEntry')) {
    const url = new URL(location.href);
    url.searchParams.delete('forceEntry');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  location.hash = skipped ? '#exchange' : (roles.find(r => r.id === state.role)?.dest || '#exchange');
}

function close() {
  document.documentElement.classList.remove('entry-gate-open');
  document.removeEventListener('keydown', onKey, true);
  if (overlay) { overlay.remove(); overlay = null; }
}

function start() {
  const reason = skipReason();
  if (reason === 'done') { document.documentElement.classList.add('entry-done'); return; }
  if (reason) return;
  build();
}

start();
document.addEventListener('desk:language', () => {
  if (!overlay) return;
  const focusLanguage = document.activeElement?.matches('[data-entry-language]');
  close();
  build(focusLanguage);
});
