let database;
async function openRecords() {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open('adaptation-editor-decisions', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('submissions', {keyPath:'id'});
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(error => { database = undefined; throw error; });
  return database;
}

export async function submissionRecords(mode, work) {
  const db = await openRecords();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('submissions', mode);
    let result;
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = () => reject(tx.error || new Error('记录已变化，请重新查看。'));
    result = work(tx.objectStore('submissions'), tx);
  });
}

export function listSelectionSubmissions() {
  return submissionRecords('readonly',store => store.getAll()).then(rows => rows.filter(row => row.selection));
}

// Version numbers identify the actual recipient copy, including any redactions.
export function submissionId(fingerprint, practice, selection) {
  const prefix = practice ? 'practice-' : 'live-';
  return prefix + fingerprint + (selection ? ':' + selection.batchId + ':' + selection.projectId : '');
}

function completeCopy(brief) {
  return typeof brief?.text === 'string' && Boolean(brief.text.trim()) &&
    typeof brief.recipient === 'string' && Boolean(brief.recipient.trim());
}

export function submittedCopies(record) {
  return record.events.filter(e => e.stage === 'submitted' && Number.isSafeInteger(e.version) &&
    e.version > 0 && completeCopy(e.brief));
}

export function previousCopy(record,brief) {
  if (!record || !brief) return undefined;
  return submittedCopies(record).findLast(({brief:old}) =>
    (old.documentKind || 'proposal') === (brief.documentKind || 'proposal') &&
    (!old.locale || old.locale === brief.locale) && old.recipient.trim() === brief.recipient.trim());
}

export function appendSubmission(record, brief, reason, time) {
  if (!completeCopy(brief)) throw new Error('missingCopy');
  const last = previousCopy(record,brief);
  if (last?.brief.text === brief.text) throw new Error('unchanged');
  if (last && !reason.trim()) throw new Error('revisionReason');
  const version = record.events.reduce((max,e) => Number.isSafeInteger(e.version) ? Math.max(max,e.version) : max,0) + 1;
  return {...record, events:[...record.events, {stage:'submitted', version,
    time, reference:reason.trim(), brief:structuredClone(brief)}]};
}

export function appendResponse(record, {stage,version,feedback,reference,reading}, time) {
  const delivery = submittedCopies(record).find(event => event.version === version);
  if (!delivery) throw new Error('version');
  if (!['evidence','held','agreed','started'].includes(stage) || !reference.trim() ||
      !feedback.trim() || !['independent','discussed','unknown'].includes(reading)) throw new Error('feedback');
  return {...record,events:[...record.events,{stage,version,
    time,feedback:feedback.trim(),reference:reference.trim(),reading}]};
}

export function submissionMetrics(records) {
  const live = new Set(), started = new Set(), practice = new Set();
  let incomplete = 0;
  for (const record of records) {
    const copies = submittedCopies(record);
    incomplete += record.events.filter(e => e.stage === 'submitted').length - copies.length;
    if (!copies.length) continue;
    const work = record.id.split(':')[0];
    (record.practice ? practice : live).add(work);
    if (!record.practice && record.events.some(e => e.stage === 'started' && e.feedback?.trim() &&
        e.reference?.trim() && copies.some(copy => copy.version === e.version))) started.add(work);
  }
  return {count:live.size,started:started.size,practice:practice.size,incomplete};
}
