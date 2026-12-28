import { expect, test } from '@playwright/test';

/** FUT-7823: the CardKit body parts and its shared error through the PUBLISHED native build. */

test('the expanded body draws its parts, the ledger total on its own ruled line', async ({ page }) => {
  await page.goto('/');
  const body = page.getByTestId('card-kit-body');
  await body.scrollIntoViewIfNeeded();
  await expect(body.getByText('Detalhes do desconto', { exact: true })).toBeVisible();
  await expect(body.getByText('PIPOCA-10', { exact: true })).toBeVisible();
  await expect(body.getByText('descontos:editar', { exact: true })).toBeVisible();
  await expect(body.getByText('Nenhuma loja vinculada ainda', { exact: true })).toBeVisible();

  const subtotal = await body.getByText('R$ 42,00', { exact: true }).boundingBox();
  const total = await body.getByText('R$ 37,80', { exact: true }).boundingBox();
  if (subtotal === null || total === null) throw new Error('the ledger is not drawn');
  expect(total.y).toBeGreaterThan(subtotal.y);
});

test('a failing action raises one shared alert, closed by its own button', async ({ page }) => {
  await page.goto('/');
  const fail = page.getByTestId('card-kit-fail');
  await fail.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('card-action-error')).toHaveCount(0);
  await fail.click();
  const alert = page.getByTestId('card-action-error');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('O desconto está em uso por 3 combos ativos.');
  await alert.getByRole('button', { name: 'Fechar o aviso' }).click();
  await expect(page.getByTestId('card-action-error')).toHaveCount(0);
});
