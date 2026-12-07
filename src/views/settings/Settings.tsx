import { For } from 'solid-js';
import {
  accent,
  accents,
  setAccent,
  language,
  setLanguage,
  setTheme,
  t,
  theme,
  type Language,
  type Theme,
} from '@/i18n';
import { WorkspaceBackup } from '@/workspace';

const accentLabel = { amber: 'Amber', blue: 'Blue', green: 'Green', violet: 'Violet' };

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
          <fieldset class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <legend class="sr-only">{t('Accent color')}</legend>
            <span aria-hidden="true" class="font-medium">
              {t('Accent color')}
            </span>
            <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <For each={accents}>
                {(value) => (
                  <label class="flex min-h-11 cursor-pointer items-center gap-2 rounded-field border border-base-300 px-2 text-sm has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2">
                    <input
                      type="radio"
                      name="accent"
                      class="sr-only"
                      checked={accent() === value}
                      onChange={() => setAccent(value)}
                    />
                    <span
                      class="notick-accent-swatch size-4 rounded-full"
                      data-swatch={value}
                      aria-hidden="true"
                    />
                    {t(accentLabel[value])}
                  </label>
                )}
              </For>
            </div>
          </fieldset>
          <section class="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 class="font-medium">{t('Data')}</h2>
            <WorkspaceBackup />
          </section>
        </div>
      </div>
    </div>
  );
}
