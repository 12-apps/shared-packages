import { expect, test } from '@playwright/test';

/** DescriptionItem and Pagination, from the PUBLISHED native build, through react-native-web. */
for (const mode of ['light', 'dark'] as const) {
  test(`DescriptionItem shows the page and size Pagination reports, ${mode}`, async ({ page }) => {
    await page.goto(`/?mode=${mode}`);
    const shown = page.getByTestId('record-shown');
    const pages = page.getByTestId('record-pages');
    await expect(shown).toContainText('Página 1, 10 por página');
    await expect(page.getByTestId('record-horizontal')).toContainText('200');

    await pages.getByRole('button', { name: 'Go to page 2', exact: true }).click();
    await expect(shown).toContainText('Página 2, 10 por página');
    await pages.getByRole('button', { name: 'Go to next page' }).click();
    await expect(shown).toContainText('Página 3, 10 por página');

    await pages.getByRole('combobox').click();
    await page.getByRole('option', { name: '25' }).click();
    await expect(shown).toContainText('25 por página');
    await page.getByTestId('section-records').screenshot({ path: `test-results/records-${mode}.png` });
  });
}

test('a disabled Pagination refuses every press', async ({ page }) => {
  await page.goto('/');
  const buttons = page.getByTestId('record-pages-disabled').getByRole('button');
  expect(await buttons.count()).toBeGreaterThan(3);
  for (const button of await buttons.all()) await expect(button).toBeDisabled();
});
