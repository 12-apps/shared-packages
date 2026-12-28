import { expect, test, type Page } from '@playwright/test';

/**
 * The native `total-form` from the PUBLISHED tarball: the keyboard's key walks
 * the fields and sends the form, a refused submit takes the person to the first
 * invalid field, and a form is sent once.
 */
async function openForm(page: Page, form: string, { width = 390, height = 844, mode = 'light' } = {}): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`/?view=total-form&form=${form}&mode=${mode}`);
  await expect(page.getByTestId(`total-${form}`)).toBeVisible();
}

const fieldOf = (page: Page, name: string) => page.getByTestId(`total-form-field-${name}`);
const submitOf = (page: Page) => page.getByTestId('total-form-submit');

async function fill(page: Page): Promise<void> {
  await fieldOf(page, 'name').click();
  // Typed at once after the click: no letter is lost to a late selection.
  await page.keyboard.type('Café');
  await fieldOf(page, 'unit').click();
  await page.getByRole('option', { name: 'Quilo' }).click();
  await fieldOf(page, 'category-trigger').click();
  await page.getByRole('option', { name: 'Bebidas' }).click();
  await page.getByText('Geladeira').click();
  await fieldOf(page, 'cep').click();
  await page.keyboard.type('01310100');
  await fieldOf(page, 'note').click();
  await page.keyboard.type('Torra média');
}

for (const mode of ['light', 'dark']) {
  test(`goes to the first invalid field, then sends once and shows the refusal (${mode})`, async ({ page }) => {
    await openForm(page, 'product', { mode });
    await submitOf(page).click();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(fieldOf(page, 'name')).toBeFocused();
    await expect(page.getByTestId('total-form-error-snackbar')).toHaveText('Confira os campos marcados');
    await expect(page.getByTestId('total-sent')).toHaveText('Envios: 0');
    await page.screenshot({ path: `test-results/total-form-refused-${mode}.png` });

    await fill(page);
    await fieldOf(page, 'note').press('Enter');
    await expect(page.getByTestId('total-sent')).toHaveText('Envios: 1');
    await expect(submitOf(page)).toHaveAttribute('aria-disabled', 'true');
    await fieldOf(page, 'note').press('Enter');
    await expect(page.getByTestId('total-sent')).toHaveText('Envios: 1');

    await page.getByTestId('total-refuse').click();
    await expect(page.getByText('Já existe um produto com este nome')).toBeInViewport();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(fieldOf(page, 'name')).toBeFocused();
    await page.keyboard.type('!');
    await submitOf(page).click();
    await expect(page.getByTestId('total-sent')).toHaveText('Envios: 2');
  });
}

test('waits for the photo, and the fields take letters again after it', async ({ page }) => {
  await openForm(page, 'product');
  await fieldOf(page, 'name').click();
  await page.getByTestId('total-photo').click();
  await expect(submitOf(page)).toHaveText('Enviando foto · ~5 s');
  await expect(fieldOf(page, 'name')).not.toBeEditable();
  await submitOf(page).click({ force: true });
  await expect(page.getByTestId('total-form-error-snackbar')).toHaveCount(0);
  await page.getByTestId('total-photo').click();
  await fieldOf(page, 'name').click();
  await page.keyboard.type('Café');
  await expect(fieldOf(page, 'name')).toHaveValue('Café');
});

for (const [width, height] of [[320, 568], [320, 308], [844, 260]] as const) {
  test(`scrolls to the refused field in a window of ${width} x ${height}`, async ({ page }) => {
    await openForm(page, 'product', { width, height });
    await submitOf(page).scrollIntoViewIfNeeded();
    await submitOf(page).click();
    await expect(fieldOf(page, 'name')).toBeInViewport({ ratio: 1 });
    await expect(fieldOf(page, 'name-message')).toBeInViewport({ ratio: 1 });
  });
}

test('wraps long labels, errors and the button at 320 with nothing past the edge', async ({ page }) => {
  await openForm(page, 'long', { width: 320, height: 568 });
  await page.getByTestId('total-long-submit').click();
  await expect(page.getByTestId('total-form-field-long-message')).toBeVisible();
  const past = await page.getByTestId('total-long').evaluate((section) =>
    Array.from(section.querySelectorAll('*')).filter((one) => one.getBoundingClientRect().right > 320).map((one) => one.textContent));
  expect(past).toEqual([]);
});

test('goes through a form in steps with the keyboard, and keeps the step it left', async ({ page }) => {
  await openForm(page, 'steps');
  await fieldOf(page, 'city').click();
  await page.keyboard.type('Recife');
  await page.getByTestId('total-turn').click();
  await page.getByTestId('total-number').click();
  await fieldOf(page, 'street').click();
  await page.keyboard.type('Rua da Aurora');
  await expect(fieldOf(page, 'street')).toHaveAttribute('enterkeyhint', 'next');
  await page.keyboard.press('Enter');
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(fieldOf(page, 'number')).toBeFocused();
  await expect(fieldOf(page, 'number')).toHaveAttribute('enterkeyhint', 'done');
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('total-saved')).toHaveText('Salvo: Recife, Rua da Aurora, 12');
});
