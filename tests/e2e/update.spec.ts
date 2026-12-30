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
  test.setTimeout(150_000);
  // Both releases are built here, so this regression runs under a plain
  // `pnpm e2e` without a pre-built dist. The previous release stores its
  // chunks under another path, so the two service workers disagree about
  // the asset addresses exactly like deployments with new hashes do.
  const previousDir = info.outputPath('previous-release');
  const nextDir = info.outputPath('next-release');
  await build({
    logLevel: 'error',
    build: { outDir: previousDir, assetsDir: 'previous-assets' },
  });
  await build({ logLevel: 'error', build: { outDir: nextDir } });
  let site = await preview({
    configFile: false,
    build: { outDir: previousDir },
    preview: { host: '127.0.0.1', port: 0 },
  });
  try {
    const url = site.resolvedUrls!.local[0];
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.getByLabel('Text or URL').fill('Open draft');
    const other = await context.newPage();
    await other.goto(url);
    // The stored content type makes the next visit open on empty Wi-Fi
    // fields, so its scan check stays idle while the visit loads online;
    // the scan chunk is then first requested only after that tab is offline.
    await other.getByRole('radio', { name: 'Wi-Fi', exact: true }).check();
    await site.close();
    site = await preview({
      configFile: false,
      build: { outDir: nextDir },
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
    // That visit shows the new release but runs under the old worker, whose
    // store only knows the previous chunks. The empty Wi-Fi fields keep the
    // scan check idle, so no lazy chunk is requested while still online.
    await expect(
      other.getByText('Add the network name and password to see the code.'),
    ).toBeVisible();
    await expect(other.getByLabel('Network name')).toBeVisible();
    await expect(other.locator('script[type=module]')).toHaveAttribute(
      'src',
      /^\/assets\//,
    );
    await context.setOffline(true);
    // Bulk tools and scan diagnostics must now come from the waiting
    // worker's store.
    await other.getByRole('radio', { name: 'Bulk', exact: true }).check();
    await expect(other.getByRole('textbox')).toBeVisible();
    await other.getByRole('radio', { name: 'Single', exact: true }).check();
    await other.getByLabel('Network name').fill('Offline scan check');
    await other.getByLabel('Password', { exact: true }).fill('offline-network');
    await expect(other.getByText('Scannable', { exact: true })).toBeVisible();
    // Restore the stored content type so the reloaded draft tab opens its
    // text editor again.
    await other.getByRole('radio', { name: 'Text', exact: true }).check();
    await other.close();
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
