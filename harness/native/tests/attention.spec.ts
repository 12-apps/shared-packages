import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * FUT-9324: the attention button of `@12-apps/notifications/attention/react` as
 * Metro resolved it from the PUBLISHED tarball under the `react-native`
 * condition: open, folded, its list, and a drag, with nothing on the console.
 */
async function open(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?view=attention${query}`);
  await expect(page.getByTestId('section-attention')).toBeVisible();
  return errors;
}

const next = (page: Page): Locator => page.getByRole('button', { name: /^Próximo: Sala 12/ });
const boxOf = async (at: Locator) => (await at.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`the button rests on the foot of a ${width} px screen, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const errors = await open(page, `&mode=${mode}`);
    await expect(next(page)).toBeInViewport({ ratio: 1 });
    await expect(next(page)).toContainText('12 min');
    const { y, width: wide, height } = await boxOf(next(page));
    expect([wide, height, Math.round(800 - y - height)]).toEqual([64, 64, 16]);
    await page.screenshot({ path: `test-results/attention-${width}-${mode}.png` });
    expect(errors).toEqual([]);
  });
}

test('a tap opens what waits longest', async ({ page }) => {
  await open(page);
  await next(page).click();
  await expect(page.getByTestId('attention-opened')).toHaveText('Aberto: 12');
});

test('the "+N" opens the others clear of the button, and a row opens its own', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const errors = await open(page);
  await page.getByRole('button', { name: 'Ver mais 2' }).click();
  const row = page.getByTestId('attention-others-7');
  await expect(row).toBeInViewport({ ratio: 1 });
  const button = await boxOf(next(page));
  await expect.poll(async () => { const box = await boxOf(page.getByTestId('attention-others-3')); return box.y + box.height <= button.y; }).toBe(true);
  await page.screenshot({ path: 'test-results/attention-list-390.png' });
  await row.click();
  await expect(page.getByTestId('attention-opened')).toHaveText('Aberto: 7');
  expect(errors).toEqual([]);
});

test('folded, it is a half disc on the edge that a tap opens and the "−" folds back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, '&fold=1');
  const tab = page.getByRole('button', { name: 'Abrir 3 alertas' });
  const { x, width, height } = await boxOf(tab);
  expect([x + width, width, height]).toEqual([390, 40, 80]);
  await page.screenshot({ path: 'test-results/attention-folded-390.png' });
  await tab.click();
  await expect(next(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/attention-unfolded-390.png' });
  await page.getByRole('button', { name: 'Recolher o botão' }).click();
  await expect(tab).toBeVisible();
});

test('a drag moves it to the nearer side and opens nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  const from = await boxOf(next(page));
  await page.mouse.move(from.x + 32, from.y + 32);
  await page.mouse.down();
  await page.mouse.move(80, 300, { steps: 20 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await boxOf(next(page))).x)).toBe(12);
  await expect(page.getByTestId('attention-opened')).toHaveText('Aberto: nenhum');
});
