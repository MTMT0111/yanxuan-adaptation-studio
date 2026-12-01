import { validateSavedChapterReview } from './chapter-review.mjs';
import { listDirections, suggestDirections } from './style-directions.mjs';

export const MAX_REVIEW_FILE_BYTES = 8 * 1024 * 1024;
export const assessmentLabels = Object.freeze({
  pilot: '建议试改',
  revise: '补证后复审',
  hold: '暂缓开发',
});
const format = 'story-adaptation-review';
const encoder = new TextEncoder();
const verdicts = new Set(['', 'keep', 'rewrite', 'recheck']);
const directionIds = new Set(listDirections().map(direction => direction.id));

async function fingerprint(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function fields(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key));
}

function scopes(text, chapters) {
  const result = new Map([[null, { start: 0, end: text.length }]]);
  for (const chapter of chapters) result.set(chapter.id, chapter);
  return result;
}

function checkNote(id, verdict, text, direction, assessment, annotations = [], modelReview = null) {
  if (!verdicts.has(verdict) || typeof text !== 'string' || text.length > 500
    || (id === null && (verdict || text)) || (!verdict && !text.trim() && !direction && !assessment && !annotations.length && !modelReview)) {
    throw new Error('续审文件中的人工结论或批注无效。');
  }
}

function checkAnnotations(items, chapterId, scope) {
  if (!Array.isArray(items) || items.length > 100 || (chapterId === null && items.length)) throw new Error('逐条批注数量或所属章节无效。');
  const keys = new Set();
  return items.map(item => {
    if (!fields(item, ['key', 'start', 'end', 'title', 'judgment', 'status', 'comment'])
      || typeof item.key !== 'string' || !item.key || item.key.length > 120 || keys.has(item.key)
      || !Number.isInteger(item.start) || !Number.isInteger(item.end)
      || item.start < scope.start || item.end > scope.end || item.start >= item.end
      || typeof item.title !== 'string' || item.title.length > 200
      || typeof item.judgment !== 'string' || item.judgment.length > 4000
      || !['', 'accepted', 'revised', 'rejected'].includes(item.status)
      || typeof item.comment !== 'string' || item.comment.length > 800
      || (!item.status && !item.comment.trim())) throw new Error('逐条批注内容、原文范围或处理状态无效。');
    keys.add(item.key);
    return {...item};
  });
}

function checkAssessment(value, chapterId, byId) {
  if (chapterId !== null || !fields(value, ['decision', 'chapterId', 'reason', 'uncertainty'])) {
    throw new Error('续审文件中的全稿审阅格式无效。');
  }
  const { decision, chapterId: evidenceChapter, reason, uncertainty } = value;
  if (typeof decision !== 'string' || (decision && !Object.hasOwn(assessmentLabels, decision))
    || typeof evidenceChapter !== 'string' || (evidenceChapter && !byId.has(evidenceChapter))
    || typeof reason !== 'string' || reason.length > 800
    || typeof uncertainty !== 'string' || uncertainty.length > 400
    || !(decision || evidenceChapter || reason.trim() || uncertainty.trim())) {
    throw new Error('续审文件中的全稿结论、依据章节或审阅内容无效。');
  }
  return { decision, chapterId: evidenceChapter, reason, uncertainty };
}

function checkDirection(item, scope) {
  if (!fields(item, ['id', 'start', 'end']) || !directionIds.has(item.id)
    || !Number.isInteger(item.start) || !Number.isInteger(item.end)
    || item.start < scope.start || item.start >= item.end || item.end > scope.end) {
    throw new Error('续审文件中的艺术方向或选段位置无效。');
  }
}

export async function makeReviewFile(text, chapters, notes) {
  if (!notes.size) throw new Error('当前稿件还没有可保存的审阅记录。');
  const byId = scopes(text, chapters);
  const entries = [];
  let version = 1;
  for (const [chapterId, note] of notes) {
    const scope = byId.get(chapterId);
    if (!scope) throw new Error('审阅记录与当前章节目录不匹配。');
    const verdict = note.verdict ?? '';
    const comment = note.text ?? '';
    let direction = null;
    if (note.direction) {
      const { id, sourceStart, sourceEnd } = note.direction;
      const useScope = sourceStart === undefined && sourceEnd === undefined;
      direction = { id, start: useScope ? scope.start : sourceStart, end: useScope ? scope.end : sourceEnd };
      checkDirection(direction, scope);
    }
    const assessment = note.assessment === undefined ? undefined : checkAssessment(note.assessment, chapterId, byId);
    const annotations = checkAnnotations(note.annotations ?? [], chapterId, scope);
    const modelReview = note.modelReview ? await validateSavedChapterReview(note.modelReview, text, scope) : null;
    if (modelReview && chapterId === null) throw new Error('模型审阅必须属于一个章节。');
    checkNote(chapterId, verdict, comment, direction, assessment, annotations, modelReview);
    const entry = { chapterId, start: scope.start, end: scope.end, verdict, text: comment, direction };
    if (assessment) {
      entry.assessment = assessment;
      version = Math.max(version, 2);
    }
    if (annotations.length) { entry.annotations = annotations; version = Math.max(version, 3); }
    if (modelReview) { entry.modelReview = modelReview; version = 4; }
    entries.push(entry);
  }
  return { format, version, length: text.length, fingerprint: await fingerprint(text), entries };
}

export async function readReviewFile(raw, text, chapters) {
  if (typeof raw !== 'string' || raw.length > MAX_REVIEW_FILE_BYTES || encoder.encode(raw).length > MAX_REVIEW_FILE_BYTES) {
    throw new Error('续审文件超过 8 MiB，无法读取。');
  }
  let file;
  try {
    file = JSON.parse(raw.replace(/^\uFEFF/u, ''));
  } catch {
    throw new Error('无法解析续审文件，请检查文件是否完整。');
  }
  if (!file || file.format !== format || ![1, 2, 3, 4].includes(file.version)) throw new Error('不支持此续审文件格式或版本。');
  if (!fields(file, ['format', 'version', 'length', 'fingerprint', 'entries'])
    || !Number.isSafeInteger(file.length) || typeof file.fingerprint !== 'string' || !/^[a-f0-9]{64}$/u.test(file.fingerprint)
    || !Array.isArray(file.entries) || !file.entries.length) {
    throw new Error('续审文件缺少有效的稿件指纹或审阅记录。');
  }
  if (file.length !== text.length || file.fingerprint !== await fingerprint(text)) {
    throw new Error('原稿版本不匹配，请先打开导出时使用的原稿并完成诊断。');
  }
  const byId = scopes(text, chapters);
  if (file.entries.length > byId.size) throw new Error('续审记录数量超过当前稿件范围。');
  const restored = new Map();
  for (const entry of file.entries) {
    const keys = ['chapterId', 'start', 'end', 'verdict', 'text', 'direction'];
    if (file.version >= 2 && entry && Object.hasOwn(entry, 'assessment')) keys.push('assessment');
    if (file.version >= 3 && entry && Object.hasOwn(entry, 'annotations')) keys.push('annotations');
    if (file.version >= 4 && entry && Object.hasOwn(entry, 'modelReview')) keys.push('modelReview');
    if (!fields(entry, keys)) {
      throw new Error('续审文件中的记录格式无效。');
    }
    const { chapterId, start, end, verdict, text: comment, direction } = entry;
    const scope = byId.get(chapterId);
    if (!scope || start !== scope.start || end !== scope.end || restored.has(chapterId)) {
      throw new Error('续审记录与章节位置不匹配，或包含重复章节。');
    }
    const assessment = Object.hasOwn(entry, 'assessment') ? checkAssessment(entry.assessment, chapterId, byId) : undefined;
    const annotations = checkAnnotations(entry.annotations ?? [], chapterId, scope);
    const modelReview = entry.modelReview ? await validateSavedChapterReview(entry.modelReview, text, scope) : null;
    if (modelReview && chapterId === null) throw new Error('模型审阅必须属于一个章节。');
    checkNote(chapterId, verdict, comment, direction, assessment, annotations, modelReview);
    const note = { verdict, text: comment };
    if (modelReview) note.modelReview = modelReview;
    if (annotations.length) note.annotations = annotations;
    if (assessment) note.assessment = assessment;
    if (direction !== null) {
      checkDirection(direction, scope);
      const excerpt = text.slice(direction.start, direction.end);
      const choice = suggestDirections(excerpt).find(item => item.id === direction.id);
      note.direction = { ...choice, sourceStart: direction.start, sourceEnd: direction.end };
    }
    restored.set(chapterId, note);
  }
  if (file.version === 2 && !restored.get(null)?.assessment) throw new Error('续审文件缺少全稿审阅记录。');
  return restored;
}
