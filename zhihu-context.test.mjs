import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentError, buildSources, queryZhihu, sourceUrl, validateFindings } from './zhihu-context.mjs';

const topic = '悬疑短剧';
const secret = 'test-only-access-secret';
const searchEndpoint = 'https://developer.zhihu.com/api/v1/content/zhihu_search';
const chatEndpoint = 'https://developer.zhihu.com/v1/chat/completions';
const searchItems = [
  {
    Title: '微短剧的<em>开篇</em>设计',
    ContentText: '短剧的开场应在观众离开之前展示人物当下要解决的  具体难题。\n可以让场景中的动作和对白一起提供线索。',
    Url: 'https://www.zhihu.com/question/123456/answer/765432?utm_source=openapi_platform',
    AuthorName: '编剧一',
  },
  {
    Title: '微短剧的情绪变化',
    ContentText: '情绪变化往往由看得见的具体行为触发，例如主人公当面改变原来的决定。',
    Url: 'https://zhuanlan.zhihu.com/p/765432198',
    AuthorName: '编剧二',
  },
];
const firstQuote = '短剧的开场应在观众离开之前展示人物当下要解决的 具体难题。';
const secondQuote = searchItems[1].ContentText;
const unrelatedLinks = [
  'https://zhuanlan.zhihu.com/p/672897342',
  'https://zhuanlan.zhihu.com/p/701562389',
];

function searchResponse(items = searchItems) {
  return Response.json({ Code: 0, Data: { Items: items } });
}

function chatResponse(content, finishReason = 'stop') {
  return Response.json({
    model: 'zhida-agent',
    choices: [{ message: { content }, finish_reason: finishReason }],
  });
}

function mockFetch(...responses) {
  const calls = [];
  return {
    calls,
    fetchImpl: async (input, options) => {
      const response = responses[calls.length];
      calls.push({ url: new URL(input), options });
      assert.ok(response, `unexpected fetch to ${input}`);
      return response;
    },
  };
}

function answerWith(findings) {
  return JSON.stringify({ findings });
}

test('only accepts direct HTTPS Zhihu articles and questions as source URLs', () => {
  assert.equal(sourceUrl(searchItems[0].Url), searchItems[0].Url);
  assert.equal(sourceUrl(searchItems[1].Url), searchItems[1].Url);
  for (const url of [
    'http://www.zhihu.com/question/123456',
    'javascript:alert(1)',
    'https://zhuanlan.zhihu.com.example.com/p/765432198',
    'https://example.com/p/765432198',
    'https://www.zhihu.com/signin?next=https://example.com',
    'https://link.zhihu.com/?target=https://example.com',
    'https://example.com@www.zhihu.com/question/123456',
  ]) {
    assert.equal(sourceUrl(url), null, url);
  }
});

test('normalizes official search snippets and deduplicates host and path', () => {
  const [first] = buildSources([
    ...searchItems,
    { ...searchItems[0], Url: searchItems[0].Url.replace('openapi_platform', 'duplicate') },
    { ...searchItems[0], Url: 'https://example.com/question/123456' },
  ]);
  assert.equal(first.title, '微短剧的开篇设计');
  assert.equal(first.snippet, `${firstQuote} 可以让场景中的动作和对白一起提供线索。`);
  assert.equal(first.author, searchItems[0].AuthorName);
  assert.equal(first.url, searchItems[0].Url);
  assert.equal(buildSources([
    ...searchItems,
    { ...searchItems[0], Url: searchItems[0].Url.replace('openapi_platform', 'duplicate') },
  ]).length, 2);
});

test('validates exact quotes against their own sources and removes duplicate evidence', () => {
  const [first, second] = buildSources(searchItems);
  const valid = { sourceId: first.id, quote: firstQuote };
  const validSecond = { sourceId: second.id, quote: secondQuote };
  const body = answerWith([
    { sourceId: first.id, quote: secondQuote },
    { sourceId: 'unrecognized-source', quote: firstQuote },
    { sourceId: first.id, quote: firstQuote.replace('离开', '走开') },
    { sourceId: first.id, quote: '展示人物' },
    valid,
    valid,
    validSecond,
  ]);

  assert.deepEqual(validateFindings(body, [first, second]), [valid, validSecond]);
  const fence = '```';
  assert.deepEqual(validateFindings(`${fence}json\n${body}\n${fence}`, [first, second]), [valid, validSecond]);
  assert.deepEqual(validateFindings(`结果如下\n${body}`, [first, second]), []);
});

test('limits validated evidence to three sources and 20 through 400 characters', () => {
  const snippets = [19, 20, 400, 401, 21, 22].map((length) => '剧'.repeat(length));
  const sources = buildSources(snippets.map((snippet, index) => ({
    Title: `样例${index + 1}`,
    ContentText: snippet,
    Url: `https://zhuanlan.zhihu.com/p/${1234500 + index}`,
  })));
  const input = sources.map((source, index) => ({ sourceId: source.id, quote: snippets[index] }));
  assert.deepEqual(validateFindings(answerWith(input), sources), [input[1], input[2], input[4]]);
});

test('uses official search before the model and only publishes server-held links and verified excerpts', async () => {
  const [first, second] = buildSources(searchItems);
  const valid = { sourceId: first.id, quote: firstQuote };
  const fakeQuote = '62%的用户会在前三秒放弃观看，这是一份没有来源的统计结果。';
  const modelText = JSON.stringify({
    url: unrelatedLinks[0],
    findings: [
      { ...valid, url: unrelatedLinks[0] },
      { sourceId: first.id, quote: secondQuote, url: unrelatedLinks[0] },
      { sourceId: second.id, quote: fakeQuote, url: unrelatedLinks[1] },
    ],
  });
  const mock = mockFetch(searchResponse(), chatResponse(modelText));
  const result = await queryZhihu(topic, secret, mock);

  assert.equal(mock.calls.length, 2);
  const [search, chat] = mock.calls;
  assert.equal(search.url.origin + search.url.pathname, searchEndpoint);
  assert.ok(search.url.searchParams.get('Query')?.includes(topic));
  const count = Number(search.url.searchParams.get('Count'));
  assert.ok(count >= 1 && count <= 10);
  assert.ok(search.options.method === undefined || search.options.method === 'GET');
  assert.equal(chat.url.href, chatEndpoint);
  assert.equal(chat.options.method, 'POST');
  for (const call of mock.calls) {
    const headers = new Headers(call.options.headers);
    assert.equal(headers.get('Authorization'), `Bearer ${secret}`);
    assert.match(headers.get('X-Request-Timestamp'), /^\d{10}$/u);
  }
  const requestBody = JSON.parse(chat.options.body);
  assert.equal(requestBody.model, 'zhida-agent');
  assert.ok(requestBody.messages.some(({ content }) => content.includes(first.id) && content.includes(firstQuote)));

  assert.equal(result.status, 'quoted');
  assert.equal(result.provider, 'Zhihu');
  assert.equal(result.model, 'zhida-agent');
  assert.deepEqual(Object.keys(result).sort(), ['findings', 'model', 'notice', 'provider', 'sources', 'status']);
  assert.deepEqual(result.sources.map(({ url }) => url), searchItems.map(({ Url }) => Url));
  assert.deepEqual(result.findings, [valid]);
  const payload = JSON.stringify(result);
  for (const link of unrelatedLinks) assert.ok(!payload.includes(link));
  assert.ok(!payload.includes('62%'));
});

test('returns empty evidence and skips the model when search has no usable results', async (t) => {
  for (const items of [[], [{ ...searchItems[0], Url: 'https://example.com/unsupported' }]]) {
    await t.test(items.length ? 'all results fail URL validation' : 'official results are empty', async () => {
      const mock = mockFetch(searchResponse(items));
      const result = await queryZhihu(topic, secret, mock);
      assert.equal(mock.calls.length, 1);
      assert.equal(result.status, 'no_sources');
      assert.deepEqual(result.sources, []);
      assert.deepEqual(result.findings, []);
      assert.ok(result.notice);
    });
  }
});

test('fails closed on search business and HTTP errors without calling the model', async (t) => {
  for (const [name, response, expectedCode] of [
    ['nonzero business code in HTTP 200', Response.json({ Code: 20001, Data: { Items: searchItems } }), 'AUTH_INVALID'],
    ['HTTP 503 with a non-JSON body', new Response('unavailable', { status: 503 }), 'UPSTREAM_ERROR'],
  ]) {
    await t.test(name, async () => {
      const mock = mockFetch(response);
      await assert.rejects(queryZhihu(topic, secret, mock), (error) => {
        assert.ok(error instanceof AgentError);
        assert.equal(error.code, expectedCode);
        return true;
      });
      assert.equal(mock.calls.length, 1);
    });
  }
});

test('keeps official sources when the model output cannot be used', async (t) => {
  const [first] = buildSources(searchItems);
  const seeminglyValidAnswer = answerWith([{ sourceId: first.id, quote: firstQuote }]);
  for (const [name, response] of [
    ['truncated model response even when the JSON can be parsed', chatResponse(seeminglyValidAnswer, 'length')],
    ['model reports a finish error', chatResponse(seeminglyValidAnswer, 'error')],
    ['model response includes arbitrary prose or links', chatResponse(`62%的用户这样做。${unrelatedLinks[0]}`)],
    ['model HTTP 429', Response.json({ error: { code: 'rate_limited' } }, { status: 429 })],
  ]) {
    await t.test(name, async () => {
      const mock = mockFetch(searchResponse(), response);
      const result = await queryZhihu(topic, secret, mock);
      assert.equal(mock.calls.length, 2);
      assert.equal(result.status, 'search_only');
      assert.deepEqual(result.sources.map(({ url }) => url), searchItems.map(({ Url }) => Url));
      assert.deepEqual(result.findings, []);
      assert.ok(result.notice);
      assert.ok(!JSON.stringify(result).includes(unrelatedLinks[0]));
    });
  }
});
