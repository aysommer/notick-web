import { expect, test, type Page } from '@playwright/test';
import { chooseOption, openDropdown } from './dropdown';

async function seed(page: Page, russian = false) {
  await page.addInitScript((localized) => {
    const makeNote = (id: string, title: string) => ({
      id,
      title,
      folderId: null,
      createdAt: 1796819400000,
      updatedAt: 1796819400000,
      blocks: [],
    });
    localStorage.setItem(
      'notick:doc:v1',
      JSON.stringify({
        version: 1,
        folders: {},
        notes: { one: makeNote('one', 'One'), two: makeNote('two', 'Two') },
      }),
    );
    if (localized) {
      localStorage.setItem('notick:language', 'ru');
      localStorage.setItem('notick:font-size', 'largest');
    }
  }, russian);
}

test('opens Settings over the current editor and restores it when the dialog closes', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/note/one');
  const title = page.getByRole('textbox', { name: 'Page title' });
  await expect(title).toHaveValue('One');
  const menu = page.getByRole('button', { name: 'Workspace menu', exact: true });
  const trigger = page
    .getByRole('complementary')
    .getByRole('button', { name: 'Settings', exact: true });
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Settings', exact: true }),
  ).toHaveCount(0);
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await menu.click();
  await trigger.click();
  await expect(settings).toBeVisible();
  const field = settings.getByRole('button', { name: 'Font size', exact: true });
  await expect(field).toHaveText('Default');
  const options = await openDropdown(settings, 'Font size');
  expect((await options.boundingBox())!.y).toBeGreaterThanOrEqual(
    (await field.boundingBox())!.y + (await field.boundingBox())!.height,
  );
  await options.getByRole('option', { name: 'Larger', exact: true }).click();
  await expect(page.locator('html')).toHaveCSS('font-size', '18px');
  await page.reload();
  await expect(field).toHaveText('Larger');
  await chooseOption(settings, 'Font size', 'largest');
  await expect(page.locator('html')).toHaveCSS('font-size', '20px');
  await page.keyboard.press('Escape');
  await expect(title).toHaveValue('One');
  await expect(page).toHaveURL(/\/note\/one$/);

  await menu.click();
  await trigger.click();
  await expect(settings).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(settings).toHaveCount(0);
  await expect(title).toHaveValue('One');
});

test('keeps the tag row steady and saves an existing tag’s name and color across pages', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/note/one');
  const blocks = page.getByRole('textbox', { name: 'Text', exact: true });
  await expect(blocks).toBeVisible();
  const before = (await blocks.boundingBox())!.y;
  const add = page.getByRole('button', { name: 'Add tag', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Add tag' });
  await add.click();
  const input = dialog.getByRole('textbox', { name: 'Tag name' });
  await expect(input).toHaveAttribute('placeholder', 'Name');
  await expect(input).toHaveCSS('outline-offset', '-2px');
  await input.fill('Team');
  await dialog.getByRole('radio', { name: 'Blue' }).check();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  const chip = page
    .getByRole('group', { name: 'Page tags' })
    .getByRole('button', { name: 'Team', exact: true });
  await expect(chip.locator('..')).toHaveAttribute('data-tag-color', 'blue');
  expect((await blocks.boundingBox())!.y).toBe(before);
  expect((await add.boundingBox())!.height).toBe((await chip.boundingBox())!.height);

  await page.goto('/note/two');
  await add.click();
  await chooseOption(dialog, 'Existing tags', 'Team');
  await expect(dialog.getByRole('radio', { name: 'Blue' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(chip.locator('..')).toHaveAttribute('data-tag-color', 'blue');
  await page.getByRole('button', { name: 'Edit tag Team' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit tag Team' });
  await expect(edit.getByLabel('Tag name')).toHaveValue('Team');
  await expect(edit.getByRole('radio', { name: 'Blue' })).toBeChecked();
  await edit.getByLabel('Tag name').fill('Studio');
  await edit.getByRole('radio', { name: 'Purple' }).check();
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);
  for (const id of ['one', 'two']) {
    await page.goto('/note/' + id);
    const updated = page
      .getByRole('group', { name: 'Page tags' })
      .getByRole('button', { name: 'Studio', exact: true });
    await expect(updated.locator('..')).toHaveAttribute('data-tag-color', 'purple');
    await expect(chip).toHaveCount(0);
  }
});

test('keeps long Russian block labels on one line and dismisses page actions outside', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await seed(page, true);
  await page.goto('/note/one');
  const action = page.getByRole('main').getByLabel('Действия со страницей');
  await action.click();
  const details = action.locator('..');
  await expect(details).toHaveAttribute('open', '');
  const editor = page.getByRole('main');
  const bounds = (await editor.boundingBox())!;
  // The menu can cover the first block on narrow screens.
  await editor.click({ position: { x: 8, y: bounds.height - 16 } });
  await expect(details).not.toHaveAttribute('open');
  const text = page.locator('[data-block-input]');
  await text.fill('/');
  const commands = page.getByRole('group', { name: 'Вставить блок' });
  await page.setViewportSize({ width: 320, height: 760 });
  for (const label of ['Маркированный список', 'Нумерованный список', 'Сворачиваемый список']) {
    const item = commands.getByRole('button', { name: label }).locator('span');
    await expect(item).toBeAttached();
    const fits = await item.evaluate((element) => element.scrollWidth <= element.clientWidth);
    expect(fits, label).toBe(true);
  }
});

test('matches the sidebar row height and uses the same Russian date format for history', async ({
  page,
}) => {
  await seed(page, true);
  await page.goto('/note/one');
  const row = page
    .getByRole('navigation', { name: 'Рабочая область' })
    .getByRole('link', { name: 'One' });
  await row.hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip.locator('time')).toHaveText(/2026, \d{2}:\d{2}$/);
  expect((await tooltip.boundingBox())!.height).toBe((await row.boundingBox())!.height);
  const editor = page.locator('[data-block-input]');
  await editor.fill('Edit for history');
  await page.getByRole('main').getByLabel('Действия со страницей').click();
  await page.getByRole('button', { name: 'История версий' }).click();
  const history = page.getByRole('dialog', { name: 'История версий' });
  await expect(history.getByRole('button', { name: 'Версия', exact: true })).toHaveText(
    /\d{4}, \d{2}:\d{2} · One$/,
  );
});

test('keeps Trash in the workspace menu when the page list grows', async ({ browser, baseURL }) => {
  for (const count of [2, 140]) {
    const page = await browser.newPage({ baseURL, viewport: { width: 1100, height: 720 } });
    try {
      await page.addInitScript((total) => {
        const notes = Object.fromEntries(
          Array.from({ length: total }, (_, index) => {
            const id = 'page-' + index;
            return [
              id,
              {
                id,
                title: 'Page ' + index,
                order: index,
                folderId: null,
                blocks: [],
                createdAt: 1,
                updatedAt: 1,
              },
            ];
          }),
        );
        localStorage.setItem('notick:doc:v1', JSON.stringify({ version: 1, folders: {}, notes }));
      }, count);
      await page.goto('/');
      const list = page.getByRole('navigation', { name: 'Workspace' });
      await expect(list.getByRole('link', { name: 'Page 0', exact: true })).toBeVisible();
      const menu = page.getByRole('button', { name: 'Workspace menu', exact: true });
      const trash = page.getByRole('link', { name: 'Trash', exact: true });
      const initial = (await menu.boundingBox())!;
      const sidebar = (await page.getByRole('complementary').boundingBox())!;
      expect(sidebar.y + sidebar.height - (initial.y + initial.height)).toBeLessThan(20);
      await expect(trash).toHaveCount(0);
      if (count > 2) {
        await list.evaluate((element) => {
          element.scrollTop = element.scrollHeight;
        });
        await expect(list.getByRole('link', { name: 'Page 139', exact: true })).toBeInViewport();
        expect((await menu.boundingBox())!.y).toBe(initial.y);
      }
      await menu.press('Enter');
      await expect(trash).toBeVisible();
      expect((await trash.boundingBox())!.y).toBeLessThan(initial.y);
      await page.keyboard.press('Escape');
      await expect(trash).toHaveCount(0);
      await expect(menu).toBeFocused();
      await menu.click();
      await trash.click();
      await expect(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
    } finally {
      await page.close();
    }
  }
});
