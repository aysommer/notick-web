import { Dropdown } from '@/controls/select';
import { createResource, createSignal, Show } from 'solid-js';
import { formatDateTime, t } from '@/i18n';
import { listPageVersions, readPageVersion, restorePageVersion } from '@/store';
import { WorkspaceDialog } from './WorkspaceDialog';

export function PageHistory(props: { pageId: string; close: () => void }) {
  const [result] = createResource(
    () => props.pageId,
    async (id) => {
      try {
        return await listPageVersions(id);
      } catch {
        return null;
      }
    },
  );
  const [selection, setSelection] = createSignal('');
  const [restoreFailed, setRestoreFailed] = createSignal(false);
  const versions = () => result() ?? [];
  const selected = () => versions().find(({ id }) => id === selection()) ?? versions()[0];
  const [content] = createResource(
    () => selected()?.id,
    async (versionId) => {
      try {
        return (await readPageVersion(props.pageId, versionId)) ?? null;
      } catch {
        return null;
      }
    },
  );
  const readyVersion = () => (content()?.id === selected()?.id ? content() : undefined);

  return (
    <WorkspaceDialog
      title={t('Version history')}
      submitLabel={t('Restore version')}
      submitDisabled={!readyVersion()}
      onClose={props.close}
      onSubmit={async () => {
        const version = readyVersion();
        if (!version) return false;
        setRestoreFailed(false);
        try {
          if (await restorePageVersion(props.pageId, version)) return true;
        } catch {
          // Keep the dialog open so the failure is visible.
        }
        setRestoreFailed(true);
        return false;
      }}
    >
      <p class="text-sm text-base-content/70">{t('Versions are saved on this device.')}</p>
      <Show when={result.loading}>
        <p role="status" class="text-sm">
          {t('Loading versions…')}
        </p>
      </Show>
      <Show when={result() === null}>
        <p role="alert" class="text-sm">
          {t('Could not load version history.')}
        </p>
      </Show>
      <Show when={result()?.length === 0}>
        <p class="text-sm">{t('Previous versions will appear here after you edit this page.')}</p>
      </Show>
      <Show when={selected()}>
        {(version) => (
          <>
            <div class="flex flex-col gap-2 text-sm">
              <p>{t('Version')}</p>
              <Dropdown
                label={t('Version')}
                value={version().id}
                options={versions().map((item) => ({
                  value: item.id,
                  label: formatDateTime(item.savedAt) + ' · ' + (item.title || t('Untitled')),
                }))}
                onSelect={(id) => {
                  setSelection(id);
                  setRestoreFailed(false);
                }}
              />
            </div>
            <div class="min-h-16 max-h-44 overflow-y-auto rounded-lg bg-base-200 p-3 text-sm">
              <p class="break-words font-medium">{version().title || t('Untitled')}</p>
              <Show when={readyVersion()}>
                {(snapshot) => (
                  <p class="mt-1 whitespace-pre-wrap break-words">
                    {snapshot()
                      .blocks.map(({ text }) => text)
                      .join('\n')
                      .trim()
                      .slice(0, 1000) || t('Empty page')}
                  </p>
                )}
              </Show>
              <Show when={content() === null}>
                <p role="alert">{t('Could not load this version.')}</p>
              </Show>
            </div>
            <p class="text-sm text-base-content/70">
              {t('Restoring saves a copy of the current version.')}
            </p>
          </>
        )}
      </Show>
      <Show when={restoreFailed()}>
        <p role="alert" class="text-sm">
          {t('Could not restore this version. Try again after saving your changes.')}
        </p>
      </Show>
    </WorkspaceDialog>
  );
}
