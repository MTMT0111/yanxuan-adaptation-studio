import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSupport, supportLinks, supportSuggestions, supportTopics } from './kanshan-guide.mjs';

test('all displayed quick questions route to their own bilingual answers', () => {
  for (const [topic, { question }] of Object.entries(supportTopics)) {
    for (const prompt of question ?? []) assert.equal(resolveSupport(prompt), topic, prompt);
  }
});

test('specific requests take priority over broader manuscript and delivery terms', () => {
  for (const [prompt, topic] of [
    ['同一个投稿编号，怎么追加章节？', 'supplement'],
    ['投稿包怎么导入？', 'screening'],
    ['我想查投稿进度', 'status'],
    ['怎么把英文简报送审？', 'brief'],
    ['英文简报发出后去哪里写反馈？', 'feedback'],
    ['How do I record delivery of the English brief?', 'feedback'],
    ['墨西哥西语怎么在 TikTok 做本地化试投？', 'overseas'],
    ['Can I speak to someone? I need human support.', 'human'],
  ]) assert.equal(resolveSupport(prompt), topic, prompt);
});

test('a follow-up uses the conversation while a question about this page uses the current pane', () => {
  assert.equal(resolveSupport('那，下一步怎么做？', { pane: 'exchange', previous: 'supplement' }), 'scenes');
  assert.equal(resolveSupport("What's next?", { pane: 'cooperation', previous: 'brief' }), 'feedback');
  assert.equal(resolveSupport('这里怎么用？', { pane: 'screening', previous: 'intake' }), 'screening');
  assert.equal(resolveSupport('下一步', { pane: 'decisions' }), 'feedback');
  assert.deepEqual(supportSuggestions('author-intake'), ['intake', 'public', 'screening']);
});

test('unsupported requests give guidance without adding a destination or claiming a status', () => {
  assert.equal(resolveSupport('请帮我查一下今年会下多大的雪', { previous: 'feedback' }), 'unknown');
  assert.deepEqual(supportLinks('unknown'), []);
  assert.deepEqual(supportLinks('brief').map(([route]) => route), ['#cooperation', '#decisions']);
  assert.deepEqual(supportLinks('overseas').map(([route]) => route), ['#global-desk', '#cooperation']);
});
