import { createEffect, createMemo, createSignal, on, Show } from 'solid-js';
import { Link, useParams } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { folderTrail } from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import { NewFolderButton, NewNoteButton } from '@/workspace';
import { SidebarList } from './SidebarList';
import { sidebarTree, type SidebarNote } from './sidebarRows';

const rowClass =
  'flex h-full min-w-0 flex-1 items-center gap-2 rounded px-2 text-left text-sm hover:bg-base-300/50 aria-[current=page]:bg-base-300';

export function Sidebar() {
  const params = useParams({ strict: false });
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const [expanded, setExpanded] = createSignal(new Set<string>());
  const closeOnMobile = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setSidebarOpen(false);
  };

  const activeFolder = createMemo(() => {
    const { folderId, noteId } = params();
    if (folderId && Object.hasOwn(folders(), folderId)) return folderId;
    if (noteId && Object.hasOwn(notes(), noteId)) {
      const id = notes()[noteId].folderId;
      if (id !== null && Object.hasOwn(folders(), id)) return id;
    }
    return null;
  });

  createEffect(
    on(
      () => [params().noteId, activeFolder()] as const,
      ([, folder]) => {
        const trail = folderTrail(folders(), folder);
        if (trail.length)
          setExpanded((current) => new Set([...current, ...trail.map(({ id }) => id)]));
      },
    ),
  );

  const sidebarNotes = createMemo<SidebarNote[]>(
    () =>
      Object.values(notes()).map(({ id, folderId, title, icon }) => ({
        id,
        folderId,
        title,
        icon,
      })),
    [],
    {
      equals: (previous, next) =>
        previous.length === next.length &&
        previous.every((item, index) => {
          const current = next[index];
          return (
            item.id === current.id &&
            item.folderId === current.folderId &&
            item.title === current.title &&
            item.icon === current.icon
          );
        }),
    },
  );
  const rows = createMemo(() => sidebarTree(folders(), sidebarNotes(), expanded()));

  function toggleFolder(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <Show when={sidebarOpen()}>
      <button
        type="button"
        class="absolute inset-0 z-10 bg-black/45 sm:hidden"
        aria-label={t('Close notes list')}
        tabIndex={-1}
        onClick={() => {
          setSidebarOpen(false);
          document.querySelector<HTMLElement>('[data-sidebar-toggle]')?.focus();
        }}
      />
      <aside
        id="workspace-sidebar"
        class="absolute inset-y-0 left-0 z-20 flex h-full w-72 max-w-[85vw] shrink-0 flex-col border-r border-base-300/60 bg-base-200 shadow-lg sm:static sm:w-60 sm:bg-base-200/50 sm:shadow-none"
      >
        <div class="flex items-center justify-between px-3 pt-2">
          <span class="text-sm font-medium">{t('Workspace')}</span>
          <NewNoteButton folderId={activeFolder()} iconOnly onCreated={closeOnMobile} />
        </div>
        <SidebarList rows={rows()} emptyMessage={t('No notes or folders yet.')}>
          {(row) =>
            row.kind === 'folder' ? (
              <>
                <Show when={row.hasChildren}>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-square notick-touch-square"
                    aria-label={t('Toggle {name}', { name: row.item.name })}
                    aria-expanded={expanded().has(row.item.id)}
                    onClick={() => toggleFolder(row.item.id)}
                  >
                    <span aria-hidden="true">{expanded().has(row.item.id) ? '▾' : '▸'}</span>
                  </button>
                </Show>
                <Link
                  to="/folder/$folderId"
                  params={{ folderId: row.item.id }}
                  class={rowClass}
                  onClick={closeOnMobile}
                  data-row-link
                >
                  <Icon name="folder" class="shrink-0" size={14} />
                  <span class="truncate">{row.item.name}</span>
                </Link>
              </>
            ) : (
              <Link
                to="/note/$noteId"
                params={{ noteId: row.item.id }}
                class={rowClass}
                data-row-link
              >
                <span class="shrink-0" aria-hidden="true">
                  {row.item.icon ?? '📄'}
                </span>
                <span class="truncate">{row.item.title || t('Untitled')}</span>
              </Link>
            )
          }
        </SidebarList>
        <div class="flex items-center justify-between gap-1 border-t border-base-300/60 px-3 py-2">
          <NewFolderButton parentId={null} onCreated={closeOnMobile} />
        </div>
      </aside>
    </Show>
  );
}
