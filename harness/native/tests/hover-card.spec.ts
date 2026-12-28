import { expect, test } from '@playwright/test';

/** WHAT A PRESS OPENS BESIDE ITS TRIGGER — from the PUBLISHED tarball through Metro and react-native-web. */

test.use({ viewport: { width: 420, height: 900 } });

test('a HoverCard opens beside its trigger, its button answers the first press, and Escape closes it', async ({ page }) => {
  await page.goto('/');
  const done = page.getByTestId('hover-card-done');
  await page.getByTestId('hover-card-trigger').click();
  await expect(page.getByTestId('hover-card')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('hover-card-order').click();
  await expect(done).toHaveText('Toques: 1, pedidos: 1');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('hover-card')).toHaveCount(0);
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(page.getByTestId('hover-card-trigger')).toBeFocused();
});

test('an InteractiveTooltip is pinned by a press and let go by a press outside', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('interactive-tooltip-trigger').click();
  await expect(page.getByTestId('interactive-tooltip-content')).toHaveText('60 erros em 1.247 pedidos');
  await expect(page.getByTestId('interactive-tooltip-done')).toHaveText('Aviso: fixado');
  await page.getByTestId('interactive-tooltip-layer-backdrop').click({ position: { x: 5, y: 5 } });
  await expect(page.getByTestId('interactive-tooltip-content')).toHaveCount(0);
  await expect(page.getByTestId('interactive-tooltip-done')).toHaveText('Aviso: solto');
});
