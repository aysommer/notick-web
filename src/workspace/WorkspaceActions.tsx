import { Dropdown } from '@/controls/select';
import { createMemo, createSignal, For, onCleanup, onMount, Show, Suspense } from 'solid-js';
import { useNavigate, useParams } from '@tanstack/solid-router';
import { isMenuShortcut } from '@/controls/context-menu';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import {
  canCreateFolder,
  canMoveFolder,
  folderHeight,
  folderTrail,
  MAX_FOLDER_LEVELS,
  pageLocations,
} from '@/services';
import { useNotesStore } from '@/store';
import type { Folder, Note, WorkspaceTarget } from '@/types';
import { PageHistory } from './PageHistory';
import { WorkspaceDialog } from './WorkspaceDialog';

const noteIcons = ['📄', '📌', '📝', '📚', '💡', '✅', '📅', '🎯', '⭐', '💼', '🏠', '🌱'];
const actionLabels = {
  favorite: 'Add to favorites',
  rename: 'Rename',
  duplicate: 'Duplicate page',
  template: 'Save as template',
  history: 'Version history',
  move: 'Move',
  icon: 'Change icon',
  delete: 'Delete',
  link: 'Copy link',
};
const actionIcons = {
  favorite: 'star',
  rename: 'edit',
  duplicate: 'copy',
  template: 'template',
  history: 'restore',
  move: 'move',
  icon: 'smile',
  delete: 'trash',
  link: 'link',
};
export type Action = keyof typeof actionLabels;

export function operations(kind: WorkspaceTarget['kind']) {
  return kind === 'note'
    ? ([
        'favorite',
        'rename',
        'move',
        'icon',
        'link',
        'duplicate',
        'template',
        'history',
        'delete',
      ] as const)
    : (['favorite', 'rename', 'move', 'link', 'delete'] as const);
}

export function operationInfo(operation: Action, favorite = false) {
  return {
    label: t(
      operation === 'icon'
        ? 'Icon'
        : operation === 'favorite' && favorite
          ? 'Remove from favorites'
          : actionLabels[operation],
    ),
    icon: actionIcons[operation],
    destructive: operation === 'delete',
  };
}

function NameField(props: { value?: string; label: string }) {
  return (
    <label class="flex flex-col gap-2 text-sm">
      {props.label}
      <input
        name="name"
        class="input w-full"
        value={props.value ?? ''}
        required
        pattern=".*\S.*"
        autofocus
      />
    </label>
  );
}

export function NewNoteButton(props: {
  folderId: string | null;
  iconOnly?: boolean;
  class?: string;
  disabled?: boolean;
  onCreated?: () => void;
}) {
  const navigate = useNavigate();
  const createNote = useNotesStore((state) => state.createNote);
  const folders = useNotesStore((state) => state.folders);
  const notes = useNotesStore((state) => state.notes);
  const disabled = () =>
    props.disabled ?? !canCreateFolder(pageLocations(folders(), notes()), props.folderId);
  return (
    <button
      type="button"
      class={
        props.class ??
        (props.iconOnly
          ? 'btn btn-ghost btn-sm btn-square notick-touch-square'
          : 'btn btn-ghost btn-sm notick-touch-square')
      }
      aria-label={t(props.folderId === null ? 'New page' : 'New subpage')}
      title={t(props.folderId === null ? 'New page' : 'New subpage')}
      disabled={disabled()}
      onClick={() => {
        const note = createNote(props.folderId);
        if (!note) return;
        props.onCreated?.();
        void navigate({ to: '/note/$noteId', params: { noteId: note.id } });
      }}
    >
      <Icon name="plus" size={14} />
      <Show when={!props.iconOnly}>
        <span class="max-sm:sr-only">
          {t(props.folderId === null ? 'New page' : 'New subpage')}
        </span>
      </Show>
    </button>
  );
}

export function WorkspaceActions(props: {
  item: Note | Folder;
  initialAction?: Action;
  onDone?: () => void;
  onContextMenu?: (event: MouseEvent | KeyboardEvent, target: WorkspaceTarget) => void;
}) {
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const folders = useNotesStore((state) => state.folders);
  const notes = useNotesStore((state) => state.notes);
  const [action, setAction] = createSignal<Action>();
  const [operationError, setOperationError] = createSignal(false);
  const [moveError, setMoveError] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const kind = (): WorkspaceTarget['kind'] => ('blocks' in props.item ? 'note' : 'folder');
  const label = () => ('blocks' in props.item ? props.item.title : props.item.name);
  const parent = () => ('blocks' in props.item ? props.item.folderId : props.item.parentId);
  const link = () =>
    new URL('/' + kind() + '/' + encodeURIComponent(props.item.id), window.location.origin).href;
  let menu: HTMLDetailsElement | undefined;
  const [destination, setDestination] = createSignal('');
  const [icon, setIcon] = createSignal('');

  function dismiss(event: Event) {
    if (menu?.open && event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  }

  onMount(() => {
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
  });
  onCleanup(() => {
    document.removeEventListener('pointerdown', dismiss, true);
    document.removeEventListener('focusin', dismiss);
  });
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copyTimer));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        setCopied(false);
        props.onDone?.();
      }, 3500);
      return true;
    } catch {
      return false;
    }
  }

  const destinations = createMemo(() => {
    if (action() !== 'move') return [];
    const records = pageLocations(folders(), notes());
    const item = props.item;
    const height = folderHeight(records, item.id);
    return Object.values(records)
      .filter(({ id }) => canMoveFolder(records, item.id, id, height))
      .map(({ id }) => ({
        id,
        path: folderTrail(records, id)
          .map(({ name }) => name || t('Untitled'))
          .join(' / '),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  });

  function selectOperation(operation: Action) {
    if (menu) menu.open = false;
    setMoveError(false);
    setOperationError(false);
    setCopied(false);
    if (operation === 'move') setDestination(parent() ?? '');
    if (operation === 'icon' && 'blocks' in props.item) setIcon(props.item.icon ?? '');
    if (operation === 'favorite') {
      useNotesStore.getState().toggleFavorite({ kind: kind(), id: props.item.id });
      props.onDone?.();
    } else if (operation === 'duplicate') {
      void useNotesStore
        .getState()
        .duplicateNote(props.item.id, t('Copy of {title}', { title: label() || t('Untitled') }))
        .then((note) => {
          if (!note) throw new Error('Page changed while copying');
          props.onDone?.();
          void navigate({ to: '/note/$noteId', params: { noteId: note.id } });
        })
        .catch(() => {
          setOperationError(true);
          setAction('duplicate');
        });
    } else if (operation === 'link') {
      void copyLink().then((success) => {
        if (!success) setAction(operation);
      });
    } else {
      setAction(operation);
    }
  }

  onMount(() => {
    if (props.initialAction) selectOperation(props.initialAction);
  });

  async function submit(operation: Action, data: FormData) {
    setOperationError(false);
    if (operation === 'link') return copyLink();
    const item = props.item;
    const store = useNotesStore.getState();
    if (operation === 'template') {
      return store.saveTemplate(item.id, String(data.get('name') ?? ''));
    }
    if (operation === 'rename') {
      const name = String(data.get('name') ?? '').trim();
      if (!name) return false;
      if ('blocks' in item) store.renameNote(item.id, name);
      else store.renameFolder(item.id, name);
    } else if (operation === 'move') {
      const destination = String(data.get('folder') ?? '') || null;
      const moved =
        'blocks' in item
          ? store.moveNote(item.id, destination)
          : store.moveFolder(item.id, destination);
      if (!moved) {
        setMoveError(true);
        return false;
      }
    } else if (operation === 'icon' && 'blocks' in item) {
      store.setNoteIcon(item.id, String(data.get('icon') ?? '') || undefined);
    } else if (operation === 'delete') {
      const destination = parent();
      const { noteId, folderId } = params();
      const deleted = await ('blocks' in item
        ? store.deleteNote(item.id)
        : store.deleteFolder(item.id));
      if (!deleted) return false;
      const remaining = useNotesStore.getState();
      const currentRemoved =
        (noteId && Object.hasOwn(store.notes, noteId) && !Object.hasOwn(remaining.notes, noteId)) ||
        (folderId &&
          Object.hasOwn(store.folders, folderId) &&
          !Object.hasOwn(remaining.folders, folderId));
      if (!currentRemoved) return true;
      if (
        destination !== null &&
        Object.hasOwn(remaining.folders, destination) &&
        destination !== item.id
      ) {
        void navigate({ to: '/folder/$folderId', params: { folderId: destination } });
      } else if (destination !== null && Object.hasOwn(remaining.notes, destination)) {
        void navigate({ to: '/note/$noteId', params: { noteId: destination } });
      } else {
        void navigate({ to: '/' });
      }
    }
    return true;
  }

  return (
    <>
      <Show when={!props.initialAction}>
        <details
          class="dropdown dropdown-end"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.open) return;
            event.stopPropagation();
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }}
          ref={(element) => {
            menu = element;
          }}
        >
          <summary
            class="btn btn-ghost btn-sm btn-square notick-touch-square"
            aria-label={t('More page actions')}
            onContextMenu={(event) =>
              props.onContextMenu?.(event, { kind: kind(), id: props.item.id })
            }
            onKeyDown={(event) => {
              if (isMenuShortcut(event))
                props.onContextMenu?.(event, { kind: kind(), id: props.item.id });
            }}
          >
            <Icon name="more-horizontal" size={16} />
          </summary>
          <div class="dropdown-content menu z-30 w-max min-w-40 max-w-[calc(100vw-1rem)] rounded-box border border-base-300 bg-base-100 p-1 shadow">
            <For each={operations(kind())}>
              {(operation) => (
                <button
                  type="button"
                  class="btn btn-ghost btn-sm justify-start gap-2 text-left"
                  classList={{
                    'text-error': operationInfo(operation, props.item.favorite).destructive,
                  }}
                  onClick={() => selectOperation(operation)}
                >
                  <Icon
                    name={operationInfo(operation, props.item.favorite).icon}
                    size={16}
                    class="shrink-0"
                  />
                  <span>{operationInfo(operation, props.item.favorite).label}</span>
                </button>
              )}
            </For>
          </div>
        </details>
      </Show>
      <Show when={copied()}>
        <span role="status" class="toast toast-end z-40">
          <span class="alert alert-success">{t('Link copied.')}</span>
        </span>
      </Show>
      <Show when={action() === 'history'}>
        <Suspense>
          <PageHistory
            pageId={props.item.id}
            close={() => {
              setAction(undefined);
              props.onDone?.();
            }}
          />
        </Suspense>
      </Show>
      <Show when={action() && action() !== 'history' && action()} keyed>
        {(operation) => (
          <WorkspaceDialog
            title={
              operation === 'icon'
                ? t('Change page icon')
                : operation === 'link' || operation === 'template' || operation === 'duplicate'
                  ? t(actionLabels[operation])
                  : t(actionLabels[operation] + ' page')
            }
            submitLabel={t(
              operation === 'delete'
                ? 'Delete'
                : operation === 'move'
                  ? 'Move'
                  : operation === 'link'
                    ? 'Copy link'
                    : operation === 'duplicate'
                      ? 'Done'
                      : 'Save',
            )}
            destructive={operation === 'delete'}
            onClose={() => {
              setAction(undefined);
              props.onDone?.();
            }}
            onSubmit={async (data) => {
              if (operation === 'duplicate') return true;
              try {
                const result = await submit(operation, data);
                if (!result && (operation === 'template' || operation === 'delete'))
                  setOperationError(true);
                return result;
              } catch {
                setOperationError(true);
                return false;
              }
            }}
          >
            <Show when={operationError()}>
              <p role="alert" class="text-sm">
                {t('Could not complete the page action. Reload the page and try again.')}
              </p>
            </Show>
            <Show when={operation === 'template'}>
              <NameField label={t('Template name')} value={label() || t('Untitled')} />
            </Show>
            <Show when={operation === 'rename'}>
              <NameField label={t('Page title')} value={label()} />
            </Show>
            <Show when={operation === 'move'}>
              <div class="space-y-2 text-sm">
                <p>{t('Destination')}</p>
                <Dropdown
                  name="folder"
                  label={t('Destination')}
                  value={destination()}
                  options={[
                    { value: '', label: t('Workspace root') },
                    ...destinations().map(({ id, path }) => ({ value: id, label: path })),
                  ]}
                  autofocus
                  onSelect={setDestination}
                />
              </div>
              <Show when={moveError()}>
                <p role="alert">
                  {t(
                    'Choose a destination outside this page that keeps the tree within {count} levels.',
                    { count: MAX_FOLDER_LEVELS },
                  )}
                </p>
              </Show>
            </Show>
            <Show when={operation === 'icon' && 'blocks' in props.item && props.item}>
              {(note) => (
                <div class="space-y-2 text-sm">
                  <p>{t('Icon')}</p>
                  <Dropdown
                    name="icon"
                    label={t('Icon')}
                    value={icon()}
                    options={[
                      { value: '', label: t('Default') },
                      ...[...new Set([...(note().icon ? [note().icon!] : []), ...noteIcons])].map(
                        (value) => ({ value, label: value }),
                      ),
                    ]}
                    autofocus
                    onSelect={setIcon}
                  />
                </div>
              )}
            </Show>
            <Show when={operation === 'link'}>
              <label class="flex flex-col gap-2 text-sm">
                {t('Link address')}
                <input
                  class="input w-full"
                  value={link()}
                  readOnly
                  autofocus
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            </Show>
            <Show when={operation === 'delete'}>
              <p>{t('Move “{name}” to Trash?', { name: label() || t('Untitled') })}</p>
              <Show
                when={
                  Object.values(folders()).some(({ parentId }) => parentId === props.item.id) ||
                  Object.values(notes()).some(({ folderId }) => folderId === props.item.id)
                }
              >
                <p class="text-sm text-base-content/70">
                  {t('This page and its subpages will go to Trash.')}
                </p>
              </Show>
            </Show>
          </WorkspaceDialog>
        )}
      </Show>
    </>
  );
}
