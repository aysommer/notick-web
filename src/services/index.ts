export { createMemoryAdapter, STORAGE_KEY, type StorageAdapter, type SaveResult } from './storage';
export { normalizeDocument, createEmptyDocument } from './document';
export { createSeedDocument } from './seed';
export { createId } from './ids';
export {
  canCreateFolder,
  canMoveFolder,
  folderHeight,
  folderTrail,
  pageLocations,
  MAX_FOLDER_LEVELS,
} from './folders';
export { searchWorkspaceNotes, highlightMatches, searchExcerpt, searchTerms } from './search';
export { parseBackup, downloadBackup } from './backup';
export { createIndexedDbAdapter } from './indexedDb';
export { dropItems, orderedItems, trashItem, type ItemDrop } from './workspaceItems';
export { downloadMarkdown, parseMarkdown } from './markdown';

export { collectTags, getWorkspacePage, tagKey, type WorkspacePage } from './pageMetadata';
export {
  isDeferredBody,
  loadPageBlocks,
  materializeDocument,
  materializePage,
  materializePages,
  type PageVersion,
} from './workspaceDatabase';
