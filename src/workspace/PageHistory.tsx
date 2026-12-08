import { createMemo, createResource, createSignal, createUniqueId, For, Show } from 'solid-js';
import { language, t } from '@/i18n';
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
  const fieldId = createUniqueId();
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
  const format = createMemo(
    () => new Intl.DateTimeFormat(language(), { dateStyle: 'medium', timeStyle: 'medium' }),
  );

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
              <label for={fieldId}>{t('Version')}</label>
              <select
                id={fieldId}
                class="select w-full"
                onChange={(event) => {
                  setSelection(event.currentTarget.value);
                  setRestoreFailed(false);
                }}
              >
                <For each={versions()}>
                  {(item) => (
                    <option value={item.id} selected={item.id === version().id}>
                      {format().format(item.savedAt)} · {item.title || t('Untitled')}
                    </option>
                  )}
                </For>
              </select>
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
