import { listSelectionSubmissions } from './submission-history.mjs';

const projectStore = 'projects';
const catalogStore = 'catalog';
const screeningStore = 'screening';
const buyerBriefStore = 'buyerBriefs';
let database;

function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('yanxuan-adaptation-projects', 5);
    request.onupgradeneeded = ({oldVersion}) => {
      if (oldVersion < 1) {
        request.result.createObjectStore(projectStore, { keyPath: 'id' });
        request.result.createObjectStore(catalogStore, { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        const screenings = request.result.createObjectStore(screeningStore, {keyPath:'projectId'});
        screenings.createIndex('fingerprint','fingerprint',{unique:true});
      }
      if (oldVersion < 5) request.transaction.objectStore(screeningStore).createIndex('submissionId','submission.id');
      // Either v3 layout may already contain one of these stores.
      for (const name of [buyerBriefStore,'selectionBatches']) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name,{keyPath:'id'});
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

async function transact(names, mode, work) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result;
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('Project storage transaction aborted.'));
    const abort = error => {
      failure = error;
      tx.abort();
    };
    try {
      work(tx, value => { result = value; }, abort);
    } catch (error) {
      abort(error);
    }
  });
}

function cleanString(value, name, max, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new TypeError('Invalid project ' + name + '.');
  }
  return value.trim();
}

function jsonObject(value, name) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Invalid project ' + name + '.');
  }
  const copy = JSON.parse(JSON.stringify(value));
  if (!copy || typeof copy !== 'object' || Array.isArray(copy)) {
    throw new TypeError('Invalid project ' + name + '.');
  }
  return copy;
}

function normaliseProject(record) {
  if (!record || typeof record.text !== 'string' || record.text.length > 300_000) {
    throw new TypeError('Invalid project manuscript.');
  }
  if (!Array.isArray(record.plans) || !record.plans.length) {
    throw new TypeError('A project requires at least one plan.');
  }
  const id = cleanString(record.id ?? crypto.randomUUID(), 'ID', 128);
  const name = cleanString(record.name, 'name', 160);
  const title = cleanString(record.title ?? '', 'title', 160, false) || name;
  const includedIds = new Set();
  const plans = record.plans.map(plan => {
    const planId = cleanString(plan?.id, 'plan ID', 128);
    if (includedIds.has(planId)) throw new TypeError('Duplicate project plan ID.');
    includedIds.add(planId);
    return {
      id: planId,
      name: cleanString(plan.name, 'plan name', 160),
      snapshot: jsonObject(plan.snapshot, 'plan snapshot'),
    };
  });
  const activePlanId = record.activePlanId ?? plans[0].id;
  if (!includedIds.has(activePlanId)) throw new TypeError('Invalid active project plan.');
  const revision = record.revision ?? 0;
  if (!Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid project revision.');
  return {
    id, name, title, text: record.text, sample: record.sample === true,
    notes: jsonObject(record.notes, 'review notes'), spec:jsonObject(record.spec,'adaptation format'),plans, activePlanId, revision,
  };
}

function metadata(project) {
  const { id, name, title, sample, plans, activePlanId, createdAt, updatedAt, revision } = project;
  return { id, name, title, sample, planCount: plans.length, activePlanId, createdAt, updatedAt, revision };
}

export function revisionConflict() {
  const error = new Error('The local project changed in another tab.');
  error.name = 'ProjectConflictError';
  return error;
}

export async function listProjects() {
  const catalog = await transact([catalogStore], 'readonly', (tx, setResult) => {
    const request = tx.objectStore(catalogStore).getAll();
    request.onsuccess = () => setResult(request.result);
  });
  return catalog.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
}

export function getProject(id) {
  const key = cleanString(id, 'ID', 128);
  return transact([projectStore], 'readonly', (tx, setResult) => {
    const request = tx.objectStore(projectStore).get(key);
    request.onsuccess = () => setResult(request.result ?? null);
  });
}

export function saveProject(record) {
  const project = normaliseProject(record);
  return transact([projectStore, catalogStore, screeningStore], 'readwrite', (tx, setResult, abort) => {
    const store = tx.objectStore(projectStore);
    const request = store.get(project.id);
    request.onsuccess = () => {
      const previous = request.result;
      if ((previous?.revision ?? 0) !== project.revision) {
        abort(revisionConflict());
        return;
      }
      const now = new Date().toISOString();
      const saved = {
        ...project, createdAt: previous?.createdAt ?? now, updatedAt: now,
        revision: project.revision + 1,
      };
      try {
        store.put(saved);
        tx.objectStore(catalogStore).put(metadata(saved));
        // The workbench detaches an edited manuscript. Other callers must not retain evidence for replaced text.
        if (previous && previous.text !== saved.text) {
          const screenings=tx.objectStore(screeningStore);
          const read=screenings.get(project.id);
          read.onsuccess=()=>{
            const row=read.result;
            if (row && (row.nextVersionId || row.parentProjectId || row.submission || row.decision==='insufficient')) {
              return abort(new Error('这份正文已关联投稿或索章记录。请另存项目，或在来稿初筛中接收补章。'));
            }
            screenings.delete(project.id);
          };
        }
        else if (previous && previous.title !== saved.title) {
          const screenings = tx.objectStore(screeningStore);
          const lookup = screenings.get(project.id);
          lookup.onsuccess = () => {
            const row = lookup.result;
            if (row) screenings.put({...row,title:saved.title,revision:row.revision + 1,updatedAt:now});
          };
        }
        setResult(saved);
      } catch (error) {
        abort(error);
      }
    };
  });
}

export function deleteProject(id, revision) {
  const key = cleanString(id, 'ID', 128);
  return transact([projectStore, catalogStore, screeningStore], 'readwrite', (tx, setResult, abort) => {
    const store = tx.objectStore(projectStore);
    const request = store.get(key);
    request.onsuccess = () => {
      if (!request.result) {
        setResult(false);
        return;
      }
      if (request.result.revision !== revision) {
        abort(revisionConflict());
        return;
      }
      const screenings=tx.objectStore(screeningStore);
      const current=screenings.get(key);
      current.onsuccess=()=>{
        const row=current.result;
        if (row?.nextVersionId) return abort(new Error('后续稿本仍引用这一版。请从作品的最新版开始依次移除。'));
        if (row?.parentProjectId) {
          const readParent=screenings.get(row.parentProjectId);
          readParent.onsuccess=()=>{
            const parent=readParent.result;
            if (!parent || parent.nextVersionId!==key) return abort(revisionConflict());
            delete parent.nextVersionId;
            screenings.put({...parent,revision:parent.revision+1,updatedAt:new Date().toISOString()});
          };
        }
        store.delete(key);
        tx.objectStore(catalogStore).delete(key);
        screenings.delete(key);
        setResult(true);
      };
    };
  });
}

export function findScreenedProject(fingerprint) {
  return transact([screeningStore], 'readonly', (tx, setResult) => {
    const lookup = tx.objectStore(screeningStore).index('fingerprint').getKey(fingerprint);
    lookup.onsuccess = () => setResult(lookup.result);
  });
}

function insertScreenedProject(tx,{text,title,fingerprint,summary},fields) {
  const now = new Date().toISOString();
  const plan = {id:crypto.randomUUID(),name:'初始方案',snapshot:null};
  const suffix=fields.versionNumber>1 ? '（第 '+fields.versionNumber+' 版）' : '';
  const project = normaliseProject({name:title.slice(0,160-suffix.length)+suffix,title,text,plans:[plan],revision:1});
  project.createdAt = project.updatedAt = now;
  tx.objectStore(projectStore).add(project);
  tx.objectStore(catalogStore).add(metadata(project));
  tx.objectStore(screeningStore).add({projectId:project.id,fingerprint,title,summary,createdAt:now,updatedAt:now,
    rootProjectId:project.id,versionNumber:1,revision:1,decision:'pending',reason:'',adaptationStatus:'unknown',...fields});
  return project.id;
}

export function addScreenedProject(source,submission) {
  return transact([projectStore,catalogStore,screeningStore], 'readwrite', (tx, setResult, abort) => {
    const screenings = tx.objectStore(screeningStore);
    const lookup = screenings.index('fingerprint').get(source.fingerprint);
    lookup.onsuccess = () => {
      if (lookup.result) {
        if (submission && lookup.result.submission?.id !== submission.id) {
          return abort(new Error('相同正文已作为另一份来稿保存。'));
        }
        if (submission && lookup.result.parentProjectId) return abort(new Error('这一投稿编号的原稿已入库。修改正文请从已保存的索章请求接收补章。'));
        setResult({projectId:lookup.result.projectId, duplicate:true});
        return;
      }
      function insert() {
        const projectId = insertScreenedProject(tx,source,submission ? {submission} : {});
        setResult({projectId,duplicate:false});
      }
      if (!submission) return insert();
      const identity=screenings.index('submissionId').getKey(submission.id);
      identity.onsuccess=()=>{
        if (identity.result) return abort(new Error('这一投稿编号的原稿已入库。修改正文请从已保存的索章请求接收补章。'));
        insert();
      };
    };
  });
}

export function addScreeningSupplement(parentProjectId,revision,parentFingerprint,source) {
  return transact([projectStore,catalogStore,screeningStore],'readwrite',(tx,done,abort)=>{
    const store=tx.objectStore(screeningStore);
    const read=store.get(parentProjectId);
    read.onsuccess=()=>{
      const parent=read.result;
      if (!parent || parent.revision!==revision || parent.fingerprint!==parentFingerprint || parent.nextVersionId) return abort(revisionConflict());
      if (parent.decision!=='insufficient' || !parent.requestPassage || !parent.verifyQuestion) return abort(new Error('请先保存本稿的索章请求。'));
      const lookup=store.index('fingerprint').getKey(source.fingerprint);
      lookup.onsuccess=()=>{
        if (lookup.result) return abort(new Error('这个版本的正文已经在库中，请核对补章文件。'));
        const {requestPassage,verifyQuestion,reason,projectId,fingerprint,updatedAt}=parent;
        const previousRequest={requestPassage,verifyQuestion,reason,projectId,fingerprint,revision,updatedAt};
        const project=insertScreenedProject(tx,{...source,title:parent.title},{
          parentProjectId,previousRequest,rootProjectId:parent.rootProjectId || parentProjectId,
          versionNumber:(parent.versionNumber || 1)+1,adaptationStatus:parent.adaptationStatus,
          origin:parent.origin,scope:parent.scope,task:parent.task,submission:parent.submission
        });
        store.put({...parent,nextVersionId:project,revision:revision+1,updatedAt:new Date().toISOString()});
        done({projectId:project,duplicate:false});
      };
    };
  });
}

export function getScreening(projectId) {
  return transact([screeningStore], 'readonly', (tx, setResult) => {
    const request = tx.objectStore(screeningStore).get(projectId);
    request.onsuccess = () => setResult(request.result);
  });
}

export function readScreenings() {
  return transact([screeningStore], 'readonly', (tx, setResult) => {
    const request = tx.objectStore(screeningStore).getAll();
    request.onsuccess = () => setResult(request.result);
  });
}

export function listSelectionBatches() {
  return transact(['selectionBatches'],'readonly',(tx,done) => {
    const read = tx.objectStore('selectionBatches').getAll();
    read.onsuccess = () => done(read.result.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)));
  });
}

export async function saveSelectionBatch(batch) {
  const {batchError,isPracticeText,locateSelection} = await import('./selection-batch.mjs');
  const failure = batchError(batch);
  if (failure) throw new Error(failure);
  return navigator.locks.request('selection-history:' + batch.id, async () => {
    const history = batch.revision ? (await listSelectionSubmissions()).filter(row=>row.selection.batchId === batch.id) : [];
    return persistSelectionBatch(batch,history,isPracticeText,locateSelection);
  });
}

// Batch membership and the recipient's copy live in separate IndexedDB databases.
// Use the same origin-wide lock for batch edits and first-time/revised submissions.
export function registerSelectionSubmission(selection, practice, write) {
  if (!selection) return write();
  return navigator.locks.request('selection-history:' + selection.batchId, async () => {
    const batch = await transact(['selectionBatches'],'readonly',(tx,done) => {
      const read = tx.objectStore('selectionBatches').get(selection.batchId);
      read.onsuccess = () => done(read.result);
    });
    if (!batch || batch.kind !== (practice ? 'practice' : 'live') ||
        !batch.entries.some(entry=>entry.projectId===selection.projectId && entry.fingerprint===selection.fingerprint)) {
      throw new Error('selectionHistory');
    }
    return write();
  });
}

function persistSelectionBatch(batch,history,isPracticeText,locateSelection) {
  return transact(['selectionBatches',screeningStore,projectStore],'readwrite',(tx,done,abort) => {
    const store = tx.objectStore('selectionBatches');
    const read = store.get(batch.id);
    read.onsuccess = () => {
      const before = read.result;
      if ((before?.revision ?? 0) !== batch.revision) return abort(revisionConflict());
      if (before) {
        const matches = (entry, selection) => entry.projectId === selection.projectId && (!selection.fingerprint || entry.fingerprint === selection.fingerprint);
        for (const {selection,practice} of history) {
          if ((before.kind !== batch.kind && batch.kind !== (practice ? 'practice' : 'live')) ||
              (before.entries.some(entry=>matches(entry,selection)) && !batch.entries.some(entry=>matches(entry,selection)))) {
            return abort(new Error('selectionHistory'));
          }
        }
      }
      const saved = {...batch, revision:batch.revision + 1, updatedAt:new Date().toISOString()};
      // Verify newly attached sources and every source promoted from rehearsal to a live pilot.
      const previous = new Map(before?.entries.map(entry => [entry.projectId,entry]));
      const verify = batch.entries.filter(entry => {
        const old = previous.get(entry.projectId);
        return !old || old.fingerprint !== entry.fingerprint || before.kind !== batch.kind ||
          JSON.stringify(old.anchor) !== JSON.stringify(entry.anchor);
      });
      let remaining = verify.length;
      function persist() {
        if (saved.kind !== 'live' || !(Number(saved.paid) > 0)) { store.put(saved); done(saved); return; }
        const scan = store.openCursor();
        scan.onsuccess = () => {
          const cursor = scan.result;
          if (!cursor) { store.put(saved); done(saved); return; }
          const other = cursor.value;
          if (other.id !== saved.id && other.kind === 'live' && Number(other.paid) > 0 &&
              other.client.trim() === saved.client.trim() &&
              (other.order.trim() === saved.order.trim() || other.receipt.trim() === saved.receipt.trim())) {
            abort(new Error('paymentConflict')); return;
          }
          cursor.continue();
        };
      }
      if (!remaining) return persist();
      for (const entry of verify) {
        const check = tx.objectStore(screeningStore).get(entry.projectId);
        check.onsuccess = () => {
          if (check.result?.fingerprint !== entry.fingerprint) return abort(new Error('missing'));
          if (check.result.nextVersionId && previous.get(entry.projectId)?.fingerprint!==entry.fingerprint) return abort(new Error('superseded'));
          const source = tx.objectStore(projectStore).get(entry.projectId);
          source.onsuccess = () => {
            if (!source.result) return abort(new Error('missing'));
            if (batch.kind === 'live' && (source.result.sample || isPracticeText(source.result.text))) return abort(new Error('demo'));
            if (entry.anchor) {
              try { entry.anchor = locateSelection(source.result.text,entry.anchor.excerpt); }
              catch (error) { return abort(error); }
            }
            if (--remaining === 0) persist();
          };
        };
      }
    };
  });
}

export function updateScreening(projectId, revision, changes) {
  return transact([screeningStore], 'readwrite', (tx, setResult, abort) => {
    const store = tx.objectStore(screeningStore);
    const request = store.get(projectId);
    request.onsuccess = () => {
      const row = request.result;
      if (!row || row.revision !== revision || row.nextVersionId) { abort(revisionConflict()); return; }
      const updated = {...row,...changes,revision:revision + 1,updatedAt:new Date().toISOString()};
      if (row.previousRequest && !row.requestReview && changes.decision && changes.decision!=='pending' && changes.reason?.trim()) {
        updated.requestReview={decision:changes.decision,reason:changes.reason.trim(),updatedAt:updated.updatedAt};
      }
      store.put(updated);
      setResult(updated);
    };
  });
}

export async function listBuyerBriefs() {
  const entries = await transact([buyerBriefStore], 'readonly', (tx, setResult) => {
    const request = tx.objectStore(buyerBriefStore).getAll();
    request.onsuccess = () => setResult(request.result);
  });
  return entries.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt) || a.buyer.localeCompare(b.buyer));
}

export function writeBuyerBrief(id, revision, fields) {
  return transact([buyerBriefStore], 'readwrite', (tx, setResult, abort) => {
    const store = tx.objectStore(buyerBriefStore);
    const request = store.get(id);
    request.onsuccess = () => {
      const current = request.result;
      if ((current?.revision ?? 0) !== revision) { abort(revisionConflict()); return; }
      if (fields === null) {
        store.delete(id);
        setResult(true);
        return;
      }
      const now = new Date().toISOString();
      const saved = {...fields, id, revision:revision + 1, createdAt:current?.createdAt ?? now, updatedAt:now};
      store.put(saved);
      setResult(saved);
    };
  });
}
