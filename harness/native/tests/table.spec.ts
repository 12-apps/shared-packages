import { expect, test, type Locator } from '@playwright/test';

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

/** Whether two laid-out boxes share any pixel. */
const overlaps = async (a: Locator, b: Locator): Promise<boolean> => {
  const [one, two] = [await a.boundingBox(), await b.boundingBox()];
  if (!one || !two) throw new Error('a box is not laid out');
  return one.x < two.x + two.width && two.x < one.x + one.width && one.y < two.y + two.height && two.y < one.y + one.height;
};

/** Every shown header label's laid-out box against the toggle's: none may sit under it. */
const labelsUnderToggle = async (table: Locator): Promise<string[]> => {
  const toggle = table.getByRole('button', { name: 'Show or hide columns' });
  const under: string[] = [];
  for (const label of ['Pedido', 'Cliente', 'Total', 'Canal', 'Pagamento', 'Observação']) {
    const text = table.getByTestId('table-responsive-header').getByText(label, { exact: true });
    if ((await text.count()) === 1 && (await overlaps(text, toggle))) under.push(label);
  }
  return under;
};

test('the column toggle never covers a header label, with every column or a hidden one shown again', async ({ page }) => {
  await page.goto('/');
  const table = page.getByTestId('table-responsive');
  await table.scrollIntoViewIfNeeded();
  await expect(table.getByText('Pedido', { exact: true })).toBeVisible();
  expect(await labelsUnderToggle(table)).toEqual([]);

  await table.getByRole('button', { name: 'Show or hide columns' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Observação' }).click();
  await page.keyboard.press('Escape');
  await expect(table.getByText('Observação', { exact: true })).toBeVisible();
  expect(await labelsUnderToggle(table)).toEqual([]);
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
