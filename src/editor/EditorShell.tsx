import { Show } from 'solid-js';
import { useNotesStore } from '@/store';
import { Icon } from '@/controls/icon';

/**
 * Editor area shell (F6): breadcrumb + title header, empty state,
 * and the block list region where the real editor lands in Stage 3.
 */
export function EditorShell() {
  const notes = useNotesStore((s) => s.notes);
  const noteCount = () => Object.keys(notes()).length;

  return (
    <main class="relative flex h-full min-w-0 flex-1 flex-col bg-base-100">
      {/* Top bar */}
      <header class="flex h-11 items-center gap-2 border-b border-base-300/40 px-4">
        <span class="text-sm text-base-content/50">notick</span>
        <span class="text-base-content/30">/</span>
        <span class="text-sm font-medium">Untitled</span>
        <span class="badge badge-ghost badge-sm ml-1 gap-1 text-xs">
          <Icon name="file-text" size={10} />
          Private
        </span>
        <div class="ml-auto flex items-center gap-1">
          <button class="btn btn-ghost btn-xs btn-square" aria-label="More actions">
            <Icon name="more-horizontal" size={14} />
          </button>
        </div>
      </header>

      {/* Content */}
      <div class="flex-1 overflow-y-auto">
        <Show
          when={noteCount() > 0}
          fallback={
            <div class="flex h-full flex-col items-center justify-center text-center">
              <p class="text-sm text-base-content/50">
                Select a note in the sidebar or create a new one.
              </p>
            </div>
          }
        >
          {/* Block editor region — Stage 3 */}
          <div class="mx-auto w-full max-w-3xl px-6 py-10" data-editor-root />
        </Show>
      </div>
    </main>
  );
}
