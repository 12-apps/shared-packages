import { expect, test } from '@playwright/test';

/**
 * `@12-apps/notifications/toast/react` mounted as a host mounts it
 * (`src/pages/notifications-center.tsx`, "Toasts"): the subpath resolves from
 * the built package, and a queued toast and a declarative one both land in the
 * ONE column at the top of the screen, on the inverse surface.
 *
 * No backend: the toasts are raised by the page's own buttons.
 */
test.beforeEach(async ({ page }) => {
  await page.goto('#/notifications-center');
  await expect(page.getByTestId('host-toast-raise')).toBeVisible();
});

test('draws a queued toast at the top of the screen, near-black, with its action', async ({ page }) => {
  await page.getByTestId('host-toast-raise').click();
  const toast = page.getByTestId('host-toast-saved');
  await expect(toast).toBeVisible();
  await expect(page.getByTestId('toast-viewport').getByTestId('host-toast-saved')).toBeVisible();
  const box = await toast.boundingBox();
  expect(box?.y ?? Infinity).toBeLessThan(40);
  await expect(toast).toHaveCSS('background-color', 'rgb(33, 33, 33)');
  await page.getByTestId('host-toast-undo').click();
  await expect(toast).toHaveCount(0);
});

test('draws a declarative toast in the same column and closes it from its own button', async ({ page }) => {
  await page.getByTestId('host-toast-hold').click();
  const held = page.getByTestId('host-toast-held');
  await expect(page.getByTestId('toast-slot').getByTestId('host-toast-held')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Não foi possível salvar');
  await page.getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(held).toHaveCount(0);
});

for (const viewport of [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`docks a bottom-placed toast above the bottom bar, and keeps the rest at the top (${viewport.width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // No bar: the lane sits at the bottom edge gap.
    await page.getByTestId('host-toast-copy').click();
    const copied = page.getByTestId('host-toast-copied');
    await expect(page.getByTestId('toast-viewport-bottom').getByTestId('host-toast-copied')).toBeVisible();
    // Polled: the card slides 8px into place on entry.
    await expect
      .poll(async () => {
        const box = await copied.boundingBox();
        return viewport.height - ((box?.y ?? 0) + (box?.height ?? 0));
      })
      .toBeCloseTo(12, 0);

    // A bar: the lane follows the height it publishes, with no re-raise.
    await page.getByTestId('host-toast-bar').click();
    const bar = await page.getByTestId('host-bottom-bar').boundingBox();
    await expect
      .poll(async () => {
        const box = await copied.boundingBox();
        return (bar?.y ?? 0) - ((box?.y ?? 0) + (box?.height ?? 0));
      })
      .toBeCloseTo(12, 0);

    // Raised again by id: replaced in place, never a second card.
    await page.getByTestId('host-toast-copy').click();
    await expect(copied).toHaveCount(1);

    // Every other toast stays in the top column.
    await page.getByTestId('host-toast-raise').click();
    const saved = page.getByTestId('toast-viewport').getByTestId('host-toast-saved');
    await expect(saved).toBeVisible();
    expect((await saved.boundingBox())?.y ?? Infinity).toBeLessThan(40);
    await expect(page.getByTestId('toast-viewport').getByTestId('host-toast-copied')).toHaveCount(0);

    // The close button takes it down.
    await copied.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(copied).toHaveCount(0);
  });
}

/**
 * Hosts move the TOP column with a global `[data-ui-toast-column]` rule: a
 * storefront pushes it under its notice, a register parks it in its md+ corner.
 * Injected verbatim in shape, they must never pull the bottom lane off the bar.
 */
for (const host of [
  {
    name: 'storefront notice offset',
    viewport: { width: 390, height: 844 },
    css: 'body [data-ui-toast-column] { top: calc(env(safe-area-inset-top, 0px) + 12px + var(--impersonation-offset, 0px)); }',
  },
  ...[
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
  ].map((viewport) => ({
    name: 'register md+ corner',
    viewport,
    css: '[data-ui-toast-column] { top: auto !important; margin-left: 0 !important; margin-right: auto !important; }',
  })),
]) {
  test(`keeps the bottom toast above the bar under the ${host.name} rule (${host.viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(host.viewport);
    await page.addStyleTag({ content: host.css });
    await page.getByTestId('host-toast-bar').click();
    await page.getByTestId('host-toast-copy').click();
    const copied = page.getByTestId('toast-viewport-bottom').getByTestId('host-toast-copied');
    await expect(copied).toBeVisible();
    const bar = await page.getByTestId('host-bottom-bar').boundingBox();
    await expect
      .poll(async () => {
        const box = await copied.boundingBox();
        return (bar?.y ?? 0) - ((box?.y ?? 0) + (box?.height ?? 0));
      })
      .toBeCloseTo(12, 0);
    // A host's margins never shrink or shift the card: it spans the whole lane.
    const lane = await page.getByTestId('toast-viewport-bottom').boundingBox();
    const card = await copied.boundingBox();
    expect(card?.width ?? 0).toBeCloseTo(lane?.width ?? -1, 0);
    expect(card?.x ?? 0).toBeCloseTo(lane?.x ?? -1, 0);
  });
}
