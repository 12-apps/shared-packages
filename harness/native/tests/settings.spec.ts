import { expect, test } from '@playwright/test';

/** FUT-7846: the setting cards, through the PUBLISHED native build. */
test('a card opens in place, keeps a refused save, and closes on a good one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Editar Nome da loja' }).click();
  const field = page.getByTestId('store-name-field');
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself
  await expect(field).toBeFocused();

  await field.fill('');
  await page.getByTestId('store-name-save').click();
  await expect(page.getByTestId('store-name-error')).toBeVisible();

  await field.fill('Loja Norte');
  await page.getByTestId('store-name-save').click();
  await expect(page.getByTestId('store-name-summary')).toHaveText('Loja Norte');
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself
  await expect(page.getByTestId('store-name-edit')).toBeFocused();
});

test('Escape in the field throws the edit away', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('store-name-edit').click();
  await page.getByTestId('store-name-field').fill('Outra');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('store-name-summary')).toHaveText('Loja Centro');
});

test('a summary is cut at two lines, and the [i] shows the rest', async ({ page }) => {
  await page.goto('/');
  const summary = page.getByTestId('after-hours-summary');
  const line = parseFloat(await summary.evaluate((element) => getComputedStyle(element).lineHeight));
  expect((await summary.boundingBox())?.height).toBeCloseTo(line * 2, 0);
  await page.getByRole('button', { name: 'Ver o texto inteiro', exact: true }).click();
  await expect(page.getByText('na ordem em que chegaram.')).toHaveCount(2);
});

test('the grid takes its columns from its width, and an open card takes the row', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto('/');
  const card = page.getByTestId('store-name');
  const beside = page.getByTestId('after-hours');
  const [first, second] = [await card.boundingBox(), await beside.boundingBox()];
  expect(second?.y).toBe(first?.y);
  expect(second?.height).toBeCloseTo(first?.height ?? 0, 0);

  await page.getByTestId('store-name-edit').click();
  const grid = await page.getByTestId('settings-grid').boundingBox();
  expect((await card.boundingBox())?.width).toBeCloseTo(grid?.width ?? 0, 0);
});

test('a group lights its rows once it is on', async ({ page }) => {
  await page.goto('/');
  const daily = page.getByRole('switch', { name: 'Todos os dias', includeHidden: true });
  await expect(daily).toBeDisabled();
  await page.getByRole('switch', { name: 'Cópia de segurança' }).click();
  await expect(daily).toBeEnabled();
});
