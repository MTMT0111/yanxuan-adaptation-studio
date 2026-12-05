import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalZhihuLink,readZhihuCitation,sameZhihuCitation,zhihuCitationLines} from './zhihu-citation.mjs';

const {items} = JSON.parse(readFileSync(new URL('./research/shelf-sources.json',import.meta.url),'utf8'));
const indexedArticle = items.find(item=>item.url==='https://zhuanlan.zhihu.com/p/690220978');

test('screening accepts direct canonical Zhihu sources without tracking strings',()=>{
  const article = indexedArticle.url;
  assert.equal(canonicalZhihuLink(article+'/?utm_campaign=example#discussion'),article);
  for (const url of ['https://www.zhihu.com.evil.example/question/42','https://user@www.zhihu.com/question/42',
    'https://www.zhihu.com:1234/question/42','https://www.zhihu.com/search?q=42','http://www.zhihu.com/question/42']) {
    assert.equal(canonicalZhihuLink(url),'');
  }
});

test('an indexed Zhihu citation carries source provenance and distinct editor notes into text',()=>{
  const value = {...indexedArticle,provenance:'index',supports:'Compare the lead’s choices.',verify:'Check the original context.'};
  const source = readZhihuCitation(value);
  assert.equal(source.title,indexedArticle.title);
  assert.equal(source.foundAt,indexedArticle.foundAt);
  assert.equal(source.quoteMatched,indexedArticle.quoteMatched);
  const lines = zhihuCitationLines(source,(_,english)=>english);
  assert.deepEqual(lines.slice(0,3),['Zhihu reference',indexedArticle.title,indexedArticle.url]);
  assert.match(lines[3],/Indexed public Zhihu discussion/u);
  assert.match(lines[4],/Compare the lead’s choices/u);
  assert.match(lines[5],/Check the original context/u);
  assert.ok(sameZhihuCitation(source,{...value,url:value.url+'?utm_campaign=example'}));
  assert.ok(!sameZhihuCitation(source,null));
  assert.ok(!sameZhihuCitation(source,{...source,verify:'Try a specific scene.'}));
  assert.equal(readZhihuCitation({...value,supports:'a'.repeat(241)}),null);
});
