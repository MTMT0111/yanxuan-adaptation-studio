import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const thread = '638239220';
const homepage = 'https://bbs.hupu.com/' + thread;
const sourcePages = [homepage + '.html', homepage + '-2.html', homepage + '-3.html'];
const snapshot = new URL('review-sample.json', import.meta.url);
const annotationsFile = new URL('review-readings.json', import.meta.url);

function visibleText(html) {
  return html.replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/giu, ' ')
    .replace(/<[^>]+>/gu, ' ').replace(/&nbsp;|&#160;/giu, ' ')
    .replace(/&quot;/gu, '"').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ').trim();
}

async function retrieve() {
  const sample = {
    title: '红果真人短剧观剧帖 · 三页逐楼抽样',
    checked: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }),
    platform: '虎扑影视区', url: sourcePages[0], pages: [], rows: [],
    rating: { withExplicitPlatformStar: 0, distribution: null, reason: '这些论坛回帖没有平台逐楼星级字段。' },
    excluded: { repeatedId: 0, repeatedText: 0, hiddenOrEmpty: 0 },
  };
  const ids = new Set();
  const texts = new Set();
  const authors = new Set();
  for (const [index, url] of sourcePages.entries()) {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('公开页 ' + (index + 1) + ' 返回 ' + response.status);
    const html = await response.text();
    const json = html.match(/<script\b[^>]*\bid="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/u)?.[1];
    if (!json) throw new Error('页面布局已变化，请先复查。');
    const detail = JSON.parse(json).props.pageProps.detail;
    if (String(detail.thread.tid) !== thread || detail.replies.current !== index + 1) throw new Error('作品帖或分页不符。');
    const list = detail.replies.list;
    sample.pages.push({ url, visibleRows: list.length });
    for (const item of list) {
      const id = String(item.pid);
      if (!/^\d+$/u.test(id) || ids.has(id)) { sample.excluded.repeatedId++; continue; }
      ids.add(id);
      const text = visibleText(item.content);
      if (!text || item.isHidden || item.isDelete || item.isSelfDelete || !html.includes('id="' + id + '"')) {
        sample.excluded.hiddenOrEmpty++;
        continue;
      }
      const fingerprint = createHash('sha256').update(text).digest('hex').slice(0, 20);
      if (texts.has(fingerprint)) { sample.excluded.repeatedText++; continue; }
      texts.add(fingerprint);
      if (item.authorId) authors.add(String(item.authorId));
      const date = new Date(item.createdAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
      const row = { id, url: url + '#' + id, fingerprint, date, byStarter: Boolean(item.isStarter) };
      sample.rows.push(row);
      if (process.argv.includes('--inspect')) console.log(id, String(item.isStarter), fingerprint, text.slice(0, 160));
    }
  }
  sample.totalFetched = sample.pages.reduce((total, page) => total + page.visibleRows, 0);
  sample.uniquePosts = sample.rows.length;
  sample.uniqueAuthors = authors.size;
  sample.byStarter = sample.rows.filter(r => r.byStarter).length;
  return sample;
}

const sample = process.argv.includes('--annotate-only') ? JSON.parse(await readFile(snapshot, 'utf8')) : await retrieve();
let readings = [];
try { readings = JSON.parse(await readFile(annotationsFile, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
sample.readings = readings.flatMap(reading => {
  const row = sample.rows.find(row => row.id === reading.id && row.fingerprint === reading.fingerprint);
  return row ? [{ ...reading, url: row.url, date: row.date, byStarter: row.byStarter }] : [];
});
await writeFile(snapshot, JSON.stringify(sample, null, 2) + '\n');
console.log(JSON.stringify({ pages: sample.pages.length, total: sample.totalFetched, uniquePosts: sample.uniquePosts, authors: sample.uniqueAuthors, starter: sample.byStarter, selected: sample.readings.length, excluded: sample.excluded }));
