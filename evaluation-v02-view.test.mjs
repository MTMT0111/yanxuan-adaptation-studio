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
  DIMENSION_IDS,
  VERSION_ID
} from './evaluation-v02-view.mjs';

const fixture = JSON.parse(
  await readFile(new URL('./docs/demo/evaluation-v02-fixture.json', import.meta.url), 'utf8')
);

const LABELS = {
  hook: { zh: '钩子', en: 'Hook' },
  conflict: { zh: '冲突推进', en: 'Conflict escalation' },
  emotion: { zh: '情绪兑现', en: 'Emotional payoff' },
  relation: { zh: '人物与关系', en: 'Character & relationships' },
  visual: { zh: '影像外化能力', en: 'Screen realisation' }
};

function evidence(text = '引文') {
  return [{ chapter: '第一章', paragraph: '第 3 段', quote: text, reason: '判定理由' }];
}

function dim(id, score, items = evidence()) {
  return { id, label: LABELS[id], score, evidence: items };
}

/** 合法基线：五维齐全、全部有效、证据完整、状态 complete、结论 pilot */
function completeFixture(overrides = {}) {
  return {
    version: VERSION_ID,
    audience: 'buyer',
    evidenceStatus: 'complete',
    decision: 'pilot',
    title: { zh: '样本', en: 'Sample' },
    dimensions: DIMENSION_IDS.map(id => dim(id, 4)),
    feasibility: { scenePressure: 20, castPressure: 20, actionVfxPressure: 20, periodCostumePressure: 20 },
    formats: [],
    limitations: [],
    ...overrides
  };
}

/** 合法基线：局部可评（一项不可评），不得带结论 */
function partialFixture(overrides = {}) {
  return completeFixture({
    evidenceStatus: 'partial',
    decision: null,
    dimensions: DIMENSION_IDS.map(id => (id === 'relation' ? dim(id, null, []) : dim(id, 4))),
    ...overrides
  });
}

// ---------- 一、跨字段一致性 ----------

test('score=null 且 evidenceStatus=complete → 校验失败并阻断', () => {
  const bad = completeFixture({
    dimensions: DIMENSION_IDS.map(id => (id === 'relation' ? dim(id, null, []) : dim(id, 4)))
  });
  const problems = validateFixture(bad);
  assert.ok(problems.length > 0);
  assert.ok(problems.some(text => text.includes('完整可评')));

  const view = buildView(bad);
  assert.equal(view.blocked, true);
  assert.equal(view.showDecision, false);
});

test('score=null 且 decision=pilot → 校验失败', () => {
  const bad = completeFixture({
    decision: 'pilot',
    dimensions: DIMENSION_IDS.map(id => (id === 'relation' ? dim(id, null, []) : dim(id, 4)))
  });
  assert.ok(validateFixture(bad).length > 0);
  assert.equal(buildView(bad).blocked, true);
});

test('evidenceStatus=partial 且 decision=pilot → 校验失败', () => {
  const bad = partialFixture({ decision: 'pilot' });
  const problems = validateFixture(bad);
  assert.ok(problems.some(text => text.includes('不得给出采购结论')));
  assert.equal(buildView(bad).showDecision, false);
  assert.equal(buildView(bad).blocked, true);
});

test('evidenceStatus=partial 且 decision=null → 合法，且不展示决策带', () => {
  const view = buildView(partialFixture());
  assert.deepEqual(view.problems, []);
  assert.equal(view.blocked, false);
  assert.equal(view.decision, null);
  assert.equal(view.showDecision, false);
  assert.match(view.withheldNote, /暂不形成采购结论/);
  assert.deepEqual(view.naDimensions, ['relation']);
  assert.doesNotMatch(statusLine(view), /暂不形成采购结论/);
});

test('evidenceStatus=complete + 五维完整 + decision=pilot → 合法并展示结论', () => {
  const view = buildView(completeFixture());
  assert.deepEqual(view.problems, []);
  assert.equal(view.showDecision, true);
  assert.equal(view.decision, 'pilot');
  assert.equal(view.decisionLabel.zh, '建议进入试改');
  assert.equal(view.decisionLabel.en, 'Recommend a pilot adaptation');
});

test('complete + decision=null → 校验失败并阻断', () => {
  const bad = completeFixture({ decision: null });
  const problems = validateFixture(bad);
  assert.ok(problems.some(text => text.includes('必须给出')));

  const view = buildView(bad);
  assert.equal(view.blocked, true);
  assert.equal(view.showDecision, false);
});

test('partial + decision=null → 合法', () => {
  const view = buildView(partialFixture());
  assert.deepEqual(view.problems, []);
  assert.equal(view.blocked, false);
  assert.equal(view.showDecision, false);
});

test('insufficient + decision=null → 合法', () => {
  const view = buildView(partialFixture({ evidenceStatus: 'insufficient' }));
  assert.deepEqual(view.problems, []);
  assert.equal(view.blocked, false);
  assert.equal(view.showDecision, false);
  assert.equal(view.evidenceBadge.zh, '信息不足');
});

// ---------- 二、输入契约 ----------

test('五维缺项、重复、未知 id → 校验失败', () => {
  const missing = completeFixture({ dimensions: DIMENSION_IDS.slice(0, 4).map(id => dim(id, 4)) });
  assert.ok(validateFixture(missing).some(text => text.includes('缺少维度')));

  const duplicated = completeFixture({
    dimensions: [...DIMENSION_IDS.slice(0, 4).map(id => dim(id, 4)), dim('hook', 4)]
  });
  assert.ok(validateFixture(duplicated).some(text => text.includes('重复维度')));

  const unknown = completeFixture({
    dimensions: [...DIMENSION_IDS.slice(0, 4).map(id => dim(id, 4)), dim('pacing', 4)]
  });
  assert.ok(validateFixture(unknown).some(text => text.includes('未知维度')));

  const count = completeFixture({ dimensions: [...DIMENSION_IDS.map(id => dim(id, 4)), dim('hook', 4)] });
  assert.ok(validateFixture(count).some(text => text.includes('维度数量')));
});

test('证据缺位置、摘录或理由 → 不算完整证据', () => {
  const noLocation = normalizeDimension({
    id: 'hook', label: LABELS.hook, score: 4,
    evidence: [{ quote: '引文', reason: '理由' }]
  });
  assert.equal(noLocation.status, 'missing-evidence');

  const noQuote = normalizeDimension({
    id: 'hook', label: LABELS.hook, score: 4,
    evidence: [{ chapter: '第一章', paragraph: '第 1 段', reason: '理由' }]
  });
  assert.equal(noQuote.status, 'missing-evidence');

  const noReason = normalizeDimension({
    id: 'hook', label: LABELS.hook, score: 4,
    evidence: [{ chapter: '第一章', paragraph: '第 1 段', quote: '引文' }]
  });
  assert.equal(noReason.status, 'missing-evidence');

  const ok = normalizeDimension({
    id: 'hook', label: LABELS.hook, score: 4,
    evidence: [{ chapter: '第一章', paragraph: '第 1 段', quote: '引文', reason: '理由' }]
  });
  assert.equal(ok.status, 'scored');
  assert.equal(ok.evidence.length, 1);
});

test('complete 状态下任一维度缺证据 → 校验失败', () => {
  const bad = completeFixture({
    dimensions: DIMENSION_IDS.map(id => (id === 'visual' ? dim(id, 4, []) : dim(id, 4)))
  });
  const problems = validateFixture(bad);
  assert.ok(problems.some(text => text.includes('完整的证据') || text.includes('完整证据')));
  assert.equal(buildView(bad).blocked, true);
});

test('problems 非空时视图进入 blocked，且问题描述不含路径或堆栈', () => {
  const view = buildView(completeFixture({ decision: 'launch' }));
  assert.equal(view.blocked, true);
  assert.ok(view.problems.length > 0);
  for (const problem of view.problems) {
    assert.doesNotMatch(problem, /[A-Za-z]:\\|\/Users\/|\bat \w+ \(/u);
  }
});

// ---------- 三、展示规则 ----------

test('null 分数显示为不可评，且不被当成 0 分', () => {
  const dimItem = normalizeDimension({ id: 'relation', label: LABELS.relation, score: null, evidence: [] });
  assert.equal(dimItem.isNA, true);
  assert.equal(dimItem.status, 'na');
  assert.equal(dimItem.scoreText, '不可评');
  assert.notEqual(dimItem.scoreText, '0');

  const view = buildView(partialFixture());
  assert.deepEqual(view.naDimensions, ['relation']);
  assert.match(statusLine(view), /不计为 0 分/);
});

test('证据缺失的维度单独标记，不静默通过', () => {
  const view = buildView(partialFixture({
    dimensions: DIMENSION_IDS.map(id => (id === 'hook' ? dim(id, 3, []) : id === 'relation' ? dim(id, null, []) : dim(id, 4)))
  }));
  assert.deepEqual(view.missingEvidenceDimensions, ['hook']);
  assert.equal(view.dimensions.find(item => item.id === 'hook').status, 'missing-evidence');
  assert.match(statusLine(view), /缺少完整原文依据/);
});

test('采购端与作者端只改措辞，底层 decision 不变', () => {
  for (const decision of ['pilot', 'revise', 'hold']) {
    const buyer = buildView(completeFixture({ decision }), { audience: 'buyer' });
    const author = buildView(completeFixture({ decision }), { audience: 'author' });
    assert.equal(buyer.decision, decision);
    assert.equal(author.decision, decision);
    assert.notEqual(buyer.decisionLabel.zh, author.decisionLabel.zh);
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

test('证据状态徽标三档齐全，且与分数分开', () => {
  assert.equal(buildView(completeFixture()).evidenceBadge.zh, '完整可评');
  assert.equal(buildView(partialFixture()).evidenceBadge.zh, '局部可评');
  assert.equal(buildView(partialFixture({ evidenceStatus: 'insufficient' })).evidenceBadge.zh, '信息不足');
  const view = buildView(partialFixture({ evidenceStatus: 'insufficient' }));
  assert.equal(view.dimensions[0].score, 4);
});

test('可行性四项独立展示，不并进文本维度', () => {
  const view = buildView(fixture);
  assert.equal(view.feasibility.length, 4);
  assert.ok(view.feasibility.every(item => typeof item.value === 'number'));
  assert.equal(view.dimensions.every(item => !('feasibility' in item)), true);
});

test('中文与英文切换返回对应文案，英文状态行不残留中文', () => {
  const zh = buildView(fixture, { lang: 'zh' });
  const en = buildView(fixture, { lang: 'en' });
  assert.equal(zh.versionLabel, '研究版 v0.2');
  assert.equal(en.versionLabel, 'Research build v0.2');
  assert.equal(zh.dimensions[0].label, '钩子');
  assert.equal(en.dimensions[0].label, 'Hook');
  assert.equal(en.dimensions[3].scoreText, 'Not scorable');
  assert.doesNotMatch(statusLine(en), /[\u4e00-\u9fa5]/u);
  assert.equal(en.withheldNote, 'Partly scorable / insufficient material — no purchase conclusion is formed.');
});
