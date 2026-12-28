import { expect, test } from '@playwright/test';
import { build, preview } from 'vite';

test.describe('unavailable bulk tools', () => {
  test.use({ serviceWorkers: 'block' });

  test('the editor keeps the draft after a bulk module load fails', async ({
    page,
  }) => {
    await page.route(/\/BulkPanel[-.]/, (route) => route.abort());
    await page.goto('/');
    await page.getByLabel('Text or URL').fill('Keep this draft');
    await page.getByRole('radio', { name: 'Bulk', exact: true }).check();
    await expect(page.getByRole('alert')).toContainText(
      'Bulk tools could not load',
    );
    await page.getByRole('radio', { name: 'Single', exact: true }).check();
    await expect(page.getByLabel('Text or URL')).toHaveValue('Keep this draft');
  });
});

test('a waiting release preserves drafts and activates on the last tab reload', async ({
  page,
  context,
}, info) => {
  test.skip(!process.env.PLAYWRIGHT_PREVIEW, 'Requires the production build');
  test.setTimeout(90_000);
  const outDir = info.outputPath('previous-release');
  await build({
    logLevel: 'error',
    build: { outDir, assetsDir: 'previous-assets' },
  });
  let site = await preview({
    configFile: false,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  });
  try {
    const url = site.resolvedUrls!.local[0];
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.getByLabel('Text or URL').fill('Open draft');
    const other = await context.newPage();
    await other.goto(url);
    await site.close();
    site = await preview({
      configFile: false,
      preview: {
        host: '127.0.0.1',
        port: Number(new URL(url).port),
        strictPort: true,
      },
    });
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await expect
      .poll(() =>
        page.evaluate(
          async () => !!(await navigator.serviceWorker.ready).waiting,
        ),
      )
      .toBe(true);
    // A new visit already gets the release, although the open draft holds the
    // old worker in place.
    await other.goto(url);
    await expect(other.getByLabel('Text or URL')).toBeVisible();
    await expect(other.locator('script[type=module]')).toHaveAttribute(
      'src',
      /^\/assets\//,
    );
    await other.close();
    await context.setOffline(true);
    await page.getByRole('radio', { name: 'Bulk', exact: true }).check();
    await expect(page.getByRole('textbox')).toBeVisible();
    await page.getByRole('radio', { name: 'Single', exact: true }).check();
    await expect(page.getByLabel('Text or URL')).toHaveValue('Open draft');
    await page.reload();
    await expect(page.locator('script[type=module]')).toHaveAttribute(
      'src',
      /^\/assets\//,
    );
    await expect(page.getByLabel('Text or URL')).toBeVisible();
  } finally {
    await site.close();
  }
});
