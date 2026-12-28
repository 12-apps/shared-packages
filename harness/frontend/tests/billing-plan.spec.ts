import { expect, test } from '@playwright/test';

/**
 * `@12-apps/billing/react` from its tarball: the screen mounts, a change goes
 * to the host's callback and comes back as pending, and it can be undone.
 */
test('the plan screen schedules a change for the next charge and undoes it', async ({ page }) => {
  await page.goto('/#/billing-plan');
  await expect(page.getByTestId('billing-total')).toHaveText('$40.00');

  await page.getByTestId('billing-change-plan').click();
  await expect(page.getByTestId('billing-change-dialog')).toBeVisible();
  await page.getByTestId('billing-confirm-change').click();
  await expect(page.getByTestId('billing-pending')).toContainText(
    'Moves to Team, yearly on 2030-02-01',
  );
  await expect(page.getByTestId('billing-change-dialog')).toBeHidden();

  await page.getByTestId('billing-undo').click();
  await expect(page.getByTestId('billing-pending')).toBeHidden();
});
