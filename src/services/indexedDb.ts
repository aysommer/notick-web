import type { NotickDocument } from '@/types';
import { normalizeDocument } from './document';
import { createId } from './ids';
import { STORAGE_KEY, type SaveResult, type StorageAdapter } from './storage';

import {
  attachPageBodies,
  detachPageBodies,
  materializeDocument,
  openDatabase,
  readPageVersion,
  readPageVersions,
  readSnapshot,
  updateDatabase,
  writeWorkspace,
  type PageVersion,
  type PageVersionSummary,
  type StoredSnapshot,
} from './workspaceDatabase';

const KEY = 'document';
const CHECKPOINT_KEY = 'notick:pending:v1';
const DEBOUNCE_MS = 250;

interface Checkpoint {
  base: string | null;
  inFlight: string | null;
  snapshot: StoredSnapshot;
  versions?: string[];
}

interface SaveOptions {
  versionFor?: string;
  cloudClean?: boolean;
}

function readLegacyDocument(): StoredSnapshot | null {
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
      (value.inFlight !== null && typeof value.inFlight !== 'string') ||
      (value.versions !== undefined &&
        (!Array.isArray(value.versions) ||
          value.versions.some((id: unknown) => typeof id !== 'string')))
    )
      return null;
    return {
      base: value.base,
      inFlight: value.inFlight,
      snapshot: readSnapshot(value.snapshot),
      versions: value.versions,
    };
  } catch {
    return null;
  }
}

export function createIndexedDbAdapter(
  onSaveResult: (result: SaveResult) => void,
  onRecovery: (doc: NotickDocument) => void,
  scope?: string,
): StorageAdapter & {
  checkpoint(): void;
  clearRecovery(): void;
  getCloudRevision(): string | null;
  isCloudClean(): boolean;
  save(doc: NotickDocument, cloudRevision?: string | null, options?: SaveOptions): Promise<void>;
  listVersions(id: string): Promise<PageVersionSummary[]>;
  readVersion(id: string, versionId: string): Promise<PageVersion | undefined>;
} {
  const key = scope ? 'account:' + scope : KEY;
  const checkpointKey = scope ? CHECKPOINT_KEY + ':' + scope : CHECKPOINT_KEY;
  let cloudRevision: string | null = null;
  let cloudClean = false;
  let database: Promise<IDBDatabase> | undefined;
  let revision: string | null = null;
  let committed: NotickDocument | undefined;
  let pending: StoredSnapshot | null = null;
  let pendingVersions = new Set<string>();
  let inFlight: {
    promise: Promise<SaveResult>;
    editRevision: string | null;
    versions: ReadonlySet<string>;
  } | null = null;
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

  async function write(
    snapshot: StoredSnapshot,
    base: string | null,
    versions: ReadonlySet<string>,
  ): Promise<SaveResult> {
    try {
      const db = await (database ??= openDatabase());
      return await updateDatabase(db, key, (current, tx) => {
        if (current && typeof current.revision !== 'string') return 'failed';
        if ((current?.revision ?? null) !== base) return 'conflict';
        writeWorkspace(tx, key, snapshot, current, committed, versions);
        return 'saved';
      });
    } catch {
      return 'failed';
    }
  }

  function startWrite(snapshot: StoredSnapshot, replacement: boolean): Promise<SaveResult> {
    const previousPending = pending;
    const versions = pendingVersions;
    pendingVersions = new Set();
    const promise = write(snapshot, revision, replacement ? new Set() : versions).then((result) => {
      if (result !== 'saved') pendingVersions = new Set([...versions, ...pendingVersions]);
      if (result === 'saved') {
        revision = snapshot.revision;
        committed = snapshot.doc;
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
    inFlight = { promise, editRevision: replacement ? null : snapshot.revision, versions };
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
      const { stored, recovery } = await updateDatabase(db, key, (raw, tx) => {
        const current = raw
          ? attachPageBodies(db, key, readSnapshot(raw))
          : scope
            ? null
            : readLegacyDocument();
        let stored = current;
        let recovery: StoredSnapshot | null = null;
        if (checkpoint && current?.revision !== checkpoint.snapshot.revision) {
          const currentRevision = current?.revision ?? null;
          if (
            currentRevision === checkpoint.base ||
            (checkpoint.inFlight !== null && currentRevision === checkpoint.inFlight)
          ) {
            stored = attachPageBodies(db, key, checkpoint.snapshot);
          } else {
            recovery = checkpoint.snapshot;
          }
        }
        if (stored && (!raw?.bodies || stored !== current)) {
          writeWorkspace(
            tx,
            key,
            stored,
            raw?.bodies ? raw : undefined,
            current?.doc,
            new Set(checkpoint?.versions),
          );
        }
        return { stored, recovery };
      });
      revision = stored?.revision ?? null;
      cloudRevision = stored?.cloudRevision ?? null;
      cloudClean = stored?.cloudClean === true;
      committed = stored?.doc;
      if (recovery) {
        // Deferred bodies have no local edits. Use the current body when the saved
        // revision of such a page changed while this tab was stale.
        for (const id of Object.keys(recovery.bodies ?? {})) {
          const current = stored?.doc.notes;
          if (current && Object.hasOwn(current, id))
            recovery.doc.notes[id].blocks = current[id].blocks;
          else delete recovery.doc.notes[id];
        }
        for (const note of Object.values(recovery.doc.notes)) {
          if (
            note.folderId &&
            !Object.hasOwn(recovery.doc.notes, note.folderId) &&
            !Object.hasOwn(recovery.doc.folders, note.folderId)
          )
            note.folderId = null;
        }
        for (const folder of Object.values(recovery.doc.folders)) {
          if (
            folder.parentId &&
            !Object.hasOwn(recovery.doc.notes, folder.parentId) &&
            !Object.hasOwn(recovery.doc.folders, folder.parentId)
          )
            folder.parentId = null;
        }
        recoveryAvailable = true;
        onRecovery(await materializeDocument(recovery.doc));
      } else if (checkpoint) {
        clearCheckpoint();
      }
      return stored?.doc ?? null;
    },

    getCloudRevision: () => cloudRevision,
    isCloudClean: () => cloudClean,

    async listVersions(id: string) {
      const db = await (database ??= openDatabase());
      return readPageVersions(db, key, id);
    },

    async readVersion(id, versionId) {
      const db = await (database ??= openDatabase());
      return readPageVersion(db, key, id, versionId);
    },

    async save(
      doc: NotickDocument,
      nextCloudRevision: string | null = cloudRevision,
      options: SaveOptions = {},
    ) {
      if (options.versionFor) pendingVersions.add(options.versionFor);
      cloudRevision = nextCloudRevision;
      cloudClean = options.cloudClean === true;
      pending = { revision: createId(), doc, cloudRevision, cloudClean };
      schedule();
    },

    flush,

    async replace(doc) {
      cancelTimer();
      while (inFlight) await inFlight.promise;
      const result = await startWrite({ revision: createId(), doc, cloudRevision }, true);
      if (result === 'saved' && !pending) cloudClean = false;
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
            snapshot: detachPageBodies(pending),
            versions: [...new Set([...(inFlight?.versions ?? []), ...pendingVersions])],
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
