import { Buffer } from 'node:buffer';
import { chooseOption } from './dropdown';
import { expect, test, type Download, type Page } from '@playwright/test';
import type { NotickDocument } from '../src/types';

const legacyKey = 'notick:doc:v1';
const legacyWorkspace: NotickDocument = {
  version: 1,
  notes: {
    legacy: {
      id: 'legacy',
      folderId: 'projects',
      title: 'Legacy note',
      icon: '📚',
      blocks: [{ id: 'intro', type: 'paragraph', text: 'Original text' }],
      createdAt: 1,
      updatedAt: 2,
    },
  },
  folders: {
    projects: { id: 'projects', name: 'Projects', parentId: null, createdAt: 1 },
  },
};

function noteTitle(page: Page) {
  return page.getByRole('main').getByRole('textbox', { name: 'Page title' });
}

async function newNote(page: Page) {
  await page.getByRole('button', { name: 'New page', exact: true }).click();
  await expect(page).toHaveURL(/\/note\/[^/]+$/);
}

async function readDownload(download: Download): Promise<NotickDocument> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function downloadAfter(page: Page, buttonName: string) {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: buttonName }).click();
  return readDownload(await downloading);
}

test('migrates the legacy workspace and saves an edit across immediate reload', async ({
  page,
}) => {
  await page.addInitScript(
    ({ key, workspace }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(workspace));
    },
    { key: legacyKey, workspace: legacyWorkspace },
  );

  await page.goto('/folder/projects');
  await page.getByRole('main').getByRole('link', { name: 'Legacy note' }).click();
  await expect(noteTitle(page)).toHaveValue('Legacy note');
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue(
    'Original text',
  );

  await noteTitle(page).fill('Edited immediately before reload');
  await page.reload();
  await expect(noteTitle(page)).toHaveValue('Edited immediately before reload');
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), legacyKey)).toEqual(
    legacyWorkspace,
  );
});

test('rejects stale edits and offers a recovery download when the stale tab reloads', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await newNote(page);
  await noteTitle(page).fill('Shared starting point');
  await page.reload();
  await expect(noteTitle(page)).toHaveValue('Shared starting point');
  const url = page.url();

  const stale = await context.newPage();
  await stale.goto(url);
  await expect(noteTitle(stale)).toHaveValue('Shared starting point');

  await noteTitle(page).fill('Latest saved title');
  await page.reload();
  await expect(noteTitle(page)).toHaveValue('Latest saved title');

  await noteTitle(stale).fill('Unsaved title from the stale tab');
  await expect(stale.getByRole('alert')).toContainText('another tab');
  await stale.reload();

  await expect(noteTitle(stale)).toHaveValue('Latest saved title');
  await expect(stale.getByRole('alert')).toContainText('unsaved edits from an older');
  const recovery = await downloadAfter(stale, 'Download recovery JSON');
  expect(Object.values(recovery.notes).map(({ title }) => title)).toEqual([
    'Unsaved title from the stale tab',
  ]);
});

test('round-trips JSON and keeps the workspace when a backup is invalid', async ({ page }) => {
  await page.goto('/');
  await newNote(page);
  await noteTitle(page).fill('Projects');
  const dialog = page.getByRole('dialog');
  const sidebar = page.getByRole('navigation', { name: 'Workspace' });
  const projects = sidebar.locator('[data-sidebar-row]').filter({
    has: page.getByRole('link', { name: 'Projects' }),
  });
  await projects.hover();
  await projects.getByRole('button', { name: 'New subpage' }).click();
  await expect(noteTitle(page)).toBeVisible();
  await noteTitle(page).fill('Plan 📚');
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(trail).toHaveText('Projects/Plan 📚');
  await projects.getByRole('button', { name: 'Toggle Projects' }).click();
  await expect(sidebar.getByRole('link', { name: 'Plan 📚' })).toHaveCount(0);
  await projects.getByRole('button', { name: 'Toggle Projects' }).click();
  await expect(sidebar.getByRole('link', { name: 'Plan 📚' })).toBeVisible();
  const url = page.url();
  const block = page.getByRole('textbox', { name: 'Text', exact: true });
  await block.fill('First block');
  await block.press('End');
  await block.press('Enter');
  await block.last().fill('Second block');
  await page.getByRole('main').getByLabel('More page actions').click();
  await page.getByRole('main').getByRole('button', { name: 'Add to favorites' }).click();
  await page.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByLabel('Tag name').fill('Budget');
  await dialog.getByRole('radio', { name: 'Blue' }).check();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();

  await page.getByRole('button', { name: 'Workspace menu', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await expect(page).toHaveURL(url + '?settings=app');
  const exportJSON = async () => {
    const downloaded = page.waitForEvent('download');
    await chooseOption(page, 'Export', 'json');
    return readDownload(await downloaded);
  };
  const original = await exportJSON();
  const marked = Object.values(original.notes).find(({ title }) => title === 'Plan 📚');
  expect(marked).toMatchObject({ favorite: true, tags: ['Budget'] });
  expect(original.tagColors).toEqual({ budget: 'blue' });
  await chooseOption(page, 'Import', 'json');
  const importer = page.getByRole('dialog', { name: 'Workspace backup' });
  const replacement = importer.getByRole('button', { name: 'Replace workspace' });
  await importer.getByLabel('Import JSON').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(importer.getByRole('alert')).toContainText('valid JSON');
  await expect(replacement).toBeDisabled();
  expect(await downloadAfter(page, 'Export current workspace')).toEqual(original);
  await importer.getByRole('button', { name: 'Cancel' }).click();

  await page.goto(url);
  await noteTitle(page).fill('Temporary title');
  await page.getByRole('button', { name: 'Workspace menu', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await chooseOption(page, 'Import', 'json');
  await importer.getByLabel('Import JSON').setInputFiles({
    name: 'workspace.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(original)),
  });
  await expect(dialog.getByText('workspace.json · 2 pages')).toBeVisible();
  await replacement.click();
  await expect(importer).toHaveCount(0);
  expect(await exportJSON()).toEqual(original);
  await page.goto(url);
  await expect(noteTitle(page)).toHaveValue('Plan 📚');
  await expect(block.first()).toHaveValue('First block');
  await expect(block.last()).toHaveValue('Second block');

  await projects.getByRole('link', { name: 'Projects' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Plan 📚' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Workspace menu', exact: true }).click();
  await page.getByRole('link', { name: 'Trash', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.goto(url);
  await expect(noteTitle(page)).toHaveValue('Plan 📚');
  await expect(trail).toHaveText('Projects/Plan 📚');
});

test('finds edited block text and reopens the note from search results', async ({ page }) => {
  await page.goto('/');
  await newNote(page);
  await noteTitle(page).fill('Field notes');
  const url = page.url();
  const editor = page.getByRole('textbox', { name: 'Text', exact: true });
  await editor.fill('A resilient fox carries documents.');

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search' });
  const search = dialog.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('resilien');
  const result = dialog.getByRole('link', { name: /Field notes/ });
  await expect(result.locator('mark')).toHaveText('resilient');
  await search.press('ArrowDown');
  await expect(result).toBeFocused();
  await result.press('Enter');
  await expect(page).toHaveURL(url);
  await expect(dialog).toHaveCount(0);
  await expect(editor).toHaveValue('A resilient fox carries documents.');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await search.fill('RESILIENTT');
  await expect(result.locator('mark')).toHaveText('resilient');
});
