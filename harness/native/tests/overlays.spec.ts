import { expect, test, type Page } from '@playwright/test';

/**
 * THE OVERLAYS OF THE NATIVE BUILD, DRIVEN — StackedModal, UsableModal,
 * TopLayer, Popover, Tooltip, MultiSelectDropdown and the Dashboard frame, from the PUBLISHED tarball through Metro
 * and react-native-web. Each `Modal` is the dialog react-native-web draws, so
 * a dialog is found by its accessible name.
 */

async function openOverlays(page: Page, width = 420): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/?view=overlays');
  await expect(page.getByTestId('gallery-overlays')).toBeVisible();
}

test.describe('the overlays of the native build', () => {
  test('Dashboard draws its header heading, its action and its body under the prefix', async ({ page }) => {
    await openOverlays(page);
    await expect(page.getByTestId('dashboard')).toBeVisible();
    await expect(page.getByTestId('dashboard-header').getByRole('heading', { name: 'Aparelhos', level: 1 })).toBeVisible();
    await expect(page.getByTestId('dashboard-action')).toBeVisible();
    await expect(page.getByTestId('dashboard-body')).toHaveText('Três aparelhos ligados à loja.');
  });

  test('StackedModal opens a child panel with a Back arrow, and Back and ✕ close them in order', async ({ page }) => {
    await openOverlays(page, 1280);
    await page.getByTestId('stacked-open').click();
    const root = page.getByRole('dialog', { name: 'Aparelhos' });
    await expect(root).toBeVisible();
    // The root panel has no way back, only ✕.
    await expect(page.getByTestId('stacked-root-back-button')).toHaveCount(0);
    // At 1280 the panel takes the web's share of the window (60% from 1200).
    expect((await page.getByTestId('stacked-root').boundingBox())?.width).toBe(768);

    await page.getByTestId('stacked-open-child').click();
    await expect(page.getByRole('dialog', { name: 'Balança do balcão' })).toBeVisible();
    await page.getByTestId('stacked-child-back-button').click();
    await expect(page.getByRole('dialog', { name: 'Balança do balcão' })).toHaveCount(0);
    await expect(root).toBeVisible();

    await page.getByTestId('stacked-root-close-button').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('StackedModal three deep: Back from the third panel shows the second on top, then the root', async ({ page }) => {
    for (const width of [390, 1280]) {
      await openOverlays(page, width);
      await page.getByTestId('stacked-open').click();
      await page.getByTestId('stacked-open-child').click();
      await page.getByTestId('stacked-open-grand').click();
      await expect(page.getByRole('dialog', { name: 'Calibrar a balança' })).toBeVisible();

      await page.getByTestId('stacked-grand-back-button').click();
      // The second panel is the dialog on top, and the point at its header is its own, not the root's.
      await expect(page.getByRole('dialog', { name: 'Balança do balcão' })).toBeVisible();
      const header = await page.getByTestId('stacked-child-title').boundingBox();
      const onTop = await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid="stacked-child"]') !== null,
        { x: (header?.x ?? 0) + 4, y: (header?.y ?? 0) + (header?.height ?? 0) / 2 },
      );
      expect(onTop).toBe(true);

      await page.getByTestId('stacked-child-back-button').click();
      await expect(page.getByRole('dialog', { name: 'Aparelhos' })).toBeVisible();
      await page.getByTestId('stacked-root-close-button').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  test('StackedModal closes from its backdrop and from Escape', async ({ page }) => {
    await openOverlays(page, 1280);
    await page.getByTestId('stacked-open').click();
    await expect(page.getByRole('dialog', { name: 'Aparelhos' })).toBeVisible();
    await page.mouse.click(40, 450);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByTestId('stacked-open').click();
    await expect(page.getByRole('dialog', { name: 'Aparelhos' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('UsableModal is a sheet with a grip on a phone and saves from its footer', async ({ page }) => {
    await openOverlays(page, 390);
    await page.getByTestId('usable-open').click();
    await expect(page.getByRole('heading', { name: 'Novo aparelho' })).toBeVisible();
    // The sheet is a dialog named by its title, as the panel is.
    await expect(page.getByRole('dialog', { name: 'Novo aparelho' })).toBeVisible();
    await expect(page.getByTestId('usable-grip')).toBeVisible();
    const sheet = await page.getByTestId('usable').boundingBox();
    expect(sheet?.width).toBe(390);
    expect(Math.round((sheet?.y ?? 0) + (sheet?.height ?? 0))).toBe(900);
    await page.getByTestId('usable-save').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('UsableModal is a stacked panel from 600px, with the footer pinned', async ({ page }) => {
    await openOverlays(page, 1280);
    await page.getByTestId('usable-open').click();
    await expect(page.getByRole('dialog', { name: 'Novo aparelho' })).toBeVisible();
    await expect(page.getByTestId('usable-grip')).toHaveCount(0);
    await expect(page.getByTestId('usable-footer')).toBeVisible();
    await page.getByTestId('usable-close-button').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('TopLayer covers the open panel, takes the focus, and Escape closes the layer alone', async ({ page }) => {
    await openOverlays(page, 1280);
    await page.getByTestId('top-layer-open-panel').click();
    await expect(page.getByRole('dialog', { name: 'Leitor' })).toBeVisible();
    await page.getByTestId('top-layer-open').click();

    const layer = page.getByRole('dialog', { name: 'Câmera' });
    await expect(layer).toBeVisible();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByTestId('top-layer-close')).toBeFocused();
    // The point where the panel sits is the layer's now.
    const onTop = await page.evaluate(() => document.elementFromPoint(1000, 450)?.closest('[data-testid="top-layer"]') !== null);
    expect(onTop).toBe(true);

    await page.keyboard.press('Escape');
    await expect(layer).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Leitor' })).toBeVisible();
  });

  test('Tooltip shows its hint on a tap, under the portal, and closes on the second one', async ({ page }) => {
    await openOverlays(page, 320);
    await expect(page.getByTestId('tooltip-content')).toHaveCount(0);
    await page.getByTestId('tooltip-trigger').click();
    await expect(page.getByTestId('tooltip-content')).toHaveText('Esta mesa não tem itens para imprimir.');
    const box = await page.getByTestId('tooltip-content').boundingBox();
    expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    await page.getByTestId('tooltip-trigger').click();
    await expect(page.getByTestId('tooltip-content')).toHaveCount(0);
  });

  test('Popover opens under its button, wraps at maxWidth, and closes from outside and from Escape', async ({ page }) => {
    await openOverlays(page, 320);
    const paper = page.getByTestId('popover-paper');
    await page.getByTestId('popover-open').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const button = await page.getByTestId('popover-open').boundingBox();
    const bottom = Math.round((button?.y ?? 0) + (button?.height ?? 0));
    await expect.poll(async () => Math.round((await paper.boundingBox())?.y ?? 0)).toBe(bottom);
    expect((await paper.boundingBox())?.width).toBeLessThanOrEqual(220);

    await page.mouse.click(310, 10);
    await expect(paper).toHaveCount(0);

    await page.getByTestId('popover-open').click();
    // The dialog role, not the paper: react-native-web hears Escape only once the modal is active.
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(paper).toHaveCount(0);
  });

  test('Popover opens on its content, and Tab and Shift+Tab go round it without the backdrop', async ({ page }) => {
    await openOverlays(page, 390);
    const done = page.getByTestId('popover-done');
    const details = page.getByTestId('popover-details');
    for (const open of ['mouse', 'Enter']) {
      if (open === 'mouse') await page.getByTestId('popover-open').click();
      else await page.getByTestId('popover-open').press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      /* eslint-disable test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself. */
      await expect(done).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(details).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(done).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(details).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByTestId('popover-open')).toBeFocused();
      /* eslint-enable test-flakiness/no-focus-check */
    }
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true });

    // A disabled `<button>` sends no mouse events from what is inside it, so the label is aimed at by its place.
    for (const [state, label, hint] of [
      ['disabled', 'Fechar conta', 'Lance um pedido antes de fechar.'],
      ['loading', 'Enviar pedido', 'Aguarde o envio terminar.'],
    ] as const) {
      test(`Tooltip opens from the label of a ${state} Button, by tap and by long press`, async ({ page }) => {
        await openOverlays(page, 320);
        const box = await page.getByTestId(`tooltip-${state}-button`).getByText(label).boundingBox();
        const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
        const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
        const bubble = page.getByTestId(`tooltip-${state}-content`);
        await page.touchscreen.tap(x, y);
        await expect(bubble).toHaveText(hint);
        await page.touchscreen.tap(x, y);
        await expect(bubble).toHaveCount(0);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await expect(bubble).toHaveText(hint);
        await page.mouse.up();
        await expect(bubble).toHaveText(hint);
      });
    }

    test('a Tooltip over a Chip with no onClick opens on a tap on the chip', async ({ page }) => {
      await openOverlays(page, 320);
      const chip = page.getByTestId('tooltip-chip-trigger').getByText('Salão');
      const bubble = page.getByTestId('tooltip-chip-content');
      await chip.tap();
      await expect(bubble).toHaveText('Pedidos feitos no salão.');
      await chip.tap();
      await expect(bubble).toHaveCount(0);
    });

    test('a loading Avatar opens its Tooltip by pointer and keeps its keyboard press', async ({ page }) => {
      await page.goto('/');
      const face = page.getByTestId('tooltip-avatar-face');
      const bubble = page.getByTestId('tooltip-avatar-content');
      const count = page.getByTestId('tooltip-avatar-count');
      await face.scrollIntoViewIfNeeded();
      await expect(face).toBeEnabled();
      await face.focus();
      await face.press('Enter');
      await face.press('Space');
      await expect(count).toHaveText('Aberturas: 2');
      await expect(bubble).toHaveCount(0);
      // The spinner lies over the avatar, so the pointer is aimed at the place and not at the element.
      const box = await face.boundingBox();
      await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
      await expect(bubble).toHaveText('Enviando a foto.');
      await expect(count).toHaveText('Aberturas: 2');
      await expect(page.getByTestId('tooltip-avatar-trigger')).not.toHaveAttribute('aria-disabled');
      await expect(page.getByTestId('tooltip-avatar-trigger')).not.toHaveAttribute('tabindex');
    });

    test('a Tooltip with an empty title leaves the tap and the long press to the pressable around it', async ({ page }) => {
      await openOverlays(page, 320);
      const count = page.getByTestId('tooltip-around-count');
      const row = page.getByText('Mesa 9, sem aviso');
      await row.tap();
      await expect(count).toHaveText('Toques: 1 · Longos: 0');
      await row.hover();
      await page.mouse.down();
      await expect(count).toHaveText('Toques: 1 · Longos: 1');
      await page.mouse.up();
      await expect(count).toHaveText('Toques: 1 · Longos: 1');
    });

    test('a tap outside a Popover closes it and does not press what is under the tap', async ({ page }) => {
      await openOverlays(page, 390);
      await page.getByTestId('popover-open').tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      const covered = await page.getByTestId('popover-open-notice').boundingBox();
      await page.touchscreen.tap((covered?.x ?? 0) + (covered?.width ?? 0) / 2, (covered?.y ?? 0) + (covered?.height ?? 0) / 2);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // A press that does go through answers, so the absence below means the first tap did not.
      await page.getByTestId('popover-under').tap();
      await expect(page.getByTestId('popover-under')).toHaveText('Toques: 1');
      await expect(page.getByTestId('popover-notice-paper')).toHaveCount(0);
    });
  });

  test('a nonModal Popover is no dialog and lets a tap through to the button under it', async ({ page }) => {
    await openOverlays(page, 390);
    await page.getByTestId('popover-open-notice').click();
    await expect(page.getByTestId('popover-notice-paper')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const under = await page.getByTestId('popover-under').boundingBox();
    const paper = await page.getByTestId('popover-notice-paper').boundingBox();
    const at = { x: (under?.x ?? 0) + 30, y: (under?.y ?? 0) + (under?.height ?? 0) / 2 };
    // The paper does cover the point that is tapped.
    expect(paper?.x).toBeLessThanOrEqual(at.x);
    expect(paper?.y).toBeLessThanOrEqual(at.y);
    expect((paper?.y ?? 0) + (paper?.height ?? 0)).toBeGreaterThan(at.y);
    await page.mouse.click(at.x, at.y);
    await expect(page.getByTestId('popover-under')).toHaveText('Toques: 1');
  });

  test('MultiSelectDropdown stays open while boxes are ticked, names the pick, clears it and closes', async ({ page }) => {
    await openOverlays(page, 320);
    await page.getByTestId('roles').click();
    const paper = page.getByTestId('roles-paper');
    await page.getByRole('checkbox', { name: 'Caixa (5)' }).click();
    await expect(page.getByRole('checkbox', { name: 'Caixa (5)' })).toBeChecked();
    await expect(paper).toBeVisible();
    await expect(page.getByTestId('roles')).toContainText('Caixa');
    const box = await paper.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);

    await page.getByTestId('roles-clear').click();
    await expect(paper).toHaveCount(0);
    await expect(page.getByTestId('roles')).toContainText('Todos');

    // No search field: the focus lands on the first option, and a press outside hands it back.
    await page.getByTestId('roles').click();
    await expect(page.locator('[role=checkbox][aria-label="Gerente (2)"]:focus')).toHaveCount(1);
    await page.mouse.click(315, 890);
    await expect(paper).toHaveCount(0);
    await expect(page.locator('[data-testid=roles]:focus')).toHaveCount(1);
  });
});
