import { createSignal, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/i18n';
import {
  applyUpdate,
  installApp,
  installed,
  offlineReady,
  updateAvailable,
  updateStatus,
} from './client';

const updateMessages = {
  applying: 'Saving changes and applying the update…',
  tabs: 'Close other Notick tabs or windows, then try again.',
  save: 'Save your changes before updating.',
  failed: 'Could not apply the update. Try again.',
} as const;

export function PwaUpdate() {
  return (
    <Show when={updateAvailable()}>
      <Portal>
        <div class="toast toast-end z-40 w-full max-w-sm p-3 sm:p-4">
          <div class="rounded-box bg-[var(--notick-panel)] p-3 text-base-content shadow-lg">
            <p role="status" class="text-sm font-medium">
              {t('Notick update ready')}
            </p>
            <Show when={updateStatus()}>
              {(status) => (
                <p role="status" class="mt-1 text-sm">
                  {t(updateMessages[status()])}
                </p>
              )}
            </Show>
            <button
              type="button"
              class="btn btn-primary btn-sm mt-2"
              disabled={updateStatus() === 'applying'}
              onClick={() => void applyUpdate()}
            >
              {t('Update and reload')}
            </button>
          </div>
        </div>
      </Portal>
    </Show>
  );
}

export function InstallSettings() {
  const [instructions, setInstructions] = createSignal(false);
  return (
    <Show when={offlineReady()}>
      <section class="space-y-2 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-medium">{t('App')}</h2>
            <p class="text-sm text-base-content/70">{t('Available offline')}</p>
          </div>
          <Show when={!installed()} fallback={<span class="text-sm">{t('Installed')}</span>}>
            <button
              type="button"
              class="btn btn-ghost"
              onClick={async () => {
                setInstructions(!(await installApp()));
              }}
            >
              {t('Install Notick')}
            </button>
          </Show>
        </div>
        <Show when={instructions() && !installed()}>
          <p class="text-sm text-base-content/70">
            {t(
              'Use the install option in your browser’s menu. In Safari on iPhone or iPad, choose Share → Add to Home Screen.',
            )}
          </p>
        </Show>
      </section>
    </Show>
  );
}
