import { isMenuShortcut, openContextMenu } from '@/controls/context-menu';
import { createSignal, onCleanup, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { countLabel, t } from '@/i18n';
import {
  downloadBackup,
  downloadMarkdown,
  materializeDocument,
  parseBackup,
  parseMarkdown,
} from '@/services';
import { getWorkspaceDocument, replaceWorkspace } from '@/store';
import type { NotickDocument } from '@/types';
import { WorkspaceDialog } from './WorkspaceDialog';

interface BackupFile {
  name: string;
  doc: NotickDocument;
  append: boolean;
}

export function WorkspaceBackup() {
  const [format, setFormat] = createSignal<'json' | 'markdown'>();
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
    setFormat(undefined);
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
      const mode = format();
      const text = await file.text();
      const backup =
        mode === 'markdown'
          ? parseMarkdown(text, file.name)
          : { doc: parseBackup(text), append: false };
      if (revision === fileRevision) setBackup({ name: file.name, ...backup });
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
      const workspace = getWorkspaceDocument();
      const doc = file.append
        ? { ...workspace, notes: { ...workspace.notes, ...file.doc.notes } }
        : file.doc;
      const result = await replaceWorkspace(doc);
      if (result === 'saved') {
        showNotice(file.append ? 'Markdown page imported.' : 'Workspace restored from backup.');
        return true;
      }
      setError(
        result === 'conflict'
          ? 'The workspace changed in another tab. Back up any unsaved changes here, then reload before importing.'
          : 'Could not save this backup. Your current pages are unchanged.',
      );
    } catch {
      setError('Could not restore the backup.');
    }
    return false;
  }

  async function exportWorkspace(mode: 'json' | 'markdown' = 'json') {
    try {
      const download = mode === 'markdown' ? downloadMarkdown : downloadBackup;
      download(await materializeDocument(getWorkspaceDocument()));
    } catch {
      setError('Could not download the workspace backup.');
    }
  }

  function openImport(mode: 'json' | 'markdown') {
    setError('');
    setFormat(mode);
  }

  function openDataMenu(event: MouseEvent | KeyboardEvent) {
    openContextMenu(event, t('Data'), [
      { label: t('Export JSON'), icon: 'download', run: () => exportWorkspace() },
      { label: t('Export Markdown'), icon: 'download', run: () => exportWorkspace('markdown') },
      { label: t('Import JSON'), icon: 'file-text', run: () => openImport('json') },
      { label: t('Import Markdown'), icon: 'file-text', run: () => openImport('markdown') },
    ]);
  }

  return (
    <>
      <div
        class="grid w-full min-w-0 grid-cols-2 gap-2 sm:w-auto"
        onContextMenu={openDataMenu}
        onKeyDown={(event) => {
          if (isMenuShortcut(event)) openDataMenu(event);
        }}
      >
        <button
          type="button"
          class="btn btn-outline min-w-0 px-2 text-center leading-tight whitespace-normal"
          onClick={() => exportWorkspace()}
        >
          {t('Export JSON')}
        </button>
        <button
          type="button"
          class="btn btn-outline min-w-0 px-2 text-center leading-tight whitespace-normal"
          onClick={() => exportWorkspace('markdown')}
        >
          {t('Export Markdown')}
        </button>
        <button
          type="button"
          class="btn btn-ghost min-w-0 px-2 text-center leading-tight whitespace-normal"
          onClick={() => openImport('json')}
        >
          {t('Import JSON')}
        </button>
        <button
          type="button"
          class="btn btn-ghost min-w-0 px-2 text-center leading-tight whitespace-normal"
          onClick={() => openImport('markdown')}
        >
          {t('Import Markdown')}
        </button>
      </div>
      <Show when={!format() && error()}>
        <p role="alert" class="text-sm text-error">
          {t(error())}
        </p>
      </Show>
      <Show when={format()} keyed>
        {(mode) => (
          <WorkspaceDialog
            title={t(mode === 'markdown' ? 'Import Markdown' : 'Workspace backup')}
            submitLabel={t(backup()?.append ? 'Import page' : 'Replace workspace')}
            submitDisabled={reading() || !backup()}
            destructive={!backup()?.append}
            onClose={close}
            onSubmit={importBackup}
          >
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => exportWorkspace()}>
              <Icon name="download" size={16} /> {t('Export current workspace')}
            </button>
            <label class="flex flex-col gap-2 text-sm">
              {t(mode === 'markdown' ? 'Import Markdown' : 'Import JSON')}
              <input
                type="file"
                class="file-input w-full"
                accept={
                  mode === 'markdown' ? '.md,.markdown,text/markdown' : '.json,application/json'
                }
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
                    {file().name} ·{' '}
                    {countLabel(
                      Object.keys(file().doc.notes).length + Object.keys(file().doc.folders).length,
                    )}
                  </p>
                  <p>
                    {t(
                      file().append
                        ? 'This will add one page to the workspace root.'
                        : 'This will replace all current pages.',
                    )}
                  </p>
                </div>
              )}
            </Show>
            <Show when={t(error())}>
              <p role="alert" class="text-sm text-error">
                {t(error())}
              </p>
            </Show>
          </WorkspaceDialog>
        )}
      </Show>
      <div role="status" class="toast toast-end z-40">
        <Show when={notice()}>
          <div class="alert alert-success">{t(notice())}</div>
        </Show>
      </div>
    </>
  );
}
