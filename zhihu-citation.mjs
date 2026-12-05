export const citationNoteLimit = 240;

const zhihuHosts = new Set(['zhihu.com','www.zhihu.com','zhuanlan.zhihu.com']);
const contentPath = /^\/(?:p\/\d+|question\/\d+(?:\/answer\/\d+)?|answer\/\d+)\/?$/u;

export function canonicalZhihuLink(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('https://')) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && zhihuHosts.has(url.hostname) && !url.username && !url.password
        && !url.port && contentPath.test(url.pathname)) return url.origin + url.pathname.replace(/\/$/u,'');
  } catch {}
  return '';
}

export function readZhihuCitation(value) {
  const url = canonicalZhihuLink(value?.url);
  const title = typeof value?.title === 'string' ? value.title.trim() : '';
  if (!url || !title || title.length > 500 || !['index','live'].includes(value.provenance)) return null;
  const metadata = {};
  for (const [key,limit] of [['topic',160],['author',100]]) {
    if (typeof value[key] === 'string' && value[key].trim()) metadata[key] = value[key].trim().slice(0,limit);
  }
  if (typeof value.foundAt === 'string' && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}\.\d{3}Z)?$/u.test(value.foundAt)
      && Number.isFinite(Date.parse(value.foundAt))) metadata.foundAt = value.foundAt;
  const notes = {};
  for (const key of ['supports','verify']) {
    if (value[key] === undefined) notes[key] = '';
    else if (typeof value[key] !== 'string' || value[key].length > citationNoteLimit) return null;
    else notes[key] = value[key];
  }
  return {title,url,provenance:value.provenance,...metadata,quoteMatched:value.quoteMatched === true,...notes};
}

export function sameZhihuCitation(left,right) {
  return JSON.stringify(readZhihuCitation(left)) === JSON.stringify(readZhihuCitation(right));
}

export function describeZhihuCitation(citation,tr) {
  const provenance = citation.provenance === 'index' ? tr('知乎公开讨论索引','Indexed public Zhihu discussion')
    : tr('知乎站内实时搜索','Live Zhihu search');
  return [provenance,
    citation.topic && tr('检索词','Search term')+' · '+citation.topic,
    citation.author && tr('作者','Author')+' · '+citation.author,
    citation.foundAt && tr('收录记录时间','Index record time')+' · '+citation.foundAt,
    citation.quoteMatched && tr('直答摘录已与搜索摘要核对','Zhida excerpt matched the search summary')
  ].filter(Boolean).join(' · ');
}

export function zhihuCitationLabels(tr) {
  return {
    heading:tr('知乎参考来源','Zhihu reference'),
    supports:tr('本稿判断中可参考的点','What this source informs in this review'),
    verify:tr('仍需核实的限制或问题','Limits or questions to verify')
  };
}

export function zhihuCitationLines(value,tr) {
  const citation = readZhihuCitation(value);
  if (!citation) return [];
  const labels = zhihuCitationLabels(tr);
  return [labels.heading,citation.title,citation.url,describeZhihuCitation(citation,tr),
    labels.supports+' · '+citation.supports,labels.verify+' · '+citation.verify];
}
