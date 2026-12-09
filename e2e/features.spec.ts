import { chooseOption, openDropdown } from './dropdown';
import { expect, test } from '@playwright/test';
import type { NotickDocument } from '../src/types';

const folderFixture: NotickDocument = {
  version: 1,
  notes: {
    origin: {
      id: 'origin',
      folderId: 'branch',
      title: 'Source note',
      blocks: [],
      createdAt: 1,
      updatedAt: 1,
    },
    target: {
      id: 'target',
      folderId: 'branch',
      title: 'Linked note',
      blocks: [],
      createdAt: 1,
      updatedAt: 1,
    },
  },
  folders: {
    branch: { id: 'branch', name: 'Branch', parentId: null, createdAt: 1 },
    leaf: { id: 'leaf', name: 'Leaf', parentId: 'branch', createdAt: 1 },
  },
};

test('shows the same workspace shell before and after stored pages load', async ({ page }) => {
  await page.addInitScript((doc) => {
    localStorage.setItem('notick:doc:v1', JSON.stringify(doc));
    const release = new Promise<void>((resolve) => {
      window.addEventListener('release-notick-storage', () => resolve(), { once: true });
    });
    const nativeOpen = IDBFactory.prototype.open;
    const setSuccess = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess')!.set!;
    IDBFactory.prototype.open = function (name, version) {
      const request = nativeOpen.call(this, name, version);
      if (name === 'notick') {
        Object.defineProperty(request, 'onsuccess', {
          set(callback: (event: Event) => void) {
            setSuccess.call(
              request,
              (event: Event) => void release.then(() => callback.call(request, event)),
            );
          },
        });
      }
      return request;
    };
  }, folderFixture);

  await page.goto('/note/origin');
  const main = page.getByRole('main');
  const banner = page.getByRole('banner');
  const sidebar = page.getByRole('navigation', { name: 'Workspace' });
  await expect(banner.getByRole('link', { name: 'notick' })).toBeVisible();
  await expect(page.getByRole('complementary')).toBeVisible();
  await expect(sidebar).toBeAttached();
  await expect(banner.getByRole('button', { name: 'Search', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'New page' })).toBeDisabled();
  await expect(main).toHaveAttribute('aria-busy', 'true');
  await expect(main.getByText('Loading pages…')).toHaveCount(0);
  await expect(sidebar.getByText('No pages yet.')).toHaveCount(0);
  await expect(sidebar.getByRole('link')).toHaveCount(0);

  const firstBanner = await banner.elementHandle();
  await page.evaluate(() => window.dispatchEvent(new Event('release-notick-storage')));
  await expect(main.getByRole('textbox', { name: 'Page title' })).toHaveValue('Source note');
  await expect(banner.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  expect(await firstBanner?.evaluate((element) => element.isConnected)).toBe(true);
});

test('aligns Home and Trash headings on desktop and mobile', async ({ page }) => {
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 750 });
    await page.goto('/');
    const home = page.getByRole('heading', { name: 'Home', exact: true });
    await expect(home).toBeVisible();
    const homeBox = await home.boundingBox();
    await page.goto('/trash');
    const trash = page.getByRole('heading', { name: 'Trash', exact: true });
    await expect(trash).toBeVisible();
    const trashBox = await trash.boundingBox();
    expect(trashBox?.x).toBe(homeBox?.x);
    expect(trashBox?.y).toBe(homeBox?.y);
    expect(trashBox?.height).toBe(homeBox?.height);
  }
});

test('preserves the legacy hierarchy depth limit when moving a subtree', async ({ page }) => {
  const folders = { ...folderFixture.folders };
  let parentId = null as string | null;
  for (let level = 1; level <= 10; level++) {
    const id = 'depth-' + level;
    folders[id] = { id, name: 'Depth ' + level, parentId, createdAt: 1 };
    parentId = id;
  }
  await page.addInitScript(
    (doc) => {
      localStorage.setItem('notick:doc:v1', JSON.stringify(doc));
    },
    { ...folderFixture, folders },
  );
  await page.goto('/folder/depth-10');
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'New subpage' })).toBeEnabled();
  await page.goto('/folder/branch');
  await main.getByLabel('More page actions').click();
  await main.getByRole('button', { name: 'Move' }).click();
  const destination = await openDropdown(page.getByRole('dialog'), 'Destination');
  await expect(destination.locator('[role=option][data-value="depth-8"]')).toHaveCount(1);
  await expect(destination.locator('[role=option][data-value="depth-9"]')).toHaveCount(0);
  await expect(destination.locator('[role=option][data-value="leaf"]')).toHaveCount(0);
  await destination.locator('[role=option][data-value=depth-8]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Move' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/folder/leaf');
  await expect(main.getByRole('button', { name: 'New subpage' })).toBeEnabled();
});

test('inserts internal folder and note links and copies an item URL', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript((doc) => {
    localStorage.setItem('notick:doc:v1', JSON.stringify(doc));
  }, folderFixture);
  await page.goto('/note/origin');
  const main = page.getByRole('main');
  const text = main.getByRole('textbox', { name: 'Text', exact: true });
  const dialog = page.getByRole('dialog');
  for (const [id, label] of [
    ['folder:leaf', 'Leaf'],
    ['note:target', 'Linked note'],
  ]) {
    await text.last().fill('/link');
    await text.last().press('Enter');
    await chooseOption(dialog, 'Choose a page', id);
    await dialog.getByRole('button', { name: 'Insert link' }).click();
    await expect(main.getByRole('link', { name: label })).toBeVisible();
  }

  await page.reload();
  await main.getByRole('link', { name: 'Leaf' }).click();
  await expect(page).toHaveURL(/\/folder\/leaf$/);
  await main.getByLabel('More page actions').click();
  await main.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  await page.goto('/note/origin');
  await main.getByRole('link', { name: 'Linked note' }).click();
  await expect(page).toHaveURL(/\/note\/target$/);
});

test('persists Russian UI and the dark theme from Settings', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Workspace menu', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Language' })).toHaveText('English');
  await expect(page.getByRole('button', { name: 'Theme' })).toHaveText('Light');
  await chooseOption(page, 'Theme', 'dark');
  await chooseOption(page, 'Language', 'ru');
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'notick-dark');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Тема', exact: true })).toHaveText('Тёмная');
  await expect(page.getByRole('button', { name: 'Язык', exact: true })).toHaveText('Русский');
  await expect(page.getByRole('button', { name: 'Выгрузить' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.getByRole('button', { name: 'Поиск', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Поиск по страницам' })).toBeFocused();
});

test('rounds the workspace corner only beside an open desktop sidebar', async ({ page }) => {
  await page.goto('/');
  const workspace = page.getByRole('main');
  const close = page.getByRole('button', { name: 'Collapse sidebar' });
  await expect(close).toBeVisible();
  await expect(workspace).not.toHaveCSS('border-top-left-radius', '0px');
  await close.click();
  await expect(workspace).toHaveCSS('border-top-left-radius', '0px');
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(workspace).not.toHaveCSS('border-top-left-radius', '0px');
});

test.describe('mobile workspace', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('has large controls and closes the note list after tapping outside', async ({ page }) => {
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Expand sidebar' });
    await expect(open).toBeVisible();
    await expect(page.getByRole('main')).toHaveCSS('border-top-left-radius', '0px');
    expect((await open.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await open.tap();
    await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    await page.touchscreen.tap(370, 140);
    await expect(page.getByRole('navigation', { name: 'Workspace' })).toHaveCount(0);
    await expect(open).toBeVisible();

    await page.getByRole('button', { name: 'Search', exact: true }).tap();
    const search = page.getByRole('dialog', { name: 'Search' });
    await expect(search).toBeVisible();
    const bar = await search.getByRole('searchbox').boundingBox();
    expect(bar?.height).toBeGreaterThanOrEqual(44);
    await search.getByRole('button', { name: 'Close search' }).tap();

    await open.tap();
    await page.getByRole('button', { name: 'Workspace menu', exact: true }).tap();
    await page.getByRole('button', { name: 'Settings', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Export' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
});
