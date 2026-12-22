import { expect, test, type Page } from '@playwright/test';

/**
 * A `Select`'S OPEN LIST IS ABOVE THE PAGE — hit-tested, because a covered or
 * clipped option is still "visible" to the DOM. Every option is brought into
 * the list's own view, then the point at its middle has to answer that option.
 */

async function openPage(page: Page, width: number, height: number, mode = 'light'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`/?view=select-list&mode=${mode}`);
  await expect(page.getByTestId('gallery-select-list')).toBeVisible();
}

async function openList(page: Page, id: string): Promise<void> {
  await page.getByTestId(`${id}-select`).scrollIntoViewIfNeeded();
  await page.getByTestId(`${id}-select`).click();
  await expect(page.getByRole('listbox')).toBeVisible();
}

/** The focus is on this element; retried until it is. */
async function expectFocusOn(page: Page, id: string): Promise<void> {
  await expect(page.locator(`[data-testid="${id}"]:focus`)).toHaveCount(1);
}

/** The option values whose middle point answers something else: covered, clipped or off the window. */
async function unreachable(page: Page, id: string): Promise<string[]> {
  return page.evaluate((field) => {
    const options = Array.from(document.querySelectorAll(`[data-testid^="${field}-option-"]`));
    if (options.length === 0) return ['no options drawn'];
    return options
      .filter((option) => {
        // Scrolls the list alone: the page itself may not move to make room.
        const scroller = option.closest('[role="listbox"]')?.firstElementChild;
        scroller?.scroll({ top: (option as HTMLElement).offsetTop - 48 });
        const box = option.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return hit?.closest('[role="option"]') !== option;
      })
      .map((option) => option.getAttribute('data-testid') ?? '');
  }, id);
}

const FRAMES = [
  [390, 844],
  [1280, 800],
  [1920, 1080],
] as const;

test.describe("a Select's open list is above the page", () => {
  for (const mode of ['light', 'dark']) {
    for (const [width, height] of FRAMES) {
      test(`last in a card with a card after it, ${width} ${mode}: every option takes its tap`, async ({ page }) => {
        await openPage(page, width, height, mode);
        await openList(page, 'last');
        await expect.poll(() => unreachable(page, 'last')).toEqual([]);
        await page.getByTestId('last-option-beta').click({ timeout: 5_000 });
        await expect(page.getByTestId('last-value')).toHaveText('Escolhido: beta');
      });
    }
  }

  for (const id of ['clipped', 'scrolled', 'edge', 'many', 'bottom']) {
    test(`${id}: every option is reachable at 320 and 390`, async ({ page }) => {
      for (const width of [320, 390]) {
        await openPage(page, width, 700);
        await openList(page, id);
        await expect.poll(() => unreachable(page, id), `${width}`).toEqual([]);
      }
    });
  }

  test("the list hangs from the field at the field's width, and the field does not move", async ({ page }) => {
    await openPage(page, 390, 844);
    const trigger = page.getByTestId('last-select');
    const before = await trigger.boundingBox();
    await openList(page, 'last');
    await expect(async () => {
      const list = await page.getByRole('listbox').boundingBox();
      expect(list?.x).toBeCloseTo(before?.x ?? 0, 0);
      expect(list?.width).toBeCloseTo(before?.width ?? 0, 0);
      expect(list?.y).toBeCloseTo((before?.y ?? 0) + (before?.height ?? 0), 0);
    }).toPass();
    expect(await trigger.boundingBox()).toEqual(before);
  });

  test('a tap elsewhere closes it and reaches nothing under it', async ({ page }) => {
    await openPage(page, 390, 844);
    await openList(page, 'last');
    await page.mouse.click(195, 830);
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expectFocusOn(page, 'last-select');
    await expect(page.getByTestId('last-value')).toHaveText('Escolhido: ');
  });

  test('the keyboard opens, picks and comes back to the field', async ({ page }) => {
    await openPage(page, 390, 844);
    await page.getByTestId('last-select').press('ArrowDown');
    await expectFocusOn(page, 'last-option-alfa');
    await page.keyboard.press('Tab');
    await expectFocusOn(page, 'last-option-beta');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('last-value')).toHaveText('Escolhido: beta');
    await expectFocusOn(page, 'last-select');
    // Open again on the chosen one.
    await page.keyboard.press('Space');
    await expectFocusOn(page, 'last-option-beta');
  });

  test('in a dialog every option is reachable, and Escape closes the list before the dialog', async ({ page }) => {
    for (const width of [390, 1280]) {
      await openPage(page, width, 800);
      await page.getByTestId('list-dialog-open').click();
      await openList(page, 'in-dialog');
      await expect.poll(() => unreachable(page, 'in-dialog'), `${width}`).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expectFocusOn(page, 'in-dialog-select');
      await expect(page.getByTestId('list-dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('list-dialog')).toHaveCount(0);
    }
  });

  for (const [dialog, ids] of [
    ['list-dialog', ['usable-few', 'usable-many']],
    ['plain-dialog', ['plain-few', 'plain-many']],
  ] as const) {
    test(`in ${dialog} the list opens on the chosen option, and Enter keeps it`, async ({ page }) => {
      await openPage(page, 390, 844);
      await page.getByTestId(`${dialog}-open`).click();
      for (const id of ids) {
        const chosen = id.endsWith('few') ? 'beta' : 'n30';
        const option = page.getByTestId(`${id}-option-${chosen}`);
        for (const way of ['Enter', 'Space', 'ArrowDown', 'click'] as const) {
          const field = page.getByTestId(`${id}-select`);
          await (way === 'click' ? field.click() : field.press(way));
          await expectFocusOn(page, `${id}-option-${chosen}`);
          await expect(option).toBeInViewport({ ratio: 1 });
          await page.keyboard.press('Enter');
          await expect(page.getByRole('listbox')).toHaveCount(0);
          await expect(page.getByTestId(`${id}-value`), way).toHaveText(`Escolhido: ${chosen}`);
          await expectFocusOn(page, `${id}-select`);
        }
      }
    });
  }

  test('the list goes with the field when the window changes size', async ({ page }) => {
    await openPage(page, 1280, 800);
    await openList(page, 'last');
    await page.setViewportSize({ width: 390, height: 700 });
    await expect(async () => {
      const [list, field] = [await page.getByRole('listbox').boundingBox(), await page.getByTestId('last-select').boundingBox()];
      expect(list?.width).toBeCloseTo(field?.width ?? 0, 0);
    }).toPass();
    await expect.poll(() => unreachable(page, 'last')).toEqual([]);
  });

  test('the page does not scroll away from under an open list', async ({ page }) => {
    await openPage(page, 390, 500);
    const field = page.getByTestId('last-select');
    const before = await field.boundingBox();
    await openList(page, 'last');
    await page.mouse.move(195, 490);
    await page.mouse.wheel(0, 150);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    // A scroll is drawn some time after its wheel, so "it has not moved" proves nothing yet. The
    // second wheel is a different size: had the page taken the first, it would never rest here.
    await page.mouse.wheel(0, 100);
    await expect.poll(async () => (await field.boundingBox())?.y).toBeCloseTo((before?.y ?? 0) - 100, 0);
  });
});
