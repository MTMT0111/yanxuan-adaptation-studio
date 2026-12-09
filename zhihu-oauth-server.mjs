import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const apiPath = '/api/zhihu-oauth';
const providerOrigin = 'https://openapi.zhihu.com';
const defaultPagesUrl = 'https://mtmt0111.github.io/yanxuan-adaptation-studio/';
const pageNames = ['', 'index.html', 'agent', 'agent.html', 'gallery-preview.html', 'evaluation-demo.html'];
const randomValue = /^[A-Za-z0-9_-]{43}$/u;
const transactionLifetime = 10 * 60_000;
const ticketLifetime = 2 * 60_000;
const sessionLifetime = 60 * 60_000;
const ticketParameter = 'zhihu_oauth_ticket';
const errorParameter = 'zhihu_oauth_error';

function publicUrl(value, allowLoopback = false) {
  if (typeof value !== 'string') return null;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.search || url.hash) return null;
  if (url.protocol === 'https:') return url;
  if (allowLoopback && url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return url;
  return null;
}

function oauthLocations(env) {
  const productionUrl = env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined;
  const service = publicUrl(env.ZHIHU_OAUTH_ORIGIN || productionUrl, true);
  const pages = publicUrl(env.ZHIHU_OAUTH_PAGES_URL || defaultPagesUrl);
  return [service?.pathname === '/' ? service : null, pages?.pathname.endsWith('/') ? pages : null];
}

function configuredOAuth(env, service, pages) {
  const appId = env.ZHIHU_OAUTH_APP_ID?.trim();
  const appKey = env.ZHIHU_OAUTH_APP_KEY?.trim();
  const secret = env.ZHIHU_OAUTH_SESSION_SECRET?.trim();
  if (!appId || !appKey || !secret || secret.length < 32 || !service || !pages) return null;

  const secure = service.protocol === 'https:';
  return {
    appId,
    appKey,
    key: createHash('sha256').update(JSON.stringify([secret, appId, service.origin])).digest(),
    callback: new URL(`${apiPath}/callback`, service).href,
    cookieName: `${secure ? '__Host-' : ''}yanxuan-zhihu-oauth`,
    secure,
    locations: [service, pages],
  };
}

function json(data, status = 200, headers) {
  return Response.json(data, { status, headers });
}

function redirect(url, cookie) {
  const headers = new Headers({ Location: url });
  if (cookie) headers.set('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

function cookieHeader(config, value, maxAge) {
  return `${config.cookieName}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${config.secure ? '; Secure' : ''}`;
}

function readCookie(request, name) {
  return request.headers.get('Cookie')?.split(';').map(item => item.trim())
    .find(item => item.startsWith(`${name}=`))?.slice(name.length + 1);
}

function seal(payload, purpose, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`yanxuan-zhihu-oauth:v1:${purpose}`));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
}

function unseal(value, purpose, key) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{38,3500}$/u.test(value)) return null;
  try {
    const bytes = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(`yanxuan-zhihu-oauth:v1:${purpose}`));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
  } catch {
    return null;
  }
}

function matchRandomValue(expected, candidate) {
  return typeof candidate === 'string' && randomValue.test(candidate) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(candidate));
}

function approvedReturn(value, locations) {
  if (typeof value !== 'string' || Buffer.byteLength(value) > 1200) return null;
  const url = URL.parse(value);
  if (!url || url.username || url.password) return null;
  return locations.some(location => url.origin === location.origin &&
    pageNames.some(name => url.pathname === location.pathname + name)) ? url : null;
}

function oauthUnavailable(url, locations) {
  const destination = approvedReturn(url.searchParams.get('return_to'), locations);
  if (!destination) return json({ error: 'not_configured' }, 503);
  destination.searchParams.delete(ticketParameter);
  destination.searchParams.set(errorParameter, 'unavailable');
  return redirect(destination.href);
}

function start(url, config, now) {
  const destination = approvedReturn(url.searchParams.get('return_to'), config.locations);
  const challenge = url.searchParams.get('challenge');
  if (!destination || !randomValue.test(challenge ?? '')) return json({ error: 'invalid_start' }, 400);

  destination.searchParams.delete(ticketParameter);
  destination.searchParams.delete(errorParameter);
  const state = randomBytes(32).toString('base64url');
  const transaction = seal({ state, challenge, destination: destination.href, expiresAt: now + transactionLifetime }, 'transaction', config.key);
  const authorize = new URL('/authorize', providerOrigin);
  authorize.search = new URLSearchParams({
    app_id: config.appId,
    redirect_uri: config.callback,
    response_type: 'code',
    state,
  });
  return redirect(authorize.href, cookieHeader(config, transaction, transactionLifetime / 1000));
}

async function providerJson(fetcher, path, init) {
  const response = await fetcher(new URL(path, providerOrigin), {
    ...init, redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Zhihu returned an HTTP error');
  const body = await response.json();
  return body?.data ?? body;
}

async function exchangeIdentity(fetcher, config, code) {
  const token = await providerJson(fetcher, '/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      app_id: config.appId,
      app_key: config.appKey,
      grant_type: 'authorization_code',
      redirect_uri: config.callback,
      code,
    }),
  });
  const seconds = token?.expires_in;
  if (typeof token?.access_token !== 'string' || !token.access_token || !Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new Error('Zhihu did not return a usable token');
  }
  const profile = await providerJson(fetcher, '/user', { headers: { Authorization: `Bearer ${token.access_token}` } });
  const id = typeof profile?.hash_id === 'string' ? profile.hash_id.trim() : '';
  if (!id || id.length > 128) throw new Error('Zhihu did not return an account identifier');
  const name = typeof profile.fullname === 'string' ? profile.fullname.trim().slice(0, 100) : '';
  return { user: { name }, duration: Math.min(sessionLifetime, seconds * 1000) };
}

async function callback(request, url, config, { fetcher, now }) {
  const expiredCookie = cookieHeader(config, '', 0);
  const transaction = unseal(readCookie(request, config.cookieName), 'transaction', config.key);
  const destination = approvedReturn(transaction?.destination, config.locations);
  if (!destination || transaction.expiresAt <= now()) return json({ error: 'transaction_expired' }, 400);

  function finish(key, value, clearCookie = true) {
    destination.searchParams.set(key, value);
    return redirect(destination.href, clearCookie ? expiredCookie : undefined);
  }

  const states = url.searchParams.getAll('state');
  if (states.length !== 1 || !matchRandomValue(transaction.state, states[0])) return finish(errorParameter, 'state', false);
  const error = url.searchParams.get('error');
  if (error) return finish(errorParameter, error === 'access_denied' ? 'denied' : 'provider');
  const codes = [...url.searchParams.getAll('authorization_code'), ...url.searchParams.getAll('code')];
  if (codes.length !== 1 || !codes[0] || codes[0].length > 2048) return finish(errorParameter, 'callback');

  try {
    const { user, duration } = await exchangeIdentity(fetcher, config, codes[0]);
    const expiresAt = now() + duration;
    const ticket = seal({ user, expiresAt, validUntil: Math.min(expiresAt, now() + ticketLifetime),
      origin: destination.origin, challenge: transaction.challenge }, 'ticket', config.key);
    return finish(ticketParameter, ticket);
  } catch {
    return finish(errorParameter, 'provider');
  }
}

async function session(request, config, now) {
  const origin = request.headers.get('Origin');
  if (!config.locations.some(location => location.origin === origin)) return json({ error: 'origin' }, 403, { Vary: 'Origin' });
  const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  if (request.method === 'OPTIONS') {
    if (request.headers.get('Access-Control-Request-Method') !== 'POST') return json({ error: 'method' }, 405, headers);
    return new Response(null, { status: 204, headers: { ...headers,
      'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  }

  const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') return json({ error: 'content_type' }, 415, headers);
  let payload;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > 4096) return json({ error: 'body' }, 413, headers);
    payload = JSON.parse(body);
  } catch {
    return json({ error: 'body' }, 400, headers);
  }

  const ticket = unseal(payload?.ticket, 'ticket', config.key);
  const verifier = payload?.verifier;
  if (!ticket || ticket.origin !== origin || ticket.validUntil <= now || typeof verifier !== 'string' || !randomValue.test(verifier)) {
    return json({ error: 'ticket' }, 400, headers);
  }
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  if (!matchRandomValue(ticket.challenge, challenge)) return json({ error: 'ticket' }, 400, headers);

  return json({ user: ticket.user, expiresAt: ticket.expiresAt }, 200, headers);
}

export function createZhihuOAuth({ env = process.env, fetcher = fetch, now = Date.now } = {}) {
  const [service, pages] = oauthLocations(env);
  const config = configuredOAuth(env, service, pages);
  const knownLocations = [service, pages].filter(Boolean);
  return async function handle(request, rewrittenAction) {
    const url = new URL(request.url);
    const action = rewrittenAction ?? (url.pathname.startsWith(`${apiPath}/`) ? url.pathname.slice(apiPath.length + 1) : '');
    let response;
    if (!config && action === 'start' && request.method === 'GET') response = oauthUnavailable(url, knownLocations);
    else if (!config) response = json({ error: 'not_configured' }, 503);
    else if (action === 'start' && request.method === 'GET') response = start(url, config, now());
    else if (action === 'callback' && request.method === 'GET') response = await callback(request, url, config, { fetcher, now });
    else if (action === 'session' && ['POST', 'OPTIONS'].includes(request.method)) response = await session(request, config, now());
    else response = json({ error: 'not_found' }, 404);

    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  };
}
