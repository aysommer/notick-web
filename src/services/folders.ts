import type { Folder } from '@/types';

export const MAX_FOLDER_LEVELS = 10;

export function folderTrail(folders: Record<string, Folder>, id: string | null): Folder[] {
  const trail: Folder[] = [];
  const seen = new Set<string>();
  while (id !== null && Object.hasOwn(folders, id) && !seen.has(id)) {
    seen.add(id);
    const folder: Folder = folders[id];
    trail.push(folder);
    id = folder.parentId;
  }
  return trail.reverse();
}

export function canCreateFolder(folders: Record<string, Folder>, parentId: string | null): boolean {
  if (parentId === null) return true;
  const trail = folderTrail(folders, parentId);
  return trail[0]?.parentId === null && trail.length < MAX_FOLDER_LEVELS;
}

export function folderHeight(folders: Record<string, Folder>, id: string): number {
  const children = new Map<string, string[]>();
  for (const folder of Object.values(folders)) {
    if (folder.parentId === null) continue;
    const siblings = children.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else children.set(folder.parentId, [folder.id]);
  }
  const seen = new Set<string>();
  const pending = [{ id, level: 1 }];
  let height = 0;
  while (pending.length) {
    const next = pending.pop()!;
    if (seen.has(next.id)) return Infinity;
    seen.add(next.id);
    height = Math.max(height, next.level);
    for (const child of children.get(next.id) ?? []) {
      pending.push({ id: child, level: next.level + 1 });
    }
  }
  return height;
}

export function canMoveFolder(
  folders: Record<string, Folder>,
  id: string,
  parentId: string | null,
  height = folderHeight(folders, id),
): boolean {
  if (!Object.hasOwn(folders, id)) return false;
  if (parentId === null) return height <= MAX_FOLDER_LEVELS;
  const trail = folderTrail(folders, parentId);
  return (
    trail[0]?.parentId === null &&
    !trail.some((folder) => folder.id === id) &&
    trail.length + height <= MAX_FOLDER_LEVELS
  );
}
