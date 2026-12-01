import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import {
  buildView,
  decisionLabel,
  normalizeDimension,
  rankFormats,
  statusLine,
  toFiveBand,
  validateFixture,
  VERSION_ID
} from './evaluation-v02-view.mjs';

const fixture = JSON.parse(
  await readFile(new URL('./docs/demo/evaluation-v02-fixture.json', import.meta.url), 'utf8')
);

function minimal(overrides = {}) {
  return {
    version: VERSION_ID,
    audience: 'buyer',
    evidenceStatus: 'complete',
    decision: 'pilot',
    dimensions: [{ id: 'hook', label: { zh: '钩子', en: 'Hook' }, score: 4, evidence: [] }],
    feasibility: {},
    formats: [],
    limitations: [],
    ...overrides
  };
}

test('null 分数显示为不可评，且不被当成 0 分', () => {
  const dim = normalizeDimension({ id: 'relation', label: { zh: '人物', en: 'Cast' }, score: null, evidence: [] });
  assert.equal(dim.isNA, true);
  assert.equal(dim.status, 'na');
  assert.equal(dim.scoreText, '不可评');
  assert.notEqual(dim.scoreText, '0');

  const view = buildView(minimal({ dimensions: [{ id: 'relation', label: { zh: '人物' }, score: null }] }));
  assert.deepEqual(view.naDimensions, ['relation']);
  assert.match(statusLine(view), /不可评/);
  assert.match(statusLine(view), /不计为 0 分/);
});

test('有分数但缺原文依据时标记证据缺失，不静默通过', () => {
  const view = buildView(minimal({
    dimensions: [{ id: 'hook', label: { zh: '钩子' }, score: 3, evidence: [] }]
  }));
  assert.deepEqual(view.missingEvidenceDimensions, ['hook']);
  assert.equal(view.dimensions[0].status, 'missing-evidence');
  assert.equal(view.dimensions[0].scoreText, '3');
  assert.match(statusLine(view), /缺少原文依据/);
});

test('证据条目缺少引文与位置时不计入有效证据', () => {
  const dim = normalizeDimension({
    id: 'hook',
    label: { zh: '钩子' },
    score: 4,
    evidence: [{ reason: '只有理由，没有位置和引文' }]
  });
  assert.equal(dim.evidence.length, 0);
  assert.equal(dim.status, 'missing-evidence');
});

test('采购端与作者端只改措辞，底层 decision 不变', () => {
  for (const decision of ['pilot', 'revise', 'hold']) {
    const buyer = buildView(minimal({ decision }), { audience: 'buyer' });
    const author = buildView(minimal({ decision }), { audience: 'author' });
    assert.equal(buyer.decision, decision);
    assert.equal(author.decision, decision);
    assert.notEqual(buyer.decisionLabel.zh, author.decisionLabel.zh);
    assert.equal(buyer.dimensions[0].score, author.dimensions[0].score);
  }
  assert.equal(decisionLabel('pilot', 'buyer').zh, '建议进入试改');
  assert.equal(decisionLabel('pilot', 'author').zh, '改编优势明确');
  assert.equal(decisionLabel('hold', 'author').zh, '当前版本暂不建议推进改编');
});

test('形态按 5 分档取整后降序排列，等级不被重算', () => {
  const ranked = rankFormats([
    { id: 'c', label: { zh: '3D' }, roundedScore: 46, grade: 'C' },
    { id: 'a', label: { zh: '真人' }, roundedScore: 82, grade: 'A' },
    { id: 'b', label: { zh: '漫剧' }, roundedScore: 71, grade: 'B' }
  ]);
  assert.deepEqual(ranked.map(item => item.id), ['a', 'b', 'c']);
  assert.deepEqual(ranked.map(item => item.roundedScore), [80, 70, 45]);
  assert.deepEqual(ranked.map(item => item.grade), ['A', 'B', 'C']);
  assert.equal(toFiveBand(82), 80);
  assert.equal(toFiveBand(71), 70);
  assert.equal(toFiveBand(46), 45);
  assert.equal(toFiveBand(103), 100);
  assert.equal(toFiveBand(-4), 0);
});

test('渲染结果永远是研究版，并带免责声明', () => {
  for (const audience of ['buyer', 'author']) {
    const view = buildView(fixture, { audience });
    assert.equal(view.versionId, 'v0.2-research');
    assert.equal(view.versionLabel, '研究版 v0.2');
    assert.ok(view.disclaimer.includes('不计算分数'));
    assert.equal(view.audience, audience);
  }
});

test('fixture 结构校验能拦下非法输入', () => {
  assert.deepEqual(validateFixture(fixture), []);
  assert.ok(validateFixture({ ...minimal(), version: 'v9' }).length > 0);
  assert.ok(validateFixture({ ...minimal(), audience: 'editor' }).length > 0);
  assert.ok(validateFixture({ ...minimal(), decision: 'launch' }).length > 0);
  assert.ok(validateFixture({ ...minimal(), evidenceStatus: 'ok' }).length > 0);
  assert.ok(validateFixture(minimal({ dimensions: [] })).length > 0);
  assert.ok(validateFixture(minimal({ dimensions: [{ id: 'x', score: 0 }] })).length > 0);
  assert.ok(validateFixture(minimal({ dimensions: [{ id: 'x', score: 6 }] })).length > 0);
});

test('证据状态徽标三档齐全，且与分数分开', () => {
  const complete = buildView(fixture);
  assert.equal(complete.evidenceBadge.zh, '完整可评');
  const partial = buildView(minimal({ evidenceStatus: 'partial' }));
  assert.equal(partial.evidenceBadge.zh, '局部可评');
  const insufficient = buildView(minimal({ evidenceStatus: 'insufficient' }));
  assert.equal(insufficient.evidenceBadge.zh, '信息不足');
  // 证据状态不改变任何维度分数
  assert.equal(insufficient.dimensions[0].score, 4);
});

test('可行性四项独立展示，不并进文本维度', () => {
  const view = buildView(fixture);
  assert.equal(view.feasibility.length, 4);
  assert.ok(view.feasibility.every(item => typeof item.value === 'number'));
  assert.equal(view.dimensions.every(item => !('feasibility' in item)), true);
});

test('中文与英文切换返回对应文案', () => {
  const zh = buildView(fixture, { lang: 'zh' });
  const en = buildView(fixture, { lang: 'en' });
  assert.equal(zh.versionLabel, '研究版 v0.2');
  assert.equal(en.versionLabel, 'Research build v0.2');
  assert.notEqual(zh.decisionLabel.en, en.decisionLabel.en === '' ? 'x' : '');
  assert.equal(zh.dimensions[0].label, '钩子');
  assert.equal(en.dimensions[0].label, 'Hook');
  assert.equal(en.dimensions[3].scoreText, 'Not scorable');
});

test('英文模式下状态提示不残留中文', () => {
  const en = buildView(fixture, { lang: 'en' });
  const line = statusLine(en);
  assert.ok(line.length > 0);
  assert.doesNotMatch(line, /[\u4e00-\u9fa5]/u);
  const zh = buildView(fixture, { lang: 'zh' });
  assert.match(statusLine(zh), /[\u4e00-\u9fa5]/u);
});
