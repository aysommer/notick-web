import { DOCUMENT_VERSION, type Folder, type Note, type NotickDocument } from '@/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates and normalizes a raw document loaded from storage or imported
 * JSON. Returns null when the shape is unusable. Documents from a future
 * schema version are rejected rather than guessed at.
 */
export function normalizeDocument(raw: unknown): NotickDocument | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.version !== 'number') return null;
  if (raw.version > DOCUMENT_VERSION) return null;

  const notes = isRecord(raw.notes) ? (raw.notes as Record<string, Note>) : {};
  const folders = isRecord(raw.folders) ? (raw.folders as Record<string, Folder>) : {};

  return { version: DOCUMENT_VERSION, notes, folders };
}

/** A fresh empty document at the current schema version. */
export function createEmptyDocument(): NotickDocument {
  return { version: DOCUMENT_VERSION, notes: {}, folders: {} };
}
