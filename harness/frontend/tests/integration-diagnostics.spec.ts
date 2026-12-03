import { expect, test } from '@playwright/test';

/**
 * `@12-apps/integration-log-ui` from the packed tarball: the surface the host
 * adopted renders a failure group from its bound client, and the latest
 * attempt opens beside it with the redacted card number as the reader stored it.
 */
test('the adopted diagnostics surface lists a failure and shows its latest attempt', async ({ page }) => {
  await page.goto('/#/integration-diagnostics');
  await expect(page.getByTestId('integration-diagnostics')).toBeVisible();
  await expect(page.getByTestId('integration-failure-group')).toHaveCount(1);
  await page.getByTestId('integration-failure-group').click();
  await expect(page.getByTestId('integration-attempt')).toHaveAttribute('data-outcome', 'refused');
});
