import { expect, test } from '@playwright/test';

/** FUT-7904: the `Table` virtual rows and its column menu through the PUBLISHED native build (FlatList). */

test('a thousand virtual rows mount a window, and a wheel scroll reaches the last one', async ({ page }) => {
  await page.goto('/');
  const table = page.getByTestId('table-virtual');
  await table.scrollIntoViewIfNeeded();
  await expect(table.getByText('#1', { exact: true })).toBeVisible();
  await expect(table.getByText('#1000', { exact: true })).toHaveCount(0);

  await table.getByText('#2', { exact: true }).hover();
  await page.mouse.wheel(0, 100_000);
  await expect(table.getByText('#1000', { exact: true })).toBeInViewport();
});

test('a phone hides the low-priority columns, and the column menu brings one back', async ({ page }) => {
  await page.goto('/');
  const table = page.getByTestId('table-responsive');
  await table.scrollIntoViewIfNeeded();
  await expect(table.getByText('Pedido', { exact: true })).toBeVisible();
  await expect(table.getByText('Observação', { exact: true })).toHaveCount(0);

  await table.getByRole('button', { name: 'Show or hide columns' }).click();
  const note = page.getByRole('menuitemcheckbox', { name: 'Observação' });
  await expect(note).toHaveAttribute('aria-checked', 'false');
  await note.click();
  await expect(table.getByText('Observação', { exact: true })).toBeVisible();
  await expect(note).toHaveAttribute('aria-checked', 'true');
  // The menu stays open for the next toggle (`closeOnItemClick={false}`), as on the web; Escape closes it.
  await expect(note).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(note).toHaveCount(0);
});
