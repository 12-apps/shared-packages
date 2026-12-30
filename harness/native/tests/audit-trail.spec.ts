import { expect, test } from '@playwright/test';

/**
 * The audit trail on the native build (FUT-7309): the actor over the action,
 * every name whole and readable at a phone's width, whatever its length.
 */
for (const width of [320, 390]) {
  test(`draws the trail at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=audit-trail');

    await expect(page.locator('[data-testid^="audit-log-actor-action-trail-"]')).toHaveCount(3);
    await expect(page.getByTestId('audit-log-action-trail-0')).toHaveText('Lamp extinguished');
    await testInfo.attach('trail', { body: await page.screenshot(), contentType: 'image/png' });

    // The cell clips what is past it: no name reaches its edge, so none is cut.
    const past = await page.locator('[data-testid^="audit-log-actor-trail-"]').evaluateAll((names) =>
      names.map((name) => {
        const words = document.createRange();
        words.selectNodeContents(name);
        const cell = name.closest('[role="cell"], [role="rowheader"]');
        if (!cell) throw new Error('a name outside a cell');
        return Math.round(words.getBoundingClientRect().right - cell.getBoundingClientRect().right);
      }),
    );
    expect(past).toHaveLength(3);
    for (const px of past) expect(px).toBeLessThanOrEqual(0);

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
    const pageScroll = await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
    expect(pageScroll).toBe(0);
  });
}
