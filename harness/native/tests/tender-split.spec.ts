import { expect, test } from '@playwright/test';

/**
 * `@12-apps/payments-frontend/tender-split` (FUT-7240), from the PUBLISHED
 * tarball and through Metro's `react-native` condition: three shares of a
 * bill, a typed amount, and the cents a host would send.
 */
test('the tender split shares the bill and answers in cents on the native build', async ({ page }) => {
  await page.goto('/');
  const section = page.getByTestId('section-tender-split');
  await section.scrollIntoViewIfNeeded();
  const amount = (tender: string) => page.getByTestId(`tender-split-picked-${tender}-amount`);

  await expect(page.getByTestId('tender-split-confirm')).toHaveText('Escolha a forma');
  await page.getByTestId('tender-split-option-CASH').click();
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(amount('CASH')).toBeFocused();
  await page.getByTestId('tender-split-option-CREDIT').click();
  await page.getByTestId('tender-split-option-PIX').click();
  await expect(amount('CASH')).toHaveValue('33,33');
  await expect(amount('PIX')).toHaveValue('33,34');

  await amount('CASH').fill('50');
  await expect(amount('CREDIT')).toHaveValue('25,00');
  await page.getByTestId('tender-split-picked-PIX-remove').click();
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(page.getByTestId('tender-split-option-PIX')).toBeFocused();

  await page.getByTestId('tender-split-confirm').click();
  await expect(page.getByTestId('tender-split-answer')).toHaveText(
    JSON.stringify({ legs: [{ tender: 'CASH', amountCents: 5000 }, { tender: 'CREDIT' }], changeCents: 0 }),
  );
  await expect(section.locator('[class*="Mui"]')).toHaveCount(0);
});

test('on a 320px phone the figure on the confirm stays whole and the cards of a row are as tall', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');
  await page.getByTestId('tender-split-option-CASH').click();
  const box = async (id: string) => {
    const rect = await page.getByTestId(id).boundingBox();
    if (rect === null) throw new Error(`${id} is not drawn`);
    return rect;
  };
  await expect
    .poll(async () => (await box('tender-split-picked-CASH')).height - (await box('tender-split-option-CREDIT')).height)
    .toBeCloseTo(0, 0);
  // Stacked, the confirm on top and as wide as the panel: its figure has the whole line.
  await expect
    .poll(async () => (await box('tender-split-cancel')).y - (await box('tender-split-confirm')).y)
    .toBeGreaterThan(0);
  expect((await box('tender-split-confirm')).width).toBeCloseTo((await box('tender-split')).width, 0);
});
