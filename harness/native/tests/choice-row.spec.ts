import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-7948's `ChoiceRow`, read off the react-native-web render of the
 * PUBLISHED native build: two options in equal columns or both stacked by the
 * row's own width, a label that changes, and a larger system font.
 * `HARNESS_SHOTS` names a folder for the screenshots.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const rect = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => {
    const { top, left, right, bottom, width, height } = el.getBoundingClientRect();
    return { top, left, right, bottom, width, height };
  });

/** `beside` when both stand on one line in equal columns, `stacked` when each has the whole row. */
async function layoutOf(page: Page, id: string): Promise<string> {
  const [row, a, b] = [await rect(page, id), await rect(page, `${id}-a`), await rect(page, `${id}-b`)];
  const near = (x: number, y: number) => Math.abs(x - y) <= 1;
  if (near(a.top, b.top) && near(a.width, b.width) && near(a.left, row.left) && near(b.right, row.right) && b.left > a.right) return 'beside';
  if (b.top >= a.bottom && near(a.width, row.width) && near(b.width, row.width)) return 'stacked';
  return `broken: ${JSON.stringify({ row, a, b })}`;
}

/** The label's lines, and whether any of it is cut. */
const labelOf = (page: Page, id: string, text: string) =>
  page.getByTestId(id).getByText(text, { exact: true }).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const drawn = range.getBoundingClientRect();
    const lines = Math.round(box.height / parseFloat(getComputedStyle(el).lineHeight));
    // A space hangs past the edge where a line wraps: only a label on one line can lose its end sideways.
    return { lines, cut: (lines === 1 && drawn.right > box.right + 0.5) || drawn.bottom > box.bottom + 1 };
  });

const LONG_LABEL = 'A meal voucher whose name is far too long to stay on one line of this narrow row';

for (const mode of ['light', 'dark'] as const) {
  for (const width of [320, 390, 1280] as const) {
    test(`ChoiceRow at ${width}, ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
      await expect(page.getByTestId('choice-short')).toHaveCSS('opacity', '1');

      await expect.poll(() => layoutOf(page, 'choice-short')).toBe('beside');
      expect((await rect(page, 'choice-short')).width).toBeLessThanOrEqual(480);
      expect(await labelOf(page, 'choice-short-a', 'Print')).toEqual({ lines: 1, cut: false });
      expect(await labelOf(page, 'choice-short-b', 'Send')).toEqual({ lines: 1, cut: false });

      await expect.poll(() => layoutOf(page, 'choice-long')).toBe('stacked');

      // A lone option stops at half of maxWidth.
      const lone = await rect(page, 'choice-one-a');
      expect(lone.width).toBeCloseTo((await rect(page, 'choice-one')).width, 0);
      expect(lone.width).toBeLessThanOrEqual(240);

      // Three: whole rows, the long label on several lines inside its button, a RowButton filling its row.
      const three = await rect(page, 'choice-three');
      for (const id of ['choice-three-a', 'choice-three-b', 'choice-three-c']) {
        expect((await rect(page, id)).width).toBeCloseTo(three.width, 0);
      }
      const wrapped = await labelOf(page, 'choice-three-b', LONG_LABEL);
      expect(wrapped.lines).toBeGreaterThan(1);
      expect(wrapped.cut).toBe(false);

      // No sideways scroll comes from the rows: each ends inside the window.
      for (const id of ['choice-short', 'choice-long', 'choice-changed', 'choice-cards', 'choice-edge-buttons', 'choice-edge-cards', 'choice-full', 'choice-full-long', 'choice-progress', 'choice-one', 'choice-three']) {
        expect((await rect(page, id)).right).toBeLessThanOrEqual(width);
      }
      await page.getByTestId('choice-pieces').screenshot({ path: `${SHOTS}/native-choice-row-${width}-${mode}.png` });
    });
  }
}

test('a changed label is measured again, though no frame changed', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => layoutOf(page, 'choice-changed')).toBe('beside');
  await page.getByTestId('choice-changed-a').click();
  await expect.poll(() => layoutOf(page, 'choice-changed')).toBe('stacked');
  await page.getByTestId('choice-changed-a').click();
  await expect.poll(() => layoutOf(page, 'choice-changed')).toBe('beside');
});

test('an option of several children is measured again as one of them comes and goes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const card = page.getByTestId('choice-cards-a');
  /** The hidden copy the option is measured from, beside it. */
  const copy = card.locator('xpath=following-sibling::*[@aria-hidden="true"]');
  await expect.poll(() => layoutOf(page, 'choice-cards')).toBe('beside');
  for (const [text, layout] of [
    ['HomeOnly until the end of todayHome address', 'stacked'],
    ['HomeHome address', 'beside'],
    ['HomeOnly until the end of todayHome address', 'stacked'],
    ['HomeHome address', 'beside'],
  ] as const) {
    await card.click();
    await expect(card).toHaveText(text);
    await expect(copy).toHaveText(text);
    await expect.poll(() => layoutOf(page, 'choice-cards')).toBe(layout);
  }
});

/** What the option's hidden copy measures, and what the option itself is on one line, as the browser lays it out. */
const naturalWidths = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((option: HTMLElement) => {
    const copy = option.nextElementSibling?.firstElementChild?.firstElementChild as HTMLElement;
    const held = option.style.cssText;
    option.style.cssText = `${held}; width: max-content; flex-grow: 0; align-self: flex-start;`;
    const own = option.getBoundingClientRect().width;
    option.style.cssText = held;
    return { copy: copy.getBoundingClientRect().width, own };
  });

/** The most space, in px, a pair may leave unused in two columns and still stack: three widths each rounded by half a px, twice over. */
const MOST_SPARED = 3;

test('a larger system font stacks a pair that no longer fits', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => layoutOf(page, 'choice-changed')).toBe('beside');
  // react-native-web has no font scale, so the text of the whole row, copies included, is drawn larger. 72px, so
  // that the pair needs far more than the row in any font: at 48px it needs 337px in Inter and 319px, which fit, in Liberation Sans.
  await page.addStyleTag({ content: '[data-testid="choice-changed"] [dir="auto"] { font-size: 72px !important; line-height: 90px !important; }' });
  const { copy } = await naturalWidths(page, 'choice-changed-a');
  expect(copy * 2).toBeGreaterThan((await rect(page, 'choice-changed')).width + MOST_SPARED);
  await expect.poll(() => layoutOf(page, 'choice-changed')).toBe('stacked');
  expect(await labelOf(page, 'choice-changed-a', 'Again')).toEqual({ lines: 1, cut: false });
  await page.getByTestId('choice-changed').screenshot({ path: `${SHOTS}/native-choice-row-large-font.png` });
});

for (const width of [320, 1280] as const) {
  test(`fullWidth options fill their columns, or their rows, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect.poll(() => layoutOf(page, 'choice-full')).toBe('beside');
    await expect.poll(() => layoutOf(page, 'choice-full-long')).toBe('stacked');
    for (const id of ['choice-full-a', 'choice-full-b', 'choice-full-long-a', 'choice-full-long-b']) {
      const { copy, own } = await naturalWidths(page, id);
      expect(copy).toBeCloseTo(own, 1);
    }
  });

  test(`an option that shows progress is measured by its words at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const option = page.getByTestId('choice-progress-a');
    for (const [words, layout] of [
      ['Sending', 'beside'],
      ['Sending the photo, about 5 s', 'stacked'],
      ['Sending', 'beside'],
    ] as const) {
      await expect(option).toHaveText(words);
      await expect.poll(() => layoutOf(page, 'choice-progress')).toBe(layout);
      const { copy, own } = await naturalWidths(page, 'choice-progress-a');
      expect(copy).toBeCloseTo(own, 1);
      expect(await labelOf(page, 'choice-progress-a', words)).toEqual({ lines: 1, cut: false });
      // Found once by test id, and read once.
      await expect(page.getByTestId('choice-progress-a-progress-label')).toHaveCount(1);
      await expect(page.getByRole('button', { name: words, exact: true })).toHaveCount(1);
      expect((await page.getByTestId('choice-progress').ariaSnapshot()).split(words)).toHaveLength(2);
      await page.getByTestId('choice-progress-b').click();
    }
  });

  test(`a ChoiceRow beside a fullWidth button shares their row at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect.poll(() => layoutOf(page, 'choice-beside')).toBe(width === 320 ? 'stacked' : 'beside');
    const [room, row, next] = [await rect(page, 'choice-beside-room'), await rect(page, 'choice-beside'), await rect(page, 'choice-beside-next')];
    // The button keeps its label's width, the row has the rest, and nothing leaves the room.
    expect(row.right + 8).toBeCloseTo(next.left, 0);
    expect(next.right).toBeCloseTo(room.right, 0);
    expect(await labelOf(page, 'choice-beside-next', 'Continue')).toEqual({ lines: 1, cut: false });
  });
}

/** Lays the pair out in a room of `width`, and waits until the row has answered for it: see `EdgeRoom`. */
const resizeRoom = async (page: Page, id: string, width: number, left: number): Promise<void> => {
  const told = await page.getByTestId(`${id}-room`).evaluate((room: HTMLElement, { width, left }) => {
    room.style.marginLeft = `${left}px`;
    room.style.width = `${width}px`;
    return String(room.offsetWidth);
  }, { width, left });
  await expect(page.getByTestId(`${id}-room-told`)).toHaveText(told);
};

/** The arrangement now, the space to spare in two columns, by the copies' real boxes, and whether a label lost any of its line. */
const edgeOf = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((row: HTMLElement, id) => {
    const options = [`${id}-a`, `${id}-b`].map((name) => row.querySelector<HTMLElement>(`[data-testid="${name}"]`) as HTMLElement);
    const copies = options.map((el) => el.nextElementSibling?.firstElementChild?.firstElementChild as HTMLElement);
    const widest = Math.max(...copies.map((el) => el.getBoundingClientRect().width));
    const cut = options.some((el) => {
      const text = el.querySelector('[dir="auto"]') as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(text);
      return range.getClientRects().length > 1 || range.getBoundingClientRect().width > text.getBoundingClientRect().width + 0.05;
    });
    const { flexDirection, rowGap } = getComputedStyle(row);
    return { answer: flexDirection, spare: row.getBoundingClientRect().width - widest * 2 - parseFloat(rowGap), cut };
  }, id);

/** Every arrangement the row takes from now on, in order, starting with the one it has; read by calling what it returns. */
const recordTurns = async (page: Page, id: string): Promise<() => Promise<string[]>> => {
  const taken = await page.getByTestId(id).evaluateHandle((row: HTMLElement) => {
    const turns = [getComputedStyle(row).flexDirection];
    new MutationObserver(() => {
      const now = getComputedStyle(row).flexDirection;
      if (now !== turns.at(-1)) turns.push(now);
    }).observe(row, { attributes: true });
    return turns;
  });
  return () => taken.jsonValue();
};

for (const pair of ['choice-edge-buttons', 'choice-edge-cards']) {
  // Two font sizes, so the labels end on other parts of a px.
  for (const fontSize of [16, 15]) {
    test(`${pair} in ${fontSize}px: no label is cut at any width around the one where the pair stops fitting`, async ({ page }) => {
      // The pairs alone: each of the about 74 resizes below then lays out them, not the whole gallery,
      // which took a slow runner past the 30 s budget (FUT-9055).
      await page.goto('/?view=choice-edge');
      await expect(page.getByTestId(pair)).toHaveCSS('opacity', '1');
      await page.addStyleTag({ content: `[data-testid="${pair}"] [dir="auto"] { font-size: ${fontSize}px !important; }` });
      const wrong: string[] = [];
      // A row that starts on a px, and one that starts between two.
      for (const left of [0, 0.4]) {
        await resizeRoom(page, pair, 400, left);
        const { spare } = await edgeOf(page, pair);
        const first = Math.floor(400 - spare) - 3;
        const up = Array.from({ length: 17 }, (_, i) => first + i / 2);
        // The copies' new widths have reached the row once it answers right on both sides of the edge.
        await resizeRoom(page, pair, first + 8, left);
        await expect(page.getByTestId(pair)).toHaveCSS('flex-direction', 'row');
        await resizeRoom(page, pair, first, left);
        await expect(page.getByTestId(pair)).toHaveCSS('flex-direction', 'column');
        const turnsTaken = await recordTurns(page, pair);
        const answers = new Map<number, string>();
        // Up, then down: the same width gets the same answer, whatever the row was before.
        for (const width of [...up, ...up.toReversed()]) {
          await resizeRoom(page, pair, width, left);
          const { answer, spare: over, cut } = await edgeOf(page, pair);
          const before = answers.get(width) ?? answer;
          answers.set(width, answer);
          if (before !== answer || (answer === 'row' && cut) || (answer === 'column' && over >= MOST_SPARED)) {
            wrong.push(`${width}px from ${left}: ${before}, then ${answer}, ${over.toFixed(2)}px spare, cut: ${cut}`);
          }
        }
        // One turn on the way up and one on the way down: no width made it swing.
        expect(await turnsTaken()).toEqual(['column', 'row', 'column']);
      }
      expect(wrong).toEqual([]);
    });
  }
}
