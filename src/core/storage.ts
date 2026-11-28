import type { EncryptedPayload, VantageDB } from '../types';

const DB_NAME = 'elvaur-vantage-idb';
const DB_VERSION = 1;
const STATE_STORE = 'state';
const BLOB_STORE = 'blobs';
const STATE_KEY = 'vantage-db-v4';
const LEGACY_LS_KEY = 'elvaur-vantage-v3';
const FALLBACK_LS_KEY = 'elvaur-vantage-v4-fallback';

export interface StoredBlobRecord {
  id: string;
  name: string;
  type: string;
  size: number;
  encrypted: boolean;
  blob?: Blob;
  encryptedPayload?: EncryptedPayload;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let idbAvailable = typeof indexedDB !== 'undefined';

function openIDB(): Promise<IDBDatabase> {
  if (!idbAvailable) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const idb = req.result;
          if (!idb.objectStoreNames.contains(STATE_STORE)) {
            idb.createObjectStore(STATE_STORE);
          }
          if (!idb.objectStoreNames.contains(BLOB_STORE)) {
            idb.createObjectStore(BLOB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          idbAvailable = false;
          reject(req.error ?? new Error('Failed to open IndexedDB'));
        };
      } catch (err) {
        idbAvailable = false;
        reject(err);
      }
    });
  }
  return dbPromise;
}

export async function loadPersistedState(): Promise<{ state: unknown | null; source: 'idb' | 'legacy' | 'fallback' | 'none' }> {
  try {
    const idb = await openIDB();
    const state = await new Promise<unknown>((resolve, reject) => {
      const tx = idb.transaction(STATE_STORE, 'readonly');
      const req = tx.objectStore(STATE_STORE).get(STATE_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    if (state) return { state, source: 'idb' };
  } catch {
    // Fall through to localStorage
  }

  try {
    const fallback = localStorage.getItem(FALLBACK_LS_KEY);
    if (fallback) return { state: JSON.parse(fallback), source: 'fallback' };
    const legacy = localStorage.getItem(LEGACY_LS_KEY);
    if (legacy) return { state: JSON.parse(legacy), source: 'legacy' };
  } catch {
    // ignore
  }

  return { state: null, source: 'none' };
}

export async function savePersistedState(db: VantageDB): Promise<'idb' | 'localStorage' | 'memory'> {
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STATE_STORE, 'readwrite');
      tx.objectStore(STATE_STORE).put(db, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return 'idb';
  } catch {
    try {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(db));
      return 'localStorage';
    } catch {
      return 'memory';
    }
  }
}

export async function saveBlob(record: StoredBlobRecord): Promise<boolean> {
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function getBlob(id: string): Promise<StoredBlobRecord | null> {
  try {
    const idb = await openIDB();
    return await new Promise<StoredBlobRecord | null>((resolve, reject) => {
      const tx = idb.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as StoredBlobRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteBlob(id: string): Promise<void> {
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearAllBlobs(): Promise<void> {
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number; engine: string }> {
  const engine = idbAvailable ? 'IndexedDB' : 'localStorage';
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
        engine,
      };
    } catch {
      // ignore
    }
  }
  return { usedBytes: 0, quotaBytes: 0, engine };
}
