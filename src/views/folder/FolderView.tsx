import { For, Show } from 'solid-js';
import { useParams, useNavigate } from '@tanstack/solid-router';
import { useNotesStore } from '@/store';
import { Topbar } from '@/app';

/** Folder route: lists the notes that belong to the folder from the URL. */
export function FolderView() {
  const params = useParams({ from: '/folder/$folderId' });
  const navigate = useNavigate();
  const notes = useNotesStore((s) => s.notes);
  const folders = useNotesStore((s) => s.folders);

  const folder = () => {
    const id = params().folderId;
    const records = folders();
    return Object.hasOwn(records, id) ? records[id] : undefined;
  };
  const folderNotes = () =>
    Object.values(notes()).filter((note) => note.folderId === params().folderId);

  return (
    <div class="flex h-full min-w-0 flex-1 flex-col">
      <Topbar
        crumbs={[
          { label: 'notick', onClick: () => navigate({ to: '/' }) },
          { label: folder()?.name ?? 'Folder' },
        ]}
      />
      <div class="flex-1 overflow-y-auto">
        <Show
          when={folder()}
          fallback={
            <div class="flex h-full items-center justify-center">
              <p class="text-sm text-base-content/50">Folder not found.</p>
            </div>
          }
        >
          <div class="mx-auto w-full max-w-3xl px-6 py-8">
            <Show
              when={folderNotes().length > 0}
              fallback={<p class="text-sm text-base-content/50">This folder is empty.</p>}
            >
              <ul class="flex flex-col gap-1">
                <For each={folderNotes()}>
                  {(note) => (
                    <li>
                      <button
                        type="button"
                        class="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-base-200/60"
                        onClick={() =>
                          navigate({ to: '/note/$noteId', params: { noteId: note.id } })
                        }
                      >
                        <span class="shrink-0">{note.icon ?? '📄'}</span>
                        <span class="truncate">{note.title || 'Untitled'}</span>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
}

export default FolderView;
