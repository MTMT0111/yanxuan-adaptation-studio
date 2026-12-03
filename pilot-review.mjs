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
function decision(fields) {
  const raw = fields.minutes;
  const minutes = raw == null || (typeof raw === 'string' && raw.trim() === '') ? null : Number(raw);
  if (minutes !== null && (!['number','string'].includes(typeof raw) || !Number.isFinite(minutes) || minutes <= 0 || minutes > 10080)) throw Error('minutes');
  return {
    verdict: option(fields.verdict, ['advance','hold','insufficient'], 'verdict'),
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
    screen: decision(fields), reference: null, revision: 1, updatedAt: timestamp, corrections: [],
  };
}
function requireSameMaterial(row, fields) {
  for (const key of ['version','scope']) {
    if (fields[key] !== undefined && fields[key] !== row[key]) throw Error('different-material');
  }
}
export function recordPilotReference(row, fields, timestamp = new Date().toISOString()) {
  requireSameMaterial(row,fields);
  if (row.reference && row.reference.verdict !== 'insufficient') throw Error('locked');
  const reference = decision(fields);
  const corrections = row.reference ? [...row.corrections, {stage:'reference', reason:'completed-reference', previous:row.reference, at:timestamp}] : row.corrections;
  return {...row, reference, corrections, revision:row.revision+1, updatedAt:timestamp};
}
export function completePilotScreen(row, fields, timestamp = new Date().toISOString()) {
  requireSameMaterial(row,fields);
  if (row.screen.verdict !== 'insufficient') throw Error('locked');
  option(fields.verdict, ['advance','hold'], 'verdict');
  const screen = decision({...fields, minutes:row.screen.minutes});
  const completion = {stage:'screen', reason:'completed-screen', previous:row.screen, at:timestamp};
  return {...row, screen, corrections:[...row.corrections,completion], revision:row.revision+1, updatedAt:timestamp};
}
export function correctPilotDecision(row, stage, fields, reason, timestamp = new Date().toISOString()) {
  option(stage,['screen','reference'],'stage');
  if (!row[stage]) throw Error('missing');
  const next = decision(fields);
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
function firstClearVerdict(row, stage) {
  const prior = row.corrections.find(edit=>edit.stage===stage && edit.previous.verdict!=='insufficient');
  return (prior?.previous || row[stage]).verdict;
}
export function summarizePilot(records, batch, arm) {
  option(arm,['tool','manual'],'arm');
  const rows = records.filter(row => row.batch === batch && row.arm === arm && row.group === 'holdout');
  const matrix = {tp:0,fp:0,fn:0,tn:0};
  let pending=0, insufficient=0, screenInsufficient=0, referenceInsufficient=0, originalAgreements=0;
  for (const row of rows) {
    const {screen,reference} = row;
    if (!reference) pending++;
    if (screen.verdict === 'insufficient') screenInsufficient++;
    if (reference?.verdict === 'insufficient') referenceInsufficient++;
    if (screen.verdict === 'insufficient' || reference?.verdict === 'insufficient') {insufficient++;continue;}
    if (!reference) continue;
    if (firstClearVerdict(row,'screen') === firstClearVerdict(row,'reference')) originalAgreements++;
    if (screen.verdict === 'advance') matrix[reference.verdict === 'advance' ? 'tp' : 'fp']++;
    else matrix[reference.verdict === 'advance' ? 'fn' : 'tn']++;
  }
  const {tp,fp,fn,tn} = matrix;
  const paired = tp+fp+fn+tn;
  const times = rows.map(row=>row.screen.minutes).filter(v=>Number.isFinite(v));
  return {
    enrolled:rows.length, paired, pending, insufficient, screenInsufficient, referenceInsufficient, matrix,
    originalAgreement:ratio(originalAgreements,paired),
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
