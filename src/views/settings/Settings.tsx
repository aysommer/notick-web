import { lazy, Show, Suspense, type JSX } from 'solid-js';
import { Dropdown } from '@/controls/select';
import {
  fontSize,
  language,
  setFontSize,
  setLanguage,
  setTheme,
  t,
  theme,
  type FontSize,
  type Language,
  type Theme,
} from '@/i18n';
import { Modal, WorkspaceBackup } from '@/workspace';
import { InstallSettings } from '@/pwa/PwaControls';
import { firebaseConfig } from '@/account/firebaseConfig';

const AccountSettings = lazy(() => import('./AccountSettings'));

function Setting(props: { label: string; children: JSX.Element }) {
  return (
    <div class="grid min-w-0 grid-cols-1 items-center gap-2 p-4 sm:grid-cols-[1fr_12rem]">
      <span class="font-medium">{props.label}</span>
      {props.children}
    </div>
  );
}

export default function Settings(props: { section: 'app' | 'account'; onClose: () => void }) {
  return (
    <Modal
      title={t('Settings')}
      closeButton
      class="w-[calc(100%-1rem)] max-w-2xl"
      onClose={props.onClose}
    >
      {() => (
        <div class="min-w-0 divide-y divide-base-300 rounded-box border border-base-300">
          <Setting label={t('Language')}>
            <Dropdown
              label={t('Language')}
              value={language()}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ru', label: 'Русский' },
              ]}
              onSelect={(value) => setLanguage(value as Language)}
            />
          </Setting>
          <Setting label={t('Theme')}>
            <Dropdown
              label={t('Theme')}
              value={theme()}
              options={[
                { value: 'light', label: t('Light') },
                { value: 'dark', label: t('Dark') },
              ]}
              onSelect={(value) => setTheme(value as Theme)}
            />
          </Setting>
          <Setting label={t('Font size')}>
            <Dropdown
              label={t('Font size')}
              value={fontSize()}
              options={[
                { value: 'default', label: t('Default') },
                { value: 'larger', label: t('Larger') },
                { value: 'largest', label: t('Largest') },
              ]}
              onSelect={(value) => setFontSize(value as FontSize)}
            />
          </Setting>
          <section class="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 class="font-medium">{t('Data')}</h2>
            <WorkspaceBackup />
          </section>
          <Show when={firebaseConfig}>
            <Suspense>
              <AccountSettings scrollIntoView={props.section === 'account'} />
            </Suspense>
          </Show>
          <InstallSettings />
        </div>
      )}
    </Modal>
  );
}
