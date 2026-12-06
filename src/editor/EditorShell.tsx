import { Show } from 'solid-js';
import { useParams, useNavigate } from '@tanstack/solid-router';
import { useNotesStore } from '@/store';
import { Topbar } from '@/app';
import { Icon } from '@/controls/icon';

/**
 * Note route view: breadcrumb + title header, empty state,
 * and the block list region where the real editor lands in Stage 3.
 */
export function EditorShell() {
  const params = useParams({ from: '/note/$noteId' });
  const navigate = useNavigate();
  const notes = useNotesStore((s) => s.notes);

  const note = () => {
    const id = params().noteId;
    const records = notes();
    return Object.hasOwn(records, id) ? records[id] : undefined;
  };

  return (
    <div class="flex h-full min-w-0 flex-1 flex-col">
      <Topbar
        crumbs={[
          { label: 'notick', onClick: () => navigate({ to: '/' }) },
          { label: note()?.title || 'Untitled' },
        ]}
        actions={
          <>
            <span class="badge badge-ghost badge-sm ml-1 gap-1 text-xs">
              <Icon name="file-text" size={10} />
              Private
            </span>
            <button class="btn btn-ghost btn-xs btn-square" aria-label="More actions" disabled>
              <Icon name="more-horizontal" size={14} />
            </button>
          </>
        }
      />

      {/* Content */}
      <div class="flex-1 overflow-y-auto">
        <Show
          when={note()}
          fallback={
            <div class="flex h-full flex-col items-center justify-center text-center">
              <p class="text-sm text-base-content/50">Note not found.</p>
            </div>
          }
        >
          {/* Block editor region — Stage 3 */}
          <div class="mx-auto w-full max-w-3xl px-6 py-10" data-editor-root />
        </Show>
      </div>
    </div>
  );
}

export default EditorShell;
