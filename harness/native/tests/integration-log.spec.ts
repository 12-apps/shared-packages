import { expect, test, type Page } from '@playwright/test';

/**
 * The integration diagnostics screen on the native build (FUT-7303): a phone
 * lists the failures, opens one over the list, reads its exchange and its
 * timeline, and goes back. Nothing it draws is wider than the phone.
 */
for (const width of [320, 390]) {
  test(`walks the diagnostics screen at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=integration-log');

    const row = page.getByTestId('integration-failure-group').filter({ hasText: 'charge.create' });
    await expect(row).toBeVisible();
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

/** Opens a select and clicks one of its options where the option is drawn: a list under the content fails here. */
async function pick(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
}

for (const width of [320, 390, 900, 1280]) {
  test(`picks a store, an integration and a correlation id at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=integration-log');
    const rows = page.getByTestId('integration-failure-group');
    await expect(rows).toHaveCount(2);

    await pick(page, 'Integration', 'acme-pay');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('charge.create');

    await rows.click();
    await page.getByTestId('integration-tab-timeline').click();
    await expect(page.getByTestId('integration-timeline-row')).toHaveCount(2);
    await pick(page, 'Correlation', 'payment pay_7Hq1');
    await expect(page.getByTestId('integration-timeline-row')).toHaveCount(1);

    await pick(page, 'Integration', 'All integrations');
    await expect(rows).toHaveCount(2);
    await pick(page, 'Store', 'South store');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('invoice.issue');
  });
}
