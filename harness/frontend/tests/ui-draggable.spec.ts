import { expect, type Locator, type Page, test } from '@playwright/test';

/** FUT-9324: `Draggable` through the PUBLISHED web build, with a real mouse, a real finger and a real keyboard. */
const WIDTHS = [
  { width: 390, gap: 12 },
  { width: 1280, gap: 24 },
  { width: 1920, gap: 24 },
] as const;
const HEIGHT = 800;

const open = async (page: Page, width = 1280): Promise<{ round: Locator; tab: Locator; taps: Locator; drop: Locator }> => {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.goto('/#/ui-draggable');
  const round = page.getByTestId('draggable-round');
  await expect(round).toBeVisible();
  return {
    round,
    tab: page.getByTestId('draggable-tab'),
    taps: page.getByTestId('draggable-taps'),
    drop: page.getByTestId('draggable-drop'),
  };
};
const cornerOf = async (at: Locator) => {
  const box = await at.boundingBox();
  return box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)];
};
const centreOf = async (at: Locator) => {
  const box = (await at.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

for (const { width, gap } of WIDTHS) {
  test(`both boxes rest on their edges at ${width}px`, async ({ page }) => {
    const { round, tab } = await open(page, width);
    await expect.poll(() => cornerOf(round)).toEqual([width - 64 - gap, HEIGHT - 64 - 16, 64, 64]);
    await expect.poll(() => cornerOf(tab)).toEqual([0, (HEIGHT - 80) / 2, 40, 80]);
  });
}

test('a tap on the button inside presses it and moves nothing', async ({ page }) => {
  const { round, taps, drop } = await open(page);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(taps).toHaveText('Round 1, tab 0');
  await expect(drop).toHaveText('Dropped at none');
  await expect.poll(() => cornerOf(round)).toEqual([1280 - 64 - 24, HEIGHT - 64 - 16, 64, 64]);
});

test('a flick that leaves the button in one move still drags it', async ({ page }) => {
  const { round, taps, drop } = await open(page);
  const { x, y } = await centreOf(round);
  await page.mouse.move(x, y);
  await page.mouse.down();
  // One move, already 400px away: no move was ever seen over the button.
  await page.mouse.move(x - 400, y - 300);
  await expect.poll(() => cornerOf(round)).toEqual([792, 420, 64, 64]);
  await page.mouse.up();
  await expect(drop).toHaveText('Dropped at 792,420');
  await expect(taps).toHaveText('Round 0, tab 0');
  await expect.poll(() => cornerOf(round)).toEqual([792, 420, 64, 64]);
});

test('a drag that starts on the button inside ends with no click, and a key presses it at once', async ({ page }) => {
  const { round, taps, drop } = await open(page);
  const button = page.getByRole('button', { name: 'Open' });
  const { x, y } = await centreOf(button);
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Ten short moves, let go over the button itself: where a browser does send the click.
  await page.mouse.move(x - 100, y - 100, { steps: 10 });
  await page.mouse.up();
  await expect(drop).toHaveText('Dropped at 1092,620');
  await expect.poll(() => cornerOf(round)).toEqual([1092, 620, 64, 64]);
  await expect(taps).toHaveText('Round 0, tab 0');
  await button.press('Enter');
  await expect(taps).toHaveText('Round 1, tab 0');
  await button.click();
  await expect(taps).toHaveText('Round 2, tab 0');
});

test('the box stops at the edges of the screen', async ({ page }) => {
  const { round, drop } = await open(page);
  const { x, y } = await centreOf(round);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 4 });
  await expect.poll(() => cornerOf(round)).toEqual([0, 0, 64, 64]);
  await page.mouse.up();
  await expect(drop).toHaveText('Dropped at 0,0');
  // Dragged, it may touch the edge; at rest that edge holds it `sideGap` off.
  await expect.poll(() => cornerOf(round)).toEqual([24, 0, 64, 64]);
});

test('the tab is a bubble under the pointer, and a tab again on its edge', async ({ page }) => {
  const { tab, taps } = await open(page);
  const { x, y } = await centreOf(tab);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 300, y + 100);
  // 44px, centred on where the tab's centre is.
  await expect.poll(() => cornerOf(tab)).toEqual([x + 300 - 22, y + 100 - 22, 44, 44]);
  await page.mouse.up();
  await expect.poll(() => cornerOf(tab)).toEqual([0, y + 100 - 40, 40, 80]);
  await expect(taps).toHaveText('Round 0, tab 0');
});

test('a drag that starts on a link moves the box, and the link still opens after it', async ({ page }) => {
  const { drop } = await open(page);
  const link = page.getByRole('link', { name: 'Read' });
  const { x, y } = await centreOf(link);
  const [left = 0, top = 0] = (await cornerOf(page.getByTestId('draggable-link'))) ?? [];
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Slow enough for the browser to start its own drag of the link, which would cancel the pointer.
  await page.mouse.move(x + 200, y + 100, { steps: 10 });
  await page.mouse.up();
  await expect(drop).toHaveText(`Dropped at ${left + 200},${top + 100}`);
  await expect(page).toHaveURL(/#\/ui-draggable$/);
  await link.click();
  await expect(page).toHaveURL(/#\/ui-draggable\?read$/);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  /** A finger down, moved and lifted by the browser's own input, so it sends the click it would send a person. */
  const swipe = async (page: Page, from: { x: number; y: number }, by: { x: number; y: number }, moves = [0.5, 1]) => {
    const input = await page.context().newCDPSession(page);
    const at = (share: number) => [{ x: from.x + by.x * share, y: from.y + by.y * share }];
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (const share of moves) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(share) });
    }
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  for (const { name, by } of [
    { name: 'long', by: { x: -200, y: -200 } },
    // Within the browser's own slop, where it may still call the press a tap.
    { name: 'short', by: { x: -8, y: -8 } },
  ]) {
    test(`a ${name} drag moves the box and presses nothing`, async ({ page }) => {
      const { round, taps, drop } = await open(page, 390);
      await swipe(page, await centreOf(round), by);
      await expect(drop).toHaveText(`Dropped at ${390 - 64 - 12 + by.x},${HEIGHT - 64 - 16 + by.y}`);
      // A tap afterwards is the only press: a late click of the drag would make it two.
      await page.getByRole('button', { name: 'Unfold' }).tap();
      await expect(taps).toHaveText('Round 0, tab 1');
    });
  }

  test('the first tap after a flick of one move counts', async ({ page }) => {
    const { round, taps, drop } = await open(page, 390);
    await swipe(page, await centreOf(round), { x: -150, y: -120 }, [1]);
    await expect(drop).toHaveText(`Dropped at ${390 - 64 - 12 - 150},${HEIGHT - 64 - 16 - 120}`);
    await page.getByRole('button', { name: 'Unfold' }).tap();
    await expect(taps).toHaveText('Round 0, tab 1');
  });

  for (const by of [{ x: -10, y: -10 }, { x: -60, y: -120 }]) {
    test(`after a drag of ${-by.y}px, the first tap on a button that keeps its presses counts`, async ({ page }) => {
      const { drop } = await open(page, 390);
      await swipe(page, await centreOf(page.getByTestId('draggable-panel-title')), by);
      await expect(drop).not.toHaveText('Dropped at none');
      await page.getByRole('button', { name: 'Less' }).tap();
      await expect(page.getByTestId('draggable-panel-taps')).toHaveText('Less 1, row none');
    });
  }

  test('a list that keeps its presses scrolls under the finger, and its next tap counts', async ({ page }) => {
    const { drop } = await open(page, 390);
    await swipe(page, await centreOf(page.getByTestId('draggable-panel-list')), { x: 0, y: -60 }, [0.25, 0.5, 0.75, 1]);
    await expect(page.getByRole('button', { name: 'One' })).not.toBeInViewport();
    await expect(drop).toHaveText('Dropped at none');
    await page.getByRole('button', { name: 'Three' }).tap();
    await expect(page.getByTestId('draggable-panel-taps')).toHaveText('Less 0, row Three');
  });

  test('a finger beside the boxes still scrolls the page', async ({ page }) => {
    const { taps } = await open(page, 390);
    await page.evaluate(() => {
      document.body.style.minHeight = '3000px';
    });
    await swipe(page, { x: 300, y: 500 }, { x: 0, y: -200 }, [0.25, 0.5, 0.75, 1]);
    // The page's first line has gone up and out.
    await expect(taps).not.toBeInViewport();
  });

  test('a tap presses the button inside', async ({ page }) => {
    const { taps, drop } = await open(page, 390);
    await page.getByRole('button', { name: 'Open' }).tap();
    await expect(taps).toHaveText('Round 1, tab 0');
    await expect(drop).toHaveText('Dropped at none');
  });
});
