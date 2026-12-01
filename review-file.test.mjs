import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { assessmentLabels, makeReviewFile, readReviewFile, MAX_REVIEW_FILE_BYTES } from './review-file.mjs';
import { suggestDirections } from './style-directions.mjs';

const first = '第一章　同名章\n监控里的人穿过走廊。\n没有人找到那盏坏掉的灯。\n';
const second = '第二章　同名章\n清晨的工地里，她在收银台旁交接班。🎬';
const text = first + second;
const chapters = [
  { id: 'chapter-1', title: '同名章', start: 0, end: first.length },
  { id: 'chapter-2', title: '同名章', start: first.length, end: text.length },
];
const start = text.indexOf('没有人');
const end = text.indexOf('。', start) + 1;
const picked = suggestDirections(text.slice(start, end)).find(item => item.id === 'suspense-cold');
const direction = { ...picked, sourceStart: start, sourceEnd: end };
const notes = new Map([
  ['chapter-1', { verdict: 'rewrite', text: '先用小景别。', direction }],
  ['chapter-2', { verdict: 'keep', text: '保留场面。' }],
]);

test('binds independent reviews and a selected-passage direction to the exact UTF-8 manuscript', async () => {
  const file = await makeReviewFile(text, chapters, notes);
  assert.equal(file.version, 1);
  assert.equal(file.fingerprint, createHash('sha256').update(text).digest('hex'));
  const raw = JSON.stringify(file);
  for (const privateText of [first.trim(), '同名章', '坏掉的灯', picked.shots[0], '收银台']) {
    assert.ok(!raw.includes(privateText));
  }
  assert.deepEqual(await readReviewFile('\uFEFF' + raw, text, chapters), notes);
  const altered = text.replace('监控', '门外');
  await assert.rejects(readReviewFile(raw, altered, chapters), /原稿版本不匹配/);
});

test('saves incomplete and complete manuscript assessments in version 2 alongside chapter notes', async () => {
  assert.equal(assessmentLabels.pilot, '建议试改');
  const empty = { decision: '', chapterId: '', reason: '', uncertainty: '' };
  const edits = [
    { chapterId: 'chapter-2' },
    { uncertainty: '结尾是否留有续集空间？' },
    { decision: 'pilot', chapterId: 'chapter-1', reason: '保留拒签动作。', uncertainty: '确认披露权。' },
  ];
  for (const edit of edits) {
    const assessment = { ...empty, ...edit };
    const file = await makeReviewFile(text, chapters, new Map([...notes, [null, { assessment }]]));
    assert.equal(file.version, 2);
    assert.deepEqual(file.entries.at(-1).assessment, assessment);
    const restored = await readReviewFile(JSON.stringify(file), text, chapters);
    assert.deepEqual(restored, new Map([...notes, [null, { verdict: '', text: '', assessment }]]));
    await assert.rejects(readReviewFile(JSON.stringify(file), text.replace('监控', '门外'), chapters), /原稿版本不匹配/);
  }
});

test('rejects malformed assessments, unknown chapters and hidden permission data in either format', async () => {
  const assessment = { decision: 'revise', chapterId: 'chapter-1', reason: '', uncertainty: '待核对。' };
  const file = await makeReviewFile(text, chapters, new Map([...notes, [null, { assessment }]]));
  const invalid = [
    f => { f.version = 1; },
    f => { f.entries[0].assessment = f.entries[2].assessment; },
    f => { f.entries[2].assessment.decision = '__proto__'; },
    f => { f.entries[2].assessment.chapterId = 'missing'; },
    f => { f.entries[2].assessment.reason = '字'.repeat(801); },
    f => { f.entries[2].assessment.uncertainty = '字'.repeat(401); },
    f => { f.entries[2].assessment.rights = 'approved'; },
    f => { f.entries[2].assessment = { decision: '', chapterId: '', reason: ' ', uncertainty: '' }; },
    f => { delete f.entries[2].assessment; f.entries.pop(); },
  ];
  for (const mutate of invalid) {
    const damaged = structuredClone(file);
    mutate(damaged);
    await assert.rejects(readReviewFile(JSON.stringify(damaged), text, chapters));
  }
  await assert.rejects(makeReviewFile(text, chapters, new Map([['chapter-1', { assessment }]])), /全稿审阅格式/);
});

test('round-trips a manuscript direction and chapter verdicts without requiring source spans from older callers', async () => {
  const whole = suggestDirections(text)[0];
  const file = await makeReviewFile(text, chapters, new Map([
    [null, { direction: whole }],
    ['chapter-1', { verdict: 'recheck' }],
  ]));
  const result = await readReviewFile(JSON.stringify(file), text, chapters);
  assert.deepEqual(result.get(null).direction, { ...whole, sourceStart: 0, sourceEnd: text.length });
  assert.deepEqual(result.get('chapter-1'), { verdict: 'recheck', text: '' });
});

test('validates all records including final entry, rejecting duplicates, wrong ranges, unsupported data and empty reviews', async () => {
  const file = await makeReviewFile(text, chapters, notes);
  const invalid = [
    f => { f.entries[1] = f.entries[0]; },
    f => { f.entries[1].chapterId = 'unknown'; },
    f => { f.entries[0].start++; },
    f => { f.entries[0].direction.end = text.length; },
    f => { f.entries[0].direction.start = 1.1; },
    f => { f.entries[0].direction.id = '__proto__'; },
    f => { f.entries[0].text = '字'.repeat(501); },
    f => { f.entries[0].verdict = 'approve'; },
    f => { f.entries[1].rights = 'approved'; },
    f => { f.entries = []; },
    f => { f.version = 2; },
    f => { f.fingerprint = 'none'; },
  ];
  for (const mutate of invalid) {
    const copy = structuredClone(file);
    mutate(copy);
    await assert.rejects(readReviewFile(JSON.stringify(copy), text, chapters));
  }
  await assert.rejects(makeReviewFile(text, chapters, new Map()), /没有/);
  await assert.rejects(readReviewFile('{"version":', text, chapters), /解析/);
  await assert.rejects(readReviewFile('字'.repeat(Math.ceil(MAX_REVIEW_FILE_BYTES / 3)), text, chapters), /8 MiB/);
  await assert.rejects(readReviewFile(JSON.stringify(file), text, [{ ...chapters[0], end: first.length - 1 }, chapters[1]]), /章节位置/);
});

test('version 3 preserves individual editorial decisions alongside chapter notes and assessments', async () => {
  const annotation = {key:'chapter-plot:0',start,end:first.length,title:'冲突线索',judgment:'建议复核动机',status:'revised',comment:'先明确谁承担责任。'};
  const notes = new Map([
    ['chapter-1',{verdict:'keep',text:'保留证物',annotations:[annotation]}],
    [null,{assessment:{decision:'pilot',chapterId:'chapter-1',reason:'先看证物能否读懂',uncertainty:'待看片'}}],
  ]);
  const file = await makeReviewFile(text,chapters,notes);
  assert.equal(file.version,3);
  const restored=await readReviewFile(JSON.stringify(file),text,chapters);
  assert.deepEqual(restored.get('chapter-1').annotations,[annotation]);
  assert.equal(restored.get(null).assessment.decision,'pilot');
  await assert.rejects(readReviewFile(JSON.stringify(file),text.replace('监控','录像'),chapters),/版本不匹配/);
});

test('individual decisions reject cross-chapter spans, duplicate keys, invalid status and oversized comments', async () => {
  const item={key:'chapter-plot:0',start,end:first.length,title:'线索',judgment:'复核',status:'rejected',comment:'依据不足'};
  const base=await makeReviewFile(text,chapters,new Map([['chapter-1',{annotations:[item]}]]));
  for(const patch of [{end:text.length},{start:-1},{status:'approved-by-producer'},{comment:'字'.repeat(801)},{extra:'hidden'}]) {
    const file=structuredClone(base);Object.assign(file.entries[0].annotations[0],patch);
    await assert.rejects(readReviewFile(JSON.stringify(file),text,chapters),/批注/);
  }
  const duplicate=structuredClone(base);duplicate.entries[0].annotations.push(item);
  await assert.rejects(readReviewFile(JSON.stringify(duplicate),text,chapters),/批注/);
});
