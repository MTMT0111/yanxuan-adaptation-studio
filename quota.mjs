import { AgentError } from './zhihu-context.mjs';

const quotaEndpoint = 'https://developer.zhihu.com/api/v1/quota';
const quotaLabels = new Map([
  ['hot_list', '知乎热榜'],
  ['zhihu_search', '知乎搜索'],
  ['global_search', '全网搜索'],
  ['zhida_openai', '直答 Agent'],
]);

export async function queryQuota(secret, { fetchImpl = fetch } = {}) {
  if (!secret) {
    throw new AgentError(503, 'AUTH_REQUIRED', '请先配置知乎开放平台的 Access Secret。');
  }

  const url = new URL(quotaEndpoint);
  url.searchParams.set('APIIDs', [...quotaLabels.keys()].join(','));
  const response = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${secret}`,
      'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
      Accept: 'application/json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.json().catch(() => null);
  const code = String(result?.Code ?? '');

  if (response.status === 401 || response.status === 403 || code === '20001') {
    throw new AgentError(502, 'AUTH_INVALID', '知乎未接受当前凭证，请在开放平台检查授权。');
  }
  if (response.status === 429 || code === '30001') {
    throw new AgentError(429, 'RATE_LIMITED', '知乎额度查询达到频率限制，请稍后再查。');
  }
  if (!response.ok || code !== '0' || !Array.isArray(result.Data)) {
    throw new AgentError(502, 'QUOTA_UNAVAILABLE', '未能读取知乎的账户额度，请稍后再试。');
  }

  const matching = new Map(result.Data.map(item => [item?.APIID, item]));
  const items = [];
  for (const [id, label] of quotaLabels) {
    const row = matching.get(id);
    if (!row) continue;
    const { TotalQuota: limit, RemainingQuota: remaining, TotalUsed: used } = row;
    if (![limit, remaining, used].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw new AgentError(502, 'QUOTA_UNAVAILABLE', '知乎返回的额度数据不完整，请稍后再试。');
    }
    items.push({ id, label, limit, remaining, used });
  }

  return { items, checkedAt: new Date().toISOString() };
}
