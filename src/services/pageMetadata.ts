import type { Folder, Note, WorkspaceTarget } from '@/types';

export type WorkspacePage = Note | Folder;

export function getWorkspacePage(
  notes: Record<string, Note>,
  folders: Record<string, Folder>,
  target: WorkspaceTarget,
) {
  const records = target.kind === 'note' ? notes : folders;
  return Object.hasOwn(records, target.id) ? records[target.id] : undefined;
}

export function tagKey(name: string) {
  return name.trim().normalize('NFC').toLowerCase();
}

export function collectTags(pages: Iterable<WorkspacePage>) {
  const names = new Map<string, string>();
  for (const { tags } of pages) {
    for (const tag of tags ?? []) {
      const key = tagKey(tag);
      if (key && !names.has(key)) names.set(key, tag.trim());
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
