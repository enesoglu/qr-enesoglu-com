import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import jsQR from 'jsqr';
import { expect, test, type Page } from '@playwright/test';

async function decodeImageBytes(
  page: Page,
  mimeType: 'image/png' | 'image/svg+xml',
  bytes: Buffer,
): Promise<string | null> {
  const result = await page.evaluate(
    async ({ mime, base64 }) => {
      const url = `data:${mime};base64,${base64}`;
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Unable to load image'));
        image.src = url;
      });
      // Decode at 512 px: copying full-size pixels out of the page is slow.
      const width = 512;
      const height = 512;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      return {
        data: Array.from(context.getImageData(0, 0, width, height).data),
        width,
        height,
      };
    },
    { mime: mimeType, base64: bytes.toString('base64') },
  );
  return (
    jsQR(new Uint8ClampedArray(result.data), result.width, result.height)
      ?.data ?? null
  );
}

test('downloads decodable PNG and SVG with a dark design and a logo', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const content = 'https://qr.enesoglu.com/dark-logo-test';
  await page.getByLabel('Text or URL').fill(content);
  await page.getByLabel('Code', { exact: true }).fill('#153b65');
  await page.getByRole('button', { name: /Logo/ }).click();
  await page.getByLabel('Upload logo').setInputFiles({
    name: 'mark.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#d61f34"/></svg>',
    ),
  });
  await expect(
    page.getByText('Error correction raised to H for the logo.'),
  ).toBeVisible();
  // The 16% default no longer covers too much, so grow the logo until the
  // app warns. The files must still decode.
  await page.getByLabel(/^Logo size/).fill('30');
  await expect(page.getByText('May not scan', { exact: true })).toBeVisible();

  const pngDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const pngBytes = await readFile((await (await pngDownload).path())!);
  expect(await decodeImageBytes(page, 'image/png', pngBytes)).toBe(content);

  await page.getByRole('radio', { name: 'SVG', exact: true }).check();
  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SVG' }).click();
  const svgBytes = await readFile((await (await svgDownload).path())!);
  expect(svgBytes.toString('utf8')).toContain('<image');
  expect(await decodeImageBytes(page, 'image/svg+xml', svgBytes)).toBe(content);
});

test('loads designs saved in the format written by main', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'qr-enesoglu-com:v1',
      JSON.stringify({
        state: {
          design: {
            errorCorrection: 'Q',
            margin: 6,
            body: {
              shape: 'rounded',
              fill: { type: 'solid', color: '#115e59' },
            },
            cornerFrame: { shape: 'circle', color: '#112233' },
            cornerDot: { shape: 'circle', color: '#112233' },
            background: { color: '#fafafa', transparent: false },
            logo: null,
          },
          exportOptions: { format: 'svg', sizePx: 2048 },
          activeKind: 'wifi',
        },
        version: 1,
      }),
    );
  });
  await page.goto('/');
  await expect(
    page.getByRole('radio', { name: 'Wi-Fi', exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole('radio', { name: 'SVG', exact: true }),
  ).toBeChecked();
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue('#115e59');
  await expect(page.getByRole('button', { name: /Shapes/ })).toContainText(
    'Rounded body, circle corners',
  );
  await expect(page.getByRole('button', { name: /Advanced/ })).toContainText(
    '25% error correction, 6 module margin',
  );
});

test('keeps the QR code visible on phones while editing its look and prevents horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /Colours/ }).click();
  await page.getByRole('button', { name: /Shapes/ }).click();
  await page.getByRole('button', { name: /Advanced/ }).click();
  await page
    .getByRole('button', { name: 'Reset design' })
    .scrollIntoViewIfNeeded();
  const preview = page.getByRole('img', { name: 'QR code preview' });
  await expect(preview).toBeVisible();
  const box = await preview.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);

  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  }
});

test('hides phone design rows for incomplete Wi-Fi and restores them when valid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('radio', { name: 'Wi-Fi', exact: true }).check();
  await page.getByLabel('Network name', { exact: true }).fill('Home-5G');
  await expect(
    page.getByText('Add the password to see the code.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Colours/ })).toHaveCount(0);
  await expect(page.getByText('Password is required')).toHaveCount(0);

  const password = page.getByLabel('Password', { exact: true });
  await password.focus();
  await password.blur();
  await expect(page.getByText('Password is required')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Download PNG' }),
  ).toBeDisabled();

  await password.fill('secret-pass');
  await expect(page.getByRole('button', { name: /Colours/ })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Download PNG' }),
  ).toBeEnabled();
});

test('keeps the phone design rows reachable when the content is too long', async ({
  page,
}) => {
  // Desktop: the same content keeps the rows reachable.
  await page.goto('/');
  await page.getByLabel('Text or URL').fill('x'.repeat(2400));
  await expect(
    page.getByText(
      'Content is too long. Shorten it or choose a lower error correction level.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Advanced/ })).toBeVisible();

  // Phone: the message says to lower the level, so the rows must stay.
  await page.setViewportSize({ width: 390, height: 844 });
  const phoneAdvanced = page.getByRole('button', { name: /Advanced/ });
  await expect(phoneAdvanced).toBeVisible();
  await phoneAdvanced.click();
  await page.getByLabel('Error correction').selectOption('L');
  await expect(
    page.getByRole('img', { name: 'QR code preview for Text' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Content is too long. Shorten it or choose a lower error correction level.',
    ),
  ).toHaveCount(0);

  // Phone: empty content keeps the present look without the rows.
  await page.getByLabel('Text or URL').fill('');
  await expect(
    page.getByText('Enter text or a URL to see the code.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Advanced/ })).toHaveCount(0);
});

test('keeps the phone preview square with the scan reason below it at full width', async ({
  page,
}) => {
  async function checkPreviewShape(width: number) {
    const surfaceBox = await page
      .locator('.mobile-preview-grid > .preview-surface')
      .boundingBox();
    expect(surfaceBox).not.toBeNull();
    expect(surfaceBox!.width).toBeCloseTo(width === 360 ? 168 : 196, 0);
    expect(Math.abs(surfaceBox!.height - surfaceBox!.width)).toBeLessThanOrEqual(
      1,
    );

    const gridBox = await page.locator('.mobile-preview-grid').boundingBox();
    const noteBox = await page.locator('.scan-status-note').boundingBox();
    expect(noteBox).not.toBeNull();
    expect(noteBox!.y).toBeGreaterThanOrEqual(
      gridBox!.y + gridBox!.height - 1,
    );
    expect(Math.abs(noteBox!.x - gridBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(noteBox!.width - gridBox!.width)).toBeLessThanOrEqual(1);
  }

  for (const width of [360, 390] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // One warning: the quiet zone is below 4 modules.
    await page.getByRole('button', { name: /Advanced/ }).click();
    await page.getByLabel(/Quiet zone/).fill('0');
    await expect(page.locator('.scan-status-note')).toHaveText(
      /quiet zone is below 4 modules/,
    );
    await checkPreviewShape(width);

    // Two warnings: the transparent code also needs a light surface.
    await page.getByRole('button', { name: /Colours/ }).click();
    await page
      .getByRole('switch', { name: 'Transparent background' })
      .click();
    await expect(page.locator('.scan-status-note')).toHaveText(
      /transparent code needs a light surface/,
    );
    await expect(page.getByText('All scan warnings (2)')).toBeVisible();
    await checkPreviewShape(width);
  }
});

test('covers closed design rows, icon+text scan status, undoable reset, and custom file drop zones', async ({
  page,
}) => {
  await page.goto('/');
  // Rare settings start closed with their current values.
  await expect(page.getByRole('button', { name: /Shapes/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByRole('button', { name: /Shapes/ })).toContainText(
    'Square body, square corners',
  );
  await expect(page.getByRole('button', { name: /Logo/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByRole('button', { name: /Advanced/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  // Scannable and May not scan differ by both icon and text.
  await expect(page.getByText('Scannable', { exact: true })).toBeVisible();
  await expect(page.locator('[data-scan-icon="check"]')).toBeVisible();
  await page.getByRole('button', { name: /Advanced/ }).click();
  await page.getByLabel(/Quiet zone/).fill('0');
  await expect(page.getByText('May not scan', { exact: true })).toBeVisible();
  await expect(page.locator('[data-scan-icon="warning"]')).toBeVisible();

  // Reset design can be undone.
  await page.getByLabel('Code', { exact: true }).fill('#153b65');
  await page.getByRole('button', { name: 'Reset design' }).click();
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue('#000000');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue('#153b65');

  // File drop area hides raw browser file input and toggles drag-over state.
  await page.getByRole('button', { name: /Logo/ }).click();
  const input = page.getByLabel('Upload logo');
  await expect(input).toHaveClass(/sr-only/);
  const dropZone = page.locator('.file-drop').first();
  await dropZone.dispatchEvent('dragenter');
  await expect(dropZone).toHaveAttribute('data-drag-over', 'true');
  await dropZone.dispatchEvent('dragleave');
  await expect(dropZone).toHaveAttribute('data-drag-over', 'false');
});

test('follows the device theme until toggled and keeps the QR code on white in dark theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const surfaceBg = await page
    .locator('.preview-surface')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(surfaceBg).toBe('rgb(255, 255, 255)');

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('keeps typed content strictly on the device with zero network requests', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('Scannable', { exact: true })).toBeVisible();
  const requests: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('data:') && !url.startsWith('blob:'))
      requests.push(url);
  });
  await page.getByLabel('Text or URL').fill('secret-local-only-payload');
  await page.getByLabel('Code', { exact: true }).fill('#153b65');
  await page.getByRole('radio', { name: 'SVG', exact: true }).check();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SVG' }).click();
  await download;
  expect(requests).toEqual([]);
});

test('exports a bulk ZIP with one bad row listed in errors.txt and supports progress and cancel', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Bulk', exact: true }).check();
  await page.getByRole('button', { name: /PNG, 1024 px/ }).click();
  await page.getByRole('radio', { name: 'SVG', exact: true }).check();
  const tooLong = 'x'.repeat(5000);
  await page
    .getByRole('textbox')
    .fill(`https://enesoglu.com/one\n${tooLong}\nhttps://enesoglu.com/three`);
  await expect(
    page.getByRole('heading', { name: '3 codes', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('3 codes, 0 errors')).toHaveClass(/\bsr-only\b/);

  const zipEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Generate ZIP' }).click();
  const download = await zipEvent;
  const files = unzipSync(await readFile((await download.path())!));
  expect(Object.keys(files).sort()).toEqual([
    'errors.txt',
    'qr-0001.svg',
    'qr-0003.svg',
  ]);
  expect(new TextDecoder().decode(files['errors.txt'])).toContain('Line 2');

  await page.getByRole('radio', { name: 'PNG', exact: true }).check();
  await page
    .getByRole('textbox')
    .fill(
      Array.from(
        { length: 600 },
        (_, index) => `https://example.org/${index}`,
      ).join('\n'),
    );
  await expect(
    page.getByRole('heading', { name: '600 codes', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('600 codes, 0 errors')).toHaveClass(
    /\bsr-only\b/,
  );

  const liveProgress = page.locator('[data-bulk-progress="true"]');
  await expect(liveProgress).toHaveAttribute('aria-live', 'polite');
  await page.getByRole('button', { name: 'Generate ZIP' }).click();
  await expect(
    page.getByText('Generating codes', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect
    .poll(async () => (await liveProgress.textContent()) ?? '', {
      timeout: 15_000,
    })
    .toMatch(/Generating codes: [1-9]\d* of 600/);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByText('Generation cancelled.', { exact: true }),
  ).toBeVisible();
});

test('applies stored light theme on a dark device before the app script runs', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    localStorage.setItem('qr-enesoglu-com:theme', 'light');
  });
  let releaseApp!: () => void;
  const appHeld = new Promise<void>((resolve) => {
    releaseApp = resolve;
  });
  await page.route(/(\/src\/main\.tsx|\/assets\/.+\.js)$/, async (route) => {
    await appHeld;
    await route.continue();
  });
  const navigation = page.goto('/', { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('#root')).toBeAttached();
    const mountedChildren = await page
      .locator('#root')
      .evaluate((element) => element.childElementCount);
    expect(mountedChildren).toBe(0);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const hasStylesheet = await page.evaluate(
      () => document.styleSheets.length > 0,
    );
    if (hasStylesheet) {
      const prePaintBg = await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      );
      expect(prePaintBg).toBe('rgb(255, 255, 255)');
    }
  } finally {
    releaseApp();
  }
  await navigation;
  await expect(page.getByLabel('Text or URL')).toBeVisible();
  const mountedBg = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(mountedBg).toBe('rgb(255, 255, 255)');
});

test('shows the too-long render error instead of the empty prompt for oversized text', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Text or URL').fill('x'.repeat(5000));
  await expect(
    page.getByText(
      'Content is too long. Shorten it or choose a lower error correction level.',
    ),
  ).toBeVisible();
  await expect(
    page.getByText('Enter text or a URL to see the code.'),
  ).toHaveCount(0);
});

test('ties custom PNG size and bulk textarea errors to their fields via aria-describedby', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Size' }).selectOption('custom');
  const sizeInput = page.getByRole('spinbutton', { name: 'Size in pixels' });
  await sizeInput.fill('17');
  await expect(sizeInput).toHaveAttribute('aria-invalid', 'true');
  const sizeErrorId = await sizeInput.getAttribute('aria-describedby');
  expect(sizeErrorId).toBeTruthy();
  await expect(page.locator(`[id="${sizeErrorId}"]`)).toContainText(
    'Choose a whole number from 64 to 8192.',
  );

  await page.getByRole('radio', { name: 'Bulk', exact: true }).check();
  await page.getByRole('radio', { name: 'CSV', exact: true }).check();
  const bulkInput = page.getByRole('textbox');
  await bulkInput.fill('ok,first\n,missing\n"broken,third');
  await expect(bulkInput).toHaveAttribute('aria-invalid', 'true');
  const bulkDescribedBy = await bulkInput.getAttribute('aria-describedby');
  expect(bulkDescribedBy).toBeTruthy();
  const ids = bulkDescribedBy!.split(/\s+/).filter(Boolean);
  const describedText = (
    await Promise.all(
      ids.map((id) => page.locator(`[id="${id}"]`).textContent()),
    )
  ).join(' ');
  expect(describedText).toContain('Data is required');
  expect(describedText).toContain('Fix the input before exporting.');
  await expect(page.getByText('1 code, 2 errors')).not.toHaveClass(
    /\bsr-only\b/,
  );
});

test('shows phone design rows after Bulk Edit design even when Single content is empty', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('Text or URL').fill('');
  await expect(page.getByRole('button', { name: /Colours/ })).toHaveCount(0);

  await page.getByRole('radio', { name: 'Bulk', exact: true }).check();
  await page.getByRole('button', { name: 'Edit design', exact: true }).click();
  await expect(page.getByRole('button', { name: /Colours/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Advanced/ })).toBeVisible();
});
