import { expect, test } from '@playwright/test';

/**
 * The native `PhoneInput` from the PUBLISHED tarball: it says a number is wrong
 * once it is left, writes a right one out, and changes the country from a list
 * that opens at the one it stands on.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`validates a number and changes its country (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const section = page.getByTestId('section-phone-input');
    const field = section.getByTestId('phone-input-field');
    const told = page.getByTestId('phone-input-told');

    await field.click();
    await page.keyboard.type('119');
    await expect(told).toHaveText('BR inválido 119');
    await field.blur();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await section.screenshot({ path: `test-results/phone-input-invalid-${mode}.png` });

    await field.fill('11987654321');
    await field.blur();
    await expect(field).toHaveValue('+55 11 98765 4321');
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');

    await section.getByTestId('country-selector').click();
    const chosen = page.getByTestId('country-option-BR');
    await expect(chosen).toBeInViewport();
    await expect(chosen).toHaveAttribute('aria-current', 'true');
    await page.screenshot({ path: `test-results/phone-input-list-${mode}.png` });

    await page.getByTestId('country-option-PT').click();
    await expect(page.getByTestId('country-option-PT')).toBeHidden();
    await expect(section.getByTestId('country-dial-code')).toHaveText('+351');
    await expect(told).toHaveText(/^PT /);
  });
}
