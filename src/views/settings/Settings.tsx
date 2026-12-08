import { lazy, Show, Suspense } from 'solid-js';
import { language, setLanguage, setTheme, t, theme, type Language, type Theme } from '@/i18n';
import { WorkspaceBackup } from '@/workspace';
import { InstallSettings } from '@/pwa/PwaControls';
import { firebaseConfig } from '@/account/firebaseConfig';

const AccountSettings = lazy(() => import('./AccountSettings'));

export default function Settings() {
  return (
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-8 sm:py-10">
        <h1 class="text-2xl font-semibold sm:text-3xl">{t('Settings')}</h1>
        <div class="divide-y divide-base-300 rounded-box border border-base-300">
          <label class="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <span class="font-medium">{t('Language')}</span>
            <select
              class="select w-full sm:w-44"
              value={language()}
              onChange={(event) => setLanguage(event.currentTarget.value as Language)}
            >
              <option value="en">English</option>
              <option value="ru">Русский</option>
            </select>
          </label>
          <label class="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <span class="font-medium">{t('Theme')}</span>
            <select
              class="select w-full sm:w-44"
              value={theme()}
              onChange={(event) => setTheme(event.currentTarget.value as Theme)}
            >
              <option value="light">{t('Light')}</option>
              <option value="dark">{t('Dark')}</option>
            </select>
          </label>
          <section class="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 class="font-medium">{t('Data')}</h2>
            <WorkspaceBackup />
          </section>
          <Show when={firebaseConfig}>
            <Suspense>
              <AccountSettings />
            </Suspense>
          </Show>
          <InstallSettings />
        </div>
      </div>
    </div>
  );
}
