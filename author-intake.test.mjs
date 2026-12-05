import assert from 'node:assert/strict';
import test from 'node:test';
import { makeAuthorSubmission, readAuthorSubmission } from './author-intake.mjs';

const manuscript = '她把两张存根放到窗下。'.repeat(12);
const file = packet => new Blob([JSON.stringify(packet)]);

test('a private handoff retains the submission ID, author and exact original manuscript', async () => {
  const packet = makeAuthorSubmission(' 渡口 ', ' 林平 ', manuscript);
  assert.equal(packet.title, '渡口');
  assert.equal(packet.submission.authorAlias, '林平');
  assert.equal(packet.text, manuscript);
  assert.deepEqual(await readAuthorSubmission(file(packet)), packet);
  assert.notEqual(makeAuthorSubmission('渡口', '林平', manuscript).submission.id, packet.submission.id);
});

test('invalid private handoffs are declined without assigning a replacement submission ID', async () => {
  const packet = makeAuthorSubmission('渡口', '林平', manuscript);
  for (const invalid of [{...packet,version:2}, {...packet,type:'unrelated'}, {...packet,text:'太短'},
    {...packet,submission:{authorAlias:'林平'}}, {...packet,submission:{...packet.submission,id:'bad'}}]) {
    await assert.rejects(readAuthorSubmission(file(invalid)));
  }
  await assert.rejects(readAuthorSubmission(new Blob(['{'])));
  await assert.rejects(readAuthorSubmission({size:1_900_001}), /过大/);
});
