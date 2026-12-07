import { createSignal } from 'solid-js';
import { russian } from './ru';

export type Language = 'en' | 'ru';
export type Theme = 'light' | 'dark';

export const accents = ['amber', 'blue', 'green', 'violet'] as const;
export type Accent = (typeof accents)[number];

function preference(key: string) {
  try {
    return localStorage.getItem('notick:' + key);
  } catch {
    return null;
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem('notick:' + key, value);
  } catch {
    // The preference still applies for the current session.
  }
}

const [language, updateLanguage] = createSignal<Language>(
  preference('language') === 'ru' ? 'ru' : 'en',
);
const [theme, updateTheme] = createSignal<Theme>(preference('theme') === 'dark' ? 'dark' : 'light');

const storedAccent = preference('accent');
const [accent, updateAccent] = createSignal<Accent>(
  accents.find((value) => value === storedAccent) ?? 'amber',
);

export function setAccent(value: Accent) {
  updateAccent(value);
  document.documentElement.dataset.accent = value;
  savePreference('accent', value);
}

export { accent, language, theme };

export function setLanguage(value: Language) {
  updateLanguage(value);
  document.documentElement.lang = value;
  savePreference('language', value);
}

export function setTheme(value: Theme) {
  updateTheme(value);
  document.documentElement.dataset.theme = value === 'dark' ? 'notick-dark' : 'notick';
  savePreference('theme', value);
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = language();
  document.documentElement.dataset.accent = accent();
  document.documentElement.dataset.theme = theme() === 'dark' ? 'notick-dark' : 'notick';
}

export function t(message: string, values: Record<string, string | number> = {}): string {
  const pattern = language() === 'ru' ? (russian[message] ?? message) : message;
  return pattern.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token));
}

export function countLabel(count: number, kind: 'note' | 'folder') {
  if (language() === 'en') return count + ' ' + kind + (count === 1 ? '' : 's');
  const forms = kind === 'note' ? ['заметка', 'заметки', 'заметок'] : ['папка', 'папки', 'папок'];
  const form = new Intl.PluralRules('ru').select(count);
  return count + ' ' + forms[form === 'one' ? 0 : form === 'few' ? 1 : 2];
}
