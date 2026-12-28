import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The toast host of `@12-apps/notifications/toast/react` as Metro resolved it
 * from the PUBLISHED tarball under the `react-native` condition: both lanes,
 * the toasts a screen owns, and the page under them, with nothing on the
 * console.
 */
async function open(page: Page, mode = 'light'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?view=toast-host&mode=${mode}`);
  await expect(page.getByTestId('section-toast-host')).toBeVisible();
  return errors;
}

const closes = (scope: Page | Locator) => scope.getByRole('button', { name: 'Fechar aviso' });

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`every kind of card fits a ${width} px screen, ${mode}, with buttons a finger can press`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page, mode);
    // The bottom one first: three cards at the top of a phone cover the page's buttons.
    await page.getByTestId('host-raise-bottom').click();
    await page.getByTestId('host-raise-each').click();

    const top = page.getByTestId('toast-viewport');
    await expect(top.getByRole('alert')).toContainText('Não foi possível enviar o pedido');
    await expect(top.getByTestId(/-message$/)).toHaveText([/Pedido salvo/, /Estoque baixo/, /Não foi possível/]);
    // A long sentence takes its width from the row, never from the mark beside it.
    const mark = top.getByRole('alert').getByTestId('icon-ErrorOutline');
    await expect(mark).toHaveCSS('width', '20px');
    await expect(mark).toHaveCSS('height', '20px');
    for (const button of await page.getByTestId('portal-host-layer').getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
      // The laid-out height: the painted box of a card sliding in is off by a float's error.
      const height = await button.evaluate((el) => Number.parseFloat(getComputedStyle(el).height));
      expect(height).toBeGreaterThanOrEqual(40);
    }
    await page.screenshot({ path: `test-results/toast-host-${width}-${mode}.png` });
    expect(errors).toEqual([]);
  });
}

test('a bottom toast stands above the bar, and its action answers once', async ({ page }) => {
  await open(page);
  await page.getByTestId('host-raise-bottom').click();
  const lane = page.getByTestId('toast-viewport-bottom');
  await expect(lane).toBeInViewport({ ratio: 1 });
  const height = page.viewportSize()!.height;
  await expect
    .poll(async () => {
      const box = (await lane.boundingBox())!;
      return Math.round(height - box.y - box.height);
    })
    .toBe(68);
  await lane.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByTestId('host-undone')).toHaveText('Desfeitos: 1');
  await expect(lane.getByTestId('toast-message')).toHaveCount(0);
});

test('the page beside a card is pressed, and a toast with a time limit leaves by itself', async ({ page }) => {
  await open(page);
  await page.getByTestId('host-raise-bottom').click();
  await expect(page.getByTestId('toast-message')).toHaveText('Item removido');
  // The host's layer covers the whole screen; the buttons under it still answer.
  await page.getByTestId('host-raise-timed').click();
  await expect(page.getByText('Salvo por um segundo')).toBeVisible();
  await expect(page.getByText('Salvo por um segundo')).toHaveCount(0);
  await closes(page).click();
  await expect(page.getByTestId('toast-message')).toHaveCount(0);
});

test('a toast the screen owns, and a body of its own, stand in the host column', async ({ page }) => {
  await open(page);
  await page.getByTestId('host-toggle-receipt').click();
  await page.getByTestId('host-open-owned').click();
  const slot = page.getByTestId('toast-slot');
  await expect(slot.getByTestId('receipt')).toContainText('Pagamento recebido');
  await expect(slot.getByTestId('owned')).toContainText('Mesa 4 chamou');
  await closes(slot.getByTestId('owned')).click();
  await expect(slot.getByTestId('owned')).toHaveCount(0);
  await expect(slot.getByTestId('receipt')).toBeVisible();
});
