import { expect, test } from '@playwright/test';

/**
 * FUT-7299: `@12-apps/pwa`'s drawn pieces through the PUBLISHED native build.
 *
 * A browser takes the web's services (`.native.ts` files are for a device), so
 * what only a device answers is read in the android bundle by `check-bundle.mjs`
 * and pinned by the package's own native tests.
 */
test('the list under the pull carries the refresh control and still scrolls', async ({ page }) => {
  await page.goto('/');
  const list = page.getByTestId('pwa-orders');
  await list.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('section-pwa').getByTestId('pull-to-refresh-indicator')).toHaveCount(1);

  const last = list.getByText('Pedido 20');
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test('a page with no pull is drawn as it is, and the invite has nothing to offer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('pwa-no-refresh')).toBeVisible();
  await expect(page.getByTestId('pwa-no-refresh-says')).toHaveText(/^pwa: pull-to-refresh/);
  await expect(page.getByTestId('install-invite')).toHaveCount(0);
  await expect(page.getByTestId('install-invite-ios')).toHaveCount(0);
});
