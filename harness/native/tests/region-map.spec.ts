import { expect, test, type Locator } from '@playwright/test';

/** FUT-7842: `RegionMap` through the PUBLISHED native build. */
const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('not on screen');
  return box;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('section-region-map').scrollIntoViewIfNeeded();
});

test('a tap finds the area by its place, and the hatch and the row follow the host', async ({ page }) => {
  const drawing = page.getByTestId('region-map').getByRole('img', { name: 'Mapa dos bairros em volta da loja' });
  const { width, height } = await boxOf(drawing);
  expect(Math.abs(width - height)).toBeLessThan(1);
  await expect(page.getByTestId('region-map-label-west')).toBeVisible();

  await drawing.click({ position: { x: width * 0.27, y: height / 2 } });
  await expect(page.getByTestId('region-map-excluded-west')).toBeAttached();
  await expect(page.getByTestId('region-map-row-west')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('region-map-row-east')).toHaveAttribute('aria-pressed', 'false');

  await page.getByTestId('region-map-row-west').click();
  await expect(page.getByTestId('region-map-excluded-west')).toHaveCount(0);
});

test('the pin comes to the finger that drags it, and steps with an arrow key', async ({ page }) => {
  const pin = page.getByRole('button', { name: 'Mover a loja' });
  await pin.scrollIntoViewIfNeeded();
  const from = await boxOf(pin);
  const [x, y] = [from.x + from.width / 2, from.y + from.height];
  await page.mouse.move(x, y - 24);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 10, { steps: 4 });
  await page.mouse.move(x + 60, y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('region-pin-drops')).toHaveText('Soltou: 1');
  const to = await boxOf(pin);
  // Its tip is where the finger lifted.
  expect(Math.abs(to.x + to.width / 2 - (x + 60))).toBeLessThan(1);
  expect(Math.abs(to.y + to.height - (y + 20))).toBeLessThan(1);

  await pin.press('ArrowLeft');
  await expect(page.getByTestId('region-pin-drops')).toHaveText('Soltou: 2');
  expect((await boxOf(pin)).x).toBeLessThan(to.x - 5);
});
