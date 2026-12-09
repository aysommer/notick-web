import { openDropdown } from './dropdown';
import { expect, test } from '@playwright/test';
import type { NotickDocument } from '../src/types';

const document: NotickDocument = {
  version: 1,
  notes: {
    first: {
      id: 'first',
      folderId: null,
      title: 'First',
      createdAt: 1,
      updatedAt: 1,
      blocks: [{ id: 'body-1', type: 'paragraph', text: 'Original first page' }],
    },
    second: {
      id: 'second',
      folderId: null,
      title: 'Second',
      createdAt: 1,
      updatedAt: 1,
      blocks: [{ id: 'body-2', type: 'heading1', text: 'Original second page' }],
    },
  },
  folders: {},
};

test('migrates the previous IndexedDB layout and reads and writes page bodies individually', async ({
  page,
}) => {
  await page.route('**/storage-fixture', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' }),
  );
  await page.goto('/storage-fixture');
  await page.evaluate(
    (doc) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('notick', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('workspace');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('workspace', 'readwrite');
          tx.objectStore('workspace').put({ revision: 'v1-revision', doc }, 'document');
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    document,
  );

  await page.goto('/');
  await expect(
    page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Second' }),
  ).toBeVisible();

  await page.addInitScript(() => {
    const operations: string[] = [];
    Object.defineProperty(window, 'bodyOperations', { value: operations });
    const get = IDBObjectStore.prototype.get;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === 'pageBodies' && this.transaction.mode === 'readonly')
        operations.push('read:' + (key as IDBValidKey[])[1]);
      return get.call(this, key);
    };
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'pageBodies') operations.push('write:' + (key as IDBValidKey[])[1]);
      return put.call(this, value, key);
    };
  });
  const calls = () =>
    page.evaluate(() => (window as unknown as { bodyOperations: string[] }).bodyOperations);
  await page.reload();
  await expect(
    page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Second' }),
  ).toBeVisible();
  expect(await calls()).toEqual([]);
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'First' })
    .click();
  const body = page.getByRole('textbox', { name: 'Text', exact: true });
  await expect(body).toHaveValue('Original first page');
  await body.fill('Updated first page');
  await expect.poll(calls).toEqual(['read:first', 'write:first']);

  await page.reload();
  await expect(body).toHaveValue('Updated first page');
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Second' })
    .click();
  await expect(page.getByRole('textbox', { name: 'Heading 1', exact: true })).toHaveValue(
    'Original second page',
  );
  expect(await calls()).toEqual(['read:first', 'read:second']);
});

test('keeps page versions across reload and preserves the current content when restoring', async ({
  page,
}) => {
  await page.addInitScript(
    (doc) => localStorage.setItem('notick:doc:v1', JSON.stringify(doc)),
    document,
  );
  await page.goto('/note/first');
  const body = page.getByRole('textbox', { name: 'Text', exact: true });
  await expect(body).toHaveValue('Original first page');
  await body.fill('New revision');
  await page.reload();
  await expect(body).toHaveValue('New revision');

  const openHistory = async () => {
    const main = page.getByRole('main');
    await main.getByLabel('More page actions').click();
    await main.getByRole('button', { name: 'Version history', exact: true }).click();
    return page.getByRole('dialog', { name: 'Version history' });
  };

  let history = await openHistory();
  await expect(history.getByText('Original first page')).toBeVisible();
  await history.getByRole('button', { name: 'Restore version' }).click();
  await expect(history).toHaveCount(0);
  await expect(body).toHaveValue('Original first page');
  await page.reload();
  await expect(body).toHaveValue('Original first page');
  history = await openHistory();
  await expect(history.getByText('New revision')).toBeVisible();
  const versions = await openDropdown(history, 'Version');
  await expect(versions.getByRole('option')).toHaveCount(2);
});
