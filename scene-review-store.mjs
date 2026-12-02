import {makeBallot} from './scene-ballot.mjs';

const dbName='yanxuan-independent-scene-reviews';
const storeName='ballots';

function projectKey(projectId) {
  if (typeof projectId!=='string' || !projectId.trim() || projectId.length>160) throw new Error('ballot-project');
  return projectId;
}

function checkedBallot(value) {
  if (!value || !Object.hasOwn(value,'version')) throw new Error('ballot-version');
  const {version,...fields}=value;
  const ballot=makeBallot(fields);
  if (version!==ballot.version) throw new Error('ballot-version');
  return ballot;
}

function openDatabase() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    let blocked=false;
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
    request.onblocked=()=>{
      blocked=true;
      reject(new Error('ballot-store-blocked'));
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

async function transact(mode,work) {
  const db=await openDatabase();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,mode);
      let result, failure;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(failure || tx.error || new Error('ballot-store-aborted'));
      work(tx.objectStore(storeName), value=>{result=value;}, error=>{failure=error;tx.abort();});
    });
  } finally {
    db.close();
  }
}

export async function getSceneBallots(projectId,fingerprint) {
  projectKey(projectId);
  if (typeof fingerprint!=='string' || !/^[a-f0-9]{64}$/u.test(fingerprint)) throw new Error('ballot-fingerprint');
  return transact('readonly',(store,done,abort)=>{
    const range=IDBKeyRange.bound([projectId,fingerprint,'A'],[projectId,fingerprint,'B']);
    const request=store.getAll(range);
    request.onsuccess=()=>{
      try {
        const slots={};
        for (const raw of request.result) {
          const ballot=checkedBallot(raw);
          if (ballot.fingerprint!==fingerprint) throw new Error('ballot-fingerprint');
          slots[ballot.slot]=ballot;
        }
        done(slots);
      } catch (error) { abort(error); }
    };
  });
}

export async function saveSceneBallot(projectId,ballot,expected=null) {
  projectKey(projectId);
  const next=checkedBallot(ballot);
  const prior=expected===null ? null : checkedBallot(expected);
  if (prior && (prior.slot!==next.slot || prior.fingerprint!==next.fingerprint)) throw new Error('ballot-conflict');
  const key=[projectId,next.fingerprint,next.slot];
  // The check and the write must share a transaction even when two tabs edit the same slot.
  return transact('readwrite',(store,done,abort)=>{
    const request=store.get(key);
    request.onsuccess=()=>{
      try {
        const current=request.result===undefined ? null : checkedBallot(request.result);
        const stored=JSON.stringify(current);
        if (stored===JSON.stringify(next)) { done(current); return; }
        if (stored!==JSON.stringify(prior)) { abort(new Error('ballot-conflict')); return; }
        store.put(next,key);
        done(next);
      } catch (error) { abort(error); }
    };
  });
}
