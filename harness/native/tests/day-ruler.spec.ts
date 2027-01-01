import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The native `DayRuler` in a browser: what a unit test cannot see, because
 * there nothing is laid out, painted or scrolled. It also proves here what four
 * of its shared stories read from the web's own CSS (`native-skip`).
 */
interface Point {
  x: number;
  y: number;
}
interface Box extends Point {
  width: number;
  height: number;
}

const at = (page: Page, id: string): Locator => page.getByTestId(`day-${id}`);
const last = (page: Page): Locator => at(page, 'last');

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await at(page, 'row-alice').scrollIntoViewIfNeeded();
  await expect(at(page, 'block-one')).toBeVisible();
}

async function boxOf(on: Locator): Promise<Box> {
  const box = await on.boundingBox();
  if (!box) throw new Error('not drawn');
  return box;
}
/** Brings `on` to the middle of the screen, and gives its box once it is still there, with more page below than a swipe asks. */
async function restingBoxOf(page: Page, on: Locator): Promise<Box> {
  const screen = page.getByTestId('app-root-viewport');
  await expect(async () => {
    await on.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    // A trial presses nothing: it waits until the target stands still and a pointer reaches it.
    await on.click({ trial: true });
    await expect(on).toBeInViewport({ ratio: 1 });
    const frame = await boxOf(screen);
    const content = await boxOf(screen.locator('> *'));
    expect(content.y + content.height - (frame.y + frame.height)).toBeGreaterThan(50);
  }).toPass();
  return boxOf(on);
}
const middleOf = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** One hour of a track, in px: two bars that start 1.5 h apart. */
const hourOf = async (page: Page): Promise<number> => ((await boxOf(at(page, 'block-r'))).x - (await boxOf(at(page, 'block-l'))).x) / 1.5;

async function dragBy(page: Page, from: Point, by: number): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by, from.y, { steps: 10 });
  await page.mouse.up();
}

test('a name that is a button stands right over the line under it', async ({ page }) => {
  await open(page, 1280);
  const row = at(page, 'row-marina');
  const name = await boxOf(row.getByRole('button', { name: 'Marina Albuquerque' }));
  const meta = await boxOf(row.getByText('em turno desde 12:00'));
  const gap = meta.y - (name.y + name.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(3);
});

test('a thin bar is pressed 22 px from its middle, and no further than half the gap to the next', async ({ page }) => {
  await open(page, 390);
  const bar = await boxOf(at(page, 'block-one'));
  expect(bar.width).toBeLessThan(20);
  const { x, y } = middleOf(bar);
  for (const reach of [-18, 18]) {
    await page.mouse.click(x + reach, y);
    await expect(last(page)).toHaveText('abrir one');
    await page.mouse.click(...(await nameOf(page)));
    await expect(last(page)).toHaveText('pessoa priscila');
  }
  const left = await boxOf(at(page, 'block-l'));
  const right = await boxOf(at(page, 'block-r'));
  const between = (left.x + left.width + right.x) / 2;
  await page.mouse.click(between - 2, y + (left.y - bar.y));
  await expect(last(page)).toHaveText('abrir l');
  await page.mouse.click(between + 2, y + (left.y - bar.y));
  await expect(last(page)).toHaveText('abrir r');
});

async function nameOf(page: Page): Promise<[number, number]> {
  const { x, y } = middleOf(await boxOf(at(page, 'row-priscila').getByRole('button', { name: 'Priscila' })));
  return [x, y];
}

test('a bar with no room for its words draws none, cuts none, and keeps its name', async ({ page }) => {
  await open(page, 390);
  const bar = at(page, 'block-one');
  await expect(bar).toHaveAccessibleName('12:00–13:00');
  await expect(bar.locator('[data-dr-text]')).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(at(page, 'block-late').locator('[data-dr-text="full"]')).toHaveText('07:30–13:00');
  const shown = page.locator('[data-testid="day"] [data-dr-text]');
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is whether a text is wider than its box, at a width set above
  const cut = await shown.evaluateAll((texts) => texts.filter((text) => text.scrollWidth > text.clientWidth + 1).length);
  expect(cut).toBe(0);
});

for (const [person, bar] of [['alice', 'late'], ['bruno', 'plan']] as const) {
  test(`the "now" line is painted under the words of the ${bar} bar, and shows above the bar`, async ({ page }) => {
    await open(page, 1280);
    const text = at(page, `block-${bar}`).locator('[data-dr-text]');
    const words = await boxOf(text);
    const line = at(page, `row-${person}`).getByTestId('day-now');
    const now = await boxOf(line);
    expect(now.x).toBeGreaterThan(words.x);
    expect(now.x).toBeLessThan(words.x + words.width);
    // For the probe alone the line takes the pointer and the bars' unseen bands do not: the hit test then says what is painted on top.
    await page.addStyleTag({ content: '[data-testid="day-now"] { pointer-events: auto !important; } [data-testid^="day-block"] > [aria-hidden] { pointer-events: none !important; }' });
    const onTop = (on: Locator, y: number): Promise<boolean> => on.evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el, { x: now.x + 1, y });
    expect(await onTop(text, words.y + words.height / 2)).toBe(true);
    expect(await onTop(line, now.y + 1)).toBe(true);
    // A dashed bar has no fill of its own: its words bring an opaque ground.
    if (bar === 'plan') await expect(text).toHaveCSS('background-color', /^rgb\(/);
  });
}

test('a mouse moves a bar by its thin band, and the next click opens it', async ({ page }) => {
  await open(page, 390);
  const { x, y } = middleOf(await boxOf(at(page, 'block-one')));
  // Off the bar itself, most of which is its two ends at this width.
  await dragBy(page, { x: x + 18, y }, 2 * (await hourOf(page)));
  await expect(last(page)).toHaveText('one 14-15');
  const moved = middleOf(await boxOf(at(page, 'block-one')));
  await page.mouse.click(moved.x + 18, moved.y);
  await expect(last(page)).toHaveText('abrir one');
});

test('a mouse takes one end of a bar', async ({ page }) => {
  await open(page, 1280);
  await dragBy(page, middleOf(await boxOf(at(page, 'handle-r-plan'))), await hourOf(page));
  await expect(last(page)).toHaveText('plan 8-14');
});

test.describe('a finger', () => {
  test.use({ hasTouch: true });

  /** A real finger: the browser scrolls, taps and cancels by its own rules. */
  const fingerOn = async (page: Page) => {
    const client = await page.context().newCDPSession(page);
    return async (type: 'touchStart' | 'touchMove' | 'touchEnd', point?: Point): Promise<void> =>
      void (await client.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] }));
  };

  for (const width of [390, 768, 1280]) {
    test(`scrolls the page from a bar and from a track, ${width} wide`, async ({ page }) => {
      await open(page, width);
      const finger = await fingerOn(page);
      for (const id of ['block-late', 'track-marina']) {
        const before = await restingBoxOf(page, at(page, id));
        const from = middleOf(before);
        await finger('touchStart', from);
        for (let step = 1; step <= 8; step += 1) await finger('touchMove', { x: from.x, y: from.y - step * 15 });
        await finger('touchEnd');
        await expect.poll(async () => (await boxOf(at(page, id))).y).toBeLessThan(before.y - 50);
      }
      await expect(last(page)).toHaveText('nada');
    });
  }

  test('that taps the middle of a thin bar opens it', async ({ page }) => {
    await open(page, 390);
    await at(page, 'block-one').tap();
    await expect(last(page)).toHaveText('abrir one');
  });

  test('that rests on a bar slides it, and the page stays', async ({ page }) => {
    await open(page, 390);
    const before = await boxOf(at(page, 'block-late'));
    const from = middleOf(before);
    const hour = await hourOf(page);
    const finger = await fingerOn(page);
    const parts = at(page, 'block-late').locator('> *');
    const resting = await parts.count();
    await finger('touchStart', from);
    // The ring round the bar says that it was taken.
    await expect(parts).toHaveCount(resting + 1);
    for (let step = 1; step <= 8; step += 1) await finger('touchMove', { x: from.x + (step * hour) / 4, y: from.y - step * 5 });
    await finger('touchEnd');
    await expect(last(page)).toHaveText('late 9.5-15');
    expect((await boxOf(at(page, 'block-late'))).y).toBeCloseTo(before.y, 0);
  });
});
