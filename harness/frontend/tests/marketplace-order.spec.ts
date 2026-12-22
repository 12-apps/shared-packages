import { expect, test } from '@playwright/test';

/**
 * FUT-7747's order block, read off the PUBLISHED `@12-apps/marketplace/react`
 * (`src/pages/marketplace-order.tsx`): the notice, the fact rows, the step
 * after a refused cancel, and the reason field.
 */

/** A console error or an uncaught exception on this page is a failure of its own. */
const problems: string[] = [];

test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('draws one row per fact, and nothing of a hand-over code', async ({ page }) => {
  await page.goto('/#/marketplace-order');
  await expect(page.getByTestId('order-marketplace-note-text')).toContainText('Tocar o interfone 42');
  await expect(page.getByTestId('order-marketplace-cutlery')).toHaveText('Talheres: não enviar');
  await expect(page.getByTestId('order-marketplace-locator')).toContainText('Localizador: 87654321');
  await expect(page.getByTestId('order-marketplace-pickup-code')).toHaveText('Código de retirada: 4417');
  expect(await page.content()).not.toContain('9031');
});

test('at 320 the long locator wraps whole inside the block', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/#/marketplace-order');
  const locator = page.getByTestId('order-marketplace-locator');
  await expect(locator).toBeVisible();
  // The text's own box, against its row's and the block's: whole, and inside.
  const { lines, spill } = await locator.evaluate((row) => {
    const text = document.createRange();
    text.selectNodeContents(row);
    const block = row.parentElement?.getBoundingClientRect().right ?? 0;
    return {
      lines: new Set([...text.getClientRects()].map((line) => Math.round(line.top))).size,
      spill: text.getBoundingClientRect().right - block,
    };
  });
  expect(lines).toBeGreaterThan(1);
  expect(spill).toBeLessThanOrEqual(0.5);
  // The block ends inside the 320px page.
  const box = await page.getByTestId('order-marketplace-facts').boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320);
});

test('the notice and the refused cancel each open the marketplace in a new tab', async ({ page }) => {
  await page.goto('/#/marketplace-order');
  await expect(page.getByTestId('order-marketplace-notice')).toContainText('O 99Food não recebeu o aceite.');
  const opens = page.getByRole('link', { name: 'Abrir no 99Food' });
  await expect(opens).toHaveCount(2);
  await expect(opens.first()).toHaveAttribute('target', '_blank');
  await expect(page.getByTestId('marketplace-harness-step')).toContainText('Cancelar no 99Food');
  await expect(page.getByRole('button', { name: 'Cancelar só aqui' })).toBeVisible();
});

test('at 320 a long reason wraps whole in the open list, inside the field', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/#/marketplace-order');
  await page.getByRole('combobox', { name: 'Motivo no 99Food' }).click();
  const field = await page.getByTestId('order-cancel-marketplace-reason').boundingBox();
  const option = page.getByRole('option', { name: /^Problemas de sistema na loja/ });
  const { lines, spill, width } = await option.evaluate((row) => {
    const text = document.createRange();
    text.selectNodeContents(row);
    const box = row.getBoundingClientRect();
    return {
      lines: new Set([...text.getClientRects()].map((line) => Math.round(line.top))).size,
      spill: text.getBoundingClientRect().right - box.right,
      width: row.offsetWidth,
    };
  });
  expect(lines).toBeGreaterThan(1);
  expect(spill).toBeLessThanOrEqual(0.5);
  expect(width).toBeLessThanOrEqual(Math.ceil(field?.width ?? 0));
});

test('the reason field answers the marketplace code that was picked', async ({ page }) => {
  await page.goto('/#/marketplace-order');
  await page.getByRole('combobox', { name: 'Motivo no 99Food' }).click();
  await page.getByRole('option', { name: 'Item indisponível' }).click();
  await expect(page.getByTestId('marketplace-harness-reason')).toHaveText('reason: 503');
});

test('the dark palette draws the same rows', async ({ page }) => {
  await page.goto('/#/marketplace-order?mode=dark');
  await expect(page.getByTestId('order-marketplace-note')).toBeVisible();
  await expect(page.getByTestId('order-marketplace-pickup-code')).toBeVisible();
});
