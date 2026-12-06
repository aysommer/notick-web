import type { NotickDocument } from '@/types';
import { normalizeDocument } from './document';

export interface StorageAdapter {
  /** Returns the persisted document, or null when nothing is stored yet. */
  load(): Promise<NotickDocument | null>;
  /** Queues a write. Implementations coalesce rapid mutations into one write. */
  save(doc: NotickDocument): Promise<void>;
  /** Writes any queued document immediately. Call before the page unloads. */
  flush(): Promise<void>;
}

export const STORAGE_KEY = 'notick:doc:v1';

/** Trailing-edge debounce window for storage writes, in milliseconds. */
const WRITE_DEBOUNCE_MS = 250;

interface DebouncedWriter {
  save(doc: NotickDocument): Promise<void>;
  flush(): Promise<void>;
}

/**
 * Coalesces rapid save() calls into a single write after the caller stops
 * mutating for WRITE_DEBOUNCE_MS. flush() forces a pending write out.
 */
function createDebouncedWriter(write: (doc: NotickDocument) => boolean): DebouncedWriter {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: NotickDocument | null = null;

  const writeNow = () => {
    timer = null;
    if (pending === null) return;
    if (write(pending)) pending = null;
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
  };
}

/**
 * localStorage-backed adapter (F3: browser cache, no sync yet).
 * Writes are debounced; a failed write (e.g. quota exceeded) is reported
 * through onSaveResult and leaves the write queued for retry. The IndexedDB adapter lands
 * in Stage 6 behind the same interface.
 */
export function createLocalStorageAdapter(
  onSaveResult?: (result: 'saved' | 'conflict' | 'failed') => void,
): StorageAdapter {
  let snapshot: string | null | undefined;

  const writer = createDebouncedWriter((doc) => {
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      const next = JSON.stringify(doc);
      if (current !== snapshot && current !== next) {
        onSaveResult?.('conflict');
        return false;
      }
      localStorage.setItem(STORAGE_KEY, next);
      snapshot = next;
    } catch {
      onSaveResult?.('failed');
      return false;
    }
    onSaveResult?.('saved');
    return true;
  });

  return {
    async load() {
      const raw = localStorage.getItem(STORAGE_KEY);
      const doc = raw === null ? null : normalizeDocument(JSON.parse(raw));
      if (raw !== null && doc === null) throw new Error('Invalid stored document');
      snapshot = raw;
      return doc;
    },
    save: writer.save,
    flush: writer.flush,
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
  };
}
