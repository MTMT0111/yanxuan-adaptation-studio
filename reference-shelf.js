import { registerCopy, t } from './language.js';
import { registerBookshelfCopy } from './research-copy.js';

registerCopy({
  '用此稿审阅': 'Review this manuscript',
  '正文暂时无法打开，请重试。': 'The manuscript could not be opened. Try again.',
  '下载 TXT': 'Download TXT',
  '正在加载书架…': 'Loading the bookshelf…',
  '原著书架': 'Source bookshelf',
  '按资料类型筛选': 'Filter by source type',
  '重新加载书架': 'Reload bookshelf',
  '书架暂时无法加载。': 'The bookshelf could not be loaded.',
  '盐言公开片段': 'Public Yanyan excerpt',
  '红果改编署名': 'Hongguo adaptation credits',
  '实体书首章试读': 'Read chapter one',
  '维基文库底本与署名': 'Wikisource text and attribution',
});

const shelf = document.getElementById('reference-shelf');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'tool-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '/vendor/review-tools.svg#' + name);
  svg.append(use);
  return svg;
}

function resourceRow(book) {
  const row = element('details');
  row.name = 'reference-book';
  const title = element('summary');
  const identity = element('span', '', 'shelf-identity');
  const attribution = element('span');
  attribution.append(document.createTextNode(book.author + ' · '), element('span', book.edition));
  identity.append(element('strong', book.title), attribution);
  title.append(identity, icon('ChevronRight'));
  const actions = element('div', '', 'shelf-actions');
  const status = element('span', '', 'shelf-status');
  status.setAttribute('role', 'status');
  if (book.file) {
    const open = element('button', '用此稿审阅');
    open.type = 'button';
    open.prepend(icon('FileUp'));
    open.onclick = async () => {
      open.disabled = true;
      status.textContent = '';
      try {
        const response = await fetch(book.file);
        if (!response.ok) throw new Error();
        const full = await response.text();
        const end = full.indexOf('\n——版本说明——');
        if (end < 100) throw new Error();
        if (!shelf.hidden && row.open && row.isConnected) {
          document.dispatchEvent(new CustomEvent('reference:open', {detail: {title: book.title, text: full.slice(0, end).trimEnd()}}));
        }
      } catch {
        status.textContent = '正文暂时无法打开，请重试。';
      } finally { open.disabled = false; }
    };
    const download = element('a', '下载 TXT');
    download.prepend(icon('FileDown'));
    download.href = book.file;
    download.download = book.title + '.txt';
    actions.append(open, download);
  }
  for (const source of book.sources) {
    const link = element('a', source.label);
    link.append(icon('ArrowUpRight'));
    link.href = source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    actions.append(link);
  }
  const content = element('div', '', 'shelf-content');
  const context = element('p', book.context);
  const question = element('p', book.question, 'shelf-question');
  content.append(context, question, actions, status);
  row.append(title, content);
  return row;
}

async function loadShelf() {
  shelf.textContent = '正在加载书架…';
  try {
    const response = await fetch('/reference-shelf.json');
    if (!response.ok) throw new Error();
    const books = await response.json();
    registerBookshelfCopy(books);
    const heading = element('h2', '原著书架');
    const toolbar = element('div', '', 'shelf-toolbar');
    const select = element('select');
    select.setAttribute('aria-label', '按资料类型筛选');
    const groups = ['', ...new Set(books.map(book => book.group))];
    const groupLabels = {'':'All sources','公开试读':'Public excerpts','创作手记':'Author notes',
      '公版全文':'Public-domain works','开放制作剧本':'Open production scripts','开放影片':'Open films'};
    function updateOptions() {
      const selected = select.value;
      select.replaceChildren(...groups.map(group => {
        const count = group ? books.filter(book => book.group === group).length : books.length;
        return new Option(t((group || '全部资料') + '（' + count + '）', (groupLabels[group] || group) + ' (' + count + ')'), group);
      }));
      select.value = selected;
    }
    updateOptions();
    document.addEventListener('desk:language', updateOptions);
    toolbar.append(heading, select);
    const list = element('div', '', 'shelf-list');
    function filter() {
      list.replaceChildren(...books.filter(book => !select.value || book.group === select.value).map(resourceRow));
    }
    select.onchange = filter;
    filter();
    shelf.replaceChildren(toolbar, list);
  } catch {
    const retry = element('button', '重新加载书架');
    retry.type = 'button';
    retry.onclick = loadShelf;
    shelf.replaceChildren(document.createTextNode('书架暂时无法加载。 '), retry);
  }
}

if (shelf) loadShelf();
