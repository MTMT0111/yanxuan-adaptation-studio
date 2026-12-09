import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createZhihuOAuth } from './zhihu-oauth-server.mjs';

const service = 'https://studio-test.example';
const pages = 'https://mtmt0111.github.io/yanxuan-adaptation-studio/';
const api = `${service}/api/zhihu-oauth`;
const timestamp = Date.UTC(2026, 11, 9);
const verifier = Buffer.alloc(32, 1).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const env = {
  ZHIHU_OAUTH_ORIGIN: service,
  ZHIHU_OAUTH_APP_ID: 'test-app-id',
  ZHIHU_OAUTH_APP_KEY: 'test-app-key',
  ZHIHU_OAUTH_SESSION_SECRET: 'test-only-session-secret-at-least-32-characters',
};

function mockOAuth() {
  const calls = [];
  let now = timestamp;
  const handle = createZhihuOAuth({ env, now: () => now, async fetcher(url, options) {
    calls.push({ url: url.href, options });
    if (url.pathname === '/access_token') {
      return Response.json({ code: 20000, data: { access_token: 'test-provider-token', expires_in: 3600 } });
    }
    if (url.pathname === '/user') {
      return Response.json({ hash_id: 'test-user', fullname: '知乎测试用户', phone_no: 'test-private-data' });
    }
    throw new Error('Unexpected provider URL');
  } });
  return { handle, calls, advance: ms => { now += ms; } };
}

function startRequest(destination, proof = challenge) {
  return new Request(`${api}/start?${new URLSearchParams({ return_to: destination, challenge: proof })}`);
}

async function transaction(handle, destination = pages) {
  const response = await handle(startRequest(destination));
  assert.equal(response.status, 303);
  const authorize = new URL(response.headers.get('Location'));
  const fullCookie = response.headers.get('Set-Cookie');
  const cookie = fullCookie.split(';', 1)[0];
  return { response, authorize, fullCookie, cookie, state: authorize.searchParams.get('state') };
}

async function receive(handle, flow, parameters = { authorization_code: 'test-grant', state: flow.state }) {
  return handle(new Request(`${api}/callback?${new URLSearchParams(parameters)}`, { headers: { Cookie: flow.cookie } }));
}

function sessionRequest(payload, origin = new URL(pages).origin) {
  return new Request(`${api}/session`, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
}

test('authorizes using the Zhihu endpoints and hands a minimal session back to Pages', async () => {
  const { handle, calls } = mockOAuth();
  const destination = `${pages}index.html?lang=en#first-review`;
  const flow = await transaction(handle, destination);
  assert.equal(flow.authorize.origin, 'https://openapi.zhihu.com');
  assert.equal(flow.authorize.pathname, '/authorize');
  assert.equal(flow.authorize.searchParams.get('response_type'), 'code');
  assert.equal(flow.authorize.searchParams.get('app_id'), 'test-app-id');
  assert.equal(flow.authorize.searchParams.get('redirect_uri'), `${api}/callback`);
  assert.equal(flow.authorize.searchParams.has('app_key'), false);
  assert.match(flow.fullCookie, /^__Host-yanxuan-zhihu-oauth=/u);
  assert.match(flow.fullCookie, /HttpOnly; SameSite=Lax; Secure/u);
  assert.equal(flow.response.headers.get('Cache-Control'), 'no-store');

  const response = await receive(handle, flow);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/u);
  const location = new URL(response.headers.get('Location'));
  assert.equal(location.hash, '#first-review');
  assert.equal(location.searchParams.get('lang'), 'en');
  assert.equal(location.href.includes('test-provider-token'), false);
  assert.equal(location.href.includes('test-user'), false);
  assert.equal(location.href.includes('test-grant'), false);

  const [token, user] = calls;
  assert.equal(calls.length, 2);
  assert.equal(token.url, 'https://openapi.zhihu.com/access_token');
  assert.equal(token.options.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(token.options.redirect, 'error');
  assert.deepEqual(Object.fromEntries(token.options.body), {
    app_id: 'test-app-id', app_key: 'test-app-key', grant_type: 'authorization_code',
    redirect_uri: `${api}/callback`, code: 'test-grant',
  });
  assert.equal(user.url, 'https://openapi.zhihu.com/user');
  assert.deepEqual(user.options.headers, { Authorization: 'Bearer test-provider-token' });

  const ticket = location.searchParams.get('zhihu_oauth_ticket');
  assert.ok(ticket);
  location.searchParams.delete('zhihu_oauth_ticket');
  assert.equal(location.href, destination);

  const session = await handle(sessionRequest({ ticket, verifier }));
  assert.equal(session.status, 200);
  assert.equal(session.headers.get('Access-Control-Allow-Origin'), new URL(pages).origin);
  assert.equal(session.headers.get('Vary'), 'Origin');
  assert.deepEqual(await session.json(), { user: { name: '知乎测试用户' }, expiresAt: timestamp + 3600_000 });
});

test('rejects an unapproved destination and a malformed browser challenge', async () => {
  const { handle, calls } = mockOAuth();
  for (const destination of ['https://other.example/', `${pages}../unrelated/`, `${service}/api/token`]) {
    assert.equal((await handle(startRequest(destination))).status, 400);
  }
  assert.equal((await handle(startRequest(pages, 'bad value'))).status, 400);
  assert.equal(calls.length, 0);
});

test('fails closed for expired transactions, missing cookies and mismatched or missing state', async () => {
  const { handle, calls, advance } = mockOAuth();
  const flow = await transaction(handle, `${service}/agent.html#desk`);
  const withoutCookie = await receive(handle, { ...flow, cookie: '' });
  assert.equal(withoutCookie.status, 400);
  for (const states of [{}, { state: Buffer.alloc(32, 9).toString('base64url') }]) {
    const response = await receive(handle, flow, { authorization_code: 'test-grant', ...states });
    const location = new URL(response.headers.get('Location'));
    assert.equal(location.hash, '#desk');
    assert.equal(location.searchParams.get('zhihu_oauth_error'), 'state');
    assert.equal(response.headers.has('Set-Cookie'), false);
  }
  advance(10 * 60_000);
  assert.equal((await receive(handle, flow)).status, 400);
  assert.equal(calls.length, 0);
});

test('handles cancellation and missing code without contacting the provider', async () => {
  const { handle, calls } = mockOAuth();
  const flow = await transaction(handle);
  const denied = await receive(handle, flow, { state: flow.state, error: 'access_denied' });
  assert.equal(new URL(denied.headers.get('Location')).searchParams.get('zhihu_oauth_error'), 'denied');
  const missing = await receive(handle, flow, { state: flow.state });
  assert.equal(new URL(missing.headers.get('Location')).searchParams.get('zhihu_oauth_error'), 'callback');
  assert.equal(calls.length, 0);
});

test('restricts preflight and binds the encrypted ticket to the original origin, verifier and time', async () => {
  const { handle, advance } = mockOAuth();
  const origin = new URL(pages).origin;
  const options = { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } };
  const preflight = await handle(new Request(`${api}/session`, options));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  const unauthorized = await handle(new Request(`${api}/session`, { ...options, headers: { ...options.headers, Origin: 'https://other.example' } }));
  assert.equal(unauthorized.status, 403);
  assert.equal(unauthorized.headers.has('Access-Control-Allow-Origin'), false);

  const flow = await transaction(handle);
  const response = await receive(handle, flow);
  const ticket = new URL(response.headers.get('Location')).searchParams.get('zhihu_oauth_ticket');
  const payload = { ticket, verifier };
  assert.equal((await handle(sessionRequest(payload, service))).status, 400);
  assert.equal((await handle(sessionRequest({ ...payload, verifier: Buffer.alloc(32, 2).toString('base64url') }))).status, 400);
  assert.equal((await handle(sessionRequest({ ...payload, verifier: [verifier] }))).status, 400);
  assert.equal((await handle(sessionRequest({ ...payload, ticket: `A${ticket.slice(2)}` }))).status, 400);
  advance(2 * 60_000);
  assert.equal((await handle(sessionRequest(payload))).status, 400);
});

test('returns an in-app status when credentials are missing and refuses unapproved redirects', async () => {
  const handle = createZhihuOAuth({ env: { ZHIHU_OAUTH_ORIGIN: service } });
  const approved = await handle(startRequest(`${service}/?lang=en#first-review`));
  assert.equal(approved.status, 303);
  assert.equal(approved.headers.has('Set-Cookie'), false);
  assert.equal(approved.headers.get('Location'), `${service}/?lang=en&zhihu_oauth_error=unavailable#first-review`);
  const unapproved = await handle(startRequest('https://unknown.example/'));
  assert.equal(unapproved.status, 503);
  assert.equal(unapproved.headers.has('Location'), false);
  assert.equal((await handle(sessionRequest({ verifier }))).status, 503);
});

test('uses the Vercel production hostname when no explicit OAuth origin is configured', async () => {
  const handle = createZhihuOAuth({ env: {
    ...env, ZHIHU_OAUTH_ORIGIN: undefined,
    VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: new URL(service).host,
  } });
  const flow = await transaction(handle, `${service}/`);
  assert.equal(flow.authorize.searchParams.get('redirect_uri'), `${api}/callback`);
});

test('returns safely when the provider cannot identify the authorized user', async () => {
  const handle = createZhihuOAuth({ env, async fetcher(url) {
    if (url.pathname === '/access_token') return Response.json({ access_token: 'test-provider-token', expires_in: 3600 });
    return Response.json({ code: 404, data: 'User not found' });
  } });
  const flow = await transaction(handle);
  const response = await receive(handle, flow);
  const location = new URL(response.headers.get('Location'));
  assert.equal(location.searchParams.get('zhihu_oauth_error'), 'provider');
  assert.equal(location.searchParams.has('zhihu_oauth_ticket'), false);
});
