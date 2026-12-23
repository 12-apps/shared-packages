import { expect, test } from '@playwright/test';

/** FUT-7895: the element boxes through the PUBLISHED native build. */
test('a submitting button runs the form, a plain one does not, and each control is its own', async ({ page }) => {
  await page.goto('/');
  const form = page.getByTestId('element-form');
  // `accessible` would make the form one element for a screen reader; on react-native-web that is a tab stop.
  await expect(form).not.toHaveAttribute('tabindex');
  await expect(form.getByRole('button')).toHaveCount(4);

  await form.getByRole('button', { name: 'Tue' }).click();
  await expect(form.getByRole('button', { name: 'Tue' })).toHaveAttribute('aria-selected', 'true');
  await expect(form.getByRole('button', { name: 'Wed' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('element-sent')).toHaveText('Nothing sent');

  await form.getByRole('textbox', { name: 'Code' }).fill('01310');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('element-sent')).toHaveText('Sent 01310 on Tue');
  await expect(page.getByTestId('element-image')).toHaveCSS('width', '80px');
});

test('a link is an anchor that Enter and a press send to the navigator', async ({ page, context }) => {
  await page.goto('/');
  const row = page.getByRole('link', { name: 'Order 7 Table 4' });
  const last = page.getByTestId('element-link-last');
  expect(await row.evaluate((el) => el.tagName)).toBe('A');
  await row.press('Enter');
  await expect(last).toHaveText('Pushed /orders/7');
  await page.getByRole('link', { name: 'This screen' }).click();
  await expect(last).toHaveText('Replaced /orders');

  const [tab] = await Promise.all([context.waitForEvent('page'), row.click({ modifiers: ['ControlOrMeta'] })]);
  expect(tab.url()).toContain('at=/orders/7');
  await expect(last).toHaveText('Replaced /orders');
  await page.getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveURL(/#help$/);
});
