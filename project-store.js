const projectStore = 'projects';
const catalogStore = 'catalog';
let database;

function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('yanxuan-adaptation-projects', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(projectStore, { keyPath: 'id' });
      request.result.createObjectStore(catalogStore, { keyPath: 'id' });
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

function revisionConflict() {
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
  return transact([projectStore, catalogStore], 'readwrite', (tx, setResult, abort) => {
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
        setResult(saved);
      } catch (error) {
        abort(error);
      }
    };
  });
}

export function deleteProject(id, revision) {
  const key = cleanString(id, 'ID', 128);
  return transact([projectStore, catalogStore], 'readwrite', (tx, setResult, abort) => {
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
      store.delete(key);
      tx.objectStore(catalogStore).delete(key);
      setResult(true);
    };
  });
}
