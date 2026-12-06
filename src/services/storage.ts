import type { NotickDocument } from '@/types';

export interface StorageAdapter {
  /** Returns the persisted document, or null when nothing is stored yet. */
  load(): Promise<NotickDocument | null>;
  /** Persists the document. Implementations must debounce/coalesce writes. */
  save(doc: NotickDocument): Promise<void>;
}

export const STORAGE_KEY = 'notick:doc:v1';

/**
 * localStorage-backed adapter (F3: browser cache, no sync yet).
 * IndexedDB adapter lands in Stage 6 behind the same interface.
 */
export function createLocalStorageAdapter(): StorageAdapter {
  return {
    async load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? (JSON.parse(raw) as NotickDocument) : null;
      } catch {
        return null;
      }
    },
    async save(doc) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    },
  };
}
