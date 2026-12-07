import { orderedItems } from '@/services';
import type { Folder, Note } from '@/types';

export type SidebarNote = Pick<Note, 'id' | 'folderId' | 'title' | 'icon' | 'order'>;

export type SidebarRow =
  | { kind: 'folder'; item: Folder; depth: number; hasChildren: boolean }
  | { kind: 'note'; item: SidebarNote; depth: number };

export function sidebarTree(
  folders: Record<string, Folder>,
  notes: SidebarNote[],
  expanded: ReadonlySet<string>,
): SidebarRow[] {
  const subfolders = new Map<string | null, Folder[]>();
  const folderNotes = new Map<string | null, SidebarNote[]>();
  const parentOf = (id: string | null) => (id !== null && Object.hasOwn(folders, id) ? id : null);

  for (const folder of orderedItems(Object.values(folders))) {
    const parent = parentOf(folder.parentId);
    if (!subfolders.has(parent)) subfolders.set(parent, []);
    subfolders.get(parent)?.push(folder);
  }
  for (const note of orderedItems(notes)) {
    const parent = parentOf(note.folderId);
    if (!folderNotes.has(parent)) folderNotes.set(parent, []);
    folderNotes.get(parent)?.push(note);
  }

  const rows: SidebarRow[] = [];
  const visited = new Set<string>();

  function visit(folder: Folder, depth: number, visible: boolean) {
    if (visited.has(folder.id)) return;
    visited.add(folder.id);
    const children = subfolders.get(folder.id) ?? [];
    const notes = folderNotes.get(folder.id) ?? [];
    if (visible)
      rows.push({
        kind: 'folder',
        item: folder,
        depth,
        hasChildren: children.length + notes.length > 0,
      });
    const showChildren = visible && expanded.has(folder.id);
    for (const child of children) visit(child, depth + 1, showChildren);
    if (showChildren) {
      for (const note of orderedItems(notes))
        rows.push({ kind: 'note', item: note, depth: depth + 1 });
    }
  }

  for (const folder of subfolders.get(null) ?? []) visit(folder, 0, true);
  // Keep old documents with cyclic folder references navigable.
  for (const folder of orderedItems(Object.values(folders))) visit(folder, 0, true);
  for (const note of folderNotes.get(null) ?? []) rows.push({ kind: 'note', item: note, depth: 0 });
  return rows;
}
