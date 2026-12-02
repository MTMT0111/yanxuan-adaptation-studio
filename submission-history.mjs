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
