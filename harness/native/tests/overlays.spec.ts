import { expect, test, type Page } from '@playwright/test';

/**
 * THE OVERLAYS OF THE NATIVE BUILD, DRIVEN — Modal, StackedModal, UsableModal,
 * Drawer, TopLayer, Popover, Tooltip, MultiSelectDropdown, ContentToolbar and the Dashboard frame, from the PUBLISHED tarball through Metro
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

  test('Modal opens from the bottom edge and closes from its backdrop and from Escape', async ({ page }) => {
    await openOverlays(page, 390);
    await page.getByTestId('modal-open').click();
    const dialog = page.getByRole('dialog', { name: 'Aviso' });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('plain-modal')).toContainText('O pedido foi enviado para a cozinha.');
    // A bottom modal sits in the lower half of the window.
    const box = await page.getByTestId('plain-modal').boundingBox();
    expect(box && box.y > 900 / 2).toBe(true);
    await page.mouse.click(20, 40);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByTestId('modal-open').click();
    await expect(page.getByRole('dialog', { name: 'Aviso' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a persistent Modal ignores its backdrop and Escape and closes from its own button', async ({ page }) => {
    await openOverlays(page, 320);
    await page.getByTestId('modal-persistent-open').click();
    await expect(page.getByRole('dialog', { name: 'Confirmação' })).toBeVisible();
    await page.mouse.click(10, 20);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Confirmação' })).toBeVisible();
    await page.getByTestId('modal-persistent-close').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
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

  test('Drawer stands on the bottom edge and closes from its button, its backdrop and Escape', async ({ page }) => {
    for (const { width, paper } of [
      { width: 320, paper: { x: 0, width: 320 } },
      { width: 1280, paper: { x: 400, width: 480 } },
    ]) {
      await openOverlays(page, width);
      const sheet = page.getByTestId('gaveta-paper');
      const closers = [
        async () => {
          await page.getByRole('button', { name: 'Fechar gaveta' }).click();
        },
        async () => {
          await page.getByTestId('gaveta-backdrop').click({ position: { x: 10, y: 10 } });
        },
        async () => {
          await page.keyboard.press('Escape');
        },
      ];
      for (const close of closers) {
        await page.getByTestId('drawer-open').click();
        // The dialog role, not the paper: react-native-web hears Escape only once the modal is active.
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Mesa 12' })).toBeVisible();
        const box = await sheet.boundingBox();
        expect(box).toMatchObject(paper);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBe(900);
        await close();
        await expect(sheet).toHaveCount(0);
      }
    }
  });

  test('Drawer scrolls its content alone, and its 600px limit never passes a shorter window', async ({ page }) => {
    for (const height of [480, 900]) {
      await openOverlays(page, 390);
      await page.setViewportSize({ width: 390, height });
      await page.getByTestId('drawer-open').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      const paper = await page.getByTestId('gaveta-paper').boundingBox();
      expect(paper?.height).toBe(Math.min(600, height));
      expect((paper?.y ?? -1) + (paper?.height ?? 0)).toBe(height);

      const header = page.getByTestId('gaveta-header');
      const foot = page.getByTestId('gaveta-foot');
      const before = [await header.boundingBox(), await foot.boundingBox()];
      expect(before[0]?.y).toBe(paper?.y);
      expect((before[1]?.y ?? 0) + (before[1]?.height ?? 0)).toBe(height);
      await page.getByText('40. Escolha o que fazer com a mesa.').scrollIntoViewIfNeeded();
      await expect(page.getByText('40. Escolha o que fazer com a mesa.')).toBeInViewport();
      expect([await header.boundingBox(), await foot.boundingBox()]).toEqual(before);
    }
  });

  /**
   * What a device lets the drawer show: its scroller's range is the frame of the
   * column inside, not what overflows it, so the foot has to end within that.
   */
  const drawerReach = (page: Page) =>
    page.getByTestId('gaveta-paper').evaluate((paper) => {
      const scrolls = Array.from(paper.querySelectorAll('*')).filter(
        (node) => getComputedStyle(node).overflowY === 'auto' && node.scrollHeight > node.clientHeight + 1,
      );
      const column = paper.firstElementChild?.firstElementChild?.getBoundingClientRect();
      const foot = paper.querySelector('[data-testid="gaveta-foot"]')?.getBoundingClientRect();
      return {
        scrollers: scrolls.map((node) => node.getAttribute('data-testid') ?? 'drawer'),
        footInRange: (foot?.bottom ?? Infinity) <= (column?.bottom ?? 0) + 1,
      };
    });

  for (const { shape, open } of [
    { shape: 'a plain View', open: 'drawer-open-plain' },
    { shape: 'a flex: 1 View', open: 'drawer-open-flex' },
  ]) {
    test(`Drawer scrolls to the foot of slots behind ${shape}, with one scroller`, async ({ page }) => {
      for (const height of [480, 900]) {
        await openOverlays(page, 390);
        await page.setViewportSize({ width: 390, height });
        await page.getByTestId(open).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        const paper = await page.getByTestId('gaveta-paper').boundingBox();
        expect(paper?.height).toBe(Math.min(600, height));
        expect(await drawerReach(page)).toEqual({ scrollers: ['drawer'], footInRange: true });

        const foot = page.getByTestId('gaveta-foot');
        await expect(foot).not.toBeInViewport();
        await page.mouse.move(195, height - 100);
        await page.mouse.wheel(0, 5000);
        await expect(foot).toBeInViewport({ ratio: 1 });
      }
    });
  }

  test('Drawer reaches its foot when the window leaves the content no room, and pins it again', async ({ page }) => {
    await openOverlays(page, 390);
    await page.getByTestId('drawer-open').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const foot = page.getByTestId('gaveta-foot');
    const pinned = { scrollers: ['gaveta-content'], footInRange: true };
    await expect.poll(() => drawerReach(page)).toEqual(pinned);
    await expect(foot).toBeInViewport({ ratio: 1 });

    // The content keeps scrolling, and the drawer scrolls by what the window is missing.
    await page.setViewportSize({ width: 390, height: 150 });
    await expect
      .poll(() => drawerReach(page))
      .toEqual({ scrollers: ['drawer', 'gaveta-content'], footInRange: true });
    await expect(async () => {
      await page.mouse.move(195, 120);
      await page.mouse.wheel(0, 5000);
      await expect(foot).toBeInViewport({ ratio: 1, timeout: 200 });
    }).toPass();

    await page.setViewportSize({ width: 390, height: 900 });
    await expect.poll(() => drawerReach(page)).toEqual(pinned);
    await expect(foot).toBeInViewport({ ratio: 1 });
  });

  for (const { shape, open, scroller } of [
    { shape: 'slots directly inside', open: 'drawer-open', scroller: 'gaveta-content' },
    { shape: 'slots behind a View', open: 'drawer-open-plain', scroller: 'gaveta-paper' },
  ]) {
    test(`Drawer keeps the field in use, and the place read, as the room shrinks and grows: ${shape}`, async ({ page }) => {
      await openOverlays(page, 390);
      await page.getByTestId(open).click();
      await expect(page.getByRole('dialog')).toBeVisible();

      const field = page.getByTestId('gaveta-field');
      await field.click();
      await page.keyboard.type('sem');
      for (const height of [430, 180, 150, 220, 900]) {
        await page.setViewportSize({ width: 390, height });
        await expect(field).toBeInViewport({ ratio: 1 });
      }
      await page.keyboard.type(' gelo');
      await expect(field).toHaveValue('sem gelo');

      // No field in use: the place scrolled to by hand is the one to keep.
      await field.blur();
      const line = page.getByText('9. Escolha o que fazer com a mesa.', { exact: true });
      const at = (): Promise<number | undefined> => line.boundingBox().then((box) => box?.y);
      await page.getByTestId(scroller).hover();
      await page.mouse.wheel(0, -9999);
      await expect(page.getByText('1. Escolha o que fazer com a mesa.', { exact: true })).toBeInViewport({ ratio: 1 });
      const top = (await at()) ?? 0;
      await page.mouse.wheel(0, 190);
      const read = top - 190;
      await expect.poll(at).toBe(read);
      await expect(line).toBeInViewport();
      await page.setViewportSize({ width: 390, height: 150 });
      await expect.poll(() => page.getByTestId('gaveta-paper').boundingBox().then((box) => box?.height)).toBe(150);
      await page.setViewportSize({ width: 390, height: 900 });
      await expect.poll(at).toBe(read);
    });
  }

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
        const text = page.getByTestId(`tooltip-${state}-button`).getByText(label);
        // A tap and a mouse press are aimed at the window: what stands under its foot takes neither.
        await text.scrollIntoViewIfNeeded();
        const box = await text.boundingBox();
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
      await openOverlays(page, 320);
      const face = page.getByTestId('tooltip-avatar-face');
      const bubble = page.getByTestId('tooltip-avatar-content');
      const count = page.getByTestId('tooltip-avatar-count');
      await face.scrollIntoViewIfNeeded();
      await expect(face).toBeEnabled();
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

    test('a Popover closes at the first press of a mouse that comes after a finger', async ({ page }) => {
      await openOverlays(page, 390);
      await page.getByTestId('popover-open').tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.touchscreen.tap(380, 890);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // By a key, so that the press outside is the first the mouse makes.
      await page.getByTestId('popover-open').press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.mouse.click(380, 890);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });

  test('a click on a Popover, or outside it, is no press of the card it is written in', async ({ page }) => {
    await openOverlays(page, 390);
    await page.getByTestId('popover-card-open').click();
    await expect(page.getByRole('dialog', { name: 'Pedido' })).toBeVisible();
    await page.getByTestId('popover-in-card-paper').click();
    await expect(page.getByTestId('popover-card-count')).toHaveText('Pedido: 0');
    await page.mouse.click(380, 10);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('popover-card-count')).toHaveText('Pedido: 0');
    // The card does count a press of its own.
    await page.getByTestId('popover-card-count').click();
    await expect(page.getByTestId('popover-card-count')).toHaveText('Pedido: 1');
  });

  for (const width of [320, 1280]) {
    test(`a nonModal Popover in a Dialog is drawn whole, past the edge of the dialog, at ${width}`, async ({ page }) => {
      await openOverlays(page, width);
      await page.getByTestId('popover-dialog-open').click();
      await expect(page.getByRole('dialog', { name: 'Editar item' })).toBeVisible();
      const paper = page.getByTestId('popover-dialog-notice-paper');
      // A ratio of 1: no ancestor cuts any of it.
      await expect(paper).toBeInViewport({ ratio: 1 });
      const gap = async (): Promise<number> => {
        const [button, notice] = [await page.getByTestId('popover-dialog-add').boundingBox(), await paper.boundingBox()];
        return button && notice ? Math.round(notice.y - button.y - button.height) : Number.NaN;
      };
      await expect.poll(gap).toBe(0);
    });
  }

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
  test('ContentToolbar: a partial checkbox below md, the text button from md, and the filter trigger', async ({ page }) => {
    await openOverlays(page, 360);
    const section = page.getByTestId('section-content-toolbar');
    const box = section.getByTestId('toolbar-select-all-checkbox');
    await expect(box).toHaveAttribute('aria-label', 'Selecionar todos os aparelhos');
    await expect(box).toHaveAttribute('aria-checked', 'false');
    await section.getByTestId('toolbar-pick-one').click();
    await expect(box).toHaveAttribute('aria-checked', 'mixed');
    await expect(section.getByTestId('selected-count-indicator')).toHaveText('1 selecionado');
    await box.click();
    await expect(box).toHaveAttribute('aria-checked', 'true');
    await expect(section.getByTestId('selected-count-indicator')).toHaveText('3 selecionados');
    await section.getByTestId('toolbar-clear-all').click();
    await expect(section.getByTestId('selected-count-indicator')).toHaveCount(0);
    // Nothing of the bar ends past the 360 width: its own box and the filters at its right edge.
    for (const id of ['content-toolbar', 'toolbar-filters']) {
      const edge = await section.getByTestId(id).boundingBox();
      expect(edge).not.toBeNull();
      expect((edge?.x ?? 0) + (edge?.width ?? 0)).toBeLessThanOrEqual(360);
    }

    const filters = section.getByTestId('toolbar-filters');
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(section.getByTestId('toolbar-filters-count')).toHaveText('2');
    await filters.click();
    await expect(filters).toHaveAttribute('aria-expanded', 'true');

    await openOverlays(page, 1280);
    await expect(page.getByTestId('toolbar-select-all-checkbox')).toHaveCount(0);
    await expect(page.getByTestId('toolbar-select-all')).toHaveText('Selecionar todos nesta página');
  });

  test('ContentToolbar on a 320 phone: Clear All and the count stay clear of four leading controls, in whole words', async ({ page }) => {
    await openOverlays(page, 320);
    const section = page.getByTestId('section-content-toolbar-leading');
    const clear = await section.getByTestId('leading-clear-all').boundingBox();
    const count = await section.getByTestId('selected-count-indicator').boundingBox();
    const leading = await section.getByTestId('content-toolbar-leading').boundingBox();
    expect(clear).not.toBeNull();
    expect(count).not.toBeNull();
    expect(leading).not.toBeNull();
    // The selection's boxes end before the leading group starts: nothing is drawn over it.
    for (const own of [clear, count]) {
      expect((own?.x ?? 0) + (own?.width ?? 0)).toBeLessThanOrEqual(leading?.x ?? 0);
    }
    // The count is read whole: one line with an ellipsis is how a cut shows.
    const cut = await section.getByTestId('selected-count-indicator').evaluate((el) => {
      const style = getComputedStyle(el);
      return style.whiteSpace === 'nowrap' || style.textOverflow === 'ellipsis';
    });
    expect(cut).toBe(false);
    // Squeezed by four leading controls, each label wraps by whole words, as the web's does: no word spans two lines.
    for (const id of ['leading-clear-all', 'selected-count-indicator']) {
      const broken = await section.getByTestId(id).evaluate((el) => {
        const split: string[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            const lines = new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top)));
            if (lines.size > 1) split.push(word[0]);
          }
        }
        return split;
      });
      expect(broken).toEqual([]);
    }
  });
});
