import { samples } from './samples.mjs';
import { analyzeManuscript } from './manuscript.mjs';

export function newBatch() {
  return { id:crypto.randomUUID(), revision:0, name:'', client:'', kind:'practice', brief:'', slots:2,
    maxCast:'', maxLocations:'', maxCost:'', entries:[], baseline:'', assisted:'', support:'', comparable:false, timingNote:'',
    quote:'', quoteDecision:'pending', paid:'', order:'', receipt:'' };
}

export function newEntry(candidate) {
  return { projectId:candidate.projectId, fingerprint:candidate.fingerprint, title:candidate.title,
    outcome:'pending', rank:'', fit:'', rights:'unknown', reviewNote:'',
    cast:'', locations:'', cost:'', estimateSource:'',
    producer:'pending', reading:'unknown', feedback:'', source:'' };
}

export function orderedEntries(batch) {
  const groups = {pick:0,pending:1,hold:2};
  return [...batch.entries].sort((a,b) => groups[a.outcome] - groups[b.outcome] ||
    (a.outcome === 'pick' ? Number(a.rank) - Number(b.rank) : 0));
}

const normalized = text => text.replace(/\s+/gu,'');
const demoTexts = new Set(samples.map(sample => normalized(sample.text)));
export const isPracticeText = text => demoTexts.has(normalized(text));

export function locateSelection(text, quotation) {
  const excerpt = quotation.trim();
  if (!excerpt || excerpt.length > 300) throw new Error('citation');
  const start = text.indexOf(excerpt);
  if (start < 0 || text.indexOf(excerpt,start + 1) !== -1) throw new Error('citation');
  const end = start + excerpt.length;
  const chapter = analyzeManuscript(text).chapters.find(ch => ch.start <= start && ch.end >= end);
  if (!chapter) throw new Error('citation');
  return {excerpt,start,end,chapterId:chapter.id,chapterTitle:chapter.title};
}

const resources = [['cast','maxCast'],['locations','maxLocations'],['cost','maxCost']];
export function resourceChecks(batch, entry) {
  return resources.map(([key,limit]) => {
    const cap = batch[limit], estimate = entry[key];
    const known = !blank(cap) && !blank(estimate);
    return {key,cap,estimate,state:blank(cap) ? 'uncapped' : !known ? 'unknown' :
      Number(estimate) > Number(cap) ? 'over' : 'within'};
  });
}

function blank(value) { return value === '' || value == null; }
function numeric(value, max, places) {
  if (!['string','number'].includes(typeof value) || !/^\d+(?:\.\d+)?$/u.test(String(value))) return false;
  return Number(value) <= max && (String(value).split('.')[1]?.length || 0) <= places;
}

export function batchError(batch) {
  if (!batch.name.trim() || !batch.brief.trim() || (batch.kind === 'live' && !batch.client.trim())) return 'brief';
  if (!['practice','live'].includes(batch.kind) || !numeric(batch.slots,999,0) || Number(batch.slots) < 1) return 'slots';
  if (resources.some(([key,limit]) => !blank(batch[limit]) && !numeric(batch[limit],1e9,key === 'cost' ? 2 : 0))) return 'resource';
  const ranks = new Set(), ids = new Set();
  for (const entry of batch.entries) {
    if (!entry.projectId || ids.has(entry.projectId)) return 'duplicate';
    ids.add(entry.projectId);
    if (resources.some(([key]) => !blank(entry[key]) && !numeric(entry[key],1e9,key === 'cost' ? 2 : 0))) return 'resource';
    if (resources.some(([key]) => !blank(entry[key])) && !entry.estimateSource.trim()) return 'estimateSource';
    if (!['pending','pick','hold'].includes(entry.outcome) ||
      !['unknown','internal','restricted'].includes(entry.rights) ||
      !['pending','try','more','stop'].includes(entry.producer) ||
      !['unknown','independent','discussed'].includes(entry.reading)) return 'choice';
    if (entry.outcome !== 'pending' && !entry.fit.trim()) return 'fit';
    if (entry.outcome === 'pick') {
      if (!numeric(entry.rank,Number(batch.slots),0) || Number(entry.rank) < 1 || ranks.has(Number(entry.rank))) return 'rank';
      ranks.add(Number(entry.rank));
    }
    if (entry.producer !== 'pending' && (!entry.feedback.trim() || !entry.source.trim())) return 'feedback';
  }
  if (['baseline','assisted','support'].some(key => !blank(batch[key]) && !numeric(batch[key],1e7,0))) return 'minutes';
  if (batch.comparable && (blank(batch.baseline) || blank(batch.assisted) || !batch.timingNote.trim())) return 'baseline';
  if (['quote','paid'].some(key => !blank(batch[key]) && !numeric(batch[key],1e9,2))) return 'amount';
  if (!['pending','accepted','declined'].includes(batch.quoteDecision) ||
      (batch.quoteDecision !== 'pending' && blank(batch.quote))) return 'quote';
  if (Number(batch.paid) > 0 && (!batch.receipt.trim() || !batch.order.trim() || !batch.entries.length)) return 'receipt';
  return '';
}

export function pilotMetrics(batch, savedBatches) {
  const paidOrders = new Set(savedBatches.filter(other => other.kind === 'live' &&
    other.client.trim() === batch.client.trim() && Number(other.paid) > 0 && other.receipt.trim() && other.order.trim())
    .map(other => other.order.trim()));
  const counts = {pending:0,try:0,more:0,stop:0};
  for (const entry of batch.entries) counts[entry.producer]++;
  const comparable = batch.comparable && batch.timingNote.trim() && !blank(batch.baseline) && !blank(batch.assisted);
  return { counts, minutesDifference:comparable ? Number(batch.baseline) - Number(batch.assisted) : null,
    orders:batch.kind === 'live' ? paidOrders.size : null };
}
