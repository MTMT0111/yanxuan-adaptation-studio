import { t } from './language.js';
import { siteFetch } from './site-runtime.js';
import { resolveSupport, supportLinks, supportSuggestions, supportTopics } from './kanshan-guide.mjs';

const isStudio = Boolean(document.querySelector('#exchange[data-pane]'));
const studio = new URL('./', import.meta.url);
const messages = [];
let previous;

// --- 刘看山动态宠物素材（透明 WebP 精灵动画） ---
const petSrc = {
  idle:     new URL('./kanshan/kanshan-idle.webp', import.meta.url).href,
  sway:     new URL('./kanshan/kanshan-sway.webp', import.meta.url).href,
  greet:    new URL('./kanshan/kanshan-greet.webp', import.meta.url).href,
  computer: new URL('./kanshan/kanshan-computer.webp', import.meta.url).href,
  sleep:    new URL('./kanshan/kanshan-sleep.webp', import.meta.url).href,
  dribble:  new URL('./kanshan/kanshan-dribble.webp', import.meta.url).href,
};
const petDuration = { sway: 3000, greet: 4000, dribble: 4000, computer: 6000 };
const SLEEP_AFTER = 40000;
const FIDGET_MIN = 16000;
const FIDGET_SPAN = 12000;
const POS_KEY = 'kanshan:pet-position';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

const launcher = node('button', 'kanshan-launcher');
launcher.type = 'button';
launcher.setAttribute('aria-haspopup', 'dialog');
launcher.setAttribute('aria-expanded', 'false');
launcher.setAttribute('aria-controls', 'kanshan-assistant');
const pet = node('span', 'kanshan-pet');
pet.setAttribute('aria-hidden', 'true');
const petImg = node('img', 'kanshan-pet-img');
petImg.alt = '';
petImg.decoding = 'async';
petImg.draggable = false;
pet.append(petImg);
const launcherLabel = node('span', 'kanshan-label');
launcher.append(pet, launcherLabel);

const dialog = node('dialog', 'kanshan-assistant');
dialog.id = 'kanshan-assistant';
dialog.setAttribute('aria-labelledby', 'kanshan-title');
dialog.setAttribute('translate', 'no');
launcher.setAttribute('translate', 'no');
const header = node('header', 'kanshan-header');
const title = node('h2');
title.id = 'kanshan-title';
title.tabIndex = -1;
title.setAttribute('autofocus', '');
const close = node('button', 'kanshan-close', '×');
close.type = 'button';
header.append(title, close);

const log = node('div', 'kanshan-log');
log.setAttribute('role', 'log');
log.setAttribute('aria-live', 'polite');
log.setAttribute('aria-relevant', 'additions');
log.tabIndex = 0;
const welcome = node('p', 'kanshan-reply');
log.append(welcome);
const suggestions = node('div', 'kanshan-suggestions');
suggestions.setAttribute('role', 'group');
const form = node('form', 'kanshan-form');
const input = node('input');
input.id = 'kanshan-question';
input.type = 'text';
input.required = true;
input.maxLength = 240;
input.autocomplete = 'off';
const send = node('button', 'kanshan-send');
send.type = 'submit';
send.disabled = true;
form.append(input, send);
dialog.append(header, log, suggestions, form);
document.body.append(launcher, dialog);

function pane() {
  return isStudio ? document.querySelector('main > [data-pane]:not([hidden])')?.dataset.pane : 'research';
}

function scrollLog() {
  log.scrollTop = log.scrollHeight;
}

function hide() {
  dialog.close();
  launcher.setAttribute('aria-expanded', 'false');
  launcher.focus();
  wake();
  setPet('idle');
}

function focusDestination() {
  const heading = document.querySelector('main > [data-pane]:not([hidden]) h1:not(.sr-only)');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function actionLink([hash, zh, en]) {
  const link = node('a', '', t(zh, en));
  link.href = isStudio ? hash : new URL(hash, studio);
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    hide();
    if (!isStudio) return;
    if (location.hash === hash) focusDestination();
    else window.addEventListener('hashchange', focusDestination, { once: true });
    if (hash === '#scene-review' && pane() === 'screening') {
      const handoff = document.querySelector('#screening-more a[href="#scene-review"]');
      if (handoff) {
        event.preventDefault();
        handoff.click();
      }
    }
  });
  return link;
}

function updateReply(entry) {
  let reply;
  if (entry.smart) {
    reply = node('p', '', entry.smart);
    reply.dir = 'auto';
  } else {
    reply = node('p', '', t(...supportTopics[entry.topic].reply));
  }
  entry.reply.replaceChildren(reply);
  const actions = supportLinks(entry.topic).map(actionLink);
  if (actions.length) {
    const row = node('div', 'kanshan-links');
    row.append(...actions);
    entry.reply.append(row);
  }
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let pendingAnswers = 0;

async function fetchKanshan(question) {
  const response = await siteFetch('/api/kanshan/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, pane: pane() }),
  });
  if (!response.ok) throw new Error('kanshan unavailable');
  const data = await response.json().catch(() => null);
  const reply = data?.reply;
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('empty reply');
  return reply.trim();
}

async function answerSmart(entry, question) {
  pendingAnswers++;
  const started = Date.now();
  let smart = null;
  try {
    smart = await fetchKanshan(question);
  } catch {
    smart = null;
  }
  const elapsed = Date.now() - started;
  const minDelay = smart ? 550 : 320;
  if (elapsed < minDelay) await delay(minDelay - elapsed);
  if (smart) entry.smart = smart;
  updateReply(entry);
  scrollLog();
  pendingAnswers--;
  if (pendingAnswers === 0 && petState === 'computer') setPet('idle');
}

function ask(question, topic) {
  topic ??= resolveSupport(question, { pane: pane(), previous });
  if (topic !== 'unknown') previous = topic;
  const entry = {
    topic,
    turn: node('div', 'kanshan-turn'),
    user: node('p', 'kanshan-user', question),
    reply: node('div', 'kanshan-reply'),
  };
  entry.user.dir = 'auto';
  entry.turn.append(entry.user, entry.reply);
  messages.push(entry);
  if (messages.length > 24) messages.shift().turn.remove();
  log.append(entry.turn);
  updateSuggestions();
  scrollLog();
  // 宠物进入「打字」状态，先试智能回答，失败则回退规则答案
  wake();
  setPet('computer');
  answerSmart(entry, question);
  return entry.reply;
}

function updateSuggestions() {
  const next = supportTopics[previous]?.next;
  const options = [...new Set([next, ...supportSuggestions(pane())])]
    .filter(topic => topic && topic !== previous).slice(0, 3);
  suggestions.replaceChildren(...options.map(topic => {
    const question = t(...supportTopics[topic].question);
    const button = node('button', '', question);
    button.type = 'button';
    button.addEventListener('click', () => {
      const reply = ask(question, topic);
      reply.tabIndex = -1;
      reply.focus({ preventScroll: true });
    });
    return button;
  }));
}

function updateLanguage() {
  launcherLabel.textContent = t('刘看山', 'Liu Kanshan');
  launcher.setAttribute('aria-label', t('打开刘看山工作台助手', 'Open Liu Kanshan studio assistant'));
  title.textContent = t('刘看山 · 工作台助手', 'Liu Kanshan · Studio assistant');
  close.setAttribute('aria-label', t('关闭助手', 'Close assistant'));
  log.setAttribute('aria-label', t('问答记录', 'Conversation'));
  welcome.textContent = t('你好，我是刘看山。投稿、补章、选场或送审卡在哪一步？', 'Hi, I’m Liu Kanshan. Where are you stuck with submission, supplements, scene selection, or delivery?');
  suggestions.setAttribute('aria-label', t('常问问题', 'Suggested questions'));
  input.setAttribute('aria-label', t('问刘看山', 'Ask Liu Kanshan'));
  input.placeholder = t('输入操作问题', 'Ask about a studio task');
  send.textContent = t('发送', 'Send');
  messages.forEach(updateReply);
  updateSuggestions();
}

// --- 宠物状态机 ---
let petState = null;
let lastInteraction = Date.now();
let fidgetTimer = 0;
let dozeTimer = 0;
let onceTimer = 0;
let lastGreet = 0;

function setPet(state) {
  if (petState === state) return;
  petState = state;
  petImg.src = petSrc[state];
  pet.dataset.state = state;
  if (state === 'idle') {
    scheduleDoze();
    scheduleFidget();
  } else {
    clearTimeout(fidgetTimer);
    clearTimeout(dozeTimer);
  }
}

function scheduleDoze() {
  clearTimeout(dozeTimer);
  dozeTimer = setTimeout(() => {
    if (petState === 'idle' && !dialog.open) setPet('sleep');
  }, SLEEP_AFTER);
}

function scheduleFidget() {
  clearTimeout(fidgetTimer);
  fidgetTimer = setTimeout(() => {
    if (petState !== 'idle' || dialog.open) {
      if (petState === 'idle') scheduleFidget();
      return;
    }
    playOnce(Math.random() < 0.65 ? 'sway' : 'dribble');
  }, FIDGET_MIN + Math.random() * FIDGET_SPAN);
}

function playOnce(state) {
  clearTimeout(onceTimer);
  setPet(state);
  onceTimer = setTimeout(() => setPet('idle'), petDuration[state] || 4000);
}

function wake() {
  lastInteraction = Date.now();
}

function hoverGreet() {
  if (pointer) return;
  wake();
  if (Date.now() - lastGreet < 6000) return;
  lastGreet = Date.now();
  playOnce('greet');
}

// --- 拖动定位（捉宠手感） ---
let pointer = null;
let dragged = false;
let suppressClick = false;

function clampLauncher() {
  const rect = launcher.getBoundingClientRect();
  const width = rect.width || launcher.offsetWidth;
  const height = rect.height || launcher.offsetHeight;
  const left = Math.min(Math.max(rect.left, 8), Math.max(8, window.innerWidth - width - 8));
  const top = Math.min(Math.max(rect.top, 8), Math.max(8, window.innerHeight - height - 8));
  launcher.style.left = `${left}px`;
  launcher.style.top = `${top}px`;
  launcher.style.right = 'auto';
  launcher.style.bottom = 'auto';
}

function restorePosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      launcher.style.left = `${saved.x}px`;
      launcher.style.top = `${saved.y}px`;
      launcher.style.right = 'auto';
      launcher.style.bottom = 'auto';
      requestAnimationFrame(clampLauncher);
    }
  } catch {
    // 忽略损坏的位置记录，退回默认右下角
  }
}

function savePosition() {
  const rect = launcher.getBoundingClientRect();
  localStorage.setItem(POS_KEY, JSON.stringify({ x: rect.left, y: rect.top }));
}

launcher.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  pointer = { x: event.clientX, y: event.clientY, rect: launcher.getBoundingClientRect() };
  dragged = false;
  launcher.setPointerCapture?.(event.pointerId);
});

launcher.addEventListener('pointermove', event => {
  if (!pointer) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!dragged && Math.hypot(dx, dy) < 5) return;
  dragged = true;
  launcher.classList.add('is-dragging');
  const left = Math.min(Math.max(pointer.rect.left + dx, 8), Math.max(8, window.innerWidth - launcher.offsetWidth - 8));
  const top = Math.min(Math.max(pointer.rect.top + dy, 8), Math.max(8, window.innerHeight - launcher.offsetHeight - 8));
  launcher.style.left = `${left}px`;
  launcher.style.top = `${top}px`;
  launcher.style.right = 'auto';
  launcher.style.bottom = 'auto';
});

launcher.addEventListener('pointerup', () => {
  if (!pointer) return;
  const wasDragged = dragged;
  pointer = null;
  dragged = false;
  launcher.classList.remove('is-dragging');
  if (wasDragged) {
    savePosition();
    suppressClick = true;
  }
});

launcher.addEventListener('pointerenter', hoverGreet);

launcher.addEventListener('click', () => {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  wake();
  if (dialog.open) {
    hide();
    return;
  }
  playOnce('greet');
  openDialog();
});

close.addEventListener('click', hide);
dialog.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    hide();
  }
});

function openDialog() {
  updateSuggestions();
  const rect = launcher.getBoundingClientRect();
  const margin = 10;
  dialog.style.left = 'auto';
  dialog.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
  const spaceAbove = rect.top;
  const spaceBelow = window.innerHeight - rect.bottom;
  const openBelow = spaceBelow >= 320 && spaceBelow >= spaceAbove;
  if (openBelow) {
    dialog.style.top = `${rect.bottom + margin}px`;
    dialog.style.bottom = 'auto';
  } else {
    dialog.style.bottom = `${window.innerHeight - rect.top + margin}px`;
    dialog.style.top = 'auto';
  }
  dialog.show();
  launcher.setAttribute('aria-expanded', 'true');
  title.focus();
  scrollLog();
}

input.addEventListener('input', () => { send.disabled = !input.value.trim(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question) return;
  input.value = '';
  send.disabled = true;
  ask(question);
  input.focus({ preventScroll: true });
});

window.addEventListener('resize', () => {
  if (!launcher.style.left) return;
  clampLauncher();
});

document.addEventListener('desk:view', updateSuggestions);
document.addEventListener('desk:language', updateLanguage);
updateLanguage();
restorePosition();
setPet('idle');
window.setTimeout(() => { if (petState === 'idle') playOnce('greet'); }, 700);
