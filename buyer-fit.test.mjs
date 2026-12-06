import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeBrief,normalizeSupply,assessBuyerFit} from './buyer-fit.mjs';

const brief = {buyer:'UK editor',market:'en-GB',genre:'悬疑',format:'真人竖屏短剧',requireUnadapted:true,audience:'adult readers',constraints:'one set'};
const source = {sourceType:'author',sourceRef:'private intake record',willingness:'open',contactRef:'private response',formats:['真人竖屏短剧'],genre:'悬疑'};
const candidate = {decision:'shortlist',adaptationStatus:'unadapted',summary:{genre:'悬疑',excerpt:'private manuscript excerpt'},supply:source};
const outcome = (overrides, supply = source) => assessBuyerFit(brief,{...candidate,...overrides,supply});

test('validates the request and the provenance for known supply and author states', () => {
  assert.deepEqual(normalizeBrief(brief),brief);
  assert.throws(() => normalizeBrief({...brief,buyer:' '}));
  assert.throws(() => normalizeBrief({...brief,market:'unsupported'}));
  assert.throws(() => normalizeSupply({...source,sourceRef:' '}));
  assert.throws(() => normalizeSupply({...source,willingness:'declined',contactRef:''}));
  assert.throws(() => normalizeSupply({...source,formats:['unreviewed format']}));
  assert.deepEqual(normalizeSupply({...source,formats:[...source.formats,...source.formats]}),source);
});

test('eligible for internal review still requires named-buyer rights and qualitative checks', () => {
  const result = outcome({});
  assert.equal(result.status,'review');
  assert.equal(result.reasons.find(r => r.code === 'rights').state,'manual');
  assert.equal(result.reasons.find(r => r.code === 'constraints').state,'manual');
  for (const text of [source.sourceRef,source.contactRef,candidate.summary.excerpt]) assert.ok(!JSON.stringify(result).includes(text));
});

test('reads pre-migration candidates without verified supply, avoids invented classifications', () => {
  const result = assessBuyerFit(brief,{decision:'pending',summary:{genre:'待判定'}});
  assert.equal(result.status,'missing');
  for (const code of ['editor','source','author','adaptation','genre','format']) assert.equal(result.reasons.find(r => r.code === code).state,'missing');
  assert.equal(outcome({summary:{genre:'现实'}},{...source,genre:''}).status,'missing');
  assert.equal(outcome({},{...source,genre:''}).reasons.find(r => r.code === 'genre').state,'manual');
  assert.equal(outcome({},{...source,contactRef:' '}).status,'missing');
});

test('editorial hold, author decline or an explicit requirement mismatch takes precedence', () => {
  for (const change of [{willingness:'declined'},{formats:['二维动画短剧']},{genre:'现实'}]) {
    assert.equal(outcome({decision:'pending'},{...source,...change}).status,'excluded');
  }
  for (const change of [{decision:'hold'},{adaptationStatus:'adapted'}]) assert.equal(outcome(change).status,'excluded');
  const relaxed = assessBuyerFit({...brief,requireUnadapted:false,genre:'any'},{...candidate,adaptationStatus:'adapted',supply:{...source,genre:'现实'}});
  assert.equal(relaxed.status,'review');
});

test('awaiting manuscript material records a completed first read and blocks buyer advancement',()=>{
  const fit=outcome({decision:'insufficient'});
  assert.equal(fit.status,'missing');
  const editor=fit.reasons.find(reason=>reason.code==='editor');
  assert.equal(editor.state,'missing');
  assert.match(editor.zh,/等候补充材料/);
});

test('local requests retain the guide’s platform, combined form and genre choices', () => {
  const local = normalizeBrief({...brief,market:'hongguo',genre:'any',genres:['古装','悬疑','古装'],format:'长篇或短片'});
  assert.equal(local.market,'hongguo');
  assert.deepEqual(local.genres,['古装','悬疑']);
  const film = {...candidate,supply:{...source,genre:'古装',formats:['电影或短片概念场']}};
  assert.equal(assessBuyerFit(local,film).status,'review');
  assert.match(assessBuyerFit(local,film).reasons.find(row=>row.code==='rights').en,/Hongguo/);
  assert.equal(assessBuyerFit(local,{...film,supply:{...film.supply,genre:'家庭'}}).status,'excluded');
  assert.equal(assessBuyerFit(local,{...film,supply:{...film.supply,formats:['真人竖屏短剧']}}).status,'excluded');
  const anyMarket = normalizeBrief({...brief,market:'any'});
  assert.match(assessBuyerFit(anyMarket,candidate).reasons.find(row=>row.code==='rights').en,/Identify the market/);
});
