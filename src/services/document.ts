import {
  BLOCK_TYPES,
  isTagColor,
  type TagColors,
  DOCUMENT_VERSION,
  type Block,
  type Folder,
  type Note,
  type NotickDocument,
  type PageTemplate,
  type TrashEntry,
} from '@/types';
import { tagKey } from './pageMetadata';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTagColors(value: unknown): value is TagColors {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([key, color]) => Boolean(key) && tagKey(key) === key && isTagColor(color),
    )
  );
}

function isNullableId(value: unknown): boolean {
  return value === null || (typeof value === 'string' && value.length > 0);
}

const blockTypes = new Set<string>(BLOCK_TYPES);

function isLinkTarget(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.kind === 'note' || value.kind === 'folder') &&
    typeof value.id === 'string' &&
    value.id.length > 0
  );
}

function isBlock(value: unknown): value is Block {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.type === 'string' &&
    blockTypes.has(value.type) &&
    (value.type !== 'link' || isLinkTarget(value.target)) &&
    typeof value.text === 'string' &&
    (value.checked === undefined || typeof value.checked === 'boolean') &&
    (value.children === undefined ||
      (Array.isArray(value.children) && value.children.every((id) => typeof id === 'string')))
  );
}

export function isBlockList(value: unknown): value is Block[] {
  return Array.isArray(value) && value.every(isBlock);
}

function validPageMetadata(page: Record<string, unknown>) {
  return (
    (page.favorite === undefined || typeof page.favorite === 'boolean') &&
    (page.tags === undefined ||
      (Array.isArray(page.tags) &&
        page.tags.every((tag) => typeof tag === 'string' && tag.trim().length > 0)))
  );
}

function isTemplate(value: unknown, id: string): value is PageTemplate {
  return (
    isRecord(value) &&
    id.length > 0 &&
    value.id === id &&
    validPageMetadata(value) &&
    typeof value.title === 'string' &&
    (value.icon === undefined || typeof value.icon === 'string') &&
    isBlockList(value.blocks) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

function isNote(value: unknown, id: string): value is Note {
  return (
    isRecord(value) &&
    (value.order === undefined || Number.isFinite(value.order)) &&
    isNullableId(value.folderId) &&
    isTemplate(value, id)
  );
}

function isFolder(value: unknown, id: string): value is Folder {
  return (
    isRecord(value) &&
    id.length > 0 &&
    value.id === id &&
    validPageMetadata(value) &&
    (value.order === undefined || Number.isFinite(value.order)) &&
    isNullableId(value.parentId) &&
    typeof value.name === 'string' &&
    Number.isFinite(value.createdAt) &&
    (value.updatedAt === undefined || Number.isFinite(value.updatedAt))
  );
}

function isEntityMap<T>(
  value: unknown,
  isEntity: (value: unknown, id: string) => value is T,
): value is Record<string, T> {
  return isRecord(value) && Object.entries(value).every(([id, entity]) => isEntity(entity, id));
}

function isTrashEntry(value: unknown): value is TrashEntry {
  return (
    isRecord(value) &&
    isLinkTarget(value.target) &&
    isRecord(value.target) &&
    typeof value.target.id === 'string' &&
    Number.isFinite(value.deletedAt) &&
    isEntityMap(value.notes, isNote) &&
    isEntityMap(value.folders, isFolder) &&
    (value.target.kind === 'note'
      ? Object.hasOwn(value.notes, value.target.id)
      : Object.hasOwn(value.folders, value.target.id))
  );
}

/** Validates the v1 document without dropping records from an invalid snapshot. */
export function normalizeDocument(raw: unknown): NotickDocument | null {
  if (
    !isRecord(raw) ||
    raw.version !== DOCUMENT_VERSION ||
    !isEntityMap(raw.notes, isNote) ||
    !isEntityMap(raw.folders, isFolder) ||
    (raw.tagColors !== undefined && !isTagColors(raw.tagColors)) ||
    (raw.templates !== undefined && !isEntityMap(raw.templates, isTemplate)) ||
    (raw.trash !== undefined && (!Array.isArray(raw.trash) || !raw.trash.every(isTrashEntry)))
  ) {
    return null;
  }

  const trash = raw.trash as TrashEntry[] | undefined;
  const noteIds = new Set(Object.keys(raw.notes));
  const folderIds = new Set(Object.keys(raw.folders));
  for (const entry of trash ?? []) {
    for (const id of Object.keys(entry.notes)) {
      if (noteIds.has(id)) return null;
      noteIds.add(id);
    }
    for (const id of Object.keys(entry.folders)) {
      if (folderIds.has(id)) return null;
      folderIds.add(id);
    }
  }
  return {
    version: DOCUMENT_VERSION,
    notes: raw.notes,
    folders: raw.folders,
    ...(trash?.length ? { trash } : {}),
    ...(raw.tagColors && Object.keys(raw.tagColors).length ? { tagColors: raw.tagColors } : {}),
    ...(raw.templates && Object.keys(raw.templates).length ? { templates: raw.templates } : {}),
  };
}

/** A fresh empty document at the current schema version. */
export function createEmptyDocument(): NotickDocument {
  return { version: DOCUMENT_VERSION, notes: {}, folders: {} };
}
