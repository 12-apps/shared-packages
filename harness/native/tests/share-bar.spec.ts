import { expect, test, type Locator } from '@playwright/test';

/** FUT-7836: `ShareBar` through the PUBLISHED native build. */
const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('not on screen');
  return box;
};

test('the bar measures itself, sizes each part by its share and writes the percents that fit', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByTestId('share-bar-payments-bar');
  await expect(bar.getByText('45%')).toBeVisible();
  await expect(bar.getByText('35%')).toBeVisible();
  await expect(page.getByTestId('share-bar-payments-segment-voucher')).toHaveText('');

  const whole = await boxOf(bar);
  const pix = await boxOf(page.getByTestId('share-bar-payments-segment-pix'));
  // Three gaps of 2 px come off the whole before it is shared.
  expect(Math.abs(pix.width - (whole.width - 6) * 0.45)).toBeLessThan(1);
});

test('the list says every part, the one too small for its percent too', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('list', { name: 'Vendas por forma de pagamento', exact: true });
  await expect(list.getByRole('listitem')).toHaveText([
    'Pix45%R$ 4500',
    'Cartão35%R$ 3500',
    'Dinheiro18%R$ 1800',
    'Vale-refeição2%R$ 200',
  ]);
});

test('a name longer than its row wraps, and the percent and figure stay whole and inside', async ({ page }) => {
  await page.goto('/');
  const box = await boxOf(page.getByTestId('share-bar-narrow-box'));
  const row = page.getByTestId('share-bar-narrow-item-long');
  const name = await boxOf(row.getByText('Cartão de crédito parcelado em doze vezes'));
  expect(name.height).toBeGreaterThan(30);
  for (const words of ['90%', 'R$ 1.234.567,89']) {
    const text = await boxOf(row.getByText(words));
    expect(text.height).toBeLessThan(25);
    expect(text.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    expect(text.x + text.width).toBeLessThanOrEqual(box.x + box.width + 1);
  }
});
