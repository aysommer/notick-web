import { For } from 'solid-js';
import { t } from '@/i18n';
import { folderTrail } from '@/services';
import { useNotesStore } from '@/store';
import type { WorkspaceTarget } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

export function WorkspaceLinkPicker(props: {
  onClose: () => void;
  onPick: (target: WorkspaceTarget, label: string) => boolean;
}) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);

  return (
    <WorkspaceDialog
      title={t('Link to note or folder')}
      submitLabel={t('Insert link')}
      onClose={props.onClose}
      onSubmit={(data) => {
        const value = String(data.get('target') ?? '');
        const separator = value.indexOf(':');
        const kind = value.slice(0, separator);
        const id = value.slice(separator + 1);
        if (kind === 'folder' && Object.hasOwn(folders(), id)) {
          return props.onPick({ kind, id }, folders()[id].name);
        }
        if (kind === 'note' && Object.hasOwn(notes(), id)) {
          return props.onPick({ kind, id }, notes()[id].title);
        }
        return false;
      }}
    >
      <label class="flex flex-col gap-2 text-sm">
        {t('Choose an item')}
        <select name="target" class="select w-full" required autofocus>
          <option value="">{t('Choose an item')}</option>
          <optgroup label={t('Folders')}>
            <For each={Object.values(folders())}>
              {(folder) => (
                <option value={'folder:' + folder.id}>
                  {folderTrail(folders(), folder.id)
                    .map(({ name }) => name)
                    .join(' / ')}
                </option>
              )}
            </For>
          </optgroup>
          <optgroup label={t('Notes')}>
            <For each={Object.values(notes())}>
              {(note) => <option value={'note:' + note.id}>{note.title || t('Untitled')}</option>}
            </For>
          </optgroup>
        </select>
      </label>
    </WorkspaceDialog>
  );
}
