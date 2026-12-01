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
 */

export const VERSION_ID = 'v0.2-research';

export const AUDIENCES = ['buyer', 'author'];
export const DECISIONS = ['pilot', 'revise', 'hold'];
export const EVIDENCE_STATUSES = ['complete', 'partial', 'insufficient'];
export const LANGS = ['zh', 'en'];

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

const GRADE_COPY = { A: 'A', B: 'B', C: 'C' };

export function pickLang(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? value.zh ?? value.en ?? '';
}

export function decisionLabel(decision, audience) {
  const table = audience === 'author' ? AUTHOR_COPY : DECISION_COPY;
  const entry = table[decision] ?? DECISION_COPY.hold;
  return entry;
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

/** 单维度归一化：识别 NA、证据缺失，不修改分数。 */
export function normalizeDimension(dimension, lang = 'zh') {
  const score = dimension?.score;
  const isNA = score == null;
  const validScore = !isNA && isScore(score);
  const rawEvidence = Array.isArray(dimension?.evidence) ? dimension.evidence : [];
  const evidence = rawEvidence
    .filter(item => item && (item.quote || item.location || item.chapter))
    .map(item => ({
      location: item.location
        ?? [pickLang(item.chapter, lang), pickLang(item.paragraph, lang)].filter(Boolean).join(' · '),
      quote: pickLang(item.quote, lang),
      reason: pickLang(item.reason, lang)
    }));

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
      grade: GRADE_COPY[item?.grade] ?? '—',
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

export function validateFixture(fixture) {
  const problems = [];
  if (!fixture || typeof fixture !== 'object') {
    return ['fixture 必须是对象'];
  }
  if (fixture.version !== VERSION_ID) problems.push(`version 必须是 ${VERSION_ID}`);
  if (!AUDIENCES.includes(fixture.audience)) problems.push('audience 必须是 buyer 或 author');
  if (!DECISIONS.includes(fixture.decision)) problems.push('decision 必须是 pilot / revise / hold');
  if (!EVIDENCE_STATUSES.includes(fixture.evidenceStatus)) problems.push('evidenceStatus 取值不合法');
  if (!Array.isArray(fixture.dimensions) || fixture.dimensions.length === 0) {
    problems.push('dimensions 不能为空');
  } else {
    for (const dimension of fixture.dimensions) {
      if (!dimension?.id) problems.push('维度缺少 id');
      if (dimension?.score != null && !isScore(dimension.score)) {
        problems.push(`维度 ${dimension?.id} 的 score 必须是 1–5 或 null`);
      }
    }
  }
  for (const format of fixture.formats ?? []) {
    if (format?.roundedScore != null && !Number.isFinite(Number(format.roundedScore))) {
      problems.push(`形态 ${format?.id} 的 roundedScore 必须是数字`);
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
  const audience = AUDIENCES.includes(options.audience) ? options.audience : fixture.audience;
  const lang = LANGS.includes(options.lang) ? options.lang : 'zh';
  const problems = validateFixture({ ...fixture, audience });

  const dims = (fixture.dimensions ?? []).map(item => normalizeDimension(item, lang));
  const missingEvidence = dims.filter(item => item.status === 'missing-evidence').map(item => item.id);
  const naDims = dims.filter(item => item.isNA).map(item => item.id);

  return {
    versionId: VERSION_ID,
    versionLabel: lang === 'zh' ? '研究版 v0.2' : 'Research build v0.2',
    disclaimer: lang === 'zh'
      ? '本页只展示已由规范算好的结果，组件不计算分数，也不代表已验证的预测能力。'
      : 'This page only displays results computed by the frozen rubric. The component does not score, and nothing here is a validated prediction.',
    title: pickLang(fixture.title, lang),
    subtitle: pickLang(fixture.subtitle, lang),
    audience,
    lang,
    audienceLabel: {
      buyer: lang === 'zh' ? '采购端' : 'Buyer view',
      author: lang === 'zh' ? '作者端' : 'Author view'
    },
    decision: fixture.decision,
    decisionLabel: decisionLabel(fixture.decision, audience),
    evidenceStatus: fixture.evidenceStatus,
    evidenceBadge: evidenceBadge(fixture.evidenceStatus),
    dimensions: dims,
    naDimensions: naDims,
    missingEvidenceDimensions: missingEvidence,
    feasibility: normalizeFeasibility(fixture.feasibility, lang),
    formats: rankFormats(fixture.formats, lang),
    limitations: (fixture.limitations ?? []).map(text => pickLang(text, lang)),
    problems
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
      ? `${view.missingEvidenceDimensions.length} 项缺少原文依据`
      : `${view.missingEvidenceDimensions.length} item(s) missing source evidence`);
  }
  if (view.evidenceStatus !== 'complete') {
    parts.push(zh ? `证据状态：${view.evidenceBadge.zh}` : `Evidence: ${view.evidenceBadge.en}`);
  }
  return parts.join(' · ');
}
