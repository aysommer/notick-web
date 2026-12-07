import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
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
  async function sendToTrash() {
    await main.getByLabel('More folder actions').click();
    await main.getByRole('button', { name: 'Delete', exact: true }).click();
    const confirm = dialog.getByRole('button', { name: 'Delete', exact: true });
    await expect(confirm).toHaveCSS('color', 'rgb(255, 255, 255)');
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
  await expect(main.getByRole('textbox', { name: 'Note title' })).toHaveValue('Nested note');
  await page.goto('/folder/alpha');
  await sendToTrash();
  await page.goto('/trash');
  await main.getByRole('button', { name: 'Delete permanently' }).click();
  await dialog.getByRole('button', { name: 'Delete permanently' }).click();
  await page.reload();
  await expect(main.getByText('Trash is empty.')).toBeVisible();
  await page.goto('/note/nestedNote');
  await expect(main.getByText('Note not found.')).toBeVisible();
});

test('persists accents across themes and inserts a block from its plus button', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/settings');
  await expect(page.getByRole('group', { name: 'Accent color' }).getByRole('radio')).toHaveCount(4);
  const primary = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
    );
  const amber = await primary();
  await page.getByText('Violet', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'violet');
  const violet = await primary();
  expect(violet).not.toBe(amber);
  await page.getByLabel('Theme').selectOption('dark');
  expect(await primary()).not.toBe(violet);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Violet' })).toBeChecked();
  await expect(page.getByLabel('Theme')).toHaveValue('dark');

  await page.goto('/note/first');
  await page.getByRole('button', { name: 'Add block' }).click();
  await page
    .getByRole('group', { name: 'Insert block' })
    .getByRole('button', { name: 'Heading 2' })
    .click();
  const heading = page.getByRole('textbox', { name: 'Heading 2' });
  await heading.fill('Inserted heading');
  await page.reload();
  await expect(heading).toHaveValue('Inserted heading');
});

test('reimports an editable Markdown workspace outline and appends a plain Markdown note', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/settings');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Markdown' }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.md$/);
  const text = await readFile(await file.path(), 'utf8');
  expect(text).toContain('- Alpha / Nested / Nested note');

  const dialog = page.getByRole('dialog');
  async function upload(name: string, text: string) {
    await page.getByRole('button', { name: 'Import Markdown' }).click();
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

  await page.goto('/settings');
  await upload('new.md', '# Fresh note\n\n- [x] Finished');
  await dialog.getByRole('button', { name: 'Import note' }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Fresh note' })
    .click();
  await expect(page.getByRole('checkbox', { name: 'Completed' })).toBeChecked();
  await page.goto('/note/nestedNote');
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('Nested note');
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
    await page.getByLabel('Language').selectOption('ru');
    await expect(page.getByRole('button', { name: 'Выгрузить Markdown' })).toBeInViewport();
    await page.goto('/note/first');
    const main = page.getByRole('main');
    await main.getByLabel('Действия с заметкой').tap();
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
