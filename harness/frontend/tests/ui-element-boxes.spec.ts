import { expect, test } from '@playwright/test';

/** FUT-7895: the element boxes through the PUBLISHED web build, with a real keyboard. */
test('the form is a form: Enter and its button submit it, a plain button does not', async ({ page }) => {
  await page.goto('/#/ui-element-boxes');
  const form = page.getByRole('form', { name: 'Postal code' });
  await expect(form).toHaveCSS('flex-direction', 'column');
  const tag = (id: string) => page.getByTestId(id).evaluate((el) => el.tagName);
  expect(await tag('element-form')).toBe('FORM');
  expect(await tag('element-input')).toBe('INPUT');
  expect(await tag('element-image')).toBe('IMG');
  expect(await tag('element-submit')).toBe('BUTTON');

  // Tab reaches each button and skips the disabled one; Space presses, with the ring asked for.
  await form.getByRole('button', { name: 'Mon' }).press('Tab');
  const tuesday = form.getByRole('button', { name: 'Tue' });
  await expect(tuesday).toHaveCSS('outline-width', '3px');
  await page.keyboard.press('Space');
  await expect(tuesday).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('element-sent')).toHaveText('Nothing sent');
  await page.keyboard.press('Tab');
  await page.keyboard.type('01310');
  await expect(page.getByTestId('element-input')).toHaveValue('01310');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('element-sent')).toHaveText('Sent 01310 on Tue');
  await form.getByRole('button', { name: 'Mon' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('element-sent')).toHaveText('Sent 01310 on Mon');
});

test('a file input takes a file, and the image is drawn at its size', async ({ page }) => {
  await page.goto('/#/ui-element-boxes');
  await page.getByLabel('Photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('a') });
  await expect(page.getByTestId('element-photo')).toHaveText('a.png');
  const box = await page.getByRole('img', { name: 'A pizza' }).boundingBox();
  expect([box?.width, box?.height]).toEqual([80, 60]);
});

test('a link is an anchor: Enter and a click go to the router, a modified click to a new tab', async ({ page, context }) => {
  await page.goto('/#/ui-element-boxes');
  const row = page.getByRole('link', { name: 'Order 7 Table 4' });
  const last = page.getByTestId('element-link-last');
  await expect(row).toHaveAttribute('href', '#/ui-element-boxes?at=/orders/7');
  await expect(row).toHaveCSS('flex-direction', 'row');

  await page.getByTestId('element-file').press('Tab');
  await expect(row).toBeFocused();
  await expect(row).toHaveCSS('outline-width', '3px');
  await page.keyboard.press('Enter');
  await expect(last).toHaveText('Pushed /orders/7');
  await page.getByRole('link', { name: 'This screen' }).click();
  await expect(last).toHaveText('Replaced /orders');

  const [tab] = await Promise.all([context.waitForEvent('page'), row.click({ modifiers: ['ControlOrMeta'] })]);
  expect(tab.url()).toContain('#/ui-element-boxes?at=/orders/7');
  await expect(last).toHaveText('Replaced /orders');
  await expect(page).toHaveURL(/#\/ui-element-boxes$/);
  await page.getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveURL(/at=help$/);
});
