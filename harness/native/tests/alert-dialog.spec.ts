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
 * Writes down every layout the dialog is drawn in from now on: the paper's size,
 * and the size and the place in it of each button.
 */
const watchShapes = (page: Page, id: string): Promise<void> =>
  page.evaluate((testId) => {
    const shapes: string[] = [];
    Object.assign(window, { shapes });
    const find = (name: string): HTMLElement | null => document.querySelector(`[data-testid="${testId}${name}"]`);
    // Each commit that draws or restyles something is a layout. Offsets, not boxes: the dialog fades and grows as it opens.
    new MutationObserver(() => {
      const [outer, row, cancel, confirm] = ['', '-actions', '-cancel-button', '-confirm-button'].map(find);
      if (!outer || !row || !cancel || !confirm) return;
      const places = [cancel, confirm].map((button) => [button.parentElement?.offsetTop, button.offsetHeight]);
      const shape = JSON.stringify([outer.offsetWidth, outer.offsetHeight, row.offsetHeight, places]);
      if (shapes.at(-1) !== shape) shapes.push(shape);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  }, id);

const shapesSeen = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { shapes: string[] }).shapes);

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
    { name: 'the X', leave: async (page: Page) => { await page.getByRole('alertdialog').getByRole('button', { name: 'Fechar' }).click(); }, answers: 'manter, fechar' },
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
      }).toPass({ intervals: [100] });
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
      }).toPass({ intervals: [100] });
    }
  });

  /** Taps the confirm of the open question: its labels are there once, its spinner comes, and no box moves. */
  const loadsInPlace = async (page: Page, id: string, labels: string[]): Promise<void> => {
    const place = (part: string) => page.getByTestId(`${id}${part}`).boundingBox();
    const tops = async (): Promise<unknown> => {
      const paper = await place('');
      const rows = await Promise.all(['close', 'cancel', 'confirm'].map((name) => place(`-${name}-button`)));
      return [paper, ...rows.map((box) => [box?.y, box?.height])];
    };
    await expect.poll(() => focused(page)).toBe(`${id}-confirm-button`);
    for (const label of labels) await expect(page.getByText(label, { exact: true })).toHaveCount(1);
    const before = await tops();
    await page.getByTestId(`${id}-confirm-button`).click();
    await expect(page.getByTestId(`${id}-loading-spinner`)).toBeVisible();
    expect(await tops()).toEqual(before);
  };
  /** How far the cancel is under the confirm: nothing in a row, more once they stack. */
  const cancelUnder = async (page: Page, id: string): Promise<number> => {
    const [cancel, confirm] = await Promise.all(['cancel', 'confirm'].map((name) => page.getByTestId(`${id}-${name}-button`).boundingBox()));
    return (cancel?.y ?? 0) - (confirm?.y ?? 0);
  };

  // The pair fits its row at that width without the spinner, and not with it.
  test('moves nothing at 320 px when the tapped confirm starts to load', async ({ page }) => {
    await openQuestion(page, 'alert-open-send', { width: 320, height: 568 });
    // So it is stacked from the start, the filled one on top.
    expect(await cancelUnder(page, 'alert-send')).toBeGreaterThan(0);
    await loadsInPlace(page, 'alert-send', ['Manter', 'Remover']);
  });

  // How wide a label is depends on the machine's font, so the phone's width comes from the pair itself.
  test('moves nothing as the tapped confirm starts to load, on a phone just wide enough for the spinner and on one just too narrow', async ({ page }) => {
    const labels = ['Manter', 'Remover a mesa'];
    await openQuestion(page, 'alert-open-table', { width: 479, height: 568 });
    await loadsInPlace(page, 'alert-table', labels);
    // Nothing but the pair, spinner in, says how wide this paper is; it keeps 32 px off each edge.
    const paper = await page.getByRole('alertdialog').boundingBox();
    const spinner = await page.getByTestId('alert-table-loading-spinner').boundingBox();
    const enough = Math.ceil(paper?.width ?? 0) + 2 * 32;
    expect(enough).toBeLessThan(479);

    await openQuestion(page, 'alert-open-table', { width: enough, height: 568 });
    expect(await cancelUnder(page, 'alert-table')).toBe(0);
    await loadsInPlace(page, 'alert-table', labels);

    // Half a spinner short: the pair would fit until the spinner came, so it is stacked from the start.
    await openQuestion(page, 'alert-open-table', { width: enough - (spinner?.width ?? 0) / 2, height: 568 });
    expect(await cancelUnder(page, 'alert-table')).toBeGreaterThan(0);
    await loadsInPlace(page, 'alert-table', labels);
  });

  for (const width of [320, 390, 1280]) {
    for (const question of ['item', 'sale', 'table', 'send', 'long']) {
      test(`keeps one shape at ${width} px from the first frame to the last: ${question}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/?view=overlays');
        const id = `alert-${question}`;
        await watchShapes(page, id);
        await page.getByTestId(`alert-open-${question}`).click();
        await expect.poll(() => focused(page)).toBe(`${id}-confirm-button`);
        if (question !== 'long') {
          await page.getByTestId(`${id}-confirm-button`).click();
          await expect(page.getByTestId(`${id}-loading-spinner`)).toBeVisible();
        }
        await page.getByTestId(`${id}-close-button`).click();
        await expect(page.getByRole('alertdialog')).toHaveCount(0);
        expect(await shapesSeen(page)).toHaveLength(1);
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
    await page.getByRole('alertdialog').getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByTestId('alert-answers')).toHaveText('Respostas: cancelar, voltar, fechar');
  });
});
