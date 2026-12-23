import { expect, test, type Page } from '@playwright/test';

/** THE APP HEADER AND THE PAGE ACTIONS OF THE NATIVE BUILD, DRIVEN from the PUBLISHED tarball. */

const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const boxOf = async (page: Page, testId: string): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} is not on the page`);
  return box;
};

const open = async (page: Page, width: number, mode: 'light' | 'dark'): Promise<void> => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/?view=overlays&mode=${mode}`);
  await page.getByTestId('section-app-header').scrollIntoViewIfNeeded();
};

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390] as const) {
    test(`a long name gives way to the bar's buttons at ${width}, ${mode}`, async ({ page }) => {
      await open(page, width, mode);
      const [bar, back, store, action] = [
        await boxOf(page, 'bar'),
        await boxOf(page, 'bar-back'),
        await boxOf(page, 'store'),
        await boxOf(page, 'bar-new'),
      ];
      expect(back.x + back.width).toBeLessThanOrEqual(store.x);
      expect(store.x + store.width).toBeLessThanOrEqual(action.x);
      expect(action.x + action.width).toBeLessThanOrEqual(bar.x + bar.width);
      expect(store.width).toBeGreaterThan(40);
      await page.getByTestId('section-app-header').screenshot({ path: `${SHOTS}/app-header-${mode}-${width}.png` });
    });

    test(`the name opens the details sheet, and its action closes it, at ${width}, ${mode}`, async ({ page }) => {
      await open(page, width, mode);
      await page.getByTestId('store').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByTestId('store-details-row')).toHaveCount(3);
      const action = await boxOf(page, 'store-details-action');
      expect(action.y + action.height).toBeLessThanOrEqual(900);
      expect(action.x + action.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `${SHOTS}/app-header-details-${mode}-${width}.png` });
      await page.getByTestId('store-details-action').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test(`the second action onwards share a menu at ${width}, ${mode}`, async ({ page }) => {
      await open(page, width, mode);
      const edit = await boxOf(page, 'page-edit');
      const more = await boxOf(page, 'page-more-trigger');
      expect(edit.x + edit.width).toBeLessThanOrEqual(more.x);
      await expect(page.getByTestId('page-print')).toHaveCount(0);
      await page.getByTestId('page-more-trigger').click();
      await expect(page.getByTestId('page-copy')).toBeVisible();
      await expect(page.getByTestId('page-hidden')).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/header-actions-menu-${mode}-${width}.png` });
      await page.getByTestId('page-print').click();
      await expect(page.getByTestId('page-chosen')).toHaveText('Escolheu Imprimir');
      await expect(page.getByTestId('page-print')).toHaveCount(0);
    });
  }
}

test('Escape closes the details', async ({ page }) => {
  await open(page, 390, 'light');
  await page.getByTestId('store').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('store-details-row')).toHaveCount(0);
});
