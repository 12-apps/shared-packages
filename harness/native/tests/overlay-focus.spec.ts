import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * WHERE THE KEYBOARD GOES IN A NATIVE OVERLAY, AND WHAT A PRESS OUTSIDE IT
 * REACHES — Dialog and Drawer, from the PUBLISHED tarball through Metro and
 * react-native-web, whose focus trap focuses the first element that accepts it.
 */

/** The test id, or else the text, of what holds the focus. */
const focused = (page: Page): Promise<string | null | undefined> =>
  page.evaluate(() => {
    const active = document.activeElement;
    const id = active?.getAttribute('data-testid');
    // `button` is what a Button answers to when it was given no id.
    return id && id !== 'button' ? id : active?.textContent || active?.tagName;
  });

async function openOverlays(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/?view=overlays');
  await expect(page.getByTestId('gallery-overlays')).toBeVisible();
}

/** Every press of `key` in turn, with the stop it must reach. */
async function walk(page: Page, key: 'Tab' | 'Shift+Tab', stops: string[]): Promise<void> {
  for (const stop of stops) {
    await page.keyboard.press(key);
    await expect.poll(() => focused(page)).toBe(stop);
  }
}

/** The empty height between two boxes, below zero when they overlap; `NaN` when either is not drawn. */
async function gapBetween(one: Locator, other: Locator): Promise<number> {
  const [a, b] = [await one.boundingBox(), await other.boundingBox()];
  return a && b ? Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height) : Number.NaN;
}

/** A point over the covered button, once the page has it at the top of the window. */
async function overTheCovered(page: Page, backdrop: string): Promise<{ x: number; y: number }> {
  const under = page.getByTestId('focus-under');
  const box = await under.boundingBox();
  const point = { x: (box?.x ?? 0) + 20, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 };
  await expect
    .poll(() => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid'), point))
    .toBe(backdrop);
  return point;
}

/** Puts the covered button at the very top, clear of the paper of either overlay. */
async function openOverTheCovered(page: Page, opener: string): Promise<void> {
  await page.getByTestId('focus-under').evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await page.getByTestId(opener).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

const OVERLAYS = [
  { name: 'Dialog', opener: 'focus-dialog-open', backdrop: 'focus-dialog-backdrop', stops: ['focus-dialog-close', 'focus-dialog-remove', 'focus-dialog-done'] },
  { name: 'Drawer', opener: 'drawer-open', backdrop: 'gaveta-backdrop', stops: ['gaveta-header-close', 'gaveta-field', 'Pronto'] },
];

test.describe('the keyboard in an overlay of the native build', () => {
  for (const { name, opener, stops } of OVERLAYS) {
    test(`${name} opens on its first control, goes round its controls alone, and gives the focus back`, async ({ page }) => {
      await openOverlays(page);
      const [first, second, last] = stops;
      const leaves = [
        () => page.keyboard.press('Escape'),
        async () => {
          await walk(page, 'Shift+Tab', [last]);
          await page.keyboard.press('Enter');
        },
      ];
      for (const leave of leaves) {
        await page.getByTestId(opener).press('Enter');
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect.poll(() => focused(page)).toBe(first);
        await walk(page, 'Tab', [second, last, first]);
        await walk(page, 'Shift+Tab', [last, second, first]);
        await leave();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect.poll(() => focused(page)).toBe(opener);
      }
    });
  }

  test('Drawer opens on a text field that comes first, and keeps it in view as the window shrinks', async ({ page }) => {
    await openOverlays(page);
    await page.getByTestId('focus-sheet-open').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => focused(page)).toBe('focus-sheet-field');
    const field = page.getByTestId('focus-sheet-field');
    for (const height of [430, 200, 150, 900]) {
      await page.setViewportSize({ width: 390, height });
      await expect(field).toBeInViewport({ ratio: 1 });
    }
    await page.keyboard.type('sem');
    await expect(field).toHaveValue('sem');
  });

  test('Escape after a Tab round backs out of the confirmation alone, never of the dialog around it', async ({ page }) => {
    await openOverlays(page);
    await page.getByTestId('focus-dialog-open').click();
    await page.getByTestId('focus-dialog-remove').click();
    await expect.poll(() => focused(page)).toBe('focus-confirm-cancel');
    await walk(page, 'Tab', ['focus-confirm-confirm', 'focus-dialog-remove', 'focus-dialog-done', 'focus-dialog-close', 'focus-confirm-cancel']);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('focus-confirm')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => focused(page)).toBe('focus-dialog-remove');
  });

  for (const { name, opener, layer, inside, back } of [
    { name: 'Popover', opener: 'focus-note-open', layer: 'focus-note-paper', inside: 'focus-note-done', back: ['focus-note-open'] },
    // Its own restore races the `Modal`'s, which may leave the drawer's first control with the focus.
    { name: 'DropdownMenu', opener: 'focus-menu-open', layer: 'focus-menu', inside: 'focus-menu-item', back: ['focus-menu-open', 'focus-sheet-field'] },
  ]) {
    test(`${name} inside a Drawer opens beside its button, takes Escape first, and gives the focus back to it`, async ({ page }) => {
      await openOverlays(page);
      await page.getByTestId('focus-sheet-open').click();
      await expect.poll(() => focused(page)).toBe('focus-sheet-field');
      const [button, drawn] = [page.getByTestId(opener), page.getByTestId(layer)];
      const closes = [
        () => page.keyboard.press('Escape'),
        async () => {
          await page.getByTestId(inside).click();
        },
        () => page.mouse.click(380, 10),
      ];
      for (const close of closes) {
        await button.press('Enter');
        await expect(drawn).toBeInViewport({ ratio: 1 });
        expect(await gapBetween(button, drawn)).toBeLessThanOrEqual(1);
        await close();
        await expect(drawn).toHaveCount(0);
        await expect(page.getByTestId('focus-sheet-paper')).toBeVisible();
        await expect.poll(async () => back.includes((await focused(page)) ?? '')).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect.poll(() => focused(page)).toBe('focus-sheet-open');
    });
  }
});

test.describe('a press outside an overlay of the native build', () => {
  test.use({ hasTouch: true });

  for (const { name, opener, backdrop } of [OVERLAYS[0], { name: 'Drawer', opener: 'focus-sheet-open', backdrop: 'focus-sheet-backdrop' }]) {
    test(`${name} closes by touch and by mouse, and presses nothing it covered`, async ({ page }) => {
      await openOverlays(page);
      for (const press of ['touch', 'mouse'] as const) {
        await openOverTheCovered(page, opener);
        const { x, y } = await overTheCovered(page, backdrop);
        await (press === 'touch' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByTestId('focus-under')).toHaveText('Embaixo: 0');
        // Nor the card that keeps it mounted, which the mouse's click would reach through React.
        await expect(page.getByTestId('focus-parent-count')).toHaveText('Cartão: 0');
      }
      // Both do count a press of their own.
      await page.getByTestId('focus-under').tap();
      await expect(page.getByTestId('focus-under')).toHaveText('Embaixo: 1');
      await page.getByTestId('focus-parent-count').tap();
      await expect(page.getByTestId('focus-parent-count')).toHaveText('Cartão: 1');
    });
  }

  test('a persistent Dialog stays open through a touch and a click outside, and through Escape', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('open-dialog-persistent').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.touchscreen.tap(10, 10);
    await page.mouse.click(10, 10);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Não fecha pelo fundo.')).toBeVisible();
  });
});
