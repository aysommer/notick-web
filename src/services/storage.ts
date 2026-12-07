import type { NotickDocument } from '@/types';
import { normalizeDocument } from './document';

export type SaveResult = 'saved' | 'conflict' | 'failed';

export interface StorageAdapter {
  /** Returns the persisted document, or null when nothing is stored yet. */
  load(): Promise<NotickDocument | null>;
  /** Queues a write. Implementations coalesce rapid mutations into one write. */
  save(doc: NotickDocument): Promise<void>;
  /** Writes any queued document immediately. Call before the page unloads. */
  flush(): Promise<void>;
  /** Commits a replacement and clears queued edits only after a successful write. */
  replace(doc: NotickDocument): Promise<SaveResult>;
}

export const STORAGE_KEY = 'notick:doc:v1';

/** Trailing-edge debounce window for storage writes, in milliseconds. */
const WRITE_DEBOUNCE_MS = 250;

/**
 * Coalesces rapid save() calls into a single write after the caller stops
 * mutating for WRITE_DEBOUNCE_MS. flush() forces a pending write out.
 */
function createDebouncedWriter(
  write: (doc: NotickDocument) => SaveResult,
  onSaveResult?: (result: SaveResult) => void,
): Pick<StorageAdapter, 'save' | 'flush' | 'replace'> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: NotickDocument | null = null;

  const writeNow = () => {
    timer = null;
    if (pending === null) return;
    const result = write(pending);
    if (result === 'saved') pending = null;
    onSaveResult?.(result);
  };

  return {
    save(doc) {
      pending = doc;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(writeNow, WRITE_DEBOUNCE_MS);
      return Promise.resolve();
    },
    flush() {
      if (timer !== null) clearTimeout(timer);
      writeNow();
      return Promise.resolve();
    },
    async replace(doc) {
      const result = write(doc);
      if (result === 'saved') {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pending = null;
      }
      return result;
    },
  };
}

/**
 * localStorage-backed adapter (F3: browser cache, no sync yet).
 * Writes are debounced; a failed write (e.g. quota exceeded) is reported
 * through onSaveResult and leaves the write queued for retry. The IndexedDB adapter lands
 * in Stage 6 behind the same interface.
 */
export function createLocalStorageAdapter(
  onSaveResult?: (result: SaveResult) => void,
): StorageAdapter {
  let snapshot: string | null | undefined;

  const writer = createDebouncedWriter((doc) => {
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      const next = JSON.stringify(doc);
      if (current !== snapshot && current !== next) {
        return 'conflict';
      }
      localStorage.setItem(STORAGE_KEY, next);
      snapshot = next;
    } catch {
      return 'failed';
    }
    return 'saved';
  }, onSaveResult);

  return {
    async load() {
      const raw = localStorage.getItem(STORAGE_KEY);
      const doc = raw === null ? null : normalizeDocument(JSON.parse(raw));
      if (raw !== null && doc === null) throw new Error('Invalid stored document');
      snapshot = raw;
      return doc;
    },
    ...writer,
  };
}

/** In-memory adapter for tests and environments without localStorage. */
export function createMemoryAdapter(): StorageAdapter {
  let doc: NotickDocument | null = null;
  return {
    async load() {
      return doc;
    },
    async save(next) {
      doc = next;
    },
    async flush() {},
    async replace(next) {
      doc = next;
      return 'saved';
    },
  };
}
