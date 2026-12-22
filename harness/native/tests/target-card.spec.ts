import { expect, test } from '@playwright/test';

/** FUT-7062: `TargetCard` through the PUBLISHED native build. */
test('the card is one button, pressed anywhere on it', async ({ page }) => {
  await page.goto('/');
  const card = page.getByTestId('pieces-target');
  await expect(card).toHaveRole('button');
  await expect(card).toHaveAccessibleName(/^Printers/);
  await expect(card.getByRole('button')).toHaveCount(0);

  await page.getByTestId('pieces-target-presses').click();
  await expect(page.getByTestId('pieces-target-presses')).toHaveText('Opened 1 times');
});
