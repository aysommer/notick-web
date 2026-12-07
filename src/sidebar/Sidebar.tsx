import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js';
import { Link, useParams } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { SearchInput } from '@/controls/search-input';
import { createNoteSearch, folderTrail } from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import { NewFolderButton, NewNoteButton, WorkspaceBackup } from '@/workspace';
import { SidebarList } from './SidebarList';
import { sidebarTree, type SidebarNote, type SidebarRow } from './sidebarRows';

const rowClass =
  'flex h-8 min-w-0 flex-1 items-center gap-2 rounded px-2 text-left text-sm hover:bg-base-300/50 aria-[current=page]:bg-base-300';

export function Sidebar() {
  const params = useParams({ strict: false });
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const searchQuery = useUiStore((state) => state.searchQuery);
  const setSearchQuery = useUiStore((state) => state.setSearchQuery);
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const [expanded, setExpanded] = createSignal(new Set<string>());
  const [indexRevision, setIndexRevision] = createSignal(0);
  const search = createNoteSearch(useNotesStore.getState().notes);
  let searchContainer: HTMLDivElement | undefined;

  const unsubscribe = useNotesStore.subscribe((next, previous) => {
    if (next.notes !== previous.notes && search.update(previous.notes, next.notes)) {
      setIndexRevision((revision) => revision + 1);
    }
  });
  onCleanup(unsubscribe);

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
  const sidebarNoteById = createMemo(() => new Map(sidebarNotes().map((note) => [note.id, note])));
  const query = () => searchQuery().trim();
  const searchIds = createMemo(
    () => {
      indexRevision();
      return query() ? search.search(query()) : [];
    },
    [],
    {
      equals: (previous, next) =>
        previous.length === next.length && previous.every((id, index) => id === next[index]),
    },
  );
  const rows = createMemo<SidebarRow[]>(() => {
    if (!query()) return sidebarTree(folders(), sidebarNotes(), expanded());
    const prefix = query().toLocaleLowerCase();
    const records = sidebarNoteById();
    return [
      ...Object.values(folders())
        .filter(({ name }) => name.toLocaleLowerCase().startsWith(prefix))
        .map((item) => ({ kind: 'folder' as const, item, depth: 0, hasChildren: false })),
      ...searchIds().flatMap((id) => {
        const item = records.get(id);
        return item ? [{ kind: 'note' as const, item, depth: 0 }] : [];
      }),
    ];
  });

  function toggleFolder(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function shortcut(event: KeyboardEvent) {
    if (
      event.isComposing ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.key.toLowerCase() !== 'k'
    )
      return;
    event.preventDefault();
    if (!sidebarOpen()) toggleSidebar();
    queueMicrotask(() => searchContainer?.querySelector('input')?.focus());
  }

  onMount(() => window.addEventListener('keydown', shortcut));
  onCleanup(() => window.removeEventListener('keydown', shortcut));

  return (
    <Show
      when={sidebarOpen()}
      fallback={
        <div class="flex h-full w-10 shrink-0 flex-col items-center border-r border-base-300/60 bg-base-200/50 pt-3">
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square"
            aria-label="Expand sidebar"
            onClick={toggleSidebar}
          >
            <Icon name="panel-left" size={14} />
          </button>
        </div>
      }
    >
      <div aria-hidden="true" class="w-10 shrink-0 sm:hidden" />
      <aside class="absolute inset-y-0 left-0 z-20 flex h-full w-60 max-w-[75vw] shrink-0 flex-col border-r border-base-300/60 bg-base-200 shadow-lg sm:static sm:bg-base-200/50 sm:shadow-none">
        <div class="flex items-center justify-between px-3 pt-3">
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square"
            aria-label="Collapse sidebar"
            onClick={toggleSidebar}
          >
            <Icon name="panel-left" size={14} />
          </button>
          <NewNoteButton folderId={activeFolder()} iconOnly />
        </div>
        <div
          class="px-3 pt-3"
          ref={(element) => {
            searchContainer = element;
          }}
        >
          <SearchInput
            aria-label="Search notes and folders"
            placeholder="Search"
            hint="Ctrl+K"
            value={searchQuery()}
            onInput={(event) => setSearchQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && searchQuery()) setSearchQuery('');
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                searchContainer?.parentElement
                  ?.querySelector<HTMLElement>('[data-row-link]')
                  ?.focus();
              }
            }}
          />
        </div>
        <SidebarList
          rows={rows()}
          filter={query()}
          emptyMessage={query() ? 'No matching notes or folders.' : 'No notes or folders yet.'}
        >
          {(row) =>
            row.kind === 'folder' ? (
              <>
                <Show when={row.hasChildren}>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-square"
                    aria-label={`Toggle ${row.item.name}`}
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
                <span class="truncate">{row.item.title || 'Untitled'}</span>
              </Link>
            )
          }
        </SidebarList>
        <div class="flex items-center justify-between gap-1 border-t border-base-300/60 px-3 py-2">
          <NewFolderButton parentId={null} />
          <WorkspaceBackup />
        </div>
      </aside>
    </Show>
  );
}
