import { chooseOption } from './dropdown';
import { expect, test, type Page } from '@playwright/test';

async function seed(page: Page) {
  await page.addInitScript(() => {
    const makeNote = (id: string, title: string) => ({
      id,
      title,
      folderId: null,
      createdAt: 1,
      updatedAt: 1,
      blocks: [{ id: id + '-text', type: 'paragraph', text: 'Budget planning' }],
    });
    localStorage.setItem(
      'notick:doc:v1',
      JSON.stringify({
        version: 1,
        notes: { first: makeNote('first', 'Project'), second: makeNote('second', 'Review') },
        folders: {},
      }),
    );
  });
}

function goHome(page: Page) {
  return page.getByRole('link', { name: 'notick', exact: true }).click();
}

async function addTag(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add tag' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add tag' });
  await dialog.getByLabel('Tag name').fill(name);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test('remembers recent and favorite pages and hides pages in Trash', async ({ page }) => {
  await seed(page);
  await page.goto('/note/first');
  const main = page.getByRole('main');
  const workspace = page.getByRole('navigation', { name: 'Workspace' });
  const favorites = page.getByRole('navigation', { name: 'Favorites' });
  await main.getByLabel('More page actions').click();
  await main.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(favorites.getByRole('link', { name: 'Project' })).toBeVisible();
  await main.getByRole('textbox', { name: 'Page title' }).fill('Updated project');
  await workspace.getByRole('link', { name: 'Review' }).click();
  await expect(main.getByRole('textbox', { name: 'Page title' })).toHaveValue('Review');
  await goHome(page);

  const recent = main.getByRole('region', { name: 'Recent pages' });
  await expect(recent.getByRole('link')).toHaveText(['Review', 'Updated project']);
  await page.reload();
  await expect(recent.getByRole('link')).toHaveText(['Review', 'Updated project']);
  await expect(main.getByRole('region', { name: 'Favorites' }).getByRole('link')).toHaveText(
    'Updated project',
  );
  await favorites.getByRole('link', { name: 'Updated project' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Remove from favorites' }).click();
  await expect(favorites).toHaveCount(0);

  await workspace.getByRole('link', { name: 'Review' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(recent.getByRole('link')).toHaveText('Updated project');
});

test('combines tag filters with text and updates the reused index after edits', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/note/first');
  await addTag(page, 'Work');
  await addTag(page, '2026');
  const workspace = page.getByRole('navigation', { name: 'Workspace' });
  await workspace.getByRole('link', { name: 'Review' }).click();
  await addTag(page, ' work ');
  await addTag(page, 'WORK');
  const pageTags = page.getByRole('group', { name: 'Page tags' });
  await expect(pageTags.getByRole('button', { name: 'Work', exact: true })).toHaveCount(1);

  await pageTags.getByRole('button', { name: 'Work', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Search' });
  await expect(search.getByRole('link')).toHaveCount(2);
  await search.getByRole('searchbox').fill('Unknown');
  await search.getByRole('searchbox').fill('Budget');
  await expect(search.getByRole('link')).toHaveCount(2);
  await chooseOption(search, 'Filter by tag', '2026');
  await expect(search.getByRole('link')).toHaveCount(1);
  await expect(search.getByRole('link', { name: /Project/ })).toBeVisible();
  await search.getByRole('button', { name: 'Close search' }).click();

  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Updated search content');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await search.getByRole('searchbox').fill('Updated');
  await expect(search.getByRole('link', { name: /Review/ })).toBeVisible();
  await search.getByRole('button', { name: 'Close search' }).click();

  await goHome(page);
  await page.getByRole('button', { name: 'Manage tags' }).click();
  await page.getByRole('button', { name: 'Rename tag Work' }).click();
  const rename = page.getByRole('dialog', { name: 'Rename tag Work' });
  await rename.getByLabel('Tag name').fill('Office');
  await rename.getByRole('button', { name: 'Rename', exact: true }).click();
  await page.getByRole('button', { name: 'Office', exact: true }).click();
  await expect(search.getByRole('link')).toHaveCount(2);
  await search.getByRole('button', { name: 'Close search' }).click();

  await page.getByRole('button', { name: 'Delete tag Office' }).click();
  const remove = page.getByRole('dialog', { name: 'Delete tag Office' });
  await remove.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Office', exact: true })).toHaveCount(0);
  await workspace.getByRole('link', { name: 'Project' }).click();
  await expect(pageTags.getByRole('button', { name: 'Office', exact: true })).toHaveCount(0);
  await expect(pageTags.getByRole('button', { name: '2026', exact: true })).toBeVisible();
});
