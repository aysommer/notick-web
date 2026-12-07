import {
  BLOCK_TYPES,
  DOCUMENT_VERSION,
  type Block,
  type Folder,
  type Note,
  type NotickDocument,
} from '@/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

function isNote(value: unknown, id: string): value is Note {
  return (
    isRecord(value) &&
    id.length > 0 &&
    value.id === id &&
    isNullableId(value.folderId) &&
    typeof value.title === 'string' &&
    (value.icon === undefined || typeof value.icon === 'string') &&
    Array.isArray(value.blocks) &&
    value.blocks.every(isBlock) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

function isFolder(value: unknown, id: string): value is Folder {
  return (
    isRecord(value) &&
    id.length > 0 &&
    value.id === id &&
    isNullableId(value.parentId) &&
    typeof value.name === 'string' &&
    Number.isFinite(value.createdAt)
  );
}

function isEntityMap<T>(
  value: unknown,
  isEntity: (value: unknown, id: string) => value is T,
): value is Record<string, T> {
  return isRecord(value) && Object.entries(value).every(([id, entity]) => isEntity(entity, id));
}

/** Validates the v1 document without dropping records from an invalid snapshot. */
export function normalizeDocument(raw: unknown): NotickDocument | null {
  if (
    !isRecord(raw) ||
    raw.version !== DOCUMENT_VERSION ||
    !isEntityMap(raw.notes, isNote) ||
    !isEntityMap(raw.folders, isFolder)
  ) {
    return null;
  }

  return { version: DOCUMENT_VERSION, notes: raw.notes, folders: raw.folders };
}

/** A fresh empty document at the current schema version. */
export function createEmptyDocument(): NotickDocument {
  return { version: DOCUMENT_VERSION, notes: {}, folders: {} };
}
