export const GUIDE_ROLES = Object.freeze(['author', 'buyer', 'learner']);

export const GUIDE_FIELDS = Object.freeze({
  author: Object.freeze(['genre', 'format', 'stage', 'intent']),
  buyer: Object.freeze(['format', 'genre', 'market', 'limit']),
  learner: Object.freeze(['topic', 'source']),
});

export const GUIDE_OPTIONS = Object.freeze({
  genre: {
    any: ['不限', 'Any genre'],
    costume: ['古装', 'Period'],
    suspense: ['悬疑', 'Suspense'],
    comeback: ['逆袭', 'Comeback'],
    romance: ['甜宠', 'Feel-good romance'],
    reality: ['现实', 'Contemporary realism'],
    fantasy: ['奇幻', 'Fantasy'],
    family: ['家庭', 'Family'],
    other: ['其他', 'Other'],
  },
  format: {
    'live-short': ['真人竖屏短剧', 'Live-action vertical drama'],
    'aigc-short': ['AIGC 竖屏短剧', 'AI-generated vertical drama'],
    animation: ['动画漫剧', 'Animated comic'],
    'short-film': ['影视短片', 'Short film'],
    'film-series': ['长篇或短片', 'Long-form drama or short film'],
    undecided: ['待定，请建议', 'Undecided'],
  },
  stage: {
    finished: ['短篇已完结', 'Complete short story'],
    serial: ['中长篇连载', 'Ongoing serial'],
    outline: ['仅有大纲梗概', 'Outline only'],
  },
  intent: {
    public: ['开放片方洽谈', 'Open to buyer inquiries'],
    private: ['先交编辑私密初评', 'Private editorial review'],
    'self-test': ['先自测试拍场景', 'Test a scene first'],
  },
  market: {
    any: ['不限市场', 'Any market'],
    hongguo: ['红果', 'Hongguo'],
    douyin: ['抖音', 'Douyin'],
    longform: ['爱优腾', 'iQIYI, Youku & Tencent Video'],
    'en-US': ['美国', 'United States'],
    'en-GB': ['英国', 'United Kingdom'],
  },
  limit: {
    open: ['只看开放洽谈来稿', 'Open submissions only'],
    'low-cost': ['优先少场景、小成本', 'Prefer fewer locations and lower costs'],
    local: ['已有自有待筛稿件', 'I have manuscripts to screen'],
  },
  topic: {
    trial: ['亲手做一次改编初审', 'Try an adaptation review'],
    shots: ['看小说到镜头的拆解', 'Compare prose with filmed scenes'],
    aigc: ['学 AIGC 分镜与提示词', 'Learn AI storyboarding and prompts'],
    methods: ['读行业方法与制作 Skill', 'Explore industry methods and production skills'],
  },
  source: {
    any: ['全部', 'All sources'],
    yanxuan: ['知乎盐言', 'Zhihu Yanxuan'],
    hongguo: ['红果', 'Hongguo'],
    douyin: ['抖音', 'Douyin'],
  },
});

export const GUIDE_DEFAULTS = Object.freeze({
  author: Object.freeze({ format: 'undecided', stage: 'finished', intent: 'private' }),
  buyer: Object.freeze({ format: 'live-short', market: 'any', limit: 'open' }),
  learner: Object.freeze({ topic: 'trial', source: 'any' }),
});

export function guideOptionIds(role, field) {
  if (!GUIDE_ROLES.includes(role) || !GUIDE_FIELDS[role].includes(field)) return [];
  const options = Object.keys(GUIDE_OPTIONS[field]);
  if (field !== 'format') return options;
  return options.filter(id => role === 'author' ? id !== 'film-series' : !['short-film', 'undecided'].includes(id));
}

export function normalizeGuideState(input) {
  const role = input?.role;
  if (!GUIDE_ROLES.includes(role)) return null;
  const state = { role };
  for (const field of GUIDE_FIELDS[role]) {
    if (field === 'genre') {
      const values = Array.isArray(input.genre) ? input.genre : String(input.genre ?? '').split(',');
      const knownGenres = guideOptionIds(role, field).filter(id => id !== 'any');
      const chosen = values.includes('any') ? [] : knownGenres.filter(id => values.includes(id));
      state.genre = role === 'author' ? chosen.slice(0, 1) : chosen;
      continue;
    }
    const value = input[field];
    state[field] = guideOptionIds(role, field).includes(value) ? value : GUIDE_DEFAULTS[role][field];
  }
  return state;
}

export function splitGuideHash(hash = '') {
  const fragment = String(hash).replace(/^#/, '');
  const separator = fragment.indexOf('?');
  const raw = separator === -1 ? fragment : fragment.slice(0, separator);
  let route = '';
  try { route = decodeURIComponent(raw); } catch { /* Ignore malformed routes. */ }
  return { route, params: new URLSearchParams(separator === -1 ? '' : fragment.slice(separator + 1)) };
}

export function guideStateFromHash(hash) {
  const { route, params } = splitGuideHash(hash);
  if (!['', 'exchange', 'guide'].includes(route)) return null;
  return normalizeGuideState({ ...Object.fromEntries(params), genre: params.getAll('genre').flatMap(value => value.split(',')) });
}

export function guideHash(input, route = 'exchange') {
  const base = route === 'guide' ? '#guide' : '#exchange';
  const state = normalizeGuideState(input);
  if (!state) return base;
  const params = new URLSearchParams({ role: state.role });
  for (const field of GUIDE_FIELDS[state.role]) {
    if (field === 'genre') state.genre.forEach(genre => params.append(field, genre));
    else params.set(field, state[field]);
  }
  return base + '?' + params;
}

const sessionKey = 'yanxuan:onboarding-guide:v1';
let inMemory;

export function readGuideSession() {
  if (inMemory) return inMemory;
  try {
    const data = globalThis.sessionStorage?.getItem(sessionKey);
    if (data) {
      const record = JSON.parse(data);
      return { state: normalizeGuideState(record?.state), collapsed: record?.collapsed === true };
    }
  } catch { /* Session storage may be disabled. */ }
  return { state: null, collapsed: false };
}

export function writeGuideSession({ state, collapsed }) {
  inMemory = { state: normalizeGuideState(state), collapsed: collapsed === true };
  try { globalThis.sessionStorage?.setItem(sessionKey, JSON.stringify(inMemory)); }
  catch { /* Keep the current page usable when storage is disabled. */ }
}
