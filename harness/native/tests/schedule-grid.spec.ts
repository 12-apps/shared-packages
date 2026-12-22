import { expect, test, type Page } from '@playwright/test';

/**
 * The native `ScheduleGrid` of the PUBLISHED build, laid out by a browser:
 * what a unit test cannot see, because jsdom lays nothing out. The gallery has
 * 16 px of padding on each side, so a grid is 32 px narrower than the window.
 */
const PADDING = 32;
/** Under a pixel is the browser rounding. */
const PIXEL = 1;

interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
  height: number;
}

async function openGrid(page: Page, gridWidth: number, grid = 'schedule-week'): Promise<void> {
  await page.setViewportSize({ width: gridWidth + PADDING, height: 900 });
  await page.goto('/');
  await expect.poll(async () => (await edges(page, `[data-testid="${grid}"]`)).map((box) => box.right - box.left)).toEqual([gridWidth]);
}

const edges = (page: Page, selector: string): Promise<Edges[]> =>
  page.locator(selector).evaluateAll((all) =>
    all.map((el) => {
      const { left, right, top, bottom, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, height };
    }),
  );

const week = (part: string): string => `[data-testid="schedule-week${part}"]`;

/* eslint-disable test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `openGrid` pins the window's width */
const scrolled = (page: Page, grid = 'schedule-week'): Promise<number> => page.getByTestId(`${grid}-scroll`).evaluate((el) => el.scrollLeft);

/** Scrolls the days by hand, and says where they stopped. */
async function scrollDays(page: Page, left: number, grid = 'schedule-week'): Promise<number> {
  await page.getByTestId(`${grid}-scroll`).evaluate((el, to) => {
    el.scrollLeft = to;
  }, left);
  return scrolled(page, grid);
}

/** The hours that are drawn cut. */
const cutHours = (page: Page): Promise<string[]> =>
  page.locator(`${week('')} [data-sg-line="label"]`).evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent ?? ''));
/* eslint-enable test-flakiness/no-viewport-dependent */

for (const width of [320, 390]) {
  test(`the names stand still and level with their days at every scroll, ${width} wide`, async ({ page }) => {
    await openGrid(page, width);
    const names = `${week('')} [role="rowheader"]`;
    const title = page.locator(week('')).getByText('Cozinha e preparo');
    const resting = await edges(page, names);
    const titleAt = await title.boundingBox();
    expect(resting).toHaveLength(2);
    expect(await cutHours(page)).toEqual([]);

    for (const to of [0, 90, 400, 10_000]) {
      const at = await scrollDays(page, to);
      expect(at > 0, `scrolled to ${to}`).toBe(to > 0);
      expect(await edges(page, names)).toEqual(resting);
      expect(await title.boundingBox()).toEqual(titleAt);
      // The scroller starts after the names, so no day is ever drawn under one.
      const [scroller] = await edges(page, week('-scroll'));
      expect(scroller.left).toBeGreaterThanOrEqual(resting[0].right);
    }
    // One line is taller for its name, the other for its blocks.
    const lines = [...(await edges(page, week('-row-ana'))), ...(await edges(page, week('-row-bia')))];
    lines.forEach((line, index) => {
      expect(Math.abs(line.top - resting[index].top)).toBeLessThan(PIXEL);
      expect(Math.abs(line.bottom - resting[index].bottom)).toBeLessThan(PIXEL);
    });
  });
}

for (const width of [704, 836]) {
  test(`the hours are whole and the header moves with its days, ${width} wide`, async ({ page }) => {
    await openGrid(page, width);
    expect(await cutHours(page)).toEqual([]);
    const aligned = async (): Promise<void> => {
      const heads = await edges(page, `${week('-header')} [role="columnheader"]`);
      const cells = await edges(page, `[data-testid^="schedule-week-cell-ana-"]`);
      expect(cells).toHaveLength(7);
      cells.forEach((cell, day) => expect(Math.abs(cell.left - heads[day].left), `day ${day}`).toBeLessThan(PIXEL));
    };
    await aligned();
    expect(await scrollDays(page, 217)).toBe(217);
    await aligned();
  });
}

test('the corner is as tall as the header’s own content', async ({ page }) => {
  await openGrid(page, 390);
  const [corner] = await edges(page, week('-corner'));
  const heads = await edges(page, `${week('-header')} [role="columnheader"]`);
  expect(Math.abs(corner.height - Math.max(...heads.map((head) => head.height)))).toBeLessThan(PIXEL);
});

test('a tap on a half-hidden day acts on that day and moves nothing', async ({ page }) => {
  await openGrid(page, 704);
  // The name is outside the scroller, so this moves the page and never the days.
  await page.locator(`${week('')} [role="rowheader"]`).filter({ hasText: 'Bia' }).scrollIntoViewIfNeeded();
  // Day 0 is out and day 1 is cut in two by the scroller's left edge.
  expect(await scrollDays(page, 230)).toBe(230);
  const [scroller] = await edges(page, week('-scroll'));
  const [cell] = await edges(page, week('-cell-bia-1'));
  expect(cell.left).toBeLessThan(scroller.left);
  await page.mouse.click(scroller.left + 20, (cell.top + cell.bottom) / 2);
  await expect(page.getByTestId('schedule-last')).toHaveText('criar bia 1');
  expect(await scrolled(page)).toBe(230);
  await page.getByTestId('schedule-week-block-a1').click();
  await expect(page.getByTestId('schedule-last')).toHaveText('abrir a1');
});

test('scrollToDay opens on its day, and a later resize leaves the person’s scroll', async ({ page }) => {
  await openGrid(page, 390, 'schedule-thursday');
  const scroller = '[data-testid="schedule-thursday-scroll"]';
  const offset = async (): Promise<number> => {
    const [box] = await edges(page, scroller);
    const [day] = await edges(page, '[data-testid="schedule-thursday-cell-ana-3"]');
    return Math.round(day.left - box.left);
  };
  await expect.poll(offset).toBe(0);
  await scrollDays(page, 40, 'schedule-thursday');
  await page.setViewportSize({ width: 360 + PADDING, height: 900 });
  await expect.poll(async () => (await edges(page, '[data-testid="schedule-thursday"]'))[0].right).toBe(360 + PADDING / 2);
  expect(await scrolled(page, 'schedule-thursday')).toBe(40);
});
