import { normalizeGuideState, splitGuideHash } from './guide-state.mjs';

const targetPanes = new Map([
  ['author-intake', 'author-intake'],
  ['exchange-catalogue', 'exchange'],
  ['buyer-desk', 'buyer-desk'],
  ['workbench', 'workbench'],
  ['screening', 'screening'],
]);
const pending = new Map();
const storageKey = target => 'yanxuan:onboarding-prefill:v1:' + target;

function discardOtherHandoffs() {
  const { route } = splitGuideHash(window.location.hash);
  for (const target of targetPanes.keys()) {
    if (route === target || (target === 'author-intake' && route === 'exchange-submit') ||
        (target === 'screening' && route.startsWith('screening/with/'))) continue;
    takeGuidePrefill(target);
  }
}

if (typeof window !== 'undefined') {
  discardOtherHandoffs();
  window.addEventListener('hashchange', discardOtherHandoffs);
}

export function sendGuidePrefill(target, input, options = {}) {
  const state = normalizeGuideState(input);
  if (!targetPanes.has(target) || !state) return;
  const record = { state, options };
  pending.set(target, record);
  try { sessionStorage.setItem(storageKey(target), JSON.stringify(record)); }
  catch { /* The in-memory handoff works within the current page. */ }
  window.dispatchEvent(new CustomEvent('guide:prefill', { detail: { target, ...record } }));
}

export function takeGuidePrefill(target) {
  let record = pending.get(target);
  pending.delete(target);
  try {
    const key = storageKey(target);
    const stored = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!record && stored) record = JSON.parse(stored);
  } catch { /* There may be no accessible persisted handoff. */ }
  const state = normalizeGuideState(record?.state);
  return state ? { state, options: record.options ?? {} } : null;
}

export function watchGuidePrefill(target, apply) {
  const pane = targetPanes.get(target);
  if (!pane) return;
  function consume() {
    const root = document.querySelector('[data-pane="' + pane + '"]');
    if (!root || root.hidden || (target === 'exchange-catalogue' && !root.classList.contains('market-catalogue'))) return;
    const record = takeGuidePrefill(target);
    if (record) apply(record.state, record.options);
  }
  document.addEventListener('desk:view', event => {
    if (event.detail === pane) consume();
  });
  window.addEventListener('guide:prefill', event => {
    if (event.detail?.target === target) consume();
  });
  consume();
}
