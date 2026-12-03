// Anonymous pilot records. The reference decision is recorded independently of the first read.
export const pilotVersion = 'screening-pilot/1';

function field(value, max, code) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw Error(code);
  return value.trim();
}
function option(value, allowed, code) {
  if (!allowed.includes(value)) throw Error(code);
  return value;
}
function decision(fields, reference) {
  const raw = fields.minutes;
  const minutes = raw == null || (typeof raw === 'string' && raw.trim() === '') ? null : Number(raw);
  if (minutes !== null && (!['number','string'].includes(typeof raw) || !Number.isFinite(minutes) || minutes <= 0 || minutes > 10080)) throw Error('minutes');
  return {
    verdict: option(fields.verdict, reference ? ['advance','hold','insufficient'] : ['advance','hold'], 'verdict'),
    evidence: field(fields.evidence, 240, 'evidence'),
    minutes,
  };
}
export function openPilotRecord(fields, timestamp = new Date().toISOString()) {
  const code = field(fields.code, 40, 'code').toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(code)) throw Error('code');
  return {
    code, batch: field(fields.batch, 48, 'batch'), version: field(fields.version, 40, 'version'),
    scope: field(fields.scope, 80, 'scope'),
    group: option(fields.group,['holdout','practice'],'group'),
    arm: option(fields.arm,['tool','manual'],'arm'),
    screen: decision(fields,false), reference: null, revision: 1, updatedAt: timestamp, corrections: [],
  };
}
export function recordPilotReference(row, fields, timestamp = new Date().toISOString()) {
  if (row.reference && row.reference.verdict !== 'insufficient') throw Error('locked');
  const reference = decision(fields,true);
  const corrections = row.reference ? [...row.corrections, {stage:'reference', reason:'completed-reference', previous:row.reference, at:timestamp}] : row.corrections;
  return {...row, reference, corrections, revision:row.revision+1, updatedAt:timestamp};
}
export function correctPilotDecision(row, stage, fields, reason, timestamp = new Date().toISOString()) {
  option(stage,['screen','reference'],'stage');
  if (!row[stage]) throw Error('missing');
  const next = decision(fields,stage === 'reference');
  if (JSON.stringify(next) === JSON.stringify(row[stage])) throw Error('unchanged');
  const correction = {stage, reason:field(reason,180,'reason'), previous:row[stage], at:timestamp};
  return {...row, [stage]:next, corrections:[...row.corrections,correction], revision:row.revision+1, updatedAt:timestamp};
}
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b)=>a-b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2;
}
function ratio(numerator, denominator) {
  return {numerator,denominator,value:denominator ? numerator/denominator : null};
}
export function summarizePilot(records, batch, arm) {
  option(arm,['tool','manual'],'arm');
  const rows = records.filter(row => row.batch === batch && row.arm === arm && row.group === 'holdout');
  const matrix = {tp:0,fp:0,fn:0,tn:0};
  let pending=0, insufficient=0, originalAgreements=0, originalPairs=0;
  for (const {screen,reference,corrections} of rows) {
    const firstScreen=corrections.find(edit=>edit.stage==='screen')?.previous || screen;
    const firstReference=corrections.find(edit=>edit.stage==='reference' && edit.previous.verdict!=='insufficient')?.previous || reference;
    if (firstReference && firstReference.verdict!=='insufficient') {
      originalPairs++;
      if (firstScreen.verdict===firstReference.verdict) originalAgreements++;
    }
    if (!reference) {pending++;continue;}
    if (reference.verdict === 'insufficient') {insufficient++;continue;}
    if (screen.verdict === 'advance') matrix[reference.verdict === 'advance' ? 'tp' : 'fp']++;
    else matrix[reference.verdict === 'advance' ? 'fn' : 'tn']++;
  }
  const {tp,fp,fn,tn} = matrix;
  const times = rows.map(row=>row.screen.minutes).filter(v=>Number.isFinite(v));
  return {
    enrolled:rows.length, paired:tp+fp+fn+tn, pending, insufficient, matrix,
    originalAgreement:ratio(originalAgreements,originalPairs),
    precision:ratio(tp,tp+fp), falsePositiveRate:ratio(fp,fp+tn), missRate:ratio(fn,fn+tp),
    readingMinutes:{count:times.length,median:median(times)},
  };
}
export function exportPilot(records, batch) {
  const rows=records.filter(row=>row.batch===batch);
  return {schema:pilotVersion,exportedAt:new Date().toISOString(),batch,
    comparisonTarget:'independent-editorial-reference',minutes:'active-first-read',
    holdout:{tool:summarizePilot(rows,batch,'tool'), manual:summarizePilot(rows,batch,'manual')},
    records:rows};
}
