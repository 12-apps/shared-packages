import { expect, test, type Locator, type Page } from '@playwright/test';

/** FUT-7843: `MapPreview` through the PUBLISHED native build, for what needs a real layout and a real finger. */
const START = '-23.550520 -46.633308';
const CONTROLS = ['zoom-in-button', 'zoom-out-button', 'center-button', 'map-type-button', 'fullscreen-button'];

const open = async (page: Page): Promise<Locator> => {
  await page.goto('/');
  const opened = page.getByTestId('map-interactive');
  await opened.scrollIntoViewIfNeeded();
  await expect(opened.getByTestId('map-preview-container')).toBeVisible();
  return opened;
};

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('not on screen');
  return box;
};

type Box = Awaited<ReturnType<typeof boxOf>>;
const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
const inside = (a: Box, b: Box): boolean =>
  a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.width <= b.x + b.width + 0.5 && a.y + a.height <= b.y + b.height + 0.5;

const PIECES = [...CONTROLS, 'map-compass', 'coordinates-display', 'map-scale'];

const expectApart = async (shown: Locator, ids: string[]): Promise<void> => {
  const frame = await boxOf(shown.getByTestId('map-field'));
  const pieces = await Promise.all(ids.map(async (id) => ({ id, box: await boxOf(shown.getByTestId(id)) })));
  for (const [index, one] of pieces.entries()) {
    expect(inside(one.box, frame), `${one.id} leaves the map`).toBe(true);
    for (const other of pieces.slice(index + 1)) {
      expect(overlap(one.box, other.box), `${one.id} over ${other.id}`).toBe(false);
    }
  }
};

for (const width of [320, 390, 768, 1280]) {
  test(`at ${width} no piece over the map covers another or leaves it, tall or short`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await expectApart(await open(page), [...PIECES, 'map-search']);
    await expectApart(page.getByTestId('map-still'), PIECES);
  });
}

test('every control of a map 200 px tall takes a press of 44 px', async ({ page }) => {
  await open(page);
  for (const id of CONTROLS) {
    const box = await boxOf(page.getByTestId('map-still').getByTestId(id));
    expect([box.width, box.height]).toEqual([44, 44]);
  }
});

test('a slide beside the controls moves the marker and the host hears where', async ({ page }) => {
  const slid = await open(page);
  await expect(page.getByTestId('map-place')).toHaveText(START);
  const box = await boxOf(slid.getByTestId('map-field'));
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('map-place')).not.toHaveText(START);
  const [lat = '', lng = ''] = (await page.getByTestId('map-place').innerText()).split(' ');
  await expect(slid.getByTestId('coordinates-display')).toContainText(lat);
  await expect(slid.getByTestId('coordinates-display')).toContainText(lng);
});

test('only the map a finger moves keeps the finger; the other scrolls the page', async ({ page }) => {
  const preview = await open(page);
  await expect(preview.getByTestId('map-field')).toHaveCSS('touch-action', 'none');
  const still = page.getByTestId('map-still').getByTestId('map-field');
  await expect(still).not.toHaveCSS('touch-action', 'none');
});

test('fullscreen fills the window, closes on Escape and gives the focus back', async ({ page }) => {
  const preview = await open(page);
  const opener = preview.getByTestId('fullscreen-button');
  await opener.click();
  const full = page.getByTestId('map-fullscreen');
  await expect(full).toBeVisible();
  expect(await boxOf(full)).toEqual({ x: 0, y: 0, width: 420, height: 900 });
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(full.getByTestId('fullscreen-button')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(full).toBeHidden();
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(opener).toBeFocused();
});

test('the first frame is the last one: nothing over the map moves once drawn', async ({ page }) => {
  /* eslint-disable test-flakiness/no-animation-wait -- it waits for nothing: it reads the layout of every frame painted, which is what is under test. */
  await page.addInitScript(() => {
    const seen = new Set<string>();
    (window as unknown as { mapFrames: Set<string> }).mapFrames = seen;
    const look = (): void => {
      const field = document.querySelector('[data-testid="map-interactive"] [data-testid="map-field"]');
      if (field) {
        const from = field.getBoundingClientRect();
        const parts = ['map-tiles', 'map-search', 'map-compass', 'zoom-in-button', 'fullscreen-button', 'map-marker'].map((id) => {
          const box = document.querySelector(`[data-testid="map-interactive"] [data-testid="${id}"]`)?.getBoundingClientRect();
          return box ? [box.x - from.x, box.y - from.y, box.width, box.height].map(Math.round).join() : 'none';
        });
        seen.add([Math.round(from.width), Math.round(from.height), ...parts].join(' '));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  /* eslint-enable test-flakiness/no-animation-wait */
  await open(page);
  const count = (): Promise<string[]> =>
    page.evaluate(() => [...(window as unknown as { mapFrames: Set<string> }).mapFrames]);
  const frames = await count();
  expect(frames).toHaveLength(1);
  expect(frames[0]).not.toContain('none');
});
