import { expect, test, type Page } from '@playwright/test';

/** FUT-7854: `NavigationMenu` through the PUBLISHED native build. */
const boxOf = async (page: Page, id: string) => {
  const box = await page.getByTestId(id).boundingBox();
  if (box === null) throw new Error(`${id} is not on screen`);
  return { left: box.x, top: box.y, width: box.width, height: box.height, bottom: box.y + box.height };
};

test('a column is as tall as its parent, and its rows scroll inside it', async ({ page }) => {
  await page.goto('/');
  const column = page.getByTestId('navigation-menu-column');
  await column.scrollIntoViewIfNeeded();
  const host = await boxOf(page, 'navigation-menu-host');
  expect((await boxOf(page, 'navigation-menu-column')).height).toBeCloseTo(host.height, 0);

  const last = column.getByText('Categoria 20');
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test('a submenu of a bar opens under its row, and an item of it closes it', async ({ page }) => {
  await page.goto('/');
  const row = page.getByTestId('navigation-menu-item-reports');
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  const paper = page.getByTestId('navigation-menu-flyout-reports-paper');
  await expect(paper).toBeVisible();
  const under = await boxOf(page, 'navigation-menu-item-reports');
  expect((await boxOf(page, 'navigation-menu-flyout-reports-paper')).left).toBeCloseTo(under.left, 0);

  await page.getByTestId('navigation-menu-item-sales').click();
  await expect(paper).toBeHidden();
});

test('the sections of mega share the lines of its width, none past its edge', async ({ page }) => {
  await page.goto('/');
  const menu = await boxOf(page, 'navigation-menu-mega');
  for (const id of ['section-0', 'section-1', 'section-2']) {
    const section = await boxOf(page, `navigation-menu-section-${id}`);
    expect(section.left).toBeGreaterThanOrEqual(menu.left);
    expect(section.left + section.width).toBeLessThanOrEqual(menu.left + menu.width);
  }
});
