import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { chooseOption, openDropdown } from './dropdown';
import { expect, test, type Page } from '@playwright/test';
import type { NotickDocument } from '../src/types';

const fixture: NotickDocument = {
  version: 1,
  folders: {
    alpha: { id: 'alpha', name: 'Alpha', parentId: null, createdAt: 1 },
    beta: { id: 'beta', name: 'Beta', parentId: null, createdAt: 1 },
    nested: { id: 'nested', name: 'Nested', parentId: 'alpha', createdAt: 1 },
  },
  notes: {
    first: {
      id: 'first',
      title: 'First note',
      folderId: null,
      blocks: [],
      createdAt: 1,
      updatedAt: 1,
    },
    second: {
      id: 'second',
      title: 'Second note',
      folderId: null,
      blocks: [],
      createdAt: 1,
      updatedAt: 1,
    },
    nestedNote: {
      id: 'nestedNote',
      title: 'Nested note',
      folderId: 'nested',
      createdAt: 1,
      updatedAt: 1,
      blocks: [{ id: 'text', type: 'paragraph', text: 'From the nested note' }],
    },
  },
};

async function seed(page: Page) {
  await page.addInitScript((doc) => {
    localStorage.setItem('notick:doc:v1', JSON.stringify(doc));
  }, fixture);
}

test('reorders and moves items via sidebar drag and drop', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  const first = nav.getByRole('link', { name: 'First note' });
  const second = nav.getByRole('link', { name: 'Second note' });
  await second.dragTo(first, { targetPosition: { x: 45, y: 5 } });
  await expect(nav.getByRole('link', { name: /^(First|Second) note$/ })).toHaveText([
    /Second note/,
    /First note/,
  ]);
  await first.dragTo(nav.getByRole('link', { name: 'Alpha' }));
  await page.goto('/folder/alpha');
  await expect(page.getByRole('main').getByRole('link', { name: 'First note' })).toBeVisible();

  await nav.getByRole('link', { name: 'Alpha' }).dragTo(nav.getByRole('link', { name: 'Beta' }));
  await page.goto('/folder/beta');
  await expect(page.getByRole('main').getByRole('link', { name: 'Alpha' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('main').getByRole('link', { name: 'Alpha' })).toBeVisible();
});

test('recovers a folder subtree from Trash and permanently removes it on confirmation', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/folder/alpha');
  const main = page.getByRole('main');
  const dialog = page.getByRole('dialog');
  async function openDeleteDialog() {
    await main.getByLabel('More page actions').click();
    await main.getByRole('button', { name: 'Delete', exact: true }).click();
  }
  await openDeleteDialog();
  await dialog.getByRole('heading', { name: 'Delete page' }).click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/folder\/alpha$/);

  async function sendToTrash() {
    await openDeleteDialog();
    const confirm = dialog.getByRole('button', { name: 'Delete', exact: true });
    await expect(confirm).toHaveCSS('color', 'oklch(1 0 0)');
    await confirm.click();
    await expect(page).not.toHaveURL(/\/folder\/alpha$/);
  }
  await sendToTrash();
  await page.goto('/trash');
  await expect(main.getByText('Alpha')).toBeVisible();
  await page.reload();
  await main.getByRole('button', { name: 'Restore' }).click();
  await expect(main.getByText('Trash is empty.')).toBeVisible();
  await page.goto('/note/nestedNote');
  await expect(main.getByRole('textbox', { name: 'Page title' })).toHaveValue('Nested note');
  await page.goto('/folder/alpha');
  await sendToTrash();
  await page.goto('/trash');
  await main.getByRole('button', { name: 'Delete permanently' }).click();
  await dialog.getByRole('button', { name: 'Delete permanently' }).click();
  await page.reload();
  await expect(main.getByText('Trash is empty.')).toBeVisible();
  await page.goto('/note/nestedNote');
  await expect(main.getByText('Page not found.')).toBeVisible();
});

test('uses monochrome themes and reveals editor controls on the hovered block', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/settings');
  await expect(page.getByRole('group', { name: 'Accent color' })).toHaveCount(0);
  const primary = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
    );
  const light = await primary();
  expect(light).toMatch(/^oklch\([\d.]+% 0 0\)$/);
  await chooseOption(page, 'Theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'notick-dark');
  const dark = await primary();
  expect(dark).toMatch(/^oklch\([\d.]+% 0 0\)$/);
  expect(dark).not.toBe(light);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Theme', exact: true })).toHaveText('Dark');

  await page.goto('/note/first');
  const block = page.locator('[data-block-id]');
  const plus = block.getByRole('button', { name: 'Add block' });
  const grip = block.getByRole('button', { name: 'Block actions' });
  await expect(plus).toHaveCSS('opacity', '0');
  await expect(grip).toHaveCSS('opacity', '0');
  const text = block.getByRole('textbox');
  await text.fill('Keep this text');
  await text.hover();
  await expect(plus).toHaveCSS('opacity', '1');
  await expect(grip).toHaveCSS('opacity', '1');
  await plus.click();
  await page
    .getByRole('group', { name: 'Insert block' })
    .getByRole('button', { name: 'Heading 2' })
    .click();
  const heading = page.getByRole('textbox', { name: 'Heading 2' });
  await expect(text.first()).toHaveValue('Keep this text');
  await heading.fill('Inserted heading');
  await page.reload();
  await expect(heading).toHaveValue('Inserted heading');
});

test('shows the last edit time when hovering a page in the sidebar', async ({ page }) => {
  await seed(page);
  await page.goto('/note/first');
  const sidebar = page.getByRole('navigation', { name: 'Workspace' });
  const row = sidebar.getByRole('link', { name: 'First note' });
  await row.hover();
  const details = page.getByRole('tooltip');
  await expect(details).toContainText('Last edited');
  await expect(details.locator('time')).toHaveAttribute('datetime', new Date(1).toISOString());

  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Edited page');
  await row.hover();
  await expect(details.locator('time')).not.toHaveAttribute('datetime', new Date(1).toISOString());

  await sidebar.getByRole('link', { name: 'Alpha' }).hover();
  await expect(details).toContainText('Created');
  await page.getByRole('textbox', { name: 'Text', exact: true }).hover();
  await expect(details).toHaveCount(0);

  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'page');
  await expect(row).toHaveCSS('outline-style', 'none');
  await row.press('ArrowDown');
  const nextRow = sidebar.getByRole('link', { name: 'Second note' });
  await expect(nextRow).toBeFocused();
  await expect(nextRow).toHaveCSS('outline-style', 'solid');
  await expect(nextRow).toHaveCSS('outline-width', '1px');
});

test('reimports an editable Markdown workspace outline and appends a plain Markdown note', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/note/nestedNote');
  await page.getByRole('button', { name: 'Add tag' }).click();
  const tagDialog = page.getByRole('dialog', { name: 'Add tag' });
  await tagDialog.getByLabel('Tag name').fill('Markdown tag');
  await tagDialog.getByRole('radio', { name: 'Green' }).check();
  await tagDialog.getByRole('button', { name: 'Add', exact: true }).click();
  await page.goto('/settings');
  const downloaded = page.waitForEvent('download');
  await chooseOption(page, 'Export', 'markdown');
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.md$/);
  const text = await readFile(await file.path(), 'utf8');
  expect(text).toContain('- Alpha / Nested / Nested note');

  const dialog = page.getByRole('dialog', { name: 'Import Markdown' });
  async function upload(name: string, text: string) {
    await chooseOption(page, 'Import', 'markdown');
    await dialog.getByLabel('Import Markdown').setInputFiles({
      name,
      mimeType: 'text/markdown',
      buffer: Buffer.from(text),
    });
  }
  await upload('damaged.md', text.replace(/^<!-- notick-note:.* -->$/m, ''));
  await expect(dialog.getByRole('alert')).toContainText('Invalid Notick Markdown workspace.');
  await expect(dialog.getByRole('button', { name: 'Replace workspace' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await upload('workspace.md', text.replace('From the nested note', 'Edited in Markdown'));
  await dialog.getByRole('button', { name: 'Replace workspace' }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/folder/alpha');
  await page.getByRole('main').getByRole('link', { name: 'Nested', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: 'Nested note' }).click();
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue(
    'Edited in Markdown',
  );
  const chip = page.getByRole('button', { name: 'Markdown tag', exact: true });
  await expect(chip).toBeVisible();
  await expect(chip.locator('..')).toHaveAttribute('data-tag-color', 'green');

  await page.goto('/settings');
  await upload('new.md', '# Fresh note\n\n- [x] Finished');
  await dialog.getByRole('button', { name: 'Import page' }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Close', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Fresh note' })
    .click();
  await expect(page.getByRole('checkbox', { name: 'Completed' })).toBeChecked();
  await page.goto('/note/nestedNote');
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Nested note');
});

test.describe('compact layout', () => {
  test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });

  test('moves a note by touch and fits the action menu on a narrow phone', async ({
    page,
    context,
  }) => {
    await seed(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Expand sidebar' }).tap();
    const source = page.locator('[data-item-id="first"] .notick-sidebar-grip');
    const target = page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Alpha' });
    const from = (await source.boundingBox())!;
    const to = (await target.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: from.x + from.width / 2, y: from.y + from.height / 2 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: to.x + to.width / 2, y: to.y + to.height / 2 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.goto('/folder/alpha');
    await expect(page.getByRole('main').getByRole('link', { name: 'First note' })).toBeVisible();

    await page.goto('/settings');
    await chooseOption(page, 'Language', 'ru');
    await expect(page.getByRole('button', { name: 'Выгрузить' })).toBeInViewport();
    await page.goto('/note/first');
    const main = page.getByRole('main');
    await main.getByLabel('Действия со страницей').tap();
    for (const action of [
      'Переименовать',
      'Переместить',
      'Значок',
      'Скопировать ссылку',
      'Удалить',
    ]) {
      const button = main.getByRole('button', { name: action, exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect(button.locator('svg')).toHaveCount(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
});

for (const mobile of [false, true]) {
  test.describe(mobile ? 'mobile checklist layout' : 'desktop checklist layout', () => {
    if (mobile) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('aligns the checkbox to the first line at the same size as the text', async ({ page }) => {
      const doc = structuredClone(fixture);
      doc.notes.first.blocks = [
        { id: 'plain', type: 'paragraph', text: 'Plain text' },
        { id: 'single', type: 'toDoList', text: 'Single line' },
        { id: 'multi', type: 'toDoList', text: 'First line\nSecond line' },
      ];
      await page.addInitScript((workspace) => {
        localStorage.setItem('notick:doc:v1', JSON.stringify(workspace));
      }, doc);

      await page.goto('/note/first');
      const boxes = page.getByRole('checkbox', { name: 'Completed' });
      await expect(boxes).toHaveCount(2);
      const tasks = page.getByRole('textbox', { name: 'To-do list' });
      const plain = page.getByRole('textbox', { name: 'Text', exact: true });
      const inset = await plain.evaluate(
        (field) =>
          field.getBoundingClientRect().top -
          field.closest('[data-block-id]')!.getBoundingClientRect().top,
      );

      for (let index = 0; index < 2; index++) {
        const checkbox = (await boxes.nth(index).boundingBox())!;
        const text = await tasks.nth(index).evaluate((field) => {
          const { fontSize, lineHeight, paddingTop } = getComputedStyle(field);
          const top = field.getBoundingClientRect().top;
          return {
            fontSize: parseFloat(fontSize),
            center: top + parseFloat(paddingTop) + parseFloat(lineHeight) / 2,
            inset: top - field.closest('[data-block-id]')!.getBoundingClientRect().top,
          };
        });
        expect(checkbox.width).toBeCloseTo(text.fontSize, 0);
        expect(checkbox.height).toBeCloseTo(text.fontSize, 0);
        expect(checkbox.y + checkbox.height / 2).toBeCloseTo(text.center, 0);
        expect(text.inset).toBeCloseTo(inset, 0);
      }

      if (mobile) {
        const target = boxes.first().locator('..');
        const bounds = (await target.boundingBox())!;
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        await target.tap({ position: { x: 2, y: 2 } });
        await expect(boxes.first()).toBeChecked();
      }
    });
  });
}

for (const mobile of [false, true]) {
  test.describe(mobile ? 'mobile editor controls' : 'desktop editor controls', () => {
    if (mobile) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('centers plus buttons on heading lines and expands text without internal scrollbars', async ({
      page,
    }) => {
      const doc = structuredClone(fixture);
      doc.notes.first.blocks = [
        { id: 'plain', type: 'paragraph', text: 'Short text' },
        {
          id: 'long',
          type: 'paragraph',
          text: Array(50).fill('Wrapped text or a verylongwordwithoutspaces'.repeat(4)).join('\n'),
        },
        ...(['heading1', 'heading2', 'heading3', 'heading4'] as const).map((type) => ({
          id: type,
          type,
          text: '',
        })),
      ];
      await page.addInitScript((workspace) => {
        localStorage.setItem('notick:doc:v1', JSON.stringify(workspace));
      }, doc);
      await page.goto('/note/first');

      const headings = page.getByRole('textbox', { name: /^Heading [1-4]$/ });
      await expect(headings).toHaveCount(4);
      for (let index = 0; index < 4; index++) {
        const heading = headings.nth(index);
        await heading.scrollIntoViewIfNeeded();
        const layout = await heading.evaluate((field) => {
          const button = field
            .closest('[data-block-id]')!
            .querySelector('button')!
            .getBoundingClientRect();
          const lineHeight = parseFloat(getComputedStyle(field).lineHeight);
          return {
            buttonCenter: button.y + button.height / 2,
            textCenter: field.getBoundingClientRect().y + lineHeight / 2,
          };
        });
        expect(layout.buttonCenter).toBeCloseTo(layout.textCenter, 0);
      }

      const titleX = (await page.getByRole('textbox', { name: 'Page title' }).boundingBox())!.x;
      expect((await headings.first().boundingBox())!.x).toBeCloseTo(titleX, 0);
      const paragraphs = page.getByRole('textbox', { name: 'Text', exact: true });
      const heights: number[] = [];
      for (const field of await paragraphs.all()) {
        await expect(field).toHaveCSS('overflow', 'hidden');
        const size = await field.evaluate((element) => ({
          height: element.clientHeight,
          scrollHeight: element.scrollHeight,
          width: element.clientWidth,
          scrollWidth: element.scrollWidth,
        }));
        expect(size.scrollHeight).toBeLessThanOrEqual(size.height + 1);
        expect(size.scrollWidth).toBeLessThanOrEqual(size.width + 1);
        heights.push(size.height);
      }
      expect(heights[1]).toBeGreaterThan(heights[0]);
      const editorScrolled = await headings.last().evaluate((field) => {
        let parent = field.parentElement;
        while (parent && getComputedStyle(parent).overflowY !== 'auto')
          parent = parent.parentElement;
        return Boolean(parent && parent.scrollTop > 0);
      });
      expect(editorScrolled).toBe(true);
    });
  });
}

test('opens shared note and block actions from the sidebar and editor', async ({ page }) => {
  const doc = structuredClone(fixture);
  doc.notes.first.blocks = [
    { id: 'one', type: 'paragraph', text: 'First block' },
    { id: 'two', type: 'paragraph', text: 'Second block' },
  ];
  await page.addInitScript((workspace) => {
    localStorage.setItem('notick:doc:v1', JSON.stringify(workspace));
  }, doc);
  await page.goto('/note/first');
  const sidebar = page.getByRole('navigation', { name: 'Workspace' });
  await sidebar.getByRole('link', { name: 'Second note' }).click({ button: 'right' });
  const menu = page.getByRole('menu');
  await menu.getByRole('menuitem', { name: 'Rename' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Page title').fill('Renamed from the sidebar');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(sidebar.getByRole('link', { name: 'Renamed from the sidebar' })).toBeVisible();
  await expect(page).toHaveURL(/\/note\/first$/);

  const first = page.getByRole('textbox', { name: 'Text', exact: true }).first();
  await first.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Move down' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(first).toBeFocused();
  await first.press('Shift+F10');
  await menu.getByRole('menuitem', { name: 'Move down' }).click();
  await expect(first).toHaveValue('Second block');
});

test('opens contextual actions in a folder and restores its note from Trash', async ({ page }) => {
  await seed(page);
  await page.goto('/folder/nested');
  const main = page.getByRole('main');
  const note = main.getByRole('link', { name: 'Nested note' });
  await note.click({ button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(note).toHaveCount(0);
  await expect(page).toHaveURL(/\/folder\/nested$/);
  await page.goto('/trash');
  await main.getByText('Nested note', { exact: true }).click({ button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: 'Restore' }).click();
  await expect(main.getByText('Trash is empty.')).toBeVisible();
  await page.goto('/folder/nested');
  await expect(note).toBeVisible();
});

test('opens actions from search and settings while keeping the dark palette neutral', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/settings');
  await chooseOption(page, 'Theme', 'dark');
  const baseColor = await page
    .locator('html')
    .evaluate((element) => getComputedStyle(element).getPropertyValue('--color-base-100').trim());
  expect(baseColor).toBe('oklch(21% 0 0)');

  const formats = await openDropdown(page, 'Export');
  await expect(formats.getByRole('option', { name: 'Markdown' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Search' });
  await search.getByRole('searchbox').fill('Nested note');
  await search.getByRole('link', { name: /^Nested note/ }).click({ button: 'right' });
  await search.getByRole('menu').getByRole('menuitem', { name: 'Rename' }).click();

  const rename = page.getByRole('dialog', { name: 'Rename page' });
  await rename.getByLabel('Page title').fill('Nested note renamed');
  await rename.getByRole('button', { name: 'Save' }).click();
  await expect(search.getByRole('link', { name: /^Nested note renamed/ })).toBeVisible();
});
