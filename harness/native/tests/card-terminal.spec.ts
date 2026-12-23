import { expect, test } from '@playwright/test';

/**
 * The charge screens of `@12-apps/card-terminal/react` (FUT-7302), from the
 * PUBLISHED tarball and through Metro's `react-native` condition: every screen
 * is drawn by the native pieces and answers a press.
 */
test('the charge screens draw and answer on the native build', async ({ page }) => {
  await page.goto('/');
  const section = page.getByTestId('section-card-terminal');
  await section.scrollIntoViewIfNeeded();

  await expect(page.getByTestId('terminal-wait-title')).toHaveText('Waiting for the card');
  await expect(page.getByTestId('terminal-wait-amount')).toHaveText('$20.00');
  await expect(page.getByTestId('charge-down-other-machine')).toBeVisible();

  await page.getByTestId('terminal-act-reason').fill('paid twice');
  await page.getByTestId('terminal-act-pin').fill('1234');
  await page.getByTestId('terminal-act-confirm').click();
  await expect(page.getByTestId('charge-sent')).toHaveText('paid twice 4');
  await expect(page.getByTestId('terminal-act-problem')).toContainText('Wrong PIN');

  await page.getByTestId('terminal-received-twice-give-back').click();
  await expect(page.getByTestId('terminal-received-twice-confirm-pin')).toBeVisible();

  await expect(page.getByTestId('terminal-recovered-TX-1-amount')).toHaveText('$32.00');

  await page.getByTestId('terminal-elsewhere-method-CREDIT').click();
  await page.getByTestId('terminal-elsewhere-confirm').click();
  await expect(page.getByTestId('charge-manual')).toHaveText('OTHER_MACHINE CREDIT');

  await expect(section.locator('[class*="Mui"]')).toHaveCount(0);
});
