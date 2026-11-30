import { AgentError, queryZhihu } from '../zhihu-context.mjs';

// Only bibliographic fields cross this local route. The upstream response can also contain full snippets.
export function discoveryItems(rows) {
  const items = [];
  for (const row of rows) {
    const title = typeof row?.Title === 'string' ? row.Title.replace(/<[^>]*>/g, '').replace(/\s+/gu, ' ').trim().slice(0, 240) : '';
    if (!title || typeof row.Url !== 'string') continue;
    try {
      const url = new URL(row.Url);
      if (url.protocol !== 'https:' || url.username || url.password || url.port) continue;
      items.push({ title, url: url.href });
    } catch { /* Invalid upstream source link. */ }
  }
  return items;
}

export async function discover(body, secret, { fetchImpl = fetch } = {}) {
  const kind = body?.kind;
  if (!['hot_list', 'global_search', 'zhihu_search'].includes(kind)) throw new AgentError(400, 'INVALID_KIND', '请选择热榜、站内或全网搜索。');
  const url = new URL('https://developer.zhihu.com/api/v1/content/' + kind);
  if (kind === 'hot_list') url.searchParams.set('Limit', '30');
  else {
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    if (topic.length < 2 || topic.length > 80 || /[\r\n]/u.test(topic)) throw new AgentError(400, 'INVALID_TOPIC', '请输入 2 到 80 字的单行公开题材。');
    if (kind === 'zhihu_search') {
      const result = await queryZhihu(topic, secret, {fetchImpl, mode: body.checkQuotes === true ? 'agent' : 'search', strict: true});
      const matched = new Set(result.findings.map(f => f.sourceId));
      return {via: kind, limited: result.status === 'agent_limited' ? 'zhida_openai' : null, items: result.sources.map(({id,title,url}) => ({title,url,quoteMatched: matched.has(id)}))};
    }
    url.searchParams.set('Query', topic);
    url.searchParams.set('Count', '8');
  }
  const res = await fetchImpl(url, {
    headers: { Authorization: 'Bearer ' + secret, 'X-Request-Timestamp': String(Math.floor(Date.now()/1000)), Accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => null);
  const code = String(data?.Code ?? '');
  if (res.status === 429 || ['30001','30002'].includes(code)) throw new AgentError(429, 'RATE_LIMITED', '当前接口额度或频率受限。');
  if ([401,403].includes(res.status) || code === '20001') throw new AgentError(403, 'AUTH_INVALID', '当前账号未获该接口授权。');
  if (!res.ok || code !== '0' || !Array.isArray(data?.Data?.Items)) throw new AgentError(502, 'DISCOVERY_FAILED', '知乎资料接口暂时不可用。');
  return { via: kind, items: discoveryItems(data.Data.Items) };
}
