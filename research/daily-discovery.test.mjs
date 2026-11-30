import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discover } from './daily-discovery.mjs';
import { cleanLink, identity, retainGlobal } from './collect-daily.mjs';

test('discovery exposes title and public URL, preserves source attribution, rejects quota failures', async () => {
  const result = await discover({kind:'global_search',topic:'短剧改编'},'dummy',{fetchImpl:async url=>{
    assert.equal(url.hostname,'developer.zhihu.com');
    return Response.json({Code:0,Data:{Items:[
      {Title:'<b>改编</b>',Url:'https://example.com/p?utm_source=s3',ContentText:'不要存此段'},
      {Title:'无效',Url:'javascript:void(0)'},
    ]}});
  }});
  assert.deepEqual(result.items,[{title:'改编',url:'https://example.com/p?utm_source=s3'}]);
  assert.equal(identity('https://www.zhihu.com/question/123/answer/456?utm_source=s3'),identity('https://www.zhihu.com/answer/456'));
  assert.equal(cleanLink('https://movie.douban.com/a?id=7&utm_medium=track#scene'),'https://movie.douban.com/a?id=7#scene');
  assert.equal(retainGlobal({via:'global_search', title:'短剧',url:'https://notzhihu.com/a'}),false);
  assert.equal(retainGlobal({via:'global_search', title:'改编原作',url:'https://movie.douban.com/a'}),true);
  await assert.rejects(discover({kind:'hot_list'},'dummy',{fetchImpl:async()=>Response.json({Code:30002})}),{status:429});
});

test('daily job checkpoints, resumes after 429 and stops using an unavailable quota', async t => {
  const dir = await mkdtemp(join(tmpdir(),'short-drama-daily-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'research'));
  const script = join(dir,'research','collect-daily.mjs');
  await cp(new URL('./collect-daily.mjs',import.meta.url),script);
  await writeFile(join(dir,'cases.json'),'[]');
  let fail = false;
  const requests = [];
  const server = createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if (req.url.endsWith('quota')) {
      const items = ['hot_list','zhihu_search','global_search','zhida_openai'].map(id => ({id, remaining:id==='zhida_openai'?0:20}));
      res.end(JSON.stringify({checkedAt:new Date().toISOString(),items})); return;
    }
    let text = ''; for await (const chunk of req) text+=chunk;
    const body = JSON.parse(text); requests.push(body);
    if (fail) {res.writeHead(429);res.end('{"error":{"code":"RATE_LIMITED"}}'); return;}
    res.end(JSON.stringify({items:[{title:'短剧制作',url:'https://example.com/work',quoteMatched:false}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const run = () => promisify(execFile)(process.execPath,[script,'--port',String(server.address().port),'--limit','1']);
  await run();
  fail = true;
  await assert.rejects(run());
  fail = false;
  await run();
  assert.deepEqual(requests.map(r=>r.kind),['hot_list','zhihu_search','zhihu_search']);
  assert.equal(requests[2].checkQuotes,false);
  const db = JSON.parse(await readFile(join(dir,'research','daily-sources.json')));
  assert.equal(db.items.length,1);
  assert.deepEqual(Object.values(db.days)[0].tasks.map(t=>t.status),['done','error','done']);
});

test('a throttled quote check preserves completed search results', async () => {
  const fetchImpl = async (url,opts) => opts.method === 'GET' ? Response.json({
    Code:0,Data:{Items:[{Title:'短剧选场',Url:'https://www.zhihu.com/question/42',ContentText:'编辑对短剧的选场与分镜保留了若干意见。'}]},
  }) : Response.json({error:{code:30001}},{status:429});
  const result = await discover({kind:'zhihu_search',topic:'短剧选场',checkQuotes:true},'dummy',{fetchImpl});
  assert.equal(result.limited,'zhida_openai');
  assert.equal(result.items[0].quoteMatched,false);
  assert.equal(result.items[0].title,'短剧选场');
});
