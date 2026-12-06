import { For, Show } from 'solid-js';
import { Link, useNavigate, useParams } from '@tanstack/solid-router';
import { Topbar } from '@/app';
import { Icon } from '@/controls/icon';
import { folderTrail } from '@/services';
import { useNotesStore } from '@/store';
import { NewFolderButton, NewNoteButton, WorkspaceActions } from '@/workspace';

export function FolderView() {
  const params = useParams({ from: '/folder/$folderId' });
  const navigate = useNavigate();
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);

  const folder = () => {
    const id = params().folderId;
    return Object.hasOwn(folders(), id) ? folders()[id] : undefined;
  };
  const subfolders = () =>
    Object.values(folders()).filter(
      ({ id, parentId }) => parentId === params().folderId && id !== parentId,
    );
  const folderNotes = () =>
    Object.values(notes()).filter(({ folderId }) => folderId === params().folderId);

  return (
    <div class="flex h-full min-w-0 flex-1 flex-col">
      <Topbar
        crumbs={[
          { label: 'notick', onClick: () => navigate({ to: '/' }) },
          ...folderTrail(folders(), folder()?.parentId ?? null)
            .filter(({ id }) => id !== folder()?.id)
            .map(({ id, name }) => ({
              label: name,
              onClick: () => navigate({ to: '/folder/$folderId', params: { folderId: id } }),
            })),
          { label: folder()?.name ?? 'Folder' },
        ]}
        actions={
          <Show when={folder()}>
            {(item) => (
              <>
                <NewNoteButton folderId={item().id} />
                <NewFolderButton parentId={item().id} />
                <WorkspaceActions item={item()} />
              </>
            )}
          </Show>
        }
      />
      <div class="flex-1 overflow-y-auto">
        <Show
          when={folder()}
          fallback={<p class="p-6 text-sm text-base-content/60">Folder not found.</p>}
        >
          <div class="mx-auto w-full max-w-3xl px-6 py-8">
            <Show
              when={subfolders().length + folderNotes().length}
              fallback={<p class="text-sm text-base-content/60">This folder is empty.</p>}
            >
              <ul class="flex flex-col gap-1">
                <For each={subfolders()}>
                  {(item) => (
                    <li>
                      <Link
                        to="/folder/$folderId"
                        params={{ folderId: item.id }}
                        class="flex items-center gap-2 rounded px-3 py-2 text-sm hover:bg-base-200"
                      >
                        <Icon name="folder" class="shrink-0" size={16} />
                        <span class="truncate">{item.name}</span>
                      </Link>
                    </li>
                  )}
                </For>
                <For each={folderNotes()}>
                  {(note) => (
                    <li>
                      <Link
                        to="/note/$noteId"
                        params={{ noteId: note.id }}
                        class="flex items-center gap-2 rounded px-3 py-2 text-sm hover:bg-base-200"
                      >
                        <span aria-hidden="true" class="shrink-0">
                          {note.icon ?? '📄'}
                        </span>
                        <span class="truncate">{note.title || 'Untitled'}</span>
                      </Link>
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
