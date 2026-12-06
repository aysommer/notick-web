import { createMemo, createSignal, For, Show } from 'solid-js';
import { useNavigate } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { canMoveFolder, folderTrail } from '@/services';
import { useNotesStore } from '@/store';
import type { Folder, Note } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

const noteIcons = ['📄', '📌', '📝', '📚', '💡', '✅', '📅', '🎯', '⭐', '💼', '🏠', '🌱'];
const actionLabels = { rename: 'Rename', move: 'Move', icon: 'Change icon', delete: 'Delete' };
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

export function NewFolderButton(props: { parentId: string | null; class?: string }) {
  const navigate = useNavigate();
  const createFolder = useNotesStore((state) => state.createFolder);
  const [open, setOpen] = createSignal(false);

  return (
    <>
      <button
        type="button"
        class={props.class ?? 'btn btn-ghost btn-sm'}
        onClick={() => setOpen(true)}
      >
        <Icon name="plus" size={14} /> New folder
      </button>
      <Show when={open()}>
        <WorkspaceDialog
          title="New folder"
          submitLabel="Create"
          onClose={() => setOpen(false)}
          onSubmit={(data) => {
            const name = String(data.get('name') ?? '').trim();
            if (!name) return false;
            const folder = createFolder(name, props.parentId);
            void navigate({ to: '/folder/$folderId', params: { folderId: folder.id } });
            return true;
          }}
        >
          <NameField label="Folder name" />
        </WorkspaceDialog>
      </Show>
    </>
  );
}

export function NewNoteButton(props: { folderId: string | null; iconOnly?: boolean }) {
  const navigate = useNavigate();
  const createNote = useNotesStore((state) => state.createNote);
  return (
    <button
      type="button"
      class={props.iconOnly ? 'btn btn-ghost btn-xs btn-square' : 'btn btn-ghost btn-sm'}
      aria-label="New note"
      onClick={() => {
        const note = createNote(props.folderId);
        void navigate({ to: '/note/$noteId', params: { noteId: note.id } });
      }}
    >
      <Icon name="file-text" size={14} />
      <Show when={!props.iconOnly}>New note</Show>
    </button>
  );
}

export function WorkspaceActions(props: { item: Note | Folder }) {
  const navigate = useNavigate();
  const folders = useNotesStore((state) => state.folders);
  const [action, setAction] = createSignal<Action>();
  const [moveError, setMoveError] = createSignal(false);
  const kind = () => ('blocks' in props.item ? 'note' : 'folder');
  const label = () => ('blocks' in props.item ? props.item.title : props.item.name);
  const parent = () => ('blocks' in props.item ? props.item.folderId : props.item.parentId);
  let menu!: HTMLDetailsElement;

  const destinations = createMemo(() => {
    const records = folders();
    const item = props.item;
    return Object.values(records)
      .filter(({ id }) => 'blocks' in item || canMoveFolder(records, item.id, id))
      .map(({ id }) => ({
        id,
        path: folderTrail(records, id)
          .map(({ name }) => name)
          .join(' / '),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  });

  function submit(operation: Action, data: FormData) {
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
        <summary class="btn btn-ghost btn-sm btn-square" aria-label={`More ${kind()} actions`}>
          <Icon name="more-horizontal" size={16} />
        </summary>
        <div class="dropdown-content menu z-30 w-36 rounded-box border border-base-300 bg-base-100 p-1 shadow">
          <For
            each={
              kind() === 'note'
                ? (['rename', 'move', 'icon', 'delete'] as const)
                : (['rename', 'move', 'delete'] as const)
            }
          >
            {(operation) => (
              <button
                type="button"
                class="btn btn-ghost btn-sm justify-start"
                classList={{ 'text-error': operation === 'delete' }}
                onClick={() => {
                  menu.open = false;
                  setMoveError(false);
                  setAction(operation);
                }}
              >
                {actionLabels[operation]}
              </button>
            )}
          </For>
        </div>
      </details>
      <Show when={action()} keyed>
        {(operation) => (
          <WorkspaceDialog
            title={
              operation === 'icon' ? 'Change note icon' : `${actionLabels[operation]} ${kind()}`
            }
            submitLabel={operation === 'delete' ? 'Delete' : operation === 'move' ? 'Move' : 'Save'}
            destructive={operation === 'delete'}
            onClose={() => setAction(undefined)}
            onSubmit={(data) => submit(operation, data)}
          >
            <Show when={operation === 'rename'}>
              <NameField label={kind() === 'note' ? 'Note title' : 'Folder name'} value={label()} />
            </Show>
            <Show when={operation === 'move'}>
              <label class="flex flex-col gap-2 text-sm">
                Destination
                <select name="folder" class="select w-full" autofocus>
                  <option value="" selected={parent() === null}>
                    Workspace root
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
                <p role="alert">Choose a folder outside this folder’s subtree.</p>
              </Show>
            </Show>
            <Show when={operation === 'icon' && 'blocks' in props.item && props.item}>
              {(note) => (
                <label class="flex flex-col gap-2 text-sm">
                  Icon
                  <select name="icon" class="select w-full" autofocus>
                    <option value="" selected={!note().icon}>
                      Default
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
            <Show when={operation === 'delete'}>
              <p>{`Delete “${label() || 'Untitled'}”?`}</p>
              <Show when={kind() === 'folder'}>
                <p class="text-sm text-base-content/70">
                  Notes will move to the workspace root. Subfolders will move up one level.
                </p>
              </Show>
            </Show>
          </WorkspaceDialog>
        )}
      </Show>
    </>
  );
}
