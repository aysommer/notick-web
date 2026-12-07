import type { Folder, Note, TrashEntry, WorkspaceTarget } from '@/types';
import { canMoveFolder, pageLocations } from './folders';

interface Items {
  notes: Record<string, Note>;
  folders: Record<string, Folder>;
}

export function orderedItems<T extends { order?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || 0);
}

export function trashItem(items: Items, target: WorkspaceTarget): TrashEntry | undefined {
  const { kind, id } = target;
  if (!Object.hasOwn(kind === 'note' ? items.notes : items.folders, id)) return;
  const children = new Map<string, string[]>();
  for (const page of Object.values(pageLocations(items.folders, items.notes))) {
    if (page.parentId === null) continue;
    const siblings = children.get(page.parentId) ?? [];
    siblings.push(page.id);
    children.set(page.parentId, siblings);
  }
  const ids = new Set<string>();
  const pending = [id];
  while (pending.length) {
    const current = pending.pop()!;
    if (ids.has(current)) continue;
    ids.add(current);
    for (const child of children.get(current) ?? []) pending.push(child);
  }
  return {
    target,
    deletedAt: Date.now(),
    notes: Object.fromEntries(
      Object.entries(items.notes).filter(
        ([id]) => ids.has(id) && (id !== target.id || kind === 'note'),
      ),
    ),
    folders: Object.fromEntries(
      Object.entries(items.folders).filter(
        ([id]) => ids.has(id) && (id !== target.id || kind === 'folder'),
      ),
    ),
  };
}

export interface ItemDrop {
  parentId: string | null;
  anchorId?: string;
  after?: boolean;
}

export function dropItems(
  items: Items,
  source: WorkspaceTarget,
  drop: ItemDrop,
): Partial<Items> | undefined {
  if (
    source.id === drop.anchorId ||
    !canMoveFolder(pageLocations(items.folders, items.notes), source.id, drop.parentId)
  )
    return;
  if (source.kind === 'folder') {
    const folder = items.folders[source.id];
    const siblings = orderedItems(
      Object.values(items.folders).filter(
        (item) => item.parentId === drop.parentId && item.id !== source.id,
      ),
    );
    const updated = insertSibling(
      siblings,
      { ...folder, parentId: drop.parentId, updatedAt: Date.now() },
      drop,
    );
    return updated && { folders: { ...items.folders, ...updated } };
  }
  if (!Object.hasOwn(items.notes, source.id)) return;
  const note = items.notes[source.id];
  const siblings = orderedItems(
    Object.values(items.notes).filter(
      (item) => item.folderId === drop.parentId && item.id !== source.id,
    ),
  );
  const updated = insertSibling(
    siblings,
    { ...note, folderId: drop.parentId, updatedAt: Date.now() },
    drop,
  );
  return updated && { notes: { ...items.notes, ...updated } };
}

function insertSibling<T extends { id: string; order?: number }>(
  siblings: T[],
  item: T,
  drop: ItemDrop,
) {
  const anchor =
    drop.anchorId === undefined
      ? siblings.length
      : siblings.findIndex(({ id }) => id === drop.anchorId);
  if (anchor < 0) return;
  siblings.splice(anchor + Number(Boolean(drop.after)), 0, item);
  return Object.fromEntries(
    siblings.map((sibling, index) => [
      sibling.id,
      sibling.order === index ? sibling : { ...sibling, order: index },
    ]),
  );
}
