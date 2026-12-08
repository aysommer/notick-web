import { createMemo, createSignal, createUniqueId, For, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { collectTags, getWorkspacePage, tagKey } from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import type { WorkspaceTarget } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

export function useWorkspaceTags(enabled = () => true) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  return createMemo(
    () => (enabled() ? collectTags([...Object.values(notes()), ...Object.values(folders())]) : []),
    [],
    { equals: (a, b) => a.length === b.length && a.every((name, index) => name === b[index]) },
  );
}

export function PageTags(props: { target: WorkspaceTarget; class?: string }) {
  const [adding, setAdding] = createSignal(false);
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const openSearch = useUiStore((state) => state.openSearch);
  const names = useWorkspaceTags(adding);
  const suggestionsId = createUniqueId();
  const tags = () => getWorkspacePage(notes(), folders(), props.target)?.tags ?? [];
  const suggestions = () => {
    const current = new Set(tags().map(tagKey));
    return names().filter((name) => !current.has(tagKey(name)));
  };

  return (
    <div
      role="group"
      aria-label={t('Page tags')}
      class={`flex flex-wrap items-center gap-2 ${props.class ?? ''}`}
    >
      <For each={tags()}>
        {(tag) => (
          <span class="inline-flex max-w-full items-center rounded-full bg-(--notick-panel)">
            <button
              type="button"
              class="notick-tag min-w-0 truncate rounded-l-full px-3 text-xs hover:bg-(--notick-selection)"
              onClick={() => openSearch(tag)}
            >
              {tag}
            </button>
            <button
              type="button"
              class="notick-tag grid shrink-0 place-items-center rounded-r-full px-2 text-base-content/70 hover:bg-(--notick-selection)"
              aria-label={t('Remove tag {tag}', { tag })}
              onClick={() => useNotesStore.getState().removeTag(props.target, tag)}
            >
              <Icon name="close" size={12} />
            </button>
          </span>
        )}
      </For>
      <button
        type="button"
        class="btn btn-ghost btn-xs gap-1 rounded-full text-base-content/70"
        onClick={() => setAdding(true)}
      >
        <Icon name="tag" size={14} />
        {t('Add tag')}
      </button>
      <Show when={adding()}>
        <WorkspaceDialog
          title={t('Add tag')}
          submitLabel={t('Add')}
          onClose={() => setAdding(false)}
          onSubmit={(data) =>
            useNotesStore.getState().addTag(props.target, String(data.get('tag') ?? ''))
          }
        >
          <label class="flex flex-col gap-2 text-sm">
            {t('Tag name')}
            <input name="tag" class="input w-full" list={suggestionsId} required autofocus />
          </label>
          <datalist id={suggestionsId}>
            <For each={suggestions()}>{(tag) => <option value={tag} />}</For>
          </datalist>
        </WorkspaceDialog>
      </Show>
    </div>
  );
}

export function TagDirectory(props: { tags: string[] }) {
  const tags = () => props.tags;
  const openSearch = useUiStore((state) => state.openSearch);
  const [managing, setManaging] = createSignal(false);
  const [action, setAction] = createSignal<{ kind: 'rename' | 'delete'; tag: string }>();

  return (
    <>
      <Show when={tags().length}>
        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-xl font-semibold">{t('Tags')}</h2>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              aria-expanded={managing()}
              onClick={() => setManaging(!managing())}
            >
              {t(managing() ? 'Done' : 'Manage tags')}
            </button>
          </div>
          <ul class="flex flex-wrap gap-2">
            <For each={tags()}>
              {(tag) => (
                <li class="flex max-w-full items-center rounded-full bg-(--notick-panel)">
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm min-w-0 rounded-full"
                    onClick={() => openSearch(tag)}
                  >
                    <Icon name="tag" class="shrink-0" size={14} />
                    <span class="truncate">{tag}</span>
                  </button>
                  <Show when={managing()}>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm btn-square rounded-full"
                      aria-label={t('Rename tag {tag}', { tag })}
                      onClick={() => setAction({ kind: 'rename', tag })}
                    >
                      <Icon name="edit" size={14} />
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm btn-square rounded-full"
                      aria-label={t('Delete tag {tag}', { tag })}
                      onClick={() => setAction({ kind: 'delete', tag })}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>
      <Show when={action()} keyed>
        {({ kind, tag }) => (
          <WorkspaceDialog
            title={t(kind === 'rename' ? 'Rename tag {tag}' : 'Delete tag {tag}', { tag })}
            submitLabel={t(kind === 'rename' ? 'Rename' : 'Delete')}
            destructive={kind === 'delete'}
            onClose={() => setAction(undefined)}
            onSubmit={(data) =>
              useNotesStore
                .getState()
                .changeTag(tag, kind === 'rename' ? String(data.get('tag') ?? '') : undefined)
            }
          >
            <Show
              when={kind === 'rename'}
              fallback={<p>{t('The tag will be removed from all pages.')}</p>}
            >
              <label class="flex flex-col gap-2 text-sm">
                {t('Tag name')}
                <input name="tag" class="input w-full" value={tag} required autofocus />
              </label>
            </Show>
          </WorkspaceDialog>
        )}
      </Show>
    </>
  );
}
