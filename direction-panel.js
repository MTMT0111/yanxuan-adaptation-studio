import { suggestDirections } from './style-directions.mjs';
import { registerCopy, t } from './language.js';

registerCopy({
  '作品参考': 'Work reference',
  '开源工具': 'Open-source tool',
  '视觉参考图': 'Visual reference',
  '参考影像': 'Visual reference',
  '色板': 'Palette',
  '匹配依据': 'Why it fits',
  '镜头提案': 'Shot suggestions',
  '取舍': 'Trade-offs',
  '参考与制作资源': 'Production references and tools',
  '已采用': 'Adopted',
  '采用到本章': 'Apply to this chapter',
  '采用到全稿': 'Apply to the manuscript',
  '艺术指导提案': 'Art direction proposal',
  '原文选段': 'Source excerpt',
  '都市流动影像': 'Urban motion',
  '城市纪实': 'Urban realism',
  '悬疑冷光': 'Cool suspense lighting',
  '日常水彩手绘': 'Everyday watercolour',
  '古装空间调度': 'Period staging',
  '黑白硬光': 'Hard-light monochrome',
  '室内暖光': 'Warm interiors',
  '近未来几何空间': 'Near-future geometry',
});

const dialog = document.querySelector('#direction-dialog');
const closeButton = document.querySelector('#direction-close');
const printButton = document.querySelector('#direction-print');
const printSheet = document.querySelector('#direction-print-sheet');
const adoptButton = document.querySelector('#direction-adopt');
const removeButton = document.querySelector('#direction-remove');
const optionList = document.querySelector('#direction-options');
const content = document.querySelector('#direction-content');
const savedStatus = document.querySelector('#direction-save-state');
const resourceKinds = { reference: '作品参考', tool: '开源工具', skill: 'Skill' };
let creditsRequest;

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sourceLink(label, destination) {
  try {
    const url = new URL(destination);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const link = element('a', label);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return null;
  }
}

function loadCredits() {
  creditsRequest ??= fetch('/study-media/look-credits.json').then(response => response.ok ? response.json() : null).catch(() => null);
  return creditsRequest;
}

function renderPalette(colors) {
  const swatches = element('ul', '', 'direction-swatches');
  for (const color of colors) {
    if (!/^#[\da-f]{6}$/iu.test(color)) continue;
    const item = element('li');
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '26');
    svg.setAttribute('aria-hidden', 'true');
    const rect = document.createElementNS(namespace, 'rect');
    rect.setAttribute('width', '100%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('fill', color);
    svg.append(rect);
    item.append(svg, element('code', color));
    swatches.append(item);
  }
  return swatches;
}

function renderResources(resources) {
  const list = element('ul', '', 'direction-resources');
  for (const resource of resources) {
    const item = element('li');
    if (resource.kind) item.append(element('span', resourceKinds[resource.kind] || resource.kind));
    const link = sourceLink(resource.label, resource.url);
    item.append(link || element('span', resource.label, 'direction-resource-label'));
    list.append(item);
  }
  return list;
}

function renderDirection(direction) {
  const visual = element('section', '', 'direction-visual');
  const figure = element('figure', '', 'direction-image');
  const image = element('img');
  const caption = element('figcaption', '视觉参考图');
  image.alt = `${direction.label}参考图`;
  figure.hidden = true;
  image.addEventListener('load', () => { figure.hidden = false; });
  if (/^[a-z][a-z0-9-]*$/u.test(direction.id)) image.src = `/study-media/look-${direction.id}.webp`;
  const creditReady = loadCredits().then(credits => {
    const credit = credits?.[direction.id];
    if (typeof credit?.label !== 'string' || !credit.label.trim()) return;
    caption.replaceChildren(sourceLink(credit.label, credit.url) || credit.label);
  });
  figure.append(image, caption);
  visual.append(figure, element('h3', '参考影像'), element('p', direction.reference),
    element('h3', '色板'), renderPalette(direction.palette));

  const detail = element('section', '', 'direction-detail');
  detail.append(element('h3', '匹配依据'), element('p', direction.reason));
  const shots = element('ol', '', 'direction-shots');
  shots.append(...direction.shots.map(shot => element('li', shot)));
  detail.append(element('h3', '镜头提案'), shots, element('h3', '取舍'), element('p', direction.tradeoff));

  const resources = element('section', '', 'direction-resource-section');
  resources.append(element('h3', '参考与制作资源'), renderResources(direction.resources));
  content.replaceChildren(visual, detail, resources);
  content.hidden = false;
  return Promise.all([creditReady, image.decode().catch(() => {})]);
}

export function createDirectionPanel(onAdopt) {
  let context;
  let selected;

  function refreshAdoption() {
    const isAdopted = selected.id === context.adopted?.id;
    adoptButton.disabled = isAdopted;
    adoptButton.textContent = isAdopted ? '已采用' : `采用到${context.chapterId ? '本章' : '全稿'}`;
    removeButton.hidden = !isAdopted;
    savedStatus.textContent = context.adopted ? t('当前采用', 'Current direction') + ' · ' + context.adopted.label : '';
  }

  function select(direction) {
    selected = direction;
    for (const button of optionList.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.direction === selected.id));
    }
    printButton.disabled = true;
    renderDirection(direction).then(() => {
      if (selected === direction) printButton.disabled = false;
    });
    refreshAdoption();
  }

  function preparePrint() {
    if (!dialog.open || !selected || !context) return;
    const heading = element('header', '', 'direction-print-heading');
    heading.append(element('p', '艺术指导提案'), element('h1', selected.label), element('p', context.label));

    const excerpt = element('section', '', 'direction-print-source');
    const selectedText = dialog.querySelector('#direction-excerpt').textContent;
    excerpt.append(element('h2', '原文选段'), element('blockquote', selectedText));

    const details = content.cloneNode(true);
    details.removeAttribute('id');
    printSheet.replaceChildren(heading, excerpt, details);
  }

  adoptButton.addEventListener('click', () => {
    onAdopt(context.chapterId, { ...selected, sourceStart: context.sourceStart, sourceEnd: context.sourceEnd });
    context.adopted = selected;
    refreshAdoption();
    removeButton.focus({ preventScroll: true });
  });
  removeButton.addEventListener('click', () => {
    onAdopt(context.chapterId, null);
    context.adopted = null;
    refreshAdoption();
    adoptButton.focus();
  });
  closeButton.addEventListener('click', () => dialog.close());
  printButton.addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', preparePrint);
  document.addEventListener('desk:language', () => { if (dialog.open && context && selected) refreshAdoption(); });
  dialog.addEventListener('close', () => {
    printSheet.replaceChildren();
    if (context?.origin?.isConnected) context.origin.focus({ preventScroll: true });
  });

  return {
    open(input) {
      const trimmed = input.text.trim();
      const excerpt = [...trimmed.slice(0, 560)];
      if (!excerpt.length) return;
      const directions = suggestDirections(input.text);
      if (!directions.length) return;
      context = { ...input };
      document.querySelector('#direction-context').textContent = input.label;
      document.querySelector('#direction-excerpt').textContent = excerpt.slice(0, 280).join('') + (excerpt.length > 280 ? '…' : '');
      optionList.replaceChildren(...directions.map(direction => {
        const button = element('button', direction.label);
        button.type = 'button';
        button.dataset.direction = direction.id;
        button.addEventListener('click', () => select(direction));
        return button;
      }));
      select(directions.find(direction => direction.id === context.adopted?.id) || directions[0]);
      dialog.showModal();
      dialog.scrollTop = 0;
      closeButton.focus({ preventScroll: true });
    },
  };
}
