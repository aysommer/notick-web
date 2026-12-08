import { DOCUMENT_VERSION, type Block, type Note, type NotickDocument } from '@/types';
import { isBlockList, normalizeDocument } from './document';
import { createId } from './ids';

const WORKSPACE = 'workspace';
const BODIES = 'pageBodies';
const HISTORY = 'pageHistory';
const VERSION_LIMIT = 30;
const VERSION_INTERVAL = 60_000;

export interface StoredSnapshot {
  revision: string;
  doc: NotickDocument;
  cloudRevision?: string | null;
  cloudClean?: boolean;
  bodies?: Record<string, string>;
}

export interface PageVersionSummary {
  id: string;
  savedAt: number;
  title: string;
  icon?: string;
}

export interface PageVersion extends PageVersionSummary {
  blocks: Block[];
}

interface PageBody {
  token: string;
  blocks: Block[];
}

const deferred = new WeakMap<Block[], { token: string; load: () => Promise<Block[]> }>();
const resolvedNotes = new WeakMap<Note, Note>();

export const isDeferredBody = (blocks: Block[]) => deferred.has(blocks);

export function loadPageBlocks(blocks: Block[]) {
  return deferred.get(blocks)?.load() ?? Promise.resolve(blocks);
}

export async function materializePage(note: Note): Promise<Note> {
  if (!isDeferredBody(note.blocks)) return note;
  const blocks = await loadPageBlocks(note.blocks);
  const cached = resolvedNotes.get(note);
  if (cached) return cached;
  const resolved = { ...note, blocks };
  resolvedNotes.set(note, resolved);
  return resolved;
}

export async function materializePages(notes: Record<string, Note>) {
  const resolved = await Promise.all(Object.values(notes).map(materializePage));
  return Object.fromEntries(resolved.map((note) => [note.id, note]));
}

export async function materializeDocument(doc: NotickDocument): Promise<NotickDocument> {
  return { ...doc, notes: await materializePages(doc.notes) };
}

export function readSnapshot(raw: unknown): StoredSnapshot {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('revision' in raw) ||
    typeof raw.revision !== 'string' ||
    !('doc' in raw)
  )
    throw new Error('Invalid stored snapshot');

  const doc = normalizeDocument(raw.doc);
  if (!doc) throw new Error('Invalid stored document');
  const cloudRevision = 'cloudRevision' in raw ? raw.cloudRevision : undefined;
  if (cloudRevision !== undefined && cloudRevision !== null && typeof cloudRevision !== 'string')
    throw new Error('Invalid cloud revision');
  const cloudClean = 'cloudClean' in raw ? raw.cloudClean : undefined;
  if (cloudClean !== undefined && typeof cloudClean !== 'boolean')
    throw new Error('Invalid cloud sync state');
  const bodies = 'bodies' in raw ? raw.bodies : undefined;
  if (
    bodies !== undefined &&
    (!bodies ||
      typeof bodies !== 'object' ||
      Array.isArray(bodies) ||
      Object.entries(bodies).some(
        ([id, token]) => !Object.hasOwn(doc.notes, id) || typeof token !== 'string',
      ))
  )
    throw new Error('Invalid stored page index');
  return {
    revision: raw.revision,
    doc,
    cloudRevision,
    cloudClean,
    bodies: bodies as StoredSnapshot['bodies'],
  };
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('notick', 2);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WORKSPACE)) db.createObjectStore(WORKSPACE);
      db.createObjectStore(BODIES);
      db.createObjectStore(HISTORY);
    };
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

function readValue<T>(db: IDBDatabase, store: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function readPageVersions(db: IDBDatabase, workspace: string, id: string) {
  return readValue<PageVersionSummary[]>(db, HISTORY, [workspace, id]).then(
    (versions) => versions ?? [],
  );
}

export function readPageVersion(
  db: IDBDatabase,
  workspace: string,
  pageId: string,
  versionId: string,
) {
  return readValue<PageVersion>(db, HISTORY, [workspace, pageId, versionId]);
}

function createBodyReader(db: IDBDatabase, workspace: string) {
  interface Read {
    id: string;
    token: string;
    resolve: (blocks: Block[]) => void;
    reject: (error: unknown) => void;
  }
  let pending: Read[] = [];

  function readBatch() {
    const batch = pending;
    pending = [];
    try {
      const tx = db.transaction(BODIES, 'readonly');
      const store = tx.objectStore(BODIES);
      tx.onabort = () => {
        for (const { reject } of batch) reject(tx.error);
      };
      for (const { id, token, resolve, reject } of batch) {
        const request = store.get([workspace, id]);
        request.onsuccess = () => {
          const body: PageBody | undefined = request.result;
          if (body?.token !== token || !isBlockList(body.blocks)) {
            reject(new Error('The saved page changed or its blocks could not be read'));
            return;
          }
          resolve(body.blocks);
        };
        request.onerror = () => reject(request.error);
      }
    } catch (error) {
      for (const { reject } of batch) reject(error);
    }
  }

  return (id: string, token: string) =>
    new Promise<Block[]>((resolve, reject) => {
      if (!pending.length) queueMicrotask(readBatch);
      pending.push({ id, token, resolve, reject });
    });
}

export function attachPageBodies(db: IDBDatabase, key: string, snapshot: StoredSnapshot) {
  const read = createBodyReader(db, key);
  for (const [id, token] of Object.entries(snapshot.bodies ?? {})) {
    const blocks: Block[] = [];
    let request: Promise<Block[]> | undefined;
    deferred.set(blocks, {
      token,
      load: () =>
        (request ??= read(id, token).catch((error: unknown) => {
          request = undefined;
          throw error;
        })),
    });
    snapshot.doc.notes[id] = { ...snapshot.doc.notes[id], blocks };
  }
  return snapshot;
}

export function detachPageBodies(snapshot: StoredSnapshot): StoredSnapshot {
  const bodies = Object.fromEntries(
    Object.values(snapshot.doc.notes).flatMap(({ id, blocks }) => {
      const reference = deferred.get(blocks);
      return reference ? [[id, reference.token]] : [];
    }),
  );
  return { ...snapshot, bodies };
}

/** The workspace revision, changed bodies, and history commit in one transaction. */
export function updateDatabase<T>(
  db: IDBDatabase,
  key: string,
  update: (current: StoredSnapshot | undefined, tx: IDBTransaction) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([WORKSPACE, BODIES, HISTORY], 'readwrite');
    const request = tx.objectStore(WORKSPACE).get(key);
    let result: T;
    let cause: unknown;
    request.onsuccess = () => {
      try {
        result = update(request.result, tx);
      } catch (error) {
        cause = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(cause ?? tx.error);
  });
}

function addVersion(
  tx: IDBTransaction,
  key: string[],
  note: Note,
  blocks: Block[],
  force: boolean,
) {
  const history = tx.objectStore(HISTORY);
  const request = history.get(key);
  request.onsuccess = () => {
    const versions: PageVersionSummary[] = request.result ?? [];
    const savedAt = Date.now();
    if (!force && versions.length && savedAt - versions[0].savedAt < VERSION_INTERVAL) return;
    const version = { id: createId(), savedAt, title: note.title, icon: note.icon };
    history.put({ ...version, blocks } satisfies PageVersion, [...key, version.id]);
    history.put([version, ...versions.slice(0, VERSION_LIMIT - 1)], key);
    for (const expired of versions.slice(VERSION_LIMIT - 1)) history.delete([...key, expired.id]);
  };
}

function noteIds(doc: NotickDocument) {
  return new Set([
    ...Object.keys(doc.notes),
    ...(doc.trash ?? []).flatMap((entry) => Object.keys(entry.notes)),
  ]);
}

export function writeWorkspace(
  tx: IDBTransaction,
  key: string,
  next: StoredSnapshot,
  current?: StoredSnapshot,
  previousDoc?: NotickDocument,
  forcedVersions: ReadonlySet<string> = new Set(),
) {
  const bodyStore = tx.objectStore(BODIES);
  const oldDoc = current?.doc;
  const tokens: [string, string][] = [];
  const notes = Object.values(next.doc.notes).map((note): [string, Note] => {
    const { blocks, id } = note;
    const old = oldDoc && Object.hasOwn(oldDoc.notes, id) ? oldDoc.notes[id] : undefined;
    const oldToken =
      current?.bodies && Object.hasOwn(current.bodies, id) ? current.bodies[id] : undefined;
    const previous =
      previousDoc && Object.hasOwn(previousDoc.notes, id) ? previousDoc.notes[id] : undefined;
    const reference = deferred.get(blocks);
    const sameBlocks =
      blocks === previous?.blocks || (reference?.token === oldToken && Boolean(reference));
    if (reference && reference.token !== oldToken) throw new Error('Invalid page body reference');

    const bodyChanged = !sameBlocks && !reference;
    const force = forcedVersions.has(id);
    if (old && (old.title !== note.title || old.icon !== note.icon || bodyChanged || force)) {
      if (oldToken) {
        const request = bodyStore.get([key, id]);
        request.onsuccess = () => {
          const body: PageBody | undefined = request.result;
          if (!body || body.token !== oldToken || !isBlockList(body.blocks)) {
            tx.abort();
            return;
          }
          if (
            force ||
            old.title !== note.title ||
            old.icon !== note.icon ||
            (bodyChanged && JSON.stringify(blocks) !== JSON.stringify(body.blocks))
          )
            addVersion(tx, [key, id], old, body.blocks, force);
        };
      } else {
        addVersion(tx, [key, id], old, old.blocks, force);
      }
    }
    const token = (sameBlocks || reference) && oldToken ? oldToken : createId();
    if (token !== oldToken) bodyStore.put({ token, blocks } satisfies PageBody, [key, id]);
    tokens.push([id, token]);
    return [id, { ...note, blocks: [] }];
  });
  for (const id of Object.keys(oldDoc?.notes ?? {})) {
    if (!Object.hasOwn(next.doc.notes, id)) bodyStore.delete([key, id]);
  }
  if (oldDoc) {
    const retained = noteIds(next.doc);
    for (const id of noteIds(oldDoc)) {
      if (!retained.has(id)) {
        const entries = IDBKeyRange.bound([key, id], [key, id, []], false, true);
        tx.objectStore(HISTORY).delete(entries);
      }
    }
  }
  tx.objectStore(WORKSPACE).put(
    {
      ...next,
      bodies: Object.fromEntries(tokens),
      doc: { ...next.doc, version: DOCUMENT_VERSION, notes: Object.fromEntries(notes) },
    } satisfies StoredSnapshot,
    key,
  );
}
