import { expect, test, type Locator, type Page } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxes(locator: Locator): Promise<Box[]> {
  const items = await locator.all();
  const found = await Promise.all(items.map((item) => item.boundingBox()));
  return found.filter((box): box is Box => !!box);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function openRow(page: Page, name: RegExp) {
  const trigger = page.getByRole('button', { name });
  await trigger.click();
  return trigger;
}

/** Stored designs would leak between viewport iterations of one test. */
async function gotoClean(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

const logoSvg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#0e0e0e"/></svg>',
);

async function addLogo(page: Page) {
  const trigger = page.getByRole('button', { name: /Logo/ });
  if ((await trigger.getAttribute('aria-expanded')) !== 'true')
    await trigger.click();
  await page.getByLabel('Upload logo').setInputFiles({
    name: 'mark.svg',
    mimeType: 'image/svg+xml',
    buffer: logoSvg,
  });
  await expect(
    page.getByText('Error correction raised to H for the logo.'),
  ).toBeVisible();
}

test('shape tiles fill one row, shrink evenly and pair the corners on desktop', async ({
  page,
}) => {
  const expected: Record<number, { size: number; tolerance: number }> = {
    360: { size: 56, tolerance: 6 },
    390: { size: 62, tolerance: 0.5 },
    768: { size: 62, tolerance: 0.5 },
    1440: { size: 72, tolerance: 0.5 },
  };
  for (const width of [360, 390, 768, 1440] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await openRow(page, /Shapes/);
    const tiles = await boxes(
      page
        .getByRole('group', { name: 'Body', exact: true })
        .locator('.shape-tile'),
    );
    expect(tiles).toHaveLength(5);
    for (const tile of tiles) {
      expect(Math.abs(tile.width - expected[width].size)).toBeLessThanOrEqual(
        expected[width].tolerance,
      );
      expect(Math.abs(tile.height - tile.width)).toBeLessThanOrEqual(0.5);
    }
    // Shrunk tiles keep the same even width, and the five share one row.
    expect(new Set(tiles.map((tile) => Math.round(tile.width))).size).toBe(1);
    expect(new Set(tiles.map((tile) => Math.round(tile.y))).size).toBe(1);

    const frameRow = new Set(
      (
        await boxes(
          page
            .getByRole('group', { name: 'Corner frame' })
            .locator('.shape-tile'),
        )
      ).map((box) => Math.round(box.y)),
    );
    const dotRow = new Set(
      (
        await boxes(
          page
            .getByRole('group', { name: 'Corner dot' })
            .locator('.shape-tile'),
        )
      ).map((box) => Math.round(box.y)),
    );
    if (width >= 1024) {
      // On desktop the corner frame and dot pickers share one row.
      expect(frameRow.size).toBe(1);
      expect(dotRow.size).toBe(1);
      expect([...dotRow][0]).toBe([...frameRow][0]);
    } else {
      expect([...dotRow][0]).toBeGreaterThan([...frameRow][0]);
    }
    await expectNoHorizontalScroll(page);
  }
});

test('marks the selected tile with an ink border and a bold label', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openRow(page, /Shapes/);
  const body = page.getByRole('group', { name: 'Body', exact: true });

  const styles = (option: Locator) =>
    option.evaluate((element) => {
      const tile = element.querySelector('.shape-tile')!;
      const label = element.querySelector('span:last-child')!;
      return {
        borderWidth: getComputedStyle(tile).borderWidth,
        borderColor: getComputedStyle(tile).borderColor,
        labelWeight: getComputedStyle(label).fontWeight,
      };
    });

  expect(await styles(body.locator('.shape-option').first())).toEqual({
    borderWidth: '3px',
    borderColor: 'rgb(14, 14, 14)',
    labelWeight: '700',
  });
  expect(await styles(body.locator('.shape-option').nth(1))).toEqual({
    borderWidth: '2px',
    borderColor: 'rgb(140, 140, 140)',
    labelWeight: '500',
  });
});

test('selects shape tiles by keyboard with a visible focus ring', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openRow(page, /Shapes/);
  const body = page.getByRole('group', { name: 'Body', exact: true });

  await page.keyboard.press('Tab');
  const first = body.locator('input').first();
  await expect(first).toBeFocused();

  const outlineOf = (input: Locator) =>
    input.evaluate((element) => {
      const style = getComputedStyle(element.closest('.shape-option')!);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
    });
  expect(await outlineOf(first)).toBe('solid 3px rgb(14, 14, 14)');

  await page.keyboard.press('ArrowRight');
  const second = body.locator('input').nth(1);
  await expect(second).toBeFocused();
  await expect(second).toBeChecked();
  expect(await outlineOf(second)).toBe('solid 3px rgb(14, 14, 14)');

  // The whole tile stays a 44 px touch target.
  const tile = (await boxes(body.locator('.shape-option')))[0];
  expect(tile.height).toBeGreaterThanOrEqual(44);
});

test('sliders show the label at the left, the bold value at the right and an ink fill', async ({
  page,
}) => {
  for (const width of [390, 1440] as const) {
    await page.setViewportSize({ width, height: 844 });
    await gotoClean(page);
    await addLogo(page);

    await expect(page.getByText('16%')).toBeVisible();
    await expect(page.getByText('1 module')).toBeVisible();
    const sizeField = page.locator('.brand-field--range', {
      hasText: 'Logo size',
    });
    const nameBox = (await sizeField
      .locator('.brand-field-name')
      .boundingBox())!;
    const valueBox = (await sizeField
      .locator('.brand-field-value')
      .boundingBox())!;
    const fieldBox = (await sizeField.boundingBox())!;
    expect(Math.abs(nameBox.x - fieldBox.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(valueBox.x + valueBox.width - fieldBox.x - fieldBox.width),
    ).toBeLessThanOrEqual(1);
    expect(
      await sizeField
        .locator('.brand-field-value')
        .evaluate((element) => getComputedStyle(element).fontWeight),
    ).toBe('700');

    const range = page.getByLabel(/^Logo size/);
    const box = (await range.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Slider pseudo elements cannot be read through getComputedStyle, so the
    // shipped rules stand in for the painted 8 px track and 28 px thumb.
    const rules = await page.evaluate(() => {
      const found: Record<string, string> = {};
      for (const sheet of Array.from(document.styleSheets)) {
        let list: CSSRuleList;
        try {
          list = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(list)) {
          if (!(rule instanceof CSSStyleRule)) continue;
          if (
            rule.selectorText.includes(
              '.brand-range::-webkit-slider-runnable-track',
            )
          )
            found.track = `${rule.style.height} ${rule.style.borderRadius}`;
          if (rule.selectorText.includes('.brand-range::-webkit-slider-thumb'))
            found.thumb = `${rule.style.width} ${rule.style.height} ${rule.style.background}`;
        }
      }
      return found;
    });
    expect(rules.track).toBe('8px 9999px');
    expect(rules.thumb).toBe('28px 28px var(--color-ink)');
    // 16% sits at 30% of the 10 to 30 range.
    expect(
      await range.evaluate((element) =>
        element.style.getPropertyValue('--range-fill'),
      ),
    ).toBe('30%');
    await expectNoHorizontalScroll(page);
  }
});

test('contact fields step evenly on phones and pair on desktop', async ({
  page,
}) => {
  async function fillContact() {
    await page.getByRole('radio', { name: 'Contact' }).check();
    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Last name').fill('Person');
  }

  for (const width of [360, 390] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await fillContact();
    const tops = (
      await boxes(page.locator('.contact-fields .brand-field-label'))
    ).map((box) => box.y);
    // lastName, organization, title, phone, email, website, address, note.
    expect(tops).toHaveLength(8);
    for (let index = 0; index < 5; index++) {
      expect(Math.abs(tops[index + 1] - tops[index] - 98)).toBeLessThanOrEqual(
        1,
      );
    }
    await expectNoHorizontalScroll(page);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await fillContact();
  const labelBox = async (name: string) =>
    (await page.getByLabel(name, { exact: true }).boundingBox())!;
  const organization = await labelBox('Organization');
  const title = await labelBox('Job title');
  const phone = await labelBox('Phone number');
  const email = await labelBox('Email address');
  const address = await labelBox('Address');
  const note = await labelBox('Note');
  const lastName = await labelBox('Last name');
  const website = await labelBox('Website');
  expect(Math.abs(organization.y - title.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(phone.y - email.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(address.y - note.y)).toBeLessThanOrEqual(1);
  // Last name and Website stay full width.
  expect(lastName.width).toBeGreaterThan(organization.width + 40);
  expect(website.width).toBeGreaterThan(email.width + 40);
  await expectNoHorizontalScroll(page);
});

test('keeps every open panel free of sideways scroll from 360 to 1440', async ({
  page,
}) => {
  for (const width of [360, 390, 768, 1440] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    // Payload drafts are never stored, so the rows need valid content first.
    await page.getByRole('radio', { name: 'Contact' }).check();
    await page.getByLabel('First name').fill('Ada');
    await openRow(page, /Shapes/);
    await openRow(page, /Advanced/);
    await page.getByLabel(/Quiet zone/).fill('10');
    await expectNoHorizontalScroll(page);
  }
});

test('opens desktop Colours for every type except Contact', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const colours = page.getByRole('button', { name: /Colours/ });
  await expect(colours).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('radio', { name: 'Contact' }).check();
  await expect(colours).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('radio', { name: 'Wi-Fi' }).check();
  await expect(colours).toHaveAttribute('aria-expanded', 'true');
});

test('names the wrong field beside the empty code', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('radio', { name: 'Contact' }).check();
  await page.getByLabel('First name').fill('Ada');
  await page.getByLabel('Email address').fill('nope');
  await expect(
    page.getByText('Correct the email address to see the code.'),
  ).toBeVisible();

  await page.getByLabel('Email address').fill('');
  await page.getByLabel('Website').fill('not a url');
  await expect(
    page.getByText('Correct the website to see the code.'),
  ).toBeVisible();

  await page.getByRole('radio', { name: 'Phone' }).check();
  await page.getByLabel('Phone number').fill('call');
  await expect(
    page.getByText('Correct the phone number to see the code.'),
  ).toBeVisible();
});

test('the phone scan state stands beside the preview and is announced once', async ({
  page,
}) => {
  // One evaluate reads every box at the same scroll position.
  const layout = (page: Page) =>
    page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        };
      };
      return {
        grid: rect('.mobile-preview-grid'),
        badge: rect('.mobile-preview-meta .scan-status-row'),
        summary: rect('.mobile-preview-meta .btn-summary-toggle'),
        note: rect('.scan-status-note'),
      };
    });

  for (const width of [360, 390] as const) {
    await page.setViewportSize({ width, height: 844 });
    await gotoClean(page);

    // Scannable sits at the top of the column beside the preview.
    await expect(page.getByText('Scannable', { exact: true })).toBeVisible();
    const ok = (await layout(page))!;
    expect(ok.badge!.y).toBeGreaterThanOrEqual(ok.grid!.y);
    expect(ok.badge!.y).toBeLessThanOrEqual(ok.grid!.y + 40);
    expect(ok.badge!.x).toBeGreaterThanOrEqual(
      ok.grid!.x + ok.grid!.width * 0.5,
    );
    expect(ok.summary!.y).toBeGreaterThan(ok.badge!.y + ok.badge!.height - 1);
    await expect(
      page.locator('.mobile-preview-sticky .scan-status [role="status"]'),
    ).toHaveCount(1);
    await expect(
      page
        .locator('.mobile-preview-sticky [role="status"]')
        .filter({ hasText: /\S/ }),
    ).toHaveCount(1);

    // A warning keeps its short heading beside the preview and moves only
    // its reasons below at full width.
    await openRow(page, /Advanced/);
    await page.getByLabel(/Quiet zone/).fill('0');
    await expect(page.getByText('May not scan', { exact: true })).toBeVisible();
    const warn = (await layout(page))!;
    expect(warn.badge!.x).toBeGreaterThanOrEqual(
      warn.grid!.x + warn.grid!.width * 0.5,
    );
    expect(warn.note!.y).toBeGreaterThanOrEqual(
      warn.grid!.y + warn.grid!.height - 1,
    );
    expect(Math.abs(warn.note!.x - warn.grid!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(warn.note!.width - warn.grid!.width)).toBeLessThanOrEqual(
      1,
    );
    await expect(
      page.locator('.mobile-preview-sticky .scan-status [role="status"]'),
    ).toHaveCount(1);
    await expect(
      page
        .locator('.mobile-preview-sticky [role="status"]')
        .filter({ hasText: /\S/ }),
    ).toHaveCount(1);
  }
});

test('the logo panel shows its empty and added states at phone and desktop', async ({
  page,
}) => {
  // Phone empty state: no drop-here wording, hint and icon present.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openRow(page, /Logo/);
  await expect(page.locator('.file-drop-title')).toContainText(
    'Choose an image',
  );
  await expect(page.locator('.file-drop-desktop')).toBeHidden();
  await expect(
    page.getByText('PNG, JPEG, WebP or SVG, up to 2 MB'),
  ).toBeVisible();
  await expect(page.locator('.file-drop-icon svg')).toBeVisible();

  // Phone added state: thumbnail, note, full-width Remove logo.
  await addLogo(page);
  const thumb = (await page.locator('.logo-thumb').boundingBox())!;
  expect(Math.abs(thumb.width - 52)).toBeLessThanOrEqual(1);
  const panel = (await page.locator('.logo-added').boundingBox())!;
  const removePhone = (await page
    .getByRole('button', { name: 'Remove logo' })
    .boundingBox())!;
  expect(Math.abs(removePhone.width - panel.width)).toBeLessThanOrEqual(2);

  // Desktop added state: Remove logo at the right of the switch, drop still
  // works, and choosing another level dismisses the raised note. Crossing the
  // breakpoint remounts the accordion, so the row opens again.
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRow(page, /Logo/);
  await expect(page.getByText('Choose another image')).toBeVisible();
  const switchRow = (await page
    .getByRole('switch', { name: 'Clear modules behind logo' })
    .locator('..')
    .boundingBox())!;
  const remove = (await page
    .getByRole('button', { name: 'Remove logo' })
    .boundingBox())!;
  expect(remove.x).toBeGreaterThanOrEqual(switchRow.x + switchRow.width);
  expect(Math.abs(remove.y - switchRow.y)).toBeLessThanOrEqual(20);

  const added = page.locator('.logo-added');
  await added.dispatchEvent('dragenter');
  await expect(added).toHaveAttribute('data-drag-over', 'true');
  await added.dispatchEvent('dragleave');
  await expect(added).toHaveAttribute('data-drag-over', 'false');

  await openRow(page, /Advanced/);
  await page.getByLabel('Error correction').selectOption('M');
  await expect(
    page.getByText('Error correction raised to H for the logo.'),
  ).toHaveCount(0);

  // Desktop empty state keeps the drop-here wording.
  await page.getByRole('button', { name: 'Remove logo' }).click();
  await expect(page.locator('.file-drop-title')).toContainText(
    'Choose an image or drop it here',
  );
  await expect(page.locator('.file-drop-desktop')).toBeVisible();
});
