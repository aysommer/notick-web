import { create } from 'solid-zustand';
import type { Block, Folder, Note, NotickDocument } from '@/types';
import { DOCUMENT_VERSION } from '@/types';
import {
  canCreateFolder,
  canMoveFolder,
  createId,
  createIndexedDbAdapter,
  type SaveResult,
} from '@/services';

/**
 * Notes & folders state (F1). Every mutation queues a debounced write to the
 * storage adapter; App flushes the queue before the page unloads.
 */
interface NotesState {
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
  hydrated: boolean;
  saveError: string | null;
  recoveryDocument: NotickDocument | null;

  hydrate: (notes: Record<string, Note>, folders: Record<string, Folder>) => void;
  createNote: (folderId: string | null) => Note;
  renameNote: (id: string, title: string) => void;
  updateNoteBlocks: (id: string, blocks: Block[]) => void;
  deleteNote: (id: string) => void;
  moveNote: (id: string, folderId: string | null) => void;
  setNoteIcon: (id: string, icon: string | undefined) => void;
  createFolder: (name: string, parentId?: string | null) => Folder | undefined;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  moveFolder: (id: string, parentId: string | null) => boolean;
}

const saveMessages = {
  saved: null,
  conflict: 'Notes changed in another tab. Changes in this tab have not been saved.',
  failed: 'Could not save your notes. Changes are still in this tab. Try saving again.',
};

const storage = createIndexedDbAdapter(
  (result) => useNotesStore.setState({ saveError: saveMessages[result] }),
  (recoveryDocument) => useNotesStore.setState({ recoveryDocument }),
);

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
  const { notes, folders } = useNotesStore.getState();
  return { version: DOCUMENT_VERSION, notes, folders };
}

/** Updates the live workspace only after storage accepts the replacement. */
export async function replaceWorkspace(doc: NotickDocument): Promise<SaveResult> {
  const result = await storage.replace(doc);
  if (result === 'saved') {
    useNotesStore.setState({ notes: doc.notes, folders: doc.folders, saveError: null });
  }
  return result;
}

/** Queues a snapshot of the current workspace. */
function persist(get: () => NotesState) {
  const { notes, folders } = get();
  void storage.save({ version: DOCUMENT_VERSION, notes, folders });
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: {},
  folders: {},
  hydrated: false,
  saveError: null,
  recoveryDocument: null,

  hydrate: (notes, folders) => {
    set(() => ({ notes, folders, hydrated: true }));
  },

  createNote: (folderId) => {
    const now = Date.now();
    const note: Note = {
      id: createId(),
      folderId: folderId !== null && Object.hasOwn(get().folders, folderId) ? folderId : null,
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
    if (!Object.hasOwn(get().notes, id)) return;
    set((s) => {
      const { [id]: _removed, ...rest } = s.notes;
      return { notes: rest };
    });
    persist(get);
  },

  moveNote: (id, folderId) => {
    const { notes, folders } = get();
    if (!Object.hasOwn(notes, id) || (folderId !== null && !Object.hasOwn(folders, folderId)))
      return;
    if (notes[id].folderId === folderId) return;
    set({ notes: { ...notes, [id]: { ...notes[id], folderId, updatedAt: Date.now() } } });
    persist(get);
  },

  setNoteIcon: (id, icon) => {
    const { notes } = get();
    if (!Object.hasOwn(notes, id) || notes[id].icon === icon) return;
    set({ notes: { ...notes, [id]: { ...notes[id], icon, updatedAt: Date.now() } } });
    persist(get);
  },

  createFolder: (name, parentId = null) => {
    if (!canCreateFolder(get().folders, parentId)) return;
    const folder: Folder = {
      id: createId(),
      name,
      parentId,
      createdAt: Date.now(),
    };
    set((s) => ({ folders: { ...s.folders, [folder.id]: folder } }));
    persist(get);
    return folder;
  },

  renameFolder: (id, name) => {
    if (!Object.hasOwn(get().folders, id)) return;
    set((s) => {
      const folder = s.folders[id];
      return { folders: { ...s.folders, [id]: { ...folder, name } } };
    });
    persist(get);
  },

  moveFolder: (id, parentId) => {
    const { folders } = get();
    if (!Object.hasOwn(folders, id) || !canMoveFolder(folders, id, parentId)) return false;
    if (folders[id].parentId === parentId) return true;
    set({ folders: { ...folders, [id]: { ...folders[id], parentId } } });
    persist(get);
    return true;
  },

  deleteFolder: (id) => {
    if (!Object.hasOwn(get().folders, id)) return;
    set((s) => {
      const { [id]: removed, ...rest } = s.folders;
      const folders = Object.fromEntries(
        Object.entries(rest).map(([fid, folder]) => [
          fid,
          folder.parentId === id ? { ...folder, parentId: removed.parentId } : folder,
        ]),
      );
      // Orphan notes move to "no folder" instead of being lost.
      const notes = Object.fromEntries(
        Object.entries(s.notes).map(([nid, note]) => [
          nid,
          note.folderId === id ? { ...note, folderId: null } : note,
        ]),
      );
      return { folders, notes };
    });
    persist(get);
  },
}));
