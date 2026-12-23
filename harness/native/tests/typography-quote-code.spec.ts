import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `Blockquote` and `Code`, rendered through react-native-web.
 *
 * A quote is a `<blockquote>` signed by its author; `bordered` draws its quote
 * mark. A code block scrolls sideways instead of wrapping (`NATIVE-NOTES.md`),
 * numbers its lines, and its copy button says so for two seconds.
 */
async function openTypography(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-code')).toBeVisible();
}

test.describe('the native Blockquote', () => {
  test('is a blockquote, signs its author and draws the bordered quote mark', async ({ page }) => {
    await openTypography(page);
    const section = page.getByTestId('section-blockquote');
    await expect(section.getByRole('blockquote')).toHaveCount(3);
    await expect(page.getByTestId('blockquote-citation')).toContainText('— Ada Lovelace');
    await expect(page.getByTestId('blockquote-citation')).toContainText('Notas, 1843');
    // The bordered frame's gradient ring and its quote mark; the default quote draws neither.
    await expect(page.getByTestId('blockquote-bordered').locator('svg')).toHaveCount(2);
    await expect(page.getByTestId('blockquote-default').locator('svg')).toHaveCount(0);
    await section.screenshot({ path: 'test-results/typography-blockquote.png' });
  });
});

test.describe('the native Code', () => {
  test('sits inline in a paragraph and numbers the lines of a block', async ({ page }) => {
    await openTypography(page);
    await expect(page.getByTestId('code-inline-line')).toContainText('Rode pnpm install antes de começar.');
    const block = page.getByTestId('code-block');
    await expect(block.getByText('ts', { exact: true })).toBeVisible();
    await expect(block.getByText('const b = 2;')).toBeVisible();
    await expect(block.getByText('2', { exact: true })).toBeVisible();
    await page.getByTestId('section-code').screenshot({ path: 'test-results/typography-code.png' });
  });

  test('scrolls a long line sideways and never widens the page', async ({ page }) => {
    await openTypography(page);
    const long = page.getByTestId('code-long');
    const frame = await long.boundingBox();
    const text = await long.locator('code').boundingBox();
    expect(frame?.width ?? 0).toBeGreaterThan(0);
    expect(text?.width ?? 0).toBeGreaterThan(frame?.width ?? 0);
    const section = await page.getByTestId('section-code').boundingBox();
    expect((section?.x ?? 0) + (section?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  });

  test('says it copied, then goes back to its label', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openTypography(page);
    const button = page.getByTestId('code-block').getByRole('button');
    await expect(button).toHaveAttribute('aria-label', 'Copiar código');
    await button.click();
    await expect(button).toHaveAttribute('aria-label', 'Copiado!');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('const a = 1;\nconst b = 2;');
    await expect(button).toHaveAttribute('aria-label', 'Copiar código', { timeout: 5000 });
  });
});
