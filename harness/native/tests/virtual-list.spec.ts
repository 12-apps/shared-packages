import { expect, test, type Locator, type Page } from '@playwright/test';

/** FUT-7921: `VirtualList` and `VirtualGrid` through the PUBLISHED native build (FlatList). */

/** A real wheel over the list, far past its end: the browser stops it at the last row. */
const scrollToEnd = async (page: Page, list: Locator) => {
  await list.hover();
  await page.mouse.wheel(0, 100_000);
};

test('the list is as tall as asked, mounts a window of its rows, and follows the scroll', async ({ page }) => {
  await page.goto('/');
  const list = page.getByTestId('virtual-list');
  await expect(list).toBeVisible();
  expect((await list.boundingBox())?.height).toBeCloseTo(320, 0);

  await expect(list.getByText('Linha 1', { exact: true })).toBeVisible();
  await expect(list.getByText('Linha 1000', { exact: true })).toHaveCount(0);

  await scrollToEnd(page, list);
  await expect(list.getByText('Linha 1000', { exact: true })).toBeInViewport();
});

test('the grid sets three tiles a row and reaches its last tile', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByTestId('virtual-grid');
  await expect(grid).toBeVisible();
  expect((await grid.boundingBox())?.height).toBeCloseTo(320, 0);

  const first = await grid.getByText('Item 1', { exact: true }).boundingBox();
  const third = await grid.getByText('Item 3', { exact: true }).boundingBox();
  const fourth = await grid.getByText('Item 4', { exact: true }).boundingBox();
  if (first === null || third === null || fourth === null) throw new Error('the first row is not drawn');
  expect(third.y).toBeCloseTo(first.y, 0);
  expect(fourth.y).toBeGreaterThan(first.y + 40);
  await expect(grid.getByText('Item 300', { exact: true })).toHaveCount(0);

  await scrollToEnd(page, grid);
  await expect(grid.getByText('Item 300', { exact: true })).toBeInViewport();
});
