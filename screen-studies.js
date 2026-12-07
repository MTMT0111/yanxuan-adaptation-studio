import { registerCopy, t } from './language.js';
import { registerStudyCopy, studyCredit } from './research-copy.js';

registerCopy({
  '从原著到镜头': 'From page to screen',
  '案例放映': 'Case screening',
  '退出放映': 'Exit screening',
  '客户放映': 'Screening mode',
  '案例选片': 'Select a case',
  '切换案例': 'Switch case',
  '双镜对照': 'Compare frames',
  '文字对读': 'Text studies',
  '对照内容': 'Comparison views',
  '原著线索': 'Source passage',
  '分镜试写 · 项目创作': 'Storyboard draft · created for this project',
  '剧版处理': 'Screen adaptation',
  '试改时要核对什么': 'What to test in a pilot',
  '场面怎样成立': 'How the scene works',
  '用在自己的稿件上': 'Apply to your manuscript',
  '对照依据': 'Comparison evidence',
  '改编对照': 'Adaptation comparison',
  '拍法与依据': 'Technique and evidence',
  '场次对读': 'Scene comparison',
  '场面对照': 'Scene comparison',
  '并排看': 'Compare side by side',
  '收起对照': 'Close comparison',
  '选择时间点': 'Select a timecode',
  '向前浏览': 'Scroll backward',
  '向后浏览': 'Scroll forward',
  '重新加载': 'Reload',
  '镜头资料暂未载入。': 'Scene references could not be loaded.',
});

const mount = document.querySelector('#screen-studies');
const library = document.querySelector('#case-library');

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

function control(label, className, action, glyph) {
  const button = node('button', className);
  button.type = 'button';
  if (glyph) {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    const use = document.createElementNS(namespace, 'use');
    use.setAttribute('href', '/vendor/review-tools.svg#' + glyph);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    button.append(svg);
  }
  button.append(document.createTextNode(label));
  button.addEventListener('click', action);
  return button;
}

function reference(source) {
  const link = node('a', 'screen-link', source.label + ' ↗');
  const url = new URL(source.url);
  if (url.protocol === 'https:') link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function passageBlock(title, copy, extra) {
  const block = node('section', 'screen-passage');
  const paragraph = node('p', '', copy);
  paragraph.translate = false;
  block.append(node('h4', '', title), paragraph);
  if (extra) block.append(extra);
  return block;
}

function scrollable(track, controls = false) {
  let pointer;
  let dragged = false;
  track.classList.add('screen-scrollable');
  track.addEventListener('dragstart', event => event.preventDefault());
  track.addEventListener('pointerdown', event => {
    dragged = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    pointer = {id:event.pointerId, x:event.clientX, left:track.scrollLeft};
  });
  track.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId || !event.buttons) return;
    const delta = event.clientX - pointer.x;
    if (!dragged && (Math.abs(delta) < 7 || track.scrollWidth <= track.clientWidth)) return;
    if (!dragged) {
      dragged = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
    }
    track.scrollLeft = pointer.left - delta;
  });
  function end(event) {
    if (pointer?.id !== event.pointerId) return;
    pointer = undefined;
    track.classList.remove('is-dragging');
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) track.addEventListener(type, end);
  track.addEventListener('pointerleave', event => { if (!dragged) end(event); });
  track.addEventListener('click', event => {
    if (!dragged || !event.detail) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  if (!controls) return track;

  const rail = node('div', 'screen-reel-rail');
  const actions = node('div', 'screen-reel-actions');
  function advance(direction) {
    track.scrollBy({left:direction * Math.max(150, track.clientWidth * .78),
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }
  const previous = control('', 'screen-reel-arrow', () => advance(-1), 'ChevronLeft');
  const next = control('', 'screen-reel-arrow', () => advance(1), 'ChevronRight');
  for (const [button,title] of [[previous,'向前浏览'],[next,'向后浏览']]) {
    button.setAttribute('aria-label', title);
    button.title = title;
  }
  function refresh() {
    const end = track.scrollWidth - track.clientWidth;
    actions.hidden = end <= 1;
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  }
  actions.append(previous,next);
  rail.append(actions,track);
  new ResizeObserver(refresh).observe(track);
  track.addEventListener('scroll', refresh, {passive:true});
  return rail;
}

function revealInTrack(track, button) {
  if (!button) return;
  const item = button.getBoundingClientRect();
  const range = track.getBoundingClientRect();
  if (item.left < range.left) track.scrollLeft += item.left - range.left - 10;
  else if (item.right > range.right) track.scrollLeft += item.right - range.right + 10;
}

function display(studies) {
  // Start with a timed visual comparison. Keep textual studies available alongside it.
  const films = [...studies].sort((a, b) => Number(Boolean(b.frames.length)) - Number(Boolean(a.frames.length)));
  function menuLabel(item) {
    if (item.menuLabel) return item.menuLabel;
    const [name, subject] = item.title.split('｜');
    return films.filter(f => f.title.split('｜')[0] === name).length > 1
      ? name + ' · ' + subject : name;
  }
  registerStudyCopy(films, menuLabel);
  let film = films[0];
  let frameIndex = 0;
  let view = 'comparison';

  const viewer = node('section', 'screen-viewer');
  viewer.setAttribute('aria-label', '从原著到镜头');
  const header = node('header', 'screen-header');
  const title = node('p', 'screen-section-label', '从原著到镜头');
  const actions = node('div', 'screen-actions');
  const nav = node('div', 'screen-catalog');
  nav.id = 'screen-case-picker';
  const picker = control('切换案例', 'screen-picker', () => setPicker(nav.hidden));
  picker.setAttribute('aria-controls', nav.id);
  function setPicker(open) {
    nav.hidden = !open;
    picker.setAttribute('aria-expanded', String(open));
    if (open) revealInTrack(reel, reel.querySelector('[aria-pressed="true"]'));
  }
  nav.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    setPicker(false);
    picker.focus();
  });
  const dialog = node('dialog', 'screen-dialog');
  dialog.setAttribute('aria-label', '案例放映');
  const exit = control('退出放映', 'screen-mode', leavePresentation, 'Minimize');
  const present = control('客户放映', 'screen-mode', () => {
    dialog.append(viewer);
    actions.replaceChild(exit, present);
    dialog.showModal();
    dialog.scrollTop = 0;
    exit.focus({ preventScroll: true });
  }, 'Presentation');
  function leavePresentation() {
    if (!dialog.open) return;
    dialog.close();
    mount.prepend(viewer);
    actions.replaceChild(present, exit);
    present.focus({ preventScroll: true });
  }
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    leavePresentation();
  });
  actions.append(picker, present);
  header.append(title, actions);

  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '案例选片');
  const reel = node('div', 'screen-films screen-reel');
  const rail = scrollable(reel, true);
  const textStudies = node('div', 'screen-films screen-text-studies');
  textStudies.append(node('span', 'screen-text-label', '文字对读'));
  nav.append(rail, textStudies);
  const stage = node('div', 'screen-stage');
  const visual = node('section', 'screen-visual');
  const notes = node('section', 'screen-notes');
  const detail = node('div', 'screen-detail');
  const tabs = node('div', 'screen-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', '对照内容');
  const headings = node('div', 'screen-heading');
  const reading = node('div', 'screen-reading');
  notes.append(tabs, detail);
  stage.append(headings, visual, reading);
  viewer.append(header, nav, stage, notes);
  mount.replaceChildren(viewer, dialog);

  function drawDetail() {
    for (const item of tabs.children) item.setAttribute('aria-pressed', String(item.dataset.view === view));
    if (view === 'comparison') {
      detail.replaceChildren(
        passageBlock('原著线索', film.passage, reference(film.passageSource)),
        passageBlock('剧版处理', film.scene, reference(film.screenSource)),
        ...(film.beat ? [passageBlock('分镜试写 · 项目创作', film.beat.replace(/^项目试写\s*/u, ''))] : []),
        ...(film.reviewQuestion ? [passageBlock('试改时要核对什么', film.reviewQuestion)] : []),
      );
    } else {
      detail.replaceChildren(
        passageBlock('场面怎样成立', film.craft),
        passageBlock('用在自己的稿件上', film.transfer),
        passageBlock('对照依据', film.evidence, film.contextSource && reference(film.contextSource)),
      );
    }
  }
  for (const [id, name] of [['comparison', '改编对照'], ['craft', '拍法与依据']]) {
    const tab = control(name, '', () => { view = id; drawDetail(); });
    tab.dataset.view = id;
    tabs.append(tab);
  }

  function drawVisual() {
    visual.replaceChildren();
    reading.replaceChildren();
    reading.hidden = true;
    if (!film.frames.length) {
      const sheet = node('div', 'screen-sheet');
      sheet.append(node('span', 'screen-sheet-label', '场次对读'), node('h4', '', '对照依据'),
        node('p', '', film.evidence), reference(film.screenSource));
      visual.append(sheet);
      return;
    }
    const figure = node('figure', 'screen-frame');
    const image = node('img');
    const caption = node('figcaption');
    image.decoding = 'async';
    figure.append(image, caption);
    const screens = node('div', 'screen-pictures');
    const before = node('figure', 'screen-frame screen-compare-frame');
    const beforeImage = node('img');
    const beforeCaption = node('figcaption');
    for (const still of [image, beforeImage]) {
      still.addEventListener('load', () => {
        still.classList.toggle('screen-portrait', still.naturalHeight > still.naturalWidth);
      });
    }
    before.append(beforeImage, beforeCaption);
    before.hidden = true;
    screens.append(before, figure);
    let comparing = false;
    const compare = control('双镜对照', 'screen-compare', () => {
      comparing = !comparing;
      compare.setAttribute('aria-pressed', String(comparing));
      compare.lastChild.textContent = comparing ? '收起对照' : '双镜对照';
      before.hidden = !comparing;
      screens.classList.toggle('two-frames', comparing);
      showFrame(frameIndex);
    }, 'Columns2');
    compare.setAttribute('aria-pressed', 'false');
    compare.hidden = film.frames.length < 2;
    const strip = scrollable(node('div', 'screen-strip'));
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', '选择时间点');
    function showFrame(index) {
      frameIndex = index;
      const frame = film.frames[index];
      image.src = frame.src;
      image.alt = frame.caption;
      caption.textContent = frame.caption;
      if (comparing) {
        const other = film.frames[index === 0 ? 1 : index - 1];
        const reverse = index === 0;
        beforeImage.src = other.src;
        beforeImage.alt = other.caption;
        beforeCaption.textContent = other.caption;
        screens.classList.toggle('reverse', reverse);
      }
      reading.replaceChildren();
      if (frame.focus) reading.append(node('strong', '', frame.focus));
      if (frame.reading) reading.append(node('p', '', frame.reading));
      reading.hidden = !reading.textContent;
      Array.from(strip.children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      revealInTrack(strip, strip.children[index]);
    }
    for (const [index, frame] of film.frames.entries()) {
      const time = frame.caption.match(/\b\d{1,2}:\d{2}(?:\.\d+)?\b/u)?.[0];
      const button = control('', 'screen-thumb', () => showFrame(index));
      button.setAttribute('aria-label', frame.caption);
      button.title = frame.caption;
      const thumb = node('img');
      thumb.src = frame.src;
      thumb.alt = '';
      button.append(thumb, node('span', '', time || t('镜头 ' + (index + 1), 'Shot ' + (index + 1))));
      strip.append(button);
    }
    const tools = node('div', 'screen-shot-tools');
    tools.append(strip, compare);
    visual.append(screens, tools);
    if (film.credit) {
      const credit = reference(film.credit);
      credit.classList.add('screen-credit');
      visual.append(credit);
    }
    showFrame(frameIndex);
  }

  function select(next) {
    film = next;
    frameIndex = film.frames[film.coverFrame] ? film.coverFrame : 0;
    for (const item of nav.querySelectorAll('button[data-film]')) item.setAttribute('aria-pressed', String(item.dataset.film === film.id));
    revealInTrack(reel, reel.querySelector('button[aria-pressed="true"]'));
    const [name, ...subtitle] = film.title.split('｜');
    headings.replaceChildren(node('p', '', studyCredit(film)), node('h3', '', subtitle.join('｜') || name));
    if (film.comparison) headings.append(node('small', 'screen-scope', film.comparison));
    drawVisual();
    drawDetail();
  }
  function choose(item) {
    const hash = '#study-' + item.id;
    if (location.hash !== hash) location.hash = hash;
    else select(item);
    setPicker(false);
    picker.focus({preventScroll:true});
  }
  for (const item of films) {
    const button = control('', 'screen-case', () => choose(item));
    const frame = item.frames[item.coverFrame] || item.frames[0];
    if (frame) {
      const image = node('img', 'screen-case-image');
      image.src = frame.src;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      const time = frame.caption.match(/\b\d{1,2}:\d{2}(?:\.\d+)?\b/u)?.[0];
      const still = node('span', 'screen-case-still');
      still.append(image);
      if (time) still.append(node('span', 'screen-case-time', time));
      button.append(still, node('span', 'screen-case-name', menuLabel(item)));
      reel.append(button);
    } else {
      button.textContent = menuLabel(item);
      textStudies.append(button);
    }
    button.dataset.film = item.id;
  }
  rail.hidden = !reel.childElementCount;
  textStudies.hidden = textStudies.childElementCount === 1;
  function linkFromIndex() {
    for (const item of films) {
      const row = document.getElementById('case-' + item.title.split('｜')[0]);
      const sources = row?.querySelector('.study-sources');
      if (!sources || Array.from(sources.querySelectorAll('[data-screen-link]')).some(link => link.dataset.screenLink === item.id)) continue;
      const subject = item.title.split('｜')[1] || item.title;
      const link = node('a', '', '场面对照');
      link.append(document.createTextNode(' · '), node('span', '', subject));
      link.dataset.screenLink = item.id;
      link.href = '#study-' + item.id;
      sources.prepend(link);
    }
  }
  library.addEventListener('case-index-ready', linkFromIndex);
  linkFromIndex();
  function fromHash() {
    const requested = films.find(item => location.hash === '#study-' + item.id);
    if (requested) {
      select(requested);
      setPicker(false);
      if (!dialog.open) mount.scrollIntoView();
    } else if (location.hash === '#screen-studies') {
      setPicker(true);
    } else if (dialog.open) {
      leavePresentation();
    }
  }
  window.addEventListener('hashchange', fromHash);
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('.screen-reel-actions')
      || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const step = event.key === 'ArrowRight' ? 1 : -1;
    if (event.target.closest('.screen-strip')) {
      const buttons = Array.from(visual.querySelectorAll('.screen-thumb'));
      const next = buttons[(frameIndex + step + buttons.length) % buttons.length];
      next.click();
      next.focus({ preventScroll: true });
      event.preventDefault();
      return;
    }
    const next = films[(films.indexOf(film) + step + films.length) % films.length];
    select(next);
    history.replaceState(history.state, '', '#study-' + next.id);
    if (nav.contains(event.target)) nav.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    event.preventDefault();
  });
  select(film);
  setPicker(false);
  fromHash();
}

async function load() {
  try {
    const response = await fetch('/screen-studies.json');
    if (!response.ok) throw new Error('studies');
    const studies = await response.json();
    if (!studies.length) throw new Error('empty');
    display(studies);
  } catch {
    const retry = control('重新加载', 'screen-mode', load);
    mount.replaceChildren(node('p', '', '镜头资料暂未载入。'), retry);
  }
}
load();
