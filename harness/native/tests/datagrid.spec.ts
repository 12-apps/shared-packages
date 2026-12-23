import { expect, test } from '@playwright/test';

/** FUT-7813: the native `DataGrid` through the PUBLISHED native build. */

test('the grid is a named grid whose header and body cells line up, with the pinned row first', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByTestId('datagrid-orders');
  await grid.scrollIntoViewIfNeeded();
  await expect(grid).toHaveAttribute('role', 'grid');
  await expect(grid).toHaveAttribute('aria-label', 'Pedidos');
  await expect(grid).toHaveAttribute('aria-rowcount', '5');

  const header = await grid.getByTestId('datagrid-orders-header-total').boundingBox();
  const cell = await grid.getByTestId('datagrid-orders-cell-0-total').boundingBox();
  if (header === null || cell === null) throw new Error('the total column is not drawn');
  expect(cell.x).toBeCloseTo(header.x, 0);
  expect(cell.width).toBeCloseTo(header.width, 0);

  await expect(grid.getByTestId('datagrid-orders-row-0')).toHaveAttribute('data-pinned', 'true');
  await expect(grid.getByTestId('datagrid-orders-cell-0-pedido')).toContainText('#1002');
});

test('sorts, selects and expands through named controls', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByTestId('datagrid-orders');
  await grid.scrollIntoViewIfNeeded();

  await grid.getByRole('button', { name: 'Ordenar por Cliente' }).click();
  await expect(grid.getByTestId('datagrid-orders-header-cliente')).toHaveAttribute('aria-sort', 'ascending');

  await grid.getByRole('checkbox', { name: 'Selecionar linha 2' }).click();
  await expect(grid.getByTestId('datagrid-orders-row-1')).toHaveAttribute('aria-selected', 'true');

  await grid.getByTestId('datagrid-orders-row-0-expand').click();
  await expect(grid.getByTestId('datagrid-orders-row-0-detail')).toBeVisible();
});

test('a long list mounts a window of its rows, and keeps every amount whole', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByTestId('datagrid-long');
  await grid.scrollIntoViewIfNeeded();
  await expect(grid).toHaveAttribute('aria-rowcount', '301');
  const rows = await grid.locator('[data-slot="row"]').count();
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThan(100);
  await expect(grid.getByTestId('datagrid-long-cell-0-total')).toContainText('1.234,56');
});
