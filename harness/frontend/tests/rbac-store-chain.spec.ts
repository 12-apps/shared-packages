import { expect, test } from '@playwright/test';

/**
 * The store's screens of a store in a network (FUT-8314), bound the way a host
 * binds them (FUT-8315): the packed tarball's `createStoreChainPort` reads
 * `GET /store-chain` through the page's transport (`src/pages/rbac-admin-chain.ts`).
 * The claim is that the published port and the screens meet: "Da rede" lists
 * who works here through an access above the store, and a store in no network
 * (the port reads null) draws no "Da rede" at all.
 */
test.beforeEach(async ({ page }) => {
  /* eslint-disable-next-line test-flakiness/no-unmocked-network -- resetting the
     harness's own state, as every harness spec does (app-shell.spec.ts). */
  const response = await page.request.post('/__harness/reset');
  expect(response.status()).toBe(204);
});

test('a store in a network shows "Da rede" on Equipe, read through the published port', async ({ page }) => {
  await page.goto('#/rbac-admin?rede=1');
  await page.getByTestId('rbac-tab-team').click();
  await expect(page.getByTestId('team-grid')).toBeVisible();

  await expect(page.getByText('Da rede', { exact: true })).toBeVisible();
  await expect(page.getByText('Rui Prado')).toBeVisible();
  await expect(page.getByText('Marina Duarte')).toBeVisible();
});

test('a store in no network draws no "Da rede"', async ({ page }) => {
  await page.goto('#/rbac-admin');
  await page.getByTestId('rbac-tab-team').click();
  await expect(page.getByTestId('team-grid')).toBeVisible();

  await expect(page.getByText('Da rede', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Rui Prado')).toHaveCount(0);
});
