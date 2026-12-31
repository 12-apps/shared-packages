import { expect, test } from '@playwright/test';

/**
 * The upload page of `@12-apps/storage/react` as Metro resolved it from the
 * PUBLISHED tarball under the `react-native` condition: a photo is picked with
 * the host's picker (a `uri`, with no file input), shown, stored and removed,
 * and a server's refusal is said, in both themes, with nothing on the console.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`the native storage page picks, stores, removes and refuses a photo, ${mode}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(`/?view=storage&mode=${mode}`);
    const upload = page.getByTestId('storage-upload-page');
    await expect(upload).toBeVisible();
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
    // A device is told to tap, and nothing about a browser, a drop or a click.
    await expect(upload).toContainText('Toque para escolher a imagem');
    await expect(upload).toContainText('A imagem é verificada no aparelho antes do envio.');
    await expect(upload).not.toContainText(/navegador|clique|solte/i);
    await expect(page.getByTestId('storage-image-field-preview')).toHaveCount(0);

    await page.getByTestId('storage-image-field-picker').click();
    await expect(page.getByTestId('storage-image-field-preview')).toBeVisible();
    await expect(page.getByTestId('storage-image-field-key')).toHaveText(
      'products/harness/3f2504e0-4f89-41d3-9a0c-0305e82c3301/full.webp',
    );
    // The picked picture is 400 by 200: scaled down to 160 wide, its shape kept, as the web draws it.
    await expect
      .poll(async () => {
        const box = await page.getByTestId('storage-image-field-preview').boundingBox();
        return box ? `${box.width}x${box.height}` : null;
      })
      .toBe('160x80');
    await page.getByTestId('section-storage').screenshot({ path: `test-results/storage-${mode}.png` });

    await page.getByTestId('storage-image-field-remove').click();
    await expect(page.getByTestId('storage-image-field-preview')).toHaveCount(0);
    await expect(page.getByTestId('storage-image-field-key')).toHaveCount(0);

    await page.getByTestId('storage-refused-picker').click();
    await expect(page.getByTestId('storage-refused-error')).toHaveText(
      'Formato não suportado. Envie PNG, JPG, WebP ou GIF.',
    );
    await expect(page.getByTestId('storage-refused-preview')).toHaveCount(0);

    // Nothing is wider than the phone.
    const wide = await upload.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
