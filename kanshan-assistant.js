import { t } from './language.js';
import { resolveSupport, supportLinks, supportSuggestions, supportTopics } from './kanshan-guide.mjs';

const isStudio = Boolean(document.querySelector('#exchange[data-pane]'));
const studio = new URL('./', import.meta.url);
const messages = [];
let previous;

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
const launcherLabel = node('span');
const mark = node('span', 'kanshan-mark', '山');
mark.setAttribute('aria-hidden', 'true');
launcher.append(mark, launcherLabel);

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
      // The screening link hands off the selected manuscript before navigating.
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
  const actions = supportLinks(entry.topic).map(actionLink);
  const reply = node('p', '', t(...supportTopics[entry.topic].reply));
  entry.reply.replaceChildren(reply);
  if (actions.length) {
    const row = node('div', 'kanshan-links');
    row.append(...actions);
    entry.reply.append(row);
  }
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
  updateReply(entry);
  messages.push(entry);
  if (messages.length > 24) messages.shift().turn.remove();
  log.append(entry.turn);
  updateSuggestions();
  scrollLog();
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

launcher.addEventListener('click', () => {
  if (dialog.open) { hide(); return; }
  updateSuggestions();
  dialog.show();
  launcher.setAttribute('aria-expanded', 'true');
  title.focus();
  scrollLog();
});
close.addEventListener('click', hide);
dialog.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    hide();
  }
});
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
document.addEventListener('desk:view', updateSuggestions);
document.addEventListener('desk:language', updateLanguage);
updateLanguage();
