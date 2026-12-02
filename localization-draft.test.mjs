import test from 'node:test';
import assert from 'node:assert/strict';
import { draftLocalization } from './localization-draft.mjs';

const input = {market:'en-US', format:'真人竖屏短剧', decision:'hold', passage:'验票员点出了二十七张票根。'};
const settings = {model:'test-endpoint', apiKey:'mock-localization-key'};
const draft = {logline:'A ticket clerk counts one extra stub.', rationale:'Hold this scene until the discrepancy is clear.', localization:'Test the word stub with a reader.'};
const completion = object => Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(object)}}]});

test('only the selected passage and its editorial context reach the configured provider', async () => {
  const result = await draftLocalization('ark', input, settings, async (url, init) => {
    assert.equal(new URL(url).hostname, 'ark.cn-beijing.volces.com');
    const payload = JSON.parse(init.body);
    assert.equal(payload.model, settings.model);
    assert.deepEqual(JSON.parse(payload.messages[1].content), {
      market:'en-US', format:'Live-action vertical drama', decision:'Hold development', passage:input.passage,
    });
    return completion(draft);
  });
  assert.deepEqual(result, {draft});
});

test('invalid fields, unconfigured models and unknown providers fail before sending any text', async () => {
  const noFetch = () => assert.fail('unexpected model request');
  for (const body of [null, [], {}, {...input, manuscript: input.passage}, {...input, passage:'   '},
    {...input, passage:'字'.repeat(1501)}, {...input,market:'xx'}, {...input,format:'__proto__'},
    {...input,decision:null}, {...input,format:['真人竖屏短剧']}]) {
    await assert.rejects(draftLocalization('ark',body,settings,noFetch),{code:'LOCALIZATION_INVALID_INPUT',status:400});
  }
  await assert.rejects(draftLocalization('ark',input,{},noFetch),{code:'MODEL_NOT_CONFIGURED',status:503});
  await assert.rejects(draftLocalization('unknown',input,{},noFetch),{code:'UNKNOWN_MODEL_PROVIDER',status:400});
});

test('malformed, oversized and sensitive provider replies yield a generic error', async () => {
  for (const fetchImpl of [
    async () => completion({...draft,other:'unexpected'}),
    async () => completion({...draft,localization:'   '}),
    async () => completion({...draft,rationale:'A'.repeat(801)}),
    async () => completion({...draft,logline:settings.apiKey}),
    async () => new Response(settings.apiKey, {status:403}),
    async () => {throw Error(settings.apiKey);},
  ]) {
    await assert.rejects(draftLocalization('ark',input,settings,fetchImpl),
      e => e.code === 'LOCALIZATION_FAILED' && e.status === 502 && !e.message.includes(settings.apiKey));
  }
});
