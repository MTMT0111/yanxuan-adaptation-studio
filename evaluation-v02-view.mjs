/**
 * evaluation-v02-view.mjs
 *
 * 研究版 v0.2 的「展示层」纯函数。
 *
 * 边界（工作流 B）：
 * - 不计算评分：所有分数由调用方按已冻结的规范算好后传入；
 * - 不定义公式、不生成百分位、不生成爆款概率；
 * - score: null 表示「不可评」，不得渲染成 0 分；
 * - 分数只做「5 分档取整」，不做任何加权或汇总。
 *
 * 规则级约束（与 v0.2 规范对齐）：
 * - 恰好五个维度：hook / conflict / emotion / relation / visual；
 * - 任一维度不可评 → 证据状态不得为 complete，且不得给出采购结论；
 * - 证据状态非 complete → decision 必须为 null；
 * - complete → 五维必须全部有效，且每个维度都有「位置 + 摘录 + 理由」齐全的证据；
 * - 任一校验失败 → blocked，页面不得渲染结论、分数与形态推荐。
 */

export const VERSION_ID = 'v0.2-research';

export const AUDIENCES = ['buyer', 'author'];
export const DECISIONS = ['pilot', 'revise', 'hold'];
export const EVIDENCE_STATUSES = ['complete', 'partial', 'insufficient'];
export const LANGS = ['zh', 'en'];

/** 输入契约要求的五个唯一维度。 */
export const DIMENSION_IDS = ['hook', 'conflict', 'emotion', 'relation', 'visual'];

const DECISION_COPY = {
  pilot: { zh: '建议进入试改', en: 'Recommend a pilot adaptation' },
  revise: { zh: '建议补强后复审', en: 'Revise, then re-review' },
  hold: { zh: '建议暂缓开发', en: 'Hold for now' }
};

// 作者端措辞：同一底层状态，换一种说法
const AUTHOR_COPY = {
  pilot: { zh: '改编优势明确', en: 'Clear adaptation strengths' },
  revise: { zh: '关键环节待优化', en: 'Key beats need work' },
  hold: { zh: '当前版本暂不建议推进改编', en: 'This draft is not ready for adaptation' }
};

const EVIDENCE_COPY = {
  complete: { zh: '完整可评', en: 'Complete' },
  partial: { zh: '局部可评', en: 'Partial' },
  insufficient: { zh: '信息不足', en: 'Insufficient' }
};

export function pickLang(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? value.zh ?? value.en ?? '';
}

export function decisionLabel(decision, audience) {
  const table = audience === 'author' ? AUTHOR_COPY : DECISION_COPY;
  return table[decision] ?? DECISION_COPY.hold;
}

export function evidenceBadge(status) {
  return EVIDENCE_COPY[status] ?? EVIDENCE_COPY.insufficient;
}

/**
 * 5 分档取整：82 → 80，71 → 70，46 → 45。
 * 只用于「形态适配度」这类 0–100 的展示值，不参与任何计算。
 */
export function toFiveBand(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const clamped = Math.min(100, Math.max(0, n));
  return Math.round(clamped / 5) * 5;
}

function isScore(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

function evidenceLocation(item, lang) {
  if (!item) return '';
  if (typeof item.location === 'string' && item.location.trim()) return item.location.trim();
  const chapter = pickLang(item.chapter, lang).trim();
  const paragraph = pickLang(item.paragraph, lang).trim();
  return [chapter, paragraph].filter(Boolean).join(' · ');
}

/**
 * 单维度归一化：识别 NA、无效分数、证据不完整。
 * 证据必须同时具备「位置 + 摘录 + 理由」，缺一即视为无效。
 */
export function normalizeDimension(dimension, lang = 'zh') {
  const score = dimension?.score;
  const isNA = score == null;
  const validScore = !isNA && isScore(score);

  const evidence = (Array.isArray(dimension?.evidence) ? dimension.evidence : [])
    .map(item => ({
      location: evidenceLocation(item, lang),
      quote: pickLang(item?.quote, lang).trim(),
      reason: pickLang(item?.reason, lang).trim()
    }))
    .filter(item => item.location && item.quote && item.reason);

  let status = 'scored';
  if (isNA) status = 'na';
  else if (!validScore) status = 'invalid-score';
  else if (evidence.length === 0) status = 'missing-evidence';

  return {
    id: String(dimension?.id ?? ''),
    label: pickLang(dimension?.label, lang) || String(dimension?.id ?? ''),
    score,
    isNA,
    status,
    evidence,
    scoreText: isNA ? (lang === 'zh' ? '不可评' : 'Not scorable') : String(score)
  };
}

/** 形态排序：仅按传入的 roundedScore 降序，不改分数、不重算等级。 */
export function rankFormats(formats, lang = 'zh') {
  const list = Array.isArray(formats) ? formats : [];
  return list
    .map(item => ({
      id: String(item?.id ?? ''),
      label: pickLang(item?.label, lang) || String(item?.id ?? ''),
      roundedScore: toFiveBand(item?.roundedScore),
      grade: ['A', 'B', 'C'].includes(item?.grade) ? item.grade : '—',
      reasons: (item?.reasons ?? []).map(text => pickLang(text, lang)),
      risks: (item?.risks ?? []).map(text => pickLang(text, lang))
    }))
    .sort((a, b) => (b.roundedScore ?? -1) - (a.roundedScore ?? -1));
}

/** 可行性四项：只做展示，不换算成任何总分。 */
export function normalizeFeasibility(feasibility, lang = 'zh') {
  const labels = {
    scenePressure: { zh: '场景集中度压力', en: 'Scene pressure' },
    castPressure: { zh: '角色一致性压力', en: 'Cast pressure' },
    actionVfxPressure: { zh: '动作/特效压力', en: 'Action & VFX pressure' },
    periodCostumePressure: { zh: '年代/服化道压力', en: 'Period & costume pressure' }
  };
  return Object.entries(labels).map(([key, label]) => {
    const raw = Number(feasibility?.[key]);
    const value = Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : null;
    return {
      key,
      label: pickLang(label, lang),
      value,
      text: value == null ? (lang === 'zh' ? '未提供' : 'Not provided') : `${value}`
    };
  });
}

/**
 * 结构 + 逻辑校验。返回安全、可展示的问题说明（不含路径、堆栈）。
 */
export function validateFixture(fixture) {
  const problems = [];
  if (!fixture || typeof fixture !== 'object') return ['展示数据不是有效对象'];

  if (fixture.version !== VERSION_ID) problems.push('版本标识必须是 v0.2-research');
  if (!AUDIENCES.includes(fixture.audience)) problems.push('受众取值必须是 buyer 或 author');
  if (!EVIDENCE_STATUSES.includes(fixture.evidenceStatus)) problems.push('证据状态取值不合法');
  if (fixture.decision != null && !DECISIONS.includes(fixture.decision)) {
    problems.push('结论取值必须是 pilot / revise / hold 或 null');
  }

  const dimensions = Array.isArray(fixture.dimensions) ? fixture.dimensions : null;
  if (!dimensions) {
    problems.push('缺少维度列表');
    return problems;
  }

  const ids = dimensions.map(item => item?.id);
  if (dimensions.length !== DIMENSION_IDS.length) {
    problems.push(`维度数量必须是 ${DIMENSION_IDS.length} 个（当前 ${dimensions.length} 个）`);
  }
  const unknown = ids.filter(id => !DIMENSION_IDS.includes(id));
  if (unknown.length) problems.push(`存在未知维度：${unknown.join('、')}`);
  const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicated.length) problems.push(`存在重复维度：${[...new Set(duplicated)].join('、')}`);
  const missing = DIMENSION_IDS.filter(id => !ids.includes(id));
  if (missing.length) problems.push(`缺少维度：${missing.join('、')}`);

  let naCount = 0;
  let invalidScore = 0;
  let missingEvidence = 0;

  for (const dimension of dimensions) {
    if (dimension?.score == null) {
      naCount += 1;
      continue;
    }
    if (!isScore(dimension.score)) {
      invalidScore += 1;
      continue;
    }
    if (normalizeDimension(dimension).evidence.length === 0) missingEvidence += 1;
  }
  if (invalidScore) problems.push(`有 ${invalidScore} 个维度的分数不在 1–5 之间`);
  if (missingEvidence) problems.push(`有 ${missingEvidence} 个维度缺少「位置 + 摘录 + 理由」齐全的证据`);

  // 跨字段一致性
  if (naCount > 0 && fixture.evidenceStatus === 'complete') {
    problems.push('存在不可评维度时，证据状态不能是「完整可评」');
  }
  if (fixture.evidenceStatus !== 'complete') {
    if (fixture.decision != null) problems.push('证据状态不是「完整可评」时，不得给出采购结论');
  } else {
    if (naCount > 0) problems.push('「完整可评」要求五个维度全部有效');
    if (missingEvidence > 0) problems.push('「完整可评」要求每个维度都有完整证据');
    if (invalidScore > 0) problems.push('「完整可评」要求五个维度分数均在 1–5');
    if (fixture.decision == null) {
      problems.push('「完整可评」时必须给出 pilot / revise / hold 结论');
    }
  }

  for (const format of fixture.formats ?? []) {
    if (format?.roundedScore != null && !Number.isFinite(Number(format.roundedScore))) {
      problems.push('形态适配度必须是数字');
      break;
    }
  }

  return problems;
}

/**
 * 生成视图模型。
 * @param {object} fixture 已计算好的展示对象（见工作流 B 的固定输入契约）
 * @param {{audience?: string, lang?: string}} options
 */
export function buildView(fixture, options = {}) {
  const audience = AUDIENCES.includes(options.audience) ? options.audience : fixture?.audience;
  const lang = LANGS.includes(options.lang) ? options.lang : 'zh';
  const problems = validateFixture({ ...fixture, audience });
  const blocked = problems.length > 0;

  const dims = (fixture?.dimensions ?? []).map(item => normalizeDimension(item, lang));
  const missingEvidence = dims.filter(item => item.status === 'missing-evidence').map(item => item.id);
  const naDims = dims.filter(item => item.isNA).map(item => item.id);

  const evidenceStatus = fixture?.evidenceStatus;
  const showDecision = !blocked && evidenceStatus === 'complete' && fixture?.decision != null;

  return {
    versionId: VERSION_ID,
    versionLabel: lang === 'zh' ? '研究版 v0.2' : 'Research build v0.2',
    disclaimer: lang === 'zh'
      ? '本页只展示已由规范算好的结果，组件不计算分数，也不代表已验证的预测能力。'
      : 'This page only displays results computed by the frozen rubric. The component does not score, and nothing here is a validated prediction.',
    title: pickLang(fixture?.title, lang),
    subtitle: pickLang(fixture?.subtitle, lang),
    audience,
    lang,
    audienceLabel: {
      buyer: lang === 'zh' ? '采购端' : 'Buyer view',
      author: lang === 'zh' ? '作者端' : 'Author view'
    },
    // 原始结论（仅用于内部状态对照，不直接展示）
    decision: fixture?.decision ?? null,
    decisionLabel: decisionLabel(fixture?.decision, audience),
    showDecision,
    blocked,
    problems,
    withheldNote: lang === 'zh'
      ? '局部可评／材料不足，暂不形成采购结论。'
      : 'Partly scorable / insufficient material — no purchase conclusion is formed.',
    evidenceStatus,
    evidenceBadge: evidenceBadge(evidenceStatus),
    dimensions: dims,
    naDimensions: naDims,
    missingEvidenceDimensions: missingEvidence,
    feasibility: normalizeFeasibility(fixture?.feasibility, lang),
    formats: rankFormats(fixture?.formats, lang),
    limitations: (fixture?.limitations ?? []).map(text => pickLang(text, lang))
  };
}

/** 汇总一句给页面顶部用的状态提示。 */
export function statusLine(view) {
  const zh = view.lang === 'zh';
  const parts = [];
  if (view.naDimensions.length) {
    parts.push(zh
      ? `${view.naDimensions.length} 项不可评（不计为 0 分）`
      : `${view.naDimensions.length} item(s) not scorable (not counted as zero)`);
  }
  if (view.missingEvidenceDimensions.length) {
    parts.push(zh
      ? `${view.missingEvidenceDimensions.length} 项缺少完整原文依据`
      : `${view.missingEvidenceDimensions.length} item(s) missing complete source evidence`);
  }
  return parts.join(' · ');
}
