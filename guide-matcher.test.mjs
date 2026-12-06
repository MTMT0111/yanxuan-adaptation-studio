import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {loadExchange,makeSubmissionUrl} from './exchange-api.mjs';
import {guideListingFacets,guideReferenceFacets,isOpenGuideListing,matchGuide} from './guide-matcher.mjs';
import {storyShelf} from './story-shelf-data.mjs';

const read = async path => JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const [cases,craft,workshop,skills,drama,aigc,longform] = await Promise.all([
  './research/editorial-library/cases.json','./research/editorial-library/craft.json','./research/editorial-library/workshop.json','./skills/index.json',
  './research/scout-studies/drama.json','./research/scout-studies/aigc.json','./research/scout-studies/longform.json',
].map(read));
const library = {shelf:storyShelf,cases,craft,workshop,skills,scouts:[...drama,...aigc,...longform]};
const find = (result,group) => result.groups.find(row => row.id === group)?.items || [];
const buyer = {role:'buyer',format:'live-short',genre:[],market:'any',limit:'open'};
const author = {role:'author',format:'undecided',genre:['fantasy'],stage:'serial',intent:'private'};
const learner = {role:'learner',topic:'trial',source:'any'};
const consent = {shareConsent:true,directListingConsent:true,discussionConsent:true};
const submission = {title:'A sample for the matcher test',authorAlias:'Writer',genre:'悬疑',format:'真人竖屏短剧',synopsis:'She leaves the key and risks being locked out.',...consent};
const catalogue = (...entries) => ({entries,partial:false,counts:{entries:entries.length}});
const listing = (number, fields={}) => ({...submission, kind:'submission', number, requests:[], listingMode:'author-direct',authorLogin:'writer-name',
  contactUrl:`https://github.com/MTMT0111/yanxuan-adaptation-studio/issues/${number}#new_comment_field`,...fields});

test('an actual exchange record meets the guide authorization contract', async () => {
  const draft = new URL(makeSubmissionUrl(submission));
  const issue = {number:7,title:draft.searchParams.get('title'),body:draft.searchParams.get('body'),state:'open',labels:[],
    user:{login:'writer-name',id:9,type:'User'}};
  const result = await loadExchange({fetchImpl:async () => Response.json([issue])});
  assert.equal(result.entries.length,1);
  assert.equal(isOpenGuideListing(result.entries[0]),true);
  assert.equal(find(matchGuide(buyer,{catalog:result}),'open')[0].pickId,'issue:7');
});

test('buyer never displays private, consentless, withdrawn or unrelated listings as open', () => {
  const invalid = [
    listing(8,{shareConsent:false}),listing(9,{directListingConsent:false}),listing(10,{discussionConsent:false}),
    listing(11,{listingMode:'editorial'}),listing(12,{locked:true}),listing(13,{withdrawn:true}),listing(14,{open:false}),
    listing(15,{kind:'request'}),listing(16,{contactUrl:'https://example.org'}),listing(17,{authorLogin:''}),
    listing(18,{contactUrl:listing(19).contactUrl}),
  ];
  assert.ok(invalid.every(row => !isOpenGuideListing(row)));
  const result = matchGuide({...buyer,genre:['suspense']},{...library,catalog:catalogue(listing(7), ...invalid,
    listing(20,{genre:'家庭'}),listing(21,{format:'影视短片'}))});
  assert.deepEqual(find(result,'open').map(row => row.id),['issue-7']);
  assert.equal(result.publicStatus,'matched');
  assert.ok(find(result,'reference').every(row => row.badge === 'reference' && row.pickId.startsWith('ref:')));
});

test('buyer distinguishes a complete empty catalogue from unavailable and incomplete data', () => {
  const complete = matchGuide(buyer,{...library,catalog:catalogue()});
  assert.equal(complete.publicStatus,'empty');
  assert.ok(find(complete,'reference').length > 0);
  assert.equal(matchGuide(buyer,library).publicStatus,'unavailable');
  const partial = matchGuide(buyer,{...library,catalog:{...catalogue(),partial:true}});
  assert.equal(partial.catalogPartial,true);
  assert.equal(partial.publicStatus,'unavailable');
});

test('explicit release markets require supported listing metadata and actual platform studies', () => {
  const result = matchGuide({...buyer,market:'hongguo'},{...library,catalog:catalogue(listing(7),listing(8,{markets:['hongguo']}))});
  assert.deepEqual(find(result,'open').map(row => row.id),['issue-8']);
  assert.ok(find(result,'open')[0].matchReasons.some(reason => reason[1].includes('Hongguo')));
  assert.ok(find(result,'scouts').length > 0);
  assert.ok(find(result,'scouts').every(row => library.scouts.find(record => record.id === row.id).platform.includes('红果')));
  for (const market of ['en-US','en-GB']) {
    const overseas = matchGuide({...buyer,market},{...library,catalog:catalogue(listing(7,{synopsis:'From a London writer'}))});
    assert.equal(overseas.publicStatus,'empty');
    assert.deepEqual(overseas.groups,[]);
  }
  assert.deepEqual(guideListingFacets(listing(7,{markets:['hongguo','test']})).markets,['hongguo']);
  assert.deepEqual(guideReferenceFacets(storyShelf[0]).sources,['hongguo','yanxuan']);
});

test('a buyer can match multiple genres and the long-form or short-film umbrella', () => {
  const result = matchGuide({...buyer,format:'film-series',genre:['suspense','family']}, {catalog:catalogue(
    listing(7,{genre:'家庭',format:'影视短片'}),listing(8,{genre:'悬疑',format:'影视短片'}),listing(9,{genre:'现实',format:'影视短片'}),
  )});
  assert.deepEqual(find(result,'open').map(row => row.id),['issue-7','issue-8']);
});

test('author compares genre and format with actual scene evidence and draft-stage methods', () => {
  const output = matchGuide(author,library);
  assert.match(output.formatAdvice[0],/AIGC/);
  assert.match(output.formatAdvice[1],/fantasy/);
  assert.equal(find(output,'reference')[0].id,'author-of-fate');
  assert.equal(find(output,'reference')[0].details.length,3);
  assert.equal(find(output,'methods')[0].id,'method-episode-cut');
  assert.ok(find(output,'skills').every(row => row.download.startsWith('./skills/')));
  assert.ok(find(output,'skills').every(row => row.href === '#craft-skills/' + row.id));
  const suspense = matchGuide({...author,genre:['suspense'],stage:'outline',format:'live-short'},library);
  assert.equal(suspense.formatAdvice,null);
  assert.equal(find(suspense,'methods')[0].id,'method-chapter-to-scenes');
  assert.equal(find(suspense,'methods')[1].id,'method-narrator');
  assert.ok(find(suspense,'reference').length <= 3);
  assert.ok(find(suspense,'reference')[0].matchReasons.some(reason => reason[1].startsWith('Matching genre')));
});

test('documented compact pilot conditions outrank otherwise equal reference matches', () => {
  const withoutPrioritizing = matchGuide({...buyer,genre:['family'],format:'animation'},library);
  const compact = matchGuide({...buyer,genre:['family'],format:'animation',limit:'low-cost'},library);
  const before = find(withoutPrioritizing,'reference').find(row => row.id === 'spring-for-ayu');
  const after = find(compact,'reference').find(row => row.id === 'spring-for-ayu');
  assert.equal(after.matchReasons.length,before.matchReasons.length+1);
  assert.ok(after.matchReasons.some(reason => reason[1].includes('single doorway')));
  assert.ok(after.matchReasons.every(reason => !reason[1].includes('budget')));
});

test('learning links take visitors to real evidence and respect source boundaries', () => {
  const trial = matchGuide(learner,library);
  assert.deepEqual(find(trial,'learning').map(row => row.href),['#first-review','#screening']);
  assert.equal(find(trial,'learning')[1].prefillTarget,'screening');
  assert.equal(matchGuide({...learner,source:'douyin'},library).count,0);
  const shots = matchGuide({...learner,topic:'shots'},library);
  assert.ok(find(shots,'learning').some(row => row.href==='#study-qianjinmou-rescue-reframed'));
  assert.ok(find(shots,'learning').some(row => row.href==='#study-scent-of-time-wedding'));
  const prompts = matchGuide({...learner,topic:'aigc'},library);
  assert.ok(find(prompts,'learning').some(row => row.href==='#editorial-library/workshop-biscuit'));
  const douyin = matchGuide({...learner,topic:'aigc',source:'douyin'},library);
  assert.deepEqual(find(douyin,'learning').map(row => row.id),['douyin-paper-phone']);
  assert.match(find(douyin,'learning')[0].matchReasons[0][1],/verbatim prompt is unavailable/);
  const methods = matchGuide({...learner,topic:'methods'},library);
  assert.equal(find(methods,'skills').length,skills.length);
});

test('all recommendations provide bilingual evidence without returning extra or incoherent counts', () => {
  for (const state of [author,buyer,learner,...['aigc','shots','methods'].map(topic => ({...learner,topic}))]) {
    const result = matchGuide(state,{...library,catalog:catalogue(listing(7))});
    const rows = result.groups.flatMap(group => group.items);
    assert.equal(result.count,rows.length);
    assert.equal(new Set(rows.map(row => row.id)).size,rows.length);
    for (const row of rows) {
      assert.ok(row.matchReasons.length);
      assert.ok(row.matchReasons.every(reason => reason.length === 2 && reason.every(value => typeof value === 'string' && value.trim())));
    }
  }
});
