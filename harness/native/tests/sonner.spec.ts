import { expect, test, type Page } from '@playwright/test';

/** The published `feedback/Sonner`: raised by the imperative `toast`, in the provider the app writes in its root view. */
async function openSonner(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('sonner-raise-timed').scrollIntoViewIfNeeded();
}

test('a raised Sonner stands at the top, over the scrolled page, runs its action and leaves when closed', async ({
  page,
}) => {
  await openSonner(page);
  await page.getByTestId('sonner-raise-persistent').click();
  const toast = page.getByTestId('sonner-1');
  await expect(toast).toHaveRole('alert');
  await expect(toast).toHaveAttribute('aria-live', 'assertive');
  await expect(toast).toContainText('Coca-Cola 2 L');
  await expect.poll(async () => Math.round((await toast.boundingBox())!.y)).toBe(16);
  await expect(toast).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/sonner-raised.png' });

  await toast.getByRole('button', { name: 'Desfazer 0' }).click();
  await expect(page.getByTestId('sonner-undone')).toHaveText('Desfeitos: 1');

  // It has no time limit, so it can be closed though it was raised with `closable: false`.
  await toast.getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(toast).toHaveCount(0);
});

test('a raised Sonner with a time limit leaves by itself', async ({ page }) => {
  await openSonner(page);
  await page.getByTestId('sonner-raise-timed').click();
  await expect(page.getByTestId('sonner-1')).toContainText('Pedido salvo');
  await expect(page.getByTestId('sonner-1')).toHaveCount(0);
});

test('at 320 a long action or cancel label wraps inside its button, whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openSonner(page);
  await page.getByTestId('sonner-raise-long-labels').click();
  const toast = page.getByTestId('sonner-1');
  await expect.poll(async () => Math.round((await toast.boundingBox())!.x)).toBe(16);

  for (const name of ['action', 'cancel']) {
    const button = page.getByTestId(`sonner-1-${name}`);
    await expect(button).toBeInViewport({ ratio: 1 });
    const { wraps, cut, inside } = await button.evaluate((element) => {
      const label = element.firstElementChild!;
      const node = label.firstChild!;
      // Word by word: the space at the end of a wrapped line hangs past the label, unseen, by as much as the font makes it wide.
      const words = [...node.textContent!.matchAll(/\S+/g)].map((word) => {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        return range.getBoundingClientRect();
      });
      const holds = (box: DOMRect) =>
        words.every(
          (word) =>
            word.left >= box.left && word.right <= box.right && word.top >= box.top && word.bottom <= box.bottom,
        );
      const height = words.at(-1)!.bottom - words[0]!.top;
      return {
        wraps: height > 1.5 * parseFloat(getComputedStyle(label).lineHeight),
        cut: !holds(label.getBoundingClientRect()),
        inside: holds(element.getBoundingClientRect()),
      };
    });
    expect({ wraps, cut, inside }, name).toEqual({ wraps: true, cut: false, inside: true });
  }
});
