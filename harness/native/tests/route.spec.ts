import { expect, test } from '@playwright/test';

/**
 * FUT-7307 on the native build, at the widths of a phone: a crashed route
 * reports, says so and starts over from its first state on "Tentar de novo";
 * a server list keeps its search, filter and page with no address bar.
 */
for (const width of [320, 390] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`a crashed route starts over at ${width} (${mode})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/?view=route${mode === 'dark' ? '&mode=dark' : ''}`);
      await page.getByTestId('route-add').click();
      await page.getByTestId('route-add').click();
      await expect(page.getByTestId('route-count')).toHaveText('Cliques: 2');

      await page.getByTestId('route-break').click();
      await expect(page.getByTestId('route-crashed')).toBeVisible();
      await expect(page.getByTestId('route-reported')).toHaveText('the route broke | route-boundary');
      await expect(page.getByTestId('route-count')).toHaveCount(0);
      await page.screenshot({ path: `test-results/route-crashed-${width}-${mode}.png` });

      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByTestId('route-crashed')).toHaveCount(0);
      await expect(page.getByTestId('route-count')).toHaveText('Cliques: 0');
    });

    test(`a list keeps its search without an address bar at ${width} (${mode})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const address = `/?view=route${mode === 'dark' ? '&mode=dark' : ''}`;
      await page.goto(address);
      const search = page.getByTestId('list-search');
      const table = page.getByTestId('comandas');
      await expect(search).toHaveText('-');
      await expect(table.getByText('Comanda 1', { exact: true })).toBeVisible();

      await page.getByTestId('comandas-quick-fechadas').click();
      await expect(search).toHaveText('situacao=fechada');
      await expect(table.getByText('Comanda 2', { exact: true })).toHaveCount(0);

      const collapsed = page.getByTestId('comandas-search-all-collapsed');
      if (await collapsed.isVisible()) await collapsed.click();
      await page.getByTestId('comandas-search-all').fill('Comanda 4');
      await expect(search).toHaveText('q=Comanda+4&situacao=fechada');
      await expect(table.getByText('Comanda 40', { exact: true })).toBeVisible();
      await expect(table.getByText('Comanda 1', { exact: true })).toHaveCount(0);
      await table.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/route-list-${width}-${mode}.png` });
      await expect(page).toHaveURL(address);
    });
  }
}
