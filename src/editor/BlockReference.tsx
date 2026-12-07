import { Show, type JSX } from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { useNotesStore } from '@/store';
import type { Block } from '@/types';

export function BlockReference(props: {
  block: Block;
  events: {
    onFocus: () => void;
    onBlur: () => void;
    onKeyDown: JSX.EventHandler<HTMLElement, KeyboardEvent>;
  };
}) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const target = () => props.block.target!;
  const itemName = () => {
    const { kind, id } = target();
    if (kind === 'note' && Object.hasOwn(notes(), id)) return notes()[id].title || t('Untitled');
    if (kind === 'folder' && Object.hasOwn(folders(), id)) return folders()[id].name;
  };
  const classes =
    'inline-flex min-w-0 items-center gap-2 rounded px-2 py-1 text-primary underline-offset-2 hover:underline max-sm:min-h-11';

  return (
    <Show
      when={itemName()}
      fallback={
        <button type="button" class={classes} data-block-input {...props.events}>
          <Icon name="link" size={16} class="shrink-0" />
          <span class="min-w-0 break-words text-base-content/75">
            {t('Linked item not found')}
            {props.block.text ? ' · ' + props.block.text : ''}
          </span>
        </button>
      }
    >
      {(name) => (
        <Show
          when={target().kind === 'note'}
          fallback={
            <Link
              to="/folder/$folderId"
              params={{ folderId: target().id }}
              class={classes}
              data-block-input
              {...props.events}
            >
              <Icon name="folder" size={16} class="shrink-0" />
              <span class="min-w-0 break-words">{name()}</span>
            </Link>
          }
        >
          <Link
            to="/note/$noteId"
            params={{ noteId: target().id }}
            class={classes}
            data-block-input
            {...props.events}
          >
            <Icon name="file-text" size={16} class="shrink-0" />
            <span class="min-w-0 break-words">{name()}</span>
          </Link>
        </Show>
      )}
    </Show>
  );
}
