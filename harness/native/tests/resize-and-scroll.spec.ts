import { expect, test, type Locator, type Page } from '@playwright/test';

/** FUT-7845: `Resizable` and `ScrollArea` through the PUBLISHED native build. */
const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('not on screen');
  return box;
};

/** Drags the box's right handle sideways by `distance`. */
const dragRight = async (page: Page, distance: number): Promise<void> => {
  const handle = page.getByTestId('resize-box-handle-right');
  await handle.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await boxOf(handle);
  const from = { x: x + width / 2, y: y + height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + distance, from.y, { steps: 8 });
  await page.mouse.up();
};

test('dragging the handle resizes the box, and stops at its limits', async ({ page }) => {
  await page.goto('/');
  const box = page.getByTestId('resize-box');
  const size = page.getByTestId('resize-size');
  await expect(size).toHaveText('200 x 120');

  await dragRight(page, 40);
  await expect(size).toHaveText('240 x 120');
  expect((await boxOf(box)).width).toBeCloseTo(240, 0);

  await dragRight(page, 100);
  await expect(size).toHaveText('260 x 120');
  await dragRight(page, -300);
  await expect(size).toHaveText('120 x 120');
  expect((await boxOf(box)).width).toBeCloseTo(120, 0);
});

test('the handle is a 44 dp target with a name in the language given', async ({ page }) => {
  await page.goto('/');
  const handle = page.getByTestId('resize-box-handle-right');
  expect((await boxOf(handle)).width).toBeGreaterThanOrEqual(44);
  await expect(handle).toHaveAttribute('aria-label', 'Redimensionar pela borda direita');
  await expect(page.getByTestId('resize-box-handle-left')).toHaveCount(0);
});

test('the list scrolls inside its own height, and the button takes it back to the top', async ({ page }) => {
  await page.goto('/');
  const area = page.getByTestId('scroll-orders');
  const first = area.getByText('Pedido 1', { exact: true });
  await area.scrollIntoViewIfNeeded();
  expect((await boxOf(area)).height).toBeCloseTo(180, 0);
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(area.getByText('Pedido 10', { exact: true })).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Voltar ao início' })).toHaveCount(0);

  await area.hover();
  await page.mouse.wheel(0, 400);
  await expect(first).not.toBeInViewport();
  await expect(area.getByText('Pedido 10', { exact: true })).toBeInViewport();
  // Pressed while it still grows in, Playwright retries and scrolls the page itself.
  const toTop = page.getByRole('button', { name: 'Voltar ao início' });
  await expect.poll(async () => (await boxOf(toTop)).width).toBeCloseTo(40, 0);
  await toTop.click();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Voltar ao início' })).toHaveCount(0);
});
