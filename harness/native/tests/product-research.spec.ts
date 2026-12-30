import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

/** The research screens on the native build: a phone searches, reads the offers and a caveat, and reads again. */
for (const width of [320, 390]) {
  test(`walks a research at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=product-research');
    await expect(page.getByTestId('research-history-open-req-1')).toBeVisible();
    await testInfo.attach('home', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);

    await page.getByTestId('research-term').fill('Sparkling water');
    await page.getByTestId('research-submit').click();
    await expect(page.getByTestId('best-offer-total')).toContainText('85');
    await expect(page.getByTestId('source-status-reason-src-2')).toContainText('HTTP 503');
    await testInfo.attach('run', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    const card = await page.getByTestId('best-offer-card').boundingBox();
    expect((card?.x ?? 0) + (card?.width ?? Infinity)).toBeLessThanOrEqual(width);
  });

  test(`offers a second read at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=product-research&read=fails');
    const retry = page.getByTestId('research-run-retry');
    await expect(retry).toBeVisible();
    await testInfo.attach('error', { body: await page.screenshot(), contentType: 'image/png' });
    await retry.click();
    await expect(page.getByTestId('research-run-error')).toContainText('no connection');
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });
}
