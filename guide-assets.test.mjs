import assert from 'node:assert/strict';
import test from 'node:test';
import { loadGuideAssets, recordGuideExchangeCatalog } from './guide-assets.js';

test('guide returns the expiry for the selected catalogue and drops expired records', async t => {
  const day = 24 * 60 * 60 * 1000;
  let now = Date.parse('2026-12-06T12:00:00Z');
  const snapshotAt = now - 2_000;
  const liveAt = now - 1_000;
  const snapshot = {
    version: 1,
    generatedAt: new Date(snapshotAt).toISOString(),
    partial: false,
    counts: { entries: 0 },
    entries: [],
  };
  const live = { ...snapshot, partial: true };
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async url => ({
    ok: true,
    json: async () => url.pathname.endsWith('/exchange-catalogue.json') ? snapshot : [],
  }));
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });

  const initial = await loadGuideAssets();
  assert.equal(initial.catalog, snapshot);
  assert.equal(initial.catalogExpiresAt, snapshotAt + day);

  recordGuideExchangeCatalog({ state: 'ready', result: live, asOf: liveAt });
  now = snapshotAt + day;
  const refreshed = await loadGuideAssets();
  assert.equal(refreshed.catalog, live);
  assert.equal(refreshed.catalogExpiresAt, liveAt + day);

  now = liveAt + day;
  const expired = await loadGuideAssets();
  assert.equal(expired.catalog, null);
  assert.equal(expired.catalogExpiresAt, null);
});
