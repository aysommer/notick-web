import { create } from 'solid-zustand';
import type { Folder, Note } from '@/types';
import { DOCUMENT_VERSION } from '@/types';
import { createId, createLocalStorageAdapter } from '@/services';

/**
 * Notes & folders state (F1). Persists to the storage adapter on every
 * mutation; the adapter itself coalesces writes.
 */
interface NotesState {
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
  hydrated: boolean;

  hydrate: (notes: Record<string, Note>, folders: Record<string, Folder>) => void;
  createNote: (folderId: string | null) => Note;
  renameNote: (id: string, title: string) => void;
  deleteNote: (id: string) => void;
  createFolder: (name: string, parentId?: string | null) => Folder;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
}

const storage = createLocalStorageAdapter();

/** Called after every mutation; the storage adapter coalesces writes. */
function persist(get: () => NotesState) {
  const { notes, folders } = get();
  void storage.save({ version: DOCUMENT_VERSION, notes, folders });
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: {},
  folders: {},
  hydrated: false,

  hydrate: (notes, folders) => {
    set(() => ({ notes, folders, hydrated: true }));
  },

  createNote: (folderId) => {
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
    set((s) => {
      const note = s.notes[id];
      if (!note) return {};
      return { notes: { ...s.notes, [id]: { ...note, title, updatedAt: Date.now() } } };
    });
    persist(get);
  },

  deleteNote: (id) => {
    set((s) => {
      const { [id]: _removed, ...rest } = s.notes;
      return { notes: rest };
    });
    persist(get);
  },

  createFolder: (name, parentId = null) => {
    const folder: Folder = { id: createId(), name, parentId, createdAt: Date.now() };
    set((s) => ({ folders: { ...s.folders, [folder.id]: folder } }));
    persist(get);
    return folder;
  },

  renameFolder: (id, name) => {
    set((s) => {
      const folder = s.folders[id];
      if (!folder) return {};
      return { folders: { ...s.folders, [id]: { ...folder, name } } };
    });
    persist(get);
  },

  deleteFolder: (id) => {
    set((s) => {
      const { [id]: _removed, ...rest } = s.folders;
      // Orphan notes move to "no folder" instead of being lost.
      const notes = Object.fromEntries(
        Object.entries(s.notes).map(([nid, note]) => [
          nid,
          note.folderId === id ? { ...note, folderId: null } : note,
        ]),
      );
      return { folders: rest, notes };
    });
    persist(get);
  },
}));
