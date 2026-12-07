import { createSignal, onCleanup, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { countLabel, t } from '@/i18n';
import { downloadBackup, parseBackup } from '@/services';
import { getWorkspaceDocument, replaceWorkspace } from '@/store';
import type { NotickDocument } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

interface BackupFile {
  name: string;
  doc: NotickDocument;
}

export function WorkspaceBackup() {
  const [open, setOpen] = createSignal(false);
  const [backup, setBackup] = createSignal<BackupFile>();
  const [reading, setReading] = createSignal(false);
  const [error, setError] = createSignal('');
  const [notice, setNotice] = createSignal('');
  let fileRevision = 0;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => {
    fileRevision++;
    clearTimeout(noticeTimer);
  });

  function showNotice(message: string) {
    clearTimeout(noticeTimer);
    setNotice(message);
    noticeTimer = setTimeout(() => setNotice(''), 5000);
  }

  function close() {
    fileRevision++;
    setOpen(false);
    setReading(false);
    setBackup(undefined);
    setError('');
  }

  async function selectFile(file?: File) {
    const revision = ++fileRevision;
    setBackup(undefined);
    setError('');
    setReading(Boolean(file));
    if (!file) return;
    try {
      const doc = parseBackup(await file.text());
      if (revision === fileRevision) setBackup({ name: file.name, doc });
    } catch (problem) {
      if (revision === fileRevision) {
        setError(problem instanceof Error ? problem.message : 'Could not read the backup file.');
      }
    } finally {
      if (revision === fileRevision) setReading(false);
    }
  }

  async function importBackup() {
    const file = backup();
    if (!file) return false;
    setError('');
    try {
      const result = await replaceWorkspace(file.doc);
      if (result === 'saved') {
        showNotice('Workspace restored from backup.');
        return true;
      }
      setError(
        result === 'conflict'
          ? 'The workspace changed in another tab. Back up any unsaved changes here, then reload before importing.'
          : 'Could not save this backup. Your current notes and folders are unchanged.',
      );
    } catch {
      setError('Could not restore the backup.');
    }
    return false;
  }

  function exportWorkspace() {
    try {
      downloadBackup(getWorkspaceDocument());
    } catch {
      setError('Could not download the workspace backup.');
    }
  }

  return (
    <>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline" onClick={exportWorkspace}>
          <Icon name="download" size={16} /> {t('Export JSON')}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          onClick={() => {
            setError('');
            setOpen(true);
          }}
        >
          {t('Import JSON')}
        </button>
      </div>
      <Show when={!open() && error()}>
        <p role="alert" class="text-sm text-error">
          {t(error())}
        </p>
      </Show>
      <Show when={open()}>
        <WorkspaceDialog
          title={t('Workspace backup')}
          submitLabel={t('Replace workspace')}
          submitDisabled={reading() || !backup()}
          destructive
          onClose={close}
          onSubmit={importBackup}
        >
          <button type="button" class="btn btn-ghost btn-sm" onClick={exportWorkspace}>
            <Icon name="download" size={16} /> {t('Export current workspace')}
          </button>
          <label class="flex flex-col gap-2 text-sm">
            {t('Import JSON')}
            <input
              type="file"
              class="file-input w-full"
              accept=".json,application/json"
              onChange={(event) => void selectFile(event.currentTarget.files?.[0])}
            />
          </label>
          <Show when={reading()}>
            <p role="status">{t('Reading backup…')}</p>
          </Show>
          <Show when={backup()}>
            {(file) => (
              <div class="space-y-1 text-sm">
                <p class="break-all">
                  {file().name} · {countLabel(Object.keys(file().doc.notes).length, 'note')} ·{' '}
                  {countLabel(Object.keys(file().doc.folders).length, 'folder')}
                </p>
                <p>{t('This will replace all current notes and folders.')}</p>
              </div>
            )}
          </Show>
          <Show when={t(error())}>
            <p role="alert" class="text-sm text-error">
              {t(error())}
            </p>
          </Show>
        </WorkspaceDialog>
      </Show>
      <div role="status" class="toast toast-end z-40">
        <Show when={notice()}>
          <div class="alert alert-success">{t(notice())}</div>
        </Show>
      </div>
    </>
  );
}
