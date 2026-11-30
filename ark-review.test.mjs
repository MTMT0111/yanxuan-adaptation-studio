import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewPromptWithArk, reviewPromptWithModel, reviewProviderSettings, reviewProviderStatus } from './ark-review.mjs';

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

test('DeepSeek uses its own server key and model, and exposes only public configuration', async () => {
  const settings = reviewProviderSettings({ DEEPSEEK_API_KEY: 'test-only-deepseek' });
  assert.equal(settings.deepseek.model, 'deepseek-flash');
  assert.equal(reviewProviderStatus('ark', settings.ark).configured, false);
  const view = reviewProviderStatus('deepseek', settings.deepseek);
  assert.equal(view.configured, true);
  assert(!JSON.stringify(view).includes(settings.deepseek.apiKey));
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    const result = await reviewPromptWithModel('deepseek', input, { ...settings.deepseek, model, fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.deepseek.com/chat/completions');
      assert.equal(init.headers.Authorization, 'Bearer test-only-deepseek');
      assert.equal(init.redirect, 'error');
      const request = JSON.parse(init.body);
      assert.equal(request.model, model);
      assert.deepEqual(request.thinking, { type: 'disabled' });
      assert.deepEqual(JSON.parse(request.messages[1].content), { ...input, mode: '真人短剧拍摄', goal: '' });
      return responseWith(JSON.stringify(revision));
    } });
    assert.deepEqual(result, { ...revision, provider: 'DeepSeek' });
  }
});

test('unknown services, unconfigured keys, model overrides and unsupported ids never send manuscript data', async () => {
  const fetchImpl = () => assert.fail('unexpected request');
  assert.throws(() => reviewProviderStatus('__proto__', {}), { code: 'UNKNOWN_MODEL_PROVIDER' });
  assert.equal(reviewProviderStatus('deepseek', { apiKey:'test', model: 'other' }).configured, false);
  for (const settings of [{ apiKey: 'test', model: 'other' }, { apiKey: '', model: 'deepseek-flash' }]) {
    await assert.rejects(reviewPromptWithModel('deepseek', input, { ...settings, fetchImpl }), { code: 'DEEPSEEK_NOT_CONFIGURED' });
  }
  await assert.rejects(reviewPromptWithModel('deepseek', { ...input, model: 'deepseek-v4-pro' },
    { apiKey: 'test', model: 'deepseek-flash', fetchImpl }), { code: 'DEEPSEEK_INVALID_INPUT' });
});

test('DeepSeek distinguishes blocked quota, authorization, truncated and blank JSON output', async () => {
  const settings = { ...options, model: 'deepseek-flash' };
  for (const status of [402, 429, 401]) {
    await assert.rejects(reviewPromptWithModel('deepseek', input, { ...settings, fetchImpl: async () => new Response('', { status }) }),
      { code: status === 401 ? 'DEEPSEEK_ACCESS_DENIED' : 'DEEPSEEK_LIMITED' });
  }
  for (const response of [responseWith('    '), responseWith(JSON.stringify(revision), 'length')]) {
    await assert.rejects(reviewPromptWithModel('deepseek', input, { ...settings, fetchImpl: async () => response }), { code: 'DEEPSEEK_INVALID_RESULT' });
  }
});
