import { expect, test, type Page } from '@playwright/test';

/** FUT-7851: `Command` and `CommandPalette` through the PUBLISHED native build. */
const PIECES = [
  { name: 'Command', opener: 'command-open', host: 'command-host', field: 'command-host-input', row: 'command-item-close-day', other: 'command-item-new-order', ran: 'command close-day' },
  { name: 'CommandPalette', opener: 'palette-open', host: 'palette-host', field: 'palette-host-input', row: 'palette-host-item-close-day', other: 'palette-host-item-new-order', ran: 'palette close-day' },
];

const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('data-testid'));

for (const { name, opener, host, field, row, other, ran } of PIECES) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await page.getByTestId(opener).press('Enter');
      await expect(page.getByTestId(host)).toBeInViewport();
    });

    test('opens on its field, filters, and one press of a row runs it, closes, and gives the focus back', async ({ page }) => {
      await expect.poll(() => focusedId(page)).toBe(field);
      await expect(page.getByTestId(other)).toBeVisible();
      await page.keyboard.type('caixa');
      await expect(page.getByTestId(other)).toHaveCount(0);

      await page.getByTestId(row).click();
      await expect(page.getByTestId(host)).toHaveCount(0);
      await expect(page.getByTestId('command-ran')).toHaveText(ran);
      await expect.poll(() => focusedId(page)).toBe(opener);
    });

    test('a press outside closes it and runs nothing', async ({ page }) => {
      await page.getByTestId(`${host}-backdrop`).click({ position: { x: 5, y: 5 } });
      await expect(page.getByTestId(host)).toHaveCount(0);
      await expect(page.getByTestId('command-ran')).toHaveText('nenhum');
    });
  });
}
