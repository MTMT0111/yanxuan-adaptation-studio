import { splitGuideHash } from './guide-state.mjs';

const destinations = new Set(['editorial-library','prompt-studio', 'craft-skills', 'cooperation', 'decisions', 'daily-research', 'workbench', 'screening', 'scene-review', 'pilot-review', 'pilot-field', 'buyer-desk', 'case-library', 'resources', 'reference-shelf', 'projects', 'materials', 'example-template', 'international-example', 'first-review']);
const craftMethodRoute = /^craft-skills\/([a-z0-9][a-z0-9-]*)$/;
let methodsRequested = false;
let exchangeStarted = false;
let guideMount;
const guide = document.getElementById('onboarding-guide');

function guideHome(anchor) {
  return ['', 'exchange', 'guide'].includes(anchor);
}

function routeGuide(anchor) {
  if (!guide) return;
  const active = guideHome(anchor);
  if (!active) {
    guide.hidden = true;
    return;
  }
  guideMount ??= import('./onboarding-guide.js').then(({ startOnboardingGuide }) => startOnboardingGuide(guide)).catch(error => {
    guideMount = undefined;
    console.error('Role guide could not start.', error);
  });
  void guideMount.then(() => {
    const { route } = splitGuideHash(location.hash);
    guide.hidden = !guideMount || !guideHome(route);
    if (!guide.hidden && route === 'guide' && anchor === 'guide') guide.scrollIntoView({ block: 'start' });
  });
}
async function startExchange() {
  if (exchangeStarted) return;
  exchangeStarted = true;
  try {
    const {setupExchange} = await import('./exchange-desk.js');
    const {mountExchangeEditor} = await import('./exchange-editor.js');
    const {mountOutcomes} = await import('./exchange-outcomes.js');
    mountOutcomes(document.getElementById('exchange-outcomes'));
    mountExchangeEditor(document.getElementById('exchange-editor'));
    setupExchange();
  } catch (error) {
    exchangeStarted = false;
    const retry = document.getElementById('exchange-retry-module');
    if (retry) { retry.hidden = false; retry.onclick = () => window.location.reload(); }
    console.error('Catalogue could not start.',error);
  }
}
function route() {
  let { route: anchor } = splitGuideHash(location.hash);
  routeGuide(anchor);
  if (/^exchange-source-tools\/[a-z0-9-]+$/.test(anchor)) anchor = 'exchange-source-tools';
  const isCase = /^(?:case-|study-|screen-studies$|audience-|works-index$)/u.test(anchor);
  const authorIntake = ['author-intake','exchange-submit'].includes(anchor);
  const publishing = ['publishing-desk','exchange-edit','exchange-editor-tools','exchange-source-tools'].includes(anchor);
  const isExchange = !authorIntake && !publishing && (guideHome(anchor) || anchor.startsWith('exchange-'));
  document.getElementById('exchange').classList.toggle('market-catalogue',anchor==='exchange-catalogue');
  if (isExchange || authorIntake || publishing) void startExchange();
  const globalDesk = anchor === 'global-desk' || anchor.startsWith('global-desk/ref/');
  const craftMethod = craftMethodRoute.exec(anchor)?.[1];
  if (craftMethod) anchor = 'craft-skills';
  if(/^screening\/with\/[a-z0-9-]+$/.test(anchor))anchor='screening';
  if (anchor === 'workbench/sample-review') anchor = 'workbench';
  if(anchor==='prompt-studio/compare')anchor='prompt-studio';
  const name = authorIntake ? 'author-intake' : publishing ? 'publishing-desk' : globalDesk ? 'global-desk' : isExchange ? 'exchange' : isCase ? 'case-library' : anchor.startsWith('editorial-library/') ? 'editorial-library' : anchor.startsWith('materials-') ? 'materials' : destinations.has(anchor) ? anchor : 'workbench';
  for (const pane of document.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== name;
  const primary = isExchange ? 'exchange' : authorIntake ? 'exchange-submit' : ['editorial-library','case-library','resources'].includes(name) ? 'editorial-library' : 'screening';
  const resourceView = ['editorial-library','resources','materials','prompt-studio','craft-skills','case-library','daily-research','reference-shelf','example-template','international-example'].includes(name);
  document.querySelector('#back-resources').hidden = !resourceView || ['resources','example-template'].includes(name);
  document.querySelector('#editor-subnav').hidden = primary !== 'screening';
  document.querySelector('.studio-menu').open = false;
  if (publishing && anchor.startsWith('exchange-')) {
    document.getElementById(anchor==='exchange-source-tools' ? anchor : 'exchange-editor-tools').open=true;
  }
  const secondary = isCase ? 'screen-studies' : name==='scene-review' ? 'screening' : name === 'international-example' ? 'example-template' : name;
  for (const link of document.querySelectorAll('.studio-subnav a')) {
    if (link.hash === '#' + secondary) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  if (name === 'case-library') {
    const area = anchor === 'works-index' || (anchor.startsWith('case-') && anchor !== 'case-library')
      ? 'works-index' : anchor.startsWith('audience-') ? 'audience-library' : 'screen-studies';
    for (const id of ['works-index','audience-library','screen-studies']) document.getElementById(id).hidden = id !== area;
    for (const link of document.querySelectorAll('#case-library .library-nav a')) {
      if (link.hash === '#' + area) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  if (name === 'craft-skills' && !methodsRequested) {
    methodsRequested = true;
    loadMethods();
  }
  for (const link of document.querySelectorAll('.topbar .nav-link')) {
    const current = link.hash === '#' + primary;
    link.classList.toggle('is-current', current);
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!isExchange && !globalDesk && anchor && anchor !== name && !['screen-studies','audience-library','works-index'].includes(anchor)) document.getElementById(anchor)?.scrollIntoView();
  else if (anchor) window.scrollTo(0, 0);
  if (name === 'materials') window.scrollTo(0,0);
  if (craftMethod) openCraftMethod(craftMethod);
  document.dispatchEvent(new CustomEvent('desk:view', { detail: name }));
}
route();
window.addEventListener('hashchange', route);
const menu=document.querySelector('.studio-menu');
document.addEventListener('click',event=>{
  if (menu.open && (!menu.contains(event.target) || event.target.closest('a'))) menu.open=false;
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && menu.open) {menu.open=false;menu.querySelector('summary').focus();}
});

function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}
function link(title, url) {
  const anchor = element('a', title);
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}
function openCraftMethod(id) {
  const block = document.getElementById('craft-method-' + id);
  if (!block) return;
  block.open = true;
  block.querySelector('summary').focus({ preventScroll: true });
  block.scrollIntoView({ block: 'start' });
}

async function loadMethods() {
  const root = document.querySelector('#craft-list');
  try {
    const response = await fetch('/skills/index.json');
    if (!response.ok) throw new Error('index');
    const methods = await response.json();
    const selected = craftMethodRoute.exec(splitGuideHash(location.hash).route)?.[1];
    for (const method of methods) {
      const block = document.createElement('details');
      block.className = 'craft-method';
      block.id = 'craft-method-' + method.id;
      block.open = selected ? selected === method.id : !root.children.length;
      const summary = document.createElement('summary');
      summary.append(element('span', method.role), element('strong', method.title));
      block.append(summary);
      const attributes = document.createElement('dl');
      for (const [key, label] of [['input','输入'],['output','交付'],['check','复核']]) {
        attributes.append(element('dt', label), element('dd', method[key]));
      }
      block.append(element('p', method.lesson), attributes);
      const sources = document.createElement('ul');
      for (const source of method.sources) {
        const row = document.createElement('li');
        row.append(link(source.label, source.url), element('span', source.evidence));
        sources.append(row);
      }
      const file = link('打开 Skill 原文 ↗', method.path);
      block.append(sources, file);
      root.append(block);
    }
    const references = document.createElement('nav');
    references.className = 'library-nav';
    references.setAttribute('aria-label', '方法库资料');
    references.append(link('完整试拍示例 ↗', '/skills/worked-example.md'), link('创作者课与来源 ↗', '/skills/practitioner-sources.md'));
    const download = element('button', '下载 Skill 仓库');
    download.type = 'button';
    download.onclick = async () => {
      download.disabled = true;
      try {
        const {zipSync} = await import('/vendor/fflate-0.8.3.js');
        const paths = [...methods.map(m => m.path), '/skills/worked-example.md', '/skills/practitioner-sources.md', '/skills/index.json'];
        const entries = {};
        for (const path of paths) {
          const file = await fetch(path);
          if (!file.ok) throw new Error('skill');
          entries[path.slice(path.lastIndexOf('/skills/') + 1)] = new Uint8Array(await file.arrayBuffer());
        }
        const url = URL.createObjectURL(new Blob([zipSync(entries)], {type:'application/zip'}));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = '短剧制作方法.zip';
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch { download.textContent = '重新下载 Skill 仓库'; }
      finally { download.disabled = false; }
    };
    references.append(download);
    root.append(references);
    if (selected) openCraftMethod(selected);
  } catch {
    const retry = element('button', '重试加载制作方法');
    retry.type = 'button';
    retry.onclick = () => { root.replaceChildren(); loadMethods(); };
    root.replaceChildren(retry);
  }
}
