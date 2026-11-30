import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewPromptWithArk } from './ark-review.mjs';

const input = { source: '她把票根放在桌上。', prompt: '两人面对面坐着。', mode: 'live' };
const options = { apiKey: 'test-only-server-secret', model: 'configured-endpoint' };
const revision = { revision: '桌上留出票根的位置，角色的手先入画。', notes: ['把道具及动作落在同一镜头。'] };
function responseWith(content, finish_reason = 'stop') {
  return Response.json({ choices: [{ finish_reason, message: { content } }] });
}

test('sends only the selected fields to the fixed Ark endpoint and returns a typed proposal', async () => {
  let seen;
  const result = await reviewPromptWithArk(input, { ...options, fetchImpl: async (url, init) => {
    seen = { url, init, data: JSON.parse(init.body) };
    return responseWith(JSON.stringify(revision));
  } });
  assert.equal(seen.url, 'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
  assert.equal(seen.init.headers.Authorization, 'Bearer ' + options.apiKey);
  assert.equal(seen.init.redirect, 'error');
  assert.equal(seen.data.model, options.model);
  assert.equal(seen.data.response_format.type, 'json_object');
  assert.deepEqual(JSON.parse(seen.data.messages[1].content), { ...input, mode: '真人短剧拍摄', goal: '' });
  assert.ok(!seen.init.body.includes(options.apiKey));
  assert.deepEqual(result, { ...revision, provider: '火山方舟' });
});

test('invalid input and missing settings have no outbound effects', async () => {
  const noFetch = () => assert.fail('should not call provider');
  for (const body of [null, [], { ...input, source: '  ' }, { ...input, prompt: 'a'.repeat(10001) },
    { ...input, source: '🎞'.repeat(3001) }, { ...input, goal: 'a'.repeat(1001) }, { ...input, mode: 'constructor' },
    { ...input, goal: 7 }, { ...input, endpoint: 'https://invalid.test' }]) {
    await assert.rejects(reviewPromptWithArk(body, { ...options, fetchImpl: noFetch }), { code: 'ARK_INVALID_INPUT', status: 400 });
  }
  await assert.rejects(reviewPromptWithArk(input, { ...options, model: ' ', fetchImpl: noFetch }), { code: 'ARK_NOT_CONFIGURED', status: 503 });
});

test('upstream failures are sanitized', async () => {
  for (const [status, code] of [[401, 'ARK_ACCESS_DENIED'], [429, 'ARK_LIMITED'], [500, 'ARK_UNAVAILABLE']]) {
    await assert.rejects(reviewPromptWithArk(input, { ...options, fetchImpl: async () => new Response(options.apiKey, { status }) }),
      error => error.code === code && !error.message.includes(options.apiKey));
  }
  await assert.rejects(reviewPromptWithArk(input, { ...options, fetchImpl: async () => { throw Error(options.apiKey); } }),
    error => error.code === 'ARK_UNAVAILABLE' && !error.message.includes(options.apiKey));
});

test('rejects partial, malformed, unexpected or credential-bearing model replies', async () => {
  for (const reply of [responseWith('{'), responseWith(JSON.stringify(revision), 'length'),
    responseWith(JSON.stringify({ ...revision, suggestedUrl: 'x' })), responseWith(JSON.stringify({ ...revision, notes: [] })),
    responseWith(JSON.stringify({ ...revision, revision: options.apiKey })), new Response('bad envelope')]) {
    await assert.rejects(reviewPromptWithArk(input, { ...options, fetchImpl: async () => reply }), { code: 'ARK_INVALID_RESULT' });
  }
});

test('keeps deadline while waiting for the response body', async t => {
  const controller = new AbortController();
  t.mock.method(AbortSignal, 'timeout', ms => { assert.equal(ms, 25_000); return controller.signal; });
  const fetchImpl = async (_url, { signal }) => ({
    ok: true, json: async () => {
      controller.abort();
      signal.throwIfAborted();
    },
  });
  await assert.rejects(reviewPromptWithArk(input, { ...options, fetchImpl }), { code: 'ARK_TIMEOUT', status: 504 });
});
