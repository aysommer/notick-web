import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { useNavigate } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import {
  canCreateFolder,
  canMoveFolder,
  folderHeight,
  folderTrail,
  MAX_FOLDER_LEVELS,
} from '@/services';
import { useNotesStore } from '@/store';
import type { Folder, Note } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

const noteIcons = ['📄', '📌', '📝', '📚', '💡', '✅', '📅', '🎯', '⭐', '💼', '🏠', '🌱'];
const actionLabels = {
  rename: 'Rename',
  move: 'Move',
  icon: 'Change icon',
  delete: 'Delete',
  link: 'Copy link',
};
const actionIcons = { rename: 'edit', move: 'move', icon: 'smile', delete: 'trash', link: 'link' };
type Action = keyof typeof actionLabels;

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

export function NewFolderButton(props: {
  parentId: string | null;
  class?: string;
  onCreated?: () => void;
}) {
  const navigate = useNavigate();
  const createFolder = useNotesStore((state) => state.createFolder);
  const folders = useNotesStore((state) => state.folders);
  const canCreate = () => canCreateFolder(folders(), props.parentId);
  const [open, setOpen] = createSignal(false);
  const [error, setError] = createSignal(false);

  return (
    <>
      <button
        type="button"
        class={
          props.class ??
          (props.parentId === null
            ? 'btn btn-ghost btn-sm'
            : 'btn btn-ghost btn-sm notick-touch-square')
        }
        aria-label={t('New folder')}
        disabled={!canCreate()}
        title={
          canCreate()
            ? t('New folder')
            : t('Folders can be nested up to {count} levels.', { count: MAX_FOLDER_LEVELS })
        }
        onClick={() => {
          setError(false);
          setOpen(true);
        }}
      >
        <Icon name="plus" size={16} />
        <span class={props.parentId === null ? '' : 'max-sm:sr-only'}>{t('New folder')}</span>
      </button>
      <Show when={open()}>
        <WorkspaceDialog
          title={t('New folder')}
          submitLabel={t('Create')}
          onClose={() => setOpen(false)}
          onSubmit={(data) => {
            const name = String(data.get('name') ?? '').trim();
            if (!name) return false;
            const folder = createFolder(name, props.parentId);
            if (!folder) {
              setError(true);
              return false;
            }
            props.onCreated?.();
            void navigate({ to: '/folder/$folderId', params: { folderId: folder.id } });
            return true;
          }}
        >
          <NameField label={t('Folder name')} />
          <Show when={error()}>
            <p role="alert">
              {t('Folders can be nested up to {count} levels.', { count: MAX_FOLDER_LEVELS })}
            </p>
          </Show>
        </WorkspaceDialog>
      </Show>
    </>
  );
}

export function NewNoteButton(props: {
  folderId: string | null;
  iconOnly?: boolean;
  onCreated?: () => void;
}) {
  const navigate = useNavigate();
  const createNote = useNotesStore((state) => state.createNote);
  return (
    <button
      type="button"
      class={
        props.iconOnly
          ? 'btn btn-ghost btn-sm btn-square notick-touch-square'
          : 'btn btn-ghost btn-sm notick-touch-square'
      }
      aria-label={t('New note')}
      onClick={() => {
        const note = createNote(props.folderId);
        props.onCreated?.();
        void navigate({ to: '/note/$noteId', params: { noteId: note.id } });
      }}
    >
      <Icon name="file-text" size={14} />
      <Show when={!props.iconOnly}>
        <span class="max-sm:sr-only">{t('New note')}</span>
      </Show>
    </button>
  );
}

export function WorkspaceActions(props: { item: Note | Folder }) {
  const navigate = useNavigate();
  const folders = useNotesStore((state) => state.folders);
  const [action, setAction] = createSignal<Action>();
  const [moveError, setMoveError] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const kind = () => ('blocks' in props.item ? 'note' : 'folder');
  const label = () => ('blocks' in props.item ? props.item.title : props.item.name);
  const parent = () => ('blocks' in props.item ? props.item.folderId : props.item.parentId);
  const link = () =>
    new URL('/' + kind() + '/' + encodeURIComponent(props.item.id), window.location.origin).href;
  let menu!: HTMLDetailsElement;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copyTimer));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => setCopied(false), 3500);
      return true;
    } catch {
      return false;
    }
  }

  const destinations = createMemo(() => {
    const records = folders();
    const item = props.item;
    const height = 'blocks' in item ? 0 : folderHeight(records, item.id);
    return Object.values(records)
      .filter(({ id }) => 'blocks' in item || canMoveFolder(records, item.id, id, height))
      .map(({ id }) => ({
        id,
        path: folderTrail(records, id)
          .map(({ name }) => name)
          .join(' / '),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  });

  function submit(operation: Action, data: FormData) {
    if (operation === 'link') return copyLink();
    const item = props.item;
    const store = useNotesStore.getState();
    if (operation === 'rename') {
      const name = String(data.get('name') ?? '').trim();
      if (!name) return false;
      if ('blocks' in item) store.renameNote(item.id, name);
      else store.renameFolder(item.id, name);
    } else if (operation === 'move') {
      const destination = String(data.get('folder') ?? '') || null;
      if ('blocks' in item) store.moveNote(item.id, destination);
      else if (!store.moveFolder(item.id, destination)) {
        setMoveError(true);
        return false;
      }
    } else if (operation === 'icon' && 'blocks' in item) {
      store.setNoteIcon(item.id, String(data.get('icon') ?? '') || undefined);
    } else if (operation === 'delete') {
      const destination = parent();
      if ('blocks' in item) store.deleteNote(item.id);
      else store.deleteFolder(item.id);
      if (
        destination !== null &&
        Object.hasOwn(store.folders, destination) &&
        destination !== item.id
      ) {
        void navigate({ to: '/folder/$folderId', params: { folderId: destination } });
      } else {
        void navigate({ to: '/' });
      }
    }
    return true;
  }

  return (
    <>
      <details
        class="dropdown dropdown-end"
        ref={(element) => {
          menu = element;
        }}
      >
        <summary
          class="btn btn-ghost btn-sm btn-square notick-touch-square"
          aria-label={t(kind() === 'note' ? 'More note actions' : 'More folder actions')}
        >
          <Icon name="more-horizontal" size={16} />
        </summary>
        <div class="dropdown-content menu z-30 w-max min-w-40 max-w-[calc(100vw-1rem)] rounded-box border border-base-300 bg-base-100 p-1 shadow">
          <For
            each={
              kind() === 'note'
                ? (['rename', 'move', 'icon', 'link', 'delete'] as const)
                : (['rename', 'move', 'link', 'delete'] as const)
            }
          >
            {(operation) => (
              <button
                type="button"
                class="btn btn-ghost btn-sm justify-start gap-2 text-left"
                classList={{ 'text-error': operation === 'delete' }}
                onClick={() => {
                  menu.open = false;
                  setMoveError(false);
                  setCopied(false);
                  if (operation === 'link') {
                    void copyLink().then((success) => {
                      if (!success) setAction(operation);
                    });
                  } else {
                    setAction(operation);
                  }
                }}
              >
                <Icon name={actionIcons[operation]} size={16} class="shrink-0" />
                <span>
                  {t(
                    operation === 'icon'
                      ? 'Icon'
                      : operation === 'link'
                        ? 'Copy link'
                        : actionLabels[operation],
                  )}
                </span>
              </button>
            )}
          </For>
        </div>
      </details>
      <Show when={copied()}>
        <span role="status" class="toast toast-end z-40">
          <span class="alert alert-success">{t('Link copied.')}</span>
        </span>
      </Show>
      <Show when={action()} keyed>
        {(operation) => (
          <WorkspaceDialog
            title={
              operation === 'icon'
                ? t('Change note icon')
                : operation === 'link'
                  ? t('Copy link')
                  : t(actionLabels[operation] + ' ' + kind())
            }
            submitLabel={t(
              operation === 'delete'
                ? 'Delete'
                : operation === 'move'
                  ? 'Move'
                  : operation === 'link'
                    ? 'Copy link'
                    : 'Save',
            )}
            destructive={operation === 'delete'}
            onClose={() => setAction(undefined)}
            onSubmit={(data) => submit(operation, data)}
          >
            <Show when={operation === 'rename'}>
              <NameField
                label={t(kind() === 'note' ? 'Note title' : 'Folder name')}
                value={label()}
              />
            </Show>
            <Show when={operation === 'move'}>
              <label class="flex flex-col gap-2 text-sm">
                {t('Destination')}
                <select name="folder" class="select w-full" autofocus>
                  <option value="" selected={parent() === null}>
                    {t('Workspace root')}
                  </option>
                  <For each={destinations()}>
                    {(folder) => (
                      <option value={folder.id} selected={folder.id === parent()}>
                        {folder.path}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              <Show when={moveError()}>
                <p role="alert">
                  {t(
                    'Choose a destination outside this folder that keeps the tree within {count} levels.',
                    { count: MAX_FOLDER_LEVELS },
                  )}
                </p>
              </Show>
            </Show>
            <Show when={operation === 'icon' && 'blocks' in props.item && props.item}>
              {(note) => (
                <label class="flex flex-col gap-2 text-sm">
                  {t('Icon')}
                  <select name="icon" class="select w-full" autofocus>
                    <option value="" selected={!note().icon}>
                      {t('Default')}
                    </option>
                    <For
                      each={[...new Set([...(note().icon ? [note().icon!] : []), ...noteIcons])]}
                    >
                      {(icon) => (
                        <option value={icon} selected={note().icon === icon}>
                          {icon}
                        </option>
                      )}
                    </For>
                  </select>
                </label>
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
              <Show when={kind() === 'folder'}>
                <p class="text-sm text-base-content/70">
                  {t('The folder and all of its contents will go to Trash.')}
                </p>
              </Show>
            </Show>
          </WorkspaceDialog>
        )}
      </Show>
    </>
  );
}
