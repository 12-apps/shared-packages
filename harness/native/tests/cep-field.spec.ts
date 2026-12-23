import { expect, test } from '@playwright/test';

/**
 * The native `CepField` from the PUBLISHED tarball: it masks what is typed, keeps
 * the focus (the phone's keyboard) while the CEP is looked up, hands the address
 * to the host, and says when nobody knows the CEP.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`looks a CEP up without dropping the keyboard (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const section = page.getByTestId('section-cep-field');
    const field = page.getByTestId('cep-field-postalCode');
    const street = page.getByTestId('cep-field-street');

    await field.click();
    await page.keyboard.type('01310100');
    await expect(field).toHaveValue('01310-100');
    await expect(page.getByTestId('cep-field-postalCode-loading')).toBeVisible();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(field).toBeFocused();
    await expect(field).toBeEditable();
    await section.screenshot({ path: `test-results/cep-field-looking-up-${mode}.png` });

    await page.getByTestId('cep-field-answer').click();
    await expect(street).toHaveText('Rua: Avenida Paulista');
    await expect(page.getByTestId('cep-field-postalCode-found')).toBeVisible();

    await field.click();
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('9');
    await expect(field).toHaveValue('01310-109');
    await expect(page.getByTestId('cep-field-postalCode-loading')).toBeVisible();
    await page.getByTestId('cep-field-answer').click();
    await expect(page.getByTestId('cep-field-postalCode-notfound')).toBeVisible();
    await expect(street).toHaveText('Rua: -');
    await section.screenshot({ path: `test-results/cep-field-not-found-${mode}.png` });
  });
}
