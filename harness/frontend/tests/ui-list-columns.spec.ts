import { expect, test, type Page } from '@playwright/test';

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const { left, top, bottom } = el.getBoundingClientRect();
    return { left, top, bottom };
  });

/** FUT-7069: `List` columns through the PUBLISHED web build. */
test('a row without a cell keeps the others on one edge, and stacks in a narrow list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#/ui-layout-pieces');
  const list = page.getByRole('list', { name: 'Downloads' });
  await expect(list.getByRole('listitem')).toHaveCount(3);

  // The link's column starts past the widest button of any row.
  await expect
    .poll(async () => (await rect(page, 'pieces-list-link-a')).left - (await rect(page, 'pieces-list-get-a')).left)
    .toBeGreaterThan(60);
  expect((await rect(page, 'pieces-list-get-b')).left).toBeCloseTo((await rect(page, 'pieces-list-get-a')).left, 0);
  expect((await rect(page, 'pieces-list-link-c')).left).toBeCloseTo((await rect(page, 'pieces-list-link-a')).left, 0);

  await page.setViewportSize({ width: 420, height: 900 });
  await expect
    .poll(async () => (await rect(page, 'pieces-list-link-c')).top - (await rect(page, 'pieces-list-name-c')).bottom)
    .toBeGreaterThanOrEqual(0);
  expect((await rect(page, 'pieces-list-link-c')).left).toBeCloseTo((await rect(page, 'pieces-list-name-c')).left, 0);
});
