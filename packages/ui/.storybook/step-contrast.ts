import assert from 'node:assert/strict';

import type { Page } from 'playwright';

import { blend, decomposeColor, getContrastRatio } from '../src/tokens/color';
import { resolveContrast } from '../src/tokens/contrast.core';
import { waitForSettled } from './wait-for-settled';

/** What the stories' theme declares: none states its own, so they are the default theme's. */
const { text: TEXT, nonText: NON_TEXT } = resolveContrast();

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
  // The page outlives a story, so the pointer may still rest where a step now is.
  await page.mouse.move(0, 0);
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
    assert.ok(ratio >= TEXT, `${testId}: hovered digit reads at ${ratio.toFixed(2)}:1`);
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

/**
 * Waits for whatever still runs on the circle. Storybook holds a story's
 * animations paused on their last frame under the test runner and turns
 * transitions off, so a paused one is already what the screen paints, and waiting
 * for its end would never return.
 */
const settleStep = async (page: Page, testId: string) => {
  await page.getByTestId(testId).evaluate(async (node) => {
    const running = node.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running');
    await Promise.allSettled(running.map((animation) => animation.finished));
  });
};

const rippleOf = (testId: string) => `[data-testid="${testId}"] .MuiTouchRipple-ripple`;

const assertPainted = async (page: Page, testId: string, state: string) => {
  await settleStep(page, testId);
  const ratio = await paintedRatio(page, testId);
  assert.ok(ratio >= TEXT, `${testId}: ${state} digit paints at ${ratio.toFixed(2)}:1`);
};

/** A finger held on the step: no `:hover` matches, so only the resting styles paint under the ripple. */
const assertTouchHeld = async (page: Page, testId: string) => {
  const step = page.getByTestId(testId);
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // A ripple still leaving from the mouse press would be measured with this one.
  await page.waitForSelector(rippleOf(testId), { state: 'detached' });
  const box = await step.boundingBox();
  assert.ok(box, `assertTouchHeld: no bounding box for [data-testid="${testId}"]`);
  const session = await page.context().newCDPSession(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  try {
    // MUI holds a touch ripple back 80 ms, in case the touch is a scroll.
    await page.waitForSelector(rippleOf(testId), { state: 'attached' });
    assert.equal(await step.evaluate((node) => node.matches(':hover')), false, `${testId}: the touch hovered`);
    await assertPainted(page, testId, 'held by touch');
  } finally {
    // A cancel, not a lift: a lift is a tap, which clicks and leaves the step hovered. In a
    // `finally`, so a failed story leaves no finger down for the next one.
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await session.detach();
  }
};

/**
 * FUT-7124: a step's glyph must still read with keyboard focus, with the pointer
 * over the focused step, held down, and held by touch. Selected by
 * `parameters.trustedStepPress`.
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
    await page.waitForSelector(rippleOf(testId), { state: 'attached' });
    // eslint-disable-next-line no-await-in-loop -- see above
    await assertPainted(page, testId, 'pressed');
    // eslint-disable-next-line no-await-in-loop -- see above
    await page.mouse.up();
  }
  // Touch holds the two grounds, the lit one and the idle one, once every mouse press is done.
  for (const testId of ['stepper-step-icon-1', 'stepper-step-icon-2']) {
    // eslint-disable-next-line no-await-in-loop -- one finger
    await assertTouchHeld(page, testId);
  }
};

/**
 * How the outline or halo of a focused circle reaches the letters of its label:
 * `erased` letter pixels that changed, and `touched` new dark pixels right beside
 * a letter. Only pixels at `nonText` or more on the ground count as dark, which leaves
 * out the circle's grey edge at the top of the label's box.
 */
const labelDamage = async (page: Page, rest: Buffer, now: Buffer) =>
  page.evaluate(
    async ([before, after, nonText]) => {
      const decode = async (data: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('labelDamage: no 2d context');
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, canvas.width, canvas.height);
      };
      const [a, b] = [await decode(before), await decode(after)];
      const channel = (value: number) =>
        value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;
      const luminance = ({ data }: ImageData, at: number) =>
        0.2126 * channel(data[at] ?? 0) + 0.7152 * channel(data[at + 1] ?? 0) + 0.0722 * channel(data[at + 2] ?? 0);
      // The bottom row is always bare ground.
      const ground = luminance(a, (a.height - 1) * a.width * 4);
      const dark = (shot: ImageData, at: number) => {
        const own = luminance(shot, at);
        return (Math.max(own, ground) + 0.05) / (Math.min(own, ground) + 0.05) >= nonText;
      };
      const offsets = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy] as const));
      let [letters, erased, touched] = [0, 0, 0];
      for (let pixel = 0; pixel < a.width * a.height; pixel += 1) {
        const [x, y, at] = [pixel % a.width, Math.floor(pixel / a.width), pixel * 4];
        if (dark(a, at)) {
          letters += 1;
          if ([0, 1, 2].some((c) => Math.abs((a.data[at + c] ?? 0) - (b.data[at + c] ?? 0)) > 8)) erased += 1;
        } else if (dark(b, at)) {
          const beside = offsets.some(([dx, dy]) => {
            const [nx, ny] = [x + dx, y + dy];
            return nx >= 0 && nx < a.width && ny >= 0 && ny < a.height && dark(a, (ny * a.width + nx) * 4);
          });
          if (beside) touched += 1;
        }
      }
      return { letters, erased, touched };
    },
    [rest.toString('base64'), now.toString('base64'), NON_TEXT] as const,
  );

/** One line per state whose outline or halo reached the label. */
const damageLines = (size: string, states: Record<string, { erased: number; touched: number }>): string[] =>
  Object.entries(states)
    .filter(([, { erased, touched }]) => erased + touched > 0)
    .map(([state, { erased, touched }]) => `${size} ${state}: ${erased} erased, ${touched} touched`);

/**
 * A click and then a key: the browser matches `:focus-visible`, but MUI adds no
 * `.Mui-focusVisible`, so this is a second way to the ring. The rest shot is
 * taken after the click, once its ripple is gone, so the key is the one change
 * between the shots: a shot from before the click differed in every letter on CI
 * with no ring near them.
 */
const clickThenKey = async (page: Page, size: string) => {
  const step = page.getByTestId(`label-${size}`).getByTestId('stepper-step-icon-0');
  const label = page.getByTestId(`label-${size}`).getByTestId('stepper-step-label-0');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await step.click();
  await page.mouse.move(0, 0);
  await page.waitForSelector(`[data-testid="label-${size}"] .MuiTouchRipple-child`, { state: 'detached' });
  const rest = await label.screenshot();
  await page.keyboard.press('Shift');
  // As one string: an object from the page is not deep-strict-equal to one from here.
  const ring = await step.evaluate(
    (node) => `${node.matches(':focus-visible')} ${node.classList.contains('Mui-focusVisible')}`,
  );
  assert.equal(ring, 'true false', `${size}: click then key took another way to the ring`);
  const away = await labelDamage(page, rest, await label.screenshot());
  assert.ok(away.letters > 0, `${size}: no letters found in the label`);
  await step.hover();
  const onStep = await labelDamage(page, rest, await label.screenshot());
  return damageLines(size, { 'clicked, key, pointer away': away, 'clicked, key, pointer on the step': onStep });
};

/** Tab onto each step in turn, then the pointer over the focused step. */
const tabThenHover = async (page: Page) => {
  const reached: string[] = [];
  for (const size of ['xs', 'sm', 'md', 'lg', 'xl']) {
    const step = page.getByTestId(`label-${size}`).getByTestId('stepper-step-icon-0');
    const label = page.getByTestId(`label-${size}`).getByTestId('stepper-step-label-0');
    // eslint-disable-next-line no-await-in-loop -- one pointer and one keyboard
    await page.mouse.move(0, 0);
    // eslint-disable-next-line no-await-in-loop -- see above
    const rest = await label.screenshot();
    // eslint-disable-next-line no-await-in-loop -- see above
    await page.keyboard.press('Tab');
    // eslint-disable-next-line no-await-in-loop -- see above
    assert.ok(await step.evaluate((node) => node === document.activeElement), `${size}: Tab missed the step`);
    // eslint-disable-next-line no-await-in-loop -- see above
    const focused = await labelDamage(page, rest, await label.screenshot());
    // eslint-disable-next-line no-await-in-loop -- see above
    await step.hover();
    // eslint-disable-next-line no-await-in-loop -- see above
    const hovered = await labelDamage(page, rest, await label.screenshot());
    assert.ok(focused.letters > 0, `${size}: no letters found in the label`);
    reached.push(...damageLines(size, { focused, 'focused and hovered': hovered }));
  }
  return reached;
};

const clickThenKeyEach = async (page: Page) => {
  const reached: string[] = [];
  for (const size of ['xs', 'sm', 'md', 'lg', 'xl']) {
    // eslint-disable-next-line no-await-in-loop -- one pointer and one keyboard
    reached.push(...(await clickThenKey(page, size)));
  }
  return reached;
};

/**
 * FUT-7124: a vertical step's label sits right under its circle, and neither the
 * focus ring nor its halo may take anything from the letters. One stepper per
 * size, each in a `label-<size>` box. `way` is `parameters.trustedStepLabel`, one
 * story for each way to the ring: the clicks alone wait out five ripples, and both
 * ways in one story ran past the test's time limit on a loaded CI runner.
 */
export const runTrustedStepLabel = async (page: Page, way: 'tab' | 'click-then-key') => {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const reached = way === 'tab' ? await tabThenHover(page) : await clickThenKeyEach(page);
  assert.deepEqual(reached, [], 'the focus ring reaches the label');
};
