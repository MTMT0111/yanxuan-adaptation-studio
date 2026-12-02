import {writeFile} from 'node:fs/promises';

const base=new URL(process.argv[2] || 'http://127.0.0.1:4175/');
if (base.protocol!=='http:' || base.hostname!=='127.0.0.1') throw new Error('Use the local Zhihu service.');
const items=[];
for (const [title,adaptation] of [['执笔者','执笔'],['锁金宫','千金谋'],['洗铅华','为有暗香来']]) {
  const topic=title+' '+adaptation+' 改编';
  const res=await fetch(new URL('/api/zhihu/topic-context',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,mode:'agent'}),signal:AbortSignal.timeout(45000)});
  if (!res.ok) throw new Error('Zhihu lookup failed for '+title+' (HTTP '+res.status+')');
  const data=await res.json();
  const findings=new Set((data.findings || []).map(f=>f.sourceId));
  for (const row of data.sources || []) {
    if (!row.title?.includes(title) && !row.title?.includes(adaptation)) continue;
    const url=new URL(row.url);
    if (url.protocol!=='https:' || !['www.zhihu.com','zhuanlan.zhihu.com','zhihu.com'].includes(url.hostname) || !/^\/(question\/\d+(\/answer\/\d+)?|p\/\d+)\/?$/.test(url.pathname)) continue;
    const canonical=url.origin+url.pathname;
    if (items.some(i=>i.url===canonical&&i.topic===topic)) continue;
    items.push({title:row.title,url:canonical,topic,foundAt:new Date().toISOString().slice(0,10),quoteMatched:findings.has(row.id)});
  }
}
if (!items.length) throw new Error('The responses contained no matching source titles.');
await writeFile(new URL('../research/shelf-sources.json',import.meta.url),JSON.stringify({version:1,items},null,2)+'\n');
console.log('Indexed %d public source records.',items.length);
