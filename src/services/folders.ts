import type { Folder } from '@/types';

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

export function canMoveFolder(
  folders: Record<string, Folder>,
  id: string,
  parentId: string | null,
): boolean {
  if (parentId === null) return true;
  if (!Object.hasOwn(folders, parentId)) return false;
  const trail = folderTrail(folders, parentId);
  return trail[0]?.parentId === null && !trail.some((folder) => folder.id === id);
}
