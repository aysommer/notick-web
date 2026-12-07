import { isMenuShortcut, openContextMenu } from '@/controls/context-menu';
import { createSignal, For, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { useNotesStore } from '@/store';
import type { TrashEntry } from '@/types';
import { WorkspaceDialog } from '@/workspace';

function label(entry: TrashEntry) {
  const { kind, id } = entry.target;
  return kind === 'note' ? entry.notes[id].title || t('Untitled') : entry.folders[id].name;
}

export default function Trash() {
  const trash = useNotesStore((state) => state.trash);
  const restore = useNotesStore((state) => state.restoreItem);
  const purge = useNotesStore((state) => state.purgeTrash);
  const [confirmation, setConfirmation] = createSignal<TrashEntry | 'all'>();

  function itemMenu(event: MouseEvent | KeyboardEvent, entry: TrashEntry) {
    openContextMenu(event, label(entry), [
      { label: t('Restore'), icon: 'restore', run: () => restore(entry.target) },
      {
        label: t('Delete permanently'),
        icon: 'trash',
        destructive: true,
        run: () => setConfirmation(entry),
      },
    ]);
  }

  function trashMenu(event: MouseEvent | KeyboardEvent) {
    if (!trash().length) return;
    openContextMenu(event, t('Trash'), [
      {
        label: t('Empty Trash'),
        icon: 'trash',
        destructive: true,
        run: () => setConfirmation('all'),
      },
    ]);
  }

  return (
    <div class="min-h-0 flex-1 overflow-y-auto">
      <section
        class="mx-auto max-w-2xl space-y-4 px-5 py-6 sm:px-8 sm:py-10"
        onContextMenu={trashMenu}
      >
        <header class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-2xl font-semibold">{t('Trash')}</h1>
          <Show when={trash().length}>
            <button
              type="button"
              class="btn btn-ghost text-error"
              onClick={() => setConfirmation('all')}
              onKeyDown={(event) => {
                if (isMenuShortcut(event)) trashMenu(event);
              }}
            >
              <Icon name="trash" size={16} /> {t('Empty Trash')}
            </button>
          </Show>
        </header>
        <Show
          when={trash().length}
          fallback={<p class="text-base-content/75">{t('Trash is empty.')}</p>}
        >
          <ul class="divide-y divide-base-300 rounded-box border border-base-300">
            <For each={[...trash()].reverse()}>
              {(entry) => (
                <li
                  class="flex min-w-0 flex-wrap items-center justify-between gap-2 p-3"
                  onContextMenu={(event) => itemMenu(event, entry)}
                  onKeyDown={(event) => {
                    if (isMenuShortcut(event)) itemMenu(event, entry);
                  }}
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <Icon
                      name={entry.target.kind === 'folder' ? 'folder' : 'file-text'}
                      class="shrink-0"
                      size={16}
                    />
                    <span class="min-w-0 break-all">{label(entry)}</span>
                  </div>
                  <div class="flex gap-1">
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      onClick={() => restore(entry.target)}
                    >
                      <Icon name="restore" size={16} /> {t('Restore')}
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm btn-square notick-touch-square text-error"
                      aria-label={t('Delete permanently')}
                      title={t('Delete permanently')}
                      onClick={() => setConfirmation(entry)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>
      <Show when={confirmation()} keyed>
        {(entry) => (
          <WorkspaceDialog
            title={t(entry === 'all' ? 'Empty Trash' : 'Delete permanently')}
            submitLabel={t('Delete permanently')}
            destructive
            onClose={() => setConfirmation(undefined)}
            onSubmit={() => {
              purge(entry === 'all' ? undefined : entry.target);
              return true;
            }}
          >
            <p>
              {entry === 'all'
                ? t('Permanently delete all items in Trash?')
                : t('Permanently delete “{name}”?', { name: label(entry) })}
            </p>
          </WorkspaceDialog>
        )}
      </Show>
    </div>
  );
}
