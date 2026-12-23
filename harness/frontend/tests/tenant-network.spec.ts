import { expect, test } from '@playwright/test';

/**
 * `@12-apps/tenant`'s network screen mounted the way a host mounts it
 * (FUT-8348): the wiring consumer's web half builds it once at module scope
 * (`src/pages/tenant-network.tsx`) with the host's words and a client that
 * answers from memory. The claim is that the packed tarball's web entry draws
 * the host's heading and the tree, and that a group's panel opens and closes
 * (where focus returns is the package's unit tests' claim). With the host's
 * `stores` (FUT-8349), the store panel fills the address from the name with the
 * host's rule, and a created store lands in the tree.
 */
test('the network screen draws the tree, and a group panel opens and closes', async ({ page }) => {
  await page.goto('#/tenant-network');
  await expect(page.getByTestId('page-tenant-network')).toBeVisible();
  const screen = page.getByTestId('tenant-network');
  await expect(screen.getByRole('heading', { level: 1, name: 'Lojas da rede' })).toBeVisible();
  await expect(screen.getByTestId('tenant-network-tree')).toBeVisible();
  await expect(screen.getByTestId('tenant-network-row-bh')).toContainText('Belo Horizonte');

  const edit = screen.getByTestId('tenant-network-edit-bh');
  await edit.click();
  const panel = page.getByTestId('tenant-network-edit-group');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('textbox', { name: 'Nome' })).toHaveValue('Belo Horizonte');

  await panel.getByRole('button', { name: 'Fechar' }).click();
  await expect(panel).toBeHidden();
  await expect(edit).toBeVisible();
});

test('a new store takes its address from the name and lands in the tree', async ({ page }) => {
  await page.goto('#/tenant-network');
  const screen = page.getByTestId('tenant-network');
  await expect(screen.getByTestId('tenant-network-tree')).toBeVisible();

  await screen.getByTestId('tenant-network-new-store-open').click();
  const panel = page.getByTestId('tenant-network-new-store');
  await expect(panel).toBeVisible();
  await panel.getByRole('textbox', { name: 'Nome da loja' }).fill('Pampulha');
  await expect(panel.getByTestId('tenant-network-panel-address')).toHaveValue('sabordavila-pampulha');
  await expect(panel.getByTestId('tenant-network-address-free')).toBeVisible();

  await panel.getByTestId('tenant-network-create-store').click();
  await expect(panel).toBeHidden();
  await expect(screen.getByText('sabordavila-pampulha')).toBeVisible();
});
