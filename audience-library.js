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
  section.append(el('h5', title), el('p', value));
  return section;
}

function display(data) {
  const heading = el('header', '', 'aud-header');
  const method = el('details', '', 'aud-method');
  method.append(el('summary', '取样说明'), el('p', data.checked + ' 核查。' + data.method));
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
      content.append(el('p', selected.voices.length + ' 条反馈 · ' + selected.sample, 'aud-sample'), list);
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
        status.replaceChildren(el('p', data.checked + ' 核对 · ' + data.pages.length + ' 页，' + data.totalFetched + ' 条回帖。去重并去掉空帖后有 ' + data.uniquePosts + ' 条，涉及 ' + data.uniqueAuthors + ' 位作者，楼主占 ' + data.byStarter + ' 条。'), source('原讨论帖 ↗', data.url));
        const list = el('ol', '', 'aud-thread-readings');
        for (const reading of data.readings) {
          const item = el('li');
          item.append(el('strong', reading.work + ' · ' + reading.theme), el('p', reading.reading), el('p', '项目试拍问题 · ' + reading.try), source((reading.byStarter ? '楼主' : '回帖者') + ' · ' + reading.date + ' ↗', reading.url));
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
