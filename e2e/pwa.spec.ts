import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

function title(page: Page) {
  return page.getByRole('textbox', { name: 'Page title' });
}

async function newPage(page: Page, name: string) {
  await page.getByRole('button', { name: 'New page', exact: true }).click();
  await title(page).fill(name);
  return page.url();
}

async function waitForOfflineReady(page: Page) {
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
}

test('is installable and opens a saved page and lazy-loaded views without the network', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await waitForOfflineReady(page);

  const cdp = await context.newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(manifest.manifest.display).toMatch(/standalone/i);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await cdp.detach();

  const url = await newPage(page, 'Offline page');
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Cached local content');
  await page.reload();
  await expect(title(page)).toHaveValue('Offline page');
  await page.close();

  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.goto(url);
  await expect(offline.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue(
    'Cached local content',
  );
  await title(offline).fill('Edited offline');
  await offline.reload();
  await expect(title(offline)).toHaveValue('Edited offline');

  await offline.goto('/trash');
  await expect(offline.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
  await offline.goto('/settings');
  await expect(offline.getByText('Available offline')).toBeVisible();
  await offline.goto('/');
  await offline.getByRole('button', { name: 'Search', exact: true }).click();
  const search = offline.getByRole('dialog', { name: 'Search' });
  await search.getByRole('searchbox').fill('Cached local');
  await expect(search.getByRole('link', { name: /Edited offline/ })).toBeVisible();
});

test('applies a complete new build and saves the open edit before reloading', async ({
  page,
  context,
}) => {
  const dist = resolve('dist');
  const worker = await readFile(resolve(dist, 'sw.js'), 'utf8');
  const original = /^const BUILD_VERSION = "([a-f0-9]+)";/m.exec(worker)?.[1];
  expect(original).toBeTruthy();
  let next = false;
  const types: Record<string, string> = {
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
    '.html': 'text/html',
  };

  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    response.setHeader('Cache-Control', 'no-store');
    if (path === '/sw.js') {
      response.setHeader('Content-Type', 'text/javascript');
      response.end(
        next
          ? worker
              .replace(original!, 'ffffffffffffffffffff')
              .replace('<title>notick</title>', '<title>notick updated</title>')
          : worker,
      );
      return;
    }
    const filename = extname(path) ? resolve(dist, '.' + path) : resolve(dist, 'index.html');
    try {
      const file = await readFile(filename);
      response.setHeader('Content-Type', types[extname(filename)] ?? 'application/octet-stream');
      response.end(file);
    } catch {
      response.writeHead(404).end();
    }
  });

  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing update test origin');
  const origin = 'http://127.0.0.1:' + address.port;

  try {
    await page.goto(origin);
    await waitForOfflineReady(page);
    const url = await newPage(page, 'Before update');
    const other = await context.newPage();
    await other.goto(origin);
    await waitForOfflineReady(other);

    next = true;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    const update = page.getByRole('button', { name: 'Update and reload' });
    await expect(update).toBeVisible();
    await update.click();
    await expect(
      page.getByText('Close other Notick tabs or windows, then try again.'),
    ).toBeVisible();
    await expect(page).toHaveTitle('notick');

    await other.close();
    await title(page).fill('Edited before applying the update');
    await update.click();
    await expect(page).toHaveTitle('notick updated');
    await expect(page).toHaveURL(url);
    await expect(title(page)).toHaveValue('Edited before applying the update');

    await context.setOffline(true);
    await page.reload();
    await expect(page).toHaveTitle('notick updated');
    await expect(title(page)).toHaveValue('Edited before applying the update');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
