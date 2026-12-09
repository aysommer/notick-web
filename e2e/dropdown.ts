import type { Locator, Page } from '@playwright/test';

export async function openDropdown(scope: Page | Locator, label: string) {
  await scope.getByRole('button', { name: label, exact: true }).click();
  return scope.getByRole('listbox', { name: label, exact: true });
}

export async function chooseOption(scope: Page | Locator, label: string, value: string) {
  const list = await openDropdown(scope, label);
  await list.locator(`[role="option"][data-value="${value}"]`).click();
}
