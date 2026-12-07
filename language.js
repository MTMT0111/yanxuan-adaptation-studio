import { interfaceCopy } from './interface-copy.js';

const key = 'story-diagnosis.language';
const attributes = ['aria-label', 'title', 'placeholder', 'alt'];
const dictionaries = new Map(Object.entries(interfaceCopy));
const sourceText = new WeakMap();
const sourceAttributes = new WeakMap();
function localeFromUrl() {
  const code = new URLSearchParams(location.search).get('lang');
  if (code === 'en') return 'en';
  if (code === 'zh' || code === 'zh-CN') return 'zh-CN';
}

function preferredLocale() {
  try { if (localStorage.getItem(key) === 'en') return 'en'; } catch {}
  return 'zh-CN';
}

let locale = localeFromUrl() || preferredLocale();

export function t(zh, en) {
  return locale === 'en' ? en : zh;
}

export function englishText(text) {
  return dictionaries.get(text) || text;
}

function translated(node, value, store, field = '') {
  let entries = store.get(node);
  if (!entries) { entries = new Map(); store.set(node, entries); }
  const previous = entries.get(field);
  const original = previous?.rendered === value ? previous.original : value;
  const match = dictionaries.get(original.trim());
  if (!match) {
    entries.delete(field);
    return value;
  }
  const rendered = locale === 'en' ? original.replace(original.trim(), () => match) : original;
  entries.set(field, {original, rendered});
  return rendered;
}

function translateText(node) {
  const parent = node.parentElement;
  if (!parent || parent.closest('[translate="no"], textarea, script, style, svg')) return;
  const value = translated(node, node.data, sourceText);
  if (value === node.data) return;
  if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.value = parent.textContent;
  node.data = value;
}

function translateAttributes(node) {
  if (node.closest('[translate="no"]')) return;
  for (const attr of attributes) {
    const current = node.getAttribute(attr);
    if (current === null) continue;
    const next = translated(node, current, sourceAttributes, attr);
    if (next !== current) node.setAttribute(attr, next);
  }
}

function scan(root) {
  if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest('[translate="no"]')) return;
  translateAttributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node => node.nodeType === Node.ELEMENT_NODE && node.matches('[translate="no"],textarea,script,style,svg')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  // Textarea attributes belong to the interface; its editable value never does.
  for (const field of root.querySelectorAll('textarea')) translateAttributes(field);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) translateText(node);
    else translateAttributes(node);
  }
}

let queued = false;
export function registerCopy(copy) {
  for (const [zh,en] of Object.entries(copy)) dictionaries.set(zh,en);
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; scan(document.documentElement); });
}

function applyLanguage() {
  document.documentElement.lang = locale;
  const toggle = document.getElementById('language');
  if (toggle) {
    toggle.textContent = t('EN', '中文');
    toggle.lang = t('en', 'zh-CN');
    toggle.setAttribute('aria-label', t('切换到英文', 'Switch to Chinese'));
  }
  for (const link of document.querySelectorAll('a[data-language-link]')) {
    const url = new URL(link.href);
    url.searchParams.set('lang', t('zh', 'en'));
    link.href = url.href;
  }
  applyScan();
  document.dispatchEvent(new Event('desk:language'));
}

const observer = new MutationObserver(records => {
  for (const record of records) {
    if (record.type === 'attributes') translateAttributes(record.target);
    else if (record.type === 'characterData') translateText(record.target);
    else for (const node of record.addedNodes) scan(node);
  }
});
function applyScan() {
  scan(document.documentElement);
  observer.observe(document.documentElement, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
}
const languageToggle = document.getElementById('language');
export function toggleLanguage() {
  locale = t('en', 'zh-CN');
  try { localStorage.setItem(key, locale); } catch {}
  const url = new URL(location.href);
  url.searchParams.set('lang', t('zh', 'en'));
  history.replaceState(history.state, '', url);
  applyLanguage();
}
if (languageToggle) languageToggle.onclick = toggleLanguage;
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  if (localeFromUrl()) return;
  locale = event.newValue === 'en' ? 'en' : 'zh-CN';
  applyLanguage();
});
window.addEventListener('popstate', () => {
  const next = localeFromUrl() || preferredLocale();
  if (next === locale) return;
  locale = next;
  applyLanguage();
});
applyLanguage();
