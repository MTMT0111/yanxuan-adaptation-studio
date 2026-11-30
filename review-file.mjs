import { listDirections, suggestDirections } from './style-directions.mjs';

export const MAX_REVIEW_FILE_BYTES = 8 * 1024 * 1024;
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

function checkNote(id, verdict, text, direction) {
  if (!verdicts.has(verdict) || typeof text !== 'string' || text.length > 500
    || (id === null && (verdict || text)) || (!verdict && !text.trim() && !direction)) {
    throw new Error('续审文件中的人工结论或批注无效。');
  }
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
    checkNote(chapterId, verdict, comment, direction);
    entries.push({ chapterId, start: scope.start, end: scope.end, verdict, text: comment, direction });
  }
  return { format, version: 1, length: text.length, fingerprint: await fingerprint(text), entries };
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
  if (!file || file.format !== format || file.version !== 1) throw new Error('不支持此续审文件格式或版本。');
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
    if (!fields(entry, ['chapterId', 'start', 'end', 'verdict', 'text', 'direction'])) {
      throw new Error('续审文件中的记录格式无效。');
    }
    const { chapterId, start, end, verdict, text: comment, direction } = entry;
    const scope = byId.get(chapterId);
    if (!scope || start !== scope.start || end !== scope.end || restored.has(chapterId)) {
      throw new Error('续审记录与章节位置不匹配，或包含重复章节。');
    }
    checkNote(chapterId, verdict, comment, direction);
    const note = { verdict, text: comment };
    if (direction !== null) {
      checkDirection(direction, scope);
      const excerpt = text.slice(direction.start, direction.end);
      const choice = suggestDirections(excerpt).find(item => item.id === direction.id);
      note.direction = { ...choice, sourceStart: direction.start, sourceEnd: direction.end };
    }
    restored.set(chapterId, note);
  }
  return restored;
}
