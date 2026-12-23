import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * THE NATIVE AlertDialog, DRIVEN — from the PUBLISHED tarball through Metro and
 * react-native-web: which way out calls what, where the keyboard goes, and what
 * a phone can still reach under a long text.
 */

const focused = (page: Page): Promise<string | null | undefined> =>
  page.evaluate(() => document.activeElement?.getAttribute('data-testid'));

async function openQuestion(page: Page, opener: string, size = { width: 390, height: 844 }): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/?view=overlays');
  await page.getByTestId(opener).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
}

/**
 * Writes down, frame by frame from now on, how the dialog is laid out: the
 * paper's size, and the size and the place in it of each button.
 */
const watchShapes = (page: Page, id: string): Promise<void> =>
  page.evaluate((testId) => {
    const shapes: string[] = [];
    Object.assign(window, { shapes, frames: 0 });
    const look = (): void => {
      const paper = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
      const buttons = ['cancel', 'confirm'].map((name) => document.querySelector<HTMLElement>(`[data-testid="${testId}-${name}-button"]`));
      if (paper && buttons.every(Boolean)) {
        // Offsets, not boxes: the paper fades and grows as it opens.
        const [cancel, confirm] = buttons.map((button) => [button?.parentElement?.offsetTop ?? 0, button?.offsetHeight ?? 0]);
        const shape = JSON.stringify({ paper: [paper.offsetWidth, paper.offsetHeight], cancel, confirm });
        if (shapes.at(-1) !== shape) shapes.push(shape);
        (window as unknown as { frames: number }).frames += 1;
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, id);

/** The shapes seen since, once `frames` more frames have been drawn. */
const shapesAfter = async (page: Page, frames: number): Promise<string[]> => {
  const drawn = await page.evaluate(() => (window as unknown as { frames: number }).frames);
  await page.waitForFunction((until) => (window as unknown as { frames: number }).frames >= until, drawn + frames);
  return page.evaluate(() => (window as unknown as { shapes: string[] }).shapes);
};

test.describe('the native AlertDialog', () => {
  test('is named by its title, and asks over a centred paper', async ({ page }) => {
    await openQuestion(page, 'alert-open');
    const paper = page.getByRole('alertdialog', { name: 'Remover a comanda 12?' });
    await expect(paper).toBeVisible();
    await expect(paper).toHaveAccessibleDescription('Os itens dela saem da mesa.');
    const box = await paper.boundingBox();
    expect((box?.x ?? 0) * 2 + (box?.width ?? 0)).toBeCloseTo(390, 0);
    expect(Math.abs((box?.y ?? 0) * 2 + (box?.height ?? 0) - 844)).toBeLessThanOrEqual(1);
  });

  for (const { name, leave, answers } of [
    { name: 'the confirm', leave: async (page: Page) => { await page.getByTestId('alert-confirm-button').click(); }, answers: 'remover' },
    { name: 'the cancel', leave: async (page: Page) => { await page.getByTestId('alert-cancel-button').click(); }, answers: 'manter, fechar' },
    { name: 'the X', leave: async (page: Page) => { await page.getByRole('button', { name: 'Fechar' }).click(); }, answers: 'manter, fechar' },
    { name: 'the backdrop', leave: (page: Page) => page.mouse.click(5, 5), answers: 'fechar' },
    { name: 'Escape', leave: (page: Page) => page.keyboard.press('Escape'), answers: 'fechar' },
  ]) {
    test(`closes by ${name}, which answers "${answers}" once`, async ({ page }) => {
      await openQuestion(page, 'alert-open');
      await leave(page);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect(page.getByTestId('alert-answers')).toHaveText(`Respostas: ${answers}`);
    });
  }

  test('opens on its confirm, goes round its controls alone, and gives the focus back', async ({ page }) => {
    await openQuestion(page, 'alert-open');
    await expect.poll(() => focused(page)).toBe('alert-confirm-button');
    const rounds = {
      Tab: ['alert-close-button', 'alert-cancel-button', 'alert-confirm-button', 'alert-close-button'],
      'Shift+Tab': ['alert-confirm-button', 'alert-cancel-button', 'alert-close-button'],
    };
    for (const [key, stops] of Object.entries(rounds)) {
      for (const stop of stops) {
        await page.keyboard.press(key);
        await expect.poll(() => focused(page)).toBe(stop);
      }
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe('alert-open');
  });

  test('keeps its buttons on a 320 phone under a long text, and its field in view as the window shrinks', async ({ page }) => {
    await openQuestion(page, 'alert-open-pin', { width: 320, height: 568 });
    const [field, confirm, cancel] = ['alert-pin-field', 'alert-pin-confirm-button', 'alert-pin-cancel-button'].map((id) => page.getByTestId(id));
    await expect(field).not.toBeInViewport();
    // A browser's field asks for more width than this phone leaves: the paper keeps its margin.
    expect(await page.getByRole('alertdialog').boundingBox()).toMatchObject({ x: 32, width: 256 });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await field.click();
    await page.setViewportSize({ width: 320, height: 430 });
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    // Too short for the title, the field and the buttons at once: the paper scrolls to them.
    await page.setViewportSize({ width: 320, height: 300 });
    await expect(field).toBeInViewport({ ratio: 1 });
    const paper = await page.getByRole('alertdialog').boundingBox();
    await page.mouse.move(160, (paper?.y ?? 0) + (paper?.height ?? 0) / 2);
    for (const button of [confirm, cancel]) {
      await expect(async () => {
        await page.mouse.wheel(0, 60);
        await expect(button).toBeInViewport({ ratio: 1, timeout: 200 });
      }).toPass();
    }
  });

  test('keeps two-line buttons whole under a six-line title on a 320 phone, and a scroll away with the keyboard up', async ({ page }) => {
    await openQuestion(page, 'alert-open-long', { width: 320, height: 568 });
    const paper = page.getByRole('alertdialog');
    const buttons = ['alert-long-confirm-button', 'alert-long-cancel-button'].map((id) => page.getByTestId(id));
    /** How far the button's foot is above the paper's: a cut one is under it. */
    const above = async (button: Locator): Promise<number> => {
      const [outer, inner] = [await paper.boundingBox(), await button.boundingBox()];
      return (outer?.y ?? 0) + (outer?.height ?? 0) - (inner?.y ?? 0) - (inner?.height ?? 0);
    };
    for (const button of buttons) await expect.poll(() => above(button)).toBeGreaterThanOrEqual(24);
    // The words still have a line of their own to scroll in.
    expect((await page.getByTestId('alert-long-content').boundingBox())?.height).toBeGreaterThanOrEqual(48);
    await page.setViewportSize({ width: 320, height: 300 });
    await page.mouse.move(160, 150);
    for (const button of buttons) {
      await expect(async () => {
        await page.mouse.wheel(0, 60);
        expect(await above(button)).toBeGreaterThanOrEqual(0);
        await expect(button).toBeInViewport({ ratio: 1, timeout: 200 });
      }).toPass();
    }
  });

  for (const width of [320, 390]) {
    test(`moves nothing at ${width} px when the tapped confirm starts to load`, async ({ page }) => {
      await openQuestion(page, 'alert-open-send', { width, height: 568 });
      const place = (id: string) => page.getByTestId(id).boundingBox();
      const tops = async (): Promise<unknown> => {
        const paper = await place('alert-send');
        const rows = await Promise.all(['close', 'cancel', 'confirm'].map((id) => place(`alert-send-${id}-button`)));
        return [paper, ...rows.map((box) => [box?.y, box?.height])];
      };
      await expect.poll(() => focused(page)).toBe('alert-send-confirm-button');
      const side = async (): Promise<string> =>
        ((await place('alert-send-cancel-button'))?.y ?? 0) > ((await place('alert-send-confirm-button'))?.y ?? 0) ? 'under' : 'beside';
      // No room for the spinner beside "Manter" at 320: stacked from the start, the filled one on top.
      await expect.poll(side).toBe(width === 320 ? 'under' : 'beside');
      for (const label of ['Manter', 'Remover']) await expect(page.getByText(label, { exact: true })).toHaveCount(1);
      const before = await tops();
      await page.getByTestId('alert-send-confirm-button').click();
      await expect(page.getByTestId('alert-send-loading-spinner')).toBeVisible();
      expect(await tops()).toEqual(before);
    });
  }

  for (const width of [320, 390, 1280]) {
    for (const question of ['item', 'sale', 'send', 'long']) {
      test(`has one shape from the first frame to rest at ${width} px: ${question}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/?view=overlays');
        const id = `alert-${question}`;
        await watchShapes(page, id);
        await page.getByTestId(`alert-open-${question}`).click();
        await expect(page.getByTestId(`${id}-confirm-button`)).toBeVisible();
        expect(await shapesAfter(page, 30)).toHaveLength(1);
        if (question === 'long') return;
        // And the same one as the spinner comes.
        await page.getByTestId(`${id}-confirm-button`).click();
        await expect(page.getByTestId(`${id}-loading-spinner`)).toBeVisible();
        expect(await shapesAfter(page, 10)).toHaveLength(1);
      });
    }
  }

  test('holds the confirm until the PIN is typed, and both buttons while it sends', async ({ page }) => {
    await openQuestion(page, 'alert-open-pin');
    const confirm = page.getByTestId('alert-pin-confirm-button');
    const press = async (id: string): Promise<void> => {
      const box = await page.getByTestId(id).boundingBox();
      await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    };
    await press('alert-pin-confirm-button');
    await page.getByTestId('alert-pin-field').fill('1234');
    await confirm.click();
    await expect(page.getByTestId('alert-pin-loading-spinner')).toBeVisible();
    await press('alert-pin-confirm-button');
    await press('alert-pin-cancel-button');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    // The X stays the way out, as on the web.
    await page.getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByTestId('alert-answers')).toHaveText('Respostas: cancelar, voltar, fechar');
  });
});
