const version = 'scene-ballot-v1';
const fields = ['fingerprint','slot','chapterId','start','end','reason'];
const fingerprintPattern = /^[a-f0-9]{64}$/u;

function requireFields(object, keys) {
  if (!object || typeof object !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(object)) ||
      Reflect.ownKeys(object).length !== keys.length || keys.some(key=>!Object.hasOwn(object,key))) {
    throw new Error('ballot-fields');
  }
}

function normalize({fingerprint,slot,chapterId,start,end,reason}) {
  if (typeof fingerprint !== 'string' || !fingerprintPattern.test(fingerprint)) throw new Error('ballot-fingerprint');
  if (slot !== 'A' && slot !== 'B') throw new Error('ballot-slot');
  if (typeof reason !== 'string' || !/[^\s\p{Cf}]/u.test(reason) || reason.trim().length>500 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(reason) || !reason.isWellFormed()) throw new Error('ballot-reason');
  const abstention = chapterId === '' && start === null && end === null;
  if (!abstention && (typeof chapterId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/u.test(chapterId) ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<0 || end<=start || end-start>500)) {
    throw new Error('ballot-range');
  }
  return {version,fingerprint,slot,chapterId,start,end,reason:reason.trim()};
}

export function makeBallot(input) {
  requireFields(input,fields);
  return normalize(input);
}

function unpack(raw) {
  let value=raw;
  if (typeof raw === 'string') {
    if (raw.length>16384) throw new Error('ballot-size');
    try { value=JSON.parse(raw.replace(/^\uFEFF/u,'')); } catch { throw new Error('ballot-json'); }
  }
  requireFields(value,['version',...fields]);
  if (value.version !== version) throw new Error('ballot-version');
  return normalize(value);
}

// fingerprint is the SHA-256 already computed by the current manuscript intake.
export function readBallot(raw,{fingerprint,text,chapters}) {
  const ballot=unpack(raw);
  if (ballot.fingerprint !== fingerprint) throw new Error('ballot-fingerprint');
  if (typeof text !== 'string' || !Array.isArray(chapters)) throw new Error('ballot-source');
  if (ballot.start === null) return ballot;
  const chapter=chapters.find(item=>item.id===ballot.chapterId);
  if (!chapter || !Number.isSafeInteger(chapter.start) || !Number.isSafeInteger(chapter.end) ||
      chapter.start<0 || chapter.end>text.length || ballot.start<chapter.start || ballot.end>chapter.end) {
    throw new Error('ballot-range');
  }
  const quote=text.slice(ballot.start,ballot.end);
  if (!quote.isWellFormed() || !/[^\s\p{Cf}]/u.test(quote)) throw new Error('ballot-range');
  return ballot;
}

function overlaps(a,b) {
  return a.start !== null && b && a.chapterId===b.chapterId && Number.isSafeInteger(b.start) &&
    Number.isSafeInteger(b.end) && b.start>=0 && b.start<b.end && a.start<b.end && b.start<a.end;
}

export function compareBallots(first,second,rubric) {
  const a=unpack(first), b=unpack(second);
  if (a.fingerprint!==b.fingerprint) throw new Error('ballot-fingerprint');
  if (a.slot===b.slot) throw new Error('ballot-slot');
  if (!Array.isArray(rubric?.dimensions)) throw new Error('ballot-rubric');
  const rows=[a,b].sort((x,y)=>x.slot.localeCompare(y.slot)).map(ballot=>{
    const dimensions=[...new Set(rubric.dimensions
      .filter(dim=>dim.state==='cue' && overlaps(ballot,dim.evidence?.[0]))
      .map(dim=>dim.id))];
    return {slot:ballot.slot,hit:dimensions.length>0,dimensions};
  });
  return {agreement:Boolean(overlaps(a,b)),rows};
}
