import { createSignal } from 'solid-js';
import { Dropdown } from '@/controls/select';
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

  const [target, setTarget] = createSignal('');

  return (
    <WorkspaceDialog
      title={t('Link to a page')}
      submitLabel={t('Insert link')}
      onClose={props.onClose}
      submitDisabled={!target()}
      onSubmit={() => {
        const value = target();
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
      <Dropdown
        label={t('Choose a page')}
        value={target()}
        autofocus
        onSelect={setTarget}
        options={[
          ...Object.values(folders()).map(({ id }) => ({
            value: 'folder:' + id,
            label: folderTrail(folders(), id)
              .map(({ name }) => name)
              .join(' / '),
          })),
          ...Object.values(notes()).map(({ id, title }) => ({
            value: 'note:' + id,
            label: title || t('Untitled'),
          })),
        ]}
      />
    </WorkspaceDialog>
  );
}
