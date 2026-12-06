import assert from 'node:assert/strict';
import test from 'node:test';
import { buildInternationalBrief, buildLocalizationTask, dimensions, emptyReview, observedStatus, platformPilotFromHash, proposalRequirements, requestedGenres, sceneKey, validSnapshot } from './international-review.mjs';
import { channelProfiles } from './platform-playbook-data.mjs';

const sourceText = '第一章\n她停住。\n他把票翻了过来。';
const context = {
  title:'原稿',buyer:'Test buyer',chapter:{id:'chapter-1',title:'第一章',start:0,end:sourceText.length},
  range:{start:9,end:sourceText.length},sourceText,quote:sourceText.slice(9),
  format:'真人竖屏短剧',decision:'hold',material:'buyer',rights:false,
};
const review = {...emptyReview(),logline:'English pitch marker',rationale:'English rationale marker',localization:'Localization marker',
  checks:{culture:{status:'supported',note:'Private reader interview marker'}}};

test('a buyer request is tied to the exact review and revision; private instructions stay out of exports',() => {
  const original = {id:'mandate-2',revision:3,buyer:context.buyer,market:'en-GB',format:context.format,
    genre:'悬疑',requireUnadapted:true,audience:'private demographic',constraints:'private budget',contactRef:'private email'};
  const brief = proposalRequirements(original);
  assert.equal(brief.contactRef,undefined);
  assert.equal(proposalRequirements({...original,buyer:'a'.repeat(101)}),null);
  assert.ok(proposalRequirements({...original,buyer:'a'.repeat(100)}));
  const checked = (key,data) => validSnapshot({version:1,market:'en-GB',records:[[key,data]]},[context.chapter]);
  const item = {...review,brief};
  const key = sceneKey(context,brief.market,brief);
  assert.ok(checked(key,item));
  assert.notEqual(sceneKey(context,brief.market,{...brief,revision:4}),key);
  for (const edit of [{market:'en-US'},{buyer:'Changed'},{format:'二维动画短剧'},{revision:4},{id:'other-id'},
    {constraints:'x'.repeat(401)},{requireUnadapted:'yes'},{contactRef:'private email'}]) {
    assert.equal(checked(key,{...item,brief:{...brief,...edit}}),false);
  }
  assert.equal(checked(sceneKey(context,brief.market),item),false);
  assert.equal(checked(key,review),false);
  assert.ok(checked(sceneKey(context,brief.market),review));
  const approved = {...context,rights:true};
  assert.doesNotMatch(buildInternationalBrief(approved,brief.market,item),/private demographic|private budget|mandate-2/);
  assert.doesNotMatch(buildLocalizationTask(approved,brief.market,item),/private demographic|private budget|mandate-2/);
});

test('a UK guide request preserves its selected genres and revision through an international review snapshot',() => {
  const saved = {id:'guide-request',revision:4,buyer:context.buyer,market:'en-GB',format:context.format,
    genre:'any',genres:['古装','奇幻','家庭'],requireUnadapted:false,audience:'',constraints:'Internal production notes'};
  const brief = proposalRequirements(saved);
  const key = sceneKey(context,brief.market,brief);
  const data = JSON.parse(JSON.stringify({version:1,market:brief.market,records:[[key,{...review,brief}]]}));
  const [[savedKey,savedReview]] = data.records;
  assert.ok(validSnapshot(data,[context.chapter]));
  assert.equal(savedKey,key);
  assert.deepEqual(savedReview.brief,saved);
  assert.deepEqual(requestedGenres(savedReview.brief),saved.genres);
  assert.notEqual(key,sceneKey(context,brief.market,{...brief,revision:5}));
  assert.notEqual(key,sceneKey(context,'en-US',{...brief,market:'en-US'}));
  assert.match(buildInternationalBrief(context,brief.market,savedReview),/United Kingdom · English/);
  assert.doesNotMatch(buildInternationalBrief(context,brief.market,savedReview),/Internal production notes/);
  assert.deepEqual(requestedGenres(proposalRequirements({...saved,genre:'奇幻',genres:undefined})),['奇幻']);
  for (const changes of [{genres:['奇幻','奇幻']},{genres:['奇幻','unknown']},{genres:['奇幻']},
    {genre:'奇幻'},{market:'hongguo'},{format:'长篇或短片'}]) {
    assert.equal(proposalRequirements({...saved,...changes}),null);
  }
});

test('English brief preserves a hold, a reproducible locator, and scope for unapproved recipients', () => {
  const output = buildInternationalBrief(context,'en-US',review);
  assert.match(output,/Hold development/);
  assert.match(output,/nonempty paragraph 3/);
  assert.match(output,/United States · English/);
  assert.match(output,/Cultural context · Supported by editorial evidence/);
  assert.doesNotMatch(output,/marker|他把票翻了过来。|Pilot the selected scene/);
  assert.doesNotMatch(buildInternationalBrief({...context,rights:true,buyer:''},'en-US',review),/marker/);
});
test('cleared buyer receives prepared English copy and identified source; private evidence remains private',() => {
  const output = buildInternationalBrief({...context,rights:true},'en-GB',review);
  assert.match(output,/United Kingdom · English/);
  assert.match(output,/English pitch marker/);
  assert.match(output,/English rationale marker/);
  assert.match(output,/他把票翻了过来。/);
  assert.doesNotMatch(output,/Private reader/);
});
test('the full adopted scene appears only in the cleared international copy',() => {
  const quote = '她翻开账本。'.repeat(40) + '🛳两张票对上了。';
  const source = {...context,quote,sourceText:quote,range:{start:0,end:quote.length},
    chapter:{...context.chapter,start:0,end:quote.length},adoptedPassage:true};
  assert.ok(buildInternationalBrief({...source,rights:true},'en-US',review).includes(quote));
  assert.ok(!buildInternationalBrief(source,'en-US',review).includes('她翻开账本'));
  assert.ok(!buildInternationalBrief({...source,rights:true,adoptedPassage:false},'en-US',review).includes(quote));
});
test('a selected status needs a written observation and open items remain actionable',() => {
  assert.equal(observedStatus({status:'supported',note:'  '}),'pending');
  assert.equal(observedStatus({status:'revise',note:'Unclear staging'}),'revise');
  const output = buildInternationalBrief(context,'en-US',emptyReview());
  for (const {label,test} of dimensions) {
    assert.ok(output.includes(label[1] + ' · Open'));
    assert.ok(output.includes(test[1]));
  }
});
test('evidence notes require both explicit inclusion and passage clearance for a named buyer', () => {
  const shared = structuredClone(review);
  shared.checks.culture.include = true;
  assert.match(buildInternationalBrief({...context,rights:true},'en-US',shared),/Editor note \(original language\) · Private reader interview marker/);
  assert.doesNotMatch(buildInternationalBrief(context,'en-US',shared),/Private reader interview marker/);
  assert.doesNotMatch(buildInternationalBrief({...context,rights:true,buyer:''},'en-US',shared),/Private reader interview marker/);
  assert.doesNotMatch(buildLocalizationTask({...context,rights:true},'en-US',shared),/Private reader interview marker/);
});
test('localization task omits all manuscript and free text even when buyer has clearance',() => {
  const output = buildLocalizationTask({...context,rights:true},'en-GB',review);
  assert.doesNotMatch(output,/原稿|第一章|他把票翻了过来。|marker|Test buyer/);
  assert.match(output,/request them before drafting/);
  assert.match(output,/Hold development/);
});
test('evidence keys and snapshots bind recipient, territory, format and exact passage',() => {
  const key = sceneKey(context,'en-US');
  const records = [[key,review]];
  const validated = data => validSnapshot(data,[context.chapter]);
  assert.ok(validated({version:1,market:'en-US',records}));
  assert.ok(validated(undefined));
  for (const changed of [{buyer:'Another buyer'},{format:'AIGC 竖屏短剧'},{range:{start:8,end:context.range.end}}]) {
    assert.notEqual(key,sceneKey({...context,...changed},'en-US'));
  }
  assert.notEqual(key,sceneKey(context,'en-GB'));
  assert.equal(validated({version:1,market:'en-US',records:[...records,...records]}),false);
  const invalidKey = sceneKey({...context,range:{start:-1,end:6}},'en-US');
  assert.equal(validated({version:1,market:'en-US',records:[[invalidKey,review]]}),false);
  assert.equal(validated({version:1,market:'en-US',records:[[key,{...review,checks:{culture:{status:'certified',note:'bad key'}}}]]}),false);
});

test('only supported development pilots can enter the English brief from a URL', () => {
  assert.deepEqual(platformPilotFromHash('#cooperation?market=us&channel=youtube&route=development'),
    {market:'en-US',channel:'youtube',route:'development'});
  assert.deepEqual(platformPilotFromHash('#cooperation?market=uk&channel=tiktok&route=development&note=private'),
    {market:'en-GB',channel:'tiktok',route:'development'});
  for (const hash of ['#cooperation', '#global-desk?market=us&channel=youtube&route=development',
    '#cooperation?market=es&channel=tiktok&route=development', '#cooperation?market=uk&channel=constructor&route=development',
    '#cooperation?market=us&channel=youtube&route=distribution', '#cooperation?market=us&channel=youtube',
    '#cooperation?market=us&market=uk&channel=youtube&route=development']) {
    assert.equal(platformPilotFromHash(hash),null,hash);
  }
});

test('a saved pilot must match the destination market and contain neutral platform context only', () => {
  const key = sceneKey(context,'en-US');
  const platformPilot = {market:'en-US',channel:'youtube',route:'development'};
  const snapshot = pilot => ({version:1,market:'en-US',records:[[key,{...review,platformPilot:pilot}]]});
  assert.ok(validSnapshot(JSON.parse(JSON.stringify(snapshot(platformPilot))),[context.chapter]));
  assert.ok(validSnapshot(snapshot(undefined),[context.chapter]));
  for (const change of [{market:'en-GB'},{channel:'other'},{channel:{toString:null}},{route:'distribution'},{notes:'private'}]) {
    assert.equal(validSnapshot(snapshot({...platformPilot,...change}),[context.chapter]),false);
  }
});

test('platform evidence and the pilot task travel without exposing an uncleared manuscript', () => {
  const youtube = {...review,platformPilot:{market:'en-US',channel:'youtube',route:'development'}};
  const tiktok = {...review,platformPilot:{market:'en-GB',channel:'tiktok',route:'development'}};
  for (const output of [buildInternationalBrief(context,'en-US',youtube),buildLocalizationTask(context,'en-US',youtube)]) {
    assert.match(output,/Discovery pilot · YouTube Shorts/);
    assert.match(output,/support\.google\.com\/youtube\/answer\/15424877/);
    assert.ok(output.includes(channelProfiles.youtube.test[1]));
    assert.match(output,/approved in the target-language reader test/);
    assert.match(output,/Hold development/);
    assert.doesNotMatch(output,/TikTok|marker|他把票翻了过来。/);
  }
  for (const output of [buildInternationalBrief(context,'en-GB',tiktok),buildLocalizationTask(context,'en-GB',tiktok)]) {
    assert.match(output,/Discovery pilot · TikTok/);
    assert.ok(output.includes(channelProfiles.tiktok.test[1]));
    assert.match(output,/approved in the target-language reader test/);
    assert.match(output,/support\.tiktok\.com\/en\/using-tiktok\/exploring-videos\/how-tiktok-recommends-content/);
    assert.doesNotMatch(output,/YouTube|marker|他把票翻了过来。/);
  }
  assert.doesNotMatch(buildInternationalBrief(context,'en-US',tiktok),/Discovery pilot/);
});
