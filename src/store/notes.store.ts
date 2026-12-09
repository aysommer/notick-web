import { create } from 'solid-zustand';
import type {
  Block,
  Folder,
  Note,
  NotickDocument,
  PageTemplate,
  TagColor,
  TagColors,
  TrashEntry,
  WorkspaceTarget,
} from '@/types';
import { DOCUMENT_VERSION } from '@/types';
import {
  canCreateFolder,
  canMoveFolder,
  pageLocations,
  createId,
  getWorkspacePage,
  tagKey,
  type WorkspacePage,
  createIndexedDbAdapter,
  type SaveResult,
  type ItemDrop,
  dropItems,
  trashItem,
  materializePage,
  materializePages,
  type PageVersion,
} from '@/services';

/**
 * Notes & folders state (F1). Every mutation queues a debounced write to the
 * storage adapter; App flushes the queue before the page unloads.
 */
interface NotesState {
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
  trash: TrashEntry[];
  templates: Record<string, PageTemplate>;
  tagColors: TagColors;
  hydrated: boolean;
  loadError: boolean;
  saveError: string | null;
  recoveryDocument: NotickDocument | null;

  hydrate: (doc: NotickDocument) => void;
  dropItem: (target: WorkspaceTarget, drop: ItemDrop) => boolean;
  restoreItem: (target: WorkspaceTarget) => void;
  purgeTrash: (target?: WorkspaceTarget) => void;
  toggleFavorite: (target: WorkspaceTarget) => void;
  addTag: (target: WorkspaceTarget, name: string, color?: TagColor | '') => boolean;
  setTagColor: (name: string, color: TagColor | '') => void;
  removeTag: (target: WorkspaceTarget, tag: string) => void;
  changeTag: (tag: string, name?: string, color?: TagColor | '') => boolean;
  createNote: (folderId: string | null) => Note | undefined;
  duplicateNote: (id: string, title: string) => Promise<Note | undefined>;
  saveTemplate: (id: string, title: string) => Promise<boolean>;
  createFromTemplate: (id: string) => Note | undefined;
  deleteTemplate: (id: string) => void;
  renameNote: (id: string, title: string) => void;
  updateNoteBlocks: (id: string, blocks: Block[]) => void;
  deleteNote: (id: string) => Promise<boolean>;
  moveNote: (id: string, folderId: string | null) => boolean;
  setNoteIcon: (id: string, icon: string | undefined) => void;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => Promise<boolean>;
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
    (doc.templates === state.templates ||
      (!doc.templates && !Object.keys(state.templates).length)) &&
    (doc.tagColors === state.tagColors ||
      (!doc.tagColors && !Object.keys(state.tagColors).length)) &&
    (doc.trash === state.trash || (!doc.trash && state.trash.length === 0))
  );
}

export function isCloudClean() {
  return storage.isCloudClean();
}

export function applyCloudWorkspace(
  doc: NotickDocument,
  revision: string | null,
  cloudClean = false,
) {
  void storage.save(doc, revision, { cloudClean });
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
      templates: doc.templates ?? {},
      tagColors: doc.tagColors ?? {},
      saveError: null,
    });
  }
  return result;
}

export async function listPageVersions(id: string) {
  await storage.flush();
  if (useNotesStore.getState().saveError) throw new Error('Pending page could not be saved');
  return storage.listVersions(id);
}

export function readPageVersion(pageId: string, versionId: string) {
  return storage.readVersion(pageId, versionId);
}

export async function restorePageVersion(id: string, version: PageVersion) {
  await storage.flush();
  const state = useNotesStore.getState();
  if (state.saveError || !Object.hasOwn(state.notes, id)) return false;
  const note = state.notes[id];
  const next = {
    ...note,
    title: version.title,
    icon: version.icon,
    blocks: version.blocks,
    updatedAt: Date.now(),
  };
  useNotesStore.setState({ notes: { ...state.notes, [id]: next } });
  void storage.save(getWorkspaceDocument(), undefined, { versionFor: id });
  await storage.flush();
  return !useNotesStore.getState().saveError;
}

function workspaceSnapshot({
  notes,
  folders,
  trash,
  templates,
  tagColors,
}: NotesState): NotickDocument {
  return {
    version: DOCUMENT_VERSION,
    notes,
    folders,
    ...(trash.length ? { trash } : {}),
    ...(Object.keys(tagColors).length ? { tagColors } : {}),
    ...(Object.keys(templates).length ? { templates } : {}),
  };
}

function copyPageContent(source: PageTemplate, title: string): PageTemplate {
  const blockIds = new Map(source.blocks.map(({ id }) => [id, createId()]));
  const now = Date.now();
  return {
    id: createId(),
    title,
    icon: source.icon,
    tags: source.tags?.slice(),
    blocks: source.blocks.map((block) => ({
      ...block,
      id: blockIds.get(block.id)!,
      children: block.children?.flatMap((id) => {
        const child = blockIds.get(id);
        return child ? [child] : [];
      }),
      target: block.target && { ...block.target },
    })),
    createdAt: now,
    updatedAt: now,
  };
}

/** Queues a snapshot of the current workspace. */
function persist(get: () => NotesState) {
  void storage.save(workspaceSnapshot(get()));
}

function matchesTarget(entry: TrashEntry, target: WorkspaceTarget) {
  return entry.target.kind === target.kind && entry.target.id === target.id;
}

function tagPaletteWithColor(tagColors: TagColors, key: string, color: TagColor | '') {
  const previous = Object.hasOwn(tagColors, key) ? tagColors[key] : '';
  if (previous === color) return tagColors;
  if (color) return { ...tagColors, [key]: color };
  const updated = { ...tagColors };
  delete updated[key];
  return updated;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: {},
  folders: {},
  trash: [],
  templates: {},
  tagColors: {},
  hydrated: false,
  loadError: false,
  saveError: null,
  recoveryDocument: null,

  hydrate: (doc) => {
    set({
      notes: doc.notes,
      folders: doc.folders,
      trash: doc.trash ?? [],
      templates: doc.templates ?? {},
      tagColors: doc.tagColors ?? {},
      hydrated: true,
    });
  },

  toggleFavorite: (target) => {
    const { notes, folders } = get();
    const page = getWorkspacePage(notes, folders, target);
    if (page) updatePageMetadata(target, { favorite: page.favorite ? undefined : true });
  },

  setTagColor: (name, color) => {
    const key = tagKey(name);
    if (!key) return;
    const { tagColors } = get();
    const updated = tagPaletteWithColor(tagColors, key, color);
    if (updated === tagColors) return;
    set({ tagColors: updated });
    persist(get);
  },

  addTag: (target, name, color) => {
    const key = tagKey(name);
    const { notes, folders } = get();
    const page = getWorkspacePage(notes, folders, target);
    if (!key || !page) return false;
    if (color !== undefined) get().setTagColor(name, color);
    if (page.tags?.some((tag) => tagKey(tag) === key)) return true;
    const existing = [...Object.values(notes), ...Object.values(folders)]
      .flatMap(({ tags }) => tags ?? [])
      .find((tag) => tagKey(tag) === key);
    updatePageMetadata(target, { tags: [...(page.tags ?? []), existing ?? name.trim()] });
    return true;
  },

  removeTag: (target, tag) => {
    const { notes, folders } = get();
    const page = getWorkspacePage(notes, folders, target);
    const key = tagKey(tag);
    const tags = page?.tags?.filter((name) => tagKey(name) !== key);
    if (tags && tags.length !== page?.tags?.length) {
      updatePageMetadata(target, { tags: tags.length ? tags : undefined });
    }
  },

  changeTag: (tag, name, color) => {
    const key = tagKey(tag);
    const replacement = name?.trim();
    if (!key || replacement === '') return false;
    const replacementKey = replacement === undefined ? undefined : tagKey(replacement);
    const state = get();
    const canonical =
      replacementKey !== undefined && replacementKey !== key
        ? ([...Object.values(state.notes), ...Object.values(state.folders)]
            .flatMap((page) => page.tags ?? [])
            .find((candidate) => tagKey(candidate) === replacementKey) ?? replacement)
        : replacement;
    const now = Date.now();
    function transform<T extends Pick<WorkspacePage, 'tags' | 'updatedAt'>>(
      pages: Record<string, T>,
    ) {
      if (replacement === tag) return pages;
      const entries = Object.entries(pages);
      let changed = false;
      const updated = entries.map(([id, page]) => {
        if (!page.tags?.some((name) => tagKey(name) === key)) return [id, page] as const;
        const tags = page.tags.filter((name) => tagKey(name) !== key);
        if (canonical && !tags.some((name) => tagKey(name) === replacementKey))
          tags.push(canonical);
        if (
          tags.length === page.tags.length &&
          tags.every((name, index) => name === page.tags?.[index])
        )
          return [id, page] as const;
        changed = true;
        return [id, { ...page, tags: tags.length ? tags : undefined, updatedAt: now }] as const;
      });
      return changed ? Object.fromEntries(updated) : pages;
    }
    const notes = transform(state.notes);
    const folders = transform(state.folders);
    const templates = transform(state.templates);
    const trash = state.trash.map((entry) => {
      const entryNotes = transform(entry.notes);
      const entryFolders = transform(entry.folders);
      return entryNotes === entry.notes && entryFolders === entry.folders
        ? entry
        : { ...entry, notes: entryNotes, folders: entryFolders };
    });
    let tagColors = state.tagColors;
    if (key !== replacementKey && Object.hasOwn(tagColors, key)) {
      tagColors = { ...tagColors };
      if (replacementKey && !Object.hasOwn(tagColors, replacementKey))
        tagColors = { ...tagColors, [replacementKey]: tagColors[key] };
      delete tagColors[key];
    }
    if (replacementKey && color !== undefined) {
      tagColors = tagPaletteWithColor(tagColors, replacementKey, color);
    }
    if (
      notes !== state.notes ||
      folders !== state.folders ||
      templates !== state.templates ||
      tagColors !== state.tagColors ||
      trash.some((entry, index) => entry !== state.trash[index])
    ) {
      set({ notes, folders, trash, templates, tagColors });
      persist(get);
    }
    return true;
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

  duplicateNote: async (id, title) => {
    const source = get().notes[id];
    if (!Object.hasOwn(get().notes, id)) return;
    const content = await materializePage(source);
    const state = get();
    if (state.notes[id] !== source) return;
    const note: Note = { ...copyPageContent(content, title), folderId: source.folderId };
    const items = { notes: { ...state.notes, [note.id]: note }, folders: state.folders };
    const ordered = dropItems(
      items,
      { kind: 'note', id: note.id },
      {
        parentId: source.folderId,
        anchorId: id,
        after: true,
      },
    );
    set({ notes: ordered?.notes ?? items.notes });
    persist(get);
    return note;
  },

  saveTemplate: async (id, title) => {
    const { notes } = get();
    if (!Object.hasOwn(notes, id) || !title.trim()) return false;
    const content = await materializePage(notes[id]);
    if (get().notes[id] !== notes[id]) return false;
    const template = copyPageContent(content, title.trim());
    set((state) => ({ templates: { ...state.templates, [template.id]: template } }));
    persist(get);
    return true;
  },

  createFromTemplate: (id) => {
    const { notes, templates } = get();
    if (!Object.hasOwn(templates, id)) return;
    const source = templates[id];
    const note: Note = { ...copyPageContent(source, source.title), folderId: null };
    set({ notes: { ...notes, [note.id]: note } });
    persist(get);
    return note;
  },

  deleteTemplate: (id) => {
    const templates = { ...get().templates };
    if (!Object.hasOwn(templates, id)) return;
    delete templates[id];
    set({ templates });
    persist(get);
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

  deleteNote: (id) => removeItem({ kind: 'note', id }),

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

  deleteFolder: (id) => removeItem({ kind: 'folder', id }),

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

function updatePageMetadata(
  target: WorkspaceTarget,
  changes: Pick<WorkspacePage, 'favorite' | 'tags'>,
) {
  const state = useNotesStore.getState();
  const updatedAt = Date.now();
  if (target.kind === 'note' && Object.hasOwn(state.notes, target.id)) {
    useNotesStore.setState({
      notes: { ...state.notes, [target.id]: { ...state.notes[target.id], ...changes, updatedAt } },
    });
  } else if (target.kind === 'folder' && Object.hasOwn(state.folders, target.id)) {
    useNotesStore.setState({
      folders: {
        ...state.folders,
        [target.id]: { ...state.folders[target.id], ...changes, updatedAt },
      },
    });
  } else return;
  persist(useNotesStore.getState);
}

async function removeItem(target: WorkspaceTarget) {
  const state = useNotesStore.getState();
  const entry = trashItem(state, target);
  if (!entry) return false;
  const notes = await materializePages(entry.notes);
  const current = useNotesStore.getState();
  if (
    current.notes !== state.notes ||
    current.folders !== state.folders ||
    current.trash !== state.trash
  )
    return false;
  useNotesStore.setState({
    notes: Object.fromEntries(
      Object.entries(state.notes).filter(([id]) => !Object.hasOwn(entry.notes, id)),
    ),
    folders: Object.fromEntries(
      Object.entries(state.folders).filter(([id]) => !Object.hasOwn(entry.folders, id)),
    ),
    trash: [...state.trash, { ...entry, notes }],
  });
  persist(useNotesStore.getState);
  return true;
}
