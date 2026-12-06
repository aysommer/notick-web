import type { NotickDocument } from '@/types';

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
function createDebouncedWriter(write: (doc: NotickDocument) => void): DebouncedWriter {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: NotickDocument | null = null;

  const writeNow = () => {
    timer = null;
    if (pending === null) return;
    const doc = pending;
    pending = null;
    write(doc);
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
 * through onError instead of breaking the UI. The IndexedDB adapter lands
 * in Stage 6 behind the same interface.
 */
export function createLocalStorageAdapter(onError?: (error: unknown) => void): StorageAdapter {
  const writer = createDebouncedWriter((doc) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch (error) {
      onError?.(error);
    }
  });

  return {
    async load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? (JSON.parse(raw) as NotickDocument) : null;
      } catch {
        return null;
      }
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
