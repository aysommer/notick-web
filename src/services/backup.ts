import { t } from '@/i18n';
import { folderTrail, MAX_FOLDER_LEVELS } from './folders';
import { DOCUMENT_VERSION, type Block, type NotickDocument } from '@/types';
import { normalizeDocument } from './document';

function hasCycle(parents: ReadonlyMap<string, string | null>) {
  const visited = new Set<string>();
  for (const id of parents.keys()) {
    const path = new Set<string>();
    let current: string | null = id;
    while (current !== null && !visited.has(current)) {
      if (path.has(current)) return true;
      path.add(current);
      current = parents.get(current) ?? null;
    }
    for (const entry of path) visited.add(entry);
  }
  return false;
}

function validBlockTree(blocks: Block[]) {
  const ids = new Set(blocks.map(({ id }) => id));
  if (ids.size !== blocks.length) return false;
  const parents = new Map<string, string>();
  for (const block of blocks) {
    for (const child of block.children ?? []) {
      if (!ids.has(child) || parents.has(child)) return false;
      parents.set(child, block.id);
    }
  }
  return !hasCycle(parents);
}

export function parseBackup(text: string): NotickDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Choose a valid JSON backup.');
  }

  if (
    typeof raw === 'object' &&
    raw !== null &&
    'version' in raw &&
    raw.version !== DOCUMENT_VERSION
  ) {
    throw new Error(
      t('Unsupported backup version. This app imports version {version}.', {
        version: DOCUMENT_VERSION,
      }),
    );
  }

  const doc = normalizeDocument(raw);
  if (doc === null) throw new Error('The file is missing required note, folder, or block fields.');

  const folders = Object.values(doc.folders);
  const knownFolder = (id: string | null) => id === null || Object.hasOwn(doc.folders, id);
  if (
    folders.some(({ parentId }) => !knownFolder(parentId)) ||
    hasCycle(new Map(folders.map(({ id, parentId }) => [id, parentId]))) ||
    Object.values(doc.notes).some(({ folderId }) => !knownFolder(folderId))
  ) {
    throw new Error('The backup contains missing or circular folder references.');
  }

  const depths = new Map<string, number>();
  for (const folder of folders) {
    const path: string[] = [];
    let id: string | null = folder.id;
    while (id !== null && !depths.has(id)) {
      path.push(id);
      if (path.length > MAX_FOLDER_LEVELS) {
        throw new Error(
          t('Folders can be nested up to {count} levels.', { count: MAX_FOLDER_LEVELS }),
        );
      }
      id = doc.folders[id].parentId;
    }
    let depth = id === null ? 0 : depths.get(id)!;
    for (const entry of path.reverse()) depths.set(entry, ++depth);
    if (depth > MAX_FOLDER_LEVELS) {
      throw new Error(
        t('Folders can be nested up to {count} levels.', { count: MAX_FOLDER_LEVELS }),
      );
    }
  }

  if (Object.values(doc.notes).some(({ blocks }) => !validBlockTree(blocks))) {
    throw new Error('The backup contains duplicate block IDs or invalid nested blocks.');
  }

  for (const entry of doc.trash ?? []) {
    if (Object.values(entry.notes).some(({ blocks }) => !validBlockTree(blocks))) {
      throw new Error('The backup contains duplicate block IDs or invalid nested blocks.');
    }
    if (entry.target.kind !== 'folder') continue;
    const root = entry.folders[entry.target.id];
    const inside = (id: string | null) => id !== null && Object.hasOwn(entry.folders, id);
    if (
      inside(root.parentId) ||
      Object.values(entry.folders).some(
        (folder) => folderTrail(entry.folders, folder.id)[0]?.id !== root.id,
      ) ||
      Object.values(entry.notes).some(({ folderId }) => !inside(folderId))
    ) {
      throw new Error('The backup contains missing or circular folder references.');
    }
  }

  return doc;
}

export function downloadBackup(doc: NotickDocument) {
  downloadText(JSON.stringify(doc, null, 2), 'json', 'application/json');
}

export function downloadText(text: string, extension: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `notick-${new Date().toISOString().slice(0, 10)}.${extension}`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
