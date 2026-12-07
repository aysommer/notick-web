import type { NotickDocument } from '@/types';

export type SaveResult = 'saved' | 'conflict' | 'failed';

export interface StorageAdapter {
  load(): Promise<NotickDocument | null>;
  save(doc: NotickDocument): Promise<void>;
  flush(): Promise<void>;
  replace(doc: NotickDocument): Promise<SaveResult>;
}

export const STORAGE_KEY = 'notick:doc:v1';

/** In-memory adapter for tests and environments without browser storage. */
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
