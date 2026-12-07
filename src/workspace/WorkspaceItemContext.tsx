import { createSignal, Show } from 'solid-js';
import { openContextMenu } from '@/controls/context-menu';
import { t } from '@/i18n';
import { useNotesStore } from '@/store';
import type { WorkspaceTarget } from '@/types';
import { operationInfo, operations, type Action, WorkspaceActions } from './WorkspaceActions';

const [request, setRequest] = createSignal<{ target: WorkspaceTarget; action: Action }>();

export function openWorkspaceContext(event: MouseEvent | KeyboardEvent, target: WorkspaceTarget) {
  openContextMenu(
    event,
    t(target.kind === 'note' ? 'More note actions' : 'More folder actions'),
    operations(target.kind).map((action) => ({
      ...operationInfo(action),
      run: () => setRequest({ target, action }),
    })),
  );
}

export function WorkspaceItemContext() {
  return (
    <Show when={request()} keyed>
      {(selected) => {
        const { target, action } = selected;
        const { notes, folders } = useNotesStore.getState();
        const records = target.kind === 'note' ? notes : folders;
        if (!Object.hasOwn(records, target.id)) return null;
        return (
          <WorkspaceActions
            item={records[target.id]}
            initialAction={action}
            onDone={() => setRequest((current) => (current === selected ? undefined : current))}
          />
        );
      }}
    </Show>
  );
}
