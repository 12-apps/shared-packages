import { expect, test } from '@playwright/test';

/**
 * The native `TableFilter` from the PUBLISHED tarball. The harness window is
 * 420 wide, under the theme's `sm`, so the panel covers the whole layout there;
 * at 1280 it takes its 280 beside the list.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`the filter panel covers the list and applies its filters (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const applied = page.getByTestId('filter-applied');
    const panel = page.getByRole('complementary', { name: 'Filtros' });
    await page.getByTestId('filter-trigger').scrollIntoViewIfNeeded();
    await expect(applied).toHaveText('- | - | -..-');
    await expect(panel).toHaveCount(0);

    await page.getByTestId('filter-trigger').click();
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await panel.boundingBox())?.width ?? 0).toBeGreaterThan(300);

    const keyword = page.getByTestId('filter-keyword');
    await keyword.fill('arroz');
    await expect(applied).toHaveText('- | - | -..-');
    await keyword.press('Enter');
    await expect(applied).toHaveText('arroz | - | -..-');

    await page.getByRole('checkbox', { name: 'Petiscos (7)' }).click();
    await page.getByTestId('filter-price-min').fill('20');
    await page.getByTestId('filter-price-max').fill('5,5');
    await expect(applied).toHaveText('arroz | snacks | 20..5.5');
    await expect(page.getByTestId('filter-price-error')).toBeVisible();
    await page.getByTestId('section-table-filter').screenshot({ path: `test-results/table-filter-${mode}.png` });

    await page.getByTestId('filter-clear').click();
    await expect(applied).toHaveText('- | - | -..-');
    await expect(page.getByTestId('filter-price-error')).toHaveCount(0);

    await page.getByTestId('filter-trigger').click();
    await expect(panel).toHaveCount(0);
  });
}

test('the filter panel takes 280 beside the list in a wide window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.getByTestId('filter-trigger').click();
  const panel = page.getByRole('complementary', { name: 'Filtros' });
  await expect.poll(async () => (await panel.boundingBox())?.width).toBe(280);
  await expect(page.getByTestId('filter-applied')).toBeInViewport();
});
