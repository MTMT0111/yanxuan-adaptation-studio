import assert from 'node:assert/strict';
import test from 'node:test';
import { guideHash, guideStateFromHash, normalizeGuideState, splitGuideHash } from './guide-state.mjs';
import { sendGuidePrefill, watchGuidePrefill } from './guide-prefill.js';

test('role links round-trip multiple genres without advancing unrelated routes', () => {
  const incoming = '#exchange?role=buyer&format=live-short&genre=suspense&genre=costume&market=en-GB';
  const buyer = guideStateFromHash(incoming);
  assert.deepEqual(buyer, {
    role: 'buyer', format: 'live-short', genre: ['costume', 'suspense'], market: 'en-GB', limit: 'open',
  });
  assert.deepEqual(guideStateFromHash(guideHash(buyer, 'guide')), buyer);
  assert.equal(guideStateFromHash('#global-desk/ref/author-of-fate?role=buyer'), null);
  assert.equal(splitGuideHash('#study-qianjinmou-rescue-reframed?genre=suspense').route, 'study-qianjinmou-rescue-reframed');
});

test('role defaults ignore invalid values and remove irrelevant or private fields', () => {
  assert.deepEqual(normalizeGuideState({
    role: 'author', format: 'film-series', genre: ['family', 'fantasy'], market: 'en-US',
    contact: 'private information', intent: 'unknown',
  }), { role: 'author', genre: ['fantasy'], format: 'undecided', stage: 'finished', intent: 'private' });
  assert.deepEqual(guideStateFromHash('#guide?role=buyer&genre=costume,any').genre, []);
  assert.equal(guideStateFromHash('#guide?role=unrecognized'), null);
  assert.equal(splitGuideHash('#%FF?role=learner').route, '');
});

test('a handoff waits for its destination pane and is applied only once', t => {
  const pane = { hidden: true, classList: { contains: () => false } };
  const documentEvents = Object.assign(new EventTarget(), { querySelector: () => pane });
  const saved = new Map();
  const originals = Object.fromEntries(['window', 'document', 'sessionStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries({
    window: new EventTarget(),
    document: documentEvents,
    sessionStorage: { setItem: (key, value) => saved.set(key, value), getItem: key => saved.get(key), removeItem: key => saved.delete(key) },
  })) Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const apply = t.mock.fn();
  watchGuidePrefill('buyer-desk', apply);
  sendGuidePrefill('buyer-desk', { role: 'buyer', market: 'douyin' }, { action: 'register' });
  assert.equal(apply.mock.callCount(), 0);
  assert.equal(saved.size, 1);

  pane.hidden = false;
  documentEvents.dispatchEvent(new CustomEvent('desk:view', { detail: 'buyer-desk' }));
  documentEvents.dispatchEvent(new CustomEvent('desk:view', { detail: 'buyer-desk' }));
  assert.equal(apply.mock.callCount(), 1);
  assert.equal(apply.mock.calls[0].arguments[0].market, 'douyin');
  assert.deepEqual(apply.mock.calls[0].arguments[1], { action: 'register' });
  assert.equal(saved.size, 0);
});
