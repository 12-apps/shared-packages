import { expect, test } from '@playwright/test';

/**
 * The management screen of `@12-apps/feature-flags/react` as Metro resolved it
 * from the PUBLISHED tarball under the `react-native` condition: every control
 * against an in-memory client, in both themes, with nothing on the console.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`the native feature flags screen runs a cohort, ${mode}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(`/?view=feature-flags&mode=${mode}`);
    await expect(page.getByTestId('ff-flag-list')).toBeVisible();
    await expect(page.locator('table, form')).toHaveCount(0);
    await expect(page.getByTestId('ff-select-prompt')).toBeVisible();
    await expect(page.getByTestId('ff-orphans')).toContainText('retired-flag — 2');

    await page.getByTestId('ff-flag-offline-mode').click();
    await expect(page.getByTestId('ff-grants-empty')).toBeVisible();

    await page.getByTestId('ff-flag-new-dashboard').click();
    await expect(page.getByTestId('ff-grant-ana')).toContainText('Ana Souza');

    // Nothing is wider than the phone, the long address included.
    const wide = await page.getByTestId('ff-grants').evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);

    await page.getByTestId('ff-next').click();
    await expect(page.getByTestId('ff-grant-tester-4')).toBeVisible();
    await expect(page.getByTestId('ff-next')).toBeDisabled();
    await page.getByTestId('ff-prev').click();
    await expect(page.getByTestId('ff-grant-ana')).toBeVisible();

    await expect(page.getByTestId('ff-add-submit')).toBeDisabled();
    await page.getByTestId('ff-add-email').fill('not-an-email');
    await expect(page.getByTestId('ff-add-submit')).toBeDisabled();
    await page.getByTestId('ff-add-email').fill('nobody@harness.dev');
    await page.getByTestId('ff-add-submit').click();
    await expect(page.getByTestId('ff-error')).toContainText('No account uses this email.');

    await page.getByTestId('ff-add-email').fill('clara@harness.dev');
    await page.getByTestId('ff-add-note').fill('Second cohort');
    // The keyboard's return key, from the field typed last.
    await page.getByTestId('ff-add-note').press('Enter');
    await expect(page.getByTestId('ff-grant-clara')).toContainText('Second cohort');
    await expect(page.getByTestId('ff-error')).toHaveCount(0);

    await page.getByTestId('ff-toggle-clara').click();
    await expect(page.getByTestId('ff-toggle-clara')).toHaveText('Enable');
    await page.getByTestId('ff-revoke-clara').click();
    await expect(page.getByTestId('ff-grant-clara')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
}
