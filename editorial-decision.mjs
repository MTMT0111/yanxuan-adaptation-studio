export function getBuyerDecision({ assessment, chapterId, reply }) {
  const reviewed = assessment?.chapterId && typeof assessment.reason === 'string' && assessment.reason.trim();
  const editorial = reviewed ? assessment.decision : undefined;
  if (editorial === 'hold' || reply?.decision === 'hold') return 'hold';
  if (editorial === 'revise' || reply?.decision === 'revise') return 'revise';
  if (editorial !== 'pilot') return 'unreviewed';
  return assessment.chapterId === chapterId ? 'pilot' : 'other-chapter';
}
