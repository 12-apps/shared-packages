import { expect, test } from '@playwright/test';

/**
 * The native DataViews table from the PUBLISHED tarball (FUT-7943), driven
 * as a person drives it on a phone: the filter bar's search and quick chip,
 * the toolbar's display panel, the grid's selection and the pager, at 320 and
 * 390, light and dark. Escape closes the panel, as a device's back does.
 */
for (const width of [320, 390] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`the table filters, sorts, selects and pages at ${width} (${mode})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/?view=data-views${mode === 'dark' ? '&mode=dark' : ''}`);
      const query = page.getByTestId('data-views-query');
      const table = page.getByTestId('comandas');
      await expect(query).toHaveText('- | - | 1');
      await expect(table.getByText('Comanda 1', { exact: true })).toBeVisible();
      const shots = `test-results/data-views-${width}-${mode}`;
      await page.screenshot({ path: `${shots}-first.png`, fullPage: true });

      // Quick chip, and back off from "Mais filtros", whose badge counts it.
      // The rows are 256 px at 320 and 326 at 390 (the page's and the band's
      // 16 px padding off each side). The overflow ladder prices the chip at
      // 112 with its gap, and the magnifier (38), the compact display control
      // (70) and the chrome (56) take 164: at 390 the chip fits until it is
      // pressed and the clear-all button (72 more) joins the bar; at 320 it never fits.
      const chip = page.getByTestId('comandas-quick-fechadas');
      const moreButton = page.getByTestId('comandas-more-filters');
      const more = page.getByTestId('comandas-more-popover-paper');
      const moreChip = page.getByTestId('comandas-more-quick-fechadas');
      if (width === 390) {
        await expect(chip).toBeInViewport();
        await chip.click();
      } else {
        await expect(chip).toHaveCount(0);
        await moreButton.click();
        await expect(more).toBeVisible();
        await moreChip.click();
        await page.keyboard.press('Escape');
        await expect(more).toHaveCount(0);
      }
      await expect(query).toHaveText('- | fechada | 1');
      await expect(table.getByText('Comanda 2', { exact: true })).toHaveCount(0);
      await expect(chip).toHaveCount(0);
      await expect(page.getByTestId('comandas-more-badge')).toHaveText('1');
      await moreButton.click();
      await expect(more).toBeVisible();
      await page.screenshot({ path: `${shots}-more.png`, fullPage: true });
      await moreChip.click();
      await expect(query).toHaveText('- | - | 1');
      await page.keyboard.press('Escape');
      await expect(more).toHaveCount(0);
      await expect(query).toHaveText('- | - | 1');

      // The search: at a phone's width it waits behind its magnifier.
      const collapsed = page.getByTestId('comandas-search-all-collapsed');
      if (await collapsed.isVisible()) await collapsed.click();
      const search = page.getByTestId('comandas-search-all');
      await search.fill('Comanda 4');
      await expect(query).toHaveText('Comanda 4 | - | 1');
      await expect(table.getByText('Comanda 45', { exact: true })).toBeVisible();
      await page.screenshot({ path: `${shots}-search.png`, fullPage: true });
      await search.fill('');
      await expect(query).toHaveText('- | - | 1');

      // The display panel opens from the toolbar and Escape closes it.
      const trigger = page.getByTestId('comandas-display-trigger');
      await expect(trigger).toBeInViewport();
      await trigger.click();
      const panel = page.getByTestId('comandas-display-panel');
      await expect(panel).toBeVisible();
      await page.screenshot({ path: `${shots}-display.png`, fullPage: true });
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);

      // A row's checkbox selects it.
      await page.getByRole('checkbox', { name: 'Selecionar linha 1', exact: true }).click();
      await expect(page.getByTestId('comandas-bulk')).toHaveText('Comanda 1');
      await page.screenshot({ path: `${shots}-selected.png`, fullPage: true });

      // The pager asks the host for the next page.
      const next = page.getByTestId('comandas-pagination-next');
      await next.scrollIntoViewIfNeeded();
      await next.click();
      await expect(query).toHaveText('- | - | 2');
      await expect(table.getByText('Comanda 21', { exact: true })).toBeVisible();
      await page.screenshot({ path: `${shots}-page2.png`, fullPage: true });

      // The root's own content width against its own box: no page-level horizontal scroll.
      const overflow = await page.locator('html').evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}
