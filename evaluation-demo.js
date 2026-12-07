import { mountEvaluationPanel } from './evaluation-panel.js';
import { registerCopy, t } from './language.js';

registerCopy({
  '研究版 v0.2 · 评分结果展示（演示）': 'Research v0.2 · Evaluation demo',
  '演示显示设置': 'Demo display settings',
  '正在加载演示数据…': 'Loading demo data…',
});

const root = document.querySelector('#evaluation-root');
const status = document.querySelector('#evaluation-status');
const params = new URLSearchParams(location.search);
const themeButton = document.querySelector('#demo-theme');
let theme = params.get('theme') === 'dark' ? 'dark' : 'light';
let panel;
let loadError;

function applyDisplay() {
  const lang = t('zh', 'en');
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === 'dark' ? t('日间', 'Light') : t('夜间', 'Dark');
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  panel?.update(undefined, { lang });
  if (loadError) status.textContent = t(
    `演示数据加载失败（${loadError}）。请通过本机服务或 GitHub Pages 打开本页。`,
    `The demo data could not load (${loadError}). Open this page on a local server or GitHub Pages.`,
  );
}

document.addEventListener('desk:language', applyDisplay);
themeButton.addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; applyDisplay(); });

async function boot() {
  try {
    const response = await fetch('./docs/demo/evaluation-v02-fixture.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    panel = mountEvaluationPanel(root, await response.json(), {
      audience: ['buyer', 'author'].includes(params.get('audience')) ? params.get('audience') : 'buyer',
      lang: t('zh', 'en'),
      evidenceOpen: params.get('evidence') !== 'closed',
    });
    status.textContent = '';
    applyDisplay();
  } catch (error) {
    loadError = error.message;
    applyDisplay();
  }
}

applyDisplay();
boot();
