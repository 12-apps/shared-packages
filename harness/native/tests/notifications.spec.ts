import { expect, test, type Page } from '@playwright/test';

/**
 * The bell, the panel and the preferences screen of
 * `@12-apps/notifications/react` as Metro resolved them from the PUBLISHED
 * tarball under the `react-native` condition, with nothing on the console.
 */
async function open(page: Page, mode = 'light'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?view=notifications&mode=${mode}`);
  await expect(page.getByTestId('notification-prefs-view')).toBeVisible();
  return errors;
}

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`the panel and the preferences fit a ${width} px screen, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page, mode);
    await page.screenshot({ path: `test-results/notifications-page-${width}-${mode}.png` });

    await page.getByTestId('notifications-bell').click();
    const row = page.getByRole('button', { name: 'Resultado do exame pronto para retirada (não lido)' });
    await expect(row).toBeInViewport();
    const card = page.getByTestId('live-activity-visit-42');
    await expect(card).toBeInViewport({ ratio: 0.99 });
    // The press area is the whole card, its lane included.
    const [cardBox, pressBox] = [await card.boundingBox(), await page.getByTestId('live-activity-open-visit-42').boundingBox()];
    expect(pressBox?.height ?? 0).toBeGreaterThan((cardBox?.height ?? Infinity) - 4);
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/notifications-panel-${width}-${mode}.png` });
    expect(errors).toEqual([]);
  });
}

test('a press on the lane of a live card opens its subject', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await open(page);
  await page.getByTestId('notifications-bell').click();
  const lane = await page.getByTestId('live-activity-steps-visit-42').boundingBox();
  if (!lane) throw new Error('the lane has no box');
  await page.mouse.click(lane.x + lane.width / 2, lane.y + 12);
  await expect(page.getByTestId('notifications-opened')).toHaveText('Aberto: /consultas/42');
});

test('the device permission is asked for at the press', async ({ page }) => {
  await open(page);
  await page.getByTestId('web-push-enable').click();
  await expect(page.getByText('Este aparelho está recebendo avisos.')).toBeVisible();
});
