import { t } from './language.js';

const SESSION_KEY = 'yanxuan:zhihu-session';
const VERIFIER_KEY = 'yanxuan:zhihu-verifier';
const TICKET_PARAM = 'zhihu_oauth_ticket';
const ERROR_PARAM = 'zhihu_oauth_error';
const AUTH_PATH = '/api/zhihu-oauth/';
const messages = {
  unavailable: ['知乎登录暂不可用，可以继续游客体验。', 'Zhihu sign-in is unavailable. You can continue as a guest.'],
  denied: ['你已取消知乎授权。', 'You canceled Zhihu authorization.'],
  state: ['登录请求已过期，请重新发起。', 'The sign-in request expired. Please try again.'],
  failed: ['未能完成知乎登录，请重试。', 'Zhihu sign-in could not be completed. Please try again.'],
  browser: ['此浏览器无法在当前页面保存登录状态。', 'This browser cannot save the sign-in session on this page.'],
  authorizing: ['正在打开知乎授权…', 'Opening Zhihu authorization…'],
  verifying: ['正在确认知乎授权…', 'Confirming Zhihu authorization…'],
  signedIn: ['已使用知乎登录。', 'Signed in with Zhihu.'],
  signedOut: ['已退出工作台账号。', 'Signed out of the studio.'],
};

const returned = new URL(location.href);
const ticket = returned.searchParams.get(TICKET_PARAM);
const authorizationError = returned.searchParams.get(ERROR_PARAM);
if (returned.searchParams.has(TICKET_PARAM) || returned.searchParams.has(ERROR_PARAM)) {
  returned.searchParams.delete(TICKET_PARAM);
  returned.searchParams.delete(ERROR_PARAM);
  history.replaceState(history.state, '', returned);
}

const mounts = new WeakMap();
let status = '';
let pending = false;
let expiryTimer;

function authOrigin() {
  const configured = document.querySelector('meta[name="zhihu-oauth-origin"]')?.content.trim();
  if (!configured && location.hostname.endsWith('.github.io')) return null;
  try {
    const url = new URL(configured || location.origin);
    const loopback = url.origin === location.origin && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (url.pathname.length !== 1 || url.search || url.hash || url.username || url.password) return null;
    if (url.protocol !== 'https:' && !loopback) return null;
    return url.origin;
  } catch { return null; }
}

function read(key) {
  try { return sessionStorage.getItem(key); }
  catch { return null; }
}

function remove(key) {
  try { sessionStorage.removeItem(key); }
  catch { /* browser storage is unavailable */ }
}

function validSession(value) {
  return typeof value?.name === 'string' && value.name.length <= 256
    && Number.isSafeInteger(value.expiresAt) && value.expiresAt > Date.now();
}

function loadSession() {
  try {
    const value = JSON.parse(read(SESSION_KEY));
    if (validSession(value)) return { name: value.name, expiresAt: value.expiresAt };
  } catch { /* discard invalid local session data */ }
  remove(SESSION_KEY);
  return null;
}

let session = loadSession();

function render(container, controls) {
  const entry = container.dataset.zhihuLogin === 'entry';
  const signIn = t('使用知乎登录', 'Sign in with Zhihu');
  const account = t('知乎账号', 'Zhihu account');
  controls.start.textContent = entry ? signIn : t('知乎登录', 'Sign in');
  controls.start.setAttribute('aria-label', signIn);
  controls.start.disabled = pending;
  controls.start.hidden = Boolean(session);
  controls.account.hidden = !session;
  if (!session) controls.account.open = false;
  controls.summary.textContent = t('知乎账号', 'Account');
  controls.summary.setAttribute('aria-label', account);
  controls.name.textContent = session ? session.name || account : '';
  controls.logout.textContent = t('退出登录', 'Sign out');
  const message = messages[status];
  controls.status.textContent = message ? t(...message) : '';
}

function refresh() {
  for (const container of document.querySelectorAll('[data-zhihu-login]')) {
    const controls = mounts.get(container);
    if (controls) render(container, controls);
  }
}

function setStatus(next, busy = false) {
  status = next;
  pending = busy;
  refresh();
}

function setExpiry() {
  clearTimeout(expiryTimer);
  if (!session) return;
  expiryTimer = setTimeout(() => {
    session = loadSession();
    if (!session && status === 'signedIn') status = '';
    refresh();
    setExpiry();
  }, Math.min(session.expiresAt - Date.now(), 2_147_483_647));
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

async function start() {
  if (pending) return;
  const origin = authOrigin();
  if (!origin) {
    setStatus('unavailable');
    return;
  }
  setStatus('authorizing', true);
  try {
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    sessionStorage.setItem(VERIFIER_KEY, verifier);
    const url = new URL(AUTH_PATH + 'start', origin);
    url.searchParams.set('return_to', location.href);
    url.searchParams.set('challenge', base64url(new Uint8Array(digest)));
    location.assign(url);
  } catch {
    remove(VERIFIER_KEY);
    setStatus('browser');
  }
}

async function finish() {
  if (!ticket && !authorizationError) return;
  const verifier = read(VERIFIER_KEY);
  remove(VERIFIER_KEY);
  if (authorizationError) {
    const code = ['unavailable', 'denied', 'state'].includes(authorizationError) ? authorizationError : 'failed';
    setStatus(code);
    return;
  }

  const origin = authOrigin();
  if (!origin || !verifier) {
    setStatus(origin ? 'state' : 'unavailable');
    return;
  }

  setStatus('verifying', true);
  try {
    const response = await fetch(new URL(AUTH_PATH + 'session', origin), {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, verifier }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      setStatus(response.status === 503 ? 'unavailable' : 'failed');
      return;
    }
    const result = await response.json();
    const verified = { name: result.user?.name ?? '', expiresAt: result.expiresAt };
    if (!result.user || !validSession(verified)) {
      throw new Error('Invalid Zhihu session.');
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(verified));
    session = verified;
    setExpiry();
    setStatus('signedIn');
  } catch { setStatus('failed'); }
}

export function mountZhihuLogin(container) {
  if (mounts.has(container)) return;
  container.classList.add('zhihu-login');
  container.setAttribute('translate', 'no');
  container.innerHTML = '<button type="button" class="zhihu-login-start"></button>'
    + '<details class="zhihu-login-account"><summary></summary><div class="zhihu-login-menu">'
    + '<bdi></bdi><button type="button" class="zhihu-login-out"></button></div></details>'
    + '<span class="zhihu-login-status" role="status" aria-atomic="true"></span>';

  const controls = {
    start: container.querySelector('.zhihu-login-start'),
    account: container.querySelector('.zhihu-login-account'),
    summary: container.querySelector('summary'),
    name: container.querySelector('bdi'),
    logout: container.querySelector('.zhihu-login-out'),
    status: container.querySelector('.zhihu-login-status'),
  };
  mounts.set(container, controls);

  controls.start.addEventListener('click', start);
  controls.logout.addEventListener('click', () => {
    remove(SESSION_KEY);
    session = null;
    setExpiry();
    setStatus('signedOut');
    controls.start.focus();
  });
  render(container, controls);
}

for (const container of document.querySelectorAll('[data-zhihu-login]')) mountZhihuLogin(container);
document.addEventListener('desk:language', refresh);
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  session = loadSession();
  setExpiry();
  setStatus('');
});
setExpiry();
void finish();
