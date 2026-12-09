import { Dropdown } from '@/controls/select';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { collectTags, getWorkspacePage, tagKey } from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import type { TagColor, WorkspaceTarget } from '@/types';
import { TagColorField, useTagColor } from './TagColorField';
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

function EditTagDialog(props: { tag: string; onClose: () => void }) {
  const tagColor = useTagColor();
  const [color, setColor] = createSignal<TagColor | ''>();
  return (
    <WorkspaceDialog
      title={t('Edit tag {tag}', { tag: props.tag })}
      submitLabel={t('Save')}
      onClose={props.onClose}
      onSubmit={(data) =>
        useNotesStore.getState().changeTag(props.tag, String(data.get('tag') ?? ''), color())
      }
    >
      <input
        name="tag"
        class="input w-full"
        aria-label={t('Tag name')}
        placeholder={t('Name')}
        value={props.tag}
        required
        autofocus
      />
      <TagColorField value={color() ?? tagColor(props.tag) ?? ''} onSelect={setColor} />
    </WorkspaceDialog>
  );
}

export function PageTags(props: { target: WorkspaceTarget; class?: string }) {
  const [adding, setAdding] = createSignal(false);
  const [editing, setEditing] = createSignal<string>();
  const [name, setName] = createSignal('');
  const [color, setColor] = createSignal<TagColor | ''>();
  const tagColor = useTagColor();
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const openSearch = useUiStore((state) => state.openSearch);
  const names = useWorkspaceTags(adding);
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
          <span
            class="notick-tag-chip inline-flex max-w-full items-center rounded-full"
            data-tag-color={tagColor(tag)}
          >
            <button
              type="button"
              class="notick-tag min-w-0 truncate rounded-l-full px-3 text-xs hover:bg-(--notick-selection)"
              onClick={() => openSearch(tag)}
            >
              {tag}
            </button>
            <button
              type="button"
              class="notick-tag grid shrink-0 place-items-center px-2 text-base-content/70 hover:bg-(--notick-selection)"
              aria-label={t('Edit tag {tag}', { tag })}
              title={t('Edit tag {tag}', { tag })}
              onClick={() => setEditing(tag)}
            >
              <Icon name="edit" size={13} />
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
        class="btn btn-ghost notick-tag gap-1 rounded-full px-3 text-xs text-base-content/70"
        onClick={() => {
          setName('');
          setColor(undefined);
          setAdding(true);
        }}
      >
        <Icon name="tag" size={14} />
        {t('Add tag')}
      </button>
      <Show when={editing()} keyed>
        {(tag) => <EditTagDialog tag={tag} onClose={() => setEditing(undefined)} />}
      </Show>
      <Show when={adding()}>
        <WorkspaceDialog
          title={t('Add tag')}
          submitLabel={t('Add')}
          onClose={() => setAdding(false)}
          onSubmit={(data) =>
            useNotesStore.getState().addTag(props.target, String(data.get('tag') ?? ''), color())
          }
        >
          <input
            name="tag"
            class="input w-full"
            aria-label={t('Tag name')}
            placeholder={t('Name')}
            value={name()}
            onInput={(event) => setName(event.currentTarget.value)}
            required
            autofocus
          />
          <Show when={suggestions().length}>
            <Dropdown
              label={t('Existing tags')}
              options={suggestions().map((tag) => ({ value: tag, label: tag }))}
              onSelect={(tag) => setName(tag)}
            />
          </Show>
          <TagColorField value={color() ?? tagColor(name()) ?? ''} onSelect={setColor} />
        </WorkspaceDialog>
      </Show>
    </div>
  );
}

export function TagDirectory(props: { tags: string[] }) {
  const tags = () => props.tags;
  const openSearch = useUiStore((state) => state.openSearch);
  const [managing, setManaging] = createSignal(false);
  const tagColor = useTagColor();
  const [editing, setEditing] = createSignal<string>();
  const [deleting, setDeleting] = createSignal<string>();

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
                <li
                  class="notick-tag-chip flex max-w-full items-center rounded-full"
                  data-tag-color={tagColor(tag)}
                >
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
                      aria-label={t('Edit tag {tag}', { tag })}
                      onClick={() => setEditing(tag)}
                    >
                      <Icon name="edit" size={14} />
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm btn-square rounded-full"
                      aria-label={t('Delete tag {tag}', { tag })}
                      onClick={() => setDeleting(tag)}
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
      <Show when={editing()} keyed>
        {(tag) => <EditTagDialog tag={tag} onClose={() => setEditing(undefined)} />}
      </Show>
      <Show when={deleting()} keyed>
        {(tag) => (
          <WorkspaceDialog
            title={t('Delete tag {tag}', { tag })}
            submitLabel={t('Delete')}
            destructive
            onClose={() => setDeleting(undefined)}
            onSubmit={() => useNotesStore.getState().changeTag(tag)}
          >
            <p>{t('The tag will be removed from all pages.')}</p>
          </WorkspaceDialog>
        )}
      </Show>
    </>
  );
}
