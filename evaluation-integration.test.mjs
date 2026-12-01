import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = name => readFile(new URL(name, import.meta.url), 'utf8');

test('evaluation panel is reusable and demo owns automatic fixture loading', async () => {
  const [panel, demo] = await Promise.all([read('./evaluation-panel.js'), read('./evaluation-demo.js')]);
  assert.match(panel, /export function mountEvaluationPanel/);
  assert.doesNotMatch(panel, /querySelector\(['"]#evaluation-root/);
  assert.doesNotMatch(panel, /fetch\(/);
  assert.match(demo, /fetch\(['"]\.\/docs\/demo\/evaluation-v02-fixture\.json/);
  assert.match(demo, /mountEvaluationPanel/);
  assert.match(demo, /params\.get\('theme'\)/);
  assert.match(demo, /panel\?\.update\(undefined, \{ lang \}\)/);
});

test('evaluation styles are scoped and do not reset the host workbench', async () => {
  const css = await read('./evaluation-panel.css');
  assert.doesNotMatch(css, /(?:^|\n)\s*:root\s*\{/u);
  assert.doesNotMatch(css, /(?:^|\n)\s*(?:html|body|\*)\s*\{/u);
  assert.match(css, /\.evaluation-v02 \.panel-header/);
  assert.match(css, /\.evaluation-v02 \* \{/);
});

test('diagnosis integrates insufficient v0.2 evidence without deriving legacy scores', async () => {
  const [html, js, copy] = await Promise.all([read('./diagnosis.html'), read('./diagnosis.js'), read('./interface-copy.js')]);
  assert.match(html, /id="evaluation-v02-root"/);
  assert.match(html, /规则线索指数（非 v0\.2 评估）/);
  assert.match(js, /evidenceStatus: 'insufficient'/);
  assert.match(js, /decision: null/);
  assert.match(js, /score: null, evidence: \[\]/);
  assert.doesNotMatch(js, /score:\s*(?:currentReport|report)\.score/);
  assert.match(js, /controls: false/);
  assert.match(await read('./evaluation-panel.js'), /view\.feasibility\.some\(item => item\.value != null\)/);
  assert.match(copy, /'研究版 v0\.2': 'Research build v0\.2'/);
});

test('pages build publishes demo bootstrap and reusable panel', async () => {
  const build = await read('./scripts/build-pages.mjs');
  assert.match(build, /'evaluation-demo\.js'/);
  assert.match(build, /'evaluation-panel\.js'/);
});

test('local server exposes evaluation assets with explicit MIME types', async () => {
  const server = await read('./server.mjs');
  assert.match(server, /'\/evaluation-panel\.css'.*'text\/css; charset=utf-8'/);
  assert.match(server, /'\/evaluation-panel\.js'.*'text\/javascript; charset=utf-8'/);
  assert.match(server, /'\/evaluation-v02-view\.mjs'.*'text\/javascript; charset=utf-8'/);
  assert.match(server, /'\/evaluation-demo\.html'.*'text\/html; charset=utf-8'/);
});
