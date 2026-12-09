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
  const trigger = page.getByRole('button', { name: 'Settings', exact: true });
  const settings = page.getByRole('dialog', { name: 'Settings' });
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

  await trigger.click();
  await expect(settings).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(settings).toHaveCount(0);
  await expect(title).toHaveValue('One');
});

test('keeps the first tag row steady and applies a color across the workspace', async ({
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
  await page.goto('/');
  await page.getByRole('button', { name: 'Manage tags' }).click();
  await page.getByRole('button', { name: 'Change color for Team' }).click();
  const recolor = page.getByRole('dialog', { name: 'Change color for Team' });
  await recolor.getByRole('radio', { name: 'Purple' }).check();
  await recolor.getByRole('button', { name: 'Save', exact: true }).click();
  for (const id of ['one', 'two']) {
    await page.goto('/note/' + id);
    await expect(chip.locator('..')).toHaveAttribute('data-tag-color', 'purple');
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
  const text = page.locator('[data-block-input]');
  await text.click({ position: { x: 5, y: 9 } });
  await expect(details).not.toHaveAttribute('open');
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
  const trash = page.getByRole('link', { name: 'Корзина' });
  await expect(trash).toHaveText('Корзина');
  expect((await trash.boundingBox())!.x).toBeLessThan(30);

  const editor = page.locator('[data-block-input]');
  await editor.fill('Edit for history');
  await page.getByRole('main').getByLabel('Действия со страницей').click();
  await page.getByRole('button', { name: 'История версий' }).click();
  const history = page.getByRole('dialog', { name: 'История версий' });
  await expect(history.getByRole('button', { name: 'Версия', exact: true })).toHaveText(
    /\d{4}, \d{2}:\d{2} · One$/,
  );
});
