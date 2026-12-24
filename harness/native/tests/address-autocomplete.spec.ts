import { expect, test } from '@playwright/test';

/**
 * The native `AddressAutocomplete` from the PUBLISHED tarball, over a provider
 * the app wrote: it lists what the provider finds, tells the picked address,
 * and says so when the device may not be located.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`finds an address and tells it (${mode})`, async ({ page }) => {
    await page.goto(`/?view=autocomplete&mode=${mode}`);
    const section = page.getByTestId('section-address-autocomplete');
    const field = section.getByTestId('address-input');

    await field.click();
    await page.keyboard.type('paulista');
    const row = page.getByTestId('address-suggestion-0');
    await expect(row).toContainText('Avenida Paulista, 1578');
    await expect(page.getByTestId('address-suggestion-1')).toBeHidden();
    await page.screenshot({ path: `test-results/address-autocomplete-list-${mode}.png` });

    await row.click();
    await expect(row).toBeHidden();
    await expect(field).toHaveValue('Avenida Paulista, 1578 - Bela Vista, São Paulo - SP');
    await expect(page.getByTestId('address-told')).toHaveText('Avenida Paulista, São Paulo');

    await section.getByTestId('address-current-location-button').click();
    await expect(section.getByTestId('address-alert')).toContainText('Não foi possível obter a sua localização');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await section.screenshot({ path: `test-results/address-autocomplete-refused-${mode}.png` });
  });
}

test('keeps the keyboard in the field once its location button was pressed by a key', async ({ page }) => {
  await page.goto('/?view=autocomplete&mode=light');
  const section = page.getByTestId('section-address-autocomplete');
  const field = section.getByTestId('address-input');
  const button = section.getByTestId('address-current-location-button');

  await field.click();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(section.getByTestId('address-alert')).toContainText('Não foi possível obter a sua localização');
  await expect(field).toBeFocused();
  await expect(page.getByTestId('address-suggestions-dropdown')).toBeHidden();
});
