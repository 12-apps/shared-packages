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
  // The gallery's sections above measure themselves after the first paint, and push the grid down when they restack.
  const tops: number[] = [];
  const still = async (): Promise<boolean> => tops.push((await edges(page, `[data-testid="${grid}"]`))[0].top) > 1 && tops.at(-1) === tops.at(-2);
  await expect.poll(still, { intervals: [500] }).toBe(true);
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
const cutHours = (page: Page, grid = 'schedule-week'): Promise<string[]> =>
  page.locator(`[data-testid="${grid}"] [data-sg-line="label"]`).evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent ?? ''));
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

/*
 * The panes where a day is near its narrowest: 914 to 960 is a laptop's grid
 * beside the admin's rail and panel, and 1035 to 1070 is the wider step's start.
 * `schedule-week` also has a totals column, so its days are narrower still.
 */
for (const width of [916, 923, 930, 945, 960, 1035, 1040, 1050, 1070]) {
  test(`every shift's hours are whole in a laptop's pane, ${width} wide`, async ({ page }) => {
    await openGrid(page, width);
    // Inter where the machine has it, else the page's fallback: the package ships no font.
    await page.evaluate(() => document.fonts.ready);
    for (const grid of ['schedule-week', 'schedule-thursday']) {
      await expect(page.locator(`[data-testid="${grid}"] [data-sg-line="label"]`)).toHaveCount(3);
      expect(await cutHours(page, grid), grid).toEqual([]);
    }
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

/** What one painted frame showed of a grid: each name's top and bottom in it, each line of days', a day's width, and how far Thursday is from the scroller's edge. */
interface Frame {
  names: number[];
  days: number[];
  dayWidth: number;
  thursday: number;
}

/**
 * Records every frame in which `grid` shows its people, from before the page's
 * own code runs. A frame is read as it is PAINTED: an animation callback runs
 * before the browser's resize observers, so one made in it, and so called after
 * all the others, is the last look before the paint.
 */
async function recordFrames(page: Page, grid: string): Promise<void> {
  await page.addInitScript((id) => {
    const frames: Frame[] = [];
    Object.assign(window, { gridFrames: frames });
    const boxes = (selector: string): DOMRect[] => Array.from(document.querySelectorAll(selector), (el) => el.getBoundingClientRect());
    const sample = (): void => {
      const [whole] = boxes(`[data-testid="${id}"]`);
      const ends = (rects: DOMRect[]): number[] => rects.flatMap((rect) => [rect.top - whole.top, rect.bottom - whole.top]);
      const names = boxes(`[data-testid="${id}"] [role="rowheader"]`);
      const [scroller] = boxes(`[data-testid="${id}-scroll"]`);
      const [thursday] = boxes(`[data-testid="${id}-cell-ana-3"]`);
      if (names.length > 0 && whole.width > 0) {
        frames.push({
          names: ends(names),
          days: ends(boxes(`[data-testid^="${id}-row-"]`)),
          dayWidth: thursday.width,
          thursday: thursday.left - scroller.left,
        });
      }
    };
    const watch = (): void => {
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- it checks no size: it is the last callback before the paint
      const last = new ResizeObserver(() => {
        last.disconnect();
        sample();
      });
      last.observe(document.documentElement);
      // eslint-disable-next-line test-flakiness/no-animation-wait -- not a wait: the recorder takes one sample in each frame
      requestAnimationFrame(watch);
    };
    // eslint-disable-next-line test-flakiness/no-animation-wait -- not a wait: the recorder takes one sample in each frame
    requestAnimationFrame(watch);
  }, grid);
}

/** The frames so far, once ten more were drawn: by then a late layout event has come and been answered. */
async function framesOf(page: Page): Promise<Frame[]> {
  const count = (): Promise<number> => page.evaluate(() => (window as unknown as { gridFrames: Frame[] }).gridFrames.length);
  const from = await count();
  await expect.poll(count).toBeGreaterThan(from + 10);
  return page.evaluate(() => (window as unknown as { gridFrames: Frame[] }).gridFrames);
}

/** The frames whose names are out of level with their days, or whose days are not the last frame's. */
function wrongFrames(frames: Frame[]): Frame[] {
  const last = frames.at(-1);
  if (!last) throw new Error('no frame showed the grid');
  const level = ({ names, days }: Frame): boolean => names.length === days.length && names.every((edge, index) => Math.abs(edge - days[index]) < PIXEL);
  return frames.filter((frame) => !level(frame) || Math.abs(frame.dayWidth - last.dayWidth) >= PIXEL || Math.abs(frame.thursday - last.thursday) >= PIXEL);
}

/** The different places the frames showed the names in. */
const placesOf = (frames: Frame[]): string[] => [...new Set(frames.map(({ names }) => names.map(Math.round).join()))];

for (const width of [320, 390, 1280]) {
  for (const grid of ['schedule-week', 'schedule-thursday']) {
    test(`${grid} opens in its place: no frame shows it otherwise, ${width} wide`, async ({ page }) => {
      await recordFrames(page, grid);
      await openGrid(page, width, grid);
      const frames = await framesOf(page);
      expect(wrongFrames(frames)).toEqual([]);
      // Nor does a whole line move, names and days together.
      expect(placesOf(frames)).toHaveLength(1);
      if (grid === 'schedule-thursday' && width < 600) expect(frames[0].thursday).toBeCloseTo(0, 0);
    });
  }

  test(`a week that arrives later, then a line that grows, are never seen half done, ${width} wide`, async ({ page }) => {
    await recordFrames(page, 'schedule-live');
    await page.setViewportSize({ width: width + PADDING, height: 900 });
    await page.goto('/');
    await page.getByTestId('schedule-load').click();
    const opened = await framesOf(page);
    expect(wrongFrames(opened)).toEqual([]);
    expect(opened[0].thursday).toBeCloseTo(0, 0);

    await page.getByTestId('schedule-live').getByRole('button', { name: /Ana Carolina .* Qui 22\/10/ }).click();
    await expect(page.getByTestId('schedule-live-block-n1')).toBeVisible();
    const grown = await framesOf(page);
    expect(wrongFrames(grown)).toEqual([]);
    // The line grew once, in one frame: names and days, and all that is under them.
    const heights = new Set(grown.map(({ names }) => Math.round(names[1] - names[0])));
    expect(heights.size).toBe(2);
  });

  for (const how of ['timer', 'request']) {
    test(`a week that arrives by a ${how}, then a new person, are never seen half done, ${width} wide`, async ({ page }) => {
      await recordFrames(page, 'schedule-live');
      await page.setViewportSize({ width: width + PADDING, height: 900 });
      await page.goto('/');
      await page.getByTestId(`schedule-load-${how}`).click();
      await expect(page.getByTestId('schedule-live-row-bia')).toBeVisible();
      const opened = await framesOf(page);
      expect(wrongFrames(opened)).toEqual([]);
      expect(placesOf(opened)).toHaveLength(1);

      await page.getByTestId('schedule-hire').click();
      await expect(page.getByTestId('schedule-live-row-caio')).toBeVisible();
      const hired = await framesOf(page);
      expect(wrongFrames(hired)).toEqual([]);
      expect(placesOf(hired)).toHaveLength(2);
    });
  }

  for (const [host, show, hide] of [
    ['tabs', 'schedule-host-tabs-tab-1', 'schedule-host-tabs-tab-0'],
    ['accordion', 'schedule-host-accordion', 'schedule-host-accordion'],
  ]) {
    test(`a grid drawn hidden in ${host}, shown, hidden and shown again is never seen half done, ${width} wide`, async ({ page }) => {
      await recordFrames(page, `schedule-${host}`);
      await page.setViewportSize({ width: width + PADDING, height: 900 });
      await page.goto('/');
      const grid = page.getByTestId(`schedule-${host}`);
      await expect(grid).toBeHidden();
      await page.getByTestId(show).click();
      const first = await framesOf(page);
      await page.getByTestId(hide).click();
      await expect(grid).toBeHidden();
      await page.getByTestId(show).click();
      const all = await framesOf(page);
      expect({ first: wrongFrames(first), again: wrongFrames(all.slice(first.length)) }).toEqual({ first: [], again: [] });
      expect(placesOf(all)).toHaveLength(1);
    });
  }
}
