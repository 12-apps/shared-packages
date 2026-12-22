import { expect, test, type Page } from '@playwright/test';

/** FUT-7848: `Sidebar` through the PUBLISHED native build, in a parent 320 px tall. */
const boxOf = async (page: Page, id: string) => {
  const box = await page.getByTestId(id).boundingBox();
  if (box === null) throw new Error(`${id} is not on screen`);
  return { left: box.x, top: box.y, width: box.width, height: box.height, bottom: box.y + box.height };
};

for (const [variant, inset] of [['fixed', 0], ['floating', 16]] as const) {
  test(`${variant}: the parent sets the height, and the rows scroll between the two bands`, async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId(`sidebar-${variant}`)).toBeVisible();
    const host = await boxOf(page, `sidebar-${variant}-host`);
    const sidebar = await boxOf(page, `sidebar-${variant}`);
    expect(sidebar.left - host.left).toBeCloseTo(inset, 0);
    expect(sidebar.top - host.top).toBeCloseTo(inset, 0);
    expect(sidebar.width).toBeCloseTo(280, 0);
    expect(sidebar.height).toBeCloseTo(320 - 2 * inset, 0);

    const last = page.getByTestId(`sidebar-${variant}`).getByText('Categoria 30');
    await expect(last).not.toBeInViewport();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();

    const scrolled = await boxOf(page, `sidebar-${variant}`);
    expect((await boxOf(page, `sidebar-${variant}-header`)).top).toBeCloseTo(scrolled.top, 0);
    expect((await boxOf(page, `sidebar-${variant}-footer`)).bottom).toBeCloseTo(scrolled.bottom, 0);
  });
}
