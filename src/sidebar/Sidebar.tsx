import { For, Show } from 'solid-js';
import { useNavigate } from '@tanstack/solid-router';
import { useNotesStore, useUiStore } from '@/store';
import { SearchInput } from '@/controls/search-input';
import { Icon } from '@/controls/icon';

/**
 * Left sidebar shell (F6): search, primary actions, folder tree,
 * note list, footer. Interactivity lands in Stage 4; this is the layout
 * skeleton that matches the screenshots.
 */
export function Sidebar() {
  const navigate = useNavigate();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);
  const notes = useNotesStore((s) => s.notes);
  const folders = useNotesStore((s) => s.folders);
  const createNote = useNotesStore((s) => s.createNote);

  const noteList = () => Object.values(notes());

  const openNote = (noteId: string) => navigate({ to: '/note/$noteId', params: { noteId } });

  const openFolder = (folderId: string) =>
    navigate({ to: '/folder/$folderId', params: { folderId } });

  const handleNewNote = () => {
    const note = createNote(null);
    openNote(note.id);
  };

  return (
    <Show when={sidebarOpen()} fallback={<CollapsedRail onExpand={() => toggleSidebar()} />}>
      <aside class="flex h-full w-60 shrink-0 flex-col border-r border-base-300/60 bg-base-200/50">
        {/* Top row: sidebar toggle + new note actions */}
        <div class="flex items-center justify-between px-3 pt-3">
          <button
            class="btn btn-ghost btn-xs btn-square"
            aria-label="Collapse sidebar"
            onClick={() => toggleSidebar()}
          >
            <Icon name="panel-left" size={14} />
          </button>
          <div class="flex items-center gap-1">
            <button
              class="btn btn-ghost btn-xs btn-square"
              aria-label="New note"
              onClick={handleNewNote}
            >
              <Icon name="file-text" size={14} />
            </button>
            <button class="btn btn-ghost btn-xs btn-square" aria-label="New page">
              <Icon name="plus" size={14} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div class="px-3 pt-3">
          <SearchInput hint="Ctrl+K" onInput={(e) => setSearchQuery(e.currentTarget.value)} />
        </div>

        {/* Note list (flat for now; folder grouping in Stage 4) */}
        <nav class="mt-4 flex-1 overflow-y-auto px-2">
          <Show
            when={noteList().length > 0}
            fallback={
              <p class="px-3 py-2 text-xs text-base-content/40">
                No notes yet — create one to get started.
              </p>
            }
          >
            <For each={noteList()}>
              {(note) => (
                <button
                  class="flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-sm hover:bg-base-300/50"
                  onClick={() => openNote(note.id)}
                >
                  <span class="shrink-0">{note.icon ?? '📄'}</span>
                  <span class="truncate">{note.title || 'Untitled'}</span>
                </button>
              )}
            </For>
          </Show>

          <Show when={Object.keys(folders()).length > 0}>
            <p class="px-3 pt-4 text-[11px] font-medium uppercase tracking-wide text-base-content/40">
              Private
            </p>
            <For each={Object.values(folders())}>
              {(folder) => (
                <button
                  class="flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-sm hover:bg-base-300/50"
                  onClick={() => openFolder(folder.id)}
                >
                  <Icon name="folder" size={14} />
                  <span class="truncate">{folder.name}</span>
                </button>
              )}
            </For>
          </Show>
        </nav>

        {/* Footer */}
        <div class="border-t border-base-300/60 px-3 py-2">
          <button class="btn btn-ghost btn-xs w-full justify-start gap-2 text-base-content/60">
            <Icon name="plus" size={14} />
            Add new
          </button>
        </div>
      </aside>
    </Show>
  );
}

/** Thin rail shown while the sidebar is collapsed; expands it on click. */
function CollapsedRail(props: { onExpand: () => void }) {
  return (
    <div class="flex h-full w-10 shrink-0 flex-col items-center border-r border-base-300/60 bg-base-200/50 pt-3">
      <button
        class="btn btn-ghost btn-xs btn-square"
        aria-label="Expand sidebar"
        onClick={props.onExpand}
      >
        <Icon name="panel-left" size={14} />
      </button>
    </div>
  );
}
