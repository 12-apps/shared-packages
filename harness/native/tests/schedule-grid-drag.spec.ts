import { expect, test, type Page } from '@playwright/test';

/**
 * The native `ScheduleGrid` edited in a browser: what a unit test cannot see,
 * because there the browser neither scrolls nor lays anything out. The gallery
 * has 16 px of padding on each side, so a grid is 32 px narrower than the window.
 */
interface Point {
  x: number;
  y: number;
}
type Grid = 'schedule-drag' | 'schedule-drag-always';
type Finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => Promise<void>;

const WIDE = 1200;
const last = (page: Page, grid: Grid) => page.getByTestId(`${grid}-last`);
const block = (page: Page, grid: Grid) => page.getByTestId(`${grid}-block-a1`);

async function open(page: Page, width: number, grid: Grid): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.getByTestId(`${grid}-row-bia`).scrollIntoViewIfNeeded();
  await expect(block(page, grid)).toBeVisible();
}

async function middleOf(page: Page, testId: string): Promise<Point> {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} is not drawn`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A real finger: the browser scrolls, taps and cancels by its own rules. */
async function fingerOn(page: Page): Promise<Finger> {
  const client = await page.context().newCDPSession(page);
  return async (type, at) => void (await client.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] }));
}

/** From one place to another in steps, as a finger goes. */
async function slide(finger: Finger, from: Point, to: Point): Promise<void> {
  for (let step = 1; step <= 8; step += 1) await finger('touchMove', { x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 });
}

/* eslint-disable test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `open` pins the window */
const daysAt = (page: Page, grid: Grid): Promise<number> => page.getByTestId(`${grid}-scroll`).evaluate((el) => el.scrollLeft);
/** Where the block is, whatever scrolls to move it: the page or a view in it. */
const topOf = async (page: Page, grid: Grid): Promise<number> => (await middleOf(page, `${grid}-block-a1`)).y;
/* eslint-enable test-flakiness/no-viewport-dependent */

test.describe('a mouse', () => {
  test('copies by the edge, moves by the middle, and creates along the row', async ({ page }) => {
    await open(page, WIDE, 'schedule-drag');
    const drag = async (from: Point, to: Point): Promise<void> => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 12 });
      await page.mouse.up();
    };
    await drag(await middleOf(page, 'schedule-drag-grip-r-a1'), await middleOf(page, 'schedule-drag-cell-ana-3'));
    await expect(last(page, 'schedule-drag')).toHaveText('copiar a1 2,3');
    await drag(await middleOf(page, 'schedule-drag-block-a1'), await middleOf(page, 'schedule-drag-cell-bia-0'));
    await expect(last(page, 'schedule-drag')).toHaveText('mover a1 bia 0');
    await drag(await middleOf(page, 'schedule-drag-cell-bia-2'), await middleOf(page, 'schedule-drag-cell-bia-4'));
    await expect(last(page, 'schedule-drag')).toHaveText('criar bia 2,3,4');
    // One press with no move, on the "+" itself.
    const plus = await middleOf(page, 'schedule-drag-cell-bia-6');
    await page.mouse.click(plus.x, plus.y);
    await expect(last(page, 'schedule-drag')).toHaveText('criar bia 6');
  });
});

test.describe('a finger', () => {
  test.use({ hasTouch: true });

  for (const [grid, width] of [
    ['schedule-drag', 768],
    ['schedule-drag-always', 390],
  ] as const) {
    test(`that rests on a block of ${grid} moves it, ${width} wide`, async ({ page }) => {
      await open(page, width, grid);
      const finger = await fingerOn(page);
      const from = await middleOf(page, `${grid}-block-a1`);
      const to = await middleOf(page, `${grid}-cell-bia-1`);
      const top = await topOf(page, grid);
      await finger('touchStart', from);
      await expect(page.getByTestId(`${grid}-scroll`)).toHaveCSS('overflow-x', 'hidden');
      await slide(finger, from, to);
      expect(await topOf(page, grid)).toBe(top);
      await finger('touchEnd');
      await expect(last(page, grid)).toHaveText('mover a1 bia 1');
      await expect(page.getByTestId(`${grid}-scroll`)).toHaveCSS('overflow-x', 'auto');
    });

    test(`that does not rest scrolls ${grid} sideways, and reports nothing, ${width} wide`, async ({ page }) => {
      await open(page, width, grid);
      const finger = await fingerOn(page);
      const from = await middleOf(page, `${grid}-block-a1`);
      await finger('touchStart', from);
      await slide(finger, from, { x: from.x - 120, y: from.y });
      await finger('touchEnd');
      await expect.poll(() => daysAt(page, grid)).toBeGreaterThan(60);
      await expect(last(page, grid)).toHaveText('nada');
    });
  }

  // The first grid leaves `touchDrag` out. At 1280 every day fits, so the days have nothing to scroll themselves.
  for (const width of [390, 768, 1280]) {
    for (const grid of ['schedule-week', 'schedule-drag', 'schedule-drag-always']) {
      test(`scrolls the page from the days of ${grid}, ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        await page.getByTestId(`${grid}-row-bia`).scrollIntoViewIfNeeded();
        const finger = await fingerOn(page);
        const start = await middleOf(page, `${grid}-cell-bia-1`);
        await finger('touchStart', start);
        await slide(finger, start, { x: start.x, y: start.y - 160 });
        await finger('touchEnd');
        await expect.poll(async () => (await middleOf(page, `${grid}-cell-bia-1`)).y).toBeLessThan(start.y - 60);
      });
    }
  }

  test('drags nothing in a narrow window that asked for wide ones only, and a tap opens the block', async ({ page }) => {
    await open(page, 390, 'schedule-drag');
    await expect(page.getByTestId('schedule-drag-block-a1')).toHaveCSS('user-select', 'auto');
    await block(page, 'schedule-drag').tap();
    await expect(last(page, 'schedule-drag')).toHaveText('abrir a1');
  });
});

/* eslint-disable test-flakiness/no-focus-check -- the subject is where the focus is and that all of it shows */
for (const width of [704, 868]) {
  test(`every day the arrows reach shows whole beside the names, ${width} wide`, async ({ page }) => {
    await open(page, width, 'schedule-drag');
    const scroller = page.getByTestId('schedule-drag-scroll');
    const shown = async (day: number): Promise<void> => {
      const button = page.getByTestId(`schedule-drag-cell-bia-${day}`).getByRole('button');
      await expect(button).toBeFocused();
      await expect
        .poll(async () => {
          const [days, box] = [await scroller.boundingBox(), await button.boundingBox()];
          return Boolean(days && box && box.x >= days.x - 0.5 && box.x + box.width <= days.x + days.width + 0.5);
        }, `day ${day}`)
        .toBe(true);
    };
    await page.getByTestId('schedule-drag-block-a1').press('ArrowDown');
    await shown(1);
    for (const day of [2, 3, 4, 5, 6]) {
      await page.keyboard.press('ArrowRight');
      await shown(day);
    }
    for (const day of [5, 4, 3, 2, 1, 0]) {
      await page.keyboard.press('ArrowLeft');
      await shown(day);
    }
  });
}

test('the keys move and copy a block, the focus goes along, and each result is said', async ({ page }) => {
  await open(page, WIDE, 'schedule-drag');
  await block(page, 'schedule-drag').press('Alt+ArrowRight');
  await expect(last(page, 'schedule-drag')).toHaveText('mover a1 ana 2');
  await expect(page.getByTestId('schedule-drag-cell-ana-2').getByTestId('schedule-drag-block-a1')).toBeFocused();
  await expect(page.getByTestId('schedule-drag-live')).toContainText('Qua 21/10');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(last(page, 'schedule-drag')).toHaveText('copiar a1 3');
  await expect(page.getByTestId('schedule-drag-live')).toContainText('Qui 22/10');
});
/* eslint-enable test-flakiness/no-focus-check */
