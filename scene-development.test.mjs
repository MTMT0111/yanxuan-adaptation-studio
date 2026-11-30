import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { samples } from './samples.mjs';
import { generateScene, prepareScene, validateScene, sceneMarkdown } from './scene-development.mjs';
import { prepareBrowserScene } from './scene-core.mjs';

const text = samples[0].text;
const sample = JSON.parse(await readFile(new URL('./docs/demo/scene-draft.json', import.meta.url)));
const card = prepareScene({text,chapter:1,range:[11,126]});

test('each citation maps to the exact source range, and only the selected passage is sent', async () => {
  assert.equal(card.evidence.length,2);
  for(const e of card.evidence) assert.equal(text.slice(e.start,e.end),e.text);
  let called = false;
  const result = await generateScene(card,'deepseek',{apiKey:'fake-local-unit-key',model:'deepseek-flash'},async (url, request) => {
    called = true;
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const sent = JSON.parse(JSON.parse(request.body).messages[1].content);
    assert.deepEqual(sent.evidence,card.evidence.map(({id,text})=>({id,text})));
    assert(!request.body.includes('母亲失踪三天'));
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(sample)}}]});
  });
  assert(called);
  assert.equal(result.status,'待编辑复核');
  assert(sceneMarkdown(result).includes('AIGC 预演'));
});
test('altered manuscript, out-of-bounds ranges, invalid quotes, and unknown evidence fail validation', () => {
  const changed = prepareScene({text:text.replace('两小时','四小时'),chapter:1,range:[11,126]});
  assert.throws(()=>validateScene(changed,sample),/指纹/);
  assert.throws(()=>prepareScene({text,chapter:1,range:[0,9999]}),/范围|选段/);
  for(const override of [{text:'并未说过这句话。'}, {evidenceId:'S8'}, {by:'不存在的角色'}]) {
    const draft = structuredClone(sample);
    Object.assign(draft.beats[1],override);
    assert.throws(()=>validateScene(card,draft));
  }
});
test('model outputs are never accepted if truncated or invalid, and missing configuration makes no request', async () => {
  await assert.rejects(generateScene(card,'ark',{},()=>assert.fail('network')),/配置/);
  await assert.rejects(generateScene(card,'deepseek',{apiKey:'fake-local-unit-key',model:'deepseek-flash'},async()=>Response.json({
    choices:[{finish_reason:'length',message:{content:JSON.stringify(sample)}}],
  })),/完整/);
});
test('browser and server produce the same evidence and fingerprint for a scene', async () => {
  const input = {text,chapter:1,range:[11,126]};
  const browserCard = await prepareBrowserScene(input);
  assert.deepEqual(browserCard,card);
  assert.equal(sceneMarkdown(validateScene(browserCard,sample)),sceneMarkdown(validateScene(card,sample)));

  const replacements = {text:text.replace('两小时','两时📽'),chapter:1,range:[11,126]};
  const other = await prepareBrowserScene(replacements);
  assert.deepEqual(other,prepareScene(replacements));
  assert.throws(()=>validateScene(other,sample),/指纹/);
  await assert.rejects(prepareBrowserScene({...input,range:[0,9999]}),/范围|选段/);

  const split = replacements.text.indexOf('📽') + 1;
  await assert.rejects(prepareBrowserScene({...replacements,range:[split,split + 40]}),/UTF-16/);
});
