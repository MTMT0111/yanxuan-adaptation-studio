import assert from 'node:assert/strict';
import test from 'node:test';
import { arkBody, chapterPassages, example, inspectPrompt, modes, revisePrompt } from './prompt-revision.mjs';

test('revisions preserve explicit directions, identify the source, and are stable on a second pass', () => {
  for (const mode of Object.keys(modes)) {
    const draft = '只拍手部，禁止配乐。相机固定在柜台上。';
    const revised = revisePrompt({ ...example, draft, mode });
    assert.ok(revised.text.startsWith(draft));
    assert.ok(revised.text.includes('林禾在停运的候车室里捡起一张车票。'));
    assert.ok(revised.text.includes(example.goal));
    assert.equal(inspectPrompt(revised.text, example.source, mode).filter(x => x.present).length, 6);
    assert.deepEqual(revisePrompt({ ...example, draft: revised.text, mode }).changes, []);
  }
});

test('clarifies vague words and preserves subsequent manual edits', () => {
  const initial = revisePrompt({ ...example, mode: 'synthetic' });
  assert.ok(initial.changes.some(row => row.label === '落实「气氛紧张」'));
  const manual = initial.text.replace('自然光', '冷白顶灯');
  assert.equal(revisePrompt({ ...example, draft: manual, mode: 'synthetic' }).text, manual);
});

test('exports only the edited prompt, explicit unique aspect and user model', () => {
  assert.deepEqual(arkBody('ep-mine', '我改过的文本 9：16'), { model: 'ep-mine', content: [{ type: 'text', text: '我改过的文本 9：16' }], ratio: '9:16' });
  assert.deepEqual(arkBody('ep-mine', '二维手绘').content, [{ type: 'text', text: '二维手绘' }]);
  const landscape = revisePrompt({ ...example, draft: '导演指定横幅 16:9，固定镜头。', mode: 'synthetic' });
  assert.equal(arkBody('ep-mine', landscape.text).ratio, '16:9');
  assert.throws(() => arkBody('ep-mine', '9:16 和 16:9'));
  assert.throws(() => arkBody('', '9:16'));
});

test('chapter selector skips headings and splits oversized paragraphs on Unicode boundaries', () => {
  const long = '灯😀'.repeat(500);
  const parts = chapterPassages('第一章 夜行\n\n' + long + '\n下一幕。');
  assert.equal(parts.slice(0,2).join(''), long);
  assert.equal(parts.at(-1), '下一幕。');
});
