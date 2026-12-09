import { createSignal } from 'solid-js';
import { russian } from './ru';

export type Language = 'en' | 'ru';
export type Theme = 'light' | 'dark';
export type FontSize = 'default' | 'larger' | 'largest';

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

const preferredSize = preference('font-size');
const [fontSize, updateFontSize] = createSignal<FontSize>(
  preferredSize === 'larger' || preferredSize === 'largest' ? preferredSize : 'default',
);

export { language, theme, fontSize };

export function setFontSize(value: FontSize) {
  updateFontSize(value);
  document.documentElement.dataset.fontSize = value;
  savePreference('font-size', value);
}

export function formatDateTime(date: Date | number) {
  return new Intl.DateTimeFormat(language(), { dateStyle: 'medium', timeStyle: 'short' })
    .format(date)
    .replace(/\s*г\.(?=\s|,|$)/u, '');
}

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
  document.documentElement.dataset.fontSize = fontSize();
  document.documentElement.dataset.theme = theme() === 'dark' ? 'notick-dark' : 'notick';
}

export function t(message: string, values: Record<string, string | number> = {}): string {
  const pattern = language() === 'ru' ? (russian[message] ?? message) : message;
  return pattern.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token));
}

export function countLabel(count: number) {
  if (language() === 'en') return count + ' page' + (count === 1 ? '' : 's');
  const forms = ['страница', 'страницы', 'страниц'];
  const form = new Intl.PluralRules('ru').select(count);
  return count + ' ' + forms[form === 'one' ? 0 : form === 'few' ? 1 : 2];
}
