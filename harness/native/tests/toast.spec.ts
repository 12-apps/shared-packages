import { expect, test, type Page } from '@playwright/test';

/**
 * The published `feedback/Toast`: bare toasts drawn in place, and raised ones
 * in the container the app writes in its root view, over the scrolled gallery.
 */
async function openToasts(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('toast-raise-timed').scrollIntoViewIfNeeded();
}

test('a bare Toast is drawn in place, with the props it is given', async ({ page }) => {
  await openToasts(page);
  for (const variant of ['default', 'success', 'error', 'warning', 'info', 'promise']) {
    const toast = page.getByTestId(`toast-variant-${variant}`);
    await expect(toast).toHaveRole('alert');
    await expect(toast).toContainText(`Aviso ${variant}`);
    await expect(toast).toHaveAttribute('aria-live', variant === 'error' ? 'assertive' : 'polite');
    await expect(toast.getByRole('button', { name: 'Fechar aviso' })).toBeVisible();
  }
  await expect(page.getByTestId('toast-not-closable').getByRole('button')).toHaveCount(0);
  await page.getByTestId('section-toast').screenshot({ path: 'test-results/toast.png' });
});

test('a raised Toast stands at the edge, lets the page be pressed, and leaves when closed', async ({ page }) => {
  await openToasts(page);
  await page.getByTestId('toast-raise-persistent').click();
  const toast = page.getByTestId('toast-0');
  await expect(toast).toBeInViewport({ ratio: 1 });
  const height = page.viewportSize()!.height;
  await expect
    .poll(async () => {
      const box = (await toast.boundingBox())!;
      return Math.round(height - box.y - box.height);
    })
    .toBe(16);
  await page.screenshot({ path: 'test-results/toast-raised.png' });

  // The host's layer covers the whole screen; the button under it still answers.
  await page.getByTestId('toast-raise-persistent').click();
  await expect(page.getByTestId('toast-1')).toBeVisible();

  // It has no time limit, so it can be closed though it was raised with `closable: false`.
  await page.getByTestId('toast-1').getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(page.getByTestId('toast-1')).toHaveCount(0);
  await toast.getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(toast).toHaveCount(0);
});

test('a raised Toast with a time limit leaves by itself', async ({ page }) => {
  await openToasts(page);
  await page.getByTestId('toast-raise-timed').click();
  await expect(page.getByTestId('toast-0')).toContainText('Pedido salvo');
  await expect(page.getByTestId('toast-0')).toHaveCount(0);
});
