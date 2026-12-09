import { Dropdown } from '@/controls/select';
import { useNavigate } from '@tanstack/solid-router';
import { createMemo, createSignal, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { language, t } from '@/i18n';
import { useNotesStore } from '@/store';
import { WorkspaceDialog } from './WorkspaceDialog';

export function TemplatesButton(props: { onCreated: () => void }) {
  const navigate = useNavigate();
  const templates = useNotesStore((state) => state.templates);
  const choices = createMemo(() =>
    Object.values(templates()).sort((a, b) => a.title.localeCompare(b.title, language())),
  );
  const [open, setOpen] = createSignal(false);
  const [selection, setSelection] = createSignal('');
  const [deleting, setDeleting] = createSignal(false);
  const selected = () => templates()[selection()] ?? choices()[0];

  return (
    <>
      <Show when={choices().length}>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square notick-touch-square"
          aria-label={t('Create from template')}
          title={t('Create from template')}
          onClick={() => {
            setSelection('');
            setDeleting(false);
            setOpen(true);
          }}
        >
          <Icon name="template" size={16} />
        </button>
      </Show>
      <Show when={open()}>
        <WorkspaceDialog
          title={t(deleting() ? 'Delete template' : 'Create from template')}
          submitLabel={t(deleting() ? 'Delete' : 'Create page')}
          submitDisabled={!selected()}
          destructive={deleting()}
          onClose={() => setOpen(false)}
          onSubmit={() => {
            const template = selected();
            if (!template) return false;
            const store = useNotesStore.getState();
            if (deleting()) {
              store.deleteTemplate(template.id);
              setDeleting(false);
              return !Object.keys(useNotesStore.getState().templates).length;
            }
            const note = store.createFromTemplate(template.id);
            if (!note) return false;
            props.onCreated();
            void navigate({ to: '/note/$noteId', params: { noteId: note.id } });
            return true;
          }}
        >
          <Show
            when={!deleting()}
            fallback={
              <p>{t('Delete the template “{name}”?', { name: selected()?.title ?? '' })}</p>
            }
          >
            <div class="space-y-2 text-sm">
              <p>{t('Template')}</p>
              <Dropdown
                label={t('Template')}
                value={selected()?.id}
                options={choices().map(({ id, title }) => ({ value: id, label: title }))}
                onSelect={setSelection}
              />
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              disabled={!selected()}
              onClick={() => setDeleting(true)}
            >
              <Icon name="trash" />
              {t('Delete template')}
            </button>
          </Show>
        </WorkspaceDialog>
      </Show>
    </>
  );
}
