import type { NotickDocument } from '@/types';
import { normalizeDocument } from './document';
import { createId } from './ids';
import { STORAGE_KEY, type SaveResult, type StorageAdapter } from './storage';

const DATABASE = 'notick';
const STORE = 'workspace';
const KEY = 'document';
const CHECKPOINT_KEY = 'notick:pending:v1';
const DEBOUNCE_MS = 250;

interface Snapshot {
  revision: string;
  doc: NotickDocument;
  cloudRevision?: string | null;
}

interface Checkpoint {
  base: string | null;
  inFlight: string | null;
  snapshot: Snapshot;
}

function readSnapshot(raw: unknown): Snapshot {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('revision' in raw) ||
    typeof raw.revision !== 'string' ||
    !('doc' in raw)
  ) {
    throw new Error('Invalid stored snapshot');
  }
  const doc = normalizeDocument(raw.doc);
  if (!doc) throw new Error('Invalid stored document');
  const cloudRevision = 'cloudRevision' in raw ? raw.cloudRevision : undefined;
  if (cloudRevision !== undefined && cloudRevision !== null && typeof cloudRevision !== 'string')
    throw new Error('Invalid cloud revision');
  return { revision: raw.revision, doc, cloudRevision };
}

function readLegacyDocument(): Snapshot | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return null;
  const doc = normalizeDocument(JSON.parse(raw));
  if (!doc) throw new Error('Invalid legacy document');
  return { revision: createId(), doc };
}

function readCheckpoint(key: string): Checkpoint | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (
      (value.base !== null && typeof value.base !== 'string') ||
      (value.inFlight !== null && typeof value.inFlight !== 'string')
    )
      return null;
    return { base: value.base, inFlight: value.inFlight, snapshot: readSnapshot(value.snapshot) };
  } catch {
    return null;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other tabs to open the notes database'));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

/** Read the revision and write the document in one transaction. */
function updateDatabase<T>(
  db: IDBDatabase,
  key: string,
  update: (current: Snapshot | undefined, store: IDBObjectStore) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    const request = store.get(key);
    let result: T;
    let cause: unknown;
    request.onsuccess = () => {
      try {
        result = update(request.result, store);
      } catch (error) {
        cause = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(cause ?? transaction.error);
  });
}

export function createIndexedDbAdapter(
  onSaveResult: (result: SaveResult) => void,
  onRecovery: (doc: NotickDocument) => void,
  scope?: string,
): StorageAdapter & {
  checkpoint(): void;
  clearRecovery(): void;
  getCloudRevision(): string | null;
  save(doc: NotickDocument, cloudRevision?: string | null): Promise<void>;
} {
  const key = scope ? 'account:' + scope : KEY;
  const checkpointKey = scope ? CHECKPOINT_KEY + ':' + scope : CHECKPOINT_KEY;
  let cloudRevision: string | null = null;
  let database: Promise<IDBDatabase> | undefined;
  let revision: string | null = null;
  let pending: Snapshot | null = null;
  let inFlight: { promise: Promise<SaveResult>; editRevision: string | null } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let checkpointed: string | null = null;
  let recoveryAvailable = false;

  function clearCheckpoint() {
    try {
      sessionStorage.removeItem(checkpointKey);
    } catch {
      // IndexedDB remains the source of truth when session storage is disabled.
    }
  }

  function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  function schedule() {
    cancelTimer();
    timer = setTimeout(() => void flush(), DEBOUNCE_MS);
  }

  async function write(snapshot: Snapshot, base: string | null): Promise<SaveResult> {
    try {
      const db = await (database ??= openDatabase());
      return await updateDatabase(db, key, (current, store) => {
        if (current && typeof current.revision !== 'string') return 'failed';
        if ((current?.revision ?? null) !== base) return 'conflict';
        store.put(snapshot, key);
        return 'saved';
      });
    } catch {
      return 'failed';
    }
  }

  function startWrite(snapshot: Snapshot, replacement: boolean): Promise<SaveResult> {
    const previousPending = pending;
    const promise = write(snapshot, revision).then((result) => {
      if (result === 'saved') {
        revision = snapshot.revision;
        if (pending === (replacement ? previousPending : snapshot)) pending = null;
        if (
          checkpointed === snapshot.revision ||
          (replacement && checkpointed !== null && checkpointed === previousPending?.revision)
        ) {
          clearCheckpoint();
          checkpointed = null;
        }
      }
      inFlight = null;
      if (!replacement) onSaveResult(result);
      return result;
    });
    inFlight = { promise, editRevision: replacement ? null : snapshot.revision };
    return promise;
  }

  async function flush() {
    cancelTimer();
    while (pending) {
      const result = await (inFlight?.promise ?? startWrite(pending, false));
      if (result !== 'saved') return;
    }
  }

  return {
    async load() {
      const db = await (database ??= openDatabase());
      const checkpoint = readCheckpoint(checkpointKey);
      const { stored, recovery } = await updateDatabase(db, key, (raw, store) => {
        const current =
          raw === undefined ? (scope ? null : readLegacyDocument()) : readSnapshot(raw);
        let stored = current;
        let recovery: NotickDocument | null = null;
        if (checkpoint && current?.revision !== checkpoint.snapshot.revision) {
          const currentRevision = current?.revision ?? null;
          if (
            currentRevision === checkpoint.base ||
            (checkpoint.inFlight !== null && currentRevision === checkpoint.inFlight)
          ) {
            stored = checkpoint.snapshot;
          } else {
            recovery = checkpoint.snapshot.doc;
          }
        }
        if (stored && (raw === undefined || stored !== current)) store.put(stored, key);
        return { stored, recovery };
      });
      revision = stored?.revision ?? null;
      cloudRevision = stored?.cloudRevision ?? null;
      if (recovery) {
        recoveryAvailable = true;
        onRecovery(recovery);
      } else if (checkpoint) {
        clearCheckpoint();
      }
      return stored?.doc ?? null;
    },

    getCloudRevision: () => cloudRevision,

    async save(doc: NotickDocument, nextCloudRevision: string | null = cloudRevision) {
      cloudRevision = nextCloudRevision;
      pending = { revision: createId(), doc, cloudRevision };
      schedule();
    },

    flush,

    async replace(doc) {
      cancelTimer();
      while (inFlight) await inFlight.promise;
      const result = await startWrite({ revision: createId(), doc, cloudRevision }, true);
      if (pending && timer === undefined) schedule();
      return result;
    },

    checkpoint() {
      if (!pending || recoveryAvailable) return;
      try {
        sessionStorage.setItem(
          checkpointKey,
          JSON.stringify({
            base: revision,
            inFlight: inFlight?.editRevision ?? null,
            snapshot: pending,
          } satisfies Checkpoint),
        );
        checkpointed = pending.revision;
      } catch {
        // The asynchronous flush can still succeed if the session quota is exceeded.
      }
    },

    clearRecovery() {
      clearCheckpoint();
      recoveryAvailable = false;
      checkpointed = null;
    },
  };
}
