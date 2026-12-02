import { registerCopy, t } from './language.js';

registerCopy({
  '显示设置':'Display settings',
  '素材库':'Material library',
  '出海案例与交付参考':'International adaptations and delivery',
  '中英发行对照、译配与采购规范':'Bilingual releases, localization and buyer guidance',
  '查看英文采购简报实例':'See an international acquisition brief',
  '素材分类':'Material categories',
  '红果热门短剧':'Hongguo chart titles',
  '平台榜单与正片入口':'Official charts and series links',
  '盐言改编案例':'Yanxuan adaptations',
  '原著、播出与改编证据':'Source, broadcast and adaptation evidence',
  '盐言原创试读':'Yanxuan originals',
  '获奖作品与原站试读':'Awarded works and official previews',
  '按作品、作者或题材查找':'Find a title, author or genre',
  '素材加载中…':'Loading materials…',
  '暂时无法读取素材库。':'Material library unavailable.',
  '没有找到匹配的素材。':'No matching material.',
  '查看出处':'Open source',
  '重新加载素材':'Reload materials',
});

const root = document.getElementById('materials');
const groupsNode = document.getElementById('materials-groups');
const list = document.getElementById('materials-list');
const status = document.getElementById('materials-status');
const search = document.getElementById('materials-search');
const more = document.getElementById('materials-more');
const mediaDirectory = new URL('./study-media/', import.meta.url);
const pageSize = 12;
let groups, pending, groupId, count = pageSize;

function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}
function external(label, target) {
  try {
    const url = new URL(target);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const a = node('a', label);
    a.href = url.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  } catch { return null; }
}
function card(item) {
  const li = node('li');
  li.className = 'material-entry';
  const image = new URL(item.image || '.', mediaDirectory);
  if (image.origin === mediaDirectory.origin && image.pathname.startsWith(mediaDirectory.pathname)
    && /^[a-z0-9-]+\.webp$/u.test(image.pathname.slice(mediaDirectory.pathname.length))) {
    const picture = node('img');
    picture.src = image.href; picture.alt = ''; picture.loading = 'lazy'; picture.decoding = 'async';
    li.append(picture);
  }
  const text = node('div');
  const metadata = [item.original, item.author, item.platform].filter(Boolean).join(' · ');
  const title = node('h2',t(item.title,item.titleEn || item.title)); title.translate = false;
  text.append(title);
  if (metadata) { const p = node('p',metadata); p.className = 'field-status'; p.translate = false; text.append(p); }
  const basis = node('p',t(item.basis,item.basisEn || item.basis)); basis.className = 'material-basis'; basis.translate = false;
  text.append(basis);
  const sources = node('div'); sources.className = 'material-sources';
  const primary = external('查看出处',item.link);
  if (primary) sources.append(primary);
  for (const source of item.sources || []) {
    if (source.url === item.link) continue;
    const link = external(t(source.label,source.labelEn || source.label),source.url);
    if (link) sources.append(link);
  }
  text.append(sources); li.append(text);
  return li;
}
function render() {
  if (!groups || root.hidden) return;
  const group = groups.find(candidate => candidate.id === groupId) || groups[0];
  if (!group) return;
  groupsNode.replaceChildren(...groups.map(candidate => {
    const a = node('a', t(candidate.title,candidate.en || candidate.title));
    a.href = '#materials-' + candidate.id;
    if (candidate === group) a.setAttribute('aria-current','page');
    return a;
  }));
  const query = search.value.trim().toLowerCase();
  const items = group.items.filter(item => [item.title,item.titleEn,item.author,item.original,item.platform,item.basis,item.basisEn,...(item.tags || [])]
    .filter(Boolean).join(' ').toLowerCase().includes(query));
  status.textContent = items.length ? t(items.length + ' 条素材', items.length + ' entries') : '没有找到匹配的素材。';
  list.replaceChildren(...items.slice(0,count).map(card));
  more.hidden = items.length <= count;
}
async function load() {
  if (pending) return;
  pending = true;
  status.textContent = '素材加载中…';
  try {
    const response = await fetch('/material-library.json');
    if (!response.ok) throw new Error('unavailable');
    const body = await response.json();
    if (!Array.isArray(body.groups) || !body.groups.length) throw new Error('empty');
    groups = body.groups;
    render();
  } catch {
    status.textContent = '暂时无法读取素材库。';
    const retry = node('button','重新加载素材'); retry.type = 'button'; retry.className = 'import-action';
    retry.onclick = () => { list.replaceChildren(); load(); };
    const row = node('li'); row.append(retry); list.replaceChildren(row);
  } finally { pending = false; }
}
function open() {
  if (root.hidden) return;
  const selected = location.hash.slice('#materials-'.length);
  if (selected !== groupId) { groupId = selected; count = pageSize; }
  if (groups) render(); else load();
}
search.oninput = () => { count = pageSize; render(); };
more.onclick = () => { count += pageSize; render(); };
document.addEventListener('desk:view',open);
document.addEventListener('desk:language',render);
open();
