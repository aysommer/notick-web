import { orderedItems } from '@/services';
import type { Folder, Note } from '@/types';

export type SidebarNote = Pick<Note, 'id' | 'folderId' | 'title' | 'icon' | 'order'>;

type Page = { kind: 'folder'; item: Folder } | { kind: 'note'; item: SidebarNote };
export type SidebarRow = Page & { depth: number; hasChildren: boolean };

export function sidebarTree(
  folders: Record<string, Folder>,
  notes: SidebarNote[],
  expanded: ReadonlySet<string>,
): SidebarRow[] {
  const pages: Page[] = [
    ...orderedItems(Object.values(folders)).map((item) => ({ kind: 'folder' as const, item })),
    ...orderedItems(notes).map((item) => ({ kind: 'note' as const, item })),
  ];
  const ids = new Set(pages.map(({ item }) => item.id));
  const children = new Map<string | null, Page[]>();
  for (const page of pages) {
    const parentId = page.kind === 'folder' ? page.item.parentId : page.item.folderId;
    const parent = parentId !== null && ids.has(parentId) ? parentId : null;
    const siblings = children.get(parent) ?? [];
    siblings.push(page);
    children.set(parent, siblings);
  }

  const rows: SidebarRow[] = [];
  const visited = new Set<Page>();
  function visit(page: Page, depth: number, visible: boolean) {
    if (visited.has(page)) return;
    visited.add(page);
    const subpages = children.get(page.item.id) ?? [];
    if (visible) rows.push({ ...page, depth, hasChildren: subpages.length > 0 });
    for (const child of subpages) {
      visit(child, depth + 1, visible && expanded.has(page.item.id));
    }
  }

  for (const root of children.get(null) ?? []) visit(root, 0, true);
  // Keep old documents with cyclic references navigable.
  for (const page of pages) visit(page, 0, true);
  return rows;
}
