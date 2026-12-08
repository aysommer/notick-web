import { isMenuShortcut } from '@/controls/context-menu';
import { t } from '@/i18n';
import { For, Show } from 'solid-js';
import { Link, useNavigate, useParams } from '@tanstack/solid-router';
import { Topbar } from '@/app';
import { Icon } from '@/controls/icon';
import { folderTrail, orderedItems, pageLocations } from '@/services';
import { useNotesStore } from '@/store';
import { NewNoteButton, PageTags, openWorkspaceContext, WorkspaceActions } from '@/workspace';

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
    orderedItems(
      Object.values(folders()).filter(
        ({ id, parentId }) => parentId === params().folderId && id !== parentId,
      ),
    );
  const folderNotes = () =>
    orderedItems(Object.values(notes()).filter(({ folderId }) => folderId === params().folderId));

  return (
    <div class="flex h-full min-w-0 flex-1 flex-col">
      <Topbar
        crumbs={[
          ...folderTrail(pageLocations(folders(), notes()), folder()?.parentId ?? null)
            .filter(({ id }) => id !== folder()?.id)
            .map(({ id, name, kind }) => ({
              label: name || t('Untitled'),
              onClick: () =>
                kind === 'note'
                  ? navigate({ to: '/note/$noteId', params: { noteId: id } })
                  : navigate({ to: '/folder/$folderId', params: { folderId: id } }),
            })),
          { label: folder()?.name ?? t('Page') },
        ]}
        actions={
          <Show when={folder()}>
            {(item) => (
              <>
                <NewNoteButton folderId={item().id} />
                <WorkspaceActions item={item()} onContextMenu={openWorkspaceContext} />
              </>
            )}
          </Show>
        }
      />
      <div class="flex-1 overflow-y-auto">
        <Show
          when={folder()}
          fallback={<p class="p-6 text-sm text-base-content/60">{t('Page not found.')}</p>}
        >
          <div class="mx-auto w-full max-w-3xl px-3 py-5 sm:px-6 sm:py-8">
            <PageTags target={{ kind: 'folder', id: params().folderId }} class="mb-5" />
            <Show
              when={subfolders().length + folderNotes().length}
              fallback={<p class="text-sm text-base-content/60">{t('No subpages yet.')}</p>}
            >
              <ul class="flex flex-col gap-1">
                <For each={subfolders()}>
                  {(item) => (
                    <li>
                      <Link
                        to="/folder/$folderId"
                        params={{ folderId: item.id }}
                        onContextMenu={(event) =>
                          openWorkspaceContext(event, { kind: 'folder', id: item.id })
                        }
                        onKeyDown={(event) => {
                          if (isMenuShortcut(event))
                            openWorkspaceContext(event, { kind: 'folder', id: item.id });
                        }}
                        class="flex min-h-11 items-center gap-2 rounded px-3 py-2 text-sm hover:bg-base-200 max-sm:text-base"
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
                        onContextMenu={(event) =>
                          openWorkspaceContext(event, { kind: 'note', id: note.id })
                        }
                        onKeyDown={(event) => {
                          if (isMenuShortcut(event))
                            openWorkspaceContext(event, { kind: 'note', id: note.id });
                        }}
                        class="flex min-h-11 items-center gap-2 rounded px-3 py-2 text-sm hover:bg-base-200 max-sm:text-base"
                      >
                        <span aria-hidden="true" class="shrink-0">
                          {note.icon ?? '📄'}
                        </span>
                        <span class="truncate">{note.title || t('Untitled')}</span>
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
