import { expect, test } from '@playwright/test';

/**
 * The integration diagnostics screen on the native build (FUT-7303): a phone
 * lists the failures, opens one over the list, reads its exchange and its
 * timeline, and goes back. Nothing it draws is wider than the phone.
 */
for (const width of [320, 390]) {
  test(`walks the diagnostics screen at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=integration-log');

    const row = page.getByTestId('integration-failure-group');
    await expect(row).toContainText('charge.create');
    await testInfo.attach('list', { body: await page.screenshot(), contentType: 'image/png' });
    await row.click();

    await expect(page.getByTestId('integration-exchange-request')).toContainText('https://api.provider.test/charges');
    await expect(page.getByTestId('integration-exchange-response')).toContainText('UNAUTHORIZED');
    await testInfo.attach('detail', { body: await page.screenshot(), contentType: 'image/png' });

    await page.getByTestId('integration-tab-timeline').click();
    await expect(page.getByTestId('integration-timeline-row')).toHaveCount(2);
    await testInfo.attach('timeline', { body: await page.screenshot(), contentType: 'image/png' });
    const rightEdge = await page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
    expect(rightEdge).toBeLessThanOrEqual(width);

    await page.getByRole('button', { name: /Failures/ }).click();
    await expect(page.getByTestId('integration-exchange-request')).toHaveCount(0);
    await expect(row).toBeVisible();
  });
}
