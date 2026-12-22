import assert from 'node:assert/strict';

import type { Page } from 'playwright';

import { blend, decomposeColor, getContrastRatio } from '../src/tokens/color';
import { waitForSettled } from './wait-for-settled';

/** A circle's computed fill, and its digit's contrast on it with the ink's alpha composited. */
const readStepPaint = async (page: Page, testId: string) => {
  const { fill, ink } = await page.getByTestId(testId).evaluate((node) => {
    const style = getComputedStyle(node);
    return { fill: style.backgroundColor, ink: style.color };
  });
  const seen = blend(fill, ink, decomposeColor(ink).values[3] ?? 1);
  return { fill, ratio: getContrastRatio(seen, fill) };
};

/**
 * FUT-7124: a hovered step's digit must still read. A script-dispatched hover
 * never sets `:hover`, so the pointer is Playwright's own, and the fill is read
 * once its transition has settled. Selected by `parameters.trustedStepHover`.
 */
export const runTrustedStepHover = async (page: Page) => {
  // The current step (lit) and the idle one: the two grounds a hover repaints.
  for (const testId of ['stepper-step-icon-1', 'stepper-step-icon-2']) {
    // eslint-disable-next-line no-await-in-loop -- one pointer, one step at a time
    const rest = await readStepPaint(page, testId);
    // eslint-disable-next-line no-await-in-loop -- see above
    await page.getByTestId(testId).hover();
    // eslint-disable-next-line no-await-in-loop -- see above
    const ratio = await waitForSettled(async () => (await readStepPaint(page, testId)).ratio);
    // eslint-disable-next-line no-await-in-loop -- see above
    const hovered = await readStepPaint(page, testId);
    assert.notEqual(hovered.fill, rest.fill, `${testId}: the pointer did not repaint the step`);
    assert.ok(ratio >= 4.5, `${testId}: hovered digit reads at ${ratio.toFixed(2)}:1`);
  }
};

/**
 * The contrast of a circle's glyph as PAINTED: the commonest colour of the
 * circle's middle against the colour there that contrasts with it most. A ripple
 * is its own layer, so the circle's computed style never shows what it does.
 */
const paintedRatio = async (page: Page, testId: string): Promise<number> => {
  const box = await page.getByTestId(testId).boundingBox();
  assert.ok(box, `paintedRatio: no bounding box for [data-testid="${testId}"]`);
  const side = box.width / 2;
  const clip = { x: box.x + side / 2, y: box.y + side / 2, width: side, height: side };
  const png = await page.screenshot({ clip });
  const colours = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) return [];
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const counts = new Map<string, number>();
    for (let i = 0; i < pixels.length; i += 4) {
      const colour = `rgb(${pixels[i]}, ${pixels[i + 1]}, ${pixels[i + 2]})`;
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).map(([colour]) => colour);
  }, png.toString('base64'));
  const [fill] = colours;
  assert.ok(fill, `paintedRatio: no pixels for [data-testid="${testId}"]`);
  return Math.max(...colours.map((colour) => getContrastRatio(colour, fill)));
};

/** Moves keyboard focus onto `testId` with Tab, so `:focus-visible` is the browser's own. */
const tabTo = async (page: Page, testId: string) => {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let presses = 0; presses < 10; presses += 1) {
    // eslint-disable-next-line no-await-in-loop -- one keyboard, one key at a time
    await page.keyboard.press('Tab');
    // eslint-disable-next-line no-await-in-loop -- see above
    if (await page.getByTestId(testId).evaluate((node) => node === document.activeElement)) return;
  }
  assert.fail(`tabTo: Tab never reached [data-testid="${testId}"]`);
};

/** Longer than MUI's ripple takes to cover the circle. */
const RIPPLE_SETTLE_MS = 600;

const assertPainted = async (page: Page, testId: string, state: string) => {
  await page.waitForTimeout(RIPPLE_SETTLE_MS);
  const ratio = await paintedRatio(page, testId);
  assert.ok(ratio >= 4.5, `${testId}: ${state} digit paints at ${ratio.toFixed(2)}:1`);
};

/**
 * FUT-7124: a step's glyph must still read with keyboard focus, with the pointer
 * over the focused step, and held down. Selected by `parameters.trustedStepPress`.
 */
export const runTrustedStepPress = async (page: Page) => {
  // Done, current and idle.
  for (const testId of ['stepper-step-icon-0', 'stepper-step-icon-1', 'stepper-step-icon-2']) {
    const step = page.getByTestId(testId);
    // eslint-disable-next-line no-await-in-loop -- one pointer and one keyboard
    await page.mouse.move(0, 0);
    // eslint-disable-next-line no-await-in-loop -- see above
    await tabTo(page, testId);
    // eslint-disable-next-line no-await-in-loop -- see above
    await assertPainted(page, testId, 'focused');
    // eslint-disable-next-line no-await-in-loop -- see above
    const outline = await step.evaluate((node) => getComputedStyle(node).outlineStyle);
    assert.equal(outline, 'solid', `${testId}: no keyboard ring`);
    // eslint-disable-next-line no-await-in-loop -- see above
    await step.hover();
    // eslint-disable-next-line no-await-in-loop -- see above
    await assertPainted(page, testId, 'focused and hovered');
    // eslint-disable-next-line no-await-in-loop -- see above
    await page.mouse.down();
    // eslint-disable-next-line no-await-in-loop -- see above
    await assertPainted(page, testId, 'pressed');
    // eslint-disable-next-line no-await-in-loop -- see above
    await page.mouse.up();
  }
};
