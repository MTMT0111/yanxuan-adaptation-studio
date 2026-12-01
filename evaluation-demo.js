import { mountEvaluationPanel } from './evaluation-panel.js';

const root = document.querySelector('#evaluation-root');
const status = document.querySelector('#evaluation-status');
const params = new URLSearchParams(location.search);
const languageButton = document.querySelector('#demo-language');
const themeButton = document.querySelector('#demo-theme');
let lang = params.get('lang') === 'en' ? 'en' : 'zh';
let theme = params.get('theme') === 'dark' ? 'dark' : 'light';
let panel;

function applyDisplay() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  languageButton.textContent = lang === 'zh' ? 'EN' : '中文';
  languageButton.setAttribute('aria-label', lang === 'zh' ? '切换到英文' : 'Switch to Chinese');
  themeButton.textContent = lang === 'zh' ? (theme === 'dark' ? '日间' : '夜间') : (theme === 'dark' ? 'Light' : 'Dark');
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  panel?.update(undefined, { lang });
}

languageButton.addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; applyDisplay(); });
themeButton.addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; applyDisplay(); });

async function boot() {
  try {
    const response = await fetch('./docs/demo/evaluation-v02-fixture.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    panel = mountEvaluationPanel(root, await response.json(), {
      audience: ['buyer', 'author'].includes(params.get('audience')) ? params.get('audience') : 'buyer',
      lang,
      evidenceOpen: params.get('evidence') !== 'closed',
    });
    status.textContent = '';
    applyDisplay();
  } catch (error) {
    status.textContent = `fixture 加载失败：${error.message}。请通过本机服务或 Pages 打开本页。`;
  }
}

applyDisplay();
boot();
