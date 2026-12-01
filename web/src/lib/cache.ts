import type { LocalSnapshot } from '@/types/models';

const DB_NAME = 'vesta_web_cache';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'main';
const FALLBACK_STORAGE_KEY = 'vesta_local_snapshot_fallback';

export const EMPTY_SNAPSHOT: LocalSnapshot = {
  projects: [],
  tasks: [],
  tags: [],
  task_tags: [],
  lastSyncAt: 0,
  dirty: {
    projects: {},
    tasks: {},
    tags: {},
    task_tags: {},
  },
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLocalSnapshot(): Promise<LocalSnapshot> {
  try {
    const db = await openDb();
    return await new Promise<LocalSnapshot>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(SNAPSHOT_KEY);
      getReq.onsuccess = () => {
        const result = getReq.result as LocalSnapshot | undefined;
        resolve(result ? normalizeSnapshot(result) : EMPTY_SNAPSHOT);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
      return raw ? normalizeSnapshot(JSON.parse(raw) as LocalSnapshot) : EMPTY_SNAPSHOT;
    } catch {
      return EMPTY_SNAPSHOT;
    }
  }
}

export async function saveLocalSnapshot(snapshot: LocalSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore quota error in fallback mode
    }
  }
}

export async function clearLocalSnapshot(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.removeItem(FALLBACK_STORAGE_KEY);
  }
}

function normalizeSnapshot(raw: Partial<LocalSnapshot>): LocalSnapshot {
  return {
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    task_tags: Array.isArray(raw.task_tags) ? raw.task_tags : [],
    lastSyncAt: typeof raw.lastSyncAt === 'number' ? raw.lastSyncAt : 0,
    dirty: {
      projects: raw.dirty?.projects ?? {},
      tasks: raw.dirty?.tasks ?? {},
      tags: raw.dirty?.tags ?? {},
      task_tags: raw.dirty?.task_tags ?? {},
    },
  };
}
