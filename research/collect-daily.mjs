import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const file = new URL('./daily-sources.json', import.meta.url);
const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Shanghai'}).format(new Date());
const shortDrama = /改编|短剧|盐选|盐言|漫剧|预演|分镜|编剧|试拍|镜头|微短剧/u;
const discoveryDomains = [
  'zhihu.com','iqiyi.com','youku.com','mgtv.com','v.qq.com','douyin.com','hongguoduanju.com',
  'bilibili.com','douban.com','maoyan.com','hupu.com','weibo.com',
  'chinawriter.com.cn','nrta.gov.cn','news.cn','xinhuanet.com','people.com.cn','cctv.com','gmw.cn',
  'thepaper.cn','bjnews.com.cn','cnwomen.com.cn','ce.cn','ceweekly.cn','chinanews.com.cn','chinanews.com',
  'oeeee.com','huanqiu.com','news.qq.com','sina.com.cn','sohu.com','163.com',
];

export function retainGlobal(record) {
  if (record.via !== 'global_search') return true;
  const host = new URL(record.url).hostname;
  const piracyPattern = /迅雷下载|网盘资源|全集免费|免费高清完整版|无删减全集/u;
  return !piracyPattern.test(record.title) && discoveryDomains.some(domain => host === domain || host.endsWith('.' + domain));
}

export function cleanLink(raw) {
  const url = new URL(raw);
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_|spm$|gclid$|fbclid$|mc_cid$|mc_eid$)/iu.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}

export function identity(raw) {
  const url = new URL(cleanLink(raw));
  url.hash = '';
  if (url.hostname === 'www.zhihu.com') url.pathname = url.pathname.replace(/^\/question\/\d+\/answer\/(\d+)$/u, '/answer/$1');
  return url.href;
}

export function plan(cases, extra) {
  const works = cases.filter(c => c.kind === '盐选改编').map(c => c.title);
  const topics = [
    '执笔 盐选 改编 编剧 如何保留人物选择',
    '我在长征路上开超市 原作者 苏梅梅的超市 改编',
    '短剧 真人竖屏 拍摄 分镜 镜头 连续性',
    'AIGC 漫剧 角色一致性 镜头返工 制作',
    ...extra,
    ...works.flatMap(title => [title + ' 改编 原作者 编剧访谈', title + ' 短剧 观众 结局 人物动机']),
  ];
  return [{kind:'hot_list', topic:'短剧与改编相关热榜'}, ...[...new Set(topics)].flatMap(topic =>
    ['zhihu_search','global_search'].map(kind => ({kind, topic}))
  )];
}

async function collect() {
  const {values} = parseArgs({options:{
    daily:{type:'boolean'}, 'refresh-quota':{type:'boolean'}, 'search-only':{type:'boolean'}, port:{type:'string',default:'4189'}, limit:{type:'string'},
    topics:{type:'string'},
  }});
  const limit = values.limit ? Number(values.limit) : values.daily ? Infinity : 3;
  if ((!Number.isSafeInteger(limit) && limit !== Infinity) || limit < 1) throw new Error('limit 应为正整数');
  if (!/^\d{1,5}$/u.test(values.port) || +values.port < 1 || +values.port > 65535) throw new Error('端口无效');
  const extra = values.topics ? JSON.parse(await readFile(values.topics, 'utf8')) : [];
  if (!Array.isArray(extra) || extra.some(t => typeof t !== 'string' || t.trim().length < 2 || t.length > 80 || /[\r\n]/u.test(t))) throw new Error('topics 应为公开题材词组成的 JSON 数组');
  const cases = JSON.parse(await readFile(new URL('../cases.json', import.meta.url), 'utf8'));
  const jobs = plan(cases,extra);
  const day = today();
  const base = 'http://127.0.0.1:' + values.port;
  async function call(route, body) {
    const res = await fetch(base + '/api/zhihu/' + route, {
      method:body ? 'POST' : 'GET', body:body && JSON.stringify(body),
      headers:body ? {'Content-Type':'application/json'} : {}, redirect:'error', signal:AbortSignal.timeout(65000),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw Object.assign(new Error('服务返回 ' + res.status + '，' + (data.error?.code || route)), {status:res.status, code:data.error?.code});
    }
    return res.json();
  }
  // One writer per checkout; the OS releases this lock if the process is interrupted.
  const lock = createServer(client => client.destroy());
  const lockPort = 48000 + createHash('sha256').update(file.href).digest().readUInt16BE() % 14000;
  await new Promise((ok,fail) => lock.once('error',fail).listen(lockPort,'127.0.0.1',ok));
  try {
    let db;
    try { db = JSON.parse(await readFile(file,'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; db = {version:1,items:[],days:{}}; }
    if (db.version !== 1 || !Array.isArray(db.items) || !db.days) throw new Error('资料索引格式无法识别');
    const write = async () => {
      const temp = new URL('./daily-sources.json.tmp',file);
      await writeFile(temp,JSON.stringify(db,null,2)+'\n');
      await rename(temp,file);
    };
    db.items = db.items.filter(retainGlobal);
    for (const record of db.items) record.url = cleanLink(record.url);
    const lookup = new Map(db.items.map(item => [identity(item.url),item]));
    const log = db.days[day] ??= {tasks:[], quota:null, stop:null};
    const done = new Set(log.tasks.filter(t => t.status === 'done').map(t => t.kind+'\n'+t.topic));
    const getQuota = async () => {
      const q = await call('quota');
      if (today() !== day || new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai'}).format(new Date(q.checkedAt)) !== day) throw new Error('日期已变化，请重新运行');
      log.quota = q;
      return new Map(q.items.map(i => [i.id,i]));
    };
    let quotas = await getQuota();
    log.firstQuota ??= log.quota;
    if (values['refresh-quota']) {
      await write();
      console.log(JSON.stringify(log.quota));
      return;
    }
    const baseline = new Map(log.firstQuota.items.map(i => [i.id,i.remaining]));
    function usable(kind) {
      const usedByThisJob = log.tasks.filter(t => t.kind === kind || (kind === 'zhida_openai' && t.checkQuotes)).length;
      return Math.min(quotas.get(kind)?.remaining ?? 0, (baseline.get(kind) ?? 0) - usedByThisJob) > 0;
    }
    let count = 0, added = 0;
    log.stop = null;
    for (const job of jobs) {
      if (count >= limit) {log.stop = 'batch_limit'; break;}
      if (done.has(job.kind+'\n'+job.topic)) continue;
      if (count && (count % 5 === 0 || [...quotas.values()].some(q => q.remaining <= 5))) quotas = await getQuota();
      if (today() !== day) {log.stop='date_changed'; break;}
      if (!usable(job.kind)) continue;
      const checkQuotes = !values['search-only'] && job.kind === 'zhihu_search' && usable('zhida_openai');
      const previous = log.tasks.findLast(t => t.kind === job.kind);
      if (previous && values.daily) {
        const spacing = previous.status === 'error' ? 60000 : 15000;
        const wait = Date.parse(previous.at) + spacing - Date.now();
        if (wait > 0) await pause(wait);
        if (today() !== day) {log.stop='date_changed'; break;}
      }
      const item = {...job,checkQuotes,status:'attempted',at:new Date().toISOString()};
      log.tasks.push(item);
      await write(); // Reserve budget before issuing requests, including retries after an interrupted process.
      try {
        const result = await call('discovery',{...job,checkQuotes});
        let accepted = 0;
        for (const source of result.items) {
          if (!retainGlobal({...source,via:job.kind})) continue;
          if (!(shortDrama.test(source.title) || cases.some(c => source.title.includes(c.title)) || source.quoteMatched)) continue;
          accepted++;
          const id = identity(source.url);
          const existing = lookup.get(id);
          if (existing) {
            if (source.quoteMatched && !existing.quoteMatched) {
              existing.quoteMatched = true;
              existing.matchedTopic = job.topic;
            }
            continue;
          }
          const record = {title:source.title,url:cleanLink(source.url),via:job.kind,topic:job.topic,foundAt:item.at,quoteMatched:!!source.quoteMatched};
          db.items.push(record); lookup.set(id,record); added++;
        }
        Object.assign(item,{status:'done', returned:result.items.length, accepted, matched:result.items.filter(s=>s.quoteMatched).length});
        done.add(job.kind+'\n'+job.topic);
        count++;
        if (result.limited) {
          item.limited = log.stop = 'AGENT_RATE_LIMITED';
          break;
        }
      } catch(error) {
        item.status = 'error'; item.code = error.code || 'NETWORK_ERROR'; log.stop = item.code;
        await write();
        throw error;
      }
      await write();
      if (count < limit) await pause(600);
    }
    if (!log.stop) log.stop = done.size >= jobs.length ? 'queue_complete' : 'available_quota_used';
    await getQuota(); await write();
    console.log(JSON.stringify({day,completed:count,added,total:db.items.length,stop:log.stop,quota:log.quota.items},null,2));
  } finally { lock.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  collect().catch(error => { console.error(error.message); process.exitCode=1; });
}
