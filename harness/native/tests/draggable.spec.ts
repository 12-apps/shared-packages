import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * FUT-9324: `Draggable` through the PUBLISHED native build, dragged in a browser.
 * A finger here flicks as it does on a device; react-native-web does not follow a
 * MOUSE that leaves the box in one jump, so the mouse moves in steps. Chromium
 * sends no `touchmove` for the first 15px or so, so the short drag is 16px.
 */
const HEIGHT = 800;

const open = async (page: Page, width: number): Promise<{ round: Locator; taps: Locator; drop: Locator }> => {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.goto('/?view=draggable');
  const round = page.getByTestId('draggable-round');
  await expect(round).toBeVisible();
  return { round, taps: page.getByTestId('draggable-taps'), drop: page.getByTestId('draggable-drop') };
};
const boxOf = async (at: Locator) => (await at.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
const centreOf = async (at: Locator) => {
  const { x, y, width, height } = await boxOf(at);
  return { x: x + width / 2, y: y + height / 2 };
};

for (const width of [320, 390]) {
  test.describe(`at ${width}dp`, () => {
    test.use({ hasTouch: true });

    test('the boxes rest on their edges', async ({ page }) => {
      const { round } = await open(page, width);
      await expect.poll(async () => (await boxOf(round)).x + 64).toBe(width - 12);
      await expect.poll(async () => (await boxOf(page.getByTestId('draggable-tab'))).x).toBe(0);
    });

    test('a tap presses the button inside and moves nothing', async ({ page }) => {
      const { taps, drop } = await open(page, width);
      await page.getByRole('button', { name: 'Open' }).tap();
      await expect(taps).toHaveText('Round 1, tab 0');
      await expect(drop).toHaveText('Dropped at none');
    });

    for (const { name, by } of [
      { name: 'flick', by: -180 },
      { name: 'short drag', by: -16 },
    ]) {
      test(`a finger's ${name} moves the box and presses nothing`, async ({ page }) => {
        const { round, taps } = await open(page, width);
        const before = await boxOf(round);
        const from = await centreOf(round);
        const input = await page.context().newCDPSession(page);
        await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + by, y: from.y + by }] });
        await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect
          .poll(async () => {
            const after = await boxOf(round);
            return [Math.round(after.x - before.x), Math.round(after.y - before.y)];
          })
          .toEqual([by, by]);
        // A press afterwards is the only one: a late click of the drag would make it two.
        // By mouse: after a flick over `touch-action: none` Chromium itself may drop the next tap.
        await page.getByRole('button', { name: 'Open' }).click();
        await expect(taps).toHaveText('Round 1, tab 0');
      });
    }
  });
}

test('a mouse drag that starts on the button inside ends with no click', async ({ page }) => {
  const { round, taps } = await open(page, 390);
  const before = await boxOf(round);
  const { x, y } = await centreOf(round);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y - 100, { steps: 20 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await boxOf(round)).x - before.x)).toBe(-100);
  await expect(taps).toHaveText('Round 0, tab 0');
});
