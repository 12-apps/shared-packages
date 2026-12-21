import { expect, test } from '@playwright/test';

/** FUT-7062: `TargetCard` through the PUBLISHED web build. */
test('the whole card is the heading button’s target, with one tab stop', async ({ page }) => {
  await page.goto('/#/ui-layout-pieces');
  const card = page.getByTestId('pieces-target');
  await expect(card.getByRole('button')).toHaveCount(1);
  await expect(card.getByRole('heading', { level: 2, name: 'Printers' })).toBeVisible();

  // A press on the text under the heading lands on the button's cover.
  await page.getByTestId('pieces-target-presses').click({ force: true });
  await expect(page.getByTestId('pieces-target-presses')).toHaveText('Opened 1 times');

  await card.getByRole('button', { name: 'Printers' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pieces-target-presses')).toHaveText('Opened 2 times');
  await expect(card).toHaveCSS('outline-style', 'solid');
});
