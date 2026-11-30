import { registerCopy, t } from './language.js';

registerCopy({
  '观众反馈': 'Audience feedback',
  '改编与制作': 'Adaptation and production',
  '试拍与提示词': 'Test shoot and prompts',
  '取样说明': 'Sampling notes',
  '观众与制作档案': 'Audience and production archive',
  '切换研究作品': 'Select a title',
  '档案维度': 'Archive sections',
  '改编依据': 'Adaptation basis',
  '呈现效果': 'On-screen result',
  '模型披露': 'Model disclosure',
  '传播与评分': 'Reach and ratings',
  '样片验证 · 项目建议': 'Suggested test footage review',
  '提示词修订 · 项目建议': 'Suggested prompt revision',
  '制作方的原始提示词与逐轮输出尚未取得，原作提示词质量待核。': 'The original production prompts and intermediate outputs are unavailable for review.',
  '看原著与镜头对照 →': 'Compare the source and the scene →',
  '公开讨论抽样 · 虎扑观剧帖': 'Public discussion sample · Hupu viewer thread',
  '原讨论帖 ↗': 'Original discussion ↗',
  '公开讨论样本暂未载入。可重新展开。': 'The discussion sample could not be loaded. Reopen this section to retry.',
  '观众与制作资料暂未载入。': 'Audience and production references could not be loaded.',
  '重新载入档案': 'Reload archive',
});

const mount = document.getElementById('audience-library');
const tabs = ['观众反馈', '改编与制作', '试拍与提示词'];

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function source(label, href) {
  const a = el('a', label);
  a.href = href;
  if (!href.startsWith('#')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

function button(label, action) {
  const b = el('button', label);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}

function paragraph(title, value) {
  const section = el('section', '', 'aud-note');
  const text = el('p', value);
  text.translate = false;
  section.append(el('h5', title), text);
  return section;
}

function display(data) {
  const heading = el('header', '', 'aud-header');
  const method = el('details', '', 'aud-method');
  const methodology = el('p');
  function updateMethod() {
    methodology.textContent = t(data.checked + ' 核查。', 'Checked ' + data.checked + '. ') + data.method;
  }
  updateMethod();
  method.append(el('summary', '取样说明'), methodology);
  heading.append(el('h3', '观众与制作档案'), method);
  const nav = el('div', '', 'aud-films');
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '切换研究作品');
  const article = el('article', '', 'aud-article');
  const brief = el('div', '', 'aud-brief');
  const path = el('div', '', 'aud-tabs');
  path.setAttribute('role', 'group');
  path.setAttribute('aria-label', '档案维度');
  const content = el('div', '', 'aud-content');
  const report = el('div', '', 'aud-report');
  report.append(path, content);
  article.append(brief, report);
  mount.replaceChildren(heading, nav, article);

  let selected = data.cases[0];
  let section = 0;
  function showSection() {
    Array.from(path.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === section)));
    content.replaceChildren();
    if (section === 0) {
      const list = el('ul', '', 'aud-voices');
      for (const voice of selected.voices) {
        const item = el('li');
        const line = el('div', '', 'aud-byline');
        line.append(el('strong', voice.tone), source(voice.platform + ' ↗', voice.link), el('small', voice.date));
        item.append(line, el('p', voice.reading));
        list.append(item);
      }
      const count = selected.voices.length;
      content.append(el('p', t(count + ' 条反馈', count + (count === 1 ? ' response' : ' responses')) + ' · ' + selected.sample, 'aud-sample'), list);
    } else if (section === 1) {
      content.append(paragraph('改编依据', selected.context), paragraph('呈现效果', selected.observed),
        paragraph('模型披露', selected.model), paragraph('传播与评分', selected.signal));
      const refs = el('div', '', 'aud-refs');
      refs.append(...selected.sources.map(s => source(s.label + ' ↗', s.url)));
      content.append(refs);
    } else {
      content.append(paragraph('样片验证 · 项目建议', selected.test),
        paragraph('提示词修订 · 项目建议', selected.prompt),
        el('p', '制作方的原始提示词与逐轮输出尚未取得，原作提示词质量待核。', 'aud-sample'));
    }
  }
  function showCase() {
    for (const item of nav.children) item.setAttribute('aria-pressed', String(item.dataset.id === selected.id));
    brief.replaceChildren(el('p', selected.format + ' · ' + selected.platform, 'aud-meta'),
      el('h4', selected.title), el('p', selected.lead, 'aud-lead'));
    if (selected.image) {
      const fig = el('figure');
      const img = el('img');
      img.src = selected.image;
      img.alt = selected.imageCaption;
      img.loading = 'lazy';
      const caption = el('figcaption');
      caption.append(source(selected.imageCaption + ' ↗', selected.imageUrl || selected.sources[0].url));
      fig.append(img, caption);
      brief.append(fig);
    }
    if (selected.related) brief.append(source('看原著与镜头对照 →', selected.related));
    else brief.append(source(selected.sources[0].label + ' ↗', selected.sources[0].url));
    showSection();
  }
  for (const [index, tab] of tabs.entries()) {
    path.append(button(tab, () => { section = index; showSection(); }));
  }
  for (const item of data.cases) {
    const b = button(item.title, () => { selected = item; showCase(); });
    b.dataset.id = item.id;
    nav.append(b);
  }
  showCase();
  document.addEventListener('desk:language', () => {
    updateMethod();
    const sample = content.querySelector('.aud-sample');
    if (section === 0 && sample) {
      const count = selected.voices.length;
      sample.textContent = t(count + ' 条反馈', count + (count === 1 ? ' response' : ' responses')) + ' · ' + selected.sample;
    }
  });
}

async function load() {
  try {
    const response = await fetch('/audience-library.json');
    if (!response.ok) throw new Error('档案载入失败');
    display(await response.json());
    const sample = el('details', '', 'aud-thread');
    sample.append(el('summary', '公开讨论抽样 · 虎扑观剧帖'));
    const status = el('div', '', 'aud-thread-body');
    sample.append(status);
    sample.addEventListener('toggle', async () => {
      if (!sample.open || sample.dataset.ready) return;
      sample.dataset.ready = 'loading';
      try {
        const response = await fetch('/research/review-sample.json');
        if (!response.ok) throw new Error('sample');
        const data = await response.json();
        const summary = el('p');
        function updateSummary() {
          summary.textContent = t(
            data.checked + ' 核对 · ' + data.pages.length + ' 页，' + data.totalFetched + ' 条回帖。去重并去掉空帖后有 ' + data.uniquePosts + ' 条，涉及 ' + data.uniqueAuthors + ' 位作者，楼主占 ' + data.byStarter + ' 条。',
            'Checked ' + data.checked + ' · ' + data.totalFetched + ' replies across ' + data.pages.length + ' pages. After removing duplicates and empty replies: ' + data.uniquePosts + ' replies by ' + data.uniqueAuthors + ' authors, including ' + data.byStarter + ' from the original poster.',
          );
        }
        updateSummary();
        document.addEventListener('desk:language', updateSummary);
        status.replaceChildren(summary, source('原讨论帖 ↗', data.url));
        const list = el('ol', '', 'aud-thread-readings');
        for (const reading of data.readings) {
          const item = el('li');
          const question = el('p');
          const attribution = source('', reading.url);
          function updateReading() {
            question.textContent = t('项目试拍问题', 'Test shoot question') + ' · ' + reading.try;
            attribution.textContent = (reading.byStarter ? t('楼主', 'Original poster') : t('回帖者', 'Reply')) + ' · ' + reading.date + ' ↗';
          }
          updateReading();
          document.addEventListener('desk:language', updateReading);
          item.append(el('strong', reading.work + ' · ' + reading.theme), el('p', reading.reading), question, attribution);
          list.append(item);
        }
        status.append(list);
        sample.dataset.ready = 'yes';
      } catch {
        delete sample.dataset.ready;
        status.textContent = '公开讨论样本暂未载入。可重新展开。';
      }
    });
    mount.append(sample);
  } catch {
    mount.replaceChildren(el('p', '观众与制作资料暂未载入。'), button('重新载入档案', load));
  }
}

if (mount) load();
