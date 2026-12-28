import { expect, test, type Locator } from '@playwright/test';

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

/**
 * The amounts the web card draws whole, by the width of the PANEL: 288px is the
 * panel alone on a 320px phone, 246px the same phone inside a padded sheet, and
 * 214px that sheet on a 288px screen. The gallery pads 16px on each side.
 */
const GALLERY_PADDING = 32;
const WHOLE = [
  { panel: 288, amounts: ['11.728,39', '99.999,99', '123.456,78'] },
  { panel: 246, amounts: ['1.234,56', '11.728,39', '99.999,99'] },
  { panel: 214, amounts: ['444,40', '1.234,56'] },
];

const drawnWhole = (field: Locator) =>
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the amount fits the width under test, which the test itself sets.
  field.evaluate((input) => input.scrollWidth <= input.clientWidth);

for (const { panel, amounts } of WHOLE) {
  test(`on a ${panel}px panel the amount typed is drawn whole, focused or not`, async ({ page }) => {
    await page.setViewportSize({ width: panel + GALLERY_PADDING, height: 844 });
    await page.goto('/');
    await page.getByTestId('tender-split-option-CASH').click();
    await expect.poll(async () => (await page.getByTestId('tender-split').boundingBox())?.width).toBe(panel);
    const amount = page.getByTestId('tender-split-picked-CASH-amount');
    const whole = () => drawnWhole(amount);
    for (const typed of amounts) {
      await amount.fill(typed);
      await expect.poll(whole, { message: `${typed}, focused` }).toBe(true);
      await amount.blur();
      await expect.poll(whole, { message: `${typed}, not focused` }).toBe(true);
    }
  });
}

/** The design system's touch target, and how far the remove control answers past its edge, in px. */
const TOUCH_TARGET = 40;
const REMOVE_REACH = 8;

for (const width of [320, 390]) {
  test(`on a ${width}px phone the amount takes a fingertip, clear of the remove control`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.getByTestId('tender-split-option-CASH').click();
    const card = page.getByTestId('tender-split-picked-CASH');
    const amount = page.getByTestId('tender-split-picked-CASH-amount');
    // Typed, the card has no hint under the amount: the shortest it is.
    await amount.fill('50');
    await card.scrollIntoViewIfNeeded();
    const box = async (locator: Locator) => {
      const rect = await locator.boundingBox();
      if (rect === null) throw new Error('not drawn');
      return { ...rect, bottom: rect.y + rect.height };
    };
    const { x, width: wide, y: top } = await box(amount);
    const { bottom } = await box(card);
    const remove = await box(page.getByTestId('tender-split-picked-CASH-remove'));

    const target = bottom - top;
    expect(target, `the amount's target is ${target}px high`).toBeGreaterThanOrEqual(TOUCH_TARGET);
    expect(top, 'the amount starts under the remove control and its reach').toBeGreaterThanOrEqual(remove.bottom + REMOVE_REACH);
    for (const y of [top + 1, top + TOUCH_TARGET - 1]) {
      await amount.blur();
      await page.mouse.click(x + wide / 2, y);
      // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
      await expect(amount, `a tap ${y - top}px under the amount's top, of ${target}px`).toBeFocused();
    }
    // With the cursor in it, taps beside the field leave it there: the next digit goes after the others.
    // A field that takes the focus selects its text one timer later: a timer set after it ends after it.
    const selected = () => page.evaluate(() => new Promise<void>((done) => { setTimeout(done, 0); }));
    await selected();
    await amount.fill('123');
    await page.mouse.click(x + wide / 2, bottom - 4);
    await page.mouse.dblclick(x + wide / 2, bottom - 4);
    await selected();
    await page.keyboard.type('4');
    await expect(amount).toHaveValue('1234');
    await page.getByTestId('tender-split-picked-CASH-remove').click();
    await expect(card).toHaveCount(0);
  });
}
