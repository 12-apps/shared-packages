import { expect, test, type Page } from '@playwright/test';

/**
 * The audit trail on the native build (FUT-7309): the actor over the action,
 * every name whole and readable at a phone's width, whatever its length.
 */
for (const width of [320, 390]) {
  test(`draws the trail at ${String(width)} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?view=audit-trail');

    await expect(page.locator('[data-testid^="audit-log-actor-action-trail-"]')).toHaveCount(4);
    await expect(page.getByTestId('audit-log-action-trail-0')).toHaveText('Lamp extinguished');
    await testInfo.attach('trail', { body: await page.screenshot(), contentType: 'image/png' });

    // The cell clips what is past it: no name reaches its edge, so none is cut.
    const past = await page.locator('[data-testid^="audit-log-actor-trail-"]').evaluateAll((names) =>
      names.map((name) => {
        const words = document.createRange();
        words.selectNodeContents(name);
        const cell = name.closest('[role="gridcell"]');
        if (!cell) throw new Error('a name outside a cell');
        return Math.round(words.getBoundingClientRect().right - cell.getBoundingClientRect().right);
      }),
    );
    expect(past).toHaveLength(4);
    for (const px of past) expect(px).toBeLessThanOrEqual(0);

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
    const pageScroll = await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
    expect(pageScroll).toBe(0);
  });
}

/** Draws the grid's text at `scale` times its size: react-native-web leaves the reader's text size out. */
const enlarge = (page: Page, scale: number): Promise<void> =>
  page.locator('[role="gridcell"] *, [role="gridcell"], [role="columnheader"] *').evaluateAll((elements, by) => {
    // All read before any is written: a size set on a cell is inherited by what it holds.
    const sizes = elements.map((element) => {
      const { fontSize, lineHeight } = getComputedStyle(element);
      return { style: (element as HTMLElement).style, font: Number.parseFloat(fontSize), line: Number.parseFloat(lineHeight) };
    });
    for (const { style, font, line } of sizes) {
      style.fontSize = `${String(font * by)}px`;
      if (line) style.lineHeight = `${String(line * by)}px`;
    }
  }, scale);

/** The words in the cells and headers, the lines each is drawn over, and whether its cell clips any of it. */
const wordsDrawn = (page: Page): Promise<{ word: string; lines: number; clipped: boolean }[]> =>
  page.locator('[role="gridcell"], [role="columnheader"]').evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const edge = cell.getBoundingClientRect().right + 0.5;
      const texts = [cell, ...Array.from(cell.querySelectorAll('*'))]
        .flatMap((element) => Array.from(element.childNodes))
        .filter((node) => node.nodeType === Node.TEXT_NODE);
      return texts.flatMap((text) =>
        Array.from((text.textContent ?? '').matchAll(/\S+/g)).map(({ 0: word, index }) => {
          const range = document.createRange();
          range.setStart(text, index);
          range.setEnd(text, index + word.length);
          const rects = Array.from(range.getClientRects());
          const rows = new Set(rects.map(({ top }) => Math.round(top)));
          return { word, lines: rows.size, clipped: rects.some(({ right }) => right > edge) };
        }),
      );
    }),
  );

/** Each actor's role once the grid's own box is scrolled to it. A device's line is one text, and the role its last run. */
const rolesOnScreen = (page: Page): Promise<{ role: string; lines: number; inCell: boolean; onScreen: boolean }[]> =>
  page.locator('[data-testid^="audit-log-actor-trail-"]').evaluateAll((actors) =>
    actors.map((actor) => {
      const cell = actor.closest('[role="gridcell"]');
      let box = cell?.parentElement;
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the box that scrolls at the width the test itself sets.
      while (box && !(['auto', 'scroll'].includes(getComputedStyle(box).overflowX) && box.scrollWidth > box.clientWidth)) box = box.parentElement;
      if (!cell || !box) throw new Error('a role outside a grid that scrolls');
      actor.scrollIntoView({ block: 'center' });
      const range = document.createRange();
      range.selectNodeContents(actor.lastChild ?? actor);
      // To the role and not to the line: at twice the size a name and its role are wider together than the screen.
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the scroll a reader makes, measured from the role itself.
      box.scrollLeft += range.getBoundingClientRect().left - box.getBoundingClientRect().left - 1;
      const rects = Array.from(range.getClientRects());
      const cellEdge = cell.getBoundingClientRect().right + 0.5;
      const seen = box.getBoundingClientRect();
      return {
        role: range.toString().replace(/\s/g, ' '),
        lines: new Set(rects.map(({ top }) => Math.round(top))).size,
        inCell: rects.every(({ right }) => right <= cellEdge),
        onScreen: rects.every(({ left, right }) => left >= seen.left && right <= seen.right),
      };
    }),
  );

for (const [width, scale] of [[320, 1], [320, 2], [390, 1], [600, 1]] as const) {
  test(`keeps the date, every word and every id whole at ${String(width)} px, text ${String(scale)}x`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/?view=audit-trail&fontScale=${String(scale)}`);
    await expect(page.locator('[data-testid^="audit-log-actor-action-trail-"]')).toHaveCount(4);
    await enlarge(page, scale);
    await testInfo.attach('trail', { body: await page.screenshot(), contentType: 'image/png' });

    const words = await wordsDrawn(page);
    const read = words.map(({ word }) => word);
    expect(read).toEqual(expect.arrayContaining(['OWNER', 'MANAGER', 'FINANCIAL', 'ADMINISTRATOR', 'Albuquerquezinha', 'extinguished']));
    expect(read.filter((word) => /^\d+\/\d+\/\d+/.test(word))).toHaveLength(4);
    // A 25-character id is one line; a longer word may break, and none is cut.
    expect(read.filter((word) => word.length === 25)).toHaveLength(1);
    expect(words.filter(({ word, lines }) => word.length <= 25 && lines > 1)).toEqual([]);
    expect(words.filter(({ clipped }) => clipped)).toEqual([]);
    expect(words.filter(({ word, lines }) => word.length === 64 && lines > 1)).toHaveLength(1);

    // Scrolling the grid brings each role on screen whole, on one line.
    // At twice the size the longest role is wider than the screen itself, so there only its line and its cell are held.
    const roles = await rolesOnScreen(page);
    expect(roles.map(({ role, lines, inCell }) => ({ role, lines, inCell }))).toEqual(
      ['· OWNER', '· MANAGER', '· FINANCIAL', '· ADMINISTRATOR'].map((role) => ({ role, lines: 1, inCell: true })),
    );
    const fitting = scale === 1 ? roles : roles.slice(0, 3);
    expect(fitting.filter(({ onScreen }) => !onScreen)).toEqual([]);
    await testInfo.attach('actor', { body: await page.screenshot(), contentType: 'image/png' });

    // What the reader scrolls sideways, inside the grid's own box.
    const gridScroll = await page.getByRole('grid').evaluate((grid) =>
      Array.from(grid.querySelectorAll('*'))
        .filter((box) => ['auto', 'scroll'].includes(getComputedStyle(box).overflowX))
        // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the test sets the width itself; the number is recorded, not judged.
        .reduce((most, box) => Math.max(most, box.scrollWidth - box.clientWidth), 0),
    );
    testInfo.annotations.push({ type: 'grid-scroll-px', description: String(gridScroll) });

    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the grid may scroll in its box, never the page, at the width the test itself sets.
    const pageScroll = await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
    expect(pageScroll).toBe(0);
  });
}
