import { expect, test } from '@playwright/test';

/** FUT-8178: a list beside its open item, through the PUBLISHED native build. */
test('the open row is the selected one, and the press moves it', async ({ page }) => {
  await page.goto('/');
  const welcome = page.getByRole('button', { name: 'Open Welcome' });
  const receipt = page.getByRole('button', { name: 'Open Receipt' });
  await expect(welcome).toHaveAttribute('aria-selected', 'true');
  await expect(receipt).not.toHaveAttribute('aria-selected');
  await receipt.click();
  await expect(receipt).toHaveAttribute('aria-selected', 'true');
  await expect(welcome).not.toHaveAttribute('aria-selected');
});

test('a sticky box is drawn in place, its offset ignored', async ({ page }) => {
  await page.goto('/');
  const host = await page.getByTestId('pane-host').boundingBox();
  const pane = await page.getByTestId('pane-sticky').boundingBox();
  expect(pane?.y).toBe(host?.y);
  await expect(page.getByTestId('pane-sticky')).toHaveCSS('position', 'relative');
});

test('the cap is the window less its px, through a rotation, and never below 0', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const capped = page.getByTestId('pane-capped');
  await expect(capped).toHaveCSS('height', '344px');
  await page.setViewportSize({ width: 844, height: 700 });
  await expect(capped).toHaveCSS('height', '200px');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(capped).toHaveCSS('height', '0px');
});

test('a payload keeps its lines', async ({ page }) => {
  await page.goto('/');
  const payload = page.getByTestId('pane-payload');
  const line = parseFloat(await payload.evaluate((element) => getComputedStyle(element).lineHeight));
  expect((await payload.boundingBox())?.height).toBeCloseTo(line * 3, 0);
});
