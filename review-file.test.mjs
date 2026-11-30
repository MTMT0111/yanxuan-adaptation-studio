import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeReviewFile, readReviewFile, MAX_REVIEW_FILE_BYTES } from './review-file.mjs';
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
  assert.equal(file.fingerprint, createHash('sha256').update(text).digest('hex'));
  const raw = JSON.stringify(file);
  for (const privateText of [first.trim(), '同名章', '坏掉的灯', picked.shots[0], '收银台']) {
    assert.ok(!raw.includes(privateText));
  }
  assert.deepEqual(await readReviewFile('\uFEFF' + raw, text, chapters), notes);
  const altered = text.replace('监控', '门外');
  await assert.rejects(readReviewFile(raw, altered, chapters), /原稿版本不匹配/);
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
