import { expect, test } from '@playwright/test';

/**
 * `data-display/Drawing` from the PUBLISHED native build (FUT-7070): the android
 * export bundles it through Metro, and this reads the react-native-web render.
 */
test('a drawing takes its box, is named or hidden, and broken text draws nothing', async ({ page }) => {
  await page.goto('/');

  const named = page.getByTestId('drawing-named');
  await expect(named).toHaveAttribute('aria-label', 'Planta');
  await expect(named.locator('svg rect')).toHaveCount(1);
  await expect(named).toHaveCSS('width', '200px');
  await expect(named).toHaveCSS('height', '100px');

  const decorative = page.getByTestId('drawing-decorative');
  await expect(decorative).toHaveAttribute('aria-hidden', 'true');
  await expect(decorative.locator('svg rect')).toHaveCount(1);

  const broken = page.getByTestId('drawing-broken');
  await expect(broken).toHaveCSS('width', '80px');
  await expect(broken.locator('svg')).toHaveCount(0);
});
