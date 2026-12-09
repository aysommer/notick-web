import { downloadBackup, materializeDocument } from '@/services';
import { createSignal } from 'solid-js';
import { FirebaseError } from 'firebase/app';
import {
  applyCloudWorkspace,
  flushStorage,
  getCloudRevision,
  getWorkspaceDocument,
  isCloudClean,
  loadLocalWorkspace,
  useNotesStore,
  workspaceIsCurrent,
} from '@/store';
import type { NotickDocument } from '@/types';
import {
  createCloudRepository,
  getWorkspaceFirestore,
  planWorkspace,
  type CloudConflict,
} from './cloudRepository';
import { auth, firebaseApp } from './session';

type SyncState = 'offline' | 'pending' | 'synced' | 'failed';

const [syncState, setSyncState] = createSignal<SyncState>('pending');
const [hasLocalPages, setHasLocalPages] = createSignal(false);
const [conflicts, setConflicts] = createSignal<CloudConflict[]>([]);
export { syncState, hasLocalPages, conflicts };

let activeRepository: ReturnType<typeof createCloudRepository> | undefined;
let syncNow: (() => void) | undefined;

export function retrySync() {
  syncNow?.();
}

export async function exportConflict(conflict: CloudConflict) {
  const repository = activeRepository;
  if (!repository) throw new Error('No account workspace');
  const snapshot = await repository.read(conflict);
  if (repository === activeRepository) downloadBackup(snapshot);
}

export async function restoreConflictCopies(conflict: CloudConflict) {
  const repository = activeRepository;
  if (!repository) throw new Error('No account workspace');
  const snapshot = await repository.read(conflict);
  if (repository !== activeRepository) return;

  const workspace = getWorkspaceDocument();
  const loaded = await materializeDocument(workspace);
  if (repository !== activeRepository || !workspaceIsCurrent(workspace)) return;
  const notes = { ...workspace.notes };
  const recover = Object.values(snapshot.notes).filter((note) => {
    const id = 'recovered-' + conflict.id + ':' + note.id;
    return (
      !Object.hasOwn(notes, id) &&
      !workspace.trash?.some((entry) => Object.hasOwn(entry.notes, id)) &&
      JSON.stringify(note) !==
        JSON.stringify(Object.hasOwn(loaded.notes, note.id) ? loaded.notes[note.id] : undefined)
    );
  });
  const templates = { ...workspace.templates };
  const recoverTemplates = Object.values(snapshot.templates ?? {}).filter((template) => {
    const id = 'recovered-' + conflict.id + ':' + template.id;
    return (
      !Object.hasOwn(templates, id) &&
      JSON.stringify(template) !==
        JSON.stringify(Object.hasOwn(templates, template.id) ? templates[template.id] : undefined)
    );
  });
  if (!recover.length && !recoverTemplates.length) return;
  const now = Date.now();
  for (const note of recover) {
    const id = 'recovered-' + conflict.id + ':' + note.id;
    notes[id] = { ...note, id, folderId: null, createdAt: now, updatedAt: now };
  }
  for (const template of recoverTemplates) {
    const id = 'recovered-' + conflict.id + ':' + template.id;
    templates[id] = { ...template, id, createdAt: now, updatedAt: now };
  }
  applyCloudWorkspace(
    {
      ...workspace,
      notes,
      templates,
      tagColors: { ...snapshot.tagColors, ...workspace.tagColors },
    },
    getCloudRevision(),
  );
  return { pages: recover.length, templates: recoverTemplates.length };
}

function hasRecords(doc: NotickDocument | null) {
  return Boolean(
    doc &&
    (Object.keys(doc.notes).length ||
      Object.keys(doc.folders).length ||
      Object.keys(doc.templates ?? {}).length ||
      Object.keys(doc.tagColors ?? {}).length ||
      doc.trash?.length),
  );
}

function mergeLocalPages(local: NotickDocument, cloud: NotickDocument): NotickDocument {
  const trash = cloud.trash ?? [];
  const deletedNotes = new Set(trash.flatMap((entry) => Object.keys(entry.notes)));
  const deletedFolders = new Set(trash.flatMap((entry) => Object.keys(entry.folders)));
  const importedNotes = Object.values(local.notes).filter(
    ({ id }) => !deletedNotes.has(id) && !Object.hasOwn(cloud.notes, id),
  );
  const importedFolders = Object.values(local.folders).filter(
    ({ id }) => !deletedFolders.has(id) && !Object.hasOwn(cloud.folders, id),
  );
  const ids = new Set([
    ...Object.keys(cloud.notes),
    ...Object.keys(cloud.folders),
    ...importedNotes.map(({ id }) => id),
    ...importedFolders.map(({ id }) => id),
  ]);
  const availableParent = (id: string | null) => (id !== null && ids.has(id) ? id : null);
  return {
    ...cloud,
    templates: { ...local.templates, ...cloud.templates },
    tagColors: { ...local.tagColors, ...cloud.tagColors },
    notes: {
      ...cloud.notes,
      ...Object.fromEntries(
        importedNotes.map((note) => [
          note.id,
          { ...note, folderId: availableParent(note.folderId) },
        ]),
      ),
    },
    folders: {
      ...cloud.folders,
      ...Object.fromEntries(
        importedFolders.map((folder) => [
          folder.id,
          { ...folder, parentId: availableParent(folder.parentId) },
        ]),
      ),
    },
  };
}

let copyLocal: (() => Promise<boolean>) | undefined;
export async function importLocalPages() {
  return (await copyLocal?.()) ?? false;
}

export function startWorkspaceSync(uid: string, scope: string) {
  const session = auth;
  if (!firebaseApp || !session) return () => {};
  const repository = createCloudRepository(getWorkspaceFirestore(firebaseApp), uid);
  const marker = 'notick:imported:' + scope;
  let closed = false;
  let running = false;
  let scheduled = false;
  let importPending = false;
  let copyingLocal = false;
  let localCandidate: NotickDocument | null = null;
  let localCandidateLoaded = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const active = () => !closed && session.currentUser?.uid === uid;

  activeRepository = repository;
  setSyncState(navigator.onLine ? 'pending' : 'offline');
  setHasLocalPages(false);
  setConflicts([]);

  function schedule(delay = 350) {
    if (!active()) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void sync();
    }, delay);
  }

  async function localSource() {
    try {
      if (localStorage.getItem(marker)) return null;
      const doc = await loadLocalWorkspace();
      return doc &&
        (Object.keys(doc.notes).length ||
          Object.keys(doc.folders).length ||
          Object.keys(doc.templates ?? {}).length)
        ? doc
        : null;
    } catch {
      return null;
    }
  }

  function finishImport() {
    if (!importPending) return;
    try {
      localStorage.setItem(marker, '1');
    } catch {
      // The copy is idempotent on this device even if its marker cannot be stored.
    }
    importPending = false;
    setHasLocalPages(false);
  }

  async function sync() {
    if (!active()) return;
    if (running) {
      scheduled = true;
      return;
    }
    if (!navigator.onLine) {
      setSyncState('offline');
      return;
    }

    running = true;
    setSyncState('pending');
    try {
      await flushStorage();
      if (!active()) return;
      if (useNotesStore.getState().saveError) {
        setSyncState('failed');
        return;
      }
      const local = getWorkspaceDocument();
      const base = getCloudRevision();
      const clean = isCloudClean();
      const head = await repository.head();
      const remote = head?.revision ?? null;
      const isCurrent = () => active() && workspaceIsCurrent(local);
      if (!isCurrent()) return;

      if (clean && head && remote !== base) {
        const remoteWorkspace = await repository.read(head);
        if (!isCurrent()) return;
        applyCloudWorkspace(remoteWorkspace, head.revision, true);
      } else if (!clean || base !== remote) {
        const plan = await planWorkspace(await materializeDocument(local));
        if (!isCurrent()) return;
        if (plan.revision === remote || (!remote && !hasRecords(local))) {
          applyCloudWorkspace(local, remote, true);
        } else if (base === remote) {
          if (!(await repository.publish(plan, head, isCurrent))) {
            scheduled = true;
            return;
          }
          // New edits made during the final commit belong on top of the published revision.
          if (!active()) return;
          applyCloudWorkspace(getWorkspaceDocument(), plan.revision, isCurrent());
        } else if (head) {
          const remoteWorkspace = await repository.read(head, plan);
          if (!isCurrent()) return;
          const locallyChanged = plan.revision !== base && (base !== null || hasRecords(local));
          if (locallyChanged && !(await repository.archive(plan, head, isCurrent))) {
            scheduled = true;
            return;
          }
          if (!isCurrent()) return;
          applyCloudWorkspace(remoteWorkspace, head.revision, true);
          if (locallyChanged) importPending = false;
        } else {
          // A missing remote head after successful sync requires an explicit recovery.
          throw new Error('Cloud workspace no longer exists');
        }
      }

      await flushStorage();
      if (!active()) return;
      if (useNotesStore.getState().saveError) {
        setSyncState('failed');
        return;
      }
      finishImport();
      const savedConflicts = await repository.listConflicts();
      if (active()) {
        setConflicts(savedConflicts);
        setSyncState(scheduled ? 'pending' : 'synced');
      }
    } catch (error) {
      if (!active()) return;
      const offline =
        !navigator.onLine || (error instanceof FirebaseError && error.code === 'unavailable');
      setSyncState(offline ? 'offline' : 'failed');
      if (offline && navigator.onLine) schedule(5000);
    } finally {
      running = false;
      if (scheduled) {
        scheduled = false;
        schedule();
      }
    }
  }

  copyLocal = async () => {
    if (!active() || syncState() !== 'synced' || running || importPending || copyingLocal)
      return false;
    if (!localCandidateLoaded) return false;
    const source = localCandidate;
    if (!source) return false;
    copyingLocal = true;
    try {
      const loaded = await materializeDocument(source);
      if (!active() || syncState() !== 'synced' || running) return false;
      const merged = mergeLocalPages(loaded, getWorkspaceDocument());
      importPending = true;
      applyCloudWorkspace(merged, getCloudRevision());
      setSyncState('pending');
      schedule(0);
      return true;
    } catch {
      return false;
    } finally {
      copyingLocal = false;
    }
  };

  void localSource().then((source) => {
    if (!active()) return;
    localCandidate = source;
    localCandidateLoaded = true;
    setHasLocalPages(Boolean(source));
  });

  const unsubscribe = useNotesStore.subscribe((next, previous) => {
    if (
      next.notes === previous.notes &&
      next.folders === previous.folders &&
      next.trash === previous.trash &&
      next.templates === previous.templates &&
      next.tagColors === previous.tagColors
    )
      return;
    setSyncState(navigator.onLine ? 'pending' : 'offline');
    schedule();
  });
  const unwatch = repository.watch(
    () => schedule(),
    () => {
      if (active()) setSyncState(navigator.onLine ? 'failed' : 'offline');
    },
  );
  const online = () => schedule(0);
  const offline = () => setSyncState('offline');
  const focus = () => {
    if (navigator.onLine) schedule(0);
  };
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  window.addEventListener('focus', focus);
  syncNow = online;
  schedule(0);

  return () => {
    closed = true;
    unsubscribe();
    unwatch();
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    window.removeEventListener('focus', focus);
    if (timer !== undefined) clearTimeout(timer);
    if (activeRepository === repository) {
      activeRepository = undefined;
      copyLocal = undefined;
      syncNow = undefined;
    }
  };
}
