import { expect, test } from '@playwright/test';

/**
 * `@12-apps/tenant`'s network screen mounted the way a host mounts it
 * (FUT-8345): the wiring consumer's web half builds it once at module scope
 * (`src/pages/tenant-network.tsx`) with the host's flag on and the host's
 * heading. A skeleton, so the claim is only that the packed tarball's web
 * entry draws the host's words and nothing else.
 */
test('the network screen draws the host heading', async ({ page }) => {
  await page.goto('#/tenant-network');
  await expect(page.getByTestId('page-tenant-network')).toBeVisible();
  const screen = page.getByTestId('tenant-network');
  await expect(screen.getByRole('heading', { level: 1, name: 'Hello World' })).toBeVisible();
  await expect(screen).toHaveText('Hello World');
});
