import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getBuyerDecision } from './editorial-decision.mjs';

const review = { chapterId: 'ch-1', reason: 'The disputed count is visible.', uncertainty: 'Can viewers read the tickets?' };

test('a pilot recommendation follows the reviewed chapter and requires its rationale', () => {
  const assessment = {...review, decision: 'pilot'};
  assert.equal(getBuyerDecision({assessment, chapterId: 'ch-1'}), 'pilot');
  assert.equal(getBuyerDecision({assessment, chapterId: 'ch-2'}), 'other-chapter');
  for (const draft of [null, {...assessment, reason: '  '}, {...assessment, chapterId: ''}, {...review, decision: ''}]) {
    assert.equal(getBuyerDecision({assessment: draft, chapterId: 'ch-1', reply: {decision: 'pilot'}}), 'unreviewed');
  }
});

test('a manuscript-wide hold or revision applies to every chapter', () => {
  for (const decision of ['revise', 'hold']) {
    for (const chapterId of ['ch-1', 'ch-2']) {
      assert.equal(getBuyerDecision({assessment: {...review, decision}, chapterId, reply: {decision: 'pilot'}}), decision);
    }
  }
});

test('the more restrictive editorial or author decision controls the next step', () => {
  for (const [editor, author, expected] of [
    ['pilot', 'hold', 'hold'], ['hold', 'revise', 'hold'], ['revise', 'hold', 'hold'],
    ['pilot', 'revise', 'revise'], ['', 'hold', 'hold'], ['', 'revise', 'revise'],
  ]) {
    const assessment = {...review, decision: editor};
    assert.equal(getBuyerDecision({assessment, chapterId: review.chapterId, reply: {decision: author}}), expected);
  }
});
