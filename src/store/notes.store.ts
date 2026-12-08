import { create } from 'solid-zustand';
import type { Block, Folder, Note, NotickDocument, TrashEntry, WorkspaceTarget } from '@/types';
import { DOCUMENT_VERSION } from '@/types';
import {
  canCreateFolder,
  canMoveFolder,
  pageLocations,
  createId,
  createIndexedDbAdapter,
  type SaveResult,
  type ItemDrop,
  dropItems,
  trashItem,
} from '@/services';

/**
 * Notes & folders state (F1). Every mutation queues a debounced write to the
 * storage adapter; App flushes the queue before the page unloads.
 */
interface NotesState {
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
  trash: TrashEntry[];
  hydrated: boolean;
  saveError: string | null;
  recoveryDocument: NotickDocument | null;

  hydrate: (doc: NotickDocument) => void;
  dropItem: (target: WorkspaceTarget, drop: ItemDrop) => boolean;
  restoreItem: (target: WorkspaceTarget) => void;
  purgeTrash: (target?: WorkspaceTarget) => void;
  createNote: (folderId: string | null) => Note | undefined;
  renameNote: (id: string, title: string) => void;
  updateNoteBlocks: (id: string, blocks: Block[]) => void;
  deleteNote: (id: string) => void;
  moveNote: (id: string, folderId: string | null) => boolean;
  setNoteIcon: (id: string, icon: string | undefined) => void;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  moveFolder: (id: string, parentId: string | null) => boolean;
}

const saveMessages = {
  saved: null,
  conflict: 'Pages changed in another tab. Changes in this tab have not been saved.',
  failed: 'Could not save your pages. Changes are still in this tab. Try saving again.',
};

function makeStorage(scope?: string) {
  return createIndexedDbAdapter(
    (result) => useNotesStore.setState({ saveError: saveMessages[result] }),
    (recoveryDocument) => useNotesStore.setState({ recoveryDocument }),
    scope,
  );
}

const localStorageAdapter = makeStorage();
let storage = localStorageAdapter;

export function selectWorkspaceStorage(scope: string) {
  storage = makeStorage(scope);
}

export function getCloudRevision() {
  return storage.getCloudRevision();
}

export async function loadLocalWorkspace() {
  return localStorageAdapter.load();
}

export function workspaceIsCurrent(doc: NotickDocument) {
  const state = useNotesStore.getState();
  return (
    doc.notes === state.notes &&
    doc.folders === state.folders &&
    (doc.trash === state.trash || (!doc.trash && state.trash.length === 0))
  );
}

export function applyCloudWorkspace(doc: NotickDocument, revision: string | null) {
  void storage.save(doc, revision);
  if (!workspaceIsCurrent(doc)) useNotesStore.getState().hydrate(doc);
}

/** Writes any queued document immediately (used on page unload). */
export function flushStorage(onHide = false): Promise<void> {
  if (onHide) storage.checkpoint();
  return storage.flush();
}

export function clearRecovery() {
  storage.clearRecovery();
  useNotesStore.setState({ recoveryDocument: null });
}

/** Loads and validates the stored document, or null when storage is empty. */
export async function loadStoredDocument(): Promise<NotickDocument | null> {
  return storage.load();
}

export function getWorkspaceDocument(): NotickDocument {
  return workspaceSnapshot(useNotesStore.getState());
}

/** Updates the live workspace only after storage accepts the replacement. */
export async function replaceWorkspace(doc: NotickDocument): Promise<SaveResult> {
  const result = await storage.replace(doc);
  if (result === 'saved') {
    useNotesStore.setState({
      notes: doc.notes,
      folders: doc.folders,
      trash: doc.trash ?? [],
      saveError: null,
    });
  }
  return result;
}

function workspaceSnapshot({ notes, folders, trash }: NotesState): NotickDocument {
  return { version: DOCUMENT_VERSION, notes, folders, ...(trash.length ? { trash } : {}) };
}

/** Queues a snapshot of the current workspace. */
function persist(get: () => NotesState) {
  void storage.save(workspaceSnapshot(get()));
}

function matchesTarget(entry: TrashEntry, target: WorkspaceTarget) {
  return entry.target.kind === target.kind && entry.target.id === target.id;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: {},
  folders: {},
  trash: [],
  hydrated: false,
  saveError: null,
  recoveryDocument: null,

  hydrate: (doc) => {
    set({ notes: doc.notes, folders: doc.folders, trash: doc.trash ?? [], hydrated: true });
  },

  createNote: (folderId) => {
    if (!canCreateFolder(pageLocations(get().folders, get().notes), folderId)) return;
    const now = Date.now();
    const note: Note = {
      id: createId(),
      folderId,
      title: '',
      blocks: [],
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ notes: { ...s.notes, [note.id]: note } }));
    persist(get);
    return note;
  },

  renameNote: (id, title) => {
    if (!Object.hasOwn(get().notes, id)) return;
    set((s) => {
      const note = s.notes[id];
      return { notes: { ...s.notes, [id]: { ...note, title, updatedAt: Date.now() } } };
    });
    persist(get);
  },

  updateNoteBlocks: (id, blocks) => {
    const { notes } = get();
    if (!Object.hasOwn(notes, id)) return;
    const note = notes[id];
    set({ notes: { ...notes, [id]: { ...note, blocks, updatedAt: Date.now() } } });
    persist(get);
  },

  deleteNote: (id) => {
    removeItem({ kind: 'note', id });
  },

  moveNote: (id, folderId) => {
    const { notes, folders } = get();
    if (!Object.hasOwn(notes, id) || !canMoveFolder(pageLocations(folders, notes), id, folderId))
      return false;
    if (notes[id].folderId === folderId) return true;
    set({ notes: { ...notes, [id]: { ...notes[id], folderId, updatedAt: Date.now() } } });
    persist(get);
    return true;
  },

  setNoteIcon: (id, icon) => {
    const { notes } = get();
    if (!Object.hasOwn(notes, id) || notes[id].icon === icon) return;
    set({ notes: { ...notes, [id]: { ...notes[id], icon, updatedAt: Date.now() } } });
    persist(get);
  },

  renameFolder: (id, name) => {
    if (!Object.hasOwn(get().folders, id)) return;
    set((s) => {
      const folder = s.folders[id];
      return { folders: { ...s.folders, [id]: { ...folder, name, updatedAt: Date.now() } } };
    });
    persist(get);
  },

  moveFolder: (id, parentId) => {
    const { folders } = get();
    if (
      !Object.hasOwn(folders, id) ||
      !canMoveFolder(pageLocations(folders, get().notes), id, parentId)
    )
      return false;
    if (folders[id].parentId === parentId) return true;
    set({ folders: { ...folders, [id]: { ...folders[id], parentId, updatedAt: Date.now() } } });
    persist(get);
    return true;
  },

  deleteFolder: (id) => {
    removeItem({ kind: 'folder', id });
  },

  dropItem: (target, drop) => {
    const changes = dropItems(get(), target, drop);
    if (!changes) return false;
    set(changes);
    persist(get);
    return true;
  },

  restoreItem: (target) => {
    const state = get();
    const entry = state.trash.find((entry) => matchesTarget(entry, target));
    if (!entry) return;
    const notes = { ...state.notes, ...entry.notes };
    const folders = { ...state.folders, ...entry.folders };
    if (target.kind === 'folder') {
      const root = entry.folders[target.id];
      if (!canMoveFolder(pageLocations(folders, notes), root.id, root.parentId))
        folders[root.id] = { ...root, parentId: null };
    } else {
      const note = entry.notes[target.id];
      if (!canMoveFolder(pageLocations(folders, notes), note.id, note.folderId))
        notes[note.id] = { ...note, folderId: null };
    }
    set({ notes, folders, trash: state.trash.filter((item) => item !== entry) });
    persist(get);
  },

  purgeTrash: (target) => {
    set((state) => ({
      trash: target ? state.trash.filter((entry) => !matchesTarget(entry, target)) : [],
    }));
    persist(get);
  },
}));

function removeItem(target: WorkspaceTarget) {
  const state = useNotesStore.getState();
  const entry = trashItem(state, target);
  if (!entry) return;
  useNotesStore.setState({
    notes: Object.fromEntries(
      Object.entries(state.notes).filter(([id]) => !Object.hasOwn(entry.notes, id)),
    ),
    folders: Object.fromEntries(
      Object.entries(state.folders).filter(([id]) => !Object.hasOwn(entry.folders, id)),
    ),
    trash: [...state.trash, entry],
  });
  persist(useNotesStore.getState);
}
