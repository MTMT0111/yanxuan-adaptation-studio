// Version numbers identify the actual recipient copy, including any redactions.
export function submissionId(fingerprint, practice, selection) {
  const prefix = practice ? 'practice-' : 'live-';
  return prefix + fingerprint + (selection ? ':' + selection.batchId + ':' + selection.projectId : '');
}

export function appendSubmission(record, brief, reason, time) {
  const events = record.events;
  const previous = events.filter(event => event.brief);
  const last = previous.at(-1);
  if (last && JSON.stringify(last.brief) === JSON.stringify(brief)) throw new Error('unchanged');
  if (events.length && !reason.trim()) throw new Error('revisionReason');
  return {...record, events:[...events, {stage:'submitted', version:previous.length + 1,
    time, reference:reason.trim(), brief}]};
}

export function appendResponse(record, {stage,version,feedback,reference,reading}, time) {
  const versions = record.events.filter(event => event.brief);
  if (versions.length && !versions.some(event => event.version === version)) throw new Error('version');
  if (!['evidence','held','agreed','started'].includes(stage) || !reference.trim() ||
      !feedback.trim() || !['independent','discussed','unknown'].includes(reading)) throw new Error('feedback');
  return {...record,events:[...record.events,{stage,version:versions.length ? version : null,
    time,feedback:feedback.trim(),reference:reference.trim(),reading}]};
}
