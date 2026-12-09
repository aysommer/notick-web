/**
 * Domain types — the single source of truth for the data model.
 * See docs/ROADMAP.md §1.4 for the schema rationale.
 */

export const BLOCK_TYPES = [
  'paragraph',
  'heading1',
  'heading2',
  'heading3',
  'heading4',
  'bulletedList',
  'numberedList',
  'toDoList',
  'toggleList',
  'callout',
  'divider',
  'link',
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export interface WorkspaceTarget {
  kind: 'note' | 'folder';
  id: string;
}

export interface Block {
  id: string;
  type: BlockType;
  text: string;
  /** to-do blocks only */
  checked?: boolean;
  /** nested block ids (toggle lists, indentation) */
  children?: string[];
  target?: WorkspaceTarget;
}

export interface Note {
  id: string;
  folderId: string | null;
  order?: number;
  favorite?: boolean;
  tags?: string[];
  title: string;
  /** emoji icon shown in the sidebar */
  icon?: string;
  blocks: Block[];
  createdAt: number;
  updatedAt: number;
}

export type PageTemplate = Pick<
  Note,
  'id' | 'title' | 'icon' | 'blocks' | 'tags' | 'createdAt' | 'updatedAt'
>;

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  order?: number;
  favorite?: boolean;
  tags?: string[];
  createdAt: number;
  updatedAt?: number;
}

export interface TrashEntry {
  target: WorkspaceTarget;
  deletedAt: number;
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
}

/** The exported JSON shape (F4: export / import). */
export const TAG_COLORS = ['red', 'orange', 'green', 'blue', 'purple', 'pink'] as const;
export type TagColor = (typeof TAG_COLORS)[number];
export type TagColors = Record<string, TagColor>;

export function isTagColor(value: unknown): value is TagColor {
  return typeof value === 'string' && (TAG_COLORS as readonly string[]).includes(value);
}

export interface NotickDocument {
  version: number;
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
  trash?: TrashEntry[];
  templates?: Record<string, PageTemplate>;
  tagColors?: TagColors;
}

export const DOCUMENT_VERSION = 1;
