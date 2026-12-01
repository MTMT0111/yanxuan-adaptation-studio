import { mountEvaluationPanel } from './evaluation-panel.js';

const root = document.querySelector('#evaluation-root');
const status = document.querySelector('#evaluation-status');
const params = new URLSearchParams(location.search);

async function boot() {
  try {
    const response = await fetch('./docs/demo/evaluation-v02-fixture.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    mountEvaluationPanel(root, await response.json(), {
      audience: ['buyer', 'author'].includes(params.get('audience')) ? params.get('audience') : 'buyer',
      lang: params.get('lang') === 'en' ? 'en' : 'zh',
      evidenceOpen: params.get('evidence') !== 'closed',
    });
    status.textContent = '';
  } catch (error) {
    status.textContent = `fixture 加载失败：${error.message}。请通过本机服务或 Pages 打开本页。`;
  }
}

boot();
