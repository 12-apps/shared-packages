import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

const open = async (page: Page, width: number, query: string): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=tenant-lifecycle${query}`);
};

/** The lifecycle screens on the native build: the owner closes and reopens, the platform archives, a refusal stays in sight. */
for (const width of [320, 390]) {
  test(`closes and reopens a workspace at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '');
    await expect(page.getByTestId('close-act')).toBeVisible();
    await testInfo.attach('page', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);

    await page.getByTestId('close-workspace-open').click();
    await page.getByLabel('Why').fill('We moved away');
    await page.getByLabel('Name of the workspace').fill('North workspace');
    await testInfo.attach('dialog', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('close-workspace-dialog').getByRole('button', { name: 'Close the workspace' }).click();

    await expect(page.getByTestId('close-closing')).toContainText('2026-12-26');
    await expect(page.getByTestId('closing-banner')).toContainText('You can read, not change.');
    await testInfo.attach('closing', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('close-reopen').click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('The workspace is open again');
  });

  test(`goes to what blocks the closing at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=blocked');
    const go = page.getByTestId('close-blocker-orders-go');
    await expect(go).toBeVisible();
    await testInfo.attach('blocked', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await go.click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('went to /w/north/orders');
  });

  test(`archives and restores at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=platform');
    await page.getByTestId('archive-open').click();
    await page.getByLabel('Why').fill('Asked by phone');
    await testInfo.attach('panel', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('archive-confirm').click();
    await expect(page.getByTestId('archive-archived')).toContainText('Ana');
    await testInfo.attach('archived', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('archive-restore').click();
    await expect(page.getByTestId('archive-open')).toBeVisible();
  });

  test(`brings the refusal of an archive into view at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=tenant-lifecycle&screen=platform&state=refused');
    await page.getByTestId('archive-open').click();
    await page.getByLabel('Why').fill('Asked by phone');
    await page.setViewportSize({ width, height: 420 });
    await page.getByTestId('archive-confirm').click();
    await expect(page.getByTestId('archive-error')).toBeInViewport({ ratio: 0.9 });
    await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test(`sends a member kept out to another workspace at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=gone');
    await testInfo.attach('gone', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'Enter another workspace' }).click();
    await expect(page.getByTestId('lifecycle-note')).toHaveText('went to /w/south');
  });
}
