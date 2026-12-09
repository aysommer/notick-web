import { expect, test, type Page } from '@playwright/test';
import type { NotickDocument } from '../src/types';

const fixture: NotickDocument = {
  version: 1,
  notes: {
    origin: {
      id: 'origin',
      folderId: null,
      title: 'Meeting',
      icon: '📌',
      favorite: true,
      tags: ['Work'],
      blocks: [
        { id: 'intro', type: 'heading1', text: 'Overview' },
        { id: 'toggle', type: 'toggleList', text: 'Details', children: ['decisions'] },
        { id: 'decisions', type: 'heading2', text: 'Decisions' },
        { id: 'reference', type: 'link', text: 'Reference', target: { kind: 'note', id: 'child' } },
      ],
      createdAt: 1,
      updatedAt: 1,
    },
    child: {
      id: 'child',
      folderId: 'origin',
      title: 'Reference',
      blocks: [],
      createdAt: 1,
      updatedAt: 1,
    },
  },
  folders: {},
};

async function openMeeting(page: Page) {
  await page.addInitScript((doc) => {
    localStorage.setItem('notick:doc:v1', JSON.stringify(doc));
  }, fixture);
  await page.goto('/note/origin');
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Meeting');
}

async function action(page: Page, name: string) {
  const main = page.getByRole('main');
  await main.getByLabel('More page actions').click();
  await main.getByRole('button', { name, exact: true }).click();
}

test('duplicates a page and creates independent pages from a persisted template', async ({
  page,
}) => {
  await openMeeting(page);
  const title = page.getByRole('textbox', { name: 'Page title' });
  await action(page, 'Save as template');
  const save = page.getByRole('dialog', { name: 'Save as template' });
  await save.getByLabel('Template name').fill('Meeting template');
  await save.getByRole('button', { name: 'Save', exact: true }).click();

  const heading = page.getByRole('textbox', { name: 'Heading 2', exact: true });
  await heading.fill('Revised decisions');
  await action(page, 'Duplicate page');
  await expect(title).toHaveValue('Copy of Meeting');
  await expect(heading).toHaveValue('Revised decisions');
  const copyBlocks = await page
    .locator('[data-block-id]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-block-id')));
  expect(copyBlocks).toHaveLength(4);
  expect(
    copyBlocks.every((id) => !fixture.notes.origin.blocks.some((block) => block.id === id)),
  ).toBe(true);
  const favorites = page.getByRole('navigation', { name: 'Favorites' });
  await expect(favorites.getByRole('link')).toHaveCount(1);
  await expect(favorites.getByRole('link', { name: 'Meeting' })).toBeVisible();
  const copyToggle = page.locator('[data-block-type="toggleList"]');
  await copyToggle.getByRole('button', { name: 'Toggle nested blocks' }).click();
  await expect(heading).toHaveCount(0);
  await copyToggle.getByRole('button', { name: 'Toggle nested blocks' }).click();
  await expect(heading).toHaveValue('Revised decisions');
  await expect(page.getByRole('main').getByRole('link', { name: 'Reference' })).toHaveAttribute(
    'href',
    '/note/child',
  );

  await page.reload();
  await expect(title).toHaveValue('Copy of Meeting');
  const templateButton = page.getByRole('button', { name: 'Create from template' });
  await templateButton.click();
  const chooser = page.getByRole('dialog', { name: 'Create from template' });
  await expect(chooser.getByRole('button', { name: 'Template', exact: true })).toHaveText(
    'Meeting template',
  );
  await chooser.getByRole('button', { name: 'Create page' }).click();
  await expect(title).toHaveValue('Meeting template');
  await expect(heading).toHaveValue('Decisions');
  await expect(
    page
      .getByRole('group', { name: 'Page tags' })
      .getByRole('button', { name: 'Work', exact: true }),
  ).toBeVisible();

  await templateButton.click();
  await chooser.getByRole('button', { name: 'Delete template' }).click();
  await page
    .getByRole('dialog', { name: 'Delete template' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(templateButton).toHaveCount(0);
  await expect(heading).toHaveValue('Decisions');
});

test('updates the outline on input and resolves links to nested blocks', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openMeeting(page);
  const heading = page.getByRole('textbox', { name: 'Heading 2', exact: true });
  const outline = page.getByRole('navigation', { name: 'On this page' });
  await heading.fill('Updated decisions');
  await expect(outline.getByRole('link', { name: 'Updated decisions' })).toBeVisible();
  const toggle = page.locator('[data-block-id="toggle"]');
  await toggle.getByRole('button', { name: 'Toggle nested blocks' }).click();
  await expect(heading).toHaveCount(0);
  await outline.getByRole('link', { name: 'Updated decisions' }).click();
  await expect(page).toHaveURL(/#block=decisions$/);
  await expect(heading).toBeVisible();
  await expect(page.locator('[data-block-id="decisions"]')).toBeFocused();

  await heading.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Copy block link' }).click();
  await expect(page.getByText('Block link copied.')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/note\/origin#block=decisions$/);
  await page.goto(link);
  await expect(heading).toHaveValue('Updated decisions');
  await page.goto('/note/origin#block=missing');
  await expect(page.getByText('Block not found.')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 720 });
  await page.reload();
  await expect(outline).toBeHidden();
  await page.getByText('On this page', { exact: true }).click();
  await expect(outline.getByRole('link', { name: 'Updated decisions' })).toBeVisible();
});
