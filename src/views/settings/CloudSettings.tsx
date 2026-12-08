import { createSignal, For, Show } from 'solid-js';
import {
  conflicts,
  exportConflict,
  hasLocalPages,
  importLocalPages,
  retrySync,
  restoreConflictCopies,
  syncState,
} from '@/account/workspaceSync';
import { language, t } from '@/i18n';
import { WorkspaceDialog } from '@/workspace';

const messages = {
  pending: 'Syncing pages…',
  synced: 'Pages are synced.',
  offline: 'Offline. Edits are saved on this device.',
  failed: 'Could not sync. Edits are saved on this device.',
};

export default function CloudSettings() {
  const [importOpen, setImportOpen] = createSignal(false);
  const [error, setError] = createSignal(false);
  const [downloadBusy, setDownloadBusy] = createSignal(false);
  const [recovery, setRecovery] = createSignal<ReturnType<typeof conflicts>[number]>();
  const [recoveryMessage, setRecoveryMessage] = createSignal('');
  async function download(conflict: ReturnType<typeof conflicts>[number]) {
    if (downloadBusy()) return;
    setError(false);
    setDownloadBusy(true);
    try {
      await exportConflict(conflict);
    } catch {
      setError(true);
    } finally {
      setDownloadBusy(false);
    }
  }

  return (
    <>
      <div class="flex flex-wrap items-center gap-2">
        <p role="status" class="text-sm text-base-content/70">
          {t(messages[syncState()])}
        </p>
        <Show when={syncState() === 'failed' || syncState() === 'offline'}>
          <button type="button" class="btn btn-ghost btn-sm" onClick={retrySync}>
            {t('Retry sync')}
          </button>
        </Show>
        <Show when={hasLocalPages()}>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            disabled={syncState() !== 'synced'}
            onClick={() => setImportOpen(true)}
          >
            {t('Copy local pages')}
          </button>
        </Show>
      </div>
      <Show when={conflicts().length}>
        <div class="space-y-2">
          <h3 class="font-medium">{t('Conflicting versions')}</h3>
          <p class="text-sm text-base-content/70">
            {t('Recover changed pages as copies or download the complete workspace backup.')}
          </p>
          <ul class="space-y-1">
            <For each={conflicts()}>
              {(conflict) => (
                <li class="flex flex-wrap items-center justify-between gap-2">
                  <time class="text-sm" dateTime={new Date(conflict.savedAt).toISOString()}>
                    {new Intl.DateTimeFormat(language(), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(conflict.savedAt)}
                  </time>
                  <div class="flex flex-wrap gap-1">
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      onClick={() => {
                        setRecoveryMessage('');
                        setRecovery(conflict);
                      }}
                    >
                      {t('Recover copies')}
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      disabled={downloadBusy()}
                      onClick={() => void download(conflict)}
                    >
                      {t('Download recovery JSON')}
                    </button>
                  </div>
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>
      <Show when={error()}>
        <p role="alert" class="text-sm">
          {t('Could not download the workspace backup.')}
        </p>
      </Show>
      <Show when={recoveryMessage()}>
        {(message) => (
          <p role="status" class="text-sm">
            {t(message())}
          </p>
        )}
      </Show>
      <Show when={recovery()} keyed>
        {(conflict) => (
          <WorkspaceDialog
            title={t('Recover copies')}
            submitLabel={t('Copy')}
            onClose={() => setRecovery(undefined)}
            onSubmit={async () => {
              try {
                const restored = await restoreConflictCopies(conflict);
                setRecoveryMessage(
                  restored?.templates
                    ? 'Recovered copies are available in the workspace and template picker.'
                    : restored?.pages
                      ? 'Recovered pages were added at the workspace root.'
                      : 'No new pages or templates to recover.',
                );
                return true;
              } catch {
                setRecoveryMessage('Could not recover pages. Try again online.');
                return true;
              }
            }}
          >
            <p>
              {t(
                'Changed pages will be copied to the workspace root. Recovered templates will appear in the template picker.',
              )}
            </p>
          </WorkspaceDialog>
        )}
      </Show>
      <Show when={importOpen()}>
        <WorkspaceDialog
          title={t('Copy local pages')}
          submitLabel={t('Copy')}
          submitDisabled={syncState() !== 'synced'}
          onClose={() => setImportOpen(false)}
          onSubmit={importLocalPages}
        >
          <p>
            {t(
              'Copy pages and templates from this browser to your account. Existing items keep their content.',
            )}
          </p>
        </WorkspaceDialog>
      </Show>
    </>
  );
}
