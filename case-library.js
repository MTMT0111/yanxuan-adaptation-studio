const library = document.querySelector('#case-library');

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function renderCase(item) {
  const entry = element('details', '', 'study');
  entry.id = 'case-' + item.title;
  const overview = element('summary');
  overview.append(element('span', item.title, 'study-title'), element('span', item.platform, 'study-platform'));
  entry.append(overview);
  const body = element('div', '', 'study-body');
  for (const [label, value] of [
    [item.kind === '盐选改编' ? '原著' : '对照范围', item.original],
    ['核实依据', item.evidence],
    ['叙事观察', item.observation],
    ['读稿时看什么', item.application],
  ]) {
    if (!value) continue;
    const line = element('div', '', 'study-field');
    line.append(element('strong', label), element('p', value));
    body.append(line);
  }
  const refs = element('div', '', 'study-sources');
  for (const source of item.sources) {
    const url = new URL(source.url);
    if (url.protocol !== 'https:') continue;
    const link = element('a', source.label);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    refs.append(link);
  }
  body.append(refs);
  entry.append(body);
  return entry;
}

async function loadLibrary() {
  const response = await fetch('/cases.json');
  if (!response.ok) throw new Error('cases');
  const cases = await response.json();
  const controls = element('div', '', 'study-controls');
  const search = element('input');
  search.type = 'search';
  search.placeholder = '按剧名、原著或平台查找';
  search.setAttribute('aria-label', '按剧名、原著或平台查找案例');
  const category = element('select');
  category.setAttribute('aria-label', '案例来源');
  for (const name of ['全部来源', ...new Set(cases.map(item => item.kind))]) {
    const option = element('option', name);
    category.append(option);
  }
  const counter = element('span', '', 'study-counter');
  counter.setAttribute('role', 'status');
  controls.append(search, category, counter);
  const group = element('div', '', 'studies');
  const rows = [];
  for (const [index, item] of cases.entries()) {
    const row = renderCase(item);
    rows.push({ item, row });
    row.open = index === 0;
    group.append(row);
  }
  function filter() {
    let count = 0;
    for (const { item, row } of rows) {
      const matches = [item.title, item.original, item.platform].join(' ').toLowerCase().includes(search.value.trim().toLowerCase());
      row.hidden = !matches || (category.selectedIndex > 0 && category.value !== item.kind);
      if (!row.hidden) count++;
    }
    counter.textContent = count ? count + ' 部' : '没有匹配案例';
  }
  function revealLinkedCase() {
    let fragment;
    try { fragment = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const row = rows.find(entry => entry.row.id === fragment)?.row;
    if (!row) return;
    if (row.hidden) {
      search.value = '';
      category.selectedIndex = 0;
      filter();
    }
    row.open = true;
    row.scrollIntoView({ block: 'start' });
  }
  search.addEventListener('input', filter);
  category.addEventListener('change', filter);
  window.addEventListener('hashchange', revealLinkedCase);
  const indexHeading = element('h3', '作品索引', 'study-index-heading');
  indexHeading.id = 'works-index';
  library.append(indexHeading, controls, group);
  if (location.hash === '#works-index') indexHeading.scrollIntoView();
  library.dispatchEvent(new Event('case-index-ready'));
  filter();
  revealLinkedCase();
}

if (library) loadLibrary().catch(() => library.append(element('p', '案例资料暂时无法读取，请刷新后再试。')));
