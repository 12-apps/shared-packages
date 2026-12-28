import { expect, test } from '@playwright/test';

/** FUT-8525: `PullRefresh` and `Icon size="text"` through the PUBLISHED native build. */
test('the list under a pull carries the refresh control and still scrolls', async ({ page }) => {
  await page.goto('/');
  const list = page.getByTestId('pull-refresh-tables');
  await list.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('pull-refresh-control')).toHaveCount(1);

  const last = list.getByText('Mesa 20');
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test('a refresh is said while it runs, and no longer than that', async ({ page }) => {
  await page.goto('/');
  const status = page.getByTestId('pull-refresh-status');
  await expect(status).toHaveText('');
  await page.getByTestId('pull-refresh-toggle').click();
  await expect(status).toHaveText('Atualizando');
  await page.getByTestId('pull-refresh-toggle').click();
  await expect(status).toHaveText('');
});

test('the chip on its own stands in the middle of its host', async ({ page }) => {
  await page.goto('/');
  const host = await page.getByTestId('pull-refresh-chip-host').boundingBox();
  const chip = await page.getByTestId('pull-refresh-chip').boundingBox();
  if (host === null || chip === null) throw new Error('the chip is not on screen');
  expect(chip.x + chip.width / 2).toBeCloseTo(host.x + host.width / 2, 0);
  expect(chip.y - host.y).toBeCloseTo(12, 0);
});

test('an icon in a sentence grows with its text', async ({ page }) => {
  await page.goto('/');
  const heights: number[] = [];
  for (const size of ['xs', 'md', 'xl']) {
    const box = await page.getByTestId(`icon-text-${size}`).boundingBox();
    if (box === null) throw new Error(`icon-text-${size} is not on screen`);
    heights.push(box.height);
  }
  expect(heights[0]).toBeLessThan(heights[1] as number);
  expect(heights[1]).toBeLessThan(heights[2] as number);
});
