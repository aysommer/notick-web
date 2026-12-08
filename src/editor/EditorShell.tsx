import { t } from '@/i18n';
import { createMemo, createResource, Show, Suspense } from 'solid-js';
import { useParams, useNavigate } from '@tanstack/solid-router';
import { useNotesStore } from '@/store';
import { Topbar } from '@/app';
import { folderTrail, isDeferredBody, loadPageBlocks, pageLocations } from '@/services';
import { openWorkspaceContext, WorkspaceActions } from '@/workspace';
import { BlockEditor } from './BlockEditor';

export function EditorShell() {
  const params = useParams({ from: '/note/$noteId' });
  const navigate = useNavigate();
  const notes = useNotesStore((s) => s.notes);
  const folders = useNotesStore((s) => s.folders);

  const note = () => {
    const id = params().noteId;
    const records = notes();
    return Object.hasOwn(records, id) ? records[id] : undefined;
  };

  const deferred = createMemo(() => {
    const blocks = note()?.blocks;
    return blocks && isDeferredBody(blocks) ? blocks : false;
  });
  const [content, { refetch }] = createResource(deferred, async (blocks) => {
    try {
      return { blocks, resolved: await loadPageBlocks(blocks) };
    } catch {
      return { blocks, resolved: null };
    }
  });
  const loaded = () => {
    const blocks = deferred();
    return blocks && content()?.blocks === blocks ? content()?.resolved : undefined;
  };

  return (
    <div class="flex h-full min-w-0 flex-1 flex-col">
      <Topbar
        crumbs={[
          ...folderTrail(pageLocations(folders(), notes()), note()?.folderId ?? null).map(
            ({ id, name, kind }) => ({
              label: name || t('Untitled'),
              onClick: () =>
                kind === 'note'
                  ? navigate({ to: '/note/$noteId', params: { noteId: id } })
                  : navigate({ to: '/folder/$folderId', params: { folderId: id } }),
            }),
          ),
          { label: note()?.title || t('Untitled') },
        ]}
        actions={
          <Show when={note()}>
            {(item) => <WorkspaceActions item={item()} onContextMenu={openWorkspaceContext} />}
          </Show>
        }
      />

      {/* Content */}
      <div class="flex-1 overflow-y-auto">
        <Show
          keyed
          when={note()?.id}
          fallback={
            <div class="flex h-full flex-col items-center justify-center text-center">
              <p class="text-sm text-base-content/50">{t('Page not found.')}</p>
            </div>
          }
        >
          {(noteId) => (
            <div
              class="notick-editor mx-auto w-full max-w-3xl py-5 pe-3 sm:py-10 sm:pe-6"
              data-editor-root
            >
              <Suspense>
                <Show
                  when={!deferred() || loaded()}
                  fallback={
                    <Show when={loaded() === null}>
                      <p role="alert" class="mb-3 text-sm">
                        {t('Could not load this page’s blocks.')}
                      </p>
                      <button type="button" class="btn btn-sm" onClick={() => void refetch()}>
                        {t('Try again')}
                      </button>
                    </Show>
                  }
                >
                  <BlockEditor noteId={noteId} initialBlocks={loaded() || undefined} />
                </Show>
              </Suspense>
            </div>
          )}
        </Show>
      </div>
    </div>
  );
}

export default EditorShell;
